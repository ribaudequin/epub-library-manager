const { app, BrowserWindow, ipcMain, dialog, Menu, shell } = require('electron');
const path = require('path');
const fsp = require('fs/promises');
const fs = require('fs');
const crypto = require('crypto');
const { scanLibrary, getMimeType, extractExcerpt } = require('./library');
const Themes = require('./renderer/themes');
const { loadState: loadStateFrom, saveState: saveStateTo, unlockSaves, isLocked, statePaths } = require('./state');
const {
  buildExportView,
  parseImport,
  mergeState,
  pruneImportBackups,
  importBackupName,
} = require('./transfer');

let mainWindow = null;
let fileWatcher = null;

if (process.env.TEST_USERDATA) {
  app.setPath('userData', process.env.TEST_USERDATA);
}

// Remove default Electron menu bar (File/Edit/View/Window/Help)
Menu.setApplicationMenu(null);

const STATUS_DEFAULT = 'nao_lido';
const VALID_STATUSES = ['lido', 'nao_lido', 'pendente'];
const VALID_SERIE_STATES = ['ongoing', 'completed', 'cancelled', 'hiatus'];
const SERIE_STATE_LABEL = {
  ongoing: 'Em andamento',
  completed: 'Completa',
  cancelled: 'Cancelada',
  hiatus: 'Hiatus',
};

// What the last load had to say about the file, handed to the renderer with the
// scan result. Null after a clean load, so nothing is shown and nothing travels.
let stateNotice = null;

async function loadState() {
  const userData = app.getPath('userData');
  const result = await loadStateFrom(userData);
  stateNotice = result.problem
    ? {
        recovered: result.recovered,
        problem: result.problem,
        // One path for the banner: the copy that was used, else the broken file
        // that is still on disk because it could not be moved aside.
        copyPath: result.copyPath || result.corruptPath || path.join(userData, 'biblioteca.json'),
      }
    : null;
  return result.state;
}

async function saveState(state) {
  await saveStateTo(app.getPath('userData'), state);
}

async function getCoverCacheDir() {
  const dir = path.join(app.getPath('userData'), 'covers');
  await fsp.mkdir(dir, { recursive: true });
  return dir;
}

async function getRecursiveMtime(dirPath) {
  let max = 0;
  const now = Date.now();
  for (const e of await fsp.readdir(dirPath, { withFileTypes: true })) {
    try {
      const s = await fsp.stat(path.join(dirPath, e.name));
      // Ignorar timestamps inválidos ou futuros (ex: Year 2107 de arquivos corrompidos)
      if (s.mtimeMs > 0 && s.mtimeMs <= now && s.mtimeMs > max) max = s.mtimeMs;
      if (e.isDirectory()) {
        const sub = await getRecursiveMtime(path.join(dirPath, e.name));
        if (sub > max) max = sub;
      }
    } catch {}
  }
  return max;
}

function buildLibraryView(series, state) {
  return series.map((s) => {
    const sState = state.series[s.id] || {};
    const volumes = s.volumes.map((v) => ({
      id: v.id,
      name: v.name,
      title: v.title,
      coverSrc: v.coverSrc,
      filePath: v.filePath,
      status: sState[v.id] || STATUS_DEFAULT,
    }));
    const readCount = volumes.filter((v) => v.status === 'lido').length;
    return {
      id: s.id,
      name: s.name,
      path: s.path,
      volumeCount: volumes.length,
      readCount,
      cover: s.cover,
      author: s.author || null,
      authors: s.authors || [],
      lastModified: s.lastModified || null,
      seriesState: sState.seriesState || 'ongoing',
      favorite: !!sState.favorite,
      volumes,
    };
  });
}

ipcMain.handle('dialog:select-library', async (_event, title) => {
  const result = await dialog.showOpenDialog(mainWindow, {
    properties: ['openDirectory'],
    title: title || 'Selecionar pasta raiz da biblioteca',
  });
  if (result.canceled || result.filePaths.length === 0) return null;
  const rootPath = result.filePaths[0];
  const state = await loadState();
  state.rootPath = rootPath;
  await saveState(state);
  return rootPath;
});

ipcMain.handle('library:scan', async (_event, rootPath) => {
  if (!rootPath) return { series: [], rootPath: null, problems: null, state: null };
  const state = await loadState();
  const coverCacheDir = await getCoverCacheDir();
  const win = BrowserWindow.fromWebContents(_event.sender);
  const sendProgress = (p) => {
    if (win && !win.isDestroyed()) {
      win.webContents.send('library:progress', p);
    }
  };
  const { series, problems } = await scanLibrary(rootPath, coverCacheDir, sendProgress);
  const response = {
    series: buildLibraryView(series, state),
    rootPath,
    problems,
    state: stateNotice,
  };
  // The notice is in this response, so the user is told before any save can
  // run. The lock exists only to stop a silent overwrite ahead of this point.
  unlockSaves(app.getPath('userData'));
  return response;
});

