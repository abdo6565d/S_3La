import React, { useState, useEffect, useMemo } from 'react';
import { 
  CheckCircle2, AlertTriangle, XCircle, ArrowRightLeft, ShieldCheck, 
  Zap, RefreshCw, Cpu, Layers, HelpCircle, Activity, Thermometer, 
  GitCompare, Wrench, Sparkles, Check, Info, Flame, Grid, Plug
} from 'lucide-react';
import { cn } from '../lib/utils';
import { motion, AnimatePresence } from 'motion/react';

export interface DHT11PinConnectionState {
  pin1_vcc: string;       // e.g. '5V', 'GND', 'D8', 'D2', 'Disconnected'
  pin2_data: string;      // e.g. 'D8', 'D2', '5V', 'GND', 'Disconnected'
  pin3_nc: string;        // e.g. 'Disconnected', 'GND', '5V'
  pin4_gnd: string;       // e.g. 'GND', '5V', 'Disconnected'
  hasPullUpResistor: boolean;
  pullUpResistorValue?: string; // e.g. '10kΩ', '4.7kΩ', 'none'
  codeTargetPin?: string;       // e.g. 'D8', 'D2'
}

export interface DHT11WiringDiagnosticViewProps {
  currentPins?: Partial<DHT11PinConnectionState>;
  onApplyReferenceFix?: (referenceState: DHT11PinConnectionState) => void;
  targetCodeDhtPin?: string;
  onSelectComponentMode?: (mode: 'direct' | 'breadboard') => void;
  className?: string;
}

// Known-working standard reference configuration
export const DHT11_REFERENCE_CONFIG: DHT11PinConnectionState = {
  pin1_vcc: '5V',
  pin2_data: 'D8',
  pin3_nc: 'Disconnected',
  pin4_gnd: 'GND',
  hasPullUpResistor: true,
  pullUpResistorValue: '10kΩ',
  codeTargetPin: 'D8'
};

export type WiringFaultPreset = 
  | 'reference' 
  | 'swapped_vcc_data' 
  | 'swapped_vcc_gnd' 
  | 'missing_pullup' 
  | 'nc_connected' 
  | 'pin_mismatch';

