import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Film, SlidersHorizontal, Layers } from 'lucide-react';
import {
  AudioTrack,
  ClipTrimSettings,
  EditorSettings,
  ExportConfig,
  ExportProgress,
  ExportResult,
  InspectorTab,
  MediaClip,
  ReactionTimeSample,
  VideoCropSettings,
} from './types/editor';
import {
  DEFAULT_SETTINGS,
  computeOutputDuration,
  resolveOriginalTime,
  resolveReactionTime,
} from './lib/presets';
import { composeReactionFrame } from './lib/compositor';
import { LiveAudioMixer } from './lib/audioEngine';
import {
  generateSampleVideos,
  loadAudioTrack,
  probeAndLoadVideoClip,
} from './lib/videoUtils';
import { exportReactionVideo } from './lib/exporter';
import { TopBar } from './components/TopBar';
import { UploadStage } from './components/UploadStage';
import { LeftSourcePanel } from './components/LeftSourcePanel';
import { PreviewStage } from './components/PreviewStage';
import { RightInspectorPanel } from './components/RightInspectorPanel';
import { Timeline } from './components/Timeline';
import { ExportModal } from './components/ExportModal';

const DEFAULT_EXPORT_CONFIG: ExportConfig = {
  width: 1080,
  height: 1920,
  fps: 30,
  videoBitrate: 12_000_000,
  audioBitrate: 192_000,
  engine: 'auto',
  format: 'mp4',
};

