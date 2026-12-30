import { useLanguage } from "~/composables/useLanguage";
import { voiceLimits } from "~/composables/useVoiceSettings";
import {
  characterName,
  characterVoice,
  emptyLibrary,
  libraryLimits,
  parseLibrary,
  touchRecent,
  voiceCharacters,
  type CharacterLibrary,
  type VoiceCharacter,
} from "~/lib/voice-characters";

import type { VoiceActor } from "../../api/src/text-to-voice/studio-contract";

const STORAGE_KEY = "chlatwork-voice-characters";

// The actor contract has no character field, so the choice is remembered beside the actor
// instead of on it. Every picker showing that actor then agrees, and saved projects are unchanged.
const choices = reactive(new WeakMap<VoiceActor, string>());

/** The original characters plus this device's favourites, recently used and own characters. */
export function useVoiceCharacters() {
  const { isKhmer } = useLanguage();
  const library = useState<CharacterLibrary>("voice-characters", emptyLibrary);

  function read() {
    try {
      return parseLibrary(window.localStorage.getItem(STORAGE_KEY), voiceLimits);
    } catch {
      return library.value;
    }
  }

  function update(change: (current: CharacterLibrary) => CharacterLibrary) {
    // Read again first, so the other editor or a second tab cannot erase what this one saved.
    library.value = change(read());
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(library.value));
    } catch {
      // Private browsing can block storage. The choice still lasts for this visit.
    }
  }

  return {
    library,
    choiceFor: (voice: VoiceActor) => choices.get(toRaw(voice)) ?? "",
    choose: (voice: VoiceActor, id: string) => choices.set(toRaw(voice), id),
    // A user's own characters lead, because they made them to use them.
    characters: computed(() => [...library.value.custom, ...voiceCharacters]),
    canAddCustom: computed(() => library.value.custom.length < libraryLimits.custom),
    nameOf: (character: VoiceCharacter) => characterName(character, isKhmer.value),
    voiceOf: (character: VoiceCharacter) => characterVoice(character, isKhmer.value),
    load: () => {
      library.value = read();
    },
    toggleFavorite: (id: string) =>
      update((current) => ({
        ...current,
        favorites: current.favorites.includes(id)
          ? current.favorites.filter((other) => other !== id)
          : [...current.favorites, id],
      })),
    markRecent: (id: string) =>
      update((current) => ({ ...current, recent: touchRecent(current.recent, id) })),
    addCustom: (character: VoiceCharacter) =>
      update((current) => ({
        ...current,
        custom: [character, ...current.custom].slice(0, libraryLimits.custom),
      })),
    replaceCustom: (character: VoiceCharacter) =>
      update((current) => ({
        ...current,
        custom: current.custom.map((other) =>
          other.id === character.id ? character : other,
        ),
      })),
    removeCustom: (id: string) =>
      update((current) => ({
        favorites: current.favorites.filter((other) => other !== id),
        recent: current.recent.filter((other) => other !== id),
        custom: current.custom.filter((character) => character.id !== id),
      })),
  };
}
