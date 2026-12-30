/** Potentiometer position control + flame/IR/sound/water/PIR output
 *  voltages as the student sees them: DO/OUT is a full 5V HIGH or 0V
 *  LOW, AO sweeps 0-5V, metrics carry the real pin volts, and a
 *  potentiometer fed from a flame DO follows it (wiper = position x DO). */
import fs from 'node:fs';
import { CircuitPhysicsEngine, resetSimulationSession } from '../src/lib/sim/engine.ts';

let passed = 0, failed = 0;
const check = (n, c, d = '') => { c ? (passed++, console.log('  PASS ' + n)) : (failed++, console.log('  FAIL ' + n + ' ' + d)); };
const knobs = { distanceCm: 25, tempCelsius: 24, lightLux: 650, buttonPressed: false, potentiometerVal: 512, gasLevelPpm: 120, soilMoisturePercent: 45 };
const comp = (id, defId, properties = {}) => ({ id, defId, properties, x: 0, y: 0 });
const wire = (id, fc, fp, tc, tp) => ({ id, fromComponentId: fc, fromPinId: fp, toComponentId: tc, toPinId: tp, color: '#fff' });
const probe = (t, p) => ({ targetCompId: t, targetPinId: p, canvasX: 0, canvasY: 0, isAttached: true });
function run(comps, wires, code, extra = {}, steps = 8) {
  let r = null;
  for (let i = 0; i < steps; i++) r = CircuitPhysicsEngine.solve({ components: comps, wires, userCode: code, sensorKnobs: knobs, simulationTick: i, stepMs: 150, ...extra });
  return r;
}
const code = 'void setup(){Serial.begin(9600);pinMode(2,INPUT);} void loop(){Serial.print(digitalRead(2));Serial.print(" ");Serial.println(analogRead(A0));delay(50);}';

function sensorCase(defId, props, digPin, anaPin) {
  resetSimulationSession();
  const comps = [comp('uno', 'arduino-uno'), comp('s', defId, props),
    comp('avo', 'avometer-dmm', { mode: 'voltmeter' }), comp('avo2', 'avometer-dmm', { mode: 'voltmeter' })];
  const wires = [wire('a', 'uno', '5v', 's', 'vcc'), wire('b', 's', 'gnd', 'uno', 'gnd-1')];
  const cfgs = {};
  if (digPin) {
    wires.push(wire('c', 's', digPin, 'uno', 'd2'), wire('f', 's', digPin, 'avo', 'probe-v-omega'), wire('g', 'avo', 'probe-com', 'uno', 'gnd-1'));
    cfgs.avo = { mode: 'voltmeter', redProbe: probe('s', digPin), blackProbe: probe('uno', 'gnd-1') };
  }
  if (anaPin) {
    wires.push(wire('d', 's', anaPin, 'uno', 'a0'), wire('h', 's', anaPin, 'avo2', 'probe-v-omega'), wire('i', 'avo2', 'probe-com', 'uno', 'gnd-1'));
    cfgs.avo2 = { mode: 'voltmeter', redProbe: probe('s', anaPin), blackProbe: probe('uno', 'gnd-1') };
  }
  const r = run(comps, wires, code, { avometerConfigs: cfgs });
  return { r, digV: r.avometerReadouts.avo?.value, anaV: r.avometerReadouts.avo2?.value,
    serial: r.serialLogs.map((l) => l.message).at(-1), m: r.elementStates.s.customMetrics };
}

console.log('Flame / IR / Sound / Water: avometer + digitalRead + metrics agree (5V / 0V)');
for (const [name, defId, props, dig, ana, high] of [
  ['flame default (detected)', 'flame-sensor', { sensorValue: 25, detectRangeCm: 50 }, 'do', 'ao', false],
  ['flame far (clear)', 'flame-sensor', { sensorValue: 100, detectRangeCm: 50 }, 'do', 'ao', true],
  ['IR default (obstacle)', 'ir-obstacle-sensor', { sensorValue: 18, detectRangeCm: 30 }, 'out', null, false],
  ['IR far (clear)', 'ir-obstacle-sensor', { sensorValue: 80, detectRangeCm: 30 }, 'out', null, true],
  ['sound default (quiet)', 'sound-sensor-ky038', { sensorValue: 20, soundThreshold: 60 }, 'do', 'ao', false],
  ['sound loud', 'sound-sensor-ky038', { sensorValue: 90, soundThreshold: 60 }, 'do', 'ao', true],
  ['water default 40%', 'water-level-sensor', { sensorValue: 40 }, 'do', 'sig', false],
  ['water 90%', 'water-level-sensor', { sensorValue: 90 }, 'do', 'sig', true],
]) {
  const { digV, anaV, serial, m } = sensorCase(defId, props, dig, ana);
  const metricV = m.doVoltage ?? m.outVoltage;
  check(`${name}: avo=${digV?.toFixed(2)}V metric=${metricV}V serial=${serial}`,
    high ? (digV > 4.95 && metricV > 4.95 && serial.startsWith('1'))
         : (digV < 0.05 && metricV < 0.05 && serial.startsWith('0')));
  if (ana) check(`${name}: analog avo=${anaV?.toFixed(2)}V`, anaV >= 0 && anaV <= 5.01);
}

