import test from 'node:test';
import assert from 'node:assert/strict';
import {
  SEGMENT_LENGTH,
  generateSegmentProps,
  getRidgeHalfWidth,
  getTerrainHeightAt,
  sampleRidge,
  trackToWorld,
} from './spline';
import {
  PropCache,
  createInitialRiderState,
  stepRiderPhysics,
} from './physics';
import {
  DAWN_TO_DUSK_DISTANCE,
  getAtmosphereAtDistance,
  getSolarCycleAtDistance,
  getSolarPhaseLabel,
  getSolarTimeString,
} from './weather';
import { DepthOfFieldShader } from './dofFilter';
import {
  CHALLENGE_REWARDS,
  getChallengeProgress,
  getDailyChallenge,
  isChallengeMet,
} from './challenges';
import { computeTouchDragSteer } from './touchControls';
import { computeSandDustEmission } from './dust';
import { ZenSepiaShader, applyZenSepiaRgb } from './zenFilter';
import {
  CarveTrailNode,
  TRAIL_PERSISTENCE_SECONDS,
  computeCarveIntensity,
  computePathNormalXZ,
  computeTrailHalfWidth,
  computeTrailOpacity,
  pruneExpiredTrailNodes,
} from './carveTrail';
import { buildAirborneTrickTitle, evaluateLandedTricks } from './tricks';
import {
  MOTE_COLLECT_PEAK_GAIN,
  MUSIC_BUS_GAIN,
  computeWeatherAudioMix,
} from './audioMix';
import {
  INITIAL_RIDGE_S,
  computePersonalBestMarkerState,
  distanceToTrackS,
  resolvePersonalBestMarkerDistance,
} from './personalBest';
import { updateAndGetStreak } from './streak';
import {
  addBazaarCurrency,
  getBazaarCurrency,
  getUnlockedItems,
  unlockBazaarItem,
} from './bazaar';
import type { InputState } from './types';

const IDLE_INPUT: InputState = {
  left: false,
  right: false,
  jumpHeld: false,
  jumpJustPressed: false,
  tuck: false,
  pointerSteer: 0,
};

test('ridge spline tangent and screen-right vector remain orthogonal', () => {
  for (let s = 0; s <= 1200; s += 35) {
    const sample = sampleRidge(s);
    const dot = sample.dx * sample.rightX + 1 * sample.rightZ;
    assert.ok(Math.abs(dot) < 1e-6, `Expected orthogonal vectors at s=${s}, got ${dot}`);
    const rLen = Math.hypot(sample.rightX, sample.rightZ);
    assert.ok(Math.abs(rLen - 1) < 1e-6, `Expected unit right vector at s=${s}`);
  }
});

test('terrain drops steeply outside ridge halfWidth', () => {
  const s = 150;
  const hw = sampleRidge(s).halfWidth;
  const centerY = getTerrainHeightAt(s, 0);
  const edgeY = getTerrainHeightAt(s, hw);
  const cliffY = getTerrainHeightAt(s, hw + 5);
  assert.ok(centerY > edgeY, 'Ridge center should be gently crowned above edge');
  assert.ok(cliffY < edgeY - 10, 'Cliff should plunge steeply beyond halfWidth');
});

test('trackToWorld maps positive u to screen-right (+X when straight)', () => {
  const pLeft = trackToWorld(0, -3);
  const pRight = trackToWorld(0, 3);
  assert.ok(pRight.x > pLeft.x, 'Positive u must correspond to +X screen right');
});

test('opening runway survives first 3 seconds with zero input', () => {
  const rider = createInitialRiderState();
  const cache = new PropCache();
  // Simulate 3.5 seconds at 60Hz with zero input
  for (let i = 0; i < 210; i++) {
    stepRiderPhysics(rider, IDLE_INPUT, 1 / 60, cache);
  }
  assert.equal(rider.crashed, false, 'Rider should survive opening runway without input');
  assert.ok(rider.distance > 65, `Expected >65m traveled, got ${rider.distance}`);
});

