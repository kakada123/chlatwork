<script setup lang="ts">
import { Play, X } from "lucide-vue-next";
import ModernCheckbox from "~/components/ModernCheckbox.vue";
import ModernSelect from "~/components/ModernSelect.vue";
import { analyzeScript, useProduction } from "~/composables/useProduction";
import { useVoiceCharacters } from "~/composables/useVoiceCharacters";
import { useVoiceSettings } from "~/composables/useVoiceSettings";
import type { VoiceCharacter } from "~/lib/voice-characters";
import {
  allLines, createChapter, createLine, createMember, createScene, projectLimits, type Scene,
} from "~/lib/voice-production/project";
import { parseScript, suggestCharacters, type ParsedScript } from "~/lib/voice-production/script-parser";
import type { Line, VoiceActor } from "../../../../api/src/text-to-voice/studio-contract";

const { l, project, sceneId, busy, cooldown, previewVoice } = useProduction();
const { preset } = useVoiceSettings();
const { characters, nameOf, voiceOf, choose, markRecent, load } = useVoiceCharacters();
const dialog = ref<HTMLDialogElement>();
const source = ref("");
const analyzed = shallowRef<ParsedScript>();
const analyzing = ref(false);
const warning = ref("");
// Local detection follows the text. An analysis replaces it until the text changes again.
const parsed = computed(() => analyzed.value ?? parseScript(source.value));
watch(source, () => {
  analyzed.value = undefined;
  warning.value = "";
});
const lineTotal = computed(() => parsed.value.scenes.reduce((sum, entry) => sum + entry.lines.length, 0));

// "cast:<id>" keeps someone already in the project. "character:<id>" adds a character from the library.
const chosen = reactive(new Map<string, string>());
const suggested = computed(() => {
  const picks = new Map<string, string>();
  const fresh: string[] = [];
  for (const { name } of parsed.value.speakers) {
    const known = project.value.cast.find((member) => member.name.trim().toLowerCase() === name.toLowerCase());
    if (known) picks.set(name, "cast:" + known.id);
    else fresh.push(name);
  }
  for (const [name, id] of suggestCharacters(fresh, characters.value)) picks.set(name, "character:" + id);
  return picks;
});
const castingOf = (name: string) => chosen.get(name) ?? suggested.value.get(name) ?? "";
const characterOf = (value: string): VoiceCharacter | undefined =>
  value.startsWith("character:") ? characters.value.find((entry) => "character:" + entry.id === value) : undefined;
function listen(name: string) {
  const value = castingOf(name);
  const character = characterOf(value);
  const voice: VoiceActor | undefined = character
    ? { ...createMember({ ...voiceOf(character), name }) }
    : project.value.cast.find((member) => "cast:" + member.id === value);
  if (voice) void previewVoice(voice, character);
}

const untouched = () => !allLines(project.value).some((line) => line.text.trim());
const replace = ref(false);
function show() {
  load();
  chosen.clear();
  // A blank project has nothing to keep. Otherwise a pasted script is always added after existing work.
  replace.value = false;
  dialog.value?.showModal();
}
async function analyze() {
  if (analyzing.value) return;
  analyzing.value = true;
  warning.value = "";
  const text = source.value;
  try {
    const data = (await analyzeScript(text)) as { actors: VoiceActor[]; segments: Line[]; notes: string[]; fallback?: string };
    if (text !== source.value) return;
    const scenes: ParsedScript["scenes"] = [];
    let label = "";
    for (const segment of data.segments) {
      if (!scenes.length || label !== segment.sceneId) {
        label = segment.sceneId;
        scenes.push({ chapter: "", title: "", lines: [] });
      }
      scenes.at(-1)!.lines.push({
        speaker: data.actors.find((actor) => actor.id === segment.actorId)?.name ?? "",
        text: segment.spokenText,
        emotion: segment.emotion,
        delivery: segment.actingInstructions,
      });
    }
    analyzed.value = {
      scenes,
      speakers: data.actors.map(({ name }) => ({
        name,
        lines: scenes.flatMap((entry) => entry.lines).filter((line) => line.speaker === name).length,
      })),
      skipped: data.notes.map((note) => note.trim()).filter((note) => /[\p{L}\p{N}]/u.test(note)),
    };
    if (data.fallback)
      warning.value = l("Gemini could not analyze this reliably. This is a simple draft of your own lines.", "Gemini មិនអាចវិភាគបានត្រឹមត្រូវទេ។ នេះជាសេចក្ដីព្រាងសាមញ្ញពីឃ្លាដើមរបស់អ្នក។");
  } catch (error) {
    warning.value = l("Analysis failed: ", "ការវិភាគបរាជ័យ៖ ") + (error as Error).message;
  } finally {
    analyzing.value = false;
  }
}

