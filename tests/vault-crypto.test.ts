import assert from "node:assert/strict";
import test from "node:test";
import { argon2id } from "../app/lib/encryption/crypto/argon2id.ts";
import { VaultError, type EncryptedRecord, type VaultErrorCode } from "../app/lib/encryption/crypto/crypto.types.ts";
import { fromBase64, toBase64 } from "../app/lib/encryption/crypto/crypto.utils.ts";
import { decryptRecord, encryptRecord } from "../app/lib/encryption/crypto/encryption.service.ts";
import { assertStrongPassphrase, createWorkerRunner } from "../app/lib/encryption/crypto/key-derivation.service.ts";
import {
  createPasskeyWrappingKey,
  createPassphraseWrappingKey,
  createRecoveryWrappingKey,
  generateDataKey,
  sealDataKey,
  unwrapKeyring,
  wrapKeyring,
} from "../app/lib/encryption/crypto/key-management.service.ts";
import { passkeyDomain } from "../app/lib/encryption/vault/passkey.ts";
import { formatRecoveryKey, generateRecoveryKey, parseRecoveryKey } from "../app/lib/encryption/crypto/recovery.service.ts";

// The lowest parameters the code accepts keep tests fast; the production setting has its own vector.
const FAST = { memoryKib: 19_456, iterations: 2, parallelism: 1 };
const context = { namespace: "expenses", ownerId: "00000000-0000-4000-8000-00000000000a", vaultId: "00000000-0000-4000-8000-0000000000ff" };
const target = { id: "00000000-0000-4000-8000-000000000001", recordType: "entry", revision: 3, keyVersion: 1 };
const PASSPHRASE = "correct horse battery";
const rejects = (work: Promise<unknown>, code: VaultErrorCode) =>
  assert.rejects(work, (error) => error instanceof VaultError && error.code === code);

test("Argon2id matches the vector confirmed with libsodium, hash-wasm, and noble", async () => {
  const key = await argon2id({
    passphrase: PASSPHRASE,
    salt: Uint8Array.from({ length: 16 }, (_, index) => index),
    memoryKib: 65_536,
    iterations: 3,
    parallelism: 1,
  });
  assert.equal(
    Buffer.from(key).toString("hex"),
    "904b42492da04031a468a6d1d51689848c15e5c88d8587b0186dce574b8c4bcc",
  );
});

test("records round-trip, including Khmer text, and hide their exact length", async () => {
  const key = await sealDataKey(await generateDataKey());
  const short = await encryptRecord(context, key, target, { note: "a" });
  const value = { note: "បាយថ្ងៃត្រង់ 🍚", amount: "12.50" };
  const record = await encryptRecord(context, key, target, value);
  assert.deepEqual(await decryptRecord(context, key, record), value);
  assert.equal(short.ciphertext.length, record.ciphertext.length);
  assert.ok(!JSON.stringify(record).includes("12.50"));
});

test("changing ciphertext, tag, nonce, or any authenticated field is rejected", async () => {
  const key = await sealDataKey(await generateDataKey());
  const record = await encryptRecord(context, key, target, { amount: "5" });
  const flip = (value: string, index: number) => {
    const bytes = fromBase64(value);
    bytes[index < 0 ? bytes.length + index : index]! ^= 1;
    return toBase64(bytes);
  };
  const altered: Partial<EncryptedRecord>[] = [
    { ciphertext: flip(record.ciphertext, 0) },
    { ciphertext: flip(record.ciphertext, -1) },
    { ciphertext: "" },
    { nonce: flip(record.nonce, 0) },
    { id: "00000000-0000-4000-8000-000000000002" },
    { recordType: "profile" },
    { revision: 4 },
    { keyVersion: 2 },
  ];
  for (const change of altered)
    await rejects(decryptRecord(context, key, { ...record, ...change }), "TAMPERED");
  await rejects(decryptRecord({ ...context, ownerId: "another-user" }, key, record), "TAMPERED");
  await rejects(decryptRecord({ ...context, namespace: "tasks" }, key, record), "TAMPERED");
  await rejects(decryptRecord({ ...context, vaultId: "another-vault" }, key, record), "TAMPERED");
  await rejects(decryptRecord(context, await generateDataKey(), record), "TAMPERED");
});

test("unknown encryption versions and algorithms are refused, never guessed", async () => {
  const key = await generateDataKey();
  const record = await encryptRecord(context, key, target, {});
  await rejects(decryptRecord(context, key, { ...record, encryptionVersion: 2 }), "UNSUPPORTED_VERSION");
  await rejects(decryptRecord(context, key, { ...record, algorithm: "AES-128-CBC" }), "UNSUPPORTED_VERSION");
});

