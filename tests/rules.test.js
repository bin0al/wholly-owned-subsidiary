// The promises the rules make. Each one would break the game quietly.
import { test } from "node:test";
import assert from "node:assert/strict";
import { Game } from "../src/sim/game.js";
import { Factory, createDef, survey, at } from "../src/sim/factory.js";
import { Builder } from "../src/sim/builder.js";
import { raw, wrap, crate, unpack, describe } from "../src/sim/product.js";
import { spawn, isEdible, isTarget, canSwallow, hashCreatures } from "../src/sim/creatures.js";
import { shoot } from "../src/sim/shots.js";
import { CREATURES, WAVES } from "../src/data/creatures.js";
import { CARD_PARTS, LAYERS } from "../src/data/parts.js";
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
    const env = { dock: () => ++out, sink: () => ++out, spill() {} };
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

test("the last thing on the menu stays within reach, and takes several bites", () => {
  const game = driving(3);
  reach(game, "finale");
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
  reach(again, "finale");
  const storm = again.creatures.find(({ kind }) => kind.boss);
  for (let i = 0; i < 4; i++) again.nibble(storm);
  assert.equal(again.mode, "drive");
  again.nibble(storm);
  assert.equal(again.mode, "won");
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
  reach(game, "finale");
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

test("driving straight at the weather still gets it shot down", () => {
  let won = 0;
  let silent = 0;
  for (let seed = 1; seed <= 6; seed++) {
    const game = driving(seed);
    reach(game, "finale");
    for (let i = 0; i < 60 * 120 && game.mode === "drive"; i++) {
      const storm = game.creatures.find(({ kind }) => kind.boss);
      if (storm) game.steer(storm.x - game.player.x, storm.y - game.player.y);
      game.step();
    }
    if (game.mode === "won") won++;
    if (!game.stats.shots) silent++;
  }
  // A layout that only fires protein has nothing to fire where there are no animals.
  assert.ok(won >= 4 && silent <= 2, `won ${won} of 6, ${silent} never fired`);
});

test("a new part is offered where one press leaves the guns firing", () => {
  for (const place of ["bench", "county", "finale"]) {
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
    if (start.length) assert.ok(struck >= 2, `${hand} touched ${struck}`);
    else assert.ok(demo.script.sends || demo.full > 0.5, hand);
    assert.equal(frozen, hand === "ice", hand);
  }
});
