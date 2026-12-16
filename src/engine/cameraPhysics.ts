import type { CameraSettings, MouseSample, ZoomSegment } from '../types/studio';
import type { BakedCursorTrack } from './cursorPhysics';
import { sampleBakedCursor } from './cursorPhysics';

export interface BakedCameraFrame {
  t: number;
  cx: number;
  cy: number;
  zoom: number;
  velX: number;
  velY: number;
  velZoom: number;
}

export interface BakedCameraTrack {
  stepMs: number;
  durationMs: number;
  frames: BakedCameraFrame[];
}

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function easeInOutCubic(t: number): number {
  const x = clamp(t, 0, 1);
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
}

/**
 * Automatically analyzes mouse clicks and interaction clusters to produce
 * clean Screen-Studio-style zoom segments that smoothly follow the mouse.
 */
export function generateAutoZoomSegments(
  samples: MouseSample[],
  durationMs: number,
  defaultZoom = 2.0
): ZoomSegment[] {
  const clicks = samples.filter(
    (s) => s.event === 'ldown' || s.event === 'rdown'
  );
  if (clicks.length === 0 || durationMs < 800) {
    return [];
  }

  const mergeGapMs = 2600;
  const leadInMs = 340;
  const holdAfterMs = 1750;

  const clusters: { startMs: number; endMs: number; firstX: number; firstY: number }[] = [];
  for (const c of clicks) {
    const last = clusters[clusters.length - 1];
    if (last && c.t - last.endMs <= mergeGapMs) {
      last.endMs = c.t;
    } else {
      clusters.push({
        startMs: c.t,
        endMs: c.t,
        firstX: c.x,
        firstY: c.y,
      });
    }
  }

  const segments: ZoomSegment[] = [];
  for (let i = 0; i < clusters.length; i++) {
    const cl = clusters[i];
    const segStart = Math.max(0, Math.round(cl.startMs - leadInMs));
    const segEnd = Math.min(durationMs, Math.round(cl.endMs + holdAfterMs));
    if (segEnd - segStart < 900) continue;

    // Avoid overlapping previous segment
    const prev = segments[segments.length - 1];
    if (prev && segStart < prev.endMs + 250) {
      prev.endMs = Math.max(prev.endMs, segEnd);
      continue;
    }

    segments.push({
      id: `zoom-${i + 1}-${segStart}`,
      startMs: segStart,
      endMs: segEnd,
      zoom: clamp(defaultZoom, 1.2, 3.5),
      mode: 'follow-mouse',
      fixedX: cl.firstX,
      fixedY: cl.firstY,
      followStrength: 0.85,
      easeInMs: 460,
      easeOutMs: 520,
    });
  }

  return segments;
}

/**
 * Clamp camera center (cx, cy) so the zoomed viewport NEVER shows outside the captured screen.
 */
export function clampCameraCenter(
  cx: number,
  cy: number,
  zoom: number,
  srcW: number,
  srcH: number
): { cx: number; cy: number } {
  const z = Math.max(1.0, zoom);
  const halfViewW = srcW / (2 * z);
  const halfViewH = srcH / (2 * z);
  return {
    cx: clamp(cx, halfViewW, Math.max(halfViewW, srcW - halfViewW)),
    cy: clamp(cy, halfViewH, Math.max(halfViewH, srcH - halfViewH)),
  };
}

/**
 * Deterministic 120Hz camera simulation supporting:
 * - always-follow: continuous zoom tracking the cursor with comfort deadzone
 * - auto-zoom / manual: smooth S-curve timeline segments with mouse-follow or fixed focus
 */
