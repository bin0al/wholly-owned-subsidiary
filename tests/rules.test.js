// The promises the rules make. Each one would break the game quietly.
import { test } from "node:test";
import assert from "node:assert/strict";
import { Game } from "../src/sim/game.js";
import { Factory, createDef, survey, at } from "../src/sim/factory.js";
import { Builder } from "../src/sim/builder.js";
import { raw, wrap, crate, unpack, describe, hitDamage } from "../src/sim/product.js";
import { spawn, isEdible, isTarget, canSwallow, isHidden, hashCreatures } from "../src/sim/creatures.js";
import { BARE, ROOT, WATER } from "../src/sim/ground.js";
import { shoot, stepPatches, stepShots } from "../src/sim/shots.js";
import { CREATURES, WAVES } from "../src/data/creatures.js";
import { CARD_PARTS, LAYERS, PARTS } from "../src/data/parts.js";
import { FOLD_SCALE, HULL, LOAD, MEND, MOLE, PAYOUT, SURGE, TICK } from "../src/data/tuning.js";
import { Demo } from "../src/view/demo.js";

const line = (def, ...cells) => cells.forEach(([x, y, d, part = "belt", sub]) => (def.cells[at(x, y)] = { part, d, sub }));
const driving = (seed = 1) => {
  const game = new Game(seed);
  game.press("place");
  return game;
};
const run = (game, ticks) => {
  for (let i = 0; i < ticks; i++) {
    game.step();
    game.events.length = 0;
  }
};
const reach = (game, name) => {
  game.checkpoint(name);
  if (game.mode === "folding") run(game, 400);
  if (game.mode === "build") game.resume();
};

test("machines wrap in the order the line passes them", () => {
  const defs = { a: createDef("a", "A", 1), b: createDef("b", "B", 1) };
  line(defs.a, [0, 0, 2], [0, 1, 2, "fry"], [0, 2, 2, "fizz"], [0, 3, 3]);
  line(defs.b, [0, 0, 2], [0, 1, 2, "fizz"], [0, 2, 2, "fry"], [0, 3, 3]);
  assert.equal(survey(defs, "a").sides[3][0].product.id, "fizz(fry(F))");
  assert.equal(survey(defs, "b").sides[3][0].product.id, "fry(fizz(F))");
});

test("the outermost layer opens first, and the rest flies on", () => {
  const first = (product) => {
    const game = driving();
    game.creatures = [spawn(game, "goose", game.player.x + 8, game.player.y)];
    game.creatures[0].hp = 1e6;
    game.hash = hashCreatures(game.creatures);
    game.events.length = 0;
    shoot(game, product, game.player.x + 4, game.player.y, 0);
    const opened = [];
    for (let i = 0; i < 90; i++) {
      game.creatures.length = 1;
      game.step();
      opened.push(...game.events.splice(0).filter(({ type }) => type === "open").map(({ op }) => op));
      if (opened.length >= 2) break;
    }
    return opened.slice(0, 2);
  };
  assert.deepEqual(first(wrap("fry", wrap("ice", raw("P")))), ["fry", "ice"]);
  assert.deepEqual(first(wrap("ice", wrap("fry", raw("P")))), ["ice", "fry"]);
});

test("four things leaving a folded factory by one side leave as a crate", () => {
  const defs = { in: createDef("in", "In", 1), out: createDef("out", "Out", 2) };
  line(defs.in, [0, 0, 2, "fry"], [0, 1, 3]);
  line(defs.out, [0, 0, 1], [1, 0, 1], [2, 0, 2], [2, 1, 0, "sub", "in"], [1, 1, 3], [0, 1, 3]);
  const made = survey(defs, "out").sides[3][0].product;
  assert.equal(made.id, "[fry(F),fry(F),fry(F),fry(F)]");
  assert.equal(describe(made), "4-Pack of Battered Fibre");
});

test("a wrapped crate shares its wrapping out when it's opened", () => {
  const opened = unpack(wrap("fizz", crate([raw("F"), raw("P")])));
  assert.deepEqual(opened.map(({ id }) => id), ["fizz(F)", "fizz(P)"]);
});

test("editing a folded factory changes every copy", () => {
  const defs = { in: createDef("in", "In", 1), out: createDef("out", "Out", 2) };
  line(defs.in, [0, 0, 3]);
  line(defs.out, [0, 0, 2, "split"], [1, 0, 1], [2, 0, 1], [3, 0, 2], [3, 1, 0, "sub", "in"], [2, 1, 2], [2, 2, 3], [1, 2, 3], [0, 2, 3]);
  line(defs.out, [0, 1, 0, "sub", "in"]);
  const factory = new Factory(defs, "out");
  const copies = factory.cells.filter((cell) => cell?.part === "sub").map((cell) => cell.nested);
  assert.equal(copies.length, 2);
  const builder = new Builder(defs, "out", { fry: 1 });
  builder.setCursor(0, 1);
  assert.ok(builder.enter());
  builder.setCursor(0, 0);
  builder.hold("fry");
  builder.press();
  builder.release();
  const env = { dock: () => true, sink: () => true, spill() {} };
  factory.tick(env);
  for (const copy of copies) assert.equal(copy.cells[0].part, "fry");
});

test("nothing a line carries can jam a machine", () => {
  const cargo = [raw("F"), raw("P"), raw("S"), wrap("fry", raw("S")), crate([raw("F"), wrap("ice", raw("P"))])];
  for (const part of CARD_PARTS) {
    const defs = { a: createDef("a", "A", 1) };
    line(defs.a, [0, 0, 2], [2, 0, 3], [1, 0, 3], [4, 0, 3], [3, 0, 3], [0, 1, 2, part], [0, 2, 3]);
    const factory = new Factory(defs, "a");
    let out = 0;
    const env = { dock: () => ++out, mail: () => ++out, sink: () => ++out, spill() {} };
    for (let i = 0; i < 3000; i++) {
      if (i % 40 === 0) factory.feed(cargo[(i / 40) % cargo.length], env);
      factory.tick(env);
    }
    assert.ok(out > 15, `${part} let only ${out} things through`);
  }
});

test("lines that merge both get their turn", () => {
  const defs = { a: createDef("a", "A", 1) };
  line(defs.a, [0, 0, 1], [1, 0, 2], [2, 0, 3], [1, 1, 3], [0, 1, 3]);
  const factory = new Factory(defs, "a");
  const seen = { F: 0, P: 0 };
  const env = { dock: (side, lane, item) => ++seen[item.kind], sink: () => true, spill() {} };
  for (let i = 0; i < 2400; i++) {
    if (i % 5 === 0) factory.feed(raw("F"), env), factory.feed(raw("P"), env);
    factory.tick(env);
  }
  assert.ok(Math.abs(seen.F - seen.P) < 10, JSON.stringify(seen));
});

test("creatures never change; what changes is whether they fit in your mouth", () => {
  const before = JSON.stringify(CREATURES);
  const game = driving(4);
  const beetle = () => spawn(game, "beetle", game.player.x + 10, game.player.y);
  const early = beetle();
  assert.equal(isEdible(game, early), false);
  reach(game, "wasps");
  const late = beetle();
  assert.equal(isEdible(game, late), true);
  assert.equal(late.hp, early.kind.hp);
  assert.equal(JSON.stringify(CREATURES), before);
  // Swallowed whole when met head on.
  late.x = game.player.x + Math.cos(game.player.a) * (game.half + 0.5);
  late.y = game.player.y + Math.sin(game.player.a) * (game.half + 0.5);
  run(game, 1);
  assert.ok(late.gone);
  assert.ok(game.stats.eaten.Beetle > 0);
});

