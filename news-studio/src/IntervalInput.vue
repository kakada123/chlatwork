<script setup lang="ts">
import { computed, ref } from "vue";
const props = defineProps<{ label: string; extended?: boolean }>();
const minutes = defineModel<number>({ required: true });
const presets = computed(() =>
  props.extended ? [1, 5, 10, 15, 30, 60, 120] : [1, 5, 10, 15, 30, 60],
);
const custom = ref(false);
const choice = computed({
  get: () =>
    custom.value || !presets.value.includes(minutes.value)
      ? "custom"
      : String(minutes.value),
  set: (value) => {
    custom.value = value === "custom";
    if (!custom.value) minutes.value = Number(value);
  },
});
</script>
<template>
  <label
    >{{ label
    }}<select v-model="choice" :aria-label="label">
      <option v-for="n in presets" :key="n" :value="String(n)">
        Every {{ n }} minute{{ n > 1 ? "s" : "" }}
      </option>
      <option value="custom">Custom</option>
    </select></label
  >
  <label v-if="choice === 'custom'"
    >{{ label }} in minutes<input
      v-model.number="minutes"
      type="number"
      min="1"
      max="10080"
      required
  /></label>
</template>
