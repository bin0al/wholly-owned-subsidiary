import test from "node:test";
import assert from "node:assert/strict";
import { Game } from "../src/sim/game.js";
import { createRng } from "../src/sim/rng.js";
import { Pilot, createPad } from "../tools/harness/pilot.js";

// Just enough browser for the input code: it listens on the window and asks for gamepads.
const heard = {};
let pads = [];
globalThis.addEventListener = (name, listener) => (heard[name] = listener);
Object.defineProperty(globalThis, "navigator", { value: { getGamepads: () => pads }, configurable: true });
const { Input } = await import("../src/input.js");

const key = (name, code) => heard[name]({ code, repeat: false, preventDefault() {} });

function setUp(seed) {
  const game = new Game(seed);
  const input = new Input(game, { canvas: { addEventListener() {} } }, () => {});
  const tick = () => (input.poll(), input.tick(), game.step(), (game.events.length = 0));
  return { game, input, tick };
}

test("a gamepad alone can play a run from the title to the end", () => {
  const endings = [];
  for (let seed = 1; seed <= 6; seed++) {
    const { game, tick } = setUp(seed);
    const pad = createPad();
    pads = [pad];
    const pilot = new Pilot(game, createRng(seed), pad);
    for (let i = 0; i < 90_000 && game.mode !== "won" && game.mode !== "dead"; i++) {
      pilot.tick();
      tick();
    }
    endings.push(game.mode);
    assert.ok(["won", "dead"].includes(game.mode), `seed ${seed} got stuck in ${game.mode}`);
  }
  assert.ok(endings.includes("won"), `Nobody finished: ${endings}`);
  pads = [];
});

for (const device of ["keys", "stick"])
  test(`holding the ${device} to steer doesn't scroll the cards, and still steers afterwards`, () => {
    const { game, tick } = setUp(1);
    const pad = createPad();
    pads = device === "stick" ? [pad] : [];
    const hold = (on) => (device === "stick" ? (pad.axes[0] = on ? 1 : 0) : key(on ? "keydown" : "keyup", "KeyD"));
    game.press("place");
    hold(true);
    for (let i = 0; i < 30; i++) tick();
    game.growth = game.need;
    for (let i = 0; i < 90; i++) {
      tick();
      assert.equal(game.menu, 0, "the highlight moved on its own");
    }
    assert.equal(game.mode, "pick");
    hold(false), tick(), hold(true), tick();
    assert.equal(game.menu, 1, "a fresh press should move it");
    game.choose(0);
    const { x } = game.builder;
    for (let i = 0; i < 60; i++) tick();
    assert.equal(game.builder.x, x, "the cursor moved on its own");
    game.resume();
    game.player.v = 0;
    for (let i = 0; i < 30; i++) tick();
    assert.ok(game.player.v > 1, "the harvester should already be moving");
    hold(false);
    pads = [];
  });
