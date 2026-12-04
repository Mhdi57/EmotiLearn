import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import App from './App';
import { LEVEL_SCENE_CONFIG } from './ActivityScreen';
import backgroundMusic, { BGM_SRC, DEFAULT_BGM_VOLUME } from './utils/backgroundMusic';
import { decodeQtrle32Frame } from './utils/qtrlePlayer';

function createMockAudioConstructor() {
  const instances = [];

  class MockAudio {
    constructor(src) {
      this.src = src;
      this.loop = false;
      this.preload = '';
      this.volume = 1;
      this.muted = false;
      this.currentTime = 0;
      this.paused = true;
      this.playCalls = 0;
      this.pauseCalls = 0;
      this.listeners = {};
      this.rejectNextPlay = false;
      instances.push(this);
    }

    addEventListener(evt, cb) {
      this.listeners[evt] = cb;
    }

    play() {
      this.playCalls += 1;
      if (this.rejectNextPlay) {
        this.rejectNextPlay = false;
        this.paused = true;
        return Promise.reject(new Error('Autoplay blocked'));
      }
      this.paused = false;
      return Promise.resolve();
    }

    pause() {
      this.pauseCalls += 1;
      this.paused = true;
    }
  }

  return { MockAudio, instances };
}

describe('PIKO Final Media Integration (Videos, Character Videos & Background Music)', () => {
  const originalAudio = global.Audio;

  beforeEach(() => {
    backgroundMusic.resetForTests();
    window.localStorage.clear();
  });

  afterEach(() => {
    backgroundMusic.resetForTests();
    global.Audio = originalAudio;
    jest.restoreAllMocks();
  });

  test('maps exact Level 1 (Happy) and Level 2 (Sad) intro and character videos without swapping', () => {
    expect(LEVEL_SCENE_CONFIG[1].videoSrc).toBe('/videos/level1-story.mp4');
    expect(LEVEL_SCENE_CONFIG[1].characterVideoSrc).toBe('/videos/piko-happy.mov');

    expect(LEVEL_SCENE_CONFIG[2].videoSrc).toBe('/videos/level2-story.mp4');
    expect(LEVEL_SCENE_CONFIG[2].characterVideoSrc).toBe('/videos/piko-sad.mov');
  });

  test('maintains a single looping background music instance with adjustable moderate volume', () => {
    const { MockAudio, instances } = createMockAudioConstructor();
    global.Audio = MockAudio;

    backgroundMusic.init(true);
    backgroundMusic.setSoundEnabled(true);
    backgroundMusic.init(true);

    expect(instances).toHaveLength(1);
    const audio = instances[0];
    expect(audio.src).toBe(BGM_SRC);
    expect(audio.loop).toBe(true);
    expect(audio.volume).toBe(DEFAULT_BGM_VOLUME);
    expect(audio.paused).toBe(false);
    expect(audio.playCalls).toBe(1);

    backgroundMusic.setVolume(0.4);
    expect(backgroundMusic.getVolume()).toBe(0.4);
    expect(audio.volume).toBe(0.4);
  });

  test('preserves playback position across mute/unmute toggle and navigation without restarting', () => {
    let isPaused = true;
    const playSpy = jest
      .spyOn(window.HTMLMediaElement.prototype, 'play')
      .mockImplementation(function mockPlay() {
        isPaused = false;
        return Promise.resolve();
      });
    const pauseSpy = jest
      .spyOn(window.HTMLMediaElement.prototype, 'pause')
      .mockImplementation(function mockPause() {
        isPaused = true;
      });
    Object.defineProperty(window.HTMLMediaElement.prototype, 'paused', {
      configurable: true,
      get: () => isPaused,
    });

    render(<App />);
    fireEvent.click(screen.getByTestId('piko-splash-screen'));

    const audioElements = document.querySelectorAll('audio[data-piko-bgm="true"]');
    expect(audioElements).toHaveLength(1);
    const audio = audioElements[0];
    expect(audio.paused).toBe(false);

    // Simulate track playing at 42.5 seconds
    audio.currentTime = 42.5;

    // Navigate from Character Select -> World Map -> should keep playing without restarting
    fireEvent.click(screen.getByTestId('character-select-start-btn'));
    expect(screen.getByTestId('piko-world-map-screen')).toBeInTheDocument();
    expect(document.querySelectorAll('audio')).toHaveLength(1);
    expect(audio.currentTime).toBe(42.5);
    expect(audio.paused).toBe(false);

    // Mute via top-right sound toggle on World Map
    const soundBtn = screen.getByRole('button', { name: /Mute sound/i });
    fireEvent.click(soundBtn);
    expect(audio.paused).toBe(true);
    expect(audio.muted).toBe(true);
    expect(audio.currentTime).toBe(42.5);

    // Unmute via top-right sound toggle -> resumes from 42.5s without resetting
    const unmuteBtn = screen.getByRole('button', { name: /Unmute sound/i });
    fireEvent.click(unmuteBtn);
    expect(audio.paused).toBe(false);
    expect(audio.muted).toBe(false);
    expect(audio.currentTime).toBe(42.5);

    // Toggle OFF -> ON -> OFF multiple times: MUST stay a single <audio> with zero overlap
    fireEvent.click(screen.getByRole('button', { name: /Mute sound/i }));
    expect(audio.paused).toBe(true);
    expect(audio.muted).toBe(true);
    expect(document.querySelectorAll('audio')).toHaveLength(1);

    fireEvent.click(screen.getByRole('button', { name: /Unmute sound/i }));
    expect(audio.paused).toBe(false);
    expect(audio.muted).toBe(false);
    expect(audio.currentTime).toBe(42.5);
    expect(document.querySelectorAll('audio')).toHaveLength(1);

    fireEvent.click(screen.getByRole('button', { name: /Mute sound/i }));
    expect(audio.paused).toBe(true);
    expect(audio.muted).toBe(true);
    expect(document.querySelectorAll('audio')).toHaveLength(1);

    expect(playSpy).toHaveBeenCalled();
    expect(pauseSpy).toHaveBeenCalled();
  });

  test('cancels an in-flight play() promise if muted before play resolves and ignores pointerdown on sound toggle', async () => {
    const { MockAudio, instances } = createMockAudioConstructor();
    global.Audio = MockAudio;

    backgroundMusic.ensureAudio();
    const audio = instances[0];

    // Simulate a slow-resolving play() promise
    let resolvePendingPlay;
    audio.play = () => {
      audio.playCalls += 1;
      return new Promise((resolve) => {
        resolvePendingPlay = () => {
          audio.paused = false;
          resolve();
        };
      });
    };

    backgroundMusic.init(true);
    // User immediately clicks Mute while play() is still pending
    backgroundMusic.setSoundEnabled(false);
    expect(audio.paused).toBe(true);
    expect(audio.muted).toBe(true);

    // Pending play() resolves late -> manager must immediately re-pause it
    resolvePendingPlay();
    await new Promise((r) => setTimeout(r, 0));
    expect(audio.paused).toBe(true);
    expect(audio.muted).toBe(true);
    expect(instances).toHaveLength(1);
  });

  test('pauses background music during intro videos and resumes from exact position only if unmuted', () => {
    const { MockAudio, instances } = createMockAudioConstructor();
    global.Audio = MockAudio;

    backgroundMusic.init(true);
    const audio = instances[0];
    audio.currentTime = 18.25;
    expect(audio.paused).toBe(false);

    // Intro video starts -> BGM pauses preserving position
    backgroundMusic.pauseForIntroVideo();
    expect(audio.paused).toBe(true);
    expect(audio.currentTime).toBe(18.25);

    // Intro video ends -> BGM resumes from 18.25s
    backgroundMusic.resumeAfterIntroVideo();
    expect(audio.paused).toBe(false);
    expect(audio.currentTime).toBe(18.25);

    // User manually mutes the game
    audio.currentTime = 31.75;
    backgroundMusic.setSoundEnabled(false);
    expect(audio.paused).toBe(true);
    expect(audio.currentTime).toBe(31.75);

    // Intro video plays and finishes while muted -> MUST NOT auto-resume BGM
    backgroundMusic.pauseForIntroVideo();
    backgroundMusic.resumeAfterIntroVideo();
    expect(audio.paused).toBe(true);
    expect(audio.currentTime).toBe(31.75);

    // User manually unmutes later -> resumes cleanly from 31.75s
    backgroundMusic.setSoundEnabled(true);
    expect(audio.paused).toBe(false);
    expect(audio.currentTime).toBe(31.75);
  });

  test('recovers cleanly from browser autoplay restriction on first valid user interaction', async () => {
    const { MockAudio, instances } = createMockAudioConstructor();
    global.Audio = MockAudio;

    backgroundMusic.ensureAudio();
    const audio = instances[0];
    audio.rejectNextPlay = true;

    backgroundMusic.init(true);
    await new Promise((r) => setTimeout(r, 0));
    expect(audio.paused).toBe(true);

    // First user click unlocks audio playback even if a child stops propagation (e.g. SplashScreen)
    const childBtn = document.createElement('button');
    childBtn.addEventListener('click', (e) => e.stopPropagation());
    document.body.appendChild(childBtn);
    fireEvent.click(childBtn);
    document.body.removeChild(childBtn);
    await new Promise((r) => setTimeout(r, 0));
    expect(audio.paused).toBe(false);
  });

  test('does not self-mute when rapid pointerdown + mousedown + click events fire on first user click', async () => {
    const { MockAudio, instances } = createMockAudioConstructor();
    global.Audio = MockAudio;

    backgroundMusic.ensureAudio();
    const audio = instances[0];
    audio.rejectNextPlay = true;

    backgroundMusic.init(true);
    await new Promise((r) => setTimeout(r, 0));
    expect(audio.paused).toBe(true);

    // Simulate async play() promises resolving after multiple rapid pointer/mouse/click events
    const resolvers = [];
    audio.play = () => {
      audio.playCalls += 1;
      return new Promise((resolve) => {
        resolvers.push(() => {
          audio.paused = false;
          resolve();
        });
      });
    };

    fireEvent.pointerDown(window);
    fireEvent.mouseDown(window);
    fireEvent.click(window);

    resolvers.forEach((fn) => fn());
    await new Promise((r) => setTimeout(r, 0));

    expect(audio.paused).toBe(false);
    expect(audio.muted).toBe(false);
  });

  test('starts background music cleanly across React StrictMode double-mount (attach -> detach -> attach)', async () => {
    const { MockAudio } = createMockAudioConstructor();
    const audio = new MockAudio(BGM_SRC);

    // Mount 1 starts an async play() that gets aborted when StrictMode unmounts
    let rejectFirst;
    let firstCall = true;
    audio.play = () => {
      audio.playCalls += 1;
      if (firstCall) {
        firstCall = false;
        return new Promise((resolve, reject) => {
          rejectFirst = reject;
        });
      }
      audio.paused = false;
      return Promise.resolve();
    };

    backgroundMusic.attachAudioElement(audio);
    backgroundMusic.detachAudioElement(audio);
    backgroundMusic.attachAudioElement(audio);

    // Mount 1 promise rejects late with AbortError after Mount 2 already started playback
    rejectFirst(new Error('AbortError'));
    await new Promise((r) => setTimeout(r, 0));

    expect(audio.playCalls).toBe(2);
    expect(audio.paused).toBe(false);
    expect(audio.muted).toBe(false);
  });

  test('decodes 32-bit ARGB QuickTime Animation RLE frame pixels into RGBA output and removes faint matte haze', () => {
    // 3x1 image: 2 solid pixels of ARGB=(255, 10, 20, 30) + 1 faint noise pixel ARGB=(7, 3, 3, 3)
    const frameBytes = new Uint8Array([
      0, 0, 0, 20, // chunk size
      0, 0, // flags = 0 (full height)
      1, // skip = 1 -> x = 0
      254, // signed -2 -> repeat 2 pixels
      255, 10, 20, 30, // A, R, G, B
      1, // literal 1 pixel
      7, 3, 3, 3, // faint alpha noise -> should become fully transparent
      255, // signed -1 -> end of line
    ]);
    const rgba = new Uint8ClampedArray(3 * 1 * 4);
    decodeQtrle32Frame(frameBytes, rgba, 3, 1);

    expect(Array.from(rgba)).toEqual([
      10, 20, 30, 255,
      10, 20, 30, 255,
      0, 0, 0, 0,
    ]);
  });
});
