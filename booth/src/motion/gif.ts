// Writes looping GIFs. Our own code, from the GIF89a specification, so no package is added and it works in
// browsers with no video encoder. Pure (no page needed), so Vitest covers it.
//
// A GIF has 256 colors at most and stores each frame as changes to the one before. All frames share one set
// of colors: with a new set for each frame, the background would flicker.

/** RGBA, 8 bits each, as a canvas gives it. */
export type Pixels = Uint8ClampedArray | Uint8Array;

/** One number is kept back for "same as the frame before". */
export const COLORS = 255;
const SAME = 255;

/** How far apart two colors look, roughly: eyes notice green most. */
const RED = 2;
const GREEN = 4;
const BLUE = 3;

/**
 * A pixel keeps the color it is showing while the new one is this close (0 to 255, any one channel), so grain in
 * soft shadows flickers less. More than this left a faint smear where a shadow had passed.
 */
export const KEEP = 1;
/** How far a pixel's color is pushed, up or down, before the nearest of the 255 is picked, to hide bands. */
export const DITHER = 3;

// ------------------------------------------------------------------------------------------- when

/** How long each frame shows, in hundredths of a second: a GIF can't say anything finer. They add up exactly. */
export function frameDelays(seconds: number, hundredths: number): number[] {
  const total = Math.round(seconds * 100);
  const frames = Math.max(1, Math.round(total / hundredths));
  const at = (k: number): number => Math.round((k * total) / frames);
  return Array.from({ length: frames }, (_, k) => at(k + 1) - at(k));
}

// ----------------------------------------------------------------------------------------- colors

const BITS = 6;

/** Counts the colors in a few frames, then picks the 255 for all of them. */
export class ColorCount {
  /** For each bin of similar colors: how many pixels, and their red, green and blue added up. */
  private readonly bins = new Float64Array(4 << (3 * BITS));
  private corner: readonly [number, number, number] | null = null;

  add(px: Pixels): void {
    // The plain background is most of the picture, so its color is kept exactly.
    this.corner ??= [px[0]!, px[1]!, px[2]!];
    const down = 8 - BITS;
    for (let i = 0; i < px.length; i += 4) {
      const r = px[i]!;
      const g = px[i + 1]!;
      const b = px[i + 2]!;
      const at = 4 * (((r >> down) << (2 * BITS)) | ((g >> down) << BITS) | (b >> down));
      this.bins[at]!++;
      this.bins[at + 1]! += r;
      this.bins[at + 2]! += g;
      this.bins[at + 3]! += b;
    }
  }

  /** 255 colors, red, green and blue in turn. */
  palette(): Uint8Array {
    // Each bin's color, and its weight: the square root, so that a small bright part gets colors too.
    const list: number[] = [];
    for (let i = 0; i < this.bins.length; i += 4) {
      const n = this.bins[i]!;
      if (n > 0) list.push(this.bins[i + 1]! / n, this.bins[i + 2]! / n, this.bins[i + 3]! / n, Math.sqrt(n));
    }
    const bins = Float64Array.from(list);
    const colors = settle(bins, split(bins, COLORS - 1));
    const out = new Uint8Array(3 * COLORS);
    out.set(this.corner ?? [0, 0, 0]);
    out.set(colors.map((v) => Math.round(v)), 3);
    return out;
  }
}

interface Box {
  readonly from: number;
  readonly to: number;
  readonly channel: number;
  readonly mean: readonly [number, number, number];
  /** How much its colors differ along its widest channel. */
  readonly spread: number;
}

/** Cuts the bins into boxes, always the most varied one next, and gives each box's average color. */
function split(bins: Float64Array, wanted: number): Float64Array {
  const order = Uint32Array.from({ length: bins.length / 4 }, (_, i) => 4 * i);
  const box = (from: number, to: number): Box => {
    const sum = [0, 0, 0];
    const squares = [0, 0, 0];
    let weight = 0;
    for (let i = from; i < to; i++) {
      const w = bins[order[i]! + 3]!;
      weight += w;
      for (let c = 0; c < 3; c++) {
        const v = bins[order[i]! + c]!;
        sum[c]! += w * v;
        squares[c]! += w * v * v;
      }
    }
    const spread = [RED, GREEN, BLUE].map((k, c) => k * (squares[c]! - (sum[c]! * sum[c]!) / Math.max(1e-9, weight)));
    const channel = spread.indexOf(Math.max(...spread));
    const mean = (c: number): number => sum[c]! / Math.max(1e-9, weight);
    return { from, to, channel, mean: [mean(0), mean(1), mean(2)], spread: to - from < 2 ? 0 : spread[channel]! };
  };
  const boxes = [box(0, order.length)];
  while (boxes.length < wanted) {
    let widest = 0;
    for (let i = 1; i < boxes.length; i++) if (boxes[i]!.spread > boxes[widest]!.spread) widest = i;
    const b = boxes[widest]!;
    if (b.spread <= 1e-6) break;
    const part = order.subarray(b.from, b.to).sort((p, q) => bins[p + b.channel]! - bins[q + b.channel]!);
    let cut = 1;
    while (cut < part.length - 1 && bins[part[cut]! + b.channel]! < b.mean[b.channel]!) cut++;
    boxes[widest] = box(b.from, b.from + cut);
    boxes.push(box(b.from + cut, b.to));
  }
  const out = new Float64Array(3 * wanted);
  for (const [i, b] of boxes.entries()) out.set(b.mean, 3 * i);
  return out;
}

