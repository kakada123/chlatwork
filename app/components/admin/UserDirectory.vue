<script setup lang="ts">
import { computed, ref, shallowRef, watch } from "vue";
import { ChevronRight, RefreshCw } from "lucide-vue-next";
type Account = {
  id: string;
  name: string | null;
  email: string | null;
  role: string;
  isActive: boolean;
  createdAt: string;
  aiWallet: { balance: number } | null;
  _count: { toolUsageEvents: number };
};
type Result = { total: number; pageSize: number } & (
  | { items: Account[] }
  | {
      user: Account & {
        toolUsageEvents: {
          id: string;
          toolKey: string;
          event: string;
          createdAt: string;
        }[];
      };
    }
);
const props = defineProps<{
  toolName: (key: string) => string;
}>();
const { isKhmer } = useLanguage();
const label = (en: string, km: string) => (isKhmer.value ? km : en);
const date = (iso: string) =>
  new Date(iso).toLocaleString(isKhmer.value ? "km-KH" : "en-GB", {
    dateStyle: "medium",
    timeStyle: "short",
  });
const search = ref("");
const role = ref("all");
const status = ref("all");
const listPage = ref(1);
const eventPage = ref(1);
const selected = defineModel<string>({ required: true });
const page = computed(() =>
  selected.value ? eventPage.value : listPage.value,
);
const data = shallowRef<Result>();
const failed = ref(false);
const panel = ref<HTMLElement>();
const revision = ref(0);
const detail = computed(() =>
  data.value && "user" in data.value ? data.value.user : null,
);
const accounts = computed(() =>
  data.value && "items" in data.value ? data.value.items : [],
);
function select(id: string) {
  eventPage.value = 1;
  selected.value = id;
}
function move(delta: number) {
  if (selected.value) eventPage.value += delta;
  else listPage.value += delta;
}
watch(
  [search, role, status],
  () => {
    listPage.value = 1;
  },
  { flush: "sync" },
);
watch(
  [selected, page, search, role, status, revision],
  (_, previous, onCleanup) => {
    const controller = new AbortController();
    data.value = undefined;
    failed.value = false;
    if (panel.value?.parentElement) panel.value.parentElement.scrollTop = 0;
    const query = selected.value
      ? { userId: selected.value, page: page.value }
      : {
          search: search.value.trim(),
          role: role.value,
          status: status.value,
          page: page.value,
        };
    const timer = setTimeout(
      async () => {
        try {
          const result = await $fetch<Result>("/api/admin/users", {
            query,
            signal: controller.signal,
          });
          if (!controller.signal.aborted) data.value = result;
        } catch {
          if (!controller.signal.aborted) failed.value = true;
        }
      },
      previous?.length && previous[2] !== search.value ? 250 : 0,
    );
    onCleanup(() => {
      clearTimeout(timer);
      controller.abort();
    });
  },
  { immediate: true },
);
</script>

