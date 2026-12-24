<script setup lang="ts">
import { useAppI18n } from "~/composables/useAppI18n";
import { useProductCopy } from "~/composables/useProductCopy";
import { ENABLED_TOOLS } from "~/lib/tool-registry";
import ToolPageDetails from "~/components/tools/ToolPageDetails.vue";
import ToolPageBar from "~/components/tools/ToolPageBar.vue";
import QuickExpenseFab from "~/components/expense-tracker/QuickExpenseFab.vue";
import AppFooter from "~/components/layout/AppFooter.vue";
import AppHeader from "~/components/layout/AppHeader.vue";
import MobileAppHeader from "~/components/layout/MobileAppHeader.vue";
import MobileBottomNav from "~/components/layout/MobileBottomNav.vue";
import MobileRouteSkeleton from "~/components/layout/MobileRouteSkeleton.vue";
import { ALL_TOOL_PAGE_PATHS, normalizePublisherPath } from "~/data/site-routes";
import {
  findToolGuideByToolRoute,
} from "~/data/tool-guides";
import { PDF_TOOLS } from "~/data/pdf-tools";
import { TOOL_DIRECTORY_CATEGORIES } from "~/data/tool-categories";
import { getCreatorToolByRoute } from "~/data/creator-tools";

const { t } = useAppI18n();


const { canShowAds } = useAdVisibility();

const { localizeTool, localizeDirectoryCategory } = useLanguage();
const { productText } = useProductCopy();

const { websiteEnabled } = useFeatureAvailability();
const localizedEnabledTools = computed(() => ENABLED_TOOLS.filter((tool) => websiteEnabled(tool.key)).map(localizeTool));
const route = useProductRoute();
const { product: domainProduct } = useProductDomain();
const { user: authUser, isReady: isAuthReady, fetchMe: fetchAuthUser } = useAuth();
// Do not branch on a session until the client has resolved it; server and hydration markup must match.
const visibleAuthUser = computed(() => isAuthReady.value ? authUser.value : null);
const { enabled: quickExpenseEnabled } = useQuickExpense();
const { recordToolOpen } = useToolUsage();
const { active: shellOverlay, open: openShellOverlay } = useShellOverlay();
const mobileKeyboardActive = ref(false);
let lastTrackedToolPath = "";
let keyboardViewportBaseline = 0;
let keyboardSyncFrame: number | undefined;

const NON_TYPING_INPUT_TYPES = new Set([
  "button",
  "checkbox",
  "color",
  "file",
  "hidden",
  "image",
  "radio",
  "range",
  "reset",
  "submit",
]);

function getMobileViewportHeight() {
  return window.visualViewport?.height ?? window.innerHeight;
}

function isTypingControl(element: Element | null) {
  if (element instanceof HTMLTextAreaElement) {
    return !element.disabled && !element.readOnly;
  }

  if (element instanceof HTMLInputElement) {
    return !element.disabled
      && !element.readOnly
      && !NON_TYPING_INPUT_TYPES.has(element.type);
  }

  return element instanceof HTMLElement && element.isContentEditable;
}

function syncMobileKeyboardState() {
  keyboardSyncFrame = undefined;
  const viewportHeight = getMobileViewportHeight();
  const isMobile = window.matchMedia("(max-width: 639px)").matches;
  const hasTypingFocus = isTypingControl(document.activeElement);

  if (!isMobile || !hasTypingFocus) {
    mobileKeyboardActive.value = false;
    keyboardViewportBaseline = Math.max(keyboardViewportBaseline, viewportHeight);
    return;
  }

  if (!keyboardViewportBaseline) {
    keyboardViewportBaseline = Math.max(window.innerHeight, viewportHeight);
  }

  const viewportIsReduced = keyboardViewportBaseline - viewportHeight > 100;
  if (viewportIsReduced || !mobileKeyboardActive.value) {
    mobileKeyboardActive.value = true;
    return;
  }

  // iOS can dismiss its keyboard without blurring the field, so restore the dock when the viewport returns.
  mobileKeyboardActive.value = viewportHeight < keyboardViewportBaseline - 40;
}

function scheduleMobileKeyboardSync() {
  if (keyboardSyncFrame !== undefined) {
    window.cancelAnimationFrame(keyboardSyncFrame);
  }
  keyboardSyncFrame = window.requestAnimationFrame(syncMobileKeyboardState);
}

onMounted(() => {
  if (!isAuthReady.value) void fetchAuthUser();
  keyboardViewportBaseline = getMobileViewportHeight();
  document.addEventListener("focusin", scheduleMobileKeyboardSync);
  document.addEventListener("focusout", scheduleMobileKeyboardSync);
  window.addEventListener("resize", scheduleMobileKeyboardSync);
  window.visualViewport?.addEventListener("resize", scheduleMobileKeyboardSync);
});

