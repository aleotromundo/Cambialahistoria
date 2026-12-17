import type { IUniform, Object3D } from 'three';
import { AdditiveBlending, BufferAttribute, BufferGeometry, Color, CylinderGeometry, DoubleSide, Group, Mesh, PointLight, Points, ShaderMaterial, Vector3 } from 'three';
import { areaOf } from '../../sim/world/areas.ts';
import type { AreaState, World } from '../../sim/world/types.ts';
import type { GroundLight } from './ground-light.ts';
import { createGroundLight, GROUND_LIGHT } from './ground-light.ts';
import type { BurstOptions } from './particles.ts';
import { floorUp } from './terrain-lift.ts';

export const FIRE_AURA = {
  reach: 0.45,
  fill: 0.24,
  band: 0.72,
  bandWidth: 0.16,
  wobble: 0.018,
  hollow: 0.68,
  grain: 0.10,
  glow: 0.34,
  veilRadius: 0.96,
  veilTopScale: 1.05,
  veilHeight: 1.45,
  veilLift: 0.08,
  veilSegments: 48,
  veilStrength: 0.18,
  motes: 56,
  moteInner: 0.38,
  moteOuter: 1.02,
  moteRise: 2.15,
  moteRiseRate: 0.30,
  moteSpin: 0.55,
  moteSize: 0.28,
  motePointScale: 540,
  moteGlow: 3.1,
  moteFlickerRate: 3.4,
  moteFlickerDepth: 0.32,
  breathRate: 0.48,
  breathDepth: 0.10,
  fadeRate: 4.0,
  goneBelow: 0.004,
  hotTint: 0xffd584,
  rimTint: 0xff6b1c,
  lightIntensity: 24,
  lightHeight: 1.55,
  lightRange: 10,
  lightDecay: 1.6,
  fadeOut: 0.3,
  onsetSparks: 18,
  onsetRingShare: 0.46,
  onsetRingTime: 0.45,
  onsetLight: 34,
} as const;

function glsl(value: number): string {
  return Number.isInteger(value) ? `${value}.0` : `${value}`;
}

export const FIRE_AURA_VEIL_VERTEX: string = `
varying vec2 vUv;
varying vec3 vNormal;
varying vec3 vViewDir;
void main() {
  vUv = uv;
  vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
  vNormal = normalize(normalMatrix * normal);
  vViewDir = normalize(-mvPosition.xyz);
  gl_Position = projectionMatrix * mvPosition;
}
`;

export const FIRE_AURA_VEIL_FRAGMENT: string = `
uniform vec3 uColor;
uniform vec3 uHot;
uniform float uTime;
uniform float uStrength;
varying vec2 vUv;
varying vec3 vNormal;
varying vec3 vViewDir;
void main() {
  float riseIn = smoothstep(0.06, 0.34, vUv.y);
  float riseOut = 1.0 - smoothstep(0.36, 0.98, vUv.y);
  float band = riseIn * riseOut;
  float ndv = clamp(abs(dot(normalize(vNormal), normalize(vViewDir))), 0.0, 1.0);
  float graze = clamp(1.0 - ndv, 0.0, 1.0);
  float rim = 0.18 + 0.82 * pow(graze, 1.7);
  float swirlA = 0.5 + 0.5 * sin(vUv.x * 18.8495 - uTime * 1.65 + vUv.y * 4.2);
  float swirlB = 0.5 + 0.5 * sin(vUv.x * 31.4159 + uTime * 1.15 - vUv.y * 6.0);
  float silk = 0.62 + 0.24 * swirlA + 0.14 * swirlB;
  float alpha = band * rim * silk * uStrength * ${glsl(FIRE_AURA.veilStrength)};
  vec3 tone = mix(uHot, uColor, smoothstep(0.08, 0.72, vUv.y));
  gl_FragColor = vec4(tone * alpha, alpha);
}
`;

