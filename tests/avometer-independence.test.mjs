/** Multiple avometers: each independent (own mode + reading), no freeze. */
import { CircuitPhysicsEngine, resetSimulationSession } from '../src/lib/sim/engine.ts';
import fs from 'node:fs';

let passed = 0, failed = 0;
const check = (n, c, d = '') => { c ? (passed++, console.log('  PASS ' + n)) : (failed++, console.log('  FAIL ' + n + ' ' + d)); };
const knobs = { distanceCm: 25, tempCelsius: 24, lightLux: 650, buttonPressed: false, potentiometerVal: 512, gasLevelPpm: 120, soilMoisturePercent: 45 };
const comp = (id, defId, properties = {}) => ({ id, defId, properties, x: 0, y: 0 });
const wire = (id, fc, fp, tc, tp) => ({ id, fromComponentId: fc, fromPinId: fp, toComponentId: tc, toPinId: tp, color: '#fff' });
const code = 'void setup(){} void loop(){delay(50);}';
function run(comps, wires, extra = {}, steps = 5) {
  let r = null;
  for (let i = 0; i < steps; i++) r = CircuitPhysicsEngine.solve({ components: comps, wires, userCode: code, sensorKnobs: knobs, simulationTick: i, stepMs: 150, ...extra });
  return r;
}
const probe = (targetCompId, targetPinId) => ({ targetCompId, targetPinId, canvasX: 0, canvasY: 0, isAttached: true });

console.log('Two avometers: voltmeter on 5V + ammeter in series, independent');
{
  resetSimulationSession();
  const avoV = comp('avoV', 'avometer-dmm', { mode: 'voltmeter' });
  const avoA = comp('avoA', 'avometer-dmm', { mode: 'ammeter' });
  const comps = [comp('uno', 'arduino-uno'), avoV, avoA,
    comp('led', 'led-5mm', { color: 'Red' }),
    comp('r', 'resistor-220', { resistanceValue: 220, resistanceUnit: 'Ω' })];
  const wires = [
    // avoV across the 5V rail
    wire('v1', 'uno', '5v', 'avoV', 'probe-v-omega'),
    wire('v2', 'avoV', 'probe-com', 'uno', 'gnd-1'),
    // avoA in series with resistor + LED
    wire('a1', 'uno', '5v', 'avoA', 'probe-10a'),
    wire('a2', 'avoA', 'probe-com', 'r', 'pin-a'),
    wire('a3', 'r', 'pin-b', 'led', 'anode'),
    wire('a4', 'led', 'cathode', 'uno', 'gnd-2'),
  ];
  const cfgs = { avometerConfigs: {
    avoV: { mode: 'voltmeter', redProbe: probe('uno', '5v'), blackProbe: probe('uno', 'gnd-1') },
    avoA: { mode: 'ammeter', redProbe: probe('uno', '5v'), blackProbe: probe('r', 'pin-a') },
  } };
  let r = run(comps, wires, cfgs);
  check('readouts keyed per instance', !!r.avometerReadouts.avoV && !!r.avometerReadouts.avoA, JSON.stringify(Object.keys(r.avometerReadouts || {})));
  check('avoV reads ~5V', Math.abs(r.avometerReadouts.avoV.value - 5) < 0.3 && r.avometerReadouts.avoV.mode === 'voltmeter', JSON.stringify(r.avometerReadouts.avoV));
  check('avoA reads ~13mA, different from avoV', r.avometerReadouts.avoA.value > 0.008 && r.avometerReadouts.avoA.value < 0.02 && r.avometerReadouts.avoA.mode === 'ammeter', JSON.stringify(r.avometerReadouts.avoA));
  check('LED lit through ammeter', r.elementStates.led.isPowered);

  // Switch ONLY avoA to voltmeter: avoV must not change.
  avoA.properties.mode = 'voltmeter';
  cfgs.avometerConfigs.avoA.mode = 'voltmeter';
  r = run(comps, wires, cfgs);
  check('switching avoA mode leaves avoV at ~5V voltmeter',
    Math.abs(r.avometerReadouts.avoV.value - 5) < 0.3 && r.avometerReadouts.avoV.mode === 'voltmeter', JSON.stringify(r.avometerReadouts.avoV));
  check('avoA now voltmeter (own mode)', r.avometerReadouts.avoA.mode === 'voltmeter', JSON.stringify(r.avometerReadouts.avoA));
  avoA.properties.mode = 'ammeter';
  cfgs.avometerConfigs.avoA.mode = 'ammeter';

  // No configs at all: probes/mode derived per instance from wires+properties.
  r = run(comps, wires);
  check('no config: avoV ~5V from its own wires', Math.abs(r.avometerReadouts.avoV.value - 5) < 0.3, JSON.stringify(r.avometerReadouts.avoV));
  check('no config: avoA ~13mA from its own wires', r.avometerReadouts.avoA.value > 0.008 && r.avometerReadouts.avoA.value < 0.02, JSON.stringify(r.avometerReadouts.avoA));
}

