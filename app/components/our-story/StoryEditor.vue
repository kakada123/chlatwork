<script setup lang="ts">
import { Check, PencilLine, Plus, RotateCcw, Save, X } from "lucide-vue-next";
import {
  STORY_CHAPTERS,
  STORY_PARTS,
  type StoryContent,
} from "~/lib/our-story";

/**
 * Local-only wording editor. Every keystroke previews on the live story, and Save
 * writes the words back to server/our-story/content.ts through PUT /api/our-story.
 */
const props = defineProps<{ content: StoryContent; chapter: number }>();
const emit = defineEmits<{ preview: [content: StoryContent] }>();
const section = defineModel<string | undefined>("section");

const panel = useTemplateRef<HTMLElement>("panel");
const draft = ref<StoryContent>();
const saved = shallowRef<StoryContent>();
const status = ref<"idle" | "saving" | "saved" | "error">("idle");
const message = ref("");
const MAX_PARAGRAPHS = 20;
let previewTimer: ReturnType<typeof setTimeout> | undefined;

const clone = (value: StoryContent) =>
  JSON.parse(JSON.stringify(value)) as StoryContent;
const dirty = computed(
  () =>
    !!draft.value &&
    !!saved.value &&
    JSON.stringify(draft.value) !== JSON.stringify(saved.value),
);
const albums = computed(() =>
  (draft.value?.albums ?? []).map((album, index) => ({
    album,
    index,
    memories: (draft.value?.memories ?? []).filter(
      (memory) => memory.album === album.id,
    ),
  })),
);

function toggle() {
  section.value = section.value ? undefined : `chapter-${props.chapter}`;
}

// Opening jumps to the chapter on screen, or to the exact memory card that asked.
watch(section, async (target) => {
  if (!target) return;
  if (!draft.value) {
    saved.value = clone(props.content);
    draft.value = clone(props.content);
  }
  await nextTick();
  const group = panel.value?.querySelector<HTMLElement>(
    `[data-edit="${target}"]`,
  );
  group?.scrollIntoView({ block: "start", behavior: "smooth" });
  group
    ?.querySelector<HTMLElement>("input, textarea")
    ?.focus({ preventScroll: true });
});

watch(
  draft,
  (value) => {
    if (!value) return;
    // Saving also refreshes the draft, so keep the confirmation until a real edit follows.
    if (status.value === "saved" && dirty.value) status.value = "idle";
    clearTimeout(previewTimer);
    previewTimer = setTimeout(() => emit("preview", clone(value)), 250);
  },
  { deep: true },
);

function addParagraph(list: string[], index: number) {
  if (list.length < MAX_PARAGRAPHS) list.splice(index + 1, 0, "");
}

function removeParagraph(list: unknown[], index: number) {
  if (list.length > 1) list.splice(index, 1);
}

async function save() {
  if (!draft.value || status.value === "saving") return;
  status.value = "saving";
  try {
    const result = await $fetch<StoryContent>("/api/our-story", {
      method: "PUT",
      body: draft.value,
    });
    saved.value = clone(result);
    draft.value = clone(result);
    status.value = "saved";
    message.value = "Saved to server/our-story/content.ts";
  } catch (error) {
    status.value = "error";
    message.value =
      (error as { statusMessage?: string }).statusMessage ??
      "Could not save. Is the dev server running?";
  }
}

function discard() {
  if (!saved.value) return;
  draft.value = clone(saved.value);
  status.value = "idle";
}

function onKeydown(event: KeyboardEvent) {
  if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "s") {
    event.preventDefault();
    void save();
  } else if (event.key === "Escape") section.value = undefined;
}

onBeforeUnmount(() => clearTimeout(previewTimer));
</script>

