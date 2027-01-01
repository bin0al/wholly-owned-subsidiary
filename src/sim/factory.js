// The factory: a grid of parts moving products, one tick at a time.
//
// A layout ("def") is shared by every copy of it; a Factory is one running copy.
// A subsidiary tile holds a Factory of its own, which runs CRATE ticks for each
// of ours. What a factory can't do itself it asks its `env` for:
//   dock(side, lane, product) -> taken?   something left the hull
//   sink(kind, product) -> taken?         something reached a desk or chute
//   mail(side, product) -> taken?         something is to leave the outermost hull, not this one
//   spill(product)                        something had nowhere to go
import { PARTS, CORES, KINDS } from "../data/parts.js";
import { GRID, CRATE, CHUTE } from "../data/tuning.js";
import { raw, wrap, crate, unpack, rawCrate } from "./product.js";

export const DX = [0, 1, 0, -1];
export const DY = [-1, 0, 1, 0];
export const opposite = (d) => (d + 2) % 4;
export const at = (x, y) => (x < 0 || y < 0 || x >= GRID || y >= GRID ? -1 : y * GRID + x);

export function createDef(id, name, tier) {
  return { id, name, tier, version: 1, cells: new Array(GRID * GRID).fill(null) };
}

// Which sides a cell of a running factory can send things out of.
export function exits(cell) {
  if (cell.part === "split") return [(cell.d + 3) % 4, cell.d, (cell.d + 1) % 4];
  if (cell.part === "bridge") return [0, 1, 2, 3];
  if (cell.part === "sub") return cell.outs;
  return [cell.d];
}

export function takesFrom(cell, side) {
  if (cell.part === "bridge") return true;
  if (cell.part === "sub") return !cell.doors.includes(side);
  if (cell.part === "split") return side === opposite(cell.d);
  return side !== cell.d;
}

export class Factory {
  constructor(defs, defId) {
    this.defs = defs;
    this.defId = defId;
    this.cells = new Array(GRID * GRID).fill(null);
    this.chutes = Object.fromEntries(KINDS.map((kind) => [kind, { queue: [], idle: 0 }]));
    this.ticks = 0;
    this.build();
  }

  get def() {
    return this.defs[this.defId];
  }

  // Brings the running copy in line with its layout, keeping whatever it can.
  build() {
    const def = this.def;
    this.version = def.version;
    this.cells = def.cells.map((plan, index) => {
      if (!plan) return null;
      const old = this.cells[index];
      const cell = {
        index,
        x: index % GRID,
        y: Math.floor(index / GRID),
        part: plan.part,
        spec: PARTS[plan.part],
        d: plan.d,
        sub: plan.sub,
        slots: [emptySlot()],
        hold: [],
        last: -1,
        want: 0,
        turn: 0,
        wait: 0,
        worked: 0,
        feeds: [], // the sides something arrives from
        open: false, // an unboxing room with a crate on the table, or a copy already in the post
        nested: null, // a subsidiary's own factory
        inbox: null, // what it's about to open
      };
      if (plan.part === "bridge") cell.slots.push(emptySlot());
      if (plan.part === "sub") {
        const same = old && old.part === "sub" && old.sub === plan.sub;
        cell.nested = same ? old.nested : new Factory(this.defs, plan.sub);
        if (cell.nested.version !== cell.nested.def.version) cell.nested.build();
        cell.shape = cell.nested.openings;
        cell.outs = cell.doors = cell.shape.map((side) => (side + plan.d) % 4); // the sides its own lines lead out of
        cell.inbox = same ? old.inbox : null;
        cell.wait = 0;
        cell.boxes = same ? old.boxes : [null, [], [], []];
        cell.ready = same ? old.ready : [null, null, null, null];
        cell.pace = [0, 0, 0, 0];
        cell.via = [2, 2, 2, 2]; // the row or column the last thing left each side by, for show
      } else if (old && old.part !== "sub" && old.part !== "bridge" && plan.part !== "bridge" && old.slots[0].item) {
        cell.slots[0] = { ...old.slots[0], t: 0 };
        if (old.part === plan.part) [cell.hold, cell.open] = [old.hold, old.open];
      }
      return cell;
    });
    for (const cell of this.cells) if (cell?.nested) cell.outs = this.ways(cell);
    this.order = this.sort();
    for (const cell of this.cells) if (cell) cell.feeds = [0, 1, 2, 3].filter((side) => takesFrom(cell, side) && this.fed(cell, side));
    const openings = this.findOpenings();
    if (String(openings) !== String(this.openings)) this.openings = openings;
  }

