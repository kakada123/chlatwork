<script setup lang="ts">
import { STORY_DATE_LABEL, STORY_START_DATE } from "~/lib/our-story";
import { storyCalendar, toKhmerDigits } from "~/lib/our-story-motion";

defineProps<{ circled: boolean }>();

const calendar = storyCalendar(STORY_START_DATE);
// Derived from the existing label so the month heading can never disagree with the date.
const month = STORY_DATE_LABEL.replace(/^ថ្ងៃទី\s*\S+\s*/u, "");
const weekdays = ["អា", "ច", "អ", "ព", "ព្រ", "សុ", "ស"];
const cells = [
  ...Array.from({ length: calendar.leading }, () => 0),
  ...Array.from({ length: calendar.days }, (_, index) => index + 1),
];
</script>

<template>
  <div class="story-calendar" :class="{ 'story-calendar--circled': circled }">
    <div class="story-calendar-card" aria-hidden="true">
      <span class="story-calendar-rings"><i></i><i></i></span>
      <div class="story-calendar-page">
        <p class="story-calendar-month">{{ month }}</p>
        <div class="story-calendar-grid">
          <span
            v-for="(weekday, index) in weekdays"
            :key="`w${index}`"
            class="story-calendar-weekday"
            >{{ weekday }}</span
          >
          <span
            v-for="(day, index) in cells"
            :key="index"
            class="story-calendar-day"
            :class="{ 'story-calendar-day--start': day === calendar.day }"
            :style="{ '--d': index }"
          >
            {{ day ? toKhmerDigits(day) : "" }}
            <svg
              v-if="day === calendar.day"
              class="story-calendar-circle"
              viewBox="0 0 64 52"
            >
              <path
                pathLength="1"
                d="M10 27C7 11 50 3 56 21 61 39 17 50 9 32 6 22 24 9 43 12"
              />
            </svg>
          </span>
        </div>
      </div>
    </div>
    <time :datetime="STORY_START_DATE">{{ STORY_DATE_LABEL }}</time>
    <span class="story-timeline" aria-hidden="true"
      ><i></i><i></i><i></i
    ></span>
  </div>
</template>
