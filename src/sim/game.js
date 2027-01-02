// One run of the game. Nothing here touches the browser: the view, the harness
// and the bots all drive it through press, release, steer and tick.
import { CREATURES } from "../data/creatures.js";
import { CARD_PARTS, CORES, EARNED_PARTS, LAYERS, PARTS } from "../data/parts.js";
import { RIVALS } from "../data/rivals.js";
import { STARTS } from "../data/starts.js";
import { ACQUIRED, BANS, CRATE, DOCK, FOLD_SCALE, FOLD_TICKS, GRID, GROWTH, HULL, IMPATIENCE, LEVELS, MEND, MOWN_GROWTH, NOTICE, PASSED, PAYOUT, POST, REVIEW, ROOTS, SCORES, SHOT, SURGE, TICK, WINTER } from "../data/tuning.js";
import { createRng } from "./rng.js";
import { Ground, BARE, GRASS, FLOWER, BUSH, FENCE, ROOT, WATER } from "./ground.js";
import { Factory, createDef, feedSteadily, ration, at, survey } from "./factory.js";
import { Builder } from "./builder.js";
import { describe, peel, raw } from "./product.js";
import { change, isEdible, isFood, isHidden, isTarget, runSpawns, stepBolts, stepCreatures, near, spawn } from "./creatures.js";
import { shoot, stepPatches, stepShops, stepShots, stepWells } from "./shots.js";
import { River, share } from "./river.js";
import { Review } from "./review.js";
import { admit, guestOf, isGuest, pack, revive } from "./company.js";
import { allowance, blankProgress, choices, earn, keep } from "./progress.js";
import { build, roam } from "./bots.js";

const STEER = { up: [0, -1], right: [1, 0], down: [0, 1], left: [-1, 0] };
const DIRECTION = { up: 0, right: 1, down: 2, left: 3 };
const CRUMB_GROWTH = 1.4;
const LAST_CLASS = Object.keys(GROWTH).length;
const PARENTS = { 2: "Parent Company", 3: "The Conglomerate" };

export class Game {
  // `progress` is what earlier runs left behind, as plain data. With none, this is a first run.
  constructor(seed = 1, progress = blankProgress()) {
    this.progress = progress;
    this.reset(seed);
  }

  reset(seed) {
    this.seed = seed;
    this.rng = createRng(seed);
    this.mode = "title";
    this.modeTicks = 0;
    this.tick = 0;
    this.nextId = 1;
    this.tier = 1;
    this.level = 1;
    this.growth = 0;
    this.levelled = 0; // when this level began, in ticks at the wheel
    this.glue = MEND.saved; // how much of the hull could be mended right now
    this.payable = PAYOUT.saved; // and how much of a level the shareholders could pay for
    this.hp = HULL.hp;
    this.held = new Set();
    this.stick = { x: 0, y: 0 };
    this.creatures = [];
    this.shots = [];
    this.patches = [];
    this.shops = [];
    this.wells = []; // where everything nearby is being dragged to
    this.goods = [];
    this.bolts = [];
    this.bulk = []; // creatures too big for the buckets
    this.river = null;
    this.roots = new Map(); // cells that roots have taken, and when each will ripen
    this.spawnClock = {};
    this.meal = { F: 0, P: 0, S: 0 };
    this.docks = {};
    this.posts = {};
    this.posted = 0;
    this.sold = []; // what has left by which side in the last minute
    this.tapped = 0;
    this.merging = false;
    this.push = null; // a shove that wears off
    this.mercy = 0;
    this.offer = null;
    this.hash = new Map();
    this.cards = [];
    this.fresh = []; // the cards nobody here has seen before
    this.bans = allowance(this.progress); // offers that can still be turned down for good
    this.banned = new Set();
    this.struck = null; // the one that's being stamped
    this.gained = []; // what this run has earned for the next ones
    this.frost = 0; // how much the winter sale has in stock
    this.thaw = 0; // and when the next one may begin
    this.menu = 0;
    this.news = [];
    this.stats = blankStats();
    this.review = null; // the level-up screen that isn't yours
    this.record = null; // what the closing report is about, once the run is over
    this.shows = []; // the factories in it, one of each, still running
    this.events = [];
    this.log = [];

    this.ground = new Ground(1, seed);
    this.ground.fence();
    const middle = this.ground.size / 2;
    this.player = { x: middle, y: middle, a: -Math.PI / 2, v: 0 };
    this.ground.clear(middle, middle, 2.6);
    this.ground.dirty = [];

    this.begin(this.progress.start);
    this.pool = {};
    this.guest = null; // a company from an earlier run that's on offer, or has been taken on
    this.seated = false; // whether it has
    this.builder = null;
    this.env = {
      dock: (side, lane, product) => this.fire(side, lane, product),
      mail: (side, product) => this.post(side, product),
      sink: (kind, product) => this.cashIn(kind, product),
      back: (product, cell) => this.goBack(this.factory, product, cell),
      spill: (product) => {
        this.stats.spilledMass += product.mass;
        this.emit("spill", { product });
      },
    };
  }

  // What you set out with.
  begin(start) {
    if (!choices(this.progress).includes(start)) start = "mower";
    this.start = start;
    this.defs = { 1: starterFactory("1", STARTS[start].name, 1, start === "used" ? this.progress.floor : plan(STARTS[start].floor)) };
    this.topId = "1";
    this.factory = new Factory(this.defs, this.topId);
  }

  // For the next runs, and some of it for this one.
  earn(...names) {
    const [progress, news] = earn(this.progress, names);
    if (!news.length) return;
    this.progress = progress;
    this.gained.push(...news);
  }

  emit(type, data = {}) {
    const event = { type, tick: this.tick, ...data };
    this.events.push(event);
    if (["open", "fire", "mow", "swallow", "trial", "spill", "gather", "mend", "dividend", "ponder", "double", "chill"].includes(type)) return;
    this.log.push(event);
    if (this.log.length > 30) this.log.shift();
  }

  setMode(mode) {
    this.came = this.mode; // the last screen
    this.mode = mode;
    this.modeTicks = 0;
    if (mode === "won" || mode === "dead") this.menu = this.tapped = 0;
    this.held.clear();
    this.stick = { x: 0, y: 0 };
    this.emit("mode", { mode });
  }

  // Sizes

  get scale() {
    return 1 + HULL.growth * (this.level - 1);
  }
  get half() {
    return HULL.half * this.scale;
  }
  get mouth() {
    return HULL.mouth + HULL.mouthGrowth * (this.level - 1);
  }
  get need() {
    return GROWTH[this.tier][this.level];
  }

  // Whether the harvester answers to you. It does on the last screen too, where nothing else will.
  get driving() {
    return ["drive", "noticed", "review", "passed"].includes(this.mode);
  }

  // Input. Every device ends up here.

  steer(x, y) {
    if (this.driving) this.stick = { x, y };
  }

