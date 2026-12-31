// The other two cards on the last screen, in the same flat inks as the rest: a small picture for
// the corner and a window that shows the thing doing what it does. `s` runs from 0 to 1 and back,
// and 1 is when whoever is choosing likes it best.
import { RIVALS, swing } from "../data/rivals.js";
import { sketch } from "./icons.js";

const [INK, PAPER, BOARD, SEA, FOAM, LUSH, DARK, ICE, STEEL] = ["#1c1a1f", "#f4ecd9", "#d9b988", "#2f9aa3", "#57b7b4", "#2f8f55", "#1f5f4a", "#bfe9f7", "#565d6b"];

const disc = (g, x, y, r, ink) => {
  g.fillStyle = ink;
  g.beginPath();
  g.arc(x, y, r, 0, 7);
  g.fill();
};
const shape = (g, points, ink, line = 0) => {
  g.beginPath();
  for (const [x, y] of points) g.lineTo(x, y);
  g.closePath();
  g.fillStyle = ink;
  g.fill();
  if (!line) return;
  g.lineWidth = line;
  g.strokeStyle = INK;
  g.stroke();
};
const house = (g, x, y, s, wall = PAPER) => {
  shape(g, [[x - s, y], [x - s, y - s * 1.1], [x, y - s * 1.9], [x + s, y - s * 1.1], [x + s, y]], wall, s * 0.16);
  g.fillStyle = INK;
  g.fillRect(x - s * 0.22, y - s * 0.75, s * 0.44, s * 0.75);
};
const moon = (g, x, y, r) => {
  disc(g, x, y, r * 1.06, INK);
  disc(g, x, y, r, PAPER);
  for (const [dx, dy, size] of [[-0.35, -0.3, 0.24], [0.3, 0.12, 0.3], [-0.2, 0.42, 0.16], [0.36, -0.46, 0.12]]) disc(g, x + dx * r, y + dy * r, size * r, "#d8cfb9");
};

// One side of a coastline: every stretch of it is made of four smaller ones.
function crinkle(points, depth) {
  if (!depth) return points;
  const out = [];
  points.forEach(([x, y], i) => {
    out.push([x, y]);
    const next = points[i + 1];
    if (!next) return;
    const [dx, dy] = [(next[0] - x) / 3, (next[1] - y) / 3];
    out.push([x + dx, y + dy], [x + dx * 1.5 + dy * 0.866, y + dy * 1.5 - dx * 0.866], [x + dx * 2, y + dy * 2]);
  });
  return crinkle(out, depth - 1);
}

