<script setup lang="ts">
import { computed, nextTick, onMounted, reactive, ref } from "vue";
import ModernSelect from "~/components/ModernSelect.vue";
import { useVoiceCharacters } from "~/composables/useVoiceCharacters";
import { useVoiceSettings, voiceLimits } from "~/composables/useVoiceSettings";
import {
  characterCategories,
  createCustomCharacter,
  filterCharacters,
  findCharacter,
  isPlaceholderName,
  libraryLimits,
  presetOf,
  samePreset,
  type CharacterCategory,
  type CharacterFilter,
  type VoiceCharacter,
} from "~/lib/voice-characters";
import type { VoiceActor } from "../../../api/src/text-to-voice/studio-contract";

const voice = defineModel<VoiceActor>({ required: true });
const props = defineProps<{
  expanded?: boolean;
  previewDisabled?: boolean;
  previewing?: boolean;
}>();
const emit = defineEmits<{
  preview: [voice: VoiceActor, character?: VoiceCharacter];
}>();
const { l, capabilities, preset, voiceNote } = useVoiceSettings();
const {
  library,
  characters,
  canAddCustom,
  nameOf,
  voiceOf,
  choiceFor,
  choose,
  load,
  toggleFavorite,
  markRecent,
  addCustom,
  replaceCustom,
  removeCustom,
} = useVoiceCharacters();
onMounted(load);

const text = (pair: readonly [string, string]) => l(pair[0], pair[1]);
const baseVoices =
  capabilities.voices.male.length + capabilities.voices.female.length;

// A remembered choice wins. Otherwise the character is recognised from the voice itself,
// which is how a reopened project finds its characters again.
const selected = computed(
  () =>
    characters.value.find((character) => character.id === choiceFor(voice.value)) ??
    findCharacter(voice.value, characters.value),
);
const customized = computed(
  () => !!selected.value && !samePreset(voice.value, selected.value.preset),
);

// Where there is room the list sits in the page. In a narrow inspector it opens as a popup,
// so choosing a character never makes the settings column longer.
const browsing = ref(props.expanded);
const popup = ref<HTMLDialogElement | HTMLElement>();
async function browse(open: boolean) {
  browsing.value = open;
  if (props.expanded) return;
  await nextTick();
  const dialog = popup.value as HTMLDialogElement | undefined;
  if (open) dialog?.showModal();
  else dialog?.close();
}
const query = ref("");
const filter = ref<CharacterFilter>("all");
const traits = reactive({ gender: "", ageGroup: "" });
const visible = computed(() =>
  filterCharacters(characters.value, library.value, filter.value, query.value, traits),
);

// Arrow keys move between characters as they are laid out, whatever the number of columns.
function walk(event: KeyboardEvent) {
  const step = { ArrowRight: [1, 0], ArrowLeft: [-1, 0], ArrowDown: [0, 1], ArrowUp: [0, -1] }[event.key];
  const list = event.currentTarget as HTMLElement;
  const picks = Array.from(list.querySelectorAll<HTMLElement>(".character-pick"));
  const at = picks.indexOf(event.target as HTMLElement);
  if (!step || at < 0) return;
  event.preventDefault();
  const top = picks[0]!.getBoundingClientRect().top;
  const columns = Math.max(1, picks.filter((pick) => Math.abs(pick.getBoundingClientRect().top - top) < 4).length);
  picks[at + step[0]! + step[1]! * columns]?.focus();
}

function apply(character: VoiceCharacter, keepName: boolean) {
  const next = voiceOf(character);
  // Gender first: the panel keeps the voice valid for the current gender as soon as it changes.
  voice.value.gender = next.gender;
  Object.assign(voice.value, next, keepName ? { name: voice.value.name } : {});
}
function select(character: VoiceCharacter) {
  apply(character, !isPlaceholderName(voice.value.name, characters.value));
  choose(voice.value, character.id);
  markRecent(character.id);
  if (!props.expanded) void browse(false);
}

const previewed = ref("");
function preview(character?: VoiceCharacter) {
  previewed.value = character?.id ?? "";
  emit(
    "preview",
    character ? { ...voice.value, ...voiceOf(character) } : voice.value,
    character ?? selected.value,
  );
}
defineExpose({ preview: () => preview() });