<template>
  <button
    class="story-editor-toggle"
    type="button"
    data-no-tap
    :aria-expanded="!!section"
    aria-controls="story-editor"
    @click="toggle"
  >
    <PencilLine :size="16" aria-hidden="true" />
    <span>{{ section ? "Close editor" : "Edit text" }}</span>
    <i v-if="dirty" aria-label="unsaved changes"></i>
  </button>

  <aside
    v-if="draft"
    v-show="section"
    id="story-editor"
    ref="panel"
    class="story-editor"
    lang="km"
    aria-label="Story text editor"
    data-no-tap
    @keydown="onKeydown"
  >
    <header>
      <div>
        <strong>Edit the story's words</strong>
        <p>Changes preview live. Save writes them to the source file.</p>
      </div>
      <button type="button" aria-label="Close editor" @click="section = undefined">
        <X :size="18" />
      </button>
    </header>

    <div class="story-editor-body">
      <fieldset data-edit="chapter-0">
        <legend>1 · {{ STORY_CHAPTERS[0].title }}</legend>
        <label>
          <span>Title line</span>
          <input v-model="draft.invitation.subtitle" />
        </label>
        <label>
          <span>Envelope label</span>
          <input v-model="draft.invitation.recipient" />
        </label>
        <div class="story-editor-list">
          <span>Message after opening</span>
          <div v-for="(_, index) in draft.invitation.message" :key="index">
            <textarea v-model="draft.invitation.message[index]" rows="3"></textarea>
            <button type="button" aria-label="Remove paragraph" :disabled="draft.invitation.message.length < 2" @click="removeParagraph(draft.invitation.message, index)"><X :size="14" /></button>
          </div>
          <button type="button" class="story-editor-add" @click="addParagraph(draft.invitation.message, draft.invitation.message.length - 1)"><Plus :size="14" /> Paragraph</button>
        </div>
      </fieldset>

      <fieldset data-edit="chapter-1">
        <legend>2 · {{ STORY_CHAPTERS[1].title }}</legend>
        <div class="story-editor-list">
          <span>Where it began</span>
          <div v-for="(_, index) in draft.beginning" :key="index">
            <textarea v-model="draft.beginning[index]" rows="3"></textarea>
            <button type="button" aria-label="Remove paragraph" :disabled="draft.beginning.length < 2" @click="removeParagraph(draft.beginning, index)"><X :size="14" /></button>
          </div>
          <button type="button" class="story-editor-add" @click="addParagraph(draft.beginning, draft.beginning.length - 1)"><Plus :size="14" /> Paragraph</button>
        </div>
      </fieldset>

      <fieldset data-edit="counter">
        <legend>2 · {{ STORY_CHAPTERS[1].title }} · under the counter</legend>
        <div class="story-editor-list">
          <div v-for="(_, index) in draft.time" :key="index">
            <textarea v-model="draft.time[index]" rows="3"></textarea>
            <button type="button" aria-label="Remove paragraph" :disabled="draft.time.length < 2" @click="removeParagraph(draft.time, index)"><X :size="14" /></button>
          </div>
          <button type="button" class="story-editor-add" @click="addParagraph(draft.time, draft.time.length - 1)"><Plus :size="14" /> Paragraph</button>
        </div>
      </fieldset>

      <fieldset data-edit="chapter-2">
        <legend>3 · {{ STORY_CHAPTERS[2].title }}</legend>
        <div class="story-editor-list">
          <span>Introduction</span>
          <div v-for="(_, index) in draft.memoryIntro" :key="index">
            <textarea v-model="draft.memoryIntro[index]" rows="2"></textarea>
            <button type="button" aria-label="Remove paragraph" :disabled="draft.memoryIntro.length < 2" @click="removeParagraph(draft.memoryIntro, index)"><X :size="14" /></button>
          </div>
          <button type="button" class="story-editor-add" @click="addParagraph(draft.memoryIntro, draft.memoryIntro.length - 1)"><Plus :size="14" /> Paragraph</button>
        </div>
        <section v-for="group in albums" :key="group.album.id" class="story-editor-album">
          <label>
            <span>Album tab</span>
            <input v-model="draft.albums[group.index]!.title" />
          </label>
          <label
            v-if="group.album.message !== undefined"
            :data-edit="`album-${group.album.id}`"
            :data-current="section === `album-${group.album.id}`"
            class="story-editor-memory story-editor-collage"
          >
            <span>One line under the collage ({{ group.memories.length }} photos)</span>
            <textarea v-model="draft.albums[group.index]!.message" rows="3"></textarea>
          </label>
          <article
            v-for="memory in group.album.message === undefined ? group.memories : []"
            :key="memory.id"
            class="story-editor-memory"
            :data-edit="`memory-${memory.id}`"
            :data-current="section === `memory-${memory.id}`"
          >
            <img v-if="memory.src" :src="memory.src" alt="" loading="lazy" />
            <div>
              <input v-model="memory.title" :aria-label="`Title · ${memory.id}`" />
              <textarea v-model="memory.caption" rows="2" :aria-label="`Caption · ${memory.id}`"></textarea>
              <small>{{ memory.video ? "Video" : "Photo" }} · {{ memory.id }}</small>
            </div>
          </article>
        </section>
      </fieldset>

      <fieldset data-edit="chapter-3">
        <legend>4 · {{ STORY_PARTS[0].title }}</legend>
        <label v-for="(_, index) in draft.reasons" :key="index">
          <span>Heart {{ index + 1 }}</span>
          <textarea v-model="draft.reasons[index]" rows="2"></textarea>
        </label>
      </fieldset>

      <fieldset data-edit="part-1">
        <legend>4 · {{ STORY_PARTS[1].title }}</legend>
        <div class="story-editor-list">
          <div v-for="(_, index) in draft.growth" :key="index">
            <textarea v-model="draft.growth[index]" rows="3"></textarea>
            <button type="button" aria-label="Remove paragraph" :disabled="draft.growth.length < 2" @click="removeParagraph(draft.growth, index)"><X :size="14" /></button>
          </div>
          <button type="button" class="story-editor-add" @click="addParagraph(draft.growth, draft.growth.length - 1)"><Plus :size="14" /> Paragraph</button>
        </div>
      </fieldset>

      <fieldset data-edit="part-2">
        <legend>4 · {{ STORY_PARTS[2].title }}</legend>
        <div v-for="(promise, index) in draft.future" :key="index" class="story-editor-pair">
          <input v-model="promise.title" :aria-label="`Promise ${index + 1} title`" />
          <textarea v-model="promise.promise" rows="2" :aria-label="`Promise ${index + 1}`"></textarea>
        </div>
      </fieldset>

      <fieldset data-edit="part-3">
        <legend>4 · {{ STORY_PARTS[3].title }}</legend>
        <div class="story-editor-list">
          <div v-for="(line, index) in draft.letter" :key="index">
            <textarea v-model="line.text" rows="2"></textarea>
            <button type="button" aria-label="Remove line" :disabled="draft.letter.length < 2" @click="removeParagraph(draft.letter, index)"><X :size="14" /></button>
          </div>
          <button type="button" class="story-editor-add" :disabled="draft.letter.length >= MAX_PARAGRAPHS" @click="draft.letter.push({ text: '' })"><Plus :size="14" /> Line</button>
        </div>
      </fieldset>

      <fieldset data-edit="part-4">
        <legend>4 · {{ STORY_PARTS[4].title }}</legend>
        <div class="story-editor-list">
          <span>Closing message</span>
          <div v-for="(_, index) in draft.ending.message" :key="index">
            <textarea v-model="draft.ending.message[index]" rows="2"></textarea>
            <button type="button" aria-label="Remove paragraph" :disabled="draft.ending.message.length < 2" @click="removeParagraph(draft.ending.message, index)"><X :size="14" /></button>
          </div>
          <button type="button" class="story-editor-add" @click="addParagraph(draft.ending.message, draft.ending.message.length - 1)"><Plus :size="14" /> Paragraph</button>
        </div>
        <label>
          <span>Hidden under the scratch card</span>
          <input v-model="draft.ending.hidden" />
        </label>
        <label>
          <span>Secret letter</span>
          <textarea v-model="draft.extraLetter" rows="6"></textarea>
        </label>
      </fieldset>
    </div>

    <footer>
      <p :data-status="status" role="status">
        <template v-if="status === 'saving'">Saving…</template>
        <template v-else-if="status === 'saved'"><Check :size="14" /> {{ message }}</template>
        <template v-else-if="status === 'error'">{{ message }}</template>
        <template v-else-if="dirty">Unsaved changes · ⌘S to save</template>
        <template v-else>Everything is saved</template>
      </p>
      <button type="button" :disabled="!dirty" @click="discard">
        <RotateCcw :size="14" /> Discard
      </button>
      <button type="button" class="story-editor-save" :disabled="!dirty || status === 'saving'" @click="save">
        <Save :size="14" /> Save
      </button>
    </footer>
  </aside>
