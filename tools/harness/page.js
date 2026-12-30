// The half of the harness that lives in the page. Only loaded with ?harness.
import { BOTS } from "../../src/sim/bots.js";
import { createRng } from "../../src/sim/rng.js";
import { Pilot } from "./pilot.js";

export function startHarness({ game, view, hud, input, tick, draw }) {
  const chance = createRng(game.seed + 99);
  const pilot = window.fakePad && new Pilot(game, chance, window.fakePad);
  window.harness = {
    // Lets a bot take the wheel, to reach a real mid-run state. With --pad it only has the gamepad.
    bot(name, ticks) {
      for (let i = 0; i < ticks && game.mode !== "won" && game.mode !== "dead"; i++) {
        if (pilot) {
          pilot.tick();
          input.poll();
        } else BOTS[name](game, chance);
        tick();
      }
      hud.draw();
    },
    // Takes the bot's hands off the wheel, so what follows is only what you press.
    rest() {
      if (window.fakePad) {
        window.fakePad.axes.fill(0);
        for (const button of window.fakePad.buttons) button.pressed = false;
        input.poll();
      }
      game.steer(0, 0);
    },
    step(ticks) {
      for (let i = 0; i < ticks; i++) {
        if (window.fakePad) input.poll();
        tick();
      }
      hud.draw();
    },
    state: () => game.snapshot(),
    goto(name) {
      game.checkpoint(name);
      tick();
      for (let i = 0; i < 200 && game.mode !== "drive"; i++) view.advance([]);
      view.snap();
      hud.draw();
    },
    draw() {
      draw();
    },
    tick: () => game.modeTicks,
  };
  tick();
  view.snap();
  draw();
  window.harnessReady = true;
}
