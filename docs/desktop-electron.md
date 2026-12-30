# Steamivora desktop app (Electron)

One codebase, two targets:

- **Web** — GitHub Pages, base `/Steam-Lab/`, with the 2D/3D switch.
  Unchanged: `npm run build`.
- **Desktop** — Electron app named **Steamivora**, same renderer built
  with relative paths and **no 2D/3D chooser** (fixed workspace):
  `npm run build:desktop` (`VITE_BASE=./ VITE_DESKTOP=1`).

## What the desktop app does

- Opens with the approved transparent logo-reveal splash
  (`electron/splash.html` + `splash.webm`, 3 seconds), then shows the app.
- App icon is the Spark Bot face (`build/icon.png`, generated).
- **Auto-update:** `electron-updater` checks GitHub Releases of
  `abdo6565d/Steam-Lab` on launch (and every 4 hours), downloads new
  versions in the background, and offers restart-to-install; otherwise
  the update installs when the app closes.
- External links open in the system browser. Single-instance lock.

## Binary assets in the repo

The publishing path carries UTF-8 text only, so the splash video and the
icon are stored as base64 text in `electron/assets/*.b64`.
`npm run prepare:assets` materializes `electron/splash.webm` and
`build/icon.png` from them. Every desktop script runs it first.

## Build / release

- Local run: `npm run electron`
- Windows installer locally (on Windows): `npm run dist:win`
  → `release/Steamivora-Setup-<version>.exe`
- **Release flow (normal path):** bump `version` in `package.json`,
  push to `main`, then push a matching tag `v<version>`. The
  `desktop-release` GitHub Actions workflow builds the installer on
  Windows and publishes it (plus `latest.yml` for auto-update) to
  GitHub Releases. Users download `Steamivora-Setup-<version>.exe`
  from the Releases page and run it; later versions arrive by
  auto-update. A manual `workflow_dispatch` run builds the installer
  as a downloadable Actions artifact without publishing a release.

Note: the installer is not code-signed, so Windows SmartScreen may show
"Windows protected your PC" on first run — choose **More info → Run
anyway**. Code signing needs a paid certificate and can be added later.
