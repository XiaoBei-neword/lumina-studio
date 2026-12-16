import type { BackgroundSettings } from '../types/studio';

export interface WallpaperPreset {
  id: string;
  name: string;
  base: [string, string];
  angle: number;
  orbs: { x: number; y: number; r: number; color: string }[];
  previewCss: string;
}

export const WALLPAPER_PRESETS: WallpaperPreset[] = [
  {
    id: 'sequoia-aurora',
    name: 'Sequoia 极光',
    base: ['#0B1224', '#13223F'],
    angle: 135,
    orbs: [
      { x: 0.18, y: 0.22, r: 0.62, color: 'rgba(56, 189, 248, 0.42)' },
      { x: 0.82, y: 0.28, r: 0.58, color: 'rgba(168, 85, 247, 0.40)' },
      { x: 0.52, y: 0.88, r: 0.65, color: 'rgba(16, 185, 129, 0.30)' },
    ],
    previewCss:
      'radial-gradient(circle at 20% 20%, rgba(56,189,248,0.55), transparent 55%), radial-gradient(circle at 82% 28%, rgba(168,85,247,0.5), transparent 55%), linear-gradient(135deg, #0B1224, #13223F)',
  },
  {
    id: 'sonoma-sunset',
    name: 'Sonoma 晚霞',
    base: ['#1E112A', '#3B1836'],
    angle: 145,
    orbs: [
      { x: 0.2, y: 0.18, r: 0.6, color: 'rgba(251, 113, 133, 0.48)' },
      { x: 0.8, y: 0.25, r: 0.55, color: 'rgba(251, 191, 36, 0.36)' },
      { x: 0.45, y: 0.85, r: 0.62, color: 'rgba(139, 92, 246, 0.44)' },
    ],
    previewCss:
      'radial-gradient(circle at 22% 20%, rgba(251,113,133,0.6), transparent 55%), radial-gradient(circle at 80% 25%, rgba(251,191,36,0.45), transparent 52%), linear-gradient(145deg, #1E112A, #3B1836)',
  },
  {
    id: 'ventura-cobalt',
    name: 'Ventura 湛蓝',
    base: ['#0A1633', '#15306B'],
    angle: 130,
    orbs: [
      { x: 0.22, y: 0.78, r: 0.62, color: 'rgba(37, 99, 235, 0.55)' },
      { x: 0.78, y: 0.2, r: 0.55, color: 'rgba(34, 211, 238, 0.40)' },
      { x: 0.55, y: 0.52, r: 0.5, color: 'rgba(99, 102, 241, 0.34)' },
    ],
    previewCss:
      'radial-gradient(circle at 78% 20%, rgba(34,211,238,0.5), transparent 52%), radial-gradient(circle at 22% 78%, rgba(37,99,235,0.6), transparent 58%), linear-gradient(130deg, #0A1633, #15306B)',
  },
  {
    id: 'midnight-obsidian',
    name: '暗夜黑曜',
    base: ['#0A0B0F', '#161822'],
    angle: 160,
    orbs: [
      { x: 0.3, y: 0.15, r: 0.55, color: 'rgba(148, 163, 184, 0.16)' },
      { x: 0.75, y: 0.82, r: 0.55, color: 'rgba(59, 130, 246, 0.14)' },
    ],
    previewCss:
      'radial-gradient(circle at 30% 15%, rgba(148,163,184,0.22), transparent 55%), linear-gradient(160deg, #0A0B0F, #161822)',
  },
  {
    id: 'titanium-graphite',
    name: '钛金深灰',
    base: ['#1C1E26', '#2D313D'],
    angle: 135,
    orbs: [
      { x: 0.2, y: 0.2, r: 0.6, color: 'rgba(226, 232, 240, 0.16)' },
      { x: 0.85, y: 0.8, r: 0.55, color: 'rgba(100, 116, 139, 0.22)' },
    ],
    previewCss:
      'radial-gradient(circle at 20% 20%, rgba(226,232,240,0.22), transparent 55%), linear-gradient(135deg, #1C1E26, #2D313D)',
  },
  {
    id: 'keynote-light',
    name: '极简晨白',
    base: ['#E9EEF5', '#F8FAFC'],
    angle: 135,
    orbs: [
      { x: 0.18, y: 0.22, r: 0.55, color: 'rgba(147, 197, 253, 0.36)' },
      { x: 0.82, y: 0.78, r: 0.58, color: 'rgba(216, 180, 254, 0.34)' },
    ],
    previewCss:
      'radial-gradient(circle at 18% 22%, rgba(147,197,253,0.45), transparent 55%), radial-gradient(circle at 82% 78%, rgba(216,180,254,0.42), transparent 55%), linear-gradient(135deg, #E9EEF5, #F8FAFC)',
  },
  {
    id: 'cyber-violet',
    name: '赛博紫韵',
    base: ['#160B2B', '#28134A'],
    angle: 125,
    orbs: [
      { x: 0.25, y: 0.25, r: 0.58, color: 'rgba(192, 132, 252, 0.45)' },
      { x: 0.78, y: 0.72, r: 0.6, color: 'rgba(244, 114, 182, 0.40)' },
      { x: 0.72, y: 0.18, r: 0.45, color: 'rgba(56, 189, 248, 0.32)' },
    ],
    previewCss:
      'radial-gradient(circle at 25% 25%, rgba(192,132,252,0.55), transparent 55%), radial-gradient(circle at 78% 72%, rgba(244,114,182,0.5), transparent 55%), linear-gradient(125deg, #160B2B, #28134A)',
  },
  {
    id: 'emerald-mist',
    name: '翡翠森雾',
    base: ['#071E1F', '#103436'],
    angle: 140,
    orbs: [
      { x: 0.22, y: 0.28, r: 0.58, color: 'rgba(45, 212, 191, 0.40)' },
      { x: 0.80, y: 0.75, r: 0.60, color: 'rgba(52, 211, 153, 0.36)' },
      { x: 0.70, y: 0.22, r: 0.45, color: 'rgba(56, 189, 248, 0.25)' },
    ],
    previewCss:
      'radial-gradient(circle at 22% 28%, rgba(45,212,191,0.5), transparent 55%), radial-gradient(circle at 80% 75%, rgba(52,211,153,0.45), transparent 55%), linear-gradient(140deg, #071E1F, #103436)',
  },
];

