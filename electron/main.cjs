// Steamivora desktop (Electron) main process.
// Same codebase as the web build: the renderer is the Vite bundle built
// with VITE_BASE=./ VITE_DESKTOP=1 (relative paths, no 2D/3D switch).
const { app, BrowserWindow, shell, ipcMain, screen } = require('electron');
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
      // backgroundThrottling stays at its default (true): disabling it
      // kept the renderer painting at full rate even when occluded or
      // behind the splash, wasting CPU. Foreground rendering already
      // runs at the display's real refresh rate with GPU acceleration.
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

// --- In-app update card + trial channel ---------------------------------
// The update prompt is our own Steamivora card in the renderer (slides in
// from the right, English), not a Windows dialog. "Later" only hides it:
// it comes back on the next launch and on periodic checks until the user
// actually updates. Nothing downloads or installs without their press.
//
// Trial channel: pre-releases on GitHub reach ONLY a machine with trial
// mode switched on locally (the admin's own PC). Everyone else stays on
// the stable channel (allowPrerelease = false). Trial mode is on when
// either the STEAMIVORA_TRIAL=1 environment variable is set, or an empty
// file named "trial-mode.txt" exists in the app's userData folder
// (%APPDATA%/Steamivora/trial-mode.txt on Windows). A build whose own
// version is a pre-release (e.g. 1.0.5-beta.1) also stays on the trial
// channel so it can keep receiving trial builds. See
// docs/desktop-electron.md ("Trial releases") for the full workflow.
function isTrialMode() {
  if (process.env.STEAMIVORA_TRIAL === '1') return true;
  if (app.getVersion().includes('-')) return true;
  try {
    return fs.existsSync(path.join(app.getPath('userData'), 'trial-mode.txt'));
  } catch (_) { return false; }
}

// Latest update event waiting for the renderer. The card component tells
// us when it has mounted ('steamivora:update-ready'); until then events
// are buffered here so a launch-time check is never lost behind the splash.
let pendingUpdateEvent = null;
let rendererUpdateReady = false;
function sendUpdateEvent(payload) {
  pendingUpdateEvent = payload;
  if (rendererUpdateReady && mainWindow && !mainWindow.isDestroyed()) {
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.show();
    mainWindow.webContents.send('steamivora:update-event', payload);
  }
}
ipcMain.on('steamivora:update-ready', () => {
  rendererUpdateReady = true;
  if (pendingUpdateEvent && mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('steamivora:update-event', pendingUpdateEvent);
  }
});

function releaseNotesText(info) {
  let notes = info && info.releaseNotes;
  if (Array.isArray(notes)) notes = notes.map((n) => (n && n.note) || '').join(' ');
  if (typeof notes !== 'string') return '';
  return notes.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 220);
}

