// A finished company, taken out of one run and put into another: every layout in it, and everything
// that was on its belts. Packed, it's plain data that can be written down.
import { KINDS } from "../data/parts.js";
import { Factory } from "./factory.js";
import { crate, raw, wrap } from "./product.js";

export const GUEST = "g"; // what the ids of somebody else's layouts begin with
const GENERATIONS = 8; // companies inside each other. The oldest retires to make room.
export const isGuest = (def) => (def.gen || 0) > 0;
export const guestOf = (card) => (card?.startsWith(`sub:${GUEST}`) ? card.slice(4) : null);

// How many factories are running in there, itself included.
const census = (factory) => factory.cells.reduce((sum, cell) => sum + (cell?.nested ? census(cell.nested) : 0), 1);

// Anything rebuilt since it last ran.
function refresh(factory) {
  if (factory.version !== factory.def.version) factory.build();
  for (const cell of factory.cells) if (cell?.nested) refresh(cell.nested);
}

export function pack(factory, details = {}) {
  const { defs } = factory;
  refresh(factory);
  // Renamed in the order they're met, so the same company always packs the same way.
  const names = new Map();
  const retired = (cell) => cell.sub && (defs[cell.sub].gen || 0) >= GENERATIONS;
  const visit = (id) => {
    if (names.has(id)) return;
    names.set(id, String(names.size));
    for (const cell of defs[id].cells) if (cell?.sub && !retired(cell)) visit(cell.sub);
  };
  visit(factory.defId);
  const goods = [];
  const known = new Map();
  const note = (item) => {
    if (!item) return -1;
    if (known.has(item)) return known.get(item);
    const line = item.type === "core" ? item.kind : item.type === "layer" ? [item.op, note(item.inner)] : item.items.map(note);
    known.set(item, goods.push(line) - 1);
    return known.get(item);
  };
  const state = write(factory, note);
  return {
    ...details,
    factories: census(factory),
    name: defs[factory.defId].name,
    layouts: [...names].map(([id]) => {
      const { name, tier, gen = 0, top, cells } = defs[id];
      return { name, tier, gen, top: top || id === factory.defId, cells: cells.map((cell) => cell && (retired(cell) ? { part: "belt", d: (cell.d + 2) % 4 } : { ...cell, ...(cell.sub && { sub: names.get(cell.sub) }) })) };
    }),
    goods,
    state,
  };
}

// Adds a company's layouts to a run's own. They keep their places inside each other. Returns the id of its top floor.
export function admit(defs, company) {
  company.layouts.forEach(({ name, tier, gen, top, cells }, i) => {
    defs[GUEST + i] = { id: GUEST + i, name, tier, gen: gen + 1, top, version: 1, cells: cells.map((cell) => cell && { ...cell, ...(cell.sub && { sub: GUEST + cell.sub }) }) };
  });
  return `${GUEST}0`;
}

// Opens it again, with everything where it was.
export function revive(defs, company, guests) {
  const goods = [];
  for (const line of company.goods) goods.push(typeof line === "string" ? raw(line) : typeof line[0] === "string" ? wrap(line[0], goods[line[1]]) : crate(line.map((i) => goods[i])));
  const factory = new Factory(defs, `${GUEST}0`, { guests });
  read(factory, company.state, (i) => goods[i] || null);
  return factory;
}

// What a tile remembers, and what it is when there's nothing to remember.
const COUNTS = { last: -1, want: 0, turn: 0, wait: 0, worked: 0, open: false, loose: false };

function write(factory, note) {
  factory.settle();
  return {
    ticks: factory.ticks,
    chutes: KINDS.map((kind) => [factory.chutes[kind].idle, ...factory.chutes[kind].queue.map(note)]),
    cells: factory.cells.map((cell) => {
      if (!cell) return 0;
      const saved = {};
      for (const [name, usual] of Object.entries(COUNTS)) if ((cell[name] ?? usual) !== usual) saved[name] = cell[name];
      if (cell.nested && (cell.nested.def.gen || 0) >= GENERATIONS) return saved;
      if (cell.slots.some(({ item }) => item)) saved.slots = cell.slots.map(({ item, t, from }) => [note(item), t, from]);
      if (cell.hold.length) saved.hold = cell.hold.map(note);
      if (cell.nested) {
        const { inbox, boxes, ready, pace, via, nested } = cell;
        Object.assign(saved, { inbox: note(inbox), boxes: boxes.map((box) => (box || []).map(note)), ready: ready.map(note), pace, via, nested: write(nested, note) });
      }
      return saved;
    }),
  };
}

function read(factory, { ticks, chutes, cells }, find) {
  factory.ticks = ticks;
  KINDS.forEach((kind, i) => (factory.chutes[kind] = { idle: chutes[i][0], queue: chutes[i].slice(1).map(find) }));
  factory.cells.forEach((cell, i) => {
    const saved = cells[i];
    if (!cell || !saved) return;
    for (const [name, usual] of Object.entries(COUNTS)) cell[name] = saved[name] ?? usual;
    if (saved.slots) cell.slots = saved.slots.map(([item, t, from]) => ({ item: find(item), t, from }));
    cell.hold = (saved.hold || []).map(find);
    if (!cell.nested || !saved.nested) return;
    Object.assign(cell, { inbox: find(saved.inbox), boxes: saved.boxes.map((box, side) => (side ? box.map(find) : null)), ready: saved.ready.map(find), pace: [...saved.pace], via: [...saved.via] });
    read(cell.nested, saved.nested, find);
  });
}

// There's only one of it, so only one copy of the floor it's on can have it: the first that was there.
// The rest are marked as copies, and make do with a cardboard cut-out.
export function appoint(defs) {
  const found = new Map();
  for (const def of Object.values(defs)) for (const cell of def.cells) if (cell?.sub && !defs[cell.sub].top) found.set(cell.sub, [...(found.get(cell.sub) || []), { cell, def }]);
  for (const tiles of found.values()) {
    const first = tiles.find(({ cell }) => !cell.copy) || tiles[0];
    for (const { cell, def } of tiles) {
      if (Boolean(cell.copy) === (cell !== first.cell)) continue;
      if (cell === first.cell) delete cell.copy;
      else cell.copy = true;
      def.version++;
    }
  }
}