function apply() {
  const fresh = untouched() || replace.value;
  const actors = new Map<string, string>();
  // Suggestions depend on the cast, which grows below. Fix what the dialog shows before touching it.
  const casting = parsed.value.speakers.map(({ name }) => [name, castingOf(name)] as const);
  for (const [name, value] of casting) {
    const character = characterOf(value);
    if (!character) {
      actors.set(name, project.value.cast.find((member) => "cast:" + member.id === value)?.id ?? project.value.cast[0]!.id);
      continue;
    }
    project.value.cast.push(createMember({ ...voiceOf(character), name: name.slice(0, 80), avatar: character.avatar }));
    const added = project.value.cast.at(-1)!;
    choose(added, character.id);
    markRecent(character.id);
    actors.set(name, added.id);
  }
  const start = fresh ? 0 : project.value.chapters.at(-1)!.scenes.length;
  const groups: { title: string; scenes: Scene[] }[] = [];
  parsed.value.scenes.forEach((entry, i) => {
    const next = createScene(entry.title || l("Scene ", "ឈុត ") + (start + i + 1));
    next.lines = entry.lines.map((line) =>
      createLine(project.value, actors.get(line.speaker) ?? project.value.cast[0]!.id, {
        text: line.text.slice(0, projectLimits.text),
        emotion: line.emotion === "natural" ? "" : line.emotion,
        delivery: line.delivery,
      }),
    );
    const group = groups.at(-1);
    if (group && group.title === entry.chapter) group.scenes.push(next);
    else groups.push({ title: entry.chapter, scenes: [next] });
  });
  if (fresh) {
    const first = project.value.chapters[0]!.title;
    project.value.chapters = groups.map((group) => createChapter(group.title || first, group.scenes));
    const speaking = new Set(allLines(project.value).map((line) => line.actorId));
    project.value.cast = project.value.cast.filter((member) => speaking.has(member.id));
  } else
    for (const group of groups)
      // Scenes without a chapter heading continue the chapter being worked on.
      if (group.title) project.value.chapters.push(createChapter(group.title, group.scenes));
      else project.value.chapters.at(-1)!.scenes.push(...group.scenes);
  sceneId.value = groups[0]!.scenes[0]!.id;
  source.value = "";
  dialog.value?.close();
}
defineExpose({ show });
</script>

