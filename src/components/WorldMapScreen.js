import React, { useState, useRef, useEffect, useCallback } from 'react';
import { playSound } from '../utils/sounds';
import { getCompletedLevels, getHouseStatus } from '../utils/api';
import { preloadGameplayAssets } from '../utils/preloader';
import { PIKO_CHARACTERS } from './CharacterSelectScreen';
import pikoLogoWhite from '../assets/branding/piko-logo-white.png';
import btnSoundArt from '../assets/branding/btn-sound.png';
import mapTerrainImg from '../assets/map/map-terrain.png';
import mapDecorStaticImg from '../assets/map/map-decor-static.png';
import mapCloudsImg from '../assets/map/map-clouds.png';
import house1Img from '../assets/map/house-1.png';
import house2Img from '../assets/map/house-2.png';
import house3Img from '../assets/map/house-3.png';
import house4Img from '../assets/map/house-4.png';
import house5Img from '../assets/map/house-5.png';
import house6Img from '../assets/map/house-6.png';
import house2LockOverlayImg from '../assets/map/house-2-lock-overlay-31.png';
import house3LockOverlayImg from '../assets/map/house-3-lock-overlay-61.png';
import house4LockOverlayImg from '../assets/map/house-4-lock-overlay-57.png';
import house5LockOverlayImg from '../assets/map/house-5-lock-overlay-36.png';
import house6LockOverlayImg from '../assets/map/house-6-lock-overlay-39.png';
import mapLockIconImg from '../assets/map/map-lock-icon.png';
import mapBackBtnImg from '../assets/map/map-back-btn.png';

// Individual tree & bush sprites (extracted from Asset #15)
import tree1Img from '../assets/map/trees/tree-1.png';
import tree2Img from '../assets/map/trees/tree-2.png';
import tree3Img from '../assets/map/trees/tree-3.png';
import tree4Img from '../assets/map/trees/tree-4.png';
import tree5Img from '../assets/map/trees/tree-5.png';
import tree6Img from '../assets/map/trees/tree-6.png';
import tree7Img from '../assets/map/trees/tree-7.png';
import tree8Img from '../assets/map/trees/tree-8.png';
import tree9Img from '../assets/map/trees/tree-9.png';
import tree10Img from '../assets/map/trees/tree-10.png';
import tree11Img from '../assets/map/trees/tree-11.png';
import tree12Img from '../assets/map/trees/tree-12.png';
import tree13Img from '../assets/map/trees/tree-13.png';
import tree14Img from '../assets/map/trees/tree-14.png';
import tree15Img from '../assets/map/trees/tree-15.png';
import tree16Img from '../assets/map/trees/tree-16.png';
import tree17Img from '../assets/map/trees/tree-17.png';
import tree18Img from '../assets/map/trees/tree-18.png';
import tree19Img from '../assets/map/trees/tree-19.png';
import tree20Img from '../assets/map/trees/tree-20.png';
import tree21Img from '../assets/map/trees/tree-21.png';

// Individual pathway lamppost sprites (extracted from Asset #6)
import lamp1Img from '../assets/map/lamps/lamp-1.png';
import lamp2Img from '../assets/map/lamps/lamp-2.png';
import lamp3Img from '../assets/map/lamps/lamp-3.png';
import lamp4Img from '../assets/map/lamps/lamp-4.png';
import lamp5Img from '../assets/map/lamps/lamp-5.png';
import lamp6Img from '../assets/map/lamps/lamp-6.png';
import lamp7Img from '../assets/map/lamps/lamp-7.png';
import lamp8Img from '../assets/map/lamps/lamp-8.png';
import lamp9Img from '../assets/map/lamps/lamp-9.png';
import lamp10Img from '../assets/map/lamps/lamp-10.png';
import lamp11Img from '../assets/map/lamps/lamp-11.png';
import lamp12Img from '../assets/map/lamps/lamp-12.png';

import './WorldMapScreen.css';

