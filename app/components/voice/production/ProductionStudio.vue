<script setup lang="ts">
import ProductionHome from "~/components/voice/production/ProductionHome.vue";
import ProductionWorkspace from "~/components/voice/production/ProductionWorkspace.vue";
import type { ProductionKind, Project } from "~/lib/voice-production/project";
import { listProjects } from "~/lib/voice-production/store";

const props = defineProps<{ owner: string; kind: ProductionKind; incoming?: File }>();
const emit = defineEmits<{ received: [] }>();
const current = shallowRef<Project>();
const home = ref<InstanceType<typeof ProductionHome>>();
// The open project is remembered for this tab, so a refresh returns to it instead of the list.
const REOPEN = "chlatwork-voice-production-open";
const slot = () => props.owner + ":" + props.kind;
function remember(id: string) {
  try {
    if (id) sessionStorage.setItem(REOPEN, JSON.stringify({ slot: slot(), id }));
    else sessionStorage.removeItem(REOPEN);
  } catch {
    // Blocked storage only costs the shortcut.
  }
}
function open(project: Project) {
  current.value = project;
  remember(project.id);
}
function close() {
  current.value = undefined;
  remember("");
}
onMounted(async () => {
  if (props.incoming) {
    await home.value?.importFile(props.incoming);
    emit("received");
    return;
  }
  try {
    const saved = JSON.parse(sessionStorage.getItem(REOPEN) ?? "null");
    if (saved?.slot !== slot()) return;
    const project = (await listProjects(props.owner)).find((entry) => entry.id === saved.id);
    if (project && !current.value) open(project);
  } catch {
    // The list below still offers every project.
  }
});
</script>

<template>
  <div class="vp">
    <ProductionWorkspace v-if="current" :key="current.id" :initial="current" @close="close" />
    <ProductionHome v-else ref="home" :owner="owner" :kind="kind" @open="open" />
  </div>
</template>

<!-- Shared by the parts of the workspace, so every name carries the vp- prefix instead of a scope. -->
<style>
.vp { min-width: 0; min-height: 0; height: 100%; }
.vp h2, .vp h3, .vp h4, .vp-heading { font-weight: 600; }
.vp h4 { margin-top: 0.5rem; font-size: 0.8125rem; }
.vp small, .vp-muted { color: var(--app-color-muted-text); font-size: 0.75rem; }
.vp-muted { line-height: 1.6; }
.vp-row { display: flex; align-items: center; gap: 0.4rem; min-width: 0; }
.vp-wrap { display: flex; flex-wrap: wrap; gap: 0.4rem; }
.vp-btn, .vp-icon { display: inline-flex; flex: none; align-items: center; justify-content: center; gap: 0.35rem; min-height: 2.25rem; border: 1px solid var(--app-color-border); border-radius: 0.6rem; padding: 0.3rem 0.75rem; font-weight: 600; cursor: pointer; }
.vp-btn { flex-shrink: 1; min-width: 0; }
.vp-icon { min-width: 2.25rem; border-color: transparent; padding: 0.3rem; }
.vp-btn:hover:not(:disabled), .vp-icon:hover:not(:disabled), .vp-pick:hover, .vp-card:hover, .vp-project:hover { background: var(--app-color-hover); }
.vp-btn.is-primary, .vp-btn.is-primary:hover:not(:disabled) { border-color: transparent; background: var(--app-color-brand); color: var(--app-color-on-brand); }
.vp-btn[aria-pressed="true"] { border-color: var(--app-color-accent); color: var(--app-color-accent); }
.vp button:disabled { opacity: 0.45; cursor: default; }
.vp .is-danger { color: var(--app-color-danger-text); }
.vp button:focus-visible, .vp input:focus-visible, .vp textarea:focus-visible { outline: 2px solid var(--app-color-focus-border); outline-offset: 1px; }
.vp-error, .vp-warning { font-size: 0.8125rem; overflow-wrap: anywhere; }
.vp-error { color: var(--app-color-danger-text); }
.vp-warning { color: var(--app-color-warning-text); }
.vp-tag { flex: none; margin-left: 0.25rem; border-radius: 999px; padding: 0.1rem 0.5rem; background: var(--app-color-accent-soft); color: var(--app-color-accent); font-size: 0.75rem; }
.vp-avatar { display: grid; flex: none; place-items: center; width: 1.9rem; height: 1.9rem; border-radius: 999px; background: var(--app-color-accent-soft); font-size: 1rem; line-height: 1; }

