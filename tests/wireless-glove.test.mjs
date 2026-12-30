/**
 * Wireless tests: nRF24L01 radio (RF24 library) + HC-05 Bluetooth
 * (SoftwareSerial) between two Arduinos, and the Glove Car template
 * (flex sensors -> radio -> L298N motors). Data moves only when the
 * modules are really wired, powered correctly (nRF = 3.3V only!),
 * on the same channel/pipe (nRF) or paired master/slave (HC-05).
 * Run: node tests/wireless-glove.test.mjs
 */
import { CircuitPhysicsEngine, resetSimulationSession } from '../src/lib/sim/engine.ts';
import { STARTER_CODE_TEMPLATES, WORKSPACE_COMPONENTS } from '../src/components/circuit-workspace/componentCatalog.ts';
import { generateAutoCode } from '../src/lib/autoCode.ts';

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

function runMulti(components, wires, sketches, steps, stepMs = 150) {
  resetSimulationSession();
  let result = null;
  const logsByMcu = {};
  for (let tick = 0; tick < steps; tick++) {
    result = CircuitPhysicsEngine.solve({
      components, wires, sketches, sensorKnobs: knobs, simulationTick: tick, stepMs,
    });
    for (const [mcuId, logs] of Object.entries(result.serialLogsByMcu || {})) {
      (logsByMcu[mcuId] ||= []).push(...logs.map((l) => l.message));
    }
  }
  return { result, logsByMcu };
}

/* ------------------------- catalog shape ------------------------- */
console.log('Catalog: nRF24L01 + HC-05 with real pinouts');
{
  const nrf = WORKSPACE_COMPONENTS.find((c) => c.id === 'nrf24l01');
  const hc05 = WORKSPACE_COMPONENTS.find((c) => c.id === 'hc05-bluetooth');
  check('nRF24L01 in catalog (wireless)', Boolean(nrf) && nrf.category === 'wireless');
  check('nRF pins GND VCC CE CSN SCK MOSI MISO IRQ',
    JSON.stringify(nrf.pins.map((p) => p.id)) ===
    JSON.stringify(['gnd', 'vcc', 'ce', 'csn', 'sck', 'mosi', 'miso', 'irq']),
    JSON.stringify(nrf.pins.map((p) => p.id)));
  check('nRF defaults channel + pipe address',
    nrf.defaultProperties.channel === 76 && nrf.defaultProperties.pipeAddress === '00001');
  check('HC-05 in catalog (wireless)', Boolean(hc05) && hc05.category === 'wireless');
  check('HC-05 pins VCC GND TXD RXD STATE EN',
    JSON.stringify(hc05.pins.map((p) => p.id)) ===
    JSON.stringify(['vcc', 'gnd', 'txd', 'rxd', 'state', 'en']),
    JSON.stringify(hc05.pins.map((p) => p.id)));
  check('HC-05 defaults role + names',
    hc05.defaultProperties.role === 'slave' && Boolean(hc05.defaultProperties.deviceName));
}

/* ------------------------------ nRF24 ------------------------------ */
const nrfWires = (prefix, mcuId, modId, vccPin = '3v3') => [
  wire(`${prefix}-vcc`, mcuId, vccPin, modId, 'vcc'),
  wire(`${prefix}-gnd`, mcuId, 'gnd-1', modId, 'gnd'),
  wire(`${prefix}-ce`, mcuId, 'd7', modId, 'ce'),
  wire(`${prefix}-csn`, mcuId, 'd8', modId, 'csn'),
  wire(`${prefix}-sck`, mcuId, 'd13', modId, 'sck'),
  wire(`${prefix}-mosi`, mcuId, 'd11', modId, 'mosi'),
  wire(`${prefix}-miso`, mcuId, 'd12', modId, 'miso'),
];
const nrfPair = (txProps = {}, rxProps = {}, txVcc = '3v3', rxVcc = '3v3') => ({
  components: [
    comp('uno-a', 'arduino-uno'), comp('uno-b', 'arduino-uno'),
    comp('nrf-a', 'nrf24l01', { channel: 76, pipeAddress: '00001', role: 'transmitter', ...txProps }),
    comp('nrf-b', 'nrf24l01', { channel: 76, pipeAddress: '00001', role: 'receiver', ...rxProps }),
  ],
  wires: [...nrfWires('a', 'uno-a', 'nrf-a', txVcc), ...nrfWires('b', 'uno-b', 'nrf-b', rxVcc)],
});
const nrfTxCode = (extra = '') => `
  #include <SPI.h>
  #include <RF24.h>
  RF24 radio(7, 8);
  const byte address[6] = "00001";
  int value = 200;
  void setup() {
    Serial.begin(9600);
    Serial.println(radio.begin() ? "begin ok" : "begin FAIL");
    ${extra}
    radio.setPALevel(RF24_PA_LOW);
    radio.openWritingPipe(address);
    radio.stopListening();
  }
  void loop() {
    bool ok = radio.write(&value, sizeof(value));
    Serial.println(ok ? "write ACK" : "write no ACK");
    value += 50;
    delay(300);
  }`;
