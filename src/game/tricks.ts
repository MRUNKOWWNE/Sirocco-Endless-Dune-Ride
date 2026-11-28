export interface AirborneTrickInput {
  completedFlips: number;
  didAirCarve: boolean;
  didSwitchCarve: boolean;
  didAeroGrab: boolean;
  currentCombo: number;
}

export interface TrickSummary {
  labels: string[];
  title: string;
  trickCount: number;
  newCombo: number;
  bonusPoints: number;
  grantsBoost: boolean;
}

export const MAX_FLOW_COMBO = 10;

export function formatFlipLabel(flips: number): string {
  if (flips <= 0) return '';
  if (flips === 1) return 'Backflip';
  if (flips === 2) return 'Double Backflip';
  return `${flips}× Backflip`;
}

/**
 * Evaluates all tricks performed during a single jump upon clean touchdown,
 * updating the flow combo multiplier and computing bonus score points.
 */
export function evaluateLandedTricks(input: AirborneTrickInput): TrickSummary {
  const labels: string[] = [];
  let trickCount = 0;
  let basePoints = 0;

  if (input.completedFlips >= 1) {
    labels.push(formatFlipLabel(input.completedFlips));
    trickCount += input.completedFlips;
    basePoints += input.completedFlips * 140;
  }

  if (input.didSwitchCarve) {
    labels.push('Switch Carve');
    trickCount += 2;
    basePoints += 110;
  } else if (input.didAirCarve) {
    labels.push('Air Carve');
    trickCount += 1;
    basePoints += 65;
  }

  if (input.didAeroGrab) {
    labels.push('Aero Grab');
    trickCount += 1;
    basePoints += 60;
  }

  if (trickCount === 0) {
    return {
      labels: [],
      title: '',
      trickCount: 0,
      newCombo: Math.max(1, input.currentCombo),
      bonusPoints: 0,
      grantsBoost: false,
    };
  }

  const newCombo = Math.min(MAX_FLOW_COMBO, Math.max(1, input.currentCombo) + trickCount);
  const bonusPoints = basePoints * newCombo;
  const grantsBoost = input.completedFlips >= 1 || trickCount >= 2;

  return {
    labels,
    title: labels.join(' + '),
    trickCount,
    newCombo,
    bonusPoints,
    grantsBoost,
  };
}

/**
 * Builds the live mid-air trick preview label while the rider is still airborne.
 */
export function buildAirborneTrickTitle(
  flipsInJump: number,
  airCarveTurns: number,
  didAeroGrab: boolean
): string {
  const parts: string[] = [];
  if (flipsInJump >= 1) parts.push(formatFlipLabel(flipsInJump));
  if (airCarveTurns >= 2) parts.push('Switch Carve');
  else if (airCarveTurns === 1) parts.push('Air Carve');
  if (didAeroGrab) parts.push('Aero Grab');
  return parts.join(' + ');
}