test('carving right increases lateral u and carving left decreases u', () => {
  const cache = new PropCache();
  const riderRight = createInitialRiderState();
  for (let i = 0; i < 40; i++) {
    stepRiderPhysics(riderRight, { ...IDLE_INPUT, right: true }, 1 / 60, cache);
  }
  assert.ok(riderRight.u > 2.0, `Expected positive u when steering right, got ${riderRight.u}`);

  const riderLeft = createInitialRiderState();
  for (let i = 0; i < 40; i++) {
    stepRiderPhysics(riderLeft, { ...IDLE_INPUT, left: true }, 1 / 60, cache);
  }
  assert.ok(riderLeft.u < -2.0, `Expected negative u when steering left, got ${riderLeft.u}`);
});

test('releasing steering preserves smooth carving glide momentum', () => {
  const cache = new PropCache();
  const rider = createInitialRiderState();
  // Carve right for 0.4s to build lateral velocity
  for (let i = 0; i < 24; i++) {
    stepRiderPhysics(rider, { ...IDLE_INPUT, right: true }, 1 / 60, cache);
  }
  const peakVu = rider.vu;
  assert.ok(peakVu > 6, `Expected substantial lateral carve speed, got ${peakVu}`);

  // Release steering and step 6 frames (0.1s): glide should stay smooth and non-zero
  let prevVu = peakVu;
  for (let i = 0; i < 6; i++) {
    stepRiderPhysics(rider, IDLE_INPUT, 1 / 60, cache);
    assert.ok(rider.vu > 0, 'Lateral glide velocity should not snap to zero');
    assert.ok(Math.abs(rider.vu - prevVu) < 1.8, 'Lateral glide deceleration should be smooth per frame');
    prevVu = rider.vu;
  }
  assert.ok(rider.vu > peakVu * 0.55, `Expected silky sand glide carryover, got ${rider.vu} vs peak ${peakVu}`);
});

test('holding jump performs backflip and grants speed boost on clean landing', () => {
  const rider = createInitialRiderState();
  const cache = new PropCache();
  // Jump and hold long enough for a clean backflip
  rider.vy = 22; // simulate ramp-scale airtime
  rider.grounded = false;
  rider.y += 0.5;

  let boosted = false;
  for (let i = 0; i < 160; i++) {
    // Hold jump until 1 flip is completed, then release to level out
    const hold = rider.flipsInJump < 1;
    stepRiderPhysics(rider, { ...IDLE_INPUT, jumpHeld: hold }, 1 / 60, cache);
    if (rider.boostTimer > 0 && rider.grounded) {
      boosted = true;
      break;
    }
  }

  assert.equal(rider.crashed, false, 'Clean single backflip should not crash');
  assert.equal(boosted, true, 'Landing a backflip must trigger speed boost');
  assert.ok(rider.totalFlips >= 1, 'Total flips counter should increment');
  assert.ok(rider.flowCombo >= 2, 'Flow combo should increase on flip landing');
});

test('falling off cliff edge triggers cliff crash', () => {
  const rider = createInitialRiderState();
  const cache = new PropCache();
  // Steer hard off the right cliff
  for (let i = 0; i < 240; i++) {
    stepRiderPhysics(rider, { ...IDLE_INPUT, right: true }, 1 / 60, cache);
    if (rider.crashed) break;
  }
  assert.equal(rider.crashed, true);
  assert.equal(rider.crashReason, 'cliff');
});

test('prop generation leaves opening segments obstacle-free', () => {
  for (let seg = 0; seg < 4; seg++) {
    const props = generateSegmentProps(seg);
    const hazards = props.filter((p) => p.type === 'rock' || p.type === 'flora');
    assert.equal(hazards.length, 0, `Segment ${seg} must have no hazards`);
    assert.ok(SEGMENT_LENGTH > 0);
  }
});

test('dynamic weather cycles smoothly across all 4 desert moods', () => {
  const clear = getAtmosphereAtDistance(50, 'dynamic');
  const sandstorm = getAtmosphereAtDistance(420, 'dynamic');
  const monsoon = getAtmosphereAtDistance(800, 'dynamic');
  const starlight = getAtmosphereAtDistance(1200, 'dynamic');

  assert.equal(clear.weather, 'clear');
  assert.equal(sandstorm.weather, 'sandstorm');
  assert.ok(sandstorm.sandstormAmount > 0.8);
  assert.equal(monsoon.weather, 'monsoon');
  assert.ok(monsoon.rainAmount > 0.8);
  assert.equal(starlight.weather, 'starlight');
  assert.ok(starlight.starAmount > 0.8);
});

