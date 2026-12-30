// The river: one ribbon through the points the rules move about, cut out of the
// printed map with a rough edge, like everything else on it.
import * as THREE from "three";
import { INK, inkMaterial, rgb } from "./ink.js";
import { LAYERS } from "../data/parts.js";

const STEPS = 4; // slices between two points
const CAP = 5; // slices to round off the wet end
const MOST = 110 * STEPS;
export const WATER_INK = 0x2f9aa3;

export class Water {
  constructor(scene) {
    const colour = (hex) => `vec3( ${rgb(hex).join()} )`;
    const material = inkMaterial({
      instanced: false,
      extraVertex: "attribute vec4 flow;\nvarying vec4 vFlow;\nvarying vec2 vSpot;",
      extraFragment: `
        varying vec4 vFlow; // across from -1 to 1, along, half the width, and 1 for harmless or 2 for frozen, in that order so no edge between two passes through the third
        varying vec2 vSpot;
        float wh( vec2 p ) { return fract( sin( dot( p, vec2( 127.1, 311.7 ) ) ) * 43758.5453 ); }
        float wn( vec2 p ) { vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f ); return mix( mix( wh( i ), wh( i + vec2( 1, 0 ) ), f.x ), mix( wh( i + vec2( 0, 1 ) ), wh( i + vec2( 1, 1 ) ), f.x ), f.y ); }
        //MAIN
        float across = vFlow.x * vFlow.z;
        float bank = vFlow.z - abs( across ) - ( wn( vSpot * 2.6 ) - 0.5 ) * 0.34;
        if ( bank < 0.0 ) discard;
        float run = vFlow.y - uTime * 3.4;
        float streak = wn( vec2( across * 2.4, run * 0.42 ) );
        vec3 water = streak > 0.74 ? ${colour(INK.paper)} : streak > 0.52 ? ${colour(0x57b7b4)} : ${colour(WATER_INK)};
        // Frozen stretches stand still, and crack.
        float crack = abs( wn( vSpot * 1.3 ) - 0.5 );
        vec3 ice = crack < 0.025 ? ${colour(0x3d8fb0)} : ${colour(LAYERS.ice.ink)};
        vec3 deep = vFlow.w > 1.5 ? ice : water;
        // The bank is red while it can hurt you, then paper like any other edge.
        vec3 edge = vFlow.w > 0.5 ? ${colour(INK.paper)} : ${colour(INK.danger)};
        diffuseColor.rgb = bank < 0.2 ? edge : bank < 0.34 ? ${colour(INK.paper)} : deep;
      `,
    });
    const compile = material.onBeforeCompile;
    material.onBeforeCompile = (shader) => {
      compile(shader);
      shader.vertexShader = shader.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\nvFlow = flow;\nvSpot = position.xz;");
    };
    const geometry = new THREE.BufferGeometry();
    this.position = new THREE.BufferAttribute(new Float32Array((MOST + CAP + 1) * 6), 3);
    this.flow = new THREE.BufferAttribute(new Float32Array((MOST + CAP + 1) * 8), 4);
    const count = (MOST + CAP + 1) * 2;
    geometry.setAttribute("position", this.position);
    geometry.setAttribute("flow", this.flow);
    geometry.setAttribute("normal", new THREE.BufferAttribute(new Float32Array(count * 3).map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
    geometry.setAttribute("color", new THREE.BufferAttribute(new Float32Array(count * 3).fill(1), 3));
    const index = [];
    for (let i = 0; i < MOST + CAP; i++) index.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
    geometry.setIndex(index);
    this.mesh = new THREE.Mesh(geometry, material);
    material.side = THREE.DoubleSide;
    this.mesh.receiveShadow = true;
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
    scene.add(this.mesh);
  }

  draw(river) {
    this.mesh.visible = Boolean(river?.nodes.length > 1);
    if (!this.mesh.visible) return;
    const { nodes } = river;
    let slice = 0;
    let along = 0;
    let last = null;
    const put = (x, y, dx, dy, wide, reach, frozen) => {
      if (last) along += Math.hypot(x - last[0], y - last[1]);
      last = [x, y];
      const at = slice++ * 2;
      this.position.setXYZ(at, x + dy * wide, 0.05, y - dx * wide);
      this.position.setXYZ(at + 1, x - dy * wide, 0.05, y + dx * wide);
      const edge = reach > 0.01 ? wide / reach : 1;
      this.flow.setXYZW(at, -edge, along, reach, frozen);
      this.flow.setXYZW(at + 1, edge, along, reach, frozen);
    };
    const calm = (node) => (node.frozen > 0 ? 2 : river.tame(node) && river.swollen(nodes.indexOf(node)) < 0.2 ? 1 : 0);
    const point = (i) => nodes[Math.max(0, Math.min(nodes.length - 1, i))];
    let way = [1, 0];
    for (let i = 0; i < nodes.length - 1; i++) {
      const [a, b, c, d] = [point(i - 1), point(i), point(i + 1), point(i + 2)];
      for (let k = 0; k < STEPS && slice < MOST; k++) {
        const t = k / STEPS;
        const spline = (key) => 0.5 * (2 * b[key] + (c[key] - a[key]) * t + (2 * a[key] - 5 * b[key] + 4 * c[key] - d[key]) * t * t + (3 * b[key] - a[key] - 3 * c[key] + d[key]) * t * t * t);
        const slope = (key) => c[key] - a[key] + 2 * (2 * a[key] - 5 * b[key] + 4 * c[key] - d[key]) * t + 3 * (3 * b[key] - a[key] - 3 * c[key] + d[key]) * t * t;
        const length = Math.hypot(slope("x"), slope("y")) || 1;
        way = [slope("x") / length, slope("y") / length];
        const wide = b.wide + (c.wide - b.wide) * t;
        put(spline("x"), spline("y"), ...way, wide, wide, calm(t < 0.5 ? b : c));
      }
    }
    const end = nodes[nodes.length - 1];
    for (let k = 0; k <= CAP; k++) {
      const angle = (k / CAP) * (Math.PI / 2);
      const out = Math.sin(angle) * end.wide;
      put(end.x + way[0] * out, end.y + way[1] * out, ...way, Math.max(0.02, Math.cos(angle) * end.wide), Math.max(0.02, Math.cos(angle) * end.wide), calm(end));
    }
    this.mesh.geometry.setDrawRange(0, (slice - 1) * 6);
    for (const attribute of [this.position, this.flow]) attribute.needsUpdate = true;
  }
}
