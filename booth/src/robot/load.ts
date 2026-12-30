// Opens the zip that cad2ascope's page downloads, or the same robot folder zipped by hand: a drivetrain
// model, one model per moving component, and the two files that say how they fit and move. The sweep log
// in the zip isn't needed: cad2ascope makes it from manifest.json, with the same math as robot/rig.ts.
import { Group, Matrix4, Mesh, type BufferAttribute } from 'three';
import type { UpAxis } from '../glb/up-axis';
import { buildModel, parseGlb, type LoadedModel, type ModelFile } from '../model/load';
import { mechanisms, type Mechanism } from '../motion/mechanisms';
import { componentPoses, exportValues, parseRig, type Rig } from './rig';
import { isRound } from './round';
import { readZip, type ZipEntry } from './zip';

export interface Robot {
  readonly rig: Rig;
  readonly mechanisms: readonly Mechanism[];
  /** The robot's own frame, inside the model's root: Z up, turned to face the Front view. */
  readonly frame: Group;
  /** Holds the drivetrain. */
  readonly base: Group;
  /** Holds each component, in rig.components order. */
  readonly components: readonly Group[];
}

/** A zip the booth can open, but with no robot in it. The message says what to do. */
export class NotARobotZip extends Error {}

const ASCOPE = 'https://ascope.cad2tools.org';

async function readJson(e: ZipEntry): Promise<unknown> {
  try {
    return JSON.parse(new TextDecoder().decode(await e.read())) as unknown;
  } catch {
    throw new Error(`${e.name} is damaged`);
  }
}

/** The folder in the zip that holds the robot, with its trailing slash. */
export function robotFolder(names: readonly string[]): string {
  const manifests = names.filter((n) => /(^|\/)manifest\.json$/.test(n));
  const folder = manifests.map((n) => n.slice(0, -'manifest.json'.length)).find((d) => names.includes(`${d}config.json`) && names.includes(`${d}model.glb`));
  if (folder !== undefined) return folder;
  if (names.some((n) => n.endsWith('.urdf'))) {
    throw new NotARobotZip(`This zip came straight from Onshape. Open it at ${ASCOPE} first, click Download the model (zip) there, and open that zip here.`);
  }
  throw new NotARobotZip(`This zip has no robot from cad2ascope in it. To make one, go to ${ASCOPE}, build your robot, and click Download the model (zip).`);
}

export async function loadRobot(zip: Uint8Array, up: UpAxis = 'auto'): Promise<LoadedModel> {
  const entries = readZip(zip);
  const folder = robotFolder(entries.map((e) => e.name));
  const file = (name: string): ZipEntry => {
    const e = entries.find((x) => x.name === folder + name);
    if (!e) throw new Error(`${name} is missing from the zip`);
    return e;
  };
  const rig = parseRig(await readJson(file('manifest.json')), await readJson(file('config.json')));

  const place = async (name: string, prefix: string, at: Matrix4): Promise<{ group: Group; model: ModelFile | null }> => {
    const group = new Group();
    group.matrixAutoUpdate = false;
    group.matrix.copy(at);
    const entry = file(name);
    if (entry.size < 200) return { group, model: null }; // a component with no shapes
    const gltf = await parseGlb(await entry.read());
    group.add(gltf.scene);
    return { group, model: { gltf, prefix } };
  };

  // The robot faces +X; the booth's Front view looks at a model from its -Y side. Z stays up.
  const frame = new Group();
  frame.matrixAutoUpdate = false;
  frame.matrix.makeRotationZ(-Math.PI / 2);
  const poses = componentPoses(rig, exportValues(rig));
  const base = await place('model.glb', 'drivetrain ', rig.base);
  const parts: Array<Awaited<ReturnType<typeof place>>> = [];
  for (const [i, c] of rig.components.entries()) parts.push(await place(c.file, `${c.signal} `, poses[i]!.multiply(c.zeroed)));
  frame.add(base.group, ...parts.map((p) => p.group));
  const root = new Group();
  root.add(frame);

  const round = (i: number): boolean => {
    const points: ArrayLike<number>[] = [];
    parts[i]!.group.traverse((o) => {
      if (o instanceof Mesh) points.push((o.geometry.getAttribute('position') as BufferAttribute).array);
    });
    return isRound(points, rig.components[i]!.zeroed, rig.components[i]!.axis);
  };
  const files = [base, ...parts].flatMap((p) => (p.model ? [p.model] : []));
  // Its Z is known to be up, so there is nothing for "auto" to work out.
  const model = await buildModel(root, files, up === 'auto' ? '+Z' : up);
  return {
    ...model,
    normalize: { ...model.normalize, upAxis: up },
    robot: { rig, mechanisms: mechanisms(rig, round), frame, base: base.group, components: parts.map((p) => p.group) },
  };
}
