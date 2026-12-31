// Creatures keep these numbers for the whole run. `edible` is the size class and
// level at which you can swallow one; it's the only thing that ever changes about
// how they treat you. Sizes and speeds are in the units of their home class.
export const CREATURES = {
  grub: { name: "Grub", home: 1, r: 0.32, hp: 3, speed: 1.6, damage: 0, edible: [1, 1], pack: ["P"], ai: "wander" },
  beetle: { name: "Beetle", home: 1, r: 0.42, hp: 8, speed: 3.3, damage: 4, edible: [1, 3], pack: ["P"], ai: "chase" },
  wasp: { name: "Wasp", home: 1, r: 0.36, hp: 7, speed: 6.2, damage: 5, edible: [1, 5], pack: ["S", "S"], ai: "dart", air: true },
  toad: { name: "Toad", home: 1, r: 0.68, hp: 30, speed: 8.5, damage: 7, edible: [1, 6], pack: ["P", "P"], ai: "hop" },
  hedgehog: { name: "Hedgehog", home: 1, r: 0.62, hp: 46, speed: 2.6, damage: 8, edible: [2, 1], pack: ["P", "P", "F"], ai: "charge" },
  goose: { name: "Goose", home: 1, r: 1.0, hp: 170, speed: 5.0, damage: 12, edible: [2, 1], pack: ["P", "P", "P", "F", "P", "P", "F", "S"], ai: "chase" },

  gosling: { name: "Goose", home: 2, looks: "goose", r: 0.5, hp: 30, speed: 3.4, damage: 0, edible: [2, 1], pack: ["P", "P", "P", "F"], ai: "wander" },
  crow: { name: "Crow", home: 2, r: 0.46, hp: 34, speed: 6.6, damage: 5, edible: [2, 3], pack: ["P", "S", "P", "S"], ai: "dart", air: true },
  boar: { name: "Boar", home: 2, r: 0.75, hp: 110, speed: 3.2, damage: 11, edible: [2, 4], pack: ["P", "P", "P", "F"], ai: "charge" },
  stag: { name: "Stag", home: 2, r: 0.85, hp: 150, speed: 8.8, damage: 12, edible: [2, 5], pack: ["P", "P", "F", "S"], ai: "hop" },
  oak: { name: "Concerned Oak", home: 2, r: 1.15, hp: 420, speed: 1.7, damage: 16, edible: [2, 6], pack: ["F", "F", "S", "F"], crates: 3, ai: "chase" },
  bear: { name: "Bear", home: 2, r: 1.2, hp: 520, speed: 4.7, damage: 20, edible: [2, 7], pack: ["P", "P", "P", "P"], crates: 2, ai: "chase" },
  storm: { name: "Local Thunderstorm", home: 2, r: 4.2, hp: 2600, speed: 2.7, damage: 16, edible: [2, 7], pack: ["S", "S", "S", "S"], crates: 6, helpings: 5, helping: 420, ai: "storm", air: true, boss: true },

  // Places, not animals. `bulk` means it moves you, not the other way round.
  root: { name: "Root", home: 3, r: 0.5, hp: 150, speed: 2.7, damage: 7, edible: [3, 4], pack: ["F", "F", "F", "F"], ai: "root" },
  molehill: { name: "Molehill", home: 3, r: 0.95, hp: 500, speed: 5.6, damage: 12, edible: [3, 6], pack: ["P", "F", "P", "S"], ai: "burrow" },
  hill: { name: "Hill", home: 3, r: 3.1, hp: 4200, speed: 2.1, damage: 22, edible: [3, 7], pack: ["F", "P", "F", "S"], crates: 6, ai: "hill", bulk: true },
  river: { name: "River", home: 3, r: 2.3, hp: 1100, speed: 3.3, damage: 7, edible: [3, 7], pack: ["S", "S", "P", "S"], ai: "river", bulk: true },
  // What the river sends down at you once it's on the menu. Shot flat, it's a drink like the rest.
  swell: { name: "Swell", home: 3, r: 2.1, hp: 3000, speed: 5.6, damage: 55, edible: [3, 7], pack: ["S", "S", "S", "S"], crates: 2, ai: "swell", bulk: true, wave: true },
};

// What turns up at each level: [creature, seconds between arrivals, most alive at once, how many come together].
export const WAVES = {
  1: {
    1: [["grub", 1.6, 10], ["beetle", 1.3, 12]],
    2: [["grub", 2.4, 8], ["beetle", 0.42, 34]],
    3: [["beetle", 0.6, 30], ["wasp", 0.85, 16]],
    4: [["beetle", 0.9, 24], ["wasp", 0.5, 28], ["toad", 2.6, 8]],
    5: [["beetle", 1.4, 16], ["wasp", 0.9, 18], ["toad", 1, 22]],
    6: [["wasp", 1.6, 12], ["toad", 1.4, 16], ["hedgehog", 1.2, 20], ["goose", 24, 1]],
    7: [["wasp", 1.8, 10], ["toad", 1.6, 14], ["hedgehog", 0.85, 28], ["goose", 12, 3]],
  },
  2: {
    1: [["gosling", 1.3, 14], ["crow", 0.9, 18]],
    2: [["gosling", 2.4, 8], ["crow", 0.55, 30], ["boar", 2.4, 8]],
    3: [["gosling", 3.4, 6], ["crow", 1, 18], ["boar", 1, 24], ["storm", 6, 1]],
    4: [["crow", 1.4, 14], ["boar", 1.2, 20], ["stag", 1.3, 16], ["storm", 6, 1]],
    5: [["boar", 1.4, 16], ["stag", 1.1, 20], ["oak", 5, 5], ["storm", 6, 1]],
    6: [["boar", 2, 12], ["stag", 1.4, 18], ["oak", 4, 7], ["bear", 4.5, 6], ["storm", 6, 1]],
    7: [["boar", 2.4, 10], ["stag", 1.8, 14], ["oak", 4, 7], ["bear", 3, 8], ["storm", 1, 1]],
  },
  // Everything from the class below, at its old size, in herds. The river is always there.
  3: {
    1: [["boar", 2, 40, 9], ["crow", 4, 24, 8], ["storm", 5, 5], ["root", 1.2, 12], ["hill", 5, 2]],
    2: [["boar", 2.6, 30, 9], ["bear", 5, 18, 5], ["storm", 6, 5], ["root", 0.6, 24], ["hill", 6, 2]],
    3: [["stag", 3, 28, 8], ["storm", 7, 4], ["root", 0.7, 22], ["molehill", 2.2, 6], ["hill", 7, 3]],
    4: [["stag", 4, 21, 8], ["bear", 6, 15, 5], ["storm", 8, 4], ["root", 1.4, 14], ["molehill", 1, 16], ["hill", 6, 4]],
    5: [["boar", 5, 27, 9], ["storm", 8, 4], ["root", 2, 10], ["molehill", 0.8, 20], ["hill", 5, 5]],
    6: [["bear", 6, 15, 5], ["storm", 8, 4], ["root", 2, 10], ["molehill", 1.4, 14], ["hill", 3, 9]],
    7: [["boar", 5, 27, 9], ["storm", 8, 4], ["root", 2.4, 10], ["molehill", 2.4, 10], ["hill", 6, 5]],
  },
};
