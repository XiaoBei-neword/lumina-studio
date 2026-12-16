import type { CursorShape, CursorStyleId } from '../types/studio';

export interface DrawCursorOptions {
  x: number;
  y: number;
  scale: number;
  style: CursorStyleId;
  shape: CursorShape;
  accentColor?: string;
  alpha?: number;
  tiltRad?: number;
  withShadow?: boolean;
  highlightHalo?: boolean;
  haloColor?: string;
  haloOpacity?: number;
  timeMs?: number;
}

interface Palette {
  fill: string;
  stroke: string;
  strokeWidth: number;
}

function getPalette(style: CursorStyleId, accentColor: string): Palette {
  switch (style) {
    case 'macos-white':
      return { fill: '#FFFFFF', stroke: '#111318', strokeWidth: 1.55 };
    case 'macos-accent':
      return { fill: accentColor || '#0A84FF', stroke: '#FFFFFF', strokeWidth: 1.75 };
    case 'win11':
      return { fill: '#FFFFFF', stroke: '#111318', strokeWidth: 1.45 };
    case 'macos-black':
    default:
      return { fill: '#0A0A0D', stroke: '#FFFFFF', strokeWidth: 1.7 };
  }
}

/**
 * Crisp high-DPI vector cursor renderer (always razor-sharp at 4x scale & 3x camera zoom).
 * All shapes are authored with exact hotspot alignment at local (0, 0).
 */
export function drawVectorCursor(ctx: CanvasRenderingContext2D, opts: DrawCursorOptions): void {
  const alpha = opts.alpha ?? 1;
  if (alpha <= 0.005) return;

  const scale = Math.max(0.2, opts.scale);
  const palette = getPalette(opts.style, opts.accentColor || '#0A84FF');

  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.translate(opts.x, opts.y);

  // Optional presenter highlight halo behind cursor
  if (opts.highlightHalo) {
    const haloR = 22 * scale;
    const grad = ctx.createRadialGradient(0, 0, haloR * 0.15, 0, 0, haloR);
    const haloColor = opts.haloColor || '#38BDF8';
    const haloAlpha = opts.haloOpacity ?? 0.26;
    ctx.save();
    ctx.globalAlpha *= haloAlpha;
    grad.addColorStop(0, haloColor);
    grad.addColorStop(0.65, haloColor);
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, 0, haloR, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Spotlight touch-dot style (iPadOS / Keynote minimal circle)
  if (opts.style === 'spotlight') {
    if (opts.withShadow !== false) {
      ctx.shadowColor = 'rgba(0, 0, 0, 0.35)';
      ctx.shadowBlur = 10 * scale;
      ctx.shadowOffsetY = 2 * scale;
    }
    const r = 10.5 * scale;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.26)';
    ctx.fill();
    ctx.lineWidth = 2.0 * scale;
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.92)';
    ctx.stroke();

    // Inner precision dot
    ctx.shadowColor = 'transparent';
    ctx.beginPath();
    ctx.arc(0, 0, 2.5 * scale, 0, Math.PI * 2);
    ctx.fillStyle = opts.accentColor || '#0A84FF';
    ctx.fill();

    ctx.restore();
    return;
  }

  if (opts.tiltRad) {
    ctx.rotate(opts.tiltRad);
  }

  ctx.scale(scale, scale);

  if (opts.withShadow !== false) {
    ctx.shadowColor = 'rgba(0, 0, 0, 0.36)';
    ctx.shadowBlur = 4.5 * scale;
    ctx.shadowOffsetX = 0.8 * scale;
    ctx.shadowOffsetY = 2.2 * scale;
  }

  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  switch (opts.shape) {
    case 'pointer':
      drawMacPointerHand(ctx);
      break;
    case 'ibeam':
      drawMacIBeam(ctx, palette);
      break;
    case 'crosshair':
      drawMacCrosshair(ctx);
      break;
    case 'ew-resize':
      drawMacResizeArrows(ctx, 0, palette);
      break;
    case 'ns-resize':
      drawMacResizeArrows(ctx, Math.PI / 2, palette);
      break;
    case 'nwse-resize':
      drawMacResizeArrows(ctx, Math.PI / 4, palette);
      break;
    case 'nesw-resize':
      drawMacResizeArrows(ctx, -Math.PI / 4, palette);
      break;
    case 'move':
      drawMacMoveCursor(ctx, palette);
      break;
    case 'wait':
      drawMacWaitCursor(ctx, opts.timeMs || 0);
      break;
    case 'not-allowed':
      drawMacNotAllowed(ctx);
      break;
    case 'arrow':
    default:
      if (opts.style === 'win11') {
        drawWin11Arrow(ctx, palette);
      } else {
        drawMacArrow(ctx, palette);
      }
      break;
  }

  ctx.restore();
}