  press(action) {
    if (this.mode === "drive") {
      if (STEER[action]) this.held.add(action);
      else if (action === "factory") this.openFactory();
      // Someone backing out of three factories presses it once too often.
      else if (action === "back" && !(this.came === "build" && this.modeTicks < 30)) this.setMode("paused"), (this.menu = 0), (this.sure = false);
      return;
    }
    // Something else has the cursor. You have the wheel.
    if (this.driving && STEER[action]) return void this.held.add(action);
    if (this.mode === "review") return void (this.review.taken === null && this.emit("refused"));
    if (this.mode === "picked" || this.mode === "passed") {
      if (action === "place" && this.settled) this.setMode("won");
      return;
    }
    if (this.mode === "title") {
      const all = choices(this.progress);
      const way = { left: -1, right: 1 }[action];
      if (way && all.length > 1) {
        this.begin(all[(all.indexOf(this.start) + way + all.length) % all.length]);
        this.progress = { ...this.progress, start: this.start };
        this.emit("begin", { start: this.start });
      }
      if (action === "place" || action === "factory") this.setMode("drive");
      return;
    }
    if (this.mode === "pick") {
      if (action === "left") this.menu = (this.menu + this.cards.length - 1) % this.cards.length;
      else if (action === "right") this.menu = (this.menu + 1) % this.cards.length;
      else if (action === "place") this.choose(this.menu);
      else if (action === "remove") this.ban(this.menu);
      return;
    }
    if (this.mode === "paused") {
      if (action === "up" || action === "down") (this.menu = 1 - this.menu), (this.sure = false);
      else if (action === "back") this.setMode("drive");
      else if (action === "place" && this.menu === 0) this.setMode("drive");
      else if (action === "place") this.sure ? this.reset(this.rng.int(1e9)) : (this.sure = true); // a whole run is worth asking twice
      return;
    }
    if (this.mode === "dead" || this.mode === "won") {
      // Someone tapping through the ending isn't asking for the report to be thrown away. It waits for a press on its own.
      const rested = this.modeTicks - this.tapped > 50;
      this.tapped = this.modeTicks;
      if (STEER[action]) (this.menu = 1 - this.menu), (this.tapped = -Infinity);
      else if (action === "place" && rested && this.modeTicks > 50) this.menu ? this.emit("keep") : this.reset(this.rng.int(1e9));
      return;
    }
    if (this.mode === "build") {
      const { builder } = this;
      if (action in DIRECTION) builder.move(DIRECTION[action]);
      else if (action === "place") builder.press();
      else if (action === "remove") builder.remove();
      else if (action === "rotate") builder.rotate();
      else if (action === "next") builder.cycle(1);
      else if (action === "prev") builder.cycle(-1);
      else if (action === "back") builder.leave() || this.decline() || this.resume();
      else if (action === "factory") this.resume();
    }
  }

  release(action) {
    this.held.delete(action);
    if (this.mode === "build" && action === "place") this.builder.release();
  }

  // Factory and cards

  // A machine you haven't put down yet can go back for another look at the offers.
  get returnable() {
    return this.mode === "build" && this.pool[this.offer] > 0;
  }

  decline() {
    if (!this.returnable) return false;
    this.pool[this.offer]--;
    if (guestOf(this.offer)) this.seated = false;
    this.stats.picks.pop();
    this.stats.offers.pop();
    this.setMode("pick");
    this.menu = this.cards.indexOf(this.offer);
    this.offer = null;
    return true;
  }

  openFactory(hand = "belt") {
    this.setMode("build");
    this.builder = new Builder(this.defs, this.topId, this.pool, EARNED_PARTS.filter((part) => this.progress.parts.includes(part)));
    this.builder.hold(hand);
    if (hand !== "belt") {
      const spot = this.builder.suggest(hand);
      if (spot !== undefined) this.builder.setCursor(spot % GRID, Math.floor(spot / GRID));
    }
    // A spare copy, just as full as the real one and fed a steady diet, so you can watch a line
    // work before you rely on it.
    this.trial = this.factory.twin();
    this.trialEnv = {
      dock: (side, lane, product) => (this.emit("trial", { side, lane, product }), true),
      mail: (side, product) => (this.emit("trial", { side: side || 2, lane: this.posted++ % GRID, product, posted: true }), true),
      sink: () => true,
      back: (product, cell) => this.goBack(this.trial, product, cell),
      spill() {},
    };
  }

  // The further in you go, the slower everything outside gets, so the floor you're
  // standing on always runs at a pace you can follow.
  runTrial() {
    const { modeTicks, trial, trialEnv } = this;
    for (const tile of this.slowed || []) tile.slowed = false;
    const floors = [trial];
    const envs = [trialEnv];
    this.slowed = [];
    for (const index of this.builder.trail) {
      const tile = floors.at(-1).cells[index];
      if (!tile?.nested) break;
      tile.slowed = true;
      this.slowed.push(tile);
      envs.push(floors.at(-1).doors(tile, envs.at(-1)));
      floors.push(tile.nested);
    }
    for (let i = floors.length - 1; i >= 0; i--) {
      if (modeTicks % CRATE ** (floors.length - 1 - i)) return;
      if (!i) feedSteadily(trial, trialEnv);
      floors[i].tick(envs[i]);
    }
  }

  resume() {
    this.builder.drag = null;
    this.offer = null;
    if (this.builder.edits) this.sold = []; // a different factory from here on
    // The warnings were out of sight, so what's on its way takes a moment longer to land.
    for (const bolt of this.bolts) bolt.t = Math.max(bolt.t, Math.min(bolt.whole, 0.7));
    for (const creature of this.creatures) if (creature.state === "windup" && ["burrow", "hill"].includes(creature.kind.ai)) creature.t = Math.max(creature.t, 0.7);
    this.setMode("drive");
  }

  // Whether a part can turn up in this run.
  known(part) {
    const { from = 1, rival } = PARTS[part];
    return from <= this.tier && (!rival || this.progress.parts.includes(part)) && !this.banned.has(part);
  }

  deal() {
    const known = (part) => this.known(part);
    const deck = CARD_PARTS.filter(known);
    const franchise = `sub:${this.tier - 1}`;
    this.cards = [];
    this.struck = null;
    // From the second size class on, one card may be a copy of something you folded.
    if (this.tier > 1 && this.rng.next() < 0.55 && !this.banned.has(franchise)) this.cards.push(franchise);
    while (this.cards.length < 3) {
      const part = this.rng.weighted(deck, this.odds());
      deck.splice(deck.indexOf(part), 1);
      this.cards.push(part);
    }
    // The first card is always something you'll see in the air.
    if (!this.cards.some((part) => LAYERS[part])) this.cards[2] = this.rng.pick(Object.keys(LAYERS).filter(known));
    this.invite();
    this.introduce();
    this.menu = 0;
  }

  // Winning more machines must not make the one that mends you rarer, or every win would make the next run harder.
  odds() {
    const known = CARD_PARTS.filter((part) => this.known(part));
    const weigh = (parts) => parts.reduce((sum, part) => sum + PARTS[part].weight, 0);
    const crowd = weigh(known) / weigh(known.filter((part) => !PARTS[part].rival));
    return (part) => PARTS[part].weight * (PARTS[part].share === "repair" ? crowd : 1);
  }

