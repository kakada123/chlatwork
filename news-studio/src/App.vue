<script setup lang="ts">
import { computed, ref, onMounted, onUnmounted } from "vue";
import Button from "primevue/button";
import {
  LayoutDashboard,
  Newspaper,
  TrendingUp,
  FilePenLine,
  ClipboardCheck,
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
  Moon,
  Sun,
  ChevronRight,
  X,
  Search,
  CheckCircle2,
} from "lucide-vue-next";
import {
  categories,
  type Channel,
  type Source,
  type Command,
  type Job,
  type State,
  type Story,
  type Draft,
} from "./contracts.ts";
const pages = [
  "Dashboard",
  "News Feed",
  "Trending News",
  "Drafts",
  "Approval Queue",
  "Scheduled Posts",
  "Published Posts",
  "Failed Jobs",
  "Telegram Channels",
  "News Sources",
  "AI Settings",
  "Automation Settings",
];
const icons = [
  LayoutDashboard,
  Newspaper,
  TrendingUp,
  FilePenLine,
  ClipboardCheck,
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
  quota = ref(25),
  rightsConfirmed = ref(false),
  thumbs = ref<Record<number, string>>({});
const blankChannel = (): Channel => ({
  chat: "",
  sender: "creator",
  categories: [...categories],
  auto: false,
  enabled: true,
  brand: "",
  format: "Compact",
  interval: 60,
  limit: 8,
});
const blankSource = (): Source => ({
  url: "",
  publisher: "",
  category: "Cambodia",
  terms: true,
  rights: false,
  enabled: true,
});
const channel = ref(blankChannel()),
  source = ref(blankSource());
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
  if (!busy.value) state.value = (await window.studio({ type: "state" })).state;
}
onMounted(async () => {
  await refresh();
  quota.value = state.value!.settings.quota;
  timer = window.setInterval(refresh, 6000);
});
onUnmounted(() => clearInterval(timer));
function go(n: number) {
  page.value = n;
  query.value = "";
  filter.value = "";
  selected.value = undefined;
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
        4: ["Review"],
        5: ["Auto", "Scheduled"],
        6: ["Published"],
        7: ["Failed", "Uncertain", "Retry"],
      })[page.value] || []
    ).includes(j.status),
  ),
);
const rows = computed(() => {
  const list = stories.value.filter(
    (a) =>
      (!filter.value || (a.draft?.category || a.category) === filter.value) &&
      [a.title, a.publisher, a.draft?.headline]
        .join(" ")
        .toLowerCase()
        .includes(query.value.toLowerCase()),
  );
  if (page.value === 2)
    return list.filter((a) => !a.duplicate).sort((a, b) => b.score - a.score);
  if (page.value === 3)
    return list.filter(
      (a) =>
        a.draft &&
        !a.duplicate &&
        !jobs.value.some((j) => j.story === a.id && j.status === "Published"),
    );
  if (page.value === 7) return list.filter((a) => a.error);
  return page.value === 0 ? list.slice(0, 6) : list;
});
const tasks = computed(() => [
  {
    title: "Connect a news source",
    done: state.value?.sources.some((s) => s.enabled),
    page: 9,
  },
  { title: "Connect ChlatWork", done: state.value?.ai, page: 10 },
  {
    title: "Set up Telegram",
    done: state.value?.channels.some(
      (c) =>
        c.enabled &&
        (c.sender === "creator" ? state.value?.ai : state.value?.bot),
    ),
    page: 8,
  },
]);
const metrics = computed(() => [
  stories.value.length,
  jobs.value.filter((j) => j.status === "Review").length,
  jobs.value.filter((j) => ["Scheduled", "Auto"].includes(j.status)).length,
  jobs.value.filter((j) => j.status === "Published").length,
]);
const date = (v: number) =>
  v
    ? new Date(v).toLocaleString(undefined, {
        month: "short",
        day: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      })
    : "Undated";
