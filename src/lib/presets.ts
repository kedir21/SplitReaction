import { EditorSettings, ReactionTimeSample, StylePreset } from '../types/editor';

export const STYLE_PRESETS: StylePreset[] = [
  {
    id: 'clean-tiktok',
    name: 'Clean TikTok',
    description: 'Full-bleed 50/50 split with crisp white hairline divider',
    accentSwatch: '#ffffff',
    bgSwatch: '#0c0d10',
    frameStyle: 'bleed',
    patch: {
      splitRatio: 0.48,
      padding: 0,
      gap: 4,
      cornerRadius: 0,
      borderWidth: 0,
      borderColor: '#ffffff',
      shadowIntensity: 0,
      backgroundStyle: 'obsidian',
      dividerStyle: 'solid',
      dividerThickness: 4,
      dividerColor: '#ffffff',
      vignette: 0.08,
      progressBarEnabled: true,
      progressBarColor: '#f43f5e',
      progressBarHeight: 10,
      captionStyle: 'bold-stroke',
    },
  },
  {
    id: 'premium-creator',
    name: 'Premium Creator',
    description: 'Rounded matte frames on obsidian with subtle depth',
    accentSwatch: '#f43f5e',
    bgSwatch: '#111318',
    frameStyle: 'rounded',
    patch: {
      splitRatio: 0.46,
      padding: 28,
      gap: 24,
      cornerRadius: 34,
      borderWidth: 2,
      borderColor: 'rgba(255,255,255,0.14)',
      shadowIntensity: 0.5,
      backgroundStyle: 'slate-gradient',
      dividerStyle: 'gradient',
      dividerThickness: 4,
      dividerColor: '#f43f5e',
      vignette: 0.12,
      progressBarEnabled: true,
      progressBarColor: '#f43f5e',
      progressBarHeight: 10,
      captionStyle: 'clean-box',
    },
  },
  {
    id: 'minimal-split',
    name: 'Minimal Split',
    description: 'Quiet hairline separation with distraction-free edges',
    accentSwatch: '#71717a',
    bgSwatch: '#09090b',
    frameStyle: 'minimal',
    patch: {
      splitRatio: 0.5,
      padding: 0,
      gap: 2,
      cornerRadius: 0,
      borderWidth: 0,
      borderColor: '#27272a',
      shadowIntensity: 0,
      backgroundStyle: 'obsidian',
      dividerStyle: 'solid',
      dividerThickness: 2,
      dividerColor: 'rgba(255,255,255,0.28)',
      vignette: 0,
      progressBarEnabled: false,
      captionStyle: 'minimal-shadow',
    },
  },
  {
    id: 'cinematic',
    name: 'Cinematic',
    description: 'Soft dark vignette, warm matte framing, balanced margins',
    accentSwatch: '#eab308',
    bgSwatch: '#12100e',
    frameStyle: 'cinematic',
    patch: {
      splitRatio: 0.44,
      padding: 40,
      gap: 32,
      cornerRadius: 16,
      borderWidth: 1,
      borderColor: 'rgba(234,179,8,0.26)',
      shadowIntensity: 0.65,
      backgroundStyle: 'warm-cinema',
      dividerStyle: 'gradient',
      dividerThickness: 3,
      dividerColor: '#d4a359',
      vignette: 0.35,
      progressBarEnabled: false,
      captionStyle: 'minimal-shadow',
    },
  },
  {
    id: 'podcast',
    name: 'Podcast Studio',
    description: 'Card-framed speakers with gentle spacing and studio border',
    accentSwatch: '#38bdf8',
    bgSwatch: '#0f172a',
    frameStyle: 'podcast',
    patch: {
      splitRatio: 0.5,
      padding: 32,
      gap: 20,
      cornerRadius: 28,
      borderWidth: 3,
      borderColor: 'rgba(241,245,249,0.22)',
      shadowIntensity: 0.55,
      backgroundStyle: 'midnight',
      dividerStyle: 'none',
      dividerThickness: 0,
      dividerColor: '#38bdf8',
      vignette: 0.16,
      progressBarEnabled: true,
      progressBarColor: '#38bdf8',
      progressBarHeight: 8,
      captionStyle: 'clean-box',
    },
  },
  {
    id: 'bold-viral',
    name: 'Bold Viral',
    description: 'High-impact coral divider with sharp contrast and punchy frame',
    accentSwatch: '#f43f5e',
    bgSwatch: '#0c0d10',
    frameStyle: 'viral',
    patch: {
      splitRatio: 0.47,
      padding: 16,
      gap: 14,
      cornerRadius: 20,
      borderWidth: 4,
      borderColor: '#f43f5e',
      shadowIntensity: 0.7,
      backgroundStyle: 'charcoal',
      dividerStyle: 'solid',
      dividerThickness: 10,
      dividerColor: '#f43f5e',
      vignette: 0.14,
      progressBarEnabled: true,
      progressBarColor: '#f43f5e',
      progressBarHeight: 14,
      captionStyle: 'bold-stroke',
    },
  },
];

