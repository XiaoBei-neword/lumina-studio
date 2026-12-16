import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Pause, Play, RotateCcw, ZoomIn } from 'lucide-react';
import {
  generateAutoZoomSegments,
  simulateCameraTrack,
} from '../engine/cameraPhysics';
import { simulateCursorTrack } from '../engine/cursorPhysics';
import { renderDemoDesktopFrame } from '../engine/demoGenerator';
import {
  getOutputDimensions,
  renderCompositeFrame,
} from '../engine/frameRenderer';
import type { StudioProject, ZoomSegment } from '../types/studio';
import { ExportModal } from './ExportModal';
import { InspectorPanel } from './InspectorPanel';
import { Timeline } from './Timeline';

interface EditorViewProps {
  project: StudioProject;
  onChangeProject: (updater: (prev: StudioProject) => StudioProject) => void;
}

export const EditorView: React.FC<EditorViewProps> = ({
  project,
  onChangeProject,
}) => {
  const [isPlaying, setIsPlaying] = useState(true);
  const [currentTimeMs, setCurrentTimeMs] = useState(project.trimStartMs || 0);
  const [playbackRate, setPlaybackRate] = useState(1);
  const [selectedSegmentId, setSelectedSegmentId] = useState<string | null>(
    project.camera.segments[0]?.id || null
  );
  const [liveZoom, setLiveZoom] = useState(1.0);
  const [showExport, setShowExport] = useState(false);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const demoCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const playheadRef = useRef(currentTimeMs);
  playheadRef.current = currentTimeMs;

  const isPlayingRef = useRef(isPlaying);
  isPlayingRef.current = isPlaying;

  const rateRef = useRef(playbackRate);
  rateRef.current = playbackRate;

  // Re-bake deterministic 120Hz cursor physics whenever cursor settings change
  const bakedCursor = useMemo(
    () =>
      simulateCursorTrack(
        project.mouseSamples,
        project.durationMs,
        project.width,
        project.height,
        project.cursor
      ),
    [
      project.mouseSamples,
      project.durationMs,
      project.width,
      project.height,
      project.cursor,
    ]
  );

  // Re-bake deterministic 120Hz camera physics whenever camera settings or cursor track change
  const bakedCamera = useMemo(
    () =>
      simulateCameraTrack(
        bakedCursor,
        project.durationMs,
        project.width,
        project.height,
        project.camera
      ),
    [bakedCursor, project.durationMs, project.width, project.height, project.camera]
  );

  // Preview resolution (crisp 720p-based canvas for buttery 60fps preview)
  const previewDims = useMemo(
    () =>
      getOutputDimensions(
        project.background.aspectRatio,
        project.width,
        project.height,
        720
      ),
    [project.background.aspectRatio, project.width, project.height]
  );

  // Ensure offscreen demo canvas exists for Demo Project
  useEffect(() => {
    if (project.isDemo || project.videoFile === '__demo__') {
      const c = document.createElement('canvas');
      c.width = project.width;
      c.height = project.height;
      demoCanvasRef.current = c;
    } else {
      demoCanvasRef.current = null;
    }
  }, [project.isDemo, project.videoFile, project.width, project.height]);

  // Sync HTML5 video play/pause & rate
  useEffect(() => {
    const vid = videoRef.current;
    if (!vid || project.isDemo) return;
    vid.playbackRate = playbackRate;
    if (isPlaying) {
      vid.play().catch(() => {});
    } else {
      vid.pause();
    }
  }, [isPlaying, playbackRate, project.isDemo, project.videoUrl]);

  const seekTo = useCallback(
    (ms: number) => {
      const clamped = Math.max(0, Math.min(project.durationMs, ms));
      playheadRef.current = clamped;
      setCurrentTimeMs(clamped);
      const vid = videoRef.current;
      if (vid && !project.isDemo && Math.abs(vid.currentTime * 1000 - clamped) > 15) {
        vid.currentTime = clamped / 1000;
      }
    },
    [project.durationMs, project.isDemo]
  );

  // Keyboard shortcuts (Space = Play/Pause, Left/Right = step 100ms)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        (e.target as HTMLElement)?.tagName === 'INPUT' ||
        (e.target as HTMLElement)?.tagName === 'SELECT'
      ) {
        return;
      }
      if (e.code === 'Space') {
        e.preventDefault();
        setIsPlaying((p) => !p);
      } else if (e.code === 'ArrowLeft') {
        e.preventDefault();
        setIsPlaying(false);
        seekTo(playheadRef.current - 100);
      } else if (e.code === 'ArrowRight') {
        e.preventDefault();
        setIsPlaying(false);
        seekTo(playheadRef.current + 100);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [seekTo]);

  // Main 60fps Studio Render Loop
  useEffect(() => {
    let rafId = 0;
    let lastNow = performance.now();
    let lastUiSync = 0;

    const frame = (now: number) => {
      const dtMs = Math.min(50, Math.max(0, now - lastNow));
      lastNow = now;

      const trimStart = project.trimStartMs || 0;
      const trimEnd = project.trimEndMs || project.durationMs;
      let t = playheadRef.current;

      if (project.isDemo || project.videoFile === '__demo__') {
        if (isPlayingRef.current) {
          t += dtMs * rateRef.current;
          if (t >= trimEnd) t = trimStart;
          playheadRef.current = t;
        }
      } else {
        const vid = videoRef.current;
        if (vid && vid.readyState >= 2) {
          if (isPlayingRef.current) {
            t = vid.currentTime * 1000;
            if (t >= trimEnd) {
              vid.currentTime = trimStart / 1000;
              t = trimStart;
            }
            playheadRef.current = t;
          }
        }
      }

      const canvas = canvasRef.current;
      if (canvas) {
        if (
          canvas.width !== previewDims.width ||
          canvas.height !== previewDims.height
        ) {
          canvas.width = previewDims.width;
          canvas.height = previewDims.height;
        }
        const ctx = canvas.getContext('2d');
        if (ctx) {
          let source: CanvasImageSource | null = null;
          if (demoCanvasRef.current) {
            const dCtx = demoCanvasRef.current.getContext('2d');
            if (dCtx) {
              renderDemoDesktopFrame(dCtx, project.width, project.height, t);
              source = demoCanvasRef.current;
            }
          } else if (videoRef.current && videoRef.current.readyState >= 2) {
            source = videoRef.current;
          }

          if (source) {
            const stats = renderCompositeFrame(
              ctx,
              source,
              previewDims.width,
              previewDims.height,
              project.width,
              project.height,
              t,
              bakedCursor,
              bakedCamera,
              {
                cursor: project.cursor,
                trail: project.trail,
                camera: project.camera,
                background: project.background,
              }
            );

            if (now - lastUiSync > 50) {
              lastUiSync = now;
              setCurrentTimeMs(t);
              setLiveZoom(stats.zoom);
            }
          }
        }
      }

      rafId = requestAnimationFrame(frame);
    };

    rafId = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(rafId);
  }, [
    project,
    bakedCursor,
    bakedCamera,
    previewDims.width,
    previewDims.height,
  ]);

  const handleAddZoomAtPlayhead = () => {
    const start = Math.max(0, Math.round(playheadRef.current));
    const end = Math.min(project.durationMs, start + 2400);
    const newSeg: ZoomSegment = {
      id: `zoom-manual-${Date.now()}`,
      startMs: start,
      endMs: Math.max(start + 700, end),
      zoom: project.camera.defaultZoom,
      mode: 'follow-mouse',
      followStrength: 0.85,
      easeInMs: 440,
      easeOutMs: 500,
    };
    onChangeProject((p) => ({
      ...p,
      camera: {
        ...p.camera,
        mode: p.camera.mode === 'always-follow' ? 'auto-zoom' : p.camera.mode,
        segments: [...p.camera.segments, newSeg],
      },
    }));
    setSelectedSegmentId(newSeg.id);
  };

  const handleAutoGenerateZoom = () => {
    const generated = generateAutoZoomSegments(
      project.mouseSamples,
      project.durationMs,
      project.camera.defaultZoom
    );
    onChangeProject((p) => ({
      ...p,
      camera: {
        ...p.camera,
        mode: 'auto-zoom',
        segments: generated,
      },
    }));
    setSelectedSegmentId(generated[0]?.id || null);
  };

  const handleDeleteSegment = (id: string) => {
    onChangeProject((p) => ({
      ...p,
      camera: {
        ...p.camera,
        segments: p.camera.segments.filter((s) => s.id !== id),
      },
    }));
    if (selectedSegmentId === id) {
      setSelectedSegmentId(null);
    }
  };

  return (
    <div className="flex-1 flex flex-col min-h-0 bg-[#0B0C10]">
      {/* Hidden source video for real recordings */}
      {!project.isDemo && project.videoUrl && (
        <video
          ref={videoRef}
          src={project.videoUrl}
          muted
          playsInline
          preload="auto"
          className="hidden"
        />
      )}

      {/* Main Middle Area: Preview Stage + Right Inspector */}
      <div className="flex-1 flex min-h-0">
        {/* Preview Stage */}
        <div className="flex-1 flex flex-col items-center justify-center p-5 relative overflow-hidden bg-[radial-gradient(circle_at_50%_40%,rgba(28,32,48,0.45),rgba(11,12,16,1))]">
          {/* Live Zoom Badge */}
          <div className="absolute top-4 left-5 flex items-center gap-2 px-3 py-1 rounded-full bg-black/45 border border-white/10 backdrop-blur-md text-[11px] font-mono text-white/80">
            <ZoomIn className="w-3.5 h-3.5 text-[#38BDF8]" />
            <span>镜头 {liveZoom.toFixed(2)}x</span>
            <span className="text-white/30">|</span>
            <span>{project.background.aspectRatio}</span>
          </div>

          <canvas
            ref={canvasRef}
            onClick={() => setIsPlaying((p) => !p)}
            className="max-w-full max-h-[calc(100%-54px)] rounded-xl shadow-[0_24px_64px_rgba(0,0,0,0.65)] border border-white/[0.08] cursor-pointer object-contain"
          />

          {/* Floating Apple-style Playback Bar */}
          <div className="mt-4 flex items-center gap-3 px-4 py-1.5 rounded-full glass-panel shadow-xl">
            <button
              onClick={() => seekTo(project.trimStartMs || 0)}
              title="回到开头"
              className="p-1.5 rounded-full hover:bg-white/10 text-white/70 hover:text-white transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={() => setIsPlaying((p) => !p)}
              title="播放 / 暂停 (Space)"
              className="w-8 h-8 rounded-full bg-white text-black hover:scale-105 active:scale-95 flex items-center justify-center shadow transition-transform"
            >
              {isPlaying ? (
                <Pause className="w-3.5 h-3.5 fill-current" />
              ) : (
                <Play className="w-3.5 h-3.5 fill-current ml-0.5" />
              )}
            </button>
            <div className="h-4 w-px bg-white/10" />
            <div className="flex items-center gap-1">
              {[0.5, 1, 1.5, 2].map((r) => (
                <button
                  key={r}
                  onClick={() => setPlaybackRate(r)}
                  className={`px-2 py-0.5 rounded-full text-[11px] font-mono transition-colors ${
                    playbackRate === r
                      ? 'bg-[#0A84FF]/25 text-[#7DD3FC]'
                      : 'text-white/50 hover:text-white'
                  }`}
                >
                  {r}x
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Right Inspector */}
        <InspectorPanel
          project={project}
          selectedSegmentId={selectedSegmentId}
          onChangeProject={onChangeProject}
          onAutoGenerateZoom={handleAutoGenerateZoom}
          onDeleteSegment={handleDeleteSegment}
          onOpenExport={() => {
            setIsPlaying(false);
            setShowExport(true);
          }}
        />
      </div>

      {/* Bottom Interactive Timeline */}
      <Timeline
        durationMs={project.durationMs}
        currentTimeMs={currentTimeMs}
        trimStartMs={project.trimStartMs}
        trimEndMs={project.trimEndMs}
        mouseSamples={project.mouseSamples}
        segments={project.camera.segments}
        selectedSegmentId={selectedSegmentId}
        onSeek={(ms) => {
          setIsPlaying(false);
          seekTo(ms);
        }}
        onSelectSegment={setSelectedSegmentId}
        onUpdateSegments={(segs) =>
          onChangeProject((p) => ({
            ...p,
            camera: { ...p.camera, segments: segs },
          }))
        }
        onUpdateTrim={(startMs, endMs) =>
          onChangeProject((p) => ({
            ...p,
            trimStartMs: startMs,
            trimEndMs: endMs,
          }))
        }
        onAddZoomAtPlayhead={handleAddZoomAtPlayhead}
        onAutoGenerateZoom={handleAutoGenerateZoom}
      />

      {showExport && (
        <ExportModal project={project} onClose={() => setShowExport(false)} />
      )}
    </div>
  );
};
