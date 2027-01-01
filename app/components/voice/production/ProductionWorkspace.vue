<script setup lang="ts">
import { ArrowLeft, Download, FileText, Plus, Sparkles } from "lucide-vue-next";
import Draggable from "vuedraggable";
import VoicePlayer from "~/components/voice/VoicePlayer.vue";
import ProductionExport from "~/components/voice/production/ProductionExport.vue";
import ProductionImport from "~/components/voice/production/ProductionImport.vue";
import ProductionInspector from "~/components/voice/production/ProductionInspector.vue";
import ProductionLine from "~/components/voice/production/ProductionLine.vue";
import ProductionSidebar from "~/components/voice/production/ProductionSidebar.vue";
import ProductionTimeline from "~/components/voice/production/ProductionTimeline.vue";
import ProductionAssets from "~/components/voice/production/ProductionAssets.vue";
import ProductionMixer from "~/components/voice/production/ProductionMixer.vue";
import ProductionSound from "~/components/voice/production/ProductionSound.vue";
import ProductionSoundscape from "~/components/voice/production/ProductionSoundscape.vue";
import { adoptAsset } from "~/lib/voice-production/soundscape";
import type { AudioAssetView } from "../../../../api/src/audio-studio/audio-contract";
import { createProduction, productionKey } from "~/composables/useProduction";
import { estimateRequests, pendingLines } from "~/lib/voice-production/engine";
import { allLines, allScenes, createLine, lineState, projectLimits, type Project } from "~/lib/voice-production/project";

const props = defineProps<{ initial: Project }>();
const emit = defineEmits<{ close: [] }>();
const production = createProduction(props.initial);
provide(productionKey, production);
const {
  l, project, loaded, scene, line, selectLine, inspecting, saving, save, open, close,
  playing, playScenes, task, busy, progress, error, notice, cooldown, generate, cancel, sound,
} = production;
const library = ref<InstanceType<typeof ProductionAssets>>();
const soundscape = ref<InstanceType<typeof ProductionSoundscape>>();
const mixed = computed(() => scene.value.cues.some((cue) => !cue.proposed && sound.lengths.value.has(cue.assetId)));
/** A library sound goes into the cue being edited, or becomes a new cue of this scene. */
function useAsset(asset: AudioAssetView) {
  sound.record();
  const target = inspecting.value === "cue" && sound.cue.value?.kind === asset.kind
    ? sound.cue.value
    : sound.addCue(asset.kind, { label: asset.name.slice(0, 60) });
  Object.assign(target, { prompt: asset.prompt, seconds: Math.round(asset.durationMs / 100) / 10, variation: 0 });
  adoptAsset(target, asset.id);
  library.value?.close();
}
onMounted(open);
useReportToolActivity({ busy: () => busy.value, failed: () => Boolean(error.value) });
const importer = ref<InstanceType<typeof ProductionImport>>();
const exporter = ref<InstanceType<typeof ProductionExport>>();
const player = ref<InstanceType<typeof VoicePlayer>>();
const seconds = ref(0);

const saved = computed(() => ({
  saved: l("Saved", "បានរក្សាទុក"),
  saving: l("Saving…", "កំពុងរក្សាទុក…"),
  failed: l("Not saved. Browser storage is full or blocked.", "មិនបានរក្សាទុក។ កន្លែងផ្ទុកពេញ ឬត្រូវបានបិទ។"),
  conflict: l("Open in another tab with newer changes. Reopen this project to continue.", "បានកែក្នុងផ្ទាំងផ្សេង។ សូមបើកគម្រោងនេះឡើងវិញ។"),
}[saving.value]));

const lines = computed(() => allLines(project.value));
const pendingHere = computed(() => pendingLines(project.value, scene.value.lines));
const pendingAll = computed(() => pendingLines(project.value, lines.value));
const audible = computed(() => scene.value.lines.some((entry) => lineState(project.value, entry) === "ready"));
const cost = (count: number) => l(`About ${count} Gemini requests`, `ប្រហែល ${count} សំណើទៅ Gemini`);
const titled = computed(() => ({
  scene: cost(estimateRequests(project.value, pendingHere.value)),
  all: cost(estimateRequests(project.value, pendingAll.value)),
}));
const activity = computed(() => {
  if (task.value === "preview") return l("Preparing preview…", "កំពុងរៀបចំសាកស្ដាប់…");
  if (task.value !== "generate") return "";
  return (
    l("Generating ", "កំពុងបង្កើត ") + progress.done + " / " + progress.total +
    (progress.waitingMs ? l(" · next request in ", " · សំណើបន្ទាប់ក្នុង ") + Math.ceil(progress.waitingMs / 1000) + "s" : "")
  );
});