test('daily procedural challenge is deterministic per date and spans both metrics', () => {
  const a1 = getDailyChallenge('2026-11-28');
  const a2 = getDailyChallenge('2026-11-28');
  assert.deepEqual(a1, a2, 'Same dateKey must generate identical daily challenge');
  assert.ok(CHALLENGE_REWARDS[a1.badgeId], 'Challenge badge must exist in reward catalog');
  assert.ok(a1.target > 0);

  const metricsSeen = new Set<string>();
  const badgesSeen = new Set<string>();
  for (let day = 1; day <= 30; day++) {
    const key = `2026-11-${String(day).padStart(2, '0')}`;
    const c = getDailyChallenge(key);
    metricsSeen.add(c.metric);
    badgesSeen.add(c.badgeId);
  }
  assert.equal(metricsSeen.has('distance'), true, 'Daily generator must produce distance trials');
  assert.equal(metricsSeen.has('motes'), true, 'Daily generator must produce mote trials');
  assert.ok(badgesSeen.size >= 3, 'Daily generator should award varied badges across days');
});

test('challenge progress and threshold completion evaluate accurately', () => {
  const challenge = getDailyChallenge('2026-11-28');
  if (challenge.metric === 'distance') {
    assert.equal(isChallengeMet(challenge, challenge.target - 1, 99), false);
    assert.equal(isChallengeMet(challenge, challenge.target, 0), true);
    assert.equal(getChallengeProgress(challenge, 145.6, 5), 146);
  } else {
    assert.equal(isChallengeMet(challenge, 9999, challenge.target - 1), false);
    assert.equal(isChallengeMet(challenge, 0, challenge.target), true);
    assert.equal(getChallengeProgress(challenge, 450, 7), 7);
  }
});

test('progressive light-shifting transitions desert skybox from dawn to dusk by distance', () => {
  const dawn = getSolarCycleAtDistance(0);
  const morning = getSolarCycleAtDistance(340);
  const afternoon = getSolarCycleAtDistance(700);
  const golden = getSolarCycleAtDistance(1015);
  const dusk = getSolarCycleAtDistance(DAWN_TO_DUSK_DISTANCE);

  assert.equal(dawn.phase, 'dawn');
  assert.equal(dawn.progress, 0);
  assert.equal(morning.phase, 'morning');
  assert.equal(afternoon.phase, 'afternoon');
  assert.equal(golden.phase, 'golden');
  assert.equal(dusk.phase, 'dusk');
  assert.equal(dusk.progress, 1);

  assert.ok(dawn.skyTop !== dusk.skyTop, 'Sky zenith color must shift from dawn to dusk');
  assert.ok(dawn.skyHorizon !== dusk.skyHorizon, 'Sky horizon color must shift from dawn to dusk');
  assert.ok(afternoon.sunElevation > dawn.sunElevation && afternoon.sunElevation > dusk.sunElevation, 'Sun should arc higher at midday than dawn or dusk');
  assert.ok(dusk.sunAzimuthX > dawn.sunAzimuthX, 'Sun should sweep horizontally across the sky from dawn to dusk');

  // Even when locked to clear weather, atmosphere reflects dawn-to-dusk skybox shift
  const clearDawn = getAtmosphereAtDistance(0, 'clear');
  const clearDusk = getAtmosphereAtDistance(DAWN_TO_DUSK_DISTANCE, 'clear');
  assert.equal(clearDawn.solarPhase, 'dawn');
  assert.equal(clearDusk.solarPhase, 'dusk');
  assert.notEqual(clearDawn.skyTop, clearDusk.skyTop);
  assert.notEqual(clearDawn.skyHorizon, clearDusk.skyHorizon);
});

