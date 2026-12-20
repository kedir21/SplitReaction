import React, { useRef } from 'react';
import {
  ArrowUpDown,
  Download,
  FlipHorizontal,
  Plus,
  RotateCcw,
  Trash2,
  Upload,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  AudioTrack,
  BackgroundStyle,
  CaptionItem,
  CaptionPosition,
  CaptionStyle,
  DividerStyle,
  DurationMode,
  EditorSettings,
  ExportConfig,
  ExportEnginePreference,
  InspectorTab,
  MediaClip,
  ReactionPlaybackMode,
  VideoCropSettings,
  VideoFitMode,
  WatermarkPosition,
} from '../types/editor';
import {
  STYLE_PRESETS,
  estimateExportBytes,
  formatBytes,
  formatTime,
} from '../lib/presets';
import { parseSrtCaptions } from '../lib/videoUtils';

interface RightInspectorPanelProps {
  activeTab: InspectorTab;
  onTabChange: (tab: InspectorTab) => void;
  settings: EditorSettings;
  onUpdateSettings: (patch: Partial<EditorSettings>) => void;
  onUpdateCrop: (role: 'reaction' | 'original', patch: Partial<VideoCropSettings>) => void;
  onResetCrop: (role: 'reaction' | 'original') => void;
  reactionClip: MediaClip | null;
  originalClip: MediaClip | null;
  musicTrack: AudioTrack | null;
  outputDuration: number;
  currentTime: number;
  exportConfig: ExportConfig;
  onUpdateExportConfig: (patch: Partial<ExportConfig>) => void;
  onStartExport: () => void;
  isExporting: boolean;
  audioLevels: { reaction: number; original: number; duckingActive: boolean };
}

const TABS: Array<{ id: InspectorTab; label: string }> = [
  { id: 'style', label: 'Style' },
  { id: 'layout', label: 'Layout' },
  { id: 'audio', label: 'Audio' },
  { id: 'sync', label: 'Sync' },
  { id: 'export', label: 'Export' },
];

const REACTION_MODES: Array<{ id: ReactionPlaybackMode; title: string; desc: string }> = [
  { id: 'loop', title: 'Loop continuously', desc: 'Restarts smoothly until original finishes' },
  { id: 'freeze', title: 'Freeze last frame', desc: 'Holds final expression with audio muted' },
  { id: 'repeat', title: 'Repeat with pause', desc: 'Plays again after a brief hold gap' },
  { id: 'stop', title: 'Play once & hide', desc: 'Shows matte backdrop after reaction ends' },
  { id: 'trim', title: 'Trim to match', desc: 'Cuts reaction precisely to video length' },
];

const BG_OPTIONS: Array<{ id: BackgroundStyle; label: string; css: string }> = [
  { id: 'obsidian', label: 'Obsidian', css: '#090a0d' },
  { id: 'charcoal', label: 'Charcoal', css: '#14161b' },
  { id: 'slate-gradient', label: 'Slate', css: 'linear-gradient(135deg,#0c0e13,#1d222e)' },
  { id: 'warm-cinema', label: 'Cinema', css: 'linear-gradient(180deg,#120f0c,#221b15)' },
  { id: 'midnight', label: 'Midnight', css: 'linear-gradient(135deg,#090d16,#1e293b)' },
  { id: 'custom', label: 'Custom', css: 'conic-gradient(#f43f5e,#38bdf8,#eab308,#f43f5e)' },
];

function SliderRow({
  label,
  value,
  display,
  min,
  max,
  step,
  onChange,
  accent,
}: {
  label: string;
  value: number;
  display: string;
  min: number;
  max: number;
  step: number;
  onChange: (val: number) => void;
  accent?: boolean;
}) {
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between text-xs">
        <span className="text-[#aeb5c2]">{label}</span>
        <span className="font-mono tabular-nums text-[#e4e7ec]">{display}</span>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(parseFloat(e.target.value))}
        className={`studio-slider ${accent ? 'accent' : ''}`}
      />
    </div>
  );
}

function ToggleRow({
  label,
  description,
  checked,
  onChange,
}: {
  label: string;
  description?: string;
  checked: boolean;
  onChange: (val: boolean) => void;
}) {
  return (
    <button
      type="button"
      onClick={() => onChange(!checked)}
      className="w-full flex items-center justify-between gap-3 py-1 text-left cursor-pointer group"
    >
      <div className="min-w-0">
        <span className="block text-xs font-medium text-[#e4e7ec] group-hover:text-white">
          {label}
        </span>
        {description && (
          <span className="block text-[11px] text-[#7e8694] mt-0.5 leading-snug">{description}</span>
        )}
      </div>
      <span
        className={`relative w-9 h-5 rounded-full transition-colors shrink-0 ${
          checked ? 'bg-[#f43f5e]' : 'bg-[#2a2f3b]'
        }`}
      >
        <span
          className={`absolute top-0.5 left-0.5 w-4 h-4 rounded-full bg-white transition-transform ${
            checked ? 'translate-x-4' : 'translate-x-0'
          }`}
        />
      </span>
    </button>
  );
}