function addLine() {
  // A conversation usually alternates, so the next line goes to whoever spoke before the last speaker.
  const spoken = scene.value.lines;
  const previous = spoken.at(-1)?.actorId;
  const partner = spoken.findLast((entry) => entry.actorId !== previous)?.actorId;
  scene.value.lines.push(createLine(project.value, partner ?? previous ?? project.value.cast[0]!.id));
  const added = scene.value.lines.at(-1)!;
  selectLine(added);
  nextTick(() => document.querySelector<HTMLElement>(`[data-line="${CSS.escape(added.dialogueId)}"] textarea`)?.focus());
}
// Below the three-column width one pane shows at a time.
const pane = ref<"scenes" | "script" | "settings">("script");
watch([() => line.value?.id, () => scene.value.id], () => pane.value === "scenes" && (pane.value = "script"));
watch(inspecting, (value) => value === "voice" && (pane.value = "settings"));
// Sound editing keys work wherever the focus is, except in a text field or an open dialog, where
// the same keys belong to the browser's own editing.
function soundKeys(event: KeyboardEvent) {
  if ((event.target as HTMLElement).closest?.("input, textarea, select, [contenteditable]") || document.querySelector("dialog[open]")) return;
  if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "z") {
    event.preventDefault();
    if (event.shiftKey) sound.redo();
    else sound.undo();
  } else if ((event.key === "Delete" || event.key === "Backspace") && inspecting.value === "cue" && sound.cue.value) {
    event.preventDefault();
    sound.removeCue(sound.cue.value);
  }
}
onMounted(() => window.addEventListener("keydown", soundKeys));
onBeforeUnmount(() => window.removeEventListener("keydown", soundKeys));
function shortcut(event: KeyboardEvent) {
  if (event.key !== "Enter" || !(event.metaKey || event.ctrlKey) || !line.value || busy.value || cooldown.value) return;
  event.preventDefault();
  void generate([line.value], { listen: true });
}
let left = false;
async function back() {
  // Finish saving first, so the project list shows the latest state.
  left = true;
  await close();
  emit("close");
}
onBeforeUnmount(() => {
  if (!left) void close();
});
</script>