test('mobile touch drag steering is responsive and re-centers anchor on reversal', () => {
  // Inside tiny deadzone -> zero steer
  const idle = computeTouchDragSteer(200, 203, 52, 4);
  assert.equal(idle.steer, 0);
  assert.equal(idle.isDragging, false);

  // Small 30px thumb slide -> strong immediate right carve
  const gentleRight = computeTouchDragSteer(200, 230, 52, 4);
  assert.equal(gentleRight.isDragging, true);
  assert.ok(gentleRight.steer > 0.5 && gentleRight.steer < 1);

  // Far right drag (140px past start) clamps anchor within maxLag (56px)
  const farRight = computeTouchDragSteer(200, 340, 52, 4);
  assert.equal(farRight.steer, 1);
  assert.equal(farRight.nextAnchorX, 284);

  // Pulling thumb back left by 10px from 340 -> 330 reduces steer immediately instead of staying pegged
  const pullBack = computeTouchDragSteer(farRight.nextAnchorX, 330, 52, 4);
  assert.ok(pullBack.steer < 1, `Expected steer < 1 immediately on pull-back, got ${pullBack.steer}`);

  // Swiping past anchor to 260 steers left immediately
  const reverseLeft = computeTouchDragSteer(farRight.nextAnchorX, 260, 52, 4);
  assert.ok(reverseLeft.steer < 0, `Expected negative steer on reversal, got ${reverseLeft.steer}`);
});

test('sand dust emission scales with speed, sharp turns, and jumps', () => {
  const slowCruise = computeSandDustEmission({
    speed: 18,
    grounded: true,
    carveLean: 0,
    boostActive: false,
    airTime: 0,
    justJumped: false,
    justLanded: false,
  });
  const fastCruise = computeSandDustEmission({
    speed: 30,
    grounded: true,
    carveLean: 0,
    boostActive: true,
    airTime: 0,
    justJumped: false,
    justLanded: false,
  });
  const sharpCarve = computeSandDustEmission({
    speed: 26,
    grounded: true,
    carveLean: 0.9,
    boostActive: false,
    airTime: 0,
    justJumped: false,
    justLanded: false,
  });
  const jumpTakeoff = computeSandDustEmission({
    speed: 24,
    grounded: false,
    carveLean: 0.1,
    boostActive: false,
    airTime: 0.02,
    justJumped: true,
    justLanded: false,
  });

  assert.ok(fastCruise.ratePerSec > slowCruise.ratePerSec * 4, 'High speed should emit much more dust than slow cruise');
  assert.ok(sharpCarve.ratePerSec > fastCruise.ratePerSec, 'Sharp turns should intensify sand dust emission');
  assert.ok(sharpCarve.spread > slowCruise.spread, 'Sharp turns should widen dust spread');
  assert.ok(jumpTakeoff.burstCount >= 15, 'Jumps must trigger an immediate sand dust burst');
});

test('ridge keeps generous carving width past 260m and flora stays outer edge', () => {
  for (let s = 0; s <= 600; s += 20) {
    assert.ok(getRidgeHalfWidth(s) >= 6.0, `Expected ridge halfWidth >= 6.0m at s=${s}`);
  }
  for (let seg = 4; seg < 20; seg++) {
    const props = generateSegmentProps(seg);
    const flora = props.filter((p) => p.type === 'flora');
    for (const tree of flora) {
      const hw = getRidgeHalfWidth(tree.s);
      assert.ok(Math.abs(tree.u) >= hw * 0.72, 'Flora should stay along outer ridge margin');
    }
  }
});

test('ZenSepia filter desaturates vibrant colors and shifts toward warm sepia tone', () => {
  assert.equal(ZenSepiaShader.uniforms.uIntensity.value, 0.0);
  assert.ok(ZenSepiaShader.fragmentShader.includes('uIntensity'));

  // At intensity 0, colors are unchanged
  assert.deepEqual(applyZenSepiaRgb(0.36, 0.65, 0.8, 0), [0.36, 0.65, 0.8]);

  // Vibrant sky blue -> desaturated and warmed (R >= G >= B, chroma sharply reduced)
  const skyIn: [number, number, number] = [0.25, 0.66, 0.86];
  const skyOut = applyZenSepiaRgb(...skyIn, 1);
  const inChroma = Math.max(...skyIn) - Math.min(...skyIn);
  const outChroma = Math.max(...skyOut) - Math.min(...skyOut);
  assert.ok(outChroma < inChroma * 0.35, `Expected strong desaturation, got chroma ${outChroma} vs ${inChroma}`);
  assert.ok(skyOut[0] >= skyOut[1] && skyOut[1] >= skyOut[2], `Expected sepia warmth R>=G>=B, got ${skyOut}`);

  // Neutral mid-gray -> warm sepia tint (R > G > B)
  const grayOut = applyZenSepiaRgb(0.5, 0.5, 0.5, 1);
  assert.ok(grayOut[0] > grayOut[1] && grayOut[1] > grayOut[2], `Expected sepia gray R>G>B, got ${grayOut}`);
});

