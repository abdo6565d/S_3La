// Silent in-place update: after the user confirms the restart, the NSIS
// setup must run in the background (no wizard), install over the same
// folder, and relaunch the updated app. The two ask-first prompts stay.
import assert from 'node:assert';
import fs from 'node:fs';

const pkg = JSON.parse(fs.readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
const main = fs.readFileSync(new URL('../electron/main.cjs', import.meta.url), 'utf8');

// Ask-first behaviour is unchanged: no silent download, no install on quit.
assert.match(main, /autoUpdater\.autoDownload = false;/);
assert.match(main, /autoUpdater\.autoInstallOnAppQuit = false;/);

// The install step itself is silent and force-relaunches afterwards.
assert.match(main, /autoUpdater\.quitAndInstall\(true, true\);/);
assert.doesNotMatch(main, /autoUpdater\.quitAndInstall\(\);/);

// NSIS: assisted first install (user may pick folder/partition), per-user
// so the silent update needs no UAC, and run after finish. In silent mode
// NSIS reuses the recorded installation directory, so updates land in the
// same folder the app already lives in.
assert.strictEqual(pkg.build.nsis.oneClick, false);
assert.strictEqual(pkg.build.nsis.allowToChangeInstallationDirectory, true);
assert.strictEqual(pkg.build.nsis.perMachine, false);
assert.strictEqual(pkg.build.nsis.runAfterFinish, true);

console.log('silent-update: ok');
