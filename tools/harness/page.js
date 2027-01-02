// The half of the harness that lives in the page. Only loaded with ?harness.
import { BOTS, floors } from "../../src/sim/bots.js";
import { GRID } from "../../src/data/tuning.js";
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
      // So that the next press belongs to this screen.
      if (window.fakePad) input.poll();
    },
    draw() {
      draw();
    },
    // Draws every third tick from here on: what's on the screen now, and then every floor of the factory with goods on
    // it. An old company on offer is taken on first. Goods take their time when you're deep inside, so that's longer.
    tour() {
      const look = (ticks = 240) => {
        for (let i = 0; i < ticks; i++) tick(), i % 3 || draw();
      };
      look();
      if (game.mode === "pick") {
        const own = game.cards.indexOf("sub:g0");
        game.choose(Math.max(0, own));
        if (own >= 0) game.builder.setCursor(2, game.factory.cells[12] ? 2 : 1), game.press("place"), game.release("place");
      }
      if (game.driving) game.openFactory();
      if (game.mode !== "build") return 0;
      while (game.builder.leave());
      const ways = floors(game.defs, game.topId);
      for (const way of ways) {
        for (const i of way) game.builder.setCursor(i % GRID, Math.floor(i / GRID)), game.builder.enter();
        look(900);
        while (game.builder.leave());
      }
      game.resume();
      look();
      return ways.length;
    },
    // How much there is to work out and draw, tick by tick, while a bot plays on.
    scan(name, ticks) {
      const load = [];
      for (let i = 0; i < ticks && game.mode !== "won" && game.mode !== "dead"; i++) {
        BOTS[name](game, chance);
        tick();
        load.push(game.mode === "drive" ? game.creatures.length + game.shots.length + game.goods.length + game.patches.length + game.shops.length * 4 : 0);
      }
      return load;
    },
    // Plays at full speed on the screen's own clock, as main.js does, and times every frame.
    live(name, seconds) {
      return new Promise((done) => {
        const gaps = [];
        const work = [];
        const most = { creatures: 0, shots: 0 };
        const start = performance.now();
        let last = start;
        let owed = 0;
        let thought = 0; // the bot trying out machines, which isn't the game's doing
        const frame = (now) => {
          if (thought < 4) gaps.push(now - last);
          thought = 0;
          owed = Math.min(owed + (now - last) / 1000, 0.1);
          last = now;
          const before = performance.now();
          while (owed >= 1 / 60) {
            const asked = performance.now();
            BOTS[name](game, chance);
            thought += performance.now() - asked;
            tick();
            owed -= 1 / 60;
          }
          draw();
          work.push(performance.now() - before - thought);
          most.creatures = Math.max(most.creatures, game.creatures.length);
          most.shots = Math.max(most.shots, game.shots.length);
          if (now - start < seconds * 1000) requestAnimationFrame(frame);
          else done({ gaps: gaps.slice(10), work: work.slice(10), most, level: `${game.tier}.${game.level}`, mode: game.mode });
        };
        requestAnimationFrame(frame);
      });
    },
    tick: () => game.modeTicks,
  };
  tick();
  view.snap();
  draw();
  window.harnessReady = true;
}
