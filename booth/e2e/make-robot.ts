// A made-up robot zip like cad2ascope's download, built at test time: boxes on the joints of
// src/robot/vectors/poses.json. No team CAD, and no binaries in git.
import { deflateRawSync } from 'node:zlib';
import { makeZip } from '../src/robot/make-zip';
import vectors from '../src/robot/vectors/poses.json' with { type: 'json' };
import { makeBoxesGlb } from './make-glb';

const COLORS = [[200, 40, 40], [40, 90, 200], [160, 160, 160], [120, 120, 120], [230, 140, 20], [40, 40, 40], [110, 70, 150]] as const;

export async function madeUpRobot(leaveOut: readonly string[] = []): Promise<Buffer> {
  const folder = 'advantagescope/Robot_Made_Up/';
  const files: Record<string, string | Uint8Array> = {
    'README.txt': 'A made-up robot.',
    [`${folder}manifest.json`]: JSON.stringify(vectors.manifest),
    // On its wheels, without the vectors' tilt.
    [`${folder}config.json`]: JSON.stringify({ ...vectors.config, rotations: [], position: [0, 0, 0] }),
    [`${folder}model.glb`]: await makeBoxesGlb([{ name: 'frame', rgb: [190, 190, 200], center: [0, 0, 0.05], size: [0.7, 0.6, 0.1] }]),
  };
  for (const [i, c] of vectors.manifest.components.entries()) {
    const [x, y, z] = c.T0.map((row) => row[3]!) as [number, number, number];
    files[folder + c.file] = await makeBoxesGlb([{ name: `part ${i}`, rgb: COLORS[i]!, center: [x + 0.06, y, z], size: [0.18, 0.05, 0.05] }]);
  }
  for (const f of leaveOut) delete files[folder + f];
  return Buffer.from(makeZip(files, (b) => deflateRawSync(b)));
}
