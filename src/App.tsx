import { useCallback, useEffect, useRef, useState } from 'react';
import { DesertAudioEngine } from './game/audio';
import { DuneEngine } from './game/DuneEngine';
import { GameHud } from './components/GameHud';
import { GameOverModal, PauseModal } from './components/GameModals';
import { TitleOverlay } from './components/TitleOverlay';
import { ShopModal } from './components/ShopModal';
import { PhotoModeOverlay } from './components/PhotoModeOverlay';
import { getDailyChallenge, loadDailyCompletion } from './game/challenges';
import { initTelegramMiniApp, triggerTelegramHaptic } from './game/telegram';
import { computeTouchDragSteer } from './game/touchControls';
import type { GamePhase, HudSnapshot, RunSummary, WeatherMode } from './game/types';

const INITIAL_CHALLENGE = getDailyChallenge();

const INITIAL_HUD: HudSnapshot = {
  distance: 0,
  score: 0,
  motes: 0,
  speedKmh: 65,
  flowCombo: 1,
  boostActive: false,
  airFlips: 0,
  weather: 'clear',
  perspectiveZone: 'ridge',
  solarPhase: 'dawn',
  solarProgress: 0,
  bannerText: null,
  trickPopup: null,
  challengeProgress: 0,
  challengeTarget: INITIAL_CHALLENGE.target,
  challengeMetric: INITIAL_CHALLENGE.metric,
  challengeCompleted: false,
};

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<DuneEngine | null>(null);
  const audioRef = useRef<DesertAudioEngine | null>(null);

  const [phase, setPhase] = useState<GamePhase>(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get('autostart') === '1' ? 'playing' : 'title';
  });
  const phaseRef = useRef<GamePhase>(phase);

  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [muted, setMuted] = useState(false);
  const [weatherMode, setWeatherMode] = useState<WeatherMode>('dynamic');
  const [zenMode, setZenMode] = useState(false);
  const [bestStats, setBestStats] = useState({ bestDistance: 0, bestScore: 0 });
  const [runSummary, setRunSummary] = useState<RunSummary | null>(null);
  const [dailyChallenge] = useState(() => getDailyChallenge());
  const [dailyCompleted, setDailyCompleted] = useState(
    () => loadDailyCompletion(getDailyChallenge().dateKey).completedToday
  );
  const [showTouchControls, setShowTouchControls] = useState(() => {
    if (typeof window === 'undefined') return false;
    return (
      window.innerWidth < 768 ||
      window.matchMedia('(pointer: coarse)').matches
    );
  });
  const [showBazaar, setShowBazaar] = useState(false);
  const [photoSettings, setPhotoSettings] = useState({
    dofEnabled: true,
    aperture: 3.8,
    focalRange: 0.28,
    fov: 48,
  });

  const handleCaptureScreenshot = useCallback(() => {
    if (!engineRef.current) return;
    const dataUrl = engineRef.current.captureScreenshot();
    const link = document.createElement('a');
    link.download = `sirocco-desert-vista-${Math.round(hud.distance)}m.png`;
    link.href = dataUrl;
    link.click();
  }, [hud.distance]);

  const transitionPhase = useCallback((next: GamePhase) => {
    phaseRef.current = next;
    document.body.dataset.state = next;
    setPhase(next);
    engineRef.current?.clearInputs();
    engineRef.current?.setPhase(next);
    if (engineRef.current) {
      setBestStats(engineRef.current.getBestStats());
    }
  }, []);

  const handleStart = useCallback(() => {
    audioRef.current?.unlock();
    setRunSummary(null);
    phaseRef.current = 'playing';
    document.body.dataset.state = 'playing';
    setPhase('playing');
    engineRef.current?.restart();
    if (engineRef.current) {
      setBestStats(engineRef.current.getBestStats());
    }
  }, []);

  const handleToggleMute = useCallback(() => {
    if (!audioRef.current) return;
    audioRef.current.unlock();
    const nextMuted = !audioRef.current.isMuted();
    audioRef.current.setMuted(nextMuted);
    setMuted(nextMuted);
  }, []);

  const handleSelectWeather = useCallback((mode: WeatherMode) => {
    setWeatherMode(mode);
    engineRef.current?.setWeatherMode(mode);
  }, []);

  const handleToggleZenMode = useCallback(() => {
    setZenMode((prev) => {
      const next = !prev;
      engineRef.current?.setZenMode(next);
      return next;
    });
  }, []);

  // Initialize Telegram Mini App WebView + responsive touch control detection
  useEffect(() => {
    initTelegramMiniApp();
    const updateTouchVisibility = () => {
      setShowTouchControls(
        window.innerWidth < 768 ||
          window.matchMedia('(pointer: coarse)').matches
      );
    };
    updateTouchVisibility();
    window.addEventListener('resize', updateTouchVisibility);
    return () => window.removeEventListener('resize', updateTouchVisibility);
  }, []);

  // Initialize isolated Three.js engine + audio engine once
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const audio = new DesertAudioEngine();
    audioRef.current = audio;

    const engine = new DuneEngine(container, audio, {
      onHudUpdate: (snapshot) => {
        setHud(snapshot);
      },
      onGameOver: (summary) => {
        triggerTelegramHaptic('medium');
        setRunSummary(summary);
        setBestStats({
          bestDistance: summary.bestDistance,
          bestScore: summary.bestScore,
        });
        setDailyCompleted(summary.challengeStatus.completedToday);
        phaseRef.current = 'gameover';
        document.body.dataset.state = 'gameover';
        setPhase('gameover');
      },
    });
    engineRef.current = engine;
    setBestStats(engine.getBestStats());

    document.body.dataset.state = phaseRef.current;
    engine.setPhase(phaseRef.current);

    return () => {
      engine.dispose();
      audio.dispose();
      engineRef.current = null;
      audioRef.current = null;
    };
  }, []);

  // Global keyboard controls + focus-loss input reset
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const code = e.code;
      const current = phaseRef.current;

      if (code === 'KeyM') {
        handleToggleMute();
        return;
      }

      if (current === 'title') {
        if (code === 'Enter' || code === 'Space') {
          e.preventDefault();
          handleStart();
        }
        return;
      }

      if (code === 'KeyC') {
        if (current === 'playing') {
          e.preventDefault();
          transitionPhase('photo');
        } else if (current === 'photo') {
          e.preventDefault();
          transitionPhase('playing');
        }
        return;
      }

      if (code === 'Escape' || code === 'KeyP') {
        if (current === 'playing') {
          e.preventDefault();
          transitionPhase('paused');
        } else if (current === 'paused') {
          e.preventDefault();
          transitionPhase('playing');
        } else if (current === 'photo') {
          e.preventDefault();
          transitionPhase('playing');
        }
        return;
      }

      if ((current === 'paused' || current === 'gameover') && code === 'KeyR') {
        e.preventDefault();
        handleStart();
        return;
      }

      if (current === 'gameover' && code === 'Enter') {
        e.preventDefault();
        handleStart();
        return;
      }

      if (current !== 'playing' || !engineRef.current) return;

      if (code === 'ArrowLeft' || code === 'KeyA') {
        e.preventDefault();
        engineRef.current.updateInput({ left: true });
      } else if (code === 'ArrowRight' || code === 'KeyD') {
        e.preventDefault();
        engineRef.current.updateInput({ right: true });
      } else if (code === 'Space' || code === 'ArrowUp' || code === 'KeyW') {
        e.preventDefault();
        if (!e.repeat) {
          engineRef.current.triggerJump();
        }
      } else if (code === 'ArrowDown' || code === 'KeyS') {
        e.preventDefault();
        engineRef.current.updateInput({ tuck: true });
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      const engine = engineRef.current;
      if (!engine) return;
      const code = e.code;
      if (code === 'ArrowLeft' || code === 'KeyA') {
        engine.updateInput({ left: false });
      } else if (code === 'ArrowRight' || code === 'KeyD') {
        engine.updateInput({ right: false });
      } else if (code === 'Space' || code === 'ArrowUp' || code === 'KeyW') {
        engine.releaseJump();
      } else if (code === 'ArrowDown' || code === 'KeyS') {
        engine.updateInput({ tuck: false });
      }
    };

    const clearOnBlur = () => {
      engineRef.current?.clearInputs();
    };

    const onVisibility = () => {
      if (document.hidden) {
        engineRef.current?.clearInputs();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', clearOnBlur);
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', clearOnBlur);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [handleStart, handleToggleMute, transitionPhase]);

  // Responsive mobile & Telegram thumb-glide steering + tap/swipe jump on canvas
  const pointerStateRef = useRef<{
    active: boolean;
    pointerId: number | null;
    anchorX: number;
    startY: number;
    dragged: boolean;
    jumped: boolean;
    holdTimer: number | null;
  }>({
    active: false,
    pointerId: null,
    anchorX: 0,
    startY: 0,
    dragged: false,
    jumped: false,
    holdTimer: null,
  });

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (phaseRef.current !== 'playing' || !engineRef.current) return;
    if (pointerStateRef.current.active) return; // keep multi-touch steady
    audioRef.current?.unlock();
    if (pointerStateRef.current.holdTimer !== null) {
      window.clearTimeout(pointerStateRef.current.holdTimer);
    }
    const holdTimer = window.setTimeout(() => {
      const ps = pointerStateRef.current;
      if (ps.active && !ps.dragged && !ps.jumped && phaseRef.current === 'playing') {
        ps.jumped = true;
        triggerTelegramHaptic('light');
        engineRef.current?.triggerJump();
      }
    }, 150);

    pointerStateRef.current = {
      active: true,
      pointerId: e.pointerId,
      anchorX: e.clientX,
      startY: e.clientY,
      dragged: false,
      jumped: false,
      holdTimer,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const ps = pointerStateRef.current;
    if (
      !ps.active ||
      ps.pointerId !== e.pointerId ||
      phaseRef.current !== 'playing' ||
      !engineRef.current
    ) {
      return;
    }

    const res = computeTouchDragSteer(ps.anchorX, e.clientX, 52, 4);
    ps.anchorX = res.nextAnchorX;

    if (res.isDragging) {
      ps.dragged = true;
      if (ps.holdTimer !== null) {
        window.clearTimeout(ps.holdTimer);
        ps.holdTimer = null;
      }
      engineRef.current.updateInput({ pointerSteer: res.steer });
    }

    // Optional vertical swipe gestures (swipe up = jump, swipe down = tuck)
    const dy = e.clientY - ps.startY;
    if (dy < -34 && !ps.jumped) {
      ps.jumped = true;
      ps.dragged = true;
      if (ps.holdTimer !== null) {
        window.clearTimeout(ps.holdTimer);
        ps.holdTimer = null;
      }
      triggerTelegramHaptic('light');
      engineRef.current.triggerJump();
    } else if (dy > 38) {
      ps.dragged = true;
      engineRef.current.updateInput({ tuck: true });
    } else {
      engineRef.current.updateInput({ tuck: false });
    }
  };

  const handlePointerEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    const ps = pointerStateRef.current;
    if (!ps.active || (ps.pointerId !== null && ps.pointerId !== e.pointerId)) return;
    if (ps.holdTimer !== null) {
      window.clearTimeout(ps.holdTimer);
      ps.holdTimer = null;
    }
    if (ps.active && !ps.dragged && !ps.jumped && phaseRef.current === 'playing') {
      triggerTelegramHaptic('light');
      engineRef.current?.triggerJump();
      window.setTimeout(() => engineRef.current?.releaseJump(), 90);
    } else {
      engineRef.current?.releaseJump();
    }
    ps.active = false;
    ps.pointerId = null;
    engineRef.current?.updateInput({ pointerSteer: 0, tuck: false });
  };

  return (
    <main className="relative w-full h-full overflow-hidden">
      {/* Isolated WebGL Viewport Container */}
      <div
        ref={mountRef}
        className="fixed inset-0 z-0"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerEnd}
        onPointerCancel={handlePointerEnd}
      />

      {phase === 'title' && (
        <TitleOverlay
          bestDistance={bestStats.bestDistance}
          bestScore={bestStats.bestScore}
          muted={muted}
          dailyChallenge={dailyChallenge}
          dailyCompleted={dailyCompleted}
          onStart={handleStart}
          onToggleMute={handleToggleMute}
          onOpenBazaar={() => setShowBazaar(true)}
        />
      )}

      {showBazaar && <ShopModal onClose={() => setShowBazaar(false)} />}

      {phase === 'playing' && (
        <GameHud
          hud={hud}
          muted={muted}
          showTouchControls={showTouchControls}
          onToggleMute={handleToggleMute}
          onPause={() => transitionPhase('paused')}
          onPhotoMode={() => transitionPhase('photo')}
          onSteerLeftChange={(held) => {
            audioRef.current?.unlock();
            engineRef.current?.updateInput({ left: held });
          }}
          onSteerRightChange={(held) => {
            audioRef.current?.unlock();
            engineRef.current?.updateInput({ right: held });
          }}
          onJumpPress={() => {
            audioRef.current?.unlock();
            triggerTelegramHaptic('light');
            engineRef.current?.triggerJump();
          }}
          onJumpRelease={() => {
            engineRef.current?.releaseJump();
          }}
        />
      )}

      {phase === 'photo' && (
        <PhotoModeOverlay
          distance={hud.distance}
          solarProgress={hud.solarProgress}
          solarPhase={hud.solarPhase}
          dofEnabled={photoSettings.dofEnabled}
          aperture={photoSettings.aperture}
          focalRange={photoSettings.focalRange}
          fov={photoSettings.fov}
          onToggleDof={(enabled) => {
            engineRef.current?.setPhotoDof(enabled);
            setPhotoSettings((prev) => ({ ...prev, dofEnabled: enabled }));
          }}
          onSetAperture={(ap) => {
            engineRef.current?.setPhotoDof(photoSettings.dofEnabled, ap);
            setPhotoSettings((prev) => ({ ...prev, aperture: ap }));
          }}
          onSetFocalRange={(range) => {
            engineRef.current?.setPhotoDof(photoSettings.dofEnabled, undefined, range);
            setPhotoSettings((prev) => ({ ...prev, focalRange: range }));
          }}
          onSetFov={(f) => {
            engineRef.current?.setPhotoFov(f);
            setPhotoSettings((prev) => ({ ...prev, fov: f }));
          }}
          onOrbitCamera={(deltaYaw, deltaPitch, deltaDist) => {
            engineRef.current?.adjustPhotoOrbit(deltaYaw, deltaPitch, deltaDist);
          }}
          onResetCamera={() => {
            engineRef.current?.resetPhotoCamera();
            setPhotoSettings((prev) => ({ ...prev, fov: 48 }));
          }}
          onCapture={handleCaptureScreenshot}
          onResume={() => transitionPhase('playing')}
        />
      )}

      {phase === 'paused' && (
        <PauseModal
          weatherMode={weatherMode}
          zenMode={zenMode}
          onSelectWeather={handleSelectWeather}
          onToggleZenMode={handleToggleZenMode}
          onResume={() => transitionPhase('playing')}
          onPhotoMode={() => transitionPhase('photo')}
          onRestart={handleStart}
          onTitle={() => transitionPhase('title')}
        />
      )}

      {phase === 'gameover' && runSummary && (
        <GameOverModal
          summary={runSummary}
          onRetry={handleStart}
          onTitle={() => transitionPhase('title')}
        />
      )}
    </main>
  );
}
