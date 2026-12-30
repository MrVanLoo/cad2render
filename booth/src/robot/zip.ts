// Reads a zip in memory with the browser's own DecompressionStream, so the booth needs no zip library.
// Enough for what cad2ascope's page downloads, and for the same folder zipped by hand on a Mac or in
// Windows: stored and deflated files. No Zip64, no passwords.

/** What a zip may unpack to. A robot is 15 MB; this only stops a broken or hostile file from filling memory. */
export const UNZIP_LIMIT = 400e6;

export interface ZipEntry {
  readonly name: string;
  readonly size: number;
  /** The file's bytes. */
  read(): Promise<Uint8Array<ArrayBuffer>>;
}

const END = 0x06054b50;
const CENTRAL = 0x02014b50;
const LOCAL = 0x04034b50;

export function isZip(bytes: Uint8Array): boolean {
  return bytes[0] === 0x50 && bytes[1] === 0x4b && (bytes[2] === 3 || bytes[2] === 5);
}

/** The files in a zip, in its own order. Folders and the Mac's __MACOSX copies are left out. */
export function readZip(bytes: Uint8Array): ZipEntry[] {
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let end = bytes.length - 22;
  const stop = Math.max(0, end - 0xffff); // a zip comment can follow the end record
  while (end >= stop && v.getUint32(end, true) !== END) end--;
  if (end < stop) throw new Error('the zip is damaged or only partly downloaded');
  const count = v.getUint16(end + 10, true);
  let at = v.getUint32(end + 16, true);
  const out: ZipEntry[] = [];
  let total = 0;
  for (let i = 0; i < count; i++) {
    if (at + 46 > bytes.length || v.getUint32(at, true) !== CENTRAL) throw new Error('the zip is damaged');
    const flags = v.getUint16(at + 8, true);
    const method = v.getUint16(at + 10, true);
    const packed = v.getUint32(at + 20, true);
    const size = v.getUint32(at + 24, true);
    const nameLength = v.getUint16(at + 28, true);
    const start = v.getUint32(at + 42, true);
    const name = new TextDecoder().decode(bytes.subarray(at + 46, at + 46 + nameLength)).replaceAll('\\', '/');
    at += 46 + nameLength + v.getUint16(at + 30, true) + v.getUint16(at + 32, true);
    if (name.endsWith('/') || name.startsWith('__MACOSX/')) continue;
    total += size;
    if (total > UNZIP_LIMIT) throw new Error('the zip is too big to open here');
    out.push({
      name,
      size,
      async read() {
        if (flags & 1) throw new Error(`${name} has a password`);
        if (start + 30 > bytes.length || v.getUint32(start, true) !== LOCAL) throw new Error('the zip is damaged');
        const from = start + 30 + v.getUint16(start + 26, true) + v.getUint16(start + 28, true);
        const raw = bytes.slice(from, from + packed);
        if (raw.length !== packed) throw new Error('the zip is damaged');
        if (method === 0) return raw;
        if (method !== 8) throw new Error(`${name} is packed in a way the booth can't read`);
        return inflate(raw, size, name);
      },
    });
  }
  return out;
}

/** Stops as soon as there is more than the zip said, so a file can't unpack without end. */
async function inflate(raw: Uint8Array<ArrayBuffer>, size: number, name: string): Promise<Uint8Array<ArrayBuffer>> {
  const out = new Uint8Array(size);
  const reader = new Blob([raw]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader();
  let n = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    if (n + value.length > size) {
      void reader.cancel();
      throw new Error(`${name} is damaged`);
    }
    out.set(value, n);
    n += value.length;
  }
  if (n !== size) throw new Error(`${name} is damaged`);
  return out;
}