/** Moves each color to the middle of the bins nearest it, a few times. */
function settle(bins: Float64Array, colors: Float64Array): Float64Array {
  for (let round = 0; round < 4; round++) {
    const sums = new Float64Array((colors.length / 3) * 4);
    for (let i = 0; i < bins.length; i += 4) {
      const at = nearest(colors, bins[i]!, bins[i + 1]!, bins[i + 2]!);
      const w = bins[i + 3]!;
      for (let c = 0; c < 3; c++) sums[4 * at + c]! += w * bins[i + c]!;
      sums[4 * at + 3]! += w;
    }
    for (let k = 0; k < colors.length / 3; k++) {
      const w = sums[4 * k + 3]!;
      if (w > 0) for (let c = 0; c < 3; c++) colors[3 * k + c] = sums[4 * k + c]! / w;
    }
  }
  return colors;
}

function nearest(colors: Float64Array | Uint8Array, r: number, g: number, b: number): number {
  let best = 0;
  let least = Infinity;
  for (let i = 0, k = 0; i < colors.length; i += 3, k++) {
    const dr = colors[i]! - r;
    const dg = colors[i + 1]! - g;
    const db = colors[i + 2]! - b;
    const d = RED * dr * dr + GREEN * dg * dg + BLUE * db * db;
    if (d < least) {
      least = d;
      best = k;
    }
  }
  return best;
}

/** An 8 × 8 pattern of thresholds, -0.5 to 0.5 (Bayer's). It never moves, so the dots don't crawl between frames. */
const PATTERN = Float32Array.from({ length: 64 }, (_, i) => {
  let v = 0;
  for (let bit = 0, x = i & 7, y = i >> 3; bit < 3; bit++, x >>= 1, y >>= 1) v = 4 * v + (((x ^ y) & 1) * 2 + (y & 1));
  return (v + 0.5) / 64 - 0.5;
});

// ----------------------------------------------------------------------------------------- the file

const u16 = (n: number): number[] => [n & 255, (n >>> 8) & 255];
const ascii = (s: string): number[] => Array.from(s, (c) => c.charCodeAt(0));

export class GifMaker {
  private readonly parts: Uint8Array<ArrayBuffer>[] = [];
  /** The color number each pixel is showing. */
  private readonly shown: Uint8Array;
  private readonly next: Uint8Array;
  /** The nearest color to each of 128 × 128 × 128, worked out when first needed. 0 = not yet, else number + 1. */
  private readonly known = new Uint16Array(1 << 21);
  private started = false;
  size = 0;

  constructor(
    readonly width: number,
    readonly height: number,
    private readonly palette: Uint8Array,
    private readonly keep = KEEP,
    private readonly dither = DITHER,
  ) {
    this.shown = new Uint8Array(width * height);
    this.next = new Uint8Array(width * height);
    const colors = new Uint8Array(3 * 256);
    colors.set(palette.subarray(0, 3 * COLORS));
    this.put([...ascii('GIF89a'), ...u16(width), ...u16(height), 0xf7, 0, 0]); // 256 colors for the whole file
    this.put(colors);
    this.put([0x21, 0xff, 11, ...ascii('NETSCAPE2.0'), 3, 1, 0, 0, 0]); // loop for ever
  }

  private put(bytes: number[] | Uint8Array<ArrayBuffer>): void {
    const b = bytes instanceof Uint8Array ? bytes : Uint8Array.from(bytes);
    this.parts.push(b);
    this.size += b.length;
  }

