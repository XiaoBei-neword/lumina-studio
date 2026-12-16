import React from 'react';
import { Disc, Film, Minus, Square, X, Sparkles } from 'lucide-react';

interface TitleBarProps {
  activeView: 'recorder' | 'editor';
  hasProject: boolean;
  projectName?: string;
  onSwitchView: (view: 'recorder' | 'editor') => void;
}

export const TitleBar: React.FC<TitleBarProps> = ({
  activeView,
  hasProject,
  projectName,
  onSwitchView,
}) => {
  return (
    <header className="drag-region h-11 px-4 flex items-center justify-between bg-[#0E1016]/90 border-b border-white/[0.07] shrink-0">
      {/* Brand */}
      <div className="flex items-center gap-2.5 no-drag">
        <div className="w-6 h-6 rounded-lg bg-gradient-to-br from-[#0A84FF] via-[#6366F1] to-[#BF5AF2] flex items-center justify-center shadow-[0_0_14px_rgba(10,132,255,0.45)]">
          <Sparkles className="w-3.5 h-3.5 text-white" />
        </div>
        <span className="text-[13px] font-semibold tracking-tight text-white/95">
          Lumina Studio
        </span>
        <span className="text-[10px] font-medium px-1.5 py-0.5 rounded bg-white/[0.07] text-white/55">
          PRO
        </span>
      </div>

      {/* Center segmented mode switch */}
      <div className="no-drag flex items-center gap-1 p-0.5 rounded-lg bg-white/[0.05] border border-white/[0.07]">
        <button
          onClick={() => onSwitchView('recorder')}
          className={`flex items-center gap-1.5 px-3 py-1 rounded-md text-xs font-medium transition-all ${
            activeView === 'recorder'
              ? 'bg-white/[0.13] text-white shadow-sm'
              : 'text-white/55 hover:text-white/85'
          }`}
        >
          <Disc className="w-3.5 h-3.5 text-[#FF453A]" />
          <span>录制中心</span>
        </button>
        <button
          disabled={!hasProject}
          onClick={() => hasProject && onSwitchView('editor')}
          className={`flex items-center gap-1.5 px-3 py-1 rounded-md text-xs font-medium transition-all ${
            activeView === 'editor'
              ? 'bg-white/[0.13] text-white shadow-sm'
              : hasProject
                ? 'text-white/55 hover:text-white/85'
                : 'text-white/25 cursor-not-allowed'
          }`}
        >
          <Film className="w-3.5 h-3.5 text-[#0A84FF]" />
          <span>剪辑工作室</span>
          {projectName && activeView === 'editor' && (
            <span className="max-w-[160px] truncate text-white/45 font-normal">
              · {projectName}
            </span>
          )}
        </button>
      </div>

      {/* Native-style minimal Windows controls */}
      <div className="no-drag flex items-center gap-1">
        <button
          onClick={() => window.lumina?.minimize()}
          title="最小化"
          className="w-8 h-7 rounded-md flex items-center justify-center text-white/55 hover:text-white hover:bg-white/[0.08] transition-colors"
        >
          <Minus className="w-3.5 h-3.5" />
        </button>
        <button
          onClick={() => window.lumina?.maximizeToggle()}
          title="最大化 / 还原"
          className="w-8 h-7 rounded-md flex items-center justify-center text-white/55 hover:text-white hover:bg-white/[0.08] transition-colors"
        >
          <Square className="w-3 h-3" />
        </button>
        <button
          onClick={() => window.lumina?.close()}
          title="关闭"
          className="w-8 h-7 rounded-md flex items-center justify-center text-white/55 hover:text-white hover:bg-[#FF453A]/85 transition-colors"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>
    </header>
  );
};
