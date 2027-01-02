// Plays some bot runs on a thread of its own and sends back what's needed to measure them.
import { parentPort, workerData } from "node:worker_threads";
import { Game } from "../../src/sim/game.js";
import { playRun } from "../../src/sim/bots.js";
import { open } from "../../src/sim/progress.js";

const progress = workerData.progress ? open(workerData.progress) : undefined;

for (const seed of workerData.seeds) {
  const { game, levels } = playRun(Game, seed, workerData.bot, { taste: workerData.taste, progress });
  const { stats, ending } = game.record || game; // past the end, the game belongs to someone else
  parentPort.postMessage({
    seed,
    levels,
    mode: game.mode,
    ending,
    killer: game.killer,
    seconds: Math.round(stats.ticks / 60),
    shots: stats.shots,
    wasted: +(stats.spilledMass / Math.max(1, stats.swallowedMass)).toFixed(2),
    bare: +stats.bare.toFixed(2),
    offers: stats.offers,
  });
}
