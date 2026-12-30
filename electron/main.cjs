// Steamivora desktop (Electron) main process.
// Same codebase as the web build: the renderer is the Vite bundle built
// with VITE_BASE=./ VITE_DESKTOP=1 (relative paths, no 2D/3D switch).
const { app, BrowserWindow, dialog, shell } = require('electron');
const path = require('path');
const { pingDevice } = require('./device-stats.cjs');

const SPLASH_MS = 3300; // approved transparent reveal animation is 3s
let mainWindow = null;
let splashWindow = null;

function createSplash() {
  splashWindow = new BrowserWindow({
    width: 920,
    height: 520,
    frame: false,
    resizable: false,
    center: true,
    // Truly transparent: only the logo animation shows on the desktop,
    // no blue box behind it.
    transparent: true,
    backgroundColor: '#00000000',
    hasShadow: false,
    show: false,
    webPreferences: { contextIsolation: true, nodeIntegration: false },
  });
  splashWindow.loadFile(path.join(__dirname, 'splash.html'));
  splashWindow.once('ready-to-show', () => splashWindow.show());
}

function createMain() {
  mainWindow = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 960,
    minHeight: 600,
    title: 'Steamivora',
    backgroundColor: '#050f2d',
    autoHideMenuBar: true,
    show: false,
    icon: path.join(__dirname, '..', 'build', 'icon.png'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });
  mainWindow.loadFile(path.join(__dirname, '..', 'dist', 'index.html'));
  // External links (http/https) open in the system browser, not the app.
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });
  mainWindow.on('closed', () => { mainWindow = null; });
}

function setupAutoUpdate() {
  if (!app.isPackaged) return; // updates only make sense for installed builds
  try {
    const { autoUpdater } = require('electron-updater');
    // Never download or install without asking the user first.
    autoUpdater.autoDownload = false;
    autoUpdater.autoInstallOnAppQuit = false;
    let promptedVersion = null;
    autoUpdater.on('update-available', async (info) => {
      if (promptedVersion === info.version) return;
      promptedVersion = info.version;
      const { response } = await dialog.showMessageBox(mainWindow, {
        type: 'question',
        title: 'Steamivora update',
        message: `في update جديد نزل (Steamivora ${info.version})، تحب نعمل update ولا لأ؟`,
        detail: 'لو وافقت هننزّل التحديث في الخلفية، ومش هيتثبّت غير لما تأكّد إعادة التشغيل.',
        buttons: ['أيوة، اعمل update', 'لأ، مش دلوقتي'],
        defaultId: 0,
        cancelId: 1,
      });
      if (response === 0) {
        autoUpdater.downloadUpdate().catch((e) => console.error('Update download failed:', e && e.message));
      }
    });
    autoUpdater.on('update-downloaded', async (info) => {
      const { response } = await dialog.showMessageBox(mainWindow, {
        type: 'info',
        title: 'Steamivora update ready',
        message: `Steamivora ${info.version} has been downloaded.`,
        detail: 'Restart now to install the update, or keep working and install it later — it will not install on its own.',
        buttons: ['Restart now', 'Later'],
        defaultId: 0,
        cancelId: 1,
      });
      if (response === 0) autoUpdater.quitAndInstall();
    });
    autoUpdater.on('error', (err) => console.error('Auto-update error:', err && err.message));
    // Check GitHub Releases on launch, then every 4 hours while open.
    autoUpdater.checkForUpdates().catch((e) => console.error('Update check failed:', e && e.message));
    setInterval(() => autoUpdater.checkForUpdates().catch(() => {}), 4 * 60 * 60 * 1000);
  } catch (err) {
    console.error('Auto-update unavailable:', err && err.message);
  }
}

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });

  app.whenReady().then(() => {
    // Silent host-only install/active counter; nothing is shown to users.
    if (app.isPackaged) {
      void pingDevice({ userDataDir: app.getPath('userData'), appVersion: app.getVersion() });
    }
    createSplash();
    createMain();
    const started = Date.now();
    mainWindow.once('ready-to-show', () => {
      const wait = Math.max(0, SPLASH_MS - (Date.now() - started));
      setTimeout(() => {
        if (splashWindow && !splashWindow.isDestroyed()) splashWindow.close();
        splashWindow = null;
        if (mainWindow) { mainWindow.show(); mainWindow.focus(); }
        setupAutoUpdate();
      }, wait);
    });
    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) createMain();
    });
  });

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit();
  });
}
