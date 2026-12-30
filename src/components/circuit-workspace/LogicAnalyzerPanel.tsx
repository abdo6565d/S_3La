import React, { useState, useEffect, useRef } from 'react';
import { Activity, Play, Pause, Trash2, CheckSquare, Square as SquareIcon, Sliders, Zap } from 'lucide-react';
import { cn } from '../../lib/utils';
import { SimulationState } from '../../types/circuitWorkspace';

interface LogicAnalyzerPanelProps {
  simulationState: SimulationState;
  isSimulating: boolean;
}

interface PinHistoryEntry {
  tick: number;
  value: number; // 0 or 1
}

const DEFAULT_MONITORED_PINS = ['2', '3', '8', '9', '10', '13'];
const AVAILABLE_PINS = ['2', '3', '4', '5', '6', '7', '8', '9', '10', '11', '12', '13', 'A0', 'A1', 'A2', 'A3', 'A4', 'A5'];

export const LogicAnalyzerPanel: React.FC<LogicAnalyzerPanelProps> = ({
  simulationState,
  isSimulating
}) => {
  const [selectedPins, setSelectedPins] = useState<string[]>(DEFAULT_MONITORED_PINS);
  const [isCapturing, setIsCapturing] = useState<boolean>(true);
  const [historyBuffer, setHistoryBuffer] = useState<Record<string, PinHistoryEntry[]>>({});
  const maxHistoryLength = 60;

  // Track pin values over simulation ticks
  useEffect(() => {
    if (!isSimulating || !isCapturing || !simulationState.mcuPins) return;

    const currentTick = simulationState.tick;

    setHistoryBuffer(prev => {
      const nextBuffer = { ...prev };

      selectedPins.forEach(pinKey => {
        const pinData = simulationState.mcuPins?.[pinKey];
        const val = pinData ? pinData.digitalValue : 0;

        const existing = nextBuffer[pinKey] || [];
        // Avoid duplicate tick entry
        if (existing.length === 0 || existing[existing.length - 1].tick !== currentTick) {
          const updated = [...existing, { tick: currentTick, value: val }];
          if (updated.length > maxHistoryLength) {
            updated.shift();
          }
          nextBuffer[pinKey] = updated;
        }
      });

      return nextBuffer;
    });
  }, [simulationState.tick, simulationState.mcuPins, isSimulating, isCapturing, selectedPins]);

  const togglePinSelection = (pin: string) => {
    setSelectedPins(prev => 
      prev.includes(pin) ? prev.filter(p => p !== pin) : [...prev, pin]
    );
  };

  const clearWaveforms = () => {
    setHistoryBuffer({});
  };

  return (
    <div className="flex-1 flex flex-col h-full bg-slate-950 font-mono text-xs select-none">
      {/* Top Toolbar */}
      <div className="h-10 px-4 bg-slate-900 border-b border-slate-800 flex items-center justify-between shrink-0">
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-1.5 text-sky-400 font-bold">
            <Activity className="w-4 h-4" />
            <span>Logic Analyzer (Multi-Channel Digital Scope)</span>
          </div>
          <div className="w-px h-4 bg-slate-800" />
          <span className="text-[11px] text-slate-400">
            {isSimulating ? (isCapturing ? 'Capturing live signal...' : 'Capture Paused') : 'Waiting for Simulation Start'}
          </span>
        </div>

        {/* Controls */}
        <div className="flex items-center gap-2">
          <button
            onClick={() => setIsCapturing(!isCapturing)}
            className={cn(
              "px-2.5 py-1 rounded text-[11px] font-bold flex items-center gap-1 transition-all border",
              isCapturing 
                ? "bg-amber-500/10 border-amber-500/30 text-amber-300 hover:bg-amber-500/20" 
                : "bg-emerald-500/10 border-emerald-500/30 text-emerald-300 hover:bg-emerald-500/20"
            )}
          >
            {isCapturing ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />}
            <span>{isCapturing ? 'Pause Capture' : 'Resume'}</span>
          </button>

          <button aria-label="Clear Waveform History"
            onClick={clearWaveforms}
            className="p-1.5 rounded bg-slate-800 text-slate-300 hover:text-white hover:bg-slate-700 transition-colors"
            title="Clear Waveform History"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Main Body: Pin Channel Selector & Waveform Canvas */}
      <div className="flex-1 flex overflow-hidden">
        {/* Left Sidebar: Pin Toggles */}
        <div className="w-48 bg-slate-900/60 border-r border-slate-800 p-3 overflow-y-auto space-y-2 shrink-0">
          <span className="text-[10px] uppercase font-bold tracking-wider text-slate-400 block mb-1">
            Active Channels ({selectedPins.length})
          </span>
          <div className="grid grid-cols-2 gap-1.5">
            {AVAILABLE_PINS.map(pin => {
              const isSelected = selectedPins.includes(pin);
              const pinState = simulationState.mcuPins?.[pin];
              const currentVal = pinState ? pinState.digitalValue : 0;

              return (
                <button
                  key={pin}
                  onClick={() => togglePinSelection(pin)}
                  className={cn(
                    "px-2 py-1.5 rounded-lg border text-left flex items-center justify-between transition-all",
                    isSelected 
                      ? "bg-sky-500/15 border-sky-500/40 text-sky-200" 
                      : "bg-slate-950 border-slate-800 text-slate-400 hover:border-slate-700"
                  )}
                >
                  <span className="font-bold">Pin {pin}</span>
                  <div className="flex items-center gap-1">
                    {isSimulating && (
                      <span className={cn(
                        "w-2 h-2 rounded-full",
                        currentVal === 1 ? "bg-emerald-400 animate-pulse" : "bg-slate-700"
                      )} />
                    )}
                    <span className={cn(
                      "text-[10px] font-mono px-1 rounded",
                      currentVal === 1 ? "text-emerald-400 bg-emerald-950" : "text-slate-500 bg-slate-900"
                    )}>
                      {currentVal}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Right Area: Waveform Visualization Canvas */}
        <div className="flex-1 bg-slate-950 p-4 overflow-x-auto overflow-y-auto flex flex-col space-y-4">
          {!isSimulating ? (
            <div className="flex-1 flex flex-col items-center justify-center text-slate-600 space-y-2">
              <Activity className="w-8 h-8 text-slate-700 animate-pulse" />
              <p>Logic Analyzer is ready. Click "Run" on the simulation to record digital pin waveforms.</p>
            </div>
          ) : selectedPins.length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center text-slate-500 space-y-1">
              <p>No digital channels selected.</p>
              <p className="text-[11px] text-slate-600">Select one or more pins from the left channel panel to inspect square wave signals.</p>
            </div>
          ) : (
            <div className="space-y-3">
              {selectedPins.map(pin => {
                const history = historyBuffer[pin] || [];
                const currentVal = simulationState.mcuPins?.[pin]?.digitalValue ?? 0;

                return (
                  <div key={pin} className="bg-slate-900/80 border border-slate-800/80 rounded-xl p-3 space-y-1.5 shadow-inner">
                    {/* Channel Header */}
                    <div className="flex items-center justify-between text-xs">
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-sky-400 px-1.5 py-0.5 rounded bg-sky-950 border border-sky-800/50">
                          CH: PIN {pin}
                        </span>
                        <span className="text-[10px] text-slate-400">
                          Mode: {simulationState.mcuPins?.[pin]?.mode || 'OUTPUT'}
                        </span>
                      </div>
                      <div className="flex items-center gap-3">
                        <span className="text-[10px] text-slate-400">Level:</span>
                        <span className={cn(
                          "px-2 py-0.5 rounded font-bold text-[10px]",
                          currentVal === 1 ? "bg-emerald-500/20 text-emerald-300 border border-emerald-500/40" : "bg-slate-800 text-slate-400 border border-slate-700"
                        )}>
                          {currentVal === 1 ? 'HIGH (5V)' : 'LOW (0V)'}
                        </span>
                      </div>
                    </div>

                    {/* SVG Waveform Graph */}
                    <div className="h-16 w-full bg-slate-950 rounded-lg border border-slate-800/60 relative overflow-hidden flex items-center px-2">
                      {/* Grid background lines */}
                      <div className="absolute inset-0 grid grid-cols-12 pointer-events-none opacity-20">
                        {Array.from({ length: 12 }).map((_, i) => (
                          <div key={i} className="border-r border-slate-700 h-full" />
                        ))}
                      </div>
                      <div className="absolute inset-x-0 top-1/2 border-t border-slate-800 pointer-events-none" />

                      {history.length < 2 ? (
                        <div className="w-full text-center text-slate-600 text-[10px]">
                          Accumulating samples... ({history.length}/{maxHistoryLength})
                        </div>
                      ) : (
                        <svg className="w-full h-full overflow-visible" viewBox={`0 0 ${maxHistoryLength} 40`} preserveAspectRatio="none">
                          {/* Draw square wave path */}
                          <path
                            d={history.reduce((acc, pt, idx, arr) => {
                              const x = idx;
                              const y = pt.value === 1 ? 8 : 32; // 8px for HIGH, 32px for LOW
                              if (idx === 0) return `M ${x} ${y}`;
                              const prev = arr[idx - 1];
                              const prevY = prev.value === 1 ? 8 : 32;
                              // Square wave transition step
                              return `${acc} L ${x} ${prevY} L ${x} ${y}`;
                            }, '')}
                            fill="none"
                            stroke="#38bdf8"
                            strokeWidth="2"
                            className="drop-shadow-[0_0_6px_rgba(56,189,248,0.5)]"
                          />
                        </svg>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