test('procedural sand-carving trail highlights sharp turns, keeps twist-free normals, and persists 4.2s', () => {
  const straight = computeCarveIntensity(0.0, 0.0, 24, false);
  const sharpRight = computeCarveIntensity(0.92, 11.5, 24, false);
  const sharpLeft = computeCarveIntensity(-0.92, -11.5, 24, false);

  assert.ok(straight.intensity < 0.05, 'Straight glide should have near-zero carve intensity');
  assert.ok(sharpRight.intensity > 0.78, `Sharp carve should yield high intensity, got ${sharpRight.intensity}`);
  assert.ok(sharpRight.signed > 0.7 && sharpLeft.signed < -0.7, 'Signed carve direction should distinguish left vs right turns');

  // Sharp turns produce wider trenches and stronger opacity than straight glides
  const straightW = computeTrailHalfWidth(straight.intensity, 0.1, 1);
  const sharpW = computeTrailHalfWidth(sharpRight.intensity, 0.1, 1);
  assert.ok(sharpW > straightW * 1.9, `Expected sharp turn width (${sharpW}) to clearly exceed straight width (${straightW})`);
  assert.equal(computeTrailHalfWidth(sharpRight.intensity, 0.1, 0), 0, 'Airborne board leaves no trench');

  const straightOp = computeTrailOpacity(0.2, straight.intensity, 1);
  const sharpOp = computeTrailOpacity(0.2, sharpRight.intensity, 1);
  assert.ok(sharpOp > straightOp * 1.45, 'Sharp turns should highlight visibly stronger than straight lines');
  assert.ok(computeTrailOpacity(0.92, sharpRight.intensity, 1) < sharpOp, 'Tail fades near end of persistence window');
  assert.equal(computeTrailOpacity(1.0, sharpRight.intensity, 1), 0, 'Expired trail reaches zero opacity');

  // Path normal remains perpendicular to travel vector and aligned with ridge right
  const normal = computePathNormalXZ(0, 0, 3, 4, 1, 0);
  const dotPath = 3 * normal.nx + 4 * normal.nz;
  assert.ok(Math.abs(dotPath) < 1e-6, 'Path normal must be orthogonal to movement direction');
  assert.ok(normal.nx > 0, 'Path normal must stay aligned with ridge right to prevent ribbon twist');

  // Temporal persistence pruning drops nodes older than TRAIL_PERSISTENCE_SECONDS
  const nodes: CarveTrailNode[] = [
    { x: 0, y: 0, z: 0, s: 0, nx: 1, nz: 0, createdAt: 0.5, carveIntensity: 0.5, carveSigned: 0.5, active: 1 },
    { x: 0, y: 0, z: 5, s: 5, nx: 1, nz: 0, createdAt: 3.0, carveIntensity: 0.8, carveSigned: 0.8, active: 1 },
    { x: 0, y: 0, z: 10, s: 10, nx: 1, nz: 0, createdAt: 5.0, carveIntensity: 0.2, carveSigned: 0.2, active: 1 },
  ];
  pruneExpiredTrailNodes(nodes, 0.5 + TRAIL_PERSISTENCE_SECONDS + 0.1);
  assert.equal(nodes.length, 2, 'Expired node (>4.2s old) should be pruned while newer nodes persist');
  assert.equal(nodes[0].createdAt, 3.0);
});