export const FIRE_AURA_MOTE_VERTEX: string = `
attribute vec4 seed;
uniform float uTime;
uniform vec3 uCentre;
uniform float uRadius;
uniform float uScale;
uniform float uStrength;
varying float vAlpha;
varying float vRise;
void main() {
  float rise = fract(seed.y + uTime * ${glsl(FIRE_AURA.moteRiseRate)} * (0.65 + seed.w * 0.7));
  float turn = seed.x * 6.2832 + uTime * ${glsl(FIRE_AURA.moteSpin)} * (0.55 + seed.w * 0.7);
  float reach = uRadius * mix(${glsl(FIRE_AURA.moteInner)}, ${glsl(FIRE_AURA.moteOuter)}, seed.z) * (1.0 - rise * 0.22);
  vec3 at = uCentre + vec3(cos(turn) * reach, 0.08 + rise * ${glsl(FIRE_AURA.moteRise)}, sin(turn) * reach);
  float life = smoothstep(0.0, 0.16, rise) * (1.0 - smoothstep(0.55, 1.0, rise));
  vAlpha = life * uStrength * (${glsl(1 - FIRE_AURA.moteFlickerDepth)} + ${glsl(FIRE_AURA.moteFlickerDepth)} * sin(uTime * ${glsl(FIRE_AURA.moteFlickerRate)} * (0.75 + seed.w) + seed.x * 28.0));
  vRise = rise;
  vec4 view = modelViewMatrix * vec4(at, 1.0);
  gl_PointSize = ${glsl(FIRE_AURA.moteSize)} * (0.65 + seed.w * 0.75) * uScale / max(0.1, -view.z);
  gl_Position = projectionMatrix * view;
}
`;

export const FIRE_AURA_MOTE_FRAGMENT: string = `
uniform vec3 uColor;
uniform vec3 uHot;
varying float vAlpha;
varying float vRise;
void main() {
  float dist = length(gl_PointCoord - vec2(0.5));
  float core = 1.0 - smoothstep(0.0, 0.5, dist);
  vec3 tone = mix(uHot, uColor, smoothstep(0.0, 0.75, vRise));
  float glow = core * core * vAlpha;
  gl_FragColor = vec4(tone * ${glsl(FIRE_AURA.moteGlow)} * glow, glow);
}
`;

export function isFireAura(area: AreaState): boolean {
  const delivery = areaOf(area.skill);
  return delivery !== null && delivery.aura !== null && area.skill.vfx.style === 'fire';
}

export function fireAuraBreath(time: number): number {
  return 1 - FIRE_AURA.breathDepth * (0.5 + 0.5 * Math.sin(time * FIRE_AURA.breathRate * Math.PI * 2));
}

export interface FireAura {
  readonly group: Group;
  readonly strength: number;
  setTarget(level: number): void;
  moveTo(x: number, z: number): void;
  update(dt: number, time: number): void;
  dispose(): void;
}

interface VeilUniforms {
  readonly [name: string]: IUniform<Color | number>;
  readonly uColor: IUniform<Color>;
  readonly uHot: IUniform<Color>;
  readonly uTime: IUniform<number>;
  readonly uStrength: IUniform<number>;
}

interface MoteUniforms {
  readonly [name: string]: IUniform<Color | Vector3 | number>;
  readonly uColor: IUniform<Color>;
  readonly uHot: IUniform<Color>;
  readonly uTime: IUniform<number>;
  readonly uCentre: IUniform<Vector3>;
  readonly uRadius: IUniform<number>;
  readonly uScale: IUniform<number>;
  readonly uStrength: IUniform<number>;
}

function createVeil(visualRadius: number, color: Color): { readonly mesh: Mesh<CylinderGeometry, ShaderMaterial>; readonly uniforms: VeilUniforms } {
  const baseRadius: number = visualRadius * FIRE_AURA.veilRadius;
  const geometry: CylinderGeometry = new CylinderGeometry(baseRadius * FIRE_AURA.veilTopScale, baseRadius, FIRE_AURA.veilHeight, FIRE_AURA.veilSegments, 1, true);
  geometry.translate(0, FIRE_AURA.veilHeight * 0.5, 0);
  const uniforms: VeilUniforms = {
    uColor: { value: color.clone() },
    uHot: { value: new Color(FIRE_AURA.hotTint) },
    uTime: { value: 0 },
    uStrength: { value: 0 },
  };
  const material: ShaderMaterial = new ShaderMaterial({
    vertexShader: FIRE_AURA_VEIL_VERTEX,
    fragmentShader: FIRE_AURA_VEIL_FRAGMENT,
    uniforms,
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
    side: DoubleSide,
  });
  const mesh: Mesh<CylinderGeometry, ShaderMaterial> = new Mesh(geometry, material);
  mesh.renderOrder = 6;
  mesh.frustumCulled = false;
  return { mesh, uniforms };
}

