/**
 * DFPlayer Mini "SD card" sounds.
 * Default example tracks ship with the site in public/sounds/ (0001.mp3,
 * 0002.mp3). Tracks a student uploads stay in THEIR browser (IndexedDB) —
 * they are never uploaded to GitHub or any server.
 */
export interface DfSound {
  track: number; // 1-based, displayed as 0001.mp3
  name: string;
  source: 'default' | 'uploaded';
  size?: number;
}

export const DEFAULT_DF_SOUNDS: DfSound[] = [
  { track: 1, name: '0001.mp3 — example beep melody', source: 'default' },
  { track: 2, name: '0002.mp3 — example chime', source: 'default' },
];

const DB_NAME = 'steam-lab-dfplayer';
const STORE = 'sounds';

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      if (!req.result.objectStoreNames.contains(STORE)) req.result.createObjectStore(STORE, { keyPath: 'track' });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function tx<T>(mode: IDBTransactionMode, fn: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await openDb();
  return new Promise<T>((resolve, reject) => {
    const request = fn(db.transaction(STORE, mode).objectStore(STORE));
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export async function listUploadedSounds(): Promise<DfSound[]> {
  try {
    const rows = await tx<any[]>('readonly', (s) => s.getAll());
    return rows
      .map((r) => ({ track: r.track, name: r.name, source: 'uploaded' as const, size: r.blob?.size }))
      .sort((a, b) => a.track - b.track);
  } catch {
    return [];
  }
}

export async function addUploadedSound(file: File): Promise<DfSound> {
  const existing = await listUploadedSounds();
  const used = new Set([...DEFAULT_DF_SOUNDS.map((d) => d.track), ...existing.map((e) => e.track)]);
  let track = 1;
  while (used.has(track)) track++;
  const name = `${String(track).padStart(4, '0')}.mp3 — ${file.name}`;
  await tx('readwrite', (s) => s.put({ track, name, blob: file }));
  return { track, name, source: 'uploaded', size: file.size };
}

export async function deleteUploadedSound(track: number): Promise<void> {
  await tx('readwrite', (s) => s.delete(track));
}

/** Object URL / site URL for a track, or null if the track does not exist. */
export async function dfSoundUrl(track: number): Promise<string | null> {
  if (DEFAULT_DF_SOUNDS.some((d) => d.track === track)) {
    return `${(import.meta as any).env?.BASE_URL || '/'}sounds/${String(track).padStart(4, '0')}.mp3`;
  }
  try {
    const row = await tx<any>('readonly', (s) => s.get(track));
    if (row?.blob) return URL.createObjectURL(row.blob);
  } catch { /* fall through */ }
  return null;
}