export const DEFAULT_SETTINGS: EditorSettings = {
  presetId: 'premium-creator',

  // Layout
  splitRatio: 0.46,
  padding: 28,
  gap: 24,
  cornerRadius: 34,
  borderWidth: 2,
  borderColor: 'rgba(255,255,255,0.14)',
  shadowIntensity: 0.5,
  swapped: false,

  // Background & Divider
  backgroundStyle: 'slate-gradient',
  customBgColor: '#0c0d10',
  dividerStyle: 'gradient',
  dividerThickness: 4,
  dividerColor: '#f43f5e',
  vignette: 0.12,

  // Framing
  reactionCrop: { zoom: 1, panX: 0, panY: -0.08, flipX: false, fit: 'cover' },
  originalCrop: { zoom: 1, panX: 0, panY: 0, flipX: false, fit: 'cover' },

  // Sync
  reactionMode: 'loop',
  repeatGapSeconds: 0.4,
  reactionTrim: { startOffset: 0, trimIn: 0, trimOut: 0 },
  originalTrim: { startOffset: 0, trimIn: 0, trimOut: 0 },
  durationMode: 'original',
  customDuration: 60,

  // Audio
  originalVolume: 1,
  originalMuted: false,
  reactionVolume: 1,
  reactionMuted: false,
  musicVolume: 0.35,
  musicMuted: false,
  musicLoop: true,
  fadeIn: 0.35,
  fadeOut: 0.6,
  limiterEnabled: true,
  duckingEnabled: true,
  duckingAmount: 0.65,
  duckingThreshold: 0.08,

  // Overlays
  progressBarEnabled: true,
  progressBarColor: '#f43f5e',
  progressBarHeight: 10,
  watermarkEnabled: false,
  watermarkText: '@yourhandle',
  watermarkPosition: 'divider',
  watermarkOpacity: 0.72,
  captionsEnabled: false,
  captionPosition: 'divider',
  captionStyle: 'clean-box',
  captionFontSize: 52,
  captionColor: '#ffffff',
  captions: [],
};

