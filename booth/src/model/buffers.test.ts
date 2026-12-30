import { expect, test } from 'vitest';
import { embeddedBuffer } from './buffers';

const bytes = (uri: string): number[] => [...new Uint8Array(embeddedBuffer(uri))];

test('reads the bytes inside a data address', () => {
  expect(bytes('data:application/octet-stream;base64,AAH+/w==')).toEqual([0, 1, 254, 255]);
  expect(bytes('data:application/gltf-buffer;base64,AAH%2B/w==')).toEqual([0, 1, 254, 255]);
  expect(bytes('data:,%00A')).toEqual([0, 65]);
  expect(bytes('data:application/octet-stream;base64,')).toEqual([]);
});

test('names the other file when the shapes are not inside', () => {
  expect(() => embeddedBuffer('robot.bin')).toThrow('its shapes are in a separate file, "robot.bin". Export a GLB instead');
  expect(() => embeddedBuffer('https://example.com/a.bin')).toThrow('separate file');
});

test('never puts the data in the message', () => {
  for (const uri of [`data:application/octet-stream;base64,${'!'.repeat(9000)}`, 'data:application/octet-stream;base64', `${'x'.repeat(9000)}.bin`]) {
    let message = '';
    try {
      embeddedBuffer(uri);
    } catch (e) {
      message = (e as Error).message;
    }
    expect(message).not.toBe('');
    expect(message.length).toBeLessThan(200);
  }
});