.vp-home { display: grid; align-content: start; gap: 1.25rem; height: 100%; padding: 0.5rem 0.1rem; overflow-y: auto; }
.vp-home section { display: grid; gap: 0.6rem; min-width: 0; }
.vp-cards { display: grid; gap: 0.6rem; grid-template-columns: repeat(auto-fill, minmax(min(100%, 15rem), 1fr)); }
.vp-card { display: flex; align-items: center; gap: 0.75rem; border: 1px solid var(--app-color-border); border-radius: 0.75rem; padding: 0.75rem; background: var(--app-color-card-bg); text-align: left; }
.vp-card b, .vp-card small, .vp-project b, .vp-project small { display: block; }
.vp-card-icon { font-size: 1.5rem; }
.vp-projects { display: grid; gap: 0.4rem; }
.vp-projects li { display: flex; align-items: center; gap: 0.4rem; min-width: 0; }
.vp-project { flex: 1; min-width: 0; border: 1px solid var(--app-color-border); border-radius: 0.6rem; padding: 0.55rem 0.8rem; background: var(--app-color-card-bg); text-align: left; }

.vp-workspace { display: grid; gap: 0.6rem; min-width: 0; height: 100%; min-height: 0; grid-template-rows: auto auto minmax(0, 1fr) auto; }
.vp-top { flex-wrap: wrap; }
.vp-quiet { min-width: 0; width: 100%; border: 1px solid transparent; border-radius: 0.5rem; padding: 0.3rem 0.4rem; background: transparent; color: inherit; }
.vp-quiet:hover { border-color: var(--app-color-border); }
/* The site boxes every dark field. These read as text until they are hovered or focused. */
html.dark .vp .vp-quiet:not(:hover, :focus) { border-color: transparent; background: transparent; }
html.dark .vp-line textarea { border-color: transparent; background: transparent; }
.vp-title { flex: 1 1 10rem; font-size: 1rem; font-weight: 600; }
.vp-saved { color: var(--app-color-muted-text); font-size: 0.75rem; }
.vp-saved.is-failed, .vp-saved.is-conflict { color: var(--app-color-danger-text); }
.vp-tabs { display: flex; gap: 0.25rem; border-bottom: 1px solid var(--app-color-border); }
.vp-tabs button { flex: 1; min-height: 2.5rem; border-bottom: 2px solid transparent; color: var(--app-color-muted-text); font-weight: 600; }
.vp-tabs button[aria-selected="true"] { border-color: var(--app-color-accent); color: var(--app-color-text); }

.vp-body { display: grid; gap: 0.6rem; min-width: 0; min-height: 0; }
.vp-side, .vp-script, .vp-inspector { min-width: 0; min-height: 0; border: 1px solid var(--app-color-border); border-radius: 0.75rem; padding: 0.6rem; background: var(--app-color-card-bg); }
.vp-side, .vp-inspector { display: grid; align-content: start; gap: 0.75rem; }
.vp-pick { display: flex; flex: 1; align-items: center; justify-content: space-between; gap: 0.5rem; width: 100%; min-width: 0; min-height: 2.25rem; border-radius: 0.5rem; padding: 0.25rem 0.5rem; }
.vp-scene.is-active, .vp-pick.is-active { border-radius: 0.5rem; background: var(--app-color-accent-soft); }
.vp-scene.is-active > .vp-pick { color: var(--app-color-accent); font-weight: 600; }
.vp-side .vp-tools { padding: 0 0.25rem 0.25rem; }
.vp-side .vp-tools .vp-icon { min-width: 1.9rem; min-height: 1.9rem; }
.vp-cast { border-top: 1px solid var(--app-color-border); padding-top: 0.5rem; }
.vp-cast .vp-row { justify-content: space-between; }

