import { BoxGeometry, DataTexture, Mesh, MeshPhysicalMaterial, PerspectiveCamera, Scene } from 'three';
import { WebGPUPathTracer } from 'three-gpu-pathtracer/webgpu';
import type { WebGPURenderer } from 'three/webgpu';
import { describe, expect, it } from 'vitest';
import manifest from '../../../shared/assets/manifest.json';
import { padTextureTable, TEXTURE_TABLE_SIZE } from './texture-table';

/** Stands in for the GPU: every property and call works and does nothing. The table is plain JavaScript. */
function fakeRenderer(): WebGPURenderer {
  const backend = { isWebGPUBackend: true, device: { limits: { maxTextureDimension2D: 8192 } } };
  return new Proxy({ backend, initialized: false } as object, {
    get: (t, k) => (k in t ? (t as Record<PropertyKey, unknown>)[k] : () => undefined),
  }) as unknown as WebGPURenderer;
}

const table = (pt: WebGPUPathTracer): unknown[] => (pt.textureAtlas as unknown as { textureInfo: unknown[] }).textureInfo;
const map = (): DataTexture => new DataTexture(new Uint8Array(4), 1, 1);

/** The real tracer with one part that has no maps, as a model without wood loads. */
function tracer(): { pt: WebGPUPathTracer; mesh: Mesh; scene: Scene; camera: PerspectiveCamera } {
  const pt = new WebGPUPathTracer(fakeRenderer());
  const mesh = new Mesh(new BoxGeometry(), new MeshPhysicalMaterial());
  const scene = new Scene().add(mesh);
  const camera = new PerspectiveCamera();
  return { pt, mesh, scene, camera };
}

describe('the tracer texture table', () => {
  it('has the same length from the empty tracer through picking and dropping maps', () => {
    const { pt, mesh, scene, camera } = tracer();
    padTextureTable(pt);
    expect(table(pt)).toHaveLength(TEXTURE_TABLE_SIZE);

    pt.setScene(scene, camera);
    expect(table(pt)).toHaveLength(1); // the library's own length, which the shader used to keep
    padTextureTable(pt);
    const compiledFrom = table(pt);
    expect(compiledFrom).toHaveLength(TEXTURE_TABLE_SIZE);

    mesh.material = new MeshPhysicalMaterial({ map: map(), roughnessMap: map(), normalMap: map() });
    pt.updateMaterials();
    padTextureTable(pt);
    expect(table(pt)).toBe(compiledFrom); // the shader holds on to this array
    expect(table(pt)).toHaveLength(TEXTURE_TABLE_SIZE);

    mesh.material = new MeshPhysicalMaterial();
    pt.updateMaterials();
    padTextureTable(pt);
    expect(table(pt)).toHaveLength(TEXTURE_TABLE_SIZE);
  });

  it('has room for every map in the asset manifest', () => {
    const maps = (manifest.assets as Array<{ kind: string; maps?: Record<string, string> }>).filter((a) => a.kind === 'texture').reduce((n, a) => n + Object.keys(a.maps ?? {}).length, 0);
    expect(maps).toBeGreaterThan(0);
    expect(maps).toBeLessThanOrEqual(TEXTURE_TABLE_SIZE);
  });

  it('says so when there are too many maps, or the library moved the table', () => {
    const full = { textureAtlas: { textureInfo: Array.from({ length: TEXTURE_TABLE_SIZE + 1 }) } };
    expect(() => padTextureTable(full)).toThrow(/raise TEXTURE_TABLE_SIZE/);
    expect(() => padTextureTable({ textureAtlas: { renamed: [] } })).toThrow(/isn't where the booth expects it/);
  });
});
