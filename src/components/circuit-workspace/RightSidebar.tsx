import React, { useState } from 'react';
import { 
  Sliders, Code, Copy, Check, Download, Sparkles, RefreshCw,
  Layers, Settings, Info, Trash2, Cpu, Zap, Radio, Terminal, FileCode, BookOpen, ChevronRight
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
  isSimulating: boolean;
  onTriggerCompile: () => void;
  onOpenLibraries?: () => void;
  onCollapse?: () => void;
}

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
  isSimulating,
  onTriggerCompile,
  onOpenLibraries,
  onCollapse
}) => {
  const [activeTab, setActiveTab] = useState<'properties' | 'code'>('properties');
  const [codeLanguage, setCodeLanguage] = useState<'cpp' | 'python'>('cpp');
  const [codeMode, setCodeMode] = useState<'text' | 'blocks'>('text');
  const [copied, setCopied] = useState(false);
  const [selectedTemplateId, setSelectedTemplateId] = useState<string>('hcsr04-radar');

  // Wires connected to selected component
  const connectedWires = selectedComponent 
    ? wires.filter(w => w.fromComponentId === selectedComponent.id || w.toComponentId === selectedComponent.id)
    : [];

  const handleCopyCode = () => {
    navigator.clipboard.writeText(userCode);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleDownloadCode = () => {
    const ext = codeLanguage === 'cpp' ? 'ino' : 'py';
    const blob = new Blob([userCode], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `steam_circuit_sketch.${ext}`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleSelectTemplate = (templateId: string) => {
    setSelectedTemplateId(templateId);
    const tmpl = STARTER_CODE_TEMPLATES.find(t => t.id === templateId);
    if (tmpl) {
      if (codeLanguage === 'python') {
        // Python equivalent starter
        onUpdateCode(generatePythonVersion(tmpl.id));
      } else {
        onUpdateCode(tmpl.code);
      }
    }
  };

  // Auto-generate C++ code from placed components and connected wires
  const handleGenerateCodeFromCanvas = () => {
    const hasUno = allComponents.some(c => c.defId === 'arduino-uno');
    const hasUltrasonic = allComponents.some(c => c.defId === 'hc-sr04');
    const hasLed = allComponents.some(c => c.defId === 'led-5mm');
    const hasLdr = allComponents.some(c => c.defId === 'ldr-module');
    const hasServo = allComponents.some(c => c.defId === 'sg90-servo');
    const hasBuzzer = allComponents.some(c => c.defId === 'piezo-buzzer');
    const hasDht = allComponents.some(c => c.defId === 'dht11-sensor' || c.defId === 'dht11');
    const hasDs18 = allComponents.some(c => c.defId === 'ds18b20-probe' || c.defId === 'ds18b20');

    // Find actual LED pin connected on canvas
    const ledComp = allComponents.find(c => c.defId === 'led-5mm');
    let detectedLedPin = 13;
    if (ledComp) {
      const ledWires = wires.filter(w => w.fromComponentId === ledComp.id || w.toComponentId === ledComp.id);
      for (const lw of ledWires) {
        const otherId = lw.fromComponentId === ledComp.id ? lw.toComponentId : lw.fromComponentId;
        const otherPin = lw.fromComponentId === ledComp.id ? lw.toPinId : lw.fromPinId;
        if (otherId.includes('uno')) {
          const num = parseInt(otherPin.replace(/^[dp]/i, ''), 10);
          if (!isNaN(num)) { detectedLedPin = num; break; }
        } else if (otherId.includes('res')) {
          const resWires = wires.filter(w => (w.fromComponentId === otherId || w.toComponentId === otherId) && (w.fromComponentId.includes('uno') || w.toComponentId.includes('uno')));
          for (const rw of resWires) {
            const uPin = rw.fromComponentId.includes('uno') ? rw.fromPinId : rw.toPinId;
            const num = parseInt(uPin.replace(/^[dp]/i, ''), 10);
            if (!isNaN(num)) { detectedLedPin = num; break; }
          }
        }
      }
    }

    let generated = `// --- Generated Circuit Code for STEAM Lab ---
// Auto-compiled from ${allComponents.length} canvas components & ${wires.length} wires

`;
    if (hasDht) {
      generated += `#include <DHT.h>

#define DHTPIN 8
#define DHTTYPE DHT11
DHT dht(DHTPIN, DHTTYPE);
const int ledPin = ${detectedLedPin};

void setup() {
  Serial.begin(9600);
  dht.begin();
  pinMode(ledPin, OUTPUT);
  Serial.println("DHT11 Sensor & LED Initialized");
}

void loop() {
  delay(2000);
  float tempC = dht.readTemperature();
  float humidity = dht.readHumidity();

  if (isnan(tempC) || isnan(humidity)) {
    Serial.println("Error: Failed to read from DHT sensor!");
    digitalWrite(ledPin, LOW);
    return;
  }

  Serial.print("Humidity: ");
  Serial.print(humidity);
  Serial.print("%  |  ");
  Serial.print("Temperature: ");
  Serial.print(tempC);
  Serial.println(" °C");

  if (tempC > 20) {
    digitalWrite(ledPin, HIGH);
    Serial.println("Warning: Temperature exceeded 20°C!");
  } else {
    digitalWrite(ledPin, LOW);
  }
}
`;
      onUpdateCode(generated);
      return;
    }

    if (hasDs18) {
      generated += `#include <OneWire.h>
#include <DallasTemperature.h>

const int ONE_WIRE_BUS = 2; // Data line with pull-up resistor to 5V
const int ledPin = ${detectedLedPin};
const float TEMP_LIMIT = 25.0;

OneWire oneWire(ONE_WIRE_BUS);
DallasTemperature sensors(&oneWire);

void setup() {
  Serial.begin(9600);
  sensors.begin();
  pinMode(ledPin, OUTPUT);
  Serial.println("DS18B20 1-Wire Probe Initialized");
}

void loop() {
  sensors.requestTemperatures();
  float tempC = sensors.getTempCByIndex(0);

  Serial.print("Temperature: ");
  Serial.print(tempC);
  Serial.println(" °C");

  if (tempC > TEMP_LIMIT) {
    digitalWrite(ledPin, HIGH);
    Serial.println("High Temperature Alert: LED ON");
  } else {
    digitalWrite(ledPin, LOW);
  }
  delay(500);
}
`;
      onUpdateCode(generated);
      return;
    }

    if (hasServo) {
      generated += `#include <Servo.h>\nServo circuitServo;\n\n`;
    }

    // Pin definitions
    generated += `// Pin Assignments\n`;
    if (hasUltrasonic) {
      generated += `const int TRIG_PIN = 9;\nconst int ECHO_PIN = 10;\n`;
    }
    if (hasLed) {
      generated += `const int LED_PIN = ${detectedLedPin};\n`;
    }
    if (hasBuzzer) {
      generated += `const int BUZZER_PIN = 8;\n`;
    }
    if (hasLdr) {
      generated += `const int LDR_PIN = A0;\n`;
    }

    generated += `\nvoid setup() {\n  Serial.begin(9600);\n`;
    if (hasUltrasonic) {
      generated += `  pinMode(TRIG_PIN, OUTPUT);\n  pinMode(ECHO_PIN, INPUT);\n`;
    }
    if (hasLed) {
      generated += `  pinMode(LED_PIN, OUTPUT);\n`;
    }
    if (hasBuzzer) {
      generated += `  pinMode(BUZZER_PIN, OUTPUT);\n`;
    }
    if (hasServo) {
      generated += `  circuitServo.attach(9);\n`;
    }
    generated += `  Serial.println("Circuit Initialized and Running");\n}\n\n`;

    generated += `void loop() {\n`;
    if (hasUltrasonic) {
      generated += `  // Pulse HC-SR04 sonar\n  digitalWrite(TRIG_PIN, LOW);\n  delayMicroseconds(2);\n  digitalWrite(TRIG_PIN, HIGH);\n  delayMicroseconds(10);\n  digitalWrite(TRIG_PIN, LOW);\n\n  long duration = pulseIn(ECHO_PIN, HIGH);\n  float distance = duration * 0.034 / 2;\n  Serial.print("Simulation: Logs: Read: ");\n  Serial.print(distance);\n  Serial.println(" cm");\n\n`;
      if (hasLed) {
        generated += `  if (distance < 15 && distance > 0) {\n    digitalWrite(LED_PIN, HIGH);\n`;
        if (hasBuzzer) generated += `    tone(BUZZER_PIN, 1000);\n`;
        generated += `  } else {\n    digitalWrite(LED_PIN, LOW);\n`;
        if (hasBuzzer) generated += `    noTone(BUZZER_PIN);\n`;
        generated += `  }\n`;
      }
    } else if (hasLed) {
      generated += `  digitalWrite(LED_PIN, HIGH);\n  delay(1000);\n  digitalWrite(LED_PIN, LOW);\n  delay(1000);\n`;
    } else {
      generated += `  // Default main cycle\n  Serial.println("System Running - Status OK");\n  delay(500);\n`;
    }
    generated += `  delay(100);\n}\n`;

    onUpdateCode(generated);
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
    <aside className="w-84 xl:w-96 bg-slate-900/95 border-l border-slate-800 flex flex-col h-full select-none shrink-0 z-20">
      {/* Tab Switcher Header (Properties Pane vs Code Editor Panel) */}
      <div className="flex items-center border-b border-slate-800 bg-slate-950/60 p-1.5 gap-1 shrink-0">
        <button
          onClick={() => setActiveTab('properties')}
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
          onClick={() => setActiveTab('code')}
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
        {onCollapse && (
          <button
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
                  <button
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
                  <input
                    type="text"
                    value={selectedComponent.name}
                    onChange={(e) => onUpdateComponentName(selectedComponent.id, e.target.value)}
                    className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-sky-500"
                  />
                </div>

                <div className="grid grid-cols-2 gap-2 text-[11px] font-mono text-slate-400 pt-1 border-t border-slate-800">
                  <div>X: {Math.round(selectedComponent.x)} px</div>
                  <div>Y: {Math.round(selectedComponent.y)} px</div>
                  <div>ID: {selectedComponent.id.slice(-6)}</div>
                  <div>Pins: {componentDef.pins.length}</div>
                </div>
              </div>

              {/* Adjustable Parameters (Dynamic by Component Type) */}
              <div className="space-y-4">
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                  <Settings className="w-3.5 h-3.5 text-sky-400" />
                  Adjustable Properties
                </h4>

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
                      <input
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
                          onClick={() => onUpdateComponentProperty(selectedComponent.id, 'color', col)}
                          className={cn(
                            "py-1.5 rounded-lg text-xs font-semibold border transition-all",
                            (selectedComponent.properties.color || 'Red') === col
                              ? "bg-slate-800 text-white border-sky-500 shadow-sm"
                              : "border-slate-800 text-slate-400 hover:border-slate-700"
                          )}
                        >
                          {col}
                        </button>
                      ))}
                    </div>

                    <div>
                      <div className="flex justify-between text-xs font-semibold text-slate-300 mb-1">
                        <span>Blink Interval</span>
                        <span className="text-sky-400 font-mono">
                          {selectedComponent.properties.blinkRateMs || 500} ms
                        </span>
                      </div>
                      <input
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
                  const sensorCtrl = selectedComponent.properties?.sensorControl || 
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
                      variant="properties-panel"
                      isSimulating={isSimulating}
                    />
                  );
                })()}

                {/* Resistor Properties */}
                {(selectedComponent.defId === 'resistor-220' || selectedComponent.defId === 'resistor-10k') && (
                  <div className="space-y-3 bg-slate-950/60 p-3 rounded-xl border border-slate-800">
                    <label className="block text-xs font-semibold text-slate-300">
                      Resistance Value
                    </label>
                    <select
                      value={selectedComponent.properties.resistance || '220Ω'}
                      onChange={(e) => onUpdateComponentProperty(selectedComponent.id, 'resistance', e.target.value)}
                      className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-white"
                    >
                      <option value="220Ω">220Ω (LED Current Limiter)</option>
                      <option value="330Ω">330Ω (Standard Logic)</option>
                      <option value="1kΩ">1kΩ (Transistor Base)</option>
                      <option value="4.7kΩ">4.7kΩ (1-Wire Pull-Up)</option>
                      <option value="10kΩ">10kΩ (Button Pull-Down / LDR)</option>
                    </select>
                  </div>
                )}

                {/* SG90 Servo Properties */}
                {selectedComponent.defId === 'sg90-servo' && (
                  <div className="space-y-3 bg-slate-950/60 p-3 rounded-xl border border-slate-800">
                    <div className="flex justify-between text-xs font-semibold text-slate-300 mb-1">
                      <span>Servo Target Angle</span>
                      <span className="text-sky-400 font-mono">
                        {selectedComponent.properties.angle ?? 90}°
                      </span>
                    </div>
                    <input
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
                    <input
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
                          onClick={() => onUpdateComponentProperty(selectedComponent.id, 'mode', m.id)}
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
                      <p>• <strong>Red Probe (V/Ω Jack)</strong>: Wire to node under test / higher potential.</p>
                      <p>• <strong>Black Probe (COM Jack)</strong>: Wire to ground reference or return path.</p>
                      <p>• <strong>Current (10A Jack)</strong>: Place in series into a circuit loop branch.</p>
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
                  {componentDef.pins.map(pin => {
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
            {/* Language & Programming Style Selectors */}
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center bg-slate-950 rounded-lg p-0.5 border border-slate-800 text-xs">
                <button
                  onClick={() => { setCodeLanguage('cpp'); handleSelectTemplate(selectedTemplateId); }}
                  className={cn(
                    "px-2.5 py-1 rounded font-semibold transition-all",
                    codeLanguage === 'cpp' ? "bg-sky-500 text-white" : "text-slate-400 hover:text-slate-200"
                  )}
                >
                  C++ (Arduino)
                </button>
                <button
                  onClick={() => { setCodeLanguage('python'); handleSelectTemplate(selectedTemplateId); }}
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
              <select
                value={selectedTemplateId}
                onChange={(e) => handleSelectTemplate(e.target.value)}
                className="flex-1 bg-slate-950 border border-slate-800 rounded-lg px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-sky-500 truncate"
              >
                {STARTER_CODE_TEMPLATES.map(t => (
                  <option key={t.id} value={t.id}>{t.title}</option>
                ))}
              </select>

              <button
                onClick={handleGenerateCodeFromCanvas}
                className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-sky-500/10 hover:bg-sky-500/20 text-sky-400 border border-sky-500/30 whitespace-nowrap cursor-pointer"
                title="Synthesize sketch from canvas components"
              >
                <Sparkles className="w-3 h-3" />
                <span>Auto-Code</span>
              </button>

              {onOpenLibraries && (
                <button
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
            <div className="flex-1 p-3 overflow-y-auto space-y-3">
              <div className="bg-slate-900 border border-slate-800 rounded-xl p-3 text-xs text-slate-300 space-y-2">
                <span className="font-bold text-sky-400 flex items-center gap-1.5">
                  <Layers className="w-4 h-4" /> Block-Based Circuit Logic
                </span>
                <p className="text-[11px] text-slate-400">
                  Visual logic blocks automatically synchronize with the C++ Arduino engine.
                </p>
                <div className="space-y-2 pt-2">
                  <div className="bg-amber-500/10 border border-amber-500/30 p-2.5 rounded-lg text-amber-300 text-xs">
                    [When Arduino Starts] → Initialize Serial 9600 Baud
                  </div>
                  <div className="bg-sky-500/10 border border-sky-500/30 p-2.5 rounded-lg text-sky-300 text-xs">
                    [Forever Loop] → Read HC-SR04 Distance on Trig Pin 9, Echo Pin 10
                  </div>
                  <div className="bg-emerald-500/10 border border-emerald-500/30 p-2.5 rounded-lg text-emerald-300 text-xs pl-6">
                    [If Distance &lt; 15 cm] → Set Digital Pin 13 HIGH (LED ON)
                  </div>
                  <div className="bg-rose-500/10 border border-rose-500/30 p-2.5 rounded-lg text-rose-300 text-xs pl-6">
                    [Else] → Set Digital Pin 13 LOW (LED OFF)
                  </div>
                </div>
              </div>
            </div>
          ) : (
            /* Text-based Editor with Line Numbers */
            <div className="flex-1 flex overflow-hidden relative">
              {/* Line Numbers */}
              <div className="w-10 bg-slate-950 border-r border-slate-800/80 text-right pr-2 pt-3 font-mono text-[11px] text-slate-600 select-none overflow-hidden">
                {userCode.split('\n').map((_, i) => (
                  <div key={i} className="leading-5">{i + 1}</div>
                ))}
              </div>

              {/* Editable Code Textarea */}
              <textarea
                value={userCode}
                onChange={(e) => onUpdateCode(e.target.value)}
                spellCheck={false}
                className="flex-1 bg-slate-950 p-3 font-mono text-[11px] text-slate-200 leading-5 resize-none focus:outline-none overflow-auto whitespace-pre selection:bg-sky-500/30"
              />
            </div>
          )}

          {/* Code Footer: Copy, Download & Compile Actions */}
          <div className="p-2.5 border-t border-slate-800 bg-slate-900/80 flex items-center justify-between text-xs">
            <div className="flex items-center gap-1.5">
              <button
                onClick={handleCopyCode}
                className="flex items-center gap-1 px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white transition-colors"
                title="Copy code to clipboard"
              >
                {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copied ? 'Copied' : 'Copy'}</span>
              </button>
              <button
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
    </aside>
  );
};
