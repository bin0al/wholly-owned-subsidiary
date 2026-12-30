// Plays some bot runs on a thread of its own and sends back what's needed to measure them.
import { parentPort, workerData } from "node:worker_threads";
import { Game } from "../../src/sim/game.js";
import { playRun } from "../../src/sim/bots.js";

for (const seed of workerData.seeds) {
  const { game, levels } = playRun(Game, seed, workerData.bot, { taste: workerData.taste });
  const { stats } = game;
  parentPort.postMessage({
    seed,
    levels,
    mode: game.mode,
    killer: game.killer,
    seconds: Math.round(stats.ticks / 60),
    shots: stats.shots,
    wasted: +(stats.spilledMass / Math.max(1, stats.swallowedMass)).toFixed(2),
    bare: +game.ground.bareShare().toFixed(2),
    offers: stats.offers,
  });
}