console.log('Potentiometer fed from flame DO: wiper follows position x DO, never stuck at zero when DO is HIGH');
for (const [name, flameProps, pos, expect] of [
  ['DO HIGH, pot 0%', { sensorValue: 100, detectRangeCm: 50 }, 0, 0],
  ['DO HIGH, pot 50%', { sensorValue: 100, detectRangeCm: 50 }, 512, 2.5],
  ['DO HIGH, pot 100%', { sensorValue: 100, detectRangeCm: 50 }, 1023, 5],
  ['DO LOW (flame), pot 100%', { sensorValue: 5, detectRangeCm: 50 }, 1023, 0],
]) {
  resetSimulationSession();
  const comps = [comp('uno', 'arduino-uno'), comp('s', 'flame-sensor', flameProps),
    comp('pot', 'potentiometer', { resistanceValue: 10, resistanceUnit: 'kΩ', sensorValue: pos, currentValue: pos }),
    comp('avo', 'avometer-dmm', { mode: 'voltmeter' })];
  const wires = [wire('a', 'uno', '5v', 's', 'vcc'), wire('b', 's', 'gnd', 'uno', 'gnd-1'),
    wire('c', 's', 'do', 'pot', 'vcc'), wire('d', 'pot', 'gnd', 'uno', 'gnd-2'),
    wire('e', 'pot', 'wiper', 'uno', 'a0'),
    wire('f', 'pot', 'wiper', 'avo', 'probe-v-omega'), wire('g', 'avo', 'probe-com', 'uno', 'gnd-1')];
  const r = run(comps, wires, code, { avometerConfigs: { avo: { mode: 'voltmeter', redProbe: probe('pot', 'wiper'), blackProbe: probe('uno', 'gnd-1') } } });
  const v = r.avometerReadouts.avo.value;
  const adc = Number(r.serialLogs.map((l) => l.message).at(-1).split(' ')[1]);
  check(`${name}: wiper=${v.toFixed(2)}V adc=${adc} (expect ~${expect}V)`,
    Math.abs(v - expect) < 0.15 && Math.abs(adc - expect / 5 * 1023) < 40);
  check(`${name}: pot metrics position=${r.elementStates.pot.customMetrics.wiperPercent}%`,
    Math.abs(r.elementStates.pot.customMetrics.wiperPercent - pos / 1023 * 100) <= 1);
}

console.log('UI wiring: position control reachable, real DO/AO readouts, knob follows position');
const quick = fs.readFileSync(new URL('../src/components/circuit-workspace/QuickControlsOverlay.tsx', import.meta.url), 'utf8');
const canvas = fs.readFileSync(new URL('../src/components/circuit-workspace/InteractiveCanvas.tsx', import.meta.url), 'utf8');
const widget = fs.readFileSync(new URL('../src/components/circuit-workspace/InteractiveSensorControlWidget.tsx', import.meta.url), 'utf8');
const renderer = fs.readFileSync(new URL('../src/components/circuit-workspace/ComponentSvgRenderer.tsx', import.meta.url), 'utf8');
check('pot panel: OK step then position slider + rotary knob',
  quick.includes('OK — control the position') && quick.includes('aria-label="Potentiometer position"') && quick.includes('aria-label="Potentiometer knob"'));
check('canvas: duplicate pot slider panel suppressed, knob drag hotspot present',
  canvas.includes("if (comp.defId === 'potentiometer') return null;") && canvas.includes('Potentiometer knob on canvas'));
check('widget: real DO/AO readout for flame/IR/sound/water/PIR',
  widget.includes("case 'flame-sensor'") && widget.includes("case 'ir-obstacle-sensor'") && widget.includes('realOutStrip'));
check('renderer: knob angle from position, not wiper voltage',
  renderer.includes('Knob angle shows the wiper POSITION') && !renderer.includes('Number(metrics.wiperVoltage) / 5'));

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