<template>
  <dialog ref="dialog" class="vp-dialog" :aria-label="l('Add a script', 'បន្ថែមអត្ថបទ')" @click.self="dialog?.close()">
    <header class="vp-row">
      <h2 class="flex-1">{{ l("Add a script", "បន្ថែមអត្ថបទ") }}</h2>
      <button type="button" class="vp-icon" :aria-label="l('Close', 'បិទ')" @click="dialog?.close()"><X :size="18" aria-hidden="true" /></button>
    </header>
    <div class="vp-dialog-body vp-import">
      <div class="vp-form">
        <textarea
          v-model="source"
          lang="km"
          class="vp-source"
          :aria-label="l('Script', 'អត្ថបទ')"
          :placeholder="l('Name: what they say', 'ពូសៅ: ឯងមករកបន្ទប់ជួលមែនទេ?')"
        />
        <p class="vp-muted">
          {{ l("Start lines with a name and a colon. Headings such as “Scene 2” or “Chapter 1” start new ones, and (whispering) becomes a direction. Your words are never changed.", "ចាប់ផ្ដើមឃ្លាដោយឈ្មោះ និងសញ្ញា ៖។ ចំណងជើងដូចជា «ឈុតទី ២» ឬ «ជំពូកទី ១» បង្កើតផ្នែកថ្មី ហើយ (ខ្សឹប) ក្លាយជាការណែនាំ។ ពាក្យរបស់អ្នកមិនត្រូវបានកែទេ។") }}
        </p>
        <button type="button" class="vp-btn" :disabled="!source.trim() || source.length > 12000 || analyzing || busy" @click="analyze">
          {{ analyzing ? l("Analyzing…", "កំពុងវិភាគ…") : l("No names in the script? Analyze with Gemini", "គ្មានឈ្មោះក្នុងអត្ថបទ? វិភាគដោយ Gemini") }}
        </button>
        <p v-if="warning" role="status" class="vp-warning">{{ warning }}</p>
      </div>
      <div v-if="lineTotal" class="vp-form">
        <h3>{{ l(`${parsed.speakers.length} speakers · ${lineTotal} lines`, `អ្នកនិយាយ ${parsed.speakers.length} · ${lineTotal} ឃ្លា`) }}</h3>
        <ul class="vp-casting">
          <li v-for="speaker in parsed.speakers" :key="speaker.name" :data-speaker="speaker.name">
            <span class="min-w-0">
              <b class="block truncate">{{ speaker.name }}</b>
              <small>{{ l(speaker.lines === 1 ? "1 line" : speaker.lines + " lines", speaker.lines + " ឃ្លា") }}</small>
            </span>
            <ModernSelect :modelValue="castingOf(speaker.name)" class="w-full" :aria-label="l('Voice for ', 'សំឡេងសម្រាប់ ') + speaker.name" @update:model-value="chosen.set(speaker.name, $event)">
              <optgroup v-if="project.cast.length" :label="l('In this project', 'ក្នុងគម្រោងនេះ')">
                <option v-for="member in project.cast" :key="member.id" :value="'cast:' + member.id">{{ member.avatar }} {{ member.name }}</option>
              </optgroup>
              <optgroup :label="l('Character library', 'បណ្ណាល័យតួអង្គ')">
                <option v-for="character in characters" :key="character.id" :value="'character:' + character.id">{{ character.avatar }} {{ nameOf(character) }} · {{ preset(character.preset.ageGroup) }} · {{ character.preset.voiceId }}</option>
              </optgroup>
            </ModernSelect>
            <button type="button" class="vp-icon" :disabled="busy || !!cooldown" :aria-label="l('Preview voice for ', 'សាកស្ដាប់សំឡេង ') + speaker.name" @click="listen(speaker.name)"><Play :size="16" aria-hidden="true" /></button>
          </li>
        </ul>
        <details>
          <summary>{{ l("Check the lines", "ពិនិត្យឃ្លា") }}</summary>
          <template v-for="(entry, i) in parsed.scenes" :key="i">
            <h4>{{ [entry.chapter, entry.title].filter(Boolean).join(" · ") || l("Scene ", "ឈុត ") + (i + 1) }}</h4>
            <p v-for="(line, j) in entry.lines" :key="j" class="vp-check">
              <b>{{ line.speaker }}</b> {{ line.text }}
              <small v-if="line.delivery">({{ line.delivery }}<template v-if="line.emotion"> → {{ preset(line.emotion) }}</template>)</small>
            </p>
          </template>
        </details>
        <details v-if="parsed.skipped.length" open>
          <summary>{{ l("Will not be spoken", "មិនត្រូវបានអាន") }} · {{ parsed.skipped.length }}</summary>
          <p v-for="(text, i) in parsed.skipped" :key="i" class="vp-check">{{ text }}</p>
        </details>
      </div>
    </div>
    <footer class="vp-row">
      <ModernCheckbox v-if="!untouched()" v-model="replace">{{ l("Replace the current script", "ជំនួសអត្ថបទបច្ចុប្បន្ន") }}</ModernCheckbox>
      <span class="flex-1" />
      <button type="button" class="vp-btn is-primary" :disabled="!lineTotal || analyzing || busy" @click="apply">
        {{ untouched() || replace ? l("Use this script", "ប្រើអត្ថបទនេះ") : l("Add to project", "បន្ថែមទៅគម្រោង") }}
      </button>
    </footer>
  </dialog>
</template>
