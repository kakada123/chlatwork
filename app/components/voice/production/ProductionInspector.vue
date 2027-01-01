<script setup lang="ts">
import { Check, Play, X } from "lucide-vue-next";
import ModernCheckbox from "~/components/ModernCheckbox.vue";
import ModernSelect from "~/components/ModernSelect.vue";
import VoicePronunciations from "~/components/voice/VoicePronunciations.vue";
import VoiceSettingsPanel from "~/components/voice/VoiceSettingsPanel.vue";
import ProductionCue from "~/components/voice/production/ProductionCue.vue";
import { useProduction } from "~/composables/useProduction";
import { useVoiceCharacters } from "~/composables/useVoiceCharacters";
import { useVoiceSettings, voiceLimits } from "~/composables/useVoiceSettings";
import { findCharacter } from "~/lib/voice-characters";
import {
  allLines, allScenes, approveTake, cleanDialogueId, gameEvents, lineVoice, projectLimits, voicesOf, milliseconds,
  type VoiceOverride,
} from "~/lib/voice-production/project";

defineEmits<{ library: [] }>();
const { l, project, scene, sceneId, line, member, inspecting, audio, busy, cooldown, playTake, previewVoice } = useProduction();
const { preset, voiceNote, capabilities } = useVoiceSettings();
const { characters, choiceFor } = useVoiceCharacters();

// Casting a character from the library also brings its picture along.
watch(
  () => {
    const voice = member.value;
    return characters.value.find((entry) => entry.id === choiceFor(voice)) ?? findCharacter(voice, characters.value);
  },
  (character, previous) => {
    if (character && character !== previous && choiceFor(member.value) === character.id)
      member.value.avatar = character.avatar;
  },
);
const lineCount = computed(() => allLines(project.value).filter((entry) => entry.actorId === member.value.id).length);
function removeMember() {
  project.value.cast = project.value.cast.filter((entry) => entry.id !== member.value.id);
}

const effective = computed(() => line.value && lineVoice(project.value, line.value));
const lineMember = computed(() => project.value.cast.find((entry) => entry.id === line.value?.actorId));
const overrides = computed(() => Object.keys(line.value?.override ?? {}).length);
function setOverride<K extends keyof VoiceOverride>(key: K, value: VoiceOverride[K]) {
  if (!line.value || !lineMember.value) return;
  // Back at the character's own value the line follows the character again.
  if (value === lineMember.value[key] || value === "") delete line.value.override[key];
  else line.value.override[key] = value;
}
const slider = (event: Event) => Number((event.target as HTMLInputElement).value);

function moveToScene(id: string) {
  const target = allScenes(project.value).find((entry) => entry.id === id);
  const current = line.value;
  if (!target || !current || target.id === scene.value.id) return;
  scene.value.lines = scene.value.lines.filter((entry) => entry.id !== current.id);
  target.lines.push(current);
  sceneId.value = target.id;
}
const taken = computed(
  () => !!line.value && allLines(project.value).some((entry) => entry !== line.value && entry.dialogueId === line.value!.dialogueId),
);
function renameDialogue(event: Event) {
  const input = event.target as HTMLInputElement;
  const next = cleanDialogueId(input.value);
  if (line.value && next && next !== line.value.dialogueId) {
    // Links follow the line, so renaming never breaks a branch.
    const before = line.value.dialogueId;
    if (!taken.value)
      for (const entry of allLines(project.value)) entry.next = entry.next.map((id) => (id === before ? next : id));
    line.value.dialogueId = next;
  }
  input.value = line.value?.dialogueId ?? "";
}
const targets = computed(() =>
  allLines(project.value).filter((entry) => entry !== line.value && !line.value?.next.includes(entry.dialogueId)),
);
const events = computed<Record<string, string>>(() => ({
  "": l("Dialogue", "សន្ទនា"),
  cutscene: l("Cutscene", "ឈុតរឿង"),
  choice: l("Choice", "ជម្រើស"),
  success: l("Success", "ជោគជ័យ"),
  failure: l("Failure", "បរាជ័យ"),
  reaction: l("Reaction", "ប្រតិកម្ម"),
}));
const time = (at: number) => new Date(at).toLocaleTimeString([], { timeStyle: "short" });
</script>