function PresetMiniGraphic({
  bg,
  accent,
  frameStyle,
}: {
  bg: string;
  accent: string;
  frameStyle: string;
}) {
  const isPadded = frameStyle !== 'bleed' && frameStyle !== 'minimal';
  const radius = frameStyle === 'rounded' || frameStyle === 'podcast' ? 5 : frameStyle === 'viral' ? 3 : frameStyle === 'cinematic' ? 2 : 0;
  return (
    <div
      className="w-full h-14 rounded-md overflow-hidden flex flex-col justify-center shrink-0"
      style={{
        backgroundColor: bg,
        padding: isPadded ? 5 : 0,
        gap: frameStyle === 'minimal' ? 1 : isPadded ? 4 : 1,
      }}
    >
      <div
        className="flex-1 bg-white/15"
        style={{
          borderRadius: radius,
          border: frameStyle === 'viral' || frameStyle === 'podcast' ? `1px solid ${accent}` : 'none',
        }}
      />
      {frameStyle !== 'podcast' && (
        <div
          className="h-[2px] w-full shrink-0"
          style={{
            backgroundColor: accent,
            opacity: frameStyle === 'minimal' ? 0.5 : 0.95,
          }}
        />
      )}
      <div
        className="flex-1 bg-white/10"
        style={{
          borderRadius: radius,
          border: frameStyle === 'viral' || frameStyle === 'podcast' ? `1px solid ${accent}` : 'none',
        }}
      />
    </div>
  );
}