test("a frozen creature can be swallowed early", () => {
  const game = driving(4);
  const at = [game.player.x + Math.cos(game.player.a) * (game.half + 0.5), game.player.y + Math.sin(game.player.a) * (game.half + 0.5)];
  const frozen = spawn(game, "beetle", ...at);
  frozen.frozen = 2;
  run(game, 1);
  assert.ok(frozen.gone);
});

test("the factory you fold keeps running, goods and all", () => {
  const game = driving(2);
  game.steer(1, 0);
  run(game, 400);
  if (game.mode === "pick") game.choose(0), game.resume();
  const running = game.factory;
  const carried = running.cells.filter((cell) => cell?.slots[0].item).length;
  const ticks = running.ticks;
  reach(game, "fold");
  const tile = game.factory.cells.find((cell) => cell?.part === "sub");
  assert.equal(tile.nested, running);
  assert.ok(carried > 0);
  game.steer(1, 0);
  run(game, 60);
  assert.ok(running.ticks >= ticks + 200, "runs four times as fast in there");
});

test("only living ground sends creatures", () => {
  const game = driving(5);
  game.ground.cells.fill(0);
  game.creatures = [];
  run(game, 1200);
  assert.equal(game.creatures.length, 0);
});

test("the editor lays lines by dragging, and lifts parts back into the tray", () => {
  const defs = { a: createDef("a", "A", 1) };
  const pool = { fry: 1 };
  const builder = new Builder(defs, "a", pool);
  builder.setCursor(0, 0);
  builder.press();
  for (const d of [2, 2, 3]) builder.move(d);
  builder.release();
  assert.deepEqual([0, 5, 10].map((i) => defs.a.cells[i].d), [2, 2, 3]);
  builder.setCursor(0, 1);
  builder.hold("fry");
  builder.press();
  builder.release();
  assert.deepEqual({ part: defs.a.cells[5].part, d: defs.a.cells[5].d, left: pool.fry }, { part: "fry", d: 2, left: 0 });
  assert.equal(survey(defs, "a").sides[3][0].product.id, "fry(F)");
  builder.remove();
  assert.equal(pool.fry, 1);
  assert.equal(builder.hand, "fry");
  assert.deepEqual(defs.a.cells[5], { part: "belt", d: 2 }, "the line it stood on still runs");
});

test("the same seed and the same driving give the same run", () => {
  const play = () => {
    const game = driving(11);
    for (let i = 0; i < 2400; i++) {
      game.steer(Math.cos(i / 90), Math.sin(i / 70));
      if (game.mode === "pick") game.choose(i % 3), game.resume();
      game.step();
    }
    return JSON.stringify(game.snapshot());
  };
  assert.equal(play(), play());
});

test("every wave names a creature, and every layer does something on opening", () => {
  for (const levels of Object.values(WAVES)) for (const wave of Object.values(levels)) for (const [name] of wave) assert.ok(CREATURES[name], name);
  for (const [op, layer] of Object.entries(LAYERS)) assert.ok(layer.open && layer.machine && layer.does, op);
});

test("a machine you haven't placed can be swapped for another offer", () => {
  const game = new Game(4);
  game.press("place");
  game.growth = game.need;
  game.step();
  assert.equal(game.mode, "pick");
  const cards = [...game.cards];
  game.press("place"); // the very first press counts
  assert.equal(game.mode, "build");
  game.press("back");
  assert.equal(game.mode, "pick");
  assert.deepEqual(game.cards, cards);
  assert.ok(!game.pool[cards[0]]);
  game.press("right");
  game.press("place");
  assert.equal(game.pool[cards[1]], 1);
  assert.deepEqual(game.stats.picks, [cards[1]]);
  game.press("place"), game.release("place");
  assert.ok(!game.pool[cards[1]], "it should be on the floor now");
  game.press("back");
  assert.equal(game.mode, "drive", "once it's placed, back means back to work");
});

test("a crowd can't land all its hits at once", () => {
  const game = new Game(4);
  game.press("place");
  for (let i = 0; i < 10; i++) game.hurt(5, "Wasp");
  assert.equal(game.hp, 95);
});

test("a factory can't be put inside itself, and the right copy opens", () => {
  const game = driving(4);
  reach(game, "county");
  game.pool["sub:1"] = 2;
  game.openFactory("sub:1");
  const { builder } = game;
  builder.setCursor(3, 3), builder.press(), builder.release();
  assert.equal(builder.cell.part, "sub");
  builder.press(), builder.release();
  assert.deepEqual([builder.def.id, builder.trail], ["1", [at(3, 3)]]);
  builder.hold("sub:1");
  for (let i = 0; i < 25; i++) builder.setCursor(i % 5, Math.floor(i / 5)), builder.remove(), builder.hold("sub:1"), builder.press(), builder.release();
  assert.ok(!builder.def.cells.some((cell) => cell?.part === "sub"), "it owns itself");
  builder.leave();
  assert.deepEqual([builder.x, builder.y], [3, 3]);
  game.resume();
  run(game, 120);
});

test("a Shareholder Chute leaves a moving line alone, and pays out what gets stuck", () => {
  const defs = { a: createDef("a", "A", 1) };
  line(defs.a, [0, 0, 2], [0, 1, 2, "dividend"], [0, 2, 3]);
  const count = (open) => {
    const seen = { fired: 0, cut: 0 };
    const factory = new Factory(defs, "a");
    const env = { dock: () => open && ++seen.fired > 0, sink: () => ++seen.cut > 0, spill() {} };
    for (let i = 0; i < 2400; i++) {
      if (i % 40 === 0) factory.feed(raw("F"), env);
      factory.tick(env);
    }
    return seen;
  };
  const flowing = count(true);
  assert.ok(flowing.cut === 0 && flowing.fired > 50, JSON.stringify(flowing));
  const stuck = count(false);
  assert.ok(stuck.cut > 50 && !stuck.fired, JSON.stringify(stuck));
});

test("a Warranty Desk keeps every second thing, and nothing at all while there's nothing to mend", () => {
  const count = (hurt, on = true) => {
    const defs = { a: createDef("a", "A", 1) };
    line(defs.a, [0, 0, 2], [0, 1, 2, "repair"], ...(on ? [[0, 2, 3]] : []));
    const seen = { fired: 0, kept: 0 };
    const factory = new Factory(defs, "a");
    const env = { dock: () => ++seen.fired > 0, sink: () => hurt && ++seen.kept > 0, spill() {} };
    for (let i = 0; i < 2400; i++) {
      if (i % 40 === 0) factory.feed(raw("F"), env);
      factory.tick(env);
    }
    return seen;
  };
  const hurt = count(true);
  assert.ok(hurt.kept > 20 && Math.abs(hurt.kept - hurt.fired) <= 1, JSON.stringify(hurt));
  const whole = count(false);
  assert.ok(whole.fired > 50 && !whole.kept, JSON.stringify(whole));
  const end = count(true, false);
  assert.ok(end.kept > 50 && !end.fired, `with nowhere to pass things on to, it keeps them all: ${JSON.stringify(end)}`);
});

