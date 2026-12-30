// What a student can move: the robot's signals, grouped (all of a grabber's wheels are one line), with
// what the CAD says about how far each goes. Pure, so Vitest covers it.
import { movedBy, signalRanges, type Rig, type RigComponent } from '../robot/rig';

/** 'limits': moves between its limits. 'roller': spins in place. 'turns': turns, no limits. 'slides': slides, no limits. */
export type MechanismKind = 'limits' | 'roller' | 'turns' | 'slides';

export interface Mechanism {
  readonly id: string;
  readonly label: string;
  readonly signals: readonly string[];
  readonly kind: MechanismKind;
  /** Lowest and highest signal value, for kind 'limits'. */
  readonly range: readonly [number, number] | null;
  /** How far it goes, in the CAD's units: "172° to 44°", "56 cm". Empty when nobody knows. */
  readonly travel: string;
  /** On when the robot opens. */
  readonly on: boolean;
}

const label = (signal: string): string => signal.replace(/^j_/, '').replaceAll('_', ' ').trim() || signal;

/** `isRound(i)`: turning component i about its own axis doesn't change its shape (robot/round.ts). */
export function mechanisms(rig: Rig, isRound: (component: number) => boolean): Mechanism[] {
  const ranges = signalRanges(rig);
  const out: Mechanism[] = [];
  // Rollers on the same arm that differ only by the number Onshape adds are one mechanism. One round one is
  // enough to know what they are: another may have an encoder on its axle.
  const family = (signal: string): string => `${rig.components.find((c) => c.signal === signal)?.parent ?? 'base'}/${signal.replace(/_\d+$/, '')}`;
  const spins = (signal: string): boolean => {
    const joints = rig.components.flatMap((c, i) => (c.signal === signal ? [i] : []));
    const alone = movedBy(rig, [signal]).filter(Boolean).length === joints.length;
    return joints.length > 0 && alone && !ranges.has(signal) && joints.every((i) => !rig.components[i]!.sliding);
  };
  const round = new Set(rig.signals.filter((s) => spins(s) && rig.components.every((c, i) => c.signal !== s || isRound(i))).map(family));
  const rollers = new Map<string, { at: number; signals: string[] }>();
  for (const signal of rig.signals) {
    const joints = rig.components.flatMap((c, i) => (c.signal === signal ? [i] : []));
    if (joints.length === 0) continue; // a signal that moves nothing
    const range = ranges.get(signal) ?? null;
    if (range) {
      if (range[1] - range[0] < 1e-6) continue; // locked in place by its limits
      out.push({ id: signal, label: label(signal), signals: [signal], kind: 'limits', range, travel: travel(rig, joints, range), on: true });
      continue;
    }
    if (joints.some((i) => rig.components[i]!.sliding)) {
      out.push({ id: signal, label: label(signal), signals: [signal], kind: 'slides', range: null, travel: '', on: false });
    } else if (spins(signal) && round.has(family(signal))) {
      const name = signal.replace(/_\d+$/, '');
      const key = family(signal);
      const group = rollers.get(key);
      if (group) group.signals.push(signal);
      else {
        rollers.set(key, { at: out.length, signals: [signal] });
        out.push({ id: name, label: label(name), signals: [], kind: 'roller', range: null, travel: '', on: true });
      }
    } else {
      out.push({ id: signal, label: label(signal), signals: [signal], kind: 'turns', range: null, travel: '', on: false });
    }
  }
  for (const g of rollers.values()) out[g.at] = { ...out[g.at]!, signals: g.signals };
  return out;
}

/** How far the joints go in all, in what a student would measure: degrees or centimeters. */
function travel(rig: Rig, joints: readonly number[], range: readonly [number, number]): string {
  const cs = joints.map((i) => rig.components[i]!);
  const size = (c: RigComponent): number => Math.abs(c.ratio) * (range[1] - range[0]);
  const slides = cs.filter((c) => c.sliding);
  // Two stages on one signal add up when one rides on the other.
  if (slides.length > 0) return `${Math.round(slides.reduce((n, c) => n + size(c), 0) * 1000) / 10} cm`;
  return `${Math.round((size(cs[0]!) * 180) / Math.PI)}°`;
}
