export const AUTO_LOCK_MINUTES = [5, 15, 30, 60, 1_440, 10_080] as const;
export const DEFAULT_AUTO_LOCK_MINUTES = 15;
/** The longest a device that was not marked as trusted may stay open without activity. */
export const UNTRUSTED_MAX_MINUTES = 60;
/** What "Trust this device" means until the user picks another duration. */
export const TRUSTED_DEFAULT_MINUTES = 10_080;

export type LockPreference = { trusted: boolean; minutes: number };

/**
 * Trust and duration are one decision for the user, so they are never allowed to contradict each
 * other: an untrusted device cannot stay open for days, and trusting one means more than an hour.
 */
export function lockPreference(trusted: boolean, minutes: number): LockPreference {
  const known = AUTO_LOCK_MINUTES.some((option) => option === minutes);
  if (trusted)
    return {
      trusted,
      minutes: known && minutes > UNTRUSTED_MAX_MINUTES ? minutes : TRUSTED_DEFAULT_MINUTES,
    };
  return {
    trusted,
    minutes: known && minutes <= UNTRUSTED_MAX_MINUTES ? minutes : DEFAULT_AUTO_LOCK_MINUTES,
  };
}

/** The durations offered for each kind of device. */
export const lockOptions = (trusted: boolean) =>
  AUTO_LOCK_MINUTES.filter((minutes) => minutes > UNTRUSTED_MAX_MINUTES === trusted);

const ACTIVITY_EVENTS = ["pointerdown", "keydown", "touchstart", "wheel"] as const;
const CHECK_INTERVAL_MS = 10_000;
/** Scrolling fires constantly; other tabs do not need to know more often than this. */
const SHARE_INTERVAL_MS = 5_000;

export type LockMessage = { type: "lock"; ownerId: string };
export const LOCK_CHANNEL = "chlatwork-vault";

/** Tells every other open tab of this account to drop its keys and decrypted records. */
export function broadcastLock(ownerId: string) {
  if (typeof BroadcastChannel === "undefined") return;
  const channel = new BroadcastChannel(LOCK_CHANNEL);
  channel.postMessage({ type: "lock", ownerId } satisfies LockMessage);
  channel.close();
}

type LockOptions = {
  ownerId: string;
  timeoutMs: () => number;
  onLock: () => void;
  now?: () => number;
  /** Activity in the other tabs of this account, which keeps this one open too. */
  shared?: { lastActivity(now: number): number; recordActivity(now: number): void };
};

/**
 * Locks after inactivity. Phones freeze timers in background tabs, so elapsed wall-clock time is
 * also checked the moment the page becomes visible again.
 */
export class VaultLockService {
  #lastActivity = 0;
  #timer: ReturnType<typeof setInterval> | undefined;
  #channel: BroadcastChannel | undefined;
  #lastShared = 0;
  readonly #options: LockOptions;

  constructor(options: LockOptions) {
    this.#options = options;
  }

  start() {
    this.stop();
    this.#lastActivity = this.#now();
    this.#share();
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
    if (this.#lastActivity - this.#lastShared >= SHARE_INTERVAL_MS) this.#share();
  };

  #share() {
    this.#lastShared = this.#lastActivity;
    this.#options.shared?.recordActivity(this.#lastActivity);
  }

  #expired = () => {
    const now = this.#now();
    const last = Math.max(this.#lastActivity, this.#options.shared?.lastActivity(now) ?? 0);
    return now - last >= this.#options.timeoutMs();
  };

  #check = () => {
    if (this.#expired()) this.#options.onLock();
  };
}
