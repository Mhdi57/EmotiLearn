import React, { useState, useEffect, useRef } from 'react';
import HomeScreen from './HomeScreen';
import ActivityScreen from './ActivityScreen';
import ParentDashboard from './components/ParentDashboard';
import ParentPinModal from './components/ParentPinModal';
import SplashScreen from './components/SplashScreen';
import CharacterSelectScreen, {
  PIKO_CHARACTERS,
  getStoredCharacterId,
  isValidCharacterId,
  saveSelectedCharacterId,
} from './components/CharacterSelectScreen';
import WorldMapScreen from './components/WorldMapScreen';
import { LEVEL_PROGRESS_STORAGE_KEY, markLevelCompleted } from './utils/api';
import backgroundMusic, { BGM_ELEMENT_ID, BGM_SRC } from './utils/backgroundMusic';
import './App.css';

function App() {
  const [currentScreen, setCurrentScreen] = useState('splash');
  const [hasVisitedMap, setHasVisitedMap] = useState(false);
  const [transitionStage, setTransitionStage] = useState('idle'); // 'idle' | 'covering' | 'revealing'
  const [previousChildScreen, setPreviousChildScreen] = useState('map');
  const [showParentPinModal, setShowParentPinModal] = useState(false);
  const transitionTimersRef = useRef([]);
  const pendingRevealRef = useRef(null);

  const isTestEnv =
    typeof process !== 'undefined' && process.env && process.env.NODE_ENV === 'test';

  useEffect(() => {
    if (currentScreen === 'map') {
      setHasVisitedMap(true);
    }
  }, [currentScreen]);

  const [selectedCharacterId, setSelectedCharacterId] = useState(() =>
    getStoredCharacterId()
  );
  // Always start with Level 2 locked on every fresh app launch / page refresh
  const [completedLevels, setCompletedLevels] = useState([]);
  const [childName, setChildName] = useState('');
  const [selectedLevel, setSelectedLevel] = useState(1);

  useEffect(() => {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.removeItem(LEVEL_PROGRESS_STORAGE_KEY);
      }
    } catch (err) {
      // Ignore storage errors
    }
  }, []);

  const [settings, setSettings] = useState({
    soundOn: true,
    colorTheme: 'blue',
  });
  const bgmAudioRef = useRef(null);
  const bgmMountedRef = useRef(false);

  // Attach the single global DOM <audio> element once on mount and clean up on unmount
  useEffect(() => {
    const audioEl = bgmAudioRef.current;
    if (audioEl) {
      backgroundMusic.attachAudioElement(audioEl);
    } else {
      backgroundMusic.init(settings.soundOn !== false);
    }
    return () => {
      bgmMountedRef.current = false;
      if (audioEl) {
        backgroundMusic.detachAudioElement(audioEl);
      }
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!bgmMountedRef.current) {
      bgmMountedRef.current = true;
      return;
    }
    backgroundMusic.setSoundEnabled(settings.soundOn !== false);
  }, [settings.soundOn]);

  // Synchronous settings updater so mute/unmute executes immediately inside the user click gesture
  const handleSettingsChange = (nextSettings) => {
    const resolved =
      typeof nextSettings === 'function' ? nextSettings(settings) : nextSettings;
    if (resolved && typeof resolved.soundOn !== 'undefined') {
      backgroundMusic.setSoundEnabled(resolved.soundOn !== false);
    }
    setSettings(resolved);
  };

  // Clean up any active screen-transition timers on unmount
  useEffect(() => {
    return () => {
      transitionTimersRef.current.forEach((id) => clearTimeout(id));
      transitionTimersRef.current = [];
    };
  }, []);

  const navigate = (screen) => {
    setCurrentScreen(screen);
  };

  const revealTransitionVeil = () => {
    if (!pendingRevealRef.current) return;
    const revealFn = pendingRevealRef.current;
    pendingRevealRef.current = null;
    revealFn();
  };

  /**
   * Smooth cinema-style cross-transition between major screens (Map <-> Activity <-> Character Select).
   * When waitForReady is true (e.g. entering a Level), holds the warm veil until the incoming screen's
   * background image AND intro video frame are 100% painted (or safety timeout), eliminating any pop-in.
   */
  const navigateSmoothly = (nextScreen, beforeSwitch, { waitForReady = false } = {}) => {
    if (isTestEnv) {
      if (typeof beforeSwitch === 'function') beforeSwitch();
      setCurrentScreen(nextScreen);
      return;
    }

    transitionTimersRef.current.forEach((id) => clearTimeout(id));
    transitionTimersRef.current = [];
    pendingRevealRef.current = null;

    setTransitionStage('covering');

    const startReveal = () => {
      window.requestAnimationFrame(() => {
        window.requestAnimationFrame(() => {
          setTransitionStage('revealing');
          const t2 = setTimeout(() => {
            setTransitionStage('idle');
          }, 340);
          transitionTimersRef.current.push(t2);
        });
      });
    };

    const t1 = setTimeout(() => {
      if (typeof beforeSwitch === 'function') beforeSwitch();
      setCurrentScreen(nextScreen);

      if (waitForReady) {
        pendingRevealRef.current = startReveal;
        // Safety fallback so transition always reveals smoothly even on slow/offline media
        const tSafety = setTimeout(() => {
          revealTransitionVeil();
        }, 1800);
        transitionTimersRef.current.push(tSafety);
      } else {
        // World Map stays mounted in DOM while playing a level -> already painted, reveal cleanly!
        const tQuick = setTimeout(() => {
          startReveal();
        }, 50);
        transitionTimersRef.current.push(tQuick);
      }
    }, 220);

    transitionTimersRef.current.push(t1);
  };

  const handleSelectCharacter = (characterId) => {
    if (!isValidCharacterId(characterId)) return;
    setSelectedCharacterId(characterId);
    saveSelectedCharacterId(characterId);
  };

  const getSelectedCharacterName = () => {
    const found = PIKO_CHARACTERS.find((c) => c.id === selectedCharacterId);
    return found ? found.name : 'Piko';
  };

  const handleLevelComplete = (levelNumber) => {
    const num = Number(levelNumber);
    if (num !== 1 && num !== 2) return;
    markLevelCompleted(num);
    setCompletedLevels((prev) =>
      prev.includes(num) ? prev : [...prev, num].sort((a, b) => a - b)
    );
  };

  const requestParentArea = (originScreen) => {
    setPreviousChildScreen(
      originScreen === 'character-select' ? 'character-select' : 'map'
    );
    setShowParentPinModal(true);
  };

  const openDashboardVerified = (originScreen) => {
    setPreviousChildScreen(
      originScreen === 'character-select' ? 'character-select' : 'map'
    );
    setShowParentPinModal(false);
    navigate('dashboard');
  };

  return (
    <div className={`app theme-${settings.colorTheme}`}>
      {/* Single global background music <audio> element (prevents duplicate or orphaned tracks) */}
      <audio
        id={BGM_ELEMENT_ID}
        ref={(el) => {
          bgmAudioRef.current = el;
          if (el) {
            el.volume = backgroundMusic.getVolume();
          }
        }}
        src={BGM_SRC}
        data-piko-bgm="true"
        autoPlay
        loop
        preload="auto"
        muted={settings.soundOn === false}
        aria-hidden="true"
        style={{ display: 'none' }}
      />

      {currentScreen === 'splash' && (
        <SplashScreen
          preloadTarget="initial"
          onComplete={() => navigate('character-select')}
        />
      )}

      {currentScreen === 'map-loading' && (
        <SplashScreen
          preloadTarget="map"
          durationMs={3000}
          onComplete={() => navigate('map')}
        />
      )}

      {currentScreen === 'character-select' && (
        <CharacterSelectScreen
          selectedCharacterId={selectedCharacterId}
          onSelectCharacter={handleSelectCharacter}
          onContinue={() => {
            setChildName(getSelectedCharacterName());
            if (process.env.NODE_ENV === 'test') {
              navigate('map');
            } else {
              navigate('map-loading');
            }
          }}
          onOpenParentArea={() => requestParentArea('character-select')}
          settings={settings}
          onSettingsChange={handleSettingsChange}
        />
      )}

      {/* Keep WorldMapScreen mounted in the browser while playing a level so returning to the Map is 100% instant with zero image re-decoding */}
      {(currentScreen === 'map' ||
        (!isTestEnv && hasVisitedMap && currentScreen === 'activity')) && (
        <WorldMapScreen
          isHidden={currentScreen !== 'map'}
          selectedCharacterId={selectedCharacterId}
          completedLevels={completedLevels}
          onSelectLevel={(levelNumber, characterName) => {
            navigateSmoothly(
              'activity',
              () => {
                setSelectedLevel(levelNumber);
                setChildName(characterName || getSelectedCharacterName());
              },
              { waitForReady: true }
            );
          }}
          onBack={() => navigateSmoothly('character-select')}
          settings={settings}
          onSettingsChange={handleSettingsChange}
        />
      )}

      {currentScreen === 'home' && (
        <HomeScreen
          onStartActivity={(name, level) => {
            navigateSmoothly(
              'activity',
              () => {
                setChildName(name);
                setSelectedLevel(level);
              },
              { waitForReady: true }
            );
          }}
          onOpenDashboard={() => openDashboardVerified('map')}
          settings={settings}
          onSettingsChange={handleSettingsChange}
        />
      )}

      {currentScreen === 'activity' && (
        <ActivityScreen
          childName={childName || getSelectedCharacterName()}
          selectedCharacterId={selectedCharacterId}
          level={selectedLevel}
          settings={settings}
          onSettingsChange={handleSettingsChange}
          onLevelComplete={handleLevelComplete}
          onSceneReady={revealTransitionVeil}
          onOpenParentArea={() => requestParentArea('map')}
          onGoHome={() => {
            navigateSmoothly('map');
          }}
        />
      )}

      {currentScreen === 'dashboard' && (
        <ParentDashboard
          completedLevels={completedLevels}
          onGoBack={() => {
            navigate(previousChildScreen || 'character-select');
          }}
          onGoToHome={() => {
            navigate('character-select');
          }}
          settings={settings}
          onSettingsChange={handleSettingsChange}
        />
      )}

      {/* Global Parent Access PIN Modal for Welcome & Gameplay screens */}
      <ParentPinModal
        isOpen={showParentPinModal}
        soundOn={settings?.soundOn !== false}
        onClose={() => setShowParentPinModal(false)}
        onSuccess={() => openDashboardVerified(previousChildScreen)}
      />

      {/* Smooth Screen Transition Veil (eliminates pop-in / re-render flashes between Map & Levels) */}
      {transitionStage !== 'idle' && (
        <div
          className={`piko-screen-transition-veil piko-screen-transition-veil--${transitionStage}`}
          aria-hidden="true"
        />
      )}
    </div>
  );
}

export default App;
