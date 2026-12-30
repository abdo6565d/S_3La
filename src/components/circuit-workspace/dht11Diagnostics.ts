/**
 * DHT11 connection state derived from the actual canvas wiring.
 *
 * Single source of truth for every diagnostics surface (the wiring
 * diagnostic view, the DHT11 visualizer modal, tests). The simulation
 * engine resolves a sensor through electrical nets, so diagnostics must
 * do the same: follow wires (and breadboard/MCU internal ties) as nets
 * instead of only recognising a wire that lands directly on the Uno.
 *
 * The old direct-wire scan had two failure modes that made a working
 * sensor read as "Disconnected" while Serial showed real readings:
 *  1. A pull-up resistor wire on DATA (DHT data -> 10k -> 5V) overwrote
 *     the DATA endpoint with 'Disconnected' whenever it was scanned
 *     after the DATA -> D8 wire, because its far end is not the Uno.
 *  2. Any path through a breadboard rail/row was invisible, even though
 *     the engine (and the readings) follow exactly those nets.
 */
import type { CircuitWire, PlacedComponent } from '../../types/circuitWorkspace';

export interface Dht11ConnectionState {
  /** A DHT11 component exists on the canvas. */
  present: boolean;
  pin1_vcc: string;   // '5V' | '3.3V' | 'GND' | 'D8' | 'Disconnected'
  pin2_data: string;  // 'D8' | '5V' | 'GND' | 'Disconnected'
  pin3_nc: string;    // 'Disconnected' unless wired somewhere
  pin4_gnd: string;   // 'GND' | '5V' | 'Disconnected'
  hasPullUpResistor: boolean;
  pullUpResistorValue: string; // e.g. '10kΩ', 'none'
  codeTargetPin: string;       // e.g. 'D8', from the sketch when known
  /**
   * True when the sensor can actually answer reads: powered, grounded,
   * and DATA reaches the digital pin the sketch reads. A missing
   * external pull-up does NOT make it disconnected (3-pin modules carry
   * one on board; the engine models that pull-up) — it stays a warning.
   */
  connected: boolean;
}

type CompLike = Pick<PlacedComponent, 'id' | 'defId'> & {
  properties?: Record<string, any>;
};
type WireLike = Pick<CircuitWire, 'fromComponentId' | 'fromPinId' | 'toComponentId' | 'toPinId'>;

const DHT_PIN_ALIASES: Record<'pin1_vcc' | 'pin2_data' | 'pin3_nc' | 'pin4_gnd', string[]> = {
  pin1_vcc: ['vcc', 'pin-1', '1'],
  pin2_data: ['data', 'pin-2', '2', 'out', 'sig'],
  pin3_nc: ['nc', 'pin-3', '3'],
  pin4_gnd: ['gnd', 'pin-4', '4'],
};

/** '8' -> 'D8', 'd8' -> 'D8', 'A0' -> 'A0', anything else upper-cased. */
export function normalizeDhtPin(raw: string): string {
  const v = String(raw).trim().toUpperCase();
  if (/^\d+$/.test(v)) return `D${v}`;
  return v;
}

