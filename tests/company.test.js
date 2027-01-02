// What carries over from one run to the next.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { Game } from "../src/sim/game.js";
import { Factory, at, createDef, feedSteadily, survey } from "../src/sim/factory.js";
import { admit, isGuest, pack, revive } from "../src/sim/company.js";
import { VERSION, allowance, blankProgress, choices, keep, open } from "../src/sim/progress.js";
import { hashCreatures, runSpawns, spawn } from "../src/sim/creatures.js";
import { raw, wrap } from "../src/sim/product.js";
import { shoot, stepShots, stepWells } from "../src/sim/shots.js";
import { createRng } from "../src/sim/rng.js";
import { build } from "../src/sim/bots.js";
import { CARD_PARTS, LAYERS, PARTS } from "../src/data/parts.js";
import { RIVALS } from "../src/data/rivals.js";
import { STARTS } from "../src/data/starts.js";
import * as tuning from "../src/data/tuning.js";

const { BANS, LEVELS } = tuning;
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
    // Whoever got picked had been through both folds and to the last screen, whatever their save had to say about it.
    for (const start of ["mower", "edger", "blower"]) assert.ok(choices(progress).includes(start), `${file}: ${start}`);
    assert.ok(progress.parts.includes("sort"), file);
    const game = offered(90, progress);
    game.choose(game.cards.indexOf("sub:g0"));
    assert.ok(sold(game.factory.guests.g0, 1800).length > 5, file);
  }
});

// A run that went nowhere, after moving a belt.
function relaid(seed) {
  const game = new Game(seed);
  game.checkpoint("drive");
  line(game.defs[1], [0, 2, 2], [0, 3, 3]);
  game.checkpoint("dead");
  return game;
}

// Somebody who has won everything there is to win.
const veteran = () => ({ ...blankProgress(), parts: Object.keys(PARTS).filter((part) => PARTS[part].rival || PARTS[part].earned), starts: Object.keys(STARTS).filter((start) => start !== "mower" && start !== "used") });

test("any offer can be turned down for the rest of the run, and something else takes its place", () => {
  for (const progress of [blankProgress(), { ...veteran(), companies: picked(4).progress.companies }]) {
    const whole = allowance(progress);
    assert.equal(whole, progress.parts.length ? 3 : 1);
    const game = new Game(31, progress);
    const rng = createRng(7);
    const gone = [];
    while (game.tier < 3) {
      game.setMode("drive");
      game.levelUp();
      if (game.mode === "folding") {
        game.openFactory();
        game.resume();
        continue;
      }
      for (const card of gone) assert.ok(!game.cards.includes(card), `${card} doesn't come back`);
      // The old company and a franchise are offers like any other.
      const index = Math.max(0, game.cards.findIndex((card) => card.startsWith("sub")));
      if (game.bans && (gone.length || game.cards[index].startsWith("sub") || !progress.companies.length)) {
        const [card, others, left] = [game.cards[index], game.cards.filter((_, i) => i !== index), game.bans];
        for (let i = 0; i < index; i++) game.press("right");
        game.press("remove");
        assert.equal(game.bans, left - 1);
        game.press("place"); // not while the stamp is drying
        assert.equal(game.mode, "pick");
        for (let i = 0; i < BANS.stamp + 1; i++) game.step();
        gone.push(card);
        assert.equal(game.cards.length, 3);
        assert.ok(!game.cards.includes(card));
        assert.deepEqual(game.cards.filter((_, i) => i !== index), others, "the other two stay");
        assert.equal(new Set(game.cards).size, 3);
        assert.ok(game.cards.some((each) => LAYERS[each]), "and there's still something you'll see in the air");
      }
      game.choose(rng.int(3));
      build(game, rng);
      game.resume();
    }
    assert.equal(gone.length, whole);
    game.setMode("drive"), game.levelUp();
    const { cards } = game;
    game.press("remove");
    assert.equal(game.cards, cards, "with none left, nothing happens");
    assert.ok(game.events.some(({ type }) => type === "unable"), "and it says so");
  }
});

