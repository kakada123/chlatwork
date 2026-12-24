<template>
  <main class="christmas">
    <ClientOnly><LazyChristmasExperience /></ClientOnly>
  </main>
</template>

<script setup lang="ts">
// A private gift: opened from its link only, so it is in no list, menu or sitemap.
definePageMeta({ layout: false, blankCanvas: true, localOnly: true, pageTransition: false, ownSnow: true });

const title = "Merry Christmas, O Neth ❤️";
const description = "A little Christmas surprise from B Kakada.";
const shareImage = "https://chlatwork.com/images/love/merry-christmas-share.jpg?v=1";
const robots = "noindex, nofollow, noarchive";

useSeoMeta({ title, description, robots, ogTitle: title, ogDescription: description, ogImage: shareImage, twitterTitle: title, twitterDescription: description, twitterImage: shareImage });
useHead({
  title,
  titleTemplate: null,
  htmlAttrs: { style: "background:#050a1e" },
  bodyAttrs: { style: "background:#050a1e" },
  meta: [
    { name: "robots", content: robots, tagPriority: 100 },
    { name: "theme-color", content: "#050a1e", tagPriority: 100 },
    { name: "description", content: description, tagPriority: 100 },
    { property: "og:title", content: title, tagPriority: 100 },
    { property: "og:description", content: description, tagPriority: 100 },
    { property: "og:image", content: shareImage, tagPriority: 100 },
    { property: "og:image:alt", content: "A snowy village on Christmas night, with a couple beside a glowing tree", tagPriority: 100 },
    { property: "og:image:width", content: "1200", tagPriority: 100 },
    { property: "og:image:height", content: "630", tagPriority: 100 },
    { name: "twitter:image", content: shareImage, tagPriority: 100 },
  ],
});
</script>

<style>
/* These letters are used on this page only, so they load with it. */
@font-face { font-family: "Great Vibes"; src: url("~/assets/fonts/christmas/GreatVibes-latin.woff2") format("woff2"); font-display: swap; }
@font-face { font-family: "Cormorant Garamond"; src: url("~/assets/fonts/christmas/CormorantGaramond-latin.woff2") format("woff2"); font-weight: 500; font-display: swap; }
</style>

<style scoped>
.christmas { position: fixed; z-index: 1; inset: 0; width: 100%; height: 100vh; height: 100dvh; overflow: hidden; background: linear-gradient(#050a1e, #14234f 62%, #2c3768); user-select: none; -webkit-user-select: none; }
</style>
