import { argon2id, type Argon2idRequest } from "./argon2id.ts";

// A worker keeps the page responsive, and ending it releases the 64 MiB derivation memory.
self.onmessage = async (event: MessageEvent<Argon2idRequest>) => {
  try {
    const key = await argon2id(event.data);
    self.postMessage({ key }, { transfer: [key.buffer] });
  } catch {
    self.postMessage({ error: true });
  }
};
