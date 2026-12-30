// Players that never get tired. They use the same commands a person does.
import { createRng } from "./rng.js";
import { GRID } from "../data/tuning.js";
import { LAYERS } from "../data/parts.js";
import { BARE, BUSH, FENCE } from "./ground.js";
import { canSwallow, isEdible } from "./creatures.js";
import { survey } from "./factory.js";

// Drives toward food and away from trouble; puts each new part where it does most.
function mower(game, rng) {
  if (game.mode === "drive") {
    if (game.tick % 8) return;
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
        else if (type > BARE && type !== FENCE && (type !== BUSH || game.level >= 3)) score += 2.4 / (far + 2);
      }
      for (const good of game.goods) score += pull(player, good, cos, sin, 5);
      for (const creature of game.creatures) {
        if (creature.kind.boss && !isEdible(game, creature)) continue;
        score += canSwallow(game, creature) ? pull(player, creature, cos, sin, creature.kind.boss ? 500 : 7) : -pull(player, creature, cos, sin, creature.kind.damage * 0.9);
      }
      for (const bolt of game.bolts) score -= pull(player, bolt, cos, sin, 14);
      if (score > best) [best, x, y] = [score, cos, sin];
    }
    game.steer(x, y);
  } else if (game.mode === "pick") {
    if (game.modeTicks > 13) game.choose(rng.int(game.cards.length));
  } else if (game.mode === "build") {
    build(game, rng);
    game.resume();
  } else if (game.mode === "title") game.press("place");
}

function pull(player, thing, cos, sin, weight) {
  const dx = thing.x - player.x;
  const dy = thing.y - player.y;
  const far = Math.hypot(dx, dy) || 1;
  const along = (dx * cos + dy * sin) / far;
  return along < 0.5 || far > 18 ? 0 : (weight * along) / (far + 2);
}

// Tries the new part on every cell of the top factory and keeps the best.
function build(game, rng) {
  const { builder } = game;
  for (const part of Object.keys(game.pool)) {
    while (game.pool[part] > 0) {
      let best = null;
      let bestScore = -Infinity;
      const before = JSON.stringify(builder.def.cells);
      for (let i = 0; i < GRID * GRID; i++) {
        const cell = builder.def.cells[i];
        if (!cell || cell.part !== "belt") continue;
        const spare = { ...builder.def, cells: JSON.parse(before) };
        const [name, sub] = part.split(":");
        spare.cells[i] = sub ? { part: name, d: 0, sub } : { part: name, d: cell.d };
        const report = survey({ ...game.defs, [spare.id]: spare }, spare.id, 10);
        let score = rng.next() * 2 + Math.min(report.repair, 3) + report.dividend * 0.2;
        for (const side of report.sides) for (const { product, rate } of side || []) score += rate * product.price;
        if (score > bestScore) [best, bestScore] = [i, score];
      }
      if (best === null) return;
      builder.hand = part;
      builder.setCursor(best % GRID, Math.floor(best / GRID));
      builder.press();
      builder.release();
    }
  }
}

// Presses anything at all. Finds crashes, not balance.
function fumbler(game, rng) {
  if (game.mode === "drive" && rng.next() < 0.03) game.steer(rng.range(-1, 1), rng.range(-1, 1));
  if (rng.next() < 0.2) {
    const action = rng.pick(["up", "down", "left", "right", "place", "remove", "rotate", "next", "prev", "back", "factory"]);
    if (game.mode === "paused" && action === "place") return;
    game.press(action);
    if (rng.next() < 0.7) game.release(action);
  }
}

export const BOTS = { mower, fumbler };

export function playRun(Game, seed, botName, limit = 60 * 60 * 25) {
  const bot = BOTS[botName];
  if (!bot) throw new Error(`No bot "${botName}". There are: ${Object.keys(BOTS).join(", ")}`);
  const game = new Game(seed);
  const rng = createRng(seed + 99);
  const levels = [];
  for (let i = 0; i < limit && game.mode !== "dead" && game.mode !== "won"; i++) {
    bot(game, rng);
    game.step();
    for (const event of game.events) if (event.type === "level" || event.type === "fold") levels.push([`${event.tier}.${event.level || 1}`, Math.round(event.tick / 60)]);
    game.events.length = 0;
  }
  return { game, levels };
}

export { LAYERS };