test("Direct Mail copies every second thing that passes, and posts what can't go on", () => {
  const count = (...rest) => {
    const defs = { a: createDef("a", "A", 1) };
    line(defs.a, [0, 0, 2], [0, 1, 2, "mail"], ...rest);
    const seen = { fired: 0, posted: 0 };
    const factory = new Factory(defs, "a");
    const env = { dock: () => ++seen.fired > 0, mail: () => ++seen.posted > 0, sink: () => true, spill() {} };
    for (let i = 0; i < 2400; i++) {
      if (i % 40 === 0) factory.feed(raw("F"), env);
      factory.tick(env);
    }
    return seen;
  };
  const on = count([0, 2, 3]);
  assert.ok(on.fired > 50 && Math.abs(on.posted * 2 - on.fired) <= 2, JSON.stringify(on));
  const last = count();
  assert.ok(last.posted > 50 && !last.fired, JSON.stringify(last));
  const deadEnd = count([0, 2, 1], [1, 2, 1]);
  assert.ok(deadEnd.posted > 30, `a dead end: ${JSON.stringify(deadEnd)}`);
});

test("a Variety Packer packs two and adds a copy of the first", () => {
  const defs = { a: createDef("a", "A", 1) };
  line(defs.a, [0, 0, 2], [2, 0, 3], [1, 0, 3], [0, 1, 2, "bundle"], [0, 2, 3]);
  const out = [];
  const factory = new Factory(defs, "a");
  const env = { dock: (side, lane, item) => out.push(item) > 0, sink: () => true, spill() {} };
  for (let i = 0; i < 1200; i++) {
    if (i % 40 === 0) factory.feed(raw("FPP"[(i / 40) % 3]), env);
    factory.tick(env);
  }
  assert.ok(out.length > 5);
  for (const { items } of out) assert.ok(items.length === 3 && items[2] === items[0]);
});

test("the first thing out of a crate lands on whatever the crate hit", () => {
  const hurtBy = (product) => {
    const game = driving(3);
    const wasp = spawn(game, "wasp", game.player.x + 9, game.player.y); // small enough for the rest to miss
    Object.assign(wasp, { hp: 1e6, frozen: 1e6 });
    game.creatures = [wasp];
    game.hash = hashCreatures(game.creatures);
    shoot(game, product, game.player.x + 7, game.player.y, 0);
    for (let i = 0; i < 40; i++) {
      stepShots(game);
      stepPatches(game);
    }
    return 1e6 - wasp.hp;
  };
  const box = hitDamage(crate([raw("F"), raw("P"), raw("P"), raw("P")]));
  assert.ok(Math.abs(hurtBy(crate([raw("F"), raw("P"), raw("P"), raw("P")])) - box - hitDamage(raw("F"))) < 0.01);
  assert.ok(hurtBy(crate([wrap("fizz", raw("F")), raw("P"), raw("P"), raw("P")])) > box + hitDamage(wrap("fizz", raw("F"))), "and does there whatever it does");
});

test("the shareholders only pay so fast, but never let anything jam", () => {
  const game = driving(2);
  reach(game, "region");
  const { need } = game;
  let paid = 0;
  game.grow = (amount) => (paid += amount);
  for (let i = 0; i < 60 * 10; i++) {
    game.creatures = [];
    game.hp = 100;
    game.factory.tick = () => {};
    game.goods = [];
    const before = paid;
    game.step();
    paid = before; // only what the chute pays counts here
    for (let n = 0; n < 5; n++) assert.ok(game.env.sink("dividend", wrap("fry", raw("P"))));
  }
  assert.ok(paid > need * PAYOUT.most * 8 && paid <= need * (PAYOUT.saved + PAYOUT.most * 10) + 0.01, `${paid} of ${need} in 10 s`);
});

test("there's always water at the end you're drinking from, however hard you shoot it", () => {
  const game = driving(3);
  reach(game, "finale");
  const { river } = game;
  Object.assign(game.player, { x: 5, y: 5 });
  run(game, 60);
  for (let i = 0; i < 60 * 8; i++) {
    game.hp = 100;
    for (const node of river.nodes.slice(-8)) game.damage(node, 1e5);
    game.step();
    if (i > 60) assert.ok(river.end.wide > 1 && river.end.state !== "dry", `${river.end.wide}`);
  }
  assert.ok(river.nodes.some((node) => node.state === "dry"), "further up it does run dry");
});

test("backing out once too often doesn't pause, and giving up a run takes two presses", () => {
  const game = driving(3);
  game.press("factory");
  for (let i = 0; i < 3; i++) game.press("back");
  assert.equal(game.mode, "drive");
  run(game, 40);
  game.press("back");
  assert.equal(game.mode, "paused");
  const { stats } = game;
  game.press("down"), game.press("place");
  assert.equal(game.stats, stats, "still the same run");
  game.press("up"), game.press("down"), game.press("place");
  assert.equal(game.stats, stats, "moving away takes the first press back");
  game.press("place");
  assert.notEqual(game.stats, stats);
});

test("tapping again after placing a machine leaves it as it is", () => {
  const game = driving(2);
  reach(game, "cards");
  for (const part of ["mail", "unbox", "shop", "fry"]) {
    game.pool[part] = 1;
    game.openFactory(part);
    const { builder } = game;
    builder.press(), builder.release();
    const placed = JSON.stringify(builder.def.cells);
    for (let i = 0; i < 3; i++) builder.press(), builder.release();
    assert.equal(JSON.stringify(builder.def.cells), placed, part);
    game.resume();
  }
});

test("opening the factory shows what's really in it, and leaves that alone", () => {
  const game = driving(4);
  reach(game, "region");
  for (let i = 0; i < 60 * 12; i++) {
    game.steer(0, -1);
    game.step();
  }
  if (game.mode !== "drive") game.mode = "drive";
  const goods = (factory) => factory.cells.map((cell) => cell && [cell.slots.map(({ item, t }) => [item?.id, t]), cell.hold.map(({ id }) => id), cell.nested && goods(cell.nested)]);
  const real = JSON.stringify(goods(game.factory));
  assert.ok(real.includes('"['), "there's something in it");
  game.openFactory();
  assert.equal(JSON.stringify(goods(game.trial)), real);
  run(game, 240);
  assert.equal(JSON.stringify(goods(game.factory)), real);
  assert.notEqual(JSON.stringify(goods(game.trial)), real);
});

test("a hull is only mended so fast, whatever goes in", () => {
  const game = driving(2);
  reach(game, "region");
  game.creatures = [];
  game.hp = 10;
  let mended = 0;
  for (let i = 0; i < 60 * 5; i++) {
    game.glue = Math.min(MEND.saved, game.glue + MEND.most * TICK);
    const before = game.hp;
    for (let n = 0; n < 5; n++) game.env.sink("repair", wrap("fry", raw("P")));
    mended += game.hp - before;
  }
  assert.ok(mended > MEND.most * 4 && mended <= MEND.saved + MEND.most * 5 + 0.01, `${mended} in 5 s`);
});

