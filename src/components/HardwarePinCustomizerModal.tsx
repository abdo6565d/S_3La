import React, { useState, useMemo } from 'react';
import { 
  X, Cpu, AlertTriangle, CheckCircle2, RotateCcw, 
  Sparkles, Zap, ChevronRight, Check, Cable 
} from 'lucide-react';
import { cn } from '../lib/utils';
import { SELECTABLE_GPIO_PINS, ARDUINO_UNO_PINS } from './PinOutConfigSidebar';

export interface HardwarePinCustomizerModalProps {
  isOpen: boolean;
  onClose: () => void;
  activeComponentIds: string[];
  customPins: Record<string, string>;
  onUpdatePin: (compId: string, pin: string) => void;
  onResetPins: () => void;
}

interface ComponentPinRequirement {
  id: string;
  name: string;
  pins: Array<{
    role: string;
    key: string;
    defaultPin: string;
    allowed: 'digital' | 'pwm' | 'analog' | 'all';
  }>;
}

export const WORKBENCH_PIN_SPECS: Record<string, ComponentPinRequirement> = {
  'led': {
    id: 'led',
    name: 'LED Indicator',
    pins: [{ role: 'Anode (Signal via 220Ω)', key: 'led', defaultPin: 'D13', allowed: 'digital' }]
  },
  'led-red': {
    id: 'led-red',
    name: 'Red LED',
    pins: [{ role: 'Anode (Signal via 220Ω)', key: 'led-red', defaultPin: 'D13', allowed: 'digital' }]
  },
  'led-green': {
    id: 'led-green',
    name: 'Green LED',
    pins: [{ role: 'Anode (Signal via 220Ω)', key: 'led-green', defaultPin: 'D12', allowed: 'digital' }]
  },
  'led-blue': {
    id: 'led-blue',
    name: 'Blue LED',
    pins: [{ role: 'Anode (Signal via 220Ω)', key: 'led-blue', defaultPin: 'D11', allowed: 'pwm' }]
  },
  'led-yellow': {
    id: 'led-yellow',
    name: 'Yellow LED',
    pins: [{ role: 'Anode (Signal via 220Ω)', key: 'led-yellow', defaultPin: 'D10', allowed: 'digital' }]
  },
  'led-white': {
    id: 'led-white',
    name: 'White LED',
    pins: [{ role: 'Anode (Signal via 220Ω)', key: 'led-white', defaultPin: 'D9', allowed: 'digital' }]
  },
  'buzzer': {
    id: 'buzzer',
    name: 'Piezo Acoustic Buzzer',
    pins: [{ role: 'Signal (+)', key: 'buzzer', defaultPin: 'D8', allowed: 'digital' }]
  },
  'speaker': {
    id: 'speaker',
    name: 'Dynamic Audio Speaker',
    pins: [{ role: 'PWM Tone Signal', key: 'speaker', defaultPin: 'D9', allowed: 'pwm' }]
  },
  'servo-motor': {
    id: 'servo-motor',
    name: 'SG90 Servo Motor',
    pins: [{ role: 'Control Signal (PWM)', key: 'servo-motor', defaultPin: 'D6', allowed: 'pwm' }]
  },
  'ultrasonic': {
    id: 'ultrasonic',
    name: 'HC-SR04 Ultrasonic Sonar',
    pins: [
      { role: 'Trigger Pin (TRIG)', key: 'ultrasonic-trig', defaultPin: 'D9', allowed: 'digital' },
      { role: 'Echo Pin (ECHO)', key: 'ultrasonic-echo', defaultPin: 'D10', allowed: 'digital' }
    ]
  },
  'ds18b20': {
    id: 'ds18b20',
    name: 'DS18B20 Temp Probe',
    pins: [{ role: '1-Wire Data', key: 'ds18b20', defaultPin: 'D2', allowed: 'digital' }]
  },
  'dht11': {
    id: 'dht11',
    name: 'DHT11 Temp & Humidity',
    pins: [{ role: 'Signal Pin', key: 'dht11', defaultPin: 'D2', allowed: 'digital' }]
  },
  'ldr': {
    id: 'ldr',
    name: 'LDR Light Sensor',
    pins: [{ role: 'Analog ADC Wiper', key: 'ldr', defaultPin: 'A0', allowed: 'analog' }]
  },
  'push-button': {
    id: 'push-button',
    name: 'Push Button Switch',
    pins: [{ role: 'Digital Input', key: 'push-button', defaultPin: 'D4', allowed: 'digital' }]
  },
  'pir-sensor': {
    id: 'pir-sensor',
    name: 'PIR Motion Sensor',
    pins: [{ role: 'Digital Alert Out', key: 'pir-sensor', defaultPin: 'D7', allowed: 'digital' }]
  },
  'relay': {
    id: 'relay',
    name: '5V Relay Module',
    pins: [{ role: 'IN Control Signal', key: 'relay', defaultPin: 'D7', allowed: 'digital' }]
  },
  'pump-motor': {
    id: 'pump-motor',
    name: 'Submersible Water Pump',
    pins: [{ role: 'Power/Relay Trigger', key: 'pump-motor', defaultPin: 'D5', allowed: 'digital' }]
  },
  'laser': {
    id: 'laser',
    name: 'Laser Diode Module',
    pins: [{ role: 'Signal Trigger', key: 'laser', defaultPin: 'D7', allowed: 'digital' }]
  },
  'dc-motor': {
    id: 'dc-motor',
    name: 'DC Motor Speed (L298N)',
    pins: [{ role: 'Enable / PWM (ENA)', key: 'dc-motor', defaultPin: 'D5', allowed: 'pwm' }]
  },
  'potentiometer': {
    id: 'potentiometer',
    name: 'Analog Potentiometer',
    pins: [{ role: 'Analog Wiper', key: 'potentiometer', defaultPin: 'A1', allowed: 'analog' }]
  },
  'soil-moisture': {
    id: 'soil-moisture',
    name: 'Soil Moisture Sensor',
    pins: [{ role: 'Analog Signal', key: 'soil-moisture', defaultPin: 'A0', allowed: 'analog' }]
  },
  'water-level': {
    id: 'water-level',
    name: 'Water Depth Sensor',
    pins: [{ role: 'Analog Reading', key: 'water-level', defaultPin: 'A0', allowed: 'analog' }]
  },
  'gas-sensor': {
    id: 'gas-sensor',
    name: 'MQ-2 Gas / Smoke Sensor',
    pins: [{ role: 'Analog Reading', key: 'gas-sensor', defaultPin: 'A0', allowed: 'analog' }]
  },
  'ir-sensor': {
    id: 'ir-sensor',
    name: 'IR Obstacle Proximity',
    pins: [{ role: 'Digital Out (OUT)', key: 'ir-sensor', defaultPin: 'D8', allowed: 'digital' }]
  },
  'joystick': {
    id: 'joystick',
    name: 'Analog Joystick Module',
    pins: [
      { role: 'X-Axis (VRx)', key: 'joystick-x', defaultPin: 'A1', allowed: 'analog' },
      { role: 'Y-Axis (VRy)', key: 'joystick-y', defaultPin: 'A2', allowed: 'analog' },
      { role: 'Push Button (SW)', key: 'joystick-sw', defaultPin: 'D2', allowed: 'digital' }
    ]
  },
  'mpu6050': {
    id: 'mpu6050',
    name: 'MPU6050 6-Axis Gyro / Accel',
    pins: [
      { role: 'I2C Serial Data (SDA)', key: 'mpu6050-sda', defaultPin: 'A4', allowed: 'analog' },
      { role: 'I2C Serial Clock (SCL)', key: 'mpu6050-scl', defaultPin: 'A5', allowed: 'analog' }
    ]
  },
  'lcd-i2c': {
    id: 'lcd-i2c',
    name: '16x2 I2C LCD Display',
    pins: [
      { role: 'I2C Serial Data (SDA)', key: 'lcd-sda', defaultPin: 'A4', allowed: 'analog' },
      { role: 'I2C Serial Clock (SCL)', key: 'lcd-scl', defaultPin: 'A5', allowed: 'analog' }
    ]
  },
  'rotary-encoder': {
    id: 'rotary-encoder',
    name: 'Rotary Encoder Knob',
    pins: [
      { role: 'Clock (CLK)', key: 'encoder-clk', defaultPin: 'D2', allowed: 'digital' },
      { role: 'Data (DT)', key: 'encoder-dt', defaultPin: 'D3', allowed: 'digital' },
      { role: 'Switch (SW)', key: 'encoder-sw', defaultPin: 'D4', allowed: 'digital' }
    ]
  },
  'color-sensor': {
    id: 'color-sensor',
    name: 'TCS3200 Color Sensor',
    pins: [{ role: 'Frequency Out (OUT)', key: 'color-sensor', defaultPin: 'D8', allowed: 'digital' }]
  },
  'stepper-motor': {
    id: 'stepper-motor',
    name: '28BYJ-48 Stepper Motor',
    pins: [{ role: 'ULN2003 Driver IN1', key: 'stepper-motor', defaultPin: 'D8', allowed: 'digital' }]
  },
  'vibrator': {
    id: 'vibrator',
    name: 'Haptic Vibration Motor',
    pins: [{ role: 'Signal Pin', key: 'vibrator', defaultPin: 'D6', allowed: 'digital' }]
  },
  'dfplayer': {
    id: 'dfplayer',
    name: 'DFPlayer Mini MP3 Player',
    pins: [
      { role: 'Software Serial TX', key: 'dfplayer-tx', defaultPin: 'D10', allowed: 'digital' },
      { role: 'Software Serial RX', key: 'dfplayer-rx', defaultPin: 'D11', allowed: 'digital' }
    ]
  },
  'hc-05': {
    id: 'hc-05',
    name: 'HC-05 Bluetooth Serial',
    pins: [
      { role: 'Software Serial RX', key: 'hc05-rx', defaultPin: 'D10', allowed: 'digital' },
      { role: 'Software Serial TX', key: 'hc05-tx', defaultPin: 'D11', allowed: 'digital' }
    ]
  }
};

