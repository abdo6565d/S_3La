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
import { gy87OrientationFromProps, gy87Reading } from '../gy87.ts';
import type { Gy87Rates } from '../gy87.ts';
import { legHoleConnections } from '../breadboardSnap.ts';
import type { ArduinoHost, RadioPacket } from './arduino.ts';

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
  /** Serial Monitor lines per MCU component id (serialLogs = first MCU). */
  serialLogsByMcu: Record<string, CircuitSimulationResult['serialLogs']>;
  /** Pin states per MCU component id (mcuPins = first MCU). */
  mcuPinsByMcu: Record<string, Record<string, McuPinState>>;
  baudRatesByMcu: Record<string, number | undefined>;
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
  /**
   * One sketch per MCU component id, for projects with several Arduinos.
   * userCode remains the first MCU's sketch for older callers/projects:
   * an MCU missing from sketches runs userCode if it is the first MCU,
   * and no sketch otherwise.
   */
  sketches?: Record<string, string>;
  /** Text typed into each MCU's Serial Monitor, delivered to its RX buffer. */
  serialInputByMcu?: Record<string, string>;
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

/** Everything one board owns: its sketch runtime, pins' commands, serial
 *  buffers and bus state. Several boards share one electrical network and
 *  one virtual clock, but never each other's state. */
interface McuState {
  code: string;
  runtime: ArduinoRuntime | null;
  runtimeErrorReported: boolean;
  servoCommandByPin: Map<number, number>;
  toneByPin: Map<number, { freq: number; untilMs: number }>;
  lcdLines: [string, string];
  lcdCursor: [number, number];
  lcdInitialized: boolean;
  baudRate?: number;
  serialLineBuffer: string;
  logs: CircuitSimulationResult['serialLogs'];
  /** Hardware UART RX buffer (bytes that arrived on the RX wire / monitor). */
  uartRx: number[];
  /** SoftwareSerial ports by `${rxPin}:${txPin}`, each with its RX buffer. */
  softPorts: Map<string, { rxPin: number; txPin: number; rx: number[] }>;
  i2c: {
    address: number | null; // slave address from Wire.begin(address)
    masterTx: number[] | null; // bytes buffered between begin/endTransmission
    txAddress: number | null; // destination of the open transmission
    rx: number[]; // Wire.read() buffer (slave-received + master requestFrom)
    slaveTx: number[]; // bytes written inside onRequest, awaiting requestFrom
    onReceive: ((byteCount: number) => void) | null;
    onRequest: (() => void) | null;
  };
  spi: {
    mode: 'master' | 'slave' | null;
    spcr: number;
    spdr: number; // preload / last received byte
    spif: boolean; // transfer-complete flag in SPSR
    interruptEnabled: boolean;
  };
  /** nRF24L01 radios by `${cePin}:${csnPin}` (RF24 radio(CE, CSN)). */
  radios: Map<string, RadioState>;
}

/** One RF24 object in a sketch, bound to the module wired to its pins. */
interface RadioState {
  cePin: number;
  csnPin: number;
  moduleId: string | null; // nrf24l01 component resolved from the wiring
  begun: boolean; // radio.begin() was called
  listening: boolean;
  poweredDown: boolean;
  channel: number | null; // setChannel() value; null = module property
  writingAddress: string | null; // openWritingPipe(); null = property
  readingAddresses: Map<number, string>; // openReadingPipe(pipe, addr)
  propChannelSeen: number | null; // last panel channel seen (live-edit detect)
  propAddressSeen: string | null; // last panel pipe address seen
  rxQueue: RadioPacket[];
  paLevel: number;
  dataRate: number;
  autoAck: boolean;
  txCount: number;
  rxCount: number;
  lastTxMs: number;
  lastRxMs: number;
  warned: boolean; // begin-failure log already shown
}

function freshMcuState(code: string): McuState {
  return {
    code,
    runtime: null,
    runtimeErrorReported: false,
    servoCommandByPin: new Map(),
    toneByPin: new Map(),
    lcdLines: ['', ''],
    lcdCursor: [0, 0],
    lcdInitialized: false,
    serialLineBuffer: '',
    logs: [],
    uartRx: [],
    softPorts: new Map(),
    i2c: { address: null, masterTx: null, txAddress: null, rx: [], slaveTx: [], onReceive: null, onRequest: null },
    spi: { mode: null, spcr: 0, spdr: 0, spif: false, interruptEnabled: false },
    radios: new Map(),
  };
}

interface Session {
  codeKey: string;
  clockMs: number;
  lastTick: number;
  pins: Map<string, PinRuntime>; // `${mcuCompId}:${pinNumber}`
  mcus: Map<string, McuState>; // by MCU component id
  servoAngleByComp: Map<string, number>;
  motorSpeedByComp: Map<string, number>; // -1..1 signed ratio
  trigHighSeen: Set<string>; // hc-sr04 comp ids whose trig went HIGH
  trigReady: Set<string>; // trig completed a HIGH->LOW pulse
  pirHoldUntilByComp: Map<string, number>; // PIR comp id -> virtual ms OUT stays HIGH
  rfidByComp: Map<string, { tapCounter: number; readDone: boolean; halted: boolean }>;
  keypadByComp: Map<string, number>; // last pressCounter delivered
  tankLevelByComp: Map<string, number>; // pump tank fill 0-100%
  maxBeatByComp: Map<string, number>; // last beat index delivered
  dfByComp: Map<string, { track: number; playing: boolean; paused: boolean; volume: number; nonce: number; folder: number }>;
  btByComp: Map<string, { tx: number; rx: number; lastMs: number }>; // HC-05 activity
  /** GY-87 tilt tracking: last angles seen + derived gyro rates. */
  mqPoweredSinceByComp: Map<string, number>; // MQ heater warm-up start (virtual ms)
  gy87ByComp: Map<string, {
    pitchDeg: number; rollDeg: number; yawDeg: number;
    lastSeenMs: number; lastChangeMs: number; rates: Gy87Rates;
  }>;
}

let session: Session | null = null;

