/**
 * Multi-Arduino tests: several boards in one project, each running its own
 * sketch on the same virtual clock and electrical network, talking over
 * real wires — UART (hardware + SoftwareSerial), I2C (Wire master/slave)
 * and SPI (master transfer + slave SPDR/ISR). No wires = no data.
 * Run: node tests/multi-arduino.test.mjs
 */
import { CircuitPhysicsEngine, resetSimulationSession } from '../src/lib/sim/engine.ts';
import { STARTER_CODE_TEMPLATES } from '../src/components/circuit-workspace/componentCatalog.ts';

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

const knobs = {
  distanceCm: 15, tempCelsius: 24, lightLux: 650, buttonPressed: false,
  potentiometerVal: 512, gasLevelPpm: 120, soilMoisturePercent: 45,
};
const comp = (id, defId, properties = {}) => ({ id, defId, properties, x: 0, y: 0 });
const wire = (id, fc, fp, tc, tp) => ({ id, fromComponentId: fc, fromPinId: fp, toComponentId: tc, toPinId: tp, color: '#fff' });
const ledCircuit = (prefix, mcuId, pinId) => ({
  components: [
    comp(`${prefix}-r`, 'resistor-220', { resistance: '220Ω' }),
    comp(`${prefix}-led`, 'led-5mm', { color: 'Red' }),
  ],
  wires: [
    wire(`${prefix}-w1`, mcuId, pinId, `${prefix}-r`, 'pin-a'),
    wire(`${prefix}-w2`, `${prefix}-r`, 'pin-b', `${prefix}-led`, 'anode'),
    wire(`${prefix}-w3`, `${prefix}-led`, 'cathode', mcuId, 'gnd-2'),
  ],
});

/** Run sketches (keyed by MCU id) and collect every board's serial lines. */
function runMulti(components, wires, sketches, steps, stepMs = 150, extra = {}) {
  resetSimulationSession();
  let result = null;
  const logsByMcu = {};
  for (let tick = 0; tick < steps; tick++) {
    result = CircuitPhysicsEngine.solve({
      components, wires, sketches,
      sensorKnobs: knobs, simulationTick: tick, stepMs, ...extra,
    });
    for (const [mcuId, logs] of Object.entries(result.serialLogsByMcu || {})) {
      (logsByMcu[mcuId] ||= []).push(...logs.map((l) => l.message));
    }
  }
  return { result, logsByMcu };
}

/* ------------- two boards, independent sketches and pins ------------- */
console.log('Two Unos, each with its own sketch, pins and Serial Monitor');
{
  const ledA = ledCircuit('a', 'uno-a', 'd13');
  const ledB = ledCircuit('b', 'uno-b', 'd8');
  const components = [comp('uno-a', 'arduino-uno'), comp('uno-b', 'arduino-uno'),
    ...ledA.components, ...ledB.components];
  const wires = [...ledA.wires, ...ledB.wires];
  const codeA = `
    void setup() { Serial.begin(9600); pinMode(13, OUTPUT); }
    void loop() { digitalWrite(13, HIGH); Serial.println("A alive"); delay(400); }`;
  const codeB = `
    void setup() { Serial.begin(9600); pinMode(8, OUTPUT); }
    void loop() { digitalWrite(8, HIGH); Serial.println("B alive"); delay(400); }`;
  const { result, logsByMcu } = runMulti(components, wires, { 'uno-a': codeA, 'uno-b': codeB }, 6);
  check('LED on board A lit by A sketch', result.elementStates['a-led'].isPowered);
  check('LED on board B lit by B sketch', result.elementStates['b-led'].isPowered);
  check('A serial has only A lines', logsByMcu['uno-a'].length > 0 &&
    logsByMcu['uno-a'].every((m) => m === 'A alive'), JSON.stringify(logsByMcu['uno-a']));
  check('B serial has only B lines', logsByMcu['uno-b'].length > 0 &&
    logsByMcu['uno-b'].every((m) => m === 'B alive'), JSON.stringify(logsByMcu['uno-b']));
  check('serialLogs (legacy) = first board', result.serialLogs.every((l) => l.message === 'A alive'));
  check('mcuPinsByMcu has both boards', Boolean(result.mcuPinsByMcu['uno-a'] && result.mcuPinsByMcu['uno-b']));
  check('B pin 8 HIGH in its own pin map', result.mcuPinsByMcu['uno-b']['8'].digitalValue === 1);
  check('A pin 8 untouched by B sketch', result.mcuPinsByMcu['uno-a']['8'].digitalValue === 0);

  // Old-style call: single userCode runs on the first board only.
  resetSimulationSession();
  let legacy = null;
  for (let tick = 0; tick < 6; tick++) {
    legacy = CircuitPhysicsEngine.solve({
      components, wires, userCode: codeA, sensorKnobs: knobs, simulationTick: tick, stepMs: 150,
    });
  }
  check('legacy userCode still runs first board', legacy.elementStates['a-led'].isPowered);
  check('legacy userCode does not run second board', !legacy.elementStates['b-led'].isPowered);
}

