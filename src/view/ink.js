// The printing press: flat inks, shadows made of black dots, and black outlines.
// Everything on screen is drawn in batches of one shape, called swarms.
import * as THREE from "three";

export const INK = {
  paper: 0xf4ecd9,
  black: 0x1c1a1f,
  board: 0xd9b988,
  boardDark: 0xc09c67,
  hull: 0x2b49d6,
  hullDark: 0x1d3196,
  steel: 0x8e97a6,
  steelDark: 0x565d6b,
  lush: 0x2f8f55,
  lushDark: 0x1f5f4a,
  danger: 0xe5352b,
  carton: 0xb8854f,
};

export const uniforms = {
  dot: { value: 5 },
  time: { value: 0 },
};

const HALFTONE = `
  float lit = dot( reflectedLight.directDiffuse, vec3( 1.0 ) ) / max( dot( diffuseColor.rgb, vec3( 1.0 ) ), 0.001 );
  float shade = 1.0 - smoothstep( 0.1, 0.62, lit );
  vec2 grid = mat2( 0.7071, -0.7071, 0.7071, 0.7071 ) * gl_FragCoord.xy / uDot;
  float spot = length( fract( grid ) - 0.5 );
  float reach = shade * 0.6;
  float ink = shade < 0.04 ? 0.0 : 1.0 - smoothstep( reach - 0.09, reach + 0.09, spot );
  vec3 outgoingLight = mix( diffuseColor.rgb, diffuseColor.rgb * vec3( 0.36, 0.34, 0.46 ), ink );
  #include <opaque_fragment>
`;

// `accent` marks the parts of a shape that change colour with each copy.
export function inkMaterial({ sway = false, screen = 0, extraVertex = "", extraFragment = "", extraUniforms = {}, instanced = true } = {}) {
  const material = new THREE.MeshLambertMaterial({ vertexColors: true });
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { uDot: uniforms.dot, uTime: uniforms.time }, extraUniforms);
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", `#include <common>\nuniform float uTime;\n${instanced ? "attribute float accent;\nattribute vec3 iAccent;\nattribute vec4 iTint;" : ""}\n${extraVertex}`)
      .replace("#include <color_vertex>", `#include <color_vertex>\n${instanced ? "vColor.rgb = mix( vColor.rgb, iAccent, accent );\nvColor.rgb = mix( vColor.rgb, iTint.rgb, iTint.a );" : ""}`)
      .replace("#include <begin_vertex>", `#include <begin_vertex>\n${sway ? "transformed.xz += vec2( 0.16, 0.09 ) * transformed.y * sin( uTime * 1.7 + instanceMatrix[3].x * 0.5 + instanceMatrix[3].z * 0.8 );" : ""}`);
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", `#include <common>\nuniform float uDot;\nuniform float uTime;\n${extraFragment.split("//MAIN")[0]}`)
      .replace("#include <color_fragment>", `#include <color_fragment>\n${extraFragment.split("//MAIN")[1] || ""}`)
      .replace("vec3 outgoingLight = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse + totalEmissiveRadiance;", screen ? `vec2 hole = fract( mat2( 0.7071, -0.7071, 0.7071, 0.7071 ) * gl_FragCoord.xy / ( uDot * 1.5 ) ) - 0.5;\nif ( length( hole ) > ${screen.toFixed(2)} ) discard;` : "")
      .replace("#include <opaque_fragment>", HALFTONE);
  };
  material.customProgramCacheKey = () => `ink${sway}${screen}${instanced}${extraFragment.length}`;
  return material;
}

const outlineMaterial = new THREE.ShaderMaterial({
  side: THREE.BackSide,
  uniforms: { width: { value: 0.0021 }, aspect: { value: 1.6 } },
  vertexShader: `
    attribute vec3 smooth3;
    uniform float width;
    uniform float aspect;
    void main() {
      vec4 at = projectionMatrix * modelViewMatrix * instanceMatrix * vec4( position, 1.0 );
      vec4 out1 = projectionMatrix * modelViewMatrix * instanceMatrix * vec4( position + smooth3 * 0.05, 1.0 );
      vec2 way = ( out1.xy / out1.w - at.xy / at.w ) * vec2( aspect, 1.0 );
      float far = length( way );
      if ( far > 0.00001 ) at.xy += way / far * vec2( 1.0 / aspect, 1.0 ) * min( width * 2.0, far * 0.8 ) * at.w; // a tiny thing gets a hairline, not a blot
      gl_Position = at;
    }`,
  fragmentShader: `void main() { gl_FragColor = vec4( 0.0116, 0.0103, 0.0137, 1.0 ); }`,
});
export const outline = outlineMaterial.uniforms;

// Shapes are lists of coloured primitives, merged into one geometry.
const colour = new THREE.Color();
export function piece(geometry, ink, { at = [0, 0, 0], turn = [0, 0, 0], size = [1, 1, 1], accent = 0 } = {}) {
  const flat = geometry.index ? geometry.toNonIndexed() : geometry.clone();
  flat.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(...at), new THREE.Quaternion().setFromEuler(new THREE.Euler(...turn)), new THREE.Vector3(...size)));
  flat.computeVertexNormals();
  return { flat, ink, accent };
}

