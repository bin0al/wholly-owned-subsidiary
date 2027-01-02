// The last level-up screen, which isn't yours. Something else holds the cursor and is choosing
// between three cards. It stays longest on whatever is turning out the most, and takes the first
// one it has looked at for long enough. All you can do about it is work.
import { RIVALS, allure } from "../data/rivals.js";
import { REVIEW, TICK } from "../data/tuning.js";
import { survey } from "./factory.js";

export class Review {
  constructor(game) {
    const { rng } = game;
    // Those who haven't been beaten yet come first.
    const bought = (name) => game.progress.parts.includes(RIVALS[name].part);
    const [free, owned] = [Object.keys(RIVALS).filter((name) => !bought(name)), Object.keys(RIVALS).filter(bought)];
    const draw = (names) => names.splice(rng.int(names.length), 1)[0];
    this.you = rng.int(3);
    this.cards = [0, 1, 2].map((i) => (i === this.you ? "you" : draw(free.length ? free : owned)));
    this.interest = [0, 0, 0]; // how much of its mind is made up, for each card
    this.menu = 0;
    this.age = 0; // ticks
    this.output = 0; // what you've turned out lately, in mass a second
    const { fired, repair } = survey(game.defs, game.topId, 20);
    this.mends = repair > 0;
    // And what this same factory turns out on a steady diet, so a small one hard at work beats a big one idling.
    this.par = Math.max(1, fired.flatMap((side) => side || []).reduce((sum, { product, rate }) => sum + product.mass * rate, 0));
    this.read = 1; // how many cards it has been over
    this.wait = REVIEW.read;
    this.look = null; // the card it's having a second look at
    this.doubted = false;
    this.taken = null;
    this.after = 0; // ticks since it chose
  }

  // Everything that leaves the hull counts, for a while.
  ship(mass) {
    this.output += mass / REVIEW.memory;
  }

  get seconds() {
    return Math.max(0, this.age / 60 - REVIEW.open);
  }

  pull(i) {
    return i === this.you ? Math.sqrt(this.output / this.par) : allure(RIVALS[this.cards[i]], this.seconds);
  }

  step(game) {
    this.age++;
    this.output *= 1 - TICK / REVIEW.memory;
    if (this.taken !== null) return this.after++;
    if (this.age < REVIEW.open * 60) return; // the cards are still being dealt
    const { menu, interest } = this;
    interest[menu] += (TICK / REVIEW.full) * Math.max(REVIEW.slowest, Math.min(REVIEW.fastest, this.pull(menu)));
    if (interest[menu] >= 1) {
      interest[menu] = 1;
      this.taken = menu;
      game.emit("taken", { card: this.cards[menu] });
      return;
    }
    this.wait -= TICK;
    if (this.wait > 0) return;
    const next = this.choose(menu, interest);
    if (next === menu) return void (this.wait = REVIEW.think);
    // One card at a time, as anyone would.
    this.menu += Math.sign(next - menu);
    this.wait = this.menu !== next ? REVIEW.step : this.read <= 3 ? REVIEW.read : this.look === null ? REVIEW.think * 2 : REVIEW.doubt;
    game.emit("ponder", { card: this.cards[this.menu] });
  }

  choose(menu, interest) {
    if (this.read < 3) return this.read++;
    this.read = 4;
    if (this.look !== null) {
      if (menu !== this.look) return this.look;
      this.look = null;
    }
    const best = [0, 1, 2].reduce((top, i) => (this.pull(i) > this.pull(top) * REVIEW.sway ? i : top), menu);
    // Nearly sure is when everyone goes back to check the other one.
    if (best === menu && !this.doubted && interest[menu] > REVIEW.sure) {
      this.doubted = true;
      const others = [0, 1, 2].filter((i) => i !== menu);
      return (this.look = interest[others[0]] >= interest[others[1]] ? others[0] : others[1]);
    }
    return best;
  }
}
