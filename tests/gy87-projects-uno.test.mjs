/**
 * GY-87 IMU + saved-projects store + real Uno R3 pin order.
 *
 * GY-87: readings exist only when the module is powered AND wired
 * SDA->A4 / SCL->A5 (or the top SDA/SCL header) with common GND.
 * Pitch/roll redistribute gravity over the accelerometer axes, yaw
 * turns the compass, height lowers BMP180 pressure, and the gyro
 * reads angular velocity only while the board is actually rotating.
 * Libraries: Adafruit_MPU6050 getEvent, I2Cdev MPU6050 raw counts,
 * HMC5883L getHeading, Adafruit_BMP085 pressure/temp/altitude.
 *
 * Projects: save/search/list/load/delete through the ProjectStore
 * interface (localStorage implementation with a fake storage),
 * full round-trip of components + wires + every board's sketch.
 *
 * Uno: top header SCL SDA AREF GND D13..D0 left->right, bottom
 * IOREF RESET 3.3V 5V GND GND VIN then A0..A5; pin IDs unchanged.
 *
 * Run: node tests/gy87-projects-uno.test.mjs
 */
import { CircuitPhysicsEngine, resetSimulationSession } from '../src/lib/sim/engine.ts';
import { WORKSPACE_COMPONENTS } from '../src/components/circuit-workspace/componentCatalog.ts';
import { generateAutoCode } from '../src/lib/autoCode.ts';
import { gy87Reading, gy87PressurePaAtAltitude } from '../src/lib/gy87.ts';
import { LocalStorageProjectStore } from '../src/lib/projectStore.ts';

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
const near = (a, b, tol = 0.6) => Math.abs(a - b) <= tol;

const knobs = {
  distanceCm: 15, tempCelsius: 24, lightLux: 650, buttonPressed: false,
  potentiometerVal: 512, gasLevelPpm: 120, soilMoisturePercent: 45,
};
const comp = (id, defId, properties = {}) => ({ id, defId, properties, x: 0, y: 0 });
const wire = (id, fc, fp, tc, tp) => ({ id, fromComponentId: fc, fromPinId: fp, toComponentId: tc, toPinId: tp, color: '#fff' });

function run(components, wires, code, steps = 5, stepMs = 150) {
  resetSimulationSession();
  let result = null;
  const logs = [];
  for (let tick = 0; tick < steps; tick++) {
    result = CircuitPhysicsEngine.solve({
      components, wires, userCode: code, sensorKnobs: knobs, simulationTick: tick, stepMs,
    });
    logs.push(...result.serialLogs.map((l) => l.message));
  }
  return { result, logs };
}
const printed = (logs, prefix) => {
  const line = [...logs].reverse().find((l) => l.startsWith(prefix));
  return line ? parseFloat(line.slice(prefix.length)) : NaN;
};

/* ------------------------- catalog shape ------------------------- */
console.log('Catalog: GY-87 with the real 8-pin header');
{
  const gy = WORKSPACE_COMPONENTS.find((c) => c.id === 'gy87-imu');
  check('GY-87 in catalog (sensors)', Boolean(gy) && gy.category === 'sensors');
  check('GY-87 pins VCC_IN 3V3 GND SCL SDA FSYNC INTA DRDY',
    JSON.stringify(gy.pins.map((p) => p.id)) ===
    JSON.stringify(['vcc', 'v33', 'gnd', 'scl', 'sda', 'fsync', 'inta', 'drdy']),
    JSON.stringify(gy.pins.map((p) => p.id)));
  check('GY-87 defaults flat at sea level',
    gy.defaultProperties.pitchDeg === 0 && gy.defaultProperties.rollDeg === 0 &&
    gy.defaultProperties.yawDeg === 0 && gy.defaultProperties.altitudeM === 0);
}