  // Whatever you've won turns up early in the next run, one at a time, so you don't have to wait to see what it is.
  introduce() {
    const { parts, shown } = this.progress;
    const unseen = (part) => PARTS[part]?.rival && parts.includes(part) && !shown.includes(part);
    const next = this.level > 2 && !this.cards.some(unseen) && parts.find((part) => unseen(part) && this.known(part));
    if (next) {
      let spot = this.rng.int(this.cards.length);
      if (this.cards[spot] === "repair") spot = (spot + 1) % this.cards.length;
      if (!LAYERS[next] && !this.cards.some((card, i) => i !== spot && LAYERS[card])) spot = (spot + 1) % this.cards.length;
      this.cards[spot] = next;
    }
    this.fresh = this.cards.filter(unseen);
    if (this.fresh.length) this.progress = { ...this.progress, shown: [...shown, ...this.fresh] };
  }

  // Turned down for the rest of the run. Something else takes its place once the stamp has dried.
  ban(index) {
    const part = this.cards[index];
    if (this.mode !== "pick" || this.struck || !part) return;
    if (!this.bans) return this.emit("unable");
    this.bans--;
    this.banned.add(part);
    this.menu = index;
    this.struck = { index, part, at: this.modeTicks };
    this.stats.bans.push(part);
    this.emit("banned", { part });
  }

  replace() {
    const { index } = this.struck;
    this.struck = null;
    const others = this.cards.filter((_, i) => i !== index);
    const flies = (part) => LAYERS[part];
    const deck = CARD_PARTS.filter((part) => this.known(part) && !others.includes(part) && (others.some(flies) || flies(part)));
    const part = this.rng.weighted(deck, this.odds());
    this.cards = this.cards.map((card, i) => (i === index ? part : card));
    this.emit("dealt", { part });
  }

  // What you were last time applies for a place in what you are now: the newest company first, and one from longer ago
  // in each size class after that. There's room for one. It stands where you stood on somebody else's screen.
  invite() {
    const { companies } = this.progress;
    if (!companies.length || this.seated || this.level !== 2 || this.banned.has("sub:g0")) return;
    this.guest = companies[Math.min(this.tier, companies.length) - 1];
    const { place } = this.guest;
    const flies = (part) => Boolean(LAYERS[part]);
    const spot = this.cards.some((part, i) => i !== place && flies(part)) ? place : this.cards.findIndex((part) => !flies(part));
    this.cards[spot] = `sub:${admit(this.defs, this.guest)}`;
  }

  choose(index) {
    const part = this.cards[index];
    if (this.mode !== "pick" || !part || this.struck) return;
    this.pool[part] = (this.pool[part] || 0) + 1;
    if (guestOf(part)) this.employ(part);
    this.stats.picks.push(part);
    this.stats.offers.push({ tier: this.tier, part, passed: this.cards.filter((card) => card !== part) });
    this.emit("chosen", { part });
    this.offer = part;
    this.openFactory(part);
  }

  // One more desk in the office, and everything that was on its belts.
  employ(card) {
    const { guests } = this.factory;
    for (const id in guests) delete guests[id]; // whoever was turned down before
    guests[guestOf(card)] = revive(this.defs, this.guest, guests);
    this.seated = true;
  }

  // Seconds at the wheel since this level began.
  get since() {
    return (this.stats.ticks - this.levelled) / 60;
  }

  // 1 at first, and rising once a level has gone on too long.
  get impatience() {
    return 1 + Math.max(0, this.since - IMPATIENCE.after) / IMPATIENCE.double;
  }

  grow(amount) {
    const { slow, warm } = IMPATIENCE;
    const early = this.tier === 1 ? 1 : Math.min(1, slow + ((1 - slow) * this.since) / warm);
    this.growth += amount * this.impatience * early;
  }

  levelUp() {
    if (this.level === LEVELS) return this.fold();
    this.growth -= this.need;
    this.levelled = this.stats.ticks;
    this.level++;
    const now = this.tier * (LEVELS + 1) + this.level;
    this.news = Object.values(CREATURES)
      .filter((kind) => !kind.boss && !kind.wave && kind.edible[0] * (LEVELS + 1) + kind.edible[1] === now)
      .map((kind) => kind.name);
    if (this.level === this.ground.info.bushLevel) this.news.push(this.ground.info.flora[2]);
    this.deal();
    this.emit("level", { tier: this.tier, level: this.level, news: this.news });
    this.setMode("pick");
  }

  // The running factory becomes one tile of the next one, and the world gets smaller.
  fold() {
    this.growth = this.need === Infinity ? 0 : Math.max(0, this.growth - this.need);
    this.merging = false;
    this.levelled = this.stats.ticks;
    const inside = this.topId;
    this.defs[inside].name = this.companyName();
    const id = String(this.tier + 1);
    const def = createDef(id, PARENTS[id], this.tier + 1);
    const lay = (x, y, d) => (def.cells[at(x, y)] = { part: "belt", d });
    lay(0, 0, 1), lay(1, 0, 1), lay(4, 0, 3), lay(3, 0, 3), lay(2, 0, 2), lay(2, 1, 2);
    lay(1, 2, 3), lay(0, 2, 3), lay(3, 2, 1), lay(4, 2, 1), lay(2, 3, 2), lay(2, 4, 2);
    def.cells[at(2, 2)] = { part: "sub", d: 0, sub: inside };
    this.defs[id] = def;
    this.topId = id;
    const old = this.factory;
    this.factory = new Factory(this.defs, id, { guests: old.guests });
    this.factory.cells[at(2, 2)].nested = old;

    const from = this.ground;
    this.stats.bare = from.bareShare();
    this.ground = from.widen(this.seed + this.tier);
    const move = (thing) => {
      thing.x = this.ground.origin + thing.x / FOLD_SCALE;
      thing.y = this.ground.origin + thing.y / FOLD_SCALE;
    };
    move(this.player);
    for (const creature of this.creatures) {
      move(creature);
      creature.r /= FOLD_SCALE;
      creature.shrink *= FOLD_SCALE;
      creature.frozen = creature.lift = 0;
      creature.state = "walk";
      creature.boss = false;
    }
    this.goods.forEach(move);
    this.goods.forEach((good) => (good.crumb = true));
    this.shots = [];
    this.patches = [];
    this.shops = [];
    this.wells = [];
    this.bolts = [];
    this.tier++;
    this.earn(this.tier === 2 ? "sort" : "edger");
    this.level = 1;
    this.hp = HULL.hp;
    this.meal = { F: 0, P: 0, S: 0 };
    this.docks = {};
    this.posts = {};
    this.spawnClock = {};
    if (this.tier === LAST_CLASS) this.river = new River(this);
    this.news = Object.values(CREATURES)
      .filter((kind) => !kind.boss && kind.edible[0] === this.tier && kind.edible[1] === 1 && kind.home < this.tier)
      .map((kind) => kind.name);
    this.emit("fold", { tier: this.tier, name: this.defs[inside].name });
    this.setMode("folding");
  }

  // The river is gone, and for a moment nothing happens.
  notice() {
    this.creatures = this.creatures.filter(({ kind }) => !kind.wave);
    this.bolts = [];
    this.defs[this.topId].name = this.companyName();
    this.setMode("noticed");
  }

