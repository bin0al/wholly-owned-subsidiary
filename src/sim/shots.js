// Goods in flight. A shot is a product; whatever is outermost decides how it
// flies and what happens when it opens. Then the rest carries on.
import { LAYERS, CORES } from "../data/parts.js";
import { SHOT, TICK } from "../data/tuning.js";
import { hitDamage, unpack } from "./product.js";
import { near, isEdible, isHidden, isTarget } from "./creatures.js";

const MOST = 420;
const wide = (mass) => mass ** 0.3; // effects grow with what's inside, but gently

export function shoot(game, product, x, y, angle, { power = 1, reach = 1, skip = 0, depth = 0 } = {}) {
  if (game.shots.length >= MOST) return;
  const layer = product.type === "layer" ? LAYERS[product.op] : null;
  game.shots.push({
    id: game.nextId++,
    product,
    x,
    y,
    dx: Math.cos(angle),
    dy: Math.sin(angle),
    left: SHOT.range * reach * (layer?.range || 1),
    power,
    skip, // the creature it just came out of
    skipFor: skip ? 6 : 0,
    depth,
    age: 0,
  });
}

export function stepShots(game) {
  const { shots } = game;
  const count = shots.length; // anything opened this tick starts moving next tick
  for (let i = 0; i < count; i++) {
    const shot = shots[i];
    const { product } = shot;
    shot.age++;
    const home = product.type === "layer" && LAYERS[product.op].flight?.home;
    if (home) steer(game, shot, home);
    const step = SHOT.speed * TICK;
    shot.x += shot.dx * step;
    shot.y += shot.dy * step;
    shot.left -= step;
    if (shot.skipFor > 0 && --shot.skipFor === 0) shot.skip = 0;
    const hit = strike(game, shot);
    if (hit) {
      game.damage(hit, hitDamage(product) * shot.power);
      touch(game, shot, hit);
    }
    if (hit || shot.left <= 0) {
      open(game, shot, hit);
      shot.gone = true;
    }
  }
  game.shots = shots.filter((shot) => !shot.gone);
}

function strike(game, shot) {
  const size = SHOT.radius * wide(shot.product.mass);
  for (const creature of near(game, shot.x, shot.y, size + 1.3)) {
    if (creature.id === shot.skip || (creature.flow ? creature.state === "dry" || creature.low : isEdible(game, creature)) || creature.boss || isHidden(creature)) continue;
    if (Math.hypot(creature.x - shot.x, creature.y - shot.y) < creature.r + size) return creature;
  }
  const storm = game.creatures.find((creature) => creature.boss);
  if (storm && storm.id !== shot.skip && isTarget(game, storm) && Math.hypot(storm.x - shot.x, storm.y - shot.y) < storm.r * 0.6) return storm;
  return null;
}

// What the contents themselves do on a hit, whatever they're wrapped in.
function touch(game, shot, creature) {
  const core = CORES[shot.product.kind];
  if (core.slow) creature.slow = Math.max(creature.slow, core.slow);
  if (core.push) shove(creature, shot.dx, shot.dy, core.push);
}

