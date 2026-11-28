import React from 'react';
import { DailyBadgeEmblem } from './DailyBadgeEmblem';
import type { RunSummary, WeatherMode } from '../game/types';

interface PauseModalProps {
  weatherMode: WeatherMode;
  zenMode: boolean;
  onSelectWeather: (mode: WeatherMode) => void;
  onToggleZenMode: () => void;
  onResume: () => void;
  onPhotoMode: () => void;
  onRestart: () => void;
  onTitle: () => void;
}

const WEATHER_OPTIONS: Array<{ id: WeatherMode; label: string }> = [
  { id: 'dynamic', label: 'Dynamic Cycle' },
  { id: 'clear', label: 'Sunlit Drift' },
  { id: 'sandstorm', label: 'Golden Sirocco' },
  { id: 'monsoon', label: 'Desert Squall' },
  { id: 'starlight', label: 'Starlit Dune' },
];

export const PauseModal: React.FC<PauseModalProps> = ({
  weatherMode,
  zenMode,
  onSelectWeather,
  onToggleZenMode,
  onResume,
  onPhotoMode,
  onRestart,
  onTitle,
}) => {
  return (
    <div
      className="fixed inset-0 z-20 flex items-center justify-center p-4"
      style={{ background: 'rgba(18, 14, 12, 0.55)' }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="pause-heading"
    >
      <div
        className="w-full max-w-md rounded-2xl p-6 sm:p-7 text-[#fbf3e8]"
        style={{
          background: 'rgba(28, 22, 20, 0.94)',
          border: '1px solid rgba(255, 244, 228, 0.16)',
          boxShadow: '0 24px 60px rgba(10, 6, 4, 0.45)',
        }}
      >
        <h2 id="pause-heading" className="font-display text-2xl font-semibold tracking-tight">
          Ride Paused
        </h2>
        <p className="text-xs text-[#d6bfa3] mt-1">
          Adjust desert weather or resume your descent.
        </p>

        {/* Weather Pattern Selector */}
        <div className="mt-5">
          <div className="text-xs font-medium text-[#e5cfb4] mb-2">
            Weather Pattern
          </div>
          <div className="flex flex-wrap gap-1.5">
            {WEATHER_OPTIONS.map((opt) => {
              const active = weatherMode === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onSelectWeather(opt.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                    active
                      ? 'bg-[#d45d3b] text-[#fffaf2]'
                      : 'bg-[#312824] text-[#decab2] hover:bg-[#3d322d]'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Zen Mode Toggle */}
        <div
          className="mt-4 rounded-xl px-3.5 py-3 flex items-center justify-between gap-3 border"
          style={{
            background: zenMode ? 'rgba(212, 93, 59, 0.14)' : 'rgba(38, 31, 28, 0.85)',
            borderColor: zenMode ? 'rgba(212, 93, 59, 0.42)' : 'rgba(251, 243, 232, 0.1)',
          }}
        >
          <div>
            <div className="text-xs font-medium text-[#f5e7d5]">Zen Mode</div>
            <div className="text-[11px] text-[#cdb599] mt-0.5">
              Desaturated sepia canvas for a minimalist aesthetic
            </div>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={zenMode}
            aria-label="Toggle Zen Mode"
            data-testid="zen-mode-toggle"
            onClick={onToggleZenMode}
            className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors cursor-pointer ${
              zenMode ? 'bg-[#d45d3b]' : 'bg-[#3d322d]'
            }`}
          >
            <span
              className={`inline-block h-4 w-4 transform rounded-full bg-[#fffaf2] transition-transform ${
                zenMode ? 'translate-x-6' : 'translate-x-1'
              }`}
            />
          </button>
        </div>

        {/* Actions */}
        <div className="mt-6 flex flex-col gap-2.5">
          <button
            type="button"
            onClick={onResume}
            className="w-full py-2.5 px-4 rounded-xl font-display font-semibold text-sm bg-[#d45d3b] hover:bg-[#c14d2c] text-[#fffaf2] transition-colors cursor-pointer"
          >
            Resume Ride
          </button>
          <button
            type="button"
            onClick={onPhotoMode}
            data-testid="pause-photo-mode-btn"
            className="w-full py-2.5 px-4 rounded-xl font-medium text-xs bg-[#241e1c] hover:bg-[#342a26] text-[#f4c77b] border border-[#f4c77b]/30 transition-colors cursor-pointer flex items-center justify-center gap-2"
          >
            <span>📷</span>
            <span>Enter Photo Mode · Capture Vista</span>
          </button>
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={onRestart}
              className="py-2.5 px-4 rounded-xl text-xs font-medium bg-[#312824] hover:bg-[#3d322d] text-[#efe0cd] transition-colors cursor-pointer"
            >
              Restart
            </button>
            <button
              type="button"
              onClick={onTitle}
              className="py-2.5 px-4 rounded-xl text-xs font-medium bg-[#312824] hover:bg-[#3d322d] text-[#efe0cd] transition-colors cursor-pointer"
            >
              Title Screen
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

interface GameOverModalProps {
  summary: RunSummary;
  onRetry: () => void;
  onTitle: () => void;
}

export const GameOverModal: React.FC<GameOverModalProps> = ({
  summary,
  onRetry,
  onTitle,
}) => {
  const causeLabel =
    summary.crashReason === 'cliff'
      ? 'Drifted beyond the ridge edge'
      : summary.crashReason === 'wipeout'
        ? 'Over-rotated on landing'
        : 'Struck a sandstone outcrop';

  return (
    <div
      className="fixed inset-0 z-20 flex items-center justify-center p-4"
      style={{ background: 'rgba(18, 14, 12, 0.58)' }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="gameover-heading"
    >
      <div
        className="w-full max-w-md rounded-2xl p-6 sm:p-7 text-[#fbf3e8]"
        style={{
          background: 'rgba(28, 22, 20, 0.94)',
          border: '1px solid rgba(255, 244, 228, 0.16)',
          boxShadow: '0 24px 60px rgba(10, 6, 4, 0.45)',
        }}
      >
        <h2 id="gameover-heading" className="font-display text-2xl font-semibold tracking-tight">
          Ride Complete
        </h2>
        <p className="text-xs text-[#d6bfa3] mt-1">{causeLabel}</p>

        <div className="grid grid-cols-3 gap-3 mt-5">
          <div className="rounded-xl p-3 bg-[#261f1c] border border-[#fbf3e8]/10">
            <div className="text-[11px] uppercase tracking-wider text-[#cdb599]">
              Distance
            </div>
            <div className="font-display text-xl font-semibold tabular-nums mt-1">
              {summary.distance}m
            </div>
            <div className="text-[11px] text-[#b89f83] tabular-nums mt-0.5">
              Best {summary.bestDistance}m
            </div>
          </div>

          <div className="rounded-xl p-3 bg-[#261f1c] border border-[#fbf3e8]/10">
            <div className="text-[11px] uppercase tracking-wider text-[#cdb599]">
              Flow Score
            </div>
            <div className="font-display text-xl font-semibold tabular-nums mt-1">
              {summary.score.toLocaleString()}
            </div>
            <div className="text-[11px] text-[#b89f83] tabular-nums mt-0.5">
              Best {summary.bestScore.toLocaleString()}
            </div>
          </div>

          <div className="rounded-xl p-3 bg-[#261f1c] border border-[#fbf3e8]/10">
            <div className="text-[11px] uppercase tracking-wider text-[#cdb599]">
              Tricks
            </div>
            <div className="font-display text-xl font-semibold tabular-nums mt-1">
              {summary.totalFlips} Flips
            </div>
            <div className="text-[11px] text-[#b89f83] tabular-nums mt-0.5">
              {summary.motes} Motes
            </div>
          </div>
        </div>

        {/* Daily Trial Reward Title / Progress */}
        {(() => {
          const cs = summary.challengeStatus;
          const ch = cs.challenge;
          const earned = cs.completedThisRun || cs.completedToday;
          const pct = Math.min(100, Math.round((cs.progress / ch.target) * 100));
          return (
            <div
              className="mt-4 rounded-xl p-3.5 flex items-center gap-3.5 border"
              style={{
                background: earned ? 'rgba(212, 93, 59, 0.14)' : 'rgba(38, 31, 28, 0.9)',
                borderColor: earned ? 'rgba(245, 190, 79, 0.42)' : 'rgba(251, 243, 232, 0.1)',
              }}
              data-testid="gameover-daily-reward"
            >
              <DailyBadgeEmblem badgeId={ch.badgeId} size={46} earned={earned} />
              <div className="min-w-0 flex-1">
                {earned ? (
                  <>
                    <div className="text-[11px] uppercase tracking-[0.14em] text-[#f5be4f] font-semibold">
                      {cs.completedThisRun ? 'Title Unlocked' : 'Daily Title Earned'}
                    </div>
                    <div className="font-display text-base font-semibold text-[#fbf3e8] mt-0.5">
                      {ch.rewardTitle}
                    </div>
                    <div className="text-xs text-[#d6bfa3] mt-0.5">
                      {ch.rewardSubtitle}
                    </div>
                  </>
                ) : (
                  <>
                    <div className="flex items-center justify-between text-[11px] uppercase tracking-[0.12em] text-[#cdb599]">
                      <span>Daily Trial · {ch.title}</span>
                      <span className="tabular-nums">
                        {cs.progress} / {ch.target}
                        {ch.metric === 'distance' ? 'm' : ' motes'}
                      </span>
                    </div>
                    <div className="w-full h-1.5 rounded-full bg-[#171210] mt-2 overflow-hidden">
                      <div
                        className="h-full bg-[#d45d3b] transition-all"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                    <div className="text-[11px] text-[#b89f83] mt-1.5">
                      Reach goal to earn title: <span className="text-[#eadbc7]">{ch.rewardTitle}</span>
                    </div>
                  </>
                )}
              </div>
            </div>
          );
        })()}

        <div className="mt-6 flex items-center gap-3">
          <button
            type="button"
            data-start="true"
            onClick={(e) => {
              e.currentTarget.blur();
              onRetry();
            }}
            className="flex-1 py-2.5 px-5 rounded-xl font-display font-semibold text-sm bg-[#d45d3b] hover:bg-[#c14d2c] text-[#fffaf2] transition-colors cursor-pointer"
          >
            Ride Again
          </button>
          <button
            type="button"
            onClick={onTitle}
            className="py-2.5 px-4 rounded-xl text-xs font-medium bg-[#312824] hover:bg-[#3d322d] text-[#efe0cd] transition-colors cursor-pointer"
          >
            Title
          </button>
        </div>
      </div>
    </div>
  );
};