test("a version 1 record written by the first release still decrypts", async () => {
  const key = await crypto.subtle.importKey("raw", new Uint8Array(32).fill(7), "AES-GCM", false, ["encrypt", "decrypt"]);
  // Built here with Web Crypto only, so an accidental format change in the module fails this test.
  const content = new TextEncoder().encode('{"v":1}');
  const plaintext = new Uint8Array(256);
  new DataView(plaintext.buffer).setUint32(0, content.length);
  plaintext.set(content, 4);
  const iv = new Uint8Array(12).fill(1);
  const additionalData = new TextEncoder().encode(
    `["chlatwork.vault.record",1,"expenses","${context.ownerId}","${context.vaultId}","entry","${target.id}",1,3]`,
  );
  const ciphertext = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv, additionalData }, key, plaintext));
  assert.deepEqual(
    await decryptRecord(context, key, {
      ...target,
      encryptionVersion: 1,
      algorithm: "AES-256-GCM",
      nonce: toBase64(iv),
      ciphertext: toBase64(ciphertext),
    }),
    { v: 1 },
  );
});

test("every encryption uses a new 96-bit nonce", async () => {
  const key = await generateDataKey();
  const nonces = new Set<string>();
  for (let index = 0; index < 2_000; index += 1)
    nonces.add((await encryptRecord(context, key, target, {})).nonce);
  assert.equal(nonces.size, 2_000);
  assert.ok([...nonces].every((nonce) => fromBase64(nonce).length === 12));
});

test("oversized records fail before encryption", async () => {
  await rejects(encryptRecord(context, await generateDataKey(), target, { note: "x".repeat(40_000) }), "RECORD_TOO_LARGE");
});

test("passphrase and recovery wraps open the same key, and nothing else does", async () => {
  const dataKey = await generateDataKey();
  const keyring = new Map([[1, dataKey]]);
  const recovery = await generateRecoveryKey();
  const wraps = [
    ...(await wrapKeyring(context, keyring, await createPassphraseWrappingKey(PASSPHRASE, FAST))),
    ...(await wrapKeyring(context, keyring, await createRecoveryWrappingKey(context, recovery.secret))),
  ];
  const record = await encryptRecord(context, dataKey, target, { amount: "9" });
  const byPassphrase = await unwrapKeyring(context, wraps, { kind: "PASSPHRASE", value: PASSPHRASE });
  const byRecovery = await unwrapKeyring(context, wraps, { kind: "RECOVERY", value: recovery.text.toLowerCase() });
  for (const opened of [byPassphrase, byRecovery]) {
    assert.deepEqual(await decryptRecord(context, opened.get(1)!, record), { amount: "9" });
    assert.equal(opened.get(1)!.extractable, false);
    await assert.rejects(crypto.subtle.exportKey("raw", opened.get(1)!));
  }
  await rejects(unwrapKeyring(context, wraps, { kind: "PASSPHRASE", value: "correct horse batterz" }), "WRONG_PASSPHRASE");
  await rejects(unwrapKeyring(context, wraps, { kind: "RECOVERY", value: (await generateRecoveryKey()).text }), "WRONG_RECOVERY_KEY");
  // The same wraps served under another account must not open.
  await rejects(unwrapKeyring({ ...context, ownerId: "other" }, wraps, { kind: "PASSPHRASE", value: PASSPHRASE }), "WRONG_PASSPHRASE");
  await rejects(unwrapKeyring({ ...context, vaultId: "other" }, wraps, { kind: "PASSPHRASE", value: PASSPHRASE }), "WRONG_PASSPHRASE");
  // Relabelling a wrap with another key version must not open either.
  await rejects(
    unwrapKeyring(context, wraps.map((wrap) => ({ ...wrap, keyVersion: 2 })), { kind: "PASSPHRASE", value: PASSPHRASE }),
    "WRONG_PASSPHRASE",
  );
  const raw = Buffer.from(await crypto.subtle.exportKey("raw", dataKey)).toString("base64");
  assert.ok(!JSON.stringify(wraps).includes(raw));
});

test("server-supplied KDF parameters outside safe bounds are refused", async () => {
  const wraps = await wrapKeyring(
    context,
    new Map([[1, await generateDataKey()]]),
    await createPassphraseWrappingKey(PASSPHRASE, FAST),
  );
  for (const change of [{ kdfMemoryKib: 8 }, { kdfMemoryKib: 4_000_000 }, { kdfIterations: 1 }, { kdfIterations: 999 }, { kdfParallelism: 4 }, { kdf: "HKDF-SHA256" as const }])
    await rejects(
      unwrapKeyring(context, wraps.map((wrap) => ({ ...wrap, ...change })), { kind: "PASSPHRASE", value: PASSPHRASE }),
      "UNSAFE_PARAMETERS",
    );
});

