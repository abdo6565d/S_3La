/**
 * Servo + Auto-Code tests.
 * Run: node tests/auto-code.test.mjs
 *
 * Covers: exact servo angles, sweep, disconnecting signal/power mid-run,
 * detach/read, Auto-Code pin detection from real wiring, and the
 * Ultrasonic -> Servo pairing (distance cm written as the same value
 * in degrees, 0-180) while the distance slider changes during a run.
 */
import assert from 'node:assert/strict';
import { CircuitPhysicsEngine, resetSimulationSession } from '../src/lib/sim/engine.ts';
import { generateAutoCode, detectMcuPin } from '../src/lib/autoCode.ts';
import { STARTER_CODE_TEMPLATES } from '../src/components/circuit-workspace/componentCatalog.ts';

let passed = 0;
function check(name, condition, detail = '') {
  assert.ok(condition, `${name} ${detail}`);
  passed++;
  console.log(`  PASS ${name}`);
}

const knobs = {
  distanceCm: 25, tempCelsius: 24, lightLux: 650, buttonPressed: false,
  potentiometerVal: 512, gasLevelPpm: 120, soilMoisturePercent: 45,
};
const comp = (id, defId, properties = {}) => ({ id, defId, properties, x: 0, y: 0 });
const wire = (id, fc, fp, tc, tp) => ({ id, fromComponentId: fc, fromPinId: fp, toComponentId: tc, toPinId: tp, color: '#fff' });

function runTicks(components, wires, code, ticks, startTick = 0, stepMs = 150) {
  let result = null;
  const angles = [];
  const logs = [];
  for (let t = startTick; t < startTick + ticks; t++) {
    result = CircuitPhysicsEngine.solve({
      components, wires, userCode: code,
      sensorKnobs: knobs, simulationTick: t, stepMs,
    });
    angles.push(result.servoAngle);
    logs.push(...result.serialLogs);
  }
  return { result, angles, logs };
}
function run(components, wires, code, ticks, stepMs = 150) {
  resetSimulationSession();
  return runTicks(components, wires, code, ticks, 0, stepMs);
}

const servoComps = [comp('uno', 'arduino-uno'), comp('servo', 'sg90-servo')];
const servoWires = [
  wire('w1', 'uno', '5v', 'servo', 'vcc'),
  wire('w2', 'uno', 'gnd-1', 'servo', 'gnd'),
  wire('w3', 'uno', 'd9', 'servo', 'pwm'),
];

/* ------------------------- Exact servo angles ------------------------ */
console.log('Servo exact angles 0/45/90/135/180');
for (const target of [0, 45, 90, 135, 180]) {
  const code = `#include <Servo.h>\nServo s;\nvoid setup() { s.attach(9); s.write(${target}); }\nvoid loop() { delay(100); }`;
  const { result } = run(servoComps, servoWires, code, 8);
  check(`write(${target}) -> horn at ${target}deg`, result.servoAngle === target, `got ${result.servoAngle}`);
  check(`write(${target}) metrics angle`, result.elementStates.servo.customMetrics.angle === target);
}

/* ------------------------------ Sweep -------------------------------- */
console.log('Servo sweep 0 -> 180 -> 0');
{
  const code = `
    #include <Servo.h>
    Servo s;
    void setup() { s.attach(9); }
    void loop() {
      for (int pos = 0; pos <= 180; pos += 15) { s.write(pos); delay(100); }
      for (int pos = 180; pos >= 0; pos -= 15) { s.write(pos); delay(100); }
    }`;
  const { angles } = run(servoComps, servoWires, code, 40);
  check('sweep reaches 180', Math.max(...angles) === 180, angles.join(','));
  check('sweep returns toward 0', Math.min(...angles.slice(20)) <= 15, angles.join(','));
}