/* --------------------------- pure model -------------------------- */
console.log('GY-87 model: gravity, compass, barometric pressure');
{
  const flat = gy87Reading({ pitchDeg: 0, rollDeg: 0, yawDeg: 0, altitudeM: 0, temperatureC: 25 });
  check('flat: az = 1g, ax/ay = 0', near(flat.az, 9.81, 0.05) && near(flat.ax, 0, 0.01) && near(flat.ay, 0, 0.01),
    `${flat.ax},${flat.ay},${flat.az}`);
  check('flat facing North: heading 0, pressure 101325 Pa',
    near(flat.headingDeg, 0, 0.01) && near(flat.pressurePa, 101325, 1));
  const pitched = gy87Reading({ pitchDeg: 90, rollDeg: 0, yawDeg: 0, altitudeM: 0, temperatureC: 25 });
  check('pitch 90 (front up): gravity moves to +X',
    near(pitched.ax, 9.81, 0.05) && near(pitched.az, 0, 0.05), `${pitched.ax},${pitched.az}`);
  const rolled = gy87Reading({ pitchDeg: 0, rollDeg: 45, yawDeg: 0, altitudeM: 0, temperatureC: 25 });
  check('roll 45: ay = az = g/sqrt(2), magnitude still 1g',
    near(rolled.ay, 6.93, 0.05) && near(rolled.az, 6.93, 0.05) &&
    near(Math.hypot(rolled.ax, rolled.ay, rolled.az), 9.81, 0.05));
  const east = gy87Reading({ pitchDeg: 0, rollDeg: 0, yawDeg: 90, altitudeM: 0, temperatureC: 25 });
  const south = gy87Reading({ pitchDeg: 0, rollDeg: 0, yawDeg: 180, altitudeM: 0, temperatureC: 25 });
  check('yaw 90 -> heading 90 (East), mag rotates with it',
    near(east.headingDeg, 90, 0.01) && east.magY > 20 && near(east.magX, 0, 0.5),
    `${east.headingDeg} ${east.magX},${east.magY}`);
  check('yaw 180 -> heading 180 (South)', near(south.headingDeg, 180, 0.01));
  check('pressure falls with height (0m > 1000m > 3000m)',
    gy87PressurePaAtAltitude(0) > gy87PressurePaAtAltitude(1000) &&
    gy87PressurePaAtAltitude(1000) > gy87PressurePaAtAltitude(3000));
  check('pressure at 1000m ~ 89875 Pa', near(gy87PressurePaAtAltitude(1000), 89875, 60),
    String(gy87PressurePaAtAltitude(1000)));
}

/* --------------------- engine + libraries ------------------------ */
const gyProps = { pitchDeg: 30, rollDeg: 0, yawDeg: 90, altitudeM: 1000, temperatureC: 31 };
const gyComps = (props = gyProps) => [comp('uno', 'arduino-uno'), comp('gy', 'gy87-imu', props)];
const gyWires = [
  wire('1', 'uno', '5v', 'gy', 'vcc'),
  wire('2', 'uno', 'gnd-1', 'gy', 'gnd'),
  wire('3', 'uno', 'a4', 'gy', 'sda'),
  wire('4', 'uno', 'a5', 'gy', 'scl'),
];
const gyCode = `
  #include <Wire.h>
  #include <Adafruit_MPU6050.h>
  #include <HMC5883L.h>
  #include <Adafruit_BMP085.h>
  Adafruit_MPU6050 mpu;
  HMC5883L compass;
  Adafruit_BMP085 bmp;
  void setup() {
    Serial.begin(9600);
    Wire.begin();
    Serial.println(mpu.begin() ? "mpu ok" : "mpu FAIL");
    Serial.println(bmp.begin() ? "bmp ok" : "bmp FAIL");
  }
  void loop() {
    sensors_event_t a, g, t;
    mpu.getEvent(&a, &g, &t);
    Serial.print("ax="); Serial.println(a.acceleration.x);
    Serial.print("ay="); Serial.println(a.acceleration.y);
    Serial.print("az="); Serial.println(a.acceleration.z);
    Serial.print("heading="); Serial.println(compass.getHeading());
    Serial.print("pressure="); Serial.println(bmp.readPressure());
    Serial.print("altitude="); Serial.println(bmp.readAltitude());
    Serial.print("temp="); Serial.println(bmp.readTemperature());
    delay(200);
  }`;

