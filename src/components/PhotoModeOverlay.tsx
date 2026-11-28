import React, { useEffect, useRef, useState } from 'react';
import { getSolarPhaseLabel, getSolarTimeString } from '../game/weather';

interface PhotoModeOverlayProps {
  distance: number;
  solarProgress: number;
  solarPhase: 'dawn' | 'morning' | 'afternoon' | 'golden' | 'dusk';
  dofEnabled: boolean;
  aperture: number;
  focalRange: number;
  fov: number;
  onToggleDof: (enabled: boolean) => void;
  onSetAperture: (aperture: number) => void;
  onSetFocalRange: (focalRange: number) => void;
  onSetFov: (fov: number) => void;
  onOrbitCamera: (deltaYaw: number, deltaPitch: number, deltaDist?: number) => void;
  onResetCamera: () => void;
  onCapture: () => void;
  onResume: () => void;
}

export const PhotoModeOverlay: React.FC<PhotoModeOverlayProps> = ({
  distance,
  solarProgress,
  solarPhase,
  dofEnabled,
  aperture,
  focalRange,
  fov,
  onToggleDof,
  onSetAperture,
  onSetFocalRange,
  onSetFov,
  onOrbitCamera,
  onResetCamera,
  onCapture,
  onResume,
}) => {
  const [uiHidden, setUiHidden] = useState(false);
  const [shutterFlash, setShutterFlash] = useState(false);
  const [activeTab, setActiveTab] = useState<'lens' | 'focus'>('lens');
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);

  const handleCapture = () => {
    setShutterFlash(true);
    setTimeout(() => setShutterFlash(false), 240);
    onCapture();
  };

  // Keyboard shortcut to toggle UI or capture
  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.code === 'KeyH') {
        setUiHidden((prev) => !prev);
      } else if (e.code === 'Space' && !e.repeat) {
        handleCapture();
      } else if (e.code === 'Escape') {
        onResume();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [onResume]);

  return (
    <div
      className="fixed inset-0 z-20 select-none overflow-hidden"
      onPointerDown={(e) => {
        // Drag anywhere on background to orbit camera
        touchStartRef.current = { x: e.clientX, y: e.clientY };
      }}
      onPointerMove={(e) => {
        if (!touchStartRef.current || e.buttons === 0) return;
        const dx = e.clientX - touchStartRef.current.x;
        const dy = e.clientY - touchStartRef.current.y;
        touchStartRef.current = { x: e.clientX, y: e.clientY };
        onOrbitCamera(-dx * 0.007, dy * 0.007);
      }}
      onPointerUp={() => {
        touchStartRef.current = null;
      }}
      onWheel={(e) => {
        e.preventDefault();
        onOrbitCamera(0, 0, e.deltaY * 0.04);
      }}
    >
      {/* Visual Shutter Flash */}
      {shutterFlash && (
        <div className="absolute inset-0 bg-[#fffdf8] opacity-90 transition-opacity duration-200 pointer-events-none z-50" />
      )}

      {/* Floating Pill if UI is Hidden */}
      {uiHidden && (
        <div className="absolute bottom-6 left-1/2 -translate-x-1/2 z-30 pointer-events-auto">
          <button
            type="button"
            onClick={() => setUiHidden(false)}
            className="px-4 py-2 rounded-xl text-xs font-medium text-[#fbf3e8] bg-[#1a1614]/75 border border-[#fff4e4]/20 shadow-lg hover:bg-[#28221f] transition-all cursor-pointer backdrop-blur-md"
          >
            Show Controls (H)
          </button>
        </div>
      )}

      {/* Photo Mode Framing Corner Accents */}
      <div className="absolute inset-4 sm:inset-8 pointer-events-none border border-[#fff4e4]/10 rounded-2xl flex flex-col justify-between p-4">
        <div className="flex justify-between items-start">
          <div className="w-4 h-4 border-t-2 border-l-2 border-[#fff4e4]/40" />
          {/* Subtle Vista Meta Stamp */}
          <div className="text-[11px] tracking-[0.16em] uppercase text-[#edd9c0]/80 font-medium px-3 py-1 rounded-md bg-[#181412]/45 backdrop-blur-sm border border-[#fff4e4]/10 flex items-center gap-2">
            <span>Sirocco</span>
            <span>·</span>
            <span>{distance}m</span>
            <span>·</span>
            <span>{getSolarPhaseLabel(solarPhase)}</span>
            <span>·</span>
            <span>{getSolarTimeString(solarProgress)}</span>
          </div>
          <div className="w-4 h-4 border-t-2 border-r-2 border-[#fff4e4]/40" />
        </div>

        <div className="flex justify-between items-end">
          <div className="w-4 h-4 border-b-2 border-l-2 border-[#fff4e4]/40" />
          <div className="w-4 h-4 border-b-2 border-r-2 border-[#fff4e4]/40" />
        </div>
      </div>

      {/* Main Bottom Control Dock */}
      {!uiHidden && (
        <div className="absolute bottom-4 sm:bottom-6 left-1/2 -translate-x-1/2 w-[94%] max-w-xl z-30 pointer-events-auto">
          <div
            className="rounded-2xl p-4 sm:p-5 text-[#fbf3e8] backdrop-blur-lg"
            style={{
              background: 'rgba(24, 20, 18, 0.85)',
              border: '1px solid rgba(255, 244, 228, 0.18)',
              boxShadow: '0 24px 60px rgba(10, 6, 4, 0.5)',
            }}
          >
            {/* Header / Tabs */}
            <div className="flex items-center justify-between mb-3 border-b border-[#fff4e4]/12 pb-2.5">
              <div className="flex items-center gap-2">
                <span className="text-base">📷</span>
                <span className="font-display font-semibold text-sm sm:text-base tracking-tight">
                  Photo Mode
                </span>
                <span className="text-[11px] text-[#decab2] hidden sm:inline">
                  · Drag to orbit vista
                </span>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setActiveTab('lens')}
                  className={`px-3 py-1 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                    activeTab === 'lens'
                      ? 'bg-[#d45d3b] text-[#fffaf2]'
                      : 'bg-[#312824] text-[#decab2] hover:bg-[#3d322d]'
                  }`}
                >
                  Lens &amp; DoF
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('focus')}
                  className={`px-3 py-1 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                    activeTab === 'focus'
                      ? 'bg-[#d45d3b] text-[#fffaf2]'
                      : 'bg-[#312824] text-[#decab2] hover:bg-[#3d322d]'
                  }`}
                >
                  Camera Angle
                </button>
              </div>
            </div>

            {/* Tab 1: Lens & Depth of Field */}
            {activeTab === 'lens' && (
              <div className="space-y-3.5 mb-4">
                {/* DoF Toggle & Bokeh Slider */}
                <div className="flex items-center justify-between gap-4">
                  <div>
                    <div className="text-xs font-medium text-[#f5e7d5] flex items-center gap-1.5">
                      <span>Depth of Field Bokeh</span>
                      <span className="text-[10px] text-[#e0cbaf] tabular-nums">
                        {dofEnabled ? `f/${(8 / aperture).toFixed(1)}` : 'Off'}
                      </span>
                    </div>
                    <div className="text-[10px] text-[#cdb599]">
                      Optical blur on distant dunes &amp; foreground
                    </div>
                  </div>

                  <button
                    type="button"
                    role="switch"
                    aria-checked={dofEnabled}
                    data-testid="photo-dof-toggle"
                    onClick={() => onToggleDof(!dofEnabled)}
                    className={`w-12 h-6 rounded-full transition-colors relative cursor-pointer shrink-0 ${
                      dofEnabled ? 'bg-[#d45d3b]' : 'bg-[#403530]'
                    }`}
                  >
                    <span
                      className={`block w-4 h-4 rounded-full bg-[#fbf3e8] transition-transform duration-150 absolute top-1 ${
                        dofEnabled ? 'left-7' : 'left-1'
                      }`}
                    />
                  </button>
                </div>

                {dofEnabled && (
                  <div className="grid grid-cols-3 gap-2">
                    {[
                      { label: 'Subtle', val: 2.2, fStop: 'f/4.0' },
                      { label: 'Cinematic', val: 3.8, fStop: 'f/2.0' },
                      { label: 'Dreamy', val: 5.6, fStop: 'f/1.4' },
                    ].map((preset) => {
                      const active = Math.abs(aperture - preset.val) < 0.4;
                      return (
                        <button
                          key={preset.label}
                          type="button"
                          onClick={() => onSetAperture(preset.val)}
                          className={`py-1.5 px-2 rounded-lg text-xs font-medium text-center border transition-all cursor-pointer ${
                            active
                              ? 'bg-[#d45d3b]/25 border-[#f6c778] text-[#fffaf2]'
                              : 'bg-[#2b221e]/80 border-[#fff4e4]/10 text-[#d6bfa3] hover:bg-[#342a25]'
                          }`}
                        >
                          <div>{preset.label}</div>
                          <div className="text-[10px] opacity-75">{preset.fStop}</div>
                        </button>
                      );
                    })}
                  </div>
                )}

                {/* Focal Range */}
                {dofEnabled && (
                  <div className="flex items-center justify-between gap-3 text-xs">
                    <span className="text-[#decab2] shrink-0 text-[11px]">Focus Plane:</span>
                    <div className="flex gap-1.5 flex-1 justify-end">
                      {[
                        { label: 'Rider Sharp', range: 0.28 },
                        { label: 'Mid-Ground', range: 0.45 },
                        { label: 'Wide Vista', range: 0.72 },
                      ].map((fp) => {
                        const active = Math.abs(focalRange - fp.range) < 0.08;
                        return (
                          <button
                            key={fp.label}
                            type="button"
                            onClick={() => onSetFocalRange(fp.range)}
                            className={`px-2.5 py-1 rounded text-[11px] font-medium transition-colors cursor-pointer ${
                              active
                                ? 'bg-[#f4c77b] text-[#221a16]'
                                : 'bg-[#312824] text-[#d6bfa3] hover:bg-[#3c302a]'
                            }`}
                          >
                            {fp.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Tab 2: Camera Angle & Focal Length */}
            {activeTab === 'focus' && (
              <div className="space-y-3.5 mb-4">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-[#f5e7d5] font-medium">Lens Focal Length (FOV)</span>
                  <div className="flex gap-1.5">
                    {[
                      { label: '32mm Wide', fovVal: 62 },
                      { label: '50mm Classic', fovVal: 48 },
                      { label: '85mm Portrait', fovVal: 32 },
                    ].map((lens) => {
                      const active = Math.abs(fov - lens.fovVal) < 4;
                      return (
                        <button
                          key={lens.label}
                          type="button"
                          onClick={() => onSetFov(lens.fovVal)}
                          className={`px-2.5 py-1 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                            active
                              ? 'bg-[#d45d3b] text-[#fffaf2]'
                              : 'bg-[#312824] text-[#d6bfa3] hover:bg-[#3c302a]'
                          }`}
                        >
                          {lens.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="flex items-center justify-between gap-3 text-xs pt-1 border-t border-[#fff4e4]/10">
                  <span className="text-[#cdb599] text-[11px]">Orbit framing:</span>
                  <button
                    type="button"
                    onClick={onResetCamera}
                    className="px-3 py-1 rounded-lg text-xs font-medium bg-[#312824] text-[#e5cfb4] hover:bg-[#3d322d] transition-colors cursor-pointer"
                  >
                    Reset Angle
                  </button>
                </div>
              </div>
            )}

            {/* Bottom Actions Row */}
            <div className="flex items-center justify-between gap-2.5 pt-2 border-t border-[#fff4e4]/10">
              <button
                type="button"
                onClick={() => setUiHidden(true)}
                title="Hide interface to admire vista or take clean screenshot (H)"
                className="px-3 py-2 rounded-xl text-xs font-medium text-[#d6bfa3] hover:text-[#fffaf2] hover:bg-[#312824] transition-colors cursor-pointer"
              >
                Hide UI (H)
              </button>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  data-testid="photo-capture-btn"
                  onClick={handleCapture}
                  className="px-5 py-2.5 rounded-xl font-display font-semibold text-xs sm:text-sm text-[#fffaf2] bg-[#d45d3b] hover:bg-[#c14d2c] active:scale-[0.98] transition-all cursor-pointer flex items-center gap-1.5 shadow-lg"
                  style={{ boxShadow: '0 6px 20px rgba(212, 93, 59, 0.4)' }}
                >
                  <span>📸</span>
                  <span>Capture Vista</span>
                </button>

                <button
                  type="button"
                  data-testid="photo-resume-btn"
                  onClick={onResume}
                  className="px-4 py-2.5 rounded-xl text-xs sm:text-sm font-medium text-[#fbf3e8] bg-[#312824] hover:bg-[#3d322d] transition-colors cursor-pointer"
                >
                  Resume Ride
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
