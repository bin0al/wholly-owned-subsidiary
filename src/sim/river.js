// The river: a line of points from a spring to the edge of the map. Each point
// is a creature as far as shots, frost and price tags are concerned, so nothing
// else in the rules needs to know that it's a river.
import { CREATURES } from "../data/creatures.js";
import { HULL, RIVER, SURGE, TICK } from "../data/tuning.js";
import { spawn } from "./creatures.js";
import { BARE, FENCE, FLOWER, GRASS, WATER, hash } from "./ground.js";

const KIND = CREATURES.river;

export const share = ({ hp, full }) => Math.max(0, hp) / full;

export class River {
  // Runs around the old parcel in the middle, so it's somewhere else when you arrive.
  constructor(game) {
    const { size } = game.ground;
    const middle = size / 2;
    const turn = game.rng.range(0, Math.PI * 2);
    const way = game.rng.next() < 0.5 ? 1 : -1;
    const bend = size * 0.2;
    const path = [];
    const put = (angle, far) => path.push([middle + Math.cos(turn + angle * way) * far, middle + Math.sin(turn + angle * way) * far]);
    for (let far = size * 0.4; far > bend; far -= 1) put(0, far);
    for (let angle = 0; angle < Math.PI; angle += 0.03) put(angle, bend + Math.sin(angle * 5) * 3);
    for (let far = bend; far < size * 0.8; far += 1) put(Math.PI, far);
    this.nodes = [];
    let last = null;
    for (const [x, y] of path) {
      if (x < 1 || y < 1 || x > size - 1 || y > size - 1) break;
      if (last && Math.hypot(x - last[0], y - last[1]) < RIVER.spacing) continue;
      last = [x, y];
      this.nodes.push(this.point(game, x, y));
    }
    this.whole = this.nodes.length;
    this.source = { x: this.nodes[0].x, y: this.nodes[0].y };
    this.clock = RIVER.hunt * 0.6;
    this.aim = null;
    this.toll = 0;
    this.wet = new Map(); // cells under water, and when the water was last there
    this.sweep = 0;
    this.set = 0; // how many of this set of swells have set off
    this.swells = []; // the creatures on their way down it
    this.calm = 0;
    this.flood(game, true);
  }

  point(game, x, y) {
    return { id: game.nextId++, type: "river", kind: KIND, x, y, bedX: x, bedY: y, r: KIND.r, wide: KIND.r, hp: KIND.hp, a: 0, kx: 0, ky: 0, state: "walk", t: 0, bite: 0, frozen: 0, slow: 0, flash: 0, lift: 0, shrink: 1, flow: true };
  }

  get end() {
    return this.nodes[this.nodes.length - 1];
  }

  step(game, onTheMenu) {
    if (!this.nodes.length) return this.flood(game); // what's left of it soaks away
    if (onTheMenu && !this.served) this.serve(game);
    this.fill();
    if (this.served) this.swell(game);
    this.move(game, onTheMenu);
    this.flood(game);
    this.carry(game);
    this.meet(game, onTheMenu);
  }

  // Pulls its wet end in from the edge of the map, where a mouth couldn't get round it.
  serve(game) {
    this.served = true;
    const { size } = game.ground;
    const room = ({ x, y }) => Math.min(x, y, size - x, size - y);
    while (this.nodes.length > 20 && room(this.end) < RIVER.ashore) this.nodes.pop();
    this.whole = this.nodes.length;
    this.clock = 1;
    this.swing = 0;
    this.calm = SURGE.first;
  }

  swell(game) {
    this.calm -= TICK;
    if (this.calm <= 0) {
      const gone = 1 - this.nodes.length / this.whole;
      this.raise(game, gone);
      if (++this.set < 1 + Math.floor(gone * SURGE.set)) this.calm = SURGE.apart;
      else [this.set, this.calm] = [0, (SURGE.lull + (SURGE.least - SURGE.lull) * gone) * game.impatience];
    }
    for (const swell of this.swells) this.roll(game, swell);
    this.swells = this.swells.filter((swell) => !swell.gone);
    this.rising = this.swells.some((swell) => swell.state === "walk" && Math.hypot(swell.x - game.player.x, swell.y - game.player.y) < 17);
  }

