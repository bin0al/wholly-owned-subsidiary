// Draws the game. Reads the rules, never changes them.
import * as THREE from "three";
import { LAYERS, CORES } from "../data/parts.js";
import { CREATURES } from "../data/creatures.js";
import { ACQUIRED, CRATE, FOLD_SCALE, FOLD_TICKS, GRID, HILL, MOLE, NOTICE, REVIEW, SURGE, WINTER } from "../data/tuning.js";
import { isEdible, canSwallow, isHidden } from "../sim/creatures.js";
import { share } from "../sim/river.js";
import { at } from "../sim/factory.js";
import { INK, Swarm, finishSwarms, inkMaterial, outline, pose, uniforms, within } from "./ink.js";
import { NATURAL, creatures, effects, flora, machine } from "./models.js";
import { FactoryView } from "./factoryView.js";
import { Land } from "./land.js";
import { Water } from "./water.js";

const FOV = 30;
const PITCH = 0.98; // how far down the camera looks while driving
const TRAY = 0.61; // height of the grid on a hull of size 1
const CELL = 0.345; // one cell on a hull of size 1
const RETURN = 26; // ticks for a copy to fly back to the front

export class View {
  constructor(canvas, game) {
    this.canvas = canvas;
    this.game = game;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(INK.paper);
    this.camera = new THREE.PerspectiveCamera(FOV, 1, 1, 900);
    this.sun = new THREE.DirectionalLight(0xffffff, Math.PI);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    Object.assign(this.sun.shadow.camera, { left: -27, right: 27, top: 27, bottom: -27, near: 1, far: 90 });
    this.sun.shadow.bias = -0.0008;
    this.sun.shadow.normalBias = 0.03;
    this.scene.add(this.sun, this.sun.target);

    // Whatever is taking an interest is never drawn, only the light it stands in. Its shadow is all there is.
    const unseen = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false });
    this.looming = [machine.tray(), machine.header(), machine.reel()].map((each) => new Swarm(this.scene, each, 1, { outlined: false, material: unseen }));
    this.gloom = 0; // how much of the light is gone
    this.window = null; // the part of the screen the game is seen through, when it's a window on a card

    this.land = new Land(this.scene);
    this.water = new Water(this.scene);
    this.spring = new Swarm(this.scene, flora.spring(), 1);
    this.factory = new FactoryView(this.scene);
    this.factory.swarms.tag.mesh.receiveShadow = false; // a price is always legible
    this.rises = new WeakMap(); // how high each swell stands
    this.creatures = {};
    for (const [name, make] of Object.entries(creatures)) {
      if (name === "storm") this.creatures[name] = new Swarm(this.scene, make(), 14, { material: inkMaterial({ screen: 0.52 }), outlined: false });
      else this.creatures[name] = new Swarm(this.scene, make(), 80);
    }
    this.machine = {};
    for (const [name, make] of Object.entries(machine)) this.machine[name] = new Swarm(this.scene, make(), 40);
    this.effects = {};
    const most = { bit: 1400, puff: 200, ring: 160, disc: 260, flame: 420, ice: 90, bolt: 12, stall: 40, bag: 80 };
    for (const [name, make] of Object.entries(effects)) this.effects[name] = new Swarm(this.scene, make(), most[name], { outlined: ["ice", "bolt", "stall", "bag"].includes(name), shadow: ["puff", "stall", "bag"].includes(name) });

    this.bits = []; // loose scraps
    this.returns = []; // what's on its way over the factory, back to the front of it
    this.rings = [];
    this.samples = []; // what a trial run would have fired
    this.trash = []; // swallowed, and nowhere to put it
    this.binned = 0; // how much of that so far
    this.settling = false;
    this.sunk = 0; // how far down the weather has come
    this.aside = 0; // how far flying things have made way for the factory
    this.recoil = new Map();
    this.barrels = new Map(); // how far out each one is, by factory, side and lane
    this.roll = 0;
    this.time = 0;
    this.shake = 0;
    this.near = 36; // how far the camera is from what it's looking at
    this.eye = new THREE.Vector3();
    this.gaze = new THREE.Quaternion();
    this.zoom = 1;
    this.pointer = new THREE.Raycaster();
    this.follow = { x: 0, y: 0 };
    this.ground = game.ground;
    this.land.use(game.ground); // the first frame can come before the first tick
    this.resize();
    addEventListener("resize", () => this.resize());
    this.snap();
  }

  resize() {
    const width = innerWidth;
    const height = innerHeight;
    const ratio = Math.min(devicePixelRatio, 2);
    this.renderer.setPixelRatio(ratio);
    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    uniforms.dot.value = Math.max(3, (height * ratio) / 210);
    outline.aspect.value = width / height;
  }

  // The view's own chance, so drawing never changes a run.
  chance() {
    this.seed = (Math.imul(this.seed || 7, 1103515245) + 12345) & 0x7fffffff;
    return this.seed / 0x7fffffff;
  }

  hullPose(into = new THREE.Matrix4()) {
    const { player, half } = this.game;
    const bump = Math.sin(this.roll * 3) * 0.015 * Math.min(1, player.v);
    return pose(player.x, bump, player.y, player.a, half, half, half, into);
  }

  gridPose() {
    return within(this.hullPose(), 0, TRAY, 0, 0, CELL, CELL, CELL, new THREE.Matrix4());
  }

  // The grid being edited, which may be a tile inside a tile.
  editPose() {
    const { path, trail } = this.game.builder;
    return this.floorPose(path, trail, path.length - 1, this.base);
  }

  // Where a floor is when the one numbered `base` is the size of a hull.
  floorPose(path, trail, floor, base) {
    let matrix = this.gridPose();
    for (let i = base + 1; i <= floor; i++) {
      const index = trail[i - 1];
      const cell = this.game.defs[path[i - 1]]?.cells[index];
      if (!cell) break;
      const middle = (GRID - 1) / 2;
      matrix = within(matrix, middle - Math.floor(index / GRID), 0.105, (index % GRID) - middle, (cell.d * Math.PI) / 2, 0.84 / GRID, 0.84 / GRID, 0.84 / GRID, new THREE.Matrix4());
    }
    return matrix;
  }

  // Five floors down everything is too small for the graphics card to place. So two floors above you is as far out as
  // anything gets drawn, and that one takes the hull's place.
  get base() {
    return this.game.mode === "build" ? Math.max(0, this.game.builder.trail.length - 2) : 0;
  }

  // When another floor takes its place, the camera goes with everything else, so it looks as if nothing happened.
  settleIn() {
    const { base } = this;
    const { path, trail } = this.game.mode === "build" ? this.game.builder : { path: [], trail: [] };
    const was = this.rooted || { base: 0, path: [], trail: [] };
    this.rooted = { base, path: [...path], trail: [...trail] };
    if (was.base === base) return;
    const way = path.length > was.path.length ? this.rooted : was;
    const floor = Math.max(base, was.base);
    const move = this.floorPose(way.path, way.trail, floor, base).multiply(this.floorPose(way.path, way.trail, floor, was.base).invert());
    this.eye.applyMatrix4(move);
    const [turn, size] = [new THREE.Quaternion(), new THREE.Vector3()];
    move.decompose(new THREE.Vector3(), turn, size);
    this.gaze.premultiply(turn);
    this.near *= size.x;
  }

  // Where the camera wants to be.
  wish() {
    const { game } = this;
    const { player } = game;
    const eye = new THREE.Vector3();
    const gaze = new THREE.Quaternion();
    const look = new THREE.Matrix4();
    if (game.mode === "picked") return this.leaving();
    if (game.mode === "build") {
      const grid = this.editPose();
      const centre = new THREE.Vector3().setFromMatrixPosition(grid);
      const ahead = new THREE.Vector3(1, 0, 0).transformDirection(grid);
      const right = new THREE.Vector3(0, 0, 1).transformDirection(grid);
      const cell = new THREE.Vector3().setFromMatrixScale(grid).x;
      // Grid fills most of the height, and sits left of the paperwork. Inside a subsidiary there's more to see round the edge.
      const inside = game.builder.path.length > 1;
      const tall = inside ? 8.5 : 7.6;
      const distance = (cell * tall) / (2 * Math.tan((FOV * Math.PI) / 360));
      const desk = (25 * Math.max(14, Math.min(22, innerHeight * 0.0195))) / innerWidth; // how much of the width the paperwork takes, as in style.css
      const target = centre.clone().addScaledVector(right, (cell * tall * this.camera.aspect * desk) / 2).addScaledVector(ahead, cell * (inside ? -0.1 : 0.25));
      eye.copy(target).addScaledVector(ahead, -distance * 0.22);
      eye.y += distance;
      gaze.setFromRotationMatrix(look.lookAt(eye, target, ahead));
      return { eye, gaze, near: distance };
    }
    let distance = (game.mode === "title" ? 13 : 36) * (1 + (game.scale - 1) * 0.55);
    if (this.camera.aspect < 1.4) distance *= 1.4 / this.camera.aspect;
    if (game.mode === "review") distance *= 1.3; // a small window, with somewhere to go in it
    // The title label sits on the left, so the machine sits on the right.
    const x = player.x + (game.mode === "title" ? -1.7 * Math.min(1.8, this.camera.aspect) * 0.55 : Math.cos(player.a) * player.v * 0.32);
    const z = player.y + (game.mode === "title" ? -0.6 : Math.sin(player.a) * player.v * 0.32);
    // Near the edge the machine leaves the middle of the screen, so there's less nothing to look at.
    const { size } = game.ground;
    // In a window on a card there's no room for that, so it stays in the middle.
    const roomy = game.mode === "review" || game.mode === "noticed" ? 0 : 1;
    const wide = Math.min(size / 2, distance * 0.27 * this.camera.aspect * 0.62) * roomy;
    const deep = Math.min(size / 2, distance * 0.27 * 0.7) * roomy;
    this.follow.x += (Math.max(wide, Math.min(size - wide, x)) - this.follow.x) * 0.08;
    this.follow.y += (Math.max(deep, Math.min(size - deep, z)) - this.follow.y) * 0.08;
    const target = new THREE.Vector3(this.follow.x, 0, this.follow.y);
    eye.set(target.x, Math.sin(PITCH) * distance, target.z + Math.cos(PITCH) * distance);
    gaze.setFromRotationMatrix(look.lookAt(eye, target, new THREE.Vector3(0, 0, -1)));
    return { eye, gaze, near: distance };
  }

  // Out of the tile you were stamped into, past the grid it's in and the machine that grid is on,
  // until the whole lawn is one square and you're somewhere in it.
  leaving() {
    const { game } = this;
    const { player, half, seat, modeTicks } = game;
    const ease = (from, to) => {
      const t = Math.max(0, Math.min(1, (modeTicks - from) / (to - from)));
      return t * t * (3 - 2 * t);
    };
    const cell = half * CELL;
    const near = ((cell * 0.84) / GRID) * 13;
    const far = near * (cell * 26 / near) ** ease(50, ACQUIRED.still) * (250 / (cell * 26)) ** ease(ACQUIRED.still, ACQUIRED.out);
    const tile = new THREE.Vector3((GRID - 1) / 2 - seat.y, 0.1, seat.x - (GRID - 1) / 2).applyMatrix4(this.gridPose());
    const hull = new THREE.Vector3(player.x, half * TRAY, player.y);
    const lawn = new THREE.Vector3(game.ground.size / 2, 0, game.ground.size / 2);
    const target = tile.lerp(hull, ease(60, ACQUIRED.still)).lerp(lawn, ease(ACQUIRED.still + 90, ACQUIRED.out));
    const pitch = 1.35 + (PITCH - 1.35) * ease(60, ACQUIRED.still) + 0.3 * ease(ACQUIRED.still, ACQUIRED.out);
    [this.follow.x, this.follow.y] = [target.x, target.z];
    const eye = new THREE.Vector3(target.x, target.y + Math.sin(pitch) * far, target.z + Math.cos(pitch) * far);
    const gaze = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().lookAt(eye, target, new THREE.Vector3(0, 0, -1)));
    return { eye, gaze, near: far };
  }

  snap() {
    this.follow.x = this.game.player.x;
    this.follow.y = this.game.player.y;
    for (let i = 0; i < 90; i++) this.wish();
    const { eye, gaze, near } = this.wish();
    this.near = near;
    this.eye.copy(eye);
    this.gaze.copy(gaze);
  }

  // One game tick of everything that's only for show.
  advance(events) {
    const { game } = this;
    this.time += 1 / 60;
    uniforms.time.value = this.time;
    if (this.ground !== game.ground) {
      this.ground = game.ground;
      this.land.use(game.ground);
      if (game.mode === "folding") {
        // Start where we were, in the new, smaller world.
        const { player } = game;
        const old = { x: this.eye.x - this.follow.x, y: this.eye.y, z: this.eye.z - this.follow.y };
        this.follow.x = player.x;
        this.follow.y = player.y;
        this.eye.set(player.x + old.x / FOLD_SCALE, old.y / FOLD_SCALE, player.y + old.z / FOLD_SCALE);
        this.bits.length = this.rings.length = this.trash.length = this.returns.length = 0;
      } else this.snap();
    }
    this.roll += game.player.v / 60;
    for (const event of events) this.react(event);
    this.settleIn();
    const { eye, gaze, near } = this.wish();
    const pace = game.mode === "picked" ? 1 : game.mode === "folding" ? 0.022 : game.mode === "build" ? 0.2 : 0.11;
    // The light goes when the press comes down, and it's back once whoever it was has made up its mind.
    const dark = game.mode === "review" && game.review.taken === game.review.you ? Math.max(0, game.review.after / REVIEW.after - 0.45) * 1.9 : 0;
    this.gloom = dark || this.gloom * 0.94;
    this.eye.lerp(eye, pace);
    this.gaze.slerp(gaze, pace);
    this.near += (near - this.near) * pace;
    this.settling = this.eye.distanceTo(eye) > eye.y * 0.004;
    this.shake *= 0.86;
    this.returns = this.returns.filter((each) => ++each.age < RETURN);
    this.bits.forEach(fall);
    this.trash.forEach(fall);
    this.trash = this.trash.filter((junk) => junk.t > 0);
    this.bits = this.bits.filter((bit) => bit.t > 0);
    for (const ring of this.rings) ring.t -= 1 / 60;
    this.rings = this.rings.filter((ring) => ring.t > 0);
    this.samples = game.mode === "build" ? this.samples.filter((sample) => ++sample.age < 26) : [];
    for (const [key, value] of this.recoil) value > 1 ? this.recoil.set(key, value - 1) : this.recoil.delete(key);
    // Nothing comes between you and the factory while you're working on it.
    this.aside += ((game.mode === "build" ? 1 : 0) - this.aside) * 0.2;
    this.moveBarrels();
    this.factory.hold(...this.looked);
    this.watchBoxes();
    if (game.mode === "drive" && game.tick % 7 === 0) this.smoke();
  }

  // The factory on screen: the running one, or the copy that shows what you're building.
  get shown() {
    return this.game.mode === "build" ? this.game.trial : this.game.factory;
  }

  // The factory being edited, and where it's drawn.
  get opened() {
    return this.floors.at(-1);
  }

  // And every one it's inside of, outermost first.
  get floors() {
    const floors = [this.shown];
    if (this.game.mode === "build") for (const index of this.game.builder.trail) floors.push(floors.at(-1)?.cells[index]?.nested);
    return floors;
  }

  // The tile that holds it, and the factory that's in, once you're inside a subsidiary.
  get around() {
    const { floors } = this;
    const parent = floors.at(-2);
    const tile = parent?.cells[this.game.builder.trail.at(-1)];
    return tile?.nested ? { tile, parent } : null;
  }

  // How long ago each side of it last put something in its box.
  watchBoxes() {
    const { tile } = this.around || {};
    if (!tile) return void (this.boxed = null);
    // Everything outside goes flat as you come in.
    this.factory.flat += (0.1 - this.factory.flat) * 0.2;
    if (this.boxed?.inside !== tile.nested) (this.factory.flat = 1), (this.boxed = { inside: tile.nested, count: tile.boxes.map((box) => box?.length), ages: [99, 99, 99, 99] });
    const { count, ages } = this.boxed;
    for (const side of [1, 2, 3]) {
      const now = tile.boxes[side].length;
      ages[side] = now > count[side] ? 0 : ages[side] + 1;
      count[side] = now;
    }
  }

  // The subsidiary under the cursor, and how much bigger it can get without hiding a machine beside it.
  get looked() {
    const { builder, mode } = this.game;
    const { x, y } = builder || {};
    const nested = mode === "build" ? this.opened?.cells[at(x, y)]?.nested : null;
    if (!nested) return [null, 0];
    const around = [-1, 0, 1].flatMap((dy) => [-1, 0, 1].map((dx) => at(x + dx, y + dy))).filter((index) => index !== at(x, y));
    const crowded = around.some((index) => (this.opened.cells[index]?.part ?? "belt") !== "belt");
    return [nested, crowded ? 0.12 : 0.8];
  }

  // Barrels come and go with the lines that lead to them, while you watch.
  moveBarrels() {
    const { game, barrels } = this;
    if (game.mode === "folding") return barrels.clear();
    const factories = new Set([this.shown, game.mode === "build" ? this.opened : null]);
    const wanted = new Set();
    for (const factory of factories) for (const [side, lane] of factory?.outlets() || []) wanted.add(`${factory.defId} ${side} ${lane}`);
    for (const key of wanted) if (!barrels.has(key)) barrels.set(key, 0);
    for (const [key, out] of barrels) {
      if (!wanted.has(key) && out < 0.05) barrels.delete(key);
      else barrels.set(key, out + ((wanted.has(key) ? 1 : 0) - out) * 0.22);
    }
  }

  // Direct mail leaves by whichever hatch is next: it only opens for the moment.
  flap({ side, lane }) {
    const key = `${this.shown.defId} ${side} ${lane}`;
    this.barrels.set(key, Math.max(this.barrels.get(key) || 0, 0.85));
  }

  // `edge` is how far from the middle the hull's side is, in cells.
  drawBarrels(factory, grid, edge, height, size) {
    for (const [key, out] of this.barrels) {
      const [def, side, lane] = key.split(" ").map((part, i) => (i ? Number(part) : part));
      if (def !== factory.defId) continue;
      const kick = factory === this.shown ? (this.recoil.get(side * 10 + lane) || 0) * 0.04 : 0;
      const far = edge - kick - (1 - out) * 0.75 * size;
      const across = lane - 2;
      const [x, z] = side === 1 ? [-across, far] : side === 3 ? [-across, -far] : [-far, across];
      this.machine.nozzle.add(within(grid, x, height, z, (side * Math.PI) / 2, size / CELL));
    }
  }

  smoke() {
    const { player, half } = this.game;
    const back = -0.95 * half;
    const side = -0.95 * half;
    this.bits.push({ puff: true, x: player.x + Math.cos(player.a) * back - Math.sin(player.a) * side, y: player.y + Math.sin(player.a) * back + Math.cos(player.a) * side, h: 1.35 * half, vx: 0.3, vy: -0.2, vh: 1.7, g: 0.4, t: 0.9, whole: 0.9, size: 0.2, ink: INK.steel, spin: 0, turn: 0 });
  }

  burst(x, y, h, ink, count, force = 4, size = 0.13) {
    if (this.bits.length > 1300) return;
    for (let i = 0; i < count; i++) {
      const angle = this.chance() * Math.PI * 2;
      const speed = force * (0.35 + this.chance() * 0.8);
      const t = 0.35 + this.chance() * 0.45;
      this.bits.push({ x, y, h, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, vh: 2 + this.chance() * force, t, whole: t, size: size * (0.6 + this.chance() * 0.8), ink: Array.isArray(ink) ? ink[i % ink.length] : ink, spin: angle, turn: this.chance() * 0.3 });
    }
  }

  // Goods with no room on the line go over the side in bin bags, beside the chute they came in by.
  // In their own colours they looked like something you were firing.
  dump(product) {
    if (++this.binned % 3) return; // three to a bag
    const { player, half } = this.game;
    const lane = CORES[product.kind].chute - 2 || (this.chance() < 0.5 ? -1 : 1);
    const side = Math.sign(lane);
    const cos = Math.cos(player.a);
    const sin = Math.sin(player.a);
    const ahead = 0.9 * half;
    const out = side * half * 0.8;
    const push = side * (2 + this.chance() * 2);
    const back = -1 - this.chance() * 2;
    this.trash.push({
      x: player.x + cos * ahead - sin * out,
      y: player.y + sin * ahead + cos * out,
      h: TRAY * half + 0.2,
      vx: cos * back - sin * push,
      vy: sin * back + cos * push,
      vh: 4 + this.chance() * 2,
      t: 2.6,
      spin: this.chance() * 6,
      turn: 0.12,
    });
  }

  ring(x, y, r, ink, t = 0.3) {
    this.rings.push({ x, y, r, ink, t, whole: t });
  }

  react(event) {
    const { game } = this;
    switch (event.type) {
      case "mow": {
        if (this.chance() < 0.75) {
          const spread = (this.chance() - 0.5) * 2 * game.mouth;
          const { a } = game.player;
          this.burst(event.x - Math.sin(a) * spread, event.y + Math.cos(a) * spread, 0.3, [INK.lush, INK.lushDark, INK.paper], Math.min(4, 1 + event.cut), 2.6, 0.14);
        }
        break;
      }
      case "fell":
        this.burst(event.x, event.y, 0.6, [INK.lushDark, 0x7a5a3c], 8, 3.5, 0.2);
        break;
      case "eat":
        this.burst(event.x, event.y, 0.5, [INK.paper, CORES.P.ink], 7, 3.5, 0.15);
        this.ring(event.x, event.y, event.r * 1.6, INK.paper, 0.22);
        break;
      case "sunk":
        this.ring(event.x, event.y, 6, INK.paper, 0.5);
        this.burst(event.x, event.y, 3, [0xb8c2d2, INK.paper], 26, 7, 0.3);
        this.shake = 0.6;
        break;
      case "bite":
        this.burst(event.x, event.y, 1.6, [0xb8c2d2, INK.paper, CORES.S.ink], 34, 9, 0.38);
        this.ring(event.x, event.y, 4.5, INK.paper, 0.35);
        this.shake = 0.5;
        break;
      case "kill":
        this.burst(event.x, event.y, 0.4, [INK.black, INK.paper, INK.danger], 9, 4.5, 0.16);
        break;
      case "fire":
        this.recoil.set(event.side * 10 + (event.lane ?? 0), 8);
        this.flap(event);
        this.burst(event.x, event.y, TRAY * game.half, INK.steel, 2, 1.5, 0.12);
        break;
      case "trial":
        this.recoil.set(event.side * 10 + event.lane, 8);
        this.flap(event);
        this.samples.push({ ...event, age: 0 });
        break;
      case "open": {
        const wide = event.mass ** 0.3;
        if (LAYERS[event.op]) {
          const { ink, open } = LAYERS[event.op];
          this.ring(event.x, event.y, (open.blast?.radius || open.freeze?.radius || (open.pull ? 1.4 : 0.8)) * wide, ink, open.blast ? 0.32 : 0.24);
          this.burst(event.x, event.y, 0.5, ink, open.blast ? 12 : 5, open.blast ? 7 : 3.5, 0.15);
        } else if (event.op === "crate") this.burst(event.x, event.y, 0.5, [INK.carton, INK.board], 7, 4, 0.2);
        else if (event.hit) this.burst(event.x, event.y, 0.5, CORES[event.kind].ink, 3, 3, 0.11);
        break;
      }
      case "crash":
        this.burst(event.x, event.y, 0.7, [INK.paper, LAYERS.pull.ink], Math.min(12, 3 + event.count * 2), 4, 0.15);
        break;
      case "returned":
        this.returns.push({ ...event, age: 0 });
        break;
      case "double":
        this.burst(event.x, event.y, 0.6, LAYERS[event.op].ink, 2, 2, 0.1);
        break;
      // The doors open, and it all comes out at once.
      case "winter":
        this.ring(event.x, event.y, WINTER.reach, LAYERS.ice.ink, 0.8);
        this.ring(event.x, event.y, WINTER.reach * 0.6, INK.paper, 0.6);
        for (let i = 0; i < 24; i++) this.burst(event.x + Math.cos(i * 2.4) * (3 + i * 0.6), event.y + Math.sin(i * 2.4) * (3 + i * 0.6), 2.5, [0xffffff, LAYERS.ice.ink], 4, 2.5, 0.2);
        this.shake = Math.max(this.shake, 0.3);
        break;
      case "spill":
        this.dump(event.product);
        break;
      case "gather": {
        const { x, y, a } = game.player;
        const out = game.half + 0.5;
        this.ring(x + Math.cos(a) * out, y + Math.sin(a) * out, 1.1, CORES[event.kind].ink, 0.2);
        this.burst(x + Math.cos(a) * out, y + Math.sin(a) * out, 0.6, CORES[event.kind].ink, 3, 2, 0.13);
        break;
      }
      case "chill":
        this.burst(game.player.x, game.player.y, TRAY * game.half + 0.4, [0xffffff, LAYERS.ice.ink], 3, 1.6, 0.12);
        break;
      case "mend":
      case "dividend":
        this.burst(game.player.x, game.player.y, TRAY * game.half + 0.4, event.type === "mend" ? [INK.hull, INK.paper] : [INK.black, INK.paper], 4, 1.6, 0.13);
        break;
      case "hurt":
        this.shake = Math.min(0.9, this.shake + event.amount * 0.04);
        this.burst(game.player.x, game.player.y, 1, [INK.hull, INK.danger], 7, 5, 0.16);
        break;
      case "lightning":
        this.strikes = (this.strikes || []).filter((strike) => this.time - strike.at < 0.25).concat({ ...event, at: this.time });
        this.ring(event.x, event.y, 2.2, INK.paper, 0.3);
        this.burst(event.x, event.y, 0.3, [INK.black, INK.paper], 10, 6, 0.18);
        this.shake = Math.max(this.shake, 0.25);
        break;
      case "level":
        this.ring(game.player.x, game.player.y, 7, INK.paper, 0.6);
        break;
      case "wake":
        this.shake = Math.max(this.shake, 0.7);
        this.burst(event.x, event.y, 1.5, [0x8a6a48, INK.lushDark, INK.lush], 34, 7, 0.3);
        break;
      case "slam":
        this.shake = Math.max(this.shake, 0.8);
        this.ring(event.x, event.y, event.r * 1.1, INK.paper, 0.4);
        for (let i = 0; i < 12; i++) this.burst(event.x + Math.cos(i * 0.52) * event.r * 0.8, event.y + Math.sin(i * 0.52) * event.r * 0.8, 0.2, [0x8a6a48, INK.lushDark], 3, 4, 0.24);
        break;
      case "erupt":
        this.shake = Math.max(this.shake, 0.2);
        this.burst(event.x, event.y, 0.3, [0x8a6a48, 0x6d4e30, INK.lushDark], 14, 6, 0.24);
        break;
      case "uproot":
        if (this.chance() < 0.5) this.burst(event.x, event.y, 0.4, [0x7a5a3c, CORES.F.ink], 3, 3.5, 0.18);
        break;
      case "dry":
        this.burst(event.x, event.y, 0.4, [INK.paper, 0x57b7b4], 16, 5, 0.24);
        break;
      case "swell":
        this.burst(event.x, event.y, 1.2, [0x57b7b4, INK.paper], 16, 5, 0.26);
        break;
      case "surge":
        this.shake = Math.max(this.shake, 0.7);
        this.ring(event.x, event.y, event.r * 1.15, INK.paper, 0.4);
        this.burst(event.x, event.y, 0.8, [0x2f9aa3, 0x57b7b4, INK.paper], 40, 10, 0.32);
        break;
      case "ebb":
        this.ring(event.x, event.y, 3, 0x57b7b4, 0.3);
        this.burst(event.x, event.y, 0.6, [INK.paper, 0x57b7b4], 18, 6, 0.24);
        break;
      case "drink":
        this.shake = Math.max(this.shake, 0.18);
        this.burst(event.x, event.y, 0.6, [0x2f9aa3, 0x57b7b4, INK.paper], 14, 7, 0.26);
        this.ring(event.x, event.y, 2.6, INK.paper, 0.26);
        break;
      case "acquired":
        this.shake = 0.12;
        this.bits.length = this.rings.length = this.trash.length = this.returns.length = 0;
        break;
      case "won":
        this.shake = 1;
        this.burst(game.player.x, game.player.y, 1.5, [0xb8c2d2, INK.paper, LAYERS.fizz.ink], 60, 11, 0.4);
        break;
    }
  }

  aim() {
    const { camera } = this;
    camera.position.copy(this.eye);
    camera.quaternion.copy(this.gaze);
    camera.near = Math.min(1, this.near * 0.3);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
  }

  draw() {
    const { game, camera } = this;
    const { player } = game;
    this.aim();
    if (this.shake > 0.01) {
      const sway = game.mode === "picked" ? this.near / 36 : 1;
      camera.position.x += Math.sin(this.time * 71) * this.shake * 0.35 * sway;
      camera.position.y += Math.sin(this.time * 93) * this.shake * 0.35 * sway;
    }
    const close = game.mode === "build";
    camera.updateMatrixWorld();
    this.lightUp(player);
    outline.width.value = close || this.near < 4 ? 0.0026 : 0.0017;

    const seen = this.eye.y * 0.36 + 4;
    this.water.draw(game.river);
    if (game.river?.nodes.length) this.spring.add(pose(game.river.source.x, 0, game.river.source.y, 0, 2.4));
    this.land.draw(this.follow.x, this.follow.y - 1, seen * Math.max(1, camera.aspect) + 1, seen + 3, game);
    if (game.mode === "folding") this.drawFold();
    else this.drawHull();
    if (close) this.drawEditor();
    this.drawCreatures();
    this.drawLoose();
    if (game.mode === "noticed" || game.mode === "passed") this.loom();
    finishSwarms();
    this.crop();
    this.renderer.render(this.scene, camera);
  }

  // Seen through a window, the game keeps its size: the window closes in round you, and you stay where you are.
  crop() {
    const { renderer, window: hole } = this;
    const { x, y } = this.offset;
    renderer.setViewport(x, -y, innerWidth, innerHeight);
    renderer.setScissorTest(Boolean(hole));
    if (hole) renderer.setScissor(hole.x, innerHeight - hole.y - hole.h, Math.max(0, hole.w), Math.max(0, hole.h));
  }

  // How far the middle of the picture is from the middle of the screen, in pixels, down and to the right.
  get offset() {
    const { window: hole } = this;
    return hole ? { x: hole.x + (hole.w - innerWidth) / 2, y: hole.y + (hole.h - innerHeight) / 2 } : { x: 0, y: 0 };
  }

  // Something passes between you and the sun, teeth first, and stops. Then you have a price tag.
  loom() {
    const { game, factory } = this;
    const { player, half, mode, modeTicks } = game;
    const height = 21;
    const size = 34;
    const t = Math.max(0, Math.min(1, (modeTicks - 40) / 110));
    const away = mode === "passed" ? 1 - Math.min(1, modeTicks / 70) ** 2 : 1 - (1 - t) ** 2.2;
    const here = this.loomed && mode === "passed" ? this.loomed : (this.loomed = { x: player.x, y: player.y });
    // The sun stands to one side, so the thing itself is too.
    const place = pose(here.x - (14 / 32) * height - (1 - away) * 100, height, here.y - (13 / 32) * height, 0, size, 0.1, size);
    if (away > 0) {
      this.looming[0].add(place);
      this.looming[1].add(within(place, 1.18, 0, 0, 0, 1, 1, 1.22));
      this.looming[2].add(within(place, 1.32, 0, 0, 0, 1, 1, 1.18));
    }
    const pop = mode === "passed" ? Math.max(0, 1 - modeTicks / 45) : Math.max(0, Math.min(1, (modeTicks - NOTICE * 0.66) / 14));
    if (!pop) return;
    const bounce = 1 + Math.sin(pop * Math.PI) * 0.35;
    factory.swarms.tag.add(pose(player.x, half * 1.5 + (mode === "passed" ? 0 : (1 - pop) * 5), player.y, Math.PI / 2, 2.6 * bounce * pop));
  }

  // The shadows get finer the closer the camera comes: three factories down, a belt is thinner than a blade of grass.
  lightUp(player) {
    const { sun } = this;
    const { mode } = this.game;
    const looming = mode === "noticed" || mode === "passed";
    sun.intensity = Math.PI * (1 - Math.min(1, this.gloom));
    sun.shadow.intensity = looming ? 0.72 : 1;
    const wide = Math.max(0.3, Math.min(looming ? 44 : 27, this.near * (looming ? 1.4 : 0.75)));
    const centre = wide < 26 ? new THREE.Vector3(this.eye.x, this.eye.y, this.eye.z).add(new THREE.Vector3(0, 0, -this.near).applyQuaternion(this.gaze)) : new THREE.Vector3(player.x, 0, player.y);
    sun.target.position.copy(centre);
    sun.position.set(centre.x - 14, centre.y + 32, centre.z - 13);
    if (Math.abs(sun.shadow.camera.right - wide) < wide * 0.01) return;
    Object.assign(sun.shadow.camera, { left: -wide, right: wide, top: wide, bottom: -wide });
    sun.shadow.camera.updateProjectionMatrix();
    sun.shadow.normalBias = (0.03 * wide) / 27;
    sun.shadow.bias = -0.0008 * Math.max(0.1, wide / 27);
  }

  drawHull() {
    const { game } = this;
    // How many pixels one unit of world covers, so nothing smaller than a dot gets drawn.
    this.factory.pixels = (innerHeight * Math.min(devicePixelRatio, 2)) / (2 * Math.tan((FOV * Math.PI) / 360) * this.near);
    const { around, base, floors } = this;
    if (!base) this.drawVehicle(this.hullPose(), game.mouth / game.half, 1);
    // Inside a subsidiary, the parent's crates would only be in the way.
    this.factory.quiet = floors.length - 1 - base;
    this.factory.trail = new Set(floors.slice(1));
    this.factory.drawFactory(floors[base], this.gridPose());
    if (!base) for (const { x, y, product, age } of this.returns) this.factory.drawReturn(product, this.gridPose(), x, y, (age + 1) / RETURN);
    this.factory.quiet = 0;
    if (around && this.boxed) this.factory.drawBays(around.tile, around.parent, this.editPose(), (game.modeTicks % CRATE) / CRATE, this.boxed.ages);
    if (!base) this.drawBarrels(this.shown, this.gridPose(), 1 / CELL, (0.72 - TRAY) / CELL, 1);
    if (game.mode === "build" && game.builder.path.length > 1 && this.opened) this.drawBarrels(this.opened, this.editPose(), 2.5, 0.3, 0.6);
  }

  drawSamples() {
    const hull = this.hullPose();
    for (const { side, lane, product, age } of this.samples) {
      const along = (lane - 2) * CELL;
      const out = 1.32 + age * 0.03;
      const [x, z] = side === 1 ? [-along, out] : side === 3 ? [-along, -out] : [-out, along];
      this.factory.drawProduct(product, hull, x, 0.66, z, 0, 0.27 * Math.min(1, (26 - age) / 8), 0);
    }
  }

  // `whole` runs from 0 to 1 as the parts arrive.
  drawVehicle(matrix, mouth, whole) {
    const { machine: m } = this;
    const come = (from) => {
      const t = Math.max(0, Math.min(1, (whole - from) / 0.4));
      const bounce = 1 - (1 - t) ** 3;
      return { shown: t > 0, away: 1 - bounce };
    };
    const put = (swarm, from, x, y, z, a, sx, sy, sz, ox, oy, oz) => {
      const { shown, away } = come(from);
      if (shown) swarm.add(within(matrix, x + ox * away, y + oy * away, z + oz * away, a, sx, sy, sz));
    };
    put(m.axle, 0, 0, 0, 0, 0, 1, 1, 1, 0, 3, 0);
    put(m.tray, 0.1, 0, 0, 0, 0, 1, 1, 1, 0, 4, 0);
    put(m.header, 0.35, 1.18, 0, 0, 0, 1, 1, mouth, 5, 0, 0);
    for (const s of [-1, 1]) put(m.cheek, 0.4, 1.18, 0, s * mouth, 0, 1, 1, 1, 5, 0, s * 2);
    // The chimney and the driver duck while you're in the factory: from above, one looks like a barrel and the other hides one.
    const up = 1 - this.aside;
    if (up > 0.02) {
      put(m.stack, 0.5, -0.95, 0.5 * this.aside, -0.95, 0, up, up, up, 0, 5, 0);
      put(m.boss, 0.6, -0.98, 0.5 * this.aside, 0.93, 0, up, up, up, 0, 6, 0);
    }
    const reel = come(0.45);
    if (reel.shown) {
      const spin = new THREE.Matrix4().makeRotationZ(-this.roll * 2.2 - this.time * 1.5);
      const place = within(matrix, 1.32 + reel.away * 5, 0.38, 0, 0, 1, 1, mouth * 0.97);
      m.reel.add(place.multiply(spin));
    }
    for (const [x, r] of [[-0.62, 0.36], [0.58, 0.27]]) {
      for (const s of [-1, 1]) {
        const { shown, away } = come(0.2);
        if (!shown) continue;
        const spin = new THREE.Matrix4().makeRotationZ(-this.roll / r / 1.5);
        m.wheel.add(within(matrix, x, r, s * (1.02 + away * 4), 0, r, r, r * 0.62).multiply(spin));
      }
    }
  }

  // The old machine is stamped into a tile while the new one is bolted on around it.
  drawFold() {
    const { game } = this;
    const { player, half } = game;
    const t = game.modeTicks / FOLD_TICKS;
    const middle = pose(player.x, 0, player.y, player.a, 1);
    const tile = within(this.gridPose(), 0, 0, 0, 0, 1);
    const old = (1.5 * 1.39) / FOLD_SCALE;
    const stamp = 0.5;
    if (t < stamp) {
      const squash = t > stamp - 0.05 ? 1 - (t - stamp + 0.05) * 14 : 1;
      const nested = game.factory.cells[at(2, 2)].nested;
      const hull = within(middle, 0, 0, 0, 0, old, old * squash, old);
      this.drawVehicle(hull, 1.22, 1);
      this.factory.drawFactory(nested, within(hull, 0, TRAY, 0, 0, CELL, CELL, CELL, new THREE.Matrix4()));
      // Down comes the press.
      const drop = Math.max(0, 1 - (t / stamp) ** 5) * 9;
      this.machine.press.add(within(middle, 0, old * 0.72 * squash + drop, 0, 0, old * 1.05));
    } else {
      if (!this.stamped || this.stamped !== game.tier) {
        this.stamped = game.tier;
        this.shake = 1.3;
        this.ring(player.x, player.y, 6, INK.paper, 0.5);
        this.burst(player.x, player.y, 0.4, [INK.hull, INK.paper, INK.black], 50, 8, 0.2);
      }
      const rest = (t - stamp) / (1 - stamp);
      this.machine.press.add(within(middle, 0, 0.6 + rest * 24, 0, 0, old * 1.05));
      this.drawVehicle(pose(player.x, 0, player.y, player.a, half), game.mouth / half, Math.min(1, rest * 1.5));
      const lift = Math.min(1, rest * 2.5);
      if (rest < 0.3) {
        const grid = within(this.gridPose(), 0, -(1 - lift) * 1.2, 0, 0, 1, 1, 1, new THREE.Matrix4());
        this.factory.swarms.sub.add(within(grid, 0, 0, 0, 0, 1.6 - lift * 0.6));
        this.factory.drawFactory(game.factory.cells[at(2, 2)].nested, within(grid, 0, 0.105, 0, 0, 0.168 * (1.6 - lift * 0.6), 0.168, 0.168 * (1.6 - lift * 0.6), new THREE.Matrix4()), 1);
      } else this.factory.drawFactory(game.factory, tile);
    }
  }

  drawEditor() {
    const { game, factory } = this;
    const { builder } = game;
    this.drawSamples();
    const matrix = this.editPose();
    const { cell, hand } = builder;
    const lift = cell ? (cell.part === "belt" ? 0.12 : 0.72) : 0.05;
    factory.drawCursor(matrix, builder.x, builder.y, lift, INK.paper, this.looked[0]);
    const held = hand !== "belt" || !cell;
    if (held && cell?.part !== "sub" && builder.fits(hand) && !builder.drag && !(cell && hand.startsWith("sub"))) factory.drawGhost(matrix, hand, builder.x, builder.y, builder.shaped(hand).d, lift + 0.12 + Math.sin(this.time * 5) * 0.05);
  }

  drawCreatures() {
    const { game } = this;
    const far = this.eye.y * 0.62 + 6;
    const editing = game.mode === "build";
    for (const creature of game.creatures) {
      const { kind, r, x, y } = creature;
      if (isHidden(creature) && editing) continue;
      if (Math.abs(x - this.follow.x) > far * this.camera.aspect || Math.abs(y - this.follow.y) > far) continue;
      const looks = creature.state === "asleep" ? "hillAsleep" : kind.looks || creature.type;
      const edible = creature.boss || kind.wave ? canSwallow(game, creature) : isEdible(game, creature);
      const accent = edible || isHidden(creature) ? NATURAL[kind.looks || creature.type] : INK.danger;
      let tint = null;
      let strength = 1;
      if (creature.frozen > 0) [tint, strength] = [LAYERS.ice.ink, 0.6];
      else if (creature.flash > 0) [tint, strength] = [0xffffff, kind.bulk ? 0.16 : 0.75]; // something that size is always being hit
      const pace = this.time * (kind.air ? 22 : 9) + creature.id;
      const still = creature.frozen > 0;
      const wind = creature.state === "windup" ? Math.sin(this.time * 60) * 0.1 : 0;
      const bob = still ? 0 : Math.abs(Math.sin(pace)) * 0.12;
      if (creature.type === "storm" && !creature.boss) {
        // Last year's catastrophe.
        this.creatures.storm.add(pose(x, 1.7 + Math.sin(this.time + creature.id) * 0.15 + this.aside * 60, y, Math.sin(this.time * 0.3 + creature.id) * 0.5, r * 0.85), accent, tint, strength);
        if (!editing) this.factory.swarms.tag.add(pose(x, 2.7, y, Math.PI / 2, 0.55));
        continue;
      }
      if (kind.ai === "hill" || kind.ai === "burrow") {
        this.drawGround(creature, looks, accent, tint, strength, editing);
        continue;
      }
      if (kind.wave) {
        this.drawSwell(creature, accent, tint, strength, editing);
        continue;
      }
      if (creature.type === "storm") {
        this.sunk += ((edible ? 1 : 0) - this.sunk) * 0.09;
        const height = 6.2 - 4 * this.sunk + this.aside * 60;
        const gulp = creature.bite > 0.9 ? 1 + Math.sin(this.time * 50) * 0.12 : 1;
        this.creatures.storm.add(pose(x, height + Math.sin(this.time) * 0.3, y, Math.sin(this.time * 0.2) * 0.4, r * gulp, r * (creature.state === "retreat" ? 0.6 : 1), r / gulp), accent, tint, strength);
        if (edible) this.factory.swarms.tag.add(pose(x, height + r * 0.75, y, Math.PI / 2, 1.9));
        else this.drawHealth({ ...creature, y: y + r * 0.9 }, height + r);
        continue;
      }
      const crouch = creature.state === "walk" && kind.ai === "hop" && creature.t < 0.25 ? 0.75 : 1;
      // Whatever's beside the hull leaves the view while you edit: up if it flies, down if it doesn't.
      const beside = Math.hypot(x - game.player.x, y - game.player.y) < game.half * 2 + r;
      const lift = (kind.air ? 0.7 : 0) + creature.lift + (beside ? this.aside * (kind.air ? 60 : -8) : 0);
      this.creatures[looks].add(pose(x, lift + bob * r, y, creature.a + wind + (still ? 0 : Math.sin(pace) * 0.07), r, r * crouch * (1 + bob * 0.4), r), accent, tint, strength);
      if (still) this.effects.ice.add(pose(x, 0, y, creature.id, r * 1.05), LAYERS.ice.ink, null);
      if (editing) continue; // tags and damage bars hang over the factory's edge
      if (canSwallow(game, creature)) this.factory.swarms.tag.add(pose(x, lift + r * (looks === "goose" ? 2.9 : 1.9) + 0.15 + bob * 0.4, y, Math.PI / 2, creature.shrink > 1 ? 0.4 : kind.home < game.tier ? 0.55 : 0.75 + r * 0.35));
      else if (!edible) this.drawHealth(creature, lift + r * (looks === "goose" ? 2.9 : 1.9) + 0.35);
    }
  }

  // It rears up as it comes, and it's as tall as what's left of it.
  drawSwell(swell, accent, tint, strength, editing) {
    const { r, x, y, a, state, id } = swell;
    const flat = state === "flat";
    const tall = flat ? 0.22 : 0.5 + 0.5 * share(swell);
    const rise = (this.rises.get(swell) || 0) * 0.86 + tall * 0.14;
    this.rises.set(swell, rise);
    const room = this.room(x, y);
    if (!room) return;
    const sway = swell.frozen > 0 ? 0 : Math.sin(this.time * 7 + id) * 0.05;
    const wide = r * (0.8 + 0.3 * rise) * room;
    this.creatures.swell.add(pose(x, 0.02, y, a, wide, r * (rise + sway) * 1.25 * room, wide), accent, tint, strength);
    if (swell.frozen > 0) this.effects.ice.add(pose(x, 0, y, id, r * room, r * 0.3 * room, r * room), LAYERS.ice.ink, null);
    if (editing) return;
    if (canSwallow(this.game, swell)) this.factory.swarms.tag.add(pose(x, 1.3, y, Math.PI / 2, 1.7));
    else this.drawHealth({ ...swell, y: y - r * 0.6 }, r * 1.5);
  }

  // Hills and molehills: ground that gets up, comes up, and comes down.
  drawGround(creature, looks, accent, tint, strength, editing) {
    const { game, effects: fx } = this;
    const { kind, r, x, y, state, t } = creature;
    const beside = Math.hypot(x - game.player.x, y - game.player.y) < game.half * 2 + r;
    const drop = beside ? this.aside * -9 : 0;
    const swarm = this.creatures[looks];
    const warn = (reach, share) => {
      if (editing) return;
      fx.disc.add(pose(x, 0.07, y, 0, reach * share), INK.danger);
      fx.ring.add(pose(x, 0.08, y, 0, reach), INK.danger);
      if (Math.hypot(x - game.player.x, y - game.player.y) < game.half * 1.5 + reach) for (const wide of [reach, reach * share]) fx.ring.add(pose(x, game.half * 0.95, y, 0, wide), INK.danger);
    };
    if (kind.ai === "burrow") {
      if (state === "under") return swarm.add(pose(x, -0.16, y, creature.a, 0.5, 0.42 + Math.abs(Math.sin(this.time * 14 + creature.id)) * 0.12, 0.5), accent);
      if (state === "windup") return warn(r + MOLE.reach, 1 - t / MOLE.warning);
      // Up in a moment, down at the end.
      const up = Math.min(1, state === "stand" ? Math.min((MOLE.stand - t) * 7, t * 4) : 1);
      const jolt = 1 + Math.max(0, 0.3 - (MOLE.stand - t)) * (state === "stand" ? 1.6 : 0);
      swarm.add(pose(x, (up - 1) * 1.1 * r + drop, y, Math.atan2(game.player.y - y, game.player.x - x), r, r * jolt, r), accent, tint, strength);
    } else if (state === "asleep") {
      // Scenery doesn't usually breathe.
      const breath = Math.sin(this.time * 1.3 + creature.id);
      swarm.add(pose(x, drop, y, creature.a, r * (1 + breath * 0.006), r * (0.94 + breath * 0.035), r * (1 + breath * 0.006)), accent, tint, strength);
    } else {
      const shake = state === "waking" ? Math.sin(this.time * 55) * 0.09 : 0;
      const rise = state === "waking" ? -0.42 * r * Math.min(1, t / 1.1) : 0;
      const rear = state === "windup" ? Math.sin(Math.min(1, (HILL.windup - t) / 0.7) * Math.PI * 0.5) * 1.5 : 0;
      const step = state === "walk" && creature.frozen <= 0 ? Math.abs(Math.sin(this.time * 4 + creature.id)) * 0.22 : 0;
      if (state === "windup") warn(HILL.slam, 1 - t / HILL.windup);
      swarm.add(pose(x + shake, rise + rear + step + drop, y, creature.a + (creature.frozen > 0 ? 0 : Math.sin(this.time * 4 + creature.id) * 0.05), r), accent, tint, strength);
    }
    if (creature.frozen > 0) fx.ice.add(pose(x, 0, y, creature.id, r * 1.02, r * (kind.bulk ? 0.22 : 0.6), r * 1.02), LAYERS.ice.ink, null);
    if (editing) return;
    if (canSwallow(game, creature)) this.factory.swarms.tag.add(pose(x, r * (kind.bulk ? 1.15 : 1.5) + 0.2, y, Math.PI / 2, kind.bulk ? 1.9 : 1.05));
    else if (!isEdible(game, creature)) this.drawHealth({ ...creature, y: y - r * (kind.bulk ? 0.4 : 0) }, r * (kind.bulk ? 1.25 : 1.5) + 0.4);
  }

  // Only for things you've hurt and can't eat yet.
  drawHealth({ hp, kind, full = kind.hp, x, y, r }, height) {
    if (hp >= full) return;
    const wide = 0.5 + r * 0.9;
    const left = Math.max(0, hp / full) * wide;
    this.effects.bit.add(pose(x, height, y, 0, wide + 0.12, 0.05, 0.24), INK.black);
    this.effects.bit.add(pose(x - (wide - left) / 2, height + 0.06, y, 0, left, 0.05, 0.11), INK.paper);
  }

  // How much of something loose is left: whatever's over or beside the hull shrinks away while you edit.
  room(x, y) {
    const { player, half } = this.game;
    return this.aside > 0.01 && Math.hypot(x - player.x, y - player.y) < half * 2.4 + 1 ? Math.max(0, 1 - this.aside * 1.05) : 1;
  }

  drawLoose() {
    const { game, effects: fx } = this;
    const world = this.identity || (this.identity = new THREE.Matrix4());
    for (const good of game.goods) {
      const hop = Math.abs(Math.sin(this.time * 4 + good.id)) * 0.12;
      const room = this.room(good.x, good.y);
      if (!room || (good.t < 5 && Math.sin(good.t * 14) > 0.3)) continue;
      this.factory.drawProduct(good.product, world, good.x, 0.06 + hop, good.y, this.time + good.id, room * (good.crumb ? 0.22 : good.product.type === "crate" ? 0.72 : 0.5), 0);
    }
    for (const junk of this.trash) fx.bag.add(pose(junk.x, junk.h, junk.y, junk.spin, 0.45 * Math.min(1, junk.t * 1.5) * this.room(junk.x, junk.y)));
    for (const shot of game.shots) {
      const room = this.room(shot.x, shot.y);
      if (!room) continue;
      const small = shot.product.type === "crate" || shot.product.mass > 3 ? 1.02 : 0.68;
      const heading = Math.atan2(shot.dy, shot.dx);
      const size = room * small * (shot.power < 1 ? 0.78 : 1) * (1 + 0.07 * shot.product.layers);
      this.factory.drawProduct(shot.product, world, shot.x, 0.62, shot.y, heading + shot.age * 0.12, size, shot.depth > 1 ? 2 : 0);
    }
    for (const shop of game.shops) {
      const pop = this.room(shop.x, shop.y) * Math.min(1, (9 - shop.t) * 6, shop.t * 5) * (1 + (shop.sold || 0) * 0.02);
      if (!pop) continue;
      fx.stall.add(pose(shop.x, 0, shop.y, Math.PI / 2, 1.05 * pop, 1.05 * pop, 1.05 * pop));
      shop.stock.slice(0, 6).forEach((product, i) => this.factory.drawProduct(product, world, shop.x + ((i % 3) - 1) * 0.36, 0.52 * pop, shop.y + 0.62 + Math.floor(i / 3) * 0.3, 0, 0.42 * pop, 1));
    }
    const { river } = game;
    if (river?.nodes.length && game.mode !== "build" && isEdible(game, river.end)) {
      const { end } = river;
      const { next } = river;
      if (next && next.due < SURGE.warning) {
        // As wide as what's left of it, so shooting it visibly helps up to the last moment.
        const reach = river.reach(next.swell);
        const t = 1 - next.due / SURGE.warning;
        fx.disc.add(pose(end.x, 0.08, end.y, 0, reach * t), INK.danger);
        fx.ring.add(pose(end.x, 0.09, end.y, 0, reach), INK.danger);
        if (Math.hypot(end.x - game.player.x, end.y - game.player.y) < game.half * 1.5 + reach) for (const wide of [reach, reach * t]) fx.ring.add(pose(end.x, game.half * 0.95, end.y, 0, wide), INK.danger);
      } else this.factory.swarms.tag.add(pose(end.x, 1.2 + Math.sin(this.time * 4) * 0.15, end.y, Math.PI / 2, 2));
    }
    // Closing in on the bargain.
    for (const well of game.wells) {
      const life = well.t / well.whole;
      const room = this.room(well.x, well.y);
      if (!room) continue;
      fx.disc.add(pose(well.x, 0.04, well.y, 0, well.r * 0.2 * room), INK.black);
      for (const lag of [0, 0.33, 0.66]) fx.ring.add(pose(well.x, 0.07, well.y, 0, well.r * room * Math.max(0.12, (life + lag) % 1)), LAYERS.pull.ink);
      this.factory.drawProduct(well.product, world, well.x, 0.1, well.y, this.time * 6, 0.9 * room, 1);
    }
    for (const patch of game.patches) {
      const life = patch.t / patch.whole;
      const r = patch.r * Math.min(1, life * 3) * this.room(patch.x, patch.y);
      if (!r) continue;
      fx.disc.add(pose(patch.x, 0.035, patch.y, 0, r), LAYERS.fry.ink);
      for (let i = 0; i < 4; i++) {
        const angle = i * 1.7 + patch.x * 3;
        const out = r * (0.3 + 0.45 * ((i * 0.37 + patch.y) % 1));
        const lick = 0.45 + 0.35 * Math.sin(this.time * 13 + i * 2 + patch.x);
        fx.flame.add(pose(patch.x + Math.cos(angle) * out, 0.03, patch.y + Math.sin(angle) * out, angle, 0.6 + r * 0.14, lick * (0.8 + r * 0.25), 0.6 + r * 0.14), i % 2 ? LAYERS.fry.ink : 0xffd98a);
      }
    }
    // Nothing can hurt you while you're in the factory, so nothing there is red.
    for (const bolt of game.mode === "build" ? [] : game.bolts) {
      const t = 1 - bolt.t / bolt.whole;
      fx.disc.add(pose(bolt.x, 0.05, bolt.y, 0, bolt.r * t), INK.danger);
      fx.ring.add(pose(bolt.x, 0.06, bolt.y, 0, bolt.r), INK.danger);
      // And again above the hull, or the one that's about to hit you is the one you can't see.
      const over = Math.hypot(bolt.x - game.player.x, bolt.y - game.player.y) < game.half * 1.5 + bolt.r;
      if (over) for (const r of [bolt.r, bolt.r * t]) fx.ring.add(pose(bolt.x, game.half * 0.95, bolt.y, 0, r), INK.danger);
    }
    for (const strike of this.strikes || []) if (this.time - strike.at < 0.16) fx.bolt.add(pose(strike.x, 0, strike.y, this.time * 9, 1.1), INK.paper);
    for (const ring of this.rings) {
      const t = 1 - ring.t / ring.whole;
      fx.ring.add(pose(ring.x, 0.12, ring.y, 0, ring.r * (0.35 + 0.65 * (1 - (1 - t) ** 2))), ring.ink);
    }
    for (const bit of this.bits) {
      const life = bit.t / bit.whole;
      if (bit.puff) fx.puff.add(pose(bit.x, bit.h, bit.y, 0, bit.size * (1.8 - life) * Math.min(1, life * 4)), bit.ink);
      else fx.bit.add(pose(bit.x, bit.h, bit.y, bit.spin, bit.size * Math.min(1, life * 2.5), bit.size * 0.35, bit.size * Math.min(1, life * 2.5)), bit.ink);
    }
  }

  // Screen to world

  cast(px, py, height) {
    const { x, y } = this.offset;
    px -= x;
    py -= y;
    const point = new THREE.Vector2((px / innerWidth) * 2 - 1, 1 - (py / innerHeight) * 2);
    this.aim(); // the last frame drawn may be out of date
    this.pointer.setFromCamera(point, this.camera);
    return this.pointer.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), -height), new THREE.Vector3());
  }

  // Where a spot in the world is on screen, from -1 to 1 each way with up positive.
  onScreen(x, height, y) {
    this.aim();
    const point = new THREE.Vector3(x, height, y).project(this.camera);
    const { x: right, y: down } = this.offset;
    return { x: point.x + (right * 2) / innerWidth, y: point.y - (down * 2) / innerHeight };
  }

  groundAt(px, py) {
    const hit = this.cast(px, py, 0);
    return hit && { x: hit.x, y: hit.z };
  }

  cellAt(px, py) {
    const grid = this.editPose();
    const height = new THREE.Vector3().setFromMatrixPosition(grid).y;
    const hit = this.cast(px, py, height);
    if (!hit) return null;
    hit.applyMatrix4(grid.invert());
    const x = Math.round(hit.z + 2);
    const y = Math.round(2 - hit.x);
    return { x, y, inside: x >= 0 && y >= 0 && x < GRID && y < GRID };
  }
}

function fall(bit) {
  const pull = bit.g ?? 16;
  bit.t -= 1 / 60;
  bit.x += bit.vx / 60;
  bit.y += bit.vy / 60;
  bit.h += bit.vh / 60;
  bit.vh -= pull / 60;
  if (bit.h < 0.05 && bit.vh < 0 && pull > 0) {
    bit.h = 0.05;
    bit.vh *= -0.3;
    bit.vx *= 0.7;
    bit.vy *= 0.7;
    bit.turn *= 0.7;
  }
  bit.spin += bit.turn;
}

export { CREATURES };
