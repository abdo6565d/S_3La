// Private, silent install/active-device counter for the host only.
// Nothing is shown in the app. On each launch of an installed build, and
// every 5 minutes while it stays open (heartbeat), we send
// only a random device id (generated once and kept in userData) and the app
// version to Supabase. No name, email, IP handling, or personal data here.
// The anon key is the public key already used by the Mindivora website;
// row-level security / RPC grants in supabase/steamivora-device-stats.sql
// allow this ping but reserve reading the numbers for the admin account.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const SUPABASE_URL = 'https://srqxrzgvryuclrhbvzxj.supabase.co';
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InNycXhyemd2cnl1Y2xyaGJ2enhqIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTgwMzM4ODMsImV4cCI6MjExMzYwOTg4M30.YBih1v92ChZoQicqt17B1N_gVMKGsQYt1K5P7nGEB-4';
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function getOrCreateDeviceId(userDataDir) {
  const file = path.join(userDataDir, 'device-id.txt');
  try {
    const existing = fs.readFileSync(file, 'utf8').trim();
    if (UUID_RE.test(existing)) return existing;
  } catch { /* first launch */ }
  const id = crypto.randomUUID();
  try {
    fs.mkdirSync(userDataDir, { recursive: true });
    fs.writeFileSync(file, id + '\n', 'utf8');
  } catch { /* counting must never block the app */ }
  return id;
}

async function sendPing(rpc, { userDataDir, appVersion, fetchImpl = fetch }) {
  try {
    const deviceId = getOrCreateDeviceId(userDataDir);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    try {
      await fetchImpl(`${SUPABASE_URL}/rest/v1/rpc/${rpc}`, {
        method: 'POST',
        headers: {
          apikey: SUPABASE_ANON_KEY,
          Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ p_device_id: deviceId, p_app_version: String(appVersion || '') }),
        signal: controller.signal,
      });
    } finally {
      clearTimeout(timer);
    }
    return true;
  } catch {
    return false; // silent: offline / table not created yet / any failure
  }
}

function pingDevice(opts) { return sendPing('steamivora_ping', opts); }
function heartbeatDevice(opts) { return sendPing('steamivora_heartbeat', opts); }

// While the installed app is running, quietly refresh last_seen every
// 5 minutes so the host can tell who is actively using it right now.
// Same minimal payload (random id + version), silent on failure.
// Returns a stop function. Timer is unref'd: it never keeps the app alive.
const HEARTBEAT_MS = 5 * 60 * 1000;
function startHeartbeat({ userDataDir, appVersion, fetchImpl = fetch, intervalMs = HEARTBEAT_MS, setIntervalImpl = setInterval, clearIntervalImpl = clearInterval }) {
  const timer = setIntervalImpl(() => {
    void heartbeatDevice({ userDataDir, appVersion, fetchImpl });
  }, intervalMs);
  if (timer && typeof timer.unref === 'function') timer.unref();
  return () => clearIntervalImpl(timer);
}

module.exports = { getOrCreateDeviceId, pingDevice, heartbeatDevice, startHeartbeat, HEARTBEAT_MS };