export default function HardwarePinCustomizerModal({
  isOpen,
  onClose,
  activeComponentIds,
  customPins,
  onUpdatePin,
  onResetPins
}: HardwarePinCustomizerModalProps) {
  const [activeTab, setActiveTab] = useState<'matrix' | 'code'>('matrix');
  const [scope, setScope] = useState<'bench' | 'all'>('bench');
  const [searchQuery, setSearchQuery] = useState('');

  if (!isOpen) return null;

  const displayedComponentIds = useMemo(() => {
    let list = scope === 'bench' ? activeComponentIds : Object.keys(WORKBENCH_PIN_SPECS);
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      list = list.filter(id => {
        const spec = WORKBENCH_PIN_SPECS[id];
        return id.toLowerCase().includes(q) || (spec && spec.name.toLowerCase().includes(q));
      });
    }
    return list;
  }, [scope, activeComponentIds, searchQuery]);

  // Compute pin conflict map
  const pinOccupancy = useMemo(() => {
    const map: Record<string, string[]> = {};
    activeComponentIds.forEach(compId => {
      const spec = WORKBENCH_PIN_SPECS[compId];
      if (spec) {
        spec.pins.forEach(p => {
          const assigned = customPins[p.key] || p.defaultPin;
          if (!map[assigned]) map[assigned] = [];
          map[assigned].push(`${spec.name} (${p.role})`);
        });
      }
    });
    return map;
  }, [activeComponentIds, customPins]);

  const conflicts = useMemo(() => {
    return Object.entries(pinOccupancy).filter(([_, items]) => items.length > 1);
  }, [pinOccupancy]);

  // Auto-resolve overlapping pins cleanly
  const handleAutoResolveConflicts = () => {
    const usedPins = new Set<string>();
    const availableDigital = ['D13', 'D12', 'D11', 'D10', 'D9', 'D8', 'D7', 'D6', 'D5', 'D4', 'D3', 'D2'];
    const availableAnalog = ['A0', 'A1', 'A2', 'A3', 'A4', 'A5'];

    activeComponentIds.forEach(compId => {
      const spec = WORKBENCH_PIN_SPECS[compId];
      if (!spec) return;

      spec.pins.forEach(p => {
        const current = customPins[p.key] || p.defaultPin;
        if (!usedPins.has(current)) {
          usedPins.add(current);
        } else {
          // Find replacement pin
          let replacement: string | undefined;
          if (p.allowed === 'analog') {
            replacement = availableAnalog.find(pin => !usedPins.has(pin));
          } else if (p.allowed === 'pwm') {
            replacement = ['D11', 'D10', 'D9', 'D6', 'D5', 'D3'].find(pin => !usedPins.has(pin));
          }
          if (!replacement) {
            replacement = availableDigital.find(pin => !usedPins.has(pin));
          }

          if (replacement) {
            usedPins.add(replacement);
            onUpdatePin(p.key, replacement);
          }
        }
      });
    });
  };

  // Generate Arduino C++ Pin Mapping snippet
  const arduinoCodeSnippet = useMemo(() => {
    const lines: string[] = [
      '// =========================================',
      '// ARDUINO UNO HARDWARE PIN ALLOCATION',
      '// Hardware Abstraction Layer (HAL) Synchronized',
      '// =========================================',
      ''
    ];

    activeComponentIds.forEach(compId => {
      const spec = WORKBENCH_PIN_SPECS[compId];
      if (spec) {
        lines.push(`// --- ${spec.name} ---`);
        spec.pins.forEach(p => {
          const pin = customPins[p.key] || p.defaultPin;
          const varName = `PIN_${p.key.toUpperCase().replace(/[^A-Z0-9_]/g, '_')}`;
          const pinNum = pin.startsWith('A') ? pin : pin.replace(/^D/, '');
          lines.push(`const int ${varName} = ${pinNum}; // ${p.role}`);
        });
        lines.push('');
      }
    });

    lines.push('void setup() {');
    lines.push('  Serial.begin(9600);');
    activeComponentIds.forEach(compId => {
      const spec = WORKBENCH_PIN_SPECS[compId];
      if (spec) {
        spec.pins.forEach(p => {
          const varName = `PIN_${p.key.toUpperCase().replace(/[^A-Z0-9_]/g, '_')}`;
          const isInput = p.allowed === 'analog' || p.role.toLowerCase().includes('in') || p.role.toLowerCase().includes('echo') || p.role.toLowerCase().includes('wiper');
          lines.push(`  pinMode(${varName}, ${isInput ? 'INPUT' : 'OUTPUT'});`);
        });
      }
    });
    lines.push('}');
    return lines.join('\n');
  }, [activeComponentIds, customPins]);

  return (
    <div role="dialog" aria-modal="true" aria-label="Hardware pin customizer" className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-200">
      <div 
        className="bg-[#0f1218] border border-cyan-500/30 rounded-2xl w-full max-w-4xl max-h-[92vh] flex flex-col shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-6 py-4 bg-gradient-to-r from-cyan-950/40 via-slate-900 to-blue-950/40 border-b border-white/10 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-cyan-500/20 border border-cyan-500/40 flex items-center justify-center text-cyan-300">
              <Cpu className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-white uppercase tracking-wider flex items-center gap-2">
                <span>Hardware Simulation Pin Customizer</span>
                <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-cyan-500/20 text-cyan-300 border border-cyan-500/30">
                  HAL Linked
                </span>
              </h3>
              <p className="text-xs text-slate-400">
                Customize any Arduino pin to immediately connect your components to the logic code.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {conflicts.length > 0 && (
              <button aria-label="Automatically shift overlapping components to available free pins"
                type="button"
                onClick={handleAutoResolveConflicts}
                className="px-2.5 py-1 bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 border border-amber-500/40 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5"
                title="Automatically shift overlapping components to available free pins"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>Auto-Resolve Conflicts</span>
              </button>
            )}

            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Tab & Filter Bar */}
        <div className="px-6 py-2.5 bg-black/60 border-b border-white/10 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setActiveTab('matrix')}
              className={cn(
                "px-3 py-1.5 rounded-lg font-bold transition-all flex items-center gap-1.5",
                activeTab === 'matrix' 
                  ? "bg-cyan-500 text-black shadow-sm" 
                  : "text-slate-400 hover:text-white hover:bg-white/5"
              )}
            >
              <Cable className="w-3.5 h-3.5" />
              <span>Pin Matrix ({displayedComponentIds.length})</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('code')}
              className={cn(
                "px-3 py-1.5 rounded-lg font-bold transition-all flex items-center gap-1.5",
                activeTab === 'code' 
                  ? "bg-cyan-500 text-black shadow-sm" 
                  : "text-slate-400 hover:text-white hover:bg-white/5"
              )}
            >
              <Zap className="w-3.5 h-3.5" />
              <span>Arduino C++ Header (#define)</span>
            </button>
          </div>

          <div className="flex items-center gap-3">
            <div className="flex items-center bg-black/40 border border-white/10 rounded-lg p-0.5">
              <button
                type="button"
                onClick={() => setScope('bench')}
                className={cn(
                  "px-2.5 py-1 rounded text-[11px] font-semibold transition-all",
                  scope === 'bench' ? "bg-white/15 text-white" : "text-slate-400 hover:text-white"
                )}
              >
                On Bench ({activeComponentIds.length})
              </button>
              <button
                type="button"
                onClick={() => setScope('all')}
                className={cn(
                  "px-2.5 py-1 rounded text-[11px] font-semibold transition-all",
                  scope === 'all' ? "bg-white/15 text-white" : "text-slate-400 hover:text-white"
                )}
              >
                All Components ({Object.keys(WORKBENCH_PIN_SPECS).length})
              </button>
            </div>

            <input aria-label="Search component or pin..."
              type="text"
              placeholder="Search component or pin..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="bg-black/40 border border-white/10 rounded-lg px-2.5 py-1 text-xs text-white placeholder:text-slate-500 w-44 focus:outline-none focus:border-cyan-400"
            />
          </div>
        </div>

        {/* Conflict Warning Banner if any pin is shared */}
        {conflicts.length > 0 && (
          <div className="px-6 py-2.5 bg-amber-500/15 border-b border-amber-500/30 flex items-center justify-between gap-2 text-xs text-amber-200 font-mono">
            <div className="flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
              <span>
                <strong>Pin Conflict Detected:</strong> {conflicts.map(([pin, list]) => `${pin} is assigned to ${list.length} components`).join('; ')}. Choose unique pins or click Auto-Resolve.
              </span>
            </div>
            <button
              type="button"
              onClick={handleAutoResolveConflicts}
              className="px-2 py-0.5 bg-amber-500 text-black font-bold rounded text-[10px] hover:bg-amber-400 shrink-0"
            >
              Fix Overlaps
            </button>
          </div>
        )}

        {/* Content Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {activeTab === 'code' ? (
            <div className="space-y-3">
              <div className="flex items-center justify-between text-xs text-slate-400">
                <span>The Arduino sketch automatically synchronizes with these pin definitions:</span>
                <span className="text-[10px] font-mono text-cyan-300">Read-Only Generated C++</span>
              </div>
              <pre className="bg-black/80 border border-white/10 rounded-xl p-4 font-mono text-xs text-emerald-400 overflow-x-auto max-h-[50vh] leading-relaxed">
                {arduinoCodeSnippet}
              </pre>
            </div>
          ) : (
            <>
              {/* Visual Arduino Header Map */}
              <div className="bg-black/40 border border-white/10 rounded-xl p-4 space-y-2">
                <div className="flex items-center justify-between text-xs font-bold text-slate-300 uppercase tracking-wider">
                  <span className="flex items-center gap-1.5">
                    <Cable className="w-4 h-4 text-cyan-400" />
                    Arduino Uno Header Allocation
                  </span>
                  <span className="text-[10px] font-mono text-slate-500">
                    {Object.keys(pinOccupancy).length} Pins Occupied
                  </span>
                </div>

                {/* Header Pins Row */}
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {['D13', 'D12', 'D11', 'D10', 'D9', 'D8', 'D7', 'D6', 'D5', 'D4', 'D3', 'D2', 'A0', 'A1', 'A2', 'A3', 'A4', 'A5'].map(pinId => {
                    const isOccupied = !!pinOccupancy[pinId];
                    const count = pinOccupancy[pinId]?.length || 0;
                    const isConflict = count > 1;

                    return (
                      <div
                        key={pinId}
                        className={cn(
                          "px-2 py-1 rounded-md text-[10px] font-mono font-bold border transition-all flex items-center gap-1",
                          isConflict
                            ? "bg-amber-500/20 text-amber-300 border-amber-500/50 animate-pulse"
                            : isOccupied 
                            ? "bg-cyan-500/20 text-cyan-300 border-cyan-500/50" 
                            : "bg-white/5 text-slate-500 border-white/5"
                        )}
                        title={isOccupied ? `Assigned to: ${pinOccupancy[pinId].join(', ')}` : 'Available Pin'}
                      >
                        <span>{pinId}</span>
                        {isOccupied && <span className="w-1.5 h-1.5 rounded-full bg-cyan-400" />}
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Component List */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400">
                    Component Pin Mappings ({displayedComponentIds.length})
                  </h4>
                  <span className="text-[10px] text-slate-500">
                    Select any pin to immediately rewire in the simulation
                  </span>
                </div>

                {displayedComponentIds.length === 0 ? (
                  <div className="text-center py-8 text-slate-500 text-xs italic">
                    No components found matching "{searchQuery}"
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {displayedComponentIds.map(compId => {
                      const spec = WORKBENCH_PIN_SPECS[compId] || {
                        id: compId,
                        name: compId.toUpperCase(),
                        pins: [{ role: 'Signal Pin', key: compId, defaultPin: 'D13', allowed: 'all' as const }]
                      };

                      const isOnBench = activeComponentIds.includes(compId);

                      return (
                        <div 
                          key={compId}
                          className={cn(
                            "border rounded-xl p-3.5 space-y-2.5 transition-all",
                            isOnBench 
                              ? "bg-black/60 border-cyan-500/30" 
                              : "bg-black/30 border-white/5 opacity-80"
                          )}
                        >
                          <div className="flex items-center justify-between text-xs font-bold text-white">
                            <span className="flex items-center gap-1.5">
                              <span>{spec.name}</span>
                              {isOnBench && (
                                <span className="text-[9px] font-mono px-1.5 py-0.2 rounded bg-cyan-500/15 text-cyan-300 border border-cyan-500/30">
                                  On Bench
                                </span>
                              )}
                            </span>
                            <span className="text-[10px] font-mono text-cyan-400 uppercase">
                              {compId}
                            </span>
                          </div>

                          <div className="space-y-2">
                            {spec.pins.map(p => {
                              const currentPin = customPins[p.key] || p.defaultPin;
                              const filteredPins = SELECTABLE_GPIO_PINS.filter(pinDef => {
                                if (p.allowed === 'pwm') return pinDef.group === 'PWM Pins';
                                if (p.allowed === 'analog') return pinDef.group === 'Analog Pins';
                                if (p.allowed === 'digital') return pinDef.group === 'Digital Pins' || pinDef.group === 'PWM Pins';
                                return true;
                              });

                              const isConflicted = (pinOccupancy[currentPin]?.length || 0) > 1;

                              return (
                                <div key={p.key} className="flex items-center justify-between gap-2 text-xs">
                                  <span className={cn(
                                    "text-[11px] truncate flex items-center gap-1",
                                    isConflicted ? "text-amber-400 font-semibold" : "text-slate-400"
                                  )}>
                                    {isConflicted && <AlertTriangle className="w-3 h-3 text-amber-400 shrink-0" />}
                                    <span>{p.role}:</span>
                                  </span>

                                  <select
                                    value={currentPin}
                                    onChange={(e) => onUpdatePin(p.key, e.target.value)}
                                    className={cn(
                                      "bg-slate-900 border font-mono text-xs rounded-lg px-2.5 py-1 focus:outline-none cursor-pointer transition-colors",
                                      isConflicted 
                                        ? "border-amber-500 text-amber-300" 
                                        : "border-slate-700 text-cyan-300 focus:border-cyan-400"
                                    )}
                                  >
                                    {filteredPins.map(pinDef => (
                                      <option key={pinDef.id} value={pinDef.id}>
                                        {pinDef.id} {pinDef.group === 'PWM Pins' ? '(PWM ~)' : pinDef.group === 'Analog Pins' ? '(ADC)' : ''}
                                      </option>
                                    ))}
                                  </select>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-4 bg-slate-950 border-t border-white/10 flex items-center justify-between">
          <button
            type="button"
            onClick={onResetPins}
            className="px-3 py-1.5 rounded-lg text-xs font-semibold text-slate-400 hover:text-white hover:bg-white/5 transition-colors flex items-center gap-1.5"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset to Recommended Pins</span>
          </button>

          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2 bg-cyan-600 hover:bg-cyan-500 text-white font-bold text-xs rounded-xl transition-all shadow-md flex items-center gap-1.5"
          >
            <Check className="w-4 h-4" />
            <span>Apply Pin Configuration</span>
          </button>
        </div>
      </div>
    </div>
  );
}
