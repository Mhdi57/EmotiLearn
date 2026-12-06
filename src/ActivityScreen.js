import React, { useState, useCallback, useEffect, useRef } from 'react';
import CameraView from './components/CameraView';
import CountdownOverlay from './components/CountdownOverlay';
import PikoCharacterVideo from './components/PikoCharacterVideo';
import ProgressBar from './components/ProgressBar';
import {
  PIKO_CHARACTERS,
  getStoredCharacterId,
} from './components/CharacterSelectScreen';
import { ALL_EMOTIONS, LEVEL_EMOTIONS } from './utils/emotions';
import { playSound, stopCelebrationSound } from './utils/sounds';
import backgroundMusic from './utils/backgroundMusic';
import { saveProgress, markLevelCompleted } from './utils/api';
import { preloadGameplayAssets } from './utils/preloader';

// Original Figma assets for Phase 3 (Level 1 Playroom & Level 2 Garden)
import pikoLogoWhite from './assets/branding/piko-logo-white.png';
import level1PlayroomBg from './assets/gameplay/level1-playroom-bg-25.png';
import level1StoryBlocks from './assets/gameplay/level1-story-blocks-34.png';
import level1VideoCardArt from './assets/gameplay/level1-video-card.png';
import level2GardenBg from './assets/gameplay/level2-garden-bg-28.png';
import level2StoryKite from './assets/gameplay/level2-story-kite-1.png';
import level2VideoCardArt from './assets/gameplay/level2-video-card.png';
import celebrationConfettiArt from './assets/gameplay/celebration-confetti-14.png';
import mapBackBtnImg from './assets/gameplay/gameplay-back-btn.png';

import './ActivityScreen.css';

export const STEPS = {
  INTRO: 'intro',
  COUNTDOWN: 'countdown',
  PLAY: 'play',
  CELEBRATION: 'celebration',
  SESSION_END: 'session_end',
};

export const ROUNDS_PER_SESSION = 1;
const INTRO_VIDEO_AUDIO_GAIN_BY_LEVEL = {
  1: 1.0, // Audio track normalized (+26 dB) directly inside level1-story.mp4 for iPad & Desktop
  2: 1.0, // Audio track normalized (+21.5 dB) directly inside level2-story.mp4 for iPad & Desktop
};

export const LEVEL_SCENE_CONFIG = {
  1: {
    id: 1,
    name: 'Indoor Playroom',
    wireframeIntro: 'Wireframe 36',
    backgroundAsset: level1PlayroomBg,
    backgroundAssetId: '#25',
    storyAsset: level1VideoCardArt,
    fullscreenStoryAsset: level1StoryBlocks,
    storyAssetId: '#34',
    videoSrc: '/videos/level1-story.mp4',
    characterVideoSrc: '/videos/piko-happy.mov',
    characterWebpSrc: '/videos/piko-happy.webp',
    storyQuestion: 'What happened to the blocks?',
    storyTitle: 'Level 1: The Playroom Block Tower',
    storyPrompt:
      "Look! We are stacking wooden blocks in the Playroom. Let's explore how we feel when we play indoors!",
    storyActionLabel: 'Start Playroom Activity',
    environmentTheme: 'playroom',
  },
  2: {
    id: 2,
    name: 'Outdoor Garden',
    wireframeIntro: 'Wireframe 38',
    backgroundAsset: level2GardenBg,
    backgroundAssetId: '#28',
    storyAsset: level2VideoCardArt,
    fullscreenStoryAsset: level2StoryKite,
    storyAssetId: '#1',
    videoSrc: '/videos/level2-story.mp4',
    characterVideoSrc: '/videos/piko-sad.mov',
    characterWebpSrc: '/videos/piko-sad.webp',
    storyQuestion: 'What happened to the blocks?',
    storyTitle: 'Level 2: The Kite in the Garden Tree',
    storyPrompt:
      "Oh my! The wind blew our colorful kite right into the big tree in the Garden. Let's practice our emotions outside!",
    storyActionLabel: 'Start Garden Activity',
    environmentTheme: 'garden',
  },
};

function isAppleTouchDevice() {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  return (
    /iPad|iPhone|iPod/i.test(ua) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
  );
}