test("the last thing on the menu stays within reach, and takes several bites", () => {
  const game = driving(3);
  reach(game, "weather");
  game.steer(-1, 0);
  let furthest = 0;
  for (let i = 0; i < 60 * 40; i++) {
    game.hp = 100;
    if (i % 400 === 0) game.steer(Math.cos(i), Math.sin(i));
    game.step();
    const storm = game.creatures.find(({ kind }) => kind.boss);
    if (!storm) break;
    if (i > 300) furthest = Math.max(furthest, Math.hypot(storm.x - game.player.x, storm.y - game.player.y));
  }
  assert.ok(furthest < 26, `it got ${furthest.toFixed()} away`);
  const again = driving(3);
  reach(again, "weather");
  const storm = again.creatures.find(({ kind }) => kind.boss);
  for (let i = 0; i < 4; i++) again.nibble(storm);
  assert.equal(again.mode, "drive");
  again.nibble(storm);
  run(again, 1);
  assert.deepEqual([again.mode, again.tier], ["folding", 3], "eating the weather is what the second fold is for");
});

test("a folded company is named after what it makes now", () => {
  const game = driving(4);
  for (let i = 0; i < 500; i++) (game.stats.fired.F ??= { product: raw("F"), count: 0 }).count++;
  game.defs[1].cells[at(2, 1)] = { part: "brand", d: 2 };
  game.defs[1].version++;
  assert.match(game.companyName(), /^Designer Protein/);
});

test("the weather has to be shot down before it can be bitten", () => {
  const game = driving(3);
  reach(game, "weather");
  const storm = game.creatures.find(({ kind }) => kind.boss);
  run(game, 2);
  assert.ok(isTarget(game, storm) && !canSwallow(game, storm));
  game.damage(storm, 1e6);
  assert.ok(!isTarget(game, storm) && canSwallow(game, storm));
  assert.equal(storm.left, undefined, "shooting it isn't eating it");
});

test("a copy dropped on any line keeps that line firing", () => {
  const tried = { places: 0, silent: 0 };
  for (let seed = 1; seed <= 6; seed++) {
    const game = driving(seed);
    reach(game, "county");
    game.pool["sub:1"] = 1;
    game.openFactory("sub:1");
    const { builder } = game;
    const before = JSON.stringify(builder.def.cells);
    builder.def.cells.forEach((cell, i) => {
      if (cell?.part !== "belt") return;
      builder.setCursor(i % 5, Math.floor(i / 5));
      const cells = JSON.parse(before);
      cells[i] = builder.shaped("sub:1");
      const { sides } = survey({ ...game.defs, 2: { ...builder.def, cells } }, "2", 12);
      tried.places++;
      if (!sides.some((side) => side?.length)) tried.silent++;
    });
  }
  assert.ok(tried.silent <= tried.places * 0.05, JSON.stringify(tried));
});

// One factory inside another: `inside` is what the inner one has for lines, `outside` what's round its tile.
const nest = (inside, outside) => {
  const defs = { 1: createDef("1", "One", 1), 2: createDef("2", "Two", 2) };
  line(defs[1], ...inside);
  line(defs[2], ...outside);
  return defs;
};
const RIGHT = [[2, 0, 2], [2, 1, 2], [2, 2, 1], [3, 2, 1], [4, 2, 1]]; // everything leaves by the right
const BOTH = [[0, 0, 2], [0, 1, 3], [2, 0, 1], [3, 0, 1], [4, 0, 1]]; // one line left, one right

test("a subsidiary only sends things out of the sides its own lines lead out of", () => {
  // Against the left edge, with a line leading away on the right.
  const defs = nest(RIGHT, [[2, 0, 3], [1, 0, 3], [0, 0, 2], [0, 1, 0, "sub", "1"], [1, 1, 1], [2, 1, 1], [3, 1, 1], [4, 1, 1]]);
  const sides = () => survey(defs, "2").fired.map((side) => side?.length || 0);
  assert.deepEqual(sides(), [0, 1, 0, 0]);
  // Lines that go past its closed sides are none of its business, and aren't drawn as if they were.
  line(defs[2], [0, 2, 1], [1, 2, 2], [1, 3, 2], [1, 4, 2]);
  const factory = new Factory(defs, "2");
  assert.deepEqual(factory.cells[at(0, 1)].outs, [1]);
  assert.deepEqual(factory.cells[at(0, 2)].feeds, []);
  assert.deepEqual(sides(), [0, 1, 0, 0]);
  // A belt inside that nothing ever reaches doesn't open a side.
  line(defs[1], [0, 4, 3]);
  assert.deepEqual(new Factory(defs, "2").cells[at(0, 1)].outs, [1]);
});

test("a subsidiary takes things in at any side it sends nothing out of, and takes turns", () => {
  const defs = nest(RIGHT, [[2, 0, 2], [2, 1, 2], [2, 2, 0, "sub", "1"], [3, 2, 1], [4, 2, 1], [0, 0, 2], [0, 1, 2], [0, 2, 1], [1, 2, 1]]);
  const factory = new Factory(defs, "2");
  const tile = factory.cells[at(2, 2)];
  assert.deepEqual(tile.feeds, [0, 3]);
  const came = { 0: 0, 3: 0 };
  const env = { dock: () => true, mail: () => true, sink: () => true, spill() {} };
  const accept = factory.accept.bind(factory);
  factory.accept = (cell, from, item) => {
    const taken = accept(cell, from, item);
    if (taken && cell === tile) came[from]++;
    return taken;
  };
  for (let i = 0; i < 60 * 60; i++) {
    for (const kind of ["F", "P"]) if (factory.chutes[kind].queue.length < 4) factory.feed(crate(Array(4).fill(raw(kind))), env);
    factory.tick(env);
  }
  assert.ok(came[0] > 50 && Math.abs(came[0] - came[3]) <= 4, JSON.stringify(came));
});

test("rebuilding a factory inside changes what its tile is connected to, while it runs", () => {
  const defs = nest(BOTH, [[2, 0, 2], [2, 1, 2], [2, 2, 0, "sub", "1"], [3, 2, 1], [4, 2, 1], [1, 2, 3], [0, 2, 3]]);
  const factory = new Factory(defs, "2");
  const env = { dock: () => true, mail: () => true, sink: () => true, spill() {} };
  const tile = () => factory.cells[at(2, 2)];
  assert.deepEqual(tile().outs, [1, 3]);
  assert.deepEqual(factory.cells[at(1, 2)].feeds, [1]);
  const builder = new Builder(defs, "2", {});
  builder.setCursor(2, 2);
  builder.enter();
  builder.setCursor(0, 1);
  builder.remove();
  for (let i = 0; i < 3; i++) factory.tick(env);
  assert.deepEqual(tile().outs, [1]);
  assert.deepEqual(factory.cells[at(1, 2)].feeds, []);
  builder.leave();
  assert.deepEqual(builder.running().outs, [1], "and the editor knows as soon as you're back out");
});

