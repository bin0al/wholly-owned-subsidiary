// The strip on each card where its machine does what it does. Shots, fires and
// hits go by the real rules, so a demonstration can't drift from the game.
import { LAYERS, CORES } from "../data/parts.js";
import { TICK } from "../data/tuning.js";
import { raw, wrap, crate, unpack } from "../sim/product.js";
import { shoot, stepShots, stepPatches, stepShops, stepWells } from "../sim/shots.js";
import { hashCreatures } from "../sim/creatures.js";
import { feedSteadily, ration, survey } from "../sim/factory.js";
import { guestOf, revive } from "../sim/company.js";
import { paintGoods, paintPart } from "./icons.js";
import { WIDE as PLAN, paintPlan } from "./plate.js";

const [F, P] = ["F", "P"].map(raw);
const WIDE = 13.6; // how much of the world the strip shows
const MACHINE = 2.9; // where the machine stands
const MUZZLE = 4.1;
const HULL_EDGE = 5.6; // where direct mail leaves the hull
const css = (hex) => `#${hex.toString(16).padStart(6, "0")}`;
const [INK, PAPER, STEEL, RED] = ["#1c1a1f", "#f4ecd9", "#565d6b", "#e5352b"];

// Who's standing where, as [x, y, toughness]; when to start again; and the moment that says most in a still.
const SCENES = {
  fry: { foes: [[7.8, 0, 14], [7.9, 1.45, 9], [7.7, -1.45, 11]], end: 190, still: 64 },
  fizz: { foes: [[7.8, 0, 40], [8.5, -1.45, 40], [8.6, 1.4, 40]], end: 125, still: 59 },
  brand: { foes: [[8, -1.9, 20], [11.6, 1.5, 5]], end: 130, still: 63 },
  fun: { foes: [[7.8, 0, 7], [8.7, -2.2, 3], [11, 0, 3], [8.7, 2.2, 3]], end: 120, still: 57 },
  ice: { foes: [[7.8, -0.95, 40], [7.9, 0.95, 40], [11.6, 0, 40]], end: 150, still: 72 },
  // The stall opens on the first one it hits, then serves the rest.
  shop: { foes: [[7.2, 0, 26], [9.4, -1.9, 5], [11.6, -0.2, 5], [9.2, 1.9, 5]], end: 190, still: 96 },
  // Here the machine stands in for the hull, and something comes up from behind.
  spin: { foes: [[0.9, -2, 9], [6.7, -1.6, 5]], end: 160, still: 76, hull: 0.9 },
  pull: { foes: [[7.5, 0.3, 30], [9.3, -2.3, 6], [10, 1.9, 6], [6.3, 2.4, 6], [11.2, -0.4, 6]], end: 160, still: 64 },
  twin: { foes: [[12, -2, 3], [12.4, -0.7, 3], [12.1, 0.7, 3], [12.5, 2, 3]], end: 120, still: 72 },
  back: { end: 250, still: 146 },
  winter: { foes: [[8.2, -1.7, 40], [10.3, 0.2, 40], [7.9, 1.9, 40], [12.2, -1.8, 40]], end: 210, still: 104 },
  mail: { foes: [[8.4, -1.2, 5], [10.4, 0.9, 5]], end: 130, still: 72 },
  unbox: { end: 190, still: 104 },
  bundle: { foes: [[7.8, 0, 7], [9.9, -1.7, 3], [11.4, 0, 3], [9.9, 1.7, 3]], end: 150, still: 86 },
  repair: { end: 190, still: 96 },
  dividend: { end: 210, still: 128 },
  sub: { end: 150, still: 84 },
};

// What's on each card.
export const show = (card, game) => (guestOf(card) ? new Portrait(game) : new Demo(card, game.defs));

// The company from last time isn't demonstrated. It's just there, and it never stopped.
class Portrait {
  constructor({ defs, guest }) {
    this.alive = true;
    this.out = [];
    this.factory = revive(defs, guest, {});
    const out = (side, lane, product) => this.out.push({ side, lane, product, age: 0 }) > 0;
    this.env = { dock: out, mail: (side, product) => out(side || 2, 2 + (this.out.length % 3), product), sink: () => true, spill() {} };
  }

  pause() {}
  reset() {}

  tick() {
    feedSteadily(this.factory, this.env);
    this.factory.tick(this.env);
    for (const each of this.out) each.age++;
    while (this.out[0]?.age > 24) this.out.shift();
  }

