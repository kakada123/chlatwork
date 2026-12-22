<script setup lang="ts">
import { computed, ref } from "vue";
import Button from "primevue/button";
import type { Job } from "./contracts.ts";
import { addDays, zoned } from "./time.ts";

const props = defineProps<{
  jobs: Job[];
  zone: string;
  title: (job: Job) => string;
}>();
defineEmits<{ open: [job: Job] }>();
const today = computed(() => zoned(Date.now(), props.zone).date);
const month = ref(today.value.slice(0, 7));
function move(by: number) {
  const [y, m] = month.value.split("-").map(Number);
  month.value = new Date(Date.UTC(y, m - 1 + by, 1)).toISOString().slice(0, 7);
}
const heading = computed(() =>
  new Date(month.value + "-01T00:00Z").toLocaleString(undefined, {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }),
);
const cells = computed(() => {
  const first = month.value + "-01";
  const start = addDays(first, -new Date(first + "T00:00Z").getUTCDay());
  const entries = props.jobs
    .map((job) => ({ job, ...zoned(job.sent || job.due, props.zone) }))
    .sort((a, b) => a.time.localeCompare(b.time));
  return Array.from({ length: 42 }, (_, i) => {
    const date = addDays(start, i);
    return { date, items: entries.filter((e) => e.date === date) };
  });
});
</script>
<template>
  <div>
    <div class="flex items-center gap-3 mb-3">
      <h2 class="mr-auto">{{ heading }}</h2>
      <Button aria-label="Previous month" @click="move(-1)">‹</Button>
      <Button @click="month = today.slice(0, 7)">Today</Button>
      <Button aria-label="Next month" @click="move(1)">›</Button>
    </div>
    <div class="calendar">
      <b
        v-for="d in ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']"
        :key="d"
        >{{ d }}</b
      >
      <div
        v-for="cell in cells"
        :key="cell.date"
        :class="{
          outside: !cell.date.startsWith(month),
          today: cell.date === today,
        }"
      >
        <span>{{ Number(cell.date.slice(8)) }}</span>
        <button
          v-for="e in cell.items"
          :key="e.job.id"
          :title="`${e.time} · ${e.job.chat} · ${title(e.job)}`"
          @click="$emit('open', e.job)"
        >
          {{ e.job.sent ? "✓ " : "" }}{{ e.time }} {{ title(e.job) }}
        </button>
      </div>
    </div>
  </div>
</template>
