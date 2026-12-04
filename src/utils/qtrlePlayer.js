/**
 * qtrlePlayer.js
 * Lightweight, zero-dependency QuickTime Animation RLE (32-bit ARGB "rle ")
 * decoder & progressive frame streamer for original designer .mov character videos.
 *
 * Plays the exact original .mov files directly on an HTML5 <canvas> with full
 * alpha transparency, preserving native resolution (e.g. 580x1080) and framerate (24fps).
 */

const CONTAINER_ATOMS = new Set(['moov', 'trak', 'mdia', 'minf', 'stbl']);
const HEADER_PROBE_BYTES = 32768; // moov sits at bytes 32..8153 in fast-start MOV files
const CHUNK_TARGET_BYTES = 4 * 1024 * 1024; // ~4 MB per progressive Range batch

// Bounded in-memory cache of parsed MOV metadata + fetched frame chunks per URL
// so looping and re-entering the same level is instant without duplicate downloads.
const movCache = new Map();

function readFourCC(view, offset) {
  return String.fromCharCode(
    view.getUint8(offset),
    view.getUint8(offset + 1),
    view.getUint8(offset + 2),
    view.getUint8(offset + 3)
  );
}

function readUInt64(view, offset) {
  const hi = view.getUint32(offset, false);
  const lo = view.getUint32(offset + 4, false);
  return hi * 4294967296 + lo;
}

/**
 * Parses the video track metadata and sample table from a MOV buffer containing the moov atom.
 */