const nrfRxCode = (extra = '') => `
  #include <SPI.h>
  #include <RF24.h>
  RF24 radio(7, 8);
  const byte address[6] = "00001";
  void setup() {
    Serial.begin(9600);
    Serial.println(radio.begin() ? "begin ok" : "begin FAIL");
    ${extra}
    radio.setPALevel(RF24_PA_LOW);
    radio.openReadingPipe(1, address);
    radio.startListening();
  }
  void loop() {
    if (radio.available()) {
      int received = 0;
      radio.read(&received, sizeof(received));
      Serial.print("RX got ");
      Serial.println(received);
    }
    delay(50);
  }`;

console.log('nRF24: transmitter -> receiver, real values over the air');
{
  const { components, wires } = nrfPair();
  const { result, logsByMcu } = runMulti(components, wires,
    { 'uno-a': nrfTxCode(), 'uno-b': nrfRxCode() }, 20);
  check('both begin() ok on 3.3V', logsByMcu['uno-a'].includes('begin ok') &&
    logsByMcu['uno-b'].includes('begin ok'), JSON.stringify(logsByMcu));
  // First packet may race the receiver's setup (like real boards powering
  // up together); the stream of sent values must arrive in order.
  const received = logsByMcu['uno-b']
    .filter((m) => m.startsWith('RX got '))
    .map((m) => Number(m.replace('RX got ', '')));
  check('receiver got the sent values in order (200, 250, 300…)',
    received.length >= 3 && received.every((v, i) => v >= 200 && v % 50 === 0 &&
      (i === 0 || v === received[i - 1] + 50)),
    JSON.stringify(received));
  check('write() ACKed by receiver', logsByMcu['uno-a'].includes('write ACK'),
    JSON.stringify(logsByMcu['uno-a']));
  check('both modules show LINKED',
    result.elementStates['nrf-a'].customMetrics.status === 'linked' &&
    result.elementStates['nrf-b'].customMetrics.status === 'linked',
    JSON.stringify([result.elementStates['nrf-a'].customMetrics, result.elementStates['nrf-b'].customMetrics]));
  check('tx/rx packet counters move',
    result.elementStates['nrf-a'].customMetrics.txCount > 0 &&
    result.elementStates['nrf-b'].customMetrics.rxCount > 0);
}

console.log('nRF24: byte array payload arrives byte for byte');
{
  const { components, wires } = nrfPair();
  const tx = `
    #include <RF24.h>
    RF24 radio(7, 8);
    void setup() {
      Serial.begin(9600); radio.begin();
      radio.openWritingPipe("00001"); radio.stopListening();
    }
    void loop() {
      byte msg[3] = {10, 20, 30};
      radio.write(&msg, sizeof(msg));
      delay(300);
    }`;
  const rx = `
    #include <RF24.h>
    RF24 radio(7, 8);
    void setup() {
      Serial.begin(9600); radio.begin();
      radio.openReadingPipe(1, "00001"); radio.startListening();
    }
    void loop() {
      if (radio.available()) {
        byte buf[3];
        radio.read(&buf, sizeof(buf));
        Serial.print("bytes ");
        Serial.print(buf[0]); Serial.print(",");
        Serial.print(buf[1]); Serial.print(",");
        Serial.println(buf[2]);
      }
      delay(50);
    }`;
  const { logsByMcu } = runMulti(components, wires, { 'uno-a': tx, 'uno-b': rx }, 16);
  check('bytes 10,20,30 received intact', logsByMcu['uno-b'].includes('bytes 10,20,30'),
    JSON.stringify(logsByMcu['uno-b']));
}

