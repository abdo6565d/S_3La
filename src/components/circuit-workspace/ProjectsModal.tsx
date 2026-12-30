import React, { useCallback, useEffect, useState } from 'react';
import { FolderOpen, Save, Search, Trash2, X, CopyPlus, Clock } from 'lucide-react';
import { cn } from '../../lib/utils';
import type { ProjectRecord, ProjectStore } from '../../lib/projectStore';

/**
 * Saved-projects library: save the current canvas under a name,
 * search saved projects by name, reopen one (components + wires +
 * every board's sketch come back), or delete it.
 *
 * All persistence goes through the ProjectStore interface
 * (lib/projectStore.ts) — localStorage today, the student's
 * Supabase account later, with no change to this UI.
 */
interface ProjectsModalProps {
  isOpen: boolean;
  onClose: () => void;
  store: ProjectStore;
  /** Title of the project currently on the canvas. */
  currentTitle: string;
  /** Id of the saved project currently open, if any. */
  currentProjectId: string | null;
  /** Save the current canvas; asCopy forces a brand-new project. */
  onSaveProject: (name: string, asCopy: boolean) => Promise<ProjectRecord>;
  /** Load a saved project onto the canvas. */
  onOpenProject: (record: ProjectRecord) => void;
  /** Notified after a delete so the workspace can forget a deleted open project. */
  onProjectDeleted?: (id: string) => void;
}

function formatModified(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString(undefined, {
    year: 'numeric', month: 'short', day: 'numeric',
    hour: '2-digit', minute: '2-digit',
  });
}

