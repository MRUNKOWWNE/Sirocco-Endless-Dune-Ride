export interface DustEmissionInput {
  speed: number;
  grounded: boolean;
  carveLean: number;
  boostActive: boolean;
  airTime: number;
  justJumped: boolean;
  justLanded: boolean;
}

export interface DustEmissionProfile {
  intensity: number;
  ratePerSec: number;
  burstCount: number;
  particleSize: number;
  opacity: number;
  spread: number;
}

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

/**
 * Computes continuous sand-dust emission behind the board based on rider speed,
 * sharp carving turns, boosts, and jump takeoff/landing impulses.
 */
export function computeSandDustEmission(input: DustEmissionInput): DustEmissionProfile {
  const speedFactor = clamp01((input.speed - 17.5) / 13.5);
  const turnFactor = input.grounded
    ? clamp01((Math.abs(input.carveLean) - 0.22) / 0.78)
    : 0;
  const boostFactor = input.boostActive ? 0.38 : 0;
  const airWake =
    !input.grounded && input.airTime < 0.45
      ? (1 - input.airTime / 0.45) * 0.45
      : 0;

  const intensity = clamp01(
    speedFactor * 0.52 + turnFactor * 0.68 + boostFactor + airWake
  );

  const ratePerSec = input.grounded
    ? speedFactor * 28 + turnFactor * 66 + (input.boostActive ? 28 : 0)
    : airWake * 30;

  const burstCount = input.justJumped ? 18 : input.justLanded ? 24 : 0;

  return {
    intensity,
    ratePerSec,
    burstCount,
    particleSize: 0.54 + intensity * 0.46,
    opacity: 0.24 + intensity * 0.36,
    spread:
      0.3 +
      turnFactor * 0.52 +
      (input.justJumped || input.justLanded ? 0.48 : 0),
  };
}
