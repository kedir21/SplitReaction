import { AudioTrack, CaptionItem, MediaClip } from '../types/editor';
import { extractAudioWaveform } from './audioEngine';

const SUPPORTED_VIDEO_EXTENSIONS = ['.mp4', '.mov', '.webm', '.m4v', '.mkv', '.ogv', '.ogg'];
const SUPPORTED_AUDIO_EXTENSIONS = ['.mp3', '.wav', '.m4a', '.aac', '.ogg', '.flac'];

export function isValidVideoFile(file: File): boolean {
  if (file.type && file.type.startsWith('video/')) return true;
  const lower = file.name.toLowerCase();
  return SUPPORTED_VIDEO_EXTENSIONS.some((ext) => lower.endsWith(ext));
}

export function isValidAudioFile(file: File): boolean {
  if (file.type && file.type.startsWith('audio/')) return true;
  const lower = file.name.toLowerCase();
  return SUPPORTED_AUDIO_EXTENSIONS.some((ext) => lower.endsWith(ext));
}

export async function probeAndLoadVideoClip(
  file: File,
  onProgress?: (pct: number) => void
): Promise<MediaClip> {
  if (!isValidVideoFile(file)) {
    throw new Error(`Unsupported file format "${file.name}". Please upload an MP4, MOV, or WebM video.`);
  }

  onProgress?.(15);
  const url = URL.createObjectURL(file);

  try {
    const meta = await new Promise<{ duration: number; width: number; height: number; thumbnailUrl: string }>(
      (resolve, reject) => {
        const video = document.createElement('video');
        video.preload = 'auto';
        video.muted = true;
        video.playsInline = true;
        video.crossOrigin = 'anonymous';

        const timeout = window.setTimeout(() => {
          cleanup();
          reject(new Error(`Timed out reading "${file.name}". The codec may not be supported in this browser.`));
        }, 12000);

        const cleanup = () => {
          window.clearTimeout(timeout);
          video.onloadedmetadata = null;
          video.onseeked = null;
          video.onerror = null;
          video.src = '';
          video.load();
        };

        video.onerror = () => {
          cleanup();
          reject(
            new Error(
              `Could not decode "${file.name}". Try converting it to H.264 MP4 or WebM for browser playback.`
            )
          );
        };

        video.onloadedmetadata = () => {
          onProgress?.(45);
          const duration = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : 0;
          const width = video.videoWidth;
          const height = video.videoHeight;

          if (!width || !height) {
            cleanup();
            reject(new Error(`"${file.name}" has no readable video track.`));
            return;
          }

          // Seek slightly forward to capture a clean non-black poster frame
          const captureTime = duration > 1 ? Math.min(0.8, duration * 0.1) : 0;
          video.currentTime = captureTime;
        };

        video.onseeked = () => {
          onProgress?.(70);
          const duration = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : 0;
          const width = video.videoWidth;
          const height = video.videoHeight;

          let thumbnailUrl = '';
          try {
            const thumbCanvas = document.createElement('canvas');
            const targetW = 320;
            const targetH = Math.max(120, Math.round((height / width) * targetW));
            thumbCanvas.width = targetW;
            thumbCanvas.height = targetH;
            const tctx = thumbCanvas.getContext('2d');
            if (tctx) {
              tctx.drawImage(video, 0, 0, targetW, targetH);
              thumbnailUrl = thumbCanvas.toDataURL('image/jpeg', 0.8);
            }
          } catch {
            thumbnailUrl = '';
          }

          cleanup();
          resolve({ duration, width, height, thumbnailUrl });
        };

        video.src = url;
      }
    );

    // Extract waveform peaks asynchronously (safe if video has no audio)
    const { waveform, hasAudio } = await extractAudioWaveform(file, 140);
    onProgress?.(100);

    return {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      file,
      url,
      name: file.name,
      duration: meta.duration || 1,
      width: meta.width,
      height: meta.height,
      size: file.size,
      mimeType: file.type || 'video/mp4',
      thumbnailUrl: meta.thumbnailUrl,
      waveform,
      hasAudio,
    };
  } catch (err) {
    URL.revokeObjectURL(url);
    throw err;
  }
}

export async function loadAudioTrack(file: File): Promise<AudioTrack> {
  if (!isValidAudioFile(file)) {
    throw new Error(`Unsupported audio format "${file.name}". Please upload MP3, WAV, M4A, or OGG.`);
  }

  const url = URL.createObjectURL(file);
  try {
    const duration = await new Promise<number>((resolve, reject) => {
      const audio = document.createElement('audio');
      audio.preload = 'metadata';
      const timeout = window.setTimeout(() => {
        audio.src = '';
        reject(new Error(`Could not read audio duration for "${file.name}".`));
      }, 8000);
      audio.onloadedmetadata = () => {
        window.clearTimeout(timeout);
        const d = Number.isFinite(audio.duration) ? audio.duration : 0;
        audio.src = '';
        resolve(d || 1);
      };
      audio.onerror = () => {
        window.clearTimeout(timeout);
        audio.src = '';
        reject(new Error(`Unsupported audio file "${file.name}".`));
      };
      audio.src = url;
    });

    const { waveform } = await extractAudioWaveform(file, 120);

    return {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      file,
      url,
      name: file.name,
      duration,
      size: file.size,
      waveform,
    };
  } catch (err) {
    URL.revokeObjectURL(url);
    throw err;
  }
}

