import { GUEST_TOOLS_STORAGE_KEY } from "~/lib/guest-tools";

/** The server cannot see this device's list, so it is read only after the page has hydrated. */
export default defineNuxtPlugin((nuxtApp) => {
  const { load } = useGuestTools();
  nuxtApp.hook("app:mounted", load);
  window.addEventListener("storage", (event) => {
    if (event.key === GUEST_TOOLS_STORAGE_KEY || event.key === null) load();
  });
});
