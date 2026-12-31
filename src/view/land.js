// The land: a printed sheet glued to cardboard. Harvesting tears the print off.
import * as THREE from "three";
import { INK, Swarm, inkMaterial, pose, rgb } from "./ink.js";
import { flora } from "./models.js";
import { BUSH, FENCE, FLOWER, GRASS, ROOT, hash } from "../sim/ground.js";

const GREENS = { 1: [0x2f8f55, 0x277a49, 0x38a05f], 2: [0x4b9a52, 0x2f8f55, 0x7aa84a], 3: [0x5fa256, 0x2f8f55, 0x93b45c] };
const SMALL = { 1: 1, 2: 0.72, 3: 0.5 }; // how big a tuft of grass looks from up here
const NEXT = [[1, 0], [0, 1], [1, 1], [-1, 1]];

// Roots lie on the cardboard; everything else is part of the print.
const printed = (type) => (type && type !== ROOT ? 255 : 0);

// Where a root crosses its cell. Never the middle, or the tangle would show the grid.
const knot = (x, y) => [x + 0.15 + hash(x, y, 5) * 0.7, y + 0.15 + hash(x, y, 9) * 0.7];

export class Land {
  constructor(scene) {
    this.scene = scene;
    this.uniforms = { uLand: { value: null }, uSize: { value: 1 }, uGreenA: { value: new THREE.Color() }, uGreenB: { value: new THREE.Color() }, uGreenC: { value: new THREE.Color() }, uMap: { value: 0 } };
    const material = inkMaterial({
      instanced: false,
      extraUniforms: this.uniforms,
      extraVertex: "varying vec2 vLand;",
      extraFragment: `
        varying vec2 vLand;
        uniform sampler2D uLand;
        uniform float uSize;
        uniform float uMap;
        uniform vec3 uGreenA, uGreenB, uGreenC;
        float h( vec2 p ) { return fract( sin( dot( p, vec2( 127.1, 311.7 ) ) ) * 43758.5453 ); }
        float n( vec2 p ) { vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f ); return mix( mix( h( i ), h( i + vec2( 1, 0 ) ), f.x ), mix( h( i + vec2( 0, 1 ) ), h( i + vec2( 1, 1 ) ), f.x ), f.y ); }
        //MAIN
        float torn = ( n( vLand * 2.3 ) - 0.5 ) * 0.42 + ( n( vLand * 7.0 ) - 0.5 ) * 0.2;
        float print = texture2D( uLand, vLand / uSize ).r + torn * 0.55;
        float field = n( vLand * 0.16 );
        vec3 green = field < 0.42 ? uGreenA : field < 0.6 ? uGreenB : uGreenC;
        // Big enough to need a map: height lines, every fifth one heavier.
        if ( uMap > 0.5 ) {
          float height = ( n( vLand * 0.055 ) + n( vLand * 0.13 ) * 0.35 ) * 13.0;
          float line = abs( fract( height ) - 0.5 ) / max( fwidth( height ), 0.0001 );
          float heavy = mod( floor( height ), 5.0 ) < 0.5 ? 1.6 : 0.8;
          if ( line < heavy ) green *= 0.74;
        }
        float flute = abs( fract( vLand.y * 1.5 + 0.02 * sin( vLand.x ) ) - 0.5 );
        vec3 board = mix( vec3( ${rgb(INK.board).join()} ), vec3( ${rgb(INK.boardDark).join()} ), smoothstep( 0.36, 0.5, flute ) * 0.55 + n( vLand * 0.5 ) * 0.16 );
        vec3 land = print > 0.56 ? green : print > 0.43 ? vec3( ${rgb(INK.paper).join()} ) : board;
        diffuseColor.rgb = land;
      `,
    });
    const compile = material.onBeforeCompile;
    material.onBeforeCompile = (shader) => {
      compile(shader);
      shader.vertexShader = shader.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\nvLand = position.xz;");
    };
    const plane = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2).translate(0.5, 0, 0.5);
    plane.setAttribute("color", new THREE.BufferAttribute(new Float32Array(12).fill(1), 3));
    this.plane = plane;
    this.mesh = new THREE.Mesh(plane, material);
    this.mesh.receiveShadow = true;
    this.mesh.frustumCulled = false;
    scene.add(this.mesh);

