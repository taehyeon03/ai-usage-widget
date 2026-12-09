// Usage pace: how fast a limit is being used and when it would run out.
// Samples are kept locally (localStorage) so the recent rate survives restarts.

export type LimitKey = "primary" | "weekly" | "monthly";

type Sample = { t: number; u: number };

export type PaceEstimate = {
  /** Percent of the limit used per hour, or null when unknown. */
  ratePerHour: number | null;
  /** When the limit hits 100% at this rate; null if it won't before reset or rate unknown. */
  exhaustAt: Date | null;
  /** Expected percent used when the window resets, at this rate. */
  projectedAtReset: number | null;
  /** Where usage would be now if spread evenly over the window (0-100). */
  evenPacePercent: number | null;
  resetAt: Date | null;
};

const STORAGE_KEY = "monitorai:usage-history";
const MAX_SAMPLE_AGE_MS = 35 * 24 * 3_600_000;
const MAX_SAMPLES = 400;
const HOUR = 3_600_000;

const WINDOW_MS: Record<LimitKey, number> = {
  primary: 5 * HOUR,
  weekly: 7 * 24 * HOUR,
  monthly: 30 * 24 * HOUR
};

let cache: Record<string, Sample[]> | null = null;

function load(): Record<string, Sample[]> {
  if (cache) {
    return cache;
  }
  try {
    const parsed = JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? "{}");
    cache = parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    cache = {};
  }
  return cache as Record<string, Sample[]>;
}

function save(): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(cache ?? {}));
  } catch {
    // Storage full or unavailable: pace falls back to the window average.
  }
}

export function windowLengthMs(limit: LimitKey, provider: string): number {
  return limit === "primary" && provider === "gemini" ? 24 * HOUR : WINDOW_MS[limit];
}

export function recordUsageSample(provider: string, limit: LimitKey, used: number, now = Date.now()): void {
  if (!Number.isFinite(used)) {
    return;
  }
  const store = load();
  const key = `${provider}:${limit}`;
  let samples = store[key] ?? [];
  const last = samples[samples.length - 1];

  // A drop means the window reset; old samples no longer describe this window.
  if (last && used < last.u - 0.5) {
    samples = [];
  }
  if (last && samples.length > 0 && last.u === used && now - last.t < 10 * 60_000) {
    return;
  }

  samples.push({ t: now, u: used });
  samples = samples.filter((sample) => now - sample.t <= MAX_SAMPLE_AGE_MS).slice(-MAX_SAMPLES);
  store[key] = samples;
  save();
}

export function estimatePace(
  provider: string,
  limit: LimitKey,
  used: number,
  resetAt: Date | null,
  now = Date.now()
): PaceEstimate {
  const windowMs = windowLengthMs(limit, provider);
  const untilReset = resetAt ? Math.max(0, resetAt.getTime() - now) : null;
  const elapsed = untilReset === null ? null : Math.min(windowMs, Math.max(0, windowMs - untilReset));
  const evenPacePercent = elapsed === null ? null : (elapsed / windowMs) * 100;

  const rate = recentRate(provider, limit, used, windowMs, now) ?? windowAverageRate(used, elapsed, windowMs);

  if (rate === null) {
    return { ratePerHour: null, exhaustAt: null, projectedAtReset: null, evenPacePercent, resetAt };
  }

  const hoursToReset = untilReset === null ? null : untilReset / HOUR;
  const projectedAtReset = hoursToReset === null ? null : Math.min(100, used + rate * hoursToReset);
  let exhaustAt: Date | null = null;
  if (rate > 0 && used < 100) {
    const hoursLeft = (100 - used) / rate;
    if (hoursToReset === null || hoursLeft < hoursToReset) {
      exhaustAt = new Date(now + hoursLeft * HOUR);
    }
  }

  return { ratePerHour: rate, exhaustAt, projectedAtReset, evenPacePercent, resetAt };
}

// Rate from samples in a lookback that fits the window (1h for 5h limits, 12h otherwise).
function recentRate(provider: string, limit: LimitKey, used: number, windowMs: number, now: number): number | null {
  const samples = load()[`${provider}:${limit}`] ?? [];
  const lookback = windowMs <= 6 * HOUR ? HOUR : 12 * HOUR;
  const first = samples.find((sample) => now - sample.t <= lookback);
  if (!first) {
    return null;
  }
  const spanHours = (now - first.t) / HOUR;
  if (spanHours < (windowMs <= 6 * HOUR ? 0.25 : 1)) {
    return null;
  }
  return Math.max(0, (used - first.u) / spanHours);
}

function windowAverageRate(used: number, elapsed: number | null, windowMs: number): number | null {
  if (elapsed === null || elapsed < windowMs * 0.03) {
    return null;
  }
  return used / (elapsed / HOUR);
}