test("recovery keys survive handwriting and detect typing mistakes", async () => {
  const secret = Uint8Array.from({ length: 32 }, (_, index) => index * 7);
  const text = await formatRecoveryKey(secret);
  assert.match(text, /^(?:[0-9A-HJKMNP-TV-Z]{4}-){13}[0-9A-HJKMNP-TV-Z]{4}$/);
  assert.deepEqual(await parseRecoveryKey(text), secret);
  const sloppy = text.toLowerCase().replace(/-/g, " ").replace(/0/g, "o").replace(/1/g, "l");
  assert.deepEqual(await parseRecoveryKey(sloppy), secret);
  const wrong = (text[0] === "A" ? "B" : "A") + text.slice(1);
  await rejects(parseRecoveryKey(wrong), "INVALID_RECOVERY_KEY");
  await rejects(parseRecoveryKey(text.slice(0, -1)), "INVALID_RECOVERY_KEY");
  await rejects(parseRecoveryKey(""), "INVALID_RECOVERY_KEY");
});

test("weak passphrases are refused and equivalent Unicode forms unlock the same vault", async () => {
  for (const weak of ["", "short", "aaaaaaaaaaaaaaaa", "ababababababab"])
    assert.throws(() => assertStrongPassphrase(weak), { code: "WEAK_PASSPHRASE" });
  assertStrongPassphrase(PASSPHRASE);
  assertStrongPassphrase("ខ្ញុំចូលចិត្តកាហ្វេ");
  const wraps = await wrapKeyring(
    context,
    new Map([[1, await generateDataKey()]]),
    await createPassphraseWrappingKey("caf\u00e9 in the morning", FAST),
  );
  await unwrapKeyring(context, wraps, { kind: "PASSPHRASE", value: "cafe\u0301 in the morning" });
});

test("the worker runner ends its worker whether derivation succeeds or fails", async () => {
  for (const data of [{ key: new Uint8Array(32) }, { error: true }]) {
    let terminated = 0;
    const worker = {
      onmessage: null as ((event: unknown) => void) | null,
      postMessage() {
        queueMicrotask(() => worker.onmessage!({ data }));
      },
      terminate: () => (terminated += 1),
    };
    const run = createWorkerRunner(() => worker as unknown as Worker)({ passphrase: "", salt: new Uint8Array(16), ...FAST });
    if ("key" in data) assert.equal((await run).length, 32);
    else await rejects(run, "UNSUPPORTED_BROWSER");
    assert.equal(terminated, 1);
  }
});

test("a passkey secret opens the vault, and only with its own salt, credential, and vault", async () => {
  const key = await generateDataKey();
  const secret = () => Uint8Array.from({ length: 32 }, (_, index) => index);
  const salt = new Uint8Array(16).fill(7);
  const credentialId = toBase64(new Uint8Array(20).fill(9));
  const wraps = await wrapKeyring(context, new Map([[1, key]]), await createPasskeyWrappingKey(context, { credentialId, secret: secret() }, salt));
  const open = (change = {}, owner = context, value = secret()) =>
    unwrapKeyring(owner, [{ ...wraps[0]!, ...change }], { kind: "PASSKEY", value });
  assert.equal((await open()).get(1)!.extractable, false);
  for (const work of [
    open({}, context, new Uint8Array(32)),
    open({ credentialId: toBase64(new Uint8Array(20).fill(8)) }),
    open({ credentialId: undefined }),
    open({ kdfSalt: toBase64(new Uint8Array(16)) }),
    open({}, { ...context, vaultId: "other" }),
  ]) await rejects(work, "PASSKEY_FAILED");
  await rejects(open({ kdf: "ARGON2ID" }), "UNSAFE_PARAMETERS");
  await rejects(unwrapKeyring(context, [{ ...wraps[0]!, kind: "RECOVERY" }], { kind: "RECOVERY", value: await formatRecoveryKey(secret()) }), "WRONG_RECOVERY_KEY");
});

test("one passkey covers the main site and its subdomains, never a lookalike", () => {
  const main = "https://chlatwork.com";
  assert.equal(passkeyDomain("expense.chlatwork.com", main), "chlatwork.com");
  assert.equal(passkeyDomain("chlatwork.com", main), "chlatwork.com");
  assert.equal(passkeyDomain("evilchlatwork.com", main), "evilchlatwork.com");
  assert.equal(passkeyDomain("localhost", main), "localhost");
});
