// The last level-up screen, both ways it can go, and the report after it.
import { test } from "node:test";
import assert from "node:assert/strict";
import { Game } from "../src/sim/game.js";
import { BOTS, playRun, roam } from "../src/sim/bots.js";
import { createRng } from "../src/sim/rng.js";
import { survey } from "../src/sim/factory.js";
import { describe } from "../src/sim/product.js";
import { RIVALS } from "../src/data/rivals.js";
import { createPad } from "../tools/harness/pilot.js";

const heard = {};
const canvas = {};
let pads = [];
globalThis.addEventListener = (name, listener) => (heard[name] = listener);
Object.defineProperty(globalThis, "navigator", { value: { getGamepads: () => pads }, configurable: true });
const { Input } = await import("../src/input.js");

const setUp = (seed, place) => {
  const game = new Game(seed);
  const surface = { addEventListener: (name, listener) => (canvas[name] = listener), setPointerCapture() {} };
  const input = new Input(game, { canvas: surface, groundAt: (x, y) => ({ x, y }) }, () => {});
  if (place) game.checkpoint(place);
  const events = [];
  const tick = (between = () => {}) => {
    input.poll(), input.tick();
    between();
    game.step();
    events.push(...game.events.splice(0));
  };
  return { game, tick, events };
};
const key = (name, code) => heard[name]({ code, repeat: false, preventDefault() {} });
const point = (name, x, y, button = 0) => canvas[name]({ clientX: x, clientY: y, button, pointerId: 1 });
const ended = ["picked", "passed"];

// Work hard to the last and it takes you. Let go of the wheel on the last screen and it doesn't.
for (const [bot, ending, mode] of [["mower", "picked", "picked"], ["loafer", "passed", "passed"]])
  test(`a run played by the ${bot} ends ${ending}`, () => {
    let seen = 0;
    for (let seed = 1; seed <= 6; seed++) {
      const { game } = playRun(Game, seed, bot);
      if (game.mode === "dead") continue;
      assert.equal(game.mode, "won");
      assert.equal(game.record.ending, mode, `seed ${seed}`);
      seen++;
    }
    assert.ok(seen >= 3, `only ${seen} runs got that far`);
  });

test("your card has your name on it, and says what you make and where it comes out", () => {
  for (const seed of [1, 4, 9]) {
    const { game } = setUp(seed, "review");
    const { cards, you } = game.review;
    assert.equal(cards.length, 3);
    assert.equal(cards[you], "you");
    assert.equal(new Set(cards).size, 3);
    for (const card of cards) assert.ok(card === "you" || RIVALS[card]);
    assert.equal(game.snapshot().review.cards[you].card, game.defs[game.topId].name);
    const { fired } = survey(game.defs, game.topId, 20);
    for (const { name, sides } of game.pitch().goods)
      for (const side of sides) assert.ok(fired[side].some(({ product }) => describe(product, 2, true) === name), `${name} never leaves by ${side}`);
  }
});

test("the line on your card is what you've really been firing, side by side", () => {
  let checked = 0;
  for (let seed = 2; seed <= 7; seed++) {
    const game = new Game(seed);
    const rng = createRng(seed + 99);
    const left = [{}, {}, {}, {}];
    const { launch } = game;
    game.launch = (side, lane, product, ...rest) => {
      const gone = launch.call(game, side, lane, product, ...rest);
      if (gone && game.mode === "review") left[side][describe(product, 2, true)] = (left[side][describe(product, 2, true)] || 0) + 1;
      return gone;
    };
    let card;
    while (!["dead", ...ended].includes(game.mode)) {
      BOTS.mower(game, rng);
      if (game.mode === "review") card = game.pitch();
      game.step();
      game.events.length = 0;
    }
    if (!card) continue;
    for (const { name, sides } of card.goods)
      for (const side of sides) {
        const all = Object.values(left[side]).reduce((sum, n) => sum + n, 0);
        if (all < 8) continue; // too few to say
        assert.ok(left[side][name] / all > 0.3, `seed ${seed}: ${name} was ${left[side][name]} of ${all} from side ${side}`);
        checked++;
      }
    assert.equal(card.inside, game.shows.reduce((sum, { copies }) => sum + copies, 0) - 1);
  }
  assert.ok(checked >= 5, `only ${checked} sides to go by`);
});