console.log('Engine: wired + powered GY-87 reads through the libraries');
{
  const { result, logs } = run(gyComps(), gyWires, gyCode);
  check('mpu.begin() + bmp.begin() succeed', logs.includes('mpu ok') && logs.includes('bmp ok'), logs.join('|'));
  check('pitch 30: ax ~ 4.90, az ~ 8.49', near(printed(logs, 'ax='), 4.90, 0.1) && near(printed(logs, 'az='), 8.49, 0.1),
    logs.join('|'));
  check('yaw 90: heading 90', near(printed(logs, 'heading='), 90, 0.5));
  check('height 1000m: pressure ~89875 Pa, altitude back ~1000m',
    near(printed(logs, 'pressure='), 89875, 80) && near(printed(logs, 'altitude='), 1000, 3),
    logs.join('|'));
  check('temperature slider reads 31 C', near(printed(logs, 'temp='), 31, 0.1));
  const m = result.elementStates.gy.customMetrics;
  check('element state live with heading/pressure metrics',
    m.status === 'live' && near(m.headingDeg, 90, 0.5) && near(m.pressureHpa, 898.8, 1),
    JSON.stringify(m));
}

console.log('Engine: roll + sea level + North');
{
  const { logs } = run(
    gyComps({ pitchDeg: 0, rollDeg: 45, yawDeg: 0, altitudeM: 0, temperatureC: 25 }),
    gyWires, gyCode);
  check('roll 45: ay ~ 6.93, az ~ 6.93', near(printed(logs, 'ay='), 6.93, 0.1) && near(printed(logs, 'az='), 6.93, 0.1),
    logs.join('|'));
  check('heading 0 (North), pressure 101325 Pa',
    near(printed(logs, 'heading='), 0, 0.5) && near(printed(logs, 'pressure='), 101325, 80));
}

console.log('Engine: top SDA/SCL header + 3V3 supply also work');
{
  const wires = [
    wire('1', 'uno', '3v3', 'gy', 'v33'),
    wire('2', 'uno', 'gnd-top', 'gy', 'gnd'),
    wire('3', 'uno', 'sda', 'gy', 'sda'),
    wire('4', 'uno', 'scl', 'gy', 'scl'),
  ];
  const { logs } = run(gyComps(), wires, gyCode);
  check('SDA/SCL header + 3V3: mpu ok, heading 90',
    logs.includes('mpu ok') && near(printed(logs, 'heading='), 90, 0.5), logs.join('|'));
}

console.log('Engine: no wiring / no power / swapped I2C = no readings');
{
  const noWires = run(gyComps(), [], gyCode);
  check('unwired: begin FAILs, heading/pressure 0',
    noWires.logs.includes('mpu FAIL') && near(printed(noWires.logs, 'heading='), 0, 0.01) &&
    near(printed(noWires.logs, 'pressure='), 0, 0.01), noWires.logs.join('|'));
  check('unwired: element state off with warning',
    noWires.result.elementStates.gy.customMetrics.status === 'off' &&
    Boolean(noWires.result.elementStates.gy.customMetrics.warning));

  const noPower = run(gyComps(), gyWires.filter((w) => w.id !== '1'), gyCode);
  check('I2C wired but no VCC: begin FAILs', noPower.logs.includes('mpu FAIL'), noPower.logs.join('|'));

  const noGnd = run(gyComps(), gyWires.filter((w) => w.id !== '2'), gyCode);
  check('no common GND: begin FAILs', noGnd.logs.includes('mpu FAIL'), noGnd.logs.join('|'));

  const swapped = run(gyComps(), [
    wire('1', 'uno', '5v', 'gy', 'vcc'),
    wire('2', 'uno', 'gnd-1', 'gy', 'gnd'),
    wire('3', 'uno', 'a5', 'gy', 'sda'),
    wire('4', 'uno', 'a4', 'gy', 'scl'),
  ], gyCode);
  check('SDA/SCL swapped: begin FAILs', swapped.logs.includes('mpu FAIL'), swapped.logs.join('|'));
  check('swapped: status no-i2c', swapped.result.elementStates.gy.customMetrics.status === 'no-i2c');
}

