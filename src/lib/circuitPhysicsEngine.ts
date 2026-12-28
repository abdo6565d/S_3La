/**
 * Circuit Physics & Simulation Engine
 * 
 * Provides:
 * 1. DC Circuit Solver (Nodal Analysis / Ohm's Law V = I * R) for passive components
 *    (Batteries, Regulators, Resistors, LEDs, Switches, Motors, Buzzers, Breadboards).
 * 2. Active Microcontroller Emulation (Arduino Uno / ESP32) event loop and pin state sync.
 * 3. Virtual Interpreter for user C++ / Python code:
 *    - Parses digitalRead/Write, analogRead/Write, Serial.print/println, delays.
 *    - Resolves variables (e.g. const int LED_PIN = 13;).
 *    - Supports synchronous and asynchronous blinking cycles with custom delay timings.
 *    - Bridges hardware pins with canvas components.
 * 4. Virtual Avometer (Multimeter / DMM) calculation engine:
 *    - Measures Voltmeter mode (parallel potential difference V).
 *    - Measures Ammeter mode (series branch current A / mA).
 *    - Measures Ohmmeter mode (resistance Ω / kΩ).
 *    - Handles open circuits, short circuits, and probe assignments.
 */

import { calculateSensorSignalOutputs } from './adminComponentStore';
import { serialBridge } from './serialCommunicationBridge';

// Module-level persistent microcontroller state across simulation ticks
let lastSerialCommandLedState: boolean | null = null;
let lastSerialServoAngle: number | null = null;
let lastExecutedSetupCode: string = '';

export interface CircuitNode {
  id: string; // pin identifier e.g. "comp-1:anode"
  compId: string;
  pinId: string;
  voltage: number; // Potential relative to GND (Volts)
  netId: number;   // Connected electrical net
}

export interface ElectricalNet {
  id: number;
  nodeIds: string[];
  voltage: number;
  isGnd: boolean;
  isPowerSupply: boolean;
  supplyVoltage?: number;
}

export interface CircuitElementState {
  compId: string;
  defId: string;
  voltageDrop: number;      // V across terminals
  currentAmps: number;       // Current passing through (Amperes)
  powerWatts: number;        // P = V * I
  isPowered: boolean;
  isBurnedOut: boolean;      // True if forward voltage or current exceeds max rating
  burnoutReason?: string;
  operatingRatio: number;    // 0 to 1+ for visual glow / brightness / speed
  customMetrics?: Record<string, number | string>;
}

export interface AvometerProbeConnection {
  targetCompId?: string;
  targetPinId?: string;
  canvasX: number;
  canvasY: number;
  isAttached: boolean;
}

export interface AvometerMeasurement {
  mode: 'voltmeter' | 'ammeter' | 'ohmmeter';
  range: 'auto' | '20V' | '200V' | '200mA' | '10A' | '20k';
  value: number;            // Raw scalar value
  displayString: string;    // e.g. "5.00 V", "18.4 mA", "0.00 V", "O.L" (Overload/Open)
  unit: string;             // V, mV, A, mA, Ω, kΩ
  isOverload: boolean;
  isReversedPolarity: boolean;
  probeStatus: {
    redConnected: boolean;
    blackConnected: boolean;
  };
}

export interface McuPinState {
  pinNumber: number | string; // e.g. 13, 9, "A0"
  mode: 'INPUT' | 'OUTPUT' | 'INPUT_PULLUP';
  digitalValue: 0 | 1;
  analogValue: number; // 0 to 1023 (or 0-255 PWM)
  pwmValue: number;    // 0 to 255
  netId?: number;
}

export interface CircuitSimulationResult {
  nets: ElectricalNet[];
  elementStates: Record<string, CircuitElementState>;
  mcuPins: Record<string, McuPinState>; // e.g. "13": McuPinState
  avometerReadout: AvometerMeasurement;
  serialLogs: { timestamp: string; level: 'info' | 'read' | 'pin' | 'warn' | 'error'; message: string }[];
  isShortCircuit: boolean;
  detectedBaudRate?: number;
  lcdText?: string;
  lcdLine1?: string;
  lcdLine2?: string;
  servoAngle?: number;
  buzzerActive?: boolean;
  buzzerFrequency?: number;
  motorSpeed?: number;
  relayActive?: boolean;
}

export interface SimulationEnvironmentInput {
  components: Array<{
    id: string;
    defId: string;
    properties: Record<string, any>;
    x: number;
    y: number;
  }>;
  wires: Array<{
    id: string;
    fromComponentId: string;
    fromPinId: string;
    toComponentId: string;
    toPinId: string;
    color?: string;
  }>;
  sensorKnobs: {
    distanceCm: number;
    tempCelsius: number;
    lightLux: number;
    buttonPressed: boolean;
    potentiometerVal: number;
    gasLevelPpm: number;
    soilMoisturePercent: number;
  };
  userCode?: string;
  simulationTick: number;
  avometerConfig?: {
    mode: 'voltmeter' | 'ammeter' | 'ohmmeter';
    range?: string;
    redProbe: AvometerProbeConnection;
    blackProbe: AvometerProbeConnection;
  };
}

/**
 * Union-Find Disjoint Set for Netlist clustering
 */
class DisjointSet {
  parent: Map<string, string> = new Map();

  find(item: string): string {
    if (!this.parent.has(item)) {
      this.parent.set(item, item);
      return item;
    }
    const root = this.parent.get(item)!;
    if (root === item) return item;
    const actualRoot = this.find(root);
    this.parent.set(item, actualRoot);
    return actualRoot;
  }

  union(a: string, b: string): void {
    const rootA = this.find(a);
    const rootB = this.find(b);
    if (rootA !== rootB) {
      this.parent.set(rootA, rootB);
    }
  }

  isConnected(a: string, b: string): boolean {
    return this.find(a) === this.find(b);
  }
}

/**
 * Core Physics & Microcontroller Simulation Solver
 */
