import { Game } from "./sim/game.js";
import { View } from "./view/view.js";
import { Hud } from "./view/hud.js";
import { Sound } from "./view/sound.js";
import { Input } from "./input.js";
import { load, save } from "./save.js";

const query = new URLSearchParams(location.search);
const harness = query.has("harness");
const seed = query.has("seed") ? Number(query.get("seed")) : crypto.getRandomValues(new Uint32Array(1))[0] >>> 2;

const game = new Game(seed, load());
let saved = game.progress;
const view = new View(document.querySelector("canvas"), game);
const sound = new Sound(game, { silent: harness });
const hud = new Hud(game, view, sound);
const input = new Input(game, view, (device) => hud.setDevice(device));

function tick() {
  input.tick();
  game.step();
  if (saved !== game.progress) save((saved = game.progress));
  const events = game.events.splice(0);
  view.advance(events);
  hud.advance(events);
  sound.advance(events);
}

// The paperwork first: it knows where the window is that the game is seen through.
function draw() {
  hud.draw();
  view.draw();
}

if (harness) {
  // Agents step the game themselves. Nothing here exists in normal play.
  document.documentElement.classList.add("still");
  const { startHarness } = await import("../tools/harness/page.js");
  startHarness({ game, view, hud, input, tick, draw });
} else {
  let last = performance.now();
  let owed = 0;
  const frame = (now) => {
    // First, so that one mistake costs a frame and not the whole run.
    requestAnimationFrame(frame);
    owed = Math.min(owed + (now - last) / 1000, 0.1);
    last = now;
    input.poll();
    while (owed >= 1 / 60) {
      tick();
      owed -= 1 / 60;
    }
    draw();
  };
  requestAnimationFrame(frame);
}
