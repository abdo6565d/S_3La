/**
 * DHT11 Circuit template + diagnostics consistency tests.
 * Run: node tests/dht11-template-diagnostics.test.mjs
 *
 * Bugs covered (verified live):
 *  1. Picking the DHT11 ready template only replaced the sketch — no
 *     DHT11 component was placed or wired, so reads returned NaN.
 *  2. Diagnostics said the DHT was disconnected while Serial showed
 *     readings: the wiring scan only recognised wires landing directly
 *     on the Uno, so a pull-up wire on DATA (or a breadboard path)
 *     overwrote DATA with 'Disconnected'.
 */
import { readFileSync } from 'node:fs';
import { CircuitPhysicsEngine, resetSimulationSession } from '../src/lib/sim/engine.ts';
import {
  STARTER_CODE_TEMPLATES,
  WORKSPACE_COMPONENTS,
} from '../src/components/circuit-workspace/componentCatalog.ts';
import {
  deriveDht11ConnectionState,
  parseDhtCodePin,
} from '../src/components/circuit-workspace/dht11Diagnostics.ts';

let passed = 0;
let failed = 0;
function check(name, condition, detail = '') {
  if (condition) {
    passed++;
    console.log(`  PASS ${name}`);
  } else {
    failed++;
    console.log(`  FAIL ${name} ${detail}`);
  }
}

const comp = (id, defId, properties = {}) => ({ id, defId, properties, x: 0, y: 0 });
const wire = (id, fc, fp, tc, tp) => ({ id, fromComponentId: fc, fromPinId: fp, toComponentId: tc, toPinId: tp, color: '#fff' });
const hasWire = (wires, a, ap, b, bp) => wires.some((w) =>
  (w.fromComponentId === a && w.fromPinId === ap && w.toComponentId === b && w.toPinId === bp) ||
  (w.fromComponentId === b && w.fromPinId === bp && w.toComponentId === a && w.toPinId === ap));

/* ---------------- Template places + wires the DHT11 ---------------- */
console.log('DHT11 template ships a placed & wired ready circuit');
const tmpl = STARTER_CODE_TEMPLATES.find((t) => t.id === 'dht11-climate');
check('dht11-climate template exists', !!tmpl);
check('template has a ready circuit (not code-only)', !!tmpl?.circuit,
  'circuit is undefined: selecting it would not place/wire anything');

const circuit = tmpl.circuit;
const byDef = (defId) => circuit.components.find((c) => c.defId === defId);
const uno = byDef('arduino-uno');
const dht = byDef('dht11-sensor');
const pullUp = byDef('resistor-10k');
const ledResistor = byDef('resistor-220');
const led = byDef('led-5mm');
check('circuit places Uno + DHT11 + 10k pull-up + 220Ω + LED',
  !!(uno && dht && pullUp && ledResistor && led),
  JSON.stringify(circuit.components.map((c) => c.defId)));

check('DHT11 VCC wired to Uno 5V', hasWire(circuit.wires, dht.id, 'vcc', uno.id, '5v'));
check('DHT11 GND wired to Uno GND', circuit.wires.some((w) =>
  hasWire([w], dht.id, 'gnd', uno.id, w.fromComponentId === uno.id ? w.fromPinId : w.toPinId) &&
  (w.fromPinId.startsWith('gnd') || w.toPinId.startsWith('gnd'))));
const codePin = parseDhtCodePin(tmpl.code);
check('sketch DHTPIN parses to D8', codePin === 'D8', String(codePin));
check('DHT11 DATA wired to the sketch pin D8',
  hasWire(circuit.wires, dht.id, 'data', uno.id, 'd8'));
check('10k pull-up wired DATA -> resistor -> 5V',
  (hasWire(circuit.wires, dht.id, 'data', pullUp.id, 'pin-a') &&
   hasWire(circuit.wires, pullUp.id, 'pin-b', uno.id, '5v')) ||
  (hasWire(circuit.wires, dht.id, 'data', pullUp.id, 'pin-b') &&
   hasWire(circuit.wires, pullUp.id, 'pin-a', uno.id, '5v')));
check('LED wired D11 -> 220Ω -> anode, cathode -> GND (matches ledPin = 11)',
  /ledPin\s*=\s*11/.test(tmpl.code) &&
  hasWire(circuit.wires, uno.id, 'd11', ledResistor.id, 'pin-a') &&
  hasWire(circuit.wires, ledResistor.id, 'pin-b', led.id, 'anode') &&
  circuit.wires.some((w) => hasWire([w], led.id, 'cathode', uno.id,
    w.fromComponentId === uno.id ? w.fromPinId : w.toPinId)));

