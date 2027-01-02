// Sound, all of it made here: till noises, machinery, and in-store music. A folded
// factory's tune keeps playing on top, two octaves up and four times as fast. Whatever is
// folding you has the same tune, two octaves down and four times as slow.
import { FOLD_TICKS } from "../data/tuning.js";

const SAVE = "wholly-owned-subsidiary/settings";
const note = (n) => 440 * 2 ** ((n - 69) / 12);
// Root, then the chord above it. Two bars of eight steps each.
const CHORDS = [
  [48, [64, 67, 71]], [45, [60, 64, 67]], [50, [65, 69, 72]], [43, [65, 71, 74]],
  [52, [62, 67, 71]], [45, [61, 67, 71]], [50, [60, 65, 69]], [43, [64, 69, 71]],
];
const TUNE = [79, 0, 76, 74, 0, 72, 0, 71, 72, 0, 0, 67, 0, 69, 0, 0, 77, 0, 74, 72, 0, 69, 0, 71, 74, 0, 0, 71, 0, 67, 0, 0, 79, 0, 78, 79, 0, 83, 0, 79, 76, 0, 73, 0, 76, 0, 79, 0, 77, 0, 76, 74, 0, 72, 0, 69, 71, 0, 0, 74, 0, 0, 0, 0];

export class Sound {
  constructor(game, { silent }) {
    this.game = game;
    this.last = {};
    this.edits = 0;
    this.streak = 0;
    this.off = false;
    try {
      this.off = JSON.parse(localStorage.getItem(SAVE) || "{}").off === true;
    } catch {}
    if (silent) return;
    const wake = () => this.wake();
    addEventListener("keydown", (event) => {
      wake();
      if (event.code === "KeyM" && !event.repeat) this.toggle();
    });
    addEventListener("pointerdown", wake);
    addEventListener("gamepadconnected", wake);
  }

  wake() {
    if (this.ctx) return this.ctx.state === "suspended" && this.ctx.resume();
    const ctx = (this.ctx = new AudioContext());
    this.main = ctx.createGain();
    this.main.gain.value = this.off ? 0 : 0.55;
    const limit = ctx.createDynamicsCompressor();
    this.main.connect(limit).connect(ctx.destination);
    this.tone = ctx.createBiquadFilter();
    this.tone.type = "lowpass";
    this.tone.frequency.value = 5200;
    this.music = ctx.createGain();
    this.music.gain.value = 0.34;
    this.music.connect(this.tone).connect(this.main);
    const length = ctx.sampleRate;
    this.hiss = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = this.hiss.getChannelData(0);
    for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;
    this.next = ctx.currentTime + 0.1;
    this.beat = 0;
  }

  toggle() {
    this.off = !this.off;
    this.main?.gain.setTargetAtTime(this.off ? 0 : 0.55, this.ctx.currentTime, 0.03);
    try {
      localStorage.setItem(SAVE, JSON.stringify({ version: 1, off: this.off }));
    } catch {}
  }

  beep(pitch, length, { type = "sine", gain = 0.1, to = pitch, at = this.ctx.currentTime, into = this.main, pan = 0 } = {}) {
    const { ctx } = this;
    const osc = ctx.createOscillator();
    const level = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(pitch, at);
    if (to !== pitch) osc.frequency.exponentialRampToValueAtTime(to, at + length);
    level.gain.setValueAtTime(0.0001, at);
    level.gain.linearRampToValueAtTime(gain, at + 0.004);
    level.gain.exponentialRampToValueAtTime(0.0001, at + length);
    if (pan) {
      const side = ctx.createStereoPanner();
      side.pan.value = pan;
      osc.connect(level).connect(side).connect(into);
    } else osc.connect(level).connect(into);
    osc.start(at);
    osc.stop(at + length + 0.02);
  }

  noise(length, { pitch = 1200, q = 0.8, gain = 0.1, type = "bandpass", at = this.ctx.currentTime, into = this.main } = {}) {
    const { ctx } = this;
    const source = ctx.createBufferSource();
    const shape = ctx.createBiquadFilter();
    const level = ctx.createGain();
    source.buffer = this.hiss;
    shape.type = type;
    shape.frequency.value = pitch;
    shape.Q.value = q;
    level.gain.setValueAtTime(gain, at);
    level.gain.exponentialRampToValueAtTime(0.0001, at + length);
    source.connect(shape).connect(level).connect(into);
    source.start(at, Math.random() * 0.5, length + 0.05);
  }

  // A crowd of the same sound turns to mush, so each kind has a shortest gap.
  ready(name, gap) {
    const now = this.ctx.currentTime;
    if (now - (this.last[name] ?? -1) < gap) return false;
    this.last[name] = now;
    return true;
  }

