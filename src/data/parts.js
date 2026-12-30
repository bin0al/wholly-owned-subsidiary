// Every part the player can put on a grid. A new layer needs only an entry in
// LAYERS: its machine, its card and its behaviour in flight all come from here.

// What a layer does. `flight` applies while it's the outermost layer, `open`
// when it comes off. Radii grow with what's inside; damage is per unit of mass.
export const LAYERS = {
  fry: {
    adjective: "Battered",
    machine: "Deep Fryer",
    ink: 0xff8a1f,
    does: "Opens into burning grease.",
    open: { patch: { radius: 1.3, dps: 3.5, seconds: 2.6 } },
  },
  fizz: {
    adjective: "Sparkling",
    machine: "Carbonator",
    ink: 0x18bfe0,
    does: "Opens with a bang that shoves everything back.",
    open: { blast: { radius: 2.1, damage: 4, push: 7 } },
  },
  brand: {
    adjective: "Designer",
    machine: "Brand Press",
    ink: 0xff2f92,
    does: "Finds its own customer, then points what's inside at the next one.",
    flight: { home: 7 },
    range: 1.6,
    open: { retarget: 9 },
  },
  fun: {
    adjective: "Fun-Size",
    machine: "Portion Slicer",
    ink: 0xffd21c,
    does: "Opens into three smaller servings of whatever's inside.",
    open: { split: { count: 3, spread: 0.9, damage: 0.5 } },
  },
  ice: {
    adjective: "Frozen",
    machine: "Flash Freezer",
    ink: 0xbfe9f7,
    does: "Freezes on opening. Frozen food can be swallowed a few sizes early.",
    open: { freeze: { radius: 1.05, seconds: 2 } },
  },
};

export const CORES = {
  F: { name: "Fibre", ink: 0x79bf3d, mass: 1, price: 1, chute: 0 },
  P: { name: "Protein", ink: 0xf39a9a, mass: 2, price: 2, chute: 2, push: 3 },
  S: { name: "Sugar", ink: 0xfff3d0, mass: 1, price: 2, chute: 4, slow: 1.6 },
};
export const KINDS = Object.keys(CORES);

const layerParts = Object.fromEntries(
  Object.entries(LAYERS).map(([op, layer]) => [op, { name: layer.machine, does: layer.does, ink: layer.ink, layer: op, time: 24, weight: 10 }])
);

export const PARTS = {
  belt: { name: "Belt", does: "Moves things along. Drag to lay a line, even through machines.", free: true, time: 12 },
  split: { name: "Splitter", does: "Deals items out to its other three sides in turn, skipping any that are full.", free: true, time: 12 },
  bridge: { name: "Bridge", does: "Lets two lines cross without mixing.", free: true, time: 12 },
  ...layerParts,
  bundle: { name: "Variety Packer", does: "Boxes any three things together. The box bursts on opening.", ink: 0xb8854f, time: 20, weight: 6 },
  repair: { name: "Warranty Desk", does: "Turns goods into hull. More layers mend more. Waits when the hull is full.", ink: 0x2b49d6, time: 24, weight: 5, sink: "repair" },
  dividend: { name: "Shareholder Chute", does: "Lets things through. Anything that gets stuck is paid out as growth instead. More layers pay better.", ink: 0x1c1a1f, time: 24, weight: 6, cut: "dividend", patience: 20 },
  sub: { name: "Subsidiary", does: "A whole factory in one tile. Crates in at the front, crates out where its belts left the hull, or round to a side with a belt.", ink: 0x2b49d6, weight: 0 },
};

export const FREE_PARTS = ["belt", "split", "bridge"];
export const CARD_PARTS = Object.keys(PARTS).filter((part) => PARTS[part].weight);
