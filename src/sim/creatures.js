// What nature does about you. Creatures never change their numbers; when you've
// outgrown one, it stops hunting and starts running.
import { CREATURES, WAVES } from "../data/creatures.js";
import { GRUDGE, FOLD_SCALE, HILL, HULL, LEVELS, MOLE, TICK, VOLLEY } from "../data/tuning.js";
import { BARE, WATER } from "./ground.js";

const rank = ([tier, level]) => tier * (LEVELS + 1) + level;

// Anything from a smaller size class turns up at the size it always was.
export function spawn(game, type, x, y, shrink = FOLD_SCALE ** Math.max(0, game.tier - CREATURES[type].home)) {
  const kind = CREATURES[type];
  const creature = {
    id: game.nextId++,
    type,
    kind,
    x,
    y,
    r: kind.r / shrink,
    shrink,
    hp: kind.hp,
    a: game.rng.range(0, Math.PI * 2),
    kx: 0,
    ky: 0,
    boss: Boolean(kind.boss) && shrink === 1, // yesterday's weather is a puff of steam
    state: kind.ai === "hill" ? "asleep" : "walk",
    t: game.rng.range(0.2, 1.4),
    bite: 0,
    frozen: 0,
    slow: 0,
    flash: 0,
    lift: 0,
    spin: game.rng.next() < 0.5 ? -1 : 1,
  };
  game.creatures.push(creature);
  return creature;
}

export const isEdible = (game, creature) => rank(creature.kind.edible) <= rank([game.tier, game.level]);

// Nothing can touch what's underground.
export const isHidden = (creature) => creature.state === "under";

// Some things are on the menu before they're within reach: weather and swells have to be shot down first, and a river can always be boiled dry.
const upright = (creature) => (creature.boss ? creature.state !== "sunk" : creature.kind.wave && creature.state !== "flat");
export const isFood = (game, creature) => isEdible(game, creature) && !upright(creature) && !creature.flow;
const AWAY = ["retreat", "sunk", "under", "asleep", "dry", "flat"];
// Nobody shoots at the water while there's a swell coming down it.
export const isTarget = (game, creature) => !AWAY.includes(creature.state) && !creature.low && !isFood(game, creature) && !(creature.flow && game.river.rising);

// Frozen food keeps: you can get it down up to two levels early.
export const canSwallow = (game, creature) =>
  !isHidden(creature) && ((isEdible(game, creature) && !upright(creature)) || (creature.frozen > 0 && !creature.boss && rank(creature.kind.edible) <= rank([game.tier, game.level]) + 2));

// Only living ground sends anything.
export function runSpawns(game) {
  for (const [type, every, most, herd = 1] of WAVES[game.tier][game.level]) {
    // An old company has made enemies, and they still know where to find it.
    const grudge = game.seated && !CREATURES[type].boss ? GRUDGE[game.tier] : 1;
    game.spawnClock[type] = (game.spawnClock[type] ?? every * 0.4) - TICK * grudge;
    if (game.spawnClock[type] > 0) continue;
    game.spawnClock[type] = every;
    if (game.creatures.filter((creature) => creature.type === type).length >= most * grudge) continue;
    const kind = CREATURES[type];
    const spot = findLivingGround(game, kind.boss && kind.home === game.tier ? 30 : kind.bulk ? 25 : 17);
    if (!spot) continue;
    const { a } = spawn(game, type, spot.x, spot.y);
    for (let i = 1; i < herd; i++) spawn(game, type, spot.x + game.rng.range(-1.8, 1.8), spot.y + game.rng.range(-1.8, 1.8)).a = a;
  }
}

function findLivingGround(game, distance) {
  const { x, y } = game.player;
  for (let tries = 0; tries < 26; tries++) {
    const angle = game.rng.range(0, Math.PI * 2);
    const far = distance + game.rng.range(0, 5) + tries * 0.8;
    const spot = { x: x + Math.cos(angle) * far, y: y + Math.sin(angle) * far };
    const type = game.ground.at(spot.x, spot.y);
    if (type > BARE && type !== WATER) return spot;
  }
  return null;
}

