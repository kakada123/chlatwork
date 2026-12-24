<script setup lang="ts">
import { LayoutGrid, LogOut, Moon, Search, ShieldCheck, Sun, UserRound } from "lucide-vue-next";
import { useAppI18n } from "~/composables/useAppI18n";
import ConfirmDialog from "~/components/ui/ConfirmDialog.vue";

const { t } = useAppI18n();
const { copy, homePath, languageLabel, switchLanguage } = useLanguage();
const { websiteEnabled } = useFeatureAvailability();
const { isDark, nextColorModeLabel, toggleColorMode } = useColorMode();
const { linkTo } = useProductDomain();
const { user: authUser, isReady: isAuthReady, fetchMe, logout } = useAuth();
const { active: shellOverlay, open: openShellOverlay } = useShellOverlay();
const route = useProductRoute();
const scrolled = useScrolled();

// The server never knows the session, so both sides must first render the signed-out state.
const visibleAuthUser = computed(() => isAuthReady.value ? authUser.value : null);
const nav = ref<HTMLElement | null>(null);
const profileMenu = ref<HTMLDetailsElement | null>(null);
const showHeaderLogin = ref(false);
const headerAvatarFailed = ref(false);
const signingOut = ref(false);
const confirmSignOut = ref(false);

const navLinks = computed(() => [
  { to: linkTo("/prephub"), label: t("catalog.products.prep.name"), active: route.path.startsWith("/prephub"), product: true },
  ...(websiteEnabled("chlatwork-link")
    ? [{ to: linkTo("/link"), label: t("shared.layouts_default.link"), active: route.path === "/link" || route.path.startsWith("/account/link"), product: true }]
    : []),
  { to: "/tools", label: copy.value.nav.tools, active: route.path.startsWith("/tools") },
  { to: linkTo("/creator"), label: t("shared.layouts_default.creator"), active: route.path.startsWith("/creator"), product: true },
  { to: "/guides", label: t("shared.layouts_default.guides"), active: ["/guides", "/developer-guides", "/how-to-"].some((path) => route.path.startsWith(path)) },
  { to: linkTo("/moments/create"), label: t("shared.layouts_default.moments"), active: route.path.startsWith("/moments"), product: true },
  { to: "/about", label: t("shared.common.about"), active: route.path === "/about" },
]);
const authUserInitials = computed(() => {
  const source = authUser.value?.name || authUser.value?.email || authUser.value?.phone || "U";
  return source.trim().split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part.charAt(0)).join("").toUpperCase() || "U";
});

useNavIndicator(nav, () => [route.path, copy.value]);

function handleHeaderAvatarError() {
  headerAvatarFailed.value = true;
}
function closeProfileMenu() {
  if (profileMenu.value) profileMenu.value.open = false;
}
function closeProfileMenuOutside(event: PointerEvent) {
  if (event.target instanceof Node && !profileMenu.value?.contains(event.target)) closeProfileMenu();
}
async function signOut() {
  if (signingOut.value) return;
  signingOut.value = true;
  try {
    await logout();
    confirmSignOut.value = false;
    await navigateTo("/");
  } finally {
    signingOut.value = false;
  }
}

onMounted(() => {
  if (!isAuthReady.value) void fetchMe();
  document.addEventListener("pointerdown", closeProfileMenuOutside);
});
onBeforeUnmount(() => document.removeEventListener("pointerdown", closeProfileMenuOutside));

watch(() => route.fullPath, closeProfileMenu);
watch(() => authUser.value?.avatarUrl, () => {
  // A later login may provide a different, valid profile image URL.
  headerAvatarFailed.value = false;
});
</script>

