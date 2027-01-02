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

const INBOX = { patience: PARTS.belt.time }; // how long a crate takes to come through the door

export const DX = [0, 1, 0, -1];
export const DY = [-1, 0, 1, 0];
export const opposite = (d) => (d + 2) % 4;
export const at = (x, y) => (x < 0 || y < 0 || x >= GRID || y >= GRID ? -1 : y * GRID + x);

export function createDef(id, name, tier) {
  return { id, name, tier, version: 1, cells: new Array(GRID * GRID).fill(null) };
}

const forks = ({ part }) => part === "split" || part === "sort";
const SIDES = { F: 3, P: 0, S: 1 }; // where a sorter sends each kind, from the way it's facing

// Which sides a cell of a running factory can send things out of.
export function exits(cell) {
  if (forks(cell)) return [(cell.d + 3) % 4, cell.d, (cell.d + 1) % 4];
  if (cell.part === "bridge") return [0, 1, 2, 3];
  if (cell.part === "sub") return cell.outs;
  return [cell.d];
}

// Which way something in a cell of a running factory is going.
export function bound(cell, slot) {
  if (cell.part === "bridge") return opposite(slot.from);
  if (cell.part === "split") return exits(cell)[cell.turn];
  return cell.part === "sort" ? cell.to ?? cell.d : cell.d;
}

export function takesFrom(cell, side) {
  if (cell.part === "bridge") return true;
  if (cell.part === "sub") return !cell.doors.includes(side);
  if (forks(cell)) return side === opposite(cell.d);
  return side !== cell.d;
}

