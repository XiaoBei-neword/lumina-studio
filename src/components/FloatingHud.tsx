import React, { useEffect, useState } from 'react';
import { Square, Trash2, Sparkles } from 'lucide-react';

function formatTimer(ms: number): string {
  const totalSec = Math.floor(ms / 1000);
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export const FloatingHud: React.FC = () => {
  const [elapsedMs, setElapsedMs] = useState(0);
  const [stopping, setStopping] = useState(false);

  useEffect(() => {
    const start = Date.now();
    const timer = setInterval(() => {
      setElapsedMs(Date.now() - start);
    }, 200);
    return () => clearInterval(timer);
  }, []);

  const handleStop = async () => {
    if (stopping) return;
    setStopping(true);
    try {
      await window.lumina.stopRecording();
    } catch {
      setStopping(false);
    }
  };

  const handleCancel = async () => {
    if (stopping) return;
    setStopping(true);
    try {
      await window.lumina.cancelRecording();
    } catch {
      setStopping(false);
    }
  };

  return (
    <div className="w-full h-full flex items-center justify-center p-1.5 bg-transparent">
      <div className="drag-region w-full h-[54px] rounded-full bg-[#11131A]/90 border border-white/15 shadow-[0_12px_34px_rgba(0,0,0,0.65)] backdrop-blur-2xl px-4 flex items-center justify-between gap-3">
        {/* Pulsing indicator + timer */}
        <div className="flex items-center gap-2.5">
          <span className="relative flex h-3 w-3">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#FF453A] opacity-75" />
            <span className="relative inline-flex rounded-full h-3 w-3 bg-[#FF453A]" />
          </span>
          <span className="font-mono text-sm font-semibold tracking-wider text-white">
            {formatTimer(elapsedMs)}
          </span>
          <span className="hidden sm:inline-flex items-center gap-1 text-[11px] text-white/50 bg-white/[0.06] px-2 py-0.5 rounded-full">
            <Sparkles className="w-3 h-3 text-[#38BDF8]" />
            120Hz 追踪中
          </span>
        </div>

        {/* Actions */}
        <div className="no-drag flex items-center gap-1.5">
          <button
            onClick={handleStop}
            disabled={stopping}
            className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[#FF453A] hover:bg-[#FF5E55] text-white text-xs font-semibold shadow-lg transition-all disabled:opacity-60"
            title="停止录制并进入剪辑 (Ctrl+Shift+R)"
          >
            <Square className="w-3 h-3 fill-white" />
            <span>{stopping ? '封包中...' : '完成录制'}</span>
          </button>
          <button
            onClick={handleCancel}
            disabled={stopping}
            title="取消并丢弃录制"
            className="w-8 h-8 rounded-full bg-white/[0.07] hover:bg-white/[0.15] text-white/70 hover:text-white flex items-center justify-center transition-colors"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
};