function freshSession(codeKey: string): Session {
  return {
    codeKey,
    clockMs: 0,
    lastTick: -1,
    pins: new Map(),
    mcus: new Map(),
    servoAngleByComp: new Map(),
    motorSpeedByComp: new Map(),
    trigHighSeen: new Set(),
    trigReady: new Set(),
    pirHoldUntilByComp: new Map(),
    rfidByComp: new Map(),
    keypadByComp: new Map(),
    tankLevelByComp: new Map(),
    maxBeatByComp: new Map(),
    dfByComp: new Map(),
    btByComp: new Map(),
    mqPoweredSinceByComp: new Map(),
    gy87ByComp: new Map(),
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
  mcuPinsByMcu: Record<string, Record<string, McuPinState>>;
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
    // Every MCU on the canvas runs its own sketch. sketches is keyed by
    // component id; userCode stays the first MCU's sketch so older
    // projects/callers with a single code string keep working.
    const mcuComps = env.components.filter((c) => isMcu(c.defId));
    const codeFor = (mcu: Comp, index: number): string =>
      env.sketches?.[mcu.id] ?? (index === 0 ? env.userCode ?? '' : '');
    const codeKey = mcuComps.map((m, i) => `${m.id}\0${codeFor(m, i)}`).join('\0\0');
    if (!session || env.simulationTick === 0) {
      session = freshSession(codeKey);
    }
    const s = session;
    s.codeKey = codeKey;
    // Editing one board's sketch reboots only that board: the other
    // boards keep running (their counters, buffers and pins survive),
    // like reflashing one Arduino on a bench with several.
    for (const [index, mcu] of mcuComps.entries()) {
      const existing = s.mcus.get(mcu.id);
      if (existing && existing.code !== codeFor(mcu, index)) {
        s.mcus.set(mcu.id, freshMcuState(codeFor(mcu, index)));
        for (const key of [...s.pins.keys()]) {
          if (splitPinKey(key)[0] === mcu.id) s.pins.delete(key);
        }
      }
    }
    const stepMs = env.stepMs ?? 150;

    // Per-MCU state, created on first sight (buffers exist before setup()
    // runs, so bytes sent to a board that is still booting are not lost).
    const mcuStates = new Map<string, McuState>();
    mcuComps.forEach((mcu, i) => {
      let st = s.mcus.get(mcu.id);
      if (!st) {
        st = freshMcuState(codeFor(mcu, i));
        s.mcus.set(mcu.id, st);
      }
      st.logs = [];
      mcuStates.set(mcu.id, st);
    });
    const primaryMcu = mcuComps[0];
    const primaryState = primaryMcu ? mcuStates.get(primaryMcu.id) : undefined;

    // Text typed into a board's Serial Monitor lands in its RX buffer,
    // exactly like bytes arriving on the RX wire.
    if (env.serialInputByMcu) {
      for (const [mcuId, text] of Object.entries(env.serialInputByMcu)) {
        const st = mcuStates.get(mcuId);
        if (st && text) pushBytes(st.uartRx, [...new TextEncoder().encode(text)]);
      }
    }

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

    /* -------- wire-level routing between boards (UART / I2C / SPI) ----- */
    // Two pins are connected when they share an electrical net that is not
    // the ground reference (TX shorted to GND must not "reach" an RX that
    // is also tied to GND). Breadboard ties count, like real hardware.
    const pinsConnected = (aComp: string, aPinId: string, bComp: string, bPinId: string): boolean => {
      const circuit = ensureSolved();
      const root = circuit.rootOf(aComp, aPinId);
      return root !== circuit.referenceRoot && root === circuit.rootOf(bComp, bPinId);
    };
    const pinIdOf = (mcu: Comp, pin: number) => mcuPinIdForNumber(mcu.defId, pin);

    // Deliver UART bytes from one board's TX pin to every RX input wired
    // to it: another board's hardware RX (Uno D0) or a begun
    // SoftwareSerial RX pin. No wire, no bytes — that is the whole point.
    const deliverUart = (fromMcu: Comp, fromTxPin: number, bytes: number[]): void => {
      if (!bytes.length) return;
      const txPinId = pinIdOf(fromMcu, fromTxPin);
      if (!txPinId) return;
      for (const target of mcuComps) {
        const targetState = mcuStates.get(target.id)!;
        // Hardware UART RX is D0 on Uno (ESP32 catalog pins have no UART).
        if (target.defId === 'arduino-uno' && !(target.id === fromMcu.id && fromTxPin === 0)) {
          if (pinsConnected(fromMcu.id, txPinId, target.id, 'd0')) {
            pushBytes(targetState.uartRx, bytes);
          }
        }
        for (const port of targetState.softPorts.values()) {
          if (target.id === fromMcu.id && port.rxPin === fromTxPin) continue;
          const rxPinId = pinIdOf(target, port.rxPin);
          if (rxPinId && pinsConnected(fromMcu.id, txPinId, target.id, rxPinId)) {
            pushBytes(port.rx, bytes);
          }
        }
      }
    };

    // I2C bus pins per board type (Uno A4/A5, ESP32 D21/D22).
    const i2cPins = (mcu: Comp): [string, string] =>
      mcu.defId === 'esp32-devkit' ? ['d21', 'd22'] : ['a4', 'a5'];
    // The slave board answering `address` on the wired SDA/SCL bus, if any.
    const findI2cSlave = (master: Comp, address: number): { comp: Comp; state: McuState } | null => {
      const [sda, scl] = i2cPins(master);
      for (const candidate of mcuComps) {
        if (candidate.id === master.id) continue;
        const state = mcuStates.get(candidate.id)!;
        if (state.i2c.address !== address) continue;
        const [cSda, cScl] = i2cPins(candidate);
        if (pinsConnected(master.id, sda, candidate.id, cSda) &&
            pinsConnected(master.id, scl, candidate.id, cScl)) {
          return { comp: candidate, state };
        }
      }
      return null;
    };
    let i2cDepth = 0; // onReceive -> reply -> onReceive recursion guard

    // SPI slave wired to this master: MOSI->MOSI, MISO->MISO, SCK->SCK and
    // SS (D10) -> slave SS, with the slave actually in SPI slave mode.
    const findSpiSlave = (master: Comp): { comp: Comp; state: McuState } | null => {
      for (const candidate of mcuComps) {
        if (candidate.id === master.id || candidate.defId !== 'arduino-uno') continue;
        const state = mcuStates.get(candidate.id)!;
        if (state.spi.mode !== 'slave') continue;
        if (pinsConnected(master.id, 'd11', candidate.id, 'd11') &&
            pinsConnected(master.id, 'd12', candidate.id, 'd12') &&
            pinsConnected(master.id, 'd13', candidate.id, 'd13') &&
            pinsConnected(master.id, 'd10', candidate.id, 'd10')) {
          return { comp: candidate, state };
        }
      }
      return null;
    };
    let spiDepth = 0;

    /* ------------------- wireless routing (nRF / HC-05) ---------------- */
    const circuitVoltage: PinVoltage = (compId, pinId) =>
      ensureSolved().netVoltage(`${compId}:${pinId}`);
    const circuitRootOf: RootOf = (compId, pinId) => ensureSolved().rootOf(compId, pinId);

    const radioStateFor = (st: McuState, cePin: number, csnPin: number): RadioState => {
      const key = `${cePin}:${csnPin}`;
      let radio = st.radios.get(key);
      if (!radio) {
        radio = {
          cePin, csnPin, moduleId: null, begun: false, listening: false,
          poweredDown: false, channel: null, writingAddress: null,
          readingAddresses: new Map(), propChannelSeen: null, propAddressSeen: null,
          rxQueue: [], paLevel: 1, dataRate: 0,
          autoAck: true, txCount: 0, rxCount: 0, lastTxMs: -1, lastRxMs: -1,
          warned: false,
        };
        st.radios.set(key, radio);
      }
      return radio;
    };
    /** The nRF module whose CE/CSN nets land on this board's CE/CSN pins. */
    const resolveNrfModule = (mcu: Comp, radio: RadioState): Comp | null => {
      const ceId = pinIdOf(mcu, radio.cePin);
      const csnId = pinIdOf(mcu, radio.csnPin);
      if (!ceId || !csnId) return null;
      const circuit = ensureSolved();
      const ceRoot = circuit.rootOf(mcu.id, ceId);
      const csnRoot = circuit.rootOf(mcu.id, csnId);
      const found = env.components.find((c) => c.defId === 'nrf24l01' &&
        circuit.rootOf(c.id, 'ce') === ceRoot &&
        circuit.rootOf(c.id, 'csn') === csnRoot &&
        ceRoot !== circuit.referenceRoot && csnRoot !== circuit.referenceRoot) ?? null;
      radio.moduleId = found?.id ?? null;
      return found;
    };
    /** Module + wiring/power verdict for one radio right now. */
    const radioReady = (mcu: Comp, radio: RadioState): { comp: Comp | null; problem: string | null } => {
      const comp = resolveNrfModule(mcu, radio);
      if (!comp) {
        return { comp: null, problem: `No nRF24L01 wired to CE=D${radio.cePin} / CSN=D${radio.csnPin} — check the CE/CSN wires match RF24 radio(CE, CSN).` };
      }
      return { comp, problem: nrfWiringProblem(env, circuitRootOf, circuitVoltage, mcu, comp) };
    };

    /**
     * HC-05: bytes leaving an Arduino TX pin wired to a module RXD travel
     * over Bluetooth to the paired module and out of its TXD into whichever
     * Arduino RX input (hardware D0 or a SoftwareSerial RX pin) is wired
     * to it. Unpaired / unpowered / uncrossed = the bytes go nowhere.
     */
    const deliverBluetooth = (fromMcu: Comp, fromTxPin: number, bytes: number[]): void => {
      if (!bytes.length) return;
      const txPinId = pinIdOf(fromMcu, fromTxPin);
      if (!txPinId) return;
      const circuit = ensureSolved();
      const txRoot = circuit.rootOf(fromMcu.id, txPinId);
      if (txRoot === circuit.referenceRoot) return;
      for (const mod of env.components) {
        if (mod.defId !== 'hc05-bluetooth') continue;
        if (circuit.rootOf(mod.id, 'rxd') !== txRoot) continue;
        if (!hc05Supply(circuitVoltage, mod).ok || !hc05Enabled(circuitVoltage, mod)) continue;
        if (circuit.rootOf(mod.id, 'gnd') !== mcuGndRoot(circuitRootOf, fromMcu)) continue;
        const partner = hc05LinkedPartner(env, circuitVoltage, mod);
        if (!partner) continue; // searching: nobody paired, data is lost
        const partnerTxRoot = circuit.rootOf(partner.id, 'txd');
        if (partnerTxRoot === circuit.referenceRoot) continue;
        let delivered = false;
        for (const target of mcuComps) {
          const targetState = mcuStates.get(target.id)!;
          if (circuit.rootOf(partner.id, 'gnd') !== mcuGndRoot(circuitRootOf, target)) continue;
          if (target.defId === 'arduino-uno' &&
              circuit.rootOf(target.id, 'd0') === partnerTxRoot) {
            pushBytes(targetState.uartRx, bytes);
            delivered = true;
          }
          for (const port of targetState.softPorts.values()) {
            const rxPinId = pinIdOf(target, port.rxPin);
            if (rxPinId && circuit.rootOf(target.id, rxPinId) === partnerTxRoot) {
              pushBytes(port.rx, bytes);
              delivered = true;
            }
          }
        }
        if (delivered) {
          const tx = s.btByComp.get(mod.id) ?? { tx: 0, rx: 0, lastMs: -1 };
          tx.tx += bytes.length; tx.lastMs = s.clockMs;
          s.btByComp.set(mod.id, tx);
          const rx = s.btByComp.get(partner.id) ?? { tx: 0, rx: 0, lastMs: -1 };
          rx.rx += bytes.length; rx.lastMs = s.clockMs;
          s.btByComp.set(partner.id, rx);
        }
      }
    };

    /* ------------------------- per-MCU host --------------------------- */
    const makeHost = (mcu: Comp, st: McuState): ArduinoHost => {
      const logicV = mcuLogicVoltage(mcu.defId);
      const pinRuntime = (pin: number): PinRuntime => {
        const key = `${mcu.id}:${pin}`;
        let rt = s.pins.get(key);
        if (!rt) {
          rt = { mode: 'INPUT', outputValue: 0, pwmValue: -1 };
          s.pins.set(key, rt);
        }
        return rt;
      };
      const pinNetVoltage = (pin: number): number | null => {
        const pinId = pinIdOf(mcu, pin);
        if (!pinId) return null;
        return ensureSolved().netVoltage(`${mcu.id}:${pinId}`);
      };
      // Pin levels are measured against THIS board's ground. Two boards
      // talking wirelessly (nRF24/HC-05) share no ground wire, so the
      // other board's nets float at an arbitrary offset from the solver
      // reference — only the difference to its own GND is meaningful.
      const ownGndVoltage = (): number =>
        ensureSolved().netVoltage(`${mcu.id}:${mcu.defId === 'arduino-uno' ? 'gnd-1' : 'gnd-l'}`);
      const findSensorOnPin = (defId: string, signalPinId: string, pin: number): Comp | null => {
        const mcuPinId = pinIdOf(mcu, pin);
        if (!mcuPinId) return null;
        const circuit = ensureSolved();
        const pinRoot = circuit.rootOf(mcu.id, mcuPinId);
        for (const comp of env.components) {
          if (comp.defId !== defId) continue;
          if (circuit.rootOf(comp.id, signalPinId) === pinRoot) return comp;
        }
        return null;
      };
      const softPort = (rxPin: number, txPin: number) => {
        const key = `${rxPin}:${txPin}`;
        let port = st.softPorts.get(key);
        if (!port) {
          port = { rxPin, txPin, rx: [] };
          st.softPorts.set(key, port);
        }
        return port;
      };

      return {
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
          const circuit = ensureSolved();
          const mcuPinId = pinIdOf(mcu, pin);
          if (mcuPinId) {
            const root = circuit.rootOf(mcu.id, mcuPinId);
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
        },
        digitalRead(pin) {
          const rt = pinRuntime(pin);
          if (rt.mode === 'OUTPUT') return rt.outputValue;
          const voltage = pinNetVoltage(pin);
          if (voltage === null) return 0;
          return voltage - ownGndVoltage() > logicV * 0.5 ? 1 : 0;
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
          const analogPin = mcu.defId === 'arduino-uno' && pin >= 0 && pin <= 5 ? pin + 14 : pin;
          const voltage = pinNetVoltage(analogPin);
          if (voltage === null) return 0;
          const adcMax = mcu.defId === 'esp32-devkit' ? 4095 : 1023;
          return Math.round(clamp((voltage - ownGndVoltage()) / logicV, 0, 1) * adcMax);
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
          st.toneByPin.set(pin, { freq, untilMs: durationMs && durationMs > 0 ? s.clockMs + durationMs : Infinity });
          const rt = pinRuntime(pin);
          rt.mode = 'OUTPUT';
          rt.outputValue = freq > 0 ? 1 : 0;
          dirty = true;
        },
        noTone(pin) {
          st.toneByPin.delete(pin);
          pinRuntime(pin).outputValue = 0;
          dirty = true;
        },
        serialBegin(baud) {
          st.baudRate = baud;
          // Real UART pins: TX (D1) is an output idling HIGH, RX (D0) input.
          if (mcu.defId === 'arduino-uno') {
            const tx = pinRuntime(1);
            tx.mode = 'OUTPUT'; tx.outputValue = 1; tx.pwmValue = -1;
            pinRuntime(0).mode = 'INPUT';
            dirty = true;
          }
        },
        serialPrint(text, newline) {
          st.serialLineBuffer += text;
          if (newline) {
            const message = st.serialLineBuffer;
            st.serialLineBuffer = '';
            if (message.trim().length > 0 && st.logs.length < 40) {
              st.logs.push({ timestamp: new Date().toLocaleTimeString(), level: 'info', message });
            }
          }
        },
        serialAvailable() {
          return st.uartRx.length;
        },
        serialWriteBytes(bytes) {
          // Onto the TX wire (D1): reaches only RX pins actually wired to
          // it — or an HC-05 RXD wired to it, over Bluetooth to its pair.
          if (mcu.defId === 'arduino-uno') {
            deliverUart(mcu, 1, bytes);
            deliverBluetooth(mcu, 1, bytes);
          }
        },
        serialRead() {
          return st.uartRx.length ? st.uartRx.shift()! : -1;
        },
        serialPeek() {
          return st.uartRx.length ? st.uartRx[0] : -1;
        },
        softSerialBegin(rxPin, txPin, _baud) {
          softPort(rxPin, txPin);
          const tx = pinRuntime(txPin);
          tx.mode = 'OUTPUT'; tx.outputValue = 1; tx.pwmValue = -1;
          pinRuntime(rxPin).mode = 'INPUT';
          dirty = true;
        },
        softSerialWrite(rxPin, txPin, bytes) {
          softPort(rxPin, txPin);
          deliverUart(mcu, txPin, bytes);
          // TX pin wired to an HC-05 RXD: over Bluetooth to the paired
          // module's Arduino. This is how HC-05 sketches talk.
          deliverBluetooth(mcu, txPin, bytes);
        },
        softSerialAvailable(rxPin, txPin) {
          return softPort(rxPin, txPin).rx.length;
        },
        softSerialRead(rxPin, txPin) {
          const port = softPort(rxPin, txPin);
          return port.rx.length ? port.rx.shift()! : -1;
        },
        softSerialPeek(rxPin, txPin) {
          const port = softPort(rxPin, txPin);
          return port.rx.length ? port.rx[0] : -1;
        },
        wireBegin(address) {
          st.i2c.address = address === undefined ? null : address & 0x7f;
          // Wire enables the internal pull-ups on SDA/SCL (Uno A4/A5).
          if (mcu.defId === 'arduino-uno') {
            pinRuntime(18).mode = 'INPUT_PULLUP';
            pinRuntime(19).mode = 'INPUT_PULLUP';
            dirty = true;
          }
        },
        wireBeginTransmission(address) {
          st.i2c.masterTx = [];
          st.i2c.txAddress = address & 0x7f;
        },
        wireWrite(bytes) {
          if (st.i2c.masterTx) {
            pushBytes(st.i2c.masterTx, bytes);
          } else {
            // Inside onRequest (or preloaded): bytes for the master's
            // next requestFrom.
            pushBytes(st.i2c.slaveTx, bytes);
          }
          return bytes.length;
        },
        wireEndTransmission() {
          const address = st.i2c.txAddress;
          const bytes = st.i2c.masterTx ?? [];
          st.i2c.masterTx = null;
          if (address === null || i2cDepth >= 8) return 2; // NACK
          const slave = findI2cSlave(mcu, address);
          if (!slave) return 2; // nobody ACKed: wrong address or unwired bus
          pushBytes(slave.state.i2c.rx, bytes);
          if (slave.state.i2c.onReceive) {
            i2cDepth++;
            try { slave.state.i2c.onReceive(bytes.length); } finally { i2cDepth--; }
          }
          return 0;
        },
        wireRequestFrom(address, quantity) {
          if (i2cDepth >= 8) return 0;
          const slave = findI2cSlave(mcu, address & 0x7f);
          if (!slave) return 0;
          slave.state.i2c.slaveTx = [];
          if (slave.state.i2c.onRequest) {
            i2cDepth++;
            try { slave.state.i2c.onRequest(); } finally { i2cDepth--; }
          }
          const bytes = slave.state.i2c.slaveTx.splice(0, Math.max(0, quantity));
          pushBytes(st.i2c.rx, bytes);
          return bytes.length;
        },
        wireAvailable() {
          return st.i2c.rx.length;
        },
        wireRead() {
          return st.i2c.rx.length ? st.i2c.rx.shift()! : -1;
        },
        wirePeek() {
          return st.i2c.rx.length ? st.i2c.rx[0] : -1;
        },
        wireOnReceive(handler) {
          st.i2c.onReceive = handler;
        },
        wireOnRequest(handler) {
          st.i2c.onRequest = handler;
        },
        spiBegin() {
          // SPI.begin() = master: MOSI/SCK/SS outputs (SS idles HIGH),
          // MISO input. Slave mode is entered through SPCR, like AVR.
          st.spi.mode = 'master';
          st.spi.spcr |= (1 << 6) | (1 << 4); // SPE | MSTR
          if (mcu.defId === 'arduino-uno') {
            for (const pin of [11, 13]) { const rt = pinRuntime(pin); rt.mode = 'OUTPUT'; rt.outputValue = 0; rt.pwmValue = -1; }
            const ss = pinRuntime(10); ss.mode = 'OUTPUT'; ss.outputValue = 1; ss.pwmValue = -1;
            pinRuntime(12).mode = 'INPUT';
            dirty = true;
          }
        },
        spiEnd() {
          st.spi.mode = null;
          st.spi.spcr &= ~(1 << 6);
        },
        spiTransfer(byte) {
          if (mcu.defId !== 'arduino-uno' || spiDepth >= 8) return 0xff;
          const slave = findSpiSlave(mcu);
          if (!slave) return 0xff; // MISO floats: nothing wired/answering
          // SS held HIGH = slave not selected, MISO stays high-impedance.
          const ss = s.pins.get(`${mcu.id}:10`);
          if (ss && ss.mode === 'OUTPUT' && ss.outputValue === 1) return 0xff;
          // Full duplex: the byte shifted in is what the slave had loaded
          // in SPDR before this transfer; the sent byte lands in its SPDR
          // and its ISR runs (and may load the next reply).
          const received = slave.state.spi.spdr & 0xff;
          slave.state.spi.spdr = byte & 0xff;
          slave.state.spi.spif = true;
          if (slave.state.spi.interruptEnabled && slave.state.runtime) {
            spiDepth++;
            try { slave.state.runtime.invokeSpiInterrupt(); } finally { spiDepth--; }
          }
          return received;
        },
        spiAttachInterrupt() {
          st.spi.interruptEnabled = true;
          st.spi.spcr |= 1 << 7; // SPIE
        },
        spiRegisterRead(name) {
          if (name === 'SPDR') {
            const value = st.spi.spdr & 0xff;
            st.spi.spif = false; // reading SPDR clears SPIF (after SPSR read)
            return value;
          }
          if (name === 'SPSR') return st.spi.spif ? (1 << 7) : 0;
          return st.spi.spcr & 0xff;
        },
        spiRegisterWrite(name, value) {
          if (name === 'SPDR') { st.spi.spdr = value & 0xff; return; }
          if (name === 'SPSR') return; // mostly read-only
          st.spi.spcr = value & 0xff;
          const enabled = (value & (1 << 6)) !== 0; // SPE
          const master = (value & (1 << 4)) !== 0; // MSTR
          st.spi.interruptEnabled = (value & (1 << 7)) !== 0; // SPIE
          st.spi.mode = !enabled ? null : master ? 'master' : 'slave';
          if (enabled && !master && mcu.defId === 'arduino-uno') {
            // Slave pin directions: MOSI/SCK/SS inputs, MISO output.
            for (const pin of [11, 13, 10]) pinRuntime(pin).mode = 'INPUT';
            const miso = pinRuntime(12); miso.mode = 'OUTPUT'; miso.outputValue = 0; miso.pwmValue = -1;
            dirty = true;
          }
        },
        radioBegin(cePin, csnPin) {
          const radio = radioStateFor(st, cePin, csnPin);
          radio.begun = true;
          radio.poweredDown = false;
          // Real library drives CE/CSN + SPI pins as outputs.
          if (mcu.defId === 'arduino-uno') {
            for (const pin of [cePin, csnPin, 11, 13]) {
              const rt = pinRuntime(pin);
              rt.mode = 'OUTPUT'; rt.pwmValue = -1;
              if (pin === csnPin) rt.outputValue = 1;
            }
            pinRuntime(12).mode = 'INPUT';
            dirty = true;
          }
          const { problem } = radioReady(mcu, radio);
          if (problem && !radio.warned) {
            radio.warned = true;
            st.logs.push({
              timestamp: new Date().toLocaleTimeString(), level: 'warn',
              message: `radio.begin() failed: ${problem}`,
            });
          }
          return problem === null;
        },
        radioSetChannel(cePin, csnPin, channel) {
          radioStateFor(st, cePin, csnPin).channel = clamp(Math.trunc(channel), 0, 125);
        },
        radioOpenWritingPipe(cePin, csnPin, address) {
          radioStateFor(st, cePin, csnPin).writingAddress = address;
        },
        radioOpenReadingPipe(cePin, csnPin, pipe, address) {
          radioStateFor(st, cePin, csnPin).readingAddresses.set(clamp(pipe, 0, 5), address);
        },
        radioCloseReadingPipe(cePin, csnPin, pipe) {
          radioStateFor(st, cePin, csnPin).readingAddresses.delete(clamp(pipe, 0, 5));
        },
        radioStartListening(cePin, csnPin, listening) {
          const radio = radioStateFor(st, cePin, csnPin);
          radio.listening = listening;
          resolveNrfModule(mcu, radio);
        },
        radioWrite(cePin, csnPin, packet) {
          const radio = radioStateFor(st, cePin, csnPin);
          const { comp, problem } = radioReady(mcu, radio);
          // No begin(), powered down, still listening, unwired or 5V on
          // VCC: the packet never leaves the module.
          if (!comp || problem || !radio.begun || radio.poweredDown || radio.listening) return false;
          const channel = radioChannel(radio, comp);
          const address = radioWritingAddress(radio, comp);
          let acked = false;
          for (const otherMcu of mcuComps) {
            const otherState = mcuStates.get(otherMcu.id)!;
            for (const other of otherState.radios.values()) {
              if (other === radio || !other.begun || !other.listening || other.poweredDown) continue;
              const target = radioReady(otherMcu, other);
              if (!target.comp || target.problem || target.comp.id === comp.id) continue;
              if (radioChannel(other, target.comp) !== channel) continue;
              if (!radioReadingAddresses(other, target.comp).includes(address)) continue;
              if (other.rxQueue.length < 6) {
                other.rxQueue.push({
                  bytes: [...packet.bytes],
                  values: packet.values ? [...packet.values] : undefined,
                  isFloat: packet.isFloat,
                });
              }
              other.lastRxMs = s.clockMs;
              acked = true;
            }
          }
          radio.txCount++;
          radio.lastTxMs = s.clockMs;
          // Real write() returns true only when a receiver ACKs.
          return acked;
        },
        radioAvailable(cePin, csnPin) {
          const radio = radioStateFor(st, cePin, csnPin);
          const { comp, problem } = radioReady(mcu, radio);
          return Boolean(comp && !problem && radio.begun && radio.listening &&
            !radio.poweredDown && radio.rxQueue.length > 0);
        },
        radioRead(cePin, csnPin) {
          const radio = radioStateFor(st, cePin, csnPin);
          const { comp, problem } = radioReady(mcu, radio);
          if (!comp || problem || !radio.begun || !radio.listening || radio.poweredDown) return null;
          const packet = radio.rxQueue.shift() ?? null;
          if (packet) radio.rxCount++;
          return packet;
        },
        radioConfig(cePin, csnPin, action, arg) {
          const radio = radioStateFor(st, cePin, csnPin);
          switch (action) {
            case 'setPALevel': radio.paLevel = clamp(Math.trunc(arg ?? 1), 0, 3); return radio.paLevel;
            case 'getPALevel': return radio.paLevel;
            case 'getChannel': {
              const { comp } = radioReady(mcu, radio);
              return comp ? radioChannel(radio, comp) : (radio.channel ?? 76);
            }
            case 'setDataRate': radio.dataRate = clamp(Math.trunc(arg ?? 0), 0, 2); return 1;
            case 'setAutoAck': radio.autoAck = Boolean(arg); return 0;
            case 'powerUp': radio.poweredDown = false; return 0;
            case 'powerDown': radio.poweredDown = true; return 0;
            case 'isChipConnected': {
              const { comp, problem } = radioReady(mcu, radio);
              return comp && !problem ? 1 : 0;
            }
            case 'flush_rx': radio.rxQueue = []; return 0;
            case 'printDetails': {
              const { comp, problem } = radioReady(mcu, radio);
              const message = comp && !problem
                ? `nRF24L01 channel=${radioChannel(radio, comp)} writing=${radioWritingAddress(radio, comp)} reading=${radioReadingAddresses(radio, comp).join(',')} listening=${radio.listening ? 'yes' : 'no'}`
                : `nRF24L01 not responding: ${problem}`;
              st.logs.push({ timestamp: new Date().toLocaleTimeString(), level: 'info', message });
              return 0;
            }
            default: return 0; // setRetries/setCRCLength/... accepted
          }
        },
        interruptPinLevel(pin) {
          const pinId = pinIdOf(mcu, pin);
          if (!pinId) return null;
          // Nothing wired to this MCU pin: no net can drive it, no interrupt.
          const wired = env.wires.some((w) =>
            (w.fromComponentId === mcu.id && w.fromPinId === pinId) ||
            (w.toComponentId === mcu.id && w.toPinId === pinId));
          if (!wired) return null;
          const voltage = pinNetVoltage(pin);
          if (voltage === null) return null;
          return voltage - ownGndVoltage() > logicV * 0.5 ? 1 : 0;
        },
        nowMs() {
          return s.clockMs;
        },
        servoAttach(pin) {
          if (!st.servoCommandByPin.has(pin)) st.servoCommandByPin.set(pin, 90);
          pinRuntime(pin).mode = 'OUTPUT';
          dirty = true;
        },
        servoWrite(pin, angle) {
          st.servoCommandByPin.set(pin, clamp(angle, 0, 180));
          dirty = true;
        },
        servoWriteMicroseconds(pin, us) {
          st.servoCommandByPin.set(pin, clamp((us - 544) / (2400 - 544) * 180, 0, 180));
          dirty = true;
        },
        servoDetach(pin) {
          st.servoCommandByPin.delete(pin);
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
          const ssId = pinIdOf(mcu, ssPin);
          const rstId = pinIdOf(mcu, rstPin);
          if (!ssId || !rstId) return null;
          const circuit = ensureSolved();
          const reader = env.components.find((c) => c.defId === 'rfid-rc522' &&
            circuit.rootOf(c.id, 'sda') === circuit.rootOf(mcu.id, ssId));
          if (!reader) return null;
          const wiredTo = (pinId: string, mcuPinId: string) =>
            circuit.rootOf(reader.id, pinId) === circuit.rootOf(mcu.id, mcuPinId);
          const spiOk = wiredTo('sck', 'd13') && wiredTo('mosi', 'd11') && wiredTo('miso', 'd12') &&
            circuit.rootOf(reader.id, 'rst') === circuit.rootOf(mcu.id, rstId);
          const v33 = circuit.netVoltage(`${reader.id}:vcc33`) - circuit.netVoltage(`${reader.id}:gnd`);
          const powerOk = v33 >= 2.7 && v33 <= 3.6;
          const p = reader.properties || {};
          const card = rfidSelectedCard(p);
          const tapCounter = Number(p.tapCounter ?? 0);
          let rst = s.rfidByComp.get(reader.id);
          if (!rst || rst.tapCounter !== tapCounter) {
            rst = { tapCounter, readDone: false, halted: false };
            s.rfidByComp.set(reader.id, rst);
          }
          const present = Boolean(p.cardPresent) && Boolean(card) && spiOk && powerOk;
          if (action === 'isNew') return present && !rst.readDone && !rst.halted ? 1 : 0;
          if (action === 'read') {
            if (!present || rst.halted) return null;
            rst.readDone = true;
            return rfidUidBytes(card!.uid);
          }
          if (action === 'halt') { rst.halted = true; return 0; }
          return spiOk && powerOk ? 1 : 0; // init
        },
        dfplayer(serialRxPin, serialTxPin, action, arg, arg2) {
          const rxId = pinIdOf(mcu, serialRxPin);
          const txId = pinIdOf(mcu, serialTxPin);
          if (!rxId || !txId) return null;
          const circuit = ensureSolved();
          // DFPlayer TX -> Arduino RX pin, DFPlayer RX -> Arduino TX pin.
          const player = env.components.find((c) => c.defId === 'dfplayer-mini' &&
            circuit.rootOf(c.id, 'tx') === circuit.rootOf(mcu.id, rxId) &&
            circuit.rootOf(c.id, 'rx') === circuit.rootOf(mcu.id, txId));
          if (!player) {
            const msg = 'DFPlayer: no crossed TX/RX wiring to the Arduino pins in code — cross TX→RX and RX→TX.';
            if (!st.logs.some((l) => l.message === msg)) st.logs.push({ timestamp: new Date().toLocaleTimeString(), level: 'warn', message: msg });
            return null;
          }
          const v = circuit.netVoltage(`${player.id}:vcc`) - circuit.netVoltage(`${player.id}:gnd`);
          if (v < 3) {
            const msg = 'DFPlayer: no power — wire VCC (5V) and GND.';
            if (!st.logs.some((l) => l.message === msg)) st.logs.push({ timestamp: new Date().toLocaleTimeString(), level: 'warn', message: msg });
            return null;
          }
          let df = s.dfByComp.get(player.id);
          if (!df) { df = { track: 1, playing: false, paused: false, volume: 20, nonce: 0, folder: 1 }; s.dfByComp.set(player.id, df); }
          const trackCount = Math.max(1, Math.trunc(Number(player.properties?.trackCount ?? 2)) || 2);
          const startTrack = (t: number) => {
            const track = clamp(Math.trunc(t) || 1, 1, trackCount);
            if (!df!.playing || df!.paused || df!.track !== track) df!.nonce++;
            df!.track = track; df!.playing = true; df!.paused = false;
          };
          switch (action) {
            case 'begin': return 1;
            case 'volume': df.volume = clamp(Math.trunc(arg ?? 20), 0, 30); return df.volume;
            case 'play': startTrack(arg ?? 1); return df.track;
            case 'playFolder': df.folder = Math.max(1, Math.trunc(arg ?? 1)); startTrack(arg2 ?? 1); return df.track;
            case 'next': startTrack(df.track >= trackCount ? 1 : df.track + 1); return df.track;
            case 'previous': startTrack(df.track <= 1 ? trackCount : df.track - 1); return df.track;
            case 'pause': if (df.playing) df.paused = true; return 1;
            case 'start': if (df.playing && df.paused) { df.paused = false; df.nonce++; } else if (!df.playing) startTrack(df.track); return 1;
            case 'stop': df.playing = false; df.paused = false; return 1;
            default: return 1;
          }
        },
        keypad(rowPins, colPins) {
          const circuit = ensureSolved();
          // The pad whose pressed key's row/column are wired to THIS board.
          for (const pad of env.components.filter((c) => c.defId === 'keypad-4x4')) {
            const key = String(pad.properties?.pressedKey || '');
            if (!key) continue;
            let row = -1; let col = -1;
            KEYPAD_LAYOUT.forEach((r, ri) => r.forEach((k, ci) => { if (k === key) { row = ri; col = ci; } }));
            if (row < 0) continue;
            const rowMcuId = pinIdOf(mcu, rowPins[row]);
            const colMcuId = pinIdOf(mcu, colPins[col]);
            if (!rowMcuId || !colMcuId) continue;
            const wired = circuit.rootOf(pad.id, `r${row + 1}`) === circuit.rootOf(mcu.id, rowMcuId) &&
              circuit.rootOf(pad.id, `c${col + 1}`) === circuit.rootOf(mcu.id, colMcuId);
            if (!wired) continue;
            const counter = Number(pad.properties?.pressCounter ?? 0);
            if (s.keypadByComp.get(pad.id) === counter) return 0; // one getKey per press
            s.keypadByComp.set(pad.id, counter);
            return key.charCodeAt(0);
          }
          return 0;
        },
        max30102(action) {
          const circuit = ensureSolved();
          // The oximeter wired to THIS board's I2C pins (A4/A5 on Uno).
          const [sdaPin, sclPin] = i2cPins(mcu);
          const sensor = env.components.find((c) => c.defId === 'max30102-oximeter' &&
            circuit.rootOf(c.id, 'sda') === circuit.rootOf(mcu.id, sdaPin) &&
            circuit.rootOf(c.id, 'scl') === circuit.rootOf(mcu.id, sclPin));
          if (!sensor) return 0;
          const v = circuit.netVoltage(`${sensor.id}:vin`) - circuit.netVoltage(`${sensor.id}:gnd`);
          if (v < 3 || v > 5.6) return 0;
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
        gy87Read() {
          const circuit = ensureSolved();
          // The GY-87 wired to THIS board's I2C pins (A4/A5, or the
          // top SDA/SCL header — same nets). Swapped SDA/SCL, missing
          // wires or no power = no chip answers, like real hardware.
          const [sdaPin, sclPin] = i2cPins(mcu);
          const sensor = env.components.find((c) => c.defId === 'gy87-imu' &&
            circuit.rootOf(c.id, 'sda') === circuit.rootOf(mcu.id, sdaPin) &&
            circuit.rootOf(c.id, 'scl') === circuit.rootOf(mcu.id, sclPin));
          if (!sensor) return null;
          const supply = gy87Supply(circuitVoltage, sensor);
          if (!supply.ok) return null;
          // Common ground with this board is required for I2C levels.
          if (circuit.rootOf(sensor.id, 'gnd') !== mcuGndRoot(circuitRootOf, mcu)) return null;
          const orientation = gy87OrientationFromProps(sensor.properties);
          const rates = gy87RatesFor(s, sensor, s.clockMs);
          const r = gy87Reading(orientation, rates);
          return {
            ax: r.ax, ay: r.ay, az: r.az,
            gx: r.gx, gy: r.gy, gz: r.gz,
            magX: r.magX, magY: r.magY, magZ: r.magZ,
            headingDeg: r.headingDeg,
            pressurePa: r.pressurePa,
            temperatureC: r.temperatureC,
            altitudeM: r.altitudeM,
            pitchDeg: r.pitchDeg, rollDeg: r.rollDeg, yawDeg: r.yawDeg,
          };
        },
        lcdInit(_address, _cols, _rows) {
          st.lcdInitialized = true;
        },
        lcdPrint(text) {
          const [col, row] = st.lcdCursor;
          const line = st.lcdLines[row] || '';
          const padded = line.padEnd(col, ' ');
          st.lcdLines[row] = (padded.slice(0, col) + text + padded.slice(col + text.length)).slice(0, 16);
          st.lcdCursor = [Math.min(16, col + text.length), row];
          dirty = true;
        },
        lcdSetCursor(col, row) {
          st.lcdCursor = [clamp(col, 0, 15), clamp(row, 0, 1)];
        },
        lcdClear() {
          st.lcdLines = ['', ''];
          st.lcdCursor = [0, 0];
          dirty = true;
        },
      };
    };

    /* ------------------- create + advance every sketch ----------------- */
    const hosts = new Map<string, ArduinoHost>();
    for (const mcu of mcuComps) {
      const st = mcuStates.get(mcu.id)!;
      const host = makeHost(mcu, st);
      hosts.set(mcu.id, host);
      if (st.code.trim().length === 0) continue;
      if (!st.runtime && !st.runtimeErrorReported) {
        try {
          st.runtime = new ArduinoRuntime(st.code, host);
          if (!st.runtime.hasSetupAndLoop) {
            st.logs.push({
              timestamp: new Date().toLocaleTimeString(),
              level: 'warn',
              message: 'Sketch has no setup()/loop() — nothing to run.',
            });
          }
        } catch (e) {
          const err = e instanceof SketchError ? e : new SketchError(String(e));
          st.logs.push({
            timestamp: new Date().toLocaleTimeString(),
            level: 'error',
            message: `Compile error${err.line ? ` (line ${err.line})` : ''}: ${err.message}`,
          });
          st.runtime = null;
          st.runtimeErrorReported = true;
        }
      }
      // The sketch must see the current components/wires/knobs, not the
      // snapshot from when it was first created (live slider changes).
      // Setting every host before any board advances also means a bus
      // callback into another board (Wire onReceive, SPI ISR) talks to
      // this tick's circuit, not a stale one.
      st.runtime?.setHost(host);
    }

    const advanceBoard = (mcu: Comp, untilMs: number): void => {
      const st = mcuStates.get(mcu.id)!;
      if (!st.runtime) return;
      // Interrupts sample the real wired nets: before the slice, so an
      // edge that arrived while loop() was suspended in delay() fires
      // now; after it, so edges the sketch itself drove (and the attach
      // baseline from setup()) are captured in the same tick.
      st.runtime.pollInterrupts(s.clockMs);
      st.runtime.advance(untilMs);
      st.runtime.pollInterrupts(s.clockMs);
      if (st.runtime.error && !st.runtimeErrorReported) {
        st.runtimeErrorReported = true;
        const err = st.runtime.error;
        st.logs.push({
          timestamp: new Date().toLocaleTimeString(),
          level: 'error',
          message: `Runtime error${err.line ? ` (line ${err.line})` : ''}: ${err.message}`,
        });
      }
    };

    // All boards share one virtual clock and advance in parallel over the
    // same window. While any board is still in setup() the window is
    // interleaved in small slices, so a slave's Wire.begin(address) /
    // onReceive registration lands before the master's first transmission
    // in the same window — like two boards powering up together.
    const booting = mcuComps.some((m) => {
      const rt = mcuStates.get(m.id)!.runtime;
      return rt !== null && !rt.hasStarted;
    });
    if (booting && mcuComps.length > 1) {
      const sliceMs = 10;
      for (let t = sliceMs; t <= stepMs; t += sliceMs) {
        for (const mcu of mcuComps) advanceBoard(mcu, s.clockMs + t);
      }
      const remainder = stepMs % sliceMs;
      if (remainder) for (const mcu of mcuComps) advanceBoard(mcu, s.clockMs + stepMs);
    } else {
      for (const mcu of mcuComps) advanceBoard(mcu, s.clockMs + stepMs);
    }
    s.clockMs += stepMs;
    s.lastTick = env.simulationTick;
    dirty = true;
    const circuit = ensureSolved();

    const serialLogsByMcu: CircuitSimulationResult['serialLogsByMcu'] = {};
    const baudRatesByMcu: CircuitSimulationResult['baudRatesByMcu'] = {};
    for (const mcu of mcuComps) {
      const st = mcuStates.get(mcu.id)!;
      serialLogsByMcu[mcu.id] = st.logs;
      baudRatesByMcu[mcu.id] = st.baudRate;
    }

    return {
      nets: circuit.nets,
      elementStates: circuit.elementStates,
      mcuPins: circuit.mcuPins,
      mcuPinsByMcu: circuit.mcuPinsByMcu,
      wireStates: circuit.wireStates,
      avometerReadout: circuit.avometerReadout,
      avometerReadouts: circuit.avometerReadouts,
      serialLogs: primaryState?.logs ?? [],
      serialLogsByMcu,
      baudRatesByMcu,
      warnings: circuit.warnings,
      isShortCircuit: circuit.isShortCircuit,
      detectedBaudRate: primaryState?.baudRate,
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

/** Append bytes to an RX buffer, dropping overflow like a real UART FIFO. */
function pushBytes(buffer: number[], bytes: number[]): void {
  for (const b of bytes) {
    if (buffer.length >= 256) break;
    buffer.push(b & 0xff);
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

/** MQ gas module model (MQ-2/135/7/3): ppm slider -> AO voltage
 *  (0..1000 ppm -> 0..5V so map(analogRead,0,1023,0,1000) reads ppm),
 *  DO comparator LOW at/above threshold, heater warm-up after power. */
export const MQ_VARIANTS: Record<string, string> = {
  'MQ-2': 'Smoke / LPG / methane', 'MQ-135': 'Air quality / CO2 / NH3',
  'MQ-7': 'Carbon monoxide (CO)', 'MQ-3': 'Alcohol vapour',
};
export function mqState(p: Record<string, any>) {
  const ppm = clamp(Number.isFinite(Number(p.sensorValue)) ? Number(p.sensorValue) : 120, 0, 1000);
  const thresholdPpm = clamp(Number.isFinite(Number(p.mqThresholdPpm)) ? Number(p.mqThresholdPpm) : 350, 0, 1000);
  const warmupSeconds = clamp(Number.isFinite(Number(p.mqWarmupSeconds)) ? Number(p.mqWarmupSeconds) : 20, 0, 300);
  const variant = MQ_VARIANTS[String(p.mqVariant)] ? String(p.mqVariant) : 'MQ-2';
  return { ppm, thresholdPpm, warmupSeconds, variant, gases: MQ_VARIANTS[variant] };
}
/** Warm-up fraction 0..1; records power-on, clears on real power loss. */
function mqWarmupFraction(compId: string, p: Record<string, any>, powered: boolean, powerKnown: boolean, s: Session): number {
  if (powerKnown && !powered) { s.mqPoweredSinceByComp.delete(compId); return 0; }
  if (!s.mqPoweredSinceByComp.has(compId)) s.mqPoweredSinceByComp.set(compId, s.clockMs);
  const { warmupSeconds } = mqState(p);
  if (warmupSeconds <= 0) return 1;
  return clamp((s.clockMs - (s.mqPoweredSinceByComp.get(compId) ?? s.clockMs)) / (warmupSeconds * 1000), 0, 1);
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
/** `${mcuCompId}:${pinNumber}` -> [mcuCompId, pinNumber] (ids may contain ':'). */
function splitPinKey(key: string): [string, number] {
  const idx = key.lastIndexOf(':');
  return [key.slice(0, idx), Number(key.slice(idx + 1))];
}
function pwmDutyForRoot(session: Session, env: SimulationEnvironmentInput, rootOfFn: (c: string, p: string) => string, targetRoot: string): number | null {
  const mcusById = new Map(env.components.filter((c) => isMcu(c.defId)).map((c) => [c.id, c]));
  for (const [key, rt] of session.pins.entries()) {
    if (rt.pwmValue < 0) continue;
    const [mcuId, pin] = splitPinKey(key);
    const mcu = mcusById.get(mcuId);
    if (!mcu) continue;
    const pinId = mcuPinIdForNumber(mcu.defId, pin);
    if (!pinId) continue;
    const mcuRoot = rootOfFn(mcu.id, pinId);
    if (mcuRoot === targetRoot) return rt.pwmValue / 255;
    // Trace through a series resistor (LED anode - resistor - PWM pin).
    for (const c of env.components) {
      if (c.defId !== 'resistor' && c.defId !== 'resistor-220' && c.defId !== 'resistor-10k') continue;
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
/* ------------------------- wireless modules ------------------------- */
/**
 * nRF24L01 + HC-05 model, shared by the host (code calls), the stamps
 * (STATE/IRQ pins) and the element states (linked/searching indicator),
 * so all three always agree.
 *
 * nRF24: module properties (channel, pipe address) are the module's
 * configured defaults; radio.setChannel()/openWritingPipe()/
 * openReadingPipe() in code override them, exactly like the real chip.
 * BUT editing the channel/pipe in the panel while simulating is a live
 * reconfiguration of the module: it drops the code-set value at once, so
 * a mismatch really breaks the link (no ACK, no data, SEARCHING) until
 * both modules match again. Without this the panel looked broken: the
 * setup() calls had already overridden it forever.
 * Two modules talk when both are powered at 3.3V (5V = overvoltage, no
 * work), wired over SPI + CE/CSN, on the same channel, and the sender's
 * writing-pipe address equals a receiver reading-pipe address.
 *
 * HC-05: properties set role (master/slave), own device name and the
 * name to pair with. A master pairs with the slave whose device name it
 * asks for (or that asks for the master). Bytes then travel between the
 * Arduinos wired crossed TX->RXD / TXD->RX to each module.
 */
type RootOf = (compId: string, pinId: string) => string;
type PinVoltage = (compId: string, pinId: string) => number;

function nrfChannelProp(p: Record<string, any>): number {
  const ch = Math.trunc(Number(p.channel ?? 76));
  return Number.isFinite(ch) ? clamp(ch, 0, 125) : 76;
}
function nrfAddressProp(p: Record<string, any>): string {
  const addr = String(p.pipeAddress ?? '00001').trim();
  return addr || '00001';
}
function hc05Role(p: Record<string, any>): 'master' | 'slave' {
  return String(p.role || 'slave').toLowerCase() === 'master' ? 'master' : 'slave';
}
function hc05Name(p: Record<string, any>): string {
  return String(p.deviceName ?? 'HC-05').trim() || 'HC-05';
}
function hc05PairWith(p: Record<string, any>): string {
  return String(p.pairWith ?? 'HC-05').trim();
}
/** Master/slave pair that asked for each other by name. */
function hc05Paired(a: Comp, b: Comp): boolean {
  if (a.id === b.id) return false;
  const pa = a.properties || {};
  const pb = b.properties || {};
  const ra = hc05Role(pa);
  const rb = hc05Role(pb);
  if (ra === rb) return false; // two masters / two slaves never pair
  const master = ra === 'master' ? pa : pb;
  const slave = ra === 'master' ? pb : pa;
  const eq = (x: string, y: string) => x.toLowerCase() === y.toLowerCase();
  return eq(hc05PairWith(master), hc05Name(slave)) ||
    (hc05PairWith(slave) !== '' && eq(hc05PairWith(slave), hc05Name(master)));
}
/** HC-05 supply: breakout boards take 3.6-6V (onboard regulator); the sim
 *  also accepts a 3.3V rail. Above ~6.2V is overvoltage. */
function hc05Supply(voltage: PinVoltage, comp: Comp): { volts: number; ok: boolean; over: boolean } {
  const volts = voltage(comp.id, 'vcc') - voltage(comp.id, 'gnd');
  return { volts, ok: volts >= 3.0 && volts <= 6.2, over: volts > 6.2 };
}
/** EN pin: pulled up inside the module, so unwired = enabled; wired to
 *  GND (LOW) disables the module like real hardware. */
function hc05Enabled(voltage: PinVoltage, comp: Comp): boolean {
  return voltage(comp.id, 'en') - voltage(comp.id, 'gnd') > 1.5;
}
/**
 * GY-87 supply: VCC_IN takes 5V through the onboard regulator, or
 * feed 3V3 directly at 3.3V. Either rail in range = powered.
 */
function gy87Supply(voltage: PinVoltage, comp: Comp): { volts: number; ok: boolean; over: boolean } {
  const vccIn = voltage(comp.id, 'vcc') - voltage(comp.id, 'gnd');
  const v33 = voltage(comp.id, 'v33') - voltage(comp.id, 'gnd');
  const ok = (vccIn >= 3.0 && vccIn <= 5.6) || (v33 >= 2.7 && v33 <= 3.6);
  return { volts: Math.max(vccIn, v33), ok, over: vccIn > 5.6 || v33 > 3.6 };
}
/**
 * Gyroscope rates from how fast the tilt panel is actually moving:
 * angle change since the last solve divided by elapsed virtual
 * time. A still board reads 0; rates linger ~300 ms after the last
 * movement (panel + sketch see the same value within a tick), then
 * fall back to zero. Sign convention (see gy87.ts): gx = roll rate,
 * gy = -pitch rate (pitch rotates about the left-pointing Y axis),
 * gz = -yaw rate (compass yaw is clockwise from above).
 */
function gy87RatesFor(s: Session, comp: Comp, nowMs: number): Gy87Rates {
  const o = gy87OrientationFromProps(comp.properties);
  let entry = s.gy87ByComp.get(comp.id);
  if (!entry) {
    entry = {
      pitchDeg: o.pitchDeg, rollDeg: o.rollDeg, yawDeg: o.yawDeg,
      lastSeenMs: nowMs, lastChangeMs: -Infinity,
      rates: { gxDegPerSec: 0, gyDegPerSec: 0, gzDegPerSec: 0 },
    };
    s.gy87ByComp.set(comp.id, entry);
    return entry.rates;
  }
  const dPitch = o.pitchDeg - entry.pitchDeg;
  const dRoll = o.rollDeg - entry.rollDeg;
  let dYaw = o.yawDeg - entry.yawDeg;
  if (dYaw > 180) dYaw -= 360;
  if (dYaw < -180) dYaw += 360;
  if (dPitch !== 0 || dRoll !== 0 || dYaw !== 0) {
    const dtSec = Math.max((nowMs - entry.lastSeenMs) / 1000, 0.05);
    const cap = (v: number) => clamp(v / dtSec, -2000, 2000);
    entry.rates = { gxDegPerSec: cap(dRoll), gyDegPerSec: cap(-dPitch), gzDegPerSec: cap(-dYaw) };
    entry.pitchDeg = o.pitchDeg;
    entry.rollDeg = o.rollDeg;
    entry.yawDeg = o.yawDeg;
    entry.lastChangeMs = nowMs;
  } else if (nowMs - entry.lastChangeMs > 300) {
    entry.rates = { gxDegPerSec: 0, gyDegPerSec: 0, gzDegPerSec: 0 };
  }
  entry.lastSeenMs = nowMs;
  return entry.rates;
}
/** nRF24L01 supply: 3.3V ONLY. 5V on VCC burns the real chip. */
function nrfSupply(voltage: PinVoltage, comp: Comp): { volts: number; ok: boolean; over: boolean } {
  const volts = voltage(comp.id, 'vcc') - voltage(comp.id, 'gnd');
  return { volts, ok: volts >= 2.7 && volts <= 3.6, over: volts > 3.6 };
}
function mcuGndRoot(rootOf: RootOf, mcu: Comp): string {
  return rootOf(mcu.id, mcu.defId === 'arduino-uno' ? 'gnd-1' : 'gnd-l');
}
/**
 * Is this nRF module really wired to this MCU (SPI D11/D12/D13, CE/CSN on
 * some digital pins, common GND) and powered at 3.3V? Returns the reason
 * it cannot work, for the begin() failure log / panel warning.
 */
function nrfWiringProblem(
  env: SimulationEnvironmentInput, rootOf: RootOf, voltage: PinVoltage,
  mcu: Comp, comp: Comp,
): string | null {
  const supply = nrfSupply(voltage, comp);
  if (supply.over) {
    return `nRF24L01 VCC is ${supply.volts.toFixed(1)}V — this module is 3.3V ONLY and 5V burns it in real life! Wire VCC to the Arduino 3.3V pin.`;
  }
  if (!supply.ok) return 'nRF24L01 has no 3.3V power — wire VCC to 3.3V (not 5V!) and GND to GND.';
  if (rootOf(comp.id, 'gnd') !== mcuGndRoot(rootOf, mcu)) {
    return 'nRF24L01 GND is not joined to the Arduino GND (common ground).';
  }
  if (mcu.defId !== 'arduino-uno' ||
      rootOf(comp.id, 'sck') !== rootOf(mcu.id, 'd13') ||
      rootOf(comp.id, 'mosi') !== rootOf(mcu.id, 'd11') ||
      rootOf(comp.id, 'miso') !== rootOf(mcu.id, 'd12')) {
    return 'nRF24L01 SPI wiring incomplete — SCK->D13, MOSI->D11, MISO->D12, plus CE/CSN to the pins in RF24 radio(CE, CSN).';
  }
  void env;
  return null;
}
/**
 * Live panel edit detection: if the module's channel/pipe property
 * changed since we last saw it, the user reconfigured the module in the
 * panel mid-run — drop the code-set value so the panel value rules now.
 * First sight just records the baseline (code in setup() still wins over
 * the untouched defaults, like the real chip).
 */
function syncRadioPanel(radio: RadioState | undefined, comp: Comp): void {
  if (!radio) return;
  const ch = nrfChannelProp(comp.properties || {});
  if (radio.propChannelSeen === null) radio.propChannelSeen = ch;
  else if (radio.propChannelSeen !== ch) {
    radio.propChannelSeen = ch;
    radio.channel = null;
  }
  const addr = nrfAddressProp(comp.properties || {});
  if (radio.propAddressSeen === null) radio.propAddressSeen = addr;
  else if (radio.propAddressSeen !== addr) {
    radio.propAddressSeen = addr;
    radio.writingAddress = null;
    radio.readingAddresses.clear();
  }
}
/** Effective channel/address of a radio: code overrides module properties,
 *  until the panel value is edited live (see syncRadioPanel). */
function radioChannel(radio: RadioState | undefined, comp: Comp): number {
  syncRadioPanel(radio, comp);
  return radio?.channel ?? nrfChannelProp(comp.properties || {});
}
function radioWritingAddress(radio: RadioState | undefined, comp: Comp): string {
  syncRadioPanel(radio, comp);
  return radio?.writingAddress ?? nrfAddressProp(comp.properties || {});
}
function radioReadingAddresses(radio: RadioState | undefined, comp: Comp): string[] {
  syncRadioPanel(radio, comp);
  if (radio && radio.readingAddresses.size > 0) return [...radio.readingAddresses.values()];
  return [nrfAddressProp(comp.properties || {})];
}
/** The RadioState bound to a module component, whichever board owns it. */
function radioForModule(s: Session, moduleId: string): { mcuId: string; radio: RadioState } | null {
  for (const [mcuId, st] of s.mcus.entries()) {
    for (const radio of st.radios.values()) {
      if (radio.moduleId === moduleId) return { mcuId, radio };
    }
  }
  return null;
}
/**
 * Linked = a powered partner module on the same channel with a matching
 * pipe address (my writing = their reading, their writing = my reading,
 * or the same configured address when no code has opened pipes yet).
 */
function nrfLinkedPartner(
  env: SimulationEnvironmentInput, s: Session, voltage: PinVoltage, comp: Comp,
): Comp | null {
  if (!nrfSupply(voltage, comp).ok) return null;
  const mine = radioForModule(s, comp.id)?.radio;
  const myChannel = radioChannel(mine, comp);
  const myWrite = radioWritingAddress(mine, comp);
  const myRead = radioReadingAddresses(mine, comp);
  for (const other of env.components) {
    if (other.defId !== 'nrf24l01' || other.id === comp.id) continue;
    if (!nrfSupply(voltage, other).ok) continue;
    const theirs = radioForModule(s, other.id)?.radio;
    if (radioChannel(theirs, other) !== myChannel) continue;
    const theirWrite = radioWritingAddress(theirs, other);
    const theirRead = radioReadingAddresses(theirs, other);
    if (theirRead.includes(myWrite) || myRead.includes(theirWrite)) return other;
  }
  return null;
}
/** Paired + powered HC-05 partner, if any. */
function hc05LinkedPartner(
  env: SimulationEnvironmentInput, voltage: PinVoltage, comp: Comp,
): Comp | null {
  const mine = hc05Supply(voltage, comp);
  if (!mine.ok || !hc05Enabled(voltage, comp)) return null;
  for (const other of env.components) {
    if (other.defId !== 'hc05-bluetooth' || other.id === comp.id) continue;
    if (!hc05Paired(comp, other)) continue;
    if (hc05Supply(voltage, other).ok && hc05Enabled(voltage, other)) return other;
  }
  return null;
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
      if (comp.defId === 'arduino-uno') {
        // Real R3: top SDA/SCL header pins are the A4/A5 nets, and
        // IOREF carries the board's 5V I/O reference.
        ds.union(nodeKey(comp.id, 'sda'), nodeKey(comp.id, 'a4'));
        ds.union(nodeKey(comp.id, 'scl'), nodeKey(comp.id, 'a5'));
        ds.union(nodeKey(comp.id, 'ioref'), nodeKey(comp.id, '5v'));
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
          R(`${comp.id}:aref-in`, comp.id, 'aref', comp.id, 'gnd-1', 1000000);
          R(`${comp.id}:reset-pullup`, comp.id, 'reset', comp.id, '5v', 10000);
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
        case 'regulator-3v3': {
          // TO-220 3.3V regulator: dropout ~1.1V, so 5V in -> stable 3.3V out;
          // below ~4.4V in the output sags; no input -> no output.
          const vin = voltageBetween(result, netIndexByRoot, referenceRoot, rootOf(comp.id, 'in'), rootOf(comp.id, 'gnd'));
          const vout = vin >= 4.4 ? 3.3 : Math.max(0, vin - 1.1);
          thevenin(`${comp.id}:reg`, comp.id, 'out', comp.id, 'gnd', vout, 0.5);
          R(`${comp.id}:load`, comp.id, 'in', comp.id, 'gnd', 100000);
          break;
        }
        case 'resistor':
        case 'resistor-220':
        case 'resistor-10k': {
          const ohms = resistanceOhms(p, comp.defId === 'resistor-10k' ? 10000 : 220);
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
          thevenin(`${comp.id}:echo`, comp.id, 'echo', comp.id, 'gnd', 0, 1);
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
          // Strong push-pull output: HIGH = full 5V, LOW = 0V, even
          // driving an LED/load (a weak 1k source collapsed to ~2V).
          if (pirOutputHigh(comp.id, p, poweredPrev, stampIteration > 0, s)) {
            thevenin(`${comp.id}:out`, comp.id, 'out', comp.id, 'gnd', 5, 1);
          } else {
            thevenin(`${comp.id}:out`, comp.id, 'out', comp.id, 'gnd', 0, 1);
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
            thevenin(`${comp.id}:sig`, comp.id, 'sig', comp.id, 'gnd', 5 * level / 100, 100);
            thevenin(`${comp.id}:do`, comp.id, 'do', comp.id, 'gnd', level >= 50 ? 5 : 0, 1);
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
            // PWM duty from whichever MCU pin is wired to EN (the driver
            // may belong to the second Arduino, e.g. the Glove Car), else
            // the EN voltage ratio.
            const enRoot = rootOf(comp.id, enPin);
            for (const [key, rt] of s.pins.entries()) {
              if (rt.pwmValue < 0) continue;
              const [mcuId, pin] = splitPinKey(key);
              const mcu = env.components.find((c) => c.id === mcuId && isMcu(c.defId));
              if (!mcu) continue;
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
          if (poweredPrev || stampIteration === 0) {
            // Push-pull: LOW (0V) = obstacle, HIGH (full 5V) = clear.
            thevenin(`${comp.id}:out`, comp.id, 'out', comp.id, 'gnd', dist <= range ? 0 : 5, 1);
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
            thevenin(`${comp.id}:ao`, comp.id, 'ao', comp.id, 'gnd', intensity * 5, 100);
            thevenin(`${comp.id}:do`, comp.id, 'do', comp.id, 'gnd', dist <= range ? 0 : 5, 1);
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
            thevenin(`${comp.id}:ao`, comp.id, 'ao', comp.id, 'gnd', 5 * level / 100, 100);
            thevenin(`${comp.id}:do`, comp.id, 'do', comp.id, 'gnd', level >= threshold ? 5 : 0, 1);
          } else {
            R(`${comp.id}:ao`, comp.id, 'ao', comp.id, 'gnd', 10000);
            R(`${comp.id}:do`, comp.id, 'do', comp.id, 'gnd', 10000);
          }
          break;
        }

        case 'mq-gas-sensor': {
          // Heater + module load (educational load; real heater ~150mA).
          R(`${comp.id}:load`, comp.id, 'vcc', comp.id, 'gnd', 500);
          const mq = mqState(p);
          const poweredPrev = voltageBetween(result, netIndexByRoot, referenceRoot, rootOf(comp.id, 'vcc'), rootOf(comp.id, 'gnd')) > 3;
          if (poweredPrev || stampIteration === 0) {
            const warm = mqWarmupFraction(comp.id, p, poweredPrev, stampIteration !== 0, s);
            // During warm-up AO drifts up from a low baseline to the true
            // ppm voltage; DO stays HIGH (no alarm) until warm + gas.
            const aoVolts = (5 * mq.ppm / 1000) * warm + 0.4 * (1 - warm);
            thevenin(`${comp.id}:ao`, comp.id, 'ao', comp.id, 'gnd', aoVolts, 100);
            thevenin(`${comp.id}:do`, comp.id, 'do', comp.id, 'gnd', warm >= 1 && mq.ppm >= mq.thresholdPpm ? 0 : 5, 1);
          } else {
            mqWarmupFraction(comp.id, p, false, true, s);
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
        case 'gy87-imu': {
          // Load on both supply rails + I2C pull-ups to the module
          // rail (the real board has them), FSYNC input, INTA idle
          // low, DRDY high while the compass is powered.
          R(`${comp.id}:load`, comp.id, 'vcc', comp.id, 'gnd', 1000);
          R(`${comp.id}:load33`, comp.id, 'v33', comp.id, 'gnd', 1000);
          R(`${comp.id}:sda-pullup`, comp.id, 'sda', comp.id, 'vcc', 4700);
          R(`${comp.id}:scl-pullup`, comp.id, 'scl', comp.id, 'vcc', 4700);
          R(`${comp.id}:fsync-in`, comp.id, 'fsync', comp.id, 'gnd', 100000);
          R(`${comp.id}:inta`, comp.id, 'inta', comp.id, 'gnd', 100000);
          const prevVoltage: PinVoltage = (c, pin) =>
            voltageOfRoot(result, netIndexByRoot, referenceRoot, rootOf(c, pin));
          const poweredPrev = gy87Supply(prevVoltage, comp).ok;
          if (poweredPrev || stampIteration === 0) {
            thevenin(`${comp.id}:drdy`, comp.id, 'drdy', comp.id, 'gnd', 3.3, 100);
          } else {
            R(`${comp.id}:drdy`, comp.id, 'drdy', comp.id, 'gnd', 100000);
          }
          break;
        }
        case 'nrf24l01': {
          R(`${comp.id}:load`, comp.id, 'vcc', comp.id, 'gnd', 1000);
          for (const pinId of ['ce', 'csn', 'sck', 'mosi', 'miso']) {
            R(`${comp.id}:${pinId}`, comp.id, pinId, comp.id, 'gnd', 100000);
          }
          // IRQ is active LOW: it falls when a packet is waiting unread,
          // idles HIGH otherwise (only while the chip is powered at 3.3V).
          const prevVoltage: PinVoltage = (c, pin) =>
            voltageBetween(result, netIndexByRoot, referenceRoot, rootOf(c, pin), rootOf(c, 'gnd')) +
            voltageOfRoot(result, netIndexByRoot, referenceRoot, rootOf(c, 'gnd'));
          const poweredPrev = nrfSupply(prevVoltage, comp).ok;
          const queued = (radioForModule(s, comp.id)?.radio.rxQueue.length ?? 0) > 0;
          if (poweredPrev || stampIteration === 0) {
            thevenin(`${comp.id}:irq`, comp.id, 'irq', comp.id, 'gnd', queued ? 0 : 3.3, 100);
          } else {
            R(`${comp.id}:irq`, comp.id, 'irq', comp.id, 'gnd', 100000);
          }
          break;
        }
        case 'hc05-bluetooth': {
          R(`${comp.id}:load`, comp.id, 'vcc', comp.id, 'gnd', 500);
          R(`${comp.id}:rxd`, comp.id, 'rxd', comp.id, 'gnd', 100000);
          R(`${comp.id}:txd`, comp.id, 'txd', comp.id, 'gnd', 100000);
          // EN has an internal pull-up: unwired = enabled, GND = disabled.
          R(`${comp.id}:en-pullup`, comp.id, 'en', comp.id, 'vcc', 10000);
          // STATE goes HIGH while paired (linked), LOW while searching.
          const prevVoltage: PinVoltage = (c, pin) =>
            voltageOfRoot(result, netIndexByRoot, referenceRoot, rootOf(c, pin));
          const poweredPrev = hc05Supply(prevVoltage, comp).ok;
          const linked = poweredPrev && hc05LinkedPartner(env, prevVoltage, comp) !== null;
          if (poweredPrev || stampIteration === 0) {
            thevenin(`${comp.id}:state`, comp.id, 'state', comp.id, 'gnd', linked ? 3.3 : 0, 100);
          } else {
            R(`${comp.id}:state`, comp.id, 'state', comp.id, 'gnd', 100000);
          }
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

  const mcuComps = env.components.filter((c) => isMcu(c.defId));
  const primaryMcu = mcuComps[0];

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
      case 'resistor':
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
        if (isPowered) {
          // Servo command issued to whichever MCU pin is wired to this
          // servo's signal (each board keeps its own servo commands).
          for (const mcu of mcuComps) {
            const mcuState = s.mcus.get(mcu.id);
            if (!mcuState) continue;
            for (const [pin, angle] of mcuState.servoCommandByPin.entries()) {
              const pinId = mcuPinIdForNumber(mcu.defId, pin);
              if (pinId && rootOf(mcu.id, pinId) === pwmRoot) target = angle;
            }
          }
          if (target === null) {
            // analogWrite PWM on the signal wire maps duty -> angle (approx).
            for (const [key, rt] of s.pins.entries()) {
              if (rt.pwmValue < 0) continue;
              const [mcuId, pin] = splitPinKey(key);
              const mcu = mcuComps.find((c) => c.id === mcuId);
              if (!mcu) continue;
              const pinId = mcuPinIdForNumber(mcu.defId, pin);
              if (pinId && rootOf(mcu.id, pinId) === pwmRoot) {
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
        {
          const posRoot = rootOf(comp.id, 'pos');
          for (const mcu of mcuComps) {
            const mcuState = s.mcus.get(mcu.id);
            if (!mcuState) continue;
            for (const [pin, t] of mcuState.toneByPin.entries()) {
              if (s.clockMs >= t.untilMs) {
                mcuState.toneByPin.delete(pin);
                // Duration elapsed: pin falls LOW like real tone().
                const rt = s.pins.get(`${mcu.id}:${pin}`);
                if (rt) rt.outputValue = 0;
                continue;
              }
              const pinId = mcuPinIdForNumber(mcu.defId, pin);
              if (pinId && rootOf(mcu.id, pinId) === posRoot) freq = t.freq;
            }
          }
          // analogWrite PWM into the buzzer: Arduino PWM carrier ~490 Hz
          // (980 Hz on pins 5/6), loudness follows the duty cycle.
          if (!freq) {
            for (const [key, rt] of s.pins.entries()) {
              if (rt.pwmValue <= 0) continue;
              const [mcuId, pin] = splitPinKey(key);
              const mcu = mcuComps.find((c) => c.id === mcuId);
              if (!mcu) continue;
              const pinId = mcuPinIdForNumber(mcu.defId, pin);
              if (pinId && rootOf(mcu.id, pinId) === posRoot) {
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
        // The display belongs to the board wired to its SDA/SCL that ran
        // lcd.init() — with several boards each LCD follows its own owner.
        let busConnected = false;
        let ownerState: McuState | undefined;
        for (const mcu of mcuComps) {
          const sdaPin = mcu.defId === 'esp32-devkit' ? 'd21' : 'a4';
          const sclPin = mcu.defId === 'esp32-devkit' ? 'd22' : 'a5';
          if (rootOf(comp.id, 'sda') === rootOf(mcu.id, sdaPin) &&
              rootOf(comp.id, 'scl') === rootOf(mcu.id, sclPin)) {
            busConnected = true;
            ownerState = s.mcus.get(mcu.id);
            break;
          }
        }
        const showing = isPowered && busConnected && Boolean(ownerState?.lcdInitialized);
        state.voltageDrop = pinVoltage(comp.id, 'vcc') - pinVoltage(comp.id, 'gnd');
        state.currentAmps = Math.abs(branchCurrent(`${comp.id}:load`));
        state.isPowered = showing;
        state.operatingRatio = showing ? 1 : 0;
        state.customMetrics = {
          line1: showing ? ownerState!.lcdLines[0] : '',
          line2: showing ? ownerState!.lcdLines[1] : '',
          busConnected: busConnected ? 'yes' : 'no',
        };
        if (lcdLine1 === undefined) {
          lcdLine1 = showing ? ownerState!.lcdLines[0] : '';
          lcdLine2 = showing ? ownerState!.lcdLines[1] : '';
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
          const outV = pinVoltage(comp.id, 'out') - pinVoltage(comp.id, 'gnd');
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
          wiperVoltage: Math.round((pinVoltage(comp.id, 'wiper') - pinVoltage(comp.id, 'gnd')) * 100) / 100,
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

      case 'regulator-3v3': {
      const vin = pinVoltage(comp.id, 'in') - pinVoltage(comp.id, 'gnd');
      const vout = pinVoltage(comp.id, 'out') - pinVoltage(comp.id, 'gnd');
      state.voltageDrop = vin;
      state.currentAmps = Math.abs(branchCurrent(`${comp.id}:reg`));
      state.isPowered = vout > 3.0;
      state.operatingRatio = clamp(vout / 3.3, 0, 1);
      state.customMetrics = { vin: Math.round(vin * 100) / 100, vout: Math.round(vout * 100) / 100, regulated: vin >= 4.4 ? 'yes' : 'no' };
      if (vin > 0.5 && vin < 4.4) warnings.push(`3.3V regulator input ${vin.toFixed(1)}V is below ~4.4V (dropout) — output sags below 3.3V`);
      if (vin > 15) warnings.push(`3.3V regulator input ${vin.toFixed(1)}V is too high — keep IN at 12V or less`);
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
          sigVoltage: Math.round((pinVoltage(comp.id, 'sig') - pinVoltage(comp.id, 'gnd')) * 100) / 100,
          doVoltage: Math.round((pinVoltage(comp.id, 'do') - pinVoltage(comp.id, 'gnd')) * 100) / 100,
          adc: Math.round(clamp((pinVoltage(comp.id, 'sig') - pinVoltage(comp.id, 'gnd')) / 5, 0, 1) * 1023),
          digitalOut: state.isPowered && level >= 50 ? 'HIGH' : 'LOW',
          powered: state.isPowered ? 'yes' : 'no',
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
          outVoltage: Math.round((pinVoltage(comp.id, 'out') - pinVoltage(comp.id, 'gnd')) * 100) / 100,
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
          aoVoltage: Math.round((pinVoltage(comp.id, 'ao') - pinVoltage(comp.id, 'gnd')) * 100) / 100,
          doVoltage: Math.round((pinVoltage(comp.id, 'do') - pinVoltage(comp.id, 'gnd')) * 100) / 100,
          adc: Math.round(clamp((pinVoltage(comp.id, 'ao') - pinVoltage(comp.id, 'gnd')) / 5, 0, 1) * 1023),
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
          aoVoltage: Math.round((pinVoltage(comp.id, 'ao') - pinVoltage(comp.id, 'gnd')) * 100) / 100,
          doVoltage: Math.round((pinVoltage(comp.id, 'do') - pinVoltage(comp.id, 'gnd')) * 100) / 100,
          adc: Math.round(clamp((pinVoltage(comp.id, 'ao') - pinVoltage(comp.id, 'gnd')) / 5, 0, 1) * 1023),
          doState: !state.isPowered ? 'OFF' : triggered ? 'HIGH' : 'LOW',
        };
        break;
      }

      case 'mq-gas-sensor': {
        const v = pinVoltage(comp.id, 'vcc') - pinVoltage(comp.id, 'gnd');
        const mq = mqState(p);
        const powered = v >= 3;
        const warm = powered ? mqWarmupFraction(comp.id, p, true, true, s) : 0;
        if (!powered) mqWarmupFraction(comp.id, p, false, true, s);
        const alarm = powered && warm >= 1 && mq.ppm >= mq.thresholdPpm;
        state.voltageDrop = v;
        state.isPowered = powered;
        state.operatingRatio = powered ? warm : 0;
        state.customMetrics = {
          variant: mq.variant, gases: mq.gases,
          gasPpm: Math.round(mq.ppm), thresholdPpm: Math.round(mq.thresholdPpm),
          warmupPercent: Math.round(warm * 100),
          warmupSecondsLeft: Math.ceil((1 - warm) * mq.warmupSeconds),
          ready: powered && warm >= 1 ? 'yes' : 'no',
          alarm: alarm ? 'yes' : 'no',
          aoVoltage: Math.round((pinVoltage(comp.id, 'ao') - pinVoltage(comp.id, 'gnd')) * 100) / 100,
          doVoltage: Math.round((pinVoltage(comp.id, 'do') - pinVoltage(comp.id, 'gnd')) * 100) / 100,
          adc: Math.round(clamp((pinVoltage(comp.id, 'ao') - pinVoltage(comp.id, 'gnd')) / 5, 0, 1) * 1023),
          doState: !powered ? 'OFF' : alarm ? 'LOW' : 'HIGH',
          powered: powered ? 'yes' : 'no',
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
      case 'gy87-imu': {
        const supply = gy87Supply(pinVoltage, comp);
        const orientation = gy87OrientationFromProps(p);
        const rates = gy87RatesFor(s, comp, s.clockMs);
        const r = gy87Reading(orientation, rates);
        // I2C wired to some MCU on the canvas (SDA->A4/SDA, SCL->A5/SCL)?
        const i2cWired = mcuComps.some((mcu) => {
          const [sdaPin, sclPin] = mcu.defId === 'esp32-devkit' ? ['d21', 'd22'] : ['a4', 'a5'];
          return rootOf(comp.id, 'sda') === rootOf(mcu.id, sdaPin) &&
            rootOf(comp.id, 'scl') === rootOf(mcu.id, sclPin) &&
            rootOf(comp.id, 'gnd') === mcuGndRoot(rootOf, mcu);
        });
        const live = supply.ok && i2cWired;
        state.voltageDrop = supply.volts;
        state.currentAmps = Math.abs(branchCurrent(`${comp.id}:load`));
        state.isPowered = supply.ok;
        state.operatingRatio = live ? 1 : supply.ok ? 0.5 : 0;
        if (supply.over) {
          warnings.push(`GY-87 supply is ${supply.volts.toFixed(1)}V — VCC_IN takes 5V, 3V3 takes 3.3V, not more.`);
        }
        const round2 = (v: number) => Math.round(v * 100) / 100;
        state.customMetrics = {
          status: live ? 'live' : supply.ok ? 'no-i2c' : 'off',
          powered: supply.ok ? 'yes' : 'no',
          i2cWired: i2cWired ? 'yes' : 'no',
          supplyVoltage: round2(supply.volts),
          pitchDeg: round2(r.pitchDeg), rollDeg: round2(r.rollDeg), yawDeg: round2(r.yawDeg),
          altitudeM: round2(r.altitudeM), temperatureC: round2(r.temperatureC),
          headingDeg: round2(r.headingDeg),
          pressurePa: Math.round(r.pressurePa), pressureHpa: round2(r.pressureHpa),
          ax: round2(r.ax), ay: round2(r.ay), az: round2(r.az),
          gxDegPerSec: Math.round(r.gxDegPerSec), gyDegPerSec: Math.round(r.gyDegPerSec),
          gzDegPerSec: Math.round(r.gzDegPerSec),
          magX: round2(r.magX), magY: round2(r.magY), magZ: round2(r.magZ),
          warning: supply.over
            ? '⚠ Supply too high — VCC_IN = 5V or 3V3 = 3.3V'
            : !supply.ok ? '⚠ No power — VCC_IN to 5V (or 3V3 to 3.3V), GND to GND'
            : !i2cWired ? '⚠ Wire SDA→A4 and SCL→A5 (common GND) — no I2C, no readings'
            : '',
        };
        break;
      }
      case 'nrf24l01': {
        const supply = nrfSupply(pinVoltage, comp);
        const bound = radioForModule(s, comp.id);
        const radio = bound?.radio;
        const partner = nrfLinkedPartner(env, s, pinVoltage, comp);
        const status = supply.over ? 'overvoltage'
          : !supply.ok ? 'off'
          : partner ? 'linked' : 'searching';
        state.voltageDrop = supply.volts;
        state.currentAmps = Math.abs(branchCurrent(`${comp.id}:load`));
        state.isPowered = supply.ok;
        state.operatingRatio = status === 'linked' ? 1 : status === 'searching' ? 0.5 : 0;
        if (supply.over) {
          state.isBurnedOut = true;
          state.burnoutReason = `nRF24L01 VCC is ${supply.volts.toFixed(1)}V — 3.3V ONLY! 5V burns this module in real life. Wire VCC to the 3.3V pin.`;
          warnings.push(state.burnoutReason);
        }
        const role = radio?.listening ? 'RECEIVER'
          : radio?.writingAddress ? 'TRANSMITTER'
          : String(p.role || 'transmitter').toUpperCase();
        state.customMetrics = {
          status,
          linked: status === 'linked' ? 'yes' : 'no',
          supplyVoltage: Math.round(supply.volts * 100) / 100,
          channel: radioChannel(radio, comp),
          pipeAddress: radio?.listening
            ? radioReadingAddresses(radio, comp)[0]
            : radioWritingAddress(radio, comp),
          role,
          partnerId: partner?.id ?? '',
          txCount: radio?.txCount ?? 0,
          rxCount: radio?.rxCount ?? 0,
          queued: radio?.rxQueue.length ?? 0,
          warning: supply.over
            ? '⚠ 5V on VCC — 3.3V ONLY, module will burn!'
            : !supply.ok ? '⚠ No power — VCC to 3.3V (not 5V), GND to GND'
            : status === 'searching' ? 'Searching… same channel + pipe address as partner?'
            : '',
        };
        break;
      }
      case 'hc05-bluetooth': {
        const supply = hc05Supply(pinVoltage, comp);
        const enabled = hc05Enabled(pinVoltage, comp);
        const partner = hc05LinkedPartner(env, pinVoltage, comp);
        const status = supply.over ? 'overvoltage'
          : !supply.ok ? 'off'
          : !enabled ? 'disabled'
          : partner ? 'linked' : 'searching';
        const activity = s.btByComp.get(comp.id);
        state.voltageDrop = supply.volts;
        state.currentAmps = Math.abs(branchCurrent(`${comp.id}:load`));
        state.isPowered = supply.ok && enabled;
        state.operatingRatio = status === 'linked' ? 1 : status === 'searching' ? 0.5 : 0;
        if (supply.over) {
          state.isBurnedOut = true;
          state.burnoutReason = `HC-05 VCC is ${supply.volts.toFixed(1)}V — feed it 5V (3.6-6V), not more.`;
          warnings.push(state.burnoutReason);
        }
        state.customMetrics = {
          status,
          linked: status === 'linked' ? 'yes' : 'no',
          supplyVoltage: Math.round(supply.volts * 100) / 100,
          role: hc05Role(p),
          deviceName: hc05Name(p),
          pairWith: hc05PairWith(p),
          partnerId: partner?.id ?? '',
          partnerName: partner ? hc05Name(partner.properties || {}) : '',
          txBytes: activity?.tx ?? 0,
          rxBytes: activity?.rx ?? 0,
          warning: supply.over
            ? '⚠ VCC too high — HC-05 takes 3.6-6V'
            : !supply.ok ? '⚠ No power — VCC to 5V, GND to GND'
            : !enabled ? '⚠ EN pin is LOW — module disabled'
            : status === 'searching'
              ? `Searching… pair a ${hc05Role(p) === 'master' ? 'slave named "' + hc05PairWith(p) + '"' : 'master asking for "' + hc05Name(p) + '"'}`
              : '',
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
  // Pin states for every board; mcuPins stays the first board's for the
  // existing UI (logic analyzer), mcuPinsByMcu carries them all.
  const mcuPinsByMcu: Record<string, Record<string, McuPinState>> = {};
  for (const mcu of mcuComps) {
    const logicV = mcuLogicVoltage(mcu.defId);
    const pinNumbers = mcu.defId === 'arduino-uno'
      ? [...Array(14).keys(), 14, 15, 16, 17, 18, 19]
      : [2, 4, 21, 22];
    const pins: Record<string, McuPinState> = {};
    // Levels relative to this board's own ground (wireless boards share
    // no ground wire, so absolute net voltages float).
    const gndVoltage = pinVoltage(mcu.id, mcu.defId === 'arduino-uno' ? 'gnd-1' : 'gnd-l');
    for (const pin of pinNumbers) {
      const rt = s.pins.get(`${mcu.id}:${pin}`) ?? { mode: 'INPUT' as const, outputValue: 0 as const, pwmValue: -1 };
      const pinId = mcuPinIdForNumber(mcu.defId, pin)!;
      const voltage = pinVoltage(mcu.id, pinId) - gndVoltage;
      const label = pin >= 14 && mcu.defId === 'arduino-uno' ? `A${pin - 14}` : String(pin);
      pins[label] = {
        pinNumber: label,
        mode: rt.mode,
        digitalValue: voltage > logicV * 0.5 ? 1 : 0,
        analogValue: Math.round(clamp(voltage / logicV, 0, 1) * (mcu.defId === 'esp32-devkit' ? 4095 : 1023)),
        pwmValue: rt.pwmValue >= 0 ? rt.pwmValue : rt.outputValue ? 255 : 0,
        netId: netIdByRoot.get(rootOf(mcu.id, pinId)),
        voltage,
      };
      // Also expose numeric key for analog pins (A0 == 14) for existing UI.
      if (label !== String(pin)) pins[String(pin)] = pins[label];
    }
    mcuPinsByMcu[mcu.id] = pins;
  }
  const mcuPins: Record<string, McuPinState> = primaryMcu ? mcuPinsByMcu[primaryMcu.id] : {};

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
    mcuPinsByMcu,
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
    if (comp.defId !== 'resistor' && comp.defId !== 'resistor-220' && comp.defId !== 'resistor-10k') continue;
    const a = rootOf(comp.id, 'pin-a');
    const b = rootOf(comp.id, 'pin-b');
    if ((a === redRoot && b === blackRoot) || (a === blackRoot && b === redRoot)) {
      const ohms = resistanceOhms(comp.properties || {}, comp.defId === 'resistor-10k' ? 10000 : 220);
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
