// Starting points. A template only fills in text and casting, so opening one never makes a request.
import { characterVoice, voiceCharacters, type Localized } from "../voice-characters.ts";
import {
  createChapter,
  createLine,
  createMember,
  createProject,
  createScene,
  type DialogueLine,
  type ProductionKind,
  type Project,
} from "./project.ts";

type Speaker = readonly [name: string, character: string];
type TemplateLine = readonly [
  speaker: number,
  text: string,
  details?: Partial<Pick<DialogueLine, "emotion" | "delivery" | "pauseBeforeMs" | "pauseAfterMs" | "event" | "eventKey">> & {
    /** Offsets to the lines that may follow, so a branching example is wired up from the start. */
    next?: readonly number[];
  },
];
export interface ProductionTemplate {
  id: string;
  kind: ProductionKind;
  icon: string;
  name: Localized;
  about: Localized;
  cast: readonly Speaker[];
  scenes: readonly (readonly [title: string, lines: readonly TemplateLine[]])[];
}

export const productionTemplates: readonly ProductionTemplate[] = [
  {
    id: "khmer-story",
    kind: "story",
    icon: "📖",
    name: ["Animated Khmer story", "រឿងនិទានខ្មែរមានចលនា"],
    about: ["Folk tale with a narrator", "រឿងព្រេងមានអ្នកនិទាន"],
    cast: [["យាយផល", "yeay-phal"], ["ទន្សាយ", "tuy"], ["ខ្លា", "pu-jorm"]],
    scenes: [
      ["មាត់ព្រៃ", [
        [0, "កាលពីព្រេងនាយ មានទន្សាយមួយ រស់នៅក្បែរមាត់ព្រៃ។", { pauseAfterMs: 400 }],
        [2, "ទន្សាយអើយ! ថ្ងៃនេះ ឯងរត់មិនរួចទេ។", { emotion: "angry" }],
        [1, "លោកខ្លា! ចាំបន្តិចសិន ខ្ញុំមានរឿងសំខាន់ចង់ប្រាប់។", { emotion: "nervous" }],
      ]],
      ["ល្បិចទន្សាយ", [
        [0, "ទន្សាយគិតមួយភ្លែត រួចក៏ញញឹម។"],
        [1, "នៅក្នុងអណ្ដូងនោះ មានខ្លាមួយទៀត ខ្លាំងជាងលោកទៅទៀត!", { emotion: "mysterious" }],
        [2, "អ្វី! នៅឯណា?", { emotion: "angry" }],
      ]],
    ],
  },
  {
    id: "horror-game",
    kind: "game",
    icon: "🚪",
    name: ["Horror game", "ហ្គេមរន្ធត់"],
    about: ["Cutscene, choice and two endings", "ឈុតរឿង ជម្រើស និងលទ្ធផលពីរ"],
    cast: [["ពូសៅ", "pu-jorm"], ["តួឯក", "rotha"], ["សំឡេងខ្សឹប", "chantha"]],
    scenes: [
      ["បញ្ជរទទួលភ្ញៀវ", [
        [0, "ឯងមករកបន្ទប់ជួលមែនទេ?", { event: "cutscene", eventKey: "lobby.enter", next: [1] }],
        [1, "បាទពូ! នៅមានបន្ទប់ទំនេរទេ?", { next: [1] }],
        [0, "មាន... តែបន្ទប់លេខ ១៣។", { emotion: "mysterious", pauseBeforeMs: 500 }],
      ]],
      ["ច្រករបៀង", [
        [2, "កុំបើកទ្វារ...", { emotion: "whispering", event: "choice", eventKey: "door.choice", next: [1, 2] }],
        [1, "ខ្ញុំរួចខ្លួនហើយ!", { emotion: "excited", event: "success", eventKey: "door.leave" }],
        [1, "អត់ទេ! ចេញឱ្យឆ្ងាយពីខ្ញុំ!", { emotion: "terrified", event: "failure", eventKey: "door.open" }],
      ]],
    ],
  },
  {
    id: "kids-cartoon",
    kind: "story",
    icon: "🐣",
    name: ["Children's cartoon", "តុក្កតាកុមារ"],
    about: ["A small lesson with friends", "មេរៀនតូចមួយជាមួយមិត្តៗ"],
    cast: [["អ្នកគ្រូដាណា", "dana"], ["មីមី", "mimi"], ["ទុយ", "tuy"]],
    scenes: [
      ["រៀនរាប់លេខ", [
        [0, "សួស្តីក្មួយៗ! ថ្ងៃនេះ យើងរៀនរាប់លេខទាំងអស់គ្នា។"],
        [1, "ខ្ញុំចេះ! មួយ ពីរ បី!", { emotion: "excited" }],
        [2, "បួន ប្រាំ... បន្ទាប់មកលេខប៉ុន្មាន?", { emotion: "nervous" }],
        [0, "ពូកែណាស់! បន្ទាប់ពីប្រាំ គឺប្រាំមួយ។", { emotion: "happy" }],
      ]],
    ],
  },
  {
    id: "short-video",
    kind: "story",
    icon: "🎬",
    name: ["Narrated short video", "វីដេអូខ្លីមានអ្នកអាន"],
    about: ["Hook, story and closing line", "ទាក់ទាញ សាច់រឿង និងបញ្ចប់"],
    cast: [["សុខា", "sokha"]],
    scenes: [
      ["វីដេអូ", [
        [0, "តើអ្នកធ្លាប់ឆ្ងល់ទេ ថាហេតុអ្វីមេឃមានពណ៌ខៀវ?", { pauseAfterMs: 300 }],
        [0, "ពន្លឺព្រះអាទិត្យមានពណ៌ច្រើន ហើយពណ៌ខៀវរាយប៉ាយក្នុងខ្យល់ខ្លាំងជាងគេ។"],
        [0, "ចុចតាមដាន ដើម្បីស្ដាប់រឿងថ្មីៗទៀត។", { emotion: "happy" }],
      ]],
    ],
  },
  {
    id: "podcast-interview",
    kind: "podcast",
    icon: "🎧",
    name: ["Podcast interview", "សម្ភាសន៍ផតខាស្ត"],
    about: ["Host and guest", "ពិធីករ និងភ្ញៀវ"],
    cast: [["រដ្ឋា", "rotha"], ["ស្រីល័ក្ខ", "sreyleak"]],
    scenes: [
      ["សេចក្ដីផ្ដើម", [
        [0, "សួស្តីបងប្អូនទាំងអស់គ្នា! ថ្ងៃនេះ យើងមានភ្ញៀវពិសេសម្នាក់។"],
        [1, "អរគុណដែលបានអញ្ជើញ។ ខ្ញុំរីករាយណាស់ដែលបានមក។"],
      ]],
      ["សំណួរ", [
        [0, "តើអ្នកចាប់ផ្ដើមការងារនេះដោយរបៀបណា?"],
        [1, "ដំបូងឡើយ ខ្ញុំគ្រាន់តែធ្វើលេងនៅផ្ទះប៉ុណ្ណោះ។", { delivery: "Light laugh" }],
      ]],
    ],
  },
  {
    id: "npc-dialogue",
    kind: "game",
    icon: "🎮",
    name: ["NPC dialogue", "សន្ទនា NPC"],
    about: ["Quest giver with outcomes", "អ្នកឱ្យបេសកកម្ម និងលទ្ធផល"],
    cast: [["មីងថា", "ming-tha"], ["អ្នកលេង", "vichet"]],
    scenes: [
      ["ផ្សារភូមិ", [
        [0, "ក្មួយអើយ! ជួយរកកន្ត្រករបស់មីងផងបានទេ?", { eventKey: "quest.basket.offer", event: "choice", next: [1, 2] }],
        [1, "បាទមីង ខ្ញុំជួយរកឱ្យ។", { event: "reaction", eventKey: "quest.basket.accept" }],
        [1, "សុំទោសមីង ឥឡូវខ្ញុំរវល់។", { event: "reaction", eventKey: "quest.basket.decline" }],
        [0, "អរគុណណាស់ក្មួយ! នេះរង្វាន់របស់ក្មួយ។", { emotion: "happy", event: "success", eventKey: "quest.basket.done" }],
        [0, "នៅរកមិនឃើញទៀតឬ?", { emotion: "sad", event: "failure", eventKey: "quest.basket.failed" }],
      ]],
    ],
  },
];