  raise(game, gone) {
    const at = Math.max(0, this.nodes.length - 1 - SURGE.from);
    const swell = spawn(game, "swell", this.nodes[at].x, this.nodes[at].y);
    swell.at = at; // how far down it has come, in points
    swell.hp = swell.full = swell.hp * (0.75 + gone * 0.5);
    this.swells.push(swell);
    game.emit("swell", { x: swell.x, y: swell.y });
  }

  roll(game, swell) {
    const { nodes } = this;
    const last = nodes.length - 1;
    if (swell.gone || swell.frozen > 0) return;
    const flat = swell.state === "flat";
    if (flat && swell.t <= 0) return (swell.gone = true);
    const before = Math.min(last, Math.floor(swell.at));
    const [from, to] = [nodes[before], nodes[Math.min(last, before + 1)]];
    const gap = Math.max(1, Math.hypot(to.x - from.x, to.y - from.y));
    swell.at = Math.min(last, swell.at + ((flat ? 1.2 : swell.kind.speed) * (swell.slow > 0 ? 0.45 : 1) * TICK) / gap);
    const i = Math.floor(swell.at);
    const [a, b] = [nodes[i], nodes[Math.min(last, i + 1)]];
    swell.x = a.x + (b.x - a.x) * (swell.at - i);
    swell.y = a.y + (b.y - a.y) * (swell.at - i);
    swell.a = a.a;
    if (flat) return;
    // It needs water under it.
    if (i !== before) {
      if (a.frozen > 0) game.damage(swell, Infinity);
      else if (a.state === "dry" || a.low) game.damage(swell, swell.full * SURGE.spent, true);
      if (swell.state === "flat") return;
    }
    const met = Math.hypot(game.player.x - swell.x, game.player.y - swell.y) < swell.r + game.half * 0.9;
    if (met || swell.at >= last) this.burst(game, swell);
  }

  flatten(game, swell) {
    swell.state = "flat";
    swell.t = SURGE.flat;
    swell.hp = 0;
    game.emit("ebb", { x: swell.x, y: swell.y });
  }

  burst(game, swell) {
    const { player } = game;
    const { x, y } = swell;
    const reach = this.reach(swell);
    swell.gone = true;
    game.emit("surge", { x, y, r: reach });
    const far = Math.hypot(player.x - x, player.y - y) || 1;
    if (far > reach + game.half * 0.6) return;
    game.hurt(swell.kind.damage * (0.3 + 0.7 * share(swell)), swell.kind.name);
    game.push = { x: ((player.x - x) / far) * SURGE.push, y: ((player.y - y) / far) * SURGE.push };
  }

  // The more of it is left, the wider it lands.
  reach(swell) {
    return SURGE.reach * (0.6 + 0.4 * share(swell));
  }

  // The next one to land, and how many seconds that's away.
  get next() {
    const last = this.nodes.length - 1;
    let next = null;
    for (const swell of this.swells) {
      if (swell.gone || swell.state !== "walk") continue;
      let way = 0;
      const i = Math.min(last, Math.floor(swell.at));
      for (let j = i; j < last; j++) way += Math.hypot(this.nodes[j + 1].x - this.nodes[j].x, this.nodes[j + 1].y - this.nodes[j].y) * (j === i ? 1 - (swell.at - i) : 1);
      const due = way / swell.kind.speed + Math.max(0, swell.frozen);
      if (!next || due < next.due) next = { swell, due };
    }
    return next;
  }

  get due() {
    return this.next?.due ?? Infinity;
  }

  swollen(i) {
    return this.swells.reduce((most, swell) => Math.max(most, (swell.state === "flat" ? 0.25 : 0.3 + 0.7 * share(swell)) * Math.exp(-(((i - swell.at) / 1.1) ** 2))), 0);
  }

