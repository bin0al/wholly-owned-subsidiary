// The picture in the annual report: the finished layout cut open, one plan for every generation,
// each still running at the pace you'd see standing on its floor. Drawn flat, so it stays sharp at
// any size and can be kept.
import { CORES, KINDS, PARTS } from "../data/parts.js";
import { GRID } from "../data/tuning.js";
import { exits, opposite } from "../sim/factory.js";
import { along } from "./along.js";
import { paintGoods, paintPart } from "./icons.js";

const css = (hex) => `#${hex.toString(16).padStart(6, "0")}`;
const [INK, PAPER, HULL, TRAY, BELT, MARK, FAINT] = ["#1c1a1f", "#f4ecd9", "#2b49d6", "#c9cdd6", "#565d6b", "#9aa3b5", "#6d6672"];
const HEAVY = '"Arial Black", "Helvetica Neue", Arial, sans-serif';
const PLAIN = '"Helvetica Neue", Helvetica, Arial, sans-serif';
const QUARTER = Math.PI / 2;
const FRAME = 0.42; // how wide the hull is round the grid, in cells
export const WIDE = GRID + FRAME * 2; // a whole plan, in cells

export function paintPlate(g, width, height, { shows, record }) {
  g.fillStyle = PAPER;
  g.fillRect(0, 0, width, height);
  const u = Math.min(width / 1120, height / 850);
  // Acquired, the whole page is a tile.
  const rim = record.ending === "picked" ? 15 * u : 0;
  if (rim) {
    g.lineWidth = rim;
    g.strokeStyle = HULL;
    g.strokeRect(rim / 2, rim / 2, width - rim, height - rim);
    g.lineWidth = 2 * u;
    g.strokeStyle = INK;
    g.strokeRect(rim, rim, width - rim * 2, height - rim * 2);
    g.fillStyle = "#ffffff";
    g.fillRect(width * 0.3, 0, width * 0.4, rim);
    g.strokeRect(width * 0.3, 0, width * 0.4, rim);
  }
  const edge = rim + 26 * u;
  const inner = width - edge * 2;
  g.textBaseline = "alphabetic";
  g.fillStyle = INK;
  fitted(g, record.name, edge, edge + 32 * u, inner * 0.72, 36 * u);
  g.font = `700 ${15 * u}px ${PLAIN}`;
  g.textAlign = "right";
  g.fillText("Annual report", width - edge, edge + 30 * u);
  g.textAlign = "left";
  g.fillRect(edge, edge + 47 * u, inner, 9 * u);

  const top = edge + 78 * u;
  const room = height - top - edge;
  const label = 54 * u;
  // Side by side while they fit at a good size. A third generation goes under the second.
  const plans = [];
  if (shows.length === 1) {
    const cell = Math.min(inner, room - label) / WIDE;
    plans.push([edge + (inner - cell * WIDE) / 2, top, cell]);
  } else if (shows.length === 2) {
    const cell = Math.min((inner - 70 * u) / 2, room - label) / WIDE;
    const left = edge + (inner - cell * WIDE * 2 - 70 * u) / 2;
    const down = top + (room - label - cell * WIDE) / 3;
    plans.push([left, down, cell], [left + cell * WIDE + 70 * u, down, cell]);
  } else {
    const small = (room - label * 2 - 14 * u) / 2 / WIDE;
    const cell = Math.min(inner - small * WIDE - 80 * u, room - label) / WIDE;
    plans.push([edge, top + (room - label - cell * WIDE) / 2, cell]);
    for (const i of [0, 1]) plans.push([width - edge - small * WIDE, top + i * (small * WIDE + label + 14 * u), small]);
  }
  // Lines out from the tile each one lives in, behind everything.
  shows.forEach(({ factory }, i) => {
    if (!shows[i + 1]) return;
    const home = factory.cells.find((cell) => cell?.sub === shows[i + 1].factory.defId);
    if (home) callout(g, spot(plans[i], home), plans[i + 1], u);
  });
  shows.forEach((show, i) => {
    const [x, y, cell] = plans[i];
    paintPlan(g, show, x, y, cell, u);
    const { def } = show.factory;
    const pace = 4 ** (record.tier - def.tier);
    const copies = show.copies > 1 ? `${show.copies} copies, all running` : "Running";
    const most = cell * WIDE;
    const names = [[def.name, `800 ${17 * u}px ${PLAIN}`, INK, 0], [pace > 1 ? `${copies} ${pace} times as fast` : copies, `400 ${14 * u}px ${PLAIN}`, FAINT, 19 * u]];
    const widths = names.map(([text, font]) => ((g.font = font), Math.min(most, g.measureText(text).width)));
    // Clear of the spout at the back, if the name is long enough to reach it.
    const below = y + most + (shows.length === 2 || widths[0] > cell * (FRAME + 2.2) ? 0.21 * cell + 17 * u : 22 * u);
    names.forEach(([text, font, ink, down], line) => {
      // On paper of its own, so the lines to the next plan and whatever leaves by the back go behind it.
      (g.fillStyle = PAPER), g.fillRect(x - 5 * u, below + down - 15 * u, widths[line] + 10 * u, 20 * u);
      g.font = font;
      g.fillStyle = ink;
      g.fillText(text, x, below + down, most);
    });
  });
}