export const DHT11WiringDiagnosticView: React.FC<DHT11WiringDiagnosticViewProps> = ({
  currentPins,
  onApplyReferenceFix,
  targetCodeDhtPin = 'D8',
  className
}) => {
  // Test bench fault preset mode (allows switching between live canvas detection and interactive educational simulations)
  const [activeFaultPreset, setActiveFaultPreset] = useState<WiringFaultPreset | 'live'>('live');
  const [selectedPackageType, setSelectedPackageType] = useState<'4pin' | '3pin'>('4pin');
  const [showProtocolDetails, setShowProtocolDetails] = useState(false);
  const [fixAppliedBanner, setFixAppliedBanner] = useState(false);

  // Inspect live circuit state from localStorage canvas if available
  const detectedLiveState = useMemo<DHT11PinConnectionState>(() => {
    let state: DHT11PinConnectionState = {
      pin1_vcc: 'Disconnected',
      pin2_data: 'Disconnected',
      pin3_nc: 'Disconnected',
      pin4_gnd: 'Disconnected',
      hasPullUpResistor: false,
      pullUpResistorValue: 'none',
      codeTargetPin: targetCodeDhtPin
    };

    try {
      const savedComponents = localStorage.getItem('steam_circuit_components');
      const savedWires = localStorage.getItem('steam_circuit_wires');
      const savedCode = localStorage.getItem('steam_circuit_user_code') || '';

      if (savedCode) {
        const dhtMatch = savedCode.match(/#define\s+DHTPIN\s+([a-zA-Z0-9_]+)/i) ||
                         savedCode.match(/DHT\s+[a-zA-Z0-9_]+\s*\(\s*([a-zA-Z0-9_]+)/i);
        if (dhtMatch) {
          state.codeTargetPin = dhtMatch[1].replace(/^d/i, 'D').toUpperCase();
        }
      }

      if (savedComponents && savedWires) {
        const comps: any[] = JSON.parse(savedComponents);
        const wires: any[] = JSON.parse(savedWires);

        const dhtComp = comps.find(c => c.defId === 'dht11-sensor' || c.defId === 'dht11');
        const unoComp = comps.find(c => c.defId === 'arduino-uno');

        if (dhtComp && unoComp) {
          const dhtWires = wires.filter(w => w.fromComponentId === dhtComp.id || w.toComponentId === dhtComp.id);

          dhtWires.forEach(w => {
            const isFromDht = w.fromComponentId === dhtComp.id;
            const dhtPinId = (isFromDht ? w.fromPinId : w.toPinId).toLowerCase();
            const otherCompId = isFromDht ? w.toComponentId : w.fromComponentId;
            const otherPinId = (isFromDht ? w.toPinId : w.fromPinId).toLowerCase();

            let targetEndpoint = 'Disconnected';
            if (otherCompId === unoComp.id) {
              if (otherPinId.includes('5v')) targetEndpoint = '5V';
              else if (otherPinId.includes('3v') || otherPinId.includes('3.3')) targetEndpoint = '3.3V';
              else if (otherPinId.includes('gnd')) targetEndpoint = 'GND';
              else {
                const dMatch = otherPinId.match(/d?([0-9]+)/i);
                if (dMatch) targetEndpoint = `D${dMatch[1]}`;
              }
            }

            if (dhtPinId === 'vcc' || dhtPinId === 'pin-1' || dhtPinId === '1') {
              state.pin1_vcc = targetEndpoint;
            } else if (dhtPinId === 'data' || dhtPinId === 'pin-2' || dhtPinId === '2' || dhtPinId === 'out' || dhtPinId === 'sig') {
              state.pin2_data = targetEndpoint;
            } else if (dhtPinId === 'nc' || dhtPinId === 'pin-3' || dhtPinId === '3') {
              state.pin3_nc = targetEndpoint;
            } else if (dhtPinId === 'gnd' || dhtPinId === 'pin-4' || dhtPinId === '4') {
              state.pin4_gnd = targetEndpoint;
            }
          });

          // Check if pull-up resistor is wired to data line
          const hasResistor = wires.some(w => {
            const touchesData = (w.fromComponentId === dhtComp.id && (w.fromPinId === 'data' || w.fromPinId === 'pin-2')) ||
                                (w.toComponentId === dhtComp.id && (w.toPinId === 'data' || w.toPinId === 'pin-2'));
            if (!touchesData) return false;
            const otherId = w.fromComponentId === dhtComp.id ? w.toComponentId : w.fromComponentId;
            const otherComp = comps.find(c => c.id === otherId);
            return otherComp && (otherComp.defId.includes('resistor') || otherComp.category === 'basic');
          });

          state.hasPullUpResistor = hasResistor;
          state.pullUpResistorValue = hasResistor ? '10kΩ' : 'none';
        }
      }
    } catch {
      // ignore
    }

    // Merge with any explicit props overrides
    if (currentPins) {
      state = { ...state, ...currentPins };
    }

    return state;
  }, [currentPins, targetCodeDhtPin]);

  // Determine active state depending on whether preset fault is being simulated
  const activeState = useMemo<DHT11PinConnectionState>(() => {
    switch (activeFaultPreset) {
      case 'swapped_vcc_data':
        return {
          pin1_vcc: 'D8',             // Critical error: VCC wired to digital pin!
          pin2_data: '5V',             // Critical error: DATA wired directly to 5V!
          pin3_nc: 'Disconnected',
          pin4_gnd: 'GND',
          hasPullUpResistor: false,
          pullUpResistorValue: 'none',
          codeTargetPin: targetCodeDhtPin
        };
      case 'swapped_vcc_gnd':
        return {
          pin1_vcc: 'GND',            // Severe Hazard: Reverse polarity
          pin2_data: 'D8',
          pin3_nc: 'Disconnected',
          pin4_gnd: '5V',             // Ground connected to 5V
          hasPullUpResistor: true,
          pullUpResistorValue: '10kΩ',
          codeTargetPin: targetCodeDhtPin
        };
      case 'missing_pullup':
        return {
          pin1_vcc: '5V',
          pin2_data: 'D8',
          pin3_nc: 'Disconnected',
          pin4_gnd: 'GND',
          hasPullUpResistor: false,   // Missing pull-up resistor
          pullUpResistorValue: 'none',
          codeTargetPin: targetCodeDhtPin
        };
      case 'nc_connected':
        return {
          pin1_vcc: '5V',
          pin2_data: 'D8',
          pin3_nc: 'GND',             // Error: NC pin wired to ground instead of pin 4!
          pin4_gnd: 'Disconnected',   // Pin 4 is left floating
          hasPullUpResistor: true,
          pullUpResistorValue: '10kΩ',
          codeTargetPin: targetCodeDhtPin
        };
      case 'pin_mismatch':
        return {
          pin1_vcc: '5V',
          pin2_data: 'D2',             // Hardware wired to D2, but code expects D8!
          pin3_nc: 'Disconnected',
          pin4_gnd: 'GND',
          hasPullUpResistor: true,
          pullUpResistorValue: '10kΩ',
          codeTargetPin: 'D8'
        };
      case 'reference':
        return {
          pin1_vcc: '5V',
          pin2_data: targetCodeDhtPin,
          pin3_nc: 'Disconnected',
          pin4_gnd: 'GND',
          hasPullUpResistor: true,
          pullUpResistorValue: '10kΩ',
          codeTargetPin: targetCodeDhtPin
        };
      case 'live':
      default:
        return detectedLiveState;
    }
  }, [activeFaultPreset, detectedLiveState, targetCodeDhtPin]);

  // Diagnostic Rule Evaluator Engine
  const diagnosticAnalysis = useMemo(() => {
    const issues: Array<{
      id: string;
      severity: 'critical' | 'error' | 'warning' | 'info';
      title: string;
      description: string;
      impact: string;
      symptom: string;
      fix: string;
      affectedPins: string[];
    }> = [];

    const p1 = activeState.pin1_vcc;
    const p2 = activeState.pin2_data;
    const p3 = activeState.pin3_nc;
    const p4 = activeState.pin4_gnd;
    const targetPin = activeState.codeTargetPin || 'D8';

    // 1. Swapped VCC & DATA Check
    const isVccConnectedToDigital = p1.startsWith('D');
    const isDataConnectedToPower = p2 === '5V' || p2 === '3.3V';
    if (isVccConnectedToDigital && isDataConnectedToPower) {
      issues.push({
        id: 'swapped_vcc_data',
        severity: 'critical',
        title: 'Swapped VCC (Pin 1) & DATA (Pin 2) Pins',
        description: `Pin 1 (VCC) is connected to Arduino ${p1} while Pin 2 (DATA) is connected directly to ${p2}.`,
        impact: 'The DHT11 ASIC is unpowered and cannot execute its internal microcontroller cycle. Digital line stays locked HIGH.',
        symptom: 'Sketch times out waiting for sensor handshake response. dht.readTemperature() returns NaN, triggering early return.',
        fix: `Swap the wires: Connect Pin 1 (VCC) to Arduino 5V, and connect Pin 2 (DATA) to Arduino ${targetPin}.`,
        affectedPins: ['pin1_vcc', 'pin2_data']
      });
    }

    // 2. Swapped VCC & GND (Reverse Polarity Check)
    const isReversePolarity = p1.includes('GND') && (p4.includes('5V') || p4.includes('3.3'));
    if (isReversePolarity) {
      issues.push({
        id: 'reverse_polarity',
        severity: 'critical',
        title: 'Reverse Polarity: VCC and GND Inverted!',
        description: 'Pin 1 (VCC) is wired to GND, and Pin 4 (GND) is connected to 5V.',
        impact: 'High risk of permanent hardware destruction. Reverse diode conducts heavy forward current causing severe component overheating.',
        symptom: 'Sensor gets burning hot to the touch. Immediate short circuit on Arduino 5V power bus.',
        fix: 'IMMEDIATELY DISCONNECT: Move Pin 1 to Arduino 5V and Pin 4 to Arduino GND.',
        affectedPins: ['pin1_vcc', 'pin4_gnd']
      });
    }

    // 3. Disconnected / Floating Power or Ground
    if (!isReversePolarity) {
      if (p1 === 'Disconnected') {
        issues.push({
          id: 'vcc_open',
          severity: 'error',
          title: 'VCC Power Pin Disconnected',
          description: 'Pin 1 (VCC) has no connection to 5V power.',
          impact: 'Sensor is completely unpowered.',
          symptom: 'Readings return NaN (Error: Failed to read from DHT sensor).',
          fix: 'Connect DHT11 Pin 1 (left pin) to Arduino 5V.',
          affectedPins: ['pin1_vcc']
        });
      }
      if (p4 === 'Disconnected' && p3 === 'Disconnected') {
        issues.push({
          id: 'gnd_open',
          severity: 'error',
          title: 'Ground (GND) Pin Disconnected',
          description: 'Pin 4 (GND) has no return path to Arduino GND.',
          impact: 'Floating ground reference prevents signal voltage detection.',
          symptom: 'Serial reads fail; sensor output pulses float.',
          fix: 'Connect DHT11 Pin 4 (right pin) to Arduino GND.',
          affectedPins: ['pin4_gnd']
        });
      }
    }

    // 4. Pin 3 (NC) Wrongly Connected Instead of Pin 4 (GND)
    if (p3 !== 'Disconnected' && p4 === 'Disconnected') {
      issues.push({
        id: 'nc_miswired',
        severity: 'error',
        title: 'Pin 3 (NC) Connected Instead of Ground (Pin 4)',
        description: `Pin 3 (No Connect) is wired to ${p3}, while Pin 4 (True Ground) is unconnected.`,
        impact: 'On bare 4-pin DHT11 sensors, Pin 3 is a blank dummy pin. Ground current cannot return to the Arduino.',
        symptom: 'Open circuit; communication failure.',
        fix: 'Move the ground wire from Pin 3 to Pin 4 (the rightmost pin).',
        affectedPins: ['pin3_nc', 'pin4_gnd']
      });
    }

    // 5. Missing Pull-Up Resistor
    if (!activeState.hasPullUpResistor && !isVccConnectedToDigital) {
      issues.push({
        id: 'missing_pullup',
        severity: 'warning',
        title: 'Missing 10kΩ Pull-Up Resistor',
        description: 'The DHT11 single-wire bus requires a 10kΩ pull-up resistor between Pin 2 (DATA) and 5V VCC.',
        impact: 'The bi-directional bus relies on open-drain signaling. Without a pull-up resistor, the line floats when released.',
        symptom: 'Occasional checksum errors, erratic NaN dropouts, or communication lockups.',
        fix: 'Install a 10kΩ resistor across Pin 1 (VCC) and Pin 2 (DATA). (If using a 3-pin breakout board with built-in SMD resistor, this warning can be bypassed).',
        affectedPins: ['pin2_data']
      });
    }

    // 6. Code vs. Hardware Pin Mismatch
    if (p2.startsWith('D') && targetPin && p2.toUpperCase() !== targetPin.toUpperCase()) {
      issues.push({
        id: 'pin_mismatch',
        severity: 'warning',
        title: `Hardware / Code Pin Assignment Mismatch`,
        description: `DATA is physically connected to Arduino ${p2}, but your Arduino sketch defines DHTPIN as ${targetPin}.`,
        impact: 'The Arduino is sampling digital pulses on the wrong GPIO pin.',
        symptom: 'Sketch hangs on isnan(tempC) check because no signal arrives on pin ${targetPin}.',
        fix: `Either move the DATA wire to Arduino ${targetPin}, or update sketch to '#define DHTPIN ${p2.replace(/^D/i, '')}'.`,
        affectedPins: ['pin2_data']
      });
    }

    // Overall Health Score calculation
    let healthScore = 100;
    if (issues.some(i => i.severity === 'critical')) healthScore = 0;
    else if (issues.some(i => i.severity === 'error')) healthScore = Math.max(20, 100 - issues.length * 30);
    else if (issues.some(i => i.severity === 'warning')) healthScore = Math.max(60, 100 - issues.length * 20);

    return {
      issues,
      healthScore,
      isPerfect: issues.length === 0,
      hasCritical: issues.some(i => i.severity === 'critical')
    };
  }, [activeState]);

  // Execute Auto-Fix to apply known-working reference configuration
  const handleExecuteFix = () => {
    setActiveFaultPreset('reference');
    setFixAppliedBanner(true);

    if (onApplyReferenceFix) {
      onApplyReferenceFix(DHT11_REFERENCE_CONFIG);
    }

    // Update localStorage circuit workspace wires if canvas components exist
    try {
      const savedComponents = localStorage.getItem('steam_circuit_components');
      const savedWires = localStorage.getItem('steam_circuit_wires');
      if (savedComponents && savedWires) {
        const comps: any[] = JSON.parse(savedComponents);
        let wires: any[] = JSON.parse(savedWires);

        const dhtComp = comps.find(c => c.defId === 'dht11-sensor' || c.defId === 'dht11');
        const unoComp = comps.find(c => c.defId === 'arduino-uno');

        if (dhtComp && unoComp) {
          // Remove existing faulty DHT wires
          wires = wires.filter(w => w.fromComponentId !== dhtComp.id && w.toComponentId !== dhtComp.id);

          // Add clean reference wires
          wires.push(
            { id: `dht-ref-vcc-${Date.now()}`, fromComponentId: dhtComp.id, fromPinId: 'vcc', toComponentId: unoComp.id, toPinId: '5v', color: '#ef4444' },
            { id: `dht-ref-data-${Date.now()}`, fromComponentId: dhtComp.id, fromPinId: 'data', toComponentId: unoComp.id, toPinId: 'd8', color: '#0284c7' },
            { id: `dht-ref-gnd-${Date.now()}`, fromComponentId: dhtComp.id, fromPinId: 'gnd', toComponentId: unoComp.id, toPinId: 'gnd-2', color: '#0f172a' }
          );

          localStorage.setItem('steam_circuit_wires', JSON.stringify(wires));
        }
      }
    } catch {
      // ignore
    }

    setTimeout(() => setFixAppliedBanner(false), 5000);
  };

  return (
    <div className={cn("bg-slate-900/90 border border-slate-800 rounded-2xl overflow-hidden shadow-xl text-slate-200 select-none", className)}>
      {/* Top Banner / Diagnostic Title Bar */}
      <div className="bg-gradient-to-r from-slate-950 via-slate-900 to-slate-950 px-5 py-4 border-b border-slate-800 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className={cn(
            "w-10 h-10 rounded-xl flex items-center justify-center border shadow-sm shrink-0",
            diagnosticAnalysis.isPerfect
              ? "bg-emerald-500/20 border-emerald-500/40 text-emerald-400"
              : diagnosticAnalysis.hasCritical
                ? "bg-rose-500/20 border-rose-500/40 text-rose-400 animate-pulse"
                : "bg-amber-500/20 border-amber-500/40 text-amber-400"
          )}>
            <Thermometer className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="text-sm font-bold text-white uppercase tracking-wider flex items-center gap-1.5">
                <span>DHT11 Wiring Diagnostic Inspector</span>
              </h3>
              <span className={cn(
                "px-2.5 py-0.5 rounded-full text-[10px] font-bold font-mono border uppercase tracking-wider flex items-center gap-1",
                diagnosticAnalysis.isPerfect
                  ? "bg-emerald-500/20 border-emerald-500/40 text-emerald-300"
                  : diagnosticAnalysis.hasCritical
                    ? "bg-rose-500/20 border-rose-500/40 text-rose-300 animate-pulse"
                    : "bg-amber-500/20 border-amber-500/40 text-amber-300"
              )}>
                {diagnosticAnalysis.isPerfect ? (
                  <>
                    <CheckCircle2 className="w-3 h-3" />
                    Reference Match (100% Healthy)
                  </>
                ) : (
                  <>
                    <AlertTriangle className="w-3 h-3" />
                    {diagnosticAnalysis.issues.length} Wiring Anomaly Detected
                  </>
                )}
              </span>
            </div>
            <p className="text-xs text-slate-400 mt-0.5">
              Live automated rule checking against verified reference electrical configuration
            </p>
          </div>
        </div>

        {/* Actions: Auto-Fix Button & Package Switcher */}
        <div className="flex items-center gap-2 flex-wrap self-end md:self-center">
          <button
            type="button"
            onClick={handleExecuteFix}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs shadow-md shadow-emerald-500/20 transition-all cursor-pointer"
            title="Automatically rewire connections to match verified reference pinout"
          >
            <Wrench className="w-3.5 h-3.5" />
            <span>Auto-Fix to Reference</span>
          </button>

          <button
            type="button"
            onClick={() => setSelectedPackageType(prev => prev === '4pin' ? '3pin' : '4pin')}
            className="px-2.5 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold border border-slate-700 transition-colors"
            title="Toggle between bare 4-pin sensor and 3-pin breakout PCB"
          >
            Package: <span className="text-sky-400 font-bold">{selectedPackageType === '4pin' ? '4-Pin Bare' : '3-Pin Module'}</span>
          </button>
        </div>
      </div>

      {/* Auto-Fix Feedback Notification */}
      {fixAppliedBanner && (
        <motion.div
          initial={{ opacity: 0, height: 0 }}
          animate={{ opacity: 1, height: 'auto' }}
          exit={{ opacity: 0, height: 0 }}
          className="bg-emerald-500/20 border-b border-emerald-500/40 px-5 py-2.5 flex items-center justify-between text-xs text-emerald-300"
        >
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>
              <strong>Reference Pinout Applied!</strong> Pin 1 $\rightarrow$ 5V, Pin 2 $\rightarrow$ Arduino {targetCodeDhtPin} with 10kΩ pull-up, Pin 4 $\rightarrow$ GND.
            </span>
          </div>
          <button onClick={() => setFixAppliedBanner(false)} className="text-emerald-400 hover:text-white font-bold">
            Dismiss
          </button>
        </motion.div>
      )}

      {/* Interactive Fault Presets Bar (Educational Sandbox) */}
      <div className="px-5 py-2.5 bg-slate-950 border-b border-slate-800 flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="flex items-center gap-2 text-slate-400">
          <GitCompare className="w-4 h-4 text-sky-400" />
          <span className="font-bold text-slate-300">Diagnostic Test Presets:</span>
          <span className="text-[11px] text-slate-500 hidden sm:inline">(Simulate common laboratory wiring errors)</span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setActiveFaultPreset('live')}
            className={cn(
              "px-2.5 py-1 rounded-lg text-xs font-bold transition-all",
              activeFaultPreset === 'live' 
                ? "bg-sky-500 text-white shadow-sm" 
                : "bg-slate-800/80 hover:bg-slate-800 text-slate-300"
            )}
            title="Read wiring directly from your active canvas components and wires"
          >
            Live Canvas State
          </button>
          <button
            type="button"
            onClick={() => setActiveFaultPreset('reference')}
            className={cn(
              "px-2.5 py-1 rounded-lg text-xs font-bold transition-all",
              activeFaultPreset === 'reference' 
                ? "bg-emerald-500 text-slate-950 shadow-sm" 
                : "bg-slate-800/80 hover:bg-slate-800 text-emerald-400"
            )}
          >
            ✓ Reference (Working)
          </button>
          <button
            type="button"
            onClick={() => setActiveFaultPreset('swapped_vcc_data')}
            className={cn(
              "px-2.5 py-1 rounded-lg text-xs font-bold transition-all",
              activeFaultPreset === 'swapped_vcc_data' 
                ? "bg-rose-500 text-white shadow-sm" 
                : "bg-slate-800/80 hover:bg-slate-800 text-rose-400"
            )}
            title="Pin 1 to Digital Pin, Pin 2 to 5V (Causes NaN timeout)"
          >
            Swapped VCC & DATA
          </button>
          <button
            type="button"
            onClick={() => setActiveFaultPreset('missing_pullup')}
            className={cn(
              "px-2.5 py-1 rounded-lg text-xs font-bold transition-all",
              activeFaultPreset === 'missing_pullup' 
                ? "bg-amber-500 text-slate-950 shadow-sm" 
                : "bg-slate-800/80 hover:bg-slate-800 text-amber-400"
            )}
            title="Floating data bus without 10kΩ pull-up resistor"
          >
            Missing 10kΩ Pull-Up
          </button>
          <button
            type="button"
            onClick={() => setActiveFaultPreset('swapped_vcc_gnd')}
            className={cn(
              "px-2.5 py-1 rounded-lg text-xs font-bold transition-all",
              activeFaultPreset === 'swapped_vcc_gnd' 
                ? "bg-rose-600 text-white shadow-sm" 
                : "bg-slate-800/80 hover:bg-slate-800 text-rose-500"
            )}
            title="Reverse polarity: VCC to GND, GND to 5V"
          >
            Reverse Polarity
          </button>
          <button
            type="button"
            onClick={() => setActiveFaultPreset('nc_connected')}
            className={cn(
              "px-2.5 py-1 rounded-lg text-xs font-bold transition-all",
              activeFaultPreset === 'nc_connected' 
                ? "bg-purple-500 text-white shadow-sm" 
                : "bg-slate-800/80 hover:bg-slate-800 text-purple-400"
            )}
            title="Dummy Pin 3 wired instead of Pin 4 GND"
          >
            NC Miswired
          </button>
        </div>
      </div>

      {/* Main Diagnostic Body */}
      <div className="p-5 space-y-6">
        {/* Active Issues Alert Callout Cards */}
        {diagnosticAnalysis.issues.length > 0 ? (
          <div className="space-y-3">
            {diagnosticAnalysis.issues.map(issue => (
              <div 
                key={issue.id}
                className={cn(
                  "p-4 rounded-xl border flex flex-col sm:flex-row items-start justify-between gap-4 transition-all shadow-md",
                  issue.severity === 'critical'
                    ? "bg-rose-500/10 border-rose-500/40 text-rose-200"
                    : issue.severity === 'error'
                      ? "bg-red-500/10 border-red-500/40 text-red-200"
                      : "bg-amber-500/10 border-amber-500/40 text-amber-200"
                )}
              >
                <div className="flex items-start gap-3">
                  <div className={cn(
                    "w-8 h-8 rounded-lg flex items-center justify-center shrink-0 border mt-0.5",
                    issue.severity === 'critical'
                      ? "bg-rose-500/20 border-rose-500/40 text-rose-400"
                      : issue.severity === 'error'
                        ? "bg-red-500/20 border-red-500/40 text-red-400"
                        : "bg-amber-500/20 border-amber-500/40 text-amber-400"
                  )}>
                    {issue.severity === 'critical' ? (
                      <Flame className="w-4 h-4 fill-current animate-bounce" />
                    ) : issue.severity === 'error' ? (
                      <XCircle className="w-4 h-4" />
                    ) : (
                      <AlertTriangle className="w-4 h-4" />
                    )}
                  </div>
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-bold text-white text-xs uppercase tracking-wider">{issue.title}</span>
                      <span className={cn(
                        "px-2 py-0.5 rounded text-[10px] font-mono font-bold uppercase",
                        issue.severity === 'critical' ? "bg-rose-500/30 text-rose-300" : "bg-amber-500/30 text-amber-300"
                      )}>
                        {issue.severity}
                      </span>
                    </div>
                    <p className="text-xs text-slate-300 leading-relaxed">{issue.description}</p>
                    <div className="text-[11px] text-slate-400 pt-1">
                      <span className="text-slate-300 font-semibold">Hardware Symptom:</span> {issue.symptom}
                    </div>
                    <div className="text-[11px] text-emerald-400 font-medium">
                      <span className="text-emerald-300 font-bold">Recommended Fix:</span> {issue.fix}
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={handleExecuteFix}
                  className="px-3 py-1.5 bg-slate-800 hover:bg-emerald-500 hover:text-slate-950 text-white rounded-lg text-xs font-bold border border-slate-700 transition-all self-end sm:self-center shrink-0"
                >
                  Apply Fix
                </button>
              </div>
            ))}
          </div>
        ) : (
          <div className="bg-emerald-500/10 border border-emerald-500/30 rounded-xl p-4 flex items-center gap-3 text-emerald-300">
            <CheckCircle2 className="w-6 h-6 text-emerald-400 shrink-0" />
            <div>
              <div className="text-xs font-bold text-white uppercase tracking-wider">All Pins & Pull-Up Verified</div>
              <div className="text-xs text-emerald-300/90">
                Your circuit wiring completely matches the verified reference configuration. Arduino code will successfully communicate without timing errors or NaN dropouts.
              </div>
            </div>
          </div>
        )}

        {/* Side-by-Side Pin Comparison Matrix */}
        <div className="space-y-3">
          <div className="flex items-center justify-between text-xs text-slate-400 px-1">
            <span className="font-bold uppercase tracking-wider text-slate-300">Pin-by-Pin Electrical State Comparison</span>
            <span className="font-mono text-sky-400">Target MCU Sketch Pin: {targetCodeDhtPin}</span>
          </div>

          <div className="border border-slate-800 rounded-xl overflow-hidden bg-slate-950/60">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-900/90 text-slate-400 border-b border-slate-800 font-mono text-[11px]">
                  <tr>
                    <th className="px-4 py-2.5">DHT11 Pin # & Role</th>
                    <th className="px-4 py-2.5">Reference Target</th>
                    <th className="px-4 py-2.5">Current Circuit State</th>
                    <th className="px-4 py-2.5">Verification</th>
                    <th className="px-4 py-2.5">Electrical Function</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/60 font-sans">
                  {/* Pin 1: VCC */}
                  <tr className={cn(
                    "transition-colors",
                    activeState.pin1_vcc === '5V' || activeState.pin1_vcc === '3.3V'
                      ? "hover:bg-slate-900/40"
                      : "bg-rose-500/5 hover:bg-rose-500/10"
                  )}>
                    <td className="px-4 py-3 font-medium">
                      <div className="flex items-center gap-2">
                        <span className="w-6 h-6 rounded-md bg-red-500/20 text-red-400 font-mono font-bold flex items-center justify-center text-xs">1</span>
                        <div>
                          <div className="font-bold text-white">VCC (+Power)</div>
                          <div className="text-[10px] text-slate-400 font-mono">Pin 1 (Leftmost)</div>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3 font-mono font-bold text-red-400">
                      Arduino 5V (+5.0V DC)
                    </td>
                    <td className="px-4 py-3 font-mono font-bold">
                      <span className={cn(
                        "px-2 py-0.5 rounded",
                        activeState.pin1_vcc === '5V' 
                          ? "bg-emerald-500/20 text-emerald-300"
                          : activeState.pin1_vcc.startsWith('D')
                            ? "bg-rose-500/20 text-rose-300 border border-rose-500/40"
                            : "bg-slate-800 text-slate-300"
                      )}>
                        {activeState.pin1_vcc}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      {activeState.pin1_vcc === '5V' || activeState.pin1_vcc === '3.3V' ? (
                        <span className="inline-flex items-center gap-1 text-emerald-400 font-bold text-[11px]">
                          <Check className="w-3.5 h-3.5" /> Matched
                        </span>
                      ) : activeState.pin1_vcc.startsWith('D') ? (
                        <span className="inline-flex items-center gap-1 text-rose-400 font-bold text-[11px]">
                          <ArrowRightLeft className="w-3.5 h-3.5" /> Swapped with DATA
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-red-400 font-bold text-[11px]">
                          <XCircle className="w-3.5 h-3.5" /> Open / Disconnected
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-slate-400 text-[11px]">
                      Internal sensor IC supply voltage (3.3V - 5.5V).
                    </td>
                  </tr>

                  {/* Pin 2: DATA */}
                  <tr className={cn(
                    "transition-colors",
                    activeState.pin2_data.toUpperCase() === targetCodeDhtPin.toUpperCase() && activeState.hasPullUpResistor
                      ? "hover:bg-slate-900/40"
                      : "bg-amber-500/5 hover:bg-amber-500/10"
                  )}>
                    <td className="px-4 py-3 font-medium">
                      <div className="flex items-center gap-2">
                        <span className="w-6 h-6 rounded-md bg-sky-500/20 text-sky-400 font-mono font-bold flex items-center justify-center text-xs">2</span>
                        <div>
                          <div className="font-bold text-white">DATA (Signal Bus)</div>
                          <div className="text-[10px] text-slate-400 font-mono">Pin 2 (Bidirectional)</div>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3 font-mono font-bold text-sky-400">
                      Arduino {targetCodeDhtPin} + 10kΩ Pull-Up
                    </td>
                    <td className="px-4 py-3 font-mono font-bold">
                      <span className={cn(
                        "px-2 py-0.5 rounded",
                        activeState.pin2_data.toUpperCase() === targetCodeDhtPin.toUpperCase()
                          ? "bg-emerald-500/20 text-emerald-300"
                          : activeState.pin2_data === '5V'
                            ? "bg-rose-500/20 text-rose-300 border border-rose-500/40"
                            : "bg-amber-500/20 text-amber-300"
                      )}>
                        {activeState.pin2_data}
                      </span>
                      {!activeState.hasPullUpResistor && (
                        <span className="ml-1.5 text-[9px] bg-amber-500/20 text-amber-300 px-1 rounded font-normal font-sans">
                          (No Resistor)
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      {activeState.pin2_data.toUpperCase() === targetCodeDhtPin.toUpperCase() && activeState.hasPullUpResistor ? (
                        <span className="inline-flex items-center gap-1 text-emerald-400 font-bold text-[11px]">
                          <Check className="w-3.5 h-3.5" /> Matched
                        </span>
                      ) : activeState.pin2_data === '5V' ? (
                        <span className="inline-flex items-center gap-1 text-rose-400 font-bold text-[11px]">
                          <ArrowRightLeft className="w-3.5 h-3.5" /> Tied to 5V (Swapped)
                        </span>
                      ) : !activeState.hasPullUpResistor ? (
                        <span className="inline-flex items-center gap-1 text-amber-400 font-bold text-[11px]">
                          <AlertTriangle className="w-3.5 h-3.5" /> Missing Pull-Up
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-amber-400 font-bold text-[11px]">
                          <GitCompare className="w-3.5 h-3.5" /> Pin Mismatch ({activeState.pin2_data} vs {targetCodeDhtPin})
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-slate-400 text-[11px]">
                      Carries 40-bit packet stream (humidity, temperature, checksum).
                    </td>
                  </tr>

                  {/* Pin 3: NC (No Connect) */}
                  {selectedPackageType === '4pin' && (
                    <tr className={cn(
                      "transition-colors",
                      activeState.pin3_nc === 'Disconnected'
                        ? "hover:bg-slate-900/40"
                        : "bg-purple-500/5 hover:bg-purple-500/10"
                    )}>
                      <td className="px-4 py-3 font-medium">
                        <div className="flex items-center gap-2">
                          <span className="w-6 h-6 rounded-md bg-slate-800 text-slate-400 font-mono font-bold flex items-center justify-center text-xs">3</span>
                          <div>
                            <div className="font-bold text-slate-300">NC (No Connection)</div>
                            <div className="text-[10px] text-slate-500 font-mono">Pin 3 (Internal Blank)</div>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3 font-mono font-bold text-slate-400">
                        Leave Floating (Do Not Wire)
                      </td>
                      <td className="px-4 py-3 font-mono">
                        <span className={cn(
                          "px-2 py-0.5 rounded",
                          activeState.pin3_nc === 'Disconnected'
                            ? "bg-slate-800 text-slate-400"
                            : "bg-purple-500/20 text-purple-300 border border-purple-500/40"
                        )}>
                          {activeState.pin3_nc}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        {activeState.pin3_nc === 'Disconnected' ? (
                          <span className="inline-flex items-center gap-1 text-emerald-400 font-bold text-[11px]">
                            <Check className="w-3.5 h-3.5" /> Correct (Floating)
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-purple-400 font-bold text-[11px]">
                            <AlertTriangle className="w-3.5 h-3.5" /> Incorrectly Wired
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-slate-400 text-[11px]">
                        Unused pin on 4-pin casing; omitted on 3-pin breakout boards.
                      </td>
                    </tr>
                  )}

                  {/* Pin 4: GND */}
                  <tr className={cn(
                    "transition-colors",
                    activeState.pin4_gnd === 'GND'
                      ? "hover:bg-slate-900/40"
                      : "bg-rose-500/5 hover:bg-rose-500/10"
                  )}>
                    <td className="px-4 py-3 font-medium">
                      <div className="flex items-center gap-2">
                        <span className="w-6 h-6 rounded-md bg-slate-700 text-white font-mono font-bold flex items-center justify-center text-xs">
                          {selectedPackageType === '4pin' ? '4' : '3'}
                        </span>
                        <div>
                          <div className="font-bold text-white">GND (Ground)</div>
                          <div className="text-[10px] text-slate-400 font-mono">
                            {selectedPackageType === '4pin' ? 'Pin 4 (Rightmost)' : 'Pin 3 (GND)'}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3 font-mono font-bold text-slate-300">
                      Arduino GND (0.0V Ground)
                    </td>
                    <td className="px-4 py-3 font-mono font-bold">
                      <span className={cn(
                        "px-2 py-0.5 rounded",
                        activeState.pin4_gnd === 'GND' 
                          ? "bg-emerald-500/20 text-emerald-300"
                          : activeState.pin4_gnd === '5V'
                            ? "bg-rose-500/20 text-rose-300 border border-rose-500/40"
                            : "bg-slate-800 text-slate-400"
                      )}>
                        {activeState.pin4_gnd}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      {activeState.pin4_gnd === 'GND' ? (
                        <span className="inline-flex items-center gap-1 text-emerald-400 font-bold text-[11px]">
                          <Check className="w-3.5 h-3.5" /> Matched
                        </span>
                      ) : activeState.pin4_gnd === '5V' ? (
                        <span className="inline-flex items-center gap-1 text-rose-500 font-bold text-[11px]">
                          <Flame className="w-3.5 h-3.5" /> Inverted (Reverse GND)
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-red-400 font-bold text-[11px]">
                          <XCircle className="w-3.5 h-3.5" /> Disconnected
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-slate-400 text-[11px]">
                      Common ground reference return path.
                    </td>
                  </tr>

                  {/* Row: 10kΩ Pull-Up Resistor */}
                  <tr className="hover:bg-slate-900/40 transition-colors">
                    <td className="px-4 py-3 font-medium">
                      <div className="flex items-center gap-2">
                        <span className="w-6 h-6 rounded-md bg-amber-500/20 text-amber-400 font-mono font-bold flex items-center justify-center text-xs">R</span>
                        <div>
                          <div className="font-bold text-white">10kΩ Pull-Up Resistor</div>
                          <div className="text-[10px] text-slate-400 font-mono">Across VCC & DATA</div>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3 font-mono font-bold text-amber-400">
                      10kΩ (or 4.7kΩ) Pull-Up
                    </td>
                    <td className="px-4 py-3 font-mono font-bold">
                      <span className={cn(
                        "px-2 py-0.5 rounded",
                        activeState.hasPullUpResistor ? "bg-emerald-500/20 text-emerald-300" : "bg-amber-500/20 text-amber-300"
                      )}>
                        {activeState.hasPullUpResistor ? (activeState.pullUpResistorValue || '10kΩ') : 'Missing'}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      {activeState.hasPullUpResistor ? (
                        <span className="inline-flex items-center gap-1 text-emerald-400 font-bold text-[11px]">
                          <Check className="w-3.5 h-3.5" /> Present
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-amber-400 font-bold text-[11px]">
                          <AlertTriangle className="w-3.5 h-3.5" /> Missing
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-slate-400 text-[11px]">
                      Keeps signal bus HIGH during idle intervals; prevents spurious line noise.
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </div>

        {/* Visual Casing & Schematic Breakdown Card */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* Reference Blueprint Guide */}
          <div className="bg-slate-950 border border-slate-800 rounded-xl p-4 space-y-3">
            <div className="flex items-center justify-between border-b border-slate-800 pb-2">
              <span className="text-xs font-bold uppercase tracking-wider text-emerald-400 flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4" /> Verified Reference Blueprint
              </span>
              <span className="text-[10px] text-slate-500 font-mono">Standard Specification</span>
            </div>

            <div className="space-y-2 text-xs">
              <div className="p-2.5 rounded-lg bg-slate-900 border border-slate-800 flex items-center justify-between">
                <span className="text-slate-300 font-medium">Pin 1 (Leftmost):</span>
                <span className="font-mono text-red-400 font-bold">Arduino 5V (+5V DC)</span>
              </div>
              <div className="p-2.5 rounded-lg bg-slate-900 border border-slate-800 flex items-center justify-between">
                <span className="text-slate-300 font-medium">Pin 2:</span>
                <span className="font-mono text-sky-400 font-bold">Arduino {targetCodeDhtPin} + 10kΩ Pull-Up to 5V</span>
              </div>
              <div className="p-2.5 rounded-lg bg-slate-900 border border-slate-800 flex items-center justify-between">
                <span className="text-slate-300 font-medium">Pin 3:</span>
                <span className="font-mono text-slate-500">Do Not Connect (NC Dummy Pin)</span>
              </div>
              <div className="p-2.5 rounded-lg bg-slate-900 border border-slate-800 flex items-center justify-between">
                <span className="text-slate-300 font-medium">Pin 4 (Rightmost):</span>
                <span className="font-mono text-slate-200 font-bold">Arduino GND</span>
              </div>
            </div>

            <div className="p-3 rounded-lg bg-sky-500/10 border border-sky-500/20 text-[11px] text-sky-300 leading-relaxed">
              <strong>Tip:</strong> If using a <strong>3-pin breakout module</strong> (with built-in resistor), the pins are labeled directly on the silkscreen: <strong>+ (VCC)</strong>, <strong>out / S (DATA)</strong>, and <strong>- (GND)</strong>.
            </div>
          </div>

          {/* Single-Wire Protocol Explainer & Anti-Swap Physics */}
          <div className="bg-slate-950 border border-slate-800 rounded-xl p-4 space-y-3">
            <div className="flex items-center justify-between border-b border-slate-800 pb-2">
              <span className="text-xs font-bold uppercase tracking-wider text-sky-400 flex items-center gap-1.5">
                <Activity className="w-4 h-4" /> Why Swapping VCC & DATA Breaks the Circuit
              </span>
              <button
                type="button"
                onClick={() => setShowProtocolDetails(!showProtocolDetails)}
                className="text-[10px] text-sky-400 hover:underline font-bold"
              >
                {showProtocolDetails ? 'Less' : 'More'}
              </button>
            </div>

            <div className="text-xs text-slate-300 space-y-2 leading-relaxed">
              <p>
                <strong>The 18ms Handshake Pulse:</strong> The DHT11 does not output voltage passively. When the Arduino executes <code className="bg-slate-900 px-1 py-0.5 rounded text-sky-300">dht.readTemperature()</code>, it pulls the DATA pin LOW for at least 18 milliseconds, then releases the line.
              </p>
              <p>
                <strong>What happens if pins are swapped?</strong> If Pin 1 (VCC) is wired to digital pin {targetCodeDhtPin} and Pin 2 (DATA) is connected to 5V:
              </p>
              <ul className="list-disc pl-4 space-y-1 text-slate-400 text-[11px]">
                <li>The DHT11's internal micro-controller receives power only when the digital pin is driven HIGH, and loses power during the 18ms LOW pulse.</li>
                <li>The microcontroller's digital input samples pure 5V DC instead of serial data pulses.</li>
                <li>The Arduino DHT library aborts after timing out and returns <strong className="text-rose-400 font-mono">NaN</strong>.</li>
              </ul>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default DHT11WiringDiagnosticView;