const defs = new Map(WORKSPACE_COMPONENTS.map((d) => [d.id, d]));
const placedIds = new Set(circuit.components.map((c) => c.id));
check('every template wire endpoint is a placed component with a real catalog pin',
  circuit.wires.every((w) => {
    const from = circuit.components.find((c) => c.id === w.fromComponentId);
    const to = circuit.components.find((c) => c.id === w.toComponentId);
    return placedIds.has(w.fromComponentId) && placedIds.has(w.toComponentId) &&
      defs.get(from.defId)?.pins.some((p) => p.id === w.fromPinId) &&
      defs.get(to.defId)?.pins.some((p) => p.id === w.toPinId);
  }));

/* ------------- Diagnostics agree with the template wiring ------------- */
console.log('Diagnostics derive connected state from actual wiring');
{
  const state = deriveDht11ConnectionState(circuit.components, circuit.wires, tmpl.code);
  check('template circuit: diagnostics say Connected (VCC 5V, DATA D8, GND)',
    state.present && state.connected && state.pin1_vcc === '5V' &&
    state.pin2_data === 'D8' && state.pin4_gnd === 'GND',
    JSON.stringify(state));
  check('template circuit: 10kΩ pull-up detected',
    state.hasPullUpResistor && state.pullUpResistorValue === '10kΩ',
    JSON.stringify(state));

  // Regression: wire order must not matter. Scanning the pull-up wire
  // after the DATA->D8 wire used to overwrite DATA with 'Disconnected'.
  const reversed = deriveDht11ConnectionState(
    circuit.components, [...circuit.wires].reverse(), tmpl.code);
  check('pull-up wire scanned last: still Connected, DATA still D8',
    reversed.connected && reversed.pin2_data === 'D8', JSON.stringify(reversed));
}

{
  // Same sensor wired through breadboard rails/row, as the engine sees it.
  const components = [
    comp('uno', 'arduino-uno'),
    comp('dht', 'dht11-sensor', { sensorValue: 25, humidity: 55 }),
    comp('bb', 'breadboard-half'),
  ];
  const wires = [
    wire('w1', 'dht', 'vcc', 'bb', 'rail-top-pos'),
    wire('w2', 'uno', '5v', 'bb', 'rail-bot-pos'),
    wire('w3', 'dht', 'gnd', 'bb', 'rail-top-neg'),
    wire('w4', 'uno', 'gnd-1', 'bb', 'rail-bot-neg'),
    wire('w5', 'dht', 'data', 'bb', 'row-a'),
    wire('w6', 'uno', 'd8', 'bb', 'row-a'),
  ];
  const state = deriveDht11ConnectionState(components, wires, '#define DHTPIN 8');
  check('breadboard-rail wiring: Connected (not Disconnected)',
    state.connected && state.pin1_vcc === '5V' && state.pin2_data === 'D8' &&
    state.pin4_gnd === 'GND', JSON.stringify(state));
}

{
  const absent = deriveDht11ConnectionState([comp('uno', 'arduino-uno')], [], tmpl.code);
  check('no DHT11 on canvas: present=false, connected=false',
    !absent.present && !absent.connected, JSON.stringify(absent));

  const unwired = deriveDht11ConnectionState(
    [comp('uno', 'arduino-uno'), comp('dht', 'dht11-sensor')], [], tmpl.code);
  check('DHT11 placed but unwired: all Disconnected, connected=false',
    unwired.present && !unwired.connected &&
    unwired.pin1_vcc === 'Disconnected' && unwired.pin2_data === 'Disconnected' &&
    unwired.pin4_gnd === 'Disconnected', JSON.stringify(unwired));

  const mismatchWires = [
    wire('w1', 'uno', '5v', 'dht', 'vcc'),
    wire('w2', 'uno', 'gnd-1', 'dht', 'gnd'),
    wire('w3', 'uno', 'd2', 'dht', 'data'),
  ];
  const mismatchComps = [comp('uno', 'arduino-uno'), comp('dht', 'dht11-sensor')];
  const mismatch = deriveDht11ConnectionState(mismatchComps, mismatchWires, '#define DHTPIN 8');
  check('DATA on D2 while sketch reads D8: reported as D2 mismatch, not Disconnected',
    mismatch.pin2_data === 'D2' && !mismatch.connected, JSON.stringify(mismatch));
  const matched = deriveDht11ConnectionState(mismatchComps, mismatchWires, '#define DHTPIN 2');
  check('DATA on D2 and sketch reads D2: Connected',
    matched.connected && matched.codeTargetPin === 'D2', JSON.stringify(matched));

  const twoSensors = deriveDht11ConnectionState(
    [comp('uno', 'arduino-uno'), comp('dht-a', 'dht11-sensor'), comp('dht-b', 'dht11-sensor')],
    [
      wire('w1', 'uno', '5v', 'dht-b', 'vcc'),
      wire('w2', 'uno', 'gnd-1', 'dht-b', 'gnd'),
      wire('w3', 'uno', 'd8', 'dht-b', 'data'),
    ],
    tmpl.code);
  check('second DHT11 wired (first unwired): Connected, like the engine reads it',
    twoSensors.connected, JSON.stringify(twoSensors));
}

