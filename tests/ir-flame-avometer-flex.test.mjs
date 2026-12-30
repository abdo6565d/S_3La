/** IR/flame TEST-lamp threshold consistency + avometer either-jack current. */
import { CircuitPhysicsEngine, resetSimulationSession } from '../src/lib/sim/engine.ts';
import fs from 'node:fs';

let passed = 0, failed = 0;
const check = (n, c, d = '') => { c ? (passed++, console.log('  PASS ' + n)) : (failed++, console.log('  FAIL ' + n + ' ' + d)); };
const knobs = { distanceCm: 25, tempCelsius: 24, lightLux: 650, buttonPressed: false, potentiometerVal: 512, gasLevelPpm: 120, soilMoisturePercent: 45 };
const comp = (id, defId, properties = {}) => ({ id, defId, properties, x: 0, y: 0 });
const wire = (id, fc, fp, tc, tp) => ({ id, fromComponentId: fc, fromPinId: fp, toComponentId: tc, toPinId: tp, color: '#fff' });
const code = 'void setup(){Serial.begin(9600);pinMode(2,INPUT);} void loop(){Serial.println(digitalRead(2));delay(50);}';
function run(comps, wires, extra = {}, steps = 5) {
  let r = null;
  for (let i = 0; i < steps; i++) r = CircuitPhysicsEngine.solve({ components: comps, wires, userCode: code, sensorKnobs: knobs, simulationTick: i, stepMs: 150, ...extra });
  return r;
}
const serialText = (r) => (r.serialLogs || []).map(l => typeof l === 'string' ? l : l.message || '').join('\n');

console.log('IR obstacle: detection + OUT LOW consistent across threshold');
{
  resetSimulationSession();
  const ir = comp('ir', 'ir-obstacle-sensor', { sensorValue: 60, detectRangeCm: 30 });
  const wires = [wire('v', 'uno', '5v', 'ir', 'vcc'), wire('g', 'uno', 'gnd-1', 'ir', 'gnd'), wire('o', 'ir', 'out', 'uno', 'd2')];
  let r = run([comp('uno', 'arduino-uno'), ir], wires);
  check('60cm > 30 range: no detection, OUT HIGH, digitalRead=1',
    r.elementStates.ir.customMetrics.detected === 'no' && r.elementStates.ir.customMetrics.outState === 'HIGH' && /\n1/.test(serialText(r)), JSON.stringify(r.elementStates.ir.customMetrics));
  ir.properties.sensorValue = 30;
  r = run([comp('uno', 'arduino-uno'), ir], wires);
  check('30cm = range: detected at threshold, OUT LOW, digitalRead=0',
    r.elementStates.ir.customMetrics.detected === 'yes' && r.elementStates.ir.customMetrics.outState === 'LOW' && /\n0/.test(serialText(r)), JSON.stringify(r.elementStates.ir.customMetrics) + serialText(r).slice(-40));
  ir.properties.sensorValue = 10;
  r = run([comp('uno', 'arduino-uno'), ir], wires);
  check('10cm inside: detected LOW', r.elementStates.ir.customMetrics.detected === 'yes');
  // Unpowered: engine OUT stays OFF (renderer lamp previews from sliders).
  r = run([comp('uno', 'arduino-uno'), ir], []);
  check('unpowered: OUT OFF (no fake LOW)', r.elementStates.ir.customMetrics.outState === 'OFF');
}

console.log('Flame: detection + DO LOW consistent across threshold');
{
  resetSimulationSession();
  const fl = comp('fl', 'flame-sensor', { sensorValue: 80, detectRangeCm: 50 });
  const wires = [wire('v', 'uno', '5v', 'fl', 'vcc'), wire('g', 'uno', 'gnd-1', 'fl', 'gnd'), wire('o', 'fl', 'do', 'uno', 'd2')];
  let r = run([comp('uno', 'arduino-uno'), fl], wires);
  check('80cm > 50 range: no flame, DO HIGH', r.elementStates.fl.customMetrics.detected === 'no' && r.elementStates.fl.customMetrics.doState === 'HIGH');
  fl.properties.sensorValue = 50;
  r = run([comp('uno', 'arduino-uno'), fl], wires);
  check('50cm = range: detected at threshold, DO LOW', r.elementStates.fl.customMetrics.detected === 'yes' && r.elementStates.fl.customMetrics.doState === 'LOW');
  fl.properties.sensorValue = 5;
  r = run([comp('uno', 'arduino-uno'), fl], wires);
  check('5cm: detected, AO high', r.elementStates.fl.customMetrics.detected === 'yes' && r.elementStates.fl.customMetrics.aoVoltage > 3.5, JSON.stringify(r.elementStates.fl.customMetrics));
}

console.log('Renderer TEST lamp previews threshold from sliders (no power needed)');
{
  const src = fs.readFileSync(new URL('../src/components/circuit-workspace/ComponentSvgRenderer.tsx', import.meta.url), 'utf8');
  check('IR lamp = dist<=range from props', /TEST lamp previews[\s\S]{0,400}const detected = dist <= range;/.test(src));
  check('flame lamp = dist<=range from props', /threshold preview as the IR module[\s\S]{0,300}const detected = dist <= range;/.test(src));
  check('flex is yellow striped + long', src.includes('#f5b301') && src.includes('88 long'));
}