  // Your card: what has really been leaving by each side, most of the time.
  pitch() {
    const goods = new Map();
    for (const side of [3, 1, 2]) {
      const count = new Map();
      for (const each of this.sold) if (each.side === side) count.set(each.product, (count.get(each.product) || 0) + 1);
      const names = new Map();
      for (const [product, n] of count) {
        const name = describe(product, 2, true);
        names.set(name, (names.get(name) || 0) + n);
      }
      const [best] = [...names].sort((a, b) => b[1] - a[1]);
      if (best) goods.set(best[0], [...(goods.get(best[0]) || []), side]);
    }
    return { goods: [...goods].map(([name, sides]) => ({ name, sides })), mends: this.review.mends, inside: this.generations().length };
  }

  // Whatever it chose, that was the run.
  conclude() {
    const { you, cards, taken } = this.review;
    if (taken === you) return this.acquire();
    this.close("passed", cards[taken]);
    this.setMode("passed");
  }

  // A fold, seen from inside the tile. The one doing the folding is on level 2, on a lawn of its
  // own, and you've gone where a first machine always goes.
  acquire() {
    const mine = this.factory;
    this.progress = keep(this.progress, pack(mine, { place: this.review.you }));
    this.close("picked");
    this.stats = blankStats();
    const id = String(this.tier + 1);
    this.defs[id] = starterFactory(id, "", this.tier + 1);
    const seat = at(2, 1);
    this.defs[id].cells[seat] = { part: "sub", d: 0, sub: this.topId };
    this.topId = id;
    this.factory = new Factory(this.defs, id);
    this.seat = this.factory.cells[seat];
    this.seat.nested = mine;
    this.tier = 1;
    this.level = 2;
    this.growth = 0;
    this.hp = HULL.hp;
    Object.assign(this, { creatures: [], shots: [], patches: [], shops: [], wells: [], goods: [], bolts: [], bulk: [], river: null, roots: new Map(), spawnClock: {}, docks: {}, posts: {}, push: null });
    this.meal = { F: 0, P: 0, S: 0 };
    this.ground = new Ground(1, this.seed + 77);
    this.ground.fence();
    const middle = this.ground.size / 2;
    this.player = { x: middle, y: middle, a: -Math.PI / 2, v: 0 };
    this.ground.clear(middle, middle, 2.6);
    this.setMode("picked");
    // What it has mown so far.
    for (let i = 0; i < 60 * 14; i++) {
      if (i % 8 === 0) this.stick = roam(this, this.rng);
      this.drive();
      this.mow(true);
    }
    this.stick = { x: 0, y: 0 };
    Object.assign(this.player, { v: 0, a: -Math.PI / 2 });
    this.emit("acquired", { name: this.record.name });
  }

  // Its run goes on, and so does yours. At first everything out there is as slow to you as the
  // outside always was from an inner floor. Then the view pulls out, and it's you that's quick.
  own() {
    const { modeTicks, factory, seat, env } = this;
    seat.slowed = modeTicks < ACQUIRED.still;
    if (seat.slowed) {
      seat.nested.tick(factory.doors(seat, env));
      if (modeTicks % CRATE) return;
    } else {
      if (modeTicks % 8 === 0) this.stick = roam(this, this.rng);
      this.tick++;
      this.drive();
      this.mow(true);
      runSpawns(this);
      stepCreatures(this);
      this.goods = [];
      stepShots(this);
      stepShops(this);
      stepWells(this);
      stepPatches(this);
      // Past the fence there's only paper.
      this.shots = this.shots.filter(({ x, y }) => this.ground.at(x, y) >= 0);
    }
    feedSteadily(factory, env);
    factory.tick(env);
  }

  // Whether an ending has been seen out and is waiting for you to turn the page.
  get settled() {
    return (this.mode === "picked" && this.modeTicks >= ACQUIRED.out) || (this.mode === "passed" && this.modeTicks >= PASSED);
  }

  // Whoever lost to the one that was picked, you aside, is for sale.
  leavings(chosen) {
    return (this.review?.cards || []).filter((card) => RIVALS[card] && card !== chosen).map((card) => RIVALS[card].part);
  }

  // Everything the closing report needs, before anything else can change it.
  close(ending, chosen = null) {
    const { stats, topId, tier, level, factory } = this;
    stats.bare = this.ground.bareShare();
    const floor = strip(this.defs);
    if (floor) this.progress = { ...this.progress, floor };
    this.earn(...(floor ? ["used"] : []), ...this.leavings(chosen));
    this.record = { ending, chosen, stats, topId, tier, level, name: this.defs[topId].name };
    // One of each factory in the layout, outermost first, with the goods that were in it.
    const found = new Map();
    const visit = (each) => {
      const seen = found.get(each.defId);
      if (!seen || (seen.factory.copy && !each.copy)) found.set(each.defId, { factory: each.twin(), copies: seen?.copies || 0, out: [] });
      found.get(each.defId).copies++;
      for (const cell of each.cells) if (cell?.nested && !isGuest(cell.nested.def)) visit(cell.nested);
    };
    visit(factory);
    this.shows = [...found.values()].sort((a, b) => b.factory.def.tier - a.factory.def.tier);
    for (const show of this.shows) {
      const out = (side, lane, product) => show.out.push({ side, lane, product, age: 0 }) > 0;
      show.env = { dock: out, mail: (side, product) => out(side || 2, 2 + (show.out.length % 3), product), sink: () => true, spill() {} };
    }
  }

  // Nothing you build stops running, not even in a report. Each factory at its own floor's pace.
  runShows() {
    for (const { factory, env, out } of this.shows) {
      feedSteadily(factory, env);
      factory.tick(env);
      for (const each of out) each.age++;
      while (out[0]?.age > 24) out.shift();
    }
  }

  companyName() {
    // Named after the most valuable thing it makes today, not what it started out making.
    const sold = survey(this.defs, this.topId, 10).fired.flatMap((side) => side || []);
    const [best] = sold.sort((a, b) => b.product.price * b.rate - a.product.price * a.rate);
    const { ops, heart } = best ? peel(best.product) : { ops: [], heart: raw("F") };
    const first = ops.length ? LAYERS[ops[0]].adjective : "Plain";
    const taken = Object.values(this.defs).filter((def) => !isGuest(def)).map(({ name }) => name);
    const endings = ["Holdings", "& Sons", "Group", "Partners", "Solutions"].filter((ending) => !taken.some((name) => name.endsWith(ending)));
    return `${first} ${heart.kind ? CORES[heart.kind].name : "Goods"} ${this.rng.pick(endings)}`;
  }

  // Things the factory does to the outside world

  fire(side, lane, product) {
    const key = side * 10 + lane;
    if (this.tick < (this.docks[key] || 0) || !this.launch(side, lane, product, DOCK.range)) return false;
    this.docks[key] = this.tick + DOCK.cooldown;
    return true;
  }

  // A copy goes in at the front again. `cell` is where on the hull it comes from.
  goBack(factory, product, cell) {
    if (!factory.takesBack(product)) return false;
    this.emit("returned", { x: cell.x, y: cell.y, product });
    return true;
  }

