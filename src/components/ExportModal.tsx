import { AlertTriangle, CheckCircle2, Download, Loader2, X } from 'lucide-react';
import { ExportProgress, ExportResult } from '../types/editor';
import { formatBytes, formatTime } from '../lib/presets';

interface ExportModalProps {
  open: boolean;
  progress: ExportProgress | null;
  result: ExportResult | null;
  error: string | null;
  onCancel: () => void;
  onClose: () => void;
  onRetry: () => void;
}

export function ExportModal({
  open,
  progress,
  result,
  error,
  onCancel,
  onClose,
  onRetry,
}: ExportModalProps) {
  if (!open) return null;

  const isRunning = Boolean(progress && progress.phase !== 'done' && progress.phase !== 'error' && !result && !error);
  const pct = progress ? Math.round(Math.max(0, Math.min(1, progress.progress)) * 100) : 0;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Export video"
    >
      <div className="w-full max-w-md rounded-2xl bg-[#14171e] border border-white/[0.1] shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 border-b border-white/[0.08] flex items-center justify-between">
          <h2 className="font-display text-base font-semibold text-white">
            {result ? 'Your video is ready' : error ? 'Export failed' : 'Rendering your video'}
          </h2>
          {!isRunning && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Close export modal"
              className="p-1.5 rounded-lg text-[#949ba8] hover:text-white hover:bg-white/[0.08] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Body */}
        <div className="p-5">
          {isRunning && progress && (
            <div className="space-y-4">
              <div className="flex items-center gap-3">
                <Loader2 className="w-5 h-5 text-[#f43f5e] animate-spin shrink-0" />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium text-white truncate">{progress.message}</p>
                  <p className="text-xs text-[#8d95a4] mt-0.5">
                    {progress.engineLabel || 'Local encoder'} · Elapsed{' '}
                    <span className="font-mono tabular-nums">{progress.elapsedSeconds.toFixed(1)}s</span>
                  </p>
                </div>
                <span className="font-mono text-sm font-semibold tabular-nums text-white shrink-0">
                  {pct}%
                </span>
              </div>

              <div className="h-2 rounded-full bg-white/[0.08] overflow-hidden">
                <div
                  className="h-full bg-[#f43f5e] transition-all duration-150"
                  style={{ width: `${pct}%` }}
                />
              </div>

              <p className="text-xs text-[#7e8694] leading-relaxed">
                Keep this tab open while frames are rendered locally in your browser.
              </p>

              <div className="flex justify-end pt-1">
                <button
                  type="button"
                  onClick={onCancel}
                  className="px-4 py-2 rounded-lg bg-white/[0.07] hover:bg-white/[0.12] text-xs font-medium text-[#e4e7ec] cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            </div>
          )}

          {result && (
            <div className="space-y-4">
              <div className="flex items-center gap-2.5 text-emerald-400 text-xs font-medium">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>{result.engineUsed}</span>
              </div>

              <div className="mx-auto w-[190px] aspect-[9/16] rounded-xl overflow-hidden bg-black border border-white/[0.1]">
                <video
                  src={result.url}
                  controls
                  playsInline
                  className="w-full h-full object-contain bg-black"
                />
              </div>

              <div className="text-center text-xs text-[#949ba8] font-mono tabular-nums">
                {formatTime(result.duration, true)} · {formatBytes(result.size)} · .{result.extension}
              </div>

              {result.notice && (
                <p className="rounded-lg bg-amber-500/10 border border-amber-400/25 px-3 py-2 text-xs text-amber-200 leading-relaxed">
                  {result.notice}
                </p>
              )}

              <div className="flex items-center gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={onClose}
                  className="flex-1 py-2.5 px-4 rounded-lg bg-white/[0.06] hover:bg-white/[0.1] text-xs font-medium text-[#e4e7ec] cursor-pointer"
                >
                  Back to Editor
                </button>
                <a
                  href={result.url}
                  download={result.filename}
                  className="flex-1 py-2.5 px-4 rounded-lg bg-[#f43f5e] hover:bg-[#fb5571] text-xs font-semibold text-white inline-flex items-center justify-center gap-2"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download {result.extension.toUpperCase()}</span>
                </a>
              </div>
            </div>
          )}

          {error && !result && (
            <div className="space-y-4">
              <div className="flex items-start gap-3 text-red-300 text-sm">
                <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5" />
                <p className="leading-relaxed">{error}</p>
              </div>
              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 rounded-lg bg-white/[0.06] hover:bg-white/[0.1] text-xs font-medium text-[#e4e7ec] cursor-pointer"
                >
                  Close
                </button>
                <button
                  type="button"
                  onClick={onRetry}
                  className="px-4 py-2 rounded-lg bg-[#f43f5e] hover:bg-[#fb5571] text-xs font-semibold text-white cursor-pointer"
                >
                  Try again
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
