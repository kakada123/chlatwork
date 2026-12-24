<script setup lang="ts">
import { computed } from "vue";
import { AlertTriangle, Briefcase, CheckCheck, CircleHelp, Clock, Coffee, Flag, TreePalm } from "lucide-vue-next";
import { toKhmerDigits } from "~/lib/khmer-calendar";
import type { MonthlyRosterSummary } from "~/types/roster";
const props = defineProps<{
  summary: MonthlyRosterSummary;
  year: number;
  khmer: boolean;
}>();
const d = (value: number | string) =>
  props.khmer ? toKhmerDigits(value) : String(value);
const left = (value: number) => `${d(value)} ${props.khmer ? "សល់" : "left"}`;
const metrics = computed(() => [
  {
    key: "work",
    icon: Briefcase,
    label: props.khmer ? "ថ្ងៃធ្វើការ" : "Work days",
    value: d(props.summary.workingDays),
    detail: "",
  },
  {
    key: "prd",
    icon: Coffee,
    label: "PRD",
    value: `${d(props.summary.prdUsed)} / ${d(props.summary.prdAllowance)}`,
    detail: left(props.summary.prdRemaining),
  },
  {
    key: "phl",
    icon: Flag,
    label: `PHL · ${d(props.year)}`,
    value: d(props.summary.phlUsed),
    detail: left(props.summary.phlRemaining),
  },
  {
    key: "al",
    icon: TreePalm,
    label: `AL · ${d(props.year)}`,
    value: d(props.summary.alUsed),
    detail: left(props.summary.alRemaining),
  },
  {
    key: "half",
    icon: Clock,
    label: "H1 / H2",
    value: d(props.summary.halfDaysCount),
    detail: props.khmer ? "កន្លះថ្ងៃ" : "half-days",
  },
  {
    key: "pending",
    icon: CheckCheck,
    label: props.khmer ? "រង់ចាំបញ្ជាក់" : "Pending",
    value: d(props.summary.pendingRequests),
    detail: "",
  },
  {
    key: "empty",
    icon: CircleHelp,
    label: props.khmer ? "មិនទាន់កំណត់" : "Unassigned",
    value: d(props.summary.unassignedDays),
    detail: "",
  },
]);
const exceeded = computed(
  () =>
    props.summary.prdRemaining < 0 ||
    props.summary.phlRemaining < 0 ||
    props.summary.alRemaining < 0,
);
</script>
<template>
  <div class="roster-summary-bar">
    <div class="summary-metrics">
      <span
        v-for="metric in metrics"
        :key="metric.key"
        class="summary-metric"
        :class="'metric-' + metric.key"
        ><span class="metric-label"><component :is="metric.icon" :size="12" aria-hidden="true" />{{ metric.label }}</span
        ><strong>{{ metric.value }}</strong
        ><small v-if="metric.detail">{{ metric.detail }}</small></span
      >
    </div>
    <p v-if="exceeded" role="alert" class="summary-warning">
      <AlertTriangle :size="13" aria-hidden="true" />{{
        khmer
          ? "សូមពិនិត្យកូតា PRD និងសមតុល្យ PHL/AL។"
          : "Review PRD allowance and PHL/AL balances."
      }}
    </p>
  </div>
</template>
<style scoped>
.roster-summary-bar {
  border-top: 1px solid var(--line);
  color: var(--ink);
  font-family: var(--app-font);
}
.summary-metrics {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px 18px;
  padding: 9px 0;
  font-size: 12px;
}
.summary-metric {
  display: inline-flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 5px;
}
.metric-label {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 2px 6px;
  border-radius: 6px;
  background: color-mix(in srgb, currentColor 10%, transparent);
  font-weight: 600;
}
.summary-metric small {
  color: var(--muted);
  font-size: 12px;
}
.metric-work .metric-label {
  color: var(--teal);
}
.metric-prd .metric-label {
  color: var(--red);
}
.metric-phl .metric-label,
.metric-pending .metric-label {
  color: var(--gold);
}
.metric-al .metric-label,
.metric-half .metric-label {
  color: #6d3fd4;
}
.dark .metric-al .metric-label,
.dark .metric-half .metric-label {
  color: #b79cff;
}
.summary-warning {
  display: flex;
  align-items: center;
  gap: 6px;
  color: var(--red);
  font-size: 12px;
  padding-bottom: 8px;
}
@media (max-width: 540px) {
  .summary-metrics {
    gap: 8px 14px;
  }
}
</style>