const WINDOWS = {
  moon(g, w, h, t, s, { pull }) {
    g.fillStyle = "#2a2733";
    g.fillRect(0, 0, w, h);
    for (let i = 0; i < 26; i++) disc(g, ((i * 0.618) % 1) * w, ((i * 0.377) % 1) * h * 0.6, h * (i % 5 ? 0.005 : 0.01), PAPER);
    const way = (t / pull.every) % 1;
    moon(g, w * (way * 1.5 - 0.25), h * (0.26 + (way - 0.5) ** 2 * 1.3), h * 0.15);
    const level = h * (0.83 - 0.27 * s);
    g.fillStyle = BOARD;
    g.fillRect(0, h * 0.86, w, h * 0.14);
    [0.14, 0.34, 0.6, 0.83].forEach((x, i) => {
      const float = Math.max(0, h * 0.87 - level - h * 0.05);
      g.save();
      g.translate(w * x, h * 0.88 - float);
      g.rotate(float ? Math.sin(t * 1.7 + i * 2) * 0.09 : 0);
      house(g, 0, 0, h * 0.062, i % 2 ? PAPER : "#f39a9a");
      g.restore();
    });
    g.beginPath();
    g.moveTo(0, h);
    for (let x = 0; x <= w; x += w / 40) g.lineTo(x, level + Math.sin(x / (w * 0.05) + t * 2) * h * 0.008);
    g.lineTo(w, h);
    g.fillStyle = SEA;
    g.globalAlpha = 0.86;
    g.fill();
    g.globalAlpha = 1;
    g.strokeStyle = FOAM;
    g.lineWidth = h * 0.014;
    g.stroke();
  },

  winter(g, w, h, t, s) {
    const cold = Math.min(1, s * 1.35);
    g.fillStyle = "#7fb9c4";
    g.fillRect(0, 0, w, h);
    g.fillStyle = LUSH;
    g.fillRect(0, h * 0.68, w, h * 0.32);
    // The frost comes in from the left, and goes the same way.
    const paint = (frozen) => {
      if (frozen) (g.fillStyle = ICE), g.fillRect(0, 0, w, h * 0.7), (g.fillStyle = PAPER), g.fillRect(0, h * 0.68, w, h * 0.32);
      [[0.1, 0.8, 0.2], [0.27, 0.74, 0.15], [0.74, 0.75, 0.16], [0.9, 0.84, 0.22]].forEach(([x, y, size]) => {
        g.fillStyle = "#7a5a3c";
        g.fillRect(w * x - h * 0.014, h * y, h * 0.028, h * 0.05);
        for (const k of [0, 1]) shape(g, [[w * x - h * size * (0.42 - k * 0.1), h * (y - k * size * 0.42)], [w * x, h * (y - size * (0.75 + k * 0.5))], [w * x + h * size * (0.42 - k * 0.1), h * (y - k * size * 0.42)]], frozen ? (k ? PAPER : "#dfeef0") : DARK, h * 0.01);
      });
      house(g, w * 0.5, h * 0.87, h * 0.1, frozen ? ICE : BOARD);
      if (frozen) shape(g, [[w * 0.5 - h * 0.12, h * 0.77], [w * 0.5, h * 0.67], [w * 0.5 + h * 0.12, h * 0.77], [w * 0.5, h * 0.71]], PAPER, h * 0.008);
    };
    paint(false);
    g.save();
    g.beginPath();
    g.rect(0, 0, w * cold, h);
    g.clip();
    paint(true);
    g.restore();
    for (let i = 0; i < 60 * cold; i++) disc(g, ((i * 0.618 + Math.sin(t * 0.8 + i) * 0.02) % 1) * w, ((i * 0.377 + t * (0.1 + (i % 4) * 0.03)) % 1) * h, h * (0.006 + (i % 3) * 0.004), PAPER);
  },

  gravity(g, w, h, t, s) {
    g.fillStyle = BOARD;
    g.fillRect(0, 0, w, h);
    const close = s ** 1.4;
    g.strokeStyle = "#c09c67";
    g.lineWidth = h * 0.008;
    for (let r = 1; r < 7; r++) {
      g.beginPath();
      g.arc(w / 2, h / 2, h * 0.12 * r * (1 - close * 0.25), 0, 7);
      g.stroke();
    }
    for (let i = 0; i < 17; i++) {
      const angle = i * 2.4;
      const packed = h * 0.068 * Math.sqrt(i + 0.4);
      const far = packed + (h * (0.42 + (i % 4) * 0.1) - packed) * (1 - close);
      const size = h * (0.034 + (i % 3) * 0.008);
      g.save();
      g.translate(w / 2 + Math.cos(angle + close * 0.5) * far * 1.15, h / 2 + Math.sin(angle + close * 0.5) * far);
      g.rotate(i + t * 0.4 * (1 - close));
      if (i % 5 === 0) house(g, 0, size * 0.9, size);
      else if (i % 5 === 1) disc(g, 0, 0, size * 1.1, INK), disc(g, 0, 0, size * 0.92, "#f39a9a"), disc(g, 0, 0, size * 0.36, PAPER);
      else if (i % 5 === 2) shape(g, [[-size, -size], [size, -size], [size, size], [-size, size]], "#b8854f", h * 0.008);
      else if (i % 5 === 3) shape(g, [[0, -size * 1.4], [size, size], [-size, size]], DARK, h * 0.008);
      else shape(g, [[-size * 1.2, -size * 0.8], [size * 1.2, -size * 0.8], [size * 1.2, size * 0.8], [-size * 1.2, size * 0.8]], "#79bf3d", h * 0.008);
      g.restore();
    }
  },

  // Always the same coast, however close you get.
  coast(g, w, h, t, s, { pull }) {
    g.fillStyle = SEA;
    g.fillRect(0, 0, w, h);
    const zoom = 3 ** ((t / pull.every) % 1);
    const span = w * 2.4;
    // The first third of the line looks exactly like the whole of it, so that's where to look.
    g.beginPath();
    for (const [x, y] of crinkle([[0, 0], [span, 0]], 5)) g.lineTo(x * zoom - w * 0.1, y * zoom + h * 0.8);
    g.lineTo(span * zoom, h * 2);
    g.lineTo(-w, h * 2);
    g.lineTo(-w, h * 0.8);
    g.closePath();
    for (const [ink, wide] of [[FOAM, 0.085], [BOARD, 0.042]]) {
      g.strokeStyle = ink;
      g.lineWidth = h * wide;
      g.stroke();
    }
    g.fillStyle = LUSH;
    g.fill();
  },

  tuesday(g, w, h, t, s, { pull }) {
    g.fillStyle = BOARD;
    g.fillRect(0, 0, w, h);
    const days = ["SAT", "SUN", "MON", "TUE", "WED", "THU", "FRI"];
    const turn = ((t / pull.every) % 1) * 7;
    const day = Math.floor(turn);
    const off = Math.max(0, (turn - day - 0.72) / 0.28);
    const page = (name, lift) => {
      const wide = h * 0.62;
      g.save();
      g.translate(w * 0.33, h * 0.5 - lift * lift * h);
      g.rotate(-lift * 0.5);
      const big = name === "TUE" ? 1.08 : 1;
      g.scale(big, big);
      g.fillStyle = PAPER;
      g.fillRect(-wide / 2, -wide / 2, wide, wide);
      g.lineWidth = h * 0.014;
      g.strokeStyle = INK;
      g.strokeRect(-wide / 2, -wide / 2, wide, wide);
      g.fillStyle = INK;
      g.fillRect(-wide / 2, -wide / 2, wide, wide * 0.2);
      g.font = `900 ${wide * 0.36}px "Arial Black", Arial, sans-serif`;
      g.textAlign = "center";
      g.textBaseline = "middle";
      g.fillText(name, 0, wide * 0.13, wide * 0.92);
      g.restore();
    };
    page(days[(day + 1) % 7], 0);
    page(days[day], off);
    // Everyone inside it.
    const [x0, wide] = [w * 0.62, w * 0.3];
    g.fillStyle = STEEL;
    g.fillRect(x0, h * 0.12, wide, h * 0.88);
    g.strokeStyle = INK;
    g.lineWidth = h * 0.014;
    g.strokeRect(x0, h * 0.12, wide, h);
    const busy = days[day] === "SAT" || days[day] === "SUN" ? 0.12 : days[day] === "TUE" ? 1 : 0.6;
    for (let i = 0; i < 20; i++) {
      g.fillStyle = (i * 0.618) % 1 < busy ? "#ffd21c" : "#3a3f4b";
      g.fillRect(x0 + wide * (0.1 + (i % 4) * 0.215), h * (0.19 + Math.floor(i / 4) * 0.16), wide * 0.15, h * 0.09);
    }
  },
};