export function parseMovHeader(buffer) {
  const view = new DataView(buffer);
  const totalLen = buffer.byteLength;
  let videoTrack = null;

  function parseTrackAtoms(start, end, track) {
    let pos = start;
    while (pos + 8 <= end) {
      let size = view.getUint32(pos, false);
      const type = readFourCC(view, pos + 4);
      let hdrLen = 8;
      if (size === 1) {
        if (pos + 16 > end) break;
        size = readUInt64(view, pos + 8);
        hdrLen = 16;
      } else if (size === 0) {
        size = end - pos;
      }
      if (size < hdrLen || pos + size > end) break;

      const bodyStart = pos + hdrLen;
      const bodyEnd = pos + size;

      if (CONTAINER_ATOMS.has(type)) {
        parseTrackAtoms(bodyStart, bodyEnd, track);
      } else if (type === 'hdlr' && !track.hdlr && bodyStart + 12 <= bodyEnd) {
        track.hdlr = readFourCC(view, bodyStart + 8);
      } else if (type === 'mdhd' && bodyStart + 24 <= bodyEnd) {
        const version = view.getUint8(bodyStart);
        if (version === 1 && bodyStart + 32 <= bodyEnd) {
          track.timescale = view.getUint32(bodyStart + 20, false);
          track.duration = readUInt64(view, bodyStart + 24);
        } else {
          track.timescale = view.getUint32(bodyStart + 12, false);
          track.duration = view.getUint32(bodyStart + 16, false);
        }
      } else if (type === 'stsd' && bodyStart + 92 <= bodyEnd) {
        track.codec = readFourCC(view, bodyStart + 12);
        track.width = view.getUint16(bodyStart + 40, false);
        track.height = view.getUint16(bodyStart + 42, false);
        track.depth = view.getUint16(bodyStart + 90, false);
      } else if (type === 'stts' && bodyStart + 16 <= bodyEnd) {
        const entryCount = view.getUint32(bodyStart + 4, false);
        if (entryCount > 0) {
          track.sampleDelta = view.getUint32(bodyStart + 12, false);
        }
      } else if (type === 'stsz' && bodyStart + 12 <= bodyEnd) {
        const defaultSize = view.getUint32(bodyStart + 4, false);
        const count = view.getUint32(bodyStart + 8, false);
        const sizes = new Uint32Array(count);
        if (defaultSize > 0) {
          sizes.fill(defaultSize);
        } else {
          for (let i = 0; i < count; i += 1) {
            const p = bodyStart + 12 + i * 4;
            if (p + 4 > bodyEnd) break;
            sizes[i] = view.getUint32(p, false);
          }
        }
        track.sampleSizes = sizes;
      } else if (type === 'stsc' && bodyStart + 8 <= bodyEnd) {
        const count = view.getUint32(bodyStart + 4, false);
        const entries = [];
        for (let i = 0; i < count; i += 1) {
          const p = bodyStart + 8 + i * 12;
          if (p + 12 > bodyEnd) break;
          entries.push({
            firstChunk: view.getUint32(p, false),
            samplesPerChunk: view.getUint32(p + 4, false),
          });
        }
        track.stsc = entries;
      } else if (type === 'stco' && bodyStart + 8 <= bodyEnd) {
        const count = view.getUint32(bodyStart + 4, false);
        const offsets = new Float64Array(count);
        for (let i = 0; i < count; i += 1) {
          const p = bodyStart + 8 + i * 4;
          if (p + 4 > bodyEnd) break;
          offsets[i] = view.getUint32(p, false);
        }
        track.chunkOffsets = offsets;
      } else if (type === 'co64' && bodyStart + 8 <= bodyEnd) {
        const count = view.getUint32(bodyStart + 4, false);
        const offsets = new Float64Array(count);
        for (let i = 0; i < count; i += 1) {
          const p = bodyStart + 8 + i * 8;
          if (p + 8 > bodyEnd) break;
          offsets[i] = readUInt64(view, p);
        }
        track.chunkOffsets = offsets;
      }

      pos += size;
    }
  }

  function walkTop(start, end) {
    let pos = start;
    while (pos + 8 <= end) {
      let size = view.getUint32(pos, false);
      const type = readFourCC(view, pos + 4);
      let hdrLen = 8;
      if (size === 1) {
        if (pos + 16 > end) break;
        size = readUInt64(view, pos + 8);
        hdrLen = 16;
      } else if (size === 0) {
        size = end - pos;
      }
      if (size < hdrLen || pos + size > end) break;

      if (type === 'trak') {
        const track = {};
        parseTrackAtoms(pos + hdrLen, pos + size, track);
        if (track.hdlr === 'vide') {
          videoTrack = track;
        }
      } else if (type === 'moov') {
        walkTop(pos + hdrLen, pos + size);
      }

      pos += size;
    }
  }

  walkTop(0, totalLen);

  if (
    !videoTrack ||
    !videoTrack.sampleSizes ||
    !videoTrack.chunkOffsets ||
    !videoTrack.stsc ||
    videoTrack.stsc.length === 0
  ) {
    throw new Error('Could not parse video track metadata from MOV header');
  }

  const count = videoTrack.sampleSizes.length;
  const sampleOffsets = new Float64Array(count);
  const stsc = videoTrack.stsc;
  let sampleIdx = 0;

  for (let ci = 0; ci < videoTrack.chunkOffsets.length && sampleIdx < count; ci += 1) {
    const chunkNum = ci + 1;
    let samplesPerChunk = stsc[0].samplesPerChunk;
    for (let si = 0; si < stsc.length; si += 1) {
      if (chunkNum >= stsc[si].firstChunk) {
        samplesPerChunk = stsc[si].samplesPerChunk;
      } else {
        break;
      }
    }
    let offset = videoTrack.chunkOffsets[ci];
    for (let k = 0; k < samplesPerChunk && sampleIdx < count; k += 1) {
      sampleOffsets[sampleIdx] = offset;
      offset += videoTrack.sampleSizes[sampleIdx];
      sampleIdx += 1;
    }
  }

  const fps =
    videoTrack.timescale && videoTrack.sampleDelta
      ? videoTrack.timescale / videoTrack.sampleDelta
      : 24;

  return {
    codec: videoTrack.codec || 'rle ',
    width: videoTrack.width || 580,
    height: videoTrack.height || 1080,
    depth: videoTrack.depth || 32,
    fps,
    frameCount: count,
    sampleOffsets,
    sampleSizes: videoTrack.sampleSizes,
  };
}

// Clean up faint semi-transparent export haze (alpha <= 12, e.g. subtle AE matte noise in saeed.mov)
const ALPHA_NOISE_THRESHOLD = 12;

