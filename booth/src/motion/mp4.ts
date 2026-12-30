// Packs H.264 frames from the browser's VideoEncoder into an MP4 file: one video track, no sound, with
// the index first so it starts playing at once. Written here instead of adding a library, because one
// track of whole samples needs only these boxes (ISO/IEC 14496-12 and -15).

export interface Mp4Frame {
  /** One access unit, length-prefixed (WebCodecs' avc format "avc"). */
  readonly data: Uint8Array;
  readonly key: boolean;
  /** When it is shown, in frames from the start. */
  readonly index: number;
}

export interface Mp4Video {
  readonly width: number;
  readonly height: number;
  readonly fps: number;
  /** avcC, from the encoder's decoderConfig.description. */
  readonly avcC: Uint8Array;
  /** In the order the encoder gave them. */
  readonly frames: readonly Mp4Frame[];
}

const enc = new TextEncoder();
type Part = Uint8Array | string | number[];

const u8 = (p: Part): Uint8Array => (typeof p === 'string' ? enc.encode(p) : p instanceof Uint8Array ? p : Uint8Array.from(p));
const u16 = (n: number): number[] => [(n >>> 8) & 255, n & 255];
const u32 = (n: number): number[] => [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255];
const zeros = (n: number): number[] => new Array<number>(n).fill(0);

function join(parts: readonly Part[]): Uint8Array {
  const bytes = parts.map(u8);
  const out = new Uint8Array(bytes.reduce((n, b) => n + b.length, 0));
  let at = 0;
  for (const b of bytes) {
    out.set(b, at);
    at += b.length;
  }
  return out;
}

const box = (type: string, ...parts: Part[]): Uint8Array => {
  const body = join(parts);
  return join([u32(body.length + 8), type, body]);
};
/** A box with a version (0) and flags. */
const full = (type: string, flags: number, ...parts: Part[]): Uint8Array => box(type, u32(flags), ...parts);

const MATRIX = [...u32(0x10000), ...zeros(12), ...u32(0x10000), ...zeros(12), ...u32(0x40000000)];
const MOVIE_SCALE = 1000;
/** Ticks per frame; the track's clock is fps × this. */
const TICKS = 512;

/** Runs of equal values as [count, value] pairs. */
function runs(values: readonly number[]): number[] {
  const out: number[] = [];
  let n = 0;
  values.forEach((v, i) => {
    n++;
    if (values[i + 1] !== v) {
      out.push(...u32(n), ...u32(v));
      n = 0;
    }
  });
  return out;
}

export function packMp4(v: Mp4Video): Uint8Array<ArrayBuffer> {
  const n = v.frames.length;
  if (n === 0) throw new Error('no frames to pack');
  const shown = Math.round((n / v.fps) * MOVIE_SCALE);
  // An encoder may give frames out of order (B-frames). Then each needs its own delay, and an edit list
  // takes the first one's delay off the start.
  const lead = Math.max(0, ...v.frames.map((f, i) => i - f.index));
  const delays = v.frames.map((f, i) => (f.index - i + lead) * TICKS);
  const sizes = v.frames.map((f) => f.data.length);
  const keys = v.frames.flatMap((f, i) => (f.key ? [i + 1] : []));

  const avc1 = box(
    'avc1', zeros(6), u16(1), zeros(16), u16(v.width), u16(v.height), u32(0x480000), u32(0x480000), zeros(4), u16(1), zeros(32), u16(24), [255, 255],
    box('avcC', v.avcC),
    // BT.709, limited range: what browsers use for a canvas of this size.
    box('colr', 'nclx', u16(1), u16(1), u16(1), [0]),
  );
  const moovFor = (dataAt: number): Uint8Array =>
    box(
      'moov',
      full('mvhd', 0, zeros(8), u32(MOVIE_SCALE), u32(shown), u32(0x10000), u16(0x100), zeros(10), MATRIX, zeros(24), u32(2)),
      box(
        'trak',
        full('tkhd', 3, zeros(8), u32(1), zeros(4), u32(shown), zeros(16), MATRIX, u32(v.width << 16), u32(v.height << 16)),
        ...(lead > 0 ? [box('edts', full('elst', 0, u32(1), u32(shown), u32(lead * TICKS), u32(0x10000)))] : []),
        box(
          'mdia',
          full('mdhd', 0, zeros(8), u32(v.fps * TICKS), u32(n * TICKS), u16(0x55c4), zeros(2)),
          full('hdlr', 0, zeros(4), 'vide', zeros(12), 'Render Booth\0'),
          box(
            'minf',
            full('vmhd', 1, zeros(8)),
            box('dinf', full('dref', 0, u32(1), full('url ', 1))),
            box(
              'stbl',
              full('stsd', 0, u32(1), avc1),
              full('stts', 0, u32(1), u32(n), u32(TICKS)),
              ...(lead > 0 ? [full('ctts', 0, u32(runs(delays).length / 8), runs(delays))] : []),
              full('stss', 0, u32(keys.length), keys.flatMap(u32)),
              full('stsc', 0, u32(1), u32(1), u32(n), u32(1)),
              full('stsz', 0, u32(0), u32(n), sizes.flatMap(u32)),
              full('stco', 0, u32(1), u32(dataAt)),
            ),
          ),
        ),
      ),
    );
  const ftyp = box('ftyp', 'isom', u32(0x200), 'isomiso2avc1mp41');
  const dataAt = ftyp.length + moovFor(0).length + 8;
  return join([ftyp, moovFor(dataAt), box('mdat', ...v.frames.map((f) => f.data))]) as Uint8Array<ArrayBuffer>;
}
