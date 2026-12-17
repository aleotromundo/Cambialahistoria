import type { Accessor, Node, Primitive, Skin } from '@gltf-transform/core';
import { MathUtils, Quaternion, Vector3 } from 'three';

const FIT = {
  bodyWidth: 0.83,
  bodyDepth: 1.03,
  headScale: 0.78,
  headDepth: 0.96,
  headForward: 0.025,
  chestDepth: 0.058,
  chestBottom: 1.052,
  chestFull: 1.106,
  chestRelease: 1.17,
  chestTop: 1.234,
  chestSide: 0.012,
  chestFront: 0.067,
  limbWidth: 0.86,
  bootWidth: 0.79,
  jointFallback: 0.82,
  minimumSpan: 1e-5,
  influences: 4,
} as const;

interface JointRule {
  readonly target: string;
  readonly child: string | null;
  readonly width: number;
  readonly depth: number;
}

interface JointFit {
  readonly index: number;
  readonly origin: Vector3;
  readonly target: Vector3;
  readonly axis: Vector3;
  readonly turn: Quaternion;
  readonly length: number;
  readonly width: number;
  readonly depth: number;
}

function rule(target: string, child: string | null, width: number, depth: number = width): JointRule {
  return { target, child, width, depth };
}

function mageJoints(): ReadonlyMap<string, JointRule> {
  const body = (target: string, child: string | null): JointRule => rule(target, child, FIT.bodyWidth, FIT.bodyDepth);
  const joints: Map<string, JointRule> = new Map([
    ['root', body('DEF-spine', null)],
    ['pelvis', body('DEF-spine', 'spine_01')],
    ['spine_01', body('DEF-spine.001', 'spine_02')],
    ['spine_02', body('DEF-spine.002', 'spine_03')],
    ['spine_03', body('DEF-spine.003', 'neck_01')],
    ['neck_01', body('DEF-spine.004', 'Head')],
    ['Head', rule('DEF-spine.006', null, FIT.headScale, FIT.headDepth)],
  ]);
  for (const side of ['l', 'r']) {
    const upper: string = side.toUpperCase();
    const add = (name: string, target: string, child: string | null, width: number = FIT.limbWidth): void => {
      joints.set(`${name}_${side}`, rule(`DEF-${target}.${upper}`, child === null ? null : `${child}_${side}`, width));
    };
    add('clavicle', 'shoulder', 'upperarm');
    add('upperarm', 'upper_arm', 'lowerarm');
    add('lowerarm', 'forearm', 'hand');
    add('hand', 'hand', 'middle_01');
    add('thigh', 'thigh', 'calf');
    add('calf', 'shin', 'foot');
    add('foot', 'foot', 'ball', FIT.bootWidth);
    add('ball', 'toe', null, FIT.bootWidth);
    for (const finger of ['thumb', 'index', 'middle', 'ring', 'pinky']) {
      const target: string = finger === 'thumb' ? finger : `f_${finger}`;
      add(`${finger}_01`, `${target}.01`, `${finger}_02`);
      add(`${finger}_02`, `${target}.02`, `${finger}_03`);
      add(`${finger}_03`, `${target}.03`, null);
    }
  }
  return joints;
}

const JOINTS: ReadonlyMap<string, JointRule> = mageJoints();

function position(node: Node): Vector3 {
  return new Vector3().fromArray(node.getWorldTranslation());
}

function jointFits(source: Skin, destination: Skin): readonly (JointFit | null)[] {
  const first: Map<string, Node> = new Map(source.listJoints().map((node: Node): [string, Node] => [node.getName(), node]));
  const joints: readonly Node[] = destination.listJoints();
  const indices: Map<string, number> = new Map(joints.map((node: Node, index: number): [string, number] => [node.getName(), index]));
  return source.listJoints().map((node: Node): JointFit | null => {
    const name: string = node.getName();
    const sourceName: string = name.replace(/_04_leaf_([lr])$/, '_03_$1').replace(/^ball_leaf_/, 'ball_');
    const start: Node | undefined = first.get(sourceName);
    const rules: JointRule | undefined = JOINTS.get(sourceName);
    const index: number | undefined = rules === undefined ? undefined : indices.get(rules.target);
    const target: Node | undefined = index === undefined ? undefined : joints[index];
    if (start === undefined || rules === undefined || index === undefined || target === undefined) return null;
    const origin: Vector3 = position(start);
    if (name === 'root') origin.copy(position(first.get('pelvis') ?? start)).setY(0);
    const to: Vector3 = position(target);
    if (name === 'root') to.setY(0);
    if (name === 'Head') to.z += FIT.headForward;
    const next: Node | undefined = rules.child === null ? undefined : first.get(rules.child);
    const nextIndex: number | undefined = rules.child === null ? undefined : indices.get(JOINTS.get(rules.child)?.target ?? '');
    const nextTarget: Node | undefined = nextIndex === undefined ? undefined : joints[nextIndex];
    const axis: Vector3 = next === undefined ? new Vector3(0, 1, 0) : position(next).sub(origin);
    const directed: Vector3 = nextTarget === undefined ? axis.clone() : position(nextTarget).sub(to);
    const span: number = axis.length();
    const reach: number = directed.length();
    const measured: boolean = next !== undefined && nextTarget !== undefined && span > FIT.minimumSpan && reach > FIT.minimumSpan;
    if (span < FIT.minimumSpan) axis.set(0, 1, 0);
    axis.normalize();
    const length: number = measured ? reach / span : name === 'Head' ? FIT.headScale : FIT.jointFallback;
    const turn: Quaternion = measured ? new Quaternion().setFromUnitVectors(axis, directed.normalize()) : new Quaternion();
    return { index, origin, target: to, axis, turn, length, width: rules.width, depth: rules.depth };
  });
}