<template>
  <aside class="vp-inspector" :aria-label="l('Settings', 'ការកំណត់')">
    <div class="vp-tabs" role="tablist">
      <button type="button" role="tab" :aria-selected="inspecting === 'line'" @click="inspecting = 'line'">{{ l("Line", "ឃ្លា") }}</button>
      <button type="button" role="tab" :aria-selected="inspecting === 'voice'" @click="inspecting = 'voice'">{{ l("Character", "តួអង្គ") }}</button>
      <button type="button" role="tab" :aria-selected="inspecting === 'cue'" @click="inspecting = 'cue'">{{ l("Sound", "សំឡេងផ្សំ") }}</button>
    </div>
    <ProductionCue v-if="inspecting === 'cue'" @library="$emit('library')" />

    <template v-if="inspecting === 'line'">
      <p v-if="!line" class="vp-muted">{{ l("Select a line to direct it.", "ជ្រើសឃ្លាមួយ ដើម្បីកំណត់ការសម្ដែង។") }}</p>
      <div v-else :key="line.id" class="vp-form">
        <label>
          <span>{{ l("Emotion", "អារម្មណ៍") }} ≈</span>
          <ModernSelect v-model="line.emotion" class="w-full">
            <option value="">{{ l("Character default", "តាមតួអង្គ") }} · {{ preset(lineMember?.defaultEmotion ?? "natural") }}</option>
            <option v-for="v in capabilities.emotions" :key="v" :value="v">{{ preset(v) }}</option>
          </ModernSelect>
        </label>
        <label>
          <span>{{ l("Delivery", "របៀបបញ្ចេញសំឡេង") }} ≈</span>
          <input v-model="line.delivery" :maxlength="projectLimits.delivery" :placeholder="l('Slowly, out of breath', 'យឺតៗ ហត់ដង្ហើម')" />
        </label>
        <div class="vp-pair">
          <label><span>{{ l("Pause before", "ឈប់មុន") }} (ms)</span><input :value="line.pauseBeforeMs" @change="line.pauseBeforeMs = milliseconds($event, projectLimits.pause)" type="number" min="0" :max="projectLimits.pause" step="100" /></label>
          <label><span>{{ l("Pause after", "ឈប់ក្រោយ") }} (ms)</span><input :value="line.pauseAfterMs" @change="line.pauseAfterMs = milliseconds($event, projectLimits.pause)" type="number" min="0" :max="projectLimits.pause" step="100" /></label>
        </div>

        <section v-if="line.takes.length">
          <h3>{{ l("Takes", "ការថត") }} · {{ line.takes.length }}</h3>
          <ul class="vp-takes">
            <li v-for="(take, i) in line.takes" :key="take.id" :class="{ 'is-active': take.id === line.takeId }">
              <button type="button" class="vp-icon" :disabled="!audio.has(take.audio)" :aria-label="l('Play take ', 'ចាក់ការថត ') + (i + 1)" @click="playTake(line, take)"><Play :size="14" aria-hidden="true" /></button>
              <span class="flex-1">{{ l("Take ", "ការថត ") }}{{ i + 1 }} <small>{{ (take.bytes / 48000).toFixed(1) }}s · {{ time(take.at) }}</small></span>
              <button type="button" class="vp-btn" :aria-pressed="take.id === line.takeId" @click="approveTake(project, line, take.id)">
                <Check v-if="take.id === line.takeId" :size="14" aria-hidden="true" />{{ take.id === line.takeId ? l("Approved", "បានជ្រើស") : l("Use", "ប្រើ") }}
              </button>
              <small v-if="take.warning || take.check" class="vp-note">{{ take.warning }} {{ take.check }} {{ take.heard }}</small>
            </li>
          </ul>
        </section>

        <details v-if="project.kind === 'game'" open>
          <summary>{{ l("Game", "ហ្គេម") }}</summary>
          <div class="vp-form">
            <div class="vp-pair">
              <label><span>{{ l("Dialogue ID", "លេខសម្គាល់") }}</span><input :value="line.dialogueId" maxlength="80" :aria-invalid="taken" @change="renameDialogue" /></label>
              <label>
                <span>{{ l("Type", "ប្រភេទ") }}</span>
                <ModernSelect v-model="line.event" class="w-full"><option v-for="v in gameEvents" :key="v" :value="v">{{ events[v] }}</option></ModernSelect>
              </label>
            </div>
            <p v-if="taken" class="vp-error">{{ l("Another line uses this ID.", "មានឃ្លាផ្សេងប្រើលេខសម្គាល់នេះហើយ។") }}</p>
            <label><span>{{ l("Event key", "ឈ្មោះព្រឹត្តិការណ៍") }}</span><input v-model.trim="line.eventKey" :maxlength="projectLimits.key" placeholder="door.open" /></label>
            <label>
              <span>{{ l("Next dialogue", "ឃ្លាបន្ទាប់") }}</span>
              <ModernSelect modelValue="" class="w-full" @update:modelValue="$event && line!.next.push($event)">
                <option value="">{{ l("Add a branch…", "បន្ថែមផ្លូវ…") }}</option>
                <option v-for="entry in targets" :key="entry.id" :value="entry.dialogueId">{{ entry.dialogueId }} · {{ entry.text.slice(0, 40) }}</option>
              </ModernSelect>
            </label>
            <div v-if="line.next.length" class="vp-wrap">
              <button v-for="id in line.next" :key="id" type="button" class="vp-btn" :aria-label="l('Remove branch ', 'ដកផ្លូវ ') + id" @click="line.next = line.next.filter((other) => other !== id)">
                {{ id }}<X :size="12" aria-hidden="true" />
              </button>
            </div>
          </div>
        </details>

        <details>
          <summary>{{ l("Advanced", "បន្ថែម") }}<span v-if="overrides" class="vp-tag">{{ overrides }}</span></summary>
          <div v-if="effective && lineMember" class="vp-form">
            <p class="vp-muted">{{ l("These change this line only.", "ប្ដូរតែឃ្លានេះប៉ុណ្ណោះ។") }}</p>
            <label>
              <span>{{ l("Voice", "សំឡេង") }}</span>
              <ModernSelect :modelValue="effective.voiceId" class="w-full" @update:modelValue="setOverride('voiceId', $event)">
                <option v-for="v in voicesOf(lineMember.gender)" :key="v" :value="v">{{ v }} · {{ voiceNote(v) }}</option>
              </ModernSelect>
            </label>
            <label>
              <span>{{ l("Speaking style", "របៀបនិយាយ") }} ≈</span>
              <ModernSelect :modelValue="effective.speakingStyle" class="w-full" @update:modelValue="setOverride('speakingStyle', $event)">
                <option v-for="v in capabilities.styles" :key="v" :value="v">{{ preset(v) }}</option>
              </ModernSelect>
            </label>
            <label><span>{{ l("Speed", "ល្បឿន") }} · {{ effective.speed.toFixed(2) }}×</span><input type="range" v-bind="voiceLimits.speed" :value="effective.speed" @change="setOverride('speed', slider($event))" /></label>
            <label><span>{{ l("Pitch", "កម្ពស់សំឡេង") }} · {{ effective.pitch }}</span><input type="range" v-bind="voiceLimits.pitch" :value="effective.pitch" @change="setOverride('pitch', slider($event))" /></label>
            <button v-if="overrides" type="button" class="vp-btn" @click="line.override = {}">{{ l("Follow the character", "ប្រើតាមតួអង្គវិញ") }}</button>
            <div class="vp-pair">
              <label><span>{{ l("Cut start", "កាត់ដើម") }} (ms)</span><input :value="line.trimStartMs" @change="line.trimStartMs = milliseconds($event, projectLimits.trim)" type="number" min="0" step="50" /></label>
              <label><span>{{ l("Cut end", "កាត់ចុង") }} (ms)</span><input :value="line.trimEndMs" @change="line.trimEndMs = milliseconds($event, projectLimits.trim)" type="number" min="0" step="50" /></label>
            </div>
            <label>
              <span>{{ l("Scene", "ឈុត") }}</span>
              <ModernSelect :modelValue="scene.id" class="w-full" @update:modelValue="moveToScene">
                <option v-for="entry in allScenes(project)" :key="entry.id" :value="entry.id">{{ entry.title }}</option>
              </ModernSelect>
            </label>
          </div>
        </details>
        <p class="vp-muted">
          {{ l("≈ is a direction to Gemini and can vary. Voice is a native setting. Speed, pitch and loudness are applied exactly afterwards by FFmpeg. Pauses and cuts never need new audio.", "≈ ជាការណែនាំដល់ Gemini ហើយអាចប្រែប្រួល។ សំឡេងជាការកំណត់ផ្ទាល់។ ល្បឿន កម្ពស់ និងកម្រិតសំឡេង អនុវត្តពិតប្រាកដដោយ FFmpeg។ ការឈប់ និងការកាត់ មិនត្រូវការសំឡេងថ្មីទេ។") }}
        </p>
      </div>
    </template>

    <div v-else class="vp-form">
      <VoiceSettingsPanel
        :key="member.id"
        v-model="project.cast[project.cast.indexOf(member)]!"
        :preview-disabled="busy || !!cooldown"
        @preview="previewVoice"
      />
      <button v-if="project.cast.length > 1" type="button" class="vp-btn" :disabled="!!lineCount" @click="removeMember">
        {{ lineCount ? l(`Speaks ${lineCount} lines`, `និយាយ ${lineCount} ឃ្លា`) : l("Remove from project", "ដកចេញពីគម្រោង") }}
      </button>
      <details>
        <summary>{{ l("Project audio", "សំឡេងគម្រោង") }}</summary>
        <ModernCheckbox v-model="project.trim">{{ l("Trim silence at the edges", "កាត់ភាពស្ងាត់ដើម និងចុង") }}</ModernCheckbox>
        <ModernCheckbox v-model="project.compress">{{ l("Gentle compression", "បង្រួមកម្រិតសំឡេងបន្តិច") }}</ModernCheckbox>
        <ModernCheckbox v-model="project.verify">{{ l("Check words by transcription (extra usage)", "ផ្ទៀងផ្ទាត់ពាក្យ (ប្រើកូតាបន្ថែម)") }}</ModernCheckbox>
        <VoicePronunciations v-model="project.dictionary" />
      </details>
    </div>
  </aside>
</template>