<template>
  <header class="site-header sticky top-0 hidden sm:block" :data-scrolled="scrolled ? '' : undefined">
    <div class="site-container flex h-[var(--app-header-height)] items-center justify-between gap-3">
      <div class="flex min-w-0 items-center gap-4">
        <NuxtLink :to="homePath" class="site-brand shrink-0">ChlatWork</NuxtLink>

        <!-- The launcher repeats the product links, so narrow windows drop them instead of wrapping. -->
        <nav ref="nav" class="site-nav flex items-center whitespace-nowrap">
          <button
            type="button"
            class="shell-nav-link"
            aria-haspopup="dialog"
            :aria-expanded="shellOverlay === 'apps'"
            @click="openShellOverlay('apps', $event)"
          >
            <LayoutGrid class="size-4" aria-hidden="true" />{{ t("shared.apps.title") }}
          </button>
          <NuxtLink
            v-for="link in navLinks"
            :key="link.to"
            :to="link.to"
            class="shell-nav-link"
            :class="link.product ? 'site-header-product-link' : undefined"
            :aria-current="link.active ? 'page' : undefined"
          >
            {{ link.label }}
          </NuxtLink>
        </nav>
      </div>

      <div class="flex shrink-0 items-center gap-1">
        <button
          type="button"
          class="shell-icon-button"
          :aria-label="t('shared.search_palette.title')"
          :title="t('shared.search_palette.title')"
          aria-haspopup="dialog"
          aria-keyshortcuts="Meta+K Control+K"
          @click="openShellOverlay('search')"
        >
          <Search class="size-5" aria-hidden="true" />
        </button>
        <button type="button" class="lang-toggle shell-icon-button text-xs" :aria-label="languageLabel" :title="languageLabel" @click="switchLanguage">
          {{ t("shared.components_landing_mobile_landing_page.message") }}
        </button>
        <button type="button" class="theme-toggle shell-icon-button" :aria-label="nextColorModeLabel" :title="nextColorModeLabel" @click="toggleColorMode">
          <Transition name="icon-swap" mode="out-in">
            <Sun v-if="isDark" class="size-5" aria-hidden="true" />
            <Moon v-else class="size-5" aria-hidden="true" />
          </Transition>
        </button>

        <details v-if="visibleAuthUser" ref="profileMenu" class="relative" @keydown.esc.stop.prevent="closeProfileMenu">
          <summary class="shell-icon-button cursor-pointer list-none overflow-hidden bg-[var(--app-color-accent-soft)] [&::-webkit-details-marker]:hidden" :aria-label="t('shared.common.account')">
            <img
              v-if="authUser?.avatarUrl && !headerAvatarFailed"
              :src="authUser.avatarUrl"
              alt=""
              class="size-full object-cover"
              referrerpolicy="no-referrer"
              @error="handleHeaderAvatarError"
            >
            <span v-else aria-hidden="true">{{ authUserInitials }}</span>
          </summary>
          <div class="shell-menu absolute right-0 top-full mt-2 w-60">
            <p class="truncate px-3 pb-2 pt-1.5 text-sm font-semibold">{{ visibleAuthUser.name || visibleAuthUser.email || visibleAuthUser.phone }}</p>
            <NuxtLink to="/account" class="shell-menu-item" @click="closeProfileMenu"><UserRound class="size-4" aria-hidden="true" />{{ t("shared.common.account") }}</NuxtLink>
            <NuxtLink v-if="visibleAuthUser.role === 'ADMIN'" to="/admin" class="shell-menu-item" @click="closeProfileMenu"><ShieldCheck class="size-4" aria-hidden="true" />{{ t("shared.components_admin_activity_dashboard.admin") }}</NuxtLink>
            <button type="button" class="shell-menu-item" @click="closeProfileMenu(); confirmSignOut = true"><LogOut class="size-4" aria-hidden="true" />{{ t("shared.pages_account.sign_out") }}</button>
          </div>
        </details>
        <!-- Pulled out by the button's own padding so the icon, not its hit area, meets the content edge. -->
        <button v-else type="button" class="shell-icon-button -mr-3" :aria-label="t('shared.common.sign_in')" :title="t('shared.common.sign_in')" @click="showHeaderLogin = true">
          <UserRound class="size-5" aria-hidden="true" />
        </button>
      </div>
    </div>
    <AuthLoginDialog :open="showHeaderLogin" @close="showHeaderLogin = false" />
    <ConfirmDialog
      :open="confirmSignOut"
      :title="t('shared.pages_account.sign_out_of_chlat_work')"
      :description="t('shared.pages_account.you_ll_need_to_sign_in_again_to_access')"
      :confirm-label="t('shared.pages_account.sign_out')"
      :cancel-label="t('shared.pages_account.stay_signed_in')"
      :busy="signingOut"
      :busy-label="t('shared.pages_account.signing_out')"
      @close="confirmSignOut = false"
      @confirm="signOut"
    />
  </header>
</template>
