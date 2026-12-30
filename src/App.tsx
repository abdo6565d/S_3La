import React, { useState, useEffect } from 'react';
import { 
  Beaker, Settings, LayoutDashboard, HelpCircle, Menu, X, FolderOpen, Zap,
  Download, Upload, Check, FileDown, Sparkles, AlertCircle, QrCode, Share2,
  GraduationCap, Cpu, Shield, Box
} from 'lucide-react';
import CircuitWorkspace from './components/circuit-workspace/CircuitWorkspace';
import LineFollower3D from './components/LineFollower3D';
import WiringBridge from './components/WiringBridge';
import ContextEngine from './components/ContextEngine';
import ActivityGenerator from './components/ActivityGenerator';
import ShareProjectModal from './components/ShareProjectModal';
import { AdminAccountManager } from './components/admin/AdminAccountManager';
import { SignInModal } from './components/auth/SignInModal';
import { UserAccount } from './types/auth';
import { loadCurrentUser, saveCurrentUser } from './lib/authStore';
import { motion, AnimatePresence } from 'motion/react';
import { cn } from './lib/utils';
import { SavedProject } from './constants';
import { TimerProvider } from './context/TimerContext';
import FloatingTimer from './components/FloatingTimer';
import { fetchServerShare, deserializeProjectState } from './lib/shareProject';

const Logo = ({ className }: { className?: string }) => (
  <svg aria-hidden="true" focusable="false" viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
    <path d="M12 3L21 12L12 21L3 12L12 3Z" />
    <path d="M12 8L16 12L12 16L8 12L12 8Z" />
    <path d="M10 12h4" />
  </svg>
);


const ModeSwitch = ({ mode, onMode }: { mode: '2d' | '3d'; onMode: (m: '2d' | '3d') => void }) => (
  <div className="fixed top-3 left-1/2 -translate-x-1/2 z-[9999] flex bg-slate-900/95 border border-slate-700 rounded-full p-1 shadow-2xl" role="group" aria-label="2D or 3D lab">
    {(['2d', '3d'] as const).map((m) => (
      <button key={m} type="button" aria-pressed={mode === m} aria-label={m === '2d' ? '2D circuit workspace' : '3D lab'} onClick={() => onMode(m)}
        className={`px-5 py-1.5 rounded-full text-sm font-black tracking-wide transition-colors ${mode === m ? 'bg-orange-500 text-white' : 'text-slate-300 hover:text-white'}`}>
        {m.toUpperCase()}
      </button>
    ))}
  </div>
);

