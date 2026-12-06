/**
 * backgroundMusic.js
 * Single global background music manager for PIKO.
 *
 * - Prefers a single React-managed DOM <audio id="piko-global-bgm-audio"> element
 *   mounted once in App.js so React StrictMode, HMR/Fast Refresh, or repeated
 *   sound toggles can NEVER leave orphaned or overlapping audio tracks playing.
 * - Falls back to a single window-stored HTMLAudioElement when used standalone (e.g. unit tests).
 * - Loops smoothly and preserves playback position across navigation, sound toggle,
 *   and introduction video pauses.
 * - Never auto-resumes when the user has manually muted sound.
 */

export const BGM_SRC = `${process.env.PUBLIC_URL || ''}/sounds/piko-bgm.mp3`;
export const BGM_ELEMENT_ID = 'piko-global-bgm-audio';
// Unified balanced background music volume (0.0 to 1.0)
export const DEFAULT_BGM_VOLUME = 0.1;
// Compensates for Chrome DynamicsCompressorNode's built-in ~+12 dB internal makeup gain
const BGM_COMPRESSOR_MAKEUP = 0.28;

const WINDOW_AUDIO_KEY = '__PIKO_GLOBAL_BGM_AUDIO__';
const WINDOW_CLEANUP_KEY = '__PIKO_GLOBAL_BGM_CLEANUP__';
const USER_INTERACTION_EVENTS = ['pointerdown', 'mousedown', 'touchstart', 'touchend', 'click', 'keydown'];
// On iPadOS/iOS Safari (WebKit), pointerdown/touchstart do NOT unlock <audio> and can poison touchend/click
const APPLE_TOUCH_UNLOCK_EVENTS = ['touchend', 'click', 'keydown'];

function stopStrayAudio(audioEl) {
  if (!audioEl) return;
  try {
    audioEl.muted = true;
    audioEl.pause();
  } catch (err) {
    // Ignore cleanup errors
  }
}

function isAppleTouchDevice() {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  return (
    /iPad|iPhone|iPod/i.test(ua) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
  );
}

class BackgroundMusicManager {
  constructor() {
    this.audio = null;
    this.isSoundEnabled = true;
    this.introVideoPauseCount = 0;
    this.volume = DEFAULT_BGM_VOLUME;
    this.unlockListenersAttached = false;
    this.isPlayingConfirmed = false;
    this.isPlayPending = false;
    this.hasRetriedOnCanPlay = false;
    this.playRequestId = 0;
    this.handleFirstUserInteraction = this.handleFirstUserInteraction.bind(this);
    this.handleAudioPlaying = this.handleAudioPlaying.bind(this);
    this.handleAudioPause = this.handleAudioPause.bind(this);
    this.handleAudioCanPlay = this.handleAudioCanPlay.bind(this);
  }

  isWebAudioRunning(audioEl) {
    const chain = audioEl && audioEl.__pikoBgmWebAudio;
    return !chain || !chain.ctx || chain.ctx.state === 'running';
  }

  handleAudioPlaying() {
    if (!this.shouldBePlaying()) {
      this.pausePreservingPosition();
      return;
    }
    this.isPlayingConfirmed = true;
    this.isPlayPending = false;
    if (this.isWebAudioRunning(this.audio)) {
      this.detachUnlockListeners();
    }
  }

  handleAudioPause() {
    this.isPlayingConfirmed = false;
    this.isPlayPending = false;
  }

  handleAudioCanPlay() {
    if (
      this.hasRetriedOnCanPlay ||
      !this.shouldBePlaying() ||
      this.isPlayingConfirmed ||
      this.isPlayPending
    ) {
      return;
    }
    this.hasRetriedOnCanPlay = true;
    if (this.audio && this.audio.paused) {
      this.tryPlay();
    }
  }

