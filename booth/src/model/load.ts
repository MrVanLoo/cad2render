// Loads a GLB the student picked: parse with three's GLTFLoader (no network: the bytes come from
// a File), run the (stub) merger and normalizer, resolve every primitive, and group primitives
// into parts.
import { Box3, Mesh, TextureLoader, type BufferGeometry, type Object3D } from 'three';
import { GLTFLoader, type GLTF, type GLTFParser } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { threeBoxToPreset, type Box3Like, type Vec3 } from '../framing/framing';
import { mergePrimitivesPerPart } from '../glb/merge';
import { normalize, PROVISIONAL_RULES, type NormalizeResult } from '../glb/normalize';
import type { UpAxis } from '../glb/up-axis';
import { preloadWoodTextures } from '../materials/wood';
import { LIBRARY } from '../generated/materials';
import type { Robot } from '../robot/load';
import { partColor, resolve } from '../resolver/resolve';
import { rgbHex } from '../materials/library';
import { applyWoodCoords } from '../uv/wood-geometry';
import { embeddedBuffer } from './buffers';
import { faceRowName, nodesAreFaces, type FacesJson } from './faces';
import { partKey, type PartInfo, type PrimitiveInfo } from './parts';

export interface LoadedModel {
  readonly root: Object3D;
  /** One three.js mesh per GLB primitive; PrimitiveInfo.index points in here. */
  readonly meshes: readonly Mesh[];
  readonly parts: readonly PartInfo[];
  readonly triangles: number;
  /** Bounding box in the presets frame (Z up). */
  readonly box: Box3Like;
  readonly normalize: NormalizeResult;
  /** A robot from cad2ascope (robot/load.ts), whose mechanisms Motion can move. */
  readonly robot?: Robot;
}

interface GltfJson extends FacesJson {
  meshes?: Array<{ primitives?: Array<{ material?: number }> }>;
  materials?: Array<{ pbrMetallicRoughness?: { baseColorFactor?: number[] } }>;
}

/**
 * GLTFLoader decodes embedded images with fetch() on a blob: URL in Chrome, which the page's
 * connect-src 'none' blocks. An <img> load (img-src blob:) is allowed, so always use TextureLoader.
 */
function noFetchTextures(parser: GLTFParser): { name: string } {
  parser.textureLoader = new TextureLoader(parser.options.manager);
  return { name: 'renderkit_no_fetch_textures' };
}

/** A .gltf file's shapes can't go through fetch() either (see buffers.ts). A GLB's have no address and load as usual. */
function noFetchBuffers(parser: GLTFParser): { name: string } {
  const usual = parser.loadBuffer.bind(parser);
  parser.loadBuffer = async (index) => {
    const uri = (parser.json as { buffers: Array<{ uri?: string }> }).buffers[index]?.uri;
    return uri === undefined ? usual(index) : embeddedBuffer(uri);
  };
  return { name: 'renderkit_no_fetch_buffers' };
}

function parseGlb(bytes: Uint8Array): Promise<GLTF> {
  const loader = new GLTFLoader().register(noFetchTextures).register(noFetchBuffers);
  const buf = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
  return new Promise((ok, fail) => {
    loader.parse(buf, '', ok, (e) => fail(e instanceof Error ? e : new Error(String((e as { message?: unknown }).message ?? e))));
  });
}

function triangleCount(g: BufferGeometry): number {
  const n = g.index ? g.index.count : (g.getAttribute('position')?.count ?? 0);
  return Math.floor(n / 3);
}

function vec(v: { x: number; y: number; z: number }): Vec3 {
  return [v.x, v.y, v.z];
}

/** One parsed GLB, already placed under the model's root. `prefix` goes before its part names. */
export interface ModelFile {
  readonly gltf: GLTF;
  readonly prefix: string;
}

export { parseGlb };

/**
 * `up` is the student's up-axis override. Changing it means loading again: part boxes, hash keys,
 * and wood coordinates are all measured in the turned frame, as the render queue measures them.
 */