/** The pin the sketch reads the DHT on, or null when the code says nothing. */
export function parseDhtCodePin(code: string): string | null {
  if (!code) return null;
  const define = code.match(/#define\s+DHTPIN\s+\(?\s*([A-Za-z]?\d+)\s*\)?/i);
  if (define) return normalizeDhtPin(define[1]);
  const ctor = code.match(/\bDHT\s+[A-Za-z_]\w*\s*\(\s*([A-Za-z]?\d+)\s*[,)]/i);
  if (ctor) return normalizeDhtPin(ctor[1]);
  const named = code.match(/\b(?:const\s+)?(?:int|byte|uint8_t)\s+DHT_?PIN\s*=\s*([A-Za-z]?\d+)/i);
  if (named) return normalizeDhtPin(named[1]);
  return null;
}

/** Label for an MCU pin id as diagnostics display it ('5v' -> '5V'). */
function mcuPinLabel(pinId: string): string {
  const p = pinId.toLowerCase();
  if (p === '5v') return '5V';
  if (p === '3v3' || p === '3.3v') return '3.3V';
  if (p.startsWith('gnd')) return 'GND';
  if (/^[da]\d+$/.test(p)) return p.toUpperCase();
  return pinId.toUpperCase();
}

/**
 * Pick the endpoint to report for one DHT pin from every MCU pin sharing
 * its net. A net can legitimately hold several MCU pins (e.g. DATA also
 * tied through a breadboard row); report the one that matches the pin's
 * role instead of whichever wire happened to be scanned last.
 */
function pickEndpoint(
  role: 'pin1_vcc' | 'pin2_data' | 'pin3_nc' | 'pin4_gnd',
  labels: string[],
): string {
  if (labels.length === 0) return 'Disconnected';
  const preference: Record<typeof role, string[]> = {
    pin1_vcc: ['5V', '3.3V'],
    pin2_data: [], // any digital pin, handled below
    pin3_nc: [],
    pin4_gnd: ['GND'],
  };
  for (const want of preference[role]) {
    if (labels.includes(want)) return want;
  }
  if (role === 'pin2_data') {
    const digital = labels.find((l) => /^[DA]\d+$/.test(l));
    if (digital) return digital;
  }
  return labels[0];
}

export function deriveDht11ConnectionState(
  components: CompLike[],
  wires: WireLike[],
  code = '',
  fallbackTargetPin = 'D8',
): Dht11ConnectionState {
  const codeTargetPin = parseDhtCodePin(code) || normalizeDhtPin(fallbackTargetPin);
  const state: Dht11ConnectionState = {
    present: false,
    pin1_vcc: 'Disconnected',
    pin2_data: 'Disconnected',
    pin3_nc: 'Disconnected',
    pin4_gnd: 'Disconnected',
    hasPullUpResistor: false,
    pullUpResistorValue: 'none',
    codeTargetPin,
    connected: false,
  };

  const dhtCandidates = components.filter((c) => c.defId === 'dht11-sensor' || c.defId === 'dht11');
  if (dhtCandidates.length === 0) return state;
  state.present = true;
  // With several DHT11s on the canvas the engine reads whichever one is
  // wired to the code pin, so diagnostics must judge that same sensor —
  // not blindly the first one placed. Derive each, keep a connected one.
  let firstDerived: Dht11ConnectionState | null = null;
  for (const dht of dhtCandidates) {
    const derived = deriveForSensor(dht);
    if (derived.connected) return derived;
    if (!firstDerived) firstDerived = derived;
  }
  return firstDerived || state;

  function deriveForSensor(dht: CompLike): Dht11ConnectionState {
    const state: Dht11ConnectionState = {
      present: true,
      pin1_vcc: 'Disconnected',
      pin2_data: 'Disconnected',
      pin3_nc: 'Disconnected',
      pin4_gnd: 'Disconnected',
      hasPullUpResistor: false,
      pullUpResistorValue: 'none',
      codeTargetPin,
      connected: false,
    };

    const mcu = components.find((c) => c.defId === 'arduino-uno')
      || components.find((c) => c.defId === 'esp32-devkit');
    if (!mcu) return state;

    // Net graph over comp:pin nodes — wires plus the same internal ties
    // the simulation engine unions (breadboard rails, MCU ground pins,
    // push-button contact pairs). Resistor terminals are deliberately NOT
    // unioned: a pull-up joins DATA to 5V through resistance, not a net.
    const adjacency = new Map<string, Set<string>>();
    const key = (compId: string, pinId: string) => `${compId}:${pinId.toLowerCase()}`;
    const link = (a: string, b: string) => {
      if (!adjacency.has(a)) adjacency.set(a, new Set());
      if (!adjacency.has(b)) adjacency.set(b, new Set());
      adjacency.get(a)!.add(b);
      adjacency.get(b)!.add(a);
    };
    for (const w of wires) {
      link(key(w.fromComponentId, w.fromPinId), key(w.toComponentId, w.toPinId));
    }
    for (const comp of components) {
      if (comp.defId === 'breadboard-half' || comp.defId === 'breadboard-full') {
        link(key(comp.id, 'rail-top-pos'), key(comp.id, 'rail-bot-pos'));
        link(key(comp.id, 'rail-top-neg'), key(comp.id, 'rail-bot-neg'));
      } else if (comp.defId === 'push-button') {
        link(key(comp.id, 'pin-1a'), key(comp.id, 'pin-1b'));
        link(key(comp.id, 'pin-2a'), key(comp.id, 'pin-2b'));
      } else if (comp.defId === 'arduino-uno') {
        link(key(comp.id, 'gnd-top'), key(comp.id, 'gnd-1'));
        link(key(comp.id, 'gnd-1'), key(comp.id, 'gnd-2'));
      } else if (comp.defId === 'esp32-devkit') {
        link(key(comp.id, 'gnd-l'), key(comp.id, 'gnd-r'));
      }
    }

    const netOf = (start: string): Set<string> => {
      const seen = new Set<string>([start]);
      const queue = [start];
      while (queue.length > 0) {
        const node = queue.pop()!;
        for (const next of adjacency.get(node) || []) {
          if (!seen.has(next)) {
            seen.add(next);
            queue.push(next);
          }
        }
      }
      return seen;
    };

    const mcuLabelsInNet = (net: Set<string>): string[] => {
      const labels: string[] = [];
      for (const node of net) {
        const sep = node.lastIndexOf(':');
        if (node.slice(0, sep) === mcu.id) labels.push(mcuPinLabel(node.slice(sep + 1)));
      }
      return labels;
    };

    const nets = {} as Record<keyof typeof DHT_PIN_ALIASES, Set<string>>;
    (Object.keys(DHT_PIN_ALIASES) as Array<keyof typeof DHT_PIN_ALIASES>).forEach((role) => {
      // Union the nets of every alias spelling this pin may be wired under.
      const net = new Set<string>();
      for (const alias of DHT_PIN_ALIASES[role]) {
        for (const node of netOf(key(dht.id, alias))) net.add(node);
      }
      nets[role] = net;
      state[role] = pickEndpoint(role, mcuLabelsInNet(net));
    });

    // External pull-up: a resistor with one terminal on the DATA net and
    // the other on the 5V/VCC net. (A resistor merely touching DATA, e.g.
    // in series to an LED, is not a pull-up.)
    const vccNet = nets.pin1_vcc;
    const dataNet = nets.pin2_data;
    const fiveVoltNode = key(mcu.id, '5v');
    for (const comp of components) {
      if (!comp.defId.includes('resistor')) continue;
      const a = netOf(key(comp.id, 'pin-a'));
      const b = netOf(key(comp.id, 'pin-b'));
      const touchesData = (net: Set<string>) => [...net].some((n) => dataNet.has(n));
      const touchesVcc = (net: Set<string>) =>
        net.has(fiveVoltNode) || [...net].some((n) => vccNet.has(n));
      if ((touchesData(a) && touchesVcc(b)) || (touchesData(b) && touchesVcc(a))) {
        state.hasPullUpResistor = true;
        state.pullUpResistorValue =
          String(comp.properties?.resistance || (comp.defId.includes('10k') ? '10kΩ' : 'pull-up'));
        break;
      }
    }

    state.connected =
      (state.pin1_vcc === '5V' || state.pin1_vcc === '3.3V') &&
      state.pin4_gnd === 'GND' &&
      /^[DA]\d+$/.test(state.pin2_data) &&
      state.pin2_data === codeTargetPin;

    return state;
  }
}
