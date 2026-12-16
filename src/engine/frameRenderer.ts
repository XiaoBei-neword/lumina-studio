import type {
  AspectRatioId,
  BackgroundSettings,
  CameraSettings,
  CursorSettings,
  TrailSettings,
} from '../types/studio';
import { drawStudioBackground } from './backgrounds';
import type { BakedCameraTrack } from './cameraPhysics';
import { sampleBakedCamera } from './cameraPhysics';
import type { BakedCursorTrack } from './cursorPhysics';
import { sampleBakedCursor, sampleCursorHistory } from './cursorPhysics';
import { drawVectorCursor } from './cursors';
import { drawCursorTrail } from './trailRenderer';

export interface CompositeRenderSettings {
  cursor: CursorSettings;
  trail: TrailSettings;
  camera: CameraSettings;
  background: BackgroundSettings;
}

export function getOutputDimensions(
  aspect: AspectRatioId,
  srcW: number,
  srcH: number,
  targetHeight = 1080
): { width: number; height: number } {
  let ratio = srcW / Math.max(1, srcH);
  switch (aspect) {
    case '16:9':
      ratio = 16 / 9;
      break;
    case '16:10':
      ratio = 16 / 10;
      break;
    case '9:16':
      ratio = 9 / 16;
      break;
    case '1:1':
      ratio = 1;
      break;
    case 'native':
    default:
      ratio = srcW / Math.max(1, srcH);
      break;
  }

  let outW: number;
  let outH: number;
  if (aspect === '9:16') {
    outW = Math.round(targetHeight * (9 / 16));
    outH = targetHeight;
    // Keep 9:16 high res (e.g. 1080x1920 when targetHeight=1080)
    if (targetHeight <= 1080) {
      outW = targetHeight;
      outH = Math.round(targetHeight * (16 / 9));
    }
  } else {
    outH = targetHeight;
    outW = Math.round(targetHeight * ratio);
  }

  // Ensure even dimensions for H.264 yuv420p
  outW = Math.max(64, Math.floor(outW / 2) * 2);
  outH = Math.max(64, Math.floor(outH / 2) * 2);
  return { width: outW, height: outH };
}

function traceRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  const radius = Math.max(0, Math.min(r, w * 0.5, h * 0.5));
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

/**
 * Unified deterministic compositor shared by 60fps live preview AND frame-accurate offline export.
 */