function open(game, shot, target) {
  const { product, x, y } = shot;
  const angle = Math.atan2(shot.dy, shot.dx);
  const next = { power: shot.power, reach: 0.55, skip: target ? target.id : 0, depth: shot.depth + 1 };
  game.emit("open", { x, y, op: product.type === "layer" ? product.op : product.type, kind: product.kind, hit: Boolean(target), mass: product.mass });
  if (product.type === "core") return;
  if (product.type === "crate") {
    const { items } = product;
    // The first thing out lands on whatever the crate hit. The rest carry on past it.
    items.forEach((item, i) => shoot(game, item, x, y, angle + (i - (items.length - 1) / 2) * 0.5, i ? next : { ...next, skip: 0 }));
    return;
  }
  const effect = LAYERS[product.op].open;
  const size = wide(product.mass);
  if (effect.patch) {
    const { radius, dps, seconds } = effect.patch;
    game.patches.push({ x, y, r: radius * size, dps: dps * product.mass * shot.power, t: seconds, whole: seconds });
    if (game.patches.length > 90) game.patches.shift();
  }
  if (effect.blast) {
    const { radius, damage, push } = effect.blast;
    for (const creature of near(game, x, y, radius * size + 1)) {
      const dx = creature.x - x;
      const dy = creature.y - y;
      const far = Math.hypot(dx, dy) || 0.01;
      if (!isTarget(game, creature) || far > radius * size + creature.r) continue;
      shove(creature, dx / far, dy / far, push);
      game.damage(creature, damage * product.mass * shot.power);
    }
  }
  if (effect.freeze) {
    for (const creature of near(game, x, y, effect.freeze.radius * size + 1)) {
      if (creature.boss || isHidden(creature) || (isEdible(game, creature) && !creature.flow) || Math.hypot(creature.x - x, creature.y - y) > effect.freeze.radius * size + creature.r) continue;
      creature.frozen = effect.freeze.seconds;
      creature.lift = 0;
    }
  }
  if (effect.shop) {
    const { every, seconds, reach } = effect.shop;
    // Closing down early sells nothing: whatever's left goes out of the door at once.
    if (game.shops.length >= 40) close(game, game.shops.shift());
    game.shops.push({ id: game.nextId++, x, y, stock: [...(unpack(product.inner) || [product.inner])], every, reach, t: seconds, wait: 0.12, power: shot.power, depth: shot.depth + 1, kind: product.kind, a: angle });
    return;
  }
  if (effect.split) {
    const { count, spread, damage } = effect.split;
    for (let i = 0; i < count; i++) shoot(game, product.inner, x, y, angle + (i - (count - 1) / 2) * spread, { ...next, power: shot.power * damage });
    return;
  }
  let aim = angle;
  if (effect.retarget) {
    const other = nearest(game, x, y, effect.retarget, next.skip);
    if (other) aim = Math.atan2(other.y - y, other.x - x);
  }
  shoot(game, product.inner, x, y, aim, next);
}

function shove(creature, dx, dy, push) {
  if (creature.boss || creature.kind.bulk) return;
  const weight = Math.max(0.6, creature.kind.r * 1.6);
  creature.kx += (dx * push) / weight;
  creature.ky += (dy * push) / weight;
}

export function nearest(game, x, y, range, skip = 0) {
  let best = null;
  let bestFar = range;
  for (const creature of near(game, x, y, range)) {
    if (creature.id === skip || !isTarget(game, creature)) continue;
    const far = Math.hypot(creature.x - x, creature.y - y) + (creature.boss ? 6 : creature.flow ? 3 : 0);
    if (far < bestFar) [best, bestFar] = [creature, far];
  }
  return best;
}

function steer(game, shot, rate) {
  const target = nearest(game, shot.x, shot.y, 9, shot.skip);
  if (!target) return;
  const want = Math.atan2(target.y - shot.y, target.x - shot.x);
  const now = Math.atan2(shot.dy, shot.dx);
  let turn = Math.atan2(Math.sin(want - now), Math.cos(want - now));
  turn = Math.max(-rate * TICK, Math.min(rate * TICK, turn));
  shot.dx = Math.cos(now + turn);
  shot.dy = Math.sin(now + turn);
}

export function stepPatches(game) {
  for (const patch of game.patches) {
    patch.t -= TICK;
    for (const creature of near(game, patch.x, patch.y, patch.r + 1)) {
      if (creature.kind.air || creature.lift > 0.5 || creature.flow || isHidden(creature) || isEdible(game, creature)) continue;
      if (Math.hypot(creature.x - patch.x, creature.y - patch.y) < patch.r + creature.r * 0.5) game.damage(creature, patch.dps * TICK, true);
    }
  }
  game.patches = game.patches.filter((patch) => patch.t > 0);
}

// Stalls sell what they were stocked with, one thing at a time, to whoever's nearest.
export function stepShops(game) {
  for (const shop of game.shops) {
    shop.t -= TICK;
    shop.wait -= TICK;
    if (shop.sold) shop.sold--;
    if (shop.t <= 0) {
      close(game, shop);
      continue;
    }
    if (shop.wait > 0 || !shop.stock.length) continue;
    const customer = nearest(game, shop.x, shop.y, shop.reach);
    if (!customer) continue;
    shop.wait = shop.every;
    shop.sold = 8;
    sell(game, shop, shop.stock.shift(), Math.atan2(customer.y - shop.y, customer.x - shop.x));
    if (!shop.stock.length) shop.t = Math.min(shop.t, 0.5);
  }
  game.shops = game.shops.filter((shop) => shop.t > 0);
}

const sell = (game, shop, product, angle) => shoot(game, product, shop.x, shop.y, angle, { power: shop.power, reach: 0.8, depth: shop.depth });

function close(game, shop) {
  shop.stock.forEach((product, i) => sell(game, shop, product, shop.a + (i / shop.stock.length) * Math.PI * 2));
  shop.stock = [];
}
