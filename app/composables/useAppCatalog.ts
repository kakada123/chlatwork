import { buildAppCatalog, type CatalogItem } from "~/lib/app-catalog";
import { productForPath } from "~/lib/product-domains";
import { useAppI18n } from "~/composables/useAppI18n";

/** Every app and tool the visitor can open, in the current language. */
export function useAppCatalog() {
  const { t } = useAppI18n();
  const { localizeTool } = useLanguage();
  const { websiteEnabled } = useFeatureAvailability();
  const { product, linkTo, destination } = useProductDomain();

  const catalog = computed(() => buildAppCatalog({ t, localizeTool, websiteEnabled }));
  const items = computed<CatalogItem[]>(() => [...catalog.value.apps, ...catalog.value.tools]);
  const byToolKey = computed(() => new Map(items.value.flatMap((item) => item.toolKey ? [[item.toolKey, item] as const] : [])));

  /** A product site serves only its own pages; everything else lives on its own or the main site. */
  function hrefFor(path: string) {
    return product && productForPath(path) !== product ? destination(path) : linkTo(path);
  }

  return {
    apps: computed(() => catalog.value.apps),
    tools: computed(() => catalog.value.tools),
    items,
    findByToolKey: (key: string) => byToolKey.value.get(key),
    hrefFor,
  };
}
