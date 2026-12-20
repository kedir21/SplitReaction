import { Download } from 'lucide-react';

interface TopBarProps {
  mode: 'upload' | 'editor';
  onSetMode: (mode: 'upload' | 'editor') => void;
  hasAnyClip: boolean;
  hasBothClips: boolean;
  onExportClick: () => void;
  isExporting: boolean;
}

export function TopBar({
  mode,
  onSetMode,
  hasAnyClip,
  hasBothClips,
  onExportClick,
  isExporting,
}: TopBarProps) {
  return (
    <header className="h-14 shrink-0 border-b border-white/[0.08] bg-[#0f1115] px-4 sm:px-6 flex items-center justify-between gap-6">
      {/* Zone 1: Single-line Brand wordmark */}
      <button
        type="button"
        onClick={() => onSetMode(hasAnyClip ? 'editor' : 'upload')}
        className="font-display text-lg font-semibold tracking-tight text-white whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f43f5e] rounded-sm"
      >
        SplitReact
      </button>

      {/* Zone 2: Minimal navigation */}
      <nav className="flex items-center gap-6 text-sm font-medium">
        <button
          type="button"
          onClick={() => onSetMode('upload')}
          className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors cursor-pointer ${
            mode === 'upload'
              ? 'border-[#f43f5e] text-white'
              : 'border-transparent text-[#949ba8] hover:text-white'
          }`}
        >
          Media Setup
        </button>
        <button
          type="button"
          onClick={() => onSetMode('editor')}
          disabled={!hasAnyClip}
          className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors ${
            mode === 'editor'
              ? 'border-[#f43f5e] text-white cursor-pointer'
              : hasAnyClip
                ? 'border-transparent text-[#949ba8] hover:text-white cursor-pointer'
                : 'border-transparent text-[#4b5160] cursor-not-allowed'
          }`}
        >
          Studio Editor
        </button>
      </nav>

      {/* Zone 3: Single primary action */}
      <div className="flex items-center shrink-0">
        <button
          type="button"
          onClick={onExportClick}
          disabled={!hasAnyClip || isExporting}
          className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f43f5e] focus-visible:ring-offset-2 focus-visible:ring-offset-[#0f1115] ${
            hasBothClips && !isExporting
              ? 'bg-[#f43f5e] hover:bg-[#fb5571] text-white'
              : hasAnyClip && !isExporting
                ? 'bg-white/10 hover:bg-white/15 text-white'
                : 'bg-white/[0.05] text-[#5e6574] cursor-not-allowed'
          }`}
        >
          <Download className="w-3.5 h-3.5" />
          <span>{isExporting ? 'Exporting…' : 'Export Video'}</span>
        </button>
      </div>
    </header>
  );
}
