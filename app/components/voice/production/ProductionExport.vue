<script setup lang="ts">
import { X } from "lucide-vue-next";
import ModernCheckbox from "~/components/ModernCheckbox.vue";
import ModernSelect from "~/components/ModernSelect.vue";
import { useProduction } from "~/composables/useProduction";
import { allLines, allScenes, dialogueProblems, lineState, milliseconds, projectLimits } from "~/lib/voice-production/project";

const {
  l, project, scene, line, busy, task, progress, error, cancel,
  exportLine, exportScenes, exportSubtitles, exportProject, exportPackage, exportTimeline, exportStems, sound,
} = useProduction();
const withSound = computed(() => sound.hasSound(allScenes(project.value)));
const dialog = ref<HTMLDialogElement>();
const lines = computed(() => allLines(project.value).filter((entry) => entry.text.trim()));
const ready = computed(() => lines.value.filter((entry) => lineState(project.value, entry) === "ready").length);
const inScene = computed(() => scene.value.lines.some((entry) => lineState(project.value, entry) === "ready"));
const problems = computed(() => dialogueProblems(project.value));
defineExpose({ show: () => dialog.value?.showModal() });
</script>

<template>
  <dialog ref="dialog" class="vp-dialog is-small" :aria-label="l('Export', 'ទាញយក')" @click.self="dialog?.close()">
    <header class="vp-row">
      <h2 class="flex-1">{{ l("Export", "ទាញយក") }}</h2>
      <button type="button" class="vp-icon" :aria-label="l('Close', 'បិទ')" @click="dialog?.close()"><X :size="18" aria-hidden="true" /></button>
    </header>
    <div class="vp-dialog-body vp-form">
      <p v-if="ready < lines.length" role="status" class="vp-warning">
        {{ l(`${lines.length - ready} of ${lines.length} lines have no current audio and will be left out.`, `${lines.length - ready} ក្នុងចំណោម ${lines.length} ឃ្លា មិនទាន់មានសំឡេងថ្មី ហើយនឹងមិនបញ្ចូលទេ។`) }}
      </p>
      <p v-if="project.kind === 'game' && problems.duplicates.length" role="status" class="vp-warning">{{ l("Dialogue IDs used twice: ", "លេខសម្គាល់ស្ទួន៖ ") }}{{ problems.duplicates.join(", ") }}</p>
      <p v-if="project.kind === 'game' && problems.dangling.length" role="status" class="vp-warning">
        {{ l("Branches to missing dialogue: ", "ផ្លូវទៅឃ្លាដែលមិនមាន៖ ") }}{{ problems.dangling.map((link) => link.from + " → " + link.to).join(", ") }}
      </p>
      <fieldset :disabled="busy" class="vp-form">
        <div class="vp-pair">
          <label>
            <span>{{ l("Format", "ទម្រង់") }}</span>
            <ModernSelect v-model="project.export.format" class="w-full"><option value="wav">WAV · 24 kHz</option><option value="mp3">MP3 · 96 kbps</option></ModernSelect>
          </label>
          <label><span>{{ l("Between lines", "ចន្លោះឃ្លា") }} (ms)</span><input type="number" min="0" step="50" :value="project.export.lineGapMs" @change="project.export.lineGapMs = milliseconds($event, projectLimits.pause)" /></label>
          <label><span>{{ l("Between scenes", "ចន្លោះឈុត") }} (ms)</span><input type="number" min="0" step="100" :value="project.export.sceneGapMs" @change="project.export.sceneGapMs = milliseconds($event, projectLimits.pause)" /></label>
        </div>
        <ModernCheckbox v-model="project.export.normalize">{{ l("Raise combined audio to a −1 dB peak", "លើកកម្រិតសំឡេងរួមដល់ −1 dB") }}</ModernCheckbox>
        <ModernCheckbox v-model="project.export.speakerNames">{{ l("Speaker names in subtitles", "ដាក់ឈ្មោះអ្នកនិយាយក្នុងអក្សររត់") }}</ModernCheckbox>
        <button type="button" class="vp-btn is-primary" :disabled="!ready" @click="exportPackage">{{ l("Full package (ZIP): every file, subtitles and manifest", "កញ្ចប់ពេញ (ZIP)៖ សំឡេងទាំងអស់ អក្សររត់ និង manifest") }}</button>
        <div class="vp-wrap">
          <button type="button" class="vp-btn" :disabled="!ready" @click="exportScenes(allScenes(project), 'full')">{{ l("Whole project", "គម្រោងទាំងមូល") }}</button>
          <button type="button" class="vp-btn" :disabled="!inScene" @click="exportScenes([scene], 'scene')">{{ l("This scene", "ឈុតនេះ") }}</button>
          <button type="button" class="vp-btn" :disabled="!line || lineState(project, line) !== 'ready'" @click="exportLine(line!)">{{ l("Selected line", "ឃ្លាដែលបានជ្រើស") }}</button>
          <button type="button" class="vp-btn" :disabled="!ready" @click="exportSubtitles">SRT</button>
          <button type="button" class="vp-btn" @click="exportProject">{{ l("Project JSON", "គម្រោង JSON") }}</button>
          <button type="button" class="vp-btn" :disabled="!ready" @click="exportTimeline">{{ l("Timeline JSON", "បន្ទាត់ពេល JSON") }}</button>
          <button v-if="withSound" type="button" class="vp-btn" :disabled="!ready" @click="exportStems">{{ l("Stems: voice and sound (WAV)", "Stems៖ សំឡេងនិយាយ និងសំឡេងផ្សំ (WAV)") }}</button>
        </div>
      </fieldset>
      <p v-if="task === 'export'" role="status" class="vp-row">
        <span class="flex-1">{{ l("Preparing files…", "កំពុងរៀបចំឯកសារ…") }} <template v-if="progress.total">{{ progress.done }} / {{ progress.total }}</template></span>
        <button type="button" class="vp-btn" @click="cancel">{{ l("Cancel", "បោះបង់") }}</button>
      </p>
      <p v-if="error" role="alert" class="vp-error">{{ error }}</p>
      <p v-if="withSound" class="vp-muted">{{ l("With sound, WAV is the full mix at 44.1 kHz stereo and MP3 is 24 kHz mono. The timeline JSON lists every clip with its track, start, length, volume and fades.", "ពេលមានសំឡេងផ្សំ WAV គឺជាការលាយពេញ 44.1 kHz stereo ហើយ MP3 គឺ 24 kHz mono។ បន្ទាត់ពេល JSON រាយគ្រប់ក្លីបជាមួយផ្លូវ ពេលចាប់ផ្ដើម ប្រវែង កម្រិតសំឡេង និងការចូល/ចេញ។") }}</p>
      <p class="vp-muted">{{ l("Each line is already levelled to about −18 LUFS. The project JSON holds the script and cast, not the audio.", "ឃ្លានីមួយៗត្រូវបានតម្រឹមកម្រិតសំឡេងប្រហែល −18 LUFS រួចហើយ។ គម្រោង JSON មានអត្ថបទ និងតួអង្គ មិនមានសំឡេងទេ។") }}</p>
    </div>
  </dialog>
</template>
