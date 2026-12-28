import React, { useState } from 'react';
import { 
  Play, Square, Save, Settings, RotateCcw, ZoomIn, ZoomOut, Maximize2, Minimize2,
  Check, Sparkles, Grid, Eye, Code, Sliders, AlertCircle, Keyboard, Shield, BookOpen,
  PanelLeft, PanelRight, Sun, Moon, Undo2, Redo2, LogIn, LogOut, User as UserIcon, Activity
} from 'lucide-react';
import { cn } from '../../lib/utils';
import { UserAccount } from '../../types/auth';

interface TopNavBarProps {
  projectTitle: string;
  onUpdateTitle: (title: string) => void;
  onSave: () => void;
  isSaving: boolean;
  saveSuccess: boolean;
  isSimulating: boolean;
  onToggleSimulation: () => void;
  onCompileCircuit: () => void;
  isCompiling: boolean;
  zoom: number;
  onZoomIn: () => void;
  onZoomOut: () => void;
  onResetZoom: () => void;
  snapToGrid: boolean;
  gridSize?: number;
  onToggleSnap: () => void;
  onResetCanvas: () => void;
  onOpenSettings: () => void;
  onOpenShortcuts?: () => void;
  onOpenLibraries?: () => void;
  onOpenDhtDiagnostics?: () => void;
  onSwitchView?: () => void;
  activeView?: 'canvas' | 'guide';
  onNavigateTab?: (tab: 'circuit-workspace' | 'admin-components' | 'admin-accounts' | 'wiring' | 'saved' | 'context' | 'activity') => void;
  isLeftSidebarOpen?: boolean;
  isRightSidebarOpen?: boolean;
  onToggleLeftSidebar?: () => void;
  onToggleRightSidebar?: () => void;
  onToggleMaximizeCanvas?: () => void;
  canvasTheme?: 'white' | 'dark';
  onToggleCanvasTheme?: () => void;
  canUndo?: boolean;
  canRedo?: boolean;
  onUndo?: () => void;
  onRedo?: () => void;
  currentUser?: UserAccount | null;
  onOpenSignIn?: () => void;
  onSignOut?: () => void;
  onOpenAdminAccounts?: () => void;
}

const SteamLogo = ({ className }: { className?: string }) => (
  <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
    <path d="M12 3L21 12L12 21L3 12L12 3Z" />
    <path d="M12 8L16 12L12 16L8 12L12 8Z" />
    <path d="M10 12h4" />
  </svg>
);

