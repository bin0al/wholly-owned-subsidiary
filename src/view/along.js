import { opposite } from "../sim/factory.js";

const QUARTER = Math.PI / 2;

// How far along its way through a cell something is, from side `from` (t = 0) to side `to` (t = 1).
export function along(from, to, t) {
  const [fx, fz] = [Math.cos(from * QUARTER) / 2, Math.sin(from * QUARTER) / 2];
  const [tx, tz] = [Math.cos(to * QUARTER) / 2, Math.sin(to * QUARTER) / 2];
  if (from === opposite(to)) return { x: tx * (2 * t - 1), z: tz * (2 * t - 1), a: to * QUARTER };
  // Round the corner the two sides share.
  const cos = Math.cos(t * QUARTER);
  const sin = Math.sin(t * QUARTER);
  return { x: fx + tx - tx * cos - fx * sin, z: fz + tz - tz * cos - fz * sin, a: Math.atan2(tz * sin - fz * cos, tx * sin - fx * cos) };
}
