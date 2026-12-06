import React, { useRef, useEffect, useState, useCallback } from 'react';
import * as faceapi from 'face-api.js';
import { areFaceModelsLoaded } from '../utils/preloader';
import meter100Art from '../assets/gameplay/meter-100.png';
import './CameraView.css';

// Map face-api expressions to our target emotions
export const EXPRESSION_MAP = {
  happy: 'happy',
  sad: 'sad',
  neutral: 'neutral',
  angry: 'angry',
  surprised: 'surprised',
  fearful: 'scared',
  disgusted: 'angry', // map disgusted to angry (close enough for kids)
};

const CameraView = ({
  targetEmotion,
  onEmotionDetected,
  onSuccess,
  onReady,
  onFeedbackChange,
  loading,
  hideVideo,
  activeDetection = true,
  showVerticalMeter = true,
  countdownOverlay = null,
}) => {
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const detectionLoopRef = useRef(null);
  const isMountedRef = useRef(true);

  const [modelsLoaded, setModelsLoaded] = useState(() => areFaceModelsLoaded());
  const [cameraReady, setCameraReady] = useState(false);
  const [cameraError, setCameraError] = useState(null);
  const [cameraErrorMessage, setCameraErrorMessage] = useState('');
  const [retryCount, setRetryCount] = useState(0);

  const [detectedEmotion, setDetectedEmotion] = useState(null);
  const [confidence, setConfidence] = useState(0);
  const [matchProgress, setMatchProgress] = useState(0); // 0-100, how long they've held the right face
  const [feedbackStatus, setFeedbackStatus] = useState('prompt'); // 'prompt' | 'retry' | 'encouragement' | 'success'

  const matchCountRef = useRef(0);
  const mismatchStreakRef = useRef(0);
  const successTriggeredRef = useRef(false);
  const activeDetectionRef = useRef(activeDetection);
  const isDetectingRef = useRef(false);
  const liveWarmupDoneRef = useRef(false);
  const lastReportedStatusRef = useRef('');

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      if (detectionLoopRef.current) {
        clearInterval(detectionLoopRef.current);
        detectionLoopRef.current = null;
      }
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((track) => track.stop());
        streamRef.current = null;
      }
    };
  }, []);

  // Reset progress when target emotion changes
  useEffect(() => {
    matchCountRef.current = 0;
    mismatchStreakRef.current = 0;
    successTriggeredRef.current = false;
    setMatchProgress(0);
    setDetectedEmotion(null);
    setConfidence(0);
    setFeedbackStatus('prompt');
  }, [targetEmotion]);

  // Sync prop to ref for zero-latency access in the detection loop (starts immediately at 0ms when countdown ends!)
  useEffect(() => {
    activeDetectionRef.current = activeDetection;
  }, [activeDetection]);

  // Silently warm up BOTH models on the live webcam video texture DURING the 3-2-1 countdown
  // so the exact millisecond countdown ends, detection runs hot with ZERO lag!
  useEffect(() => {
    if (
      activeDetection ||
      !cameraReady ||
      !modelsLoaded ||
      cameraError ||
      liveWarmupDoneRef.current ||
      !videoRef.current
    ) {
      return;
    }
    if (typeof process !== 'undefined' && process.env && process.env.NODE_ENV === 'test') {
      return;
    }

    let cancelled = false;
    const warmOnLiveVideo = async () => {
      const video = videoRef.current;
      if (!video || video.readyState < 2 || isDetectingRef.current) return;
      liveWarmupDoneRef.current = true;
      isDetectingRef.current = true;
      try {
        const res = await faceapi
          .detectSingleFace(
            video,
            new faceapi.TinyFaceDetectorOptions({ inputSize: 224, scoreThreshold: 0.2 })
          )
          .withFaceExpressions();
        if (!res && !cancelled && typeof faceapi.nets.faceExpressionNet.predict === 'function') {
          await faceapi.nets.faceExpressionNet.predict(video);
        }
      } catch (err) {
        // Ignore warmup errors
      } finally {
        isDetectingRef.current = false;
      }
    };

    // Run once ~450ms into the 3-2-1 countdown (plenty of time before 3.4s countdown ends!)
    const t = setTimeout(warmOnLiveVideo, 450);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [activeDetection, cameraReady, modelsLoaded, cameraError]);

  // Notify parent ONLY when feedbackStatus or cameraError changes (prevents re-rendering ActivityScreen on every frame!)
  useEffect(() => {
    const statusKey = `${feedbackStatus}:${cameraError || ''}`;
    if (lastReportedStatusRef.current === statusKey) return;
    lastReportedStatusRef.current = statusKey;
    if (typeof onFeedbackChange === 'function') {
      onFeedbackChange({
        status: feedbackStatus,
        matchProgress: feedbackStatus === 'success' ? 100 : matchProgress,
        detectedEmotion,
        confidence,
        cameraError,
      });
    }
  }, [feedbackStatus, matchProgress, detectedEmotion, confidence, cameraError, onFeedbackChange]);

  // Load face-api.js models (instant if already preloaded during Splash / Intro)
  useEffect(() => {
    let cancelled = false;
    const loadModels = async () => {
      try {
        setCameraError(null);
        setCameraErrorMessage('');
        if (areFaceModelsLoaded() && retryCount === 0) {
          if (!cancelled && isMountedRef.current) {
            setModelsLoaded(true);
          }
          return;
        }
        const MODEL_URL = (process.env.PUBLIC_URL || '') + '/models';
        await Promise.all([
          faceapi.nets.tinyFaceDetector.loadFromUri(MODEL_URL),
          faceapi.nets.faceExpressionNet.loadFromUri(MODEL_URL),
        ]);
        if (!cancelled && isMountedRef.current) {
          setModelsLoaded(true);
        }
      } catch (err) {
        console.error('Error loading models:', err);
        if (!cancelled && isMountedRef.current) {
          setCameraError('model-error');
          setCameraErrorMessage(
            'Could not load the emotion recognition models. Please check your connection and try again.'
          );
        }
      }
    };
    loadModels();
    return () => {
      cancelled = true;
    };
  }, [retryCount]);

  // Initialize Camera
  useEffect(() => {
    if (!modelsLoaded) return;
    let cancelled = false;

    const stopCurrentStream = () => {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((track) => track.stop());
        streamRef.current = null;
      }
    };

    const startVideo = async () => {
      stopCurrentStream();

      if (
        typeof navigator === 'undefined' ||
        !navigator.mediaDevices ||
        typeof navigator.mediaDevices.getUserMedia !== 'function'
      ) {
        if (!cancelled && isMountedRef.current) {
          setCameraReady(false);
          setCameraError('camera-unavailable');
          setCameraErrorMessage(
            'Camera access is not available in this browser or device. Please connect a webcam to play.'
          );
        }
        return;
      }

      const requestCameraStream = async () => {
        try {
          return await navigator.mediaDevices.getUserMedia({
            video: {
              width: { ideal: 640 },
              height: { ideal: 480 },
              facingMode: 'user',
            },
          });
        } catch (firstErr) {
          const name = (firstErr && firstErr.name) || '';
          // Never auto-retry permission denial or missing hardware
          if (
            name === 'NotAllowedError' ||
            name === 'PermissionDeniedError' ||
            name === 'SecurityError' ||
            name === 'NotFoundError' ||
            name === 'DevicesNotFoundError'
          ) {
            throw firstErr;
          }
          // Wait briefly for Windows webcam driver to release any previous lock, then retry with simple { video: true }
          await new Promise((r) => setTimeout(r, 350));
          if (cancelled || !isMountedRef.current) return null;
          try {
            return await navigator.mediaDevices.getUserMedia({ video: true });
          } catch (secondErr) {
            await new Promise((r) => setTimeout(r, 600));
            if (cancelled || !isMountedRef.current) return null;
            return await navigator.mediaDevices.getUserMedia({ video: true });
          }
        }
      };

      try {
        setCameraError(null);
        setCameraErrorMessage('');
        const stream = await requestCameraStream();
        if (!stream) return;

        // If component unmounted while awaiting permission, clean up tracks immediately
        if (cancelled || !isMountedRef.current) {
          stream.getTracks().forEach((track) => track.stop());
          return;
        }

        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          const playPromise = videoRef.current.play();
          if (playPromise && typeof playPromise.catch === 'function') {
            playPromise.catch(() => {});
          }
        }
      } catch (err) {
        console.error('Error starting camera:', err);
        if (!cancelled && isMountedRef.current) {
          setCameraReady(false);
          const errName = (err && err.name) || '';
          if (
            errName === 'NotAllowedError' ||
            errName === 'PermissionDeniedError' ||
            errName === 'SecurityError'
          ) {
            setCameraError('permission-denied');
            setCameraErrorMessage(
              'Camera permission was denied. Please allow camera access in your browser settings and tap Retry Camera.'
            );
          } else if (
            errName === 'NotFoundError' ||
            errName === 'DevicesNotFoundError' ||
            errName === 'OverconstrainedError'
          ) {
            setCameraError('camera-unavailable');
            setCameraErrorMessage(
              'No camera was found on this device. Please connect a camera and tap Retry Camera.'
            );
          } else {
            setCameraError('camera-unavailable');
            setCameraErrorMessage(
              'We could not start your camera right now. Please make sure no other app is using it and tap Retry Camera.'
            );
          }
        }
      }
    };

    startVideo();

    return () => {
      cancelled = true;
      stopCurrentStream();
    };
  }, [modelsLoaded, retryCount]);

  const handleRetryCamera = () => {
    setCameraError(null);
    setCameraErrorMessage('');
    setCameraReady(false);
    setRetryCount((prev) => prev + 1);
  };

  // Real-time face detection loop (strictly non-overlapping & starts immediately at 0ms when countdown finishes!)
  const runDetection = useCallback(async () => {
    if (
      !videoRef.current ||
      !cameraReady ||
      !modelsLoaded ||
      cameraError ||
      !activeDetectionRef.current ||
      isDetectingRef.current ||
      successTriggeredRef.current ||
      !isMountedRef.current
    ) {
      return;
    }

    const video = videoRef.current;
    if (video.readyState < 2) return;
    isDetectingRef.current = true;

    try {
      const detection = await faceapi
        .detectSingleFace(
          video,
          new faceapi.TinyFaceDetectorOptions({ inputSize: 224, scoreThreshold: 0.2 })
        )
        .withFaceExpressions();

      if (!isMountedRef.current) return;

      // Report ready to parent on first successful load/detection
      if (modelsLoaded && !successTriggeredRef.current && onReady) {
        onReady();
      }

      const REQUIRED_FRAMES = 8;

      if (!detection) {
        if (activeDetectionRef.current) {
          setDetectedEmotion(null);
          matchCountRef.current = Math.max(0, matchCountRef.current - 0.5);
          const decayed = Math.max(0, (matchCountRef.current / REQUIRED_FRAMES) * 100);
          setMatchProgress(decayed);
          mismatchStreakRef.current += 1;
          if (decayed > 18) {
            setFeedbackStatus('encouragement');
          } else if (mismatchStreakRef.current >= 8) {
            setFeedbackStatus('retry');
          }
        }
        return;
      }

      if (!activeDetectionRef.current) return;

      const expressions = detection.expressions;

      // 1. Find the overall dominant expression (including neutral)
      let maxExpr = 'neutral';
      let maxConf = 0;

      // 2. Find the strongest NON-NEUTRAL expression and the target emotion's exact score
      let topNonNeutralEmotion = null;
      let topNonNeutralScore = 0;
      let targetDirectScore = 0;

      Object.entries(expressions).forEach(([expr, conf]) => {
        if (conf > maxConf) {
          maxConf = conf;
          maxExpr = expr;
        }
        const mapped = EXPRESSION_MAP[expr] || 'neutral';
        if (mapped !== 'neutral' && conf > topNonNeutralScore) {
          topNonNeutralScore = conf;
          topNonNeutralEmotion = mapped;
        }
        if (mapped === targetEmotion && conf > targetDirectScore) {
          targetDirectScore = conf;
        }
      });

      // Strict genuine match (calibrated so 'sad' fills just as smoothly as 'happy' without false triggers on neutral/smile):
      // - 'neutral': requires neutral as #1 dominant (>= 0.45)
      // - 'sad': face-api often splits sad expressions across sad + angry/fearful when eyebrows furrow,
      //   so accept genuine sad when happy is absent (< 0.12) and either sad is top non-neutral (>= 0.09) or sad >= 0.11
      // - other emotions: require targetEmotion to be the #1 strongest non-neutral expression
      const minRequiredScore =
        targetEmotion === 'neutral'
          ? 0.45
          : targetEmotion === 'happy' || targetEmotion === 'surprised'
            ? 0.32
            : targetEmotion === 'sad'
              ? 0.09
              : 0.16;

      const happyScore = expressions.happy || 0;
      const isTargetMatch =
        targetEmotion === 'neutral'
          ? EXPRESSION_MAP[maxExpr] === 'neutral' && targetDirectScore >= minRequiredScore
          : targetEmotion === 'sad'
            ? happyScore < 0.12 &&
              ((topNonNeutralEmotion === 'sad' && targetDirectScore >= minRequiredScore) ||
                targetDirectScore >= 0.11)
            : topNonNeutralEmotion === targetEmotion && targetDirectScore >= minRequiredScore;

      const mappedEmotion = isTargetMatch
        ? targetEmotion
        : EXPRESSION_MAP[maxExpr] || 'neutral';
      const effectiveConf = isTargetMatch ? targetDirectScore : maxConf;

      setDetectedEmotion((prev) => (prev === mappedEmotion ? prev : mappedEmotion));
      const roundedConf = Math.round(effectiveConf * 100);
      setConfidence((prev) => (Math.abs(prev - roundedConf) >= 5 ? roundedConf : prev));

      // Report detected emotion to parent
      if (onEmotionDetected) {
        onEmotionDetected(mappedEmotion, effectiveConf);
      }

      // Only increase bar when the genuine target expression is detected!
      if (isTargetMatch) {
        mismatchStreakRef.current = 0;
        matchCountRef.current = Math.min(REQUIRED_FRAMES, matchCountRef.current + 1);
        const progress = Math.min((matchCountRef.current / REQUIRED_FRAMES) * 100, 100);
        setMatchProgress(progress);

        if (matchCountRef.current >= REQUIRED_FRAMES && !successTriggeredRef.current) {
          successTriggeredRef.current = true;
          setMatchProgress(100);
          setFeedbackStatus('success');
          if (onSuccess) {
            onSuccess({
              detected_emotion: targetEmotion,
              confidence: Math.max(0.65, effectiveConf),
              success: true,
            });
          }
        } else {
          setFeedbackStatus('encouragement');
        }
      } else {
        // Not matching the target expression -> bar NEVER increases and decays back down
        // Use a gentler decay on subtle 'sad' expressions so micro-flickers while frowning don't wipe progress
        const decayStep = targetEmotion === 'sad' && happyScore < 0.15 ? 0.3 : 0.8;
        matchCountRef.current = Math.max(0, matchCountRef.current - decayStep);
        const nextProgress = Math.max(0, (matchCountRef.current / REQUIRED_FRAMES) * 100);
        setMatchProgress(nextProgress);
        mismatchStreakRef.current += 1;

        if (nextProgress > 18) {
          setFeedbackStatus('encouragement');
        } else if (mismatchStreakRef.current >= 6) {
          setFeedbackStatus('retry');
        }
      }
    } catch (err) {
      console.error('Detection error:', err);
    } finally {
      isDetectingRef.current = false;
    }
  }, [cameraReady, modelsLoaded, cameraError, targetEmotion, onEmotionDetected, onSuccess, onReady]);

  // Zero-latency detection loop: fires IMMEDIATELY on 0ms when countdown ends, then every 75ms!
  useEffect(() => {
    if (!cameraReady || !modelsLoaded || cameraError || !activeDetection) return;
    let cancelled = false;
    let timerId = null;

    const tick = async () => {
      if (cancelled) return;
      await runDetection();
      if (!cancelled) {
        timerId = setTimeout(tick, 75);
      }
    };

    // Start immediately without waiting an extra interval after 3-2-1 finishes
    tick();

    return () => {
      cancelled = true;
      if (timerId) clearTimeout(timerId);
    };
  }, [cameraReady, modelsLoaded, cameraError, activeDetection, runDetection]);

  // Get color for the match progress ring & vertical meter (matching Figma Wireframes 30-35)
  const getProgressColor = () => {
    if (matchProgress >= 95 || feedbackStatus === 'success') return '#68BD49';
    if (matchProgress >= 20 || feedbackStatus === 'encouragement') return '#D9B64E';
    return '#DC5F4B';
  };

  const getMeterGradient = () => {
    if (matchProgress >= 95 || feedbackStatus === 'success') {
      return 'linear-gradient(180deg, #87D269 0%, #5DB242 100%)';
    }
    if (matchProgress >= 20) {
      return 'linear-gradient(180deg, #EAD174 0%, #CC9F39 100%)';
    }
    return 'linear-gradient(180deg, #E67A68 0%, #D14E3A 100%)';
  };

  // Continuous smooth fill percentage (15% minimum up to 100% full)
  const meterFillPct =
    feedbackStatus === 'success' || matchProgress >= 98
      ? 100
      : Math.max(15, Math.round(15 + (matchProgress / 100) * 85));

  const isMeterFull = meterFillPct >= 100;

  return (
    <div className="camera-view" data-testid="piko-camera-view">
      <div className="camera-stage-row">
        <div className="camera-container">
          <div className="video-wrapper">
            <video
              ref={videoRef}
              autoPlay
              playsInline
              muted
              className={`camera-video ${cameraReady && !cameraError ? 'visible' : 'hidden'}`}
              onCanPlay={() => {
                if (isMountedRef.current) setCameraReady(true);
              }}
            />

            <div
              className="camera-overlay-border"
              style={{
                borderColor:
                  feedbackStatus === 'success' || matchProgress > 25
                    ? getProgressColor()
                    : '#8ED081',
                boxShadow: matchProgress > 0 ? `0 0 18px ${getProgressColor()}44` : 'none',
              }}
            />

            {/* Top-left "Camera On" status pill matching Video (127.5s-140s) */}
            {!cameraError && (
              <div className="camera-status-pill" aria-hidden="true">
                <span className="camera-status-pill__dot" />
                <span>Camera On</span>
              </div>
            )}

            {/* Face guide */}
            {!cameraError && (
              <div className={`camera-face-guide ${hideVideo ? 'countdown-mode' : ''}`}>
                <img
                  src="/assets/camera-guide.png"
                  alt="Face Guide"
                  className="face-guide-image"
                  style={{
                    borderColor: matchProgress > 60 ? '#4CAF50' : 'rgba(255,255,255,0.4)',
                    filter: matchProgress > 60 ? 'drop-shadow(0 0 10px #4CAF50)' : 'none',
                  }}
                />
              </div>
            )}

            {/* Detected emotion label */}
            {activeDetection && detectedEmotion && !cameraError && (
              <div
                className="detected-emotion-label"
                style={{ backgroundColor: getProgressColor() }}
                data-testid="detected-emotion-badge"
              >
                {detectedEmotion.charAt(0).toUpperCase() + detectedEmotion.slice(1)} {confidence}%
              </div>
            )}

            {/* Camera / Model Error State */}
            {cameraError && (
              <div
                className="camera-error-overlay"
                role="alert"
                data-testid="camera-error-state"
              >
                <div className="camera-error-icon" aria-hidden="true">
                  <svg viewBox="0 0 24 24" width="38" height="38" fill="none">
                    <path
                      d="M12 9v4m0 4h.01M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z"
                      stroke="#FF6B6B"
                      strokeWidth="2.2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                </div>
                <h4 className="camera-error-title">
                  {cameraError === 'permission-denied'
                    ? 'Camera Permission Needed'
                    : cameraError === 'model-error'
                      ? 'AI Model Loading Error'
                      : 'Camera Unavailable'}
                </h4>
                <p className="camera-error-message">{cameraErrorMessage}</p>
                <button
                  type="button"
                  className="camera-retry-btn"
                  onClick={handleRetryCamera}
                  data-testid="camera-retry-btn"
                >
                  Retry Camera
                </button>
              </div>
            )}

              {/* Loading / Pre-open Camera Placeholder (strictly inside .video-wrapper, never over the right thermometer!) */}
            {!cameraError && (!cameraReady || !modelsLoaded || loading) && (
              <div className="camera-loading" data-testid="camera-loading-state">
                <div className="spinner" />
                <p>{!modelsLoaded ? 'Loading AI...' : 'Starting Camera...'}</p>
              </div>
            )}

            {/* Countdown Overlay rendered strictly inside .video-wrapper (the camera square), NEVER covering .piko-vertical-meter! */}
            {countdownOverlay}
          </div>
        </div>

        {/* Vertical Emotion / Progress Thermometer Indicator — Smooth Continuous Liquid Fill + Exact Figma Full Bar at 100% */}
        {showVerticalMeter && (
          <div
            className="piko-vertical-meter"
            role="progressbar"
            aria-label="Emotion match progress"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={meterFillPct}
            data-testid="vertical-emotion-meter"
          >
            <div className="piko-vertical-meter__shell">
              {/* Smooth continuous liquid fill track with 5 segment dividers */}
              <div
                className={`piko-vertical-meter__track ${
                  isMeterFull ? 'piko-vertical-meter__track--hidden' : ''
                }`}
              >
                <div className="piko-vertical-meter__segments" aria-hidden="true">
                  <span className="piko-vertical-meter__seg-line" />
                  <span className="piko-vertical-meter__seg-line" />
                  <span className="piko-vertical-meter__seg-line" />
                  <span className="piko-vertical-meter__seg-line" />
                </div>
                <div
                  className="piko-vertical-meter__fill"
                  style={{
                    height: `${meterFillPct}%`,
                    background: getMeterGradient(),
                  }}
                />
              </div>

              {/* Percentage pill while filling (< 100%) */}
              <span
                className={`piko-vertical-meter__pct ${
                  isMeterFull ? 'piko-vertical-meter__pct--hidden' : ''
                }`}
              >
                {meterFillPct}%
              </span>

              {/* Exact Figma Full Bar PNG (media_1795218881643_9ef73ec3.png) revealed smoothly at 100%! */}
              <img
                src={meter100Art}
                alt="100% match"
                className={`piko-vertical-meter__full-art ${
                  isMeterFull ? 'piko-vertical-meter__full-art--visible' : ''
                }`}
                draggable={false}
              />
            </div>
          </div>
        )}
      </div>

      {/* Caption below the camera matching Wireframes 30 & 32 ("Great Match!") */}
      {!cameraError && (
        <div className="match-progress-container">
          <div className="match-progress-text">
            Great Match!
          </div>
        </div>
      )}
    </div>
  );
};

export default CameraView;