export const ProjectsModal: React.FC<ProjectsModalProps> = ({
  isOpen, onClose, store, currentTitle, currentProjectId, onSaveProject, onOpenProject, onProjectDeleted,
}) => {
  const [projects, setProjects] = useState<ProjectRecord[]>([]);
  const [query, setQuery] = useState('');
  const [saveName, setSaveName] = useState(currentTitle);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const refresh = useCallback(async (q: string) => {
    setLoading(true);
    try {
      setProjects(await store.search(q));
      setError('');
    } catch (e: any) {
      setError(`Could not load projects: ${e?.message || e}`);
    } finally {
      setLoading(false);
    }
  }, [store]);

  useEffect(() => {
    if (!isOpen) return;
    setSaveName(currentTitle);
    setNotice('');
    setConfirmDeleteId(null);
    refresh(query);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const t = setTimeout(() => refresh(query), 180);
    return () => clearTimeout(t);
  }, [query, isOpen, refresh]);

  if (!isOpen) return null;

  const handleSave = async (asCopy: boolean) => {
    const name = saveName.trim();
    if (!name) {
      setError('Give the project a name first.');
      return;
    }
    setSaving(true);
    try {
      const record = await onSaveProject(name, asCopy);
      setNotice(asCopy || !currentProjectId
        ? `Saved “${record.name}” to your projects.`
        : `Updated “${record.name}”.`);
      setError('');
      await refresh(query);
    } catch (e: any) {
      setError(`Could not save: ${e?.message || e}`);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (record: ProjectRecord) => {
    try {
      await store.delete(record.id);
      onProjectDeleted?.(record.id);
      setConfirmDeleteId(null);
      setNotice(`Deleted “${record.name}”.`);
      await refresh(query);
    } catch (e: any) {
      setError(`Could not delete: ${e?.message || e}`);
    }
  };

  return (
    <div role="dialog" aria-modal="true" aria-label="Saved projects" className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={onClose}>
      <div className="bg-slate-900 border border-slate-700 rounded-2xl w-full max-w-lg max-h-[88vh] flex flex-col shadow-2xl"
        onClick={(e) => e.stopPropagation()}>
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-800">
          <h3 className="text-base font-bold text-white flex items-center gap-2">
            <FolderOpen className="w-5 h-5 text-[#ff5a00]" /> My Projects
          </h3>
          <button onClick={onClose} aria-label="Close projects"
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800">
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Save current canvas */}
        <div className="px-5 py-4 border-b border-slate-800 space-y-2">
          <label className="block text-xs font-semibold text-slate-300">
            Save the current circuit as
          </label>
          <div className="flex gap-2">
            <input
              type="text" value={saveName} aria-label="Project name"
              onChange={(e) => setSaveName(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter') handleSave(false); }}
              placeholder="Project name…"
              className="flex-1 min-w-0 bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-sky-500"
            />
            <button onClick={() => handleSave(false)} disabled={saving}
              className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#ff5a00] hover:bg-[#ff6d1f] disabled:opacity-50 text-white text-xs font-bold">
              <Save className="w-3.5 h-3.5" />
              {currentProjectId ? 'Save / Update' : 'Save'}
            </button>
            {currentProjectId && (
              <button aria-label="Save as a new separate project" onClick={() => handleSave(true)} disabled={saving}
                title="Save as a new separate project"
                className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-50 text-slate-200 text-xs font-bold">
                <CopyPlus className="w-3.5 h-3.5" /> Save as copy
              </button>
            )}
          </div>
          <p className="text-[11px] text-slate-500">
            Components, wires and every Arduino sketch are saved together.
          </p>
          {notice && <p className="text-xs font-semibold text-emerald-400">{notice}</p>}
          {error && <p className="text-xs font-semibold text-red-400">{error}</p>}
        </div>

        {/* Search */}
        <div className="px-5 pt-4">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text" value={query} aria-label="Search projects by name"
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search projects by name…"
              className="w-full bg-slate-950 border border-slate-700 rounded-lg pl-9 pr-3 py-2 text-sm text-white focus:outline-none focus:border-sky-500"
            />
          </div>
        </div>

        {/* List */}
        <div className="px-5 py-4 overflow-y-auto space-y-2">
          {loading && <p className="text-xs text-slate-400">Loading projects…</p>}
          {!loading && projects.length === 0 && (
            <p className="text-sm text-slate-400 text-center py-6">
              {query.trim()
                ? `No project matches “${query.trim()}”.`
                : 'No saved projects yet — name this circuit above and press Save.'}
            </p>
          )}
          {projects.map((record) => {
            const isCurrent = record.id === currentProjectId;
            const sketchCount = Object.keys(record.data.sketches || {}).length;
            return (
              <div key={record.id}
                className={cn('flex items-center gap-3 rounded-xl border px-3.5 py-3',
                  isCurrent ? 'border-[#ff5a00]/60 bg-[#ff5a00]/5' : 'border-slate-800 bg-slate-950/60')}>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-bold text-white truncate">{record.name}</span>
                    {isCurrent && (
                      <span className="text-[9px] font-black uppercase tracking-wide bg-[#ff5a00] text-white px-1.5 py-0.5 rounded">
                        Open now
                      </span>
                    )}
                  </div>
                  <div className="text-[11px] text-slate-400 flex items-center gap-1 mt-0.5">
                    <Clock className="w-3 h-3" />
                    Last modified {formatModified(record.updatedAt)}
                    <span className="text-slate-600">·</span>
                    {record.data.components.length} components
                    <span className="text-slate-600">·</span>
                    {record.data.wires.length} wires
                    {sketchCount > 1 && <><span className="text-slate-600">·</span>{sketchCount} sketches</>}
                  </div>
                </div>
                <button
                  onClick={() => { onOpenProject(record); onClose(); }}
                  className="px-3 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold shrink-0">
                  Open
                </button>
                {confirmDeleteId === record.id ? (
                  <button onClick={() => handleDelete(record)}
                    className="px-2.5 py-1.5 rounded-lg bg-red-600 hover:bg-red-500 text-white text-xs font-bold shrink-0">
                    Delete?
                  </button>
                ) : (
                  <button onClick={() => setConfirmDeleteId(record.id)}
                    aria-label={`Delete ${record.name}`} title="Delete project"
                    className="p-1.5 rounded-lg text-slate-500 hover:text-red-400 hover:bg-slate-800 shrink-0">
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
