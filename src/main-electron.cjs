const { app, BrowserWindow, ipcMain, dialog } = require('electron');
const path = require('path');
const fs = require('fs');
const { spawn, execSync } = require('child_process');
// Use ffmpeg-static for a reliable bundled ffmpeg binary across platforms
let ffmpegStaticPath = null;
try {
  ffmpegStaticPath = require('ffmpeg-static');
} catch (e) {
  // ffmpeg-static optional; will fallback to system ffmpeg later
}

const { autoUpdater } = require('electron-updater');

let mainWindow = null;
const activeExports = {};

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1400,
    height: 900,
    minWidth: 1024,
    minHeight: 768,
    title: 'Coaster HUD Studio',
    backgroundColor: '#080810',
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
      webSecurity: false // Required to load local video file:// streams in renderer
    }
  });

  mainWindow.once('ready-to-show', () => {
    mainWindow.show();
    
    
    mainWindow.webContents.on('console-message', (event, level, message, line, sourceId) => {
      console.log(`[Renderer] ${message} (${sourceId}:${line})`);
    });

    // Check for updates automatically on startup in production
    if (app.isPackaged) {
      autoUpdater.checkForUpdatesAndNotify().catch((err) => {
        console.error('[AutoUpdate] Check failed:', err);
      });
    }
  });

  mainWindow.setMenuBarVisibility(false);

  if (!app.isPackaged) {
    mainWindow.loadURL('http://localhost:3000');
  } else {
    mainWindow.loadFile(path.join(__dirname, '../dist/index.html'));
  }
}

let appSettings = {
  projectsDir: '',
  defaultOpenDir: '',
  defaultExportDir: ''
};

const settingsFilePath = path.join(app.getPath('userData'), 'settings.json');

function ensureDirExists(dirPath) {
  if (!dirPath) return;
  try {
    if (!fs.existsSync(dirPath)) {
      fs.mkdirSync(dirPath, { recursive: true });
    }
  } catch (err) {
    console.error('Failed to create directory:', dirPath, err);
  }
}

function initSettings() {
  const downloads = app.getPath('downloads');
  appSettings.projectsDir = path.join(downloads, 'CoasterPOVProjects');
  appSettings.defaultOpenDir = downloads;
  appSettings.defaultExportDir = downloads;

  try {
    if (fs.existsSync(settingsFilePath)) {
      const data = fs.readFileSync(settingsFilePath, 'utf8');
      appSettings = { ...appSettings, ...JSON.parse(data) };
    } else {
      fs.writeFileSync(settingsFilePath, JSON.stringify(appSettings, null, 2), 'utf8');
    }
  } catch (err) {
    console.error('Failed to load/save settings:', err);
  }
  ensureDirExists(appSettings.projectsDir);
}