// The largest size a name can have and still fit.
function fitted(g, text, x, y, most, size) {
  g.font = `900 ${size}px ${HEAVY}`;
  const wide = g.measureText(text).width;
  if (wide > most) g.font = `900 ${(size * most) / wide}px ${HEAVY}`;
  g.fillText(text, x, y);
}

const spot = ([x, y, size], cell) => [x + (FRAME + cell.x) * size, y + (FRAME + cell.y) * size, size];

function callout(g, [x, y, size], [to, up, cell], u) {
  const wide = cell * WIDE;
  const below = up > y + size;
  const ends = below && to < x + size ? [[x, y + size, to, up], [x + size, y + size, to + wide, up]] : [[x + size, y, to, up], [x + size, y + size, to, up + wide]];
  g.fillStyle = "rgb(28 26 31 / 0.1)";
  g.beginPath();
  g.moveTo(ends[0][0], ends[0][1]);
  g.lineTo(ends[0][2], ends[0][3]);
  g.lineTo(ends[1][2], ends[1][3]);
  g.lineTo(ends[1][0], ends[1][1]);
  g.fill();
  g.strokeStyle = INK;
  g.lineWidth = 1.6 * u;
  for (const [x0, y0, x1, y1] of ends) {
    g.beginPath();
    g.moveTo(x0, y0);
    g.lineTo(x1, y1);
    g.stroke();
  }
}

// One factory in its hull, front at the top.
export function paintPlan(g, { factory, out }, x, y, cell, u) {
  const wide = cell * WIDE;
  const [gx, gy] = [x + FRAME * cell, y + FRAME * cell];
  const line = Math.max(1, 2.4 * u);
  // What's leaving goes over the side and is gone.
  for (const { side, lane, product, age } of out) {
    const far = GRID / 2 + 0.3 + age * 0.03;
    const across = lane - 2;
    const [px, py] = side === 1 ? [far, across] : side === 3 ? [-far, across] : [across, far];
    g.globalAlpha = Math.max(0, 1 - age / 16);
    paintGoods(g, product, gx + (px + GRID / 2) * cell, gy + (py + GRID / 2) * cell, cell * 0.5, line * 0.7);
  }
  g.globalAlpha = 1;
  for (const [side, lane] of factory.outlets()) {
    const [px, py] = side === 1 ? [GRID + FRAME + 0.06, lane + 0.5] : side === 3 ? [-FRAME - 0.06, lane + 0.5] : [lane + 0.5, GRID + FRAME + 0.06];
    const [w, h] = side === 2 ? [0.42, 0.3] : [0.3, 0.42];
    g.fillStyle = INK;
    g.fillRect(gx + (px - w / 2) * cell, gy + (py - h / 2) * cell, w * cell, h * cell);
  }
  g.fillStyle = HULL;
  g.fillRect(x, y, wide, wide);
  g.lineWidth = line;
  g.strokeStyle = INK;
  g.strokeRect(x, y, wide, wide);
  for (const kind of KINDS) {
    const chute = x + (FRAME + CORES[kind].chute + 0.14) * cell;
    g.fillStyle = css(CORES[kind].ink);
    g.fillRect(chute, y + 0.08 * cell, cell * 0.72, cell * 0.26);
    g.strokeRect(chute, y + 0.08 * cell, cell * 0.72, cell * 0.26);
  }
  paintFloor(g, factory, gx, gy, cell, line, 0);
}

