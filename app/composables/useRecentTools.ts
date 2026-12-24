type AccountRecents = { userId: string; keys: string[] };

const requests = new WeakMap<object, { userId: string; promise: Promise<void> }>();

/** Recently opened tools: from the account when signed in, otherwise from this device. */
export function useRecentTools() {
  const app = useNuxtApp();
  const { user, isReady } = useAuth();
  const { getToolUsageSummary } = useToolUsage();
  const guest = useGuestTools();
  const account = useState<AccountRecents>("recent-tools:account", () => ({ userId: "", keys: [] }));
  const userId = computed(() => (isReady.value ? user.value?.id ?? "" : ""));

  async function loadAccountRecents() {
    const id = userId.value;
    if (import.meta.server || !id || account.value.userId === id) return;
    const pending = requests.get(app);
    if (pending?.userId === id) return await pending.promise;
    const promise = (async () => {
      try {
        const keys = (await getToolUsageSummary()).map((item) => item.toolKey);
        // Never show one account's activity to another that signed in meanwhile.
        if (userId.value === id) account.value = { userId: id, keys };
      } catch {
        // Recent activity is optional.
      } finally {
        requests.delete(app);
      }
    })();
    requests.set(app, { userId: id, promise });
    await promise;
  }

  /** Remember an app opened from here: product sites cannot see this site's storage. */
  function recordOpen(toolKey: string | undefined) {
    if (!toolKey) return;
    if (!userId.value) {
      guest.recordOpen(toolKey);
    } else if (account.value.userId === userId.value) {
      account.value = { ...account.value, keys: [toolKey, ...account.value.keys.filter((key) => key !== toolKey)] };
    }
  }

  onMounted(loadAccountRecents);
  watch(userId, () => void loadAccountRecents());

  return {
    recentToolKeys: computed(() => {
      if (!isReady.value) return [];
      if (!userId.value) return guest.recentKeys.value;
      return account.value.userId === userId.value ? account.value.keys : [];
    }),
    recordOpen,
  };
}