export class CircuitPhysicsEngine {
  /**
   * Solves the circuit for a single simulation tick:
   * 1. Constructs electrical nets from wires and component internals.
   * 2. Evaluates active Microcontroller pins (executing user code or starter loop).
   * 3. Calculates nodal voltages and branch currents using Ohm's Law.
   * 4. Updates LED states, burnout detection, motor RPM, and buzzer frequency.
   * 5. Solves virtual Avometer probe readings across target nodes.
   */
  public static solve(env: SimulationEnvironmentInput): CircuitSimulationResult {
    const { components, wires, sensorKnobs, userCode, simulationTick, avometerConfig } = env;

    const logs: CircuitSimulationResult['serialLogs'] = [];
    const elementStates: Record<string, CircuitElementState> = {};
    const mcuPins: Record<string, McuPinState> = {};
    let isShortCircuit = false;

    // Helper: make pin node key
    const makeNodeKey = (compId: string, pinId: string) => `${compId}:${pinId}`;

    // 1. Build Equipotential Netlist using Disjoint-Set
    const ds = new DisjointSet();

    // Internal connections within specific passive components
    components.forEach(comp => {
      if (comp.defId === 'breadboard-half') {
        // Half breadboard internal rails:
        // Top rail positive and negative ties
        ds.union(makeNodeKey(comp.id, 'rail-top-pos'), makeNodeKey(comp.id, 'row-a'));
      } else if (comp.defId === 'push-button') {
        // If button is physically pressed or property isPressed is true
        const isPressed = comp.properties?.isPressed || sensorKnobs.buttonPressed;
        if (isPressed) {
          // Closed switch contacts bridge across terminals
          ds.union(makeNodeKey(comp.id, 'pin-1a'), makeNodeKey(comp.id, 'pin-2a'));
          ds.union(makeNodeKey(comp.id, 'pin-1b'), makeNodeKey(comp.id, 'pin-2b'));
          ds.union(makeNodeKey(comp.id, 'pin-1a'), makeNodeKey(comp.id, 'pin-1b'));
          ds.union(makeNodeKey(comp.id, 'pin-2a'), makeNodeKey(comp.id, 'pin-2b'));
        }
      }
    });

    // Connect wires between components
    wires.forEach(wire => {
      const nodeA = makeNodeKey(wire.fromComponentId, wire.fromPinId);
      const nodeB = makeNodeKey(wire.toComponentId, wire.toPinId);
      ds.union(nodeA, nodeB);
    });

    // 2. Identify Power Sources and Ground Terminals
    const powerPins = new Map<string, number>(); // nodeKey -> supply Voltage
    const gndPins = new Set<string>();

    components.forEach(comp => {
      if (comp.defId === 'battery-9v') {
        powerPins.set(makeNodeKey(comp.id, 'pos'), 9.0);
        gndPins.add(makeNodeKey(comp.id, 'neg'));
      } else if (comp.defId === 'regulator-5v') {
        powerPins.set(makeNodeKey(comp.id, 'out'), 5.0);
        gndPins.add(makeNodeKey(comp.id, 'gnd'));
      } else if (comp.defId === 'usb-power-5v') {
        powerPins.set(makeNodeKey(comp.id, 'vcc'), 5.0);
        gndPins.add(makeNodeKey(comp.id, 'gnd'));
      } else if (comp.defId === 'arduino-uno') {
        // Arduino constant supply pins
        powerPins.set(makeNodeKey(comp.id, '5v'), 5.0);
        powerPins.set(makeNodeKey(comp.id, '3v3'), 3.3);
        // Arduino ground pins
        gndPins.add(makeNodeKey(comp.id, 'gnd-1'));
        gndPins.add(makeNodeKey(comp.id, 'gnd-2'));
        gndPins.add(makeNodeKey(comp.id, 'gnd-3'));
        gndPins.add(makeNodeKey(comp.id, 'gnd-top'));
      } else if (comp.defId === 'esp32-devkit') {
        powerPins.set(makeNodeKey(comp.id, '3v3'), 3.3);
        powerPins.set(makeNodeKey(comp.id, 'vin'), 5.0);
        gndPins.add(makeNodeKey(comp.id, 'gnd-l'));
        gndPins.add(makeNodeKey(comp.id, 'gnd-r'));
      }
    });

    // 2.5 Dynamic Interactive Sensor Behavior: Drive output pin potential based on live controls
    components.forEach(comp => {
      const sensorCtrl = comp.properties?.sensorControl || comp.properties?.behavior?.sensorControl;
      if (sensorCtrl && sensorCtrl.enabled) {
        const val = comp.properties?.sensorValue;
        const outputs = calculateSensorSignalOutputs(sensorCtrl, val);
        const targetPin = sensorCtrl.signalMapping?.targetPinId || 'pin-out';

        if (outputs.outputVoltage > 0) {
          powerPins.set(makeNodeKey(comp.id, targetPin), outputs.outputVoltage);
          powerPins.set(makeNodeKey(comp.id, targetPin.toLowerCase()), outputs.outputVoltage);
        } else {
          gndPins.add(makeNodeKey(comp.id, targetPin));
          gndPins.add(makeNodeKey(comp.id, targetPin.toLowerCase()));
        }

        // Store custom metrics on elementStates for live telemetry
        if (!elementStates[comp.id]) {
          elementStates[comp.id] = {
            compId: comp.id,
            defId: comp.defId,
            voltageDrop: outputs.outputVoltage,
            currentAmps: 0.015,
            powerWatts: outputs.outputVoltage * 0.015,
            isPowered: true,
            isBurnedOut: false,
            operatingRatio: 1.0,
            customMetrics: {
              outputVoltage: outputs.outputVoltage,
              adcValue: outputs.adcValue,
              digitalValue: outputs.digitalValue,
              displayValue: outputs.displayValue
            }
          };
        }
      }
    });

    // 3. Microcontroller Emulation & Code Interpretation
    let mcuResult: {
      detectedBaudRate: number;
      lcdText: string;
      lcdLine1: string;
      lcdLine2: string;
      servoAngle: number;
      buzzerActive: boolean;
      buzzerFrequency: number;
      motorSpeed: number;
      relayActive: boolean;
      mcuDrivenVoltages?: Map<string, number>;
    } | undefined = undefined;

    const mcuComp = components.find(c => c.defId === 'arduino-uno' || c.defId === 'esp32-devkit');
    if (mcuComp) {
      mcuResult = this.simulateMicrocontroller({
        mcuComp,
        userCode: userCode || '',
        sensorKnobs,
        simulationTick,
        powerPins,
        gndPins,
        mcuPins,
        logs,
        components,
        wires
      });
    }

    // 4. Cluster Nodes into Nets and assign Voltages
    const gndRoots = new Set<string>();
    gndPins.forEach(pin => {
      gndRoots.add(ds.find(pin));
    });

    const powerRoots = new Map<string, number>(); // root -> Voltage
    powerPins.forEach((voltage, pin) => {
      const root = ds.find(pin);
      powerRoots.set(root, voltage);
    });

    // Only flag short circuit if a wire directly connects a raw power source to a ground pin
    wires.forEach(wire => {
      const nodeA = makeNodeKey(wire.fromComponentId, wire.fromPinId);
      const nodeB = makeNodeKey(wire.toComponentId, wire.toPinId);
      const rootA = ds.find(nodeA);
      const rootB = ds.find(nodeB);
      let isPowerA = false, isPowerB = false;
      let isGndA = false, isGndB = false;
      powerPins.forEach((_, pPin) => {
        if (ds.find(pPin) === rootA) isPowerA = true;
        if (ds.find(pPin) === rootB) isPowerB = true;
      });
      gndRoots.forEach(gRoot => {
        if (rootA === gRoot) isGndA = true;
        if (rootB === gRoot) isGndB = true;
      });
      if ((isPowerA && isGndB) || (isPowerB && isGndA)) {
        isShortCircuit = true;
      }
    });

    // Merge MCU driven output pin voltages into powerRoots after short circuit check
    if (mcuResult && mcuResult.mcuDrivenVoltages) {
      mcuResult.mcuDrivenVoltages.forEach((voltage, pin) => {
        const root = ds.find(pin);
        powerRoots.set(root, voltage);
      });
    }

    // Helper: compute potential at a pin node relative to ground
    const getNodeVoltage = (compId: string, pinId: string): number => {
      const key = makeNodeKey(compId, pinId);
      const root = ds.find(key);
      if (gndRoots.has(root)) {
        return 0.0;
      }
      if (powerRoots.has(root)) {
        return powerRoots.get(root)!;
      }
      return 0.0; // Floating / unconnected
    };

    const isPinOnGnd = (compId: string, pinId: string): boolean => {
      const root = ds.find(makeNodeKey(compId, pinId));
      return gndRoots.has(root);
    };

    const getPinSupplyVoltage = (compId: string, pinId: string): number => {
      const root = ds.find(makeNodeKey(compId, pinId));
      return powerRoots.get(root) ?? 0.0;
    };

    // Helper: check if two pins share the exact same connected net
    const arePinsConnected = (c1: string, p1: string, c2: string, p2: string): boolean => {
      return ds.find(makeNodeKey(c1, p1)) === ds.find(makeNodeKey(c2, p2));
    };

    // 5. Build Component Branch Graph to trace series resistors & loops
    // Find all resistors on canvas
    const resistors = components.filter(c => c.defId === 'resistor-220' || c.defId === 'resistor-10k');

    // Helper to find series resistor connected to a specific load pin
    const findSeriesResistorOnPin = (loadCompId: string, loadPinId: string): { resistorComp: any; resistance: number; otherPinRoot: string } | null => {
      const targetRoot = ds.find(makeNodeKey(loadCompId, loadPinId));
      for (const res of resistors) {
        const rootA = ds.find(makeNodeKey(res.id, 'pin-a'));
        const rootB = ds.find(makeNodeKey(res.id, 'pin-b'));
        const resistance = res.defId === 'resistor-220' ? 220 : 10000;

        if (rootA === targetRoot) {
          return { resistorComp: res, resistance, otherPinRoot: rootB };
        }
        if (rootB === targetRoot) {
          return { resistorComp: res, resistance, otherPinRoot: rootA };
        }
      }
      return null;
    };

    // 6. Solve Branch Currents & Dynamic Reactions for Every Component
    components.forEach(comp => {
      const defId = comp.defId;

      switch (defId) {
        case 'led-5mm': {
          // LED Anode (+) and Cathode (-)
          let vSupply = getPinSupplyVoltage(comp.id, 'anode');
          let isCathodeGrounded = isPinOnGnd(comp.id, 'cathode');
          let totalSeriesResistance = 20; // Base LED internal dynamic resistance
          let seriesResistorComp: any = null;
          let isDrivenByMcu = false;

          // Check if Anode has a series resistor leading to Power
          if (vSupply === 0) {
            const resOnAnode = findSeriesResistorOnPin(comp.id, 'anode');
            if (resOnAnode && powerRoots.has(resOnAnode.otherPinRoot)) {
              vSupply = powerRoots.get(resOnAnode.otherPinRoot)!;
              totalSeriesResistance += resOnAnode.resistance;
              seriesResistorComp = resOnAnode.resistorComp;
            }
          }

          // Check if Cathode has a series resistor leading to Ground
          if (!isCathodeGrounded) {
            const resOnCathode = findSeriesResistorOnPin(comp.id, 'cathode');
            if (resOnCathode && gndRoots.has(resOnCathode.otherPinRoot)) {
              isCathodeGrounded = true;
              totalSeriesResistance += resOnCathode.resistance;
              if (!seriesResistorComp) seriesResistorComp = resOnCathode.resistorComp;
            }
          }

          // Also check if any resistor is connected directly to anode or cathode via wires
          if (!seriesResistorComp) {
            wires.forEach(w => {
              const otherCompId = w.fromComponentId === comp.id ? w.toComponentId : w.fromComponentId;
              const otherComp = components.find(c => c.id === otherCompId);
              if (otherComp && (otherComp.defId === 'resistor-220' || otherComp.defId === 'resistor-10k')) {
                const resVal = otherComp.defId === 'resistor-220' ? 220 : 10000;
                totalSeriesResistance += resVal;
                seriesResistorComp = otherComp;
              }
            });
          }

          // Check if driven by Arduino/MCU digital pin (pin 13, 12, etc.)
          wires.forEach(w => {
            const otherCompId = w.fromComponentId === comp.id ? w.toComponentId : w.fromComponentId;
            const otherComp = components.find(c => c.id === otherCompId);
            if (otherComp && (otherComp.defId === 'arduino-uno' || otherComp.defId === 'esp32-devkit')) {
              isDrivenByMcu = true;
            }
          });

          // LED Forward threshold Vf ≈ 2.0V
          const Vf = 2.0;
          let currentAmps = 0;
          let vDrop = 0;
          let isBurnedOut = false;
          let burnoutReason = '';

          // Closed loop condition: Anode receives positive supply voltage & Cathode connected to Ground
          if (vSupply > 0 && isCathodeGrounded) {
            // If connected to MCU pin with NO series resistor, model internal MCU driver impedance (~35Ω)
            if (!seriesResistorComp && isDrivenByMcu) {
              totalSeriesResistance += 35; // ATmega328P output driver impedance
            }

            if (vSupply >= Vf) {
              // Ohm's Law: I = (V_supply - V_forward) / R_total
              currentAmps = (vSupply - Vf) / totalSeriesResistance;
              vDrop = Vf + currentAmps * 20; // Voltage drop across LED junction

              // Burnout protection logic:
              // Only burn out if directly hooked to an unregulated HIGH voltage (>= 7.5V like 9V battery) without a resistor!
              // On 5V MCU pins or with a resistor, LED will NOT burn out.
              if (!seriesResistorComp && vSupply >= 7.5) {
                isBurnedOut = true;
                burnoutReason = `Overcurrent burnout! Applied ${vSupply.toFixed(1)}V with no series current-limiting resistor (I = ${(currentAmps * 1000).toFixed(0)}mA > 30mA max rating).`;
              }
            } else {
              vDrop = vSupply;
              currentAmps = 0;
            }
          }

          // If driven by series resistor, also record resistor element state
          if (seriesResistorComp && currentAmps > 0) {
            const resVal = seriesResistorComp.defId === 'resistor-220' ? 220 : 10000;
            const resVDrop = currentAmps * resVal;
            elementStates[seriesResistorComp.id] = {
              compId: seriesResistorComp.id,
              defId: seriesResistorComp.defId,
              voltageDrop: resVDrop,
              currentAmps,
              powerWatts: resVDrop * currentAmps,
              isPowered: true,
              isBurnedOut: false,
              operatingRatio: Math.min(1.0, (resVDrop * currentAmps) / 0.25)
            };
          }

          // LED lighting condition: At least 2mA of forward current
          const isPhysicallyLit = !isBurnedOut && currentAmps >= 0.002;

          // Check if LED has a custom blinkRate property or state in a passive circuit
          let isBlinkingPhase = true;
          const blinkRateMs = comp.properties?.blinkRateMs;
          if (comp.properties?.state === 'BLINK' || (blinkRateMs && blinkRateMs > 0 && !isDrivenByMcu)) {
            const period = (blinkRateMs || 500) * 2;
            isBlinkingPhase = (Date.now() % period) < (blinkRateMs || 500);
          }

          const isLit = isPhysicallyLit && isBlinkingPhase;
          const operatingRatio = isBurnedOut ? 0 : (isLit ? Math.min(1.0, Math.max(0.4, currentAmps / 0.020)) : 0);

          elementStates[comp.id] = {
            compId: comp.id,
            defId,
            voltageDrop: vDrop,
            currentAmps: isLit ? currentAmps : 0,
            powerWatts: vDrop * currentAmps,
            isPowered: isLit,
            isBurnedOut,
            burnoutReason,
            operatingRatio
          };
          break;
        }

        case 'resistor-220':
        case 'resistor-10k': {
          // If resistor was not already computed by the load solver above
          if (!elementStates[comp.id]) {
            const vA = getNodeVoltage(comp.id, 'pin-a');
            const vB = getNodeVoltage(comp.id, 'pin-b');
            const vDrop = Math.abs(vA - vB);
            const resistance = defId === 'resistor-220' ? 220 : 10000;
            const current = vDrop / resistance;
            const power = current * current * resistance;

            elementStates[comp.id] = {
              compId: comp.id,
              defId,
              voltageDrop: vDrop,
              currentAmps: current,
              powerWatts: power,
              isPowered: current > 0.0001,
              isBurnedOut: power > 0.5,
              operatingRatio: Math.min(1, power / 0.25)
            };
          }
          break;
        }

        case 'dc-motor': {
          const vPos = getNodeVoltage(comp.id, 'pos');
          const vNeg = getNodeVoltage(comp.id, 'neg');
          const vDrop = Math.max(0, vPos - vNeg);
          const motorResistance = 12; // 12 ohms coil resistance
          const current = vDrop > 1.5 ? vDrop / motorResistance : 0;
          const isPowered = vDrop >= 2.5 && current > 0.1;
          const speedRatio = Math.min(1.0, vDrop / 6.0);

          elementStates[comp.id] = {
            compId: comp.id,
            defId,
            voltageDrop: vDrop,
            currentAmps: current,
            powerWatts: vDrop * current,
            isPowered,
            isBurnedOut: vDrop > 12.0,
            operatingRatio: speedRatio
          };
          break;
        }

        case 'piezo-buzzer': {
          const vPos = getNodeVoltage(comp.id, 'pos');
          const vGnd = getNodeVoltage(comp.id, 'gnd');
          const vDrop = Math.max(0, vPos - vGnd);
          const isPowered = vDrop >= 2.5;
          const current = isPowered ? 0.015 : 0;

          elementStates[comp.id] = {
            compId: comp.id,
            defId,
            voltageDrop: vDrop,
            currentAmps: current,
            powerWatts: vDrop * current,
            isPowered,
            isBurnedOut: vDrop > 9.0,
            operatingRatio: isPowered ? 1.0 : 0
          };
          break;
        }

        case 'sg90-servo': {
          const vcc = getNodeVoltage(comp.id, 'vcc');
          const isPowered = vcc >= 4.0;

          elementStates[comp.id] = {
            compId: comp.id,
            defId,
            voltageDrop: vcc,
            currentAmps: isPowered ? 0.08 : 0,
            powerWatts: vcc * 0.08,
            isPowered,
            isBurnedOut: vcc > 7.0,
            operatingRatio: isPowered ? 1.0 : 0
          };
          break;
        }

        case 'hc-sr04': {
          const vcc = getNodeVoltage(comp.id, 'vcc');
          const isPowered = vcc >= 4.5;
          elementStates[comp.id] = {
            compId: comp.id,
            defId,
            voltageDrop: vcc,
            currentAmps: isPowered ? 0.015 : 0,
            powerWatts: vcc * 0.015,
            isPowered,
            isBurnedOut: vcc > 6.0,
            operatingRatio: isPowered ? 1.0 : 0
          };
          break;
        }

        default: {
          if (!elementStates[comp.id]) {
            // Check if this is an admin custom component
            const isCustom = comp.properties?.customComponent || comp.defId.startsWith('custom-') || comp.defId.startsWith('admin-');
            
            if (isCustom) {
              const compWires = wires.filter(w => w.fromComponentId === comp.id || w.toComponentId === comp.id);
              let detectedVcc = 0;
              let hasGnd = false;
              let isBurnedOut = false;
              let burnoutReason: string | undefined;

              // Check connected pins for power and ground
              compWires.forEach(w => {
                const pinId = w.fromComponentId === comp.id ? w.fromPinId : w.toPinId;
                const lower = pinId.toLowerCase();
                const isPowerPin = lower.includes('vcc') || lower.includes('vin') || lower.includes('5v') || lower.includes('3v') || lower.includes('pos') || lower === 'power';
                const isGndPin = lower.includes('gnd') || lower.includes('neg') || lower === 'ground';

                if (isPowerPin) {
                  const v = getNodeVoltage(comp.id, pinId);
                  if (v > detectedVcc) detectedVcc = v;
                }
                if (isGndPin) {
                  if (isPinOnGnd(comp.id, pinId)) hasGnd = true;
                }
              });

              // Operating and maximum voltage from metadata
              const operatingVoltageStr = comp.properties?.operatingVoltage || comp.properties?.behavior?.operatingVoltage || '5V';
              const isStrict3V3 = operatingVoltageStr.includes('3.3') && !operatingVoltageStr.includes('5V');
              const maxAllowedVoltage = isStrict3V3 ? 3.6 : (comp.properties?.behavior?.maxVoltage || 6.5);

              const isPowered = detectedVcc >= 3.0 && hasGnd;

              if (isPowered && detectedVcc > maxAllowedVoltage) {
                isBurnedOut = true;
                burnoutReason = `Overvoltage Exceeded: applied ${detectedVcc.toFixed(1)}V on ${operatingVoltageStr} rated module`;
              }

              const nominalMa = comp.properties?.behavior?.nominalCurrentMa || 25;
              const currentAmps = isPowered && !isBurnedOut ? (nominalMa / 1000) : 0;
              const powerWatts = detectedVcc * currentAmps;

              // Protocol simulation & active logging
              const protocols: string[] = comp.properties?.behavior?.protocols || comp.properties?.protocols || [];
              if (isPowered && !isBurnedOut && simulationTick % 8 === 0) {
                const compName = comp.properties?.name || comp.defId;
                if (protocols.includes('I2C')) {
                  logs.push({
                    timestamp: new Date().toLocaleTimeString(),
                    level: 'info',
                    message: `[I2C 0x3C] ACK received from ${compName}. Transmission frame synchronized.`
                  });
                }
                if (protocols.includes('SPI')) {
                  logs.push({
                    timestamp: new Date().toLocaleTimeString(),
                    level: 'info',
                    message: `[SPI Bus] MOSI/SCK active clock burst to ${compName}.`
                  });
                }
                if (protocols.includes('UART')) {
                  logs.push({
                    timestamp: new Date().toLocaleTimeString(),
                    level: 'info',
                    message: `[UART Serial @ 115200] Stream packet telemetry from ${compName}.`
                  });
                }
                if (protocols.includes('PWM')) {
                  logs.push({
                    timestamp: new Date().toLocaleTimeString(),
                    level: 'pin',
                    message: `[PWM Channel] Modulated pulse width applied to ${compName}.`
                  });
                }
              }

              elementStates[comp.id] = {
                compId: comp.id,
                defId,
                voltageDrop: detectedVcc,
                currentAmps,
                powerWatts,
                isPowered: isPowered && !isBurnedOut,
                isBurnedOut,
                burnoutReason,
                operatingRatio: isPowered && !isBurnedOut ? 1.0 : 0
              };
            } else {
              elementStates[comp.id] = {
                compId: comp.id,
                defId,
                voltageDrop: 0,
                currentAmps: 0,
                powerWatts: 0,
                isPowered: false,
                isBurnedOut: false,
                operatingRatio: 0
              };
            }
          }
          break;
        }
      }
    });

    // 7. Solve Virtual Avometer (DMM / Multimeter) Readout
    const avometerReadout = this.calculateAvometerMeasurement({
      components,
      wires,
      getNodeVoltage,
      elementStates,
      arePinsConnected,
      avometerConfig,
      isShortCircuit
    });

    return {
      nets: [],
      elementStates,
      mcuPins,
      avometerReadout,
      serialLogs: logs,
      isShortCircuit,
      detectedBaudRate: mcuResult?.detectedBaudRate,
      lcdText: mcuResult?.lcdText,
      lcdLine1: mcuResult?.lcdLine1,
      lcdLine2: mcuResult?.lcdLine2,
      servoAngle: mcuResult?.servoAngle,
      buzzerActive: mcuResult?.buzzerActive,
      buzzerFrequency: mcuResult?.buzzerFrequency,
      motorSpeed: mcuResult?.motorSpeed,
      relayActive: mcuResult?.relayActive
    };
  }