  // Whether this stretch has stopped being a danger and started being a drink.
  tame(node) {
    return Boolean(this.served) && this.nodes.length - this.nodes.indexOf(node) <= RIVER.tame;
  }

  fill() {
    this.nodes.forEach((node, i) => {
      if (node.flash > 0) node.flash--;
      if (node.slow > 0) node.slow -= TICK;
      if (node.frozen > 0) node.frozen -= TICK;
      // It fills from upstream, so a dry stretch below a dry stretch waits.
      else if (!i || this.nodes[i - 1].state !== "dry" || node.state !== "dry") node.hp = Math.min(KIND.hp, node.hp + (KIND.hp / RIVER.refill) * TICK);
      // Water always finds its way to the end you're drinking from, or there'd be nothing there to aim for.
      const tame = this.served && this.nodes.length - i <= RIVER.tame;
      if (node.state === "dry" && (tame || node.hp > KIND.hp * 0.4)) [node.state, node.low] = ["walk", true];
      if (node.hp > KIND.hp * 0.4) node.low = false; // too shallow to carry a swell, wet or not
      const swell = this.swollen(i);
      const want = node.state === "dry" ? 0 : KIND.r * ((tame ? 0.55 : 0.35) + ((tame ? 0.45 : 0.65) * Math.max(0, node.hp)) / KIND.hp + swell * 0.75);
      node.wide += (want - node.wide) * (swell > 0.1 ? 0.3 : 0.08);
      const next = this.nodes[i + 1] || node;
      const from = next === node ? this.nodes[i - 1] || node : node;
      node.a = Math.atan2(next.y - from.y, next.x - from.x);
    });
  }

  // Every so often it picks a spot ahead of you and leans that way.
  move(game, onTheMenu) {
    const { nodes } = this;
    const { player } = game;
    this.clock -= TICK;
    if (this.clock <= 0) {
      this.clock = onTheMenu ? 1.2 : RIVER.hunt;
      this.swing = RIVER.swing;
      const spot = { x: player.x + Math.cos(player.a) * RIVER.lead, y: player.y + Math.sin(player.a) * RIVER.lead };
      // On the menu, the wet end throws itself about instead. It holds still for a swell, so the mark on the ground can be trusted.
      if (onTheMenu) {
        const { end } = this;
        const side = end.a + (game.rng.next() < 0.5 ? 1 : -1) * game.rng.range(1.1, 1.9);
        const far = this.due < SURGE.warning ? 0 : 11;
        spot.x = end.x + Math.cos(side) * far;
        spot.y = end.y + Math.sin(side) * far;
      }
      this.aim = spot;
      this.bent = onTheMenu ? nodes.length - 1 : this.nearest(spot.x, spot.y);
      if (!onTheMenu) game.emit("course", { x: spot.x, y: spot.y });
    }
    if (this.swing > 0) this.swing -= TICK;
    const edge = game.ground.size - 1.5;
    const pace = KIND.speed * TICK;
    for (let i = 1; i < nodes.length; i++) {
      const node = nodes[i];
      if (node.frozen > 0) continue;
      const loose = onTheMenu || i < nodes.length - 1;
      if (!loose) continue;
      let x = 0;
      let y = 0;
      if (this.swing > 0) {
        const pull = Math.exp(-(((i - this.bent) / 4.5) ** 2));
        const dx = this.aim.x - nodes[Math.min(this.bent, nodes.length - 1)].x;
        const dy = this.aim.y - nodes[Math.min(this.bent, nodes.length - 1)].y;
        const far = Math.hypot(dx, dy);
        if (far > 0.5) [x, y] = [(dx / far) * pull, (dy / far) * pull];
      }
      node.x += x * pace;
      node.y += y * pace;
      // Water finds its level: kinks straighten out, and the old bed tugs a little.
      const above = nodes[i - 1];
      const below = nodes[i + 1] || node;
      const tidy = below === node ? 0 : 0.035;
      node.x += ((above.x + below.x) / 2 - node.x) * tidy + (node.bedX - node.x) * 0.0004;
      node.y += ((above.y + below.y) / 2 - node.y) * tidy + (node.bedY - node.y) * 0.0004;
      // And no stretch gets so long that it breaks.
      const dx = node.x - above.x;
      const dy = node.y - above.y;
      const far = Math.hypot(dx, dy) || 1;
      if (far > RIVER.spacing * 1.7) {
        node.x = above.x + (dx / far) * RIVER.spacing * 1.7;
        node.y = above.y + (dy / far) * RIVER.spacing * 1.7;
      }
      node.x = Math.max(1.5, Math.min(edge, node.x));
      node.y = Math.max(1.5, Math.min(edge, node.y));
    }
  }

