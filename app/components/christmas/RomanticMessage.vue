<template>
  <div class="words" lang="km">
    <!-- The wording is Kakada's own. Keep every line exactly as written. -->
    <section class="message opening" :class="state(0)" :aria-hidden="hidden(0)">
      <p class="line script" :class="on(0, 0)" lang="en">Our First Christmas</p>
    </section>

    <section class="message dated" :class="state(1)" :aria-hidden="hidden(1)">
      <p class="line date" :class="on(1, 0)" lang="en"><span>27</span> <span>May</span> <span>2026</span></p>
      <p class="line khmer" :class="on(1, 1)">ថ្ងៃដែលយើងបានជួបគ្នា<br>ហើយឥឡូវនេះ យើងនៅទីនេះ។</p>
    </section>

    <section class="message dated aside" :class="state(2)" :aria-hidden="hidden(2)">
      <p class="line date" :class="on(2, 0)" lang="en"><span>25</span> <span>December</span> <span>2026</span></p>
      <p class="line khmer" :class="on(2, 1)">Christmas ដំបូងរបស់យើង។ 🎄</p>
    </section>

    <section class="message always" :class="state(3)" :aria-hidden="hidden(3)">
      <p class="line khmer" :class="on(3, 0)">បងមិនដឹងថាយើងនឹងបានឆ្លងកាត់<br>Christmas ជាមួយគ្នាប៉ុន្មានដងទេ</p>
      <p class="line khmer" :class="on(3, 1)">តែបើឲ្យបងជ្រើសរើស</p>
      <p class="line khmer" :class="on(3, 2)">បងចង់ឲ្យគ្រប់ Christmas<br>ដែលនៅសល់ក្នុងជីវិតបង</p>
      <p class="line khmer promise" :class="on(3, 3)">សុទ្ធតែមានអូន។ ❤️</p>
    </section>

    <section class="message greeting" :class="state(4)" :aria-hidden="hidden(4)" lang="en">
      <p class="line script merry" :class="on(4, 0)">Merry Christmas,</p>
      <p class="line script name" :class="on(4, 1)">O Neth <span class="heart">❤️</span></p>
      <p class="line khmer beloved" :class="on(4, 2)" lang="km">ពៅមាស ប្រពន្ធរបស់ប្ដី</p>
      <p class="line script signature" :class="on(4, 3)">Forever your B Kakada.</p>
    </section>
  </div>
</template>

<script setup lang="ts">
/** For each message: how many of its lines are showing, or -1 once it has left. */
const props = defineProps<{ progress: number[] }>();
const state = (message: number) => ({ "is-gone": props.progress[message] === -1 });
const hidden = (message: number) => (props.progress[message]! > 0 ? undefined : "true");
const on = (message: number, line: number) => ({ "is-on": props.progress[message]! > line });
</script>

