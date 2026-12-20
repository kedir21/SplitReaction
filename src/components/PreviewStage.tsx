import React, { useRef, useState } from 'react';
import {
  Maximize2,
  Minimize2,
  Pause,
  Play,
  SkipBack,
  SkipForward,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { EditorSettings, ReactionTimeSample } from '../types/editor';
import { formatTime } from '../lib/presets';

interface PreviewStageProps {
  canvasRef: React.RefObject<HTMLCanvasElement | null>;
  isPlaying: boolean;
  currentTime: number;
  outputDuration: number;
  previewMuted: boolean;
  settings: EditorSettings;
  reactionSample: ReactionTimeSample | null;
  onTogglePlay: () => void;
  onSeek: (t: number) => void;
  onToggleMute: () => void;
  onPanDelta: (role: 'reaction' | 'original', dxNorm: number, dyNorm: number) => void;
  resolutionLabel: string;
}

export function PreviewStage({
  canvasRef,
  isPlaying,
  currentTime,
  outputDuration,
  previewMuted,
  settings,
  reactionSample,
  onTogglePlay,
  onSeek,
  onToggleMute,
  onPanDelta,
  resolutionLabel,
}: PreviewStageProps) {
  const stageRef = useRef<HTMLDivElement>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [dragTarget, setDragTarget] = useState<'reaction' | 'original' | null>(null);
  const lastPtr = useRef<{ x: number; y: number } | null>(null);

  const toggleFullscreen = async () => {
    const el = stageRef.current;
    if (!el) return;
    try {
      if (!document.fullscreenElement) {
        await el.requestFullscreen();
        setIsFullscreen(true);
      } else {
        await document.exitFullscreen();
        setIsFullscreen(false);
      }
    } catch {
      // Ignore fullscreen denial inside sandboxed iframes
    }
  };

  React.useEffect(() => {
    const onFsChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const relY = (e.clientY - rect.top) / Math.max(1, rect.height);
    const isTop = relY < settings.splitRatio;
    const role: 'reaction' | 'original' = isTop
      ? settings.swapped
        ? 'original'
        : 'reaction'
      : settings.swapped
        ? 'reaction'
        : 'original';

    setDragTarget(role);
    lastPtr.current = { x: e.clientX, y: e.clientY };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!dragTarget || !lastPtr.current || !canvasRef.current) return;
    const rect = canvasRef.current.getBoundingClientRect();
    const dx = (e.clientX - lastPtr.current.x) / Math.max(1, rect.width);
    const dy = (e.clientY - lastPtr.current.y) / Math.max(1, rect.height);
    lastPtr.current = { x: e.clientX, y: e.clientY };
    onPanDelta(dragTarget, dx * 2.2, dy * 2.2);
  };

  const handlePointerUp = () => {
    setDragTarget(null);
    lastPtr.current = null;
  };

  const progressPct = outputDuration > 0 ? Math.min(100, (currentTime / outputDuration) * 100) : 0;

  return (
    <section
      ref={stageRef}
      className="relative flex-1 min-w-0 min-h-0 flex flex-col items-center justify-center bg-[#0c0d10] px-4 py-3 overflow-hidden"
    >
      {/* Top quiet info line */}
      <div className="w-full max-w-[520px] flex items-center justify-between text-[11px] text-[#7e8694] mb-2 shrink-0 px-1">
        <span className="font-mono tabular-nums">{resolutionLabel} · 9:16</span>
        <span>
          {dragTarget
            ? `Repositioning ${dragTarget === 'reaction' ? 'Reaction' : 'Original'} crop`
            : reactionSample && reactionSample.cycleIndex > 0 && settings.reactionMode === 'loop'
              ? `Reaction loop #${reactionSample.cycleIndex + 1}`
              : reactionSample?.frozen && settings.reactionMode === 'freeze'
                ? 'Reaction frozen on last frame'
                : 'Drag inside either frame to reposition'}
        </span>
      </div>

      {/* Main 9:16 Canvas Anchor */}
      <div className="relative flex-1 min-h-0 w-full flex items-center justify-center">
        <canvas
          ref={canvasRef}
          width={540}
          height={960}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          className={`h-full max-h-full max-w-full aspect-[9/16] rounded-2xl shadow-2xl shadow-black/70 ring-1 ring-white/[0.09] touch-none ${
            dragTarget ? 'cursor-grabbing' : 'cursor-grab'
          }`}
        />
      </div>

      {/* Transport Controls */}
      <div className="w-full max-w-[460px] mt-3 shrink-0 space-y-2">
        {/* Scrub bar */}
        <div
          role="slider"
          aria-label="Preview timeline"
          aria-valuemin={0}
          aria-valuemax={outputDuration}
          aria-valuenow={currentTime}
          tabIndex={0}
          onClick={(e) => {
            const rect = e.currentTarget.getBoundingClientRect();
            const pct = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
            onSeek(pct * outputDuration);
          }}
          className="h-2.5 flex items-center cursor-pointer group"
        >
          <div className="w-full h-1 rounded-full bg-white/[0.12] relative overflow-visible">
            <div
              className="h-full rounded-full bg-[#f43f5e]"
              style={{ width: `${progressPct}%` }}
            />
            <div
              className="w-3 h-3 rounded-full bg-white shadow absolute top-1/2 -translate-y-1/2 -translate-x-1/2 opacity-0 group-hover:opacity-100 transition-opacity"
              style={{ left: `${progressPct}%` }}
            />
          </div>
        </div>

        <div className="flex items-center justify-between gap-3">
          <div className="font-mono text-xs tabular-nums text-[#cbd1dc] whitespace-nowrap">
            <span className="text-white">{formatTime(currentTime, true)}</span>
            <span className="text-[#5e6574] mx-1">/</span>
            <span className="text-[#8d95a4]">{formatTime(outputDuration, true)}</span>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => onSeek(0)}
              aria-label="Jump to start"
              className="p-2 rounded-lg text-[#949ba8] hover:text-white hover:bg-white/[0.07] transition-colors cursor-pointer"
            >
              <SkipBack className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={onTogglePlay}
              aria-label={isPlaying ? 'Pause' : 'Play'}
              className="w-10 h-10 rounded-full bg-white text-[#0c0d10] hover:bg-[#e5e7eb] flex items-center justify-center transition-transform active:scale-95 cursor-pointer"
            >
              {isPlaying ? (
                <Pause className="w-4 h-4 fill-current" />
              ) : (
                <Play className="w-4 h-4 fill-current ml-0.5" />
              )}
            </button>
            <button
              type="button"
              onClick={() => onSeek(Math.min(outputDuration, currentTime + 5))}
              aria-label="Skip forward 5 seconds"
              className="p-2 rounded-lg text-[#949ba8] hover:text-white hover:bg-white/[0.07] transition-colors cursor-pointer"
            >
              <SkipForward className="w-4 h-4" />
            </button>
          </div>

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={onToggleMute}
              aria-label={previewMuted ? 'Unmute preview' : 'Mute preview'}
              className="p-2 rounded-lg text-[#949ba8] hover:text-white hover:bg-white/[0.07] transition-colors cursor-pointer"
            >
              {previewMuted ? <VolumeX className="w-4 h-4 text-[#f43f5e]" /> : <Volume2 className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={toggleFullscreen}
              aria-label={isFullscreen ? 'Exit fullscreen' : 'Fullscreen preview'}
              className="p-2 rounded-lg text-[#949ba8] hover:text-white hover:bg-white/[0.07] transition-colors cursor-pointer"
            >
              {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
