<script setup lang="ts">
import { computed, ref, onMounted, onUnmounted } from "vue";
import Button from "primevue/button";
import {
  LayoutDashboard,
  Newspaper,
  TrendingUp,
  FilePenLine,
  ClipboardCheck,
  ListOrdered,
  CalendarClock,
  Send,
  TriangleAlert,
  Radio,
  Rss,
  Sparkles,
  Settings2,
  Play,
  Pause,
  RefreshCw,
  ChevronRight,
  X,
  Search,
  CheckCircle2,
} from "lucide-vue-next";
import {
  categories,
  categoryLabels,
  factors,
  requiresPhoto,
  type Automation,
  type Command,
  type Job,
  type State,
  type Story,
  type Draft,
} from "./contracts.ts";
import AutomationSettings from "./AutomationSettings.vue";
import ChannelsPage from "./ChannelsPage.vue";
import ScheduleCalendar from "./ScheduleCalendar.vue";
import SourcesPage from "./SourcesPage.vue";
import { statusLabels, storyStatus } from "./labels.ts";
import { instant, zoned } from "./time.ts";
const pages = [
  "Dashboard",
  "Content Feed",
  "Trending Content",
  "Drafts",
  "Approval Queue",
  "Publishing Queue",
  "Scheduled Posts",
  "Published Posts",
  "Failed Jobs",
  "Telegram Channels",
  "Content Sources",
  "AI Settings",
  "Automation Settings",
];
// Positions in the list above.
const P = {
  dashboard: 0,
  feed: 1,
  trending: 2,
  drafts: 3,
  approval: 4,
  queue: 5,
  scheduled: 6,
  published: 7,
  failed: 8,
  channels: 9,
  sources: 10,
  ai: 11,
  automation: 12,
};
const icons = [
  LayoutDashboard,
  Newspaper,
  TrendingUp,
  FilePenLine,
  ClipboardCheck,
  ListOrdered,
  CalendarClock,
  Send,
  TriangleAlert,
  Radio,
  Rss,
  Sparkles,
  Settings2,
];
const state = ref<State>(),
  page = ref(0),
  busy = ref(false),
  notice = ref(""),
  query = ref(""),
  filter = ref(""),
  selected = ref<number>(),
  post = ref<Job>(),
  preview = ref(""),
  photos = ref<string[]>([]),
  at = ref(""),
  edited = ref<Draft>(),
  body = ref(""),
  tags = ref(""),
  view = ref<"list" | "calendar" | "history">("list"),
  picked = ref<number[]>([]),
  bulkAt = ref(""),
  bulkEvery = ref(30),
  thumbs = ref<Record<number, string>>({});