  advance(events) {
    if (!this.ctx || this.ctx.state !== "running") return;
    const { game } = this;
    for (const event of events) this.play(event);
    if (game.mode === "folding" && game.modeTicks === Math.floor(FOLD_TICKS / 2)) this.stamp();
    if (game.mode === "noticed" && game.modeTicks === 70) {
      this.beep(52, 3.2, { type: "triangle", gain: 0.3, to: 34 });
      this.noise(3, { pitch: 110, gain: 0.5, type: "lowpass" });
    }
    if (game.mode === "build" && game.builder.edits !== this.edits) {
      this.edits = game.builder.edits;
      if (this.edits && this.ready("edit", 0.04)) this.noise(0.05, { pitch: 1900, q: 3, gain: 0.35 }), this.beep(190, 0.06, { type: "square", gain: 0.05 });
    }
    this.playMusic();
  }

  stamp() {
    this.beep(90, 0.9, { type: "square", gain: 0.3, to: 28 });
    this.noise(0.5, { pitch: 300, gain: 0.5, type: "lowpass" });
  }

  play(event) {
    const now = this.ctx.currentTime;
    switch (event.type) {
      case "fire":
        if (this.ready("fire", 0.05)) this.beep({ F: 330, P: 220, S: 440 }[event.kind], 0.09, { type: "triangle", gain: 0.1, to: 90, pan: [0, 0.4, 0, -0.4][event.side] });
        break;
      case "open":
        if (!this.ready(event.op, 0.06)) break;
        if (event.op === "fry") this.noise(0.35, { pitch: 5200, q: 0.5, gain: 0.07 });
        else if (event.op === "fizz") this.noise(0.22, { pitch: 420, gain: 0.32, type: "lowpass" }), this.beep(900, 0.12, { to: 2200, gain: 0.03 });
        else if (event.op === "brand") this.beep(1320, 0.18, { gain: 0.045 }), this.beep(1980, 0.22, { gain: 0.03, at: now + 0.05 });
        else if (event.op === "fun") for (const i of [0, 1, 2]) this.beep(700 + i * 160, 0.05, { type: "square", gain: 0.022, at: now + i * 0.035 });
        else if (event.op === "ice") this.beep(2600, 0.2, { gain: 0.04, to: 3400 }), this.noise(0.08, { pitch: 7000, gain: 0.05 });
        else if (event.op === "shop") this.beep(1568, 0.09, { type: "square", gain: 0.03 }), this.beep(2093, 0.3, { type: "square", gain: 0.03, at: now + 0.08 });
        else if (event.op === "spin") this.beep(587, 0.1, { type: "triangle", gain: 0.06, to: 880 }), this.beep(1175, 0.16, { gain: 0.025, at: now + 0.06 });
        else if (event.op === "pull") this.beep(520, 0.42, { type: "triangle", gain: 0.1, to: 70 }), this.noise(0.4, { pitch: 900, q: 2, gain: 0.05 });
        else if (event.op === "twin") for (const i of [0, 1]) this.beep(1480, 0.045, { type: "square", gain: 0.02, at: now + i * 0.07 });
        else if (event.op === "crate") this.noise(0.1, { pitch: 260, q: 1.6, gain: 0.4 });
        break;
      case "mow":
        if (this.ready("mow", 0.075)) this.noise(0.07, { pitch: 2400, q: 0.6, gain: 0.05 });
        break;
      case "eat":
        this.streak = now - (this.last.eat ?? 0) < 0.8 ? Math.min(9, this.streak + 1) : 0;
        if (this.ready("eat", 0.05)) this.beep(note(84 + [0, 2, 4, 7, 9, 12, 14, 16, 19, 21][this.streak]), 0.07, { type: "square", gain: 0.05 });
        break;
      case "sunk":
        this.beep(note(67), 0.7, { type: "triangle", gain: 0.14, to: note(43) });
        this.noise(0.6, { pitch: 200, gain: 0.5, type: "lowpass" });
        break;
      case "bite":
        this.noise(0.35, { pitch: 300, gain: 0.6, type: "lowpass" });
        this.beep(note(72 + event.left * -3 + 12), 0.4, { type: "triangle", gain: 0.12, to: note(60) });
        break;
      case "gather":
        if (this.ready("gather", 0.05)) this.beep(note(79), 0.06, { gain: 0.06, to: note(86) });
        break;
      case "crash":
        if (this.ready("crash", 0.12)) this.beep(190, 0.12, { type: "square", gain: 0.035, to: 70 });
        break;
      case "returned":
        if (this.ready("returned", 0.16)) this.beep(420, 0.16, { type: "triangle", gain: 0.03, to: 840 });
        break;
      case "double":
        if (this.ready("double", 0.07)) this.beep(1760, 0.03, { type: "square", gain: 0.012 });
        break;
      case "winter":
        this.noise(1.1, { pitch: 6200, q: 0.4, gain: 0.16 });
        for (const [i, pitch] of [96, 91, 88, 84].entries()) this.beep(note(pitch), 0.5, { gain: 0.05, at: now + i * 0.07 });
        break;
      case "banned":
        this.beep(150, 0.16, { type: "square", gain: 0.16, to: 55 }), this.noise(0.12, { pitch: 500, gain: 0.35, type: "lowpass" });
        break;
      case "dealt":
        this.noise(0.09, { pitch: 3200, q: 0.8, gain: 0.12 });
        break;
      case "unable":
        this.beep(130, 0.12, { type: "square", gain: 0.05 });
        break;
      case "begin":
        this.noise(0.06, { pitch: 1400, q: 1.5, gain: 0.16 }), this.beep(210, 0.08, { type: "square", gain: 0.05, to: 120 });
        break;
      case "mend":
        if (this.ready("mend", 0.12)) this.beep(520, 0.08, { type: "square", gain: 0.02, to: 780 });
        break;
      case "dividend":
        if (this.ready("dividend", 0.12)) this.beep(1960, 0.05, { gain: 0.03 }), this.beep(2620, 0.14, { gain: 0.03, at: now + 0.05 });
        break;
      case "kill":
        if (this.ready("kill", 0.05)) this.beep(260, 0.12, { type: "triangle", gain: 0.12, to: 60 });
        break;
      case "hurt":
        if (this.ready("hurt", 0.08)) this.beep(120, 0.25, { type: "sawtooth", gain: 0.16, to: 45 }), this.noise(0.14, { pitch: 700, gain: 0.25 });
        break;
      case "wake":
        this.beep(38, 1.5, { type: "sawtooth", gain: 0.22, to: 74 });
        this.noise(1.3, { pitch: 140, gain: 0.6, type: "lowpass" });
        break;
      case "slam":
        this.beep(70, 0.5, { type: "triangle", gain: 0.4, to: 26 });
        this.noise(0.4, { pitch: 220, gain: 0.6, type: "lowpass" });
        break;
      case "erupt":
        if (this.ready("erupt", 0.07)) this.beep(110, 0.16, { type: "triangle", gain: 0.2, to: 320 }), this.noise(0.12, { pitch: 480, gain: 0.25 });
        break;
      case "uproot":
        if (this.ready("uproot", 0.06)) this.noise(0.09, { pitch: 900, q: 2.4, gain: 0.16 }), this.beep(150, 0.07, { type: "sawtooth", gain: 0.03, to: 95 });
        break;
      case "dry":
        if (this.ready("dry", 0.15)) this.noise(0.5, { pitch: 6200, q: 0.4, gain: 0.08 });
        break;
      case "course":
        this.noise(1.6, { pitch: 380, q: 0.5, gain: 0.14 });
        break;
      case "swell":
        this.beep(46, 0.9, { type: "triangle", gain: 0.16, to: 92 });
        this.noise(0.9, { pitch: 300, q: 0.6, gain: 0.2, type: "lowpass" });
        break;
      case "surge":
        this.noise(0.7, { pitch: 420, q: 0.5, gain: 0.6, type: "lowpass" });
        this.beep(150, 0.4, { type: "triangle", gain: 0.2, to: 50 });
        break;
      case "ebb":
        this.noise(0.35, { pitch: 2400, q: 0.6, gain: 0.12 });
        break;
      case "drink":
        // Up a step at a time, all the way to the spring.
        this.beep(note(52 + [0, 2, 4, 7, 9][event.left % 5] + 12 * ((60 - Math.min(60, event.left)) / 20 | 0)), 0.16, { type: "triangle", gain: 0.16, to: note(64 + (event.left % 5)) });
        this.noise(0.16, { pitch: 620, q: 1.4, gain: 0.22 });
        break;
      case "level":
        [76, 72, 79, 84].forEach((n, i) => this.beep(note(n), 0.7, { gain: 0.11, at: now + i * 0.16 }));
        break;
      case "mode":
        // Its level-up jingle, which is yours.
        if (event.mode === "review") [76, 72, 79, 84].forEach((n, i) => this.beep(note(n - 24), 2.6, { type: "triangle", gain: 0.24, at: now + i * 0.64 }));
        if (event.mode === "passed") [76, 72].forEach((n, i) => this.beep(note(n), 0.8, { gain: 0.12, at: now + i * 0.3 }));
        break;
      case "ponder":
        this.beep(104, 0.22, { type: "triangle", gain: 0.3, to: 62 });
        this.noise(0.12, { pitch: 180, gain: 0.35, type: "lowpass" });
        break;
      case "refused":
        // A button that isn't wired to anything.
        if (this.ready("refused", 0.2)) this.noise(0.05, { pitch: 900, q: 3, gain: 0.35 }), this.beep(196, 0.16, { type: "triangle", gain: 0.16, to: 147 });
        break;
      case "taken":
        this.noise(0.4, { pitch: 150, q: 2, gain: 0.8 });
        this.beep(80, 0.5, { type: "triangle", gain: 0.35, to: 40 });
        break;
      case "acquired":
        this.stamp();
        break;
      case "keep":
        this.beep(1568, 0.07, { type: "square", gain: 0.03 });
        this.beep(2093, 0.2, { type: "square", gain: 0.03, at: now + 0.07 });
        break;
      case "chosen":
        this.noise(0.08, { pitch: 600, q: 2, gain: 0.5 });
        break;
      case "fold":
        this.beep(60, (FOLD_TICKS / 120) * 0.95, { type: "sawtooth", gain: 0.05, to: 240 });
        break;
      case "lightning":
        if (this.ready("lightning", 0.1)) this.noise(0.12, { pitch: 3000, gain: 0.35 }), this.noise(0.8, { pitch: 160, gain: 0.5, type: "lowpass" });
        break;
      case "dead":
        [67, 66, 65, 60].forEach((n, i) => this.beep(note(n), 0.5, { type: "triangle", gain: 0.13, at: now + i * 0.24 }));
        break;
      case "won":
        [72, 76, 79, 84, 79, 84, 88].forEach((n, i) => this.beep(note(n), 0.6, { type: "triangle", gain: 0.12, at: now + i * 0.13 }));
        break;
    }
  }