test("a subsidiary with no way out keeps one: a line that starts beside it, or the edge, but never a line going past", () => {
  const top = [[2, 0, 2], [2, 1, 2], [2, 2, 0, "sub", "1"]];
  const outs = (...outside) => new Factory(nest(RIGHT, [...top, ...outside]), "2").cells[at(2, 2)].outs;
  assert.deepEqual(outs([2, 3, 2], [2, 4, 2]), [1, 2], "a line that starts below it");
  assert.deepEqual(outs([0, 0, 2], [0, 1, 2], [0, 2, 2], [0, 3, 1], [1, 3, 1], [2, 3, 1]), [1], "a line going past");
  assert.deepEqual(outs([2, 3, 2], [2, 4, 2], [3, 2, 1], [4, 2, 1]), [1], "its own side leads somewhere, so that's the only one");
  const edge = nest(RIGHT, [[2, 0, 2], [2, 1, 2], [2, 2, 2], [2, 3, 2], [2, 4, 0, "sub", "1"]]);
  assert.deepEqual(new Factory(edge, "2").cells[at(2, 4)].outs, [1, 2], "the end of a line that went over the edge");
});

test("dragging a line on out of a subsidiary with one way out turns it, like any machine", () => {
  const defs = nest(RIGHT, [[2, 0, 2], [2, 1, 2], [2, 2, 0, "sub", "1"]]);
  const drag = () => {
    const builder = new Builder(defs, "2", {});
    builder.setCursor(2, 1);
    builder.press();
    builder.setCursor(2, 4);
    builder.release();
    return new Factory(defs, "2").cells[at(2, 2)];
  };
  const turned = drag();
  assert.deepEqual([turned.outs, turned.feeds], [[2], [0]]);
  // With two, turning it would move the other line as well.
  line(defs[1], ...BOTH);
  defs[1].version++;
  const before = defs[2].cells[at(2, 2)].d;
  drag();
  assert.equal(defs[2].cells[at(2, 2)].d, before);
});

test("driving straight at the weather still gets it shot down", () => {
  let won = 0;
  let silent = 0;
  for (let seed = 1; seed <= 12; seed++) {
    const game = driving(seed);
    reach(game, "weather");
    for (let i = 0; i < 60 * 120 && game.mode === "drive"; i++) {
      game.hp = 100; // whether you live through it is another matter: this is about the guns
      const storm = game.creatures.find(({ kind }) => kind.boss);
      if (storm) game.steer(storm.x - game.player.x, storm.y - game.player.y);
      game.step();
    }
    if (game.tier === 3) won++;
    if (!game.stats.shots) silent++;
  }
  // A layout that only fires protein has nothing to fire where there are no animals. The rest have to manage.
  assert.ok(won >= (12 - silent) * 0.8 && silent <= 6, `won ${won} of 12, ${silent} never fired`);
});

test("a new part is offered where one press leaves the guns firing", () => {
  for (const place of ["bench", "county", "weather"]) {
    for (const part of ["repair", "dividend", "bundle", "fry"]) {
      const game = driving(5);
      reach(game, place);
      const firing = () => survey(game.defs, game.topId, 10).sides.filter((side) => side?.length).length;
      const before = firing();
      game.pool[part] = 1;
      game.openFactory(part);
      game.builder.press(), game.builder.release();
      assert.ok(firing() >= before, `${part} at ${place}`);
    }
  }
});

test("a belt knows which sides feed it, so it can be drawn joining them", () => {
  const def = createDef("t", "Test", 1);
  // Down from the fibre chute, round a corner, joined from above by the protein line, which crosses a bridge.
  line(def, [0, 0, 2], [0, 1, 2], [0, 2, 1], [1, 2, 1], [2, 2, 1], [2, 0, 2], [2, 1, 2, "bridge"], [3, 1, 2], [3, 2, 1], [4, 4, 0]);
  const factory = new Factory({ t: def }, "t");
  const feeds = (x, y) => factory.cells[at(x, y)].feeds;
  assert.deepEqual(feeds(0, 0), [0]); // the chute
  assert.deepEqual(feeds(0, 2), [0]); // a corner
  assert.deepEqual(feeds(1, 2), [3]);
  assert.deepEqual(feeds(2, 2), [0, 3]); // a join, through the bridge
  assert.deepEqual(feeds(3, 1), []); // nothing crosses the bridge that way
  assert.deepEqual(feeds(4, 4), []);
});

test("barrels follow the layout while it's being edited", () => {
  const game = driving();
  game.openFactory();
  game.step();
  assert.deepEqual(game.trial.outlets(), [[3, 2], [1, 2]]);
  game.builder.setCursor(1, 4);
  game.builder.press(), game.builder.release();
  game.step();
  assert.deepEqual(game.trial.outlets(), [[3, 2], [1, 2], [2, 1]]);
});

test("lightning that was falling when you opened the factory gives you a moment on the way out", () => {
  const game = driving();
  game.bolts.push({ x: game.player.x, y: game.player.y, r: 1.7, t: 0.02, whole: 1, damage: 9, fromX: 0, fromY: 0 });
  game.openFactory();
  run(game, 200);
  game.resume();
  run(game, 30);
  assert.equal(game.hp, 100);
  run(game, 30);
  assert.ok(game.hp < 100);
});

test("every card's demonstration shows something happening", () => {
  const game = new Game(6);
  game.checkpoint("county");
  for (const hand of [...CARD_PARTS, "sub:1"]) {
    const demo = new Demo(hand, game.defs);
    const start = demo.creatures.map(({ hp }) => hp);
    let struck = 0;
    let frozen = false;
    for (let i = 0; i < demo.scene.end; i++) {
      demo.tick();
      struck = Math.max(struck, start.length - demo.creatures.filter((foe, n) => foe.hp === start[n]).length);
      frozen ||= demo.creatures.some((foe) => foe.frozen > 0);
    }
    if (hand === "winter") assert.ok(demo.scene.foes.length > 2);
    else if (start.length) assert.ok(struck >= 2, `${hand} touched ${struck}`);
    else if (hand === "back") assert.equal(demo.script.comes.length, PARTS.back.back);
    else assert.ok(demo.script.sends || demo.script.unpacks?.length > 1 || demo.full > 0.5, hand);
    assert.equal(frozen, ["ice", "winter"].includes(hand), hand);
  }
});

// The second fold, and the class where the land fights back.

test("a run folds twice, and both of the older factories keep running inside the third", () => {
  const game = driving(3);
  reach(game, "weather");
  const second = game.factory;
  const first = second.cells.find((cell) => cell?.sub === "1").nested;
  const storm = game.creatures.find(({ boss }) => boss);
  storm.left = 1;
  storm.state = "sunk";
  game.nibble(storm);
  run(game, 1);
  assert.deepEqual([game.mode, game.tier], ["folding", 3]);
  run(game, 400);
  game.resume();
  const tile = game.factory.cells.find((cell) => cell?.part === "sub");
  assert.equal(tile.nested, second);
  assert.ok(second.cells.some((cell) => cell?.nested === first));
  const before = [game.factory, second, first].map(({ ticks }) => ticks);
  run(game, 60);
  const gone = [game.factory, second, first].map(({ ticks }, i) => ticks - before[i]);
  assert.deepEqual(gone, [60, 240, 960], "four times as fast for every floor down");
  // And what goes in at the front still comes out of the sides, through all three.
  game.steer(1, 0);
  for (let i = 0; i < 900 && !game.stats.shots; i++) spawn(game, "root", game.player.x, game.player.y + 8), run(game, 1), (game.hp = 100);
  assert.ok(survey(game.defs, "3").fired.some((side) => side?.length));
});

