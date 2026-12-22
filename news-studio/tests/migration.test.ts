import { test } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { Desk } from "../src/engine.ts";
import { resolvePolicy } from "../src/policy.ts";
import { article, channel, draft, sql, source, workspace } from "./fixture.ts";

/** A v2 workspace as written by News Studio 1.2. */
function legacy(auto: boolean) {
  const db = new DatabaseSync(":memory:");
  db.exec(sql[0]);
  db.exec(sql[1]);
  const { inherit: _, ...old } = channel;
  const put = (text: string, ...args: (string | number | Buffer | null)[]) =>
    db.prepare(text).run(...args);
  put(
    "INSERT INTO config VALUES('settings',?)",
    '{"running":false,"startup":true,"dark":true,"quota":12}',
  );
  put("INSERT INTO vault VALUES('bot',?)", Buffer.from("ciphertext"));
  put(
    "INSERT INTO sources(url,data,failures) VALUES(?,?,3)",
    source.url,
    JSON.stringify(source),
  );
  put(
    "INSERT INTO channels VALUES(?,?)",
    channel.chat,
    JSON.stringify({ ...old, auto, limit: 8, interval: 60 }),
  );
  for (const [i, status] of [
    "Review",
    "Scheduled",
    "Published",
    "Failed",
    "Uncertain",
    "Dismissed",
    "Auto",
  ].entries()) {
    put(
      "INSERT INTO stories(url,data,draft) VALUES(?,?,?)",
      article(i).url,
      JSON.stringify({ ...article(i), score: 71 }),
      JSON.stringify(draft),
    );
    put(
      "INSERT INTO jobs(story,chat,status,due,sent,receipt) VALUES(?,?,?,?,?,?)",
      i + 1,
      channel.chat,
      status,
      Date.now() + 86400000,
      status === "Published" ? 5 : null,
      status === "Published" ? "77" : null,
    );
  }
  put("INSERT INTO post_edits VALUES(1,'អត្ថបទ',NULL)");
  put("INSERT INTO usage VALUES(?)", Date.now());
  return db;
}
const tables = [
  "sources",
  "channels",
  "stories",
  "jobs",
  "vault",
  "post_edits",
  "usage",
];
const dump = (db: DatabaseSync, columns = "*") =>
  tables.map((name) => db.prepare(`SELECT ${columns} FROM ${name}`).all());

test("v2 to v3 keeps every row, setting and schedule", () => {
  const db = legacy(false);
  const before = dump(db);
  const { ports } = workspace().desk;
  const desk = new Desk(db, sql[0], ports, sql[1], sql[2]);
  for (const [i, rows] of dump(db).entries())
    for (const [n, row] of rows.entries())
      for (const [name, value] of Object.entries(before[i][n]))
        assert.deepEqual(row[name], value, `${tables[i]}.${name}`);
  assert.deepEqual(desk.settings, {
    running: false,
    startup: true,
    dark: true,
    quota: 12,
  });
  assert.equal(desk.one("PRAGMA user_version").user_version, 3);
  assert.equal(desk.state().jobs.find((j) => j.id === 2)?.origin, "schedule");
  assert.ok(desk.story(1).fingerprint);
  // A second start changes nothing.
  const after = dump(db);
  new Desk(db, sql[0], ports, sql[1], sql[2]);
  assert.deepEqual(dump(db), after);
});

test("upgrading never starts publishing or relaxes approval", async () => {
  const manual = legacy(false);
  const { ports } = workspace().desk;
  let desk = new Desk(manual, sql[0], ports, sql[1], sql[2]);
  assert.equal(desk.automation.publishing.enabled, false);
  assert.deepEqual(
    [desk.automation.generation.format, desk.automation.schedule.missed],
    ["NEWS_SUMMARY", "publish"],
  );
  let policy = resolvePolicy(desk.channels[0], desk.automation);
  assert.deepEqual([policy.auto, policy.approval], [false, true]);

  desk = new Desk(legacy(true), sql[0], ports, sql[1], sql[2]);
  policy = resolvePolicy(desk.channels[0], desk.automation);
  assert.deepEqual(
    [policy.auto, policy.approval, policy.mode, policy.gap, policy.daily],
    [true, false, "immediate", 60, 8],
  );
});

test("a new workspace starts paused with approval required", () => {
  const { ports } = workspace().desk;
  const desk = new Desk(
    new DatabaseSync(":memory:"),
    sql[0],
    ports,
    sql[1],
    sql[2],
  );
  assert.equal(desk.settings.running, false);
  assert.equal(desk.automation.approval.required, true);
  assert.equal(desk.automation.publishing.enabled, false);
  assert.equal(desk.automation.timezone, "Asia/Phnom_Penh");
});
