import React, { useState } from 'react';
import {
  Download,
  Focus,
  Image as ImageIcon,
  MousePointer2,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { WALLPAPER_PRESETS } from '../engine/backgrounds';
import type {
  AspectRatioId,
  CameraMode,
  CursorStyleId,
  StudioProject,
  TrailStyleId,
  ZoomSegment,
} from '../types/studio';
import { CursorSandbox } from './CursorSandbox';

interface InspectorPanelProps {
  project: StudioProject;
  selectedSegmentId: string | null;
  onChangeProject: (updater: (prev: StudioProject) => StudioProject) => void;
  onAutoGenerateZoom: () => void;
  onDeleteSegment: (id: string) => void;
  onOpenExport: () => void;
}

type TabId = 'cursor' | 'camera' | 'background';

const ToggleRow: React.FC<{
  label: string;
  desc?: string;
  checked: boolean;
  onChange: (v: boolean) => void;
}> = ({ label, desc, checked, onChange }) => (
  <div className="flex items-center justify-between gap-2 py-1">
    <div>
      <div className="text-xs font-medium text-white/90">{label}</div>
      {desc && <div className="text-[10px] text-white/45">{desc}</div>}
    </div>
    <button
      onClick={() => onChange(!checked)}
      className={`w-9 h-5 rounded-full p-0.5 transition-colors shrink-0 ${
        checked ? 'bg-[#0A84FF]' : 'bg-white/15'
      }`}
    >
      <div
        className={`w-4 h-4 rounded-full bg-white shadow transition-transform ${
          checked ? 'translate-x-4' : 'translate-x-0'
        }`}
      />
    </button>
  </div>
);

const SliderRow: React.FC<{
  label: string;
  valueLabel: string;
  min: number;
  max: number;
  step: number;
  value: number;
  onChange: (v: number) => void;
}> = ({ label, valueLabel, min, max, step, value, onChange }) => (
  <div className="space-y-1.5">
    <div className="flex items-center justify-between text-[11px]">
      <span className="text-white/65">{label}</span>
      <span className="font-mono text-white/90">{valueLabel}</span>
    </div>
    <input
      type="range"
      min={min}
      max={max}
      step={step}
      value={value}
      onChange={(e) => onChange(parseFloat(e.target.value))}
      className="w-full mac-slider"
    />
  </div>
);

export const InspectorPanel: React.FC<InspectorPanelProps> = ({
  project,
  selectedSegmentId,
  onChangeProject,
  onAutoGenerateZoom,
  onDeleteSegment,
  onOpenExport,
}) => {
  const [tab, setTab] = useState<TabId>('cursor');
  const { cursor, trail, camera, background } = project;

  const selectedSeg: ZoomSegment | undefined = camera.segments.find(
    (s) => s.id === selectedSegmentId
  );

  const updateCursor = (patch: Partial<StudioProject['cursor']>) =>
    onChangeProject((p) => ({ ...p, cursor: { ...p.cursor, ...patch } }));

  const updateTrail = (patch: Partial<StudioProject['trail']>) =>
    onChangeProject((p) => ({ ...p, trail: { ...p.trail, ...patch } }));

  const updateCamera = (patch: Partial<StudioProject['camera']>) =>
    onChangeProject((p) => ({ ...p, camera: { ...p.camera, ...patch } }));

  const updateBg = (patch: Partial<StudioProject['background']>) =>
    onChangeProject((p) => ({ ...p, background: { ...p.background, ...patch } }));

  const updateSegment = (id: string, patch: Partial<ZoomSegment>) =>
    onChangeProject((p) => ({
      ...p,
      camera: {
        ...p.camera,
        segments: p.camera.segments.map((s) => (s.id === id ? { ...s, ...patch } : s)),
      },
    }));

  const cursorThemes: { id: CursorStyleId; label: string; badge: string }[] = [
    { id: 'macos-black', label: 'macOS 经典黑', badge: '推荐' },
    { id: 'macos-white', label: 'macOS 极简白', badge: '暗底' },
    { id: 'macos-accent', label: 'macOS 炫彩', badge: '自定义' },
    { id: 'win11', label: 'Win11 现代', badge: '原生' },
    { id: 'spotlight', label: '聚光圆环', badge: '触控' },
  ];

  const trailStyles: { id: TrailStyleId; label: string }[] = [
    { id: 'ghost', label: '丝滑残影' },
    { id: 'ribbon', label: '流光拖尾' },
    { id: 'hybrid', label: '混合丝滑' },
    { id: 'none', label: '关闭' },
  ];

  const aspectRatios: { id: AspectRatioId; label: string }[] = [
    { id: '16:9', label: '16:9' },
    { id: '16:10', label: '16:10' },
    { id: '9:16', label: '9:16' },
    { id: '1:1', label: '1:1' },
    { id: 'native', label: '原生' },
  ];

  return (
    <aside className="w-[336px] shrink-0 bg-[#12141B] border-l border-white/[0.08] flex flex-col">
      {/* Top Inspector Tabs */}
      <div className="p-2.5 border-b border-white/[0.07] grid grid-cols-3 gap-1">
        {[
          { id: 'cursor', label: '光标拖尾', icon: MousePointer2 },
          { id: 'camera', label: '聚焦跟随', icon: Focus },
          { id: 'background', label: '画布壁纸', icon: ImageIcon },
        ].map((t) => {
          const Icon = t.icon;
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              onClick={() => setTab(t.id as TabId)}
              className={`flex items-center justify-center gap-1.5 py-2 rounded-xl text-xs font-medium transition-all ${
                active
                  ? 'bg-white/[0.12] text-white shadow-sm'
                  : 'text-white/55 hover:text-white/85 hover:bg-white/[0.04]'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{t.label}</span>
            </button>
          );
        })}
      </div>

      {/* Scrollable Inspector Content */}
      <div className="flex-1 overflow-y-auto p-4 space-y-5">
        {/* TAB 1: CURSOR & TRAIL */}
        {tab === 'cursor' && (
          <>
            <CursorSandbox cursor={cursor} trail={trail} height={116} />

            <ToggleRow
              label="显示矢量光标"
              desc="关闭可隐藏录屏中的鼠标指针"
              checked={cursor.enabled}
              onChange={(v) => updateCursor({ enabled: v })}
            />

            <div className="space-y-2">
              <div className="text-[11px] font-medium text-white/55">光标样式</div>
              <div className="grid grid-cols-2 gap-1.5">
                {cursorThemes.map((item) => (
                  <button
                    key={item.id}
                    onClick={() => updateCursor({ style: item.id })}
                    className={`flex items-center justify-between px-2.5 py-2 rounded-xl border text-xs transition-all ${
                      cursor.style === item.id
                        ? 'bg-[#0A84FF]/20 border-[#0A84FF]/70 text-white'
                        : 'bg-white/[0.03] border-white/[0.07] text-white/65 hover:text-white'
                    }`}
                  >
                    <span className="font-medium truncate">{item.label}</span>
                    <span className="text-[9px] px-1.5 py-0.5 rounded bg-white/10 text-white/65">
                      {item.badge}
                    </span>
                  </button>
                ))}
              </div>
            </div>

            {(cursor.style === 'macos-accent' || cursor.style === 'spotlight') && (
              <div className="flex items-center justify-between">
                <span className="text-xs text-white/70">主题强调色</span>
                <input
                  type="color"
                  value={cursor.accentColor}
                  onChange={(e) => updateCursor({ accentColor: e.target.value })}
                  className="w-8 h-6 rounded bg-transparent cursor-pointer"
                />
              </div>
            )}

            <div className="space-y-3.5 pt-2 border-t border-white/[0.07]">
              <SliderRow
                label="光标放大倍率"
                valueLabel={`${cursor.size.toFixed(2)}x`}
                min={0.8}
                max={4.0}
                step={0.05}
                value={cursor.size}
                onChange={(v) => updateCursor({ size: v })}
              />
              <SliderRow
                label="运动丝滑度（弹簧阻尼）"
                valueLabel={`${Math.round(cursor.smoothing * 100)}%`}
                min={0}
                max={1}
                step={0.02}
                value={cursor.smoothing}
                onChange={(v) => updateCursor({ smoothing: v })}
              />
            </div>

            {/* Subtle Motion Trail Section */}
            <div className="space-y-3 pt-3 border-t border-white/[0.07]">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-white">丝滑略微拖尾</span>
                <span className="text-[10px] text-[#7DD3FC]">静止自动隐形</span>
              </div>
              <div className="grid grid-cols-4 gap-1">
                {trailStyles.map((ts) => (
                  <button
                    key={ts.id}
                    onClick={() => updateTrail({ style: ts.id })}
                    className={`py-1.5 rounded-lg text-[11px] font-medium border transition-colors ${
                      trail.style === ts.id
                        ? 'bg-[#BF5AF2]/25 border-[#BF5AF2]/70 text-white'
                        : 'bg-white/[0.03] border-white/[0.07] text-white/60 hover:text-white'
                    }`}
                  >
                    {ts.label}
                  </button>
                ))}
              </div>
              {trail.style !== 'none' && (
                <>
                  <SliderRow
                    label="拖尾柔和强度"
                    valueLabel={`${Math.round(trail.intensity * 100)}%`}
                    min={0}
                    max={1}
                    step={0.02}
                    value={trail.intensity}
                    onChange={(v) => updateTrail({ intensity: v })}
                  />
                  <SliderRow
                    label="拖尾时间长度"
                    valueLabel={`${Math.round(trail.lengthMs)} ms`}
                    min={25}
                    max={180}
                    step={5}
                    value={trail.lengthMs}
                    onChange={(v) => updateTrail({ lengthMs: v })}
                  />
                </>
              )}
            </div>

            {/* Micro-interactions */}
            <div className="space-y-2 pt-3 border-t border-white/[0.07]">
              <ToggleRow
                label="移动微倾动效"
                checked={cursor.dynamicTilt}
                onChange={(v) => updateCursor({ dynamicTilt: v })}
              />
              <ToggleRow
                label="点击弹性按压"
                checked={cursor.clickBounce}
                onChange={(v) => updateCursor({ clickBounce: v })}
              />
              <ToggleRow
                label="点击光圈涟漪"
                checked={cursor.clickRipple}
                onChange={(v) => updateCursor({ clickRipple: v })}
              />
              <ToggleRow
                label="演示聚光光环"
                checked={cursor.highlightHalo}
                onChange={(v) => updateCursor({ highlightHalo: v })}
              />
              <SliderRow
                label="静止自动淡出"
                valueLabel={cursor.idleHideSeconds <= 0 ? '关闭' : `${cursor.idleHideSeconds.toFixed(1)}s`}
                min={0}
                max={6}
                step={0.5}
                value={cursor.idleHideSeconds}
                onChange={(v) => updateCursor({ idleHideSeconds: v })}
              />
              <SliderRow
                label="光标时间轴微调"
                valueLabel={`${cursor.syncOffsetMs >= 0 ? '+' : ''}${cursor.syncOffsetMs} ms`}
                min={-400}
                max={400}
                step={10}
                value={cursor.syncOffsetMs}
                onChange={(v) => updateCursor({ syncOffsetMs: v })}
              />
            </div>
          </>
        )}

        {/* TAB 2: CAMERA & FOCUS FOLLOW */}
        {tab === 'camera' && (
          <>
            <div className="space-y-2">
              <div className="text-[11px] font-medium text-white/55">聚焦与跟随模式</div>
              <div className="space-y-2">
                {[
                  {
                    id: 'auto-zoom',
                    title: '智能聚焦 + 跟随鼠标',
                    desc: '自动在点击处平滑放大，放大期间丝滑跟随光标',
                  },
                  {
                    id: 'always-follow',
                    title: '全程紧跟鼠标镜头',
                    desc: '保持放大视窗全程跟随鼠标移动（带防抖死区）',
                  },
                  {
                    id: 'manual',
                    title: '仅手动时间轴关键帧',
                    desc: '完全由你在底部时间轴自由编排聚焦片段',
                  },
                ].map((m) => (
                  <button
                    key={m.id}
                    onClick={() => updateCamera({ mode: m.id as CameraMode })}
                    className={`w-full text-left p-3 rounded-xl border transition-all ${
                      camera.mode === m.id
                        ? 'bg-[#0A84FF]/18 border-[#0A84FF]/70'
                        : 'bg-white/[0.03] border-white/[0.07] hover:bg-white/[0.06]'
                    }`}
                  >
                    <div className="text-xs font-semibold text-white">{m.title}</div>
                    <div className="text-[10px] text-white/50 mt-0.5">{m.desc}</div>
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-3.5 pt-3 border-t border-white/[0.07]">
              <SliderRow
                label="默认聚焦倍率"
                valueLabel={`${camera.defaultZoom.toFixed(2)}x`}
                min={1.2}
                max={3.2}
                step={0.05}
                value={camera.defaultZoom}
                onChange={(v) => updateCamera({ defaultZoom: v })}
              />
              <SliderRow
                label="镜头跟随丝滑度"
                valueLabel={`${Math.round(camera.followSmoothness * 100)}%`}
                min={0.1}
                max={1}
                step={0.02}
                value={camera.followSmoothness}
                onChange={(v) => updateCamera({ followSmoothness: v })}
              />
              <SliderRow
                label="中心防抖死区"
                valueLabel={`${Math.round(camera.deadzone * 100)}%`}
                min={0}
                max={0.35}
                step={0.01}
                value={camera.deadzone}
                onChange={(v) => updateCamera({ deadzone: v })}
              />
              <SliderRow
                label="镜头缩放动态模糊"
                valueLabel={`${Math.round(camera.motionBlur * 100)}%`}
                min={0}
                max={1}
                step={0.05}
                value={camera.motionBlur}
                onChange={(v) => updateCamera({ motionBlur: v })}
              />

              <button
                onClick={onAutoGenerateZoom}
                className="w-full flex items-center justify-center gap-1.5 py-2 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 text-xs font-medium text-white transition-colors"
              >
                <Sparkles className="w-3.5 h-3.5 text-[#BF5AF2]" />
                重新智能生成时间轴聚焦
              </button>
            </div>

            {/* Selected Zoom Segment Inspector */}
            {selectedSeg && (
              <div className="p-3.5 rounded-xl bg-[#0A84FF]/10 border border-[#0A84FF]/35 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-[#7DD3FC]">
                    当前选中聚焦片段
                  </span>
                  <button
                    onClick={() => onDeleteSegment(selectedSeg.id)}
                    className="p-1 rounded-lg hover:bg-[#FF453A]/20 text-white/60 hover:text-[#FF453A]"
                    title="删除此聚焦片段"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    onClick={() => updateSegment(selectedSeg.id, { mode: 'follow-mouse' })}
                    className={`py-1.5 rounded-lg text-[11px] font-medium border ${
                      selectedSeg.mode === 'follow-mouse'
                        ? 'bg-[#0A84FF] border-[#0A84FF] text-white'
                        : 'bg-white/[0.04] border-white/10 text-white/65'
                    }`}
                  >
                    跟随鼠标移动
                  </button>
                  <button
                    onClick={() => updateSegment(selectedSeg.id, { mode: 'fixed' })}
                    className={`py-1.5 rounded-lg text-[11px] font-medium border ${
                      selectedSeg.mode === 'fixed'
                        ? 'bg-[#0A84FF] border-[#0A84FF] text-white'
                        : 'bg-white/[0.04] border-white/10 text-white/65'
                    }`}
                  >
                    锁定固定位置
                  </button>
                </div>

                <SliderRow
                  label="片段放大倍率"
                  valueLabel={`${selectedSeg.zoom.toFixed(2)}x`}
                  min={1.2}
                  max={3.5}
                  step={0.05}
                  value={selectedSeg.zoom}
                  onChange={(v) => updateSegment(selectedSeg.id, { zoom: v })}
                />
                <SliderRow
                  label="缓入时长"
                  valueLabel={`${selectedSeg.easeInMs} ms`}
                  min={150}
                  max={1000}
                  step={20}
                  value={selectedSeg.easeInMs}
                  onChange={(v) => updateSegment(selectedSeg.id, { easeInMs: v })}
                />
                <SliderRow
                  label="缓出时长"
                  valueLabel={`${selectedSeg.easeOutMs} ms`}
                  min={150}
                  max={1000}
                  step={20}
                  value={selectedSeg.easeOutMs}
                  onChange={(v) => updateSegment(selectedSeg.id, { easeOutMs: v })}
                />
              </div>
            )}
          </>
        )}

        {/* TAB 3: STUDIO BACKGROUND & FRAMING */}
        {tab === 'background' && (
          <>
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-medium text-white/55">精选 macOS 壁纸</span>
                <button
                  onClick={() =>
                    updateBg({ type: background.type === 'none' ? 'preset' : 'none' })
                  }
                  className={`text-[11px] px-2 py-0.5 rounded-md border ${
                    background.type === 'none'
                      ? 'bg-[#0A84FF]/25 border-[#0A84FF]/60 text-white'
                      : 'border-white/10 text-white/55 hover:text-white'
                  }`}
                >
                  {background.type === 'none' ? '已启用无背景' : '无背景原画'}
                </button>
              </div>
              <div className="grid grid-cols-4 gap-2">
                {WALLPAPER_PRESETS.map((wp) => {
                  const active =
                    background.type === 'preset' && background.presetId === wp.id;
                  return (
                    <button
                      key={wp.id}
                      onClick={() => updateBg({ type: 'preset', presetId: wp.id })}
                      title={wp.name}
                      style={{ background: wp.previewCss }}
                      className={`h-11 rounded-xl border-2 transition-transform hover:scale-105 ${
                        active ? 'border-white shadow-[0_0_12px_rgba(255,255,255,0.45)]' : 'border-white/10'
                      }`}
                    />
                  );
                })}
              </div>
            </div>

            <div className="space-y-2 pt-3 border-t border-white/[0.07]">
              <div className="text-[11px] font-medium text-white/55">输出画幅比例</div>
              <div className="grid grid-cols-5 gap-1">
                {aspectRatios.map((ar) => (
                  <button
                    key={ar.id}
                    onClick={() => updateBg({ aspectRatio: ar.id })}
                    className={`py-1.5 rounded-lg text-[11px] font-medium border ${
                      background.aspectRatio === ar.id
                        ? 'bg-[#0A84FF]/25 border-[#0A84FF]/70 text-white'
                        : 'bg-white/[0.03] border-white/[0.08] text-white/60 hover:text-white'
                    }`}
                  >
                    {ar.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-3.5 pt-3 border-t border-white/[0.07]">
              <SliderRow
                label="画布留白边距"
                valueLabel={`${Math.round(background.padding * 100)}%`}
                min={0}
                max={0.2}
                step={0.005}
                value={background.padding}
                onChange={(v) => updateBg({ padding: v })}
              />
              <SliderRow
                label="窗口圆角"
                valueLabel={`${Math.round(background.borderRadius)} px`}
                min={0}
                max={36}
                step={1}
                value={background.borderRadius}
                onChange={(v) => updateBg({ borderRadius: v })}
              />
              <SliderRow
                label="macOS 柔和阴影"
                valueLabel={`${Math.round(background.shadowIntensity * 100)}%`}
                min={0}
                max={1}
                step={0.05}
                value={background.shadowIntensity}
                onChange={(v) => updateBg({ shadowIntensity: v })}
              />
              <ToggleRow
                label="玻璃高光内描边"
                checked={background.insetBorder}
                onChange={(v) => updateBg({ insetBorder: v })}
              />
            </div>
          </>
        )}
      </div>

      {/* Bottom Primary Export Button */}
      <div className="p-3.5 border-t border-white/[0.08] bg-[#0F1117]">
        <button
          onClick={onOpenExport}
          className="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl bg-gradient-to-r from-[#0A84FF] to-[#5E5CE6] hover:brightness-110 active:scale-[0.99] text-white text-xs font-semibold shadow-[0_8px_24px_rgba(10,132,255,0.38)] transition-all"
        >
          <Download className="w-4 h-4" />
          <span>导出高清成片 (MP4 / WebM / GIF)</span>
        </button>
      </div>
    </aside>
  );
};
