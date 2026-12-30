// One run of the game. Nothing here touches the browser: the view, the harness
// and the bots all drive it through press, release, steer and tick.
import { CREATURES } from "../data/creatures.js";
import { CARD_PARTS, CORES, LAYERS, PARTS } from "../data/parts.js";
import { DOCK, FOLD_SCALE, FOLD_TICKS, GRID, GROWTH, HULL, LEVELS, MOWN_GROWTH, SCORES, SHOT, TICK } from "../data/tuning.js";
import { createRng } from "./rng.js";
import { Ground, BARE, FLOWER, BUSH, FENCE } from "./ground.js";
import { Factory, createDef, ration, at, survey } from "./factory.js";
import { Builder } from "./builder.js";
import { describe, peel, rawCrate, raw } from "./product.js";
import { isEdible, isTarget, runSpawns, stepBolts, stepCreatures, near, spawn } from "./creatures.js";
import { shoot, stepPatches, stepShots } from "./shots.js";
import { build } from "./bots.js";

const STEER = { up: [0, -1], right: [1, 0], down: [0, 1], left: [-1, 0] };
const DIRECTION = { up: 0, right: 1, down: 2, left: 3 };

export class Game {
  constructor(seed = 1) {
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
    this.hp = HULL.hp;
    this.held = new Set();
    this.stick = { x: 0, y: 0 };
    this.creatures = [];
    this.shots = [];
    this.patches = [];
    this.goods = [];
    this.bolts = [];
    this.spawnClock = {};
    this.meal = { F: 0, P: 0, S: 0 };
    this.docks = {};
    this.mercy = 0;
    this.offer = null;
    this.hash = new Map();
    this.cards = [];
    this.menu = 0;
    this.news = [];
    this.stats = { eaten: {}, fired: {}, shots: 0, spilledMass: 0, swallowedMass: 0, hurt: {}, ticks: 0, picks: [], offers: [], bare: 0 };
    this.events = [];
    this.log = [];

    this.ground = new Ground(1, seed);
    this.ground.fence();
    const middle = this.ground.size / 2;
    this.player = { x: middle, y: middle, a: -Math.PI / 2, v: 0 };
    this.ground.clear(middle, middle, 2.6);
    this.ground.dirty = [];

    this.defs = { 1: starterFactory() };
    this.topId = "1";
    this.pool = {};
    this.factory = new Factory(this.defs, this.topId);
    this.builder = null;
    this.env = {
      dock: (side, lane, product) => this.fire(side, lane, product),
      sink: (kind, product) => this.cashIn(kind, product),
      spill: (product) => {
        this.stats.spilledMass += product.mass;
        this.emit("spill", { product });
      },
    };
  }

  emit(type, data = {}) {
    const event = { type, tick: this.tick, ...data };
    this.events.push(event);
    if (["open", "fire", "mow", "swallow", "trial", "spill", "gather", "mend", "dividend"].includes(type)) return;
    this.log.push(event);
    if (this.log.length > 30) this.log.shift();
  }

