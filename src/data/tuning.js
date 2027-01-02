// Numbers that shape the whole run. Seconds unless it says otherwise.
export const TICK = 1 / 60;
export const GRID = 5;
export const CRATE = 4; // things in a crate, and how much faster a folded factory runs
export const LOAD = 2048; // the most parts one product can have: everything in it, every layer and every crate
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
  gulp: 3, // how much faster the wet end goes down than anything else in the mouth
  tame: 5, // points at the wet end that are harmless, and can be swallowed together, once it's on the menu
  ashore: 16, // how far from the edge of the map the wet end pulls back to be eaten
};
// On the menu, the river fights back with swells: creatures that run down it and burst over whatever
// is at the wet end. They come in sets, one at first and up to four by the end. The harvester is
// too slow to dodge on sight, so one is in view for seconds, no faster than you are, and there's
// more than one answer: shoot it flat, freeze it, dry the bed ahead of it, or be somewhere else.
export const SURGE = { lull: 3.4, least: 2.6, apart: 1.2, set: 4, first: 0.5, from: 9, spent: 0.25, warning: 1.8, reach: 5, push: 9, flat: 6, worth: 2 };
// The storm that ends the second class strikes where you're heading: straight on is always wrong, and
// slowing down or curving away is right. With every bite you take out of it, one more way is shut.
// Each spot is [how far along your course, how far to one side].
export const VOLLEY = { every: 2, bolts: 3, damage: 32, warning: 1.4, spots: [[1, 0], [1, 3.1], [1, -3.1], [0, 0], [0.5, 4.6], [0.5, -4.6], [0.9, 6.4]] };
// Molehills aim for where you'll be when the warning runs out if you carry on as you are, so any change of mind gets you clear.
// `off` is how far out that guess can be, in seconds and in units. Only one comes up at a time.
export const MOLE = { warning: 1.25, off: 0.15, loose: 0.5, reach: 0.35, stand: 3.4 };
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
// tires, so a weak factory slows a run down without stalling it. From the second class on, a new
// level starts by paying less, so a strong one can't skip through them.
export const IMPATIENCE = { after: 36, double: 18, slow: 0.45, warm: 21 };

export const DOCK = { cooldown: 9, range: 11.5, arc: 1.2 };
export const POST = { every: 3, range: 18, reach: 1.7 }; // direct mail goes further than anything else
export const SHOT = { speed: 15, range: 12, radius: 0.3, damage: 3, perLayer: 0.25, carton: 0.7 };
export const CHUTE = { cap: 7, stuck: 60 };
// However good the goods, a hull is only mended so fast: percent a second, and how much of that can be saved up.
export const MEND = { most: 4, saved: 5 };
// The same goes for growth from the shareholders, as a share of the level. A folded factory gets stuck sixteen times faster.
export const PAYOUT = { most: 0.018, saved: 0.09 };
// The Winter Sale: how much it takes, how long everything stays frozen, how far out, and the least time from one to the
// next. A quarter of the time at most, like the real one.
export const WINTER = { full: 6, seconds: 2.9, slow: 6, reach: 19, every: 12 };
// How many times as much turns up while your old company is aboard, in each size class.
export const GRUDGE = { 1: 1.6, 2: 1.15, 3: 1 };
export const SCORES = { heal: 1.5, dividend: 0.75, wrap: 1.5, crate: 1.1 };

// The end of a run. NOTICE and PASSED are ticks, and so are the numbers in ACQUIRED: how long the
// thing that picked you stands still, and when the view has pulled out far enough to turn the page.
export const NOTICE = 270;
export const PASSED = 150;
export const ACQUIRED = { still: 210, out: 660 };
// How something else chooses a card. Seconds, except `after` in ticks. You're dealt first and on your own, and it only
// starts looking after `open`. `memory` is how
// long what you turned out goes on counting. `full` is how long it looks at a card before taking it, when that card is at par.
// Turning an offer down for good: how many every run has, how many machines won for one more, and how long the stamp takes to dry, in ticks.
export const BANS = { first: 1, each: 3, stamp: 38 };
export const REVIEW = { open: 3, read: 1.8, think: 0.3, step: 0.22, doubt: 1.4, sure: 0.68, sway: 1.15, full: 9, slowest: 0.5, fastest: 1.5, memory: 3.5, after: 90 };
