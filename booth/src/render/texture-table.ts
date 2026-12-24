// The WebGPU tracer finds each texture map in a small table (AtlasTexture.textureInfo in
// three-gpu-pathtracer). The shader fixes that table's length when it compiles, and changing materials
// doesn't recompile it. A model with no wood compiled a table of one entry, so any wood picked later
// read that one entry: the wrong color, roughness and bumps. Padding the table to one length before the
// shader first compiles, and after every change, keeps the shader and the table in step.
import { Vector4 } from 'three';

/**
 * Entries in the texture table. More than every map the booth can use at once (7 wood textures with 3
 * maps each); texture-table.test.ts fails if the asset manifest outgrows it. An entry is 16 bytes.
 */
export const TEXTURE_TABLE_SIZE = 64;

/**
 * Pads the tracer's texture table to TEXTURE_TABLE_SIZE. Call it in the same task as anything that
 * rebuilds the table (new tracer, setScene, updateMaterials), before a frame can compile the shader.
 *
 * `textureInfo` isn't part of the library's typed API, so this throws when it isn't there: a library
 * update must not bring the wrong wood back quietly. It also throws when there are too many maps.
 */
export function padTextureTable(tracer: { readonly textureAtlas: object }): void {
  const table = (tracer.textureAtlas as { textureInfo?: unknown } | undefined)?.textureInfo;
  if (!Array.isArray(table) || table.length === 0) {
    throw new Error("three-gpu-pathtracer's texture table (textureAtlas.textureInfo) isn't where the booth expects it; see src/render/texture-table.ts");
  }
  if (table.length > TEXTURE_TABLE_SIZE) {
    throw new Error(`${table.length} texture maps, but the booth has room for ${TEXTURE_TABLE_SIZE}; raise TEXTURE_TABLE_SIZE`);
  }
  while (table.length < TEXTURE_TABLE_SIZE) table.push(new Vector4());
}