export const MAP_HOUSES = [
  {
    id: 'house-1',
    number: 1,
    level: 1,
    title: 'Playroom House',
    subtitle: 'Happy & Sad',
    image: house1Img,
    leftPct: 2.7588,
    topPct: 12.1528,
    widthPct: 13.3789,
    heightPct: 43.125,
  },
  {
    id: 'house-2',
    number: 2,
    level: 2,
    title: 'Garden House',
    subtitle: 'All 4 Emotions',
    image: house2Img,
    leftPct: 13.6963,
    topPct: 47.5694,
    widthPct: 15.5518,
    heightPct: 40.2083,
  },
  {
    id: 'house-3',
    number: 3,
    level: 3,
    title: 'Art Studio',
    subtitle: 'Coming Soon',
    image: house3Img,
    leftPct: 26.6113,
    topPct: 11.875,
    widthPct: 14.2822,
    heightPct: 43.125,
  },
  {
    id: 'house-4',
    number: 4,
    level: 4,
    title: 'Party Room',
    subtitle: 'Coming Soon',
    image: house4Img,
    leftPct: 43.2129,
    topPct: 48.2639,
    widthPct: 13.3057,
    heightPct: 41.3889,
  },
  {
    id: 'house-5',
    number: 5,
    level: 5,
    title: 'Park Playground',
    subtitle: 'Coming Soon',
    image: house5Img,
    leftPct: 52.8076,
    topPct: 9.8611,
    widthPct: 20.2637,
    heightPct: 43.6806,
  },
  {
    id: 'house-6',
    number: 6,
    level: 6,
    title: 'Cozy Library',
    subtitle: 'Coming Soon',
    image: house6Img,
    leftPct: 70.3125,
    topPct: 47.7778,
    widthPct: 14.2822,
    heightPct: 42.5,
  },
];

// 21 Individual Trees & Bushes with distinct phase delays, durations, and wind multipliers
export const MAP_TREES = [
  { id: 'tree-1', image: tree1Img, leftPct: 0.51, topPct: 5.97, widthPct: 6.27, heightPct: 21.18, dur: '4.1s', delay: '-0.3s', windFactor: 1.15 },
  { id: 'tree-2', image: tree2Img, leftPct: 1.32, topPct: 57.64, widthPct: 3.22, heightPct: 9.17, dur: '3.5s', delay: '-1.8s', windFactor: 0.7 },
  { id: 'tree-3', image: tree3Img, leftPct: 9.35, topPct: 62.15, widthPct: 4.83, heightPct: 22.08, dur: '4.6s', delay: '-2.7s', windFactor: 1.2 },
  { id: 'tree-4', image: tree4Img, leftPct: 11.35, topPct: 5.42, widthPct: 4.08, heightPct: 17.22, dur: '3.9s', delay: '-0.9s', windFactor: 1.0 },
  { id: 'tree-5', image: tree5Img, leftPct: 14.36, topPct: 78.89, widthPct: 3.12, heightPct: 13.06, dur: '4.3s', delay: '-3.4s', windFactor: 0.9 },
  { id: 'tree-6', image: tree6Img, leftPct: 15.62, topPct: 43.40, widthPct: 2.83, heightPct: 7.43, dur: '3.3s', delay: '-1.1s', windFactor: 0.65 },
  { id: 'tree-7', image: tree7Img, leftPct: 23.75, topPct: 26.25, widthPct: 2.91, heightPct: 7.78, dur: '3.7s', delay: '-2.2s', windFactor: 0.7 },
  { id: 'tree-8', image: tree8Img, leftPct: 29.47, topPct: 84.72, widthPct: 2.86, heightPct: 7.92, dur: '3.4s', delay: '-0.6s', windFactor: 0.65 },
  { id: 'tree-9', image: tree9Img, leftPct: 33.69, topPct: 79.65, widthPct: 6.42, heightPct: 17.71, dur: '4.8s', delay: '-1.5s', windFactor: 1.1 },
  { id: 'tree-10', image: tree10Img, leftPct: 34.62, topPct: 6.60, widthPct: 3.00, heightPct: 8.12, dur: '3.6s', delay: '-2.9s', windFactor: 0.7 },
  { id: 'tree-11', image: tree11Img, leftPct: 38.28, topPct: 1.94, widthPct: 3.74, heightPct: 23.47, dur: '4.4s', delay: '-0.4s', windFactor: 1.25 },
  { id: 'tree-12', image: tree12Img, leftPct: 40.04, topPct: 57.99, widthPct: 3.37, heightPct: 20.49, dur: '4.2s', delay: '-3.1s', windFactor: 1.2 },
  { id: 'tree-13', image: tree13Img, leftPct: 56.37, topPct: 3.33, widthPct: 3.03, heightPct: 8.12, dur: '3.5s', delay: '-1.7s', windFactor: 0.7 },
  { id: 'tree-14', image: tree14Img, leftPct: 56.54, topPct: 71.11, widthPct: 2.78, heightPct: 7.22, dur: '3.8s', delay: '-2.5s', windFactor: 0.65 },
  { id: 'tree-15', image: tree15Img, leftPct: 61.23, topPct: 86.94, widthPct: 3.08, heightPct: 8.12, dur: '3.3s', delay: '-0.8s', windFactor: 0.7 },
  { id: 'tree-16', image: tree16Img, leftPct: 65.67, topPct: 45.42, widthPct: 2.98, heightPct: 7.99, dur: '3.7s', delay: '-3.6s', windFactor: 0.7 },
  { id: 'tree-17', image: tree17Img, leftPct: 67.41, topPct: 70.62, widthPct: 3.12, heightPct: 8.75, dur: '3.6s', delay: '-1.3s', windFactor: 0.75 },
  { id: 'tree-18', image: tree18Img, leftPct: 69.21, topPct: 8.68, widthPct: 3.49, heightPct: 22.36, dur: '4.5s', delay: '-2.0s', windFactor: 1.25 },
  { id: 'tree-19', image: tree19Img, leftPct: 75.56, topPct: 30.83, widthPct: 3.00, heightPct: 7.99, dur: '3.4s', delay: '-0.2s', windFactor: 0.7 },
  { id: 'tree-20', image: tree20Img, leftPct: 82.64, topPct: 76.53, widthPct: 4.08, heightPct: 17.50, dur: '4.7s', delay: '-2.8s', windFactor: 1.05 },
  { id: 'tree-21', image: tree21Img, leftPct: 84.67, topPct: 51.25, widthPct: 4.61, heightPct: 21.74, dur: '4.3s', delay: '-1.4s', windFactor: 1.2 },
];