function paintFloor(g, factory, x, y, cell, line, depth) {
  g.fillStyle = TRAY;
  g.fillRect(x, y, cell * GRID, cell * GRID);
  if (cell < 2.4) return;
  g.save();
  g.translate(x, y);
  if (cell > 24) {
    g.strokeStyle = "rgb(28 26 31 / 0.13)";
    g.lineWidth = 1;
    for (let i = 1; i < GRID; i++) {
      g.strokeRect(i * cell, 0, 0, GRID * cell);
      g.strokeRect(0, i * cell, GRID * cell, 0);
    }
  }
  const { cells } = factory;
  for (const each of cells) if (each) paintTrack(g, each, factory.ticks, cell);
  for (const each of cells) if (each) paintMachine(g, each, cell, line, depth);
  if (cell > 9) for (const each of cells) if (each) paintItems(g, each, cell, line);
  g.restore();
}

// From grid directions to the page: front is up.
const centre = ({ x, y }, cell) => [(x + 0.5) * cell, (y + 0.5) * cell];

// The strip of belt from one side of a cell to another.
function strip(g, cx, cy, from, to, cell) {
  const [start, end] = [along(from, to, 0), along(from, to, 1)];
  g.beginPath();
  g.moveTo(cx + start.z * cell, cy - start.x * cell);
  if (from !== opposite(to)) g.arcTo(cx, cy, cx + end.z * cell, cy - end.x * cell, cell / 2);
  g.lineTo(cx + end.z * cell, cy - end.x * cell);
  g.stroke();
}

function paintTrack(g, each, ticks, cell) {
  if (each.part === "sub" && !each.cutout) return;
  const [cx, cy] = centre(each, cell);
  const back = opposite(each.d);
  const ways = each.feeds.length ? each.feeds : [back];
  g.strokeStyle = BELT;
  g.lineWidth = cell * 0.78;
  const lanes = each.part === "belt" ? ways.map((from) => [from, each.d]) : each.part === "bridge" ? [[0, 2], [1, 3]] : exits(each).map((to) => [back, to]);
  for (const [from, to] of lanes) if (from !== to) strip(g, cx, cy, from, to, cell);
  if (each.part !== "belt" || cell < 14) return;
  const stuck = each.slots[0].item && each.slots[0].t >= PARTS.belt.time;
  const flow = stuck ? 0.25 : ((ticks / PARTS.belt.time) % 1) / 2;
  g.strokeStyle = MARK;
  g.lineWidth = Math.max(1, cell * 0.045);
  for (const from of ways) {
    for (const t of [flow, flow + 0.5]) {
      if (from !== (ways.includes(back) ? back : ways[0]) && t > 0.4) continue;
      const { x, z, a } = along(from, each.d, t);
      g.save();
      g.translate(cx + z * cell, cy - x * cell);
      g.rotate(a - QUARTER);
      g.beginPath();
      g.moveTo(-cell * 0.06, -cell * 0.13);
      g.lineTo(cell * 0.06, 0);
      g.lineTo(-cell * 0.06, cell * 0.13);
      g.stroke();
      g.restore();
    }
  }
}

