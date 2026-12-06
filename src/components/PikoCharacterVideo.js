import React, { useEffect, useRef, useState } from 'react';
import { QtrleMovPlayer } from '../utils/qtrlePlayer';

/**
 * PikoCharacterVideo
 * Plays the designer-supplied Happy Piko (Level 1) and Sad Piko (Level 2) character videos
 * beside the live camera during gameplay, preserving original proportions and looping smoothly.
 *
 * - For QuickTime Animation RLE (.mov) files with alpha transparency (saeed.mov / hazeen.mov),
 *   renders the exact original .mov file directly onto a crisp proportional <canvas>.
 * - For standard HTML5 video formats (.mp4/.webm), uses a muted looping <video> element.
 * - Shows the fallback artwork seamlessly until the first video frame is ready or if playback errors.
 * - Automatically stops playback and cleans up resources when leaving gameplay.
 */
const PikoCharacterVideo = ({
  videoSrc,
  webpSrc,
  fallbackSrc,
  fallbackAlt,
  isActive = true,
  className = '',
  testId = 'gameplay-character-video',
}) => {
  const canvasRef = useRef(null);
  const videoRef = useRef(null);
  const webpImgRef = useRef(null);
  const playerRef = useRef(null);
  const prevSourceKeyRef = useRef(`${videoSrc || ''}|${webpSrc || ''}`);
  const [isVideoReady, setIsVideoReady] = useState(false);
  const [hasError, setHasError] = useState(false);
  const [webpFailed, setWebpFailed] = useState(false);

  const isTestEnv =
    typeof process !== 'undefined' && process.env && process.env.NODE_ENV === 'test';
  const useAnimatedWebp = Boolean(webpSrc && !webpFailed && !isTestEnv);
  const isMovSource =
    !useAnimatedWebp && typeof videoSrc === 'string' && /\.mov(\?.*)?$/i.test(videoSrc);

  // Only reset ready/error state when the actual source changes (never wipe cached initial mount!)
  useEffect(() => {
    const nextKey = `${videoSrc || ''}|${webpSrc || ''}`;
    if (prevSourceKeyRef.current !== nextKey) {
      prevSourceKeyRef.current = nextKey;
      setIsVideoReady(false);
      setHasError(false);
      setWebpFailed(false);
    }
  }, [videoSrc, webpSrc]);

  // If animated WebP is already cached in browser memory, reveal it immediately (Safari/Chrome skip onLoad on cached imgs)
  useEffect(() => {
    if (!useAnimatedWebp || !isActive) return;
    const img = webpImgRef.current;
    if (img && img.complete && img.naturalWidth > 0) {
      setIsVideoReady(true);
    }
  }, [useAnimatedWebp, isActive, webpSrc]);

  // QuickTime RLE (.mov) canvas player lifecycle (only used as fallback if animated WebP is unavailable)
  useEffect(() => {
    if (!isMovSource || !videoSrc || !isActive || isTestEnv) {
      if (playerRef.current) {
        playerRef.current.destroy();
        playerRef.current = null;
      }
      return undefined;
    }

    const canvas = canvasRef.current;
    if (!canvas) return undefined;

    let cancelled = false;
    const player = new QtrleMovPlayer(canvas, videoSrc, {
      onFirstFrame: () => {
        if (!cancelled) {
          setIsVideoReady(true);
        }
      },
      onError: () => {
        if (!cancelled) {
          setHasError(true);
        }
      },
    });

    playerRef.current = player;
    player.start();

    return () => {
      cancelled = true;
      player.destroy();
      if (playerRef.current === player) {
        playerRef.current = null;
      }
    };
  }, [videoSrc, isActive, isMovSource, isTestEnv]);

  // Standard HTML5 <video> lifecycle (for .mp4 / .webm sources if ever supplied)
  useEffect(() => {
    if (isMovSource || !videoSrc || isTestEnv) return undefined;
    const video = videoRef.current;
    if (!video) return undefined;

    if (isActive) {
      const playPromise = video.play();
      if (playPromise && typeof playPromise.catch === 'function') {
        playPromise.catch(() => {
          // Respect browser autoplay restrictions cleanly
        });
      }
    } else {
      try {
        video.pause();
      } catch (err) {
        // Ignore pause errors
      }
    }

    return () => {
      try {
        video.pause();
      } catch (err) {
        // Ignore cleanup errors
      }
    };
  }, [videoSrc, isActive, isMovSource, isTestEnv]);

  return (
    <>
      {/* Fallback / poster artwork (immediately visible until first frame renders, or if video fails) */}
      <img
        src={fallbackSrc}
        alt={fallbackAlt}
        className={`piko-character-artwork-img${
          isVideoReady && !hasError ? ' piko-character-artwork-img--hidden' : ''
        }`}
        data-testid="gameplay-selected-character-img"
        draggable={false}
      />

      {/* Hardware-accelerated Animated WebP character loop (instant on iPad Safari & Desktop, full alpha!) */}
      {useAnimatedWebp && isActive && (
        <img
          ref={webpImgRef}
          key={webpSrc}
          src={webpSrc}
          alt={fallbackAlt}
          data-testid={testId}
          data-video-src={videoSrc || webpSrc}
          className={`piko-character-video ${className}${
            isVideoReady ? ' piko-character-video--ready' : ''
          }`}
          draggable={false}
          onLoad={() => setIsVideoReady(true)}
          onError={() => {
            setWebpFailed(true);
            setIsVideoReady(false);
          }}
        />
      )}

      {/* Character video layer (fallback if animated WebP unavailable) */}
      {!useAnimatedWebp && videoSrc && !hasError && !isTestEnv && isMovSource && (
        <canvas
          ref={canvasRef}
          aria-label={fallbackAlt}
          role="img"
          data-testid={testId}
          data-video-src={videoSrc}
          className={`piko-character-video piko-character-video--canvas ${className}${
            isVideoReady ? ' piko-character-video--ready' : ''
          }`}
        />
      )}

      {!useAnimatedWebp && videoSrc && !hasError && !isTestEnv && !isMovSource && (
        <video
          ref={videoRef}
          src={videoSrc}
          aria-label={fallbackAlt}
          data-testid={testId}
          data-video-src={videoSrc}
          className={`piko-character-video ${className}${
            isVideoReady ? ' piko-character-video--ready' : ''
          }`}
          autoPlay={isActive}
          loop
          muted
          playsInline
          onLoadedData={() => setIsVideoReady(true)}
          onError={() => setHasError(true)}
        />
      )}
    </>
  );
};

export default PikoCharacterVideo;
