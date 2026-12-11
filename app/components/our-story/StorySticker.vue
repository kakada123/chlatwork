<script setup lang="ts">
import { useStoryMotion, type StoryMood } from "~/composables/useStoryMotion";

const props = withDefaults(
  defineProps<{
    kind: "bear" | "bunny" | "heart";
    mood?: StoryMood;
    active?: boolean;
    /** Giving the sticker a label turns it into a pokeable button. */
    label?: string;
    reaction?: string;
  }>(),
  { mood: "idle", active: true, label: undefined, reaction: "♡" },
);
const emit = defineEmits<{ poke: [] }>();

const { fine, idle, reduced, burstAt } = useStoryMotion();
const root = useTemplateRef<HTMLElement>("root");
const reacting = ref(false);
const near = ref(false);
let reactionTimer: ReturnType<typeof setTimeout> | undefined;
let frame = 0;
let lastEvent: PointerEvent | undefined;

const current = computed<StoryMood>(() => {
  if (reacting.value) return "happy";
  // A sleepy sticker wakes up when the cursor comes close.
  if (props.mood === "sleepy" && near.value) return "curious";
  if (props.mood === "idle" && idle.value) return "curious";
  return props.mood;
});
const eyesClosed = computed(() =>
  ["happy", "celebrating", "sleepy"].includes(current.value),
);

function look() {
  frame = 0;
  const element = root.value;
  if (!element || !lastEvent) return;
  const { left, top, width, height } = element.getBoundingClientRect();
  const dx = lastEvent.clientX - (left + width / 2);
  const dy = lastEvent.clientY - (top + height * 0.42);
  const distance = Math.hypot(dx, dy) || 1;
  const reach = Math.min(1, distance / 220) * 2.6;
  element.style.setProperty("--eye-x", ((dx / distance) * reach).toFixed(2));
  element.style.setProperty("--eye-y", ((dy / distance) * reach).toFixed(2));
  near.value = distance < 150;
}

function track(event: PointerEvent) {
  if (event.pointerType !== "mouse") return;
  lastEvent = event;
  if (!frame) frame = requestAnimationFrame(look);
}

function poke() {
  if (!props.label) return;
  clearTimeout(reactionTimer);
  reacting.value = true;
  burstAt(root.value, "hearts", 10);
  emit("poke");
  reactionTimer = setTimeout(() => (reacting.value = false), 1700);
}

// Only the visible chapter's stickers follow the pointer, keeping off-screen ones free.
watch(
  () => props.active && fine.value && !reduced.value,
  (tracking, _, onCleanup) => {
    if (!tracking) {
      root.value?.style.removeProperty("--eye-x");
      root.value?.style.removeProperty("--eye-y");
      near.value = false;
      return;
    }
    window.addEventListener("pointermove", track, { passive: true });
    onCleanup(() => {
      window.removeEventListener("pointermove", track);
      cancelAnimationFrame(frame);
      frame = 0;
    });
  },
  { immediate: true },
);

onBeforeUnmount(() => clearTimeout(reactionTimer));
</script>

