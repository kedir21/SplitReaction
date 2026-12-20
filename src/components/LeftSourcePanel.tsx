import React, { useRef, useState } from 'react';
import {
  ArrowUpDown,
  Film,
  Loader2,
  Music,
  Play,
  RefreshCw,
  Trash2,
  Upload,
} from 'lucide-react';
import { AudioTrack, MediaClip } from '../types/editor';
import { formatBytes, formatTime } from '../lib/presets';

interface LeftSourcePanelProps {
  reactionClip: MediaClip | null;
  originalClip: MediaClip | null;
  musicTrack: AudioTrack | null;
  swapped: boolean;
  loadingRole: 'reaction' | 'original' | 'samples' | null;
  onSelectFile: (role: 'reaction' | 'original', file: File) => void;
  onClearClip: (role: 'reaction' | 'original') => void;
  onSwapRoles: () => void;
  onSelectMusic: (file: File) => void;
  onClearMusic: () => void;
  onLoadSamples: () => void;
}

export function LeftSourcePanel({
  reactionClip,
  originalClip,
  musicTrack,
  swapped,
  loadingRole,
  onSelectFile,
  onClearClip,
  onSwapRoles,
  onSelectMusic,
  onClearMusic,
  onLoadSamples,
}: LeftSourcePanelProps) {
  const reactInputRef = useRef<HTMLInputElement>(null);
  const origInputRef = useRef<HTMLInputElement>(null);
  const musicInputRef = useRef<HTMLInputElement>(null);
  const [dragOver, setDragOver] = useState<'reaction' | 'original' | 'music' | null>(null);

  const renderVideoCard = (
    role: 'reaction' | 'original',
    clip: MediaClip | null,
    positionLabel: string,
    title: string,
    accentHex: string,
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
        onDrop={(e) => {
          e.preventDefault();
          setDragOver(null);
          const f = e.dataTransfer.files?.[0];
          if (f) onSelectFile(role, f);
        }}
        className={`rounded-xl border transition-colors p-3 ${
          isOver
            ? 'border-[#f43f5e] bg-[#f43f5e]/[0.07]'
            : 'border-white/[0.08] bg-[#181b22]'
        }`}
      >
        <input
          ref={inputRef}
          type="file"
          accept="video/*,.mp4,.mov,.webm,.m4v,.mkv"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) onSelectFile(role, f);
            e.target.value = '';
          }}
        />

        <div className="flex items-center justify-between mb-2">
          <div className="flex items-center gap-2 min-w-0">
            <span
              className="w-1.5 h-3.5 rounded-full shrink-0"
              style={{ backgroundColor: accentHex }}
            />
            <span className="text-xs font-semibold text-white truncate">{title}</span>
          </div>
          <span className="text-[11px] text-[#7e8694] whitespace-nowrap shrink-0">
            {positionLabel}
          </span>
        </div>

        {isBusy ? (
          <div className="h-24 rounded-lg bg-black/30 flex flex-col items-center justify-center gap-2 text-xs text-[#949ba8]">
            <Loader2 className="w-4 h-4 animate-spin text-[#f43f5e]" />
            <span>Loading clip…</span>
          </div>
        ) : clip ? (
          <div>
            <div className="relative aspect-[16/9] rounded-lg overflow-hidden bg-black border border-white/[0.06]">
              {clip.thumbnailUrl ? (
                <img
                  src={clip.thumbnailUrl}
                  alt={clip.name}
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="w-full h-full flex items-center justify-center text-[#5c6372]">
                  <Film className="w-6 h-6" />
                </div>
              )}
            </div>
            <p className="text-xs font-medium text-white truncate mt-2.5" title={clip.name}>
              {clip.name}
            </p>
            <p className="text-[11px] text-[#8d95a4] font-mono tabular-nums mt-0.5 truncate">
              {formatTime(clip.duration)} · {clip.width}×{clip.height} · {formatBytes(clip.size)}
            </p>
            <div className="mt-2.5 flex items-center gap-2">
              <button
                type="button"
                onClick={() => inputRef.current?.click()}
                className="flex-1 inline-flex items-center justify-center gap-1.5 py-1.5 px-2.5 rounded-md bg-white/[0.06] hover:bg-white/[0.11] text-[11px] font-medium text-[#e4e7ec] transition-colors cursor-pointer whitespace-nowrap"
              >
                <RefreshCw className="w-3 h-3" />
                Replace
              </button>
              <button
                type="button"
                onClick={() => onClearClip(role)}
                aria-label={`Remove ${title}`}
                className="p-1.5 rounded-md bg-white/[0.04] hover:bg-red-500/20 text-[#949ba8] hover:text-red-300 transition-colors cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            className="w-full h-24 rounded-lg border border-dashed border-white/[0.14] hover:border-white/[0.28] bg-black/20 hover:bg-black/35 transition-colors flex flex-col items-center justify-center gap-1.5 text-xs text-[#949ba8] hover:text-white cursor-pointer"
          >
            <Upload className="w-4 h-4" />
            <span>Drop or upload video</span>
          </button>
        )}
      </div>
    );
  };

  return (
    <aside className="flex flex-col gap-3 p-3.5 h-full overflow-y-auto studio-scroll bg-[#13151a]">
      <div className="flex items-center justify-between px-0.5">
        <h2 className="text-xs font-semibold text-[#cbd1dc]">Source Videos</h2>
        <button
          type="button"
          onClick={onSwapRoles}
          className="inline-flex items-center gap-1 text-[11px] font-medium text-[#949ba8] hover:text-white transition-colors cursor-pointer whitespace-nowrap"
          title="Swap top and bottom positions"
        >
          <ArrowUpDown className="w-3 h-3" />
          <span>Swap positions</span>
        </button>
      </div>

      {renderVideoCard(
        'reaction',
        reactionClip,
        swapped ? 'Bottom' : 'Top',
        'Reaction Video',
        '#f43f5e',
        reactInputRef
      )}

      {renderVideoCard(
        'original',
        originalClip,
        swapped ? 'Top' : 'Bottom',
        'Original Content',
        '#38bdf8',
        origInputRef
      )}

      {/* Optional Background Music */}
      <div className="pt-2 border-t border-white/[0.07]">
        <h2 className="text-xs font-semibold text-[#cbd1dc] px-0.5 mb-2.5">Background Music</h2>
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragOver('music');
          }}
          onDragLeave={() => setDragOver(null)}
          onDrop={(e) => {
            e.preventDefault();
            setDragOver(null);
            const f = e.dataTransfer.files?.[0];
            if (f) onSelectMusic(f);
          }}
          className={`rounded-xl border transition-colors p-3 ${
            dragOver === 'music'
              ? 'border-emerald-400 bg-emerald-500/[0.08]'
              : 'border-white/[0.08] bg-[#181b22]'
          }`}
        >
          <input
            ref={musicInputRef}
            type="file"
            accept="audio/*,.mp3,.wav,.m4a,.aac,.ogg,.flac"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) onSelectMusic(f);
              e.target.value = '';
            }}
          />

          {musicTrack ? (
            <div className="flex items-start gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-emerald-500/15 text-emerald-400 flex items-center justify-center shrink-0 mt-0.5">
                <Music className="w-4 h-4" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-xs font-medium text-white truncate" title={musicTrack.name}>
                  {musicTrack.name}
                </p>
                <p className="text-[11px] text-[#8d95a4] font-mono tabular-nums mt-0.5">
                  {formatTime(musicTrack.duration)} · {formatBytes(musicTrack.size)}
                </p>
                <div className="mt-2 flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => musicInputRef.current?.click()}
                    className="text-[11px] font-medium text-emerald-400 hover:text-emerald-300 cursor-pointer"
                  >
                    Replace
                  </button>
                  <span className="text-[#4b5160]">·</span>
                  <button
                    type="button"
                    onClick={onClearMusic}
                    className="text-[11px] font-medium text-[#949ba8] hover:text-red-300 cursor-pointer"
                  >
                    Remove
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => musicInputRef.current?.click()}
              className="w-full py-3 px-3 rounded-lg border border-dashed border-white/[0.12] hover:border-white/[0.24] text-xs text-[#949ba8] hover:text-white transition-colors flex items-center justify-center gap-2 cursor-pointer"
            >
              <Music className="w-3.5 h-3.5" />
              <span>Add optional track</span>
            </button>
          )}
        </div>
      </div>

      {(!reactionClip || !originalClip) && (
        <button
          type="button"
          onClick={onLoadSamples}
          disabled={loadingRole !== null}
          className="mt-auto inline-flex items-center justify-center gap-2 py-2.5 px-3 rounded-lg bg-white/[0.05] hover:bg-white/[0.09] text-xs font-medium text-[#cbd1dc] transition-colors cursor-pointer disabled:opacity-50"
        >
          <Play className="w-3.5 h-3.5 text-[#f43f5e]" />
          <span>Load sample clips</span>
        </button>
      )}
    </aside>
  );
}
