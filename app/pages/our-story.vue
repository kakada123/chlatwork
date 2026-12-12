<script setup lang="ts">
import {
  ArrowDown,
  AudioLines,
  ChevronDown,
  Heart,
  VolumeX,
} from "lucide-vue-next";
import StoryParticles from "~/components/our-story/StoryParticles.vue";
import StorySky from "~/components/our-story/StorySky.vue";
import StorySticker from "~/components/our-story/StorySticker.vue";
import StoryText from "~/components/our-story/StoryText.vue";
import { provideStoryEditor } from "~/composables/useStoryEditor";
import {
  provideStoryMotion,
  vStoryMagnetic,
  type StoryBurstOptions,
  type StoryParticleKind,
} from "~/composables/useStoryMotion";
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
  "អរគុណដែលចូលមកក្នុងជីវិតបង☺️🥰";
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
const envelope = useTemplateRef<HTMLElement>("envelope");
const glow = useTemplateRef<HTMLElement>("glow");
const particles =
  useTemplateRef<InstanceType<typeof StoryParticles>>("particles");
const content = shallowRef<StoryContent>();
const loading = ref(true);
const inviteError = ref(false);
const opened = ref(false);
const opening = ref(false);
const musicPlaying = ref(false);
const reading = ref(false);
const active = ref(0);
const visited = ref(new Set([0]));
const collected = ref(new Set<number>());
const reduced = ref(false);
const fine = ref(false);
const idle = ref(false);
const pointer = reactive({ x: 0, y: 0 });
const progress = computed(() => (active.value + 1) / STORY_CHAPTERS.length);
const chapterNumber = computed(() => String(active.value + 1).padStart(2, "0"));
const introPhoto = computed(() => {
  const cover = content.value?.invitation.cover;
  if (cover) return cover;
  const memory = content.value?.memories.find(({ src }) => src);
  return memory?.src
    ? { src: memory.src, alt: memory.title, position: memory.position }
    : undefined;
});
// The wording editor exists only on a local dev server; production builds drop it.
const editing = import.meta.dev;
const StoryEditor = editing
  ? defineAsyncComponent(() => import("~/components/our-story/StoryEditor.vue"))
  : undefined;
const editorSection = ref<string>();
if (editing) provideStoryEditor((section) => (editorSection.value = section));
let observer: IntersectionObserver | undefined;
let stageResize: ResizeObserver | undefined;
let motion: MediaQueryList | undefined;
let finePointer: MediaQueryList | undefined;
let idleTimer: ReturnType<typeof setTimeout> | undefined;
let lastActivity = 0;
const timers = new Set<ReturnType<typeof setTimeout>>();
let pointerFrame = 0;
let disposed = false;
let resumeSoundtrack = false;
const request = new AbortController();

function updateMotion() {
  reduced.value = motion?.matches ?? false;
  fine.value = finePointer?.matches ?? false;
}

function later(callback: () => void, delay: number) {
  const timer = setTimeout(() => {
    timers.delete(timer);
    if (!disposed) callback();
  }, delay);
  timers.add(timer);
}

function burst(
  x: number,
  y: number,
  kind?: StoryParticleKind,
  count?: number,
  options?: StoryBurstOptions,
) {
  particles.value?.burst(x, y, kind, count, options);
}

provideStoryMotion({ reduced, fine, idle, burst });

// After a quiet moment, gentle hints invite the visitor to keep exploring.
function scheduleIdle() {
  clearTimeout(idleTimer);
  idleTimer = setTimeout(() => (idle.value = true), 7000);
}

function markActivity() {
  const now = performance.now();
  if (idle.value) idle.value = false;
  if (now - lastActivity < 400) return;
  lastActivity = now;
  scheduleIdle();
}

