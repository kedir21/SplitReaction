import { ArrayBufferTarget, Muxer } from 'mp4-muxer';
import {
  AudioTrack,
  EditorSettings,
  ExportConfig,
  ExportProgress,
  ExportResult,
  MediaClip,
} from '../types/editor';
import { renderMixedAudioOffline } from './audioEngine';
import { composeReactionFrame } from './compositor';
import { resolveOriginalTime, resolveReactionTime } from './presets';

export interface ExportJobParams {
  reactionClip: MediaClip | null;
  originalClip: MediaClip | null;
  musicTrack: AudioTrack | null;
  settings: EditorSettings;
  outputDuration: number;
  config: ExportConfig;
  signal: AbortSignal;
  onProgress: (p: ExportProgress) => void;
}

function makeOutputFilename(originalClip: MediaClip | null, ext: 'mp4' | 'webm'): string {
  const base = originalClip?.name
    ? originalClip.name.replace(/\.[^.]+$/, '').replace(/[^a-zA-Z0-9_-]+/g, '-').slice(0, 36)
    : 'reaction';
  const stamp = new Date().toISOString().slice(0, 10);
  return `splitreact-${base}-${stamp}.${ext}`;
}

export async function isWebCodecsH264Supported(width: number, height: number, fps: number): Promise<string | null> {
  if (typeof VideoEncoder === 'undefined' || typeof VideoFrame === 'undefined') return null;
  const candidates = ['avc1.640028', 'avc1.4d002a', 'avc1.42001f'];
  for (const codec of candidates) {
    try {
      const res = await VideoEncoder.isConfigSupported({
        codec,
        width,
        height,
        framerate: fps,
        bitrate: 10_000_000,
      });
      if (res.supported) return codec;
    } catch {
      // try next profile
    }
  }
  return null;
}

async function pickWebCodecsAudioCodec(): Promise<{ muxerCodec: 'aac' | 'opus'; encoderCodec: string } | null> {
  if (typeof AudioEncoder === 'undefined' || typeof AudioData === 'undefined') return null;
  const candidates: Array<{ muxerCodec: 'aac' | 'opus'; encoderCodec: string }> = [
    { muxerCodec: 'aac', encoderCodec: 'mp4a.40.2' },
    { muxerCodec: 'opus', encoderCodec: 'opus' },
  ];
  for (const c of candidates) {
    try {
      const res = await AudioEncoder.isConfigSupported({
        codec: c.encoderCodec,
        sampleRate: 48000,
        numberOfChannels: 2,
        bitrate: 192_000,
      });
      if (res.supported) return c;
    } catch {
      // continue
    }
  }
  return null;
}

function createIsolatedVideo(url: string): Promise<HTMLVideoElement> {
  return new Promise((resolve, reject) => {
    const v = document.createElement('video');
    v.preload = 'auto';
    v.muted = true;
    v.playsInline = true;
    v.crossOrigin = 'anonymous';
    const timeout = window.setTimeout(() => {
      cleanup();
      reject(new Error('Timed out loading video for export.'));
    }, 15000);
    const cleanup = () => {
      window.clearTimeout(timeout);
      v.onloadeddata = null;
      v.onerror = null;
    };
    v.onloadeddata = () => {
      cleanup();
      resolve(v);
    };
    v.onerror = () => {
      cleanup();
      reject(new Error('Failed to load video stream for export.'));
    };
    v.src = url;
    v.load();
  });
}

function seekVideoTo(video: HTMLVideoElement, targetSec: number): Promise<void> {
  const maxT = Number.isFinite(video.duration) && video.duration > 0 ? Math.max(0, video.duration - 0.02) : targetSec;
  const clamped = Math.max(0, Math.min(maxT, targetSec));
  if (Math.abs(video.currentTime - clamped) < 0.012 && video.readyState >= 2) {
    return Promise.resolve();
  }
  return new Promise((resolve) => {
    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      video.removeEventListener('seeked', finish);
      resolve();
    };
    const timer = window.setTimeout(finish, 900);
    video.addEventListener('seeked', finish, { once: true });
    video.currentTime = clamped;
  });
}

function checkAborted(signal: AbortSignal) {
  if (signal.aborted) {
    throw new DOMException('Export cancelled', 'AbortError');
  }
}

/**
 * Primary fast engine: WebCodecs (H.264 + AAC/Opus) muxed into a real MP4 via mp4-muxer.
 * Runs frame-accurately off the main preview loop with sample-accurate OfflineAudioContext mix.
 */
