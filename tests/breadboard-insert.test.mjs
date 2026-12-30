/** Legs dropped into breadboard holes connect electrically, no wires:
 * LED + resistor inserted on a half board light from board ties alone.
 * Leg spacing is an exact multiple of the hole pitch (9px col, 11px row). */
import { CircuitPhysicsEngine, resetSimulationSession } from '../src/lib/sim/engine.ts';
import { LEG_DEFS, legHoleConnections, snapOffset } from '../src/lib/breadboardSnap.ts';
import { WORKSPACE_COMPONENTS } from '../src/components/circuit-workspace/componentCatalog.ts';

let passed = 0, failed = 0;
const check = (n, c, d = '') => { c ? (passed++, console.log('  PASS ' + n)) : (failed++, console.log('  FAIL ' + n + ' ' + d)); };
const knobs = { distanceCm: 25, tempCelsius: 24, lightLux: 650, buttonPressed: false, potentiometerVal: 512, gasLevelPpm: 120, soilMoisturePercent: 45 };
const comp = (id, defId, x, y, properties = {}) => ({ id, defId, properties, x, y });
const wire = (id, fc, fp, tc, tp) => ({ id, fromComponentId: fc, fromPinId: fp, toComponentId: tc, toPinId: tp, color: '#fff' });
let tick = 0;
function run(comps, wires, code, steps = 6) {
  let r = null;
  for (let i = 0; i < steps; i++) {
    r = CircuitPhysicsEngine.solve({ components: comps, wires, userCode: code, sensorKnobs: knobs, simulationTick: ++tick, stepMs: 150 });
  }
  return r;
}

console.log('Leg spacing = hole pitch multiples, catalog matches snap defs');
for (const [defId, leg] of Object.entries(LEG_DEFS)) {
  const def = WORKSPACE_COMPONENTS.find(c => c.id === defId);
  check(`${defId} catalog pins match leg defs`, leg.pins.every(lp => {
    const cp = def.pins.find(p => p.id === lp.id);
    return cp && cp.x === lp.x && cp.y === lp.y;
  }));
  const dxs = leg.pins.map(p => p.x), dys = leg.pins.map(p => p.y);
  check(`${defId} spacing on grid`, dxs.every(x => Math.abs(((x - dxs[0]) % 9 + 9) % 9) < 0.01) &&
    dys.every(y => Math.abs(((y - dys[0]) % 11 + 11) % 11) < 0.01),
    JSON.stringify(leg.pins));
}

console.log('LED + resistor inserted on breadboard, no wires to them');
{
  resetSimulationSession();
  // Half board at origin: column c x = 36+(c-1)*9; rows a56 b67 c78 d89 e100.
  const board = comp('bb', 'breadboard-half', 0, 0);
  const uno = comp('uno', 'arduino-uno', -400, 0);
  // Resistor: pin-a in e5 (72,100), pin-b in e14 (153,100).
  const res = comp('r', 'resistor-220', 72 - 9.5, 100 - 22, { resistanceValue: 220, resistanceUnit: 'Ω' });
  // LED: anode in e14 (153,100) sharing resistor-b column; cathode in d17 (180,89).
  const led = comp('led', 'led-5mm', 153 - 26.5, 100 - 80, { color: 'Red' });
  const conns = legHoleConnections([board, res, led]);
  check('all 4 legs inserted in holes', conns.length === 4, JSON.stringify(conns));
  check('resistor b and LED anode share column 14',
    conns.some(c => c.compId === 'r' && c.holeId === 'e14') &&
    conns.some(c => c.compId === 'led' && c.pinId === 'anode' && c.holeId === 'e14'));
  // Only two wires: 5V into column 5, GND into column 17.
  const wires = [wire('p', 'uno', '5v', 'bb', 'a5'), wire('g', 'uno', 'gnd-1', 'bb', 'a17')];
  const code = 'void setup(){} void loop(){delay(100);}';
  let r = run([uno, board, res, led], wires, code);
  check('LED lit through board ties alone', r.elementStates.led.isPowered &&
    r.elementStates.led.customMetrics.currentMa > 3,
    JSON.stringify(r.elementStates.led.customMetrics));
  // Lift the LED off the board -> dark again.
  led.y -= 60;
  r = run([uno, board, res, led], wires, code);
  check('LED lifted off board -> dark', !r.elementStates.led.isPowered);
  led.y += 60;
  // Move LED one column right: anode e15 (dead column) -> dark.
  led.x += 9;
  r = run([uno, board, res, led], wires, code);
  check('LED shifted one column -> dark (real ties)', !r.elementStates.led.isPowered);
}

console.log('Buzzer + push button inserted');
{
  resetSimulationSession();
  const board = comp('bb', 'breadboard-half', 0, 0);
  const uno = comp('uno', 'arduino-uno', -400, 0);
  // Buzzer pos in e5 (72,100), gnd in e8 (99,100).
  const buzz = comp('bz', 'piezo-buzzer', 72 - 26.5, 100 - 68);
  const wires = [wire('p', 'uno', 'd9', 'bb', 'a5'), wire('g', 'uno', 'gnd-1', 'bb', 'a8')];
  const code = 'void setup(){pinMode(9,OUTPUT);} void loop(){tone(9,880);delay(100);}';
  const r = run([uno, board, buzz], wires, code);
  check('buzzer beeps from holes alone', r.elementStates.bz.isPowered,
    JSON.stringify(r.elementStates.bz.customMetrics));
}

console.log('Drag snap offset aligns legs to holes');
{
  const board = comp('bb', 'breadboard-half', 0, 0);
  const led = comp('led', 'led-5mm', 153 - 26.5 + 3, 100 - 80 - 2, { color: 'Red' });
  const off = snapOffset(led, [board, led]);
  check('snap pulls leg exactly into hole', off && Math.abs(off.dx + 3) < 0.01 && Math.abs(off.dy - 2) < 0.01,
    JSON.stringify(off));
  const far = comp('led2', 'led-5mm', 600, 600, { color: 'Red' });
  check('no snap far from board', snapOffset(far, [board, far]) === null);
}

console.log(`\nbreadboard-insert: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
