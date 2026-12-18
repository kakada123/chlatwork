export const AUTO_LOCK_MINUTES = [5, 15, 30, 60] as const;
export const DEFAULT_AUTO_LOCK_MINUTES = 15;

const ACTIVITY_EVENTS = ["pointerdown", "keydown", "touchstart", "wheel"] as const;
const CHECK_INTERVAL_MS = 10_000;

export type LockMessage = { type: "lock"; ownerId: string };
export const LOCK_CHANNEL = "chlatwork-vault";

/** Tells every other open tab of this account to drop its keys and decrypted records. */
export function broadcastLock(ownerId: string) {
  if (typeof BroadcastChannel === "undefined") return;
  const channel = new BroadcastChannel(LOCK_CHANNEL);
  channel.postMessage({ type: "lock", ownerId } satisfies LockMessage);
  channel.close();
}

/**
 * Locks after inactivity. Phones freeze timers in background tabs, so elapsed wall-clock time is
 * also checked the moment the page becomes visible again.
 */
export class VaultLockService {
  #lastActivity = 0;
  #timer: ReturnType<typeof setInterval> | undefined;
  #channel: BroadcastChannel | undefined;
  readonly #options: {
    ownerId: string;
    timeoutMs: () => number;
    onLock: () => void;
    now?: () => number;
  };

  constructor(options: {
    ownerId: string;
    timeoutMs: () => number;
    onLock: () => void;
    now?: () => number;
  }) {
    this.#options = options;
  }

  start() {
    this.stop();
    this.#lastActivity = this.#now();
    for (const name of ACTIVITY_EVENTS)
      window.addEventListener(name, this.#recordActivity, {
        passive: true,
        capture: true,
      });
    document.addEventListener("visibilitychange", this.#check);
    window.addEventListener("pageshow", this.#check);
    this.#timer = setInterval(this.#check, CHECK_INTERVAL_MS);
    if (typeof BroadcastChannel === "undefined") return;
    this.#channel = new BroadcastChannel(LOCK_CHANNEL);
    this.#channel.onmessage = (event: MessageEvent<LockMessage>) => {
      if (event.data?.type === "lock" && event.data.ownerId === this.#options.ownerId)
        this.#options.onLock();
    };
  }

  /** Manual lock and logout apply to every open tab of the same account. */
  broadcast() {
    this.#channel?.postMessage({
      type: "lock",
      ownerId: this.#options.ownerId,
    } satisfies LockMessage);
  }

  stop() {
    for (const name of ACTIVITY_EVENTS)
      window.removeEventListener(name, this.#recordActivity, { capture: true });
    document.removeEventListener("visibilitychange", this.#check);
    window.removeEventListener("pageshow", this.#check);
    clearInterval(this.#timer);
    this.#channel?.close();
    this.#channel = undefined;
  }

  #now = () => (this.#options.now ?? Date.now)();

  #recordActivity = () => {
    // Activity that arrives after the deadline must not revive an expired session.
    if (this.#expired()) return this.#options.onLock();
    this.#lastActivity = this.#now();
  };

  #expired = () => this.#now() - this.#lastActivity >= this.#options.timeoutMs();

  #check = () => {
    if (this.#expired()) this.#options.onLock();
  };
}