const draft = reactive({
  name: "",
  personality: "",
  category: "narration" as CharacterCategory,
  avatar: "",
});
function saveCustom() {
  const name = draft.name.trim() || voice.value.name.trim();
  if (!name || !canAddCustom.value) return;
  const character = createCustomCharacter(
    crypto.randomUUID(),
    { ...draft, name },
    voice.value,
  );
  addCustom(character);
  choose(voice.value, character.id);
  filter.value = "mine";
  draft.name = draft.personality = draft.avatar = "";
}
// Editing one of your own characters: keep its identity, store the voice as it sounds now.
function updateCustom(character: VoiceCharacter) {
  replaceCustom({ ...character, preset: presetOf(voice.value) });
}
</script>

<template>
  <div class="character-library">
    <div class="character-current">
      <span class="character-avatar" aria-hidden="true">{{
        selected?.avatar ?? "🎚️"
      }}</span>
      <div class="min-w-0 flex-1">
        <p class="character-name">
          {{ selected ? nameOf(selected) : l("Custom voice", "សំឡេងកំណត់ដោយខ្លួនឯង") }}
          <span v-if="customized" class="character-badge">{{
            l("Customized", "បានកែ")
          }}</span>
        </p>
        <p v-if="selected" class="character-meta">
          {{ text(selected.personality) }}
        </p>
        <p class="character-meta">
          {{ l("Base voice", "សំឡេងមូលដ្ឋាន") }} · {{ voice.voiceId }} ·
          {{ voiceNote(voice.voiceId) }}
        </p>
      </div>
    </div>
    <div class="flex flex-wrap gap-2">
      <button
        v-if="customized"
        type="button"
        class="character-action"
        @click="apply(selected!, true)"
      >
        {{ l("Reset", "ត្រឡប់ទៅដើម") }}
      </button>
      <button
        v-if="customized && selected?.custom"
        type="button"
        class="character-action"
        @click="updateCustom(selected!)"
      >
        {{ l("Update my character", "រក្សាទុកការកែ") }}
      </button>
      <button
        type="button"
        class="character-action"
        :aria-expanded="browsing"
        @click="browse(!browsing)"
      >
        {{
          browsing
            ? l("Hide characters", "លាក់បញ្ជីតួអង្គ")
            : l("Choose a character", "ជ្រើសតួអង្គ")
        }}
        · {{ characters.length }}
      </button>
    </div>

    <component
      :is="expanded ? 'div' : 'dialog'"
      v-if="browsing"
      ref="popup"
      class="character-browser"
      @close="browsing = false"
      @click.self="!expanded && browse(false)"
    >
      <div v-if="!expanded" class="character-browser-head">
        <strong>{{ l("ChlatWork Original Characters", "តួអង្គដើម ChlatWork") }}</strong>
        <button
          type="button"
          class="character-action"
          :aria-label="l('Close', 'បិទ')"
          @click="browse(false)"
        >
          ×
        </button>
      </div>
      <div class="character-fields">
        <label>
          <span>{{ l("Search", "ស្វែងរក") }}</span>
          <input
            v-model="query"
            type="search"
            maxlength="40"
            :placeholder="l('Name, mood or use', 'ឈ្មោះ អារម្មណ៍ ឬប្រភេទ')"
          />
        </label>
        <label>
          <span>{{ l("Show", "បង្ហាញ") }}</span>
          <ModernSelect v-model="filter" class="w-full">
            <option value="all">{{ l("All characters", "តួអង្គទាំងអស់") }}</option>
            <option value="favorites">★ {{ l("Favorites", "ចូលចិត្ត") }}</option>
            <option value="recent">{{ l("Recently used", "ទើបប្រើថ្មីៗ") }}</option>
            <option value="mine">{{ l("My characters", "តួអង្គរបស់ខ្ញុំ") }}</option>
            <option v-for="(label, id) in characterCategories" :key="id" :value="id">
              {{ text(label) }}
            </option>
          </ModernSelect>
        </label>
        <label>
          <span>{{ l("Gender", "ភេទ") }}</span>
          <ModernSelect v-model="traits.gender" class="w-full">
            <option value="">{{ l("Any", "ណាមួយក៏បាន") }}</option>
            <option value="male">{{ l("Male", "ប្រុស") }}</option>
            <option value="female">{{ l("Female", "ស្រី") }}</option>
          </ModernSelect>
        </label>
        <label>
          <span>{{ l("Age", "អាយុ") }}</span>
          <ModernSelect v-model="traits.ageGroup" class="w-full">
            <option value="">{{ l("Any", "ណាមួយក៏បាន") }}</option>
            <option v-for="v in capabilities.ages" :key="v" :value="v">{{ preset(v) }}</option>
          </ModernSelect>
        </label>
      </div>

      <ul class="character-grid" @keydown="walk">
        <li
          v-for="character in visible"
          :key="character.id"
          class="character-card"
          :class="{ 'is-selected': character.id === selected?.id }"
        >
          <button
            type="button"
            class="character-pick"
            :aria-pressed="character.id === selected?.id"
            @click="select(character)"
          >
            <span
              class="character-avatar"
              :class="{ 'is-letter': character.custom }"
              aria-hidden="true"
              >{{ character.avatar }}</span
            >
            <span class="min-w-0">
              <span class="character-name">{{ nameOf(character) }}</span>
              <span class="character-meta">{{
                text(character.personality) ||
                text(characterCategories[character.category])
              }}</span>
              <span class="character-meta">
                {{ text(characterCategories[character.category]) }} ·
                {{ character.preset.voiceId }}
              </span>
            </span>
          </button>
          <span class="character-tools">
            <button
              type="button"
              :aria-pressed="library.favorites.includes(character.id)"
              :aria-label="l('Favorite', 'ចូលចិត្ត') + ' · ' + nameOf(character)"
              @click="toggleFavorite(character.id)"
            >
              {{ library.favorites.includes(character.id) ? "★" : "☆" }}
            </button>
            <button
              type="button"
              :disabled="previewDisabled || previewing"
              :aria-busy="previewing && previewed === character.id"
              :aria-label="l('Preview', 'សាកស្ដាប់') + ' · ' + nameOf(character)"
              @click="preview(character)"
            >
              {{ previewing && previewed === character.id ? "…" : "▷" }}
            </button>
            <button
              v-if="character.custom"
              type="button"
              :aria-label="l('Delete', 'លុប') + ' · ' + nameOf(character)"
              @click="removeCustom(character.id)"
            >
              ×
            </button>
          </span>
        </li>
      </ul>
      <p v-if="!visible.length" class="character-meta">
        {{ l("No characters match.", "រកមិនឃើញតួអង្គទេ។") }}
      </p>

      <details class="character-create">
        <summary>
          {{ l("Save this voice as my character", "រក្សាទុកសំឡេងនេះជាតួអង្គរបស់ខ្ញុំ") }}
        </summary>
        <div class="mt-3 space-y-3">
          <div class="character-fields">
            <label>
              <span>{{ l("Character name", "ឈ្មោះតួអង្គ") }}</span>
              <input
                v-model="draft.name"
                :maxlength="voiceLimits.name"
                :placeholder="voice.name"
              />
            </label>
            <label>
              <span>{{ l("Avatar (emoji)", "រូបតំណាង (emoji)") }}</span>
              <input v-model="draft.avatar" :maxlength="libraryLimits.avatar" placeholder="🧑‍🚀" />
            </label>
            <label>
              <span>{{ l("Category", "ប្រភេទ") }}</span>
              <ModernSelect v-model="draft.category" class="w-full">
                <option v-for="(label, id) in characterCategories" :key="id" :value="id">
                  {{ text(label) }}
                </option>
              </ModernSelect>
            </label>
          </div>
          <label>
            <span>{{ l("Personality", "បុគ្គលិកលក្ខណៈ") }}</span>
            <input
              v-model="draft.personality"
              :maxlength="libraryLimits.personality"
              :placeholder="l('Kind shop owner', 'ម្ចាស់ហាងចិត្តល្អ')"
            />
          </label>
          <button
            type="button"
            class="character-action"
            :disabled="!canAddCustom || !(draft.name.trim() || voice.name.trim())"
            @click="saveCustom"
          >
            {{ l("Save character", "រក្សាទុកតួអង្គ") }}
          </button>
          <p class="character-meta">
            {{
              canAddCustom
                ? l(
                    "Saves the current settings on this device. Original characters never change.",
                    "រក្សាទុកការកំណត់បច្ចុប្បន្នលើឧបករណ៍នេះ។ តួអង្គដើមមិនផ្លាស់ប្ដូរទេ។",
                  )
                : l(
                    "You have reached the limit. Delete one of your characters first.",
                    "ដល់ចំនួនកំណត់ហើយ។ សូមលុបតួអង្គរបស់អ្នកមួយសិន។",
                  )
            }}
          </p>
        </div>
      </details>
      <p class="character-meta">
        {{
          l(
            `Characters are acting presets, not separate voices. Gemini provides ${baseVoices} base voices, so characters with the same base voice share its timbre. Personality, age and accent are directions and can vary between takes.`,
            `តួអង្គជាការកំណត់របៀបសម្ដែង មិនមែនជាសំឡេងដាច់ដោយឡែកទេ។ Gemini មានសំឡេងមូលដ្ឋាន ${baseVoices} ដូច្នេះតួអង្គដែលប្រើសំឡេងមូលដ្ឋានតែមួយ មានសំនៀងដូចគ្នា។ បុគ្គលិកលក្ខណៈ អាយុ និងសំនៀង ជាការណែនាំ ហើយអាចប្រែប្រួលរាល់ពេលបង្កើត។`,
          )
        }}
      </p>
    </component>
  </div>