<template>
  <div class="vp-workspace" @keydown="shortcut">
    <header class="vp-top vp-row">
      <button type="button" class="vp-icon" :aria-label="l('All projects', 'គម្រោងទាំងអស់')" @click="back"><ArrowLeft :size="18" aria-hidden="true" /></button>
      <input v-model="project.title" class="vp-quiet vp-title" :maxlength="projectLimits.title" :aria-label="l('Project title', 'ចំណងជើងគម្រោង')" />
      <button v-if="saving === 'failed'" type="button" class="vp-btn" @click="save()">{{ l("Try again", "សាកម្ដងទៀត") }}</button>
      <span class="vp-saved" :class="'is-' + saving" role="status">{{ saved }}</span>
      <button type="button" class="vp-btn" @click="importer?.show()"><FileText :size="16" aria-hidden="true" />{{ l("Add script", "បន្ថែមអត្ថបទ") }}</button>
      <button type="button" class="vp-btn" @click="exporter?.show()"><Download :size="16" aria-hidden="true" />{{ l("Export", "ទាញយក") }}</button>
    </header>
    <div class="vp-panes vp-tabs" role="tablist">
      <button type="button" role="tab" :aria-selected="pane === 'scenes'" @click="pane = 'scenes'">{{ l("Scenes", "ឈុត") }}</button>
      <button type="button" role="tab" :aria-selected="pane === 'script'" @click="pane = 'script'">{{ l("Script", "អត្ថបទ") }}</button>
      <button type="button" role="tab" :aria-selected="pane === 'settings'" @click="pane = 'settings'">{{ l("Settings", "ការកំណត់") }}</button>
    </div>

    <div class="vp-body" :data-pane="pane">
      <ProductionSidebar />
      <main class="vp-script" :aria-label="l('Script', 'អត្ថបទ')">
        <input :key="scene.id" v-model="scene.title" class="vp-quiet vp-heading" :maxlength="projectLimits.title" :aria-label="l('Scene title', 'ចំណងជើងឈុត')" />
        <ProductionSound @library="library?.show()" @soundscape="soundscape?.show()" />
        <p v-if="!loaded" class="vp-muted">{{ l("Loading audio…", "កំពុងផ្ទុកសំឡេង…") }}</p>
        <Draggable v-model="scene.lines" item-key="id" handle=".vp-grip" :animation="150" class="vp-lines">
          <template #item="{ index }">
            <div><ProductionLine v-model="scene.lines[index]!" :index="index" /></div>
          </template>
        </Draggable>
        <div v-if="!scene.lines.length" class="vp-empty">
          <p>{{ l("Paste a script and the speakers are found for you.", "បិទភ្ជាប់អត្ថបទ រួចប្រព័ន្ធនឹងរកអ្នកនិយាយឱ្យអ្នក។") }}</p>
          <button type="button" class="vp-btn is-primary" @click="importer?.show()"><FileText :size="16" aria-hidden="true" />{{ l("Paste a script", "បិទភ្ជាប់អត្ថបទ") }}</button>
        </div>
        <button type="button" class="vp-btn" @click="addLine"><Plus :size="16" aria-hidden="true" />{{ l("Add line", "បន្ថែមឃ្លា") }}</button>
      </main>
      <ProductionInspector @library="library?.show()" />
    </div>

    <!-- "studio-bar" keeps the site's floating quick-expense button clear of the controls. -->
    <footer class="vp-bar studio-bar">
      <p v-if="error" role="alert" class="vp-error">{{ error }}</p>
      <p v-if="notice" role="status" class="vp-warning">{{ notice }}</p>
      <progress v-if="task === 'generate' && progress.total" :value="progress.done" :max="progress.total" :aria-label="activity" />
      <ProductionMixer v-if="mixed" :seconds="seconds" @seek="player?.seek($event)" />
      <ProductionTimeline v-else :seconds="seconds" @seek="player?.seek($event)" />
      <VoicePlayer ref="player" :src="playing.src" :pcm="playing.pcm" :label="activity || playing.label" autoplay @time="seconds = $event">
        <button v-if="busy" type="button" class="vp-btn" @click="cancel">{{ l("Cancel", "បោះបង់") }}</button>
        <button type="button" class="vp-btn" :disabled="!audible" @click="playScenes([scene], scene.title)">{{ l("Preview scene", "ស្ដាប់ឈុត") }}</button>
        <button v-if="allScenes(project).length > 1" type="button" class="vp-btn" :disabled="lines.length === pendingAll.length" @click="playScenes(allScenes(project), project.title)">{{ l("Preview all", "ស្ដាប់ទាំងអស់") }}</button>
        <button v-if="allScenes(project).length > 1" type="button" class="vp-btn" :disabled="busy || !!cooldown || !pendingHere.length" :title="titled.scene" @click="generate(scene.lines)">
          {{ l("Generate scene", "បង្កើតឈុត") }} · {{ pendingHere.length }}
        </button>
        <button type="button" class="vp-btn is-primary" :disabled="busy || !!cooldown || !pendingAll.length" :title="titled.all" @click="generate(lines)">
          <Sparkles :size="16" aria-hidden="true" />{{ l("Generate all", "បង្កើតទាំងអស់") }} · {{ pendingAll.length }}
        </button>
      </VoicePlayer>
      <p v-if="pendingAll.length && !busy" class="vp-muted">{{ titled.all }}. {{ l("Unchanged lines are not generated again.", "ឃ្លាដែលមិនបានកែ មិនបង្កើតម្ដងទៀតទេ។") }}</p>
    </footer>
    <ProductionImport ref="importer" />
    <ProductionExport ref="exporter" />
    <ProductionAssets ref="library" @use="useAsset" />
    <ProductionSoundscape ref="soundscape" />
  </div>
</template>
