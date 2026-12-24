import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { loadSourceData } from "./helpers/load-source-data.ts";

const { HOME_DOCK_SIZE, pickDockKeys } = loadSourceData("app/lib/home-dock.ts");
const { DEFAULT_TOOL_KEYS } = loadSourceData("app/lib/app-catalog.ts");
const available = () => true;

test("the homepage tool row puts saved tools before recent, popular and default ones", () => {
  const keys = pickDockKeys([["base64"], ["stopwatch", "base64"], ["barcode"]], available);
  assert.deepEqual([...keys.slice(0, 3)], ["base64", "stopwatch", "barcode"]);
  assert.equal(new Set(keys).size, keys.length);
});

test("the homepage tool row is always full, so it never shifts the page", () => {
  assert.deepEqual([...pickDockKeys([[], [], []], available)], [...DEFAULT_TOOL_KEYS.slice(0, HOME_DOCK_SIZE)]);
  assert.equal(pickDockKeys([Array.from({ length: 20 }, (_, i) => `tool-${i}`)], available).length, HOME_DOCK_SIZE);
});

test("the homepage tool row skips tools that are switched off", () => {
  const keys = pickDockKeys([["base64", "qr"]], (key: string) => key !== "base64" && key !== "expense-tracker");
  assert.equal(keys[0], "qr");
  assert.ok(!keys.includes("base64") && !keys.includes("expense-tracker"));
  assert.equal(keys.length, HOME_DOCK_SIZE);
});

test("the homepage opens the shared search window, which is mounted for every page", () => {
  assert.match(readFileSync("app/pages/index.vue", "utf8"), /<LandingHomePage \/>/);
  assert.match(readFileSync("app/components/shell/SearchField.vue", "utf8"), /@click="open\('search'\)"/);
  for (const file of ["components/landing/HomePage.vue", "pages/tools/index.vue", "components/tools/MobileToolsDirectory.vue"]) {
    assert.match(readFileSync(`app/${file}`, "utf8"), /<ShellSearchField/, `${file} must use the shared search field`);
  }
  assert.match(readFileSync("app/app.vue", "utf8"), /<ShellOverlays \/>/);
});
