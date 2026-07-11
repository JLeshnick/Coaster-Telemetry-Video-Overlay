const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
  checkFFmpeg: () => ipcRenderer.invoke('ffmpeg:check'),

  startExport: (options) => ipcRenderer.invoke('export:start', options),
  // invoke (not send) so the renderer can await each frame write and respect backpressure
  sendFrameChunk: (exportId, buffer) => ipcRenderer.invoke('export:frame', { exportId, buffer }),
  finishExport: (exportId) => ipcRenderer.send('export:finish', exportId),
  cancelExport: (exportId) => ipcRenderer.send('export:cancel', exportId),

  selectLocalVideo: () => ipcRenderer.invoke('dialog:select-video'),
  selectLocalCSV: () => ipcRenderer.invoke('dialog:select-csv'),
  checkFileExists: (filePath) => ipcRenderer.invoke('file:exists', filePath),
  readFile: (filePath) => ipcRenderer.invoke('file:read', filePath),
  saveProjectFile: (name, content, filePath, silent) => ipcRenderer.invoke('project:save', { name, content, filePath, silent }),
  loadProjectFile: () => ipcRenderer.invoke('project:load'),
  getSettings: () => ipcRenderer.invoke('settings:get'),
  setSettings: (settings) => ipcRenderer.invoke('settings:set', settings),
  selectDirectory: (title) => ipcRenderer.invoke('settings:select-dir', title),
  listProjects: () => ipcRenderer.invoke('projects:list'),
  openDirectory: (dirPath) => ipcRenderer.invoke('settings:open-dir', dirPath),
  readDirectoryCSVFiles: (dirPath) => ipcRenderer.invoke('settings:read-csv-dir', dirPath),
  deleteProjectFile: (filePath) => ipcRenderer.invoke('projects:delete', filePath),

  checkForUpdates: () => ipcRenderer.invoke('app:check-updates'),

  probeVideo: (filePath) => ipcRenderer.invoke('video:probe', filePath),
  revealFile: (filePath) => ipcRenderer.invoke('file:reveal', filePath),
  playFile:   (filePath) => ipcRenderer.invoke('file:play', filePath),
  statFile:   (filePath) => ipcRenderer.invoke('file:stat', filePath),

  onExportProgress: (callback) => {
    const listener = (event, data) => callback(data);
    ipcRenderer.on('export:progress', listener);
    return () => ipcRenderer.removeListener('export:progress', listener);
  },
  onExportDone: (callback) => {
    const listener = (event, data) => callback(data);
    ipcRenderer.on('export:done', listener);
    return () => ipcRenderer.removeListener('export:done', listener);
  },
  onExportError: (callback) => {
    const listener = (event, data) => callback(data);
    ipcRenderer.on('export:error', listener);
    return () => ipcRenderer.removeListener('export:error', listener);
  }
});