async function exportWithWebCodecs(
  params: ExportJobParams,
  startPerf: number
): Promise<ExportResult> {
  const { reactionClip, originalClip, musicTrack, settings, outputDuration, config, signal, onProgress } = params;
  const elapsed = () => (performance.now() - startPerf) / 1000;

  const videoCodec = await isWebCodecsH264Supported(config.width, config.height, config.fps);
  if (!videoCodec) {
    throw new Error('WebCodecs H.264 encoder not available in this browser.');
  }

  const audioSpec = await pickWebCodecsAudioCodec();
  const hasAnyAudio = Boolean(reactionClip?.hasAudio || originalClip?.hasAudio || musicTrack);
  const useAudio = hasAnyAudio && Boolean(audioSpec);

  onProgress({
    phase: 'preparing',
    progress: 0.03,
    message: 'Loading isolated video decoders…',
    elapsedSeconds: elapsed(),
    engineLabel: 'WebCodecs H.264 MP4',
  });

  const [reactEl, origEl] = await Promise.all([
    reactionClip ? createIsolatedVideo(reactionClip.url) : Promise.resolve(null),
    originalClip ? createIsolatedVideo(originalClip.url) : Promise.resolve(null),
  ]);

  const canvas = document.createElement('canvas');
  canvas.width = config.width;
  canvas.height = config.height;
  const ctx = canvas.getContext('2d', { alpha: false })!;

  try {
    checkAborted(signal);

    // 1. Sample-accurate offline audio mix
    let mixedAudio: AudioBuffer | null = null;
    if (useAudio) {
      onProgress({
        phase: 'mixing-audio',
        progress: 0.08,
        message: 'Mixing audio tracks, fades & ducking…',
        elapsedSeconds: elapsed(),
        engineLabel: 'WebCodecs H.264 MP4',
      });
      mixedAudio = await renderMixedAudioOffline({
        reactionClip,
        originalClip,
        musicTrack,
        settings,
        outputDuration,
        sampleRate: 48000,
      });
    }

    checkAborted(signal);

    // 2. Setup MP4 muxer
    const target = new ArrayBufferTarget();
    const muxer = new Muxer({
      target,
      video: {
        codec: 'avc',
        width: config.width,
        height: config.height,
      },
      audio:
        mixedAudio && audioSpec
          ? {
              codec: audioSpec.muxerCodec,
              numberOfChannels: 2,
              sampleRate: mixedAudio.sampleRate,
            }
          : undefined,
      fastStart: 'in-memory',
      firstTimestampBehavior: 'offset',
    });

    // 3. Setup VideoEncoder
    let encoderError: Error | null = null;
    const videoEncoder = new VideoEncoder({
      output: (chunk, meta) => muxer.addVideoChunk(chunk, meta),
      error: (e) => {
        encoderError = e instanceof Error ? e : new Error(String(e));
      },
    });

    videoEncoder.configure({
      codec: videoCodec,
      width: config.width,
      height: config.height,
      bitrate: config.videoBitrate,
      framerate: config.fps,
      latencyMode: 'quality',
    });

    // 4. Encode Audio track if available
    if (mixedAudio && audioSpec) {
      const audioEncoder = new AudioEncoder({
        output: (chunk, meta) => muxer.addAudioChunk(chunk, meta),
        error: (e) => {
          encoderError = e instanceof Error ? e : new Error(String(e));
        },
      });
      audioEncoder.configure({
        codec: audioSpec.encoderCodec,
        sampleRate: mixedAudio.sampleRate,
        numberOfChannels: 2,
        bitrate: config.audioBitrate,
      });

      const left = mixedAudio.getChannelData(0);
      const right = mixedAudio.getChannelData(1);
      const chunkFrames = 1024;
      const totalAudioFrames = mixedAudio.length;

      for (let offset = 0; offset < totalAudioFrames; offset += chunkFrames) {
        checkAborted(signal);
        const len = Math.min(chunkFrames, totalAudioFrames - offset);
        const planar = new Float32Array(len * 2);
        planar.set(left.subarray(offset, offset + len), 0);
        planar.set(right.subarray(offset, offset + len), len);

        const audioData = new AudioData({
          format: 'f32-planar',
          sampleRate: mixedAudio.sampleRate,
          numberOfFrames: len,
          numberOfChannels: 2,
          timestamp: Math.round((offset / mixedAudio.sampleRate) * 1_000_000),
          data: planar,
        });
        audioEncoder.encode(audioData);
        audioData.close();

        if (audioEncoder.encodeQueueSize > 32) {
          await audioEncoder.flush();
        }
      }
      await audioEncoder.flush();
      audioEncoder.close();
    }

    // 5. Render video frames identically to preview
    const totalFrames = Math.max(1, Math.ceil(outputDuration * config.fps));
    const frameDurUs = Math.round(1_000_000 / config.fps);
    let lastReactSeek = -999;
    let lastOrigSeek = -999;

    for (let i = 0; i < totalFrames; i++) {
      checkAborted(signal);
      if (encoderError) throw encoderError;

      const t = i / config.fps;

      let reactionVisible = false;
      let originalVisible = false;

      const seeks: Promise<void>[] = [];
      if (reactEl && reactionClip) {
        const rs = resolveReactionTime(t, reactionClip.duration, settings, outputDuration);
        reactionVisible = rs.visible;
        if (rs.visible && (!rs.frozen || Math.abs(lastReactSeek - rs.sourceTime) > 0.02)) {
          lastReactSeek = rs.sourceTime;
          seeks.push(seekVideoTo(reactEl, rs.sourceTime));
        }
      }

      if (origEl && originalClip) {
        const os = resolveOriginalTime(t, originalClip.duration, settings);
        originalVisible = os.visible;
        if (os.visible && (!os.frozen || Math.abs(lastOrigSeek - os.sourceTime) > 0.02)) {
          lastOrigSeek = os.sourceTime;
          seeks.push(seekVideoTo(origEl, os.sourceTime));
        }
      }

      if (seeks.length > 0) {
        await Promise.all(seeks);
      }

      composeReactionFrame({
        ctx,
        width: config.width,
        height: config.height,
        reactionVideo: reactEl,
        originalVideo: origEl,
        reactionVisible,
        originalVisible,
        settings,
        currentTime: t,
        outputDuration,
      });

      const frame = new VideoFrame(canvas, {
        timestamp: i * frameDurUs,
        duration: frameDurUs,
      });
      videoEncoder.encode(frame, { keyFrame: i % (config.fps * 2) === 0 });
      frame.close();

      // Backpressure so memory stays lean on long 1-2 minute videos
      if (videoEncoder.encodeQueueSize > 8) {
        await new Promise<void>((r) => {
          const check = () => {
            if (videoEncoder.encodeQueueSize <= 4 || signal.aborted) r();
            else setTimeout(check, 6);
          };
          check();
        });
      }

      if (i % 3 === 0 || i === totalFrames - 1) {
        const frac = (i + 1) / totalFrames;
        onProgress({
          phase: 'rendering',
          progress: 0.14 + frac * 0.78,
          message: `Rendering frame ${i + 1} of ${totalFrames}`,
          currentFrame: i + 1,
          totalFrames,
          elapsedSeconds: elapsed(),
          engineLabel: 'WebCodecs H.264 MP4',
        });
      }
    }

    onProgress({
      phase: 'finalizing',
      progress: 0.95,
      message: 'Finalizing MP4 container…',
      elapsedSeconds: elapsed(),
      engineLabel: 'WebCodecs H.264 MP4',
    });

    await videoEncoder.flush();
    videoEncoder.close();
    if (encoderError) throw encoderError;

    muxer.finalize();
    const blob = new Blob([target.buffer], { type: 'video/mp4' });
    const url = URL.createObjectURL(blob);

    return {
      blob,
      url,
      filename: makeOutputFilename(originalClip, 'mp4'),
      mimeType: 'video/mp4',
      extension: 'mp4',
      size: blob.size,
      duration: outputDuration,
      engineUsed:
        audioSpec?.muxerCodec === 'aac'
          ? 'WebCodecs MP4 (H.264 / AAC)'
          : 'WebCodecs MP4 (H.264)',
      notice:
        mixedAudio && audioSpec?.muxerCodec === 'opus'
          ? 'Encoded H.264 video with Opus audio because native AAC encoding is unavailable in this browser.'
          : undefined,
    };
  } finally {
    if (reactEl) {
      reactEl.src = '';
      reactEl.load();
    }
    if (origEl) {
      origEl.src = '';
      origEl.load();
    }
  }
}

