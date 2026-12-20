import React, { useRef, useState } from 'react';
import { ArrowRight, Check, Film, Loader2, Play, Upload, X } from 'lucide-react';
import { MediaClip } from '../types/editor';
import { formatBytes, formatTime } from '../lib/presets';

interface UploadStageProps {
  reactionClip: MediaClip | null;
  originalClip: MediaClip | null;
  loadingRole: 'reaction' | 'original' | 'samples' | null;
  loadingProgress: number;
  error: string | null;
  onClearError: () => void;
  onSelectFile: (role: 'reaction' | 'original', file: File) => void;
  onClearClip: (role: 'reaction' | 'original') => void;
  onLoadSamples: () => void;
  onOpenEditor: () => void;
}

export function UploadStage({
  reactionClip,
  originalClip,
  loadingRole,
  loadingProgress,
  error,
  onClearError,
  onSelectFile,
  onClearClip,
  onLoadSamples,
  onOpenEditor,
}: UploadStageProps) {
  const [dragOver, setDragOver] = useState<'reaction' | 'original' | null>(null);
  const reactInputRef = useRef<HTMLInputElement>(null);
  const origInputRef = useRef<HTMLInputElement>(null);

  const handleDrop = (role: 'reaction' | 'original', e: React.DragEvent) => {
    e.preventDefault();
    setDragOver(null);
    const file = e.dataTransfer.files?.[0];
    if (file) onSelectFile(role, file);
  };

  const renderSlot = (
    role: 'reaction' | 'original',
    indexLabel: string,
    title: string,
    subtitle: string,
    clip: MediaClip | null,
    inputRef: React.RefObject<HTMLInputElement | null>
  ) => {
    const isOver = dragOver === role;
    const isBusy = loadingRole === role;

    return (
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragOver(role);
        }}
        onDragLeave={() => setDragOver(null)}
        onDrop={(e) => handleDrop(role, e)}
        className={`relative rounded-xl border transition-colors p-5 flex flex-col justify-between min-h-[248px] ${
          isOver
            ? 'border-[#f43f5e] bg-[#f43f5e]/[0.06]'
            : clip
              ? 'border-white/[0.12] bg-[#161920]'
              : 'border-dashed border-white/[0.14] bg-[#13151a] hover:border-white/[0.24] hover:bg-[#171a21]'
        }`}
      >
        <input
          ref={inputRef}
          type="file"
          accept="video/*,.mp4,.mov,.webm,.m4v,.mkv"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) onSelectFile(role, file);
            e.target.value = '';
          }}
        />

        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-xs font-medium text-[#949ba8]">{indexLabel}</p>
            <h3 className="font-display text-lg font-semibold text-white mt-0.5">{title}</h3>
            <p className="text-xs text-[#7e8694] mt-1 leading-relaxed">{subtitle}</p>
          </div>
          {clip && (
            <button
              type="button"
              onClick={() => onClearClip(role)}
              aria-label={`Remove ${title}`}
              className="p-1.5 rounded-md text-[#949ba8] hover:text-white hover:bg-white/[0.08] transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        {isBusy ? (
          <div className="mt-6 space-y-2.5">
            <div className="flex items-center justify-between text-xs text-[#cbd1dc]">
              <span className="inline-flex items-center gap-2">
                <Loader2 className="w-3.5 h-3.5 animate-spin text-[#f43f5e]" />
                Reading video metadata…
              </span>
              <span className="font-mono tabular-nums text-[#949ba8]">{loadingProgress}%</span>
            </div>
            <div className="h-1.5 w-full rounded-full bg-white/[0.08] overflow-hidden">
              <div
                className="h-full bg-[#f43f5e] transition-all duration-150"
                style={{ width: `${loadingProgress}%` }}
              />
            </div>
          </div>
        ) : clip ? (
          <div className="mt-5 flex items-center gap-3.5">
            <div className="w-20 h-14 rounded-lg overflow-hidden bg-black shrink-0 border border-white/[0.08]">
              {clip.thumbnailUrl ? (
                <img
                  src={clip.thumbnailUrl}
                  alt={clip.name}
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="w-full h-full flex items-center justify-center text-[#626977]">
                  <Film className="w-5 h-5" />
                </div>
              )}
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium text-white truncate">{clip.name}</p>
              <p className="text-xs text-[#949ba8] font-mono tabular-nums mt-0.5 truncate">
                {formatTime(clip.duration)} · {clip.width}×{clip.height} · {formatBytes(clip.size)}
              </p>
              <button
                type="button"
                onClick={() => inputRef.current?.click()}
                className="mt-1.5 text-xs font-medium text-[#f43f5e] hover:text-[#fb5571] transition-colors cursor-pointer"
              >
                Replace video
              </button>
            </div>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            className="mt-6 w-full py-3.5 px-4 rounded-lg bg-white/[0.05] hover:bg-white/[0.09] text-sm font-medium text-[#e4e7ec] transition-colors flex items-center justify-center gap-2 cursor-pointer"
          >
            <Upload className="w-4 h-4 text-[#949ba8]" />
            <span>Choose or drop video</span>
          </button>
        )}
      </div>
    );
  };

  const hasBoth = Boolean(reactionClip && originalClip);
  const hasAny = Boolean(reactionClip || originalClip);

  return (
    <main className="flex-1 overflow-y-auto studio-scroll">
      <div className="max-w-[1160px] mx-auto px-6 py-10 lg:py-16">
        <div className="grid grid-cols-1 lg:grid-cols-[1fr_300px] gap-10 lg:gap-14 items-center">
          {/* Left: Workflow intro + dual drop zones */}
          <div>
            <h1 className="font-display text-3xl sm:text-4xl font-semibold tracking-tight text-white [text-wrap:balance] leading-[1.15]">
              Turn two videos into a polished TikTok reaction
            </h1>
            <p className="text-[15px] text-[#949ba8] mt-3 max-w-xl leading-relaxed">
              Upload a reaction clip and the original video. SplitReact stacks both into a crisp
              9:16 frame, syncs playback and looping, balances audio, and exports locally in your
              browser.
            </p>

            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#7e8694] mt-4">
              <span>1080 × 1920 MP4</span>
              <span aria-hidden="true">·</span>
              <span>Local browser processing</span>
              <span aria-hidden="true">·</span>
              <span>Auto-loop &amp; audio ducking</span>
            </div>

            {error && (
              <div className="mt-5 rounded-lg border border-red-500/30 bg-red-500/[0.08] px-4 py-3 text-sm text-red-200 flex items-start justify-between gap-3">
                <span>{error}</span>
                <button
                  type="button"
                  onClick={onClearError}
                  aria-label="Dismiss error"
                  className="text-red-300 hover:text-white cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            )}

            <div className="mt-7 grid grid-cols-1 sm:grid-cols-2 gap-4">
              {renderSlot(
                'reaction',
                'Top panel',
                'Reaction Video',
                'Commentary, facial expressions, or short clips. Loops or freezes automatically.',
                reactionClip,
                reactInputRef
              )}
              {renderSlot(
                'original',
                'Bottom panel',
                'Original Content',
                'Main video being reacted to. Sets the default timeline duration and audio.',
                originalClip,
                origInputRef
              )}
            </div>

            <div className="mt-6 flex flex-wrap items-center gap-3">
              {hasAny && (
                <button
                  type="button"
                  onClick={onOpenEditor}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#f43f5e] hover:bg-[#fb5571] text-white text-sm font-semibold transition-colors cursor-pointer"
                >
                  <span>{hasBoth ? 'Open Studio Editor' : 'Continue to Editor'}</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              )}

              <button
                type="button"
                onClick={onLoadSamples}
                disabled={loadingRole !== null}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#1a1d24] hover:bg-[#232730] border border-white/[0.1] text-sm font-medium text-[#e4e7ec] transition-colors cursor-pointer disabled:opacity-50"
              >
                {loadingRole === 'samples' ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin text-[#f43f5e]" />
                    <span>Preparing sample clips…</span>
                  </>
                ) : (
                  <>
                    <Play className="w-3.5 h-3.5 text-[#f43f5e]" />
                    <span>Try with sample videos</span>
                  </>
                )}
              </button>
            </div>
          </div>

          {/* Right: Crisp 9:16 stacked output schematic preview */}
          <div className="hidden lg:flex flex-col items-center">
            <div className="w-[268px] aspect-[9/16] rounded-[28px] bg-[#111318] border border-white/[0.1] p-3 flex flex-col gap-2.5 shadow-2xl shadow-black/50">
              <div
                className={`flex-[46] rounded-[18px] overflow-hidden relative flex flex-col items-center justify-center border transition-colors ${
                  reactionClip
                    ? 'border-[#f43f5e]/50 bg-[#1a1d24]'
                    : 'border-white/[0.08] bg-gradient-to-b from-[#1e1f27] to-[#15171e]'
                }`}
              >
                {reactionClip?.thumbnailUrl ? (
                  <img
                    src={reactionClip.thumbnailUrl}
                    alt="Reaction top preview"
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <>
                    <span className="text-xs font-medium text-white/75">Top · Reaction</span>
                    <span className="text-[11px] text-[#7e8694] mt-1">Auto-centered crop</span>
                  </>
                )}
                {reactionClip && (
                  <div className="absolute top-2.5 right-2.5 w-6 h-6 rounded-full bg-[#f43f5e] text-white flex items-center justify-center">
                    <Check className="w-3.5 h-3.5" />
                  </div>
                )}
              </div>

              <div className="h-[2px] w-2/3 mx-auto rounded-full bg-gradient-to-r from-transparent via-[#f43f5e] to-transparent" />

              <div
                className={`flex-[54] rounded-[18px] overflow-hidden relative flex flex-col items-center justify-center border transition-colors ${
                  originalClip
                    ? 'border-sky-400/40 bg-[#1a1d24]'
                    : 'border-white/[0.08] bg-gradient-to-b from-[#161a24] to-[#10131a]'
                }`}
              >
                {originalClip?.thumbnailUrl ? (
                  <img
                    src={originalClip.thumbnailUrl}
                    alt="Original bottom preview"
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <>
                    <span className="text-xs font-medium text-white/75">Bottom · Original</span>
                    <span className="text-[11px] text-[#7e8694] mt-1">Full audio preserved</span>
                  </>
                )}
                {originalClip && (
                  <div className="absolute top-2.5 right-2.5 w-6 h-6 rounded-full bg-sky-500 text-white flex items-center justify-center">
                    <Check className="w-3.5 h-3.5" />
                  </div>
                )}
              </div>

              <div className="h-1 w-full rounded-full bg-white/[0.08] overflow-hidden mt-0.5">
                <div className="h-full w-2/5 bg-[#f43f5e]" />
              </div>
            </div>
            <p className="text-xs text-[#7e8694] mt-3.5 font-mono tabular-nums">
              1080 × 1920 · 9:16 vertical
            </p>
          </div>
        </div>
      </div>
    </main>
  );
}