test("whoever loses to you on the last screen becomes a machine, and turns up early in the next run", () => {
  let progress = blankProgress();
  const rivals = Object.values(RIVALS).map(({ part }) => part);
  for (let wins = 1; wins <= 3; wins++) {
    const game = new Game(60 + wins, progress);
    game.checkpoint("picked");
    progress = open(JSON.stringify(game.progress));
    const won = rivals.filter((part) => progress.parts.includes(part));
    assert.equal(won.length, [2, 4, 5][wins - 1], "two at a time, until there are none left");
    for (const part of won) assert.ok(PARTS[part].weight);
  }
  // Passed over: one of them was picked, and the other one wasn't either.
  const passed = new Game(64);
  passed.checkpoint("passed");
  const { cards, taken } = passed.review;
  assert.deepEqual(passed.progress.parts.filter((part) => rivals.includes(part)), cards.filter((card, i) => card !== "you" && i !== taken).map((card) => RIVALS[card].part));
  // One new machine each level, from the third on, until all have been seen.
  const game = new Game(71, { ...veteran(), shown: [] });
  const seen = new Set();
  for (let level = 2; level <= LEVELS; level++) {
    game.setMode("drive"), game.levelUp();
    const fresh = game.cards.filter((card) => PARTS[card]?.rival && !seen.has(card));
    assert.deepEqual(game.fresh, fresh);
    if (level > 2 && seen.size < rivals.length) assert.ok(fresh.length, `something new at level ${level}`);
    assert.ok(game.cards.some((each) => LAYERS[each]));
    fresh.forEach((card) => seen.add(card));
    game.choose(0), game.resume();
  }
  assert.equal(seen.size, rivals.length);
  assert.deepEqual([...game.progress.shown].sort(), [...rivals].sort());
});

test("nothing that's been won is offered to someone who hasn't won it, and winning it changes no number", () => {
  const before = JSON.stringify([PARTS, LAYERS, tuning]);
  const offers = (progress) => {
    const seen = new Set();
    for (let seed = 1; seed < 40; seed++) {
      const game = new Game(seed, progress);
      for (const tier of [1, 2, 3]) for (let i = 0; i < 8; i++) (game.tier = tier), (game.level = 4), game.deal(), game.cards.forEach((card) => seen.add(card));
    }
    return seen;
  };
  const [early, late] = [offers(blankProgress()), offers(veteran())];
  for (const part of CARD_PARTS) {
    assert.equal(early.has(part), !PARTS[part].rival, part);
    assert.ok(late.has(part), part);
  }
  // The same factory, hull and animals do the same in both.
  const report = (progress) => {
    const game = new Game(5, progress);
    const { factory, ...rest } = survey(game.defs, "1", 20);
    return JSON.stringify([rest, game.half, game.mouth, game.need, game.hp, game.worth("repair", 10), game.worth("dividend", 10)]);
  };
  assert.equal(report(veteran()), report(blankProgress()));
  assert.equal(JSON.stringify([PARTS, LAYERS, tuning]), before);
});

test("the sorter comes with the first fold, and other machines to set out with after that", () => {
  const game = new Game(12);
  game.checkpoint("county");
  assert.deepEqual(game.gained, ["sort"]);
  game.openFactory();
  assert.ok(game.builder.tray.includes("sort"));
  const first = new Game(12);
  first.openFactory();
  assert.ok(!first.builder.tray.includes("sort"));
  const far = new Game(12);
  far.checkpoint("dead");
  assert.deepEqual(far.gained, [], "the belts everyone starts with are nothing new");
  assert.deepEqual(relaid(12).gained, ["used"], "but any run at all leaves the belts you laid in it");
  const all = new Game(13);
  all.checkpoint("picked");
  assert.deepEqual(choices(open(JSON.stringify(all.progress))).sort(), ["blower", "edger", "mower"]);
});

test("every machine to set out with works, and the choice is kept", () => {
  const used = relaid(41);
  const progress = { ...used.progress, starts: ["edger", "blower", "used"] };
  const game = new Game(3, progress);
  const names = new Set();
  for (let i = 0; i < 4; i++) {
    names.add(game.start);
    const { fired, spilled, repair } = survey(game.defs, "1", 20);
    assert.ok(repair > 0, `${game.start} mends`);
    assert.ok(fired.some((goods) => goods?.length), `${game.start} fires something`);
    assert.ok(spilled < 0.6, `${game.start} wastes ${spilled} a second with its mouth full`);
    game.press("right");
  }
  assert.equal(names.size, 4);
  assert.equal(game.start, "mower");
  game.press("left");
  assert.equal(new Game(9, open(JSON.stringify(game.progress))).start, game.start);
  // With only one, there's nothing to choose.
  const first = new Game(3);
  const { defs } = first;
  first.press("right");
  assert.equal(first.defs, defs);
});