function paintMachine(g, each, cell, line, depth) {
  const [cx, cy] = centre(each, cell);
  if (each.part === "belt") return;
  if (each.cutout) return paintCutout(g, cx, cy, cell, line);
  if (each.part === "sub") {
    g.save();
    g.translate(cx, cy);
    g.rotate(each.d * QUARTER);
    const size = cell * 0.96;
    const guest = each.nested.def.gen > 0 && each.nested.def.top;
    g.fillStyle = guest ? PAPER : HULL;
    g.fillRect(-size / 2, -size / 2, size, size);
    g.lineWidth = Math.min(line, cell * 0.05);
    g.strokeStyle = INK;
    g.strokeRect(-size / 2, -size / 2, size, size);
    paintFloor(g, each.nested, -cell * 0.41, -cell * 0.41, (cell * 0.82) / GRID, line * 0.5, depth + 1);
    g.fillStyle = guest ? HULL : "#ffffff";
    g.fillRect(-cell * 0.3, -size / 2, cell * 0.6, cell * 0.09);
    g.strokeRect(-cell * 0.3, -size / 2, cell * 0.6, cell * 0.09);
    g.restore();
    if (cell >= 9) for (const d of each.outs) paintArrow(g, cx, cy, d, cell, line);
    return;
  }
  const stamp = each.worked > 0 ? 1 - Math.sin((each.worked / 10) * Math.PI) * 0.1 : 1;
  if (cell < 9) {
    g.fillStyle = css(PARTS[each.part].ink ?? 0x8e97a6);
    g.fillRect(cx - cell * 0.42, cy - cell * 0.42, cell * 0.84, cell * 0.84);
    return;
  }
  // Pictures stay upright, and an arrow on the edge says which way the machine works.
  paintPart(g, each.part, cx, cy, cell * 0.84 * stamp, each.part === "split" ? (each.d - 1) * QUARTER : 0);
  if (each.part !== "bridge" && each.part !== "split") paintArrow(g, cx, cy, each.d, cell, line);
}

// There's only one of it, and this isn't it.
function paintCutout(g, cx, cy, cell, line) {
  g.fillStyle = "#d9b988";
  g.lineWidth = Math.min(line, cell * 0.05);
  g.strokeStyle = INK;
  for (const [ink, size] of [["#d9b988", 0.8], [PAPER, 0.58], [TRAY, 0.42]]) {
    g.fillStyle = ink;
    g.fillRect(cx - (cell * size) / 2, cy - (cell * size) / 2, cell * size, cell * size);
  }
  g.strokeRect(cx - cell * 0.4, cy - cell * 0.4, cell * 0.8, cell * 0.8);
}

function paintArrow(g, cx, cy, d, cell, line) {
  g.save();
  g.translate(cx, cy);
  g.rotate((d - 1) * QUARTER);
  g.beginPath();
  g.moveTo(cell * 0.53, 0);
  g.lineTo(cell * 0.35, -cell * 0.15);
  g.lineTo(cell * 0.35, cell * 0.15);
  g.closePath();
  g.fillStyle = PAPER;
  g.fill();
  g.lineWidth = Math.max(0.8, line * 0.55);
  g.strokeStyle = INK;
  g.stroke();
  g.restore();
}

function paintItems(g, each, cell, line) {
  if (each.part === "sub" && !each.cutout) return;
  const [cx, cy] = centre(each, cell);
  const time = each.spec.time || 12;
  for (const slot of each.slots) {
    if (!slot.item) continue;
    const t = Math.min(1, slot.t / time);
    const to = each.part === "bridge" ? opposite(slot.from) : each.part === "split" ? exits(each)[each.turn] : each.d;
    // Under the lid while a machine is at work on it.
    if (each.part !== "belt" && each.part !== "bridge" && t > 0.3 && t < 0.9) continue;
    const { x, z } = along(slot.from === to ? opposite(to) : slot.from, to, t);
    paintGoods(g, slot.item, cx + z * cell, cy - x * cell, cell * 0.44, Math.max(0.7, line * 0.6));
  }
}
