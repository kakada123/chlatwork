/** False on the server and until mounted, so both sides render the same markup. */
export function useReducedMotion() {
  const reduced = ref(false);
  let query: MediaQueryList | undefined;
  const read = () => { reduced.value = Boolean(query?.matches); };
  onMounted(() => {
    query = window.matchMedia("(prefers-reduced-motion: reduce)");
    read();
    query.addEventListener("change", read);
  });
  onBeforeUnmount(() => query?.removeEventListener("change", read));
  return reduced;
}
