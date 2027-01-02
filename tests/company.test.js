// What carries over from one run to the next.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { Game } from "../src/sim/game.js";
import { Factory, at, createDef, feedSteadily, survey } from "../src/sim/factory.js";
import { admit, isGuest, pack, revive } from "../src/sim/company.js";
import { VERSION, blankProgress, keep, open } from "../src/sim/progress.js";
import { createRng } from "../src/sim/rng.js";
import { build } from "../src/sim/bots.js";
import { CARD_PARTS, LAYERS } from "../src/data/parts.js";

const line = (def, ...cells) => cells.forEach(([x, y, d, part = "belt", sub]) => (def.cells[at(x, y)] = { part, d, ...(sub && { sub }) }));
// What everything in a factory is doing, all the way down.
const state = (factory) => JSON.parse(JSON.stringify(pack(factory)));
const same = ({ layouts, ...rest }) => ({ ...rest, layouts: layouts.map(({ gen, top, ...layout }) => layout) });
// A run that has just been picked, and what was picked before it did anything else.
const picked = (seed, progress) => {
  const game = new Game(seed, progress);
  game.checkpoint("review");
  for (let i = 0; i < 300; i++) game.step();
  game.review.taken = game.review.you;
  game.conclude();
  return { progress: open(JSON.stringify(game.progress)), company: game.seat.nested };
};
const offered = (seed, progress) => {
  const game = new Game(seed, progress);
  game.checkpoint("pick");
  return game;
};
const sold = (factory, ticks) => {
  const out = [];
  const env = { dock: (side, lane, product) => out.push(`${side}.${lane} ${product.id}`) > 0, mail: (side, product) => out.push(`mail ${side} ${product.id}`) > 0, sink: (kind, product) => out.push(`${kind} ${product.id}`) > 0, spill: (product) => out.push(`spill ${product.id}`) };
  for (let i = 0; i < ticks; i++) {
    feedSteadily(factory, env);
    factory.tick(env);
  }
  return out;
};

test("a company that was picked is offered in the next run, by name, and does what it did when it left", () => {
  for (const seed of [4, 9, 21]) {
    const { progress, company } = picked(seed);
    const before = state(company);
    assert.ok(before.state.ticks > 0 && before.goods.length > 2, "it left with goods on its belts");
    const game = offered(seed + 500, progress);
    const card = game.cards.findIndex((each) => each === "sub:g0");
    assert.ok(card >= 0, "it's one of the offers");
    assert.equal(game.defs.g0.name, company.def.name);
    assert.ok(game.cards.some((each) => LAYERS[each]), "and there's still something you'll see in the air");
    game.choose(card);
    const again = game.factory.guests.g0;
    assert.deepEqual(same(state(again)), same(before), "every belt, box and crate where it was");
    const [was, is] = [sold(company, 3600), sold(again, 3600)];
    assert.ok(was.length > 20);
    assert.deepEqual(is, was, "and for a minute, the same things leave by the same doors");
  }
});

test("it's offered at level 2 of every size class until it's taken, and never after", () => {
  const { progress } = picked(4);
  const game = new Game(77, progress);
  const rng = createRng(1);
  const seen = [];
  const play = (take) => {
    game.setMode("drive");
    game.levelUp();
    if (game.mode === "folding") return game.openFactory(), game.resume();
    const card = game.cards.indexOf("sub:g0");
    if (card >= 0) seen.push(`${game.tier}.${game.level}`);
    game.choose(card >= 0 && take ? card : game.cards.findIndex((each) => each !== "sub:g0"));
    build(game, rng);
    game.resume();
  };
  while (game.tier < 2) play(false);
  while (game.tier < 3) play(true);
  while (game.level < 7) play(true);
  assert.deepEqual(seen, ["1.2", "2.2"]);
});

test("taking it on can be thought better of, and it's as it was the next time", () => {
  const { progress, company } = picked(4);
  const game = offered(78, progress);
  game.choose(game.cards.indexOf("sub:g0"));
  for (let i = 0; i < 200; i++) game.step();
  game.press("back");
  assert.equal(game.mode, "pick");
  assert.equal(game.seated, false);
  game.choose(game.cards.indexOf("sub:g0"));
  assert.deepEqual(same(state(game.factory.guests.g0)), same(state(company)));
});

test("there's only one of it: franchises of the floor it's on get a cut-out that lets goods by", () => {
  const { progress } = picked(4);
  const game = offered(79, progress);
  game.choose(game.cards.indexOf("sub:g0"));
  const { builder } = game;
  builder.setCursor(0, 1);
  builder.press();
  builder.release();
  assert.equal(game.defs[1].cells[at(0, 1)].sub, "g0");
  game.resume();
  game.checkpoint("county");
  if (game.mode === "folding") game.openFactory();
  game.pool["sub:1"] = 1;
  game.openFactory("sub:1");
  const home = game.defs[2].cells.findIndex((cell) => cell?.sub === "1");
  game.builder.setCursor(0, 0); // earlier on the grid than the first one
  game.builder.press();
  game.builder.release();
  game.resume();
  const live = game.factory.guests.g0;
  // Floors with nothing to do catch up when asked, from the top down.
  const clock = () => (game.generations(), live.ticks);
  const ticks = clock();
  game.factory.tick(game.env);
  const tile = (index) => game.factory.cells[index].nested.cells[at(0, 1)];
  assert.equal(tile(home).nested, live, "the first one still has the real thing");
  assert.equal(tile(at(0, 0)).nested, null);
  assert.equal(tile(at(0, 0)).cutout, true);
  assert.equal(clock(), ticks + 16, "and it runs once");
  // Nothing stops at the cardboard.
  const out = sold(game.factory.cells[at(0, 0)].nested, 1800);
  assert.ok(out.some((each) => each.startsWith("3.")), "fibre still gets through");
});

