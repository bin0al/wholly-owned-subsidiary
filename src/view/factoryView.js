// Draws a running factory anywhere, at any size: on a hull, or inside a tile of
// another one. Also draws products, which look the same on a belt and in the air.
import * as THREE from "three";
import { CORES, LAYERS, PARTS, KINDS } from "../data/parts.js";
import { GRID } from "../data/tuning.js";
import { bound, opposite } from "../sim/factory.js";
import { peel, unpack } from "../sim/product.js";
import { INK, Swarm, within } from "./ink.js";
import { along } from "./along.js";
import { parts } from "./models.js";

const QUARTER = Math.PI / 2;
const BELTS = ["belt", "bendRight", "bendLeft"];

const clamp = (t) => Math.max(0, Math.min(1, t));
const smooth = (t) => clamp(t) ** 2 * (3 - 2 * clamp(t));
const mix = (from, to, t) => from + (to - from) * t;
const BAY = 3.55; // from the middle of a factory to where its crates are opened and packed, in cells
const BOX = 0.95;

const DEEP = 3; // how many floors are drawn below the outermost one in view
const pool = Array.from({ length: 12 }, () => new THREE.Matrix4());

export class FactoryView {
  constructor(scene) {
    const most = { belt: 3000, bendRight: 1200, bendLeft: 1200, chevron: 2400, plate: 200, layer: 7000, coreF: 6000, coreP: 6000, coreS: 6000, carton: 2400, chute: 500, cursor: 4, tag: 240, sub: 260, gate: 600, guest: 40, cutout: 60 };
    this.swarms = {};
    for (const [name, make] of Object.entries(parts)) {
      const tiny = ["layer", "coreF", "coreP", "coreS", "chevron"].includes(name);
      this.swarms[name] = new Swarm(scene, make(), most[name] || 400, { outlined: !tiny && !BELTS.includes(name), shadow: !["plate", "chevron", ...BELTS].includes(name) });
    }
    this.pixels = 1e4; // how many one unit of world covers on screen
    this.quiet = 0; // how many of the outermost factories are drawn without their goods
    this.trail = new Set(); // the subsidiaries you're inside of, seen without their fronts
    this.flat = 1; // how tall everything beside them stands: next to nothing, so it can't get in the way
    this.held = new Map(); // subsidiaries being looked at, and how much bigger each is for it
  }

