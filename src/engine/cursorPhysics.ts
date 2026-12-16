import type { CursorSettings, CursorShape, MouseSample } from '../types/studio';

export interface BakedCursorFrame {
  t: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  speed: number;
  tiltRad: number;
  scale: number;
  alpha: number;
  cursor: CursorShape;
}

export interface ClickRippleEvent {
  t: number;
  x: number;
  y: number;
  button: 'left' | 'right';
}

export interface BakedCursorTrack {
  stepMs: number;
  durationMs: number;
  frames: BakedCursorFrame[];
  ripples: ClickRippleEvent[];
}

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/**
 * Deterministic 120Hz critically-damped spring cursor physics simulation.
 * Produces identical state for forward playback, backward scrubbing, and offline export.
 */
export function simulateCursorTrack(
  rawSamples: MouseSample[],
  durationMs: number,
  captureWidth: number,
  captureHeight: number,
  settings: CursorSettings
): BakedCursorTrack {
  const stepMs = 1000 / 120; // 8.333ms fixed physics step
  const dt = stepMs / 1000;
  const totalSteps = Math.max(2, Math.ceil(durationMs / stepMs) + 1);
  const frames: BakedCursorFrame[] = new Array(totalSteps);
  const ripples: ClickRippleEvent[] = [];

  // Normalize and apply manual sync offset
  const samples = rawSamples
    .map((s) => ({
      ...s,
      t: s.t + (settings.syncOffsetMs || 0),
    }))
    .sort((a, b) => a.t - b.t);

  if (samples.length === 0) {
    const cx = captureWidth * 0.5;
    const cy = captureHeight * 0.5;
    for (let i = 0; i < totalSteps; i++) {
      frames[i] = {
        t: i * stepMs,
        x: cx,
        y: cy,
        vx: 0,
        vy: 0,
        speed: 0,
        tiltRad: 0,
        scale: 1,
        alpha: 0,
        cursor: 'arrow',
      };
    }
    return { stepMs, durationMs, frames, ripples };
  }

  // Extract click events for ripples & press bounce
  const pressEvents: { t: number; pressed: boolean; button: 'left' | 'right' }[] = [];
  for (const s of samples) {
    if (s.event === 'ldown' || s.event === 'rdown') {
      const button = s.event === 'ldown' ? 'left' : 'right';
      pressEvents.push({ t: s.t, pressed: true, button });
    } else if (s.event === 'lup' || s.event === 'rup') {
      const button = s.event === 'lup' ? 'left' : 'right';
      pressEvents.push({ t: s.t, pressed: false, button });
    }
  }

  // Critically-damped spring parameters:
  // smoothing = 0 -> instant raw tracking, smoothing = 1 -> silky cinematic glide
  const smoothing = clamp(settings.smoothing, 0, 1);
  const omega = lerp(72, 13, smoothing); // natural frequency (rad/s)
  const zeta = 1.0; // critically damped -> zero overshoot

  let x = samples[0].x;
  let y = samples[0].y;
  let vx = 0;
  let vy = 0;

  let pressScale = 1.0;
  let pressVel = 0.0;
  let isPressed = false;
  let pressEventIdx = 0;

  let tiltRad = 0;
  let idleTimeSec = 0;
  let lastRawMoveX = x;
  let lastRawMoveY = y;
  let alpha = samples[0].visible ? 1 : 0;

  let sampleIdx = 0;

  for (let i = 0; i < totalSteps; i++) {
    const t = i * stepMs;

    // Advance raw sample pointer
    while (sampleIdx < samples.length - 1 && samples[sampleIdx + 1].t <= t) {
      sampleIdx++;
    }

    const cur = samples[sampleIdx];
    const next = sampleIdx < samples.length - 1 ? samples[sampleIdx + 1] : cur;

    let targetX = cur.x;
    let targetY = cur.y;
    if (next.t > cur.t && t >= cur.t) {
      const frac = clamp((t - cur.t) / (next.t - cur.t), 0, 1);
      targetX = lerp(cur.x, next.x, frac);
      targetY = lerp(cur.y, next.y, frac);
    }

    // Track press/release events occurring in this tick
    while (pressEventIdx < pressEvents.length && pressEvents[pressEventIdx].t <= t) {
      const pe = pressEvents[pressEventIdx];
      isPressed = pe.pressed;
      if (pe.pressed) {
        ripples.push({ t: pe.t, x, y, button: pe.button });
      }
      pressEventIdx++;
    }

    // Subtle deadzone for hand micro-jitter when nearly stationary
    const rawMoveDist = Math.hypot(targetX - lastRawMoveX, targetY - lastRawMoveY);
    if (rawMoveDist > 1.2 || isPressed) {
      lastRawMoveX = targetX;
      lastRawMoveY = targetY;
      idleTimeSec = 0;
    } else {
      idleTimeSec += dt;
    }

    if (smoothing <= 0.02) {
      const prevX = x;
      const prevY = y;
      x = targetX;
      y = targetY;
      vx = (x - prevX) / dt;
      vy = (y - prevY) / dt;
    } else {
      // Exact-ish semi-implicit critically damped spring integration at 120Hz
      const ax = omega * omega * (targetX - x) - 2 * zeta * omega * vx;
      const ay = omega * omega * (targetY - y) - 2 * zeta * omega * vy;
      vx += ax * dt;
      vy += ay * dt;
      x += vx * dt;
      y += vy * dt;
    }

    const speed = Math.hypot(vx, vy);

    // Subtle velocity-induced cursor tilt
    const targetTilt = settings.dynamicTilt
      ? clamp((vx / 2600) * 0.11, -0.11, 0.11)
      : 0;
    tiltRad += (targetTilt - tiltRad) * Math.min(1, dt * 16);

    // Click press squash & bounce spring
    if (settings.clickBounce) {
      const targetScale = isPressed ? 0.85 : 1.0;
      const kScale = 340;
      const cScale = 26;
      const aScale = kScale * (targetScale - pressScale) - cScale * pressVel;
      pressVel += aScale * dt;
      pressScale += pressVel * dt;
    } else {
      pressScale = 1.0;
      pressVel = 0;
    }

    // Visibility & idle auto-hide
    const wantsVisible =
      cur.visible &&
      (settings.idleHideSeconds <= 0 || idleTimeSec < settings.idleHideSeconds);
    const targetAlpha = wantsVisible ? 1 : 0;
    const fadeSpeed = wantsVisible ? 14 : 4.5;
    alpha += (targetAlpha - alpha) * Math.min(1, dt * fadeSpeed);
    if (alpha < 0.004) alpha = 0;
    if (alpha > 0.996) alpha = 1;

    frames[i] = {
      t,
      x,
      y,
      vx,
      vy,
      speed,
      tiltRad,
      scale: pressScale,
      alpha,
      cursor: cur.cursor || 'arrow',
    };
  }

  return { stepMs, durationMs, frames, ripples };
}