test("your card forgets what you made before you rebuilt", () => {
  const { game, tick } = setUp(3, "finale");
  const rng = createRng(3);
  for (let i = 0; i < 60 * 20 && !game.sold.length; i++) (game.hp = 100), BOTS.mower(game, rng), tick();
  assert.ok(game.sold.length);
  game.openFactory();
  game.resume();
  assert.ok(game.sold.length, "only looking changes nothing");
  game.openFactory();
  game.builder.setCursor(2, 1);
  game.builder.remove();
  game.resume();
  assert.equal(game.sold.length, 0);
});

// Each presses everything it has, all the way through.
const mashers = {
  keys: (i) => {
    const codes = ["Space", "KeyA", "Escape", "ArrowRight", "Tab", "KeyD", "Enter", "KeyF", "ArrowLeft", "KeyX", "KeyR", "KeyQ", "KeyE"];
    if (i % 4 === 0) key("keydown", codes[(i / 4) % codes.length]);
    if (i % 4 === 2) key("keyup", codes[((i - 2) / 4) % codes.length]);
  },
  mouse: (i) => {
    if (i % 6 === 0) point("pointermove", (i * 37) % 60, (i * 53) % 60);
    if (i % 6 === 1) point("pointerdown", (i * 37) % 60, (i * 53) % 60, i % 12 === 1 ? 0 : 2);
    if (i % 6 === 4) point("pointerup", (i * 37) % 60, (i * 53) % 60);
    if (i % 30 === 5) canvas.wheel({ deltaY: 100, deltaMode: 0, timeStamp: i * 16 });
  },
  pad: (i) => {
    const [pad] = pads;
    pad.buttons.forEach((button, n) => (button.pressed = (i + n * 3) % 17 < 2));
    pad.axes[0] = Math.sin(i / 9);
    pad.axes[1] = Math.cos(i / 7);
  },
};

for (const device of Object.keys(mashers))
  test(`on the last screen the cursor takes no notice of the ${device}, and nothing gets you out early or stuck`, () => {
    for (let seed = 1; seed <= 4; seed++) {
      const { game, tick, events } = setUp(seed, "review");
      pads = device === "pad" ? [createPad()] : [];
      const { review } = game;
      let ticks = 0;
      while (game.mode === "review" && ticks < 60 * 90) {
        const before = [review.menu, review.taken, ...review.interest];
        mashers[device](ticks);
        tick(() => assert.deepEqual([review.menu, review.taken, ...review.interest], before, "a press moved something"));
        ticks++;
      }
      assert.ok(ended.includes(game.mode), `still in ${game.mode}`);
      assert.ok(ticks > 60 * 8, `over in ${ticks} ticks`);
      assert.equal(events.filter(({ type }) => type === "taken").length, 1);
      assert.ok(events.filter(({ type }) => type === "ponder").length >= 2, "it should have a look at every card");
      pads = [];
    }
  });

test("nothing but the wheel changes what it decides", () => {
  const play = (press) => {
    const { game } = setUp(6, "review");
    const seen = [];
    for (let i = 0; i < 60 * 12; i++) {
      if (press) for (const action of ["place", "back", "factory", "remove", "rotate", "next", "prev"]) game.press(action), game.release(action);
      game.step();
      seen.push(game.review.menu, ...game.review.interest);
    }
    return seen;
  };
  assert.deepEqual(play(true), play(false));
});

test("every way of driving gets an answer, from the smallest factory to the largest", () => {
  const styles = { still: () => ({ x: 0, y: 0 }), ahead: () => ({ x: 1, y: 0 }), round: (game) => ({ x: Math.cos(game.tick / 30), y: Math.sin(game.tick / 30) }), well: (game, rng) => roam(game, rng) };
  for (const [name, style] of Object.entries(styles))
    for (let seed = 1; seed <= 5; seed++) {
      const { game } = setUp(seed, "review");
      // A top floor with nothing on it never fires at all.
      if (seed === 5) game.factory.def.cells.fill(null), game.factory.def.version++;
      const rng = createRng(seed);
      let ticks = 0;
      for (; game.mode === "review" && ticks < 60 * 90; ticks++) {
        const { x, y } = style(game, rng);
        game.steer(x, y);
        game.step();
      }
      assert.ok(ended.includes(game.mode), `${name}, seed ${seed}: still going after ${ticks} ticks`);
    }
});

