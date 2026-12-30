/**
 * attachInterrupt ready-template tests.
 * Run: node tests/attach-interrupt-template.test.mjs
 *
 * Verifies the user-facing template end to end, not a copy of its code:
 *  - Circuit Workspace STARTER_CODE_TEMPLATES entry ships a placed+wired
 *    circuit (button D2 pull-down, LED D13) matching its sketch, and the
 *    real engine runs that exact circuit+code: pressing the button while
 *    loop() is inside delay(2000) toggles the LED via the ISR and the
 *    Serial count increments.
 *  - Guided STARTER_TEMPLATES has the matching starter entry.
 */
import { CircuitPhysicsEngine, resetSimulationSession } from '../src/lib/sim/engine.ts';
import { STARTER_CODE_TEMPLATES, WORKSPACE_COMPONENTS } from '../src/components/circuit-workspace/componentCatalog.ts';
import { STARTER_TEMPLATES } from '../src/templates/starterTemplates.ts';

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

const tmpl = STARTER_CODE_TEMPLATES.find((t) => t.id === 'attach-interrupt-button');
check('circuit template exists in template dropdown list', !!tmpl);
check('template code uses attachInterrupt(digitalPinToInterrupt(2), handler, RISING)',
  /attachInterrupt\(digitalPinToInterrupt\(2\),\s*\w+,\s*RISING\)/.test(tmpl.code));
check('template code has volatile shared counter', /volatile\s+int\s+pressCount/.test(tmpl.code));
check('template loop sleeps in delay(2000) (ISR must beat polling)',
  /void loop\(\)[\s\S]*delay\(2000\)/.test(tmpl.code));
check('template prints the press count to Serial', tmpl.code.includes('Serial.println(pressCount)'));

check('template ships a ready circuit', !!tmpl.circuit?.components?.length && !!tmpl.circuit?.wires?.length);
const comps = tmpl.circuit.components;
const wires = tmpl.circuit.wires;
const byDef = (defId) => comps.find((c) => c.defId === defId);
for (const defId of ['arduino-uno', 'push-button', 'resistor-10k', 'resistor-220', 'led-5mm']) {
  check(`circuit places ${defId}`, !!byDef(defId));
}
const defs = new Map(WORKSPACE_COMPONENTS.map((c) => [c.id, c]));
check('every placed defId exists in catalog', comps.every((c) => defs.has(c.defId)));
check('every wire endpoint pin exists on its component', wires.every((w) => {
  const from = comps.find((c) => c.id === w.fromComponentId);
  const to = comps.find((c) => c.id === w.toComponentId);
  return from && to &&
    defs.get(from.defId).pins.some((p) => p.id === w.fromPinId) &&
    defs.get(to.defId).pins.some((p) => p.id === w.toPinId);
}));
const wired = (aDef, aPin, bDef, bPin) => wires.some((w) => {
  const a = byDef(aDef).id;
  const b = byDef(bDef).id;
  return (w.fromComponentId === a && w.fromPinId === aPin && w.toComponentId === b && w.toPinId === bPin) ||
    (w.fromComponentId === b && w.fromPinId === bPin && w.toComponentId === a && w.toPinId === aPin);
});
check('button signal wired to D2 (interrupt pin)', wired('push-button', 'pin-2a', 'arduino-uno', 'd2'));
check('button other side wired to 5V (pressed = HIGH)', wired('push-button', 'pin-1a', 'arduino-uno', '5v'));
check('10k pull-down from button/D2 node to GND',
  wired('push-button', 'pin-2b', 'resistor-10k', 'pin-a') && wired('resistor-10k', 'pin-b', 'arduino-uno', 'gnd-1'));
check('LED wired D13 -> 220Ω -> anode, cathode -> GND',
  wired('arduino-uno', 'd13', 'resistor-220', 'pin-a') &&
  wired('resistor-220', 'pin-b', 'led-5mm', 'anode') &&
  wired('led-5mm', 'cathode', 'arduino-uno', 'gnd-2'));

/* ---- Run the exact template circuit + code on the real engine ---- */
console.log('template circuit+code runs: ISR fires during delay(2000)');
const knobs = {
  distanceCm: 25, tempCelsius: 24, lightLux: 650, buttonPressed: false,
  potentiometerVal: 512, gasLevelPpm: 120, soilMoisturePercent: 45,
};
// Deep-clone so pressing the button never mutates the template itself.
const liveComps = comps.map((c) => ({ ...c, properties: { ...c.properties } }));
const liveWires = wires.map((w) => ({ ...w }));
const btnId = byDef('push-button').id;
const ledId = byDef('led-5mm').id;
resetSimulationSession();
const printed = [];
let tick = 0;
let result = null;
const step = (n = 1) => {
  for (let i = 0; i < n; i++) {
    result = CircuitPhysicsEngine.solve({
      components: liveComps, wires: liveWires, userCode: tmpl.code,
      sensorKnobs: knobs, simulationTick: tick++, stepMs: 150,
    });
    printed.push(...result.serialLogs.map((l) => l.message));
  }
  return result;
};
const setButton = (pressed) => {
  const idx = liveComps.findIndex((c) => c.id === btnId);
  liveComps[idx] = { ...liveComps[idx], properties: { ...liveComps[idx].properties, isPressed: pressed } };
};

step(3); // setup + first loop print, now sleeping in delay(2000)
check('starts at Presses: 0, LED off',
  printed.includes('Presses: 0') && !result.elementStates[ledId].isPowered, printed.join(' | '));
setButton(true);
step(2); // ~300ms later: still inside delay(2000), no new loop print yet
check('ISR toggles LED ON during delay, before loop prints again',
  result.elementStates[ledId].isPowered && !printed.includes('Presses: 1'), printed.join(' | '));
step(16); // delay expires, loop prints the ISR-incremented count
check('Serial then reports Presses: 1', printed.includes('Presses: 1'), printed.join(' | '));
setButton(false);
step(4); // release: FALLING edge must not fire RISING ISR
check('release does not count (still no Presses: 2)', !printed.includes('Presses: 2'), printed.join(' | '));
setButton(true);
step(2);
check('second press toggles LED back OFF via ISR', !result.elementStates[ledId].isPowered);
step(20);
check('Serial reports Presses: 2', printed.includes('Presses: 2'), printed.join(' | '));

/* ---------------- Guided starter template entry ------------------ */
console.log('guided starterTemplates entry');
const guided = STARTER_TEMPLATES.find((t) => t.id === 'interrupt-button-counter');
check('guided entry exists', !!guided);
check('guided entry selects button+LED+2 resistors',
  guided.selectedComponentIds.includes('push-button') &&
  guided.selectedComponentIds.includes('led') &&
  guided.componentCounts.resistor === 2 &&
  guided.resistorValueCounts.some((r) => r.value === '10kΩ') &&
  guided.resistorValueCounts.some((r) => r.value === '220Ω'));
check('guided entry assigns button to D2 interrupt + LED to D13',
  guided.circuitOverview.pinAssignments.some((p) => p.pin === 'D2' && /interrupt/i.test(p.role)) &&
  guided.circuitOverview.pinAssignments.some((p) => p.pin === 'D13'));
check('guided intent/logic name attachInterrupt + volatile',
  /attachInterrupt/.test(guided.intent) && /volatile/.test(guided.circuitOverview.logicSummary));

console.log(`\nattachInterrupt template: ${passed} passed, ${failed} failed`);
process.exit(failed > 0 ? 1 : 0);