console.log('Engine: I2Cdev raw counts (getAcceleration/getMotion6)');
{
  const code = `
    #include <Wire.h>
    #include <MPU6050.h>
    MPU6050 accelgyro;
    int16_t ax, ay, az, gx, gy, gz;
    void setup() {
      Serial.begin(9600);
      Wire.begin();
      accelgyro.initialize();
      Serial.println(accelgyro.testConnection() ? "conn ok" : "conn FAIL");
    }
    void loop() {
      accelgyro.getMotion6(&ax, &ay, &az, &gx, &gy, &gz);
      Serial.print("rawax="); Serial.println(ax);
      Serial.print("rawaz="); Serial.println(az);
      delay(200);
    }`;
  const { logs } = run(gyComps({ pitchDeg: 0, rollDeg: 0, yawDeg: 0, altitudeM: 0, temperatureC: 25 }),
    gyWires, code);
  check('testConnection ok, flat raw az = 16384 (1g), ax = 0',
    logs.includes('conn ok') && near(printed(logs, 'rawaz='), 16384, 2) && near(printed(logs, 'rawax='), 0, 2),
    logs.join('|'));
}

console.log('Engine: gyro reads only while rotating');
{
  resetSimulationSession();
  const code = `
    #include <Adafruit_MPU6050.h>
    Adafruit_MPU6050 mpu;
    void setup() { Serial.begin(9600); mpu.begin(); }
    void loop() {
      sensors_event_t a, g, t;
      mpu.getEvent(&a, &g, &t);
      Serial.print("gy="); Serial.println(g.gyro.y);
      Serial.print("gz="); Serial.println(g.gyro.z);
      delay(100);
    }`;
  const step = (props, tick) => CircuitPhysicsEngine.solve({
    components: gyComps(props), wires: gyWires, userCode: code,
    sensorKnobs: knobs, simulationTick: tick, stepMs: 150,
  });
  const flat = { pitchDeg: 0, rollDeg: 0, yawDeg: 0, altitudeM: 0, temperatureC: 25 };
  let logs = [];
  for (let tick = 0; tick < 3; tick++) logs.push(...step(flat, tick).serialLogs.map((l) => l.message));
  check('still board: gyro ~0', near(printed(logs, 'gy='), 0, 0.01), logs.join('|'));
  // Pitch the board 45 degrees between ticks: gyro Y must spike.
  logs = [];
  const pitched = { ...flat, pitchDeg: 45 };
  for (let tick = 3; tick < 5; tick++) logs.push(...step(pitched, tick).serialLogs.map((l) => l.message));
  check('pitching: gyro Y nonzero while rotating', Math.abs(printed(logs, 'gy=')) > 0.5, logs.join('|'));
  // Hold it there: gyro falls back to ~0.
  logs = [];
  for (let tick = 5; tick < 12; tick++) logs.push(...step(pitched, tick).serialLogs.map((l) => l.message));
  check('held tilted: gyro back to ~0', near(printed(logs, 'gy='), 0, 0.01), logs.join('|'));
}