export function RightInspectorPanel({
  activeTab,
  onTabChange,
  settings,
  onUpdateSettings,
  onUpdateCrop,
  onResetCrop,
  reactionClip,
  originalClip,
  musicTrack,
  outputDuration,
  currentTime,
  exportConfig,
  onUpdateExportConfig,
  onStartExport,
  isExporting,
  audioLevels,
}: RightInspectorPanelProps) {
  const srtInputRef = useRef<HTMLInputElement>(null);

  const handleAddCaption = () => {
    const start = Math.max(0, Math.min(outputDuration - 1, currentTime));
    const end = Math.min(outputDuration, start + 3);
    const next: CaptionItem = {
      id: `cap-${Date.now()}`,
      start,
      end: Math.max(start + 0.5, end),
      text: 'Add your caption text',
    };
    onUpdateSettings({
      captionsEnabled: true,
      captions: [...settings.captions, next].sort((a, b) => a.start - b.start),
    });
  };

  const handleUpdateCaption = (id: string, patch: Partial<CaptionItem>) => {
    onUpdateSettings({
      captions: settings.captions.map((c) => (c.id === id ? { ...c, ...patch } : c)),
    });
  };

  const handleRemoveCaption = (id: string) => {
    onUpdateSettings({
      captions: settings.captions.filter((c) => c.id !== id),
    });
  };

  const handleImportSrt = async (file: File) => {
    try {
      const text = await file.text();
      const parsed = parseSrtCaptions(text);
      if (parsed.length > 0) {
        onUpdateSettings({ captionsEnabled: true, captions: parsed });
      }
    } catch {
      // ignore invalid file
    }
  };

  const estimatedBytes = estimateExportBytes(
    outputDuration,
    exportConfig.videoBitrate,
    exportConfig.audioBitrate
  );

  return (
    <aside className="flex flex-col h-full bg-[#13151a] overflow-hidden">
      {/* Segmented Inspector Tabs */}
      <div className="shrink-0 px-3 pt-3 pb-2.5 border-b border-white/[0.07]">
        <div className="grid grid-cols-5 gap-1 p-1 rounded-lg bg-[#0d0f13]">
          {TABS.map((t) => {
            const active = activeTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => onTabChange(t.id)}
                className={`py-1.5 px-1 rounded-md text-[11px] font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                  active
                    ? 'bg-[#232730] text-white'
                    : 'text-[#848c9a] hover:text-[#cbd1dc]'
                }`}
              >
                {t.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Active Tab Content */}
      <div className="flex-1 overflow-y-auto studio-scroll p-4 space-y-5">
        {activeTab === 'style' && (
          <>
            <div>
              <h3 className="text-xs font-semibold text-white mb-2.5">Style Presets</h3>
              <div className="grid grid-cols-2 gap-2">
                {STYLE_PRESETS.map((preset) => {
                  const isActive = settings.presetId === preset.id;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() =>
                        onUpdateSettings({
                          ...preset.patch,
                          presetId: preset.id,
                        })
                      }
                      className={`text-left p-2 rounded-lg border transition-colors cursor-pointer ${
                        isActive
                          ? 'border-[#f43f5e] bg-[#f43f5e]/[0.08]'
                          : 'border-white/[0.08] bg-[#181b22] hover:border-white/[0.18]'
                      }`}
                    >
                      <PresetMiniGraphic
                        bg={preset.bgSwatch}
                        accent={preset.accentSwatch}
                        frameStyle={preset.frameStyle}
                      />
                      <span className="block text-[11px] font-medium text-white mt-1.5 truncate">
                        {preset.name}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="pt-4 border-t border-white/[0.07] space-y-3.5">
              <h3 className="text-xs font-semibold text-white">Frame &amp; Corners</h3>
              <SliderRow
                label="Corner radius"
                value={settings.cornerRadius}
                display={`${settings.cornerRadius}px`}
                min={0}
                max={64}
                step={2}
                onChange={(cornerRadius) => onUpdateSettings({ cornerRadius, presetId: 'custom' })}
              />
              <SliderRow
                label="Outer padding"
                value={settings.padding}
                display={`${settings.padding}px`}
                min={0}
                max={64}
                step={2}
                onChange={(padding) => onUpdateSettings({ padding, presetId: 'custom' })}
              />
              <SliderRow
                label="Panel spacing"
                value={settings.gap}
                display={`${settings.gap}px`}
                min={0}
                max={56}
                step={2}
                onChange={(gap) => onUpdateSettings({ gap, presetId: 'custom' })}
              />
              <SliderRow
                label="Border width"
                value={settings.borderWidth}
                display={`${settings.borderWidth}px`}
                min={0}
                max={10}
                step={1}
                onChange={(borderWidth) => onUpdateSettings({ borderWidth, presetId: 'custom' })}
              />
              <SliderRow
                label="Drop shadow"
                value={settings.shadowIntensity}
                display={`${Math.round(settings.shadowIntensity * 100)}%`}
                min={0}
                max={1}
                step={0.05}
                onChange={(shadowIntensity) => onUpdateSettings({ shadowIntensity })}
              />
              <SliderRow
                label="Edge vignette"
                value={settings.vignette}
                display={`${Math.round(settings.vignette * 100)}%`}
                min={0}
                max={0.8}
                step={0.04}
                onChange={(vignette) => onUpdateSettings({ vignette })}
              />
            </div>

            <div className="pt-4 border-t border-white/[0.07] space-y-3">
              <h3 className="text-xs font-semibold text-white">Divider Line</h3>
              <div className="grid grid-cols-4 gap-1 p-1 rounded-lg bg-[#0d0f13]">
                {(['solid', 'gradient', 'dashed', 'none'] as DividerStyle[]).map((style) => (
                  <button
                    key={style}
                    type="button"
                    onClick={() => onUpdateSettings({ dividerStyle: style })}
                    className={`py-1 rounded text-[11px] font-medium capitalize cursor-pointer ${
                      settings.dividerStyle === style
                        ? 'bg-[#232730] text-white'
                        : 'text-[#848c9a] hover:text-white'
                    }`}
                  >
                    {style}
                  </button>
                ))}
              </div>
              {settings.dividerStyle !== 'none' && (
                <div className="space-y-3">
                  <SliderRow
                    label="Thickness"
                    value={settings.dividerThickness}
                    display={`${settings.dividerThickness}px`}
                    min={1}
                    max={18}
                    step={1}
                    onChange={(dividerThickness) => onUpdateSettings({ dividerThickness })}
                  />
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-[#aeb5c2]">Divider color</span>
                    <input
                      type="color"
                      value={settings.dividerColor.startsWith('#') ? settings.dividerColor : '#ffffff'}
                      onChange={(e) => onUpdateSettings({ dividerColor: e.target.value })}
                      className="w-7 h-6 rounded border border-white/15 bg-transparent cursor-pointer"
                    />
                  </div>
                </div>
              )}
            </div>

            <div className="pt-4 border-t border-white/[0.07] space-y-3">
              <h3 className="text-xs font-semibold text-white">Canvas Background</h3>
              <div className="grid grid-cols-3 gap-2">
                {BG_OPTIONS.map((bg) => (
                  <button
                    key={bg.id}
                    type="button"
                    onClick={() => onUpdateSettings({ backgroundStyle: bg.id })}
                    className={`p-1.5 rounded-lg border text-center cursor-pointer transition-colors ${
                      settings.backgroundStyle === bg.id
                        ? 'border-[#f43f5e] bg-white/[0.04]'
                        : 'border-white/[0.08] hover:border-white/[0.2]'
                    }`}
                  >
                    <div
                      className="h-5 rounded"
                      style={{ background: bg.css }}
                    />
                    <span className="block text-[10px] text-[#cbd1dc] mt-1">{bg.label}</span>
                  </button>
                ))}
              </div>
              {settings.backgroundStyle === 'custom' && (
                <div className="flex items-center justify-between text-xs">
                  <span className="text-[#aeb5c2]">Custom color</span>
                  <input
                    type="color"
                    value={settings.customBgColor}
                    onChange={(e) => onUpdateSettings({ customBgColor: e.target.value })}
                    className="w-7 h-6 rounded border border-white/15 bg-transparent cursor-pointer"
                  />
                </div>
              )}
            </div>

            <div className="pt-4 border-t border-white/[0.07] space-y-3">
              <h3 className="text-xs font-semibold text-white">Overlays</h3>
              <ToggleRow
                label="Playback progress bar"
                checked={settings.progressBarEnabled}
                onChange={(progressBarEnabled) => onUpdateSettings({ progressBarEnabled })}
              />
              {settings.progressBarEnabled && (
                <div className="flex items-center justify-between text-xs pl-0.5">
                  <span className="text-[#aeb5c2]">Bar color</span>
                  <input
                    type="color"
                    value={settings.progressBarColor}
                    onChange={(e) => onUpdateSettings({ progressBarColor: e.target.value })}
                    className="w-7 h-6 rounded border border-white/15 bg-transparent cursor-pointer"
                  />
                </div>
              )}

              <ToggleRow
                label="Creator watermark"
                checked={settings.watermarkEnabled}
                onChange={(watermarkEnabled) => onUpdateSettings({ watermarkEnabled })}
              />
              {settings.watermarkEnabled && (
                <div className="space-y-2.5 pl-0.5">
                  <input
                    type="text"
                    value={settings.watermarkText}
                    onChange={(e) => onUpdateSettings({ watermarkText: e.target.value })}
                    placeholder="@yourhandle"
                    className="w-full rounded-lg bg-[#0d0f13] border border-white/[0.1] px-3 py-1.5 text-xs text-white focus:outline-none focus:border-[#f43f5e]"
                  />
                  <div className="grid grid-cols-2 gap-2">
                    <select
                      value={settings.watermarkPosition}
                      onChange={(e) =>
                        onUpdateSettings({ watermarkPosition: e.target.value as WatermarkPosition })
                      }
                      className="rounded-lg bg-[#0d0f13] border border-white/[0.1] px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-[#f43f5e]"
                    >
                      <option value="divider">Center divider</option>
                      <option value="top-left">Top left</option>
                      <option value="top-right">Top right</option>
                      <option value="bottom-left">Bottom left</option>
                      <option value="bottom-right">Bottom right</option>
                    </select>
                    <div className="flex items-center">
                      <input
                        type="range"
                        min={0.2}
                        max={1}
                        step={0.05}
                        value={settings.watermarkOpacity}
                        onChange={(e) =>
                          onUpdateSettings({ watermarkOpacity: parseFloat(e.target.value) })
                        }
                        className="studio-slider"
                        title="Watermark opacity"
                      />
                    </div>
                  </div>
                </div>
              )}

              <ToggleRow
                label="Captions & subtitles"
                checked={settings.captionsEnabled}
                onChange={(captionsEnabled) => onUpdateSettings({ captionsEnabled })}
              />
              {settings.captionsEnabled && (
                <div className="space-y-2.5 pl-0.5">
                  <div className="grid grid-cols-2 gap-2">
                    <select
                      value={settings.captionPosition}
                      onChange={(e) =>
                        onUpdateSettings({ captionPosition: e.target.value as CaptionPosition })
                      }
                      className="rounded-lg bg-[#0d0f13] border border-white/[0.1] px-2 py-1.5 text-xs text-white focus:outline-none"
                    >
                      <option value="divider">Over divider</option>
                      <option value="top">Top safe zone</option>
                      <option value="bottom">Bottom safe zone</option>
                    </select>
                    <select
                      value={settings.captionStyle}
                      onChange={(e) =>
                        onUpdateSettings({ captionStyle: e.target.value as CaptionStyle })
                      }
                      className="rounded-lg bg-[#0d0f13] border border-white/[0.1] px-2 py-1.5 text-xs text-white focus:outline-none"
                    >
                      <option value="clean-box">Clean box</option>
                      <option value="bold-stroke">Bold outline</option>
                      <option value="minimal-shadow">Minimal shadow</option>
                    </select>
                  </div>
                  <SliderRow
                    label="Caption size"
                    value={settings.captionFontSize}
                    display={`${settings.captionFontSize}px`}
                    min={32}
                    max={80}
                    step={2}
                    onChange={(captionFontSize) => onUpdateSettings({ captionFontSize })}
                  />
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleAddCaption}
                      className="flex-1 inline-flex items-center justify-center gap-1.5 py-1.5 px-2.5 rounded-md bg-white/[0.07] hover:bg-white/[0.12] text-xs font-medium text-white cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Add at {formatTime(currentTime)}
                    </button>
                    <button
                      type="button"
                      onClick={() => srtInputRef.current?.click()}
                      className="inline-flex items-center justify-center gap-1 py-1.5 px-2.5 rounded-md bg-white/[0.05] hover:bg-white/[0.1] text-xs text-[#cbd1dc] cursor-pointer"
                      title="Import SRT file"
                    >
                      <Upload className="w-3 h-3" />
                      SRT
                    </button>
                    <input
                      ref={srtInputRef}
                      type="file"
                      accept=".srt,.txt"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) void handleImportSrt(f);
                        e.target.value = '';
                      }}
                    />
                  </div>
                  {settings.captions.length > 0 && (
                    <div className="space-y-2 max-h-44 overflow-y-auto studio-scroll pr-1">
                      {settings.captions.map((cap) => (
                        <div
                          key={cap.id}
                          className="rounded-lg bg-[#181b22] border border-white/[0.07] p-2 space-y-1.5"
                        >
                          <div className="flex items-center justify-between gap-2 text-[11px] font-mono tabular-nums text-[#8d95a4]">
                            <div className="flex items-center gap-1">
                              <input
                                type="number"
                                min={0}
                                step={0.5}
                                value={Number(cap.start.toFixed(1))}
                                onChange={(e) =>
                                  handleUpdateCaption(cap.id, { start: Math.max(0, parseFloat(e.target.value) || 0) })
                                }
                                className="w-12 bg-[#0d0f13] border border-white/10 rounded px-1 py-0.5 text-white"
                              />
                              <span>–</span>
                              <input
                                type="number"
                                min={0}
                                step={0.5}
                                value={Number(cap.end.toFixed(1))}
                                onChange={(e) =>
                                  handleUpdateCaption(cap.id, { end: Math.max(cap.start + 0.3, parseFloat(e.target.value) || 0) })
                                }
                                className="w-12 bg-[#0d0f13] border border-white/10 rounded px-1 py-0.5 text-white"
                              />
                              <span>s</span>
                            </div>
                            <button
                              type="button"
                              onClick={() => handleRemoveCaption(cap.id)}
                              className="text-[#7e8694] hover:text-red-300 cursor-pointer"
                              aria-label="Delete caption"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                          <input
                            type="text"
                            value={cap.text}
                            onChange={(e) => handleUpdateCaption(cap.id, { text: e.target.value })}
                            className="w-full bg-[#0d0f13] border border-white/[0.08] rounded px-2 py-1 text-xs text-white focus:outline-none focus:border-[#f43f5e]"
                          />
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          </>
        )}

        {activeTab === 'layout' && (
          <>
            <div className="space-y-3.5">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-semibold text-white">Split Proportions</h3>
                <button
                  type="button"
                  onClick={() => onUpdateSettings({ swapped: !settings.swapped })}
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-[#f43f5e] hover:text-[#fb5571] cursor-pointer"
                >
                  <ArrowUpDown className="w-3 h-3" />
                  Swap Top/Bottom
                </button>
              </div>
              <SliderRow
                label="Top panel height"
                value={settings.splitRatio}
                display={`${Math.round(settings.splitRatio * 100)}% / ${Math.round((1 - settings.splitRatio) * 100)}%`}
                min={0.28}
                max={0.72}
                step={0.01}
                onChange={(splitRatio) => onUpdateSettings({ splitRatio })}
                accent
              />
              <div className="grid grid-cols-3 gap-1.5">
                {[
                  { label: '40 / 60', val: 0.4 },
                  { label: '50 / 50', val: 0.5 },
                  { label: '60 / 40', val: 0.6 },
                ].map((opt) => (
                  <button
                    key={opt.label}
                    type="button"
                    onClick={() => onUpdateSettings({ splitRatio: opt.val })}
                    className={`py-1.5 rounded-md text-[11px] font-mono tabular-nums cursor-pointer border transition-colors ${
                      Math.abs(settings.splitRatio - opt.val) < 0.01
                        ? 'border-[#f43f5e] bg-[#f43f5e]/10 text-white'
                        : 'border-white/[0.08] bg-[#181b22] text-[#949ba8] hover:text-white'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {(['reaction', 'original'] as const).map((role) => {
              const crop = role === 'reaction' ? settings.reactionCrop : settings.originalCrop;
              const title = role === 'reaction' ? 'Reaction Video Framing' : 'Original Content Framing';
              return (
                <div key={role} className="pt-4 border-t border-white/[0.07] space-y-3.5">
                  <div className="flex items-center justify-between">
                    <h3 className="text-xs font-semibold text-white">{title}</h3>
                    <button
                      type="button"
                      onClick={() => onResetCrop(role)}
                      className="inline-flex items-center gap-1 text-[11px] text-[#8d95a4] hover:text-white cursor-pointer"
                    >
                      <RotateCcw className="w-3 h-3" />
                      Reset
                    </button>
                  </div>

                  <div className="grid grid-cols-3 gap-1 p-1 rounded-lg bg-[#0d0f13]">
                    {(
                      [
                        { id: 'cover', label: 'Fill' },
                        { id: 'contain-blur', label: 'Blur Fit' },
                        { id: 'contain-solid', label: 'Fit' },
                      ] as Array<{ id: VideoFitMode; label: string }>
                    ).map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => onUpdateCrop(role, { fit: m.id })}
                        className={`py-1 rounded text-[11px] font-medium cursor-pointer ${
                          crop.fit === m.id
                            ? 'bg-[#232730] text-white'
                            : 'text-[#848c9a] hover:text-white'
                        }`}
                      >
                        {m.label}
                      </button>
                    ))}
                  </div>

                  <SliderRow
                    label="Zoom"
                    value={crop.zoom}
                    display={`${Math.round(crop.zoom * 100)}%`}
                    min={1}
                    max={2.4}
                    step={0.05}
                    onChange={(zoom) => onUpdateCrop(role, { zoom })}
                  />
                  <SliderRow
                    label="Horizontal position"
                    value={crop.panX}
                    display={`${Math.round(crop.panX * 100)}%`}
                    min={-1}
                    max={1}
                    step={0.02}
                    onChange={(panX) => onUpdateCrop(role, { panX })}
                  />
                  <SliderRow
                    label="Vertical position"
                    value={crop.panY}
                    display={`${Math.round(crop.panY * 100)}%`}
                    min={-1}
                    max={1}
                    step={0.02}
                    onChange={(panY) => onUpdateCrop(role, { panY })}
                  />

                  <button
                    type="button"
                    onClick={() => onUpdateCrop(role, { flipX: !crop.flipX })}
                    className={`w-full inline-flex items-center justify-center gap-2 py-2 px-3 rounded-lg border text-xs font-medium cursor-pointer transition-colors ${
                      crop.flipX
                        ? 'border-[#f43f5e] bg-[#f43f5e]/10 text-white'
                        : 'border-white/[0.09] bg-[#181b22] text-[#cbd1dc] hover:text-white'
                    }`}
                  >
                    <FlipHorizontal className="w-3.5 h-3.5" />
                    <span>Mirror horizontally</span>
                  </button>
                </div>
              );
            })}
          </>
        )}

        {activeTab === 'audio' && (
          <>
            {/* Original audio */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="w-1.5 h-3 rounded-full bg-[#38bdf8]" />
                  <h3 className="text-xs font-semibold text-white">Original Audio</h3>
                </div>
                <button
                  type="button"
                  onClick={() => onUpdateSettings({ originalMuted: !settings.originalMuted })}
                  aria-label="Toggle original audio mute"
                  className="p-1.5 rounded-md text-[#949ba8] hover:text-white hover:bg-white/[0.07] cursor-pointer"
                >
                  {settings.originalMuted ? (
                    <VolumeX className="w-3.5 h-3.5 text-[#f43f5e]" />
                  ) : (
                    <Volume2 className="w-3.5 h-3.5" />
                  )}
                </button>
              </div>
              <SliderRow
                label="Volume"
                value={settings.originalMuted ? 0 : settings.originalVolume}
                display={settings.originalMuted ? 'Muted' : `${Math.round(settings.originalVolume * 100)}%`}
                min={0}
                max={1.5}
                step={0.05}
                onChange={(originalVolume) => onUpdateSettings({ originalVolume, originalMuted: false })}
              />
              <div className="h-1.5 w-full rounded-full bg-[#0d0f13] overflow-hidden">
                <div
                  className="h-full bg-[#38bdf8] transition-[width] duration-75"
                  style={{ width: `${Math.min(100, audioLevels.original * 100)}%` }}
                />
              </div>
            </div>

            {/* Reaction audio */}
            <div className="pt-4 border-t border-white/[0.07] space-y-2.5">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="w-1.5 h-3 rounded-full bg-[#f43f5e]" />
                  <h3 className="text-xs font-semibold text-white">Reaction Audio</h3>
                </div>
                <button
                  type="button"
                  onClick={() => onUpdateSettings({ reactionMuted: !settings.reactionMuted })}
                  aria-label="Toggle reaction audio mute"
                  className="p-1.5 rounded-md text-[#949ba8] hover:text-white hover:bg-white/[0.07] cursor-pointer"
                >
                  {settings.reactionMuted ? (
                    <VolumeX className="w-3.5 h-3.5 text-[#f43f5e]" />
                  ) : (
                    <Volume2 className="w-3.5 h-3.5" />
                  )}
                </button>
              </div>
              <SliderRow
                label="Volume"
                value={settings.reactionMuted ? 0 : settings.reactionVolume}
                display={settings.reactionMuted ? 'Muted' : `${Math.round(settings.reactionVolume * 100)}%`}
                min={0}
                max={1.5}
                step={0.05}
                onChange={(reactionVolume) => onUpdateSettings({ reactionVolume, reactionMuted: false })}
                accent
              />
              <div className="h-1.5 w-full rounded-full bg-[#0d0f13] overflow-hidden">
                <div
                  className="h-full bg-[#f43f5e] transition-[width] duration-75"
                  style={{ width: `${Math.min(100, audioLevels.reaction * 100)}%` }}
                />
              </div>
            </div>

            {/* Background Music */}
            <div className="pt-4 border-t border-white/[0.07] space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="w-1.5 h-3 rounded-full bg-emerald-400" />
                  <h3 className="text-xs font-semibold text-white">Background Music</h3>
                </div>
                <button
                  type="button"
                  onClick={() => onUpdateSettings({ musicMuted: !settings.musicMuted })}
                  aria-label="Toggle background music mute"
                  className="p-1.5 rounded-md text-[#949ba8] hover:text-white hover:bg-white/[0.07] cursor-pointer"
                >
                  {settings.musicMuted ? (
                    <VolumeX className="w-3.5 h-3.5 text-[#f43f5e]" />
                  ) : (
                    <Volume2 className="w-3.5 h-3.5" />
                  )}
                </button>
              </div>
              {musicTrack ? (
                <>
                  <SliderRow
                    label="Music volume"
                    value={settings.musicMuted ? 0 : settings.musicVolume}
                    display={settings.musicMuted ? 'Muted' : `${Math.round(settings.musicVolume * 100)}%`}
                    min={0}
                    max={1}
                    step={0.02}
                    onChange={(musicVolume) => onUpdateSettings({ musicVolume, musicMuted: false })}
                  />
                  <ToggleRow
                    label="Loop music track"
                    checked={settings.musicLoop}
                    onChange={(musicLoop) => onUpdateSettings({ musicLoop })}
                  />
                  <ToggleRow
                    label="Smart audio ducking"
                    description={
                      audioLevels.duckingActive
                        ? 'Currently lowering music for speech'
                        : 'Automatically lowers music during speech'
                    }
                    checked={settings.duckingEnabled}
                    onChange={(duckingEnabled) => onUpdateSettings({ duckingEnabled })}
                  />
                  {settings.duckingEnabled && (
                    <SliderRow
                      label="Ducking reduction"
                      value={settings.duckingAmount}
                      display={`-${Math.round(settings.duckingAmount * 100)}%`}
                      min={0.2}
                      max={0.9}
                      step={0.05}
                      onChange={(duckingAmount) => onUpdateSettings({ duckingAmount })}
                    />
                  )}
                </>
              ) : (
                <p className="text-xs text-[#7e8694] leading-relaxed">
                  Add an optional audio track from the left panel to enable music mixing and speech
                  ducking.
                </p>
              )}
            </div>

            {/* Master Fades & Limiter */}
            <div className="pt-4 border-t border-white/[0.07] space-y-3.5">
              <h3 className="text-xs font-semibold text-white">Master Polish</h3>
              <SliderRow
                label="Fade in"
                value={settings.fadeIn}
                display={`${settings.fadeIn.toFixed(1)}s`}
                min={0}
                max={4}
                step={0.1}
                onChange={(fadeIn) => onUpdateSettings({ fadeIn })}
              />
              <SliderRow
                label="Fade out"
                value={settings.fadeOut}
                display={`${settings.fadeOut.toFixed(1)}s`}
                min={0}
                max={4}
                step={0.1}
                onChange={(fadeOut) => onUpdateSettings({ fadeOut })}
              />
              <ToggleRow
                label="Prevent audio clipping"
                description="Applies a gentle peak limiter on the final mix"
                checked={settings.limiterEnabled}
                onChange={(limiterEnabled) => onUpdateSettings({ limiterEnabled })}
              />
            </div>
          </>
        )}

        {activeTab === 'sync' && (
          <>
            <div className="space-y-2.5">
              <h3 className="text-xs font-semibold text-white">Reaction Playback Mode</h3>
              <p className="text-[11px] text-[#7e8694] leading-relaxed">
                Choose how the reaction clip fills the duration of the original video.
              </p>
              <div className="space-y-1.5 pt-1">
                {REACTION_MODES.map((m) => {
                  const active = settings.reactionMode === m.id;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => onUpdateSettings({ reactionMode: m.id })}
                      className={`w-full text-left p-2.5 rounded-lg border transition-colors cursor-pointer ${
                        active
                          ? 'border-[#f43f5e] bg-[#f43f5e]/[0.08]'
                          : 'border-white/[0.08] bg-[#181b22] hover:border-white/[0.18]'
                      }`}
                    >
                      <span className="block text-xs font-medium text-white">{m.title}</span>
                      <span className="block text-[11px] text-[#8d95a4] mt-0.5">{m.desc}</span>
                    </button>
                  );
                })}
              </div>
              {settings.reactionMode === 'repeat' && (
                <div className="pt-2">
                  <SliderRow
                    label="Pause between repeats"
                    value={settings.repeatGapSeconds}
                    display={`${settings.repeatGapSeconds.toFixed(1)}s`}
                    min={0.1}
                    max={2.5}
                    step={0.1}
                    onChange={(repeatGapSeconds) => onUpdateSettings({ repeatGapSeconds })}
                  />
                </div>
              )}
            </div>

            <div className="pt-4 border-t border-white/[0.07] space-y-3">
              <h3 className="text-xs font-semibold text-white">Output Duration</h3>
              <div className="grid grid-cols-3 gap-1 p-1 rounded-lg bg-[#0d0f13]">
                {(
                  [
                    { id: 'original', label: 'Original' },
                    { id: 'reaction', label: 'Reaction' },
                    { id: 'custom', label: 'Custom' },
                  ] as Array<{ id: DurationMode; label: string }>
                ).map((d) => (
                  <button
                    key={d.id}
                    type="button"
                    onClick={() => onUpdateSettings({ durationMode: d.id })}
                    className={`py-1.5 rounded text-[11px] font-medium cursor-pointer ${
                      settings.durationMode === d.id
                        ? 'bg-[#232730] text-white'
                        : 'text-[#848c9a] hover:text-white'
                    }`}
                  >
                    {d.label}
                  </button>
                ))}
              </div>
              {settings.durationMode === 'custom' && (
                <SliderRow
                  label="Target duration"
                  value={settings.customDuration}
                  display={formatTime(settings.customDuration)}
                  min={3}
                  max={300}
                  step={1}
                  onChange={(customDuration) => onUpdateSettings({ customDuration })}
                  accent
                />
              )}
            </div>

            {/* Independent Trim Controls */}
            {reactionClip && (
              <div className="pt-4 border-t border-white/[0.07] space-y-3">
                <h3 className="text-xs font-semibold text-white">Reaction Timing</h3>
                <SliderRow
                  label="Start offset"
                  value={settings.reactionTrim.startOffset}
                  display={`${settings.reactionTrim.startOffset.toFixed(1)}s`}
                  min={0}
                  max={Math.max(5, Math.min(30, outputDuration))}
                  step={0.1}
                  onChange={(startOffset) =>
                    onUpdateSettings({
                      reactionTrim: { ...settings.reactionTrim, startOffset },
                    })
                  }
                />
                <SliderRow
                  label="Trim start"
                  value={settings.reactionTrim.trimIn}
                  display={`${settings.reactionTrim.trimIn.toFixed(1)}s`}
                  min={0}
                  max={Math.max(0.1, reactionClip.duration - 0.5)}
                  step={0.1}
                  onChange={(trimIn) =>
                    onUpdateSettings({
                      reactionTrim: { ...settings.reactionTrim, trimIn },
                    })
                  }
                />
                <SliderRow
                  label="Trim end"
                  value={settings.reactionTrim.trimOut > 0 ? settings.reactionTrim.trimOut : reactionClip.duration}
                  display={`${(settings.reactionTrim.trimOut > 0 ? settings.reactionTrim.trimOut : reactionClip.duration).toFixed(1)}s`}
                  min={Math.min(reactionClip.duration, settings.reactionTrim.trimIn + 0.3)}
                  max={reactionClip.duration}
                  step={0.1}
                  onChange={(trimOut) =>
                    onUpdateSettings({
                      reactionTrim: { ...settings.reactionTrim, trimOut },
                    })
                  }
                />
              </div>
            )}

            {originalClip && (
              <div className="pt-4 border-t border-white/[0.07] space-y-3">
                <h3 className="text-xs font-semibold text-white">Original Timing</h3>
                <SliderRow
                  label="Start offset"
                  value={settings.originalTrim.startOffset}
                  display={`${settings.originalTrim.startOffset.toFixed(1)}s`}
                  min={0}
                  max={10}
                  step={0.1}
                  onChange={(startOffset) =>
                    onUpdateSettings({
                      originalTrim: { ...settings.originalTrim, startOffset },
                    })
                  }
                />
                <SliderRow
                  label="Trim start"
                  value={settings.originalTrim.trimIn}
                  display={`${settings.originalTrim.trimIn.toFixed(1)}s`}
                  min={0}
                  max={Math.max(0.1, originalClip.duration - 0.5)}
                  step={0.1}
                  onChange={(trimIn) =>
                    onUpdateSettings({
                      originalTrim: { ...settings.originalTrim, trimIn },
                    })
                  }
                />
                <SliderRow
                  label="Trim end"
                  value={settings.originalTrim.trimOut > 0 ? settings.originalTrim.trimOut : originalClip.duration}
                  display={`${(settings.originalTrim.trimOut > 0 ? settings.originalTrim.trimOut : originalClip.duration).toFixed(1)}s`}
                  min={Math.min(originalClip.duration, settings.originalTrim.trimIn + 0.3)}
                  max={originalClip.duration}
                  step={0.1}
                  onChange={(trimOut) =>
                    onUpdateSettings({
                      originalTrim: { ...settings.originalTrim, trimOut },
                    })
                  }
                />
              </div>
            )}
          </>
        )}

        {activeTab === 'export' && (
          <div className="space-y-4">
            <div className="space-y-2.5">
              <h3 className="text-xs font-semibold text-white">Resolution</h3>
              <div className="grid grid-cols-2 gap-2">
                {[
                  { label: '1080 × 1920', sub: 'TikTok Full HD', w: 1080, h: 1920 },
                  { label: '720 × 1280', sub: 'Fast Draft HD', w: 720, h: 1280 },
                ].map((res) => {
                  const active = exportConfig.width === res.w;
                  return (
                    <button
                      key={res.w}
                      type="button"
                      onClick={() => onUpdateExportConfig({ width: res.w, height: res.h })}
                      className={`p-2.5 rounded-lg border text-left cursor-pointer transition-colors ${
                        active
                          ? 'border-[#f43f5e] bg-[#f43f5e]/[0.08]'
                          : 'border-white/[0.08] bg-[#181b22] hover:border-white/[0.2]'
                      }`}
                    >
                      <span className="block font-mono text-xs font-semibold text-white tabular-nums">
                        {res.label}
                      </span>
                      <span className="block text-[10px] text-[#8d95a4] mt-0.5">{res.sub}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-2.5">
              <h3 className="text-xs font-semibold text-white">Frame Rate</h3>
              <div className="grid grid-cols-2 gap-2">
                {([30, 60] as const).map((fps) => (
                  <button
                    key={fps}
                    type="button"
                    onClick={() => onUpdateExportConfig({ fps })}
                    className={`py-2 px-3 rounded-lg border font-mono text-xs font-semibold tabular-nums cursor-pointer transition-colors ${
                      exportConfig.fps === fps
                        ? 'border-[#f43f5e] bg-[#f43f5e]/[0.08] text-white'
                        : 'border-white/[0.08] bg-[#181b22] text-[#949ba8] hover:text-white'
                    }`}
                  >
                    {fps} FPS
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2.5">
              <h3 className="text-xs font-semibold text-white">Quality Bitrate</h3>
              <div className="grid grid-cols-3 gap-1.5">
                {[
                  { label: 'Standard', sub: '8 Mbps', rate: 8_000_000 },
                  { label: 'High', sub: '12 Mbps', rate: 12_000_000 },
                  { label: 'Ultra', sub: '18 Mbps', rate: 18_000_000 },
                ].map((q) => (
                  <button
                    key={q.rate}
                    type="button"
                    onClick={() => onUpdateExportConfig({ videoBitrate: q.rate })}
                    className={`py-2 px-1 rounded-lg border text-center cursor-pointer transition-colors ${
                      exportConfig.videoBitrate === q.rate
                        ? 'border-[#f43f5e] bg-[#f43f5e]/[0.08]'
                        : 'border-white/[0.08] bg-[#181b22] hover:border-white/[0.2]'
                    }`}
                  >
                    <span className="block text-xs font-medium text-white">{q.label}</span>
                    <span className="block font-mono text-[10px] text-[#8d95a4] tabular-nums mt-0.5">
                      {q.sub}
                    </span>
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <h3 className="text-xs font-semibold text-white">Rendering Engine</h3>
              <select
                value={exportConfig.engine}
                onChange={(e) =>
                  onUpdateExportConfig({ engine: e.target.value as ExportEnginePreference })
                }
                className="w-full rounded-lg bg-[#181b22] border border-white/[0.1] px-3 py-2 text-xs text-white focus:outline-none focus:border-[#f43f5e]"
              >
                <option value="auto">Auto (WebCodecs MP4 → FFmpeg fallback)</option>
                <option value="webcodecs">Fast WebCodecs MP4 (H.264)</option>
                <option value="ffmpeg">FFmpeg.wasm (Guaranteed H.264 / AAC MP4)</option>
                <option value="mediarecorder">Real-Time Browser Capture</option>
              </select>
              <p className="text-[11px] text-[#7e8694] leading-relaxed">
                All rendering runs locally inside your browser. Nothing is uploaded to an external
                server.
              </p>
            </div>

            <div className="pt-3 border-t border-white/[0.07] space-y-1.5 text-xs">
              <div className="flex justify-between text-[#949ba8]">
                <span>Format</span>
                <span className="font-mono text-white">MP4 · H.264 / AAC</span>
              </div>
              <div className="flex justify-between text-[#949ba8]">
                <span>Duration</span>
                <span className="font-mono tabular-nums text-white">{formatTime(outputDuration, true)}</span>
              </div>
              <div className="flex justify-between text-[#949ba8]">
                <span>Estimated size</span>
                <span className="font-mono tabular-nums text-white">~{formatBytes(estimatedBytes)}</span>
              </div>
            </div>

            <button
              type="button"
              onClick={onStartExport}
              disabled={isExporting || (!reactionClip && !originalClip)}
              className="w-full py-3 px-4 rounded-xl bg-[#f43f5e] hover:bg-[#fb5571] disabled:bg-white/[0.08] disabled:text-[#626977] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <Download className="w-4 h-4" />
              <span>{isExporting ? 'Rendering video…' : 'Export Video'}</span>
            </button>
          </div>
        )}
      </div>
    </aside>
  );
}
