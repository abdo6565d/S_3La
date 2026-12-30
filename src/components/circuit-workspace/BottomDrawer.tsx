import React, { useState, useEffect, useRef } from 'react';
import {
  ChevronRight, ChevronLeft, Terminal, Activity,
  Trash2, Play, Square, Radio
} from 'lucide-react';
import { cn } from '../../lib/utils';
import { SimulationLog, SimulationState } from '../../types/circuitWorkspace';
import { VirtualSerialMonitor } from './VirtualSerialMonitor';
import { LogicAnalyzerPanel } from './LogicAnalyzerPanel';

interface BottomDrawerProps {
  embedded?: boolean;
  isOpen: boolean;
  onToggleOpen: () => void;
  isSimulating: boolean;
  onToggleSimulation: () => void;
  logs: SimulationLog[];
  onClearLogs: () => void;
  simulationState: SimulationState;
  zoom: number;
  /** Boards on the canvas, for the per-Arduino Serial Monitor selector. */
  mcuOptions?: Array<{ id: string; label: string }>;
}

/**
 * Simulation console as a medium collapsible panel on the far right:
 * Logs / Serial Monitor / Logic Analyzer. The canvas keeps the full
 * height of the workspace; nothing sits in a strip underneath it.
 */
export const BottomDrawer: React.FC<BottomDrawerProps> = ({
  embedded,
  isOpen,
  onToggleOpen,
  isSimulating,
  onToggleSimulation,
  logs,
  onClearLogs,
  simulationState,
  zoom,
  mcuOptions
}) => {
  const [activeTab, setActiveTab] = useState<'console' | 'serialMonitor' | 'logicAnalyzer'>('console');
  const [autoScroll, setAutoScroll] = useState(true);
  const logContainerRef = useRef<HTMLDivElement>(null);

  // Auto-scroll logs to bottom
  useEffect(() => {
    if (autoScroll && logContainerRef.current) {
      logContainerRef.current.scrollTop = logContainerRef.current.scrollHeight;
    }
  }, [logs, autoScroll]);

  if (!isOpen) {
    return (
      <button aria-label="Open Simulation Console (Logs / Serial Monitor / Logic Analyzer)"
        onClick={onToggleOpen}
        title="Open Simulation Console (Logs / Serial Monitor / Logic Analyzer)"
        className="absolute right-0 top-40 z-30 flex items-center gap-1 px-1.5 py-3 bg-slate-900/95 hover:bg-sky-600 text-slate-300 hover:text-white border-y border-l border-slate-700 hover:border-sky-500 rounded-l-lg shadow-xl backdrop-blur-md transition-all group"
      >
        <ChevronLeft className="w-3.5 h-3.5 text-slate-400 group-hover:text-white" />
        <span className="text-[10px] font-bold tracking-wider uppercase [writing-mode:vertical-lr] text-slate-300 group-hover:text-white">
          Console
        </span>
        <Terminal className="w-4 h-4 text-sky-400 group-hover:text-white" />
      </button>
    );
  }

  return (
    <aside className={`${embedded ? "w-full flex-1 min-h-0" : "w-[340px] shrink-0 h-full border-l"} bg-slate-950 border-slate-800 select-none z-20 flex flex-col overflow-hidden`}>
      {/* Panel header: title, run state, collapse */}
      <div className="px-3 py-2 bg-slate-900 border-b border-slate-800 flex flex-wrap items-center gap-2 text-xs shrink-0">
        <div className="flex items-center gap-2 flex-wrap">
          <span className="flex items-center gap-1.5 font-bold text-slate-200">
            <Terminal className="w-4 h-4 text-sky-400" />
            <span>Simulation Console</span>
          </span>

          {/* Running Status Indicator */}
          <div className="flex items-center gap-2 px-2 py-0.5 rounded-full bg-slate-950 border border-slate-800">
            <span className={cn(
              "w-2 h-2 rounded-full transition-colors",
              isSimulating ? "bg-emerald-400 animate-pulse shadow-sm shadow-emerald-400" : "bg-slate-600"
            )} />
            <span className={cn(
              "text-[10px] font-bold uppercase tracking-wider",
              isSimulating ? "text-emerald-400" : "text-slate-400"
            )}>
              {isSimulating ? 'Simulation: Running' : 'Simulation: Idle'}
            </span>
          </div>

          {/* Logs / Serial Monitor / Logic Analyzer tabs */}
            <div className="flex items-center bg-slate-950 rounded-lg p-0.5 border border-slate-800 text-[11px]">
              <button
                onClick={() => setActiveTab('console')}
                className={cn(
                  "px-2.5 py-0.5 rounded font-medium transition-all flex items-center gap-1",
                  activeTab === 'console' ? "bg-slate-800 text-sky-400" : "text-slate-400 hover:text-slate-200"
                )}
              >
                <Terminal className="w-3 h-3" />
                <span>Logs ({logs.length})</span>
              </button>
              <button
                onClick={() => setActiveTab('serialMonitor')}
                className={cn(
                  "px-2.5 py-0.5 rounded font-medium transition-all flex items-center gap-1",
                  activeTab === 'serialMonitor' ? "bg-slate-800 text-sky-400" : "text-slate-400 hover:text-slate-200"
                )}
              >
                <Radio className="w-3 h-3" />
                <span>Serial Monitor</span>
              </button>
              <button
                onClick={() => setActiveTab('logicAnalyzer')}
                className={cn(
                  "px-2.5 py-0.5 rounded font-medium transition-all flex items-center gap-1",
                  activeTab === 'logicAnalyzer' ? "bg-slate-800 text-sky-400" : "text-slate-400 hover:text-slate-200"
                )}
              >
                <Activity className="w-3 h-3" />
                <span>Logic Analyzer</span>
              </button>

            </div>
        </div>

        {/* Metrics & controls */}
        <div className="flex items-center gap-2 flex-wrap ml-auto">
          {/* Performance Metrics: GPU Load, CPU Clock, Zoom */}
          <div className="flex items-center gap-2 font-mono text-[10px] text-slate-400">
            <span title="Virtual GPU Hardware Load">
              GPU: <span className="text-slate-200">{simulationState.metrics.gpuLoad}%</span>
            </span>
            <span title="MCU Clock Frequency">
              MCU: <span className="text-slate-200">{simulationState.metrics.clockSpeedMhz} MHz</span>
            </span>
            <span title="Simulation Loop FPS">
              FPS: <span className="text-emerald-400">{simulationState.metrics.fps}</span>
            </span>
            <span title="Current Canvas Zoom">
              Zoom: <span className="text-slate-200">{Math.round(zoom * 100)}%</span>
            </span>
            {Object.entries(simulationState.avometerReadouts || {}).map(([id, r]: [string, any], i) => (
              <span key={id} className="px-2 py-0.5 rounded bg-amber-500/10 border border-amber-500/30 text-amber-300 font-bold" title="DMM Readout">
                DMM{i + 1} ({r.mode}): <span className="font-mono text-white">{r.displayString}</span>
              </span>
            ))}
          </div>

          {/* Quick Actions */}
          {activeTab === 'console' && (
            <div className="flex items-center gap-1.5">
              <button aria-label="Toggle log auto-scrolling"
                onClick={() => setAutoScroll(!autoScroll)}
                className={cn(
                  "px-2 py-0.5 rounded text-[10px] font-mono border",
                  autoScroll ? "bg-sky-500/10 text-sky-400 border-sky-500/30" : "text-slate-500 border-slate-800"
                )}
                title="Toggle log auto-scrolling"
              >
                Auto-scroll
              </button>
              <button aria-label="Clear console output"
                onClick={onClearLogs}
                className="p-1 rounded text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
                title="Clear console output"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {!embedded && (<button aria-label="Hide console panel"
            onClick={onToggleOpen}
            title="Hide console panel"
            className="p-1 rounded text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
          >
            <ChevronRight className="w-4 h-4" />
          </button>)}

          {/* Play / Stop Toggle Button */}
          <button
            onClick={onToggleSimulation}
            className={cn(
              "flex items-center gap-1 px-2.5 py-1 rounded text-[11px] font-bold text-white transition-all",
              isSimulating ? "bg-rose-600 hover:bg-rose-500" : "bg-sky-600 hover:bg-sky-500"
            )}
          >
            {isSimulating ? (
              <>
                <Square className="w-3 h-3 fill-current" />
                <span>Stop</span>
              </>
            ) : (
              <>
                <Play className="w-3 h-3 fill-current" />
                <span>Run</span>
              </>
            )}
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-hidden flex min-h-0">
          {activeTab === 'console' ? (
            /* TAB 1: REAL-TIME CONSOLE LOGS */
            <div
              ref={logContainerRef}
              className="flex-1 p-3 overflow-y-auto font-mono text-[11px] space-y-1 bg-slate-950 selection:bg-sky-500/30"
            >
              {logs.length === 0 ? (
                <div className="text-slate-600 py-6 text-center space-y-1">
                  <Terminal className="w-6 h-6 mx-auto text-slate-700" />
                  <p>Simulation console ready. Click "Compile Circuit" or "Run" to begin execution.</p>
                </div>
              ) : (
                logs.map(log => {
                  const levelClasses: Record<string, string> = {
                    info: 'text-sky-400',
                    read: 'text-emerald-400 font-semibold',
                    pin: 'text-yellow-400',
                    warn: 'text-amber-400',
                    error: 'text-rose-400 font-bold'
                  };

                  return (
                    <div key={log.id} className="flex items-start gap-2 leading-relaxed hover:bg-white/[0.02] px-1 rounded">
                      <span className="text-slate-600 select-none shrink-0">
                        [{log.timestamp}]
                      </span>
                      <span className={cn("uppercase text-[10px] px-1 rounded bg-slate-900 border border-slate-800 shrink-0", levelClasses[log.level])}>
                        {log.level}
                      </span>
                      <span className={cn("flex-1", log.level === 'error' ? 'text-rose-300' : 'text-slate-300')}>
                        {log.message}
                      </span>
                    </div>
                  );
                })
              )}
            </div>
          ) : activeTab === 'serialMonitor' ? (
            /* TAB 2: VIRTUAL SERIAL MONITOR */
            <VirtualSerialMonitor isSimulating={isSimulating} onToggleSimulation={onToggleSimulation} mcuOptions={mcuOptions} />
          ) : activeTab === 'logicAnalyzer' ? (
            /* TAB 3: LOGIC ANALYZER */
            <LogicAnalyzerPanel simulationState={simulationState} isSimulating={isSimulating} />
          ) : null}
      </div>
    </aside>
  );
};