console.log('nRF24: different channel = silence');
{
  const { components, wires } = nrfPair();
  // Code sets a different channel on the receiver.
  const byCode = runMulti(components, wires,
    { 'uno-a': nrfTxCode(), 'uno-b': nrfRxCode('radio.setChannel(40);') }, 16);
  check('setChannel mismatch: nothing received',
    !byCode.logsByMcu['uno-b'].some((m) => m.startsWith('RX got')),
    JSON.stringify(byCode.logsByMcu['uno-b']));
  check('setChannel mismatch: write not ACKed',
    byCode.logsByMcu['uno-a'].includes('write no ACK') &&
    !byCode.logsByMcu['uno-a'].includes('write ACK'));
  check('setChannel mismatch: modules SEARCHING',
    byCode.result.elementStates['nrf-a'].customMetrics.status === 'searching');

  // Module property channel differs and code does not set one: the
  // configured defaults rule, so still silence.
  const byProp = nrfPair({}, { channel: 40 });
  const propRun = runMulti(byProp.components, byProp.wires,
    { 'uno-a': nrfTxCode(), 'uno-b': nrfRxCode() }, 16);
  check('property channel mismatch: nothing received',
    !propRun.logsByMcu['uno-b'].some((m) => m.startsWith('RX got')),
    JSON.stringify(propRun.logsByMcu['uno-b']));
}

console.log('nRF24: live panel channel/pipe edit breaks and restores the link');
{
  // Template-style sketches: setup() sets channel 76 + pipe "00001" in
  // code. Editing the module panel mid-run must still take effect.
  const { components, wires } = nrfPair();
  const sketches = {
    'uno-a': nrfTxCode('radio.setChannel(76);'),
    'uno-b': nrfRxCode('radio.setChannel(76);'),
  };
  const rxModule = components.find((c) => c.id === 'nrf-b');
  resetSimulationSession();
  let tick = 0;
  const phase = (steps) => {
    const logs = { 'uno-a': [], 'uno-b': [] };
    let result = null;
    for (let i = 0; i < steps; i++, tick++) {
      result = CircuitPhysicsEngine.solve({
        components, wires, sketches, sensorKnobs: knobs, simulationTick: tick, stepMs: 150,
      });
      for (const [mcuId, entries] of Object.entries(result.serialLogsByMcu || {})) {
        logs[mcuId].push(...entries.map((l) => l.message));
      }
    }
    return { result, logs };
  };
  const got = (logs) => logs['uno-b'].some((m) => m.startsWith('RX got'));

  const linked = phase(14);
  check('live-edit scenario starts LINKED with data flowing',
    got(linked.logs) && linked.result.elementStates['nrf-b'].customMetrics.status === 'linked',
    JSON.stringify(linked.logs));

  rxModule.properties.channel = 40; // panel slider, mid-run
  phase(2); // drain anything already queued
  const chBroken = phase(12);
  check('panel channel 76->40 mid-run: link breaks, no data, no ACK',
    !got(chBroken.logs) && chBroken.logs['uno-a'].includes('write no ACK') &&
    !chBroken.logs['uno-a'].includes('write ACK') &&
    chBroken.result.elementStates['nrf-a'].customMetrics.status === 'searching' &&
    chBroken.result.elementStates['nrf-b'].customMetrics.status === 'searching',
    JSON.stringify(chBroken.logs));

  rxModule.properties.channel = 76; // back to matching
  const chFixed = phase(14);
  check('panel channel back to 76: link and data return',
    got(chFixed.logs) && chFixed.result.elementStates['nrf-b'].customMetrics.status === 'linked',
    JSON.stringify(chFixed.logs));

  rxModule.properties.pipeAddress = '00002'; // panel pipe address, mid-run
  phase(2);
  const pipeBroken = phase(12);
  check('panel pipe 00001->00002 mid-run: link breaks, no data, no ACK',
    !got(pipeBroken.logs) && pipeBroken.logs['uno-a'].includes('write no ACK') &&
    !pipeBroken.logs['uno-a'].includes('write ACK') &&
    pipeBroken.result.elementStates['nrf-b'].customMetrics.status === 'searching',
    JSON.stringify(pipeBroken.logs));

  rxModule.properties.pipeAddress = '00001';
  const pipeFixed = phase(14);
  check('panel pipe back to 00001: link and data return',
    got(pipeFixed.logs) && pipeFixed.result.elementStates['nrf-b'].customMetrics.status === 'linked',
    JSON.stringify(pipeFixed.logs));
}

