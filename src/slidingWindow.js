/**
 * Maintains last N samples per proxy in-memory.
 * Sample shape: { successRate, medianMs, p95Ms, timestamp }
 */
export class SlidingWindowStore {
  constructor(size = 5) {
    this.size = size;
    this.map = new Map(); // proxy -> Array<Sample>
  }

  push(proxy, sample) {
    const arr = this.map.get(proxy) ?? [];
    arr.push({ ...sample, timestamp: Date.now() });
    if (arr.length > this.size) arr.splice(0, arr.length - this.size);
    this.map.set(proxy, arr);
  }

  get(proxy) {
    return this.map.get(proxy) ?? [];
  }

  entries() {
    return Array.from(this.map.entries());
  }

  aggregated(proxy) {
    const samples = this.get(proxy);
    if (!samples.length) return null;
    const avg = (k) => samples.reduce((a, s) => a + (Number.isFinite(s[k]) ? s[k] : 0), 0) / samples.length;
    return {
      proxy,
      samples: samples.length,
      successRate: avg('successRate'),
      medianMs: avg('medianMs'),
      p95Ms: avg('p95Ms'),
    };
  }

  aggregatedAll() {
    return this.entries().map(([proxy]) => this.aggregated(proxy)).filter(Boolean);
  }
}
