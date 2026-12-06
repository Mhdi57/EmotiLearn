import * as faceapi from 'face-api.js';
import { preloadCelebrationSound } from './sounds';
import pikoLogoWhite from '../assets/branding/piko-logo-white.png';
import pikoLogoBlue from '../assets/branding/piko-logo-blue.png';
import pikoSplashDot1 from '../assets/branding/piko-splash-dot1.png';
import pikoSplashDot2 from '../assets/branding/piko-splash-dot2.png';
import pikoSplashDot3 from '../assets/branding/piko-splash.png';
import letsExploreEmotionsArt from '../assets/branding/lets-explore-emotions.png';
import howToPlayArt from '../assets/branding/how-to-play.png';
import languageCardArt from '../assets/branding/language-card.png';
import startBtnArt from '../assets/branding/start-btn.png';
import gotItBtnArt from '../assets/branding/got-it-btn.png';
import doneBtnArt from '../assets/branding/done-btn.png';
import btnEnArt from '../assets/branding/btn-en.png';
import btnSoundArt from '../assets/branding/btn-sound.png';
import btnHelpArt from '../assets/branding/btn-help.png';
import btnParentAreaArt from '../assets/branding/btn-parent-area.png';
import dashIconHome from '../assets/branding/dash-icon-home.png';
import parentAccessCardArt from '../assets/branding/parent-access-card.png';
import parentDashboardPreviewArt from '../assets/branding/parent-dashboard-preview.jpg';
import roomBackgroundArt from '../assets/characters/room-background-22.png';
import character40Art from '../assets/characters/character-40.png';
import character24Art from '../assets/characters/character-24.png';
import character27OpenEyesArt from '../assets/characters/character-27-open-eyes.png';
import character27EyeWhitesArt from '../assets/characters/character-27-eye-whites.png';
import character27PupilsArt from '../assets/characters/character-27-pupils.png';
import character27FaceMaskArt from '../assets/characters/character-27-face-mask.png';
import character27LookingLeftArt from '../assets/characters/character-27-looking-left.png';
import character27LaughingArt from '../assets/characters/character-27.png';
import character9Art from '../assets/characters/character-9.png';
import character62Art from '../assets/characters/character-62.png';
import level1PlayroomBg from '../assets/gameplay/level1-playroom-bg-25.png';
import level1StoryBlocks from '../assets/gameplay/level1-story-blocks-34.png';
import level1VideoCardArt from '../assets/gameplay/level1-video-card.png';
import level2GardenBg from '../assets/gameplay/level2-garden-bg-28.png';
import level2StoryKite from '../assets/gameplay/level2-story-kite-1.png';
import level2VideoCardArt from '../assets/gameplay/level2-video-card.png';
import celebrationConfettiArt from '../assets/gameplay/celebration-confetti-14.png';
import meter15Art from '../assets/gameplay/meter-15.png';
import meter25Art from '../assets/gameplay/meter-25.png';
import meter50Art from '../assets/gameplay/meter-50.png';
import meter75Art from '../assets/gameplay/meter-75.png';
import meter100Art from '../assets/gameplay/meter-100.png';
import gameplayBackBtnArt from '../assets/gameplay/gameplay-back-btn.png';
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

let modelsLoadPromise = null;
let modelsReady = false;

export function areFaceModelsLoaded() {
  return modelsReady;
}

/**
 * Loads face-api.js tinyFaceDetector & faceExpressionNet once and warms up WebGL tensors
 * so starting Level 1 / Level 2 never blocks or freezes the UI thread.
 */
export function preloadFaceModels() {
  if (typeof process !== 'undefined' && process.env && process.env.NODE_ENV === 'test') {
    return Promise.resolve(true);
  }
  if (modelsReady) {
    return Promise.resolve(true);
  }
  if (modelsLoadPromise) {
    return modelsLoadPromise;
  }

  const MODEL_URL = (process.env.PUBLIC_URL || '') + '/models';
  modelsLoadPromise = Promise.all([
    faceapi.nets.tinyFaceDetector.loadFromUri(MODEL_URL),
    faceapi.nets.faceExpressionNet.loadFromUri(MODEL_URL),
  ])
    .then(async () => {
      modelsReady = true;
      // Warm up BOTH TinyFaceDetector (exact inputSize: 224 used by CameraView) AND faceExpressionNet WebGL shaders
      // ahead of time so the very first camera frame after 3-2-1 has ZERO shader-compile lag!
      if (typeof document !== 'undefined') {
        try {
          const warmCanvas = document.createElement('canvas');
          warmCanvas.width = 224;
          warmCanvas.height = 224;
          const ctx = warmCanvas.getContext('2d');
          if (ctx) {
            ctx.fillStyle = '#888';
            ctx.fillRect(0, 0, 224, 224);
            await faceapi.detectSingleFace(
              warmCanvas,
              new faceapi.TinyFaceDetectorOptions({ inputSize: 224, scoreThreshold: 0.2 })
            );
            // Directly invoke faceExpressionNet so its WebGL shaders compile even with no face on the canvas!
            if (typeof faceapi.nets.faceExpressionNet.predict === 'function') {
              await faceapi.nets.faceExpressionNet.predict(warmCanvas);
            }
          }
        } catch (err) {
          // Ignore warm-up errors in headless environments
        }
      }
      return true;
    })
    .catch((err) => {
      modelsLoadPromise = null;
      throw err;
    });

  return modelsLoadPromise;
}