    const swaying = inkMaterial({ sway: true });
    this.tufts = new Swarm(scene, flora.tuft(), 2600, { material: swaying, outlined: false, shadow: false });
    this.flowers = new Swarm(scene, flora.flower(), 3000, { material: swaying, outlined: false });
    this.bushes = new Swarm(scene, flora.bush(), 3000, { outlined: true });
    this.trees = new Swarm(scene, flora.tree(), 900, { outlined: true });
    this.fences = new Swarm(scene, flora.fence(), 500, { outlined: false });
    this.forests = new Swarm(scene, flora.forest(), 900, { outlined: true });
    this.roots = new Swarm(scene, flora.root(), 1400, { outlined: true });
  }

  use(ground) {
    this.ground = ground;
    this.flat = new Map(); // shrubs under the wheels, and how squashed each one is
    const n = ground.size;
    this.pixels = new Uint8Array(n * n);
    for (let i = 0; i < n * n; i++) this.pixels[i] = printed(ground.cells[i]);
    this.texture?.dispose();
    this.texture = new THREE.DataTexture(this.pixels, n, n, THREE.RedFormat);
    this.texture.magFilter = this.texture.minFilter = THREE.LinearFilter;
    this.texture.unpackAlignment = 1;
    this.texture.needsUpdate = true;
    this.uniforms.uLand.value = this.texture;
    this.uniforms.uSize.value = n;
    GREENS[ground.tier].forEach((hex, i) => this.uniforms[`uGreen${"ABC"[i]}`].value.setHex(hex));
    this.uniforms.uMap.value = ground.tier > 2 ? 1 : 0;
    // Real positions in the plane, so the shader needn't undo a scale.
    const position = this.plane.attributes.position;
    for (let i = 0; i < 4; i++) position.setXYZ(i, position.getX(i) > 0 ? n : 0, 0, position.getZ(i) > 0 ? n : 0);
    position.needsUpdate = true;
    ground.dirty.length = 0;
  }

  // Too tough to cut means driven over: flat under the hull, and up again behind it.
  squash(index, x, y, { player, half }) {
    const ahead = (x - player.x) * Math.cos(player.a) + (y - player.y) * Math.sin(player.a);
    const side = (y - player.y) * Math.cos(player.a) - (x - player.x) * Math.sin(player.a);
    const was = this.flat.get(index) || 0;
    const now = ahead > -half - 0.3 && ahead < half * 1.75 && Math.abs(side) < half * 1.35 ? Math.min(1, was + 0.34) : was * 0.86;
    if (now > 0.02) this.flat.set(index, now);
    else if (was) this.flat.delete(index);
    return now > 0.02 ? now : 0;
  }

  draw(cx, cy, reachX, reachY, game) {
    const { ground } = this;
    if (ground.dirty.length) {
      for (const index of ground.dirty) this.pixels[index] = printed(ground.cells[index]);
      ground.dirty.length = 0;
      this.texture.needsUpdate = true;
    }
    const n = ground.size;
    const [leafA, leafB, leafC] = GREENS[ground.tier];
    // From high enough up, a blade of grass is less than a dot.
    const small = SMALL[ground.tier] * Math.max(0, Math.min(1, (56 - reachY) / 22));
    for (let y = Math.max(0, Math.floor(cy - reachY)); y <= Math.min(n - 1, cy + reachY * 0.8); y++) {
      for (let x = Math.max(0, Math.floor(cx - reachX)); x <= Math.min(n - 1, cx + reachX); x++) {
        const type = ground.cells[y * n + x];
        if (!type) continue;
        const roll = (Math.imul(x * 73856093, 1) ^ Math.imul(y * 19349663, 1)) >>> 0;
        const u = (roll % 997) / 997;
        const v = (roll % 613) / 613;
        const px = x + 0.2 + u * 0.6;
        const py = y + 0.2 + v * 0.6;
        const size = 0.8 + ((roll % 211) / 211) * 0.5;
        if (type === GRASS) {
          if (u < 0.42 && small) this.tufts.add(pose(px, 0, py, u * 40, size * 1.15 * small), v < 0.5 ? leafB : leafC);
        } else if (type === FLOWER) {
          this.flowers.add(pose(px, 0, py, u * 6, size * 1.25 * Math.max(small, SMALL[ground.tier] * 0.6)));
          if (v < 0.4 && small) this.tufts.add(pose(x + v, 0, y + u, v * 40, size * small), leafC);
        } else if (type === BUSH) {
          const flat = this.squash(y * n + x, px, py, game);
          const wide = size * (1 + flat * 0.3);
          const tall = size * (1 - flat * 0.9);
          if (ground.tier === 1) this.bushes.add(pose(px, 0, py, u * 6, wide * 1.05, tall * 1.05, wide * 1.05), v < 0.5 ? INK.lushDark : leafA);
          else if (ground.tier > 2) this.forests.add(pose(px, 0, py, u * 6, wide * 1.15, tall * 1.15, wide * 1.15), v < 0.5 ? INK.lushDark : 0x2c7a52);
          else this.trees.add(pose(px, 0, py, u * 6, wide, tall, wide), v < 0.5 ? INK.lushDark : 0x2c7a52);
        } else if (type === ROOT) {
          // Arms to whichever neighbours are roots too, so a patch reads as one tangle.
          const arms = NEXT.filter(([dx, dy]) => ground.get(x + dx, y + dy) === ROOT && (!dx || !dy || (ground.get(x + dx, y) !== ROOT && ground.get(x, y + dy) !== ROOT)));
          // All of them would make a ladder. One each, and now and then a second, makes a root.
          const kept = arms.length > 1 && v < 0.75 ? [arms[roll % arms.length]] : arms.slice(0, 2);
          const [ax, ay] = knot(x, y);
          for (const [dx, dy] of kept.length ? kept : [[0.5, u - 0.5]]) {
            const [bx, by] = kept.length ? knot(x + dx, y + dy) : [ax + dx, ay + dy];
            this.roots.add(pose(ax, 0, ay, Math.atan2(by - ay, bx - ax), Math.hypot(bx - ax, by - ay), 0.8 + v * 0.5, 0.9 + u * 0.4));
          }
        } else if (type === FENCE) {
          const along = ground.get(x - 1, y) === FENCE || ground.get(x + 1, y) === FENCE;
          this.fences.add(pose(x + 0.5, 0, y + 0.5, along ? 0 : Math.PI / 2, 1, [1, 0.35, 0.14][ground.tier - 1], 1));
        }
      }
    }
  }
}
