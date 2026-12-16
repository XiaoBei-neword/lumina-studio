import { useCallback, useRef, useState } from 'react';
import { simulateCameraTrack } from '../engine/cameraPhysics';
import { simulateCursorTrack } from '../engine/cursorPhysics';
import { renderDemoDesktopFrame } from '../engine/demoGenerator';
import { getOutputDimensions, renderCompositeFrame } from '../engine/frameRenderer';
import type { ExportOptions, StudioProject } from '../types/studio';

export interface ExportProgress {
  status: 'idle' | 'exporting' | 'done' | 'error' | 'cancelled';
  currentFrame: number;
  totalFrames: number;
  percent: number;
  etaSeconds: number;
  outputPath?: string;
  sizeBytes?: number;
  errorMessage?: string;
}

function seekVideo(video: HTMLVideoElement, timeSec: number): Promise<void> {
  return new Promise((resolve) => {
    const clamped = Math.max(0, Math.min(video.duration || timeSec, timeSec));
    if (Math.abs(video.currentTime - clamped) < 0.0008) {
      resolve();
      return;
    }
    const onSeeked = () => {
      video.removeEventListener('seeked', onSeeked);
      resolve();
    };
    video.addEventListener('seeked', onSeeked, { once: true });
    video.currentTime = clamped;
  });
}

export function useStudioExport() {
  const [progress, setProgress] = useState<ExportProgress>({
    status: 'idle',
    currentFrame: 0,
    totalFrames: 0,
    percent: 0,
    etaSeconds: 0,
  });
  const cancelledRef = useRef(false);

  const resetProgress = useCallback(() => {
    setProgress({
      status: 'idle',
      currentFrame: 0,
      totalFrames: 0,
      percent: 0,
      etaSeconds: 0,
    });
  }, []);

  const cancelExport = useCallback(async () => {
    cancelledRef.current = true;
    try {
      await window.lumina.cancelExport();
    } catch {}
    setProgress((p) => ({ ...p, status: 'cancelled' }));
  }, []);

  const runExport = useCallback(
    async (project: StudioProject, options: ExportOptions) => {
      cancelledRef.current = false;

      const stamp = new Date()
        .toISOString()
        .replace(/[-:T]/g, '')
        .slice(0, 14);
      const outputPath = await window.lumina.chooseExportPath(
        options.format,
        `Lumina_${stamp}`
      );
      if (!outputPath) return;

      const targetHMap: Record<ExportOptions['resolution'], number> = {
        native: project.height,
        '720p': 720,
        '1080p': 1080,
        '1440p': 1440,
        '4k': 2160,
      };
      const targetH = targetHMap[options.resolution] || 1080;
      const { width: outW, height: outH } = getOutputDimensions(
        project.background.aspectRatio,
        project.width,
        project.height,
        targetH
      );

      const trimStart = Math.max(0, project.trimStartMs || 0);
      const trimEnd = Math.min(project.durationMs, project.trimEndMs || project.durationMs);
      const clipDurMs = Math.max(100, trimEnd - trimStart);
      const exportFps = options.format === 'gif' ? Math.min(options.fps, 24) : options.fps;
      const totalFrames = Math.max(1, Math.round((clipDurMs / 1000) * exportFps));

      setProgress({
        status: 'exporting',
        currentFrame: 0,
        totalFrames,
        percent: 0,
        etaSeconds: 0,
        outputPath,
      });

      try {
        // Pre-bake physics tracks identically to live preview
        const bakedCursor = simulateCursorTrack(
          project.mouseSamples,
          project.durationMs,
          project.width,
          project.height,
          project.cursor
        );
        const bakedCamera = simulateCameraTrack(
          bakedCursor,
          project.durationMs,
          project.width,
          project.height,
          project.camera
        );

        // Prepare source (dedicated offscreen video or synthetic demo canvas)
        let videoEl: HTMLVideoElement | null = null;
        let demoCanvas: HTMLCanvasElement | null = null;
        let demoCtx: CanvasRenderingContext2D | null = null;

        if (project.isDemo || project.videoFile === '__demo__') {
          demoCanvas = document.createElement('canvas');
          demoCanvas.width = project.width;
          demoCanvas.height = project.height;
          demoCtx = demoCanvas.getContext('2d')!;
        } else {
          videoEl = document.createElement('video');
          videoEl.muted = true;
          videoEl.playsInline = true;
          videoEl.preload = 'auto';
          videoEl.src = project.videoUrl || '';
          await new Promise<void>((resolve, reject) => {
            const onLoaded = () => resolve();
            const onErr = () => reject(new Error('无法加载原始录屏视频'));
            videoEl!.addEventListener('loadeddata', onLoaded, { once: true });
            videoEl!.addEventListener('error', onErr, { once: true });
          });
        }

        const outCanvas = document.createElement('canvas');
        outCanvas.width = outW;
        outCanvas.height = outH;
        const outCtx = outCanvas.getContext('2d', { willReadFrequently: true })!;

        await window.lumina.startExport({
          outputPath,
          format: options.format,
          width: outW,
          height: outH,
          fps: exportFps,
          quality: options.quality,
        });

        const startWall = performance.now();

        for (let f = 0; f < totalFrames; f++) {
          if (cancelledRef.current) {
            return;
          }

          const timeMs = trimStart + (f / exportFps) * 1000;
          let source: CanvasImageSource;
          if (demoCanvas && demoCtx) {
            renderDemoDesktopFrame(demoCtx, project.width, project.height, timeMs);
            source = demoCanvas;
          } else {
            await seekVideo(videoEl!, timeMs / 1000);
            source = videoEl!;
          }

          renderCompositeFrame(
            outCtx,
            source,
            outW,
            outH,
            project.width,
            project.height,
            timeMs,
            bakedCursor,
            bakedCamera,
            {
              cursor: project.cursor,
              trail: project.trail,
              camera: project.camera,
              background: project.background,
            }
          );

          const imgData = outCtx.getImageData(0, 0, outW, outH);
          const rgba = new Uint8Array(
            imgData.data.buffer,
            imgData.data.byteOffset,
            imgData.data.byteLength
          );
          await window.lumina.writeExportFrame(rgba);

          if (f % 3 === 0 || f === totalFrames - 1) {
            const elapsedSec = (performance.now() - startWall) / 1000;
            const fpsRate = (f + 1) / Math.max(0.05, elapsedSec);
            const remFrames = totalFrames - (f + 1);
            setProgress({
              status: 'exporting',
              currentFrame: f + 1,
              totalFrames,
              percent: Math.round(((f + 1) / totalFrames) * 100),
              etaSeconds: Math.max(0, Math.ceil(remFrames / Math.max(1, fpsRate))),
              outputPath,
            });
          }
        }

        const result = await window.lumina.finishExport();
        setProgress({
          status: 'done',
          currentFrame: totalFrames,
          totalFrames,
          percent: 100,
          etaSeconds: 0,
          outputPath: result.outputPath,
          sizeBytes: result.sizeBytes,
        });
      } catch (err: any) {
        if (!cancelledRef.current) {
          setProgress((p) => ({
            ...p,
            status: 'error',
            errorMessage: String(err?.message || err),
          }));
        }
      }
    },
    []
  );

  return { progress, runExport, cancelExport, resetProgress };
}
