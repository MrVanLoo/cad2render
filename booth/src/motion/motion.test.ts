import { BoxGeometry, CylinderGeometry, Matrix4, Mesh, Object3D, ShaderChunk, ShaderLib, Vector3, type BufferGeometry } from 'three';
import { describe, expect, it } from 'vitest';
import type { Vec3 } from '../framing/framing';
import { exportValues, parseRig } from '../robot/rig';
import { isRound } from '../robot/round';
import vectors from '../robot/vectors/poses.json';
import { fitCamera } from './fit';
import { mechanisms } from './mechanisms';
import { packMp4 } from './mp4';
import { LostShapes, displayed, halton, mergeGeometry, withMovingShadows } from './stage';
import { FPS, SECONDS, azimuthAt, defaultSeconds, ghostValues, makeStory, valuesAt } from './story';
import { timelineSpots } from './timeline';

const rig = parseRig(vectors.manifest, vectors.config);
const all = mechanisms(rig, (i) => rig.components[i]!.signal === 'wheel');
const on = all.filter((m) => m.on);

describe('what a student can move', () => {
  it('says how far each mechanism goes, and leaves out the ones with no limits', () => {
    expect(all.map((m) => [m.label, m.kind, m.travel, m.on])).toEqual([
      ['turret', 'limits', '344°', true],
      ['hood', 'limits', '46°', true],
      ['lift', 'limits', '100 cm', true], // two stages, 50 cm each
      ['wrist', 'limits', '172°', true],
      ['wheel', 'roller', '', true],
      ['slide', 'slides', '', false], // only one of its two limits is set
    ]);
    expect(mechanisms(rig, () => false).find((m) => m.id === 'wheel')).toMatchObject({ kind: 'turns', on: false });
  });

  it('puts rollers on the same arm on one line, even one with an encoder on it', () => {
    const wheel = vectors.manifest.components[5]!;
    const more = (signal: string) => ({ ...wheel, signal, joint: `j_${signal}` });
    const manifest = { signals: [...vectors.manifest.signals, 'wheel_1', 'wheel_2'], components: [...vectors.manifest.components, more('wheel_1'), more('wheel_2')] };
    const config = { ...vectors.config, components: [...vectors.config.components, vectors.config.components[5]!, vectors.config.components[5]!] };
    const got = mechanisms(parseRig(manifest, config), (i) => i === 5 || i === 7);
    expect(got.filter((m) => m.kind === 'roller')).toEqual([expect.objectContaining({ label: 'wheel', signals: ['wheel', 'wheel_1', 'wheel_2'] })]);
  });
});

describe('isRound', () => {
  const points = (g: BufferGeometry): ArrayLike<number>[] => [g.getAttribute('position').array];
  const y = new Vector3(0, 1, 0);
  it('tells a wheel from an arm, a plate and a wheel off its axle', () => {
    expect(isRound(points(new CylinderGeometry(0.05, 0.05, 0.02, 24)), new Matrix4(), y)).toBe(true);
    expect(isRound(points(new BoxGeometry(0.4, 0.02, 0.05)), new Matrix4(), y)).toBe(false);
    expect(isRound(points(new CylinderGeometry(0.05, 0.05, 0.02, 24)), new Matrix4().makeTranslation(0.03, 0, 0), y)).toBe(false);
    expect(isRound([], new Matrix4(), y)).toBe(false);
  });
});

describe('the story', () => {
  const story = makeStory(on, 14);
  it('moves one mechanism at a time, and starts and ends at the export pose', () => {
    const start = exportValues(rig);
    for (let k = 0; k <= story.frames; k++) {
      const moved = valuesAt(rig, story, k / FPS).filter((v, i) => Math.abs(v - start[i]!) > 1e-9);
      expect(moved.length).toBeLessThanOrEqual(1);
    }
    expect(valuesAt(rig, story, 0)).toEqual(start);
    expect(valuesAt(rig, story, 14)).toEqual(start);
    expect(story.shots.at(-1)!.end).toBeLessThan(14);
  });
  it('takes each mechanism all the way to both limits, and never past them', () => {
    for (const { mechanism: m, start, end } of story.shots) {
      if (!m.range) continue;
      const i = rig.signals.indexOf(m.id);
      const seen = Array.from({ length: 401 }, (_, k) => valuesAt(rig, story, start + ((end - start) * k) / 400)[i]!);
      expect(Math.min(...seen)).toBeCloseTo(m.range[0], 6);
      expect(Math.max(...seen)).toBeCloseTo(m.range[1], 6);
    }
  });
  it('circles once, so it loops', () => {
    expect(azimuthAt(35, story, 0)).toBe(35);
    expect(azimuthAt(35, story, 14)).toBe(35 - 360);
  });
  it('picks a length that gives every mechanism time, inside the slider', () => {
    expect(defaultSeconds([])).toBe(8);
    expect(defaultSeconds(on)).toBeGreaterThan(on.length * 2.5);
    expect(defaultSeconds([...on, ...on, ...on, ...on, ...on])).toBe(SECONDS.max);
  });
  it('spreads the range picture’s positions between the limits, without one on the solid robot', () => {
    expect(ghostValues(0, [-1, 1], 5)).toEqual([-1, -0.5, 0.5, 1]);
    expect(ghostValues(0.3, [0, 1], 2)).toEqual([0, 1]);
  });
});