export function stepCreatures(game) {
  const { player } = game;
  game.hash = hashCreatures(game.creatures);
  game.bulk = [...game.creatures.filter(({ kind }) => kind.bulk), ...(game.river?.nodes || [])];
  for (const creature of game.creatures) {
    if (creature.gone) continue;
    if (creature.bite > 0) creature.bite -= TICK;
    if (creature.flash > 0) creature.flash--;
    if (creature.slow > 0) creature.slow -= TICK;
    creature.x += creature.kx * TICK;
    creature.y += creature.ky * TICK;
    creature.kx *= 0.88;
    creature.ky *= 0.88;
    const dx = player.x - creature.x;
    const dy = player.y - creature.y;
    const far = Math.hypot(dx, dy) || 0.001;
    if (creature.frozen > 0) creature.frozen -= TICK;
    else {
      const pace = (creature.slow > 0 ? 0.45 : 1) * TICK;
      const beaten = isEdible(game, creature);
      if (beaten && isHidden(creature)) change(creature, "walk", 1);
      const move = beaten && creature.kind.ai !== "wander" && !creature.boss && !creature.kind.wave && creature.state !== "asleep" ? flee : AI[creature.kind.ai];
      creature.t -= TICK;
      move(game, creature, dx / far, dy / far, far, pace);
      if (!creature.kind.air && !creature.kind.bulk && !isHidden(creature)) separate(game, creature);
    }
    const edge = game.ground.size - 1.2;
    creature.x = Math.max(1.2, Math.min(edge, creature.x));
    creature.y = Math.max(1.2, Math.min(edge, creature.y));
    if (far > 44 && !creature.boss) creature.gone = true;
    else meetHull(game, creature);
  }
  game.creatures = game.creatures.filter((creature) => !creature.gone);
}

function walk(creature, dx, dy, speed) {
  creature.x += dx * speed;
  creature.y += dy * speed;
  creature.a = Math.atan2(dy, dx);
}

function flee(game, creature, dx, dy, far, pace) {
  creature.lift = Math.max(0, creature.lift - 0.05);
  const scare = 6 + game.scale * 2;
  if (far > scare) return AI.wander(game, creature, dx, dy, far, pace);
  const speed = Math.min(creature.kind.speed / creature.shrink, HULL.speed * HULL.flee);
  const side = Math.sin(game.tick * 0.05 + creature.id) * 0.7;
  walk(creature, -dx + dy * side, -dy - dx * side, speed * pace);
}

// The last thing on the menu circles within range of your guns until they bring it down. Then it runs.
function lead(game, creature, dx, dy, far, pace) {
  creature.full ??= creature.hp = creature.kind.helping;
  if (creature.state === "sunk") {
    const side = Math.sin(game.tick * 0.02 + creature.id) * 0.8;
    if (far > 14) walk(creature, dx, dy, HULL.speed * 0.5 * pace);
    else walk(creature, -dx + dy * side, -dy - dx * side, HULL.speed * 0.5 * pace);
    if (creature.t > 0) return;
    creature.hp = creature.full; // too slow: it's up again
    change(creature, "walk", 1.5);
  }
  const pull = Math.max(-1, Math.min(1, (far - 8.5) * 0.3));
  const [x, y] = [dx * pull - dy * creature.spin * 0.6, dy * pull + dx * creature.spin * 0.6];
  walk(creature, x, y, HULL.speed * (far > 13 ? 1.25 : 0.6) * pace);
}

