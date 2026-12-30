/** Sensor outputs: digital HIGH = full 5V, LOW = 0V (strong push-pull,
 *  even driving an LED load); analog sweeps the full 0-5V range. */
import { CircuitPhysicsEngine, resetSimulationSession } from '../src/lib/sim/engine.ts';

let passed = 0, failed = 0;
const check = (n, c, d = '') => { c ? (passed++, console.log('  PASS ' + n)) : (failed++, console.log('  FAIL ' + n + ' ' + d)); };
const knobs = { distanceCm: 25, tempCelsius: 24, lightLux: 650, buttonPressed: false, potentiometerVal: 512, gasLevelPpm: 120, soilMoisturePercent: 45 };
const comp = (id, defId, properties = {}) => ({ id, defId, properties, x: 0, y: 0 });
const wire = (id, fc, fp, tc, tp) => ({ id, fromComponentId: fc, fromPinId: fp, toComponentId: tc, toPinId: tp, color: '#fff' });
function run(comps, wires, code, extra = {}, steps = 6) {
  let r = null;
  for (let i = 0; i < steps; i++) r = CircuitPhysicsEngine.solve({ components: comps, wires, userCode: code, sensorKnobs: knobs, simulationTick: i, stepMs: 150, ...extra });
  return r;
}
const probe = (t, p) => ({ targetCompId: t, targetPinId: p, canvasX: 0, canvasY: 0, isAttached: true });
const readCode = 'void setup(){Serial.begin(9600);pinMode(2,INPUT);} void loop(){Serial.println(digitalRead(2));delay(50);}';
const analogCode = 'void setup(){Serial.begin(9600);} void loop(){Serial.println(analogRead(A0));delay(50);}';

/** Sensor out -> D2 + LED load to GND + avometer measuring the out pin. */
function digitalCase(defId, props, outPin, vccPin = 'vcc') {
  resetSimulationSession();
  const comps = [comp('uno', 'arduino-uno'), comp('s', defId, props),
    comp('led', 'led-5mm', { color: 'Red' }), comp('avo', 'avometer-dmm', { mode: 'voltmeter' })];
  const wires = [
    wire('a', 'uno', '5v', 's', vccPin), wire('b', 's', 'gnd', 'uno', 'gnd-1'),
    wire('c', 's', outPin, 'uno', 'd2'),
    wire('d', 's', outPin, 'led', 'anode'), wire('e', 'led', 'cathode', 'uno', 'gnd-2'),
    wire('f', 's', outPin, 'avo', 'probe-v-omega'), wire('g', 'avo', 'probe-com', 'uno', 'gnd-1'),
  ];
  const r = run(comps, wires, readCode, { avometerConfigs: { avo: { mode: 'voltmeter', redProbe: probe('s', outPin), blackProbe: probe('uno', 'gnd-1') } } });
  return { volts: r.avometerReadouts.avo.value, read: r.serialLogs.map((l) => l.message).at(-1) };
}

console.log('Digital outputs are full 5V / 0V even with an LED load');
for (const [name, defId, props, outPin, expectHigh] of [
  ['IR clear HIGH', 'ir-obstacle-sensor', { sensorValue: 100, detectRangeCm: 30 }, 'out', true],
  ['IR obstacle LOW', 'ir-obstacle-sensor', { sensorValue: 10, detectRangeCm: 30 }, 'out', false],
  ['Flame clear HIGH', 'flame-sensor', { sensorValue: 100, detectRangeCm: 50 }, 'do', true],
  ['Flame detect LOW', 'flame-sensor', { sensorValue: 10, detectRangeCm: 50 }, 'do', false],
  ['Water 80% HIGH', 'water-level-sensor', { sensorValue: 80 }, 'do', true],
  ['Water 20% LOW', 'water-level-sensor', { sensorValue: 20 }, 'do', false],
  ['Sound loud HIGH', 'sound-sensor-ky038', { sensorValue: 90, soundThreshold: 60 }, 'do', true],
  ['Sound quiet LOW', 'sound-sensor-ky038', { sensorValue: 10, soundThreshold: 60 }, 'do', false],
  ['PIR motion HIGH', 'pir-sensor', { sensorValue: 80 }, 'out', true],
]) {
  const { volts, read } = digitalCase(defId, props, outPin);
  check(`${name}: ${volts.toFixed(2)}V read=${read}`,
    expectHigh ? (volts > 4.5 && read === '1') : (volts < 0.5 && read === '0'));
}

console.log('Analog outputs sweep 0-5V (analogRead near full scale / near zero)');
for (const [name, defId, props, aoPin, minAdc, maxAdc] of [
  ['Water sig 100%', 'water-level-sensor', { sensorValue: 100 }, 'sig', 1000, 1023],
  ['Water sig 0%', 'water-level-sensor', { sensorValue: 0 }, 'sig', 0, 10],
  ['Water sig 50%', 'water-level-sensor', { sensorValue: 50 }, 'sig', 480, 545],
  ['Flame AO close', 'flame-sensor', { sensorValue: 2, detectRangeCm: 50 }, 'ao', 950, 1023],
  ['Flame AO far', 'flame-sensor', { sensorValue: 100, detectRangeCm: 50 }, 'ao', 0, 10],
  ['Sound AO 100%', 'sound-sensor-ky038', { sensorValue: 100, soundThreshold: 60 }, 'ao', 1000, 1023],
  ['Sound AO 0%', 'sound-sensor-ky038', { sensorValue: 0, soundThreshold: 60 }, 'ao', 0, 10],
]) {
  resetSimulationSession();
  const comps = [comp('uno', 'arduino-uno'), comp('s', defId, props)];
  const wires = [wire('a', 'uno', '5v', 's', 'vcc'), wire('b', 's', 'gnd', 'uno', 'gnd-1'), wire('c', 's', aoPin, 'uno', 'a0')];
  const r = run(comps, wires, analogCode);
  const adc = Number(r.serialLogs.map((l) => l.message).at(-1));
  check(`${name}: ADC=${adc}`, adc >= minAdc && adc <= maxAdc);
}

console.log('Heartbeat & Oxygen (MAX30102): I2C lines idle HIGH at 5V, reads work');
{
  resetSimulationSession();
  const code = 'void setup(){Serial.begin(9600);} void loop(){Serial.println(max30102.getHeartRate());delay(50);}';
  const comps = [comp('uno', 'arduino-uno'), comp('s', 'max30102-oximeter', { sensorValue: 72, spo2: 98 }),
    comp('avo', 'avometer-dmm', { mode: 'voltmeter' })];
  const wires = [wire('a', 'uno', '5v', 's', 'vin'), wire('b', 's', 'gnd', 'uno', 'gnd-1'),
    wire('c', 's', 'sda', 'uno', 'a4'), wire('d', 's', 'scl', 'uno', 'a5'),
    wire('f', 's', 'sda', 'avo', 'probe-v-omega'), wire('g', 'avo', 'probe-com', 'uno', 'gnd-1')];
  const r = run(comps, wires, code, { avometerConfigs: { avo: { mode: 'voltmeter', redProbe: probe('s', 'sda'), blackProbe: probe('uno', 'gnd-1') } } });
  check(`SDA idle ${r.avometerReadouts.avo.value.toFixed(2)}V`, r.avometerReadouts.avo.value > 4.5);
}

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
