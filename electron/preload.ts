import { contextBridge, ipcRenderer } from 'electron';

const api = {
  // Window controls
  minimize: () => ipcRenderer.invoke('window:minimize'),
  maximizeToggle: () => ipcRenderer.invoke('window:maximize-toggle'),
  close: () => ipcRenderer.invoke('window:close'),

  // System discovery
  getMonitors: () => ipcRenderer.invoke('system:monitors'),
  getWindows: () => ipcRenderer.invoke('system:windows'),

  // Region selection overlay
  openRegionSelector: (monitorIndex: number) =>
    ipcRenderer.invoke('region:open', monitorIndex),
  confirmRegion: (rect: { x: number; y: number; width: number; height: number } | null) =>
    ipcRenderer.send('region:result', rect),

  // Recording lifecycle
  startRecording: (config: any) => ipcRenderer.invoke('recorder:start', config),
  stopRecording: () => ipcRenderer.invoke('recorder:stop'),
  cancelRecording: () => ipcRenderer.invoke('recorder:cancel'),
  getRecordingStatus: () => ipcRenderer.invoke('recorder:status'),

  // Projects
  listProjects: () => ipcRenderer.invoke('projects:list'),
  loadProject: (id: string) => ipcRenderer.invoke('projects:load', id),
  saveProject: (project: any) => ipcRenderer.invoke('projects:save', project),
  deleteProject: (id: string) => ipcRenderer.invoke('projects:delete', id),
  openProjectFolder: (id: string) => ipcRenderer.invoke('projects:open-folder', id),
  showItemInFolder: (filePath: string) => ipcRenderer.invoke('shell:show-item', filePath),

  // Export pipeline
  chooseExportPath: (format: 'mp4' | 'webm' | 'gif', defaultName: string) =>
    ipcRenderer.invoke('export:choose-path', format, defaultName),
  startExport: (args: any) => ipcRenderer.invoke('export:start', args),
  writeExportFrame: (rgba: Uint8Array) => ipcRenderer.invoke('export:write-frame', rgba),
  finishExport: () => ipcRenderer.invoke('export:finish'),
  cancelExport: () => ipcRenderer.invoke('export:cancel'),

  // Events from main process
  onRecordingFinished: (cb: (project: any) => void) => {
    const handler = (_ev: any, project: any) => cb(project);
    ipcRenderer.on('recorder:finished', handler);
    return () => ipcRenderer.removeListener('recorder:finished', handler);
  },
  onRecordingCancelled: (cb: () => void) => {
    const handler = () => cb();
    ipcRenderer.on('recorder:cancelled', handler);
    return () => ipcRenderer.removeListener('recorder:cancelled', handler);
  },
  onHotkeyToggleRecord: (cb: () => void) => {
    const handler = () => cb();
    ipcRenderer.on('hotkey:toggle-record', handler);
    return () => ipcRenderer.removeListener('hotkey:toggle-record', handler);
  },
};

contextBridge.exposeInMainWorld('lumina', api);
