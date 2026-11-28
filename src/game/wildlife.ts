import * as THREE from 'three';
import { sampleRidge, trackToWorld } from './spline';

export interface FalconAgent {
  mesh: THREE.Group;
  seed: number;
  radius: number;
  altitude: number;
  orbitSpeed: number;
}

export interface LizardAgent {
  mesh: THREE.Group;
  s: number;
  u: number;
  activeTimer: number;
  side: number;
}

export interface WildlifeSystem {
  group: THREE.Group;
  falcons: FalconAgent[];
  lizards: LizardAgent[];
}

/**
 * Creates distant soaring falcons and ground lizards.
 */
export function createWildlifeSystem(): WildlifeSystem {
  const group = new THREE.Group();
  const falcons: FalconAgent[] = [];
  const lizards: LizardAgent[] = [];

  // 1. Distant soaring falcons
  for (let i = 0; i < 2; i++) {
    const falconGroup = new THREE.Group();
    const bodyMat = new THREE.MeshStandardMaterial({
      color: 0x3b2b24,
      roughness: 0.8,
      flatShading: true,
    });
    const wingGeo = new THREE.ConeGeometry(0.12, 1.4, 3);
    wingGeo.rotateZ(Math.PI / 2);

    const leftWing = new THREE.Mesh(wingGeo, bodyMat);
    leftWing.position.set(-0.7, 0, 0);
    falconGroup.add(leftWing);

    const rightWing = new THREE.Mesh(wingGeo, bodyMat);
    rightWing.position.set(0.7, 0, 0);
    falconGroup.add(rightWing);

    falconGroup.scale.setScalar(0.85);
    group.add(falconGroup);

    falcons.push({
      mesh: falconGroup,
      seed: i * 3.14,
      radius: 38 + i * 22,
      altitude: 26 + i * 14,
      orbitSpeed: 0.32 + i * 0.08,
    });
  }

  // 2. Ground lizards darting across dune ridges
  for (let i = 0; i < 3; i++) {
    const lizardGroup = new THREE.Group();
    const lizardMat = new THREE.MeshStandardMaterial({
      color: 0x8c6d53,
      roughness: 0.75,
      flatShading: true,
    });
    const bodyGeo = new THREE.CapsuleGeometry(0.08, 0.32, 4, 8);
    bodyGeo.rotateX(Math.PI / 2);
    const body = new THREE.Mesh(bodyGeo, lizardMat);
    lizardGroup.add(body);

    lizardGroup.visible = false;
    group.add(lizardGroup);

    lizards.push({
      mesh: lizardGroup,
      s: 50 + i * 90,
      u: (i % 2 === 0 ? 1 : -1) * (4.8 + Math.random() * 2),
      activeTimer: 0,
      side: i % 2 === 0 ? 1 : -1,
    });
  }

  return { group, falcons, lizards };
}

export function updateWildlifeSystem(
  system: WildlifeSystem,
  riderS: number,
  riderWorld: THREE.Vector3,
  dt: number,
  elapsed: number
): void {
  for (let i = 0; i < system.falcons.length; i++) {
    const f = system.falcons[i];
    const angle = elapsed * f.orbitSpeed + f.seed;
    const cx = riderWorld.x + Math.cos(angle) * f.radius;
    const cz = riderWorld.z + Math.sin(angle) * f.radius - 22;
    const cy = riderWorld.y + f.altitude + Math.sin(elapsed * 1.4 + f.seed) * 4.0;
    f.mesh.position.set(cx, cy, cz);

    f.mesh.rotation.y = -angle;
    f.mesh.rotation.z = Math.cos(elapsed * 4.5 + f.seed) * 0.32;
  }

  for (let i = 0; i < system.lizards.length; i++) {
    const l = system.lizards[i];
    if (l.s < riderS - 18) {
      l.s = riderS + 65 + Math.random() * 55;
      l.u = (Math.random() > 0.5 ? 1 : -1) * (5.2 + Math.random() * 2.5);
      l.activeTimer = 4.5 + Math.random() * 6.0;
    }

    if (Math.abs(riderS - l.s) < 60) {
      l.activeTimer -= dt;
      if (l.activeTimer > 0) {
        const sample = sampleRidge(l.s);
        const worldPos = trackToWorld(l.s, l.u + Math.sin(elapsed * 7) * 0.4);
        l.mesh.position.set(worldPos.x, worldPos.y + 0.05, worldPos.z);
        l.mesh.visible = true;
        l.mesh.rotation.y = Math.atan2(sample.dx, 1);
      } else {
        l.mesh.visible = false;
      }
    } else {
      l.mesh.visible = false;
    }
  }
}
