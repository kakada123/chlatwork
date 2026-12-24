import { createCharacter } from "../../app/lib/chlat/character";
import { loadChlatScene } from "../../app/lib/chlat/registry";

export type Card = { title: string; description: string; robot: string; language: "en" | "km" };

const SHOW_RESULT = new Set(["qr"]);
const el = (id: string) => document.getElementById(id)!;
const lines = (node: HTMLElement) => Math.round(node.scrollHeight / parseFloat(getComputedStyle(node).lineHeight));

/** Shortens at a sentence when there is one, otherwise between real words (Khmer has no spaces to cut at). */
function fitDescription(node: HTMLElement, text: string, language: string, limit: number) {
  node.textContent = text;
  if (lines(node) <= limit) return;
  const sentences = text.match(/[^.។!?]+[.។!?]+(?=\s|$|[^\s\d])/gu)?.map((part) => part.trim()) ?? [];
  while (sentences.length > 1) {
    sentences.pop();
    node.textContent = sentences.join(" ");
    if (lines(node) <= limit) return;
  }
  const words = [...new Intl.Segmenter(language, { granularity: "word" }).segment(text)].map((part) => part.segment);
  while (words.length && lines(node) > limit) {
    words.pop();
    node.textContent = `${words.join("").replace(/[\s,;:–—-]+$/u, "")}…`;
  }
}

async function render({ title, description, robot, language }: Card) {
  document.documentElement.lang = language;
  const heading = el("title");
  const body = el("description");
  heading.textContent = title;
  let size = language === "km" ? 80 : 88;
  const fits = () => heading.scrollWidth <= heading.clientWidth && lines(heading) <= (size > 60 ? 2 : 3);
  heading.style.fontSize = `${size}px`;
  while (size > 40 && !fits()) heading.style.fontSize = `${(size -= 2)}px`;
  fitDescription(body, description, language, lines(heading) > 2 ? 2 : 3);

  const scene = await loadChlatScene(robot);
  if (!scene) throw new Error(`No robot is drawn for "${robot}"`);
  const character = createCharacter(document.querySelector<SVGSVGElement>("#robot")!, scene);
  // Most robots already hold their work at rest. These only show it once the story is told.
  if (SHOW_RESULT.has(robot)) {
    const story = await character.scrubber("hover");
    story.at(story.told - 0.05);
  }
  await document.fonts.ready;

  const safe = 48;
  const problems = ["logo", "title", "description"].filter((id) => {
    const box = el(id).getBoundingClientRect();
    return box.left < safe || box.top < safe || box.right > 1200 - safe || box.bottom > 630 - safe;
  });
  const ink = document.querySelector<SVGSVGElement>("#robot")!.getBoundingClientRect();
  if (el("copy").getBoundingClientRect().right > ink.left + 60) problems.push("robot");
  return problems;
}
Object.assign(window, { renderCard: render });