ipcMain.handle('library:mtime', async (_event, rootPath) => {
  if (!rootPath) return { rootMtime: 0, cacheKey: '' };
  try {
    const rootMtime = await getRecursiveMtime(rootPath);
    const cacheKey = 'biblioteca-cache-' + crypto.createHash('sha1').update(rootPath).digest('hex');
    return { rootMtime, cacheKey };
  } catch {
    return { rootMtime: 0, cacheKey: '' };
  }
});

ipcMain.handle('library:set-status', async (_event, { seriesId, volumeId, status }) => {
  if (!VALID_STATUSES.includes(status)) throw new Error('Status inválido');
  const state = await loadState();
  if (!state.series[seriesId]) state.series[seriesId] = {};
  state.series[seriesId][volumeId] = status;
  await saveState(state);
  return true;
});

ipcMain.handle('library:bulk-status', async (_event, { seriesId, updates }) => {
  const state = await loadState();
  if (!state.series[seriesId]) state.series[seriesId] = {};
  for (const { id, status } of updates) {
    if (VALID_STATUSES.includes(status)) {
      state.series[seriesId][id] = status;
    }
  }
  await saveState(state);
  return true;
});

ipcMain.handle('library:set-series-state', async (_event, { seriesId, seriesState }) => {
  if (!VALID_SERIE_STATES.includes(seriesState)) throw new Error('Estado de série inválido');
  const state = await loadState();
  if (!state.series[seriesId]) state.series[seriesId] = {};
  state.series[seriesId].seriesState = seriesState;
  await saveState(state);
  return true;
});

ipcMain.handle('library:set-favorite', async (_event, { seriesId, favorite }) => {
  const state = await loadState();
  if (!state.series[seriesId]) state.series[seriesId] = {};
  state.series[seriesId].favorite = !!favorite;
  await saveState(state);
  return true;
});

ipcMain.handle('library:get-root', async () => {
  const state = await loadState();
  const response = { rootPath: state.rootPath || null, state: stateNotice };
  // A cached start renders from localStorage and never calls library:scan, so
  // this response is the only place the notice reaches the renderer. The
  // unlock must happen here too, or the directory stays read-only for the whole
  // session and every status change fails.
  unlockSaves(app.getPath('userData'));
  return response;
});

// Export and import of the reading data. `series` is the renderer's list: it is
// in memory and current, and a rescan for it would cost seconds. Both gate on
// isLocked, not on the banner's stateNotice: that message is rewritten by every
// load, so an export could read the empty state of an unreadable file and report
// a valid empty file as success.
ipcMain.handle('state:export', async (_event, { series }) => {
  if (isLocked(app.getPath('userData'))) return { error: 'locked' };

  const state = await loadState();
  const stamp = new Date().toISOString().slice(0, 10);
  const result = await dialog.showSaveDialog(mainWindow, {
    defaultPath: path.join(app.getPath('documents'), `epubshelf-state-${stamp}.json`),
    filters: [{ name: 'JSON', extensions: ['json'] }],
  });
  if (result.canceled || !result.filePath) return { canceled: true };

  const payload = buildExportView(series || [], state, { appVersion: APP_VERSION });
  try {
    await fsp.writeFile(result.filePath, JSON.stringify(payload, null, 2), 'utf8');
  } catch {
    return { error: 'write-failed' };
  }
  return { path: result.filePath };
});

ipcMain.handle('state:import', async (_event, { series }) => {
  const userData = app.getPath('userData');
  if (isLocked(userData)) return { error: 'locked' };

  const result = await dialog.showOpenDialog(mainWindow, {
    properties: ['openFile'],
    filters: [{ name: 'JSON', extensions: ['json'] }],
  });
  if (result.canceled || result.filePaths.length === 0) return { canceled: true };

  const parsed = await fsp
    .readFile(result.filePaths[0], 'utf8')
    .then(parseImport)
    .catch(() => ({ error: 'read-failed' }));
  if (parsed.error) return { error: parsed.error };

  const state = await loadState();
  const { state: next, stats, merged } = mergeState(state, parsed.payload, series || []);

  // One copy before the only operation that can change hundreds of entries at
  // once. The .bak is one generation deep and would be overwritten too. On a
  // fresh profile there is nothing to copy, and the panel must not claim a
  // backup that was never written.
  const backupName = importBackupName();
  let backupWritten = false;
  try {
    await fsp.copyFile(statePaths(userData).main, path.join(userData, backupName));
    backupWritten = true;
  } catch {}
  await pruneImportBackups(userData, 5);

  try {
    await saveState(next);
  } catch (error) {
    // saveState throws when the folder locked between the check above and here.
    return { error: error?.code === 'STATE_LOCKED' ? 'locked' : 'write-failed' };
  }
  return { stats, merged, backup: backupWritten ? backupName : null };
});

ipcMain.handle('library:excerpt', async (_event, filePath) => {
  try {
    return extractExcerpt(filePath);
  } catch {
    return null;
  }
});

ipcMain.handle('cover:read', async (_event, coverPath) => {
  try {
    const buf = await fsp.readFile(coverPath);
    const mime = getMimeType(buf) || 'image/jpeg';
    return `data:${mime};base64,${buf.toString('base64')}`;
  } catch {
    return null;
  }
});

