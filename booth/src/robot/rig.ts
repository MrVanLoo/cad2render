// How a cad2ascope robot moves: the same math as cad2ascope's render.component_poses, signal_ranges and
// sweep (BSD-3-Clause; public/licenses/cad2ascope-BSD-3-Clause.txt). src/robot/vectors/poses.json holds a made-up robot's
// poses from cad2ascope itself, and rig.test.ts checks this file against them.
//
// Everything here is in the robot's own frame: meters, X forward, Y left, Z up.
import { Matrix4, Vector3 } from 'three';

export interface RigComponent {
  readonly file: string;
  readonly signal: string;
  readonly sliding: boolean;
  /** Where the joint sits at the export pose. */
  readonly t0: Matrix4;
  readonly axis: Vector3;
  readonly ratio: number;
  readonly direction: number;
  readonly zeroOffset: number;
  readonly limits: readonly [number, number] | null;
  /** Index of the component this one rides on, or null for the drivetrain. */
  readonly parent: number | null;
  /** The component file's own placement, from config.json. */
  readonly zeroed: Matrix4;
}

export interface Rig {
  readonly name: string;
  readonly signals: readonly string[];
  readonly components: readonly RigComponent[];
  /** The drivetrain file's placement, from config.json. */
  readonly base: Matrix4;
}

interface Step {
  readonly axis: string;
  readonly degrees: number;
}

const obj = (v: unknown): Record<string, unknown> => (typeof v === 'object' && v !== null ? (v as Record<string, unknown>) : {});
const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);

function num(v: unknown, what: string): number {
  if (typeof v !== 'number' || !Number.isFinite(v)) throw new Error(`${what} is missing or isn't a number`);
  return v;
}

function nums(v: unknown, n: number, what: string): number[] {
  const a = list(v);
  if (a.length !== n) throw new Error(`${what} should have ${n} numbers`);
  return a.map((x) => num(x, what));
}

/** AdvantageScope's placement: rotations about the fixed axes in list order, then the position. */
export function fromConfig(rotations: readonly Step[], position: readonly number[]): Matrix4 {
  const m = new Matrix4();
  const step = new Matrix4();
  for (const r of rotations) {
    const a = (r.degrees * Math.PI) / 180;
    if (r.axis === 'x') step.makeRotationX(a);
    else if (r.axis === 'y') step.makeRotationY(a);
    else if (r.axis === 'z') step.makeRotationZ(a);
    else throw new Error(`"${r.axis}" isn't an axis`);
    m.premultiply(step);
  }
  return m.setPosition(position[0] ?? 0, position[1] ?? 0, position[2] ?? 0);
}

function placement(rotations: unknown, position: unknown, what: string): Matrix4 {
  const steps = list(rotations).map((r) => ({ axis: String(obj(r).axis), degrees: num(obj(r).degrees, what) }));
  return fromConfig(steps, nums(position, 3, what));
}

/** Reads manifest.json and config.json. Throws with a plain message when something is missing. */
export function parseRig(manifest: unknown, config: unknown): Rig {
  const m = obj(manifest);
  const c = obj(config);
  const placed = list(c.components);
  const comps = list(m.components);
  if (!Array.isArray(m.components) || placed.length !== comps.length) throw new Error("manifest.json and config.json don't describe the same robot");
  return {
    name: typeof c.name === 'string' && c.name !== '' ? c.name : 'Robot',
    signals: list(m.signals).map(String),
    base: placement(c.rotations ?? [], c.position ?? [0, 0, 0], 'config.json'),
    components: comps.map((raw, i): RigComponent => {
      const k = obj(raw);
      const what = `${String(k.joint ?? `component ${i}`)} in manifest.json`;
      const rows = list(k.T0).flatMap((row) => nums(row, 4, what));
      if (rows.length !== 16) throw new Error(`${what} has no position`);
      const parent = k.parent_component === null || k.parent_component === undefined ? null : num(k.parent_component, what);
      if (parent !== null && !(Number.isInteger(parent) && parent >= 0 && parent < i)) throw new Error(`${what} rides on a part that comes after it`);
      const lim = list(k.limits);
      const z = obj(placed[i]);
      return {
        file: String(k.file),
        signal: String(k.signal),
        sliding: k.type === 'prismatic',
        t0: new Matrix4().fromArray(rows).transpose(),
        axis: new Vector3(...(nums(k.axis, 3, what) as [number, number, number])).normalize(),
        ratio: num(k.ratio, what),
        direction: num(k.direction, what),
        zeroOffset: typeof k.zero_offset === 'number' ? k.zero_offset : 0,
        limits: lim.length === 2 && lim.every((x) => typeof x === 'number') ? (lim as [number, number]) : null,
        parent,
        zeroed: placement(z.zeroedRotations, z.zeroedPosition, `${what} (config.json)`),
      };
    }),
  };
}