console.log('nRF24: VCC on 5V = warning + dead module');
{
  const { components, wires } = nrfPair({}, {}, '5v');
  const { result, logsByMcu } = runMulti(components, wires,
    { 'uno-a': nrfTxCode(), 'uno-b': nrfRxCode() }, 16);
  const st = result.elementStates['nrf-a'];
  check('overvoltage status on the 5V-fed module', st.customMetrics.status === 'overvoltage',
    JSON.stringify(st.customMetrics));
  check('burnout flag + clear 3.3V warning',
    st.isBurnedOut && /3\.3V ONLY/.test(st.burnoutReason || '') &&
    result.warnings.some((w) => /nRF24L01/.test(w) && /3\.3V/.test(w)),
    JSON.stringify(result.warnings));
  check('begin() fails on 5V', logsByMcu['uno-a'].includes('begin FAIL'),
    JSON.stringify(logsByMcu['uno-a']));
  check('nothing transmitted from the burned module',
    !logsByMcu['uno-b'].some((m) => m.startsWith('RX got')));
}

console.log('nRF24: unwired SPI / no power = no data');
{
  const { components, wires } = nrfPair();
  const noMosi = wires.filter((w) => w.id !== 'a-mosi');
  const unwired = runMulti(components, noMosi,
    { 'uno-a': nrfTxCode(), 'uno-b': nrfRxCode() }, 16);
  check('MOSI unwired: begin fails, nothing received',
    unwired.logsByMcu['uno-a'].includes('begin FAIL') &&
    !unwired.logsByMcu['uno-b'].some((m) => m.startsWith('RX got')));

  const noPower = wires.filter((w) => w.id !== 'b-vcc');
  const unpowered = runMulti(components, noPower,
    { 'uno-a': nrfTxCode(), 'uno-b': nrfRxCode() }, 16);
  check('receiver unpowered: nothing received, module off',
    !unpowered.logsByMcu['uno-b'].some((m) => m.startsWith('RX got')) &&
    unpowered.result.elementStates['nrf-b'].customMetrics.status === 'off');
}

/* ------------------------------ HC-05 ------------------------------ */
const hc05Wires = (prefix, mcuId, modId) => [
  wire(`${prefix}-vcc`, mcuId, '5v', modId, 'vcc'),
  wire(`${prefix}-gnd`, mcuId, 'gnd-1', modId, 'gnd'),
  wire(`${prefix}-txd`, modId, 'txd', mcuId, 'd10'), // module TX -> Arduino soft RX
  wire(`${prefix}-rxd`, mcuId, 'd11', modId, 'rxd'), // Arduino soft TX -> module RX
];
const hc05Pair = (aProps = {}, bProps = {}) => ({
  components: [
    comp('uno-a', 'arduino-uno'), comp('uno-b', 'arduino-uno'),
    comp('bt-a', 'hc05-bluetooth', { role: 'master', deviceName: 'GloveBT', pairWith: 'CarBT', ...aProps }),
    comp('bt-b', 'hc05-bluetooth', { role: 'slave', deviceName: 'CarBT', pairWith: 'GloveBT', ...bProps }),
  ],
  wires: [...hc05Wires('a', 'uno-a', 'bt-a'), ...hc05Wires('b', 'uno-b', 'bt-b')],
});
const btCodeA = `
  #include <SoftwareSerial.h>
  SoftwareSerial bt(10, 11);
  void setup() { Serial.begin(9600); bt.begin(9600); }
  void loop() {
    bt.println(321);
    delay(300);
    while (bt.available()) {
      int c = bt.read();
      if (c == 'K') Serial.println("A bt got K");
    }
    delay(300);
  }`;