/* ----------------- Disconnect signal/power mid-run ------------------- */
console.log('Servo disconnects while moving');
{
  const code = `#include <Servo.h>\nServo s;\nvoid setup() { s.attach(9); }\nvoid loop() { s.write(180); delay(50); }`;
  resetSimulationSession();
  const moving = runTicks(servoComps, servoWires, code, 1, 0); // 90 -> 135, still moving
  check('servo moving toward 180', moving.result.servoAngle > 90 && moving.result.servoAngle < 180,
    `${moving.result.servoAngle}`);
  const noSignal = runTicks(servoComps, servoWires.slice(0, 2), code, 6, 1);
  check('signal disconnected mid-run: horn freezes',
    noSignal.angles.every((a) => a === moving.result.servoAngle), noSignal.angles.join(','));
}
{
  const code = `#include <Servo.h>\nServo s;\nvoid setup() { s.attach(9); }\nvoid loop() { s.write(0); delay(50); }`;
  resetSimulationSession();
  const moving = runTicks(servoComps, servoWires, code, 1, 0); // 90 -> 45
  const noPower = runTicks(servoComps, servoWires.slice(1), code, 6, 1);
  check('power disconnected mid-run: horn freezes',
    noPower.angles.every((a) => a === moving.result.servoAngle), noPower.angles.join(','));
  const unwired = run(servoComps, [], code, 8);
  check('servo fully unwired: code does not move it', unwired.result.servoAngle === 90);
}

/* --------------------------- detach / read --------------------------- */
console.log('Servo detach() stops motion, read() reports last angle');
{
  const code = `
    #include <Servo.h>
    Servo s;
    void setup() {
      Serial.begin(9600);
      s.attach(9);
      s.write(180);
      delay(100);
      s.detach();
      Serial.println(s.read());
    }
    void loop() { delay(100); }`;
  const { result, angles, logs } = run(servoComps, servoWires, code, 10);
  check('detach mid-move: horn stops before 180', result.servoAngle < 180, angles.join(','));
  check('read() prints last written angle',
    logs.some((l) => l.message.trim() === '180'),
    JSON.stringify(logs));
}

/* --------------------- Auto-Code: servo only ------------------------- */
console.log('Auto-Code servo-only circuit (signal wired to D9)');
{
  const code = generateAutoCode(servoComps, servoWires);
  check('auto-code has no literal \\n escapes', !code.includes('\\n'));
  check('auto-code detects wired servo pin D9', /SERVO_PIN = 9;/.test(code), code);
  check('auto-code attaches and writes angles',
    code.includes('circuitServo.attach(SERVO_PIN);') && code.includes('circuitServo.write(servoAngle);'));
  const { angles } = run(servoComps, servoWires, code, 60);
  check('auto-code sweep moves horn both ways',
    Math.max(...angles) > 150 && Math.min(...angles.slice(30)) < 60, angles.join(','));
}