console.log('Auto-Code: GY-87 sketch from the wiring');
{
  const code = generateAutoCode(gyComps(), gyWires);
  check('includes Wire + MPU6050 + HMC5883L + BMP085',
    code.includes('#include <Wire.h>') && code.includes('Adafruit_MPU6050') &&
    code.includes('HMC5883L') && code.includes('Adafruit_BMP085'));
  check('reads getEvent + getHeading + readPressure',
    code.includes('mpu.getEvent(&accel, &gyro, &temp)') &&
    code.includes('compass.getHeading()') && code.includes('bmp.readPressure()'));
  check('no wiring warning when wired', !code.includes('WARNING: GY-87'));
  const unwired = generateAutoCode(gyComps(), []);
  check('unwired GY-87 warns in generated code', unwired.includes('WARNING: GY-87'));
  // The generated sketch itself must run and print live values.
  const { logs } = run(gyComps(), gyWires, code, 6);
  check('generated sketch runs: heading + pressure printed',
    logs.some((l) => l.startsWith('Heading deg:90')) &&
    logs.some((l) => l.startsWith('Pressure Pa:898')),
    logs.join('|'));
}

/* ----------------------- project store --------------------------- */
console.log('Project store: save / search / load / delete round-trip');
{
  const backing = new Map();
  const fakeStorage = {
    getItem: (k) => (backing.has(k) ? backing.get(k) : null),
    setItem: (k, v) => backing.set(k, String(v)),
    removeItem: (k) => backing.delete(k),
  };
  let clock = new Date('2026-12-30T10:00:00Z');
  const store = new LocalStorageProjectStore({ storage: fakeStorage, now: () => clock });

  const data = {
    title: 'Glove Car',
    components: [
      { id: 'uno-a', defId: 'arduino-uno', name: 'Arduino Uno R3', category: 'microcontrollers', x: 10, y: 20, rotation: 0, properties: {} },
      { id: 'uno-b', defId: 'arduino-uno', name: 'Arduino Uno R3', category: 'microcontrollers', x: 300, y: 20, rotation: 0, properties: {} },
      { id: 'gy', defId: 'gy87-imu', name: 'GY-87', category: 'sensors', x: 10, y: 200, rotation: 0, properties: { pitchDeg: 15 } },
    ],
    wires: [wire('w1', 'uno-a', 'a4', 'gy', 'sda'), wire('w2', 'uno-a', 'a5', 'gy', 'scl')],
    sketches: { 'uno-a': '// glove sketch', 'uno-b': '// car sketch' },
    userCode: '// glove sketch',
  };

  const saved = await store.save({ name: 'Glove Car', data, ownerId: 'student-1' });
  check('save returns record with id/timestamps/owner',
    Boolean(saved.id) && saved.createdAt === '2026-12-30T10:00:00.000Z' &&
    saved.updatedAt === saved.createdAt && saved.ownerId === 'student-1',
    JSON.stringify(saved));
  const second = await store.save({ name: 'Traffic Light', data: { ...data, title: 'Traffic Light' } });
  clock = new Date('2026-12-30T11:00:00Z');
  const updated = await store.save({ id: saved.id, name: 'Glove Car v2', data, ownerId: 'student-1' });
  check('update keeps id + createdAt, bumps updatedAt',
    updated.id === saved.id && updated.createdAt === saved.createdAt &&
    updated.updatedAt === '2026-12-30T11:00:00.000Z' && updated.name === 'Glove Car v2');

  const list = await store.list();
  check('list: 2 projects, newest first',
    list.length === 2 && list[0].id === saved.id && list[1].id === second.id,
    list.map((r) => r.name).join(','));
  check('list(ownerId) filters to the owner',
    (await store.list('student-1')).length === 1 && (await store.list('nobody')).length === 0);
  check('search by name (case-insensitive substring)',
    (await store.search('glove')).length === 1 &&
    (await store.search('CAR')).length === 1 &&
    (await store.search('traffic')).length === 1 &&
    (await store.search('zzz')).length === 0 &&
    (await store.search('')).length === 2);

  const loaded = await store.load(saved.id);
  check('load round-trips components + wires + both sketches',
    loaded.data.components.length === 3 && loaded.data.wires.length === 2 &&
    loaded.data.sketches['uno-a'] === '// glove sketch' &&
    loaded.data.sketches['uno-b'] === '// car sketch' &&
    loaded.data.components[2].properties.pitchDeg === 15,
    JSON.stringify(loaded.data.sketches));
  check('load missing id -> null', (await store.load('nope')) === null);

  // A fresh store over the same storage sees the same projects
  // (the localStorage persistence the UI relies on across reloads).
  const reopened = new LocalStorageProjectStore({ storage: fakeStorage });
  check('projects persist across store instances', (await reopened.list()).length === 2);

  await store.delete(second.id);
  check('delete removes only that project',
    (await store.list()).length === 1 && (await store.load(second.id)) === null);
  await store.delete('missing-id'); // must not throw
  check('delete missing id is a no-op', (await store.list()).length === 1);

  // Corrupt storage must not break the workspace.
  backing.set('steam_lab_projects_v1', '{not json');
  check('corrupt storage reads as empty', (await store.list()).length === 0);
}