export function parseSrtCaptions(srtText: string): CaptionItem[] {
  const blocks = srtText.replace(/\r\n/g, '\n').trim().split(/\n\n+/);
  const items: CaptionItem[] = [];

  for (const block of blocks) {
    const lines = block.split('\n').map((l) => l.trim()).filter(Boolean);
    if (lines.length < 2) continue;
    const timeLineIdx = lines.findIndex((l) => l.includes('-->'));
    if (timeLineIdx === -1) continue;
    const [startRaw, endRaw] = lines[timeLineIdx].split('-->').map((s) => s.trim());
    const start = parseSrtTime(startRaw);
    const end = parseSrtTime(endRaw);
    const text = lines.slice(timeLineIdx + 1).join(' ').replace(/<[^>]+>/g, '').trim();
    if (text && Number.isFinite(start) && Number.isFinite(end) && end > start) {
      items.push({
        id: `cap-${items.length}-${Math.random().toString(36).slice(2, 6)}`,
        start,
        end,
        text,
      });
    }
  }
  return items;
}

function parseSrtTime(s: string): number {
  const normalized = s.replace(',', '.');
  const parts = normalized.split(':');
  if (parts.length !== 3) return NaN;
  return parseFloat(parts[0]) * 3600 + parseFloat(parts[1]) * 60 + parseFloat(parts[2]);
}

/**
 * Generates two short, genuine playable video files locally via Canvas + MediaRecorder
 * + Web Audio synth so users can test synchronization, looping, audio ducking, and export
 * immediately without needing to locate files first.
 */
async function recordSyntheticClip(opts: {
  filename: string;
  width: number;
  height: number;
  durationSec: number;
  drawFrame: (ctx: CanvasRenderingContext2D, t: number, w: number, h: number) => void;
  audioType: 'reaction' | 'original';
}): Promise<File> {
  const canvas = document.createElement('canvas');
  canvas.width = opts.width;
  canvas.height = opts.height;
  const ctx = canvas.getContext('2d')!;

  const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  const actx = new AudioCtx();
  const dest = actx.createMediaStreamDestination();

  // Gentle synthesized musical/voice-like cadence for real audio waveform + ducking testing
  const now = actx.currentTime;
  const master = actx.createGain();
  master.gain.value = 0.22;
  master.connect(dest);

  const freqs =
    opts.audioType === 'reaction'
      ? [293.66, 349.23, 392.0, 329.63, 440.0]
      : [196.0, 220.0, 261.63, 246.94, 196.0, 293.66];

  const step = 0.6;
  for (let i = 0; i < Math.ceil(opts.durationSec / step); i++) {
    const startT = now + i * step;
    const osc = actx.createOscillator();
    const env = actx.createGain();
    osc.type = opts.audioType === 'reaction' ? 'triangle' : 'sine';
    osc.frequency.setValueAtTime(freqs[i % freqs.length], startT);
    env.gain.setValueAtTime(0.001, startT);
    env.gain.linearRampToValueAtTime(opts.audioType === 'reaction' ? 0.65 : 0.8, startT + 0.06);
    env.gain.exponentialRampToValueAtTime(0.001, startT + step * 0.82);
    osc.connect(env);
    env.connect(master);
    osc.start(startT);
    osc.stop(startT + step * 0.9);
  }

  const stream = canvas.captureStream(30);
  const audioTrack = dest.stream.getAudioTracks()[0];
  if (audioTrack) stream.addTrack(audioTrack);

  const mimeType = MediaRecorder.isTypeSupported('video/webm;codecs=vp8,opus')
    ? 'video/webm;codecs=vp8,opus'
    : 'video/webm';

  const recorder = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: 2_500_000 });
  const chunks: Blob[] = [];
  recorder.ondataavailable = (e) => {
    if (e.data && e.data.size > 0) chunks.push(e.data);
  };

  return new Promise<File>((resolve, reject) => {
    recorder.onerror = () => {
      void actx.close().catch(() => {});
      reject(new Error('Could not generate sample video in this browser.'));
    };

    recorder.onstop = () => {
      stream.getTracks().forEach((tr) => tr.stop());
      void actx.close().catch(() => {});
      const blob = new Blob(chunks, { type: 'video/webm' });
      resolve(new File([blob], opts.filename, { type: 'video/webm' }));
    };

    const startPerf = performance.now();
    recorder.start(100);

    const tick = () => {
      const elapsed = (performance.now() - startPerf) / 1000;
      opts.drawFrame(ctx, Math.min(elapsed, opts.durationSec), opts.width, opts.height);
      if (elapsed < opts.durationSec) {
        requestAnimationFrame(tick);
      } else {
        recorder.stop();
      }
    };
    tick();
  });
}

