// Flat pictures of parts and products for the paperwork. They match what the
// same things look like from above on the belts.
import { CORES, LAYERS, PARTS } from "../data/parts.js";
import { peel } from "../sim/product.js";

const css = (hex) => `#${hex.toString(16).padStart(6, "0")}`;
const cache = new Map();
const SIZE = 96;

// A picture drawn once and kept, about 84 units across from the middle out.
export const sketch = (id, paint) => picture(id, paint);

function picture(id, paint) {
  if (!cache.has(id)) {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = SIZE;
    const g = canvas.getContext("2d");
    g.translate(SIZE / 2, SIZE / 2);
    g.lineJoin = "round";
    paint(g);
    cache.set(id, canvas.toDataURL());
  }
  return `<img class="icon" alt="" src="${cache.get(id)}">`;
}

function square(g, size, ink, line = 3) {
  g.fillStyle = css(ink);
  g.fillRect(-size / 2, -size / 2, size, size);
  if (!line) return;
  g.lineWidth = line;
  g.strokeStyle = "#1c1a1f";
  g.strokeRect(-size / 2, -size / 2, size, size);
}

function paintProduct(g, product, size, line = 3) {
  const { ops, heart } = peel(product);
  const step = ops.length > 3 ? 0.13 : 0.17;
  ops.slice(0, 5).forEach((op, i) => square(g, size * (1 - i * step), LAYERS[op].ink, line));
  const inside = size * (1 - Math.min(5, ops.length) * step) * (ops.length ? 0.82 : 0.8);
  if (heart.type === "core") {
    g.lineWidth = line;
    g.strokeStyle = "#1c1a1f";
    g.fillStyle = css(CORES[heart.kind].ink);
    g.beginPath();
    if (heart.kind === "P") g.arc(0, 0, inside / 2, 0, 7);
    else if (heart.kind === "S") g.rect(-inside * 0.42, -inside * 0.42, inside * 0.84, inside * 0.84);
    else g.rect(-inside / 2, -inside * 0.36, inside, inside * 0.72);
    g.fill();
    g.stroke();
    if (heart.kind === "P") {
      g.fillStyle = "#f4ecd9";
      g.beginPath();
      g.arc(0, 0, inside * 0.2, 0, 7);
      g.fill();
    } else if (heart.kind === "F") {
      g.fillStyle = "#4f8a24";
      for (const x of [-0.24, 0.16]) g.fillRect(inside * x, -inside * 0.36, inside * 0.08, inside * 0.72);
    }
    return;
  }
  square(g, inside * 1.1, 0xb8854f, line);
  const { items } = heart;
  // A crate of one thing shows that thing, big. Four small ones turn to soot.
  if (items.every((item) => item === items[0])) return paintProduct(g, items[0], inside * 0.86, line);
  items.forEach((item, i) => {
    const angle = (i / items.length) * Math.PI * 2 + Math.PI / 4;
    g.save();
    g.translate(Math.cos(angle) * inside * 0.36, Math.sin(angle) * inside * 0.36);
    paintProduct(g, item, inside * 0.44, Math.max(1, line - 1.4));
    g.restore();
  });
}

export const productIcon = (product) => picture(product.id, (g) => paintProduct(g, product, 84));

function arrow(g, x, y, turn, size = 12, ink = "#f4ecd9") {
  g.save();
  g.translate(x, y);
  g.rotate(turn);
  g.fillStyle = ink;
  g.beginPath();
  g.moveTo(size * 0.7, 0);
  g.lineTo(-size * 0.5, -size * 0.75);
  g.lineTo(-size * 0.5, size * 0.75);
  g.fill();
  g.restore();
}