  // Direct mail leaves by any hatch on its side, whichever factory it was posted in. The front is still for eating.
  post(side, product) {
    side ||= 2;
    if (this.tick < (this.posts[side] || 0) || !this.launch(side, this.posted % GRID, product, POST.range, POST.reach)) return false;
    this.posts[side] = this.tick + POST.every;
    this.posted++;
    return true;
  }

  launch(side, lane, product, range, reach = 1) {
    const { player, half } = this;
    const facing = player.a + side * (Math.PI / 2);
    const target = this.targetFor(side, facing, range);
    // On show, there's nothing to aim at and no reason to stop.
    const parade = !target && (this.mode === "review" || this.mode === "picked");
    if (!target && !parade) return false;
    // Where on the hull's edge this lane comes out, in the hull's own frame.
    const slide = ((lane + 0.5) / GRID - 0.5) * 1.72 * half;
    const [ahead, right] = side === 1 ? [-slide, half] : side === 3 ? [-slide, -half] : [-half, slide];
    const x = player.x + Math.cos(player.a) * ahead - Math.sin(player.a) * right;
    const y = player.y + Math.sin(player.a) * ahead + Math.cos(player.a) * right;
    shoot(this, product, x, y, parade ? facing + (lane - 2) * (side === 3 ? -0.12 : 0.12) : this.aim(target, x, y), { reach });
    if (this.mode === "review") this.review.ship(product.mass);
    const fired = (this.stats.fired[product.id] ??= { product, count: 0 });
    fired.count++;
    this.stats.shots++;
    this.sold.push({ side, product, tick: this.tick });
    while (this.sold[0].tick < this.tick - 3600) this.sold.shift();
    this.emit("fire", { side, lane, x, y, kind: product.kind, layers: product.layers, mass: product.mass });
    return true;
  }

  // Ahead of whatever is moving.
  aim(target, x, y) {
    const lead = Math.hypot(target.x - x, target.y - y) / SHOT.speed;
    const speed = target.state !== "walk" || target.frozen > 0 || target.flow ? 0 : target.kind.speed * (target.kind.wave ? 1 : 0.5);
    return Math.atan2(target.y + Math.sin(target.a) * speed * lead - y, target.x + Math.cos(target.a) * speed * lead - x);
  }

  targetFor(side, facing, range) {
    if (this.targetTick !== this.tick) {
      this.targetTick = this.tick;
      this.targets = {};
    }
    const key = side + range * 10;
    if (key in this.targets) return this.targets[key];
    const { player } = this;
    let best = null;
    let bestFar = range + this.half;
    for (const creature of near(this, player.x, player.y, bestFar)) {
      if (!isTarget(this, creature) || !creature.kind.damage) continue;
      const dx = creature.x - player.x;
      const dy = creature.y - player.y;
      const gap = Math.hypot(dx, dy);
      const wide = creature.boss || creature.kind.bulk;
      // Anything that's coming for you matters more than weather or water.
      const far = gap - (creature.kind.bulk ? creature.r : 0) + (creature.flow ? 4 : creature.boss && !isEdible(this, creature) ? 5 : 0);
      if (far >= bestFar) continue;
      const off = Math.atan2(dy, dx) - facing;
      // The weather is so big that some of it is nearly always to one side, even when you drive straight at it.
      const width = !wide ? 0 : gap <= creature.r ? Math.PI : Math.asin(creature.r / gap);
      if (Math.abs(Math.atan2(Math.sin(off), Math.cos(off))) > DOCK.arc + width) continue;
      [best, bestFar] = [creature, far];
    }
    return (this.targets[key] = best);
  }

  // Goods made at any depth count in the units of the hull we're driving.
  worth(kind, price) {
    const share = price * 4 ** (1 - this.tier);
    return kind === "repair" ? share * SCORES.heal * (this.tier > 1 ? 1.6 : 1) : share * SCORES.dividend;
  }

  cashIn(kind, product) {
    const value = product.price;
    if (kind === "repair") {
      if (this.hp >= HULL.hp || this.glue <= 0) return false;
      const mended = Math.min(HULL.hp - this.hp, this.worth(kind, value), this.glue);
      this.hp += mended;
      this.glue -= mended;
      this.emit("mend", { amount: mended });
      return true;
    }
    if (kind === "winter") {
      if (this.tick < this.thaw) return false;
      this.frost += value * 4 ** (1 - this.tier);
      if (this.frost >= WINTER.full) this.winter();
      else this.emit("chill");
      return true;
    }
    if (this.need === Infinity) return false; // nothing left to grow into
    // Past the limit it still takes what's stuck, so nothing jams. It just doesn't pay.
    const paid = Math.min(this.worth(kind, value), this.need * this.payable);
    this.payable -= paid / this.need;
    if (paid) this.grow(paid);
    this.emit("dividend", { amount: value });
    return true;
  }

  // How close to all it can do a winter sale is, on so much a second.
  cold(rate) {
    return Math.min(1, (rate * 4 ** (1 - this.tier) * WINTER.every) / WINTER.full);
  }

  // Everything outside. What ends a size class is too big to freeze, but the cold slows it down.
  winter() {
    this.frost = 0;
    this.thaw = this.tick + WINTER.every * 60;
    const { x, y } = this.player;
    for (const creature of this.creatures) {
      if (isHidden(creature) || isFood(this, creature) || Math.hypot(creature.x - x, creature.y - y) > WINTER.reach + creature.r) continue;
      if (creature.boss) {
        creature.slow = Math.max(creature.slow, WINTER.slow);
        continue;
      }
      creature.frozen = Math.max(creature.frozen, WINTER.seconds);
      creature.lift = 0;
    }
    // A river too, and what's frozen can be eaten like anything else.
    for (const node of this.river?.nodes || []) {
      if (node === this.river.end || node.state === "dry" || Math.hypot(node.x - x, node.y - y) > WINTER.reach) continue;
      node.frozen = Math.max(node.frozen, WINTER.seconds);
    }
    this.emit("winter", { x, y });
  }

  // Eating

  swallow(kind, amount) {
    this.meal[kind] += amount;
    while (this.meal[kind] >= 1) {
      this.meal[kind]--;
      this.stomach(ration(new Array(4).fill(kind), this.factory.def.tier), CORES[kind].price * MOWN_GROWTH);
    }
  }

  stomach(product, growth) {
    this.factory.feed(product, this.env);
    this.stats.swallowedMass += product.mass;
    this.grow(growth);
    this.emit("swallow", { kind: product.kind });
  }

  eat(creature) {
    creature.gone = true;
    const { kind } = creature;
    this.stats.eaten[kind.name] = (this.stats.eaten[kind.name] || 0) + 1;
    this.emit("eat", { name: kind.name, x: creature.x, y: creature.y, r: creature.r, frozen: creature.frozen > 0 });
    if (kind.home < this.tier) {
      const share = this.crumb(kind);
      for (const core of kind.pack) this.swallow(core, share), this.grow(CORES[core].price * share * CRUMB_GROWTH);
    } else for (const [product, growth] of this.contents(kind)) this.stomach(product, growth);
    if (creature.boss) this.merging = true; // once this tick is over
    // That was a good stretch of river, all in one lump.
    if (kind.wave) for (let i = 0; i < SURGE.worth && this.river.nodes.length; i++) this.river.drink(this);
  }

