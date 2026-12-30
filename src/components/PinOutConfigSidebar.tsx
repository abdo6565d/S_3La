import React, { useState, useMemo } from 'react';
import { 
  X, AlertTriangle, CheckCircle2, RefreshCw, Cpu, 
  Sparkles, Zap, Radio, Bell, Eye, Thermometer, 
  Droplets, Volume2, ToggleRight, ArrowRightLeft, Info, HelpCircle
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { COMPONENT_RULES, allocatePins } from '../lib/selfProcessingEngine';
import { ConnectionMode } from '../constants';

interface PinOutConfigSidebarProps {
  isOpen: boolean;
  onClose: () => void;
  selectedComponentIds: string[];
  componentCounts: Record<string, number>;
  ledColors: string[];
  componentConnectionModes: Record<string, ConnectionMode>;
  customPinOverrides: Record<string, Record<string, string>>;
  onUpdatePinOverrides: (newOverrides: Record<string, Record<string, string>>) => void;
  onResetToDefaults: () => void;
}

// Arduino Uno Pin Definitions & Capabilities
export interface ArduinoPinDef {
  id: string;
  label: string;
  type: 'digital' | 'pwm' | 'analog' | 'power' | 'special';
  isPwm?: boolean;
  isInterrupt?: boolean;
  isAnalog?: boolean;
  isI2C?: boolean;
  isSPI?: boolean;
  notes?: string;
  side: 'top_digital' | 'bottom_power' | 'bottom_analog';
}

export const ARDUINO_UNO_PINS: ArduinoPinDef[] = [
  // Top Digital Header (Left to Right from AREF down to D0)
  { id: 'AREF', label: 'AREF', type: 'special', notes: 'Analog Reference Voltage', side: 'top_digital' },
  { id: 'GND_TOP', label: 'GND', type: 'power', notes: 'Ground Reference', side: 'top_digital' },
  { id: 'D13', label: 'D13', type: 'digital', isSPI: true, notes: 'SPI SCK / Built-in LED', side: 'top_digital' },
  { id: 'D12', label: 'D12', type: 'digital', isSPI: true, notes: 'SPI MISO', side: 'top_digital' },
  { id: 'D11', label: '~D11', type: 'pwm', isPwm: true, isSPI: true, notes: 'PWM ~ / SPI MOSI', side: 'top_digital' },
  { id: 'D10', label: '~D10', type: 'pwm', isPwm: true, isSPI: true, notes: 'PWM ~ / SPI SS', side: 'top_digital' },
  { id: 'D9', label: '~D9', type: 'pwm', isPwm: true, notes: 'PWM ~ (Servo / Buzzer / Timer1)', side: 'top_digital' },
  { id: 'D8', label: 'D8', type: 'digital', notes: 'Digital GPIO', side: 'top_digital' },
  { id: 'D7', label: 'D7', type: 'digital', notes: 'Digital GPIO', side: 'top_digital' },
  { id: 'D6', label: '~D6', type: 'pwm', isPwm: true, notes: 'PWM ~ (High frequency)', side: 'top_digital' },
  { id: 'D5', label: '~D5', type: 'pwm', isPwm: true, notes: 'PWM ~ (Motor Speed)', side: 'top_digital' },
  { id: 'D4', label: 'D4', type: 'digital', notes: 'Digital GPIO', side: 'top_digital' },
  { id: 'D3', label: '~D3', type: 'pwm', isPwm: true, isInterrupt: true, notes: 'PWM ~ / External Interrupt 1', side: 'top_digital' },
  { id: 'D2', label: 'D2', type: 'digital', isInterrupt: true, notes: 'Digital GPIO / External Interrupt 0 (1-Wire safe)', side: 'top_digital' },
  { id: 'D1', label: 'TX (1)', type: 'special', notes: 'Serial TX (Hardware Serial - Reserved)', side: 'top_digital' },
  { id: 'D0', label: 'RX (0)', type: 'special', notes: 'Serial RX (Hardware Serial - Reserved)', side: 'top_digital' },

  // Bottom Power Header
  { id: 'IOREF', label: 'IOREF', type: 'power', notes: 'IO Reference 5V', side: 'bottom_power' },
  { id: 'RESET', label: 'RESET', type: 'special', notes: 'Active LOW Reset', side: 'bottom_power' },
  { id: '3.3V', label: '3.3V', type: 'power', notes: '3.3V Regulated Output (50mA max)', side: 'bottom_power' },
  { id: '5V', label: '5V', type: 'power', notes: '5V Regulated Supply Rail', side: 'bottom_power' },
  { id: 'GND_1', label: 'GND', type: 'power', notes: 'Common Ground Rail', side: 'bottom_power' },
  { id: 'GND_2', label: 'GND', type: 'power', notes: 'Common Ground Rail', side: 'bottom_power' },
  { id: 'VIN', label: 'VIN', type: 'power', notes: 'External DC Input (7-12V)', side: 'bottom_power' },

  // Bottom Analog Header
  { id: 'A0', label: 'A0', type: 'analog', isAnalog: true, notes: '10-bit ADC Analog In / GPIO', side: 'bottom_analog' },
  { id: 'A1', label: 'A1', type: 'analog', isAnalog: true, notes: '10-bit ADC Analog In / GPIO', side: 'bottom_analog' },
  { id: 'A2', label: 'A2', type: 'analog', isAnalog: true, notes: '10-bit ADC Analog In / GPIO', side: 'bottom_analog' },
  { id: 'A3', label: 'A3', type: 'analog', isAnalog: true, notes: '10-bit ADC Analog In / GPIO', side: 'bottom_analog' },
  { id: 'A4', label: 'A4', type: 'analog', isAnalog: true, isI2C: true, notes: 'Analog In / I2C SDA (Data)', side: 'bottom_analog' },
  { id: 'A5', label: 'A5', type: 'analog', isAnalog: true, isI2C: true, notes: 'Analog In / I2C SCL (Clock)', side: 'bottom_analog' }
];

export const SELECTABLE_GPIO_PINS = [
  { id: 'D2', label: 'D2 (Interrupt 0 / 1-Wire)', group: 'Digital Pins' },
  { id: 'D3', label: '~D3 (PWM ~ / Interrupt 1)', group: 'PWM Pins' },
  { id: 'D4', label: 'D4 (Digital GPIO)', group: 'Digital Pins' },
  { id: 'D5', label: '~D5 (PWM ~ / Motor Speed)', group: 'PWM Pins' },
  { id: 'D6', label: '~D6 (PWM ~)', group: 'PWM Pins' },
  { id: 'D7', label: 'D7 (Digital GPIO)', group: 'Digital Pins' },
  { id: 'D8', label: 'D8 (Digital GPIO / Buzzer)', group: 'Digital Pins' },
  { id: 'D9', label: '~D9 (PWM ~ / Servo / Buzzer)', group: 'PWM Pins' },
  { id: 'D10', label: '~D10 (PWM ~ / SPI SS)', group: 'PWM Pins' },
  { id: 'D11', label: '~D11 (PWM ~ / SPI MOSI)', group: 'PWM Pins' },
  { id: 'D12', label: 'D12 (Digital / SPI MISO)', group: 'Digital Pins' },
  { id: 'D13', label: 'D13 (Built-in LED / SPI SCK)', group: 'Digital Pins' },
  { id: 'A0', label: 'A0 (Analog In ADC / GPIO)', group: 'Analog Pins' },
  { id: 'A1', label: 'A1 (Analog In ADC / GPIO)', group: 'Analog Pins' },
  { id: 'A2', label: 'A2 (Analog In ADC / GPIO)', group: 'Analog Pins' },
  { id: 'A3', label: 'A3 (Analog In ADC / GPIO)', group: 'Analog Pins' },
  { id: 'A4', label: 'A4 (I2C SDA / Analog In)', group: 'Analog Pins' },
  { id: 'A5', label: 'A5 (I2C SCL / Analog In)', group: 'Analog Pins' },
];

export default function PinOutConfigSidebar({
  isOpen,
  onClose,
  selectedComponentIds,
  componentCounts,
  ledColors,
  componentConnectionModes,
  customPinOverrides,
  onUpdatePinOverrides,
  onResetToDefaults
}: PinOutConfigSidebarProps) {
  const [activeTab, setActiveTab] = useState<'all' | 'sensors' | 'actuators'>('all');
  const [hoveredPinId, setHoveredPinId] = useState<string | null>(null);
  const [selectedPinFilter, setSelectedPinFilter] = useState<string | null>(null);

  // 1. Calculate active pin allocations using engine
  const { connections, assignedPinsByComp } = useMemo(() => {
    return allocatePins(
      selectedComponentIds,
      componentConnectionModes,
      componentCounts,
      ledColors,
      customPinOverrides
    );
  }, [selectedComponentIds, componentConnectionModes, componentCounts, ledColors, customPinOverrides]);

  // 2. Build reverse lookup: Arduino Pin -> Components connected to it
  const pinUsageMap = useMemo(() => {
    const map: Record<string, Array<{ compId: string; compPin: string; label: string }>> = {};

    connections.forEach(conn => {
      // Normalize ground and power IDs
      const rawPin = conn.arduinoPin;
      const normalizedPin = (rawPin === 'GND' || rawPin.startsWith('GND')) ? 'GND' : rawPin;
      
      if (!map[normalizedPin]) {
        map[normalizedPin] = [];
      }
      map[normalizedPin].push({
        compId: conn.compId,
        compPin: conn.compPin,
        label: `${conn.compId} [${conn.compPin}]`
      });
    });

    return map;
  }, [connections]);

  // 3. Detect GPIO conflicts (two different signals on the same digital/analog pin)
  const pinConflicts = useMemo(() => {
    const conflicts: Record<string, Array<{ compId: string; compPin: string }>> = {};
    Object.entries(pinUsageMap).forEach(([pin, users]) => {
      // Power rails (5V, 3.3V, GND) can be shared legally across breadboard
      if (pin === '5V' || pin === '3.3V' || pin === 'GND' || pin.includes('Rail')) return;
      if (users.length > 1) {
        conflicts[pin] = users;
      }
    });
    return conflicts;
  }, [pinUsageMap]);

  const conflictCount = Object.keys(pinConflicts).length;

  // 4. Group components into Sensors and Actuators for the sidebar cards
  const componentItems = useMemo(() => {
    const items: Array<{
      unitKey: string;
      rawId: string;
      displayName: string;
      category: 'sensor' | 'actuator';
      color?: string;
      pins: Array<{
        pinName: string;
        pinType: string;
        currentPin: string;
        isConfigurable: boolean;
        note?: string;
      }>;
    }> = [];

    for (const compId of selectedComponentIds) {
      const rule = COMPONENT_RULES[compId];
      if (!rule) continue;

      const count = (compId === 'resistor' || compId === 'resistor-330') ? 1 : (componentCounts[compId] || 1);

      for (let u = 0; u < count; u++) {
        const unitKey = count === 1 ? compId : `${compId}-${u + 1}`;
        const ledColor = compId === 'led' ? (ledColors[u] || (u === 0 ? 'Red' : u === 1 ? 'Green' : 'Blue')) : undefined;
        
        let displayName = rule.name;
        if (compId === 'led') {
          displayName = `${ledColor || 'Red'} LED Indicator`;
        } else if (count > 1) {
          displayName = `${rule.name} #${u + 1}`;
        }

        const isSensor = ['ds18b20', 'ultrasonic', 'ldr', 'push-button', 'pir-sensor', 'dht11', 'water-level', 'potentiometer', 'joystick', 'gas-sensor'].includes(compId);

        const pinsList = rule.pins.map(p => {
          const currentPin = assignedPinsByComp[unitKey]?.[p.pinName] || p.preferredArduinoPin;
          const isConfigurable = p.pinType === 'digital' || p.pinType === 'pwm' || p.pinType === 'analog';

          return {
            pinName: p.pinName,
            pinType: p.pinType,
            currentPin,
            isConfigurable,
            note: p.note
          };
        });

        items.push({
          unitKey,
          rawId: compId,
          displayName,
          category: isSensor ? 'sensor' : 'actuator',
          color: ledColor,
          pins: pinsList
        });
      }
    }

    return items;
  }, [selectedComponentIds, componentCounts, ledColors, assignedPinsByComp]);

  // Handler to change a specific pin assignment
  const handlePinChange = (unitKey: string, pinName: string, newArduinoPin: string) => {
    const updated = { ...customPinOverrides };
    if (!updated[unitKey]) {
      updated[unitKey] = {};
    }
    updated[unitKey][pinName] = newArduinoPin;
    onUpdatePinOverrides(updated);
  };

  // Auto-resolve conflicts: shifts conflicting items to collision-free pins
  const handleAutoResolveConflicts = () => {
    const usedPins = new Set<string>();
    // First keep non-conflicted pins
    Object.entries(pinUsageMap).forEach(([pin, users]) => {
      if (pin === '5V' || pin === '3.3V' || pin === 'GND') return;
      if (users.length === 1) {
        usedPins.add(pin);
      }
    });

    const newOverrides = { ...customPinOverrides };
    const availableDigital = ['D2', 'D3', 'D4', 'D5', 'D6', 'D7', 'D8', 'D9', 'D10', 'D11', 'D12', 'D13', 'A0', 'A1', 'A2', 'A3'];

    Object.entries(pinConflicts).forEach(([conflictedPin, users]) => {
      // Keep the first user on the current pin
      usedPins.add(conflictedPin);
      // Reassign remaining users to the next available pin
      for (let i = 1; i < users.length; i++) {
        const user = users[i];
        const nextFreePin = availableDigital.find(p => !usedPins.has(p));
        if (nextFreePin) {
          usedPins.add(nextFreePin);
          if (!newOverrides[user.compId]) newOverrides[user.compId] = {};
          newOverrides[user.compId][user.compPin] = nextFreePin;
        }
      }
    });

    onUpdatePinOverrides(newOverrides);
  };

  // Filtered components based on active tab
  const filteredComponents = useMemo(() => {
    if (activeTab === 'all') return componentItems;
    if (activeTab === 'sensors') return componentItems.filter(c => c.category === 'sensor');
    return componentItems.filter(c => c.category === 'actuator');
  }, [componentItems, activeTab]);

  if (!isOpen) return null;

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-50 overflow-hidden flex justify-end">
        {/* Backdrop */}
        <motion.div 
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
          className="fixed inset-0 bg-black/70 backdrop-blur-sm transition-opacity"
        />

        {/* Slide-out Sidebar Panel */}
        <motion.div
          initial={{ x: '100%' }}
          animate={{ x: 0 }}
          exit={{ x: '100%' }}
          transition={{ type: 'spring', damping: 25, stiffness: 220 }}
          className="relative w-full max-w-2xl bg-[#0e1117] border-l border-lab-border text-white h-full shadow-2xl flex flex-col z-10"
        >
          {/* Top Header */}
          <div className="p-5 border-b border-lab-border bg-[#141822] flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-teal-500/10 border border-teal-500/30 flex items-center justify-center text-teal-400">
                <Cpu className="w-5 h-5" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="text-base font-bold text-white tracking-wide">Arduino Pin-Out Manager</h2>
                  <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-teal-500/20 text-teal-300 border border-teal-500/30">
                    GPIO Visualizer
                  </span>
                </div>
                <p className="text-xs text-lab-muted">Explicitly define & verify GPIO pins before generating Arduino code</p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button aria-label="Reset all pins to standard collision-free defaults"
                onClick={onResetToDefaults}
                title="Reset all pins to standard collision-free defaults"
                className="px-2.5 py-1.5 text-xs text-lab-muted hover:text-white bg-white/5 hover:bg-white/10 rounded-lg border border-white/10 flex items-center gap-1.5 transition-colors"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Reset Defaults</span>
              </button>
              <button 
                onClick={onClose}
                className="p-1.5 text-lab-muted hover:text-white rounded-lg hover:bg-white/10 transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>

          {/* Verification & Conflict Alert Status Banner */}
          <div className="px-5 py-3 border-b border-lab-border bg-[#10141d] flex items-center justify-between flex-wrap gap-2">
            <div className="flex items-center gap-2 text-xs">
              {conflictCount === 0 ? (
                <div className="flex items-center gap-1.5 text-emerald-400 bg-emerald-500/10 px-2.5 py-1 rounded-md border border-emerald-500/30 font-medium">
                  <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-400" />
                  <span>Pin Layout Verified — 0 GPIO Conflicts</span>
                </div>
              ) : (
                <div className="flex items-center gap-1.5 text-amber-400 bg-amber-500/10 px-2.5 py-1 rounded-md border border-amber-500/30 font-medium animate-pulse">
                  <AlertTriangle className="w-4 h-4 shrink-0 text-amber-400" />
                  <span>{conflictCount} Pin Conflict{conflictCount > 1 ? 's' : ''} Detected!</span>
                </div>
              )}
              <span className="text-lab-muted font-mono">
                ({connections.filter(c => c.arduinoPin.startsWith('D') || c.arduinoPin.startsWith('A')).length} GPIOs Allocated)
              </span>
            </div>

            {conflictCount > 0 && (
              <button
                onClick={handleAutoResolveConflicts}
                className="text-xs font-semibold px-3 py-1 bg-amber-500 text-black rounded-lg hover:bg-amber-400 flex items-center gap-1.5 shadow-md shadow-amber-500/20 transition-all"
              >
                <Sparkles className="w-3.5 h-3.5" />
                Auto-Resolve Conflicts
              </button>
            )}
          </div>

          {/* Interactive Arduino Board Pin-Out Diagram */}
          <div className="p-4 border-b border-lab-border bg-[#0b0e14]">
            <div className="flex items-center justify-between mb-2">
              <span className="text-[11px] font-bold uppercase tracking-wider text-lab-muted flex items-center gap-1.5">
                <Cpu className="w-3.5 h-3.5 text-teal-400" />
                Arduino Uno Header Map (Click pin to filter)
              </span>
              {selectedPinFilter && (
                <button 
                  onClick={() => setSelectedPinFilter(null)}
                  className="text-[10px] text-teal-400 hover:underline"
                >
                  Clear Filter ({selectedPinFilter})
                </button>
              )}
            </div>

            {/* Visual Board Top Header (Digital GPIO) */}
            <div className="bg-[#121722] p-2.5 rounded-xl border border-lab-border space-y-2">
              <div>
                <div className="text-[9px] text-lab-muted uppercase font-mono tracking-wider mb-1 flex justify-between">
                  <span>Digital Header (D13 - D0)</span>
                  <span>PWM Pins (~3, ~5, ~6, ~9, ~10, ~11)</span>
                </div>
                <div className="grid grid-cols-8 sm:grid-cols-16 gap-1">
                  {ARDUINO_UNO_PINS.filter(p => p.side === 'top_digital').map(pin => {
                    const cleanId = pin.id.replace('~', '');
                    const users = pinUsageMap[cleanId] || [];
                    const isOccupied = users.length > 0;
                    const isConflicted = pinConflicts[cleanId] && pinConflicts[cleanId].length > 1;
                    const isSelected = selectedPinFilter === cleanId;

                    return (
                      <button aria-label={`${pin.label}: ${pin.notes} ${isOccupied ? `(Connected to: ${users.map(u => u.label).join(', ')})` : '(Available)'}`}
                        key={pin.id}
                        onClick={() => setSelectedPinFilter(isSelected ? null : cleanId)}
                        onMouseEnter={() => setHoveredPinId(cleanId)}
                        onMouseLeave={() => setHoveredPinId(null)}
                        className={`relative p-1.5 rounded-lg border text-center transition-all flex flex-col items-center justify-center min-h-[44px] ${
                          isSelected 
                            ? 'ring-2 ring-teal-400 border-teal-400 bg-teal-500/20' 
                            : isConflicted
                            ? 'border-red-500 bg-red-500/20 text-red-300 animate-pulse'
                            : isOccupied
                            ? 'border-teal-500/50 bg-teal-500/10 text-teal-300'
                            : 'border-white/5 bg-black/30 text-lab-muted hover:border-white/20'
                        }`}
                        title={`${pin.label}: ${pin.notes} ${isOccupied ? `(Connected to: ${users.map(u => u.label).join(', ')})` : '(Available)'}`}
                      >
                        <span className="text-[9px] font-mono font-bold leading-none">{pin.label}</span>
                        {/* Pin Socket Dot */}
                        <div className={`w-2 h-2 rounded-full mt-1 ${
                          isConflicted ? 'bg-red-400 shadow-sm shadow-red-500' :
                          isOccupied ? 'bg-teal-400 shadow-sm shadow-teal-500' : 
                          'bg-[#2a303c]'
                        }`} />
                        {isOccupied && (
                          <span className="text-[7px] truncate max-w-full font-mono mt-0.5 text-white/80">
                            {users.length} conn
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Visual Board Bottom Headers (Power & Analog) */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1 border-t border-white/5">
                {/* Power Header */}
                <div>
                  <div className="text-[9px] text-lab-muted uppercase font-mono tracking-wider mb-1">
                    Power Header (5V, 3.3V, GND, VIN)
                  </div>
                  <div className="grid grid-cols-7 gap-1">
                    {ARDUINO_UNO_PINS.filter(p => p.side === 'bottom_power').map(pin => {
                      const cleanId = pin.label;
                      const users = pinUsageMap[cleanId] || (pin.label === 'GND' ? pinUsageMap['GND'] : []);
                      const isOccupied = users && users.length > 0;
                      return (
                        <div
                          key={pin.id}
                          className="p-1 rounded border border-white/5 bg-black/20 text-center flex flex-col items-center justify-center min-h-[36px]"
                          title={`${pin.label}: ${pin.notes}`}
                        >
                          <span className="text-[8px] font-mono text-lab-muted font-bold">{pin.label}</span>
                          <div className={`w-1.5 h-1.5 rounded-full mt-0.5 ${isOccupied ? 'bg-emerald-400' : 'bg-[#2a303c]'}`} />
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Analog Header */}
                <div>
                  <div className="text-[9px] text-lab-muted uppercase font-mono tracking-wider mb-1 flex justify-between">
                    <span>Analog Header (A0 - A5)</span>
                    <span className="text-amber-400/80">A4/A5 = I2C</span>
                  </div>
                  <div className="grid grid-cols-6 gap-1">
                    {ARDUINO_UNO_PINS.filter(p => p.side === 'bottom_analog').map(pin => {
                      const users = pinUsageMap[pin.id] || [];
                      const isOccupied = users.length > 0;
                      const isConflicted = pinConflicts[pin.id] && pinConflicts[pin.id].length > 1;
                      const isSelected = selectedPinFilter === pin.id;

                      return (
                        <button aria-label={`${pin.label}: ${pin.notes} ${isOccupied ? `(Connected to: ${users.map(u => u.label).join(', ')})` : '(Available)'}`}
                          key={pin.id}
                          onClick={() => setSelectedPinFilter(isSelected ? null : pin.id)}
                          className={`p-1 rounded border text-center transition-all flex flex-col items-center justify-center min-h-[36px] ${
                            isSelected 
                              ? 'ring-2 ring-teal-400 border-teal-400 bg-teal-500/20' 
                              : isConflicted
                              ? 'border-red-500 bg-red-500/20 text-red-300'
                              : isOccupied
                              ? 'border-teal-500/50 bg-teal-500/10 text-teal-300'
                              : 'border-white/5 bg-black/20 text-lab-muted'
                          }`}
                          title={`${pin.label}: ${pin.notes} ${isOccupied ? `(Connected to: ${users.map(u => u.label).join(', ')})` : '(Available)'}`}
                        >
                          <span className="text-[8px] font-mono font-bold">{pin.label}</span>
                          <div className={`w-1.5 h-1.5 rounded-full mt-0.5 ${
                            isConflicted ? 'bg-red-400' : isOccupied ? 'bg-teal-400' : 'bg-[#2a303c]'
                          }`} />
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Filter Tabs */}
          <div className="px-5 py-2.5 border-b border-lab-border bg-[#10141d] flex items-center gap-2">
            <span className="text-xs text-lab-muted mr-1">Filter Components:</span>
            <button
              onClick={() => setActiveTab('all')}
              className={`px-3 py-1 rounded-lg text-xs font-medium transition-all ${
                activeTab === 'all'
                  ? 'bg-teal-500 text-black font-bold shadow-sm'
                  : 'bg-white/5 text-lab-muted hover:text-white'
              }`}
            >
              All Connected ({componentItems.length})
            </button>
            <button
              onClick={() => setActiveTab('sensors')}
              className={`px-3 py-1 rounded-lg text-xs font-medium transition-all flex items-center gap-1.5 ${
                activeTab === 'sensors'
                  ? 'bg-teal-500 text-black font-bold shadow-sm'
                  : 'bg-white/5 text-lab-muted hover:text-white'
              }`}
            >
              <Eye className="w-3.5 h-3.5" />
              Sensors ({componentItems.filter(c => c.category === 'sensor').length})
            </button>
            <button
              onClick={() => setActiveTab('actuators')}
              className={`px-3 py-1 rounded-lg text-xs font-medium transition-all flex items-center gap-1.5 ${
                activeTab === 'actuators'
                  ? 'bg-teal-500 text-black font-bold shadow-sm'
                  : 'bg-white/5 text-lab-muted hover:text-white'
              }`}
            >
              <Zap className="w-3.5 h-3.5" />
              Actuators ({componentItems.filter(c => c.category === 'actuator').length})
            </button>
          </div>

          {/* Component Pin Assignment Cards Scrollable List */}
          <div className="flex-1 overflow-y-auto p-5 space-y-4">
            {filteredComponents.length === 0 ? (
              <div className="p-8 text-center text-lab-muted bg-[#121620] rounded-xl border border-lab-border">
                <Cpu className="w-8 h-8 mx-auto text-lab-muted/50 mb-2" />
                <p className="text-sm">No components found matching this filter.</p>
              </div>
            ) : (
              filteredComponents.map((item) => {
                // If a pin filter is active, highlight or hide non-matching components
                const hasMatchingPin = !selectedPinFilter || item.pins.some(p => p.currentPin === selectedPinFilter);
                if (!hasMatchingPin) return null;

                const hasConflictInItem = item.pins.some(p => pinConflicts[p.currentPin] && pinConflicts[p.currentPin].length > 1);

                return (
                  <div
                    key={item.unitKey}
                    className={`rounded-xl border p-4 transition-all ${
                      hasConflictInItem 
                        ? 'border-red-500/60 bg-red-950/10' 
                        : 'border-lab-border bg-[#121620] hover:border-lab-border/80'
                    }`}
                  >
                    {/* Component Card Header */}
                    <div className="flex items-center justify-between pb-3 border-b border-white/5 mb-3">
                      <div className="flex items-center gap-2.5">
                        <div className={`w-7 h-7 rounded-lg flex items-center justify-center text-xs font-bold ${
                          item.rawId === 'led' ? (
                            item.color === 'Red' ? 'bg-red-500/20 text-red-400 border border-red-500/30' :
                            item.color === 'Green' ? 'bg-green-500/20 text-green-400 border border-green-500/30' :
                            item.color === 'Blue' ? 'bg-blue-500/20 text-blue-400 border border-blue-500/30' :
                            item.color === 'Yellow' ? 'bg-yellow-500/20 text-yellow-400 border border-yellow-500/30' :
                            'bg-orange-500/20 text-orange-400 border border-orange-500/30'
                          ) : item.category === 'sensor' ? 'bg-cyan-500/10 text-cyan-400 border border-cyan-500/30' :
                          'bg-amber-500/10 text-amber-400 border border-amber-500/30'
                        }`}>
                          {item.rawId === 'ds18b20' ? <Thermometer className="w-4 h-4" /> :
                           item.rawId === 'ultrasonic' ? <Radio className="w-4 h-4" /> :
                           item.rawId === 'buzzer' ? <Volume2 className="w-4 h-4" /> :
                           item.rawId === 'push-button' ? <ToggleRight className="w-4 h-4" /> :
                           item.rawId === 'water-level' ? <Droplets className="w-4 h-4" /> :
                           <Zap className="w-4 h-4" />}
                        </div>
                        <div>
                          <h4 className="text-sm font-bold text-white flex items-center gap-2">
                            {item.displayName}
                            {item.color && (
                              <span className="text-[10px] px-1.5 py-0.2 rounded font-mono uppercase bg-white/5 text-lab-muted">
                                {item.color}
                              </span>
                            )}
                          </h4>
                          <span className="text-[10px] text-lab-muted font-mono">
                            ID: {item.unitKey}
                          </span>
                        </div>
                      </div>

                      <span className={`text-[10px] uppercase font-bold tracking-wider px-2 py-0.5 rounded-full border ${
                        item.category === 'sensor'
                          ? 'bg-cyan-500/10 text-cyan-300 border-cyan-500/30'
                          : 'bg-amber-500/10 text-amber-300 border-amber-500/30'
                      }`}>
                        {item.category === 'sensor' ? 'Input Sensor' : 'Output Actuator'}
                      </span>
                    </div>

                    {/* Pin Configuration Rows */}
                    <div className="space-y-2.5">
                      {item.pins.map((pin) => {
                        const isConflicted = pinConflicts[pin.currentPin] && pinConflicts[pin.currentPin].length > 1;
                        const conflictingUsers = isConflicted ? pinConflicts[pin.currentPin].filter(u => u.compId !== item.unitKey) : [];

                        return (
                          <div
                            key={pin.pinName}
                            className={`p-2.5 rounded-lg border flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                              isConflicted 
                                ? 'bg-red-500/10 border-red-500/40 text-red-200' 
                                : 'bg-[#0b0e14] border-white/5'
                            }`}
                          >
                            {/* Pin Name & Capability Info */}
                            <div className="space-y-0.5">
                              <div className="flex items-center gap-2">
                                <span className="text-xs font-semibold text-white">{pin.pinName}</span>
                                <span className={`text-[9px] font-mono px-1.5 py-0.2 rounded ${
                                  pin.pinType === 'pwm' ? 'bg-purple-500/20 text-purple-300 border border-purple-500/30' :
                                  pin.pinType === 'analog' ? 'bg-blue-500/20 text-blue-300 border border-blue-500/30' :
                                  pin.pinType === 'digital' ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30' :
                                  'bg-white/10 text-lab-muted'
                                }`}>
                                  {pin.pinType.toUpperCase()}
                                </span>
                              </div>
                              {pin.note && (
                                <p className="text-[10px] text-lab-muted">{pin.note}</p>
                              )}
                            </div>

                            {/* Pin Assignment Selector or Fixed Badge */}
                            <div className="flex items-center gap-2">
                              {pin.isConfigurable ? (
                                <div className="flex items-center gap-2">
                                  <label className="text-[10px] text-lab-muted font-mono uppercase">Target GPIO:</label>
                                  <select
                                    value={pin.currentPin}
                                    onChange={(e) => handlePinChange(item.unitKey, pin.pinName, e.target.value)}
                                    className={`text-xs font-mono font-bold rounded-lg px-2.5 py-1.5 border transition-all ${
                                      isConflicted
                                        ? 'bg-red-950 border-red-500 text-red-200 focus:ring-2 focus:ring-red-400'
                                        : 'bg-[#181d28] border-teal-500/40 text-teal-300 hover:border-teal-400 focus:ring-2 focus:ring-teal-400'
                                    }`}
                                  >
                                    <optgroup label="Recommended GPIO Pins">
                                      {SELECTABLE_GPIO_PINS.map(opt => {
                                        const otherUsers = (pinUsageMap[opt.id] || []).filter(u => u.compId !== item.unitKey);
                                        const isOccupiedByOther = otherUsers.length > 0;
                                        return (
                                          <option key={opt.id} value={opt.id}>
                                            {opt.label} {isOccupiedByOther ? `[In use: ${otherUsers.map(u => u.compId).join(', ')}]` : ''}
                                          </option>
                                        );
                                      })}
                                    </optgroup>
                                  </select>
                                </div>
                              ) : (
                                <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-white/5 border border-white/10 text-xs font-mono text-lab-muted">
                                  <span>{pin.currentPin}</span>
                                  <span className="text-[9px] uppercase tracking-wider text-lab-muted/80">(Fixed)</span>
                                </div>
                              )}
                            </div>

                            {/* Inline Conflict Warning Notice */}
                            {isConflicted && (
                              <div className="w-full text-[11px] text-red-400 font-medium flex items-center gap-1.5 pt-1 border-t border-red-500/20">
                                <AlertTriangle className="w-3.5 h-3.5 shrink-0 text-red-400" />
                                <span>Collision: Pin <strong>{pin.currentPin}</strong> is also used by {conflictingUsers.map(u => u.compId).join(', ')}</span>
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Bottom Footer Actions */}
          <div className="p-4 border-t border-lab-border bg-[#141822] flex items-center justify-between">
            <div className="text-xs text-lab-muted">
              {conflictCount === 0 ? (
                <span className="text-emerald-400 flex items-center gap-1">
                  <CheckCircle2 className="w-3.5 h-3.5" /> Ready for Arduino compilation
                </span>
              ) : (
                <span className="text-amber-400 flex items-center gap-1">
                  <AlertTriangle className="w-3.5 h-3.5" /> Please fix {conflictCount} pin conflict(s)
                </span>
              )}
            </div>

            <div className="flex items-center gap-2">
              <button
                onClick={onClose}
                className="px-4 py-2 text-xs font-bold text-black bg-teal-500 hover:bg-teal-400 rounded-lg shadow-md transition-all flex items-center gap-1.5"
              >
                <CheckCircle2 className="w-4 h-4" />
                Done & Apply Pin-Out
              </button>
            </div>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
}