app.whenReady().then(() => {
  initSettings();
  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

function ensureExecutable(filePath) {
  if (process.platform === 'win32') return;
  try {
    if (fs.existsSync(filePath)) {
      const stats = fs.statSync(filePath);
      if ((stats.mode & 0o100) === 0) {
        fs.chmodSync(filePath, 0o755);
      }
    }
  } catch (err) {
    console.warn(`[FFMPEG] Failed to chmod: ${err.message}`);
  }
}

function getFFmpegPath() {
  const isWin = process.platform === 'win32';
  const candidates = [];

  // Prefer the ffmpeg-static binary when running in development
  if (!app.isPackaged && ffmpegStaticPath) {
    candidates.push(ffmpegStaticPath);
  }

  if (app.isPackaged) {
    candidates.push(path.join(process.resourcesPath, 'ffmpeg_bin', isWin ? 'ffmpeg.exe' : 'ffmpeg'));
  }

  candidates.push(
    path.join(__dirname, '..', 'ffmpeg_bin', isWin ? 'ffmpeg.exe' : 'ffmpeg'),
    path.join(__dirname, 'ffmpeg_bin', isWin ? 'ffmpeg.exe' : 'ffmpeg'),
    path.join(process.cwd(), 'ffmpeg_bin', isWin ? 'ffmpeg.exe' : 'ffmpeg')
  );

  // Finally fallback to system ffmpeg in PATH
  candidates.push('ffmpeg');

  for (const c of candidates) {
    if (c === 'ffmpeg') return 'ffmpeg';
    if (fs.existsSync(c)) {
      ensureExecutable(c);
      return c;
    }
  }
  // If nothing is found, return the string 'ffmpeg' to let exec fail with a clear message
  return 'ffmpeg';
}

ipcMain.handle('ffmpeg:check', async () => {
  const ffmpeg = getFFmpegPath();
  try {
    const cmd = ffmpeg === 'ffmpeg' ? 'ffmpeg -version' : `"${ffmpeg}" -version`;
    execSync(cmd, { stdio: 'ignore', timeout: 3000 });
    return { available: true, path: ffmpeg };
  } catch (err) {
    return { available: false, path: ffmpeg, error: err.message };
  }
});

function getDefaultDownloadDir() {
  try {
    return app.getPath('downloads');
  } catch (e) {
    return undefined;
  }
}

ipcMain.handle('dialog:select-video', async () => {
  const result = await dialog.showOpenDialog(mainWindow, {
    title: 'Select Ride POV Video',
    defaultPath: appSettings.defaultOpenDir,
    filters: [
      { name: 'Videos', extensions: ['mp4', 'mov', 'mkv', 'webm', 'avi'] }
    ],
    properties: ['openFile']
  });
  if (result.canceled || !result.filePaths.length) return null;
  return result.filePaths[0];
});

ipcMain.handle('file:exists', async (event, filePath) => {
  try {
    const exists = fs.existsSync(filePath);
    console.log('[IPC] file:exists check:', filePath, '->', exists);
    return exists;
  } catch (err) {
    console.error('[IPC] file:exists error:', err);
    return false;
  }
});

ipcMain.handle('file:read', async (event, filePath) => {
  try {
    const buffer = fs.readFileSync(filePath);
    return { success: true, buffer: new Uint8Array(buffer) };
  } catch (err) {
    console.error('[IPC] file:read error:', err);
    return { success: false, error: err.message };
  }
});

ipcMain.handle('dialog:select-csv', async () => {
  const result = await dialog.showOpenDialog(mainWindow, {
    title: 'Select Telemetry CSV',
    defaultPath: appSettings.defaultOpenDir,
    filters: [
      { name: 'CSV Files', extensions: ['csv'] }
    ],
    properties: ['openFile']
  });
  if (result.canceled || !result.filePaths.length) return null;
  return result.filePaths[0];
});

ipcMain.handle('project:save', async (event, { name, content, filePath, silent }) => {
  let targetPath = filePath;
  if (!targetPath) {
    ensureDirExists(appSettings.projectsDir);
    const defaultPathStr = path.join(appSettings.projectsDir, `${name || 'project'}.json`);

    if (silent) {
      targetPath = defaultPathStr;
    } else {
      const result = await dialog.showSaveDialog(mainWindow, {
        title: 'Save Project File',
        defaultPath: defaultPathStr,
        filters: [{ name: 'Project Files', extensions: ['json'] }]
      });
      if (result.canceled || !result.filePath) return { success: false };
      targetPath = result.filePath;
    }
  }

  try {
    fs.writeFileSync(targetPath, JSON.stringify(content, null, 2), 'utf8');
    return { success: true, filePath: targetPath, name: path.basename(targetPath, '.json') };
  } catch (err) {
    console.error('[project:save] failed:', err);
    return { success: false, error: err.message };
  }
});

ipcMain.handle('project:load', async () => {
  ensureDirExists(appSettings.projectsDir);
  const result = await dialog.showOpenDialog(mainWindow, {
    title: 'Load Project File',
    defaultPath: appSettings.projectsDir,
    filters: [{ name: 'Project Files', extensions: ['json'] }],
    properties: ['openFile']
  });
  if (result.canceled || !result.filePaths.length) return null;
  const contentRaw = fs.readFileSync(result.filePaths[0], 'utf8');
  return {
    content: JSON.parse(contentRaw),
    filePath: result.filePaths[0],
    name: path.basename(result.filePaths[0], '.json')
  };
});

ipcMain.handle('app:check-updates', async () => {
  try {
    if (app.isPackaged) {
      const result = await autoUpdater.checkForUpdatesAndNotify();
      return { success: true, updateInfo: result ? result.updateInfo : null };
    } else {
      return { success: false, message: 'App is running in development mode' };
    }
  } catch (err) {
    return { success: false, error: err.message };
  }
});

ipcMain.handle('export:start', async (event, options) => {
  const {
    exportId,
    inputVideoPath,
    exportW,
    exportH,
    trimStart,
    trimEnd,
    fps,
    format,
    quality
  } = options;

  const defaultPathStr = appSettings.defaultExportDir
    ? path.join(appSettings.defaultExportDir, `coaster-hud-overlay.${format}`)
    : `coaster-hud-overlay.${format}`;

  const saveResult = await dialog.showSaveDialog(mainWindow, {
    title: 'Save Exported Video',
    defaultPath: defaultPathStr,
    filters: [
      { name: format === 'mp4' ? 'MP4 Video' : 'WebM Video', extensions: [format] }
    ]
  });

  if (saveResult.canceled || !saveResult.filePath) {
    return { status: 'cancelled' };
  }

  const outputVideoPath = saveResult.filePath;
  const ffmpeg = getFFmpegPath();
  const clipDuration = trimEnd - trimStart;

  let ffmpegArgs = [];
  if (format === 'mp4') {
    ffmpegArgs = [
      '-y',
      '-ss', `${trimStart}`,
      '-to', `${trimEnd}`,
      '-i', inputVideoPath,
      '-f', 'rawvideo',
      '-pixel_format', 'rgba',
      '-video_size', `${exportW}x${exportH}`,
      '-framerate', `${fps}`,
      '-t', `${clipDuration}`,
      '-i', 'pipe:0', // stdin (explicit pipe:0 to avoid ambiguity)
      // Label the overlay output [out] so -map [out] selects the composited result,
      // NOT the raw HUD input (which -map 1:v would incorrectly select).
      '-filter_complex', `[0:v]scale=${exportW}:${exportH}[base];[base][1:v]overlay=0:0[out]`,
      '-map', '[out]',  // composited video (video + HUD overlay)
      '-map', '0:a?',  // audio from original video (optional)
      '-c:v', 'libx264',
      '-preset', 'fast',
      '-crf', `${quality || 18}`,
      '-pix_fmt', 'yuv420p',
      '-c:a', 'aac',
      outputVideoPath
    ];
  } else {
    const vp9Crf = quality >= 24 ? 24 : quality >= 12 ? 33 : 40;
    ffmpegArgs = [
      '-y',
      '-ss', `${trimStart}`,
      '-to', `${trimEnd}`,
      '-i', inputVideoPath,
      '-f', 'rawvideo',
      '-pixel_format', 'rgba',
      '-video_size', `${exportW}x${exportH}`,
      '-framerate', `${fps}`,
      '-t', `${clipDuration}`,
      '-i', 'pipe:0',
      '-filter_complex', `[0:v]scale=${exportW}:${exportH}[base];[base][1:v]overlay=0:0[out]`,
      '-map', '[out]',
      '-map', '0:a?',
      '-c:v', 'libvpx-vp9',
      '-b:v', '0',
      '-crf', `${vp9Crf}`,
      '-pix_fmt', 'yuv420p',
      outputVideoPath
    ];
  }

  console.log(`[FFMPEG] Spawning: ${ffmpeg} ${ffmpegArgs.join(' ')}`);

  const proc = spawn(ffmpeg, ffmpegArgs, { windowsHide: true });
  activeExports[exportId] = proc;

  let ffmpegErrorOutput = '';
  proc.stderr.on('data', (chunk) => {
    const log = chunk.toString();
    ffmpegErrorOutput += log;
    const match = log.match(/time=(\d{2}):(\d{2}):(\d{2})\.(\d{2})/);
    if (match) {
      const hours = parseInt(match[1]);
      const minutes = parseInt(match[2]);
      const seconds = parseFloat(match[3] + '.' + match[4]);
      const elapsed = hours * 3600 + minutes * 60 + seconds;
      const progress = Math.min(99, Math.round((elapsed / clipDuration) * 100));
      mainWindow.webContents.send('export:progress', { exportId, progress });
    }
  });

  proc.on('close', (code) => {
    delete activeExports[exportId];
    if (code === 0) {
      mainWindow.webContents.send('export:done', { exportId, outputVideoPath });
    } else {
      console.error(`[FFMPEG] Export failed with code ${code}. Last 500 chars of stderr:`, ffmpegErrorOutput.slice(-500));
      mainWindow.webContents.send('export:error', { 
        exportId, 
        code,
        error: ffmpegErrorOutput.slice(-200) || `FFmpeg failed with code ${code}`
      });
    }
  });

  proc.on('error', (err) => {
    delete activeExports[exportId];
    console.error('[FFMPEG] Process error:', err);
    mainWindow.webContents.send('export:error', { exportId, error: err.message });
  });

  return { status: 'started', outputVideoPath };
});

// Use handle (invoke/reply) instead of on/send so the renderer can await
// each frame write. This eliminates the race condition where finishExport
// (which calls stdin.end) could arrive before all frame buffers were flushed.
ipcMain.handle('export:frame', async (event, { exportId, buffer }) => {
  const proc = activeExports[exportId];
  if (!proc || !proc.stdin.writable) return { ok: false };

  // Respect backpressure: if stdin.write() returns false, wait for 'drain'
  // before signalling the renderer to send the next frame.
  const canContinue = proc.stdin.write(Buffer.from(buffer));
  if (!canContinue) {
    await new Promise((resolve) => proc.stdin.once('drain', resolve));
  }
  return { ok: true };
});

ipcMain.on('export:finish', (event, exportId) => {
  const proc = activeExports[exportId];
  if (proc) {
    proc.stdin.end();
  }
});

ipcMain.on('export:cancel', (event, exportId) => {
  const proc = activeExports[exportId];
  if (proc) {
    try {
      proc.kill('SIGKILL');
    } catch (e) {}
    delete activeExports[exportId];
  }
});

// Settings & Project Management IPC handlers
ipcMain.handle('settings:get', () => {
  return appSettings;
});

ipcMain.handle('settings:set', (event, newSettings) => {
  appSettings = { ...appSettings, ...newSettings };
  ensureDirExists(appSettings.projectsDir);
  try {
    fs.writeFileSync(settingsFilePath, JSON.stringify(appSettings, null, 2), 'utf8');
  } catch (err) {
    console.error('Failed to save settings:', err);
  }
  return appSettings;
});

ipcMain.handle('settings:select-dir', async (event, title) => {
  const result = await dialog.showOpenDialog(mainWindow, {
    title: title || 'Select Directory',
    properties: ['openDirectory']
  });
  if (result.canceled || !result.filePaths.length) return null;
  return result.filePaths[0];
});

ipcMain.handle('projects:list', async () => {
  ensureDirExists(appSettings.projectsDir);
  try {
    const files = fs.readdirSync(appSettings.projectsDir);
    const projects = [];
    for (const file of files) {
      if (file.endsWith('.json')) {
        const filePath = path.join(appSettings.projectsDir, file);
        try {
          const stats = fs.statSync(filePath);
          const raw = fs.readFileSync(filePath, 'utf8');
          const data = JSON.parse(raw);
          if (data && data.id && data.name) {
            projects.push({
              id: data.id,
              name: data.name,
              filePath,
              updatedAt: data.updatedAt || stats.mtimeMs,
              videoFilePath: data.videoFilePath || ''
            });
          }
        } catch (e) {
          // Ignore invalid json
        }
      }
    }
    return projects.sort((a, b) => b.updatedAt - a.updatedAt);
  } catch (err) {
    console.error('Failed to list projects:', err);
    return [];
  }
});

ipcMain.handle('settings:open-dir', async (event, dirPath) => {
  const { shell } = require('electron');
  try {
    await shell.openPath(dirPath);
    return { success: true };
  } catch (err) {
    return { success: false, error: err.message };
  }
});

ipcMain.handle('settings:read-csv-dir', async (event, dirPath) => {
  try {
    const files = fs.readdirSync(dirPath);
    const results = [];
    for (const file of files) {
      if (file.endsWith('.csv')) {
        const filePath = path.join(dirPath, file);
        const stats = fs.statSync(filePath);
        if (stats.isFile()) {
          const buffer = fs.readFileSync(filePath);
          results.push({
            name: file,
            path: filePath,
            buffer: new Uint8Array(buffer)
          });
        }
      }
    }
    return { success: true, files: results };
  } catch (err) {
    console.error('Failed to read CSV directory:', err);
    return { success: false, error: err.message };
  }
});

ipcMain.handle('projects:delete', async (event, filePath) => {
  try {
    if (fs.existsSync(filePath)) {
      fs.unlinkSync(filePath);
      return { success: true };
    }
    return { success: false, error: 'File not found' };
  } catch (err) {
    console.error('Failed to delete project file:', err);
    return { success: false, error: err.message };
  }
});