/**
 * Authentic macOS Sequoia/Sonoma arrow geometry:
 * Tip hotspot at (0, 0), crisp angled body + iconic tail stem, white border + jet-black fill.
 */
function drawMacArrow(ctx: CanvasRenderingContext2D, p: Palette): void {
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(0, 17.6);
  ctx.lineTo(4.2, 13.7);
  ctx.lineTo(7.4, 20.6);
  ctx.lineTo(10.1, 19.3);
  ctx.lineTo(6.9, 12.5);
  ctx.lineTo(12.6, 12.5);
  ctx.closePath();

  // Outer crisp border first (with shadow), then solid fill on top without shadow bleed
  ctx.strokeStyle = p.stroke;
  ctx.lineWidth = p.strokeWidth * 2;
  ctx.stroke();

  ctx.save();
  ctx.shadowColor = 'transparent';
  ctx.fillStyle = p.fill;
  ctx.fill();
  ctx.restore();
}

/**
 * Clean Windows 11 Fluent rounded arrow cursor.
 */
function drawWin11Arrow(ctx: CanvasRenderingContext2D, p: Palette): void {
  ctx.beginPath();
  ctx.moveTo(0.8, 0.8);
  ctx.lineTo(0.8, 17.2);
  ctx.lineTo(5.1, 13.4);
  ctx.lineTo(8.3, 19.8);
  ctx.lineTo(10.6, 18.7);
  ctx.lineTo(7.5, 12.4);
  ctx.lineTo(12.8, 12.4);
  ctx.closePath();

  ctx.strokeStyle = p.stroke;
  ctx.lineWidth = p.strokeWidth * 1.9;
  ctx.stroke();

  ctx.save();
  ctx.shadowColor = 'transparent';
  ctx.fillStyle = p.fill;
  ctx.fill();
  ctx.restore();
}

/**
 * Authentic macOS Pointing Hand cursor (hotspot at index fingertip (0,0)).
 */
function drawMacPointerHand(ctx: CanvasRenderingContext2D): void {
  ctx.save();
  ctx.translate(-6.5, -1);

  ctx.beginPath();
  // Index finger tip at (6.5, 1)
  ctx.moveTo(5.0, 2.4);
  ctx.quadraticCurveTo(5.0, 0.4, 6.6, 0.4);
  ctx.quadraticCurveTo(8.2, 0.4, 8.2, 2.4);
  ctx.lineTo(8.2, 8.2);
  // Middle finger
  ctx.quadraticCurveTo(8.6, 6.9, 10.1, 7.1);
  ctx.quadraticCurveTo(11.4, 7.2, 11.4, 8.8);
  // Ring finger
  ctx.quadraticCurveTo(11.9, 7.6, 13.3, 7.8);
  ctx.quadraticCurveTo(14.5, 8.0, 14.5, 9.5);
  // Pinky
  ctx.quadraticCurveTo(15.0, 8.7, 16.2, 9.0);
  ctx.quadraticCurveTo(17.2, 9.3, 17.1, 11.1);
  // Right palm edge
  ctx.lineTo(16.8, 15.2);
  ctx.quadraticCurveTo(16.6, 19.2, 13.3, 20.6);
  ctx.lineTo(7.8, 20.6);
  ctx.quadraticCurveTo(5.5, 20.4, 4.1, 18.4);
  // Thumb
  ctx.lineTo(1.2, 14.0);
  ctx.quadraticCurveTo(0.2, 12.5, 1.3, 11.5);
  ctx.quadraticCurveTo(2.4, 10.6, 3.8, 11.9);
  ctx.lineTo(5.0, 13.2);
  ctx.closePath();

  ctx.strokeStyle = '#111318';
  ctx.lineWidth = 2.4;
  ctx.stroke();

  ctx.save();
  ctx.shadowColor = 'transparent';
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();

  // Subtle finger separator strokes
  ctx.strokeStyle = '#111318';
  ctx.lineWidth = 1.05;
  ctx.beginPath();
  ctx.moveTo(8.2, 8.2);
  ctx.lineTo(8.2, 11.2);
  ctx.moveTo(11.4, 8.8);
  ctx.lineTo(11.3, 11.4);
  ctx.moveTo(14.5, 9.5);
  ctx.lineTo(14.3, 11.8);
  ctx.stroke();
  ctx.restore();

  ctx.restore();
}

/**
 * Classic macOS serif I-Beam text cursor (hotspot at center (0, 0)).
 */
