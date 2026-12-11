<script setup lang="ts">
import { ArrowDown, AudioLines, Heart, VolumeX } from "lucide-vue-next";
import StorySky from "~/components/our-story/StorySky.vue";
import {
  STORY_CHAPTERS,
  STORY_DATE_LABEL,
  STORY_START_DATE,
  storyInviteFromHash,
  type StoryContent,
} from "~/lib/our-story";

definePageMeta({
  layout: false,
  blankCanvas: true,
  localOnly: true,
  pageTransition: false,
});

const title = "រឿងរបស់យើង · 200 ថ្ងៃ";
const description =
  "រឿងតូចមួយរបស់យើងទាំងពីរ និងអនុស្សាវរីយ៍ដែលបងចង់ចងចាំ។";
useSeoMeta({
  title,
  description,
  robots: "noindex, nofollow",
  ogTitle: title,
  ogDescription: description,
  twitterTitle: title,
  twitterDescription: description,
  twitterCard: "summary",
});
useHead({
  htmlAttrs: { lang: "km" },
  meta: [{ name: "referrer", content: "no-referrer" }],
});

const StoryChapter = defineAsyncComponent(
  () => import("~/components/our-story/StoryChapter.vue"),
);
const stage = useTemplateRef<HTMLElement>("stage");
const audio = useTemplateRef<HTMLAudioElement>("soundtrack");
const introButton = useTemplateRef<HTMLButtonElement>("intro-button");
const content = shallowRef<StoryContent>();
const loading = ref(true);
const inviteError = ref(false);
const opened = ref(false);
const musicPlaying = ref(false);
const reading = ref(false);
const active = ref(0);
const visited = ref(new Set([0]));
const collected = ref(new Set<number>());
const reduced = ref(false);
const pointer = reactive({ x: 0, y: 0 });
const progress = computed(() => (active.value + 1) / STORY_CHAPTERS.length);
const chapterNumber = computed(() => String(active.value + 1).padStart(2, "0"));
const introPhoto = computed(() =>
  content.value?.memories.find(({ id }) => id === "photos"),
);
let observer: IntersectionObserver | undefined;
let stageResize: ResizeObserver | undefined;
let motion: MediaQueryList | undefined;
let pointerFrame = 0;
let disposed = false;
let resumeSoundtrack = false;
const request = new AbortController();

function updateMotion() {
  reduced.value = motion?.matches ?? false;
}

async function loadStory() {
  const hash = window.location.hash;
  const invite = storyInviteFromHash(hash);
  try {
    content.value = await $fetch<StoryContent>("/api/our-story", {
      method: "POST",
      headers: invite ? { Authorization: `Bearer ${invite}` } : undefined,
      signal: request.signal,
    });
    // Preserve the link on a transient failure so reloading can retry the same invitation.
    if (hash)
      window.history.replaceState(
        window.history.state,
        "",
        window.location.pathname + window.location.search,
      );
  } catch (error) {
    if (!disposed)
      inviteError.value = (error as { statusCode?: number }).statusCode === 401;
  } finally {
    if (!disposed) loading.value = false;
  }
}

function activate(index: number) {
  active.value = index;
  visited.value.add(index);
}

watch(content, async () => {
  await nextTick();
  const scroller = stage.value;
  if (disposed || !scroller || !content.value) return;
  stageResize = new ResizeObserver(() => {
    observer?.disconnect();
    // Root margin percentages use the viewport width, even on the vertical axis.
    const inset = Math.max(0, Math.floor(scroller.clientHeight / 2) - 2);
    observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting)
            activate(Number((entry.target as HTMLElement).dataset.chapter));
        }
      },
      { root: scroller, rootMargin: `-${inset}px 0px` },
    );
    scroller
      .querySelectorAll("[data-chapter]")
      .forEach((section) => observer?.observe(section));
  });
  stageResize.observe(scroller);
});

async function goTo(index: number) {
  const section = stage.value?.querySelector<HTMLElement>(
    `[data-chapter="${index}"]`,
  );
  if (!section || !stage.value) return;
  visited.value.add(index);
  const top =
    section.getBoundingClientRect().top -
    stage.value.getBoundingClientRect().top +
    stage.value.scrollTop;
  stage.value.scrollTo({ top, behavior: reduced.value ? "instant" : "smooth" });
  await nextTick();
  (section.querySelector<HTMLElement>("h1, h2") ?? section).focus({
    preventScroll: true,
  });
}

