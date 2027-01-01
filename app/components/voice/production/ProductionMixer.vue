<script setup lang="ts">
import { useProduction } from "~/composables/useProduction";
import { trackIds, type TimelineClip, type TrackId } from "~/lib/voice-production/soundscape";
import { clock } from "~/lib/voice-waveform";

const props = defineProps<{ seconds: number }>();
const emit = defineEmits<{ seek: [seconds: number] }>();
const { l, project, scene, lineId, selectLine, playing, inspecting, sound } = useProduction();
const { studio, cueId, selectCue, record } = sound;
const PX_PER_MS = 0.045;
const COLORS = ["#2f54d9", "#c2410c", "#15803d", "#a21caf", "#0e7490", "#b45309", "#be123c", "#4d7c0f"];
const TRACK_COLOR: Record<TrackId, string> = { voice: "#2f54d9", sfx: "#c2410c", ambience: "#15803d", music: "#a21caf" };
const names = computed<Record<TrackId, string>>(() => ({
  voice: l("Voice", "សំឡេងនិយាយ"), sfx: l("Effects", "អេហ្វិច"), ambience: l("Ambience", "បរិយាកាស"), music: l("Music", "តន្ត្រី"),
}));
const built = computed(() => sound.timeline([scene.value]).timeline);
const tracks = computed(() =>
  trackIds
    .map((id) => ({ id, clips: built.value.clips.filter((clip) => clip.track === id) }))
    .filter((track) => track.id === "voice" || track.clips.length),
);
const width = computed(() => Math.max(1, built.value.durationMs) * PX_PER_MS);
const color = (clip: TimelineClip) =>
  clip.track === "voice"
    ? COLORS[Math.max(0, project.value.cast.findIndex((member) => member.id === clip.actorId)) % COLORS.length]!
    : TRACK_COLOR[clip.track];
const peaks = (clip: TimelineClip) => studio.assets.value.get(clip.assetId ?? "")?.peaks ?? [];
const active = (clip: TimelineClip) =>
  clip.cueId ? inspecting.value === "cue" && cueId.value === clip.cueId : clip.lineId === lineId.value;
// The playhead follows the player only while it plays this scene.
const head = computed(() => (playing.value.scene === scene.value.id ? props.seconds * 1000 * PX_PER_MS : -1));

const cueOf = (clip: TimelineClip) => scene.value.cues.find((entry) => entry.id === clip.cueId);
function pick(clip: TimelineClip) {
  const cue = cueOf(clip);
  if (cue) return selectCue(cue);
  const line = scene.value.lines.find((entry) => entry.id === clip.lineId);
  if (line) selectLine(line);
  if (playing.value.scene === scene.value.id) emit("seek", clip.startMs / 1000);
}
// Dragging a sound along its track moves it in time. The cue stays tied to its line.
let drag: { x: number; offsetMs: number; id: string; moved: boolean } | undefined;
function grab(event: PointerEvent, clip: TimelineClip) {
  const cue = cueOf(clip);
  if (!cue) return;
  drag = { x: event.clientX, offsetMs: cue.offsetMs, id: cue.id, moved: false };
  (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
}
function move(event: PointerEvent) {
  const cue = drag && scene.value.cues.find((entry) => entry.id === drag!.id);
  if (!drag || !cue) return;
  const delta = Math.round((event.clientX - drag.x) / PX_PER_MS / 10) * 10;
  if (!drag.moved && Math.abs(delta) < 40) return;
  if (!drag.moved) record();
  drag.moved = true;
  cue.offsetMs = drag.offsetMs + delta;
}
function nudge(event: KeyboardEvent, clip: TimelineClip) {
  const cue = cueOf(clip);
  const step = { ArrowLeft: -100, ArrowRight: 100 }[event.key];
  if (!cue || !step) return;
  event.preventDefault();
  record();
  cue.offsetMs += step * (event.shiftKey ? 10 : 1);
}
</script>

<template>
  <div class="vp-mixer" role="group" :aria-label="l('Multi-track timeline', 'បន្ទាត់ពេលច្រើនផ្លូវ')">
    <div class="vp-mixer-names">
      <span class="vp-muted tabular-nums">{{ clock(built.durationMs / 1000) }}</span>
      <span v-for="track in tracks" :key="track.id">{{ names[track.id] }}</span>
    </div>
    <div class="vp-mixer-lanes">
      <div :style="{ width: width + 'px' }">
        <div class="vp-mixer-ruler" aria-hidden="true">
          <span v-for="n in Math.floor(built.durationMs / 5000) + 1" :key="n" :style="{ left: (n - 1) * 5000 * PX_PER_MS + 'px' }">{{ clock((n - 1) * 5) }}</span>
        </div>
        <div v-for="track in tracks" :key="track.id" class="vp-lane">
          <button
            v-for="clip in track.clips"
            :key="clip.id"
            type="button"
            class="vp-clip"
            :class="{ 'is-active': active(clip), 'is-cue': clip.cueId }"
            :style="{ '--clip': color(clip), left: clip.startMs * PX_PER_MS + 'px', width: Math.max(6, clip.durationMs * PX_PER_MS) + 'px' }"
            :title="clip.label + ' · ' + (clip.durationMs / 1000).toFixed(1) + 's'"
            :aria-label="names[clip.track] + ': ' + clip.label + ' · ' + (clip.startMs / 1000).toFixed(1) + 's'"
            @click="pick(clip)"
            @pointerdown="grab($event, clip)"
            @pointermove="move"
            @pointerup="drag = undefined"
            @pointercancel="drag = undefined"
            @keydown="nudge($event, clip)"
          >
            <svg v-if="peaks(clip).length" :viewBox="`0 0 ${peaks(clip).length} 20`" preserveAspectRatio="none" aria-hidden="true">
              <rect v-for="(peak, i) in peaks(clip)" :key="i" :x="i" :y="10 - Math.max(0.5, peak * 9)" width="0.7" :height="Math.max(1, peak * 18)" />
            </svg>
            <span class="vp-clip-number">{{ clip.label }}</span>
          </button>
        </div>
        <span v-if="head >= 0" class="vp-playhead" :style="{ left: head + 'px' }" aria-hidden="true" />
      </div>
    </div>
  </div>
</template>