function createMotes(visualRadius: number, color: Color, random: () => number): { readonly points: Points<BufferGeometry, ShaderMaterial>; readonly uniforms: MoteUniforms } {
  const geometry: BufferGeometry = new BufferGeometry();
  const seeds: Float32Array = new Float32Array(FIRE_AURA.motes * 4);
  for (let index: number = 0; index < seeds.length; index += 1) seeds[index] = random();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(FIRE_AURA.motes * 3), 3));
  geometry.setAttribute('seed', new BufferAttribute(seeds, 4));
  const uniforms: MoteUniforms = {
    uColor: { value: color.clone() },
    uHot: { value: new Color(FIRE_AURA.hotTint) },
    uTime: { value: 0 },
    uCentre: { value: new Vector3() },
    uRadius: { value: visualRadius },
    uScale: { value: FIRE_AURA.motePointScale },
    uStrength: { value: 0 },
  };
  const material: ShaderMaterial = new ShaderMaterial({
    vertexShader: FIRE_AURA_MOTE_VERTEX,
    fragmentShader: FIRE_AURA_MOTE_FRAGMENT,
    uniforms,
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
  });
  const points: Points<BufferGeometry, ShaderMaterial> = new Points(geometry, material);
  points.frustumCulled = false;
  points.renderOrder = 9;
  return { points, uniforms };
}

export function createFireAura(radius: number, color: Color, random: () => number = Math.random): FireAura {
  const visualRadius: number = radius * FIRE_AURA.reach;
  const ringTone: Color = color.clone().lerp(new Color(FIRE_AURA.rimTint), 0.5);
  const ground: GroundLight = createGroundLight(
    ringTone,
    { kind: 'round', radius: visualRadius, inner: 0, arc: Math.PI * 2 },
    { fill: FIRE_AURA.fill, band: FIRE_AURA.band, width: visualRadius * FIRE_AURA.bandWidth, wobble: visualRadius * FIRE_AURA.wobble, hollow: FIRE_AURA.hollow, grain: FIRE_AURA.grain },
  );
  const veil = createVeil(visualRadius, ringTone);
  const motes = createMotes(visualRadius, ringTone, random);
  const group: Group = new Group();
  group.add(ground.mesh, veil.mesh, motes.points);
  let target: number = 1;
  let level: number = 0;
  let atX: number = 0;
  let atZ: number = 0;

  return {
    group,
    get strength(): number {
      return level;
    },
    setTarget(next: number): void {
      target = Math.max(0, Math.min(1, next));
    },
    moveTo(x: number, z: number): void {
      atX = x;
      atZ = z;
      const base: number = floorUp(x, 0, z);
      ground.mesh.position.set(x, base + GROUND_LIGHT.height, z);
      veil.mesh.position.set(x, base + FIRE_AURA.veilLift, z);
      motes.uniforms.uCentre.value.set(x, base, z);
    },
    update(dt: number, time: number): void {
      level += (target - level) * Math.min(1, dt * FIRE_AURA.fadeRate);
      if (target === 0 && level < FIRE_AURA.goneBelow) level = 0;
      const pulse: number = level * fireAuraBreath(time);
      ground.show(FIRE_AURA.glow * pulse);
      ground.step(dt, time);
      veil.uniforms.uTime.value = time;
      veil.uniforms.uStrength.value = pulse;
      motes.uniforms.uTime.value = time;
      motes.uniforms.uStrength.value = level;
      motes.uniforms.uCentre.value.set(atX, floorUp(atX, 0, atZ), atZ);
    },
    dispose(): void {
      ground.dispose();
      veil.mesh.geometry.dispose();
      veil.mesh.material.dispose();
      motes.points.geometry.dispose();
      motes.points.material.dispose();
      group.removeFromParent();
    },
  };
}