const ICONS = {
  moon: (g) => moon(g, 0, 0, 38),
  winter(g) {
    g.fillStyle = ICE;
    g.fillRect(-41, -41, 82, 82);
    g.lineWidth = 4;
    g.strokeStyle = INK;
    g.strokeRect(-41, -41, 82, 82);
    for (let i = 0; i < 3; i++) {
      g.save();
      g.rotate((i * Math.PI) / 3);
      g.fillStyle = "#3d8fb0";
      g.fillRect(-32, -4, 64, 8);
      for (const x of [-22, 22]) g.fillRect(x - 3, -11, 6, 22);
      g.restore();
    }
  },
  gravity(g) {
    g.fillStyle = BOARD;
    g.fillRect(-41, -41, 82, 82);
    g.lineWidth = 4;
    g.strokeStyle = INK;
    g.strokeRect(-41, -41, 82, 82);
    disc(g, 0, 0, 11, INK);
    for (let i = 0; i < 4; i++) {
      g.save();
      g.rotate((i * Math.PI) / 2 + Math.PI / 4);
      shape(g, [[17, 0], [33, -9], [33, -4], [48, -4], [48, 4], [33, 4], [33, 9]], INK);
      g.restore();
    }
  },
  coast(g) {
    g.fillStyle = SEA;
    g.fillRect(-41, -41, 82, 82);
    shape(g, [...crinkle([[-41, 20], [41, 20]], 3), [41, 41], [-41, 41]], LUSH, 3);
    g.lineWidth = 4;
    g.strokeStyle = INK;
    g.strokeRect(-41, -41, 82, 82);
  },
  tuesday(g) {
    g.fillStyle = PAPER;
    g.fillRect(-38, -38, 76, 76);
    g.lineWidth = 4;
    g.strokeStyle = INK;
    g.strokeRect(-38, -38, 76, 76);
    g.fillStyle = INK;
    g.fillRect(-38, -38, 76, 18);
    g.font = '900 34px "Arial Black", Arial, sans-serif';
    g.textAlign = "center";
    g.fillText("TUE", 0, 24, 66);
  },
};

export const rivalIcon = (name) => sketch(`rival ${name}`, ICONS[name]);

export function paintRival(canvas, name, seconds) {
  const ratio = Math.min(devicePixelRatio, 2);
  const width = Math.round(canvas.clientWidth * ratio);
  const height = Math.round(canvas.clientHeight * ratio);
  if (!width) return;
  if (canvas.width !== width || canvas.height !== height) Object.assign(canvas, { width, height });
  const g = canvas.getContext("2d");
  g.lineJoin = "round";
  WINDOWS[name](g, width, height, seconds, swing(RIVALS[name], seconds), RIVALS[name]);
}