test("the second-hand floor is the last first floor without its machines", () => {
  const game = new Game(41);
  const rng = createRng(4);
  for (let i = 0; i < 6; i++) game.setMode("drive"), game.levelUp(), game.choose(rng.int(3)), build(game, rng), game.resume();
  line(game.defs[1], [0, 2, 2], [0, 3, 3]);
  game.checkpoint("dead");
  const { floor } = game.progress;
  game.defs[1].cells.forEach((cell, i) => {
    assert.equal(Boolean(cell), Boolean(floor[i]));
    if (cell && PARTS[cell.part].free) assert.deepEqual({ part: floor[i].part, d: floor[i].d }, { part: floor[i].part === "repair" ? "repair" : cell.part, d: cell.d });
  });
  assert.equal(floor.filter((cell) => cell && !PARTS[cell.part].free).length, 1);
});

test("an old company brings its enemies, and nobody else does", () => {
  const turnout = (seated) => {
    const game = new Game(15, blankProgress());
    game.checkpoint("drive");
    game.seated = seated;
    let count = 0;
    for (let i = 0; i < 3600; i++) {
      game.creatures = [];
      runSpawns(game);
      count += game.creatures.length;
    }
    return count;
  };
  const ratio = turnout(true) / turnout(false);
  assert.ok(Math.abs(ratio - tuning.GRUDGE[1]) < 0.25, String(ratio));
});

test("a sorter sends each kind its own way, and what has nowhere to go goes on with the rest", () => {
  const defs = { all: createDef("all", "All", 1), two: createDef("two", "Two", 1) };
  for (const def of [defs.all, defs.two]) line(def, [0, 0, 1], [1, 0, 1], [4, 0, 3], [3, 0, 3], [2, 0, 2], [2, 1, 2], [2, 2, 2, "sort"], [2, 3, 2], [2, 4, 2], [3, 2, 1], [4, 2, 1]);
  line(defs.all, [1, 2, 3], [0, 2, 3]);
  const ids = (def) => survey(defs, def, 24).sides.map((goods) => goods && goods.map(({ product }) => product.id).sort());
  // Facing the back, its left is the hull's right.
  assert.deepEqual(ids("all"), [null, ["F"], ["P"], ["S"]]);
  assert.deepEqual(ids("two"), [null, ["F"], ["P", "S"], []]);
});

test("the returns desk sends a copy of every fifth thing round again", () => {
  const defs = { 1: createDef("1", "Desk", 1), 2: createDef("2", "Around it", 2) };
  line(defs[1], [0, 0, 1], [1, 0, 1], [4, 0, 3], [3, 0, 3], [2, 0, 2], [2, 1, 2], [2, 2, 2, "back"], [2, 3, 2], [2, 4, 2]);
  const { fired, returned, spilled } = survey(defs, "1", 120);
  const rate = fired[2].reduce((sum, { rate }) => sum + rate, 0);
  assert.ok(Math.abs(returned - rate / PARTS.back.back) < 0.02, `${returned} of ${rate}`);
  assert.equal(spilled, 0);
  line(defs[1], [2, 1, 2, "fry"]);
  const twice = new Set();
  const busy = new Factory(defs, "1");
  for (let i = 0; i < 4000; i++) {
    if (i % 40 === 0) busy.feed(raw("P"), { spill() {} });
    busy.tick({ dock: (side, lane, product) => twice.add(product.id), mail: () => true, sink: () => true, spill() {}, back: (product) => busy.takesBack(product) });
  }
  assert.ok(twice.has("fry(fry(P))"), "it gets another layer the second time");
  // However deep it is, it's the front of the hull that gets them.
  line(defs[2], [0, 0, 1], [1, 0, 1], [4, 0, 3], [3, 0, 3], [2, 0, 2], [2, 1, 0, "sub", "1"], [2, 2, 2], [2, 3, 2], [2, 4, 2]);
  assert.ok(survey(defs, "2", 60).returned > 0);
  const places = new Set();
  const outer = new Factory(defs, "2");
  for (let i = 0; i < 4000; i++) {
    if (i % 30 === 0) outer.feed(raw("P"), { spill() {} });
    outer.tick({ dock: () => true, mail: () => true, sink: () => true, spill() {}, back: (item, { x, y }) => places.add(`${x},${y}`) });
  }
  assert.deepEqual([...places], ["2,1"], "and it's seen to come out of the tile it's in");
  // A front that's full is left alone, and nothing stops for it.
  const factory = new Factory(defs, "1");
  const out = [];
  for (let i = 0; i < 3000; i++) {
    if (i % 30 === 0) factory.feed(raw("P"), { spill() {} });
    factory.tick({ dock: (side, lane, product) => out.push(product) > 0, mail: () => true, sink: () => true, spill() {}, back: () => false });
  }
  assert.ok(out.length > 90);
});

