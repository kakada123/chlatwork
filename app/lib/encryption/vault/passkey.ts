import { VaultError, type Bytes } from "../crypto/crypto.types.ts";
import { fromBase64, randomBytes, toBase64, utf8, wipe } from "../crypto/crypto.utils.ts";

/**
 * A passkey opens a vault through the WebAuthn PRF extension: after Face ID, Touch ID or a device
 * PIN, the authenticator turns the stored salt into 32 secret bytes. They are derived on demand and
 * never sent anywhere. The signature WebAuthn also returns is not used, because nobody signs in here.
 */
export type PasskeySecret = { credentialId: string; secret: Bytes };

type PrfValues = { prf?: { enabled?: boolean; results?: { first?: BufferSource } } };

/** One passkey works on the main site and every product subdomain. */
export function passkeyDomain(hostname: string, mainOrigin: string) {
  const main = new URL(mainOrigin).hostname;
  return hostname === main || hostname.endsWith(`.${main}`) ? main : hostname;
}

/** False only when this browser certainly cannot do it; some can only tell by trying. */
export async function passkeysAvailable(): Promise<boolean> {
  if (typeof PublicKeyCredential === "undefined" || !navigator.credentials) return false;
  const { getClientCapabilities } = PublicKeyCredential as unknown as {
    getClientCapabilities?: () => Promise<Record<string, boolean>>;
  };
  const known = await getClientCapabilities?.call(PublicKeyCredential).catch(() => null);
  return known?.["extension:prf"] !== false;
}

async function ask(request: () => Promise<Credential | null>) {
  try {
    const credential = await request();
    if (credential) return credential as PublicKeyCredential;
  } catch {
    // Cancelled, timed out, or no matching passkey. Browsers do not say which, to protect privacy.
  }
  throw new VaultError("PASSKEY_FAILED");
}

function secretOf(credential: PublicKeyCredential): Bytes | null {
  const { prf } = credential.getClientExtensionResults() as PrfValues;
  const value = prf?.results?.first;
  if (!value) return null;
  const view = ArrayBuffer.isView(value)
    ? new Uint8Array(value.buffer, value.byteOffset, value.byteLength)
    : new Uint8Array(value);
  const secret = new Uint8Array(view);
  wipe(view);
  if (secret.length !== 32) throw new VaultError("PASSKEY_UNSUPPORTED");
  return secret;
}

const prf = (salt: Bytes) =>
  ({ prf: { eval: { first: salt } } }) as AuthenticationExtensionsClientInputs;

export async function readPasskey(
  domain: string,
  credentialId: string,
  salt: Bytes,
): Promise<PasskeySecret> {
  const credential = await ask(() =>
    navigator.credentials.get({
      publicKey: {
        challenge: randomBytes(32),
        rpId: domain,
        allowCredentials: [{ type: "public-key", id: fromBase64(credentialId) }],
        // Authenticators derive a different secret without verification, so it must never vary.
        userVerification: "required",
        extensions: prf(salt),
      },
    }),
  );
  const secret = secretOf(credential);
  if (!secret) throw new VaultError("PASSKEY_UNSUPPORTED");
  return { credentialId, secret };
}

export async function createPasskey(
  domain: string,
  vaultId: string,
  label: string,
  salt: Bytes,
): Promise<PasskeySecret> {
  const credential = await ask(() =>
    navigator.credentials.create({
      publicKey: {
        challenge: randomBytes(32),
        rp: { id: domain, name: "ChlatWork" },
        // The same ID makes a second attempt replace the first passkey instead of adding another.
        user: { id: utf8(vaultId), name: label, displayName: label },
        pubKeyCredParams: [
          { type: "public-key", alg: -7 },
          { type: "public-key", alg: -257 },
        ],
        authenticatorSelection: { residentKey: "required", userVerification: "required" },
        attestation: "none",
        extensions: prf(salt),
      },
    }),
  );
  const credentialId = toBase64(new Uint8Array(credential.rawId));
  const secret = secretOf(credential);
  if (secret) return { credentialId, secret };
  if (!(credential.getClientExtensionResults() as PrfValues).prf?.enabled)
    throw new VaultError("PASSKEY_UNSUPPORTED");
  // Some authenticators only reveal the secret when the passkey is used, so ask once more.
  return readPasskey(domain, credentialId, salt);
}
