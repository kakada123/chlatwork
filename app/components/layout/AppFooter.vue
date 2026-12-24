<script setup lang="ts">
import { useAppI18n } from "~/composables/useAppI18n";
import FooterMenuGroup from "~/components/layout/FooterMenuGroup.vue";
import { openPrivacyCookieSettings } from "~/lib/cookie-notice";

const { t } = useAppI18n();
const { copy, homePath } = useLanguage();
const footerMenuGroups = computed(() => [
  {
    title: t("shared.layouts_default.site"),
    ariaLabel: t("shared.layouts_default.footer_site_links"),
    items: [
      { label: copy.value.footer.about, to: "/about" },
      { label: copy.value.footer.contact, to: "/contact" },
      { label: t("shared.layouts_default.guides"), to: "/guides" },
      { label: t("shared.pages_posts_index.posts"), to: "/posts" },
      { label: t("shared.layouts_default.sitemap"), href: "/sitemap.xml" },
    ],
  },
  {
    title: t("shared.layouts_default.policies"),
    ariaLabel: t("shared.layouts_default.footer_policy_links"),
    items: [
      { label: t("shared.components_tools_tool_content_layout.editorial_policy"), to: "/editorial-policy" },
      { label: copy.value.footer.privacy, to: "/privacy-policy" },
      { label: copy.value.footer.terms, to: "/terms" },
      { label: copy.value.footer.cookies, to: "/cookies" },
      { label: copy.value.footer.disclaimer, to: "/disclaimer" },
    ],
  },
  {
    title: t("shared.layouts_default.support"),
    ariaLabel: t("shared.layouts_default.footer_support_links"),
    items: [
      { label: copy.value.footer.cookieNotice, action: "cookie-settings" },
      { label: copy.value.footer.coffee, to: "/buy-me-coffee" },
    ],
  },
]);

function handleFooterAction(action: string) {
  if (action === "cookie-settings") openPrivacyCookieSettings();
}
</script>

<template>
  <!-- The footer keeps trust and policy links visible on every public page. -->
  <footer class="site-footer hidden border-t sm:block">
    <div class="site-container grid gap-8 py-8 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1.75fr)] lg:gap-12">
      <div class="max-w-sm">
        <NuxtLink :to="homePath" class="site-brand">ChlatWork</NuxtLink>
        <p class="mt-3 text-sm leading-6 text-[var(--app-color-muted-text)]">
          {{ t("shared.layouts_default.chlat_work_provides_simple_online_tools_for_documents_images") }}
        </p>
      </div>

      <div class="hidden sm:grid sm:grid-cols-3 sm:gap-6">
        <FooterMenuGroup
          v-for="group in footerMenuGroups"
          :key="group.title"
          :title="group.title"
          :aria-label="group.ariaLabel"
          :items="group.items"
          @action="handleFooterAction"
        />
      </div>
    </div>
    <div class="site-container pb-6 text-xs text-[var(--app-color-muted-text)]">© 2026 ChlatWork.</div>
  </footer>
</template>