  paint(canvas) {
    const { g, width, height, ratio } = fit(canvas);
    if (!width) return;
    g.clearRect(0, 0, width, height);
    const cell = Math.min(width, height - 8 * ratio) / (PLAN + 0.7);
    paintPlan(g, this, (width - cell * PLAN) / 2, 0.02 * height, cell, 0.55 * ratio);
  }
}

// Matches a canvas to its size on screen.
function fit(canvas) {
  const ratio = Math.min(devicePixelRatio, 2);
  const width = Math.round(canvas.clientWidth * ratio);
  const height = Math.round(canvas.clientHeight * ratio);
  if (width && (canvas.width !== width || canvas.height !== height)) Object.assign(canvas, { width, height });
  return { g: canvas.getContext("2d"), width, height, ratio };
}

export class Demo {
  constructor(hand, defs) {
    [this.part, this.sub] = hand.split(":");
    this.scene = SCENES[this.part] || SCENES.fry;
    this.script = this.write(defs);
    this.reset();
  }

  // What comes down the belt and when, and what leaves the machine.
  write(defs) {
    const { part, sub } = this;
    if (part === "shop") return { comes: [[crate([P, P, F, F]), 0]], fires: wrap("shop", crate([P, P, P, F])), at: 40 };
    if (part === "unbox") {
      const whole = wrap("brand", crate([P, F, wrap("fry", P), P]));
      return { comes: [[whole, 0]], unpacks: unpack(whole), at: 48 };
    }
    // Three floors down, and straight out of the side.
    if (part === "mail") return { comes: [[wrap("fry", P), 0], [wrap("fry", P), 22]], posts: wrap("fry", P), at: [28, 50] };
    // What's dragged in should have something to meet.
    if (part === "pull") return { comes: [[wrap("fizz", P), 0]], fires: wrap("pull", wrap("fizz", P)), at: 40 };
    if (part === "back") return { comes: [1, 2, 3, 4, 5, 6, 7].map((_, i) => [i === 6 ? wrap("fry", wrap("brand", P)) : P, i * 16]) };
    if (part === "winter") return { comes: [F, P, F, P].map((product, i) => [product, i * 20]), at: 68 };
    if (LAYERS[part]) return { comes: [[P, 0]], fires: wrap(part, P), at: 40 };
    if (part === "bundle") return { comes: [[P, 6], [F, 24]], fires: crate([P, F, P]), at: 64 };
    if (part === "sub") {
      const [best] = survey(defs, sub, 10).sides.flatMap((side) => side || []).sort((a, b) => b.rate - a.rate);
      return { comes: [[ration(["P", "P", "F", "S"], defs[sub].tier + 1), 0]], sends: best && crate(new Array(4).fill(best.product)), at: 56 };
    }
    const layered = [P, wrap("fry", P), wrap("fun", wrap("fry", P))];
    return part === "repair" ? { comes: layered.map((product, i) => [product, i * 46]), bar: "Hull" } : { comes: layered.map((product, i) => [product, i * 50]), bar: "Growth" };
  }

  reset() {
    Object.assign(this, { age: 0, tier: 1, level: 1, nextId: 1, creatures: [], bulk: [], shots: [], patches: [], shops: [], wells: [], rings: [], bits: [], trail: [], stamped: 0, full: 0.22 });
    if (this.scene.hull) Object.assign(this, { player: { x: MACHINE, y: 0 }, half: this.scene.hull });
    for (const [x, y, hp] of this.scene.foes || []) {
      const kind = { r: 0.62, hp, damage: 1, speed: 0, edible: [99, 1] };
      this.creatures.push({ id: this.nextId++, kind, x, y, r: kind.r, hp, kx: 0, ky: 0, lift: 0, slow: 0, flash: 0, frozen: 0, state: "walk" });
    }
    this.hash = hashCreatures(this.creatures);
  }

  // Runs on to the moment worth looking at.
  pause() {
    this.reset();
    while (this.age < this.scene.still) this.tick();
  }

