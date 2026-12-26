#!/usr/bin/env node
/**
 * Runs single sign-on against a throwaway PostgreSQL in `.tmp/`. Usage:
 *   node scripts/sso-stack.mjs test    check the SQL update and run the API integration spec
 *   node scripts/sso-stack.mjs serve   keep the database and a sign-in-only API running on :3312
 * `test` applies the real SQL update to a database that lacks it, checks the result matches the Prisma
 * schema exactly, exercises the rollback, then runs the integration spec. `serve` is for trying the
 * redirect flow in a browser; see docs/sso/testing.md for the matching website settings.
 * Every setting is a dummy created here. It never reads an env file or contacts another host.
 */
import { spawn, spawnSync } from "node:child_process";
import { generateKeyPairSync, randomBytes } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:net";
import { join, resolve } from "node:path";

const root = resolve(import.meta.dirname, "..");
const mode = process.argv[2] ?? "test";
if (!["test", "serve"].includes(mode)) {
  console.error("Usage: node scripts/sso-stack.mjs <test|serve>");
  process.exit(1);
}
// Where the local website runs in `serve` mode. *.localhost always resolves to this machine.
const WEB_PORT = 3317;
const bin = [
  process.env.PG_BIN,
  "/Applications/Postgres.app/Contents/Versions/latest/bin",
  "/opt/homebrew/opt/postgresql@17/bin",
  "/usr/lib/postgresql/17/bin",
].find((path) => path && existsSync(join(path, "initdb")));
if (!bin) throw new Error("PostgreSQL was not found. Set PG_BIN to its bin directory.");

// Let the OS choose, so this never collides with a database someone is already running.
const port = await new Promise((done, fail) => {
  const probe = createServer().once("error", fail);
  probe.listen(0, "127.0.0.1", () => {
    const { port: free } = probe.address();
    probe.close(() => done(free));
  });
});
const directory = join(root, ".tmp", `sso-${mode}`);
const data = join(directory, "pg");
const databaseUrl = `postgresql://sso_test@127.0.0.1:${port}/sso_test`;
const migration = "2026-12-26-add-auth-sessions-and-sso.sql";
const dummy = (prefix) => `${prefix}${randomBytes(24).toString("hex")}`;
const environment = {
  PATH: process.env.PATH,
  HOME: process.env.HOME,
  TMPDIR: process.env.TMPDIR,
  LANG: "en_US.UTF-8",
  NODE_ENV: "test",
  DATABASE_URL: databaseUrl,
  JWT_ACCESS_SECRET: dummy("dummy_"),
  FRONTEND_ORIGIN: mode === "serve" ? `http://localhost:${WEB_PORT}` : "http://localhost:3217",
  GOOGLE_CLIENT_ID: "dummy_google_client_id",
  GOOGLE_CLIENT_SECRET: "dummy_google_client_secret",
  TELEGRAM_BOT_TOKEN: "dummy_telegram_bot_token",
  TELEGRAM_WEBHOOK_SECRET: "dummy_telegram_webhook_secret",
  TELEGRAM_CLIENT_ID: "dummy_telegram_client_id",
  TELEGRAM_CLIENT_SECRET: "dummy_telegram_client_secret",
  SSO_ISSUER: mode === "serve" ? `http://auth.localhost:${WEB_PORT}` : "http://auth.localhost:3217",
  SSO_CLIENT_ORIGINS: mode === "serve"
    ? `http://localhost:${WEB_PORT},http://expense.localhost:${WEB_PORT}`
    : "http://localhost:3217,http://expense.localhost:3217",
  // A key made for this run only; it signs nothing outside the throwaway database.
  SSO_SIGNING_PRIVATE_JWK: JSON.stringify(
    generateKeyPairSync("ec", { namedCurve: "P-256" }).privateKey.export({ format: "jwk" }),
  ),
  SSO_TEST_DATABASE: "1",
};

function run(command, args, options = {}) {
  const result = spawnSync(command, args, { cwd: root, env: environment, encoding: "utf8", maxBuffer: 1e8, ...options });
  if (result.status !== 0)
    throw new Error(`${command} failed\n${result.stdout ?? ""}${result.stderr ?? ""}`);
  return result.stdout;
}
const psql = (input) =>
  run(join(bin, "psql"), ["-v", "ON_ERROR_STOP=1", "-q", databaseUrl], { input });
const sql = (folder) => readFileSync(join(root, "database", folder, migration), "utf8");
const prisma = join(root, "api/node_modules/.bin/prisma");

let api;
let stopped = false;
function stop() {
  if (stopped) return;
  stopped = true;
  api?.kill("SIGTERM");
  spawnSync(join(bin, "pg_ctl"), ["-D", data, "-m", "immediate", "stop"]);
  rmSync(directory, { recursive: true, force: true });
}