const AI = {
  wander(game, creature, dx, dy, far, pace) {
    if (creature.t <= 0) {
      creature.t = game.rng.range(0.8, 2.4);
      creature.a += game.rng.range(-1.6, 1.6);
    }
    walk(creature, Math.cos(creature.a), Math.sin(creature.a), (creature.kind.speed / creature.shrink) * 0.5 * pace);
  },

  chase(game, creature, dx, dy, far, pace) {
    walk(creature, dx, dy, creature.kind.speed * pace);
  },

  // Circles, winds up, then goes for you in a straight line.
  dart(game, creature, dx, dy, far, pace) {
    const { speed } = creature.kind;
    if (creature.state === "walk") {
      const pull = (far - 6.5) * 0.35;
      const x = dx * pull - dy * creature.spin;
      const y = dy * pull + dx * creature.spin;
      const length = Math.hypot(x, y) || 1;
      walk(creature, x / length, y / length, speed * 0.8 * pace);
      if (creature.t <= 0 && far < 9) change(creature, "windup", 0.4);
    } else if (creature.state === "windup") {
      creature.a = Math.atan2(dy, dx);
      if (creature.t <= 0) change(creature, "strike", 0.62);
    } else {
      walk(creature, Math.cos(creature.a), Math.sin(creature.a), speed * 1.9 * pace);
      if (creature.t <= 0) change(creature, "walk", game.rng.range(1, 2.6));
    }
  },

  hop(game, creature, dx, dy, far, pace) {
    if (creature.state === "strike") {
      walk(creature, Math.cos(creature.a), Math.sin(creature.a), creature.kind.speed * pace);
      creature.lift = Math.sin(Math.max(0, creature.t / 0.5) * Math.PI) * 1.4;
      if (creature.t <= 0) change(creature, "walk", game.rng.range(0.5, 1));
    } else {
      creature.lift = 0;
      creature.a = Math.atan2(dy, dx);
      if (creature.t <= 0) change(creature, "strike", 0.5);
    }
  },

  charge(game, creature, dx, dy, far, pace) {
    const { speed } = creature.kind;
    if (creature.state === "walk") {
      walk(creature, dx, dy, speed * pace);
      if (creature.t <= 0 && far < 8.5) change(creature, "windup", 0.65);
    } else if (creature.state === "windup") {
      creature.a = Math.atan2(dy, dx);
      if (creature.t <= 0) change(creature, "strike", 1);
    } else {
      walk(creature, Math.cos(creature.a), Math.sin(creature.a), speed * 3.7 * pace);
      if (creature.t <= 0) change(creature, "walk", 1.1);
    }
  },

  // Comes for you across bare ground and leaves itself behind. Under living ground it hardly shows, and it's quicker.
  root(game, creature, dx, dy, far, pace) {
    const want = Math.atan2(dy, dx) + Math.sin(game.tick * 0.03 + creature.id * 1.7) * 0.75;
    const off = Math.atan2(Math.sin(want - creature.a), Math.cos(want - creature.a));
    const heading = creature.a + Math.max(-0.07, Math.min(0.07, off));
    const open = game.ground.at(creature.x, creature.y) === BARE;
    walk(creature, Math.cos(heading), Math.sin(heading), creature.kind.speed * (open ? 1 : 1.5) * pace);
    game.takeRoot(creature.x, creature.y);
    const beside = creature.spin * (game.tick % 40 < 20 ? 0.8 : -0.8);
    game.takeRoot(creature.x - Math.sin(heading) * beside, creature.y + Math.cos(heading) * beside);
  },

  // Goes under, comes up where you're about to be, and stands there for a while.
  burrow(game, creature, dx, dy, far, pace) {
    const { player, half } = game;
    if (creature.state === "walk") change(creature, "under", game.rng.range(0.4, 1.6));
    else if (creature.state === "under") {
      if (far > 1) walk(creature, dx, dy, creature.kind.speed * pace);
      if (creature.t > 0 || far > 6) return;
      if (game.creatures.some((other) => other.kind.ai === "burrow" && other.state === "windup" && other.frozen <= 0)) return change(creature, "under", game.rng.range(0.3, 1));
      const lead = MOLE.warning + game.rng.range(-MOLE.off, MOLE.off);
      creature.x = player.x + Math.cos(player.a) * player.v * lead + game.rng.range(-MOLE.loose, MOLE.loose);
      creature.y = player.y + Math.sin(player.a) * player.v * lead + game.rng.range(-MOLE.loose, MOLE.loose);
      change(creature, "windup", MOLE.warning);
    } else if (creature.state === "windup") {
      if (creature.t > 0) return;
      change(creature, "stand", MOLE.stand);
      game.emit("erupt", { x: creature.x, y: creature.y, r: creature.r });
      if (far < creature.r + half + MOLE.reach) game.hurt(creature.kind.damage, creature.kind.name);
      creature.bite = 1.5;
    } else if (creature.t <= 0) change(creature, "under", game.rng.range(0.8, 2.2));
  },

  // Scenery, until you get too close.
  hill(game, creature, dx, dy, far, pace) {
    const reach = creature.r + game.half;
    if (creature.state === "asleep") {
      if (game.level >= HILL.wakes && far < reach + HILL.near) game.wake(creature);
    } else if (creature.state === "waking") {
      if (creature.t <= 0) change(creature, "walk", 0.8);
    } else if (creature.state === "walk") {
      walk(creature, dx, dy, creature.kind.speed * pace);
      if (creature.t <= 0 && far < reach + 2.6) change(creature, "windup", HILL.windup);
    } else if (creature.t <= 0) {
      game.emit("slam", { x: creature.x, y: creature.y, r: HILL.slam });
      if (far < HILL.slam + game.half * 0.6) game.hurt(creature.kind.damage, creature.kind.name);
      change(creature, "walk", 2.4);
    }
  },

  // Goes where the river goes, so the river moves it.
  swell() {},

  // Follows overhead and drops lightning where you're about to be.
  storm(game, creature, dx, dy, far, pace) {
    if (creature.state === "retreat") {
      walk(creature, -dx, -dy, 3.4 * pace);
      creature.hp = Math.min(creature.kind.hp, creature.hp + (creature.kind.hp / 14) * TICK);
      if (creature.t <= 0) change(creature, "walk", 1);
      return;
    }
    const hunted = isEdible(game, creature);
    if (hunted) lead(game, creature, dx, dy, far, pace);
    else if (far > 3) walk(creature, dx, dy, creature.kind.speed * pace);
    if (creature.t > 0 || far > (hunted ? 20 : 14)) return;
    creature.t = hunted ? VOLLEY.every : 2.1;
    if (hunted) game.damage(creature, creature.full * 0.07, true); // it rains itself out in the end
    if (creature.state === "sunk") return;
    const { player } = game;
    const eaten = creature.kind.helpings - (creature.left ?? creature.kind.helpings);
    const spots = hunted ? VOLLEY.spots.slice(0, VOLLEY.bolts + eaten) : [[0, 0], [0.55, 0], [1.1, 0]];
    const flip = game.rng.next() < 0.5 ? 1 : -1;
    spots.forEach(([along, side], i) => {
      const loose = hunted ? 0.4 : 1.4 * i;
      const t = (hunted ? VOLLEY.warning : 1) + i * (hunted ? 0.08 : 0.16);
      const lead = hunted ? along * VOLLEY.warning : along;
      game.bolts.push({
        x: player.x + Math.cos(player.a) * player.v * lead - Math.sin(player.a) * side * flip + game.rng.range(-loose, loose),
        y: player.y + Math.sin(player.a) * player.v * lead + Math.cos(player.a) * side * flip + game.rng.range(-loose, loose),
        r: 1.7,
        t,
        whole: t,
        damage: hunted ? VOLLEY.damage : creature.kind.damage,
        fromX: creature.x,
        fromY: creature.y,
      });
    });
  },
};