  // A subsidiary sends things out where its own lines lead out. If none of those sides leads anywhere out here
  // it gets one more, so that dropping it onto a line doesn't cut it: a line that starts beside it, or else the edge.
  // Never a line that's only going past.
  ways(cell) {
    const { doors } = cell;
    if (!doors.length || doors.some((d) => this.leads(cell, d))) return doors;
    const others = [2, 1, 3, 0].map((side) => (side + cell.d) % 4).filter((d) => !doors.includes(d) && this.leads(cell, d));
    const starts = (d) => {
      const next = this.neighbour(cell, d);
      return next && !(next.part === "bridge" ? [d] : [0, 1, 2, 3]).some((side) => side !== opposite(d) && takesFrom(next, side) && this.fed(next, side));
    };
    const spare = others.find(starts) ?? others.find((d) => !this.neighbour(cell, d));
    return spare === undefined ? doors : [...doors, spare];
  }

  // The sides that lines lead out of, followed all the way from the chutes.
  findOpenings() {
    const found = new Set();
    const seen = new Set();
    const visit = (cell, from) => {
      const key = cell.index * 4 + (cell.part === "bridge" ? from : 0);
      if (seen.has(key)) return;
      seen.add(key);
      for (const d of cell.part === "bridge" ? [opposite(from)] : exits(cell)) {
        const next = this.neighbour(cell, d);
        if (next && takesFrom(next, opposite(d))) visit(next, opposite(d));
        else if (d !== 0 && at(cell.x + DX[d], cell.y + DY[d]) < 0) found.add(d);
      }
    };
    for (const kind of KINDS) {
      const first = this.cells[at(CORES[kind].chute, 0)];
      if (first && takesFrom(first, 0)) visit(first, 0);
    }
    return [1, 2, 3].filter((side) => found.has(side));
  }

  // Another copy of this factory with the same goods in the same places, all the way in.
  twin() {
    const twin = new Factory(this.defs, this.defId);
    twin.match(this);
    return twin;
  }

  match(other) {
    this.ticks = other.ticks;
    for (const kind of KINDS) this.chutes[kind] = { queue: [...other.chutes[kind].queue], idle: other.chutes[kind].idle };
    this.cells.forEach((cell, index) => {
      const from = other.cells[index];
      if (!cell || !from || from.part !== cell.part || from.sub !== cell.sub) return;
      const { slots, hold, last, want, turn, wait, worked, open } = from;
      Object.assign(cell, { slots: slots.map((slot) => ({ ...slot })), hold: [...hold], last, want, turn, wait, worked, open });
      if (!cell.nested) return;
      const { inbox, boxes, ready, pace } = from;
      Object.assign(cell, { inbox, boxes: boxes.map((box) => box && [...box]), ready: [...ready], pace: [...pace] });
      cell.nested.match(from.nested);
    });
  }

  // Whether anything can arrive through this side: from a chute, or from a neighbour that sends things this way.
  fed(cell, side) {
    if (side === 0 && cell.y === 0) return KINDS.some((kind) => CORES[kind].chute === cell.x);
    const from = this.neighbour(cell, side);
    if (!from || !exits(from).includes(opposite(side))) return false;
    return from.part !== "bridge" || this.fed(from, side);
  }

