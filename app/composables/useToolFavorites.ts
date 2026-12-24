import { ENABLED_TOOLS } from "~/lib/tool-registry";
import { useFeatureAvailability } from "~/composables/useFeatureAvailability";

/** Saved tools live in the account when signed in, and on this device otherwise. */
export function useToolFavorites() {
  const { websiteEnabled } = useFeatureAvailability();
  const { user, isReady: authReady } = useAuth();
  const guest = useGuestTools();
  const {
    favoriteToolKeys,
    favoritesReady,
    favoriteError,
    setFavorite,
    isFavoriteSaving,
  } = useAccountFavorites();
  const validToolKeys = new Set(ENABLED_TOOLS.map((tool) => tool.key));
  const validFavoriteToolKeys = computed(() =>
    (user.value ? favoriteToolKeys.value : guest.savedKeys.value).filter((key) => validToolKeys.has(key) && websiteEnabled(key)),
  );

  function isFavorite(toolKey: string) {
    return validFavoriteToolKeys.value.includes(toolKey);
  }

  async function toggleFavorite(toolKey: string) {
    if (!validToolKeys.has(toolKey) || !websiteEnabled(toolKey)) return false;
    // Until the session is known, saving on the device could hide the tool from the account.
    if (!authReady.value) return false;
    if (!user.value) {
      guest.toggleSaved(toolKey);
      return true;
    }
    return await setFavorite("TOOL", toolKey, !isFavorite(toolKey));
  }

  return {
    favoriteToolKeys: validFavoriteToolKeys,
    favoritesReady,
    favoriteError,
    isFavorite,
    toggleFavorite,
    isFavoriteSaving: (toolKey: string) => isFavoriteSaving("TOOL", toolKey),
  };
}
