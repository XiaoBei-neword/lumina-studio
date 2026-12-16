import type { MouseSample, StudioProject } from '../types/studio';
import {
  createDefaultBackgroundSettings,
  createDefaultCameraSettings,
  createDefaultCursorSettings,
  createDefaultTrailSettings,
} from '../types/studio';
import { generateAutoZoomSegments } from './cameraPhysics';

function easeInOut(t: number): number {
  return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
}

/**
 * Generates a realistic 10-second interactive macOS-style desktop demo project
 * with smooth cursor sweeps, button clicks, typing hover, and auto-zoom segments.
 */
export function createDemoProject(): StudioProject {
  const width = 1920;
  const height = 1080;
  const durationMs = 10000;
  const fps = 60;

  // Choreographed waypoints across the mock desktop UI
  const waypoints: {
    t: number;
    x: number;
    y: number;
    cursor: MouseSample['cursor'];
    click?: 'left' | 'right';
  }[] = [
    { t: 0, x: 960, y: 540, cursor: 'arrow' },
    { t: 900, x: 420, y: 310, cursor: 'pointer', click: 'left' },
    { t: 1650, x: 460, y: 320, cursor: 'pointer' },
    { t: 2550, x: 1320, y: 340, cursor: 'pointer', click: 'left' },
    { t: 3300, x: 1360, y: 350, cursor: 'pointer' },
    { t: 4300, x: 940, y: 630, cursor: 'ibeam', click: 'left' },
    { t: 5400, x: 1120, y: 630, cursor: 'ibeam' },
    { t: 6500, x: 1460, y: 790, cursor: 'pointer', click: 'left' },
    { t: 7400, x: 1460, y: 790, cursor: 'pointer', click: 'right' },
    { t: 8600, x: 680, y: 760, cursor: 'arrow' },
    { t: 10000, x: 960, y: 540, cursor: 'arrow' },
  ];

  const samples: MouseSample[] = [];
  const stepMs = 16;

  for (let i = 0; i < waypoints.length - 1; i++) {
    const a = waypoints[i];
    const b = waypoints[i + 1];
    const span = Math.max(1, b.t - a.t);
    for (let t = a.t; t < b.t; t += stepMs) {
      const f = easeInOut((t - a.t) / span);
      // Slight natural arc
      const arc = Math.sin(f * Math.PI) * (i % 2 === 0 ? -36 : 30);
      const x = a.x + (b.x - a.x) * f;
      const y = a.y + (b.y - a.y) * f + arc;
      samples.push({
        t,
        x,
        y,
        cursor: f > 0.72 ? b.cursor : a.cursor,
        visible: true,
        event: 'move',
        buttons: 0,
      });
    }
    if (b.click) {
      samples.push({
        t: b.t,
        x: b.x,
        y: b.y,
        cursor: b.cursor,
        visible: true,
        event: b.click === 'left' ? 'ldown' : 'rdown',
        buttons: b.click === 'left' ? 1 : 2,
      });
      samples.push({
        t: b.t + 95,
        x: b.x,
        y: b.y,
        cursor: b.cursor,
        visible: true,
        event: b.click === 'left' ? 'lup' : 'rup',
        buttons: 0,
      });
    }
  }

  const camera = createDefaultCameraSettings('auto-zoom');
  camera.segments = generateAutoZoomSegments(samples, durationMs, 2.05);

  return {
    id: 'demo-showcase',
    name: 'Lumina 演示项目 — macOS 丝滑光标与智能聚焦',
    createdAt: new Date().toISOString(),
    videoFile: '__demo__',
    isDemo: true,
    width,
    height,
    fps,
    durationMs,
    captureRect: { x: 0, y: 0, width, height },
    trimStartMs: 0,
    trimEndMs: durationMs,
    mouseSamples: samples,
    cursor: createDefaultCursorSettings('macos-black'),
    trail: createDefaultTrailSettings(),
    camera,
    background: createDefaultBackgroundSettings(),
  };
}

