import { ChildProcessWithoutNullStreams, spawn } from 'child_process';
import fs from 'fs';
import { resolveFfmpegPath } from './ffmpegResolver';

export interface ExportStartArgs {
  outputPath: string;
  format: 'mp4' | 'webm' | 'gif';
  width: number;
  height: number;
  fps: number;
  quality: 'lossless' | 'high' | 'balanced';
}

export class ExportService {
  private proc: ChildProcessWithoutNullStreams | null = null;
  private outputPath = '';
  private stderrLog = '';

  public start(args: ExportStartArgs): void {
    if (this.proc) {
      throw new Error('已有导出任务正在运行。');
    }

    const ffmpeg = resolveFfmpegPath();
    this.outputPath = args.outputPath;
    this.stderrLog = '';

    const w = Math.max(64, Math.floor(args.width / 2) * 2);
    const h = Math.max(64, Math.floor(args.height / 2) * 2);
    const fps = Math.max(10, Math.min(60, Math.round(args.fps)));

    const crfMap = {
      lossless: args.format === 'webm' ? 18 : 14,
      high: args.format === 'webm' ? 24 : 18,
      balanced: args.format === 'webm' ? 30 : 23,
    };
    const crf = crfMap[args.quality] ?? 18;

    const baseInput = [
      '-y',
      '-hide_banner',
      '-loglevel',
      'error',
      '-f',
      'rawvideo',
      '-pix_fmt',
      'rgba',
      '-s',
      `${w}x${h}`,
      '-r',
      String(fps),
      '-i',
      'pipe:0',
    ];

    let outputArgs: string[];
    if (args.format === 'webm') {
      outputArgs = [
        '-c:v',
        'libvpx-vp9',
        '-crf',
        String(crf),
        '-b:v',
        '0',
        '-deadline',
        'realtime',
        '-cpu-used',
        '4',
        '-pix_fmt',
        'yuv420p',
        args.outputPath,
      ];
    } else if (args.format === 'gif') {
      outputArgs = [
        '-vf',
        'split[s0][s1];[s0]palettegen=max_colors=256:stats_mode=diff[p];[s1][p]paletteuse=dither=sierra2_4a',
        args.outputPath,
      ];
    } else {
      outputArgs = [
        '-c:v',
        'libx264',
        '-preset',
        args.quality === 'lossless' ? 'medium' : 'fast',
        '-crf',
        String(crf),
        '-pix_fmt',
        'yuv420p',
        '-movflags',
        '+faststart',
        args.outputPath,
      ];
    }

    const proc = spawn(ffmpeg, [...baseInput, ...outputArgs], {
      windowsHide: true,
      stdio: ['pipe', 'pipe', 'pipe'],
    });
    this.proc = proc;

    proc.stderr.on('data', (chunk: Buffer) => {
      this.stderrLog += chunk.toString('utf-8');
    });
  }

  public writeFrame(rgba: Uint8Array): Promise<void> {
    return new Promise((resolve, reject) => {
      if (!this.proc || !this.proc.stdin || this.proc.stdin.destroyed) {
        reject(new Error('导出通道已关闭'));
        return;
      }
      const buf = Buffer.from(rgba.buffer, rgba.byteOffset, rgba.byteLength);
      const ok = this.proc.stdin.write(buf, (err) => {
        if (err) reject(err);
      });
      if (ok) {
        resolve();
      } else {
        this.proc.stdin.once('drain', () => resolve());
      }
    });
  }

  public finish(): Promise<{ outputPath: string; sizeBytes: number }> {
    return new Promise((resolve, reject) => {
      const proc = this.proc;
      if (!proc) {
        reject(new Error('没有活动的导出进程'));
        return;
      }
      this.proc = null;

      proc.once('close', (code) => {
        if (code !== 0) {
          reject(new Error(`FFmpeg 导出失败 (exit ${code}): ${this.stderrLog}`));
          return;
        }
        const sizeBytes = fs.existsSync(this.outputPath)
          ? fs.statSync(this.outputPath).size
          : 0;
        resolve({ outputPath: this.outputPath, sizeBytes });
      });

      try {
        proc.stdin.end();
      } catch (err) {
        reject(err);
      }
    });
  }

  public cancel(): void {
    if (this.proc) {
      try {
        this.proc.stdin.destroy();
        this.proc.kill('SIGTERM');
      } catch {}
      this.proc = null;
    }
  }
}
