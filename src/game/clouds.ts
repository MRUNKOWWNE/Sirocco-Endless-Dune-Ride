import * as THREE from 'three';
import type { WeatherMode } from './types';

export interface CloudSystemRig {
  group: THREE.Group;
  clouds: Array<{
    mesh: THREE.Mesh;
    baseX: number;
    baseY: number;
    baseZ: number;
    scale: number;
    driftSpeed: number;
  }>;
}

export function createCloudSystem(scene: THREE.Scene): CloudSystemRig {
  const group = new THREE.Group();
  group.name = 'CloudSystem';
  scene.add(group);

  const clouds: CloudSystemRig['clouds'] = [];
  const cloudGeo = new THREE.SphereGeometry(1, 7, 7);

  // Create multi-layered soft cloud clusters along the horizon
  const count = 10;
  for (let i = 0; i < count; i++) {
    const cloudCluster = new THREE.Group();
    const clusterParts = 3 + Math.floor(Math.random() * 3);
    
    const mat = new THREE.MeshStandardMaterial({
      color: 0xfaf4ea,
      roughness: 0.95,
      metalness: 0.05,
      transparent: true,
      opacity: 0.65,
      flatShading: true,
    });

    for (let p = 0; p < clusterParts; p++) {
      const mesh = new THREE.Mesh(cloudGeo, mat);
      const sx = (Math.random() - 0.5) * 14;
      const sy = (Math.random() - 0.5) * 3;
      const sz = (Math.random() - 0.5) * 6;
      const scale = 8 + Math.random() * 12;
      mesh.position.set(sx, sy, sz);
      mesh.scale.set(scale, scale * 0.45, scale * 0.8);
      cloudCluster.add(mesh);
    }

    const angle = (i / count) * Math.PI * 2 + Math.random() * 0.4;
    const radius = 180 + Math.random() * 90;
    const x = Math.cos(angle) * radius;
    const z = Math.sin(angle) * radius - 100;
    const y = 45 + Math.random() * 35;

    cloudCluster.position.set(x, y, z);
    group.add(cloudCluster);

    clouds.push({
      mesh: cloudCluster as unknown as THREE.Mesh,
      baseX: x,
      baseY: y,
      baseZ: z,
      scale: 1 + Math.random() * 0.6,
      driftSpeed: 1.2 + Math.random() * 1.5,
    });
  }

  return { group, clouds };
}

export function updateCloudSystem(
  rig: CloudSystemRig,
  dt: number,
  weather: WeatherMode,
  riderZ: number
): void {
  // Weather speed & density modifiers
  let speedMultiplier = 1.0;
  let targetColor = 0xfaf4ea;
  let targetOpacity = 0.65;

  if (weather === 'sandstorm') {
    speedMultiplier = 3.2;
    targetColor = 0xd2a373; // Amber dust storm clouds
    targetOpacity = 0.85;
  } else if (weather === 'monsoon') {
    speedMultiplier = 2.2;
    targetColor = 0x93a1a8; // Heavy grey storm clouds
    targetOpacity = 0.78;
  } else if (weather === 'starlight') {
    speedMultiplier = 0.6;
    targetColor = 0x8293b0; // Nocturnal indigo cloud wisps
    targetOpacity = 0.45;
  } else {
    speedMultiplier = 1.0;
    targetColor = 0xfaf4ea;
    targetOpacity = 0.62;
  }

  rig.clouds.forEach((c) => {
    c.mesh.position.x -= c.driftSpeed * speedMultiplier * dt * 2.5;

    // Wrap around horizon if drifted too far left
    if (c.mesh.position.x < riderZ - 320) {
      c.mesh.position.x += 640;
    }

    // Update material properties smoothly
    c.mesh.traverse((child) => {
      if (child instanceof THREE.Mesh && child.material instanceof THREE.MeshStandardMaterial) {
        child.material.color.lerp(new THREE.Color(targetColor), 0.05);
        child.material.opacity = THREE.MathUtils.lerp(child.material.opacity, targetOpacity, 0.05);
      }
    });
  });
}