/* -------- Template circuit actually produces readings + LED -------- */
console.log('Template circuit runs: readings show and diagnostics agree');
{
  resetSimulationSession();
  // Mirror CircuitWorkspace.handleLoadTemplateCircuit: catalog defaults
  // merged under the template properties.
  const components = circuit.components.map((c) => ({
    ...c,
    properties: { ...(defs.get(c.defId)?.defaultProperties || {}), ...c.properties },
  }));
  const printed = [];
  let result = null;
  for (let tick = 0; tick < 40; tick++) {
    result = CircuitPhysicsEngine.solve({
      components,
      wires: circuit.wires,
      userCode: tmpl.code,
      sensorKnobs: {
        distanceCm: 25, tempCelsius: 24, lightLux: 650, buttonPressed: false,
        potentiometerVal: 512, gasLevelPpm: 120, soilMoisturePercent: 45,
      },
      simulationTick: tick,
      stepMs: 150,
    });
    printed.push(...result.serialLogs.map((l) => l.message));
  }
  check('Serial shows DHT11 humidity + temperature readings (no NaN error)',
    printed.some((m) => /Humidity: 55%.*Temperature: 25/.test(m)) &&
    !printed.some((m) => m.includes('Failed to read from DHT')),
    printed.join(' | '));
  check('LED on D11 lights (25°C > 20°C threshold)',
    result.elementStates[led.id]?.isPowered === true,
    JSON.stringify(result.elementStates[led.id]));
  const state = deriveDht11ConnectionState(components, circuit.wires, tmpl.code);
  check('while readings show, diagnostics say Connected',
    state.connected, JSON.stringify(state));
}

/* ---------------- Diagnostics surfaces use the derivation ---------------- */
console.log('Diagnostics surfaces share the derivation');
{
  const wiringView = readFileSync(
    new URL('../src/components/DHT11WiringDiagnosticView.tsx', import.meta.url), 'utf8');
  check('wiring diagnostic view derives state via dht11Diagnostics',
    wiringView.includes('deriveDht11ConnectionState'));
  check('wiring diagnostic view reads the sketch key CircuitWorkspace writes',
    wiringView.includes("localStorage.getItem('steam_circuit_code')"));

  // Circuit Diagnostics was removed from the console at the owner's
  // request; the right-side console keeps Logs / Serial / Logic Analyzer.
  const drawer = readFileSync(
    new URL('../src/components/circuit-workspace/BottomDrawer.tsx', import.meta.url), 'utf8');
  check('console has no Circuit Diagnostics tab',
    !drawer.includes('Circuit Diagnostics') && !drawer.includes('CircuitDiagnosticInspector'));
  check('console keeps Logs / Serial Monitor / Logic Analyzer',
    drawer.includes('Serial Monitor') && drawer.includes('Logic Analyzer') && drawer.includes('Logs ('));

  const modal = readFileSync(
    new URL('../src/components/DHT11DiagnosticVisualizerModal.tsx', import.meta.url), 'utf8');
  check('DHT Diag modal shows connected state from actual wiring',
    modal.includes('deriveDht11ConnectionState') && modal.includes('DHT11 Connected'));
}

console.log(`\nDHT11 template + diagnostics: ${passed} passed, ${failed} failed`);
process.exit(failed > 0 ? 1 : 0);