onBeforeUnmount(() => {
  if (keyboardSyncFrame !== undefined) {
    window.cancelAnimationFrame(keyboardSyncFrame);
  }
  document.removeEventListener("focusin", scheduleMobileKeyboardSync);
  document.removeEventListener("focusout", scheduleMobileKeyboardSync);
  window.removeEventListener("resize", scheduleMobileKeyboardSync);
  window.visualViewport?.removeEventListener("resize", scheduleMobileKeyboardSync);
});

watch(
  [() => route.path, isAuthReady, authUser],
  ([path, ready, user]) => {
    const tool = ENABLED_TOOLS.find((item) => item.route === path);

    if (!tool) {
      lastTrackedToolPath = "";
      return;
    }

    if (!ready || !user || lastTrackedToolPath === path) return;
    lastTrackedToolPath = path;
    void recordToolOpen(tool.key);
  },
  { immediate: true },
);
const currentToolGuide = computed(() => {
  const currentTool = ENABLED_TOOLS.find((tool) => tool.route === route.path);

  if (!currentTool) {
    return null;
  }

  return {
    guide: findToolGuideByToolRoute(currentTool.route),
    tool: currentTool,
  };
});
const shouldShowToolPageDetails = computed(
  () => currentToolGuide.value?.tool.category !== "PDF Tools",
);
const routesWithEmbeddedMobileChrome = new Set(["/", "/km", "/account", "/tools"]);
// Expense Tracker supplies its own compact header while retaining the shell's bottom-navigation spacing.
const showSharedMobileHeader = computed(() => !routesWithEmbeddedMobileChrome.has(route.path) && route.path !== "/tools/expense-tracker");
const mobileHeaderReturnsToAccount = computed(() => route.query.from === "account");
const mobilePageTitle = computed(() => {
  if (route.path.startsWith("/account/link")) return "ChlatWork Link";
  if (route.path === "/creator") return "Creator";
  const creatorTool = getCreatorToolByRoute(route.path);
  if (creatorTool) return productText(creatorTool.shortTitle);

  const tool = localizedEnabledTools.value.find((item) => item.route === route.path);
  if (tool) return tool.name;

  // Tools that are announced but not open yet still need their name in the bar.
  const upcomingTool = PDF_TOOLS.find((item) => item.route === route.path);
  if (upcomingTool) return localizeTool(upcomingTool).name;

  const category = TOOL_DIRECTORY_CATEGORIES.find((item) => item.path === route.path);
  if (category) return localizeDirectoryCategory(category).shortTitle;

  const exactTitles: Record<string, string> = {
    "/about": t("shared.common.about"),
    "/admin/appearance": t("shared.pages_account.appearance"),
    "/admin/bots": t("shared.components_layout_product_navigation.bot_admin"),
    "/admin/tools": t("shared.components_layout_product_navigation.tools_ads"),
    "/personal": t("shared.pages_personal.personal"),
    "/admin": t("shared.layouts_default.admin_activity"),
    "/buy-me-coffee": t("shared.layouts_default.support_chlat_work"),
    "/contact": t("shared.common.contact"),
    "/cookies": t("shared.layouts_default.cookie_policy"),
    "/developer-commands": t("shared.components_landing_landing_developer_section.command_hub"),
    "/developer-guides": t("shared.layouts_default.developer_guides"),
    "/disclaimer": t("shared.layouts_default.disclaimer"),
    "/editorial-policy": t("shared.layouts_default.editorial_policy"),
    "/guides": t("shared.layouts_default.guides"),
    "/login": t("shared.common.sign_in"),
    "/moments": t("shared.components_layout_product_navigation.my_moments"),
    "/moments/create": t("shared.components_layout_product_navigation.create_a_moment"),
    "/portfolio": t("shared.layouts_default.portfolio"),
    "/posts": t("shared.pages_posts_index.posts"),
    "/pricing": t("shared.layouts_default.pricing"),
    "/privacy-policy": t("shared.layouts_default.privacy_policy"),
    "/services/invoice-generator": t("shared.layouts_default.invoice_service"),
    "/terms": t("shared.components_layout_product_navigation.terms"),
  };
  if (exactTitles[route.path]) return exactTitles[route.path];
  if (route.path.startsWith("/prephub")) return t("catalog.products.prep.name");
  if (route.path.startsWith("/developer-guides/")) return t("shared.layouts_default.developer_guide");
  if (route.path.startsWith("/guides/") || route.path.startsWith("/how-to-")) return t("shared.layouts_default.guide");
  if (route.path.startsWith("/moment/")) return "Moment";
  if (route.path.startsWith("/posts/")) return t("shared.layouts_default.post");
  return "ChlatWork";
});
// These pages open with the same words as the mobile bar, so phones show the title once, in the bar.
const PAGES_TITLED_BY_MOBILE_BAR = new Set([
  "/about", "/admin/appearance", "/admin/bots", "/admin/tools", "/buy-me-coffee", "/contact", "/cookies", "/developer-guides", "/disclaimer",
  "/editorial-policy", "/guides", "/posts", "/privacy-policy", "/terms",
]);
/** These open with a headline of their own instead of the tool name. */
const PAGES_WITH_HERO_TITLE = new Set(["/link", "/tools/kla-klok"]);
const titleInMobileBar = computed(() =>
  !domainProduct && showSharedMobileHeader.value && !PAGES_WITH_HERO_TITLE.has(route.path)
  && (Boolean(currentToolGuide.value) || PAGES_TITLED_BY_MOBILE_BAR.has(route.path) || PDF_TOOLS.some((item) => item.route === route.path) || TOOL_DIRECTORY_CATEGORIES.some((item) => item.path === route.path)),
);
const mobileBackPath = computed(() => {
  if (route.path.startsWith("/account/link")) return "/account";
  if (mobileHeaderReturnsToAccount.value) return "/account";
  if (route.path.startsWith("/creator/")) return "/creator";
  if (route.path.startsWith("/tools/")) return "/tools";
  if (route.path.startsWith("/developer-guides/")) return "/developer-guides";
  if (route.path.startsWith("/guides/") || route.path.startsWith("/how-to-")) return "/guides";
  if (route.path.startsWith("/posts/")) return "/posts";
  if (route.path.startsWith("/admin/")) return "/admin";
  if (route.path.startsWith("/prephub/")) return "/prephub";
  if (route.path.startsWith("/moments/")) return "/moments";
  return "/";
});
const showQuickExpenseNavigationSlot = computed(() => Boolean(
  visibleAuthUser.value
  && quickExpenseEnabled.value,
));
</script>

