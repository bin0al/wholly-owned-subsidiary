// The factory editor: a cursor, a part in hand, and a drag. Mouse, keyboard,
// gamepad and bots all go through the same few commands.
import { PARTS, FREE_PARTS } from "../data/parts.js";
import { GRID } from "../data/tuning.js";
import { at, DX, DY, opposite, exits, takesFrom, openingsOf, survey, unique } from "./factory.js";
import { appoint, isGuest } from "./company.js";

const isFree = (hand) => Boolean(PARTS[hand]?.free);

export class Builder {
  constructor(defs, topId, pool, earned = []) {
    this.defs = defs;
    this.free = [...FREE_PARTS, ...earned]; // as many as you like of these
    this.pool = pool; // spare parts: { fry: 1, "sub:1": 1 }
    this.path = [topId]; // which factory we're looking at, outermost first
    this.trail = []; // the tile each one after the first was opened from
    this.x = 2;
    this.y = 2;
    this.hand = "belt";
    this.d = 2;
    this.drag = null;
    this.edits = 0;
    this.refresh();
  }

  get def() {
    return this.defs[this.path[this.path.length - 1]];
  }

  get cell() {
    return this.def.cells[at(this.x, this.y)];
  }

  // Free parts first, then whatever's spare.
  get tray() {
    return [...this.free, ...Object.keys(this.pool).filter((part) => this.pool[part] > 0).sort()];
  }

  count(part) {
    return isFree(part) ? Infinity : this.pool[part] || 0;
  }

  // A factory can't go anywhere inside itself. Otherwise it could own itself.
  fits(hand) {
    const [, sub] = hand.split(":");
    if (!sub) return true;
    const has = (id) => id === this.def.id || this.defs[id].cells.some((cell) => cell?.sub && has(cell.sub));
    return !has(sub) && (isGuest(this.defs[sub]) || isGuest(this.def) || this.defs[sub].tier < this.def.tier);
  }

  // The size class of what reaches this floor: one down for every floor we've gone in.
  get tier() {
    return Math.max(1, this.defs[this.path[0]].tier - this.trail.length);
  }

  hold(part) {
    if (this.count(part)) this.hand = part;
  }

  cycle(step) {
    const tray = this.tray;
    this.hand = tray[(tray.indexOf(this.hand) + step + tray.length) % tray.length];
  }

  touch() {
    this.def.version++;
    this.edits++;
    if (this.hosting) appoint(this.defs);
    this.refresh();
  }

  refresh() {
    this.report = survey(this.defs, this.path[this.path.length - 1], 24, { tier: this.tier, copy: this.copied, hull: this.path.length === 1 });
  }

  setCursor(x, y) {
    x = Math.max(0, Math.min(GRID - 1, x));
    y = Math.max(0, Math.min(GRID - 1, y));
    while (this.x !== x || this.y !== y) {
      const d = this.x !== x ? (x > this.x ? 1 : 3) : y > this.y ? 2 : 0;
      this.move(d);
    }
  }

  move(d) {
    if (this.drag) this.lay(d);
    const index = at(this.x + DX[d], this.y + DY[d]);
    if (index < 0) return;
    this.x += DX[d];
    this.y += DY[d];
    if (this.drag) {
      this.drag.moved = true;
      // Leave the end of the line pointing the way it was going.
      if (!this.cell) this.put("belt", d);
    }
  }

  // The cell as it runs, which knows what it's connected to.
  running(x = this.x, y = this.y) {
    const index = at(x, y);
    return index < 0 ? null : this.report.factory.cells[index];
  }

  // Dragging points the cell we're leaving toward the one we're entering.
  // A subsidiary with one way out turns like any machine. With more, turning it would upset the others.
  lay(d) {
    const cell = this.cell;
    if (!cell) this.put("belt", d);
    else if (!exits(this.running()).includes(d)) {
      const { doors } = this.running();
      if (!doors || doors.length === 1) {
        cell.d = doors ? (cell.d + d - doors[0] + 4) % 4 : d;
        this.touch();
      }
    }
    this.drag.moved = true;
  }

  // A factory faces what feeds it, unless another way round keeps more of the lines here running.
  facing(sub) {
    const doors = openingsOf(this.defs, sub);
    const fed = [0, 1, 2, 3].filter((side) => {
      const from = this.running(this.x + DX[side], this.y + DY[side]);
      return from && exits(from).includes(opposite(side));
    });
    const on = this.cell && this.cell.part !== "bridge" && this.cell.part !== "sub" ? this.cell.d : -1;
    const cost = (d) => {
      const open = doors.map((side) => (side + d) % 4);
      return fed.filter((side) => open.includes(side)).length * 2 + (open.includes(on) ? 0 : 1);
    };
    const front = opposite(this.guess());
    return [0, 2, 1, 3].map((turn) => (front + turn) % 4).reduce((best, d) => (cost(d) < cost(best) ? d : best));
  }

  // What a part would become here: turned along the line.
  shaped(hand) {
    const [part, sub] = hand.split(":");
    if (sub) return this.tile(hand, this.facing(sub));
    const { cell } = this;
    return { part, d: cell && cell.part !== "bridge" && cell.part !== "sub" ? cell.d : this.guess() };
  }

