import type { Accessor, Document, Primitive, Skin } from '@gltf-transform/core';

interface Corner {
  readonly attributes: ReadonlyMap<string, number[]>;
}

const SKIN_SLOTS: number = 4;

function attribute(source: Primitive, name: string): Accessor {
  const found: Accessor | null = source.getAttribute(name);
  if (found === null) throw new Error(`Mage top is missing ${name}`);
  return found;
}

function hemCorner(a: Corner, b: Corner, y: number): Corner {
  const ay: number = a.attributes.get('POSITION')?.[1] ?? 0;
  const by: number = b.attributes.get('POSITION')?.[1] ?? 0;
  const blend: number = (y - ay) / (by - ay);
  const values: Map<string, number[]> = new Map();
  for (const [name, left] of a.attributes) {
    const right: readonly number[] = b.attributes.get(name) ?? [];
    if (name === 'JOINTS_0' || name === 'WEIGHTS_0') continue;
    values.set(name, left.map((value: number, index: number): number => value + ((right[index] ?? value) - value) * blend));
  }
  const byJoint: Map<number, number> = new Map();
  for (const [corner, weight] of [[a, 1 - blend], [b, blend]] as const) {
    const joints: readonly number[] = corner.attributes.get('JOINTS_0') ?? [];
    const weights: readonly number[] = corner.attributes.get('WEIGHTS_0') ?? [];
    for (let slot: number = 0; slot < SKIN_SLOTS; slot += 1) {
      const joint: number = joints[slot] ?? 0;
      byJoint.set(joint, (byJoint.get(joint) ?? 0) + (weights[slot] ?? 0) * weight);
    }
  }
  const sorted: [number, number][] = [...byJoint].toSorted((aPair: [number, number], bPair: [number, number]): number => bPair[1] - aPair[1]).slice(0, SKIN_SLOTS);
  const sum: number = sorted.reduce((total: number, [, weight]: [number, number]): number => total + weight, 0);
  values.set('JOINTS_0', Array.from({ length: SKIN_SLOTS }, (_: unknown, at: number): number => sorted[at]?.[0] ?? 0));
  values.set('WEIGHTS_0', Array.from({ length: SKIN_SLOTS }, (_: unknown, at: number): number => (sorted[at]?.[1] ?? 0) / sum));
  return { attributes: values };
}

export function trimMageTop(document: Document, source: Primitive, indices: readonly number[], skin: Skin, y: number): Primitive {
  const output: Primitive = document.createPrimitive().setMaterial(source.getMaterial());
  const semantics: readonly string[] = source.listSemantics().filter((name: string): boolean => name !== 'TANGENT');
  const vertices: Corner[] = [];
  const triangles: number[] = [];
  const joints = skin.listJoints();
  const waist: number = joints.findIndex((joint): boolean => joint.getName() === 'DEF-spine.001');
  if (waist < 0) throw new Error('Mage top is missing its waist joint');
  const cornerAt = (index: number): Corner => ({
    attributes: new Map(semantics.map((name: string): [string, number[]] => {
      const values: number[] = attribute(source, name).getElement(index, []);
      if (name !== 'JOINTS_0') return [name, values];
      return [name, values.map((joint: number): number => joints[joint]?.getName().startsWith('DEF-skirt_back_chain_') === true ? waist : joint)];
    })),
  });
  const corners: Map<number, Corner> = new Map();
  const indexOf: Map<Corner, number> = new Map();
  const cut: Map<string, Corner> = new Map();
  const original = (id: number): Corner => {
    const corner: Corner = corners.get(id) ?? cornerAt(id);
    corners.set(id, corner);
    return corner;
  };
  const vertex = (corner: Corner): number => {
    const found: number | undefined = indexOf.get(corner);
    if (found !== undefined) return found;
    const index: number = vertices.push(corner) - 1;
    indexOf.set(corner, index);
    return index;
  };
  for (let start: number = 0; start < indices.length; start += 3) {
    const polygon: number[] = [];
    for (let edge: number = 0; edge < 3; edge += 1) {
      const from: number = indices[start + edge] ?? 0;
      const to: number = indices[start + ((edge + 1) % 3)] ?? 0;
      const a: Corner = original(from);
      const b: Corner = original(to);
      const aInside: boolean = (a.attributes.get('POSITION')?.[1] ?? 0) >= y;
      const bInside: boolean = (b.attributes.get('POSITION')?.[1] ?? 0) >= y;
      if (aInside) polygon.push(vertex(a));
      if (aInside === bInside) continue;
      const key: string = `${Math.min(from, to)}|${Math.max(from, to)}`;
      const intersection: Corner = cut.get(key) ?? hemCorner(a, b, y);
      cut.set(key, intersection);
      polygon.push(vertex(intersection));
    }
    for (let index: number = 2; index < polygon.length; index += 1) {
      triangles.push(polygon[0] ?? 0, polygon[index - 1] ?? 0, polygon[index] ?? 0);
    }
  }
  for (const name of semantics) {
    const values: number[] = vertices.flatMap((corner: Corner): number[] => corner.attributes.get(name) ?? []);
    const typed: Float32Array | Uint16Array = name === 'JOINTS_0' ? Uint16Array.from(values) : Float32Array.from(values);
    output.setAttribute(name, document.createAccessor().setType(attribute(source, name).getType()).setArray(typed));
  }
  return output.setIndices(document.createAccessor().setType('SCALAR').setArray(Uint16Array.from(triangles)));
}
