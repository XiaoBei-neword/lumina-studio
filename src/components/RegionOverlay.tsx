import React, { useEffect, useState } from 'react';
import { Check, X } from 'lucide-react';

interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export const RegionOverlay: React.FC = () => {
  const [dragging, setDragging] = useState(false);
  const [startPt, setStartPt] = useState<{ x: number; y: number } | null>(null);
  const [rect, setRect] = useState<Rect | null>(null);

  const scaleParam = (() => {
    const hash = window.location.hash || '';
    const m = hash.match(/scale=([0-9.]+)/);
    return m ? parseFloat(m[1]) || 1 : 1;
  })();

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        window.lumina.confirmRegion(null);
      } else if (e.key === 'Enter' && rect && rect.width >= 64 && rect.height >= 64) {
        window.lumina.confirmRegion(rect);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [rect]);

  const onMouseDown = (e: React.MouseEvent) => {
    if ((e.target as HTMLElement).closest('button')) return;
    setDragging(true);
    setStartPt({ x: e.clientX, y: e.clientY });
    setRect({ x: e.clientX, y: e.clientY, width: 0, height: 0 });
  };

  const onMouseMove = (e: React.MouseEvent) => {
    if (!dragging || !startPt) return;
    const x = Math.min(startPt.x, e.clientX);
    const y = Math.min(startPt.y, e.clientY);
    const width = Math.abs(e.clientX - startPt.x);
    const height = Math.abs(e.clientY - startPt.y);
    setRect({ x, y, width, height });
  };

  const onMouseUp = () => {
    setDragging(false);
  };

  const physW = rect ? Math.round(rect.width * scaleParam) : 0;
  const physH = rect ? Math.round(rect.height * scaleParam) : 0;

  return (
    <div
      className="fixed inset-0 cursor-crosshair select-none bg-black/45"
      onMouseDown={onMouseDown}
      onMouseMove={onMouseMove}
      onMouseUp={onMouseUp}
    >
      {/* Top guidance pill */}
      <div className="fixed top-6 left-1/2 -translate-x-1/2 px-4 py-2 rounded-full bg-[#11131A]/90 border border-white/15 text-xs text-white/90 shadow-xl backdrop-blur-xl pointer-events-none">
        拖拽鼠标框选录制区域 · 按 <span className="text-[#38BDF8] font-semibold">Enter</span> 确认 · 按 <span className="text-white/60">ESC</span> 取消
      </div>

      {/* Highlighted selection box */}
      {rect && rect.width > 4 && rect.height > 4 && (
        <div
          style={{
            left: rect.x,
            top: rect.y,
            width: rect.width,
            height: rect.height,
            boxShadow: '0 0 0 9999px rgba(0, 0, 0, 0.45)',
          }}
          className="fixed border-2 border-[#0A84FF] bg-transparent rounded-md"
        >
          {/* Dimensions badge */}
          <div className="absolute -top-8 left-0 px-2.5 py-1 rounded-md bg-[#0A84FF] text-white text-[11px] font-mono font-semibold shadow-lg whitespace-nowrap">
            {physW} × {physH} px
          </div>

          {/* Confirm / Cancel bar */}
          {!dragging && rect.width >= 64 && rect.height >= 64 && (
            <div className="absolute -bottom-12 right-0 flex items-center gap-2">
              <button
                onClick={() => window.lumina.confirmRegion(null)}
                className="flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#1A1D26]/95 border border-white/15 text-xs text-white/80 hover:text-white shadow-xl"
              >
                <X className="w-3.5 h-3.5" />
                取消
              </button>
              <button
                onClick={() => window.lumina.confirmRegion(rect)}
                className="flex items-center gap-1 px-3.5 py-1.5 rounded-lg bg-[#0A84FF] hover:bg-[#339BFF] text-xs font-semibold text-white shadow-xl"
              >
                <Check className="w-3.5 h-3.5" />
                使用此区域
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