  bindAudioEvents(audioEl) {
    if (!audioEl || typeof audioEl.addEventListener !== 'function') return;
    if (audioEl.__pikoBgmBound) return;
    audioEl.__pikoBgmBound = true;
    audioEl.addEventListener('playing', this.handleAudioPlaying);
    audioEl.addEventListener('pause', this.handleAudioPause);
    audioEl.addEventListener('canplay', this.handleAudioCanPlay);
    audioEl.addEventListener('error', () => {
      // Handle media loading errors gracefully without throwing
    });
  }

  getDomAudioElement() {
    if (typeof document === 'undefined') return null;
    return document.getElementById(BGM_ELEMENT_ID);
  }

  getExistingWindowAudio() {
    if (typeof window === 'undefined') return null;
    return window[WINDOW_AUDIO_KEY] || null;
  }

  /**
   * Routes the single <audio> element through a gentle Web Audio DynamicsCompressor + GainNode
   * so loud sections (0:00-0:28) and quieter sections (after intro videos) of piko-bgm.mp3
   * play at ONE unified, balanced loudness across the entire game.
   */
  ensureLevelerChain(audioEl) {
    if (
      !audioEl ||
      typeof window === 'undefined' ||
      isAppleTouchDevice() ||
      (typeof process !== 'undefined' && process.env && process.env.NODE_ENV === 'test')
    ) {
      return null;
    }

    const existing = audioEl.__pikoBgmWebAudio;
    if (existing && existing.ctx && existing.ctx.state !== 'closed') {
      if (existing.ctx.state === 'suspended' && typeof existing.ctx.resume === 'function') {
        existing.ctx.resume().catch(() => {});
      }
      return existing;
    }

    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return null;

      const ctx = new AudioCtx();
      const source = ctx.createMediaElementSource(audioEl);

      // Gentle auto-leveler compressor flattens the 7+ dB gap between loud intro & mellow middle of piko-bgm.mp3
      const compressor = ctx.createDynamicsCompressor();
      compressor.threshold.setValueAtTime(-24, ctx.currentTime);
      compressor.knee.setValueAtTime(18, ctx.currentTime);
      compressor.ratio.setValueAtTime(5, ctx.currentTime);
      compressor.attack.setValueAtTime(0.015, ctx.currentTime);
      compressor.release.setValueAtTime(0.25, ctx.currentTime);

      const gainNode = ctx.createGain();
      gainNode.gain.value = this.isSoundEnabled ? this.volume * BGM_COMPRESSOR_MAKEUP : 0;

      source.connect(compressor);
      compressor.connect(gainNode);
      gainNode.connect(ctx.destination);

      // Feed full signal into the compressor; final output loudness is strictly controlled by gainNode
      audioEl.volume = 1;

      const chain = { ctx, source, compressor, gainNode };
      audioEl.__pikoBgmWebAudio = chain;
      return chain;
    } catch (err) {
      return null;
    }
  }

  applyVolume(audioEl) {
    if (!audioEl) return;
    const chain = audioEl.__pikoBgmWebAudio;
    if (chain && chain.ctx && chain.ctx.state !== 'closed' && chain.gainNode) {
      audioEl.volume = 1;
      const targetGain = this.isSoundEnabled ? this.volume * BGM_COMPRESSOR_MAKEUP : 0;
      chain.gainNode.gain.setValueAtTime(targetGain, chain.ctx.currentTime);
      if (
        this.shouldBePlaying() &&
        chain.ctx.state === 'suspended' &&
        typeof chain.ctx.resume === 'function'
      ) {
        chain.ctx.resume().catch(() => {});
      }
    } else {
      audioEl.volume = this.volume;
    }
  }

  /**
   * Bind the manager to the single <audio> element rendered in App.js.
   * Stops any previously created window audio element to guarantee zero overlap.
   */
  attachAudioElement(audioEl) {
    if (!audioEl) return;

    const prevWindowAudio = this.getExistingWindowAudio();
    if (prevWindowAudio && prevWindowAudio !== audioEl) {
      const savedTime = Number(prevWindowAudio.currentTime) || 0;
      stopStrayAudio(prevWindowAudio);
      if (savedTime > 0 && audioEl.currentTime === 0) {
        try {
          audioEl.currentTime = savedTime;
        } catch (err) {
          // Ignore seek errors before metadata loads
        }
      }
    }

    if (this.audio && this.audio !== audioEl) {
      stopStrayAudio(this.audio);
    }

    this.audio = audioEl;
    this.isPlayPending = false;
    this.hasRetriedOnCanPlay = false;
    this.isPlayingConfirmed = Boolean(!audioEl.paused && !audioEl.muted && audioEl.currentTime > 0);
    this.bindAudioEvents(audioEl);
    audioEl.loop = true;
    audioEl.muted = !this.isSoundEnabled;
    this.ensureLevelerChain(audioEl);
    this.applyVolume(audioEl);

    if (typeof window !== 'undefined') {
      window[WINDOW_AUDIO_KEY] = audioEl;
    }

    if (this.shouldBePlaying()) {
      // Attach capture-phase unlock listeners proactively so any first tap/click starts music even if autoplay is blocked
      this.attachUnlockListeners();
      this.tryPlay();
    } else {
      this.detachUnlockListeners();
      this.pausePreservingPosition();
    }
  }

  detachAudioElement(audioEl) {
    if (!audioEl) return;
    this.playRequestId += 1;
    this.isPlayPending = false;
    this.isPlayingConfirmed = false;
    this.hasRetriedOnCanPlay = false;
    stopStrayAudio(audioEl);
    this.detachUnlockListeners();
    if (this.audio === audioEl) {
      this.audio = null;
    }
    if (typeof window !== 'undefined' && window[WINDOW_AUDIO_KEY] === audioEl) {
      delete window[WINDOW_AUDIO_KEY];
    }
  }

  ensureAudio() {
    const domAudio = this.getDomAudioElement();
    if (domAudio) {
      if (this.audio !== domAudio) {
        this.attachAudioElement(domAudio);
      }
      return this.audio;
    }

    if (this.audio) return this.audio;

    const existing = this.getExistingWindowAudio();
    if (existing) {
      this.audio = existing;
      this.audio.loop = true;
      this.audio.volume = this.volume;
      return this.audio;
    }

    if (typeof window === 'undefined' || typeof Audio === 'undefined') {
      return null;
    }

    try {
      const audio = new Audio(BGM_SRC);
      audio.loop = true;
      audio.preload = 'auto';
      audio.volume = this.volume;
      audio.muted = !this.isSoundEnabled;
      this.bindAudioEvents(audio);
      this.audio = audio;
      window[WINDOW_AUDIO_KEY] = audio;
      return this.audio;
    } catch (err) {
      return null;
    }
  }

  shouldBePlaying() {
    return this.isSoundEnabled && this.introVideoPauseCount === 0;
  }

  attachUnlockListeners() {
    if (this.unlockListenersAttached || typeof window === 'undefined') return;
    this.unlockListenersAttached = true;
    const events = isAppleTouchDevice() ? APPLE_TOUCH_UNLOCK_EVENTS : USER_INTERACTION_EVENTS;
    events.forEach((evt) => {
      // Use capture: true so child handlers calling stopPropagation() (e.g. SplashScreen) never block audio unlock
      window.addEventListener(evt, this.handleFirstUserInteraction, {
        capture: true,
        passive: true,
      });
    });
  }

  detachUnlockListeners() {
    if (!this.unlockListenersAttached || typeof window === 'undefined') return;
    this.unlockListenersAttached = false;
    const events = isAppleTouchDevice() ? APPLE_TOUCH_UNLOCK_EVENTS : USER_INTERACTION_EVENTS;
    events.forEach((evt) => {
      window.removeEventListener(evt, this.handleFirstUserInteraction, {
        capture: true,
      });
    });
  }

  handleFirstUserInteraction(event) {
    // Let the sound toggle button's own click handler control mute/unmute directly
    const target = event && event.target;
    if (target && typeof target.closest === 'function') {
      if (target.closest('[data-piko-sound-toggle="true"]')) {
        return;
      }
    }
    if (!this.shouldBePlaying()) return;
    this.tryPlay({ fromUserGesture: true });
  }

  tryPlay({ fromUserGesture = false } = {}) {
    if (!this.shouldBePlaying()) {
      this.pausePreservingPosition();
      return;
    }

    const audio = this.ensureAudio();
    if (!audio) return;

    audio.loop = true;
    audio.muted = false;
    this.ensureLevelerChain(audio);
    this.applyVolume(audio);

    // Already genuinely playing — do nothing (prevents duplicate playback or unnecessary restarts)
    if (
      !audio.paused &&
      (this.isPlayingConfirmed || audio.currentTime > 0) &&
      this.isWebAudioRunning(audio)
    ) {
      this.detachUnlockListeners();
      return;
    }

    // Avoid spamming overlapping play() calls while a request is already in flight
    // On iPadOS/iOS Safari, NEVER skip a real user gesture (touchend/click) while !isPlayingConfirmed
    if (this.isPlayPending && (!fromUserGesture || (!isAppleTouchDevice() && !audio.paused))) {
      return;
    }

    this.playRequestId += 1;
    const requestId = this.playRequestId;
    this.isPlayPending = true;

    try {
      const playPromise = audio.play();
      if (playPromise && typeof playPromise.then === 'function') {
        playPromise.then(
          () => {
            if (requestId === this.playRequestId) {
              this.isPlayPending = false;
            }
            // If user muted or an intro video started while play() was resolving, stop immediately.
            // IMPORTANT: Do NOT stop audio if shouldBePlaying() is still true (e.g. overlapping pointerdown + click)!
            if (!this.shouldBePlaying()) {
              stopStrayAudio(audio);
              this.isPlayingConfirmed = false;
              return;
            }
            audio.muted = false;
            this.applyVolume(audio);
            this.isPlayingConfirmed = true;
            if (this.isWebAudioRunning(audio)) {
              this.detachUnlockListeners();
            }
          },
          () => {
            if (requestId === this.playRequestId) {
              this.isPlayPending = false;
            }
            // Only mark unconfirmed if audio is actually paused (an earlier AbortError must not cancel active playback)
            if (audio.paused) {
              this.isPlayingConfirmed = false;
              if (this.shouldBePlaying()) {
                this.attachUnlockListeners();
              }
            }
          }
        );
      } else {
        this.isPlayPending = false;
        this.isPlayingConfirmed = true;
        this.detachUnlockListeners();
      }
    } catch (err) {
      this.isPlayPending = false;
      if (audio.paused) {
        this.isPlayingConfirmed = false;
        if (this.shouldBePlaying()) {
          this.attachUnlockListeners();
        }
      }
    }
  }

  pausePreservingPosition() {
    // Invalidate any in-flight play() promise so it cannot start audio after pause
    this.playRequestId += 1;
    this.isPlayingConfirmed = false;
    this.isPlayPending = false;

    const candidates = new Set();
    if (this.audio) candidates.add(this.audio);
    const winAudio = this.getExistingWindowAudio();
    if (winAudio) candidates.add(winAudio);
    const domAudio = this.getDomAudioElement();
    if (domAudio) candidates.add(domAudio);

    if (typeof document !== 'undefined') {
      document.querySelectorAll('audio[data-piko-bgm="true"]').forEach((el) => {
        candidates.add(el);
      });
    }

    candidates.forEach((audio) => {
      try {
        // Unconditionally pause WITHOUT resetting currentTime so playback position is preserved
        audio.muted = !this.isSoundEnabled;
        if (audio.__pikoBgmWebAudio && audio.__pikoBgmWebAudio.gainNode) {
          audio.__pikoBgmWebAudio.gainNode.gain.value = 0;
        }
        audio.pause();
      } catch (err) {
        // Ignore audio pause errors in restricted environments
      }
    });
  }

  /**
   * Initialize the background music manager with the current sound setting.
   */
  init(soundEnabled = true) {
    this.isSoundEnabled = Boolean(soundEnabled);
    this.ensureAudio();
    if (this.shouldBePlaying()) {
      this.tryPlay();
    } else {
      this.detachUnlockListeners();
      this.pausePreservingPosition();
    }
  }

  /**
   * Sync global sound toggle state (top-right sound button).
   * - Disabled: pauses immediately, preserving currentTime.
   * - Enabled: resumes from previous currentTime (unless an intro video is playing).
   */
  setSoundEnabled(enabled) {
    const nextEnabled = Boolean(enabled);
    this.isSoundEnabled = nextEnabled;

    if (!nextEnabled) {
      this.detachUnlockListeners();
      this.pausePreservingPosition();
      return;
    }

    if (this.shouldBePlaying()) {
      this.tryPlay();
    }
  }

  /**
   * Pause background music while a Level 1 / Level 2 introduction video plays.
   */
  pauseForIntroVideo() {
    this.introVideoPauseCount += 1;
    this.detachUnlockListeners();
    this.pausePreservingPosition();
  }

  /**
   * Restore background music after an introduction video finishes, is skipped, or is exited.
   * Respects manual mute state: never auto-resumes if sound is disabled.
   */
  resumeAfterIntroVideo() {
    if (this.introVideoPauseCount > 0) {
      this.introVideoPauseCount -= 1;
    }
    if (this.shouldBePlaying()) {
      this.tryPlay();
    }
  }

  setVolume(nextVolume) {
    const clamped = Math.max(0, Math.min(1, Number(nextVolume)));
    if (Number.isNaN(clamped)) return;
    this.volume = clamped;
    const audio = this.audio || this.getDomAudioElement() || this.getExistingWindowAudio();
    if (audio) {
      this.applyVolume(audio);
    }
  }

  getVolume() {
    return this.volume;
  }

  getState() {
    const audio = this.audio || this.getDomAudioElement() || this.getExistingWindowAudio();
    return {
      isSoundEnabled: this.isSoundEnabled,
      isPausedForIntroVideo: this.introVideoPauseCount > 0,
      currentTime: audio ? audio.currentTime : 0,
      paused: audio ? audio.paused : true,
      volume: this.volume,
    };
  }

  /**
   * Reset helper primarily for unit tests.
   */
  resetForTests() {
    this.detachUnlockListeners();
    this.pausePreservingPosition();
    this.audio = null;
    if (typeof window !== 'undefined') {
      delete window[WINDOW_AUDIO_KEY];
    }
    this.isSoundEnabled = true;
    this.introVideoPauseCount = 0;
    this.isPlayingConfirmed = false;
    this.isPlayPending = false;
    this.hasRetriedOnCanPlay = false;
    this.playRequestId = 0;
    this.volume = DEFAULT_BGM_VOLUME;
  }
}

function createGlobalManager() {
  // On HMR / module reload, clean up any previous module's window listeners
  // while preserving and reusing the single audio element.
  if (typeof window !== 'undefined' && typeof window[WINDOW_CLEANUP_KEY] === 'function') {
    try {
      window[WINDOW_CLEANUP_KEY]();
    } catch (err) {
      // Ignore cleanup errors
    }
  }

  const instance = new BackgroundMusicManager();

  if (typeof window !== 'undefined') {
    if (window[WINDOW_AUDIO_KEY]) {
      try {
        instance.applyVolume(window[WINDOW_AUDIO_KEY]);
      } catch (err) {
        // Ignore volume sync errors
      }
    }
    window[WINDOW_CLEANUP_KEY] = () => {
      instance.detachUnlockListeners();
    };
  }

  return instance;
}

export const backgroundMusic = createGlobalManager();
export default backgroundMusic;
