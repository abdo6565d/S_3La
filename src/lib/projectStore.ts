/**
 * Saved-projects storage layer for the Circuit Workspace.
 *
 * The UI (ProjectsModal / CircuitWorkspace) only talks to the
 * `ProjectStore` interface below — never to localStorage directly.
 * Today the implementation is `LocalStorageProjectStore` (projects
 * live in this browser). When Steam-Lab moves into the Mindivora
 * site, a `SupabaseProjectStore` implementing the SAME interface
 * (one row per project, `owner_id` = the student's Supabase auth
 * user id, `data` as jsonb) replaces it and the UI does not change.
 * See docs/project-storage-supabase.md for the table + RLS plan.
 *
 * Every method is async on purpose: localStorage is synchronous,
 * but a network store is not, and the interface must not change
 * when the backend does.
 */

import type { CircuitWire, PlacedComponent } from '../types/circuitWorkspace';

/** Everything needed to reopen a project exactly as it was left. */
export interface ProjectData {
  /** Project title shown in the top bar. */
  title: string;
  components: PlacedComponent[];
  wires: CircuitWire[];
  /** One sketch per MCU component id (multi-Arduino projects). */
  sketches: Record<string, string>;
  /** First board's sketch, kept for older single-code readers. */
  userCode?: string;
}

export interface ProjectRecord {
  id: string;
  name: string;
  data: ProjectData;
  /** ISO timestamps. */
  createdAt: string;
  updatedAt: string;
  /**
   * Owner of the project. Undefined for local (this-browser)
   * projects; the Supabase store sets it to the student's
   * auth user id so projects follow the account.
   */
  ownerId?: string;
}

export interface SaveProjectInput {
  /** Omit to create a new project; pass an id to update that one. */
  id?: string;
  name: string;
  data: ProjectData;
  ownerId?: string;
}

export interface ProjectStore {
  /** All projects (optionally only one owner's), newest first. */
  list(ownerId?: string): Promise<ProjectRecord[]>;
  /** Projects whose name contains the query (case-insensitive). */
  search(query: string, ownerId?: string): Promise<ProjectRecord[]>;
  /** Create or update a project; returns the stored record. */
  save(input: SaveProjectInput): Promise<ProjectRecord>;
  /** One project by id, or null when it does not exist. */
  load(id: string): Promise<ProjectRecord | null>;
  /** Delete a project. Deleting a missing id is a no-op. */
  delete(id: string): Promise<void>;
}

export const PROJECTS_STORAGE_KEY = 'steam_lab_projects_v1';

/** The slice of the Web Storage API the local store needs (injectable for tests). */
export interface KeyValueStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

function browserStorage(): KeyValueStorage | null {
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null;
  } catch {
    return null; // storage blocked (private mode etc.) — fall back to memory
  }
}

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

function newProjectId(): string {
  const rand = Math.random().toString(36).slice(2, 10);
  return `proj-${Date.now().toString(36)}-${rand}`;
}

function isRecord(value: any): value is ProjectRecord {
  return Boolean(
    value && typeof value.id === 'string' && typeof value.name === 'string' &&
    value.data && Array.isArray(value.data.components) && Array.isArray(value.data.wires),
  );
}

/**
 * Phase 1 store: projects in localStorage under one key, as a JSON
 * array of ProjectRecord. The record shape is deliberately the same
 * shape the future Supabase row will carry (id / name / data /
 * created_at / updated_at / owner_id), so migration is a copy.
 */
export class LocalStorageProjectStore implements ProjectStore {
  private storage: KeyValueStorage | null;
  private memory: ProjectRecord[] | null = null;
  private key: string;
  private now: () => Date;

  constructor(options: { storage?: KeyValueStorage | null; key?: string; now?: () => Date } = {}) {
    this.storage = options.storage !== undefined ? options.storage : browserStorage();
    this.key = options.key || PROJECTS_STORAGE_KEY;
    this.now = options.now || (() => new Date());
  }

  private readAll(): ProjectRecord[] {
    if (!this.storage) return clone(this.memory || []);
    try {
      const raw = this.storage.getItem(this.key);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) return [];
      return parsed.filter(isRecord).map((r) => ({
        ...r,
        data: {
          title: r.data.title || r.name,
          components: r.data.components || [],
          wires: r.data.wires || [],
          sketches: r.data.sketches || {},
          userCode: r.data.userCode,
        },
        createdAt: r.createdAt || r.updatedAt || this.now().toISOString(),
        updatedAt: r.updatedAt || r.createdAt || this.now().toISOString(),
      }));
    } catch {
      return []; // corrupt storage must never break the workspace
    }
  }

  private writeAll(records: ProjectRecord[]): void {
    if (!this.storage) {
      this.memory = clone(records);
      return;
    }
    this.storage.setItem(this.key, JSON.stringify(records));
  }

  private sorted(records: ProjectRecord[]): ProjectRecord[] {
    return [...records].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }

  async list(ownerId?: string): Promise<ProjectRecord[]> {
    const all = this.readAll();
    return clone(this.sorted(ownerId ? all.filter((r) => r.ownerId === ownerId) : all));
  }

  async search(query: string, ownerId?: string): Promise<ProjectRecord[]> {
    const q = query.trim().toLowerCase();
    const all = await this.list(ownerId);
    if (!q) return all;
    return all.filter((r) => r.name.toLowerCase().includes(q));
  }

  async save(input: SaveProjectInput): Promise<ProjectRecord> {
    const name = input.name.trim() || 'Untitled Project';
    const records = this.readAll();
    const stamp = this.now().toISOString();
    const existingIndex = input.id ? records.findIndex((r) => r.id === input.id) : -1;
    let record: ProjectRecord;
    if (existingIndex >= 0) {
      const existing = records[existingIndex];
      record = {
        ...existing,
        name,
        data: clone({ ...input.data, title: input.data.title || name }),
        ownerId: input.ownerId ?? existing.ownerId,
        updatedAt: stamp,
      };
      records[existingIndex] = record;
    } else {
      record = {
        id: input.id || newProjectId(),
        name,
        data: clone({ ...input.data, title: input.data.title || name }),
        createdAt: stamp,
        updatedAt: stamp,
        ownerId: input.ownerId,
      };
      records.push(record);
    }
    this.writeAll(records);
    return clone(record);
  }

  async load(id: string): Promise<ProjectRecord | null> {
    const record = this.readAll().find((r) => r.id === id);
    return record ? clone(record) : null;
  }

  async delete(id: string): Promise<void> {
    this.writeAll(this.readAll().filter((r) => r.id !== id));
  }
}

/**
 * The store the UI uses. Swapping this one line for a
 * SupabaseProjectStore (same interface) is the whole migration.
 */
export const projectStore: ProjectStore = new LocalStorageProjectStore();