const GLYPHS = {
  belt(g) {
    square(g, 80, 0x565d6b);
    for (const x of [-20, 4]) arrow(g, x, 0, 0, 20);
  },
  split(g) {
    square(g, 80, 0x565d6b);
    arrow(g, 24, 0, 0, 18);
    arrow(g, -4, -24, -Math.PI / 2, 18);
    arrow(g, -4, 24, Math.PI / 2, 18);
  },
  bridge(g) {
    square(g, 80, 0x565d6b);
    g.fillStyle = "#8e97a6";
    g.fillRect(-20, -40, 40, 80);
    g.fillStyle = "#f4ecd9";
    g.fillRect(-26, -40, 6, 80);
    g.fillRect(20, -40, 6, 80);
  },
  fry(g) {
    circle(g, 24, "#1c1a1f");
    circle(g, 17, "#ffc06b");
  },
  fizz(g) {
    for (const [x, y] of [[-14, -14], [14, -14], [0, 14]]) circle(g, 11, "#f4ecd9", x, y);
  },
  brand(g) {
    circle(g, 25, "#f4ecd9");
    circle(g, 13, css(LAYERS.brand.ink));
  },
  fun(g) {
    bars(g, 2, 58, 11, "#1c1a1f", Math.PI / 4);
  },
  ice(g) {
    bars(g, 3, 56, 9, "#3d8fb0", 0);
  },
  shop(g) {
    g.fillStyle = "#1c1a1f";
    g.fillRect(-25, 0, 5, 27);
    g.fillRect(20, 0, 5, 27);
    g.fillStyle = css(0xb8854f);
    g.fillRect(-27, 10, 54, 12);
    for (let i = 0; i < 5; i++) {
      g.fillStyle = i % 2 ? css(LAYERS.shop.ink) : "#f4ecd9";
      g.fillRect(-30 + i * 12, -25, 12, 26);
    }
  },
  unbox(g) {
    g.fillStyle = "#6e4c28";
    g.fillRect(-22, -8, 26, 30);
    g.fillStyle = "#b8854f";
    for (const [x, y, w, h] of [[-32, -8, 10, 30], [-22, -20, 26, 12], [-22, 22, 26, 8]]) g.fillRect(x, y, w, h);
    arrow(g, 20, 7, 0, 20, "#1c1a1f");
  },
  mail(g) {
    g.fillStyle = "#ffffff";
    g.strokeStyle = "#1c1a1f";
    g.lineWidth = 5;
    g.fillRect(-28, -19, 56, 38);
    g.strokeRect(-28, -19, 56, 38);
    g.beginPath();
    g.moveTo(-28, -19);
    g.lineTo(0, 6);
    g.lineTo(28, -19);
    g.stroke();
  },
  bundle(g) {
    g.fillStyle = "#d9b988";
    for (const y of [-34, 20]) g.fillRect(-26, y, 52, 14);
    g.fillStyle = "#6e4c28";
    g.fillRect(-22, -18, 44, 36);
  },
  repair(g) {
    g.fillStyle = "#f4ecd9";
    g.fillRect(-28, -9, 56, 18);
    g.fillRect(-9, -28, 18, 56);
  },
  dividend(g) {
    g.fillStyle = "#44414b";
    g.fillRect(-30, -30, 60, 60);
    circle(g, 18, "#ffffff");
    g.fillStyle = "#1c1a1f";
    g.fillRect(-3, -11, 6, 22);
  },
  sub: (g) => tile(g, 0x2b49d6, "#f4ecd9"),
  guest: (g) => tile(g, 0xf4ecd9, "#2b49d6"),
};

function tile(g, wall, front) {
  square(g, 80, wall);
  g.fillStyle = "#c9cdd6";
  g.fillRect(-32, -32, 64, 64);
  g.fillStyle = "#565d6b";
  for (const x of [-30, -4, 22]) g.fillRect(x, -32, 9, 40);
  g.fillRect(-32, 2, 64, 9);
  g.fillStyle = front;
  g.fillRect(-24, -40, 48, 8);
}

function circle(g, r, ink, x = 0, y = 0) {
  g.fillStyle = ink;
  g.beginPath();
  g.arc(x, y, r, 0, 7);
  g.fill();
}

function bars(g, count, length, width, ink, start) {
  g.fillStyle = ink;
  for (let i = 0; i < count; i++) {
    g.save();
    g.rotate(start + (i * Math.PI) / count);
    g.fillRect(-length / 2, -width / 2, length, width);
    g.restore();
  }
}

export const partIcon = (hand) => {
  const part = hand.startsWith("sub:g") ? "guest" : hand.split(":")[0];
  return picture(`part ${part}`, (g) => drawPart(g, part));
};

function drawPart(g, part) {
  if (!["belt", "split", "bridge", "sub", "guest"].includes(part)) square(g, 82, PARTS[part].ink, 4);
  GLYPHS[part](g);
}

// The same pictures on somebody else's canvas, centred on x, y.
export function paintGoods(g, product, x, y, size, line) {
  g.save();
  g.translate(x, y);
  paintProduct(g, product, size, line);
  g.restore();
}

export function paintPart(g, part, x, y, size, turn = 0) {
  g.save();
  g.translate(x, y);
  g.rotate(turn);
  g.scale(size / 84, size / 84);
  drawPart(g, part);
  g.restore();
}