export class Factory {
  // `guests` holds the company from an earlier run, wherever it is and whether or not it's on the grid:
  // there's only one, so it's moved and never made again. `copy` means a franchise, and those don't get one.
  // `steady` is a promise that nobody edits a layout while it runs, so an empty floor needn't keep checking.
  constructor(defs, defId, { guests = {}, copy = false, steady = false } = {}) {
    this.defs = defs;
    this.defId = defId;
    this.guests = guests;
    this.copy = copy;
    this.steady = steady;
    this.owed = 0; // ticks that have gone by without anyone needing to look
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
        const same = old && old.part === "sub" && old.sub === plan.sub && old.nested;
        const guest = unique(this.defs[plan.sub], def);
        if (guest && this.copy) {
          [cell.cutout, cell.spec] = [true, PARTS.belt];
          cell.shape = (this.guests[plan.sub] ??= new Factory(this.defs, plan.sub, { guests: this.guests, steady: this.steady })).openings;
          cell.outs = cell.doors = cell.shape.map((side) => (side + plan.d) % 4);
          return cell;
        }
        const copy = !guest && (this.copy || Boolean(plan.copy));
        cell.nested = same || (guest && this.guests[plan.sub]) || new Factory(this.defs, plan.sub, { guests: this.guests, copy, steady: this.steady });
        if (guest) this.guests[plan.sub] = cell.nested;
        if (cell.nested.copy !== copy || cell.nested.version !== cell.nested.def.version) (cell.nested.copy = copy), cell.nested.build();
        cell.shape = cell.nested.openings;
        cell.outs = cell.doors = cell.shape.map((side) => (side + plan.d) % 4); // the sides its own lines lead out of
        cell.inbox = same ? old.inbox : null;
        cell.wait = 0;
        cell.boxes = same ? old.boxes : [null, [], [], []];
        cell.ready = same ? old.ready : [null, null, null, null];
        cell.pace = [0, 0, 0, 0];
        cell.loose = same ? old.loose : false; // whether the last thing in came without a box
        cell.via = [2, 2, 2, 2]; // the row or column the last thing left each side by, for show
      } else if (old && old.part !== "sub" && old.part !== "bridge" && plan.part !== "bridge" && old.slots[0].item) {
        cell.slots[0] = { ...old.slots[0], t: 0 };
        if (old.part === plan.part) [cell.hold, cell.open] = [old.hold, old.open];
      }
      return cell;
    });
    for (const cell of this.cells) if (cell?.part === "sub") cell.outs = this.ways(cell);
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
    const guests = {};
    const twin = new Factory(this.defs, this.defId, { guests, copy: this.copy });
    twin.match(this);
    for (const id in this.guests) {
      if (guests[id]) continue;
      guests[id] = new Factory(this.defs, id, { guests });
      guests[id].match(this.guests[id]);
    }
    return twin;
  }

  match(other) {
    other.settle();
    this.ticks = other.ticks;
    for (const kind of KINDS) this.chutes[kind] = { queue: [...other.chutes[kind].queue], idle: other.chutes[kind].idle };
    this.cells.forEach((cell, index) => {
      const from = other.cells[index];
      if (!cell || !from || from.part !== cell.part || from.sub !== cell.sub) return;
      const { slots, hold, last, want, turn, wait, worked, open } = from;
      Object.assign(cell, { slots: slots.map((slot) => ({ ...slot })), hold: [...hold], last, want, turn, wait, worked, open });
      if (!cell.nested || !from.nested) return;
      const { inbox, boxes, ready, pace, loose } = from;
      Object.assign(cell, { inbox, boxes: boxes.map((box) => box && [...box]), ready: [...ready], pace: [...pace], loose });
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

  // For what comes back in at the front, if there's room for it and a line to take it away.
  takesBack(product) {
    const { queue, idle } = this.chutes[product.kind];
    if (queue.length >= CHUTE.cap || idle > CHUTE.stuck) return false;
    this.feed(product);
    return true;
  }

  feed(product, env) {
    this.settle();
    this.empty = false;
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
    this.settle();
    if (this.version !== this.def.version) this.build();
    this.ticks++;
    this.spare = Infinity;
    this.empty = true;
    // Runs up to CRATE * CRATE times a tick for every tile of every subsidiary,
    // so a tile with nothing to do costs next to nothing.
    for (const cell of this.order) {
      const { slots } = cell;
      if (!cell.nested && !cell.worked && !slots[0].item && !(slots.length > 1 && slots[1].item)) continue;
      this.step(cell, env);
      if (this.empty && (!cell.nested || !cell.nested.empty || cell.worked || cell.inbox || cell.ready.some(Boolean) || cell.pace.some(Boolean))) this.empty = false;
    }
    for (const kind of KINDS) {
      const chute = this.chutes[kind];
      if (!chute.queue.length) {
        chute.idle = 0;
        continue;
      }
      this.empty = false;
      const cell = this.cells[at(CORES[kind].chute, 0)];
      if (cell && this.accept(cell, 0, chute.queue[0])) {
        chute.queue.shift();
        chute.idle = 0;
      } else if (chute.idle <= CHUTE.stuck) this.counting(CHUTE.stuck - ++chute.idle);
    }
    if (this.spare < Infinity) this.empty = false; // something has only just moved
  }

  // `spare` is how many ticks can be skipped after this one because nothing in them would do more than count.
  counting(ticks) {
    if (ticks < this.spare) this.spare = ticks;
  }

  // Skips them: everything that was counting has counted on. With nothing left to wait for, that can be worked out later.
  advance(ticks) {
    if (this.spare === Infinity) this.owed += ticks;
    else this.elapse(ticks);
  }

  settle() {
    if (!this.owed) return;
    const { owed } = this;
    this.owed = 0;
    this.elapse(owed);
  }

  elapse(ticks) {
    this.ticks += ticks;
    for (const kind of KINDS) {
      const chute = this.chutes[kind];
      if (chute.queue.length) chute.idle = Math.min(CHUTE.stuck + 1, chute.idle + ticks);
    }
    for (const cell of this.order) {
      const { spec } = cell;
      if (cell.worked) cell.worked = Math.max(0, cell.worked - ticks);
      if (cell.nested) {
        if (cell.inbox) cell.wait = Math.min(INBOX.patience, cell.wait + ticks);
        for (const side of [1, 2, 3]) if (cell.pace[side]) cell.pace[side] = Math.max(0, cell.pace[side] - ticks);
        cell.nested.advance(ticks * CRATE);
        continue;
      }
      for (const slot of cell.slots) {
        if (!slot.item) continue;
        if (slot.t < spec.time) slot.t += ticks;
        else if (spec.cut) cell.turn = Math.min(spec.patience, cell.turn + ticks);
        else if (spec.mail && this.leads(cell, cell.d)) cell.wait = Math.min(spec.patience, cell.wait + ticks);
      }
    }
  }

  // CRATE of its ticks for every one of ours. Most of them only count, and skipping those is what makes factories in
  // factories in factories affordable. At least one is always run: what's outside may have changed since.
  run(nested, env) {
    if (nested.empty && this.steady) return void (nested.owed += CRATE);
    let calm = true;
    for (let left = CRATE; left > 0; ) {
      nested.tick(env);
      left--;
      if (nested.spare <= 0) {
        calm = false;
        continue;
      }
      const skip = Math.min(left, nested.spare);
      if (!skip) continue;
      nested.advance(skip);
      nested.spare -= skip;
      left -= skip;
    }
    this.counting(calm ? Math.floor(nested.spare / CRATE) : 0);
  }

  step(cell, env) {
    if (cell.worked) cell.worked--;
    if (cell.nested) return this.stepSubsidiary(cell, env);
    const part = cell.spec;
    for (const slot of cell.slots) {
      if (!slot.item) continue;
      if (slot.t < part.time) {
        slot.t++;
        const half = part.layer ? part.time / 2 : 0;
        if (half && slot.t === half) {
          slot.item = wrap(part.layer, slot.item);
          cell.worked = 10;
        }
        this.counting((slot.t < half ? half : part.time) - slot.t - 1);
        if (slot.t < part.time) continue;
      }
      if (part.unbox) {
        // One crate in, everything in it out, one after another.
        if (!cell.open) {
          this.spare = 0;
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
        if (!(on && cell.turn) && !cell.open && env.mail(cell.d, slot.item)) [cell.open, cell.worked, this.spare] = [true, 10, 0];
        const gone = on ? this.send(cell, cell.d, slot.item, env) : cell.open;
        if (gone) [slot.item, cell.turn, cell.open, cell.wait] = [null, on && cell.open ? 1 : 0, false, 0];
        else if (on && this.waited(cell, "wait", part) && env.mail(cell.d, slot.item)) [slot.item, cell.turn, cell.open, cell.wait, cell.worked, this.spare] = [null, 0, false, 0, 10, 0];
      } else if (part.share) {
        // Every second thing is for the desk. The rest moves on, and so does the desk's while there's nothing to mend.
        const kept = !cell.turn && env.sink(part.share, slot.item);
        if (!kept && this.send(cell, cell.d, slot.item, env)) [slot.item, cell.turn] = [null, 0];
        else if (kept || env.sink(part.share, slot.item)) [slot.item, cell.turn, cell.worked, this.spare] = [null, 1, 10, 0];
      } else if (part.cut) {
        // What moves, moves on. What doesn't belongs to the shareholders.
        if (this.send(cell, cell.d, slot.item, env)) slot.item = null;
        else if (this.waited(cell, "turn", part) && env.sink(part.cut, slot.item)) [slot.item, cell.worked, this.spare] = [null, 10, 0];
        if (!slot.item) cell.turn = 0;
      } else if (part.back) {
        // A copy of every seventh thing goes round again. If the front is full, the next one that finds room does.
        const { item } = slot;
        if (!this.send(cell, cell.d, item, env)) continue;
        slot.item = null;
        cell.turn = Math.min(part.back, cell.turn + 1);
        if (cell.turn === part.back && env.back?.(item, cell)) [cell.turn, cell.worked] = [0, 10];
      } else if (cell.part === "sort") {
        cell.to = this.sorted(cell, slot.item);
        if (this.send(cell, cell.to, slot.item, env)) slot.item = null;
      } else if (cell.part === "split" || cell.cutout) {
        if (cell.cutout && cell.shape !== this.guests[cell.sub].openings) this.version = -1;
        const outs = exits(cell);
        for (let i = 0; i < outs.length; i++) {
          const turn = (cell.turn + i) % outs.length;
          if (!this.send(cell, outs[turn], slot.item, env)) continue;
          cell.turn = (turn + 1) % outs.length;
          slot.item = null;
          break;
        }
      } else {
        const d = cell.part === "bridge" ? opposite(slot.from) : cell.d;
        if (this.send(cell, d, slot.item, env)) slot.item = null;
      }
    }
  }

  sorted(cell, { kind }) {
    const own = (cell.d + SIDES[kind]) % 4;
    return this.leads(cell, own) ? own : [cell.d, ...exits(cell)].find((d) => this.leads(cell, d)) ?? cell.d;
  }

  // Counts as far as a part's patience and no further.
  waited(cell, clock, { patience }) {
    if (cell[clock] < patience) this.counting(patience - ++cell[clock] - 1);
    return cell[clock] >= patience;
  }

  stepSubsidiary(cell, env) {
    if (cell.inbox && this.waited(cell, "wait", INBOX)) {
      const inside = unpack(cell.inbox);
      const contents = inside || [cell.inbox];
      if (cell.nested.hasRoom(contents)) {
        // A company that used to eat regions doesn't put single things in boxes: what it's handed loose, it hands on loose.
        cell.loose = !inside && gen(cell.nested.def) > 0;
        for (const item of contents) cell.nested.feed(item, env);
        cell.inbox = null;
        cell.wait = 0;
        this.spare = 0;
      }
    }
    const inner = this.doors(cell, env);
    if (!cell.slowed) this.run(cell.nested, inner);
    for (const side of [1, 2, 3]) {
      if (cell.pace[side] && (cell.pace[side]--, cell.ready[side])) this.counting(cell.pace[side] - 1);
      if (cell.boxes[side].length >= boxful(cell) && !cell.ready[side]) {
        cell.ready[side] = cell.boxes[side].length > 1 ? crate(cell.boxes[side]) : cell.boxes[side][0];
        cell.boxes[side] = [];
        cell.pace[side] = PARTS.belt.time;
        cell.worked = 10;
        this.spare = 0;
      }
      if (!cell.ready[side] || cell.pace[side]) continue;
      const d = this.outlet(cell, side);
      if (d !== undefined && this.send(cell, d, cell.ready[side], env)) cell.ready[side] = null;
    }
    if (cell.nested.openings !== cell.shape) [this.version, this.spare] = [-1, 0]; // somebody rebuilt it, and lines may meet it differently now
  }

  // What the outside looks like from inside a subsidiary.
  doors(cell, env) {
    const inner = (cell.env ??= {
      dock: (side, lane, item) => {
        if (cell.boxes[side].length >= boxful(cell)) return false;
        cell.via[side] = lane;
        return cell.boxes[side].push(item) > 0;
      },
      mail: (side, item) => inner.outside.mail((side + cell.d) % 4, item),
      // However deep the desk is, whoever is outside sees it come out of this tile.
      back: (item) => inner.outside.back?.(item, cell),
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
    if (d === 0 || !env.dock(d, d === 2 ? cell.x : cell.y, item)) return false; // the front is for eating
    this.spare = 0;
    return true;
  }

  // `from` is the side of `cell` the item comes in through.
  accept(cell, from, item) {
    if (!takesFrom(cell, from)) return false;
    if (cell.part === "bridge") {
      const slot = cell.slots[from % 2];
      if (slot.item) return false;
      Object.assign(slot, { item, t: 0, from });
      this.spare = 0;
      return true;
    }
    const bit = 1 << from;
    const slot = cell.slots[0];
    if (slot.item || cell.inbox) {
      if (!(cell.want & bit)) [cell.want, this.spare] = [cell.want | bit, 0];
      return false;
    }
    this.spare = 0;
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
    if (cell.part === "sort") cell.to = this.sorted(cell, item);
    Object.assign(slot, { item, t: 0, from });
    return true;
  }
}

const gen = (def) => def.gen || 0; // how many companies ago a layout is from
// Whether a layout is a whole company from before the one it's standing in. There's only one of those.
export const unique = (def, inside) => Boolean(def.top) && gen(def) > gen(inside);
const boxful = (cell) => (cell.loose ? 1 : CRATE);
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

// Enough of everything to keep a factory busy with nobody driving.
export function feedSteadily(factory, env) {
  for (const [kind, every] of [["F", 40], ["P", 52], ["S", 66]]) if (factory.ticks % every === 0) factory.feed(ration([kind, kind, kind, kind], factory.def.tier), env);
}

// Runs a spare copy of a layout on a steady diet and reports what comes out.
// With `full`, the hull needs no mending, so the desks take nothing. `tier` is the size class of what it's fed,
// for a factory that's somewhere smaller than it was built for. `hull` is whether its front is the front of the hull.
export function survey(defs, defId, seconds = 24, { full = false, tier = defs[defId].tier, copy = false, hull = true } = {}) {
  const spare = new Factory(defs, defId, { steady: true, copy });
  const sides = [null, new Map(), new Map(), new Map()];
  const posted = [null, new Map(), new Map(), new Map()];
  const sinks = { repair: 0, dividend: 0, winter: 0 };
  let spilled = 0;
  let returned = 0;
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
    back: (item) => (!hull || spare.takesBack(item)) && ++returned > 0,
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
    winter: sinks.winter / seconds,
    returned: returned / seconds,
    spilled: spilled / seconds,
    factory: spare,
  };
}
