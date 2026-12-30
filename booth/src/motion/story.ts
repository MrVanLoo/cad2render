// What happens when in a Motion video: which mechanism moves in which frames, and where the camera is.
// Mechanisms move one at a time, because a pose with several at their limits may be one the real robot
// can't reach (cad2ascope's DECISIONS 23). Pure, so Vitest covers it.
import { exportValues, spinValue, sweepValue, type Rig } from '../robot/rig';
import type { Mechanism } from './mechanisms';

export const FPS = 30;
export const SECONDS = { min: 4, max: 40 } as const;
/** Below this much time each, moves are hard to follow. */
export const SHORT_MOVE_S = 1.5;

export interface Shot {
  readonly mechanism: Mechanism;
  readonly start: number;
  readonly end: number;
}

export interface Story {
  readonly seconds: number;
  readonly frames: number;
  readonly shots: readonly Shot[];
}

/** A roller only has to be seen spinning, so it gets less time than something that goes there and back. */
const weight = (m: Mechanism): number => (m.kind === 'roller' ? 0.6 : 1);

/** A length that gives each mechanism about 3 seconds. */
export function defaultSeconds(picked: readonly Mechanism[]): number {
  if (picked.length === 0) return 8;
  const s = Math.round(picked.reduce((n, m) => n + 3.4 * weight(m), 0) + 1);
  return Math.min(SECONDS.max, Math.max(6, s));
}

/** With no mechanisms it is a turntable: only the camera moves. */
export function makeStory(picked: readonly Mechanism[], seconds: number): Story {
  const frames = Math.round(seconds * FPS);
  const movable = picked.filter((m) => m.kind !== 'slides');
  const edge = Math.min(0.5, seconds * 0.05);
  const gap = Math.min(0.35, seconds * 0.03);
  const room = seconds - 2 * edge - gap * Math.max(0, movable.length - 1);
  const total = movable.reduce((n, m) => n + weight(m), 0);
  let t = edge;
  const shots = movable.map((mechanism) => {
    const start = t;
    const end = start + (room * weight(mechanism)) / total;
    t = end + gap;
    return { mechanism, start, end };
  });
  return { seconds, frames, shots };
}

export const shortestMove = (s: Story): number => Math.min(Infinity, ...s.shots.map((x) => x.end - x.start));

/** The robot's signal values `t` seconds in. */
export function valuesAt(rig: Rig, story: Story, t: number): number[] {
  const values = exportValues(rig);
  for (const shot of story.shots) {
    const u = (t - shot.start) / (shot.end - shot.start);
    if (u <= 0 || u >= 1) continue;
    for (const signal of shot.mechanism.signals) {
      const i = rig.signals.indexOf(signal);
      const from = values[i] ?? 0;
      if (shot.mechanism.range) values[i] = sweepValue(from, shot.mechanism.range, u);
      else {
        const ratio = rig.components.find((c) => c.signal === signal)?.ratio ?? 1;
        // Rollers turn about once a second, a whole number of times, so they end where they began.
        const turns = shot.mechanism.kind === 'roller' ? Math.max(1, Math.round((shot.end - shot.start) * 0.8)) : 1;
        values[i] = spinValue(from, ratio, turns, u);
      }
    }
  }
  return values;
}

/** The camera circles once, at an even speed, so the video loops without a jump. */
export const azimuthAt = (startDeg: number, story: Story, t: number): number => startDeg - 360 * (t / story.seconds);

/** Values to draw for the range picture: evenly spread, without any that sit on the solid one. */
export function ghostValues(start: number, [lo, hi]: readonly [number, number], positions: number): number[] {
  const step = (hi - lo) / Math.max(1, positions - 1);
  const all = Array.from({ length: positions }, (_, i) => lo + i * step);
  return all.filter((v) => Math.abs(v - start) > step * 0.2);
}
