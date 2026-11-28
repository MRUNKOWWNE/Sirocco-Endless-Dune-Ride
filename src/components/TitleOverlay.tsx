import React, { useState } from 'react';
import { DailyBadgeEmblem } from './DailyBadgeEmblem';
import { updateAndGetStreak } from '../game/streak';
import type { DailyChallenge } from '../game/types';

interface TitleOverlayProps {
  bestDistance: number;
  bestScore: number;
  muted: boolean;
  dailyChallenge: DailyChallenge;
  dailyCompleted: boolean;
  onStart: () => void;
  onToggleMute: () => void;
  onOpenBazaar: () => void;
}

export const TitleOverlay: React.FC<TitleOverlayProps> = ({
  bestDistance,
  bestScore,
  muted,
  dailyChallenge,
  dailyCompleted,
  onStart,
  onToggleMute,
  onOpenBazaar,
}) => {
  const [streakInfo] = useState(() => updateAndGetStreak());

  return (
    <div className="fixed inset-0 z-10 pointer-events-none flex flex-col justify-between p-4 sm:p-10 pt-[max(1rem,env(safe-area-inset-top))] pb-[max(1rem,env(safe-area-inset-bottom))]">
      {/* Top Row: Quiet mute button on right, Title lockup anchored in calm upper-left sky */}
      <div className="flex items-start justify-between gap-3 sm:gap-6">
        <div
          className="pointer-events-auto flex-1 sm:flex-none max-w-md min-w-0 rounded-2xl px-4 py-4 sm:px-6 sm:py-6"
          style={{
            background: 'rgba(26, 22, 20, 0.56)',
            boxShadow: '0 20px 50px rgba(20, 14, 10, 0.22)',
            border: '1px solid rgba(255, 244, 228, 0.14)',
          }}
        >
          {/* Bespoke inline SVG desert crest & sun emblem */}
          <div className="flex items-center justify-between gap-3.5 mb-3">
            <div className="flex items-center gap-3.5">
              <svg
                width="42"
                height="42"
                viewBox="0 0 48 48"
                fill="none"
                aria-hidden="true"
                className="shrink-0"
              >
                <circle cx="24" cy="24" r="22" fill="#e67e51" fillOpacity="0.18" stroke="#f4c77b" strokeWidth="1.5" />
                <circle cx="30" cy="16" r="5" fill="#f6c778" />
                <path
                  d="M7 33L19 18L28 28L34 22L41 33H7Z"
                  fill="#f6ead7"
                  fillOpacity="0.92"
                />
                <path
                  d="M19 18L24 28L28 28L19 18Z"
                  fill="#c89f80"
                />
              </svg>
              <div>
                <h1
                  className="font-display text-4xl sm:text-5xl font-semibold tracking-tight text-[#fbf3e8] leading-none"
                  style={{ textWrap: 'balance' }}
                >
                  Sirocco
                </h1>
                <p className="text-xs tracking-[0.18em] uppercase text-[#e7cfb2] mt-1.5 font-medium">
                  Endless Dune Ride
                </p>
              </div>
            </div>

            {/* Daily Streak Indicator */}
            <div
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium text-[#f6c778] shrink-0"
              style={{
                background: 'rgba(212, 93, 59, 0.18)',
                border: '1px solid rgba(246, 199, 120, 0.35)',
              }}
              data-testid="daily-streak-badge"
              title="Consecutive daily play streak"
            >
              <span className="text-sm">🔥</span>
              <span className="tabular-nums font-semibold">{streakInfo.streak}d Streak</span>
            </div>
          </div>

          <p className="text-sm text-[#eadbc7] leading-relaxed mb-4">
            Carve down winding sandstone ridges, chain backflips off wind-sculpted dunes, and drift through shifting desert weather.
          </p>

          {/* Daily Procedural Challenge Lockup */}
          <div
            className="mb-5 pt-3.5 pb-0.5 border-t border-[#fff4e4]/15 flex items-center gap-3.5"
            data-testid="daily-challenge-card"
          >
            <DailyBadgeEmblem
              badgeId={dailyChallenge.badgeId}
              size={40}
              earned={dailyCompleted}
            />
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2 text-[11px] uppercase tracking-[0.14em] text-[#f4c778] font-medium">
                <span>Daily Trial</span>
                <span aria-hidden="true">·</span>
                <span>{dailyChallenge.dateKey}</span>
                {dailyCompleted && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="text-[#9ee0b8]">Completed</span>
                  </>
                )}
              </div>
              <div className="text-sm font-medium text-[#fbf3e8] mt-0.5 leading-snug">
                {dailyChallenge.title} — {dailyChallenge.description}
              </div>
              <div className="text-xs text-[#d6bfa3] mt-0.5">
                Reward Title: <span className="text-[#f5dec0] font-medium">{dailyChallenge.rewardTitle}</span>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-4">
            <button
              type="button"
              data-start="true"
              onClick={(e) => {
                e.currentTarget.blur();
                onStart();
              }}
              className="px-7 py-3 rounded-xl font-display font-semibold text-base text-[#fffaf2] bg-[#d45d3b] hover:bg-[#c14d2c] active:scale-[0.98] transition-all cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f6c778]"
              style={{ boxShadow: '0 8px 24px rgba(193, 77, 44, 0.35)' }}
            >
              Begin Ride
            </button>

            {bestDistance > 0 && (
              <div className="flex items-center gap-2 text-xs text-[#e5cfb4] tabular-nums">
                <span>Best {bestDistance} m</span>
                <span aria-hidden="true">·</span>
                <span>{bestScore.toLocaleString()} pts</span>
              </div>
            )}
          </div>
        </div>

        {/* Top Right Utilities: Bazaar & Mute */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            tabIndex={-1}
            aria-label="Open Nomad Bazaar"
            title="Nomad Bazaar"
            onClick={(e) => {
              e.currentTarget.blur();
              onOpenBazaar();
            }}
            className="pointer-events-auto px-3.5 h-11 rounded-xl flex items-center gap-2 text-xs font-semibold text-[#fbf3e8] hover:bg-[#2a221f]/85 transition-colors cursor-pointer"
            style={{
              background: 'rgba(26, 22, 20, 0.52)',
              border: '1px solid rgba(255, 244, 228, 0.16)',
            }}
          >
            <span>✨</span>
            <span className="hidden sm:inline">Bazaar</span>
          </button>

          <button
            type="button"
            tabIndex={-1}
            aria-label={muted ? 'Unmute audio' : 'Mute audio'}
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleMute();
            }}
            className="pointer-events-auto w-11 h-11 rounded-xl flex items-center justify-center text-[#fbf3e8] hover:bg-[#2a221f]/80 transition-colors cursor-pointer shrink-0"
            style={{
              background: 'rgba(26, 22, 20, 0.52)',
              border: '1px solid rgba(255, 244, 228, 0.16)',
            }}
          >
            {muted ? (
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M11 5L6 9H2v6h4l5 4V5z" />
                <line x1="23" y1="9" x2="17" y2="15" />
                <line x1="17" y1="9" x2="23" y2="15" />
              </svg>
            ) : (
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M11 5L6 9H2v6h4l5 4V5z" />
                <path d="M15.54 8.46a5 5 0 0 1 0 7.07" />
                <path d="M19.07 4.93a10 10 0 0 1 0 14.14" />
              </svg>
            )}
          </button>
        </div>
      </div>

      {/* Bottom Safe Margin: Single flat borderless control hint line */}
      <div className="flex justify-center">
        <p
          className="text-xs sm:text-sm text-[#fbf3e8] tracking-wide text-center px-3.5 sm:px-4 py-1.5 rounded-lg"
          style={{
            background: 'rgba(22, 18, 16, 0.45)',
            textShadow: '0 1px 2px rgba(0,0,0,0.4)',
          }}
        >
          <span className="sm:hidden">Tap ◀ ▶ or Slide Side-to-Side · Hold ▲ Jump &amp; Backflip</span>
          <span className="hidden sm:inline">A / D or Arrows Carve · Hold Space Jump &amp; Backflip · S Tuck · Esc Pause</span>
        </p>
      </div>
    </div>
  );
};