  // `matrix` maps the grid: one unit a cell, centred, front toward +x.
  drawFactory(factory, matrix, depth = 0) {
    const { swarms } = this;
    // One cell on screen. Under a pixel or two there's nothing to see inside a tile.
    const dots = this.pixels * Math.hypot(matrix.elements[0], matrix.elements[1], matrix.elements[2]);
    const goods = depth >= this.quiet && dots > 2.2;
    if (dots < 0.7) return;
    const here = pool[depth * 2];
    const middle = (GRID - 1) / 2;
    const low = depth < this.quiet ? this.flat : 1;
    for (const cell of factory.cells) {
      if (!cell) continue;
      const x = middle - cell.y;
      const z = cell.x - middle;
      const a = cell.d * QUARTER;
      const { part } = cell;
      if (part === "belt") {
        this.drawBelt(cell, factory.ticks, matrix, x, z, here, dots > 6);
      } else if (cell.cutout) {
        swarms.cutout.add(within(matrix, x, 0, z, a + Math.PI, 1, low, 1, here));
      } else if (part === "sub") {
        // The whole tile hops when a crate ships, belts and all.
        // And the one under the cursor is held up, so you can see what's in it.
        const held = this.held.get(cell.nested) || 0;
        const size = 1 + held;
        const hop = held * 0.55 + (depth < this.quiet ? 0 : Math.sin((cell.worked / 10) * Math.PI) * 0.1); // not while you're standing in it
        const inside = this.trail.has(cell.nested);
        const tall = inside ? 1 : low;
        swarms[inside ? "shell" : cell.nested.def.gen > (factory.def.gen || 0) ? "guest" : "sub"].add(within(matrix, x, hop, z, a, size, size * tall, size, here));
        for (const d of cell.outs) swarms[inside ? "gap" : "gate"].add(within(matrix, x, hop, z, d * QUARTER, size, size * tall, size, here));
        const inner = pool[depth * 2 + 1];
        within(matrix, x, 0.105 * size * tall + hop, z, a, (0.84 * size) / GRID, (0.84 * size * tall) / GRID, (0.84 * size) / GRID, inner);
        if (depth < DEEP) this.drawFactory(cell.nested, inner.clone(), depth + 1);
      } else {
        const stamp = cell.worked > 0 ? 1 - Math.sin((cell.worked / 10) * Math.PI) * 0.22 : 1;
        swarms[part].add(within(matrix, x, 0, z, part === "bridge" ? 0 : a, 1, stamp * low, 1, here));
      }
      if (goods) this.drawItems(cell, matrix, x, z, depth);
    }
    KINDS.forEach((kind) => {
      const lane = CORES[kind].chute - middle;
      swarms.chute.add(within(matrix, middle + 0.72, 0, lane, 0, 1, 1, 1, here), CORES[kind].ink);
      const { queue } = factory.chutes[kind];
      if (goods && depth < this.quiet + 2) queue.forEach((product, i) => this.drawProduct(product, matrix, middle + 0.76, 0.2 + i * 0.16, lane, 0, 0.42, depth + 1));
    });
  }

