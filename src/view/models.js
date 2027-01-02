// Every shape in the game. All face right (+x) and are about one unit in radius.
import { INK, piece, shape, box, tube, ball, cone, disc, ring, bend } from "./ink.js";
import { LAYERS, CORES, PARTS } from "../data/parts.js";

const { black, paper, steel, steelDark, hull, hullDark, board, boardDark, carton } = INK;
const A = 1; // takes the copy's accent colour
const BARK = 0x7a5a3c;

const legs = (ink, xs, z, h, w = 0.14) => xs.flatMap((x) => [-z, z].map((side) => piece(box(w, h, w), ink, { at: [x, h / 2, side] })));

// Species in their own colours, worn once they've stopped being a threat.
export const NATURAL = {
  grub: 0xf0d9b5, beetle: 0x2f7f86, wasp: 0xe9c46a, toad: 0x7fa650, hedgehog: 0x8a6b52, goose: 0xc9d2d6, crow: 0x5b6480,
  boar: 0x8a5a44, stag: 0xc58f5c, oak: 0x3f8f4f, bear: 0x7a5236, storm: 0xaab4c4,
  root: 0x7a5a3c, molehill: 0x8a6a48, hill: 0x6d5a48, swell: 0x57b7b4,
};

export const creatures = {
  grub: () => shape([-0.6, 0, 0.6].map((x, i) => piece(ball(0.52 - Math.abs(x) * 0.12), 0xf0d9b5, { at: [x, 0.42, 0], accent: i === 1 ? A : 0 })).concat(piece(ball(0.16), black, { at: [0.98, 0.5, 0] }))),
  beetle: () => shape([
    piece(ball(1), black, { at: [-0.15, 0.55, 0], size: [1, 0.72, 0.85], accent: A }),
    piece(ball(0.42), black, { at: [0.85, 0.45, 0] }),
    piece(box(1.5, 0.1, 0.09), black, { at: [-0.2, 1.24, 0] }),
    ...[-0.6, 0, 0.6].flatMap((x) => [-1, 1].map((s) => piece(box(0.13, 0.12, 0.7), black, { at: [x, 0.2, s * 0.95], turn: [s * 0.4, 0, 0] }))),
  ]),
  wasp: () => shape([
    piece(ball(0.62), black, { at: [-0.6, 0.9, 0], size: [1.35, 0.8, 0.8], accent: A }),
    piece(box(0.16, 0.9, 0.9), black, { at: [-0.45, 0.9, 0] }),
    piece(box(0.16, 0.74, 0.74), black, { at: [-0.95, 0.9, 0] }),
    piece(ball(0.42), black, { at: [0.45, 1, 0] }),
    piece(cone(0.13, 0.55, 5), black, { at: [-1.6, 0.85, 0], turn: [0, 0, Math.PI / 2] }),
    ...[-1, 1].map((s) => piece(box(0.5, 0.06, 1.15), paper, { at: [-0.05, 1.45, s * 0.7], turn: [s * -0.35, s * 0.4, 0] })),
  ]),
  toad: () => shape([
    piece(ball(1), 0x7fa650, { at: [-0.1, 0.6, 0], size: [1.05, 0.68, 1], accent: A }),
    piece(box(0.7, 0.14, 1.25), black, { at: [0.72, 0.52, 0] }),
    ...[-1, 1].flatMap((s) => [
      piece(ball(0.27), paper, { at: [0.5, 1.2, s * 0.45] }),
      piece(ball(0.13), black, { at: [0.7, 1.26, s * 0.46] }),
      piece(box(0.8, 0.3, 0.36), 0x5e7f3a, { at: [-0.55, 0.18, s * 0.95] }),
    ]),
  ]),
  hedgehog: () => {
    const spikes = [];
    for (let i = 0; i < 30; i++) {
      const u = (i * 0.618) % 1;
      const v = (i + 0.5) / 30;
      const theta = u * Math.PI * 2;
      const phi = Math.acos(1 - v * 1.05);
      const [x, y, z] = [Math.sin(phi) * Math.cos(theta), Math.cos(phi), Math.sin(phi) * Math.sin(theta)];
      if (x > 0.62) continue;
      spikes.push(piece(cone(0.17, 0.75, 4), black, { at: [x * 0.95 - 0.12, y * 0.75 + 0.5, z * 0.9], turn: [Math.asin(z), 0, -Math.atan2(x, Math.max(0.05, y))], accent: A }));
    }
    return shape([piece(ball(0.86), 0x4a3a33, { at: [-0.12, 0.6, 0], size: [1, 0.85, 0.95] }), piece(cone(0.46, 0.8, 7), 0xe6c9a0, { at: [0.95, 0.42, 0], turn: [0, 0, -Math.PI / 2] }), piece(ball(0.13), black, { at: [1.36, 0.44, 0] }), ...spikes]);
  },
  goose: () => shape([
    piece(ball(0.95), 0xffffff, { at: [-0.25, 0.95, 0], size: [1.15, 0.72, 0.75] }),
    piece(cone(0.4, 0.8, 5), 0xffffff, { at: [-1.35, 1.15, 0], turn: [0, 0, 1.2] }),
    ...[-1, 1].map((s) => piece(ball(0.62), black, { at: [-0.35, 1.05, s * 0.55], size: [1.25, 0.62, 0.42], accent: A })),
    piece(tube(0.2, 0.3, 1.5, 7), 0xffffff, { at: [0.72, 1.75, 0], turn: [0, 0, -0.25] }),
    piece(ball(0.36), 0xffffff, { at: [0.95, 2.5, 0] }),
    piece(cone(0.2, 0.62, 5), black, { at: [1.45, 2.45, 0], turn: [0, 0, -Math.PI / 2], accent: A }),
    piece(ball(0.09), black, { at: [1.12, 2.62, 0.28] }),
    piece(ball(0.09), black, { at: [1.12, 2.62, -0.28] }),
    ...legs(0xf08a24, [0], 0.3, 0.45, 0.13),
  ]),
  crow: () => shape([
    piece(ball(0.7), black, { at: [-0.1, 0.8, 0], size: [1.4, 0.7, 0.7] }),
    piece(ball(0.36), black, { at: [0.95, 1.05, 0] }),
    piece(cone(0.15, 0.55, 5), black, { at: [1.45, 1, 0], turn: [0, 0, -Math.PI / 2], accent: A }),
    ...[-1, 1].map((s) => piece(box(0.85, 0.1, 1.35), black, { at: [-0.15, 1.05, s * 1.05], turn: [s * -0.22, s * 0.25, 0], accent: A })),
    piece(box(0.7, 0.08, 0.55), black, { at: [-1.2, 0.8, 0] }),
  ]),
  boar: () => shape([
    piece(ball(0.95), 0x6d4636, { at: [-0.2, 0.85, 0], size: [1.2, 0.8, 0.72] }),
    piece(ball(0.6), 0x6d4636, { at: [0.85, 0.75, 0], size: [1.1, 0.9, 0.85] }),
    piece(tube(0.24, 0.28, 0.35, 7), 0xf0a9a0, { at: [1.48, 0.62, 0], turn: [0, 0, Math.PI / 2] }),
    ...[-1.0, -0.6, -0.2, 0.2, 0.6].map((x) => piece(cone(0.28, 0.75, 4), black, { at: [x, 1.62 - Math.abs(x) * 0.2, 0], accent: A })),
    ...[-1, 1].map((s) => piece(cone(0.1, 0.5, 5), paper, { at: [1.35, 0.72, s * 0.38], turn: [s * 0.4, 0, -0.5] })),
    ...legs(black, [-0.75, 0.5], 0.4, 0.45, 0.22),
  ]),
  stag: () => shape([
    piece(ball(0.8), 0xb98350, { at: [-0.3, 1.35, 0], size: [1.3, 0.75, 0.62] }),
    piece(box(1.2, 0.2, 0.55), black, { at: [-0.45, 1.93, 0], accent: A }),
    piece(tube(0.22, 0.32, 1, 7), 0xb98350, { at: [0.72, 1.95, 0], turn: [0, 0, -0.55] }),
    piece(ball(0.32), 0xb98350, { at: [1.08, 2.42, 0], size: [1.45, 0.9, 0.85] }),
    ...[-1, 1].flatMap((s) => [
      piece(box(0.12, 1.1, 0.12), black, { at: [0.82, 3.05, s * 0.45], turn: [s * 0.5, 0, 0.25], accent: A }),
      piece(box(0.6, 0.11, 0.11), black, { at: [1.05, 3.1, s * 0.5], turn: [0, 0, 0.6], accent: A }),
      piece(box(0.11, 0.11, 0.55), black, { at: [0.62, 3.4, s * 0.85], turn: [s * -0.7, 0, 0], accent: A }),
    ]),
    ...legs(0x7d5636, [-1, 0.45], 0.32, 1, 0.16),
  ]),
  oak: () => shape([
    piece(tube(0.34, 0.5, 1.5, 7), 0x7a5a3c, { at: [0, 0.95, 0] }),
    piece(ball(0.95), black, { at: [0, 2.35, 0], accent: A }),
    piece(ball(0.68), black, { at: [0.62, 1.95, 0.42], accent: A }),
    piece(ball(0.62), black, { at: [-0.5, 1.95, -0.55], accent: A }),
    piece(box(0.1, 0.13, 0.62), black, { at: [0.46, 1.25, 0] }),
    ...[-1, 1].map((s) => piece(ball(0.12), paper, { at: [0.42, 1.52, s * 0.2] })),
    ...[0, 1, 2, 3, 4].map((i) => piece(box(0.95, 0.2, 0.22), 0x5f452d, { at: [Math.cos(i * 1.257) * 0.6, 0.14, Math.sin(i * 1.257) * 0.6], turn: [0, -i * 1.257, -0.15] })),
  ]),
  bear: () => shape([
    piece(ball(1), 0x5d3d29, { at: [-0.2, 1.05, 0], size: [1.15, 0.9, 0.85] }),
    piece(ball(0.72), black, { at: [-0.35, 1.62, 0], size: [1.15, 0.5, 0.85], accent: A }),
    piece(ball(0.55), 0x5d3d29, { at: [0.98, 1.35, 0] }),
    piece(ball(0.27), 0xe6c9a0, { at: [1.42, 1.22, 0] }),
    piece(ball(0.1), black, { at: [1.66, 1.3, 0] }),
    ...[-1, 1].map((s) => piece(ball(0.18), 0x5d3d29, { at: [0.85, 1.85, s * 0.36] })),
    ...legs(0x4a3020, [-0.8, 0.55], 0.5, 0.6, 0.4),
  ]),
  storm: () => shape([
    ...[[0, 0, 0, 0.62], [0.55, -0.05, 0.2, 0.45], [-0.55, 0, 0.15, 0.48], [0.2, 0.05, -0.5, 0.45], [-0.25, -0.02, 0.55, 0.42], [-0.35, 0.05, -0.42, 0.4], [0.45, 0, 0.6, 0.3], [0.8, -0.06, -0.25, 0.28]].map(([x, y, z, r]) => piece(ball(r), 0xb8c2d2, { at: [x, y, z], size: [1, 0.62, 1] })),
    ...[[0, 0], [0.45, 0.2], [-0.45, 0.2], [0.1, -0.4]].map(([x, z]) => piece(ball(0.36), black, { at: [x, -0.2, z], size: [1, 0.45, 1], accent: A })),
  ]),
  // The growing end: it rears up, thorns first.
  root: () => shape([
    piece(tube(0.3, 0.42, 1.3, 6), BARK, { at: [-1.0, 0.25, 0], turn: [0, 0, -Math.PI / 2 + 0.12] }),
    piece(tube(0.22, 0.32, 1.1, 6), BARK, { at: [-0.05, 0.62, 0], turn: [0, 0, -0.95] }),
    piece(cone(0.26, 1.1, 6), black, { at: [0.72, 0.92, 0], turn: [0, 0, -1.75], accent: A }),
    ...[[-0.75, 0.62, 0.3], [-0.2, 0.95, -0.28], [0.15, 0.98, 0.3], [-1.2, 0.5, -0.3]].map(([x, y, z]) => piece(cone(0.12, 0.55, 4), black, { at: [x, y, z], turn: [z * 2.4, 0, 0.3], accent: A })),
  ]),
  // A mound that has just come up, and is looking at you.
  molehill: () => shape([
    piece(cone(1.05, 1.15, 9), 0x8a6a48, { at: [0, 0.55, 0] }),
    piece(ball(0.52), 0x6d4e30, { at: [0, 0.98, 0], size: [1, 0.5, 1] }),
    ...[-1, 1].flatMap((s) => [piece(ball(0.17), paper, { at: [0.42, 0.95, s * 0.2] }), piece(ball(0.08), black, { at: [0.56, 0.97, s * 0.2] })]),
    ...[0, 1, 2, 3, 4, 5, 6].map((i) => piece(box(0.36, 0.26, 0.3), black, { at: [Math.cos(i * 0.9 + 0.3) * 1.02, 0.13, Math.sin(i * 0.9 + 0.3) * 1.02], turn: [0, i * 1.3, 0.2], accent: A })),
  ]),
  // A wave, as a sign painter would do it: a back, a curl and a row of foam.
  swell: () => shape([-1, -0.5, 0, 0.5, 1].flatMap((z) => {
    const h = 1 - z * z * 0.42;
    const back = -z * z * 0.38;
    return [
      piece(cone(0.62, 1.5 * h, 6), 0x2f9aa3, { at: [back - 0.35, 0.7 * h, z * 0.92], size: [1.25, 1, 0.8], turn: [0, 0, -0.32] }),
      piece(tube(0.2, 0.34, 0.95 * h, 6), black, { at: [back + 0.2, 1.22 * h, z * 0.92], turn: [0, 0, -1.05], size: [1, 1, 1.35], accent: A }),
      piece(ball(0.25 * h + 0.04), paper, { at: [back + 0.62, 1.42 * h, z * 0.92] }),
      piece(ball(0.17), paper, { at: [back + 0.5, 0.14, z * 0.92 + 0.2] }),
    ];
  })),
  // The same hill twice. Lying down it's scenery; standing up there's something under it.
  hillAsleep: () => shape(hillside(0)),
  hill: () => shape([
    ...hillside(0.42),
    piece(tube(0.93, 0.7, 0.34, 11), black, { at: [0, 0.36, 0], accent: A }),
    piece(tube(0.7, 0.5, 0.2, 9), 0x4a3a33, { at: [0, 0.14, 0] }),
    ...[[0.62, 0.5], [0.62, -0.5], [-0.62, 0.5], [-0.62, -0.5]].map(([x, z]) => piece(tube(0.17, 0.24, 0.42, 6), 0x6d5a48, { at: [x, 0.17, z] })),
    ...[-1, 1].flatMap((s) => [
      piece(ball(0.17), paper, { at: [0.86, 0.6, s * 0.27] }),
      piece(ball(0.08), black, { at: [1.0, 0.61, s * 0.26] }),
      piece(box(0.2, 0.09, 0.36), INK.lushDark, { at: [0.88, 0.79, s * 0.28], turn: [s * -0.35, 0, -0.2] }),
    ]),
  ]),
};