  // How much of a mouthful each thing in a smaller class's animal comes to.
  crumb(kind) {
    return (kind.crates || 1) * 4 ** (1 - this.tier);
  }

  // A frozen stretch of river, taken like any other frozen food. The rest closes over the gap.
  sip(node) {
    node.frozen = node.hp = 0;
    node.state = "dry";
    this.emit("eat", { name: node.kind.name, x: node.x, y: node.y, r: node.r, frozen: true });
    for (const [product, growth] of this.contents(node.kind)) this.stomach(product, growth);
  }

  // The river goes down from the wet end to the spring, and then there's nothing left to eat.
  drank(node, left) {
    this.emit("drink", { x: node.x, y: node.y, left });
    for (const [product, growth] of this.contents(node.kind)) this.stomach(product, growth);
    if (left) return;
    this.stats.eaten.River = 1;
    this.emit("won");
    this.notice();
  }

  // Some things take more than one mouthful.
  nibble(creature) {
    const { kind } = creature;
    creature.left = (creature.left ?? kind.helpings) - 1;
    if (!creature.left) return this.eat(creature);
    const away = Math.atan2(creature.y - this.player.y, creature.x - this.player.x);
    creature.kx = Math.cos(away) * 50;
    creature.ky = Math.sin(away) * 50;
    creature.bite = 1.4;
    creature.state = "walk";
    creature.t = 1.5;
    creature.hp = creature.full;
    creature.r = kind.r * (0.45 + (0.55 * creature.left) / kind.helpings);
    for (const [product, growth] of this.contents(kind).slice(0, 2)) this.stomach(product, growth);
    this.emit("bite", { name: kind.name, x: creature.x, y: creature.y, left: creature.left });
  }

  contents(kind) {
    if (this.tier === 1) return kind.pack.map((core) => [raw(core), CORES[core].price]);
    const growth = kind.pack.reduce((sum, core) => sum + CORES[core].price, 0) / 4;
    return new Array(kind.crates || 1).fill([ration(kind.pack, this.tier), growth * 1.4]);
  }

  damage(creature, amount, quiet = false) {
    if (creature.gone || creature.state === "flat") return;
    if (creature.state === "asleep") return this.wake(creature);
    creature.hp -= (creature.boss || creature.kind.wave) && this.level === LEVELS ? amount * this.impatience : amount;
    if (!quiet) creature.flash = 5;
    if (creature.hp > 0) return;
    if (creature.flow) {
      if (creature.state === "dry") return;
      creature.hp = 0;
      creature.low = true;
      if (this.river?.tame(creature)) return;
      creature.state = "dry";
      return this.emit("dry", { x: creature.x, y: creature.y });
    }
    if (creature.kind.wave) return this.river.flatten(this, creature);
    if (creature.boss && isEdible(this, creature)) {
      creature.state = "sunk";
      creature.t = 7;
      creature.hp = 0;
      return this.emit("sunk", { x: creature.x, y: creature.y });
    }
    if (creature.boss) {
      creature.state = "retreat";
      creature.t = 14;
      creature.hp = 1;
      this.emit("retreat", { x: creature.x, y: creature.y });
      return this.drop(creature);
    }
    if (creature.chewed && Math.hypot(creature.x - this.player.x, creature.y - this.player.y) < this.half + creature.r + 1.2) return this.eat(creature);
    creature.gone = true;
    this.emit("kill", { name: creature.kind.name, x: creature.x, y: creature.y, r: creature.r });
    this.drop(creature);
  }

  wake(creature) {
    change(creature, "waking", 1.5);
    this.emit("wake", { x: creature.x, y: creature.y, r: creature.r });
  }

  // Bare ground turns to root. It ripens into something living if nobody cuts it.
  takeRoot(px, py) {
    const { ground, roots } = this;
    const [x, y] = [Math.floor(px), Math.floor(py)];
    if (ground.get(x, y) !== BARE || roots.size >= ROOTS.most) return;
    ground.set(x, y, ROOT);
    roots.set(y * ground.size + x, this.tick + ROOTS.ripen * 60);
  }

  ripen() {
    const { ground, roots } = this;
    for (const [index, when] of roots) {
      if (when > this.tick) return; // they're in order of age
      roots.delete(index);
      if (ground.cells[index] === ROOT) ground.set(index % ground.size, Math.floor(index / ground.size), index % 7 < 2 ? BUSH : GRASS);
    }
  }

  drop(creature) {
    const crumb = creature.kind.home < this.tier;
    const contents = crumb ? creature.kind.pack.map((core) => [raw(core), 0]) : this.contents(creature.kind);
    contents.forEach(([product, growth], i) => {
      const angle = (i / contents.length) * Math.PI * 2 + creature.a;
      const far = contents.length > 1 ? creature.r * 0.8 : 0;
      this.goods.push({ id: this.nextId++, product, growth, x: creature.x + Math.cos(angle) * far, y: creature.y + Math.sin(angle) * far, t: 45, crumb, share: crumb ? this.crumb(creature.kind) : 1 });
    });
    if (this.goods.length > 160) this.goods.splice(0, this.goods.length - 160);
  }

  hurt(amount, by) {
    if (this.mode !== "drive" || this.tick < this.mercy) return;
    this.mercy = this.tick + HULL.mercy;
    this.hp -= amount;
    this.stats.hurt[by] = Math.round((this.stats.hurt[by] || 0) + amount);
    this.emit("hurt", { amount, by });
    if (this.hp > 0) return;
    this.hp = 0;
    this.killer = by;
    this.close("dead");
    this.emit("dead", { by });
    this.setMode("dead");
  }

  // One sixtieth of a second

  step() {
    this.modeTicks++;
    if (this.mode === "folding") {
      if (this.modeTicks >= FOLD_TICKS) this.openFactory();
      return;
    }
    if (this.mode === "build") return this.runTrial();
    if (this.mode === "pick" && this.struck && this.modeTicks - this.struck.at >= BANS.stamp) return this.replace();
    if (this.mode === "won" || this.mode === "dead") return this.runShows();
    if (this.mode === "picked") return this.own();
    if (!this.driving) return;
    const { mode } = this;
    this.tick++;
    this.stats.ticks++;
    this.glue = Math.min(MEND.saved, this.glue + MEND.most * TICK);
    this.payable = Math.min(PAYOUT.saved, this.payable + PAYOUT.most * TICK);
    this.drive();
    this.mow();
    this.gather();
    runSpawns(this);
    stepCreatures(this);
    if (this.mode !== mode) return;
    if (this.river) {
      this.ripen();
      this.river.step(this, this.level === LEVELS);
      if (this.mode !== mode) return;
    }
    stepShots(this);
    stepShops(this);
    stepWells(this);
    stepPatches(this);
    stepBolts(this);
    this.factory.tick(this.env);
    if (mode === "noticed" && this.modeTicks >= NOTICE) {
      this.review = new Review(this);
      this.earn("blower");
      this.setMode("review");
    } else if (mode === "review") {
      this.review.step(this);
      if (this.review.after >= REVIEW.after) this.conclude();
    }
    if (this.merging && this.mode === "drive") return this.fold();
    if (this.mode === "drive" && this.growth >= this.need) this.levelUp();
  }

