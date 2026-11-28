import React, { useRef, useState } from 'react';
import {
  getPerspectiveLabel,
  getSolarPhaseLabel,
  getSolarTimeString,
  getWeatherLabel,
} from '../game/weather';
import type { HudSnapshot } from '../game/types';

interface GameHudProps {
  hud: HudSnapshot;
  muted: boolean;
  showTouchControls: boolean;
  onToggleMute: () => void;
  onPause: () => void;
  onPhotoMode: () => void;
  onSteerLeftChange: (held: boolean) => void;
  onSteerRightChange: (held: boolean) => void;
  onJumpPress: () => void;
  onJumpRelease: () => void;
}

export const GameHud: React.FC<GameHudProps> = ({
  hud,
  muted,
  showTouchControls,
  onToggleMute,
  onPause,
  onPhotoMode,
  onSteerLeftChange,
  onSteerRightChange,
  onJumpPress,
  onJumpRelease,
}) => {
  const steerPadRef = useRef<HTMLDivElement | null>(null);
  const steerPointerIdRef = useRef<number | null>(null);
  const jumpPointerIdRef = useRef<number | null>(null);
  const [activeDir, setActiveDir] = useState<'left' | 'right' | null>(null);
  const [jumpHeld, setJumpHeld] = useState(false);

  const applySteerFromClientX = (clientX: number) => {
    const pad = steerPadRef.current;
    if (!pad) return;
    const rect = pad.getBoundingClientRect();
    const isLeft = clientX < rect.left + rect.width * 0.5;
    if (isLeft) {
      setActiveDir('left');
      onSteerLeftChange(true);
      onSteerRightChange(false);
    } else {
      setActiveDir('right');
      onSteerLeftChange(false);
      onSteerRightChange(true);
    }
  };

  const clearSteer = () => {
    steerPointerIdRef.current = null;
    setActiveDir(null);
    onSteerLeftChange(false);
    onSteerRightChange(false);
  };

  return (
    <div className="fixed inset-0 z-10 pointer-events-none flex flex-col justify-between p-4 sm:p-6 pt-[max(1rem,env(safe-area-inset-top))] pb-[max(1rem,env(safe-area-inset-bottom))]">
      {/* Top Perimeter Row */}
      <div className="flex items-start justify-between gap-4">
        {/* Top-Left Readout: Distance, Score, Motes, Weather, Daily Trial, & Solar Clock */}
        <div
          className="rounded-xl px-3.5 py-2.5 sm:px-4 sm:py-3 text-[#fbf3e8]"
          style={{
            background: 'rgba(24, 20, 18, 0.58)',
            border: '1px solid rgba(255, 244, 228, 0.16)',
            boxShadow: '0 12px 32px rgba(10, 6, 4, 0.25)',
          }}
        >
          <div className="flex items-baseline gap-3">
            <span
              className="font-display text-3xl sm:text-4xl font-semibold tabular-nums leading-none"
              data-testid="hud-distance"
            >
              {hud.distance}
              <span className="text-base font-normal text-[#dfc8ab] ml-0.5">m</span>
            </span>

            {hud.flowCombo > 1 && (
              <span
                className="text-xs font-semibold tracking-wide uppercase text-[#f7c873] tabular-nums"
                data-testid="hud-combo-badge"
              >
                {hud.flowCombo}× Combo
              </span>
            )}
          </div>

          <div className="flex items-center gap-2.5 text-xs text-[#e5cfb4] mt-1.5 tabular-nums">
            <span data-testid="hud-score">{hud.score.toLocaleString()} pts</span>
            <span aria-hidden="true">·</span>
            <span className="inline-flex items-center gap-1" data-testid="hud-motes">
              {/* Matches in-world Sun Mote octahedron */}
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                <path
                  d="M12 2L20 12L12 22L4 12L12 2Z"
                  fill="#ffcf6e"
                  stroke="#3b2608"
                  strokeWidth="1.6"
                />
              </svg>
              {hud.motes}
            </span>
            <span className="hidden sm:inline" aria-hidden="true">·</span>
            <span className="hidden sm:inline text-[#d4bea2]">
              {getWeatherLabel(hud.weather)} · {getPerspectiveLabel(hud.perspectiveZone)}
            </span>
          </div>

          {/* Subtle Celestial Clock & Day/Night Shift Indicator */}
          <div
            className="mt-2 pt-2 border-t border-[#fff4e4]/12 flex items-center justify-between gap-3 text-xs"
            data-testid="hud-solar-clock"
            title={`Day Shift: ${Math.round(hud.solarProgress * 100)}% (${hud.distance}m / 1300m full daylight cycle)`}
          >
            <div className="flex items-center gap-2">
              {/* Miniature celestial sky arc with glowing sun marker along daylight curve */}
              <div className="relative w-7 h-3.5 shrink-0 flex items-end justify-center">
                <svg width="28" height="14" viewBox="0 0 28 14" fill="none" className="overflow-visible">
                  <path
                    d="M2 13 C2 4, 26 4, 26 13"
                    stroke="rgba(255, 244, 228, 0.28)"
                    strokeWidth="1.5"
                    strokeDasharray="2 2"
                  />
                  <circle
                    cx={2 + hud.solarProgress * 24}
                    cy={13 - Math.sin(hud.solarProgress * Math.PI) * 10}
                    r="2.8"
                    fill={hud.solarProgress > 0.82 ? '#ff9158' : hud.solarProgress > 0.65 ? '#ffa834' : '#fff176'}
                    stroke="#2e1a12"
                    strokeWidth="0.8"
                  />
                </svg>
              </div>

              <div className="flex items-center gap-1.5 leading-none">
                <span className="font-medium text-[#fbf3e8] tracking-tight text-[11px] sm:text-xs">
                  {getSolarPhaseLabel(hud.solarPhase)}
                </span>
                <span className="text-[#decab2] tabular-nums text-[10px] sm:text-[11px]">
                  {getSolarTimeString(hud.solarProgress)}
                </span>
              </div>
            </div>

            {/* Shift Cycle Progress Gauge */}
            <div className="flex items-center gap-1 text-[10px] text-[#decab2] tabular-nums shrink-0">
              <span className="hidden sm:inline opacity-75">Cycle</span>
              <span className="font-semibold text-[#f7c873]">{Math.round(hud.solarProgress * 100)}%</span>
            </div>
          </div>

          <div className="text-[11px] text-[#d9c1a3] mt-1.5 tabular-nums flex items-center gap-1.5">
            <span>Daily Trial</span>
            <span aria-hidden="true">·</span>
            {hud.challengeCompleted ? (
              <span className="text-[#9ee0b8] font-medium">Complete</span>
            ) : (
              <span>
                {Math.min(hud.challengeProgress, hud.challengeTarget)}/{hud.challengeTarget}
                {hud.challengeMetric === 'distance' ? 'm' : ' motes'}
              </span>
            )}
          </div>
        </div>

        {/* Top-Center Trick Combo Pop-up & Whisper Banner (non-blocking) */}
        <div className="flex flex-col items-center gap-2 pointer-events-none">
          {hud.trickPopup && (
            <div
              key={hud.trickPopup.seq}
              data-testid="hud-trick-popup"
              className="trick-pop-in px-4 py-2 rounded-xl text-center"
              style={{
                background: hud.trickPopup.airborne
                  ? 'rgba(26, 22, 20, 0.72)'
                  : 'rgba(32, 24, 20, 0.84)',
                border: hud.trickPopup.airborne
                  ? '1px solid rgba(247, 200, 115, 0.42)'
                  : '1px solid rgba(212, 93, 59, 0.65)',
                boxShadow: '0 10px 26px rgba(10, 6, 4, 0.28)',
              }}
            >
              <div className="flex items-center justify-center gap-2">
                <span className="font-display text-sm sm:text-base font-semibold tracking-tight text-[#fff7eb]">
                  {hud.trickPopup.title}
                </span>
                <span className="text-xs font-semibold uppercase tracking-wider text-[#f7c873] tabular-nums">
                  {hud.trickPopup.combo}× Combo
                </span>
              </div>
              <div className="text-[11px] font-medium tabular-nums mt-0.5 text-[#f0d9ba]">
                {hud.trickPopup.airborne
                  ? 'Land clean to lock bonus'
                  : `+${hud.trickPopup.points.toLocaleString()} pts`}
              </div>
            </div>
          )}

          {hud.bannerText && (
            <div
              className="hidden sm:block px-4 py-2 rounded-lg text-xs font-medium tracking-[0.12em] uppercase text-[#fff6e8]"
              style={{
                background: 'rgba(26, 22, 20, 0.54)',
                border: '1px solid rgba(246, 199, 120, 0.25)',
              }}
            >
              {hud.bannerText}
            </div>
          )}
        </div>

        {/* Top-Right Compact Utility Controls */}
        <div className="pointer-events-auto flex items-center gap-2 shrink-0">
          <button
            type="button"
            tabIndex={-1}
            aria-label={muted ? 'Unmute audio (M)' : 'Mute audio (M)'}
            title="Mute (M)"
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleMute();
            }}
            className="w-11 h-11 rounded-xl flex items-center justify-center text-[#fbf3e8] hover:bg-[#2c2421]/85 transition-colors cursor-pointer"
            style={{
              background: 'rgba(24, 20, 18, 0.52)',
              border: '1px solid rgba(255, 244, 228, 0.14)',
            }}
          >
            {muted ? (
              <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M11 5L6 9H2v6h4l5 4V5z" />
                <line x1="23" y1="9" x2="17" y2="15" />
                <line x1="17" y1="9" x2="23" y2="15" />
              </svg>
            ) : (
              <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M11 5L6 9H2v6h4l5 4V5z" />
                <path d="M15.54 8.46a5 5 0 0 1 0 7.07" />
              </svg>
            )}
          </button>

          <button
            type="button"
            tabIndex={-1}
            aria-label="Photo Mode (C)"
            title="Photo Mode (C)"
            data-testid="hud-photo-mode-btn"
            onClick={(e) => {
              e.currentTarget.blur();
              onPhotoMode();
            }}
            className="w-11 h-11 rounded-xl flex items-center justify-center text-[#fbf3e8] hover:bg-[#2c2421]/85 transition-colors cursor-pointer"
            style={{
              background: 'rgba(24, 20, 18, 0.52)',
              border: '1px solid rgba(255, 244, 228, 0.14)',
            }}
          >
            <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z" />
              <circle cx="12" cy="13" r="4" />
            </svg>
          </button>

          <button
            type="button"
            tabIndex={-1}
            aria-label="Pause ride (Esc)"
            title="Pause (Esc / P)"
            onClick={(e) => {
              e.currentTarget.blur();
              onPause();
            }}
            className="w-11 h-11 rounded-xl flex items-center justify-center text-[#fbf3e8] hover:bg-[#2c2421]/85 transition-colors cursor-pointer"
            style={{
              background: 'rgba(24, 20, 18, 0.52)',
              border: '1px solid rgba(255, 244, 228, 0.14)',
            }}
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
              <line x1="8" y1="5" x2="8" y2="19" />
              <line x1="16" y1="5" x2="16" y2="19" />
            </svg>
          </button>
        </div>
      </div>

      {/* Bottom Perimeter: Touch Steering & Jump on Mobile + Subtle Speed Readout */}
      <div className="flex items-end justify-between gap-3">
        {/* Left/Right Thumb Rocker Pad (visible on mobile/touch viewports) */}
        {showTouchControls ? (
          <div
            ref={steerPadRef}
            data-testid="mobile-steer-pad"
            className="pointer-events-auto flex items-center gap-2 touch-none select-none"
            onPointerDown={(e) => {
              e.stopPropagation();
              steerPointerIdRef.current = e.pointerId;
              try {
                e.currentTarget.setPointerCapture(e.pointerId);
              } catch {
                // Ignore if capture unsupported
              }
              applySteerFromClientX(e.clientX);
            }}
            onPointerMove={(e) => {
              if (steerPointerIdRef.current !== e.pointerId) return;
              e.stopPropagation();
              applySteerFromClientX(e.clientX);
            }}
            onPointerUp={(e) => {
              if (steerPointerIdRef.current !== e.pointerId) return;
              e.stopPropagation();
              clearSteer();
            }}
            onPointerCancel={(e) => {
              if (steerPointerIdRef.current !== e.pointerId) return;
              e.stopPropagation();
              clearSteer();
            }}
          >
            <button
              type="button"
              tabIndex={-1}
              aria-label="Steer left"
              data-testid="touch-left"
              onClick={(e) => e.currentTarget.blur()}
              className="w-16 h-15 rounded-2xl flex items-center justify-center text-[#fbf3e8] transition-transform cursor-pointer"
              style={{
                background:
                  activeDir === 'left'
                    ? 'rgba(212, 93, 59, 0.72)'
                    : 'rgba(24, 20, 18, 0.48)',
                border:
                  activeDir === 'left'
                    ? '1px solid rgba(255, 224, 178, 0.65)'
                    : '1px solid rgba(255, 244, 228, 0.18)',
                transform: activeDir === 'left' ? 'scale(0.95)' : 'scale(1)',
              }}
            >
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
                <polyline points="15 18 9 12 15 6" />
              </svg>
            </button>

            <button
              type="button"
              tabIndex={-1}
              aria-label="Steer right"
              data-testid="touch-right"
              onClick={(e) => e.currentTarget.blur()}
              className="w-16 h-15 rounded-2xl flex items-center justify-center text-[#fbf3e8] transition-transform cursor-pointer"
              style={{
                background:
                  activeDir === 'right'
                    ? 'rgba(212, 93, 59, 0.72)'
                    : 'rgba(24, 20, 18, 0.48)',
                border:
                  activeDir === 'right'
                    ? '1px solid rgba(255, 224, 178, 0.65)'
                    : '1px solid rgba(255, 244, 228, 0.18)',
                transform: activeDir === 'right' ? 'scale(0.95)' : 'scale(1)',
              }}
            >
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
                <polyline points="9 18 15 12 9 6" />
              </svg>
            </button>
          </div>
        ) : (
          <div />
        )}

        {/* Bottom-Right: Speed indicator + Mobile Jump/Backflip button */}
        <div className="flex flex-col items-end gap-2">
          <div
            className="rounded-lg px-3 py-1.5 text-xs text-[#f2e4d2] tabular-nums flex items-center gap-2"
            style={{
              background: 'rgba(24, 20, 18, 0.45)',
              border: '1px solid rgba(255, 244, 228, 0.12)',
            }}
          >
            <span>{hud.speedKmh} km/h</span>
            {hud.boostActive && (
              <>
                <span aria-hidden="true">·</span>
                <span className="text-[#f7c873] font-semibold">Boost</span>
              </>
            )}
          </div>

          {showTouchControls && (
            <button
              type="button"
              tabIndex={-1}
              aria-label="Jump and backflip"
              data-testid="touch-jump"
              onClick={(e) => e.currentTarget.blur()}
              onPointerDown={(e) => {
                e.stopPropagation();
                jumpPointerIdRef.current = e.pointerId;
                try {
                  e.currentTarget.setPointerCapture(e.pointerId);
                } catch {
                  // Ignore
                }
                setJumpHeld(true);
                onJumpPress();
              }}
              onPointerUp={(e) => {
                if (jumpPointerIdRef.current !== e.pointerId) return;
                e.stopPropagation();
                jumpPointerIdRef.current = null;
                setJumpHeld(false);
                onJumpRelease();
              }}
              onPointerCancel={(e) => {
                if (jumpPointerIdRef.current !== e.pointerId) return;
                e.stopPropagation();
                jumpPointerIdRef.current = null;
                setJumpHeld(false);
                onJumpRelease();
              }}
              className="pointer-events-auto w-16 h-15 rounded-2xl flex items-center justify-center text-[#fbf3e8] touch-none select-none transition-transform cursor-pointer"
              style={{
                background: jumpHeld
                  ? 'rgba(212, 93, 59, 0.78)'
                  : 'rgba(24, 20, 18, 0.5)',
                border: jumpHeld
                  ? '1px solid rgba(255, 224, 178, 0.7)'
                  : '1px solid rgba(255, 244, 228, 0.18)',
                transform: jumpHeld ? 'scale(0.95)' : 'scale(1)',
              }}
            >
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
                <polyline points="18 15 12 9 6 15" />
              </svg>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