<template>
  <component
    :is="label ? 'button' : 'span'"
    ref="root"
    class="story-sticker"
    :class="[`story-sticker--${kind}`, `story-sticker--${current}`]"
    :type="label ? 'button' : undefined"
    :aria-label="label"
    :aria-hidden="label ? undefined : 'true'"
    @click="poke"
  >
    <span class="story-sticker-body">
      <svg viewBox="0 0 100 100" aria-hidden="true">
        <template v-if="kind === 'bear'">
          <circle cx="27" cy="27" r="12" fill="#c98f6b" />
          <circle cx="27" cy="27" r="6" fill="#f3c2b0" />
          <circle cx="73" cy="27" r="12" fill="#c98f6b" />
          <circle cx="73" cy="27" r="6" fill="#f3c2b0" />
          <circle cx="50" cy="50" r="30" fill="#dca37f" />
          <ellipse cx="50" cy="61" rx="12.5" ry="9.5" fill="#f6dcc6" />
          <ellipse cx="50" cy="57" rx="4.2" ry="3" fill="#4a2a35" />
        </template>
        <template v-else-if="kind === 'bunny'">
          <g class="story-sticker-ears">
            <ellipse cx="37" cy="23" rx="7.5" ry="19" fill="#fff4e8" transform="rotate(-9 37 23)" />
            <ellipse cx="37" cy="25" rx="3.4" ry="13" fill="#f6b3cb" transform="rotate(-9 37 25)" />
            <ellipse cx="63" cy="23" rx="7.5" ry="19" fill="#fff4e8" transform="rotate(9 63 23)" />
            <ellipse cx="63" cy="25" rx="3.4" ry="13" fill="#f6b3cb" transform="rotate(9 63 25)" />
          </g>
          <circle cx="50" cy="55" r="27" fill="#fff4e8" />
          <ellipse cx="50" cy="61" rx="2.8" ry="2" fill="#e887ab" />
        </template>
        <template v-else>
          <path
            class="story-sticker-arm"
            d="M14 50 Q5 42 9 32"
            stroke="#e887ab"
            stroke-width="5"
            stroke-linecap="round"
            fill="none"
          />
          <path
            class="story-sticker-arm story-sticker-arm--right"
            d="M86 50 Q95 42 91 32"
            stroke="#e887ab"
            stroke-width="5"
            stroke-linecap="round"
            fill="none"
          />
          <path d="M43 80 L41 93 M57 80 L59 93" stroke="#c45d86" stroke-width="4" stroke-linecap="round" />
          <path
            d="M50 78C5 50 23 11 50 35 77 11 95 50 50 78Z"
            fill="#e887ab"
            stroke="#ffd6e5"
            stroke-width="1.5"
          />
          <ellipse cx="34" cy="31" rx="6" ry="3.5" fill="#fff4e8" opacity=".45" transform="rotate(-30 34 31)" />
        </template>

        <ellipse class="story-sticker-cheek" cx="35" :cy="kind === 'bunny' ? 61 : 58" rx="5" ry="3" />
        <ellipse class="story-sticker-cheek" cx="65" :cy="kind === 'bunny' ? 61 : 58" rx="5" ry="3" />

        <g class="story-sticker-eyes" :transform="kind === 'bunny' ? 'translate(0 5)' : undefined">
          <template v-if="eyesClosed">
            <path
              :d="current === 'sleepy' ? 'M35 48h8M57 48h8' : 'M35 49q4-5 8 0M57 49q4-5 8 0'"
              stroke="#2a1628"
              stroke-width="2.2"
              stroke-linecap="round"
              fill="none"
            />
          </template>
          <g v-else class="story-sticker-pupils">
            <circle cx="39" cy="48" r="3.8" fill="#2a1628" />
            <circle cx="61" cy="48" r="3.8" fill="#2a1628" />
            <circle cx="40.3" cy="46.6" r="1.3" fill="#fff" />
            <circle cx="62.3" cy="46.6" r="1.3" fill="#fff" />
          </g>
        </g>
        <path
          class="story-sticker-mouth"
          :d="
            ['happy', 'excited', 'celebrating'].includes(current)
              ? `M45 ${kind === 'bunny' ? 64 : 62}q5 7 10 0`
              : `M46.5 ${kind === 'bunny' ? 65 : 63}q3.5 3 7 0`
          "
          :fill="['happy', 'excited', 'celebrating'].includes(current) ? '#a23962' : 'none'"
          stroke="#4a2a35"
          stroke-width="1.6"
          stroke-linecap="round"
        />

        <g v-if="kind === 'bear'" class="story-sticker-prop">
          <ellipse cx="35" cy="84" rx="7" ry="5.5" fill="#c98f6b" />
          <ellipse cx="65" cy="84" rx="7" ry="5.5" fill="#c98f6b" />
          <path d="M50 96C30 84 38 68 50 78 62 68 70 84 50 96Z" fill="#e887ab" stroke="#fff4e8" stroke-width="1.4" />
        </g>
        <g v-else-if="kind === 'bunny'" class="story-sticker-prop">
          <rect x="36" y="78" width="28" height="18" rx="2" fill="#ffd6e5" stroke="#e887ab" stroke-width="1.2" />
          <path d="M36 79 50 89 64 79" stroke="#e887ab" stroke-width="1.2" fill="none" />
          <circle cx="50" cy="88" r="2.6" fill="#a23962" />
          <ellipse cx="34.5" cy="84" rx="5" ry="4" fill="#fff4e8" stroke="#f3d6dc" />
          <ellipse cx="65.5" cy="84" rx="5" ry="4" fill="#fff4e8" stroke="#f3d6dc" />
        </g>
      </svg>
    </span>
    <span v-if="reacting" class="story-sticker-bubble" aria-hidden="true">{{
      reaction
    }}</span>
    <span v-if="current === 'sleepy'" class="story-sticker-z" aria-hidden="true"
      >z</span
    >
  </component>
</template>