/* ----------------------- UART hardware TX/RX ------------------------ */
console.log('UART: A sends a value on D1, B receives on D0, replies, A reads it');
const uartCodeA = `
  void setup() { Serial.begin(9600); pinMode(12, OUTPUT); }
  void loop() {
    Serial.println(200);
    delay(300);
    while (Serial.available()) {
      int c = Serial.read();
      if (c == 'K') { digitalWrite(12, HIGH); Serial.println("A got K"); }
    }
    delay(300);
  }`;
const uartCodeB = `
  int value = 0;
  void setup() { Serial.begin(9600); pinMode(13, OUTPUT); }
  void loop() {
    while (Serial.available()) {
      int c = Serial.read();
      if (c >= '0' && c <= '9') value = value * 10 + (c - '0');
      if (c == '\\n') {
        Serial.print("B got ");
        Serial.println(value);
        if (value >= 150) { digitalWrite(13, HIGH); Serial.write('K'); }
        value = 0;
      }
    }
    delay(50);
  }`;
{
  const ledA = ledCircuit('a', 'uno-a', 'd12');
  const ledB = ledCircuit('b', 'uno-b', 'd13');
  const components = [comp('uno-a', 'arduino-uno'), comp('uno-b', 'arduino-uno'),
    ...ledA.components, ...ledB.components];
  const wires = [
    wire('tx-rx', 'uno-a', 'd1', 'uno-b', 'd0'), // A TX -> B RX
    wire('rx-tx', 'uno-b', 'd1', 'uno-a', 'd0'), // B TX -> A RX
    wire('gnd', 'uno-a', 'gnd-1', 'uno-b', 'gnd-1'),
    ...ledA.wires, ...ledB.wires,
  ];
  const { result, logsByMcu } = runMulti(components, wires, { 'uno-a': uartCodeA, 'uno-b': uartCodeB }, 20);
  check('B received the value 200 over the wire', logsByMcu['uno-b'].includes('B got 200'),
    JSON.stringify(logsByMcu['uno-b']));
  check('B lit its LED from the received value', result.elementStates['b-led'].isPowered);
  check('A received the K reply over the wire', logsByMcu['uno-a'].includes('A got K'),
    JSON.stringify(logsByMcu['uno-a']));
  check('A lit its LED from the reply', result.elementStates['a-led'].isPowered);

  // Same sketches, TX/RX wires removed: no data may cross.
  const unwired = runMulti(components, [...ledA.wires, ...ledB.wires],
    { 'uno-a': uartCodeA, 'uno-b': uartCodeB }, 20);
  check('no TX/RX wires: B receives nothing',
    !unwired.logsByMcu['uno-b'].some((m) => m.startsWith('B got')),
    JSON.stringify(unwired.logsByMcu['uno-b']));
  check('no TX/RX wires: B LED stays off', !unwired.result.elementStates['b-led'].isPowered);
  check('no TX/RX wires: A gets no reply',
    !unwired.logsByMcu['uno-a'].includes('A got K'));
}