<style scoped>
.words { position: absolute; inset: 0; pointer-events: none; color: #fffaf0; text-align: center; }
.message {
  position: absolute;
  top: calc(max(env(safe-area-inset-top), 12px) + clamp(48px, 9dvh, 104px));
  left: max(env(safe-area-inset-left), 18px);
  right: max(env(safe-area-inset-right), 18px);
  transition: opacity 1.1s ease, filter 1.1s ease;
}
/* A soft pool of night keeps the words readable over snow and stars. */
.message::before {
  position: absolute;
  z-index: -1;
  inset: -18% -6%;
  content: "";
  background: radial-gradient(closest-side, rgb(4 8 26 / 46%), rgb(4 8 26 / 22%) 60%, transparent);
  opacity: 0;
  transition: opacity 1.6s ease;
}
.message:has(.is-on)::before { opacity: 1; }
.message.is-gone { opacity: 0; filter: blur(5px); }
.line {
  margin: 0;
  opacity: 0;
  filter: blur(9px);
  transform: translateY(16px);
}
/* Only arriving is animated: a replay clears the old words at once. */
.line.is-on {
  opacity: 1;
  filter: blur(0);
  transform: none;
  transition: opacity 1.7s ease, filter 1.7s ease, transform 2.1s cubic-bezier(.2, .7, .2, 1);
}
.message.is-gone .line { opacity: 1; filter: none; transform: none; }
.script { font-family: "Great Vibes", "Snell Roundhand", cursive; font-weight: 400; line-height: 1.25; }
.khmer {
  font-family: "Google Sans", "Noto Sans Khmer", "Khmer OS", sans-serif;
  font-size: clamp(17px, min(4.9vw, 2.75dvh), 28px);
  font-weight: 500;
  line-height: 1.8;
  letter-spacing: 0;
  text-shadow: 0 1px 14px rgb(3 6 22 / 85%), 0 0 26px rgb(255 190 110 / 28%);
}
.opening { top: 17dvh; }
.opening .script {
  color: #ffedc9;
  font-size: clamp(42px, min(13vw, 10dvh), 104px);
  text-shadow: 0 0 22px rgb(255 200 116 / 62%), 0 0 70px rgb(255 176 84 / 38%);
}
.date {
  color: #ffe7bd;
  font-family: "Cormorant Garamond", Georgia, serif;
  font-size: clamp(36px, min(10.4vw, 7.6dvh), 74px);
  font-weight: 500;
  font-variant-numeric: lining-nums;
  line-height: 1.15;
  text-shadow: 0 0 20px rgb(255 194 104 / 55%), 0 2px 12px rgb(3 6 22 / 70%);
}
.date span { display: inline-block; opacity: 0; transform: translateY(.32em); }
.date.is-on span { opacity: 1; transform: none; transition: opacity 1.2s ease, transform 1.5s cubic-bezier(.2, .7, .2, 1); }
.date.is-on span:nth-child(2) { transition-delay: .32s; }
.date.is-on span:nth-child(3) { transition-delay: .64s; }
.message.is-gone .date span { opacity: 1; transform: none; }
.dated .khmer { margin-top: clamp(4px, 1dvh, 12px); }
.always { top: calc(max(env(safe-area-inset-top), 12px) + clamp(30px, 6dvh, 72px)); }
.always .line + .line { margin-top: clamp(6px, 1.5dvh, 18px); }
.always .promise {
  color: #ffe9c4;
  font-size: clamp(22px, min(6.8vw, 3.8dvh), 40px);
  font-weight: 600;
  text-shadow: 0 1px 14px rgb(3 6 22 / 80%), 0 0 30px rgb(255 176 96 / 66%);
}
.greeting { top: calc(max(env(safe-area-inset-top), 12px) + clamp(34px, 6.4dvh, 78px)); }
.merry { color: #fff3dc; font-size: clamp(34px, min(10.6vw, 6.4dvh), 66px); text-shadow: 0 0 22px rgb(255 198 112 / 52%), 0 2px 12px rgb(3 6 22 / 70%); }
.name {
  color: #ffdf9f;
  font-size: clamp(66px, min(21vw, 13dvh), 138px);
  line-height: 1.12;
  word-spacing: .14em;
  text-shadow: 0 0 26px rgb(255 190 92 / 72%), 0 0 90px rgb(255 160 70 / 46%), 0 3px 14px rgb(3 6 22 / 60%);
}
.heart { display: inline-block; margin-left: -.06em; font-size: .4em; vertical-align: .3em; animation: beat 2.6s ease-in-out infinite; }
.beloved { color: #ffd9dc; font-size: clamp(18px, min(5.4vw, 3dvh), 30px); line-height: 1.7; }
/* The signature is uncovered from left to right, as a pen would leave it. */
.signature {
  display: inline-block;
  padding: .1em .35em;
  color: #ffe9ea;
  font-size: clamp(25px, min(7.6vw, 4.5dvh), 46px);
  text-shadow: 0 0 18px rgb(255 176 176 / 45%), 0 2px 10px rgb(3 6 22 / 75%);
  -webkit-mask: linear-gradient(90deg, #000 46%, transparent 54%) 100% 0 / 220% 100% no-repeat;
  mask: linear-gradient(90deg, #000 46%, transparent 54%) 100% 0 / 220% 100% no-repeat;
}
.signature.is-on {
  filter: none;
  -webkit-mask-position: 0 0;
  mask-position: 0 0;
  transition: opacity .3s ease, transform .3s ease, -webkit-mask-position 2.9s cubic-bezier(.45, .1, .4, 1), mask-position 2.9s cubic-bezier(.45, .1, .4, 1);
}
@keyframes beat { 0%, 60%, 100% { transform: scale(1); } 15% { transform: scale(1.13); } 30% { transform: scale(1.02); } }
@media (min-aspect-ratio: 9/10) {
  /* On a wide screen the tree stands on the right, so its date moves clear of the star. */
  .aside { right: 36%; }
}
@media (min-aspect-ratio: 9/10) and (max-height: 560px) {
  /* A phone on its side has no room above the couple, so the words stand beside them. */
  .always, .greeting { right: 56%; }
}
@media (prefers-reduced-motion: reduce) {
  .line, .date span { filter: none; transform: none; }
  .heart { animation: none; }
}
</style>
