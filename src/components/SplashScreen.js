import React, { useEffect, useRef, useState, useCallback } from 'react';
import pikoSplashDot1 from '../assets/branding/piko-splash-dot1.png';
import pikoSplashDot2 from '../assets/branding/piko-splash-dot2.png';
import pikoSplashDot3 from '../assets/branding/piko-splash.png';
import {
  preloadWelcomeAssets,
  preloadWorldMapAssets,
  preloadFaceModels,
  preloadGameplayAssets,
} from '../utils/preloader';
import './SplashScreen.css';

const DEFAULT_HOLD_MS = 1650;
const REALTIME_MIN_HOLD_MS = 3000;
const MAX_PRELOAD_WAIT_MS = 6500;
const DEFAULT_EXIT_MS = 350;
const REDUCED_MOTION_EXIT_MS = 150;
const DOT_CYCLE_MS = 450;

const SPLASH_DOT_FRAMES = {
  1: pikoSplashDot1,
  2: pikoSplashDot2,
  3: pikoSplashDot3,
};

function prefersReducedMotion() {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/**
 * SplashScreen (Phase 1a)
 * Displays the original high-resolution Figma PIKO splash artwork (#29: 7503dc7ba7447aade404608ee18f57d90080783d)
 * on initial load for ~1.5-2 seconds, then transitions smoothly to HomeScreen.
 * Users can skip immediately by clicking/tapping or pressing Enter/Space.
 */
function SplashScreen({
  onComplete,
  durationMs = DEFAULT_HOLD_MS,
  preloadTarget = 'initial',
}) {
  const [isExiting, setIsExiting] = useState(false);
  const [dotCount, setDotCount] = useState(1);
  const completedRef = useRef(false);
  const exitTimerRef = useRef(null);
  const holdTimerRef = useRef(null);

  // Animate "Getting things ready." -> ".." -> "..." at a natural loading cadence
  useEffect(() => {
    if (process.env.NODE_ENV === 'test') return undefined;
    const interval = setInterval(() => {
      setDotCount((prev) => (prev >= 3 ? 1 : prev + 1));
    }, DOT_CYCLE_MS);
    return () => clearInterval(interval);
  }, []);

  const finishSplash = useCallback(() => {
    if (completedRef.current) return;
    completedRef.current = true;

    if (holdTimerRef.current) {
      clearTimeout(holdTimerRef.current);
      holdTimerRef.current = null;
    }
    if (exitTimerRef.current) {
      clearTimeout(exitTimerRef.current);
      exitTimerRef.current = null;
    }

    if (typeof onComplete === 'function') {
      onComplete();
    }
  }, [onComplete]);

  const startSmoothExit = useCallback(() => {
    if (completedRef.current) return;
    setIsExiting(true);
    const exitDelay = prefersReducedMotion() ? REDUCED_MOTION_EXIT_MS : DEFAULT_EXIT_MS;
    exitTimerRef.current = setTimeout(() => {
      finishSplash();
    }, exitDelay);
  }, [finishSplash]);

  // Skip immediately on user interaction (click, tap, Enter, or Space)
  const handleSkip = useCallback(
    (event) => {
      if (event) {
        event.stopPropagation();
      }
      finishSplash();
    },
    [finishSplash]
  );

  useEffect(() => {
    if (process.env.NODE_ENV === 'test') {
      holdTimerRef.current = setTimeout(() => {
        startSmoothExit();
      }, durationMs);

      return () => {
        if (holdTimerRef.current) clearTimeout(holdTimerRef.current);
        if (exitTimerRef.current) clearTimeout(exitTimerRef.current);
      };
    }

    let cancelled = false;
    let timerDone = false;
    let preloadDone = false;

    const tryExit = () => {
      if (!cancelled && timerDone && preloadDone) {
        startSmoothExit();
      }
    };

    const effectiveHoldMs = Math.max(durationMs, REALTIME_MIN_HOLD_MS);
    holdTimerRef.current = setTimeout(() => {
      timerDone = true;
      tryExit();
    }, effectiveHoldMs);

    const safetyTimer = setTimeout(() => {
      preloadDone = true;
      timerDone = true;
      tryExit();
    }, MAX_PRELOAD_WAIT_MS);

    const tasks =
      preloadTarget === 'map'
        ? [preloadWorldMapAssets(), preloadGameplayAssets(1)]
        : [
            preloadWelcomeAssets(),
            preloadWorldMapAssets(),
            preloadFaceModels(),
            preloadGameplayAssets(1),
          ];

    Promise.all(tasks)
      .catch(() => {})
      .finally(() => {
        preloadDone = true;
        tryExit();
      });

    return () => {
      cancelled = true;
      clearTimeout(safetyTimer);
      if (holdTimerRef.current) clearTimeout(holdTimerRef.current);
      if (exitTimerRef.current) clearTimeout(exitTimerRef.current);
    };
  }, [durationMs, preloadTarget, startSmoothExit]);

  useEffect(() => {
    const handleKeyDown = (event) => {
      if (
        event.key === 'Enter' ||
        event.key === ' ' ||
        event.key === 'Spacebar' ||
        event.code === 'Space'
      ) {
        event.preventDefault();
        finishSplash();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [finishSplash]);

  return (
    <div
      className={`piko-splash${isExiting ? ' piko-splash--exiting' : ''}`}
      role="region"
      aria-label="PIKO welcome splash screen"
      onClick={handleSkip}
      data-testid="piko-splash-screen"
    >
      <div className="piko-splash__stage">
        <img
          src={SPLASH_DOT_FRAMES[dotCount] || pikoSplashDot3}
          alt="PIKO — Getting things ready..."
          className="piko-splash__artwork"
          draggable={false}
        />
      </div>

      <div className="piko-splash__hud">
        <div
          className="piko-splash__progress-track"
          role="progressbar"
          aria-label="Getting things ready"
          aria-valuemin={0}
          aria-valuemax={100}
        >
          <div className="piko-splash__progress-fill" />
        </div>

        <button
          type="button"
          className="piko-splash__skip-btn"
          onClick={handleSkip}
          aria-label="Skip splash screen and go to home screen"
        >
          Skip ›
        </button>
      </div>

      <span className="piko-splash__sr-only" aria-live="polite">
        PIKO is getting things ready. Press Enter or Space, or tap anywhere to skip.
      </span>
    </div>
  );
}

export default SplashScreen;

