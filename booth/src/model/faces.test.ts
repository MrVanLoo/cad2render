import { expect, test } from 'vitest';
import { faceRowName, nodesAreFaces } from './faces';

const asset = { generator: 'ONSHAPE BY PTC INC, 1.225' };

test("knows the robot export's faces", () => {
  expect(nodesAreFaces({ asset, nodes: [{ name: 'mesh35', mesh: 0 }, { name: 'mesh36', mesh: 1 }] })).toBe(true);
});

test('leaves every other file alone', () => {
  const body = { PTC_onshape_metadata: { entity_type: 'Body' } };
  expect(nodesAreFaces({ asset, nodes: [{ name: 'Arm', mesh: 0, extensions: body }] })).toBe(false);
  // A part that someone named mesh1 in Onshape is still a part.
  expect(nodesAreFaces({ asset, nodes: [{ name: 'mesh1', mesh: 0, extensions: body }] })).toBe(false);
  expect(nodesAreFaces({ asset, nodes: [{ name: 'mesh1', mesh: 0 }, { name: 'Pin', mesh: 1 }] })).toBe(false);
  expect(nodesAreFaces({ asset, nodes: [{ name: 'mesh1', mesh: 0 }, { name: 'mesh2', children: [0] }] })).toBe(false);
  expect(nodesAreFaces({ asset: { generator: 'Blender' }, nodes: [{ name: 'mesh1', mesh: 0 }] })).toBe(false);
  expect(nodesAreFaces({ asset })).toBe(false);
  expect(nodesAreFaces({})).toBe(false);
});

test('names a row after its color', () => {
  expect(faceRowName('#1a1a1a', false)).toBe('Color #1a1a1a');
  expect(faceRowName('#1a1a1a', true)).toBe('Color #1a1a1a, see-through');
});