  // Where lines leave this factory, as [side, lane].
  outlets() {
    return this.cells.flatMap((cell) => (cell ? exits(cell).filter((d) => d !== 0 && at(cell.x + DX[d], cell.y + DY[d]) < 0).map((d) => [d, d === 2 ? cell.x : cell.y]) : []));
  }

  // Downstream cells first, so a full line moves as one.
  sort() {
    const seen = new Set();
    const order = [];
    const visit = (cell) => {
      if (seen.has(cell.index)) return;
      seen.add(cell.index);
      for (const d of exits(cell)) {
        const next = this.neighbour(cell, d);
        if (next && takesFrom(next, opposite(d))) visit(next);
      }
      order.push(cell);
    };
    for (const cell of this.cells) if (cell) visit(cell);
    return order;
  }

  neighbour(cell, d) {
    const index = at(cell.x + DX[d], cell.y + DY[d]);
    return index < 0 ? null : this.cells[index];
  }

  feed(product, env) {
    const chute = this.chutes[product.kind];
    if (chute.queue.length >= CHUTE.cap) env.spill(product);
    else chute.queue.push(product);
  }

  // Whether these can go in now. A chute nobody empties never holds up the rest.
  hasRoom(products) {
    return KINDS.every((kind) => {
      const chute = this.chutes[kind];
      const count = products.filter((product) => product.kind === kind).length;
      return !count || chute.idle > CHUTE.stuck || chute.queue.length + count <= CHUTE.cap;
    });
  }

  tick(env) {
    if (this.version !== this.def.version) this.build();
    this.ticks++;
    // Runs up to CRATE * CRATE times a tick for every tile of every subsidiary,
    // so a tile with nothing to do costs next to nothing.
    for (const cell of this.order) {
      const { slots } = cell;
      if (cell.nested || cell.worked || slots[0].item || (slots.length > 1 && slots[1].item)) this.step(cell, env);
    }
    for (const kind of KINDS) {
      const chute = this.chutes[kind];
      if (!chute.queue.length) {
        chute.idle = 0;
        continue;
      }
      const cell = this.cells[at(CORES[kind].chute, 0)];
      if (cell && this.accept(cell, 0, chute.queue[0])) {
        chute.queue.shift();
        chute.idle = 0;
      } else chute.idle++;
    }
  }

  step(cell, env) {
    if (cell.worked) cell.worked--;
    if (cell.nested) return this.stepSubsidiary(cell, env);
    const part = cell.spec;
    for (const slot of cell.slots) {
      if (!slot.item) continue;
      if (slot.t < part.time) {
        slot.t++;
        if (part.layer && slot.t === part.time / 2) {
          slot.item = wrap(part.layer, slot.item);
          cell.worked = 10;
        }
        if (slot.t < part.time) continue;
      }
      if (part.unbox) {
        // One crate in, everything in it out, one after another.
        if (!cell.open) {
          const contents = unpack(slot.item) || [slot.item];
          [slot.item, cell.open] = [contents[0], true];
          cell.hold = contents.slice(1);
          cell.worked = 10;
        }
        if (!this.send(cell, cell.d, slot.item, env)) continue;
        slot.item = cell.hold.shift() || null;
        if (slot.item) slot.t = part.time - part.unbox;
        else cell.open = false;
      } else if (part.mail) {
        // Posts a copy of every second thing. With nowhere to pass things on to, it posts the things themselves.
        const on = this.leads(cell, cell.d);
        if (!(on && cell.turn) && !cell.open && env.mail(cell.d, slot.item)) [cell.open, cell.worked] = [true, 10];
        const gone = on ? this.send(cell, cell.d, slot.item, env) : cell.open;
        if (gone) [slot.item, cell.turn, cell.open, cell.wait] = [null, on && cell.open ? 1 : 0, false, 0];
        else if (on && ++cell.wait >= part.patience && env.mail(cell.d, slot.item)) [slot.item, cell.turn, cell.open, cell.wait, cell.worked] = [null, 0, false, 0, 10];
      } else if (part.share) {
        // Every second thing is for the desk. The rest moves on, and so does the desk's while there's nothing to mend.
        const kept = !cell.turn && env.sink(part.share, slot.item);
        if (!kept && this.send(cell, cell.d, slot.item, env)) [slot.item, cell.turn] = [null, 0];
        else if (kept || env.sink(part.share, slot.item)) [slot.item, cell.turn, cell.worked] = [null, 1, 10];
      } else if (part.cut) {
        // What moves, moves on. What doesn't belongs to the shareholders.
        if (this.send(cell, cell.d, slot.item, env)) slot.item = null;
        else if (++cell.turn >= part.patience && env.sink(part.cut, slot.item)) {
          slot.item = null;
          cell.worked = 10;
        }
        if (!slot.item) cell.turn = 0;
      } else if (cell.part === "split") {
        const outs = exits(cell);
        for (let i = 0; i < 3; i++) {
          const turn = (cell.turn + i) % 3;
          if (!this.send(cell, outs[turn], slot.item, env)) continue;
          cell.turn = (turn + 1) % 3;
          slot.item = null;
          break;
        }
      } else {
        const d = cell.part === "bridge" ? opposite(slot.from) : cell.d;
        if (this.send(cell, d, slot.item, env)) slot.item = null;
      }
    }
  }

