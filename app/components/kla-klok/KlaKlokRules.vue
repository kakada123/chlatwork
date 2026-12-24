<script setup lang="ts">import { computed } from "vue";

import { useAppI18n } from "~/composables/useAppI18n";

const { t } = useAppI18n();

const payouts = computed(() => ([
  { dice: t("products.games.rules.one_match"), multiplier: "1×", detail: t("products.games.rules.one_reward") },
  { dice: t("products.games.rules.two_matches"), multiplier: "2×", detail: t("products.games.rules.two_reward") },
  { dice: t("products.games.rules.three_matches"), multiplier: "3×", detail: t("products.games.rules.three_reward") },
]));
</script>

<template>
  <section id="kla-klok-rules" class="px-5 py-8 sm:px-10 lg:px-16">
    <div class="mx-auto grid max-w-6xl gap-8 lg:grid-cols-[0.9fr_1.1fr] lg:items-start">
      <div>
        <p class="text-xs font-semibold uppercase tracking-[0.18em] text-amber-300">{{ t("products.games.rules") }}</p>
        <h2 class="mt-3 text-2xl font-semibold text-white sm:text-3xl">{{ t("products.games.rules.scoring") }}</h2>
        <p class="mt-4 max-w-xl text-sm leading-7 text-white/60">
          {{ t("products.games.rules.scoring_help") }}
        </p>
        <p class="mt-3 max-w-xl text-sm leading-7 text-white/60">
          {{ t("products.games.select_symbols_and_roll_three_dice_each_matching_die_awards_the_selected_point_value_and_a_matched_symbols_stake_is_returned") }}
        </p>
      </div>

      <div class="overflow-hidden rounded-2xl border border-white/10 bg-[#1e1f22]">
        <div
          v-for="payout in payouts"
          :key="payout.multiplier"
          class="grid grid-cols-[1fr_auto] items-center gap-4 border-b border-white/10 p-4 last:border-b-0 sm:p-5"
        >
          <div>
            <strong class="block text-sm text-white">{{ payout.dice }}</strong>
            <span class="mt-1 block text-xs leading-5 text-white/60">{{ payout.detail }}</span>
          </div>
          <span class="rounded-xl bg-amber-300/15 px-4 py-2 text-xl font-semibold text-amber-300">{{ payout.multiplier }}</span>
        </div>
        <div class="border-t border-amber-300/20 bg-amber-300/[0.06] p-4 text-sm leading-6 text-amber-100 sm:p-5">
          {{ t("products.games.rules.example_start") }} <strong class="text-amber-300">2×</strong> {{ t("products.games.rules.example_end") }}
        </div>
      </div>
    </div>
  </section>
</template>
