import type { ActiveWeather, WeatherMode } from './types';

export type SolarPhase = 'dawn' | 'morning' | 'afternoon' | 'golden' | 'dusk';

export interface SolarCycleState {
  progress: number; // 0 (dawn) -> 1 (dusk)
  phase: SolarPhase;
  skyTop: string;
  skyMid: string;
  skyHorizon: string;
  fogColor: string;
  sunColor: string;
  sunDiscColor: string;
  sunIntensity: number;
  sunElevation: number;
  sunAzimuthX: number;
  sunGlowStrength: number;
  hemiSky: string;
  hemiGround: string;
  sandTint: string;
  cliffTint: string;
  mesaTint: string;
  duskStarBoost: number;
}

export interface AtmospherePalette {
  weather: ActiveWeather;
  solarPhase: SolarPhase;
  solarProgress: number;
  skyTop: string;
  skyMid: string;
  skyHorizon: string;
  fogColor: string;
  fogDensity: number;
  sunColor: string;
  sunDiscColor: string;
  sunIntensity: number;
  sunElevation: number;
  sunAzimuthX: number;
  sunGlowStrength: number;
  hemiSky: string;
  hemiGround: string;
  hemiIntensity: number;
  sandColor: string;
  cliffColor: string;
  mesaColor: string;
  sandRoughness: number;
  windStrength: number;
  sandstormAmount: number;
  rainAmount: number;
  starAmount: number;
  scarfGlow: number;
}

const WEATHER_PROFILES: Record<
  ActiveWeather,
  Omit<
    AtmospherePalette,
    | 'weather'
    | 'solarPhase'
    | 'solarProgress'
    | 'skyMid'
    | 'sunDiscColor'
    | 'sunElevation'
    | 'sunAzimuthX'
    | 'sunGlowStrength'
  > & { skyMid: string; solarWeight: number }
> = {
  clear: {
    // Sunlit alabaster desert dune against crisp high-desert turquoise-cyan & warm cream horizon
    skyTop: '#56cae0',
    skyMid: '#abdde2',
    skyHorizon: '#f5dec2',
    fogColor: '#ebd4b7',
    fogDensity: 0.0036,
    sunColor: '#fff2d6',
    sunIntensity: 1.9,
    hemiSky: '#b7ebf5',
    hemiGround: '#d89b66',
    hemiIntensity: 0.95,
    sandColor: '#f6ead7',
    cliffColor: '#9c7863',
    mesaColor: '#cbb29c',
    sandRoughness: 0.88,
    windStrength: 0.25,
    sandstormAmount: 0.08,
    rainAmount: 0,
    starAmount: 0,
    scarfGlow: 0.15,
    solarWeight: 0.88,
  },
  sandstorm: {
    // Golden-hour sirocco: terracotta dusk sky, glowing amber sand, swirling silt
    skyTop: '#c46b48',
    skyMid: '#de9460',
    skyHorizon: '#f3b777',
    fogColor: '#e6a86d',
    fogDensity: 0.0085,
    sunColor: '#ffd08a',
    sunIntensity: 1.65,
    hemiSky: '#f0b681',
    hemiGround: '#8c4c32',
    hemiIntensity: 0.9,
    sandColor: '#edd0ab',
    cliffColor: '#7c4c3a',
    mesaColor: '#ba7e5c',
    sandRoughness: 0.84,
    windStrength: 0.95,
    sandstormAmount: 1.0,
    rainAmount: 0,
    starAmount: 0.05,
    scarfGlow: 0.35,
    solarWeight: 0.36,
  },
  monsoon: {
    // Desert rain squall: cool slate-indigo clouds, darkened wet sand sheen, silver streaks
    skyTop: '#425b70',
    skyMid: '#6d8594',
    skyHorizon: '#9eb1ba',
    fogColor: '#8ea2ac',
    fogDensity: 0.0074,
    sunColor: '#d9e8f2',
    sunIntensity: 1.15,
    hemiSky: '#98b4c4',
    hemiGround: '#594e4a',
    hemiIntensity: 1.05,
    sandColor: '#c9bba8',
    cliffColor: '#5c5354',
    mesaColor: '#7c8b94',
    sandRoughness: 0.42, // wet sheen
    windStrength: 0.65,
    sandstormAmount: 0.12,
    rainAmount: 1.0,
    starAmount: 0,
    scarfGlow: 0.45,
    solarWeight: 0.32,
  },
  starlight: {
    // Starlit desert night: deep twilight indigo, luminous moonlit ivory dunes, warm lantern glow
    skyTop: '#161b36',
    skyMid: '#362e54',
    skyHorizon: '#564770',
    fogColor: '#3c3457',
    fogDensity: 0.0052,
    sunColor: '#dbe6ff',
    sunIntensity: 1.1,
    hemiSky: '#6874a8',
    hemiGround: '#3b2b3d',
    hemiIntensity: 0.85,
    sandColor: '#c8c4d8',
    cliffColor: '#48435e',
    mesaColor: '#51496b',
    sandRoughness: 0.78,
    windStrength: 0.32,
    sandstormAmount: 0.04,
    rainAmount: 0,
    starAmount: 1.0,
    scarfGlow: 0.95,
    solarWeight: 0.25,
  },
};