export function fireAuraKeeper(color: Color): Mesh<CylinderGeometry, ShaderMaterial> {
  return createVeil(1, color).mesh;
}

export interface FireAuraKit {
  readonly addObject: (object: Object3D) => void;
  readonly ring: (x: number, z: number, radius: number, color: Color, duration: number) => void;
  readonly spray: (x: number, y: number, z: number, color: Color, count: number, overrides: Partial<BurstOptions>) => void;
  readonly flashLight: (x: number, y: number, z: number, color: Color, intensity: number) => void;
}

export interface FireAuraSet {
  start(area: AreaState, color: Color): boolean;
  drop(id: number): boolean;
  update(dt: number, world: World): void;
  clear(): void;
}

interface ActiveFireAura {
  readonly aura: FireAura;
  readonly color: Color;
}

export function createFireAuraSet(kit: FireAuraKit): FireAuraSet {
  const active: Map<number, ActiveFireAura> = new Map<number, ActiveFireAura>();
  const fading: FireAura[] = [];
  const glow: PointLight = new PointLight(0xff9a3a, 0, FIRE_AURA.lightRange, FIRE_AURA.lightDecay);
  kit.addObject(glow);

  const release = (id: number): boolean => {
    const entry: ActiveFireAura | undefined = active.get(id);
    if (entry === undefined) return false;
    entry.aura.setTarget(0);
    fading.push(entry.aura);
    active.delete(id);
    return true;
  };

  return {
    start(area: AreaState, color: Color): boolean {
      const delivery = areaOf(area.skill);
      if (delivery === null || !isFireAura(area)) return false;
      const aura: FireAura = createFireAura(delivery.radius, color);
      aura.moveTo(area.pos.x, area.pos.z);
      kit.addObject(aura.group);
      kit.ring(area.pos.x, area.pos.z, delivery.radius * FIRE_AURA.onsetRingShare, color, FIRE_AURA.onsetRingTime);
      kit.spray(area.pos.x, 0.3, area.pos.z, color, FIRE_AURA.onsetSparks, { speed: { min: 1.2, max: 3.4 }, lift: { min: 1.2, max: 3.2 }, life: { min: 0.4, max: 0.85 }, size: { min: 0.16, max: 0.36 }, gravity: -0.9, drag: 1.5, jitter: 0.3 });
      kit.flashLight(area.pos.x, FIRE_AURA.lightHeight, area.pos.z, color, FIRE_AURA.onsetLight);
      active.set(area.id, { aura, color });
      return true;
    },
    drop(id: number): boolean {
      return release(id);
    },
    update(dt: number, world: World): void {
      let lead: { readonly x: number; readonly z: number; readonly color: Color; readonly strength: number } | null = null;
      for (const area of world.areas) {
        const entry: ActiveFireAura | undefined = active.get(area.id);
        if (entry === undefined) continue;
        entry.aura.setTarget(area.timeLeft > FIRE_AURA.fadeOut ? 1 : 0);
        entry.aura.moveTo(area.pos.x, area.pos.z);
        entry.aura.update(dt, world.time);
        if (lead === null || entry.aura.strength > lead.strength) lead = { x: area.pos.x, z: area.pos.z, color: entry.color, strength: entry.aura.strength };
      }
      for (const id of active.keys()) if (!world.areas.some((area: AreaState): boolean => area.id === id)) release(id);
      for (let index: number = fading.length - 1; index >= 0; index -= 1) {
        const gone: FireAura | undefined = fading[index];
        if (gone === undefined) continue;
        gone.update(dt, world.time);
        if (gone.strength < FIRE_AURA.goneBelow) {
          gone.dispose();
          fading.splice(index, 1);
        }
      }
      if (lead === null) glow.intensity = 0;
      else {
        glow.color.copy(lead.color);
        glow.position.set(lead.x, floorUp(lead.x, FIRE_AURA.lightHeight, lead.z), lead.z);
        glow.intensity = FIRE_AURA.lightIntensity * lead.strength;
      }
    },
    clear(): void {
      for (const entry of active.values()) entry.aura.dispose();
      active.clear();
      for (const gone of fading.splice(0, fading.length)) gone.dispose();
      glow.intensity = 0;
    },
  };
}
