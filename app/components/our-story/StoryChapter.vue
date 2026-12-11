<script setup lang="ts">
import { Check, Heart, Sparkles, Ticket, X } from "lucide-vue-next";
import StorySky from "./StorySky.vue";
import StoryMemories from "./StoryMemories.vue";
import {
  STORY_MILESTONE_DAYS,
  STORY_START_DATE,
  storyTotals,
  type StoryContent,
} from "~/lib/our-story";

const props = defineProps<{
  chapter: number;
  active: boolean;
  content: StoryContent;
  pointer: { x: number; y: number };
  reduced: boolean;
  collected: Set<number>;
}>();
const emit = defineEmits<{
  collect: [id: number];
  reading: [playing: boolean];
}>();
const panel = useTemplateRef<HTMLElement>("panel");
const recording = useTemplateRef<HTMLAudioElement>("recording");
const discovered = ref(new Set<number>());
const reason = ref<number>();
const openTicket = ref<number>();
const growth = ref(false);
const joined = ref(false);
const infinity = ref(false);
const letterOpen = ref(false);
const extraOpen = ref(false);
const kisses = ref(0);
const celebration = ref(0);
const holdProgress = ref(0);
const scratchPoints = ref<{ x: number; y: number }[]>([]);
const scratched = ref(false);
const currentCue = ref(-1);
const voicePlaying = ref(false);
const finaleMemory = ref<StoryContent["memories"][number]>();
const totals = ref(storyTotals(0));
const numberFormat = new Intl.NumberFormat("en");
const units = ["Days", "Hours", "Minutes", "Seconds"];
const constellation = [
  { x: 20, y: 30 },
  { x: 34, y: 15 },
  { x: 50, y: 53 },
  { x: 71, y: 25 },
  { x: 78, y: 63 },
  { x: 36, y: 78 },
];
const secretChapter = [1, 2, 5, 6].includes(props.chapter);
let stageTimer: ReturnType<typeof setTimeout> | undefined;
let counterFrame = 0;
let holdFrame = 0;
let holding: number | undefined;
let scratchPointer: number | undefined;
let scratchDragged = false;

function discover(index: number) {
  const newHeart = !discovered.value.has(index);
  discovered.value.add(index);
  reason.value = index;
  if (newHeart && discovered.value.size === props.content.reasons.length)
    celebration.value += 1;
}

function completeHold() {
  if (holdProgress.value === 100) return;
  holdProgress.value = 100;
  celebration.value += 1;
  navigator.vibrate?.(32);
}

function pressHeart(event: PointerEvent) {
  if (!event.isPrimary || event.button !== 0 || holdProgress.value === 100)
    return;
  const control = event.currentTarget as HTMLElement;
  control.setPointerCapture(event.pointerId);
  holding = event.pointerId;
  const start = performance.now();
  const original = holdProgress.value;
  function grow(now: number) {
    const progress = original + (now - start) / 14;
    if (progress >= 100) completeHold();
    else {
      holdProgress.value = progress;
      holdFrame = requestAnimationFrame(grow);
    }
  }
  holdFrame = requestAnimationFrame(grow);
}

function releaseHeart(event?: PointerEvent) {
  if (event && holding !== event.pointerId) return;
  if (holdFrame) cancelAnimationFrame(holdFrame);
  holdFrame = 0;
  holding = undefined;
}

function tapHeart() {
  if (holdProgress.value >= 80) completeHold();
  else holdProgress.value += 20;
}

function scratch(event: PointerEvent) {
  if (scratched.value) return;
  const surface = event.currentTarget as HTMLElement;
  if (event.type === "pointerdown" && event.isPrimary && event.button === 0) {
    scratchPointer = event.pointerId;
    scratchDragged = false;
    surface.setPointerCapture(event.pointerId);
  }
  if (scratchPointer !== event.pointerId) return;
  const bounds = surface.getBoundingClientRect();
  const x = Math.round(((event.clientX - bounds.left) / bounds.width) * 300);
  const y = Math.round(((event.clientY - bounds.top) / bounds.height) * 52);
  if (x < 0 || x > 300 || y < 0 || y > 52) return;
  if (
    scratchPoints.value.some(
      (point) => Math.hypot((point.x - x) / 15, (point.y - y) / 9) < 1,
    )
  )
    return;
  scratchPoints.value.push({ x, y });
  if (event.type === "pointermove") scratchDragged = true;
  if (scratchPoints.value.length >= 14) scratched.value = true;
}