  /**
   * Microcontroller Virtual Interpreter & Pin State Synchronizer
   * Evaluates Arduino C++ / Python scripts, resolves variables, and executes loop timing & sensor reactions.
   */
  private static simulateMicrocontroller(params: {
    mcuComp: any;
    userCode: string;
    sensorKnobs: any;
    simulationTick: number;
    powerPins: Map<string, number>;
    gndPins: Set<string>;
    mcuPins: Record<string, McuPinState>;
    logs: Array<{ timestamp: string; level: any; message: string }>;
    components?: any[];
    wires?: any[];
  }): {
    detectedBaudRate: number;
    lcdText: string;
    lcdLine1: string;
    lcdLine2: string;
    servoAngle: number;
    buzzerActive: boolean;
    buzzerFrequency: number;
    motorSpeed: number;
    relayActive: boolean;
    mcuDrivenVoltages: Map<string, number>;
  } {
    const { mcuComp, userCode, sensorKnobs, simulationTick, powerPins, gndPins, mcuPins, logs, components = [], wires = [] } = params;

    // 1. Initialize all standard digital and analog pin registers
    const pinNames = ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11', '12', '13', 'A0', 'A1', 'A2', 'A3', 'A4', 'A5'];
    pinNames.forEach(p => {
      mcuPins[p] = {
        pinNumber: p,
        mode: 'OUTPUT',
        digitalValue: 0,
        analogValue: 0,
        pwmValue: 0
      };
    });

    // 1.5 Synchronize Connected Interactive Sensors to MCU Pins
    let hasActiveSensorTrigger = false;
    wires.forEach(w => {
      const isFromMcu = w.fromComponentId === mcuComp.id;
      const isToMcu = w.toComponentId === mcuComp.id;
      if (!isFromMcu && !isToMcu) return;

      const sensorCompId = isFromMcu ? w.toComponentId : w.fromComponentId;
      const sensorPinId = isFromMcu ? w.toPinId : w.fromPinId;
      const mcuPinId = isFromMcu ? w.fromPinId : w.toPinId;

      const sensorComp = components.find(c => c.id === sensorCompId);
      if (!sensorComp) return;

      const sensorCtrl = sensorComp.properties?.sensorControl || sensorComp.properties?.behavior?.sensorControl;
      if (sensorCtrl && sensorCtrl.enabled) {
        const targetPin = sensorCtrl.signalMapping?.targetPinId || 'pin-out';
        const isTargetPinMatch = sensorPinId.toLowerCase() === targetPin.toLowerCase() ||
          sensorPinId.toLowerCase().includes('out') ||
          sensorPinId.toLowerCase().includes('sig') ||
          sensorPinId.toLowerCase().includes('dat') ||
          sensorPinId.toLowerCase().includes('a0');

        if (isTargetPinMatch) {
          const outputs = calculateSensorSignalOutputs(sensorCtrl, sensorComp.properties?.sensorValue);
          const cleanMcuPin = mcuPinId.replace(/^d/, '').toUpperCase();

          if (mcuPins[cleanMcuPin]) {
            mcuPins[cleanMcuPin].analogValue = outputs.adcValue;
            mcuPins[cleanMcuPin].digitalValue = outputs.digitalValue;
          }

          if (outputs.digitalValue === 1 || outputs.outputVoltage > 2.5) {
            hasActiveSensorTrigger = true;
          }

          if (simulationTick % 8 === 0) {
            logs.push({
              timestamp: new Date().toLocaleTimeString(),
              level: 'read',
              message: `[Sensor Live Sync] ${sensorComp.properties?.name || sensorComp.name || sensorComp.defId} (${sensorCtrl.label}): ${outputs.displayValue} -> Pin ${cleanMcuPin} (${outputs.outputVoltage.toFixed(2)}V, ADC: ${outputs.adcValue})`
            });
          }
        }
      }
    });

    // 1.8 DS18B20 1-Wire Bus Pull-Up Resistor Diagnostic Check
    const ds18Comp = components.find(c => c.defId === 'ds18b20-probe' || c.defId === 'ds18b20');
    if (ds18Comp) {
      // Check if data pin is wired to MCU
      const dataWires = wires.filter(w => 
        (w.fromComponentId === ds18Comp.id && (w.fromPinId === 'data' || w.fromPinId === 'yellow')) ||
        (w.toComponentId === ds18Comp.id && (w.toPinId === 'data' || w.toPinId === 'yellow'))
      );
      const isDataWired = dataWires.length > 0;
      
      // Check if pull-up resistor is present (connected to data line and 5V power)
      const hasResistorOnData = wires.some(w => {
        const touchesData = (w.fromComponentId === ds18Comp.id && (w.fromPinId === 'data' || w.fromPinId === 'yellow')) ||
                            (w.toComponentId === ds18Comp.id && (w.toPinId === 'data' || w.toPinId === 'yellow'));
        if (!touchesData) return false;
        const otherId = w.fromComponentId === ds18Comp.id ? w.toComponentId : w.fromComponentId;
        const otherComp = components.find(c => c.id === otherId);
        return otherComp && (otherComp.defId === 'resistor-220' || otherComp.defId === 'resistor-10k');
      });

      if (!isDataWired && simulationTick % 12 === 0) {
        logs.push({
          timestamp: new Date().toLocaleTimeString(),
          level: 'warn',
          message: '[1-Wire Notice] DS18B20 Yellow DATA pin is disconnected. Connect to Arduino digital pin (e.g. D2).'
        });
      } else if (!hasResistorOnData && simulationTick % 12 === 0) {
        logs.push({
          timestamp: new Date().toLocaleTimeString(),
          level: 'read',
          message: '[1-Wire Standard] DS18B20 protocol requires a 4.7kΩ pull-up resistor between Yellow DATA and +5V VCC.'
        });
      }
    }

    const code = userCode || '';
    const cleanCode = code.toLowerCase();

    // 2. Extract sensor readings directly from placed components on canvas and their adjustable properties
    const ultrasonicComp = components.find(c => c.defId === 'hc-sr04' || c.category === 'sensors' || c.defId.includes('ultrasonic'));
    const distance = ultrasonicComp 
      ? (ultrasonicComp.properties?.sensorValue ?? ultrasonicComp.properties?.distanceCm ?? ultrasonicComp.properties?.thresholdCm ?? 25) 
      : (sensorKnobs?.distanceCm ?? 25);

    const ldrComp = components.find(c => c.defId === 'ldr-module' || c.defId === 'ldr' || c.defId.includes('light'));
    const light = ldrComp 
      ? (ldrComp.properties?.sensorValue ?? ldrComp.properties?.lightLux ?? ldrComp.properties?.lightLevel ?? 500) 
      : (sensorKnobs?.lightLux ?? 500);

    const dhtComp = components.find(c => c.defId === 'dht11-sensor' || c.defId === 'dht11');
    const dhtHumidity = dhtComp 
      ? (dhtComp.properties?.humidity ?? dhtComp.properties?.humidityPercent ?? 55) 
      : (sensorKnobs?.humidity ?? 55);

    const tempComp = components.find(c => c.defId === 'ds18b20-probe' || c.defId === 'ds18b20' || c.defId === 'dht11-sensor' || c.defId === 'dht11' || c.defId === 'temperature-sensor');
    const temp = tempComp 
      ? (tempComp.properties?.sensorValue ?? tempComp.properties?.tempCelsius ?? tempComp.properties?.temp ?? 24) 
      : (sensorKnobs?.tempCelsius ?? 24);

    // 2.0 DHT11 & LED Pin Connection & Protocol Validation
    const isUsingDhtCode = cleanCode.includes('dht.h') || cleanCode.includes('dht dht') || cleanCode.includes('dht.begin');
    const dhtPinMatch = code.match(/#define\s+DHTPIN\s+([a-zA-Z0-9_]+)/i) ||
                        code.match(/DHT\s+[a-zA-Z0-9_]+\s*\(\s*([a-zA-Z0-9_]+)/i);
    let configuredDhtPin: string | null = null;
    if (dhtPinMatch) {
      configuredDhtPin = dhtPinMatch[1].replace(/^D/i, '').trim();
    }

    const ledPinMatch = code.match(/(?:const\s+)?(?:int|byte|uint8_t)\s+ledPin\s*=\s*([0-9]+)/i) ||
                        code.match(/#define\s+LED_?PIN\s+([0-9]+)/i);
    let configuredLedPin: number | null = null;
    if (ledPinMatch) {
      configuredLedPin = parseInt(ledPinMatch[1], 10);
    }

    let isDhtPinWired = false;
    if (dhtComp && configuredDhtPin) {
      isDhtPinWired = wires.some(w => {
        const touchesDht = (w.fromComponentId === dhtComp.id && (w.fromPinId === 'data' || w.fromPinId === 'pin-out' || w.fromPinId === 'out' || w.fromPinId === 'sig')) ||
                           (w.toComponentId === dhtComp.id && (w.toPinId === 'data' || w.toPinId === 'pin-out' || w.toPinId === 'out' || w.toPinId === 'sig'));
        if (!touchesDht) return false;
        const otherCompId = w.fromComponentId === dhtComp.id ? w.toComponentId : w.fromComponentId;
        const otherPinId = (w.fromComponentId === dhtComp.id ? w.toPinId : w.fromPinId).toLowerCase();
        return otherCompId === mcuComp.id && (otherPinId === `d${configuredDhtPin}` || otherPinId === configuredDhtPin || otherPinId === `pin-${configuredDhtPin}`);
      });
    }

    const dhtReadFailed = isUsingDhtCode && (!dhtComp || (configuredDhtPin !== null && !isDhtPinWired));

    if (isUsingDhtCode && simulationTick % 10 === 0) {
      if (ds18Comp && !dhtComp) {
        logs.push({
          timestamp: new Date().toLocaleTimeString(),
          level: 'warn',
          message: '[Protocol Mismatch] Sketch uses #include <DHT.h> for DHT11, but canvas has a DS18B20 1-Wire probe! DHT.h cannot communicate with DS18B20.'
        });
      } else if (!dhtComp) {
        logs.push({
          timestamp: new Date().toLocaleTimeString(),
          level: 'warn',
          message: '[DHT Notice] No DHT11 sensor found on canvas. Reading returns NaN (Failed to read from DHT sensor).'
        });
      } else if (configuredDhtPin && !isDhtPinWired) {
        logs.push({
          timestamp: new Date().toLocaleTimeString(),
          level: 'warn',
          message: `[DHT Pin Mismatch] DHTPIN is set to Pin ${configuredDhtPin}, but DHT11 DATA pin is not wired to Arduino D${configuredDhtPin}.`
        });
      }

      if (configuredLedPin !== null) {
        const isLedOnConfiguredPin = wires.some(w => {
          const touchesMcuPin = (w.fromComponentId === mcuComp.id && (w.fromPinId === `d${configuredLedPin}` || w.fromPinId === String(configuredLedPin))) ||
                                (w.toComponentId === mcuComp.id && (w.toPinId === `d${configuredLedPin}` || w.toPinId === String(configuredLedPin)));
          return touchesMcuPin;
        });
        if (!isLedOnConfiguredPin && simulationTick % 12 === 0) {
          logs.push({
            timestamp: new Date().toLocaleTimeString(),
            level: 'read',
            message: `[Wiring Tip] Sketch drives Pin ${configuredLedPin} (ledPin), but canvas LED is wired to Pin 13. Wire LED to Pin ${configuredLedPin} or set 'const int ledPin = 13;' in code.`
          });
        }
      }
    }

    const potComp = components.find(c => c.defId === 'potentiometer' || c.defId === 'pot');
    const potVal = potComp
      ? (potComp.properties?.sensorValue ?? potComp.properties?.currentValue ?? potComp.properties?.potentiometerVal ?? 512)
      : (sensorKnobs?.potentiometerVal ?? 512);

    const pirComp = components.find(c => c.defId === 'pir-sensor' || c.defId === 'pir');
    const motionDetected = pirComp
      ? (typeof pirComp.properties?.sensorValue === 'number' ? pirComp.properties?.sensorValue >= 50 : Boolean(pirComp.properties?.sensorValue ?? pirComp.properties?.motionDetected))
      : false;

    const btnComp = components.find(c => c.defId === 'push-button' || c.defId === 'button');
    const buttonPressed = btnComp
      ? (typeof btnComp.properties?.sensorValue === 'number' ? btnComp.properties?.sensorValue >= 50 : Boolean(btnComp.properties?.sensorValue ?? btnComp.properties?.isPressed ?? btnComp.properties?.buttonPressed))
      : Boolean(sensorKnobs?.buttonPressed);

    // Detect sketch configured baud rate
    const baudMatch = code.match(/Serial\.begin\s*\(\s*([0-9]+)\s*\)/i);
    const detectedBaudRate = baudMatch ? parseInt(baudMatch[1], 10) : 9600;

    // 2.1 Run setup() Serial prints on initial simulation start or when code edits change
    if (simulationTick === 0 || lastExecutedSetupCode !== code) {
      lastExecutedSetupCode = code;
      const setupMatch = code.match(/void\s+setup\s*\([^)]*\)\s*\{([\s\S]*?)\n\}/i);
      if (setupMatch) {
        const setupBody = setupMatch[1];
        const setupPrintRegex = /Serial\.println\s*\(\s*["']([^"']*)["']\s*\)/gi;
        let pMatch;
        while ((pMatch = setupPrintRegex.exec(setupBody)) !== null) {
          const setupMsg = pMatch[1];
          serialBridge.writeFromMcu(setupMsg);
          logs.push({
            timestamp: new Date().toLocaleTimeString(),
            level: 'info',
            message: `Serial: ${setupMsg}`
          });
        }
      }
    }

    // 2.2 Process incoming serial commands typed by user in Virtual Serial Monitor input bar
    while (serialBridge.hasAvailableInput()) {
      const rawInput = serialBridge.consumeNextInput();
      if (!rawInput) break;
      const trimmed = rawInput.trim();
      const upper = trimmed.toUpperCase();

      if (trimmed === '1' || upper === 'HIGH' || upper === 'ON') {
        lastSerialCommandLedState = true;
        serialBridge.writeFromMcu(`[MCU RX] Command '1' processed: Pin 13 (LED) driven HIGH`);
        logs.push({
          timestamp: new Date().toLocaleTimeString(),
          level: 'read',
          message: `[Serial] RX '1' -> Digital Pin 13 set to HIGH`
        });
      } else if (trimmed === '0' || upper === 'LOW' || upper === 'OFF') {
        lastSerialCommandLedState = false;
        serialBridge.writeFromMcu(`[MCU RX] Command '0' processed: Pin 13 (LED) driven LOW`);
        logs.push({
          timestamp: new Date().toLocaleTimeString(),
          level: 'read',
          message: `[Serial] RX '0' -> Digital Pin 13 set to LOW`
        });
      } else if (!isNaN(Number(trimmed)) && trimmed.length > 0) {
        const numericVal = Number(trimmed);
        lastSerialServoAngle = Math.min(180, Math.max(0, numericVal));
        serialBridge.writeFromMcu(`[MCU RX] Serial.parseInt(): Parsed ${numericVal} -> Target angle/level applied`);
        logs.push({
          timestamp: new Date().toLocaleTimeString(),
          level: 'read',
          message: `[Serial] RX numeric value: ${numericVal}`
        });
      } else if (upper === 'STATUS') {
        serialBridge.writeFromMcu(`[MCU] Status Telemetry: Dist=${distance}cm | Light=${light}lux | Temp=${temp}°C | LED=${lastSerialCommandLedState !== false ? 'READY' : 'OFF'}`);
      } else if (upper === 'HELP') {
        serialBridge.writeFromMcu(`[MCU Commands] '1' = LED ON | '0' = LED OFF | '0-180' = Servo Angle | 'STATUS' = Telemetry | 'RESET' = Defaults`);
      } else if (upper === 'RESET') {
        lastSerialCommandLedState = null;
        lastSerialServoAngle = null;
        serialBridge.writeFromMcu(`[MCU] Soft Reset: Default sketch loop restored.`);
      } else {
        serialBridge.writeFromMcu(`[MCU RX] Serial.readString() -> "${trimmed}"`);
      }
    }

    // 3. Build Symbol Table (Variable Mappings & Defaults)
    const varMap: Record<string, number> = {
      '13': 13, '12': 12, '11': 11, '10': 10, '9': 9, '8': 8,
      '7': 7, '6': 6, '5': 5, '4': 4, '3': 3, '2': 2, '1': 1, '0': 0,
      'a0': 14, 'a1': 15, 'a2': 16, 'a3': 17, 'a4': 18, 'a5': 19,
      'high': 1, 'low': 0, 'true': 1, 'false': 0,
      'led_builtin': 13, 'ledbuiltin': 13,
      'led_pin': 13, 'ledpin': 13, 'led': 13,
      'trig_pin': 9, 'trigpin': 9, 'trig': 9,
      'echo_pin': 10, 'echopin': 10, 'echo': 10,
      'buzzer_pin': 8, 'buzzerpin': 8, 'buzzer': 8,
      'servo_pin': 9, 'servopin': 9,
      'fan_pin': 5, 'fanpin': 5,
      'relay_pin': 7, 'relaypin': 7,
      'ldr_pin': 14, 'ldrpin': 14,
      'temp_pin': 2, 'temppin': 2,
      'distance': distance, 'dist': distance,
      'light': light, 'lux': light, 'ldrvalue': light, 'ldr_val': light,
      'temp': dhtReadFailed ? NaN : temp,
      'currenttemp': dhtReadFailed ? NaN : temp,
      'temperature': dhtReadFailed ? NaN : temp,
      'tempc': dhtReadFailed ? NaN : temp,
      'temp_c': dhtReadFailed ? NaN : temp,
      'temperaturec': dhtReadFailed ? NaN : temp,
      'celsius': dhtReadFailed ? NaN : temp,
      'humidity': dhtReadFailed ? NaN : dhtHumidity,
      'hum': dhtReadFailed ? NaN : dhtHumidity,
      'potval': potVal, 'pot_val': potVal, 'pot': potVal, 'potentiometer': potVal,
      'threshold': 15, 'distance_threshold': 15, 'lux_threshold': 400, 'temp_limit': 32,
      'buttonstate': buttonPressed ? 1 : 0, 'button': buttonPressed ? 1 : 0,
      'motion': motionDetected ? 1 : 0, 'pir': motionDetected ? 1 : 0, 'motiondetected': motionDetected ? 1 : 0
    };

    // Parse integer, float, and typed variable declarations
    const declRegex = /(?:const\s+)?(?:int|byte|uint8_t|short|float|double|long)\s+([a-zA-Z0-9_]+)\s*=\s*([^;]+);/gi;
    let dMatch;
    while ((dMatch = declRegex.exec(code)) !== null) {
      const vName = dMatch[1].toLowerCase();
      const valExpr = dMatch[2].trim().toLowerCase();
      if (valExpr.includes('readhumidity') || vName.includes('humidity') || vName.includes('hum')) {
        varMap[vName] = dhtReadFailed ? NaN : dhtHumidity;
      } else if (valExpr.includes('gettemp') || valExpr.includes('readtemp') || valExpr.includes('sensors.') || valExpr.includes('dht.')) {
        varMap[vName] = dhtReadFailed ? NaN : temp;
      } else {
        const parsed = parseFloat(valExpr);
        if (!isNaN(parsed)) {
          // If the variable represents temperature and a temperature probe exists on canvas, prioritize live sensor value
          if ((vName === 'temp' || vName === 'currenttemp' || vName === 'tempc') && tempComp && tempComp.properties?.sensorValue !== undefined) {
            varMap[vName] = dhtReadFailed ? NaN : temp;
          } else {
            varMap[vName] = parsed;
          }
        } else if (varMap[valExpr] !== undefined) {
          varMap[vName] = varMap[valExpr];
        }
      }
    }

    // Parse dynamic assignments in loop: tempC = dht.readTemperature(); or humidity = dht.readHumidity();
    const assignRegex = /([a-zA-Z0-9_]+)\s*=\s*([^;]+);/gi;
    let aMatch;
    while ((aMatch = assignRegex.exec(code)) !== null) {
      const aName = aMatch[1].toLowerCase();
      const aExpr = aMatch[2].trim().toLowerCase();
      if (aExpr.includes('readhumidity') || aName.includes('humidity') || aName.includes('hum')) {
        varMap[aName] = dhtReadFailed ? NaN : dhtHumidity;
      } else if (aExpr.includes('gettemp') || aExpr.includes('readtemp') || aExpr.includes('sensors.') || aExpr.includes('dht.')) {
        varMap[aName] = dhtReadFailed ? NaN : temp;
      }
    }

    // Parse #define constants
    const defRegex = /#define\s+([a-zA-Z0-9_]+)\s+([0-9A-Za-z_.\-]+)/gi;
    let defM;
    while ((defM = defRegex.exec(code)) !== null) {
      const vName = defM[1].toLowerCase();
      const valStr = defM[2].toLowerCase();
      const parsed = parseFloat(valStr);
      if (!isNaN(parsed)) {
        varMap[vName] = parsed;
      } else if (varMap[valStr] !== undefined) {
        varMap[vName] = varMap[valStr];
      }
    }

    // 4. Expression & Condition Evaluator
    const resolveNumber = (expr: string): number => {
      const t = expr.trim().toLowerCase();
      if (!isNaN(Number(t))) return Number(t);
      if (varMap[t] !== undefined) return varMap[t];
      if (t.includes('pulsein')) return Math.round(distance * 58.2);
      if (t.includes('gettempc') || t.includes('readtemperature')) return dhtReadFailed ? NaN : temp;
      if (t.includes('readhumidity')) return dhtReadFailed ? NaN : dhtHumidity;
      if (t.includes('analogread')) {
        if (t.includes('pot') || t.includes('a1') || t.includes('15')) return potVal;
        return Math.round((light / 1000) * 1023);
      }
      if (t.includes('digitalread')) {
        if (t.includes('pir') || t.includes('motion')) return motionDetected ? 1 : 0;
        if (t.includes('btn') || t.includes('button')) return buttonPressed ? 1 : 0;
        return buttonPressed ? 1 : 0;
      }
      try {
        const sanitized = t.replace(/[a-zA-Z_][a-zA-Z0-9_]*/g, (m) => {
          return varMap[m.toLowerCase()] !== undefined ? String(varMap[m.toLowerCase()]) : '0';
        });
        // eslint-disable-next-line no-eval
        const res = Function(`"use strict"; return (${sanitized});`)();
        if (typeof res === 'number' && !isNaN(res)) return res;
      } catch {
        // ignore fallback
      }
      return 0;
    };

    const evalCondition = (condStr: string): boolean => {
      const clean = condStr.trim();
      if (clean.includes('&&')) {
        return clean.split('&&').every(part => evalCondition(part));
      }
      if (clean.includes('||')) {
        return clean.split('||').some(part => evalCondition(part));
      }

      // Check isnan(var) and !isnan(var)
      const isnanMatch = clean.match(/^(!)?\s*isnan\s*\(\s*([a-zA-Z0-9_]+)\s*\)$/i);
      if (isnanMatch) {
        const isNegated = Boolean(isnanMatch[1]);
        const vKey = isnanMatch[2].toLowerCase();
        const val = varMap[vKey];
        const isValNan = val === undefined || Number.isNaN(val);
        return isNegated ? !isValNan : isValNan;
      }

      const opMatch = clean.match(/^(.+?)(<=|>=|==|!=|<|>)(.+)$/);
      if (opMatch) {
        const left = resolveNumber(opMatch[1].trim());
        const op = opMatch[2];
        const right = resolveNumber(opMatch[3].trim());
        if (Number.isNaN(left) || Number.isNaN(right)) return false;
        if (op === '<') return left < right;
        if (op === '<=') return left <= right;
        if (op === '>') return left > right;
        if (op === '>=') return left >= right;
        if (op === '==') return Math.abs(left - right) < 0.001;
        if (op === '!=') return Math.abs(left - right) >= 0.001;
      }

      return resolveNumber(clean) > 0;
    };

    // 5. Hardware Actuator State Tracking
    const currentTimeMs = Date.now();
    let pin13State: 0 | 1 = 0;
    let pin8State: 0 | 1 = 0;
    let pin9Pwm = 0;
    let servoAngle = 90;
    let buzzerActive = false;
    let buzzerFrequency = 1000;
    let motorSpeed = 0;
    let relayActive = false;

    // 16x2 LCD Character Display Buffer
    let lcdLine1 = '';
    let lcdLine2 = '';
    let lcdRow = 0;
    let lcdCol = 0;
    let hasExplicitLcdPrint = false;

    const writeLcdAt = (row: number, col: number, text: string) => {
      hasExplicitLcdPrint = true;
      if (row === 0) {
        const current = lcdLine1.padEnd(16, ' ');
        lcdLine1 = (current.slice(0, col) + text + current.slice(col + text.length)).slice(0, 16);
      } else {
        const current = lcdLine2.padEnd(16, ' ');
        lcdLine2 = (current.slice(0, col) + text + current.slice(col + text.length)).slice(0, 16);
      }
    };

    let currentSerialLine = '';

    const evalPrintArg = (arg: string): string => {
      const trimmed = arg.trim();
      const strMatch = trimmed.match(/^(?:F\s*\(\s*)?["']([^"']*)["']\s*\)?$/i);
      if (strMatch) return strMatch[1];
      if (!isNaN(Number(trimmed))) return String(Number(trimmed));
      const parts = trimmed.split(',').map(p => p.trim());
      const varKey = parts[0].toLowerCase();
      if (varKey.includes('gettemp') || varKey.includes('readtemp') || varKey === 'tempc') {
        const val = varMap['tempc'] ?? temp;
        return Number.isNaN(val) ? 'nan' : val.toFixed(1);
      }
      if (varKey.includes('readhumidity') || varKey === 'humidity') {
        const val = varMap['humidity'] ?? dhtHumidity;
        return Number.isNaN(val) ? 'nan' : val.toFixed(1);
      }
      if (varMap[varKey] !== undefined) {
        const val = varMap[varKey];
        if (Number.isNaN(val)) return 'nan';
        if (parts.length > 1 && !isNaN(Number(parts[1]))) {
          return val.toFixed(Number(parts[1]));
        }
        return String(val);
      }
      return trimmed;
    };

    // 6. Statement Executor
    const executeStatement = (stmt: string) => {
      const s = stmt.trim();
      if (!s || s.startsWith('//') || s.startsWith('/*')) return;

      // 6.1 lcd.setCursor(col, row)
      const curMatch = s.match(/lcd\.setCursor\s*\(\s*([^,]+)\s*,\s*([^)]+)\s*\)/i);
      if (curMatch) {
        lcdCol = Math.max(0, Math.min(15, resolveNumber(curMatch[1])));
        lcdRow = Math.max(0, Math.min(1, resolveNumber(curMatch[2])));
        hasExplicitLcdPrint = true;
        return;
      }

      // 6.2 lcd.print(...) or lcd.println(...)
      const lcdPrintMatch = s.match(/lcd\.(?:print|println)\s*\(\s*([^)]*)\s*\)/i);
      if (lcdPrintMatch) {
        const text = evalPrintArg(lcdPrintMatch[1]);
        writeLcdAt(lcdRow, lcdCol, text);
        lcdCol = Math.min(16, lcdCol + text.length);
        return;
      }

      // 6.3 lcd.clear()
      if (/lcd\.clear\s*\(\s*\)/i.test(s)) {
        lcdLine1 = '';
        lcdLine2 = '';
        lcdRow = 0;
        lcdCol = 0;
        hasExplicitLcdPrint = true;
        return;
      }

      // 6.4 digitalWrite(pin, val)
      const dwMatch = s.match(/digitalWrite\s*\(\s*([^,]+)\s*,\s*([^)]+)\s*\)/i);
      if (dwMatch) {
        const pinVal = dwMatch[1].trim().toLowerCase();
        const stateVal = dwMatch[2].trim().toUpperCase();
        const pinNum = varMap[pinVal] ?? parseInt(pinVal, 10);
        const isHigh = stateVal === 'HIGH' || stateVal === '1' || stateVal === 'TRUE';
        if (!isNaN(pinNum) && pinNum >= 0 && pinNum <= 19) {
          const pKey = String(pinNum);
          if (mcuPins[pKey]) mcuPins[pKey].digitalValue = isHigh ? 1 : 0;
          if (pinNum === 13) pin13State = isHigh ? 1 : 0;
          if (pinNum === 8) {
            pin8State = isHigh ? 1 : 0;
            const hasBuzzer = components.some(c => c.defId === 'piezo-buzzer' || c.defId === 'buzzer');
            if (hasBuzzer) buzzerActive = isHigh;
          }
          if (pinNum === 7) relayActive = isHigh;
          if (pinNum === 5) motorSpeed = isHigh ? 100 : 0;
        }
        return;
      }

      // 6.5 analogWrite(pin, val)
      const awMatch = s.match(/analogWrite\s*\(\s*([^,]+)\s*,\s*([^)]+)\s*\)/i);
      if (awMatch) {
        const pinVal = awMatch[1].trim().toLowerCase();
        const pinNum = varMap[pinVal] ?? parseInt(pinVal, 10);
        const pwmVal = resolveNumber(awMatch[2]);
        if (!isNaN(pinNum) && pinNum >= 0 && pinNum <= 19) {
          const pKey = String(pinNum);
          if (mcuPins[pKey]) mcuPins[pKey].pwmValue = Math.min(255, Math.max(0, pwmVal));
          if (pinNum === 9) pin9Pwm = pwmVal;
          if (pinNum === 5) motorSpeed = Math.round((pwmVal / 255) * 100);
        }
        return;
      }