function placeVertex(out: Vector3, input: Vector3, fit: JointFit, point: boolean): Vector3 {
  out.copy(input);
  if (point) out.sub(fit.origin);
  const along: number = out.dot(fit.axis);
  if (point) {
    out.addScaledVector(fit.axis, -along).multiplyScalar(fit.width);
    out.z *= fit.depth / fit.width;
    return out.addScaledVector(fit.axis, along * fit.length).applyQuaternion(fit.turn).add(fit.target);
  }
  out.addScaledVector(fit.axis, -along).divideScalar(fit.width);
  out.z *= fit.width / fit.depth;
  return out.addScaledVector(fit.axis, along / fit.length).applyQuaternion(fit.turn);
}

function fitAttribute(attribute: Accessor, joints: Accessor, weights: Accessor, fits: readonly (JointFit | null)[], point: boolean): Float32Array {
  const output: Float32Array = new Float32Array(attribute.getCount() * 3);
  const input: Vector3 = new Vector3();
  const blended: Vector3 = new Vector3();
  const transformed: Vector3 = new Vector3();
  const bone: number[] = [];
  const share: number[] = [];
  const tuple: number[] = [];
  for (let index: number = 0; index < attribute.getCount(); index += 1) {
    input.fromArray(attribute.getElement(index, tuple));
    joints.getElement(index, bone);
    weights.getElement(index, share);
    blended.set(0, 0, 0);
    for (let slot: number = 0; slot < FIT.influences; slot += 1) {
      const fit: JointFit | null | undefined = fits[bone[slot] ?? 0];
      const weight: number = share[slot] ?? 0;
      if (weight > 0 && fit !== undefined && fit !== null) blended.addScaledVector(placeVertex(transformed, input, fit, point), weight);
    }
    if (!point) blended.normalize();
    blended.toArray(output, index * 3);
  }
  return output;
}

function clearChest(positions: Float32Array): void {
  for (let at: number = 0; at < positions.length; at += 3) {
    const y: number = positions[at + 1] ?? 0;
    const z: number = positions[at + 2] ?? 0;
    const height: number = MathUtils.smoothstep(y, FIT.chestBottom, FIT.chestFull) * (1 - MathUtils.smoothstep(y, FIT.chestRelease, FIT.chestTop));
    positions[at + 2] = z + height * MathUtils.smoothstep(z, FIT.chestSide, FIT.chestFront) * FIT.chestDepth;
  }
}

export function fitMagePrimitive(primitive: Primitive, source: Skin, destination: Skin, chest: boolean): void {
  const joints: Accessor | null = primitive.getAttribute('JOINTS_0');
  const weights: Accessor | null = primitive.getAttribute('WEIGHTS_0');
  const positions: Accessor | null = primitive.getAttribute('POSITION');
  const normals: Accessor | null = primitive.getAttribute('NORMAL');
  if (joints === null || weights === null || positions === null) throw new Error('Wearable has no skinned geometry');
  const fits: readonly (JointFit | null)[] = jointFits(source, destination);
  const fitted: Uint16Array = new Uint16Array(joints.getCount() * FIT.influences);
  const bone: number[] = [];
  const share: number[] = [];
  for (let index: number = 0; index < joints.getCount(); index += 1) {
    joints.getElement(index, bone);
    weights.getElement(index, share);
    for (let slot: number = 0; slot < FIT.influences; slot += 1) {
      const from: number = bone[slot] ?? 0;
      const fit: JointFit | null | undefined = fits[from];
      if (fit === undefined || fit === null) {
        if ((share[slot] ?? 0) > 0) throw new Error(`Unmapped clothing joint: ${source.listJoints()[from]?.getName() ?? String(from)}`);
      } else fitted[index * FIT.influences + slot] = fit.index;
    }
  }
  const placed: Float32Array = fitAttribute(positions, joints, weights, fits, true);
  if (chest) clearChest(placed);
  positions.setArray(placed);
  if (normals !== null) normals.setArray(fitAttribute(normals, joints, weights, fits, false)).setNormalized(false);
  primitive.setAttribute('TANGENT', null);
  joints.setArray(fitted);
}
