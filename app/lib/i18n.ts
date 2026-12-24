import { shallowReactive } from "vue";
import { createI18n } from "vue-i18n";
import type english from "../locales/en/index.ts";

export type AppLanguage = "en" | "km";
export type TranslationKey = keyof typeof english;
export type TranslationValues = Record<string, unknown> | number;
/** Separate downloads: the shell and homepage, every other page, and the large command reference. */
export type CatalogPart = "core" | "features" | "developerCommands";

type Catalog = Readonly<Record<string, string>>;
type MessageContext = {
  named: (name: string) => unknown;
  normalize: (parts: string[]) => string;
};

const LANGUAGES: readonly AppLanguage[] = ["en", "km"];
const PARTS: readonly CatalogPart[] = ["core", "features", "developerCommands"];

const loaders: Record<AppLanguage, Record<CatalogPart, () => Promise<{ default: Catalog }>>> = {
  en: {
    core: () => import("../locales/en/core.ts"),
    features: () => import("../locales/en/features.ts"),
    developerCommands: () => import("../locales/en/developerCommands.ts"),
  },
  km: {
    core: () => import("../locales/km/core.ts"),
    features: () => import("../locales/km/features.ts"),
    developerCommands: () => import("../locales/km/developerCommands.ts"),
  },
};

// Reactive, so copy rendered before its language arrived is replaced as soon as it does.
const catalogs = shallowReactive<Record<string, Catalog>>({});
const pending = new Map<string, Promise<void>>();
const catalogId = (locale: AppLanguage, part: CatalogPart) => `${locale}:${part}`;

function prepareMessages(catalog: Catalog) {
  return Object.fromEntries(Object.entries(catalog).map(([key, text]) => [key, (context: MessageContext) =>
    context.normalize(text.split(/(\{[A-Za-z_][\w]*\})/g).map(part => {
      if (!/^\{[A-Za-z_][\w]*\}$/.test(part)) return part;
      const value = context.named(part.slice(1, -1));
      return value === undefined ? part : String(value ?? "");
    })),
  ]));
}

function createComposer(locale: AppLanguage) {
  return createI18n({
    legacy: false,
    locale,
    fallbackLocale: locale,
    messages: { [locale]: {} },
    // Flat semantic keys remain exact own-property lookups, including during fallback.
    messageResolver: (catalog, key) => catalog && typeof catalog === "object" && Object.hasOwn(catalog, key)
      ? (catalog as Record<string, (context: MessageContext) => string>)[key]!
      : null,
    missingWarn: false,
    fallbackWarn: false,
  }).global;
}

const composers = new Map<AppLanguage, ReturnType<typeof createComposer>>();

function composerFor(locale: AppLanguage) {
  let composer = composers.get(locale);
  if (!composer) {
    composer = createComposer(locale);
    composers.set(locale, composer);
  }
  return composer;
}

export function isLanguageLoaded(locale: AppLanguage, part: CatalogPart = "core") {
  return Object.hasOwn(catalogs, catalogId(locale, part));
}

/** Download one language. Repeated calls share the request, and a failed one can be retried. */
export function loadLanguage(locale: AppLanguage, part: CatalogPart = "core"): Promise<void> {
  const id = catalogId(locale, part);
  if (isLanguageLoaded(locale, part)) return Promise.resolve();
  let request = pending.get(id);
  if (!request) {
    request = loaders[locale][part]()
      .then(({ default: catalog }) => {
        composerFor(locale).mergeLocaleMessage(locale, prepareMessages(catalog));
        catalogs[id] = catalog;
      })
      .finally(() => pending.delete(id));
    pending.set(id, request);
  }
  return request;
}

// The server and Node tests render both languages at once; only the browser downloads them on demand.
if (!import.meta.client) {
  await Promise.all(LANGUAGES.flatMap(locale => PARTS.map(part => loadLanguage(locale, part))));
}

export function hasTranslation(locale: AppLanguage, key: string): boolean {
  return PARTS.some((part) => {
    const catalog = catalogs[catalogId(locale, part)];
    return catalog !== undefined && Object.hasOwn(catalog, key);
  });
}

const FEATURE_KEYS = /^(?:tasks|prephub|products|tools|native)\.|^catalog\.(?:tool_guides|tool_examples|developer_guides|posts)\./;

export function catalogPartForKey(key: string): CatalogPart {
  if (key.startsWith("developerCommands.")) return "developerCommands";
  return FEATURE_KEYS.test(key) ? "features" : "core";
}

/** Resolve an explicit locale per call so concurrent server requests cannot share mutable language state. */
export function translateMessage(locale: AppLanguage, key: string, values?: TranslationValues): string {
  let source = locale;
  if (!hasTranslation(locale, key)) {
    const part = catalogPartForKey(key);
    // Bilingual screens may ask for the inactive language. Show the loaded one until it arrives.
    if (import.meta.client && !isLanguageLoaded(locale, part)) void loadLanguage(locale, part).catch(() => undefined);
    source = locale === "en" ? "km" : "en";
    if (!hasTranslation(source, key)) return key;
  }
  // Message functions preserve literal @, pipes and braces in existing copy without runtime code compilation.
  if (typeof values === "number") return composerFor(source).t(key, values);
  return composerFor(source).t(key, Object.fromEntries(Object.entries(values ?? {})));
}

/**
 * Translate every string in a tree of message keys. Fields are read lazily because modules build these
 * trees while the app starts, before the browser has downloaded a language.
 */
export function localizeMessageTree<T>(tree: T, locale: AppLanguage): T {
  if (typeof tree === "string") return translateMessage(locale, tree) as T;
  if (Array.isArray(tree)) return tree.map(value => localizeMessageTree(value, locale)) as T;
  if (tree && typeof tree === "object") {
    const localized = {};
    for (const [key, value] of Object.entries(tree)) {
      Object.defineProperty(localized, key, { enumerable: true, configurable: true, get: () => localizeMessageTree(value, locale) });
    }
    return localized as T;
  }
  return tree;
}
