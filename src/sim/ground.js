// The land: a square of cells that go from living to bare. In the first two size
// classes that's for good. In the third, roots and water bring it back.
import { GROUND, FOLD_SCALE } from "../data/tuning.js";

export const BARE = 0;
export const GRASS = 1;
export const FLOWER = 2;
export const BUSH = 3;
export const FENCE = 4;
export const ROOT = 5;
export const WATER = 6;

export class Ground {
  constructor(tier, seed) {
    this.tier = tier;
    this.info = GROUND[tier];
    this.size = this.info.size;
    this.seed = seed;
    this.cells = new Uint8Array(this.size * this.size);
    this.version = 0;
    this.dirty = []; // cells changed since the view last looked
    const n = this.size;
    for (let y = 0; y < n; y++) {
      for (let x = 0; x < n; x++) {
        const petals = noise(x * 0.11, y * 0.11, seed);
        const woods = noise(x * 0.075 + 40, y * 0.075, seed + 7);
        const speck = hash(x, y, seed + 3);
        let type = GRASS;
        if (petals > 0.64 && speck < 0.42) type = FLOWER;
        if (woods > 0.63 && speck > 0.62) type = BUSH;
        this.cells[y * n + x] = type;
      }
    }
  }

  // Bare ring around the start, so the first thing seen is a machine in a lawn.
  clear(cx, cy, radius) {
    for (let y = Math.floor(cy - radius); y <= cy + radius; y++)
      for (let x = Math.floor(cx - radius); x <= cx + radius; x++) if (Math.hypot(x + 0.5 - cx, y + 0.5 - cy) < radius) this.set(x, y, BARE);
  }

  fence() {
    const n = this.size;
    for (let i = 0; i < n; i++) for (const [x, y] of [[i, 0], [i, n - 1], [0, i], [n - 1, i]]) this.cells[y * n + x] = FENCE;
  }

  get(x, y) {
    return x < 0 || y < 0 || x >= this.size || y >= this.size ? -1 : this.cells[y * this.size + x];
  }

  at(px, py) {
    return this.get(Math.floor(px), Math.floor(py));
  }

  set(x, y, type) {
    if (x < 0 || y < 0 || x >= this.size || y >= this.size) return;
    const index = y * this.size + x;
    if (this.cells[index] === type) return;
    this.cells[index] = type;
    this.version++;
    this.dirty.push(index);
  }

  bareShare() {
    let bare = 0;
    for (const type of this.cells) if (type === BARE) bare++;
    return bare / this.cells.length;
  }

  // The land one size class up, with the old parcel shrunk into the middle, scars and all.
  widen(seed) {
    const next = new Ground(this.tier + 1, seed);
    const span = Math.round(this.size / FOLD_SCALE);
    const start = Math.floor((next.size - span) / 2);
    for (let y = 0; y < span; y++) {
      for (let x = 0; x < span; x++) {
        const edge = x === 0 || y === 0 || x === span - 1 || y === span - 1;
        const x0 = Math.floor((x / span) * this.size);
        const y0 = Math.floor((y / span) * this.size);
        let bare = 0;
        for (let j = 0; j < 3; j++) for (let i = 0; i < 3; i++) if (this.get(x0 + i, y0 + j) === BARE) bare++;
        next.cells[(start + y) * next.size + start + x] = edge ? FENCE : bare >= 5 ? BARE : GRASS;
      }
    }
    next.origin = start;
    return next;
  }
}

export function hash(x, y, seed) {
  let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(seed | 0, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

export function noise(x, y, seed) {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const fade = (t) => t * t * (3 - 2 * t);
  const u = fade(x - xi);
  const v = fade(y - yi);
  const mix = (a, b, t) => a + (b - a) * t;
  return mix(
    mix(hash(xi, yi, seed), hash(xi + 1, yi, seed), u),
    mix(hash(xi, yi + 1, seed), hash(xi + 1, yi + 1, seed), u),
    v
  );
}
