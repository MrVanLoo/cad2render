// Camera distance for Motion: close enough to fill the frame, far enough that nothing leaves it while
// the camera circles and the mechanisms move. Presets frame (Z up), like framing/framing.ts.
import { cameraDirection, cameraUp, fieldOfView, type Vec3 } from '../framing/framing';

export interface FitView {
  readonly elevationDeg: number;
  readonly focalLengthMm: number;
  readonly width: number;
  readonly height: number;
  /** Part of the frame's height kept clear at the bottom, for the timeline. */
  readonly bottom: number;
}

/** Empty edge on every side, as a part of half the frame. */
const EDGE = 0.07;

const dot = (a: Vec3, b: Vec3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

export interface Fit {
  readonly target: Vec3;
  readonly distance: number;
  /** Radius around the target that holds every point. */
  readonly radius: number;
}

/** Where the camera looks from at one moment, and the points it has to show then. */
export interface FitMoment {
  readonly azimuthDeg: number;
  readonly points: readonly Vec3[];
}

/** `axis`: the x and y the camera circles, or null for the middle of the points. */
export function fitCamera(moments: readonly FitMoment[], view: FitView, axis: readonly [number, number] | null = null): Fit {
  const lo: [number, number, number] = [Infinity, Infinity, Infinity];
  const hi: [number, number, number] = [-Infinity, -Infinity, -Infinity];
  for (const { points } of moments) for (const p of points) for (const i of [0, 1, 2] as const) {
    lo[i] = Math.min(lo[i], p[i]);
    hi[i] = Math.max(hi[i], p[i]);
  }
  if (lo[0] === Infinity) return { target: [0, 0, 0], distance: 1, radius: 0.1 };
  const target: Vec3 = [axis?.[0] ?? (lo[0] + hi[0]) / 2, axis?.[1] ?? (lo[1] + hi[1]) / 2, (lo[2] + hi[2]) / 2];
  const fov = fieldOfView(view.focalLengthMm, view.width, view.height);
  const ty = Math.tan(fov.fovVerticalRad / 2);
  const tx = (ty * view.width) / view.height;
  // The middle of the clear part sits `bottom` above the middle of the frame (motion/stage.ts shifts it).
  const roomX = tx * (1 - EDGE);
  const roomY = ty * (1 - EDGE - view.bottom);
  let distance = 0;
  let radius = 1e-3;
  for (const { azimuthDeg, points } of moments) {
    const toCamera = cameraDirection(azimuthDeg, view.elevationDeg);
    const right = normalize(cross(cameraUp(azimuthDeg, view.elevationDeg), toCamera));
    const up = cross(toCamera, right);
    for (const p of points) {
      const d: Vec3 = [p[0] - target[0], p[1] - target[1], p[2] - target[2]];
      radius = Math.max(radius, Math.hypot(...d));
      distance = Math.max(distance, dot(d, toCamera) + Math.max(Math.abs(dot(d, right)) / roomX, Math.abs(dot(d, up)) / roomY));
    }
  }
  return { target, distance: Math.max(distance, radius * 0.2), radius };
}

function normalize(v: Vec3): Vec3 {
  const n = Math.hypot(...v) || 1;
  return [v[0] / n, v[1] / n, v[2] / n];
}
