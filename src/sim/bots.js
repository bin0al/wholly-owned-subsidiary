// Players that never get tired. They use the same commands a person does.
import { createRng } from "./rng.js";
import { GRID } from "../data/tuning.js";
import { BARE, BUSH, FENCE, WATER } from "./ground.js";
import { canSwallow, isHidden } from "./creatures.js";
import { survey } from "./factory.js";
import { guestOf } from "./company.js";

// Drives toward food and away from trouble; puts each new part where it does most.
function mower(game, rng, { always, never, reckless, idle } = {}) {
  if (game.settled) return game.press("place");
  if (game.driving) {
    if (game.tick % 8) return;
    const { x, y } = idle && game.mode !== "drive" ? { x: 0, y: 0 } : roam(game, rng, reckless);
    game.steer(x, y);
  } else if (game.mode === "pick") {
    if (game.modeTicks <= 13) return;
    const is = (card, want) => card === want || (want === "company" && guestOf(card));
    const liked = game.cards.flatMap((card, i) => (is(card, never) ? [] : [i]));
    const loved = game.cards.findIndex((card) => is(card, always));
    game.choose(loved >= 0 ? loved : rng.pick(liked));
  } else if (game.mode === "build") {
    build(game, rng);
    game.resume();
  } else if (game.mode === "title") game.press("place");
}

// The way to head right now. Whatever owns you in the end drives like this too.
export function roam(game, rng, reckless = false) {
  const { player } = game;
  let x = 0;
  let y = 0;
  let best = -Infinity;
  for (let i = 0; i < 16; i++) {
    const angle = (i / 16) * Math.PI * 2;
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    let score = Math.cos(angle - player.a) * 1.5 + rng.next() * 0.3;
    for (let far = 2; far < 22; far += 2) {
      const type = game.ground.at(player.x + cos * far, player.y + sin * far);
      if (type === -1) score -= 3 / far;
      else if (type > BARE && type !== FENCE && type !== WATER && (type !== BUSH || game.level >= 3)) score += 2.4 / (far + 2);
    }
    for (const good of game.goods) score += pull(player, good, cos, sin, 5);
    for (const creature of game.creatures) {
      if (creature.kind.wave && !canSwallow(game, creature) && (reckless || game.river.due > 2.4)) continue;
      if (isHidden(creature) || (creature.boss && !canSwallow(game, creature))) continue;
      score += canSwallow(game, creature) ? pull(player, creature, cos, sin, creature.boss ? 500 : creature.kind.wave ? 60 : 7 / creature.shrink) : -pull(player, creature, cos, sin, creature.kind.damage * 0.9);
    }
    for (const node of game.river?.nodes || []) {
      if (node === game.river.end && game.river.served) score += chase(player, node, cos, sin) * (reckless || game.river.due > 1.9 ? 14 : Math.hypot(node.x - player.x, node.y - player.y) < 7.5 ? -30 : 0);
      else if (node.state !== "dry" && !game.river.tame(node) && node.frozen <= 0) score -= pull(player, node, cos, sin, 5);
    }
    if (!reckless) for (const bolt of game.bolts) score -= pull(player, bolt, cos, sin, 14);
    if (score > best) [best, x, y] = [score, cos, sin];
  }
  return { x, y };
}

function pull(player, thing, cos, sin, weight) {
  const dx = thing.x - player.x;
  const dy = thing.y - player.y;
  const far = Math.hypot(dx, dy) || 1;
  const along = (dx * cos + dy * sin) / far;
  return along < 0.5 || far > 18 ? 0 : (weight * along) / (far + 2);
}

// The end of the river may be on the other side of the map.
function chase(player, thing, cos, sin) {
  const dx = thing.x - player.x;
  const dy = thing.y - player.y;
  return (dx * cos + dy * sin) / (Math.hypot(dx, dy) || 1);
}

// Tries the new part on every cell where it could go and keeps the best.
export function build(game, rng) {
  const { builder } = game;
  for (const part of Object.keys(game.pool)) {
    while (game.pool[part] > 0) {
      let best = null;
      let bestScore = -Infinity;
      for (const trail of part === "mail" ? floors(game.defs, game.topId) : [[]]) {
        visit(builder, trail);
        const { def } = builder;
        for (let i = 0; i < GRID * GRID; i++) {
          if (def.cells[i]?.part !== "belt") continue;
          builder.setCursor(i % GRID, Math.floor(i / GRID));
          const cells = [...def.cells];
          cells[i] = builder.shaped(part);
          const defs = { ...game.defs, [def.id]: { ...def, cells } };
          const score = judge(game, survey(defs, game.topId, 10)) * (1 + rng.next() * 0.05) + (part === "dividend" ? survey(defs, game.topId, 10, { full: true }).dividend : 0);
          if (score > bestScore) [best, bestScore] = [{ trail, i }, score];
        }
        while (builder.leave());
      }
      if (best === null) return;
      visit(builder, best.trail);
      builder.hand = part;
      builder.setCursor(best.i % GRID, Math.floor(best.i / GRID));
      builder.press();
      builder.release();
      while (builder.leave());
    }
  }
}

// Firepower, and what's mended makes it last longer.
function judge(game, report) {
  const fire = report.fired.flatMap((side) => side || []).reduce((sum, { product, rate }) => sum + product.price * rate, 0);
  return (fire + 1) * (1 + 0.25 * Math.min(4, game.worth("repair", report.repair))) * (1 + 0.5 * game.cold(report.winter));
}

// The way in to every different factory, as the tiles to open one after another.
export function floors(defs, id, trail = [], seen = new Set([id])) {
  return [trail, ...defs[id].cells.flatMap((cell, i) => (cell?.part === "sub" && !seen.has(cell.sub) ? floors(defs, cell.sub, [...trail, i], seen.add(cell.sub)) : []))];
}

function visit(builder, trail) {
  for (const i of trail) {
    builder.setCursor(i % GRID, Math.floor(i / GRID));
    builder.enter();
  }
}

// Drives well enough to get somewhere, and presses anything at all in the menus.
// Finds crashes, not balance.
function fumbler(game, rng) {
  if (game.mode === "paused") return game.press("back");
  if (game.driving) {
    if (rng.next() < 0.003) game.press(rng.pick(["factory", "back"]));
    else mower(game, rng);
    return;
  }
  if (rng.next() < 0.5) return;
  const action = rng.pick(["up", "down", "left", "right", "place", "place", "remove", "rotate", "next", "prev", "back", "factory"]);
  if (game.mode === "build" && ["back", "factory"].includes(action) && rng.next() < 0.93) return;
  game.press(action);
  if (rng.next() < 0.8) game.release(action);
}

// Plays a whole run properly and then, on the last screen, lets go of the wheel.
const loafer = (game, rng, taste) => mower(game, rng, { ...taste, idle: true });

export const BOTS = { mower, fumbler, loafer };

export function playRun(Game, seed, botName, { limit = 60 * 60 * 25, from, taste, progress } = {}) {
  const bot = BOTS[botName];
  if (!bot) throw new Error(`No bot "${botName}". There are: ${Object.keys(BOTS).join(", ")}`);
  const game = new Game(seed, progress);
  const rng = createRng(seed + 99);
  const levels = [];
  if (from) game.checkpoint(from);
  for (let i = 0; i < limit && game.mode !== "dead" && game.mode !== "won"; i++) {
    bot(game, rng, taste);
    game.step();
    for (const event of game.events) if (event.type === "level" || event.type === "fold") levels.push([`${event.tier}.${event.level || 1}`, Math.round(event.tick / 60)]);
    game.events.length = 0;
  }
  return { game, levels };
}
