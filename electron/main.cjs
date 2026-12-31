// Steamivora desktop (Electron) main process.
// Same codebase as the web build: the renderer is the Vite bundle built
// with VITE_BASE=./ VITE_DESKTOP=1 (relative paths, no 2D/3D switch).
const { app, BrowserWindow, dialog, shell, ipcMain, screen } = require('electron');
const os = require('os');
const path = require('path');
const fs = require('fs');
const { pingDevice, startHeartbeat } = require('./device-stats.cjs');

const SPLASH_MS = 3300; // approved transparent reveal animation is 3s
let mainWindow = null;
let splashWindow = null;
// Set by setupAutoUpdate(); lets a re-launch / window focus re-check for
// updates instead of waiting for the next 4-hour interval.
let checkForUpdatesNow = null;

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
      // Keep rendering at the display's real refresh rate.
      backgroundThrottling: false,
    },
  });
  mainWindow.loadFile(path.join(__dirname, '..', 'dist', 'index.html'));
  // External links (http/https) open in the system browser, not the app.
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });
  // Coming back to the app window is a natural moment to re-check for an
  // update (throttled inside checkForUpdatesNow).
  mainWindow.on('focus', () => { if (checkForUpdatesNow) checkForUpdatesNow('focus'); });
  mainWindow.on('closed', () => { mainWindow = null; });
}

// Small append-only log so update problems are diagnosable on the user's
// machine (%APPDATA%/Steamivora/update.log) instead of failing silently.
function logUpdate(message) {
  const line = `${new Date().toISOString()} ${message}\n`;
  console.log('[update]', message);
  try {
    fs.appendFileSync(path.join(app.getPath('userData'), 'update.log'), line);
  } catch (_) { /* logging must never break the app */ }
}

