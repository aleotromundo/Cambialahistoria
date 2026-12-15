import type { IUniform, Object3D } from 'three';
import { AdditiveBlending, BufferAttribute, BufferGeometry, Color, Points, ShaderMaterial, Vector3 } from 'three';
import type { BossPresence } from '../../sim/content/types.ts';
import { heroOf } from '../../sim/hero.ts';
import type { World } from '../../sim/world/types.ts';
import type { GroundLight } from './ground-light.ts';
import { createGroundLight } from './ground-light.ts';
import { floorUp } from './terrain-lift.ts';

export const HERO_AURA = {
  fill: 0.8,
  width: 0.95,
  wobble: 0.45,
  height: 0.05,
  breathRate: 0.55,
  breathDepth: 0.18,
  motes: 40,
  inner: 0.35,
  outer: 0.8,
  rise: 2.3,
  riseRate: 0.32,
  spin: 0.45,
  size: 0.2,
  pointScale: 520,
  moteGlow: 3.2,
  fadeRate: 3,
  flickerRate: 3.1,
  flickerDepth: 0.4,
} as const;

export interface HeroAura {
  update(dt: number, time: number, world: World): void;
}

export function auraOf(world: World): BossPresence | null {
  return heroOf(world.content, world.player.hero).aura;
}

export function breath(time: number): number {
  return 1 - HERO_AURA.breathDepth * (0.5 + 0.5 * Math.sin(time * HERO_AURA.breathRate * Math.PI * 2));
}

function glsl(value: number): string {
  return Number.isInteger(value) ? `${value}.0` : `${value}`;
}

const VERTEX: string = `
attribute vec4 seed;
uniform float uTime;
uniform vec3 uCentre;
uniform float uScale;
uniform float uStrength;
varying float vAlpha;
void main() {
  float rise = fract(seed.y + uTime * ${glsl(HERO_AURA.riseRate)} * (0.6 + seed.w * 0.8));
  float turn = seed.x * 6.2832 + uTime * ${glsl(HERO_AURA.spin)} * (seed.w - 0.4);
  float reach = mix(${glsl(HERO_AURA.inner)}, ${glsl(HERO_AURA.outer)}, seed.z) * (1.0 - rise * 0.35);
  vec3 at = uCentre + vec3(cos(turn) * reach, rise * ${glsl(HERO_AURA.rise)}, sin(turn) * reach);
  float life = smoothstep(0.0, 0.15, rise) * (1.0 - smoothstep(0.5, 1.0, rise));
  vAlpha = life * uStrength * (${glsl(1 - HERO_AURA.flickerDepth)} + ${glsl(HERO_AURA.flickerDepth)} * sin(uTime * ${glsl(HERO_AURA.flickerRate)} * (0.7 + seed.w) + seed.x * 30.0));
  vec4 view = modelViewMatrix * vec4(at, 1.0);
  gl_PointSize = ${glsl(HERO_AURA.size)} * (0.6 + seed.w * 0.8) * uScale / max(0.1, -view.z);
  gl_Position = projectionMatrix * view;
}
`;

const FRAGMENT: string = `
uniform vec3 uColor;
varying float vAlpha;
void main() {
  float falloff = 1.0 - smoothstep(0.0, 0.5, length(gl_PointCoord - vec2(0.5)));
  gl_FragColor = vec4(uColor * ${glsl(HERO_AURA.moteGlow)} * falloff * vAlpha, falloff * vAlpha);
}
`;

interface Motes {
  readonly points: Points;
  readonly color: IUniform<Color>;
  readonly centre: IUniform<Vector3>;
  readonly time: IUniform<number>;
  readonly strength: IUniform<number>;
}

function createMotes(random: () => number): Motes {
  const geometry: BufferGeometry = new BufferGeometry();
  const seeds: Float32Array = new Float32Array(HERO_AURA.motes * 4);
  for (let index: number = 0; index < seeds.length; index += 1) seeds[index] = random();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(HERO_AURA.motes * 3), 3));
  geometry.setAttribute('seed', new BufferAttribute(seeds, 4));
  const color: IUniform<Color> = { value: new Color() };
  const centre: IUniform<Vector3> = { value: new Vector3() };
  const time: IUniform<number> = { value: 0 };
  const strength: IUniform<number> = { value: 0 };
  const material: ShaderMaterial = new ShaderMaterial({
    vertexShader: VERTEX,
    fragmentShader: FRAGMENT,
    uniforms: { uTime: time, uCentre: centre, uScale: { value: HERO_AURA.pointScale }, uStrength: strength, uColor: color },
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
  });
  const points: Points = new Points(geometry, material);
  points.frustumCulled = false;
  points.renderOrder = 9;
  return { points, color, centre, time, strength };
}

export function createHeroAura(parent: Object3D, random: () => number = Math.random): HeroAura {
  let light: GroundLight | null = null;
  let worn: BossPresence | null = null;
  let level: number = 0;
  const motes: Motes = createMotes(random);
  parent.add(motes.points);
  return {
    update(dt: number, time: number, world: World): void {
      const aura: BossPresence | null = auraOf(world);
      if (aura !== worn) {
        const was: BossPresence | null = worn;
        worn = aura;
        if (aura !== null) {
          const color: Color = new Color(aura.color);
          motes.color.value.copy(color);
          if (light !== null && was !== null && was.radius === aura.radius) light.tint(color);
          else {
            const strength: number = light?.strength ?? 0;
            light?.dispose();
            light = createGroundLight(color, { kind: 'round', radius: aura.radius, inner: 0, arc: Math.PI * 2 }, { fill: HERO_AURA.fill, band: 0, width: HERO_AURA.width, wobble: HERO_AURA.wobble });
            light.setNow(strength);
            parent.add(light.mesh);
          }
        }
      }
      const shown: boolean = aura !== null && world.player.alive;
      level += ((shown ? 1 : 0) - level) * Math.min(1, dt * HERO_AURA.fadeRate);
      const { x, z } = world.player.pos;
      motes.time.value = time;
      motes.strength.value = level;
      motes.centre.value.set(x, floorUp(x, 0, z), z);
      if (light === null) return;
      light.mesh.position.set(x, floorUp(x, HERO_AURA.height, z), z);
      light.show(shown && aura !== null ? aura.glow * breath(time) : 0);
      light.step(dt, time);
    },
  };
}