.vp-script { display: flex; flex-direction: column; gap: 0.5rem; align-items: flex-start; }
.vp-script > * { flex: none; }
.vp-lines { display: grid; gap: 0.4rem; width: 100%; }
.vp-lines > div { min-width: 0; }
.vp-line { border: 1px solid var(--app-color-border); border-left: 3px solid var(--app-color-border-strong); border-radius: 0.6rem; padding: 0.35rem 0.5rem; }
.vp-line.is-ready { border-left-color: var(--app-color-success-bar); }
.vp-line.is-outdated { border-left-color: var(--app-color-warning-bar); }
.vp-line.is-failed { border-left-color: var(--app-color-danger-bar); }
.vp-line.is-active { background: var(--app-color-accent-soft); }
.vp-line textarea { display: block; width: 100%; resize: none; overflow: hidden; border-radius: 0.4rem; padding: 0.15rem 0.4rem; background: transparent; color: inherit; line-height: 1.9; }
.vp-line > .vp-row { flex-wrap: wrap; }
.vp-line .vp-tools { gap: 0; margin-left: auto; }
.vp-line .vp-icon { min-width: 2rem; min-height: 2rem; }
.vp-grip { display: inline-flex; align-items: center; gap: 0.1rem; min-height: 2rem; border-radius: 0.4rem; color: var(--app-color-muted-text); font-size: 0.75rem; cursor: grab; touch-action: none; }
.vp-speaker { flex: 0 1 11rem; }
.vp .vp-speaker .modern-select { min-height: 2.1rem; }
.vp .vp-speaker .modern-select-trigger { min-height: 2.1rem; border-color: transparent; padding: 0.2rem 0.5rem; background: transparent; }
.vp-state { color: var(--app-color-muted-text); font-size: 0.75rem; font-variant-numeric: tabular-nums; }
.is-outdated > .vp-row .vp-state { color: var(--app-color-warning-text); }
.is-failed > .vp-row .vp-state { color: var(--app-color-danger-text); }
.vp-empty { display: grid; justify-items: center; gap: 0.75rem; width: 100%; padding: 2.5rem 1rem; text-align: center; }

.vp-form { display: grid; gap: 0.75rem; min-width: 0; align-content: start; }
.vp-form label > span:first-child { display: block; margin-bottom: 0.25rem; color: var(--app-color-muted-text); font-size: 0.8125rem; font-weight: 500; }
.vp-form label:has(> input[type="checkbox"]) > span { margin: 0; color: inherit; font-size: inherit; }
.vp-form input:not([type="range"], [type="checkbox"], [type="search"]), .vp-source { width: 100%; min-width: 0; min-height: 2.5rem; border: 1px solid var(--app-color-border); border-radius: 0.6rem; padding: 0.45rem 0.65rem; background: var(--app-color-control-bg); color: inherit; }
.vp-form input[aria-invalid="true"] { border-color: var(--app-color-danger-bar); }
.vp-form input[type="range"] { width: 100%; accent-color: var(--app-color-accent); }
.vp-pair { display: grid; gap: 0.6rem; grid-template-columns: repeat(auto-fit, minmax(min(100%, 7.5rem), 1fr)); align-items: end; }
.vp summary { min-height: 2rem; font-weight: 600; cursor: pointer; }
.vp-takes { display: grid; gap: 0.25rem; }
.vp-takes li { display: flex; flex-wrap: wrap; align-items: center; gap: 0.35rem; border-radius: 0.5rem; padding: 0.15rem 0.25rem; }
.vp-takes li.is-active { background: var(--app-color-accent-soft); }
.vp-note { flex-basis: 100%; overflow-wrap: anywhere; }