  tick() {
    if (++this.age > this.scene.end) this.reset();
    const { age, script } = this;
    if (this.stamped) this.stamped--;
    for (const [i, [product, start]] of script.comes.entries()) {
      // One finds a gap on the line ahead of the chute. The next two have nowhere to go.
      const wait = this.part === "dividend" && i ? 20 : 0;
      if (age !== start + 26 + wait) continue;
      this.stamped = 10;
      if (script.bar && !(this.part === "dividend" && !i) && !(this.part === "repair" && i === 1)) this.full = Math.min(1, this.full + product.price * 0.075);
    }
    if (script.posts && script.at.includes(age)) shoot(this, script.posts, HULL_EDGE, -0.3 + script.at.indexOf(age) * 0.6, script.at.indexOf(age) ? 0.12 : -0.18);
    if (script.fires && age === script.at) shoot(this, script.fires, MUZZLE, 0, 0);
    if (this.part === "winter" && age === script.at) {
      this.rings.push({ x: MACHINE, y: 0, r: 11, t: 20, ink: LAYERS.ice.ink });
      for (const foe of this.creatures) foe.frozen = 1.7;
    }
    if (age % 2) for (const { x, y, product } of this.shots) this.trail.push({ x, y, t: 70, ink: product.type === "layer" ? LAYERS[product.op].ink : product.type === "crate" ? 0x6e4c28 : CORES[product.kind].ink });
    this.hash = hashCreatures(this.creatures);
    stepShots(this);
    stepShops(this);
    stepWells(this);
    stepPatches(this);
    for (const foe of this.creatures) {
      foe.x += foe.kx * TICK;
      foe.y += foe.ky * TICK;
      foe.kx *= 0.88;
      foe.ky *= 0.88;
      if (foe.flash) foe.flash--;
      if (foe.frozen > 0) foe.frozen -= TICK;
    }
    this.creatures = this.creatures.filter((foe) => !foe.gone);
    for (const list of ["rings", "bits", "trail"]) this[list] = this[list].filter((one) => --one.t > 0);
  }

  // The rules call these.

  emit(type, { x, y, op, mass }) {
    if (type === "open" && LAYERS[op]?.open.pull) return;
    if (type !== "open") return;
    const layer = LAYERS[op];
    const r = layer ? (layer.open.blast?.radius || layer.open.freeze?.radius || 0.9) * mass ** 0.3 : 0.7;
    this.rings.push({ x, y, r, t: 20, ink: layer ? layer.ink : op === "crate" ? 0xb8854f : 0xf4ecd9 });
  }

  damage(foe, amount, quiet) {
    if (foe.gone) return;
    foe.hp -= amount;
    if (!quiet) foe.flash = 5;
    if (foe.hp > 0) return;
    foe.gone = true;
    for (let i = 0; i < 7; i++) this.bits.push({ x: foe.x, y: foe.y, a: i * 0.9 + foe.x, t: 18, ink: [INK, RED, PAPER][i % 3] });
  }

  // Drawing

  paint(canvas) {
    const { g, width, height, ratio } = fit(canvas);
    if (!width) return;
    const unit = width / WIDE;
    const X = (x) => x * unit;
    const Y = (y) => height / 2 + y * unit;
    const line = 1.4 * ratio;
    const dot = (x, y, r, ink) => {
      g.fillStyle = ink;
      g.beginPath();
      g.arc(X(x), Y(y), r * unit, 0, 7);
      g.fill();
    };
    const goods = (product, x, y = 0, size = 1.05) => paintGoods(g, product, X(x), Y(y), size * unit, line);
    g.fillStyle = "#d9b988";
    g.fillRect(0, 0, width, height);

    if (this.part === "mail") this.paintFloors(g, X, Y, unit, line);
    this.paintBelt(g, X, Y, unit, this.part === "mail" ? 0.9 : -1, MACHINE);
    const ahead = { mail: 4, dividend: 7.4, repair: 7.4, winter: 6.3, back: WIDE + 1, sub: WIDE + 1, unbox: WIDE + 1 }[this.part];
    if (ahead) this.paintBelt(g, X, Y, unit, MACHINE, ahead, this.part === "dividend" && this.age > 45);

    for (const patch of this.patches) {
      const r = patch.r * Math.min(1, (patch.t / patch.whole) * 3);
      dot(patch.x, patch.y, r, css(LAYERS.fry.ink));
      for (let i = 0; i < 5; i++) dot(patch.x + Math.cos(i * 1.9) * r * 0.55, patch.y + Math.sin(i * 1.9) * r * 0.55, 0.14 + 0.1 * Math.sin(this.age * 0.3 + i * 2), "#ffd98a");
    }
    for (const { x, y, t, ink } of this.trail) dot(x, y, 0.1 * Math.min(1, t / 40), css(ink));
    for (const foe of this.creatures) this.paintFoe(g, X(foe.x), Y(foe.y), foe.r * unit, foe, line);
    for (const { x, y, a, t, ink } of this.bits) {
      const out = (18 - t) * 0.09;
      g.fillStyle = ink;
      g.fillRect(X(x + Math.cos(a) * out), Y(y + Math.sin(a) * out), 0.2 * unit, 0.2 * unit);
    }
    for (const well of this.wells) {
      const life = well.t / well.whole;
      g.strokeStyle = css(LAYERS.pull.ink);
      g.lineWidth = 0.16 * unit;
      for (const lag of [0, 0.33, 0.66]) {
        g.beginPath();
        g.arc(X(well.x), Y(well.y), well.r * ((life + lag) % 1) * unit, 0, 7);
        g.stroke();
      }
      goods(well.product, well.x, well.y);
    }
    for (const shop of this.shops) this.paintStall(g, shop, X, Y, unit, line, goods);
    for (const shot of this.shots) goods(shot.product, shot.x, shot.y, shot.power < 1 ? 0.75 : 1.05);
    for (const { x, y, r, t, ink } of this.rings) {
      const grown = 1 - (t / 20) ** 2;
      g.lineWidth = 0.34 * unit * (t / 20);
      g.strokeStyle = css(ink);
      g.beginPath();
      g.arc(X(x), Y(y), r * (0.35 + 0.65 * grown) * unit, 0, 7);
      g.stroke();
    }
    this.paintLine(goods);
    const squash = 1 - Math.sin((this.stamped / 10) * Math.PI) * 0.16;
    // A subsidiary takes its crates in at the white edge, so that side faces the belt.
    paintPart(g, this.part, X(MACHINE), Y(0), (this.part === "mail" ? 1.5 : 2.3) * unit * squash, this.part === "sub" ? -Math.PI / 2 : 0);
    if (this.script.bar) this.paintBar(g, X, Y, unit, line);
  }