  private pick(r: number, g: number, b: number): number {
    const clamp = (v: number): number => (v < 0 ? 0 : v > 255 ? 255 : v);
    const at = ((clamp(r) >> 1) << 14) | ((clamp(g) >> 1) << 7) | (clamp(b) >> 1);
    const k = this.known[at]!;
    if (k > 0) return k - 1;
    const found = nearest(this.palette, (at >> 14) * 2 + 0.5, ((at >> 7) & 127) * 2 + 0.5, (at & 127) * 2 + 0.5);
    this.known[at] = found + 1;
    return found;
  }

  /** Adds a frame that shows for `delay` hundredths of a second. */
  add(px: Pixels, delay: number): void {
    const { width, height, shown, next, palette, keep } = this;
    if (px.length !== 4 * width * height) throw new Error('a frame is the wrong size');
    let [left, top, right, bottom] = [width, height, -1, -1];
    for (let y = 0, i = 0; y < height; y++) {
      for (let x = 0; x < width; x++, i++) {
        const r = px[4 * i]!;
        const g = px[4 * i + 1]!;
        const b = px[4 * i + 2]!;
        const old = shown[i]!;
        next[i] = SAME;
        if (this.started && Math.abs(palette[3 * old]! - r) <= keep && Math.abs(palette[3 * old + 1]! - g) <= keep && Math.abs(palette[3 * old + 2]! - b) <= keep) continue;
        const exact = r === palette[0] && g === palette[1] && b === palette[2];
        const push = 2 * this.dither * PATTERN[(y & 7) * 8 + (x & 7)]!;
        const color = exact ? 0 : this.pick(r + push, g + push, b + push);
        if (this.started && color === old) continue;
        next[i] = shown[i] = color;
        if (x < left) left = x;
        if (x > right) right = x;
        if (y < top) top = y;
        bottom = y;
      }
    }
    this.started = true;
    if (right < 0) [left, top, right, bottom] = [0, 0, 0, 0]; // nothing changed: one pixel that says "same"
    const [w, h] = [right - left + 1, bottom - top + 1];
    // Leave the last frame in place, and SAME shows it.
    this.put([0x21, 0xf9, 4, 0x05, ...u16(delay), SAME, 0]);
    this.put([0x2c, ...u16(left), ...u16(top), ...u16(w), ...u16(h), 0, 8]);
    const part = new Uint8Array(w * h);
    for (let y = 0; y < h; y++) part.set(next.subarray((top + y) * width + left, (top + y) * width + left + w), y * w);
    this.put(squeeze(part));
  }

  finish(): Blob {
    this.put([0x3b]);
    return new Blob(this.parts, { type: 'image/gif' });
  }
}

/** GIF's LZW compression for 8-bit pixels, in blocks of up to 255 bytes, with the empty block that ends it. */
export function squeeze(px: Uint8Array): Uint8Array<ArrayBuffer> {
  const CLEAR = 256;
  const END = 257;
  // At worst every pixel is a 12-bit code.
  const out = new Uint8Array(Math.ceil((px.length * 1.5 + 64) * (256 / 255)) + 16);
  let at = 1;
  let block = 0;
  let bits = 0;
  let held = 0;
  const byte = (v: number): void => {
    out[at++] = v;
    if (at - block === 256) {
      out[block] = 255;
      block = at++;
    }
  };
  let size = 9;
  const code = (c: number): void => {
    held |= c << bits;
    for (bits += size; bits >= 8; bits -= 8, held >>>= 8) byte(held & 255);
  };
  // Strings seen so far, as (code of all but the last pixel, last pixel), in a hash table.
  const keys = new Int32Array(8192).fill(-1);
  const codes = new Uint16Array(8192);
  let next = END + 1;
  code(CLEAR);
  let prefix = px[0] ?? 0;
  for (let i = 1; i < px.length; i++) {
    const key = (prefix << 8) | px[i]!;
    let slot = Math.imul(key, 0x9e3779b1) >>> 19;
    while (keys[slot] !== key && keys[slot] !== -1) slot = (slot + 1) & 8191;
    if (keys[slot] === key) {
      prefix = codes[slot]!;
      continue;
    }
    code(prefix);
    if (next < 4096) {
      if (next === 1 << size) size++;
      keys[slot] = key;
      codes[slot] = next++;
    } else {
      code(CLEAR);
      keys.fill(-1);
      next = END + 1;
      size = 9;
    }
    prefix = px[i]!;
  }
  code(prefix);
  // The reader has added a string for that code too, so its codes may just have grown.
  if (next === 1 << size && size < 12) size++;
  code(END);
  if (bits > 0) byte(held & 255);
  if (at - block > 1) {
    out[block] = at - block - 1;
    out[at++] = 0;
  } else out[block] = 0;
  return out.slice(0, at);
}