/**
 * Decodes a single 32-bit ARGB QuickTime Animation RLE ("rle ") frame in-place
 * onto an RGBA Uint8ClampedArray (ImageData.data).
 */
export function decodeQtrle32Frame(frameBytes, rgbaOut, width, height) {
  const len = frameBytes.length;
  if (len < 6) return;

  let p = 4; // skip 4-byte chunk size
  const flags = (frameBytes[p] << 8) | frameBytes[p + 1];
  p += 2;

  let startLine = 0;
  let lines = height;
  if (flags & 0x0008) {
    if (p + 8 > len) return;
    startLine = (frameBytes[p] << 8) | frameBytes[p + 1];
    lines = (frameBytes[p + 4] << 8) | frameBytes[p + 5];
    p += 8;
  }

  let y = startLine;
  for (let li = 0; li < lines; li += 1) {
    if (p >= len || y >= height) break;
    const skip = frameBytes[p];
    p += 1;
    if (skip === 0) break;

    let x = skip - 1;
    const rowBase = y * width * 4;

    while (p < len) {
      let rle = frameBytes[p];
      p += 1;
      if (rle > 127) rle -= 256; // signed int8

      if (rle === -1) {
        break;
      }
      if (rle === 0) {
        if (p >= len) break;
        const skip2 = frameBytes[p];
        p += 1;
        x += skip2 - 1;
      } else if (rle < 0) {
        if (p + 4 > len) break;
        const cnt = -rle;
        const rawA = frameBytes[p];
        const isNoise = rawA <= ALPHA_NOISE_THRESHOLD;
        const a = isNoise ? 0 : rawA;
        const r = isNoise ? 0 : frameBytes[p + 1];
        const g = isNoise ? 0 : frameBytes[p + 2];
        const b = isNoise ? 0 : frameBytes[p + 3];
        p += 4;
        const endX = x + cnt < width ? x + cnt : width;
        let outIdx = rowBase + x * 4;
        for (let px = x; px < endX; px += 1) {
          rgbaOut[outIdx] = r;
          rgbaOut[outIdx + 1] = g;
          rgbaOut[outIdx + 2] = b;
          rgbaOut[outIdx + 3] = a;
          outIdx += 4;
        }
        x += cnt;
      } else {
        const cnt = rle;
        if (p + cnt * 4 > len) break;
        const endX = x + cnt < width ? x + cnt : width;
        let outIdx = rowBase + x * 4;
        let inIdx = p;
        for (let px = x; px < endX; px += 1) {
          const rawA = frameBytes[inIdx];
          if (rawA <= ALPHA_NOISE_THRESHOLD) {
            rgbaOut[outIdx] = 0;
            rgbaOut[outIdx + 1] = 0;
            rgbaOut[outIdx + 2] = 0;
            rgbaOut[outIdx + 3] = 0;
          } else {
            rgbaOut[outIdx] = frameBytes[inIdx + 1];
            rgbaOut[outIdx + 1] = frameBytes[inIdx + 2];
            rgbaOut[outIdx + 2] = frameBytes[inIdx + 3];
            rgbaOut[outIdx + 3] = rawA;
          }
          outIdx += 4;
          inIdx += 4;
        }
        p += cnt * 4;
        x += cnt;
      }
    }
    y += 1;
  }
}

/**
 * Loads MOV metadata and progressively fetches frames into a cached entry.
 * Returns a cache entry whose `frames` array is populated as chunks arrive.
 */
