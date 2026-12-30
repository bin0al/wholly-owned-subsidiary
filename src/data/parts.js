// Every part the player can put on a grid. A new layer needs only an entry in
// LAYERS: its machine, its card and its behaviour in flight all come from here.

// What a layer does. `flight` applies while it's the outermost layer, `open`
// when it comes off. Radii grow with what's inside; damage is per unit of mass.
export const LAYERS = {
  fry: {
    adjective: "Battered",
    machine: "Deep Fryer",
    ink: 0xff8a1f,
    does: "Bursts on impact into a pool of burning grease.",
    open: { patch: { radius: 1.3, dps: 3.5, seconds: 2.6 } },
  },
  fizz: {
    adjective: "Sparkling",
    machine: "Carbonator",
    ink: 0x18bfe0,
    does: "Explodes on impact and knocks enemies back.",
    open: { blast: { radius: 2.1, damage: 4, push: 7 } },
  },
  brand: {
    adjective: "Designer",
    machine: "Brand Press",
    ink: 0xff2f92,
    does: "Homes in on an enemy. On impact, what's inside flies on toward the next one.",
    flight: { home: 7 },
    range: 1.6,
    open: { retarget: 9 },
  },
  fun: {
    adjective: "Fun-Size",
    machine: "Portion Slicer",
    ink: 0xffd21c,
    does: "Splits on impact into three weaker copies of whatever's inside.",
    open: { split: { count: 3, spread: 0.9, damage: 0.5 } },
  },
  ice: {
    adjective: "Frozen",
    machine: "Flash Freezer",
    ink: 0xbfe9f7,
    does: "Freezes enemies on impact. You can swallow a frozen one up to two levels early.",
    open: { freeze: { radius: 1.05, seconds: 1.7 } },
  },
  shop: {
    adjective: "Pop-Up",
    machine: "Pop-Up Shop",
    ink: 0x9457d6,
    does: "Opens a stall on impact. If there's a crate inside, the stall fires what's in it, one thing at a time, at whatever's nearest.",
    open: { shop: { every: 0.27, seconds: 9, reach: 9 } },
    from: 2,
  },
};

export const CORES = {
  F: { name: "Fibre", ink: 0x79bf3d, mass: 1, price: 1, chute: 0 },
  P: { name: "Protein", ink: 0xf39a9a, mass: 2, price: 2, chute: 2, push: 3 },
  S: { name: "Sugar", ink: 0xfff3d0, mass: 1, price: 2, chute: 4, slow: 1.6 },
};
export const KINDS = Object.keys(CORES);

const layerParts = Object.fromEntries(
  Object.entries(LAYERS).map(([op, layer]) => [op, { name: layer.machine, does: layer.does, ink: layer.ink, layer: op, time: 24, weight: 10, from: layer.from }])
);

export const PARTS = {
  belt: { name: "Belt", does: "Moves goods along. Drag to lay a line, even through machines. Run it off the left, right or back edge anywhere and it fires from there.", free: true, time: 12 },
  split: { name: "Splitter", does: "Sends goods left, ahead and right in turn, skipping any side that's blocked.", free: true, time: 12 },
  bridge: { name: "Bridge", does: "Lets two lines cross without mixing.", free: true, time: 12 },
  ...layerParts,
  bundle: { name: "Variety Packer", does: "Packs any two things into one shot and adds a third free, a copy of the first. On impact one lands and the others fly on.", ink: 0xb8854f, time: 20, weight: 6 },
  unbox: { name: "Unboxing Room", does: "Opens each crate and sends on what's inside, one thing at a time. Layers around the crate end up around everything in it.", ink: 0xe3c793, time: 18, weight: 6, unbox: 8, from: 2 },
  mail: { name: "Direct Mail", does: "Copies every second thing that passes and fires the copy straight out of the hull, however deep it is. Copies fly further.", ink: 0xf4ecd9, time: 12, weight: 6, mail: true, patience: 20, from: 2 },
  repair: { name: "Warranty Desk", does: "Repairs your hull with every second thing that passes. More layers repair more. Takes nothing while the hull is full.", ink: 0x2b49d6, time: 24, weight: 5, share: "repair" },
  dividend: { name: "Shareholder Chute", does: "Passes goods along. If the line ahead is blocked, it turns them into growth instead. More layers, more growth.", ink: 0x1c1a1f, time: 24, weight: 6, cut: "dividend", patience: 20 },
  sub: { name: "Subsidiary", does: "A whole working factory in one tile. Crates go in at the white edge and come out where its own belts lead, or at any side with a belt waiting.", ink: 0x2b49d6, weight: 0 },
};

// `from` is the size class a part is first offered in: some need crates to be any use.
export const FREE_PARTS = ["belt", "split", "bridge"];
export const CARD_PARTS = Object.keys(PARTS).filter((part) => PARTS[part].weight);