export function change(creature, state, seconds) {
  creature.state = state;
  creature.t = seconds;
}

export function stepBolts(game) {
  for (const bolt of game.bolts) {
    bolt.t -= TICK;
    if (bolt.t > 0) continue;
    game.emit("lightning", { x: bolt.x, y: bolt.y, fromX: bolt.fromX, fromY: bolt.fromY });
    if (Math.hypot(game.player.x - bolt.x, game.player.y - bolt.y) < bolt.r + game.half * 0.7) game.hurt(bolt.damage, "Local Thunderstorm");
    for (const creature of near(game, bolt.x, bolt.y, bolt.r + 1)) {
      if (!creature.kind.air && Math.hypot(creature.x - bolt.x, creature.y - bolt.y) < bolt.r + creature.r) game.damage(creature, 70);
    }
  }
  game.bolts = game.bolts.filter((bolt) => bolt.t > 0);
}

function meetHull(game, creature) {
  if (isHidden(creature) || (creature.kind.ai === "burrow" && creature.state === "windup")) return;
  const { player, half, mouth } = game;
  const cos = Math.cos(player.a);
  const sin = Math.sin(player.a);
  const dx = creature.x - player.x;
  const dy = creature.y - player.y;
  const ahead = dx * cos + dy * sin;
  const side = -dx * sin + dy * cos;
  const swallow = canSwallow(game, creature);
  if (creature.boss) {
    if (swallow && creature.bite <= 0 && ahead > 0 && Math.hypot(dx, dy) < half + 1.8) game.nibble(creature);
    return;
  }
  const inMouth = ahead > half * 0.6 && ahead < half + 1 + creature.r && Math.abs(side) < mouth + creature.r * 0.4;
  if (inMouth && swallow) return game.eat(creature);
  if (creature.kind.wave) return; // the river decides when it breaks
  if (inMouth && creature.lift < 0.6) {
    creature.chewed = true;
    game.damage(creature, HULL.chew * 4 ** (game.tier - 1) * TICK, true);
    if (creature.gone) return;
  }
  // Nearest point of the hull, in its own frame.
  const px = Math.max(-half, Math.min(half + 0.5, ahead));
  const py = Math.max(-half, Math.min(half, side));
  let nx = ahead - px;
  let ny = side - py;
  let gap = Math.hypot(nx, ny);
  if (gap >= creature.r) return;
  if (gap < 0.001) {
    nx = ahead;
    ny = side;
    gap = Math.hypot(nx, ny) || 1;
  }
  if (creature.kind.bulk) {
    const push = creature.r - Math.min(gap, creature.r);
    player.x -= ((nx * cos - ny * sin) / gap) * push;
    player.y -= ((nx * sin + ny * cos) / gap) * push;
  } else if (!creature.kind.air && !(creature.lift > 0.6)) {
    const push = (creature.r - Math.min(gap, creature.r)) * 0.5;
    creature.x += ((nx * cos - ny * sin) / gap) * push;
    creature.y += ((nx * sin + ny * cos) / gap) * push;
  }
  if (creature.bite > 0 || creature.frozen > 0 || !creature.kind.damage || isEdible(game, creature) || creature.kind.bulk) return;
  creature.bite = 0.75;
  game.hurt(creature.kind.damage, creature.kind.name);
  if (creature.state === "strike") change(creature, "walk", 1.2);
}

