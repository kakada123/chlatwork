<script setup lang="ts">
import { Trash2 } from "lucide-vue-next";
import ModernFilePicker from "~/components/ModernFilePicker.vue";
import { useLanguage } from "~/composables/useLanguage";
import { useVoiceSettings } from "~/composables/useVoiceSettings";
import { allLines, lineState, projectLimits, uid, parseProject, type ProductionKind, type Project } from "~/lib/voice-production/project";
import { deleteProject, listProjects, saveProject } from "~/lib/voice-production/store";
import { blankProject, fromTemplate, productionTemplates } from "~/lib/voice-production/templates";

const props = defineProps<{ owner: string; kind: ProductionKind }>();
const emit = defineEmits<{ open: [project: Project] }>();
const { l } = useVoiceSettings();
const { isKhmer } = useLanguage();
const projects = shallowRef<Project[]>([]);
const loading = ref(true);
const error = ref("");
const removing = ref("");
const templates = computed(() => productionTemplates.filter((template) => template.kind === props.kind));
const mine = computed(() => projects.value.filter((project) => project.kind === props.kind));

async function refresh() {
  try {
    projects.value = await listProjects(props.owner);
  } catch {
    error.value = l(
      "This browser is blocking storage, so projects cannot be saved here. Private windows often do this.",
      "កម្មវិធីរុករកនេះបិទការរក្សាទុកទិន្នន័យ ដូច្នេះមិនអាចរក្សាទុកគម្រោងបានទេ។ ផ្ទាំងឯកជនច្រើនតែបែបនេះ។",
    );
  } finally {
    loading.value = false;
  }
}
onMounted(refresh);

async function start(project: Project) {
  error.value = "";
  try {
    project.revision = await saveProject(project);
    emit("open", project);
  } catch {
    error.value = l("The project could not be saved in this browser.", "មិនអាចរក្សាទុកគម្រោងក្នុងកម្មវិធីរុករកនេះបានទេ។");
  }
}
async function importFile(file: File) {
  error.value = "";
  try {
    if (file.size > projectLimits.file) throw new Error();
    const project = parseProject(JSON.parse(await file.text()), props.owner, file.name.replace(/\.json$/i, ""));
    // An imported file is always a new project, so it can never replace the one it was exported from.
    Object.assign(project, { id: uid(), revision: 0, job: undefined });
    await start(project);
  } catch {
    error.value = l("This file is not a ChlatWork voice project.", "ឯកសារនេះមិនមែនជាគម្រោងសំឡេង ChlatWork ទេ។");
  }
}
async function remove(project: Project) {
  // The second press on the same project confirms.
  if (removing.value !== project.id) {
    removing.value = project.id;
    return;
  }
  removing.value = "";
  await deleteProject(project.id).catch(() => {
    error.value = l("The project could not be deleted.", "មិនអាចលុបគម្រោងបានទេ។");
  });
  await refresh();
}
function summary(project: Project) {
  const lines = allLines(project);
  const ready = lines.filter((line) => lineState(project, line) === "ready").length;
  return l(
    `${project.cast.length} characters · ${ready}/${lines.length} lines ready`,
    `តួអង្គ ${project.cast.length} · រួចរាល់ ${ready}/${lines.length} ឃ្លា`,
  );
}
const date = (at: number) =>
  new Date(at).toLocaleString(isKhmer.value ? "km-KH" : "en-GB", { dateStyle: "medium", timeStyle: "short" });
defineExpose({ importFile });
</script>

<template>
  <div class="vp-home">
    <p v-if="error" role="alert" class="vp-error">{{ error }}</p>
    <section>
      <h2>{{ l("Start a project", "ចាប់ផ្ដើមគម្រោង") }}</h2>
      <div class="vp-cards">
        <button type="button" class="vp-card" data-template="blank" @click="start(blankProject(owner, kind, isKhmer))">
          <span class="vp-card-icon" aria-hidden="true">＋</span>
          <span class="min-w-0">
            <b>{{ l("Blank project", "គម្រោងទទេ") }}</b>
            <small>{{ l("Paste your own script", "បិទភ្ជាប់អត្ថបទរបស់អ្នក") }}</small>
          </span>
        </button>
        <button
          v-for="template in templates"
          :key="template.id"
          type="button"
          class="vp-card"
          :data-template="template.id"
          @click="start(fromTemplate(template, owner, isKhmer))"
        >
          <span class="vp-card-icon" aria-hidden="true">{{ template.icon }}</span>
          <span class="min-w-0">
            <b>{{ l(...template.name) }}</b>
            <small>{{ l(...template.about) }}</small>
          </span>
        </button>
      </div>
      <p class="vp-muted">
        {{ l("Templates only add text and voices. Audio is generated when you ask for it.", "គំរូបន្ថែមតែអត្ថបទ និងតួអង្គ។ សំឡេងបង្កើតតែពេលអ្នកចុចបង្កើត។") }}
      </p>
    </section>
    <section v-if="mine.length || loading">
      <h2>{{ l("Your projects", "គម្រោងរបស់អ្នក") }}</h2>
      <p v-if="loading" class="vp-muted">{{ l("Loading…", "កំពុងផ្ទុក…") }}</p>
      <ul class="vp-projects">
        <li v-for="project in mine" :key="project.id">
          <button type="button" class="vp-project" @click="emit('open', project)">
            <b class="truncate">{{ project.title }}</b>
            <small>{{ summary(project) }} · {{ date(project.updatedAt) }}</small>
          </button>
          <button
            type="button"
            class="vp-btn"
            :class="{ 'is-danger': removing === project.id }"
            :aria-label="l('Delete', 'លុប') + ' · ' + project.title"
            @click="remove(project)"
            @blur="removing = ''"
          >
            <Trash2 :size="16" aria-hidden="true" />
            <span v-if="removing === project.id">{{ l("Delete with its audio?", "លុបរួមទាំងសំឡេង?") }}</span>
          </button>
        </li>
      </ul>
    </section>
    <section>
      <ModernFilePicker
        accept=".json"
        :title="l('Open a project file', 'បើកឯកសារគម្រោង')"
        :hint="l('A project or an earlier studio JSON', 'គម្រោង ឬឯកសារ JSON ពីស្ទូឌីយោមុន')"
        @select="importFile"
      />
      <p class="vp-muted">
        {{ l("Projects and audio are saved in this browser, not in your account. Export a copy to move or back up your work.", "គម្រោង និងសំឡេងរក្សាទុកក្នុងកម្មវិធីរុករកនេះ មិនមែនក្នុងគណនីទេ។ ទាញយកច្បាប់ចម្លង ដើម្បីផ្ទេរ ឬបម្រុងទុក។") }}
      </p>
    </section>
  </div>
</template>