describe('fitCamera', () => {
  const view = { elevationDeg: 20, focalLengthMm: 50, width: 1280, height: 720, bottom: 0.1 };
  const cube: Vec3[] = [-1, 1].flatMap((x) => [-1, 1].flatMap((y) => [0, 2].map((z): Vec3 => [x, y, z])));
  const at = (points: Vec3[]) => fitCamera(Array.from({ length: 36 }, (_, i) => ({ azimuthDeg: i * 10, points })), view);
  it('grows with the model, and leaves more room for something that reaches out', () => {
    const one = at(cube);
    expect(at(cube.map(([x, y, z]): Vec3 => [x * 2, y * 2, z * 2])).distance).toBeCloseTo(one.distance * 2, 9);
    expect(at([...cube, [4, 0, 1]]).distance).toBeGreaterThan(one.distance);
    expect(one.radius).toBeCloseTo(Math.sqrt(3), 9);
  });
  it('survives a model with no size', () => {
    expect(at([]).distance).toBeGreaterThan(0);
    expect(at([[0, 0, 0]]).distance).toBeGreaterThan(0);
  });
});

describe('timelineSpots', () => {
  const story = makeStory(on, 14);
  const total = (t: number, wide: number) => timelineSpots(story, t, 50, 1000, (s) => s.length * wide);
  it('fills the bars in turn and marks one as now', () => {
    expect(total(0, 8).map((s) => s.done)).toEqual([0, 0, 0, 0, 0]);
    expect(total(14, 8).map((s) => s.done)).toEqual([1, 1, 1, 1, 1]);
    const mid = total((story.shots[1]!.start + story.shots[1]!.end) / 2, 8);
    expect(mid.map((s) => s.now)).toEqual([false, true, false, false, false]);
    expect(mid[1]!.done).toBeCloseTo(0.5, 6);
    expect(mid.every((s) => s.named)).toBe(true);
  });
  it('shows only the moving one’s name when they would run together', () => {
    expect(total(story.shots[2]!.start, 60).map((s) => s.named)).toEqual([false, false, true, false, false]);
  });
});

/** The boxes in an MP4, as path → contents. */
function boxes(b: Uint8Array, path = '', out = new Map<string, Uint8Array>()): Map<string, Uint8Array> {
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength);
  for (let at = 0; at < b.length; ) {
    const size = v.getUint32(at);
    const name = path + String.fromCharCode(...b.subarray(at + 4, at + 8));
    const body = b.subarray(at + 8, at + size);
    out.set(name, body);
    if (/(moov|trak|mdia|minf|stbl|edts)$/.test(name)) boxes(body, `${name}/`, out);
    at += size;
  }
  return out;
}

