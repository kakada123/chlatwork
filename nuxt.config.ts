import { prepShareGoogleGuardScript } from "./app/lib/prephub-sharing";
import { PUBLIC_SITEMAP_PATHS } from "./app/data/site-routes";
import { TOOL_GUIDE_ROUTES } from "./app/data/tool-guide-routes";

const nodeEnv =
  (
    globalThis as typeof globalThis & {
      process?: { env?: Record<string, string | undefined> };
    }
  ).process?.env ?? {};

const googleMeasurementId = "G-Y3CGX9GBQN";
const isProduction = nodeEnv.NODE_ENV === "production";

const googleTagConsentScript = `
${prepShareGoogleGuardScript(googleMeasurementId)}
window.dataLayer = window.dataLayer || [];
function gtag(){dataLayer.push(arguments);}
window.gtag = window.gtag || gtag;
gtag("consent", "default", {
  ad_storage: "denied",
  ad_user_data: "denied",
  ad_personalization: "denied",
  analytics_storage: "denied",
  wait_for_update: 500
});
gtag("js", new Date());
gtag("config", "${googleMeasurementId}", { send_page_view: false });
`;

const colorModeScript = `
(() => {
  const storageKey = "chlatwork-color-mode";
  const lightThemeColor = "#ffffff";
  const darkThemeColor = "#151618";

  try {
    const root = document.documentElement;
    let storedMode = null;
    try {
      storedMode = window.localStorage.getItem(storageKey);
    } catch (_) {
      // Blocked storage must not prevent the system theme from applying before first paint.
    }
    const mode =
      storedMode === "light" || storedMode === "dark"
        ? storedMode
        : typeof window.matchMedia === "function" && window.matchMedia("(prefers-color-scheme: dark)").matches
          ? "dark"
          : "light";
    const isDark = mode === "dark";

    root.classList.toggle("dark", isDark);
    root.dataset.theme = mode;
    root.style.colorScheme = mode;

    document
      .querySelector('meta[name="theme-color"]')
      ?.setAttribute("content", isDark ? darkThemeColor : lightThemeColor);
  } catch (_) {}
})();
`;

const securityHeaders = {
  // Food's current-location control needs first-party GPS access; the browser still asks for consent.
  "Permissions-Policy":
    "camera=(self), microphone=(), geolocation=(self), payment=(), usb=(), serial=(), clipboard-read=(), clipboard-write=(self)",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "Strict-Transport-Security": "max-age=31536000",
  "X-Content-Type-Options": "nosniff",
  "X-DNS-Prefetch-Control": "on",
  "X-Frame-Options": "DENY",
};

const apiHeaders = {
  ...securityHeaders,
  "X-Robots-Tag": "noindex, nofollow",
};

const legacyToolGuideRedirectRules = Object.fromEntries(
  TOOL_GUIDE_ROUTES.map((route) => [
    route.path,
    {
      redirect: {
        to: route.toolPath,
        statusCode: 301,
      },
      headers: securityHeaders,
    },
  ]),
);

const vercelPreviewOrigins = [
  nodeEnv.VERCEL_URL,
  nodeEnv.VERCEL_BRANCH_URL,
  nodeEnv.VERCEL_PROJECT_PRODUCTION_URL,
]
  .filter(Boolean)
  .map((host) => (host!.startsWith("http") ? host! : `https://${host}`));

const configuredPreviewOrigins = [
  ...(nodeEnv.NUXT_PUBLIC_DOMAINS_PREVIEW_ORIGINS
    ? String(nodeEnv.NUXT_PUBLIC_DOMAINS_PREVIEW_ORIGINS).split(",")
    : []),
  ...vercelPreviewOrigins,
]
  .map((entry) => entry.trim())
  .filter(Boolean)
  .join(",");

