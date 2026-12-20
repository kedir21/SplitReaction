import React, { useMemo, useRef, useState } from 'react';
import { Maximize2, Minus, Music, Plus } from 'lucide-react';
import { AudioTrack, ClipTrimSettings, EditorSettings, MediaClip } from '../types/editor';
import { formatTime, getClipActiveDuration } from '../lib/presets';

interface TimelineProps {
  reactionClip: MediaClip | null;
  originalClip: MediaClip | null;
  musicTrack: AudioTrack | null;
  settings: EditorSettings;
  outputDuration: number;
  currentTime: number;
  onSeek: (t: number) => void;
  onUpdateTrim: (role: 'reaction' | 'original', patch: Partial<ClipTrimSettings>) => void;
}

interface DragState {
  kind: 'playhead' | 'react-start' | 'react-in' | 'react-out' | 'orig-start' | 'orig-in' | 'orig-out';
  startX: number;
  initialOffset: number;
  initialIn: number;
  initialOut: number;
}

function WaveformBars({
  peaks,
  color,
  opacity = 0.7,
}: {
  peaks: number[];
  color: string;
  opacity?: number;
}) {
  if (!peaks || peaks.length === 0) return null;
  return (
    <div className="absolute inset-0 flex items-center gap-[1px] px-1 pointer-events-none overflow-hidden">
      {peaks.map((p, i) => (
        <div
          key={i}
          className="flex-1 min-w-[1px] rounded-full"
          style={{
            height: `${Math.max(10, Math.round(p * 82))}%`,
            backgroundColor: color,
            opacity,
          }}
        />
      ))}
    </div>
  );
}

