// Numbers that shape the whole run. Seconds unless it says otherwise.
export const TICK = 1 / 60;
export const GRID = 5;
export const CRATE = 4; // things in a crate, and how much faster a folded factory runs
export const LEVELS = 7; // levels in a size class
export const FOLD_SCALE = 3.2; // how far the world shrinks at a fold
export const FOLD_TICKS = 270;

export const HULL = {
  hp: 100,
  speed: 6.4,
  accel: 14,
  turn: 3.6,
  half: 1.5, // half the hull's width and length at level 1
  growth: 0.065, // extra size per level
  mouth: 1.75, // half the mouth's width at level 1
  mouthGrowth: 0.13,
  mercy: 14, // ticks after a hit when nothing else can land one
  flee: 0.6, // how fast food runs, against the hull's own speed
  chew: 15, // damage a second to anything in the mouth that won't fit
};

export const GROUND = {
  1: { size: 104, name: "The Lawn", grass: 0.12, flower: 0.34, bush: 1.6, bushLevel: 3, flora: ["Grass", "Dandelions", "Shrubs"] },
  2: { size: 144, name: "The County", grass: 0.12, flower: 0.34, bush: 1.6, bushLevel: 3, flora: ["Meadow", "Orchard", "Woodland"] },
};

// Mowing is mostly ammunition; animals are mostly growth.
export const MOWN_GROWTH = 0.3;

// Growth needed to leave each level.
export const GROWTH = {
  1: [0, 24, 62, 100, 135, 170, 205, 245],
  2: [0, 100, 135, 170, 210, 250, 300, Infinity],
};

export const DOCK = { cooldown: 9, range: 11.5, arc: 1.2 };
export const SHOT = { speed: 15, range: 12, radius: 0.3, damage: 3, perLayer: 0.25, carton: 0.6 };
export const CHUTE = { cap: 7, stuck: 60 };
export const SCORES = { heal: 1.1, dividend: 0.55, wrap: 1.5, crate: 1.1 };
