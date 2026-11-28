export const INITIAL_RIDGE_S = 10;
export const MIN_PERSONAL_BEST_MARKER_DISTANCE = 5;

export interface PersonalBestMarkerInput {
  riderDistance: number;
  markerDistance: number;
  elapsed: number;
}

export interface PersonalBestMarkerState {
  visible: boolean;
  passed: boolean;
  trackS: number;
  distanceRemaining: number;
  hoverOffset: number;
  silhouetteOpacity: number;
  groundOpacity: number;
}

/**
 * Resolves which distance (in meters) the personal-best marker should appear at.
 * Prioritizes the distance of the player's highest score run, falling back to
 * longest distance when migrating older saved runs without bestScoreDistance.
 */
export function resolvePersonalBestMarkerDistance(
  bestScoreDistance: number,
  bestDistance: number
): number {
  const candidate =
    Number.isFinite(bestScoreDistance) && bestScoreDistance > 0
      ? bestScoreDistance
      : Number.isFinite(bestDistance) && bestDistance > 0
        ? bestDistance
        : 0;
  const rounded = Math.round(candidate);
  return rounded >= MIN_PERSONAL_BEST_MARKER_DISTANCE ? rounded : 0;
}

export function distanceToTrackS(distanceMeters: number): number {
  return INITIAL_RIDGE_S + Math.max(0, distanceMeters);
}

/**
 * Computes floating height and fade opacities for the personal-best silhouette
 * and ground highlight ribbon relative to the rider's current distance.
 */
export function computePersonalBestMarkerState(
  input: PersonalBestMarkerInput
): PersonalBestMarkerState {
  if (input.markerDistance < MIN_PERSONAL_BEST_MARKER_DISTANCE) {
    return {
      visible: false,
      passed: false,
      trackS: INITIAL_RIDGE_S,
      distanceRemaining: 0,
      hoverOffset: 0,
      silhouetteOpacity: 0,
      groundOpacity: 0,
    };
  }

  const distanceRemaining = input.markerDistance - input.riderDistance;
  const passed = distanceRemaining <= 0;
  const trackS = distanceToTrackS(input.markerDistance);
  const hoverOffset = 0.24 * Math.sin(input.elapsed * 2.1);

  // Fade gently in as the rider approaches within 110m, and fade softly behind after crossing
  let proximityFactor = 1;
  if (distanceRemaining > 75) {
    proximityFactor = Math.max(0.42, 1 - (distanceRemaining - 75) / 110);
  } else if (distanceRemaining < -2) {
    proximityFactor = Math.max(0, 1 - (-distanceRemaining - 2) / 18);
  }

  const breathe = 0.9 + 0.1 * Math.sin(input.elapsed * 2.8);
  const silhouetteOpacity = Math.max(0, Math.min(0.46, 0.42 * proximityFactor * breathe));
  const groundOpacity = Math.max(0, Math.min(0.58, 0.54 * proximityFactor * breathe));

  return {
    visible: proximityFactor > 0.01 && distanceRemaining > -22,
    passed,
    trackS,
    distanceRemaining,
    hoverOffset,
    silhouetteOpacity,
    groundOpacity,
  };
}
