import React, { useState } from 'react';
import { CheckCircle2, Download, FolderOpen, X, AlertCircle } from 'lucide-react';
import { useStudioExport } from '../hooks/useStudioExport';
import type { ExportOptions, StudioProject } from '../types/studio';

interface ExportModalProps {
  project: StudioProject;
  onClose: () => void;
}

export const ExportModal: React.FC<ExportModalProps> = ({ project, onClose }) => {
  const [options, setOptions] = useState<ExportOptions>({
    format: 'mp4',
    resolution: '1080p',
    fps: 60,
    quality: 'high',
  });

  const { progress, runExport, cancelExport, resetProgress } = useStudioExport();
  const isBusy = progress.status === 'exporting';

  const formatBytes = (bytes?: number) => {
    if (!bytes) return '';
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-md flex items-center justify-center p-4">
      <div className="w-full max-w-md glass-panel rounded-2xl p-6 shadow-[0_24px_70px_rgba(0,0,0,0.7)] space-y-5">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-base font-semibold text-white">导出专业成片</h2>
            <p className="text-[11px] text-white/45 mt-0.5">
              帧精确无损合成 · 含 macOS 矢量光标、拖尾与聚焦跟随
            </p>
          </div>
          {!isBusy && (
            <button
              onClick={onClose}
              className="p-1.5 rounded-lg hover:bg-white/10 text-white/55 hover:text-white"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Options */}
        {progress.status === 'idle' || progress.status === 'cancelled' || progress.status === 'error' ? (
          <div className="space-y-4">
            <div>
              <div className="text-[11px] text-white/55 mb-1.5">输出格式</div>
              <div className="grid grid-cols-3 gap-2">
                {[
                  { id: 'mp4', label: 'MP4 (H.264)', desc: '最通用' },
                  { id: 'webm', label: 'WebM (VP9)', desc: '网页轻量化' },
                  { id: 'gif', label: '高清 GIF', desc: '动图分享' },
                ].map((f) => (
                  <button
                    key={f.id}
                    onClick={() =>
                      setOptions((o) => ({
                        ...o,
                        format: f.id as ExportOptions['format'],
                        fps: f.id === 'gif' ? 24 : 60,
                      }))
                    }
                    className={`p-2.5 rounded-xl border text-left transition-all ${
                      options.format === f.id
                        ? 'bg-[#0A84FF]/20 border-[#0A84FF]/70 text-white'
                        : 'bg-white/[0.03] border-white/[0.08] text-white/65 hover:text-white'
                    }`}
                  >
                    <div className="text-xs font-semibold">{f.label}</div>
                    <div className="text-[10px] text-white/45">{f.desc}</div>
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <div className="text-[11px] text-white/55 mb-1.5">导出分辨率</div>
                <select
                  value={options.resolution}
                  onChange={(e) =>
                    setOptions((o) => ({
                      ...o,
                      resolution: e.target.value as ExportOptions['resolution'],
                    }))
                  }
                  className="w-full bg-[#181B24] border border-white/10 rounded-xl px-3 py-2 text-xs text-white outline-none"
                >
                  <option value="720p">720p HD</option>
                  <option value="1080p">1080p Full HD (推荐)</option>
                  <option value="1440p">1440p 2K</option>
                  <option value="4k">2160p 4K 超清</option>
                  <option value="native">原始分辨率 ({project.height}p)</option>
                </select>
              </div>
              <div>
                <div className="text-[11px] text-white/55 mb-1.5">帧率</div>
                <select
                  value={options.fps}
                  onChange={(e) =>
                    setOptions((o) => ({ ...o, fps: Number(e.target.value) }))
                  }
                  className="w-full bg-[#181B24] border border-white/10 rounded-xl px-3 py-2 text-xs text-white outline-none"
                >
                  {options.format !== 'gif' && <option value={60}>60 FPS (极度丝滑)</option>}
                  <option value={30}>30 FPS</option>
                  <option value={24}>24 FPS</option>
                </select>
              </div>
            </div>

            {options.format !== 'gif' && (
              <div>
                <div className="text-[11px] text-white/55 mb-1.5">画质档位</div>
                <div className="grid grid-cols-3 gap-2">
                  {[
                    { id: 'lossless', label: '无损级 (CRF 14)' },
                    { id: 'high', label: '高质量 (CRF 18)' },
                    { id: 'balanced', label: '均衡 (CRF 23)' },
                  ].map((q) => (
                    <button
                      key={q.id}
                      onClick={() =>
                        setOptions((o) => ({
                          ...o,
                          quality: q.id as ExportOptions['quality'],
                        }))
                      }
                      className={`py-2 rounded-xl border text-[11px] font-medium ${
                        options.quality === q.id
                          ? 'bg-white/[0.14] border-white/30 text-white'
                          : 'bg-white/[0.03] border-white/[0.08] text-white/60'
                      }`}
                    >
                      {q.label}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {progress.status === 'error' && (
              <div className="flex items-start gap-2 p-3 rounded-xl bg-[#FF453A]/15 border border-[#FF453A]/35 text-xs text-[#FF8A80]">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{progress.errorMessage}</span>
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <button
                onClick={onClose}
                className="px-4 py-2 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] text-xs text-white/75"
              >
                取消
              </button>
              <button
                onClick={() => runExport(project, options)}
                className="flex items-center gap-2 px-5 py-2 rounded-xl bg-gradient-to-r from-[#0A84FF] to-[#5E5CE6] hover:brightness-110 text-xs font-semibold text-white shadow-lg"
              >
                <Download className="w-3.5 h-3.5" />
                选择保存位置并导出
              </button>
            </div>
          </div>
        ) : progress.status === 'exporting' ? (
          <div className="space-y-4 py-2">
            <div className="flex items-center justify-between text-xs">
              <span className="text-white/80">正在逐帧渲染与编码...</span>
              <span className="font-mono text-[#7DD3FC] font-semibold">
                {progress.percent}%
              </span>
            </div>
            <div className="h-2 rounded-full bg-white/10 overflow-hidden">
              <div
                style={{ width: `${progress.percent}%` }}
                className="h-full bg-gradient-to-r from-[#0A84FF] via-[#6366F1] to-[#BF5AF2] transition-all duration-150"
              />
            </div>
            <div className="flex items-center justify-between text-[11px] font-mono text-white/45">
              <span>
                第 {progress.currentFrame} / {progress.totalFrames} 帧
              </span>
              <span>预计剩余 {progress.etaSeconds} 秒</span>
            </div>
            <div className="flex justify-end pt-2">
              <button
                onClick={cancelExport}
                className="px-4 py-1.5 rounded-xl bg-white/[0.07] hover:bg-[#FF453A]/25 text-xs text-white/75 hover:text-white"
              >
                取消导出
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-4 py-3 text-center">
            <CheckCircle2 className="w-12 h-12 text-[#30D158] mx-auto" />
            <div>
              <div className="text-sm font-semibold text-white">视频导出完成！</div>
              <div className="text-[11px] text-white/50 mt-1 break-all px-2">
                {progress.outputPath} ({formatBytes(progress.sizeBytes)})
              </div>
            </div>
            <div className="flex justify-center gap-2 pt-2">
              <button
                onClick={() => {
                  if (progress.outputPath) {
                    window.lumina.showItemInFolder(progress.outputPath);
                  }
                }}
                className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0A84FF] hover:bg-[#339BFF] text-xs font-semibold text-white"
              >
                <FolderOpen className="w-3.5 h-3.5" />
                在文件夹中显示
              </button>
              <button
                onClick={() => {
                  resetProgress();
                  onClose();
                }}
                className="px-4 py-2 rounded-xl bg-white/[0.08] hover:bg-white/[0.15] text-xs text-white"
              >
                完成
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
