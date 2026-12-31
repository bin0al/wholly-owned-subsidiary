// The paperwork: every bit of text on screen. Rewritten only when it changes.
import { GROUND, HULL, LEVELS, FOLD_TICKS, MEND, PAYOUT } from "../data/tuning.js";
import { PARTS } from "../data/parts.js";
import { describe, raw } from "../sim/product.js";
import { isEdible } from "../sim/creatures.js";
import { partIcon, productIcon } from "./icons.js";
import { Demo } from "./demo.js";

const BUTTONS = {
  keys: { place: "Space", back: "Esc", remove: "X", rotate: "R", cycle: "Q E", factory: "Tab", move: "WASD" },
  pad: { place: "A", back: "B", remove: "X", rotate: "RT", cycle: "LB RB", factory: "Y", move: "Stick" },
};
const HULLS = { 1: "Ride-on", 2: "Combine", 3: "Conglomerate" };
const MEMOS = [
  "Thank you for growing with us.",
  "This is not a promotion. Please keep driving.",
  "The board has noticed you. This is good.",
  "Your targets have been adjusted to reflect your success.",
  "Some of the lawn has complained. We have thanked it for its feedback.",
  "A reminder that nature is a competitor.",
  "You are now too large for the shed. The shed has been processed.",
];
const FLOORS = ["Factory floor", "Inside a subsidiary", "Inside a subsidiary of a subsidiary"];
// What has to be eaten to finish each size class, once there's nothing left to grow into.
const COURSE = { 2: "The weather", 3: "The river" };

const LAST = {
  1: "One more bar and we merge. You may feel some pressure.",
  2: "There is one item left on the menu. It will need shooting down, and it strikes where you are heading.",
  3: "Start at the wet end. It will send swells down to discuss this. Shoot them flat and swallow them.",
};

const list = (names) => (names.length < 2 ? names.join("") : `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`);
const plural = (name) => (/(s|Woodland)$/.test(name) ? name : name === "Goose" ? "Geese" : name === "Local Thunderstorm" ? "Local Thunderstorms" : `${name}s`);

export class Hud {
  constructor(game, view, sound) {
    this.game = game;
    this.view = view;
    this.sound = sound;
    this.device = "keys";
    this.root = document.querySelector("#hud");
    this.root.innerHTML = `<div class="alarm"></div><div class="pointer" hidden><i></i><b></b></div><div class="claim" hidden></div><div class="label"></div><div class="screen"></div>`;
    this.alarm = this.root.querySelector(".alarm");
    this.pointer = this.root.querySelector(".pointer");
    this.receipt = this.root.querySelector(".claim");
    this.label = this.root.querySelector(".label");
    this.screen = this.root.querySelector(".screen");
    this.written = new Map();
    this.root.addEventListener("click", (event) => this.click(event));
    this.root.addEventListener("pointermove", (event) => {
      // Cards turning up under a mouse that's lying still don't count as pointing.
      const spot = `${event.clientX} ${event.clientY}`;
      const moved = this.spot && this.spot !== spot;
      this.spot = spot;
      const card = moved && event.target.closest("[data-card]");
      if (card && game.mode === "pick") game.menu = Number(card.dataset.card);
    });
  }

  setDevice(device) {
    this.device = device;
  }

  click(event) {
    const { game } = this;
    const target = event.target.closest("[data-do]");
    if (!target) return;
    const { do: act, value } = target.dataset;
    if (act === "card") game.choose(Number(value));
    else if (act === "hold") game.builder?.hold(value);
    else if (act === "press") game.press(value), game.release(value);
    else if (act === "menu") (game.sure &&= game.menu === Number(value)), (game.menu = Number(value)), game.press("place");
  }

  // The highlighted card shows its machine working. The others hold still.
  demonstrate() {
    const { game } = this;
    if (game.mode !== "pick") return;
    if (this.dealt !== game.cards) {
      this.dealt = game.cards;
      this.demos = game.cards.map((card) => new Demo(card, game.defs));
      this.demos.forEach((demo) => demo.pause());
      this.showing = -1;
    }
    if (this.showing !== game.menu) {
      this.demos[this.showing]?.pause();
      this.showing = game.menu;
      this.demos[this.showing].reset();
    }
    this.demos[this.showing].tick();
  }

