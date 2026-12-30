// Silent host-only device counter: stable random id, minimal payload,
// failures never throw into the app.
import assert from 'node:assert';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { getOrCreateDeviceId, pingDevice } = require('../electron/device-stats.cjs');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'steamivora-device-'));
const id1 = getOrCreateDeviceId(dir);
const id2 = getOrCreateDeviceId(dir);
assert.match(id1, /^[0-9a-f-]{36}$/i);
assert.strictEqual(id1, id2, 'device id must stay stable across launches');

let seen = null;
const ok = await pingDevice({
  userDataDir: dir,
  appVersion: '1.0.1',
  fetchImpl: async (url, opts) => { seen = { url, opts }; return { ok: true }; },
});
assert.strictEqual(ok, true);
assert.ok(seen.url.endsWith('/rest/v1/rpc/steamivora_ping'));
const body = JSON.parse(seen.opts.body);
assert.deepStrictEqual(Object.keys(body).sort(), ['p_app_version', 'p_device_id']);
assert.strictEqual(body.p_device_id, id1);
assert.strictEqual(body.p_app_version, '1.0.1');

const offline = await pingDevice({
  userDataDir: dir,
  appVersion: '1.0.1',
  fetchImpl: async () => { throw new Error('offline'); },
});
assert.strictEqual(offline, false, 'offline ping must fail silently');

console.log('device-stats tests passed');
