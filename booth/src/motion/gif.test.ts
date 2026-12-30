import { readFileSync, writeFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { COLORS, ColorCount, GifMaker, frameDelays, squeeze } from './gif';

const bytes = async (g: GifMaker): Promise<Uint8Array> => new Uint8Array(await g.finish().arrayBuffer());

/** A repeatable random number from 0 up to `n`. */
function dice(seed: number): (n: number) => number {
  let s = seed;
  return (n) => {
    s = (Math.imul(s, 1103515245) + 12345) >>> 0;
    return (s >>> 16) % n;
  };
}

/** A reader for squeeze(), written from the specification and sharing no code with it. */
function unsqueeze(data: Uint8Array): number[] {
  const body: number[] = [];
  let p = 0;
  for (; data[p] !== 0; p += data[p]! + 1) body.push(...data.subarray(p + 1, p + 1 + data[p]!));
  expect(p).toBe(data.length - 1);
  const out: number[] = [];
  let table: number[][] = [];
  let size = 9;
  let last: number[] | null = null;
  for (let bit = 0; ; ) {
    let code = 0;
    for (let i = 0; i < size; i++, bit++) code |= ((body[bit >> 3]! >> (bit & 7)) & 1) << i;
    if (code === 257) return out;
    if (code === 256) {
      table = Array.from({ length: 258 }, (_, i) => [i]);
      size = 9;
      last = null;
      continue;
    }
    const now: number[] = table[code] ?? [...last!, last![0]!];
    if (last && table.length < 4096) table.push([...last, now[0]!]);
    if (table.length === 1 << size && size < 12) size++;
    out.push(...now);
    last = now;
  }
}

describe('frameDelays', () => {
  it('adds up to exactly the length asked for', () => {
    for (const each of [3, 4, 5, 7, 8]) {
      for (let s = 4; s <= 40; s++) {
        const d = frameDelays(s, each);
        expect(d.reduce((a, b) => a + b, 0)).toBe(100 * s);
        expect(Math.max(...d) - Math.min(...d)).toBeLessThanOrEqual(1);
      }
    }
    expect(frameDelays(8, 5)).toEqual(new Array(160).fill(5));
  });
});

describe('squeeze', () => {
  it('gives back every pixel, at every length where a code can grow or the table fills', () => {
    for (const colors of [1, 2, 6, 256]) {
      const roll = dice(colors);
      const all = Uint8Array.from({ length: 12_000 }, () => roll(colors));
      const lengths = [1, 2, 3, 12_000, ...Array.from({ length: 40 }, () => 1 + roll(11_999)), ...Array.from({ length: 12 }, (_, i) => 250 + i), ...Array.from({ length: 12 }, (_, i) => 3832 + i)];
      for (const n of lengths) {
        const px = all.subarray(0, n);
        expect(Buffer.from(unsqueeze(squeeze(px))).equals(Buffer.from(px)), `${colors} colors, ${n} pixels`).toBe(true);
      }
    }
  });
});

describe('ColorCount', () => {
  it("keeps the background's color exactly, and finds a small bright part", () => {
    const px = new Uint8Array(4 * 10_000).fill(255);
    for (let i = 0; i < 10_000; i++) px.set([251, 252, 253, 255], 4 * i);
    for (let i = 5000; i < 9000; i++) px.fill(i % 200, 4 * i, 4 * i + 3);
    for (let i = 9000; i < 9020; i++) px.set([240, 120, 10, 255], 4 * i);
    const count = new ColorCount();
    count.add(px);
    const p = count.palette();
    expect(p.length).toBe(3 * COLORS);
    expect([...p.subarray(0, 3)]).toEqual([251, 252, 253]);
    const off = Array.from({ length: COLORS }, (_, k) => Math.hypot(p[3 * k]! - 240, p[3 * k + 1]! - 120, p[3 * k + 2]! - 10));
    expect(Math.min(...off)).toBeLessThan(2);
  });
});

// vectors/test_gif.py reads the same file with Pillow, which shares nothing with our code, and works out for
// itself what every pixel and time should be.
describe('GifMaker', () => {
  const [W, H] = [96, 80];
  const palette = Uint8Array.from({ length: 3 * COLORS }, (_, i) => {
    const k = Math.floor(i / 3);
    return [36 * (k % 8), 36 * ((k >> 3) % 8), 85 * (k >> 6)][i % 3]!;
  });

  it('writes the file that Pillow has checked (vectors/test-card.gif)', async () => {
    const roll = dice(1);
    const show = Array.from({ length: W * H }, () => roll(COLORS)); // fills the compressor's table more than once
    const gif = new GifMaker(W, H, palette, 0, 0);
    const add = (delay: number): void => gif.add(Uint8Array.from({ length: 4 * W * H }, (_, i) => (i % 4 === 3 ? 255 : palette[3 * show[i >> 2]! + (i % 4)]!)), delay);
    add(5);
    for (let y = 20; y < 30; y++) for (let x = 40; x < 60; x++) show[y * W + x] = 7;
    add(5);
    add(12); // nothing changed
    for (let i = 0; i < W * H; i++) show[i] = ((i % W) + Math.floor(i / W)) % COLORS;
    add(300);
    const url = new URL('./vectors/test-card.gif', import.meta.url);
    const made = await bytes(gif);
    if (process.env.WRITE_VECTORS) writeFileSync(url, made);
    expect(Buffer.from(made).equals(readFileSync(url))).toBe(true);
  });

  it('stores next to nothing for faint grain', () => {
    const px = new Uint8Array(4 * W * H).fill(255);
    const roll = dice(3);
    for (let i = 0; i < W * H; i++) if (i % W > 30) px.fill(200 + ((i % W) >> 1), 4 * i, 4 * i + 3);
    const count = new ColorCount();
    count.add(px);
    const gif = new GifMaker(W, H, count.palette());
    gif.add(px, 5);
    const first = gif.size;
    // Grain of one step, as in a soft shadow: nothing worth storing.
    gif.add(px.map((v, i) => (i % 4 < 3 && v < 255 && roll(2) ? v + 1 : v)), 5);
    expect(gif.size - first).toBeLessThan(first / 2);
  });

  it('refuses a frame of another size', () => {
    expect(() => new GifMaker(W, H, palette).add(new Uint8Array(4), 5)).toThrow('wrong size');
  });
});
