import {
  GUEST_TOOLS_STORAGE_KEY,
  addRecentTool,
  emptyGuestTools,
  parseGuestTools,
  toggleSavedTool,
  type GuestTools,
} from "~/lib/guest-tools";

/** Saved and recent tools for people without an account. Only public tool keys are kept, on this device. */
export function useGuestTools() {
  const tools = useState<GuestTools>("guest-tools", emptyGuestTools);

  function read() {
    try {
      return parseGuestTools(window.localStorage.getItem(GUEST_TOOLS_STORAGE_KEY));
    } catch {
      return tools.value;
    }
  }

  function load() {
    tools.value = read();
  }

  function update(change: (current: GuestTools) => GuestTools) {
    // Read again first, so a second tab cannot erase what this one saved.
    tools.value = change(read());
    try {
      window.localStorage.setItem(GUEST_TOOLS_STORAGE_KEY, JSON.stringify(tools.value));
    } catch {
      // Private browsing can block storage; the choice still lasts for this visit.
    }
  }

  return {
    savedKeys: computed(() => tools.value.saved),
    recentKeys: computed(() => tools.value.recent),
    load,
    toggleSaved: (key: string) => update((current) => toggleSavedTool(current, key)),
    recordOpen: (key: string) => update((current) => addRecentTool(current, key)),
  };
}
