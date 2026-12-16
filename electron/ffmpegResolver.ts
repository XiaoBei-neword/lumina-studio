import { app } from 'electron';
import { execFile } from 'child_process';
import fs from 'fs';
import path from 'path';

function getBaseResourceDirs(): string[] {
  const dirs: string[] = [];
  if (app && app.isPackaged && process.resourcesPath) {
    dirs.push(path.join(process.resourcesPath, 'bin'));
  }
  const appPath = app ? app.getAppPath() : process.cwd();
  dirs.push(path.join(appPath, 'resources', 'bin'));
  dirs.push(path.join(process.cwd(), 'resources', 'bin'));
  return dirs;
}

export function resolveFfmpegPath(): string {
  for (const dir of getBaseResourceDirs()) {
    const candidate = path.join(dir, 'ffmpeg.exe');
    if (fs.existsSync(candidate)) {
      return candidate;
    }
  }
  return 'ffmpeg';
}

export function resolveWinHelperPath(): string {
  for (const dir of getBaseResourceDirs()) {
    const candidate = path.join(dir, 'win-helper.exe');
    if (fs.existsSync(candidate)) {
      return candidate;
    }
  }
  throw new Error('win-helper.exe not found. Run npm run build:native first.');
}

export function runWinHelper(args: string[]): Promise<string> {
  const exe = resolveWinHelperPath();
  return new Promise((resolve, reject) => {
    execFile(
      exe,
      args,
      { windowsHide: true, maxBuffer: 4 * 1024 * 1024 },
      (err, stdout, stderr) => {
        if (err) {
          reject(new Error(`win-helper ${args[0]} failed: ${stderr || err.message}`));
          return;
        }
        resolve(stdout.trim());
      }
    );
  });
}

export function probeVideoMetadata(
  videoPath: string
): Promise<{ durationMs: number; width: number; height: number; fps: number }> {
  const ffmpeg = resolveFfmpegPath();
  return new Promise((resolve) => {
    execFile(
      ffmpeg,
      ['-hide_banner', '-i', videoPath],
      { windowsHide: true },
      (_err, _stdout, stderr) => {
        const text = stderr || '';
        let durationMs = 0;
        const durMatch = text.match(/Duration:\s*(\d+):(\d+):(\d+(?:\.\d+)?)/);
        if (durMatch) {
          const hrs = parseInt(durMatch[1], 10);
          const mins = parseInt(durMatch[2], 10);
          const secs = parseFloat(durMatch[3]);
          durationMs = Math.round(((hrs * 3600 + mins * 60 + secs) * 1000));
        }

        let width = 1920;
        let height = 1080;
        const dimMatch = text.match(/Video:.*?(\d{2,5})x(\d{2,5})/);
        if (dimMatch) {
          width = parseInt(dimMatch[1], 10);
          height = parseInt(dimMatch[2], 10);
        }

        let fps = 60;
        const fpsMatch = text.match(/(\d+(?:\.\d+)?)\s*fps/);
        if (fpsMatch) {
          fps = Math.round(parseFloat(fpsMatch[1]));
        }

        resolve({ durationMs, width, height, fps });
      }
    );
  });
}
