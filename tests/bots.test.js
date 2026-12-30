// Whole runs, played by things that don't care what they press.
import { test } from "node:test";
import assert from "node:assert/strict";
import { Game } from "../src/sim/game.js";
import { playRun } from "../src/sim/bots.js";

test("a bot can finish a run", () => {
  const ends = [1, 2, 3, 4, 5, 6].map((seed) => playRun(Game, seed, "mower").game.mode);
  assert.ok(ends.includes("won"), ends.join());
  assert.ok(ends.every((mode) => mode === "won" || mode === "dead"), ends.join());
});

test("pressing anything at any time never breaks a run", () => {
  for (let seed = 1; seed <= 6; seed++) playRun(Game, seed, "fumbler", { limit: 60 * 240 });
  // And in the second size class, where factories have factories in them.
  for (let seed = 1; seed <= 8; seed++) playRun(Game, seed, "fumbler", { limit: 60 * 180, from: "county" });
  for (let seed = 1; seed <= 8; seed++) playRun(Game, seed, "fumbler", { limit: 60 * 180, from: seed % 2 ? "region" : "finale" });
});
