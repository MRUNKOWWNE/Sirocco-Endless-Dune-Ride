import type { ActiveWeather } from './types';

export const MUSIC_BUS_GAIN = 0.68;
export const MOTE_COLLECT_PEAK_GAIN = 0.042;

export interface WeatherAudioMixInput {
  weather: ActiveWeather;
  grounded: boolean;
  speed: number;
  boostActive: boolean;
  windStrength?: number;
  sandstormAmount?: number;
  rainAmount?: number;
  starAmount?: number;
}

export interface WeatherAudioMix {
  breezeGain: number;
  breezeFreq: number;
  stormWindGain: number;
  stormWindFreq: number;
  rainGain: number;
  sandstormMuffleGain: number;
  sandstormMuffleFreq: number;
  sandstormDroneGain: number;
  starlightPadGain: number;
  musicCutoffFreq: number;
}

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

/**
 * Computes smooth crossfading ambient sound layer gains and filter frequencies
 * for clear (soft breeze), monsoon/storm (wind & rain), sandstorm (muffled low
 * tones & silt), and starlight (tranquil nocturnal pad), intentionally tucked
 * softly beneath the relaxing lo-fi soundtrack.
 */
export function computeWeatherAudioMix(input: WeatherAudioMixInput): WeatherAudioMix {
  const speedRatio = Math.max(0.55, Math.min(1.45, input.speed / 24));
  const airLift = input.grounded ? 0 : 0.018;

  // Derive smooth continuous weights when explicit palette blends aren't provided
  const windStrength = clamp01(
    input.windStrength ??
      (input.weather === 'sandstorm'
        ? 0.95
        : input.weather === 'monsoon'
          ? 0.65
          : input.weather === 'starlight'
            ? 0.32
            : 0.25)
  );
  const sandstormAmt = clamp01(
    input.sandstormAmount ?? (input.weather === 'sandstorm' ? 1.0 : 0.0)
  );
  const rainAmt = clamp01(
    input.rainAmount ?? (input.weather === 'monsoon' ? 1.0 : 0.0)
  );
  const starAmt = clamp01(
    input.starAmount ?? (input.weather === 'starlight' ? 1.0 : 0.0)
  );
  const clearAmt = clamp01(1 - Math.max(sandstormAmt, rainAmt, starAmt * 0.85));

  // 1. Soft Breeze (whisper-quiet sunlit air texture)
  const breezeGain = (0.003 + clearAmt * 0.008) * speedRatio + airLift * 0.08;
  const breezeFreq = 540 + clearAmt * 220 + input.speed * 6;

  // 2. Storm Wind + Rain Patter (ultra-subdued beneath the relaxing soundtrack)
  const stormDrive = clamp01(rainAmt * 0.85 + Math.max(0, windStrength - 0.35) * 0.75);
  const stormWindGain = (0.001 + stormDrive * 0.018) * speedRatio + airLift * 0.1;
  const stormWindFreq = 320 + stormDrive * 410 + input.speed * 5;
  const rainGain = rainAmt * (0.012 + 0.003 * speedRatio);

  // 3. Muffled Sandstorm Layers (feather-light low-pass rumble)
  const sandstormMuffleGain = sandstormAmt * (0.018 * speedRatio + 0.003);
  const sandstormMuffleFreq = 190 + sandstormAmt * 140 + input.speed * 2.5;
  const sandstormDroneGain = sandstormAmt * 0.008;

  // 4. Starlight Nocturne Pad (whisper-quiet celestial shimmer)
  const starlightPadGain = starAmt * 0.01;

  // 5. Music Master Filter Cutoff: stays open & present as main sound, gently veiled in sandstorms
  let musicCutoffFreq = !input.grounded
    ? 1280
    : input.boostActive
      ? 4800
      : 3200;
  // Muffle high frequencies warmly during sandstorms while keeping relaxing music foregrounded
  musicCutoffFreq = musicCutoffFreq * (1 - sandstormAmt * 0.6) + 1280 * (sandstormAmt * 0.6);
  // Gently soften during rain squalls
  musicCutoffFreq = musicCutoffFreq * (1 - rainAmt * 0.22) + 1950 * (rainAmt * 0.22);

  return {
    breezeGain,
    breezeFreq,
    stormWindGain,
    stormWindFreq,
    rainGain,
    sandstormMuffleGain,
    sandstormMuffleFreq,
    sandstormDroneGain,
    starlightPadGain,
    musicCutoffFreq,
  };
}
