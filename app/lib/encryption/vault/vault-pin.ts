import type { RemoteVault } from "./vault.types.ts";

/**
 * What this device last opened with the user's own secret. It holds no key and no financial data.
 * Without it, a server that simply claims "no vault" would make the app send readable entries again.
 */
export type VaultPin = { vaultId: string; keyVersion: number };

const key = (namespace: string, ownerId: string) =>
  `chlatwork-vault-pin:${namespace}:${ownerId}`;

export function readPin(namespace: string, ownerId: string): VaultPin | null {
  try {
    const pin = JSON.parse(localStorage.getItem(key(namespace, ownerId)) ?? "null");
    return typeof pin?.vaultId === "string" && Number.isInteger(pin.keyVersion)
      ? { vaultId: pin.vaultId, keyVersion: pin.keyVersion }
      : null;
  } catch {
    return null;
  }
}

export function writePin(namespace: string, ownerId: string, pin: VaultPin | null) {
  try {
    if (pin) localStorage.setItem(key(namespace, ownerId), JSON.stringify(pin));
    else localStorage.removeItem(key(namespace, ownerId));
  } catch {
    // Storage can be blocked. The vault still works; only this extra check is lost.
  }
}

/** An active vault never disappears, changes identity, migrates again, or moves to an older key. */
export const contradictsPin = (pin: VaultPin | null, remote: RemoteVault) =>
  pin !== null &&
  (remote.status !== "ACTIVE" ||
    remote.vaultId !== pin.vaultId ||
    remote.keyVersion < pin.keyVersion);
