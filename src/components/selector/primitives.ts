import * as THREE from 'three';

export type PrimitiveKind = 'cube' | 'pencil' | 'reel' | 'mixer' | 'window' | 'braces';

const BY_SLUG: Record<string, PrimitiveKind> = {
  '3d': 'cube',
  ilustracion: 'pencil',
  motion: 'reel',
  vj: 'mixer',
  'diseno-web': 'window',
  'desarrollo-web': 'braces',
};

/** Themed stand-in object for a discipline. Unknown slugs get the cube. */
export function primitiveFor(slug: string): PrimitiveKind {
  return BY_SLUG[slug] ?? 'cube';
}

const mat = () => new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.5, metalness: 0.1, flatShading: true });

function mesh(g: THREE.BufferGeometry, x = 0, y = 0, z = 0): THREE.Mesh {
  const m = new THREE.Mesh(g, mat());
  m.position.set(x, y, z);
  return m;
}

/** Builds a small unit-scale object; caller owns disposal (see disposeObject). */
export function buildPrimitive(kind: PrimitiveKind): THREE.Object3D {
  const g = new THREE.Group();
  switch (kind) {
    case 'cube':
      g.add(mesh(new THREE.IcosahedronGeometry(1, 0)));
      break;
    case 'pencil': {
      const body = mesh(new THREE.CylinderGeometry(0.28, 0.28, 1.8, 6));
      const tip = mesh(new THREE.ConeGeometry(0.28, 0.6, 6), 0, -1.2, 0);
      tip.rotation.x = Math.PI;
      const cap = mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.2, 6), 0, 1.0, 0);
      g.add(body, tip, cap);
      g.rotation.z = Math.PI / 5;
      break;
    }
    case 'reel': {
      const disc = mesh(new THREE.CylinderGeometry(1, 1, 0.3, 24));
      disc.rotation.x = Math.PI / 2;
      g.add(disc);
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2;
        const hole = mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.36, 12), Math.cos(a) * 0.55, Math.sin(a) * 0.55, 0);
        hole.rotation.x = Math.PI / 2;
        (hole.material as THREE.MeshStandardMaterial).color.set(0x222222);
        g.add(hole);
      }
      break;
    }
    case 'mixer': {
      g.add(mesh(new THREE.BoxGeometry(2, 0.3, 1.4)));
      for (let i = 0; i < 4; i++) g.add(mesh(new THREE.BoxGeometry(0.12, 0.3, 0.3), -0.75 + i * 0.5, 0.25, 0.15));
      const knob = mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.15, 12), 0, 0.22, -0.4);
      g.add(knob);
      g.rotation.x = 0.5;
      break;
    }
    case 'window': {
      g.add(mesh(new THREE.BoxGeometry(2, 1.5, 0.12)));
      g.add(mesh(new THREE.BoxGeometry(2, 0.28, 0.2), 0, 0.64, 0));
      for (let i = 0; i < 3; i++) g.add(mesh(new THREE.SphereGeometry(0.06, 8, 8), -0.8 + i * 0.18, 0.64, 0.12));
      break;
    }
    case 'braces': {
      for (const s of [-1, 1]) {
        const c = new THREE.Group();
        c.add(mesh(new THREE.BoxGeometry(0.16, 1.0, 0.16), 0, 0, 0));
        const top = mesh(new THREE.BoxGeometry(0.5, 0.16, 0.16), s * 0.17, 0.5, 0);
        const bot = mesh(new THREE.BoxGeometry(0.5, 0.16, 0.16), s * 0.17, -0.5, 0);
        const mid = mesh(new THREE.BoxGeometry(0.3, 0.16, 0.16), -s * 0.17, 0, 0);
        c.add(top, bot, mid);
        c.position.x = s * 0.85;
        g.add(c);
      }
      break;
    }
  }
  return g;
}

/** Disposes geometries and materials of an object tree. */
export function disposeObject(o: THREE.Object3D): void {
  o.traverse((n) => {
    const m = n as THREE.Mesh;
    if (!m.isMesh) return;
    m.geometry?.dispose();
    const mats = Array.isArray(m.material) ? m.material : [m.material];
    mats.forEach((x) => x?.dispose());
  });
}