  // What happens at the walls of the factory you're standing in. A crate is opened at the front and what was in it goes
  // to the chutes, in whatever was around the crate. What leaves by one side goes into a box there, and four make a crate.
  // `tile` is what holds it in `parent`. `part` is how far the slower floor outside is through its tick. `ages` says how
  // long ago each side's box last got something.
  drawBays(tile, parent, matrix, part, ages) {
    const { swarms } = this;
    const here = pool[9];
    const pad = (side) => swarms.bay.add(within(matrix, Math.cos(side * QUARTER) * BAY, 0, Math.sin(side * QUARTER) * BAY, 0, 1, 1, 1, here));
    const inward = (d) => (d - tile.d + 4) % 4;
    const corner = (i, count) => {
      const angle = (i / count) * Math.PI * 2 + Math.PI / 4;
      const out = BOX * (count === 4 ? 0.31 : count === 1 ? 0 : 0.26);
      return [Math.cos(angle) * out, BOX * 0.27, Math.sin(angle) * out];
    };
    pad(0);
    if (tile.inbox) {
      const t = (tile.wait + part) / PARTS.belt.time;
      const from = tile.last < 0 ? 0 : inward(tile.last);
      const come = smooth(t / 0.45);
      const open = smooth((t - 0.58) / 0.42);
      const angle = (from === 3 ? -1 : from) * QUARTER * (1 - come);
      const far = BAY + (1 - come) * 1.6;
      const [x, z] = [Math.cos(angle) * far, Math.sin(angle) * far];
      const contents = unpack(tile.inbox);
      if (!open || !contents) this.drawProduct(tile.inbox, matrix, mix(x, 2.76, contents ? 0 : open), 0, mix(z, CORES[tile.inbox.kind].chute - 2, contents ? 0 : open), 0, contents ? BOX : 0.42, 0);
      else {
        const flat = BOX * (1 - open);
        if (flat > 0.05) swarms.carton.add(within(matrix, x, 0, z, 0, flat, flat, flat, here));
        contents.forEach((item, i) => {
          const [dx, dy, dz] = corner(i, contents.length);
          const lift = Math.sin(open * Math.PI) * 0.5;
          this.drawProduct(item, matrix, mix(x + dx, 2.76, open), mix(dy, 0.2, open) + lift, mix(z + dz, CORES[item.kind].chute - 2, open), 0, mix(BOX * 0.42, 0.42, open), 1);
        });
      }
    }
    for (const side of [1, 2, 3]) {
      const [box, ready] = [tile.boxes[side], tile.ready[side]];
      if (!tile.nested.openings.includes(side) && !box.length && !ready) continue;
      pad(side);
      // An old company hands on loose what it was handed loose, so there's no box around it.
      const pack = (items, x, z, loose) => {
        if (!loose) swarms.carton.add(within(matrix, x, 0, z, 0, BOX, BOX, BOX, here));
        items.forEach((item, i) => {
          let [dx, y, dz] = loose ? [0, 0.08, 0] : corner(i, 4);
          [dx, dz] = [x + dx, z + dz];
          if (i === items.length - 1 && ages[side] < 12) {
            // Out of the barrel it left by, and into the box.
            const across = tile.via[side] - 2;
            const t = smooth((ages[side] + 1) / 12);
            const [bx, bz] = side === 2 ? [-2.8, across] : [-across, side === 1 ? 2.8 : -2.8];
            [dx, dz] = [mix(bx, dx, t), mix(bz, dz, t)];
            y = mix(0.45, y, t) + Math.sin(t * Math.PI) * 0.35;
          }
          this.drawProduct(item, matrix, dx, y, dz, 0, loose ? 0.62 : BOX * 0.42, 1);
        });
      };
      const gone = ready ? clamp(1 - (tile.pace[side] - part) / PARTS.belt.time) : 1;
      if (ready) {
        // Straight out, or round to whichever side the lines outside take it from.
        const way = parent.outlet(tile, side);
        const to = way === undefined ? side : inward(way);
        const turn = ((to - side + 6) % 4) - 2;
        const angle = (side + turn * smooth((gone - 0.25) / 0.4)) * QUARTER;
        const far = BAY + smooth((gone - (turn ? 0.6 : 0.25)) / (turn ? 0.4 : 0.75)) * (way === undefined ? 1.1 : 2.4);
        const boxed = ready.type === "crate";
        pack(boxed ? ready.items : [ready], Math.cos(angle) * far, Math.sin(angle) * far, !boxed);
      }
      if (gone > 0.5 || box.length) pack(box, Math.cos(side * QUARTER) * BAY, Math.sin(side * QUARTER) * BAY, tile.loose);
    }
  }

  // A belt takes the shape of what feeds it: straight, round a corner, or several lines joining.
  drawBelt(cell, ticks, matrix, x, z, here, arrows) {
    const { swarms } = this;
    const back = opposite(cell.d);
    const ways = cell.feeds.length ? cell.feeds : [back];
    const stuck = cell.slots[0].item && cell.slots[0].t >= PARTS.belt.time;
    const flow = stuck ? 0.25 : ((ticks / PARTS.belt.time) % 1) / 2;
    for (const from of ways) {
      const shape = from === back ? "belt" : (from - cell.d + 4) % 4 === 1 ? "bendRight" : "bendLeft";
      swarms[shape].add(within(matrix, x, 0, z, cell.d * QUARTER, 1, 1, 1, here));
      if (!arrows) continue;
      const joins = from !== (ways.includes(back) ? back : ways[0]);
      for (const t of [flow, flow + 0.5]) {
        if (joins && t > 0.4) continue; // from there on it's the main line's
        const spot = along(from, cell.d, t);
        swarms.chevron.add(within(matrix, x + spot.x, 0, z + spot.z, spot.a, 1, 1, 1, here));
      }
    }
  }