function hillside(up) {
  const tree = (x, z, h) => [piece(tube(0.02, 0.03, 0.12, 5), BARK, { at: [x, up + h + 0.05, z] }), piece(cone(0.1, 0.24, 6), INK.lushDark, { at: [x, up + h + 0.22, z] })];
  return [
    piece(ball(1, 2), 0x4b9a52, { at: [0, up, 0], size: [1, 0.62, 1] }),
    piece(ball(0.62, 2), 0x7aa84a, { at: [-0.12, up + 0.24, 0.05], size: [1, 0.68, 1] }),
    ...[[0.35, 0.5, 0.42], [-0.5, 0.42, 0.42], [-0.62, -0.35, 0.4], [0.2, -0.62, 0.42], [0.05, 0.1, 0.62], [-0.28, -0.12, 0.61], [0.5, -0.12, 0.47]].flatMap(([x, z, h]) => tree(x, z, h)),
  ];
}

export const flora = {
  tuft: () => shape([[-0.12, 0.05, 0.3, 0.42], [0.1, -0.1, -0.25, 0.52], [0.02, 0.14, 0.12, 0.36]].map(([x, z, lean, h]) => piece(cone(0.085, h, 3), 0xffffff, { at: [x, h / 2, z], turn: [lean, 0, lean * 0.7], accent: A }))),
  flower: () => shape([
    piece(box(0.06, 0.42, 0.06), INK.lushDark, { at: [0, 0.21, 0] }),
    ...[0, 1, 2, 3, 4].map((i) => piece(box(0.2, 0.07, 0.15), CORES.S.ink, { at: [Math.cos(i * 1.257) * 0.14, 0.45, Math.sin(i * 1.257) * 0.14], turn: [0, -i * 1.257, 0.2] })),
    piece(ball(0.09), 0xe9a13b, { at: [0, 0.5, 0] }),
  ]),
  bush: () => shape([piece(ball(0.52), 0xffffff, { at: [0, 0.38, 0], size: [1, 0.85, 1], accent: A }), piece(ball(0.34), 0xffffff, { at: [0.3, 0.55, 0.18], accent: A })]),
  tree: () => shape([piece(tube(0.09, 0.13, 0.5, 5), 0x7a5a3c, { at: [0, 0.25, 0] }), piece(cone(0.5, 0.85, 7), 0xffffff, { at: [0, 0.85, 0], accent: A }), piece(cone(0.36, 0.7, 7), 0xffffff, { at: [0, 1.3, 0], accent: A })]),
  // From above, a wood. Three of them to a cell at this scale would be too many to count.
  forest: () => shape([[0, 0, 1], [0.27, 0.2, 0.72], [-0.25, 0.17, 0.78], [0.05, -0.29, 0.8]].flatMap(([x, z, s]) => [piece(tube(0.05 * s, 0.07 * s, 0.24 * s, 4), BARK, { at: [x, 0.12 * s, z] }), piece(cone(0.25 * s, 0.62 * s, 6), 0xffffff, { at: [x, 0.52 * s, z], accent: A })])),
  // One arm of a root, from the middle of its cell toward the next.
  root: () => shape([piece(tube(0.11, 0.15, 0.62, 5), BARK, { at: [0.24, 0.17, 0], turn: [0, 0, -Math.PI / 2 + 0.42] }), piece(tube(0.13, 0.11, 0.6, 5), 0x8f6d4a, { at: [0.76, 0.18, 0], turn: [0, 0, -Math.PI / 2 - 0.38] }), piece(ball(0.17), BARK, { at: [0, 0.08, 0] })]),
  spring: () => shape([0, 1, 2, 3, 4, 5, 6].map((i) => piece(ball(0.42), i % 2 ? steel : steelDark, { at: [Math.cos(i * 0.9 + 0.5) * 1.05, 0.2, Math.sin(i * 0.9 + 0.5) * 1.05], size: [1, 0.8 + (i % 3) * 0.25, 1], turn: [0, i, 0] }))),
  fence: () => shape([piece(box(0.16, 0.95, 0.12), paper, { at: [0, 0.47, 0] }), piece(cone(0.12, 0.2, 4), paper, { at: [0, 1.03, 0] }), piece(box(1.02, 0.14, 0.07), paper, { at: [0, 0.68, 0] }), piece(box(1.02, 0.14, 0.07), paper, { at: [0, 0.32, 0] })]),
};

