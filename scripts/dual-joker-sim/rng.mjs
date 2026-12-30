/**
 * Deterministic pseudo-random numbers for the dual-Joker simulation.
 *
 * The whole point of this harness is that two people running the same command
 * get the same numbers, so randomness is *seeded* and the generator is written
 * out rather than taken from a library: mulberry32 is 32 bits of state, one
 * multiply-xor round, and it is identical on every machine and every Node
 * version, which `Math.random()` is not.
 *
 * Nothing here is imported by the game. This directory is research only.
 */

/** A generator with 32 bits of state and a native uint32 output. */
export function rng(seed) {
  let state = seed >>> 0
  if (state === 0) state = 0x9e3779b9
  return function next() {
    state = (state + 0x6d2b79f5) >>> 0
    let t = state
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** Turn a string into a stable 32-bit seed (FNV-1a), so cell ids seed themselves. */
export function seedFrom(text) {
  let h = 0x811c9dc5
  for (let i = 0; i < text.length; i += 1) {
    h ^= text.charCodeAt(i)
    h = Math.imul(h, 0x01000193)
  }
  return h >>> 0
}

/** Uniform integer in [0, n). */
export function int(next, n) {
  return Math.floor(next() * n) % n
}

/** True with probability p. */
export function chance(next, p) {
  return next() < p
}

/** Fisher–Yates, in place, driven by the seeded generator. */
export function shuffle(next, list) {
  for (let i = list.length - 1; i > 0; i -= 1) {
    const j = int(next, i + 1)
    const tmp = list[i]
    list[i] = list[j]
    list[j] = tmp
  }
  return list
}

/**
 * Wilson score interval for a binomial proportion.
 *
 * Chosen over the normal approximation because several cells sit near 0% or
 * 100% (a 4-seat table with two Jokers is close to unwinnable for detectives),
 * where the textbook interval produces bounds outside [0, 1] and looks precise
 * when it is not.
 */
export function wilson(successes, trials, z = 1.959963984540054) {
  if (trials === 0) return { low: 0, high: 0, p: 0 }
  const p = successes / trials
  const z2 = z * z
  const denominator = 1 + z2 / trials
  const centre = p + z2 / (2 * trials)
  const spread = z * Math.sqrt((p * (1 - p)) / trials + z2 / (4 * trials * trials))
  return {
    p,
    low: Math.max(0, (centre - spread) / denominator),
    high: Math.min(1, (centre + spread) / denominator),
  }
}

/** Mean and population standard deviation, for the continuous columns. */
export function stats(values) {
  if (values.length === 0) return { mean: 0, sd: 0, n: 0 }
  const mean = values.reduce((a, b) => a + b, 0) / values.length
  const variance = values.reduce((a, b) => a + (b - mean) ** 2, 0) / values.length
  return { mean, sd: Math.sqrt(variance), n: values.length }
}
