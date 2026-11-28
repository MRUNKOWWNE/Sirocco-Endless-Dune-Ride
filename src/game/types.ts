export type GamePhase = 'title' | 'playing' | 'paused' | 'gameover' | 'photo';

export type WeatherMode = 'dynamic' | 'clear' | 'sandstorm' | 'monsoon' | 'starlight';

export type ActiveWeather = 'clear' | 'sandstorm' | 'monsoon' | 'starlight';

export type SolarPhase = 'dawn' | 'morning' | 'afternoon' | 'golden' | 'dusk';

export type PerspectiveZone = 'ridge' | 'switchback' | 'plunge' | 'basin';

export type ChallengeMetric = 'distance' | 'motes';

export type BadgeId =
  | 'dune-strider'
  | 'sirocco-rider'
  | 'sun-keeper'
  | 'horizon-weaver'
  | 'starlight-nomad'
  | 'ridge-sovereign';

export interface DailyChallenge {
  dateKey: string;
  metric: ChallengeMetric;
  target: number;
  title: string;
  description: string;
  rewardTitle: string;
  rewardSubtitle: string;
  badgeId: BadgeId;
}

export interface ChallengeStatus {
  challenge: DailyChallenge;
  completedToday: boolean;
  completedThisRun: boolean;
  progress: number;
  earnedTitles: BadgeId[];
}

export interface InputState {
  left: boolean;
  right: boolean;
  jumpHeld: boolean;
  jumpJustPressed: boolean;
  tuck: boolean;
  pointerSteer: number; // -1..1 analog steer from drag/pointer, 0 when inactive
}

export interface TrackProp {
  id: string;
  type: 'rock' | 'flora' | 'ramp' | 'mote' | 'arch' | 'monolith';
  s: number;
  u: number;
  radius: number;
  height: number;
  scale: number;
  rotation: number;
  variant: number;
  collected?: boolean;
}

export interface RiderState {
  s: number;
  u: number;
  y: number;
  vu: number;
  vy: number;
  speed: number;
  grounded: boolean;
  coyoteTimer: number;
  jumpBufferTimer: number;
  airTime: number;
  flipAngle: number; // total accumulated flip radians during current jump
  flipsInJump: number;
  carveLean: number; // visual lean -1..1
  airCarveTime: number;
  airCarveTurns: number;
  airLastCarveDir: number;
  airTuckTime: number;
  airTuckHeld: boolean;
  lastTrickSummary: TrickPopupSnapshot | null;
  boostTimer: number;
  flowCombo: number;
  flowTimer: number;
  distance: number;
  score: number;
  motes: number;
  totalFlips: number;
  elapsed: number;
  crashed: boolean;
  crashReason: 'rock' | 'cliff' | 'wipeout' | null;
  lastEvent: {
    type: 'jump' | 'land' | 'boost' | 'mote' | 'crash' | 'flip' | 'trick' | null;
    value: number;
    seq: number;
  };
}

export interface TrickPopupSnapshot {
  seq: number;
  title: string;
  combo: number;
  points: number;
  airborne: boolean;
}

export interface RunSummary {
  distance: number;
  bestDistance: number;
  score: number;
  bestScore: number;
  motes: number;
  totalFlips: number;
  crashReason: 'rock' | 'cliff' | 'wipeout' | null;
  challengeStatus: ChallengeStatus;
}

export interface HudSnapshot {
  distance: number;
  score: number;
  motes: number;
  speedKmh: number;
  flowCombo: number;
  boostActive: boolean;
  airFlips: number;
  weather: ActiveWeather;
  perspectiveZone: PerspectiveZone;
  solarPhase: SolarPhase;
  solarProgress: number;
  bannerText: string | null;
  trickPopup: TrickPopupSnapshot | null;
  challengeProgress: number;
  challengeTarget: number;
  challengeMetric: ChallengeMetric;
  challengeCompleted: boolean;
}
