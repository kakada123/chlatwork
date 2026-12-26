import {
  createHash,
  createPrivateKey,
  createPublicKey,
  sign,
  type JsonWebKey,
  type KeyObject,
} from 'node:crypto';

export interface IdTokenSigner {
  /** The public half, in the form published at the JWKS endpoint. */
  publicJwk: JsonWebKey & { kid: string; use: 'sig'; alg: 'ES256' };
  sign(claims: Record<string, unknown>): string;
}

const base64Url = (value: Buffer | string) => Buffer.from(value).toString('base64url');

/**
 * Builds the ES256 signer for ID tokens from a private P-256 key in JWK form. An asymmetric key
 * lets an application verify a token with the published public key, without sharing any secret.
 */
export function createIdTokenSigner(privateJwk: string): IdTokenSigner {
  let key: KeyObject;
  try {
    key = createPrivateKey({ key: JSON.parse(privateJwk) as JsonWebKey, format: 'jwk' });
  } catch {
    // Never echo the value: it is a private key.
    throw new Error('SSO_SIGNING_PRIVATE_JWK must be a private EC P-256 key in JWK format');
  }
  const publicKey = createPublicKey(key).export({ format: 'jwk' });
  if (publicKey.kty !== 'EC' || publicKey.crv !== 'P-256' || !publicKey.x || !publicKey.y) {
    throw new Error('SSO_SIGNING_PRIVATE_JWK must be a private EC P-256 key in JWK format');
  }
  // RFC 7638 thumbprint, so the key ID changes exactly when the key does.
  const kid = base64Url(
    createHash('sha256')
      .update(JSON.stringify({ crv: publicKey.crv, kty: publicKey.kty, x: publicKey.x, y: publicKey.y }))
      .digest(),
  );
  const header = base64Url(JSON.stringify({ alg: 'ES256', typ: 'JWT', kid }));
  return {
    publicJwk: {
      kty: publicKey.kty,
      crv: publicKey.crv,
      x: publicKey.x,
      y: publicKey.y,
      kid,
      use: 'sig',
      alg: 'ES256',
    },
    sign(claims) {
      const input = `${header}.${base64Url(JSON.stringify(claims))}`;
      // JWS needs the raw r||s signature, not the DER encoding Node produces by default.
      const signature = sign('sha256', Buffer.from(input), { key, dsaEncoding: 'ieee-p1363' });
      return `${input}.${base64Url(signature)}`;
    },
  };
}