test("while you're inside a factory, it runs at a pace you can follow", () => {
  const game = driving(8);
  reach(game, "region");
  game.openFactory();
  const pace = () => {
    const floor = game.builder.trail.reduce((factory, index) => factory.cells[index].nested, game.trial);
    const before = floor.ticks;
    run(game, 64);
    return floor.ticks - before;
  };
  for (const floor of [1, 2, 3]) {
    assert.equal(game.builder.path.length, floor);
    assert.equal(pace(), 64);
    game.builder.setCursor(2, 2);
    game.builder.enter();
  }
});

test("roots cross bare ground, close a lane, and are fibre when mown", () => {
  const game = driving(3);
  reach(game, "region");
  const { ground, player } = game;
  const [left, top] = [20, 20];
  // A lane eight wide with nothing growing in it, and living ground on both sides.
  for (let y = top - 4; y < top + 34; y++) for (let x = left - 14; x < left + 24; x++) ground.set(x, y, x >= left && x < left + 8 ? BARE : 1);
  game.creatures = [];
  Object.assign(player, { x: left + 20, y: top + 15 });
  const passable = () => {
    const seen = new Set();
    const queue = [];
    for (let x = left; x < left + 8; x++) if (ground.get(x, top) === BARE) queue.push([x, top]);
    while (queue.length) {
      const [x, y] = queue.pop();
      const key = `${x} ${y}`;
      if (seen.has(key) || x < left || x >= left + 8 || y < top || y > top + 30 || ground.get(x, y) !== BARE) continue;
      if (y === top + 30) return true;
      seen.add(key);
      queue.push([x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]);
    }
    return false;
  };
  assert.ok(passable());
  spawn(game, "root", left - 3, top + 15).a = 0;
  game.spawnClock = Object.fromEntries(Object.keys(CREATURES).map((name) => [name, 1e9]));
  for (let i = 0; i < 60 * 8 && passable(); i++) {
    Object.assign(player, { x: left + 20, y: top + 15, v: 0 });
    game.hp = 100;
    run(game, 1);
  }
  assert.ok(!passable(), "the lane is still open");
  // Now mow them.
  const root = [...game.roots.keys()].map((index) => [index % ground.size, Math.floor(index / ground.size)]).find(([x]) => x > left + 2);
  game.creatures = [];
  const fibre = () => game.meal.F + game.factory.chutes.F.queue.length * 1;
  game.factory.chutes.F.queue = [];
  game.meal.F = 0;
  Object.assign(player, { x: root[0] + 0.5 - (game.half + 0.4), y: root[1] + 0.5, a: 0, v: 0 });
  game.mow();
  assert.equal(ground.get(...root), BARE);
  assert.ok(fibre() > 0);
});

test("a root left alone ripens into something living", () => {
  const game = driving(3);
  reach(game, "region");
  game.ground.set(30, 30, BARE);
  game.takeRoot(30.5, 30.5);
  assert.equal(game.ground.get(30, 30), ROOT);
  game.tick += 60 * 60;
  game.ripen();
  assert.ok(![BARE, ROOT].includes(game.ground.get(30, 30)));
});

test("the river leans toward you, floods the ground, and carries what's in it", () => {
  const game = driving(3);
  reach(game, "region");
  const { river, player } = game;
  run(game, 1);
  const middle = river.nodes[river.nodes.length >> 1];
  Object.assign(player, { x: middle.x - Math.sin(middle.a) * 20, y: middle.y + Math.cos(middle.a) * 20, a: middle.a });
  // It goes for the ground ahead of you, to cut you off.
  const nearest = () => Math.min(...river.nodes.map(({ x, y }) => Math.hypot(x - player.x - Math.cos(player.a) * 9, y - player.y - Math.sin(player.a) * 9)));
  const before = nearest();
  river.clock = 0;
  const good = { id: 1, product: raw("F"), growth: 0, x: middle.x, y: middle.y, t: 45 };
  const boar = spawn(game, "boar", middle.x, middle.y);
  boar.frozen = 100; // so it isn't walking anywhere
  game.goods.push(good);
  const start = { x: middle.x, y: middle.y };
  for (let i = 0; i < 60 * 3; i++) (player.v = 0), (game.hp = 100), run(game, 1);
  for (const thing of [good, boar]) assert.ok(Math.hypot(thing.x - start.x, thing.y - start.y) > 5, "it stayed where it was");
  for (let i = 0; i < 60 * 3; i++) (player.v = 0), (game.hp = 100), run(game, 1);
  assert.ok(nearest() < before - 4, `it was ${before.toFixed(1)} away and is ${nearest().toFixed(1)}`);
  const now = river.nodes[river.nodes.length >> 1];
  assert.equal(game.ground.at(now.x, now.y), WATER);
});

test("the river hurts, until it's on the menu; then it goes down from the wet end to the spring, and then something notices", () => {
  const game = driving(3);
  reach(game, "river");
  const { river, player } = game;
  const wade = () => {
    const node = river.nodes[20];
    game.creatures = [];
    Object.assign(player, { x: node.x, y: node.y, v: 0 });
    run(game, 60);
  };
  wade();
  assert.ok(game.hp < 100);
  assert.ok(!river.served && isEdible(game, river.end) === false);
  const { size } = game.ground;
  while (game.level < 7) game.level++;
  game.hp = 100;
  run(game, 1);
  assert.ok(river.served && isEdible(game, river.end));
  const { end } = river;
  assert.ok(Math.min(end.x, end.y, size - end.x, size - end.y) > 6, "a mouth has to fit round it");
  const whole = river.nodes.length;
  let steps = 0;
  while (game.mode === "drive" && steps++ < 60 * 120) {
    game.hp = 100;
    game.creatures = [];
    const { x, y } = river.end;
    game.steer(x - player.x, y - player.y);
    run(game, 1);
    if (game.mode === "drive") assert.ok(river.nodes.length <= whole);
  }
  assert.equal(game.mode, "noticed");
  assert.equal(river.nodes.length, 0);
});

// Stands still below the wet end with nothing firing, and reports the first swell to land.
const swellAt = (spoil, away = 4) => {
  const game = driving(3);
  reach(game, "finale");
  const { river, player } = game;
  game.factory.tick = () => {};
  river.calm = 0;
  let seen = 0;
  for (let i = 0; i < 60 * 12; i++) {
    game.hp = 100;
    const { x, y, a } = river.end;
    Object.assign(player, { x: x + Math.cos(a) * away, y: y + Math.sin(a) * away, a, v: 0 });
    game.creatures = game.creatures.filter(({ kind }) => kind.wave);
    const [swell] = river.swells;
    if (swell) seen++, spoil(swell, (back) => river.nodes[river.nodes.length - back], game);
    run(game, 1);
    if (game.stats.hurt.Swell || (swell && swell.state !== "walk") || swell?.gone) return { game, swell, seen: seen / 60, hurt: game.stats.hurt.Swell || 0 };
  }
  return assert.fail("no swell came");
};