  drive() {
    const { player } = this;
    let { x, y } = this.stick;
    for (const action of this.held) {
      x += STEER[action][0];
      y += STEER[action][1];
    }
    const push = Math.min(1, Math.hypot(x, y));
    let want = 0;
    if (push > 0.15) {
      const off = Math.atan2(y, x) - player.a;
      const turn = Math.atan2(Math.sin(off), Math.cos(off));
      const rate = HULL.turn * TICK;
      player.a += Math.max(-rate, Math.min(rate, turn));
      want = HULL.speed * push * Math.max(0.3, Math.cos(turn)) * this.footing();
    }
    const change = HULL.accel * TICK;
    player.v += Math.max(-change, Math.min(change, want - player.v));
    player.x += Math.cos(player.a) * player.v * TICK;
    player.y += Math.sin(player.a) * player.v * TICK;
    if (this.push) {
      player.x += this.push.x * TICK;
      player.y += this.push.y * TICK;
      this.push.x *= 0.93;
      this.push.y *= 0.93;
      if (Math.hypot(this.push.x, this.push.y) < 0.2) this.push = null;
    }
    const edge = this.half + 0.9;
    player.x = Math.max(edge, Math.min(this.ground.size - edge, player.x));
    player.y = Math.max(edge, Math.min(this.ground.size - edge, player.y));
  }

  // Roots hold on to whatever they're under, and take some chewing, until they're produce.
  footing() {
    if (!this.roots.size || isEdible(this, { kind: CREATURES.root })) return 1;
    const { player, half, ground } = this;
    const cos = Math.cos(player.a);
    const sin = Math.sin(player.a);
    let under = 0;
    for (const ahead of [-0.8, -0.2, 0.4]) for (const side of [-0.7, 0, 0.7]) if (ground.at(player.x + (cos * ahead - sin * side) * half, player.y + (sin * ahead + cos * side) * half) === ROOT) under++;
    this.gripped = under > 1;
    if (this.gripped) return ROOTS.grip;
    return this.tick < (this.chewing || 0) ? ROOTS.chewy : 1;
  }

  // `lightly` cuts without swallowing.
  mow(lightly = false) {
    const { player, ground, half, mouth } = this;
    const cos = Math.cos(player.a);
    const sin = Math.sin(player.a);
    const reach = half + 0.95;
    const cx = player.x + cos * (half + 0.35);
    const cy = player.y + sin * (half + 0.35);
    let cut = 0;
    for (let y = Math.floor(cy - reach); y <= cy + reach; y++) {
      for (let x = Math.floor(cx - reach); x <= cx + reach; x++) {
        const type = ground.get(x, y);
        if (type <= BARE || type === WATER) continue;
        const dx = x + 0.5 - player.x;
        const dy = y + 0.5 - player.y;
        const ahead = dx * cos + dy * sin;
        if (ahead < 0 || ahead > reach || Math.abs(dy * cos - dx * sin) > mouth) continue;
        if (type === BUSH && this.level < ground.info.bushLevel) continue;
        if (type === FENCE && this.tier === 1) continue;
        ground.set(x, y, BARE);
        cut++;
        if (lightly) continue;
        const { grass, flower, bush, root } = ground.info;
        if (type === ROOT) {
          this.chewing = this.tick + 8;
          this.roots.delete(y * ground.size + x);
          this.swallow("F", root);
          this.emit("uproot", { x: x + 0.5, y: y + 0.5 });
          continue;
        }
        if (type === FLOWER) this.swallow("S", flower);
        this.swallow("F", type === BUSH ? bush : grass);
        if (type === BUSH) this.emit("fell", { x: x + 0.5, y: y + 0.5 });
      }
    }
    if (cut) this.emit("mow", { cut, x: cx, y: cy });
  }

  gather() {
    const { player } = this;
    const reach = this.half + 0.7;
    for (const good of this.goods) {
      good.t -= TICK;
      const dx = player.x - good.x;
      const dy = player.y - good.y;
      const far = Math.hypot(dx, dy);
      if (far < reach) {
        good.t = 0;
        this.emit("gather", { kind: good.product.kind });
        if (good.crumb) this.swallow(good.product.kind, good.share ?? 0.25);
        else this.stomach(good.product, good.growth);
      } else if (far < reach + 2.4) {
        good.x += (dx / far) * 9 * TICK;
        good.y += (dy / far) * 9 * TICK;
      }
    }
    this.goods = this.goods.filter((good) => good.t > 0);
  }

  // Jumping about, for the harness

  checkpoint(name) {
    const jump = (tier, level) => {
      while (this.tier < tier || this.level < level) {
        this.setMode("drive");
        this.levelUp();
        if (this.mode === "folding") this.openFactory();
        else {
          this.choose(this.rng.int(3));
          build(this, this.rng);
        }
        this.resume();
      }
      this.growth = 0;
    };
    const places = {
      drive: () => this.setMode("drive"),
      pick: () => (this.setMode("drive"), (this.growth = this.need), this.levelUp()),
      // One of every machine in the tray, a full stomach, and something to shoot at outside.
      bench: () => {
        this.setMode("drive");
        this.level = 3;
        for (const part of CARD_PARTS) this.pool[part] = 1;
        for (let i = 0; i < 6; i++) spawn(this, "hedgehog", this.player.x + 7 + (i % 2) * 2, this.player.y - 5 + i * 2);
        for (let i = 0; i < 8; i++) for (const kind of ["F", "P", "S"]) this.stomach(raw(kind), 0);
        this.openFactory();
      },
      wasps: () => jump(1, 4),
      goose: () => (jump(1, 7), spawn(this, "goose", this.player.x + 9, this.player.y)),
      fold: () => (jump(1, 7), (this.growth = this.need), this.levelUp()),
      county: () => jump(2, 1),
      // The machines that only turn up once you own a factory.
      cards: () => (jump(2, 1), (this.growth = this.need), this.levelUp(), (this.cards = CARD_PARTS.filter((part) => PARTS[part].from))),
      storm: () => (jump(2, 5), spawn(this, "storm", this.player.x + 12, this.player.y)),
      weather: () => (jump(2, 7), spawn(this, "storm", this.player.x + 16, this.player.y)),
      merger: () => (jump(2, 7), this.levelUp()),
      region: () => jump(3, 1),
      // The offers that come with the notice about the last thing on the menu.
      notice2: () => (jump(2, 6), (this.growth = this.need), this.levelUp()),
      notice3: () => (jump(3, 6), (this.growth = this.need), this.levelUp()),
      river: () => (jump(3, 2), this.beside(this.river.nodes[this.river.whole >> 1])),
      hill: () => (jump(3, 3), spawn(this, "hill", this.player.x + 11, this.player.y)),
      finale: () => (jump(3, 7), this.river.serve(this), this.beside(this.river.end)),
      // The last swallow, and everything after it.
      noticed: () => {
        jump(3, 7);
        // Nothing has been sold yet, so go by what would be.
        survey(this.defs, this.topId, 20).fired.forEach((goods, side) => goods?.length && this.sold.push({ side, product: goods.reduce((a, b) => (b.rate > a.rate ? b : a)).product, tick: this.tick }));
        this.river.serve(this), this.river.drain(this);
      },
      review: () => (places.noticed(), (this.review = new Review(this)), this.earn("blower"), this.setMode("review")),
      picked: () => (places.review(), (this.review.taken = this.review.you), this.conclude()),
      passed: () => (places.review(), (this.review.taken = (this.review.you + 1) % 3), this.conclude()),
      dead: () => (this.setMode("drive"), this.hurt(1000, "Goose")),
    };
    if (!Object.hasOwn(places, name)) throw new Error(`No checkpoint "${name}". There are: ${Object.keys(places).join(", ")}`);
    places[name]();
  }