async function loadMovStream(src, signal) {
  let entry = movCache.get(src);
  if (entry && entry.meta && entry.complete) {
    return entry;
  }

  let meta = entry?.meta || null;

  if (!meta) {
    // Probe the beginning of the file to read the fast-start moov atom
    const probeRes = await fetch(src, {
      headers: { Range: `bytes=0-${HEADER_PROBE_BYTES - 1}` },
      signal,
    });

    if (!probeRes.ok && probeRes.status !== 206) {
      throw new Error(`Failed to fetch MOV file (${probeRes.status})`);
    }

    const probeBuf = await probeRes.arrayBuffer();
    meta = parseMovHeader(probeBuf);

    if (meta.codec !== 'rle ') {
      throw new Error(`Unsupported MOV codec "${meta.codec}" for QTRLE decoder`);
    }

    entry = {
      meta,
      frames: new Array(meta.frameCount).fill(null),
      loadedCount: 0,
      complete: false,
      fetching: false,
      lastError: null,
    };
    movCache.set(src, entry);

    // If the server returned the full file (HTTP 200 instead of 206 Partial Content), slice all frames now
    if (probeRes.status === 200 && probeBuf.byteLength > HEADER_PROBE_BYTES) {
      const fullBytes = new Uint8Array(probeBuf);
      for (let i = 0; i < meta.frameCount; i += 1) {
        const start = meta.sampleOffsets[i];
        const end = start + meta.sampleSizes[i];
        if (end <= fullBytes.byteLength) {
          entry.frames[i] = fullBytes.subarray(start, end);
        }
      }
      entry.loadedCount = meta.frameCount;
      entry.complete = true;
      return entry;
    }
  } else {
    entry.lastError = null;
  }

  // Kick off background progressive Range fetching (non-blocking once first batch loads)
  if (!entry.fetching && !entry.complete) {
    entry.fetching = true;
    const fetchRemaining = async () => {
      try {
        let i = 0;
        while (i < meta.frameCount) {
          if (signal && signal.aborted) {
            entry.fetching = false;
            return;
          }
          if (entry.frames[i]) {
            i += 1;
            continue;
          }
          const batchStartIdx = i;
          const rangeStart = meta.sampleOffsets[batchStartIdx];
          let rangeEnd = rangeStart + meta.sampleSizes[batchStartIdx] - 1;
          let batchEndIdx = batchStartIdx;

          // Group contiguous frames up to ~4 MB (first batch smaller ~1.2 MB for instant start)
          const targetBytes = batchStartIdx === 0 ? 1200000 : CHUNK_TARGET_BYTES;
          while (batchEndIdx + 1 < meta.frameCount) {
            const nextIdx = batchEndIdx + 1;
            if (entry.frames[nextIdx]) break;
            const nextOffset = meta.sampleOffsets[nextIdx];
            const nextEnd = nextOffset + meta.sampleSizes[nextIdx] - 1;
            if (nextOffset !== rangeEnd + 1) break;
            if (nextEnd - rangeStart + 1 > targetBytes && batchEndIdx >= batchStartIdx) {
              break;
            }
            rangeEnd = nextEnd;
            batchEndIdx = nextIdx;
          }

          const res = await fetch(src, {
            headers: { Range: `bytes=${rangeStart}-${rangeEnd}` },
            signal,
          });
          if (!res.ok && res.status !== 206) {
            throw new Error(`MOV chunk fetch failed (${res.status})`);
          }
          const chunkBuf = await res.arrayBuffer();
          const chunkBytes = new Uint8Array(chunkBuf);
          const baseOffset = res.status === 206 ? rangeStart : 0;

          for (let fi = batchStartIdx; fi <= batchEndIdx; fi += 1) {
            const relStart = meta.sampleOffsets[fi] - baseOffset;
            const relEnd = relStart + meta.sampleSizes[fi];
            if (relStart >= 0 && relEnd <= chunkBytes.byteLength) {
              entry.frames[fi] = chunkBytes.subarray(relStart, relEnd);
              entry.loadedCount += 1;
            }
          }

          // If server unexpectedly returned the entire file on HTTP 200, slice everything at once
          if (res.status === 200) {
            for (let fi = 0; fi < meta.frameCount; fi += 1) {
              if (!entry.frames[fi]) {
                const s = meta.sampleOffsets[fi];
                const e = s + meta.sampleSizes[fi];
                if (e <= chunkBytes.byteLength) {
                  entry.frames[fi] = chunkBytes.subarray(s, e);
                  entry.loadedCount += 1;
                }
              }
            }
            entry.complete = true;
            entry.fetching = false;
            return;
          }

          i = batchEndIdx + 1;
        }
        entry.complete = true;
      } catch (err) {
        if (err && err.name !== 'AbortError') {
          entry.lastError = err;
        }
      } finally {
        entry.fetching = false;
      }
    };

    entry.loadPromise = fetchRemaining();
  }

  // Wait briefly until at least frame 0 is ready
  const waitStart = Date.now();
  while (!entry.frames[0] && Date.now() - waitStart < 15000) {
    if (signal && signal.aborted) {
      throw Object.assign(new Error('Aborted'), { name: 'AbortError' });
    }
    if (entry.lastError) {
      throw entry.lastError;
    }
    await new Promise((r) => setTimeout(r, 25));
  }

  return entry;
}