// The hull is one unit from centre to edge. The header's width is scaled apart from it.
export const machine = {
  tray: () => shape([
    piece(box(2, 0.3, 2), hull, { at: [0, 0.42, 0] }),
    piece(box(1.78, 0.04, 1.78), 0xc9cdd6, { at: [0, 0.585, 0] }),
    ...[-1, 1].flatMap((s) => [piece(box(2, 0.17, 0.1), hull, { at: [0, 0.63, s * 0.95] }), piece(box(0.1, 0.17, 1.8), hull, { at: [s * 0.95, 0.63, 0] })]),
    ...[-1, 1].map((s) => piece(box(1.5, 0.1, 0.03), paper, { at: [0, 0.42, s * 1.01] })),
    // A closed hatch at the end of every row and column: a barrel comes out of whichever a line runs to.
    ...[-2, -1, 0, 1, 2].flatMap((lane) => [
      ...[-1, 1].flatMap((s) => [piece(box(0.22, 0.04, 0.15), hullDark, { at: [lane * 0.345, 0.725, s * 0.965] }), piece(box(0.15, 0.02, 0.06), black, { at: [lane * 0.345, 0.755, s * 0.975] })]),
      piece(box(0.15, 0.04, 0.22), hullDark, { at: [-0.965, 0.725, lane * 0.345] }),
      piece(box(0.06, 0.02, 0.15), black, { at: [-0.975, 0.755, lane * 0.345] }),
    ]),
  ]),
  axle: () => shape([piece(box(1.7, 0.16, 1.5), hullDark, { at: [0, 0.26, 0] })]),
  wheel: () => shape([piece(tube(1, 1, 0.62, 12), black, { turn: [Math.PI / 2, 0, 0] }), piece(tube(0.5, 0.5, 0.7, 6), paper, { turn: [Math.PI / 2, 0, 0] }), ...[0, 1, 2, 3].map((i) => piece(box(2.16, 0.24, 0.6), black, { turn: [0, 0, (i * Math.PI) / 4] }))]),
  // Mouth: one unit from centre to end.
  header: () => shape([piece(box(0.16, 0.42, 2), hull, { at: [-0.16, 0.42, 0] }), piece(box(0.62, 0.07, 2), steelDark, { at: [0.1, 0.09, 0] }), ...Array.from({ length: 11 }, (_, i) => piece(cone(0.055, 0.32, 4), paper, { at: [0.52, 0.1, -0.92 + i * 0.184], turn: [0, 0, -Math.PI / 2] }))]),
  cheek: () => shape([piece(box(0.82, 0.52, 0.09), hull, { at: [0.12, 0.3, 0] }), piece(cone(0.2, 0.42, 4), hull, { at: [0.68, 0.16, 0], turn: [0, 0, -Math.PI / 2] })]),
  reel: () => shape([piece(tube(0.06, 0.06, 2, 6), steelDark, { turn: [Math.PI / 2, 0, 0] }), ...Array.from({ length: 6 }, (_, i) => piece(box(0.09, 0.06, 1.94), paper, { at: [Math.cos((i * Math.PI) / 3) * 0.3, Math.sin((i * Math.PI) / 3) * 0.3, 0] })), ...[-0.92, 0, 0.92].map((z) => piece(tube(0.27, 0.27, 0.03, 6), hullDark, { at: [0, 0, z], turn: [Math.PI / 2, 0, 0] }))]),
  stack: () => shape([piece(tube(0.07, 0.09, 0.75, 7), steelDark, { at: [0, 0.9, 0] }), piece(tube(0.1, 0.1, 0.1, 7), black, { at: [0, 1.28, 0] })]),
  boss: () => shape([piece(box(0.24, 0.05, 0.34), hullDark, { at: [0, 0.72, 0] }), piece(box(0.05, 0.3, 0.34), hullDark, { at: [-0.13, 0.86, 0] }), piece(ball(0.12), 0xf2c9a8, { at: [0, 0.99, 0] }), piece(box(0.17, 0.22, 0.2), black, { at: [0, 0.82, 0] }), piece(tube(0.09, 0.09, 0.17, 8), black, { at: [0, 1.14, 0] }), piece(tube(0.16, 0.16, 0.03, 8), black, { at: [0, 1.06, 0] })]),
  nozzle: () => shape([piece(tube(0.13, 0.09, 0.26, 6), steelDark, { at: [0.08, 0, 0], turn: [0, 0, -Math.PI / 2] }), piece(tube(0.15, 0.15, 0.07, 6), black, { at: [0.22, 0, 0], turn: [0, 0, -Math.PI / 2] })]),
  press: () => shape([piece(box(2.1, 0.5, 2.1), steel, { at: [0, 0.25, 0] }), piece(box(2.2, 0.16, 2.2), black, { at: [0, 0, 0] }), piece(tube(0.4, 0.4, 5, 8), steelDark, { at: [0, 2.9, 0] })]),
};

