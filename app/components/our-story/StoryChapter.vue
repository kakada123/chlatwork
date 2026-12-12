<script setup lang="ts">
import {
  ArrowRight,
  Check,
  Heart,
  RotateCcw,
  Sparkles,
  X,
} from "lucide-vue-next";
import StoryCalendar from "./StoryCalendar.vue";
import StoryFuture from "./StoryFuture.vue";
import StorySky from "./StorySky.vue";
import StoryMemories from "./StoryMemories.vue";
import StorySticker from "./StorySticker.vue";
import StoryText from "./StoryText.vue";
import {
  useStoryMotion,
  vStoryMagnetic,
  type StoryMood,
} from "~/composables/useStoryMotion";
import {
  STORY_CHAPTERS,
  STORY_DATE_LABEL,
  STORY_MILESTONE_DAYS,
  STORY_PARTS,
  STORY_SECRET_CHAPTERS,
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
  visitedCount: number;
}>();
const emit = defineEmits<{
  collect: [id: number];
  reading: [playing: boolean];
  navigate: [chapter: number];
}>();
const { burst, burstAt } = useStoryMotion();
const panel = useTemplateRef<HTMLElement>("panel");
const recording = useTemplateRef<HTMLAudioElement>("recording");
const milestone = useTemplateRef<HTMLElement>("milestone");
const holdButton = useTemplateRef<HTMLElement>("hold-button");
const scratchCard = useTemplateRef<HTMLElement>("scratch-card");
const discovered = ref(new Set<number>());
const reason = ref<number>();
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
// The finale sky has room for a handful of stars, so only chosen memories return there.
const finaleStars = computed(() =>
  props.content.memories.filter(({ finale }) => finale),
);
// A video removed mid-play never fires "pause", so hand the soundtrack back explicitly.
watch(finaleMemory, (_, previous) => {
  if (previous?.video) emit("reading", false);
});
const totals = ref(storyTotals(0));
const counted = ref(false);
const cheering = ref(false);
const meterTaps = ref(0);
const finaleScene = ref(false);
const numberFormat = new Intl.NumberFormat("en");
const units = ["ថ្ងៃ", "ម៉ោង", "នាទី", "វិនាទី"];
const constellation = [
  { x: 20, y: 30 },
  { x: 34, y: 15 },
  { x: 50, y: 53 },
  { x: 71, y: 25 },
  { x: 78, y: 63 },
  { x: 36, y: 78 },
];
const secretChapter = STORY_SECRET_CHAPTERS.includes(props.chapter);
const part = ref(0);
const partId = computed(() => STORY_PARTS[part.value]!.id);
const seenParts = ref(new Set([0]));
// The sky still knows the original scene numbers: the "growing" moment is the one that rains.
const skyScene = computed(() =>
  props.chapter === 3 ? 4 + part.value : props.chapter,
);
const totalChapters = STORY_CHAPTERS.length;
// Decorative parallax glyphs, placed per chapter so every scene has its own sky.
const floaties = Array.from({ length: 4 }, (_, index) => {
  const seed = (props.chapter * 7 + index * 13) % 17;
  return {
    glyph: ["♡", "✦", "♥", "✧"][(props.chapter + index) % 4],
    left: `${6 + ((seed * 37) % 88)}%`,
    top: `${10 + ((seed * 23 + index * 19) % 74)}%`,
    depth: 0.4 + (index % 3) * 0.45,
    delay: `${-index * 1.7}s`,
  };
});
const reasonMood = computed<StoryMood>(() =>
  discovered.value.size === props.content.reasons.length
    ? "celebrating"
    : reason.value === undefined
      ? "idle"
      : "happy",
);
const together = computed(
  () => scratched.value && props.visitedCount >= totalChapters,
);
let stageTimer: ReturnType<typeof setTimeout> | undefined;
let counterTimer: ReturnType<typeof setTimeout> | undefined;
let cheerTimer: ReturnType<typeof setTimeout> | undefined;
let sceneTimer: ReturnType<typeof setTimeout> | undefined;
let lastScratchSpark = 0;
let counterFrame = 0;
let holdFrame = 0;
let holding: number | undefined;
let scratchPointer: number | undefined;
let scratchDragged = false;

function showPart(index: number, event: MouseEvent) {
  if (index === part.value) return;
  // Leaving a moment must not leave its letter voice or memory video playing unseen.
  recording.value?.pause();
  finaleMemory.value = undefined;
  part.value = index;
  seenParts.value.add(index);
  burstAt(event.currentTarget, "hearts", 6);
}

