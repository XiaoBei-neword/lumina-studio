import type { CursorSettings, TrailSettings } from '../types/studio';
import type { BakedCursorFrame } from './cursorPhysics';
import { drawVectorCursor } from './cursors';

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / Math.max(1e-5, edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

/**
 * Speed-gated subtle motion trail renderer.
 * Completely invisible when stationary or moving slowly; glides in smoothly on motion.
 */
export function drawCursorTrail(
  ctx: CanvasRenderingContext2D,
  historyNewestFirst: BakedCursorFrame[],
  current: BakedCursorFrame,
  cursorSettings: CursorSettings,
  trailSettings: TrailSettings,
  effectiveScale: number,
  mapPoint: (x: number, y: number) => { x: number; y: number }
): void {
  if (
    trailSettings.style === 'none' ||
    trailSettings.intensity <= 0.01 ||
    historyNewestFirst.length === 0 ||
    current.alpha <= 0.02
  ) {
    return;
  }

  // Smooth velocity gating so trail only appears during purposeful movement
  const threshold = Math.max(40, trailSettings.speedThreshold || 190);
  const speedFactor = smoothstep(threshold, threshold * 4.2, current.speed);
  if (speedFactor <= 0.01) return;

  const masterAlpha = trailSettings.intensity * speedFactor * current.alpha;

  // 1) Luminous tapered ribbon (for 'ribbon' and 'hybrid')
  if (trailSettings.style === 'ribbon' || trailSettings.style === 'hybrid') {
    const ribbonOpacity =
      trailSettings.style === 'hybrid' ? masterAlpha * 0.34 : masterAlpha * 0.56;
    drawTaperedRibbon(
      ctx,
      current,
      historyNewestFirst,
      trailSettings.color || '#FFFFFF',
      ribbonOpacity,
      effectiveScale,
      mapPoint
    );
  }

  // 2) Subtle ProMotion ghost echoes (for 'ghost' and 'hybrid')
  if (trailSettings.style === 'ghost' || trailSettings.style === 'hybrid') {
    const ghostPeak =
      trailSettings.style === 'hybrid' ? masterAlpha * 0.24 : masterAlpha * 0.30;
    const count = historyNewestFirst.length;
    const curMapped = mapPoint(current.x, current.y);

    // Draw oldest -> newest so newer echoes softly layer above older ones
    for (let i = count - 1; i >= 0; i--) {
      const h = historyNewestFirst[i];
      const frac = (i + 1) / (count + 1); // 0 = newest, 1 = oldest
      const mapped = mapPoint(h.x, h.y);
      const dist = Math.hypot(mapped.x - curMapped.x, mapped.y - curMapped.y);
      if (dist < 1.8) continue;

      // Exponential falloff keeps the trail understated and sleek
      const echoAlpha = ghostPeak * Math.pow(1 - frac, 2.05);
      if (echoAlpha < 0.012) continue;

      const echoScale = effectiveScale * (0.98 - frac * 0.14);

      drawVectorCursor(ctx, {
        x: mapped.x,
        y: mapped.y,
        scale: echoScale,
        style: cursorSettings.style,
        shape: h.cursor,
        accentColor: cursorSettings.accentColor,
        alpha: echoAlpha,
        tiltRad: h.tiltRad,
        withShadow: false,
        highlightHalo: false,
        timeMs: h.t,
      });
    }
  }
}

function drawTaperedRibbon(
  ctx: CanvasRenderingContext2D,
  current: BakedCursorFrame,
  historyNewestFirst: BakedCursorFrame[],
  color: string,
  opacity: number,
  effectiveScale: number,
  mapPoint: (x: number, y: number) => { x: number; y: number }
): void {
  if (opacity <= 0.01) return;

  // Offset slightly from arrow tip into visual center of cursor body
  const offsetX = 4.2 * effectiveScale;
  const offsetY = 6.2 * effectiveScale;

  const pts: { x: number; y: number }[] = [];
  const head = mapPoint(current.x, current.y);
  pts.push({ x: head.x + offsetX, y: head.y + offsetY });
  for (const h of historyNewestFirst) {
    const m = mapPoint(h.x, h.y);
    pts.push({ x: m.x + offsetX, y: m.y + offsetY });
  }

  if (pts.length < 2) return;

  const maxWidth = 7.5 * effectiveScale;
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i];
    const p1 = pts[i + 1];
    const t0 = i / (pts.length - 1);
    const segAlpha = opacity * Math.pow(1 - t0, 1.85);
    const width = Math.max(0.6, maxWidth * (1 - t0));

    if (segAlpha < 0.008) continue;

    ctx.beginPath();
    ctx.moveTo(p0.x, p0.y);
    ctx.lineTo(p1.x, p1.y);
    ctx.strokeStyle = color;
    ctx.globalAlpha = segAlpha;
    ctx.lineWidth = width;
    ctx.stroke();
  }

  ctx.restore();
}
