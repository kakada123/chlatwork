import type { InjectionKey } from "vue";

/** Opens the local story editor at a field group, such as `memory-garden`. */
export type StoryEditorOpener = (section: string) => void;

const key: InjectionKey<StoryEditorOpener> = Symbol("story-editor");

export function provideStoryEditor(open: StoryEditorOpener) {
  provide(key, open);
}

/** Undefined outside local development, so edit shortcuts never render for her. */
export function useStoryEditor() {
  return inject(key, undefined);
}
