<script setup lang="ts">
import IconTile from "~/components/icons/IconTile.vue";
import { useCalendarLanguage } from "~/composables/useCalendarLanguage";
import { useAppI18n } from "~/composables/useAppI18n";
import {
  ChevronLeft,
  Moon,
  MoreHorizontal,
  ReceiptText,
  Sun,
  UserRound,
} from "lucide-vue-next";
import { PRODUCTS, type Product } from "~/lib/product-domains";
import {
  openQuickExpense,
  useQuickExpense,
} from "~/composables/useQuickExpense";
const props = defineProps<{ product?: Product }>();
const { product: domainProduct, config } = useProductDomain();
const product = props.product ?? domainProduct;
const preferredLanguage = useLanguage();
const { isKhmer, switchLanguage } =
  product === "calendar" ? useCalendarLanguage() : preferredLanguage;
const { t } = useAppI18n(isKhmer);
const scrolled = useScrolled();
const mainSiteLabel = computed(
  () => `ChlatWork — ${t("shared.components_layout_product_navigation.all_apps")}`,
);
const languageLabel = computed(() =>
  t(
    isKhmer.value
      ? "catalog.shell.nav.switch_to_english"
      : "catalog.shell.nav.switch_to_khmer",
  ),
);
const { isDark, toggleColorMode, nextColorModeLabel } = useColorMode(),
  { user, isReady } = useAuth(),
  { enabled: quickExpenseEnabled } = useQuickExpense(),
  { websiteEnabled } = useFeatureAvailability();
const route = useRoute(),
  moreMenu = ref<HTMLDetailsElement | null>(null);
const productInfo = computed(() => (product ? PRODUCTS[product] : null));
const home = computed(() =>
  productInfo.value
    ? domainProduct === product
      ? productInfo.value.home
      : productInfo.value.entry
    : "/",
);
const canQuickExpense = computed(
  () =>
    !["creator", "expense", "jekluy", "calendar"].includes(product ?? "") &&
    isReady.value &&
    Boolean(user.value) &&
    quickExpenseEnabled.value === true &&
    websiteEnabled("expense-tracker"),
);
const creditBalance =
  product === "creator"
    ? useState<number | null>("creator:credit-balance", () => null)
    : undefined;
