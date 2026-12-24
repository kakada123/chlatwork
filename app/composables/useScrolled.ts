/** True once the page has moved: headers use it to gain their border and blur only when content passes under them. */
export function useScrolled(offset = 4) {
  const scrolled = ref(false);
  const update = () => { scrolled.value = window.scrollY > offset; };

  onMounted(() => {
    update();
    window.addEventListener("scroll", update, { passive: true });
  });
  onBeforeUnmount(() => window.removeEventListener("scroll", update));

  return scrolled;
}