  // Goods on their way in, waiting, or on their way out.
  paintLine(goods) {
    const { age, part, script } = this;
    for (const [i, [product, start]] of script.comes.entries()) {
      const t = (age - start) / 26;
      const from = part === "mail" ? 0.9 : -0.8;
      if (t > 0 && t < 1) goods(product, from + t * (MACHINE - from), 0, part === "mail" ? 0.7 : 1.05);
      if (part === "back" && t >= 1) goods(product, MACHINE + (t - 1) * (MACHINE - from), 0);
      if (part === "winter" && i % 2 && t >= 1 && t < 1.95) goods(product, MACHINE + (t - 1) * (MACHINE - from), 0);
      // The seventh is copied, and the copy goes over the top to where they all came from.
      if (part === "back" && i === 6 && t >= 1) {
        const back = (age - start - 26) / 44;
        const again = (back - 1) * (44 / 26);
        if (back < 1) goods(product, (MACHINE + from) / 2 + (Math.cos(back * Math.PI) * (MACHINE - from)) / 2, -Math.sin(back * Math.PI) * 2.3);
        else if (again < 1) goods(product, from + again * (MACHINE - from), 0);
      }
      if (part === "mail" && t >= 1 && t < 1.55) goods(product, MACHINE + (t - 1) * 2, 0, 0.7); // the original goes on its way
      if (part === "dividend" && !i && t >= 1) goods(product, Math.min(5.3, MACHINE + (t - 1) * 2.4));
      // The desk takes one and lets the next one by.
      if (part === "repair" && i === 1 && t >= 1 && t < 2.8) goods(product, MACHINE + (t - 1) * 2.4);
    }
    if (part === "dividend") goods(F, 6.6);
    // One in, four out, each in the wrapping the crate came in.
    if (script.unpacks) script.unpacks.forEach((product, i) => age > script.at + i * 18 && goods(product, MACHINE + (age - script.at - i * 18) * 0.085));
    if (script.sends && age > script.at) goods(script.sends, MACHINE + (age - script.at) * 0.085, 0, 1.5);
  }

  // A factory in a factory in a hull, cut open.
  paintFloors(g, X, Y, unit, line) {
    for (const [from, half, ink] of [[-1, 2.6, "#2b49d6"], [-0.4, 1.95, "#c9cdd6"], [0.25, 1.35, "#2b49d6"], [0.55, 1.05, "#c9cdd6"]]) {
      const to = { 2.6: HULL_EDGE, 1.95: 5, 1.35: 4.3, 1.05: 4 }[half];
      g.fillStyle = ink;
      g.fillRect(X(from), Y(-half), X(to) - X(from), half * 2 * unit);
      g.lineWidth = line;
      g.strokeStyle = INK;
      g.strokeRect(X(from), Y(-half), X(to) - X(from), half * 2 * unit);
    }
  }

