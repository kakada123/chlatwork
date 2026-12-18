/** Same answer on the server and in the browser, so hydration never adds an ad or analytics script. */
export function useSecureDocument(): boolean {
  if (import.meta.server)
    return useRequestEvent()?.context.secureDocument === true;
  return document.documentElement.dataset.secureDocument !== undefined;
}