  // Far enough from a point on the river to see it coming.
  beside({ x, y }) {
    const middle = this.ground.size / 2;
    const away = Math.atan2(middle - y, middle - x);
    Object.assign(this.player, { x: x + Math.cos(away) * 11, y: y + Math.sin(away) * 11, a: away + Math.PI });
  }

  // Every factory running inside the one we drive: how deep, how long, and what's on its lines.
  generations(factory = this.mode === "build" ? this.trial : this.factory, depth = 1) {
    return factory.cells.flatMap((cell) => {
      if (!cell?.nested) return [];
      const { nested } = cell;
      nested.settle();
      const carrying = nested.cells.flatMap((each) => (each ? each.slots.filter(({ item }) => item).map(({ item }) => item.id) : []));
      return [{ depth, name: nested.def.name, ticks: nested.ticks, carrying }, ...this.generations(nested, depth + 1)];
    });
  }

  snapshot() {
    const round = (n) => Math.round(n * 1000) / 1000;
    const { player, builder, review, record } = this;
    const { stats } = record || this;
    const state = {
      mode: this.mode,
      tick: this.tick,
      seed: this.seed,
      sizeClass: this.tier,
      level: this.level,
      growth: round(this.growth),
      growthNeeded: this.need,
      hull: round(this.hp),
      player: { x: round(player.x), y: round(player.y), heading: round(player.a), speed: round(player.v) },
      bareGround: round(this.ground.bareShare()),
      creatures: this.creatures.map((c) => ({ name: c.kind.name, x: round(c.x), y: round(c.y), hp: round(c.hp), edible: isEdible(this, c), frozen: c.frozen > 0, state: c.state })),
      shots: this.shots.map((shot) => shot.product.id),
      shops: this.shops.length,
      ...(this.river && {
        rootCells: this.roots.size,
        river: { stretchesLeft: this.river.nodes.length, of: this.river.whole, onTheMenu: Boolean(this.river.served), swellDueIn: Number.isFinite(this.river.due) ? round(this.river.due) : null, swells: this.river.swells.map((swell) => ({ x: round(swell.x), y: round(swell.y), left: round(share(swell)), state: swell.state })), dry: this.river.nodes.filter(({ state }) => state === "dry").length, wading: Boolean(this.river.wading), afloat: [...this.goods, ...this.creatures].filter(({ afloat }) => afloat === this.tick).length, course: this.river.nodes.filter((_, i) => i % 6 === 0).map(({ x, y }) => [round(x), round(y)]) },
      }),
      goods: this.goods.length,
      patches: this.patches.length,
      spareParts: { ...this.pool },
      startedAs: this.start,
      turnedDown: [...this.banned],
      canTurnDown: this.bans,
      kept: { companies: this.progress.companies.map(({ name, factories }) => ({ name, factories })), parts: this.progress.parts, starts: choices(this.progress) },
      gained: this.gained,
      subsidiaries: this.generations(),
      stats: { ...stats, fired: Object.fromEntries(Object.values(stats.fired).map(({ product, count }) => [product.id, count])) },
      events: this.log.slice(-15),
    };
    if (review)
      state.review = {
        cards: review.cards.map((card, i) => ({ card: i === review.you ? this.record?.name || this.defs[this.topId].name : card, you: i === review.you, underTheCursor: i === review.menu, interest: round(review.interest[i]), pull: round(review.pull(i)) })),
        taken: review.taken === null ? null : review.cards[review.taken],
      };
    if (record) state.report = { ending: record.ending, chosen: record.chosen, company: record.name, factoriesShown: this.shows.map(({ factory, copies }) => ({ name: factory.def.name, copies, ticks: factory.ticks })), readyToTurnThePage: this.settled, highlighted: ["dead", "won"].includes(this.mode) ? ["Incorporate again", "Keep a copy"][this.menu] : undefined };
    if (this.mode === "pick") state.cards = this.cards.map((part, i) => ({ part, highlighted: i === this.menu, ...(this.fresh.includes(part) && { new: true }), ...(this.struck?.index === i && { stamped: true }) }));
    if (builder && this.mode === "build")
      state.factory = {
        looking: builder.def.name,
        inside: builder.path.map((id) => this.defs[id].name),
        cursor: [builder.x, builder.y],
        hand: builder.hand,
        grid: gridText(builder.def),
        leaves: Object.fromEntries(["", "right", "back", "left"].map((side, i) => [side, builder.report[builder.path.length > 1 ? "sides" : "fired"][i]?.map(({ product, rate }) => `${describe(product)} ${rate.toFixed(2)}/s`)]).slice(1)),
      };
    return state;
  }
}

export function gridText(def) {
  const rows = [];
  for (let y = 0; y < GRID; y++) rows.push(def.cells.slice(y * GRID, y * GRID + GRID).map((cell) => (cell ? `${cell.part}${"^>v<"[cell.d]}` : ".").padEnd(9)).join("").trimEnd());
  return rows;
}

const blankStats = () => ({ eaten: {}, fired: {}, shots: 0, spilledMass: 0, swallowedMass: 0, hurt: {}, ticks: 0, picks: [], offers: [], bans: [], bare: 0 });

// A floor as it's drawn in the list of starting machines.
const plan = (rows) => rows.flatMap((row) => row.split(" ").map((cell) => (cell === "." ? null : { part: cell.slice(0, -1) || "belt", d: "^>v<".indexOf(cell.at(-1)) })));

function starterFactory(id, name, tier, cells = plan(STARTS.mower.floor)) {
  return { ...createDef(id, name, tier), cells: cells.map((cell) => cell && { ...cell }) };
}

// A first floor with the machines taken out, all but one desk. Whoever bought them left the belts.
function strip(defs) {
  const { cells } = defs[1];
  const desk = cells.findIndex((cell) => cell?.part === "repair");
  const floor = cells.map((cell, i) => cell && { part: PARTS[cell.part].free || i === desk ? cell.part : "belt", d: cell.part === "sub" ? (cell.d + 2) % 4 : cell.d });
  const spot = [at(4, 0), at(2, 0), at(0, 0)].find((i) => floor[i]?.part === "belt");
  if (desk < 0 && spot !== undefined) floor[spot].part = "repair";
  // It has to be worth setting out with, and something else than what everyone starts with.
  if (plan(STARTS.mower.floor).every((cell, i) => cell?.part === floor[i]?.part && cell?.d === floor[i]?.d)) return null;
  const { fired, repair } = survey({ 1: { ...defs[1], cells: floor } }, "1", 20);
  return fired.some((goods) => goods?.length) && repair ? floor : null;
}
