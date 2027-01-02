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
  // These belonged to somebody else, until you were picked over them.
  spin: {
    adjective: "Revolving",
    machine: "Revolving Display",
    ink: 0x4b2a6e,
    does: "Circles whatever it was fired from until it hits something. Then what's inside flies on toward the next enemy.",
    flight: { orbit: { hull: 1.9, out: 2.2 } },
    range: 3.4,
    open: { retarget: 9 },
    rival: "moon",
  },
  pull: {
    adjective: "Irresistible",
    machine: "Loss Leader",
    ink: 0xc3ee2f,
    does: "Drags every enemy nearby into one pile. The more there are, the more it hurts. Then what's inside opens in the middle.",
    open: { pull: { radius: 4.3, seconds: 0.5, speed: 9, pile: 1.5, bump: 1.1, most: 6 } },
    rival: "gravity",
  },
  twin: {
    adjective: "Two-for-One",
    machine: "Voucher Printer",
    ink: 0x6fe0c0,
    does: "Turns into two in the air, up to three times over, each a bit weaker. What's inside flies on after impact.",
    flight: { double: { every: 2.4, most: 3, spread: 0.34, damage: 0.66 } },
    open: {},
    rival: "coast",
  },
};

export const CORES = {
  F: { name: "Fibre", ink: 0x79bf3d, mass: 1, price: 1, chute: 0 },
  P: { name: "Protein", ink: 0xf39a9a, mass: 2, price: 2, chute: 2, push: 3 },
  S: { name: "Sugar", ink: 0xfff3d0, mass: 1, price: 2, chute: 4, slow: 1.6 },
};
export const KINDS = Object.keys(CORES);

const layerParts = Object.fromEntries(
  Object.entries(LAYERS).map(([op, layer]) => [op, { name: layer.machine, does: layer.does, ink: layer.ink, layer: op, time: 24, weight: 10, from: layer.from, rival: layer.rival }])
);

export const PARTS = {
  belt: { name: "Belt", does: "Moves goods along. Drag to lay a line, even through machines. Run it off the left, right or back edge anywhere and it fires from there.", free: true, time: 12 },
  split: { name: "Splitter", does: "Sends goods left, ahead and right in turn, skipping any side that's blocked.", free: true, time: 12 },
  bridge: { name: "Bridge", does: "Lets two lines cross without mixing.", free: true, time: 12 },
  sort: { name: "Sorter", does: "Sends fibre left, protein ahead and sugar right. Anything whose side leads nowhere goes on with the rest.", free: true, earned: true, time: 12 },
  ...layerParts,
  bundle: { name: "Variety Packer", does: "Packs any two things into one shot and adds a third free, a copy of the first. On impact one lands and the others fly on.", ink: 0xb8854f, time: 20, weight: 6 },
  unbox: { name: "Unboxing Room", does: "Opens each crate and sends on what's inside, one thing at a time. Layers around the crate end up around everything in it.", ink: 0xe3c793, time: 16, weight: 6, unbox: 7, from: 2 },
  mail: { name: "Direct Mail", does: "Copies every second thing that passes and fires the copy straight out of the hull, however deep it is. Copies fly further.", ink: 0xf4ecd9, time: 12, weight: 6, mail: true, patience: 20, from: 2 },
  repair: { name: "Warranty Desk", does: "Repairs your hull with every second thing that passes. More layers repair more. Takes nothing while the hull is full.", ink: 0x2b49d6, time: 24, weight: 5, share: "repair" },
  dividend: { name: "Shareholder Chute", does: "Passes goods along. If the line ahead is blocked, it turns them into growth instead. More layers, more growth.", ink: 0x1c1a1f, time: 24, weight: 6, cut: "dividend", patience: 20 },
  back: { name: "Returns Desk", does: "Puts a copy of every seventh thing that passes back in at the front of the hull, with every layer it has.", ink: 0x8e97a6, time: 12, weight: 6, back: 7, rival: "tuesday" },
  winter: { name: "Winter Sale", does: "Takes every second thing. Once it has enough, everything outside freezes for a moment. Frozen things can be swallowed up to two levels early.", ink: 0xe9eff2, time: 24, weight: 6, share: "winter", rival: "winter" },
  sub: { name: "Subsidiary", does: "A working factory in one tile. Opens every crate that comes in and packs what leaves in fours. Its own belts decide which sides are ways out.", ink: 0x2b49d6, weight: 0 },
};

// `from` is the size class a part is first offered in: some need crates to be any use. A part with a `rival` has to be won
// from it first, and one that's `earned` comes with getting somewhere.
export const FREE_PARTS = ["belt", "split", "bridge"];
// The rest of the free ones, for whoever has earned them.
export const EARNED_PARTS = Object.keys(PARTS).filter((part) => PARTS[part].earned);
export const CARD_PARTS = Object.keys(PARTS).filter((part) => PARTS[part].weight);
