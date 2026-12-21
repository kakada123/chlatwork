import vue from "@vitejs/plugin-vue";
import tailwind from "tailwindcss";
export default {
  base: "./",
  plugins: [vue()],
  cacheDir: "../.tmp/news-vite",
  css: {
    postcss: {
      plugins: [tailwind({ content: ["./src/*.vue"], darkMode: "class" })],
    },
  },
};
