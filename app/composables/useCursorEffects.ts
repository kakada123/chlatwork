/** Whether to load the pointer effects: only for a mouse, with motion allowed, on pages that wear ChlatWork's look. */
export function useCursorEffects() {
  const route = useRoute();
  const supported = ref(false);
  const queries: MediaQueryList[] = [];
  const update = () => { supported.value = queries.every((query) => query.matches); };

  onMounted(() => {
    queries.push(
      window.matchMedia("(hover: hover) and (pointer: fine)"),
      window.matchMedia("(prefers-reduced-motion: no-preference)"),
    );
    queries.forEach((query) => query.addEventListener("change", update));
    update();
  });
  onBeforeUnmount(() => queries.forEach((query) => query.removeEventListener("change", update)));

  return computed(() => supported.value && route.meta.blankCanvas !== true && route.meta.momentEditor !== true);
}