/* --------------- Auto-Code: pin detection through parts -------------- */
console.log('Auto-Code pin detection from wiring');
{
  const comps = [
    comp('uno', 'arduino-uno'), comp('led', 'led-5mm'), comp('res', 'resistor-220'),
    comp('dht', 'dht11-sensor'),
  ];
  const wires = [
    wire('w1', 'uno', 'd12', 'res', 'pin-a'),
    wire('w2', 'res', 'pin-b', 'led', 'anode'),
    wire('w3', 'led', 'cathode', 'uno', 'gnd-2'),
    wire('w4', 'uno', '5v', 'dht', 'vcc'),
    wire('w5', 'uno', 'gnd-1', 'dht', 'gnd'),
    wire('w6', 'uno', 'd4', 'dht', 'data'),
  ];
  check('LED pin traced through resistor to D12', detectMcuPin(comps, wires, 'led', 'anode') === '12');
  const code = generateAutoCode(comps, wires);
  check('auto-code uses detected LED pin', /LED_PIN = 12;/.test(code), code);
  check('auto-code uses detected DHT pin (not hardcoded 8)', /#define DHTPIN 4/.test(code), code);
  const { result, logs } = run(comps, wires, code, 6);
  check('auto-code LED+DHT sketch runs without errors',
    !logs.some((l) => l.level === 'error'), JSON.stringify(logs));
}

/* --------- Ultrasonic -> Servo: distance cm = angle degrees ---------- */
console.log('Ultrasonic distance -> servo angle (same value, 0-180)');
const ultraServoComps = (distance) => [
  comp('uno', 'arduino-uno'),
  comp('sonar', 'hc-sr04', { sensorValue: distance }),
  comp('servo', 'sg90-servo'),
];
const ultraServoWires = [
  wire('w1', 'uno', '5v', 'sonar', 'vcc'),
  wire('w2', 'uno', 'gnd-top', 'sonar', 'gnd'),
  wire('w3', 'uno', 'd9', 'sonar', 'trig'),
  wire('w4', 'uno', 'd10', 'sonar', 'echo'),
  wire('w5', 'uno', '5v', 'servo', 'vcc'),
  wire('w6', 'uno', 'gnd-1', 'servo', 'gnd'),
  wire('w7', 'uno', 'd11', 'servo', 'pwm'),
];
{
  const code = generateAutoCode(ultraServoComps(25), ultraServoWires);
  check('auto-code detects trig/echo/servo pins',
    /TRIG_PIN = 9;/.test(code) && /ECHO_PIN = 10;/.test(code) && /SERVO_PIN = 11;/.test(code), code);
  check('auto-code maps distance to angle with constrain',
    code.includes('int angle = constrain((int)distance, 0, 180);') &&
    code.includes('circuitServo.write(angle);'), code);

  // Move the distance slider during the run: 0 -> 90 -> 180 -> 45 -> 250.
  resetSimulationSession();
  let tick = 0;
  const seen = [];
  for (const distance of [0, 90, 180, 45, 250]) {
    const { result, logs } = runTicks(ultraServoComps(distance), ultraServoWires, code, 10, tick);
    tick += 10;
    seen.push(`${distance}cm->${result.servoAngle}deg`);
    const expected = Math.min(distance, 180);
    check(`distance ${distance}cm -> servo ${expected}deg`,
      Math.abs(result.servoAngle - expected) <= 2, `got ${result.servoAngle}`);
    check(`distance ${distance}cm printed to Serial`,
      logs.some((l) => l.message.includes('Servo Angle:')),
      JSON.stringify(logs.slice(-3)));
  }
  console.log('  slider sweep:', seen.join('  '));

  // Disconnecting the servo signal freezes the horn even as distance changes.
  const noSignal = ultraServoWires.filter((w) => w.id !== 'w7');
  const frozen = runTicks(ultraServoComps(10), noSignal, code, 8, tick);
  check('servo signal disconnected: distance change does not move horn',
    frozen.angles.every((a) => a === frozen.angles[0]), frozen.angles.join(','));
}

/* ----------------- Ready-made template in the builder ---------------- */
console.log('Ultrasonic -> Servo starter template');
{
  const tpl = STARTER_CODE_TEMPLATES.find((t) => t.id === 'ultrasonic-servo');
  check('template exists in builder template list', Boolean(tpl));
  check('template wires servo to D11 (no clash with trig D9/echo D10)',
    tpl.code.includes('SERVO_PIN = 11') && tpl.code.includes('TRIG_PIN = 9'));
  resetSimulationSession();
  let tick = 0;
  for (const distance of [0, 90, 180]) {
    const { result } = runTicks(ultraServoComps(distance), ultraServoWires, tpl.code, 10, tick);
    tick += 10;
    check(`template: distance ${distance}cm -> servo ${distance}deg`,
      Math.abs(result.servoAngle - distance) <= 2, `got ${result.servoAngle}`);
  }
}

console.log(`\nAll servo + auto-code tests passed (${passed} checks).`);
