import { seededRandom } from './spline';
import type { BadgeId, ChallengeMetric, ChallengeStatus, DailyChallenge } from './types';

interface RewardSpec {
  badgeId: BadgeId;
  rewardTitle: string;
  rewardSubtitle: string;
  accentHex: string;
}

export const CHALLENGE_REWARDS: Record<BadgeId, RewardSpec> = {
  'dune-strider': {
    badgeId: 'dune-strider',
    rewardTitle: 'Dune Strider',
    rewardSubtitle: 'Master of the sunlit spine',
    accentHex: '#e69f54',
  },
  'sirocco-rider': {
    badgeId: 'sirocco-rider',
    rewardTitle: 'Sirocco Rider',
    rewardSubtitle: 'Carved cleanly through desert winds',
    accentHex: '#d96b43',
  },
  'sun-keeper': {
    badgeId: 'sun-keeper',
    rewardTitle: 'Sun Keeper',
    rewardSubtitle: 'Gatherer of wandering solar motes',
    accentHex: '#f5be4f',
  },
  'horizon-weaver': {
    badgeId: 'horizon-weaver',
    rewardTitle: 'Horizon Weaver',
    rewardSubtitle: 'Balanced where sandstone meets sky',
    accentHex: '#5bc2d4',
  },
  'starlight-nomad': {
    badgeId: 'starlight-nomad',
    rewardTitle: 'Starlight Nomad',
    rewardSubtitle: 'Guided by twilight constellations',
    accentHex: '#9c92e6',
  },
  'ridge-sovereign': {
    badgeId: 'ridge-sovereign',
    rewardTitle: 'Ridge Sovereign',
    rewardSubtitle: 'Unbroken descent across high peaks',
    accentHex: '#e87654',
  },
};

const REWARD_ORDER: BadgeId[] = [
  'dune-strider',
  'sun-keeper',
  'sirocco-rider',
  'horizon-weaver',
  'starlight-nomad',
  'ridge-sovereign',
];

const DISTANCE_CHALLENGES = [
  { title: 'Sunlit Descent', target: 320, desc: 'Reach 320 m in a single run' },
  { title: 'Windward Crest', target: 420, desc: 'Reach 420 m in a single run' },
  { title: 'Canyon Passage', target: 520, desc: 'Reach 520 m in a single run' },
  { title: 'Endless Sirocco', target: 650, desc: 'Reach 650 m in a single run' },
];

const MOTE_CHALLENGES = [
  { title: 'Amber Trail', target: 10, desc: 'Collect 10 Sun Motes in a single run' },
  { title: 'Solar Harvest', target: 14, desc: 'Collect 14 Sun Motes in a single run' },
  { title: 'Lantern Drift', target: 18, desc: 'Collect 18 Sun Motes in a single run' },
  { title: 'Mote Pilgrim', target: 24, desc: 'Collect 24 Sun Motes in a single run' },
];

export function getTodayDateKey(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function hashDateKey(dateKey: string): number {
  let h = 2166136261;
  for (let i = 0; i < dateKey.length; i++) {
    h ^= dateKey.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/**
 * Generates a deterministic daily procedural challenge for the given dateKey (YYYY-MM-DD).
 */
export function getDailyChallenge(dateKey: string = getTodayDateKey()): DailyChallenge {
  const seed = hashDateKey(dateKey);
  const r0 = seededRandom(seed + 17);
  const r1 = seededRandom(seed + 73);
  const r2 = seededRandom(seed + 149);

  const metric: ChallengeMetric = r0 >= 0.5 ? 'distance' : 'motes';
  const pool = metric === 'distance' ? DISTANCE_CHALLENGES : MOTE_CHALLENGES;
  const pick = pool[Math.floor(r1 * pool.length)];

  // Small deterministic procedural variation on target so days feel fresh
  const variance =
    metric === 'distance'
      ? Math.round((r2 - 0.5) * 4) * 10
      : Math.round((r2 - 0.5) * 2);
  const target = Math.max(metric === 'distance' ? 280 : 8, pick.target + variance);
  const description =
    metric === 'distance'
      ? `Reach ${target} m in a single run`
      : `Collect ${target} Sun Motes in a single run`;

  // Pick deterministic reward badge & title
  const distanceBadges: BadgeId[] = ['dune-strider', 'sirocco-rider', 'horizon-weaver', 'ridge-sovereign'];
  const moteBadges: BadgeId[] = ['sun-keeper', 'starlight-nomad'];
  const badgePool = metric === 'distance' ? distanceBadges : moteBadges;
  const badgeId =
    badgePool[Math.floor(seededRandom(seed + 251) * badgePool.length)] ??
    REWARD_ORDER[seed % REWARD_ORDER.length];
  const reward = CHALLENGE_REWARDS[badgeId];

  return {
    dateKey,
    metric,
    target,
    title: pick.title,
    description,
    rewardTitle: reward.rewardTitle,
    rewardSubtitle: reward.rewardSubtitle,
    badgeId,
  };
}

export function isChallengeMet(
  challenge: DailyChallenge,
  distance: number,
  motes: number
): boolean {
  const val = challenge.metric === 'distance' ? distance : motes;
  return val >= challenge.target;
}

export function getChallengeProgress(
  challenge: DailyChallenge,
  distance: number,
  motes: number
): number {
  return Math.round(challenge.metric === 'distance' ? distance : motes);
}

const COMPLETED_DATE_STORAGE = 'sirocco_daily_completed_date';
const EARNED_TITLES_STORAGE = 'sirocco_earned_titles';

export function loadDailyCompletion(dateKey: string): {
  completedToday: boolean;
  earnedTitles: BadgeId[];
} {
  if (typeof window === 'undefined' || !window.localStorage) {
    return { completedToday: false, earnedTitles: [] };
  }
  const completedDate = window.localStorage.getItem(COMPLETED_DATE_STORAGE);
  let earnedTitles: BadgeId[] = [];
  try {
    const raw = window.localStorage.getItem(EARNED_TITLES_STORAGE);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) earnedTitles = parsed as BadgeId[];
    }
  } catch {
    earnedTitles = [];
  }
  return {
    completedToday: completedDate === dateKey,
    earnedTitles,
  };
}

export function recordDailyCompletion(challenge: DailyChallenge): ChallengeStatus {
  const existing = loadDailyCompletion(challenge.dateKey);
  const titles = new Set<BadgeId>(existing.earnedTitles);
  titles.add(challenge.badgeId);
  const earnedList = Array.from(titles);

  if (typeof window !== 'undefined' && window.localStorage) {
    window.localStorage.setItem(COMPLETED_DATE_STORAGE, challenge.dateKey);
    window.localStorage.setItem(EARNED_TITLES_STORAGE, JSON.stringify(earnedList));
  }

  return {
    challenge,
    completedToday: true,
    completedThisRun: true,
    progress: challenge.target,
    earnedTitles: earnedList,
  };
}
