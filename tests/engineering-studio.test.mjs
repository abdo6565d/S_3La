/**
 * Engineering Studio: realistic parts, build plan, and the full linked
 * scenario — Technology project (Uno + ultrasonic + L298N + 2 motors)
 * mounted in a chassis, obstacle in the arena, robot drives by its own
 * Arduino code and stops before the obstacle. Wrong code crashes.
 */
import fs from 'node:fs';
import { CircuitPhysicsEngine, resetSimulationSession } from '../src/lib/sim/engine.ts';
import {
  ENG_PARTS, buildPlan, buildPlanText, demoRobotProject,
  ultrasonicDistanceCm, stepRobot, motorRatioFromState, parseReadings, wheelDriveRatio, cutInHalf, nearestWheelForMotor,
} from '../src/lib/engineering.ts';

let passed = 0, failed = 0;
const check = (n, c, d = '') => { c ? (passed++, console.log(' PASS ' + n)) : (failed++, console.log(' FAIL ' + n + ' ' + d)); };

/* ---- parts library: realistic market parts with sizes ---- */
const ids = ENG_PARTS.map((p) => p.id);
for (const id of ['acrylic-chassis', 'tt-motor', 'wheel-65', 'l-bracket', 'screws-m3', 'mdf-sheet',
  'plastic-sheet', 'acrylic-sheet', 'foam-board', 'cardboard', 'hinge', 'pulley',
  'battery-pack', 'sensor-mount', 'joint-set']) {
  check('part exists: ' + id, ids.includes(id));
}
check('every part has a real size label and price',
  ENG_PARTS.every((p) => /cm|mm/.test(p.sizeLabel) && p.priceEgp > 0));
check('sheets are cuttable', ENG_PARTS.filter((p) => p.kind === 'sheet').every((p) => p.cuttable));

/* ---- build plan ---- */
const placed = [
  { uid: 'a', partId: 'acrylic-chassis', widthCm: 20, heightCm: 15, qty: 1, fastener: 'screws', fastenerCount: 8 },
  { uid: 'b', partId: 'mdf-sheet', widthCm: 25, heightCm: 18, qty: 2, fastener: 'hinge', fastenerCount: 2 },
  { uid: 'c', partId: 'wheel-65', widthCm: 6.5, heightCm: 6.5, qty: 2, fastener: 'none', fastenerCount: 0 },
];
const plan = buildPlan(placed, [
  { name: 'Arduino Uno', defId: 'arduino-uno' },
  { name: 'Left DC Motor', defId: 'dc-motor' },
  { name: 'Right DC Motor', defId: 'dc-motor' },
]);
check('plan lists cut size for MDF', plan.lines.some((l) => l.detail.includes('cut to 25 × 18')));
check('plan lists screws fastening', plan.lines.some((l) => l.name.includes('Screws')));
check('plan groups two motors', plan.lines.some((l) => l.qty === 2 && l.name.includes('Motor')));
check('plan total is positive', plan.totalEgp > 0 && plan.totalPieces > 10);
check('plan text exports quantities and cost', /Total pieces/.test(buildPlanText('Robot', placed, [])));

/* ---- arena physics ---- */
const obstacles = [{ id: 'box', x: 200, y: 80, w: 24, h: 40 }];
const start = { x: 60, y: 100, heading: 0 };
check('ultrasonic measures real distance to obstacle',
  Math.abs(ultrasonicDistanceCm(start, obstacles) - (200 - 60 - 11)) < 0.2,
  String(ultrasonicDistanceCm(start, obstacles)));
check('ultrasonic sees arena wall with no obstacle',
  Math.abs(ultrasonicDistanceCm(start, []) - (300 - 60 - 11)) < 0.2);
const crashed = stepRobot({ x: 185, y: 100, heading: 0 }, 1, 1, 0.5, obstacles);
check('robot cannot pass through obstacle', crashed.crashed && crashed.pose.x <= 189);
const turned = stepRobot(start, -0.5, 0.5, 0.5, []);
check('differential drive turns in place', Math.abs(turned.pose.heading) > 0.1 && Math.abs(turned.pose.x - 60) < 1);

/* ---- full linked scenario through the real circuit engine ---- */
function runScenario(code) {
  const project = demoRobotProject();
  resetSimulationSession();
  let pose = { ...start };
  let crash = false;
  let serial = [];
  const knobs = { distanceCm: 200, tempCelsius: 24, lightLux: 650, buttonPressed: false, potentiometerVal: 512, gasLevelPpm: 120, soilMoisturePercent: 45 };
  for (let tick = 0; tick < 220; tick++) {
    const dist = ultrasonicDistanceCm(pose, obstacles);
    const components = project.components.map((c) =>
      c.defId === 'hc-sr04' ? { ...c, properties: { ...c.properties, sensorValue: dist } } : c);
    const result = CircuitPhysicsEngine.solve({
      components, wires: project.wires, userCode: code,
      sensorKnobs: knobs, simulationTick: tick, stepMs: 100,
    });
    serial = serial.concat(result.serialLogs.map((l) => l.message));
    const left = motorRatioFromState(result.elementStates['eng-motor-l']);
    const right = motorRatioFromState(result.elementStates['eng-motor-r']);
    const stepped = stepRobot(pose, left, right, 0.1, obstacles);
    pose = stepped.pose;
    if (stepped.crashed) crash = true;
  }
  return { pose, crash, serial, finalDistance: ultrasonicDistanceCm(pose, obstacles) };
}

