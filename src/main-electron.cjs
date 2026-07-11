const { app, BrowserWindow, ipcMain, dialog } = require('electron');
const path = require('path');
const fs = require('fs');
const { spawn, execSync } = require('child_process');

// Ensure Homebrew and standard macOS bin directories are in the PATH (crucial for exiftool/ffprobe on Apple Silicon)
if (process.platform === 'darwin') {
  process.env.PATH = `/opt/homebrew/bin:/usr/local/bin:${process.env.PATH}`;
}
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
    quality,
    projectName
  } = options;

  const dateStr = new Date().toISOString().replace('T', '_T').replace(/[:.]/g, '-').slice(0, 20);
  const baseName = projectName ? `${projectName.replace(/[^a-z0-9_-]/gi, '_')}_${dateStr}` : `coaster-export_${dateStr}`;
  const defaultPathStr = appSettings.defaultExportDir
    ? path.join(appSettings.defaultExportDir, `${baseName}.${format}`)
    : `${baseName}.${format}`;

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

// ─── Video probing with ffprobe ───────────────────────────────────────────────
ipcMain.handle('video:probe', async (event, videoFilePath) => {
  if (!videoFilePath) return { success: false, error: 'No path provided' };
  try {
    // 1) Try using exiftool if available on the system
    let useExiftool = false;
    try {
      execSync('exiftool -ver', { timeout: 2000, stdio: 'ignore' });
      useExiftool = true;
    } catch (_) {}

    if (useExiftool) {
      try {
        const quotedInput = `"${videoFilePath}"`;
        // -json: output JSON
        // -n: numeric coordinates and values
        // -a: print duplicate tags
        // -u: print unknown tags
        // -U: print unknown maker notes
        // -ee: extract embedded documents (like GPS tracks)
        const cmd = `exiftool -json -n -a -u -U -ee ${quotedInput}`;
        const output = execSync(cmd, { timeout: 10000, maxBuffer: 12 * 1024 * 1024 }).toString();
        const rawExif = JSON.parse(output);
        const exif = rawExif[0] || {};

        const getExifVal = (...keys) => keys.map(k => exif[k]).find(v => v !== undefined && v !== null && String(v).trim() !== '') || null;

        const w = getExifVal('ImageWidth', 'SourceImageWidth', 'TrackWidth', 'VideoWidth');
        const h = getExifVal('ImageHeight', 'SourceImageHeight', 'TrackHeight', 'VideoHeight');
        const duration = getExifVal('Duration', 'PlayDuration', 'MediaDuration');
        const fps = getExifVal('VideoFrameRate', 'FrameRate');
        const codec = getExifVal('CompressorID', 'VideoCodec', 'CompressorName', 'FileType');
        const audioCodec = getExifVal('AudioFormat', 'AudioCodecID', 'AudioCodec');
        const cameraMake = getExifVal('Make', 'CameraMake', 'DeviceManufacturer');
        const cameraModel = getExifVal('Model', 'CameraModel', 'DeviceModel');
        const rawRecordDate = getExifVal(
          'SubSecDateTimeOriginal',
          'DateTimeOriginal',
          'CreationDate',
          'GPSDateTime',
          'CreateDate',
          'MediaCreateDate'
        );
        
        let recordDate = null;
        if (rawRecordDate) {
          const s = String(rawRecordDate).trim();
          if (/^\d{4}:\d{2}:\d{2}/.test(s)) {
            recordDate = s.replace(/^(\d{4}):(\d{2}):(\d{2})/, '$1-$2-$3').replace(' ', 'T');
          } else {
            recordDate = s;
          }
        }

        const lat = getExifVal('GPSLatitude');
        const lon = getExifVal('GPSLongitude');
        let location = null;
        if (lat !== null && lon !== null) {
          location = `${parseFloat(lat).toFixed(6)}, ${parseFloat(lon).toFixed(6)}`;
        }

        const lensModel = getExifVal('LensModel', 'Lens', 'LensType');
        const exposureTime = getExifVal('ExposureTime', 'ShutterSpeed');
        const fNum = getExifVal('FNumber', 'ApertureValue');
        const fNumber = fNum ? `f/${fNum}` : null;
        const isoSpeed = getExifVal('ISO', 'ISOSpeed');
        const focal = getExifVal('FocalLength');
        const focalLength = focal ? `${focal} mm` : null;
        const software = getExifVal('Software', 'Encoder', 'WritingApp');

        // Build allTags list for the UI
        const allTags = Object.entries(exif).map(([key, value]) => ({ key, value: String(value) }));

        let fileSizeBytes = null;
        try { fileSizeBytes = fs.statSync(videoFilePath).size; } catch (_) {}

        const metadata = {
          width: w ? parseInt(w) : null,
          height: h ? parseInt(h) : null,
          fps: fps ? Math.round(parseFloat(fps) * 100) / 100 : null,
          codec: codec ? String(codec).toUpperCase() : null,
          audioCodec: audioCodec ? String(audioCodec).toUpperCase() : null,
          duration: duration ? parseFloat(duration) : null,
          fileSizeBytes: fileSizeBytes || (getExifVal('FileSize') ? parseInt(getExifVal('FileSize')) : null),
          cameraMake,
          cameraModel,
          recordDate,
          location,
          software,
          lensModel,
          exposureTime: exposureTime ? String(exposureTime) : null,
          fNumber,
          isoSpeed: isoSpeed ? String(isoSpeed) : null,
          focalLength,
          allTags
        };

        if (metadata.width && metadata.height) {
          return { success: true, metadata };
        }
      } catch (e) {
        console.error('[video:probe] exiftool failed, falling back to ffprobe/mdls:', e.message);
      }
    }

    // 2) Fallback to ffprobe & mdls
    const ffmpeg = getFFmpegPath();
    const isWin = process.platform === 'win32';
    const ffprobeName = isWin ? 'ffprobe.exe' : 'ffprobe';

    // Try to find ffprobe:
    // 1) Sibling to the resolved ffmpeg binary
    // 2) Same directory as the ffmpeg-static package
    // 3) System PATH
    const candidates = [];
    if (ffmpeg !== 'ffmpeg') {
      candidates.push(ffmpeg.replace(isWin ? 'ffmpeg.exe' : 'ffmpeg', ffprobeName));
      candidates.push(path.join(path.dirname(ffmpeg), ffprobeName));
    }
    // Try ffprobe-static
    try {
      const ffprobeStatic = require('ffprobe-static');
      if (ffprobeStatic && fs.existsSync(ffprobeStatic)) candidates.push(ffprobeStatic);
    } catch (_) {}
    // Fallback to system
    candidates.push('ffprobe');

    let ffprobePath = 'ffprobe';
    for (const c of candidates) {
      if (c === 'ffprobe') { ffprobePath = 'ffprobe'; break; }
      if (fs.existsSync(c)) { ffprobePath = c; break; }
    }

    const quotedProbe = ffprobePath === 'ffprobe' ? 'ffprobe' : `"${ffprobePath}"`;
    const quotedInput = `"${videoFilePath}"`;
    // -show_private_data exposes GoPro GPMF and other private stream data
    const cmd = `${quotedProbe} -v quiet -print_format json -show_streams -show_format -show_private_data ${quotedInput}`;
    const output = execSync(cmd, { timeout: 15000, maxBuffer: 8 * 1024 * 1024 }).toString();
    const probe = JSON.parse(output);

    const videoStream = (probe.streams || []).find(s => s.codec_type === 'video');
    const audioStream = (probe.streams || []).find(s => s.codec_type === 'audio');
    const fmt = probe.format || {};

    // Merge all tags from format + video stream + audio stream (lowercased keys for normalisation)
    const rawTagsObj = {
      ...(fmt.tags || {}),
      ...(audioStream?.tags || {}),
      ...(videoStream?.tags || {}),
    };
    // Also build a lowercase-key version for case-insensitive lookup
    const tags = {};
    for (const [k, v] of Object.entries(rawTagsObj)) {
      tags[k] = v;
      tags[k.toLowerCase()] = v;
    }

    // Helper: pick first truthy value from a list of tag keys
    const pick = (...keys) => keys.map(k => tags[k] || tags[k.toLowerCase()]).find(v => v && String(v).trim()) || null;

    // On macOS, try to enhance metadata using Spotlight 'mdls' (like metadata_viewer.py)
    const mdlsTags = {};
    if (process.platform === 'darwin') {
      try {
        const mdlsOutput = execSync(`mdls "${videoFilePath}"`, { timeout: 5000 }).toString();
        const lines = mdlsOutput.split('\n');
        for (const line of lines) {
          if (!line.includes('=') || line.includes('(null)')) continue;
          
          // Ignore list keywords/score etc
          const ignoreKeywords = ["_kMD", "Ranking", "Version", "Analysis", "Classification", "Identifier", "Synonyms", "Label", "Confidences", "Score"];
          if (ignoreKeywords.some(k => line.includes(k))) continue;
          
          const idx = line.indexOf('=');
          const rawKey = line.substring(0, idx).trim();
          const rawVal = line.substring(idx + 1).trim();
          
          // Clean up array/string formatting
          let cleanVal = rawVal.replace(/^["'(]+|["')]+$/g, '').trim();
          if (rawVal.startsWith('(')) {
            const items = rawVal
              .substring(1, rawVal.length - 1)
              .split(',')
              .map(i => i.trim().replace(/^["']|["']$/g, '').trim())
              .filter(Boolean);
            cleanVal = items.join(', ');
          }
          
          if (cleanVal && cleanVal.toLowerCase() !== 'null') {
            mdlsTags[rawKey] = cleanVal;
          }
        }
      } catch (e) {
        console.error('[video:probe] mdls extraction failed:', e.message);
      }
    }

    // FPS resolution
    let fps = null;
    const fpsStr = videoStream?.r_frame_rate || videoStream?.avg_frame_rate;
    if (fpsStr && fpsStr.includes('/')) {
      const [num, den] = fpsStr.split('/').map(Number);
      if (den > 0) fps = Math.round((num / den) * 100) / 100;
    }

    // File size
    let fileSizeBytes = null;
    try { fileSizeBytes = fs.statSync(videoFilePath).size; } catch (_) {}

    // --- Camera Make ---
    // Apple QuickTime, Android (Meta/Samsung/etc), GoPro, DJI, generic
    const cameraMake = pick(
      'com.apple.quicktime.make',           // iPhone / Apple devices
      'make', 'Make',                        // generic EXIF-style
      'com.android.manufacturer',            // Android (Meta Ray-Ban, Samsung, etc.)
      'android.manufacturer',
      'artist',                              // some encoders write manufacturer here
      'com.meta.manufacturer',               // Meta-specific
    ) || mdlsTags['kMDItemAcquisitionMake'] || null;

    // --- Camera Model ---
    const cameraModel = pick(
      'com.apple.quicktime.model',           // iPhone
      'model', 'Model',
      'com.android.model',                   // Android generic
      'android.model',
      'com.meta.model',
      'com.gopro.model',
      'device_model',
    ) || mdlsTags['kMDItemAcquisitionModel'] || null;

    // If model is still null, try to infer from software/encoder string
    let resolvedModel = cameraModel;
    if (!resolvedModel) {
      const enc = pick('encoder', 'software', 'com.apple.quicktime.software', 'com.android.version');
      if (enc && /meta|ray.ban|quest|facebook/i.test(enc)) resolvedModel = 'Meta Glasses';
      else if (enc && /gopro/i.test(enc)) resolvedModel = 'GoPro';
      else if (enc && /dji/i.test(enc)) resolvedModel = 'DJI';
    }

    // --- Record Date ---
    const recordDate = pick(
      'com.apple.quicktime.creationdate',
      'creation_time',                       // standard ffprobe
      'date', 'Date',
      'com.android.version',                 // sometimes used; skip if it looks like a version number
      'media_create_time',
    ) || mdlsTags['kMDItemContentCreationDate'] || null;
    // Filter out obvious non-dates like "10" (Android OS version number)
    const cleanDate = recordDate && /\d{4}/.test(recordDate) ? recordDate : null;

    // --- Software ---
    const software = pick(
      'com.apple.quicktime.software',
      'software', 'Software',
      'encoder', 'Encoder',
      'com.android.version',
    ) || null;

    // --- Location ---
    let location = pick(
      'com.apple.quicktime.location.ISO6709',
      'location', 'Location',
      'com.android.capture.fps',             // not location but nearby tag
    ) || null;
    if (!location && mdlsTags['kMDItemLatitude'] && mdlsTags['kMDItemLongitude']) {
      location = `${parseFloat(mdlsTags['kMDItemLatitude']).toFixed(6)}, ${parseFloat(mdlsTags['kMDItemLongitude']).toFixed(6)}`;
    }

    // --- Lens Model ---
    const lensModel = mdlsTags['kMDItemLensModel'] || null;

    // --- Exposure Details ---
    const exposureTime = mdlsTags['kMDItemExposureTimeSeconds'] || null;
    const fNumber = mdlsTags['kMDItemFNumber'] ? `f/${mdlsTags['kMDItemFNumber']}` : null;
    const isoSpeed = mdlsTags['kMDItemISOSpeed'] || null;
    const focalLength = mdlsTags['kMDItemFocalLength'] ? `${mdlsTags['kMDItemFocalLength']} mm` : null;

    // Collect ALL raw tags for debugging / display
    const allTagsObj = { ...rawTagsObj };
    for (const [k, v] of Object.entries(mdlsTags)) {
      allTagsObj[`mdls:${k}`] = v;
    }
    const allTags = Object.entries(allTagsObj).map(([key, value]) => ({ key, value: String(value) }));

    const metadata = {
      width:         videoStream?.width || (mdlsTags['kMDItemPixelWidth'] ? parseInt(mdlsTags['kMDItemPixelWidth']) : null),
      height:        videoStream?.height || (mdlsTags['kMDItemPixelHeight'] ? parseInt(mdlsTags['kMDItemPixelHeight']) : null),
      fps,
      codec:         videoStream?.codec_name?.toUpperCase() || (mdlsTags['kMDItemCodecs'] ? String(mdlsTags['kMDItemCodecs']) : null),
      audioCodec:    audioStream?.codec_name?.toUpperCase() || null,
      duration:      parseFloat(fmt.duration) || (mdlsTags['kMDItemDurationSeconds'] ? parseFloat(mdlsTags['kMDItemDurationSeconds']) : null),
      fileSizeBytes,
      cameraMake,
      cameraModel:   resolvedModel,
      recordDate:    cleanDate,
      location,
      software,
      lensModel,
      exposureTime,
      fNumber,
      isoSpeed,
      focalLength,
      allTags,      // full dump for the UI to show "raw metadata" if desired
    };

    return { success: true, metadata };
  } catch (err) {
    console.error('[video:probe] failed:', err.message);
    return { success: false, error: err.message };
  }
});

// Open a file in Finder/Explorer (reveal in folder)
ipcMain.handle('file:reveal', async (event, filePath) => {
  const { shell } = require('electron');
  try {
    shell.showItemInFolder(filePath);
    return { success: true };
  } catch (err) {
    return { success: false, error: err.message };
  }
});

// Open a file in default system player
ipcMain.handle('file:play', async (event, filePath) => {
  const { shell } = require('electron');
  try {
    await shell.openPath(filePath);
    return { success: true };
  } catch (err) {
    return { success: false, error: err.message };
  }
});

// Get basic file stat (size, mtime)
ipcMain.handle('file:stat', async (event, filePath) => {
  try {
    if (!fs.existsSync(filePath)) return { success: false, error: 'Not found' };
    const s = fs.statSync(filePath);
    return { success: true, size: s.size, mtime: s.mtimeMs };
  } catch (err) {
    return { success: false, error: err.message };
  }
});