export function fromTemplate(template: ProductionTemplate, owner: string, khmer: boolean): Project {
  const project = createProject(owner, template.kind, template.name[khmer ? 1 : 0]);
  project.cast = template.cast.map(([name, id]) => {
    const character = voiceCharacters.find((entry) => entry.id === id)!;
    return createMember({ ...characterVoice(character, khmer), name, avatar: character.avatar });
  });
  const scenes = template.scenes.map(([title, rows]) => {
    const scene = createScene(title);
    for (const [speaker, text, { next: _next, ...details } = {}] of rows)
      scene.lines.push(createLine(project, project.cast[speaker]!.id, { text, ...details }));
    rows.forEach(([, , details], i) => {
      scene.lines[i]!.next = (details?.next ?? []).map((offset) => scene.lines[i + offset]!.dialogueId);
    });
    return scene;
  });
  project.chapters = [createChapter(khmer ? "ជំពូកទី ១" : "Chapter 1", scenes)];
  return project;
}

export function blankProject(owner: string, kind: ProductionKind, khmer: boolean): Project {
  const project = createProject(owner, kind, khmer ? "គម្រោងថ្មី" : "New project");
  const character = voiceCharacters[0]!;
  project.cast = [createMember({ ...characterVoice(character, khmer), avatar: character.avatar })];
  project.chapters = [createChapter(khmer ? "ជំពូកទី ១" : "Chapter 1", [createScene(khmer ? "ឈុតទី ១" : "Scene 1")])];
  return project;
}