function drawMacIBeam(ctx: CanvasRenderingContext2D, p: Palette): void {
  const drawPath = () => {
    ctx.beginPath();
    // Vertical stem
    ctx.moveTo(0, -8.5);
    ctx.lineTo(0, 8.5);
    // Top serifs
    ctx.moveTo(-3.6, -9.2);
    ctx.quadraticCurveTo(-0.8, -9.2, 0, -7.8);
    ctx.quadraticCurveTo(0.8, -9.2, 3.6, -9.2);
    // Bottom serifs
    ctx.moveTo(-3.6, 9.2);
    ctx.quadraticCurveTo(-0.8, 9.2, 0, 7.8);
    ctx.quadraticCurveTo(0.8, 9.2, 3.6, 9.2);
    // Middle subtle tick
    ctx.moveTo(-2.1, 0);
    ctx.lineTo(2.1, 0);
  };

  // White contrast halo
  drawPath();
  ctx.strokeStyle = p.stroke;
  ctx.lineWidth = 3.2;
  ctx.stroke();

  // Crisp inner bar
  ctx.save();
  ctx.shadowColor = 'transparent';
  drawPath();
  ctx.strokeStyle = p.fill;
  ctx.lineWidth = 1.35;
  ctx.stroke();
  ctx.restore();
}

function drawMacCrosshair(ctx: CanvasRenderingContext2D): void {
  const drawCross = () => {
    ctx.beginPath();
    ctx.moveTo(-9, 0);
    ctx.lineTo(-2.2, 0);
    ctx.moveTo(2.2, 0);
    ctx.lineTo(9, 0);
    ctx.moveTo(0, -9);
    ctx.lineTo(0, -2.2);
    ctx.moveTo(0, 2.2);
    ctx.lineTo(0, 9);
  };
  drawCross();
  ctx.strokeStyle = '#FFFFFF';
  ctx.lineWidth = 3.4;
  ctx.stroke();

  ctx.save();
  ctx.shadowColor = 'transparent';
  drawCross();
  ctx.strokeStyle = '#0A0A0D';
  ctx.lineWidth = 1.4;
  ctx.stroke();
  ctx.restore();
}

function drawMacResizeArrows(
  ctx: CanvasRenderingContext2D,
  angleRad: number,
  p: Palette
): void {
  ctx.save();
  ctx.rotate(angleRad);

  ctx.beginPath();
  ctx.moveTo(-10, 0);
  ctx.lineTo(-5.2, -4.4);
  ctx.lineTo(-5.2, -1.6);
  ctx.lineTo(5.2, -1.6);
  ctx.lineTo(5.2, -4.4);
  ctx.lineTo(10, 0);
  ctx.lineTo(5.2, 4.4);
  ctx.lineTo(5.2, 1.6);
  ctx.lineTo(-5.2, 1.6);
  ctx.lineTo(-5.2, 4.4);
  ctx.closePath();

  ctx.strokeStyle = p.stroke;
  ctx.lineWidth = 2.6;
  ctx.stroke();

  ctx.save();
  ctx.shadowColor = 'transparent';
  ctx.fillStyle = p.fill;
  ctx.fill();
  ctx.restore();

  ctx.restore();
}

function drawMacMoveCursor(ctx: CanvasRenderingContext2D, p: Palette): void {
  drawMacResizeArrows(ctx, 0, p);
  drawMacResizeArrows(ctx, Math.PI / 2, p);
}

function drawMacWaitCursor(ctx: CanvasRenderingContext2D, timeMs: number): void {
  const angle = ((timeMs / 900) * Math.PI * 2) % (Math.PI * 2);
  ctx.save();
  ctx.rotate(angle);

  const colors = ['#FF453A', '#FF9F0A', '#FFD60A', '#30D158', '#0A84FF', '#BF5AF2'];
  const r = 8.5;
  for (let i = 0; i < 6; i++) {
    const a0 = (i / 6) * Math.PI * 2;
    const a1 = ((i + 1) / 6) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.arc(0, 0, r, a0, a1);
    ctx.closePath();
    ctx.fillStyle = colors[i];
    ctx.fill();
  }
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(255,255,255,0.85)';
  ctx.lineWidth = 1.4;
  ctx.stroke();
  ctx.restore();
}

function drawMacNotAllowed(ctx: CanvasRenderingContext2D): void {
  ctx.beginPath();
  ctx.arc(0, 0, 8.5, 0, Math.PI * 2);
  ctx.strokeStyle = '#FFFFFF';
  ctx.lineWidth = 3.8;
  ctx.stroke();

  ctx.save();
  ctx.shadowColor = 'transparent';
  ctx.beginPath();
  ctx.arc(0, 0, 8.5, 0, Math.PI * 2);
  ctx.strokeStyle = '#FF453A';
  ctx.lineWidth = 2.1;
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-5.6, -5.6);
  ctx.lineTo(5.6, 5.6);
  ctx.stroke();
  ctx.restore();
}
