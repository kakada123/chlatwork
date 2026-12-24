import { assertSourceMessage, assertTranslatedAttribute, sourceMessagePosition } from "./helpers/source-i18n.ts";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

test("homepage uses the mobile content sequence at every width", () => {
  const landing = readFileSync(
    "app/components/landing/LandingPage.vue",
    "utf8",
  );
  const content = readFileSync(
    "app/components/landing/MobileLandingPage.vue",
    "utf8",
  );

  assert.match(landing, /<MobileLandingPage/);
  assert.doesNotMatch(landing, /<HeroSection|<ToolCategorySection|<LandingMomentsSection|<LandingFaq/);
  assert.doesNotMatch(landing, /<MobileLandingPage\s+class="sm:hidden"/);
  assert.match(landing, /HOME_CATEGORY_KEYS/);
  assertSourceMessage(landing, /Work with PDFs/);
  assert.match(landing, /getPopularToolUsage/);
  assert.match(landing, /shuffledToolKeys/);
  assert.match(content, /<header class="[^"]*sm:hidden"/);
  assert.match(content, /sm:mx-auto sm:mt-0 sm:max-w-3xl/);
  assert.match(content, /sm:grid-cols-3[^\"]*lg:grid-cols-5/);
  assertTranslatedAttribute(content, "Popular tools", "ul");
  const sections = [
    "Find a ChlatWork tool",
    "Mobile tool categories",
    'aria-labelledby="mobile-featured-item-title"',
    'aria-labelledby="mobile-resume-tools-title"',
    'aria-labelledby="mobile-favorite-tools-title"',
    'aria-labelledby="mobile-popular-tools-title"',
  ];
  const positions = sections.map((section, index) => index < 2 ? sourceMessagePosition(content, section) : content.indexOf(section));
  assert.ok(positions.every((position) => position >= 0));
  assert.ok(positions.every((position, index) => index === 0 || position > positions[index - 1]));
});

test("homepage tool cards retain compact keyboard-friendly actions", () => {
  const content = readFileSync("app/components/landing/MobileLandingPage.vue", "utf8");
  const card = readFileSync("app/components/landing/MobileHomeToolCard.vue", "utf8");

  assertTranslatedAttribute(content, "Popular tools", "ul");
  assert.match(card, /<NuxtLink/);
  assert.match(card, /focus-visible:ring-2/);
  assert.match(card, /ToolFavoriteButton/);
});

test("homepage uses compact, touch-friendly mobile discovery patterns", () => {
  const landing = readFileSync(
    "app/components/landing/LandingPage.vue",
    "utf8",
  );
  const mobile = readFileSync(
    "app/components/landing/MobileLandingPage.vue",
    "utf8",
  );
  const mobileCard = readFileSync(
    "app/components/landing/MobileHomeToolCard.vue",
    "utf8",
  );
  const favoriteButton = readFileSync(
    "app/components/tools/ToolFavoriteButton.vue",
    "utf8",
  );
  const bottomNav = readFileSync(
    "app/components/layout/MobileBottomNav.vue",
    "utf8",
  );

  assert.match(landing, /<MobileLandingPage/);
  assert.doesNotMatch(landing, /<div class="hidden sm:block">/);
  assertTranslatedAttribute(mobile, "Mobile tool categories");
  assertSourceMessage(mobile, /Good morning/);
  assert.match(mobile, /mobile-featured-item-title/);
  assert.match(mobile, /line-clamp-2 h-14 text-2xl/);
  assert.match(mobile, /line-clamp-2 h-10 text-sm/);
  assert.doesNotMatch(mobile, /FEATURED_ROTATION_INTERVAL_MS|setInterval/);
  assert.doesNotMatch(mobile, /aria-roledescription="carousel"/);
  assert.doesNotMatch(mobile, /aria-label="Choose featured item"/);
  assert.doesNotMatch(mobile, /selectFeaturedItem/);
  assertSourceMessage(mobile, "Create a Moment");
  assert.match(mobile, /route: "\/moments\/create"/);
  assert.match(mobile, /kind: "moment"/);
  assert.doesNotMatch(mobile, /FEATURED_ITEM_IDS/);
  assertSourceMessage(mobile, /Continue where you left off/);
  assert.match(mobile, /getToolUsageSummary/);
  assert.match(mobile, /id="mobile-favorite-tools-title"/);
  assert.match(mobile, /favoritesReady && favoriteTools\.length/);
  assertTranslatedAttribute(mobile, "Favorite tools");
  assert.doesNotMatch(mobile, /recentTools\.value\.length \? recentTools\.value : favoriteTools\.value/);
  assertTranslatedAttribute(bottomNav, "Mobile primary navigation");
  assert.match(bottomNav, /env\(safe-area-inset-bottom\)/);
  assert.match(bottomNav, /rounded-\[2rem\]/);
  assert.match(bottomNav, /rounded-\[1\.35rem\]/);
  assert.match(bottomNav, /text-\[var\(--app-color-accent\)\]/);
  assert.match(mobile, /input-id="mobile-home-global-search"/);
  assert.doesNotMatch(mobile, /<MobileBottomNav|shared\.components_layout_mobile_bottom_nav\.mobile_primary_navigation/);
  assert.match(landing, /pb-24[^\"]*sm:pb-0/);
  assert.match(mobile, /grid grid-flow-col auto-cols-/);
  assert.match(mobile, /MobileHomeToolCard/);
  assert.match(mobileCard, /variant === 'recent'/);
  assert.match(mobileCard, /min-h-\[108px\][^\"]*flex-col/);
  assert.match(
    mobileCard,
    /<ToolFavoriteButton\s+class="absolute right-2 top-2 z-10"/,
  );
  assert.match(
    favoriteButton,
    /<template>\s*<button[\s\S]*role="alert"[\s\S]*<\/button>\s*<\/template>/,
  );
});

test("new visitors receive the light-first theme while saved preferences still win", () => {
  const composable = readFileSync("app/composables/useColorMode.ts", "utf8");
  const config = readFileSync("nuxt.config.ts", "utf8");
  const app = readFileSync("app/app.vue", "utf8");
  const styles = readFileSync("app/assets/css/main.css", "utf8");

  assert.match(
    composable,
    /useState<ColorMode>\("color-mode", \(\) => "light"\)/,
  );
  assert.match(
    composable,
    /getStoredColorMode\(\) \?\? getSystemColorMode\(\)/,
  );
  assert.match(config, /storedMode === "light" \|\| storedMode === "dark"/);
  assert.match(config, /: "light";/);
  assert.match(config, /key: "color-mode-init"/);
  assert.match(config, /innerHTML: colorModeScript/);
  assert.doesNotMatch(
    config,
    /key: "color-mode-init",\s*children: colorModeScript/,
  );
  assert.match(config, /tagPriority: "critical"/);
  assert.doesNotMatch(app, /class: isDark\.value \? "dark"/);
  assert.doesNotMatch(app, /"data-theme": isDark\.value/);
  assert.match(composable, /dataset\.themeTransitioning = "true"/);
  assert.match(styles, /html\[data-theme-transitioning\] body \*/);
});

test("mobile footer removes secondary navigation and dead scroll", () => {
  const layout = readFileSync("app/layouts/default.vue", "utf8");
  const footer = readFileSync("app/components/layout/AppFooter.vue", "utf8");
  const bottomNav = readFileSync("app/components/layout/MobileBottomNav.vue", "utf8");
  const quickExpense = readFileSync(
    "app/components/expense-tracker/QuickExpenseFab.vue",
    "utf8",
  );
  const footerGroup = readFileSync(
    "app/components/layout/FooterMenuGroup.vue",
    "utf8",
  );

  assert.match(layout, /<AppFooter/);
  assert.match(footer, /const footerMenuGroups = computed/);
  assert.match(footer, /<FooterMenuGroup/);
  assert.match(footer, /<div class="hidden sm:grid sm:grid-cols-3 sm:gap-6">/);
  assert.match(footer, /class="site-footer[^\"]*hidden[^\"]*sm:block"/);
  assert.match(layout, /class="flex min-h-\[calc\(100dvh-var\(--product-header-height,0px\)\)\] flex-col/);
  assert.match(layout, /<MobileBottomNav/);
  assert.match(layout, /mobile-navigation-action/);
  assert.match(quickExpense, /left-1\/2 size-14 -translate-x-1\/2/);
  assertTranslatedAttribute(quickExpense, "Add expense");
  assert.match(quickExpense, /v-if="!props\.mobileNavigationAction"/);
  assert.match(
    bottomNav,
    /showQuickExpenseSlot \? 'grid-cols-5' : 'grid-cols-4'/,
  );
  assert.match(footerGroup, /<nav class="space-y-3"/);
  assert.doesNotMatch(footerGroup, /<details|sm:hidden/);
});