test("it can be moved without losing anything", () => {
  const { progress } = picked(9);
  const game = offered(80, progress);
  game.choose(game.cards.indexOf("sub:g0"));
  const put = (x, y) => (game.builder.setCursor(x, y), game.builder.press(), game.builder.release());
  put(0, 1);
  game.resume();
  game.factory.tick(game.env);
  const live = game.factory.cells[at(0, 1)].nested;
  game.openFactory();
  game.builder.setCursor(0, 1);
  game.builder.remove();
  put(2, 1);
  game.resume();
  const before = state(live);
  game.factory.build();
  assert.equal(game.factory.cells[at(2, 1)].nested, live);
  assert.deepEqual(state(live), before);
});

test("loose things come out of it loose, and crates come out as crates", () => {
  const own = { 0: createDef("0", "Own", 2), 1: createDef("1", "Inner", 1) };
  line(own[0], [0, 0, 2], [0, 1, 2, "sub", "1"], [0, 2, 2], [0, 3, 2], [0, 4, 2]);
  own[0].cells[at(0, 1)].d = 0;
  line(own[1], [0, 0, 2], [0, 1, 2, "fry"], [0, 2, 2], [0, 3, 2], [0, 4, 2]);
  const defs = { lawn: createDef("lawn", "Lawn", 1) };
  admit(defs, pack(new Factory(own, "0")));
  line(defs.lawn, [0, 0, 2], [0, 1, 0, "sub", "g0"], [0, 2, 2], [0, 3, 2], [0, 4, 2]);
  const ids = (tier) => survey(defs, "lawn", 24, { tier }).sides[2].map(({ product }) => product.id);
  assert.deepEqual(ids(1), ["fry(F)"]);
  assert.deepEqual(ids(2), ["[fry(F),fry(F),fry(F),fry(F)]"]);
});

test("ticks that only count can be skipped without changing anything", () => {
  const { progress } = picked(21);
  const { run } = Factory.prototype;
  const every = function (nested, env) {
    for (let i = 0; i < 4; i++) nested.tick(env);
    this.spare = 0;
  };
  // With things stuck, things waiting and a hull that only sometimes needs mending.
  const trace = (how) => {
    Factory.prototype.run = how;
    try {
      const defs = {};
      admit(defs, progress.companies[0]);
      const factory = revive(defs, progress.companies[0], {});
      const marks = [];
      let now = 0;
      const env = { dock: () => now % 400 < 180, mail: () => now % 5 === 0, sink: (kind) => kind === "dividend" || now % 700 < 300, spill() {} };
      for (; now < 2400; now++) {
        feedSteadily(factory, env);
        factory.tick(env);
        if (now % 97 === 0) marks.push(JSON.stringify(pack(factory)));
      }
      return marks;
    } finally {
      Factory.prototype.run = run;
    }
  };
  assert.deepEqual(trace(run), trace(every));
});

test("a company can hold the one before it, and the one before that, and the oldest retires in the end", () => {
  let progress = blankProgress();
  const deep = (factory) => 1 + Math.max(0, ...factory.cells.map((cell) => (cell?.nested ? deep(cell.nested) : 0)));
  const names = [];
  for (let n = 1; n <= 10; n++) {
    const own = { 0: createDef("0", `Company ${n}`, 1) };
    line(own[0], [0, 0, 2], [0, 1, 2], [0, 2, 2], [0, 3, 2], [0, 4, 2]);
    if (progress.companies.length) line(own[0], [0, 1, 0, "sub", admit(own, progress.companies[0])]);
    progress = open(JSON.stringify(keep(progress, pack(new Factory(own, "0")))));
    const defs = {};
    admit(defs, progress.companies[0]);
    names.push(Object.values(defs).map(({ name }) => name).at(-1));
    assert.equal(deep(revive(defs, progress.companies[0], {})), Math.min(n, 8));
    assert.deepEqual(survey(defs, "g0", 10, { tier: 1 }).sides[2].map(({ product }) => product.id), ["F"], "and goods get all the way through");
  }
  assert.equal(names.at(-1), "Company 3");
  assert.equal(progress.companies.length, 3);
});

test("what the browser kept comes back, and what can't be read is put aside", async () => {
  const shelf = new Map();
  globalThis.localStorage = { getItem: (name) => shelf.get(name) ?? null, setItem: (name, text) => shelf.set(name, String(text)) };
  const { load, save } = await import("../src/save.js");
  const { warn } = console;
  console.warn = () => {};
  try {
    assert.deepEqual(load(), blankProgress());
    const { progress } = picked(4);
    save(progress);
    assert.deepEqual(load(), progress);
    for (const text of ["{", JSON.stringify({ version: 999 }), "null"]) {
      shelf.set("wholly-owned-subsidiary/progress", text);
      assert.deepEqual(load(), blankProgress());
      assert.equal(shelf.get("wholly-owned-subsidiary/progress/unread"), text);
    }
  } finally {
    console.warn = warn;
    delete globalThis.localStorage;
  }
});

test("a save from every version so far still loads, and its company still runs", () => {
  for (const file of readdirSync(new URL("./saves/", import.meta.url))) {
    const progress = open(readFileSync(new URL(`./saves/${file}`, import.meta.url), "utf8"));
    assert.equal(progress.version, VERSION, file);
    assert.ok(progress.companies.length > 0, file);
    const game = offered(90, progress);
    game.choose(game.cards.indexOf("sub:g0"));
    assert.ok(sold(game.factory.guests.g0, 1800).length > 5, file);
  }
});