let timer: number, toast: number;
function notify(text: string) {
  notice.value = text;
  clearTimeout(toast);
  toast = window.setTimeout(() => (notice.value = ""), 6500);
}
async function call(cmd: Command) {
  if (busy.value) return;
  busy.value = true;
  try {
    const reply = await window.studio(JSON.parse(JSON.stringify(cmd)));
    if (reply.error) {
      notify(reply.error);
      return;
    }
    if (reply.state) state.value = reply.state;
    if (reply.message) notify(reply.message);
    return reply;
  } finally {
    busy.value = false;
  }
}
async function refresh() {
  if (busy.value) return;
  const reply = await window.studio({ type: "state" });
  // An action that started meanwhile returns newer state than this poll.
  if (reply.state && !busy.value) state.value = reply.state;
}
onMounted(async () => {
  await refresh();
  timer = window.setInterval(refresh, 6000);
});
onUnmounted(() => clearInterval(timer));
function go(n: number) {
  page.value = n;
  query.value = "";
  filter.value = "";
  selected.value = undefined;
  picked.value = [];
}
function configure(patch: Partial<State["settings"]>) {
  return call({
    type: "settings",
    data: { ...state.value!.settings, ...patch },
  });
}
const stories = computed(() => state.value?.stories || []);
const jobs = computed(() => state.value?.jobs || []);
const article = (id: number) => stories.value.find((a) => a.id === id)!;
const current = computed(() => article(selected.value!));
const visibleJobs = computed(() =>
  jobs.value.filter((j) =>
    (
      ({
        [P.approval]: ["Review", "Preparing", "Generating", "Blocked"],
        [P.queue]: ["Approved", "Auto", "Queued", "Sending"],
        [P.scheduled]: ["Scheduled"],
        [P.published]: ["Published"],
        [P.failed]: ["Failed", "Uncertain", "Retry"],
      })[page.value] || []
    ).includes(j.status),
  ),
);
const history = computed(() =>
  jobs.value.filter((j) => j.origin === "schedule" && j.sent),
);
const listed = computed(() =>
  page.value === P.scheduled && view.value === "history"
    ? history.value
    : page.value === P.scheduled
      ? [...visibleJobs.value].sort((a, b) => a.due - b.due)
      : visibleJobs.value,
);
const selectable = computed(() =>
  [P.approval, P.queue].includes(page.value)
    ? listed.value
        .filter(
          (j) =>
            !j.noPhoto && ["Review", "Approved", "Auto"].includes(j.status),
        )
        .map((j) => j.id)
    : [],
);
// A post can leave the list while it is ticked, so never act on it blindly.
const chosen = computed(() =>
  picked.value.filter((id) => selectable.value.includes(id)),
);
const allChosen = computed({
  get: () =>
    !!chosen.value.length && chosen.value.length === selectable.value.length,
  set: (on) => (picked.value = on ? [...selectable.value] : []),
});
const rows = computed(() => {
  const list = stories.value.filter(
    (a) =>
      (!filter.value || (a.draft?.category || a.category) === filter.value) &&
      [a.title, a.publisher, a.draft?.headline]
        .join(" ")
        .toLowerCase()
        .includes(query.value.toLowerCase()),
  );
  if (page.value === P.trending)
    return list.filter((a) => !a.duplicate).sort((a, b) => b.score - a.score);
  if (page.value === P.drafts)
    return list.filter(
      (a) =>
        a.draft &&
        !a.duplicate &&
        !jobs.value.some((j) => j.story === a.id && j.status === "Published"),
    );
  if (page.value === P.failed) return list.filter((a) => a.error);
  return page.value === P.dashboard ? list.slice(0, 6) : list;
});
const tasks = computed(() => [
  {
    title: "Connect a content source",
    done: state.value?.sources.some((s) => s.enabled),
    page: P.sources,
  },
  { title: "Connect ChlatWork", done: state.value?.ai, page: P.ai },
  {
    title: "Set up Telegram",
    done: state.value?.channels.some(
      (c) =>
        c.enabled &&
        (c.sender === "creator" ? state.value?.ai : state.value?.bot),
    ),
    page: P.channels,
  },
]);
const metrics = computed(() => {
  const a = state.value!.analytics;
  return [
    { label: "Discovered", value: a.discovered, page: P.feed },
    { label: "Viral candidates", value: a.candidates, page: P.trending },
    { label: "Generated", value: a.generated, page: P.drafts },
    { label: "Pending approval", value: a.pending, page: P.approval },
    { label: "Ready to publish", value: a.ready, page: P.queue },
    { label: "Scheduled", value: a.scheduled, page: P.scheduled },
    { label: "Published", value: a.published, page: P.published },
    { label: "Failed", value: a.failed, page: P.failed },
  ];
});
const badges = computed<Record<number, number>>(() => ({
  [P.approval]: state.value!.analytics.pending,
  [P.queue]: state.value!.analytics.ready,
  [P.scheduled]: state.value!.analytics.scheduled,
}));
const zone = computed(() => state.value!.automation.timezone);
const date = (v: number) =>
  v
    ? new Date(v).toLocaleString(undefined, {
        month: "short",
        day: "numeric",
        hour: "2-digit",
        minute: "2-digit",
        timeZone: zone.value,
      })
    : "Undated";
const status = (a: Story) => storyStatus(a, jobs.value);
const workerLabels = {
  discovery: "Discovery",
  generation: "AI generation",
  publishing: "Auto publishing",
  schedule: "Scheduled publishing",
};
const factorLabel = (name: string) =>
  name === "cambodia"
    ? "Cambodian relevance"
    : name[0].toUpperCase() + name.slice(1);
const basis = {
  measured: "measured",
  rule: "rule estimate",
  ai: "AI estimate",
};
const metricText = (a: Story) =>
  Object.entries(a.metrics || {})
    .filter(([name]) => name !== "at")
    .map(([name, n]) => `${n.toLocaleString()} ${name}`)
    .join(" · ");