export async function generateSampleVideos(): Promise<{ reaction: File; original: File }> {
  const drawReaction = (ctx: CanvasRenderingContext2D, t: number, w: number, h: number) => {
    const grad = ctx.createLinearGradient(0, 0, w, h);
    grad.addColorStop(0, '#1e1b2e');
    grad.addColorStop(0.55, '#2b2033');
    grad.addColorStop(1, '#14151c');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // Warm studio backlight
    const glow = ctx.createRadialGradient(w * 0.25, h * 0.35, 10, w * 0.25, h * 0.35, w * 0.6);
    glow.addColorStop(0, 'rgba(244, 63, 94, 0.35)');
    glow.addColorStop(1, 'rgba(244, 63, 94, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, w, h);

    // Stylized silhouette creator head/shoulders
    const bob = Math.sin(t * 4.2) * 8;
    const tilt = Math.sin(t * 2.1) * 0.04;
    ctx.save();
    ctx.translate(w * 0.5, h * 0.62 + bob);
    ctx.rotate(tilt);

    // Shoulders
    ctx.fillStyle = '#0f1219';
    ctx.beginPath();
    ctx.ellipse(0, h * 0.24, w * 0.26, h * 0.26, 0, Math.PI, Math.PI * 2);
    ctx.fill();

    // Head
    ctx.fillStyle = '#e7c1a8';
    ctx.beginPath();
    ctx.ellipse(0, -h * 0.08, w * 0.095, h * 0.16, 0, 0, Math.PI * 2);
    ctx.fill();

    // Headphones
    ctx.strokeStyle = '#f43f5e';
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.arc(0, -h * 0.09, w * 0.105, Math.PI * 1.05, Math.PI * 1.95);
    ctx.stroke();

    // Expressive eyebrows & mouth
    const surprise = 0.5 + 0.5 * Math.sin(t * 3.1);
    ctx.fillStyle = '#1f232c';
    ctx.beginPath();
    ctx.arc(-w * 0.032, -h * 0.1, 6 + surprise * 2, 0, Math.PI * 2);
    ctx.arc(w * 0.032, -h * 0.1, 6 + surprise * 2, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#7f1d1d';
    ctx.beginPath();
    ctx.ellipse(0, -h * 0.02, 16, 6 + surprise * 10, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();

    // Subtle live studio mic
    ctx.fillStyle = '#252936';
    ctx.fillRect(w * 0.18, h * 0.68, 22, h * 0.34);

    // Label corner
    ctx.fillStyle = 'rgba(255,255,255,0.72)';
    ctx.font = '600 22px system-ui, sans-serif';
    ctx.fillText('SAMPLE REACTION (4s — LOOPS)', 32, 48);

    // Time bar
    ctx.fillStyle = '#f43f5e';
    ctx.fillRect(32, h - 22, (w - 64) * (t / 4), 6);
  };

  const drawOriginal = (ctx: CanvasRenderingContext2D, t: number, w: number, h: number) => {
    const hue = (210 + t * 18) % 360;
    const grad = ctx.createLinearGradient(0, 0, w, h);
    grad.addColorStop(0, `hsl(${hue}, 42%, 14%)`);
    grad.addColorStop(0.6, `hsl(${(hue + 28) % 360}, 38%, 20%)`);
    grad.addColorStop(1, '#090b10');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // Sweeping motion rings representing main viral video content
    ctx.save();
    ctx.translate(w * 0.5, h * 0.5);
    for (let i = 0; i < 4; i++) {
      const phase = ((t * 0.7 + i * 0.25) % 1);
      const r = 40 + phase * 290;
      ctx.strokeStyle = `rgba(56, 189, 248, ${(1 - phase) * 0.55})`;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Center rotating geometric object
    ctx.rotate(t * 1.1);
    ctx.fillStyle = 'rgba(255,255,255,0.92)';
    ctx.beginPath();
    ctx.roundRect(-54, -54, 108, 108, 22);
    ctx.fill();
    ctx.fillStyle = '#0f172a';
    ctx.font = '700 34px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`${Math.floor(t) + 1}`, 0, 2);
    ctx.restore();

    ctx.fillStyle = 'rgba(255,255,255,0.78)';
    ctx.font = '600 22px system-ui, sans-serif';
    ctx.fillText('SAMPLE ORIGINAL CLIP (8s)', 32, 48);

    ctx.fillStyle = '#38bdf8';
    ctx.fillRect(32, h - 22, (w - 64) * (t / 8), 6);
  };

  // Run sequentially to avoid competing MediaRecorder/AudioContext load on slower devices
  const reaction = await recordSyntheticClip({
    filename: 'sample-reaction-4s.webm',
    width: 640,
    height: 480,
    durationSec: 4,
    drawFrame: drawReaction,
    audioType: 'reaction',
  });

  const original = await recordSyntheticClip({
    filename: 'sample-original-8s.webm',
    width: 640,
    height: 480,
    durationSec: 8,
    drawFrame: drawOriginal,
    audioType: 'original',
  });

  return { reaction, original };
}