/**
 * Controller that renders a QuickTime RLE .mov file onto a <canvas> in a smooth loop.
 */
export class QtrleMovPlayer {
  constructor(canvas, src, { onFirstFrame, onError } = {}) {
    this.canvas = canvas;
    this.src = src;
    this.onFirstFrame = onFirstFrame;
    this.onError = onError;
    this.rafId = null;
    this.abortController = null;
    this.isDestroyed = false;
    this.isPlaying = false;
    this.entry = null;
    this.ctx = null;
    this.imageData = null;
    this.currentFrame = -1;
    this.lastFrameTime = 0;
    this.firstFrameReported = false;
  }

  async start() {
    if (this.isDestroyed) return;
    this.stop();
    this.isPlaying = true;
    this.abortController = new AbortController();

    try {
      const entry = await loadMovStream(this.src, this.abortController.signal);
      if (this.isDestroyed || !this.isPlaying) return;

      this.entry = entry;
      const { width, height } = entry.meta;
      if (this.canvas.width !== width || this.canvas.height !== height) {
        this.canvas.width = width;
        this.canvas.height = height;
      }

      this.ctx = this.canvas.getContext('2d');
      if (!this.ctx) {
        throw new Error('2D canvas context unavailable');
      }

      this.imageData = this.ctx.createImageData(width, height);
      this.currentFrame = -1;
      this.lastFrameTime = 0;

      // Render frame 0 immediately
      this.renderNextFrame(performance.now());
      this.scheduleLoop();
    } catch (err) {
      if (err && err.name === 'AbortError') return;
      if (!this.isDestroyed && typeof this.onError === 'function') {
        this.onError(err);
      }
    }
  }

  scheduleLoop() {
    if (this.isDestroyed || !this.isPlaying) return;
    this.rafId = window.requestAnimationFrame((now) => {
      if (this.isDestroyed || !this.isPlaying) return;
      const fps = this.entry?.meta?.fps || 24;
      const frameInterval = 1000 / fps;
      if (!this.lastFrameTime || now - this.lastFrameTime >= frameInterval) {
        this.renderNextFrame(now);
      }
      this.scheduleLoop();
    });
  }

  renderNextFrame(now) {
    if (!this.entry || !this.ctx || !this.imageData) return;
    const { frameCount, width, height } = this.entry.meta;
    const nextIdx = (this.currentFrame + 1) % frameCount;
    const frameBytes = this.entry.frames[nextIdx];

    // If next frame hasn't finished streaming yet, hold the current frame cleanly without skipping
    if (!frameBytes) return;

    // Clear RGBA buffer on loop restart (frame 0) to guarantee a crisp loop with zero stale pixels
    if (nextIdx === 0) {
      this.imageData.data.fill(0);
    }

    decodeQtrle32Frame(frameBytes, this.imageData.data, width, height);
    this.ctx.putImageData(this.imageData, 0, 0);

    this.currentFrame = nextIdx;
    this.lastFrameTime = now;

    if (!this.firstFrameReported) {
      this.firstFrameReported = true;
      if (typeof this.onFirstFrame === 'function') {
        this.onFirstFrame();
      }
    }
  }

  stop() {
    this.isPlaying = false;
    if (this.rafId !== null) {
      window.cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    if (this.abortController) {
      this.abortController.abort();
      this.abortController = null;
    }
  }

  destroy() {
    this.isDestroyed = true;
    this.stop();
    this.ctx = null;
    this.imageData = null;
    this.entry = null;
  }
}