function revealScratch(event: MouseEvent) {
  if (!scratchDragged || event.detail === 0) scratched.value = true;
}

function readLetter() {
  const voice = recording.value;
  if (voice) {
    letterOpen.value = true;
    if (voice.paused) void voice.play().catch(() => undefined);
    else voice.pause();
    return;
  }
  letterOpen.value = !letterOpen.value;
}

function syncVoice() {
  const elapsed = recording.value?.currentTime ?? 0;
  currentCue.value = props.content.letter.findLastIndex(
    ({ at }) => at <= elapsed,
  );
}

function setVoicePlaying(playing: boolean) {
  voicePlaying.value = playing;
  if (playing) syncVoice();
  else currentCue.value = -1;
  emit("reading", playing);
}

function illuminate() {
  if (growth.value) return;
  growth.value = true;
  celebration.value += 1;
}

function finale() {
  if (!infinity.value) infinity.value = true;
  celebration.value += 1;
}

function animateCounter() {
  const started = performance.now();
  const milestone = STORY_MILESTONE_DAYS * 86400;
  function count(now: number) {
    const elapsed = props.reduced ? 1 : Math.min(1, (now - started) / 1800);
    totals.value = storyTotals(milestone * (1 - (1 - elapsed) ** 3));
    if (elapsed < 1) counterFrame = requestAnimationFrame(count);
  }
  counterFrame = requestAnimationFrame(count);
}

watch(
  () => [props.active, props.reduced] as const,
  ([active, reduced], _, onCleanup) => {
    if (!active) {
      releaseHeart();
      recording.value?.pause();
      return;
    }
    if (props.chapter === 1)
      stageTimer = setTimeout(
        () => {
          joined.value = true;
        },
        reduced ? 0 : 1000,
      );
    if (props.chapter === 3) animateCounter();
    if (props.chapter === 5)
      stageTimer = setTimeout(illuminate, reduced ? 0 : 4800);
    if (props.chapter === 8)
      stageTimer = setTimeout(finale, reduced ? 0 : 1100);

    onCleanup(() => {
      clearTimeout(stageTimer);
      cancelAnimationFrame(counterFrame);
    });
  },
  { immediate: true, flush: "post" },
);

watch(
  () => [panel.value, props.active, props.reduced] as const,
  ([element, active, reduced], _, onCleanup) => {
    if (!element || !active || reduced) return;
    const offset = props.chapter % 2 ? 22 : -16;
    const animation = element.animate(
      [
        { opacity: 0.24, transform: `translateY(${offset}px)` },
        { opacity: 1, transform: "translateY(0)" },
      ],
      { duration: 760, easing: "cubic-bezier(.2,.65,.3,1)" },
    );
    onCleanup(() => animation.cancel());
  },
  { flush: "post" },
);

onBeforeUnmount(() => {
  releaseHeart();
  recording.value?.pause();
});
</script>

