/**
 * STEAM Lab simulation engine — one consistent model:
 *
 *   Arduino runtime (interpreter)  <-- pins are electrical elements -->
 *   MNA DC solver (nets, voltages, branch currents)
 *   Component models (behavioral, conditioned on actual wiring)
 *
 * Code writes drive the nets; code reads sample the nets. A component that
 * is not wired (or not powered) does not respond, and disconnecting a wire
 * changes the result — exactly the lesson the builder is meant to teach.
 */

import { solveMna } from './mna.ts';
import type { MnaResistor, MnaVoltageSource } from './mna.ts';
import { ArduinoRuntime, SketchError } from './arduino.ts';
import type { ArduinoHost } from './arduino.ts';

export interface CircuitNode {
  id: string;
  compId: string;
  pinId: string;
  voltage: number;
  netId: number;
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
  voltageDrop: number;
  currentAmps: number;
  powerWatts: number;
  isPowered: boolean;
  isBurnedOut: boolean;
  burnoutReason?: string;
  operatingRatio: number;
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
  range: string;
  value: number;
  displayString: string;
  unit: string;
  isOverload: boolean;
  isReversedPolarity: boolean;
  probeStatus: { redConnected: boolean; blackConnected: boolean };
}

export interface McuPinState {
  pinNumber: number | string;
  mode: 'INPUT' | 'OUTPUT' | 'INPUT_PULLUP';
  digitalValue: 0 | 1;
  analogValue: number;
  pwmValue: number;
  netId?: number;
  voltage?: number;
}

export interface WireState {
  wireId: string;
  voltage: number;
  /** Estimated current through the wire (max branch current touching its net). */
  currentAmps: number;
  netId: number;
}

export interface CircuitSimulationResult {
  nets: ElectricalNet[];
  elementStates: Record<string, CircuitElementState>;
  mcuPins: Record<string, McuPinState>;
  wireStates: Record<string, WireState>;
  avometerReadout: AvometerMeasurement;
  serialLogs: { timestamp: string; level: 'info' | 'read' | 'pin' | 'warn' | 'error'; message: string }[];
  warnings: string[];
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
  virtualTimeMs: number;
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
  /** Virtual milliseconds to advance this call (default 150, the UI interval). */
  stepMs?: number;
  avometerConfig?: {
    mode: 'voltmeter' | 'ammeter' | 'ohmmeter';
    range?: string;
    redProbe: AvometerProbeConnection;
    blackProbe: AvometerProbeConnection;
  };
}

type Comp = SimulationEnvironmentInput['components'][number];

/* ------------------------------ pin maps ------------------------------ */

const UNO_DIGITAL: Record<string, number> = {
  d0: 0, d1: 1, d2: 2, d3: 3, d4: 4, d5: 5, d6: 6, d7: 7, d8: 8, d9: 9,
  d10: 10, d11: 11, d12: 12, d13: 13,
};
const UNO_ANALOG: Record<string, number> = { a0: 14, a1: 15, a2: 16, a3: 17, a4: 18, a5: 19 };
const ESP32_PINS: Record<string, number> = { d2: 2, d4: 4, d21: 21, d22: 22 };

function mcuPinNumber(defId: string, pinId: string): number | null {
  if (defId === 'arduino-uno') {
    if (pinId in UNO_DIGITAL) return UNO_DIGITAL[pinId];
    if (pinId in UNO_ANALOG) return UNO_ANALOG[pinId];
    return null;
  }
  if (defId === 'esp32-devkit') return pinId in ESP32_PINS ? ESP32_PINS[pinId] : null;
  return null;
}

function mcuPinIdForNumber(defId: string, pin: number): string | null {
  if (defId === 'arduino-uno') {
    if (pin >= 0 && pin <= 13) return `d${pin}`;
    if (pin >= 14 && pin <= 19) return `a${pin - 14}`;
    return null;
  }
  if (defId === 'esp32-devkit') {
    const id = `d${pin}`;
    return id in ESP32_PINS ? id : null;
  }
  return null;
}

const isMcu = (defId: string) => defId === 'arduino-uno' || defId === 'esp32-devkit';
const mcuLogicVoltage = (defId: string) => (defId === 'esp32-devkit' ? 3.3 : 5);

/* --------------------------- session state ---------------------------- */

interface PinRuntime {
  mode: 'INPUT' | 'OUTPUT' | 'INPUT_PULLUP';
  outputValue: 0 | 1;
  pwmValue: number; // -1 = not PWM
}

interface Session {
  codeKey: string;
  runtime: ArduinoRuntime | null;
  runtimeErrorReported: boolean;
  clockMs: number;
  lastTick: number;
  pins: Map<string, PinRuntime>; // `${mcuCompId}:${pinNumber}`
  servoCommandByPin: Map<number, number>;
  servoAngleByComp: Map<string, number>;
  motorSpeedByComp: Map<string, number>; // -1..1 signed ratio
  toneByPin: Map<number, { freq: number; untilMs: number }>;
  trigHighSeen: Set<string>; // hc-sr04 comp ids whose trig went HIGH
  trigReady: Set<string>; // trig completed a HIGH->LOW pulse
  pirHoldUntilByComp: Map<string, number>; // PIR comp id -> virtual ms OUT stays HIGH
  lcdLines: [string, string];
  lcdCursor: [number, number];
  lcdInitialized: boolean;
  baudRate?: number;
  serialLineBuffer: string;
  logs: CircuitSimulationResult['serialLogs'];
}

let session: Session | null = null;

function freshSession(codeKey: string): Session {
  return {
    codeKey,
    runtime: null,
    runtimeErrorReported: false,
    clockMs: 0,
    lastTick: -1,
    pins: new Map(),
    servoCommandByPin: new Map(),
    servoAngleByComp: new Map(),
    motorSpeedByComp: new Map(),
    toneByPin: new Map(),
    trigHighSeen: new Set(),
    trigReady: new Set(),
    pirHoldUntilByComp: new Map(),
    lcdLines: ['', ''],
    lcdCursor: [0, 0],
    lcdInitialized: false,
    serialLineBuffer: '',
    logs: [],
  };
}

/** Test hook: forget all simulation state. */
export function resetSimulationSession(): void {
  session = null;
}

/* ------------------------------ utilities ----------------------------- */

class DisjointSet {
  private parent = new Map<string, string>();
  find(item: string): string {
    if (!this.parent.has(item)) {
      this.parent.set(item, item);
      return item;
    }
    const root = this.parent.get(item)!;
    if (root === item) return item;
    const actual = this.find(root);
    this.parent.set(item, actual);
    return actual;
  }
  union(a: string, b: string): void {
    const ra = this.find(a);
    const rb = this.find(b);
    if (ra !== rb) this.parent.set(ra, rb);
  }
}

function parseResistance(value: any, fallback: number): number {
  if (typeof value === 'number' && value > 0) return value;
  if (typeof value === 'string') {
    const match = value.match(/([\d.]+)\s*(k|M|Ω|ohm)?/i);
    if (match) {
      let ohms = parseFloat(match[1]);
      if (/k/i.test(match[2] || '')) ohms *= 1000;
      if (/M/.test(match[2] || '')) ohms *= 1_000_000;
      if (ohms > 0) return ohms;
    }
  }
  return fallback;
}