  advance(events) {
    this.demonstrate();
    if (this.claim && --this.claim.t <= 0) this.claim = null;
    for (const { type, by, amount } of events) {
      if (type !== "hurt") continue;
      const same = this.claim?.by === by;
      this.claim = { by, amount: amount + (same ? this.claim.amount : 0), t: 100 };
    }
  }

  write(element, html) {
    if (this.written.get(element) === html) return;
    this.written.set(element, html);
    element.innerHTML = html;
  }

  key(action) {
    return `<kbd>${BUTTONS[this.device][action]}</kbd>`;
  }

  draw() {
    const { game } = this;
    this.root.dataset.mode = game.mode;
    const showLabel = ["drive", "pick", "paused"].includes(game.mode);
    this.label.hidden = !showLabel;
    const low = game.hp < HULL.hp * 0.35;
    this.alarm.hidden = game.mode !== "drive" || !(low || this.claim?.t > 88);
    this.alarm.classList.toggle("low", low);
    if (showLabel) this.write(this.label, this.facts());
    this.point();
    this.bill();
    const screens = { title: this.title, pick: this.pick, build: this.build, paused: this.paused, folding: this.folding, dead: this.report, won: this.report };
    this.write(this.screen, screens[game.mode]?.call(this) || "");
    if (game.mode === "pick" && this.dealt === game.cards) for (const canvas of this.screen.querySelectorAll("canvas")) this.demos[canvas.dataset.demo].paint(canvas);
  }

  // The last thing on the menu, once you've grown enough to eat it.
  get lastCourse() {
    const { game } = this;
    const last = game.river ? game.river.end : game.creatures.find((creature) => creature.boss);
    return last && isEdible(game, last) ? last : null;
  }

  // What just hit you and how hard, over the hull, because that's where you're looking.
  bill() {
    const { game, claim } = this;
    this.receipt.hidden = game.mode !== "drive" || !claim;
    if (this.receipt.hidden) return;
    const { x, y } = this.view.onScreen(game.player.x, game.half * 2.1, game.player.y - game.half * 1.2);
    this.write(this.receipt, `${claim.by} −${Math.max(1, Math.round(claim.amount))}%`);
    this.receipt.style.left = `${50 + x * 50}%`;
    this.receipt.style.top = `${50 - y * 50}%`;
  }

  // The last thing on the menu, when it's off the edge of the screen.
  point() {
    const { game } = this;
    const prey = game.mode === "drive" && this.lastCourse;
    const spot = prey && this.view.onScreen(prey.x, 2, prey.y);
    const far = spot ? Math.max(Math.abs(spot.x), Math.abs(spot.y)) : 0;
    this.pointer.hidden = far < 1.1;
    if (far < 1.1) return;
    this.write(this.pointer.lastChild, prey.flow ? "The wet end" : COURSE[2]);
    const off = far / 0.86;
    this.pointer.style.left = `${50 + (spot.x / off) * 50}%`;
    this.pointer.style.top = `${50 - (spot.y / off) * 50}%`;
    this.pointer.firstChild.style.transform = `rotate(${Math.atan2(-spot.y * innerHeight, spot.x * innerWidth)}rad)`;
  }

  facts() {
    const { game } = this;
    const hull = Math.ceil(game.hp);
    const need = game.need;
    const growth = need === Infinity ? 100 : Math.min(100, Math.floor((game.growth / need) * 100));
    const last = need === Infinity;
    const prey = last ? this.lastCourse : null;
    const left = prey?.left ?? prey?.kind.helpings;
    const order = prey?.flow ? `${Math.ceil((game.river.nodes.length / game.river.whole) * 100)}% left` : left ? `${left} ${left > 1 ? "helpings" : "helping"}, ${prey.state === "sunk" ? "served" : "aloft"}` : "";
    return `
      <h2>Harvest Facts</h2>
      <p class="serving"><span>${HULLS[game.tier]}</span><span>Level ${game.level} of ${LEVELS}</span></p>
      <div class="row hull ${hull < 35 ? "low" : ""}"><b>Hull</b><i><u style="width:${hull}%"></u></i><b>${hull}%</b></div>
      <div class="row"><b>${game.level === LEVELS && !last ? "Merger" : "Growth"}</b><i><u style="width:${growth}%"></u></i><b>${last ? "Full" : `${growth}%`}</b></div>
      ${last ? `<p class="order"><b>${COURSE[game.tier]}</b><span>${order}</span></p>` : ""}
      <p class="hint">${this.key("factory")} Factory ${this.device === "keys" ? "<kbd>M</kbd> Sound" : ""}</p>`;
  }