/* --------------------------- SoftwareSerial -------------------------- */
console.log('SoftwareSerial(rx,tx) between two boards');
{
  const components = [comp('uno-a', 'arduino-uno'), comp('uno-b', 'arduino-uno')];
  const wires = [
    wire('ss1', 'uno-a', 'd11', 'uno-b', 'd10'), // A soft TX -> B soft RX
    wire('ss2', 'uno-b', 'd11', 'uno-a', 'd10'), // B soft TX -> A soft RX
    wire('gnd', 'uno-a', 'gnd-1', 'uno-b', 'gnd-1'),
  ];
  const codeA = `
    #include <SoftwareSerial.h>
    SoftwareSerial link(10, 11);
    void setup() { Serial.begin(9600); link.begin(9600); }
    void loop() {
      link.write('S');
      delay(300);
      while (link.available()) {
        int c = link.read();
        if (c == 'R') Serial.println("A soft got R");
      }
      delay(300);
    }`;
  const codeB = `
    #include <SoftwareSerial.h>
    SoftwareSerial link(10, 11);
    void setup() { Serial.begin(9600); link.begin(9600); }
    void loop() {
      while (link.available()) {
        int c = link.read();
        if (c == 'S') { Serial.println("B soft got S"); link.write('R'); }
      }
      delay(50);
    }`;
  const { logsByMcu } = runMulti(components, wires, { 'uno-a': codeA, 'uno-b': codeB }, 20);
  check('B received S on SoftwareSerial RX', logsByMcu['uno-b'].includes('B soft got S'),
    JSON.stringify(logsByMcu['uno-b']));
  check('A received R reply on SoftwareSerial RX', logsByMcu['uno-a'].includes('A soft got R'),
    JSON.stringify(logsByMcu['uno-a']));
  check('SoftwareSerial traffic stays off the Serial Monitor',
    !logsByMcu['uno-a'].includes('S') && !logsByMcu['uno-b'].includes('R'));

  const unwired = runMulti(components, [], { 'uno-a': codeA, 'uno-b': codeB }, 20);
  check('no soft-serial wires: nothing received',
    !unwired.logsByMcu['uno-b'].includes('B soft got S') &&
    !unwired.logsByMcu['uno-a'].includes('A soft got R'));
}

/* ------------------------------ I2C Wire ----------------------------- */
console.log('I2C: master writes to slave 8, slave onReceive, requestFrom/onRequest');
const i2cMaster = `
  #include <Wire.h>
  void setup() { Serial.begin(9600); Wire.begin(); }
  void loop() {
    Wire.beginTransmission(8);
    Wire.write(42);
    int status = Wire.endTransmission();
    Serial.print("endTransmission=");
    Serial.println(status);
    int got = Wire.requestFrom(8, 1);
    Serial.print("requestFrom=");
    Serial.println(got);
    if (Wire.available()) {
      Serial.print("master read ");
      Serial.println(Wire.read());
    }
    delay(600);
  }`;
const i2cSlave = `
  #include <Wire.h>
  volatile int received = 0;
  void onReceive(int count) {
    while (Wire.available()) received = Wire.read();
    digitalWrite(13, received == 42 ? HIGH : LOW);
  }
  void onRequest() { Wire.write(99); }
  void setup() {
    Serial.begin(9600);
    pinMode(13, OUTPUT);
    Wire.begin(8);
    Wire.onReceive(onReceive);
    Wire.onRequest(onRequest);
  }
  void loop() {
    if (received) { Serial.print("slave got "); Serial.println(received); received = 0; }
    delay(100);
  }`;
{
  const ledB = ledCircuit('b', 'uno-b', 'd13');
  const components = [comp('uno-a', 'arduino-uno'), comp('uno-b', 'arduino-uno'), ...ledB.components];
  const wires = [
    wire('sda', 'uno-a', 'a4', 'uno-b', 'a4'),
    wire('scl', 'uno-a', 'a5', 'uno-b', 'a5'),
    wire('gnd', 'uno-a', 'gnd-1', 'uno-b', 'gnd-1'),
    ...ledB.wires,
  ];
  const { result, logsByMcu } = runMulti(components, wires,
    { 'uno-a': i2cMaster, 'uno-b': i2cSlave }, 20);
  check('endTransmission ACK (0)', logsByMcu['uno-a'].includes('endTransmission=0'),
    JSON.stringify(logsByMcu['uno-a']));
  check('slave onReceive got byte 42', logsByMcu['uno-b'].includes('slave got 42'),
    JSON.stringify(logsByMcu['uno-b']));
  check('slave lit LED inside onReceive', result.elementStates['b-led'].isPowered);
  check('requestFrom returned 1 byte', logsByMcu['uno-a'].includes('requestFrom=1'));
  check('master read slave reply 99 from onRequest', logsByMcu['uno-a'].includes('master read 99'),
    JSON.stringify(logsByMcu['uno-a']));

  // Unwired bus: NACK and no bytes, slave hears nothing.
  const unwired = runMulti(components, [...ledB.wires],
    { 'uno-a': i2cMaster, 'uno-b': i2cSlave }, 20);
  check('no SDA/SCL wires: endTransmission NACK (2)',
    unwired.logsByMcu['uno-a'].includes('endTransmission=2'),
    JSON.stringify(unwired.logsByMcu['uno-a']));
  check('no SDA/SCL wires: requestFrom returns 0',
    unwired.logsByMcu['uno-a'].includes('requestFrom=0'));
  check('no SDA/SCL wires: slave receives nothing',
    !unwired.logsByMcu['uno-b'].includes('slave got 42'));

  // Wired bus, wrong address: still NACK.
  const wrongAddr = i2cMaster.replaceAll('(8', '(9');
  const wrong = runMulti(components, wires, { 'uno-a': wrongAddr, 'uno-b': i2cSlave }, 12);
  check('wrong slave address: NACK', wrong.logsByMcu['uno-a'].includes('endTransmission=2'),
    JSON.stringify(wrong.logsByMcu['uno-a']));
}

