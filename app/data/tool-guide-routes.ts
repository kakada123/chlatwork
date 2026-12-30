export type ToolGuideRoute = {
  toolKey: string;
  slug: string;
  path: string;
  toolPath: string;
};

const GUIDE_SLUGS = [
  ["khmer-calendar", "how-to-use-khmer-calendar"],
  ["stopwatch", "how-to-use-online-stopwatch"],
  ["youtube-downloader", "how-to-download-youtube-video"],
  ["chlatwork-link", "how-to-create-link-page"],
  ["payback-calculator", "how-to-split-group-expenses"],
  ["image-compress", "how-to-compress-image-without-upload"],
  ["image-to-pdf", "how-to-convert-images-to-pdf"],
  ["pdf-to-jpg", "how-to-convert-pdf-to-jpg"],
  ["merge-pdf", "how-to-merge-pdf-files"],
  ["split-pdf", "how-to-split-pdf-online"],
  ["compress-pdf", "how-to-compress-pdf-online"],
  ["remove-pdf-pages", "how-to-remove-pages-from-pdf"],
  ["reorder-pdf-pages", "how-to-reorder-pdf-pages"],
  ["html-to-pdf", "how-to-convert-html-to-pdf"],
  ["text-to-pdf", "how-to-convert-text-to-pdf"],
  ["invoice-to-pdf", "how-to-create-invoice-pdf"],
  ["qr", "how-to-generate-qr-code"],
  ["scan-qr", "how-to-scan-qr-code-from-image"],
  ["wifi-qr", "how-to-create-wifi-qr-code"],
  ["text-to-voice", "how-to-convert-khmer-text-to-voice"],
  ["khmer-unicode-fixer", "how-to-use-khmer-unicode-fixer"],
  ["calculator", "how-to-use-date-calculator-online"],
  ["barcode", "how-to-generate-barcode-free"],
  ["scan-barcode", "how-to-scan-barcode-from-image"],
  ["expense-tracker", "how-to-track-expenses-online"],
  ["lucky-draw", "how-to-run-lucky-draw-online"],
  ["room-13", "how-to-play-room-13"],
  ["kla-klok", "how-to-play-kla-klok"],
  ["json-formatter", "how-to-format-json-online"],
  ["jwt-decoder", "how-to-decode-jwt-token"],
  ["base64", "how-to-encode-decode-base64"],
  ["url-encoder", "how-to-encode-decode-url"],
  ["regex-tester", "how-to-test-regex-online"],
  ["uuid-generator", "how-to-generate-uuid-online"],
  ["unix-timestamp", "how-to-convert-unix-timestamp"],
  ["cron-explainer", "how-to-explain-cron-expression"],
  ["hash-generator", "how-to-generate-hash-online"],
  ["password-generator", "how-to-generate-strong-password"],
] as const;

// Keep SEO route discovery separate from page content so Nuxt config can reuse it for sitemap generation.
export const TOOL_GUIDE_ROUTES: ToolGuideRoute[] = GUIDE_SLUGS.map(
  ([toolKey, slug]) => ({
    toolKey,
    slug,
    path: `/${slug}`,
    toolPath: toolKey === "chlatwork-link" ? "/link" : `/tools/${toolKey}`,
  }),
);

export const TOOL_GUIDE_PATHS = TOOL_GUIDE_ROUTES.map((route) => route.path);

export function getToolGuideRoute(toolKey: string) {
  return TOOL_GUIDE_ROUTES.find((route) => route.toolKey === toolKey) ?? null;
}

export function findToolGuideRouteByPath(path: string) {
  const normalizedPath = path.endsWith("/") ? path.slice(0, -1) : path;
  return (
    TOOL_GUIDE_ROUTES.find((route) => route.path === normalizedPath) ?? null
  );
}