      // 6.6 tone(pin, freq) / noTone(pin)
      const toneMatch = s.match(/tone\s*\(\s*([^,]+)(?:,\s*([^)]+))?\s*\)/i);
      if (toneMatch) {
        const pinVal = toneMatch[1].trim().toLowerCase();
        const pinNum = varMap[pinVal] ?? parseInt(pinVal, 10);
        const freq = toneMatch[2] ? resolveNumber(toneMatch[2]) : 1000;
        buzzerActive = true;
        buzzerFrequency = freq;
        pin8State = 1;
        if (!isNaN(pinNum)) {
          const pKey = String(pinNum);
          if (mcuPins[pKey]) mcuPins[pKey].digitalValue = 1;
        }
        return;
      }

      const noToneMatch = s.match(/noTone\s*\(\s*([^)]+)\s*\)/i);
      if (noToneMatch) {
        const pinVal = noToneMatch[1].trim().toLowerCase();
        const pinNum = varMap[pinVal] ?? parseInt(pinVal, 10);
        buzzerActive = false;
        pin8State = 0;
        if (!isNaN(pinNum)) {
          const pKey = String(pinNum);
          if (mcuPins[pKey]) mcuPins[pKey].digitalValue = 0;
        }
        return;
      }

      // 6.7 servo.write(angle)
      const servoMatch = s.match(/(?:[a-zA-Z0-9_]+)\.write\s*\(\s*([^)]+)\s*\)/i);
      if (servoMatch) {
        const angle = Math.min(180, Math.max(0, resolveNumber(servoMatch[1])));
        servoAngle = angle;
        pin9Pwm = Math.round((angle / 180) * 255);
        if (mcuPins['9']) mcuPins['9'].pwmValue = pin9Pwm;
        return;
      }

      // 6.8 Serial.print / Serial.println (with line buffer aggregation)
      const serMatch = s.match(/Serial\.(print|println)\s*\(\s*([^)]*)\s*\)/i);
      if (serMatch) {
        const isPrintln = serMatch[1].toLowerCase() === 'println';
        const msg = evalPrintArg(serMatch[2]);
        currentSerialLine += msg;
        if (isPrintln) {
          if (simulationTick % 6 === 0) {
            serialBridge.writeFromMcu(currentSerialLine);
            logs.push({
              timestamp: new Date().toLocaleTimeString(),
              level: 'read',
              message: `Serial: ${currentSerialLine}`
            });
          }
          currentSerialLine = '';
        }
      }
    };

    // 7. Extract & Evaluate loop()
    let loopCode = code;
    const loopBodyMatch = code.match(/void\s+loop\s*\([^)]*\)\s*\{([\s\S]*)\}/i);
    if (loopBodyMatch) {
      loopCode = loopBodyMatch[1];
    }

    // Check for servo sweep loop: for (pos = 0; pos <= 180; pos += ...)
    const hasServoSweep = cleanCode.includes('pos <= 180') || (cleanCode.includes('for (') && cleanCode.includes('servo'));
    if (hasServoSweep) {
      const cycleMs = 3000;
      const progress = (currentTimeMs % cycleMs) / cycleMs;
      const angle = progress <= 0.5 ? progress * 2 * 180 : (1 - progress) * 2 * 180;
      servoAngle = Math.round(angle);
      pin9Pwm = Math.round((servoAngle / 180) * 255);
      if (mcuPins['9']) mcuPins['9'].pwmValue = pin9Pwm;
    }

    // Check for standard Blink loop
    const delayMatches = [...code.matchAll(/delay\s*\(\s*([0-9]+)\s*\)/gi)].map(m => parseInt(m[1], 10));
    const delayOnMs = delayMatches[0] || 1000;
    const delayOffMs = delayMatches[1] || delayOnMs;
    const blinkCycleMs = Math.max(200, delayOnMs + delayOffMs);
    const hasBlinkCode = cleanCode.includes('blink') || (cleanCode.includes('digitalwrite') && !cleanCode.includes('if '));

    if (hasBlinkCode && delayMatches.length >= 2) {
      const isHighPhase = (currentTimeMs % blinkCycleMs) < delayOnMs;
      pin13State = isHighPhase ? 1 : 0;
      if (simulationTick % 8 === 0) {
        const msg = `Digital Pin 13 -> ${pin13State ? 'HIGH (LED ON)' : 'LOW (LED OFF)'} [${delayOnMs}ms]`;
        serialBridge.writeFromMcu(msg);
        logs.push({
          timestamp: new Date().toLocaleTimeString(),
          level: 'pin',
          message: `Simulation: Logs: ${msg}`
        });
      }
    }

    // Sequentially execute statements and if/else blocks in program order
    let loopStopped = false;
    
    // Parse if/else blocks and standalone statements
    const ifElseRegex = /if\s*\(([^)]+)\)\s*\{([^}]*)\}(?:\s*else\s*\{([^}]*)\})?/gi;
    let ifMatch;
    let lastIfIndex = 0;
    while (!loopStopped && (ifMatch = ifElseRegex.exec(loopCode)) !== null) {
      // Execute any non-if statements prior to this if block
      const beforeCode = loopCode.slice(lastIfIndex, ifMatch.index);
      const stmtsBefore = beforeCode.split(';').map(x => x.trim()).filter(Boolean);
      for (const st of stmtsBefore) {
        if (st.toLowerCase() === 'return' || st.toLowerCase().startsWith('return ')) {
          loopStopped = true;
          break;
        }
        executeStatement(st);
      }
      if (loopStopped) break;

      const cond = ifMatch[1];
      const thenBlock = ifMatch[2];
      const elseBlock = ifMatch[3];

      const isMet = evalCondition(cond);
      const activeBlock = isMet ? thenBlock : elseBlock;
      if (activeBlock) {
        const stmts = activeBlock.split(';').map(x => x.trim()).filter(Boolean);
        for (const st of stmts) {
          if (st.toLowerCase() === 'return' || st.toLowerCase().startsWith('return ')) {
            loopStopped = true;
            break;
          }
          executeStatement(st);
        }
      }
      lastIfIndex = ifMatch.index + ifMatch[0].length;
    }

    // Execute any remaining statements after the last if block
    if (!loopStopped && lastIfIndex < loopCode.length) {
      const remainingCode = loopCode.slice(lastIfIndex);
      const stmtsAfter = remainingCode.split(';').map(x => x.trim()).filter(Boolean);
      for (const st of stmtsAfter) {
        if (st.toLowerCase() === 'return' || st.toLowerCase().startsWith('return ')) {
          loopStopped = true;
          break;
        }
        executeStatement(st);
      }
    }

    // Flush any pending serial line
    if (currentSerialLine && simulationTick % 6 === 0) {
      serialBridge.writeFromMcu(currentSerialLine);
      logs.push({
        timestamp: new Date().toLocaleTimeString(),
        level: 'read',
        message: `Serial: ${currentSerialLine}`
      });
      currentSerialLine = '';
    }

    // 8. Apply User Manual Overrides from Virtual Serial Monitor
    if (lastSerialCommandLedState !== null) {
      pin13State = lastSerialCommandLedState ? 1 : 0;
    }
    if (lastSerialServoAngle !== null) {
      servoAngle = lastSerialServoAngle;
      pin9Pwm = Math.min(255, Math.max(0, Math.round((lastSerialServoAngle / 180) * 255)));
    }

    // 9. Intelligent LCD Screen Display Engine
    if (!hasExplicitLcdPrint) {
      const hasUltrasonic = components.some(c => c.defId === 'hc-sr04') || cleanCode.includes('distance') || cleanCode.includes('radar');
      const hasTemp = components.some(c => c.defId === 'ds18b20' || c.defId === 'dht11') || cleanCode.includes('temp');
      const hasLdr = components.some(c => c.defId === 'ldr-module') || cleanCode.includes('ldr');

      if (hasUltrasonic) {
        lcdLine1 = `Dist: ${distance} cm`;
        lcdLine2 = distance <= 15 ? '!RADAR ALERT!' : 'PATH: CLEAR';
      } else if (hasTemp) {
        lcdLine1 = `Temp: ${temp.toFixed(1)} C`;
        lcdLine2 = temp > 32 ? 'FAN: ACTIVE' : 'STATUS: NORMAL';
      } else if (hasLdr) {
        lcdLine1 = `Light: ${light} lux`;
        lcdLine2 = light < 400 ? 'NIGHT LAMP: ON' : 'DAYLIGHT: OFF';
      } else {
        lcdLine1 = 'STEAM LAB UNO';
        lcdLine2 = pin13State === 1 ? 'Pin 13: [HIGH]' : 'Pin 13: [LOW]';
      }
    }

    const lcdText = (lcdLine1.trim() + (lcdLine2.trim() ? '\n' + lcdLine2.trim() : '')).trim();

    // 10. Apply pin states to MCU registers and propagate to electrical power/ground nets
    mcuPins['13'].digitalValue = pin13State;
    if (components.some(c => c.defId === 'piezo-buzzer' || c.defId === 'buzzer')) {
      mcuPins['8'].digitalValue = buzzerActive ? 1 : pin8State;
    }
    mcuPins['9'].pwmValue = pin9Pwm;

    // Propagate all microcontroller pin states to mcuDrivenVoltages (isolated from raw power supply short-circuit checks)
    const mcuDrivenVoltages = new Map<string, number>();
    Object.keys(mcuPins).forEach(pKey => {
      const pinState = mcuPins[pKey];
      const isAnalog = pKey.toUpperCase().startsWith('A');
      const cleanKey = pKey.replace(/^a/i, '').toLowerCase();

      if (pinState.digitalValue === 1 || pinState.pwmValue > 0) {
        const voltage = pinState.pwmValue > 0 ? (pinState.pwmValue / 255) * 5.0 : 5.0;
        mcuDrivenVoltages.set(`${mcuComp.id}:d${cleanKey}`, voltage);
        mcuDrivenVoltages.set(`${mcuComp.id}:${cleanKey}`, voltage);
        mcuDrivenVoltages.set(`${mcuComp.id}:pin-${cleanKey}`, voltage);
        if (isAnalog) {
          mcuDrivenVoltages.set(`${mcuComp.id}:a${cleanKey}`, voltage);
          mcuDrivenVoltages.set(`${mcuComp.id}:pin-a${cleanKey}`, voltage);
        }
      } else {
        gndPins.add(`${mcuComp.id}:d${cleanKey}`);
        gndPins.add(`${mcuComp.id}:${cleanKey}`);
        gndPins.add(`${mcuComp.id}:pin-${cleanKey}`);
        if (isAnalog) {
          gndPins.add(`${mcuComp.id}:a${cleanKey}`);
          gndPins.add(`${mcuComp.id}:pin-a${cleanKey}`);
        }
      }
    });

    return {
      detectedBaudRate,
      lcdText,
      lcdLine1,
      lcdLine2,
      servoAngle,
      buzzerActive,
      buzzerFrequency,
      motorSpeed,
      relayActive,
      mcuDrivenVoltages
    };
  }

  /**
   * Virtual Avometer (Multimeter / DMM) calculation engine
   */
  private static calculateAvometerMeasurement(params: {
    components: any[];
    wires: any[];
    getNodeVoltage: (compId: string, pinId: string) => number;
    elementStates: Record<string, CircuitElementState>;
    arePinsConnected: (c1: string, p1: string, c2: string, p2: string) => boolean;
    avometerConfig?: {
      mode: 'voltmeter' | 'ammeter' | 'ohmmeter';
      range?: string;
      redProbe: AvometerProbeConnection;
      blackProbe: AvometerProbeConnection;
    };
    isShortCircuit: boolean;
  }): AvometerMeasurement {
    const { components, getNodeVoltage, elementStates, avometerConfig, isShortCircuit } = params;

    const avoComp = components.find(c => c.defId === 'avometer-dmm');
    const mode = avoComp?.properties?.mode || avometerConfig?.mode || 'voltmeter';
    const range = avoComp?.properties?.range || avometerConfig?.range || 'auto';

    const redProbe = avometerConfig?.redProbe;
    const blackProbe = avometerConfig?.blackProbe;

    const redConnected = Boolean(redProbe?.isAttached && redProbe?.targetCompId);
    const blackConnected = Boolean(blackProbe?.isAttached && blackProbe?.targetCompId);

    // Default open-circuit readout
    if (!redConnected || !blackConnected) {
      return {
        mode,
        range,
        value: 0.0,
        displayString: mode === 'voltmeter' ? '0.00 V' : mode === 'ammeter' ? '0.00 mA' : 'O.L MΩ',
        unit: mode === 'voltmeter' ? 'V' : mode === 'ammeter' ? 'mA' : 'Ω',
        isOverload: mode === 'ohmmeter',
        isReversedPolarity: false,
        probeStatus: { redConnected, blackConnected }
      };
    }

    // 1. VOLTMETER MODE: Measures potential difference between two probe points (Parallel)
    if (mode === 'voltmeter') {
      const vRed = getNodeVoltage(redProbe!.targetCompId!, redProbe!.targetPinId || 'pos');
      const vBlack = getNodeVoltage(blackProbe!.targetCompId!, blackProbe!.targetPinId || 'neg');

      const deltaV = vRed - vBlack;
      const absV = Math.abs(deltaV);
      const isReversedPolarity = deltaV < -0.01;

      let displayString: string;
      let unit = 'V';

      if (absV < 0.005) {
        displayString = '0.00 V';
      } else if (absV < 1.0) {
        displayString = `${(deltaV * 1000).toFixed(1)} mV`;
        unit = 'mV';
      } else {
        displayString = `${deltaV >= 0 ? '+' : ''}${deltaV.toFixed(2)} V`;
      }

      return {
        mode: 'voltmeter',
        range,
        value: deltaV,
        displayString,
        unit,
        isOverload: absV > 600.0,
        isReversedPolarity,
        probeStatus: { redConnected: true, blackConnected: true }
      };
    }

    // 2. AMMETER MODE: Measures electric current in series branch
    if (mode === 'ammeter') {
      const targetId = redProbe!.targetCompId || blackProbe!.targetCompId!;
      const elemState = elementStates[targetId];
      const branchCurrent = elemState ? elemState.currentAmps : 0.0;

      let displayString: string;
      let unit = 'mA';

      if (branchCurrent < 0.0001) {
        displayString = '0.00 mA';
      } else if (branchCurrent < 1.0) {
        displayString = `${(branchCurrent * 1000).toFixed(1)} mA`;
        unit = 'mA';
      } else {
        displayString = `${branchCurrent.toFixed(3)} A`;
        unit = 'A';
      }

      return {
        mode: 'ammeter',
        range,
        value: branchCurrent,
        displayString,
        unit,
        isOverload: isShortCircuit || branchCurrent > 10.0,
        isReversedPolarity: false,
        probeStatus: { redConnected: true, blackConnected: true }
      };
    }

    // 3. OHMMETER MODE: Measures resistance (Ω) across two terminals
    const targetComp = components.find(c => c.id === redProbe!.targetCompId);
    let measuredResistance = 0;
    let isOl = false;

    if (targetComp) {
      if (targetComp.defId === 'resistor-220') {
        measuredResistance = 220.0;
      } else if (targetComp.defId === 'resistor-10k') {
        measuredResistance = 10000.0;
      } else if (targetComp.defId === 'potentiometer') {
        measuredResistance = 5000.0;
      } else if (targetComp.defId === 'led-5mm') {
        measuredResistance = 1800.0; // Diode test resistance
      } else {
        isOl = true;
      }
    } else {
      isOl = true;
    }

    let displayString = isOl ? 'O.L' : (measuredResistance >= 1000 ? `${(measuredResistance / 1000).toFixed(2)} kΩ` : `${measuredResistance.toFixed(1)} Ω`);
    let unit = measuredResistance >= 1000 ? 'kΩ' : 'Ω';

    return {
      mode: 'ohmmeter',
      range,
      value: measuredResistance,
      displayString,
      unit,
      isOverload: isOl,
      isReversedPolarity: false,
      probeStatus: { redConnected: true, blackConnected: true }
    };
  }
}
