import {
  SEGMENT_LENGTH,
  generateSegmentProps,
  getRidgeHalfWidth,
  getTerrainHeightAt,
  sampleRidge,
} from './spline';
import { buildAirborneTrickTitle, evaluateLandedTricks } from './tricks';
import type { InputState, RiderState, TrackProp } from './types';

const GRAVITY = 27.5;
const JUMP_IMPULSE = 14.2;
const RAMP_LAUNCH_IMPULSE = 18.8;
const BASE_SPEED = 19.4;
const MAX_BASE_SPEED = 30.5;
const BOOST_BONUS_SPEED = 10.5;
const TUCK_BONUS_SPEED = 5.5;
const FLIP_SPEED_RAD = 6.4;

export function createInitialRiderState(): RiderState {
  const startS = 10;
  const startY = getTerrainHeightAt(startS, 0);
  return {
    s: startS,
    u: 0,
    y: startY,
    vu: 0,
    vy: 0,
    speed: BASE_SPEED,
    grounded: true,
    coyoteTimer: 0.11,
    jumpBufferTimer: 0,
    airTime: 0,
    flipAngle: 0,
    flipsInJump: 0,
    carveLean: 0,
    airCarveTime: 0,
    airCarveTurns: 0,
    airLastCarveDir: 0,
    airTuckTime: 0,
    airTuckHeld: false,
    lastTrickSummary: null,
    boostTimer: 0,
    flowCombo: 1,
    flowTimer: 0,
    distance: 0,
    score: 0,
    motes: 0,
    totalFlips: 0,
    elapsed: 0,
    crashed: false,
    crashReason: null,
    lastEvent: { type: null, value: 0, seq: 0 },
  };
}

export function normalizeAngle(angle: number): number {
  let a = angle % (Math.PI * 2);
  if (a > Math.PI) a -= Math.PI * 2;
  if (a < -Math.PI) a += Math.PI * 2;
  return a;
}

export class PropCache {
  private segments = new Map<number, TrackProp[]>();

  getSegment(index: number): TrackProp[] {
    if (!this.segments.has(index)) {
      this.segments.set(index, generateSegmentProps(index));
    }
    return this.segments.get(index)!;
  }

  getNearbyProps(s: number, lookBack = 25, lookAhead = 40): TrackProp[] {
    const startSeg = Math.max(0, Math.floor((s - lookBack) / SEGMENT_LENGTH));
    const endSeg = Math.floor((s + lookAhead) / SEGMENT_LENGTH);
    const out: TrackProp[] = [];
    for (let i = startSeg; i <= endSeg; i++) {
      const segProps = this.getSegment(i);
      for (let j = 0; j < segProps.length; j++) {
        out.push(segProps[j]);
      }
    }
    return out;
  }

  reset(): void {
    this.segments.clear();
  }
}