export const TopNavBar: React.FC<TopNavBarProps> = ({
  projectTitle,
  onUpdateTitle,
  onSave,
  isSaving,
  saveSuccess,
  isSimulating,
  onToggleSimulation,
  onCompileCircuit,
  isCompiling,
  zoom,
  onZoomIn,
  onZoomOut,
  onResetZoom,
  snapToGrid,
  gridSize = 20,
  onToggleSnap,
  onResetCanvas,
  onOpenSettings,
  onOpenShortcuts,
  onOpenLibraries,
  onOpenDhtDiagnostics,
  onSwitchView,
  activeView = 'canvas',
  onNavigateTab,
  isLeftSidebarOpen = true,
  isRightSidebarOpen = true,
  onToggleLeftSidebar,
  onToggleRightSidebar,
  onToggleMaximizeCanvas,
  canvasTheme = 'white',
  onToggleCanvasTheme,
  canUndo,
  canRedo,
  onUndo,
  onRedo,
  currentUser,
  onOpenSignIn,
  onSignOut,
  onOpenAdminAccounts
}) => {
  const [isEditingTitle, setIsEditingTitle] = useState(false);
  const [tempTitle, setTempTitle] = useState(projectTitle);
  const [isPlatformMenuOpen, setIsPlatformMenuOpen] = useState(false);

  const handleTitleSubmit = () => {
    setIsEditingTitle(false);
    if (tempTitle.trim()) {
      onUpdateTitle(tempTitle.trim());
    } else {
      setTempTitle(projectTitle);
    }
  };

  return (
    <header className="h-14 bg-slate-900 border-b border-slate-800 px-4 flex items-center justify-between select-none z-30 shrink-0">
      {/* Left: Branding & Project Title */}
      <div className="flex items-center gap-3">
        {/* STEAM Platform Branding */}
        <div className="relative">
          <button 
            onClick={() => setIsPlatformMenuOpen(!isPlatformMenuOpen)}
            className="flex items-center gap-2 pr-3 border-r border-slate-800 hover:opacity-90 transition-opacity text-left"
            title="Click to switch STEAM platform tools"
          >
            <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-indigo-500 to-sky-500 flex items-center justify-center shadow-md shadow-indigo-500/20 text-white">
              <SteamLogo className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-1.5 leading-none">
                <span className="font-black text-sm tracking-tight text-white">STEAM</span>
                <span className="text-[10px] font-bold text-sky-400 bg-sky-950/80 border border-sky-800/60 px-1 py-0.2 rounded uppercase">Lab</span>
              </div>
            </div>
          </button>

          {/* Platform Nav Menu Dropdown */}
          {isPlatformMenuOpen && onNavigateTab && (
            <div 
              className="absolute top-12 left-0 w-52 bg-slate-900 border border-slate-700 rounded-xl p-1.5 shadow-2xl z-50 animate-in fade-in zoom-in-95"
              onClick={() => setIsPlatformMenuOpen(false)}
            >
              <div className="px-2 py-1 text-[10px] font-bold text-slate-500 uppercase tracking-wider">
                STEAM Platform Tools
              </div>
              <button
                onClick={() => onNavigateTab('circuit-workspace')}
                className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs font-semibold text-sky-400 bg-sky-500/10"
              >
                <span>Circuit Workspace</span>
                <span className="text-[9px] bg-sky-500/20 px-1 py-0.2 rounded font-mono">Canvas</span>
              </button>
              <button
                onClick={() => onNavigateTab('admin-components')}
                className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs text-indigo-300 hover:text-white hover:bg-slate-800"
              >
                <span className="flex items-center gap-1.5 font-bold">
                  <Shield className="w-3.5 h-3.5 text-indigo-400" />
                  Admin Studio
                </span>
                <span className="text-[9px] bg-indigo-500/20 text-indigo-300 px-1 py-0.2 rounded font-mono font-bold">NEW</span>
              </button>
              <button
                onClick={() => onNavigateTab('wiring')}
                className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs text-slate-300 hover:text-white hover:bg-slate-800"
              >
                <span>Guided Wiring</span>
                <span className="text-[9px] text-slate-500 font-mono">Rules</span>
              </button>
              <button
                onClick={() => onNavigateTab('saved')}
                className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs text-slate-300 hover:text-white hover:bg-slate-800"
              >
                <span>Saved Projects</span>
                <span className="text-[9px] text-slate-500 font-mono">Files</span>
              </button>
              <button
                onClick={() => onNavigateTab('context')}
                className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs text-slate-300 hover:text-white hover:bg-slate-800"
              >
                <span>Context Engine</span>
                <span className="text-[9px] text-slate-500 font-mono">Real-World</span>
              </button>
              <button
                onClick={() => onNavigateTab('activity')}
                className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs text-slate-300 hover:text-white hover:bg-slate-800"
              >
                <span>Level-Up Activities</span>
                <span className="text-[9px] text-slate-500 font-mono">Quizzes</span>
              </button>
            </div>
          )}
        </div>

        {/* Project Title (Editable) */}
        <div className="flex items-center gap-2">
          {isEditingTitle ? (
            <input
              type="text"
              value={tempTitle}
              onChange={(e) => setTempTitle(e.target.value)}
              onBlur={handleTitleSubmit}
              onKeyDown={(e) => e.key === 'Enter' && handleTitleSubmit()}
              autoFocus
              className="bg-slate-800 text-white font-semibold text-sm px-2.5 py-1 rounded border border-sky-500 focus:outline-none w-64 shadow-inner"
            />
          ) : (
            <div 
              onClick={() => {
                setTempTitle(projectTitle);
                setIsEditingTitle(true);
              }}
              className="group flex items-center gap-1.5 cursor-pointer px-2 py-1 rounded hover:bg-slate-800/80 transition-colors"
              title="Click to rename project"
            >
              <span className="text-sm font-semibold text-slate-100 group-hover:text-white">
                {projectTitle || 'Custom STEAM Builder'}
              </span>
              <span className="text-[10px] text-slate-500 group-hover:text-slate-400 font-mono">
                (Edit)
              </span>
            </div>
          )}
        </div>

        {/* Switch View (Visual Canvas vs Guided Walkthrough) */}
        {onSwitchView && (
          <div className="hidden lg:flex items-center bg-slate-950/80 rounded-lg p-0.5 border border-slate-800 text-xs ml-2">
            <button
              onClick={onSwitchView}
              className={cn(
                "px-2.5 py-1 rounded font-medium transition-all",
                activeView === 'canvas' 
                  ? "bg-sky-500 text-white shadow-sm" 
                  : "text-slate-400 hover:text-slate-200"
              )}
            >
              Interactive Canvas
            </button>
            <button
              onClick={onSwitchView}
              className={cn(
                "px-2.5 py-1 rounded font-medium transition-all",
                activeView === 'guide' 
                  ? "bg-sky-500 text-white shadow-sm" 
                  : "text-slate-400 hover:text-slate-200"
              )}
            >
              Guided Wiring
            </button>
          </div>
        )}
      </div>

      {/* Center: Canvas Controls (Zoom, Grid, Reset) */}
      <div className="hidden md:flex items-center gap-1 bg-slate-950/60 border border-slate-800/80 rounded-lg p-1">
        <button
          onClick={onUndo}
          disabled={!canUndo}
          className={cn(
            "p-1.5 rounded transition-colors flex items-center gap-1 text-xs",
            canUndo ? "text-slate-300 hover:text-white hover:bg-slate-800" : "text-slate-600/60 cursor-not-allowed"
          )}
          title="Undo last canvas action (Ctrl+Z)"
        >
          <Undo2 className="w-3.5 h-3.5" />
        </button>
        <button
          onClick={onRedo}
          disabled={!canRedo}
          className={cn(
            "p-1.5 rounded transition-colors flex items-center gap-1 text-xs",
            canRedo ? "text-slate-300 hover:text-white hover:bg-slate-800" : "text-slate-600/60 cursor-not-allowed"
          )}
          title="Redo canvas action (Ctrl+Y / Ctrl+Shift+Z)"
        >
          <Redo2 className="w-3.5 h-3.5" />
        </button>

        <div className="w-px h-4 bg-slate-800 mx-1" />

        <button
          onClick={onZoomOut}
          className="p-1.5 rounded text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
          title="Zoom Out"
        >
          <ZoomOut className="w-3.5 h-3.5" />
        </button>
        <span 
          onClick={onResetZoom}
          className="text-xs font-mono text-slate-300 px-1.5 cursor-pointer hover:text-sky-400 select-none"
          title="Reset Zoom to 100%"
        >
          {Math.round(zoom * 100)}%
        </span>
        <button
          onClick={onZoomIn}
          className="p-1.5 rounded text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
          title="Zoom In"
        >
          <ZoomIn className="w-3.5 h-3.5" />
        </button>

        <div className="w-px h-4 bg-slate-800 mx-1" />

        <button
          onClick={onToggleSnap}
          className={cn(
            "p-1.5 rounded transition-colors text-xs flex items-center gap-1",
            snapToGrid 
              ? "bg-sky-500/20 text-sky-400 border border-sky-500/30" 
              : "text-slate-400 hover:text-white hover:bg-slate-800"
          )}
          title={`Toggle Snap to Grid (${gridSize}px)`}
        >
          <Grid className="w-3.5 h-3.5" />
          <span className="text-[10px] hidden xl:inline">Snap ({gridSize}px)</span>
        </button>

        <button
          onClick={onResetCanvas}
          className="p-1.5 rounded text-slate-400 hover:text-red-400 hover:bg-slate-800 transition-colors"
          title="Clear / Reset Workspace"
        >
          <RotateCcw className="w-3.5 h-3.5" />
        </button>

        <div className="w-px h-4 bg-slate-800 mx-1" />

        {/* Canvas Theme Toggle (White Workbench vs Dark Blueprint) */}
        {onToggleCanvasTheme && (
          <button
            onClick={onToggleCanvasTheme}
            className={cn(
              "px-2 py-1 rounded text-xs flex items-center gap-1.5 transition-all font-semibold",
              canvasTheme === 'white'
                ? "bg-amber-500/20 text-amber-300 border border-amber-500/40"
                : "text-slate-400 hover:text-white hover:bg-slate-800"
            )}
            title="Toggle Canvas Theme (White Canvas / Dark Blueprint) [Press T]"
          >
            {canvasTheme === 'white' ? (
              <>
                <Sun className="w-3.5 h-3.5 text-amber-400 fill-amber-400/40" />
                <span className="text-[11px] hidden xl:inline">White Canvas</span>
              </>
            ) : (
              <>
                <Moon className="w-3.5 h-3.5 text-sky-400" />
                <span className="text-[11px] hidden xl:inline">Dark Canvas</span>
              </>
            )}
          </button>
        )}

        <div className="w-px h-4 bg-slate-800 mx-1" />

        {/* Left Sidebar (Component Library) Toggle */}
        {onToggleLeftSidebar && (
          <button
            onClick={onToggleLeftSidebar}
            className={cn(
              "p-1.5 rounded text-xs flex items-center gap-1 transition-all",
              isLeftSidebarOpen 
                ? "bg-sky-500/20 text-sky-400 border border-sky-500/30" 
                : "text-slate-400 hover:text-white hover:bg-slate-800"
            )}
            title={isLeftSidebarOpen ? "Hide Component Library (Left Bar) [Press []" : "Show Component Library (Left Bar) [Press []"}
          >
            <PanelLeft className="w-3.5 h-3.5" />
            <span className="text-[10px] hidden 2xl:inline">Left Bar</span>
          </button>
        )}

        {/* Right Sidebar (Inspector & Code) Toggle */}
        {onToggleRightSidebar && (
          <button
            onClick={onToggleRightSidebar}
            className={cn(
              "p-1.5 rounded text-xs flex items-center gap-1 transition-all",
              isRightSidebarOpen 
                ? "bg-sky-500/20 text-sky-400 border border-sky-500/30" 
                : "text-slate-400 hover:text-white hover:bg-slate-800"
            )}
            title={isRightSidebarOpen ? "Hide Inspector & Code (Right Bar) [Press ]]" : "Show Inspector & Code (Right Bar) [Press ]]" }
          >
            <PanelRight className="w-3.5 h-3.5" />
            <span className="text-[10px] hidden 2xl:inline">Right Bar</span>
          </button>
        )}

        {/* Full Canvas Zen Maximize Toggle */}
        {onToggleMaximizeCanvas && (
          <button
            onClick={onToggleMaximizeCanvas}
            className={cn(
              "p-1.5 rounded transition-all",
              (!isLeftSidebarOpen && !isRightSidebarOpen)
                ? "bg-indigo-500/25 text-indigo-300 border border-indigo-500/40"
                : "text-slate-400 hover:text-white hover:bg-slate-800"
            )}
            title={(!isLeftSidebarOpen && !isRightSidebarOpen) ? "Restore Sidebars [\\ or Shift+F]" : "Maximize Canvas (Hide Both Sidebars) [\\ or Shift+F]"}
          >
            {(!isLeftSidebarOpen && !isRightSidebarOpen) ? (
              <Minimize2 className="w-3.5 h-3.5 text-indigo-400" />
            ) : (
              <Maximize2 className="w-3.5 h-3.5" />
            )}
          </button>
        )}
      </div>

      {/* Right: Actions (Save, Compile/Run Simulation, Settings) */}
      <div className="flex items-center gap-2.5">
        {/* Save Button */}
        <button
          onClick={onSave}
          disabled={isSaving}
          className={cn(
            "flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all border",
            saveSuccess
              ? "bg-emerald-500/20 border-emerald-500/40 text-emerald-300"
              : "bg-slate-800 hover:bg-slate-700/80 border-slate-700 text-slate-200 hover:text-white"
          )}
          title="Save project state to local database"
        >
          {saveSuccess ? (
            <>
              <Check className="w-3.5 h-3.5 text-emerald-400" />
              <span>Saved!</span>
            </>
          ) : (
            <>
              <Save className="w-3.5 h-3.5 text-slate-400" />
              <span>{isSaving ? 'Saving...' : 'Save'}</span>
            </>
          )}
        </button>

        {/* Prominent Compile Circuit / Run Simulation Button */}
        <button
          onClick={onToggleSimulation}
          disabled={isCompiling}
          className={cn(
            "flex items-center gap-2 px-4 py-1.5 rounded-lg text-xs font-bold transition-all shadow-md",
            isSimulating
              ? "bg-gradient-to-r from-amber-500 to-rose-500 hover:from-amber-600 hover:to-rose-600 text-white shadow-amber-500/20"
              : "bg-gradient-to-r from-sky-500 via-indigo-500 to-emerald-500 hover:from-sky-400 hover:via-indigo-400 hover:to-emerald-400 text-white shadow-sky-500/25 active:scale-95"
          )}
          title={isSimulating ? "Stop Simulation" : "Compile Circuit & Run Simulation"}
        >
          {isCompiling ? (
            <>
              <div className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
              <span>Compiling...</span>
            </>
          ) : isSimulating ? (
            <>
              <Square className="w-3.5 h-3.5 fill-current" />
              <span>Stop Simulation</span>
            </>
          ) : (
            <>
              <Play className="w-3.5 h-3.5 fill-current" />
              <span>Compile Circuit</span>
            </>
          )}
        </button>

        {/* Arduino Library Manager Launcher */}
        {onOpenLibraries && (
          <button
            onClick={onOpenLibraries}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-purple-950/80 hover:bg-purple-900 border border-purple-700/60 text-purple-300 hover:text-white text-xs font-semibold transition-all shadow-xs cursor-pointer"
            title="Arduino Library Manager (OneWire, Servo, DHT, LiquidCrystal_I2C, NewPing...)"
          >
            <BookOpen className="w-3.5 h-3.5 text-purple-400" />
            <span className="hidden sm:inline">Libraries</span>
            <span className="text-[10px] bg-purple-500/20 text-purple-300 px-1.5 py-0.2 rounded font-mono font-bold">
              ZIP
            </span>
          </button>
        )}

        {/* DHT11 Diagnostic Visualizer Launcher */}
        {onOpenDhtDiagnostics && (
          <button
            onClick={onOpenDhtDiagnostics}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-cyan-950/80 hover:bg-cyan-900 border border-cyan-700/60 text-cyan-300 hover:text-white text-xs font-semibold transition-all shadow-xs cursor-pointer"
            title="Open DHT11 Diagnostic Visualizer & Dual-Stream Decoder"
          >
            <Activity className="w-3.5 h-3.5 text-cyan-400" />
            <span className="hidden sm:inline">DHT Diag</span>
            <span className="text-[10px] bg-cyan-500/20 text-cyan-300 px-1.5 py-0.2 rounded font-mono font-bold">
              LIVE
            </span>
          </button>
        )}

        {/* Direct Admin Component Studio Launcher */}
        {onNavigateTab && (
          <button
            onClick={() => onNavigateTab('admin-components')}
            className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-indigo-950/80 hover:bg-indigo-900 border border-indigo-700/60 text-indigo-300 hover:text-white text-xs font-semibold transition-all shadow-xs cursor-pointer"
            title="Open Admin Component Creator & Pin Mapping Dashboard"
          >
            <Shield className="w-3.5 h-3.5 text-indigo-400" />
            <span className="hidden xl:inline">Admin Studio</span>
          </button>
        )}

        {/* User Auth Section */}
        {currentUser ? (
          <div className="flex items-center gap-2 pl-2 border-l border-slate-800">
            <div className="flex items-center gap-2 bg-slate-800/80 border border-slate-700/80 px-2.5 py-1 rounded-lg">
              <div className={`w-6 h-6 rounded-md flex items-center justify-center text-white font-bold text-xs ${
                currentUser.role === 'admin' ? 'bg-indigo-600' : 'bg-sky-600'
              }`}>
                {currentUser.role === 'admin' ? <Shield className="w-3.5 h-3.5" /> : <UserIcon className="w-3.5 h-3.5" />}
              </div>
              <div className="hidden md:block text-left leading-tight">
                <div className="text-xs font-bold text-white truncate max-w-[100px]">{currentUser.name}</div>
                <div className="text-[9px] uppercase font-mono text-slate-400">{currentUser.role}</div>
              </div>
            </div>

            {currentUser.role === 'admin' && onOpenAdminAccounts && (
              <button
                onClick={onOpenAdminAccounts}
                className="px-2.5 py-1.5 rounded-lg bg-indigo-950/80 hover:bg-indigo-900 border border-indigo-700/60 text-indigo-300 hover:text-white text-xs font-semibold transition-all flex items-center gap-1"
                title="Configure User Accounts"
              >
                <Shield className="w-3.5 h-3.5" />
                <span className="hidden lg:inline">Accounts</span>
              </button>
            )}

            {onSignOut && (
              <button
                onClick={onSignOut}
                className="p-2 rounded-lg bg-slate-800 hover:bg-rose-500/20 text-slate-400 hover:text-rose-300 border border-slate-700 transition-colors"
                title={`Sign Out (${currentUser.username})`}
              >
                <LogOut className="w-4 h-4" />
              </button>
            )}
          </div>
        ) : (
          onOpenSignIn && (
            <button
              onClick={onOpenSignIn}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-gradient-to-r from-indigo-600 to-sky-600 hover:from-indigo-500 hover:to-sky-500 text-white text-xs font-bold shadow-md shadow-indigo-500/20 transition-all"
              title="Sign In to account"
            >
              <LogIn className="w-3.5 h-3.5" />
              <span>Sign In</span>
            </button>
          )
        )}

        {/* Keyboard Shortcuts Button */}
        {onOpenShortcuts && (
          <button
            onClick={onOpenShortcuts}
            className="p-2 rounded-lg text-slate-400 hover:text-sky-400 hover:bg-slate-800 border border-slate-800 transition-colors flex items-center gap-1.5"
            title="Keyboard Shortcuts (? or Shift+/)"
          >
            <Keyboard className="w-4 h-4" />
            <span className="text-[10px] font-mono font-medium hidden 2xl:inline text-slate-500">?</span>
          </button>
        )}

        {/* Settings Icon */}
        <button
          onClick={onOpenSettings}
          className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 border border-slate-800 transition-colors"
          title="Workspace Settings & Preferences"
        >
          <Settings className="w-4 h-4" />
        </button>
      </div>
    </header>
  );
};