  stepSubsidiary(cell, env) {
    if (cell.inbox && ++cell.wait >= PARTS.belt.time) {
      const contents = unpack(cell.inbox) || [cell.inbox];
      if (cell.nested.hasRoom(contents)) {
        for (const item of contents) cell.nested.feed(item, env);
        cell.inbox = null;
        cell.wait = 0;
      }
    }
    const inner = this.doors(cell, env);
    if (!cell.slowed) for (let i = 0; i < CRATE; i++) cell.nested.tick(inner);
    for (const side of [1, 2, 3]) {
      if (cell.pace[side]) cell.pace[side]--;
      if (cell.boxes[side].length === CRATE && !cell.ready[side]) {
        cell.ready[side] = crate(cell.boxes[side]);
        cell.boxes[side] = [];
        cell.pace[side] = PARTS.belt.time;
        cell.worked = 10;
      }
      if (!cell.ready[side] || cell.pace[side]) continue;
      const d = this.outlet(cell, side);
      if (d !== undefined && this.send(cell, d, cell.ready[side], env)) cell.ready[side] = null;
    }
    if (cell.nested.openings !== cell.shape) this.version = -1; // somebody rebuilt it, and lines may meet it differently now
  }

  // What the outside looks like from inside a subsidiary.
  doors(cell, env) {
    const inner = (cell.env ??= {
      dock: (side, lane, item) => {
        if (cell.boxes[side].length >= CRATE) return false;
        cell.via[side] = lane;
        return cell.boxes[side].push(item) > 0;
      },
      mail: (side, item) => inner.outside.mail((side + cell.d) % 4, item),
    });
    inner.outside = env;
    inner.sink = env.sink;
    inner.spill = env.spill;
    return inner;
  }

  // Where crates from one side of a subsidiary go: straight out if that leads
  // anywhere, otherwise by another of its ways out that does.
  outlet(cell, side) {
    const straight = (side + cell.d) % 4;
    if (cell.outs.includes(straight) && this.leads(cell, straight)) return straight;
    return cell.outs.find((d) => this.leads(cell, d));
  }

  leads(cell, d) {
    const index = at(cell.x + DX[d], cell.y + DY[d]);
    if (index < 0) return d !== 0;
    const next = this.cells[index];
    return Boolean(next) && takesFrom(next, opposite(d));
  }