/** Where every component is when the signals have these values (rig.signals order). */
export function componentPoses(rig: Rig, values: readonly number[]): Matrix4[] {
  const poses: Matrix4[] = [];
  for (const c of rig.components) {
    const i = rig.signals.indexOf(c.signal);
    const q = c.direction * c.ratio * ((i < 0 ? 0 : (values[i] ?? 0)) - c.zeroOffset);
    const motion = c.sliding ? new Matrix4().makeTranslation(c.axis.clone().multiplyScalar(q)) : new Matrix4().makeRotationAxis(c.axis, q);
    const origin = c.parent === null ? c.t0.clone() : rig.components[c.parent]!.t0.clone().invert().multiply(c.t0);
    if (c.parent !== null) origin.premultiply(poses[c.parent]!);
    poses.push(origin.multiply(motion));
  }
  return poses;
}

/** Each signal's lowest and highest value, where every joint it drives allows it. No entry: no limits. */
export function signalRanges(rig: Rig): Map<string, readonly [number, number]> {
  const out = new Map<string, readonly [number, number]>();
  for (const name of rig.signals) {
    let lo = -Infinity;
    let hi = Infinity;
    for (const c of rig.components) {
      const scale = c.direction * c.ratio;
      if (c.signal !== name || !c.limits || scale === 0) continue;
      const a = c.limits[0] / scale + c.zeroOffset;
      const b = c.limits[1] / scale + c.zeroOffset;
      lo = Math.max(lo, Math.min(a, b));
      hi = Math.min(hi, Math.max(a, b));
    }
    if (Number.isFinite(lo) && Number.isFinite(hi) && lo <= hi) out.set(name, [lo, hi]);
  }
  return out;
}

/** The signal values that put the robot the way Onshape exported it. */
export function exportValues(rig: Rig): number[] {
  return rig.signals.map((s) => rig.components.find((c) => c.signal === s)?.zeroOffset ?? 0);
}

/** Which components move when any of these signals does: their own, and everything that rides on them. */
export function movedBy(rig: Rig, signals: readonly string[]): boolean[] {
  const moved: boolean[] = [];
  for (const c of rig.components) moved.push(signals.includes(c.signal) || (c.parent !== null && moved[c.parent] === true));
  return moved;
}

const ease = (u: number): number => (1 - Math.cos(Math.PI * u)) / 2;

/** cad2ascope's sweep of one mechanism, u from 0 to 1: the export pose, lowest, highest, and back. */
export function sweepValue(start: number, [lo, hi]: readonly [number, number], u: number): number {
  if (u < 0.25) return start + (lo - start) * ease(u / 0.25);
  if (u < 0.75) return lo + (hi - lo) * ease((u - 0.25) / 0.5);
  return hi + (start - hi) * ease((u - 0.75) / 0.25);
}

/** `turns` full turns of the joint, eased at both ends, for a mechanism with no limits. */
export function spinValue(start: number, ratio: number, turns: number, u: number): number {
  return start + ((2 * Math.PI) / Math.abs(ratio || 1)) * turns * ease(u);
}
