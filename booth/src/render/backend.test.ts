import { BoxGeometry, Color, DataTexture, Mesh, MeshPhysicalMaterial, PerspectiveCamera, Scene, type Material, type WebGLRenderer } from 'three';
import { describe, expect, it, vi } from 'vitest';
import { WebGLBackend } from './backend';
import { withoutNegativePow } from './shader-pow';

/** Stands in for the GPU: every property and call works and does nothing. */
vi.mock('three', async (original) => {
  const three = await original<typeof import('three')>();
  class FakeRenderer {
    constructor() {
      const real = { getContextAttributes: () => ({}), compileAsync: () => Promise.resolve(), getRenderTarget: () => null, getClearAlpha: () => 0, extensions: { get: () => ({}) } };
      return new Proxy(real, { get: (t, k) => (k in t ? (t as Record<PropertyKey, unknown>)[k] : () => undefined) }) as unknown as FakeRenderer;
    }
  }
  return { ...three, WebGLRenderer: FakeRenderer as unknown as typeof WebGLRenderer };
});

/** Where the library keeps what its shader reads: each vertex's material number, and the packed materials. */
interface Internals {
  _generator: { geometry: { attributes: { materialIndex: { array: ArrayLike<number> } } }; bvh: unknown };
  _pathTracer: { material: { fragmentShader: string; materials: { image: { data: Float32Array } }; textures: { depth?: number } } };
}
const FLOATS_PER_MATERIAL = 47 * 4;
const FLOATS_BEFORE_MAP = 3;

function setup(materials: Material[]) {
  const backend = new WebGLBackend({} as HTMLCanvasElement);
  const tracer = (backend as unknown as { tracer: Internals }).tracer;
  const scene = new Scene();
  const meshes = materials.map((m) => new Mesh(new BoxGeometry(), m));
  // The library orders meshes by uuid. Fixed ones keep the parts below in order.
  meshes.forEach((m, i) => (m.uuid = `part-${i}`));
  scene.add(...meshes);
  const perPart = 24; // vertices in a box
  const packed = (part: number): Float32Array => {
    const at = tracer._generator.geometry.attributes.materialIndex.array[part * perPart]! * FLOATS_PER_MATERIAL;
    return tracer._pathTracer.material.materials.image.data.slice(at, at + FLOATS_PER_MATERIAL);
  };
  return {
    backend,
    meshes,
    load: () => backend.setScene(scene, new PerspectiveCamera()),
    bvh: () => tracer._generator.bvh,
    /** The color the shader will use for each part. */
    colors: () => meshes.map((_, i) => new Color().fromArray(packed(i)).getHexString()),
    hasMap: () => meshes.map((_, i) => packed(i)[FLOATS_BEFORE_MAP]! >= 0),
  };
}
const paint = (color: number, map: DataTexture | null = null): MeshPhysicalMaterial => new MeshPhysicalMaterial({ color, map });

describe('the WebGL fallback', () => {
  it('uses the material a part has now, when it got another material object', () => {
    const t = setup([paint(0xff0000), paint(0x00ff00)]);
    t.load();
    expect(t.colors()).toEqual(['ff0000', '00ff00']);
    t.meshes[0]!.material = paint(0x0000ff);
    t.backend.updateMaterials();
    expect(t.colors()).toEqual(['0000ff', '00ff00']);
  });

  it('tells apart parts that shared one material when the model loaded', () => {
    const shared = paint(0xff0000);
    const t = setup([shared, shared, paint(0x00ff00)]);
    t.load();
    t.meshes[1]!.material = paint(0x0000ff);
    t.backend.updateMaterials();
    expect(t.colors()).toEqual(['ff0000', '0000ff', '00ff00']);
  });

  it('takes maps on and off, and keeps the BVH', () => {
    const t = setup([paint(0xff0000), paint(0x00ff00)]);
    t.load();
    const bvh = t.bvh();
    t.meshes[1]!.material = paint(0xffffff, new DataTexture(new Uint8Array(4), 1, 1));
    t.backend.updateMaterials();
    expect(t.hasMap()).toEqual([false, true]);
    t.meshes[1]!.material = paint(0x00ff00);
    t.backend.updateMaterials();
    expect(t.hasMap()).toEqual([false, false]);
    expect(t.bvh()).toBe(bvh);
  });

  it('does nothing before a model is set', () => {
    expect(() => setup([paint(0)]).backend.updateMaterials()).not.toThrow();
  });

  it('squares the index-of-refraction ratio without pow(), which is NaN for a negative number on some GPUs', () => {
    const backend = new WebGLBackend({} as HTMLCanvasElement);
    const shader = (backend as unknown as { tracer: Internals }).tracer._pathTracer.material.fragmentShader;
    const f0 = /float iorRatioToF0\( float eta \) \{([^}]*)\}/.exec(shader)?.[1];
    expect(f0).toContain('return r * r;');
    expect(f0).not.toContain('pow');
    expect(() => withoutNegativePow(shader)).toThrow(/isn't what the booth expects/); // as after a library update
  });
});