.vp-bar { display: grid; gap: 0.5rem; min-width: 0; border: 1px solid var(--app-color-border); border-radius: 0.75rem; padding: 0.6rem 0.8rem; background: var(--app-color-card-bg); }
.vp-bar progress { width: 100%; height: 0.35rem; accent-color: var(--app-color-accent); }
.vp-timeline { display: flex; align-items: center; gap: 0.6rem; min-width: 0; }
.vp-timeline ol { display: flex; flex: 1; gap: 2px; min-width: 0; overflow-x: auto; padding: 2px; scrollbar-width: thin; }
.vp-timeline li { flex: none; }
.vp-clip { position: relative; display: block; height: 2.25rem; overflow: hidden; border: 1px solid var(--clip); border-radius: 0.35rem; }
.vp-clip::before { content: ""; position: absolute; inset: 0; background: var(--clip); opacity: 0.16; }
.vp-clip.is-active { box-shadow: 0 0 0 2px var(--app-color-focus-border); }
.vp-clip.is-missing { border-style: dashed; opacity: 0.6; }
.vp-clip svg { position: absolute; inset: 0; width: 100%; height: 100%; fill: var(--app-color-text); opacity: 0.55; }
.vp-played { position: absolute; inset: 0 auto 0 0; background: var(--clip); opacity: 0.4; }
.vp-clip-number { position: absolute; top: 0; left: 0.25rem; font-size: 0.625rem; font-weight: 600; }