const WEATHER_ORDER: ActiveWeather[] = ['clear', 'sandstorm', 'monsoon', 'starlight'];

export const DAWN_TO_DUSK_DISTANCE = 1300;

interface SolarKeyframe extends Omit<SolarCycleState, 'progress'> {
  at: number;
}

const SOLAR_KEYFRAMES: SolarKeyframe[] = [
  {
    at: 0.0,
    phase: 'dawn',
    skyTop: '#5ca7cb',
    skyMid: '#c8b8d0',
    skyHorizon: '#f9ceb0',
    fogColor: '#edd2bd',
    sunColor: '#ffe0bd',
    sunDiscColor: '#ffe8ca',
    sunIntensity: 1.72,
    sunElevation: 14,
    sunAzimuthX: -94,
    sunGlowStrength: 0.42,
    hemiSky: '#b7dae9',
    hemiGround: '#cf8e63',
    sandTint: '#f7e7d4',
    cliffTint: '#9a7462',
    mesaTint: '#cbb09e',
    duskStarBoost: 0.06,
  },
  {
    at: 0.26,
    phase: 'morning',
    skyTop: '#53c7df',
    skyMid: '#aadde3',
    skyHorizon: '#f5dec2',
    fogColor: '#ebd4b7',
    sunColor: '#fff2d6',
    sunDiscColor: '#fff6de',
    sunIntensity: 1.94,
    sunElevation: 31,
    sunAzimuthX: -74,
    sunGlowStrength: 0.26,
    hemiSky: '#b7ebf5',
    hemiGround: '#d89b66',
    sandTint: '#f6ead7',
    cliffTint: '#9c7863',
    mesaTint: '#cbb29c',
    duskStarBoost: 0.0,
  },
  {
    at: 0.54,
    phase: 'afternoon',
    skyTop: '#4bb2d4',
    skyMid: '#a9d3d4',
    skyHorizon: '#f2d6b1',
    fogColor: '#e6cba9',
    sunColor: '#ffebc7',
    sunDiscColor: '#fff1d2',
    sunIntensity: 1.88,
    sunElevation: 43,
    sunAzimuthX: -32,
    sunGlowStrength: 0.24,
    hemiSky: '#aedde8',
    hemiGround: '#cf8e5a',
    sandTint: '#f5e4ca',
    cliffTint: '#9a7158',
    mesaTint: '#c7aa90',
    duskStarBoost: 0.0,
  },
  {
    at: 0.78,
    phase: 'golden',
    skyTop: '#646f9e',
    skyMid: '#d4876b',
    skyHorizon: '#f5b573',
    fogColor: '#de9f6d',
    sunColor: '#ffc078',
    sunDiscColor: '#ffcf8f',
    sunIntensity: 1.56,
    sunElevation: 20,
    sunAzimuthX: 28,
    sunGlowStrength: 0.46,
    hemiSky: '#cf978b',
    hemiGround: '#9c5638',
    sandTint: '#efccac',
    cliffTint: '#805246',
    mesaTint: '#b07a64',
    duskStarBoost: 0.16,
  },
  {
    at: 1.0,
    phase: 'dusk',
    skyTop: '#24274b',
    skyMid: '#8a4c6e',
    skyHorizon: '#e58761',
    fogColor: '#8d5b68',
    sunColor: '#ff9d6b',
    sunDiscColor: '#ffb182',
    sunIntensity: 1.18,
    sunElevation: 6,
    sunAzimuthX: 70,
    sunGlowStrength: 0.52,
    hemiSky: '#7c6795',
    hemiGround: '#54323f',
    sandTint: '#d4b5ba',
    cliffTint: '#594252',
    mesaTint: '#6c4d61',
    duskStarBoost: 0.58,
  },
];