export async function loadGlb(input: Uint8Array, up: UpAxis = 'auto'): Promise<LoadedModel> {
  const gltf = await parseGlb(await mergePrimitivesPerPart(input));
  return buildModel(gltf.scene, [{ gltf, prefix: '' }], up);
}

/** Turns `root` upright, puts it on the floor, and works out its parts and their materials. */
export async function buildModel(root: Object3D, files: readonly ModelFile[], up: UpAxis): Promise<LoadedModel> {
  const norm = normalize(root, PROVISIONAL_RULES, up);

  const meshes: Mesh[] = [];
  const fileOf = new Map<Mesh, ModelFile>();
  for (const file of files) {
    file.gltf.scene.traverse((o) => {
      if (!(o instanceof Mesh)) return;
      meshes.push(o);
      fileOf.set(o, file);
    });
  }

  interface Group {
    node: Object3D | null;
    name: string;
    prims: PrimitiveInfo[];
    box: Box3;
  }
  const groups = new Map<Object3D | Mesh | string, Group>();
  const faceFiles = new Set(files.filter((f) => nodesAreFaces(f.gltf.parser.json as GltfJson)));

  meshes.forEach((mesh, index) => {
    const file = fileOf.get(mesh)!;
    const { gltf, prefix } = file;
    const json = gltf.parser.json as GltfJson;
    const assoc = gltf.parser.associations;
    // The part is the nearest object (the mesh itself or an ancestor) that is a glTF node.
    let node: Object3D | null = mesh;
    while (node && assoc.get(node)?.nodes === undefined) node = node.parent;
    const nodeIndex = node ? assoc.get(node)?.nodes : undefined;
    const own = nodeIndex !== undefined ? (json.nodes?.[nodeIndex]?.name ?? '') : mesh.name;
    const name = own === '' ? own : prefix + own;

    const ref = assoc.get(mesh);
    const matIndex = ref?.meshes !== undefined && ref.primitives !== undefined ? json.meshes?.[ref.meshes]?.primitives?.[ref.primitives]?.material : undefined;
    const bcf = (matIndex !== undefined ? json.materials?.[matIndex]?.pbrMetallicRoughness?.baseColorFactor : undefined) ?? [1, 1, 1, 1];
    const resolution = resolve({ baseColorFactor: bcf });
    const triangles = triangleCount(mesh.geometry);

    const color = partColor(bcf, LIBRARY.paletteRules.colorEncoding);
    const clear = (bcf[3] ?? 1) < 1;
    const row = faceFiles.has(file) ? faceRowName(rgbHex(color), clear) : null;
    const groupKey = row === null ? (node ?? mesh) : `${files.indexOf(file)} ${row}`;
    let g = groups.get(groupKey);
    if (!g) {
      g = { node, name: row === null ? name : prefix + row, prims: [], box: new Box3() };
      groups.set(groupKey, g);
    }
    g.prims.push({ index, baseColorFactor: bcf, partColor: color, resolution, triangles });
    g.box.union(new Box3().setFromObject(mesh, true));
  });

  const parts: PartInfo[] = [...groups.values()].map((g) => {
    const box = threeBoxToPreset({ min: vec(g.box.min), max: vec(g.box.max) });
    const triangles = g.prims.reduce((n, p) => n + p.triangles, 0);
    return { key: partKey(g.name, box, triangles), name: g.name, triangles, bbox: box, primitives: g.prims };
  });

  // Wood coordinates for every part, so any part can be switched to a wood family later
  // (shared/materials/WOOD.md), and the embedded wood maps decoded before materials are built.
  for (const part of parts) applyWoodCoords(part.primitives.map((p) => meshes[p.index]!), part.key);
  await preloadWoodTextures();

  return {
    root,
    meshes,
    parts,
    triangles: parts.reduce((n, p) => n + p.triangles, 0),
    box: threeBoxToPreset({ min: vec(norm.box.min), max: vec(norm.box.max) }),
    normalize: norm,
  };
}