const shortCaption = ref("");
const editing = ref(false);
const target = computed(() =>
  state.value?.channels.find((c) => c.chat === post.value?.chat),
);
const compact = computed(() => target.value?.format === "Compact");
// Covers a photo that failed to download as well as one that never existed.
const needsPhoto = computed(
  () =>
    !!target.value &&
    requiresPhoto(target.value, current.value) &&
    !!preview.value &&
    !photos.value.length &&
    !["Published", "Dismissed"].includes(post.value!.status),
);
const dirty = computed(
  () => compact.value && shortCaption.value !== preview.value,
);
async function customize(action: "attach" | "caption") {
  const id = post.value!.id;
  const result = await call(
    action === "attach"
      ? { type: "attach", id }
      : { type: "caption", id, text: shortCaption.value },
  );
  if (result?.state && post.value?.id === id)
    await open(
      current.value,
      jobs.value.find((j) => j.id === id),
    );
}
async function open(a: Story, j?: Job) {
  selected.value = a.id;
  post.value = j;
  preview.value = "";
  shortCaption.value = "";
  photos.value = [];
  at.value = "";
  const written = j?.draft || a.draft;
  editing.value = !j;
  edited.value = written ? JSON.parse(JSON.stringify(written)) : undefined;
  body.value = written?.paragraphs.join("\n\n") || "";
  tags.value = written?.tags.join(" ") || "";
  if (
    j &&
    !["Dismissed", "Blocked", "Preparing", "Generating"].includes(j.status)
  ) {
    const r = await call({ type: "preview", id: j.id });
    if (post.value?.id === j.id) {
      preview.value = r?.text || "";
      photos.value = r?.media || [];
      shortCaption.value = preview.value;
    }
  }
}
async function save() {
  const data = {
    ...edited.value!,
    paragraphs: body.value.split(/\n+/).filter(Boolean),
    tags: tags.value.split(/\s+/).filter(Boolean),
  };
  // Empty optional lines are omitted from the post instead of stored as blanks.
  if (!data.hook) delete data.hook;
  if (!data.cta) delete data.cta;
  const job = post.value?.draft ? post.value.id : undefined;
  if (await call({ type: "edit", id: selected.value!, job, data })) {
    notify("Draft saved for review");
    await open(
      current.value,
      jobs.value.find((j) => j.id === post.value?.id),
    );
  }
}
type Action = Extract<Command, { type: "review" }>["action"];
async function review(action: Action) {
  if (
    action === "retry" &&
    post.value?.status === "Uncertain" &&
    !confirm(
      "Have you verified that this post is absent from Telegram? Retrying can duplicate a delivered message.",
    )
  )
    return;
  if (
    await call({
      type: "review",
      id: post.value!.id,
      action,
      at: action === "schedule" ? instant(at.value, zone.value) : undefined,
    })
  ) {
    const job = jobs.value.find((j) => j.id === post.value!.id);
    if (job) notify(statusLabels[job.status] + " " + (job.error || ""));
    selected.value = undefined;
  }
}
async function regenerate() {
  const id = selected.value!,
    job = post.value;
  if (
    !confirm(
      "Generate a new version? This uses one AI request and replaces the current text.",
    )
  )
    return;
  // Only channels with their own version regenerate separately.
  if (
    await call({ type: "regenerate", id, job: job?.draft ? job.id : undefined })
  )
    await open(
      article(id),
      jobs.value.find((j) => j.id === job?.id),
    );
}
async function remove() {
  if (
    !confirm(
      "Delete this item? It leaves every queue and will not be discovered again.",
    )
  )
    return;
  if (await call({ type: "delete", id: selected.value! })) {
    selected.value = undefined;
    notify("Item deleted");
  }
}
async function scheduleMany() {
  const reply = await call({
    type: "bulk",
    ids: [...chosen.value],
    at: instant(bulkAt.value, zone.value),
    every: bulkEvery.value,
  });
  if (reply) picked.value = [];
}
async function saveAutomation(data: Automation, quota: number) {
  await call({ type: "automation", data, quota });
}
async function thumbnail(id: number) {
  if (thumbs.value[id] !== undefined) return;
  thumbs.value[id] = "";
  const r = await window.studio({ type: "image", id });
  thumbs.value[id] = r.media?.[0] || "";
}
const vThumb = {
  mounted(el: HTMLElement, b: { value: Story }) {
    if (!b.value.images.length) return;
    const observer = new IntersectionObserver((entries) => {
      if (entries[0].isIntersecting) {
        observer.disconnect();
        void thumbnail(b.value.id);
      }
    });
    observer.observe(el);
  },
};
</script>
<template>
  <div v-if="state" class="shell">
    <aside class="sidebar">
      <div class="flex gap-3 items-center pb-7 px-2">
        <span class="logo"><TrendingUp /></span>
        <div>
          <b class="text-lg">ChlatWork</b>
          <p class="text-xs">Viral Content Studio</p>
        </div>
      </div>
      <template v-for="(name, i) in pages" :key="name">
        <small v-if="[P.dashboard, P.drafts, P.channels].includes(i)">{{
          i === P.dashboard
            ? "Overview"
            : i === P.drafts
              ? "Publishing"
              : "Workspace"
        }}</small>
        <button class="nav" :class="{ active: page === i }" @click="go(i)">
          <component :is="icons[i]" />{{ name
          }}<b v-if="badges[i]" class="ml-auto">{{ badges[i] }}</b>
        </button>
      </template>
      <div class="mt-auto pt-6 px-2 text-xs">
        <b>{{
          state.settings.running ? "● Automation on" : "○ Automation paused"
        }}</b>
        <p class="mt-2">Local jobs stop during sleep or shutdown.</p>
      </div>
    </aside>
    <main class="min-w-0">
      <header class="flex items-center gap-3">
        <div class="mr-auto">
          <p class="text-xs mb-1">
            ChlatWork /
            {{
              page < P.drafts
                ? "Overview"
                : page < P.channels
                  ? "Publishing"
                  : "Workspace"
            }}
          </p>
          <h1>{{ pages[page] }}</h1>
        </div>
        <Button
          :disabled="busy || state.workers.discovery.status === 'Running'"
          @click="call({ type: 'collect' })"
          ><RefreshCw :class="{ 'animate-spin': state.busy || busy }" />Discover
          now</Button
        >
        <Button
          class="primary"
          @click="configure({ running: !state.settings.running })"
          ><Pause v-if="state.settings.running" /><Play v-else />{{
            state.settings.running ? "Pause all" : "Resume all"
          }}
          automation</Button
        >
      </header>
      <div v-if="page === P.dashboard" class="grid grid-cols-4 gap-4 mb-6">
        <button
          v-for="m in metrics"
          :key="m.label"
          class="panel metric"
          @click="go(m.page)"
        >
          <span class="logo"><component :is="icons[m.page]" /></span>
          <p>{{ m.label }}</p>
          <strong class="text-3xl">{{ m.value }}</strong>
        </button>
      </div>
      <div
        class="grid gap-5 items-start"
        :class="{ 'xl:grid-cols-[minmax(0,1fr)_300px]': page === P.dashboard }"
      >
        <section v-if="page < P.approval || page === P.failed" class="panel">
          <div class="flex items-center gap-3 mb-4">
            <h2>
              {{
                page === P.dashboard
                  ? "Latest content"
                  : page === P.failed
                    ? "Processing errors"
                    : pages[page]
              }}
            </h2>
            <Button
              v-if="page === P.dashboard"
              class="ml-auto"
              @click="go(P.feed)"
              >View feed <ChevronRight
            /></Button>
            <template v-else
              ><Search class="ml-auto" /><input
                v-model="query"
                placeholder="Search content"
                class="max-w-52"
              /><select v-model="filter" class="max-w-48">
                <option value="">All categories</option>
                <option v-for="c in categories" :key="c" :value="c">
                  {{ categoryLabels[c] }}
                </option>
              </select></template
            >
          </div>
          <button v-for="a in rows" :key="a.id" class="line" @click="open(a)">
            <div v-thumb="a" class="thumb">
              <img v-if="thumbs[a.id]" :src="thumbs[a.id]" /><Newspaper
                v-else
              />
            </div>
            <div class="flex-1 min-w-0">
              <p class="text-xs">
                {{ a.publisher }} ·
                {{ categoryLabels[a.draft?.category || a.category] }} ·
                {{ date(a.date) }}{{ metricText(a) && " · " + metricText(a) }}
              </p>
              <b class="line-clamp-2 mt-1">{{
                a.draft?.headline || a.title
              }}</b>
              <p v-if="a.error">{{ a.error }}</p>
            </div>
            <span class="chip" title="Viral score, 0 to 100"
              >{{ a.score }} viral</span
            ><span class="chip">{{ status(a) }}</span>
          </button>
          <div v-if="!rows.length" class="empty">
            <Rss />
            <h2>
              {{
                page === P.failed ? "No processing errors" : "Nothing here yet"
              }}
            </h2>
            <p v-if="!state.sources.length">
              Connect a permitted source to start discovering content.
            </p>
            <Button
              v-if="!state.sources.length"
              class="primary"
              @click="go(P.sources)"
              >Add content source</Button
            >
          </div>
        </section>
        <div v-if="page === P.dashboard" class="space-y-5">
          <section class="panel">
            <h2>Workspace setup</h2>
            <button
              v-for="t in tasks"
              :key="t.title"
              class="line"
              @click="go(t.page)"
            >
              <CheckCircle2
                :class="t.done ? 'text-teal-600' : 'opacity-30'"
              />{{ t.title }}<ChevronRight class="ml-auto" />
            </button>
          </section>
          <section class="panel">
            <h2>Workers</h2>
            <div v-for="(label, name) in workerLabels" :key="name" class="stat">
              <span>{{ label }}</span
              ><b>{{ state.workers[name].status }}</b>
              <p v-if="state.workers[name].error">
                {{ state.workers[name].error }}
              </p>
              <p v-else>
                Last
                {{
                  state.workers[name].last
                    ? date(state.workers[name].last)
                    : "—"
                }}
                <template v-if="state.workers[name].next"
                  >· next {{ date(state.workers[name].next) }}</template
                >
              </p>
            </div>
          </section>
          <section class="panel">
            <h2>AI requests</h2>
            <strong class="text-2xl"
              >{{ state.used }} / {{ state.settings.quota }}</strong
            ><progress :value="state.used" :max="state.settings.quota" />
            <p>
              Last 24 hours · {{ state.credits }} credits<br />Last 30 days:
              {{ state.analytics.requests30d }} requests,
              {{ state.analytics.credits30d }} credits
            </p>
          </section>
          <section class="panel">
            <h2>Publishing success</h2>
            <strong class="text-2xl">{{
              state.analytics.successRate === null
                ? "No deliveries yet"
                : state.analytics.successRate + "%"
            }}</strong>
            <p>Share of finished deliveries that Telegram confirmed.</p>
          </section>
        </div>
        <section
          v-if="page === P.dashboard && state.analytics.channels.length"
          class="panel xl:col-span-2"
        >
          <h2 class="mb-3">Channel performance</h2>
          <table>
            <thead>
              <tr>
                <th>Channel</th>
                <th>Published</th>
                <th>Failed</th>
                <th>Last post</th>
                <th>Next auto post</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="c in state.analytics.channels" :key="c.chat">
                <td>{{ c.chat }}</td>
                <td>{{ c.published }}</td>
                <td>{{ c.failed }}</td>
                <td>{{ c.last ? date(c.last) : "—" }}</td>
                <td>{{ c.next ? date(c.next) : "—" }}</td>
              </tr>
            </tbody>
          </table>
          <p class="mt-3">
            Telegram bots cannot read view counts, so views and reactions are
            not shown.
          </p>
        </section>
        <section
          v-if="page === P.dashboard && state.analytics.sources.length"
          class="panel xl:col-span-2"
        >
          <h2 class="mb-3">Source performance</h2>
          <table>
            <thead>
              <tr>
                <th>Source</th>
                <th>Discovered</th>
                <th>Generated</th>
                <th>Published</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="s in state.analytics.sources" :key="s.url">
                <td>
                  {{
                    state.sources.find((x) => x.url === s.url)?.publisher ||
                    s.url
                  }}
                </td>
                <td>{{ s.found }}</td>
                <td>{{ s.drafted }}</td>
                <td>{{ s.published }}</td>
              </tr>
            </tbody>
          </table>
        </section>
        <section v-if="page >= P.approval && page <= P.failed" class="panel">
          <div class="flex items-center gap-3 mb-3">
            <h2 class="mr-auto">{{ pages[page] }}</h2>
            <template v-if="page === P.scheduled">
              <Button
                v-for="v in ['list', 'calendar', 'history'] as const"
                :key="v"
                :class="{ active: view === v }"
                @click="view = v"
                >{{
                  { list: "Queue", calendar: "Calendar", history: "History" }[v]
                }}</Button
              >
            </template>
          </div>
          <p v-if="page === P.queue && !state.automation.publishing.enabled">
            Auto publishing is off. These posts wait until you publish or
            schedule them, or turn auto publishing on.
          </p>
          <p v-if="page === P.scheduled && !state.automation.schedule.enabled">
            Scheduled publishing is off. Posts are kept but not sent.
          </p>
          <ScheduleCalendar
            v-if="page === P.scheduled && view === 'calendar'"
            :jobs="[...visibleJobs, ...history]"
            :zone="zone"
            :title="(j) => (j.draft || article(j.story).draft)?.headline || ''"
            @open="(j) => open(article(j.story), j)"
          />
          <template v-else>
            <label v-if="selectable.length" class="select-all">
              <input
                v-model="allChosen"
                type="checkbox"
                :indeterminate="!!chosen.length && !allChosen"
              />Select all
              <span class="chip">{{
                chosen.length
                  ? `${chosen.length} of ${selectable.length} selected`
                  : `${selectable.length} posts`
              }}</span>
            </label>
            <div v-if="chosen.length" class="flex gap-3 items-end my-3">
              <label
                >First post<input v-model="bulkAt" type="datetime-local"
              /></label>
              <label
                >Minutes apart<input
                  v-model.number="bulkEvery"
                  type="number"
                  min="0"
                  max="10080"
              /></label>
              <Button
                class="primary"
                :disabled="busy || !bulkAt"
                @click="scheduleMany"
                >Schedule {{ chosen.length }}
                {{ chosen.length === 1 ? "post" : "posts" }}</Button
              >
            </div>
            <div
              v-for="j in listed"
              :key="j.id"
              class="row flex items-center"
              :class="{ picked: chosen.includes(j.id) }"
            >
              <input
                v-if="selectable.includes(j.id)"
                v-model="picked"
                type="checkbox"
                :value="j.id"
                :aria-label="'Select post ' + j.id"
              />
              <button class="line" @click="open(article(j.story), j)">
                <div class="flex-1">
                  <b>{{ (j.draft || article(j.story).draft)?.headline }}</b>
                  <p>
                    {{ j.chat }} · {{ date(j.sent || j.due) }} ·
                    {{ article(j.story).score }} viral
                    {{ j.error && " · " + j.error
                    }}{{ j.receipt && " · message " + j.receipt }}
                  </p>
                </div>
                <span
                  v-if="
                    j.noPhoto && !['Published', 'Dismissed'].includes(j.status)
                  "
                  class="chip"
                  >No picture</span
                >
                <span class="chip">{{ statusLabels[j.status] }}</span
                ><ChevronRight />
              </button>
            </div>
            <p v-if="!listed.length" class="empty">No matching posts</p>
          </template>
        </section>
        <ChannelsPage
          v-if="page === P.channels"
          :state="state"
          :call="call"
          :notify="notify"
          @ai="go(P.ai)"
          @automation="go(P.automation)"
        />
        <SourcesPage
          v-if="page === P.sources"
          :state="state"
          :busy="busy"
          :date="date"
          :call="call"
          :notify="notify"
        />
        <section v-if="page === P.ai" class="panel form">
          <h2>
            ChlatWork Creator ·
            {{ state.ai ? "Connected" : "Sign in required" }}
          </h2>
          <p>
            Use your ChlatWork account to write Khmer content. Each generation
            uses Creator post credits and is saved in Creator history. The
            backend manages Gemini access and quotas.
          </p>
          <p>
            Signing in pauses automation. Review the pending items and daily
            limit before resuming.
          </p>
          <Button
            :disabled="busy"
            @click="call({ type: state.ai ? 'logout' : 'login' })"
            >{{
              state.ai ? "Disconnect ChlatWork" : "Sign in to ChlatWork"
            }}</Button
          >
          <p>
            {{ state.used }} of {{ state.settings.quota }} requests used in the
            last 24 hours, {{ state.credits }} credits charged.
          </p>
          <Button @click="go(P.automation)"
            >Content format, tone and limits</Button
          >
        </section>
        <AutomationSettings
          v-if="page === P.automation"
          :state="state"
          :busy="busy"
          @save="saveAutomation"
          @toggle="(name) => configure({ [name]: !state!.settings[name] })"
          @run="(type) => call({ type })"
          @go="(name) => go(P[name])"
        />
      </div>
    </main>
    <div v-if="current" class="overlay" @click.self="selected = undefined">
      <section class="panel drawer space-y-4">
        <div class="flex items-center gap-4">
          <h2>{{ post ? post.chat : "Content details" }}</h2>
          <Button class="ml-auto" @click="selected = undefined"><X /></Button>
        </div>
        <h2>{{ current.title }}</h2>
        <p>{{ current.content }}</p>
        <p class="break-all">{{ current.url }}</p>
        <p>
          {{ current.verification }} · {{ current.permission
          }}{{ current.found ? " · Found " + date(current.found) : ""
          }}{{ metricText(current) && " · " + metricText(current) }}
        </p>
        <details>
          <summary>Viral score {{ current.score }} of 100</summary>
          <div v-if="current.viral" class="mt-2">
            <div v-for="f in factors" :key="f" class="stat">
              <span>{{ factorLabel(f) }}</span
              ><b>{{ current.viral.parts[f]?.value ?? "No data" }}</b>
              <p v-if="current.viral.parts[f]">
                {{ basis[current.viral.parts[f]!.basis] }}
              </p>
            </div>
          </div>
          <p v-else>Ranked before score details were recorded.</p>
        </details>
        <p v-if="current.duplicate">
          Duplicate of story #{{ current.duplicate }}
        </p>
        <template v-else-if="current.draft">
          <div class="warning" v-if="edited?.risks.length">
            {{ edited.risks.join(" · ") }}
          </div>
          <p v-if="edited?.concept">Visual idea: {{ edited.concept }}</p>
          <template v-if="post && !editing"
            ><h2>Telegram · {{ statusLabels[post.status] }}</h2>
            <p v-if="post.error">{{ post.error }}</p>
            <div class="telegram" v-if="preview">
              <img
                v-for="(src, i) in photos"
                :src="src"
                :key="i"
                alt="Telegram attachment"
              />
              <div class="post-text">
                {{ compact ? shortCaption : preview }}
              </div>
            </div>
            <p v-if="needsPhoto" class="warning">
              No real picture is available, so this post will not be published.
              Choose a photo to continue.
            </p>
            <p v-if="!preview">
              {{
                busy
                  ? "Preparing Telegram preview…"
                  : ["Preparing", "Generating"].includes(post.status)
                    ? "This channel's version is being generated."
                    : "Preview unavailable. Check channel and caption settings."
              }}
            </p>
            <div
              class="space-y-2"
              v-if="
                target?.format !== 'Text' &&
                preview &&
                !['Uncertain', 'Published', 'Dismissed', 'Sending'].includes(
                  post.status,
                )
              "
            >
              <label v-if="compact"
                >Khmer caption · {{ shortCaption.length }} / 1024<textarea
                  v-model="shortCaption"
                  maxlength="1024"
                  rows="4"
                />
              </label>
              <div class="flex gap-2">
                <Button :disabled="busy || dirty" @click="customize('attach')"
                  >Choose photo</Button
                >
                <Button
                  v-if="compact"
                  :disabled="busy || !dirty || !shortCaption.trim()"
                  @click="customize('caption')"
                  >Save caption</Button
                >
              </div>
              <p v-if="dirty">
                Save the caption before posting. Changes return this post to
                review.
              </p>
            </div>
            <div
              v-if="
                !['Published', 'Dismissed', 'Sending', 'Generating'].includes(
                  post.status,
                )
              "
              class="space-y-3"
            >
              <template v-if="post.status === 'Uncertain'"
                ><p>
                  Check the channel first. Telegram may already have published
                  this post.
                </p>
                <Button @click="review('confirm')"
                  >Mark as delivered</Button
                ></template
              >
              <div class="flex gap-3 flex-wrap">
                <Button
                  v-if="post.status === 'Review'"
                  :disabled="!preview || busy || dirty || needsPhoto"
                  @click="review('approve')"
                  >Approve</Button
                >
                <Button
                  v-if="!['Blocked', 'Preparing'].includes(post.status)"
                  class="primary"
                  :disabled="
                    busy ||
                    dirty ||
                    needsPhoto ||
                    (!preview && post.status !== 'Failed')
                  "
                  @click="
                    review(
                      ['Uncertain', 'Failed', 'Retry'].includes(post.status)
                        ? 'retry'
                        : 'send',
                    )
                  "
                  >{{
                    ["Uncertain", "Failed", "Retry"].includes(post.status)
                      ? "Retry"
                      : "Publish now"
                  }}</Button
                ><Button
                  v-if="
                    [
                      'Scheduled',
                      'Approved',
                      'Auto',
                      'Queued',
                      'Retry',
                    ].includes(post.status)
                  "
                  :disabled="busy"
                  @click="review('cancel')"
                  >{{
                    post.status === "Scheduled"
                      ? "Cancel schedule"
                      : "Return to review"
                  }}</Button
                ><Button :disabled="busy" @click="review('dismiss')"
                  >Reject</Button
                ><Button
                  v-if="!['Uncertain', 'Preparing'].includes(post.status)"
                  :disabled="busy"
                  @click="editing = true"
                  >Edit draft</Button
                >
                <Button
                  v-if="
                    !['Uncertain', 'Preparing', 'Blocked'].includes(post.status)
                  "
                  :disabled="busy || !state.ai"
                  @click="regenerate"
                  >Regenerate</Button
                >
              </div>
              <div
                v-if="
                  !['Uncertain', 'Blocked', 'Preparing'].includes(post.status)
                "
                class="flex gap-3"
              >
                <input v-model="at" type="datetime-local" /><Button
                  :disabled="!at || !preview || busy || dirty || needsPhoto"
                  @click="review('schedule')"
                  >{{
                    post.status === "Scheduled" ? "Reschedule" : "Schedule"
                  }}</Button
                >
              </div>
              <p>
                Times use {{ zone }}, now {{ zoned(Date.now(), zone).time }}.
                Channel limits may delay Publish now. Schedules need running
                automation and an awake computer.
              </p>
            </div></template
          >
          <template v-else-if="edited"
            ><label
              >Hook<input
                v-model="edited.hook"
                maxlength="200"
                placeholder="Optional opening line" /></label
            ><label>Headline<input v-model="edited.headline" /></label
            ><label
              >Content, one paragraph per line<textarea
                v-model="body"
                rows="7"
              /></label
            ><label
              >Call to action<input
                v-model="edited.cta"
                maxlength="200"
                placeholder="Optional" /></label
            ><label>Hashtags<input v-model="tags" /></label>
            <label
              ><input v-model="edited.fictional" type="checkbox" />This is a
              fictional story and must be labelled</label
            >
            <div class="flex gap-3">
              <Button class="primary" :disabled="busy" @click="save"
                >Save draft</Button
              >
              <Button v-if="post" @click="editing = false">Back</Button>
              <Button v-else :disabled="busy || !state.ai" @click="regenerate"
                >Regenerate</Button
              >
            </div>
            <button
              class="line"
              v-for="j in jobs.filter((x) => x.story === current.id)"
              :key="j.id"
              @click="open(current, j)"
            >
              {{ j.chat }} · {{ statusLabels[j.status] }}<ChevronRight />
            </button>
            <p v-if="!jobs.some((x) => x.story === current.id)">
              Add a channel that includes
              {{ categoryLabels[current.draft.category] }}.
            </p>
          </template></template
        >
        <Button
          v-else
          :disabled="
            busy || !state.ai || current.permission === 'Discovery only'
          "
          @click="
            call({ type: 'process', id: current.id }).then(
              (r) => r && open(current),
            )
          "
          >Generate draft</Button
        >
        <Button :disabled="busy" @click="remove">Delete item</Button>
      </section>
    </div>
    <div v-if="notice" class="toast" role="status">{{ notice }}</div>
  </div>
</template>
