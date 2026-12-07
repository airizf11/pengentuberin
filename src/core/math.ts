export const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
export const clampAbs = (v: number, m: number) => clamp(v, -m, m);
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/** Damped spring state: [value, velocity]. */
export type Spring = [number, number];

export function springTo(s: Spring, target: number, k: number, damping: number) {
  s[1] += (target - s[0]) * k;
  s[1] *= damping;
  s[0] += s[1];
}

/** Small, fast, seedable PRNG (mulberry32). */
export function seededRandom(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const toDb = (rms: number) => 20 * Math.log10(Math.max(rms, 1e-7));
export const fromDb = (db: number) => Math.pow(10, db / 20);