export function renderCompositeFrame(
  ctx: CanvasRenderingContext2D,
  videoSource: CanvasImageSource,
  outW: number,
  outH: number,
  srcW: number,
  srcH: number,
  timeMs: number,
  bakedCursor: BakedCursorTrack,
  bakedCamera: BakedCameraTrack,
  settings: CompositeRenderSettings
): { zoom: number; cursorSpeed: number } {
  const { background, cursor, trail, camera } = settings;

  // 1. Studio Wallpaper Background
  drawStudioBackground(ctx, outW, outH, background);

  // 2. Compute screen frame placement inside output canvas
  const paddingFrac = background.type === 'none' ? 0 : background.padding;
  const availW = outW * (1 - paddingFrac * 2);
  const availH = outH * (1 - paddingFrac * 2);

  const srcAspect = srcW / Math.max(1, srcH);
  const availAspect = availW / Math.max(1, availH);

  let frameW: number;
  let frameH: number;
  if (availAspect > srcAspect) {
    frameH = availH;
    frameW = frameH * srcAspect;
  } else {
    frameW = availW;
    frameH = frameW / srcAspect;
  }

  const frameX = (outW - frameW) * 0.5;
  const frameY = (outH - frameH) * 0.5;
  const uiScale = outH / 1080;
  const radius =
    background.type === 'none' ? 0 : background.borderRadius * uiScale;

  // 3. Layered macOS Drop Shadow
  if (background.type !== 'none' && background.shadowIntensity > 0.01) {
    const s = background.shadowIntensity;
    ctx.save();
    traceRoundedRect(ctx, frameX, frameY, frameW, frameH, radius);
    ctx.shadowColor = `rgba(0, 0, 0, ${(0.48 * s).toFixed(3)})`;
    ctx.shadowBlur = 54 * uiScale * s;
    ctx.shadowOffsetY = 22 * uiScale * s;
    ctx.fillStyle = '#000000';
    ctx.fill();

    // Secondary tighter contact shadow
    ctx.shadowColor = `rgba(0, 0, 0, ${(0.30 * s).toFixed(3)})`;
    ctx.shadowBlur = 16 * uiScale * s;
    ctx.shadowOffsetY = 6 * uiScale * s;
    ctx.fill();
    ctx.restore();
  }

  // 4. Sample Camera & Cursor at timeMs
  const cam = sampleBakedCamera(bakedCamera, timeMs);
  const cur = sampleBakedCursor(bakedCursor, timeMs);

  const viewW = srcW / cam.zoom;
  const viewH = srcH / cam.zoom;
  const viewLeft = cam.cx - viewW * 0.5;
  const viewTop = cam.cy - viewH * 0.5;

  // Maps raw capture coordinates -> output canvas coordinates
  const mapPoint = (sx: number, sy: number) => ({
    x: frameX + ((sx - viewLeft) / viewW) * frameW,
    y: frameY + ((sy - viewTop) / viewH) * frameH,
  });

  // 5. Clip to Rounded Screen Frame & Draw Zoomed Video
  ctx.save();
  traceRoundedRect(ctx, frameX, frameY, frameW, frameH, radius);
  ctx.clip();

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  ctx.drawImage(
    videoSource,
    viewLeft,
    viewTop,
    viewW,
    viewH,
    frameX,
    frameY,
    frameW,
    frameH
  );

  // Subtle velocity-driven camera motion blur during fast zoom/pan transitions
  if (camera.motionBlur > 0.02) {
    const camSpeed =
      Math.hypot(cam.velX, cam.velY) * 0.0012 + Math.abs(cam.velZoom) * 0.45;
    if (camSpeed > 0.14) {
      const blurStrength = Math.min(1, (camSpeed - 0.14) * 1.4) * camera.motionBlur;
      const ghosts = 2;
      for (let g = 1; g <= ghosts; g++) {
        const prevCam = sampleBakedCamera(bakedCamera, Math.max(0, timeMs - g * 14));
        const pw = srcW / prevCam.zoom;
        const ph = srcH / prevCam.zoom;
        const pl = prevCam.cx - pw * 0.5;
        const pt = prevCam.cy - ph * 0.5;
        ctx.save();
        ctx.globalAlpha = (0.16 / g) * blurStrength;
        ctx.drawImage(videoSource, pl, pt, pw, ph, frameX, frameY, frameW, frameH);
        ctx.restore();
      }
    }
  }

  // 6. Render Click Ripples, Subtle Motion Trail, and Crisp Vector macOS Cursor on top
  if (cursor.enabled) {
    const baseFrameScale = frameW / Math.max(1, srcW);
    // Natural adaptive cursor scale: slightly larger when zoomed in, never cartoonish
    const zoomCompensation = 1 + (Math.sqrt(cam.zoom) - 1) * 0.45;
    const effectiveScale = cursor.size * baseFrameScale * zoomCompensation * cur.scale;

    // 6a. Click Ripples
    if (cursor.clickRipple && bakedCursor.ripples.length > 0) {
      const rippleDurMs = 460;
      for (const rip of bakedCursor.ripples) {
        const age = timeMs - rip.t;
        if (age < 0 || age > rippleDurMs) continue;
        const progress = age / rippleDurMs;
        const eased = 1 - Math.pow(1 - progress, 3);
        const pos = mapPoint(rip.x, rip.y);
        const r = (6 + 34 * eased) * baseFrameScale * cursor.size * zoomCompensation;
        const alpha = Math.pow(1 - progress, 1.8) * 0.78;
        const col =
          rip.button === 'right'
            ? cursor.rightRippleColor || '#F59E0B'
            : cursor.rippleColor || '#60A5FA';

        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.beginPath();
        ctx.arc(pos.x, pos.y, r, 0, Math.PI * 2);
        ctx.strokeStyle = col;
        ctx.lineWidth = Math.max(1.2, 2.4 * baseFrameScale * (1 - progress * 0.55));
        ctx.stroke();

        // Soft inner flash
        ctx.globalAlpha = alpha * 0.16;
        ctx.fillStyle = col;
        ctx.fill();
        ctx.restore();
      }
    }

    // 6b. Subtle Motion Trail
    if (trail.style !== 'none' && trail.intensity > 0.01) {
      const history = sampleCursorHistory(bakedCursor, timeMs, trail.lengthMs, 7);
      drawCursorTrail(ctx, history, cur, cursor, trail, effectiveScale, mapPoint);
    }

    // 6c. Crisp Vector Cursor
    const mappedCur = mapPoint(cur.x, cur.y);
    drawVectorCursor(ctx, {
      x: mappedCur.x,
      y: mappedCur.y,
      scale: effectiveScale,
      style: cursor.style,
      shape: cur.cursor,
      accentColor: cursor.accentColor,
      alpha: cur.alpha,
      tiltRad: cur.tiltRad,
      withShadow: true,
      highlightHalo: cursor.highlightHalo,
      haloColor: cursor.haloColor,
      haloOpacity: cursor.haloOpacity,
      timeMs,
    });
  }

  ctx.restore();

  // 7. Subtle 1px macOS Glass Bevel Border
  if (background.type !== 'none' && background.insetBorder) {
    ctx.save();
    traceRoundedRect(ctx, frameX + 0.5, frameY + 0.5, frameW - 1, frameH - 1, radius);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.18)';
    ctx.lineWidth = Math.max(1, 1.2 * uiScale);
    ctx.stroke();
    ctx.restore();
  }

  return { zoom: cam.zoom, cursorSpeed: cur.speed };
}
