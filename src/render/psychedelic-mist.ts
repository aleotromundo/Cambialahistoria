import { AdditiveBlending, BufferGeometry, Color, Float32BufferAttribute, Group, IcosahedronGeometry, Mesh, MeshStandardMaterial, OctahedronGeometry, Points, PointsMaterial } from 'three';

const MIST = {
  anchorX: 80,
  anchorZ: 80,
  particleCount: 88,
  particleRadius: 23,
  particleHeight: 7,
  particleSize: 0.7,
  particleOpacity: 0.28,
  objectCount: 7,
  objectBaseHeight: 1.6,
} as const;

interface MistObject {
  readonly mesh: Mesh;
  readonly radius: number;
  readonly height: number;
  readonly speed: number;
  readonly phase: number;
}

export interface PsychedelicMist {
  readonly object: Group;
  setVisible(visible: boolean): void;
  update(time: number): void;
}

function hueColor(hue: number): Color {
  return new Color().setHSL(hue - Math.floor(hue), 0.82, 0.58);
}

export function createPsychedelicMist(): PsychedelicMist {
  const object: Group = new Group();
  object.visible = false;
  const particleGeometry: BufferGeometry = new BufferGeometry();
  const positions: number[] = [];
  const colors: number[] = [];
  for (let index = 0; index < MIST.particleCount; index += 1) {
    const angle: number = index * 2.399963229728653;
    const radius: number = 4 + (index % 11) * (MIST.particleRadius - 4) / 10;
    positions.push(MIST.anchorX + Math.cos(angle) * radius, 0.4 + (index % 9) * MIST.particleHeight / 8, MIST.anchorZ + Math.sin(angle) * radius);
    const color: Color = hueColor(index / MIST.particleCount + 0.04);
    colors.push(color.r, color.g, color.b);
  }
  particleGeometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  particleGeometry.setAttribute('color', new Float32BufferAttribute(colors, 3));
  const particles: Points = new Points(particleGeometry, new PointsMaterial({ size: MIST.particleSize, vertexColors: true, transparent: true, opacity: MIST.particleOpacity, depthWrite: false, blending: AdditiveBlending, fog: true, sizeAttenuation: true }));
  object.add(particles);

  const objects: MistObject[] = [];
  for (let index = 0; index < MIST.objectCount; index += 1) {
    const hue: number = index / MIST.objectCount;
    const material: MeshStandardMaterial = new MeshStandardMaterial({ color: hueColor(hue), emissive: hueColor(hue + 0.08), emissiveIntensity: 2.2, roughness: 0.28, metalness: 0.22, transparent: true, opacity: 0.78 });
    const geometry: IcosahedronGeometry | OctahedronGeometry = index % 2 === 0 ? new IcosahedronGeometry(0.72, 1) : new OctahedronGeometry(0.82, 1);
    const mesh: Mesh = new Mesh(geometry, material);
    const mistObject: MistObject = { mesh, radius: 7 + index * 1.6, height: MIST.objectBaseHeight + (index % 4) * 0.7, speed: 0.16 + index * 0.025, phase: index * 0.9 };
    objects.push(mistObject);
    object.add(mesh);
  }

  return {
    object,
    setVisible(visible: boolean): void {
      object.visible = visible;
    },
    update(time: number): void {
      const position = particles.geometry.getAttribute('position');
      for (let index = 0; index < MIST.particleCount; index += 1) {
        const angle: number = index * 2.399963229728653 + time * (0.035 + (index % 5) * 0.006);
        const radius: number = 4 + (index % 11) * (MIST.particleRadius - 4) / 10;
        position.setX(index, MIST.anchorX + Math.cos(angle) * radius);
        position.setY(index, 0.4 + (index % 9) * MIST.particleHeight / 8 + Math.sin(time * 0.24 + index) * 0.45);
        position.setZ(index, MIST.anchorZ + Math.sin(angle) * radius);
      }
      position.needsUpdate = true;
      for (const mistObject of objects) {
        const angle: number = time * mistObject.speed + mistObject.phase;
        mistObject.mesh.position.set(MIST.anchorX + Math.cos(angle) * mistObject.radius, mistObject.height + Math.sin(time * 0.8 + mistObject.phase) * 0.55, MIST.anchorZ + Math.sin(angle) * mistObject.radius);
        mistObject.mesh.rotation.set(time * 0.45 + mistObject.phase, time * 0.7 + mistObject.phase, time * 0.3);
        const pulse: number = 1 + Math.sin(time * 1.1 + mistObject.phase) * 0.12;
        mistObject.mesh.scale.setScalar(pulse);
      }
    },
  };
}
