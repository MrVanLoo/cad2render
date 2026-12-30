import { deflateRawSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { robotFolder } from './load';
import { isZip, readZip } from './zip';
import { makeZip } from './make-zip';

const text = (b: Uint8Array): string => new TextDecoder().decode(b);
const long = 'the same words again and again. '.repeat(200);

describe('readZip', () => {
  it('reads packed and unpacked files, and leaves out folders and the Mac’s extra copies', async () => {
    const zip = makeZip({ 'a/': '', 'a/one.txt': long, 'two.txt': 'short', '__MACOSX/._two.txt': 'x' }, (b) => deflateRawSync(b));
    expect(isZip(zip)).toBe(true);
    const got = readZip(zip);
    expect(got.map((e) => [e.name, e.size])).toEqual([['a/one.txt', long.length], ['two.txt', 5]]);
    expect(text(await got[0]!.read())).toBe(long);
    expect(text(await readZip(makeZip({ 'a.txt': 'plain' }))[0]!.read())).toBe('plain');
  });

  it('says so when a zip is cut short or damaged', async () => {
    const zip = makeZip({ 'a.txt': long }, (b) => deflateRawSync(b));
    expect(() => readZip(zip.slice(0, zip.length - 30))).toThrow('damaged or only partly downloaded');
    expect(() => readZip(new Uint8Array(10))).toThrow('damaged');
    const bad = zip.slice();
    bad.fill(255, 40, 60);
    await expect(readZip(bad)[0]!.read()).rejects.toThrow();
  });

  it('stops a file that unpacks to more than the zip says', async () => {
    const zip = makeZip({ 'a.txt': long }, (b) => deflateRawSync(b), 100);
    await expect(readZip(zip)[0]!.read()).rejects.toThrow('a.txt is damaged');
    expect(() => readZip(makeZip({ 'a.txt': 'x' }, undefined, 500e6))).toThrow('too big');
  });
});

describe('robotFolder', () => {
  const files = ['manifest.json', 'config.json', 'model.glb'];
  it('finds the robot in cad2ascope’s download, or in a folder zipped by hand', () => {
    expect(robotFolder(['README.txt', ...files.map((f) => `advantagescope/Robot_A/${f}`)])).toBe('advantagescope/Robot_A/');
    expect(robotFolder(files)).toBe('');
  });
  it('tells an Onshape export from any other zip', () => {
    expect(() => robotFolder(['robot/urdf/robot.urdf'])).toThrow('straight from Onshape');
    expect(() => robotFolder(['homework.docx'])).toThrow('no robot from cad2ascope');
  });
});