  paintStall(g, shop, X, Y, unit, line, goods) {
    const wide = 1.7;
    g.lineWidth = line;
    g.strokeStyle = INK;
    for (let i = 0; i < 5; i++) {
      g.fillStyle = i % 2 ? PAPER : css(LAYERS.shop.ink);
      g.fillRect(X(shop.x - wide / 2 + (i * wide) / 5), Y(shop.y - 0.85), (wide / 5) * unit, 0.85 * unit);
    }
    g.strokeRect(X(shop.x - wide / 2), Y(shop.y - 0.85), wide * unit, 0.85 * unit);
    g.fillStyle = "#b8854f";
    g.fillRect(X(shop.x - wide / 2), Y(shop.y), wide * unit, 0.7 * unit);
    g.strokeRect(X(shop.x - wide / 2), Y(shop.y), wide * unit, 0.7 * unit);
    shop.stock.forEach((product, i) => goods(product, shop.x - 0.6 + i * 0.4, shop.y + 0.35, 0.42));
  }

  paintBelt(g, X, Y, unit, from, to, stuck = false) {
    g.fillStyle = STEEL;
    g.fillRect(X(from), Y(-0.75), X(to) - X(from), 1.5 * unit);
    g.strokeStyle = "#9aa3b5";
    g.lineWidth = 0.13 * unit;
    for (let x = from + (stuck ? 0.5 : (this.age / 24) % 1); x < to - 0.2; x++) {
      g.beginPath();
      g.moveTo(X(x - 0.12), Y(-0.24));
      g.lineTo(X(x + 0.12), Y(0));
      g.lineTo(X(x - 0.12), Y(0.24));
      g.stroke();
    }
  }

  // A beetle, more or less.
  paintFoe(g, x, y, r, foe, line) {
    const disc = (dx, dy, size, ink) => {
      g.fillStyle = ink;
      g.beginPath();
      g.arc(x + dx * r, y + dy * r, size * r, 0, 7);
      g.fill();
    };
    const cold = foe.frozen > 0;
    if (cold) {
      g.fillStyle = css(LAYERS.ice.ink);
      g.fillRect(x - r * 1.35, y - r * 1.35, r * 2.7, r * 2.7);
      g.lineWidth = line;
      g.strokeStyle = INK;
      g.strokeRect(x - r * 1.35, y - r * 1.35, r * 2.7, r * 2.7);
    }
    if (cold) this.paintTag(g, x + r * 2.3, y, r * 1.3, line);
    disc(-0.78, 0, 0.48, foe.flash ? "#ffffff" : INK);
    disc(0.1, 0, 1, INK);
    disc(0.1, 0, 0.82, foe.flash ? "#ffffff" : cold ? "#8fb9cc" : RED);
    g.fillStyle = INK;
    g.fillRect(x - r * 0.75, y - r * 0.08, r * 1.75, r * 0.16);
  }

  // The price tag on anything you can swallow.
  paintTag(g, x, y, size, line) {
    g.beginPath();
    for (const [dx, dy] of [[-0.5, 0.6], [-0.5, -0.35], [-0.2, -0.75], [0.2, -0.75], [0.5, -0.35], [0.5, 0.6]]) g.lineTo(x + dx * size, y + dy * size);
    g.closePath();
    g.fillStyle = "#ffffff";
    g.fill();
    g.lineWidth = line;
    g.strokeStyle = INK;
    g.stroke();
    g.fillStyle = INK;
    for (const [dx, wide] of [[-0.3, 0.14], [-0.08, 0.08], [0.1, 0.16]]) g.fillRect(x + dx * size, y - 0.2 * size, wide * size, 0.6 * size);
  }

  paintBar(g, X, Y, unit, line) {
    const from = 8.1;
    const wide = WIDE - 0.9 - from;
    g.fillStyle = INK;
    g.font = `800 ${1.05 * unit}px "Helvetica Neue", Helvetica, Arial, sans-serif`;
    g.fillText(this.script.bar, X(from), Y(-0.62));
    g.fillStyle = PAPER;
    g.fillRect(X(from), Y(-0.2), wide * unit, 1.05 * unit);
    g.fillStyle = this.part === "repair" ? "#2b49d6" : INK;
    g.fillRect(X(from), Y(-0.2), wide * this.full * unit, 1.05 * unit);
    g.lineWidth = line;
    g.strokeStyle = INK;
    g.strokeRect(X(from), Y(-0.2), wide * unit, 1.05 * unit);
  }
}