</template>

<style scoped>
.story-editor-toggle {
  position: fixed;
  z-index: 20;
  left: max(16px, env(safe-area-inset-left));
  bottom: max(72px, calc(env(safe-area-inset-bottom) + 56px));
  display: flex;
  align-items: center;
  gap: 7px;
  min-height: 40px;
  padding: 8px 14px;
  border: 1px solid #ffd6e57a;
  border-radius: 999px;
  color: var(--cream);
  background: #2a1b37e8;
  box-shadow: 0 8px 22px #10091880;
  font: 13px var(--story-font);
}
.story-editor-toggle:hover { background: #60364f; }
.story-editor-toggle i { width: 8px; height: 8px; border-radius: 50%; background: #f6c177; }

.story-editor {
  position: fixed;
  z-index: 21;
  inset: 0 0 0 auto;
  display: flex;
  flex-direction: column;
  width: min(460px, 100vw);
  border-left: 1px solid #ffd6e530;
  color: var(--cream);
  background: #1a1124f5;
  box-shadow: -20px 0 50px #0a0610a8;
  font: 14px/1.6 var(--story-font);
  backdrop-filter: blur(10px);
}
.story-editor header,
.story-editor footer { display: flex; align-items: center; gap: 10px; padding: 14px 18px; }
.story-editor header { justify-content: space-between; border-bottom: 1px solid #ffd6e51f; }
.story-editor header p { margin: 2px 0 0; color: var(--muted); font-size: 12px; }
.story-editor header button { display: grid; place-items: center; width: 36px; height: 36px; border-radius: 50%; color: var(--blush); }
.story-editor header button:hover { background: #ffffff14; }

.story-editor-body { flex: 1; overflow-y: auto; padding: 4px 18px 24px; overscroll-behavior: contain; }
.story-editor fieldset { display: grid; gap: 12px; margin: 0; padding: 18px 0; border: 0; border-bottom: 1px solid #ffd6e51a; scroll-margin-top: 8px; }
.story-editor legend { float: left; width: 100%; margin-bottom: 4px; color: var(--rose); font-weight: 600; }
.story-editor label,
.story-editor-list { display: grid; gap: 6px; }
.story-editor :is(label, .story-editor-list) > span { color: var(--muted); font-size: 12px; }
.story-editor-list > div { display: flex; gap: 6px; align-items: flex-start; }
.story-editor-list > div > button { flex: none; display: grid; place-items: center; width: 30px; height: 30px; margin-top: 4px; border-radius: 50%; color: var(--muted); }
.story-editor-list > div > button:hover:not(:disabled) { color: var(--blush); background: #ffffff14; }
.story-editor-list > div > button:disabled { opacity: .3; }

.story-editor :is(input, textarea) {
  width: 100%;
  padding: 8px 10px;
  border: 1px solid #ffd6e52e;
  border-radius: 8px;
  color: var(--cream);
  background: #0f0a16b3;
  font: inherit;
  resize: vertical;
  field-sizing: content;
}
.story-editor textarea { min-height: 3.4em; }
.story-editor :is(input, textarea):focus { border-color: var(--rose); outline: none; box-shadow: 0 0 0 3px #e887ab33; }

.story-editor-add { justify-self: start; display: flex; align-items: center; gap: 4px; padding: 4px 10px; border: 1px dashed #ffd6e54d; border-radius: 999px; color: var(--muted); font-size: 12px; }
.story-editor-add:hover:not(:disabled) { color: var(--blush); border-color: var(--blush); }

.story-editor-album { display: grid; gap: 10px; padding-top: 10px; }
.story-editor-memory { display: flex; gap: 10px; padding: 8px; border: 1px solid transparent; border-radius: 10px; scroll-margin-top: 8px; transition: border-color .3s, background .3s; }
.story-editor-memory[data-current="true"] { border-color: var(--rose); background: #e887ab14; }
.story-editor-memory img { flex: none; width: 64px; height: 80px; border-radius: 6px; object-fit: cover; }
.story-editor-memory > div,
.story-editor-pair { display: grid; flex: 1; gap: 6px; min-width: 0; }
.story-editor-collage { display: grid; }
.story-editor-memory small { color: #c9bacd99; font-size: 11px; }

.story-editor footer { border-top: 1px solid #ffd6e51f; }
.story-editor footer p { display: flex; flex: 1; align-items: center; gap: 4px; margin: 0; color: var(--muted); font-size: 12px; }
.story-editor footer p[data-status="saved"] { color: #9fe0b6; }
.story-editor footer p[data-status="error"] { color: #ff9aa9; }
.story-editor footer button { display: flex; align-items: center; gap: 5px; min-height: 36px; padding: 6px 12px; border: 1px solid #ffd6e53d; border-radius: 999px; color: var(--cream); }
.story-editor footer button:disabled { opacity: .4; }
.story-editor footer .story-editor-save { border-color: var(--rose); color: #2a1b37; background: var(--rose); }
</style>