test('airborne trick movements build combo multiplier and add bonus score pop-up on landing', () => {
  const singleCarve = evaluateLandedTricks({
    completedFlips: 0,
    didAirCarve: true,
    didSwitchCarve: false,
    didAeroGrab: false,
    currentCombo: 1,
  });
  assert.equal(singleCarve.title, 'Air Carve');
  assert.equal(singleCarve.newCombo, 2);
  assert.equal(singleCarve.bonusPoints, 130);

  const chainedCombo = evaluateLandedTricks({
    completedFlips: 1,
    didAirCarve: true,
    didSwitchCarve: true,
    didAeroGrab: true,
    currentCombo: 2,
  });
  assert.equal(chainedCombo.title, 'Backflip + Switch Carve + Aero Grab');
  assert.equal(chainedCombo.newCombo, 6);
  assert.equal(chainedCombo.grantsBoost, true);
  assert.ok(chainedCombo.bonusPoints >= 1800);
  assert.equal(buildAirborneTrickTitle(1, 1, true), 'Backflip + Air Carve + Aero Grab');

  // Physics integration: jump, steer in air + tuck grab -> lands with increased combo & landed popup
  const rider = createInitialRiderState();
  const cache = new PropCache();
  stepRiderPhysics(rider, { ...IDLE_INPUT, jumpJustPressed: true, jumpHeld: false }, 1 / 60, cache);
  assert.equal(rider.grounded, false);

  let landedTrickSeen = false;
  for (let i = 0; i < 120; i++) {
    stepRiderPhysics(
      rider,
      { ...IDLE_INPUT, right: true, tuck: i < 20 },
      1 / 60,
      cache
    );
    if (rider.grounded && rider.lastTrickSummary && !rider.lastTrickSummary.airborne) {
      landedTrickSeen = true;
      break;
    }
  }
  assert.equal(landedTrickSeen, true, 'Landing an airborne carve/grab should produce a landed trick summary');
  assert.ok(rider.flowCombo >= 2, `Expected combo multiplier >= 2, got ${rider.flowCombo}`);
  assert.ok((rider.lastTrickSummary?.points ?? 0) > 0, 'Landed trick summary must award positive bonus points');
});

test('DesertAudioEngine weather mix crossfades breeze, storm wind, and muffled sandstorm layers', () => {
  const clearMix = computeWeatherAudioMix({
    weather: 'clear',
    grounded: true,
    speed: 24,
    boostActive: false,
  });
  const stormMix = computeWeatherAudioMix({
    weather: 'monsoon',
    grounded: true,
    speed: 24,
    boostActive: false,
  });
  const sandstormMix = computeWeatherAudioMix({
    weather: 'sandstorm',
    grounded: true,
    speed: 24,
    boostActive: false,
  });
  const starlightMix = computeWeatherAudioMix({
    weather: 'starlight',
    grounded: true,
    speed: 24,
    boostActive: false,
  });

  // Clear highlights soft breeze over storm/muffle while staying subtle under music
  assert.ok(clearMix.breezeGain > stormMix.breezeGain, 'Clear weather should emphasize soft breeze');
  assert.equal(clearMix.sandstormMuffleGain, 0);
  assert.equal(clearMix.rainGain, 0);

  // Monsoon/Squall highlights storm wind + rain patter while staying far below music bus
  assert.ok(stormMix.stormWindGain > clearMix.stormWindGain * 1.2, 'Storm weather must intensify wind');
  assert.ok(stormMix.rainGain > 0.004, 'Storm weather must fade in rain layer');

  // Sandstorm adds muffled low-pass silt + drone and softly veils music cutoff
  assert.ok(sandstormMix.sandstormMuffleGain > 0.012, 'Sandstorm must activate muffled silt layer');
  assert.ok(sandstormMix.sandstormDroneGain > 0.004, 'Sandstorm must activate muffled resonant drone');
  assert.ok(sandstormMix.musicCutoffFreq < clearMix.musicCutoffFreq * 0.9, 'Sandstorm must muffle music high frequencies');

  // Starlight activates celestial nocturnal pad
  assert.ok(starlightMix.starlightPadGain > 0.005 && clearMix.starlightPadGain === 0);

  // Music-first mix hierarchy: weather layers and mote pickup chime remain well below main music bus
  assert.ok(MUSIC_BUS_GAIN >= 0.65, 'Main relaxing music bus should remain prominent');
  assert.ok(MOTE_COLLECT_PEAK_GAIN <= 0.05, 'Point collecting chime must be gentle beneath relaxing music');
  assert.ok(clearMix.breezeGain < MUSIC_BUS_GAIN * 0.18);
  assert.ok(stormMix.stormWindGain < MUSIC_BUS_GAIN * 0.25);
  assert.ok(stormMix.rainGain < MUSIC_BUS_GAIN * 0.2);
  assert.ok(sandstormMix.sandstormMuffleGain < MUSIC_BUS_GAIN * 0.25);

  // Mid-point blend between clear and sandstorm crossfades smoothly
  const crossfadeMix = computeWeatherAudioMix({
    weather: 'clear',
    grounded: true,
    speed: 24,
    boostActive: false,
    sandstormAmount: 0.5,
    windStrength: 0.6,
  });
  assert.ok(
    crossfadeMix.sandstormMuffleGain > 0 &&
      crossfadeMix.sandstormMuffleGain < sandstormMix.sandstormMuffleGain,
    'Crossfade midpoint must smoothly interpolate muffled layer'
  );
});