function answerPress(event: MouseEvent) {
  const control = (event.target as Element | null)?.closest("button");
  if (!control) return;
  if (event.detail === 0) {
    const { left, top, width, height } = control.getBoundingClientRect();
    particles.value?.ripple(left + width / 2, top + height / 2);
  } else particles.value?.ripple(event.clientX, event.clientY);
}

function tapHearts(event: PointerEvent) {
  markActivity();
  // Touch has no hover, so a tap on the scene itself answers with a few hearts.
  if (event.pointerType === "mouse" || !event.isPrimary) return;
  if ((event.target as Element | null)?.closest("button, a, [data-no-tap]"))
    return;
  burst(event.clientX, event.clientY, "hearts", 5);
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

watch(content, async (next, previous) => {
  // Live edits replace the content object; the chapters themselves never change.
  if (!next || previous) return;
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
  markActivity();
  if (reduced.value || event.pointerType !== "mouse" || !stage.value) return;
  const scroller = stage.value;
  const { width, height, left, top } = scroller.getBoundingClientRect();
  const x = ((event.clientX - left) / width) * 2 - 1;
  const y = ((event.clientY - top) / height) * 2 - 1;
  const { clientX, clientY } = event;
  if (pointerFrame) cancelAnimationFrame(pointerFrame);
  pointerFrame = requestAnimationFrame(() => {
    pointerFrame = 0;
    pointer.x = x;
    pointer.y = y;
    // Parallax layers read these directly, so pointer motion never re-renders Vue components.
    scroller.style.setProperty("--px", x.toFixed(3));
    scroller.style.setProperty("--py", y.toFixed(3));
    if (glow.value) {
      glow.value.style.opacity = "1";
      glow.value.style.transform = `translate3d(${clientX}px, ${clientY}px, 0)`;
    }
  });
}

function resetPointer() {
  if (pointerFrame) cancelAnimationFrame(pointerFrame);
  pointerFrame = 0;
  pointer.x = pointer.y = 0;
  stage.value?.style.removeProperty("--px");
  stage.value?.style.removeProperty("--py");
  if (glow.value) glow.value.style.opacity = "0";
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

async function openEnvelope() {
  if (!content.value || opening.value) return;
  if (opened.value) {
    goTo(1);
    return;
  }
  if (window.matchMedia("(pointer: coarse)").matches) navigator.vibrate?.(18);
  // Start the soundtrack inside the click so browsers accept it as a user gesture.
  if (!musicPlaying.value) void toggleMusic();
  if (reduced.value || !envelope.value) {
    opened.value = true;
    return;
  }
  // The flap lifts first, then the letter rises and hearts escape before the copy changes.
  opening.value = true;
  const seal = envelope.value.getBoundingClientRect();
  const x = seal.left + seal.width / 2;
  const y = seal.top + seal.height * 0.3;
  await new Promise<void>((resolve) => {
    later(() => {
      burst(x, y, "hearts", 16, { angle: -90, spread: 120, speed: 1.1 });
      burst(x, y, "petals", 12, { angle: -90, spread: 160, speed: 0.9 });
    }, 520);
    later(() => {
      opened.value = true;
      opening.value = false;
      resolve();
    }, 1250);
  });
}

async function openCoverEnvelope() {
  await openEnvelope();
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
  finePointer = window.matchMedia("(hover: hover) and (pointer: fine)");
  motion.addEventListener("change", updateMotion);
  finePointer.addEventListener("change", updateMotion);
  window.addEventListener("keydown", markActivity);
  updateMotion();
  scheduleIdle();
  void loadStory();
});

onBeforeUnmount(() => {
  disposed = true;
  clearTimeout(idleTimer);
  timers.forEach(clearTimeout);
  timers.clear();
  window.removeEventListener("keydown", markActivity);
  finePointer?.removeEventListener("change", updateMotion);
  request.abort();
  stageResize?.disconnect();
  observer?.disconnect();
  motion?.removeEventListener("change", updateMotion);
  resetPointer();
  audio.value?.pause();
});
</script>

<template>
  <main
    class="story"
    :class="{ 'story--idle': idle && content }"
    lang="km"
    :data-motion="reduced ? 'reduced' : 'full'"
    :style="{ '--story-progress': progress }"
    @click.capture="answerPress"
  >
    <StoryParticles ref="particles" :reduced="reduced" :fine="fine" />
    <div v-if="fine && !reduced" ref="glow" class="story-glow" aria-hidden="true"></div>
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
        v-story-magnetic="0.2"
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
      src="/audio/our-story-song.m4a"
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
      @pointerdown="tapHearts"
      @scroll.passive="markActivity"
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
              <StoryText
                v-for="(paragraph, index) in content.invitation.message"
                :key="paragraph"
                :text="paragraph"
                :delay="index * 650"
              />
            </div>
            <div v-if="content" class="story-cta">
              <button
                ref="intro-button"
                v-story-magnetic
                class="story-primary"
                :class="{ 'story-primary--invite': !opened }"
                type="button"
                data-story-hint
                @click="openEnvelope"
              >
                {{ opened ? "បន្ត" : "បើកសំបុត្រ" }}
                <ArrowDown v-if="opened" :size="17" aria-hidden="true" />
                <Heart v-else :size="17" aria-hidden="true" />
              </button>
              <span class="story-cta-sparkles" aria-hidden="true"
                ><i>✦</i><i>♥</i><i>✧</i></span
              >
            </div>
            <p v-if="!content && !loading" class="story-access" role="status">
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
            :class="{
              'story-cover--open': opened,
              'story-cover--opening': opening,
            }"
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
                :alt="introPhoto.alt"
              />
              <span v-else class="story-portrait-heart" aria-hidden="true"
                >♡</span
              >
            </figure>
            <Transition name="story-envelope">
              <div v-if="content && !opened" class="story-envelope-float">
                <button
                  ref="envelope"
                  class="story-envelope"
                  type="button"
                  data-story-hint
                  :aria-label="`បើកសំបុត្រ · ${content.invitation.recipient}`"
                  @click="openCoverEnvelope"
                >
                  <span class="story-envelope-letter" aria-hidden="true"
                    >♡</span
                  >
                  <span class="story-envelope-pocket" aria-hidden="true"></span>
                  <span class="story-envelope-fold" aria-hidden="true"></span>
                  <span class="story-envelope-seal" aria-hidden="true">♥</span>
                  <span class="story-envelope-label">{{
                    content.invitation.recipient
                  }}</span>
                </button>
                <span class="story-hand" aria-hidden="true">👉</span>
              </div>
            </Transition>
            <StorySticker
              v-if="content"
              class="story-cover-bear"
              kind="bear"
              :mood="opening ? 'excited' : opened ? 'happy' : 'idle'"
              :active="active === 0"
              label="ឱបតុក្កតាខ្លាឃ្មុំ"
              reaction="🤗"
            />
          </div>
        </div>
        <button
          v-if="content && opened"
          class="story-scroll-cue"
          type="button"
          @click="goTo(1)"
        >
          <span class="story-scroll-arrows" aria-hidden="true"
            ><ArrowDown :size="13" /><ArrowDown :size="13"
          /></span>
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
            :visited-count="visited.size"
            @collect="collected.add($event)"
            @reading="setReading"
            @navigate="goTo"
          />
          <button
            v-if="index + 2 < STORY_CHAPTERS.length"
            class="story-next"
            type="button"
            :aria-label="`បន្ត · ${STORY_CHAPTERS[index + 2]?.title}`"
            @click="goTo(index + 2)"
          >
            <ChevronDown :size="20" aria-hidden="true" />
          </button>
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
      <component
        :is="StoryEditor"
        v-if="StoryEditor"
        v-model:section="editorSection"
        :content="content"
        :chapter="active"
        @preview="content = $event"
      />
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
<style src="~/assets/css/our-story-magic.css"></style>
