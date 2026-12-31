<script setup lang="ts">
import { ArrowDown, ArrowUp, Plus, Trash2, UserPlus } from "lucide-vue-next";
import { useProduction } from "~/composables/useProduction";
import {
  allLines, allScenes, createChapter, createMember, createScene, lineState, projectLimits,
  type Chapter, type Scene,
} from "~/lib/voice-production/project";

const { l, project, scene, sceneId, memberId, inspecting, busy } = useProduction();
const digits = (value: number) =>
  l(String(value), String(value).replace(/\d/g, (d) => String.fromCharCode(0x17e0 + Number(d))));
function addScene(chapter: Chapter) {
  const next = createScene(l("Scene ", "ឈុតទី ") + digits(chapter.scenes.length + 1));
  chapter.scenes.push(next);
  sceneId.value = next.id;
}
function addChapter() {
  const chapter = createChapter(l("Chapter ", "ជំពូកទី ") + digits(project.value.chapters.length + 1), []);
  project.value.chapters.push(chapter);
  addScene(project.value.chapters.at(-1)!);
}
function moveScene(chapter: Chapter, index: number, delta: number) {
  const [moved] = chapter.scenes.splice(index, 1);
  if (moved) chapter.scenes.splice(index + delta, 0, moved);
}
const confirming = ref("");
function removeScene(chapter: Chapter, target: Scene) {
  if (target.lines.length && confirming.value !== target.id) {
    confirming.value = target.id;
    return;
  }
  confirming.value = "";
  chapter.scenes = chapter.scenes.filter((entry) => entry.id !== target.id);
  if (!chapter.scenes.length) project.value.chapters = project.value.chapters.filter((entry) => entry.id !== chapter.id);
  sceneId.value = allScenes(project.value)[0]!.id;
}
const status = (target: Scene) =>
  target.lines.filter((line) => lineState(project.value, line) === "ready").length + "/" + target.lines.length;

const spoken = computed(() => {
  const counts = new Map<string, number>();
  for (const line of allLines(project.value)) counts.set(line.actorId, (counts.get(line.actorId) ?? 0) + 1);
  return counts;
});
function inspect(id: string) {
  memberId.value = id;
  inspecting.value = "voice";
}
function addMember() {
  const member = createMember({ name: "Actor " + (project.value.cast.length + 1) });
  project.value.cast.push(member);
  inspect(member.id);
}
</script>

<template>
  <nav class="vp-side" :aria-label="l('Project', 'គម្រោង')">
    <section v-for="chapter in project.chapters" :key="chapter.id">
      <div class="vp-row">
        <input
          v-model="chapter.title"
          class="vp-quiet vp-heading"
          :maxlength="projectLimits.title"
          :aria-label="l('Chapter title', 'ចំណងជើងជំពូក')"
        />
        <button type="button" class="vp-icon" :aria-label="l('Add scene', 'បន្ថែមឈុត')" :title="l('Add scene', 'បន្ថែមឈុត')" @click="addScene(chapter)">
          <Plus :size="16" aria-hidden="true" />
        </button>
      </div>
      <ul>
        <li v-for="(entry, i) in chapter.scenes" :key="entry.id" class="vp-scene" :class="{ 'is-active': entry.id === scene.id }">
          <button type="button" class="vp-pick" :aria-current="entry.id === scene.id" @click="sceneId = entry.id">
            <span class="truncate">{{ entry.title }}</span>
            <small class="tabular-nums">{{ status(entry) }}</small>
          </button>
          <div v-if="entry.id === scene.id" class="vp-row vp-tools">
            <button type="button" class="vp-icon" :disabled="!i" :aria-label="l('Move scene up', 'រំកិលឈុតឡើង')" @click="moveScene(chapter, i, -1)"><ArrowUp :size="14" aria-hidden="true" /></button>
            <button type="button" class="vp-icon" :disabled="i === chapter.scenes.length - 1" :aria-label="l('Move scene down', 'រំកិលឈុតចុះ')" @click="moveScene(chapter, i, 1)"><ArrowDown :size="14" aria-hidden="true" /></button>
            <button
              type="button"
              class="vp-icon"
              :class="{ 'is-danger': confirming === entry.id }"
              :disabled="busy || allScenes(project).length < 2"
              :aria-label="l('Delete scene', 'លុបឈុត')"
              @click="removeScene(chapter, entry)"
              @blur="confirming = ''"
            >
              <Trash2 :size="14" aria-hidden="true" /><span v-if="confirming === entry.id">{{ l("Delete?", "លុប?") }}</span>
            </button>
          </div>
        </li>
      </ul>
    </section>
    <button type="button" class="vp-btn" @click="addChapter"><Plus :size="14" aria-hidden="true" />{{ l("Chapter", "ជំពូក") }}</button>

    <section class="vp-cast">
      <div class="vp-row">
        <h3 class="vp-heading">{{ l("Cast", "តួអង្គ") }} · {{ project.cast.length }}</h3>
        <button type="button" class="vp-icon" :aria-label="l('Add character', 'បន្ថែមតួអង្គ')" :title="l('Add character', 'បន្ថែមតួអង្គ')" @click="addMember">
          <UserPlus :size="16" aria-hidden="true" />
        </button>
      </div>
      <ul>
        <li v-for="member in project.cast" :key="member.id">
          <button type="button" class="vp-pick" :class="{ 'is-active': inspecting === 'voice' && memberId === member.id }" @click="inspect(member.id)">
            <span class="vp-avatar" aria-hidden="true">{{ member.avatar }}</span>
            <span class="min-w-0 flex-1 text-left">
              <span class="block truncate">{{ member.name }}</span>
              <small>{{ member.voiceId }}</small>
            </span>
            <small class="tabular-nums">{{ spoken.get(member.id) ?? 0 }}</small>
          </button>
        </li>
      </ul>
    </section>
  </nav>
</template>
