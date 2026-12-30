// Binary assets (splash video, app icon) are stored in the repo as base64
// text under electron/assets/ because the publishing path only carries
// UTF-8 files. This script materializes the real binaries before running
// or packaging Electron. It is idempotent and safe to run repeatedly.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function materialize(b64Rel, outRel) {
  const b64 = readFileSync(path.join(root, b64Rel), 'utf8');
  const out = path.join(root, outRel);
  mkdirSync(path.dirname(out), { recursive: true });
  writeFileSync(out, Buffer.from(b64, 'base64'));
  console.log('prepared', outRel);
}

materialize('electron/assets/splash.webm.b64', 'electron/splash.webm');
materialize('electron/assets/icon.png.b64', 'build/icon.png');