const displayedCredits = computed(() => creditBalance?.value ?? null);
const links = computed(() =>
  product === "link"
    ? [
        {
          to: "/account/link",
          label: t(
            "shared.components_layout_product_navigation.edit_your_page",
          ),
        },
      ]
    : product === "moment"
      ? [
          {
            to: home.value,
            label: t(
              "shared.components_layout_product_navigation.create_a_moment",
            ),
          },
          {
            to: "/moments",
            label: t("shared.components_layout_product_navigation.my_moments"),
          },
        ]
      : product === "games"
        ? [{ to: "/kla-klok", label: t("shared.navigation.kla_klok") }]
        : [],
);
function closeMore() {
  if (moreMenu.value) moreMenu.value.open = false;
}
function openExpense() {
  if (!canQuickExpense.value) return;
  closeMore();
  openQuickExpense();
}
function outside(event: PointerEvent) {
  if (event.target instanceof Node && !moreMenu.value?.contains(event.target))
    closeMore();
}
watch(() => route.fullPath, closeMore);
onMounted(() => document.addEventListener("pointerdown", outside));
onBeforeUnmount(() => document.removeEventListener("pointerdown", outside));
</script>
<template>
  <header
    v-if="productInfo"
    data-product-header
    :data-scrolled="scrolled ? '' : undefined"
    class="product-header site-header sticky top-0 shrink-0"
    :class="{ 'font-khmer': product === 'calendar' && isKhmer }"
    :lang="product === 'calendar' ? (isKhmer ? 'km' : 'en') : undefined"
  >
    <div
      class="site-container flex h-[var(--app-header-height)] items-center justify-between gap-2"
    >
      <a
        :href="domainProduct ? config.mainOrigin : '/'"
        :aria-label="mainSiteLabel"
        :title="mainSiteLabel"
        class="shell-icon-button"
      >
        <ChevronLeft class="size-6" aria-hidden="true" />
      </a>
      <NuxtLink
        :to="home"
        class="flex min-h-11 min-w-0 flex-1 items-center gap-2.5 rounded-xl font-semibold focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-500"
      >
        <span class="hidden sm:flex"><IconTile :name="product!" app size="sm" /></span>
        <span class="min-w-0 leading-snug"
          ><span
            class="hidden text-[12px] font-semibold text-[var(--app-color-muted-text)] sm:block"
            >ChlatWork</span
          ><span class="block truncate text-lg leading-normal sm:text-base">{{
            t(productInfo.nameKey).replace("ChlatWork ", "")
          }}</span></span
        >
      </NuxtLink>
      <nav
        class="flex shrink-0 items-center gap-0.5 sm:gap-1"
        :aria-label="t(productInfo.nameKey)"
      >
        <button
          type="button"
          class="shell-icon-button text-xs"
          :aria-label="languageLabel"
          @click="switchLanguage"
        >
          {{ isKhmer ? "EN" : "ខ្មែរ" }}
        </button>
        <button
          type="button"
          class="shell-icon-button"
          :aria-label="nextColorModeLabel"
          @click="toggleColorMode"
        >
          <Sun v-if="isDark" class="size-5" aria-hidden="true" /><Moon
            v-else
            class="size-5"
            aria-hidden="true"
          />
        </button>
        <NuxtLink
          to="/account"
          class="shell-icon-button"
          :aria-label="t('shared.common.account')"
          ><UserRound class="size-5" aria-hidden="true"
        /></NuxtLink>
        <details
          ref="moreMenu"
          class="relative"
          @keydown.esc.stop.prevent="closeMore"
        >
          <summary
            class="cursor-pointer list-none shell-icon-button [&::-webkit-details-marker]:hidden"
            :aria-label="
              t('shared.components_layout_product_navigation.more_options')
            "
          >
            <MoreHorizontal class="size-5" aria-hidden="true" />
          </summary>
          <nav
            class="absolute right-0 top-full mt-2 grid max-h-[calc(100dvh-6rem)] w-64 max-w-[calc(100vw-1.5rem)] overflow-y-auto shell-menu text-sm"
            :aria-label="
              t('shared.components_layout_product_navigation.product_options')
            "
            @click="closeMore"
          >
            <NuxtLink
              v-for="link in links"
              :key="link.to"
              :to="link.to"
              class="shell-menu-item"
              >{{ link.label }}</NuxtLink
            >
            <NuxtLink
              v-if="product === 'creator'"
              to="/creator/credits"
              class="shell-menu-item"
              >{{ t("shared.components_layout_product_navigation.credits")
              }}<span v-if="displayedCredits !== null">
                · {{ displayedCredits!.toLocaleString("en-US") }}</span
              ></NuxtLink
            >
            <button
              v-if="canQuickExpense"
              type="button"
              class="shell-menu-item"
              aria-haspopup="dialog"
              @click="openExpense"
            >
              <ReceiptText class="size-4" aria-hidden="true" />{{
                t("shared.components_layout_product_navigation.add_expense")
              }}
            </button>
            <a
              :href="config.mainOrigin"
              class="shell-menu-item"
              >{{
                t("shared.components_layout_product_navigation.all_apps")
              }}</a
            >
            <NuxtLink
              to="/privacy-policy"
              class="shell-menu-item"
              >{{
                t("shared.components_layout_product_navigation.privacy")
              }}</NuxtLink
            ><NuxtLink
              to="/terms"
              class="shell-menu-item"
              >{{
                t("shared.components_layout_product_navigation.terms")
              }}</NuxtLink
            >
            <a
              v-if="product === 'draw'"
              :href="`${config.mainOrigin}/tools/lucky-draw`"
              class="shell-menu-item"
              >{{
                t(
                  "shared.components_layout_product_navigation.open_legacy_saved_lists",
                )
              }}</a
            >
            <template
              v-if="product === 'creator' && isReady && user?.role === 'ADMIN'"
              ><NuxtLink
                to="/creator/admin/credits"
                class="shell-menu-item"
                >{{
                  t(
                    "shared.components_layout_product_navigation.credits_limits",
                  )
                }}</NuxtLink
              ><NuxtLink
                to="/admin/bots"
                class="shell-menu-item"
                >{{
                  t("shared.components_layout_product_navigation.bot_admin")
                }}</NuxtLink
              ><NuxtLink
                to="/admin/tools"
                class="shell-menu-item"
                >{{
                  t("shared.components_layout_product_navigation.tools_ads")
                }}</NuxtLink
              ></template
            >
          </nav>
        </details>
      </nav>
    </div>
  </header>
</template>