.vp-sound { display: grid; gap: 0.4rem; width: 100%; border-bottom: 1px solid var(--app-color-border); padding-bottom: 0.5rem; }
.vp-sound-head { flex-wrap: wrap; }
.vp-sound-head .vp-btn, .vp-sound-head .vp-icon { min-height: 2rem; padding: 0.2rem 0.55rem; }
.vp-sound-mode { flex: 0 1 8.5rem; }
.vp .vp-sound-mode .modern-select, .vp .vp-sound-mode .modern-select-trigger { min-height: 2rem; padding-block: 0.15rem; }
.vp-cue { display: flex; align-items: center; max-width: 100%; border: 1px solid var(--app-color-border); border-radius: 999px; }
.vp-cue.is-active { border-color: var(--app-color-accent); background: var(--app-color-accent-soft); }
.vp-cue.is-proposed { border-style: dashed; }
.vp-cue.is-failed small { color: var(--app-color-danger-text); }
.vp-cue.is-outdated small, .vp-cue.is-missing small { color: var(--app-color-warning-text); }
.vp-cue-pick { display: flex; align-items: center; gap: 0.35rem; min-width: 0; min-height: 2rem; border-radius: 999px; padding: 0.15rem 0.65rem; font-size: 0.8125rem; }
.vp-cue .vp-icon { min-width: 1.75rem; min-height: 1.75rem; border-radius: 999px; }
.vp-form .vp-source.vp-prompt { min-height: 4.5rem !important; }
.vp-mixer { display: grid; grid-template-columns: auto minmax(0, 1fr); gap: 0.5rem; min-width: 0; font-size: 0.75rem; }
.vp-mixer-names { display: grid; grid-auto-rows: 1.6rem; align-items: center; gap: 2px; color: var(--app-color-muted-text); }
.vp-mixer-lanes { min-width: 0; overflow-x: auto; scrollbar-width: thin; }
.vp-mixer-lanes > div { position: relative; display: grid; grid-auto-rows: 1.6rem; gap: 2px; min-width: 100%; }
.vp-mixer-ruler { position: relative; color: var(--app-color-muted-text); font-size: 0.625rem; font-variant-numeric: tabular-nums; }
.vp-mixer-ruler span { position: absolute; top: 0.25rem; border-left: 1px solid var(--app-color-border); padding-left: 0.2rem; }
.vp-lane { position: relative; border-radius: 0.3rem; background: var(--app-color-control-bg); }
.vp-lane .vp-clip { position: absolute; top: 0; height: 100%; }
.vp-lane .vp-clip.is-cue { cursor: grab; touch-action: none; }
.vp-lane .vp-clip-number { right: 0.2rem; overflow: hidden; font-weight: 500; text-overflow: ellipsis; white-space: nowrap; }
.vp-playhead { position: absolute; top: 0; bottom: 0; width: 2px; background: var(--app-color-accent); pointer-events: none; }
.vp-assets, .vp-plan { display: grid; gap: 0.25rem; }
.vp-assets li, .vp-plan li { display: flex; align-items: center; gap: 0.4rem; min-width: 0; border-radius: 0.5rem; padding: 0.15rem 0.25rem; }
.vp-assets li:hover, .vp-plan li:hover { background: var(--app-color-hover); }
.vp-asset-main { flex: 1 1 12rem; min-width: 0; }
.vp-asset-main small { display: block; padding-left: 0.4rem; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.vp-asset-wave { flex: none; width: 6rem; height: 1.75rem; fill: var(--app-color-text); opacity: 0.5; }
.vp-form .vp-asset-collection { flex: 0 1 7rem; width: 7rem; }
.vp-form input.vp-quiet { min-height: 2rem; border-color: transparent; padding: 0.2rem 0.4rem; background: transparent; }
.vp-form input.vp-quiet:hover, .vp-form input.vp-quiet:focus { border-color: var(--app-color-border); }
.vp-plan li.is-proposed { border-left: 3px dashed var(--app-color-border-strong); }
.vp-plan-kept { width: 1rem; color: var(--app-color-success-bar); text-align: center; }
.vp-estimate { border: 1px solid var(--app-color-border); border-radius: 0.6rem; padding: 0.5rem 0.7rem; background: var(--app-color-accent-soft); font-size: 0.8125rem; }
.vp-make { border: 1px solid var(--app-color-border); border-radius: 0.6rem; padding: 0.3rem 0.7rem; }
@media (max-width: 639px) {
  .vp-asset-wave, .vp-form .vp-asset-collection { display: none; }
  .vp-assets li { flex-wrap: wrap; }
}

.vp-dialog { width: min(60rem, calc(100vw - 1.5rem)); max-height: calc(100dvh - 1.5rem); margin: auto; border: 1px solid var(--app-color-border); border-radius: 1rem; padding: 1rem; background: var(--app-color-card-bg); color: var(--app-color-text); }
.vp-dialog[open] { display: flex; flex-direction: column; gap: 0.75rem; }
.vp-dialog.is-small { width: min(34rem, calc(100vw - 1.5rem)); }
.vp-dialog::backdrop { background: rgb(0 0 0 / 0.55); }
.vp-dialog-body { min-height: 0; overflow-y: auto; padding: 2px; }
.vp-dialog footer { flex-wrap: wrap; }
.vp-import { display: grid; gap: 1rem; }
.vp-source { min-height: 14rem !important; line-height: 1.9; resize: vertical; }
.vp-casting { display: grid; gap: 0.4rem; }
.vp-casting li { display: grid; align-items: center; gap: 0.5rem; grid-template-columns: minmax(0, 2fr) minmax(0, 3fr) auto; }
.vp-check { padding: 0.15rem 0; line-height: 1.8; overflow-wrap: anywhere; }

@media (min-width: 1024px) {
  .vp-workspace { grid-template-rows: auto minmax(0, 1fr) auto; }
  .vp-panes { display: none; }
  .vp-body { grid-template-columns: 13.5rem minmax(0, 1fr) 19rem; }
  .vp-side, .vp-script, .vp-inspector { overflow-y: auto; overscroll-behavior: contain; }
  .vp-import:has(> :nth-child(2)) { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}
@media (max-width: 1023px) {
  .vp-body[data-pane="scenes"] > :not(.vp-side),
  .vp-body[data-pane="script"] > :not(.vp-script),
  .vp-body[data-pane="settings"] > :not(.vp-inspector) { display: none; }
  .vp-bar { position: sticky; bottom: 0.5rem; z-index: 10; }
  .vp-btn, .vp-icon { min-height: 2.75rem; }
}
/* Sit above the site's floating bottom navigation. */
@media (max-width: 639px) {
  .vp-bar { bottom: calc(5.25rem + env(safe-area-inset-bottom)); gap: 0.25rem; padding: 0.4rem 0.6rem; }
  /* The bar stays over the script, so it keeps to three short rows. */
  .vp-bar > .vp-muted { display: none; }
  .vp-bar .voice-player .voice-player-actions { min-width: 0; flex-wrap: nowrap; overflow-x: auto; scrollbar-width: none; }
  .vp-bar .voice-player .voice-player-actions .vp-btn { flex: none; }
  .vp-bar .voice-player .voice-player-actions .is-primary { order: -1; }
}
</style>