/* ------------------------------- SPI --------------------------------- */
console.log('SPI: master transfer, slave SPDR preload + ISR(SPI_STC_vect)');
const spiMaster = `
  #include <SPI.h>
  void setup() { Serial.begin(9600); SPI.begin(); pinMode(10, OUTPUT); digitalWrite(10, HIGH); }
  void loop() {
    digitalWrite(10, LOW);
    int first = SPI.transfer(0x3C);
    int second = SPI.transfer(0x00);
    digitalWrite(10, HIGH);
    Serial.print("spi first=");
    Serial.println(first);
    Serial.print("spi second=");
    Serial.println(second);
    delay(800);
  }`;
const spiSlave = `
  volatile int received = 0;
  ISR(SPI_STC_vect) {
    int incoming = SPDR;
    if (incoming) received = incoming; // ignore the 0x00 clock-out byte
    SPDR = 0x5A;
  }
  void setup() {
    Serial.begin(9600);
    pinMode(12, OUTPUT);
    SPCR |= _BV(SPE) | _BV(SPIE);
    SPDR = 0xA5;
  }
  void loop() {
    if (received) { Serial.print("slave spi got "); Serial.println(received); received = 0; }
    delay(100);
  }`;
{
  const components = [comp('uno-a', 'arduino-uno'), comp('uno-b', 'arduino-uno')];
  const wires = [
    wire('mosi', 'uno-a', 'd11', 'uno-b', 'd11'),
    wire('miso', 'uno-a', 'd12', 'uno-b', 'd12'),
    wire('sck', 'uno-a', 'd13', 'uno-b', 'd13'),
    wire('ss', 'uno-a', 'd10', 'uno-b', 'd10'),
    wire('gnd', 'uno-a', 'gnd-1', 'uno-b', 'gnd-1'),
  ];
  const { logsByMcu } = runMulti(components, wires,
    { 'uno-a': spiMaster, 'uno-b': spiSlave }, 20);
  check('master first transfer returns slave preload 0xA5=165',
    logsByMcu['uno-a'].includes('spi first=165'), JSON.stringify(logsByMcu['uno-a']));
  check('slave ISR received 0x3C=60', logsByMcu['uno-b'].includes('slave spi got 60'),
    JSON.stringify(logsByMcu['uno-b']));
  check('master second transfer returns ISR-loaded 0x5A=90',
    logsByMcu['uno-a'].includes('spi second=90'), JSON.stringify(logsByMcu['uno-a']));

  const unwired = runMulti(components, [], { 'uno-a': spiMaster, 'uno-b': spiSlave }, 20);
  check('no SPI wires: transfer reads 0xFF=255 (floating MISO)',
    unwired.logsByMcu['uno-a'].includes('spi first=255'), JSON.stringify(unwired.logsByMcu['uno-a']));
  check('no SPI wires: slave ISR never fires',
    !unwired.logsByMcu['uno-b'].some((m) => m.startsWith('slave spi got')));
}