const good = runScenario(demoRobotProject().code);
check('robot drove forward by its code', good.pose.x > 120, 'x=' + good.pose.x.toFixed(1));
check('robot stopped before the obstacle (no crash)', !good.crash, 'x=' + good.pose.x.toFixed(1));
check('final ultrasonic distance is the stop zone', good.finalDistance < 30, 'd=' + good.finalDistance);
check('serial shows distance readings', good.serial.some((m) => /Distance/.test(m)));
check('serial shows Obstacle! Stopping', good.serial.some((m) => /Obstacle/.test(m)));

const badCode = demoRobotProject().code.replace('distance < 25', 'distance < 1');
const bad = runScenario(badCode);
check('wrong code crashes into the obstacle', bad.crash, 'x=' + bad.pose.x.toFixed(1));

/* ---- UI wiring guards ---- */
const studio = fs.readFileSync(new URL('../src/components/EngineeringStudio.tsx', import.meta.url), 'utf8');
const app = fs.readFileSync(new URL('../src/App.tsx', import.meta.url), 'utf8');
check('studio reads the Technology project from the shared draft',
  studio.includes("steam_circuit_components") && studio.includes('From Technology'));
check('studio runs the same circuit engine', studio.includes('CircuitPhysicsEngine.solve'));
check('studio feeds arena distance into the ultrasonic', studio.includes('ultrasonicDistanceCm'));
check('studio has Outside/Inside toggle', studio.includes('Inside') && studio.includes('Outside'));
check('studio has Build Plan + Export', studio.includes('Build Plan') && studio.includes('Export Plan'));
check('studio shows the big Steamivora logo', studio.includes('STEAMIVORA_LOGO_DATA_URI'));
check('app exposes Engineering mode', app.includes("'eng'") && app.includes('EngineeringStudio'));
check('no Serial Monitor in Engineering Studio', !studio.includes('Serial Monitor'));
check('no Arduino code panel in Engineering Studio', !studio.includes('Arduino Code'));
check('bottom readings bar exists', studio.includes('Readings') && studio.includes('parseReadings'));
check('motor must connect to wheel to drive', wheelDriveRatio(0.8, false) === 0 && wheelDriveRatio(0.8, true) === 0.8);
const readings = parseReadings(['Distance: 42 cm', 'Speed: 12', 'Obstacle! Stopping', 'Distance: 18 cm']);
check('readings auto-generated from prints, latest wins',
  readings.find((r) => r.label === 'Distance')?.value === '18 cm' &&
  readings.find((r) => r.label === 'Status')?.value === 'Obstacle! Stopping');



/* ---- free build: cut sheets, motor next to wheel ---- */
const sheet = { uid: 's1', partId: 'mdf-sheet', x: 75, y: 50, rotation: 0, shape: 'rect', widthCm: 30, heightCm: 20, qty: 1, fastener: 'screws', fastenerCount: 4 };
const [halfA, halfB] = cutInHalf(sheet);
check('cut in half gives two 15cm pieces', halfA.widthCm === 15 && halfB.widthCm === 15 && halfA.uid !== halfB.uid);
const buildParts = [
  { uid: 'ch', partId: 'acrylic-chassis', x: 75, y: 50, widthCm: 24, heightCm: 18, qty: 1, fastener: 'screws', fastenerCount: 8 },
  { uid: 'wl', partId: 'wheel-65', x: 68, y: 38, widthCm: 9, heightCm: 9, qty: 1, fastener: 'none', fastenerCount: 0 },
  { uid: 'wr', partId: 'wheel-65', x: 68, y: 62, widthCm: 9, heightCm: 9, qty: 1, fastener: 'none', fastenerCount: 0 },
];
check('motor next to left wheel links left', nearestWheelForMotor({ x: 68, y: 42 }, buildParts, 50)?.side === 'left');
check('motor next to right wheel links right', nearestWheelForMotor({ x: 68, y: 58 }, buildParts, 50)?.side === 'right');
check('motor far from any wheel does not link', nearestWheelForMotor({ x: 10, y: 10 }, buildParts, 50) === null);
const ui = fs.readFileSync(new URL('../src/components/EngineeringStudio.tsx', import.meta.url), 'utf8');
check('canvas drag from library', ui.includes("text/eng-part") && ui.includes('onDrop'));
check('rotate + resize handles', ui.includes('Rotate handle') && ui.includes('Resize handle'));
check('cut + reshape shapes', ui.includes('Cut in half') && ui.includes("'triangle'"));
check('electronics drag into build', ui.includes("text/eng-elec"));
check('no serial/code UI in Engineering', !/Serial Monitor|Arduino Code/.test(ui));

process.exit(failed ? 1 : 0);