// 12 Pathway Lampposts with subtle independent sway (gentler than trees)
export const MAP_LAMPS = [
  { id: 'lamp-1', image: lamp1Img, leftPct: 1.49, topPct: 31.67, widthPct: 0.90, heightPct: 10.28, dur: '3.8s', delay: '-0.4s' },
  { id: 'lamp-2', image: lamp2Img, leftPct: 12.16, topPct: 51.81, widthPct: 1.71, heightPct: 10.28, dur: '4.3s', delay: '-1.9s' },
  { id: 'lamp-3', image: lamp3Img, leftPct: 25.59, topPct: 35.07, widthPct: 1.78, heightPct: 11.60, dur: '3.6s', delay: '-2.7s' },
  { id: 'lamp-4', image: lamp4Img, leftPct: 29.88, topPct: 66.18, widthPct: 0.95, heightPct: 10.28, dur: '4.1s', delay: '-0.9s' },
  { id: 'lamp-5', image: lamp5Img, leftPct: 35.86, topPct: 50.21, widthPct: 0.95, heightPct: 10.35, dur: '3.9s', delay: '-3.2s' },
  { id: 'lamp-6', image: lamp6Img, leftPct: 41.77, topPct: 38.89, widthPct: 1.66, heightPct: 11.60, dur: '4.4s', delay: '-1.5s' },
  { id: 'lamp-7', image: lamp7Img, leftPct: 42.50, topPct: 71.74, widthPct: 0.88, heightPct: 10.21, dur: '3.7s', delay: '-2.3s' },
  { id: 'lamp-8', image: lamp8Img, leftPct: 54.39, topPct: 24.65, widthPct: 0.95, heightPct: 10.28, dur: '4.2s', delay: '-0.7s' },
  { id: 'lamp-9', image: lamp9Img, leftPct: 61.30, topPct: 70.62, widthPct: 0.98, heightPct: 10.28, dur: '3.5s', delay: '-2.9s' },
  { id: 'lamp-10', image: lamp10Img, leftPct: 63.57, topPct: 49.24, widthPct: 0.98, heightPct: 10.28, dur: '4.0s', delay: '-1.2s' },
  { id: 'lamp-11', image: lamp11Img, leftPct: 69.31, topPct: 62.08, widthPct: 0.90, heightPct: 10.21, dur: '3.8s', delay: '-3.5s' },
  { id: 'lamp-12', image: lamp12Img, leftPct: 71.70, topPct: 36.18, widthPct: 0.90, heightPct: 10.21, dur: '4.5s', delay: '-1.8s' },
];

