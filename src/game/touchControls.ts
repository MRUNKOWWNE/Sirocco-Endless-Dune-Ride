export interface TouchDragResult {
  steer: number;
  nextAnchorX: number;
  isDragging: boolean;
}

/**
 * Responsive thumb-glide steering with dynamic anchor re-centering.
 * Ensures side-to-side carving on narrow mobile screens reaches full steer in ~52px
 * and reverses direction immediately without dead-zone lag.
 */
export function computeTouchDragSteer(
  anchorX: number,
  currentX: number,
  sensitivityPx = 52,
  deadzonePx = 4
): TouchDragResult {
  const dx = currentX - anchorX;
  const absDx = Math.abs(dx);

  if (absDx <= deadzonePx) {
    return {
      steer: 0,
      nextAnchorX: anchorX,
      isDragging: false,
    };
  }

  const sign = Math.sign(dx);
  const effectiveDx = absDx - deadzonePx;
  const normalized = Math.min(1, effectiveDx / sensitivityPx);
  // Subtle ease-out curve so small thumb nudges feel lively while staying silky
  const steer = sign * Math.pow(normalized, 0.85);

  const maxLag = sensitivityPx + deadzonePx;
  const nextAnchorX = Math.max(
    currentX - maxLag,
    Math.min(currentX + maxLag, anchorX)
  );

  return {
    steer,
    nextAnchorX,
    isDragging: true,
  };
}