  nearest(x, y) {
    let best = 0;
    let bestFar = Infinity;
    this.nodes.forEach((node, i) => {
      const far = (node.x - x) ** 2 + (node.y - y) ** 2;
      if (far < bestFar) [best, bestFar] = [i, far];
    });
    return best;
  }

  // How deep a spot is in the water, which way it flows there, and whether it would bear your weight.
  at(x, y) {
    const { nodes } = this;
    if (!nodes.length) return null;
    const i = this.nearest(x, y);
    let best = null;
    for (const j of [i - 1, i]) {
      const a = nodes[j];
      const b = nodes[j + 1];
      if (!a || !b) continue;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const t = Math.max(0, Math.min(1, ((x - a.x) * dx + (y - a.y) * dy) / (dx * dx + dy * dy || 1)));
      const depth = a.wide + (b.wide - a.wide) * t - Math.hypot(x - a.x - dx * t, y - a.y - dy * t);
      if (best && best.depth >= depth) continue;
      const length = Math.hypot(dx, dy) || 1;
      best = { depth, x: dx / length, y: dy / length, midX: a.x + dx * t, midY: a.y + dy * t, frozen: (t < 0.5 ? a : b).frozen > 0, node: t < 0.5 ? a : b };
    }
    return best || { depth: nodes[i].wide - Math.hypot(x - nodes[i].x, y - nodes[i].y), x: 0, y: 0, midX: nodes[i].x, midY: nodes[i].y, frozen: nodes[i].frozen > 0, node: nodes[i] };
  }

  // Marks the cells it covers, a stretch at a time. What it leaves behind is green again.
  flood(game, all = false) {
    const { ground } = game;
    const { nodes, wet } = this;
    const share = all ? nodes.length : Math.ceil(nodes.length / 6);
    for (let k = 0; k < share && this.sweep < nodes.length; k++, this.sweep++) {
      const a = nodes[this.sweep];
      const b = nodes[this.sweep + 1] || a;
      const reach = Math.max(a.wide, b.wide) - 0.2;
      if (reach < 0.4) continue;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const long = dx * dx + dy * dy || 1;
      for (let y = Math.floor(Math.min(a.y, b.y) - reach); y <= Math.max(a.y, b.y) + reach; y++) {
        for (let x = Math.floor(Math.min(a.x, b.x) - reach); x <= Math.max(a.x, b.x) + reach; x++) {
          const t = Math.max(0, Math.min(1, ((x + 0.5 - a.x) * dx + (y + 0.5 - a.y) * dy) / long));
          if (Math.hypot(x + 0.5 - a.x - dx * t, y + 0.5 - a.y - dy * t) > a.wide + (b.wide - a.wide) * t - 0.2) continue;
          if (ground.get(x, y) < 0) continue;
          ground.set(x, y, WATER);
          wet.set(y * ground.size + x, game.tick);
        }
      }
    }
    if (this.sweep < nodes.length && !all) return;
    this.sweep = 0;
    for (const [index, when] of wet) {
      if (when >= (this.swept ?? 0)) continue;
      wet.delete(index);
      const x = index % ground.size;
      const y = Math.floor(index / ground.size);
      if (ground.get(x, y) === WATER) ground.set(x, y, hash(x, y, game.tick) < 0.16 ? FLOWER : GRASS);
    }
    this.swept = game.tick;
  }