export function simulateCameraTrack(
  bakedCursor: BakedCursorTrack,
  durationMs: number,
  srcW: number,
  srcH: number,
  settings: CameraSettings
): BakedCameraTrack {
  const stepMs = 1000 / 120;
  const dt = stepMs / 1000;
  const totalSteps = Math.max(2, Math.ceil(durationMs / stepMs) + 1);
  const frames: BakedCameraFrame[] = new Array(totalSteps);

  const smooth = clamp(settings.followSmoothness, 0, 1);
  const omega = lerp(18, 4.2, smooth); // critically damped camera spring frequency
  const zeta = 1.0;

  const initCursor = sampleBakedCursor(bakedCursor, 0);
  let cx = settings.mode === 'always-follow' ? initCursor.x : srcW * 0.5;
  let cy = settings.mode === 'always-follow' ? initCursor.y : srcH * 0.5;
  let vx = 0;
  let vy = 0;
  let prevZoom = 1.0;

  // Sort segments by startMs
  const segments = [...(settings.segments || [])].sort(
    (a, b) => a.startMs - b.startMs
  );

  for (let i = 0; i < totalSteps; i++) {
    const t = i * stepMs;
    const cur = sampleBakedCursor(bakedCursor, t);

    let zoom = 1.0;
    let targetX = srcW * 0.5;
    let targetY = srcH * 0.5;
    let useDeadzone = false;

    if (settings.mode === 'always-follow') {
      zoom = clamp(settings.defaultZoom, 1.0, 3.5);
      // Gentle intro zoom-in over first 450ms for cinematic start
      const intro = easeInOutCubic(Math.min(1, t / 450));
      zoom = lerp(1.0, zoom, intro);
      targetX = cur.x;
      targetY = cur.y;
      useDeadzone = true;
    } else {
      // Evaluate active zoom segment (auto-zoom or manual)
      let bestWeight = 0;
      let activeSeg: ZoomSegment | null = null;
      for (const seg of segments) {
        if (t < seg.startMs || t > seg.endMs) continue;
        const dur = Math.max(1, seg.endMs - seg.startMs);
        const easeIn = Math.min(seg.easeInMs || 450, dur * 0.45);
        const easeOut = Math.min(seg.easeOutMs || 500, dur * 0.45);
        let w = 1;
        if (t - seg.startMs < easeIn) {
          w = easeInOutCubic((t - seg.startMs) / Math.max(1, easeIn));
        } else if (seg.endMs - t < easeOut) {
          w = easeInOutCubic((seg.endMs - t) / Math.max(1, easeOut));
        }
        if (w > bestWeight) {
          bestWeight = w;
          activeSeg = seg;
        }
      }

      if (activeSeg && bestWeight > 0.001) {
        zoom = lerp(1.0, clamp(activeSeg.zoom, 1.0, 3.5), bestWeight);
        if (activeSeg.mode === 'fixed' && activeSeg.fixedX != null && activeSeg.fixedY != null) {
          targetX = lerp(srcW * 0.5, activeSeg.fixedX, bestWeight);
          targetY = lerp(srcH * 0.5, activeSeg.fixedY, bestWeight);
        } else {
          const followMix = clamp(activeSeg.followStrength ?? 0.85, 0.1, 1);
          const anchorX = activeSeg.fixedX ?? cur.x;
          const anchorY = activeSeg.fixedY ?? cur.y;
          const focusX = lerp(anchorX, cur.x, followMix);
          const focusY = lerp(anchorY, cur.y, followMix);
          targetX = lerp(srcW * 0.5, focusX, bestWeight);
          targetY = lerp(srcH * 0.5, focusY, bestWeight);
          useDeadzone = bestWeight > 0.7;
        }
      }
    }

    // Apply soft comfort deadzone so small cursor jiggles don't rock the viewport
    if (useDeadzone && zoom > 1.05 && settings.deadzone > 0.01) {
      const viewW = srcW / zoom;
      const viewH = srcH / zoom;
      const dzX = viewW * settings.deadzone * 0.5;
      const dzY = viewH * settings.deadzone * 0.5;
      const dx = targetX - cx;
      const dy = targetY - cy;
      if (Math.abs(dx) <= dzX) {
        targetX = cx;
      } else {
        targetX = cx + (dx - Math.sign(dx) * dzX);
      }
      if (Math.abs(dy) <= dzY) {
        targetY = cy;
      } else {
        targetY = cy + (dy - Math.sign(dy) * dzY);
      }
    }

    // Clamp target within valid viewport bounds BEFORE spring integration
    const clampedTarget = clampCameraCenter(targetX, targetY, zoom, srcW, srcH);

    // Critically damped spring step
    const ax = omega * omega * (clampedTarget.cx - cx) - 2 * zeta * omega * vx;
    const ay = omega * omega * (clampedTarget.cy - cy) - 2 * zeta * omega * vy;
    vx += ax * dt;
    vy += ay * dt;
    cx += vx * dt;
    cy += vy * dt;

    // Hard boundary clamp so frame never ever shows outside screen
    const clamped = clampCameraCenter(cx, cy, zoom, srcW, srcH);
    cx = clamped.cx;
    cy = clamped.cy;

    const velZoom = (zoom - prevZoom) / dt;
    prevZoom = zoom;

    frames[i] = {
      t,
      cx,
      cy,
      zoom,
      velX: vx,
      velY: vy,
      velZoom,
    };
  }

  return { stepMs, durationMs, frames };
}

export function sampleBakedCamera(track: BakedCameraTrack, timeMs: number): BakedCameraFrame {
  const { frames, stepMs } = track;
  if (frames.length === 0) {
    return { t: timeMs, cx: 0, cy: 0, zoom: 1, velX: 0, velY: 0, velZoom: 0 };
  }
  const exactIdx = clamp(timeMs / stepMs, 0, frames.length - 1);
  const idx0 = Math.floor(exactIdx);
  const idx1 = Math.min(frames.length - 1, idx0 + 1);
  const frac = exactIdx - idx0;
  const a = frames[idx0];
  const b = frames[idx1];
  return {
    t: timeMs,
    cx: lerp(a.cx, b.cx, frac),
    cy: lerp(a.cy, b.cy, frac),
    zoom: lerp(a.zoom, b.zoom, frac),
    velX: lerp(a.velX, b.velX, frac),
    velY: lerp(a.velY, b.velY, frac),
    velZoom: lerp(a.velZoom, b.velZoom, frac),
  };
}