  drawItems(cell, matrix, x, z, depth) {
    const time = cell.spec.time || 12;
    for (const slot of cell.slots) {
      if (!slot.item) continue;
      const t = Math.min(1, slot.t / time);
      if (cell.part === "belt" || cell.cutout) {
        const spot = along(slot.from === cell.d ? opposite(cell.d) : slot.from, cell.d, 0.01 + t * 0.98);
        this.drawProduct(slot.item, matrix, x + spot.x, 0.08, z + spot.z, 0, 0.62, depth);
        continue;
      }
      // In from one side to the middle, out through the other.
      const side = t < 0.5 ? slot.from : bound(cell, slot);
      const far = Math.abs(t - 0.5) * 0.98;
      const lift = cell.part === "bridge" && slot.from % 2 ? 0.24 : 0.08;
      this.drawProduct(slot.item, matrix, x + Math.cos(side * QUARTER) * far, lift, z + Math.sin(side * QUARTER) * far, 0, 0.62, depth);
    }
    cell.hold.forEach((product, i) => this.drawProduct(product, matrix, x - 0.06, 0.62, z + (i - 0.5) * 0.24, 0, 0.26, depth + 1));
  }

  // From a machine to the chute it's for, high enough to clear everything in between.
  drawReturn(product, matrix, column, row, t) {
    const middle = (GRID - 1) / 2;
    const go = smooth(t);
    this.drawProduct(product, matrix, mix(middle - row, middle + 0.76, go), 0.35 + Math.sin(go * Math.PI) * 1.5, mix(column - middle, CORES[product.kind].chute - middle, go), 0, 0.62, 1);
  }

  // A stack of coloured trays, outermost layer at the bottom, contents on top.
  drawProduct(product, matrix, x, y, z, a, size, depth = 0) {
    const { swarms } = this;
    const here = pool[8];
    const { ops, heart } = peel(product);
    const shown = Math.min(ops.length, 5);
    const step = shown > 3 ? 0.13 : 0.17;
    for (let i = 0; i < shown; i++) {
      const width = size * (1 - i * step);
      swarms.layer.add(within(matrix, x, y + i * size * 0.13, z, a, width, size * 0.15, width, here), LAYERS[ops[i]].ink);
    }
    y += shown * size * 0.13;
    size *= 1 - shown * step;
    if (heart.type === "core") {
      const scale = size * (shown ? 0.86 : 0.74);
      swarms[`core${heart.kind}`].add(within(matrix, x, y, z, a, scale, scale, scale, here));
      return;
    }
    swarms.carton.add(within(matrix, x, y, z, a, size, size, size, here));
    if (depth > 2) return;
    const { items } = heart;
    items.forEach((item, i) => {
      const angle = a + (i / items.length) * Math.PI * 2 + Math.PI / 4;
      const out = size * (items.length === 4 ? 0.31 : 0.26);
      this.drawProduct(item, matrix, x + Math.cos(angle) * out, y + size * 0.27, z + Math.sin(angle) * out, a, size * 0.42, depth + 1);
    });
  }

  // One subsidiary comes up, and the others go back down.
  hold(chosen, most) {
    if (chosen && !this.held.has(chosen)) this.held.set(chosen, 0);
    for (const [factory, up] of this.held) {
      const next = up + ((factory === chosen ? most : 0) - up) * 0.2;
      if (factory !== chosen && next < 0.01) this.held.delete(factory);
      else this.held.set(factory, next);
    }
  }

  drawCursor(matrix, x, y, lift, ink, under) {
    const middle = (GRID - 1) / 2;
    const held = this.held.get(under) || 0;
    const size = 1 + held;
    this.swarms.cursor.add(within(matrix, middle - y, lift + held * 0.4, x - middle, 0, size, 1, size, pool[9]), ink);
  }

  drawGhost(matrix, hand, x, y, d, lift) {
    const middle = (GRID - 1) / 2;
    const part = hand.startsWith("sub:g") ? "guest" : hand.split(":")[0];
    this.swarms[part].add(within(matrix, middle - y, lift, x - middle, part === "bridge" ? 0 : d * QUARTER, 0.8, 0.8, 0.8, pool[9]), INK.paper, INK.paper, 0.35);
  }
}
