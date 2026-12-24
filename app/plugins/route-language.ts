import { loadLanguage, type AppLanguage, type CatalogPart } from "~/lib/i18n";
import { legacyPath } from "~/lib/product-domains";

/** These screens show both languages at once, whatever the visitor prefers. */
const BILINGUAL_PATHS = /^\/(?:tools\/(?:kla-klok|wifi-qr|invoice-to-pdf)|kla-klok|food)(?:\/|$)/;
const COMMAND_PATHS = /^\/(?:developer-commands|account)(?:\/|$)/;

/**
 * Download the visitor's language before the first render, and extra copy before the pages that need it.
 * The file name places this after route-chunk-recovery, which reloads a page whose chunks are gone.
 */
export default defineNuxtPlugin(async (nuxtApp) => {
  const { product } = useProductDomain();
  const { locale } = useLanguage();
  const activeLanguage = (): AppLanguage => locale.value === "en" ? "en" : "km";

  if (import.meta.server) {
    // Lets the renderer add a preload link, so the language does not wait for the main script.
    const modules = nuxtApp.ssrContext?.modules;
    modules?.add(`locales/${activeLanguage()}/core.ts`);
    if (legacyPath(product, useRequestURL().pathname) !== "/") modules?.add(`locales/${activeLanguage()}/features.ts`);
    return;
  }

  async function prepare(path: string, lang: unknown) {
    const source = legacyPath(product, path);
    const languages = new Set<AppLanguage>([activeLanguage()]);
    if (lang === "en" || lang === "km") languages.add(lang);
    if (BILINGUAL_PATHS.test(source)) languages.add("en").add("km");
    const parts: CatalogPart[] = ["core"];
    if (source !== "/") parts.push("features");
    if (COMMAND_PATHS.test(source)) parts.push("developerCommands");
    // A failed download must not block navigation: copy falls back to the loaded language and retries.
    await Promise.all([...languages].flatMap(language =>
      parts.map(part => loadLanguage(language, part).catch(() => undefined)),
    ));
  }

  // First visit through a shared link: keep its language, so the next page does not switch back.
  const saved = /(?:^|; )app-locale=/.test(document.cookie);
  const shared = new URLSearchParams(window.location.search).get("lang");
  if (!saved && (shared === "en" || shared === "km")) useCookie("app-locale", { sameSite: "lax" }).value = shared;

  useRouter().beforeResolve(to => prepare(to.path, to.query.lang));
  // Fetch the remaining copy once the homepage is idle, so the next page opens without waiting for it.
  nuxtApp.hook("app:mounted", () => {
    const warm = () => void loadLanguage(activeLanguage(), "features").catch(() => undefined);
    if ("requestIdleCallback" in window) window.requestIdleCallback(warm, { timeout: 5000 });
    else setTimeout(warm, 2500);
  });
  await prepare(window.location.pathname, new URLSearchParams(window.location.search).get("lang"));
});