test("a swell can be shot down, and whatever is left of it is what lands", () => {
  const whole = swellAt(() => {});
  assert.ok(whole.hurt > 40, `${whole.hurt}`);
  const half = swellAt((swell) => (swell.hp = Math.min(swell.hp, swell.full * 0.4)));
  assert.ok(half.hurt > 0 && half.hurt < whole.hurt * 0.65, `${half.hurt} of ${whole.hurt}`);
  const dry = swellAt((swell, node) => Object.assign(node(6), { hp: 0, state: "dry" }));
  assert.ok(dry.hurt > 0 && dry.hurt < whole.hurt, `${dry.hurt} of ${whole.hurt}`);
  for (const stop of [(swell, node) => (node(6).frozen = 1), (swell, node, game) => game.damage(swell, 1e6)]) {
    const { game, swell, hurt } = swellAt(stop);
    assert.deepEqual([hurt, swell.state], [0, "flat"]);
    assert.ok(canSwallow(game, swell) && !isTarget(game, swell));
    const { length } = game.river.nodes;
    game.eat(swell);
    assert.equal(length - game.river.nodes.length, SURGE.worth, "it takes a stretch of river with it");
  }
});

test("a swell gives you time: it's in sight for seconds, and no faster than you are", () => {
  const { seen } = swellAt(() => {});
  assert.ok(seen > 3, `${seen} s`);
  assert.ok(CREATURES.swell.speed < HULL.speed);
  assert.equal(swellAt(() => {}, SURGE.reach + 3).hurt, 0, "standing back is an answer");
});

test("the guns leave the water alone while there's a swell to shoot at", () => {
  const { game } = swellAt((swell, node, game) => {
    if (Math.hypot(swell.x - game.player.x, swell.y - game.player.y) > 12) return;
    assert.ok(isTarget(game, swell) && game.river.nodes.every((node) => !isTarget(game, node)));
    game.damage(swell, 1e6);
  });
  run(game, 1);
  assert.ok(game.river.nodes.some((node) => isTarget(game, node)));
});

test("lightning strikes where you're heading, so charging is wrong and braking or curving is right", () => {
  // Reacts a third of a second late, like a person.
  const hits = (turn, push = 1) => {
    let count = 0;
    for (let seed = 1; seed <= 12; seed++) {
      const game = driving(seed);
      reach(game, "weather");
      game.factory.tick = () => {};
      const middle = game.ground.size / 2;
      Object.assign(game.player, { x: middle, y: middle, a: 0, v: 6.4 });
      const storm = game.creatures.find(({ boss }) => boss);
      Object.assign(storm, { x: middle + 9, y: middle, t: 0 });
      game.steer(1, 0);
      for (let i = 0; i < 60 * 1.75; i++) {
        game.creatures = [storm];
        if (i > 5) storm.t = 9;
        if (i === 21) game.steer(Math.cos(turn) * push, Math.sin(turn) * push);
        run(game, 1);
      }
      if (game.stats.hurt["Local Thunderstorm"]) count++;
    }
    return count;
  };
  assert.equal(hits(0), 12, "straight on");
  assert.equal(hits(0, 0), 0, "braking");
  assert.equal(hits(Math.PI / 2), 0, "to one side");
  assert.equal(hits(-Math.PI / 2), 0, "or the other");
});

test("yesterday's animals turn up at the size they always were, as food", () => {
  const game = driving(3);
  reach(game, "region");
  const boar = spawn(game, "boar", game.player.x + 9, game.player.y);
  const storm = spawn(game, "storm", game.player.x + 9, game.player.y);
  assert.equal(boar.r, CREATURES.boar.r / FOLD_SCALE);
  assert.ok(boar.r < CREATURES.grub.r);
  for (const crumb of [boar, storm]) assert.ok(canSwallow(game, crumb) && !isTarget(game, crumb));
  run(game, 60 * 4);
  assert.ok(game.creatures.filter(({ type }) => type === "boar").length >= 6, "they come in herds");
  game.eat(storm);
  run(game, 1);
  assert.equal(game.mode, "drive", "eating a puff of steam doesn't end anything");
});

test("a hill is scenery until you get close, and then it isn't", () => {
  const game = driving(3);
  reach(game, "hill");
  const hill = game.creatures.find(({ type }) => type === "hill");
  Object.assign(hill, { x: game.player.x + 20, y: game.player.y });
  game.spawnClock = Object.fromEntries(Object.keys(CREATURES).map((name) => [name, 1e9]));
  run(game, 60);
  assert.equal(hill.state, "asleep");
  assert.ok(!isTarget(game, hill));
  hill.x = game.player.x + 8;
  run(game, 120);
  assert.notEqual(hill.state, "asleep");
  assert.ok(isTarget(game, hill));
  for (let i = 0; i < 60 * 8 && game.hp === 100; i++) run(game, 1);
  assert.ok(game.stats.hurt.Hill > 0);
});

test("a molehill can't be touched, or touch you, until it's up", () => {
  const game = driving(3);
  reach(game, "hill");
  game.creatures = [spawn(game, "molehill", game.player.x + 3, game.player.y)];
  const [mole] = game.creatures;
  run(game, 1);
  assert.ok(isHidden(mole) && !isTarget(game, mole) && !canSwallow(game, mole));
  for (let i = 0; i < 600 && mole.state !== "windup"; i++) run(game, 1);
  assert.equal(game.hp, 100);
  for (let i = 0; i < 120 && mole.state !== "stand"; i++) run(game, 1);
  assert.ok(isTarget(game, mole));
});

// A third of a second to notice, and then one of the things a person might do.
test("going straight on is always wrong with a molehill, and any change of mind made in time is right", () => {
  const answers = { "going straight on": [1, 0], braking: [0, 0], "turning left": [0, -1], "turning right": [0, 1] };
  const game = driving(3);
  reach(game, "hill");
  game.spawnClock = Object.fromEntries(Object.keys(CREATURES).map((name) => [name, 1e9]));
  game.ground.cells.fill(BARE);
  game.river.nodes.length = 0;
  game.roots.clear();
  for (const [answer, [x, y]] of Object.entries(answers)) {
    let hits = 0;
    for (let go = 0; go < 24; go++) {
      Object.assign(game.player, { x: game.ground.size / 2 - 8, y: game.ground.size / 2, a: 0, v: HULL.speed });
      Object.assign(game, { hp: 100, mercy: 0 });
      game.stats.hurt = {};
      game.creatures = [spawn(game, "molehill", game.player.x + 2, game.player.y)];
      const [mole] = game.creatures;
      Object.assign(mole, { state: "under", t: 0, hp: 1e9 });
      game.steer(1, 0);
      run(game, 20);
      assert.equal(mole.state, "windup");
      game.steer(x, y);
      for (let i = 0; i < 90 && mole.state === "windup"; i++) run(game, 1);
      hits += game.stats.hurt.Molehill ? 1 : 0;
    }
    assert.equal(hits, answer === "going straight on" ? 24 : 0, `${answer}: hit ${hits} times out of 24`);
  }
});

test("molehills come up one at a time, and never while you weren't looking", () => {
  const game = driving(3);
  reach(game, "hill");
  game.creatures = Array.from({ length: 12 }, (_, i) => spawn(game, "molehill", game.player.x + 3, game.player.y + (i % 3)));
  let most = 0;
  for (let i = 0; i < 60 * 12; i++) {
    run(game, 1);
    game.hp = 100;
    most = Math.max(most, game.creatures.filter(({ type, state }) => type === "molehill" && state === "windup").length);
  }
  assert.equal(most, 1);
  const mole = game.creatures.find(({ type }) => type === "molehill");
  Object.assign(mole, { state: "windup", t: 0.05 });
  game.openFactory();
  game.resume();
  assert.ok(mole.t >= 0.7, "closing the factory leaves time to read what was about to land");
  assert.ok(mole.t <= MOLE.warning);
});