/* ------------------------- Uno pin order ------------------------- */
console.log('Uno R3: real header order, IDs unchanged');
{
  const uno = WORKSPACE_COMPONENTS.find((c) => c.id === 'arduino-uno');
  const pin = (id) => uno.pins.find((p) => p.id === id);
  const topIds = uno.pins.filter((p) => p.y === 14).sort((a, b) => a.x - b.x).map((p) => p.id);
  check('top row left->right: SCL SDA AREF GND D13..D0',
    JSON.stringify(topIds) === JSON.stringify(
      ['scl', 'sda', 'aref', 'gnd-top', 'd13', 'd12', 'd11', 'd10', 'd9', 'd8', 'd7', 'd6', 'd5', 'd4', 'd3', 'd2', 'd1', 'd0']),
    topIds.join(','));
  check('D0 far right, D13 left of D12, GND/AREF left of D13',
    pin('d0').x > pin('d1').x && pin('d13').x < pin('d12').x &&
    pin('gnd-top').x < pin('d13').x && pin('aref').x < pin('gnd-top').x);
  const bottomIds = uno.pins.filter((p) => p.y === 148).sort((a, b) => a.x - b.x).map((p) => p.id);
  check('bottom row left->right: IOREF RESET 3.3V 5V GND GND VIN A0..A5',
    JSON.stringify(bottomIds) === JSON.stringify(
      ['ioref', 'reset', '3v3', '5v', 'gnd-1', 'gnd-2', 'vin', 'a0', 'a1', 'a2', 'a3', 'a4', 'a5']),
    bottomIds.join(','));
  check('VIN right of both GNDs, 5V right of 3.3V, IOREF far left',
    pin('vin').x > pin('gnd-2').x && pin('gnd-2').x > pin('gnd-1').x &&
    pin('5v').x > pin('3v3').x && pin('ioref').x < pin('reset').x);
  check('analog A0..A5 left->right after VIN',
    pin('a0').x > pin('vin').x && pin('a5').x > pin('a0').x);
  check('old pin IDs all still exist (old projects keep working)',
    ['d0', 'd13', 'gnd-top', 'vin', 'gnd-1', 'gnd-2', '5v', '3v3', 'reset', 'a0', 'a5']
      .every((id) => Boolean(pin(id))));
  check('labels match the real silkscreen',
    pin('ioref').label === 'IOREF' && pin('reset').label === 'RESET' &&
    pin('aref').label === 'AREF' && pin('scl').label === 'SCL' && pin('sda').label === 'SDA');

  // IOREF really carries 5V; AREF is a quiet reference input.
  const { result } = run(
    [comp('uno', 'arduino-uno'), comp('led', 'led-5mm', { color: 'Red' }),
     comp('r', 'resistor-220', { resistance: '220Ω' })],
    [wire('1', 'uno', 'ioref', 'r', 'pin-a'), wire('2', 'r', 'pin-b', 'led', 'anode'),
     wire('3', 'led', 'cathode', 'uno', 'gnd-2')],
    'void setup() {} void loop() { delay(50); }', 4);
  check('IOREF powers an LED like the 5V pin', result.elementStates.led.isPowered);
}

console.log(`\nGY-87/projects/Uno: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
