// Plays the game with nothing but a gamepad. The bot decides; this only moves the stick and buttons.
import { BOTS, build } from "../../src/sim/bots.js";
import { Builder } from "../../src/sim/builder.js";
import { GRID } from "../../src/data/tuning.js";
import { at } from "../../src/sim/factory.js";

const BUTTON = { place: 0, back: 1, factory: 3, next: 5, rotate: 7, up: 12, down: 13, left: 14, right: 15 };

export const createPad = () => ({ connected: true, axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false })) });

export class Pilot {
  constructor(game, rng, pad) {
    Object.assign(this, { game, rng, pad, wanted: null, pressed: null, presses: 0 });
    // The bot sees the real game, but its hands only reach the stick.
    this.eyes = Object.create(game, { steer: { value: (x, y) => ([pad.axes[0], pad.axes[1]] = [x, y]) } });
  }

  tick() {
    const { game, pad } = this;
    if (this.pressed !== null) {
      pad.buttons[this.pressed].pressed = false;
      this.pressed = null;
      return;
    }
    if (game.mode === "drive") return BOTS.mower(this.eyes, this.rng);
    pad.axes[0] = pad.axes[1] = 0;
    if (game.modeTicks < 60) return;
    if (game.mode === "build") return this.build();
    this.wanted = null;
    if (game.mode === "pick") {
      this.card ??= this.rng.int(game.cards.length);
      if (game.menu !== this.card) return this.push("right");
      this.card = null;
      return this.push("place");
    }
    if (game.mode === "title" || game.mode === "paused") this.push("place");
  }

  build() {
    const { builder } = this.game;
    this.wanted ??= this.plan();
    const next = this.wanted.findIndex((cell, i) => cell && cell.part !== builder.def.cells[i]?.part);
    if (next < 0) {
      this.wanted = null;
      return this.push("factory");
    }
    const x = next % GRID;
    const y = Math.floor(next / GRID);
    if (builder.x !== x) return this.push(builder.x < x ? "right" : "left");
    if (builder.y !== y) return this.push(builder.y < y ? "down" : "up");
    const { part, sub } = this.wanted[at(x, y)];
    if (builder.hand !== (sub ? `${part}:${sub}` : part)) return this.push("next");
    this.push("place");
  }

  // Works the layout out on a copy, so the real one only changes through the pad.
  plan() {
    const { defs, topId, pool } = this.game;
    const copy = { defs: structuredClone(defs), pool: { ...pool } };
    copy.builder = new Builder(copy.defs, topId, copy.pool);
    build(copy, this.rng);
    return copy.defs[topId].cells;
  }

  push(action) {
    this.pressed = BUTTON[action];
    this.presses++;
    this.pad.buttons[this.pressed].pressed = true;
  }
}