function parseHex(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const n = parseInt(clean, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function lerpHex(a: string, b: string, t: number): string {
  const [ar, ag, ab] = parseHex(a);
  const [br, bg, bb] = parseHex(b);
  const r = Math.round(ar + (br - ar) * t);
  const g = Math.round(ag + (bg - ag) * t);
  const bl = Math.round(ab + (bb - ab) * t);
  return `#${((1 << 24) | (r << 16) | (g << 8) | bl).toString(16).slice(1)}`;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function smoothstep01(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return c * c * (3 - 2 * c);
}

/**
 * Computes the progressive dawn-to-dusk solar & skybox state based on run distance.
 * Smoothly advances from soft dawn (0m) -> crisp morning -> midday -> golden hour -> dusk (1300m+).
 */
export function getSolarCycleAtDistance(distance: number): SolarCycleState {
  const progress = Math.max(0, Math.min(1, distance / DAWN_TO_DUSK_DISTANCE));

  let left = SOLAR_KEYFRAMES[0];
  let right = SOLAR_KEYFRAMES[SOLAR_KEYFRAMES.length - 1];
  for (let i = 0; i < SOLAR_KEYFRAMES.length - 1; i++) {
    const a = SOLAR_KEYFRAMES[i];
    const b = SOLAR_KEYFRAMES[i + 1];
    if (progress >= a.at && progress <= b.at) {
      left = a;
      right = b;
      break;
    }
  }

  const span = Math.max(0.0001, right.at - left.at);
  const localT = smoothstep01((progress - left.at) / span);

  return {
    progress,
    phase: localT >= 0.5 ? right.phase : left.phase,
    skyTop: lerpHex(left.skyTop, right.skyTop, localT),
    skyMid: lerpHex(left.skyMid, right.skyMid, localT),
    skyHorizon: lerpHex(left.skyHorizon, right.skyHorizon, localT),
    fogColor: lerpHex(left.fogColor, right.fogColor, localT),
    sunColor: lerpHex(left.sunColor, right.sunColor, localT),
    sunDiscColor: lerpHex(left.sunDiscColor, right.sunDiscColor, localT),
    sunIntensity: lerp(left.sunIntensity, right.sunIntensity, localT),
    sunElevation: lerp(left.sunElevation, right.sunElevation, localT),
    sunAzimuthX: lerp(left.sunAzimuthX, right.sunAzimuthX, localT),
    sunGlowStrength: lerp(left.sunGlowStrength, right.sunGlowStrength, localT),
    hemiSky: lerpHex(left.hemiSky, right.hemiSky, localT),
    hemiGround: lerpHex(left.hemiGround, right.hemiGround, localT),
    sandTint: lerpHex(left.sandTint, right.sandTint, localT),
    cliffTint: lerpHex(left.cliffTint, right.cliffTint, localT),
    mesaTint: lerpHex(left.mesaTint, right.mesaTint, localT),
    duskStarBoost: lerp(left.duskStarBoost, right.duskStarBoost, localT),
  };
}

/**
 * Computes the blended atmosphere palette given traveled distance and user weather preference.
 * Combines weather profiles with the progressive dawn-to-dusk solar light shift.
 */
export function getAtmosphereAtDistance(
  distance: number,
  mode: WeatherMode = 'dynamic'
): AtmospherePalette {
  const safeDist = Math.max(0, distance);
  const solar = getSolarCycleAtDistance(safeDist);

  let weather: ActiveWeather;
  let skyTop: string;
  let skyMid: string;
  let skyHorizon: string;
  let fogColor: string;
  let fogDensity: number;
  let sunColor: string;
  let sunIntensity: number;
  let hemiSky: string;
  let hemiGround: string;
  let hemiIntensity: number;
  let sandColor: string;
  let cliffColor: string;
  let mesaColor: string;
  let sandRoughness: number;
  let windStrength: number;
  let sandstormAmount: number;
  let rainAmount: number;
  let starAmount: number;
  let scarfGlow: number;
  let solarWeight: number;

  if (mode !== 'dynamic') {
    const P = WEATHER_PROFILES[mode];
    weather = mode;
    skyTop = P.skyTop;
    skyMid = P.skyMid;
    skyHorizon = P.skyHorizon;
    fogColor = P.fogColor;
    fogDensity = P.fogDensity;
    sunColor = P.sunColor;
    sunIntensity = P.sunIntensity;
    hemiSky = P.hemiSky;
    hemiGround = P.hemiGround;
    hemiIntensity = P.hemiIntensity;
    sandColor = P.sandColor;
    cliffColor = P.cliffColor;
    mesaColor = P.mesaColor;
    sandRoughness = P.sandRoughness;
    windStrength = P.windStrength;
    sandstormAmount = P.sandstormAmount;
    rainAmount = P.rainAmount;
    starAmount = P.starAmount;
    scarfGlow = P.scarfGlow;
    solarWeight = P.solarWeight;
  } else {
    const cycleLength = 380;
    const rawIdx = Math.floor(safeDist / cycleLength);
    const frac = (safeDist % cycleLength) / cycleLength;

    const currentWeather = WEATHER_ORDER[rawIdx % WEATHER_ORDER.length];
    const nextWeather = WEATHER_ORDER[(rawIdx + 1) % WEATHER_ORDER.length];

    // Hold each weather steady for 75% of segment, blend smoothly in last 25%
    const blendT = frac > 0.75 ? smoothstep01((frac - 0.75) / 0.25) : 0;

    const A = WEATHER_PROFILES[currentWeather];
    const B = WEATHER_PROFILES[nextWeather];

    weather = blendT > 0.5 ? nextWeather : currentWeather;
    skyTop = lerpHex(A.skyTop, B.skyTop, blendT);
    skyMid = lerpHex(A.skyMid, B.skyMid, blendT);
    skyHorizon = lerpHex(A.skyHorizon, B.skyHorizon, blendT);
    fogColor = lerpHex(A.fogColor, B.fogColor, blendT);
    fogDensity = lerp(A.fogDensity, B.fogDensity, blendT);
    sunColor = lerpHex(A.sunColor, B.sunColor, blendT);
    sunIntensity = lerp(A.sunIntensity, B.sunIntensity, blendT);
    hemiSky = lerpHex(A.hemiSky, B.hemiSky, blendT);
    hemiGround = lerpHex(A.hemiGround, B.hemiGround, blendT);
    hemiIntensity = lerp(A.hemiIntensity, B.hemiIntensity, blendT);
    sandColor = lerpHex(A.sandColor, B.sandColor, blendT);
    cliffColor = lerpHex(A.cliffColor, B.cliffColor, blendT);
    mesaColor = lerpHex(A.mesaColor, B.mesaColor, blendT);
    sandRoughness = lerp(A.sandRoughness, B.sandRoughness, blendT);
    windStrength = lerp(A.windStrength, B.windStrength, blendT);
    sandstormAmount = lerp(A.sandstormAmount, B.sandstormAmount, blendT);
    rainAmount = lerp(A.rainAmount, B.rainAmount, blendT);
    starAmount = lerp(A.starAmount, B.starAmount, blendT);
    scarfGlow = lerp(A.scarfGlow, B.scarfGlow, blendT);
    solarWeight = lerp(A.solarWeight, B.solarWeight, blendT);
  }

  // Subtly blend the progressive dawn-to-dusk skybox & lighting shift into the active atmosphere
  const skyShift = solarWeight;
  const lightShift = solarWeight * 0.78;
  const terrainShift = solarWeight * 0.55;

  return {
    weather,
    solarPhase: solar.phase,
    solarProgress: solar.progress,
    skyTop: lerpHex(skyTop, solar.skyTop, skyShift),
    skyMid: lerpHex(skyMid, solar.skyMid, skyShift),
    skyHorizon: lerpHex(skyHorizon, solar.skyHorizon, skyShift),
    fogColor: lerpHex(fogColor, solar.fogColor, skyShift * 0.85),
    fogDensity,
    sunColor: lerpHex(sunColor, solar.sunColor, lightShift),
    sunDiscColor: lerpHex(sunColor, solar.sunDiscColor, Math.max(0.55, skyShift)),
    sunIntensity: lerp(sunIntensity, solar.sunIntensity, lightShift),
    sunElevation: solar.sunElevation,
    sunAzimuthX: solar.sunAzimuthX,
    sunGlowStrength: lerp(0.18, solar.sunGlowStrength, Math.max(0.45, skyShift)),
    hemiSky: lerpHex(hemiSky, solar.hemiSky, lightShift),
    hemiGround: lerpHex(hemiGround, solar.hemiGround, lightShift),
    hemiIntensity,
    sandColor: lerpHex(sandColor, solar.sandTint, terrainShift),
    cliffColor: lerpHex(cliffColor, solar.cliffTint, terrainShift),
    mesaColor: lerpHex(mesaColor, solar.mesaTint, terrainShift),
    sandRoughness,
    windStrength,
    sandstormAmount,
    rainAmount,
    starAmount: Math.max(starAmount, solar.duskStarBoost * skyShift),
    scarfGlow: Math.max(scarfGlow, solar.duskStarBoost * 0.65),
  };
}

export function getWeatherLabel(weather: ActiveWeather): string {
  switch (weather) {
    case 'clear':
      return 'Sunlit Drift';
    case 'sandstorm':
      return 'Golden Sirocco';
    case 'monsoon':
      return 'Desert Squall';
    case 'starlight':
      return 'Starlit Dune';
  }
}

export function getPerspectiveLabel(zone: string): string {
  switch (zone) {
    case 'ridge':
      return 'High Ridge';
    case 'switchback':
      return 'Sweeping Switchback';
    case 'plunge':
      return 'Canyon Plunge';
    case 'basin':
      return 'Dune Basin';
    default:
      return 'High Ridge';
  }
}

export function getSolarTimeString(progress: number): string {
  const clamped = Math.max(0, Math.min(1, progress));
  const startMin = 5 * 60 + 45; // 5:45 AM (Dawn)
  const endMin = 21 * 60 + 30; // 9:30 PM (Dusk)
  const totalMin = Math.round(startMin + clamped * (endMin - startMin));
  const hour24 = Math.floor(totalMin / 60);
  const min = totalMin % 60;
  const period = hour24 >= 12 ? 'PM' : 'AM';
  const hour12 = hour24 % 12 === 0 ? 12 : hour24 % 12;
  const padMin = min < 10 ? `0${min}` : `${min}`;
  return `${hour12}:${padMin} ${period}`;
}

export function getSolarPhaseLabel(phase: SolarPhase): string {
  switch (phase) {
    case 'dawn':
      return 'Dawn';
    case 'morning':
      return 'Morning';
    case 'afternoon':
      return 'Midday';
    case 'golden':
      return 'Golden Hour';
    case 'dusk':
      return 'Twilight Dusk';
  }
}