test("the winter sale freezes everything outside, but never for more than a quarter of the time", () => {
  const game = new Game(8, veteran());
  game.checkpoint("drive");
  line(game.defs[1], [2, 1, 2, "winter"]);
  game.defs[1].version++;
  let cold = 0;
  const ticks = 60 * 60;
  for (let i = 0; i < ticks; i++) {
    game.hp = 100, game.growth = 0;
    if (i % 20 === 0) for (const kind of ["P", "S"]) game.stomach(wrap("fry", wrap("fry", raw(kind))), 0);
    if (i % 300 === 0) spawn(game, "toad", game.player.x + 12, game.player.y);
    game.step();
    if (game.creatures.some((creature) => creature.frozen > 0)) cold++;
  }
  assert.ok(cold > ticks * 0.1 && cold <= ticks * 0.25, `${cold / ticks}`);
});

test("what's won behaves in the air the way its card says", () => {
  const range = () => {
    const game = new Game(8);
    game.checkpoint("drive");
    Object.assign(game, { creatures: [], spawnClock: new Proxy({}, { get: () => 1e9, set: () => true }) });
    return game;
  };
  const stand = (game, far, angle, hp = 500) => {
    spawn(game, "hedgehog", game.player.x + Math.cos(angle) * far, game.player.y + Math.sin(angle) * far);
    const foe = game.creatures.at(-1);
    foe.kind = { ...foe.kind, speed: 0, damage: 0 };
    return Object.assign(foe, { hp, full: hp });
  };
  const fly = (game, product, x, y, angle, ticks, look = () => {}) => {
    shoot(game, product, x, y, angle);
    for (let i = 0; i < ticks; i++) {
      game.hash = hashCreatures(game.creatures);
      stepShots(game), stepWells(game);
      look(i);
    }
  };
  // Round the hull, all the way, and then out.
  let game = range();
  let { x, y } = game.player;
  const angles = new Set();
  fly(game, wrap("spin", raw("P")), x + 2, y, 0, 100, () => game.shots.forEach((shot) => angles.add(Math.round(((Math.atan2(shot.y - game.player.y, shot.x - game.player.x) + Math.PI) / Math.PI) * 4) % 8)));
  assert.equal(angles.size, 8, "it goes all the way round");
  // Three in reach end up in one place.
  game = range();
  ({ x, y } = game.player);
  const crowd = [stand(game, 8, 0), stand(game, 9.5, 0.28), stand(game, 9.5, -0.28)];
  const spread = () => Math.max(...crowd.map((a) => Math.max(...crowd.map((b) => Math.hypot(a.x - b.x, a.y - b.y)))));
  const wide = spread();
  const { creatures } = game;
  fly(game, wrap("pull", raw("P")), x, y, 0, 70, () => creatures.forEach((c) => ((c.x += c.kx / 60), (c.y += c.ky / 60), (c.kx *= 0.88), (c.ky *= 0.88))));
  assert.ok(spread() < wide * 0.6, `${spread()} of ${wide}`);
  assert.equal(game.wells.length, 0);
  const hurt = crowd.map((foe) => foe.full - foe.hp);
  assert.ok(Math.min(...hurt) > 0, "and run into each other");
  game = range();
  ({ x, y } = game.player);
  const alone = stand(game, 8, 0);
  fly(game, wrap("pull", raw("P")), x, y, 0, 70);
  assert.ok(alone.full - alone.hp < Math.max(...hurt), "which hurts less with fewer of them");
  // One becomes eight, and no more.
  game = range();
  ({ x, y } = game.player);
  let most = 0;
  fly(game, wrap("twin", raw("P")), x, y, 0, 47, () => (most = Math.max(most, game.shots.length)));
  assert.equal(most, 8);
});
