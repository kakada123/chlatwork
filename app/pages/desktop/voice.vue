<script setup lang="ts">
// The desktop app opens this page instead of the tool page: the studio alone, without the
// site's header, navigation, guides, footer or ads, so the window is all workspace.
definePageMeta({ layout: false, blankCanvas: true, calmBackdrop: true, pageTransition: false });

const { l } = useVoiceSettings();
const { user, isReady, fetchMe, logout } = useAuth();
const text = ref("");
const problem = ref("");

useSeoMeta({
  title: "ChlatWork Voice Studio",
  robots: "noindex, nofollow",
});

onMounted(() => {
  if (!isReady.value) void fetchMe();
});
</script>

<template>
  <div class="desk">
    <header class="desk-bar">
      <strong>ChlatWork Voice Studio</strong>
      <template v-if="user">
        <span class="desk-name">{{ user.name }}</span>
        <button type="button" class="desk-out" @click="logout">
          {{ l("Sign out", "ចាកចេញ") }}
        </button>
      </template>
    </header>

    <main class="desk-main">
      <VoiceStudio v-if="user" v-model="text" />
      <section v-else-if="isReady" class="desk-sign">
        <h1>{{ l("Sign in to use Voice Studio", "ចូលគណនីដើម្បីប្រើ Voice Studio") }}</h1>
        <p v-if="problem" role="alert">{{ problem }}</p>
        <!-- The buttons return to this page, so signing in never leaves the studio window. -->
        <AuthSocialAuthButtons @success="problem = ''" @error="problem = $event" />
      </section>
    </main>
  </div>
</template>

<style scoped>
.desk {
  display: flex;
  min-height: 100dvh;
  flex-direction: column;
  background: var(--app-color-page-bg);
}
.desk-bar {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  padding: 0.5rem 1rem;
  font-size: 0.875rem;
  border-bottom: 1px solid color-mix(in srgb, currentColor 12%, transparent);
}
.desk-name {
  margin-left: auto;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  opacity: 0.7;
}
.desk-out {
  border-radius: 0.5rem;
  padding: 0.25rem 0.625rem;
  border: 1px solid color-mix(in srgb, currentColor 20%, transparent);
}
.desk-main {
  flex: 1;
  min-width: 0;
  padding: 0.75rem 1rem 0;
}
.desk-sign {
  max-width: 26rem;
  margin: 12vh auto 0;
  display: grid;
  gap: 1rem;
}
.desk-sign h1 {
  font-size: 1.25rem;
  font-weight: 600;
}
.desk-sign p {
  color: #b91c1c;
  font-size: 0.875rem;
}
</style>
