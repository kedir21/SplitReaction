import { AudioTrack, EditorSettings, MediaClip } from '../types/editor';
import { getClipActiveDuration } from './presets';

/**
 * Decodes an audio/video file and extracts normalized waveform peaks [0..1].
 * Returns { waveform, hasAudio }.
 */
export async function extractAudioWaveform(
  file: File,
  samples = 140
): Promise<{ waveform: number[]; hasAudio: boolean }> {
  let ctx: AudioContext | null = null;
  try {
    const arrayBuffer = await file.arrayBuffer();
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    ctx = new AudioCtx();
    const audioBuffer = await ctx.decodeAudioData(arrayBuffer.slice(0));

    if (!audioBuffer || audioBuffer.numberOfChannels === 0 || audioBuffer.length === 0) {
      return { waveform: [], hasAudio: false };
    }

    const raw = audioBuffer.getChannelData(0);
    const blockSize = Math.max(1, Math.floor(raw.length / samples));
    const peaks: number[] = [];
    let maxPeak = 0;

    for (let i = 0; i < samples; i++) {
      const start = i * blockSize;
      const end = Math.min(raw.length, start + blockSize);
      let sum = 0;
      let localMax = 0;
      for (let j = start; j < end; j++) {
        const v = Math.abs(raw[j]);
        if (v > localMax) localMax = v;
        sum += v;
      }
      // Blend RMS-like mean and peak for pleasant timeline waveform look
      const avg = sum / Math.max(1, end - start);
      const val = avg * 0.55 + localMax * 0.45;
      peaks.push(val);
      if (val > maxPeak) maxPeak = val;
    }

    const norm = maxPeak > 0.001 ? maxPeak : 1;
    return {
      waveform: peaks.map((p) => Math.max(0.04, Math.min(1, p / norm))),
      hasAudio: maxPeak > 0.0005,
    };
  } catch {
    // Video might have no audio track or unsupported decode codec in WebAudio
    return { waveform: [], hasAudio: false };
  } finally {
    if (ctx && ctx.state !== 'closed') {
      await ctx.close().catch(() => {});
    }
  }
}

/**
 * Helper to decode an audio buffer from a File cleanly.
 */
async function decodeFileBuffer(
  file: File,
  targetCtx: BaseAudioContext
): Promise<AudioBuffer | null> {
  try {
    const ab = await file.arrayBuffer();
    return await targetCtx.decodeAudioData(ab.slice(0));
  } catch {
    return null;
  }
}

/**
 * Sample-accurately mixes Reaction audio (with loop/freeze/repeat/stop/trim),
 * Original audio, and optional Background Music (with ducking envelope, fades,
 * and DynamicsCompressor limiter) into a single stereo AudioBuffer for export.
 */