function movePointer(event: PointerEvent) {
  if (reduced.value || event.pointerType !== "mouse" || !stage.value) return;
  const { width, height, left, top } = stage.value.getBoundingClientRect();
  const x = ((event.clientX - left) / width) * 2 - 1;
  const y = ((event.clientY - top) / height) * 2 - 1;
  if (pointerFrame) cancelAnimationFrame(pointerFrame);
  pointerFrame = requestAnimationFrame(() => {
    pointerFrame = 0;
    pointer.x = x;
    pointer.y = y;
  });
}

function resetPointer() {
  if (pointerFrame) cancelAnimationFrame(pointerFrame);
  pointerFrame = 0;
  pointer.x = pointer.y = 0;
}

async function toggleMusic() {
  const track = audio.value;
  if (!track) return;
  if (!track.paused) {
    track.pause();
    return;
  }
  if (reading.value) return;
  track.volume = 0.35;
  try {
    await track.play();
  } catch {
    // The control stays available if the browser requires a fresh playback gesture.
  }
}

function openEnvelope() {
  if (!content.value) return;
  if (opened.value) {
    goTo(1);
    return;
  }
  opened.value = true;
  if (window.matchMedia("(pointer: coarse)").matches) navigator.vibrate?.(18);
  if (!musicPlaying.value) void toggleMusic();
}

async function openCoverEnvelope() {
  openEnvelope();
  // The cover button disappears after opening, so keep keyboard focus in the invitation.
  await nextTick();
  introButton.value?.focus({ preventScroll: true });
}

function setReading(playing: boolean) {
  if (reading.value === playing) return;
  reading.value = playing;
  if (playing) {
    resumeSoundtrack = musicPlaying.value;
    audio.value?.pause();
  } else if (resumeSoundtrack) {
    resumeSoundtrack = false;
    void toggleMusic();
  }
}

onMounted(() => {
  motion = window.matchMedia("(prefers-reduced-motion: reduce)");
  motion.addEventListener("change", updateMotion);
  updateMotion();
  void loadStory();
});

onBeforeUnmount(() => {
  disposed = true;
  request.abort();
  stageResize?.disconnect();
  observer?.disconnect();
  motion?.removeEventListener("change", updateMotion);
  resetPointer();
  audio.value?.pause();
});
</script>