try {
  if (existsSync(data)) throw new Error(`${directory} is already in use. Stop the other run first.`);
  mkdirSync(directory, { recursive: true });
  run(join(bin, "initdb"), ["-D", data, "-U", "sso_test", "-A", "trust", "-E", "UTF8", "--no-locale"]);
  run(join(bin, "pg_ctl"), [
    "-D", data, "-w", "-l", join(directory, "postgres.log"),
    "-o", `-p ${port} -c listen_addresses=127.0.0.1 -c unix_socket_directories='' -c fsync=off`, "start",
  ], { stdio: "ignore" });
  run(join(bin, "createdb"), ["-h", "127.0.0.1", "-p", String(port), "-U", "sso_test", "sso_test"]);

  // Prisma describes the final schema. Undo this change so the real SQL file has to create it,
  // starting from a database that already holds a user and a signed-in browser.
  psql(run(prisma, ["migrate", "diff", "--from-empty", "--to-schema-datamodel", "api/prisma/schema.prisma", "--script"]));
  psql(sql("rollbacks"));
  psql(`
    INSERT INTO users (id, name, "updatedAt") VALUES ('4e4f663a-44da-439c-a08e-fc3a41bb0054', 'Existing', NOW());
    INSERT INTO refresh_tokens (id, "tokenHash", "userId", "expiresAt")
      VALUES ('0094d419-2e05-4d91-a43f-5079638cf503', 'existing-hash', '4e4f663a-44da-439c-a08e-fc3a41bb0054', NOW() + INTERVAL '1 day');
  `);
  psql(sql("updates"));
  psql(sql("updates")); // Re-running a partly deployed update must be harmless.
  const kept = psql(`COPY (SELECT "tokenHash", session_id IS NULL FROM refresh_tokens) TO STDOUT;`);
  if (kept.trim() !== "existing-hash\tt") throw new Error(`The update changed existing sign-ins:\n${kept}`);
  const drift = run(prisma, [
    "migrate", "diff", "--from-url", databaseUrl, "--to-schema-datamodel", "api/prisma/schema.prisma", "--script",
  ]);
  if (/auth_sessions|sso_authorization_codes|refresh_tokens/i.test(drift))
    throw new Error(`Prisma schema and SQL update differ:\n${drift}`);
  // The rollback must leave the earlier sign-in intact, and the update must apply again after it.
  for (const step of ["rollbacks", "rollbacks", "updates"]) psql(sql(step));
  if (psql(`COPY (SELECT count(*) FROM refresh_tokens) TO STDOUT;`).trim() !== "1")
    throw new Error("The rollback removed a sign-in that existed before the update.");

  if (mode === "test") {
    const result = spawnSync(process.execPath, [
      "api/node_modules/jest/bin/jest.js", "--config", "api/jest.config.cjs", "--runInBand", "sso.integration",
    ], { cwd: root, env: environment, stdio: "inherit" });
    process.exitCode = result.status ?? 1;
  } else {
    const build = join(directory, "api");
    run(join(root, "api/node_modules/.bin/tsc"), [
      "-p", "api/tsconfig.json", "--outDir", build, "--rootDir", "api", "--incremental", "false", "--declaration", "false",
    ]);
    // The compiled API is CommonJS, while the repository root declares ES modules.
    writeFileSync(join(build, "package.json"), '{"type":"commonjs"}');
    writeFileSync(join(directory, "serve.cjs"), `
      const { createSsoTestApp } = require(${JSON.stringify(join(build, "test/sso-app.js"))});
      const { PrismaService } = require(${JSON.stringify(join(build, "src/prisma/prisma.service.js"))});
      const { writeFileSync } = require("node:fs");
      (async () => {
        const { app, signAccessToken } = await createSsoTestApp();
        const prisma = app.get(PrismaService);
        // Stands in for a completed Google sign-in on the central host, which cannot run offline.
        const user = await prisma.user.create({ data: { name: "SSO Test", email: "sso-test@example.test" } });
        const session = await prisma.authSession.create({
          data: { userId: user.id, provider: "GOOGLE", deviceLabel: "Test browser", expiresAt: new Date(Date.now() + 86400000) },
        });
        writeFileSync(${JSON.stringify(join(directory, "user.json"))}, JSON.stringify({
          id: user.id, sessionId: session.id, accessToken: await signAccessToken(user.id, session.id),
        }));
        await app.listen(3312, "127.0.0.1");
        console.log("Single sign-on test API is ready on http://127.0.0.1:3312");
      })().catch((error) => { console.error(error); process.exit(1); });
    `);
    api = spawn(process.execPath, [join(directory, "serve.cjs")], {
      cwd: directory,
      env: { ...environment, NODE_PATH: join(root, "api/node_modules") },
      stdio: "inherit",
    });
    for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => api.kill("SIGTERM"));
    process.exitCode = await new Promise((done) => api.on("exit", (code) => done(code ?? 0)));
  }
} catch (error) {
  const log = join(directory, "postgres.log");
  if (existsSync(log)) console.error(readFileSync(log, "utf8").split("\n").slice(-15).join("\n"));
  throw error;
} finally {
  stop();
}