  title() {
    return `<div class="poster">
      <p class="over">Now everywhere</p>
      <h1>Wholly<br>Owned<br>Subsidiary</h1>
      <p class="under">You are a lawnmower. We see potential.</p>
      <p class="go">${this.key("place")} Begin growth</p>
      <p class="small">${this.key("move")} drives. The machine looks after the shooting.</p>
    </div>`;
  }

  pick() {
    const { game } = this;
    const cards = game.cards.map((part, i) => {
      const info = PARTS[part.split(":")[0]];
      const name = part.startsWith("sub") ? "Franchise" : info.name;
      const does = part.startsWith("sub") ? `Another working copy of ${game.defs[part.split(":")[1]].name}. Change one and you change them all.` : info.does;
      return `<button class="card ${i === game.menu ? "on" : ""}" data-do="card" data-value="${i}" data-card="${i}">
        ${partIcon(part)}<h3>${name}</h3><p>${does}</p><canvas data-demo="${i}"></canvas></button>`;
    });
    const news = game.news.length ? `<p class="news"><b>${list(game.news.map(plural))}</b> ${game.news.length > 1 || !/land$/.test(game.news[0]) ? "have" : "has"} been reclassified as produce.${game.level === LEVELS ? `<br>${LAST[game.tier]}` : ""}</p>` : `<p class="news">${game.level === LEVELS ? LAST[game.tier] : MEMOS[(game.level + game.tier) % MEMOS.length]}</p>`;
    return `<div class="picks"><h1>Level ${game.level}</h1>${news}<div class="cards">${cards.join("")}</div>
      <p class="keys">${this.key("place")} Take it</p></div>`;
  }

  build() {
    const { builder, defs } = this.game;
    const top = builder.path.length === 1;
    const def = builder.def;
    const rows = builder.tray.map((hand) => {
      const name = hand.startsWith("sub") ? defs[hand.split(":")[1]].name : PARTS[hand].name;
      const count = builder.count(hand);
      return `<button class="part ${hand === builder.hand ? "on" : ""}" data-do="hold" data-value="${hand}">${partIcon(hand)}<span>${name}</span><b>${count === Infinity ? "" : count}</b></button>`;
    });
    const under = builder.cell;
    const about = under && (under.part === "sub" || (under.part !== "belt" && builder.hand === "belt")) ? under.part : builder.hand.split(":")[0];
    const sides = top ? builder.report.fired : builder.report.sides;
    const post = top ? 0 : builder.report.posted.flatMap((list) => list || []).reduce((sum, { rate }) => sum + rate, 0);
    const out = [["Left", 3], ["Right", 1], ["Back", 2]].map(([name, side]) => {
      const goods = sides[side].slice(0, 2);
      const rate = sides[side].reduce((sum, { rate }) => sum + rate, 0);
      return `<div class="out"><b>${name}</b><span class="goods">${goods.map(({ product }) => productIcon(product)).join("")}</span><span class="what${goods.length ? "" : " none"}">${goods.length ? goods.map(({ product }) => describe(product, 4 - goods.length)).join(", ") : "Nothing"}</span><b>${goods.length ? `${Math.round(rate * 60)}/min` : ""}</b></div>`;
    });
    const { repair, dividend } = builder.report;
    const game = this.game;
    const each = (kind, rate, whole, most) => (top && whole < Infinity ? `, up to ${Math.max(1, Math.round(Math.min(most, game.worth(kind, rate) / whole) * 6000))}% a minute` : "");
    const desks = [
      repair && `Mends hull${each("repair", repair, HULL.hp, MEND.most / HULL.hp)}`,
      dividend ? `Pays growth${each("dividend", dividend, game.need, PAYOUT.most)}` : def.cells.some((cell) => cell?.part === "dividend") && "Pays growth for whatever gets stuck",
      post && `Posts ${Math.round(post * 60)}/min straight out of the hull`,
    ].filter(Boolean);
    // Where you are, from the hull inward.
    const trail = builder.path.slice(0, -1).map((id) => defs[id].name).join(" › ");
    const inside = top ? "" : `<p class="copies">In ${trail}. Every copy changes with it.</p>`;
    return `<div class="desk">
      <header><p>${FLOORS[builder.path.length - 1]}</p><h2>${def.name}</h2>${inside}</header>
      <section class="${rows.length > 5 ? "many" : ""}" style="--deep:${Math.ceil(rows.length / 2) + 1}"><h4>Parts</h4>${rows.join("")}</section>
      <section class="about"><h4>${PARTS[about].name}</h4><p>${about === "sub" && !builder.fits(builder.hand) ? "A company may not own itself. Legal has checked." : PARTS[about].does}</p>${under?.part === "sub" ? `<p>${this.key("place")} looks inside.</p>` : ""}</section>
      <section><h4 class="two"><span>${top ? "Fired from the hull" : "Leaves this factory"}</span><span>At most</span></h4>${out.join("")}${desks.map((line) => `<p class="desks">${line}</p>`).join("")}</section>
      ${top ? `<div class="spare"><i></i><section class="made"><h4>Ingredients</h4>${[["F", "Fibre", "Grass, shrubs, trees"], ["P", "Protein", "Animals"], ["S", "Sugar", "Flowers, wasps, weather"]].map(([kind, name, from]) => `<p>${productIcon(raw(kind))}<b>${name}</b><span>${from}</span></p>`).join("")}</section></div>` : ""}
      <footer>
        <p>${this.key("place")} place or drag</p><p>${this.key("remove")} lift out</p><p>${this.key("rotate")} turn</p><p>${this.key("cycle")} change part</p>${top && game.returnable ? `<p class="again">${this.key("back")} back to the offers</p>` : ""}
        <button class="go" data-do="press" data-value="${top ? "factory" : "back"}">${this.key(top ? "factory" : "back")} ${top ? "Back to work" : "Back out"}</button>
      </footer></div>`;
  }