test("once you're a tile you go on running, in the last shot and in the report", () => {
  const { game, tick } = setUp(4, "picked");
  const mine = game.seat.nested;
  assert.equal(mine.def.name, game.record.name);
  const busy = () => {
    const before = [mine.ticks, JSON.stringify(mine.cells.map((cell) => cell?.slots))];
    for (let i = 0; i < 30; i++) tick();
    assert.ok(mine.ticks > before[0], "it has stopped");
    assert.notEqual(JSON.stringify(mine.cells.map((cell) => cell?.slots)), before[1], "nothing moved");
  };
  busy();
  while (!game.settled) tick();
  busy();
  for (let i = 0; i < 60 * 60; i++) tick(); // left alone for a minute
  assert.equal(game.mode, "picked", "it waits for you");
  busy();
  game.press("place");
  assert.equal(game.mode, "won");
  const ticks = game.shows.map(({ factory }) => factory.ticks);
  for (let i = 0; i < 60; i++) tick();
  game.shows.forEach(({ factory }, i) => assert.ok(factory.ticks > ticks[i]));
});

test("the report has every factory in it, once each, and the run it's about", () => {
  for (const [place, count] of [["dead", 1], ["picked", 3], ["passed", 3]]) {
    const { game } = setUp(4, place);
    assert.equal(game.record.ending, place);
    assert.equal(game.shows.length, count);
    assert.equal(new Set(game.shows.map(({ factory }) => factory.defId)).size, count);
    assert.equal(game.shows[0].factory.defId, game.record.topId, "the outermost first");
    assert.deepEqual(game.shows.map(({ factory }) => factory.def.tier), [3, 2, 1].slice(3 - count));
    assert.ok(game.record.name);
  }
});

const pushers = {
  keys: (down, action) => key(down ? "keydown" : "keyup", { place: "Space", down: "ArrowDown", up: "ArrowUp" }[action]),
  pad: (down, action) => (pads[0].buttons[{ place: 0, down: 13, up: 12 }[action]].pressed = down),
};
for (const [device, push] of Object.entries(pushers))
  for (const place of [...ended, "dead"])
    test(`the ${device} can start again after being ${place}, and keep a copy first`, () => {
      const { game, tick, events } = setUp(4, place);
      pads = device === "pad" ? [createPad()] : [];
      const tap = (action) => (push(true, action), tick(), tick(), push(false, action), tick(), tick());
      const until = (done) => {
        for (let i = 0; !done(); i++) assert.ok(i < 60 * 30, `stuck in ${game.mode}`), tick();
      };
      if (place !== "dead") {
        tap("place");
        assert.equal(game.mode, place, "the ending can't be skipped");
        until(() => game.settled);
        tap("place");
      }
      assert.equal(game.mode, place === "dead" ? "dead" : "won");
      until(() => game.modeTicks > 60);
      tap("down"), tap("place");
      assert.equal(events.filter(({ type }) => type === "keep").length, 1);
      assert.notEqual(game.mode, "title");
      tap("up"), tap("place");
      assert.equal(game.mode, "title");
      assert.deepEqual([game.tier, game.level, game.record, game.shows.length, game.defs[1].name], [1, 1, null, 0, "The Mower"]);
      tap("place");
      assert.equal(game.mode, "drive");
      pads = [];
    });

test("tapping through an ending leaves you at the report, and one press after that starts again", () => {
  for (const place of [...ended, "dead"]) {
    const { game, tick } = setUp(4, place);
    for (let i = 0; i < 60 * 30; i++) {
      if (i % 12 === 0) key("keydown", "Space");
      if (i % 12 === 3) key("keyup", "Space");
      tick();
    }
    assert.equal(game.mode, place === "dead" ? "dead" : "won");
    for (let i = 0; i < 60; i++) tick();
    key("keydown", "Space");
    assert.equal(game.mode, "title");
  }
});

test("a click turns the page", () => {
  for (const place of ended) {
    const { game, tick } = setUp(4, place);
    while (!game.settled) tick();
    point("pointerdown", 10, 10);
    assert.equal(game.mode, "won");
  }
});

test("a press on the last screen gets an answer, and steering doesn't", () => {
  const { game, tick, events } = setUp(5, "review");
  const refused = () => events.splice(0).filter(({ type }) => type === "refused").length;
  tick();
  events.length = 0;
  for (const action of ["place", "back", "factory"]) {
    game.press(action), game.release(action), tick();
    assert.equal(refused(), 1, action);
  }
  for (const action of ["left", "right", "up", "down"]) game.press(action), tick(), game.release(action), tick();
  assert.equal(refused(), 0, "that's the wheel");
  while (game.mode === "review" && game.review.taken === null) tick();
  events.length = 0;
  game.press("place"), tick();
  assert.equal(refused(), 0, "it has chosen by now");
});