export default defineNuxtConfig({
  ssr: true,
  // CI and restricted workspaces can isolate generated artifacts from shared caches.
  buildDir: nodeEnv.CHLATWORK_NUXT_BUILD_DIR || undefined,
  compatibilityDate: "2026-05-07",
  hooks: {
    "pages:extend"(pages) {
      // The character gallery is a workshop for developers and must never ship.
      if (!isProduction) pages.push({ name: "dev-chlat", path: "/dev/chlat", file: "~/dev/chlat.vue" });
    },
    "prepare:types"(options) {
      options.tsConfig.compilerOptions ||= {};
      options.tsConfig.compilerOptions.allowImportingTsExtensions = true;
    },
  },
  devServer: {
    port: 3001,
  },
  runtimeConfig: {
    ourStoryInviteToken: "",
    authApiBaseUrl: nodeEnv.NUXT_AUTH_API_BASE_URL || "",
    appOrigin: nodeEnv.NUXT_APP_ORIGIN || "",
    telegramBotUsername: nodeEnv.NUXT_TELEGRAM_BOT_USERNAME || "",
    telegramMiniAppShortName: nodeEnv.NUXT_TELEGRAM_MINI_APP_SHORT_NAME || "",
    // Parent domain for the "a central sign-in may exist" hint. It carries no identity or token.
    ssoHintCookieDomain: nodeEnv.NUXT_SSO_HINT_COOKIE_DOMAIN || "",
    public: {
      domains: {
        mainOrigin: nodeEnv.NUXT_PUBLIC_DOMAINS_MAIN_ORIGIN || "https://chlatwork.com",
        // Central sign-in host. Empty keeps single sign-on off and every host on its own sign-in.
        authOrigin: nodeEnv.NUXT_PUBLIC_DOMAINS_AUTH_ORIGIN || "",
        productOrigins: nodeEnv.NUXT_PUBLIC_DOMAINS_PRODUCT_ORIGINS || "{}",
        enabledProducts: nodeEnv.NUXT_PUBLIC_DOMAINS_ENABLED_PRODUCTS || "",
        canonicalProducts: nodeEnv.NUXT_PUBLIC_DOMAINS_CANONICAL_PRODUCTS || "",
        redirectProducts: nodeEnv.NUXT_PUBLIC_DOMAINS_REDIRECT_PRODUCTS || "",
        previewOrigins: configuredPreviewOrigins,
      },
      googleClientId: nodeEnv.NUXT_PUBLIC_GOOGLE_CLIENT_ID || "",
      googleMapsEmbedApiKey: nodeEnv.NUXT_PUBLIC_GOOGLE_MAPS_EMBED_API_KEY || "",
      googleMeasurementId,
      telegramClientId: nodeEnv.NUXT_PUBLIC_TELEGRAM_CLIENT_ID || "",
    },
  },
  modules: ["@nuxtjs/tailwindcss", "@nuxtjs/sitemap"],
  sitemap: {
    siteUrl: "https://chlatwork.com",
    // Keep sitemap discovery explicit so redirect-only and catch-all pages do not leak into Google.
    excludeAppSources: ["nuxt:pages"],
    urls: PUBLIC_SITEMAP_PATHS,
    exclude: ["/privacy"],
  },
  css: ["~/assets/css/main.css"],
  routeRules: {
    "/**": {
      headers: securityHeaders,
    },
    "/api/**": {
      headers: apiHeaders,
    },
    ...legacyToolGuideRedirectRules,
    "/merry-christmas/**": {
      headers: { ...securityHeaders, "X-Robots-Tag": "noindex, nofollow, noarchive" },
    },
    // Room 13 is a prebuilt static game in public/games/room-13 with relative asset paths,
    // so the folder address must land on the file itself or its scripts resolve one level up.
    "/games/room-13": {
      redirect: {
        to: "/games/room-13/index.html",
        statusCode: 302,
      },
      headers: securityHeaders,
    },
    "/km": {
      redirect: {
        to: "/",
        statusCode: 301,
      },
      headers: securityHeaders,
    },
    "/tools/jpg-to-pdf": {
      redirect: {
        to: "/tools/image-to-pdf",
        statusCode: 301,
      },
      headers: securityHeaders,
    },
    "/how-to-convert-jpg-to-pdf": {
      redirect: {
        to: "/tools/image-to-pdf",
        statusCode: 301,
      },
      headers: securityHeaders,
    },
    "/privacy": {
      redirect: {
        to: "/privacy-policy",
        statusCode: 301,
      },
      headers: securityHeaders,
    },
  },

  app: {
    pageTransition: {
      name: "mobile-page",
      mode: "out-in",
    },
    head: {
      title: "ChlatWork",
      meta: [
        { name: "viewport", content: "width=device-width, initial-scale=1" },
        { name: "color-scheme", content: "dark light" },
        { name: "theme-color", content: "#ffffff" },
        {
          name: "description",
          content:
            "Free online tools for documents, images, QR codes, barcodes, dates, calculators, and productivity.",
        },

        // Open Graph (FB / Zalo / Telegram previews)
        { property: "og:site_name", content: "ChlatWork" },
        { property: "og:type", content: "website" },
        { property: "og:title", content: "ChlatWork" },
        {
          property: "og:description",
          content:
            "Free online tools for documents, images, QR codes, barcodes, dates, calculators, and productivity.",
        },

        // Twitter
        { name: "twitter:card", content: "summary_large_image" },
        { name: "twitter:title", content: "ChlatWork" },
        {
          name: "twitter:description",
          content:
            "Free online tools for documents, images, QR codes, barcodes, dates, calculators, and productivity.",
        },
      ],
      link: [
        { rel: "icon", href: "/favicon.ico?v=4" },
        { rel: "icon", type: "image/svg+xml", href: "/favicon.svg?v=4" },
        {
          rel: "icon",
          type: "image/png",
          sizes: "512x512",
          href: "/favicon.png?v=4",
        },
        {
          rel: "apple-touch-icon",
          sizes: "180x180",
          href: "/apple-touch-icon.png?v=4",
        },
      ],
      script: [
        {
          key: "telegram-mini-app",
          src: "https://telegram.org/js/telegram-web-app.js?63",
        },
        {
          key: "color-mode-init",
          innerHTML: colorModeScript,
          tagPriority: "critical",
        },
        ...(isProduction
          ? [
              {
                key: "google-consent-default",
                children: googleTagConsentScript,
                tagPriority: "critical",
              },
              {
                key: "google-tag",
                async: true,
                src: `https://www.googletagmanager.com/gtag/js?id=${googleMeasurementId}`,
              },
            ]
          : []),
      ],
    },
  },

  vite: {
    // Every worker here is a module worker; the default format cannot load libsodium on demand.
    worker: { format: "es" },
  },

  nitro: {
    preset: "vercel",
    // Leave time for Food's bounded Gemini recovery and recipe persistence before the proxy terminates.
    vercel: { functions: { maxDuration: 60 } },
    output: nodeEnv.CHLATWORK_NITRO_OUTPUT_DIR
      ? { dir: nodeEnv.CHLATWORK_NITRO_OUTPUT_DIR }
      : undefined,
  },
});