<template>
  <StorySky
    :active="active"
    :reduced="reduced"
    :pointer="pointer"
    :chapter="chapter"
    :celebration="celebration"
  />
  <div
    ref="panel"
    class="story-panel"
    :class="{ 'story-panel--split': [1, 2, 4, 6].includes(chapter) }"
  >
    <template v-if="chapter === 1">
      <div class="story-copy">
        <p class="story-kicker"><span></span> The beginning</p>
        <h2 tabindex="-1">The day our <em>story began.</em></h2>
        <p>Two lives crossed paths. I’m so glad ours did.</p>
      </div>
      <div
        class="story-alignment"
        :class="{ 'story-alignment--joined': joined }"
      >
        <span class="story-alignment-star" aria-hidden="true">✦</span>
        <span class="story-alignment-star" aria-hidden="true">✦</span>
        <div class="story-alignment-orbit" aria-hidden="true"></div>
        <time :datetime="STORY_START_DATE">27 May 2026</time>
        <span>Where it all started</span>
      </div>
    </template>

    <template v-else-if="chapter === 2">
      <div class="story-copy">
        <p class="story-kicker"><span></span> Our memories</p>
        <h2 tabindex="-1">My favorite <em>moments with you.</em></h2>
        <p>
          If I could go back to any of these days, I’d spend them with you all
          over again.
        </p>
      </div>
      <StoryMemories :memories="content.memories" :pointer="pointer" />
    </template>

    <template v-else-if="chapter === 3">
      <div class="story-copy">
        <p class="story-kicker"><span></span> Our time</p>
        <h2 tabindex="-1">200 days <em>in numbers.</em></h2>
      </div>
      <dl class="story-totals">
        <div v-for="(unit, index) in units" :key="unit">
          <dt>{{ unit }}</dt>
          <dd>{{ numberFormat.format(totals[index] ?? 0) }}</dd>
        </div>
      </dl>
      <p class="story-line">
        But no number can measure how much you mean to me.
      </p>
    </template>

    <template v-else-if="chapter === 4">
      <div class="story-copy">
        <p class="story-kicker"><span></span> All the little things</p>
        <h2 tabindex="-1">Why I keep <em>choosing you.</em></h2>
        <p>Catch a heart to find out what’s inside.</p>
        <p class="story-reason" role="status">
          {{ reason === undefined ? "" : content.reasons[reason] }}
        </p>
      </div>
      <div class="story-constellation">
        <div
          class="story-love-meter"
          aria-hidden="true"
          :style="{
            '--heart-fill': `${(discovered.size / content.reasons.length) * 100}%`,
          }"
        >
          <span>♥</span><span>♥</span>
        </div>
        <button
          v-for="(_, index) in content.reasons"
          :key="index"
          class="story-reason-heart"
          type="button"
          :aria-label="`Reason ${index + 1}`"
          :aria-pressed="discovered.has(index)"
          :style="{
            left: constellation[index]?.x + '%',
            top: constellation[index]?.y + '%',
            '--heart-delay': `-${index * 0.6}s`,
          }"
          @pointerenter="$event.pointerType === 'mouse' && discover(index)"
          @click="discover(index)"
        >
          <Heart :size="22" aria-hidden="true" />
        </button>
        <p>{{ discovered.size }} / {{ content.reasons.length }} hearts found</p>
      </div>
    </template>

    <template v-else-if="chapter === 5">
      <div
        class="story-sun"
        :class="{ 'story-sun--lit': growth }"
        aria-hidden="true"
      ></div>
      <div class="story-copy">
        <p class="story-kicker"><span></span> Growing together</p>
        <h2 tabindex="-1">Not every day <em>was perfect.</em></h2>
        <p>
          We’ve had to slow down, listen better, and give each other room to
          explain. I’m glad we keep coming back to the same conversation with
          softer words and a little more patience.
        </p>
      </div>
      <p class="story-line">Even on difficult days, I still want us.</p>
      <button
        v-if="!growth"
        class="story-quiet"
        type="button"
        @click="illuminate"
      >
        Let the light in <Sparkles :size="15" />
      </button>
    </template>

    <template v-else-if="chapter === 6">
      <div class="story-copy">
        <p class="story-kicker"><span></span> Our future</p>
        <h2 tabindex="-1">So many things <em>left to do.</em></h2>
        <p>Pick a ticket. The other side has a promise for you.</p>
      </div>
      <div class="story-tickets">
        <button
          v-for="(ticket, index) in content.future"
          :key="ticket.title"
          class="story-ticket"
          type="button"
          :aria-label="ticket.title"
          :aria-expanded="openTicket === index"
          @click="openTicket = openTicket === index ? undefined : index"
        >
          <span class="story-ticket-icon"
            ><Ticket :size="22" aria-hidden="true"
          /></span>
          <span
            class="story-ticket-fold"
            :class="{ 'story-ticket-fold--turned': openTicket === index }"
          >
            <span :aria-hidden="openTicket === index">{{ ticket.title }}</span>
            <span :aria-hidden="openTicket !== index">{{
              ticket.promise
            }}</span>
          </span>
        </button>
      </div>
    </template>

    <template v-else-if="chapter === 7">
      <div class="story-copy">
        <p class="story-kicker"><span></span> From my heart</p>
        <h2 tabindex="-1">A letter to my <em>favorite person.</em></h2>
      </div>
      <audio
        v-if="content.voice"
        ref="recording"
        :src="content.voice"
        preload="none"
        @play="setVoicePlaying(true)"
        @pause="setVoicePlaying(false)"
        @timeupdate="syncVoice"
        @ended="setVoicePlaying(false)"
      />
      <button
        class="story-primary"
        type="button"
        :aria-expanded="letterOpen"
        @click="readLetter"
      >
        {{
          content.voice
            ? voicePlaying
              ? "Pause recording"
              : "Listen to my letter"
            : letterOpen
              ? "Fold my letter"
              : "Unfold my letter"
        }}
        <Heart :size="16" aria-hidden="true" />
      </button>
      <div v-if="letterOpen" class="story-paper">
        <p
          v-for="(line, index) in content.letter"
          :key="line.at"
          :class="{ 'story-paper-cue': currentCue === index }"
        >
          {{ line.text }}
        </p>
      </div>
    </template>

    <template v-else-if="chapter === 8">
      <p class="story-kicker"><span></span> Beyond 200 <span></span></p>
      <div
        class="story-infinity"
        :class="{ 'story-infinity--beyond': infinity }"
      >
        <span aria-hidden="true">200</span><span aria-hidden="true">∞</span>
        <button
          v-for="(memory, index) in content.memories"
          :key="memory.src"
          class="story-finale-star"
          type="button"
          :style="{ '--star': index }"
          :aria-label="`Revisit ${memory.title}`"
          @click="finaleMemory = memory"
        >
          ✦
        </button>
      </div>
      <h2 tabindex="-1">200 is only <em>the beginning.</em></h2>
      <p class="story-line">I’d choose you again, babeee.</p>
      <div class="story-finale-actions">
        <button
          class="story-primary story-hold"
          type="button"
          :style="{ '--hold-fill': holdProgress + '%' }"
          @pointerdown="pressHeart"
          @pointerup="releaseHeart"
          @pointercancel="releaseHeart"
          @lostpointercapture="releaseHeart"
          @click="tapHeart"
        >
          {{ holdProgress === 100 ? "So much love ♡" : "Hold to send love" }}
          <Heart :size="16" aria-hidden="true" />
        </button>
        <button
          class="story-quiet"
          type="button"
          @click="
            kisses += 1;
            celebration += 1;
          "
        >
          Send a kiss <span aria-hidden="true">♡</span>
        </button>
        <span v-if="kisses" :key="kisses" class="story-kiss" aria-hidden="true"
          >💋</span
        >
      </div>
      <button
        v-if="!scratched"
        class="story-scratch"
        type="button"
        aria-label="Reveal a hidden message"
        @pointerdown="scratch"
        @pointermove="scratch"
        @pointerup="scratchPointer = undefined"
        @pointercancel="scratchPointer = undefined"
        @lostpointercapture="scratchPointer = undefined"
        @click="revealScratch"
      >
        <span class="story-scratch-under" aria-hidden="true"
          >You’re my favorite part of every tomorrow.</span
        >
        <span v-if="scratchPoints.length === 0" class="story-scratch-label"
          >Scratch to reveal</span
        >
        <svg viewBox="0 0 300 52" preserveAspectRatio="none" aria-hidden="true">
          <mask id="story-scratches">
            <rect width="300" height="52" fill="white" />
            <ellipse
              v-for="point in scratchPoints"
              :key="`${point.x}-${point.y}`"
              :cx="point.x"
              :cy="point.y"
              rx="17"
              ry="11"
              fill="black"
            />
          </mask>
          <rect
            width="300"
            height="52"
            fill="#e887ab"
            mask="url(#story-scratches)"
          />
        </svg>
      </button>
      <p v-else class="story-scratch-message" role="status">
        You’re my favorite part of every tomorrow.
      </p>
      <button
        v-if="collected.size === 4"
        type="button"
        class="story-quiet story-secret-ending"
        :aria-expanded="extraOpen"
        @click="extraOpen = !extraOpen"
      >
        {{ extraOpen ? "Close our secret ending" : "Open our secret ending" }}
      </button>
      <p v-if="extraOpen" class="story-extra-letter">
        {{ content.extraLetter }}
      </p>
      <figure v-if="finaleMemory" class="story-finale-memory">
        <img
          :src="finaleMemory.src"
          :alt="finaleMemory.title"
          :style="{ objectPosition: finaleMemory.position }"
        />
        <figcaption>{{ finaleMemory.caption }}</figcaption>
        <button
          type="button"
          class="story-icon-button"
          aria-label="Close memory"
          @click="finaleMemory = undefined"
        >
          <X :size="18" />
        </button>
      </figure>
    </template>
  </div>
  <button
    v-if="secretChapter"
    class="story-secret"
    type="button"
    :aria-label="
      collected.has(chapter)
        ? 'Secret heart collected'
        : 'Collect a secret heart'
    "
    :aria-pressed="collected.has(chapter)"
    @click="emit('collect', chapter)"
  >
    <Check v-if="collected.has(chapter)" :size="16" aria-hidden="true" />
    <Heart v-else :size="16" aria-hidden="true" />
  </button>
</template>