// Crates that go round and back into what packed them used to double every time, until the page ran out of memory.
test("a line from a subsidiary back into itself never makes goods too big to handle", () => {
  const biggest = (factory) => Math.max(0, ...factory.cells.filter(Boolean).flatMap((cell) => [...cell.slots.map(({ item }) => item?.size || 0), cell.inbox?.size || 0, cell.nested ? biggest(cell.nested) : 0]));
  for (const [machine, inside] of [["bundle", "belt"], ["belt", "bundle"], ["bundle", "bundle"], ["fry", "bundle"]]) {
    const defs = { 1: createDef("1", "One", 1), 2: createDef("2", "Two", 2), 3: createDef("3", "Three", 3) };
    line(defs[1], [2, 0, 2], [2, 1, 2], [2, 2, 1, inside], [3, 2, 1], [4, 2, 1]);
    line(defs[2], [2, 0, 2], [2, 1, 2], [2, 2, 0, "sub", "1"], [3, 2, 0], [3, 1, 0, machine]);
    line(defs[3], [2, 0, 2], [2, 1, 2], [2, 2, 0, "sub", "2"], [3, 2, 1], [4, 2, 1]);
    // The last of the line goes in by hand: dragged along the top row and down into the subsidiary.
    const builder = new Builder(defs, "2", {});
    builder.setCursor(3, 0);
    builder.press();
    builder.setCursor(2, 0);
    builder.setCursor(2, 2);
    builder.release();
    assert.deepEqual([defs[2].cells[at(3, 0)].d, defs[2].cells[at(2, 2)].d], [3, 0], "the line leads back in");
    for (const top of ["2", "3"]) {
      const factory = new Factory(defs, top);
      const env = { dock: () => true, mail: () => true, sink: () => true, spill() {} };
      let most = 0;
      for (let tick = 0; tick < 60 * 60 && most < 1e5; tick++) {
        if (tick % 30 === 0) factory.feed(top === "2" ? crate(Array(4).fill(raw("P"))) : crate(Array(4).fill(crate(Array(4).fill(raw("P"))))), env);
        factory.tick(env);
        if (tick % 10 === 0) most = Math.max(most, biggest(factory));
      }
      assert.ok(most <= 4096, `${machine} in the loop and ${inside} inside made something with ${most} parts`);
    }
  }
});

test("a crate that would be too big is packed with smaller things, and still holds as many", () => {
  let product = raw("F");
  for (let i = 0; i < 40; i++) product = crate([product, product, product]);
  assert.ok(product.size <= LOAD && product.size > LOAD / 8);
  assert.equal(product.items.length, 3);
  for (let i = 0; i < LOAD * 2; i++) product = wrap("fry", product);
  assert.ok(product.size <= LOAD);
  assert.equal(unpack(crate([product, product])).length, 2);
});

test("an Unboxing Room sends on everything in a crate, in the wrapping the crate came in", () => {
  const defs = { a: createDef("a", "A", 1) };
  line(defs.a, [0, 0, 2], [0, 1, 2, "unbox"], [0, 2, 3]);
  const factory = new Factory(defs, "a");
  const out = [];
  const env = { dock: (side, lane, item) => out.push(item.id) > 0, sink: () => true, spill() {} };
  factory.feed(wrap("brand", crate([raw("F"), wrap("fry", raw("P")), raw("S")])), env);
  factory.feed(raw("F"), env);
  // The first thing in a crate decides which chute it uses, so give it a push if it went elsewhere.
  for (let i = 0; i < 600; i++) factory.tick(env);
  assert.deepEqual(out, ["brand(F)", "brand(fry(P))", "brand(S)", "F"]);
});

test("Direct Mail leaves by the side it points to, however deep it's buried and whichever way each factory is turned", () => {
  const defs = { 1: createDef("1", "One", 1), 2: createDef("2", "Two", 2), 3: createDef("3", "Three", 3) };
  line(defs[1], [0, 0, 2], [0, 1, 1, "mail"]);
  line(defs[2], [0, 0, 2], [0, 1, 0, "sub", "1"]);
  line(defs[3], [0, 0, 2], [0, 1, 0, "sub", "2"]);
  const sides = () => survey(defs, "3").fired.map((side) => side?.length || 0);
  assert.deepEqual(sides(), [0, 1, 0, 0]);
  assert.equal(survey(defs, "3").fired[1][0].product.id, "F", "and it doesn't go out in a crate");
  defs[3].cells[at(0, 1)].d = 1; // the whole subsidiary turned a quarter, and fed from that side
  line(defs[3], [0, 0, 1], [1, 0, 2], [1, 1, 3]);
  assert.deepEqual(sides(), [0, 0, 1, 0]);
});

test("a Pop-Up Shop sells a crate one thing at a time from where it lands", () => {
  const game = driving(3);
  game.creatures = [spawn(game, "goose", game.player.x + 9, game.player.y)];
  game.creatures[0].hp = 1e6;
  game.creatures[0].frozen = 1e6;
  game.hash = hashCreatures(game.creatures);
  shoot(game, wrap("shop", crate([raw("P"), raw("P"), raw("F"), raw("F")])), game.player.x + 4, game.player.y, 0);
  const stock = [];
  for (let i = 0; i < 200; i++) {
    game.creatures.length = 1;
    run(game, 1);
    if (game.shops.length) stock.push(game.shops[0].stock.length);
  }
  assert.deepEqual([...new Set(stock)], [4, 3, 2, 1, 0]);
  assert.equal(game.shops.length, 0, "and then it shuts");
});

test("machines that need crates aren't offered before there are any", () => {
  const early = CARD_PARTS.filter((part) => PARTS[part].from > 1);
  assert.equal(early.length, 3);
  for (let seed = 1; seed <= 40; seed++) {
    const game = driving(seed);
    game.deal();
    assert.ok(!game.cards.some((card) => early.includes(card)), game.cards.join());
  }
});

test("Direct Mail reaches what a barrel can't", () => {
  const { x, y, a } = driving(3).player;
  const fired = (far, send) => {
    const game = driving(3);
    game.creatures = [spawn(game, "goose", x + Math.cos(a + Math.PI / 2) * far, y + Math.sin(a + Math.PI / 2) * far)];
    game.creatures[0].frozen = 9; // so it stays where it was aimed at
    game.hash = hashCreatures(game.creatures);
    if (!send(game)) return false;
    for (let i = 0; i < 150; i++) game.creatures.length = 1, (game.creatures[0].frozen = 9), run(game, 1);
    return game.creatures[0].hp < game.creatures[0].kind.hp;
  };
  const barrel = (game) => game.fire(1, 2, raw("P"));
  const mail = (game) => game.post(1, raw("P"));
  assert.ok(fired(8, barrel) && fired(8, mail));
  assert.ok(!fired(16, barrel));
  assert.ok(fired(16, mail), "and it gets there, too");
});

test("a level that drags on pays better, and starts afresh with the next one", () => {
  const game = driving(5);
  const paid = () => {
    const before = game.growth;
    game.grow(1);
    return game.growth - before;
  };
  assert.equal(paid(), 1);
  game.stats.ticks = 60 * 100;
  assert.ok(paid() > 3);
  game.levelUp();
  assert.ok(Math.abs(paid() - 1) < 1e-9);
});
