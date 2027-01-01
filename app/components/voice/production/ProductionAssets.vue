<script setup lang="ts">
import { Copy, Download, Play, Star, Trash2, X } from "lucide-vue-next";
import ModernSelect from "~/components/ModernSelect.vue";
import { useProduction } from "~/composables/useProduction";
import { audioKinds, audioLimits, modeSeconds, type AudioAssetView, type AudioEstimate, type AudioJobView, type AudioKind } from "../../../../api/src/audio-studio/audio-contract";

const emit = defineEmits<{ use: [asset: AudioAssetView] }>();
const { l, project, listen, sound } = useProduction();
const { studio } = sound;
const dialog = ref<HTMLDialogElement>();
const search = ref("");
const kind = ref<"" | AudioKind>("");
const favorites = ref(false);
const collection = ref("");
const problem = ref("");
const kindName = (value: AudioKind) => ({ sfx: l("Effect", "អេហ្វិច"), ambience: l("Ambience", "បរិយាកាស"), music: l("Music", "តន្ត្រី") })[value];
const collections = computed(() => [...new Set([...studio.assets.value.values()].map((asset) => asset.collection).filter(Boolean))].sort());
const shown = computed(() => {
  const query = search.value.trim().toLowerCase();
  return [...studio.assets.value.values()].filter(
    (asset) =>
      (!kind.value || asset.kind === kind.value) &&
      (!favorites.value || asset.favorite) &&
      (!collection.value || asset.collection === collection.value) &&
      (!query || (asset.name + " " + asset.prompt).toLowerCase().includes(query)),
  );
});
const usage = computed(() => studio.options.value?.usage);
const megabytes = (bytes: number) => (bytes / 1_000_000).toFixed(1) + " MB";
async function act(work: () => Promise<unknown>) {
  problem.value = "";
  try {
    await work();
  } catch (error) {
    problem.value = (error as Error).message;
  }
}
const confirming = ref("");
function remove(asset: AudioAssetView) {
  if (confirming.value !== asset.id) return void (confirming.value = asset.id);
  confirming.value = "";
  void act(() => studio.remove(asset.id));
}
const download = (asset: AudioAssetView) =>
  act(async () => {
    // Fetched first: a link straight to the audio would play it in the tab instead of saving it.
    const response = await fetch(studio.url(asset.id));
    if (!response.ok) throw new Error(l("The sound could not be downloaded.", "មិនអាចទាញយកសំឡេងបានទេ។"));
    const link = document.createElement("a");
    link.href = URL.createObjectURL(await response.blob());
    link.download = asset.name.replace(/[\\/:*?"<>|]+/g, " ").trim().slice(0, 60) + (asset.mimeType === "audio/wav" ? ".wav" : ".mp3");
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 30_000);
  });

// ---- Making a new sound ----
const draft = reactive({ kind: "sfx" as AudioKind, prompt: "", seconds: modeSeconds[project.value.sound.mode].sfx });
watch(() => draft.kind, (next) => (draft.seconds = modeSeconds[project.value.sound.mode][next]));
const request = computed(() => ({ kind: draft.kind, prompt: draft.prompt.trim(), seconds: draft.seconds, loop: draft.kind !== "sfx", mode: project.value.sound.mode }));
const estimate = shallowRef<AudioEstimate>();
const jobs = ref<AudioJobView[]>([]);
const making = ref(false);
let stop = new AbortController();
watch(request, async (next) => {
  estimate.value = undefined;
  if (next.prompt.length < 3 || !studio.kinds.value.has(next.kind)) return;
  await new Promise((resolve) => setTimeout(resolve, 700));
  if (next !== request.value) return;
  estimate.value = await studio.estimate([next]).catch(() => undefined);
});
const ticket = computed(() => estimate.value?.tickets[0]);
async function make() {
  making.value = true;
  await act(async () => {
    const { tickets } = await studio.enqueue([request.value], 1);
    if (tickets[0]?.problem) throw new Error(tickets[0].problem);
    if (tickets[0]?.jobId) await studio.follow([tickets[0].jobId], stop.signal, (next) => (jobs.value = next));
    const failed = jobs.value.find((job) => job.state === "failed");
    if (failed) throw new Error(failed.error || "Generation failed");
    await studio.refresh();
    estimate.value = await studio.estimate([request.value]).catch(() => undefined);
  });
  making.value = false;
}
const waiting = computed(() => jobs.value.find((job) => job.state === "waiting" && job.retryAt));
onBeforeUnmount(() => stop.abort());
defineExpose({
  show: () => {
    void studio.refresh().catch(() => {});
    dialog.value?.showModal();
  },
  close: () => dialog.value?.close(),
});
</script>

<template>
  <dialog ref="dialog" class="vp-dialog" :aria-label="l('Sound library', 'បណ្ណាល័យសំឡេងផ្សំ')" @click.self="dialog?.close()">
    <header class="vp-row">
      <h2 class="flex-1">{{ l("Sound library", "បណ្ណាល័យសំឡេងផ្សំ") }} · {{ studio.assets.value.size }}</h2>
      <button type="button" class="vp-icon" :aria-label="l('Close', 'បិទ')" @click="dialog?.close()"><X :size="18" aria-hidden="true" /></button>
    </header>
    <div class="vp-dialog-body vp-form">
      <div class="vp-pair">
        <label><span>{{ l("Search", "ស្វែងរក") }}</span><input v-model="search" type="text" :maxlength="audioLimits.search" /></label>
        <label>
          <span>{{ l("Kind", "ប្រភេទ") }}</span>
          <ModernSelect v-model="kind" class="w-full"><option value="">{{ l("All", "ទាំងអស់") }}</option><option v-for="value in audioKinds" :key="value" :value="value">{{ kindName(value) }}</option></ModernSelect>
        </label>
        <label>
          <span>{{ l("Collection", "បណ្ដុំ") }}</span>
          <ModernSelect v-model="collection" class="w-full"><option value="">{{ l("All", "ទាំងអស់") }}</option><option v-for="value in collections" :key="value" :value="value">{{ value }}</option></ModernSelect>
        </label>
        <button type="button" class="vp-btn" :aria-pressed="favorites" @click="favorites = !favorites"><Star :size="15" aria-hidden="true" />{{ l("Favourites", "ចូលចិត្ត") }}</button>
      </div>

      <details class="vp-make">
        <summary>{{ l("Generate a new sound", "បង្កើតសំឡេងផ្សំថ្មី") }}</summary>
        <p v-if="studio.loaded.value && !studio.kinds.value.size" class="vp-muted">{{ l("Sound generation is not set up on this site yet.", "មុខងារបង្កើតសំឡេងផ្សំមិនទាន់បានដំឡើងនៅឡើយទេ។") }}</p>
        <fieldset v-else :disabled="making" class="vp-form">
          <div class="vp-pair">
            <label>
              <span>{{ l("Kind", "ប្រភេទ") }}</span>
              <ModernSelect v-model="draft.kind" class="w-full"><option v-for="value in audioKinds" :key="value" :value="value" :disabled="!studio.kinds.value.has(value)">{{ kindName(value) }}</option></ModernSelect>
            </label>
            <label><span>{{ l("Length", "ប្រវែង") }} (s)</span><input v-model.number="draft.seconds" type="number" min="0.5" max="300" step="0.5" /></label>
          </div>
          <label><span>{{ l("Sound description (English works best)", "ពណ៌នាសំឡេង (ភាសាអង់គ្លេសល្អជាង)") }}</span><input v-model="draft.prompt" type="text" :maxlength="audioLimits.prompt" /></label>
          <p v-if="ticket" role="status" class="vp-muted">
            <template v-if="ticket.problem">{{ ticket.problem }}</template>
            <template v-else-if="ticket.assetId">{{ l("Already in your library. No request needed.", "មានក្នុងបណ្ណាល័យរួចហើយ។ មិនចាំបាច់ស្នើទេ។") }}</template>
            <template v-else>{{ l("1 request to ", "១ សំណើទៅ ") }}{{ ticket.provider }} · {{ l("about $", "ប្រហែល $") }}{{ ticket.costUsd.toFixed(3) }}</template>
          </p>
          <button type="button" class="vp-btn is-primary" :disabled="!ticket || !!ticket.problem || !!ticket.assetId" @click="make">{{ making ? l("Generating…", "កំពុងបង្កើត…") : l("Generate", "បង្កើត") }}</button>
          <p v-if="waiting" role="status" class="vp-warning">{{ l("Waiting for the provider's limit. It resumes by itself at ", "កំពុងរង់ចាំកម្រិតរបស់អ្នកផ្ដល់សេវា។ នឹងបន្តដោយស្វ័យប្រវត្តិនៅ ") }}{{ new Date(waiting.retryAt!).toLocaleTimeString() }}</p>
        </fieldset>
      </details>
      <p v-if="problem" role="alert" class="vp-error">{{ problem }}</p>

      <p v-if="!shown.length" class="vp-muted">{{ l("No sounds here yet.", "មិនទាន់មានសំឡេងផ្សំទេ។") }}</p>
      <ul class="vp-assets">
        <li v-for="asset in shown" :key="asset.id">
          <button type="button" class="vp-icon" :aria-label="l('Listen', 'ស្ដាប់')" @click="listen(studio.url(asset.id), asset.name)"><Play :size="16" aria-hidden="true" /></button>
          <div class="vp-asset-main">
            <input class="vp-quiet" :value="asset.name" :maxlength="audioLimits.name" :aria-label="l('Name', 'ឈ្មោះ')" @change="act(() => studio.patch(asset.id, { name: ($event.target as HTMLInputElement).value.trim() || asset.name }))" />
            <small :title="asset.license">{{ kindName(asset.kind) }} · {{ (asset.durationMs / 1000).toFixed(1) }}s<template v-if="asset.loop"> · {{ l("loop", "វិលជុំ") }}</template> · {{ asset.provider }} · {{ megabytes(asset.bytes) }}</small>
          </div>
          <svg v-if="asset.peaks.length" class="vp-asset-wave" :viewBox="`0 0 ${asset.peaks.length} 20`" preserveAspectRatio="none" aria-hidden="true">
            <rect v-for="(peak, i) in asset.peaks" :key="i" :x="i" :y="10 - Math.max(0.5, peak * 9)" width="0.7" :height="Math.max(1, peak * 18)" />
          </svg>
          <input class="vp-quiet vp-asset-collection" :value="asset.collection" :maxlength="audioLimits.collection" :placeholder="l('Collection', 'បណ្ដុំ')" :aria-label="l('Collection', 'បណ្ដុំ')" @change="act(() => studio.patch(asset.id, { collection: ($event.target as HTMLInputElement).value.trim() }))" />
          <button type="button" class="vp-icon" :aria-pressed="asset.favorite" :aria-label="l('Favourite', 'ចូលចិត្ត')" @click="act(() => studio.patch(asset.id, { favorite: !asset.favorite }))"><Star :size="16" :fill="asset.favorite ? 'currentColor' : 'none'" aria-hidden="true" /></button>
          <button type="button" class="vp-icon" :aria-label="l('Duplicate', 'ចម្លង')" :title="l('Duplicate', 'ចម្លង')" @click="act(() => studio.duplicate(asset.id))"><Copy :size="16" aria-hidden="true" /></button>
          <button v-if="asset.standalone" type="button" class="vp-icon" :aria-label="l('Download', 'ទាញយក')" :title="l('Download', 'ទាញយក')" @click="download(asset)"><Download :size="16" aria-hidden="true" /></button>
          <button type="button" class="vp-icon" :class="{ 'is-danger': confirming === asset.id }" :aria-label="l('Delete', 'លុប')" @click="remove(asset)" @blur="confirming = ''"><Trash2 :size="16" aria-hidden="true" /><span v-if="confirming === asset.id">{{ l("Delete?", "លុប?") }}</span></button>
          <button type="button" class="vp-btn" @click="emit('use', asset)">{{ l("Use", "ប្រើ") }}</button>
        </li>
      </ul>
      <p v-if="usage" class="vp-muted">
        {{ l("Spent today: $", "ចំណាយថ្ងៃនេះ៖ $") }}{{ usage.spentTodayUsd.toFixed(3) }} / ${{ usage.dailyBudgetUsd.toFixed(2) }} · {{ l("Stored: ", "ផ្ទុក៖ ") }}{{ megabytes(usage.storedBytes) }} / {{ megabytes(usage.storageBytes) }}
        <template v-for="p in usage.providers" :key="p.id"> · {{ p.id }} {{ p.day }}/{{ p.rpd }} {{ l("today", "ថ្ងៃនេះ") }}</template>
      </p>
      <p class="vp-muted">{{ l("Sounds from a provider whose licence forbids isolated files can be used in a mix but not downloaded alone.", "សំឡេងពីអ្នកផ្ដល់សេវាដែលអាជ្ញាប័ណ្ណហាមចែកជាឯកសារដាច់ដោយឡែក អាចប្រើក្នុងការលាយបាន តែមិនអាចទាញយកដាច់ដោយឡែកទេ។") }}</p>
    </div>
  </dialog>
</template>