<template>
  <div
    class="flex min-h-[calc(100dvh-var(--product-header-height,0px))] flex-col bg-[var(--app-color-page-bg)] text-gray-900 dark:bg-black dark:text-white"
  >
    <MobileAppHeader
      v-if="!domainProduct && showSharedMobileHeader"
      :title="mobilePageTitle"
      :back-to="mobileBackPath"
      :back-aria-label="mobileHeaderReturnsToAccount ? t(&quot;shared.layouts_default.back_to_account&quot;) : t(&quot;shared.components_layout_mobile_app_header.go_back&quot;)"
      @search="openShellOverlay('search')"
    />

    <MobileRouteSkeleton :has-shared-header="showSharedMobileHeader" />

    <AppHeader v-if="!domainProduct" />

    <!-- Content wrapper grows to push footer to bottom -->
    <div class="flex-1">
      <!-- Layout body -->
      <div
        class="site-container grid gap-6 pt-4 sm:pb-12 sm:pt-8"
        :class="domainProduct
          ? 'pb-[calc(6rem+env(safe-area-inset-bottom))] sm:pb-12'
          : routesWithEmbeddedMobileChrome.has(route.path)
          ? 'pb-0'
          : 'pb-[calc(6.5rem+env(safe-area-inset-bottom))]'"
      >
        <!-- Page content stays focused; discovery remains in search and the tools directory. -->
        <main class="site-content min-w-0" :data-title-in-bar="titleInMobileBar ? '' : undefined">
          <ToolPageBar
            v-if="currentToolGuide?.tool && route.path !== '/tools/expense-tracker'"
            :tool-key="currentToolGuide.tool.key"
            :tool-name="currentToolGuide.tool.name"
            :show-trail="!domainProduct"
          />
          <slot />
          <ToolPageDetails
            v-if="currentToolGuide?.guide && shouldShowToolPageDetails"
            :class="route.path === '/tools/expense-tracker' ? 'hidden sm:block' : undefined"
            :guide="currentToolGuide.guide"
          />
          <AdsNativeAd
            v-if="canShowAds && ALL_TOOL_PAGE_PATHS.includes(normalizePublisherPath(route.path))"
            :key="normalizePublisherPath(route.path)"
          />
        </main>
      </div>
    </div>

    <!-- Keep the opt-in action mounted across routes so fast tab changes preserve its shared state. -->
    <QuickExpenseFab
      v-if="visibleAuthUser && websiteEnabled('expense-tracker')"
      mobile-navigation-action
      :product-navigation="Boolean(domainProduct)"
      :overlay-active="shellOverlay !== null"
      :hide-trigger="mobileKeyboardActive"
    />

    <LayoutProductMobileNav v-if="domainProduct && !mobileKeyboardActive" />
    <MobileBottomNav
      v-if="!domainProduct && !mobileKeyboardActive"
      :route-path="route.path"
      :account-to="visibleAuthUser ? '/account' : '/login'"
      :show-quick-expense-slot="showQuickExpenseNavigationSlot && websiteEnabled('expense-tracker')"
      @search="openShellOverlay('search')"
    />

    <AppFooter />
  </div>
</template>