/**
 * Fallback real-time capture via Canvas captureStream + Web Audio MediaRecorder.
 * Produces a native H.264 MP4 if the browser supports it, or WebM VP9/VP8.
 */
async function captureWithMediaRecorder(
  params: ExportJobParams,
  startPerf: number,
  progressRange: [number, number] = [0.1, 0.94],
  engineLabel = 'Real-Time Capture'
): Promise<{ blob: Blob; mimeType: string; isMp4: boolean }> {
  const { reactionClip, originalClip, musicTrack, settings, outputDuration, config, signal, onProgress } = params;
  const elapsed = () => (performance.now() - startPerf) / 1000;

  onProgress({
    phase: 'preparing',
    progress: progressRange[0],
    message: 'Preparing synchronized capture…',
    elapsedSeconds: elapsed(),
    engineLabel,
  });

  const [reactEl, origEl] = await Promise.all([
    reactionClip ? createIsolatedVideo(reactionClip.url) : Promise.resolve(null),
    originalClip ? createIsolatedVideo(originalClip.url) : Promise.resolve(null),
  ]);

  const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  const audioCtx = new AudioCtx();
  const audioDest = audioCtx.createMediaStreamDestination();

  let mixedBuffer: AudioBuffer | null = null;
  let audioSource: AudioBufferSourceNode | null = null;

  try {
    if (reactionClip?.hasAudio || originalClip?.hasAudio || musicTrack) {
      mixedBuffer = await renderMixedAudioOffline({
        reactionClip,
        originalClip,
        musicTrack,
        settings,
        outputDuration,
        sampleRate: audioCtx.sampleRate,
      });
    }

    checkAborted(signal);

    const canvas = document.createElement('canvas');
    canvas.width = config.width;
    canvas.height = config.height;
    const ctx = canvas.getContext('2d', { alpha: false })!;

    const stream = canvas.captureStream(config.fps);
    if (mixedBuffer) {
      const aTrack = audioDest.stream.getAudioTracks()[0];
      if (aTrack) stream.addTrack(aTrack);
    }

    const mimeCandidates = [
      'video/mp4;codecs=avc1.42E01E,mp4a.40.2',
      'video/mp4',
      'video/webm;codecs=vp9,opus',
      'video/webm;codecs=vp8,opus',
      'video/webm',
    ];
    const mimeType = mimeCandidates.find((m) => MediaRecorder.isTypeSupported(m)) || 'video/webm';
    const isMp4 = mimeType.startsWith('video/mp4');

    const recorder = new MediaRecorder(stream, {
      mimeType,
      videoBitsPerSecond: config.videoBitrate,
      audioBitsPerSecond: config.audioBitrate,
    });

    const chunks: Blob[] = [];
    recorder.ondataavailable = (e) => {
      if (e.data && e.data.size > 0) chunks.push(e.data);
    };

    const donePromise = new Promise<Blob>((resolve, reject) => {
      recorder.onstop = () => resolve(new Blob(chunks, { type: mimeType }));
      recorder.onerror = () => reject(new Error('MediaRecorder failed during capture.'));
    });

    const abortHandler = () => {
      if (recorder.state !== 'inactive') recorder.stop();
    };
    signal.addEventListener('abort', abortHandler, { once: true });

    // Prime initial positions
    if (reactEl && reactionClip) {
      const rs = resolveReactionTime(0, reactionClip.duration, settings, outputDuration);
      await seekVideoTo(reactEl, rs.sourceTime);
    }
    if (origEl && originalClip) {
      const os = resolveOriginalTime(0, originalClip.duration, settings);
      await seekVideoTo(origEl, os.sourceTime);
    }

    recorder.start(250);
    if (audioCtx.state === 'suspended') {
      await audioCtx.resume().catch(() => {});
    }
    if (mixedBuffer) {
      audioSource = audioCtx.createBufferSource();
      audioSource.buffer = mixedBuffer;
      audioSource.connect(audioDest);
      audioSource.start(0);
    }

    const captureStart = performance.now();
    let reactWasPlaying = false;
    let origWasPlaying = false;

    while (!signal.aborted) {
      const t = (performance.now() - captureStart) / 1000;
      if (t >= outputDuration) break;

      let reactionVisible = false;
      let originalVisible = false;

      if (reactEl && reactionClip) {
        const rs = resolveReactionTime(t, reactionClip.duration, settings, outputDuration);
        reactionVisible = rs.visible;
        if (rs.visible && !rs.frozen) {
          if (Math.abs(reactEl.currentTime - rs.sourceTime) > 0.25) {
            reactEl.currentTime = rs.sourceTime;
          }
          if (!reactWasPlaying) {
            void reactEl.play().catch(() => {});
            reactWasPlaying = true;
          }
        } else {
          if (reactWasPlaying) {
            reactEl.pause();
            reactWasPlaying = false;
          }
          if (Math.abs(reactEl.currentTime - rs.sourceTime) > 0.12) {
            reactEl.currentTime = rs.sourceTime;
          }
        }
      }

      if (origEl && originalClip) {
        const os = resolveOriginalTime(t, originalClip.duration, settings);
        originalVisible = os.visible;
        if (os.visible && !os.frozen) {
          if (Math.abs(origEl.currentTime - os.sourceTime) > 0.25) {
            origEl.currentTime = os.sourceTime;
          }
          if (!origWasPlaying) {
            void origEl.play().catch(() => {});
            origWasPlaying = true;
          }
        } else if (origWasPlaying) {
          origEl.pause();
          origWasPlaying = false;
        }
      }

      composeReactionFrame({
        ctx,
        width: config.width,
        height: config.height,
        reactionVideo: reactEl,
        originalVideo: origEl,
        reactionVisible,
        originalVisible,
        settings,
        currentTime: t,
        outputDuration,
      });

      const pct = Math.min(1, t / outputDuration);
      onProgress({
        phase: 'rendering',
        progress: progressRange[0] + pct * (progressRange[1] - progressRange[0]),
        message: `Capturing ${t.toFixed(1)}s / ${outputDuration.toFixed(1)}s`,
        elapsedSeconds: elapsed(),
        engineLabel,
      });

      await new Promise<void>((r) => requestAnimationFrame(() => r()));
    }

    reactEl?.pause();
    origEl?.pause();
    audioSource?.stop();
    if (recorder.state !== 'inactive') recorder.stop();
    signal.removeEventListener('abort', abortHandler);
    checkAborted(signal);

    const blob = await donePromise;
    stream.getTracks().forEach((tr) => tr.stop());
    return { blob, mimeType, isMp4 };
  } finally {
    if (reactEl) {
      reactEl.src = '';
      reactEl.load();
    }
    if (origEl) {
      origEl.src = '';
      origEl.load();
    }
    await audioCtx.close().catch(() => {});
  }
}