export function sampleBakedCursor(track: BakedCursorTrack, timeMs: number): BakedCursorFrame {
  const { frames, stepMs } = track;
  if (frames.length === 0) {
    return {
      t: timeMs,
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      speed: 0,
      tiltRad: 0,
      scale: 1,
      alpha: 0,
      cursor: 'arrow',
    };
  }
  const exactIdx = clamp(timeMs / stepMs, 0, frames.length - 1);
  const idx0 = Math.floor(exactIdx);
  const idx1 = Math.min(frames.length - 1, idx0 + 1);
  const frac = exactIdx - idx0;
  const a = frames[idx0];
  const b = frames[idx1];

  return {
    t: timeMs,
    x: lerp(a.x, b.x, frac),
    y: lerp(a.y, b.y, frac),
    vx: lerp(a.vx, b.vx, frac),
    vy: lerp(a.vy, b.vy, frac),
    speed: lerp(a.speed, b.speed, frac),
    tiltRad: lerp(a.tiltRad, b.tiltRad, frac),
    scale: lerp(a.scale, b.scale, frac),
    alpha: lerp(a.alpha, b.alpha, frac),
    cursor: a.cursor,
  };
}

/**
 * Sample N evenly spaced historical positions going backwards over lengthMs
 * from timeMs (newest first -> oldest last).
 */
export function sampleCursorHistory(
  track: BakedCursorTrack,
  timeMs: number,
  lengthMs: number,
  sampleCount: number
): BakedCursorFrame[] {
  const result: BakedCursorFrame[] = [];
  if (sampleCount <= 0 || lengthMs <= 0) return result;
  for (let i = 1; i <= sampleCount; i++) {
    const dtMs = (i / sampleCount) * lengthMs;
    const t = Math.max(0, timeMs - dtMs);
    result.push(sampleBakedCursor(track, t));
  }
  return result;
}
