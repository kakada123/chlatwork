<script setup lang="ts">
import { computed, ref } from "vue";
import Button from "primevue/button";
import { FilePenLine } from "lucide-vue-next";
import {
  categories,
  categoryLabels,
  sourceKinds,
  type Command,
  type Reply,
  type Source,
  type SourceKind,
  type State,
} from "./contracts.ts";
import { integrationStatus, sourceOptions } from "./labels.ts";

const props = defineProps<{
  state: State;
  busy: boolean;
  date: (at: number) => string;
  call: (cmd: Command) => Promise<Reply | undefined>;
  notify: (text: string) => void;
}>();
const blank = (kind: SourceKind = "rss") => ({
  url: "",
  publisher: sourceOptions[kind].publisher,
  category: "Viral" as Source["category"],
  terms: true as const,
  rights: false,
  enabled: true,
  kind,
  usage: sourceOptions[kind].usage,
});
const form = ref(blank()),
  field = ref(""),
  editing = ref(false),
  confirmed = ref(false),
  feeds = ref<{ url: string; title: string }[]>([]);
const option = computed(() => sourceOptions[form.value.kind]);
const typed = computed(() => ["rss", "website"].includes(form.value.kind));
function choose(kind: SourceKind) {
  form.value = blank(kind);
  field.value = sourceOptions[kind].field?.value || "";
  feeds.value = [];
  editing.value = false;
  confirmed.value = false;
}
function edit(s: State["sources"][number]) {
  const kind = s.kind || "rss";
  choose(kind);
  form.value = {
    url: s.url,
    publisher: s.publisher,
    category: s.category,
    terms: true,
    rights: s.rights,
    enabled: s.enabled,
    kind,
    usage: s.usage || "summary",
  };
  // The address is fixed while editing, so the saved confirmation still applies.
  confirmed.value = s.terms;
  editing.value = true;
}
async function find() {
  const reply = await props.call({ type: "find", url: form.value.url });
  feeds.value = reply?.feeds || [];
  if (feeds.value.length === 1) use(feeds.value[0]);
}
function use(feed: { url: string; title: string }) {
  form.value.url = feed.url;
  form.value.publisher ||= feed.title.slice(0, 70);
}
async function save() {
  if (!confirmed.value) return props.notify("Confirm source permissions first");
  if (!editing.value && !typed.value) {
    const { field: rule, url } = option.value;
    if (rule && !rule.pattern.test(field.value))
      return props.notify("Check the " + rule.label.toLowerCase());
    form.value.url = url(field.value);
  }
  if (await props.call({ type: "source", data: form.value })) {
    choose("rss");
    props.notify("Source saved");
  }
}
</script>
<template>
  <section class="panel form">
    <h2>Content sources</h2>
    <p>
      Checked every {{ state.automation.discovery.interval }} minutes. Each
      source keeps its own error and retry delay.
    </p>
    <button
      v-for="s in state.sources"
      :key="s.url"
      class="line"
      @click="edit(s)"
    >
      <div>
        <b>{{ s.publisher }}</b> · {{ sourceOptions[s.kind || "rss"].label }} ·
        {{ categoryLabels[s.category] }} · {{ s.enabled ? "Enabled" : "Paused"
        }}{{ s.usage === "signal" ? " · Scoring only" : "" }}
        <p>
          {{ s.url }} ·
          {{
            s.error
              ? s.error + " · retry " + date(s.due)
              : s.due
                ? "checked " + date(s.due)
                : "not checked yet"
          }}
        </p>
      </div>
      <FilePenLine class="ml-auto" />
    </button>
    <h2>{{ editing ? "Edit source" : "Add source" }}</h2>
    <label
      >Source type<select
        :value="form.kind"
        :disabled="editing"
        @change="
          choose(($event.target as HTMLSelectElement).value as SourceKind)
        "
      >
        <option v-for="k in sourceKinds" :key="k" :value="k">
          {{ sourceOptions[k].label }}
        </option>
      </select></label
    >
    <p>
      <b>{{ integrationStatus(option, state) }}.</b> {{ option.note }}
    </p>
    <Button
      v-if="option.credential"
      @click="call({ type: 'import', key: option.credential })"
      >{{
        state.credentials[option.credential] ? "Replace" : "Import"
      }}
      credential from clipboard</Button
    >
    <template v-if="typed && !editing">
      <label
        >{{ form.kind === "rss" ? "Feed or website address" : "Page address"
        }}<input
          v-model.trim="form.url"
          placeholder="https://publisher.example/rss"
      /></label>
      <Button
        v-if="form.kind === 'rss'"
        :disabled="busy || !form.url"
        @click="find"
        >Find feeds</Button
      >
      <button v-for="f in feeds" :key="f.url" class="line" @click="use(f)">
        <div>
          {{ f.title }}{{ f.url === form.url ? " · Selected" : "" }}
          <p>{{ f.url }}</p>
        </div>
      </button>
    </template>
    <label v-else-if="option.field && !editing"
      >{{ option.field.label }}<input v-model.trim="field"
    /></label>
    <p v-else-if="editing" class="break-all">{{ form.url }}</p>
    <label>Publisher<input v-model="form.publisher" /></label>
    <div class="grid grid-cols-2 gap-3">
      <label
        >Category<select v-model="form.category">
          <option v-for="c in categories" :key="c" :value="c">
            {{ categoryLabels[c] }}
          </option>
        </select></label
      >
      <label
        >Permitted use<select v-model="form.usage">
          <option value="summary">Create original posts from items</option>
          <option value="signal">Discovery and scoring only</option>
        </select></label
      >
    </div>
    <label><input v-model="form.enabled" type="checkbox" />Enable source</label>
    <label
      ><input v-model="confirmed" type="checkbox" />I checked the publisher's
      terms for collection, AI processing and summary publication.</label
    >
    <label
      ><input v-model="form.rights" type="checkbox" />I have republication
      rights for all included images. Otherwise use branded cards.</label
    >
    <div class="flex gap-3">
      <Button class="primary" :disabled="busy" @click="save">Save source</Button
      ><Button v-if="editing" @click="choose('rss')">Cancel</Button>
    </div>
  </section>
</template>
