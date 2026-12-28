# Deployment Guide

STEAM Lab is a fully static site deployed **only** through GitHub:
code, build, and hosting all live in this repository.

## GitHub Pages (the deployment)

- Live URL: https://abdo6565d.github.io/Steam-Lab/
- Every push to `main` triggers `.github/workflows/static.yml`, which:
  1. installs dependencies (`npm ci`),
  2. builds the static site (`npm run build`, Vite `base: '/Steam-Lab/'`),
  3. publishes `dist/` to GitHub Pages with the official
     `configure-pages` / `upload-pages-artifact` / `deploy-pages` actions.
- Watch each deployment under the repository's **Actions** tab; the
  published URL appears in the `deploy` job and under
  **Settings → Pages**.

Pages source is **GitHub Actions** (Settings → Pages).

## No server, no external platform

There is no backend and no third-party hosting. Consequences by design:

- **AI features** call Gemini from the browser with the visitor's own
  API key (entered once, kept in `localStorage`). Without a key, the
  built-in self-processing engine answers instead. No API key is ever
  committed to the repository or baked into the build.
- **Share links** encode the whole project in the URL, so they need no
  database. Old server short links no longer resolve.
- Saved projects, settings, and accounts live in the visitor's browser
  (`localStorage`).