export function formatTime(seconds: number, showTenths = false): string {
  const safe = Number.isFinite(seconds) ? Math.max(0, seconds) : 0;
  const mins = Math.floor(safe / 60);
  const secs = Math.floor(safe % 60);
  if (showTenths) {
    const tenths = Math.floor((safe - Math.floor(safe)) * 10);
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${tenths}`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

export function getClipActiveDuration(
  clipDuration: number,
  trimIn: number,
  trimOut: number
): number {
  const effectiveOut = trimOut > 0 ? Math.min(clipDuration, trimOut) : clipDuration;
  return Math.max(0.1, effectiveOut - Math.max(0, trimIn));
}

export function computeOutputDuration(
  reactionDuration: number | null,
  originalDuration: number | null,
  settings: EditorSettings
): number {
  const origActive = originalDuration
    ? settings.originalTrim.startOffset +
      getClipActiveDuration(
        originalDuration,
        settings.originalTrim.trimIn,
        settings.originalTrim.trimOut
      )
    : 0;

  const reactActive = reactionDuration
    ? settings.reactionTrim.startOffset +
      getClipActiveDuration(
        reactionDuration,
        settings.reactionTrim.trimIn,
        settings.reactionTrim.trimOut
      )
    : 0;

  if (settings.durationMode === 'custom') {
    return Math.max(1, settings.customDuration);
  }
  if (settings.durationMode === 'reaction' && reactActive > 0) {
    return reactActive;
  }
  if (origActive > 0) return origActive;
  if (reactActive > 0) return reactActive;
  return 15;
}

/**
 * Given a timeline time `t` (in seconds), maps it to the exact source frame
 * and audio state for the reaction video based on the chosen smart playback mode.
 */
export function resolveReactionTime(
  t: number,
  clipDuration: number,
  settings: EditorSettings,
  outputDuration: number
): ReactionTimeSample {
  const { startOffset, trimIn, trimOut } = settings.reactionTrim;
  const safeTrimIn = Math.max(0, Math.min(clipDuration - 0.1, trimIn));
  const effectiveOut = trimOut > 0 ? Math.min(clipDuration, trimOut) : clipDuration;
  const activeLen = Math.max(0.1, effectiveOut - safeTrimIn);

  if (t < startOffset) {
    // Before reaction start offset: show first frame frozen (avoids black gaps)
    return {
      visible: true,
      sourceTime: safeTrimIn,
      frozen: true,
      audioActive: false,
      cycleIndex: 0,
    };
  }

  const rel = t - startOffset;

  switch (settings.reactionMode) {
    case 'loop': {
      const cycleIndex = Math.floor(rel / activeLen);
      const local = rel % activeLen;
      return {
        visible: true,
        sourceTime: safeTrimIn + local,
        frozen: false,
        audioActive: true,
        cycleIndex,
      };
    }

    case 'repeat': {
      const gap = Math.max(0.05, Math.min(3, settings.repeatGapSeconds || 0.4));
      const cyclePeriod = activeLen + gap;
      const cycleIndex = Math.floor(rel / cyclePeriod);
      const posInCycle = rel % cyclePeriod;
      if (posInCycle <= activeLen) {
        return {
          visible: true,
          sourceTime: safeTrimIn + posInCycle,
          frozen: false,
          audioActive: true,
          cycleIndex,
        };
      }
      // In repeat hold gap: keep last frame frozen instead of flashing black
      return {
        visible: true,
        sourceTime: Math.max(safeTrimIn, effectiveOut - 0.03),
        frozen: true,
        audioActive: false,
        cycleIndex,
      };
    }

    case 'freeze': {
      if (rel <= activeLen) {
        return {
          visible: true,
          sourceTime: safeTrimIn + rel,
          frozen: false,
          audioActive: true,
          cycleIndex: 0,
        };
      }
      return {
        visible: true,
        sourceTime: Math.max(safeTrimIn, effectiveOut - 0.03),
        frozen: true,
        audioActive: false,
        cycleIndex: 0,
      };
    }

    case 'stop': {
      if (rel <= activeLen) {
        return {
          visible: true,
          sourceTime: safeTrimIn + rel,
          frozen: false,
          audioActive: true,
          cycleIndex: 0,
        };
      }
      return {
        visible: false,
        sourceTime: safeTrimIn,
        frozen: true,
        audioActive: false,
        cycleIndex: 0,
      };
    }

    case 'trim':
    default: {
      const clampedRel = Math.min(rel, Math.min(activeLen, outputDuration - startOffset));
      const finished = rel > activeLen;
      return {
        visible: true,
        sourceTime: safeTrimIn + clampedRel,
        frozen: finished,
        audioActive: !finished,
        cycleIndex: 0,
      };
    }
  }
}

export function resolveOriginalTime(
  t: number,
  clipDuration: number,
  settings: EditorSettings
): { visible: boolean; sourceTime: number; frozen: boolean; audioActive: boolean } {
  const { startOffset, trimIn, trimOut } = settings.originalTrim;
  const safeTrimIn = Math.max(0, Math.min(clipDuration - 0.1, trimIn));
  const effectiveOut = trimOut > 0 ? Math.min(clipDuration, trimOut) : clipDuration;
  const activeLen = Math.max(0.1, effectiveOut - safeTrimIn);

  if (t < startOffset) {
    return { visible: true, sourceTime: safeTrimIn, frozen: true, audioActive: false };
  }
  const rel = t - startOffset;
  if (rel <= activeLen) {
    return { visible: true, sourceTime: safeTrimIn + rel, frozen: false, audioActive: true };
  }
  return {
    visible: true,
    sourceTime: Math.max(safeTrimIn, effectiveOut - 0.03),
    frozen: true,
    audioActive: false,
  };
}

export function estimateExportBytes(durationSec: number, videoBitrate: number, audioBitrate: number): number {
  const totalBitsPerSec = videoBitrate + audioBitrate;
  return Math.round((totalBitsPerSec * Math.max(1, durationSec)) / 8);
}