export function Timeline({
  reactionClip,
  originalClip,
  musicTrack,
  settings,
  outputDuration,
  currentTime,
  onSeek,
  onUpdateTrim,
}: TimelineProps) {
  const [zoom, setZoom] = useState(1); // 1x fits output duration cleanly
  const scrollRef = useRef<HTMLDivElement>(null);
  const trackAreaRef = useRef<HTMLDivElement>(null);
  const [drag, setDrag] = useState<DragState | null>(null);

  const safeDur = Math.max(1, outputDuration);
  const trackWidthPct = Math.max(100, Math.round(zoom * 100));

  // Build tick marks scaled neatly to duration & zoom
  const ticks = useMemo(() => {
    const targetCount = Math.max(5, Math.min(40, Math.round(8 * zoom)));
    const rawStep = safeDur / targetCount;
    const niceSteps = [0.5, 1, 2, 5, 10, 15, 30, 60];
    const step = niceSteps.find((s) => s >= rawStep) || 60;
    const list: number[] = [];
    for (let t = 0; t <= safeDur + 0.001; t += step) {
      list.push(Number(t.toFixed(2)));
    }
    return list;
  }, [safeDur, zoom]);

  const timeFromClientX = (clientX: number): number => {
    const el = trackAreaRef.current;
    if (!el) return 0;
    const rect = el.getBoundingClientRect();
    const frac = Math.max(0, Math.min(1, (clientX - rect.left) / Math.max(1, rect.width)));
    return frac * safeDur;
  };

  const handlePointerDown = (
    e: React.PointerEvent,
    kind: DragState['kind']
  ) => {
    e.stopPropagation();
    const isReact = kind.startsWith('react');
    const trim = isReact ? settings.reactionTrim : settings.originalTrim;
    const clip = isReact ? reactionClip : originalClip;
    const initialOut = clip ? (trim.trimOut > 0 ? trim.trimOut : clip.duration) : 1;

    setDrag({
      kind,
      startX: e.clientX,
      initialOffset: trim.startOffset,
      initialIn: trim.trimIn,
      initialOut,
    });
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);

    if (kind === 'playhead') {
      onSeek(timeFromClientX(e.clientX));
    }
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (!drag || !trackAreaRef.current) return;
    if (drag.kind === 'playhead') {
      onSeek(timeFromClientX(e.clientX));
      return;
    }

    const rect = trackAreaRef.current.getBoundingClientRect();
    const dxSec = ((e.clientX - drag.startX) / Math.max(1, rect.width)) * safeDur;

    if (drag.kind === 'react-start' || drag.kind === 'orig-start') {
      const role = drag.kind === 'react-start' ? 'reaction' : 'original';
      const nextOffset = Math.max(0, Math.min(safeDur - 0.5, drag.initialOffset + dxSec));
      onUpdateTrim(role, { startOffset: Number(nextOffset.toFixed(2)) });
    } else if (drag.kind === 'react-in' || drag.kind === 'orig-in') {
      const role = drag.kind === 'react-in' ? 'reaction' : 'original';
      const nextIn = Math.max(0, Math.min(drag.initialOut - 0.3, drag.initialIn + dxSec));
      onUpdateTrim(role, { trimIn: Number(nextIn.toFixed(2)) });
    } else if (drag.kind === 'react-out' || drag.kind === 'orig-out') {
      const role = drag.kind === 'react-out' ? 'reaction' : 'original';
      const clip = role === 'reaction' ? reactionClip : originalClip;
      if (!clip) return;
      const nextOut = Math.max(drag.initialIn + 0.3, Math.min(clip.duration, drag.initialOut + dxSec));
      onUpdateTrim(role, { trimOut: Number(nextOut.toFixed(2)) });
    }
  };

  const handlePointerUp = () => setDrag(null);

  // Compute repeated / frozen visual segments for the reaction track
  const reactionSegments = useMemo(() => {
    if (!reactionClip) return [];
    const { startOffset, trimIn, trimOut } = settings.reactionTrim;
    const activeLen = getClipActiveDuration(reactionClip.duration, trimIn, trimOut);
    const segs: Array<{ start: number; len: number; kind: 'primary' | 'loop' | 'freeze' }> = [];

    if (settings.reactionMode === 'loop') {
      let cursor = startOffset;
      let idx = 0;
      while (cursor < safeDur - 0.02 && idx < 40) {
        const len = Math.min(activeLen, safeDur - cursor);
        segs.push({ start: cursor, len, kind: idx === 0 ? 'primary' : 'loop' });
        cursor += activeLen;
        idx++;
      }
    } else if (settings.reactionMode === 'repeat') {
      const gap = Math.max(0.05, Math.min(3, settings.repeatGapSeconds || 0.4));
      let cursor = startOffset;
      let idx = 0;
      while (cursor < safeDur - 0.02 && idx < 40) {
        const len = Math.min(activeLen, safeDur - cursor);
        segs.push({ start: cursor, len, kind: idx === 0 ? 'primary' : 'loop' });
        if (cursor + len < safeDur - 0.02) {
          segs.push({ start: cursor + len, len: Math.min(gap, safeDur - (cursor + len)), kind: 'freeze' });
        }
        cursor += activeLen + gap;
        idx++;
      }
    } else if (settings.reactionMode === 'freeze') {
      const len = Math.min(activeLen, Math.max(0, safeDur - startOffset));
      segs.push({ start: startOffset, len, kind: 'primary' });
      if (startOffset + len < safeDur - 0.02) {
        segs.push({ start: startOffset + len, len: safeDur - (startOffset + len), kind: 'freeze' });
      }
    } else {
      const len = Math.min(activeLen, Math.max(0, safeDur - startOffset));
      segs.push({ start: startOffset, len, kind: 'primary' });
    }
    return segs;
  }, [reactionClip, settings.reactionTrim, settings.reactionMode, settings.repeatGapSeconds, safeDur]);

  const origActiveLen = originalClip
    ? getClipActiveDuration(
        originalClip.duration,
        settings.originalTrim.trimIn,
        settings.originalTrim.trimOut
      )
    : 0;

  const playheadPct = Math.max(0, Math.min(100, (currentTime / safeDur) * 100));

  return (
    <footer className="shrink-0 border-t border-white/[0.08] bg-[#111318] flex flex-col select-none">
      {/* Timeline toolbar */}
      <div className="h-9 px-4 border-b border-white/[0.06] flex items-center justify-between gap-4">
        <div className="flex items-center gap-3 text-xs">
          <span className="font-semibold text-[#cbd1dc]">Timeline</span>
          <span className="text-[#5e6574]">·</span>
          <span className="font-mono tabular-nums text-[11px] text-[#8d95a4]">
            {formatTime(currentTime, true)} / {formatTime(safeDur, true)}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setZoom((z) => Math.max(1, Number((z - 0.5).toFixed(1))))}
            aria-label="Zoom out timeline"
            className="p-1 rounded text-[#949ba8] hover:text-white hover:bg-white/[0.08] cursor-pointer"
          >
            <Minus className="w-3.5 h-3.5" />
          </button>
          <input
            type="range"
            min={1}
            max={4}
            step={0.1}
            value={zoom}
            onChange={(e) => setZoom(parseFloat(e.target.value))}
            className="studio-slider w-20"
            aria-label="Timeline zoom"
          />
          <button
            type="button"
            onClick={() => setZoom((z) => Math.min(4, Number((z + 0.5).toFixed(1))))}
            aria-label="Zoom in timeline"
            className="p-1 rounded text-[#949ba8] hover:text-white hover:bg-white/[0.08] cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setZoom(1)}
            className="inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] text-[#949ba8] hover:text-white hover:bg-white/[0.08] cursor-pointer"
            title="Fit timeline to window"
          >
            <Maximize2 className="w-3 h-3" />
            <span>Fit</span>
          </button>
        </div>
      </div>

      {/* Tracks layout: Fixed left labels + scrollable track canvas */}
      <div className="flex min-h-0">
        {/* Track Labels */}
        <div className="w-28 sm:w-32 shrink-0 border-r border-white/[0.06] bg-[#13151a] flex flex-col">
          <div className="h-6 border-b border-white/[0.05]" />
          <div className="h-11 px-3 flex items-center gap-2 border-b border-white/[0.05]">
            <span className="w-1.5 h-4 rounded-full bg-[#f43f5e] shrink-0" />
            <span className="text-[11px] font-medium text-[#e4e7ec] truncate">Reaction</span>
          </div>
          <div className="h-11 px-3 flex items-center gap-2 border-b border-white/[0.05]">
            <span className="w-1.5 h-4 rounded-full bg-[#38bdf8] shrink-0" />
            <span className="text-[11px] font-medium text-[#e4e7ec] truncate">Original</span>
          </div>
          {musicTrack && (
            <div className="h-9 px-3 flex items-center gap-2">
              <Music className="w-3 h-3 text-emerald-400 shrink-0" />
              <span className="text-[11px] font-medium text-[#cbd1dc] truncate">Music</span>
            </div>
          )}
        </div>

        {/* Scrollable Track Area */}
        <div
          ref={scrollRef}
          className="flex-1 overflow-x-auto overflow-y-hidden studio-scroll relative"
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
        >
          <div
            ref={trackAreaRef}
            style={{ width: `${trackWidthPct}%`, minWidth: '100%' }}
            className="relative"
          >
            {/* Time Ruler */}
            <div
              onPointerDown={(e) => handlePointerDown(e, 'playhead')}
              className="h-6 border-b border-white/[0.06] relative cursor-ew-resize bg-[#0f1115]"
            >
              {ticks.map((t) => {
                const leftPct = (t / safeDur) * 100;
                return (
                  <div
                    key={t}
                    className="absolute top-0 bottom-0 border-l border-white/[0.1]"
                    style={{ left: `${leftPct}%` }}
                  >
                    <span className="pl-1 font-mono text-[10px] tabular-nums text-[#7e8694] leading-6 whitespace-nowrap">
                      {formatTime(t)}
                    </span>
                  </div>
                );
              })}
            </div>

            {/* Track 1: Reaction */}
            <div
              onPointerDown={(e) => handlePointerDown(e, 'playhead')}
              className="h-11 border-b border-white/[0.05] relative bg-[#0c0e12]"
            >
              {reactionSegments.map((seg, i) => {
                const left = (seg.start / safeDur) * 100;
                const width = Math.max(0.5, (seg.len / safeDur) * 100);
                if (seg.kind === 'primary') {
                  return (
                    <div
                      key={i}
                      onPointerDown={(e) => handlePointerDown(e, 'react-start')}
                      className="absolute top-1.5 bottom-1.5 rounded-md bg-[#f43f5e]/25 border border-[#f43f5e]/70 overflow-hidden cursor-grab active:cursor-grabbing group"
                      style={{ left: `${left}%`, width: `${width}%` }}
                    >
                      {reactionClip && (
                        <WaveformBars peaks={reactionClip.waveform} color="#fb7185" opacity={0.55} />
                      )}
                      <span className="relative z-10 px-2.5 text-[10px] font-medium text-white truncate block leading-8 pointer-events-none">
                        {reactionClip?.name}
                      </span>
                      {/* Left trim handle */}
                      <div
                        onPointerDown={(e) => handlePointerDown(e, 'react-in')}
                        className="absolute left-0 top-0 bottom-0 w-2 bg-[#f43f5e] hover:w-2.5 cursor-col-resize z-20"
                        title="Trim reaction start"
                      />
                      {/* Right trim handle */}
                      <div
                        onPointerDown={(e) => handlePointerDown(e, 'react-out')}
                        className="absolute right-0 top-0 bottom-0 w-2 bg-[#f43f5e] hover:w-2.5 cursor-col-resize z-20"
                        title="Trim reaction end"
                      />
                    </div>
                  );
                }
                return (
                  <div
                    key={i}
                    className={`absolute top-1.5 bottom-1.5 rounded-md overflow-hidden pointer-events-none ${
                      seg.kind === 'loop'
                        ? 'bg-[#f43f5e]/12 border border-dashed border-[#f43f5e]/45'
                        : 'bg-white/[0.04] border border-dashed border-white/[0.16]'
                    }`}
                    style={{ left: `${left}%`, width: `${width}%` }}
                  >
                    <span className="px-2 text-[10px] text-[#e5a2ae] leading-8 truncate block">
                      {seg.kind === 'loop' ? 'Loop' : 'Hold frame'}
                    </span>
                  </div>
                );
              })}
            </div>

            {/* Track 2: Original */}
            <div
              onPointerDown={(e) => handlePointerDown(e, 'playhead')}
              className="h-11 border-b border-white/[0.05] relative bg-[#0c0e12]"
            >
              {originalClip && (
                <div
                  onPointerDown={(e) => handlePointerDown(e, 'orig-start')}
                  className="absolute top-1.5 bottom-1.5 rounded-md bg-sky-500/20 border border-sky-400/65 overflow-hidden cursor-grab active:cursor-grabbing"
                  style={{
                    left: `${(settings.originalTrim.startOffset / safeDur) * 100}%`,
                    width: `${Math.max(1, (origActiveLen / safeDur) * 100)}%`,
                  }}
                >
                  <WaveformBars peaks={originalClip.waveform} color="#38bdf8" opacity={0.55} />
                  <span className="relative z-10 px-2.5 text-[10px] font-medium text-white truncate block leading-8 pointer-events-none">
                    {originalClip.name}
                  </span>
                  <div
                    onPointerDown={(e) => handlePointerDown(e, 'orig-in')}
                    className="absolute left-0 top-0 bottom-0 w-2 bg-sky-400 cursor-col-resize z-20"
                    title="Trim original start"
                  />
                  <div
                    onPointerDown={(e) => handlePointerDown(e, 'orig-out')}
                    className="absolute right-0 top-0 bottom-0 w-2 bg-sky-400 cursor-col-resize z-20"
                    title="Trim original end"
                  />
                </div>
              )}
            </div>

            {/* Track 3: Optional Music */}
            {musicTrack && (
              <div
                onPointerDown={(e) => handlePointerDown(e, 'playhead')}
                className="h-9 relative bg-[#0c0e12]"
              >
                <div
                  className="absolute top-1.5 bottom-1.5 left-0 rounded-md bg-emerald-500/15 border border-emerald-400/45 overflow-hidden pointer-events-none"
                  style={{
                    width: `${Math.min(100, settings.musicLoop ? 100 : (musicTrack.duration / safeDur) * 100)}%`,
                  }}
                >
                  <WaveformBars peaks={musicTrack.waveform} color="#34d399" opacity={0.55} />
                  <span className="relative z-10 px-2 text-[10px] text-emerald-100 truncate block leading-6">
                    {musicTrack.name}
                    {settings.duckingEnabled ? ' · Auto-duck' : ''}
                  </span>
                </div>
              </div>
            )}

            {/* Global Playhead */}
            <div
              className="absolute top-0 bottom-0 w-[2px] bg-white z-30 pointer-events-none"
              style={{ left: `${playheadPct}%`, transform: 'translateX(-1px)' }}
            >
              <div className="w-2.5 h-2.5 -ml-[4px] bg-white rounded-sm rotate-45 -mt-0.5 shadow" />
            </div>
          </div>
        </div>
      </div>
    </footer>
  );
}