  paused() {
    const { menu, sure } = this.game;
    return `<div class="notice"><h1>On a break</h1><p>Unpaid.</p>
      <button class="line ${menu === 0 ? "on" : ""}" data-do="menu" data-value="0">Keep growing</button>
      <button class="line ${menu === 1 ? "on" : ""}" data-do="menu" data-value="1">${sure && menu === 1 ? "Press again to dissolve" : "Dissolve and start again"}</button></div>`;
  }

  folding() {
    const { game } = this;
    if (game.modeTicks < FOLD_TICKS * 0.52) return "";
    return `<div class="stamp"><p>Effective immediately</p><h1>${game.defs[game.tier - 1].name}</h1><p>is a wholly owned subsidiary</p></div>`;
  }

  report() {
    const { game } = this;
    const { stats } = game;
    const won = game.mode === "won";
    const river = game.killer === "River" ? "The River" : `A ${game.killer}`;
    const eaten = Object.entries(stats.eaten).sort((a, b) => b[1] - a[1]);
    const best = Object.values(stats.fired).sort((a, b) => b.count * b.product.price - a.count * a.product.price)[0];
    const time = `${Math.floor(stats.ticks / 3600)}:${String(Math.floor(stats.ticks / 60) % 60).padStart(2, "0")}`;
    const row = (name, value) => `<div class="fact"><span>${name}</span><b>${value}</b></div>`;
    return `<div class="notice wide">
      <h1>${won ? "You have drunk the river" : "Liquidated"}</h1>
      <p>${won ? "All of it, back to the spring. The map is being reprinted without it." : `${river} has acquired a controlling interest in your hull.`}</p>
      ${row("Time trading", time)}
      ${row("Reached", `${HULLS[game.tier]}, level ${game.level}`)}
      ${row(`${GROUND[game.tier].name}, left bare`, `${Math.round(stats.bare * 100)}%`)}
      ${row("Sales", stats.shots.toLocaleString("en"))}
      ${best ? row("Top earner", describe(best.product)) : ""}
      ${eaten.slice(0, 5).map(([name, count]) => row(`${plural(name)} processed`, count)).join("")}
      ${row("Swallowed and thrown away", `${Math.round((stats.spilledMass / Math.max(1, stats.swallowedMass)) * 100)}%`)}
      <p class="go">${this.key("place")} Incorporate again</p></div>`;
  }
}
