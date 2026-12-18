/**
 * Measures the real vault modules in Chromium, at full speed and with the CPU slowed four times.
 * The network is replaced by memory, so this is device work only. Run it with nothing else busy.
 */
import { loadavg } from "node:os";
import { resolve } from "node:path";
import { build } from "esbuild";
import { chromium } from "playwright-core";

const root = resolve(import.meta.dirname, "../..");
const { outputFiles } = await build({
  stdin: {
    resolveDir: root,
    loader: "ts",
    contents: `
      import { argon2id } from "./app/lib/encryption/crypto/argon2id.ts";
      import { ARGON2ID_DEFAULT } from "./app/lib/encryption/crypto/crypto.constants.ts";
      import { VaultService } from "./app/lib/encryption/vault/vault.service.ts";
      import { EncryptedSyncService } from "./app/lib/encryption/synchronization/encrypted-sync.service.ts";
      import { createMemoryCache } from "./app/lib/encryption/synchronization/envelope-cache.ts";
      import { decodeExpensePayload } from "./app/lib/expense-vault/expense-vault.codec.ts";
      import { migrateExpenses } from "./app/lib/expense-vault/expense-vault.migration.ts";
      import { FakeVaultServer } from "./tests/helpers/fake-vault-server.ts";
      const time = async (work) => { const start = performance.now(); await work(); return performance.now() - start; };
      window.kdf = () => time(() => argon2id({ ...ARGON2ID_DEFAULT, passphrase: "benchmark only phrase", salt: crypto.getRandomValues(new Uint8Array(16)) }));
      window.records = async (count) => {
        const ownerId = crypto.randomUUID();
        const server = new FakeVaultServer(ownerId);
        server.legacy = Array.from({ length: count }, (_, position) => ({
          id: crypto.randomUUID(), position, type: "expense", date: "2026-12-01", category: "Food",
          note: "Lunch with the team " + position, showNote: true, amount: "12.50", amountValue: "12.50",
        }));
        const vaults = new VaultService(server, { namespace: "expenses", ownerId });
        const { session } = await (await vaults.prepareCreate("benchmark only phrase")).commit();
        const migrate = await time(() => migrateExpenses({ session, transport: server }));
        const cache = createMemoryCache();
        const open = () => new EncryptedSyncService({ session, transport: server, cache, decode: decodeExpensePayload });
        const download = await time(() => open().open());
        const warm = open();
        const cached = await time(() => warm.open());
        if (warm.records.size < count) throw new Error("records are missing");
        const pull = await time(() => warm.pull());
        return { migrate, download, cached, pull };
      };`,
  },
  bundle: true, write: false, format: "esm", platform: "browser", target: "es2022", logLevel: "error",
});

const browser = await chromium.launch();
const median = (values) => [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)];
try {
  console.log("load before:", loadavg()[0].toFixed(1), "browser:", browser.version());
  for (const rate of [1, 4]) {
    const page = await browser.newPage();
    // Web Crypto needs a secure context, which localhost is.
    await page.route("http://localhost/**", (route) =>
      route.request().url().endsWith("/bench.js")
        ? route.fulfill({ contentType: "text/javascript", body: outputFiles[0].text })
        : route.fulfill({ contentType: "text/html", body: '<script type="module" src="/bench.js"></script>' }));
    await page.goto("http://localhost/");
    await page.waitForFunction(() => window.records);
    await (await page.context().newCDPSession(page)).send("Emulation.setCPUThrottlingRate", { rate });
    await page.evaluate(() => window.kdf());
    const kdf = [];
    for (let run = 0; run < 5; run++) kdf.push(await page.evaluate(() => window.kdf()));
    console.log(`CPU ${rate}x slower | Argon2id: ${kdf.map(Math.round).join(", ")} ms (median ${Math.round(median(kdf))})`);
    for (const count of [100, 1_000, 5_000]) {
      const runs = [];
      for (let run = 0; run < 3; run++) runs.push(await page.evaluate((size) => window.records(size), count));
      console.log(`CPU ${rate}x slower | ${count} entries |`, Object.keys(runs[0]).map((name) => `${name} ${Math.round(median(runs.map((item) => item[name])))} ms`).join(", "));
    }
    await page.close();
  }
  console.log("load after:", loadavg()[0].toFixed(1));
} finally {
  await browser.close();
}
