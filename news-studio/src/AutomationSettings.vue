<script setup lang="ts">
import { computed, ref, watch } from "vue";
import Button from "primevue/button";
import {
  categories,
  categoryLabels,
  contentFormats,
  factors,
  languages,
  lengths,
  tones,
  type Automation,
  type State,
} from "./contracts.ts";
import IntervalInput from "./IntervalInput.vue";
import { summarize } from "./policy.ts";
import { zoned } from "./time.ts";

const props = defineProps<{ state: State; busy: boolean }>();
const emit = defineEmits<{
  save: [data: Automation, quota: number];
  toggle: [name: "running" | "startup"];
  go: [page: "channels" | "sources"];
  run: [type: "collect" | "generate"];
}>();
const copy = <T,>(value: T): T => JSON.parse(JSON.stringify(value));
const form = ref(copy(props.state.automation)),
  quota = ref(props.state.settings.quota);
const saved = computed(() =>
  JSON.stringify([props.state.automation, props.state.settings.quota]),
);
const dirty = computed(
  () => JSON.stringify([form.value, quota.value]) !== saved.value,
);
function reset() {
  form.value = copy(props.state.automation);
  quota.value = props.state.settings.quota;
}
// Background refreshes must not discard unsaved edits.
watch(saved, reset);
const lines = computed(() =>
  summarize(
    form.value,
    { running: props.state.settings.running, quota: quota.value },
    props.state.channels,
  ),
);
const allDay = computed({
  get: () =>
    form.value.publishing.hours.start === form.value.publishing.hours.end,
  set: (on) =>
    (form.value.publishing.hours = on
      ? { start: "00:00", end: "00:00" }
      : { start: "07:00", end: "22:00" }),
});
const zones = Intl.supportedValuesOf("timeZone");
const days = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const factorLabels = {
  engagement: "Engagement (platform counts)",
  velocity: "Trending velocity",
  freshness: "Freshness",
  cambodia: "Cambodian relevance",
  share: "Share potential",
  comment: "Comment potential",
  emotion: "Emotional appeal",
  value: "Entertainment or learning",
  originality: "Originality",
};
const at = (value: number) => {
  if (!value) return "—";
  const { date, time } = zoned(value, props.state.automation.timezone);
  return `${date.slice(5)} ${time}`;
};
const workerNote = (name: keyof State["workers"]) => {
  const w = props.state.workers[name];
  return `${w.status} · last ${at(w.last)} · next ${
    name === "generation" && !w.next && w.status === "Waiting"
      ? "after discovery"
      : at(w.next)
  }`;
};
</script>
<template>
  <form
    class="space-y-5 max-w-[860px]"
    @submit.prevent="emit('save', copy(form), quota)"
  >
    <section class="panel form">
      <div class="flex items-center gap-3">
        <h2>Global controls</h2>
        <Button
          type="button"
          class="primary ml-auto"
          @click="emit('toggle', 'running')"
          >{{
            state.settings.running
              ? "Pause all automation"
              : "Resume all automation"
          }}</Button
        >
      </div>
      <div class="warning summary" data-testid="summary">
        <b>{{ dirty ? "After saving" : "What happens now" }}</b>
        <ul>
          <li v-for="line in lines" :key="line">{{ line }}</li>
        </ul>
      </div>
      <p>
        Automation runs only while this computer is on, awake and the app is
        open in the window or tray. Shutdown and sleep stop it.
      </p>
      <div class="grid grid-cols-2 gap-3">
        <label
          >Timezone<select v-model="form.timezone">
            <option v-for="z in zones" :key="z">{{ z }}</option>
          </select></label
        >
        <label class="self-end pb-2"
          ><input
            type="checkbox"
            :checked="state.settings.startup"
            @change="emit('toggle', 'startup')"
          />Launch installed app at login</label
        >
      </div>
      <fieldset>
        <legend>Enabled categories</legend>
        <label v-for="c in categories" :key="c"
          ><input v-model="form.categories" type="checkbox" :value="c" />{{
            categoryLabels[c]
          }}</label
        >
      </fieldset>
    </section>

    <section class="panel form">
      <div class="flex items-center gap-3">
        <div>
          <h2>Discovery</h2>
          <p>{{ workerNote("discovery") }}</p>
          <p v-if="state.workers.discovery.error">
            {{ state.workers.discovery.error }}
          </p>
        </div>
        <Button
          type="button"
          class="ml-auto"
          :disabled="busy"
          @click="emit('run', 'collect')"
          >Discover now</Button
        >
      </div>
      <label
        ><input v-model="form.discovery.enabled" type="checkbox" />Automatic
        discovery</label
      >
      <fieldset
        :disabled="!form.discovery.enabled"
        class="grid grid-cols-2 gap-3"
      >
        <IntervalInput
          v-model="form.discovery.interval"
          label="Discovery interval"
        />
        <label
          >Maximum items per run<input
            v-model.number="form.discovery.max"
            type="number"
            min="1"
            max="500"
        /></label>
      </fieldset>
      <p>
        {{ state.sources.filter((s) => s.enabled).length }} of
        {{ state.sources.length }} sources enabled.
        <a href="#" @click.prevent="emit('go', 'sources')">Manage sources</a>
      </p>
    </section>

    <section class="panel form">
      <div class="flex items-center gap-3">
        <div>
          <h2>AI generation</h2>
          <p>{{ workerNote("generation") }}</p>
          <p v-if="state.workers.generation.error">
            {{ state.workers.generation.error }}
          </p>
        </div>
        <Button
          type="button"
          class="ml-auto"
          :disabled="busy || !state.ai"
          @click="emit('run', 'generate')"
          >Generate now</Button
        >
      </div>
      <label
        ><input v-model="form.generation.enabled" type="checkbox" />Automatic
        generation</label
      >
      <fieldset
        :disabled="!form.generation.enabled"
        class="grid grid-cols-2 gap-3"
      >
        <label
          >When to generate<select v-model="form.generation.timing">
            <option value="immediate">Immediately after discovery</option>
            <option value="interval">At an interval</option>
          </select></label
        >
        <IntervalInput
          v-if="form.generation.timing === 'interval'"
          v-model="form.generation.interval"
          label="Generation interval"
        />
      </fieldset>
      <div class="grid grid-cols-3 gap-3">
        <label
          >Minimum viral score<input
            v-model.number="form.generation.minScore"
            type="number"
            min="0"
            max="100"
        /></label>
        <label
          >Maximum items per run<input
            v-model.number="form.generation.max"
            type="number"
            min="1"
            max="50"
        /></label>
        <label
          >Items at the same time<input
            v-model.number="form.generation.concurrency"
            type="number"
            min="1"
            max="3"
        /></label>
        <label
          >AI requests per 24 hours<input
            v-model.number="quota"
            type="number"
            min="1"
            max="1000"
        /></label>
        <label
          >Creator credits per 24 hours<input
            v-model.number="form.generation.credits"
            type="number"
            min="0"
          /><small>0 = no credit limit</small></label
        >
        <label
          >Content format<select v-model="form.generation.format">
            <option v-for="(l, k) in contentFormats" :key="k" :value="k">
              {{ l }}
            </option>
          </select></label
        >
        <label
          >Tone<select v-model="form.generation.tone">
            <option v-for="(l, k) in tones" :key="k" :value="k">{{ l }}</option>
          </select></label
        >
        <label
          >Length<select v-model="form.generation.length">
            <option v-for="(l, k) in lengths" :key="k" :value="k">
              {{ l }}
            </option>
          </select></label
        >
        <label
          >Language<select v-model="form.generation.language">
            <option v-for="(l, k) in languages" :key="k" :value="k">
              {{ l }}
            </option>
          </select></label
        >
      </div>
      <details>
        <summary>Viral score weights</summary>
        <p class="my-2">
          Set 0 to ignore a factor. Factors without real data are left out of an
          item's score.
        </p>
        <div class="grid grid-cols-3 gap-3">
          <label v-for="f in factors" :key="f"
            >{{ factorLabels[f]
            }}<input
              v-model.number="form.weights[f]"
              type="number"
              min="0"
              max="10"
          /></label>
        </div>
      </details>
    </section>

    <section class="panel form">
      <h2>Approval</h2>
      <label
        ><input v-model="form.approval.required" type="checkbox" />Require
        manual approval</label
      >
      <label
        ><input v-model="form.approval.holdViral" type="checkbox" />Always
        review viral and trending stories</label
      >
      <p>
        Turning approval off applies to new drafts only. Sensitive, conflicting,
        unverified and rights-restricted items are still held or blocked. With
        the second option off, viral stories need a second publisher before they
        can skip review.
      </p>
    </section>

    <section class="panel form">
      <div>
        <h2>Auto publishing</h2>
        <p>{{ workerNote("publishing") }}</p>
        <p v-if="state.workers.publishing.error">
          {{ state.workers.publishing.error }}
        </p>
      </div>
      <label
        ><input v-model="form.publishing.enabled" type="checkbox" />Enable auto
        publish</label
      >
      <fieldset :disabled="!form.publishing.enabled" class="space-y-4">
        <div class="grid grid-cols-3 gap-3">
          <label
            >Publishing mode<select v-model="form.publishing.mode">
              <option value="immediate">Immediate</option>
              <option value="interval">Interval</option>
            </select></label
          >
          <template v-if="form.publishing.mode === 'interval'">
            <IntervalInput
              v-model="form.publishing.interval"
              label="Publishing interval"
              extended
            />
            <label
              >Posts per interval<input
                v-model.number="form.publishing.batch"
                type="number"
                min="1"
                max="10"
            /></label>
          </template>
          <label
            >Queue order<select v-model="form.publishing.order">
              <option value="viral">Highest viral score</option>
              <option value="newest">Newest first</option>
              <option value="oldest">Oldest first</option>
            </select></label
          >
          <label
            >Minimum viral score<input
              v-model.number="form.publishing.minScore"
              type="number"
              min="0"
              max="100"
          /></label>
          <label
            >Minutes between posts<input
              v-model.number="form.publishing.gap"
              type="number"
              min="0"
              max="1440"
          /></label>
          <label
            >Posts per hour<input
              v-model.number="form.publishing.hourly"
              type="number"
              min="0"
              max="500"
            /><small>0 = unlimited</small></label
          >
          <label
            >Posts per 24 hours<input
              v-model.number="form.publishing.daily"
              type="number"
              min="0"
              max="500"
            /><small>0 = unlimited</small></label
          >
        </div>
        <p>
          Limits count separately for each channel. Telegram's own limits always
          apply. Posts you approve yourself skip the score minimum.
        </p>
        <label
          ><input v-model="allDay" type="checkbox" />Publish at any hour</label
        >
        <div v-if="!allDay" class="grid grid-cols-2 gap-3">
          <label
            >From<input
              v-model="form.publishing.hours.start"
              type="time"
              required /></label
          ><label
            >Until<input
              v-model="form.publishing.hours.end"
              type="time"
              required
          /></label>
        </div>
        <fieldset>
          <legend>Allowed days</legend>
          <label v-for="(d, i) in days" :key="d"
            ><input
              v-model="form.publishing.days"
              type="checkbox"
              :value="i"
            />{{ d }}</label
          >
        </fieldset>
        <details>
          <summary>
            Categories allowed to auto publish ({{
              form.publishing.categories.length
            }}
            of {{ categories.length }})
          </summary>
          <fieldset class="mt-3">
            <label v-for="c in categories" :key="c"
              ><input
                v-model="form.publishing.categories"
                type="checkbox"
                :value="c"
              />{{ categoryLabels[c] }}</label
            >
          </fieldset>
        </details>
      </fieldset>
      <p>
        {{ state.channels.filter((c) => c.enabled).length }} of
        {{ state.channels.length }} channels enabled.
        <a href="#" @click.prevent="emit('go', 'channels')">Manage channels</a>
      </p>
    </section>

    <section class="panel form">
      <div>
        <h2>Scheduled publishing</h2>
        <p>{{ workerNote("schedule") }}</p>
      </div>
      <label
        ><input v-model="form.schedule.enabled" type="checkbox" />Send scheduled
        posts at their chosen time</label
      >
      <fieldset
        :disabled="!form.schedule.enabled"
        class="grid grid-cols-2 gap-3"
      >
        <label
          >When a schedule was missed<select v-model="form.schedule.missed">
            <option value="hold">Return it to the approval queue</option>
            <option value="publish">Publish late, one at a time</option>
          </select></label
        >
        <label
          >Minutes late before it counts as missed<input
            v-model.number="form.schedule.grace"
            type="number"
            min="1"
            max="1440"
        /></label>
      </fieldset>
    </section>
    <div class="savebar">
      <Button type="submit" class="primary" :disabled="busy || !dirty"
        >Save automation</Button
      >
      <Button type="button" :disabled="!dirty" @click="reset"
        >Discard changes</Button
      >
      <span v-if="dirty">Unsaved changes</span>
    </div>
  </form>
</template>
