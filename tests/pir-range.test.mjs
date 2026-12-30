/** PIR HC-SR501: board range (SENS 3-7m) + hold time (TIME) + person distance/motion. */
import { CircuitPhysicsEngine, resetSimulationSession } from '../src/lib/sim/engine.ts';
let passed = 0, failed = 0;
const check = (n, c, d = '') => { c ? (passed++, console.log('  PASS ' + n)) : (failed++, console.log('  FAIL ' + n + ' ' + d)); };
const knobs = { distanceCm: 25, tempCelsius: 24, lightLux: 650, buttonPressed: false, potentiometerVal: 512, gasLevelPpm: 120, soilMoisturePercent: 45 };
const comp = (id, defId, properties = {}) => ({ id, defId, properties, x: 0, y: 0 });
const wire = (id, fc, fp, tc, tp) => ({ id, fromComponentId: fc, fromPinId: fp, toComponentId: tc, toPinId: tp, color: '#fff' });
const code = 'void setup(){pinMode(2,INPUT);pinMode(13,OUTPUT);Serial.begin(9600);} void loop(){int m=digitalRead(2);digitalWrite(13,m);Serial.println(m);delay(100);}';

// One continuous session: mutate PIR properties / wires between ticks like the UI sliders do.
function scenario() {
  resetSimulationSession();
  const pir = comp('s', 'pir-sensor', { sensorValue: 3, detectionRangeM: 5, holdSeconds: 2, motionActive: false });
  const comps = [comp('uno', 'arduino-uno'), pir,
    comp('led', 'led-5mm', { color: 'Red' }), comp('r', 'resistor-220', { resistance: '220Ω' })];
  let wires = [wire('pv', 'uno', '5v', 's', 'vcc'), wire('pg', 'uno', 'gnd-1', 's', 'gnd'),
    wire('o', 's', 'out', 'uno', 'd2'), wire('a', 'uno', 'd13', 'r', 'pin-a'),
    wire('b', 'r', 'pin-b', 'led', 'anode'), wire('c', 'led', 'cathode', 'uno', 'gnd-1')];
  let tick = 0;
  const step = (n = 4) => {
    let r = null;
    for (let i = 0; i < n; i++) r = CircuitPhysicsEngine.solve({ components: comps, wires, userCode: code, sensorKnobs: knobs, simulationTick: tick++, stepMs: 150 });
    return r;
  };
  return { pir, step, setWires: (w) => { wires = w; }, getWires: () => wires };
}

console.log('PIR range / motion / hold');
{
  const { pir, step, setWires, getWires } = scenario();
  let r = step();
  check('still person inside range -> LOW, LED off', !r.elementStates.led.isPowered && r.elementStates.s.customMetrics.detected === 'no', JSON.stringify(r.elementStates.s.customMetrics));

  pir.properties.motionActive = true; // moving at 3m, range 5m
  r = step();
  check('motion inside range (3m <= 5m) -> HIGH, LED on', r.elementStates.led.isPowered && r.elementStates.s.customMetrics.detected === 'yes', JSON.stringify(r.elementStates.s.customMetrics));
  check('metrics carry distance/range', r.elementStates.s.customMetrics.personDistanceM === 3 && r.elementStates.s.customMetrics.detectionRangeM === 5);

  pir.properties.sensorValue = 8; // person walks out to 8m while still moving; hold 2s keeps HIGH briefly
  r = step(2);
  check('just left range -> hold keeps HIGH', r.elementStates.led.isPowered);
  r = step(20); // >2s virtual
  check('outside range (8m > 5m) after hold -> LOW despite motion', !r.elementStates.led.isPowered && r.elementStates.s.customMetrics.inRange === 'no', JSON.stringify(r.elementStates.s.customMetrics));

  pir.properties.detectionRangeM = 7; pir.properties.sensorValue = 6.5; // widen board SENS, person back inside
  r = step();
  check('range widened to 7m, motion at 6.5m -> HIGH again', r.elementStates.led.isPowered);

  pir.properties.motionActive = false; // stops moving: hold 2s then LOW
  r = step(4);
  check('motion stopped -> hold keeps HIGH', r.elementStates.led.isPowered);
  r = step(20);
  check('hold expired -> LOW', !r.elementStates.led.isPowered);

  pir.properties.motionActive = true;
  r = step();
  check('motion again inside range -> HIGH', r.elementStates.led.isPowered);
  setWires(getWires().filter((w) => w.id !== 'pv')); // disconnect VCC
  r = step();
  check('power disconnected -> LOW immediately', !r.elementStates.led.isPowered && !r.elementStates.s.isPowered);
  setWires([...getWires(), wire('pv', 'uno', '5v', 's', 'vcc')]);
  r = step();
  check('power reconnected, motion in range -> HIGH', r.elementStates.led.isPowered);
  setWires(getWires().filter((w) => w.id !== 'o')); // disconnect OUT data
  r = step();
  check('OUT disconnected -> code reads LOW, LED off', !r.elementStates.led.isPowered);
}

console.log('PIR boundary + legacy');
{
  const { pir, step } = scenario();
  pir.properties.motionActive = true;
  pir.properties.sensorValue = 5; // exactly at range edge
  check('distance == range -> detected', step().elementStates.led.isPowered);
  pir.properties.sensorValue = 5.5;
  step(20);
  check('distance just beyond range -> not detected', !step().elementStates.led.isPowered);
}
{
  resetSimulationSession();
  const comps = [comp('uno', 'arduino-uno'), comp('s', 'pir-sensor', { sensorValue: 100 })];
  const wires = [wire('pv', 'uno', '5v', 's', 'vcc'), wire('pg', 'uno', 'gnd-1', 's', 'gnd'), wire('o', 's', 'out', 'uno', 'd2')];
  let r = null;
  for (let t = 0; t < 6; t++) r = CircuitPhysicsEngine.solve({ components: comps, wires, userCode: code, sensorKnobs: knobs, simulationTick: t, stepMs: 150 });
  check('legacy 100% motion project still HIGH', r.elementStates.s.customMetrics.detected === 'yes', JSON.stringify(r.elementStates.s.customMetrics));
}

console.log(`\nPIR range: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
