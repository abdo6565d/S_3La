import React, { useState, useEffect, useRef } from 'react';
import { 
  ChevronUp, ChevronDown, Terminal, Sliders, Activity, 
  Trash2, Play, Square, Cpu, Eye, Radio, Sun, Thermometer,
  Zap, Bell, RotateCcw, AlertTriangle, CheckCircle2, RotateCw, Compass
} from 'lucide-react';
import { cn } from '../../lib/utils';
import { SimulationLog, SimulationState, PlacedComponent, CircuitWire } from '../../types/circuitWorkspace';
import { VirtualSerialMonitor } from './VirtualSerialMonitor';
import { LogicAnalyzerPanel } from './LogicAnalyzerPanel';
import { CircuitDiagnosticInspector } from './CircuitDiagnosticInspector';

interface BottomDrawerProps {
  isSimulating: boolean;
  onToggleSimulation: () => void;
  logs: SimulationLog[];
  onClearLogs: () => void;
  simulationState: SimulationState;
  zoom: number;
  placedComponents: PlacedComponent[];
  wires: CircuitWire[];
}

export const BottomDrawer: React.FC<BottomDrawerProps> = ({
  isSimulating,
  onToggleSimulation,
  logs,
  onClearLogs,
  simulationState,
  zoom,
  placedComponents,
  wires
}) => {
  const [isExpanded, setIsExpanded] = useState(true);
  const [activeTab, setActiveTab] = useState<'console' | 'serialMonitor' | 'logicAnalyzer' | 'diagnostics'>('console');
  const [autoScroll, setAutoScroll] = useState(true);
  const logContainerRef = useRef<HTMLDivElement>(null);

  // Auto-scroll logs to bottom
  useEffect(() => {
    if (autoScroll && logContainerRef.current) {
      logContainerRef.current.scrollTop = logContainerRef.current.scrollHeight;
    }
  }, [logs, autoScroll]);

  return (
    <footer className={cn(
      "bg-slate-950 border-t border-slate-800 transition-all duration-200 select-none z-30 flex flex-col shrink-0",
      isExpanded ? "h-64 sm:h-72" : "h-10"
    )}>
      {/* Drawer Control Bar & Status Header */}
      <div className="h-10 px-4 bg-slate-900 border-b border-slate-800 flex items-center justify-between text-xs shrink-0">
        {/* Left: Simulation State Indicator & Tab Switcher */}
        <div className="flex items-center gap-3">
          <button
            onClick={() => setIsExpanded(!isExpanded)}
            className="flex items-center gap-1.5 font-bold text-slate-200 hover:text-white"
          >
            {isExpanded ? <ChevronDown className="w-4 h-4 text-sky-400" /> : <ChevronUp className="w-4 h-4 text-sky-400" />}
            <span>Simulation Console</span>
          </button>

          <div className="w-px h-4 bg-slate-800" />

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

          {/* Console / Serial Monitor / Logic Analyzer / Sensor Controls / Diagnostics Sub-Tabs */}
          {isExpanded && (
            <div className="flex items-center bg-slate-950 rounded-lg p-0.5 border border-slate-800 text-[11px] ml-2">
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
              <button
                onClick={() => setActiveTab('diagnostics')}
                className={cn(
                  "px-2.5 py-0.5 rounded font-medium transition-all flex items-center gap-1",
                  activeTab === 'diagnostics' ? "bg-sky-500/20 text-sky-400 border border-sky-500/30" : "text-slate-400 hover:text-slate-200"
                )}
              >
                <Compass className="w-3 h-3 text-sky-400" />
                <span>Circuit Diagnostics</span>
              </button>

            </div>
          )}
        </div>

        {/* Right: Performance Metrics & Controls */}
        <div className="flex items-center gap-3">
          {/* Performance Metrics: GPU Load, CPU Clock, Zoom */}
          <div className="hidden md:flex items-center gap-3 font-mono text-[10px] text-slate-400 pr-2 border-r border-slate-800">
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
            {simulationState.avometerReadout && (
              <span className="px-2 py-0.5 rounded bg-amber-500/10 border border-amber-500/30 text-amber-300 font-bold" title="Active DMM Readout">
                DMM ({simulationState.avometerReadout.mode}): <span className="font-mono text-white">{simulationState.avometerReadout.displayString}</span>
              </span>
            )}
          </div>

          {/* Quick Actions */}
          {isExpanded && activeTab === 'console' && (
            <div className="flex items-center gap-1.5">
              <button
                onClick={() => setAutoScroll(!autoScroll)}
                className={cn(
                  "px-2 py-0.5 rounded text-[10px] font-mono border",
                  autoScroll ? "bg-sky-500/10 text-sky-400 border-sky-500/30" : "text-slate-500 border-slate-800"
                )}
                title="Toggle log auto-scrolling"
              >
                Auto-scroll
              </button>
              <button
                onClick={onClearLogs}
                className="p-1 rounded text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
                title="Clear console output"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* Play / Stop Toggle Button in Drawer */}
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

      {/* Drawer Body (Rendered when expanded) */}
      {isExpanded && (
        <div className="flex-1 overflow-hidden flex">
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
            <VirtualSerialMonitor isSimulating={isSimulating} onToggleSimulation={onToggleSimulation} />
          ) : activeTab === 'logicAnalyzer' ? (
            /* TAB 3: LOGIC ANALYZER */
            <LogicAnalyzerPanel simulationState={simulationState} isSimulating={isSimulating} />
          ) : activeTab === 'diagnostics' ? (
            /* TAB 4: CIRCUIT DIAGNOSTICS & NODE INSPECTOR */
            <CircuitDiagnosticInspector 
              placedComponents={placedComponents} 
              wires={wires} 
              simulationState={simulationState} 
              isSimulating={isSimulating} 
            />
          ) : null}
        </div>
      )}
    </footer>
  );
};
