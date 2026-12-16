# Lumina Studio

> Windows 专业级、对标 macOS Screen Studio 水准的桌面录屏与聚焦剪辑软件。

## 核心特性

- **DXGI 硬件无光标采集 + 120Hz 原生 Win32 追踪**：基于 FFmpeg DXGI Desktop Duplication（`ddagrab` + `draw_mouse=0`，自动兼容回退 `gdigrab`）与原生 Win32 辅助程序 `WinHelper.cs`（Per-Monitor V2 DPI 感知、`WH_MOUSE_LL` + `GetCursorInfo` 120Hz 采样），彻底消除双光标问题。
- **macOS 矢量光标库（自由放大与样式切换）**：纯矢量 Path2D 渲染（放大至 4x 与镜头 3.5x 缩放依然绝对锐利），支持 **macOS 经典黑**、**macOS 极简白**、**macOS 炫彩高亮**、**Win11 现代**、**聚光圆环**，并根据真实 Windows 光标状态自动切换箭头、手型、I-Beam、十字与双向缩放形态。
- **丝滑弹簧物理 + 略微速度门控拖尾**：120Hz 临界阻尼二阶弹簧消除手部微抖（零回弹过冲），支持移动微倾、点击弹性缩放、左右键区分光圈涟漪，以及静止隐形、运动时自然浮现的 **丝滑残影 / 流光拖尾 / 混合丝滑**。
- **智能聚焦与鼠标跟随镜头**：支持 **智能聚焦+跟随**（自动分析点击聚类生成聚焦片段）、**全程紧跟鼠标**（带中心防抖死区与边界严格钳制不露黑边）以及 **交互式时间轴手动关键帧**。
- **macOS 工作室画布与帧精确导出**：内置 8 款精选壁纸、圆角/阴影/边距/画幅比例调节、防录入悬浮录制胶囊（`WDA_EXCLUDEFROMCAPTURE`），支持无损帧管道导出 **MP4 (H.264)**、**WebM (VP9)** 与 **高清 GIF**。

## 快速开始

### 环境要求
- Windows 10 (2004+) / Windows 11
- Node.js 18+
- Python `imageio-ffmpeg` 或系统 `PATH` 中可用的 `ffmpeg.exe`

### 安装与构建
```powershell
npm install
npm run build
```

> `npm run build` 会自动执行：
> 1. `scripts/setup-ffmpeg.ps1`：准备 `resources/bin/ffmpeg.exe`
> 2. `scripts/build-native.ps1`：使用 Windows 内置 `.NET Framework 4.0` `csc.exe` 编译 `native/WinHelper.cs` 为 `resources/bin/win-helper.exe`
> 3. 编译 Electron 主进程与 Vite 前端

### 启动软件
- 直接双击根目录的 `启动 Lumina Studio.bat`
- 或运行命令行：
```powershell
npm start
```

### 运行自动化验证测试
```powershell
npm test
```
