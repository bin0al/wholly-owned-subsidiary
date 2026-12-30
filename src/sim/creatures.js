// What nature does about you. Creatures never change their numbers; when you've
// outgrown one, it stops hunting and starts running.
import { CREATURES, WAVES } from "../data/creatures.js";
import { HULL, LEVELS, TICK } from "../data/tuning.js";
import { BARE } from "./ground.js";

const rank = ([tier, level]) => tier * (LEVELS + 1) + level;

export function spawn(game, type, x, y, shrink = 1) {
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
    state: "walk",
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

// The weather is on the menu before it's within reach: it has to be shot down first.
export const isTarget = (game, creature) => creature.state !== "retreat" && creature.state !== "sunk" && (!isEdible(game, creature) || Boolean(creature.kind.boss));

// Frozen food keeps: you can get it down up to three levels early.
export const canSwallow = (game, creature) =>
  (isEdible(game, creature) && (!creature.kind.boss || creature.state === "sunk")) || (creature.frozen > 0 && !creature.kind.boss && rank(creature.kind.edible) <= rank([game.tier, game.level]) + 3);

// Only living ground sends anything.
export function runSpawns(game) {
  for (const [type, every, most] of WAVES[game.tier][game.level]) {
    game.spawnClock[type] = (game.spawnClock[type] ?? every * 0.4) - TICK;
    if (game.spawnClock[type] > 0) continue;
    game.spawnClock[type] = every;
    if (game.creatures.filter((creature) => creature.type === type).length >= most) continue;
    const spot = findLivingGround(game, CREATURES[type].boss ? 30 : 17);
    if (spot) spawn(game, type, spot.x, spot.y);
  }
}

function findLivingGround(game, distance) {
  const { x, y } = game.player;
  for (let tries = 0; tries < 26; tries++) {
    const angle = game.rng.range(0, Math.PI * 2);
    const far = distance + game.rng.range(0, 5) + tries * 0.8;
    const spot = { x: x + Math.cos(angle) * far, y: y + Math.sin(angle) * far };
    if (game.ground.at(spot.x, spot.y) > BARE) return spot;
  }
  return null;
}

export function stepCreatures(game) {
  const { player } = game;
  game.hash = hashCreatures(game.creatures);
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
      const move = isEdible(game, creature) && !["wander", "storm"].includes(creature.kind.ai) ? flee : AI[creature.kind.ai];
      creature.t -= TICK;
      move(game, creature, dx / far, dy / far, far, pace);
      if (!creature.kind.air) separate(game, creature);
    }
    const edge = game.ground.size - 1.2;
    creature.x = Math.max(1.2, Math.min(edge, creature.x));
    creature.y = Math.max(1.2, Math.min(edge, creature.y));
    if (far > 44 && !creature.kind.boss) creature.gone = true;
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
    creature.t = hunted ? 2.6 : 2.1;
    if (hunted) game.damage(creature, creature.full * 0.07, true); // it rains itself out in the end
    if (creature.state === "sunk") return;
    const { player } = game;
    for (let i = 0; i < (hunted ? 2 : 3); i++) {
      const lead = i * 0.55;
      game.bolts.push({
        x: player.x + Math.cos(player.a) * player.v * lead + game.rng.range(-1.4, 1.4) * i,
        y: player.y + Math.sin(player.a) * player.v * lead + game.rng.range(-1.4, 1.4) * i,
        r: 1.7,
        t: 1 + i * 0.16,
        whole: 1 + i * 0.16,
        damage: creature.kind.damage,
        fromX: creature.x,
        fromY: creature.y,
      });
    }
  },
};

function change(creature, state, seconds) {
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
  const { player, half, mouth } = game;
  const cos = Math.cos(player.a);
  const sin = Math.sin(player.a);
  const dx = creature.x - player.x;
  const dy = creature.y - player.y;
  const ahead = dx * cos + dy * sin;
  const side = -dx * sin + dy * cos;
  const swallow = canSwallow(game, creature);
  if (creature.kind.boss) {
    if (swallow && creature.bite <= 0 && ahead > 0 && Math.hypot(dx, dy) < half + 1.8) game.nibble(creature);
    return;
  }
  const inMouth = ahead > half * 0.6 && ahead < half + 1 + creature.r && Math.abs(side) < mouth + creature.r * 0.4;
  if (inMouth && swallow) return game.eat(creature);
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
  if (!creature.kind.air && !(creature.lift > 0.6)) {
    const push = (creature.r - Math.min(gap, creature.r)) * 0.5;
    creature.x += ((nx * cos - ny * sin) / gap) * push;
    creature.y += ((nx * sin + ny * cos) / gap) * push;
  }
  if (creature.bite > 0 || creature.frozen > 0 || !creature.kind.damage || isEdible(game, creature)) return;
  creature.bite = 0.75;
  game.hurt(creature.kind.damage, creature.kind.name);
  if (creature.state === "strike") change(creature, "walk", 1.2);
}

const CELL = 3;
const key = (x, y) => Math.floor(x / CELL) * 4096 + Math.floor(y / CELL);

export function hashCreatures(creatures) {
  const hash = new Map();
  for (const creature of creatures) {
    const k = key(creature.x, creature.y);
    const bucket = hash.get(k);
    if (bucket) bucket.push(creature);
    else hash.set(k, [creature]);
  }
  return hash;
}

export function* near(game, x, y, radius) {
  for (let cx = Math.floor((x - radius) / CELL); cx <= Math.floor((x + radius) / CELL); cx++)
    for (let cy = Math.floor((y - radius) / CELL); cy <= Math.floor((y + radius) / CELL); cy++) {
      const bucket = game.hash.get(cx * 4096 + cy);
      if (bucket) for (const creature of bucket) if (!creature.gone) yield creature;
    }
}

function separate(game, creature) {
  for (const other of near(game, creature.x, creature.y, creature.r + 0.8)) {
    if (other === creature || other.kind.air) continue;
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