// The prompt must never appear behind the splash or a hidden/minimized
// main window: wait until the main window is actually visible, then bring
// it to the front before showing the dialog.
async function showUpdateDialog(options) {
  for (let i = 0; i < 50 && (!mainWindow || !mainWindow.isVisible()); i++) {
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
  if (mainWindow && !mainWindow.isDestroyed()) {
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.show();
    mainWindow.focus();
    return dialog.showMessageBox(mainWindow, options);
  }
  return dialog.showMessageBox(options);
}

function setupAutoUpdate() {
  if (!app.isPackaged) return; // updates only make sense for installed builds
  try {
    const { autoUpdater } = require('electron-updater');
    // Never download or install without asking the user first.
    autoUpdater.autoDownload = false;
    autoUpdater.autoInstallOnAppQuit = false;
    let promptedVersion = null;
    let lastCheckAt = 0;
    let checkInFlight = false;

    const check = (reason) => {
      const now = Date.now();
      // Throttle: focus events fire often; a re-launch click should still
      // get a fresh check quickly, so keep the window short.
      if (checkInFlight || now - lastCheckAt < 15000) return;
      lastCheckAt = now;
      checkInFlight = true;
      logUpdate(`checking for updates (${reason}), current version ${app.getVersion()}`);
      autoUpdater.checkForUpdates()
        .catch((e) => logUpdate(`update check failed: ${e && e.message}`))
        .finally(() => { checkInFlight = false; });
    };
    checkForUpdatesNow = check;

    autoUpdater.on('update-available', async (info) => {
      logUpdate(`update available: ${info.version}`);
      if (promptedVersion === info.version) return;
      promptedVersion = info.version;
      const { response } = await showUpdateDialog({
        type: 'question',
        title: 'Steamivora update',
        message: `في update جديد نزل (Steamivora ${info.version})، تحب نعمل update ولا لأ؟`,
        detail: 'لو وافقت هننزّل التحديث في الخلفية، ومش هيتثبّت غير لما تأكّد إعادة التشغيل.',
        buttons: ['أيوة، اعمل update', 'لأ، مش دلوقتي'],
        defaultId: 0,
        cancelId: 1,
      });
      if (response === 0) {
        logUpdate(`user accepted update ${info.version}, downloading`);
        autoUpdater.downloadUpdate().catch((e) => logUpdate(`update download failed: ${e && e.message}`));
      } else {
        logUpdate(`user postponed update ${info.version}`);
      }
    });
    autoUpdater.on('update-not-available', (info) => {
      logUpdate(`no update available (latest is ${info && info.version})`);
    });
    autoUpdater.on('update-downloaded', async (info) => {
      logUpdate(`update downloaded: ${info.version}`);
      const { response } = await showUpdateDialog({
        type: 'info',
        title: 'Steamivora update ready',
        message: `تم تنزيل Steamivora ${info.version}.`,
        detail: 'لو ضغطت إعادة التشغيل، التحديث هيتثبّت في الخلفية من غير أي نوافذ، في نفس مكان التثبيت الحالي، والبرنامج الجديد هيفتح لوحده أول ما يخلص. أو كمّل شغل وثبّته بعدين — مش هيتثبّت لوحده.',
        buttons: ['إعادة التشغيل والتحديث', 'بعدين'],
        defaultId: 0,
        cancelId: 1,
      });
      if (response === 0) {
        // Silent install in the background: isSilent=true runs the NSIS
        // setup with /S (no wizard, no folder prompt — NSIS reuses the
        // recorded installation directory, i.e. the same partition/folder
        // the app already lives in), and isForceRunAfter=true relaunches
        // the updated app as soon as the install finishes.
        logUpdate(`user confirmed restart, silent-installing ${info.version} in place and relaunching`);
        autoUpdater.quitAndInstall(true, true);
      }
    });
    autoUpdater.on('error', (err) => logUpdate(`auto-update error: ${err && err.message}`));
    // Check GitHub Releases on launch. The first check runs in parallel
    // with the splash; the prompt itself waits for the main window.
    // Retry shortly after launch too: a release published moments before
    // launch (or a transient network failure) must not mean "no prompt
    // until the 4-hour interval".
    check('launch');
    setTimeout(() => { if (!promptedVersion) check('launch-retry-30s'); }, 30 * 1000);
    setTimeout(() => { if (!promptedVersion) check('launch-retry-2m'); }, 2 * 60 * 1000);
    setInterval(() => check('interval-4h'), 4 * 60 * 60 * 1000);
  } catch (err) {
    logUpdate(`auto-update unavailable: ${err && err.message}`);
  }
}

// Real device capabilities for the Settings panel. Everything here is
// read from the actual machine; anything unavailable is reported as
// null so the UI can say so instead of showing an invented number.
// Hardware acceleration stays enabled (Electron default, never disabled
// here) so rendering uses the GPU at the display's real refresh rate.
ipcMain.handle('steamivora:device-info', async () => {
  const cpus = os.cpus() || [];
  let gpu = null;
  try {
    const info = await app.getGPUInfo('basic');
    const dev = (info && info.gpuDevice && info.gpuDevice[0]) || null;
    if (dev) gpu = dev.deviceString || dev.driverVendor || null;
  } catch (_) { gpu = null; }
  let display = null;
  try {
    const d = screen.getPrimaryDisplay();
    display = {
      width: d.size.width, height: d.size.height,
      scaleFactor: d.scaleFactor,
      refreshHz: typeof d.displayFrequency === 'number' && d.displayFrequency > 0
        ? Math.round(d.displayFrequency) : null,
    };
  } catch (_) { display = null; }
  return {
    cpuModel: cpus[0] ? cpus[0].model.trim() : null,
    cpuCores: cpus.length || null,
    totalRamGb: Math.round((os.totalmem() / 1073741824) * 10) / 10,
    freeRamGb: Math.round((os.freemem() / 1073741824) * 10) / 10,
    gpu,
    display,
    hardwareAcceleration: typeof app.isHardwareAccelerationEnabled === 'function'
      ? app.isHardwareAccelerationEnabled() : null,
    platform: process.platform,
    arch: process.arch,
  };
});

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.show();
      mainWindow.focus();
    }
    // The app was already running (possibly since before a new release
    // was published): clicking the icon again must re-check for updates,
    // not just focus the old window.
    if (checkForUpdatesNow) checkForUpdatesNow('second-instance');
  });

  app.whenReady().then(() => {
    // Silent host-only install/active counter; nothing is shown to users.
    if (app.isPackaged) {
      const statsOpts = { userDataDir: app.getPath('userData'), appVersion: app.getVersion() };
      void pingDevice(statsOpts);
      // Silent 5-minute heartbeat while running, so the host-only admin
      // stats can show who is actively using the app right now.
      startHeartbeat(statsOpts);
    }
    createSplash();
    createMain();
    setupAutoUpdate();
    const started = Date.now();
    mainWindow.once('ready-to-show', () => {
      const wait = Math.max(0, SPLASH_MS - (Date.now() - started));
      setTimeout(() => {
        if (splashWindow && !splashWindow.isDestroyed()) splashWindow.close();
        splashWindow = null;
        if (mainWindow) { mainWindow.show(); mainWindow.focus(); }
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