function discover(index: number, event: MouseEvent) {
  const newHeart = !discovered.value.has(index);
  discovered.value.add(index);
  reason.value = index;
  burstAt(event.currentTarget, "hearts", newHeart ? 14 : 6);
  if (newHeart && discovered.value.size === props.content.reasons.length) {
    celebration.value += 1;
    burstAt(event.currentTarget, "confetti", 40);
  }
}

// Easter egg: the big heart behind the constellation answers a few eager taps.
function tapMeter(event: MouseEvent) {
  meterTaps.value += 1;
  burst(event.clientX, event.clientY, "hearts", 4);
  if (meterTaps.value % 5 === 0) {
    burst(event.clientX, event.clientY, "hearts", 30, { speed: 1.3 });
    navigator.vibrate?.(20);
  }
}

function collectSecret(event: MouseEvent) {
  if (!props.collected.has(props.chapter))
    burstAt(event.currentTarget, "hearts", 12);
  emit("collect", props.chapter);
}

function completeHold() {
  if (holdProgress.value === 100) return;
  holdProgress.value = 100;
  celebration.value += 1;
  burstAt(holdButton.value, "hearts", 26, { angle: -90, spread: 150 });
  navigator.vibrate?.(32);
}

function sendKiss(event: MouseEvent) {
  kisses.value += 1;
  celebration.value += 1;
  burstAt(event.currentTarget, "hearts", 8, { angle: -90, spread: 80 });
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
  if (event.type === "pointermove") {
    scratchDragged = true;
    const now = performance.now();
    if (now - lastScratchSpark > 70) {
      lastScratchSpark = now;
      burst(event.clientX, event.clientY, "sparkles", 3);
    }
  }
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
    ({ at }) => at !== undefined && at <= elapsed,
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
  const target = STORY_MILESTONE_DAYS * 86400;
  counted.value = false;
  function count(now: number) {
    const elapsed = props.reduced ? 1 : Math.min(1, (now - started) / 1800);
    totals.value = storyTotals(target * (1 - (1 - elapsed) ** 3));
    if (elapsed < 1) counterFrame = requestAnimationFrame(count);
    else reachMilestone();
  }
  counterFrame = requestAnimationFrame(count);
}

function reachMilestone() {
  counted.value = true;
  cheering.value = true;
  celebration.value += 1;
  burstAt(milestone.value, "confetti", 46);
  clearTimeout(cheerTimer);
  cheerTimer = setTimeout(() => (cheering.value = false), 3200);
}

function grandFinale() {
  celebration.value += 1;
  const card = scratchCard.value?.getBoundingClientRect();
  if (card) {
    burst(card.left + card.width / 2, card.top + card.height / 2, "hearts", 30);
    burst(card.left + card.width / 2, card.top, "sparkles", 18);
  }
  // Two fountains from the lower corners frame the final message.
  const { innerWidth: width, innerHeight: height } = window;
  burst(width * 0.06, height * 0.96, "confetti", 46, { angle: -62, spread: 34, speed: 2.3 });
  burst(width * 0.94, height * 0.96, "confetti", 46, { angle: -118, spread: 34, speed: 2.3 });
  if (props.reduced) return;
  finaleScene.value = true;
  clearTimeout(sceneTimer);
  sceneTimer = setTimeout(() => (finaleScene.value = false), 5600);
}

watch(scratched, (revealed) => {
  if (revealed) grandFinale();
});