/* ------------------- Serial Monitor input per board ------------------- */
console.log('Serial Monitor typing reaches only that board RX buffer');
{
  const components = [comp('uno-a', 'arduino-uno'), comp('uno-b', 'arduino-uno')];
  const echo = (label) => `
    void setup() { Serial.begin(9600); }
    void loop() {
      while (Serial.available()) {
        int c = Serial.read();
        Serial.print("${label} typed ");
        Serial.println(c);
      }
      delay(50);
    }`;
  resetSimulationSession();
  const logsByMcu = { 'uno-a': [], 'uno-b': [] };
  for (let tick = 0; tick < 8; tick++) {
    const r = CircuitPhysicsEngine.solve({
      components, wires: [],
      sketches: { 'uno-a': echo('A'), 'uno-b': echo('B') },
      serialInputByMcu: tick === 2 ? { 'uno-b': 'x' } : undefined,
      sensorKnobs: knobs, simulationTick: tick, stepMs: 150,
    });
    for (const id of Object.keys(logsByMcu)) {
      logsByMcu[id].push(...r.serialLogsByMcu[id].map((l) => l.message));
    }
  }
  check('board B read the typed byte', logsByMcu['uno-b'].includes('B typed 120'),
    JSON.stringify(logsByMcu));
  check('board A heard nothing', logsByMcu['uno-a'].length === 0, JSON.stringify(logsByMcu['uno-a']));
}

/* --------------------- ready template: two Arduinos ------------------- */
console.log('Starter template: two Arduinos talking UART (ready circuit + sketches)');
{
  const tmpl = STARTER_CODE_TEMPLATES.find((t) => t.id === 'two-arduino-uart');
  check('template exists', Boolean(tmpl));
  if (tmpl) {
    check('template ships a circuit and per-board sketches',
      Boolean(tmpl.circuit && tmpl.sketches && Object.keys(tmpl.sketches).length === 2));
    const { result, logsByMcu } = runMulti(
      tmpl.circuit.components, tmpl.circuit.wires, tmpl.sketches, 30);
    const receiverLogs = Object.values(logsByMcu).flat();
    check('receiver printed a received value',
      receiverLogs.some((m) => /^Received \d+$/.test(m)), JSON.stringify(logsByMcu));
    const led = Object.values(result.elementStates).find((e) => e.defId === 'led-5mm');
    check('receiver LED lit by a large received value', Boolean(led?.isPowered),
      JSON.stringify(led));
  }
}

/* ------------- editing one sketch reboots only that board ------------- */
console.log('Editing Arduino 2 code does not reboot Arduino 1');
{
  const components = [comp('uno-a', 'arduino-uno'), comp('uno-b', 'arduino-uno')];
  const counterA = `
    int count = 0;
    void setup() { Serial.begin(9600); }
    void loop() { count++; Serial.print("A count "); Serial.println(count); delay(200); }`;
  const codeB1 = `void setup() { Serial.begin(9600); } void loop() { Serial.println("B v1"); delay(200); }`;
  const codeB2 = `void setup() { Serial.begin(9600); } void loop() { Serial.println("B v2"); delay(200); }`;
  resetSimulationSession();
  const aLogs = [];
  const bLogs = [];
  for (let tick = 0; tick < 16; tick++) {
    const r = CircuitPhysicsEngine.solve({
      components, wires: [],
      sketches: { 'uno-a': counterA, 'uno-b': tick < 8 ? codeB1 : codeB2 },
      sensorKnobs: knobs, simulationTick: tick, stepMs: 150,
    });
    aLogs.push(...r.serialLogsByMcu['uno-a'].map((l) => l.message));
    bLogs.push(...r.serialLogsByMcu['uno-b'].map((l) => l.message));
  }
  const counts = aLogs.map((m) => Number(m.replace('A count ', '')));
  check('A counter kept climbing across B edit (no reboot)',
    counts.length > 4 && counts.every((c, i) => i === 0 || c === counts[i - 1] + 1),
    JSON.stringify(aLogs));
  check('B ran v1 then v2 after edit',
    bLogs.includes('B v1') && bLogs.includes('B v2'), JSON.stringify(bLogs));
}

console.log(`\nmulti-arduino: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