function parseVoltage(value: any, fallback: number): number {
  if (typeof value === 'number') return value;
  if (typeof value === 'string') {
    const match = value.match(/([\d.]+)/);
    if (match) return parseFloat(match[1]);
  }
  return fallback;
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/* ------------------------------- engine ------------------------------- */

interface SolvedCircuit {
  netIndexByNode: Map<string, number>; // nodeKey -> net index (0-based, reference separate)
  referenceRoot: string;
  netVoltage: (nodeKey: string) => number;
  nets: ElectricalNet[];
  elementStates: Record<string, CircuitElementState>;
  wireStates: Record<string, WireState>;
  mcuPins: Record<string, McuPinState>;
  warnings: string[];
  isShortCircuit: boolean;
  /** net root for a component pin */
  rootOf: (compId: string, pinId: string) => string;
  powered: (comp: Comp, vccPin: string, gndPin: string, minV?: number) => boolean;
  servoAngle?: number;
  buzzerActive: boolean;
  buzzerFrequency: number;
  motorSpeed: number;
  relayActive: boolean;
  lcdLine1?: string;
  lcdLine2?: string;
  avometerReadout: AvometerMeasurement;
}

export class CircuitPhysicsEngine {
  public static solve(env: SimulationEnvironmentInput): CircuitSimulationResult {
    const code = env.userCode || '';
    const codeKey = code;
    if (!session || session.codeKey !== codeKey || env.simulationTick === 0) {
      session = freshSession(codeKey);
    }
    const s = session;
    s.logs = [];
    const stepMs = env.stepMs ?? 150;

    // The circuit is re-solved lazily whenever code reads a pin after writes.
    let solved: SolvedCircuit | null = null;
    let dirty = true;
    const ensureSolved = (): SolvedCircuit => {
      if (!solved || dirty) {
        solved = solveCircuit(env, s, stepMs);
        dirty = false;
      }
      return solved;
    };

    const primaryMcu = env.components.find((c) => isMcu(c.defId));
    const logicV = primaryMcu ? mcuLogicVoltage(primaryMcu.defId) : 5;

    const pinRuntime = (pin: number): PinRuntime => {
      const key = `${primaryMcu?.id ?? 'mcu'}:${pin}`;
      let rt = s.pins.get(key);
      if (!rt) {
        rt = { mode: 'INPUT', outputValue: 0, pwmValue: -1 };
        s.pins.set(key, rt);
      }
      return rt;
    };

    const pinNetVoltage = (pin: number): number | null => {
      if (!primaryMcu) return null;
      const pinId = mcuPinIdForNumber(primaryMcu.defId, pin);
      if (!pinId) return null;
      return ensureSolved().netVoltage(`${primaryMcu.id}:${pinId}`);
    };

    const findSensorOnPin = (defId: string, signalPinId: string, pin: number): Comp | null => {
      if (!primaryMcu) return null;
      const mcuPinId = mcuPinIdForNumber(primaryMcu.defId, pin);
      if (!mcuPinId) return null;
      const circuit = ensureSolved();
      const pinRoot = circuit.rootOf(primaryMcu.id, mcuPinId);
      for (const comp of env.components) {
        if (comp.defId !== defId) continue;
        if (circuit.rootOf(comp.id, signalPinId) === pinRoot) return comp;
      }
      return null;
    };

    const host: ArduinoHost = {
      pinMode(pin, mode) {
        const rt = pinRuntime(pin);
        rt.mode = mode === 1 ? 'OUTPUT' : mode === 2 ? 'INPUT_PULLUP' : 'INPUT';
        if (rt.mode !== 'OUTPUT') rt.pwmValue = -1;
        dirty = true;
      },
      digitalWrite(pin, value) {
        const rt = pinRuntime(pin);
        rt.outputValue = value ? 1 : 0;
        rt.pwmValue = -1;
        // INPUT_PULLUP pins: writing HIGH enables the pull-up (real Arduino).
        dirty = true;
        // Track HC-SR04 trigger pulses on the actual wire.
        if (primaryMcu) {
          const circuit = ensureSolved();
          const mcuPinId = mcuPinIdForNumber(primaryMcu.defId, pin);
          if (mcuPinId) {
            const root = circuit.rootOf(primaryMcu.id, mcuPinId);
            for (const comp of env.components) {
              if (comp.defId !== 'hc-sr04') continue;
              if (circuit.rootOf(comp.id, 'trig') !== root) continue;
              if (value) s.trigHighSeen.add(comp.id);
              else if (s.trigHighSeen.has(comp.id)) {
                s.trigHighSeen.delete(comp.id);
                s.trigReady.add(comp.id);
              }
            }
          }
        }
      },
      digitalRead(pin) {
        const rt = pinRuntime(pin);
        if (rt.mode === 'OUTPUT') return rt.outputValue;
        const voltage = pinNetVoltage(pin);
        if (voltage === null) return 0;
        return voltage > logicV * 0.5 ? 1 : 0;
      },
      analogWrite(pin, value) {
        const rt = pinRuntime(pin);
        rt.mode = 'OUTPUT';
        rt.pwmValue = clamp(Math.round(value), 0, 255);
        rt.outputValue = rt.pwmValue > 127 ? 1 : 0;
        dirty = true;
      },
      analogRead(pin) {
        // Arduino: analogRead(0..5) means A0..A5 on Uno.
        const analogPin = primaryMcu?.defId === 'arduino-uno' && pin >= 0 && pin <= 5 ? pin + 14 : pin;
        const voltage = pinNetVoltage(analogPin);
        if (voltage === null) return 0;
        const adcMax = primaryMcu?.defId === 'esp32-devkit' ? 4095 : 1023;
        return Math.round(clamp(voltage / logicV, 0, 1) * adcMax);
      },
      pulseIn(pin, value, _timeoutUs) {
        if (!value) return 0;
        const sensor = findSensorOnPin('hc-sr04', 'echo', pin);
        if (!sensor) return 0;
        const circuit = ensureSolved();
        if (!circuit.powered(sensor, 'vcc', 'gnd', 3)) return 0;
        if (!s.trigReady.has(sensor.id)) return 0;
        s.trigReady.delete(sensor.id);
        const distance = Number(sensor.properties?.sensorValue ?? env.sensorKnobs.distanceCm);
        if (!Number.isFinite(distance) || distance <= 0) return 0;
        return Math.round(clamp(distance, 2, 400) * 58.2);
      },
      tone(pin, freq, durationMs) {
        // tone(pin, freq, duration): stops by itself after duration.
        s.toneByPin.set(pin, { freq, untilMs: durationMs && durationMs > 0 ? s.clockMs + durationMs : Infinity });
        const rt = pinRuntime(pin);
        rt.mode = 'OUTPUT';
        rt.outputValue = freq > 0 ? 1 : 0;
        dirty = true;
      },
      noTone(pin) {
        s.toneByPin.delete(pin);
        pinRuntime(pin).outputValue = 0;
        dirty = true;
      },
      serialBegin(baud) {
        s.baudRate = baud;
      },
      serialPrint(text, newline) {
        s.serialLineBuffer += text;
        if (newline) {
          const message = s.serialLineBuffer;
          s.serialLineBuffer = '';
          if (message.trim().length > 0 && s.logs.length < 40) {
            s.logs.push({ timestamp: new Date().toLocaleTimeString(), level: 'info', message });
          }
        }
      },
      serialAvailable() {
        return 0;
      },
      interruptPinLevel(pin) {
        if (!primaryMcu) return null;
        const pinId = mcuPinIdForNumber(primaryMcu.defId, pin);
        if (!pinId) return null;
        // Nothing wired to this MCU pin: no net can drive it, no interrupt.
        const wired = env.wires.some((w) =>
          (w.fromComponentId === primaryMcu.id && w.fromPinId === pinId) ||
          (w.toComponentId === primaryMcu.id && w.toPinId === pinId));
        if (!wired) return null;
        const voltage = pinNetVoltage(pin);
        if (voltage === null) return null;
        return voltage > logicV * 0.5 ? 1 : 0;
      },
      nowMs() {
        return s.clockMs;
      },
      servoAttach(pin) {
        if (!s.servoCommandByPin.has(pin)) s.servoCommandByPin.set(pin, 90);
        pinRuntime(pin).mode = 'OUTPUT';
        dirty = true;
      },
      servoWrite(pin, angle) {
        s.servoCommandByPin.set(pin, clamp(angle, 0, 180));
        dirty = true;
      },
      servoWriteMicroseconds(pin, us) {
        s.servoCommandByPin.set(pin, clamp((us - 544) / (2400 - 544) * 180, 0, 180));
        dirty = true;
      },
      servoDetach(pin) {
        s.servoCommandByPin.delete(pin);
        dirty = true;
      },
      dhtRead(pin, kind) {
        const sensor = findSensorOnPin('dht11-sensor', 'data', pin);
        if (!sensor) return NaN;
        if (!ensureSolved().powered(sensor, 'vcc', 'gnd', 3)) return NaN;
        if (kind === 'temperature') {
          return Number(sensor.properties?.sensorValue ?? env.sensorKnobs.tempCelsius);
        }
        // Humidity is its own independent control (properties.humidity,
        // the DHT11 widget's second slider) — never derived from temperature.
        const humidity = Number(sensor.properties?.humidity ?? 55);
        return Number.isFinite(humidity) ? clamp(humidity, 0, 100) : 55;
      },
      ds18b20Read(pin) {
        const sensor = findSensorOnPin('ds18b20-probe', 'data', pin);
        if (!sensor) return -127;
        if (!ensureSolved().powered(sensor, 'vcc', 'gnd', 3)) return -127;
        return Number(sensor.properties?.sensorValue ?? env.sensorKnobs.tempCelsius);
      },
      lcdInit(_address, _cols, _rows) {
        s.lcdInitialized = true;
      },
      lcdPrint(text) {
        const [col, row] = s.lcdCursor;
        const line = s.lcdLines[row] || '';
        const padded = line.padEnd(col, ' ');
        s.lcdLines[row] = (padded.slice(0, col) + text + padded.slice(col + text.length)).slice(0, 16);
        s.lcdCursor = [Math.min(16, col + text.length), row];
        dirty = true;
      },
      lcdSetCursor(col, row) {
        s.lcdCursor = [clamp(col, 0, 15), clamp(row, 0, 1)];
      },
      lcdClear() {
        s.lcdLines = ['', ''];
        s.lcdCursor = [0, 0];
        dirty = true;
      },
    };

    // Run / advance the sketch.
    if (code.trim().length > 0 && primaryMcu) {
      if (!s.runtime && !s.runtimeErrorReported) {
        try {
          s.runtime = new ArduinoRuntime(code, host);
          if (!s.runtime.hasSetupAndLoop) {
            s.logs.push({
              timestamp: new Date().toLocaleTimeString(),
              level: 'warn',
              message: 'Sketch has no setup()/loop() — nothing to run.',
            });
          }
        } catch (e) {
          const err = e instanceof SketchError ? e : new SketchError(String(e));
          s.logs.push({
            timestamp: new Date().toLocaleTimeString(),
            level: 'error',
            message: `Compile error${err.line ? ` (line ${err.line})` : ''}: ${err.message}`,
          });
          s.runtime = null;
          s.runtimeErrorReported = true;
        }
      }
      if (s.runtime) {
        // The sketch must see the current components/wires/knobs, not the
        // snapshot from when it was first created (live slider changes).
        s.runtime.setHost(host);
        // Interrupts sample the real wired nets: before the slice, so an
        // edge that arrived while loop() was suspended in delay() fires
        // now; after it, so edges the sketch itself drove (and the attach
        // baseline from setup()) are captured in the same tick.
        s.runtime.pollInterrupts(s.clockMs);
        s.runtime.advance(s.clockMs + stepMs);
        s.runtime.pollInterrupts(s.clockMs);
        if (s.runtime.error && !s.runtimeErrorReported) {
          s.runtimeErrorReported = true;
          const err = s.runtime.error;
          s.logs.push({
            timestamp: new Date().toLocaleTimeString(),
            level: 'error',
            message: `Runtime error${err.line ? ` (line ${err.line})` : ''}: ${err.message}`,
          });
        }
      }
    }
    s.clockMs += stepMs;
    s.lastTick = env.simulationTick;
    dirty = true;
    const circuit = ensureSolved();

    return {
      nets: circuit.nets,
      elementStates: circuit.elementStates,
      mcuPins: circuit.mcuPins,
      wireStates: circuit.wireStates,
      avometerReadout: circuit.avometerReadout,
      serialLogs: s.logs,
      warnings: circuit.warnings,
      isShortCircuit: circuit.isShortCircuit,
      detectedBaudRate: s.baudRate,
      lcdText: circuit.lcdLine1 !== undefined
        ? [circuit.lcdLine1, circuit.lcdLine2].filter(Boolean).join('\n')
        : undefined,
      lcdLine1: circuit.lcdLine1,
      lcdLine2: circuit.lcdLine2,
      servoAngle: circuit.servoAngle,
      buzzerActive: circuit.buzzerActive,
      buzzerFrequency: circuit.buzzerFrequency,
      motorSpeed: circuit.motorSpeed,
      relayActive: circuit.relayActive,
      virtualTimeMs: s.clockMs,
    };
  }
}

/* --------------------------- circuit solving -------------------------- */

function buttonPressed(p: Record<string, any>, env: SimulationEnvironmentInput): boolean {
  if (p.isPressed === true) return true;
  if (p.sensorValue !== undefined) {
    const v = Number(p.sensorValue);
    return v === 1 || v >= 50; // UI slider is 0-100%, legacy toggle is 1
  }
  return env.sensorKnobs.buttonPressed;
}
/**
 * HC-SR501 PIR model. The board is configured manually, like the real
 * trim pots: detection range (SENS, 3-7 m) and hold time (TIME).
 * OUT triggers HIGH only when a moving person is INSIDE the detection
 * area (distance <= range); outside the range it never triggers.
 * After motion stops, OUT stays HIGH for the hold time, then falls.
 * Legacy projects (sensorValue as 0-100% motion intensity, no
 * motionActive) keep working: >=50% means moving, person at 3 m.
 */
interface PirState {
  motion: boolean;
  personDistanceM: number;
  detectionRangeM: number;
  holdSeconds: number;
  inRange: boolean;
  triggered: boolean; // motion inside the area right now
}
function pirState(p: Record<string, any>): PirState {
  const legacy = p.motionActive === undefined && p.detectionRangeM === undefined;
  const raw = Number(p.sensorValue ?? 3);
  const motion = p.motionActive === true || p.motionDetected === true ||
    (legacy && (raw === 1 || raw >= 50));
  const personDistanceM = legacy ? 3 : clamp(Number.isFinite(raw) ? raw : 3, 0, 10);
  const rangeRaw = Number(p.detectionRangeM ?? 5);
  const detectionRangeM = clamp(Number.isFinite(rangeRaw) ? rangeRaw : 5, 3, 7);
  const holdRaw = Number(p.holdSeconds ?? p.delaySeconds ?? 3);
  const holdSeconds = clamp(Number.isFinite(holdRaw) ? holdRaw : 3, 0, 300);
  const inRange = personDistanceM <= detectionRangeM;
  return { motion, personDistanceM, detectionRangeM, holdSeconds, inRange, triggered: motion && inRange };
}
/** OUT level for this solve: trigger (re)arms the hold timer. */
function pirOutputHigh(compId: string, p: Record<string, any>, powered: boolean, powerKnown: boolean, s: Session): boolean {
  // First stamp iteration has no previous solve to judge power from;
  // assume powered there (the next iteration corrects it) so the hold
  // timer is not wiped by an unknown, only by a real power loss.
  if (powerKnown && !powered) { s.pirHoldUntilByComp.delete(compId); return false; }
  const st = pirState(p);
  if (st.triggered) s.pirHoldUntilByComp.set(compId, s.clockMs + st.holdSeconds * 1000);
  return st.triggered || s.clockMs < (s.pirHoldUntilByComp.get(compId) ?? 0);
}
function solveCircuit(env: SimulationEnvironmentInput, s: Session, stepMs: number): SolvedCircuit {
  const warnings: string[] = [];
  const ds = new DisjointSet();
  const nodeKey = (compId: string, pinId: string) => `${compId}:${pinId}`;

  // Internal ties: breadboard rails/rows, push-button contact pairs.
  for (const comp of env.components) {
    if (comp.defId === 'breadboard-half') {
      ds.union(nodeKey(comp.id, 'rail-top-pos'), nodeKey(comp.id, 'rail-bot-pos'));
      ds.union(nodeKey(comp.id, 'rail-top-neg'), nodeKey(comp.id, 'rail-bot-neg'));
      // row-a and row-e are separate tie rows (centre gap of the breadboard)
    } else if (comp.defId === 'push-button') {
      ds.union(nodeKey(comp.id, 'pin-1a'), nodeKey(comp.id, 'pin-1b'));
      ds.union(nodeKey(comp.id, 'pin-2a'), nodeKey(comp.id, 'pin-2b'));
    } else if (isMcu(comp.defId)) {
      const gndPins = comp.defId === 'arduino-uno' ? ['gnd-top', 'gnd-1', 'gnd-2'] : ['gnd-l', 'gnd-r'];
      for (let i = 1; i < gndPins.length; i++) {
        ds.union(nodeKey(comp.id, gndPins[0]), nodeKey(comp.id, gndPins[i]));
      }
    }
  }
  for (const wire of env.wires) {
    ds.union(nodeKey(wire.fromComponentId, wire.fromPinId), nodeKey(wire.toComponentId, wire.toPinId));
  }

  const rootOf = (compId: string, pinId: string) => ds.find(nodeKey(compId, pinId));

  // Reference (ground) root: prefer an MCU GND, else a battery/USB negative.
  let referenceRoot: string | null = null;
  for (const comp of env.components) {
    if (isMcu(comp.defId)) {
      referenceRoot = rootOf(comp.id, comp.defId === 'arduino-uno' ? 'gnd-1' : 'gnd-l');
      break;
    }
  }
  if (!referenceRoot) {
    for (const comp of env.components) {
      if (comp.defId === 'battery-9v' || comp.defId === 'usb-power-5v') {
        referenceRoot = rootOf(comp.id, comp.defId === 'battery-9v' ? 'neg' : 'gnd');
        break;
      }
    }
  }

  // Collect every pin node that exists (from wires + known component pins).
  const allNodeKeys = new Set<string>();
  for (const wire of env.wires) {
    allNodeKeys.add(nodeKey(wire.fromComponentId, wire.fromPinId));
    allNodeKeys.add(nodeKey(wire.toComponentId, wire.toPinId));
  }
  const roots = new Map<string, string[]>(); // root -> nodeKeys
  for (const key of allNodeKeys) {
    const root = ds.find(key);
    if (!roots.has(root)) roots.set(root, []);
    roots.get(root)!.push(key);
  }
  if (!referenceRoot) {
    // No ground anywhere: pick the first root as reference so voltages are relative.
    referenceRoot = roots.keys().next().value ?? 'none';
  }

  const netIndexByRoot = new Map<string, number>();
  let nextIndex = 0;
  for (const root of roots.keys()) {
    if (root === referenceRoot) continue;
    netIndexByRoot.set(root, nextIndex++);
  }
  const nodeOf = (compId: string, pinId: string): number => {
    const root = rootOf(compId, pinId);
    if (root === referenceRoot) return -1;
    let idx = netIndexByRoot.get(root);
    if (idx === undefined) {
      idx = nextIndex++;
      netIndexByRoot.set(root, idx);
      if (!roots.has(root)) roots.set(root, [nodeKey(compId, pinId)]);
    }
    return idx;
  };

  // Element stamps. LEDs are nonlinear: iterate with a piecewise model.
  interface Stamp {
    resistors: MnaResistor[];
    sources: MnaVoltageSource[];
  }
  const ledOn = new Map<string, boolean>();
  let result = { nodeVoltages: [] as number[], branchCurrents: {} as Record<string, number>, ok: true };
  let stamps: Stamp = { resistors: [], sources: [] };
  let stampIteration = 0; // 0 = no previous solve yet (power unknown)

  const buildStamps = (): Stamp => {
    const resistors: MnaResistor[] = [];
    const sources: MnaVoltageSource[] = [];
    const R = (id: string, aComp: string, aPin: string, bComp: string, bPin: string, ohms: number) => {
      resistors.push({ id, a: nodeOf(aComp, aPin), b: nodeOf(bComp, bPin), ohms });
    };
    const V = (id: string, plusComp: string, plusPin: string, minusComp: string, minusPin: string, volts: number) => {
      sources.push({ id, plus: nodeOf(plusComp, plusPin), minus: nodeOf(minusComp, minusPin), volts });
    };
    // Thevenin source: ideal source behind a series resistor via an internal node.
    let internalCount = 0;
    const thevenin = (id: string, compId: string, pinId: string, refComp: string, refPin: string, volts: number, seriesOhms: number) => {
      const internalRoot = `__internal_${id}_${internalCount++}`;
      if (!netIndexByRoot.has(internalRoot)) netIndexByRoot.set(internalRoot, nextIndex++);
      const internalNode = netIndexByRoot.get(internalRoot)!;
      sources.push({ id: `${id}:src`, plus: internalNode, minus: nodeOf(refComp, refPin), volts });
      resistors.push({ id, a: internalNode, b: nodeOf(compId, pinId), ohms: seriesOhms });
    };

    for (const comp of env.components) {
      const p = comp.properties || {};
      switch (comp.defId) {
        case 'arduino-uno': {
          // USB-powered board: 5V and 3.3V rails relative to its GND.
          thevenin(`${comp.id}:5v`, comp.id, '5v', comp.id, 'gnd-1', 5, 0.5);
          thevenin(`${comp.id}:3v3`, comp.id, '3v3', comp.id, 'gnd-1', 3.3, 1);
          stampMcuPins(comp, s, thevenin, R);
          break;
        }
        case 'esp32-devkit': {
          thevenin(`${comp.id}:3v3`, comp.id, '3v3', comp.id, 'gnd-l', 3.3, 0.5);
          stampMcuPins(comp, s, thevenin, R);
          break;
        }
        case 'battery-9v': {
          const volts = parseVoltage(p.voltage, 9);
          thevenin(`${comp.id}:bat`, comp.id, 'pos', comp.id, 'neg', volts, 1.5);
          break;
        }
        case 'usb-power-5v': {
          thevenin(`${comp.id}:usb`, comp.id, 'vcc', comp.id, 'gnd', parseVoltage(p.voltage, 5), 0.3);
          break;
        }
        case 'regulator-5v': {
          // Output depends on input voltage; approximated from the previous
          // iteration's solved input voltage (starts regulated).
          const vin = voltageBetween(result, netIndexByRoot, referenceRoot, rootOf(comp.id, 'in'), rootOf(comp.id, 'gnd'));
          const vout = vin >= 6.5 ? 5 : Math.max(0, vin - 2);
          thevenin(`${comp.id}:reg`, comp.id, 'out', comp.id, 'gnd', vout, 0.5);
          R(`${comp.id}:load`, comp.id, 'in', comp.id, 'gnd', 100000);
          break;
        }
        case 'resistor-220':
        case 'resistor-10k': {
          const ohms = parseResistance(p.resistance, comp.defId === 'resistor-220' ? 220 : 10000);
          R(comp.id, comp.id, 'pin-a', comp.id, 'pin-b', ohms);
          break;
        }
        case 'led-5mm': {
          const vf = ledForwardVoltage(String(p.color || 'Red'));
          if (ledOn.get(comp.id)) {
            // On: Vf source in series with dynamic resistance.
            const internalRoot = `__led_${comp.id}`;
            if (!netIndexByRoot.has(internalRoot)) netIndexByRoot.set(internalRoot, nextIndex++);
            const internalNode = netIndexByRoot.get(internalRoot)!;
            sources.push({ id: `${comp.id}:vf`, plus: nodeOf(comp.id, 'anode'), minus: internalNode, volts: vf });
            resistors.push({ id: comp.id, a: internalNode, b: nodeOf(comp.id, 'cathode'), ohms: 8 });
          } else {
            R(comp.id, comp.id, 'anode', comp.id, 'cathode', 1e7);
          }
          break;
        }
        case 'push-button': {
          const pressed = buttonPressed(p, env);
          if (pressed) R(comp.id, comp.id, 'pin-1a', comp.id, 'pin-2a', 0.1);
          break;
        }
        case 'potentiometer': {
          const total = parseResistance(p.resistance, 10000);
          const raw = Number(p.sensorValue ?? p.currentValue ?? env.sensorKnobs.potentiometerVal);
          const fraction = clamp(raw > 1 ? raw / 1023 : raw, 0.001, 0.999);
          R(`${comp.id}:upper`, comp.id, 'vcc', comp.id, 'wiper', total * (1 - fraction));
          R(`${comp.id}:lower`, comp.id, 'wiper', comp.id, 'gnd', total * fraction);
          break;
        }
        case 'ldr-module': {
          // Real divider: VCC - LDR - AO - 10k - GND. Dark => AO falls.
          const lux = Number(p.sensorValue ?? env.sensorKnobs.lightLux);
          const ldrOhms = clamp(10000 * Math.pow(500 / (Math.max(lux, 0) + 1), 0.8), 200, 2_000_000);
          R(`${comp.id}:ldr`, comp.id, 'vcc', comp.id, 'ao', ldrOhms);
          R(`${comp.id}:pulldown`, comp.id, 'ao', comp.id, 'gnd', 10000);
          break;
        }
        case 'hc-sr04': {
          R(`${comp.id}:load`, comp.id, 'vcc', comp.id, 'gnd', 10000);
          R(`${comp.id}:trig-in`, comp.id, 'trig', comp.id, 'gnd', 100000);
          // Echo idles LOW (pull-down); pulseIn timing is handled by the host.
          R(`${comp.id}:echo`, comp.id, 'echo', comp.id, 'gnd', 10000);
          break;
        }
        case 'dht11-sensor':
        case 'ds18b20-probe': {
          R(`${comp.id}:load`, comp.id, 'vcc', comp.id, 'gnd', 20000);
          // Module pull-up on the data line (weak, to its own VCC).
          R(`${comp.id}:data-pullup`, comp.id, 'data', comp.id, 'vcc', 4700);
          break;
        }
        case 'pir-sensor': {
          R(`${comp.id}:load`, comp.id, 'vcc', comp.id, 'gnd', 20000);
          const poweredPrev = voltageBetween(result, netIndexByRoot, referenceRoot, rootOf(comp.id, 'vcc'), rootOf(comp.id, 'gnd')) > 3;
          if (pirOutputHigh(comp.id, p, poweredPrev, stampIteration > 0, s)) {
            thevenin(`${comp.id}:out`, comp.id, 'out', comp.id, 'gnd', 3.3, 1000);
          } else {
            R(`${comp.id}:out`, comp.id, 'out', comp.id, 'gnd', 10000);
          }
          break;
        }
        case 'sg90-servo': {
          R(`${comp.id}:load`, comp.id, 'vcc', comp.id, 'gnd', 500);
          R(`${comp.id}:signal`, comp.id, 'pwm', comp.id, 'gnd', 100000);
          break;
        }
        case 'dc-motor': {
          // Winding resistance; back-EMF folded into the speed state below.
          R(comp.id, comp.id, 'pos', comp.id, 'neg', 15);
          break;
        }
        case 'piezo-buzzer': {
          R(comp.id, comp.id, 'pos', comp.id, 'gnd', 60);
          break;
        }
        case 'relay-module': {
          R(`${comp.id}:load`, comp.id, 'vcc', comp.id, 'gnd', 400);
          R(`${comp.id}:in`, comp.id, 'in', comp.id, 'gnd', 10000);
          // Contact switching from previous iteration's coil state:
          // energised -> COM-NO closed; idle -> COM-NC closed.
          const coilV = voltageBetween(result, netIndexByRoot, referenceRoot, rootOf(comp.id, 'vcc'), rootOf(comp.id, 'gnd'));
          const inV = voltageBetween(result, netIndexByRoot, referenceRoot, rootOf(comp.id, 'in'), rootOf(comp.id, 'gnd'));
          const activeLow = String(p.triggerMode || 'Active LOW').toLowerCase().includes('low');
          const energized = coilV >= 3.5 && (activeLow ? inV < 1.5 : inV > 3);
          if (energized) R(`${comp.id}:contact`, comp.id, 'com', comp.id, 'no', 0.1);
          else R(`${comp.id}:contact`, comp.id, 'com', comp.id, 'nc', 0.1);
          break;
        }
        case 'lcd-1602-i2c': {
          R(`${comp.id}:load`, comp.id, 'vcc', comp.id, 'gnd', 1000);
          R(`${comp.id}:sda-pullup`, comp.id, 'sda', comp.id, 'vcc', 4700);
          R(`${comp.id}:scl-pullup`, comp.id, 'scl', comp.id, 'vcc', 4700);
          break;
        }
        case 'avometer-dmm': {
          const mode = env.avometerConfig?.mode || p.mode || 'voltmeter';
          if (mode === 'voltmeter') R(comp.id, comp.id, 'probe-v-omega', comp.id, 'probe-com', 10_000_000);
          else if (mode === 'ammeter') R(comp.id, comp.id, 'probe-10a', comp.id, 'probe-com', 0.1);
          break;
        }
        case 'breadboard-half':
          break;
        default: {
          // Custom/admin components: a modest load between power-ish pins.
          break;
        }
      }
    }
    return { resistors, sources };
  };

  // Iterate for LED piecewise model + regulator/PIR voltage-dependent stamps.
  for (let iteration = 0; iteration < 8; iteration++) {
    stampIteration = iteration;
    stamps = buildStamps();
    const nodeCount = nextIndex;
    result = solveMna(nodeCount, stamps.resistors, stamps.sources);
    let changed = false;
    for (const comp of env.components) {
      if (comp.defId !== 'led-5mm') continue;
      const vAnode = voltageOfRoot(result, netIndexByRoot, referenceRoot, rootOf(comp.id, 'anode'));
      const vCathode = voltageOfRoot(result, netIndexByRoot, referenceRoot, rootOf(comp.id, 'cathode'));
      const vf = ledForwardVoltage(String(comp.properties?.color || 'Red'));
      const shouldBeOn = vAnode - vCathode > vf * 0.85;
      if (shouldBeOn !== Boolean(ledOn.get(comp.id))) {
        ledOn.set(comp.id, shouldBeOn);
        changed = true;
      }
    }
    if (!changed && iteration >= 1) break;
  }

  const netVoltage = (nodeKeyStr: string): number => {
    const root = ds.find(nodeKeyStr);
    return voltageOfRoot(result, netIndexByRoot, referenceRoot, root);
  };
  const pinVoltage = (compId: string, pinId: string) => netVoltage(nodeKey(compId, pinId));
  const powered = (comp: Comp, vccPin: string, gndPin: string, minV = 3) =>
    pinVoltage(comp.id, vccPin) - pinVoltage(comp.id, gndPin) >= minV;
  const branchCurrent = (id: string) => result.branchCurrents[id] ?? 0;

  /* ------------------------- element states ------------------------- */
  const elementStates: Record<string, CircuitElementState> = {};
  let isShortCircuit = false;
  let servoAngle: number | undefined;
  let buzzerActive = false;
  let buzzerFrequency = 0;
  let motorSpeed = 0;
  let relayActive = false;
  let lcdLine1: string | undefined;
  let lcdLine2: string | undefined;

  const primaryMcu = env.components.find((c) => isMcu(c.defId));

  for (const comp of env.components) {
    const p = comp.properties || {};
    const state: CircuitElementState = {
      compId: comp.id,
      defId: comp.defId,
      voltageDrop: 0,
      currentAmps: 0,
      powerWatts: 0,
      isPowered: false,
      isBurnedOut: false,
      operatingRatio: 0,
      customMetrics: {},
    };

    switch (comp.defId) {
      case 'led-5mm': {
        const v = pinVoltage(comp.id, 'anode') - pinVoltage(comp.id, 'cathode');
        const current = ledOn.get(comp.id) ? Math.max(0, branchCurrent(comp.id)) : 0;
        state.voltageDrop = v;
        state.currentAmps = current;
        state.powerWatts = Math.abs(v * current);
        state.isPowered = current > 0.0005;
        state.operatingRatio = clamp(current / 0.015, 0, 1.5);
        if (current > 0.04) {
          state.isBurnedOut = true;
          state.burnoutReason = `LED current ${(current * 1000).toFixed(0)}mA exceeds 40mA — add a series resistor`;
          warnings.push(state.burnoutReason);
        } else if (v < -5) {
          state.isBurnedOut = true;
          state.burnoutReason = 'LED reverse voltage exceeds 5V';
        }
        state.customMetrics = { currentMa: Math.round(current * 1000 * 10) / 10 };
        break;
      }
      case 'resistor-220':
      case 'resistor-10k': {
        const v = pinVoltage(comp.id, 'pin-a') - pinVoltage(comp.id, 'pin-b');
        const current = branchCurrent(comp.id);
        state.voltageDrop = v;
        state.currentAmps = current;
        state.powerWatts = Math.abs(v * current);
        state.isPowered = Math.abs(current) > 1e-6;
        state.operatingRatio = clamp(state.powerWatts / 0.25, 0, 1.5);
        if (state.powerWatts > 0.5) {
          state.isBurnedOut = true;
          state.burnoutReason = `Resistor dissipating ${state.powerWatts.toFixed(2)}W (rated 0.25W)`;
        }
        break;
      }
      case 'dc-motor': {
        const v = pinVoltage(comp.id, 'pos') - pinVoltage(comp.id, 'neg');
        const current = branchCurrent(comp.id);
        const targetRatio = clamp(v / 5, -1, 1);
        const previous = s.motorSpeedByComp.get(comp.id) ?? 0;
        // Spin-up/down inertia over the step.
        const next = previous + (targetRatio - previous) * clamp(stepMs / 250, 0, 1);
        s.motorSpeedByComp.set(comp.id, next);
        state.voltageDrop = v;
        state.currentAmps = current;
        state.powerWatts = Math.abs(v * current);
        state.isPowered = Math.abs(v) > 0.5;
        state.operatingRatio = Math.abs(next);
        state.customMetrics = {
          speedPercent: Math.round(Math.abs(next) * 100),
          direction: next > 0.02 ? 'CW' : next < -0.02 ? 'CCW' : 'STOP',
          rpm: Math.round(Math.abs(next) * 6000),
        };
        if (motorSpeed === 0) motorSpeed = Math.round(Math.abs(next) * 255);
        break;
      }
      case 'sg90-servo': {
        const isPowered = powered(comp, 'vcc', 'gnd', 3.5);
        const pwmRoot = rootOf(comp.id, 'pwm');
        let target: number | null = null;
        if (isPowered && primaryMcu) {
          // Servo command issued to the MCU pin wired to this servo's signal.
          for (const [pin, angle] of s.servoCommandByPin.entries()) {
            const pinId = mcuPinIdForNumber(primaryMcu.defId, pin);
            if (pinId && rootOf(primaryMcu.id, pinId) === pwmRoot) target = angle;
          }
          if (target === null) {
            // analogWrite PWM on the signal wire maps duty -> angle (approx).
            for (const [key, rt] of s.pins.entries()) {
              if (!key.startsWith(`${primaryMcu.id}:`) || rt.pwmValue < 0) continue;
              const pin = Number(key.split(':')[1]);
              const pinId = mcuPinIdForNumber(primaryMcu.defId, pin);
              if (pinId && rootOf(primaryMcu.id, pinId) === pwmRoot) {
                target = (rt.pwmValue / 255) * 180;
              }
            }
          }
        }
        const currentAngle = s.servoAngleByComp.get(comp.id) ?? 90;
        let nextAngle = currentAngle;
        if (target !== null) {
          const maxMove = 0.3 * stepMs; // ~300 deg/s
          nextAngle = currentAngle + clamp(target - currentAngle, -maxMove, maxMove);
          s.servoAngleByComp.set(comp.id, nextAngle);
        }
        state.voltageDrop = pinVoltage(comp.id, 'vcc') - pinVoltage(comp.id, 'gnd');
        state.currentAmps = Math.abs(branchCurrent(`${comp.id}:load`));
        state.isPowered = isPowered;
        state.operatingRatio = isPowered ? 1 : 0;
        state.customMetrics = { angle: Math.round(nextAngle), signalConnected: target !== null ? 'yes' : 'no' };
        if (servoAngle === undefined) servoAngle = Math.round(nextAngle);
        break;
      }
      case 'piezo-buzzer': {
        const v = pinVoltage(comp.id, 'pos') - pinVoltage(comp.id, 'gnd');
        const current = branchCurrent(comp.id);
        let freq = 0;
        let duty = 1;
        if (primaryMcu) {
          const posRoot = rootOf(comp.id, 'pos');
          for (const [pin, t] of s.toneByPin.entries()) {
            if (s.clockMs >= t.untilMs) {
              s.toneByPin.delete(pin);
              // Duration elapsed: pin falls LOW like real tone().
              for (const [k, rt] of s.pins.entries()) if (Number(k.split(':')[1]) === pin) rt.outputValue = 0;
              continue;
            }
            const pinId = mcuPinIdForNumber(primaryMcu.defId, pin);
            if (pinId && rootOf(primaryMcu.id, pinId) === posRoot) freq = t.freq;
          }
          // analogWrite PWM into the buzzer: Arduino PWM carrier ~490 Hz
          // (980 Hz on pins 5/6), loudness follows the duty cycle.
          if (!freq) {
            for (const [key, rt] of s.pins.entries()) {
              if (rt.pwmValue <= 0) continue;
              const pin = Number(key.split(':')[1]);
              const pinId = mcuPinIdForNumber(primaryMcu.defId, pin);
              if (pinId && rootOf(primaryMcu.id, pinId) === posRoot) {
                freq = (pin === 5 || pin === 6) ? 980 : 490;
                duty = rt.pwmValue / 255;
              }
            }
          }
        }
        // Sounding only while actually wired with voltage across it:
        // disconnecting signal or ground stops it immediately.
        const active = v > 1.5;
        state.voltageDrop = v;
        state.currentAmps = current;
        state.powerWatts = Math.abs(v * current);
        state.isPowered = active;
        state.operatingRatio = clamp(v / 5, 0, 1);
        state.customMetrics = { frequencyHz: active ? (freq || Number(p.frequencyHz ?? 2000)) : 0, duty: active ? Math.round(duty * 100) / 100 : 0 };
        if (active && !buzzerActive) {
          buzzerActive = true;
          buzzerFrequency = freq || Number(p.frequencyHz ?? 2000);
        }
        break;
      }
      case 'relay-module': {
        const isPowered = powered(comp, 'vcc', 'gnd', 3.5);
        const inVoltage = pinVoltage(comp.id, 'in') - pinVoltage(comp.id, 'gnd');
        const activeLow = String(p.triggerMode || 'Active LOW').toLowerCase().includes('low');
        const energized = isPowered && (activeLow ? inVoltage < 1.5 : inVoltage > 3);
        state.voltageDrop = pinVoltage(comp.id, 'vcc') - pinVoltage(comp.id, 'gnd');
        state.currentAmps = Math.abs(branchCurrent(`${comp.id}:load`));
        state.isPowered = energized;
        state.operatingRatio = energized ? 1 : 0;
        state.customMetrics = { state: energized ? 'ON (NO closed)' : 'OFF (NC closed)', inVoltage: Math.round(inVoltage * 100) / 100 };
        if (energized) relayActive = true;
        break;
      }
      case 'lcd-1602-i2c': {
        const isPowered = powered(comp, 'vcc', 'gnd', 3.5);
        let busConnected = false;
        if (primaryMcu) {
          const sdaPin = primaryMcu.defId === 'esp32-devkit' ? 'd21' : 'a4';
          const sclPin = primaryMcu.defId === 'esp32-devkit' ? 'd22' : 'a5';
          busConnected =
            rootOf(comp.id, 'sda') === rootOf(primaryMcu.id, sdaPin) &&
            rootOf(comp.id, 'scl') === rootOf(primaryMcu.id, sclPin);
        }
        const showing = isPowered && busConnected && s.lcdInitialized;
        state.voltageDrop = pinVoltage(comp.id, 'vcc') - pinVoltage(comp.id, 'gnd');
        state.currentAmps = Math.abs(branchCurrent(`${comp.id}:load`));
        state.isPowered = showing;
        state.operatingRatio = showing ? 1 : 0;
        state.customMetrics = {
          line1: showing ? s.lcdLines[0] : '',
          line2: showing ? s.lcdLines[1] : '',
          busConnected: busConnected ? 'yes' : 'no',
        };
        if (lcdLine1 === undefined) {
          lcdLine1 = showing ? s.lcdLines[0] : '';
          lcdLine2 = showing ? s.lcdLines[1] : '';
        }
        if (isPowered && !busConnected) {
          warnings.push('LCD is powered but SDA/SCL are not wired to A4/A5 — display stays blank');
        }
        break;
      }
      case 'hc-sr04':
      case 'dht11-sensor':
      case 'ds18b20-probe':
      case 'pir-sensor':
      case 'ldr-module': {
        const v = pinVoltage(comp.id, 'vcc') - pinVoltage(comp.id, 'gnd');
        state.voltageDrop = v;
        state.isPowered = v >= 3;
        state.operatingRatio = state.isPowered ? 1 : 0;
        if (comp.defId === 'hc-sr04') {
          state.customMetrics = {
            distanceCm: Number(p.sensorValue ?? env.sensorKnobs.distanceCm),
          };
        }
        if (comp.defId === 'dht11-sensor') {
          state.customMetrics = {
            tempCelsius: Number(p.sensorValue ?? env.sensorKnobs.tempCelsius),
            humidity: clamp(Number.isFinite(Number(p.humidity ?? 55)) ? Number(p.humidity ?? 55) : 55, 0, 100),
          };
        }
        if (comp.defId === 'ds18b20-probe') {
          state.customMetrics = {
            tempCelsius: Number(p.sensorValue ?? env.sensorKnobs.tempCelsius),
          };
        }
        if (comp.defId === 'ldr-module') {
          state.customMetrics = {
            aoVoltage: Math.round(pinVoltage(comp.id, 'ao') * 100) / 100,
            lux: Number(p.sensorValue ?? env.sensorKnobs.lightLux),
          };
        }
        if (comp.defId === 'pir-sensor') {
          const st = pirState(p);
          const outV = pinVoltage(comp.id, 'out');
          state.customMetrics = {
            outVoltage: Math.round(outV * 100) / 100,
            motion: st.motion ? 'yes' : 'no',
            personDistanceM: st.personDistanceM,
            detectionRangeM: st.detectionRangeM,
            holdSeconds: st.holdSeconds,
            inRange: st.inRange ? 'yes' : 'no',
            detected: state.isPowered && outV > 1.5 ? 'yes' : 'no',
          };
        }
        break;
      }
      case 'potentiometer': {
        state.voltageDrop = pinVoltage(comp.id, 'vcc') - pinVoltage(comp.id, 'gnd');
        state.isPowered = Math.abs(state.voltageDrop) > 0.5;
        state.operatingRatio = state.isPowered ? 1 : 0;
        state.customMetrics = { wiperVoltage: Math.round(pinVoltage(comp.id, 'wiper') * 100) / 100 };
        break;
      }
      case 'push-button': {
        const pressed = buttonPressed(p, env);
        state.currentAmps = pressed ? Math.abs(branchCurrent(comp.id)) : 0;
        state.isPowered = pressed;
        state.operatingRatio = pressed ? 1 : 0;
        state.customMetrics = { pressed: pressed ? 'yes' : 'no' };
        break;
      }
      case 'battery-9v':
      case 'usb-power-5v': {
        const posPin = comp.defId === 'battery-9v' ? 'pos' : 'vcc';
        const negPin = comp.defId === 'battery-9v' ? 'neg' : 'gnd';
        const v = pinVoltage(comp.id, posPin) - pinVoltage(comp.id, negPin);
        const current = Math.abs(branchCurrent(comp.defId === 'battery-9v' ? `${comp.id}:bat` : `${comp.id}:usb`));
        state.voltageDrop = v;
        state.currentAmps = current;
        state.powerWatts = Math.abs(v * current);
        state.isPowered = true;
        state.operatingRatio = 1;
        if (current > 1) {
          isShortCircuit = true;
          warnings.push(`Short circuit: power source delivering ${current.toFixed(2)}A`);
        }
        break;
      }
      case 'arduino-uno':
      case 'esp32-devkit': {
        state.voltageDrop = mcuLogicVoltage(comp.defId);
        state.isPowered = true;
        state.operatingRatio = 1;
        const railCurrent = Math.abs(branchCurrent(comp.defId === 'arduino-uno' ? `${comp.id}:5v` : `${comp.id}:3v3`));
        state.currentAmps = railCurrent;
        if (railCurrent > 1) {
          isShortCircuit = true;
          warnings.push(`Short circuit: ${comp.defId === 'arduino-uno' ? '5V' : '3.3V'} rail delivering ${railCurrent.toFixed(2)}A`);
        }
        // Pin overcurrent check (output pin shorted to a rail).
        for (const [key, rt] of s.pins.entries()) {
          if (!key.startsWith(`${comp.id}:`) || rt.mode !== 'OUTPUT') continue;
          const pin = Number(key.split(':')[1]);
          const current = Math.abs(branchCurrent(`${comp.id}:pin${pin}`));
          if (current > 0.2) {
            isShortCircuit = true;
            warnings.push(`Pin ${pin} is delivering ${(current * 1000).toFixed(0)}mA — likely shorted to a rail (max ~40mA)`);
          } else if (current > 0.04) {
            warnings.push(`Pin ${pin} current ${(current * 1000).toFixed(0)}mA exceeds the 40mA pin limit`);
          }
        }
        break;
      }
      case 'regulator-5v': {
        const vin = pinVoltage(comp.id, 'in') - pinVoltage(comp.id, 'gnd');
        const vout = pinVoltage(comp.id, 'out') - pinVoltage(comp.id, 'gnd');
        state.voltageDrop = vin;
        state.currentAmps = Math.abs(branchCurrent(`${comp.id}:reg`));
        state.isPowered = vout > 4.5;
        state.operatingRatio = clamp(vout / 5, 0, 1);
        state.customMetrics = { vin: Math.round(vin * 100) / 100, vout: Math.round(vout * 100) / 100 };
        if (vin > 0.5 && vin < 6.5) warnings.push(`LM7805 input ${vin.toFixed(1)}V is below ~7V — output will sag below 5V`);
        break;
      }
      case 'breadboard-half': {
        const railV = pinVoltage(comp.id, 'rail-top-pos') - pinVoltage(comp.id, 'rail-top-neg');
        state.voltageDrop = railV;
        state.isPowered = Math.abs(railV) > 0.5;
        state.operatingRatio = state.isPowered ? 1 : 0;
        state.customMetrics = { railVoltage: Math.round(railV * 100) / 100 };
        break;
      }
      case 'avometer-dmm': {
        state.isPowered = true;
        state.operatingRatio = 1;
        break;
      }
      default: {
        state.isPowered = false;
        break;
      }
    }
    elementStates[comp.id] = state;
  }

  // Short: a power rail net tied straight to reference with big source current
  // is already flagged via source/pin currents above.

  /* ----------------------------- nets out ---------------------------- */
  const nets: ElectricalNet[] = [];
  let netIdCounter = 0;
  const netIdByRoot = new Map<string, number>();
  for (const [root, nodeKeys] of roots.entries()) {
    const voltage = voltageOfRoot(result, netIndexByRoot, referenceRoot, root);
    const id = netIdCounter++;
    netIdByRoot.set(root, id);
    nets.push({
      id,
      nodeIds: nodeKeys,
      voltage,
      isGnd: root === referenceRoot,
      isPowerSupply: voltage > 3,
      supplyVoltage: voltage > 3 ? voltage : undefined,
    });
  }

  /* ---------------------------- wire states --------------------------- */
  const wireStates: Record<string, WireState> = {};
  // Current touching each net: max branch current of elements on that net.
  const netCurrent = new Map<string, number>();
  const noteCurrent = (root: string, amps: number) => {
    netCurrent.set(root, Math.max(netCurrent.get(root) ?? 0, Math.abs(amps)));
  };
  for (const r of stamps.resistors) {
    const amps = branchCurrent(r.id);
    for (const [root, idx] of netIndexByRoot.entries()) {
      if (idx === r.a || idx === r.b) noteCurrent(root, amps);
    }
    if (r.a === -1 || r.b === -1) noteCurrent(referenceRoot, amps);
  }
  for (const wire of env.wires) {
    const root = rootOf(wire.fromComponentId, wire.fromPinId);
    wireStates[wire.id] = {
      wireId: wire.id,
      voltage: voltageOfRoot(result, netIndexByRoot, referenceRoot, root),
      currentAmps: netCurrent.get(root) ?? 0,
      netId: netIdByRoot.get(root) ?? -1,
    };
  }

  /* ----------------------------- MCU pins ----------------------------- */
  const mcuPins: Record<string, McuPinState> = {};
  if (primaryMcu) {
    const logicV = mcuLogicVoltage(primaryMcu.defId);
    const pinNumbers = primaryMcu.defId === 'arduino-uno'
      ? [...Array(14).keys(), 14, 15, 16, 17, 18, 19]
      : [2, 4, 21, 22];
    for (const pin of pinNumbers) {
      const rt = s.pins.get(`${primaryMcu.id}:${pin}`) ?? { mode: 'INPUT' as const, outputValue: 0 as const, pwmValue: -1 };
      const pinId = mcuPinIdForNumber(primaryMcu.defId, pin)!;
      const voltage = pinVoltage(primaryMcu.id, pinId);
      const label = pin >= 14 && primaryMcu.defId === 'arduino-uno' ? `A${pin - 14}` : String(pin);
      mcuPins[label] = {
        pinNumber: label,
        mode: rt.mode,
        digitalValue: voltage > logicV * 0.5 ? 1 : 0,
        analogValue: Math.round(clamp(voltage / logicV, 0, 1) * (primaryMcu.defId === 'esp32-devkit' ? 4095 : 1023)),
        pwmValue: rt.pwmValue >= 0 ? rt.pwmValue : rt.outputValue ? 255 : 0,
        netId: netIdByRoot.get(rootOf(primaryMcu.id, pinId)),
        voltage,
      };
      // Also expose numeric key for analog pins (A0 == 14) for existing UI.
      if (label !== String(pin)) mcuPins[String(pin)] = mcuPins[label];
    }
  }

  /* ----------------------------- avometer ----------------------------- */
  const avometerReadout = computeAvometer(env, pinVoltage, branchCurrent, rootOf);

  return {
    netIndexByNode: new Map(),
    referenceRoot,
    netVoltage,
    nets,
    elementStates,
    wireStates,
    mcuPins,
    warnings: [...new Set(warnings)],
    isShortCircuit,
    rootOf,
    powered,
    servoAngle,
    buzzerActive,
    buzzerFrequency,
    motorSpeed,
    relayActive,
    lcdLine1,
    lcdLine2,
    avometerReadout,
  };
}

function voltageOfRoot(
  result: { nodeVoltages: number[] },
  netIndexByRoot: Map<string, number>,
  referenceRoot: string,
  root: string,
): number {
  if (root === referenceRoot) return 0;
  const idx = netIndexByRoot.get(root);
  if (idx === undefined) return 0;
  return result.nodeVoltages[idx] ?? 0;
}

function voltageBetween(
  result: { nodeVoltages: number[] },
  netIndexByRoot: Map<string, number>,
  referenceRoot: string,
  rootA: string,
  rootB: string,
): number {
  return voltageOfRoot(result, netIndexByRoot, referenceRoot, rootA) -
    voltageOfRoot(result, netIndexByRoot, referenceRoot, rootB);
}

function ledForwardVoltage(color: string): number {
  const c = color.toLowerCase();
  if (c.includes('blue') || c.includes('white')) return 3.2;
  if (c.includes('green')) return 2.2;
  if (c.includes('yellow') || c.includes('amber')) return 2.1;
  return 2.0; // red
}

type StampFns = {
  thevenin: (id: string, compId: string, pinId: string, refComp: string, refPin: string, volts: number, seriesOhms: number) => void;
  R: (id: string, aComp: string, aPin: string, bComp: string, bPin: string, ohms: number) => void;
};

function stampMcuPins(comp: Comp, s: Session, thevenin: StampFns['thevenin'], R: StampFns['R']): void {
  const logicV = mcuLogicVoltage(comp.defId);
  const gndPin = comp.defId === 'arduino-uno' ? 'gnd-1' : 'gnd-l';
  const pinNumbers = comp.defId === 'arduino-uno'
    ? [...Array(14).keys(), 14, 15, 16, 17, 18, 19]
    : [2, 4, 21, 22];
  for (const pin of pinNumbers) {
    const pinId = mcuPinIdForNumber(comp.defId, pin)!;
    const rt = s.pins.get(`${comp.id}:${pin}`);
    const mode = rt?.mode ?? 'INPUT';
    if (mode === 'OUTPUT') {
      const volts = rt!.pwmValue >= 0
        ? (rt!.pwmValue / 255) * logicV
        : rt!.outputValue ? logicV : 0;
      thevenin(`${comp.id}:pin${pin}`, comp.id, pinId, comp.id, gndPin, volts, 10);
    } else if (mode === 'INPUT_PULLUP') {
      // Internal pull-up 20-50k to the logic rail (35k typical).
      thevenin(`${comp.id}:pin${pin}`, comp.id, pinId, comp.id, gndPin, logicV, 35000);
    } else {
      // High-impedance input: 10M leakage so floating pins read ~0 and are
      // visibly pulled by whatever is wired to them.
      R(`${comp.id}:pin${pin}`, comp.id, pinId, comp.id, gndPin, 10_000_000);
    }
  }
}

function computeAvometer(
  env: SimulationEnvironmentInput,
  pinVoltage: (compId: string, pinId: string) => number,
  branchCurrent: (id: string) => number,
  rootOf: (compId: string, pinId: string) => string,
): AvometerMeasurement {
  const config = env.avometerConfig;
  const avoComp = env.components.find((c) => c.defId === 'avometer-dmm');
  const mode = config?.mode || (avoComp?.properties?.mode as AvometerMeasurement['mode']) || 'voltmeter';
  const red = config?.redProbe;
  const black = config?.blackProbe;
  const redConnected = Boolean(red?.isAttached && red.targetCompId && red.targetPinId);
  const blackConnected = Boolean(black?.isAttached && black.targetCompId && black.targetPinId);
  const base: AvometerMeasurement = {
    mode,
    range: config?.range || 'auto',
    value: 0,
    displayString: '0.00 V',
    unit: 'V',
    isOverload: false,
    isReversedPolarity: false,
    probeStatus: { redConnected, blackConnected },
  };
  if (!avoComp || !redConnected || !blackConnected) {
    base.displayString = mode === 'ohmmeter' ? 'O.L' : mode === 'ammeter' ? '0.00 mA' : '0.00 V';
    base.unit = mode === 'ohmmeter' ? 'Ω' : mode === 'ammeter' ? 'mA' : 'V';
    return base;
  }
  if (mode === 'voltmeter') {
    const v = pinVoltage(red!.targetCompId!, red!.targetPinId!) -
      pinVoltage(black!.targetCompId!, black!.targetPinId!);
    base.value = v;
    base.isReversedPolarity = v < 0;
    base.displayString = `${v.toFixed(2)} V`;
    base.unit = 'V';
    return base;
  }
  if (mode === 'ammeter') {
    const amps = branchCurrent(avoComp.id);
    base.value = amps;
    base.isReversedPolarity = amps < 0;
    base.displayString = Math.abs(amps) >= 1 ? `${amps.toFixed(2)} A` : `${(amps * 1000).toFixed(1)} mA`;
    base.unit = Math.abs(amps) >= 1 ? 'A' : 'mA';
    base.isOverload = Math.abs(amps) > 10;
    return base;
  }
  // Ohmmeter: if probes span a known resistor component, report its value.
  const redRoot = rootOf(red!.targetCompId!, red!.targetPinId!);
  const blackRoot = rootOf(black!.targetCompId!, black!.targetPinId!);
  for (const comp of env.components) {
    if (comp.defId !== 'resistor-220' && comp.defId !== 'resistor-10k') continue;
    const a = rootOf(comp.id, 'pin-a');
    const b = rootOf(comp.id, 'pin-b');
    if ((a === redRoot && b === blackRoot) || (a === blackRoot && b === redRoot)) {
      const ohms = parseResistance(comp.properties?.resistance, comp.defId === 'resistor-220' ? 220 : 10000);
      base.value = ohms;
      base.displayString = ohms >= 1000 ? `${(ohms / 1000).toFixed(2)} kΩ` : `${ohms.toFixed(0)} Ω`;
      base.unit = ohms >= 1000 ? 'kΩ' : 'Ω';
      return base;
    }
  }
  base.displayString = 'O.L';
  base.unit = 'Ω';
  base.isOverload = true;
  return base;
}
