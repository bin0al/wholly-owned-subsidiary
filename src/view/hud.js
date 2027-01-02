// The paperwork: every bit of text on screen. Rewritten only when it changes.
import { GROUND, HULL, LEVELS, FOLD_TICKS, MEND, PAYOUT, REVIEW, WINTER } from "../data/tuning.js";
import { PARTS } from "../data/parts.js";
import { describe, raw } from "../sim/product.js";
import { isEdible } from "../sim/creatures.js";
import { BARE, FENCE, WATER } from "../sim/ground.js";
import { RIVALS } from "../data/rivals.js";
import { STARTS } from "../data/starts.js";
import { allowance, choices } from "../sim/progress.js";
import { paintHull, partIcon, productIcon, sketch } from "./icons.js";
import { guestOf, isGuest } from "../sim/company.js";
import { show } from "./demo.js";
import { paintPlate } from "./plate.js";
import { paintRival, rivalIcon } from "./rivals.js";

const BUTTONS = {
  keys: { place: "Space", back: "Esc", remove: "X", rotate: "R", cycle: "Q E", factory: "Tab", move: "WASD", sides: "A D" },
  pad: { place: "A", back: "B", remove: "X", rotate: "RT", cycle: "LB RB", factory: "Y", move: "Stick", sides: "Stick" },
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
const COUNT = { 1: "one", 2: "two", 3: "three", 4: "four", 5: "five", 6: "six", 7: "seven", 8: "eight", 9: "nine" };
// What has to be eaten to finish each size class, once there's nothing left to grow into.
const COURSE = { 2: "The weather", 3: "The river" };

const LAST = {
  1: "One more bar and we merge. You may feel some pressure.",
  2: "There is one item left on the menu. It will need shooting down, and it strikes where you are heading.",
  3: "Start at the wet end. It will send swells down to discuss this. Shoot them flat and swallow them.",
};

const count = (n) => (COUNT[n] ? COUNT[n][0].toUpperCase() + COUNT[n].slice(1) : String(n));
const list = (names) => (names.length < 2 ? names.join("") : `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`);
const plural = (name) => (/(s|Woodland)$/.test(name) ? name : name === "Goose" ? "Geese" : name === "Local Thunderstorm" ? "Local Thunderstorms" : `${name}s`);

// A rival in the middle of a sentence.
const called = ({ name }) => name.replace(/^(The|A) /, (word) => word.toLowerCase());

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
    this.root.addEventListener("contextmenu", (event) => {
      event.preventDefault();
      const card = event.target.closest("[data-card]");
      if (card && game.mode === "pick") game.ban(Number(card.dataset.card));
    });
    // Clicking a card that isn't yours to take gets an answer. Anywhere else it's the wheel.
    addEventListener("pointerdown", ({ clientX, clientY }) => {
      if (game.mode !== "review") return;
      const over = [...this.screen.querySelectorAll(".offer:not(.mine)")].some((offer) => {
        const { left, right, top, bottom } = offer.getBoundingClientRect();
        return clientX > left && clientX < right && clientY > top && clientY < bottom;
      });
      if (over) game.press("place");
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
    else if (act === "ban") game.ban(game.menu);
    else if (act === "hold") game.builder?.hold(value);
    else if (act === "press") game.press(value), game.release(value);
    else if (act === "menu") (game.sure &&= game.menu === Number(value)), (game.menu = Number(value)), (game.tapped = -Infinity), game.press("place");
  }

  // The highlighted card shows its machine working. The others hold still.
  demonstrate() {
    const { game } = this;
    if (game.mode !== "pick") return;
    if (this.dealt !== game.cards) {
      this.dealt = game.cards;
      // A card that replaced another leaves the rest as they were.
      const old = new Map((this.shown || []).map((card, i) => [card, this.demos[i]]));
      this.demos = game.cards.map((card) => (game.modeTicks > 1 && old.get(card)) || show(card, game));
      this.demos.forEach((demo) => demo.pause());
      this.shown = game.cards;
      this.showing = -1;
    }
    if (this.showing !== game.menu) {
      this.demos[this.showing]?.pause();
      this.showing = game.menu;
      this.demos[this.showing].reset();
    }
    this.demos.forEach((demo, i) => (i === this.showing || demo.alive) && demo.tick());
  }

  advance(events) {
    this.demonstrate();
    if (this.claim && --this.claim.t <= 0) this.claim = null;
    if (this.kept > 0) this.kept--;
    if (this.refused > 0) this.refused--;
    for (const { type, by, amount } of events) {
      if (type === "keep") this.keep();
      if (type === "refused") this.refused = 170;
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
    const showLabel = ["drive", "pick", "paused", "noticed"].includes(game.mode);
    this.label.hidden = !showLabel;
    const low = game.hp < HULL.hp * 0.35;
    this.alarm.hidden = game.mode !== "drive" || !(low || this.claim?.t > 88);
    this.alarm.classList.toggle("low", low);
    if (showLabel) this.write(this.label, this.facts());
    this.point();
    this.bill();
    const screens = { title: this.title, pick: this.pick, build: this.build, paused: this.paused, folding: this.folding, dead: this.report, won: this.report, review: this.review, picked: this.picked, passed: this.passed };
    this.write(this.screen, screens[game.mode]?.call(this) || "");
    this.view.window = null;
    if (game.mode === "review") this.consider();
    if (game.mode === "won" || game.mode === "dead") this.drawPlate();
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
    const order = game.mode === "noticed" ? "0% left" : prey?.flow ? `${Math.ceil((game.river.nodes.length / game.river.whole) * 100)}% left` : left ? `${left} ${left > 1 ? "helpings" : "helping"}, ${prey.state === "sunk" ? "served" : "aloft"}` : "";
    return `
      <h2>Harvest Facts</h2>
      <p class="serving"><span>${HULLS[game.tier]}</span><span>Level ${game.level} of ${LEVELS}</span></p>
      <div class="row hull ${hull < 35 ? "low" : ""}"><b>Hull</b><i><u style="width:${hull}%"></u></i><b>${hull}%</b></div>
      <div class="row"><b>${game.level === LEVELS && !last ? "Merger" : "Growth"}</b><i><u style="width:${growth}%"></u></i><b>${last ? "Full" : `${growth}%`}</b></div>
      ${last ? `<p class="order"><b>${COURSE[game.tier]}</b><span>${order}</span></p>` : ""}
      <p class="hint">${game.mode === "noticed" ? "" : `${this.key("factory")} Factory`} ${this.device === "keys" ? "<kbd>M</kbd> Sound" : ""}</p>`;
  }

  title() {
    const { game } = this;
    const [last] = game.progress.companies;
    const all = choices(game.progress);
    const { name, does } = STARTS[game.start];
    const arrow = (way, sign) => `<button data-do="press" data-value="${way}">${sign}</button>`;
    const begin = all.length > 1 ? `<div class="start"><p>${arrow("left", "‹")}<b>${name}</b>${arrow("right", "›")}</p><p class="small">${does}</p></div>` : "";
    return `<div class="poster">
      <p class="over">Now everywhere</p>
      <h1>Wholly<br>Owned<br>Subsidiary</h1>
      <p class="under">You are a lawnmower. We see potential.</p>
      ${last ? `<p class="applied">One application received: <b>${last.name}</b>.</p>` : ""}
      ${begin}
      <p class="go">${this.key("place")} Begin growth${begin && ` ${this.key("sides")} <span>Other machines</span>`}</p>
      <p class="small">${this.key("move")} drives. The machine looks after the shooting.</p>
    </div>`;
  }

  pick() {
    const { game } = this;
    const cards = game.cards.map((part, i) => {
      const info = PARTS[part.split(":")[0]];
      const old = guestOf(part) && game.guest;
      const name = old ? old.name : part.startsWith("sub") ? "Franchise" : info.name;
      const does = old
        ? `Your old company, still running as you left it. ${count(old.factories)} ${old.factories > 1 ? "factories" : "factory"}, one tile. Its enemies come with it.`
        : part.startsWith("sub") ? `Another working copy of ${game.defs[part.split(":")[1]].name}. Change one and you change them all.` : info.does;
      const struck = game.struck?.index === i;
      const mark = struck ? `<b class="stamp">Discontinued</b>` : game.fresh.includes(part) ? `<b class="fresh">New</b>` : "";
      return `<button class="card ${old ? "old" : ""} ${i === game.menu ? "on" : ""} ${struck ? "struck" : ""}" data-do="card" data-value="${i}" data-card="${i}">
        ${mark}${old ? `<b class="self">You</b>` : partIcon(part)}<h3>${name}</h3><p>${does}</p><canvas data-demo="${i}"></canvas></button>`;
    });
    const news = game.news.length ? `<p class="news"><b>${list(game.news.map(plural))}</b> ${game.news.length > 1 || !/land$/.test(game.news[0]) ? "have" : "has"} been reclassified as produce.${game.level === LEVELS ? `<br>${LAST[game.tier]}` : ""}</p>` : `<p class="news">${game.level === LEVELS ? LAST[game.tier] : MEMOS[(game.level + game.tier) % MEMOS.length]}</p>`;
    return `<div class="picks"><h1>Level ${game.level}</h1>${news}<div class="cards">${cards.join("")}</div>
      <p class="keys"><span>${this.key("place")} Take it</span><button class="${game.bans ? "" : "none"}" data-do="ban">${this.key("remove")} Discontinue it for this run <i>${game.bans || "none"} left</i></button></p></div>`;
  }

  build() {
    const { builder, defs } = this.game;
    const top = builder.path.length === 1;
    const def = builder.def;
    const rows = builder.tray.map((hand) => {
      const name = hand.startsWith("sub") ? defs[hand.split(":")[1]].name : PARTS[hand].name;
      const count = builder.count(hand);
      return `<button class="part ${hand === builder.hand ? "on" : ""}" data-do="hold" data-value="${hand}">${partIcon(hand)}<span>${name}</span><b>${count === Infinity ? (this.game.gained.includes(hand) ? "New" : "") : count}</b></button>`;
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
    const { repair, dividend, winter, returned } = builder.report;
    const game = this.game;
    const each = (kind, rate, whole, most) => (top && whole < Infinity ? `, up to ${Math.max(1, Math.round(Math.min(most, game.worth(kind, rate) / whole) * 6000))}% a minute` : "");
    const desks = [
      repair && `Mends hull${each("repair", repair, HULL.hp, MEND.most / HULL.hp)}`,
      dividend ? `Pays growth${each("dividend", dividend, game.need, PAYOUT.most)}` : def.cells.some((cell) => cell?.part === "dividend") && "Pays growth for whatever gets stuck",
      winter && `Freezes everything outside${top ? `, every ${Math.round(Math.max(WINTER.every, WINTER.every / game.cold(winter)))} seconds` : ""}`,
      returned && `Puts ${Math.max(1, Math.round(returned * 60))}/min back in at the front`,
      post && `Posts ${Math.round(post * 60)}/min straight out of the hull`,
    ].filter(Boolean);
    // Where you are, from the hull inward.
    const names = builder.path.slice(0, -1).map((id) => defs[id].name);
    if (names.length > 3) names.splice(1, names.length - 2, "…");
    const inside = top ? "" : `<p class="copies">In ${names.join(" › ")}. ${isGuest(def) && def.top ? "There's only one of it." : "Every copy changes with it."}</p>`;
    const sub = about === "sub" && (under?.sub || builder.hand.split(":")[1]);
    const say = about !== "sub" ? PARTS[about].does
      : builder.cardboard ? "A cardboard cut-out of your old company. Goods pass it by. The real one is in the first copy of this factory."
      : !under?.sub && !builder.fits(builder.hand) ? "A company may not own itself. Legal has checked."
      : isGuest(defs[sub]) && defs[sub].top ? `Your old company, in one tile. ${game.tier > 1 ? "What's put in loose comes out loose, and crates come out as crates. There's only one, so franchises get a cardboard cut-out." : "It makes what it made when you left it, out of what you eat now."}`
      : PARTS.sub.does;
    return `<div class="desk">
      <header><p>${FLOORS[builder.path.length - 1] || `${count(builder.path.length - 1)} floors down`}</p><h2>${def.name}</h2>${inside}</header>
      <section class="${rows.length > 5 ? "many" : ""}" style="--deep:${Math.ceil(rows.length / 2) + 1}"><h4>Parts</h4>${rows.join("")}</section>
      <section class="about"><h4>${sub && isGuest(defs[sub]) ? defs[sub].name : PARTS[about].name}</h4><p>${say}</p>${under?.part === "sub" && !builder.cardboard ? `<p>${this.key("place")} looks inside.</p>` : ""}</section>
      <section><h4 class="two"><span>${top ? "Fired from the hull" : "Leaves this factory"}</span><span>At most</span></h4>${out.join("")}${desks.map((line) => `<p class="desks">${line}</p>`).join("")}</section>
      ${top ? "" : `<div class="spare"><i></i><section class="crates"><h4>Crates</h4><p>Opened on the way in. Any layer around one goes around each thing in it. On the way out, every four things from one side are packed in a new one.</p></section></div>`}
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

  // The level-up screen of whoever has the cursor now. It's written once; everything that moves is set by `consider`.
  review() {
    const { game } = this;
    const { review } = game;
    const cards = review.cards.map((card, i) => {
      const mine = i === review.you;
      const { name, does } = mine ? { name: game.defs[game.topId].name, does: "" } : RIVALS[card];
      return `<div class="offer ${mine ? "mine" : ""}">
        <div class="top">${mine ? `${partIcon("sub")}<b class="self">You</b>` : rivalIcon(card)}<h3>${name}</h3><p>${does}</p></div>
        <div class="pane">${mine ? `<div class="glass"><span class="yours">${this.key("move")} Look busy<i></i></span></div>` : `<canvas class="glass" data-rival="${card}"></canvas>`}</div>
        <div class="interest"><b>Interest</b><i><u></u></i><b></b></div></div>`;
    });
    const blades = Array.from({ length: 13 }, (_, i) => {
      const x = i * 135 - 30 + ((i * 47) % 60);
      const tall = 560 + ((i * 211) % 330);
      return `<path d="M${x - 75} 940 L${x + ((i * 83) % 190) - 95} ${940 - tall} L${x + 75} 940 Z" fill="${["#1a4a36", "#1d5a3c", "#164030"][i % 3]}"/><path d="M${x + 12} 940 L${x + ((i * 83) % 190) - 95} ${940 - tall} L${x + 75} 940 Z" fill="url(#dots)"/>`;
    });
    return `<div class="review">
      <div class="yard"><svg viewBox="0 0 1600 900" preserveAspectRatio="xMidYMax slice"><defs><pattern id="dots" width="26" height="26" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><circle cx="13" cy="13" r="8.5" fill="#0f2c22"/></pattern></defs>${blades.join("")}</svg></div>
      <div class="head"><p class="whose">Something larger than you has reached</p><h1>Level 2</h1><p class="news"><b>Regions</b> have been reclassified as produce. <b>You</b> are one of its three offers.</p></div>
      <div class="cards">${cards.join("")}</div>
      <p class="keys"><kbd class="odd"><i></i></kbd><span></span></p></div>`;
  }

  // What whoever has the cursor is up to, so nobody takes it for their own.
  musing() {
    const { review } = this.game;
    const { you, menu, cards, interest, read, look } = review;
    if (this.refused > 0) return `This isn't your cursor. You are the card ${["on the left", "in the middle", "on the right"][you]}.`;
    const it = menu === you ? "you" : RIVALS[cards[menu]].name.replace(/^(The|A) /, (word) => word.toLowerCase());
    const busy = menu === you ? " Look busy." : "";
    if (interest[menu] > 0.85) return `It has nearly decided on ${it}.${busy}`;
    if (look === menu) return `It is having another look at ${it}.${busy}`;
    return `It is ${read <= 3 ? "reading about" : "considering"} ${it}.${busy}`;
  }

  // Where everything on that screen is right now. The window on your card is a hole, and the game shows through it.
  consider() {
    const { game, screen, view } = this;
    const { review } = game;
    const { age, after, taken, you, menu } = review;
    const offers = [...screen.querySelectorAll(".offer")];
    // What it says about you is what you've been doing for the last minute.
    if (age % 30 < 2 || !this.said) this.said = this.pitch();
    this.write(offers[you].querySelector("p"), this.said);
    const arrow = screen.querySelector(".yours i");
    const way = this.greener();
    arrow.hidden = way === null;
    if (way !== null) arrow.style.transform = `rotate(${way}rad)`;
    const ease = (from, to, now = age) => {
      const t = Math.max(0, Math.min(1, (now - from) / (to - from)));
      return 1 - (1 - t) ** 3;
    };
    const fall = (from, to) => Math.max(0, Math.min(1, (after - from) / (to - from))) ** 2;
    const picked = taken === you;
    const begun = age >= REVIEW.open * 60;
    offers.forEach((offer, i) => {
      const on = begun && i === menu;
      offer.classList.toggle("on", on);
      let [x, y, size] = [0, 0, 1];
      if (i === you) {
        const land = ease(44, 56);
        size = 1 + (1 - land) * 0.12;
        offer.style.visibility = age < 44 || (picked && after > 26) ? "hidden" : "visible";
      } else x = (1 - ease(116 + i * 7, 150 + i * 7)) * (i < you ? -130 : 130);
      if (taken !== null && i !== taken) y = fall(picked ? 6 : 24, picked ? 44 : 66) * 130;
      if (taken === i) size = 1 + ease(0, 12, after) * 0.04;
      if (taken === i && !picked) y = -fall(62, 88) * 150;
      offer.style.transform = `translate(${x}vw, ${y}vh) translateY(${on ? -0.6 : 0}rem) scale(${size})`;
      const share = Math.round(review.interest[i] * 100);
      offer.querySelector("u").style.width = `${review.interest[i] * 100}%`;
      const count = offer.querySelector(".interest b:last-child");
      if (count.textContent !== `${share}%`) count.textContent = `${share}%`;
    });
    const gone = taken === null ? 1 : 1 - ease(4, 20, after);
    screen.querySelector(".head").style.opacity = ease(50, 68) * gone;
    const keys = screen.querySelector(".keys");
    keys.style.opacity = (begun || this.refused > 0 ? 1 : 0) * gone;
    keys.classList.toggle("refused", this.refused > 0);
    keys.style.transform = `translateX(${this.refused > 150 ? Math.sin(this.refused * 1.3) * (this.refused - 150) * 0.03 : 0}rem)`;
    if (taken === null) this.write(keys.lastChild, this.musing());
    for (const canvas of screen.querySelectorAll("canvas")) paintRival(canvas, canvas.dataset.rival, review.seconds);
    screen.querySelector("svg").style.transform = `scale(1.04) skewX(${Math.sin(age / 190) * 1.1}deg)`;

    // From the whole screen down to the window, and out again if you're the one.
    const { left, top, width, height } = offers[you].querySelector(".glass").getBoundingClientRect();
    const open = picked ? 1 - ease(26, 58, after) : 1;
    const shut = ease(0, 46) * open;
    const mix = (from, to) => from + (to - from) * shut;
    const hole = { x: mix(0, left), y: mix(0, top), w: mix(innerWidth, width), h: mix(innerHeight, height) };
    view.window = shut > 0 ? hole : null;
    const [x0, y0, x1, y1] = [hole.x, hole.y, hole.x + hole.w, hole.y + hole.h].map((n) => `${n.toFixed(1)}px`);
    screen.querySelector(".yard").style.clipPath = `polygon(evenodd, 0 0, 100% 0, 100% 100%, 0 100%, 0 0, ${x0} ${y0}, ${x1} ${y0}, ${x1} ${y1}, ${x0} ${y1}, ${x0} ${y0})`;
  }

  pitch() {
    const { goods, mends, inside } = this.game.pitch();
    const fires = goods.map(({ name, sides }) => `${name.replace(/-Pack$/, "-Packs")} from the ${list(sides.map((side) => ["", "right", "back", "left"][side]))}`);
    const more = inside && `Has ${inside > 1 ? `${COUNT[inside] || inside} more factories` : "another factory"} inside, still running.`;
    // A name broken at its hyphen is hard to read.
    return ["Eats land.", `Fires ${list(fires) || "nothing"}.`, mends && "Mends itself.", more].filter(Boolean).join(" ").replaceAll("-", "\u2011");
  }

  // The way to uncut land, when there's hardly any ahead and the window is too small to see it. Null when you're doing fine.
  greener() {
    const { game } = this;
    const { player, half, ground, modeTicks } = game;
    if (this.wayAt !== undefined && Math.abs(modeTicks - this.wayAt) < 8) return this.way;
    this.wayAt = modeTicks;
    const uncut = (angle, far) => {
      let sum = 0;
      for (let d = half + 1; d < far; d += 1.5) {
        const type = ground.at(player.x + Math.cos(angle) * d, player.y + Math.sin(angle) * d);
        if (type > BARE && type !== FENCE && type !== WATER) sum += 1 / (d + 4);
      }
      return sum;
    };
    const angles = Array.from({ length: 24 }, (_, i) => (i / 24) * Math.PI * 2);
    const worth = angles.map((angle) => uncut(angle, 26));
    const best = worth.indexOf(Math.max(...worth));
    const ahead = uncut(player.a, half + 12) / Math.max(0.01, uncut(angles[best], half + 12));
    // Once it's showing, it stays until you're well on the way.
    return (this.way = worth[best] && ahead < (this.way === null || this.way === undefined ? 0.4 : 0.8) ? angles[best] : null);
  }

  // It took you. The same notice you gave everyone else.
  picked() {
    const { game } = this;
    const { modeTicks } = game;
    if (game.settled) return this.turnPage();
    if (modeTicks < 6) return `<div class="slam"></div>`;
    if (modeTicks < 24 || modeTicks > 330) return "";
    return `<div class="stamp"><p>Effective immediately</p><h1>${game.record.name}</h1><p>is a wholly owned subsidiary</p></div>`;
  }

  passed() {
    const { game } = this;
    if (game.modeTicks < 40) return "";
    return `<div class="stamp"><p>The position has been filled by</p><h1>${RIVALS[game.record.chosen].name}</h1><p>We will keep you on file</p></div>${game.settled ? this.turnPage() : ""}`;
  }

  turnPage() {
    return `<p class="page">${this.key("place")} Read the annual report</p>`;
  }

  report() {
    const { game } = this;
    const { menu, record } = game;
    const { ending, stats, tier, level, chosen } = record;
    const killer = game.killer === "River" ? "The River" : `A ${game.killer}`;
    const [title, line] = {
      dead: ["Liquidated", `${killer} has acquired a controlling interest in your hull.`],
      picked: ["Acquired", "You drank the river, and somebody noticed. Everything you built is still running, in one tile of something else."],
      passed: ["Passed over", `You drank the river, and somebody noticed. They went with ${RIVALS[chosen] && called(RIVALS[chosen])}. You remain independent, which is the word we are using.`],
    }[ending];
    const eaten = Object.entries(stats.eaten).sort((a, b) => b[1] - a[1]);
    const best = Object.values(stats.fired).sort((a, b) => b.count * b.product.price - a.count * a.product.price)[0];
    const time = `${Math.floor(stats.ticks / 3600)}:${String(Math.floor(stats.ticks / 60) % 60).padStart(2, "0")}`;
    const row = (name, value) => `<div class="fact"><span>${name}</span><b>${value}</b></div>`;
    const button = (i, name) => `<button class="line ${menu === i ? "on" : ""}" data-do="menu" data-value="${i}">${name}</button>`;
    return `<div class="report">
      <div class="side">
        <h1>${title}</h1>
        <p>${line}</p>
        ${this.gains()}
        <div class="facts">${row("Time trading", time)}
        ${row("Reached", `${HULLS[tier]}, level ${level}`)}
        ${row(`${GROUND[tier].name}, left bare`, `${Math.round(stats.bare * 100)}%`)}
        ${row("Sales", stats.shots.toLocaleString("en"))}
        ${best ? row("Top earner", describe(best.product)) : ""}
        ${eaten.filter(([name]) => name !== "River").slice(0, game.gained.length > 3 ? 1 : game.gained.length ? 3 : 5).map(([name, count]) => row(`${plural(name)} processed`, count.toLocaleString("en"))).join("")}
        ${row("Swallowed and thrown away", `${Math.round((stats.spilledMass / Math.max(1, stats.swallowedMass)) * 100)}%`)}</div>
        <div class="choices">${button(0, "Incorporate again")}${button(1, this.kept > 0 ? "Copy kept" : "Keep a copy of the picture")}<p>${this.key("place")} Choose</p></div>
      </div>
      <canvas class="plate"></canvas></div>`;
  }

  // What this run leaves for the next.
  gains() {
    const { game } = this;
    const { gained, progress } = game;
    if (!gained.length) return "";
    const from = Object.fromEntries(Object.values(RIVALS).map((rival) => [rival.part, called(rival)]));
    const rows = gained.filter((id) => PARTS[id]).map((id) => `<div>${partIcon(id)}<b>${PARTS[id].name}</b><span>${from[id] ? `Formerly ${from[id]}` : "As many as you like"}</span></div>`);
    const starts = gained.filter((id) => STARTS[id]).map((id) => STARTS[id].name);
    if (starts.length) rows.push(`<div class="wide">${sketch("start", paintHull)}<b>${list(starts)}</b><span>To set out with</span></div>`);
    const before = allowance({ parts: progress.parts.filter((part) => !gained.includes(part)) });
    const more = allowance(progress) - before;
    const left = Object.values(RIVALS).filter(({ part }) => !progress.parts.includes(part)).map(called);
    return `<div class="gains"><h4>Acquired for next time</h4>${rows.join("")}
      ${more > 0 ? `<p>And one more offer you can discontinue, every run.</p>` : ""}
      ${left.length && left.length < Object.keys(RIVALS).length ? `<p>Still independent: ${list(left)}.</p>` : ""}</div>`;
  }

  drawPlate() {
    const canvas = this.screen.querySelector(".plate");
    const ratio = Math.min(devicePixelRatio, 2);
    const [width, height] = [Math.round(canvas.clientWidth * ratio), Math.round(canvas.clientHeight * ratio)];
    if (!width) return;
    if (canvas.width !== width || canvas.height !== height) Object.assign(canvas, { width, height });
    paintPlate(canvas.getContext("2d"), width, height, this.game);
  }

  // The picture on its own, large enough to print.
  keep() {
    const canvas = Object.assign(document.createElement("canvas"), { width: 2240, height: 1700 });
    paintPlate(canvas.getContext("2d"), canvas.width, canvas.height, this.game);
    const { name } = this.game.record;
    canvas.toBlob((blob) => {
      const link = Object.assign(document.createElement("a"), { href: URL.createObjectURL(blob), download: `${name.replace(/[^\w& -]/g, "")}.png` });
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 4000);
    });
    this.kept = 150;
  }
}
