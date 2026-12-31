import React, { useEffect, useState } from 'react';
import { 
  Sliders, Code, Copy, Check, Download, Sparkles, RefreshCw,
  Settings, Info, Trash2, Cpu, Zap, Radio, Terminal, FileCode, BookOpen, ChevronRight
} from 'lucide-react';
import { cn } from '../../lib/utils';
import { 
  PlacedComponent, 
  CircuitWire, 
  ComponentDefinition,
  WIRE_COLOR_PRESETS
} from '../../types/circuitWorkspace';
import { STARTER_CODE_TEMPLATES } from './componentCatalog';
import { InteractiveSensorControlWidget } from './InteractiveSensorControlWidget';
import { Gy87TiltPanel } from './Gy87TiltPanel';
import { BottomDrawer } from './BottomDrawer';
import { BlockCodeEditor } from './BlockCodeEditor';
import { generateAutoCode } from '../../lib/autoCode';
import { DEFAULT_DF_SOUNDS, listUploadedSounds, addUploadedSound, deleteUploadedSound, DfSound } from '../../lib/dfSounds';
import { resistorBands, formatResistance, resistanceOhmsFromProps } from '../../lib/resistorBands';

interface RightSidebarProps {
  selectedComponent: PlacedComponent | null;
  componentDef: ComponentDefinition | null;
  wires: CircuitWire[];
  allComponents: PlacedComponent[];
  definitionsMap: Record<string, ComponentDefinition>;
  onUpdateComponentProperty: (compId: string, key: string, value: any) => void;
  onUpdateComponentName: (compId: string, name: string) => void;
  onDeleteComponent: (compId: string) => void;
  userCode: string;
  onUpdateCode: (newCode: string) => void;
  /** Multi-Arduino: one sketch per MCU component id. userCode is the
   *  first board's sketch; Blocks and Auto-Code edit that first board. */
  sketchesByMcu?: Record<string, string>;
  onUpdateSketch?: (mcuId: string, newCode: string) => void;
  // Templates that ship a ready circuit place + wire it on the canvas.
  // Multi-board templates also hand over one sketch per board.
  onLoadTemplateCircuit?: (components: PlacedComponent[], wires: CircuitWire[], sketches?: Record<string, string>) => void;
  isSimulating: boolean;
  onTriggerCompile: () => void;
  onOpenLibraries?: () => void;
  onCollapse?: () => void;
  // Simulation console lives as a tab inside this sidebar (hidden until
  // its tab is pressed — it never eats workspace width on its own).
  consolePanel?: {
    logs: any[];
    onClearLogs: () => void;
    simulationState: any;
    zoom: number;
    onToggleSimulation: () => void;
    mcuOptions?: Array<{ id: string; label: string }>;
  };
}


export const DfPlayerSoundsPanel: React.FC<{
  componentId: string;
  onUpdateComponentProperty: (compId: string, key: string, value: any) => void;
}> = ({ componentId, onUpdateComponentProperty }) => {
  const [uploaded, setUploaded] = useState<DfSound[]>([]);
  const refresh = async () => {
    const list = await listUploadedSounds();
    setUploaded(list);
    const maxTrack = Math.max(...DEFAULT_DF_SOUNDS.map(d => d.track), ...list.map(u => u.track), 1);
    onUpdateComponentProperty(componentId, 'trackCount', maxTrack);
  };
  useEffect(() => { refresh(); }, []);
  const all = [...DEFAULT_DF_SOUNDS, ...uploaded].sort((a, b) => a.track - b.track);
  return (
    <div className="space-y-2 bg-slate-950/60 p-3 rounded-xl border border-slate-800">
      <label className="block text-xs font-semibold text-slate-300">💾 SD Card — sounds folder</label>
      <div className="space-y-1">
        {all.map(sound => (
          <div key={sound.track} className="flex items-center gap-1.5 text-[11px] font-mono text-slate-200 bg-slate-900 rounded px-2 py-1 border border-slate-800">
            <span className="font-bold text-sky-300 shrink-0">play({sound.track})</span>
            <span className="truncate flex-1">{sound.name}</span>
            <span className="text-slate-500">{sound.source === 'default' ? 'site' : 'yours'}</span>
            {sound.source === 'uploaded' && (
              <button aria-label="Delete" title="Delete" className="text-red-300 px-1"
                onClick={async () => { await deleteUploadedSound(sound.track); refresh(); }}>✕</button>
            )}
          </div>
        ))}
      </div>
      <label className="block text-center py-1.5 rounded-lg bg-orange-500 hover:bg-orange-400 text-white text-xs font-bold cursor-pointer">
        Upload sound (mp3/wav)
        <input type="file" accept="audio/*" className="hidden"
          onChange={async (e) => {
            const file = e.target.files?.[0];
            if (file) { await addUploadedSound(file); refresh(); }
            e.target.value = '';
          }} />
      </label>
      <p className="text-[10px] text-slate-400 leading-relaxed">
        Track numbers: 1 and 2 are the site examples. Your first upload becomes
        track 3 (0003), the next track 4… — so play(3) plays your file. With the
        button code, press 1 plays track 1, press 2 track 2, press 3 your upload.
        Uploads (mp3/wav) are stored only in this browser — never sent to GitHub.
        Wire VCC 5V, GND, TX→Arduino RX pin, RX→Arduino TX pin (1kΩ), SPK_1/SPK_2→speaker.
      </p>
    </div>
  );
};


const MicSensorPanel: React.FC<{
  componentId: string;
  onUpdateComponentProperty: (compId: string, key: string, value: any) => void;
}> = ({ componentId, onUpdateComponentProperty }) => {
  const [micOn, setMicOn] = useState(false);
  const [micError, setMicError] = useState('');
  const streamRef = React.useRef<MediaStream | null>(null);
  const rafRef = React.useRef<number>(0);
  const stopMic = () => {
    cancelAnimationFrame(rafRef.current);
    streamRef.current?.getTracks().forEach(t => t.stop());
    streamRef.current = null;
    setMicOn(false);
  };
  useEffect(() => () => stopMic(), []);
  const startMic = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      const ctx = new AudioContext();
      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 512;
      source.connect(analyser);
      const data = new Uint8Array(analyser.fftSize);
      let last = 0;
      const loop = (now: number) => {
        analyser.getByteTimeDomainData(data);
        let sum = 0;
        for (const v of data) { const d = (v - 128) / 128; sum += d * d; }
        const rms = Math.sqrt(sum / data.length);
        if (now - last > 120) {
          last = now;
          onUpdateComponentProperty(componentId, 'sensorValue', Math.min(100, Math.round(rms * 320)));
        }
        rafRef.current = requestAnimationFrame(loop);
      };
      rafRef.current = requestAnimationFrame(loop);
      setMicOn(true);
      setMicError('');
    } catch {
      setMicError('Microphone permission denied — use the slider or Clap button instead.');
    }
  };
  return (
    <div className="space-y-2 bg-slate-950/60 p-3 rounded-xl border border-slate-800">
      <label className="block text-xs font-semibold text-slate-300">🎤 Sound Sensor KY-038</label>
      <div className="flex gap-1.5">
        {micOn ? (
          <button onClick={stopMic} className="flex-1 py-1.5 rounded-lg bg-red-500 hover:bg-red-400 text-white text-xs font-bold">Stop microphone</button>
        ) : (
          <button onClick={startMic} className="flex-1 py-1.5 rounded-lg bg-orange-500 hover:bg-orange-400 text-white text-xs font-bold">Use my real microphone</button>
        )}
        <button
          onClick={() => {
            onUpdateComponentProperty(componentId, 'sensorValue', 96);
            setTimeout(() => onUpdateComponentProperty(componentId, 'sensorValue', 18), 700);
          }}
          className="flex-1 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold">👏 Clap!</button>
      </div>
      {micError && <p className="text-[10px] text-amber-300">{micError}</p>}
      <p className="text-[10px] text-slate-400">The browser asks for microphone permission; sound is analysed locally, nothing is recorded or sent. Clap or speak loudly to trigger DO.</p>
    </div>
  );
};

