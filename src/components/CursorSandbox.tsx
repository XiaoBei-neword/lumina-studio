import React, { useEffect, useRef } from 'react';
import { drawVectorCursor } from '../engine/cursors';
import { drawCursorTrail } from '../engine/trailRenderer';
import type { BakedCursorFrame } from '../engine/cursorPhysics';
import type { CursorSettings, TrailSettings } from '../types/studio';

interface CursorSandboxProps {
  cursor: CursorSettings;
  trail: TrailSettings;
  height?: number;
}

/**
 * Interactive real-time sandbox where users can move & click their mouse
 * to immediately feel the macOS vector cursor, spring smoothing, click ripples, and subtle trail.
 */
export const CursorSandbox: React.FC<CursorSandboxProps> = ({
  cursor,
  trail,
  height = 190,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const settingsRef = useRef({ cursor, trail });
  settingsRef.current = { cursor, trail };

  const stateRef = useRef({
    inside: false,
    targetX: 180,
    targetY: 95,
    x: 180,
    y: 95,
    vx: 0,
    vy: 0,
    tiltRad: 0,
    pressScale: 1,
    pressVel: 0,
    pressed: false,
    shape: 'arrow' as 'arrow' | 'pointer' | 'ibeam',
    history: [] as BakedCursorFrame[],
    ripples: [] as { t: number; x: number; y: number; button: 'left' | 'right' }[],
  });

  useEffect(() => {
    let rafId = 0;
    let lastTime = performance.now();

    const loop = (now: number) => {
      const dt = Math.min(0.033, Math.max(0.004, (now - lastTime) / 1000));
      lastTime = now;

      const canvas = canvasRef.current;
      if (canvas) {
        const dpr = window.devicePixelRatio || 1;
        const rect = canvas.getBoundingClientRect();
        const w = Math.max(100, Math.round(rect.width));
        const h = Math.max(80, Math.round(rect.height));
        if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
          canvas.width = Math.round(w * dpr);
          canvas.height = Math.round(h * dpr);
        }

        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.save();
          ctx.scale(dpr, dpr);

          // Gentle auto-figure-8 motion when mouse isn't hovering
          const st = stateRef.current;
          if (!st.inside) {
            const phase = now * 0.0016;
            st.targetX = w * 0.5 + Math.cos(phase) * (w * 0.30);
            st.targetY = h * 0.5 + Math.sin(phase * 2) * (h * 0.26);
            st.shape = 'arrow';
          }

          const { cursor: cs, trail: ts } = settingsRef.current;
          const smooth = Math.max(0, Math.min(1, cs.smoothing));
          const omega = 72 + (13 - 72) * smooth;

          if (smooth <= 0.02) {
            st.vx = (st.targetX - st.x) / dt;
            st.vy = (st.targetY - st.y) / dt;
            st.x = st.targetX;
            st.y = st.targetY;
          } else {
            const ax = omega * omega * (st.targetX - st.x) - 2 * omega * st.vx;
            const ay = omega * omega * (st.targetY - st.y) - 2 * omega * st.vy;
            st.vx += ax * dt;
            st.vy += ay * dt;
            st.x += st.vx * dt;
            st.y += st.vy * dt;
          }

          const speed = Math.hypot(st.vx, st.vy);
          const targetTilt = cs.dynamicTilt
            ? Math.max(-0.11, Math.min(0.11, (st.vx / 2200) * 0.11))
            : 0;
          st.tiltRad += (targetTilt - st.tiltRad) * Math.min(1, dt * 16);

          if (cs.clickBounce) {
            const targetScale = st.pressed ? 0.85 : 1.0;
            const aS = 340 * (targetScale - st.pressScale) - 26 * st.pressVel;
            st.pressVel += aS * dt;
            st.pressScale += st.pressVel * dt;
          } else {
            st.pressScale = 1;
          }

          const currentFrame: BakedCursorFrame = {
            t: now,
            x: st.x,
            y: st.y,
            vx: st.vx,
            vy: st.vy,
            speed,
            tiltRad: st.tiltRad,
            scale: st.pressScale,
            alpha: 1,
            cursor: st.shape,
          };

          st.history.unshift(currentFrame);
          const cutoff = now - Math.max(30, ts.lengthMs);
          while (st.history.length > 1 && st.history[st.history.length - 1].t < cutoff) {
            st.history.pop();
          }

          // Sample up to 7 evenly spaced trail points
          const trailPts: BakedCursorFrame[] = [];
          const count = Math.min(7, Math.max(0, st.history.length - 1));
          for (let i = 1; i <= count; i++) {
            const idx = Math.min(
              st.history.length - 1,
              Math.floor((i / count) * (st.history.length - 1))
            );
            trailPts.push(st.history[idx]);
          }

          // Background grid surface
          const grad = ctx.createLinearGradient(0, 0, w, h);
          grad.addColorStop(0, '#101524');
          grad.addColorStop(1, '#19152D');
          ctx.fillStyle = grad;
          ctx.fillRect(0, 0, w, h);

          // Subtle dot matrix
          ctx.fillStyle = 'rgba(255,255,255,0.06)';
          for (let gx = 20; gx < w; gx += 24) {
            for (let gy = 20; gy < h; gy += 24) {
              ctx.fillRect(gx, gy, 1.5, 1.5);
            }
          }

          // Mini interactive zones inside sandbox (Hand button + I-Beam text pill)
          ctx.fillStyle = 'rgba(10, 132, 255, 0.16)';
          ctx.strokeStyle = 'rgba(10, 132, 255, 0.45)';
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.roundRect(18, h - 42, 92, 26, 8);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = 'rgba(255,255,255,0.85)';
          ctx.font = '500 11px "Segoe UI", sans-serif';
          ctx.fillText('按钮 · 手型', 35, h - 25);

          ctx.fillStyle = 'rgba(255,255,255,0.06)';
          ctx.strokeStyle = 'rgba(255,255,255,0.14)';
          ctx.beginPath();
          ctx.roundRect(122, h - 42, 106, 26, 8);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = 'rgba(255,255,255,0.7)';
          ctx.fillText('文本 · I-Beam', 140, h - 25);

          // Click ripples
          st.ripples = st.ripples.filter((r) => now - r.t <= 460);
          if (cs.clickRipple) {
            for (const rip of st.ripples) {
              const p = (now - rip.t) / 460;
              const eased = 1 - Math.pow(1 - p, 3);
              const rad = 6 + 30 * eased * (cs.size * 0.72);
              const alpha = Math.pow(1 - p, 1.8) * 0.8;
              const col = rip.button === 'right' ? cs.rightRippleColor : cs.rippleColor;
              ctx.save();
              ctx.globalAlpha = alpha;
              ctx.beginPath();
              ctx.arc(rip.x, rip.y, rad, 0, Math.PI * 2);
              ctx.strokeStyle = col;
              ctx.lineWidth = 2 * (1 - p * 0.5);
              ctx.stroke();
              ctx.restore();
            }
          }

          // Subtle motion trail + vector cursor
          const effScale = cs.size * 0.85 * st.pressScale;
          if (cs.enabled) {
            drawCursorTrail(ctx, trailPts, currentFrame, cs, ts, effScale, (x, y) => ({
              x,
              y,
            }));
            drawVectorCursor(ctx, {
              x: st.x,
              y: st.y,
              scale: effScale,
              style: cs.style,
              shape: st.shape,
              accentColor: cs.accentColor,
              tiltRad: st.tiltRad,
              highlightHalo: cs.highlightHalo,
              haloColor: cs.haloColor,
              haloOpacity: cs.haloOpacity,
              timeMs: now,
            });
          }

          ctx.restore();
        }
      }
      rafId = requestAnimationFrame(loop);
    };

    rafId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(rafId);
  }, []);

  const updatePointer = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    const st = stateRef.current;
    st.inside = true;
    st.targetX = x;
    st.targetY = y;
    if (x >= 18 && x <= 110 && y >= rect.height - 42 && y <= rect.height - 16) {
      st.shape = 'pointer';
    } else if (x >= 122 && x <= 228 && y >= rect.height - 42 && y <= rect.height - 16) {
      st.shape = 'ibeam';
    } else {
      st.shape = 'arrow';
    }
  };

  return (
    <div className="relative rounded-xl overflow-hidden border border-white/10 shadow-inner">
      <canvas
        ref={canvasRef}
        style={{ height }}
        className="w-full block cursor-none"
        onMouseEnter={updatePointer}
        onMouseMove={updatePointer}
        onMouseLeave={() => {
          stateRef.current.inside = false;
          stateRef.current.pressed = false;
        }}
        onMouseDown={(e) => {
          e.preventDefault();
          const st = stateRef.current;
          st.pressed = true;
          st.ripples.push({
            t: performance.now(),
            x: st.x,
            y: st.y,
            button: e.button === 2 ? 'right' : 'left',
          });
        }}
        onMouseUp={() => {
          stateRef.current.pressed = false;
        }}
        onContextMenu={(e) => e.preventDefault()}
      />
      <div className="absolute top-2.5 left-3 px-2 py-0.5 rounded-full bg-black/45 backdrop-blur-md border border-white/10 text-[10px] text-white/75 pointer-events-none">
        移入鼠标并点击，实时感受 macOS 光标、丝滑物理与略微拖尾
      </div>
    </div>
  );
};