</template>

<style scoped>
.character-library {
  display: grid;
  gap: 0.75rem;
  min-width: 0;
}
/* The library also stands alone as the Voice Library tab, so it styles its own fields. */
.character-fields {
  display: grid;
  gap: 0.75rem;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 8.5rem), 1fr));
}
label {
  display: block;
  min-width: 0;
}
label > span:first-child {
  display: block;
  margin-bottom: 0.3rem;
  color: var(--app-color-muted-text);
  font-size: 0.8125rem;
  font-weight: 500;
}
label > input {
  display: block;
  width: 100%;
  min-height: 44px;
  padding: 0.55rem 0.75rem;
  border: 1px solid var(--app-color-border);
  border-radius: 0.75rem;
  background: var(--app-color-control-bg);
  color: inherit;
}
summary {
  min-height: 2rem;
  cursor: pointer;
  font-weight: 600;
}
.character-badge {
  margin-left: 0.35rem;
  padding: 0.05rem 0.45rem;
  border-radius: 999px;
  background: var(--app-color-accent-soft);
  color: var(--app-color-accent);
  font-size: 0.75rem;
}
.character-current,
.character-pick {
  display: flex;
  align-items: center;
  gap: 0.6rem;
  min-width: 0;
}
.character-avatar {
  display: grid;
  flex: none;
  place-items: center;
  width: 2.5rem;
  height: 2.5rem;
  border-radius: 999px;
  background: var(--app-color-accent-soft);
  font-size: 1.25rem;
  line-height: 1;
}
.character-avatar.is-letter {
  color: var(--app-color-accent);
  font-size: 1rem;
  font-weight: 600;
}
.character-name {
  display: block;
  font-weight: 600;
  overflow-wrap: anywhere;
}
.character-meta {
  display: block;
  color: var(--app-color-muted-text);
  font-size: 0.75rem;
  line-height: 1.6;
  overflow-wrap: anywhere;
}
.character-action {
  min-height: 44px;
  padding: 0 0.85rem;
  border: 1px solid var(--app-color-border);
  border-radius: 0.75rem;
  font-weight: 600;
}
.character-browser {
  display: grid;
  gap: 0.75rem;
  min-width: 0;
}
dialog.character-browser {
  width: min(64rem, calc(100vw - 2rem));
  max-height: min(44rem, calc(100dvh - 2rem));
  margin: auto;
  padding: 1rem;
  /* A column whose list is the one scrolling part, so search and filters stay in reach. */
  display: flex;
  flex-direction: column;
  overflow-y: auto;
  border: 1px solid var(--app-color-border);
  border-radius: 1rem;
  background: var(--app-color-card-bg);
  color: var(--app-color-text);
}
dialog.character-browser::backdrop {
  background: rgb(0 0 0 / 0.55);
}
dialog.character-browser > * {
  flex: none;
}
dialog.character-browser .character-grid {
  flex: 1 1 auto;
  min-height: 8rem;
  max-height: none;
}
.character-browser-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
}
/* Enough rows to browse without pushing the script off a phone screen. */
.character-grid {
  display: grid;
  gap: 0.5rem;
  grid-template-columns: repeat(auto-fill, minmax(min(100%, 17rem), 1fr));
  max-height: 24rem;
  overflow-y: auto;
  overscroll-behavior: contain;
}
.character-card {
  display: flex;
  align-items: center;
  min-width: 0;
  border: 1px solid var(--app-color-border);
  border-radius: 0.75rem;
  background: var(--app-color-control-bg);
}
.character-card.is-selected {
  border-color: var(--app-color-accent);
  box-shadow: inset 0 0 0 1px var(--app-color-accent);
}
.character-pick {
  flex: 1;
  padding: 0.5rem 0.6rem;
  border-radius: inherit;
  text-align: left;
}
.character-tools {
  display: flex;
  flex: none;
  padding-right: 0.25rem;
}
.character-tools button {
  width: 2.25rem;
  min-height: 44px;
  border-radius: 0.5rem;
}
.character-tools [aria-pressed="true"] {
  color: var(--app-color-accent);
}
.character-action:hover:not(:disabled),
.character-pick:hover:not(:disabled),
.character-tools button:hover:not(:disabled) {
  background: var(--app-color-hover);
}
.character-library button:disabled {
  opacity: 0.5;
}
</style>
