import React, { useRef, useState } from 'react';
import pikoLogoWhite from '../assets/branding/piko-logo-white.png';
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
import { playSound } from '../utils/sounds';
import './CharacterSelectScreen.css';

export const CHARACTER_STORAGE_KEY = 'piko_selected_character_id';
export const DEFAULT_CHARACTER_ID = 'character-27';

export const PIKO_CHARACTERS = [
  {
    id: 'character-40',
    contactSheetNumber: 40,
    sourceFilename: 'a0635b8f8c779c210f360cca395f83c0a45309a5',
    name: 'Sora',
    image: character40Art,
    happyImage: character40Art,
    alt: 'Sora',
    heroHeight: 'clamp(400px, 82vh, 840px)',
    heroBottom: '0%',
    thumbHeight: '138%',
    thumbOffsetY: '7%',
    portraitScale: 1.42,
    portraitOffsetY: '2%',
  },
  {
    id: 'character-24',
    contactSheetNumber: 24,
    sourceFilename: '60ff3f47b1551fc99ac11540ad9403541b76da0e',
    name: 'Mani',
    image: character24Art,
    happyImage: character24Art,
    alt: 'Mani',
    heroHeight: 'clamp(400px, 82vh, 840px)',
    heroBottom: '0%',
    thumbHeight: '126%',
    thumbOffsetY: '3%',
    portraitScale: 1.45,
    portraitOffsetY: '2%',
  },
  {
    id: 'character-27',
    contactSheetNumber: 27,
    sourceFilename: 'e24d6cd9a0e8a061a290a4d1e4f7d4248108f360',
    name: 'Piko',
    image: character27OpenEyesArt,
    eyeWhitesImage: character27EyeWhitesArt,
    pupilsImage: character27PupilsArt,
    faceMaskImage: character27FaceMaskArt,
    lookingLeftImage: character27LookingLeftArt,
    happyImage: character27LaughingArt,
    alt: 'Piko',
    heroHeight: 'clamp(410px, 83.2vh, 860px)',
    heroBottom: '0%',
    thumbHeight: '132%',
    thumbOffsetY: '4%',
    portraitScale: 1.52,
    portraitOffsetY: '2%',
  },
  {
    id: 'character-9',
    contactSheetNumber: 9,
    sourceFilename: '2bad39d200ff027074a58852faf8eca7115d45fd',
    name: 'Aro',
    image: character9Art,
    happyImage: character9Art,
    alt: 'Aro',
    heroHeight: 'clamp(395px, 80vh, 820px)',
    heroBottom: '0%',
    thumbHeight: '126%',
    thumbOffsetY: '7%',
    portraitScale: 1.42,
    portraitOffsetY: '2%',
  },
  {
    id: 'character-62',
    contactSheetNumber: 62,
    sourceFilename: 'f0a923745ff108641ae2e05f82a8eaae9fe55a86',
    name: 'Nai',
    image: character62Art,
    happyImage: character62Art,
    alt: 'Nai',
    heroHeight: 'clamp(410px, 83vh, 860px)',
    heroBottom: '0%',
    thumbHeight: '138%',
    thumbOffsetY: '9%',
    portraitScale: 1.4,
    portraitOffsetY: '2%',
  },
];

const ALLOWED_CHARACTER_IDS = new Set(PIKO_CHARACTERS.map((char) => char.id));

export function isValidCharacterId(id) {
  return typeof id === 'string' && ALLOWED_CHARACTER_IDS.has(id);
}

export function getStoredCharacterId() {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return DEFAULT_CHARACTER_ID;
    }
    const stored = window.localStorage.getItem(CHARACTER_STORAGE_KEY);
    return isValidCharacterId(stored) ? stored : DEFAULT_CHARACTER_ID;
  } catch (err) {
    return DEFAULT_CHARACTER_ID;
  }
}

export function saveSelectedCharacterId(id) {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return;
    }
    if (isValidCharacterId(id)) {
      window.localStorage.setItem(CHARACTER_STORAGE_KEY, id);
    }
  } catch (err) {
    // Safely ignore storage errors
  }
}

