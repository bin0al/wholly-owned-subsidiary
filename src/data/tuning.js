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
  3: { size: 176, name: "The Region", grass: 0.12, flower: 0.34, bush: 1.6, root: 0.4, bushLevel: 3, flora: ["Prairie", "Heath", "Forest"] },
};

// The third class: land that fights.
export const ROOTS = {
  ripen: 24, // seconds before a root left alone is meadow or forest again
  most: 700, // cells
  chewy: 0.55, // how fast you go while you're cutting through them
  grip: 0.45, // and while they're under the hull
};
export const RIVER = {
  spacing: 3, // between the points it's made of
  hunt: 9, // seconds between changes of course
  swing: 5.5, // how long each one lasts
  lead: 9, // how far ahead of you it aims
  current: 3.4, // how fast it carries things
  drag: 2.2, // and how fast it carries you
  toll: 0.7, // seconds between hits while you're in it
  refill: 9, // seconds for a dry stretch to fill up again
  gulp: 5, // how much faster the wet end goes down than anything else in the mouth
  tame: 5, // points at the wet end that are harmless, and can be swallowed together, once it's on the menu
  ashore: 16, // how far from the edge of the map the wet end pulls back to be eaten
};
// On the menu, the river fights back: a swell runs down it and bursts out of the wet end.
// A dry or frozen stretch stops one, so whatever your guns can reach upstream protects you.
export const SURGE = { every: 3.4, first: 2.5, from: 24, speed: 3.4, warning: 1, reach: 4.6, damage: 20, push: 9 };
export const HILL = { wakes: 3, near: 5, slam: 6.2, windup: 0.95 };

// Mowing is mostly ammunition; animals are mostly growth.
export const MOWN_GROWTH = 0.3;

// Growth needed to leave each level. Where it's Infinity, something has to be eaten instead.
export const GROWTH = {
  1: [0, 24, 62, 100, 135, 170, 205, 245],
  2: [0, 90, 120, 150, 190, 225, 265, Infinity],
  3: [0, 80, 115, 150, 190, 230, 270, Infinity],
};
// A level that drags on pays better and better, and the thing at the top of a class
// tires, so a weak factory slows a run down without stalling it.
export const IMPATIENCE = { after: 36, double: 18 };

export const DOCK = { cooldown: 9, range: 11.5, arc: 1.2 };
export const POST = { every: 3, range: 18, reach: 1.7 }; // direct mail goes further than anything else
export const SHOT = { speed: 15, range: 12, radius: 0.3, damage: 3, perLayer: 0.25, carton: 0.6 };
export const CHUTE = { cap: 7, stuck: 60 };
export const SCORES = { heal: 1.1, dividend: 0.75, payout: 0.03, wrap: 1.5, crate: 1.1 };
