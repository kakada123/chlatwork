<script setup lang="ts">
import { computed, ref } from "vue";
import Button from "primevue/button";
import { FilePenLine } from "lucide-vue-next";
import {
  categories,
  categoryLabels,
  contentFormats,
  type Channel,
  type Command,
  type Reply,
  type State,
} from "./contracts.ts";
import IntervalInput from "./IntervalInput.vue";
import { every, resolvePolicy } from "./policy.ts";

const props = defineProps<{
  state: State;
  call: (cmd: Command) => Promise<Reply | undefined>;
  notify: (text: string) => void;
}>();
defineEmits<{ ai: []; automation: [] }>();
const formats = {
  Compact: "Photo + short caption",
  Photo: "Photo + full post",
  Album: "Album + full post",
  Text: "Text only",
};
type Form = Channel &
  Required<Pick<Channel, "inherit" | "approval" | "mode" | "gap" | "minScore">>;
const blank = (): Form => ({
  chat: "",
  sender: "creator",
  categories: [...categories],
  auto: false,
  enabled: true,
  brand: "",
  format: "Compact",
  interval: 60,
  limit: 8,
  inherit: true,
  approval: true,
  mode: "interval",
  gap: 5,
  minScore: 50,
  template: "",
});
const form = ref(blank());
function edit(c: Channel) {
  // Resolve omitted fields so older channels show what they already do.
  const p = resolvePolicy({ ...c, inherit: false }, props.state.automation);
  form.value = {
    ...JSON.parse(JSON.stringify(c)),
    sender: c.sender || "custom",
    inherit: !!c.inherit,
    approval: p.approval,
    mode: p.mode,
    gap: p.gap,
    minScore: p.minScore,
    template: c.template || "",
  };
}
const ownHours = computed({
  get: () => !!form.value.hours,
  set: (on) =>
    (form.value.hours = on ? { start: "07:00", end: "22:00" } : undefined),
});
const describe = (c: Channel) => {
  const p = resolvePolicy(c, props.state.automation);
  return [
    c.inherit ? "Uses global settings" : "Custom settings",
    p.approval ? "needs approval" : "no approval",
    !p.auto
      ? c.auto && !c.inherit
        ? "auto publishing off globally"
        : "manual publishing"
      : p.mode === "immediate"
        ? "publishes immediately"
        : "publishes " + every(p.interval),
  ].join(" · ");
};
async function save() {
  const data: Channel = JSON.parse(JSON.stringify(form.value));
  if (!data.contentFormat) delete data.contentFormat;
  if (await props.call({ type: "channel", data })) {
    form.value = blank();
    props.notify("Channel saved. Layout changes return posts to review.");
  }
}
</script>
<template>
  <section class="panel form">
    <h2>Telegram publishing</h2>
    <label
      >Send with<select v-model="form.sender">
        <option value="creator">ChlatWork Creator Bot</option>
        <option value="custom">My own bot</option>
      </select></label
    >
    <template v-if="form.sender === 'creator'">
      <p>
        Give the Creator bot and your linked Telegram account permission to post
        in this channel. Test connection checks both without posting.
      </p>
      <Button v-if="!state.ai" @click="$emit('ai')">Connect ChlatWork</Button>
    </template>
    <Button v-else @click="call({ type: 'import', key: 'bot' })"
      >{{ state.bot ? "Replace" : "Import" }} my bot token from
      clipboard</Button
    >
    <button
      v-for="c in state.channels"
      :key="c.chat"
      class="line"
      @click="edit(c)"
    >
      <div>
        <b>{{ c.chat }}</b> ·
        {{ c.sender === "creator" ? "Creator" : "Custom" }} ·
        {{ formats[c.format] }}{{ c.enabled ? "" : " · Disabled" }}
        <p>{{ describe(c) }}</p>
      </div>
      <FilePenLine class="ml-auto" />
    </button>
    <h2>Add or update channel</h2>
    <label
      >Channel username or ID<input
        v-model.trim="form.chat"
        placeholder="@channel"
    /></label>
    <label
      ><input v-model="form.enabled" type="checkbox" />Enable channel</label
    >
    <div class="grid grid-cols-2 gap-3">
      <label
        >Post layout<select v-model="form.format">
          <option v-for="(label, key) in formats" :key="key" :value="key">
            {{ label }}
          </option>
        </select></label
      >
      <label
        >Watermark<input
          v-model="form.brand"
          placeholder="Optional channel name"
      /></label>
    </div>
    <label v-if="form.format !== 'Text'"
      ><input v-model="form.realPhoto" type="checkbox" />Only post with a real
      picture<small class="hint"
        >Posts without one wait in Approval Queue until you choose a photo.
        Google Trends and Hacker News have no photos, so they use a headline
        card.</small
      ></label
    >
    <label v-if="!form.template"
      ><input v-model="form.hideSource" type="checkbox" />Leave out the source
      line<small class="hint"
        >No publisher name or link. Check that each publisher allows this.
        Wikipedia's license requires a credit.</small
      ></label
    >
    <label
      v-if="form.format !== 'Compact' && !form.template && !form.hideSource"
      ><input v-model="form.hideLink" type="checkbox" />Leave out the article
      link<small class="hint"
        >The source name always stays. Wikipedia posts also name their
        license.</small
      ></label
    >
    <p v-if="form.format === 'Compact' && !form.template">
      One photo with a plain caption underneath. News items get no automatic
      headline, links or hashtags. Add any required attribution before
      approving.
    </p>
    <label
      >Post template<textarea
        v-model="form.template"
        rows="4"
        maxlength="600"
        placeholder="Optional. Example: {hook} {body} {source} {hashtags}"
      /><small class="hint"
        >Must contain {body}. Also available: {hook} {headline} {cta} {source}
        {url} {hashtags} {brand}. Keep {source} when attribution is required.
        Fiction is always labelled.</small
      ></label
    >
    <fieldset>
      <legend>Allowed categories</legend>
      <label v-for="c in categories" :key="c"
        ><input v-model="form.categories" type="checkbox" :value="c" />{{
          categoryLabels[c]
        }}</label
      >
    </fieldset>
    <label
      >Automation settings<select v-model="form.inherit">
        <option :value="true">Use global settings</option>
        <option :value="false">Custom for this channel</option>
      </select></label
    >
    <p v-if="form.inherit">
      This channel follows Automation Settings.
      <a href="#" @click.prevent="$emit('automation')">Open them</a>
    </p>
    <template v-else>
      <label
        >Content format<select v-model="form.contentFormat">
          <option :value="undefined">Same as global</option>
          <option v-for="(l, k) in contentFormats" :key="k" :value="k">
            {{ l }}
          </option>
        </select></label
      >
      <p v-if="form.contentFormat">
        A different format uses one extra AI request per item for this channel.
      </p>
      <label
        ><input v-model="form.approval" type="checkbox" />Require manual
        approval</label
      >
      <label
        ><input v-model="form.auto" type="checkbox" />Auto publish to this
        channel</label
      >
      <p v-if="form.auto && !state.automation.publishing.enabled">
        Auto publishing is off globally, so this channel stays manual until you
        turn it on in Automation Settings.
      </p>
      <fieldset :disabled="!form.auto" class="grid grid-cols-3 gap-3">
        <label
          >Publishing mode<select v-model="form.mode">
            <option value="immediate">Immediate</option>
            <option value="interval">Interval</option>
          </select></label
        >
        <IntervalInput
          v-if="form.mode === 'interval'"
          v-model="form.interval"
          label="Publishing interval"
          extended
        />
        <label
          >Minimum viral score<input
            v-model.number="form.minScore"
            type="number"
            min="0"
            max="100"
        /></label>
      </fieldset>
      <div class="grid grid-cols-3 gap-3">
        <label
          >Minutes between posts<input
            v-model.number="form.gap"
            type="number"
            min="0"
            max="1440"
        /></label>
        <label
          >Posts per 24 hours<input
            v-model.number="form.limit"
            type="number"
            min="0"
            max="500"
          /><small class="hint">0 = unlimited</small></label
        >
      </div>
      <label
        ><input v-model="ownHours" type="checkbox" />Own publishing hours</label
      >
      <div v-if="form.hours" class="grid grid-cols-2 gap-3">
        <label>From<input v-model="form.hours.start" type="time" /></label>
        <label>Until<input v-model="form.hours.end" type="time" /></label>
      </div>
    </template>
    <div class="flex gap-3">
      <Button class="primary" @click="save">Save channel</Button
      ><Button
        @click="call({ type: 'test', chat: form.chat, sender: form.sender })"
        >Test connection</Button
      ><Button @click="form = blank()">Clear</Button>
    </div>
  </section>
</template>