const imageCache = new Map<string, HTMLImageElement>();

function drawLinearGradient(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  c1: string,
  c2: string,
  angleDeg: number
): void {
  const rad = ((angleDeg - 90) * Math.PI) / 180;
  const cx = w * 0.5;
  const cy = h * 0.5;
  const len = Math.hypot(w, h) * 0.5;
  const x0 = cx - Math.cos(rad) * len;
  const y0 = cy - Math.sin(rad) * len;
  const x1 = cx + Math.cos(rad) * len;
  const y1 = cy + Math.sin(rad) * len;
  const grad = ctx.createLinearGradient(x0, y0, x1, y1);
  grad.addColorStop(0, c1);
  grad.addColorStop(1, c2);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);
}

export function drawStudioBackground(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  bg: BackgroundSettings
): void {
  if (bg.type === 'none') {
    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, w, h);
    return;
  }

  if (bg.type === 'solid') {
    ctx.fillStyle = bg.color1 || '#111318';
    ctx.fillRect(0, 0, w, h);
    return;
  }

  if (bg.type === 'gradient') {
    drawLinearGradient(ctx, w, h, bg.color1, bg.color2, bg.angle);
    return;
  }

  if (bg.type === 'image' && bg.imageUrl) {
    let img = imageCache.get(bg.imageUrl);
    if (!img) {
      img = new Image();
      img.src = bg.imageUrl;
      imageCache.set(bg.imageUrl, img);
    }
    if (img.complete && img.naturalWidth > 0) {
      const scale = Math.max(w / img.naturalWidth, h / img.naturalHeight);
      const dw = img.naturalWidth * scale;
      const dh = img.naturalHeight * scale;
      ctx.drawImage(img, (w - dw) * 0.5, (h - dh) * 0.5, dw, dh);
      return;
    }
  }

  // Preset mesh gradient
  const preset =
    WALLPAPER_PRESETS.find((p) => p.id === bg.presetId) || WALLPAPER_PRESETS[0];
  drawLinearGradient(ctx, w, h, preset.base[0], preset.base[1], preset.angle);

  const diag = Math.hypot(w, h);
  for (const orb of preset.orbs) {
    const ox = orb.x * w;
    const oy = orb.y * h;
    const or = orb.r * diag * 0.62;
    const rg = ctx.createRadialGradient(ox, oy, 0, ox, oy, or);
    rg.addColorStop(0, orb.color);
    rg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = rg;
    ctx.fillRect(0, 0, w, h);
  }
}
