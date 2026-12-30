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
const pullUp = circuit.components.find((c) => c.defId === 'resistor' &&
  c.properties?.resistanceValue === 10 && c.properties?.resistanceUnit === 'kΩ');
const ledResistor = circuit.components.find((c) => c.defId === 'resistor' &&
  c.properties?.resistanceValue === 220 && c.properties?.resistanceUnit === 'Ω');
const led = byDef('led-5mm');
check('circuit places Uno + DHT11 + 10k pull-up + 220Ω + LED',
  !!(uno && dht && pullUp && ledResistor && led),
  JSON.stringify(circuit.components.map((c) => c.defId)));

check('DHT11 VCC wired to Uno 5V', hasWire(circuit.wires, dht.id, 'vcc', uno.id, '5v'));
check('DHT11 GND wired to Uno GND', circuit.wires.some((w) =>
  hasWire([w], dht.id, 'gnd', uno.id, w.fromComponentId === uno.id ? w.fromPinId : w.toPinId) &&
  (w.fromPinId.startsWith('gnd') || w.toPinId.startsWith('gnd'))));
check('sketch DHTPIN is D8', /#define DHTPIN 8/.test(tmpl.code));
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

/* -------- Template circuit actually produces readings + LED -------- */
console.log('Template circuit runs: readings show');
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
}

/* ---------------- Console surfaces ---------------- */
console.log('Console keeps Logs / Serial / Logic Analyzer');
{
  // Circuit Diagnostics was removed from the console at the owner's
  // request; the right-side console keeps Logs / Serial / Logic Analyzer.
  const drawer = readFileSync(
    new URL('../src/components/circuit-workspace/BottomDrawer.tsx', import.meta.url), 'utf8');
  check('console has no Circuit Diagnostics tab',
    !drawer.includes('Circuit Diagnostics') && !drawer.includes('CircuitDiagnosticInspector'));
  check('console keeps Logs / Serial Monitor / Logic Analyzer',
    drawer.includes('Serial Monitor') && drawer.includes('Logic Analyzer') && drawer.includes('Logs ('));

}

console.log(`\nDHT11 template: ${passed} passed, ${failed} failed`);
process.exit(failed > 0 ? 1 : 0);
