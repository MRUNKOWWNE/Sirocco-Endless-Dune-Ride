export const TRAIL_MAX_NODES = 220;
export const TRAIL_PERSISTENCE_SECONDS = 4.2;
export const TRAIL_SAMPLE_SPACING = 0.65;

export interface CarveTrailNode {
  x: number;
  y: number;
  z: number;
  s: number;
  nx: number;
  nz: number;
  createdAt: number;
  carveIntensity: number;
  carveSigned: number;
  active: number;
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

/**
 * Computes sharp-turn intensity [0..1] and signed carve bias [-1..1]
 * from board lean angle, lateral velocity, forward speed, and boost state.
 */
export function computeCarveIntensity(
  carveLean: number,
  vu: number,
  speed: number,
  boostActive: boolean
): { intensity: number; signed: number } {
  const leanMag = clamp(Math.abs(carveLean), 0, 1);
  const lateralRatio = clamp(Math.abs(vu) / Math.max(10, speed * 0.42), 0, 1);
  const combined = leanMag * 0.68 + lateralRatio * 0.32;
  // Highlight sharp turns with an expressive response curve while keeping straight runs subtle
  const curved = Math.pow(combined, 1.18);
  const boostFloor = boostActive ? 0.22 : 0;
  const intensity = clamp(Math.max(curved, boostFloor), 0, 1);

  const signedRaw = carveLean * 0.72 + clamp(vu / 14, -1, 1) * 0.28;
  return {
    intensity,
    signed: clamp(signedRaw, -1, 1),
  };
}

/**
 * Computes a unit XZ path normal oriented consistently with the ridge right vector
 * so the carved ribbon never twists even through sharp switchbacks or carves.
 */
export function computePathNormalXZ(
  prevX: number,
  prevZ: number,
  currX: number,
  currZ: number,
  fallbackRightX: number,
  fallbackRightZ: number
): { nx: number; nz: number } {
  const dx = currX - prevX;
  const dz = currZ - prevZ;
  const len = Math.hypot(dx, dz);
  if (len < 1e-4) {
    const fLen = Math.hypot(fallbackRightX, fallbackRightZ) || 1;
    return { nx: fallbackRightX / fLen, nz: fallbackRightZ / fLen };
  }

  let nx = -dz / len;
  let nz = dx / len;
  if (nx * fallbackRightX + nz * fallbackRightZ < 0) {
    nx = -nx;
    nz = -nz;
  }
  return { nx, nz };
}

/**
 * Computes half-width of the sand-carving ribbon at a node based on sharp-turn
 * intensity, age ratio [0..1], and grounded mask [0..1].
 */
export function computeTrailHalfWidth(
  carveIntensity: number,
  ageRatio: number,
  active: number
): number {
  if (active <= 0.01) return 0;
  const baseHalf = 0.25 + clamp(carveIntensity, 0, 1) * 0.37;
  const settleExpand = 1 + 0.14 * Math.min(1, ageRatio * 2.2);
  const tailTaper = 1 - smoothstep(0.76, 1.0, clamp(ageRatio, 0, 1)) * 0.55;
  return baseHalf * settleExpand * tailTaper * clamp(active, 0, 1);
}

/**
 * Computes temporal persistence opacity [0..1] for a trail node.
 * Holds crisp visibility across most of the 4.2s window, then fades smoothly.
 */
export function computeTrailOpacity(
  ageRatio: number,
  carveIntensity: number,
  active: number
): number {
  if (active <= 0.01 || ageRatio >= 1) return 0;
  const lifeFade = 1 - smoothstep(0.55, 1.0, clamp(ageRatio, 0, 1));
  const turnPresence = 0.48 + clamp(carveIntensity, 0, 1) * 0.48;
  return clamp(lifeFade * turnPresence * clamp(active, 0, 1), 0, 1);
}

/**
 * Prunes trail nodes older than maxAgeSec (and enforces buffer capacity).
 */
export function pruneExpiredTrailNodes(
  nodes: CarveTrailNode[],
  nowSec: number,
  maxAgeSec = TRAIL_PERSISTENCE_SECONDS,
  maxNodes = TRAIL_MAX_NODES - 1
): void {
  while (
    nodes.length > 0 &&
    (nowSec - nodes[0].createdAt > maxAgeSec || nodes.length > maxNodes)
  ) {
    nodes.shift();
  }
}