export function shape(pieces) {
  const count = pieces.reduce((sum, { flat }) => sum + flat.attributes.position.count, 0);
  const position = new Float32Array(count * 3);
  const normal = new Float32Array(count * 3);
  const color = new Float32Array(count * 3);
  const accent = new Float32Array(count);
  const smooth = new Float32Array(count * 3);
  let at = 0;
  for (const { flat, ink, accent: mark } of pieces) {
    const size = flat.attributes.position.count;
    position.set(flat.attributes.position.array, at * 3);
    normal.set(flat.attributes.normal.array, at * 3);
    colour.setHex(ink);
    const sums = new Map();
    const p = flat.attributes.position.array;
    const n = flat.attributes.normal.array;
    const key = (i) => `${Math.round(p[i * 3] * 500)},${Math.round(p[i * 3 + 1] * 500)},${Math.round(p[i * 3 + 2] * 500)}`;
    for (let i = 0; i < size; i++) {
      color.set([colour.r, colour.g, colour.b], (at + i) * 3);
      accent[at + i] = mark;
      const sum = sums.get(key(i)) || [0, 0, 0];
      for (let k = 0; k < 3; k++) sum[k] += n[i * 3 + k];
      sums.set(key(i), sum);
    }
    for (let i = 0; i < size; i++) {
      const sum = sums.get(key(i));
      const length = Math.hypot(...sum) || 1;
      smooth.set([sum[0] / length, sum[1] / length, sum[2] / length], (at + i) * 3);
    }
    at += size;
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(position, 3));
  geometry.setAttribute("normal", new THREE.BufferAttribute(normal, 3));
  geometry.setAttribute("color", new THREE.BufferAttribute(color, 3));
  geometry.setAttribute("accent", new THREE.BufferAttribute(accent, 1));
  geometry.setAttribute("smooth3", new THREE.BufferAttribute(smooth, 3));
  return geometry;
}

export const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
export const tube = (top, bottom, h, sides = 8) => new THREE.CylinderGeometry(top, bottom, h, sides);
export const ball = (r, detail = 1) => new THREE.IcosahedronGeometry(r, detail);
export const cone = (r, h, sides = 6) => new THREE.ConeGeometry(r, h, sides);
export const disc = (r, sides = 20) => new THREE.CircleGeometry(r, sides).rotateX(-Math.PI / 2);
export const ring = (inner, outer, sides = 28) => new THREE.RingGeometry(inner, outer, sides).rotateX(-Math.PI / 2);

// A quarter turn of belt: in from the side at +z (or -z, if `side` is -1), out toward +x.
export function bend(inner, outer, h, side) {
  const outlineOf = new THREE.Shape();
  const [start, end] = side > 0 ? [Math.PI / 2, Math.PI] : [Math.PI, Math.PI * 1.5];
  outlineOf.absarc(0.5, side * -0.5, outer, start, end, false);
  outlineOf.absarc(0.5, side * -0.5, inner, end, start, true);
  return new THREE.ExtrudeGeometry(outlineOf, { depth: h, bevelEnabled: false, curveSegments: 9 }).rotateX(-Math.PI / 2);
}

const plain = inkMaterial();
const linear = new Map();
export function rgb(hex) {
  let value = linear.get(hex);
  if (!value) linear.set(hex, (value = new THREE.Color(hex).toArray()));
  return value;
}
const NONE = [0, 0, 0, 0];

// Many copies of one shape, rebuilt every frame.
export class Swarm {
  constructor(scene, geometry, most, { outlined = true, shadow = true, material = plain } = {}) {
    this.most = most;
    this.accents = new THREE.InstancedBufferAttribute(new Float32Array(most * 3), 3);
    this.tints = new THREE.InstancedBufferAttribute(new Float32Array(most * 4), 4);
    geometry.setAttribute("iAccent", this.accents);
    geometry.setAttribute("iTint", this.tints);
    this.mesh = new THREE.InstancedMesh(geometry, material, most);
    this.mesh.castShadow = shadow;
    this.mesh.receiveShadow = true;
    this.mesh.frustumCulled = false;
    scene.add(this.mesh);
    if (outlined) {
      this.outline = new THREE.InstancedMesh(geometry, outlineMaterial, most);
      this.outline.instanceMatrix = this.mesh.instanceMatrix;
      this.outline.frustumCulled = false;
      scene.add(this.outline);
    }
    this.count = 0;
    swarms.push(this);
  }

  add(matrix, accent = 0xffffff, tint = null, strength = 1) {
    if (this.count >= this.most) return;
    const i = this.count++;
    matrix.toArray(this.mesh.instanceMatrix.array, i * 16);
    this.accents.array.set(rgb(accent), i * 3);
    if (tint === null) this.tints.array.set(NONE, i * 4);
    else {
      this.tints.array.set(rgb(tint), i * 4);
      this.tints.array[i * 4 + 3] = strength;
    }
  }

  finish() {
    this.mesh.count = this.count;
    this.mesh.visible = this.count > 0;
    if (this.outline) {
      this.outline.count = this.count;
      this.outline.visible = this.count > 0;
    }
    if (this.count) {
      for (const [attribute, width] of [[this.mesh.instanceMatrix, 16], [this.accents, 3], [this.tints, 4]]) {
        attribute.clearUpdateRanges();
        attribute.addUpdateRange(0, this.count * width);
        attribute.needsUpdate = true;
      }
    }
    this.count = 0;
  }
}

const swarms = [];
export const finishSwarms = () => swarms.forEach((swarm) => swarm.finish());

// Poses. `a` is a heading as the rules use it: clockwise from the right, seen from above.
const up = new THREE.Vector3(0, 1, 0);
const spot = new THREE.Vector3();
const spin = new THREE.Quaternion();
const size = new THREE.Vector3();
export function pose(x, y, z, a = 0, sx = 1, sy = sx, sz = sx, into = new THREE.Matrix4()) {
  return into.compose(spot.set(x, y, z), spin.setFromAxisAngle(up, -a), size.set(sx, sy, sz));
}
const local = new THREE.Matrix4();
export function within(parent, x, y, z, a = 0, sx = 1, sy = sx, sz = sx, into = new THREE.Matrix4()) {
  return into.multiplyMatrices(parent, pose(x, y, z, a, sx, sy, sz, local));
}