function isAppleTouchDevice() {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  return (
    /iPad|iPhone|iPod/i.test(ua) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
  );
}

// Pin decoded Image & Video elements in memory on desktop so Chrome never evicts their bitmaps
// (On iPad/iOS, avoid pinning all bitmaps permanently in RAM to stay well under Safari's tab memory cap)
const decodedImageCache = new Map();
const preloadedVideoCache = new Map();

export function preloadImage(src) {
  if (
    !src ||
    typeof Image === 'undefined' ||
    (typeof process !== 'undefined' && process.env && process.env.NODE_ENV === 'test')
  ) {
    return Promise.resolve();
  }
  if (decodedImageCache.has(src)) {
    return Promise.resolve(decodedImageCache.get(src));
  }
  const appleTouch = isAppleTouchDevice();
  return new Promise((resolve) => {
    const img = new Image();
    const finish = () => {
      if (!appleTouch) {
        decodedImageCache.set(src, img);
      }
      resolve(img);
    };
    img.onload = () => {
      if (!appleTouch && typeof img.decode === 'function') {
        img.decode().then(finish).catch(finish);
      } else {
        finish();
      }
    };
    img.onerror = () => resolve();
    img.src = src;
  });
}

export function preloadVideoPreview(src) {
  if (
    !src ||
    typeof document === 'undefined' ||
    isAppleTouchDevice() ||
    (typeof process !== 'undefined' && process.env && process.env.NODE_ENV === 'test')
  ) {
    return Promise.resolve();
  }
  if (preloadedVideoCache.has(src)) {
    return Promise.resolve();
  }
  return new Promise((resolve) => {
    try {
      const video = document.createElement('video');
      video.muted = true;
      video.playsInline = true;
      video.preload = 'auto';
      let settled = false;
      const done = () => {
        if (settled) return;
        settled = true;
        resolve();
      };
      video.addEventListener('loadeddata', done, { once: true });
      video.addEventListener('canplay', done, { once: true });
      video.addEventListener('error', done, { once: true });
      video.src = `${src}#t=0.2`;
      video.load();
      preloadedVideoCache.set(src, video);
      setTimeout(done, 2500);
    } catch (err) {
      resolve();
    }
  });
}

export function preloadWelcomeAssets() {
  return Promise.all([
    preloadImage(pikoSplashDot1),
    preloadImage(pikoSplashDot2),
    preloadImage(pikoSplashDot3),
    preloadImage(pikoLogoWhite),
    preloadImage(letsExploreEmotionsArt),
    preloadImage(howToPlayArt),
    preloadImage(languageCardArt),
    preloadImage(startBtnArt),
    preloadImage(gotItBtnArt),
    preloadImage(doneBtnArt),
    preloadImage(btnEnArt),
    preloadImage(btnSoundArt),
    preloadImage(btnHelpArt),
    preloadImage(btnParentAreaArt),
    preloadImage(dashIconHome),
    preloadImage(parentAccessCardArt),
    preloadImage(parentDashboardPreviewArt),
    preloadImage(roomBackgroundArt),
    preloadImage(character27OpenEyesArt),
    preloadImage(character27EyeWhitesArt),
    preloadImage(character27PupilsArt),
    preloadImage(character27FaceMaskArt),
    preloadImage(character27LookingLeftArt),
    preloadImage(character40Art),
    preloadImage(character24Art),
    preloadImage(character9Art),
    preloadImage(character62Art),
  ]);
}

export function preloadWorldMapAssets() {
  return Promise.all([
    preloadImage(pikoSplashDot1),
    preloadImage(pikoSplashDot2),
    preloadImage(pikoSplashDot3),
    preloadImage(pikoLogoWhite),
    preloadImage(mapTerrainImg),
    preloadImage(mapDecorStaticImg),
    preloadImage(mapCloudsImg),
    preloadImage(house1Img),
    preloadImage(house2Img),
    preloadImage(house3Img),
    preloadImage(house4Img),
    preloadImage(house5Img),
    preloadImage(house6Img),
    preloadImage(house2LockOverlayImg),
    preloadImage(house3LockOverlayImg),
    preloadImage(house4LockOverlayImg),
    preloadImage(house5LockOverlayImg),
    preloadImage(house6LockOverlayImg),
    preloadImage(mapLockIconImg),
    preloadImage(mapBackBtnImg),
  ]);
}

export function preloadGameplayAssets(level = 1) {
  const isLevel2 = Number(level) === 2;
  preloadCelebrationSound();
  return Promise.all([
    preloadFaceModels().catch(() => {}),
    preloadImage(isLevel2 ? pikoLogoBlue : pikoLogoWhite),
    preloadImage(isLevel2 ? level2GardenBg : level1PlayroomBg),
    preloadImage(isLevel2 ? level2StoryKite : level1StoryBlocks),
    preloadImage(isLevel2 ? level2VideoCardArt : level1VideoCardArt),
    preloadImage(character27OpenEyesArt),
    preloadImage(character27LaughingArt),
    preloadImage(celebrationConfettiArt),
    preloadImage(meter15Art),
    preloadImage(meter25Art),
    preloadImage(meter50Art),
    preloadImage(meter75Art),
    preloadImage(meter100Art),
    preloadImage(gameplayBackBtnArt),
    preloadImage(isLevel2 ? '/videos/piko-sad.webp' : '/videos/piko-happy.webp'),
    preloadVideoPreview(isLevel2 ? '/videos/level2-story.mp4' : '/videos/level1-story.mp4'),
  ]);
}