// A striped awning, sloping to both sides.
function awning(h, wide) {
  return [-1, 1].flatMap((s) => [0, 1, 2, 3, 4].map((i) => piece(box(wide / 5, 0.04, wide * 0.66), i % 2 ? paper : LAYERS.shop.ink, { at: [-0.06 + (i - 2) * (wide / 5), h + 0.03, s * wide * 0.3], turn: [s * 0.45, 0, 0] })));
}

// Factory parts fill a cell one unit across, and work toward +x.
const arrow = (ink, at, size = 1) => piece(cone(0.13 * size, 0.2 * size, 3), ink, { at, turn: [0, 0, -Math.PI / 2], size: [1, 1, 1] });
const body = (ink, ...more) => () => shape([
  piece(box(0.92, 0.06, 0.92), steelDark, { at: [0, 0.03, 0] }),
  ...[-1, 1].map((s) => piece(box(0.92, 0.42, 0.13), ink, { at: [0, 0.24, s * 0.39] })),
  piece(box(0.6, 0.12, 0.9), ink, { at: [-0.02, 0.48, 0] }),
  arrow(paper, [0.41, 0.52, 0], 1.25),
  ...more,
]);
export const parts = {
  // Belts run right to the edge of their cell, so a line that connects is one strip.
  belt: () => shape([piece(box(1, 0.07, 0.8), steelDark, { at: [0, 0.035, 0] })]),
  bendRight: () => shape([piece(bend(0.1, 0.9, 0.07, 1), steelDark)]),
  bendLeft: () => shape([piece(bend(0.1, 0.9, 0.07, -1), steelDark)]),
  plate: () => shape([piece(box(0.98, 0.07, 0.98), steelDark, { at: [0, 0.035, 0] })]),
  chevron: () => shape([-1, 1].map((s) => piece(box(0.24, 0.02, 0.075), 0x9aa3b5, { at: [0, 0.075, s * 0.085], turn: [0, s * 0.75, 0] }))),
  split: () => shape([piece(box(0.94, 0.1, 0.94), steelDark, { at: [0, 0.05, 0] }), piece(tube(0.24, 0.24, 0.1, 3), paper, { at: [-0.02, 0.13, 0], turn: [0, Math.PI / 2, 0] }), arrow(paper, [0.36, 0.12, 0]), ...[-1, 1].map((s) => piece(cone(0.13, 0.2, 3), paper, { at: [0, 0.12, s * 0.36], turn: [s * (Math.PI / 2), 0, 0] }))]),
  bridge: () => shape([piece(box(0.98, 0.07, 0.6), steelDark, { at: [0, 0.035, 0] }), piece(box(0.6, 0.06, 0.98), steel, { at: [0, 0.2, 0] }), ...[-1, 1].map((s) => piece(box(0.6, 0.18, 0.08), paper, { at: [0, 0.12, s * 0.45] }))]),
  fry: body(LAYERS.fry.ink, piece(tube(0.26, 0.26, 0.12, 10), black, { at: [-0.06, 0.58, 0] }), piece(tube(0.2, 0.2, 0.14, 10), 0xffc06b, { at: [-0.06, 0.585, 0] })),
  fizz: body(LAYERS.fizz.ink, ...[[-0.18, -0.2], [-0.18, 0.2], [0.12, 0]].map(([x, z]) => piece(tube(0.05, 0.13, 0.34, 7), paper, { at: [x, 0.7, z] }))),
  brand: body(LAYERS.brand.ink, piece(tube(0.27, 0.27, 0.1, 12), paper, { at: [-0.06, 0.58, 0] }), piece(tube(0.15, 0.15, 0.14, 12), LAYERS.brand.ink, { at: [-0.06, 0.59, 0] })),
  fun: body(LAYERS.fun.ink, piece(box(0.6, 0.09, 0.12), black, { at: [-0.06, 0.59, 0], turn: [0, 0.78, 0] }), piece(box(0.6, 0.09, 0.12), black, { at: [-0.06, 0.59, 0], turn: [0, -0.78, 0] })),
  ice: body(LAYERS.ice.ink, ...[0, 1, 2].map((i) => piece(box(0.58, 0.09, 0.09), 0x3d8fb0, { at: [-0.06, 0.59, 0], turn: [0, (i * Math.PI) / 3, 0] }))),
  shop: body(LAYERS.shop.ink, ...awning(0.62, 0.5)),
  // A little turntable, with something on it.
  spin: body(LAYERS.spin.ink, piece(tube(0.3, 0.3, 0.06, 14), paper, { at: [-0.06, 0.57, 0] }), piece(tube(0.25, 0.25, 0.08, 14), LAYERS.spin.ink, { at: [0.03, 0.575, 0.06] }), piece(box(0.13, 0.2, 0.13), paper, { at: [0.12, 0.68, 0.18], turn: [0, 0.5, 0] })),
  pull: body(LAYERS.pull.ink, piece(tube(0.13, 0.13, 0.14, 10), black, { at: [-0.06, 0.59, 0] }), ...[0, 1, 2, 3].map((i) => piece(tube(0.13, 0.13, 0.08, 3), black, { at: [-0.06 + Math.cos(i * 1.571 + 0.785) * 0.33, 0.57, Math.sin(i * 1.571 + 0.785) * 0.33], turn: [0, -(i * 1.571 + 0.785) - Math.PI / 2, 0] }))),
  twin: body(LAYERS.twin.ink, ...[-1, 1].map((s) => piece(box(0.3, 0.05, 0.44), paper, { at: [-0.06 + s * 0.1, 0.57 + (s + 1) * 0.03, s * 0.08] })), ...[-0.12, 0, 0.12].map((z) => piece(box(0.05, 0.03, 0.05), black, { at: [0.04, 0.66, 0.08 + z] }))),
  back: body(0x8e97a6, piece(box(0.1, 0.07, 0.4), black, { at: [0.12, 0.57, 0] }), ...[-1, 1].map((s) => piece(box(0.36, 0.07, 0.1), black, { at: [-0.04, 0.57, s * 0.16] })), piece(tube(0.17, 0.17, 0.08, 3), black, { at: [-0.26, 0.58, -0.16], turn: [0, -Math.PI / 2, 0] })),
  winter: body(PARTS.winter.ink, piece(box(0.62, 0.08, 0.09), 0x3d8fb0, { at: [-0.06, 0.58, 0], turn: [0, 0.95, 0] }), ...[-1, 1].map((s) => piece(tube(0.12, 0.12, 0.1, 10), 0x3d8fb0, { at: [-0.06 + s * 0.17, 0.58, s * 0.17] }))),
  sort: () => shape([piece(box(0.94, 0.1, 0.94), steelDark, { at: [0, 0.05, 0] }), piece(tube(0.24, 0.24, 0.1, 6), paper, { at: [-0.02, 0.13, 0] }), arrow(CORES.P.ink, [0.34, 0.14, 0], 1.3), ...[["F", -1], ["S", 1]].map(([kind, s]) => piece(cone(0.17, 0.26, 3), CORES[kind].ink, { at: [0, 0.14, s * 0.34], turn: [s * (Math.PI / 2), 0, 0] }))]),
  unbox: body(0xe3c793, piece(box(0.5, 0.2, 0.5), carton, { at: [-0.06, 0.62, 0] }), piece(box(0.4, 0.02, 0.4), black, { at: [-0.06, 0.725, 0] }), ...[-1, 1].flatMap((s) => [piece(box(0.46, 0.03, 0.2), board, { at: [-0.06, 0.74, s * 0.33], turn: [s * -0.5, 0, 0] }), piece(box(0.2, 0.03, 0.46), board, { at: [-0.06 + s * 0.33, 0.74, 0], turn: [0, 0, s * 0.5] })])),
  // A letter box, with a letter in it.
  mail: body(paper, piece(box(0.5, 0.1, 0.66), hull, { at: [-0.08, 0.58, 0] }), piece(box(0.12, 0.03, 0.5), black, { at: [0.02, 0.635, 0] }), piece(box(0.1, 0.24, 0.38), paper, { at: [0.02, 0.7, 0] })),
  bundle: body(carton, piece(box(0.44, 0.05, 0.44), boardDark, { at: [-0.06, 0.57, 0] }), ...[-1, 1].flatMap((s) => [piece(box(0.44, 0.03, 0.2), board, { at: [-0.06, 0.62, s * 0.31], turn: [s * 0.5, 0, 0] })])),
  repair: body(hull, piece(box(0.54, 0.06, 0.18), paper, { at: [-0.06, 0.56, 0] }), piece(box(0.18, 0.06, 0.54), paper, { at: [-0.06, 0.56, 0] })),
  dividend: body(black, piece(box(0.6, 0.06, 0.6), 0x44414b, { at: [-0.06, 0.56, 0] }), piece(tube(0.2, 0.2, 0.12, 12), 0xffffff, { at: [-0.06, 0.6, 0] }), piece(box(0.05, 0.14, 0.24), black, { at: [-0.06, 0.62, 0] })),
  // A way out of a subsidiary: a gap in its wall, and the arrow every machine has.
  gate: () => shape([piece(box(0.1, 0.135, 0.4), steelDark, { at: [0.455, 0.125, 0] }), arrow(paper, [0.47, 0.22, 0], 1.25)]),
  // The same two while you're standing in it. The walls are cut low and the front comes off, so nothing hides the edges or the chutes.
  gap: () => shape([piece(box(0.1, 0.045, 0.22), steelDark, { at: [0.46, 0.105, 0] })]),
  shell: () => shape([
    piece(box(0.98, 0.08, 0.98), hullDark, { at: [0, 0.04, 0] }),
    piece(box(0.86, 0.03, 0.86), 0xc9cdd6, { at: [0, 0.09, 0] }),
    ...[-1, 1].flatMap((s) => [piece(box(0.98, 0.04, 0.06), hull, { at: [0, 0.1, s * 0.46] }), piece(box(0.06, 0.04, 0.98), hull, { at: [s * 0.46, 0.1, 0] })]),
  ]),
  // Where crates are opened and packed, against the outside of its wall. Measured in the cells inside.
  bay: () => shape([piece(box(1.2, 0.6, 1.2), hull, { at: [0, -0.34, 0] }), piece(box(1.06, 0.04, 1.06), paper, { at: [0, -0.03, 0] })]),
  sub: () => shape([
    piece(box(0.98, 0.08, 0.98), hullDark, { at: [0, 0.04, 0] }),
    piece(box(0.86, 0.03, 0.86), 0xc9cdd6, { at: [0, 0.09, 0] }),
    ...[-1, 1].flatMap((s) => [piece(box(0.98, 0.12, 0.06), hull, { at: [0, 0.12, s * 0.46] }), piece(box(0.06, 0.12, 0.98), hull, { at: [s * 0.46, 0.12, 0] })]),
    piece(box(0.09, 0.15, 0.62), paper, { at: [0.47, 0.13, 0] }),
  ]),
  // A company from before this run: the same tile with its colours the other way round, so it's never mistaken for one of these.
  guest: () => shape([
    piece(box(0.98, 0.08, 0.98), hull, { at: [0, 0.04, 0] }),
    piece(box(0.86, 0.03, 0.86), 0xc9cdd6, { at: [0, 0.09, 0] }),
    ...[-1, 1].flatMap((s) => [piece(box(0.98, 0.12, 0.06), paper, { at: [0, 0.12, s * 0.46] }), piece(box(0.06, 0.12, 0.98), paper, { at: [s * 0.46, 0.12, 0] })]),
    piece(box(0.09, 0.15, 0.62), hull, { at: [0.47, 0.13, 0] }),
    ...[-1, 1].flatMap((x) => [-1, 1].map((z) => piece(box(0.12, 0.16, 0.12), hull, { at: [x * 0.43, 0.14, z * 0.43] }))),
  ]),
  // What a franchise gets in its place: cardboard, with a picture of it on the front, propped up from behind.
  cutout: () => shape([
    piece(box(1, 0.07, 0.8), steelDark, { at: [0, 0.035, 0] }),
    piece(box(0.05, 0.62, 0.8), board, { at: [0.06, 0.46, 0], turn: [0, 0, 0.5] }),
    piece(box(0.03, 0.46, 0.62), paper, { at: [0.02, 0.5, 0], turn: [0, 0, 0.5] }),
    piece(box(0.03, 0.34, 0.5), 0xc9cdd6, { at: [0, 0.5, 0], turn: [0, 0, 0.5] }),
    piece(box(0.5, 0.05, 0.08), boardDark, { at: [0.24, 0.3, 0], turn: [0, 0, -0.9] }),
  ]),
  chute: () => shape([piece(box(0.34, 0.16, 0.7), black, { at: [0.02, 0.08, 0] }), piece(box(0.3, 0.08, 0.56), black, { at: [0, 0.16, 0], accent: A })]),
  coreF: () => shape([piece(box(0.92, 0.72, 0.72), CORES.F.ink, { at: [0, 0.36, 0] }), ...[-0.22, 0.22].map((x) => piece(box(0.08, 0.76, 0.76), 0x4f8a24, { at: [x, 0.36, 0] }))]),
  coreP: () => shape([piece(tube(0.42, 0.42, 0.62, 10), CORES.P.ink, { at: [0, 0.31, 0] }), piece(tube(0.17, 0.17, 0.66, 8), paper, { at: [0, 0.31, 0] })]),
  coreS: () => shape([piece(box(0.68, 0.68, 0.68), CORES.S.ink, { at: [0, 0.34, 0] }), piece(box(0.36, 0.1, 0.36), 0xffffff, { at: [0, 0.72, 0] })]),
  layer: () => shape([piece(box(1, 1, 1), 0xffffff, { at: [0, 0.5, 0], accent: A })]),
  carton: () => shape([piece(box(1, 0.26, 1), carton, { at: [0, 0.13, 0] }), piece(box(0.84, 0.02, 0.84), boardDark, { at: [0, 0.265, 0] }), piece(box(1.01, 0.27, 0.14), 0xe3c793, { at: [0, 0.13, 0] })]),
  cursor: () => shape([-1, 1].flatMap((sx) => [-1, 1].flatMap((sz) => [piece(box(0.34, 0.09, 0.09), black, { at: [sx * 0.37, 0, sz * 0.5], accent: A }), piece(box(0.09, 0.09, 0.34), black, { at: [sx * 0.5, 0, sz * 0.37], accent: A })]))),
  tag: priceTag,
};