const btCodeB = `
  #include <SoftwareSerial.h>
  SoftwareSerial bt(10, 11);
  int value = 0;
  void setup() { Serial.begin(9600); bt.begin(9600); }
  void loop() {
    while (bt.available()) {
      int c = bt.read();
      if (c >= '0' && c <= '9') value = value * 10 + (c - '0');
      if (c == '\\n') {
        Serial.print("B bt got ");
        Serial.println(value);
        if (value == 321) bt.write('K');
        value = 0;
      }
    }
    delay(50);
  }`;

console.log('HC-05: master/slave pair, bytes both ways over Bluetooth');
{
  const { components, wires } = hc05Pair();
  const { result, logsByMcu } = runMulti(components, wires,
    { 'uno-a': btCodeA, 'uno-b': btCodeB }, 24);
  check('slave Arduino received 321 via Bluetooth',
    logsByMcu['uno-b'].includes('B bt got 321'), JSON.stringify(logsByMcu['uno-b']));
  check('master Arduino received K reply via Bluetooth',
    logsByMcu['uno-a'].includes('A bt got K'), JSON.stringify(logsByMcu['uno-a']));
  check('both modules show LINKED',
    result.elementStates['bt-a'].customMetrics.status === 'linked' &&
    result.elementStates['bt-b'].customMetrics.status === 'linked',
    JSON.stringify([result.elementStates['bt-a'].customMetrics, result.elementStates['bt-b'].customMetrics]));
}

console.log('HC-05: STATE pin reads HIGH when linked, LOW when searching');
{
  const { components, wires } = hc05Pair();
  const stateWire = [...wires, wire('state', 'bt-b', 'state', 'uno-b', 'd4')];
  const stateCode = `
    void setup() { Serial.begin(9600); pinMode(4, INPUT); }
    void loop() { Serial.print("STATE="); Serial.println(digitalRead(4)); delay(200); }`;
  const linked = runMulti(components, stateWire,
    { 'uno-a': btCodeA, 'uno-b': stateCode }, 12);
  check('STATE HIGH while paired', linked.logsByMcu['uno-b'].includes('STATE=1'),
    JSON.stringify(linked.logsByMcu['uno-b']));

  const wrong = hc05Pair({ pairWith: 'SomebodyElse' }, { pairWith: 'Nobody' });
  const searching = runMulti(wrong.components,
    [...wrong.wires, wire('state', 'bt-b', 'state', 'uno-b', 'd4')],
    { 'uno-a': btCodeA, 'uno-b': stateCode }, 12);
  check('STATE LOW while searching',
    searching.logsByMcu['uno-b'].includes('STATE=0') &&
    !searching.logsByMcu['uno-b'].includes('STATE=1'),
    JSON.stringify(searching.logsByMcu['uno-b']));
}

console.log('HC-05: unpaired = silence');
{
  // Master asks for a name nobody has.
  const wrong = hc05Pair({ pairWith: 'SomebodyElse' }, { pairWith: 'Nobody' });
  const wrongRun = runMulti(wrong.components, wrong.wires,
    { 'uno-a': btCodeA, 'uno-b': btCodeB }, 20);
  check('wrong pair name: nothing received',
    !wrongRun.logsByMcu['uno-b'].some((m) => m.startsWith('B bt got')),
    JSON.stringify(wrongRun.logsByMcu['uno-b']));
  check('wrong pair name: SEARCHING',
    wrongRun.result.elementStates['bt-a'].customMetrics.status === 'searching');

  // Two slaves never pair, even with matching names.
  const slaves = hc05Pair({ role: 'slave' });
  const slaveRun = runMulti(slaves.components, slaves.wires,
    { 'uno-a': btCodeA, 'uno-b': btCodeB }, 20);
  check('two slaves: nothing received',
    !slaveRun.logsByMcu['uno-b'].some((m) => m.startsWith('B bt got')));

  // Paired but TX/RX not crossed on the slave side (TXD/RXD swapped):
  // the slave Arduino never hears the bytes.
  const { components, wires } = hc05Pair();
  const swapped = wires.map((w) => {
    if (w.id === 'b-txd') return wire('b-txd', 'bt-b', 'txd', 'uno-b', 'd11');
    if (w.id === 'b-rxd') return wire('b-rxd', 'uno-b', 'd10', 'bt-b', 'rxd');
    return w;
  });
  const swappedRun = runMulti(components, swapped,
    { 'uno-a': btCodeA, 'uno-b': btCodeB }, 20);
  check('TX/RX not crossed: nothing received',
    !swappedRun.logsByMcu['uno-b'].some((m) => m.startsWith('B bt got')),
    JSON.stringify(swappedRun.logsByMcu['uno-b']));

  // Unpowered slave module.
  const noPower = wires.filter((w) => w.id !== 'b-vcc');
  const deadRun = runMulti(components, noPower,
    { 'uno-a': btCodeA, 'uno-b': btCodeB }, 20);
  check('slave unpowered: nothing received, module off',
    !deadRun.logsByMcu['uno-b'].some((m) => m.startsWith('B bt got')) &&
    deadRun.result.elementStates['bt-b'].customMetrics.status === 'off');
}

