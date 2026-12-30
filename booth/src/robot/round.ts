// Is this part a roller? A joint with no limits may be a wheel, which can spin, or an arm whose limits
// nobody set, which can't go all the way around. The shape tells: turning a wheel about its axle leaves
// it looking the same.
import type { Matrix4, Vector3 } from 'three';

const SLICES = 8;

/**
 * True when the points reach about as far from the axis on every side. `toJoint` takes the points to the
 * joint's own frame, where the axis goes through the origin.
 */
export function isRound(points: ReadonlyArray<ArrayLike<number>>, toJoint: Matrix4, axis: Vector3): boolean {
  const reach = new Array<number>(SLICES).fill(0);
  // Two directions across the axis.
  const [ax, ay, az] = [axis.x, axis.y, axis.z];
  const flat = Math.abs(ax) < 0.9;
  let u = flat ? [0, az, -ay] : [-az, 0, ax];
  const n = Math.hypot(...u) || 1;
  u = u.map((x) => x / n);
  const [ux, uy, uz] = u as [number, number, number];
  const [vx, vy, vz] = [ay * uz - az * uy, az * ux - ax * uz, ax * uy - ay * ux];
  const e = toJoint.elements;
  for (const p of points) {
    for (let i = 0; i + 2 < p.length; i += 3) {
      const [x, y, z] = [p[i]!, p[i + 1]!, p[i + 2]!];
      const jx = e[0]! * x + e[4]! * y + e[8]! * z + e[12]!;
      const jy = e[1]! * x + e[5]! * y + e[9]! * z + e[13]!;
      const jz = e[2]! * x + e[6]! * y + e[10]! * z + e[14]!;
      const a = jx * ux + jy * uy + jz * uz;
      const b = jx * vx + jy * vy + jz * vz;
      const slice = Math.floor(((Math.atan2(b, a) / (2 * Math.PI) + 1) % 1) * SLICES) % SLICES;
      reach[slice] = Math.max(reach[slice]!, Math.hypot(a, b));
    }
  }
  const most = Math.max(...reach);
  return most > 0 && Math.min(...reach) > 0.85 * most;
}