export const RightSidebar: React.FC<RightSidebarProps> = ({
  selectedComponent,
  componentDef,
  wires,
  allComponents,
  definitionsMap,
  onUpdateComponentProperty,
  onUpdateComponentName,
  onDeleteComponent,
  userCode,
  onUpdateCode,
  sketchesByMcu,
  onUpdateSketch,
  onLoadTemplateCircuit,
  isSimulating,
  onTriggerCompile,
  onOpenLibraries,
  onCollapse,
  consolePanel
}) => {
  const [activeTab, setActiveTab] = useState<'properties' | 'code' | 'console'>('properties');
  const [codeLanguage, setCodeLanguage] = useState<'cpp' | 'python'>('cpp');
  const [codeMode, setCodeMode] = useState<'text' | 'blocks'>('text');
  const [copied, setCopied] = useState(false);
  const [selectedTemplateId, setSelectedTemplateId] = useState<string>('hcsr04-radar');
  const lineNumbersRef = React.useRef<HTMLDivElement | null>(null);

  // Boards on the canvas, in placement order: Arduino 1, Arduino 2, ...
  const mcuComponents = allComponents.filter(c => c.defId === 'arduino-uno' || c.defId === 'esp32-devkit');
  const mcuLabel = (index: number) =>
    `Arduino ${index + 1}${mcuComponents[index]?.defId === 'esp32-devkit' ? ' (ESP32)' : ' (Uno)'}`;
  const [activeMcuId, setActiveMcuId] = useState<string | null>(null);
  const activeMcuIndex = Math.max(0, mcuComponents.findIndex(c => c.id === activeMcuId));
  const activeMcu = mcuComponents[activeMcuIndex];
  const activeCode = (activeMcu && sketchesByMcu?.[activeMcu.id]) ?? userCode;
  const updateActiveCode = (newCode: string) => {
    if (activeMcu && onUpdateSketch) onUpdateSketch(activeMcu.id, newCode);
    else onUpdateCode(newCode);
  };

  // Wires connected to selected component
  const connectedWires = selectedComponent 
    ? wires.filter(w => w.fromComponentId === selectedComponent.id || w.toComponentId === selectedComponent.id)
    : [];

  const handleCopyCode = () => {
    navigator.clipboard.writeText(activeCode);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleDownloadCode = () => {
    const ext = codeLanguage === 'cpp' ? 'ino' : 'py';
    const blob = new Blob([activeCode], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = mcuComponents.length > 1
      ? `steam_circuit_arduino${activeMcuIndex + 1}_sketch.${ext}`
      : `steam_circuit_sketch.${ext}`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleSelectTemplate = (templateId: string, language: 'cpp' | 'python' = codeLanguage) => {
    setSelectedTemplateId(templateId);
    const tmpl = STARTER_CODE_TEMPLATES.find(t => t.id === templateId);
    if (tmpl) {
      if (language === 'python') {
        // Python equivalent starter (into the active board's tab)
        updateActiveCode(generatePythonVersion(tmpl.id));
      } else if (tmpl.circuit && tmpl.sketches && onLoadTemplateCircuit) {
        // Multi-board template: place + wire the circuit and load one
        // sketch per board, then show Arduino 1's tab.
        onLoadTemplateCircuit(tmpl.circuit.components, tmpl.circuit.wires, tmpl.sketches);
        const firstMcu = tmpl.circuit.components.find(
          c => c.defId === 'arduino-uno' || c.defId === 'esp32-devkit');
        if (firstMcu) setActiveMcuId(firstMcu.id);
      } else if (tmpl.circuit && onLoadTemplateCircuit) {
        // Ready-circuit templates (e.g. attachInterrupt) also place and
        // wire their components so the sketch runs without manual wiring.
        // The sketch belongs to the template's first board (its component
        // id is new, so it cannot go through the active tab).
        const firstMcu = tmpl.circuit.components.find(
          c => c.defId === 'arduino-uno' || c.defId === 'esp32-devkit');
        onLoadTemplateCircuit(
          tmpl.circuit.components, tmpl.circuit.wires,
          firstMcu ? { [firstMcu.id]: tmpl.code } : undefined);
        if (firstMcu) setActiveMcuId(firstMcu.id);
      } else {
        updateActiveCode(tmpl.code);
      }
    }
  };

  // Auto-generate C++ code from placed components and connected wires.
  // Pin numbers are detected from the actual wiring (see lib/autoCode).
  const handleGenerateCodeFromCanvas = () => {
    // Auto-Code reads the wiring of the first board; show its tab.
    if (mcuComponents[0]) setActiveMcuId(mcuComponents[0].id);
    onUpdateCode(generateAutoCode(allComponents, wires));
  };

  // Simple python template converter
  function generatePythonVersion(templateId: string): string {
    switch (templateId) {
      case 'ultrasonic-radar':
        return `# --- STEAM Lab: Ultrasonic Radar & Alarm (MicroPython) ---
from machine import Pin, time_pulse_us
import time

trig = Pin(9, Pin.OUT)
echo = Pin(10, Pin.IN)
led = Pin(13, Pin.OUT)
THRESHOLD = 15 # cm

print("System Initialized: Radar Active")

while True:
    trig.low()
    time.sleep_us(2)
    trig.high()
    time.sleep_us(10)
    trig.low()
    
    duration = time_pulse_us(echo, 1, 30000)
    distance = (duration * 0.034) / 2
    print(f"Simulation: Logs: Read: {distance:.1f} cm")
    
    if 0 < distance < THRESHOLD:
        led.value(1)
    else:
        led.value(0)
    time.sleep_ms(200)
`;
      default:
        return `# --- STEAM Lab: MicroPython ---
from machine import Pin
import time

led = Pin(13, Pin.OUT)
print("Simulation: Running MicroPython loop")

while True:
    led.value(1)
    print("Simulation: Logs: LED ON")
    time.sleep(1)
    led.value(0)
    print("Simulation: Logs: LED OFF")
    time.sleep(1)
`;
    }
  }

  return (
    <aside aria-label="Inspector, code editor and simulation console" className="w-84 xl:w-96 bg-slate-900/95 border-l border-slate-800 flex flex-col h-full select-none shrink-0 z-20">
      {/* Tab Switcher Header (Properties Pane vs Code Editor Panel) */}
      <div className="flex items-center border-b border-slate-800 bg-slate-950/60 p-1.5 gap-1 shrink-0">
        <button
          onClick={() => setActiveTab('properties')} aria-pressed={activeTab === 'properties'}
          className={cn(
            "flex-1 flex items-center justify-center gap-2 py-2 rounded-lg text-xs font-bold transition-all",
            activeTab === 'properties'
              ? "bg-slate-800 text-sky-400 border border-slate-700 shadow-sm"
              : "text-slate-400 hover:text-slate-200 hover:bg-slate-800/40"
          )}
        >
          <Sliders className="w-3.5 h-3.5" />
          <span>Properties</span>
        </button>
        <button
          onClick={() => setActiveTab('code')} aria-pressed={activeTab === 'code'}
          className={cn(
            "flex-1 flex items-center justify-center gap-2 py-2 rounded-lg text-xs font-bold transition-all",
            activeTab === 'code'
              ? "bg-slate-800 text-sky-400 border border-slate-700 shadow-sm"
              : "text-slate-400 hover:text-slate-200 hover:bg-slate-800/40"
          )}
        >
          <Code className="w-3.5 h-3.5" />
          <span>Code Editor</span>
        </button>
        <button aria-label="Simulation Console: Logs / Serial Monitor / Logic Analyzer"
          onClick={() => setActiveTab(activeTab === 'console' ? 'properties' : 'console')} aria-pressed={activeTab === 'console'}
          className={cn(
            "flex-1 flex items-center justify-center gap-2 py-2 rounded-lg text-xs font-bold transition-all",
            activeTab === 'console'
              ? "bg-slate-800 text-sky-400 border border-slate-700 shadow-sm"
              : "text-slate-400 hover:text-slate-200 hover:bg-slate-800/40"
          )}
          title="Simulation Console: Logs / Serial Monitor / Logic Analyzer"
        >
          <Terminal className="w-3.5 h-3.5" />
          <span>Console</span>
        </button>
        {onCollapse && (
          <button aria-label="Hide Inspector & Code Panel (Press ])"
            onClick={onCollapse}
            className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 border border-slate-800 transition-colors shrink-0"
            title="Hide Inspector & Code Panel (Press ])"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* TAB 1: PROPERTIES PANE */}
      {activeTab === 'properties' && (
        <div className="flex-1 overflow-y-auto p-4 space-y-5">
          {selectedComponent && componentDef ? (
            <>
              {/* Selected Component Header */}
              <div className="bg-slate-950/80 border border-slate-800 rounded-xl p-3.5 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="w-2.5 h-2.5 rounded-full bg-sky-400" />
                    <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      {componentDef.category}
                    </span>
                  </div>
                  <button aria-label="Delete Component"
                    onClick={() => onDeleteComponent(selectedComponent.id)}
                    className="text-slate-500 hover:text-rose-400 p-1 rounded hover:bg-slate-800"
                    title="Delete Component"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-slate-400 mb-1">
                    Component Display Name
                  </label>
                  <input aria-label="Component display name"
                    type="text"
                    value={selectedComponent.name}
                    onChange={(e) => onUpdateComponentName(selectedComponent.id, e.target.value)}
                    className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-sky-500"
                  />
                </div>

                <div className="grid grid-cols-2 gap-2 text-[11px] font-mono text-slate-400 pt-1 border-t border-slate-800">
                  <div>ID: {selectedComponent.id.slice(-6)}</div>
                  <div>Pins: {componentDef.pins.length}</div>
                </div>
              </div>

              {/* Adjustable Parameters (Dynamic by Component Type) */}
              <div className="space-y-4">
                <h2 className="text-xs font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                  <Settings className="w-3.5 h-3.5 text-sky-400" />
                  Adjustable Properties
                </h2>

                {/* HC-SR04 Properties */}
                {selectedComponent.defId === 'hc-sr04' && (
                  <div className="space-y-3 bg-slate-950/60 p-3 rounded-xl border border-slate-800">
                    <div>
                      <div className="flex justify-between text-xs font-semibold text-slate-300 mb-1">
                        <span>Distance Alert Threshold</span>
                        <span className="text-sky-400 font-mono">
                          {selectedComponent.properties.thresholdCm || 20} cm
                        </span>
                      </div>
                      <input aria-label="Distance alert threshold in centimetres"
                        type="range"
                        min="2"
                        max="100"
                        value={selectedComponent.properties.thresholdCm || 20}
                        onChange={(e) => onUpdateComponentProperty(selectedComponent.id, 'thresholdCm', parseInt(e.target.value))}
                        className="w-full accent-sky-500 cursor-pointer"
                      />
                    </div>
                    <div className="text-[11px] text-slate-400">
                      Maximum Sonar Range: 400 cm (millimeter resolution)
                    </div>
                  </div>
                )}

                {/* LED Properties */}
                {selectedComponent.defId === 'led-5mm' && (
                  <div className="space-y-3 bg-slate-950/60 p-3 rounded-xl border border-slate-800">
                    <label className="block text-xs font-semibold text-slate-300">
                      LED Color
                    </label>
                    <div className="grid grid-cols-3 gap-2">
                      {['Red', 'Green', 'Blue', 'Yellow', 'White', 'Orange'].map(col => (
                        <button
                          key={col}
                          onClick={() => onUpdateComponentProperty(selectedComponent.id, 'color', col)} aria-pressed={(selectedComponent.properties.color || 'Red') === col}
                          className={cn(
                            "py-1.5 rounded-lg text-xs font-semibold border transition-all",
                            (selectedComponent.properties.color || 'Red') === col
                              ? "bg-slate-800 text-white border-sky-500 shadow-sm"
                              : "border-slate-800 text-slate-400 hover:border-slate-700"
                          )}
                        >
                          <span className="inline-block w-3 h-3 rounded-full border border-black/40 mr-1.5 align-[-2px]"
                            style={{ backgroundColor: ({ Red: '#ef4444', Green: '#22c55e', Blue: '#3b82f6', Yellow: '#eab308', White: '#f8fafc', Orange: '#f97316' } as any)[col] }} />
                          {col}
                        </button>
                      ))}
                    </div>

                    <p className="text-[10px] text-slate-400">
                      Forward voltage follows the colour: red/orange/yellow ≈2.0–2.1V, green ≈2.2V, blue/white ≈3.2V — the engine uses it for LED current.
                    </p>
                    <div>
                      <div className="flex justify-between text-xs font-semibold text-slate-300 mb-1">
                        <span>Blink Interval</span>
                        <span className="text-sky-400 font-mono">
                          {selectedComponent.properties.blinkRateMs || 500} ms
                        </span>
                      </div>
                      <input aria-label="LED blink interval in milliseconds"
                        type="range"
                        min="100"
                        max="2000"
                        step="100"
                        value={selectedComponent.properties.blinkRateMs || 500}
                        onChange={(e) => onUpdateComponentProperty(selectedComponent.id, 'blinkRateMs', parseInt(e.target.value))}
                        className="w-full accent-sky-500 cursor-pointer"
                      />
                    </div>
                  </div>
                )}

                {/* Interactive Sensor Input Control Configurator Widget */}
                {(() => {
                  const sensorCtrl = selectedComponent.defId === 'push-button' ? null : selectedComponent.properties?.sensorControl || 
                    selectedComponent.properties?.behavior?.sensorControl || 
                    componentDef?.defaultProperties?.sensorControl || 
                    componentDef?.defaultProperties?.behavior?.sensorControl;

                  if (!sensorCtrl || !sensorCtrl.enabled) return null;

                  return (
                    <InteractiveSensorControlWidget
                      componentId={selectedComponent.id}
                      componentName={selectedComponent.name}
                      controlConfig={sensorCtrl}
                      currentValue={selectedComponent.properties.sensorValue}
                      onUpdateValue={(newVal) => onUpdateComponentProperty(selectedComponent.id, 'sensorValue', newVal)}
                      secondaryValue={sensorCtrl.secondarySliderConfig
                        ? selectedComponent.properties[sensorCtrl.secondarySliderConfig.propertyKey]
                        : undefined}
                      onUpdateSecondaryValue={sensorCtrl.secondarySliderConfig
                        ? (newVal) => onUpdateComponentProperty(selectedComponent.id, sensorCtrl.secondarySliderConfig.propertyKey, newVal)
                        : undefined}
                      extraValues={Object.fromEntries((sensorCtrl.extraSliders || []).map((c: any) => [c.propertyKey, selectedComponent.properties[c.propertyKey]]))}
                      onUpdateExtraValue={(key, newVal) => onUpdateComponentProperty(selectedComponent.id, key, newVal)}
                      toggleValue={sensorCtrl.toggleProperty ? Boolean(selectedComponent.properties[sensorCtrl.toggleProperty.propertyKey]) : undefined}
                      onUpdateToggleValue={sensorCtrl.toggleProperty
                        ? (newVal) => onUpdateComponentProperty(selectedComponent.id, sensorCtrl.toggleProperty.propertyKey, newVal)
                        : undefined}
                      variant="properties-panel"
                      isSimulating={isSimulating}
                      defId={selectedComponent.defId}
                      liveMetrics={consolePanel?.simulationState?.elementStates?.[selectedComponent.id]?.customMetrics}
                    />
                  );
                })()}

                {/* TCS3200 target colour swatches */}
                {selectedComponent.defId === 'color-sensor-tcs3200' && (
                  <div className="space-y-2 bg-slate-950/60 p-3 rounded-xl border border-slate-800">
                    <label className="block text-xs font-semibold text-slate-300">Target Colour</label>
                    <div className="flex flex-wrap gap-1.5">
                      {([['Red', 220, 40, 40], ['Green', 40, 200, 60], ['Blue', 40, 80, 230], ['Yellow', 230, 210, 40], ['White', 240, 240, 240], ['Black', 15, 15, 15], ['Orange', 240, 130, 30], ['Purple', 150, 60, 200]] as Array<[string, number, number, number]>).map(([name, r, g, b]) => (
                        <button aria-label={name} key={name} title={name}
                          onClick={() => {
                            onUpdateComponentProperty(selectedComponent.id, 'sensorValue', r);
                            onUpdateComponentProperty(selectedComponent.id, 'colorG', g);
                            onUpdateComponentProperty(selectedComponent.id, 'colorB', b);
                            onUpdateComponentProperty(selectedComponent.id, 'targetColorName', name);
                          }}
                          className={cn('w-8 h-8 rounded-lg border-2', selectedComponent.properties.targetColorName === name ? 'border-sky-400' : 'border-slate-700')}
                          style={{ backgroundColor: `rgb(${r},${g},${b})` }} />
                      ))}
                    </div>
                    <p className="text-[10px] text-slate-400 leading-relaxed">
                      Model: S2/S3 pick the filter (LOW/LOW=Red, HIGH/HIGH=Green, LOW/HIGH=Blue, HIGH/LOW=Clear),
                      S0/S1 pick scaling (HIGH/HIGH=100%, HIGH/LOW=20%, LOW/HIGH=2%, LOW/LOW=off).
                      OUT is a square wave up to ~5kHz — stronger colour = higher frequency = shorter pulseIn(OUT, LOW).
                    </p>
                  </div>
                )}

                {/* RFID RC522 cards */}
                {selectedComponent.defId === 'rfid-rc522' && (() => {
                  const cards: any[] = Array.isArray(selectedComponent.properties.rfidCards) ? selectedComponent.properties.rfidCards : [];
                  const sel = Math.min(Math.max(0, Number(selectedComponent.properties.selectedCardIndex ?? 0)), Math.max(0, cards.length - 1));
                  const setCards = (next: any[]) => onUpdateComponentProperty(selectedComponent.id, 'rfidCards', next);
                  return (
                    <div className="space-y-2 bg-slate-950/60 p-3 rounded-xl border border-slate-800">
                      <label className="block text-xs font-semibold text-slate-300">💳 RFID Cards — tap one on the reader</label>
                      {cards.map((card, i) => (
                        <div key={i} className={cn('p-2 rounded-lg border space-y-1.5', i === sel ? 'border-sky-500 bg-slate-900' : 'border-slate-800')}>
                          <div className="flex items-center gap-1.5">
                            <button onClick={() => onUpdateComponentProperty(selectedComponent.id, 'selectedCardIndex', i)}
                              className={cn('px-2 py-1 rounded text-[11px] font-bold', i === sel ? 'bg-sky-500 text-white' : 'bg-slate-800 text-slate-300')}>
                              {card.shape === 'fob' ? '🔵 Fob' : '⬜ Card'} {i + 1}
                            </button>
                            <select value={card.shape || 'card'}
                              onChange={(e) => setCards(cards.map((c, j) => j === i ? { ...c, shape: e.target.value } : c))}
                              className="bg-slate-900 border border-slate-700 rounded px-1.5 py-1 text-[11px] text-white">
                              <option value="card">White card</option>
                              <option value="fob">Blue key fob</option>
                            </select>
                            <button aria-label="Delete card" title="Delete card" disabled={cards.length <= 1}
                              onClick={() => { setCards(cards.filter((_, j) => j !== i)); onUpdateComponentProperty(selectedComponent.id, 'selectedCardIndex', 0); }}
                              className="ml-auto px-2 py-1 rounded bg-slate-800 text-red-300 text-[11px] disabled:opacity-40">✕</button>
                          </div>
                          <input aria-label="UID hex e.g. DE AD BE EF" value={card.uid || ''} placeholder="UID hex e.g. DE AD BE EF"
                            onChange={(e) => setCards(cards.map((c, j) => j === i ? { ...c, uid: e.target.value.toUpperCase() } : c))}
                            className="w-full bg-slate-900 border border-slate-700 rounded px-2 py-1 text-[11px] font-mono text-white" />
                          <label className="flex items-center gap-1.5 text-[11px] text-slate-300 cursor-pointer">
                            <input type="checkbox" checked={card.authorized !== false}
                              onChange={(e) => setCards(cards.map((c, j) => j === i ? { ...c, authorized: e.target.checked } : c))} />
                            Authorized card (access granted)
                          </label>
                        </div>
                      ))}
                      <div className="flex gap-1.5">
                        <button onClick={() => setCards([...cards, { uid: '01 02 03 04', shape: 'card', label: `Card ${cards.length + 1}`, authorized: false }])}
                          className="flex-1 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold">+ Add card</button>
                        <button onClick={() => {
                            onUpdateComponentProperty(selectedComponent.id, 'cardPresent', true);
                            onUpdateComponentProperty(selectedComponent.id, 'tapCounter', Number(selectedComponent.properties.tapCounter ?? 0) + 1);
                          }}
                          className="flex-1 py-1.5 rounded-lg bg-orange-500 hover:bg-orange-400 text-white text-xs font-bold">Tap / Present card</button>
                        <button onClick={() => onUpdateComponentProperty(selectedComponent.id, 'cardPresent', false)}
                          className="flex-1 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold">Remove card</button>
                      </div>
                      <p className="text-[10px] text-slate-400">Wire SDA→D10, SCK→D13, MOSI→D11, MISO→D12, RST→D9, 3.3V (not 5V!), GND. Select a card, tap it, code reads its UID.</p>
                    </div>
                  );
                })()}

                {/* DFPlayer SD sounds */}
                {selectedComponent.defId === 'dfplayer-mini' && (
                  <DfPlayerSoundsPanel componentId={selectedComponent.id} onUpdateComponentProperty={onUpdateComponentProperty} />
                )}

                {/* Keypad hint */}
                {selectedComponent.defId === 'keypad-4x4' && (
                  <div className="space-y-1 bg-slate-950/60 p-3 rounded-xl border border-slate-800 text-[11px] text-slate-300">
                    <div className="font-semibold text-slate-200">Keypad 4x4</div>
                    <p>Click any key on the canvas to press it — its row really connects to its column. Wire R1–R4 and C1–C4 to 8 digital pins and read with <span className="font-mono text-sky-300">keypad.getKey()</span>.</p>
                    {selectedComponent.properties.pressedKey && <p>Last pressed: <span className="font-mono text-orange-300 font-bold">{selectedComponent.properties.pressedKey}</span></p>}
                  </div>
                )}

                {/* nRF24L01 radio properties */}
                {selectedComponent.defId === 'nrf24l01' && (
                  <div className="space-y-3 bg-slate-950/60 p-3 rounded-xl border border-slate-800">
                    <label className="block text-xs font-semibold text-slate-300">📻 nRF24L01 Radio</label>
                    <div className="text-[11px] font-bold text-red-300 bg-red-950/60 border border-red-800 rounded-lg px-2 py-1.5">
                      ⚠ VCC is 3.3V ONLY — wiring it to 5V burns the real module!
                    </div>
                    <div>
                      <div className="flex justify-between text-xs font-semibold text-slate-300 mb-1">
                        <span>Channel (0-125)</span>
                        <span className="text-sky-400 font-mono">{selectedComponent.properties.channel ?? 76}</span>
                      </div>
                      <input aria-label="nRF24 channel" type="range" min="0" max="125" step="1"
                        value={selectedComponent.properties.channel ?? 76}
                        onChange={(e) => onUpdateComponentProperty(selectedComponent.id, 'channel', parseInt(e.target.value))}
                        className="w-full accent-sky-500 cursor-pointer" />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-400 mb-1">Pipe address</label>
                      <input type="text" value={String(selectedComponent.properties.pipeAddress ?? '00001')}
                        onChange={(e) => onUpdateComponentProperty(selectedComponent.id, 'pipeAddress', e.target.value)}
                        className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs font-mono text-white focus:outline-none focus:border-sky-500" />
                    </div>
                    <div className="flex gap-1.5">
                      {(['transmitter', 'receiver'] as const).map((r) => (
                        <button key={r} onClick={() => onUpdateComponentProperty(selectedComponent.id, 'role', r)}
                          className={cn('flex-1 py-1.5 rounded-lg text-xs font-bold border',
                            (selectedComponent.properties.role || 'transmitter') === r
                              ? 'border-sky-500 bg-slate-800 text-white' : 'border-slate-800 text-slate-400')}>
                          {r === 'transmitter' ? '📤 Transmitter' : '📥 Receiver'}
                        </button>
                      ))}
                    </div>
                    <p className="text-[10px] text-slate-400 leading-relaxed">
                      Two modules talk only when channel + pipe address match. Changing them here
                      applies live while simulating: a mismatch breaks the link (SEARCHING, no data)
                      until both modules match again.
                      Wire CE/CSN to the pins in <span className="font-mono">RF24 radio(CE, CSN)</span>, SCK→D13, MOSI→D11, MISO→D12.
                      The LED on the module shows LINKED / SEARCHING while simulating.
                    </p>
                  </div>
                )}

                {/* GY-87 IMU tilt panel (same panel as beside the component) */}
                {selectedComponent.defId === 'gy87-imu' && (
                  <div className="bg-slate-950/60 p-3 rounded-xl border border-slate-800">
                    <Gy87TiltPanel
                      comp={selectedComponent}
                      elementState={consolePanel?.simulationState?.elementStates?.[selectedComponent.id]}
                      onUpdateComponentProperty={onUpdateComponentProperty}
                    />
                  </div>
                )}

                {/* HC-05 Bluetooth properties */}
                {selectedComponent.defId === 'hc05-bluetooth' && (
                  <div className="space-y-3 bg-slate-950/60 p-3 rounded-xl border border-slate-800">
                    <label className="block text-xs font-semibold text-slate-300">🔵 HC-05 Bluetooth</label>
                    <div className="flex gap-1.5">
                      {(['master', 'slave'] as const).map((r) => (
                        <button key={r} onClick={() => onUpdateComponentProperty(selectedComponent.id, 'role', r)}
                          className={cn('flex-1 py-1.5 rounded-lg text-xs font-bold border',
                            (selectedComponent.properties.role || 'slave') === r
                              ? 'border-sky-500 bg-slate-800 text-white' : 'border-slate-800 text-slate-400')}>
                          {r === 'master' ? '👑 Master' : '🎧 Slave'}
                        </button>
                      ))}
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-400 mb-1">My device name</label>
                      <input type="text" value={String(selectedComponent.properties.deviceName ?? 'HC-05')}
                        onChange={(e) => onUpdateComponentProperty(selectedComponent.id, 'deviceName', e.target.value)}
                        className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs font-mono text-white focus:outline-none focus:border-sky-500" />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-400 mb-1">Pair with (partner name)</label>
                      <input type="text" value={String(selectedComponent.properties.pairWith ?? 'HC-05')}
                        onChange={(e) => onUpdateComponentProperty(selectedComponent.id, 'pairWith', e.target.value)}
                        className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs font-mono text-white focus:outline-none focus:border-sky-500" />
                    </div>
                    <p className="text-[10px] text-slate-400 leading-relaxed">
                      A master pairs with the slave whose name matches its “Pair with” — two masters or two
                      slaves never link. Cross the serial wires (TXD→Arduino RX pin, RXD←Arduino TX pin) and
                      talk with <span className="font-mono text-sky-300">SoftwareSerial(rx, tx)</span>.
                      STATE pin goes HIGH when linked; the module LED shows LINKED / SEARCHING.
                    </p>
                  </div>
                )}

                {selectedComponent.defId === 'mq-gas-sensor' && (
                  <div className="space-y-2 bg-slate-950/60 p-3 rounded-xl border border-slate-800">
                    <label className="block text-xs font-semibold text-slate-300">MQ Sensor Type</label>
                    <div className="grid grid-cols-2 gap-1.5">
                      {([['MQ-2', 'Smoke / LPG'], ['MQ-135', 'Air quality'], ['MQ-7', 'Carbon monoxide'], ['MQ-3', 'Alcohol']] as Array<[string, string]>).map(([v, label]) => (
                        <button key={v} onClick={() => onUpdateComponentProperty(selectedComponent.id, 'mqVariant', v)}
                          className={cn('px-2 py-1.5 rounded-lg text-[11px] font-bold border text-left',
                            (selectedComponent.properties.mqVariant || 'MQ-2') === v
                              ? 'border-orange-500 bg-slate-800 text-white' : 'border-slate-800 text-slate-400')}>
                          {v}<span className="block font-normal text-[10px] opacity-80">{label}</span>
                        </button>
                      ))}
                    </div>
                    <p className="text-[10px] text-slate-400 leading-relaxed">
                      Wire VCC→5V (heater), GND→GND, AO→A0, DO→D3. After power the heater warms up
                      (bar on the module) before readings settle. AO rises with gas ppm;
                      DO goes LOW when gas reaches the threshold pot.
                    </p>
                  </div>
                )}

                {selectedComponent.defId === 'sound-sensor-ky038' && (
                  <MicSensorPanel componentId={selectedComponent.id} onUpdateComponentProperty={onUpdateComponentProperty} />
                )}

                {/* Resistor Properties: numeric value + unit, bands follow */}
                {(selectedComponent.defId === 'resistor' || selectedComponent.defId === 'resistor-220' || selectedComponent.defId === 'resistor-10k' || selectedComponent.defId === 'potentiometer') && (() => {
                  const props = selectedComponent.properties;
                  const ohms = resistanceOhmsFromProps(props, selectedComponent.defId === 'resistor-10k' ? 10000 : 220);
                  const bands = resistorBands(ohms);
                  const setValue = (value: number, unit: string) => {
                    const mult = unit.startsWith('M') ? 1_000_000 : unit.startsWith('k') ? 1000 : 1;
                    onUpdateComponentProperty(selectedComponent.id, 'resistanceValue', value);
                    onUpdateComponentProperty(selectedComponent.id, 'resistanceUnit', unit);
                    onUpdateComponentProperty(selectedComponent.id, 'resistance', formatResistance(value * mult));
                  };
                  const curValue = Number(props.resistanceValue ?? (selectedComponent.defId === 'resistor-10k' ? 10 : 220));
                  const curUnit = String(props.resistanceUnit ?? (selectedComponent.defId === 'resistor-10k' ? 'kΩ' : 'Ω'));
                  return (
                    <div className="space-y-3 bg-slate-950/60 p-3 rounded-xl border border-slate-800">
                      <label className="block text-xs font-semibold text-slate-300">{selectedComponent.defId === 'potentiometer' ? 'Potentiometer Total Value' : 'Resistance Value'}</label>
                      <div className="flex gap-1.5">
                        <input type="number" min="0.1" step="any" value={curValue}
                          onChange={(e) => setValue(Math.max(0.1, parseFloat(e.target.value) || 0.1), curUnit)}
                          className="flex-1 min-w-0 bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-white font-mono" />
                        <select value={curUnit} onChange={(e) => setValue(curValue, e.target.value)}
                          className="bg-slate-900 border border-slate-700 rounded-lg px-2 py-1.5 text-xs text-white">
                          <option value="Ω">Ω</option>
                          <option value="kΩ">kΩ</option>
                          <option value="MΩ">MΩ</option>
                        </select>
                      </div>
                      <div className="flex items-center gap-1.5">
                        {bands.colors.map((c, i) => (
                          <span key={i} title={bands.names[i]} className="w-5 h-7 rounded border border-slate-700" style={{ backgroundColor: c }} />
                        ))}
                        <span className="text-[11px] font-mono text-slate-300 ml-1">
                          {bands.names.join(' · ')} = {formatResistance(ohms)}
                        </span>
                      </div>
                      <div className="flex flex-wrap gap-1">
                        {([[220, 'Ω'], [330, 'Ω'], [470, 'Ω'], [1, 'kΩ'], [4.7, 'kΩ'], [10, 'kΩ'], [100, 'kΩ'], [1, 'MΩ']] as Array<[number, string]>).map(([v, u]) => (
                          <button key={`${v}${u}`} onClick={() => setValue(v, u)}
                            className="px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 text-[11px] font-mono">
                            {v}{u}
                          </button>
                        ))}
                      </div>
                    </div>
                  );
                })()}

                {/* SG90 Servo Properties */}
                {selectedComponent.defId === 'sg90-servo' && (
                  <div className="space-y-3 bg-slate-950/60 p-3 rounded-xl border border-slate-800">
                    <div className="flex justify-between text-xs font-semibold text-slate-300 mb-1">
                      <span>Servo Target Angle</span>
                      <span className="text-sky-400 font-mono">
                        {selectedComponent.properties.angle ?? 90}°
                      </span>
                    </div>
                    <input aria-label="Servo target angle in degrees"
                      type="range"
                      min="0"
                      max="180"
                      value={selectedComponent.properties.angle ?? 90}
                      onChange={(e) => onUpdateComponentProperty(selectedComponent.id, 'angle', parseInt(e.target.value))}
                      className="w-full accent-sky-500 cursor-pointer"
                    />
                    <div className="flex justify-between text-[10px] text-slate-500 font-mono">
                      <span>0° (Min)</span>
                      <span>90° (Center)</span>
                      <span>180° (Max)</span>
                    </div>
                  </div>
                )}

                {/* LDR Light Sensor */}
                {selectedComponent.defId === 'ldr-module' && (
                  <div className="space-y-3 bg-slate-950/60 p-3 rounded-xl border border-slate-800">
                    <div className="flex justify-between text-xs font-semibold text-slate-300 mb-1">
                      <span>Lux Trigger Level</span>
                      <span className="text-sky-400 font-mono">
                        {selectedComponent.properties.luxThreshold || 500} ADC
                      </span>
                    </div>
                    <input aria-label="Lux trigger level"
                      type="range"
                      min="50"
                      max="1023"
                      value={selectedComponent.properties.luxThreshold || 500}
                      onChange={(e) => onUpdateComponentProperty(selectedComponent.id, 'luxThreshold', parseInt(e.target.value))}
                      className="w-full accent-sky-500 cursor-pointer"
                    />
                  </div>
                )}

                {/* 16x2 LCD */}
                {selectedComponent.defId === 'lcd-1602-i2c' && (
                  <div className="space-y-3 bg-slate-950/60 p-3 rounded-xl border border-slate-800">
                    <div>
                      <label className="block text-[11px] text-slate-400 mb-1">Row 1 Text (16 chars)</label>
                      <input
                        type="text"
                        maxLength={16}
                        value={selectedComponent.properties.line1 || 'STEAM LAB 2026'}
                        onChange={(e) => onUpdateComponentProperty(selectedComponent.id, 'line1', e.target.value)}
                        className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1 text-xs text-white font-mono"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-slate-400 mb-1">Row 2 Text (16 chars)</label>
                      <input
                        type="text"
                        maxLength={16}
                        value={selectedComponent.properties.line2 || 'Ready...'}
                        onChange={(e) => onUpdateComponentProperty(selectedComponent.id, 'line2', e.target.value)}
                        className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1 text-xs text-white font-mono"
                      />
                    </div>
                  </div>
                )}

                {/* Avometer DMM Properties */}
                {selectedComponent.defId === 'avometer-dmm' && (
                  <div className="space-y-3 bg-slate-950/60 p-3 rounded-xl border border-slate-800">
                    <label className="block text-xs font-semibold text-slate-300">
                      Multimeter Measurement Mode
                    </label>
                    <div className="grid grid-cols-3 gap-1.5">
                      {[
                        { id: 'voltmeter', label: 'Voltmeter (V)', desc: 'Parallel Voltage' },
                        { id: 'ammeter', label: 'Ammeter (mA)', desc: 'Series Current' },
                        { id: 'ohmmeter', label: 'Ohms (Ω)', desc: 'Resistance' }
                      ].map(m => (
                        <button
                          key={m.id}
                          onClick={() => onUpdateComponentProperty(selectedComponent.id, 'mode', m.id)} aria-pressed={(selectedComponent.properties.mode || 'voltmeter') === m.id}
                          className={cn(
                            "py-2 px-1 rounded-lg text-[11px] font-bold border transition-all flex flex-col items-center gap-0.5",
                            (selectedComponent.properties.mode || 'voltmeter') === m.id
                              ? "bg-amber-500/20 text-amber-300 border-amber-500/50 shadow-sm"
                              : "border-slate-800 text-slate-400 hover:border-slate-700 hover:text-white"
                          )}
                        >
                          <span>{m.label}</span>
                          <span className="text-[9px] font-normal text-slate-400">{m.desc}</span>
                        </button>
                      ))}
                    </div>

                    <div className="text-[11px] text-slate-400 space-y-1 bg-slate-900/60 p-2.5 rounded-lg border border-slate-800">
                      <div className="text-amber-400 font-semibold flex items-center gap-1">
                        <span>Terminal Probes Instructions:</span>
                      </div>
                      <p>• <strong>Red Probe</strong>: Wire from either red jack (V/Ω or 10A) — both measure in the simulator.</p>
                      <p>• <strong>Black Probe (COM Jack)</strong>: Wire to ground reference or return path.</p>
                      <p>• <strong>Current (mA)</strong>: Break the loop and put the meter <strong>in series</strong> with the load (e.g. 5V → meter → resistor → LED → GND). Across a supply it warns FUSE.</p>
                    </div>
                  </div>
                )}
              </div>

              {/* Pin Mappings & Connected Wires */}
              <div className="space-y-2.5">
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400">
                  Pin Mappings ({connectedWires.length} wired)
                </h4>
                <div className="space-y-1.5">
                  {/* Breadboards have 400/830 holes: list only wired holes */}
                  {(componentDef.pins.length > 60
                    ? componentDef.pins.filter(pin => connectedWires.some(w =>
                        (w.fromComponentId === selectedComponent.id && w.fromPinId === pin.id) ||
                        (w.toComponentId === selectedComponent.id && w.toPinId === pin.id)))
                    : componentDef.pins).map(pin => {
                    const wire = connectedWires.find(w => 
                      (w.fromComponentId === selectedComponent.id && w.fromPinId === pin.id) ||
                      (w.toComponentId === selectedComponent.id && w.toPinId === pin.id)
                    );
                    const otherCompId = wire ? (wire.fromComponentId === selectedComponent.id ? wire.toComponentId : wire.fromComponentId) : null;
                    const otherComp = otherCompId ? allComponents.find(c => c.id === otherCompId) : null;

                    return (
                      <div
                        key={pin.id}
                        className="bg-slate-950/70 border border-slate-800 rounded-lg px-2.5 py-2 flex items-center justify-between text-xs"
                      >
                        <div className="flex items-center gap-2">
                          <span className={cn(
                            "w-2 h-2 rounded-full",
                            pin.type === 'power' ? "bg-red-400" :
                            pin.type === 'gnd' ? "bg-slate-400" :
                            pin.type === 'analog' ? "bg-emerald-400" : "bg-sky-400"
                          )} />
                          <span className="font-semibold text-slate-200">{pin.name}</span>
                        </div>
                        {wire ? (
                          <div className="flex items-center gap-1.5">
                            <span 
                              className="w-2.5 h-2.5 rounded-full border border-slate-700" 
                              style={{ backgroundColor: wire.color }} 
                            />
                            <span className="text-[11px] text-sky-400 truncate max-w-[100px]">
                              → {otherComp?.name || 'Wire'}
                            </span>
                          </div>
                        ) : (
                          <span className="text-[10px] text-slate-500 font-mono">Unconnected</span>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            </>
          ) : (
            /* Empty State: Workspace Overview */
            <div className="space-y-5 text-center py-6">
              <div className="w-12 h-12 mx-auto rounded-xl bg-slate-800/80 border border-slate-700 flex items-center justify-center text-slate-400">
                <Sliders className="w-6 h-6 text-sky-400" />
              </div>
              <div className="space-y-1">
                <h4 className="text-sm font-bold text-slate-200">No Component Selected</h4>
                <p className="text-xs text-slate-400 max-w-xs mx-auto">
                  Click on any component on the canvas to inspect its pins, threshold values, and wiring parameters.
                </p>
              </div>

              {/* Workspace Circuit Health Checklist */}
              <div className="text-left bg-slate-950/80 border border-slate-800 rounded-xl p-3.5 space-y-2.5">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  Circuit Workspace Summary
                </span>
                <div className="space-y-2 text-xs">
                  <div className="flex justify-between text-slate-300">
                    <span>Placed Components:</span>
                    <span className="font-mono text-sky-400">{allComponents.length}</span>
                  </div>
                  <div className="flex justify-between text-slate-300">
                    <span>Active Connecting Wires:</span>
                    <span className="font-mono text-sky-400">{wires.length}</span>
                  </div>
                  <div className="flex justify-between text-slate-300">
                    <span>Microcontroller Brain:</span>
                    <span className="font-mono text-emerald-400">
                      {allComponents.some(c => c.category === 'microcontrollers') ? 'Detected' : 'None placed'}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 2: CODE EDITOR PANEL */}
      {activeTab === 'code' && (
        <div className="flex-1 flex flex-col min-h-0 bg-slate-950">
          {/* Code Controls Sub-Header */}
          <div className="p-3 border-b border-slate-800 space-y-2.5 bg-slate-900/60">
            {/* One code tab per Arduino on the canvas */}
            {mcuComponents.length > 1 && (
              <div className="flex items-center gap-1 flex-wrap" role="tablist" aria-label="Arduino sketches">
                {mcuComponents.map((mcu, i) => (
                  <button aria-label={`Sketch running on ${mcuLabel(i)}`}
                    key={mcu.id}
                    role="tab"
                    aria-selected={i === activeMcuIndex}
                    onClick={() => setActiveMcuId(mcu.id)}
                    className={cn(
                      "px-2.5 py-1 rounded-lg text-xs font-semibold border transition-all",
                      i === activeMcuIndex
                        ? "bg-sky-500 text-white border-sky-400"
                        : "bg-slate-950 text-slate-400 border-slate-800 hover:text-slate-200"
                    )}
                    title={`Sketch running on ${mcuLabel(i)}`}
                  >
                    {mcuLabel(i)}
                  </button>
                ))}
                <span className="text-[10px] text-slate-500">
                  Blocks &amp; Auto-Code edit Arduino 1
                </span>
              </div>
            )}
            {/* Language & Programming Style Selectors */}
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center bg-slate-950 rounded-lg p-0.5 border border-slate-800 text-xs">
                <button
                  onClick={() => { setCodeLanguage('cpp'); handleSelectTemplate(selectedTemplateId, 'cpp'); }}
                  className={cn(
                    "px-2.5 py-1 rounded font-semibold transition-all",
                    codeLanguage === 'cpp' ? "bg-sky-500 text-white" : "text-slate-400 hover:text-slate-200"
                  )}
                >
                  C++ (Arduino)
                </button>
                <button
                  onClick={() => { setCodeLanguage('python'); handleSelectTemplate(selectedTemplateId, 'python'); }}
                  className={cn(
                    "px-2.5 py-1 rounded font-semibold transition-all",
                    codeLanguage === 'python' ? "bg-sky-500 text-white" : "text-slate-400 hover:text-slate-200"
                  )}
                >
                  Python
                </button>
              </div>

              {/* Mode: Text vs Block Based */}
              <div className="flex items-center bg-slate-950 rounded-lg p-0.5 border border-slate-800 text-xs">
                <button
                  onClick={() => setCodeMode('text')}
                  className={cn(
                    "px-2 py-1 rounded font-medium",
                    codeMode === 'text' ? "bg-slate-800 text-sky-400" : "text-slate-500 hover:text-slate-300"
                  )}
                >
                  Text
                </button>
                <button
                  onClick={() => setCodeMode('blocks')}
                  className={cn(
                    "px-2 py-1 rounded font-medium",
                    codeMode === 'blocks' ? "bg-slate-800 text-sky-400" : "text-slate-500 hover:text-slate-300"
                  )}
                >
                  Blocks
                </button>
              </div>
            </div>

            {/* Template Selector Dropdown & Generate Button */}
            <div className="flex items-center gap-2">
              <select aria-label="Starter code template"
                value={selectedTemplateId}
                onChange={(e) => handleSelectTemplate(e.target.value)}
                className="flex-1 bg-slate-950 border border-slate-800 rounded-lg px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-sky-500 truncate"
              >
                {STARTER_CODE_TEMPLATES.map(t => (
                  <option key={t.id} value={t.id}>{t.title}</option>
                ))}
              </select>

              <button aria-label="Synthesize sketch from canvas components"
                onClick={handleGenerateCodeFromCanvas}
                className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-sky-500/10 hover:bg-sky-500/20 text-sky-400 border border-sky-500/30 whitespace-nowrap cursor-pointer"
                title="Synthesize sketch from canvas components"
              >
                <Sparkles className="w-3 h-3" />
                <span>Auto-Code</span>
              </button>

              {onOpenLibraries && (
                <button aria-label="Browse and download Arduino libraries (OneWire, Servo, DHT, LiquidCrystal_I2C, NewPing...)"
                  onClick={onOpenLibraries}
                  className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-purple-500/10 hover:bg-purple-500/20 text-purple-300 border border-purple-500/30 whitespace-nowrap cursor-pointer"
                  title="Browse and download Arduino libraries (OneWire, Servo, DHT, LiquidCrystal_I2C, NewPing...)"
                >
                  <BookOpen className="w-3 h-3 text-purple-400" />
                  <span className="hidden sm:inline">Libraries</span>
                </button>
              )}
            </div>
          </div>

          {/* Block-based Mode View vs Text Code Editor */}
          {codeMode === 'blocks' ? (
            /* Blocks generate the first board's sketch */
            <BlockCodeEditor userCode={userCode} onUpdateCode={onUpdateCode} />
          ) : (
            /* Text-based Editor with Line Numbers */
            <div className="flex-1 flex overflow-hidden relative">
              {/* Line Numbers */}
              <div ref={lineNumbersRef} aria-hidden="true" className="w-10 shrink-0 bg-slate-950 border-r border-slate-800/80 text-right pr-2 py-3 font-mono text-[11px] leading-5 text-slate-600 select-none overflow-hidden">
                {activeCode.split('\n').map((_, i) => (
                  <div key={i} className="h-5 leading-5">{i + 1}</div>
                ))}
              </div>

              {/* Editable Code Textarea */}
              <textarea
                value={activeCode}
                onChange={(e) => updateActiveCode(e.target.value)}
                aria-label={mcuComponents.length > 1 ? `${mcuLabel(activeMcuIndex)} sketch` : 'Arduino sketch'}
                spellCheck={false}
                wrap="off"
                onScroll={(e) => {
                  if (lineNumbersRef.current) lineNumbersRef.current.scrollTop = e.currentTarget.scrollTop;
                }}
                className="flex-1 min-w-0 bg-slate-950 p-3 font-mono text-[11px] text-slate-200 leading-5 resize-none focus:outline-none overflow-auto whitespace-pre selection:bg-sky-500/30"
              />
            </div>
          )}

          {/* Code Footer: Copy, Download & Compile Actions */}
          <div className="p-2.5 border-t border-slate-800 bg-slate-900/80 flex items-center justify-between text-xs">
            <div className="flex items-center gap-1.5">
              <button aria-label="Copy code to clipboard"
                onClick={handleCopyCode}
                className="flex items-center gap-1 px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white transition-colors"
                title="Copy code to clipboard"
              >
                {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copied ? 'Copied' : 'Copy'}</span>
              </button>
              <button aria-label="Download code file"
                onClick={handleDownloadCode}
                className="flex items-center gap-1 px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white transition-colors"
                title="Download code file"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Save .{codeLanguage === 'cpp' ? 'ino' : 'py'}</span>
              </button>
            </div>

            <button
              onClick={onTriggerCompile}
              className="flex items-center gap-1.5 px-3 py-1 rounded font-bold bg-sky-500 hover:bg-sky-400 text-white shadow-sm"
            >
              <RefreshCw className={cn("w-3 h-3", isSimulating && "animate-spin")} />
              <span>Verify & Run</span>
            </button>
          </div>
        </div>
      )}

      {/* TAB 3: SIMULATION CONSOLE (logs / serial / logic analyzer) */}
      {activeTab === 'console' && consolePanel && (
        <BottomDrawer
          embedded
          isOpen
          onToggleOpen={() => setActiveTab('properties')}
          isSimulating={isSimulating}
          onToggleSimulation={consolePanel.onToggleSimulation}
          logs={consolePanel.logs}
          onClearLogs={consolePanel.onClearLogs}
          simulationState={consolePanel.simulationState}
          zoom={consolePanel.zoom}
          mcuOptions={consolePanel.mcuOptions}
        />
      )}
    </aside>
  );
};