watch(
  () => [props.active, props.reduced, partId.value] as const,
  ([active, reduced, moment], _, onCleanup) => {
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
    if (props.chapter === 1)
      counterTimer = setTimeout(animateCounter, reduced ? 0 : 1700);
    if (props.chapter === 3 && moment === "growing")
      stageTimer = setTimeout(illuminate, reduced ? 0 : 4800);
    if (props.chapter === 3 && moment === "finale")
      stageTimer = setTimeout(finale, reduced ? 0 : 1100);

    onCleanup(() => {
      clearTimeout(stageTimer);
      clearTimeout(counterTimer);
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
  clearTimeout(cheerTimer);
  clearTimeout(sceneTimer);
});
</script>

<template>
  <StorySky
    :active="active"
    :reduced="reduced"
    :pointer="pointer"
    :chapter="skyScene"
    :celebration="celebration"
  />
  <div class="story-floaties" aria-hidden="true">
    <span
      v-for="(floaty, index) in floaties"
      :key="index"
      :style="{
        left: floaty.left,
        top: floaty.top,
        '--depth': floaty.depth,
        '--float-delay': floaty.delay,
      }"
      ><i>{{ floaty.glyph }}</i></span
    >
  </div>
  <div
    v-if="chapter === 3 && partId === 'growing'"
    class="story-growth-decor"
    aria-hidden="true"
  >
    <div class="story-petals">
      <i v-for="petal in 7" :key="petal" :style="{ '--petal': petal }"></i>
    </div>
    <svg
      class="story-paths"
      :class="{ 'story-paths--lit': growth }"
      viewBox="0 0 600 220"
      preserveAspectRatio="xMidYMax meet"
    >
      <path pathLength="1" class="story-path story-path--a" d="M18 214C130 206 196 160 300 118" />
      <path pathLength="1" class="story-path story-path--b" d="M582 214C470 206 404 160 300 118" />
      <path pathLength="1" class="story-path story-path--joined" d="M300 118C300 96 300 74 300 52" />
      <path class="story-path-heart" d="M300 46C282 34 288 16 300 26 312 16 318 34 300 46Z" />
    </svg>
  </div>
  <div
    ref="panel"
    class="story-panel"
    :class="{ 'story-panel--split': [1, 2].includes(chapter) }"
  >
    <template v-if="chapter === 1">
      <div class="story-copy">
        <h2 tabindex="-1">ថ្ងៃដែល <em>រឿងយើងចាប់ផ្តើម</em></h2>
        <StoryText
          v-for="(paragraph, index) in content.beginning"
          :key="paragraph"
          :text="paragraph"
          :delay="350 + index * 700"
        />
      </div>
      <StoryCalendar :circled="joined" />
      <!-- The counter follows the calendar, so the day it began and how far we came read as one moment. -->
      <div class="story-count">
        <div class="story-copy">
          <h2 tabindex="-1" class="story-milestone-title">
            <span
              ref="milestone"
              class="story-milestone"
              :class="{ 'story-milestone--reached': counted }"
            >
              <span class="story-sr-only">200</span>
              <span class="story-milestone-number" aria-hidden="true">{{
                totals[0]
              }}</span>
              <span class="story-milestone-orbit" aria-hidden="true"
                ><i
                  v-for="(glyph, index) in ['♥', '♡', '✦']"
                  :key="glyph"
                  :style="{ '--o': index }"
                  ><b>{{ glyph }}</b></i
                ></span
              >
              <StorySticker
                class="story-milestone-bear"
                kind="bear"
                :mood="cheering ? 'celebrating' : counted ? 'happy' : 'curious'"
                :active="active"
              />
            </span>
            ថ្ងៃ <em>របស់យើង</em>
          </h2>
        </div>
        <dl class="story-totals" :class="{ 'story-totals--reached': counted }">
          <div
            v-for="(unit, index) in units"
            :key="unit"
            :style="{ '--i': index }"
          >
            <dt>{{ unit }}</dt>
            <dd>{{ numberFormat.format(totals[index] ?? 0) }}</dd>
          </div>
        </dl>
        <div class="story-copy">
          <StoryText
            v-for="(paragraph, index) in content.time"
            :key="paragraph"
            :text="paragraph"
            :delay="2600 + index * 600"
          />
        </div>
      </div>
    </template>

    <template v-else-if="chapter === 2">
      <div class="story-copy">
        <h2 tabindex="-1">{{ STORY_CHAPTERS[2].title }}</h2>
        <StoryText
          v-for="(paragraph, index) in content.memoryIntro"
          :key="paragraph"
          :text="paragraph"
          :delay="300 + index * 600"
        />
      </div>
      <StoryMemories
        :albums="content.albums"
        :memories="content.memories"
        :pointer="pointer"
        :active="active"
        @sound="emit('reading', $event)"
      />
    </template>

    <template v-else-if="chapter === 3">
      <div class="story-parts" role="group" :aria-label="STORY_CHAPTERS[3].title">
        <button
          v-for="(item, index) in STORY_PARTS"
          :key="item.id"
          type="button"
          :aria-pressed="part === index"
          @click="showPart(index, $event)"
        >
          <span
            aria-hidden="true"
            :class="{ 'story-parts-seen': seenParts.has(index) }"
            >♥</span
          >{{ item.label }}
        </button>
      </div>
      <Transition name="story-part" mode="out-in">
        <div
          :key="partId"
          class="story-part"
          :class="[
            `story-part--${partId}`,
            { 'story-part--split': partId === 'reasons' || partId === 'future' },
          ]"
        >
          <template v-if="partId === 'reasons'">
          <div class="story-copy">
            <h2 tabindex="-1">ហេតុអ្វីបង <em>នៅតែជ្រើសរើសអូន</em></h2>
            <p>ចុចលើបេះដូងម្តងមួយ ដើម្បីដឹងពីមូលហេតុរបស់បង។</p>
            <p class="story-reason" role="status">
              <StoryText
                v-if="reason !== undefined"
                :key="reason"
                tag="span"
                mode="ink"
                :text="content.reasons[reason] ?? ''"
                :play="true"
              />
            </p>
          </div>
          <div
            class="story-constellation"
            :class="{
              'story-constellation--complete':
                discovered.size === content.reasons.length,
            }"
          >
            <div
              class="story-love-meter"
              aria-hidden="true"
              data-no-tap
              :style="{
                '--heart-fill': `${(discovered.size / content.reasons.length) * 100}%`,
              }"
              @click="tapMeter"
            >
              <span>♥</span><span>♥</span>
            </div>
            <StorySticker
              class="story-reason-buddy"
              kind="heart"
              :mood="reasonMood"
              :active="active"
              label="បេះដូងតូច"
            />
            <button
              v-for="(_, index) in content.reasons"
              :key="index"
              class="story-reason-heart"
              :class="`story-reason-heart--${index}`"
              type="button"
              :aria-label="`មូលហេតុទី ${index + 1}`"
              :aria-pressed="discovered.has(index)"
              :data-story-hint="index === 0 && !discovered.size ? '' : undefined"
              :style="{
                left: constellation[index]?.x + '%',
                top: constellation[index]?.y + '%',
                '--heart-delay': `-${index * 0.6}s`,
              }"
              @click="discover(index, $event)"
            >
              <Heart :size="22" aria-hidden="true" />
            </button>
            <p>
              <span class="story-pips" aria-hidden="true"
                ><i
                  v-for="(_, index) in content.reasons"
                  :key="index"
                  :class="{ 'story-pip--on': discovered.has(index) }"
                  >♥</i
                ></span
              >
              រកឃើញបេះដូង {{ discovered.size }} / {{ content.reasons.length }}
            </p>
          </div>
          </template>
          <template v-else-if="partId === 'growing'">
          <div
            class="story-sun"
            :class="{ 'story-sun--lit': growth }"
            aria-hidden="true"
          ></div>
          <div class="story-copy">
            <h2 tabindex="-1">អ្វីដែលយើងបានរៀន <em>ជាមួយគ្នា</em></h2>
            <StoryText
              v-for="(paragraph, index) in content.growth"
              :key="paragraph"
              :text="paragraph"
              mode="calm"
              :delay="500 + index * 1100"
            />
          </div>
          <button
            v-if="!growth"
            v-story-magnetic="0.18"
            class="story-quiet story-quiet--glow"
            type="button"
            data-story-hint
            @click="illuminate"
          >
            បំភ្លឺមេឃ <Sparkles :size="15" aria-hidden="true" />
          </button>
          </template>
          <template v-else-if="partId === 'future'">
          <div class="story-copy">
            <h2 tabindex="-1">{{ STORY_PARTS[2].title }}</h2>
            <p>ជ្រើសរើសសំបុត្រមួយ ដើម្បីអានអ្វីដែលបងសន្យា។</p>
          </div>
          <StoryFuture :promises="content.future" @celebrate="celebration += 1" />
          </template>
          <template v-else-if="partId === 'letter'">
          <div class="story-copy">
            <h2 tabindex="-1">{{ STORY_PARTS[3].title }}</h2>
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
          <div
            v-if="!letterOpen"
            class="story-letter-preview"
            aria-hidden="true"
            data-no-tap
            @click="readLetter"
          >
            <span class="story-letter-folded"><i>♥</i></span>
            <StorySticker
              class="story-letter-bunny"
              kind="bunny"
              :mood="'excited'"
              :active="active"
            />
          </div>
          <button
            v-story-magnetic
            class="story-primary"
            :class="{
              'story-primary--invite': !letterOpen,
              'story-primary--beating': voicePlaying,
            }"
            type="button"
            :aria-expanded="letterOpen"
            :data-story-hint="letterOpen ? undefined : ''"
            @click="readLetter"
          >
            <span
              v-if="content.voice"
              class="story-wave"
              :class="{ 'story-wave--playing': voicePlaying }"
              aria-hidden="true"
              ><i v-for="bar in 5" :key="bar"></i
            ></span>
            {{
              content.voice
                ? voicePlaying
                  ? "ផ្អាកការស្តាប់"
                  : "ស្តាប់សំបុត្ររបស់បង"
                : letterOpen
                  ? "បិទសំបុត្រ"
                  : "បើកសំបុត្រ"
            }}
            <Heart :size="16" aria-hidden="true" />
          </button>
          <div v-if="letterOpen" class="story-paper">
            <span class="story-paper-quote" aria-hidden="true">“</span>
            <p
              v-for="(line, index) in content.letter"
              :key="index"
              :class="{ 'story-paper-cue': currentCue === index }"
              :style="{ '--line': index }"
            >
              {{ line.text }}
            </p>
            <span class="story-paper-quote story-paper-quote--end" aria-hidden="true"
              >”</span
            >
          </div>
          </template>
          <template v-else>
          <div
            class="story-infinity"
            :class="{ 'story-infinity--beyond': infinity }"
          >
            <span aria-hidden="true">{{ STORY_MILESTONE_DAYS }}</span><span aria-hidden="true">∞</span>
            <div class="story-finale-stars">
              <button
                v-for="memory in finaleStars"
                :key="memory.id"
                class="story-finale-star"
                type="button"
                :aria-label="`មើលឡើងវិញ · ${memory.title}`"
                @click="finaleMemory = memory"
              >
                ✦
              </button>
            </div>
            <div
              class="story-pair"
              :class="{ 'story-pair--together': together }"
              :style="{ '--closeness': Math.min(1, visitedCount / totalChapters) }"
              aria-hidden="true"
            >
              <StorySticker
                kind="bear"
                :mood="together ? 'celebrating' : 'curious'"
                :active="active"
              />
              <span class="story-pair-heart">♥</span>
              <StorySticker
                kind="bunny"
                :mood="together ? 'celebrating' : 'shy'"
                :active="active"
              />
            </div>
          </div>
          <div class="story-copy">
            <h2 tabindex="-1">{{ STORY_PARTS[4].title }}</h2>
            <StoryText
              v-for="(paragraph, index) in content.ending.message"
              :key="paragraph"
              :text="paragraph"
              :delay="600 + index * 800"
            />
          </div>
          <div class="story-finale-actions">
            <button
              ref="hold-button"
              v-story-magnetic="0.15"
              class="story-primary story-hold"
              :class="{ 'story-hold--done': holdProgress === 100 }"
              type="button"
              :style="{ '--hold-fill': holdProgress + '%' }"
              @pointerdown="pressHeart"
              @pointerup="releaseHeart"
              @pointercancel="releaseHeart"
              @lostpointercapture="releaseHeart"
              @click="tapHeart"
            >
              {{ holdProgress === 100 ? "ស្រឡាញ់អូនណាស់ ♡" : "ចុចឱ្យជាប់ដើម្បីផ្ញើបេះដូង" }}
              <Heart :size="16" aria-hidden="true" />
            </button>
            <button
              v-story-magnetic="0.2"
              class="story-quiet"
              type="button"
              @click="sendKiss"
            >
              ផ្ញើថើបមួយ <span aria-hidden="true">♡</span>
            </button>
            <span v-if="kisses" :key="kisses" class="story-kiss" aria-hidden="true"
              >💋</span
            >
          </div>
          <button
            v-if="!scratched"
            ref="scratch-card"
            class="story-scratch"
            type="button"
            aria-label="កោសដើម្បីមើលសារ"
            data-story-hint
            @pointerdown="scratch"
            @pointermove="scratch"
            @pointerup="scratchPointer = undefined"
            @pointercancel="scratchPointer = undefined"
            @lostpointercapture="scratchPointer = undefined"
            @click="revealScratch"
          >
            <span class="story-scratch-under" aria-hidden="true">{{ content.ending.hidden }}</span>
            <span v-if="scratchPoints.length === 0" class="story-scratch-label"
              >កោសដើម្បីមើលសារ</span
            >
            <svg viewBox="0 0 300 52" preserveAspectRatio="none" aria-hidden="true">
              <defs>
                <linearGradient id="story-foil" x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0" stop-color="#f3a6c4" />
                  <stop offset=".45" stop-color="#e887ab" />
                  <stop offset=".55" stop-color="#ffd6e5" />
                  <stop offset="1" stop-color="#d46f99" />
                </linearGradient>
              </defs>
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
                fill="url(#story-foil)"
                mask="url(#story-scratches)"
              />
            </svg>
            <span class="story-scratch-shine" aria-hidden="true"></span>
          </button>
          <p v-else class="story-scratch-message" role="status">
            <StoryText
              tag="span"
              mode="ink"
              :text="content.ending.hidden"
              :play="true"
            />
          </p>
          <p
            v-if="collected.size < STORY_SECRET_CHAPTERS.length"
            class="story-secret-hint"
            aria-live="polite"
          >
            <span class="story-pips" aria-hidden="true"
              ><i
                v-for="n in STORY_SECRET_CHAPTERS.length"
                :key="n"
                :class="{ 'story-pip--on': collected.size >= n }"
                >♥</i
              ></span
            >
            បេះដូងសម្ងាត់ {{ collected.size }} / {{ STORY_SECRET_CHAPTERS.length }}
          </p>
          <button
            v-else
            v-story-magnetic="0.2"
            type="button"
            class="story-quiet story-secret-ending"
            :class="{ 'story-quiet--glow': !extraOpen }"
            :aria-expanded="extraOpen"
            @click="extraOpen = !extraOpen"
          >
            {{ extraOpen ? "បិទសំបុត្រសម្ងាត់" : "បើកសំបុត្រសម្ងាត់" }}
          </button>
          <p v-if="extraOpen" class="story-extra-letter">
            {{ content.extraLetter }}
          </p>
          <button
            v-if="scratched"
            class="story-quiet story-restart"
            type="button"
            @click="emit('navigate', 0)"
          >
            <RotateCcw :size="14" aria-hidden="true" /> ចាប់ផ្តើមម្តងទៀត
          </button>
          <figure v-if="finaleMemory" class="story-finale-memory">
            <video
              v-if="finaleMemory.video"
              :key="finaleMemory.id"
              :src="finaleMemory.video"
              :poster="finaleMemory.src"
              :aria-label="finaleMemory.title"
              controls
              playsinline
              preload="metadata"
              @play="emit('reading', true)"
              @pause="emit('reading', false)"
            ></video>
            <img
              v-else-if="finaleMemory.src"
              :src="finaleMemory.src"
              :alt="finaleMemory.title"
              :style="{ objectPosition: finaleMemory.position }"
            />
            <figcaption>
              <strong>{{ finaleMemory.title }}</strong>
              <p>{{ finaleMemory.caption }}</p>
            </figcaption>
            <button
              type="button"
              class="story-icon-button"
              aria-label="បិទអនុស្សាវរីយ៍"
              @click="finaleMemory = undefined"
            >
              <X :size="18" />
            </button>
          </figure>
          </template>
        </div>
      </Transition>
      <button
        v-if="part < STORY_PARTS.length - 1"
        v-story-magnetic="0.2"
        class="story-quiet story-part-next"
        type="button"
        @click="showPart(part + 1, $event)"
      >
        {{ STORY_PARTS[part + 1]?.label }}
        <ArrowRight :size="14" aria-hidden="true" />
      </button>
    </template>
  </div>
  <Transition name="story-scene-fade">
    <div v-if="finaleScene" class="story-finale-scene" aria-hidden="true">
      <span class="story-finale-heart story-finale-heart--left">♥</span>
      <span class="story-finale-heart story-finale-heart--right">♥</span>
      <span class="story-finale-heart story-finale-heart--one">♥</span>
      <StoryText
        class="story-finale-line"
        tag="span"
        mode="ink"
        :text="content.ending.hidden"
        :play="true"
        :delay="1500"
      />
    </div>
  </Transition>
  <button
    v-if="secretChapter"
    class="story-secret"
    type="button"
    :aria-label="
      collected.has(chapter)
        ? 'បានប្រមូលបេះដូងសម្ងាត់'
        : 'ប្រមូលបេះដូងសម្ងាត់'
    "
    :aria-pressed="collected.has(chapter)"
    @click="collectSecret"
  >
    <Check v-if="collected.has(chapter)" :size="16" aria-hidden="true" />
    <Heart v-else :size="16" aria-hidden="true" />
  </button>
</template>