/* ---------------------------- Auto-Code ---------------------------- */
console.log('Auto-Code: nRF24 + HC-05 generated from actual wiring');
{
  const nrf = nrfPair();
  const txCode = generateAutoCode(nrf.components, nrf.wires);
  check('auto-code includes RF24 + radio(7, 8) from CE/CSN wiring',
    txCode.includes('#include <RF24.h>') && txCode.includes('RF24 radio(NRF_CE, NRF_CSN)') &&
    txCode.includes('const int NRF_CE = 7') && txCode.includes('const int NRF_CSN = 8'), txCode);
  check('auto-code transmitter opens writing pipe on channel 76',
    txCode.includes('radio.setChannel(76)') && txCode.includes('radio.openWritingPipe(pipeAddress)') &&
    txCode.includes('radio.write(&radioCounter'), txCode);

  const rxPair = nrfPair({ role: 'receiver' });
  const rxCode = generateAutoCode(rxPair.components, rxPair.wires);
  check('auto-code receiver listens and reads',
    rxCode.includes('radio.openReadingPipe(1, pipeAddress)') &&
    rxCode.includes('radio.startListening()') && rxCode.includes('radio.read(&received'), rxCode);

  const bt = hc05Pair();
  const btAuto = generateAutoCode(bt.components, bt.wires);
  check('auto-code HC-05 SoftwareSerial on crossed pins 10/11',
    btAuto.includes('SoftwareSerial bluetooth(BT_RX, BT_TX)') &&
    btAuto.includes('const int BT_RX = 10') && btAuto.includes('const int BT_TX = 11') &&
    btAuto.includes('bluetooth.begin(9600)'), btAuto);
}