/**
 * Transcodes any captured Blob (e.g., WebM) into a universal H.264/AAC MP4
 * using FFmpeg.wasm running locally in the browser.
 */
async function transcodeToMp4WithFFmpeg(
  sourceBlob: Blob,
  config: ExportConfig,
  signal: AbortSignal,
  onProgress: (p: ExportProgress) => void,
  startPerf: number
): Promise<Blob> {
  const elapsed = () => (performance.now() - startPerf) / 1000;
  onProgress({
    phase: 'transcoding',
    progress: 0.62,
    message: 'Loading local FFmpeg.wasm encoder…',
    elapsedSeconds: elapsed(),
    engineLabel: 'FFmpeg.wasm H.264 / AAC',
  });

  const { FFmpeg } = await import('@ffmpeg/ffmpeg');
  const { fetchFile, toBlobURL } = await import('@ffmpeg/util');

  const ffmpeg = new FFmpeg();
  const baseURL = 'https://unpkg.com/@ffmpeg/core@0.12.6/dist/esm';

  ffmpeg.on('progress', ({ progress }) => {
    const safe = Math.max(0, Math.min(1, progress || 0));
    onProgress({
      phase: 'transcoding',
      progress: 0.68 + safe * 0.28,
      message: `Transcoding H.264 / AAC MP4 (${Math.round(safe * 100)}%)…`,
      elapsedSeconds: elapsed(),
      engineLabel: 'FFmpeg.wasm H.264 / AAC',
    });
  });

  await ffmpeg.load({
    coreURL: await toBlobURL(`${baseURL}/ffmpeg-core.js`, 'text/javascript'),
    wasmURL: await toBlobURL(`${baseURL}/ffmpeg-core.wasm`, 'application/wasm'),
  });

  checkAborted(signal);

  const inputName = 'input.webm';
  const outputName = 'output.mp4';
  await ffmpeg.writeFile(inputName, await fetchFile(sourceBlob));

  const crf = config.videoBitrate >= 15_000_000 ? '18' : config.videoBitrate >= 10_000_000 ? '20' : '23';

  await ffmpeg.exec([
    '-i', inputName,
    '-c:v', 'libx264',
    '-preset', 'veryfast',
    '-crf', crf,
    '-pix_fmt', 'yuv420p',
    '-r', String(config.fps),
    '-c:a', 'aac',
    '-b:a', `${Math.round(config.audioBitrate / 1000)}k`,
    '-movflags', '+faststart',
    outputName,
  ]);

  checkAborted(signal);
  const data = await ffmpeg.readFile(outputName);
  const bytes = typeof data === 'string' ? new TextEncoder().encode(data) : new Uint8Array(data);
  const blob = new Blob([bytes], { type: 'video/mp4' });

  // Clean up virtual filesystem
  await ffmpeg.deleteFile(inputName).catch(() => {});
  await ffmpeg.deleteFile(outputName).catch(() => {});
  ffmpeg.terminate();

  return blob;
}

