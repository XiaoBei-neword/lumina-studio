import React, { useRef, useState } from 'react';
import { Plus, Scissors, Sparkles, ZoomIn } from 'lucide-react';
import type { MouseSample, ZoomSegment } from '../types/studio';

interface TimelineProps {
  durationMs: number;
  currentTimeMs: number;
  trimStartMs: number;
  trimEndMs: number;
  mouseSamples: MouseSample[];
  segments: ZoomSegment[];
  selectedSegmentId: string | null;
  onSeek: (timeMs: number) => void;
  onSelectSegment: (id: string | null) => void;
  onUpdateSegments: (segments: ZoomSegment[]) => void;
  onUpdateTrim: (startMs: number, endMs: number) => void;
  onAddZoomAtPlayhead: () => void;
  onAutoGenerateZoom: () => void;
}

function fmt(ms: number): string {
  const s = Math.max(0, ms / 1000);
  const mins = Math.floor(s / 60);
  const rem = (s % 60).toFixed(1).padStart(4, '0');
  return `${mins}:${rem}`;
}

export const Timeline: React.FC<TimelineProps> = ({
  durationMs,
  currentTimeMs,
  trimStartMs,
  trimEndMs,
  mouseSamples,
  segments,
  selectedSegmentId,
  onSeek,
  onSelectSegment,
  onUpdateSegments,
  onUpdateTrim,
  onAddZoomAtPlayhead,
  onAutoGenerateZoom,
}) => {
  const trackRef = useRef<HTMLDivElement | null>(null);
  const [dragging, setDragging] = useState<{
    kind: 'playhead' | 'seg-move' | 'seg-left' | 'seg-right' | 'trim-left' | 'trim-right';
    segId?: string;
    initMouseX: number;
    initStartMs: number;
    initEndMs: number;
  } | null>(null);

  const safeDur = Math.max(500, durationMs);
  const pct = (ms: number) => `${Math.max(0, Math.min(100, (ms / safeDur) * 100))}%`;

  const clientXToMs = (clientX: number): number => {
    const el = trackRef.current;
    if (!el) return 0;
    const rect = el.getBoundingClientRect();
    const frac = Math.max(0, Math.min(1, (clientX - rect.left) / Math.max(1, rect.width)));
    return Math.round(frac * safeDur);
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    if (!dragging || !trackRef.current) return;
    const rect = trackRef.current.getBoundingClientRect();
    const deltaMs = ((e.clientX - dragging.initMouseX) / Math.max(1, rect.width)) * safeDur;

    if (dragging.kind === 'playhead') {
      onSeek(clientXToMs(e.clientX));
      return;
    }

    if (dragging.kind === 'trim-left') {
      const next = Math.max(0, Math.min(trimEndMs - 400, Math.round(dragging.initStartMs + deltaMs)));
      onUpdateTrim(next, trimEndMs);
      return;
    }

    if (dragging.kind === 'trim-right') {
      const next = Math.min(safeDur, Math.max(trimStartMs + 400, Math.round(dragging.initEndMs + deltaMs)));
      onUpdateTrim(trimStartMs, next);
      return;
    }

    if (dragging.segId) {
      const updated = segments.map((s) => {
        if (s.id !== dragging.segId) return s;
        const len = dragging.initEndMs - dragging.initStartMs;
        if (dragging.kind === 'seg-move') {
          const nextStart = Math.max(0, Math.min(safeDur - len, Math.round(dragging.initStartMs + deltaMs)));
          return { ...s, startMs: nextStart, endMs: nextStart + len };
        }
        if (dragging.kind === 'seg-left') {
          const nextStart = Math.max(0, Math.min(dragging.initEndMs - 500, Math.round(dragging.initStartMs + deltaMs)));
          return { ...s, startMs: nextStart };
        }
        if (dragging.kind === 'seg-right') {
          const nextEnd = Math.min(safeDur, Math.max(dragging.initStartMs + 500, Math.round(dragging.initEndMs + deltaMs)));
          return { ...s, endMs: nextEnd };
        }
        return s;
      });
      onUpdateSegments(updated);
    }
  };

  const clickSamples = mouseSamples.filter(
    (s) => s.event === 'ldown' || s.event === 'rdown'
  );

  const tickCount = Math.min(12, Math.max(4, Math.floor(safeDur / 1000)));
  const ticks = Array.from({ length: tickCount + 1 }, (_, i) => (i / tickCount) * safeDur);

  return (
    <div
      className="h-[168px] shrink-0 bg-[#101218] border-t border-white/[0.08] px-4 py-2.5 flex flex-col gap-2 select-none"
      onMouseMove={handleMouseMove}
      onMouseUp={() => setDragging(null)}
      onMouseLeave={() => setDragging(null)}
    >
      {/* Toolbar */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <button
            onClick={onAddZoomAtPlayhead}
            className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#0A84FF]/20 hover:bg-[#0A84FF]/35 border border-[#0A84FF]/40 text-xs font-medium text-[#7DD3FC] transition-colors"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>添加聚焦片段</span>
          </button>
          <button
            onClick={onAutoGenerateZoom}
            className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white/[0.05] hover:bg-white/[0.1] border border-white/10 text-xs text-white/75 transition-colors"
          >
            <Sparkles className="w-3.5 h-3.5 text-[#BF5AF2]" />
            <span>智能生成聚焦</span>
          </button>
        </div>

        <div className="flex items-center gap-3 text-[11px] font-mono text-white/55">
          <span className="flex items-center gap-1">
            <Scissors className="w-3 h-3 text-white/40" />
            剪辑区间：{fmt(trimStartMs)} – {fmt(trimEndMs)}
          </span>
          <span className="text-white/85">
            {fmt(currentTimeMs)} / {fmt(safeDur)}
          </span>
        </div>
      </div>

      {/* Tracks container */}
      <div
        ref={trackRef}
        className="relative flex-1 rounded-xl bg-[#0A0B0F] border border-white/[0.07] overflow-hidden cursor-pointer"
        onMouseDown={(e) => {
          if ((e.target as HTMLElement).dataset.noSeek) return;
          const t = clientXToMs(e.clientX);
          onSeek(t);
          setDragging({
            kind: 'playhead',
            initMouseX: e.clientX,
            initStartMs: t,
            initEndMs: t,
          });
        }}
      >
        {/* Ruler ticks */}
        <div className="h-5 border-b border-white/[0.06] relative flex items-center">
          {ticks.map((t, idx) => (
            <div
              key={idx}
              style={{ left: pct(t) }}
              className="absolute top-0 bottom-0 flex flex-col justify-between pointer-events-none"
            >
              <span className="text-[9px] font-mono text-white/35 pl-1">{fmt(t)}</span>
              <span className="w-px h-1.5 bg-white/15" />
            </div>
          ))}
        </div>

        {/* Trimmed-out dim masks */}
        {trimStartMs > 0 && (
          <div
            style={{ left: 0, width: pct(trimStartMs) }}
            className="absolute top-5 bottom-0 bg-black/60 pointer-events-none z-10"
          />
        )}
        {trimEndMs < safeDur && (
          <div
            style={{ left: pct(trimEndMs), right: 0 }}
            className="absolute top-5 bottom-0 bg-black/60 pointer-events-none z-10"
          />
        )}

        {/* Trim handles */}
        <div
          data-no-seek="1"
          style={{ left: pct(trimStartMs) }}
          onMouseDown={(e) => {
            e.stopPropagation();
            setDragging({
              kind: 'trim-left',
              initMouseX: e.clientX,
              initStartMs: trimStartMs,
              initEndMs: trimEndMs,
            });
          }}
          title="拖动调整起始裁剪点"
          className="absolute top-5 bottom-0 w-2 -ml-1 bg-amber-400/80 hover:bg-amber-300 cursor-ew-resize z-20 rounded-l"
        />
        <div
          data-no-seek="1"
          style={{ left: pct(trimEndMs) }}
          onMouseDown={(e) => {
            e.stopPropagation();
            setDragging({
              kind: 'trim-right',
              initMouseX: e.clientX,
              initStartMs: trimStartMs,
              initEndMs: trimEndMs,
            });
          }}
          title="拖动调整结束裁剪点"
          className="absolute top-5 bottom-0 w-2 -ml-1 bg-amber-400/80 hover:bg-amber-300 cursor-ew-resize z-20 rounded-r"
        />

        {/* Track 1: Zoom Segments */}
        <div className="relative h-10 mt-2 mx-0.5">
          {segments.map((seg) => {
            const selected = seg.id === selectedSegmentId;
            return (
              <div
                key={seg.id}
                data-no-seek="1"
                style={{
                  left: pct(seg.startMs),
                  width: `${Math.max(1.2, ((seg.endMs - seg.startMs) / safeDur) * 100)}%`,
                }}
                onMouseDown={(e) => {
                  e.stopPropagation();
                  onSelectSegment(seg.id);
                  setDragging({
                    kind: 'seg-move',
                    segId: seg.id,
                    initMouseX: e.clientX,
                    initStartMs: seg.startMs,
                    initEndMs: seg.endMs,
                  });
                }}
                className={`absolute top-0.5 bottom-0.5 rounded-lg px-2 flex items-center justify-between overflow-hidden cursor-grab active:cursor-grabbing transition-shadow ${
                  selected
                    ? 'bg-gradient-to-r from-[#0A84FF]/80 to-[#6366F1]/80 border border-white/60 shadow-[0_0_16px_rgba(10,132,255,0.45)] z-10'
                    : 'bg-[#0A84FF]/35 hover:bg-[#0A84FF]/50 border border-[#0A84FF]/50'
                }`}
              >
                {/* Left resize handle */}
                <div
                  data-no-seek="1"
                  onMouseDown={(e) => {
                    e.stopPropagation();
                    onSelectSegment(seg.id);
                    setDragging({
                      kind: 'seg-left',
                      segId: seg.id,
                      initMouseX: e.clientX,
                      initStartMs: seg.startMs,
                      initEndMs: seg.endMs,
                    });
                  }}
                  className="absolute left-0 top-0 bottom-0 w-2 cursor-ew-resize hover:bg-white/30"
                />

                <div className="flex items-center gap-1 text-[11px] font-medium text-white truncate pointer-events-none">
                  <ZoomIn className="w-3 h-3 shrink-0" />
                  <span>{seg.zoom.toFixed(1)}x</span>
                  <span className="text-white/70 text-[10px]">
                    {seg.mode === 'follow-mouse' ? '跟随' : '锁定'}
                  </span>
                </div>

                {/* Right resize handle */}
                <div
                  data-no-seek="1"
                  onMouseDown={(e) => {
                    e.stopPropagation();
                    onSelectSegment(seg.id);
                    setDragging({
                      kind: 'seg-right',
                      segId: seg.id,
                      initMouseX: e.clientX,
                      initStartMs: seg.startMs,
                      initEndMs: seg.endMs,
                    });
                  }}
                  className="absolute right-0 top-0 bottom-0 w-2 cursor-ew-resize hover:bg-white/30"
                />
              </div>
            );
          })}
        </div>

        {/* Track 2: Click Events Pulse Strip */}
        <div className="relative h-6 border-t border-white/[0.05] flex items-center">
          <span className="text-[9px] text-white/30 pl-2 pointer-events-none">
            鼠标点击标记 ({clickSamples.length})
          </span>
          {clickSamples.map((c, idx) => (
            <div
              key={idx}
              style={{ left: pct(c.t) }}
              title={`${c.event === 'rdown' ? '右键' : '左键'}点击 @ ${fmt(c.t)}`}
              className={`absolute top-1/2 -translate-y-1/2 w-1.5 h-3 rounded-full pointer-events-none ${
                c.event === 'rdown' ? 'bg-amber-400' : 'bg-[#38BDF8]'
              }`}
            />
          ))}
        </div>

        {/* Playhead */}
        <div
          style={{ left: pct(currentTimeMs) }}
          className="absolute top-0 bottom-0 w-0.5 bg-[#FF453A] pointer-events-none z-30 shadow-[0_0_8px_rgba(255,69,58,0.8)]"
        >
          <div className="w-3 h-3 -ml-[5px] -mt-0.5 rounded-full bg-[#FF453A] border-2 border-white shadow" />
        </div>
      </div>
    </div>
  );
};