/**
 * CharacterSelectScreen (Phase 1b — Figma Wireframe 24–28 & Video Prototype)
 * Serves as the game's main welcome and character selection screen.
 * Includes in-bubble How to Play and Language modes matching the video walkthrough.
 */
function CharacterSelectScreen({
  selectedCharacterId,
  onSelectCharacter,
  onContinue,
  onOpenParentArea,
  settings,
  onSettingsChange,
}) {
  // 'welcome' | 'help' | 'language'
  const [bubbleMode, setBubbleMode] = useState('welcome');
  const [selectedLang, setSelectedLang] = useState('en');
  const cardRefs = useRef([]);
  const soundOn = settings ? Boolean(settings.soundOn) : true;

  const validSelectedId = isValidCharacterId(selectedCharacterId)
    ? selectedCharacterId
    : null;

  const selectedCharacter =
    PIKO_CHARACTERS.find((char) => char.id === validSelectedId) || null;

  const displayedCharacter =
    selectedCharacter ||
    PIKO_CHARACTERS.find((char) => char.id === DEFAULT_CHARACTER_ID) ||
    PIKO_CHARACTERS[2];

  const handleSelect = (charId) => {
    if (!isValidCharacterId(charId)) return;
    playSound('click', soundOn);
    if (typeof onSelectCharacter === 'function') {
      onSelectCharacter(charId);
    }
  };

  const handleHover = () => {
    playSound('hover', soundOn);
  };

  const handleStart = () => {
    if (!selectedCharacter) return;
    playSound('success', soundOn);
    if (typeof onContinue === 'function') {
      onContinue(selectedCharacter.id);
    }
  };

  const handleToggleSound = () => {
    const nextSound = !soundOn;
    playSound('click', nextSound);
    if (typeof onSettingsChange === 'function' && settings) {
      onSettingsChange({ ...settings, soundOn: nextSound });
    }
  };

  const handleToggleLanguage = () => {
    playSound('click', soundOn);
    setBubbleMode((prev) => (prev === 'language' ? 'welcome' : 'language'));
  };

  const handleToggleHelp = () => {
    playSound('click', soundOn);
    setBubbleMode((prev) => (prev === 'help' ? 'welcome' : 'help'));
  };

  const handleParentAreaClick = () => {
    playSound('click', soundOn);
    if (typeof onOpenParentArea === 'function') {
      onOpenParentArea();
    } else if (typeof onContinue === 'function') {
      onContinue(displayedCharacter.id);
    }
  };

  const handleCardKeyDown = (event, index) => {
    const total = PIKO_CHARACTERS.length;
    let nextIndex = null;

    if (event.key === 'ArrowRight' || event.key === 'ArrowDown') {
      nextIndex = (index + 1) % total;
    } else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') {
      nextIndex = (index - 1 + total) % total;
    } else if (event.key === 'Home') {
      nextIndex = 0;
    } else if (event.key === 'End') {
      nextIndex = total - 1;
    }

    if (nextIndex !== null) {
      event.preventDefault();
      const targetCharacter = PIKO_CHARACTERS[nextIndex];
      handleSelect(targetCharacter.id);
      if (cardRefs.current[nextIndex]) {
        cardRefs.current[nextIndex].focus();
      }
    }
  };

  const isOverlayMode = bubbleMode === 'help' || bubbleMode === 'language';

  return (
    <main
      className="piko-char-select"
      aria-label="PIKO Welcome and Character Selection Screen"
      data-testid="piko-character-select-screen"
    >
      {/* Room background artwork (Clean 4K room-background-22.png without wall frames) */}
      <div className="piko-char-select__bg" aria-hidden="true">
        <img
          src={roomBackgroundArt}
          alt=""
          className="piko-char-select__bg-img"
          draggable={false}
        />
      </div>

      {/* Top Header Bar: PIKO logo on left, EN / Sound / Help / Parent Area on right */}
      <header className="piko-char-select__topbar">
        <div className="piko-char-select__logo" aria-label="PIKO">
          <img
            src={pikoLogoWhite}
            alt="PIKO logo"
            className="piko-char-select__logo-svg"
            draggable={false}
          />
        </div>

        <nav className="piko-char-select__top-controls" aria-label="Top utility controls">
          <button
            type="button"
            className={`piko-char-select__img-top-btn${
              bubbleMode === 'language' ? ' piko-char-select__img-top-btn--active' : ''
            }`}
            onClick={handleToggleLanguage}
            onMouseEnter={handleHover}
            aria-label="Language: English"
            aria-expanded={bubbleMode === 'language'}
            title="Language"
          >
            <img
              src={btnEnArt}
              alt=""
              className="piko-char-select__top-btn-img piko-char-select__top-btn-img--circle"
              draggable={false}
            />
            <span className="piko-char-select__sr-only">
              {selectedLang === 'ar' ? 'ع' : 'EN'}
            </span>
          </button>

          <button
            type="button"
            className={`piko-char-select__img-top-btn${
              !soundOn ? ' piko-char-select__img-top-btn--muted' : ''
            }`}
            data-piko-sound-toggle="true"
            onClick={handleToggleSound}
            onMouseEnter={handleHover}
            aria-label={soundOn ? 'Sound On — Click to mute' : 'Sound Off — Click to unmute'}
            aria-pressed={soundOn}
            title={soundOn ? 'Sound On' : 'Sound Off'}
          >
            <img
              src={btnSoundArt}
              alt=""
              className="piko-char-select__top-btn-img piko-char-select__top-btn-img--circle"
              draggable={false}
            />
          </button>

          <button
            type="button"
            className={`piko-char-select__img-top-btn${
              bubbleMode === 'help' ? ' piko-char-select__img-top-btn--active' : ''
            }`}
            onClick={handleToggleHelp}
            onMouseEnter={handleHover}
            aria-label="Help"
            aria-expanded={bubbleMode === 'help'}
            title="How to Play"
          >
            <img
              src={btnHelpArt}
              alt=""
              className="piko-char-select__top-btn-img piko-char-select__top-btn-img--circle"
              draggable={false}
            />
          </button>

          <button
            type="button"
            className="piko-char-select__img-top-btn piko-char-select__img-top-btn--pill"
            onClick={handleParentAreaClick}
            onMouseEnter={handleHover}
            data-testid="welcome-parent-area-btn"
          >
            <img
              src={btnParentAreaArt}
              alt=""
              className="piko-char-select__top-btn-img piko-char-select__top-btn-img--pill"
              draggable={false}
            />
            <span className="piko-char-select__sr-only">Parent Area</span>
          </button>
        </nav>
      </header>

      {/* Main Split Stage */}
      <div className="piko-char-select__stage">
        {/* Left: Speech Bubble Artwork (Welcome / How to Play / Language) + CTA Button */}
        <section className="piko-char-select__left" aria-label="Welcome message">
          <div
            className={`piko-char-select__bubble-wrap piko-char-select__bubble-wrap--${bubbleMode}`}
          >
            {bubbleMode === 'welcome' && (
              <svg
                className="piko-char-select__bubble-svg"
                viewBox="0 0 568 315"
                fill="none"
                xmlns="http://www.w3.org/2000/svg"
                role="img"
                aria-label="Let's Explore Emotions!"
              >
                {/* Soft 3D bottom lip of speech bubble */}
                <path
                  d="M44 58C150 28 356 16 462 30C494 34 512 56 510 92C508 140 502 192 508 226C512 248 542 273 560 285C566 289 563 298 555 298C520 299 478 288 450 272C330 270 156 282 54 292C25 295 10 274 10 244C10 186 10 120 12 88C14 68 26 63 44 58Z"
                  fill="#E3ECEA"
                />
                {/* Main white speech bubble surface */}
                <path
                  d="M44 48C150 18 356 6 462 20C494 24 512 46 510 82C508 130 502 182 508 216C512 238 542 263 560 275C566 279 563 287 555 287C520 288 478 277 450 261C330 259 156 271 54 281C25 284 10 263 10 233C10 175 10 110 12 78C14 58 26 53 44 48Z"
                  fill="#FFFFFF"
                />
                {/* Original Designer Artwork for "Let's Explore Emotions!" */}
                <image
                  href={letsExploreEmotionsArt}
                  x="76"
                  y="72"
                  width="368"
                  height="144"
                  preserveAspectRatio="xMidYMid meet"
                />
              </svg>
            )}

            {/* "How to Play" Mode — Uses the exact designer image WITH its own background (NO speech bubble cloud behind it!) */}
            {bubbleMode === 'help' && (
              <div
                className="piko-char-select__how-card"
                role="dialog"
                aria-label="How to Play"
                data-testid="welcome-how-to-play-bubble"
              >
                <img
                  src={howToPlayArt}
                  alt="How to Play: Pick a Level, Watch the Scene, Copy the Expression, Get Feedback"
                  className="piko-char-select__how-to-play-img"
                  draggable={false}
                />
                <div className="piko-char-select__sr-only">
                  <h2>How to Play</h2>
                  <span>Pick a Level</span>
                  <span>Watch the Scene</span>
                  <span>Copy the Expression</span>
                  <span>Get Feedback</span>
                </div>
              </div>
            )}

            {/* "Language" Mode — Uses the exact designer image WITH its own background (language-card.png) */}
            {bubbleMode === 'language' && (
              <div
                className="piko-char-select__lang-card-wrap"
                role="dialog"
                aria-label="Choose Your Language"
                data-testid="welcome-language-bubble"
              >
                <img
                  src={languageCardArt}
                  alt="Language: Choose Your language — English, العربية"
                  className="piko-char-select__lang-bg-img"
                  draggable={false}
                />
                {/* Interactive hit targets over the English and Arabic cards */}
                <button
                  type="button"
                  className="piko-char-select__lang-hit piko-char-select__lang-hit--en"
                  onClick={() => {
                    playSound('click', soundOn);
                    setSelectedLang('en');
                  }}
                  aria-label="English"
                >
                  <span className="piko-char-select__sr-only">English</span>
                </button>
                <button
                  type="button"
                  className="piko-char-select__lang-hit piko-char-select__lang-hit--ar"
                  onClick={() => {
                    playSound('click', soundOn);
                    setSelectedLang('ar');
                  }}
                  aria-label="العربية"
                >
                  <span className="piko-char-select__sr-only">العربية</span>
                </button>
                <div className="piko-char-select__sr-only">
                  <h2>Language</h2>
                  <p>Choose Your language</p>
                </div>
              </div>
            )}
          </div>

          {bubbleMode === 'welcome' ? (
            <button
              type="button"
              className="piko-char-select__start-btn piko-char-select__start-btn--image"
              disabled={!selectedCharacter}
              aria-disabled={!selectedCharacter}
              onClick={handleStart}
              onMouseEnter={() => {
                if (selectedCharacter) handleHover();
              }}
              data-testid="character-select-start-btn"
            >
              <img
                src={startBtnArt}
                alt=""
                className="piko-char-select__start-btn-img"
                draggable={false}
              />
              <span className="piko-char-select__sr-only">Start</span>
            </button>
          ) : bubbleMode === 'help' ? (
            <button
              type="button"
              className="piko-char-select__start-btn piko-char-select__start-btn--image"
              onClick={() => {
                playSound('click', soundOn);
                setBubbleMode('welcome');
              }}
              onMouseEnter={handleHover}
              data-testid="welcome-bubble-dismiss-btn"
            >
              <img
                src={gotItBtnArt}
                alt=""
                className="piko-char-select__start-btn-img"
                draggable={false}
              />
              <span className="piko-char-select__sr-only">Got it!</span>
            </button>
          ) : (
            <button
              type="button"
              className="piko-char-select__start-btn piko-char-select__start-btn--image"
              onClick={() => {
                playSound('click', soundOn);
                setBubbleMode('welcome');
              }}
              onMouseEnter={handleHover}
              data-testid="welcome-bubble-dismiss-btn"
            >
              <img
                src={doneBtnArt}
                alt=""
                className="piko-char-select__start-btn-img"
                draggable={false}
              />
              <span className="piko-char-select__sr-only">Done</span>
            </button>
          )}
        </section>

        {/* Right: Large Selected Character + Bottom 5-Character Thumbnail Strip */}
        <section
          className="piko-char-select__right"
          aria-label="Selected character preview and character selector"
        >
          <div
            className={`piko-char-select__hero-stage${
              isOverlayMode ? ' piko-char-select__hero-stage--overlay' : ''
            }`}
            style={{
              '--char-hero-height': displayedCharacter.heroHeight || 'clamp(500px, 115vh, 1180px)',
              '--char-hero-bottom': displayedCharacter.heroBottom || '0%',
            }}
          >
            {displayedCharacter.faceMaskImage &&
            displayedCharacter.pupilsImage &&
            displayedCharacter.eyeWhitesImage ? (
              <div
                key={displayedCharacter.id}
                className={`piko-char-select__piko-rig${
                  isOverlayMode ? ' piko-char-select__piko-rig--looking-left' : ''
                }`}
              >
                <img
                  src={displayedCharacter.eyeWhitesImage}
                  alt=""
                  aria-hidden="true"
                  className="piko-char-select__piko-layer piko-char-select__piko-layer--whites"
                  draggable={false}
                />
                <img
                  src={displayedCharacter.pupilsImage}
                  alt=""
                  aria-hidden="true"
                  className={`piko-char-select__piko-layer piko-char-select__piko-layer--pupils${
                    isOverlayMode ? ' piko-char-select__piko-layer--pupils-left' : ''
                  }`}
                  draggable={false}
                />
                <img
                  src={displayedCharacter.faceMaskImage}
                  alt={`${displayedCharacter.name} — selected character`}
                  className="piko-char-select__hero-img piko-char-select__piko-layer--face"
                  data-testid="selected-character-hero-img"
                  draggable={false}
                />
              </div>
            ) : (
              <img
                key={displayedCharacter.id}
                src={displayedCharacter.image}
                alt={`${displayedCharacter.name} — selected character`}
                className={`piko-char-select__hero-img${
                  isOverlayMode ? ' piko-char-select__hero-img--overlay' : ''
                }`}
                data-testid="selected-character-hero-img"
                draggable={false}
              />
            )}
          </div>

          <div
            className={`piko-char-select__strip-wrap${
              isOverlayMode ? ' piko-char-select__strip-wrap--hidden' : ''
            }`}
            aria-hidden={isOverlayMode}
          >
            <div
              className="piko-char-select__strip"
              role="radiogroup"
              aria-label="Choose your PIKO character"
            >
              {PIKO_CHARACTERS.map((character, index) => {
                const isSelected = character.id === validSelectedId;
                return (
                  <div
                    key={character.id}
                    className="piko-char-select__thumb-slot"
                  >
                    <button
                      ref={(el) => {
                        cardRefs.current[index] = el;
                      }}
                      type="button"
                      role="radio"
                      aria-checked={isSelected}
                      aria-label={character.name}
                      tabIndex={isOverlayMode ? -1 : 0}
                      className={`piko-char-select__card${
                        isSelected ? ' piko-char-select__card--selected' : ''
                      }`}
                      onClick={() => handleSelect(character.id)}
                      onMouseEnter={handleHover}
                      onKeyDown={(e) => handleCardKeyDown(e, index)}
                      data-testid={`character-card-${character.id}`}
                    >
                      <img
                        src={character.image}
                        alt={character.alt}
                        className="piko-char-select__thumb-img"
                        style={{
                          '--char-thumb-height': character.thumbHeight || '185%',
                          '--char-thumb-offset-y': character.thumbOffsetY || '4%',
                        }}
                        draggable={false}
                      />
                    </button>

                    {isSelected && (
                      <span
                        className="piko-char-select__name-pill"
                        data-testid="selected-character-name-label"
                      >
                        {character.name}
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          <span className="piko-char-select__sr-only" aria-live="polite">
            {selectedCharacter
              ? `Selected character: ${selectedCharacter.name}`
              : 'Select a character to start'}
          </span>
        </section>
      </div>

      {/* Bottom-left Footer matching Wireframe 24 */}
      <footer className="piko-char-select__footer-bar">
        <span className="piko-char-select__footer-link">Contact Us</span>
        <span>© 2026 Piko. All Rights Reserved.</span>
      </footer>
    </main>
  );
}

export default CharacterSelectScreen;
