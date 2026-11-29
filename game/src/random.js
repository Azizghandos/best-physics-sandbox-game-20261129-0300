// A tiny seeded random generator (mulberry32) so the staged screenshot
// scenes — and the demo scene every player first sees — are exactly the
// same on every load. The live game uses Math.random only for cosmetic
// things (cloud drift, dust), never for anything the player builds.

export function makeRng(seed) {
  let state = seed >>> 0;
  return function next() {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A float in [min, max). */
export function range(rng, min, max) {
  return min + rng() * (max - min);
}

/** An integer in [min, max]. */
export function int(rng, min, max) {
  return min + Math.floor(rng() * (max - min + 1));
}

/** One element of an array, picked uniformly. */
export function pick(rng, items) {
  return items[Math.floor(rng() * items.length)];
}
