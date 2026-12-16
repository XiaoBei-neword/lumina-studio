import {
  app,
  BrowserWindow,
  dialog,
  globalShortcut,
  ipcMain,
  protocol,
  screen,
  shell,
} from 'electron';
import fs from 'fs';
import path from 'path';
import { Readable } from 'stream';
import { ExportService } from './exportService';
import { runWinHelper } from './ffmpegResolver';
import {
  deleteProjectById,
  getProjectDir,
  listProjects,
  loadProjectById,
  saveProjectJson,
} from './projectStore';
import { RecorderService, StartRecordingPayload } from './recorderService';

// Must be called BEFORE app.whenReady()
protocol.registerSchemesAsPrivileged([
  {
    scheme: 'lumina-media',
    privileges: {
      standard: true,
      secure: true,
      supportFetchAPI: true,
      stream: true,
      bypassCSP: true,
    },
  },
]);

let mainWindow: BrowserWindow | null = null;
let hudWindow: BrowserWindow | null = null;
let regionWindow: BrowserWindow | null = null;
let regionResolver: ((rect: any) => void) | null = null;

const recorder = new RecorderService();
const exporter = new ExportService();

function isDev(): boolean {
  return !app.isPackaged && process.env.LUMINA_DEV === '1';
}

function getRendererEntry(hash = ''): string {
  if (isDev()) {
    return `http://localhost:5173/${hash}`;
  }
  return `file://${path.join(__dirname, '..', 'dist', 'index.html')}${hash}`;
}

function getNativeHwndDecimal(win: BrowserWindow): string | null {
  try {
    const buf = win.getNativeWindowHandle();
    if (buf.length >= 8) {
      return buf.readBigInt64LE(0).toString();
    }
    if (buf.length >= 4) {
      return buf.readInt32LE(0).toString();
    }
  } catch {}
  return null;
}

function registerMediaProtocol(): void {
  protocol.handle('lumina-media', async (request) => {
    try {
      const url = new URL(request.url);
      // URL form: lumina-media://project/<projectId>/<filename>
      const parts = url.pathname.split('/').filter(Boolean);
      if (parts.length < 2) {
        return new Response('Not Found', { status: 404 });
      }
      const projectId = decodeURIComponent(parts[0]);
      const filename = decodeURIComponent(parts.slice(1).join('/'));
      const filePath = path.join(getProjectDir(projectId), filename);

      if (!fs.existsSync(filePath)) {
        return new Response('Not Found', { status: 404 });
      }

      const stat = fs.statSync(filePath);
      const totalSize = stat.size;
      const ext = path.extname(filePath).toLowerCase();
      const contentType =
        ext === '.mp4'
          ? 'video/mp4'
          : ext === '.webm'
            ? 'video/webm'
            : ext === '.png'
              ? 'image/png'
              : ext === '.jpg' || ext === '.jpeg'
                ? 'image/jpeg'
                : 'application/octet-stream';

      const rangeHeader = request.headers.get('range');
      if (rangeHeader) {
        const match = rangeHeader.match(/bytes=(\d*)-(\d*)/);
        if (match) {
          const start = match[1] ? parseInt(match[1], 10) : 0;
          const end = match[2] ? Math.min(parseInt(match[2], 10), totalSize - 1) : totalSize - 1;
          if (start >= totalSize || end < start) {
            return new Response(null, {
              status: 416,
              headers: { 'Content-Range': `bytes */${totalSize}` },
            });
          }
          const chunkSize = end - start + 1;
          const nodeStream = fs.createReadStream(filePath, { start, end });
          const webStream = Readable.toWeb(nodeStream) as ReadableStream;
          return new Response(webStream, {
            status: 206,
            headers: {
              'Content-Type': contentType,
              'Accept-Ranges': 'bytes',
              'Content-Range': `bytes ${start}-${end}/${totalSize}`,
              'Content-Length': String(chunkSize),
            },
          });
        }
      }

      const nodeStream = fs.createReadStream(filePath);
      const webStream = Readable.toWeb(nodeStream) as ReadableStream;
      return new Response(webStream, {
        status: 200,
        headers: {
          'Content-Type': contentType,
          'Accept-Ranges': 'bytes',
          'Content-Length': String(totalSize),
        },
      });
    } catch (err: any) {
      return new Response(String(err?.message || err), { status: 500 });
    }
  });
}

