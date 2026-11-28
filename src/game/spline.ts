import type { PerspectiveZone, TrackProp } from './types';

export interface RidgeSample {
  s: number;
  x: number;
  y: number;
  z: number;
  dx: number; // dx/ds
  dy: number; // dy/ds
  rightX: number; // screen-right unit vector X
  rightZ: number; // screen-right unit vector Z
  halfWidth: number;
  bankAngle: number; // natural banking tilt of the dune surface
  zone: PerspectiveZone;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

/**
 * Deterministic pseudo-random generator [0, 1) from integer seed
 */
export function seededRandom(seed: number): number {
  let t = (seed + 0x6d2b79f5) | 0;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

export function getPerspectiveZone(s: number): PerspectiveZone {
  const cycle = Math.floor(Math.max(0, s) / 320) % 4;
  switch (cycle) {
    case 0:
      return 'ridge';
    case 1:
      return 'switchback';
    case 2:
      return 'plunge';
    default:
      return 'basin';
  }
}

export function getRidgeCenterX(s: number): number {
  const ramp = smoothstep(0, 85, s);
  const bigSweep = 26 * Math.sin(s * 0.0095) + 15 * Math.sin(s * 0.021 + 0.8);
  const subtleS = 5.5 * Math.cos(s * 0.043);
  return ramp * (bigSweep + subtleS);
}

export function getRidgeCenterY(s: number): number {
  const baseDrop = -0.33 * s;
  const rollingDunes =
    4.2 * Math.sin(s * 0.026) +
    2.1 * Math.cos(s * 0.058 + 0.5) +
    7.5 * Math.sin(s * 0.0075);
  // Subtle steeper drop during plunge zones
  const plungeWave = -3.8 * Math.sin(s * 0.0098);
  return baseDrop + rollingDunes + plungeWave;
}

export function getRidgeHalfWidth(s: number): number {
  if (s < 90) {
    return 8.2 - 0.6 * smoothstep(40, 90, s);
  }
  const wave = Math.sin(s * 0.017) * 1.15 + Math.cos(s * 0.031) * 0.55;
  return Math.max(6.0, Math.min(9.2, 7.5 + wave));
}

export function sampleRidge(s: number): RidgeSample {
  const eps = 0.25;
  const x = getRidgeCenterX(s);
  const y = getRidgeCenterY(s);
  const z = s;

  const xNext = getRidgeCenterX(s + eps);
  const xPrev = getRidgeCenterX(s - eps);
  const yNext = getRidgeCenterY(s + eps);
  const yPrev = getRidgeCenterY(s - eps);

  const dx = (xNext - xPrev) / (2 * eps);
  const dy = (yNext - yPrev) / (2 * eps);

  // Camera looks from +Z toward -Z (front view), so screen-right vector
  // orthogonal to horizontal tangent (dx, 0, 1) is normalize(1, 0, -dx).
  const len = Math.hypot(1, dx);
  const rightX = 1 / len;
  const rightZ = -dx / len;

  const halfWidth = getRidgeHalfWidth(s);
  // Subtle banking into curves
  const ddx = (xNext - 2 * x + xPrev) / (eps * eps);
  const bankAngle = Math.max(-0.22, Math.min(0.22, ddx * 12));

  return {
    s,
    x,
    y,
    z,
    dx,
    dy,
    rightX,
    rightZ,
    halfWidth,
    bankAngle,
    zone: getPerspectiveZone(s),
  };
}

/**
 * Returns surface Y at longitudinal s and lateral offset u (screen-right).
 * Within |u| <= halfWidth, the ridge is a smooth crowned desert spine.
 * Outside |u| > halfWidth, steep faceted cliffs plunge dramatically.
 */
export function getTerrainHeightAt(s: number, u: number): number {
  const sample = sampleRidge(s);
  const absU = Math.abs(u);
  const hw = sample.halfWidth;
  const bankOffset = u * Math.sin(sample.bankAngle) * 0.45;

  if (absU <= hw) {
    const norm = absU / hw;
    // Gentle crown in the middle, soft bevel near edges
    const crown = 0.42 * (1 - norm * norm);
    const lip = norm > 0.85 ? -Math.pow((norm - 0.85) / 0.15, 2) * 0.55 : 0;
    return sample.y + crown + lip + bankOffset;
  }

  const over = absU - hw;
  const cliffDrop = -over * 2.4 - Math.pow(Math.min(over, 12), 1.45) * 0.85;
  return sample.y - 0.55 + cliffDrop + bankOffset * 0.5;
}

/**
 * Computes world (x, y, z) from track coordinates (s, u, extraY).
 */
export function trackToWorld(
  s: number,
  u: number,
  extraY = 0
): { x: number; y: number; z: number } {
  const sample = sampleRidge(s);
  const surfaceY = getTerrainHeightAt(s, u);
  return {
    x: sample.x + sample.rightX * u,
    y: surfaceY + extraY,
    z: sample.z + sample.rightZ * u,
  };
}

export const SEGMENT_LENGTH = 22;

/**
 * Deterministically generates props (rocks, flora, kicker ramps, motes, arches)
 * for a given segment index. Guarantees segment 0..4 are obstacle-free.
 */
export function generateSegmentProps(segmentIndex: number): TrackProp[] {
  const props: TrackProp[] = [];
  if (segmentIndex < 0) return props;

  const sStart = segmentIndex * SEGMENT_LENGTH;
  const midSample = sampleRidge(sStart + SEGMENT_LENGTH * 0.5);
  const hw = midSample.halfWidth;

  const r0 = seededRandom(segmentIndex * 97 + 13);
  const r1 = seededRandom(segmentIndex * 193 + 47);
  const r2 = seededRandom(segmentIndex * 311 + 89);
  const r3 = seededRandom(segmentIndex * 439 + 127);

  // Decorative outer cliff monoliths / distant spires
  if (r0 > 0.35) {
    const side = r1 > 0.5 ? 1 : -1;
    props.push({
      id: `mono-${segmentIndex}`,
      type: 'monolith',
      s: sStart + 4 + r2 * 14,
      u: side * (hw + 5.5 + r3 * 7.5),
      radius: 2.2,
      height: 8 + r0 * 10,
      scale: 0.9 + r1 * 0.8,
      rotation: r2 * Math.PI * 2,
      variant: Math.floor(r3 * 3),
    });
  }

  // Opening safe runway (first ~88m): only friendly motes + 1 clean kicker ramp
  if (segmentIndex < 4) {
    if (segmentIndex === 1 || segmentIndex === 2) {
      const arcSide = segmentIndex === 1 ? -1.8 : 1.8;
      for (let i = 0; i < 4; i++) {
        props.push({
          id: `mote-${segmentIndex}-${i}`,
          type: 'mote',
          s: sStart + 3 + i * 4.2,
          u: arcSide * Math.sin(((i + 0.5) / 4) * Math.PI),
          radius: 0.95,
          height: 1.0,
          scale: 1,
          rotation: 0,
          variant: 0,
        });
      }
    }
    if (segmentIndex === 3) {
      props.push({
        id: `ramp-${segmentIndex}`,
        type: 'ramp',
        s: sStart + 10,
        u: 0,
        radius: 2.2,
        height: 1.35,
        scale: 1,
        rotation: 0,
        variant: 0,
      });
    }
    return props;
  }

  // Dramatic sandstone arch spanning over the ridge periodically
  if (segmentIndex % 9 === 5) {
    props.push({
      id: `arch-${segmentIndex}`,
      type: 'arch',
      s: sStart + 11,
      u: 0,
      radius: 0, // non-colliding overhead arch
      height: 7.5,
      scale: Math.max(0.85, hw / 6.2),
      rotation: 0,
      variant: segmentIndex % 2,
    });
  }

  // Sand kicker ramp every ~3 segments
  const hasRamp = segmentIndex % 3 === 0 && r0 > 0.25;
  let rampU = 0;
  if (hasRamp) {
    rampU = (r1 - 0.5) * (hw * 0.8);
    props.push({
      id: `ramp-${segmentIndex}`,
      type: 'ramp',
      s: sStart + 9,
      u: rampU,
      radius: 2.1,
      height: 1.4,
      scale: 1,
      rotation: 0,
      variant: 0,
    });
    // Bonus airborne mote arc above ramp
    for (let i = 0; i < 3; i++) {
      props.push({
        id: `mote-air-${segmentIndex}-${i}`,
        type: 'mote',
        s: sStart + 12.5 + i * 3.2,
        u: rampU,
        radius: 1.05,
        height: 2.8 + Math.sin(((i + 0.5) / 3) * Math.PI) * 2.1,
        scale: 1.05,
        rotation: 0,
        variant: 1,
      });
    }
  }

  // Rocks & desert flora (always leaving generous navigable lane)
  const rockCount =
    segmentIndex > 28 && r2 > 0.55
      ? 2
      : segmentIndex < 16 && r0 < 0.35
      ? 0
      : 1;
  const rockUs: number[] = [];

  for (let i = 0; i < rockCount; i++) {
    const rSeed = seededRandom(segmentIndex * 577 + i * 71);
    const rSeed2 = seededRandom(segmentIndex * 613 + i * 97);
    const rS = sStart + 4 + i * 10 + rSeed * 6;
    const localHw = getRidgeHalfWidth(rS);
    // Keep away from ramp longitudinal zone if ramp exists
    if (hasRamp && Math.abs(rS - (sStart + 9)) < 5.5) continue;

    let rockU = (rSeed2 - 0.5) * (localHw * 1.35);
    // Ensure two rocks in same segment are well separated or form a slalom
    if (rockUs.length > 0 && Math.abs(rockU - rockUs[0]) < 3.8) {
      rockU = rockUs[0] > 0 ? -localHw * 0.45 : localHw * 0.45;
    }
    rockUs.push(rockU);

    const scale = 0.8 + rSeed * 0.55;
    props.push({
      id: `rock-${segmentIndex}-${i}`,
      type: 'rock',
      s: rS,
      u: rockU,
      radius: 1.0 * scale,
      height: 1.7 * scale,
      scale,
      rotation: rSeed2 * Math.PI * 2,
      variant: Math.floor(rSeed * 3),
    });
  }

  // Stylized desert flora (along outer edges like the pine trees in the screenshot!)
  const floraCount = 2 + (r3 > 0.65 ? 1 : 0);
  for (let i = 0; i < floraCount; i++) {
    const fSeed = seededRandom(segmentIndex * 701 + i * 53);
    const fSeed2 = seededRandom(segmentIndex * 751 + i * 83);
    const fS = sStart + 2.5 + i * 6.8 + fSeed * 3.5;
    const localHw = getRidgeHalfWidth(fS);
    const side = (i + segmentIndex) % 2 === 0 ? 1 : -1;
    // Place on outer quarter of ridge so the carving corridor stays wide open
    const fU = side * (localHw * (0.76 + fSeed2 * 0.2));
    if (hasRamp && Math.abs(fS - (sStart + 9)) < 4 && Math.abs(fU - rampU) < 3) {
      continue;
    }
    props.push({
      id: `flora-${segmentIndex}-${i}`,
      type: 'flora',
      s: fS,
      u: fU,
      radius: 0.68,
      height: 2.2 + fSeed * 1.3,
      scale: 0.85 + fSeed * 0.45,
      rotation: fSeed2 * Math.PI * 2,
      variant: Math.floor(fSeed * 3),
    });
  }

  // Carving mote line on segments without ramps
  if (!hasRamp && r1 > 0.32) {
    const laneSign = rockUs.length > 0 && rockUs[0] > 0 ? -1 : 1;
    const targetU = laneSign * (hw * 0.38);
    for (let i = 0; i < 4; i++) {
      props.push({
        id: `mote-${segmentIndex}-${i}`,
        type: 'mote',
        s: sStart + 3.5 + i * 4.0,
        u: targetU * (0.65 + 0.35 * Math.sin(((i + 0.5) / 4) * Math.PI)),
        radius: 0.95,
        height: 1.0,
        scale: 1,
        rotation: 0,
        variant: 0,
      });
    }
  }

  return props;
}
