/** UX review fixes: pump tank reset, potentiometer total value, RFID access
 * metric, IR/flame detection metric, resistor value+unit in engine. */
import { CircuitPhysicsEngine, resetSimulationSession, resistanceOhms } from '../src/lib/sim/engine.ts';

let passed = 0, failed = 0;
const check = (n, c, d = '') => { c ? (passed++, console.log('  PASS ' + n)) : (failed++, console.log('  FAIL ' + n + ' ' + d)); };
const knobs = { distanceCm: 25, tempCelsius: 24, lightLux: 650, buttonPressed: false, potentiometerVal: 512, gasLevelPpm: 120, soilMoisturePercent: 45 };
const comp = (id, defId, properties = {}) => ({ id, defId, properties, x: 0, y: 0 });
const wire = (id, fc, fp, tc, tp) => ({ id, fromComponentId: fc, fromPinId: fp, toComponentId: tc, toPinId: tp, color: '#fff' });
function run(comps, wires, code, steps = 6) {
  let r = null;
  for (let i = 0; i < steps; i++) {
    r = CircuitPhysicsEngine.solve({ components: comps, wires, userCode: code, sensorKnobs: knobs, simulationTick: i, stepMs: 150 });
  }
  return r;
}
const uno = () => comp('uno', 'arduino-uno');
const code = 'void setup(){} void loop(){delay(100);}';

console.log('Pump tank resets when pump stops');
{
  resetSimulationSession();
  const pump = comp('pump', 'water-pump');
  const wires = [wire('a', 'uno', '5v', 'pump', 'pos'), wire('b', 'pump', 'neg', 'uno', 'gnd-1')];
  let r = run([uno(), pump], wires, code, 20);
  const filled = r.elementStates.pump.customMetrics.tankPercent;
  check('tank fills while pumping', filled > 10, 'tank=' + filled);
  r = run([uno(), pump], wires.filter(w => w.id !== 'a'), code, 2);
  check('power off -> tank back to 0', r.elementStates.pump.customMetrics.tankPercent === 0,
    JSON.stringify(r.elementStates.pump.customMetrics));
  r = run([uno(), pump], wires, code, 4);
  check('repeats fill from zero', r.elementStates.pump.customMetrics.tankPercent > 0 &&
    r.elementStates.pump.customMetrics.tankPercent < filled, 'tank=' + r.elementStates.pump.customMetrics.tankPercent);
}

console.log('Potentiometer total value editable');
{
  check('1MΩ from value+unit', resistanceOhms({ resistanceValue: 1, resistanceUnit: 'MΩ' }, 10000) === 1_000_000);
  check('470Ω from value+unit', resistanceOhms({ resistanceValue: 470, resistanceUnit: 'Ω' }, 10000) === 470);
  resetSimulationSession();
  const pot = comp('pot', 'potentiometer', { sensorValue: 512, resistanceValue: 1, resistanceUnit: 'MΩ', resistance: '1MΩ' });
  const wires = [wire('v', 'uno', '5v', 'pot', 'vcc'), wire('g', 'pot', 'gnd', 'uno', 'gnd-1'), wire('w', 'pot', 'wiper', 'uno', 'a0')];
  let r = run([uno(), pot], wires, code);
  const m = r.elementStates.pot.customMetrics;
  check('metrics show 1MΩ total split ~500k/500k', m.totalOhms === 1_000_000 && Math.abs(m.upperOhms - 500_000) < 2000 && Math.abs(m.lowerOhms - 500_000) < 2000, JSON.stringify(m));
  check('wiper still ~2.5V at centre', Math.abs(m.wiperVoltage - 2.5) < 0.1, 'v=' + m.wiperVoltage);
  const iMega = r.elementStates.pot.currentAmps;
  pot.properties.resistanceValue = 10; pot.properties.resistanceUnit = 'kΩ'; pot.properties.resistance = '10kΩ';
  r = run([uno(), pot], wires, code);
  check('10kΩ draws ~100x current of 1MΩ', r.elementStates.pot.currentAmps > iMega * 50,
    `1M=${iMega} 10k=${r.elementStates.pot.currentAmps}`);
}

console.log('RFID access metric');
{
  resetSimulationSession();
  const rfid = comp('rf', 'rfid-rc522', {
    rfidCards: [
      { uid: 'DE AD BE EF', shape: 'card', authorized: true },
      { uid: '04 A3 1F 2B', shape: 'fob', authorized: false },
    ],
    selectedCardIndex: 0, cardPresent: false, tapCounter: 0,
  });
  const wires = [wire('v', 'uno', '3v3', 'rf', 'vcc33'), wire('g', 'rf', 'gnd', 'uno', 'gnd-1')];
  let r = run([uno(), rfid], wires, code);
  check('no card -> access none', r.elementStates.rf.customMetrics.access === 'none');
  rfid.properties.cardPresent = true; rfid.properties.tapCounter = 1;
  r = run([uno(), rfid], wires, code, 2);
  check('authorized card -> granted', r.elementStates.rf.customMetrics.access === 'granted', JSON.stringify(r.elementStates.rf.customMetrics));
  rfid.properties.selectedCardIndex = 1;
  r = run([uno(), rfid], wires, code, 2);
  check('unauthorized fob -> denied', r.elementStates.rf.customMetrics.access === 'denied');
}

console.log('IR / flame detection metric (test LED)');
{
  resetSimulationSession();
  const ir = comp('ir', 'ir-obstacle-sensor', { sensorValue: 18, detectRangeCm: 30 });
  const fl = comp('fl', 'flame-sensor', { sensorValue: 80, detectRangeCm: 50 });
  const wires = [wire('a', 'uno', '5v', 'ir', 'vcc'), wire('b', 'ir', 'gnd', 'uno', 'gnd-1'),
    wire('c', 'uno', '5v', 'fl', 'vcc'), wire('d', 'fl', 'gnd', 'uno', 'gnd-1')];
  let r = run([uno(), ir, fl], wires, code);
  check('IR obstacle in range -> detected', r.elementStates.ir.customMetrics.detected === 'yes');
  check('flame out of range -> not detected', r.elementStates.fl.customMetrics.detected === 'no');
  ir.properties.sensorValue = 60; fl.properties.sensorValue = 20;
  r = run([uno(), ir, fl], wires, code);
  check('IR clear / flame detected after move', r.elementStates.ir.customMetrics.detected === 'no' &&
    r.elementStates.fl.customMetrics.detected === 'yes');
}

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