  // Whatever's floating goes where the river goes.
  carry(game) {
    const drift = (thing, rate) => {
      const spot = this.at(thing.x, thing.y);
      if (spot.depth <= 0 || spot.frozen) return false;
      // Into midstream as well as along, or a change of course would leave it all on the bank.
      thing.x += spot.x * rate * TICK + (spot.midX - thing.x) * 0.04;
      thing.y += spot.y * rate * TICK + (spot.midY - thing.y) * 0.04;
      return true;
    };
    for (const good of game.goods) if (drift(good, RIVER.current)) good.afloat = game.tick;
    for (const creature of game.creatures) if (!creature.kind.air && !creature.kind.bulk && creature.lift < 0.5 && creature.state !== "under" && drift(creature, RIVER.current)) creature.afloat = game.tick;
  }

  meet(game, onTheMenu) {
    const { player, half, mouth } = game;
    if (this.toll > 0) this.toll -= TICK;
    const cos = Math.cos(player.a);
    const sin = Math.sin(player.a);
    // The mouth first: it drinks whatever is in front of it.
    let sipped = -1; // the furthest upstream the mouth got
    for (let i = this.nodes.length - 1; i >= 0; i--) {
      const node = this.nodes[i];
      const tame = onTheMenu && i >= this.nodes.length - RIVER.tame;
      if (node.state === "dry" && !tame) continue;
      const dx = node.x - player.x;
      const dy = node.y - player.y;
      const ahead = dx * cos + dy * sin;
      if (ahead < (tame ? -half : half * 0.4) || ahead > half + 1.4 + node.wide || Math.abs(dy * cos - dx * sin) > mouth + node.wide * 0.5) continue;
      if (tame) {
        node.hp -= HULL.chew * 4 ** (game.tier - 1) * RIVER.gulp * game.impatience * TICK;
        if (node.hp <= 0 || node.frozen > 0) sipped = i;
      } else if (node.frozen > 0 && game.level >= KIND.edible[1] - 2) game.sip(node);
      else game.damage(node, HULL.chew * 4 ** (game.tier - 1) * TICK, true);
    }
    while (sipped >= 0 && this.nodes.length > sipped) this.drink(game);
    if (!this.nodes.length) return;
    const spot = this.at(player.x, player.y);
    this.wading = Boolean(spot && spot.depth > -half * 0.3 && !spot.frozen && !this.tame(spot.node));
    if (!this.wading) return;
    player.x += spot.x * RIVER.drag * TICK;
    player.y += spot.y * RIVER.drag * TICK;
    if (this.toll > 0) return;
    this.toll = RIVER.toll;
    game.hurt(KIND.damage, KIND.name);
  }

  // All of it at once, for the harness.
  drain(game) {
    game.setMode("drive");
    while (this.nodes.length) this.drink(game);
  }

  // The last stretch goes down, and the bed under it is cardboard.
  drink(game) {
    const { ground } = game;
    const node = this.nodes.pop();
    const reach = KIND.r + 0.4;
    for (let y = Math.floor(node.y - reach); y <= node.y + reach; y++)
      for (let x = Math.floor(node.x - reach); x <= node.x + reach; x++) {
        if (Math.hypot(x + 0.5 - node.x, y + 0.5 - node.y) > reach) continue;
        this.wet.delete(y * ground.size + x);
        if (ground.get(x, y) > BARE && ground.get(x, y) !== FENCE) ground.set(x, y, BARE);
      }
    if (this.bent >= this.nodes.length) this.bent = this.nodes.length - 1;
    this.sweep = Math.min(this.sweep, this.nodes.length);
    game.drank(node, this.nodes.length);
  }
}
