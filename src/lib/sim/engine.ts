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
import { breadboardTieGroups, isBreadboard } from '../breadboard.ts';
import { legHoleConnections } from '../breadboardSnap.ts';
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
  /** Per-instance readouts keyed by component id (each DMM independent). */
  avometerReadouts: Record<string, AvometerMeasurement>;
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
    rotation?: number;
    mirrorX?: boolean;
    mirrorY?: boolean;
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
  avometerConfig?: AvometerConfig;
  /** Per-instance configs keyed by component id. */
  avometerConfigs?: Record<string, AvometerConfig>;
}

export interface AvometerConfig {
  mode: 'voltmeter' | 'ammeter' | 'ohmmeter';
  range?: string;
  redProbe: AvometerProbeConnection;
  blackProbe: AvometerProbeConnection;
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
  rfidByComp: Map<string, { tapCounter: number; readDone: boolean; halted: boolean }>;
  keypadByComp: Map<string, number>; // last pressCounter delivered
  tankLevelByComp: Map<string, number>; // pump tank fill 0-100%
  maxBeatByComp: Map<string, number>; // last beat index delivered
  dfByComp: Map<string, { track: number; playing: boolean; paused: boolean; volume: number; nonce: number; folder: number }>;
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
    rfidByComp: new Map(),
    keypadByComp: new Map(),
    tankLevelByComp: new Map(),
    maxBeatByComp: new Map(),
    dfByComp: new Map(),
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
  avometerReadouts: Record<string, AvometerMeasurement>;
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
        // TCS3200 OUT square wave: pulseIn(OUT, LOW) = half period.
        const colorSensor = findSensorOnPin('color-sensor-tcs3200', 'out', pin);
        if (colorSensor) {
          const circuit = ensureSolved();
          if (!circuit.powered(colorSensor, 'vcc', 'gnd', 3)) return 0;
          const lvl = (pinId: string) =>
            circuit.netVoltage(`${colorSensor.id}:${pinId}`) - circuit.netVoltage(`${colorSensor.id}:gnd`) > 2.5;
          const freq = colorFrequencyHz(colorSensor.properties || {}, lvl('s0'), lvl('s1'), lvl('s2'), lvl('s3'));
          if (freq <= 0) return 0;
          return Math.round(500000 / freq);
        }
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
      rfid(ssPin, rstPin, action) {
        // Resolve the reader wired to this SS pin; every SPI/RST/power wire
        // must be real, otherwise the library reads nothing (like hardware).
        if (!primaryMcu) return null;
        const ssId = mcuPinIdForNumber(primaryMcu.defId, ssPin);
        const rstId = mcuPinIdForNumber(primaryMcu.defId, rstPin);
        if (!ssId || !rstId) return null;
        const circuit = ensureSolved();
        const reader = env.components.find((c) => c.defId === 'rfid-rc522' &&
          circuit.rootOf(c.id, 'sda') === circuit.rootOf(primaryMcu.id, ssId));
        if (!reader) return null;
        const wiredTo = (pinId: string, mcuPinId: string) =>
          circuit.rootOf(reader.id, pinId) === circuit.rootOf(primaryMcu.id, mcuPinId);
        const spiOk = wiredTo('sck', 'd13') && wiredTo('mosi', 'd11') && wiredTo('miso', 'd12') &&
          circuit.rootOf(reader.id, 'rst') === circuit.rootOf(primaryMcu.id, rstId);
        const v33 = circuit.netVoltage(`${reader.id}:vcc33`) - circuit.netVoltage(`${reader.id}:gnd`);
        const powerOk = v33 >= 2.7 && v33 <= 3.6;
        const p = reader.properties || {};
        const card = rfidSelectedCard(p);
        const tapCounter = Number(p.tapCounter ?? 0);
        let st = s.rfidByComp.get(reader.id);
        if (!st || st.tapCounter !== tapCounter) {
          st = { tapCounter, readDone: false, halted: false };
          s.rfidByComp.set(reader.id, st);
        }
        const present = Boolean(p.cardPresent) && Boolean(card) && spiOk && powerOk;
        if (action === 'isNew') return present && !st.readDone && !st.halted ? 1 : 0;
        if (action === 'read') {
          if (!present || st.halted) return null;
          st.readDone = true;
          return rfidUidBytes(card!.uid);
        }
        if (action === 'halt') { st.halted = true; return 0; }
        return spiOk && powerOk ? 1 : 0; // init
      },
      dfplayer(serialRxPin, serialTxPin, action, arg, arg2) {
        if (!primaryMcu) return null;
        const rxId = mcuPinIdForNumber(primaryMcu.defId, serialRxPin);
        const txId = mcuPinIdForNumber(primaryMcu.defId, serialTxPin);
        if (!rxId || !txId) return null;
        const circuit = ensureSolved();
        // DFPlayer TX -> Arduino RX pin, DFPlayer RX -> Arduino TX pin.
        const player = env.components.find((c) => c.defId === 'dfplayer-mini' &&
          circuit.rootOf(c.id, 'tx') === circuit.rootOf(primaryMcu.id, rxId) &&
          circuit.rootOf(c.id, 'rx') === circuit.rootOf(primaryMcu.id, txId));
        if (!player) {
          const msg = 'DFPlayer: no crossed TX/RX wiring to the Arduino pins in code — cross TX→RX and RX→TX.';
          if (!s.logs.some((l) => l.message === msg)) s.logs.push({ timestamp: new Date().toLocaleTimeString(), level: 'warn', message: msg });
          return null;
        }
        const v = circuit.netVoltage(`${player.id}:vcc`) - circuit.netVoltage(`${player.id}:gnd`);
        if (v < 3) {
          const msg = 'DFPlayer: no power — wire VCC (5V) and GND.';
          if (!s.logs.some((l) => l.message === msg)) s.logs.push({ timestamp: new Date().toLocaleTimeString(), level: 'warn', message: msg });
          return null;
        }
        let st = s.dfByComp.get(player.id);
        if (!st) { st = { track: 1, playing: false, paused: false, volume: 20, nonce: 0, folder: 1 }; s.dfByComp.set(player.id, st); }
        const trackCount = Math.max(1, Math.trunc(Number(player.properties?.trackCount ?? 2)) || 2);
        const startTrack = (t: number) => {
          const track = clamp(Math.trunc(t) || 1, 1, trackCount);
          if (!st!.playing || st!.paused || st!.track !== track) st!.nonce++;
          st!.track = track; st!.playing = true; st!.paused = false;
        };
        switch (action) {
          case 'begin': return 1;
          case 'volume': st.volume = clamp(Math.trunc(arg ?? 20), 0, 30); return st.volume;
          case 'play': startTrack(arg ?? 1); return st.track;
          case 'playFolder': st.folder = Math.max(1, Math.trunc(arg ?? 1)); startTrack(arg2 ?? 1); return st.track;
          case 'next': startTrack(st.track >= trackCount ? 1 : st.track + 1); return st.track;
          case 'previous': startTrack(st.track <= 1 ? trackCount : st.track - 1); return st.track;
          case 'pause': if (st.playing) st.paused = true; return 1;
          case 'start': if (st.playing && st.paused) { st.paused = false; st.nonce++; } else if (!st.playing) startTrack(st.track); return 1;
          case 'stop': st.playing = false; st.paused = false; return 1;
          default: return 1;
        }
      },
      keypad(rowPins, colPins) {
        if (!primaryMcu) return 0;
        const circuit = ensureSolved();
        const pad = env.components.find((c) => c.defId === 'keypad-4x4');
        if (!pad) return 0;
        const key = String(pad.properties?.pressedKey || '');
        if (!key) return 0;
        let row = -1; let col = -1;
        KEYPAD_LAYOUT.forEach((r, ri) => r.forEach((k, ci) => { if (k === key) { row = ri; col = ci; } }));
        if (row < 0) return 0;
        const rowMcuId = mcuPinIdForNumber(primaryMcu.defId, rowPins[row]);
        const colMcuId = mcuPinIdForNumber(primaryMcu.defId, colPins[col]);
        if (!rowMcuId || !colMcuId) return 0;
        const wired = circuit.rootOf(pad.id, `r${row + 1}`) === circuit.rootOf(primaryMcu.id, rowMcuId) &&
          circuit.rootOf(pad.id, `c${col + 1}`) === circuit.rootOf(primaryMcu.id, colMcuId);
        if (!wired) return 0;
        const counter = Number(pad.properties?.pressCounter ?? 0);
        if (s.keypadByComp.get(pad.id) === counter) return 0; // one getKey per press
        s.keypadByComp.set(pad.id, counter);
        return key.charCodeAt(0);
      },
      max30102(action) {
        if (!primaryMcu) return 0;
        const circuit = ensureSolved();
        const sensor = env.components.find((c) => c.defId === 'max30102-oximeter');
        if (!sensor) return 0;
        const wired = circuit.rootOf(sensor.id, 'sda') === circuit.rootOf(primaryMcu.id, 'a4') &&
          circuit.rootOf(sensor.id, 'scl') === circuit.rootOf(primaryMcu.id, 'a5');
        const v = circuit.netVoltage(`${sensor.id}:vin`) - circuit.netVoltage(`${sensor.id}:gnd`);
        if (!wired || v < 3 || v > 5.6) return 0;
        const p = sensor.properties || {};
        const finger = p.fingerPresent !== false;
        const bpm = clamp(Number.isFinite(Number(p.sensorValue)) ? Number(p.sensorValue) : 72, 20, 220);
        const spo2 = clamp(Number.isFinite(Number(p.spo2)) ? Number(p.spo2) : 98, 50, 100);
        if (action === 'begin') return 1;
        if (!finger) return action === 'getIR' ? 1200 : 0; // low IR = no finger (SparkFun style)
        const beatMs = 60000 / bpm;
        const phase = (s.clockMs % beatMs) / beatMs;
        if (action === 'getIR') {
          const pulse = Math.exp(-Math.pow((phase - 0.18) / 0.09, 2));
          return Math.round(52000 + pulse * 26000);
        }
        if (action === 'checkForBeat') {
          const beatIndex = Math.floor(s.clockMs / beatMs);
          if (s.maxBeatByComp.get(sensor.id) === beatIndex) return 0;
          s.maxBeatByComp.set(sensor.id, beatIndex);
          return 1;
        }
        if (action === 'getBPM') return Math.round(bpm);
        if (action === 'getSpO2') return Math.round(spo2);
        return 0;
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
      avometerReadouts: circuit.avometerReadouts,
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

/** Resistance from properties: numeric value + unit (Ω/kΩ/MΩ) wins over legacy string. */
export function resistanceOhms(p: Record<string, any>, fallback: number): number {
  const v = Number(p.resistanceValue);
  if (Number.isFinite(v) && v > 0) {
    const unit = String(p.resistanceUnit || 'Ω');
    const mult = unit.startsWith('M') ? 1_000_000 : unit.startsWith('k') ? 1000 : 1;
    return v * mult;
  }
  return parseResistance(p.resistance, fallback);
}
/** TCS3200 channel values from properties (R primary slider, G/B extra). */
function colorChannels(p: Record<string, any>): { r: number; g: number; b: number } {
  const c = (v: any, d: number) => clamp(Number.isFinite(Number(v)) ? Number(v) : d, 0, 255);
  return { r: c(p.sensorValue, 200), g: c(p.colorG, 60), b: c(p.colorB, 40) };
}
/** Selected TCS3200 channel from S2/S3 levels: LL=R, LH=Blue, HL=Clear, HH=G. */
function colorSelectedValue(p: Record<string, any>, s2High: boolean, s3High: boolean): number {
  const { r, g, b } = colorChannels(p);
  if (!s2High && !s3High) return r;
  if (!s2High && s3High) return b;
  if (s2High && s3High) return g;
  return Math.round((r + g + b) / 3); // clear
}
/** S0/S1 scaling: HH=100%, HL=20%, LH=2%, LL=power down (0). */
function colorScale(s0High: boolean, s1High: boolean): number {
  if (s0High && s1High) return 1;
  if (s0High && !s1High) return 0.2;
  if (!s0High && s1High) return 0.02;
  return 0;
}
/** OUT frequency Hz: full channel at 100% scaling = 5 kHz (educational model). */
function colorFrequencyHz(p: Record<string, any>, s0: boolean, s1: boolean, s2: boolean, s3: boolean): number {
  const scale = colorScale(s0, s1);
  if (scale === 0) return 0;
  return (colorSelectedValue(p, s2, s3) / 255) * 5000 * scale;
}
export function flexResistanceOhms(bendDeg: number): number {
  const bend = clamp(Number.isFinite(bendDeg) ? bendDeg : 0, 0, 90);
  return 10000 + (bend / 90) * 30000; // 10k straight -> 40k fully bent
}
export const KEYPAD_LAYOUT = [
  ['1', '2', '3', 'A'],
  ['4', '5', '6', 'B'],
  ['7', '8', '9', 'C'],
  ['*', '0', '#', 'D'],
];
function pwmDutyForRoot(session: Session, env: SimulationEnvironmentInput, rootOfFn: (c: string, p: string) => string, targetRoot: string): number | null {
  const mcu = env.components.find((c) => isMcu(c.defId));
  if (!mcu) return null;
  for (const [key, rt] of session.pins.entries()) {
    if (rt.pwmValue < 0) continue;
    const pin = Number(key.split(':')[1]);
    const pinId = mcuPinIdForNumber(mcu.defId, pin);
    if (!pinId) continue;
    const mcuRoot = rootOfFn(mcu.id, pinId);
    if (mcuRoot === targetRoot) return rt.pwmValue / 255;
    // Trace through a series resistor (LED anode - resistor - PWM pin).
    for (const c of env.components) {
      if (c.defId !== 'resistor-220' && c.defId !== 'resistor-10k') continue;
      const a = rootOfFn(c.id, 'pin-a'); const b = rootOfFn(c.id, 'pin-b');
      if ((a === targetRoot && b === mcuRoot) || (b === targetRoot && a === mcuRoot)) return rt.pwmValue / 255;
    }
  }
  return null;
}
interface RfidCard { uid: string; shape?: string; label?: string }
function rfidCards(p: Record<string, any>): RfidCard[] {
  const cards = Array.isArray(p.rfidCards) ? p.rfidCards : [];
  return cards.filter((c: any) => c && typeof c.uid === 'string' && c.uid.trim());
}
function rfidUidBytes(uid: string): number[] {
  const hex = uid.replace(/[^0-9a-fA-F]/g, '');
  const bytes: number[] = [];
  for (let i = 0; i + 1 < hex.length && bytes.length < 10; i += 2) bytes.push(parseInt(hex.slice(i, i + 2), 16));
  return bytes;
}
function rfidSelectedCard(p: Record<string, any>): RfidCard | null {
  const cards = rfidCards(p);
  if (!cards.length) return null;
  const idx = clamp(Math.trunc(Number(p.selectedCardIndex ?? 0)) || 0, 0, cards.length - 1);
  return cards[idx];
}
function solveCircuit(env: SimulationEnvironmentInput, s: Session, stepMs: number): SolvedCircuit {
  const warnings: string[] = [];
  const ds = new DisjointSet();
  const nodeKey = (compId: string, pinId: string) => `${compId}:${pinId}`;

  // Internal ties: breadboard rails/rows, push-button contact pairs.
  for (const comp of env.components) {
    if (isBreadboard(comp.defId)) {
      // Every hole is a real tie point: a–e / f–j per column, each rail
      // strip its own net (full board rails split in the middle).
      for (const group of breadboardTieGroups(comp.defId)) {
        for (let i = 1; i < group.length; i++) {
          ds.union(nodeKey(comp.id, group[0]), nodeKey(comp.id, group[i]));
        }
      }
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
  // Legs dropped into breadboard holes are tied to that hole's net,
  // exactly like inserting the real part — no wire needed.
  for (const c of legHoleConnections(env.components)) {
    ds.union(nodeKey(c.compId, c.pinId), nodeKey(c.boardId, c.holeId));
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
          const ohms = resistanceOhms(p, comp.defId === 'resistor-220' ? 220 : 10000);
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
            const duty = pwmDutyForRoot(s, env, rootOf, rootOf(comp.id, 'anode')) ?? 1;
            sources.push({ id: `${comp.id}:vf`, plus: nodeOf(comp.id, 'anode'), minus: internalNode, volts: vf * duty });
            resistors.push({ id: comp.id, a: internalNode, b: nodeOf(comp.id, 'cathode'), ohms: 8 });
          } else {
            R(comp.id, comp.id, 'anode', comp.id, 'cathode', 1e7);
          }
          break;
        }
        case 'rgb-led': {
          const channels: Array<[string, number]> = [['red', 2.0], ['green', 2.2], ['blue', 3.2]];
          for (const [pinId, vf] of channels) {
            if (ledOn.get(`${comp.id}:${pinId}`)) {
              const internalRoot = `__rgb_${comp.id}_${pinId}`;
              if (!netIndexByRoot.has(internalRoot)) netIndexByRoot.set(internalRoot, nextIndex++);
              const internalNode = netIndexByRoot.get(internalRoot)!;
              const duty = pwmDutyForRoot(s, env, rootOf, rootOf(comp.id, pinId)) ?? 1;
              sources.push({ id: `${comp.id}:${pinId}:vf`, plus: nodeOf(comp.id, pinId), minus: internalNode, volts: vf * duty });
              resistors.push({ id: `${comp.id}:${pinId}`, a: internalNode, b: nodeOf(comp.id, 'cathode'), ohms: 8 });
            } else {
              R(`${comp.id}:${pinId}`, comp.id, pinId, comp.id, 'cathode', 1e7);
            }
          }
          break;
        }
        case 'push-button': {
          const pressed = buttonPressed(p, env);
          if (pressed) R(comp.id, comp.id, 'pin-1a', comp.id, 'pin-2a', 0.1);
          break;
        }
        case 'potentiometer': {
          const total = resistanceOhms(p, 10000);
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
          const mode = avometerConfigFor(env, comp.id)?.mode || p.mode || 'voltmeter';
          // The red lead measures from whichever red jack it is actually
          // wired into. Requiring the lead to move to the 10A jack before
          // current flows left the circuit open (0.0 mA, load dark) for
          // anyone who switched the dial with the lead still in V/Ω.
          const wiredJack = (pin: string) => env.wires.some((w) =>
            (w.fromComponentId === comp.id && w.fromPinId === pin) ||
            (w.toComponentId === comp.id && w.toPinId === pin));
          const redJack = mode === 'ammeter'
            ? (wiredJack('probe-10a') ? 'probe-10a' : 'probe-v-omega')
            : (wiredJack('probe-v-omega') ? 'probe-v-omega' : 'probe-10a');
          if (mode === 'voltmeter') R(comp.id, comp.id, redJack, comp.id, 'probe-com', 10_000_000);
          else if (mode === 'ammeter') R(comp.id, comp.id, redJack, comp.id, 'probe-com', 0.1);
          break;
        }

        case 'joystick-module': {
          const frac = (v: any) => clamp((Number.isFinite(Number(v)) ? Number(v) : 512) / 1023, 0.001, 0.999);
          const fx = frac(p.sensorValue); const fy = frac(p.joyY);
          R(`${comp.id}:x-upper`, comp.id, 'vcc', comp.id, 'vrx', 10000 * (1 - fx));
          R(`${comp.id}:x-lower`, comp.id, 'vrx', comp.id, 'gnd', 10000 * fx);
          R(`${comp.id}:y-upper`, comp.id, 'vcc', comp.id, 'vry', 10000 * (1 - fy));
          R(`${comp.id}:y-lower`, comp.id, 'vry', comp.id, 'gnd', 10000 * fy);
          if (p.joyPressed) R(`${comp.id}:sw`, comp.id, 'sw', comp.id, 'gnd', 0.1);
          break;
        }
        case 'on-off-switch': {
          if (p.switchOn) R(comp.id, comp.id, 'pin-a', comp.id, 'pin-b', 0.1);
          break;
        }
        case 'water-level-sensor': {
          R(`${comp.id}:load`, comp.id, 'vcc', comp.id, 'gnd', 20000);
          const level = clamp(Number.isFinite(Number(p.sensorValue)) ? Number(p.sensorValue) : 40, 0, 100);
          const poweredPrev = voltageBetween(result, netIndexByRoot, referenceRoot, rootOf(comp.id, 'vcc'), rootOf(comp.id, 'gnd')) > 3;
          if (poweredPrev || stampIteration === 0) {
            thevenin(`${comp.id}:sig`, comp.id, 'sig', comp.id, 'gnd', 5 * level / 100, 1000);
            if (level >= 50) thevenin(`${comp.id}:do`, comp.id, 'do', comp.id, 'gnd', 5, 1000);
            else R(`${comp.id}:do`, comp.id, 'do', comp.id, 'gnd', 10000);
          } else {
            R(`${comp.id}:sig`, comp.id, 'sig', comp.id, 'gnd', 10000);
            R(`${comp.id}:do`, comp.id, 'do', comp.id, 'gnd', 10000);
          }
          break;
        }
        case 'color-sensor-tcs3200': {
          R(`${comp.id}:load`, comp.id, 'vcc', comp.id, 'gnd', 5000);
          for (const pinId of ['s0', 's1', 's2', 's3']) R(`${comp.id}:${pinId}`, comp.id, pinId, comp.id, 'gnd', 100000);
          R(`${comp.id}:out`, comp.id, 'out', comp.id, 'gnd', 10000);
          R(`${comp.id}:led`, comp.id, 'led', comp.id, 'gnd', 220);
          break;
        }
        case 'rfid-rc522': {
          R(`${comp.id}:load`, comp.id, 'vcc33', comp.id, 'gnd', 3300);
          for (const pinId of ['sda', 'sck', 'mosi', 'miso', 'rst']) R(`${comp.id}:${pinId}`, comp.id, pinId, comp.id, 'gnd', 100000);
          break;
        }
        case 'solar-panel-5v': {
          const sun = clamp(Number.isFinite(Number(p.sensorValue)) ? Number(p.sensorValue) : 80, 0, 100);
          // Panel voltage follows sunlight; series resistance rises as light falls.
          thevenin(`${comp.id}:panel`, comp.id, 'pos', comp.id, 'neg', 5 * sun / 100, sun > 0 ? 5 + (100 - sun) : 1e6);
          break;
        }
        case 'l298n-driver': {
          R(`${comp.id}:logic-load`, comp.id, 'vcc5', comp.id, 'gnd', 5000);
          R(`${comp.id}:vs-load`, comp.id, 'vs', comp.id, 'gnd', 100000);
          for (const pinId of ['ena', 'in1', 'in2', 'in3', 'in4', 'enb']) R(`${comp.id}:${pinId}-in`, comp.id, pinId, comp.id, 'gnd', 10000);
          const vOf = (pinId: string) => voltageBetween(result, netIndexByRoot, referenceRoot, rootOf(comp.id, pinId), rootOf(comp.id, 'gnd'));
          const vs = vOf('vs');
          const logicOk = vOf('vcc5') >= 3.5 || vs >= 6; // onboard 5V regulator from VS
          const dutyOf = (enPin: string): number => {
            // PWM duty from the MCU pin wired to EN, else EN voltage ratio.
            const enRoot = rootOf(comp.id, enPin);
            for (const [key, rt] of s.pins.entries()) {
              if (rt.pwmValue < 0) continue;
              const pin = Number(key.split(':')[1]);
              const mcu = env.components.find((c) => isMcu(c.defId));
              if (!mcu) break;
              const pinId = mcuPinIdForNumber(mcu.defId, pin);
              if (pinId && rootOf(mcu.id, pinId) === enRoot) return rt.pwmValue / 255;
            }
            return clamp(vOf(enPin) / 5, 0, 1);
          };
          const drive = (tag: string, inA: string, inB: string, en: string, outA: string, outB: string) => {
            const a = vOf(inA) > 2.5; const b = vOf(inB) > 2.5;
            const duty = dutyOf(en);
            if (!logicOk || vs < 3 || duty <= 0.01 || a === b) {
              // Brake (IN equal) or no enable/power: outputs pulled to GND / coast.
              if (logicOk && vs >= 3 && duty > 0.01 && a === b) {
                R(`${comp.id}:${tag}-brake-a`, comp.id, outA, comp.id, 'gnd', 1);
                R(`${comp.id}:${tag}-brake-b`, comp.id, outB, comp.id, 'gnd', 1);
              } else {
                R(`${comp.id}:${tag}-coast-a`, comp.id, outA, comp.id, 'gnd', 100000);
                R(`${comp.id}:${tag}-coast-b`, comp.id, outB, comp.id, 'gnd', 100000);
              }
              return;
            }
            const volts = Math.max(0, vs - 1.5) * duty; // L298N saturation drop
            const hi = a ? outA : outB; const lo = a ? outB : outA;
            thevenin(`${comp.id}:${tag}-drive`, comp.id, hi, comp.id, 'gnd', volts, 1.5);
            R(`${comp.id}:${tag}-low`, comp.id, lo, comp.id, 'gnd', 1);
          };
          drive('a', 'in1', 'in2', 'ena', 'out1', 'out2');
          drive('b', 'in3', 'in4', 'enb', 'out3', 'out4');
          break;
        }

        case 'flex-sensor': {
          R(comp.id, comp.id, 'pin-a', comp.id, 'pin-b', flexResistanceOhms(Number(p.sensorValue ?? 0)));
          break;
        }
        case 'dfplayer-mini': {
          R(`${comp.id}:load`, comp.id, 'vcc', comp.id, 'gnd', 250);
          R(`${comp.id}:tx-in`, comp.id, 'tx', comp.id, 'gnd', 100000);
          R(`${comp.id}:rx-in`, comp.id, 'rx', comp.id, 'gnd', 100000);
          break;
        }
        case 'speaker': {
          R(comp.id, comp.id, 'pos', comp.id, 'neg', 8);
          break;
        }

        case 'keypad-4x4': {
          const key = String(p.pressedKey || '');
          KEYPAD_LAYOUT.forEach((r, ri) => r.forEach((k, ci) => {
            if (k === key) R(`${comp.id}:key`, comp.id, `r${ri + 1}`, comp.id, `c${ci + 1}`, 0.1);
          }));
          break;
        }

        case 'ir-obstacle-sensor': {
          R(`${comp.id}:load`, comp.id, 'vcc', comp.id, 'gnd', 1000);
          const dist = clamp(Number.isFinite(Number(p.sensorValue)) ? Number(p.sensorValue) : 18, 0, 200);
          const range = clamp(Number.isFinite(Number(p.detectRangeCm)) ? Number(p.detectRangeCm) : 30, 1, 200);
          const poweredPrev = voltageBetween(result, netIndexByRoot, referenceRoot, rootOf(comp.id, 'vcc'), rootOf(comp.id, 'gnd')) > 3;
          if ((poweredPrev || stampIteration === 0) && dist <= range) {
            R(`${comp.id}:out`, comp.id, 'out', comp.id, 'gnd', 100); // LOW = obstacle
          } else if (poweredPrev || stampIteration === 0) {
            thevenin(`${comp.id}:out`, comp.id, 'out', comp.id, 'gnd', 5, 1000); // HIGH = clear
          } else {
            R(`${comp.id}:out`, comp.id, 'out', comp.id, 'gnd', 10000);
          }
          break;
        }
        case 'flame-sensor': {
          R(`${comp.id}:load`, comp.id, 'vcc', comp.id, 'gnd', 5000);
          const dist = clamp(Number.isFinite(Number(p.sensorValue)) ? Number(p.sensorValue) : 25, 0, 200);
          const range = clamp(Number.isFinite(Number(p.detectRangeCm)) ? Number(p.detectRangeCm) : 50, 1, 200);
          const poweredPrev = voltageBetween(result, netIndexByRoot, referenceRoot, rootOf(comp.id, 'vcc'), rootOf(comp.id, 'gnd')) > 3;
          if (poweredPrev || stampIteration === 0) {
            const intensity = dist <= range ? clamp(1 - dist / range, 0, 1) : 0;
            thevenin(`${comp.id}:ao`, comp.id, 'ao', comp.id, 'gnd', 0.2 + intensity * 4.3, 1000);
            if (dist <= range) R(`${comp.id}:do`, comp.id, 'do', comp.id, 'gnd', 100);
            else thevenin(`${comp.id}:do`, comp.id, 'do', comp.id, 'gnd', 5, 1000);
          } else {
            R(`${comp.id}:ao`, comp.id, 'ao', comp.id, 'gnd', 10000);
            R(`${comp.id}:do`, comp.id, 'do', comp.id, 'gnd', 10000);
          }
          break;
        }
        case 'water-pump': {
          R(comp.id, comp.id, 'pos', comp.id, 'neg', 10);
          break;
        }

        case 'sound-sensor-ky038': {
          R(`${comp.id}:load`, comp.id, 'vcc', comp.id, 'gnd', 5000);
          const level = clamp(Number.isFinite(Number(p.sensorValue)) ? Number(p.sensorValue) : 20, 0, 100);
          const threshold = clamp(Number.isFinite(Number(p.soundThreshold)) ? Number(p.soundThreshold) : 60, 0, 100);
          const poweredPrev = voltageBetween(result, netIndexByRoot, referenceRoot, rootOf(comp.id, 'vcc'), rootOf(comp.id, 'gnd')) > 3;
          if (poweredPrev || stampIteration === 0) {
            thevenin(`${comp.id}:ao`, comp.id, 'ao', comp.id, 'gnd', 5 * level / 100, 1000);
            if (level >= threshold) thevenin(`${comp.id}:do`, comp.id, 'do', comp.id, 'gnd', 5, 1000);
            else R(`${comp.id}:do`, comp.id, 'do', comp.id, 'gnd', 10000);
          } else {
            R(`${comp.id}:ao`, comp.id, 'ao', comp.id, 'gnd', 10000);
            R(`${comp.id}:do`, comp.id, 'do', comp.id, 'gnd', 10000);
          }
          break;
        }

        case 'max30102-oximeter': {
          R(`${comp.id}:load`, comp.id, 'vin', comp.id, 'gnd', 3300);
          R(`${comp.id}:sda`, comp.id, 'sda', comp.id, 'vin', 4700);
          R(`${comp.id}:scl`, comp.id, 'scl', comp.id, 'vin', 4700);
          break;
        }
        case 'breadboard-half':
        case 'breadboard-full':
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
      if (comp.defId === 'rgb-led') {
        const vCathode = voltageOfRoot(result, netIndexByRoot, referenceRoot, rootOf(comp.id, 'cathode'));
        for (const [pinId, vf] of [['red', 2.0], ['green', 2.2], ['blue', 3.2]] as Array<[string, number]>) {
          const v = voltageOfRoot(result, netIndexByRoot, referenceRoot, rootOf(comp.id, pinId));
          const duty = pwmDutyForRoot(s, env, rootOf, rootOf(comp.id, pinId));
          const shouldBeOn = v - vCathode > vf * 0.85 || (duty !== null && duty > 0.03 && v - vCathode > 0.3);
          if (shouldBeOn !== Boolean(ledOn.get(`${comp.id}:${pinId}`))) {
            ledOn.set(`${comp.id}:${pinId}`, shouldBeOn);
            changed = true;
          }
        }
        continue;
      }
      if (comp.defId !== 'led-5mm') continue;
      const vAnode = voltageOfRoot(result, netIndexByRoot, referenceRoot, rootOf(comp.id, 'anode'));
      const vCathode = voltageOfRoot(result, netIndexByRoot, referenceRoot, rootOf(comp.id, 'cathode'));
      const vf = ledForwardVoltage(String(comp.properties?.color || 'Red'));
      const duty = pwmDutyForRoot(s, env, rootOf, rootOf(comp.id, 'anode'));
      const shouldBeOn = vAnode - vCathode > vf * 0.85 || (duty !== null && duty > 0.03 && vAnode - vCathode > 0.3);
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
        state.customMetrics = { currentMa: Math.round(current * 1000 * 10) / 10, color: String(p.color || 'Red'), forwardVoltage: ledForwardVoltage(String(p.color || 'Red')) };
        break;
      }
      case 'rgb-led': {
        const chCurrent = (pinId: string) => ledOn.get(`${comp.id}:${pinId}`) ? Math.max(0, branchCurrent(`${comp.id}:${pinId}`)) : 0;
        const rI = chCurrent('red'); const gI = chCurrent('green'); const bI = chCurrent('blue');
        const scale = (i: number) => Math.round(clamp(i / 0.015, 0, 1) * 255);
        state.voltageDrop = Math.max(pinVoltage(comp.id, 'red'), pinVoltage(comp.id, 'green'), pinVoltage(comp.id, 'blue')) - pinVoltage(comp.id, 'cathode');
        state.currentAmps = rI + gI + bI;
        state.isPowered = state.currentAmps > 0.0005;
        state.operatingRatio = clamp(Math.max(rI, gI, bI) / 0.015, 0, 1.5);
        state.customMetrics = {
          redMa: Math.round(rI * 1000 * 10) / 10,
          greenMa: Math.round(gI * 1000 * 10) / 10,
          blueMa: Math.round(bI * 1000 * 10) / 10,
          mixedColor: `rgb(${scale(rI)},${scale(gI)},${scale(bI)})`,
          redLevel: scale(rI), greenLevel: scale(gI), blueLevel: scale(bI),
        };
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
        const potTotal = resistanceOhms(p, 10000);
        const potRaw = Number(p.sensorValue ?? p.currentValue ?? env.sensorKnobs.potentiometerVal);
        const potFrac = clamp(potRaw > 1 ? potRaw / 1023 : potRaw, 0.001, 0.999);
        state.currentAmps = Math.abs(state.voltageDrop) / potTotal;
        state.customMetrics = {
          wiperVoltage: Math.round(pinVoltage(comp.id, 'wiper') * 100) / 100,
          totalOhms: Math.round(potTotal),
          upperOhms: Math.round(potTotal * (1 - potFrac)),
          lowerOhms: Math.round(potTotal * potFrac),
          wiperPercent: Math.round(potFrac * 100),
        };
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

      case 'joystick-module': {
        const v = pinVoltage(comp.id, 'vcc') - pinVoltage(comp.id, 'gnd');
        state.voltageDrop = v;
        state.isPowered = v >= 3;
        state.operatingRatio = state.isPowered ? 1 : 0;
        state.customMetrics = {
          joyX: Math.round(clamp(Number(p.sensorValue ?? 512), 0, 1023)),
          joyY: Math.round(clamp(Number(p.joyY ?? 512), 0, 1023)),
          xVoltage: Math.round(pinVoltage(comp.id, 'vrx') * 100) / 100,
          yVoltage: Math.round(pinVoltage(comp.id, 'vry') * 100) / 100,
          pressed: p.joyPressed ? 'yes' : 'no',
        };
        break;
      }
      case 'on-off-switch': {
        const current = p.switchOn ? Math.abs(branchCurrent(comp.id)) : 0;
        state.voltageDrop = pinVoltage(comp.id, 'pin-a') - pinVoltage(comp.id, 'pin-b');
        state.currentAmps = current;
        state.isPowered = Boolean(p.switchOn);
        state.operatingRatio = p.switchOn ? 1 : 0;
        state.customMetrics = { state: p.switchOn ? 'ON' : 'OFF', currentMa: Math.round(current * 1000 * 10) / 10 };
        break;
      }
      case 'water-level-sensor': {
        const v = pinVoltage(comp.id, 'vcc') - pinVoltage(comp.id, 'gnd');
        const level = clamp(Number.isFinite(Number(p.sensorValue)) ? Number(p.sensorValue) : 40, 0, 100);
        state.voltageDrop = v;
        state.isPowered = v >= 3;
        state.operatingRatio = state.isPowered ? level / 100 : 0;
        state.customMetrics = {
          levelPercent: level,
          sigVoltage: Math.round(pinVoltage(comp.id, 'sig') * 100) / 100,
          adc: Math.round(clamp(pinVoltage(comp.id, 'sig') / 5, 0, 1) * 1023),
          digitalOut: state.isPowered && level >= 50 ? 'HIGH' : 'LOW',
        };
        break;
      }
      case 'color-sensor-tcs3200': {
        const v = pinVoltage(comp.id, 'vcc') - pinVoltage(comp.id, 'gnd');
        const lvl = (pinId: string) => pinVoltage(comp.id, pinId) - pinVoltage(comp.id, 'gnd') > 2.5;
        const freq = state.isPowered || v >= 3 ? colorFrequencyHz(p, lvl('s0'), lvl('s1'), lvl('s2'), lvl('s3')) : 0;
        const ch = colorChannels(p);
        state.voltageDrop = v;
        state.isPowered = v >= 3;
        state.operatingRatio = state.isPowered ? 1 : 0;
        state.customMetrics = {
          red: ch.r, green: ch.g, blue: ch.b,
          targetColor: `rgb(${ch.r},${ch.g},${ch.b})`,
          frequencyHz: Math.round(state.isPowered ? freq : 0),
          pulseUs: state.isPowered && freq > 0 ? Math.round(500000 / freq) : 0,
          ledOn: state.isPowered && (lvl('led') || rootOf(comp.id, 'led') === rootOf(comp.id, 'vcc')) ? 'yes' : 'no',
        };
        break;
      }
      case 'rfid-rc522': {
        const v33 = pinVoltage(comp.id, 'vcc33') - pinVoltage(comp.id, 'gnd');
        const card = rfidSelectedCard(p);
        state.voltageDrop = v33;
        state.isPowered = v33 >= 2.7 && v33 <= 3.6;
        state.operatingRatio = state.isPowered ? 1 : 0;
        if (v33 > 3.6) warnings.push('RC522 is 3.3V only — feeding it 5V can damage the reader; wire 3.3V pin');
        state.customMetrics = {
          supplyVoltage: Math.round(v33 * 100) / 100,
          cardPresent: p.cardPresent ? 'yes' : 'no',
          access: !p.cardPresent ? 'none' : (card && (card as any).authorized !== false && ((card as any).authorized === true || (Array.isArray(p.rfidCards) && p.rfidCards[0]?.uid === card.uid)) ? 'granted' : 'denied'),
          selectedUid: card ? card.uid : '',
          cardShape: card?.shape || 'card',
          tapCounter: Number(p.tapCounter ?? 0),
        };
        break;
      }
      case 'solar-panel-5v': {
        const sun = clamp(Number.isFinite(Number(p.sensorValue)) ? Number(p.sensorValue) : 80, 0, 100);
        const v = pinVoltage(comp.id, 'pos') - pinVoltage(comp.id, 'neg');
        const current = Math.abs(branchCurrent(`${comp.id}:panel`));
        state.voltageDrop = v;
        state.currentAmps = current;
        state.powerWatts = Math.abs(v * current);
        state.isPowered = sun > 0 && v > 0.3;
        state.operatingRatio = sun / 100;
        state.customMetrics = {
          sunlightPercent: sun,
          panelVoltage: Math.round(v * 100) / 100,
          currentMa: Math.round(current * 1000),
        };
        break;
      }
      case 'l298n-driver': {
        const vs = pinVoltage(comp.id, 'vs') - pinVoltage(comp.id, 'gnd');
        const logicV = pinVoltage(comp.id, 'vcc5') - pinVoltage(comp.id, 'gnd');
        const outA = pinVoltage(comp.id, 'out1') - pinVoltage(comp.id, 'out2');
        const outB = pinVoltage(comp.id, 'out3') - pinVoltage(comp.id, 'out4');
        state.voltageDrop = vs;
        state.isPowered = vs >= 3 && (logicV >= 3.5 || vs >= 6);
        state.operatingRatio = clamp(Math.max(Math.abs(outA), Math.abs(outB)) / Math.max(vs, 1), 0, 1);
        state.customMetrics = {
          vsVoltage: Math.round(vs * 100) / 100,
          motorAVoltage: Math.round(outA * 100) / 100,
          motorBVoltage: Math.round(outB * 100) / 100,
          motorADirection: outA > 0.5 ? 'FORWARD' : outA < -0.5 ? 'REVERSE' : 'STOP',
          motorBDirection: outB > 0.5 ? 'FORWARD' : outB < -0.5 ? 'REVERSE' : 'STOP',
        };
        if (vs > 0.5 && vs < 3) warnings.push('L298N VS motor supply is too low — use a separate battery (e.g. 9V)');
        break;
      }

      case 'flex-sensor': {
        const ohms = flexResistanceOhms(Number(p.sensorValue ?? 0));
        state.voltageDrop = pinVoltage(comp.id, 'pin-a') - pinVoltage(comp.id, 'pin-b');
        state.currentAmps = Math.abs(branchCurrent(comp.id));
        state.isPowered = Math.abs(state.voltageDrop) > 0.05;
        state.operatingRatio = clamp(Number(p.sensorValue ?? 0) / 90, 0, 1);
        state.customMetrics = {
          bendDeg: Math.round(clamp(Number(p.sensorValue ?? 0), 0, 90)),
          resistanceOhms: Math.round(ohms),
          resistanceKohm: Math.round(ohms / 100) / 10,
        };
        break;
      }
      case 'dfplayer-mini': {
        const v = pinVoltage(comp.id, 'vcc') - pinVoltage(comp.id, 'gnd');
        const speaker = env.components.find((c) => c.defId === 'speaker' &&
          ((rootOf(comp.id, 'spk1') === rootOf(c.id, 'pos') && rootOf(comp.id, 'spk2') === rootOf(c.id, 'neg')) ||
           (rootOf(comp.id, 'spk1') === rootOf(c.id, 'neg') && rootOf(comp.id, 'spk2') === rootOf(c.id, 'pos'))));
        const st = session.dfByComp.get(comp.id);
        state.voltageDrop = v;
        state.isPowered = v >= 3;
        const audible = Boolean(state.isPowered && speaker && st?.playing && !st?.paused);
        state.operatingRatio = audible ? 1 : 0;
        // Serial wiring check: TX and RX nets must each reach an MCU pin
        // (crossed TX->RX / RX->TX is enforced when code talks to it).
        const mcuPinRoots = new Set<string>();
        for (const m of env.components.filter((c) => isMcu(c.defId))) {
          for (const pin of ['d0','d1','d2','d3','d4','d5','d6','d7','d8','d9','d10','d11','d12','d13','a0','a1','a2','a3','a4','a5','tx','rx']) {
            mcuPinRoots.add(rootOf(m.id, pin));
          }
        }
        const serialWired = mcuPinRoots.has(rootOf(comp.id, 'tx')) && mcuPinRoots.has(rootOf(comp.id, 'rx'));
        const warning = !state.isPowered
          ? '⚠ No power — wire VCC (5V) + GND'
          : !serialWired
            ? '⚠ Cross TX→Arduino RX, RX→Arduino TX'
            : !speaker
              ? '⚠ Connect speaker to SPK_1 + SPK_2'
              : '';
        state.customMetrics = {
          track: st?.track ?? 1,
          folder: st?.folder ?? 1,
          volume: st?.volume ?? 20,
          playing: audible ? 'yes' : 'no',
          commanded: st?.playing && !st?.paused ? 'yes' : 'no',
          paused: st?.paused ? 'yes' : 'no',
          speakerConnected: speaker ? 'yes' : 'no',
          serialWired: serialWired ? 'yes' : 'no',
          powered: state.isPowered ? 'yes' : 'no',
          warning,
          nonce: st?.nonce ?? 0,
        };
        break;
      }
      case 'speaker': {
        const player = env.components.find((c) => c.defId === 'dfplayer-mini' &&
          ((rootOf(c.id, 'spk1') === rootOf(comp.id, 'pos') && rootOf(c.id, 'spk2') === rootOf(comp.id, 'neg')) ||
           (rootOf(c.id, 'spk1') === rootOf(comp.id, 'neg') && rootOf(c.id, 'spk2') === rootOf(comp.id, 'pos'))));
        const pst = player ? session.dfByComp.get(player.id) : undefined;
        const playerPowered = player ? pinVoltage(player.id, 'vcc') - pinVoltage(player.id, 'gnd') >= 3 : false;
        const sounding = Boolean(player && playerPowered && pst?.playing && !pst?.paused);
        state.voltageDrop = pinVoltage(comp.id, 'pos') - pinVoltage(comp.id, 'neg');
        state.isPowered = sounding;
        state.operatingRatio = sounding ? clamp((pst?.volume ?? 20) / 30, 0.1, 1) : 0;
        state.customMetrics = { sounding: sounding ? 'yes' : 'no', track: pst?.track ?? 0, volume: pst?.volume ?? 0 };
        break;
      }

      case 'keypad-4x4': {
        const key = String(p.pressedKey || '');
        state.isPowered = Boolean(key);
        state.operatingRatio = key ? 1 : 0;
        state.customMetrics = { pressedKey: key, pressCounter: Number(p.pressCounter ?? 0) };
        break;
      }

      case 'ir-obstacle-sensor': {
        const v = pinVoltage(comp.id, 'vcc') - pinVoltage(comp.id, 'gnd');
        const dist = clamp(Number.isFinite(Number(p.sensorValue)) ? Number(p.sensorValue) : 18, 0, 200);
        const range = clamp(Number.isFinite(Number(p.detectRangeCm)) ? Number(p.detectRangeCm) : 30, 1, 200);
        const detected = v >= 3 && dist <= range;
        state.voltageDrop = v;
        state.isPowered = v >= 3;
        state.operatingRatio = detected ? 1 : 0;
        state.customMetrics = {
          obstacleCm: dist, rangeCm: range,
          detected: detected ? 'yes' : 'no',
          outState: !state.isPowered ? 'OFF' : detected ? 'LOW' : 'HIGH',
        };
        break;
      }
      case 'flame-sensor': {
        const v = pinVoltage(comp.id, 'vcc') - pinVoltage(comp.id, 'gnd');
        const dist = clamp(Number.isFinite(Number(p.sensorValue)) ? Number(p.sensorValue) : 25, 0, 200);
        const range = clamp(Number.isFinite(Number(p.detectRangeCm)) ? Number(p.detectRangeCm) : 50, 1, 200);
        const detected = v >= 3 && dist <= range;
        const intensity = detected ? clamp(1 - dist / range, 0, 1) : 0;
        state.voltageDrop = v;
        state.isPowered = v >= 3;
        state.operatingRatio = intensity;
        state.customMetrics = {
          flameCm: dist, rangeCm: range,
          detected: detected ? 'yes' : 'no',
          aoVoltage: Math.round(pinVoltage(comp.id, 'ao') * 100) / 100,
          adc: Math.round(clamp(pinVoltage(comp.id, 'ao') / 5, 0, 1) * 1023),
          doState: !state.isPowered ? 'OFF' : detected ? 'LOW' : 'HIGH',
        };
        break;
      }
      case 'water-pump': {
        const v = pinVoltage(comp.id, 'pos') - pinVoltage(comp.id, 'neg');
        const flow = clamp(v / 3.5, 0, 1.2);
        const prevTank = session.tankLevelByComp.get(comp.id) ?? 0;
        // Tank fills while pumping; the moment the pump stops (power/code
        // off) the tank empties back to zero so the same fill simulation
        // can be repeated from the start.
        const nextTank = flow > 0.05 ? clamp(prevTank + flow * stepMs / 120, 0, 100) : 0;
        session.tankLevelByComp.set(comp.id, nextTank);
        state.voltageDrop = v;
        state.currentAmps = Math.abs(branchCurrent(comp.id));
        state.isPowered = flow > 0.05;
        state.operatingRatio = flow;
        state.customMetrics = {
          flowPercent: Math.round(flow * 100),
          tankPercent: Math.round(nextTank),
          pumping: flow > 0.05 ? 'yes' : 'no',
        };
        break;
      }

      case 'sound-sensor-ky038': {
        const v = pinVoltage(comp.id, 'vcc') - pinVoltage(comp.id, 'gnd');
        const level = clamp(Number.isFinite(Number(p.sensorValue)) ? Number(p.sensorValue) : 20, 0, 100);
        const threshold = clamp(Number.isFinite(Number(p.soundThreshold)) ? Number(p.soundThreshold) : 60, 0, 100);
        const triggered = v >= 3 && level >= threshold;
        state.voltageDrop = v;
        state.isPowered = v >= 3;
        state.operatingRatio = level / 100;
        state.customMetrics = {
          soundPercent: level, thresholdPercent: threshold,
          triggered: triggered ? 'yes' : 'no',
          aoVoltage: Math.round(pinVoltage(comp.id, 'ao') * 100) / 100,
          adc: Math.round(clamp(pinVoltage(comp.id, 'ao') / 5, 0, 1) * 1023),
          doState: !state.isPowered ? 'OFF' : triggered ? 'HIGH' : 'LOW',
        };
        break;
      }

      case 'max30102-oximeter': {
        const v = pinVoltage(comp.id, 'vin') - pinVoltage(comp.id, 'gnd');
        const bpm = clamp(Number.isFinite(Number(p.sensorValue)) ? Number(p.sensorValue) : 72, 20, 220);
        const spo2 = clamp(Number.isFinite(Number(p.spo2)) ? Number(p.spo2) : 98, 50, 100);
        const finger = p.fingerPresent !== false;
        state.voltageDrop = v;
        state.isPowered = v >= 3 && v <= 5.6;
        state.operatingRatio = state.isPowered && finger ? clamp(bpm / 180, 0, 1) : 0;
        state.customMetrics = {
          bpm: Math.round(bpm), spo2: Math.round(spo2),
          fingerPresent: finger ? 'yes' : 'no',
          irValue: state.isPowered && finger ? 65000 : 1200,
        };
        break;
      }
      case 'breadboard-half':
      case 'breadboard-full': {
        const railV = Math.max(
          Math.abs(pinVoltage(comp.id, 'rail-top-pos-1') - pinVoltage(comp.id, 'rail-top-neg-1')),
          Math.abs(pinVoltage(comp.id, 'rail-top-pos') - pinVoltage(comp.id, 'rail-top-neg')),
        );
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
  // Index -> root lookup once: scanning every net per resistor was
  // O(resistors x nets) and froze the UI on breadboard-sized circuits.
  const rootByIndex = new Map<number, string>();
  for (const [root, idx] of netIndexByRoot.entries()) rootByIndex.set(idx, root);
  for (const r of stamps.resistors) {
    const amps = branchCurrent(r.id);
    const ra = r.a === -1 ? referenceRoot : rootByIndex.get(r.a);
    const rb = r.b === -1 ? referenceRoot : rootByIndex.get(r.b);
    if (ra) noteCurrent(ra, amps);
    if (rb) noteCurrent(rb, amps);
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
  const avometerReadouts: Record<string, AvometerMeasurement> = {};
  for (const comp of env.components) {
    if (comp.defId !== 'avometer-dmm') continue;
    avometerReadouts[comp.id] = computeAvometer(env, comp, pinVoltage, branchCurrent, rootOf);
  }
  const firstAvo = env.components.find((c) => c.defId === 'avometer-dmm');
  const avometerReadout = (firstAvo && avometerReadouts[firstAvo.id]) ||
    computeAvometer(env, undefined, pinVoltage, branchCurrent, rootOf);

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
    avometerReadouts,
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

function avometerConfigFor(env: SimulationEnvironmentInput, compId: string): AvometerConfig | undefined {
  if (env.avometerConfigs?.[compId]) return env.avometerConfigs[compId];
  // Legacy single config applies only to the first DMM, never to all of them.
  const first = env.components.find((c) => c.defId === 'avometer-dmm');
  return first?.id === compId ? env.avometerConfig : undefined;
}

function probeFromWires(env: SimulationEnvironmentInput, compId: string, pins: string[]): AvometerProbeConnection {
  const wire = env.wires.find((w) =>
    (w.fromComponentId === compId && pins.includes(w.fromPinId)) ||
    (w.toComponentId === compId && pins.includes(w.toPinId)));
  if (!wire) return { canvasX: 0, canvasY: 0, isAttached: false };
  const fromMine = wire.fromComponentId === compId;
  return {
    targetCompId: fromMine ? wire.toComponentId : wire.fromComponentId,
    targetPinId: fromMine ? wire.toPinId : wire.fromPinId,
    canvasX: 0, canvasY: 0, isAttached: true,
  };
}

function computeAvometer(
  env: SimulationEnvironmentInput,
  avoComp: Comp | undefined,
  pinVoltage: (compId: string, pinId: string) => number,
  branchCurrent: (id: string) => number,
  rootOf: (compId: string, pinId: string) => string,
): AvometerMeasurement {
  const config = avoComp ? avometerConfigFor(env, avoComp.id) : env.avometerConfig;
  const mode = config?.mode || (avoComp?.properties?.mode as AvometerMeasurement['mode']) || 'voltmeter';
  const red = config?.redProbe || (avoComp ? probeFromWires(env, avoComp.id, ['probe-v-omega', 'probe-10a']) : undefined);
  const black = config?.blackProbe || (avoComp ? probeFromWires(env, avoComp.id, ['probe-com']) : undefined);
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
    // Ammeter across a supply (parallel) = near short: fuse-blow warning,
    // educationally capped display instead of pretending it is fine.
    if (Math.abs(amps) > 2) {
      base.value = amps;
      base.isOverload = true;
      base.displayString = 'FUSE! >2A';
      base.unit = 'A';
      return base;
    }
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
      const ohms = resistanceOhms(comp.properties || {}, comp.defId === 'resistor-220' ? 220 : 10000);
      base.value = ohms;
      base.displayString = ohms >= 1e6 ? `${(ohms / 1e6).toFixed(2)} MΩ` : ohms >= 1000 ? `${(ohms / 1000).toFixed(2)} kΩ` : `${ohms.toFixed(0)} Ω`;
      base.unit = ohms >= 1e6 ? 'MΩ' : ohms >= 1000 ? 'kΩ' : 'Ω';
      return base;
    }
  }
  base.displayString = 'O.L';
  base.unit = 'Ω';
  base.isOverload = true;
  return base;
}