export default function App() {
  const [mode, setMode] = useState<'upload' | 'editor'>('upload');
  const [inspectorTab, setInspectorTab] = useState<InspectorTab>('style');
  const [mobileDrawer, setMobileDrawer] = useState<'none' | 'sources' | 'inspector' | 'timeline'>('none');

  // Media sources
  const [reactionClip, setReactionClip] = useState<MediaClip | null>(null);
  const [originalClip, setOriginalClip] = useState<MediaClip | null>(null);
  const [musicTrack, setMusicTrack] = useState<AudioTrack | null>(null);

  const [loadingRole, setLoadingRole] = useState<'reaction' | 'original' | 'samples' | null>(null);
  const [loadingProgress, setLoadingProgress] = useState(0);
  const [mediaError, setMediaError] = useState<string | null>(null);

  // Editor state
  const [settings, setSettings] = useState<EditorSettings>(DEFAULT_SETTINGS);
  const [exportConfig, setExportConfig] = useState<ExportConfig>(DEFAULT_EXPORT_CONFIG);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [previewMuted, setPreviewMuted] = useState(false);
  const [reactionSample, setReactionSample] = useState<ReactionTimeSample | null>(null);
  const [audioLevels, setAudioLevels] = useState({ reaction: 0, original: 0, duckingActive: false });

  // Export state
  const [exportModalOpen, setExportModalOpen] = useState(false);
  const [exportProgress, setExportProgress] = useState<ExportProgress | null>(null);
  const [exportResult, setExportResult] = useState<ExportResult | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);
  const exportAbortRef = useRef<AbortController | null>(null);

  // Media & Canvas Refs
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const reactionVideoRef = useRef<HTMLVideoElement | null>(null);
  const originalVideoRef = useRef<HTMLVideoElement | null>(null);
  const musicAudioRef = useRef<HTMLAudioElement | null>(null);
  const audioMixerRef = useRef<LiveAudioMixer | null>(null);

  // Mutable animation loop refs (avoids stale closures inside RAF)
  const masterTimeRef = useRef(0);
  const isPlayingRef = useRef(false);
  const settingsRef = useRef(settings);
  const reactionClipRef = useRef(reactionClip);
  const originalClipRef = useRef(originalClip);
  const previewMutedRef = useRef(previewMuted);
  const musicTrackRef = useRef(musicTrack);
  const lastUiSyncRef = useRef(0);

  const outputDuration = useMemo(
    () =>
      computeOutputDuration(
        reactionClip?.duration ?? null,
        originalClip?.duration ?? null,
        settings
      ),
    [reactionClip?.duration, originalClip?.duration, settings]
  );
  const outputDurationRef = useRef(outputDuration);

  // Keep refs synchronized
  useEffect(() => {
    settingsRef.current = settings;
  }, [settings]);
  useEffect(() => {
    reactionClipRef.current = reactionClip;
  }, [reactionClip]);
  useEffect(() => {
    originalClipRef.current = originalClip;
  }, [originalClip]);
  useEffect(() => {
    musicTrackRef.current = musicTrack;
  }, [musicTrack]);
  useEffect(() => {
    isPlayingRef.current = isPlaying;
  }, [isPlaying]);
  useEffect(() => {
    previewMutedRef.current = previewMuted;
  }, [previewMuted]);
  useEffect(() => {
    outputDurationRef.current = outputDuration;
    if (masterTimeRef.current > outputDuration) {
      masterTimeRef.current = outputDuration;
      setCurrentTime(outputDuration);
    }
  }, [outputDuration]);

  // Clean up object URLs and audio mixer on unmount
  useEffect(() => {
    return () => {
      audioMixerRef.current?.dispose();
      exportAbortRef.current?.abort();
    };
  }, []);

  // Load media helpers
  const handleSelectFile = useCallback(
    async (role: 'reaction' | 'original', file: File) => {
      setMediaError(null);
      setLoadingRole(role);
      setLoadingProgress(5);
      try {
        const clip = await probeAndLoadVideoClip(file, setLoadingProgress);
        if (role === 'reaction') {
          setReactionClip((prev) => {
            if (prev) URL.revokeObjectURL(prev.url);
            return clip;
          });
          setSettings((s) => ({
            ...s,
            reactionTrim: { startOffset: 0, trimIn: 0, trimOut: clip.duration },
          }));
          if (originalClipRef.current) setMode('editor');
        } else {
          setOriginalClip((prev) => {
            if (prev) URL.revokeObjectURL(prev.url);
            return clip;
          });
          setSettings((s) => ({
            ...s,
            originalTrim: { startOffset: 0, trimIn: 0, trimOut: clip.duration },
          }));
          if (reactionClipRef.current) setMode('editor');
        }
        setIsPlaying(false);
        masterTimeRef.current = 0;
        setCurrentTime(0);
      } catch (err) {
        setMediaError(err instanceof Error ? err.message : 'Could not load video file.');
      } finally {
        setLoadingRole(null);
        setLoadingProgress(0);
      }
    },
    []
  );

  const handleClearClip = useCallback((role: 'reaction' | 'original') => {
    setIsPlaying(false);
    if (role === 'reaction') {
      setReactionClip((prev) => {
        if (prev) URL.revokeObjectURL(prev.url);
        return null;
      });
    } else {
      setOriginalClip((prev) => {
        if (prev) URL.revokeObjectURL(prev.url);
        return null;
      });
    }
  }, []);

  const handleSelectMusic = useCallback(async (file: File) => {
    setMediaError(null);
    try {
      const track = await loadAudioTrack(file);
      setMusicTrack((prev) => {
        if (prev) URL.revokeObjectURL(prev.url);
        return track;
      });
    } catch (err) {
      setMediaError(err instanceof Error ? err.message : 'Could not load audio track.');
    }
  }, []);

  const handleClearMusic = useCallback(() => {
    setMusicTrack((prev) => {
      if (prev) URL.revokeObjectURL(prev.url);
      return null;
    });
  }, []);

  const handleLoadSamples = useCallback(async () => {
    setMediaError(null);
    setLoadingRole('samples');
    try {
      const { reaction, original } = await generateSampleVideos();
      const [rClip, oClip] = await Promise.all([
        probeAndLoadVideoClip(reaction),
        probeAndLoadVideoClip(original),
      ]);
      setReactionClip((prev) => {
        if (prev) URL.revokeObjectURL(prev.url);
        return rClip;
      });
      setOriginalClip((prev) => {
        if (prev) URL.revokeObjectURL(prev.url);
        return oClip;
      });
      setSettings((s) => ({
        ...s,
        reactionTrim: { startOffset: 0, trimIn: 0, trimOut: rClip.duration },
        originalTrim: { startOffset: 0, trimIn: 0, trimOut: oClip.duration },
      }));
      masterTimeRef.current = 0;
      setCurrentTime(0);
      setMode('editor');
    } catch (err) {
      setMediaError(
        err instanceof Error ? err.message : 'Could not generate sample videos in this browser.'
      );
    } finally {
      setLoadingRole(null);
    }
  }, []);

  const updateSettings = useCallback((patch: Partial<EditorSettings>) => {
    setSettings((prev) => ({ ...prev, ...patch }));
  }, []);

  const updateCrop = useCallback((role: 'reaction' | 'original', patch: Partial<VideoCropSettings>) => {
    setSettings((prev) =>
      role === 'reaction'
        ? { ...prev, reactionCrop: { ...prev.reactionCrop, ...patch } }
        : { ...prev, originalCrop: { ...prev.originalCrop, ...patch } }
    );
  }, []);

  const resetCrop = useCallback((role: 'reaction' | 'original') => {
    const def: VideoCropSettings = {
      zoom: 1,
      panX: 0,
      panY: role === 'reaction' ? -0.08 : 0,
      flipX: false,
      fit: 'cover',
    };
    setSettings((prev) =>
      role === 'reaction' ? { ...prev, reactionCrop: def } : { ...prev, originalCrop: def }
    );
  }, []);

  const handlePanDelta = useCallback(
    (role: 'reaction' | 'original', dxNorm: number, dyNorm: number) => {
      setSettings((prev) => {
        const current = role === 'reaction' ? prev.reactionCrop : prev.originalCrop;
        const nextCrop: VideoCropSettings = {
          ...current,
          panX: Math.max(-1, Math.min(1, current.panX + dxNorm)),
          panY: Math.max(-1, Math.min(1, current.panY + dyNorm)),
        };
        return role === 'reaction'
          ? { ...prev, reactionCrop: nextCrop }
          : { ...prev, originalCrop: nextCrop };
      });
    },
    []
  );

  const handleUpdateTrim = useCallback(
    (role: 'reaction' | 'original', patch: Partial<ClipTrimSettings>) => {
      setSettings((prev) =>
        role === 'reaction'
          ? { ...prev, reactionTrim: { ...prev.reactionTrim, ...patch } }
          : { ...prev, originalTrim: { ...prev.originalTrim, ...patch } }
      );
    },
    []
  );

  const ensureAudioReady = useCallback(() => {
    if (!audioMixerRef.current) {
      audioMixerRef.current = new LiveAudioMixer();
    }
    audioMixerRef.current.ensureConnected(
      reactionVideoRef.current,
      originalVideoRef.current,
      musicAudioRef.current
    );
  }, []);

  const handleTogglePlay = useCallback(() => {
    if (!reactionClipRef.current && !originalClipRef.current) return;
    ensureAudioReady();
    if (!isPlayingRef.current && masterTimeRef.current >= outputDurationRef.current - 0.05) {
      masterTimeRef.current = 0;
      setCurrentTime(0);
    }
    setIsPlaying((p) => !p);
  }, [ensureAudioReady]);

  const handleSeek = useCallback((t: number) => {
    const clamped = Math.max(0, Math.min(outputDurationRef.current, t));
    masterTimeRef.current = clamped;
    setCurrentTime(clamped);

    const rEl = reactionVideoRef.current;
    const oEl = originalVideoRef.current;
    const mEl = musicAudioRef.current;
    const rClip = reactionClipRef.current;
    const oClip = originalClipRef.current;
    const s = settingsRef.current;

    if (rEl && rClip) {
      const rs = resolveReactionTime(clamped, rClip.duration, s, outputDurationRef.current);
      if (Math.abs(rEl.currentTime - rs.sourceTime) > 0.03) {
        rEl.currentTime = Math.max(0, Math.min(rClip.duration - 0.02, rs.sourceTime));
      }
    }
    if (oEl && oClip) {
      const os = resolveOriginalTime(clamped, oClip.duration, s);
      if (Math.abs(oEl.currentTime - os.sourceTime) > 0.03) {
        oEl.currentTime = Math.max(0, Math.min(oClip.duration - 0.02, os.sourceTime));
      }
    }
    if (mEl && musicTrackRef.current) {
      const dur = musicTrackRef.current.duration || 1;
      const target = s.musicLoop ? clamped % dur : Math.min(clamped, dur);
      if (Math.abs(mEl.currentTime - target) > 0.15) {
        mEl.currentTime = target;
      }
    }
  }, []);

  // Keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (mode !== 'editor' || exportModalOpen) return;

      if (e.code === 'Space') {
        e.preventDefault();
        handleTogglePlay();
      } else if (e.code === 'ArrowLeft') {
        e.preventDefault();
        handleSeek(masterTimeRef.current - 1);
      } else if (e.code === 'ArrowRight') {
        e.preventDefault();
        handleSeek(masterTimeRef.current + 1);
      } else if (e.key.toLowerCase() === 'm') {
        setPreviewMuted((m) => !m);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mode, exportModalOpen, handleTogglePlay, handleSeek]);

  // Main real-time 60fps synchronization & Canvas render loop
  useEffect(() => {
    if (mode !== 'editor') return;

    let rafId = 0;
    let lastPerf = performance.now();

    const tick = (now: number) => {
      const dt = Math.min(0.1, Math.max(0, (now - lastPerf) / 1000));
      lastPerf = now;

      const playing = isPlayingRef.current;
      const s = settingsRef.current;
      const rClip = reactionClipRef.current;
      const oClip = originalClipRef.current;
      const mTrack = musicTrackRef.current;
      const totalDur = outputDurationRef.current;

      if (playing && !exportModalOpen) {
        masterTimeRef.current += dt;
        if (masterTimeRef.current >= totalDur) {
          masterTimeRef.current = totalDur;
          isPlayingRef.current = false;
          setIsPlaying(false);
        }
      }

      const t = masterTimeRef.current;
      const rEl = reactionVideoRef.current;
      const oEl = originalVideoRef.current;
      const mEl = musicAudioRef.current;

      // Sync Reaction Video element
      let reactVisible = false;
      let reactAudioActive = false;
      let rs: ReactionTimeSample | null = null;
      if (rEl && rClip) {
        rs = resolveReactionTime(t, rClip.duration, s, totalDur);
        reactVisible = rs.visible;
        reactAudioActive = rs.audioActive;
        const safeTarget = Math.max(0, Math.min(rClip.duration - 0.02, rs.sourceTime));

        if (playing && !exportModalOpen && rs.visible && !rs.frozen) {
          if (Math.abs(rEl.currentTime - safeTarget) > 0.28) {
            rEl.currentTime = safeTarget;
          }
          if (rEl.paused) void rEl.play().catch(() => {});
        } else {
          if (!rEl.paused) rEl.pause();
          if (Math.abs(rEl.currentTime - safeTarget) > 0.05) {
            rEl.currentTime = safeTarget;
          }
        }
      } else if (rEl && !rEl.paused) {
        rEl.pause();
      }

      // Sync Original Video element
      let origVisible = false;
      let origAudioActive = false;
      if (oEl && oClip) {
        const os = resolveOriginalTime(t, oClip.duration, s);
        origVisible = os.visible;
        origAudioActive = os.audioActive;
        const safeTarget = Math.max(0, Math.min(oClip.duration - 0.02, os.sourceTime));

        if (playing && !exportModalOpen && os.visible && !os.frozen) {
          if (Math.abs(oEl.currentTime - safeTarget) > 0.28) {
            oEl.currentTime = safeTarget;
          }
          if (oEl.paused) void oEl.play().catch(() => {});
        } else {
          if (!oEl.paused) oEl.pause();
          if (Math.abs(oEl.currentTime - safeTarget) > 0.05) {
            oEl.currentTime = safeTarget;
          }
        }
      } else if (oEl && !oEl.paused) {
        oEl.pause();
      }

      // Sync optional Background Music
      if (mEl && mTrack) {
        const dur = mTrack.duration || 1;
        const mTarget = s.musicLoop ? t % dur : Math.min(t, dur);
        if (playing && !exportModalOpen && (s.musicLoop || t < dur)) {
          if (Math.abs(mEl.currentTime - mTarget) > 0.3) {
            mEl.currentTime = mTarget;
          }
          if (mEl.paused) void mEl.play().catch(() => {});
        } else if (!mEl.paused) {
          mEl.pause();
        }
      }

      // Update Web Audio live mixer (ducking + limiter + fades + meters)
      const mixState = audioMixerRef.current?.updateMix({
        settings: s,
        currentTime: t,
        outputDuration: totalDur,
        reactionAudioActive: reactAudioActive,
        originalAudioActive: origAudioActive,
        previewMuted: previewMutedRef.current,
        isPlaying: playing && !exportModalOpen,
      });

      // Render composite frame on preview canvas
      const canvas = canvasRef.current;
      if (canvas) {
        const ctx = canvas.getContext('2d');
        if (ctx) {
          composeReactionFrame({
            ctx,
            width: canvas.width,
            height: canvas.height,
            reactionVideo: rEl,
            originalVideo: oEl,
            reactionVisible: reactVisible,
            originalVisible: origVisible,
            settings: s,
            currentTime: t,
            outputDuration: totalDur,
          });
        }
      }

      // Throttle React state sync to ~15fps so UI stays buttery smooth
      if (now - lastUiSyncRef.current > 65) {
        lastUiSyncRef.current = now;
        setCurrentTime(t);
        setReactionSample(rs);
        if (mixState) {
          setAudioLevels({
            reaction: mixState.reactionLevel,
            original: mixState.originalLevel,
            duckingActive: mixState.duckingActive,
          });
        }
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [mode, exportModalOpen]);

  // Export orchestration
  const handleStartExport = useCallback(async () => {
    if (!reactionClip && !originalClip) return;
    setIsPlaying(false);
    setExportError(null);
    setExportResult((prev) => {
      if (prev) URL.revokeObjectURL(prev.url);
      return null;
    });
    setExportProgress({
      phase: 'preparing',
      progress: 0.02,
      message: 'Starting local render pipeline…',
      elapsedSeconds: 0,
    });
    setExportModalOpen(true);

    const controller = new AbortController();
    exportAbortRef.current = controller;

    try {
      const result = await exportReactionVideo({
        reactionClip,
        originalClip,
        musicTrack,
        settings,
        outputDuration,
        config: exportConfig,
        signal: controller.signal,
        onProgress: setExportProgress,
      });
      setExportResult(result);
      setExportProgress({
        phase: 'done',
        progress: 1,
        message: 'Export complete',
        elapsedSeconds: 0,
      });
    } catch (err) {
      if ((err as DOMException)?.name === 'AbortError' || controller.signal.aborted) {
        setExportModalOpen(false);
        setExportProgress(null);
      } else {
        setExportError(
          err instanceof Error
            ? err.message
            : 'Export failed. Try lowering resolution to 720×1280 or switching rendering engines.'
        );
      }
    } finally {
      exportAbortRef.current = null;
    }
  }, [reactionClip, originalClip, musicTrack, settings, outputDuration, exportConfig]);

  const handleCancelExport = useCallback(() => {
    exportAbortRef.current?.abort();
  }, []);

  const handleCloseExportModal = useCallback(() => {
    setExportModalOpen(false);
    setExportProgress(null);
    setExportError(null);
  }, []);

  const hasAnyClip = Boolean(reactionClip || originalClip);
  const hasBothClips = Boolean(reactionClip && originalClip);
  const isExporting = Boolean(
    exportModalOpen && !exportResult && !exportError && exportProgress && exportProgress.phase !== 'done'
  );

  return (
    <div className="h-screen w-screen overflow-hidden flex flex-col bg-[#0c0d10] text-[#f3f4f6]">
      {/* Hidden source media elements powering real-time preview */}
      <video
        ref={reactionVideoRef}
        src={reactionClip?.url || undefined}
        playsInline
        preload="auto"
        className="hidden"
      />
      <video
        ref={originalVideoRef}
        src={originalClip?.url || undefined}
        playsInline
        preload="auto"
        className="hidden"
      />
      <audio
        ref={musicAudioRef}
        src={musicTrack?.url || undefined}
        preload="auto"
        className="hidden"
      />

      <TopBar
        mode={mode}
        onSetMode={setMode}
        hasAnyClip={hasAnyClip}
        hasBothClips={hasBothClips}
        onExportClick={() => {
          if (mode === 'upload') {
            setMode('editor');
            setInspectorTab('export');
          } else {
            void handleStartExport();
          }
        }}
        isExporting={isExporting}
      />

      {mode === 'upload' ? (
        <UploadStage
          reactionClip={reactionClip}
          originalClip={originalClip}
          loadingRole={loadingRole}
          loadingProgress={loadingProgress}
          error={mediaError}
          onClearError={() => setMediaError(null)}
          onSelectFile={handleSelectFile}
          onClearClip={handleClearClip}
          onLoadSamples={handleLoadSamples}
          onOpenEditor={() => setMode('editor')}
        />
      ) : (
        <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
          {mediaError && (
            <div className="shrink-0 bg-red-500/15 border-b border-red-500/30 px-4 py-2 text-xs text-red-200 flex items-center justify-between">
              <span>{mediaError}</span>
              <button
                type="button"
                onClick={() => setMediaError(null)}
                className="text-red-300 hover:text-white underline cursor-pointer ml-3"
              >
                Dismiss
              </button>
            </div>
          )}

          {/* Main 3-column Studio Workspace (Desktop) */}
          <div className="flex-1 min-h-0 flex overflow-hidden relative">
            {/* Left Source Panel */}
            <div className="hidden lg:block w-[264px] shrink-0 border-r border-white/[0.08] h-full overflow-hidden">
              <LeftSourcePanel
                reactionClip={reactionClip}
                originalClip={originalClip}
                musicTrack={musicTrack}
                swapped={settings.swapped}
                loadingRole={loadingRole}
                onSelectFile={handleSelectFile}
                onClearClip={handleClearClip}
                onSwapRoles={() => updateSettings({ swapped: !settings.swapped })}
                onSelectMusic={handleSelectMusic}
                onClearMusic={handleClearMusic}
                onLoadSamples={handleLoadSamples}
              />
            </div>

            {/* Center Preview Canvas */}
            <PreviewStage
              canvasRef={canvasRef}
              isPlaying={isPlaying}
              currentTime={currentTime}
              outputDuration={outputDuration}
              previewMuted={previewMuted}
              settings={settings}
              reactionSample={reactionSample}
              onTogglePlay={handleTogglePlay}
              onSeek={handleSeek}
              onToggleMute={() => setPreviewMuted((m) => !m)}
              onPanDelta={handlePanDelta}
              resolutionLabel={`${exportConfig.width} × ${exportConfig.height}`}
            />

            {/* Right Inspector Panel */}
            <div className="hidden lg:block w-[316px] shrink-0 border-l border-white/[0.08] h-full overflow-hidden">
              <RightInspectorPanel
                activeTab={inspectorTab}
                onTabChange={setInspectorTab}
                settings={settings}
                onUpdateSettings={updateSettings}
                onUpdateCrop={updateCrop}
                onResetCrop={resetCrop}
                reactionClip={reactionClip}
                originalClip={originalClip}
                musicTrack={musicTrack}
                outputDuration={outputDuration}
                currentTime={currentTime}
                exportConfig={exportConfig}
                onUpdateExportConfig={(p) => setExportConfig((c) => ({ ...c, ...p }))}
                onStartExport={handleStartExport}
                isExporting={isExporting}
                audioLevels={audioLevels}
              />
            </div>

            {/* Mobile/Tablet overlay drawer */}
            {mobileDrawer !== 'none' && (
              <div className="lg:hidden absolute inset-0 z-30 bg-[#0c0d10]/95 flex flex-col">
                <div className="px-4 py-2.5 border-b border-white/[0.08] flex items-center justify-between bg-[#13151a]">
                  <span className="text-xs font-semibold text-white capitalize">
                    {mobileDrawer === 'sources'
                      ? 'Source Videos'
                      : mobileDrawer === 'inspector'
                        ? 'Editing Controls'
                        : 'Timeline'}
                  </span>
                  <button
                    type="button"
                    onClick={() => setMobileDrawer('none')}
                    className="text-xs font-medium text-[#f43f5e] cursor-pointer"
                  >
                    Done
                  </button>
                </div>
                <div className="flex-1 min-h-0 overflow-hidden">
                  {mobileDrawer === 'sources' && (
                    <LeftSourcePanel
                      reactionClip={reactionClip}
                      originalClip={originalClip}
                      musicTrack={musicTrack}
                      swapped={settings.swapped}
                      loadingRole={loadingRole}
                      onSelectFile={handleSelectFile}
                      onClearClip={handleClearClip}
                      onSwapRoles={() => updateSettings({ swapped: !settings.swapped })}
                      onSelectMusic={handleSelectMusic}
                      onClearMusic={handleClearMusic}
                      onLoadSamples={handleLoadSamples}
                    />
                  )}
                  {mobileDrawer === 'inspector' && (
                    <RightInspectorPanel
                      activeTab={inspectorTab}
                      onTabChange={setInspectorTab}
                      settings={settings}
                      onUpdateSettings={updateSettings}
                      onUpdateCrop={updateCrop}
                      onResetCrop={resetCrop}
                      reactionClip={reactionClip}
                      originalClip={originalClip}
                      musicTrack={musicTrack}
                      outputDuration={outputDuration}
                      currentTime={currentTime}
                      exportConfig={exportConfig}
                      onUpdateExportConfig={(p) => setExportConfig((c) => ({ ...c, ...p }))}
                      onStartExport={handleStartExport}
                      isExporting={isExporting}
                      audioLevels={audioLevels}
                    />
                  )}
                  {mobileDrawer === 'timeline' && (
                    <div className="p-2 h-full flex flex-col justify-center">
                      <Timeline
                        reactionClip={reactionClip}
                        originalClip={originalClip}
                        musicTrack={musicTrack}
                        settings={settings}
                        outputDuration={outputDuration}
                        currentTime={currentTime}
                        onSeek={handleSeek}
                        onUpdateTrim={handleUpdateTrim}
                      />
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Bottom Dual-Track Timeline (Desktop) */}
          <div className="hidden lg:block shrink-0">
            <Timeline
              reactionClip={reactionClip}
              originalClip={originalClip}
              musicTrack={musicTrack}
              settings={settings}
              outputDuration={outputDuration}
              currentTime={currentTime}
              onSeek={handleSeek}
              onUpdateTrim={handleUpdateTrim}
            />
          </div>

          {/* Compact Mobile/Tablet Navigation Strip */}
          <div className="lg:hidden shrink-0 h-12 border-t border-white/[0.08] bg-[#111318] grid grid-cols-3">
            <button
              type="button"
              onClick={() => setMobileDrawer(mobileDrawer === 'sources' ? 'none' : 'sources')}
              className={`flex items-center justify-center gap-1.5 text-xs font-medium cursor-pointer ${
                mobileDrawer === 'sources' ? 'text-[#f43f5e]' : 'text-[#949ba8]'
              }`}
            >
              <Film className="w-4 h-4" />
              <span>Clips</span>
            </button>
            <button
              type="button"
              onClick={() => setMobileDrawer(mobileDrawer === 'inspector' ? 'none' : 'inspector')}
              className={`flex items-center justify-center gap-1.5 text-xs font-medium cursor-pointer ${
                mobileDrawer === 'inspector' ? 'text-[#f43f5e]' : 'text-[#949ba8]'
              }`}
            >
              <SlidersHorizontal className="w-4 h-4" />
              <span>Style</span>
            </button>
            <button
              type="button"
              onClick={() => setMobileDrawer(mobileDrawer === 'timeline' ? 'none' : 'timeline')}
              className={`flex items-center justify-center gap-1.5 text-xs font-medium cursor-pointer ${
                mobileDrawer === 'timeline' ? 'text-[#f43f5e]' : 'text-[#949ba8]'
              }`}
            >
              <Layers className="w-4 h-4" />
              <span>Timeline</span>
            </button>
          </div>
        </div>
      )}

      <ExportModal
        open={exportModalOpen}
        progress={exportProgress}
        result={exportResult}
        error={exportError}
        onCancel={handleCancelExport}
        onClose={handleCloseExportModal}
        onRetry={() => void handleStartExport()}
      />
    </div>
  );
}