// A swing tag that leans back to face the camera, or from up there it's a white blob.
function priceTag() {
  const lean = 0.98;
  const on = (up, out, across) => ({ at: [Math.cos(lean) * out - Math.sin(lean) * up, 0.4 + Math.cos(lean) * up + Math.sin(lean) * out, across], turn: [0, 0, lean] });
  return shape([
    piece(box(0.05, 0.62, 0.66), 0xffffff, on(0, 0, 0)),
    piece(tube(0.13, 0.33, 0.24, 4), 0xffffff, { ...on(0.43, 0, 0), size: [0.08, 1, 1] }),
    piece(box(0.03, 0.1, 0.1), black, on(0.38, 0.035, 0)),
    ...[[-0.2, 0.09], [-0.07, 0.04], [0.04, 0.09], [0.19, 0.06]].map(([across, wide]) => piece(box(0.03, 0.4, wide), black, on(-0.02, 0.035, across))),
  ]);
}

const binBag = 0x4a4653; // what the shareholders will never see
export const effects = {
  bit: () => shape([piece(box(1, 1, 1), 0xffffff, { accent: A })]),
  puff: () => shape([piece(ball(1), 0xffffff, { accent: A })]),
  ring: () => shape([piece(ring(0.86, 1), 0xffffff, { accent: A })]),
  disc: () => shape([piece(disc(1), 0xffffff, { accent: A })]),
  flame: () => shape([piece(cone(0.3, 1, 5), 0xffffff, { at: [0, 0.5, 0], accent: A })]),
  ice: () => shape([piece(box(2, 1.9, 2), 0xffffff, { at: [0, 0.95, 0], accent: A })]),
  stall: () => shape([piece(box(1.1, 0.42, 0.8), carton, { at: [0, 0.21, 0] }), piece(box(1.2, 0.06, 0.95), board, { at: [0, 0.45, 0] }), ...[-1, 1].flatMap((x) => [-1, 1].map((z) => piece(box(0.07, 1.1, 0.07), black, { at: [x * 0.52, 0.55, z * 0.42] }))), ...awning(1.12, 1.3)]),
  bag: () => shape([piece(ball(0.5, 1), binBag, { at: [0, 0.4, 0], size: [1, 0.8, 1] }), piece(cone(0.17, 0.24, 6), binBag, { at: [0, 0.84, 0] }), piece(cone(0.2, 0.2, 6), binBag, { at: [0, 1.02, 0], turn: [Math.PI, 0, 0] }), piece(box(0.17, 0.07, 0.17), paper, { at: [0, 0.92, 0] })]),
  bolt: () => shape([[0, 0, 0.5], [0.35, 1, -0.6], [0.05, 2, 0.6], [0.4, 3, -0.6], [0.05, 4, 0.5], [0.3, 5, -0.4]].map(([x, y, lean]) => piece(box(0.22, 1.15, 0.22), 0xffffff, { at: [x, y + 0.5, 0], turn: [0, 0, lean], accent: A }))),
};

export { PARTS };
