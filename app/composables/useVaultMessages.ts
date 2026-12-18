import { useAppI18n } from "~/composables/useAppI18n";
import type { VaultErrorCode } from "~/lib/encryption/crypto/crypto.types";

/** Literal keys, so the translation audit can see every message a vault failure may show. */
const MESSAGES: Record<VaultErrorCode | "NETWORK", string> = {
  WRONG_PASSPHRASE: "tools.expenseVault.errorWrongPassphrase",
  WRONG_RECOVERY_KEY: "tools.expenseVault.errorWrongRecoveryKey",
  INVALID_RECOVERY_KEY: "tools.expenseVault.errorInvalidRecoveryKey",
  WEAK_PASSPHRASE: "tools.expenseVault.errorWeakPassphrase",
  PASSKEY_FAILED: "tools.expenseVault.errorPasskeyFailed",
  PASSKEY_UNSUPPORTED: "tools.expenseVault.errorPasskeyUnsupported",
  UNSUPPORTED_VERSION: "tools.expenseVault.errorUnsupportedVersion",
  UNSAFE_PARAMETERS: "tools.expenseVault.errorTampered",
  TAMPERED: "tools.expenseVault.errorTampered",
  ROLLBACK: "tools.expenseVault.errorRollback",
  KEYS_CHANGED: "tools.expenseVault.errorKeysChanged",
  CONFLICT: "tools.expenseVault.errorConflict",
  LOCKED: "tools.expenseVault.errorLocked",
  RECORD_TOO_LARGE: "tools.expenseVault.errorRecordTooLarge",
  VERIFICATION_FAILED: "tools.expenseVault.errorVerificationFailed",
  UNSUPPORTED_BROWSER: "tools.expenseVault.errorUnsupportedBrowser",
  NETWORK: "tools.expenseVault.errorNetwork",
};

export function useVaultMessages() {
  const { t } = useAppI18n();
  return (code: VaultErrorCode | "NETWORK" | "") => (code ? t(MESSAGES[code]) : "");
}