  // Where to offer a new part: over the plain belt nearest the middle where one press costs nothing you fire,
  // or else where it costs least.
  suggest(hand) {
    const far = (index) => Math.abs((index % GRID) - 2) + Math.abs(Math.floor(index / GRID) - 2);
    const spots = this.def.cells.flatMap((cell, index) => (cell?.part === "belt" ? [index] : [])).sort((a, b) => far(a) - far(b));
    const value = (def) => {
      const sides = survey({ ...this.defs, [def.id]: def }, def.id, 10, { tier: this.tier, copy: this.copied }).fired.map((side) => (side || []).reduce((sum, { product, rate }) => sum + product.price * rate, 0));
      return sides.reduce((sum, side) => sum + side, 0) + sides.filter(Boolean).length * 100;
    };
    const now = value(this.def) * 0.98;
    let best;
    let most = -1;
    const { x, y } = this;
    for (const index of spots) {
      [this.x, this.y] = [index % GRID, Math.floor(index / GRID)];
      const cells = [...this.def.cells];
      cells[index] = this.shaped(hand);
      const left = value({ ...this.def, cells });
      if (left > most) [best, most] = [index, left];
      if (left >= now) break;
    }
    [this.x, this.y] = [x, y];
    return best;
  }

  press() {
    const cell = this.cell;
    this.drag = { moved: false, fresh: !cell };
    if (this.hand === "belt") {
      if (!cell) this.put("belt", this.guess());
      return;
    }
    if (cell && samePart(cell, this.hand)) return;
    if (cell && cell.part === "sub") return;
    this.put(this.hand, this.shaped(this.hand).d);
    this.drag.fresh = true;
  }

  // A press that went nowhere opens a subsidiary. It doesn't turn a machine: a second tap to be sure
  // used to point the one just placed somewhere else, and could silence every gun.
  release() {
    const drag = this.drag;
    this.drag = null;
    if (!drag || drag.moved || drag.fresh || !this.cell) return;
    if (this.cell.part === "sub") this.enter();
  }

  put(hand, d) {
    if (!this.count(hand) || !this.fits(hand)) return false;
    this.take();
    if (!isFree(hand)) {
      this.pool[hand]--;
      if (!this.pool[hand] && this.hand === hand) this.hand = "belt";
    }
    this.def.cells[at(this.x, this.y)] = this.tile(hand, d);
    this.touch();
    return true;
  }

  // A second tile of the same factory is a copy of it, which only matters to a company that can't be copied.
  tile(hand, d) {
    const [part, sub] = hand.split(":");
    if (!sub) return { part, d };
    const copy = this.hosting && !this.defs[sub].top && Object.values(this.defs).some((def) => def.cells.some((cell) => cell?.sub === sub && !cell.copy));
    return { part, d, sub, ...(copy && { copy }) };
  }

  get hosting() {
    return Object.values(this.defs).some(isGuest);
  }

  // Lifts whatever's under the cursor back into the tray.
  take() {
    const cell = this.cell;
    if (!cell) return null;
    const part = cell.part === "sub" ? `sub:${cell.sub}` : cell.part;
    this.def.cells[at(this.x, this.y)] = null;
    if (!isFree(part)) this.pool[part] = (this.pool[part] || 0) + 1;
    return part;
  }

  // Lifting a machine out leaves belt behind, so the line it stood on still runs.
  remove() {
    const cell = this.cell;
    const { factory } = this.report;
    const was = this.running();
    const part = this.take();
    if (!part) return;
    if (!isFree(part)) {
      this.hand = part;
      const back = opposite(cell.d);
      const on = cell.part === "sub" ? [back, ...was.outs].find((d) => was.outs.includes(d) && factory.leads(was, d)) ?? back : cell.d;
      this.def.cells[at(this.x, this.y)] = { part: "belt", d: on };
    }
    this.touch();
  }

  rotate() {
    if (!this.cell || this.cell.part === "bridge") return;
    this.cell.d = (this.cell.d + 1) % 4;
    this.touch();
  }

  // Whether we're in a franchise, which has no old company of its own: only a picture of one.
  get copied() {
    return this.trail.reduce((copied, tile, i) => {
      const [floor, next] = [this.defs[this.path[i]], this.defs[this.path[i + 1]]];
      return !unique(next, floor) && (copied || Boolean(floor.cells[tile]?.copy));
    }, false);
  }

  get cardboard() {
    const { cell } = this;
    return Boolean(cell?.sub && this.copied && unique(this.defs[cell.sub], this.def));
  }

  enter() {
    if (this.cell?.part !== "sub" || this.cardboard) return false;
    this.path.push(this.cell.sub);
    this.trail.push(at(this.x, this.y));
    this.x = 2;
    this.y = 2;
    this.refresh();
    return true;
  }

  leave() {
    if (this.path.length === 1) return false;
    this.path.pop();
    const from = this.trail.pop();
    this.x = from % GRID;
    this.y = Math.floor(from / GRID);
    this.refresh();
    return true;
  }

  // The way a new part should face: along whatever already feeds this cell.
  guess() {
    for (const d of [2, 1, 3, 0]) {
      const feeder = this.running(this.x - DX[d], this.y - DY[d]);
      if (feeder && exits(feeder).includes(d)) return d;
    }
    for (const d of [2, 1, 3, 0]) {
      const next = this.running(this.x + DX[d], this.y + DY[d]);
      if (next && takesFrom(next, opposite(d))) return d;
    }
    return 2;
  }
}

function samePart(cell, hand) {
  const [part, sub] = hand.split(":");
  return cell.part === part && cell.sub === sub;
}