const ActivityScreen = ({
  childName,
  selectedCharacterId,
  level = 1,
  onGoHome,
  onLevelComplete,
  onSceneReady,
  onOpenParentArea,
  settings = { soundOn: true },
  onSettingsChange,
}) => {
  const numericLevel = Number(level) === 2 ? 2 : 1;
  const sceneConfig = LEVEL_SCENE_CONFIG[numericLevel] || LEVEL_SCENE_CONFIG[1];

  // Resolve selected PIKO character (Sora, Mani, Piko, Aro, or Nai)
  const resolvedCharId = selectedCharacterId || getStoredCharacterId();
  const selectedCharacter =
    PIKO_CHARACTERS.find((c) => c.id === resolvedCharId) ||
    PIKO_CHARACTERS.find(
      (c) => c.name.toLowerCase() === (childName || '').toString().trim().toLowerCase()
    ) ||
    PIKO_CHARACTERS.find((c) => c.id === 'character-27') ||
    PIKO_CHARACTERS[2];

  const playerName =
    (childName || selectedCharacter?.name || 'Piko').toString().trim() || 'Piko';

  const [round, setRound] = useState(1);
  // Initialize first emotion synchronously so ActivityScreen never flashes a blank loading spinner frame on mount
  const [currentEmotion, setCurrentEmotion] = useState(() => {
    const forLevel = LEVEL_EMOTIONS[numericLevel] || LEVEL_EMOTIONS[1];
    return forLevel[0] || 'happy';
  });
  const [usedEmotions, setUsedEmotions] = useState(() => {
    const forLevel = LEVEL_EMOTIONS[numericLevel] || LEVEL_EMOTIONS[1];
    return forLevel.length > 1 ? [forLevel[0]] : [];
  });
  const [step, setStep] = useState(STEPS.INTRO);
  const [showConfetti, setShowConfetti] = useState(false);
  const [showNextBtn, setShowNextBtn] = useState(false);
  const [sessionStars, setSessionStars] = useState(0);
  const [celebrationData, setCelebrationData] = useState(null);
  const [hintsUsed, setHintsUsed] = useState(0);
  const [showHintBubble, setShowHintBubble] = useState(false);
  const [isIntroVideoOpen, setIsIntroVideoOpen] = useState(false);
  const [introZoomStyle, setIntroZoomStyle] = useState(null);
  const [isIntroZoomExpanded, setIsIntroZoomExpanded] = useState(false);
  const [introVideoPoster, setIntroVideoPoster] = useState('');
  const [useFallbackStoryVideo, setUseFallbackStoryVideo] = useState(false);

  // Real-time feedback state reported by CameraView ('prompt' | 'retry' | 'encouragement' | 'success')
  const [cameraFeedback, setCameraFeedback] = useState({
    status: 'prompt',
    matchProgress: 0,
    detectedEmotion: null,
    confidence: 0,
    cameraError: null,
  });

  // Character animation phase for the reference card
  // In the video (128.5s -> 133.5s), Piko starts with open eyes & gentle smile, then animates to happy laughing eyes!
  const [characterPhase, setCharacterPhase] = useState('neutral'); // neutral → performing → holding
  const introVideoRef = useRef(null);
  const introPreviewVideoRef = useRef(null);
  const introCardMediaRef = useRef(null);
  const bgImgRef = useRef(null);
  const bgImgReadyRef = useRef(false);
  const previewVideoReadyRef = useRef(false);
  const sceneReadyReportedRef = useRef(false);
  const bgmPausedForIntroRef = useRef(false);
  const introAudioCtxRef = useRef(null);
  const introAudioGainRef = useRef(null);
  const connectedIntroVideoRef = useRef(null);

  const introVideoTargetGain =
    INTRO_VIDEO_AUDIO_GAIN_BY_LEVEL[numericLevel] || 7.0;

  const ensureIntroAudioBoost = useCallback((videoEl) => {
    if (
      !videoEl ||
      typeof window === 'undefined' ||
      isAppleTouchDevice() ||
      (typeof process !== 'undefined' && process.env && process.env.NODE_ENV === 'test')
    ) {
      if (videoEl) {
        try {
          videoEl.volume = 1;
        } catch (err) {
          // Ignore volume errors
        }
      }
      return;
    }
    try {
      videoEl.volume = 1;
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;

      if (!introAudioCtxRef.current || introAudioCtxRef.current.state === 'closed') {
        introAudioCtxRef.current = new AudioCtx();
      }
      const ctx = introAudioCtxRef.current;
      if (ctx.state === 'suspended' && typeof ctx.resume === 'function') {
        ctx.resume().catch(() => {});
      }

      if (connectedIntroVideoRef.current !== videoEl) {
        const source = ctx.createMediaElementSource(videoEl);
        const gainNode = ctx.createGain();
        gainNode.gain.value = soundOnRef.current ? introVideoTargetGain : 0;

        // Tight protective ceiling limiter: gives full gain boost to dialogue/music while preventing clipping
        const compressor = ctx.createDynamicsCompressor();
        compressor.threshold.setValueAtTime(-1.5, ctx.currentTime);
        compressor.knee.setValueAtTime(2, ctx.currentTime);
        compressor.ratio.setValueAtTime(18, ctx.currentTime);
        compressor.attack.setValueAtTime(0.002, ctx.currentTime);
        compressor.release.setValueAtTime(0.1, ctx.currentTime);

        source.connect(gainNode);
        gainNode.connect(compressor);
        compressor.connect(ctx.destination);

        connectedIntroVideoRef.current = videoEl;
        introAudioGainRef.current = gainNode;
      } else if (introAudioGainRef.current) {
        introAudioGainRef.current.gain.value = soundOnRef.current ? introVideoTargetGain : 0;
      }
    } catch (err) {
      // Fall back gracefully to native <video> audio if Web Audio routing is unavailable
    }
  }, [introVideoTargetGain]);

  const reportSceneReadyIfDone = useCallback(() => {
    if (sceneReadyReportedRef.current) return;
    if (bgImgReadyRef.current && previewVideoReadyRef.current) {
      sceneReadyReportedRef.current = true;
      if (typeof onSceneReady === 'function') {
        onSceneReady();
      }
    }
  }, [onSceneReady]);

  // Reset scene readiness tracking whenever level changes & check already-cached DOM media immediately
  useEffect(() => {
    bgImgReadyRef.current = false;
    previewVideoReadyRef.current = false;
    sceneReadyReportedRef.current = false;

    const img = bgImgRef.current;
    if (img && img.complete && img.naturalWidth > 0) {
      const markImg = () => {
        bgImgReadyRef.current = true;
        reportSceneReadyIfDone();
      };
      if (typeof img.decode === 'function') {
        img.decode().then(markImg).catch(markImg);
      } else {
        markImg();
      }
    }

    const vid = introPreviewVideoRef.current;
    if (vid && vid.readyState >= 2) {
      previewVideoReadyRef.current = true;
      reportSceneReadyIfDone();
    }
  }, [numericLevel, reportSceneReadyIfDone]);
  const soundOnRef = useRef(settings?.soundOn !== false);
  soundOnRef.current = settings?.soundOn !== false;
  const nextBtnTimerRef = useRef(null);
  const autoAdvanceTimerRef = useRef(null);
  const videoFallbackTimerRef = useRef(null);
  const completionRecordedRef = useRef(false);
  const sessionStartTimeRef = useRef(Date.now());

  const pauseBgmForIntro = useCallback(() => {
    if (!bgmPausedForIntroRef.current) {
      bgmPausedForIntroRef.current = true;
      backgroundMusic.pauseForIntroVideo();
    }
  }, []);

  const resumeBgmAfterIntro = useCallback(() => {
    if (bgmPausedForIntroRef.current) {
      bgmPausedForIntroRef.current = false;
      backgroundMusic.resumeAfterIntroVideo();
    }
  }, []);

  const stopIntroVideoElement = useCallback(() => {
    const video = introVideoRef.current;
    if (video) {
      try {
        video.pause();
      } catch (err) {
        // Ignore cleanup errors
      }
    }
  }, []);

  useEffect(() => {
    return () => {
      stopIntroVideoElement();
      resumeBgmAfterIntro();
      if (introAudioCtxRef.current && introAudioCtxRef.current.state !== 'closed') {
        try {
          introAudioCtxRef.current.close().catch(() => {});
        } catch (err) {
          // Ignore AudioContext cleanup errors
        }
        introAudioCtxRef.current = null;
        introAudioGainRef.current = null;
        connectedIntroVideoRef.current = null;
      }
      if (nextBtnTimerRef.current) {
        clearTimeout(nextBtnTimerRef.current);
      }
      if (autoAdvanceTimerRef.current) {
        clearTimeout(autoAdvanceTimerRef.current);
      }
      if (videoFallbackTimerRef.current) {
        clearTimeout(videoFallbackTimerRef.current);
      }
    };
  }, [stopIntroVideoElement, resumeBgmAfterIntro]);

  // Reset intro zoom/poster state when switching levels
  useEffect(() => {
    setIntroZoomStyle(null);
    setIsIntroZoomExpanded(false);
    setIntroVideoPoster('');
  }, [numericLevel]);

  // Trigger smooth FLIP zoom-in transition on the next frame after opening fullscreen intro video
  useEffect(() => {
    if (!isIntroVideoOpen) {
      setIsIntroZoomExpanded(false);
      return undefined;
    }
    let raf2 = null;
    const raf1 = window.requestAnimationFrame(() => {
      raf2 = window.requestAnimationFrame(() => {
        setIsIntroZoomExpanded(true);
      });
    });
    return () => {
      window.cancelAnimationFrame(raf1);
      if (raf2 !== null) {
        window.cancelAnimationFrame(raf2);
      }
    };
  }, [isIntroVideoOpen]);

  // Manage background music pause/resume & safe playback lifecycle for the intro video
  useEffect(() => {
    if (!isIntroVideoOpen) {
      stopIntroVideoElement();
      resumeBgmAfterIntro();
      return undefined;
    }

    pauseBgmForIntro();

    const video = introVideoRef.current;
    if (video && !useFallbackStoryVideo) {
      video.volume = 1;
      video.muted = !soundOnRef.current;
      ensureIntroAudioBoost(video);
      const playPromise = video.play();
      if (playPromise && typeof playPromise.catch === 'function') {
        playPromise.catch(() => {
          // If unmuted autoplay is blocked, retry muted so the video still plays cleanly
          if (video) {
            video.muted = true;
            const retryPromise = video.play();
            if (retryPromise && typeof retryPromise.catch === 'function') {
              retryPromise.catch(() => {});
            }
          }
        });
      }
    }

    return () => {
      stopIntroVideoElement();
      resumeBgmAfterIntro();
    };
  }, [
    isIntroVideoOpen,
    useFallbackStoryVideo,
    ensureIntroAudioBoost,
    pauseBgmForIntro,
    resumeBgmAfterIntro,
    stopIntroVideoElement,
  ]);

  // Keep intro video muted state & Web Audio gain synchronized if sound setting changes
  useEffect(() => {
    const isMuted = settings?.soundOn === false;
    if (introVideoRef.current) {
      introVideoRef.current.muted = isMuted;
    }
    if (introAudioGainRef.current) {
      introAudioGainRef.current.gain.value = isMuted ? 0 : introVideoTargetGain;
    }
    if (isMuted) {
      stopCelebrationSound();
    }
  }, [settings?.soundOn, introVideoTargetGain]);

  // Stop any playing celebration audio if user leaves the level
  useEffect(() => {
    return () => {
      stopCelebrationSound();
    };
  }, []);

  const handleCountdownFinished = useCallback(() => {
    setStep(STEPS.PLAY);
  }, []);

  // Pick a random emotion from the current level (avoid repeating)
  const pickNextEmotion = useCallback(
    (used, lastEmotion) => {
      const allForLevel = LEVEL_EMOTIONS[numericLevel] || LEVEL_EMOTIONS[1];
      let available = allForLevel.filter(
        (e) => !used.includes(e) && e !== lastEmotion
      );

      if (available.length === 0) {
        available = allForLevel.filter((e) => e !== lastEmotion);
      }
      if (available.length === 0) {
        available = allForLevel;
      }

      const picked = available[Math.floor(Math.random() * available.length)];
      setCurrentEmotion(picked);
      setUsedEmotions((prev) => {
        const nextUsed = [...prev, picked];
        return nextUsed.length >= allForLevel.length ? [] : nextUsed;
      });
      setCharacterPhase('neutral');
      setShowHintBubble(false);
      setCameraFeedback({
        status: 'prompt',
        matchProgress: 0,
        detectedEmotion: null,
        confidence: 0,
        cameraError: null,
      });
      return picked;
    },
    [numericLevel]
  );

  const sessionStartedRef = useRef(false);

  // Warm up AI models / assets during Intro without flashing a loading state
  useEffect(() => {
    preloadGameplayAssets(numericLevel).catch(() => {});
    if (sessionStartedRef.current) return;
    sessionStartedRef.current = true;
    sessionStartTimeRef.current = Date.now();
  }, [numericLevel]);

  // Finish intro video playback and start the game (Countdown -> Active Camera Gameplay)
  const handleIntroVideoEnded = useCallback(() => {
    if (videoFallbackTimerRef.current) {
      clearTimeout(videoFallbackTimerRef.current);
      videoFallbackTimerRef.current = null;
    }
    stopIntroVideoElement();
    setIsIntroVideoOpen(false);
    setUseFallbackStoryVideo(false);
    resumeBgmAfterIntro();
    playSound('start', settings?.soundOn !== false);
    setStep(STEPS.COUNTDOWN);
  }, [settings?.soundOn, stopIntroVideoElement, resumeBgmAfterIntro]);

  // Clicking the video card in Wireframe 38 opens the video full-screen with a smooth zoom-in, plays it, then starts the game
  const handleOpenFullscreenVideo = () => {
    playSound('click', settings?.soundOn !== false);
    if (typeof process !== 'undefined' && process.env && process.env.NODE_ENV === 'test') {
      handleIntroVideoEnded();
      return;
    }

    // Measure card rect for a seamless GPU-accelerated FLIP zoom-in from the card to fullscreen
    if (introCardMediaRef.current && typeof window !== 'undefined') {
      const rect = introCardMediaRef.current.getBoundingClientRect();
      const vw = window.innerWidth || 1280;
      const vh = window.innerHeight || 720;
      if (rect.width > 0 && rect.height > 0) {
        const dx = rect.left + rect.width / 2 - vw / 2;
        const dy = rect.top + rect.height / 2 - vh / 2;
        const videoAspect = 16 / 9;
        const fittedW = vw / vh > videoAspect ? vh * videoAspect : vw;
        const startScale = Math.max(0.15, Math.min(1, rect.width / fittedW));
        setIntroZoomStyle({
          '--zoom-start-x': `${dx.toFixed(1)}px`,
          '--zoom-start-y': `${dy.toFixed(1)}px`,
          '--zoom-start-scale': startScale.toFixed(4),
        });
      }
    }

    // Snapshot the preview video frame as an instant poster so the zoom-in has zero black flash
    const previewVid = introPreviewVideoRef.current;
    if (
      previewVid &&
      previewVid.readyState >= 2 &&
      previewVid.videoWidth > 0 &&
      previewVid.videoHeight > 0
    ) {
      try {
        const canvas = document.createElement('canvas');
        const targetW = Math.min(previewVid.videoWidth, 1280);
        const targetH = Math.round(
          (targetW * previewVid.videoHeight) / previewVid.videoWidth
        );
        canvas.width = targetW;
        canvas.height = targetH;
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.drawImage(previewVid, 0, 0, targetW, targetH);
          setIntroVideoPoster(canvas.toDataURL('image/jpeg', 0.85));
        }
      } catch (err) {
        // Ignore poster snapshot errors
      }
    }

    // Warm/resume AudioContext synchronously inside user click gesture so boosted intro audio plays immediately
    if (typeof window !== 'undefined') {
      try {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (AudioCtx) {
          if (!introAudioCtxRef.current || introAudioCtxRef.current.state === 'closed') {
            introAudioCtxRef.current = new AudioCtx();
          }
          if (
            introAudioCtxRef.current.state === 'suspended' &&
            typeof introAudioCtxRef.current.resume === 'function'
          ) {
            introAudioCtxRef.current.resume().catch(() => {});
          }
        }
      } catch (err) {
        // Ignore AudioContext init errors
      }
    }

    pauseBgmForIntro();
    setUseFallbackStoryVideo(false);
    setIsIntroZoomExpanded(false);
    setIsIntroVideoOpen(true);
  };

  // Direct start trigger (used by hidden test button or fallback)
  const handleStartFromIntro = () => {
    if (typeof process !== 'undefined' && process.env && process.env.NODE_ENV === 'test') {
      handleIntroVideoEnded();
      return;
    }
    handleOpenFullscreenVideo();
  };

  // Fallback timer if the .mp4 video file has not been added to /public/videos/ yet
  const handleVideoFileMissing = useCallback(() => {
    setUseFallbackStoryVideo(true);
    if (videoFallbackTimerRef.current) clearTimeout(videoFallbackTimerRef.current);
    videoFallbackTimerRef.current = setTimeout(() => {
      handleIntroVideoEnded();
    }, 3600);
  }, [handleIntroVideoEnded]);

  // Character animation: neutral → performing → holding when emotion or play state changes
  useEffect(() => {
    if (step === STEPS.PLAY || step === STEPS.COUNTDOWN) {
      let holdTimer = null;
      const timer = setTimeout(() => {
        setCharacterPhase('performing');
        playSound('instruction', settings?.soundOn !== false);
        holdTimer = setTimeout(() => setCharacterPhase('holding'), 1800);
      }, 800);
      return () => {
        clearTimeout(timer);
        if (holdTimer) clearTimeout(holdTimer);
      };
    }
  }, [currentEmotion, step, settings?.soundOn]);

  // Handle successful emotion match from real CameraView detection
  const handleSuccess = useCallback(
    async (result) => {
      if (step !== STEPS.PLAY) return;

      playSound('celebration', settings?.soundOn !== false);
      setCelebrationData(result);
      setCameraFeedback((prev) => ({
        ...prev,
        status: 'success',
        matchProgress: 100,
      }));

      // Earn stars based on confidence (preserve exact scoring rules)
      const starsEarned =
        result.confidence > 0.8 ? 3 : result.confidence > 0.5 ? 2 : 1;
      setSessionStars((prev) => prev + starsEarned);
      setShowConfetti(true);
      setStep(STEPS.CELEBRATION);

      if (nextBtnTimerRef.current) clearTimeout(nextBtnTimerRef.current);
      nextBtnTimerRef.current = setTimeout(() => setShowNextBtn(true), 1200);

      // Save round progress
      try {
        await saveProgress({
          childName: playerName,
          child_name: playerName,
          characterId: selectedCharacter.id,
          emotion: currentEmotion,
          detectedEmotion: result.detected_emotion,
          detected_emotion: result.detected_emotion,
          success: true,
          level: numericLevel,
          round,
          hintsUsed,
          durationSeconds: Math.max(
            1,
            Math.round((Date.now() - sessionStartTimeRef.current) / 1000)
          ),
          starsEarned,
          stars_earned: starsEarned,
        });
      } catch (err) {
        console.error('Save error:', err);
      }
    },
    [
      currentEmotion,
      hintsUsed,
      numericLevel,
      playerName,
      round,
      selectedCharacter.id,
      settings?.soundOn,
      step,
    ]
  );

  // Move to next round or complete level
  const handleNext = useCallback(() => {
    playSound('click', settings?.soundOn !== false);
    if (autoAdvanceTimerRef.current) {
      clearTimeout(autoAdvanceTimerRef.current);
      autoAdvanceTimerRef.current = null;
    }
    setShowConfetti(false);
    setShowNextBtn(false);
    setCelebrationData(null);

    if (round >= ROUNDS_PER_SESSION) {
      // Guard against duplicate level completion calls
      if (!completionRecordedRef.current) {
        completionRecordedRef.current = true;
        const updatedLevels = markLevelCompleted(numericLevel);
        if (typeof onLevelComplete === 'function') {
          onLevelComplete(numericLevel, updatedLevels);
        }
      }
      setShowConfetti(true);
      playSound('success', settings?.soundOn !== false);
      setStep(STEPS.SESSION_END);
    } else {
      setRound((prev) => prev + 1);
      pickNextEmotion(usedEmotions, currentEmotion);
      setStep(STEPS.COUNTDOWN);
    }
  }, [
    currentEmotion,
    numericLevel,
    onLevelComplete,
    pickNextEmotion,
    round,
    settings?.soundOn,
    usedEmotions,
  ]);

  // Auto-advance after the 2 slower celebration confetti waves finish falling (~6.1s)
  useEffect(() => {
    if (step !== STEPS.CELEBRATION) return;
    if (autoAdvanceTimerRef.current) clearTimeout(autoAdvanceTimerRef.current);
    autoAdvanceTimerRef.current = setTimeout(() => {
      handleNext();
    }, 6100);
    return () => {
      if (autoAdvanceTimerRef.current) {
        clearTimeout(autoAdvanceTimerRef.current);
        autoAdvanceTimerRef.current = null;
      }
    };
  }, [step, handleNext]);

  // Restart session
  const handleRestart = () => {
    playSound('click', settings?.soundOn !== false);
    completionRecordedRef.current = false;
    sessionStartTimeRef.current = Date.now();
    setRound(1);
    setSessionStars(0);
    setUsedEmotions([]);
    setShowConfetti(false);
    setShowNextBtn(false);
    setCelebrationData(null);
    pickNextEmotion([], null);
    setStep(STEPS.COUNTDOWN);
  };

  // Early exit to Map — cleans up audio/camera and does NOT mark level completed
  const handleExitToMap = () => {
    playSound('click', settings?.soundOn !== false);
    stopCelebrationSound();
    stopIntroVideoElement();
    setIsIntroVideoOpen(false);
    resumeBgmAfterIntro();
    if (nextBtnTimerRef.current) {
      clearTimeout(nextBtnTimerRef.current);
    }
    if (typeof onGoHome === 'function') {
      onGoHome();
    }
  };

  const handleToggleSound = () => {
    const nextSound = !(settings?.soundOn !== false);
    playSound('click', nextSound);
    if (typeof onSettingsChange === 'function') {
      onSettingsChange({ ...settings, soundOn: nextSound });
    }
  };

  const handleRequestHint = () => {
    playSound('click', settings?.soundOn !== false);
    setShowHintBubble(true);
    setHintsUsed((prev) => prev + 1);
  };

  if (!currentEmotion) {
    return (
      <div className="loading-screen">
        <div className="spinner" />
      </div>
    );
  }

  const emotionData = ALL_EMOTIONS[currentEmotion] || ALL_EMOTIONS.happy;

  // Determine Figma feedback message (Wireframes 30-35 & Video 127s-140s)
  const getFeedbackBannerContent = () => {
    if (step === STEPS.CELEBRATION || cameraFeedback.status === 'success') {
      return {
        text: 'Amazing! Well done!',
        tone: 'success',
        wireframe: numericLevel === 1 ? 'Wireframe 33' : 'Wireframe 30',
      };
    }
    if (cameraFeedback.status === 'encouragement') {
      return {
        text: 'Almost there! Keep going!',
        tone: 'encouragement',
        wireframe: numericLevel === 1 ? 'Wireframe 34' : 'Wireframe 31',
      };
    }
    if (cameraFeedback.status === 'retry') {
      return {
        text: "Good try! Let's try again!",
        tone: 'retry',
        wireframe: numericLevel === 1 ? 'Wireframe 35' : 'Wireframe 32',
      };
    }
    return {
      text: "Good try! Let's try again!",
      tone: 'prompt',
      wireframe: numericLevel === 1 ? 'Wireframe 34-35' : 'Wireframe 31-32',
    };
  };

  const feedbackBanner = getFeedbackBannerContent();

  // Show Piko's laughing happy artwork on Happy prompt or Celebration; keep open-eyes expression during Sad prompt
  const activeCharacterArtwork =
    (currentEmotion === 'happy' || step === STEPS.CELEBRATION) &&
    (characterPhase === 'performing' ||
      characterPhase === 'holding' ||
      step === STEPS.CELEBRATION) &&
    selectedCharacter.happyImage
      ? selectedCharacter.happyImage
      : selectedCharacter.image;

  return (
    <main
      className={`activity-screen piko-gameplay-screen piko-gameplay-screen--level-${numericLevel} screen`}
      data-testid={`piko-gameplay-screen-level-${numericLevel}`}
      data-level={numericLevel}
      aria-label={`PIKO Level ${numericLevel} — ${sceneConfig.name}`}
    >
      {/* Level-Specific Original Figma Scene Background (#25 Playroom or #28 Garden) */}
      <div className="piko-gameplay-bg" aria-hidden="true">
        <img
          ref={bgImgRef}
          src={sceneConfig.backgroundAsset}
          alt=""
          className="piko-gameplay-bg__img"
          data-testid="gameplay-scene-background-img"
          data-asset-id={sceneConfig.backgroundAssetId}
          draggable={false}
          onLoad={(e) => {
            const img = e.currentTarget;
            const markReady = () => {
              bgImgReadyRef.current = true;
              reportSceneReadyIfDone();
            };
            if (img && typeof img.decode === 'function') {
              img.decode().then(markReady).catch(markReady);
            } else {
              markReady();
            }
          }}
          onError={() => {
            bgImgReadyRef.current = true;
            reportSceneReadyIfDone();
          }}
        />
      </div>

      {/* Cascading Celebration Confetti Artwork (#14) — Drops Down Cleanly Twice! */}
      {(step === STEPS.CELEBRATION || step === STEPS.SESSION_END) && (
        <div
          className="piko-original-confetti-layer"
          aria-hidden="true"
          data-testid="original-confetti-artwork"
        >
          <img
            src={celebrationConfettiArt}
            alt=""
            className="piko-original-confetti-img piko-original-confetti-img--wave-1"
            draggable={false}
          />
          <img
            src={celebrationConfettiArt}
            alt=""
            className="piko-original-confetti-img piko-original-confetti-img--wave-2"
            draggable={false}
          />
        </div>
      )}

      {/* Top Navigation & Brand Header */}
      <header className="piko-gameplay-topbar">
        <div className="piko-gameplay-topbar__left">
          <img
            src={pikoLogoWhite}
            alt="PIKO"
            className="piko-gameplay-logo"
            draggable={false}
          />
        </div>

        <div className="piko-gameplay-topbar__center">
          <span className="piko-gameplay-level-pill">
            House {numericLevel} • {sceneConfig.name}
          </span>
          {step !== STEPS.INTRO && step !== STEPS.SESSION_END && (
            <span
              className="piko-gameplay-round-pill"
              data-testid="gameplay-round-indicator"
            >
              Round {round} / {ROUNDS_PER_SESSION}
            </span>
          )}
        </div>

        <div className="piko-gameplay-topbar__right">
          <div
            className="piko-gameplay-stars-pill"
            aria-label={`${sessionStars} stars earned`}
            data-testid="gameplay-stars-pill"
          >
            <svg
              viewBox="0 0 24 24"
              width="18"
              height="18"
              fill="#FFB300"
              aria-hidden="true"
            >
              <path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z" />
            </svg>
            <span>{sessionStars}</span>
          </div>

          <button
            type="button"
            className="piko-gameplay-icon-btn"
            data-piko-sound-toggle="true"
            onClick={handleToggleSound}
            aria-label={
              settings?.soundOn !== false ? 'Mute sound' : 'Unmute sound'
            }
            aria-pressed={settings?.soundOn !== false}
          >
            <svg
              width="18"
              height="18"
              viewBox="0 0 24 24"
              fill="none"
              aria-hidden="true"
            >
              <path d="M11 5L6 9H2V15H6L11 19V5Z" fill="currentColor" />
              {settings?.soundOn !== false ? (
                <path
                  d="M15.54 8.46C16.47 9.4 17 10.67 17 12C17 13.33 16.47 14.6 15.54 15.54"
                  stroke="currentColor"
                  strokeWidth="2.4"
                  strokeLinecap="round"
                />
              ) : (
                <path
                  d="M20 9L14 15M14 9L20 15"
                  stroke="currentColor"
                  strokeWidth="2.4"
                  strokeLinecap="round"
                />
              )}
            </svg>
          </button>

          {typeof onOpenParentArea === 'function' && (
            <button
              type="button"
              className="piko-gameplay-parent-btn"
              onClick={() => {
                playSound('click', settings?.soundOn !== false);
                onOpenParentArea();
              }}
            >
              Parent Area
            </button>
          )}
        </div>
      </header>

      {/* Round Progress Bar */}
      {step !== STEPS.INTRO && step !== STEPS.SESSION_END && (
        <div className="piko-gameplay-progress-wrap">
          <ProgressBar current={round} total={ROUNDS_PER_SESSION} />
        </div>
      )}

      {/* ===== STEP 0: LEVEL STORY INTRODUCTION (Wireframe 36 for Level 1 / Wireframe 38 for Level 2 & Video 126.8s) ===== */}
      {step === STEPS.INTRO && (
        <section
          className="piko-intro-stage fade-in"
          aria-label={sceneConfig.storyTitle}
          data-testid="level-intro-panel"
        >
          <div className="piko-intro-card">
            <div className="piko-intro-card__header">
              <h1 className="piko-intro-card__question">
                {sceneConfig.storyQuestion}
              </h1>
              <p className="piko-intro-card__title-sub">
                {sceneConfig.storyTitle}
              </p>
              <p className="piko-intro-card__subtitle">{sceneConfig.storyPrompt}</p>
            </div>

            <div
              ref={introCardMediaRef}
              className="piko-intro-card__media"
              onClick={handleOpenFullscreenVideo}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  handleOpenFullscreenVideo();
                }
              }}
              aria-label={sceneConfig.storyActionLabel}
              data-testid="intro-video-box"
            >
              <img
                src={sceneConfig.storyAsset}
                alt={sceneConfig.storyTitle}
                className="piko-intro-card__sr-img"
                data-testid="level-story-illustration-img"
                data-asset-id={sceneConfig.storyAssetId}
                draggable={false}
              />
              {!(
                typeof process !== 'undefined' &&
                process.env &&
                process.env.NODE_ENV === 'test'
              ) && (
                <video
                  ref={introPreviewVideoRef}
                  key={sceneConfig.videoSrc}
                  src={`${sceneConfig.videoSrc}#t=0.2`}
                  className="piko-intro-card__preview-video"
                  muted
                  playsInline
                  preload="auto"
                  aria-hidden="true"
                  onLoadedMetadata={(e) => {
                    if (e.currentTarget.currentTime < 0.1) {
                      try {
                        e.currentTarget.currentTime = 0.2;
                      } catch (err) {
                        // Ignore seek errors
                      }
                    }
                    if (isAppleTouchDevice()) {
                      previewVideoReadyRef.current = true;
                      reportSceneReadyIfDone();
                    }
                  }}
                  onLoadedData={(e) => {
                    if (e.currentTarget.currentTime >= 0.15 || e.currentTarget.readyState >= 2) {
                      previewVideoReadyRef.current = true;
                      reportSceneReadyIfDone();
                    }
                  }}
                  onSeeked={() => {
                    previewVideoReadyRef.current = true;
                    reportSceneReadyIfDone();
                  }}
                  onCanPlay={() => {
                    previewVideoReadyRef.current = true;
                    reportSceneReadyIfDone();
                  }}
                  onError={() => {
                    previewVideoReadyRef.current = true;
                    reportSceneReadyIfDone();
                  }}
                />
              )}
              <div className="piko-intro-card__play-badge" aria-hidden="true">
                <svg viewBox="0 0 72 72" width="90" height="90">
                  <path
                    d="M24 15.5C24 11.8 28.1 9.6 31.2 11.6L58.4 29.1C61.2 30.9 61.2 35.1 58.4 36.9L31.2 54.4C28.1 56.4 24 54.2 24 50.5V15.5Z"
                    fill="#FFFFFF"
                  />
                </svg>
              </div>
            </div>

            <div className="piko-intro-card__footer">
              <div className="piko-intro-character-chip">
                <img
                  src={selectedCharacter.image}
                  alt={selectedCharacter.name}
                  className="piko-intro-character-chip__img"
                  draggable={false}
                />
                <span>
                  Playing with <strong>{selectedCharacter.name}</strong>
                </span>
              </div>

              <button
                type="button"
                className="piko-primary-cta-btn interactive-btn"
                onClick={handleStartFromIntro}
                data-testid="start-level-activity-btn"
              >
                <span>{sceneConfig.storyActionLabel}</span>
                <svg
                  viewBox="0 0 24 24"
                  width="20"
                  height="20"
                  fill="none"
                  aria-hidden="true"
                >
                  <path
                    d="M5 12h14M13 6l6 6-6 6"
                    stroke="currentColor"
                    strokeWidth="2.8"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              </button>
            </div>
          </div>
        </section>
      )}

      {/* ===== STEP 1 & 2: ACTIVE GAMEPLAY & ROUND CELEBRATION (Figma Split-Card Wireframes 30-35 & Video 127.5s-140s) ===== */}
      {(step === STEPS.PLAY ||
        step === STEPS.COUNTDOWN ||
        step === STEPS.CELEBRATION) && (
        <section
          className="piko-split-gameplay-stage fade-in"
          data-testid="gameplay-active-stage"
        >
          {/* Figma Headline Floating Directly Above Cards (Matching Video 127.5s-140s) */}
          <div
            className={`piko-feedback-headline piko-feedback-headline--${feedbackBanner.tone}`}
            role="status"
            aria-live="polite"
            data-testid="gameplay-feedback-banner"
          >
            <h2 className="piko-feedback-headline__title">
              {feedbackBanner.text}
            </h2>
            {showHintBubble && (
              <p className="piko-feedback-headline__subtitle">
                {emotionData.hint}
              </p>
            )}
          </div>

          {/* Side-by-Side Gameplay Row (Left: Character Close-Up Portrait Square | Right: Camera Square + Vertical Thermometer) */}
          <div className="piko-split-card">
            {/* Left Panel: Selected PIKO Character Close-Up Portrait Card (Matching Video 127.5s-140s!) */}
            <div
              className={`piko-character-panel piko-character-panel--${characterPhase}`}
              data-testid="gameplay-character-card"
            >
              {/* Top Speaker Icon + "I'm happy!" inline label */}
              <div className="piko-character-speech-bubble">
                <button
                  type="button"
                  className="piko-character-audio-btn"
                  onClick={() => playSound('instruction', settings?.soundOn !== false)}
                  aria-label={`Play ${emotionData.label} voice prompt`}
                >
                  <svg viewBox="0 0 24 24" width="18" height="18" fill="none">
                    <path d="M11 5L6 9H2V15H6L11 19V5Z" fill="#516F8C" />
                    <path
                      d="M15.5 8.5C16.5 9.5 17 10.7 17 12C17 13.3 16.5 14.5 15.5 15.5"
                      stroke="#516F8C"
                      strokeWidth="2.2"
                      strokeLinecap="round"
                    />
                  </svg>
                </button>
                <span
                  className="piko-character-speech-bubble__emotion"
                  style={{ color: emotionData.color || '#E53935' }}
                >
                  I&apos;m {emotionData.label.toLowerCase()}!
                </span>
              </div>

              {/* Close-Up Head-and-Shoulders Portrait Frame: Plays Happy Piko (Level 1) or Sad Piko (Level 2) Video */}
              <div
                className="piko-character-artwork-frame"
                style={{
                  '--char-portrait-scale': selectedCharacter.portraitScale || 2.1,
                  '--char-portrait-offset-y': selectedCharacter.portraitOffsetY || '2%',
                }}
              >
                <PikoCharacterVideo
                  videoSrc={sceneConfig.characterVideoSrc}
                  webpSrc={sceneConfig.characterWebpSrc}
                  fallbackSrc={activeCharacterArtwork}
                  fallbackAlt={`${selectedCharacter.name} showing ${emotionData.label}`}
                  isActive={
                    step === STEPS.COUNTDOWN ||
                    step === STEPS.PLAY ||
                    step === STEPS.CELEBRATION
                  }
                  testId={`gameplay-character-video-level-${numericLevel}`}
                />
              </div>

              <div className="piko-character-panel__footer">
                <span className="piko-character-panel__name">
                  {selectedCharacter.name}
                </span>
                <button
                  type="button"
                  className="piko-hint-btn"
                  onClick={handleRequestHint}
                  data-testid="gameplay-hint-btn"
                >
                  Need a Hint?
                </button>
              </div>
            </div>

            {/* Right Panel: Live Webcam Preview + Vertical Emotion Thermometer */}
            <div className="piko-camera-panel">
              <div className="piko-camera-panel__viewport">
                <CameraView
                  targetEmotion={currentEmotion}
                  onSuccess={handleSuccess}
                  onFeedbackChange={setCameraFeedback}
                  loading={false}
                  hideVideo={step === STEPS.COUNTDOWN}
                  activeDetection={step === STEPS.PLAY}
                  showVerticalMeter={true}
                  countdownOverlay={
                    step === STEPS.COUNTDOWN ? (
                      <CountdownOverlay onFinished={handleCountdownFinished} />
                    ) : null
                  }
                />
              </div>

              {/* Round Celebration Action Bar inside Card (Wireframes 30 & 33) */}
              {step === STEPS.CELEBRATION && celebrationData && (
                <div
                  className="piko-round-celebration-bar pop-in"
                  data-testid="round-celebration-panel"
                >
                  <div className="piko-round-celebration-bar__info">
                    <strong>Amazing! Well done!</strong>
                    <span>
                      Great {emotionData.label} expression, {playerName}!
                    </span>
                  </div>
                  {showNextBtn && (
                    <button
                      type="button"
                      className="piko-primary-cta-btn interactive-btn"
                      onClick={handleNext}
                      data-testid="gameplay-next-round-btn"
                    >
                      {round >= ROUNDS_PER_SESSION
                        ? 'Finish Level →'
                        : 'Next Round →'}
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>
        </section>
      )}

      {/* ===== STEP 3: GENUINE LEVEL COMPLETION CELEBRATION ===== */}
      {step === STEPS.SESSION_END && (
        <section
          className="piko-session-end-stage fade-in"
          data-testid="level-complete-screen"
        >
          <div className="piko-session-end-card">
            <div className="piko-session-end-card__hero">
              <img
                src={selectedCharacter.happyImage || selectedCharacter.image}
                alt={selectedCharacter.name}
                className="piko-session-end-card__char-img"
                draggable={false}
              />
            </div>

            <h2 className="piko-session-end-card__title">
              Amazing! Well done!
            </h2>
            <p className="piko-session-end-card__subtitle">
              You finished <strong>Level {numericLevel}</strong>!
            </p>

            {numericLevel === 1 && (
              <div
                className="piko-unlock-notice"
                data-testid="level-2-unlocked-banner"
              >
                House 2 is now unlocked!
              </div>
            )}

            <div className="piko-session-end-card__actions">
              <button
                type="button"
                className="piko-secondary-cta-btn interactive-btn"
                onClick={handleRestart}
                data-testid="level-complete-play-again-btn"
              >
                Play Again
              </button>
              <button
                type="button"
                className="piko-primary-cta-btn interactive-btn"
                onClick={handleExitToMap}
                data-testid="level-complete-back-to-map-btn"
              >
                Back to Map
              </button>
            </div>
          </div>
        </section>
      )}

      {/* Full-Screen Story Video Overlay (Smooth FLIP zoom-in from card to fullscreen, then auto-starts the game!) */}
      {isIntroVideoOpen && (
        <div
          className={`piko-fullscreen-video-overlay${
            isIntroZoomExpanded ? ' piko-fullscreen-video-overlay--expanded' : ''
          }`}
          data-testid="fullscreen-story-video-modal"
          role="dialog"
          aria-label="Level Story Video"
        >
          <div
            className={`piko-fullscreen-video-stage${
              isIntroZoomExpanded ? ' piko-fullscreen-video-stage--expanded' : ''
            }`}
            style={introZoomStyle || undefined}
          >
            {!useFallbackStoryVideo ? (
              <video
                ref={introVideoRef}
                src={sceneConfig.videoSrc}
                poster={introVideoPoster || undefined}
                className="piko-fullscreen-video-player"
                data-testid={`intro-story-video-level-${numericLevel}`}
                autoPlay
                playsInline
                muted={settings?.soundOn === false}
                controls={false}
                onPlay={(e) => {
                  pauseBgmForIntro();
                  ensureIntroAudioBoost(e.currentTarget);
                }}
                onEnded={handleIntroVideoEnded}
                onError={handleVideoFileMissing}
              />
            ) : (
              <div className="piko-fullscreen-video-fallback">
                <img
                  src={sceneConfig.fullscreenStoryAsset || sceneConfig.storyAsset}
                  alt={sceneConfig.storyTitle}
                  className="piko-fullscreen-video-fallback__img"
                  draggable={false}
                />
                <div className="piko-fullscreen-video-fallback__progress">
                  <div className="piko-fullscreen-video-fallback__bar" />
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Bottom-Left Circular Blue Back Button (Matching Wireframes 38, 32, 30!) */}
      <button
        type="button"
        className="piko-gameplay-back-btn piko-gameplay-back-circle interactive-btn"
        onClick={handleExitToMap}
        data-testid="gameplay-back-to-map-btn"
        aria-label="Back to Interactive Map"
        title="Back to Interactive Map"
      >
        <img
          src={mapBackBtnImg}
          alt=""
          className="piko-gameplay-back-btn__img"
          draggable={false}
          aria-hidden="true"
        />
      </button>
    </main>
  );
};

export default ActivityScreen;