function setupAutoUpdate() {
  // Dev-only simulation so the card can be exercised/photographed without
  // publishing a release: STEAMIVORA_SIMULATE_UPDATE=1.0.5 electron .
  const simulateVersion = process.env.STEAMIVORA_SIMULATE_UPDATE;
  if (simulateVersion) {
    logUpdate(`simulating update ${simulateVersion} (dev only)`);
    sendUpdateEvent({ type: 'available', version: simulateVersion, notes: 'wheel zoom & drag-to-pan, a bigger logo, cleaner component library, and a clearer Logic Analyzer.' });
    ipcMain.on('steamivora:update-action', (_e, action) => {
      if (action === 'download') {
        let percent = 0;
        const timer = setInterval(() => {
          percent += 20;
          if (percent >= 100) {
            clearInterval(timer);
            sendUpdateEvent({ type: 'downloaded', version: simulateVersion });
          } else {
            sendUpdateEvent({ type: 'downloading', version: simulateVersion, percent });
          }
        }, 400);
      } else if (action === 'dismiss') {
        pendingUpdateEvent = null;
        logUpdate('simulated update dismissed (Later)');
      } else if (action === 'install') {
        logUpdate('simulated install pressed (no-op in simulation)');
      }
    });
    return;
  }
  if (!app.isPackaged) return; // updates only make sense for installed builds
  try {
    const { autoUpdater } = require('electron-updater');
    // Never download or install without asking the user first.
    autoUpdater.autoDownload = false;
    autoUpdater.autoInstallOnAppQuit = false;
    // Stable channel for everyone; trial (pre-release) channel only on
    // the admin machine with trial mode switched on locally.
    autoUpdater.allowPrerelease = isTrialMode();
    autoUpdater.allowDowngrade = false;
    logUpdate(`update channel: ${autoUpdater.allowPrerelease ? 'trial (pre-releases)' : 'stable'}`);
    let availableInfo = null;   // update found, not yet downloaded
    let downloadedInfo = null;  // update downloaded, waiting for restart
    let dismissedVersion = null;
    let lastCheckAt = 0;
    let lastCheckReason = 'launch';
    let checkInFlight = false;

    const check = (reason) => {
      const now = Date.now();
      // Throttle: focus events fire often; a re-launch click should still
      // get a fresh check quickly, so keep the window short.
      if (checkInFlight || now - lastCheckAt < 15000) return;
      lastCheckAt = now;
      lastCheckReason = reason;
      checkInFlight = true;
      logUpdate(`checking for updates (${reason}), current version ${app.getVersion()}`);
      autoUpdater.checkForUpdates()
        .catch((e) => logUpdate(`update check failed: ${e && e.message}`))
        .finally(() => { checkInFlight = false; });
    };
    checkForUpdatesNow = check;

    autoUpdater.on('update-available', (info) => {
      logUpdate(`update available: ${info.version}`);
      availableInfo = info;
      // "Later" hides the card for this session's casual re-checks
      // (focus / second-instance), but the periodic check and the next
      // launch bring it back until the user updates.
      if (dismissedVersion === info.version && lastCheckReason !== 'interval-4h') return;
      dismissedVersion = null;
      sendUpdateEvent({ type: 'available', version: info.version, notes: releaseNotesText(info) });
    });
    autoUpdater.on('update-not-available', (info) => {
      logUpdate(`no update available (latest is ${info && info.version})`);
    });
    autoUpdater.on('download-progress', (progress) => {
      sendUpdateEvent({
        type: 'downloading',
        version: (availableInfo && availableInfo.version) || '',
        percent: progress && typeof progress.percent === 'number' ? progress.percent : 0,
      });
    });
    autoUpdater.on('update-downloaded', (info) => {
      logUpdate(`update downloaded: ${info.version}`);
      downloadedInfo = info;
      sendUpdateEvent({ type: 'downloaded', version: info.version });
    });
    autoUpdater.on('error', (err) => {
      logUpdate(`auto-update error: ${err && err.message}`);
      if (availableInfo && !downloadedInfo) {
        sendUpdateEvent({ type: 'error', message: String((err && err.message) || err) });
      }
    });

    ipcMain.on('steamivora:update-action', (_e, action) => {
      if (action === 'download' && availableInfo) {
        logUpdate(`user accepted update ${availableInfo.version}, downloading`);
        sendUpdateEvent({ type: 'downloading', version: availableInfo.version, percent: 0 });
        autoUpdater.downloadUpdate().catch((e) => logUpdate(`update download failed: ${e && e.message}`));
      } else if (action === 'install' && downloadedInfo) {
        // Silent install in the background: isSilent=true runs the NSIS
        // setup with /S (no wizard, no folder prompt — NSIS reuses the
        // recorded installation directory, i.e. the same partition/folder
        // the app already lives in), and isForceRunAfter=true relaunches
        // the updated app as soon as the install finishes.
        logUpdate(`user confirmed restart, silent-installing ${downloadedInfo.version} in place and relaunching`);
        autoUpdater.quitAndInstall(true, true);
      } else if (action === 'dismiss') {
        const version = (downloadedInfo && downloadedInfo.version)
          || (availableInfo && availableInfo.version) || null;
        dismissedVersion = version;
        pendingUpdateEvent = null;
        logUpdate(`user postponed update ${version} (card returns next launch / periodic check)`);
      }
    });

    // Check GitHub Releases on launch. The first check runs in parallel
    // with the splash; the card itself waits for the renderer to mount.
    // Retry shortly after launch too: a release published moments before
    // launch (or a transient network failure) must not mean "no prompt
    // until the 4-hour interval".
    check('launch');
    setTimeout(() => { if (!availableInfo) check('launch-retry-30s'); }, 30 * 1000);
    setTimeout(() => { if (!availableInfo) check('launch-retry-2m'); }, 2 * 60 * 1000);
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
