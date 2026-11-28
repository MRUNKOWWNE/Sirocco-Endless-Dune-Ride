import * as THREE from 'three';

export interface RiderRig {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  scarfSegments: THREE.Mesh[];
  scarfMaterial: THREE.MeshStandardMaterial;
  boardMaterial: THREE.MeshStandardMaterial;
  contactShadow: THREE.Mesh;
}

export function createSandBumpTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, size, size);

  // Subtle wind-blown desert ripples
  for (let y = 0; y < size; y++) {
    const ripple = Math.sin((y / size) * Math.PI * 16) * 18;
    for (let x = 0; x < size; x += 4) {
      const grain = (Math.sin(x * 0.37 + y * 0.19) * 0.5 + 0.5) * 12;
      const v = Math.max(0, Math.min(255, Math.round(128 + ripple + grain - 6)));
      ctx.fillStyle = `rgb(${v},${v},${v})`;
      ctx.fillRect(x, y, 4, 1);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(6, 24);
  tex.anisotropy = Math.min(8, maxAnisotropy);
  return tex;
}

export function createContactShadowTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(
    size / 2,
    size / 2,
    size * 0.08,
    size / 2,
    size / 2,
    size * 0.48
  );
  grad.addColorStop(0, 'rgba(35, 22, 16, 0.55)');
  grad.addColorStop(0.55, 'rgba(35, 22, 16, 0.22)');
  grad.addColorStop(1, 'rgba(35, 22, 16, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Composite 9-part sandboarder rig pivoted at bottom-center (board base y = 0).
 */
export function createRiderModel(): RiderRig {
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  // 1. Sculpted beveled sandboard (ExtrudeGeometry)
  const boardShape = new THREE.Shape();
  boardShape.moveTo(-0.24, -0.82);
  boardShape.quadraticCurveTo(0, -1.04, 0.24, -0.82);
  boardShape.lineTo(0.27, 0.82);
  boardShape.quadraticCurveTo(0, 1.06, -0.27, 0.82);
  boardShape.closePath();

  const boardGeo = new THREE.ExtrudeGeometry(boardShape, {
    depth: 0.05,
    bevelEnabled: true,
    bevelThickness: 0.025,
    bevelSize: 0.02,
    bevelSegments: 2,
  });
  boardGeo.rotateX(Math.PI / 2);
  boardGeo.translate(0, 0.06, 0);

  const boardMaterial = new THREE.MeshStandardMaterial({
    color: 0x262936,
    roughness: 0.28,
    metalness: 0.35,
  });
  const boardMesh = new THREE.Mesh(boardGeo, boardMaterial);
  boardMesh.castShadow = true;
  bodyGroup.add(boardMesh);

  // 2. Gold trim rail along board nose
  const trimGeo = new THREE.BoxGeometry(0.18, 0.03, 0.35);
  const trimMat = new THREE.MeshStandardMaterial({
    color: 0xe8a856,
    roughness: 0.24,
    metalness: 0.72,
  });
  const trimMesh = new THREE.Mesh(trimGeo, trimMat);
  trimMesh.position.set(0, 0.075, 0.52);
  bodyGroup.add(trimMesh);

  // 3. Boots & bindings (2 parts)
  const bootMat = new THREE.MeshStandardMaterial({
    color: 0x3a2d28,
    roughness: 0.85,
    metalness: 0.05,
  });
  const bootGeo = new THREE.BoxGeometry(0.16, 0.18, 0.24);
  const frontBoot = new THREE.Mesh(bootGeo, bootMat);
  frontBoot.position.set(0.03, 0.16, 0.34);
  frontBoot.rotation.y = 0.28;
  bodyGroup.add(frontBoot);

  const backBoot = new THREE.Mesh(bootGeo, bootMat);
  backBoot.position.set(-0.03, 0.16, -0.32);
  backBoot.rotation.y = 0.22;
  bodyGroup.add(backBoot);

  // 4. Rider legs (2 parts)
  const trouserMat = new THREE.MeshStandardMaterial({
    color: 0x273545,
    roughness: 0.82,
    metalness: 0.04,
  });
  const legGeo = new THREE.CylinderGeometry(0.075, 0.085, 0.44, 6);
  const frontLeg = new THREE.Mesh(legGeo, trouserMat);
  frontLeg.position.set(0.03, 0.41, 0.24);
  frontLeg.rotation.x = -0.25;
  bodyGroup.add(frontLeg);

  const backLeg = new THREE.Mesh(legGeo, trouserMat);
  backLeg.position.set(-0.03, 0.41, -0.22);
  backLeg.rotation.x = 0.28;
  bodyGroup.add(backLeg);

  // 5. Desert nomad poncho / torso (LatheGeometry silhouette)
  const ponchoPoints = [
    new THREE.Vector2(0.32, 0),
    new THREE.Vector2(0.28, 0.22),
    new THREE.Vector2(0.2, 0.48),
    new THREE.Vector2(0.14, 0.62),
    new THREE.Vector2(0.0, 0.65),
  ];
  const ponchoGeo = new THREE.LatheGeometry(ponchoPoints, 8);
  const ponchoMat = new THREE.MeshStandardMaterial({
    color: 0x233447,
    roughness: 0.78,
    metalness: 0.06,
    flatShading: true,
  });
  const ponchoMesh = new THREE.Mesh(ponchoGeo, ponchoMat);
  ponchoMesh.position.set(0, 0.56, 0);
  ponchoMesh.castShadow = true;
  bodyGroup.add(ponchoMesh);

  // 6. Hooded head & desert visor
  const headGeo = new THREE.DodecahedronGeometry(0.16, 0);
  const headMat = new THREE.MeshStandardMaterial({
    color: 0xd94b54, // iconic crimson desert hood accent
    roughness: 0.72,
    metalness: 0.05,
    flatShading: true,
  });
  const headMesh = new THREE.Mesh(headGeo, headMat);
  headMesh.position.set(0, 1.32, 0.06);
  headMesh.castShadow = true;
  bodyGroup.add(headMesh);

  // 7. Goggles visor (glossy accent)
  const visorGeo = new THREE.BoxGeometry(0.21, 0.075, 0.14);
  const visorMat = new THREE.MeshStandardMaterial({
    color: 0xf4c76b,
    roughness: 0.18,
    metalness: 0.65,
    emissive: 0x3b2608,
    emissiveIntensity: 0.35,
  });
  const visorMesh = new THREE.Mesh(visorGeo, visorMat);
  visorMesh.position.set(0, 1.33, 0.14);
  bodyGroup.add(visorMesh);

  // 8. Flowing multi-segment scarf trailing uphill behind the rider (-Z)
  const scarfMaterial = new THREE.MeshStandardMaterial({
    color: 0xe84a5f,
    roughness: 0.58,
    metalness: 0.08,
    emissive: 0xe84a5f,
    emissiveIntensity: 0.18,
    side: THREE.DoubleSide,
  });

  const scarfSegments: THREE.Mesh[] = [];
  const segGeo = new THREE.BoxGeometry(0.16, 0.04, 0.38);
  for (let i = 0; i < 6; i++) {
    const seg = new THREE.Mesh(segGeo, scarfMaterial);
    seg.position.set(0, 1.22 - i * 0.02, -0.22 - i * 0.34);
    seg.scale.set(1 - i * 0.08, 1, 1);
    root.add(seg);
    scarfSegments.push(seg);
  }

  // 9. Grounded contact shadow disc
  const shadowGeo = new THREE.PlaneGeometry(1.85, 2.35);
  shadowGeo.rotateX(-Math.PI / 2);
  const shadowMat = new THREE.MeshBasicMaterial({
    map: createContactShadowTexture(),
    transparent: true,
    depthWrite: false,
    opacity: 0.55,
  });
  const contactShadow = new THREE.Mesh(shadowGeo, shadowMat);
  contactShadow.position.set(0, 0.02, 0);
  root.add(contactShadow);

  return {
    root,
    bodyGroup,
    scarfSegments,
    scarfMaterial,
    boardMaterial,
    contactShadow,
  };
}

/**
 * 4-part composite faceted sandstone boulder (bottom-center pivot y = 0).
 */
export function createBoulderGroup(variant: number): THREE.Group {
  const group = new THREE.Group();

  const rockMat = new THREE.MeshStandardMaterial({
    color: variant === 0 ? 0x7b6a63 : variant === 1 ? 0x8a7060 : 0x6b605c,
    roughness: 0.9,
    metalness: 0.04,
    flatShading: true,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: 0xb8967d,
    roughness: 0.65,
    metalness: 0.08,
    flatShading: true,
  });

  // Primary monolithic facet
  const mainGeo = new THREE.DodecahedronGeometry(1.05, 0);
  const mainMesh = new THREE.Mesh(mainGeo, rockMat);
  mainMesh.scale.set(1.0, 1.45, 0.88);
  mainMesh.position.set(0, 0.92, 0);
  mainMesh.rotation.set(0.2 * variant, 0.7 * variant, 0.15);
  mainMesh.castShadow = true;
  mainMesh.receiveShadow = true;
  group.add(mainMesh);

  // Secondary shoulder slab
  const sideGeo = new THREE.DodecahedronGeometry(0.62, 0);
  const sideMesh = new THREE.Mesh(sideGeo, accentMat);
  sideMesh.scale.set(1.1, 0.85, 0.9);
  sideMesh.position.set(variant % 2 === 0 ? 0.65 : -0.65, 0.42, 0.22);
  sideMesh.rotation.set(0.4, 0.9, 0.2);
  sideMesh.castShadow = true;
  sideMesh.receiveShadow = true;
  group.add(sideMesh);

  // Grounding rubble plinth
  const baseGeo = new THREE.CylinderGeometry(0.85, 1.25, 0.35, 6);
  const baseMesh = new THREE.Mesh(baseGeo, rockMat);
  baseMesh.position.set(0, 0.14, 0);
  baseMesh.receiveShadow = true;
  group.add(baseMesh);

  return group;
}

/**
 * 5-part stylized low-poly desert cypress/juniper/cactus flora matching screenshot silhouette.
 */
export function createFloraGroup(variant: number): THREE.Group {
  const group = new THREE.Group();

  const trunkMat = new THREE.MeshStandardMaterial({
    color: 0x5c4638,
    roughness: 0.92,
    metalness: 0.02,
    flatShading: true,
  });
  const foliageMat = new THREE.MeshStandardMaterial({
    color: variant === 2 ? 0x3b7a6c : 0x2f685e,
    roughness: 0.68,
    metalness: 0.05,
    flatShading: true,
  });

  // Root collar
  const rootGeo = new THREE.CylinderGeometry(0.16, 0.26, 0.35, 5);
  const rootMesh = new THREE.Mesh(rootGeo, trunkMat);
  rootMesh.position.set(0, 0.16, 0);
  group.add(rootMesh);

  if (variant === 2) {
    // Low-poly Saguaro silhouette
    const stemGeo = new THREE.CylinderGeometry(0.22, 0.26, 2.2, 6);
    const stem = new THREE.Mesh(stemGeo, foliageMat);
    stem.position.set(0, 1.15, 0);
    stem.castShadow = true;
    group.add(stem);

    const armGeo = new THREE.CylinderGeometry(0.14, 0.16, 0.95, 5);
    const armL = new THREE.Mesh(armGeo, foliageMat);
    armL.position.set(-0.38, 1.38, 0);
    armL.rotation.z = 0.45;
    armL.castShadow = true;
    group.add(armL);

    const armR = new THREE.Mesh(armGeo, foliageMat);
    armR.position.set(0.36, 1.12, 0);
    armR.rotation.z = -0.42;
    armR.castShadow = true;
    group.add(armR);
  } else {
    // Layered low-poly desert cypress (echoing the screenshot's crisp green cones!)
    const trunkGeo = new THREE.CylinderGeometry(0.1, 0.15, 0.7, 5);
    const trunk = new THREE.Mesh(trunkGeo, trunkMat);
    trunk.position.set(0, 0.45, 0);
    group.add(trunk);

    const tiers = [
      { r: 0.56, h: 1.25, y: 1.05 },
      { r: 0.42, h: 1.05, y: 1.62 },
      { r: 0.26, h: 0.85, y: 2.15 },
    ];
    tiers.forEach((tier, idx) => {
      const coneGeo = new THREE.ConeGeometry(tier.r, tier.h, 6);
      const cone = new THREE.Mesh(coneGeo, foliageMat);
      cone.position.set(0, tier.y, 0);
      cone.rotation.y = idx * 0.45;
      cone.castShadow = true;
      cone.receiveShadow = true;
      group.add(cone);
    });
  }

  return group;
}

/**
 * 4-part sand kicker ramp with glowing amber crest trim.
 */
export function createRampGroup(): THREE.Group {
  const group = new THREE.Group();

  const shape = new THREE.Shape();
  shape.moveTo(-2.1, 0);
  shape.lineTo(1.8, 0);
  shape.lineTo(1.6, 1.38);
  shape.quadraticCurveTo(0.2, 0.65, -2.1, 0);

  const rampGeo = new THREE.ExtrudeGeometry(shape, {
    depth: 3.4,
    bevelEnabled: true,
    bevelThickness: 0.08,
    bevelSize: 0.08,
    bevelSegments: 2,
  });
  // Orient so ramp slopes upward along +Z (rider downhill direction)
  rampGeo.rotateY(-Math.PI / 2);
  rampGeo.translate(1.7, 0, 0);

  const sandRampMat = new THREE.MeshStandardMaterial({
    color: 0xd9a16c,
    roughness: 0.72,
    metalness: 0.08,
    flatShading: true,
  });
  const rampMesh = new THREE.Mesh(rampGeo, sandRampMat);
  rampMesh.castShadow = true;
  rampMesh.receiveShadow = true;
  group.add(rampMesh);

  // Side guide stones (2 parts)
  const stoneMat = new THREE.MeshStandardMaterial({
    color: 0x7d5a48,
    roughness: 0.88,
    metalness: 0.05,
    flatShading: true,
  });
  const railGeo = new THREE.BoxGeometry(0.28, 0.35, 3.2);
  const railL = new THREE.Mesh(railGeo, stoneMat);
  railL.position.set(-1.75, 0.32, 0.1);
  railL.rotation.x = -0.28;
  group.add(railL);

  const railR = new THREE.Mesh(railGeo, stoneMat);
  railR.position.set(1.75, 0.32, 0.1);
  railR.rotation.x = -0.28;
  group.add(railR);

  // Glowing amber-coral launch lip
  const lipGeo = new THREE.BoxGeometry(3.2, 0.14, 0.26);
  const lipMat = new THREE.MeshStandardMaterial({
    color: 0xe85d38,
    emissive: 0xd94826,
    emissiveIntensity: 0.65,
    roughness: 0.3,
    metalness: 0.2,
  });
  const lip = new THREE.Mesh(lipGeo, lipMat);
  lip.position.set(0, 1.38, 1.58);
  group.add(lip);

  return group;
}

/**
 * 5-part ancient sandstone arch spanning over the desert ridge.
 */
export function createArchGroup(): THREE.Group {
  const group = new THREE.Group();
  const stoneMat = new THREE.MeshStandardMaterial({
    color: 0xa67c62,
    roughness: 0.88,
    metalness: 0.05,
    flatShading: true,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: 0xd9b38c,
    roughness: 0.62,
    metalness: 0.1,
    flatShading: true,
  });

  const pillarGeo = new THREE.CylinderGeometry(0.75, 1.25, 8.2, 6);
  const leftPillar = new THREE.Mesh(pillarGeo, stoneMat);
  leftPillar.position.set(-5.8, 3.6, 0);
  leftPillar.rotation.z = -0.08;
  leftPillar.castShadow = true;
  group.add(leftPillar);

  const rightPillar = new THREE.Mesh(pillarGeo, stoneMat);
  rightPillar.position.set(5.8, 3.6, 0);
  rightPillar.rotation.z = 0.08;
  rightPillar.castShadow = true;
  group.add(rightPillar);

  const lintelGeo = new THREE.BoxGeometry(13.6, 1.35, 1.9);
  const lintel = new THREE.Mesh(lintelGeo, stoneMat);
  lintel.position.set(0, 7.6, 0);
  lintel.castShadow = true;
  group.add(lintel);

  const capGeo = new THREE.BoxGeometry(11.4, 0.5, 2.2);
  const cap = new THREE.Mesh(capGeo, trimMat);
  cap.position.set(0, 8.45, 0);
  group.add(cap);

  // Hanging lantern crystal at center of arch
  const orbGeo = new THREE.OctahedronGeometry(0.45, 0);
  const orbMat = new THREE.MeshStandardMaterial({
    color: 0xffd27a,
    emissive: 0xff9f38,
    emissiveIntensity: 1.2,
    roughness: 0.2,
    metalness: 0.3,
  });
  const orb = new THREE.Mesh(orbGeo, orbMat);
  orb.position.set(0, 6.4, 0);
  group.add(orb);

  return group;
}

/**
 * 3-part desert cliff monolith spire outside the ridge edges.
 */
export function createMonolithGroup(): THREE.Group {
  const group = new THREE.Group();
  const stoneMat = new THREE.MeshStandardMaterial({
    color: 0x8f6b58,
    roughness: 0.9,
    metalness: 0.04,
    flatShading: true,
  });
  const capMat = new THREE.MeshStandardMaterial({
    color: 0xc99c7a,
    roughness: 0.68,
    metalness: 0.06,
    flatShading: true,
  });

  const baseGeo = new THREE.CylinderGeometry(1.1, 2.1, 6.0, 5);
  const base = new THREE.Mesh(baseGeo, stoneMat);
  base.position.set(0, 2.5, 0);
  group.add(base);

  const midGeo = new THREE.CylinderGeometry(0.65, 1.15, 4.5, 5);
  const mid = new THREE.Mesh(midGeo, capMat);
  mid.position.set(0.15, 7.2, -0.1);
  group.add(mid);

  const tipGeo = new THREE.ConeGeometry(0.65, 2.6, 5);
  const tip = new THREE.Mesh(tipGeo, capMat);
  tip.position.set(0.2, 10.6, -0.1);
  group.add(tip);

  return group;
}

/**
 * 3-part glowing Sun Mote collectible (inner diamond + orbiting halo ring + aura).
 */
export function createMoteGroup(): THREE.Group {
  const group = new THREE.Group();

  const coreGeo = new THREE.OctahedronGeometry(0.4, 0);
  const coreMat = new THREE.MeshStandardMaterial({
    color: 0xff8a24,
    emissive: 0xff6f1c,
    emissiveIntensity: 0.9,
    roughness: 0.2,
    metalness: 0.4,
  });
  const core = new THREE.Mesh(coreGeo, coreMat);
  group.add(core);

  const ringGeo = new THREE.TorusGeometry(0.6, 0.06, 6, 16);
  const ringMat = new THREE.MeshStandardMaterial({
    color: 0x693718,
    emissive: 0x994a16,
    emissiveIntensity: 0.35,
    roughness: 0.32,
    metalness: 0.55,
  });
  const ring = new THREE.Mesh(ringGeo, ringMat);
  ring.rotation.x = Math.PI / 3;
  group.add(ring);

  const innerRing = new THREE.Mesh(ringGeo, ringMat);
  innerRing.scale.setScalar(0.75);
  innerRing.rotation.y = Math.PI / 3;
  group.add(innerRing);

  return group;
}

/**
 * Generates a soft radial puff texture for airborne sand dust and carve spray particles.
 */
export function createDustSpriteTexture(): THREE.CanvasTexture {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createRadialGradient(
    size * 0.5,
    size * 0.5,
    2,
    size * 0.5,
    size * 0.5,
    size * 0.5
  );
  grad.addColorStop(0, 'rgba(255, 250, 242, 0.95)');
  grad.addColorStop(0.45, 'rgba(255, 244, 228, 0.55)');
  grad.addColorStop(1, 'rgba(255, 244, 228, 0.0)');

  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export interface PersonalBestMarkerRig {
  root: THREE.Group;
  groundRibbon: THREE.Mesh;
  groundRibbonGeo: THREE.BufferGeometry;
  ribbonMat: THREE.MeshBasicMaterial;
  groundAura: THREE.Mesh;
  auraMat: THREE.MeshBasicMaterial;
  silhouetteGroup: THREE.Group;
  silhouetteMat: THREE.MeshStandardMaterial;
  scarfMat: THREE.MeshBasicMaterial;
  scarfSegments: THREE.Mesh[];
  haloMat: THREE.MeshBasicMaterial;
}

function createHighlightBandTexture(): THREE.CanvasTexture {
  const w = 128;
  const h = 64;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  const gradY = ctx.createLinearGradient(0, 0, 0, h);
  gradY.addColorStop(0.0, 'rgba(216, 118, 62, 0.0)');
  gradY.addColorStop(0.32, 'rgba(216, 118, 62, 0.48)');
  gradY.addColorStop(0.5, 'rgba(235, 146, 78, 0.96)');
  gradY.addColorStop(0.68, 'rgba(216, 118, 62, 0.48)');
  gradY.addColorStop(1.0, 'rgba(216, 118, 62, 0.0)');
  ctx.fillStyle = gradY;
  ctx.fillRect(0, 0, w, h);

  // Softly fade left/right ends so the highlight tapers cleanly at cliff edges
  ctx.globalCompositeOperation = 'destination-in';
  const gradX = ctx.createLinearGradient(0, 0, w, 0);
  gradX.addColorStop(0.0, 'rgba(255, 255, 255, 0.0)');
  gradX.addColorStop(0.14, 'rgba(255, 255, 255, 0.85)');
  gradX.addColorStop(0.5, 'rgba(255, 255, 255, 1.0)');
  gradX.addColorStop(0.86, 'rgba(255, 255, 255, 0.85)');
  gradX.addColorStop(1.0, 'rgba(255, 255, 255, 0.0)');
  ctx.fillStyle = gradX;
  ctx.fillRect(0, 0, w, h);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export const PB_RIBBON_SEGMENTS = 16;

/**
 * Ethereal Personal Best marker: a contoured glowing ground highlight spanning the
 * ridge plus a faint floating nomad silhouette hovering softly above the crest.
 */
export function createPersonalBestMarkerGroup(): PersonalBestMarkerRig {
  const root = new THREE.Group();

  // 1. Contoured ground highlight ribbon across the ridge width
  const cols = PB_RIBBON_SEGMENTS + 1;
  const positions = new Float32Array(cols * 2 * 3);
  const uvs = new Float32Array(cols * 2 * 2);
  const indices: number[] = [];
  for (let i = 0; i <= PB_RIBBON_SEGMENTS; i++) {
    const u = i / PB_RIBBON_SEGMENTS;
    uvs[i * 4] = u;
    uvs[i * 4 + 1] = 0;
    uvs[i * 4 + 2] = u;
    uvs[i * 4 + 3] = 1;
    if (i < PB_RIBBON_SEGMENTS) {
      const a = i * 2;
      const b = i * 2 + 1;
      const c = (i + 1) * 2;
      const d = (i + 1) * 2 + 1;
      indices.push(a, c, b, b, c, d);
    }
  }
  const groundRibbonGeo = new THREE.BufferGeometry();
  groundRibbonGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  groundRibbonGeo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  groundRibbonGeo.setIndex(indices);

  const ribbonMat = new THREE.MeshBasicMaterial({
    map: createHighlightBandTexture(),
    color: 0xe89454,
    transparent: true,
    opacity: 0.52,
    depthWrite: false,
    side: THREE.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  const groundRibbon = new THREE.Mesh(groundRibbonGeo, ribbonMat);
  groundRibbon.frustumCulled = false;
  root.add(groundRibbon);

  // 2. Soft ground aura pool beneath the floating silhouette
  const auraGeo = new THREE.CircleGeometry(2.2, 24);
  auraGeo.rotateX(-Math.PI / 2);
  const auraMat = new THREE.MeshBasicMaterial({
    map: createDustSpriteTexture(),
    color: 0xd97a46,
    transparent: true,
    opacity: 0.36,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  const groundAura = new THREE.Mesh(auraGeo, auraMat);
  groundAura.position.set(0, 0.05, 0);
  root.add(groundAura);

  // 3. Faint floating nomad mirage silhouette (echoing rider poncho & scarf)
  const silhouetteGroup = new THREE.Group();
  silhouetteGroup.position.set(0, 1.95, 0);
  root.add(silhouetteGroup);

  const silhouetteMat = new THREE.MeshStandardMaterial({
    color: 0x4d4356,
    emissive: 0xc97b4c,
    emissiveIntensity: 0.42,
    roughness: 0.6,
    metalness: 0.08,
    transparent: true,
    opacity: 0.42,
    depthWrite: false,
    flatShading: true,
  });

  // Spirit sandboard
  const boardShape = new THREE.Shape();
  boardShape.moveTo(-0.22, -0.78);
  boardShape.quadraticCurveTo(0, -0.98, 0.22, -0.78);
  boardShape.lineTo(0.24, 0.78);
  boardShape.quadraticCurveTo(0, 0.98, -0.24, 0.78);
  boardShape.closePath();
  const boardGeo = new THREE.ExtrudeGeometry(boardShape, {
    depth: 0.04,
    bevelEnabled: false,
  });
  boardGeo.rotateX(Math.PI / 2);
  boardGeo.translate(0, 0.05, 0);
  const boardMesh = new THREE.Mesh(boardGeo, silhouetteMat);
  silhouetteGroup.add(boardMesh);

  // Ghostly nomad poncho silhouette
  const ponchoPoints = [
    new THREE.Vector2(0.3, 0),
    new THREE.Vector2(0.26, 0.22),
    new THREE.Vector2(0.18, 0.48),
    new THREE.Vector2(0.12, 0.62),
    new THREE.Vector2(0.0, 0.65),
  ];
  const ponchoGeo = new THREE.LatheGeometry(ponchoPoints, 8);
  const ponchoMesh = new THREE.Mesh(ponchoGeo, silhouetteMat);
  ponchoMesh.position.set(0, 0.48, 0);
  silhouetteGroup.add(ponchoMesh);

  // Hooded head
  const headGeo = new THREE.DodecahedronGeometry(0.15, 0);
  const headMesh = new THREE.Mesh(headGeo, silhouetteMat);
  headMesh.position.set(0, 1.24, 0.05);
  silhouetteGroup.add(headMesh);

  // Delicate floating halo ring under the spirit board
  const haloGeo = new THREE.RingGeometry(0.92, 1.12, 28);
  haloGeo.rotateX(-Math.PI / 2);
  const haloMat = new THREE.MeshBasicMaterial({
    color: 0xd97d46,
    transparent: true,
    opacity: 0.4,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const halo = new THREE.Mesh(haloGeo, haloMat);
  halo.position.set(0, -0.14, 0);
  silhouetteGroup.add(halo);

  // Faint trailing scarf wisps
  const scarfMat = new THREE.MeshBasicMaterial({
    color: 0xd85852,
    transparent: true,
    opacity: 0.36,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const scarfSegments: THREE.Mesh[] = [];
  const segGeo = new THREE.BoxGeometry(0.14, 0.03, 0.36);
  for (let i = 0; i < 4; i++) {
    const seg = new THREE.Mesh(segGeo, scarfMat);
    seg.position.set(0, 1.15 - i * 0.02, -0.22 - i * 0.34);
    seg.scale.set(1 - i * 0.12, 1, 1);
    silhouetteGroup.add(seg);
    scarfSegments.push(seg);
  }

  root.visible = false;

  return {
    root,
    groundRibbon,
    groundRibbonGeo,
    ribbonMat,
    groundAura,
    auraMat,
    silhouetteGroup,
    silhouetteMat,
    scarfMat,
    scarfSegments,
    haloMat,
  };
}