test('personal best marker resolves high-score distance and smoothly fades on approach and pass', () => {
  // No prior run -> hidden (0)
  assert.equal(resolvePersonalBestMarkerDistance(0, 0), 0);
  assert.equal(resolvePersonalBestMarkerDistance(3, 4), 0);

  // High score run distance takes priority over longest distance
  assert.equal(resolvePersonalBestMarkerDistance(340, 520), 340);
  // Migrated saves without bestScoreDistance fall back to bestDistance
  assert.equal(resolvePersonalBestMarkerDistance(0, 410), 410);

  // Track coordinate aligns with starting ridge offset
  assert.equal(distanceToTrackS(250), INITIAL_RIDGE_S + 250);

  const approaching = computePersonalBestMarkerState({
    riderDistance: 215,
    markerDistance: 250,
    elapsed: 1.0,
  });
  assert.equal(approaching.visible, true);
  assert.equal(approaching.passed, false);
  assert.ok(approaching.silhouetteOpacity > 0.2 && approaching.silhouetteOpacity <= 0.42);
  assert.ok(approaching.groundOpacity > 0.3 && approaching.groundOpacity <= 0.54);

  const justPassed = computePersonalBestMarkerState({
    riderDistance: 252,
    markerDistance: 250,
    elapsed: 1.5,
  });
  assert.equal(justPassed.passed, true);
  assert.equal(justPassed.visible, true);

  const farBehind = computePersonalBestMarkerState({
    riderDistance: 280,
    markerDistance: 250,
    elapsed: 2.0,
  });
  assert.equal(farBehind.passed, true);
  assert.equal(farBehind.visible, false);
  assert.equal(farBehind.silhouetteOpacity, 0);
});

test('bazaar currency accumulation and item unlocking logic', () => {
  if (typeof window !== 'undefined' && window.localStorage) {
    localStorage.clear();
    assert.equal(getBazaarCurrency(), 0);

    const added = addBazaarCurrency(500);
    assert.equal(added, 500);
    assert.equal(getBazaarCurrency(), 500);

    // Try unlocking item priced at 450 pts ('scarf-crimson')
    const unlocked = unlockBazaarItem('scarf-crimson', 450);
    assert.equal(unlocked, true);
    assert.equal(getBazaarCurrency(), 50); // remaining currency
    assert.equal(getUnlockedItems().includes('scarf-crimson'), true);

    // Try unlocking expensive item without sufficient funds ('board-gold' = 1800 pts)
    const failedUnlock = unlockBazaarItem('board-gold', 1800);
    assert.equal(failedUnlock, false);
    assert.equal(getUnlockedItems().includes('board-gold'), false);
  }
});

test('solar clock tracks time of day and labels across 1300m daylight shift', () => {
  // Test time strings
  assert.equal(getSolarTimeString(0.0), '5:45 AM'); // Dawn start
  assert.equal(getSolarTimeString(0.5), '1:38 PM'); // Afternoon / midday
  assert.equal(getSolarTimeString(1.0), '9:30 PM'); // Dusk end

  // Test phase labels
  assert.equal(getSolarPhaseLabel('dawn'), 'Dawn');
  assert.equal(getSolarPhaseLabel('morning'), 'Morning');
  assert.equal(getSolarPhaseLabel('afternoon'), 'Midday');
  assert.equal(getSolarPhaseLabel('golden'), 'Golden Hour');
  assert.equal(getSolarPhaseLabel('dusk'), 'Twilight Dusk');
});

test('DepthOfFieldShader provides optical Poisson disc bokeh for Photo Mode', () => {
  assert.equal(DepthOfFieldShader.name, 'DepthOfFieldShader');
  assert.ok('uEnabled' in DepthOfFieldShader.uniforms);
  assert.ok('uAperture' in DepthOfFieldShader.uniforms);
  assert.ok('uFocalRange' in DepthOfFieldShader.uniforms);
  assert.ok('uFocusPoint' in DepthOfFieldShader.uniforms);
  assert.ok('uAspect' in DepthOfFieldShader.uniforms);
  assert.ok(DepthOfFieldShader.fragmentShader.includes('POISSON'));
});

