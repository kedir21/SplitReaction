export type ReactionPlaybackMode = 'loop' | 'freeze' | 'repeat' | 'stop' | 'trim';

export type VideoFitMode = 'cover' | 'contain-blur' | 'contain-solid';

export type DividerStyle = 'solid' | 'gradient' | 'dashed' | 'none';

export type BackgroundStyle =
  | 'obsidian'
  | 'charcoal'
  | 'slate-gradient'
  | 'warm-cinema'
  | 'midnight'
  | 'custom';

export type DurationMode = 'original' | 'reaction' | 'custom';

export type ExportEnginePreference = 'auto' | 'webcodecs' | 'ffmpeg' | 'mediarecorder';

export type WatermarkPosition = 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right' | 'divider';

export type CaptionPosition = 'divider' | 'bottom' | 'top';

export type CaptionStyle = 'bold-stroke' | 'clean-box' | 'minimal-shadow';

export interface VideoCropSettings {
  zoom: number; // 1.0 - 2.5
  panX: number; // -1.0 to 1.0
  panY: number; // -1.0 to 1.0
  flipX: boolean;
  fit: VideoFitMode;
}

export interface ClipTrimSettings {
  startOffset: number; // Offset on master timeline (seconds >= 0)
  trimIn: number; // Trim start inside source video (seconds)
  trimOut: number; // Trim end inside source video (seconds)
}

export interface MediaClip {
  id: string;
  file: File;
  url: string;
  name: string;
  duration: number;
  width: number;
  height: number;
  size: number;
  mimeType: string;
  thumbnailUrl: string;
  waveform: number[];
  hasAudio: boolean;
}

export interface AudioTrack {
  id: string;
  file: File;
  url: string;
  name: string;
  duration: number;
  size: number;
  waveform: number[];
}

export interface CaptionItem {
  id: string;
  start: number; // seconds
  end: number; // seconds
  text: string;
}

export interface EditorSettings {
  presetId: string;

  // Layout
  splitRatio: number; // 0.25 to 0.75 (height fraction of top video)
  padding: number; // outer padding in px (on 1080x1920 canvas)
  gap: number; // gap between top & bottom video in px
  cornerRadius: number; // px on 1080x1920 canvas
  borderWidth: number; // px
  borderColor: string;
  shadowIntensity: number; // 0 to 1
  swapped: boolean; // swap top and bottom videos

  // Background & Divider
  backgroundStyle: BackgroundStyle;
  customBgColor: string;
  dividerStyle: DividerStyle;
  dividerThickness: number; // px
  dividerColor: string;
  vignette: number; // 0 to 1

  // Framing per role
  reactionCrop: VideoCropSettings;
  originalCrop: VideoCropSettings;

  // Smart Sync & Trimming
  reactionMode: ReactionPlaybackMode;
  repeatGapSeconds: number; // optional pause between repeats in 'repeat' mode
  reactionTrim: ClipTrimSettings;
  originalTrim: ClipTrimSettings;
  durationMode: DurationMode;
  customDuration: number;

  // Audio Controls
  originalVolume: number; // 0 to 1.5
  originalMuted: boolean;
  reactionVolume: number; // 0 to 1.5
  reactionMuted: boolean;
  musicVolume: number; // 0 to 1.0
  musicMuted: boolean;
  musicLoop: boolean;
  fadeIn: number; // seconds (0 - 5)
  fadeOut: number; // seconds (0 - 5)
  limiterEnabled: boolean; // clipping protection
  duckingEnabled: boolean;
  duckingAmount: number; // 0.2 to 0.9 (fraction to lower music when speech detected)
  duckingThreshold: number; // 0.02 to 0.35

  // Overlays
  progressBarEnabled: boolean;
  progressBarColor: string;
  progressBarHeight: number;
  watermarkEnabled: boolean;
  watermarkText: string;
  watermarkPosition: WatermarkPosition;
  watermarkOpacity: number; // 0.1 to 1
  captionsEnabled: boolean;
  captionPosition: CaptionPosition;
  captionStyle: CaptionStyle;
  captionFontSize: number; // px on 1080 canvas
  captionColor: string;
  captions: CaptionItem[];
}

export interface StylePreset {
  id: string;
  name: string;
  description: string;
  accentSwatch: string;
  bgSwatch: string;
  frameStyle: 'bleed' | 'rounded' | 'minimal' | 'cinematic' | 'podcast' | 'viral';
  patch: Partial<EditorSettings>;
}

export interface ExportConfig {
  width: number;
  height: number;
  fps: 30 | 60;
  videoBitrate: number; // bits per second
  audioBitrate: number; // bits per second
  engine: ExportEnginePreference;
  format: 'mp4';
}

export interface ExportProgress {
  phase: 'preparing' | 'mixing-audio' | 'rendering' | 'transcoding' | 'finalizing' | 'done' | 'error';
  progress: number; // 0 to 1
  message: string;
  currentFrame?: number;
  totalFrames?: number;
  elapsedSeconds: number;
  engineLabel?: string;
}

export interface ExportResult {
  blob: Blob;
  url: string;
  filename: string;
  mimeType: string;
  extension: 'mp4' | 'webm';
  size: number;
  duration: number;
  engineUsed: string;
  notice?: string;
}

export type InspectorTab = 'style' | 'layout' | 'audio' | 'sync' | 'export';

export interface ReactionTimeSample {
  /** Whether to draw a frame from the reaction video, or leave blank/stopped */
  visible: boolean;
  /** Time in seconds inside the reaction source video */
  sourceTime: number;
  /** Whether the frame is currently frozen (no audio should play) */
  frozen: boolean;
  /** Whether the reaction is currently in an active play state (for audio) */
  audioActive: boolean;
  /** Repeat cycle index (0-based) */
  cycleIndex: number;
}
