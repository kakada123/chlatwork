import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import test from "node:test";
import { gsap } from "gsap";
import { loadSourceData } from "./helpers/load-source-data.ts";

const registry = readFileSync("app/lib/chlat/registry.ts", "utf8");
const packs = ["money", "codes", "documents", "everyday", "developer", "creator", "journey", "seasons"];
const { ENABLED_TOOLS } = loadSourceData("app/lib/tool-registry.ts");
const { CREATOR_TOOLS } = loadSourceData("app/data/creator-tools.ts");

test("Room 13 shines a torch, opens the door, jumps and resets for replay", () => {
  const { chlatKey } = loadSourceData("app/lib/chlat/registry.ts");
  const { Act } = loadSourceData("app/lib/chlat/act.ts");
  const { restPose } = loadSourceData("app/lib/chlat/rig.ts");
  const scene = loadSourceData("app/lib/chlat/scenes/everyday.ts").default[chlatKey("room-13")];
  const pose = restPose(scene.props, scene.rest);
  const timeline = gsap.timeline({ paused: true });
  scene.act(new Act(timeline, pose, restPose(scene.props, scene.rest)));
  timeline.seek(0.5);
  assert.ok(pose.p.torch.r < -20);
  timeline.seek(1.75);
  assert.ok(pose.p.door.sx < 0.3);
  assert.equal(pose.p.eyes.o, 1);
  assert.ok(pose.all.y < 0);
  timeline.progress(1);
  assert.equal(pose.p.door.sx, 1);
  assert.equal(pose.p.eyes.o, 0);
  assert.equal(pose.all.y, 0);
  timeline.kill();
});

test("every open tool has its own Chlat character", () => {
  const missing = [...ENABLED_TOOLS.map((tool: { key: string }) => tool.key), ...CREATOR_TOOLS.map((tool: { id: string }) => tool.id)]
    .filter((key: string) => !registry.includes(`"${key}"`));
  assert.deepEqual(missing, []);
});

test("every registered character has a story in its pack", () => {
  for (const pack of packs) {
    const keys = [...(registry.match(new RegExp(`  ${pack}: \\[([^\\]]+)\\]`))?.[1] ?? "").matchAll(/"([^"]+)"/g)].map((match) => match[1]!);
    assert.ok(keys.length, `${pack} lists its characters`);
    const source = readFileSync(`app/lib/chlat/scenes/${pack}.ts`, "utf8");
    for (const key of keys) assert.ok(new RegExp(`^  "?${key}"?: `, "m").test(source), `${pack} must tell the story of ${key}`);
  }
});

test("the animation library loads on demand and the gallery stays out of production", () => {
  assert.doesNotMatch(readFileSync("app/lib/chlat/character.ts", "utf8"), /^import .*from "gsap"/m);
  assert.match(readFileSync("nuxt.config.ts", "utf8"), /isProduction[\s\S]{0,400}\/dev\/chlat|\/dev\/chlat[\s\S]{0,400}isProduction/);
  assert.ok(!existsSync("app/pages/dev"));
});

test("homepage motion respects reduced motion and never takes over scrolling", () => {
  for (const file of ["composables/useScrollReveal.ts", "components/motion/ScrollScene.vue", "components/motion/HeroMascot.vue", "lib/chlat/flight.ts"]) {
    assert.match(readFileSync(`app/${file}`, "utf8"), /prefers-reduced-motion/, `${file} must respect reduced motion`);
  }
  const scroll = readFileSync("app/composables/useScrollFrame.ts", "utf8");
  assert.match(scroll, /passive: true/);
  assert.doesNotMatch(scroll, /preventDefault|"wheel"/);
});

test("Chlat greets visitors with a sampeah, not a wave", () => {
  const journey = readFileSync("app/lib/chlat/scenes/journey.ts", "utf8");
  for (const scene of ["arrive", "welcome"]) assert.match(journey, new RegExp(`^  ${scene}: \\{[\\s\\S]*?= greet\\(a, `, "m"));
  assert.doesNotMatch(journey, /\bwave\(/);
  assert.doesNotMatch(readFileSync("app/components/landing/MobileLandingPage.vue", "utf8"), /👋/);
});