console.log('Third avometer as ohmmeter does not disturb the other two');
{
  resetSimulationSession();
  const comps = [comp('uno', 'arduino-uno'),
    comp('avoV', 'avometer-dmm', { mode: 'voltmeter' }),
    comp('avoO', 'avometer-dmm', { mode: 'ohmmeter' }),
    comp('r', 'resistor-220', { resistanceValue: 220, resistanceUnit: 'Ω' })];
  const wires = [
    wire('v1', 'uno', '5v', 'avoV', 'probe-v-omega'),
    wire('v2', 'avoV', 'probe-com', 'uno', 'gnd-1'),
    wire('o1', 'avoO', 'probe-v-omega', 'r', 'pin-a'),
    wire('o2', 'avoO', 'probe-com', 'r', 'pin-b'),
  ];
  const r = run(comps, wires);
  check('ohmmeter reads 220Ω', Math.abs(r.avometerReadouts.avoO.value - 220) < 1, JSON.stringify(r.avometerReadouts.avoO));
  check('voltmeter still ~5V', Math.abs(r.avometerReadouts.avoV.value - 5) < 0.3, JSON.stringify(r.avometerReadouts.avoV));
}

console.log('Many avometers + breadboard: solve stays fast (no freeze)');
{
  resetSimulationSession();
  const comps = [comp('uno', 'arduino-uno'), comp('bb', 'breadboard-full', {})];
  const wires = [wire('p', 'uno', '5v', 'bb', 'rail-top-pos-1'), wire('g', 'uno', 'gnd-1', 'bb', 'rail-top-neg-1')];
  for (let i = 0; i < 6; i++) {
    comps.push(comp(`avo${i}`, 'avometer-dmm', { mode: i % 2 ? 'ammeter' : 'voltmeter' }));
    wires.push(wire(`w${i}a`, 'uno', '5v', `avo${i}`, 'probe-v-omega'));
    wires.push(wire(`w${i}b`, `avo${i}`, 'probe-com', 'uno', 'gnd-2'));
  }
  const t0 = Date.now();
  const r = run(comps, wires, {}, 20);
  const ms = Date.now() - t0;
  check(`20 solves with 6 DMMs + full breadboard fast (${ms}ms)`, ms < 5000, `${ms}ms`);
  check('all 6 readouts present', Object.keys(r.avometerReadouts).length === 6);
}

console.log('UI wiring is per-instance');
{
  const ws = fs.readFileSync(new URL('../src/components/circuit-workspace/CircuitWorkspace.tsx', import.meta.url), 'utf8');
  const canvas = fs.readFileSync(new URL('../src/components/circuit-workspace/InteractiveCanvas.tsx', import.meta.url), 'utf8');
  check('workspace builds avometerConfigs per id', ws.includes('avometerConfigs[avoComp.id]'));
  check('canvas passes readout by comp.id', canvas.includes('avometerReadouts?.[comp.id]'));
}

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