/**
 * Renders a crisp, animated mock macOS-style productivity desktop onto an offscreen canvas
 * for the interactive Demo Project (1920x1080) so users can test zoom, cursor, trail & export immediately.
 */
export function renderDemoDesktopFrame(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  timeMs: number
): void {
  // Subtle dark desktop backdrop
  const bg = ctx.createLinearGradient(0, 0, w, h);
  bg.addColorStop(0, '#0E1117');
  bg.addColorStop(1, '#161B26');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Top Menu Bar
  ctx.fillStyle = 'rgba(22, 26, 36, 0.92)';
  ctx.fillRect(0, 0, w, 42);
  ctx.fillStyle = 'rgba(255,255,255,0.08)';
  ctx.fillRect(0, 41, w, 1);
  ctx.fillStyle = '#E2E8F0';
  ctx.font = '600 18px "Segoe UI", sans-serif';
  ctx.fillText('Lumina Design Workspace', 32, 27);
  ctx.fillStyle = '#94A3B8';
  ctx.font = '16px "Segoe UI", sans-serif';
  ctx.fillText('文件   编辑   视图   动画   导出', 290, 27);
  ctx.fillText('20:54   100%', w - 140, 27);

  // Main App Window Card
  const wx = 170;
  const wy = 92;
  const ww = w - 340;
  const wh = h - 180;
  ctx.save();
  ctx.fillStyle = '#141822';
  roundRect(ctx, wx, wy, ww, wh, 18);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.10)';
  ctx.lineWidth = 2;
  ctx.stroke();

  // Traffic lights
  const dots = ['#FF5F57', '#FEBC2E', '#28C840'];
  dots.forEach((col, i) => {
    ctx.beginPath();
    ctx.arc(wx + 32 + i * 24, wy + 28, 7, 0, Math.PI * 2);
    ctx.fillStyle = col;
    ctx.fill();
  });

  ctx.fillStyle = '#94A3B8';
  ctx.font = '500 17px "Segoe UI", sans-serif';
  ctx.fillText('产品发布会演示 — 动效与交互原型.studio', wx + 125, wy + 34);

  // Divider
  ctx.fillStyle = 'rgba(255,255,255,0.06)';
  ctx.fillRect(wx, wy + 56, ww, 1);

  // Left interactive card (highlighted around t=900..2200ms)
  const card1Active = timeMs >= 900 && timeMs <= 2400;
  ctx.fillStyle = card1Active ? 'rgba(10, 132, 255, 0.16)' : '#1B2130';
  roundRect(ctx, wx + 44, wy + 92, 520, 290, 16);
  ctx.fill();
  ctx.strokeStyle = card1Active ? '#0A84FF' : 'rgba(255,255,255,0.08)';
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.fillStyle = '#38BDF8';
  ctx.font = '600 18px "Segoe UI", sans-serif';
  ctx.fillText('01 · 智能聚焦引擎', wx + 76, wy + 142);
  ctx.fillStyle = '#F8FAFC';
  ctx.font = '700 32px "Segoe UI", sans-serif';
  ctx.fillText('自动识别点击聚类', wx + 76, wy + 194);
  ctx.fillStyle = '#94A3B8';
  ctx.font = '19px "Segoe UI", sans-serif';
  ctx.fillText('平滑放大并实时追踪鼠标焦点', wx + 76, wy + 236);

  // Action pill button inside card 1
  ctx.fillStyle = card1Active ? '#0A84FF' : '#263044';
  roundRect(ctx, wx + 76, wy + 276, 170, 48, 12);
  ctx.fill();
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '600 18px "Segoe UI", sans-serif';
  ctx.fillText(card1Active ? '已激活聚焦 ✓' : '点击启用聚焦', wx + 104, wy + 306);

  // Right interactive card (highlighted around t=2550..4100ms)
  const card2Active = timeMs >= 2550 && timeMs <= 4100;
  ctx.fillStyle = card2Active ? 'rgba(191, 90, 242, 0.16)' : '#1B2130';
  roundRect(ctx, wx + 600, wy + 92, ww - 644, 290, 16);
  ctx.fill();
  ctx.strokeStyle = card2Active ? '#BF5AF2' : 'rgba(255,255,255,0.08)';
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.fillStyle = '#C084FC';
  ctx.font = '600 18px "Segoe UI", sans-serif';
  ctx.fillText('02 · 矢量 macOS 光标 + 丝滑拖尾', wx + 636, wy + 142);
  ctx.fillStyle = '#F8FAFC';
  ctx.font = '700 32px "Segoe UI", sans-serif';
  ctx.fillText('120Hz 临界阻尼弹簧物理', wx + 636, wy + 194);
  ctx.fillStyle = '#94A3B8';
  ctx.font = '19px "Segoe UI", sans-serif';
  ctx.fillText('任意放大倍率保持绝对清晰，运动时呈现细腻光学残影', wx + 636, wy + 236);

  ctx.fillStyle = card2Active ? '#BF5AF2' : '#263044';
  roundRect(ctx, wx + 636, wy + 276, 200, 48, 12);
  ctx.fill();
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '600 18px "Segoe UI", sans-serif';
  ctx.fillText(card2Active ? 'macOS 样式已应用' : '切换 macOS 光标', wx + 662, wy + 306);

  // Bottom code / text editor area (active around t=4300..6200ms)
  const editorActive = timeMs >= 4300 && timeMs <= 6200;
  ctx.fillStyle = '#10141D';
  roundRect(ctx, wx + 44, wy + 416, ww - 88, 390, 16);
  ctx.fill();
  ctx.strokeStyle = editorActive ? '#38BDF8' : 'rgba(255,255,255,0.08)';
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.fillStyle = '#64748B';
  ctx.font = '500 17px "Cascadia Code", Consolas, monospace';
  ctx.fillText('renderEngine.ts  —  60 FPS Hardware Compositor', wx + 76, wy + 462);

  const codeLines = [
    'const physics = simulateCursorTrack(samples, durationMs, {',
    '  style: "macos-black",      // 正宗 macOS 高清矢量光标',
    '  smoothing: 0.62,           // 120Hz 临界阻尼弹簧丝滑算法',
    '  trail: { style: "ghost", intensity: 0.48 }, // 略微丝滑拖尾',
    '  camera: { mode: "auto-zoom", zoom: 2.05 },  // 聚焦跟随鼠标',
    '});',
  ];

  const typedChars = editorActive
    ? Math.floor(((timeMs - 4300) / 1700) * 28)
    : timeMs > 6200
      ? 28
      : 0;

  codeLines.forEach((line, idx) => {
    ctx.fillStyle = idx === 1 || idx === 3 ? '#7DD3FC' : '#E2E8F0';
    ctx.font = '20px "Cascadia Code", Consolas, monospace';
    ctx.fillText(line, wx + 76, wy + 518 + idx * 36);
  });

  // Animated typing line
  const extraText = 'exportMP4({ fps: 60, crf: 16 });'.slice(0, typedChars);
  ctx.fillStyle = '#34D399';
  ctx.font = '20px "Cascadia Code", Consolas, monospace';
  ctx.fillText(extraText, wx + 76, wy + 518 + codeLines.length * 36 + 8);

  // Blinking caret
  if (Math.floor(timeMs / 450) % 2 === 0 && editorActive) {
    const caretW = ctx.measureText(extraText).width;
    ctx.fillStyle = '#38BDF8';
    ctx.fillRect(wx + 78 + caretW, wy + 498 + codeLines.length * 36 + 8, 3, 24);
  }

  // Export button in bottom right of mock editor (clicked around t=6500ms)
  const btnActive = timeMs >= 6500 && timeMs <= 8200;
  ctx.fillStyle = btnActive ? '#30D158' : '#0A84FF';
  roundRect(ctx, wx + ww - 270, wy + 730, 190, 52, 14);
  ctx.fill();
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '700 19px "Segoe UI", sans-serif';
  ctx.fillText(btnActive ? '导出完成 60fps' : '导出高清 MP4', wx + ww - 240, wy + 763);

  ctx.restore();
}

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
