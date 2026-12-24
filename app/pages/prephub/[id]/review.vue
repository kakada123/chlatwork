<script setup lang="ts">
import { useAppI18n } from "~/composables/useAppI18n";
import PrepWorkspace from "~/components/prephub/PrepWorkspace.vue";
definePageMeta({ middleware: "auth" });
const { t } = useAppI18n();
useSeoMeta({ title: () => `${t("prephub.name")} — ChlatWork`, robots: "noindex, nofollow" });
const route = useRoute();
</script>
<template><PrepWorkspace :id="String(route.params.id)" review /></template>