export function stepRiderPhysics(
  state: RiderState,
  input: InputState,
  rawDt: number,
  propCache: PropCache
): RiderState {
  if (state.crashed) return state;

  const dt = Math.min(Math.max(rawDt, 0.001), 0.05);
  state.elapsed += dt;

  // Timers
  if (state.boostTimer > 0) state.boostTimer = Math.max(0, state.boostTimer - dt);
  if (state.flowTimer > 0) {
    state.flowTimer = Math.max(0, state.flowTimer - dt);
    if (state.flowTimer === 0) {
      state.flowCombo = 1;
    }
  }

  // Jump input buffer
  if (input.jumpJustPressed) {
    state.jumpBufferTimer = 0.13;
  } else if (state.jumpBufferTimer > 0) {
    state.jumpBufferTimer = Math.max(0, state.jumpBufferTimer - dt);
  }

  // Coyote time
  if (state.grounded) {
    state.coyoteTimer = 0.11;
  } else if (state.coyoteTimer > 0) {
    state.coyoteTimer = Math.max(0, state.coyoteTimer - dt);
  }

  // Lateral steering input (-1 = screen left, +1 = screen right)
  let steer = 0;
  if (input.left) steer -= 1;
  if (input.right) steer += 1;
  if (steer === 0 && Math.abs(input.pointerSteer) > 0.04) {
    steer = Math.max(-1, Math.min(1, input.pointerSteer));
  }

  const sample = sampleRidge(state.s);
  const hw = sample.halfWidth;

  // Smooth carving physics: fluid exponential carve engagement & silky sand-glide release
  const maxLateralSpeed = state.grounded ? 14.2 : 10.6;
  const accelLambda = state.grounded ? 6.2 : 3.2;
  const glideLambda = state.grounded ? 3.5 : 1.25;

  if (Math.abs(steer) > 0.01) {
    const targetVu = steer * maxLateralSpeed;
    state.vu += (targetVu - state.vu) * (1 - Math.exp(-accelLambda * dt));
  } else {
    // Long, silky sand-glide decay when releasing steering
    state.vu *= Math.exp(-glideLambda * dt);
  }

  // Subtle gravity drift from banked curves
  if (state.grounded) {
    state.vu -= Math.sin(sample.bankAngle) * 1.6 * dt;
  }

  // Smooth visual carve lean synced to glide momentum
  const velLean = Math.max(-1, Math.min(1, state.vu / maxLateralSpeed));
  const targetLean = Math.abs(steer) > 0.01 ? steer * 0.55 + velLean * 0.45 : velLean;
  state.carveLean += (targetLean - state.carveLean) * (1 - Math.exp(-8.5 * dt));

  // Target forward speed gently scales with distance + boost + tuck
  const distanceRamp = Math.min(1, state.distance / 2400);
  const targetSpeed =
    BASE_SPEED +
    distanceRamp * (MAX_BASE_SPEED - BASE_SPEED) +
    (state.boostTimer > 0 ? BOOST_BONUS_SPEED : 0) +
    (input.tuck && state.grounded ? TUCK_BONUS_SPEED : 0);

  state.speed += (targetSpeed - state.speed) * (1 - Math.exp(-2.8 * dt));

  // Advance longitudinal & lateral position
  const prevS = state.s;
  const prevY = state.y;
  state.s += state.speed * dt;
  state.u += state.vu * dt;

  const deltaS = state.s - prevS;
  state.distance += deltaS;
  state.score += deltaS * (1 + (state.flowCombo - 1) * 0.25);

  // Check jump execution (with coyote + input buffer)
  if (state.jumpBufferTimer > 0 && state.coyoteTimer > 0) {
    const slopeVy = sample.dy * state.speed;
    state.vy = Math.max(slopeVy, -4) + JUMP_IMPULSE;
    state.grounded = false;
    state.coyoteTimer = 0;
    state.jumpBufferTimer = 0;
    state.airTime = 0;
    state.flipAngle = 0;
    state.flipsInJump = 0;
    state.airCarveTime = 0;
    state.airCarveTurns = 0;
    state.airLastCarveDir = 0;
    state.airTuckTime = 0;
    state.airTuckHeld = false;
    state.lastEvent = { type: 'jump', value: 1, seq: state.lastEvent.seq + 1 };
  }

  // Vertical integration
  const terrainY = getTerrainHeightAt(state.s, state.u);
  const nextSample = sampleRidge(state.s);
  const slopeFollowY = nextSample.dy * state.speed;

  if (state.grounded) {
    state.airTuckHeld = false;
    // Check if going fast over a steep drop-off (crest launch!)
    const prevTerrainY = getTerrainHeightAt(prevS, state.u);
    const dropRate = (terrainY - prevTerrainY) / dt;
    if (prevY - terrainY > 0.65 && state.vy - dropRate > 3.5) {
      state.grounded = false;
      state.vy = Math.max(-2, slopeFollowY * 0.7);
      state.airTime = 0;
      state.flipAngle = 0;
      state.flipsInJump = 0;
      state.airCarveTime = 0;
      state.airCarveTurns = 0;
      state.airLastCarveDir = 0;
      state.airTuckTime = 0;
    } else {
      state.y = terrainY;
      state.vy = slopeFollowY;
    }
  } else {
    // Airborne physics
    state.airTime += dt;
    state.airTuckHeld = input.tuck;
    const gravityScale = input.tuck ? 1.55 : 1.0;
    state.vy -= GRAVITY * gravityScale * dt;
    state.y += state.vy * dt;

    let airborneTrickTriggered = false;

    // Mid-air carve / switch-carve detection while steering in the air
    if (Math.abs(steer) > 0.35) {
      const dir = steer > 0 ? 1 : -1;
      state.airCarveTime += dt;
      if (state.airLastCarveDir === 0 && state.airCarveTime >= 0.18) {
        state.airLastCarveDir = dir;
        state.airCarveTurns = 1;
        airborneTrickTriggered = true;
      } else if (
        state.airLastCarveDir !== 0 &&
        dir !== state.airLastCarveDir &&
        state.airCarveTime >= 0.3 &&
        state.airCarveTurns < 2
      ) {
        state.airLastCarveDir = dir;
        state.airCarveTurns = 2;
        airborneTrickTriggered = true;
      }
    }

    // Mid-air aero grab / tuck detection
    if (input.tuck) {
      const prevTuck = state.airTuckTime;
      state.airTuckTime += dt;
      if (prevTuck < 0.15 && state.airTuckTime >= 0.15) {
        airborneTrickTriggered = true;
      }
    }

    // Mid-air backflip rotation when holding jump
    if (input.jumpHeld && state.airTime > 0.05) {
      const prevFlips = Math.floor(Math.abs(state.flipAngle) / (Math.PI * 2));
      state.flipAngle += FLIP_SPEED_RAD * dt;
      const nowFlips = Math.floor(Math.abs(state.flipAngle + 0.55) / (Math.PI * 2));
      if (nowFlips > state.flipsInJump) {
        state.flipsInJump = nowFlips;
        airborneTrickTriggered = true;
        state.lastEvent = {
          type: 'flip',
          value: nowFlips,
          seq: state.lastEvent.seq + 1,
        };
      } else if (nowFlips > prevFlips) {
        state.flipsInJump = nowFlips;
      }
    } else if (state.airTime > 0.14) {
      // Gently level out toward nearest full rotation when jump is released
      const norm = normalizeAngle(state.flipAngle);
      state.flipAngle -= norm * (1 - Math.exp(-7.0 * dt));
    }

    if (airborneTrickTriggered) {
      const didGrab = state.airTuckTime >= 0.15;
      const airTitle = buildAirborneTrickTitle(
        state.flipsInJump,
        state.airCarveTurns,
        didGrab
      );
      if (airTitle) {
        const preview = evaluateLandedTricks({
          completedFlips: state.flipsInJump,
          didAirCarve: state.airCarveTurns >= 1,
          didSwitchCarve: state.airCarveTurns >= 2,
          didAeroGrab: didGrab,
          currentCombo: state.flowCombo,
        });
        state.lastTrickSummary = {
          seq: (state.lastTrickSummary?.seq ?? 0) + 1,
          title: airTitle,
          combo: preview.newCombo,
          points: preview.bonusPoints,
          airborne: true,
        };
        if (state.lastEvent.type !== 'flip') {
          state.lastEvent = {
            type: 'trick',
            value: preview.trickCount,
            seq: state.lastEvent.seq + 1,
          };
        }
      }
    }

    // Touchdown check
    if (state.y <= terrainY) {
      const normAngle = Math.abs(normalizeAngle(state.flipAngle));
      // Check if rider landed off the cliff edge!
      const localHw = getRidgeHalfWidth(state.s);
      if (Math.abs(state.u) > localHw + 1.5) {
        state.y = terrainY;
        state.crashed = true;
        state.crashReason = 'cliff';
        state.lastEvent = { type: 'crash', value: 1, seq: state.lastEvent.seq + 1 };
        return state;
      }

      // Check flip wipeout vs clean boost landing (generous angle forgiveness)
      if (normAngle > 1.65 && state.airTime > 0.35) {
        state.y = terrainY;
        state.crashed = true;
        state.crashReason = 'wipeout';
        state.lastEvent = { type: 'crash', value: 1, seq: state.lastEvent.seq + 1 };
        return state;
      }

      const completedFlips = Math.floor((Math.abs(state.flipAngle) + 1.1) / (Math.PI * 2));
      const summary = evaluateLandedTricks({
        completedFlips,
        didAirCarve: state.airCarveTurns >= 1,
        didSwitchCarve: state.airCarveTurns >= 2,
        didAeroGrab: state.airTuckTime >= 0.15,
        currentCombo: state.flowCombo,
      });

      state.y = terrainY;
      state.grounded = true;
      state.vy = nextSample.dy * state.speed;
      state.flipAngle = 0;
      state.airTuckHeld = false;

      if (summary.trickCount >= 1) {
        state.totalFlips += completedFlips;
        state.flowCombo = summary.newCombo;
        state.flowTimer = 6.5;
        state.score += summary.bonusPoints;
        if (summary.grantsBoost) {
          state.boostTimer = 2.6;
          state.speed = Math.min(44, state.speed + 6.8);
        }
        state.lastTrickSummary = {
          seq: (state.lastTrickSummary?.seq ?? 0) + 1,
          title: summary.title,
          combo: summary.newCombo,
          points: summary.bonusPoints,
          airborne: false,
        };
        state.lastEvent = {
          type: summary.grantsBoost ? 'boost' : 'trick',
          value: Math.max(1, completedFlips || summary.trickCount),
          seq: state.lastEvent.seq + 1,
        };
      } else {
        state.lastEvent = { type: 'land', value: 1, seq: state.lastEvent.seq + 1 };
      }

      state.flipsInJump = 0;
      state.airCarveTime = 0;
      state.airCarveTurns = 0;
      state.airLastCarveDir = 0;
      state.airTuckTime = 0;
    }
  }

  // Cliff edge fall check when grounded (generous lip margin)
  const currentHw = getRidgeHalfWidth(state.s);
  if (state.grounded && Math.abs(state.u) > currentHw + 1.35) {
    state.grounded = false;
    // Slight outward push over cliff
    state.vy = Math.min(state.vy, -3);
  }
  // If far off cliff and fallen well below ridge center
  if (Math.abs(state.u) > currentHw + 3.0 && state.y < nextSample.y - 6.5) {
    state.crashed = true;
    state.crashReason = 'cliff';
    state.lastEvent = { type: 'crash', value: 1, seq: state.lastEvent.seq + 1 };
    return state;
  }

  // Check collisions with nearby props (ramps, motes, rocks, flora)
  const props = propCache.getNearbyProps(state.s, 4, 8);
  const riderHeightAboveTerrain = state.y - terrainY;

  for (let i = 0; i < props.length; i++) {
    const p = props[i];
    if (p.type === 'arch' || p.type === 'monolith') continue;

    const ds = Math.abs(state.s - p.s);
    const du = Math.abs(state.u - p.u);

    if (p.type === 'mote') {
      if (p.collected) continue;
      const moteY = getTerrainHeightAt(p.s, p.u) + p.height;
      const dy = Math.abs(state.y + 0.7 - moteY);
      if (ds < 2.2 && du < 1.9 && dy < 2.2) {
        p.collected = true;
        state.motes += 1;
        state.flowTimer = Math.max(state.flowTimer, 4.5);
        state.score += 45 * state.flowCombo;
        state.lastEvent = { type: 'mote', value: state.motes, seq: state.lastEvent.seq + 1 };
      }
      continue;
    }

    if (p.type === 'ramp') {
      if (
        state.grounded &&
        Math.abs(state.s - (p.s + 1.1)) < 1.6 &&
        du < p.radius + 0.45
      ) {
        state.grounded = false;
        state.vy = Math.max(state.vy, 0) + RAMP_LAUNCH_IMPULSE;
        state.y += 0.45;
        state.airTime = 0;
        state.flipAngle = 0;
        state.flipsInJump = 0;
        state.airCarveTime = 0;
        state.airCarveTurns = 0;
        state.airLastCarveDir = 0;
        state.airTuckTime = 0;
        state.boostTimer = Math.max(state.boostTimer, 1.2);
        state.lastEvent = { type: 'jump', value: 2, seq: state.lastEvent.seq + 1 };
      }
      continue;
    }

    if (p.type === 'rock') {
      // Forgiving rock hitbox (~62% of visual radius), cleanly jumpable
      const hitRadius = p.radius * 0.62 + 0.26;
      if (
        ds < hitRadius + 0.35 &&
        du < hitRadius &&
        riderHeightAboveTerrain < p.height * 0.72
      ) {
        state.crashed = true;
        state.crashReason = 'rock';
        state.lastEvent = { type: 'crash', value: 1, seq: state.lastEvent.seq + 1 };
        return state;
      }
    }

    if (p.type === 'flora') {
      // Edge desert pines gently brush speed instead of ending the run
      const brushRadius = p.radius * 0.65 + 0.25;
      if (
        ds < brushRadius + 0.3 &&
        du < brushRadius &&
        riderHeightAboveTerrain < p.height * 0.72
      ) {
        state.speed = Math.max(16.5, state.speed * 0.96);
      }
    }
  }

  return state;
}