  send(cell, d, item, env) {
    const x = cell.x + DX[d];
    const y = cell.y + DY[d];
    const index = at(x, y);
    if (index >= 0) {
      const next = this.cells[index];
      return Boolean(next) && this.accept(next, opposite(d), item);
    }
    if (d === 0) return false; // the front is for eating
    return env.dock(d, d === 2 ? cell.x : cell.y, item);
  }

  // `from` is the side of `cell` the item comes in through.
  accept(cell, from, item) {
    if (!takesFrom(cell, from)) return false;
    if (cell.part === "bridge") {
      const slot = cell.slots[from % 2];
      if (slot.item) return false;
      Object.assign(slot, { item, t: 0, from });
      return true;
    }
    const bit = 1 << from;
    const slot = cell.slots[0];
    if (slot.item || cell.inbox) {
      cell.want |= bit;
      return false;
    }
    // Lines that merge take turns. A line that stopped asking loses its turn.
    if (cell.last === from && cell.want & ~bit) {
      cell.want = bit;
      return false;
    }
    cell.last = from;
    cell.want &= ~bit;
    if (cell.nested) {
      cell.inbox = item;
      return true;
    }
    if (cell.part === "bundle") {
      cell.hold.push(item);
      if (cell.hold.length < 2) return true;
      item = crate([...cell.hold, cell.hold[0]]); // buy two, get one free
      cell.hold = [];
      cell.worked = 10;
    }
    Object.assign(slot, { item, t: 0, from });
    return true;
  }
}

const emptySlot = () => ({ item: null, t: 0, from: 0 });

// The sides a factory sends things out of, in its own frame.
export const openingsOf = (defs, id) => new Factory(defs, id).openings;

// What a hull of this size class eats: raw matter, or crates of it, or crates of crates.
export function ration(kinds, tier) {
  if (tier <= 1) return raw(kinds[0]);
  let product = rawCrate(kinds);
  for (let i = 2; i < tier; i++) product = crate([product, product, product, product]);
  return product;
}

// Runs a spare copy of a layout on a steady diet and reports what comes out.
// With `full`, the hull needs no mending, so the desks take nothing.
export function survey(defs, defId, seconds = 24, { full = false } = {}) {
  const spare = new Factory(defs, defId);
  const tier = spare.def.tier;
  const sides = [null, new Map(), new Map(), new Map()];
  const posted = [null, new Map(), new Map(), new Map()];
  const sinks = { repair: 0, dividend: 0 };
  let spilled = 0;
  const env = {
    dock(side, lane, item) {
      sides[side].set(item, (sides[side].get(item) || 0) + 1);
      return true;
    },
    mail(side, item) {
      const box = posted[side || 2];
      box.set(item, (box.get(item) || 0) + 1);
      return true;
    },
    sink(kind, item) {
      if (full && kind === "repair") return false;
      sinks[kind] += item.price;
      return true;
    },
    spill: () => spilled++,
  };
  const diet = { F: 36, P: 48, S: 60 };
  for (let tick = 0; tick < seconds * 60; tick++) {
    for (const kind of KINDS) if (tick % diet[kind] === 0) spare.feed(ration([kind, kind, kind, kind], tier), env);
    spare.tick(env);
  }
  // What ends up in the air: through this factory's own doors, or straight out of the hull.
  const both = (side) => {
    const sum = new Map(sides[side]);
    for (const [product, count] of posted[side]) sum.set(product, (sum.get(product) || 0) + count);
    return sum;
  };
  const list = (map) => [...map].map(([product, count]) => ({ product, rate: count / seconds })).sort((a, b) => b.rate - a.rate);
  return {
    sides: sides.map((map) => map && list(map)),
    posted: posted.map((map) => map && list(map)),
    fired: sides.map((map, side) => map && list(both(side))),
    repair: sinks.repair / seconds,
    dividend: sinks.dividend / seconds,
    spilled: spilled / seconds,
    factory: spare,
  };
}