export async function renderMixedAudioOffline(params: {
  reactionClip: MediaClip | null;
  originalClip: MediaClip | null;
  musicTrack: AudioTrack | null;
  settings: EditorSettings;
  outputDuration: number;
  sampleRate?: number;
}): Promise<AudioBuffer> {
  const sampleRate = params.sampleRate ?? 48000;
  const totalSamples = Math.max(1, Math.ceil(params.outputDuration * sampleRate));
  const offline = new OfflineAudioContext(2, totalSamples, sampleRate);

  const { settings, outputDuration } = params;

  // Master bus: fade envelope -> optional limiter -> destination
  const masterFade = offline.createGain();
  masterFade.gain.setValueAtTime(1, 0);

  if (settings.fadeIn > 0.02) {
    const fi = Math.min(settings.fadeIn, outputDuration * 0.4);
    masterFade.gain.setValueAtTime(0, 0);
    masterFade.gain.linearRampToValueAtTime(1, fi);
  }
  if (settings.fadeOut > 0.02) {
    const fo = Math.min(settings.fadeOut, outputDuration * 0.4);
    const foStart = Math.max(0, outputDuration - fo);
    masterFade.gain.setValueAtTime(1, foStart);
    masterFade.gain.linearRampToValueAtTime(0, outputDuration);
  }

  if (settings.limiterEnabled) {
    const compressor = offline.createDynamicsCompressor();
    compressor.threshold.value = -2;
    compressor.knee.value = 6;
    compressor.ratio.value = 12;
    compressor.attack.value = 0.003;
    compressor.release.value = 0.15;
    masterFade.connect(compressor);
    compressor.connect(offline.destination);
  } else {
    masterFade.connect(offline.destination);
  }

  // Decode buffers in parallel
  const [reactBuf, origBuf, musicBuf] = await Promise.all([
    params.reactionClip && !settings.reactionMuted && settings.reactionVolume > 0
      ? decodeFileBuffer(params.reactionClip.file, offline)
      : Promise.resolve(null),
    params.originalClip && !settings.originalMuted && settings.originalVolume > 0
      ? decodeFileBuffer(params.originalClip.file, offline)
      : Promise.resolve(null),
    params.musicTrack && !settings.musicMuted && settings.musicVolume > 0
      ? decodeFileBuffer(params.musicTrack.file, offline)
      : Promise.resolve(null),
  ]);

  // Schedule Original Audio
  if (origBuf && params.originalClip) {
    const { startOffset, trimIn, trimOut } = settings.originalTrim;
    const safeIn = Math.max(0, Math.min(origBuf.duration - 0.05, trimIn));
    const maxLen = getClipActiveDuration(origBuf.duration, safeIn, trimOut);
    const playLen = Math.min(maxLen, Math.max(0, outputDuration - startOffset));

    if (playLen > 0.02 && startOffset < outputDuration) {
      const src = offline.createBufferSource();
      src.buffer = origBuf;
      const gain = offline.createGain();
      gain.gain.value = settings.originalVolume;
      src.connect(gain);
      gain.connect(masterFade);
      src.start(startOffset, safeIn, playLen);
    }
  }

  // Schedule Reaction Audio matching Smart Sync mode
  if (reactBuf && params.reactionClip) {
    const { startOffset, trimIn, trimOut } = settings.reactionTrim;
    const safeIn = Math.max(0, Math.min(reactBuf.duration - 0.05, trimIn));
    const activeLen = getClipActiveDuration(reactBuf.duration, safeIn, trimOut);
    const reactGain = offline.createGain();
    reactGain.gain.value = settings.reactionVolume;
    reactGain.connect(masterFade);

    if (settings.reactionMode === 'loop') {
      let cursor = startOffset;
      while (cursor < outputDuration - 0.01) {
        const segLen = Math.min(activeLen, outputDuration - cursor);
        const src = offline.createBufferSource();
        src.buffer = reactBuf;
        src.connect(reactGain);
        src.start(cursor, safeIn, segLen);
        cursor += activeLen;
      }
    } else if (settings.reactionMode === 'repeat') {
      const gap = Math.max(0.05, Math.min(3, settings.repeatGapSeconds || 0.4));
      let cursor = startOffset;
      while (cursor < outputDuration - 0.01) {
        const segLen = Math.min(activeLen, outputDuration - cursor);
        const src = offline.createBufferSource();
        src.buffer = reactBuf;
        src.connect(reactGain);
        src.start(cursor, safeIn, segLen);
        cursor += activeLen + gap;
      }
    } else {
      // freeze, stop, trim: play once
      const playLen = Math.min(activeLen, Math.max(0, outputDuration - startOffset));
      if (playLen > 0.02 && startOffset < outputDuration) {
        const src = offline.createBufferSource();
        src.buffer = reactBuf;
        src.connect(reactGain);
        src.start(startOffset, safeIn, playLen);
      }
    }
  }

  // Schedule Background Music with speech-energy ducking envelope
  if (musicBuf) {
    const musicGain = offline.createGain();
    musicGain.gain.setValueAtTime(settings.musicVolume, 0);
    musicGain.connect(masterFade);

    if (settings.duckingEnabled && (origBuf || reactBuf)) {
      const stepSec = 0.1; // 10 Hz ducking envelope
      const numSteps = Math.ceil(outputDuration / stepSec);
      const duckMultiplier = Math.max(0.08, 1 - settings.duckingAmount);
      const threshold = settings.duckingThreshold;

      let prevDucked = false;
      for (let i = 0; i <= numSteps; i++) {
        const t = Math.min(outputDuration, i * stepSec);
        let energy = 0;

        if (origBuf) {
          const origT = t - settings.originalTrim.startOffset + settings.originalTrim.trimIn;
          if (origT >= 0 && origT < origBuf.duration) {
            energy = Math.max(energy, measureWindowRms(origBuf, origT, stepSec) * settings.originalVolume);
          }
        }
        if (reactBuf) {
          const rStart = settings.reactionTrim.startOffset;
          const rIn = settings.reactionTrim.trimIn;
          const rActive = getClipActiveDuration(reactBuf.duration, rIn, settings.reactionTrim.trimOut);
          const rel = t - rStart;
          if (rel >= 0) {
            let localT = -1;
            if (settings.reactionMode === 'loop') {
              localT = rIn + (rel % rActive);
            } else if (settings.reactionMode === 'repeat') {
              const gap = Math.max(0.05, Math.min(3, settings.repeatGapSeconds || 0.4));
              const pos = rel % (rActive + gap);
              if (pos <= rActive) localT = rIn + pos;
            } else if (rel <= rActive) {
              localT = rIn + rel;
            }
            if (localT >= 0 && localT < reactBuf.duration) {
              energy = Math.max(energy, measureWindowRms(reactBuf, localT, stepSec) * settings.reactionVolume);
            }
          }
        }

        const isSpeech = energy > threshold;
        if (i === 0 || isSpeech !== prevDucked) {
          const target = isSpeech ? settings.musicVolume * duckMultiplier : settings.musicVolume;
          const rampTime = isSpeech ? 0.08 : 0.28;
          musicGain.gain.cancelScheduledValues(t);
          musicGain.gain.setTargetAtTime(target, t, rampTime / 3);
          prevDucked = isSpeech;
        }
      }
    }

    if (settings.musicLoop) {
      let cursor = 0;
      while (cursor < outputDuration - 0.01) {
        const segLen = Math.min(musicBuf.duration, outputDuration - cursor);
        const src = offline.createBufferSource();
        src.buffer = musicBuf;
        src.connect(musicGain);
        src.start(cursor, 0, segLen);
        cursor += musicBuf.duration;
      }
    } else {
      const segLen = Math.min(musicBuf.duration, outputDuration);
      const src = offline.createBufferSource();
      src.buffer = musicBuf;
      src.connect(musicGain);
      src.start(0, 0, segLen);
    }
  }

  return offline.startRendering();
}