const CELL = 3;
const key = (x, y) => Math.floor(x / CELL) * 4096 + Math.floor(y / CELL);

export function hashCreatures(creatures) {
  const hash = new Map();
  for (const creature of creatures) {
    if (creature.kind.bulk) continue; // too big for the buckets
    const k = key(creature.x, creature.y);
    const bucket = hash.get(k);
    if (bucket) bucket.push(creature);
    else hash.set(k, [creature]);
  }
  return hash;
}

// Called several times a tick for every shot and creature, so it's plain on purpose.
export function near(game, x, y, radius) {
  const found = [];
  const left = Math.floor((x - radius) / CELL);
  const right = Math.floor((x + radius) / CELL);
  const top = Math.floor((y - radius) / CELL);
  const bottom = Math.floor((y + radius) / CELL);
  for (let cx = left; cx <= right; cx++)
    for (let cy = top; cy <= bottom; cy++) {
      const bucket = game.hash.get(cx * 4096 + cy);
      if (bucket) for (const creature of bucket) if (!creature.gone) found.push(creature);
    }
  for (const big of game.bulk) {
    const dx = big.x - x;
    const dy = big.y - y;
    const reach = radius + big.r;
    if (dx * dx + dy * dy < reach * reach && !big.gone) found.push(big);
  }
  return found;
}

function separate(game, creature) {
  for (const other of near(game, creature.x, creature.y, creature.r + 0.8)) {
    if (other === creature || other.kind.air || other.flow || isHidden(other)) continue;
    const dx = creature.x - other.x;
    const dy = creature.y - other.y;
    const gap = Math.hypot(dx, dy) || 0.01;
    const overlap = creature.r + other.r - gap;
    if (overlap <= 0) continue;
    const share = (overlap * 0.4 * other.r) / (creature.r + other.r);
    creature.x += (dx / gap) * share;
    creature.y += (dy / gap) * share;
  }
}
