const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('api', {
  selectLibrary: (title) => ipcRenderer.invoke('dialog:select-library', title),
  scan: (rootPath) => ipcRenderer.invoke('library:scan', rootPath),
  getMtime: (rootPath) => ipcRenderer.invoke('library:mtime', rootPath),
  setStatus: (seriesId, volumeId, status) =>
    ipcRenderer.invoke('library:set-status', { seriesId, volumeId, status }),
  bulkSetStatus: (seriesId, updates) =>
    ipcRenderer.invoke('library:bulk-status', { seriesId, updates }),
  setSeriesState: (seriesId, seriesState) =>
    ipcRenderer.invoke('library:set-series-state', { seriesId, seriesState }),
  setFavorite: (seriesId, favorite) =>
    ipcRenderer.invoke('library:set-favorite', { seriesId, favorite }),
  getRoot: () => ipcRenderer.invoke('library:get-root'),
  exportState: (series) => ipcRenderer.invoke('state:export', { series }),
  importState: (series) => ipcRenderer.invoke('state:import', { series }),
  getExcerpt: (filePath) => ipcRenderer.invoke('library:excerpt', filePath),
  readCover: (coverPath) => ipcRenderer.invoke('cover:read', coverPath),
  watchLibrary: (rootPath) => ipcRenderer.invoke('library:watch', rootPath),
  unwatchLibrary: () => ipcRenderer.invoke('library:unwatch'),
  getLocale: () => ipcRenderer.invoke('app:getLocale'),
  getVersion: () => ipcRenderer.invoke('app:getVersion'),
  setWindowTheme: (theme) => ipcRenderer.send('theme:set-window-color', theme),
  openExternal: (url) => ipcRenderer.invoke('shell:openExternal', url),
  onLibraryChanged: (callback) => {
    ipcRenderer.on('library:changed', (_event, data) => callback(data));
  },
  onProgress: (callback) => {
    ipcRenderer.on('library:progress', (_event, data) => callback(data));
  },
  onCoverLoaded: (callback) => {
    ipcRenderer.on('library:cover-loaded', (_event, coverPath) => callback(coverPath));
  },
});
