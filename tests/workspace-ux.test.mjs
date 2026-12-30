/** Workspace batch: real breadboard holes/nets (half+full), rotation &
 * mirroring pin geometry, delete semantics at engine level. */
import { CircuitPhysicsEngine, resetSimulationSession } from '../src/lib/sim/engine.ts';
import { BREADBOARD_SPECS, breadboardHoles, breadboardTieGroups } from '../src/lib/breadboard.ts';
import { transformLocalPoint } from '../src/lib/componentTransform.ts';
import { WORKSPACE_COMPONENTS } from '../src/components/circuit-workspace/componentCatalog.ts';

let passed = 0, failed = 0;
const check = (n, c, d = '') => { c ? (passed++, console.log('  PASS ' + n)) : (failed++, console.log('  FAIL ' + n + ' ' + d)); };
const knobs = { distanceCm: 25, tempCelsius: 24, lightLux: 650, buttonPressed: false, potentiometerVal: 512, gasLevelPpm: 120, soilMoisturePercent: 45 };
const comp = (id, defId, properties = {}) => ({ id, defId, properties, x: 0, y: 0 });
const wire = (id, fc, fp, tc, tp) => ({ id, fromComponentId: fc, fromPinId: fp, toComponentId: tc, toPinId: tp, color: '#fff' });
function run(comps, wires, steps = 4) {
  resetSimulationSession();
  let r = null;
  for (let i = 0; i < steps; i++) {
    r = CircuitPhysicsEngine.solve({ components: comps, wires, userCode: 'void setup(){} void loop(){delay(100);}', sensorKnobs: knobs, simulationTick: i, stepMs: 150 });
  }
  return r;
}
const uno = () => comp('uno', 'arduino-uno');
const ledCircuit = (bbDef, feedPos, feedNeg, outPos, outNeg) => {
  const comps = [uno(), comp('bb', bbDef), comp('r', 'resistor-220', { resistance: '220Ω' }), comp('led', 'led-5mm', { color: 'Red' })];
  const wires = [
    wire('1', 'uno', '5v', 'bb', feedPos), wire('2', 'uno', 'gnd-1', 'bb', feedNeg),
    wire('3', 'bb', outPos, 'r', 'pin-a'), wire('4', 'r', 'pin-b', 'led', 'anode'),
    wire('5', 'led', 'cathode', 'bb', outNeg),
  ];
  return run(comps, wires).elementStates.led.isPowered;
};

console.log('Breadboard catalog: every hole is a pin');
{
  const half = WORKSPACE_COMPONENTS.find(c => c.id === 'breadboard-half');
  const full = WORKSPACE_COMPONENTS.find(c => c.id === 'breadboard-full');
  check('half board exists with 400 holes', half && half.pins.length === 400, String(half?.pins.length));
  check('full board exists with 830 holes', full && full.pins.length === 830, String(full?.pins.length));
  check('hole ids unique (half)', new Set(half.pins.map(p => p.id)).size === 400);
  check('hole ids unique (full)', new Set(full.pins.map(p => p.id)).size === 830);
  check('a1..j30 + rails present', ['a1', 'e30', 'f1', 'j30', 'rail-top-pos-25', 'rail-bot-neg-1'].every(id => half.pins.some(p => p.id === id)));
  check('full has column 63', full.pins.some(p => p.id === 'j63') && full.pins.some(p => p.id === 'rail-top-pos-50'));
  const spec = BREADBOARD_SPECS['breadboard-half'];
  check('all holes inside board box', half.pins.every(p => p.x > 0 && p.x < spec.width && p.y > 0 && p.y < spec.height));
  check('tie groups cover every hole', (() => {
    const tied = new Set(breadboardTieGroups('breadboard-half').flat());
    return breadboardHoles('breadboard-half').every(h => tied.has(h.id));
  })());
}

console.log('Breadboard nets behave like the real board');
{
  // Same column a–e is one net: feed a10, take out at e10
  check('column tie a10->e10 lights LED',
    ledCircuit('breadboard-half', 'a10', 'rail-top-neg-1', 'e10', 'rail-top-neg-20'));
  // Centre channel: a10 does NOT reach f10
  check('centre channel a10-/->f10 LED off',
    !ledCircuit('breadboard-half', 'a10', 'rail-top-neg-1', 'f10', 'rail-top-neg-20'));
  // Different columns are not tied
  check('different columns a10-/->a11 LED off',
    !ledCircuit('breadboard-half', 'a10', 'rail-top-neg-1', 'a11', 'rail-top-neg-20'));
  // Rail strip is one net along its length (half: continuous)
  check('half rail continuous hole1->hole25',
    ledCircuit('breadboard-half', 'rail-top-pos-1', 'rail-top-neg-1', 'rail-top-pos-25', 'rail-top-neg-25'));
  // Top and bottom rails are separate strips on the real board
  check('top rail does not feed bottom rail',
    !ledCircuit('breadboard-half', 'rail-top-pos-1', 'rail-top-neg-1', 'rail-bot-pos-1', 'rail-bot-neg-1'));
  // Full board: rail split in the middle
  check('full rail left half continuous 1->25',
    ledCircuit('breadboard-full', 'rail-top-pos-1', 'rail-top-neg-1', 'rail-top-pos-25', 'rail-top-neg-25'));
  check('full rail split 25-/->26 LED off',
    !ledCircuit('breadboard-full', 'rail-top-pos-1', 'rail-top-neg-1', 'rail-top-pos-26', 'rail-top-neg-26'));
  check('full rail right half continuous 26->50',
    ledCircuit('breadboard-full', 'rail-top-pos-26', 'rail-top-neg-26', 'rail-top-pos-50', 'rail-top-neg-50'));
  // Legacy abstract pins still work for old saved projects
  check('legacy rail pins still light LED',
    ledCircuit('breadboard-half', 'rail-top-pos', 'rail-top-neg', 'rail-bot-pos', 'rail-bot-neg'));
}

console.log('Rotation / mirroring pin geometry');
{
  const W = 100, H = 60;
  const eq = (a, b) => Math.abs(a.x - b.x) < 1e-9 && Math.abs(a.y - b.y) < 1e-9;
  check('identity', eq(transformLocalPoint(10, 20, W, H, {}), { x: 10, y: 20 }));
  check('rotate 90 about centre', eq(transformLocalPoint(100, 30, W, H, { rotation: 90 }), { x: 50, y: 80 }));
  check('rotate 180', eq(transformLocalPoint(0, 0, W, H, { rotation: 180 }), { x: 100, y: 60 }));
  check('rotate 270', eq(transformLocalPoint(100, 30, W, H, { rotation: 270 }), { x: 50, y: -20 }));
  check('mirror X flips left/right pins', eq(transformLocalPoint(10, 20, W, H, { mirrorX: true }), { x: 90, y: 20 }));
  check('mirror Y flips top/bottom pins', eq(transformLocalPoint(10, 20, W, H, { mirrorY: true }), { x: 10, y: 40 }));
  check('mirror X+Y = rotate 180 position', eq(
    transformLocalPoint(10, 20, W, H, { mirrorX: true, mirrorY: true }),
    transformLocalPoint(10, 20, W, H, { rotation: 180 })));
  check('rotate+mirror compose (CSS order)', eq(
    transformLocalPoint(100, 30, W, H, { rotation: 90, mirrorX: true }), { x: 50, y: -20 }));
  check('centre pin never moves', eq(transformLocalPoint(50, 30, W, H, { rotation: 90, mirrorX: true, mirrorY: true }), { x: 50, y: 30 }));
}

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
