import { Matrix4 } from 'three';
import { describe, expect, it } from 'vitest';
import { componentPoses, exportValues, movedBy, parseRig, signalRanges, spinValue, sweepValue } from './rig';
import vectors from './vectors/poses.json';

const rig = parseRig(vectors.manifest, vectors.config);

function expectMatrix(got: Matrix4, rows: number[][], what: string): void {
  const flat = got.clone().transpose().elements;
  rows.flat().forEach((v, i) => expect(flat[i], `${what}, number ${i}`).toBeCloseTo(v, 12));
}

describe("a made-up robot moves as cad2ascope's own code moves it (vectors/make_poses.py)", () => {
  it('places every component, in every pose', () => {
    expect(vectors.poses.length).toBe(4);
    for (const [k, pose] of vectors.poses.entries()) {
      const got = componentPoses(rig, pose.signals);
      expect(got.length).toBe(pose.components.length);
      got.forEach((m, i) => expectMatrix(m, pose.components[i]!, `pose ${k}, component ${i}`));
    }
  });

  it("reads config.json's placements", () => {
    expectMatrix(rig.base, vectors.base, 'drivetrain');
    rig.components.forEach((c, i) => expectMatrix(c.zeroed, vectors.zeroed[i]!, `component ${i}`));
  });

  it('puts every component file where Onshape exported it, at the export pose', () => {
    componentPoses(rig, exportValues(rig)).forEach((m, i) => expectMatrix(m.multiply(rig.components[i]!.zeroed), new Matrix4().toArray().reduce<number[][]>((r, v, j) => (j % 4 ? r.at(-1)!.push(v) : r.push([v]), r), []), `component ${i}`));
  });

  it('finds the same limits and export pose', () => {
    const got = Object.fromEntries(signalRanges(rig));
    expect(Object.keys(got)).toEqual(Object.keys(vectors.ranges));
    for (const [name, [lo, hi]] of Object.entries(vectors.ranges)) {
      expect(got[name]![0]).toBeCloseTo(lo!, 12);
      expect(got[name]![1]).toBeCloseTo(hi!, 12);
    }
    exportValues(rig).forEach((v, i) => expect(v).toBeCloseTo(vectors.export_values[i]!, 12));
  });

  it('sweeps each mechanism the same way', () => {
    const start = exportValues(rig);
    const ranges = signalRanges(rig);
    for (const { u, values } of vectors.sweep) {
      rig.signals.forEach((s, i) => {
        const range = ranges.get(s);
        const c = rig.components.find((x) => x.signal === s)!;
        const got = range ? sweepValue(start[i]!, range, u) : c.sliding ? start[i]! : spinValue(start[i]!, c.ratio, 1, u);
        expect(got, `${s} at ${u}`).toBeCloseTo(values[i]!, 12);
      });
    }
  });
});

it('knows what rides on what', () => {
  expect(movedBy(rig, ['turret'])).toEqual([true, true, false, false, false, false, false]);
  expect(movedBy(rig, ['lift'])).toEqual([false, false, true, true, true, true, false]);
  expect(movedBy(rig, ['wheel'])).toEqual([false, false, false, false, false, true, false]);
});

describe('a robot folder with something wrong says what', () => {
  const broken = (change: (m: typeof vectors.manifest) => void): unknown => {
    const m = structuredClone(vectors.manifest);
    change(m);
    return m;
  };
  it('files that don’t belong together', () => {
    expect(() => parseRig({ ...vectors.manifest, components: [] }, vectors.config)).toThrow('same robot');
    expect(() => parseRig(null, null)).toThrow('same robot');
  });
  it('a missing number, or a part that rides on itself', () => {
    expect(() => parseRig(broken((m) => (m.components[0]!.axis = [0, 0])), vectors.config)).toThrow('j_turret in manifest.json should have 3 numbers');
    expect(() => parseRig(broken((m) => (m.components[1]!.parent_component = 1)), vectors.config)).toThrow('rides on a part that comes after it');
  });
});