/**
 * Unified export orchestrator:
 *  - 'webcodecs' or 'auto' -> tries fast frame-accurate WebCodecs H.264 MP4 first
 *  - 'ffmpeg' -> captures stream locally and transcodes via FFmpeg.wasm to H.264/AAC MP4
 *  - 'mediarecorder' -> direct real-time capture (MP4 or WebM fallback)
 */
export async function exportReactionVideo(params: ExportJobParams): Promise<ExportResult> {
  const startPerf = performance.now();
  const { config, originalClip, outputDuration, onProgress, signal } = params;

  const pref = config.engine;

  // 1. WebCodecs H.264 MP4 (preferred for speed, precision, and zero CDN fetch)
  if (pref === 'auto' || pref === 'webcodecs') {
    const codec = await isWebCodecsH264Supported(config.width, config.height, config.fps);
    if (codec) {
      try {
        return await exportWithWebCodecs(params, startPerf);
      } catch (err) {
        if ((err as DOMException)?.name === 'AbortError' || signal.aborted) throw err;
        if (pref === 'webcodecs') {
          throw err;
        }
        // In 'auto' mode, gracefully fall through to capture + optional FFmpeg
      }
    } else if (pref === 'webcodecs') {
      throw new Error('WebCodecs H.264 is not supported in this browser. Switch export engine to Auto or FFmpeg.');
    }
  }

  // 2. FFmpeg.wasm H.264 / AAC MP4
  if (pref === 'ffmpeg') {
    const captured = await captureWithMediaRecorder(
      params,
      startPerf,
      [0.06, 0.58],
      'FFmpeg.wasm H.264 / AAC'
    );
    checkAborted(signal);
    const mp4Blob = await transcodeToMp4WithFFmpeg(captured.blob, config, signal, onProgress, startPerf);
    return {
      blob: mp4Blob,
      url: URL.createObjectURL(mp4Blob),
      filename: makeOutputFilename(originalClip, 'mp4'),
      mimeType: 'video/mp4',
      extension: 'mp4',
      size: mp4Blob.size,
      duration: outputDuration,
      engineUsed: 'FFmpeg.wasm (H.264 / AAC MP4)',
    };
  }

  // 3. Direct MediaRecorder capture (with optional automatic FFmpeg remux if WebM)
  const captured = await captureWithMediaRecorder(
    params,
    startPerf,
    [0.08, 0.92],
    'Browser Stream Capture'
  );
  checkAborted(signal);

  if (captured.isMp4) {
    return {
      blob: captured.blob,
      url: URL.createObjectURL(captured.blob),
      filename: makeOutputFilename(originalClip, 'mp4'),
      mimeType: 'video/mp4',
      extension: 'mp4',
      size: captured.blob.size,
      duration: outputDuration,
      engineUsed: 'Native MP4 Capture',
    };
  }

  if (pref === 'auto') {
    try {
      const mp4Blob = await transcodeToMp4WithFFmpeg(captured.blob, config, signal, onProgress, startPerf);
      return {
        blob: mp4Blob,
        url: URL.createObjectURL(mp4Blob),
        filename: makeOutputFilename(originalClip, 'mp4'),
        mimeType: 'video/mp4',
        extension: 'mp4',
        size: mp4Blob.size,
        duration: outputDuration,
        engineUsed: 'FFmpeg.wasm (H.264 / AAC MP4)',
      };
    } catch {
      // Offline / CDN blocked fallback: deliver the valid recorded WebM cleanly
    }
  }

  return {
    blob: captured.blob,
    url: URL.createObjectURL(captured.blob),
    filename: makeOutputFilename(originalClip, 'webm'),
    mimeType: captured.mimeType,
    extension: 'webm',
    size: captured.blob.size,
    duration: outputDuration,
    engineUsed: 'Browser Capture (WebM)',
    notice:
      'Exported as WebM because this browser lacks native MP4 encoding and FFmpeg.wasm could not load. Choose FFmpeg engine while online for H.264 MP4.',
  };
}