const WorldMapScreen = ({
  isHidden = false,
  selectedCharacterId,
  completedLevels: completedLevelsProp,
  onSelectLevel,
  onBack,
  settings = { soundOn: true, colorTheme: 'blue' },
  onSettingsChange,
}) => {
  const completedLevels = Array.isArray(completedLevelsProp)
    ? completedLevelsProp
    : getCompletedLevels();

  const [activeHouseId, setActiveHouseId] = useState(null);
  const [enteringHouseId, setEnteringHouseId] = useState(null);
  const [isZoomingIntoHouse, setIsZoomingIntoHouse] = useState(false);
  const [houseZoomOrigin, setHouseZoomOrigin] = useState({ x: '50%', y: '50%' });
  const [shakingHouseId, setShakingHouseId] = useState(null);
  const [feedbackBanner, setFeedbackBanner] = useState(null);
  const [isDragging, setIsDragging] = useState(false);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(true);

  const viewportRef = useRef(null);
  const canvasRef = useRef(null);
  const lastScrollLeftRef = useRef(0);
  const windDecayTimerRef = useRef(null);
  const dragStateRef = useRef({
    isDown: false,
    startX: 0,
    scrollLeft: 0,
    moved: false,
  });

  const transitionTimerRef = useRef(null);
  const zoomStartTimerRef = useRef(null);
  const shakeTimerRef = useRef(null);
  const bannerTimerRef = useRef(null);

  useEffect(() => {
    // Quietly preload both Level 1 & Level 2 backgrounds while exploring the map so entry is instantaneous
    preloadGameplayAssets(1).catch(() => {});
    preloadGameplayAssets(2).catch(() => {});
    return () => {
      if (transitionTimerRef.current) clearTimeout(transitionTimerRef.current);
      if (zoomStartTimerRef.current) clearTimeout(zoomStartTimerRef.current);
      if (shakeTimerRef.current) clearTimeout(shakeTimerRef.current);
      if (bannerTimerRef.current) clearTimeout(bannerTimerRef.current);
      if (windDecayTimerRef.current) clearTimeout(windDecayTimerRef.current);
    };
  }, []);

  // Reset house squash/zoom/entering state whenever map is hidden/re-shown so returning to the map is spotless
  useEffect(() => {
    if (isHidden) {
      if (transitionTimerRef.current) clearTimeout(transitionTimerRef.current);
      if (zoomStartTimerRef.current) clearTimeout(zoomStartTimerRef.current);
      setActiveHouseId(null);
      setEnteringHouseId(null);
      setIsZoomingIntoHouse(false);
      setShakingHouseId(null);
    } else {
      setActiveHouseId(null);
      setEnteringHouseId(null);
      setIsZoomingIntoHouse(false);
      setShakingHouseId(null);
    }
  }, [isHidden]);

  const updateScrollBounds = useCallback(() => {
    const el = viewportRef.current;
    if (!el) return;
    const maxScroll = Math.max(0, el.scrollWidth - el.clientWidth);
    setCanScrollLeft(el.scrollLeft > 12);
    setCanScrollRight(el.scrollLeft < maxScroll - 12);
  }, []);

  useEffect(() => {
    updateScrollBounds();
    window.addEventListener('resize', updateScrollBounds);
    return () => window.removeEventListener('resize', updateScrollBounds);
  }, [updateScrollBounds]);

  // Apply scroll-reactive wind bend to trees and lampposts when scrolling horizontally
  const triggerScrollWind = useCallback((deltaX) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    // Clamp bend angle: trees bend up to ±9deg, lamps bend up to ±3.2deg
    const clamped = Math.max(-28, Math.min(28, deltaX));
    const treeAngle = -(clamped * 0.32);
    const lampAngle = -(clamped * 0.11);
    canvas.style.setProperty('--scroll-tree-wind', `${treeAngle.toFixed(2)}deg`);
    canvas.style.setProperty('--scroll-lamp-wind', `${lampAngle.toFixed(2)}deg`);

    if (windDecayTimerRef.current) clearTimeout(windDecayTimerRef.current);
    windDecayTimerRef.current = setTimeout(() => {
      if (canvasRef.current) {
        canvasRef.current.style.setProperty('--scroll-tree-wind', '0deg');
        canvasRef.current.style.setProperty('--scroll-lamp-wind', '0deg');
      }
    }, 140);
  }, []);

  const handleViewportScroll = useCallback(() => {
    const el = viewportRef.current;
    if (!el) return;
    const current = el.scrollLeft;
    const delta = current - lastScrollLeftRef.current;
    lastScrollLeftRef.current = current;
    if (Math.abs(delta) > 0.5) {
      triggerScrollWind(delta);
    }
    updateScrollBounds();
  }, [triggerScrollWind, updateScrollBounds]);

  // Translate vertical mouse wheel into smooth horizontal scrolling across the map
  const handleViewportWheel = useCallback((e) => {
    const el = viewportRef.current;
    if (!el) return;
    if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
      el.scrollLeft += e.deltaY * 0.9;
    }
  }, []);

  // Mouse drag-to-pan support on the map viewport
  const handleMouseDown = (e) => {
    const el = viewportRef.current;
    if (!el || e.button !== 0) return;
    dragStateRef.current = {
      isDown: true,
      startX: e.pageX - el.offsetLeft,
      scrollLeft: el.scrollLeft,
      moved: false,
    };
  };

  const handleMouseMove = (e) => {
    const state = dragStateRef.current;
    const el = viewportRef.current;
    if (!state.isDown || !el) return;
    const x = e.pageX - el.offsetLeft;
    const walk = (x - state.startX) * 1.25;
    if (Math.abs(walk) > 6) {
      state.moved = true;
      setIsDragging(true);
    }
    if (state.moved) {
      e.preventDefault();
      el.scrollLeft = state.scrollLeft - walk;
    }
  };

  const handleMouseUpOrLeave = () => {
    if (dragStateRef.current.isDown) {
      dragStateRef.current.isDown = false;
      setTimeout(() => {
        dragStateRef.current.moved = false;
        setIsDragging(false);
      }, 40);
    }
  };

  const scrollMapBy = (direction) => {
    const el = viewportRef.current;
    if (!el) return;
    playSound('click', settings?.soundOn !== false);
    const amount = Math.round(el.clientWidth * 0.55) * direction;
    el.scrollBy({ left: amount, behavior: 'smooth' });
  };

  const selectedCharacter =
    PIKO_CHARACTERS.find((c) => c.id === selectedCharacterId) ||
    PIKO_CHARACTERS.find((c) => c.id === 'character-27') ||
    PIKO_CHARACTERS[2];

  const showTransientMessage = (text) => {
    setFeedbackBanner(text);
    if (bannerTimerRef.current) clearTimeout(bannerTimerRef.current);
    bannerTimerRef.current = setTimeout(() => {
      setFeedbackBanner(null);
    }, 2800);
  };

  const handleHouseActivate = (house, event) => {
    if (enteringHouseId || dragStateRef.current.moved) return;

    const status = getHouseStatus(house.number, completedLevels);
    const isPlayable = status === 'available' || status === 'completed';

    if (!isPlayable) {
      playSound('click', settings?.soundOn !== false);
      setShakingHouseId(house.id);
      if (shakeTimerRef.current) clearTimeout(shakeTimerRef.current);
      shakeTimerRef.current = setTimeout(() => {
        setShakingHouseId(null);
      }, 420);

      if (house.number === 2) {
        showTransientMessage('Complete House 1 first to unlock House 2!');
      } else {
        showTransientMessage(`House ${house.number} (${house.title}) is Coming Soon!`);
      }
      return;
    }

    // Measure clicked house center in viewport coordinates for a smooth zoom-in directly into the doorway
    const targetEl = event && event.currentTarget;
    if (targetEl && typeof targetEl.getBoundingClientRect === 'function' && typeof window !== 'undefined') {
      const rect = targetEl.getBoundingClientRect();
      const vw = window.innerWidth || 1280;
      const vh = window.innerHeight || 720;
      if (rect.width > 0 && rect.height > 0) {
        const xPct = Math.max(5, Math.min(95, ((rect.left + rect.width / 2) / vw) * 100));
        const yPct = Math.max(10, Math.min(90, ((rect.top + rect.height * 0.56) / vh) * 100));
        setHouseZoomOrigin({ x: `${xPct.toFixed(2)}%`, y: `${yPct.toFixed(2)}%` });
      }
    }

    playSound('start', settings?.soundOn !== false);
    // Step 1: Play existing click squash-and-stretch bounce (220ms) untouched
    setActiveHouseId(house.id);
    setEnteringHouseId(house.id);

    const isTestEnv =
      typeof process !== 'undefined' && process.env && process.env.NODE_ENV === 'test';

    if (isTestEnv) {
      transitionTimerRef.current = setTimeout(() => {
        if (typeof onSelectLevel === 'function') {
          onSelectLevel(house.level, selectedCharacter?.name || 'Friend');
        }
      }, 320);
      return;
    }

    // Step 2: Immediately after the squash bounce lands (~210ms), smoothly zoom straight into the house
    if (zoomStartTimerRef.current) clearTimeout(zoomStartTimerRef.current);
    zoomStartTimerRef.current = setTimeout(() => {
      setIsZoomingIntoHouse(true);
    }, 210);

    // Step 3: Trigger the smooth transition into the level right as the camera flies into the house
    if (transitionTimerRef.current) clearTimeout(transitionTimerRef.current);
    transitionTimerRef.current = setTimeout(() => {
      if (typeof onSelectLevel === 'function') {
        onSelectLevel(house.level, selectedCharacter?.name || 'Friend');
      }
    }, 520);
  };

  const handleToggleSound = () => {
    const nextSound = !(settings?.soundOn !== false);
    playSound('click', nextSound);
    if (typeof onSettingsChange === 'function') {
      onSettingsChange({ ...settings, soundOn: nextSound });
    }
  };

  return (
    <main
      className={`piko-world-map-screen ${
        enteringHouseId ? 'piko-world-map-screen--entering' : ''
      } ${isZoomingIntoHouse ? 'piko-world-map-screen--zooming' : ''} ${
        isHidden ? 'piko-world-map-screen--hidden' : ''
      }`}
      aria-label="PIKO Interactive World Map"
      aria-hidden={isHidden || undefined}
      data-testid="piko-world-map-screen"
    >
      {/* Top Overlay Navigation Bar */}
      <header className="piko-map-topbar">
        <div className="piko-map-topbar__left">
          <div className="piko-map-brand" aria-label="Piko">
            <img
              src={pikoLogoWhite}
              alt="PIKO logo"
              className="piko-map-brand__logo-img"
              draggable={false}
            />
          </div>
        </div>

        <div className="piko-map-topbar__right">
          {selectedCharacter && (
            <div
              className="piko-map-player-pill"
              aria-label={`Playing as ${selectedCharacter.name}`}
            >
              <span className="piko-map-player-pill__avatar">
                <img src={selectedCharacter.image} alt="" draggable={false} />
              </span>
              <span className="piko-map-player-pill__name">
                {selectedCharacter.name}
              </span>
            </div>
          )}

          <button
            type="button"
            className={`piko-map-icon-btn ${
              settings?.soundOn === false ? 'piko-map-icon-btn--muted' : ''
            }`}
            data-piko-sound-toggle="true"
            onClick={handleToggleSound}
            aria-label={settings?.soundOn !== false ? 'Mute sound' : 'Unmute sound'}
            aria-pressed={settings?.soundOn !== false}
          >
            <img
              src={btnSoundArt}
              alt=""
              className="piko-map-top-btn-img"
              draggable={false}
              aria-hidden="true"
            />
          </button>
        </div>
      </header>

      {/* Transient feedback banner for locked / coming soon houses */}
      {feedbackBanner && (
        <div className="piko-map-feedback-banner" role="status" aria-live="polite">
          {feedbackBanner}
        </div>
      )}

      {/* Smooth Left / Right Panning Buttons for Quick Map Exploration */}
      {canScrollLeft && (
        <button
          type="button"
          className="piko-map-pan-arrow piko-map-pan-arrow--left"
          onClick={() => scrollMapBy(-1)}
          aria-label="Scroll map left"
        >
          <svg
            viewBox="0 0 24 24"
            className="piko-map-pan-arrow__svg"
            aria-hidden="true"
          >
            <path
              d="M14.5 6.5L8.5 12L14.5 17.5"
              fill="none"
              stroke="currentColor"
              strokeWidth="3.6"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </button>
      )}
      {canScrollRight && (
        <button
          type="button"
          className="piko-map-pan-arrow piko-map-pan-arrow--right"
          onClick={() => scrollMapBy(1)}
          aria-label="Scroll map right"
        >
          <svg
            viewBox="0 0 24 24"
            className="piko-map-pan-arrow__svg"
            aria-hidden="true"
          >
            <path
              d="M9.5 6.5L15.5 12L9.5 17.5"
              fill="none"
              stroke="currentColor"
              strokeWidth="3.6"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </button>
      )}

      {/* Full-Screen Horizontal Scrollable Map Viewport */}
      <div
        ref={viewportRef}
        className={`piko-map-scroll-viewport ${
          isDragging ? 'piko-map-scroll-viewport--dragging' : ''
        } ${isZoomingIntoHouse ? 'piko-map-scroll-viewport--zooming' : ''}`}
        style={{
          '--house-zoom-x': houseZoomOrigin.x,
          '--house-zoom-y': houseZoomOrigin.y,
        }}
        onScroll={handleViewportScroll}
        onWheel={handleViewportWheel}
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUpOrLeave}
        onMouseLeave={handleMouseUpOrLeave}
      >
        <div ref={canvasRef} className="piko-map-canvas">
          {/* Layer 1 (z-index: 1): Base Terrain & Winding Path (Asset #5) */}
          <img
            src={mapTerrainImg}
            alt=""
            aria-hidden="true"
            className="piko-map-layer piko-map-layer--terrain"
            draggable={false}
          />

          {/* Layer 2 (z-index: 2): Static Park Decorations — Tent, Ice Cream Van, Umbrellas, Swings */}
          <img
            src={mapDecorStaticImg}
            alt=""
            aria-hidden="true"
            className="piko-map-layer piko-map-layer--decor"
            draggable={false}
          />

          {/* Layer 3 (z-index: 3): Pathway Lampposts — Gentle independent sway + scroll wind */}
          <div className="piko-map-lamps-layer" aria-hidden="true">
            {MAP_LAMPS.map((lamp, idx) => (
              <div
                key={lamp.id}
                className="piko-map-lamp-slot"
                style={{
                  left: `${lamp.leftPct}%`,
                  top: `${lamp.topPct}%`,
                  width: `${lamp.widthPct}%`,
                  height: `${lamp.heightPct}%`,
                  '--lamp-dur': lamp.dur,
                  '--lamp-delay': lamp.delay,
                  '--lamp-dir': idx % 2 === 0 ? 1 : -1,
                }}
              >
                <div className="piko-map-lamp-wind-wrap">
                  <img
                    src={lamp.image}
                    alt=""
                    className="piko-map-lamp-img"
                    draggable={false}
                  />
                </div>
              </div>
            ))}
          </div>

          {/* Layer 4 (z-index: 4): Individual Trees & Bushes BEHIND the Houses!
              Each tree has its own phase, duration, and scroll-reactive wind bend */}
          <div className="piko-map-trees-layer" aria-hidden="true">
            {MAP_TREES.map((tree, idx) => (
              <div
                key={tree.id}
                className="piko-map-tree-slot"
                style={{
                  left: `${tree.leftPct}%`,
                  top: `${tree.topPct}%`,
                  width: `${tree.widthPct}%`,
                  height: `${tree.heightPct}%`,
                  '--tree-dur': tree.dur,
                  '--tree-delay': tree.delay,
                  '--tree-wind-factor': tree.windFactor,
                  '--tree-dir': idx % 2 === 0 ? 1 : -1,
                }}
              >
                <div className="piko-map-tree-wind-wrap">
                  <img
                    src={tree.image}
                    alt=""
                    className="piko-map-tree-img"
                    draggable={false}
                  />
                </div>
              </div>
            ))}
          </div>

          {/* Layer 5 (z-index: 6): Six Interactive Level Houses IN FRONT of the Trees */}
          <div
            className="piko-map-houses-layer"
            role="group"
            aria-label="World map level houses"
          >
            {MAP_HOUSES.map((house) => {
              const status = getHouseStatus(house.number, completedLevels);
              const isPlayable = status === 'available' || status === 'completed';
              const isCompleted = status === 'completed';
              const isComingSoon = status === 'coming-soon';
              const isSquashing = activeHouseId === house.id;
              const isShaking = shakingHouseId === house.id;

              const statusLabel = isCompleted
                ? 'Completed'
                : isPlayable
                  ? 'Available'
                  : isComingSoon
                    ? 'Locked - Coming Soon'
                    : 'Locked - Complete House 1 first';

              return (
                <div
                  key={house.id}
                  className={`piko-map-house-slot piko-map-house-slot--${status}`}
                  style={{
                    left: `${house.leftPct}%`,
                    top: `${house.topPct}%`,
                    width: `${house.widthPct}%`,
                    height: `${house.heightPct}%`,
                  }}
                >
                  <button
                    type="button"
                    className={[
                      'piko-map-house-btn',
                      `piko-map-house-btn--${status}`,
                      isSquashing ? 'piko-map-house-btn--squash' : '',
                      isShaking ? 'piko-map-house-btn--shake' : '',
                    ]
                      .filter(Boolean)
                      .join(' ')}
                    onClick={(e) => handleHouseActivate(house, e)}
                    aria-disabled={!isPlayable}
                    aria-label={`House ${house.number}: ${house.title} (${statusLabel})`}
                    data-testid={`map-house-${house.number}`}
                    data-status={status}
                  >
                    <span className="piko-map-house-artwork-wrap">
                      <img
                        src={house.image}
                        alt=""
                        className="piko-map-house-img"
                        draggable={false}
                      />

                      {/* Lock icon overlay for locked / Coming Soon houses */}
                      {!isPlayable && (
                        <span
                          className="piko-map-house-lock-overlay"
                          aria-hidden="true"
                        >
                          <img
                            src={mapLockIconImg}
                            alt=""
                            className="piko-map-lock-icon-img"
                            draggable={false}
                          />
                        </span>
                      )}
                    </span>
                  </button>
                </div>
              );
            })}
          </div>

          {/* Layer 5b (z-index: 7): Original Figma Isometric Lock Silhouette Overlays (#31, #61, #57, #36, #39) */}
          {getHouseStatus(2, completedLevels) === 'locked' && (
            <img
              src={house2LockOverlayImg}
              alt=""
              aria-hidden="true"
              className="piko-map-layer piko-map-layer--lock-overlay"
              data-testid="house-2-lock-overlay-asset"
              draggable={false}
            />
          )}
          <img
            src={house3LockOverlayImg}
            alt=""
            aria-hidden="true"
            className="piko-map-layer piko-map-layer--lock-overlay"
            data-testid="house-3-lock-overlay-asset"
            draggable={false}
          />
          <img
            src={house4LockOverlayImg}
            alt=""
            aria-hidden="true"
            className="piko-map-layer piko-map-layer--lock-overlay"
            data-testid="house-4-lock-overlay-asset"
            draggable={false}
          />
          <img
            src={house5LockOverlayImg}
            alt=""
            aria-hidden="true"
            className="piko-map-layer piko-map-layer--lock-overlay"
            data-testid="house-5-lock-overlay-asset"
            draggable={false}
          />
          <img
            src={house6LockOverlayImg}
            alt=""
            aria-hidden="true"
            className="piko-map-layer piko-map-layer--lock-overlay"
            data-testid="house-6-lock-overlay-asset"
            draggable={false}
          />

          {/* Layer 6 (z-index: 8): Atmospheric Clouds on Right Horizon (Asset #20) */}
          <img
            src={mapCloudsImg}
            alt=""
            aria-hidden="true"
            className="piko-map-layer piko-map-layer--clouds"
            draggable={false}
          />
        </div>
      </div>

      {/* Bottom-Left Circular Blue Back Button (Matching Video 97.1s–100.8s!) */}
      <button
        type="button"
        className="piko-map-bottom-back-btn"
        onClick={() => {
          playSound('click', settings?.soundOn !== false);
          if (typeof onBack === 'function') onBack();
        }}
        aria-label="Back to character selection"
        data-testid="map-bottom-back-btn"
      >
        <img
          src={mapBackBtnImg}
          alt=""
          className="piko-map-back-btn-img"
          draggable={false}
          aria-hidden="true"
        />
      </button>
    </main>
  );
};

export default WorldMapScreen;