/* ---------------------------- Glove Car ---------------------------- */
console.log('Glove Car template: bend flex -> motors really move');
{
  const tmpl = STARTER_CODE_TEMPLATES.find((t) => t.id === 'glove-car-nrf24');
  check('template exists with circuit + two sketches',
    Boolean(tmpl?.circuit && tmpl.sketches && Object.keys(tmpl.sketches).length === 2));
  if (tmpl) {
    const defs = new Map(WORKSPACE_COMPONENTS.map((c) => [c.id, c]));
    const badWire = tmpl.circuit.wires.find((w) => {
      const from = tmpl.circuit.components.find((c) => c.id === w.fromComponentId);
      const to = tmpl.circuit.components.find((c) => c.id === w.toComponentId);
      return !from || !to ||
        !defs.get(from.defId).pins.some((p) => p.id === w.fromPinId) ||
        !defs.get(to.defId).pins.some((p) => p.id === w.toPinId);
    });
    check('every template wire lands on a real catalog pin', !badWire, JSON.stringify(badWire));
    check('template has 2 flex, 2 nRF, L298N, 2 motors, battery',
      ['flex-sensor', 'nrf24l01', 'dc-motor'].every((d) =>
        tmpl.circuit.components.filter((c) => c.defId === d).length === 2) &&
      tmpl.circuit.components.some((c) => c.defId === 'l298n-driver') &&
      tmpl.circuit.components.some((c) => c.defId === 'battery-9v'));

    const components = JSON.parse(JSON.stringify(tmpl.circuit.components));
    const flexSpeed = components.find((c) => c.id === 'comp-flex-speed');
    const flexSteer = components.find((c) => c.id === 'comp-flex-steer');
    resetSimulationSession();
    let tick = 0;
    const logs = { 'comp-glove-uno': [], 'comp-car-uno': [] };
    const runSteps = (steps) => {
      let result = null;
      for (let i = 0; i < steps; i++, tick++) {
        result = CircuitPhysicsEngine.solve({
          components, wires: tmpl.circuit.wires, sketches: tmpl.sketches,
          sensorKnobs: knobs, simulationTick: tick, stepMs: 150,
        });
        for (const id of Object.keys(logs)) {
          logs[id].push(...result.serialLogsByMcu[id].map((l) => l.message));
        }
      }
      return result;
    };
    const motor = (r, id) => r.elementStates[id].customMetrics;

    // Fingers straight: packets flow, car stands still.
    let r = runSteps(20);
    check('straight fingers: both motors stopped',
      motor(r, 'comp-motor-left').speedPercent === 0 &&
      motor(r, 'comp-motor-right').speedPercent === 0,
      JSON.stringify([motor(r, 'comp-motor-left'), motor(r, 'comp-motor-right')]));
    check('glove radio LINKED to car radio',
      r.elementStates['comp-nrf-glove'].customMetrics.status === 'linked' &&
      r.elementStates['comp-nrf-car'].customMetrics.status === 'linked');
    check('car receives glove packets (speed 0)',
      logs['comp-car-uno'].some((m) => m.startsWith('Car speed: 0')),
      JSON.stringify(logs['comp-car-uno'].slice(-3)));

    // Bend the speed finger fully: both motors drive forward fast.
    flexSpeed.properties.sensorValue = 90;
    r = runSteps(30);
    check('speed flex bent: left motor fast forward',
      motor(r, 'comp-motor-left').speedPercent > 80 &&
      motor(r, 'comp-motor-left').direction === 'CW',
      JSON.stringify(motor(r, 'comp-motor-left')));
    check('speed flex bent: right motor matches (straight line)',
      Math.abs(motor(r, 'comp-motor-left').speedPercent -
        motor(r, 'comp-motor-right').speedPercent) <= 5,
      JSON.stringify([motor(r, 'comp-motor-left'), motor(r, 'comp-motor-right')]));
    check('car log shows full speed from the glove',
      logs['comp-car-uno'].some((m) => m.startsWith('Car speed: 255')),
      JSON.stringify(logs['comp-car-uno'].slice(-3)));

    // Bend the steering finger too: right motor slows, car turns.
    flexSteer.properties.sensorValue = 90;
    r = runSteps(30);
    check('steer flex bent: right motor slower than left (turning)',
      motor(r, 'comp-motor-right').speedPercent <
        motor(r, 'comp-motor-left').speedPercent - 20,
      JSON.stringify([motor(r, 'comp-motor-left'), motor(r, 'comp-motor-right')]));

    // Gentle bend, straighten steering: medium speed both sides.
    flexSpeed.properties.sensorValue = 20;
    flexSteer.properties.sensorValue = 0;
    r = runSteps(30);
    const midL = motor(r, 'comp-motor-left').speedPercent;
    const midR = motor(r, 'comp-motor-right').speedPercent;
    check('gentle bend: medium matched speed',
      midL > 25 && midL < 85 && Math.abs(midL - midR) <= 5,
      JSON.stringify([motor(r, 'comp-motor-left'), motor(r, 'comp-motor-right')]));

    // Straighten everything: car stops again.
    flexSpeed.properties.sensorValue = 0;
    r = runSteps(30);
    check('fingers straight again: motors stop',
      motor(r, 'comp-motor-left').speedPercent < 5 &&
      motor(r, 'comp-motor-right').speedPercent < 5,
      JSON.stringify([motor(r, 'comp-motor-left'), motor(r, 'comp-motor-right')]));
  }
}

console.log(`\nwireless-glove: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
