# STEAM Lab

A high-tech lab tool for STEAM students and instructors to reduce bottlenecking with visual debugging, real-world context, and activity generation.

**Live site (GitHub Pages): https://abdo6565d.github.io/Steam-Lab/**

## Features
- **Custom Builder**: Design and debug your STEAM projects.
- **Context Engine**: Get real-world context and AI-powered insights.
- **Level-Up**: Generate activities and challenges to enhance learning.
- **Saved Projects**: Manage and reload your previous lab work.

## How it runs
STEAM Lab is a **fully static** Vite + React site. There is no server and
no external deployment platform: every push to `main` is built and
published to GitHub Pages by the workflow in
`.github/workflows/static.yml`, so code, build logs, and the live site
are all visible on GitHub.

- AI features (Context Engine / Level-Up in AI mode) call Gemini
  directly from the browser using **your own** Gemini API key, which
  you enter once and which is stored only in your browser
  (`localStorage`). Without a key, the built-in self-processing engine
  is used instead. Never commit an API key to this repository.
- Project share links are self-contained: the whole project is encoded
  in the link itself. Old server short links no longer resolve.

## Getting Started
1. Install dependencies: `npm install`
2. Run in development: `npm run dev`
3. Build the static site: `npm run build` (output in `dist/`)

## Documentation
- [Deployment Guide](docs/deployment.md)
