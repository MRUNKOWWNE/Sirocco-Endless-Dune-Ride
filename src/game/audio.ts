import {
  MOTE_COLLECT_PEAK_GAIN,
  MUSIC_BUS_GAIN,
  computeWeatherAudioMix,
  type WeatherAudioMix,
} from './audioMix';
import type { ActiveWeather } from './types';

// Warm lo-fi Fmaj9 -> Em7(9) -> Dm9 -> Cmaj9 chord voicings (Hz)
const CHORD_PROGRESSION: number[][] = [
  [174.61, 220.0, 261.63, 329.63, 392.0], // Fmaj9
  [164.81, 196.0, 246.94, 293.66, 369.99], // Em7(9)
  [146.83, 174.61, 220.0, 261.63, 329.63], // Dm9
  [130.81, 164.81, 196.0, 246.94, 293.66], // Cmaj9
];

const PAD_ROOTS = [87.31, 82.41, 73.42, 65.41]; // F2, E2, D2, C2

const PENTATONIC_SCALE = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5];

export class DesertAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private musicFilter: BiquadFilterNode | null = null;
  private musicGain: GainNode | null = null;

  // Continuous relaxing analog pad for meditative electronic warmth
  private padOscRoot: OscillatorNode | null = null;
  private padOscFifth: OscillatorNode | null = null;
  private padFilter: BiquadFilterNode | null = null;
  private padGain: GainNode | null = null;

  // Crossfading weather ambient sound layers
  private breezeFilter: BiquadFilterNode | null = null;
  private breezeGain: GainNode | null = null;

  private stormWindFilter: BiquadFilterNode | null = null;
  private stormWindGain: GainNode | null = null;
  private rainFilter: BiquadFilterNode | null = null;
  private rainGain: GainNode | null = null;

  private sandstormMuffleFilter: BiquadFilterNode | null = null;
  private sandstormMuffleGain: GainNode | null = null;
  private sandstormDroneOsc: OscillatorNode | null = null;
  private sandstormDroneGain: GainNode | null = null;

  private starlightOscA: OscillatorNode | null = null;
  private starlightOscB: OscillatorNode | null = null;
  private starlightPadGain: GainNode | null = null;

  private carveFilter: BiquadFilterNode | null = null;
  private carveGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  private muted = false;
  private active = false;
  private schedulerId: number | null = null;
  private nextNoteTime = 0;
  private currentStep = 0;
  private lastMix: WeatherAudioMix | null = null;

  public unlock(): void {
    if (typeof window === 'undefined') return;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;

      const ctx = new AudioCtx();
      this.ctx = ctx;

      const master = ctx.createGain();
      master.gain.value = this.muted ? 0 : 0.72;
      master.connect(ctx.destination);
      this.masterGain = master;

      // Music sub-bus with reactive low-pass filter (softens in air, muffles in sandstorms)
      const mFilter = ctx.createBiquadFilter();
      mFilter.type = 'lowpass';
      mFilter.frequency.value = 3000;
      mFilter.Q.value = 0.65;

      const mGain = ctx.createGain();
      mGain.gain.value = MUSIC_BUS_GAIN;
      mFilter.connect(mGain);
      mGain.connect(master);
      this.musicFilter = mFilter;
      this.musicGain = mGain;

      // Continuous warm analog synth pad under the Rhodes chords
      const padF = ctx.createBiquadFilter();
      padF.type = 'lowpass';
      padF.frequency.value = 780;
      padF.Q.value = 0.5;
      const padG = ctx.createGain();
      padG.gain.value = 0.0;
      padF.connect(padG);
      padG.connect(mFilter);

      const pRoot = ctx.createOscillator();
      pRoot.type = 'triangle';
      pRoot.frequency.value = PAD_ROOTS[0] * 2;
      pRoot.connect(padF);
      pRoot.start();

      const pFifth = ctx.createOscillator();
      pFifth.type = 'sine';
      pFifth.frequency.value = PAD_ROOTS[0] * 3;
      pFifth.connect(padF);
      pFifth.start();

      this.padOscRoot = pRoot;
      this.padOscFifth = pFifth;
      this.padFilter = padF;
      this.padGain = padG;

      // Create reusable 2.5-second pink-ish noise buffer
      const bufferSize = Math.floor(ctx.sampleRate * 2.5);
      const noiseBuf = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
      const data = noiseBuf.getChannelData(0);
      let b0 = 0;
      let b1 = 0;
      let b2 = 0;
      for (let i = 0; i < bufferSize; i++) {
        const white = Math.random() * 2 - 1;
        b0 = 0.99765 * b0 + white * 0.099046;
        b1 = 0.963 * b1 + white * 0.2965164;
        b2 = 0.57 * b2 + white * 1.0526913;
        data[i] = (b0 + b1 + b2 + white * 0.1848) * 0.12;
      }
      this.noiseBuffer = noiseBuf;

      // 1. Soft Breeze layer (clear sunlit drift)
      const breezeSrc = ctx.createBufferSource();
      breezeSrc.buffer = noiseBuf;
      breezeSrc.loop = true;
      const bFilter = ctx.createBiquadFilter();
      bFilter.type = 'bandpass';
      bFilter.frequency.value = 640;
      bFilter.Q.value = 0.75;
      const bGain = ctx.createGain();
      bGain.gain.value = 0.0;
      breezeSrc.connect(bFilter);
      bFilter.connect(bGain);
      bGain.connect(master);
      breezeSrc.start();
      this.breezeFilter = bFilter;
      this.breezeGain = bGain;

      // 2. Storm Wind + Rain Squall layers
      const stormSrc = ctx.createBufferSource();
      stormSrc.buffer = noiseBuf;
      stormSrc.loop = true;
      const sFilter = ctx.createBiquadFilter();
      sFilter.type = 'bandpass';
      sFilter.frequency.value = 460;
      sFilter.Q.value = 1.05;
      const sGain = ctx.createGain();
      sGain.gain.value = 0.0;
      stormSrc.connect(sFilter);
      sFilter.connect(sGain);
      sGain.connect(master);
      stormSrc.start();
      this.stormWindFilter = sFilter;
      this.stormWindGain = sGain;

      const rainSrc = ctx.createBufferSource();
      rainSrc.buffer = noiseBuf;
      rainSrc.loop = true;
      const rFilter = ctx.createBiquadFilter();
      rFilter.type = 'bandpass';
      rFilter.frequency.value = 2600;
      rFilter.Q.value = 0.8;
      const rGain = ctx.createGain();
      rGain.gain.value = 0.0;
      rainSrc.connect(rFilter);
      rFilter.connect(rGain);
      rGain.connect(master);
      rainSrc.start();
      this.rainFilter = rFilter;
      this.rainGain = rGain;

      // 3. Muffled Sandstorm layers (low-passed silt rumble + warm muffled sub-drone)
      const sandSrc = ctx.createBufferSource();
      sandSrc.buffer = noiseBuf;
      sandSrc.loop = true;
      const smFilter = ctx.createBiquadFilter();
      smFilter.type = 'lowpass';
      smFilter.frequency.value = 240;
      smFilter.Q.value = 0.9;
      const smGain = ctx.createGain();
      smGain.gain.value = 0.0;
      sandSrc.connect(smFilter);
      smFilter.connect(smGain);
      smGain.connect(master);
      sandSrc.start();
      this.sandstormMuffleFilter = smFilter;
      this.sandstormMuffleGain = smGain;

      const droneOsc = ctx.createOscillator();
      droneOsc.type = 'triangle';
      droneOsc.frequency.value = 110;
      const droneFilter = ctx.createBiquadFilter();
      droneFilter.type = 'lowpass';
      droneFilter.frequency.value = 185;
      const droneGain = ctx.createGain();
      droneGain.gain.value = 0.0;
      droneOsc.connect(droneFilter);
      droneFilter.connect(droneGain);
      droneGain.connect(master);
      droneOsc.start();
      this.sandstormDroneOsc = droneOsc;
      this.sandstormDroneGain = droneGain;

      // 4. Starlight Nocturne celestial shimmer pad
      const starFilter = ctx.createBiquadFilter();
      starFilter.type = 'lowpass';
      starFilter.frequency.value = 380;
      const starGain = ctx.createGain();
      starGain.gain.value = 0.0;
      starFilter.connect(starGain);
      starGain.connect(master);

      const starA = ctx.createOscillator();
      starA.type = 'sine';
      starA.frequency.value = 130.81;
      starA.connect(starFilter);
      starA.start();

      const starB = ctx.createOscillator();
      starB.type = 'sine';
      starB.frequency.value = 196.0;
      starB.connect(starFilter);
      starB.start();

      this.starlightOscA = starA;
      this.starlightOscB = starB;
      this.starlightPadGain = starGain;

      // Continuous sand-carving hiss bed
      const carveSrc = ctx.createBufferSource();
      carveSrc.buffer = noiseBuf;
      carveSrc.loop = true;
      const cFilter = ctx.createBiquadFilter();
      cFilter.type = 'bandpass';
      cFilter.frequency.value = 1150;
      cFilter.Q.value = 1.4;
      const cGain = ctx.createGain();
      cGain.gain.value = 0.0;
      carveSrc.connect(cFilter);
      cFilter.connect(cGain);
      cGain.connect(master);
      carveSrc.start();
      this.carveFilter = cFilter;
      this.carveGain = cGain;
    }

    if (this.ctx && this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.ctx && this.masterGain) {
      this.masterGain.gain.setTargetAtTime(muted ? 0 : 0.72, this.ctx.currentTime, 0.06);
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public setPlaying(playing: boolean): void {
    this.active = playing;
    if (playing) {
      this.unlock();
      if (this.ctx && this.padGain) {
        this.padGain.gain.setTargetAtTime(0.09, this.ctx.currentTime, 0.45);
      }
      this.startSequencer();
    } else {
      this.stopSequencer();
      if (this.ctx) {
        const t = this.ctx.currentTime;
        this.padGain?.gain.setTargetAtTime(0, t, 0.35);
        this.breezeGain?.gain.setTargetAtTime(0.01, t, 0.3);
        this.stormWindGain?.gain.setTargetAtTime(0, t, 0.3);
        this.rainGain?.gain.setTargetAtTime(0, t, 0.3);
        this.sandstormMuffleGain?.gain.setTargetAtTime(0, t, 0.3);
        this.sandstormDroneGain?.gain.setTargetAtTime(0, t, 0.3);
        this.starlightPadGain?.gain.setTargetAtTime(0, t, 0.3);
        this.carveGain?.gain.setTargetAtTime(0, t, 0.12);
      }
    }
  }

  public updateAtmosphere(
    grounded: boolean,
    speed: number,
    carveAmount: number,
    weather: ActiveWeather,
    boostActive: boolean,
    windStrength?: number,
    sandstormAmount?: number,
    rainAmount?: number,
    starAmount?: number
  ): void {
    const mix = computeWeatherAudioMix({
      weather,
      grounded,
      speed,
      boostActive,
      windStrength,
      sandstormAmount,
      rainAmount,
      starAmount,
    });
    this.lastMix = mix;

    if (!this.ctx || !this.active) return;
    const t = this.ctx.currentTime;

    // Crossfade music low-pass filter (muffles in sandstorms, opens on boost)
    if (this.musicFilter) {
      this.musicFilter.frequency.setTargetAtTime(mix.musicCutoffFreq, t, 0.28);
    }

    // Crossfade soft clear breeze
    if (this.breezeGain && this.breezeFilter) {
      this.breezeGain.gain.setTargetAtTime(mix.breezeGain, t, 0.35);
      this.breezeFilter.frequency.setTargetAtTime(mix.breezeFreq, t, 0.35);
    }

    // Crossfade storm wind + rain patter
    if (this.stormWindGain && this.stormWindFilter) {
      this.stormWindGain.gain.setTargetAtTime(mix.stormWindGain, t, 0.35);
      this.stormWindFilter.frequency.setTargetAtTime(mix.stormWindFreq, t, 0.35);
    }
    if (this.rainGain) {
      this.rainGain.gain.setTargetAtTime(mix.rainGain, t, 0.35);
    }

    // Crossfade muffled sandstorm rumble + resonant drone
    if (this.sandstormMuffleGain && this.sandstormMuffleFilter) {
      this.sandstormMuffleGain.gain.setTargetAtTime(mix.sandstormMuffleGain, t, 0.35);
      this.sandstormMuffleFilter.frequency.setTargetAtTime(mix.sandstormMuffleFreq, t, 0.35);
    }
    if (this.sandstormDroneGain) {
      this.sandstormDroneGain.gain.setTargetAtTime(mix.sandstormDroneGain, t, 0.4);
    }

    // Crossfade starlight nocturnal pad
    if (this.starlightPadGain) {
      this.starlightPadGain.gain.setTargetAtTime(mix.starlightPadGain, t, 0.45);
    }

    // Carving sand texture responds gently to lateral carve angle while grounded
    if (this.carveGain && this.carveFilter) {
      const carveStrength = grounded
        ? Math.min(0.11, (0.015 + Math.abs(carveAmount) * 0.09) * (speed / 24))
        : 0;
      this.carveGain.gain.setTargetAtTime(carveStrength, t, 0.08);
      this.carveFilter.frequency.setTargetAtTime(
        950 + Math.abs(carveAmount) * 900,
        t,
        0.08
      );
    }
  }

  public getWeatherMix(): WeatherAudioMix | null {
    return this.lastMix;
  }

  public playJump(isRamp = false): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(isRamp ? 220 : 185, t);
    osc.frequency.exponentialRampToValueAtTime(isRamp ? 480 : 340, t + 0.18);
    gain.gain.setValueAtTime(0.11, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(t);
    osc.stop(t + 0.24);
  }

  public playFlip(flipCount: number): void {
    // Removed per user request ("Remove the combo point sound")
  }

  public playBoostLanding(): void {
    // Silenced per user request ("remove the backflip and shift curve combo sound")
  }

  public playMote(combo: number): void {
    // Removed per user request ("Remove the combo point sound")
  }

  public playCrash(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(140, t);
    osc.frequency.exponentialRampToValueAtTime(42, t + 0.35);
    gain.gain.setValueAtTime(0.24, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.4);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(t);
    osc.stop(t + 0.42);
  }

  private startSequencer(): void {
    if (!this.ctx || this.schedulerId !== null) return;
    this.nextNoteTime = this.ctx.currentTime + 0.05;
    this.schedulerId = window.setInterval(() => {
      if (!this.ctx || !this.active) return;
      while (this.nextNoteTime < this.ctx.currentTime + 0.16) {
        this.scheduleStep(this.currentStep, this.nextNoteTime);
        // Relaxed 72 BPM eighth-note step with gentle lo-fi swing
        const baseStep = 60 / 72 / 2;
        const swing = this.currentStep % 2 === 0 ? 1.07 : 0.93;
        this.nextNoteTime += baseStep * swing;
        this.currentStep = (this.currentStep + 1) % 32;
      }
    }, 45);
  }

  private stopSequencer(): void {
    if (this.schedulerId !== null) {
      window.clearInterval(this.schedulerId);
      this.schedulerId = null;
    }
  }

  private scheduleStep(step: number, time: number): void {
    if (!this.ctx || !this.musicFilter) return;

    const bar = Math.floor(step / 8); // 4 bars, 8 eighth-notes per bar
    const beatInBar = step % 8;
    const chordIdx = bar % CHORD_PROGRESSION.length;
    const chord = CHORD_PROGRESSION[chordIdx];

    // Glide warm analog pad root & fifth smoothly at start of each bar
    if (beatInBar === 0 && this.padOscRoot && this.padOscFifth) {
      const root = PAD_ROOTS[chordIdx];
      this.padOscRoot.frequency.setTargetAtTime(root * 2, time, 0.24);
      this.padOscFifth.frequency.setTargetAtTime(root * 3, time, 0.24);
      if (this.padGain) {
        this.padGain.gain.setTargetAtTime(0.095, time, 0.3);
      }
    }

    // Warm electric piano chord pad at start of each bar (and gentle re-voice on beat 5)
    if (beatInBar === 0) {
      this.triggerRhodesChord(chord, time, 3.2, 0.115);
    } else if (beatInBar === 5 && bar % 2 === 1) {
      this.triggerRhodesChord(chord.slice(1, 4), time, 1.35, 0.052);
    }

    // Soft lo-fi sub-kick on step 0 and 3 (and 6 occasionally)
    if (beatInBar === 0 || beatInBar === 3 || (beatInBar === 6 && bar % 2 === 1)) {
      this.triggerKick(time);
    }

    // Soft brushed rimshot / snare on beats 2 and 6 (backbeat)
    if (beatInBar === 2 || beatInBar === 6) {
      this.triggerSnare(time);
    }

    // Gentle lo-fi shaker / closed hat on every eighth note
    this.triggerHat(time, beatInBar % 2 === 0 ? 0.02 : 0.011);

    // Dreamy pentatonic kalimba/bell sparkle with soft desert echo
    if ((beatInBar === 1 || beatInBar === 4 || beatInBar === 7) && Math.random() > 0.34) {
      const note = PENTATONIC_SCALE[(step * 3 + bar) % PENTATONIC_SCALE.length];
      this.triggerPluck(note, time, 0.046);
      this.triggerPluck(note, time + 0.38, 0.018);
    }
  }

  private triggerRhodesChord(
    freqs: number[],
    time: number,
    duration: number,
    volume: number
  ): void {
    if (!this.ctx || !this.musicFilter) return;
    const perNoteGain = volume / Math.max(1, freqs.length * 0.65);

    freqs.forEach((f, idx) => {
      if (!this.ctx || !this.musicFilter) return;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      // Slight tape-wow detune per voice
      osc.type = idx === 0 ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(f * (1 + (idx % 2 === 0 ? 0.0018 : -0.0015)), time);

      const onset = time + idx * 0.02;
      g.gain.setValueAtTime(0.0001, onset);
      g.gain.linearRampToValueAtTime(perNoteGain, onset + 0.055);
      g.gain.exponentialRampToValueAtTime(0.0008, onset + duration);

      osc.connect(g);
      g.connect(this.musicFilter);
      osc.start(onset);
      osc.stop(onset + duration + 0.05);
    });
  }

  private triggerPluck(freq: number, time: number, level = 0.036): void {
    if (!this.ctx || !this.musicFilter) return;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, time);
    g.gain.setValueAtTime(0.0001, time);
    g.gain.linearRampToValueAtTime(level, time + 0.018);
    g.gain.exponentialRampToValueAtTime(0.0005, time + 0.85);
    osc.connect(g);
    g.connect(this.musicFilter);
    osc.start(time);
    osc.stop(time + 0.9);
  }

  private triggerKick(time: number): void {
    if (!this.ctx || !this.musicFilter) return;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(98, time);
    osc.frequency.exponentialRampToValueAtTime(42, time + 0.16);
    g.gain.setValueAtTime(0.22, time);
    g.gain.exponentialRampToValueAtTime(0.001, time + 0.26);
    osc.connect(g);
    g.connect(this.musicFilter);
    osc.start(time);
    osc.stop(time + 0.28);
  }

  private triggerSnare(time: number): void {
    if (!this.ctx || !this.musicFilter || !this.noiseBuffer) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 1650;
    filter.Q.value = 1.1;

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.062, time);
    g.gain.exponentialRampToValueAtTime(0.001, time + 0.14);

    src.connect(filter);
    filter.connect(g);
    g.connect(this.musicFilter);
    src.start(time);
    src.stop(time + 0.15);
  }

  private triggerHat(time: number, volume: number): void {
    if (!this.ctx || !this.musicFilter || !this.noiseBuffer) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.value = 5800;

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(volume, time);
    g.gain.exponentialRampToValueAtTime(0.0008, time + 0.045);

    src.connect(filter);
    filter.connect(g);
    g.connect(this.musicFilter);
    src.start(time);
    src.stop(time + 0.05);
  }

  public dispose(): void {
    this.stopSequencer();
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
  }
}