  setMode(mode) {
    this.mode = mode;
    this.modeTicks = 0;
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

  // Input. Every device ends up here.

  steer(x, y) {
    this.stick = { x, y };
  }

  press(action) {
    if (this.mode === "drive") {
      if (STEER[action]) this.held.add(action);
      else if (action === "factory") this.openFactory();
      else if (action === "back") this.setMode("paused"), (this.menu = 0);
      return;
    }
    if (this.mode === "title") {
      if (action === "place" || action === "factory") this.setMode("drive");
      return;
    }
    if (this.mode === "pick") {
      if (action === "left") this.menu = (this.menu + this.cards.length - 1) % this.cards.length;
      else if (action === "right") this.menu = (this.menu + 1) % this.cards.length;
      else if (action === "place") this.choose(this.menu);
      return;
    }
    if (this.mode === "paused") {
      if (action === "up" || action === "down") this.menu = 1 - this.menu;
      else if (action === "back") this.setMode("drive");
      else if (action === "place") this.menu === 0 ? this.setMode("drive") : this.reset(this.rng.int(1e9));
      return;
    }
    if (this.mode === "dead" || this.mode === "won") {
      if (action === "place" && this.modeTicks > 50) this.reset(this.rng.int(1e9));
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
    this.stats.picks.pop();
    this.stats.offers.pop();
    this.setMode("pick");
    this.menu = this.cards.indexOf(this.offer);
    this.offer = null;
    return true;
  }

  openFactory(hand = "belt") {
    this.setMode("build");
    this.builder = new Builder(this.defs, this.topId, this.pool);
    this.builder.hold(hand);
    if (hand !== "belt") {
      const spot = this.builder.suggest(hand);
      if (spot !== undefined) this.builder.setCursor(spot % GRID, Math.floor(spot / GRID));
    }
    // A spare copy, fed a steady diet, so you can watch a line work before you rely on it.
    this.trial = new Factory(this.defs, this.topId);
    this.trialEnv = {
      dock: (side, lane, product) => (this.emit("trial", { side, lane, product }), true),
      sink: () => true,
      spill() {},
    };
  }

  runTrial() {
    const { modeTicks, trial, trialEnv, tier } = this;
    for (const [kind, every] of [["F", 40], ["P", 52], ["S", 66]]) if (modeTicks % every === 1) trial.feed(ration([kind, kind, kind, kind], tier), trialEnv);
    trial.tick(trialEnv);
  }

  resume() {
    this.builder.drag = null;
    this.offer = null;
    // The warnings were out of sight, so what's on its way takes a moment longer to land.
    for (const bolt of this.bolts) bolt.t = Math.max(bolt.t, Math.min(bolt.whole, 0.7));
    this.setMode("drive");
  }

  deal() {
    const deck = [...CARD_PARTS];
    this.cards = [];
    // From the second size class on, one card may be a copy of something you folded.
    if (this.tier > 1 && this.rng.next() < 0.55) this.cards.push(`sub:${this.tier - 1}`);
    while (this.cards.length < 3) {
      const part = this.rng.weighted(deck, (name) => PARTS[name].weight);
      deck.splice(deck.indexOf(part), 1);
      this.cards.push(part);
    }
    // The first card is always something you'll see in the air.
    if (!this.cards.some((part) => LAYERS[part])) this.cards[2] = this.rng.pick(Object.keys(LAYERS));
    this.menu = 0;
  }

  choose(index) {
    const part = this.cards[index];
    if (this.mode !== "pick" || !part) return;
    this.pool[part] = (this.pool[part] || 0) + 1;
    this.stats.picks.push(part);
    this.stats.offers.push({ tier: this.tier, part, passed: this.cards.filter((card) => card !== part) });
    this.emit("chosen", { part });
    this.offer = part;
    this.openFactory(part);
  }

  grow(amount) {
    this.growth += amount;
  }

  levelUp() {
    this.growth -= this.need;
    if (this.level === LEVELS) return this.fold();
    this.level++;
    const now = this.tier * (LEVELS + 1) + this.level;
    this.news = Object.values(CREATURES)
      .filter((kind) => !kind.boss && kind.edible[0] * (LEVELS + 1) + kind.edible[1] === now)
      .map((kind) => kind.name);
    if (this.level === this.ground.info.bushLevel) this.news.push(this.ground.info.flora[2]);
    this.deal();
    this.emit("level", { tier: this.tier, level: this.level, news: this.news });
    this.setMode("pick");
  }

  // The running factory becomes one tile of the next one, and the world gets smaller.
  fold() {
    const inside = this.topId;
    this.defs[inside].name = this.companyName();
    const id = String(this.tier + 1);
    const def = createDef(id, "Parent Company", this.tier + 1);
    const lay = (x, y, d) => (def.cells[at(x, y)] = { part: "belt", d });
    lay(0, 0, 1), lay(1, 0, 1), lay(4, 0, 3), lay(3, 0, 3), lay(2, 0, 2), lay(2, 1, 2);
    lay(1, 2, 3), lay(0, 2, 3), lay(3, 2, 1), lay(4, 2, 1), lay(2, 3, 2), lay(2, 4, 2);
    def.cells[at(2, 2)] = { part: "sub", d: 0, sub: inside };
    this.defs[id] = def;
    this.topId = id;
    const old = this.factory;
    this.factory = new Factory(this.defs, id);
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
    }
    this.goods.forEach(move);
    this.goods.forEach((good) => (good.crumb = true));
    this.shots = [];
    this.patches = [];
    this.tier++;
    this.level = 1;
    this.hp = HULL.hp;
    this.meal = { F: 0, P: 0, S: 0 };
    this.docks = {};
    this.spawnClock = {};
    this.news = Object.values(CREATURES)
      .filter((kind) => kind.edible[0] === this.tier && kind.edible[1] === 1 && kind.home < this.tier)
      .map((kind) => kind.name);
    this.emit("fold", { tier: this.tier, name: this.defs[inside].name });
    this.setMode("folding");
  }

  companyName() {
    // Named after the most valuable thing it makes today, not what it started out making.
    const sold = survey(this.defs, this.topId, 10).sides.flatMap((side) => side || []);
    const [best] = sold.sort((a, b) => b.product.price * b.rate - a.product.price * a.rate);
    const { ops, heart } = best ? peel(best.product) : { ops: [], heart: raw("F") };
    const first = ops.length ? LAYERS[ops[0]].adjective : "Plain";
    return `${first} ${heart.kind ? CORES[heart.kind].name : "Goods"} ${this.rng.pick(["Holdings", "& Sons", "Group", "Partners", "Solutions"])}`;
  }

  // Things the factory does to the outside world

  fire(side, lane, product) {
    const key = side * 10 + lane;
    if (this.tick < (this.docks[key] || 0)) return false;
    const { player, half } = this;
    const facing = player.a + side * (Math.PI / 2);
    const target = this.targetFor(side, facing);
    if (!target) return false;
    this.docks[key] = this.tick + DOCK.cooldown;
    // Where on the hull's edge this lane comes out, in the hull's own frame.
    const slide = ((lane + 0.5) / GRID - 0.5) * 1.72 * half;
    const [ahead, right] = side === 1 ? [-slide, half] : side === 3 ? [-slide, -half] : [-half, slide];
    const x = player.x + Math.cos(player.a) * ahead - Math.sin(player.a) * right;
    const y = player.y + Math.sin(player.a) * ahead + Math.cos(player.a) * right;
    const lead = Math.hypot(target.x - x, target.y - y) / SHOT.speed;
    const speed = target.state === "strike" || target.frozen > 0 ? 0 : target.kind.speed * 0.5;
    const aim = Math.atan2(target.y + Math.sin(target.a) * speed * lead - y, target.x + Math.cos(target.a) * speed * lead - x);
    shoot(this, product, x, y, aim);
    const fired = (this.stats.fired[product.id] ??= { product, count: 0 });
    fired.count++;
    this.stats.shots++;
    this.emit("fire", { side, lane, x, y, kind: product.kind, layers: product.layers, mass: product.mass });
    return true;
  }

  targetFor(side, facing) {
    if (this.targetTick !== this.tick) {
      this.targetTick = this.tick;
      this.targets = {};
    }
    if (side in this.targets) return this.targets[side];
    const { player } = this;
    let best = null;
    let bestFar = DOCK.range + this.half;
    for (const creature of near(this, player.x, player.y, bestFar)) {
      if (!isTarget(this, creature) || !creature.kind.damage) continue;
      const dx = creature.x - player.x;
      const dy = creature.y - player.y;
      const gap = Math.hypot(dx, dy);
      const far = gap + (creature.kind.boss && !isEdible(this, creature) ? 5 : 0);
      if (far >= bestFar) continue;
      const off = Math.atan2(dy, dx) - facing;
      // The weather is so big that some of it is nearly always to one side, even when you drive straight at it.
      const width = !creature.kind.boss ? 0 : gap <= creature.r ? Math.PI : Math.asin(creature.r / gap);
      if (Math.abs(Math.atan2(Math.sin(off), Math.cos(off))) > DOCK.arc + width) continue;
      [best, bestFar] = [creature, far];
    }
    return (this.targets[side] = best);
  }

  // Goods made at any depth count in the units of the hull we're driving.
  worth(kind, price) {
    const share = price * 4 ** (1 - this.tier);
    return kind === "repair" ? share * SCORES.heal * (this.tier > 1 ? 1.6 : 1) : share * SCORES.dividend;
  }

  cashIn(kind, product) {
    const value = product.price;
    if (kind === "repair") {
      if (this.hp >= HULL.hp) return false;
      const mended = Math.min(HULL.hp - this.hp, this.worth(kind, value));
      this.hp += mended;
      this.emit("mend", { amount: mended });
      return true;
    }
    if (this.need === Infinity) return false; // nothing left to grow into
    this.grow(this.worth(kind, value));
    this.emit("dividend", { amount: value });
    return true;
  }

  // Eating

  swallow(kind, amount) {
    this.meal[kind] += amount;
    while (this.meal[kind] >= 1) {
      this.meal[kind]--;
      this.stomach(ration([kind, kind, kind, kind], this.tier), CORES[kind].price * MOWN_GROWTH);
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
    if (kind.home < this.tier) for (const core of kind.pack) this.swallow(core, 0.25);
    else for (const [product, growth] of this.contents(kind)) this.stomach(product, growth);
    if (kind.boss) {
      this.stats.bare = this.ground.bareShare();
      this.emit("won");
      this.setMode("won");
    }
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
    return new Array(kind.crates || 1).fill([rawCrate(kind.pack), growth * 1.4]);
  }

  damage(creature, amount, quiet = false) {
    if (creature.gone) return;
    creature.hp -= amount;
    if (!quiet) creature.flash = 5;
    if (creature.hp > 0) return;
    if (creature.kind.boss && isEdible(this, creature)) {
      creature.state = "sunk";
      creature.t = 7;
      creature.hp = 0;
      return this.emit("sunk", { x: creature.x, y: creature.y });
    }
    if (creature.kind.boss) {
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

  drop(creature) {
    const contents = creature.kind.home < this.tier ? creature.kind.pack.map((core) => [raw(core), 0]) : this.contents(creature.kind);
    contents.forEach(([product, growth], i) => {
      const angle = (i / contents.length) * Math.PI * 2 + creature.a;
      const far = contents.length > 1 ? creature.r * 0.8 : 0;
      this.goods.push({ id: this.nextId++, product, growth, x: creature.x + Math.cos(angle) * far, y: creature.y + Math.sin(angle) * far, t: 45, crumb: creature.kind.home < this.tier });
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
    this.stats.bare = this.ground.bareShare();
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
    if (this.mode === "build") this.runTrial();
    if (this.mode !== "drive") return;
    this.tick++;
    this.stats.ticks++;
    this.drive();
    this.mow();
    this.gather();
    runSpawns(this);
    stepCreatures(this);
    if (this.mode !== "drive") return;
    stepShots(this);
    stepPatches(this);
    stepBolts(this);
    this.factory.tick(this.env);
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
      want = HULL.speed * push * Math.max(0.3, Math.cos(turn));
    }
    const change = HULL.accel * TICK;
    player.v += Math.max(-change, Math.min(change, want - player.v));
    player.x += Math.cos(player.a) * player.v * TICK;
    player.y += Math.sin(player.a) * player.v * TICK;
    const edge = this.half + 0.9;
    player.x = Math.max(edge, Math.min(this.ground.size - edge, player.x));
    player.y = Math.max(edge, Math.min(this.ground.size - edge, player.y));
  }

  mow() {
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
        if (type <= BARE) continue;
        const dx = x + 0.5 - player.x;
        const dy = y + 0.5 - player.y;
        const ahead = dx * cos + dy * sin;
        if (ahead < 0 || ahead > reach || Math.abs(dy * cos - dx * sin) > mouth) continue;
        if (type === BUSH && this.level < ground.info.bushLevel) continue;
        if (type === FENCE && this.tier === 1) continue;
        ground.set(x, y, BARE);
        cut++;
        const { grass, flower, bush } = ground.info;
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
        if (good.crumb) this.swallow(good.product.kind, 0.25);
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
        this.growth = this.need;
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
      storm: () => (jump(2, 5), spawn(this, "storm", this.player.x + 12, this.player.y)),
      finale: () => (jump(2, 7), spawn(this, "storm", this.player.x + 16, this.player.y)),
      dead: () => (this.setMode("drive"), this.hurt(1000, "Goose")),
    };
    if (!places[name]) throw new Error(`No checkpoint "${name}". There are: ${Object.keys(places).join(", ")}`);
    places[name]();
  }

  snapshot() {
    const round = (n) => Math.round(n * 1000) / 1000;
    const { player, builder } = this;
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
      goods: this.goods.length,
      patches: this.patches.length,
      spareParts: { ...this.pool },
      stats: { ...this.stats, fired: Object.fromEntries(Object.values(this.stats.fired).map(({ product, count }) => [product.id, count])) },
      events: this.log.slice(-15),
    };
    if (this.mode === "pick") state.cards = this.cards.map((part, i) => ({ part, highlighted: i === this.menu }));
    if (builder && this.mode === "build")
      state.factory = {
        looking: builder.def.name,
        cursor: [builder.x, builder.y],
        hand: builder.hand,
        grid: gridText(builder.def),
        leaves: Object.fromEntries(["", "right", "back", "left"].map((side, i) => [side, builder.report.sides[i]?.map(({ product, rate }) => `${describe(product)} ${rate.toFixed(2)}/s`)]).slice(1)),
      };
    return state;
  }
}

export function gridText(def) {
  const rows = [];
  for (let y = 0; y < GRID; y++) rows.push(def.cells.slice(y * GRID, y * GRID + GRID).map((cell) => (cell ? `${cell.part}${"^>v<"[cell.d]}` : ".").padEnd(9)).join("").trimEnd());
  return rows;
}

function starterFactory() {
  const def = createDef("1", "The Mower", 1);
  const lay = (x, y, d, part = "belt") => (def.cells[at(x, y)] = { part, d });
  lay(0, 0, 2), lay(0, 1, 2), lay(0, 2, 3);
  lay(2, 0, 2), lay(2, 1, 2), lay(2, 2, 1), lay(3, 2, 1), lay(4, 2, 1);
  lay(4, 0, 2), lay(4, 1, 2, "repair");
  return def;
}
