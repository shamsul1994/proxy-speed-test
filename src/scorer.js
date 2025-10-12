import { clamp } from './utils.js';

export const MAX_MS = 1000;

/** inv(t) = 1 - clamp(t / MAX_MS, 0, 1)  */
export function invTime(ms, max = MAX_MS) {
  if (!Number.isFinite(ms)) return 0;
  return 1 - clamp(ms / max, 0, 1);
}

/**
 * score = 0.35 * successRate
 *       + 0.45 * inv(medianMs)
 *       + 0.20 * inv(p95Ms)
 * Defensive rule: if successRate <= 0, score is 0.
 */
export function scoreOf({ successRate, medianMs, p95Ms }) {
  if (!Number.isFinite(successRate) || successRate <= 0) return 0;
  const s = (0.35 * successRate)
          + (0.45 * invTime(medianMs))
          + (0.20 * invTime(p95Ms));
  return Math.max(0, Math.min(1, Number.isFinite(s) ? s : 0));
}