function status(a: Story) {
  return a.duplicate
    ? "Duplicate"
    : a.error
      ? "Failed"
      : jobs.value
          .filter((j) => j.story === a.id)
          .map((j) => j.status)
          .join(" · ") || (a.draft ? "Draft" : "New");
}
const formats = {
  Compact: "Photo + short caption",
  Photo: "Photo + full news",
  Album: "Album + full news",
  Text: "Text only",
};
const shortCaption = ref("");
const compact = computed(
  () =>
    state.value?.channels.find((c) => c.chat === post.value?.chat)?.format ===
    "Compact",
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
  edited.value = a.draft ? JSON.parse(JSON.stringify(a.draft)) : undefined;
  body.value = a.draft?.paragraphs.join("\n\n") || "";
  tags.value = a.draft?.tags.join(" ") || "";
  if (j && j.status !== "Dismissed") {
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
  if (await call({ type: "edit", id: selected.value!, data })) {
    notify("Draft saved for review");
    await open(current.value);
  }
}
async function review(
  action: "send" | "schedule" | "dismiss" | "retry" | "confirm",
) {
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
      at: action === "schedule" ? new Date(at.value).getTime() : undefined,
    })
  ) {
    const job = jobs.value.find((j) => j.id === post.value!.id);
    notify(job?.status + " " + (job?.error || ""));
    selected.value = undefined;
  }
}
async function saveSource() {
  if (!rightsConfirmed.value) return notify("Confirm source permissions first");
  if (await call({ type: "source", data: source.value })) {
    source.value = blankSource();
    rightsConfirmed.value = false;
    notify("Source saved");
  }
}
async function saveChannel() {
  if (await call({ type: "channel", data: channel.value })) {
    channel.value = blankChannel();
    notify("Channel saved. Existing drafts require review.");
  }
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
  <div v-if="state" :class="{ dark: state.settings.dark }" class="shell">
    <aside class="sidebar">
      <div class="flex gap-3 items-center pb-7 px-2">
        <span class="logo"><Newspaper /></span>
        <div>
          <b class="text-lg">ChlatWork</b>
          <p class="text-xs tracking-widest uppercase">News Studio</p>
        </div>
      </div>
      <template v-for="(name, i) in pages" :key="name">
        <small v-if="[0, 3, 8].includes(i)">{{
          i === 0 ? "Overview" : i === 3 ? "Publishing" : "Workspace"
        }}</small>
        <button class="nav" :class="{ active: page === i }" @click="go(i)">
          <component :is="icons[i]" />{{ name
          }}<b v-if="i === 4 && metrics[1]" class="ml-auto">{{ metrics[1] }}</b>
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
            {{ page < 3 ? "Overview" : page < 8 ? "Publishing" : "Workspace" }}
          </p>
          <h1>{{ pages[page] }}</h1>
        </div>
        <Button
          :title="state.settings.dark ? 'Light theme' : 'Dark theme'"
          @click="configure({ dark: !state.settings.dark })"
          ><Sun v-if="state.settings.dark" /><Moon v-else
        /></Button>
        <Button
          :disabled="busy || state.busy"
          @click="call({ type: 'collect' })"
          ><RefreshCw :class="{ 'animate-spin': state.busy || busy }" />Collect
          now</Button
        >
        <Button
          class="primary"
          @click="configure({ running: !state.settings.running })"
          ><Pause v-if="state.settings.running" /><Play v-else />{{
            state.settings.running ? "Pause" : "Start"
          }}
          automation</Button
        >
      </header>
      <div v-if="page === 0" class="grid grid-cols-4 gap-4 mb-6">
        <button
          v-for="(n, i) in metrics"
          :key="i"
          class="panel metric"
          @click="go([1, 4, 5, 6][i])"
        >
          <span class="logo"><component :is="icons[[1, 4, 5, 6][i]]" /></span>
          <p>
            {{
              ["Recent stories", "Needs review", "Scheduled", "Recent posts"][i]
            }}
          </p>
          <strong class="text-3xl">{{ n }}</strong>
        </button>
      </div>
      <div
        class="grid gap-5"
        :class="{ 'xl:grid-cols-[minmax(0,1fr)_285px]': page === 0 }"
      >
        <section v-if="page < 4 || page === 7" class="panel">
          <div class="flex items-center gap-3 mb-4">
            <h2>
              {{
                page === 0
                  ? "Latest stories"
                  : page === 7
                    ? "Processing errors"
                    : pages[page]
              }}
            </h2>
            <Button v-if="page === 0" class="ml-auto" @click="go(1)"
              >View feed <ChevronRight
            /></Button>
            <template v-else
              ><Search class="ml-auto" /><input
                v-model="query"
                placeholder="Search news"
                class="max-w-52"
              /><select v-model="filter" class="max-w-48">
                <option value="">All categories</option>
                <option v-for="c in categories" :key="c">{{ c }}</option>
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
                {{ a.publisher }} · {{ a.draft?.category || a.category }} ·
                {{ date(a.date) }}
              </p>
              <b class="line-clamp-2 mt-1">{{
                a.draft?.headline || a.title
              }}</b>
              <p v-if="a.error">{{ a.error }}</p>
            </div>
            <span v-if="page === 2" class="chip">{{ a.score }} pts</span
            ><span class="chip">{{ status(a) }}</span>
          </button>
          <div v-if="!rows.length" class="empty">
            <Rss />
            <h2>
              {{ page === 7 ? "No processing errors" : "No stories here yet" }}
            </h2>
            <p v-if="!state.sources.length">
              Connect a permitted RSS or Atom feed to start collecting news.
            </p>
            <Button v-if="!state.sources.length" class="primary" @click="go(9)"
              >Add news source</Button
            >
          </div>
        </section>
        <div v-if="page === 0" class="space-y-5">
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
            <h2>AI requests</h2>
            <strong class="text-2xl"
              >{{ state.used }} / {{ state.settings.quota }}</strong
            ><progress :value="state.used" :max="state.settings.quota" />
            <p>Requests in the last 24 hours</p>
          </section>
        </div>
        <section v-if="page >= 4 && page <= 7" class="panel">
          <h2>{{ pages[page] }}</h2>
          <button
            class="line"
            v-for="j in visibleJobs"
            :key="j.id"
            @click="open(article(j.story), j)"
          >
            <div class="flex-1">
              <b>{{ article(j.story).draft?.headline }}</b>
              <p>
                {{ j.chat }} · {{ date(j.sent || j.due) }} ·
                {{ j.error || j.receipt }}
              </p>
            </div>
            <span class="chip">{{ j.status }}</span
            ><ChevronRight />
          </button>
          <p class="empty" v-if="!visibleJobs.length">No matching jobs</p>
        </section>
        <section v-if="page === 8" class="panel form">
          <h2>Telegram publishing</h2>
          <label
            >Send with<select v-model="channel.sender">
              <option value="creator">ChlatWork Creator Bot</option>
              <option value="custom">My own bot</option>
            </select></label
          >
          <template v-if="channel.sender === 'creator'">
            <p>
              Give the Creator bot and your linked Telegram account permission
              to post in this channel. Test connection checks both without
              posting.
            </p>
            <Button v-if="!state.ai" @click="go(10)">Connect ChlatWork</Button>
          </template>
          <Button v-else @click="call({ type: 'import', key: 'bot' })"
            >{{ state.bot ? "Replace" : "Import" }} my bot token from
            clipboard</Button
          >
          <button
            v-for="c in state.channels"
            :key="c.chat"
            class="line"
            @click="
              channel = {
                ...JSON.parse(JSON.stringify(c)),
                sender: c.sender || 'custom',
              }
            "
          >
            {{ c.chat }} · {{ c.sender === "creator" ? "Creator" : "Custom" }} ·
            {{ c.enabled ? (c.auto ? "Automatic" : "Manual") : "Paused" }} ·
            {{ formats[c.format] }}<FilePenLine class="ml-auto" />
          </button>
          <h2>Add or update channel</h2>
          <p v-if="channel.format === 'Compact'">
            One photo with a plain Khmer caption underneath. No automatic
            headline, links or hashtags. Add any required attribution before
            approving.
          </p>
          <label
            >Channel username or ID<input
              v-model.trim="channel.chat"
              placeholder="@channel"
          /></label>
          <div class="grid grid-cols-3 gap-3">
            <label
              >Format<select v-model="channel.format">
                <option v-for="(label, key) in formats" :key="key" :value="key">
                  {{ label }}
                </option>
              </select></label
            ><label
              >Minutes between posts<input
                type="number"
                min="1"
                v-model.number="channel.interval" /></label
            ><label
              >Posts per 24 hours<input
                type="number"
                v-model.number="channel.limit"
            /></label>
          </div>
          <label
            >Watermark<input
              v-model="channel.brand"
              placeholder="Optional channel name"
          /></label>
          <div class="flex gap-4 flex-wrap">
            <label v-for="c in categories" :key="c"
              ><input
                type="checkbox"
                :value="c"
                v-model="channel.categories"
              />{{ c }}</label
            >
          </div>
          <label
            ><input type="checkbox" v-model="channel.enabled" />Enable
            channel</label
          >
          <label
            ><input type="checkbox" v-model="channel.auto" />Auto-publish new
            low-risk stories in selected categories</label
          >
          <div class="flex gap-3">
            <Button class="primary" @click="saveChannel">Save channel</Button
            ><Button
              @click="
                call({
                  type: 'test',
                  chat: channel.chat,
                  sender: channel.sender,
                })
              "
              >Test connection</Button
            ><Button @click="channel = blankChannel()">Clear</Button>
          </div>
        </section>
        <section v-if="page === 9" class="panel form">
          <h2>Public feeds · every 15 minutes</h2>
          <button
            class="line"
            v-for="s in state.sources"
            :key="s.url"
            @click="
              source = {
                url: s.url,
                publisher: s.publisher,
                terms: true,
                enabled: s.enabled,
                rights: s.rights,
                category: s.category,
              };
              rightsConfirmed = false;
            "
          >
            <div>
              {{ s.publisher }} · {{ s.enabled ? "Enabled" : "Paused" }}
              <p>{{ s.url }} · {{ s.error || date(s.due) }}</p>
            </div>
            <FilePenLine class="ml-auto" />
          </button>
          <label
            >RSS or Atom URL<input
              v-model.trim="source.url"
              placeholder="https://publisher.example/rss"
          /></label>
          <label>Publisher<input v-model="source.publisher" /></label>
          <label
            >Category<select v-model="source.category">
              <option v-for="c in categories" :key="c">{{ c }}</option>
            </select></label
          >
          <label
            ><input type="checkbox" v-model="source.enabled" />Enable
            feed</label
          >
          <label
            ><input type="checkbox" v-model="rightsConfirmed" />I checked the
            publisher's terms for collection, AI processing and summary
            publication.</label
          >
          <label
            ><input type="checkbox" v-model="source.rights" />I have
            republication rights for all included images. Otherwise use branded
            cards.</label
          >
          <Button class="primary" @click="saveSource">Save source</Button>
        </section>
        <section v-if="page === 10" class="panel form">
          <h2>
            ChlatWork Creator ·
            {{ state.ai ? "Connected" : "Sign in required" }}
          </h2>
          <p>
            Use your ChlatWork account for Khmer news. Each generation uses
            Creator post credits and is saved in Creator history. The backend
            manages Gemini access and quotas.
          </p>
          <p>
            Signing in pauses automation. Review the pending stories and daily
            limit before resuming.
          </p>
          <Button
            :disabled="busy"
            @click="call({ type: state.ai ? 'logout' : 'login' })"
            >{{
              state.ai ? "Disconnect ChlatWork" : "Sign in to ChlatWork"
            }}</Button
          >
          <label
            >Maximum requests per rolling 24 hours<input
              type="number"
              v-model.number="quota"
          /></label>
          <Button class="primary" @click="configure({ quota })"
            >Save AI limit</Button
          >
        </section>
        <section v-if="page === 11" class="panel form">
          <h2>Background operation</h2>
          <label
            ><input
              type="checkbox"
              :checked="state.settings.running"
              @change="configure({ running: !state.settings.running })"
            />Run discovery, processing and scheduled delivery</label
          >
          <label
            ><input
              type="checkbox"
              :checked="state.settings.startup"
              @change="configure({ startup: !state.settings.startup })"
            />Launch installed app at login</label
          >
          <p>
            Closing or minimizing keeps News Studio in the tray. Quit, sleep and
            shutdown stop local jobs. Overdue jobs resume on the next active
            run. Pause prevents new cycles. In-flight requests may finish.
          </p>
          <Button @click="go(8)">Manage channel automation</Button>
        </section>
      </div>
    </main>
    <div v-if="current" class="overlay" @click.self="selected = undefined">
      <section class="panel drawer space-y-4">
        <div class="flex items-center gap-4">
          <h2>{{ post ? post.chat : "Story details" }}</h2>
          <Button class="ml-auto" @click="selected = undefined"><X /></Button>
        </div>
        <h2>{{ current.title }}</h2>
        <p>{{ current.content }}</p>
        <p class="break-all">{{ current.url }}</p>
        <p v-if="current.duplicate">
          Duplicate of story #{{ current.duplicate }}
        </p>
        <template v-else-if="current.draft">
          <div class="warning" v-if="current.draft.risks.length">
            {{ current.draft.risks.join(" · ") }}
          </div>
          <template v-if="post"
            ><h2>Telegram · {{ post.status }}</h2>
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
            <p v-else>
              {{
                busy
                  ? "Preparing Telegram preview…"
                  : "Preview unavailable. Check channel and caption settings."
              }}
            </p>
            <div
              class="space-y-2"
              v-if="
                compact &&
                !['Uncertain', 'Published', 'Dismissed', 'Sending'].includes(
                  post.status,
                )
              "
            >
              <label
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
                !['Published', 'Dismissed', 'Sending'].includes(post.status)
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
              <div class="flex gap-3">
                <Button
                  class="primary"
                  :disabled="!preview || busy || dirty"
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
                      : "Approve & publish"
                  }}</Button
                ><Button @click="review('dismiss')">Dismiss</Button
                ><Button @click="open(current)">Edit draft</Button>
              </div>
              <div class="flex gap-3" v-if="post.status !== 'Uncertain'">
                <input type="datetime-local" v-model="at" /><Button
                  :disabled="!at || !preview || busy || dirty"
                  @click="review('schedule')"
                  >Approve & schedule</Button
                >
              </div>
              <p>
                Frequency limits may defer delivery. Scheduled posts require
                running automation.
              </p>
            </div></template
          >
          <template v-else-if="edited"
            ><label>Khmer headline<input v-model="edited.headline" /></label
            ><label
              >Summary, one paragraph per line<textarea
                v-model="body"
                rows="7"
              /></label
            ><label>Hashtags<input v-model="tags" /></label>
            <Button class="primary" @click="save">Save draft</Button>
            <button
              class="line"
              v-for="j in jobs.filter((x) => x.story === current.id)"
              :key="j.id"
              @click="open(current, j)"
            >
              {{ j.chat }} · {{ j.status }}<ChevronRight />
            </button>
            <p v-if="!jobs.some((x) => x.story === current.id)">
              Add a channel that includes {{ current.draft.category }}.
            </p>
          </template></template
        >
        <Button
          v-else
          :disabled="busy"
          @click="
            call({ type: 'process', id: current.id }).then(
              (r) => r && open(current),
            )
          "
          >Generate Khmer draft</Button
        >
      </section>
    </div>
    <div v-if="notice" class="toast" role="status">{{ notice }}</div>
  </div>
</template>
