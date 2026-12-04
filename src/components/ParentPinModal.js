import React, { useState, useEffect, useCallback } from 'react';
import parentAccessCardArt from '../assets/branding/parent-access-card.png';
import ParentDashboard from './ParentDashboard';
import { playSound } from '../utils/sounds';
import './ParentPinModal.css';

// Demo client-side PIN constant (documented limitation: client-side gate only, not server-side auth)
export const DEFAULT_PARENT_PIN = '1234';
export const PARENT_PIN_STORAGE_KEY = 'piko_parent_pin';

export const getStoredParentPin = () => {
  try {
    const stored = localStorage.getItem(PARENT_PIN_STORAGE_KEY);
    if (stored && /^\d{4}$/.test(stored)) {
      return stored;
    }
  } catch (err) {
    // Ignore storage errors
  }
  return DEFAULT_PARENT_PIN;
};

const ParentPinModal = ({
  isOpen,
  onClose,
  onSuccess,
  soundOn = true,
}) => {
  const [pin, setPin] = useState('');
  const [error, setError] = useState(false);
  const [unlockedSuccess, setUnlockedSuccess] = useState(false);
  const [showForgotInfo, setShowForgotInfo] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setPin('');
      setError(false);
      setUnlockedSuccess(false);
      setShowForgotInfo(false);
    }
  }, [isOpen]);

  const verifyPinCode = useCallback(
    (candidatePin) => {
      const expectedPin = getStoredParentPin();
      if (candidatePin === expectedPin) {
        playSound('success', soundOn);
        setError(false);
        setUnlockedSuccess(true);
        setTimeout(() => {
          if (typeof onSuccess === 'function') {
            onSuccess();
          }
        }, 240);
      } else {
        playSound('tryAgain', soundOn);
        setError(true);
        setPin('');
      }
    },
    [onSuccess, soundOn]
  );

  const handleDigitPress = useCallback(
    (digit) => {
      if (unlockedSuccess) return;
      playSound('click', soundOn);
      setError(false);
      setPin((prev) => {
        if (prev.length >= 4) return prev;
        const next = `${prev}${digit}`;
        if (next.length === 4) {
          setTimeout(() => verifyPinCode(next), 80);
        }
        return next;
      });
    },
    [soundOn, unlockedSuccess, verifyPinCode]
  );

  const handleBackspace = useCallback(() => {
    if (unlockedSuccess) return;
    playSound('click', soundOn);
    setError(false);
    setPin((prev) => prev.slice(0, -1));
  }, [soundOn, unlockedSuccess]);

  const handleConfirm = useCallback(
    (e) => {
      if (e) e.preventDefault();
      if (unlockedSuccess) return;
      if (pin.length < 4) {
        playSound('tryAgain', soundOn);
        setError(true);
        return;
      }
      verifyPinCode(pin);
    },
    [pin, soundOn, unlockedSuccess, verifyPinCode]
  );

  // Full physical keyboard support (0-9, Backspace, Enter, Escape)
  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (event) => {
      if (event.key >= '0' && event.key <= '9') {
        event.preventDefault();
        handleDigitPress(event.key);
      } else if (event.key === 'Backspace') {
        event.preventDefault();
        handleBackspace();
      } else if (event.key === 'Enter') {
        event.preventDefault();
        handleConfirm();
      } else if (event.key === 'Escape') {
        event.preventDefault();
        if (typeof onClose === 'function') {
          onClose();
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, handleDigitPress, handleBackspace, handleConfirm, onClose]);

  if (!isOpen) return null;

  const pinBoxPositions = [
    { idx: 0, left: '16.76%' },
    { idx: 1, left: '34.50%' },
    { idx: 2, left: '52.24%' },
    { idx: 3, left: '69.79%' },
  ];

  const keypadButtons = [
    { digit: '1', left: '14.62%', top: '49.31%' },
    { digit: '2', left: '39.38%', top: '49.31%' },
    { digit: '3', left: '63.94%', top: '49.31%' },
    { digit: '4', left: '14.62%', top: '59.72%' },
    { digit: '5', left: '39.38%', top: '59.72%' },
    { digit: '6', left: '63.94%', top: '59.72%' },
    { digit: '7', left: '14.62%', top: '70.49%' },
    { digit: '8', left: '39.38%', top: '70.49%' },
    { digit: '9', left: '63.94%', top: '70.49%' },
    { digit: '0', left: '39.38%', top: '81.25%' },
  ];

  return (
    <div
      className="piko-pin-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="piko-pin-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && typeof onClose === 'function') {
          onClose();
        }
      }}
    >
      {/* Blurred Live Parent Dashboard Background Preview (Never stretched on 16:9 or 4:3!) */}
      <div className="piko-pin-bg-preview" aria-hidden="true">
        <ParentDashboard
          completedLevels={[]}
          settings={{ soundOn: false }}
          isBackgroundPreview={true}
        />
      </div>

      {/* Main White PIN Card using exact original Figma artwork (media_1794877003073_73acd4ea.jpg) */}
      <div
        className={`piko-pin-modal-card ${
          error ? 'piko-pin-modal-card--error' : ''
        }`}
        data-testid="parent-pin-modal"
      >
        <img
          src={parentAccessCardArt}
          alt=""
          className="piko-pin-modal-card__art"
          draggable={false}
        />

        {/* Accessible headings for screen readers & tests */}
        <h2 id="piko-pin-modal-title" className="piko-pin-sr-only">
          Parent Access
        </h2>
        <p className="piko-pin-sr-only">Enter your 4-digit PIN to continue.</p>

        {/* Top-Left Blue Back Arrow Hit Target */}
        <button
          type="button"
          className="piko-pin-hit-close"
          onClick={() => {
            playSound('click', soundOn);
            if (typeof onClose === 'function') onClose();
          }}
          aria-label="Cancel and close Parent Access"
          data-testid="pin-modal-cancel-btn"
        />

        {/* Four PIN Indicator Boxes overlaid at exact Figma coordinates */}
        <div
          className="piko-pin-modal__dots-layer"
          role="group"
          aria-label={`PIN entry: ${pin.length} of 4 digits entered`}
          data-testid="pin-indicator-dots"
        >
          {pinBoxPositions.map(({ idx, left }) => {
            const isFilled = idx < pin.length;
            return (
              <div
                key={idx}
                style={{ left }}
                className={[
                  'piko-pin-dot-box',
                  isFilled ? 'piko-pin-dot-box--filled' : '',
                  error ? 'piko-pin-dot-box--error' : '',
                  unlockedSuccess ? 'piko-pin-dot-box--success' : '',
                ]
                  .filter(Boolean)
                  .join(' ')}
                data-testid={`pin-dot-${idx}`}
                data-filled={isFilled ? 'true' : 'false'}
              >
                <span className="piko-pin-dot-circle" />
              </div>
            );
          })}
        </div>

        {/* Error Feedback Banner */}
        {error && (
          <p
            className="piko-pin-modal__error"
            role="alert"
            data-testid="pin-error-message"
          >
            Incorrect PIN. Please try again.
          </p>
        )}

        {/* Numeric Keypad Hit Targets (1-9, 0, Pentagon Backspace) at exact Figma coordinates */}
        <div
          className="piko-pin-keypad-layer"
          role="group"
          aria-label="Numeric keypad"
        >
          {keypadButtons.map(({ digit, left, top }) => (
            <button
              key={digit}
              type="button"
              className="piko-pin-hit-key"
              style={{ left, top }}
              onClick={() => handleDigitPress(digit)}
              data-testid={`pin-key-${digit}`}
              aria-label={`Digit ${digit}`}
            >
              <span className="piko-pin-sr-only">{digit}</span>
            </button>
          ))}

          {/* Hidden Cancel button for keyboard/test access */}
          <button
            type="button"
            className="piko-pin-sr-only"
            onClick={() => {
              playSound('click', soundOn);
              if (typeof onClose === 'function') onClose();
            }}
            data-testid="pin-key-cancel"
            tabIndex={-1}
          >
            Cancel
          </button>

          {/* Backspace [x] Hit Target */}
          <button
            type="button"
            className="piko-pin-hit-key piko-pin-hit-key--backspace"
            style={{ left: '63.94%', top: '81.25%' }}
            onClick={handleBackspace}
            data-testid="pin-key-backspace"
            aria-label="Backspace"
          />
        </div>

        {/* Hidden submit button for Enter key / programmatic submit */}
        <button
          type="button"
          className="piko-pin-sr-only"
          onClick={handleConfirm}
          data-testid="pin-modal-submit-btn"
          tabIndex={-1}
        >
          Continue
        </button>

        {/* Forgot PIN Hit Target */}
        <button
          type="button"
          className="piko-pin-hit-forgot"
          onClick={() => setShowForgotInfo((prev) => !prev)}
          data-testid="pin-forgot-btn"
        >
          <span className="piko-pin-sr-only">Forgot PIN?</span>
        </button>

        {showForgotInfo && (
          <p className="piko-pin-modal__forgot-note" role="note">
            Parent Access uses a local client-side parental gate for this demo
            build (default PIN: 1234).
          </p>
        )}
      </div>
    </div>
  );
};

export default ParentPinModal;
