// Onshape's robot export (URDF) writes one .gltf for each named part, but inside it every face is a node of its own,
// called mesh11616, mesh11617 and so on, with no word about which part it belongs to. Listed as they are, one pulley
// fills the Parts tab with 716 rows. The numbers change with every export, so they are no use for a saved setup either.
// Such a file gets one row for each color, as a robot from cad2ascope does.

export interface FacesJson {
  asset?: { generator?: string };
  nodes?: Array<{ name?: string; mesh?: number; children?: number[]; extensions?: Record<string, unknown> }>;
}

/** Whether a file's nodes are faces. In Onshape's other exports each part has a node that says so ("entity_type"). */
export function nodesAreFaces(json: FacesJson): boolean {
  const nodes = json.nodes ?? [];
  if (nodes.length === 0 || !/onshape/i.test(json.asset?.generator ?? '')) return false;
  return nodes.every((n) => n.mesh !== undefined && !n.children?.length && !n.extensions && /^mesh\d+$/.test(n.name ?? ''));
}

/** The row for a color. The name stays the same in every export of the part, so a saved setup still fits. */
export const faceRowName = (hex: string, seeThrough: boolean): string => `Color ${hex}${seeThrough ? ', see-through' : ''}`;
