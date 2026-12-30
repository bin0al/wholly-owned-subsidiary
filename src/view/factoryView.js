// Draws a running factory anywhere, at any size: on a hull, or inside a tile of
// another one. Also draws products, which look the same on a belt and in the air.
import * as THREE from "three";
import { CORES, LAYERS, PARTS, KINDS } from "../data/parts.js";
import { GRID } from "../data/tuning.js";
import { opposite, exits } from "../sim/factory.js";
import { peel } from "../sim/product.js";
import { INK, Swarm, within } from "./ink.js";
import { parts } from "./models.js";

const QUARTER = Math.PI / 2;
const pool = Array.from({ length: 12 }, () => new THREE.Matrix4());

export class FactoryView {
  constructor(scene) {
    const most = { belt: 900, chevron: 1800, plate: 200, layer: 5200, coreF: 2600, coreP: 2600, coreS: 1400, carton: 700, chute: 90, cursor: 4, tag: 160, sub: 40 };
    this.swarms = {};
    for (const [name, make] of Object.entries(parts)) {
      const tiny = ["layer", "coreF", "coreP", "coreS", "chevron"].includes(name);
      this.swarms[name] = new Swarm(scene, make(), most[name] || 90, { outlined: !tiny && name !== "belt", shadow: !["belt", "plate", "chevron"].includes(name) });
    }
    this.quiet = 0; // how many of the outermost factories are drawn without their goods
    this.frames = new Map(); // where each factory was last drawn, for the editor
  }

  // `matrix` maps the grid: one unit a cell, centred, front toward +x.
  drawFactory(factory, matrix, depth = 0) {
    this.frames.set(factory, matrix.clone());
    const { swarms } = this;
    const here = pool[depth * 2];
    const middle = (GRID - 1) / 2;
    for (const cell of factory.cells) {
      if (!cell) continue;
      const x = middle - cell.y;
      const z = cell.x - middle;
      const a = cell.d * QUARTER;
      const { part } = cell;
      if (part === "belt") {
        swarms.belt.add(within(matrix, x, 0, z, a, 1, 1, 1, here));
        const drift = (factory.ticks / PARTS.belt.time) % 1;
        const flow = cell.slots[0].item && cell.slots[0].t >= PARTS.belt.time ? 0 : drift * 0.5;
        for (const step of [-0.25, 0.25]) swarms.chevron.add(within(matrix, x + Math.cos(a) * (step + flow - 0.25 + 0.12), 0, z + Math.sin(a) * (step + flow - 0.25 + 0.12), a, 1, 1, 1, here));
      } else if (part === "sub") {
        // The whole tile hops when a crate ships, belts and all.
        const hop = Math.sin((cell.worked / 10) * Math.PI) * 0.1;
        swarms.sub.add(within(matrix, x, hop, z, a, 1, 1, 1, here));
        const inner = pool[depth * 2 + 1];
        within(matrix, x, 0.105 + hop, z, a, 0.84 / GRID, 0.84 / GRID, 0.84 / GRID, inner);
        if (depth < 3) this.drawFactory(cell.nested, inner.clone(), depth + 1);
      } else {
        const stamp = cell.worked > 0 ? 1 - Math.sin((cell.worked / 10) * Math.PI) * 0.22 : 1;
        swarms[part].add(within(matrix, x, 0, z, part === "bridge" ? 0 : a, 1, stamp, 1, here));
      }
      if (depth >= this.quiet) this.drawItems(cell, matrix, x, z, depth);
    }
    KINDS.forEach((kind) => {
      const lane = CORES[kind].chute - middle;
      swarms.chute.add(within(matrix, middle + 0.72, 0, lane, 0, 1, 1, 1, here), CORES[kind].ink);
      const { queue } = factory.chutes[kind];
      if (depth < 2 && depth >= this.quiet) queue.forEach((product, i) => this.drawProduct(product, matrix, middle + 0.76, 0.2 + i * 0.16, lane, 0, 0.42, depth + 1));
    });
  }

  drawItems(cell, matrix, x, z, depth) {
    const time = PARTS[cell.part].time || 12;
    for (const slot of cell.slots) {
      if (!slot.item) continue;
      const t = Math.min(1, slot.t / time);
      // In from one side to the middle, out through the other.
      const side = t < 0.5 ? slot.from : cell.part === "bridge" ? opposite(slot.from) : cell.part === "split" ? exits(cell)[cell.turn] : cell.d;
      const far = Math.abs(t - 0.5) * 0.98;
      const lift = cell.part === "bridge" && slot.from % 2 ? 0.24 : 0.08;
      this.drawProduct(slot.item, matrix, x + Math.cos(side * QUARTER) * far, lift, z + Math.sin(side * QUARTER) * far, 0, 0.62, depth);
    }
    cell.hold.forEach((product, i) => this.drawProduct(product, matrix, x - 0.06, 0.62, z + (i - 0.5) * 0.24, 0, 0.26, depth + 1));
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

  drawCursor(matrix, x, y, lift, ink) {
    const middle = (GRID - 1) / 2;
    this.swarms.cursor.add(within(matrix, middle - y, lift, x - middle, 0, 1, 1, 1, pool[9]), ink);
  }

  drawGhost(matrix, hand, x, y, d, lift) {
    const middle = (GRID - 1) / 2;
    const part = hand.split(":")[0];
    this.swarms[part].add(within(matrix, middle - y, lift, x - middle, part === "bridge" || part === "sub" ? 0 : d * QUARTER, 0.8, 0.8, 0.8, pool[9]), INK.paper, INK.paper, 0.35);
  }
}
