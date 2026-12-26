#!/usr/bin/env node
/**
 * Runs the Expense Tracker vault against a throwaway PostgreSQL in `.tmp/`. Usage:
 *   node scripts/expense-vault-stack.mjs test    run the API integration spec, then remove everything
 *   node scripts/expense-vault-stack.mjs serve   keep the database and a minimal API running for browsers
 * Every setting is a dummy created here. It never reads an env file or contacts another host.
 */
import { spawn, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { randomBytes } from "node:crypto";
import { createServer } from "node:net";
import { join, resolve } from "node:path";

const root = resolve(import.meta.dirname, "..");
const mode = process.argv[2];
if (!["test", "serve"].includes(mode)) {
  console.error("Usage: node scripts/expense-vault-stack.mjs <test|serve>");
  process.exit(1);
}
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
const directory = join(root, ".tmp", `expense-vault-${mode}`);
const data = join(directory, "pg");
const databaseUrl = `postgresql://vault_test@127.0.0.1:${port}/expense_vault_test`;
const migration = "2026-12-18-add-expense-vault.sql";
const dummy = (prefix) => `${prefix}${randomBytes(24).toString("hex")}`;
const environment = {
  PATH: process.env.PATH,
  HOME: process.env.HOME,
  TMPDIR: process.env.TMPDIR,
  LANG: "en_US.UTF-8",
  NODE_ENV: "test",
  DATABASE_URL: databaseUrl,
  JWT_ACCESS_SECRET: dummy("dummy_"),
  FRONTEND_ORIGIN: "http://localhost:3217",
  GOOGLE_CLIENT_ID: "dummy_google_client_id",
  GOOGLE_CLIENT_SECRET: "dummy_google_client_secret",
  TELEGRAM_BOT_TOKEN: "dummy_telegram_bot_token",
  TELEGRAM_WEBHOOK_SECRET: "dummy_telegram_webhook_secret",
  TELEGRAM_CLIENT_ID: "dummy_telegram_client_id",
  TELEGRAM_CLIENT_SECRET: "dummy_telegram_client_secret",
  EXPENSE_VAULT_SETUP_ENABLED: "true",
  EXPENSE_VAULT_TEST_DATABASE: "1",
  EXPENSE_VAULT_PG_DUMP: join(bin, "pg_dump"),
  EXPENSE_VAULT_PSQL: join(bin, "psql"),
  EXPENSE_VAULT_ROLLBACK_SQL: join(root, "database/rollbacks", migration),
};

function run(command, args, options = {}) {
  const result = spawnSync(command, args, { cwd: root, env: environment, encoding: "utf8", maxBuffer: 1e8, ...options });
  if (result.status !== 0)
    throw new Error(`${command} failed\n${result.stdout ?? ""}${result.stderr ?? ""}`);
  return result.stdout;
}
const psql = (input) =>
  run(join(bin, "psql"), ["-v", "ON_ERROR_STOP=1", "-q", databaseUrl], { input });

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
  run(join(bin, "initdb"), ["-D", data, "-U", "vault_test", "-A", "trust", "-E", "UTF8", "--no-locale"]);
  run(join(bin, "pg_ctl"), [
    "-D", data, "-w", "-l", join(directory, "postgres.log"),
    "-o", `-p ${port} -c listen_addresses=127.0.0.1 -c unix_socket_directories='' -c fsync=off`, "start",
  ], { stdio: "ignore" });
  run(join(bin, "createdb"), ["-h", "127.0.0.1", "-p", String(port), "-U", "vault_test", "expense_vault_test"]);

  // Prisma describes the final schema; drop the vault tables so the real migration has to create them.
  const schema = run(join(root, "api/node_modules/.bin/prisma"), [
    "migrate", "diff", "--from-empty", "--to-schema-datamodel", "api/prisma/schema.prisma", "--script",
  ]);
  // Start without the enum values some deployed databases lack, so the migration has to add them.
  const older = schema.replace(/'CHLATWORK_(ASSISTANT|VOICE|RECEIPT)', /g, "");
  if (older === schema) throw new Error("The AiFeature enum was not found in the generated schema.");
  psql(older);
  psql("DROP TABLE expense_vault_records, expense_vault_keys, expense_vaults;");
  const update = readFileSync(join(root, "database/updates", migration), "utf8");
  psql(update);
  psql(update); // Re-running a partly deployed migration must be harmless.
  // The first version of the file had neither of these; running it again must repair that database.
  psql("ALTER TABLE expense_vaults DROP COLUMN vault_id; DROP FUNCTION redact_ai_expense_with_vault() CASCADE;");
  psql(update);
  const sql = (folder) => readFileSync(join(root, "database", folder, "2026-12-18-expense-vault-passkey.sql"), "utf8");
  for (const step of ["updates", "updates", "rollbacks", "updates"]) psql(sql(step));
  const drift = run(join(root, "api/node_modules/.bin/prisma"), [
    "migrate", "diff", "--from-url", databaseUrl, "--to-schema-datamodel", "api/prisma/schema.prisma", "--script",
  ]);
  if (/vault/i.test(drift)) throw new Error(`Prisma schema and SQL migration differ:\n${drift}`);

  if (mode === "test") {
    const result = spawnSync(process.execPath, [
      "api/node_modules/jest/bin/jest.js", "--config", "api/jest.config.cjs", "--runInBand", "expense-vault.integration",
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
      const { createExpenseVaultTestApp } = require(${JSON.stringify(join(build, "test/expense-vault-app.js"))});
      const { PrismaService } = require(${JSON.stringify(join(build, "src/prisma/prisma.service.js"))});
      const { writeFileSync } = require("node:fs");
      (async () => {
        const { app, signAccessToken } = await createExpenseVaultTestApp();
        const prisma = app.get(PrismaService);
        const tokens = [];
        for (const name of ["Vault Test A", "Vault Test B", "Vault Test C", "Vault Test D"]) {
          const user = await prisma.user.create({ data: { name } });
          tokens.push({ id: user.id, name, accessToken: await signAccessToken(user.id, "7d") });
        }
        writeFileSync(${JSON.stringify(join(directory, "users.json"))}, JSON.stringify(tokens));
        await app.listen(3302, "127.0.0.1");
        console.log("Expense vault test API is ready on http://127.0.0.1:3302");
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