function measureWindowRms(buf: AudioBuffer, timeSec: number, windowSec: number): number {
  const ch = buf.getChannelData(0);
  const start = Math.max(0, Math.floor(timeSec * buf.sampleRate));
  const end = Math.min(ch.length, Math.floor((timeSec + windowSec) * buf.sampleRate));
  if (end <= start) return 0;

  let sumSq = 0;
  const stride = Math.max(1, Math.floor((end - start) / 128));
  let count = 0;
  for (let i = start; i < end; i += stride) {
    sumSq += ch[i] * ch[i];
    count++;
  }
  return count > 0 ? Math.sqrt(sumSq / count) : 0;
}

/**
 * Real-time preview Web Audio mixer routing both videos + optional music through
 * per-track gains, ducking envelope, master fade, and clipping limiter.
 */
export class LiveAudioMixer {
  private ctx: AudioContext | null = null;
  private reactionSrc: MediaElementAudioSourceNode | null = null;
  private originalSrc: MediaElementAudioSourceNode | null = null;
  private musicSrc: MediaElementAudioSourceNode | null = null;

  private reactionGain: GainNode | null = null;
  private originalGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private duckGain: GainNode | null = null;
  private masterGain: GainNode | null = null;
  private limiter: DynamicsCompressorNode | null = null;
  private reactionAnalyser: AnalyserNode | null = null;
  private originalAnalyser: AnalyserNode | null = null;
  private speechData = new Uint8Array(256);
  private streamDest: MediaStreamAudioDestinationNode | null = null;

  private connectedReactionEl: HTMLVideoElement | null = null;
  private connectedOriginalEl: HTMLVideoElement | null = null;
  private connectedMusicEl: HTMLAudioElement | null = null;

