// For tests only: builds a small zip. `size` lies about how big the files are when unpacked.
export function makeZip(files: Readonly<Record<string, string | Uint8Array>>, pack?: (b: Uint8Array) => Uint8Array, size?: number): Uint8Array {
  const local: Uint8Array[] = [];
  const central: Uint8Array[] = [];
  let at = 0;
  for (const [name, body] of Object.entries(files)) {
    const raw = typeof body === 'string' ? new TextEncoder().encode(body) : body;
    const data = pack ? pack(raw) : raw;
    const n = new TextEncoder().encode(name);
    const head = (signature: number, length: number, offset: number): Uint8Array => {
      const h = new Uint8Array(length + n.length);
      const v = new DataView(h.buffer);
      v.setUint32(0, signature, true);
      v.setUint16(offset + 4, pack ? 8 : 0, true); // how it is packed
      v.setUint32(offset + 14, data.length, true);
      v.setUint32(offset + 18, size ?? raw.length, true);
      v.setUint16(offset + 22, n.length, true);
      h.set(n, length);
      return h;
    };
    const l = head(0x04034b50, 30, 4);
    const c = head(0x02014b50, 46, 6);
    new DataView(c.buffer).setUint32(42, at, true);
    local.push(l, data);
    central.push(c);
    at += l.length + data.length;
  }
  const end = new Uint8Array(22);
  const v = new DataView(end.buffer);
  v.setUint32(0, 0x06054b50, true);
  v.setUint16(8, central.length, true);
  v.setUint16(10, central.length, true);
  v.setUint32(12, central.reduce((s, c) => s + c.length, 0), true);
  v.setUint32(16, at, true);
  const parts = [...local, ...central, end];
  const out = new Uint8Array(parts.reduce((s, p) => s + p.length, 0));
  let o = 0;
  for (const p of parts) {
    out.set(p, o);
    o += p.length;
  }
  return out;
}