<template>
  <main class="story" lang="km" :style="{ '--story-progress': progress }">
    <header class="story-top">
      <button
        class="story-mark"
        type="button"
        :aria-label="active === 0 ? 'ត្រឡប់ទៅលិខិតអញ្ជើញ' : 'ត្រឡប់ក្រោយ'"
        @click="goTo(Math.max(0, active - 1))"
      >
        <span class="story-mark-icon" aria-hidden="true"
          >K<span>&amp;</span>N</span
        >
        <span>{{ active === 0 ? "រឿងរបស់យើង" : "ត្រឡប់ក្រោយ" }}</span>
      </button>
      <button
        v-if="content"
        class="story-sound"
        type="button"
        :aria-pressed="musicPlaying"
        :aria-label="musicPlaying ? 'បិទសំឡេង' : 'បើកសំឡេង'"
        :disabled="reading"
        @click="toggleMusic"
      >
        <AudioLines v-if="musicPlaying" :size="17" aria-hidden="true" />
        <VolumeX v-else :size="17" aria-hidden="true" />
        <span>{{ musicPlaying ? "បិទសំឡេង" : "បើកសំឡេង" }}</span>
      </button>
    </header>
    <audio
      v-if="content"
      ref="soundtrack"
      src="/audio/blue.m4a"
      loop
      preload="none"
      @play="musicPlaying = true"
      @pause="musicPlaying = false"
    />

    <div
      ref="stage"
      class="story-stage"
      tabindex="0"
      aria-label="ជំពូកនៃរឿងរបស់យើង"
      @pointermove="movePointer"
      @pointerleave="resetPointer"
    >
      <section
        class="story-scene story-intro"
        data-chapter="0"
        aria-labelledby="story-title"
      >
        <StorySky
          :active="active === 0"
          :reduced="reduced"
          :pointer="pointer"
          :chapter="0"
          :celebration="Number(opened)"
        />
        <div class="story-hero">
          <div
            class="story-hero-copy"
            :class="{ 'story-hero-copy--open': opened }"
          >
            <p class="story-kicker">
              <span></span>
              <time :datetime="STORY_START_DATE">{{ STORY_DATE_LABEL }}</time>
            </p>
            <h1 id="story-title" tabindex="-1">
              200 ថ្ងៃ <em>{{ content?.invitation.subtitle ?? "របស់យើង" }}</em>
            </h1>
            <p v-if="!opened" class="story-description">
              {{ description }}
            </p>
            <div v-if="opened && content" class="story-open-note" role="status">
              <p v-for="paragraph in content.invitation.message" :key="paragraph">
                {{ paragraph }}
              </p>
            </div>
            <button
              v-if="content"
              ref="intro-button"
              class="story-primary"
              type="button"
              @click="openEnvelope"
            >
              {{ opened ? "បន្ត" : "បើកសំបុត្រ" }}
              <ArrowDown v-if="opened" :size="17" aria-hidden="true" />
              <Heart v-else :size="17" aria-hidden="true" />
            </button>
            <p v-else-if="!loading" class="story-access" role="status">
              {{
                inviteError
                  ? "សូមបើកតំណអញ្ជើញផ្ទាល់ខ្លួនរបស់អូន។"
                  : "មិនអាចបើកទំព័របានទេ។ សូមព្យាយាមម្តងទៀត។"
              }}
            </p>
          </div>

          <div
            class="story-cover"
            :style="{ '--pointer-x': pointer.x, '--pointer-y': pointer.y }"
            :class="{ 'story-cover--open': opened }"
          >
            <div
              class="story-orbit story-orbit--outer"
              aria-hidden="true"
            ></div>
            <div
              class="story-orbit story-orbit--inner"
              aria-hidden="true"
            ></div>
            <span class="story-spark story-spark--top" aria-hidden="true"
              >✧</span
            >
            <span class="story-spark story-spark--bottom" aria-hidden="true"
              >✦</span
            >
            <figure class="story-portrait">
              <img
                v-if="introPhoto?.src"
                :src="introPhoto.src"
                :style="{ objectPosition: introPhoto.position }"
                :alt="introPhoto.title"
              />
              <span v-else class="story-portrait-heart" aria-hidden="true"
                >♡</span
              >
            </figure>
            <button
              v-if="content && !opened"
              class="story-envelope"
              type="button"
              :aria-label="`បើកសំបុត្រ · ${content.invitation.recipient}`"
              @click="openCoverEnvelope"
            >
              <span class="story-envelope-fold" aria-hidden="true"></span>
              <span class="story-envelope-seal" aria-hidden="true">♥</span>
              <span class="story-envelope-label">{{ content.invitation.recipient }}</span>
            </button>
          </div>
        </div>
        <button
          v-if="content && opened"
          class="story-scroll-cue"
          type="button"
          @click="goTo(1)"
        >
          <ArrowDown :size="13" aria-hidden="true" />
          <span>អូសឡើងដើម្បីអានបន្ត</span>
        </button>
      </section>

      <template v-if="content">
        <section
          v-for="(chapter, index) in STORY_CHAPTERS.slice(1)"
          :id="chapter.id"
          :key="chapter.id"
          class="story-scene story-chapter"
          :data-chapter="index + 1"
          :data-active="active === index + 1"
          :aria-label="chapter.title"
          tabindex="-1"
        >
          <StoryChapter
            v-if="visited.has(index + 1) || Math.abs(active - index - 1) <= 1"
            :chapter="index + 1"
            :active="active === index + 1"
            :content="content"
            :pointer="pointer"
            :reduced="reduced"
            :collected="collected"
            @collect="collected.add($event)"
            @reading="setReading"
          />
        </section>
      </template>
    </div>

    <template v-if="content">
      <nav class="story-dots" aria-label="ទៅកាន់ជំពូក">
        <button
          v-for="(chapter, index) in STORY_CHAPTERS"
          :key="chapter.id"
          type="button"
          :aria-label="chapter.title"
          :aria-current="active === index ? 'step' : undefined"
          @click="goTo(index)"
        >
          <span aria-hidden="true"></span>
        </button>
      </nav>
      <div class="story-progress" aria-hidden="true">
        <span>
          {{ chapterNumber }} <span>/</span>
          {{ String(STORY_CHAPTERS.length).padStart(2, "0") }}
        </span>
        <span class="story-progress-line"></span>
        <span>{{ STORY_CHAPTERS[active]?.title }}</span>
      </div>
    </template>
  </main>
</template>

<style src="~/assets/css/our-story.css"></style>
