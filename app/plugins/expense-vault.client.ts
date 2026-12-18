import { DeviceSession } from "~/lib/encryption/vault/device-session";
import { broadcastLock } from "~/lib/encryption/vault/vault-lock.service";
import { isExpenseTrackerPath, SECURE_DOCUMENT_COOKIE } from "~/lib/secure-document";

async function forgetEncryptedCopy(ownerId: string) {
  // Loaded on demand, because this plugin runs on every page and most visitors have no vault.
  const [{ createIndexedDbCache }, { EXPENSE_VAULT_NAMESPACE }] = await Promise.all([
    import("~/lib/encryption/synchronization/envelope-cache"),
    import("~/lib/expense-vault/expense-vault.codec"),
  ]);
  await createIndexedDbCache(`${EXPENSE_VAULT_NAMESPACE}:${ownerId}`).clear();
}

export default defineNuxtPlugin(() => {
  const { user } = useAuth();
  const { product } = useProductDomain();
  // Runs on every page, because someone may sign out elsewhere while the tracker tab stays open.
  watch(
    () => user.value?.id,
    (next, previous) => {
      if (!previous || next === previous) return;
      document.cookie = `${SECURE_DOCUMENT_COOKIE}=; Path=/; SameSite=Lax; Max-Age=0`;
      new DeviceSession("expenses", previous).forget();
      // Only ciphertext is cached, so a failed cleanup costs tidiness, not secrecy.
      void forgetEncryptedCopy(previous).catch(() => undefined);
      broadcastLock(previous);
    },
  );
  if (!useSecureDocument()) return;
  // A CSP belongs to the document, not the route. Leaving with a full page load restores the normal
  // policy for the next page and destroys the JavaScript memory that held decrypted records.
  useRouter().beforeEach((to, from) => {
    if (!from.matched.length || isExpenseTrackerPath(to.path, product)) return;
    window.location.assign(to.fullPath);
    return false;
  });
});