  ensureConnected(
    reactionEl: HTMLVideoElement | null,
    originalEl: HTMLVideoElement | null,
    musicEl: HTMLAudioElement | null
  ) {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AudioCtx();

      this.reactionGain = this.ctx.createGain();
      this.originalGain = this.ctx.createGain();
      this.musicGain = this.ctx.createGain();
      this.duckGain = this.ctx.createGain();
      this.masterGain = this.ctx.createGain();

      this.limiter = this.ctx.createDynamicsCompressor();
      this.limiter.threshold.value = -2;
      this.limiter.knee.value = 6;
      this.limiter.ratio.value = 12;
      this.limiter.attack.value = 0.003;
      this.limiter.release.value = 0.15;

      this.reactionAnalyser = this.ctx.createAnalyser();
      this.reactionAnalyser.fftSize = 512;
      this.originalAnalyser = this.ctx.createAnalyser();
      this.originalAnalyser.fftSize = 512;

      this.reactionGain.connect(this.reactionAnalyser);
      this.reactionAnalyser.connect(this.masterGain);

      this.originalGain.connect(this.originalAnalyser);
      this.originalAnalyser.connect(this.masterGain);

      this.musicGain.connect(this.duckGain);
      this.duckGain.connect(this.masterGain);

      this.masterGain.connect(this.limiter);
      this.limiter.connect(this.ctx.destination);

      this.streamDest = this.ctx.createMediaStreamDestination();
      this.limiter.connect(this.streamDest);
    }

    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }

    if (reactionEl && reactionEl !== this.connectedReactionEl) {
      try {
        this.reactionSrc?.disconnect();
        this.reactionSrc = this.ctx.createMediaElementSource(reactionEl);
        this.reactionSrc.connect(this.reactionGain!);
        this.connectedReactionEl = reactionEl;
      } catch {
        // Already connected
      }
    }

    if (originalEl && originalEl !== this.connectedOriginalEl) {
      try {
        this.originalSrc?.disconnect();
        this.originalSrc = this.ctx.createMediaElementSource(originalEl);
        this.originalSrc.connect(this.originalGain!);
        this.connectedOriginalEl = originalEl;
      } catch {
        // Already connected
      }
    }

    if (musicEl && musicEl !== this.connectedMusicEl) {
      try {
        this.musicSrc?.disconnect();
        this.musicSrc = this.ctx.createMediaElementSource(musicEl);
        this.musicSrc.connect(this.musicGain!);
        this.connectedMusicEl = musicEl;
      } catch {
        // Already connected
      }
    }
  }

  getAudioStream(): MediaStream | null {
    return this.streamDest?.stream ?? null;
  }

  updateMix(params: {
    settings: EditorSettings;
    currentTime: number;
    outputDuration: number;
    reactionAudioActive: boolean;
    originalAudioActive: boolean;
    previewMuted: boolean;
    isPlaying: boolean;
  }): { reactionLevel: number; originalLevel: number; duckingActive: boolean } {
    if (!this.ctx || !this.reactionGain || !this.originalGain || !this.musicGain || !this.duckGain || !this.masterGain) {
      return { reactionLevel: 0, originalLevel: 0, duckingActive: false };
    }

    const { settings, currentTime, outputDuration, reactionAudioActive, originalAudioActive, previewMuted, isPlaying } = params;
    const now = this.ctx.currentTime;

    const rTarget =
      reactionAudioActive && !settings.reactionMuted && isPlaying ? settings.reactionVolume : 0;
    const oTarget =
      originalAudioActive && !settings.originalMuted && isPlaying ? settings.originalVolume : 0;
    const mTarget = !settings.musicMuted && isPlaying ? settings.musicVolume : 0;

    this.reactionGain.gain.setTargetAtTime(rTarget, now, 0.02);
    this.originalGain.gain.setTargetAtTime(oTarget, now, 0.02);
    this.musicGain.gain.setTargetAtTime(mTarget, now, 0.03);

    // Master fade-in / fade-out
    let fadeMul = 1;
    if (settings.fadeIn > 0.02 && currentTime < settings.fadeIn) {
      fadeMul = Math.min(fadeMul, Math.max(0, currentTime / settings.fadeIn));
    }
    if (settings.fadeOut > 0.02 && currentTime > outputDuration - settings.fadeOut) {
      fadeMul = Math.min(fadeMul, Math.max(0, (outputDuration - currentTime) / settings.fadeOut));
    }

    this.masterGain.gain.setTargetAtTime(previewMuted ? 0 : fadeMul, now, 0.02);

    // Limiter bypass or engage
    if (this.limiter) {
      this.limiter.ratio.value = settings.limiterEnabled ? 12 : 1;
    }

    // Measure live speech energy for VU meters & ducking
    const rLevel = isPlaying && this.reactionAnalyser ? this.measureAnalyser(this.reactionAnalyser) : 0;
    const oLevel = isPlaying && this.originalAnalyser ? this.measureAnalyser(this.originalAnalyser) : 0;

    const peakSpeech = Math.max(rLevel, oLevel);
    const duckingActive = settings.duckingEnabled && peakSpeech > settings.duckingThreshold;
    const duckTarget = duckingActive ? Math.max(0.08, 1 - settings.duckingAmount) : 1;

    this.duckGain.gain.setTargetAtTime(duckTarget, now, duckingActive ? 0.04 : 0.14);

    return { reactionLevel: rLevel, originalLevel: oLevel, duckingActive };
  }

  private measureAnalyser(analyser: AnalyserNode): number {
    analyser.getByteTimeDomainData(this.speechData);
    let sumSq = 0;
    for (let i = 0; i < this.speechData.length; i++) {
      const normalized = (this.speechData[i] - 128) / 128;
      sumSq += normalized * normalized;
    }
    return Math.min(1, Math.sqrt(sumSq / this.speechData.length) * 2.2);
  }

  dispose() {
    this.reactionSrc?.disconnect();
    this.originalSrc?.disconnect();
    this.musicSrc?.disconnect();
    if (this.ctx && this.ctx.state !== 'closed') {
      void this.ctx.close().catch(() => {});
    }
    this.ctx = null;
  }
}