export default function App() {
  const [activeTab, setActiveTab] = useState<'circuit-workspace' | '3d-lab' | 'admin-accounts' | 'wiring' | 'context' | 'activity' | 'saved'>('circuit-workspace');
  const [currentUser, setCurrentUser] = useState<UserAccount | null>(loadCurrentUser);
  const [isSignInModalOpen, setIsSignInModalOpen] = useState(false);
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [currentProject, setCurrentProject] = useState<SavedProject | null>(null);
  const [savedProjects, setSavedProjects] = useState<SavedProject[]>([]);
  const [sharingProject, setSharingProject] = useState<SavedProject | null>(null);
  const [sharedBanner, setSharedBanner] = useState<{
    studentName?: string;
    projectName: string;
    notes?: string;
  } | null>(null);
  const [assistMode, setAssistMode] = useState<'ai' | 'self-processing'>(() => {
    const stored = localStorage.getItem('steam_assist_mode');
    return (stored === 'ai' || stored === 'self-processing') ? stored : 'ai';
  });

  const toggleAssistMode = () => {
    const next = assistMode === 'ai' ? 'self-processing' : 'ai';
    setAssistMode(next);
    localStorage.setItem('steam_assist_mode', next);
    window.dispatchEvent(new Event('storage'));
  };

  useEffect(() => {
    const handleUserChange = () => {
      setCurrentUser(loadCurrentUser());
    };
    window.addEventListener('steam_current_user_changed', handleUserChange);
    return () => {
      window.removeEventListener('steam_current_user_changed', handleUserChange);
    };
  }, []);

  // Load saved projects, active project, and check for incoming shareable URL (?p=... or #share=...)
  useEffect(() => {
    const stored = localStorage.getItem('steam_saved_projects');
    if (stored) {
      try {
        setSavedProjects(JSON.parse(stored));
      } catch (e) {
        console.error("Failed to parse saved projects", e);
      }
    }
    const activeStored = localStorage.getItem('steam_active_project');
    if (activeStored) {
      try {
        setCurrentProject(JSON.parse(activeStored));
      } catch (e) {
        console.error("Failed to parse active project", e);
      }
    }

    // Check for incoming share via query param (?p=...) or hash (#share=...)
    const checkIncomingShare = async () => {
      const searchParams = new URLSearchParams(window.location.search);
      const shareId = searchParams.get('p') || searchParams.get('share');
      const hash = window.location.hash;

      if (shareId) {
        try {
          const { project, studentName, studentNotes } = await fetchServerShare(shareId);
          saveProject(project);
          setCurrentProject(project);
          setActiveTab('wiring');
          setSharedBanner({
            studentName,
            projectName: project.name,
            notes: studentNotes
          });
          // Clean query without full refresh
          window.history.replaceState({}, document.title, window.location.pathname);
          return;
        } catch (err) {
          console.error("Failed to load shared project from server", err);
        }
      }

      if (hash && hash.startsWith('#share=')) {
        try {
          const rawToken = hash.replace('#share=', '');
          const { project, studentName, studentNotes } = deserializeProjectState(rawToken);
          saveProject(project);
          setCurrentProject(project);
          setActiveTab('wiring');
          setSharedBanner({
            studentName,
            projectName: project.name,
            notes: studentNotes
          });
          window.history.replaceState({}, document.title, window.location.pathname);
        } catch (err) {
          console.error("Failed to parse client hash share token", err);
        }
      }
    };

    checkIncomingShare();
  }, []);

  const saveProject = (project: SavedProject) => {
    setSavedProjects(prev => {
      const updated = [project, ...prev.filter(p => p.id !== project.id)];
      localStorage.setItem('steam_saved_projects', JSON.stringify(updated));
      return updated;
    });
    localStorage.setItem('steam_active_project', JSON.stringify(project));
  };

  const handleProjectChange = (project: SavedProject | null) => {
    setCurrentProject(project);
    if (project) {
      localStorage.setItem('steam_active_project', JSON.stringify(project));
    } else {
      localStorage.removeItem('steam_active_project');
    }
  };

  const deleteProject = (id: string) => {
    setSavedProjects(prev => {
      const updated = prev.filter(p => p.id !== id);
      localStorage.setItem('steam_saved_projects', JSON.stringify(updated));
      return updated;
    });
    if (currentProject?.id === id) {
      setCurrentProject(null);
      localStorage.removeItem('steam_active_project');
      localStorage.removeItem('steam_custom_builder_draft');
    }
  };

  const [exportedId, setExportedId] = useState<string | null>(null);
  const [importNotification, setImportNotification] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  const exportProjectAsJSON = (project: SavedProject) => {
    try {
      const exportPayload = {
        format: "steam_project_backup",
        version: "1.0",
        exportedAt: new Date().toISOString(),
        project: {
          id: project.id,
          name: project.name,
          timestamp: project.timestamp,
          selectedComponentIds: project.selectedComponentIds,
          intent: project.intent,
          resistorValue: project.resistorValue,
          resistors: project.resistors,
          result: project.result
        }
      };
      const jsonString = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(exportPayload, null, 2));
      const downloadAnchor = document.createElement('a');
      downloadAnchor.setAttribute("href", jsonString);
      const cleanName = (project.name || 'steam_project')
        .toLowerCase()
        .trim()
        .replace(/[^a-z0-9_-]/g, '_')
        .replace(/_+/g, '_');
      downloadAnchor.setAttribute("download", `${cleanName || 'project'}_backup.json`);
      document.body.appendChild(downloadAnchor);
      downloadAnchor.click();
      downloadAnchor.remove();

      setExportedId(project.id);
      setTimeout(() => setExportedId(null), 2500);
    } catch (err) {
      console.error("Export failed", err);
    }
  };

  const handleImportJSON = (file: File) => {
    setImportNotification(null);
    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const content = e.target?.result as string;
        const parsed = JSON.parse(content);
        const importedProj: SavedProject = parsed.project || parsed;

        if (!importedProj || !importedProj.intent || !Array.isArray(importedProj.selectedComponentIds)) {
          throw new Error("Invalid project structure. The JSON file must contain selectedComponentIds and intent.");
        }

        const newId = Math.random().toString(36).substring(2, 11);
        const validatedProject: SavedProject = {
          id: newId,
          name: (importedProj.name || 'Imported STEAM Project') + ' (Imported)',
          timestamp: Date.now(),
          selectedComponentIds: importedProj.selectedComponentIds,
          intent: importedProj.intent,
          resistorValue: importedProj.resistorValue,
          resistors: importedProj.resistors,
          result: importedProj.result || { connections: [], code: '', wires: [] }
        };

        saveProject(validatedProject);
        setCurrentProject(validatedProject);
        setImportNotification({
          type: 'success',
          message: `Successfully imported "${validatedProject.name}"!`
        });
        setTimeout(() => setImportNotification(null), 4000);
      } catch (err: any) {
        console.error("Failed to import JSON project", err);
        setImportNotification({
          type: 'error',
          message: err.message || "Failed to parse JSON file."
        });
        setTimeout(() => setImportNotification(null), 5000);
      }
    };
    reader.readAsText(file);
  };

  const tabs = [
    { id: 'circuit-workspace', label: 'Circuit Workspace (2D)', icon: Cpu },
    { id: '3d-lab', label: '3D Lab', icon: Box },
    { id: 'wiring', label: 'Guided Wiring', icon: LayoutDashboard },
    { id: 'saved', label: 'Saved Projects', icon: FolderOpen },
    { id: 'context', label: 'Context Engine', icon: Beaker },
    { id: 'activity', label: 'Level-Up', icon: Settings },
  ] as const;

  // Dedicated Full-Page Circuit Workspace View
  if (activeTab === 'circuit-workspace') {
    return (
      <TimerProvider>
        <h1 className="sr-only">STEAM Lab — 2D Circuit Workspace</h1>
        <ModeSwitch mode="2d" onMode={(m) => m === '3d' && setActiveTab('3d-lab')} />
        <CircuitWorkspace
          onSaveToPlatformProjects={saveProject}
          onSwitchToGuidedWiring={() => setActiveTab('wiring')}
          onNavigateTab={(tab) => setActiveTab(tab)}
          currentUser={currentUser}
          onOpenSignIn={() => setIsSignInModalOpen(true)}
          onSignOut={() => { saveCurrentUser(null); setCurrentUser(null); }}
          onOpenAdminAccounts={() => setActiveTab('admin-accounts')}
        />
        <FloatingTimer />
        <SignInModal
          isOpen={isSignInModalOpen}
          onClose={() => setIsSignInModalOpen(false)}
          onSuccessfulLogin={(usr) => setCurrentUser(usr)}
        />
      </TimerProvider>
    );
  }

  if (activeTab === '3d-lab') {
    return (
      <TimerProvider>
        <h1 className="sr-only">STEAM Lab — 3D Lab</h1>
        <ModeSwitch mode="3d" onMode={(m) => m === '2d' && setActiveTab('circuit-workspace')} />
        <LineFollower3D />
        <FloatingTimer />
      </TimerProvider>
    );
  }

  // Dedicated Full-Page Admin Account Management View
  if (activeTab === 'admin-accounts') {
    return (
      <TimerProvider>
        <div className="min-h-screen bg-slate-950 text-white flex flex-col">
          <div className="p-4 bg-slate-900 border-b border-slate-800 flex items-center justify-between">
            <button
              onClick={() => setActiveTab('circuit-workspace')}
              className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-lg text-xs font-bold transition-colors"
            >
              ← Back to Circuit Workspace
            </button>
            <h1 className="text-sm font-bold text-indigo-400">Admin Account Management</h1>
          </div>
          <div className="flex-1 overflow-y-auto">
            <AdminAccountManager />
          </div>
        </div>
        <FloatingTimer />
      </TimerProvider>
    );
  }

  return (
    <TimerProvider>
      <div className="min-h-screen bg-lab-bg flex flex-col md:flex-row overflow-hidden">
        {/* Mobile Header */}
        <header className="md:hidden bg-lab-card border-b border-lab-border p-4 flex items-center justify-between sticky top-0 z-50">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 bg-lab-accent rounded flex items-center justify-center">
              <Logo className="text-white w-5 h-5" />
            </div>
            <h1 className="font-bold text-sm tracking-tight">STEAM LAB</h1>
          </div>
          <button type="button" aria-label={isSidebarOpen ? 'Close navigation menu' : 'Open navigation menu'} aria-expanded={isSidebarOpen} aria-controls="app-sidebar" onClick={() => setIsSidebarOpen(!isSidebarOpen)}>
            {isSidebarOpen ? <X /> : <Menu />}
          </button>
        </header>

        {/* Sidebar */}
        <aside id="app-sidebar" aria-label="STEAM Lab navigation" className={cn(
          "fixed inset-y-0 left-0 z-40 w-64 bg-lab-card border-r border-lab-border transform transition-transform duration-300 ease-in-out md:relative md:translate-x-0",
          isSidebarOpen ? "translate-x-0" : "-translate-x-full"
        )}>
          <div className="p-6 flex flex-col h-full">
            <div className="hidden md:flex items-center gap-3 mb-10">
              <div className="w-10 h-10 bg-lab-accent rounded-lg flex items-center justify-center shadow-lg shadow-lab-accent/20">
                <Logo className="text-white w-6 h-6" />
              </div>
              <div>
                <h1 className="font-bold text-lg leading-none">STEAM</h1>
                <span className="text-[10px] text-lab-muted font-bold tracking-widest uppercase">Lab</span>
              </div>
            </div>

            <nav aria-label="STEAM Lab sections" className="space-y-1 flex-1">
              {tabs.map((tab) => (
                <button
                  key={tab.id}
                  aria-current={activeTab === tab.id ? 'page' : undefined}
                  onClick={() => {
                    setActiveTab(tab.id as any);
                    setIsSidebarOpen(false);
                  }}
                  className={cn(
                    "w-full flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-medium transition-all",
                    activeTab === tab.id 
                      ? "bg-lab-accent text-white shadow-lg shadow-lab-accent/10" 
                      : "text-lab-muted hover:bg-white/5 hover:text-lab-text"
                  )}
                >
                  <tab.icon className="w-5 h-5" />
                  {tab.label}
                </button>
              ))}
            </nav>

            <div className="mt-auto pt-6 border-t border-lab-border space-y-2">
              <div className="bg-black/20 rounded-xl p-3.5 space-y-2 border border-white/5">
                <div className="flex items-center justify-between text-xs font-bold text-lab-muted uppercase">
                  <span className="flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5 text-lab-accent" />
                    Engine Mode
                  </span>
                  <button
                    onClick={toggleAssistMode}
                    className="text-[9px] text-lab-accent hover:underline font-bold uppercase tracking-wider"
                  >
                    Switch
                  </button>
                </div>
                <button type="button" aria-pressed={assistMode === 'self-processing'} aria-label={`Engine mode: ${assistMode === 'ai' ? 'AI Assistant' : 'Self-Processing'}. Activate to switch.`}
                  onClick={toggleAssistMode}
                  className="flex items-center justify-between p-2 rounded-lg bg-black/40 border border-lab-border cursor-pointer hover:border-lab-accent/40 transition-colors"
                  title="Click to toggle between AI Assistant and Self-Processing engine"
                >
                  <div className="flex items-center gap-2">
                    <div className={cn(
                      "w-2 h-2 rounded-full",
                      assistMode === 'ai' ? "bg-purple-400 animate-pulse shadow-sm shadow-purple-400" : "bg-amber-400"
                    )} />
                    <span className="text-xs font-medium text-slate-200">
                      {assistMode === 'ai' ? 'AI Assistant (Gemini)' : 'Self-Processing'}
                    </span>
                  </div>
                  <span className="text-[10px] text-lab-muted font-mono uppercase">
                    {assistMode === 'ai' ? 'AI' : 'Local'}
                  </span>
                </button>
              </div>
            </div>
          </div>
        </aside>

        {/* Main Content */}
        <main id="main-content" className="flex-1 overflow-y-auto p-4 md:p-8 lg:p-12">
          <div className="max-w-6xl mx-auto space-y-6">
            {/* Instructor Review Mode / Shared Project Banner */}
            {sharedBanner && (
              <div className="bg-gradient-to-r from-purple-950/70 via-indigo-950/50 to-slate-900 border border-purple-500/40 rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-xl">
                <div className="flex items-start sm:items-center gap-3.5">
                  <div className="w-10 h-10 rounded-xl bg-purple-500/20 border border-purple-500/30 flex items-center justify-center text-purple-300 shrink-0 shadow-sm">
                    <GraduationCap className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-bold uppercase tracking-wider text-purple-300">
                        Instructor Review Mode
                      </span>
                      <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-purple-500/20 text-purple-200 border border-purple-500/30">
                        Loaded via QR / Link
                      </span>
                      {sharedBanner.studentName && (
                        <span className="text-xs text-white font-semibold">
                          Submitted by <span className="underline decoration-purple-400 font-bold">{sharedBanner.studentName}</span>
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-300 mt-1">
                      Reviewing circuit: <strong className="text-white">"{sharedBanner.projectName}"</strong>
                      {sharedBanner.notes ? ` • Note: "${sharedBanner.notes}"` : ''}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 self-end sm:self-center shrink-0">
                  <button
                    onClick={() => {
                      if (currentProject) saveProject(currentProject);
                      setSharedBanner(null);
                    }}
                    className="px-3.5 py-1.5 bg-purple-600 hover:bg-purple-500 text-white rounded-xl text-xs font-bold transition-all shadow-sm"
                  >
                    Keep in My Library
                  </button>
                  <button aria-label="Dismiss banner"
                    onClick={() => setSharedBanner(null)}
                    className="p-1.5 text-slate-400 hover:text-white rounded-lg transition-colors"
                    title="Dismiss banner"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>
            )}

            <AnimatePresence mode="wait">
              <motion.div
                key={activeTab}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                transition={{ duration: 0.2 }}
              >
                {activeTab === 'wiring' && (
                  <WiringBridge 
                    onSave={saveProject} 
                    initialProject={currentProject} 
                    onProjectChange={handleProjectChange}
                  />
                )}
                {activeTab === 'saved' && (
                  <div className="space-y-6">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                      <div>
                        <h2 className="text-xl font-bold flex items-center gap-2">
                          <FolderOpen className="text-lab-accent w-5 h-5" />
                          Saved Projects
                        </h2>
                        <p className="text-sm text-lab-muted">Manage, export, and backup your circuit designs and code</p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2.5">
                        {/* Share Active Project via QR button */}
                        {currentProject && (
                          <button aria-label="Share active project via URL and QR code"
                            onClick={() => setSharingProject(currentProject)}
                            className="flex items-center gap-2 px-3.5 py-2 bg-purple-600/20 hover:bg-purple-600/30 border border-purple-500/40 text-purple-300 rounded-xl text-xs font-bold transition-all shadow-md shadow-purple-900/10"
                            title="Share active project via URL and QR code"
                          >
                            <QrCode className="w-4 h-4" />
                            <span>Share Active (QR)</span>
                          </button>
                        )}

                        {/* Export Current Project configuration button if active project exists */}
                        {currentProject && (
                          <button aria-label="Export currently active project configuration as JSON"
                            onClick={() => exportProjectAsJSON(currentProject)}
                            className="flex items-center gap-2 px-3.5 py-2 bg-lab-accent text-white rounded-xl text-xs font-bold hover:bg-orange-600 transition-all shadow-md shadow-lab-accent/20"
                            title="Export currently active project configuration as JSON"
                          >
                            {exportedId === currentProject.id ? (
                              <>
                                <Check className="w-4 h-4 text-white" />
                                <span>Exported!</span>
                              </>
                            ) : (
                              <>
                                <Download className="w-4 h-4" />
                                <span>Export Current ({currentProject.name.slice(0, 16)}{currentProject.name.length > 16 ? '...' : ''})</span>
                              </>
                            )}
                          </button>
                        )}

                        {/* Import JSON file button */}
                        <label className="flex items-center gap-2 px-3.5 py-2 bg-lab-card hover:bg-white/5 border border-lab-border text-lab-text rounded-xl text-xs font-bold cursor-pointer transition-all">
                          <Upload className="w-4 h-4 text-lab-accent" />
                          <span>Import (.json)</span>
                          <input
                            type="file"
                            accept=".json,application/json"
                            onChange={(e) => {
                              const file = e.target.files?.[0];
                              if (file) handleImportJSON(file);
                              e.target.value = '';
                            }}
                            className="hidden"
                          />
                        </label>
                      </div>
                    </div>

                    {/* Import Notification Banner */}
                    {importNotification && (
                      <div className={cn(
                        "rounded-xl px-4 py-3 flex items-center justify-between text-xs border transition-all",
                        importNotification.type === 'success' 
                          ? "bg-green-500/10 border-green-500/30 text-green-400" 
                          : "bg-red-500/10 border-red-500/30 text-red-400"
                      )}>
                        <div className="flex items-center gap-2">
                          {importNotification.type === 'success' ? (
                            <Check className="w-4 h-4 shrink-0" />
                          ) : (
                            <AlertCircle className="w-4 h-4 shrink-0" />
                          )}
                          <span>{importNotification.message}</span>
                        </div>
                        <button 
                          onClick={() => setImportNotification(null)}
                          className="hover:underline font-bold text-xs"
                        >
                          Dismiss
                        </button>
                      </div>
                    )}

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      {savedProjects.map(project => {
                        const isCurrent = currentProject?.id === project.id;
                        const isExported = exportedId === project.id;

                        return (
                          <div 
                            key={project.id} 
                            className={cn(
                              "bg-lab-card border rounded-2xl p-6 flex flex-col justify-between transition-all",
                              isCurrent ? "border-lab-accent/60 shadow-lg shadow-lab-accent/5" : "border-lab-border"
                            )}
                          >
                            <div>
                              <div className="flex items-center justify-between gap-2 mb-2">
                                <div className="flex items-center gap-2">
                                  <h3 className="font-bold text-lg">{project.name}</h3>
                                  {isCurrent && (
                                    <span className="text-[9px] bg-lab-accent/20 text-lab-accent px-1.5 py-0.5 rounded font-bold uppercase tracking-wider">
                                      Active
                                    </span>
                                  )}
                                </div>
                                <span className="text-[10px] text-lab-muted font-mono whitespace-nowrap">
                                  {new Date(project.timestamp).toLocaleDateString([], { month: 'short', day: 'numeric' })} {new Date(project.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                                </span>
                              </div>
                              <p className="text-sm text-lab-muted line-clamp-2 mb-4">{project.intent}</p>
                              <div className="flex flex-wrap gap-2 mb-4">
                                {project.selectedComponentIds.map((id, idIdx) => {
                                  const isRes = id === 'resistor' || id === 'resistor-330';
                                  if (isRes) {
                                    if (project.resistors && project.resistors.length > 0) {
                                      const summary = project.resistors.length === 1 
                                        ? `${project.resistors[0].value} Resistor`
                                        : `${project.resistors.length} Resistors (${project.resistors.map(r => `${r.id}: ${r.value}`).join(', ')})`;
                                      return (
                                        <span key={`${id}-${idIdx}`} className="text-[10px] bg-lab-accent/10 text-lab-accent px-2 py-1 rounded-md uppercase font-bold">
                                          {summary}
                                        </span>
                                      );
                                    }
                                    const label = project.resistorValue ? `${project.resistorValue} Resistor` : 'Resistor';
                                    return (
                                      <span key={`${id}-${idIdx}`} className="text-[10px] bg-lab-accent/10 text-lab-accent px-2 py-1 rounded-md uppercase font-bold">
                                        {label}
                                      </span>
                                    );
                                  }
                                  const label = id === 'ds18b20' ? 'DS18B20 Temp' : id;
                                  return (
                                    <span key={`${id}-${idIdx}`} className="text-[10px] bg-lab-accent/10 text-lab-accent px-2 py-1 rounded-md uppercase font-bold">
                                      {label}
                                    </span>
                                  );
                                })}
                              </div>
                            </div>
                            <div className="flex items-center gap-2 pt-2 border-t border-lab-border/40">
                              <button 
                                onClick={() => {
                                  setCurrentProject(project);
                                  setActiveTab('wiring');
                                }}
                                className="flex-1 bg-lab-accent text-white py-2 rounded-xl text-xs font-bold hover:bg-orange-600 transition-colors"
                              >
                                Load Project
                              </button>
                              
                              {/* QR & Share button */}
                              <button aria-label="Generate shareable URL and QR code for this project"
                                onClick={() => setSharingProject(project)}
                                className="flex items-center gap-1.5 px-3 py-2 border rounded-xl text-xs font-bold transition-all bg-purple-600/15 hover:bg-purple-600/25 border-purple-500/30 text-purple-300"
                                title="Generate shareable URL and QR code for this project"
                              >
                                <QrCode className="w-3.5 h-3.5" />
                                <span>QR & Share</span>
                              </button>

                              {/* Export JSON button */}
                              <button aria-label="Download project configuration as JSON"
                                onClick={() => exportProjectAsJSON(project)}
                                className={cn(
                                  "flex items-center gap-1.5 px-3 py-2 border rounded-xl text-xs font-bold transition-all",
                                  isExported 
                                    ? "bg-green-500/20 text-green-400 border-green-500/40" 
                                    : "bg-lab-card hover:bg-white/5 border-lab-border text-lab-text hover:text-white"
                                )}
                                title="Download project configuration as JSON"
                              >
                                {isExported ? <Check className="w-3.5 h-3.5 text-green-400" /> : <Download className="w-3.5 h-3.5 text-lab-accent" />}
                                <span>{isExported ? 'Exported' : 'Export JSON'}</span>
                              </button>

                              <button aria-label="Delete project" 
                                onClick={() => deleteProject(project.id)}
                                className="p-2 bg-red-500/10 text-red-400 rounded-xl hover:bg-red-500/20 transition-colors"
                                title="Delete project"
                              >
                                <X className="w-4 h-4" />
                              </button>
                            </div>
                          </div>
                        );
                      })}
                      {savedProjects.length === 0 && (
                        <div className="col-span-full text-center py-20 bg-lab-card/50 border border-dashed border-lab-border rounded-2xl">
                          <FolderOpen className="w-10 h-10 text-lab-muted mx-auto mb-4" />
                          <p className="text-lab-muted mb-2">No saved projects yet.</p>
                          <p className="text-xs text-lab-muted">Build a project in Custom Builder or import a project JSON file above!</p>
                        </div>
                      )}
                    </div>
                  </div>
                )}
                {activeTab === 'context' && <ContextEngine currentProject={currentProject} />}
                {activeTab === 'activity' && (
                  <ActivityGenerator currentProject={currentProject} />
                )}
              </motion.div>
            </AnimatePresence>
          </div>
        </main>

        {/* Overlay for mobile sidebar */}
        {isSidebarOpen && (
          <div 
            className="fixed inset-0 bg-black/60 z-30 md:hidden"
            onClick={() => setIsSidebarOpen(false)}
          />
        )}

        {/* Global Floating Timer */}
        <FloatingTimer />

        {/* Share & QR Code Modal */}
        {sharingProject && (
          <ShareProjectModal
            isOpen={Boolean(sharingProject)}
            onClose={() => setSharingProject(null)}
            project={sharingProject}
          />
        )}
      </div>
    </TimerProvider>
  );
}
