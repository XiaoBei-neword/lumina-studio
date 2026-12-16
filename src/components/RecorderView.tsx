import React, { useEffect, useState } from 'react';
import {
  AppWindow,
  Crop,
  Disc,
  FolderOpen,
  Monitor,
  Play,
  RefreshCw,
  Sparkles,
  Trash2,
  MousePointer2,
  Focus,
} from 'lucide-react';
import type {
  CameraMode,
  CaptureRect,
  CursorSettings,
  CursorStyleId,
  MonitorInfo,
  ProjectSummary,
  RecordingConfig,
  TrailSettings,
  WindowInfo,
} from '../types/studio';
import {
  createDefaultCursorSettings,
  createDefaultTrailSettings,
} from '../types/studio';
import { CursorSandbox } from './CursorSandbox';

interface RecorderViewProps {
  projects: ProjectSummary[];
  onRefreshProjects: () => void;
  onOpenProject: (id: string) => void;
  onDeleteProject: (id: string) => void;
  onOpenDemo: () => void;
  onStartRecording: (config: RecordingConfig) => Promise<void>;
}

function formatDuration(ms: number): string {
  const sec = Math.max(0, Math.round(ms / 1000));
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

export const RecorderView: React.FC<RecorderViewProps> = ({
  projects,
  onRefreshProjects,
  onOpenProject,
  onDeleteProject,
  onOpenDemo,
  onStartRecording,
}) => {
  const [mode, setMode] = useState<'display' | 'region' | 'window'>('display');
  const [monitors, setMonitors] = useState<MonitorInfo[]>([]);
  const [windows, setWindows] = useState<WindowInfo[]>([]);
  const [monitorIndex, setMonitorIndex] = useState(0);
  const [selectedWindowHwnd, setSelectedWindowHwnd] = useState<number | null>(null);
  const [regionRect, setRegionRect] = useState<CaptureRect | null>(null);
  const [fps, setFps] = useState(60);
  const [countdownSeconds, setCountdownSeconds] = useState(3);
  const [countdownLeft, setCountdownLeft] = useState(0);
  const [cameraMode, setCameraMode] = useState<CameraMode>('auto-zoom');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Live preview cursor & trail preset on Home screen
  const [previewCursor, setPreviewCursor] = useState<CursorSettings>(() =>
    createDefaultCursorSettings('macos-black')
  );
  const [previewTrail, setPreviewTrail] = useState<TrailSettings>(() =>
    createDefaultTrailSettings()
  );

  const loadSources = async () => {
    try {
      const [mList, wList] = await Promise.all([
        window.lumina.getMonitors(),
        window.lumina.getWindows(),
      ]);
      setMonitors(mList || []);
      setWindows(wList || []);
      if (wList && wList.length > 0 && !selectedWindowHwnd) {
        setSelectedWindowHwnd(wList[0].hwnd);
      }
    } catch (err: any) {
      setErrorMsg(String(err?.message || err));
    }
  };

  useEffect(() => {
    loadSources();
    onRefreshProjects();
  }, []);

  const handlePickRegion = async () => {
    setErrorMsg(null);
    const rect = await window.lumina.openRegionSelector(monitorIndex);
    if (rect) {
      setRegionRect(rect);
      setMode('region');
    }
  };

  const triggerRecord = async () => {
    setErrorMsg(null);
    let rect: CaptureRect | undefined;
    let windowTitle: string | undefined;

    if (mode === 'region') {
      if (!regionRect) {
        const picked = await window.lumina.openRegionSelector(monitorIndex);
        if (!picked) return;
        setRegionRect(picked);
        rect = picked;
      } else {
        rect = regionRect;
      }
    } else if (mode === 'window') {
      const targetWin = windows.find((w) => w.hwnd === selectedWindowHwnd);
      if (!targetWin) {
        setErrorMsg('请先选择一个需要录制的应用程序窗口。');
        return;
      }
      rect = {
        x: targetWin.x,
        y: targetWin.y,
        width: targetWin.width,
        height: targetWin.height,
      };
      windowTitle = targetWin.title;
    }

    const config: RecordingConfig = {
      mode,
      monitorIndex,
      rect,
      windowHwnd: selectedWindowHwnd || undefined,
      windowTitle,
      fps,
      countdownSeconds,
      defaultCursorStyle: previewCursor.style,
      defaultCameraMode: cameraMode,
    };

    if (countdownSeconds > 0) {
      for (let i = countdownSeconds; i >= 1; i--) {
        setCountdownLeft(i);
        await new Promise((r) => setTimeout(r, 850));
      }
      setCountdownLeft(0);
    }

    try {
      await onStartRecording(config);
    } catch (err: any) {
      setErrorMsg(String(err?.message || err));
    }
  };

  useEffect(() => {
    const off = window.lumina.onHotkeyToggleRecord(() => {
      triggerRecord();
    });
    return off;
  });

  const cursorPresets: { id: CursorStyleId; label: string }[] = [
    { id: 'macos-black', label: 'macOS 经典黑' },
    { id: 'macos-white', label: 'macOS 极简白' },
    { id: 'macos-accent', label: 'macOS 炫彩' },
    { id: 'win11', label: 'Win11 现代' },
    { id: 'spotlight', label: '聚光圆环' },
  ];

  return (
    <div className="flex-1 overflow-y-auto px-8 py-7 bg-[#0B0C10]">
      {/* Countdown overlay */}
      {countdownLeft > 0 && (
        <div className="fixed inset-0 z-50 bg-black/65 backdrop-blur-md flex flex-col items-center justify-center">
          <div className="w-32 h-32 rounded-full bg-white/[0.08] border border-white/20 flex items-center justify-center shadow-[0_0_60px_rgba(255,69,58,0.45)]">
            <span className="text-6xl font-bold text-white">{countdownLeft}</span>
          </div>
          <p className="mt-4 text-sm text-white/70">准备开始无光标高帧率录制...</p>
        </div>
      )}

      <div className="max-w-6xl mx-auto space-y-7">
        {/* Hero Grid: Left Capture Launcher + Right Live macOS Cursor Feel Lab */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Left: Recording Setup Card */}
          <div className="lg:col-span-7 glass-panel rounded-2xl p-6 flex flex-col justify-between gap-5 shadow-[0_20px_50px_rgba(0,0,0,0.45)]">
            <div>
              <div className="flex items-center justify-between mb-4">
                <div>
                  <h1 className="text-xl font-semibold tracking-tight text-white">
                    新建专业级屏幕录制
                  </h1>
                  <p className="text-xs text-white/50 mt-1">
                    DXGI 硬件无光标采集 + 120Hz 鼠标追踪，录制完成即刻进入聚焦剪辑
                  </p>
                </div>
                <button
                  onClick={onOpenDemo}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 text-xs font-medium text-[#7DD3FC] transition-all"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  体验演示项目
                </button>
              </div>

              {/* Capture Target Mode */}
              <div className="grid grid-cols-3 gap-2.5 mb-4">
                {[
                  { id: 'display', label: '全屏录制', icon: Monitor },
                  { id: 'region', label: '区域框选', icon: Crop },
                  { id: 'window', label: '应用窗口', icon: AppWindow },
                ].map((item) => {
                  const Icon = item.icon;
                  const active = mode === item.id;
                  return (
                    <button
                      key={item.id}
                      onClick={() => {
                        setMode(item.id as any);
                        if (item.id === 'region' && !regionRect) {
                          handlePickRegion();
                        }
                      }}
                      className={`flex items-center justify-center gap-2 py-2.5 rounded-xl border text-xs font-medium transition-all ${
                        active
                          ? 'bg-[#0A84FF]/18 border-[#0A84FF]/70 text-white shadow-[0_0_20px_rgba(10,132,255,0.18)]'
                          : 'bg-white/[0.03] border-white/[0.08] text-white/65 hover:text-white hover:bg-white/[0.06]'
                      }`}
                    >
                      <Icon className="w-4 h-4" />
                      <span>{item.label}</span>
                    </button>
                  );
                })}
              </div>

              {/* Target Source Selector */}
              <div className="mb-4">
                {mode === 'display' && (
                  <div className="flex items-center gap-2">
                    <select
                      value={monitorIndex}
                      onChange={(e) => setMonitorIndex(Number(e.target.value))}
                      className="flex-1 bg-[#181B24] border border-white/10 rounded-xl px-3.5 py-2 text-xs text-white outline-none focus:border-[#0A84FF]"
                    >
                      {monitors.length === 0 ? (
                        <option value={0}>主显示器 (1920 × 1080)</option>
                      ) : (
                        monitors.map((m) => (
                          <option key={m.index} value={m.index}>
                            显示器 {m.index + 1} {m.primary ? '(主屏)' : ''} · {m.width} × {m.height} · 缩放 {Math.round(m.scaleFactor * 100)}%
                          </option>
                        ))
                      )}
                    </select>
                    <button
                      onClick={loadSources}
                      title="刷新设备"
                      className="p-2 rounded-xl bg-white/[0.05] hover:bg-white/[0.1] border border-white/10 text-white/70"
                    >
                      <RefreshCw className="w-4 h-4" />
                    </button>
                  </div>
                )}

                {mode === 'region' && (
                  <div className="flex items-center justify-between bg-[#181B24] border border-white/10 rounded-xl px-3.5 py-2">
                    <div className="text-xs text-white/80">
                      {regionRect ? (
                        <span>
                          已选区域：
                          <span className="font-mono text-[#38BDF8] ml-1">
                            {regionRect.width} × {regionRect.height}
                          </span>
                          <span className="text-white/40 ml-2">
                            ({regionRect.x}, {regionRect.y})
                          </span>
                        </span>
                      ) : (
                        <span className="text-white/50">尚未框选录制区域</span>
                      )}
                    </div>
                    <button
                      onClick={handlePickRegion}
                      className="px-3 py-1 rounded-lg bg-[#0A84FF]/20 hover:bg-[#0A84FF]/35 text-[#7DD3FC] text-xs font-medium"
                    >
                      重新框选
                    </button>
                  </div>
                )}

                {mode === 'window' && (
                  <div className="flex items-center gap-2">
                    <select
                      value={selectedWindowHwnd ?? ''}
                      onChange={(e) => setSelectedWindowHwnd(Number(e.target.value))}
                      className="flex-1 bg-[#181B24] border border-white/10 rounded-xl px-3.5 py-2 text-xs text-white outline-none focus:border-[#0A84FF]"
                    >
                      {windows.map((w) => (
                        <option key={w.hwnd} value={w.hwnd}>
                          [{w.processName}] {w.title} ({w.width}×{w.height})
                        </option>
                      ))}
                    </select>
                    <button
                      onClick={loadSources}
                      title="刷新窗口列表"
                      className="p-2 rounded-xl bg-white/[0.05] hover:bg-white/[0.1] border border-white/10 text-white/70"
                    >
                      <RefreshCw className="w-4 h-4" />
                    </button>
                  </div>
                )}
              </div>

              {/* Recording Options Row */}
              <div className="grid grid-cols-3 gap-3">
                <div className="bg-white/[0.03] border border-white/[0.07] rounded-xl p-3">
                  <div className="text-[11px] text-white/45 mb-1.5">采集帧率</div>
                  <div className="flex gap-1.5">
                    {[60, 30].map((v) => (
                      <button
                        key={v}
                        onClick={() => setFps(v)}
                        className={`flex-1 py-1 rounded-lg text-xs font-medium transition-colors ${
                          fps === v
                            ? 'bg-white/[0.14] text-white'
                            : 'text-white/50 hover:text-white/80'
                        }`}
                      >
                        {v} FPS
                      </button>
                    ))}
                  </div>
                </div>

                <div className="bg-white/[0.03] border border-white/[0.07] rounded-xl p-3">
                  <div className="text-[11px] text-white/45 mb-1.5">开录倒计时</div>
                  <div className="flex gap-1.5">
                    {[0, 3].map((v) => (
                      <button
                        key={v}
                        onClick={() => setCountdownSeconds(v)}
                        className={`flex-1 py-1 rounded-lg text-xs font-medium transition-colors ${
                          countdownSeconds === v
                            ? 'bg-white/[0.14] text-white'
                            : 'text-white/50 hover:text-white/80'
                        }`}
                      >
                        {v === 0 ? '立即' : `${v} 秒`}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="bg-white/[0.03] border border-white/[0.07] rounded-xl p-3">
                  <div className="text-[11px] text-white/45 mb-1.5 flex items-center gap-1">
                    <Focus className="w-3 h-3 text-[#38BDF8]" />
                    默认聚焦模式
                  </div>
                  <select
                    value={cameraMode}
                    onChange={(e) => setCameraMode(e.target.value as CameraMode)}
                    className="w-full bg-transparent text-xs font-medium text-white outline-none"
                  >
                    <option value="auto-zoom" className="bg-[#181B24]">
                      智能聚焦 + 跟随
                    </option>
                    <option value="always-follow" className="bg-[#181B24]">
                      全程跟随鼠标
                    </option>
                    <option value="manual" className="bg-[#181B24]">
                      手动关键帧
                    </option>
                  </select>
                </div>
              </div>
            </div>

            {errorMsg && (
              <div className="px-3.5 py-2 rounded-xl bg-[#FF453A]/15 border border-[#FF453A]/35 text-xs text-[#FF8A80]">
                {errorMsg}
              </div>
            )}

            {/* Primary Start CTA */}
            <div className="flex items-center justify-between pt-2 border-t border-white/[0.07]">
              <div className="text-[11px] text-white/45">
                全局快捷键：<span className="font-mono text-white/75">Ctrl + Shift + R</span> 开始/停止
              </div>
              <button
                onClick={triggerRecord}
                className="flex items-center gap-2.5 px-6 py-3 rounded-xl bg-gradient-to-r from-[#FF453A] to-[#FF2D55] hover:brightness-110 active:scale-[0.98] text-white text-sm font-semibold shadow-[0_8px_28px_rgba(255,69,58,0.42)] transition-all"
              >
                <Disc className="w-4 h-4 fill-white/25" />
                <span>开始录制</span>
              </button>
            </div>
          </div>

          {/* Right: Interactive macOS Cursor & Trail Feel Lab */}
          <div className="lg:col-span-5 glass-panel rounded-2xl p-5 flex flex-col gap-3.5 shadow-[0_20px_50px_rgba(0,0,0,0.45)]">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <MousePointer2 className="w-4 h-4 text-[#0A84FF]" />
                <h2 className="text-sm font-semibold text-white">macOS 光标与拖尾实时手感</h2>
              </div>
              <span className="text-[11px] text-white/45">矢量渲染 · 4x 不失真</span>
            </div>

            <CursorSandbox cursor={previewCursor} trail={previewTrail} height={175} />

            {/* Style quick pills */}
            <div className="flex flex-wrap gap-1.5">
              {cursorPresets.map((p) => (
                <button
                  key={p.id}
                  onClick={() =>
                    setPreviewCursor((prev) => ({ ...prev, style: p.id }))
                  }
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-medium border transition-all ${
                    previewCursor.style === p.id
                      ? 'bg-[#0A84FF]/22 border-[#0A84FF]/70 text-white'
                      : 'bg-white/[0.03] border-white/[0.08] text-white/60 hover:text-white'
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>

            {/* Quick size & trail sliders */}
            <div className="grid grid-cols-2 gap-3 pt-1">
              <div>
                <div className="flex justify-between text-[11px] text-white/55 mb-1">
                  <span>光标大小</span>
                  <span className="font-mono text-white/85">{previewCursor.size.toFixed(1)}x</span>
                </div>
                <input
                  type="range"
                  min={0.8}
                  max={3.5}
                  step={0.1}
                  value={previewCursor.size}
                  onChange={(e) =>
                    setPreviewCursor((prev) => ({ ...prev, size: parseFloat(e.target.value) }))
                  }
                  className="w-full mac-slider"
                />
              </div>
              <div>
                <div className="flex justify-between text-[11px] text-white/55 mb-1">
                  <span>略微拖尾强度</span>
                  <span className="font-mono text-white/85">
                    {Math.round(previewTrail.intensity * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={previewTrail.intensity}
                  onChange={(e) =>
                    setPreviewTrail((prev) => ({
                      ...prev,
                      intensity: parseFloat(e.target.value),
                    }))
                  }
                  className="w-full mac-slider"
                />
              </div>
            </div>
          </div>
        </div>

        {/* Recent Projects */}
        <div>
          <div className="flex items-center justify-between mb-3.5">
            <h2 className="text-sm font-semibold text-white/90">最近录制项目</h2>
            <span className="text-xs text-white/40">共 {projects.length} 个项目</span>
          </div>

          {projects.length === 0 ? (
            <div className="glass-card rounded-2xl p-10 text-center">
              <p className="text-sm text-white/55">
                还没有录制项目。点击上方 <span className="text-white font-medium">开始录制</span> 或{' '}
                <span className="text-[#7DD3FC] font-medium">体验演示项目</span> 立即上手。
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {projects.map((p) => (
                <div
                  key={p.id}
                  onClick={() => onOpenProject(p.id)}
                  className="glass-card rounded-2xl p-4 cursor-pointer group flex flex-col justify-between gap-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-sm font-medium text-white truncate group-hover:text-[#7DD3FC] transition-colors">
                        {p.name}
                      </div>
                      <div className="text-[11px] text-white/45 mt-1 font-mono">
                        {p.width}×{p.height} · {p.fps}fps · {formatDuration(p.durationMs)}
                      </div>
                    </div>
                    <div className="w-8 h-8 rounded-full bg-[#0A84FF]/15 text-[#0A84FF] flex items-center justify-center shrink-0 group-hover:bg-[#0A84FF] group-hover:text-white transition-all">
                      <Play className="w-3.5 h-3.5 fill-current ml-0.5" />
                    </div>
                  </div>
                  <div className="flex items-center justify-between pt-2 border-t border-white/[0.06] text-[11px] text-white/40">
                    <span>{new Date(p.createdAt).toLocaleString('zh-CN')}</span>
                    <div className="flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
                      <button
                        onClick={() => window.lumina.openProjectFolder(p.id)}
                        title="打开项目文件夹"
                        className="p-1.5 rounded-lg hover:bg-white/[0.08] text-white/55 hover:text-white"
                      >
                        <FolderOpen className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={() => onDeleteProject(p.id)}
                        title="删除项目"
                        className="p-1.5 rounded-lg hover:bg-[#FF453A]/20 text-white/55 hover:text-[#FF453A]"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