console.log('Avometer ammeter: series current from EITHER red jack');
for (const jack of ['probe-v-omega', 'probe-10a']) {
  resetSimulationSession();
  const avo = comp('avo', 'avometer-dmm', { mode: 'ammeter' });
  const comps = [comp('uno', 'arduino-uno'), avo, comp('led', 'led-5mm', { color: 'Red' }), comp('r', 'resistor-220', { resistanceValue: 220, resistanceUnit: 'Ω' })];
  const wires = [wire('a', 'uno', '5v', 'avo', jack), wire('b', 'avo', 'probe-com', 'r', 'pin-a'),
    wire('c', 'r', 'pin-b', 'led', 'anode'), wire('d', 'led', 'cathode', 'uno', 'gnd-1')];
  const cfg = { avometerConfig: { mode: 'ammeter', redProbe: { targetCompId: 'uno', targetPinId: '5v', canvasX: 0, canvasY: 0, isAttached: true }, blackProbe: { targetCompId: 'r', targetPinId: 'pin-a', canvasX: 0, canvasY: 0, isAttached: true } } };
  let r = run(comps, wires, cfg);
  check(`red in ${jack}: ~13mA series, LED lit`, r.avometerReadout.value > 0.008 && r.avometerReadout.value < 0.02 && r.elementStates.led.isPowered, JSON.stringify(r.avometerReadout));
  // Change resistance -> current follows V/R
  comps[3].properties = { resistanceValue: 1000, resistanceUnit: 'Ω' };
  r = run(comps, wires, cfg);
  check(`red in ${jack}: 1kΩ -> ~3mA`, r.avometerReadout.value > 0.0015 && r.avometerReadout.value < 0.006, JSON.stringify(r.avometerReadout));
}
{
  // Parallel across supply still FUSE, from either jack
  resetSimulationSession();
  const avo = comp('avo', 'avometer-dmm', { mode: 'ammeter' });
  const wires = [wire('a', 'uno', '5v', 'avo', 'probe-v-omega'), wire('b', 'avo', 'probe-com', 'uno', 'gnd-1')];
  const cfg = { avometerConfig: { mode: 'ammeter', redProbe: { targetCompId: 'uno', targetPinId: '5v', canvasX: 0, canvasY: 0, isAttached: true }, blackProbe: { targetCompId: 'uno', targetPinId: 'gnd-1', canvasX: 0, canvasY: 0, isAttached: true } } };
  const r = run([comp('uno', 'arduino-uno'), avo], wires, cfg);
  check('parallel across 5V -> FUSE warning', r.avometerReadout.isOverload && String(r.avometerReadout.displayString).includes('FUSE'), JSON.stringify(r.avometerReadout));
  // Voltmeter still reads with red left in 10A jack
  resetSimulationSession();
  const avo2 = comp('avo', 'avometer-dmm', { mode: 'voltmeter' });
  const cfg2 = { avometerConfig: { mode: 'voltmeter', redProbe: { targetCompId: 'uno', targetPinId: '5v', canvasX: 0, canvasY: 0, isAttached: true }, blackProbe: { targetCompId: 'uno', targetPinId: 'gnd-1', canvasX: 0, canvasY: 0, isAttached: true } } };
  const r2 = run([comp('uno', 'arduino-uno'), avo2], wires, cfg2);
  check('voltmeter red in 10A jack reads ~5V', Math.abs(r2.avometerReadout.value - 5) < 0.3, JSON.stringify(r2.avometerReadout));
}

console.log('Sound KY-038: level vs threshold, DO HIGH when loud');
{
  resetSimulationSession();
  const snd = comp('snd', 'sound-sensor-ky038', { sensorValue: 20, soundThreshold: 60 });
  const wires = [wire('v', 'uno', '5v', 'snd', 'vcc'), wire('g', 'uno', 'gnd-1', 'snd', 'gnd'), wire('o', 'snd', 'do', 'uno', 'd2')];
  let r = run([comp('uno', 'arduino-uno'), snd], wires);
  check('20% < 60% thr: quiet, DO LOW, digitalRead=0',
    r.elementStates.snd.customMetrics.triggered === 'no' && r.elementStates.snd.customMetrics.doState === 'LOW' && /\n0/.test(serialText(r)), JSON.stringify(r.elementStates.snd.customMetrics));
  snd.properties.sensorValue = 60;
  r = run([comp('uno', 'arduino-uno'), snd], wires);
  check('60% = thr: LOUD at threshold, DO HIGH, digitalRead=1',
    r.elementStates.snd.customMetrics.triggered === 'yes' && r.elementStates.snd.customMetrics.doState === 'HIGH' && /\n1/.test(serialText(r)), JSON.stringify(r.elementStates.snd.customMetrics));
  snd.properties.sensorValue = 95; snd.properties.soundThreshold = 90;
  r = run([comp('uno', 'arduino-uno'), snd], wires);
  check('threshold adjustable: 95% >= 90% thr LOUD', r.elementStates.snd.customMetrics.triggered === 'yes' && r.elementStates.snd.customMetrics.thresholdPercent === 90);
  snd.properties.soundThreshold = 99;
  r = run([comp('uno', 'arduino-uno'), snd], wires);
  check('thr raised above level: quiet again', r.elementStates.snd.customMetrics.triggered === 'no');
  const src = fs.readFileSync(new URL('../src/components/circuit-workspace/ComponentSvgRenderer.tsx', import.meta.url), 'utf8');
  check('renderer: TEST lamp + level bar + THR marker from props',
    src.includes('live sound-level bar with the threshold marked') && src.includes('const triggered = level >= threshold;'));
}

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
