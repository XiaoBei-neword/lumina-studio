export type CursorShape =
  | 'arrow'
  | 'pointer'
  | 'ibeam'
  | 'crosshair'
  | 'wait'
  | 'ew-resize'
  | 'ns-resize'
  | 'nwse-resize'
  | 'nesw-resize'
  | 'move'
  | 'not-allowed';

export type MouseEventType =
  | 'move'
  | 'poll'
  | 'ldown'
  | 'lup'
  | 'rdown'
  | 'rup'
  | 'mdown'
  | 'mup'
  | 'wheel';

export interface MouseSample {
  /** Time in ms relative to video t=0 */
  t: number;
  /** X coordinate in capture-local pixels */
  x: number;
  /** Y coordinate in capture-local pixels */
  y: number;
  cursor: CursorShape;
  visible: boolean;
  event: MouseEventType;
  buttons: number;
  wheelDelta?: number;
}

export type CursorStyleId =
  | 'macos-black'
  | 'macos-white'
  | 'macos-accent'
  | 'win11'
  | 'spotlight';

export interface CursorSettings {
  enabled: boolean;
  style: CursorStyleId;
  accentColor: string;
  /** Scale multiplier 0.8 ~ 4.0 */
  size: number;
  /** Spring smoothing 0 (raw) ~ 1 (cinematic silky) */
  smoothing: number;
  dynamicTilt: boolean;
  clickBounce: boolean;
  clickRipple: boolean;
  rippleColor: string;
  rightRippleColor: string;
  highlightHalo: boolean;
  haloColor: string;
  haloOpacity: number;
  /** 0 = never auto-hide, >0 = hide after N seconds of inactivity */
  idleHideSeconds: number;
  /** Manual sync offset in ms (-500 ~ +500) */
  syncOffsetMs: number;
}

export type TrailStyleId = 'ghost' | 'ribbon' | 'hybrid' | 'none';

export interface TrailSettings {
  style: TrailStyleId;
  /** 0 ~ 1 */
  intensity: number;
  /** Trail duration in ms (25 ~ 180) */
  lengthMs: number;
  color: string;
  /** Speed threshold in px/s before trail emerges */
  speedThreshold: number;
}

export type CameraMode = 'auto-zoom' | 'always-follow' | 'manual';

export interface ZoomSegment {
  id: string;
  startMs: number;
  endMs: number;
  zoom: number;
  mode: 'follow-mouse' | 'fixed';
  fixedX?: number;
  fixedY?: number;
  /** 0.1 ~ 1.0 */
  followStrength: number;
  easeInMs: number;
  easeOutMs: number;
}

export interface CameraSettings {
  mode: CameraMode;
  defaultZoom: number;
  /** 0 ~ 1 camera tracking smoothness */
  followSmoothness: number;
  /** 0 ~ 0.35 center deadzone ratio for always-follow */
  deadzone: number;
  /** 0 ~ 1 subtle motion blur on rapid zoom/pan */
  motionBlur: number;
  segments: ZoomSegment[];
}

export type AspectRatioId = '16:9' | '16:10' | '9:16' | '1:1' | 'native';

export interface BackgroundSettings {
  type: 'preset' | 'gradient' | 'solid' | 'image' | 'none';
  presetId: string;
  color1: string;
  color2: string;
  angle: number;
  imageUrl?: string;
  /** 0 ~ 0.22 */
  padding: number;
  /** 0 ~ 36 px */
  borderRadius: number;
  /** 0 ~ 1 */
  shadowIntensity: number;
  aspectRatio: AspectRatioId;
  insetBorder: boolean;
}

export interface CaptureRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface StudioProject {
  id: string;
  name: string;
  createdAt: string;
  /** Filename inside project directory, or '__demo__' for synthetic demo */
  videoFile: string;
  /** Resolved lumina-media:// URL for renderer */
  videoUrl?: string;
  isDemo?: boolean;
  width: number;
  height: number;
  fps: number;
  durationMs: number;
  captureRect: CaptureRect;
  trimStartMs: number;
  trimEndMs: number;
  mouseSamples: MouseSample[];
  cursor: CursorSettings;
  trail: TrailSettings;
  camera: CameraSettings;
  background: BackgroundSettings;
}

export interface ProjectSummary {
  id: string;
  name: string;
  createdAt: string;
  width: number;
  height: number;
  fps: number;
  durationMs: number;
  videoUrl?: string;
}

export interface MonitorInfo {
  index: number;
  deviceName: string;
  primary: boolean;
  x: number;
  y: number;
  width: number;
  height: number;
  scaleFactor: number;
}

export interface WindowInfo {
  hwnd: number;
  title: string;
  processName: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface RecordingConfig {
  mode: 'display' | 'region' | 'window';
  monitorIndex: number;
  rect?: CaptureRect;
  windowHwnd?: number;
  windowTitle?: string;
  fps: number;
  countdownSeconds: number;
  defaultCursorStyle: CursorStyleId;
  defaultCameraMode: CameraMode;
}

export interface ExportOptions {
  format: 'mp4' | 'webm' | 'gif';
  resolution: 'native' | '720p' | '1080p' | '1440p' | '4k';
  fps: number;
  quality: 'lossless' | 'high' | 'balanced';
}

export function createDefaultCursorSettings(style: CursorStyleId = 'macos-black'): CursorSettings {
  return {
    enabled: true,
    style,
    accentColor: '#0A84FF',
    size: 1.65,
    smoothing: 0.62,
    dynamicTilt: true,
    clickBounce: true,
    clickRipple: true,
    rippleColor: '#60A5FA',
    rightRippleColor: '#F59E0B',
    highlightHalo: false,
    haloColor: '#38BDF8',
    haloOpacity: 0.26,
    idleHideSeconds: 0,
    syncOffsetMs: 0,
  };
}

export function createDefaultTrailSettings(): TrailSettings {
  return {
    style: 'ghost',
    intensity: 0.48,
    lengthMs: 65,
    color: '#FFFFFF',
    speedThreshold: 190,
  };
}

export function createDefaultCameraSettings(mode: CameraMode = 'auto-zoom'): CameraSettings {
  return {
    mode,
    defaultZoom: 2.0,
    followSmoothness: 0.72,
    deadzone: 0.14,
    motionBlur: 0.3,
    segments: [],
  };
}

export function createDefaultBackgroundSettings(): BackgroundSettings {
  return {
    type: 'preset',
    presetId: 'sequoia-aurora',
    color1: '#1E1B4B',
    color2: '#312E81',
    angle: 135,
    padding: 0.075,
    borderRadius: 16,
    shadowIntensity: 0.78,
    aspectRatio: '16:9',
    insetBorder: true,
  };
}
