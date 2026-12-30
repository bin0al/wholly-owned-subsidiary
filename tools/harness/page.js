// The half of the harness that lives in the page. Only loaded with ?harness.
export function startHarness({ game, view, hud, input, tick, draw }) {
  window.harness = {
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