ipcMain.handle('library:watch', async (_event, rootPath) => {
  if (fileWatcher) { fileWatcher.close(); fileWatcher = null; }
  if (!rootPath) return false;
  let debounceTimer = null;
  try {
    fileWatcher = fs.watch(rootPath, { recursive: true }, () => {
      clearTimeout(debounceTimer);
      debounceTimer = setTimeout(async () => {
        const win = BrowserWindow.fromWebContents(_event.sender);
        if (win && !win.isDestroyed()) {
          try {
            const rootMtime = await getRecursiveMtime(rootPath);
            win.webContents.send('library:changed', { rootMtime });
          } catch {}
        }
      }, 2000);
    });
    return true;
  } catch {
    return false;
  }
});

ipcMain.handle('library:unwatch', () => {
  if (fileWatcher) { fileWatcher.close(); fileWatcher = null; }
  return true;
});

ipcMain.handle('app:getLocale', () => {
  // Allow forced locale for testing via --lang flag (Electron native).
  // `forced` tells the renderer to ignore the stored preference: the flag is a
  // test override, and a saved language must not make the flag meaningless.
  const forcedLocale = process.argv.find(arg => arg.startsWith('--lang='))?.split('=')[1];
  if (forcedLocale) {
    const locale = forcedLocale.includes('-') ? forcedLocale : forcedLocale + '-' + forcedLocale.toUpperCase();
    const code = forcedLocale.split('-')[0].toLowerCase();
    return { locale, code, forced: true };
  }
  const locale = app.getLocale();
  const code = locale.split('-')[0].toLowerCase(); // 'pt', 'en', 'ja', ...
  return { locale, code, forced: false };
});

// app.getVersion() reports the Electron version when the app is started as
// `electron src/main.js`: the app path is then src/, which has no package.json.
// Read the project's own version so every launch mode — `electron .`, a plain
// `electron src/main.js`, a test run or the packaged asar — agrees. In the asar
// this resolves to app.asar/package.json, which electron-builder always ships.
const APP_VERSION = (() => {
  try {
    return require('../package.json').version;
  } catch {
    return app.getVersion();
  }
})();

ipcMain.handle('app:getVersion', () => APP_VERSION);

// The window paints this colour for the fraction of a second before the
// renderer applies its stylesheet, so it has to track the chosen theme or the
// launch flashes the wrong surface. The renderer calls this whenever the
// theme changes; the value is remembered for the next start.
ipcMain.on('theme:set-window-color', (_event, theme) => {
  launchTheme = Themes.normalizeTheme(theme);
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.setBackgroundColor(Themes.themeBg(launchTheme));
  }
});

ipcMain.handle('shell:openExternal', async (_event, url) => {
  await shell.openExternal(url);
});

// The background per theme lives in src/renderer/themes.js (each theme's bg,
// which must match --bg in styles.css). Deep is the default theme; any other
// theme is only known once the renderer has read its stored preference, which
// is after the window exists, so a light-mode session still starts dark.
let launchTheme = Themes.DEFAULT_THEME;

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1200,
    height: 800,
    title: 'EPUBShelf',
    // Deep, the Bandua dark surface. This is the window colour for the
    // fraction of a second before the renderer paints, so it must match
    // --bg or the launch flashes the old surface. It was still the Tokyo
    // Night #1e1e2e after the palette change. A light session starts dark
    // and corrects itself the moment the renderer reports its stored theme.
    backgroundColor: Themes.themeBg(launchTheme),
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
      offscreen: false,
    },
  });
  mainWindow.loadFile(path.join(__dirname, 'renderer', 'index.html'), {
    query: process.env.TEST_ROOT
      ? { root: process.env.TEST_ROOT }
      : undefined,
  });
}

app.disableHardwareAcceleration();
app.whenReady().then(() => {
  createWindow();
  if (process.env.TEST_SCREENSHOT) {
    const fs = require('fs');
    const out = process.env.TEST_SCREENSHOT;
    mainWindow.webContents.on('did-finish-load', async () => {
      await new Promise((r) => setTimeout(r, 2500));
      const img = await mainWindow.webContents.capturePage();
      fs.writeFileSync(out, img.toPNG());
      const dom = await mainWindow.webContents.executeJavaScript(`
        (async () => {
          const series = await window.api.scan('${process.env.TEST_ROOT.replace(/'/g, "\\'")}');
          const s = series.series[0];
          const firstVol = s.volumes[0];
          await window.api.setStatus(s.id, firstVol.id, 'lido');
          await window.api.setStatus(s.id, s.volumes[1].id, 'pendente');
          const after = await window.api.scan('${process.env.TEST_ROOT.replace(/'/g, "\\'")}');
          const res = after.series[0];
          return JSON.stringify({
            seriesCount: after.series.length,
            vols: res.volumes.map(v => v.status),
            readCount: res.readCount,
            secondSeriesReadCount: after.series[1].readCount,
          });
        })()
      `);
      console.log('DOM:', dom);
      console.log('screenshot salvo em', out);
      app.quit();
    });
  }
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
