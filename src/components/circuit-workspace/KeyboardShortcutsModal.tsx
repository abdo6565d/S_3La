import React from 'react';
import { X, Keyboard, Command, RotateCw, Trash2, Copy, Move, Play, Magnet, ZoomIn, ZoomOut, Palette } from 'lucide-react';

interface KeyboardShortcutsModalProps {
  isOpen: boolean;
  onClose: () => void;
}

interface ShortcutItem {
  keys: string[];
  description: string;
  category: 'Components' | 'Wiring' | 'Simulation' | 'Canvas';
}

const SHORTCUTS: ShortcutItem[] = [
  // Components
  { keys: ['Ctrl / ⌘', 'A'], description: 'Select all components (drag or Delete moves/removes the group)', category: 'Components' },
  { keys: ['Ctrl / ⌘', 'Click'], description: 'Add a component to the selection, click again to remove it', category: 'Components' },
  { keys: ['R'], description: 'Rotate selected component 90° clockwise', category: 'Components' },
  { keys: ['Shift', 'R'], description: 'Rotate component 90° counter-clockwise', category: 'Components' },
  { keys: ['Del / Backspace'], description: 'Delete selected component or wire', category: 'Components' },
  { keys: ['Ctrl / ⌘', 'D'], description: 'Duplicate selected component', category: 'Components' },
  { keys: ['Ctrl / ⌘', 'C'], description: 'Copy selected component', category: 'Components' },
  { keys: ['Ctrl / ⌘', 'V'], description: 'Paste component to canvas', category: 'Components' },
  { keys: ['↑', '↓', '←', '→'], description: 'Nudge selected component by grid step', category: 'Components' },
  { keys: ['Shift', 'Arrows'], description: 'Fine-tune nudge component by 2px', category: 'Components' },

  // Wiring & Bending
  { keys: ['Click Canvas'], description: 'Add bend point at cursor while routing wire', category: 'Wiring' },
  { keys: ['Backspace / ⌘Z'], description: 'Undo last placed bend point while wiring', category: 'Wiring' },
  { keys: ['Double Click'], description: 'Double-click on wire to insert new bend point', category: 'Wiring' },
  { keys: ['Drag Handles'], description: 'Drag bend handles or "+" midpoints to shape wire', category: 'Wiring' },
  { keys: ['M'], description: 'Toggle wire routing (90° Manhattan vs Curved)', category: 'Wiring' },
  { keys: ['1 - 8'], description: 'Quick-change wire color (1: Red 5V, 2: Black GND, 3: Blue Signal...)', category: 'Wiring' },
  { keys: ['Esc'], description: 'Cancel active wire draw or deselect element', category: 'Wiring' },

  // Simulation
  { keys: ['Space'], description: 'Start / Stop Circuit Physics Simulation', category: 'Simulation' },
  { keys: ['Ctrl / ⌘', 'Enter'], description: 'Compile circuit & Run simulation', category: 'Simulation' },

  // Canvas & Layout
  { keys: ['['], description: 'Toggle Left Sidebar (Component Library)', category: 'Canvas' },
  { keys: [']'], description: 'Toggle Right Sidebar (Inspector & Code Editor)', category: 'Canvas' },
  { keys: ['\\'], description: 'Maximize Canvas / Zen Mode (toggle both sidebars)', category: 'Canvas' },
  { keys: ['T'], description: 'Toggle Canvas Theme (White Workbench / Dark Tech)', category: 'Canvas' },
  { keys: ['G'], description: 'Toggle Grid Snapping ON / OFF', category: 'Canvas' },
  { keys: ['Shift', 'A'], description: 'Align all components into tidy rows (wires follow)', category: 'Canvas' },
  { keys: ['+ / ='], description: 'Zoom in canvas viewport', category: 'Canvas' },
  { keys: ['-'], description: 'Zoom out canvas viewport', category: 'Canvas' },
  { keys: ['0'], description: 'Reset zoom level to 100%', category: 'Canvas' },
  { keys: ['?'], description: 'Open this Keyboard Shortcuts cheat sheet', category: 'Canvas' },
];

export const KeyboardShortcutsModal: React.FC<KeyboardShortcutsModalProps> = ({
  isOpen,
  onClose
}) => {
  if (!isOpen) return null;

  const categories: Array<'Components' | 'Wiring' | 'Simulation' | 'Canvas'> = [
    'Components',
    'Wiring',
    'Simulation',
    'Canvas'
  ];

  return (
    <div role="dialog" aria-modal="true" aria-label="Keyboard shortcuts" 
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-md animate-in fade-in duration-200"
      onClick={onClose}
    >
      <div 
        className="w-full max-w-2xl bg-slate-900 border border-slate-700/80 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[85vh] animate-in zoom-in-95 duration-200"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-800 bg-slate-900/50">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-sky-500/20 border border-sky-500/30 flex items-center justify-center text-sky-400">
              <Keyboard className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-white tracking-tight flex items-center gap-2">
                Keyboard Shortcuts
                <span className="text-[10px] font-mono font-normal bg-slate-800 text-slate-400 px-2 py-0.5 rounded-full border border-slate-700">
                  STEAM Lab
                </span>
              </h2>
              <p className="text-xs text-slate-400">
                Speed up circuit assembly, wiring, and simulation control
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content list organized by category */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6 custom-scrollbar">
          {categories.map(cat => {
            const items = SHORTCUTS.filter(s => s.category === cat);
            return (
              <div key={cat} className="space-y-2.5">
                <div className="flex items-center gap-2 text-xs font-bold text-sky-400 uppercase tracking-wider">
                  <span>{cat}</span>
                  <div className="flex-1 h-px bg-slate-800" />
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                  {items.map((item, idx) => (
                    <div 
                      key={idx}
                      className="flex items-center justify-between gap-3 bg-slate-950/60 border border-slate-800/80 rounded-xl p-2.5 hover:border-slate-700 transition-colors"
                    >
                      <span className="text-xs text-slate-300">
                        {item.description}
                      </span>
                      <div className="flex items-center gap-1 shrink-0">
                        {item.keys.map((k, kIdx) => (
                          <kbd
                            key={kIdx}
                            className="inline-flex items-center justify-center min-w-[24px] px-1.5 py-0.5 text-[11px] font-mono font-semibold text-slate-200 bg-slate-800 border border-slate-700 rounded shadow-xs"
                          >
                            {k}
                          </kbd>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>

        {/* Footer */}
        <div className="px-6 py-3.5 border-t border-slate-800 bg-slate-950/70 flex items-center justify-between text-xs text-slate-400">
          <div className="flex items-center gap-1.5">
            <span>Tip: Press</span>
            <kbd className="px-1.5 py-0.5 text-[10px] font-mono bg-slate-800 border border-slate-700 rounded text-slate-300">?</kbd>
            <span>anytime to view shortcuts</span>
          </div>
          <button
            onClick={onClose}
            className="px-4 py-1.5 bg-slate-800 hover:bg-slate-700 text-white rounded-lg text-xs font-semibold transition-colors"
          >
            Got it (Esc)
          </button>
        </div>
      </div>
    </div>
  );
};
