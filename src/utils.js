import { performance } from 'node:perf_hooks';

/** Clamp a number between [min, max] */
export const clamp = (v, min = 0, max = 1) => Math.min(max, Math.max(min, v));

/** Median of numeric array */
export function median(arr) {
  if (!arr.length) return NaN;
  const sorted = [...arr].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];
}

/** p95 of numeric array */
export function p95(arr) {
  if (!arr.length) return NaN;
  const sorted = [...arr].sort((a, b) => a - b);
  const idx = Math.ceil(0.95 * sorted.length) - 1;
  return sorted[Math.max(0, Math.min(sorted.length - 1, idx))];
}

/** Measure a function's duration in ms (high res) */
export async function timeit(fn) {
  const start = performance.now();
  try {
    const res = await fn();
    const end = performance.now();
    return { ms: Math.max(0, end - start), ok: true, value: res };
  } catch (err) {
    const end = performance.now();
    return { ms: Math.max(0, end - start), ok: false, error: err };
  }
}

/** Simple sleep */
export const sleep = (ms) => new Promise(r => setTimeout(r, ms));

/** Create an AbortController with timeout */
export function controllerWithTimeout(timeoutMs) {
  const ac = new AbortController();
  const t = setTimeout(() => ac.abort(new Error('Timeout')), timeoutMs);
  const cleanup = () => clearTimeout(t);
  return { ac, cleanup };
}