function createMainWindow(): void {
  mainWindow = new BrowserWindow({
    width: 1380,
    height: 860,
    minWidth: 1120,
    minHeight: 700,
    frame: false,
    backgroundColor: '#0B0C10',
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      webSecurity: true,
    },
  });

  mainWindow.once('ready-to-show', () => {
    mainWindow?.show();
  });

  mainWindow.loadURL(getRendererEntry(''));

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

async function createFloatingHud(): Promise<void> {
  if (hudWindow && !hudWindow.isDestroyed()) {
    hudWindow.show();
    return;
  }

  const primaryDisplay = screen.getPrimaryDisplay();
  const { width: sw, height: sh } = primaryDisplay.workAreaSize;
  const { x: wx, y: wy } = primaryDisplay.workArea;
  const hudW = 396;
  const hudH = 66;

  hudWindow = new BrowserWindow({
    width: hudW,
    height: hudH,
    x: Math.round(wx + (sw - hudW) / 2),
    y: Math.round(wy + sh - hudH - 22),
    frame: false,
    transparent: true,
    alwaysOnTop: true,
    resizable: false,
    skipTaskbar: true,
    hasShadow: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  // Hide HUD from DXGI & GDI screen capture
  hudWindow.setContentProtection(true);
  hudWindow.setAlwaysOnTop(true, 'screen-saver');
  const hwnd = getNativeHwndDecimal(hudWindow);
  if (hwnd) {
    runWinHelper(['exclude-window', hwnd]).catch(() => {});
  }

  hudWindow.loadURL(getRendererEntry('#/hud'));
  hudWindow.on('closed', () => {
    hudWindow = null;
  });
}

function closeFloatingHud(): void {
  if (hudWindow && !hudWindow.isDestroyed()) {
    hudWindow.close();
  }
  hudWindow = null;
}

async function openRegionOverlay(monitorIndex: number): Promise<any> {
  const displays = screen.getAllDisplays();
  const target = displays[monitorIndex] || screen.getPrimaryDisplay();
  const { x, y, width, height } = target.bounds;
  const scaleFactor = target.scaleFactor || 1;

  return new Promise((resolve) => {
    regionResolver = (rect) => {
      if (regionWindow && !regionWindow.isDestroyed()) {
        regionWindow.close();
      }
      regionWindow = null;
      regionResolver = null;
      if (!rect) {
        resolve(null);
        return;
      }
      // Convert logical overlay selection to physical capture coordinates
      resolve({
        x: Math.round((x + rect.x) * scaleFactor),
        y: Math.round((y + rect.y) * scaleFactor),
        width: Math.round(rect.width * scaleFactor),
        height: Math.round(rect.height * scaleFactor),
      });
    };

    regionWindow = new BrowserWindow({
      x,
      y,
      width,
      height,
      frame: false,
      transparent: true,
      alwaysOnTop: true,
      resizable: false,
      movable: false,
      skipTaskbar: true,
      fullscreenable: false,
      webPreferences: {
        preload: path.join(__dirname, 'preload.js'),
        contextIsolation: true,
        nodeIntegration: false,
      },
    });

    regionWindow.setAlwaysOnTop(true, 'screen-saver');
    regionWindow.loadURL(getRendererEntry(`#/region?scale=${scaleFactor}`));
    regionWindow.on('closed', () => {
      regionWindow = null;
      if (regionResolver) {
        const fn = regionResolver;
        regionResolver = null;
        fn(null);
      }
    });
  });
}

function setupIpc(): void {
  // Window controls
  ipcMain.handle('window:minimize', () => mainWindow?.minimize());
  ipcMain.handle('window:maximize-toggle', () => {
    if (!mainWindow) return;
    if (mainWindow.isMaximized()) mainWindow.unmaximize();
    else mainWindow.maximize();
  });
  ipcMain.handle('window:close', () => mainWindow?.close());

  // System discovery
  ipcMain.handle('system:monitors', async () => {
    const raw = await runWinHelper(['monitors']);
    return JSON.parse(raw);
  });
  ipcMain.handle('system:windows', async () => {
    const raw = await runWinHelper(['windows']);
    return JSON.parse(raw);
  });

  // Region selector
  ipcMain.handle('region:open', async (_ev, monitorIndex: number) => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.minimize();
    }
    const result = await openRegionOverlay(monitorIndex || 0);
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.restore();
      mainWindow.focus();
    }
    return result;
  });

  ipcMain.on('region:result', (_ev, rect) => {
    if (regionResolver) {
      regionResolver(rect);
    }
  });

  // Recorder lifecycle
  ipcMain.handle('recorder:start', async (_ev, config: StartRecordingPayload) => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.hide();
    }
    await createFloatingHud();
    // Brief delay so main window hides cleanly before first captured frame
    await new Promise((r) => setTimeout(r, 180));
    try {
      return await recorder.start(config);
    } catch (err) {
      closeFloatingHud();
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.show();
      }
      throw err;
    }
  });

  ipcMain.handle('recorder:stop', async () => {
    closeFloatingHud();
    const project = await recorder.stop();
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.show();
      mainWindow.focus();
      mainWindow.webContents.send('recorder:finished', project);
    }
    return project;
  });

  ipcMain.handle('recorder:cancel', async () => {
    closeFloatingHud();
    await recorder.cancel();
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.show();
      mainWindow.focus();
      mainWindow.webContents.send('recorder:cancelled');
    }
  });

  ipcMain.handle('recorder:status', () => ({
    state: recorder.getState(),
    elapsedMs: recorder.getElapsedMs(),
  }));

  // Projects
  ipcMain.handle('projects:list', () => listProjects());
  ipcMain.handle('projects:load', (_ev, id: string) => loadProjectById(id));
  ipcMain.handle('projects:save', (_ev, project: any) => {
    saveProjectJson(project);
    return true;
  });
  ipcMain.handle('projects:delete', (_ev, id: string) => deleteProjectById(id));
  ipcMain.handle('projects:open-folder', (_ev, id: string) => {
    const dir = getProjectDir(id);
    if (fs.existsSync(dir)) {
      shell.openPath(dir);
    }
  });
  ipcMain.handle('shell:show-item', (_ev, filePath: string) => {
    if (filePath && fs.existsSync(filePath)) {
      shell.showItemInFolder(filePath);
    }
  });

  // Export pipeline
  ipcMain.handle(
    'export:choose-path',
    async (_ev, format: 'mp4' | 'webm' | 'gif', defaultName: string) => {
      const extMap = {
        mp4: { name: 'MP4 高清视频', extensions: ['mp4'] },
        webm: { name: 'WebM 视频', extensions: ['webm'] },
        gif: { name: '高清 GIF 动图', extensions: ['gif'] },
      };
      const defaultDir = app.getPath('videos');
      const res = await dialog.showSaveDialog(mainWindow || undefined!, {
        title: '导出视频',
        defaultPath: path.join(defaultDir, `${defaultName}.${format}`),
        filters: [extMap[format]],
      });
      return res.canceled ? null : res.filePath;
    }
  );

  ipcMain.handle('export:start', (_ev, args) => {
    exporter.start(args);
    return true;
  });
  ipcMain.handle('export:write-frame', async (_ev, rgba: Uint8Array) => {
    await exporter.writeFrame(rgba);
    return true;
  });
  ipcMain.handle('export:finish', async () => exporter.finish());
  ipcMain.handle('export:cancel', () => {
    exporter.cancel();
    return true;
  });
}

app.whenReady().then(() => {
  registerMediaProtocol();
  setupIpc();
  createMainWindow();

  globalShortcut.register('CommandOrControl+Shift+R', async () => {
    if (recorder.getState() === 'recording') {
      closeFloatingHud();
      try {
        const project = await recorder.stop();
        if (mainWindow && !mainWindow.isDestroyed()) {
          mainWindow.show();
          mainWindow.focus();
          mainWindow.webContents.send('recorder:finished', project);
        }
      } catch {}
    } else if (recorder.getState() === 'idle' && mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('hotkey:toggle-record');
    }
  });

  // Smoke-test auto-exit hook (only used by automated verification)
  if (process.env.LUMINA_SMOKE_TEST === '1') {
    setTimeout(() => {
      console.log('LUMINA_SMOKE_OK');
      app.quit();
    }, 2500);
  }
});

app.on('will-quit', () => {
  globalShortcut.unregisterAll();
  exporter.cancel();
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
