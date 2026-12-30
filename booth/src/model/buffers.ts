// A .gltf file is JSON, and its shapes are in "buffers". three's GLTFLoader reads those with fetch(), which the page's
// Content-Security-Policy blocks even when the bytes are inside the file (a data: address). So they are decoded here.

const EXPORT_GLB = 'Export a GLB instead: it keeps everything in one file.';

/** The bytes of one buffer that is written inside a .gltf file. Throws a message a student can act on. */
export function embeddedBuffer(uri: string): ArrayBuffer {
  if (!/^data:/i.test(uri)) {
    const name = uri.length > 60 ? `${uri.slice(0, 60)}…` : uri;
    throw new Error(`its shapes are in a separate file, "${name}". ${EXPORT_GLB}`);
  }
  const comma = uri.indexOf(',');
  try {
    if (comma < 0) throw new Error('no data');
    const body = uri.slice(comma + 1);
    const text = decodeURIComponent(body);
    const binary = /;base64$/i.test(uri.slice(0, comma)) ? atob(text) : text;
    return Uint8Array.from(binary, (c) => c.charCodeAt(0)).buffer;
  } catch {
    throw new Error(`the shapes in it are damaged. ${EXPORT_GLB}`);
  }
}
