import type {
  CaptureRect,
  MonitorInfo,
  ProjectSummary,
  RecordingConfig,
  StudioProject,
  WindowInfo,
} from './studio';

export interface LuminaApi {
  minimize: () => Promise<void>;
  maximizeToggle: () => Promise<void>;
  close: () => Promise<void>;

  getMonitors: () => Promise<MonitorInfo[]>;
  getWindows: () => Promise<WindowInfo[]>;

  openRegionSelector: (monitorIndex: number) => Promise<CaptureRect | null>;
  confirmRegion: (rect: CaptureRect | null) => void;

  startRecording: (config: RecordingConfig) => Promise<{ projectId: string; captureRect: CaptureRect }>;
  stopRecording: () => Promise<StudioProject>;
  cancelRecording: () => Promise<void>;
  getRecordingStatus: () => Promise<{ state: string; elapsedMs: number }>;

  listProjects: () => Promise<ProjectSummary[]>;
  loadProject: (id: string) => Promise<StudioProject | null>;
  saveProject: (project: StudioProject) => Promise<boolean>;
  deleteProject: (id: string) => Promise<boolean>;
  openProjectFolder: (id: string) => Promise<void>;
  showItemInFolder: (filePath: string) => Promise<void>;

  chooseExportPath: (format: 'mp4' | 'webm' | 'gif', defaultName: string) => Promise<string | null>;
  startExport: (args: {
    outputPath: string;
    format: 'mp4' | 'webm' | 'gif';
    width: number;
    height: number;
    fps: number;
    quality: 'lossless' | 'high' | 'balanced';
  }) => Promise<boolean>;
  writeExportFrame: (rgba: Uint8Array) => Promise<boolean>;
  finishExport: () => Promise<{ outputPath: string; sizeBytes: number }>;
  cancelExport: () => Promise<boolean>;

  onRecordingFinished: (cb: (project: StudioProject) => void) => () => void;
  onRecordingCancelled: (cb: () => void) => () => void;
  onHotkeyToggleRecord: (cb: () => void) => () => void;
}

declare global {
  interface Window {
    lumina: LuminaApi;
  }
}

export {};