  // Sixteen notes in the time of one is a single voice running, not sixteen instruments.
  trill(tune, beat, pace, at, step, into) {
    const { ctx } = this;
    const osc = ctx.createOscillator();
    const level = ctx.createGain();
    osc.type = "square";
    for (let i = 0; i < pace; i++) {
      const n = tune[(beat * pace + i) % tune.length];
      const when = at + (i * step) / pace;
      level.gain.setValueAtTime(n ? 0.006 : 0, when);
      if (n) osc.frequency.setValueAtTime(note(n + 36), when);
    }
    osc.connect(level).connect(into);
    osc.start(at);
    osc.stop(at + step);
  }

  playMusic() {
    const { ctx, game } = this;
    const step = 60 / 112 / 2;
    if (this.next < ctx.currentTime - 0.3) this.next = ctx.currentTime + 0.05; // the tab was asleep
    // Muffled while you're at the desk, as if through a wall, and under something enormous.
    const looming = game.mode === "review" || (game.mode === "noticed" && game.modeTicks > 60);
    this.tone.frequency.setTargetAtTime(looming || ["build", "pick", "paused"].includes(game.mode) ? 750 : 5200, ctx.currentTime, looming ? 0.6 : 0.15);
    // Once you're a tile as well, your own tune is one of the tiny ones.
    const layers = game.record?.ending === "picked" ? game.record.tier + 1 : game.tier;
    if (game.mode !== "review") this.theirs = 0;
    while (this.next < ctx.currentTime + 0.14) {
      const { beat } = this;
      const at = this.next + (beat % 2 ? step * 0.12 : 0);
      const [root, chord] = CHORDS[Math.floor(beat / 8) % CHORDS.length];
      const into = this.music;
      const eighth = beat % 8;
      if ([0, 3, 4, 7].includes(eighth)) this.beep(note(root - (eighth === 4 ? 5 : 0)), 0.32, { type: "triangle", gain: 0.32, at, into });
      if ([1, 3, 6].includes(eighth)) for (const n of chord) this.beep(note(n), 0.36, { gain: 0.085, at, into });
      this.noise(0.045, { pitch: 7600, q: 0.7, gain: eighth % 4 === 2 ? 0.11 : 0.045, at, into });
      const tune = TUNE[beat % TUNE.length];
      if (tune && Math.floor(beat / TUNE.length) % 2 === 0) this.beep(note(tune), 0.5, { gain: 0.13, at, into });
      for (let depth = 1; depth < layers; depth++) {
        if (depth > 1) {
          this.trill(TUNE, beat, 4 ** depth, at, step, into);
          continue;
        }
        const pace = 4 ** depth;
        for (let i = 0; i < pace; i++) {
          const tiny = TUNE[(beat * pace + i) % TUNE.length];
          if (tiny) this.beep(note(tiny + 24), 0.05, { type: "square", gain: 0.014, at: at + (i * step) / pace, into });
        }
      }
      if (game.mode === "review" && this.theirs++ % 4 === 0) {
        const slow = TUNE[((this.theirs - 1) / 4) % TUNE.length];
        if (slow) this.beep(note(slow - 24), 1.9, { type: "triangle", gain: 0.17, at });
        if (this.theirs % 16 === 1) this.beep(note(CHORDS[Math.floor(this.theirs / 32) % CHORDS.length][0] - 12), 3.4, { type: "triangle", gain: 0.22, at });
      }
      this.beat++;
      this.next += step;
    }
  }
}
