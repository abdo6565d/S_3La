import React, { useState } from 'react';
import { 
  Play, Square, Save, Settings, RotateCcw, ZoomIn, ZoomOut, Maximize2, Minimize2,
  Check, Grid, Keyboard, BookOpen,
  PanelLeft, PanelRight, Sun, Moon, Undo2, Redo2, FolderOpen
} from 'lucide-react';
import { cn } from '../../lib/utils';
import { STEAMIVORA_LOGO_DATA_URI } from './steamivoraLogo';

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
  onOpenProjects?: () => void;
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
}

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
  onOpenProjects,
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
}) => {
  const [isEditingTitle, setIsEditingTitle] = useState(false);
  const [tempTitle, setTempTitle] = useState(projectTitle);

  const handleTitleSubmit = () => {
    setIsEditingTitle(false);
    if (tempTitle.trim()) {
      onUpdateTitle(tempTitle.trim());
    } else {
      setTempTitle(projectTitle);
    }
  };

  return (
    <header className="h-16 bg-[linear-gradient(90deg,#03081f,#0a1a3f_55%,#050f2d)] border-b-2 border-[#ff5a00]/80 px-4 flex items-center justify-between select-none z-30 shrink-0">
      {/* Left: Branding & Project Title */}
      <div className="flex items-center gap-3">
        {/* Steamivora logo: approved brand artwork, branding only (no external link) */}
        <div className="flex items-center pr-3 border-r border-[#22335f]">
          <img
            src={STEAMIVORA_LOGO_DATA_URI}
            alt="Steamivora"
            className="h-[56px] w-[113px] min-w-[113px] object-contain shrink-0 block"
            draggable={false}
          />
        </div>

        {/* Project Title (Editable) */}
        <div className="flex items-center gap-2">
          {isEditingTitle ? (
            <input aria-label="Project title"
              type="text"
              value={tempTitle}
              onChange={(e) => setTempTitle(e.target.value)}
              onBlur={handleTitleSubmit}
              onKeyDown={(e) => e.key === 'Enter' && handleTitleSubmit()}
              autoFocus
              className="bg-[#0a1533] text-white font-semibold text-sm px-2.5 py-1 rounded border border-[#ff5a00] focus:outline-none w-64 shadow-inner"
            />
          ) : (
            <button type="button" aria-label={`Rename project: ${projectTitle || 'Custom STEAM Builder'}`}
              onClick={() => {
                setTempTitle(projectTitle);
                setIsEditingTitle(true);
              }}
              className="group flex items-center gap-1.5 cursor-pointer px-2 py-1 rounded hover:bg-white/10 transition-colors"
              title="Click to rename project"
            >
              <span className="text-sm font-semibold text-white whitespace-nowrap">
                {projectTitle || 'Custom STEAM Builder'}
              </span>
              <span className="text-[10px] text-[#aebadd] group-hover:text-[#aebadd] font-mono">
                (Edit)
              </span>
            </button>
          )}
        </div>

      </div>

      {/* Center: Canvas Controls (Zoom, Grid, Reset) */}
      <div className="hidden md:flex items-center gap-1 bg-[#0a1533]/10 border border-[#22335f]/80 rounded-lg p-1">
        <button aria-label="Undo last canvas action (Ctrl+Z)"
          onClick={onUndo}
          disabled={!canUndo}
          className={cn(
            "p-1.5 rounded transition-colors flex items-center gap-1 text-xs",
            canUndo ? "text-[#c3cdea] hover:text-white hover:bg-white/10" : "text-[#8fa0c9] cursor-not-allowed"
          )}
          title="Undo last canvas action (Ctrl+Z)"
        >
          <Undo2 className="w-3.5 h-3.5" />
        </button>
        <button aria-label="Redo canvas action (Ctrl+Y / Ctrl+Shift+Z)"
          onClick={onRedo}
          disabled={!canRedo}
          className={cn(
            "p-1.5 rounded transition-colors flex items-center gap-1 text-xs",
            canRedo ? "text-[#c3cdea] hover:text-white hover:bg-white/10" : "text-[#8fa0c9] cursor-not-allowed"
          )}
          title="Redo canvas action (Ctrl+Y / Ctrl+Shift+Z)"
        >
          <Redo2 className="w-3.5 h-3.5" />
        </button>

        <div className="w-px h-4 bg-white/10 mx-1" />

        <button aria-label="Zoom Out"
          onClick={onZoomOut}
          className="p-1.5 rounded text-[#aebadd] hover:text-white hover:bg-white/10 transition-colors"
          title="Zoom Out"
        >
          <ZoomOut className="w-3.5 h-3.5" />
        </button>
        <span 
          onClick={onResetZoom}
          className="text-xs font-mono text-[#c3cdea] px-1.5 cursor-pointer hover:text-[#ffb37a] select-none"
          title="Reset Zoom to 100%"
        >
          {Math.round(zoom * 100)}%
        </span>
        <button aria-label="Zoom In"
          onClick={onZoomIn}
          className="p-1.5 rounded text-[#aebadd] hover:text-white hover:bg-white/10 transition-colors"
          title="Zoom In"
        >
          <ZoomIn className="w-3.5 h-3.5" />
        </button>

        <div className="w-px h-4 bg-white/10 mx-1" />

        <button aria-pressed={snapToGrid} aria-label={`Toggle Snap to Grid (${gridSize}px)`}
          onClick={onToggleSnap}
          className={cn(
            "p-1.5 rounded transition-colors text-xs flex items-center gap-1",
            snapToGrid 
              ? "bg-[#ff5a00]/15 text-[#ff8a3d] border border-[#ff5a00]/40" 
              : "text-[#aebadd] hover:text-white hover:bg-white/10"
          )}
          title={`Toggle Snap to Grid (${gridSize}px)`}
        >
          <Grid className="w-3.5 h-3.5" />
          <span className="text-[10px] hidden xl:inline">Snap ({gridSize}px)</span>
        </button>

        <button aria-label="Clear / Reset Workspace"
          onClick={onResetCanvas}
          className="p-1.5 rounded text-[#aebadd] hover:text-red-400 hover:bg-white/10 transition-colors"
          title="Clear / Reset Workspace"
        >
          <RotateCcw className="w-3.5 h-3.5" />
        </button>

        <div className="w-px h-4 bg-white/10 mx-1" />

        {/* Canvas Theme Toggle (White Workbench vs Dark Blueprint) */}
        {onToggleCanvasTheme && (
          <button aria-pressed={canvasTheme === 'dark'} aria-label="Toggle Canvas Theme (White Canvas / Dark Blueprint) [Press T]"
            onClick={onToggleCanvasTheme}
            className={cn(
              "px-2 py-1 rounded text-xs flex items-center gap-1.5 transition-all font-semibold",
              canvasTheme === 'white'
                ? "bg-amber-500/20 text-amber-300 border border-amber-500/40"
                : "text-[#aebadd] hover:text-white hover:bg-white/10"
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
                <Moon className="w-3.5 h-3.5 text-[#ff8a3d]" />
                <span className="text-[11px] hidden xl:inline">Dark Canvas</span>
              </>
            )}
          </button>
        )}

        <div className="w-px h-4 bg-white/10 mx-1" />

        {/* Left Sidebar (Component Library) Toggle */}
        {onToggleLeftSidebar && (
          <button aria-expanded={isLeftSidebarOpen} aria-label={isLeftSidebarOpen ? "Hide Component Library (Left Bar) [Press []" : "Show Component Library (Left Bar) [Press []"}
            onClick={onToggleLeftSidebar}
            className={cn(
              "p-1.5 rounded text-xs flex items-center gap-1 transition-all",
              isLeftSidebarOpen 
                ? "bg-[#ff5a00]/15 text-[#ff8a3d] border border-[#ff5a00]/40" 
                : "text-[#aebadd] hover:text-white hover:bg-white/10"
            )}
            title={isLeftSidebarOpen ? "Hide Component Library (Left Bar) [Press []" : "Show Component Library (Left Bar) [Press []"}
          >
            <PanelLeft className="w-3.5 h-3.5" />
            <span className="text-[10px] hidden 2xl:inline">Left Bar</span>
          </button>
        )}

        {/* Right Sidebar (Inspector & Code) Toggle */}
        {onToggleRightSidebar && (
          <button aria-expanded={isRightSidebarOpen} aria-label={isRightSidebarOpen ? "Hide Inspector & Code (Right Bar) [Press ]]" : "Show Inspector & Code (Right Bar) [Press ]]" }
            onClick={onToggleRightSidebar}
            className={cn(
              "p-1.5 rounded text-xs flex items-center gap-1 transition-all",
              isRightSidebarOpen 
                ? "bg-[#ff5a00]/15 text-[#ff8a3d] border border-[#ff5a00]/40" 
                : "text-[#aebadd] hover:text-white hover:bg-white/10"
            )}
            title={isRightSidebarOpen ? "Hide Inspector & Code (Right Bar) [Press ]]" : "Show Inspector & Code (Right Bar) [Press ]]" }
          >
            <PanelRight className="w-3.5 h-3.5" />
            <span className="text-[10px] hidden 2xl:inline">Right Bar</span>
          </button>
        )}

        {/* Full Canvas Zen Maximize Toggle */}
        {onToggleMaximizeCanvas && (
          <button aria-pressed={!isLeftSidebarOpen && !isRightSidebarOpen} aria-label={(!isLeftSidebarOpen && !isRightSidebarOpen) ? "Restore Sidebars [\\ or Shift+F]" : "Maximize Canvas (Hide Both Sidebars) [\\ or Shift+F]"}
            onClick={onToggleMaximizeCanvas}
            className={cn(
              "p-1.5 rounded transition-all",
              (!isLeftSidebarOpen && !isRightSidebarOpen)
                ? "bg-[#12265c]/10 text-white border border-[#2a3d70]/30"
                : "text-[#aebadd] hover:text-white hover:bg-white/10"
            )}
            title={(!isLeftSidebarOpen && !isRightSidebarOpen) ? "Restore Sidebars [\\ or Shift+F]" : "Maximize Canvas (Hide Both Sidebars) [\\ or Shift+F]"}
          >
            {(!isLeftSidebarOpen && !isRightSidebarOpen) ? (
              <Minimize2 className="w-3.5 h-3.5 text-[#9fc0ff]" />
            ) : (
              <Maximize2 className="w-3.5 h-3.5" />
            )}
          </button>
        )}
      </div>

      {/* Right: Actions (Save, Compile/Run Simulation, Settings) */}
      <div className="flex items-center gap-2.5">
        {/* Saved Projects Button */}
        {onOpenProjects && (
          <button aria-label="Open saved projects"
            onClick={onOpenProjects}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all border bg-white/10 hover:bg-white/10 border-[#2a3d70] text-white"
            title="Browse your saved projects"
          >
            <FolderOpen className="w-3.5 h-3.5 text-[#aebadd]" />
            <span>Projects</span>
          </button>
        )}

        {/* Save Button */}
        <button aria-label="Save project to your saved projects"
          onClick={onSave}
          disabled={isSaving}
          className={cn(
            "flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all border",
            saveSuccess
              ? "bg-emerald-500/20 border-emerald-500/40 text-emerald-300"
              : "bg-white/10 hover:bg-white/10 border-[#2a3d70] text-white hover:text-white"
          )}
          title="Save project to your saved projects (Ctrl+S)"
        >
          {saveSuccess ? (
            <>
              <Check className="w-3.5 h-3.5 text-emerald-400" />
              <span>Saved!</span>
            </>
          ) : (
            <>
              <Save className="w-3.5 h-3.5 text-[#aebadd]" />
              <span>{isSaving ? 'Saving...' : 'Save'}</span>
            </>
          )}
        </button>

        {/* Prominent Compile Circuit / Run Simulation Button */}
        <button aria-label={isSimulating ? "Stop Simulation" : "Compile Circuit & Run Simulation"}
          onClick={onToggleSimulation}
          disabled={isCompiling}
          className={cn(
            "flex items-center gap-2 px-4 py-1.5 rounded-lg text-xs font-bold transition-all shadow-md",
            isSimulating
              ? "bg-gradient-to-r from-[#16324a] to-[#0c2236] hover:from-[#1e4565] hover:to-[#16324a] text-white shadow-[#16324a]/30"
              : "bg-gradient-to-r from-[#ff5a00] to-[#e64a00] hover:from-[#ff6d1f] hover:to-[#f05200] text-white shadow-[#ff5a00]/30 active:scale-95"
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
          <button aria-label="Arduino Library Manager (OneWire, Servo, DHT, LiquidCrystal_I2C, NewPing...)"
            onClick={onOpenLibraries}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0a1533] hover:bg-white/10 border border-[#2a3d70] text-white hover:text-white text-xs font-semibold transition-all shadow-xs cursor-pointer"
            title="Arduino Library Manager (OneWire, Servo, DHT, LiquidCrystal_I2C, NewPing...)"
          >
            <BookOpen className="w-3.5 h-3.5 text-[#ff8a3d]" />
            <span className="hidden sm:inline">Libraries</span>
            <span className="text-[10px] bg-[#ff5a00]/10 text-white px-1.5 py-0.2 rounded font-mono font-bold">
              ZIP
            </span>
          </button>
        )}

        {/* Keyboard Shortcuts Button */}
        {onOpenShortcuts && (
          <button aria-label="Keyboard Shortcuts (? or Shift+/)"
            onClick={onOpenShortcuts}
            className="p-2 rounded-lg text-[#aebadd] hover:text-[#ffb37a] hover:bg-white/10 border border-[#22335f] transition-colors flex items-center gap-1.5"
            title="Keyboard Shortcuts (? or Shift+/)"
          >
            <Keyboard className="w-4 h-4" />
            <span className="text-[10px] font-mono font-medium hidden 2xl:inline text-[#aebadd]">?</span>
          </button>
        )}

        {/* Settings Icon */}
        <button aria-label="Workspace Settings & Preferences"
          onClick={onOpenSettings}
          className="p-2 rounded-lg text-[#aebadd] hover:text-white hover:bg-white/10 border border-[#22335f] transition-colors"
          title="Workspace Settings & Preferences"
        >
          <Settings className="w-4 h-4" />
        </button>
      </div>
    </header>
  );
};
