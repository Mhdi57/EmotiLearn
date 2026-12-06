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
// Easily adjustable gentle, well-balanced background music volume (0.0 to 1.0)
export const DEFAULT_BGM_VOLUME = 0.12;

const WINDOW_AUDIO_KEY = '__PIKO_GLOBAL_BGM_AUDIO__';
const WINDOW_CLEANUP_KEY = '__PIKO_GLOBAL_BGM_CLEANUP__';
const USER_INTERACTION_EVENTS = ['pointerdown', 'mousedown', 'touchstart', 'touchend', 'click', 'keydown'];

function stopStrayAudio(audioEl) {
  if (!audioEl) return;
  try {
    audioEl.muted = true;
    audioEl.pause();
  } catch (err) {
    // Ignore cleanup errors
  }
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

  handleAudioPlaying() {
    if (!this.shouldBePlaying()) {
      this.pausePreservingPosition();
      return;
    }
    this.isPlayingConfirmed = true;
    this.isPlayPending = false;
    this.detachUnlockListeners();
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
    audioEl.volume = this.volume;
    audioEl.muted = !this.isSoundEnabled;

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
    USER_INTERACTION_EVENTS.forEach((evt) => {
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
    USER_INTERACTION_EVENTS.forEach((evt) => {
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
    audio.volume = this.volume;
    audio.muted = false;

    // Already genuinely playing — do nothing (prevents duplicate playback or unnecessary restarts)
    if (!audio.paused && (this.isPlayingConfirmed || audio.currentTime > 0)) {
      this.detachUnlockListeners();
      return;
    }

    // Avoid spamming overlapping play() calls while a request is already in flight
    // (on a user gesture, only retry if the audio element is still paused)
    if (this.isPlayPending && (!fromUserGesture || !audio.paused)) {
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
            audio.volume = this.volume;
            this.isPlayingConfirmed = true;
            this.detachUnlockListeners();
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
      audio.volume = clamped;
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
        window[WINDOW_AUDIO_KEY].volume = DEFAULT_BGM_VOLUME;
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