describe('packMp4', () => {
  const frame = (index: number, n: number, key = false) => ({ data: new Uint8Array(n).fill(index + 1), key, index });
  const video = { width: 1280, height: 720, fps: 30, avcC: Uint8Array.of(1, 100, 0, 40) };
  const u32 = (b: Uint8Array, at: number): number => new DataView(b.buffer, b.byteOffset).getUint32(at);
  const STBL = 'moov/trak/mdia/minf/stbl/';

  it('says where every frame is, how long the video is, and which frames stand alone', () => {
    const file = packMp4({ ...video, frames: [frame(0, 50, true), frame(1, 7), frame(2, 9, true)] });
    const b = boxes(file);
    expect([...b.keys()].filter((k) => !k.includes('/'))).toEqual(['ftyp', 'moov', 'mdat']);
    const at = u32(b.get(`${STBL}stco`)!, 8);
    expect([...file.slice(at, at + 50)].every((x) => x === 1)).toBe(true);
    expect([...file.slice(at + 50, at + 57)].every((x) => x === 2)).toBe(true);
    expect(at + 66).toBe(file.length);
    const stsz = b.get(`${STBL}stsz`)!;
    expect([u32(stsz, 8), u32(stsz, 12), u32(stsz, 16), u32(stsz, 20)]).toEqual([3, 50, 7, 9]);
    const stss = b.get(`${STBL}stss`)!;
    expect([u32(stss, 4), u32(stss, 8), u32(stss, 12)]).toEqual([2, 1, 3]);
    const mdhd = b.get('moov/trak/mdia/mdhd')!;
    expect(u32(mdhd, 16) / u32(mdhd, 12)).toBeCloseTo(3 / 30, 9);
    expect(b.has(`${STBL}ctts`)).toBe(false);
  });

  it('keeps the right order when the encoder gives frames out of order', () => {
    const b = boxes(packMp4({ ...video, frames: [frame(0, 1, true), frame(2, 1), frame(1, 1), frame(3, 1)] }));
    const ctts = b.get(`${STBL}ctts`)!;
    const delays: number[] = [];
    for (let i = 0; i < u32(ctts, 4); i++) for (let n = 0; n < u32(ctts, 8 + i * 8); n++) delays.push(u32(ctts, 12 + i * 8) / 512);
    expect(delays.map((d, i) => i + d - 1)).toEqual([0, 2, 1, 3]); // when each is shown, less the edit list's 1
    expect(u32(b.get('moov/trak/edts/elst')!, 12)).toBe(512);
  });

  it('refuses to pack nothing', () => {
    expect(() => packMp4({ ...video, frames: [] })).toThrow('no frames');
  });
});

describe('mergeGeometry', () => {
  it('keeps every triangle facing out, a mirrored part’s too', () => {
    const parent = new Object3D();
    const plain = new Mesh(new BoxGeometry(1, 2, 3));
    const mirrored = new Mesh(new BoxGeometry(1, 2, 3).toNonIndexed());
    mirrored.scale.x = -1;
    mirrored.position.x = 5;
    parent.add(plain, mirrored);
    parent.updateMatrixWorld(true);
    const g = mergeGeometry([plain, mirrored], new Matrix4().makeRotationY(1));
    const [P, N, I] = [g.getAttribute('position'), g.getAttribute('normal'), g.index!];
    expect(I.count).toBe(72);
    const [a, b, c, n] = [new Vector3(), new Vector3(), new Vector3(), new Vector3()];
    for (let i = 0; i < I.count; i += 3) {
      a.fromBufferAttribute(P, I.getX(i));
      b.fromBufferAttribute(P, I.getX(i + 1)).sub(a);
      c.fromBufferAttribute(P, I.getX(i + 2)).sub(a);
      expect(b.cross(c).normalize().dot(n.fromBufferAttribute(N, I.getX(i))), `triangle ${i / 3}`).toBeCloseTo(1, 5);
    }
  });
  it('stops when the path tracer’s workers still have a part’s shape, instead of leaving the part out', () => {
    const mesh = new Mesh(new BoxGeometry());
    const { buffer } = mesh.geometry.getAttribute('position').array as Float32Array<ArrayBuffer>;
    structuredClone(buffer, { transfer: [buffer] }); // what posting it to a worker does
    expect(() => mergeGeometry([mesh], new Matrix4())).toThrow(LostShapes);
  });
});

describe('the light', () => {
  it('finds the places in three.js’s shaders that it changes', () => {
    for (const shader of [ShaderLib.physical!.fragmentShader, ShaderLib.shadow!.fragmentShader]) expect(withMovingShadows(shader)).toContain('shadowCoord.xy + shadowSpot * radius');
    expect(ShaderLib.physical!.fragmentShader).toContain('#include <lights_fragment_maps>');
    expect(ShaderChunk.lights_fragment_maps).toContain('iblIrradiance += getIBLIrradiance( geometryNormal );');
    expect(ShaderChunk.lights_fragment_maps).toContain('radiance += iblRadiance;');
    expect(ShaderLib.shadow!.fragmentShader).toContain('1.0 - getShadowMask()');
  });
  it('spreads its passes evenly', () => {
    expect([1, 2, 3, 4].map((i) => halton(i, 2))).toEqual([0.5, 0.25, 0.75, 0.125]);
  });
  it('shows black as black, mid gray as itself, and bright light as less than white', () => {
    expect(displayed([0, 0, 0])).toEqual([0, 0, 0]);
    expect(displayed([0.2582, 0.2582, 0.2582])[0]).toBeCloseTo(0.5, 2); // 0.2582 - 0.04, in sRGB
    const bright = displayed([5, 5, 5]);
    expect(bright[0]).toBeGreaterThan(0.95);
    expect(bright[0]).toBeLessThan(1);
  });
});
