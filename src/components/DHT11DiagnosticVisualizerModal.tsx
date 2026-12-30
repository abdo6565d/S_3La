import React, { useState, useEffect } from 'react';
import { 
  Activity, Thermometer, Droplets, Cpu, ShieldCheck, AlertTriangle, CheckCircle2, 
  RefreshCw, Play, Square, Terminal, X, Zap, Wifi, Layers
} from 'lucide-react';
import { cn } from '../lib/utils';
import type { CircuitWire, PlacedComponent } from '../types/circuitWorkspace';
import { deriveDht11ConnectionState } from './circuit-workspace/dht11Diagnostics';

interface DHT11DiagnosticVisualizerModalProps {
  isOpen: boolean;
  onClose: () => void;
  /** Actual canvas, so the connected state matches the real wiring/readings. */
  components?: PlacedComponent[];
  wires?: CircuitWire[];
  userCode?: string;
}

export const DHT11DiagnosticVisualizerModal: React.FC<DHT11DiagnosticVisualizerModalProps> = ({
  isOpen,
  onClose,
  components = [],
  wires = [],
  userCode = ''
}) => {
  // Connected state from the actual wiring (same net-following derivation
  // as the wiring diagnostics), never from this modal's own sliders: if
  // Serial is showing DHT readings, this must say Connected.
  const connection = deriveDht11ConnectionState(components, wires, userCode);
  const [simTemp, setSimTemp] = useState<number>(24.5);
  const [simHumidity, setSimHumidity] = useState<number>(55.0);
  const [configuredPin, setConfiguredPin] = useState<string>('8');
  const [isSimulating, setIsSimulating] = useState<boolean>(true);
  const [serialLogs, setSerialLogs] = useState<Array<{ id: string; time: string; text: string; type: 'info' | 'data' | 'warn' | 'error' }>>([
    { id: 'log-1', time: '00:00:01', text: 'DHT11 Sensor Initialized on Pin 8', type: 'info' },
    { id: 'log-2', time: '00:00:03', text: 'Humidity: 55.0%  |  Temperature: 24.5 °C', type: 'data' }
  ]);
  const [packetCount, setPacketCount] = useState<number>(2);
  const [lastReadStatus, setLastReadStatus] = useState<'OK' | 'NaN_ERROR' | 'TIMEOUT'>('OK');

  useEffect(() => {
    if (!isOpen) return;
    const dht = components.find(c => c.defId === 'dht11-sensor' || c.defId === 'dht11');
    if (dht) {
      const temp = Number(dht.properties?.sensorValue);
      const humidity = Number(dht.properties?.humidity);
      if (Number.isFinite(temp)) setSimTemp(temp);
      if (Number.isFinite(humidity)) setSimHumidity(humidity);
    }
    const pinNumber = connection.pin2_data.replace(/^D/i, '');
    if (/^\d+$/.test(pinNumber)) setConfiguredPin(pinNumber);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  // Simulation tick for serial stream packets
  useEffect(() => {
    if (!isOpen || !isSimulating) return;

    const interval = setInterval(() => {
      const now = new Date().toLocaleTimeString();
      const hasError = simTemp < -10 || simTemp > 80 || simHumidity < 0 || simHumidity > 100;
      const status = hasError ? 'NaN_ERROR' : 'OK';
      setLastReadStatus(status);

      let logEntry: { id: string; time: string; text: string; type: 'info' | 'data' | 'warn' | 'error' };
      if (status === 'NaN_ERROR') {
        logEntry = {
          id: `log-${Date.now()}`,
          time: now,
          text: 'Error: Failed to read from DHT sensor! (isnan() triggered)',
          type: 'error'
        };
      } else {
        logEntry = {
          id: `log-${Date.now()}`,
          time: now,
          text: `Humidity: ${simHumidity.toFixed(1)}%  |  Temperature: ${simTemp.toFixed(1)} °C`,
          type: 'data'
        };
      }

      setSerialLogs(prev => [...prev.slice(-30), logEntry]);
      setPacketCount(prev => prev + 1);
    }, 2000);

    return () => clearInterval(interval);
  }, [isOpen, isSimulating, simTemp, simHumidity]);

  if (!isOpen) return null;

  return (
    <div role="dialog" aria-modal="true" aria-label="DHT11 diagnostic visualizer" className="fixed inset-0 bg-slate-950/80 backdrop-blur-sm z-50 flex items-center justify-center p-4 animate-in fade-in">
      <div className="bg-slate-900 border border-slate-700/80 rounded-2xl w-full max-w-4xl overflow-hidden shadow-2xl flex flex-col max-h-[90vh]">
        
        {/* Header */}
        <div className="bg-gradient-to-r from-cyan-950 via-slate-900 to-indigo-950 p-5 border-b border-slate-800 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-cyan-500 to-blue-600 flex items-center justify-center shadow-lg shadow-cyan-500/30 text-white">
              <Thermometer className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-white flex items-center gap-2">
                DHT11 Sensor Diagnostic Visualizer & Dual-Stream Decoder
              </h2>
              <p className="text-xs text-slate-400">
                Isolates and monitors temperature (°C) and relative humidity (%) data streams in real-time
              </p>
            </div>
          </div>
          <button 
            onClick={onClose}
            className="text-slate-400 hover:text-white p-1.5 rounded-lg hover:bg-slate-800 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Live connection state from the canvas wiring */}
        <div className={cn(
          "px-5 py-2.5 border-b border-slate-800 text-xs font-semibold flex items-center gap-2 shrink-0",
          connection.connected ? "bg-emerald-500/10 text-emerald-300" : "bg-rose-500/10 text-rose-300"
        )}>
          {connection.connected ? <CheckCircle2 className="w-4 h-4" /> : <AlertTriangle className="w-4 h-4" />}
          {!connection.present
            ? 'No DHT11 on the canvas yet — pick the DHT11 template or add one from the library.'
            : connection.connected
              ? `DHT11 Connected — VCC ${connection.pin1_vcc}, DATA ${connection.pin2_data} (sketch reads ${connection.codeTargetPin}), GND ${connection.pin4_gnd}${connection.hasPullUpResistor ? `, ${connection.pullUpResistorValue} pull-up fitted` : ''}.`
              : `DHT11 Disconnected — VCC ${connection.pin1_vcc}, DATA ${connection.pin2_data} (sketch reads ${connection.codeTargetPin}), GND ${connection.pin4_gnd}. Check VCC->5V, GND->GND, DATA->${connection.codeTargetPin}.`}
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6 grid grid-cols-1 lg:grid-cols-3 gap-6">
          
          {/* Left Column: Live Sensor Simulation Knobs */}
          <div className="space-y-5">
            <div className="bg-slate-950 border border-slate-800 rounded-xl p-4 space-y-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-300 uppercase tracking-wider flex items-center gap-1.5">
                  <Activity className="w-3.5 h-3.5 text-cyan-400" />
                  Simulated Environment
                </span>
                <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-cyan-950 text-cyan-300 border border-cyan-800/60">
                  Pin D{configuredPin}
                </span>
              </div>

              {/* Temperature Slider */}
              <div className="space-y-2">
                <div className="flex justify-between text-xs">
                  <span className="text-slate-400 font-medium flex items-center gap-1">
                    <Thermometer className="w-3.5 h-3.5 text-rose-400" /> Temperature:
                  </span>
                  <span className="text-rose-300 font-bold font-mono">{simTemp.toFixed(1)} °C</span>
                </div>
                <input aria-label="Simulated temperature Celsius"
                  type="range"
                  min="-10"
                  max="60"
                  step="0.5"
                  value={simTemp}
                  onChange={(e) => setSimTemp(parseFloat(e.target.value))}
                  className="w-full accent-rose-500 bg-slate-800 rounded-lg cursor-pointer"
                />
              </div>

              {/* Humidity Slider */}
              <div className="space-y-2">
                <div className="flex justify-between text-xs">
                  <span className="text-slate-400 font-medium flex items-center gap-1">
                    <Droplets className="w-3.5 h-3.5 text-sky-400" /> Relative Humidity:
                  </span>
                  <span className="text-sky-300 font-bold font-mono">{simHumidity.toFixed(1)}%</span>
                </div>
                <input aria-label="Simulated humidity percent"
                  type="range"
                  min="0"
                  max="100"
                  step="1"
                  value={simHumidity}
                  onChange={(e) => setSimHumidity(parseFloat(e.target.value))}
                  className="w-full accent-sky-500 bg-slate-800 rounded-lg cursor-pointer"
                />
              </div>

              <div className="pt-2 border-t border-slate-800 flex items-center justify-between">
                <span className="text-xs text-slate-400 font-medium">Data Pin Config:</span>
                <select
                  value={configuredPin}
                  onChange={(e) => setConfiguredPin(e.target.value)}
                  className="bg-slate-900 border border-slate-700 text-white rounded-lg px-2.5 py-1 text-xs font-mono"
                >
                  <option value="2">Pin 2</option>
                  <option value="4">Pin 4</option>
                  <option value="8">Pin 8</option>
                  <option value="11">Pin 11</option>
                </select>
              </div>
            </div>

            {/* Health Status Box */}
            <div className={cn(
              "p-4 rounded-xl border flex items-start gap-3 transition-colors",
              lastReadStatus === 'OK' 
                ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-300"
                : "bg-rose-500/10 border-rose-500/30 text-rose-300"
            )}>
              {lastReadStatus === 'OK' ? (
                <ShieldCheck className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
              ) : (
                <AlertTriangle className="w-5 h-5 text-rose-400 shrink-0 mt-0.5" />
              )}
              <div className="space-y-1">
                <div className="text-xs font-bold uppercase tracking-wider">
                  {lastReadStatus === 'OK' ? 'Sensor Healthy & Syncing' : 'Read Failure (NaN)'}
                </div>
                <p className="text-[11px] opacity-90 leading-relaxed">
                  {lastReadStatus === 'OK' 
                    ? 'Dual-stream packet transmission active. Both temperature and humidity floating values are successfully parsed by dht.readTemperature() and dht.readHumidity().'
                    : 'Sensor parameter out of range or bus timeout. Check pull-up resistor or VCC/GND polarity.'}
                </p>
              </div>
            </div>
          </div>

          {/* Right Column: Serial Monitor Output Panel & Stream Visualizer */}
          <div className="lg:col-span-2 flex flex-col space-y-4">
            
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Terminal className="w-4 h-4 text-cyan-400" />
                <span className="text-xs font-bold text-slate-300 uppercase tracking-wider">Serial Monitor Stream (9600 Baud)</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-[10px] font-mono text-slate-400">Total Packets: {packetCount}</span>
                <button
                  onClick={() => setIsSimulating(!isSimulating)}
                  className={cn(
                    "px-3 py-1 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5",
                    isSimulating ? "bg-amber-500/20 text-amber-300 border border-amber-500/40" : "bg-emerald-500/20 text-emerald-300 border border-emerald-500/40"
                  )}
                >
                  {isSimulating ? <Square className="w-3 h-3 fill-current" /> : <Play className="w-3 h-3 fill-current" />}
                  <span>{isSimulating ? 'Pause Stream' : 'Resume Stream'}</span>
                </button>
              </div>
            </div>

            {/* Serial Logs Box */}
            <div className="flex-1 bg-slate-950 border border-slate-800 rounded-xl p-4 font-mono text-xs overflow-y-auto max-h-[300px] space-y-1.5 shadow-inner">
              {serialLogs.map(log => (
                <div key={log.id} className="flex items-start gap-2">
                  <span className="text-slate-600 select-none">[{log.time}]</span>
                  <span className={cn(
                    log.type === 'data' ? 'text-cyan-300 font-semibold' :
                    log.type === 'error' ? 'text-rose-400 font-bold' :
                    log.type === 'warn' ? 'text-amber-400' : 'text-slate-300'
                  )}>
                    {log.text}
                  </span>
                </div>
              ))}
            </div>

            {/* Dual Stream Decoupled Telemetry Cards */}
            <div className="grid grid-cols-2 gap-4">
              <div className="bg-slate-950 border border-slate-800 rounded-xl p-4 flex items-center gap-3">
                <div className="w-10 h-10 rounded-lg bg-sky-500/10 border border-sky-500/20 flex items-center justify-center text-sky-400">
                  <Droplets className="w-5 h-5" />
                </div>
                <div>
                  <div className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Stream 1: Humidity</div>
                  <div className="text-lg font-black text-sky-300 font-mono mt-0.5">{simHumidity.toFixed(1)}%</div>
                  <div className="text-[10px] text-slate-400 font-mono mt-0.5">dht.readHumidity()</div>
                </div>
              </div>

              <div className="bg-slate-950 border border-slate-800 rounded-xl p-4 flex items-center gap-3">
                <div className="w-10 h-10 rounded-lg bg-rose-500/10 border border-rose-500/20 flex items-center justify-center text-rose-400">
                  <Thermometer className="w-5 h-5" />
                </div>
                <div>
                  <div className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Stream 2: Temperature</div>
                  <div className="text-lg font-black text-rose-300 font-mono mt-0.5">{simTemp.toFixed(1)} °C</div>
                  <div className="text-[10px] text-slate-400 font-mono mt-0.5">dht.readTemperature()</div>
                </div>
              </div>
            </div>

          </div>

        </div>

        {/* Footer */}
        <div className="bg-slate-950 p-4 border-t border-slate-800 flex items-center justify-between text-xs text-slate-400 shrink-0">
          <span>Tip: Use 2-second delays (`delay(2000)`) between polls as required by the DHT11 hardware protocol specification.</span>
          <button
            onClick={onClose}
            className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-white rounded-xl font-bold transition-colors"
          >
            Close Diagnostics
          </button>
        </div>

      </div>
    </div>
  );
};