<template>
  <div ref="panel" class="directory">
    <div class="controls">
      <button v-if="selected" @click="select('')">
        ← {{ label("All users", "អ្នកប្រើប្រាស់ទាំងអស់") }}
      </button>
      <template v-else>
        <input
          v-model="search"
          type="search"
          maxlength="160"
          :aria-label="label('Search users', 'ស្វែងរកអ្នកប្រើប្រាស់')"
          :placeholder="
            label('Name, email or user ID', 'ឈ្មោះ អ៊ីមែល ឬលេខសម្គាល់')
          "
        />
        <select v-model="role" :aria-label="label('Role', 'តួនាទី')">
          <option value="all">{{ label("All roles", "គ្រប់តួនាទី") }}</option>
          <option value="ADMIN">{{ label("Admin", "អ្នកគ្រប់គ្រង") }}</option>
          <option value="USER">{{ label("User", "អ្នកប្រើប្រាស់") }}</option>
        </select>
        <select
          v-model="status"
          :aria-label="label('Account status', 'ស្ថានភាពគណនី')"
        >
          <option value="all">
            {{ label("All statuses", "គ្រប់ស្ថានភាព") }}
          </option>
          <option value="enabled">{{ label("Enabled", "បានបើក") }}</option>
          <option value="disabled">{{ label("Disabled", "បានបិទ") }}</option>
        </select>
      </template>
      <button :aria-label="label('Refresh', 'ផ្ទុកឡើងវិញ')" @click="revision++">
        <RefreshCw :size="16" />
      </button>
    </div>
    <p v-if="failed" role="alert">
      {{
        label(
          "Could not load data. Please refresh.",
          "មិនអាចទាញទិន្នន័យបានទេ។ សូមផ្ទុកឡើងវិញ។",
        )
      }}
    </p>
    <p v-else-if="!data" role="status">
      {{ label("Loading…", "កំពុងផ្ទុក…") }}
    </p>
    <template v-else>
      <div v-if="detail" class="profile">
        <strong>{{ detail.name || detail.email || detail.id }}</strong>
        <span>{{ detail.email }} · {{ detail.id }}</span>
        <span
          >{{ detail.role }} ·
          {{
            detail.isActive
              ? label("Enabled", "បានបើក")
              : label("Disabled", "បានបិទ")
          }}
          · {{ label("Joined", "ចូលរួម") }} {{ date(detail.createdAt) }}</span
        >
        <div class="controls">
          <b
            >{{ detail.aiWallet?.balance ?? 0 }}
            {{ label("Creator credits", "ក្រេឌីត Creator") }}</b
          >
          <NuxtLink
            v-if="detail.isActive"
            :to="{
              path: '/creator/admin/credits',
              query: { userId: detail.id },
            }"
            class="grant"
            >{{
              label("Give / manage credits", "ផ្ដល់ ឬគ្រប់គ្រងក្រេឌីត")
            }}</NuxtLink
          >
        </div>
      </div>
      <div class="controls">
        <b aria-live="polite"
          >{{ data.total }}
          {{
            detail
              ? label("tool events", "សកម្មភាពប្រើឧបករណ៍")
              : label("users", "អ្នកប្រើប្រាស់")
          }}</b
        >
        <template v-if="data.total > data.pageSize || page > 1">
          <button :disabled="page === 1" @click="move(-1)">
            {{ label("Previous", "មុន") }}
          </button>
          {{ page }} / {{ Math.max(1, Math.ceil(data.total / data.pageSize)) }}
          <button
            :disabled="page * data.pageSize >= data.total"
            @click="move(1)"
          >
            {{ label("Next", "បន្ទាប់") }}
          </button>
        </template>
      </div>
      <p v-if="!data.total">
        {{
          detail
            ? label("No recorded tool activity", "គ្មានសកម្មភាពប្រើឧបករណ៍")
            : label("No matching users", "រកមិនឃើញអ្នកប្រើប្រាស់")
        }}
      </p>
      <button
        v-for="u in accounts"
        :key="u.id"
        class="row"
        @click="select(u.id)"
      >
        <span
          ><strong>{{ u.name || u.email || u.id }}</strong
          ><small>{{ u.email || u.id }}</small></span
        >
        <span
          >{{ u.role }} ·
          {{
            u.isActive
              ? label("Enabled", "បានបើក")
              : label("Disabled", "បានបិទ")
          }}<small
            >{{ u._count.toolUsageEvents }} {{ label("events", "សកម្មភាព") }} ·
            {{ u.aiWallet?.balance ?? 0 }}
            {{ label("credits", "ក្រេឌីត") }}</small
          ></span
        >
        <ChevronRight :size="16" />
      </button>
      <div v-for="item in detail?.toolUsageEvents" :key="item.id" class="row">
        <strong>{{ props.toolName(item.toolKey) }}</strong
        ><span>{{
          item.event === "COMPLETE"
            ? label("Completed", "បានបញ្ចប់")
            : label("Opened", "បានបើក")
        }}</span
        ><time>{{ date(item.createdAt) }}</time>
      </div>
    </template>
  </div>
</template>
<style scoped>
.directory {
  font-size: 13px;
  overflow-wrap: anywhere;
}
.controls,
.row {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 10px 0;
}
.controls {
  flex-wrap: wrap;
}
.controls b {
  margin-right: auto;
}
.controls :is(input, select, button),
.grant {
  padding: 8px 10px;
  border: 1px solid var(--dashboard-border);
  border-radius: 9px;
  background: var(--dashboard-panel);
  min-height: 38px;
}
input {
  flex: 1 1 220px;
  min-width: 0;
}
.controls .grant {
  background: var(--app-color-brand);
  color: white;
  font-weight: 600;
}
button:disabled {
  opacity: 0.45;
}
.row {
  width: 100%;
  text-align: left;
  border-top: 1px solid var(--dashboard-border);
  padding: 14px 6px;
}
.row > :first-child {
  flex: 1;
}
.row > :nth-child(2) {
  max-width: 45%;
}
.row small,
.profile span,
time {
  display: block;
  color: var(--dashboard-muted);
  font-size: 12px;
}
.profile {
  display: grid;
  gap: 5px;
  padding: 14px 0;
}
.profile strong {
  font-size: 18px;
}
button:hover:not(:disabled) {
  background: var(--dashboard-subtle);
}
@media (max-width: 560px) {
  time {
    max-width: 30%;
  }
  .controls {
    gap: 6px;
  }
}
</style>
