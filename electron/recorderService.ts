import { ChildProcessWithoutNullStreams, spawn } from 'child_process';
import fs from 'fs';
import path from 'path';
import readline from 'readline';
import {
  probeVideoMetadata,
  resolveFfmpegPath,
  resolveWinHelperPath,
  runWinHelper,
} from './ffmpegResolver';
import {
  buildMediaUrl,
  getProjectDir,
  saveProjectJson,
} from './projectStore';

export type RecordingState = 'idle' | 'recording' | 'finalizing';

export interface StartRecordingPayload {
  mode: 'display' | 'region' | 'window';
  monitorIndex: number;
  rect?: { x: number; y: number; width: number; height: number };
  windowHwnd?: number;
  windowTitle?: string;
  fps: number;
  defaultCursorStyle: string;
  defaultCameraMode: string;
}

interface RawMouseSample {
  t: number;
  x: number;
  y: number;
  cursor: string;
  visible: boolean;
  event: string;
  buttons: number;
  wheelDelta?: number;
}

function makeEven(n: number): number {
  return Math.max(64, Math.floor(n / 2) * 2);
}

function generateAutoZoom(samples: RawMouseSample[], durationMs: number, defaultZoom = 2.0) {
  const clicks = samples.filter((s) => s.event === 'ldown' || s.event === 'rdown');
  if (clicks.length === 0 || durationMs < 800) return [];

  const mergeGapMs = 2600;
  const leadInMs = 340;
  const holdAfterMs = 1750;

  const clusters: { startMs: number; endMs: number; firstX: number; firstY: number }[] = [];
  for (const c of clicks) {
    const last = clusters[clusters.length - 1];
    if (last && c.t - last.endMs <= mergeGapMs) {
      last.endMs = c.t;
    } else {
      clusters.push({ startMs: c.t, endMs: c.t, firstX: c.x, firstY: c.y });
    }
  }

  const segments: any[] = [];
  for (let i = 0; i < clusters.length; i++) {
    const cl = clusters[i];
    const segStart = Math.max(0, Math.round(cl.startMs - leadInMs));
    const segEnd = Math.min(durationMs, Math.round(cl.endMs + holdAfterMs));
    if (segEnd - segStart < 900) continue;
    const prev = segments[segments.length - 1];
    if (prev && segStart < prev.endMs + 250) {
      prev.endMs = Math.max(prev.endMs, segEnd);
      continue;
    }
    segments.push({
      id: `zoom-${i + 1}-${segStart}`,
      startMs: segStart,
      endMs: segEnd,
      zoom: defaultZoom,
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

export class RecorderService {
  private state: RecordingState = 'idle';
  private ffmpegProc: ChildProcessWithoutNullStreams | null = null;
  private trackerProc: ChildProcessWithoutNullStreams | null = null;
  private projectId = '';
  private projectDir = '';
  private rawVideoPath = '';
  private captureRect = { x: 0, y: 0, width: 1920, height: 1080 };
  private fps = 60;
  private config: StartRecordingPayload | null = null;

  private trackerReadyEpochMs = 0;
  private firstVideoFrameEpochMs = 0;
  private spawnFfmpegEpochMs = 0;
  private rawSamples: RawMouseSample[] = [];
  private ffmpegStderrLog = '';
  private startWallMs = 0;

  public getState(): RecordingState {
    return this.state;
  }

  public getElapsedMs(): number {
    if (this.state !== 'recording') return 0;
    return Date.now() - this.startWallMs;
  }

  public async start(payload: StartRecordingPayload): Promise<{ projectId: string; captureRect: { x: number; y: number; width: number; height: number } }> {
    if (this.state !== 'idle') {
      throw new Error('录制正在进行中，请先停止当前录制。');
    }

    // Resolve physical monitor list to compute accurate physical capture bounds
    const monitorsJson = await runWinHelper(['monitors']);
    const monitors: {
      index: number;
      primary: boolean;
      x: number;
      y: number;
      width: number;
      height: number;
    }[] = JSON.parse(monitorsJson);

    const monitor =
      monitors.find((m) => m.index === payload.monitorIndex) ||
      monitors.find((m) => m.primary) ||
      monitors[0] || { index: 0, primary: true, x: 0, y: 0, width: 1920, height: 1080 };

    let absX = monitor.x;
    let absY = monitor.y;
    let width = makeEven(monitor.width);
    let height = makeEven(monitor.height);

    if ((payload.mode === 'region' || payload.mode === 'window') && payload.rect) {
      absX = Math.round(payload.rect.x);
      absY = Math.round(payload.rect.y);
      width = makeEven(Math.min(payload.rect.width, monitor.width));
      height = makeEven(Math.min(payload.rect.height, monitor.height));
    }

    // Clamp inside monitor bounds for ddagrab
    const relX = Math.max(0, Math.min(absX - monitor.x, monitor.width - width));
    const relY = Math.max(0, Math.min(absY - monitor.y, monitor.height - height));

    const now = new Date();
    const stamp =
      now.getFullYear().toString() +
      String(now.getMonth() + 1).padStart(2, '0') +
      String(now.getDate()).padStart(2, '0') +
      '_' +
      String(now.getHours()).padStart(2, '0') +
      String(now.getMinutes()).padStart(2, '0') +
      String(now.getSeconds()).padStart(2, '0');

    this.projectId = `rec_${stamp}`;
    this.projectDir = getProjectDir(this.projectId);
    fs.mkdirSync(this.projectDir, { recursive: true });
    this.rawVideoPath = path.join(this.projectDir, 'raw.mp4');
    this.captureRect = { x: absX, y: absY, width, height };
    this.fps = Math.max(15, Math.min(60, payload.fps || 60));
    this.config = payload;
    this.rawSamples = [];
    this.ffmpegStderrLog = '';
    this.trackerReadyEpochMs = 0;
    this.firstVideoFrameEpochMs = 0;

    // 1. Launch 120Hz Win32 Mouse Tracker first and await ready header
    await this.startMouseTracker();

    // 2. Launch cursor-less FFmpeg capture (DXGI ddagrab primary, gdigrab fallback)
    const useGdi = payload.mode === 'window';
    await this.startFfmpegCapture(monitor.index, relX, relY, absX, absY, width, height, useGdi);

    this.state = 'recording';
    this.startWallMs = Date.now();
    return { projectId: this.projectId, captureRect: this.captureRect };
  }

  private startMouseTracker(): Promise<void> {
    return new Promise((resolve, reject) => {
      const exe = resolveWinHelperPath();
      const proc = spawn(exe, ['track', '--hz', '120'], {
        windowsHide: true,
        stdio: ['pipe', 'pipe', 'pipe'],
      });
      this.trackerProc = proc;

      let resolved = false;
      const rl = readline.createInterface({ input: proc.stdout });
      rl.on('line', (line) => {
        const trimmed = line.trim();
        if (!trimmed) return;
        try {
          const obj = JSON.parse(trimmed);
          if (obj.type === 'ready') {
            this.trackerReadyEpochMs = obj.epochMs || Date.now();
            if (!resolved) {
              resolved = true;
              resolve();
            }
            return;
          }
          if (typeof obj.t === 'number') {
            this.rawSamples.push({
              t: obj.t,
              x: obj.x,
              y: obj.y,
              cursor: obj.c || 'arrow',
              visible: obj.v !== 0,
              event: obj.e || 'move',
              buttons: obj.b || 0,
              wheelDelta: obj.d || 0,
            });
          }
        } catch {
          // ignore malformed line
        }
      });

      proc.on('error', (err) => {
        if (!resolved) {
          resolved = true;
          reject(err);
        }
      });

      setTimeout(() => {
        if (!resolved) {
          this.trackerReadyEpochMs = Date.now();
          resolved = true;
          resolve();
        }
      }, 1500);
    });
  }

  private startFfmpegCapture(
    monitorIdx: number,
    relX: number,
    relY: number,
    absX: number,
    absY: number,
    width: number,
    height: number,
    useGdi: boolean
  ): Promise<void> {
    const ffmpeg = resolveFfmpegPath();
    const gop = Math.max(15, Math.round(this.fps / 2));

    const buildArgs = (gdi: boolean): string[] => {
      if (gdi) {
        return [
          '-y',
          '-hide_banner',
          '-loglevel',
          'info',
          '-stats_period',
          '0.05',
          '-f',
          'gdigrab',
          '-draw_mouse',
          '0',
          '-framerate',
          String(this.fps),
          '-offset_x',
          String(absX),
          '-offset_y',
          String(absY),
          '-video_size',
          `${width}x${height}`,
          '-i',
          'desktop',
          '-c:v',
          'libx264',
          '-preset',
          'ultrafast',
          '-tune',
          'zerolatency',
          '-crf',
          '16',
          '-g',
          String(gop),
          '-pix_fmt',
          'yuv420p',
          '-movflags',
          '+faststart',
          this.rawVideoPath,
        ];
      }

      const ddaFilter = `ddagrab=output_idx=${monitorIdx}:framerate=${this.fps}:draw_mouse=0:offset_x=${relX}:offset_y=${relY}:video_size=${width}x${height}:dup_frames=1,hwdownload,format=bgra,format=yuv420p`;
      return [
        '-y',
        '-hide_banner',
        '-loglevel',
        'info',
        '-stats_period',
        '0.05',
        '-f',
        'lavfi',
        '-i',
        ddaFilter,
        '-c:v',
        'libx264',
        '-preset',
        'ultrafast',
        '-tune',
        'zerolatency',
        '-crf',
        '16',
        '-g',
        String(gop),
        '-pix_fmt',
        'yuv420p',
        '-movflags',
        '+faststart',
        this.rawVideoPath,
      ];
    };

    const launch = (gdi: boolean): Promise<void> =>
      new Promise((resolve, reject) => {
        this.spawnFfmpegEpochMs = Date.now();
        const proc = spawn(ffmpeg, buildArgs(gdi), {
          windowsHide: true,
          stdio: ['pipe', 'pipe', 'pipe'],
        });
        this.ffmpegProc = proc;

        let started = false;
        let failedEarly = false;

        proc.stderr.on('data', (chunk: Buffer) => {
          const text = chunk.toString('utf-8');
          this.ffmpegStderrLog += text;
          if (this.ffmpegStderrLog.length > 16000) {
            this.ffmpegStderrLog = this.ffmpegStderrLog.slice(-12000);
          }

          if (!this.firstVideoFrameEpochMs) {
            const fm = text.match(/frame=\s*(\d+)/);
            if (fm && parseInt(fm[1], 10) >= 1) {
              this.firstVideoFrameEpochMs = Date.now();
            }
          }

          if (!started && (text.includes('frame=') || text.includes('Output #0'))) {
            started = true;
            resolve();
          }
        });

        proc.on('close', (code) => {
          if (!started && !failedEarly) {
            failedEarly = true;
            reject(new Error(`FFmpeg exited early (${code}): ${this.ffmpegStderrLog.slice(-400)}`));
          }
        });

        proc.on('error', (err) => {
          if (!started && !failedEarly) {
            failedEarly = true;
            reject(err);
          }
        });

        setTimeout(() => {
          if (!started && !failedEarly) {
            started = true;
            resolve();
          }
        }, 1200);
      });

    return launch(useGdi).catch(async (err) => {
      if (!useGdi) {
        // Automatic seamless fallback from ddagrab to gdigrab
        return launch(true);
      }
      throw err;
    });
  }

  public async stop(): Promise<Record<string, any>> {
    if (this.state !== 'recording') {
      throw new Error('当前没有正在进行的录制。');
    }
    this.state = 'finalizing';

    // 1. Stop mouse tracker cleanly
    if (this.trackerProc) {
      const tp = this.trackerProc;
      this.trackerProc = null;
      await new Promise<void>((resolve) => {
        const timer = setTimeout(() => {
          try {
            tp.kill();
          } catch {}
          resolve();
        }, 1500);
        tp.once('close', () => {
          clearTimeout(timer);
          resolve();
        });
        try {
          tp.stdin.write('STOP\n');
          tp.stdin.end();
        } catch {
          clearTimeout(timer);
          resolve();
        }
      });
    }

    // 2. Gracefully stop FFmpeg by writing 'q\n' to stdin so MP4 moov atom finalizes cleanly
    if (this.ffmpegProc) {
      const fp = this.ffmpegProc;
      this.ffmpegProc = null;
      await new Promise<void>((resolve) => {
        const timer = setTimeout(() => {
          try {
            fp.kill('SIGTERM');
          } catch {}
          resolve();
        }, 8000);
        fp.once('close', () => {
          clearTimeout(timer);
          resolve();
        });
        try {
          fp.stdin.write('q\n');
          fp.stdin.end();
        } catch {
          clearTimeout(timer);
          resolve();
        }
      });
    }

    // 3. Probe finalized video metadata
    const meta = await probeVideoMetadata(this.rawVideoPath);
    const durationMs = Math.max(500, meta.durationMs || Date.now() - this.startWallMs);
    const width = meta.width || this.captureRect.width;
    const height = meta.height || this.captureRect.height;
    const fps = meta.fps || this.fps;

    // 4. Synchronize mouse timestamps relative to first video frame & normalize coordinates
    const videoStartEpoch =
      this.firstVideoFrameEpochMs || this.spawnFfmpegEpochMs + 140;
    const offsetMs = videoStartEpoch - (this.trackerReadyEpochMs || this.spawnFfmpegEpochMs);

    const normalizedSamples: RawMouseSample[] = this.rawSamples
      .map((s) => ({
        ...s,
        t: Math.round((s.t - offsetMs) * 100) / 100,
        x: s.x - this.captureRect.x,
        y: s.y - this.captureRect.y,
      }))
      .filter((s) => s.t >= -150 && s.t <= durationMs + 150)
      .map((s) => ({ ...s, t: Math.max(0, Math.min(durationMs, s.t)) }));

    const cameraMode = this.config?.defaultCameraMode || 'auto-zoom';
    const cursorStyle = this.config?.defaultCursorStyle || 'macos-black';
    const autoSegments =
      cameraMode === 'auto-zoom'
        ? generateAutoZoom(normalizedSamples, durationMs, 2.0)
        : [];

    const displayDate = new Date().toLocaleString('zh-CN', {
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    });

    const project: Record<string, any> = {
      id: this.projectId,
      name: `屏幕录制 ${displayDate}`,
      createdAt: new Date().toISOString(),
      videoFile: 'raw.mp4',
      videoUrl: buildMediaUrl(this.projectId, 'raw.mp4'),
      width,
      height,
      fps,
      durationMs,
      captureRect: this.captureRect,
      trimStartMs: 0,
      trimEndMs: durationMs,
      mouseSamples: normalizedSamples,
      cursor: {
        enabled: true,
        style: cursorStyle,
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
      },
      trail: {
        style: 'ghost',
        intensity: 0.48,
        lengthMs: 65,
        color: '#FFFFFF',
        speedThreshold: 190,
      },
      camera: {
        mode: cameraMode,
        defaultZoom: 2.0,
        followSmoothness: 0.72,
        deadzone: 0.14,
        motionBlur: 0.3,
        segments: autoSegments,
      },
      background: {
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
      },
    };

    saveProjectJson(project);
    this.state = 'idle';
    return project;
  }

  public async cancel(): Promise<void> {
    if (this.state === 'idle') return;
    const dirToRemove = this.projectDir;
    try {
      if (this.trackerProc) {
        this.trackerProc.stdin.write('STOP\n');
        this.trackerProc.kill();
        this.trackerProc = null;
      }
    } catch {}
    try {
      if (this.ffmpegProc) {
        this.ffmpegProc.stdin.write('q\n');
        this.ffmpegProc.kill();
        this.ffmpegProc = null;
      }
    } catch {}
    this.state = 'idle';
    setTimeout(() => {
      try {
        if (dirToRemove && fs.existsSync(dirToRemove)) {
          fs.rmSync(dirToRemove, { recursive: true, force: true });
        }
      } catch {}
    }, 400);
  }
}
