/** New components batch: joystick, switch, water, TCS3200, L298N, adjustable
 * resistor, RFID RC522, solar, avometer amps, DFPlayer+speaker, flex, LED
 * colour/RGB, keypad, IR obstacle, flame, pump, sound KY-038. */
import { CircuitPhysicsEngine, resetSimulationSession, flexResistanceOhms } from '../src/lib/sim/engine.ts';
import { resistorBands, formatResistance } from '../src/lib/resistorBands.ts';
import { generateAutoCode } from '../src/lib/autoCode.ts';
import { compileBlocksToCpp } from '../src/lib/blockCompiler.ts';

let passed = 0, failed = 0;
const check = (n, c, d = '') => { c ? (passed++, console.log('  PASS ' + n)) : (failed++, console.log('  FAIL ' + n + ' ' + d)); };
const knobs = { distanceCm: 25, tempCelsius: 24, lightLux: 650, buttonPressed: false, potentiometerVal: 512, gasLevelPpm: 120, soilMoisturePercent: 45 };
const comp = (id, defId, properties = {}) => ({ id, defId, properties, x: 0, y: 0 });
const wire = (id, fc, fp, tc, tp) => ({ id, fromComponentId: fc, fromPinId: fp, toComponentId: tc, toPinId: tp, color: '#fff' });
function run(comps, wires, code, steps = 6, extra = {}) {
  let r = null;
  for (let i = 0; i < steps; i++) {
    r = CircuitPhysicsEngine.solve({ components: comps, wires, userCode: code, sensorKnobs: knobs, simulationTick: i, stepMs: 150, ...extra });
  }
  return r;
}
const serialText = (r) => (r.serialLogs || []).map(l => typeof l === 'string' ? l : l.message || '').join('\n');
const uno = () => comp('uno', 'arduino-uno');
const ledCircuit = (extra = []) => [
  comp('led', 'led-5mm', { color: 'Red' }), comp('r', 'resistor-220', { resistanceValue: 220, resistanceUnit: 'Ω' }), ...extra,
];

console.log('Joystick');
{
  resetSimulationSession();
  const joy = comp('joy', 'joystick-module', { sensorValue: 512, joyY: 512, joyPressed: false });
  const wires = [wire('v', 'uno', '5v', 'joy', 'vcc'), wire('g', 'uno', 'gnd-1', 'joy', 'gnd'),
    wire('x', 'joy', 'vrx', 'uno', 'a0'), wire('y', 'joy', 'vry', 'uno', 'a1'), wire('s', 'joy', 'sw', 'uno', 'd2')];
  const code = 'void setup(){Serial.begin(9600);pinMode(2,INPUT_PULLUP);} void loop(){Serial.print(analogRead(A0));Serial.print(",");Serial.print(analogRead(A1));Serial.print(",");Serial.println(digitalRead(2));delay(100);}';
  let r = run([uno(), joy], wires, code);
  check('centre ~512,512 released HIGH', /51\d,51\d,1/.test(serialText(r)), serialText(r).slice(-80));
  joy.properties.sensorValue = 1023; joy.properties.joyY = 0; joy.properties.joyPressed = true;
  r = run([uno(), joy], wires, code);
  check('full X, zero Y, pressed LOW live', /102[0-3],\d{1,2},0/.test(serialText(r)), serialText(r).slice(-80));
  r = run([uno(), joy], wires.filter(w => w.id !== 'v'), code);
  check('VCC disconnected -> axes collapse', !/102[0-3],/.test(serialText(r).slice(-40)), serialText(r).slice(-80));
}

console.log('ON/OFF switch in series');
{
  resetSimulationSession();
  const sw = comp('sw', 'on-off-switch', { switchOn: false });
  const comps = [uno(), sw, ...ledCircuit()];
  const wires = [wire('a', 'uno', '5v', 'sw', 'pin-a'), wire('b', 'sw', 'pin-b', 'r', 'pin-a'),
    wire('c', 'r', 'pin-b', 'led', 'anode'), wire('d', 'led', 'cathode', 'uno', 'gnd-1')];
  const code = 'void setup(){} void loop(){delay(100);}';
  let r = run(comps, wires, code);
  check('OFF cuts current, LED dark', !r.elementStates.led.isPowered && r.elementStates.sw.customMetrics.state === 'OFF');
  sw.properties.switchOn = true;
  r = run(comps, wires, code);
  check('ON passes current, LED lit', r.elementStates.led.isPowered && r.elementStates.sw.customMetrics.currentMa > 5, JSON.stringify(r.elementStates.sw.customMetrics));
  sw.properties.switchOn = false;
  r = run(comps, wires, code);
  check('OFF again cuts immediately', !r.elementStates.led.isPowered);
}

console.log('Water level');
{
  resetSimulationSession();
  const w = comp('w', 'water-level-sensor', { sensorValue: 20 });
  const wires = [wire('v', 'uno', '5v', 'w', 'vcc'), wire('g', 'uno', 'gnd-1', 'w', 'gnd'),
    wire('s', 'w', 'sig', 'uno', 'a0'), wire('d', 'w', 'do', 'uno', 'd3')];
  const code = 'void setup(){Serial.begin(9600);pinMode(3,INPUT);} void loop(){Serial.print(analogRead(A0));Serial.print(",");Serial.println(digitalRead(3));delay(100);}';
  let r = run([uno(), w], wires, code);
  const low = Number(serialText(r).trim().split('\n').pop().split(',')[0]);
  check('20% level low analog, DO LOW', low > 120 && low < 300 && r.elementStates.w.customMetrics.digitalOut === 'LOW', serialText(r).slice(-60));
  w.properties.sensorValue = 90;
  r = run([uno(), w], wires, code);
  const high = Number(serialText(r).trim().split('\n').pop().split(',')[0]);
  check('90% level high analog, DO HIGH', high > 800 && r.elementStates.w.customMetrics.digitalOut === 'HIGH', serialText(r).slice(-60));
  r = run([uno(), w], wires.filter(x => x.id !== 'v'), code);
  check('power disconnected -> no output', r.elementStates.w.customMetrics.digitalOut === 'LOW' && !r.elementStates.w.isPowered);
}

console.log('TCS3200 colour');
{
  resetSimulationSession();
  const c = comp('c', 'color-sensor-tcs3200', { sensorValue: 230, colorG: 30, colorB: 30 });
  const wires = [wire('v', 'uno', '5v', 'c', 'vcc'), wire('g', 'uno', 'gnd-1', 'c', 'gnd'),
    wire('s0', 'uno', 'd4', 'c', 's0'), wire('s1', 'uno', 'd5', 'c', 's1'),
    wire('s2', 'uno', 'd6', 'c', 's2'), wire('s3', 'uno', 'd7', 'c', 's3'),
    wire('o', 'c', 'out', 'uno', 'd8'), wire('l', 'uno', '5v', 'c', 'led')];
  const code = `void setup(){Serial.begin(9600);pinMode(4,OUTPUT);pinMode(5,OUTPUT);pinMode(6,OUTPUT);pinMode(7,OUTPUT);pinMode(8,INPUT);
    digitalWrite(4,HIGH);digitalWrite(5,LOW);}
    void loop(){digitalWrite(6,LOW);digitalWrite(7,LOW);long r=pulseIn(8,LOW);
    digitalWrite(6,HIGH);digitalWrite(7,HIGH);long g=pulseIn(8,LOW);
    Serial.print(r);Serial.print(",");Serial.println(g);delay(100);}`;
  let r = run([uno(), c], wires, code);
  const [rp, gp] = serialText(r).trim().split('\n').pop().split(',').map(Number);
  check('red target: red pulse shorter than green', rp > 0 && rp < gp, `${rp},${gp}`);
  check('illumination LEDs on', r.elementStates.c.customMetrics.ledOn === 'yes');
  c.properties.sensorValue = 30; c.properties.colorG = 230;
  r = run([uno(), c], wires, code);
  const [rp2, gp2] = serialText(r).trim().split('\n').pop().split(',').map(Number);
  check('green target: green pulse shorter', gp2 > 0 && gp2 < rp2, `${rp2},${gp2}`);
  r = run([uno(), c], wires.filter(w => w.id !== 'o'), code);
  check('OUT disconnected -> pulseIn 0', /,0|0,/.test(serialText(r).trim().split('\n').pop()), serialText(r).slice(-60));
}

console.log('L298N dual motor');
{
  resetSimulationSession();
  const drv = comp('drv', 'l298n-driver');
  const mA = comp('ma', 'dc-motor'); const mB = comp('mb', 'dc-motor');
  const bat = comp('bat', 'battery-9v', { voltage: 9 });
  const wires = [wire('ena', 'uno', 'd5', 'drv', 'ena'), wire('i1', 'uno', 'd7', 'drv', 'in1'),
    wire('i2', 'uno', 'd8', 'drv', 'in2'), wire('i3', 'uno', 'd12', 'drv', 'in3'),
    wire('i4', 'uno', 'd13', 'drv', 'in4'), wire('enb', 'uno', 'd6', 'drv', 'enb'),
    wire('vs', 'bat', 'pos', 'drv', 'vs'), wire('bg', 'bat', 'neg', 'drv', 'gnd'),
    wire('ug', 'uno', 'gnd-1', 'drv', 'gnd'), wire('uv', 'uno', '5v', 'drv', 'vcc5'),
    wire('o1', 'drv', 'out1', 'ma', 'pos'), wire('o2', 'drv', 'out2', 'ma', 'neg'),
    wire('o3', 'drv', 'out3', 'mb', 'pos'), wire('o4', 'drv', 'out4', 'mb', 'neg')];
  const fwd = 'void setup(){pinMode(5,OUTPUT);pinMode(6,OUTPUT);pinMode(7,OUTPUT);pinMode(8,OUTPUT);pinMode(12,OUTPUT);pinMode(13,OUTPUT);} void loop(){digitalWrite(7,HIGH);digitalWrite(8,LOW);analogWrite(5,200);digitalWrite(12,LOW);digitalWrite(13,HIGH);analogWrite(6,200);delay(100);}';
  let r = run([uno(), drv, mA, mB, bat], wires, fwd, 10);
  check('motor A forward, B reverse', r.elementStates.drv.customMetrics.motorADirection === 'FORWARD' && r.elementStates.drv.customMetrics.motorBDirection === 'REVERSE', JSON.stringify(r.elementStates.drv.customMetrics));
  check('both motors actually spinning', Math.abs(r.elementStates.ma.operatingRatio) > 0.2 && Math.abs(r.elementStates.mb.operatingRatio) > 0.2);
  const slow = fwd.replaceAll('200', '60');
  r = run([uno(), drv, mA, mB, bat], wires, slow, 10);
  check('lower PWM -> lower motor voltage', Math.abs(r.elementStates.drv.customMetrics.motorAVoltage) < 3, JSON.stringify(r.elementStates.drv.customMetrics));
  r = run([uno(), drv, mA, mB, bat], wires.filter(w => w.id !== 'vs'), fwd, 10);
  check('VS disconnected -> motors stop', r.elementStates.drv.customMetrics.motorADirection === 'STOP');
  r = run([uno(), drv, mA, mB, bat], wires.filter(w => w.id !== 'i1'), fwd, 10);
  check('IN1 disconnected -> motor A stops', r.elementStates.drv.customMetrics.motorADirection === 'STOP', JSON.stringify(r.elementStates.drv.customMetrics));
}

console.log('Adjustable resistor + bands');
{
  check('bands 220 = red red brown gold', resistorBands(220).names.join(',') === 'red,red,brown,gold');
  check('bands 4.7k = yellow violet red gold', resistorBands(4700).names.join(',') === 'yellow,violet,red,gold');
  check('bands 1M = brown black green gold', resistorBands(1e6).names.join(',') === 'brown,black,green,gold');
  check('format units', formatResistance(4700) === '4.7kΩ' && formatResistance(1e6) === '1MΩ' && formatResistance(220) === '220Ω');
  resetSimulationSession();
  const rComp = comp('r', 'resistor-220', { resistanceValue: 220, resistanceUnit: 'Ω' });
  const comps = [uno(), comp('led', 'led-5mm', { color: 'Red' }), rComp];
  const wires = [wire('a', 'uno', '5v', 'r', 'pin-a'), wire('b', 'r', 'pin-b', 'led', 'anode'), wire('c', 'led', 'cathode', 'uno', 'gnd-1')];
  const code = 'void setup(){} void loop(){delay(100);}';
  let r = run(comps, wires, code);
  const ma220 = r.elementStates.led.customMetrics.currentMa;
  check('220Ω LED current ~13mA', ma220 > 8 && ma220 < 20, String(ma220));
  rComp.properties = { resistanceValue: 10, resistanceUnit: 'kΩ' };
  r = run(comps, wires, code);
  check('10kΩ LED current tiny', r.elementStates.led.customMetrics.currentMa < 1, String(r.elementStates.led.customMetrics.currentMa));
  rComp.properties = { resistanceValue: 1, resistanceUnit: 'MΩ' };
  r = run(comps, wires, code);
  check('1MΩ LED essentially off', r.elementStates.led.customMetrics.currentMa < 0.05, String(r.elementStates.led.customMetrics.currentMa));
}

console.log('RFID RC522');
{
  resetSimulationSession();
  const rfid = comp('rf', 'rfid-rc522', {
    rfidCards: [{ uid: 'DE AD BE EF', shape: 'card' }, { uid: '04 A3 1F 2B', shape: 'fob' }],
    selectedCardIndex: 0, cardPresent: false, tapCounter: 0,
  });
  const wires = [wire('sda', 'uno', 'd10', 'rf', 'sda'), wire('sck', 'uno', 'd13', 'rf', 'sck'),
    wire('mosi', 'uno', 'd11', 'rf', 'mosi'), wire('miso', 'uno', 'd12', 'rf', 'miso'),
    wire('rst', 'uno', 'd9', 'rf', 'rst'), wire('g', 'uno', 'gnd-1', 'rf', 'gnd'),
    wire('v', 'uno', '3v3', 'rf', 'vcc33')];
  const code = `void setup(){Serial.begin(9600);SPI.begin();rfid.PCD_Init();}
    void loop(){if(rfid.PICC_IsNewCardPresent()&&rfid.PICC_ReadCardSerial()){
      for(byte i=0;i<rfid.uid.size;i++){Serial.print(rfid.uid.uidByte[i],HEX);Serial.print(" ");}
      byte ok[]={0xDE,0xAD,0xBE,0xEF};bool good=rfid.uid.size==4;
      for(byte i=0;good&&i<4;i++)good=rfid.uid.uidByte[i]==ok[i];
      Serial.println(good?"Granted":"Denied");rfid.PICC_HaltA();}delay(100);}
    MFRC522 rfid(10,9);`;
  // Library object must be declared before use in real sketches; use proper order:
  const proper = `MFRC522 rfid(10,9);
    void setup(){Serial.begin(9600);SPI.begin();rfid.PCD_Init();}
    void loop(){if(rfid.PICC_IsNewCardPresent()&&rfid.PICC_ReadCardSerial()){
      for(byte i=0;i<rfid.uid.size;i++){Serial.print(rfid.uid.uidByte[i],HEX);Serial.print(" ");}
      byte ok[]={0xDE,0xAD,0xBE,0xEF};bool good=rfid.uid.size==4;
      for(byte i=0;good&&i<4;i++)good=rfid.uid.uidByte[i]==ok[i];
      Serial.println(good?"Granted":"Denied");rfid.PICC_HaltA();}delay(100);}`;
  void code;
  let r = run([uno(), rfid], wires, proper);
  check('no card -> no read', !serialText(r).includes('Granted'));
  rfid.properties.cardPresent = true; rfid.properties.tapCounter = 1;
  r = run([uno(), rfid], wires, proper, 1);
  check('card 1 UID read + Granted', serialText(r).includes('DE') && serialText(r).includes('Granted'), serialText(r).slice(-100));
  rfid.properties.selectedCardIndex = 1; rfid.properties.tapCounter = 2;
  r = run([uno(), rfid], wires, proper, 1);
  check('fob UID read + Denied (unknown)', serialText(r).includes('Denied'), serialText(r).slice(-100));
  rfid.properties.tapCounter = 3;
  r = run([uno(), rfid], wires.filter(w => w.id !== 'v'), proper);
  const before = serialText(r).split('Denied').length;
  check('power disconnected -> no new read', before <= 2, serialText(r).slice(-100));
  rfid.properties.tapCounter = 4;
  const wires5v = wires.map(w => w.id === 'v' ? wire('v', 'uno', '5v', 'rf', 'vcc33') : w);
  r = run([uno(), rfid], wires5v, proper);
  check('5V on 3.3V pin -> no read + warning', (r.warnings || []).some(w => String(w).includes('3.3V')), JSON.stringify(r.warnings));
}

console.log('Solar panel + avometer amps');
{
  resetSimulationSession();
  const solar = comp('sol', 'solar-panel-5v', { sensorValue: 100 });
  const avo = comp('avo', 'avometer-dmm', { mode: 'voltmeter' });
  const comps = [uno(), solar, avo, ...ledCircuit()];
  const wires = [wire('a', 'sol', 'pos', 'r', 'pin-a'), wire('b', 'r', 'pin-b', 'led', 'anode'),
    wire('c', 'led', 'cathode', 'sol', 'neg'),
    wire('vp', 'avo', 'probe-v-omega', 'sol', 'pos'), wire('vc', 'avo', 'probe-com', 'sol', 'neg')];
  const code = 'void setup(){} void loop(){delay(100);}';
  const avoCfg = { avometerConfig: { mode: 'voltmeter', redProbe: { targetCompId: 'sol', targetPinId: 'pos', canvasX: 0, canvasY: 0, isAttached: true }, blackProbe: { targetCompId: 'sol', targetPinId: 'neg', canvasX: 0, canvasY: 0, isAttached: true } } };
  let r = run(comps, wires, code, 6, avoCfg);
  check('full sun powers LED, panel ~5V', r.elementStates.led.isPowered && r.elementStates.sol.customMetrics.panelVoltage > 4, JSON.stringify(r.elementStates.sol.customMetrics));
  check('avometer V reads panel voltage', r.avometerReadout && r.avometerReadout.value > 4, JSON.stringify(r.avometerReadout));
  solar.properties.sensorValue = 0;
  r = run(comps, wires, code);
  check('dark -> 0V, LED off', !r.elementStates.led.isPowered && r.elementStates.sol.customMetrics.panelVoltage < 0.3, JSON.stringify(r.elementStates.sol.customMetrics));
  // Ammeter in series with LED+220 from 5V: expect ~(5-2)/220 = 13.6mA
  resetSimulationSession();
  const avo2 = comp('avo', 'avometer-dmm', { mode: 'ammeter' });
  const comps2 = [uno(), avo2, ...ledCircuit()];
  const wires2 = [wire('a', 'uno', '5v', 'avo', 'probe-10a'), wire('b', 'avo', 'probe-com', 'r', 'pin-a'),
    wire('c', 'r', 'pin-b', 'led', 'anode'), wire('d', 'led', 'cathode', 'uno', 'gnd-1')];
  const ampCfg = { avometerConfig: { mode: 'ammeter', redProbe: { targetCompId: 'uno', targetPinId: '5v', canvasX: 0, canvasY: 0, isAttached: true }, blackProbe: { targetCompId: 'r', targetPinId: 'pin-a', canvasX: 0, canvasY: 0, isAttached: true } } };
  r = run(comps2, wires2, code, 6, ampCfg);
  check('ammeter in series reads ~13mA', r.avometerReadout && r.avometerReadout.value > 0.008 && r.avometerReadout.value < 0.02, JSON.stringify(r.avometerReadout));
  const wires3 = [wire('a', 'uno', '5v', 'avo', 'probe-10a'), wire('b', 'avo', 'probe-com', 'uno', 'gnd-1')];
  const fuseCfg = { avometerConfig: { mode: 'ammeter', redProbe: { targetCompId: 'uno', targetPinId: '5v', canvasX: 0, canvasY: 0, isAttached: true }, blackProbe: { targetCompId: 'uno', targetPinId: 'gnd-1', canvasX: 0, canvasY: 0, isAttached: true } } };
  r = run(comps2, wires3, code, 6, fuseCfg);
  check('ammeter across supply -> FUSE warning', r.avometerReadout && r.avometerReadout.isOverload && String(r.avometerReadout.displayString).includes('FUSE'), JSON.stringify(r.avometerReadout));
}

console.log('DFPlayer + speaker');
{
  resetSimulationSession();
  const df = comp('df', 'dfplayer-mini', { trackCount: 3 });
  const spk = comp('spk', 'speaker');
  const wires = [wire('v', 'uno', '5v', 'df', 'vcc'), wire('g', 'uno', 'gnd-1', 'df', 'gnd'),
    wire('tx', 'df', 'tx', 'uno', 'd10'), wire('rx', 'df', 'rx', 'uno', 'd11'),
    wire('s1', 'df', 'spk1', 'spk', 'pos'), wire('s2', 'df', 'spk2', 'spk', 'neg')];
  const code = `SoftwareSerial dfSerial(10,11); DFRobotDFPlayerMini dfPlayer;
    void setup(){Serial.begin(9600);dfSerial.begin(9600);dfPlayer.begin(dfSerial);dfPlayer.volume(25);dfPlayer.play(2);}
    void loop(){delay(500);}`;
  let r = run([uno(), df, spk], wires, code);
  check('playing track 2 vol 25 through speaker', r.elementStates.df.customMetrics.playing === 'yes' && r.elementStates.df.customMetrics.track === 2 && r.elementStates.df.customMetrics.volume === 25 && r.elementStates.spk.customMetrics.sounding === 'yes', JSON.stringify(r.elementStates.df.customMetrics));
  r = run([uno(), df, spk], wires.filter(w => w.id !== 's1'), code);
  check('speaker disconnected -> silent', r.elementStates.df.customMetrics.playing === 'no' && r.elementStates.spk.customMetrics.sounding === 'no');
  resetSimulationSession();
  r = run([uno(), df, spk], wires.filter(w => w.id !== 'v'), code);
  check('power disconnected -> not playing', r.elementStates.df.customMetrics.playing === 'no');
  resetSimulationSession();
  const codeNext = code.replace('dfPlayer.play(2);', 'dfPlayer.play(2);dfPlayer.next();dfPlayer.pause();');
  r = run([uno(), df, spk], wires, codeNext);
  check('next+pause -> track 3 paused silent', r.elementStates.df.customMetrics.track === 3 && r.elementStates.df.customMetrics.paused === 'yes' && r.elementStates.df.customMetrics.playing === 'no', JSON.stringify(r.elementStates.df.customMetrics));
}

console.log('Flex sensor divider');
{
  check('flex 0deg=10k, 90deg=40k', flexResistanceOhms(0) === 10000 && flexResistanceOhms(90) === 40000);
  resetSimulationSession();
  const flex = comp('flex', 'flex-sensor', { sensorValue: 0 });
  const r10k = comp('r', 'resistor-10k', { resistanceValue: 10, resistanceUnit: 'kΩ' });
  const wires = [wire('a', 'uno', '5v', 'flex', 'pin-a'), wire('b', 'flex', 'pin-b', 'uno', 'a0'),
    wire('c', 'flex', 'pin-b', 'r', 'pin-a'), wire('d', 'r', 'pin-b', 'uno', 'gnd-1')];
  const code = 'void setup(){Serial.begin(9600);} void loop(){Serial.println(analogRead(A0));delay(100);}';
  let r = run([uno(), flex, r10k], wires, code);
  const straight = Number(serialText(r).trim().split('\n').pop());
  check('straight divider ~512', straight > 450 && straight < 580, String(straight));
  flex.properties.sensorValue = 90;
  r = run([uno(), flex, r10k], wires, code);
  const bent = Number(serialText(r).trim().split('\n').pop());
  check('bent 40k -> reading falls ~205', bent > 140 && bent < 280 && r.elementStates.flex.customMetrics.resistanceKohm === 40, String(bent));
}

console.log('LED colour Vf + RGB LED');
{
  resetSimulationSession();
  const led = comp('led', 'led-5mm', { color: 'Red' });
  const rComp = comp('r', 'resistor-220', { resistanceValue: 220, resistanceUnit: 'Ω' });
  const wires = [wire('a', 'uno', '5v', 'r', 'pin-a'), wire('b', 'r', 'pin-b', 'led', 'anode'), wire('c', 'led', 'cathode', 'uno', 'gnd-1')];
  const code = 'void setup(){} void loop(){delay(100);}';
  let r = run([uno(), led, rComp], wires, code);
  const redMa = r.elementStates.led.customMetrics.currentMa;
  led.properties.color = 'Blue';
  r = run([uno(), led, rComp], wires, code);
  const blueMa = r.elementStates.led.customMetrics.currentMa;
  check('blue Vf 3.2V -> less current than red 2.0V', blueMa < redMa && r.elementStates.led.customMetrics.forwardVoltage === 3.2, `${redMa} vs ${blueMa}`);

  resetSimulationSession();
  const rgb = comp('rgb', 'rgb-led');
  const rr = comp('rr', 'resistor-220', { resistanceValue: 220, resistanceUnit: 'Ω' });
  const rg = comp('rg', 'resistor-220', { resistanceValue: 220, resistanceUnit: 'Ω' });
  const rb = comp('rb', 'resistor-220', { resistanceValue: 220, resistanceUnit: 'Ω' });
  const wires2 = [wire('pr', 'uno', 'd9', 'rr', 'pin-a'), wire('ar', 'rr', 'pin-b', 'rgb', 'red'),
    wire('pg', 'uno', 'd10', 'rg', 'pin-a'), wire('ag', 'rg', 'pin-b', 'rgb', 'green'),
    wire('pb', 'uno', 'd11', 'rb', 'pin-a'), wire('ab', 'rb', 'pin-b', 'rgb', 'blue'),
    wire('k', 'rgb', 'cathode', 'uno', 'gnd-1')];
  const code2 = 'void setup(){pinMode(9,OUTPUT);pinMode(10,OUTPUT);pinMode(11,OUTPUT);} void loop(){analogWrite(9,255);analogWrite(10,90);analogWrite(11,0);delay(100);}';
  r = run([uno(), rgb, rr, rg, rb], wires2, code2);
  const m = r.elementStates.rgb.customMetrics;
  check('RGB mix orange: R strong, G medium, B off', m.redMa > 8 && m.greenMa > 0.5 && m.greenMa < m.redMa && m.blueMa === 0, JSON.stringify(m));
  r = run([uno(), rgb, rr, rg, rb], wires2.filter(w => w.id !== 'k'), code2);
  check('cathode disconnected -> dark', !r.elementStates.rgb.isPowered);
  r = run([uno(), rgb, rr, rg, rb], wires2.filter(w => w.id !== 'ar'), code2);
  check('red channel disconnected -> only green', r.elementStates.rgb.customMetrics.redMa === 0 && r.elementStates.rgb.customMetrics.greenMa > 0.5, JSON.stringify(r.elementStates.rgb.customMetrics));
}

console.log('Keypad 4x4');
{
  resetSimulationSession();
  const pad = comp('pad', 'keypad-4x4', { pressedKey: '', pressCounter: 0 });
  const wires = [];
  ['r1', 'r2', 'r3', 'r4'].forEach((p, i) => wires.push(wire(p, 'pad', p, 'uno', `d${9 - i}`)));
  ['c1', 'c2', 'c3', 'c4'].forEach((p, i) => wires.push(wire(p, 'pad', p, 'uno', `d${5 - i}`)));
  const code = `char keys[4][4]={{'1','2','3','A'},{'4','5','6','B'},{'7','8','9','C'},{'*','0','#','D'}};
    byte rowPins[4]={9,8,7,6}; byte colPins[4]={5,4,3,2};
    Keypad keypad=Keypad(makeKeymap(keys),rowPins,colPins,4,4);
    void setup(){Serial.begin(9600);} void loop(){char k=keypad.getKey();if(k){Serial.print("KEY:");Serial.write(k);Serial.println();}delay(50);}`;
  let r = run([uno(), pad], wires, code);
  check('no press -> no key', !serialText(r).includes('KEY:'));
  pad.properties.pressedKey = '5'; pad.properties.pressCounter = 1;
  r = run([uno(), pad], wires, code, 1);
  check('press 5 -> getKey 5', serialText(r).includes('KEY:5'), serialText(r).slice(-80));
  pad.properties.pressedKey = 'D'; pad.properties.pressCounter = 2;
  r = run([uno(), pad], wires.filter(w => w.id !== 'c4'), code);
  check('column disconnected -> no key', !serialText(r).includes('KEY:D'), serialText(r).slice(-80));
}

console.log('IR obstacle + flame + sound');
{
  resetSimulationSession();
  const ir = comp('ir', 'ir-obstacle-sensor', { sensorValue: 18, detectRangeCm: 30 });
  const wires = [wire('v', 'uno', '5v', 'ir', 'vcc'), wire('g', 'uno', 'gnd-1', 'ir', 'gnd'), wire('o', 'ir', 'out', 'uno', 'd3')];
  const code = 'void setup(){Serial.begin(9600);pinMode(3,INPUT);} void loop(){Serial.println(digitalRead(3));delay(100);}';
  let r = run([uno(), ir], wires, code);
  check('obstacle inside range -> OUT LOW', r.elementStates.ir.customMetrics.detected === 'yes' && serialText(r).trim().endsWith('0'), serialText(r).slice(-40));
  ir.properties.sensorValue = 60;
  r = run([uno(), ir], wires, code);
  check('obstacle outside range -> OUT HIGH', r.elementStates.ir.customMetrics.detected === 'no' && serialText(r).trim().endsWith('1'));
  ir.properties.detectRangeCm = 50; ir.properties.sensorValue = 45;
  r = run([uno(), ir], wires, code);
  check('range widened -> detected again', r.elementStates.ir.customMetrics.detected === 'yes');
  r = run([uno(), ir], wires.filter(w => w.id !== 'v'), code);
  check('power off -> no detection', r.elementStates.ir.customMetrics.detected === 'no' && !r.elementStates.ir.isPowered);
}
{
  resetSimulationSession();
  const fl = comp('fl', 'flame-sensor', { sensorValue: 10, detectRangeCm: 50 });
  const wires = [wire('v', 'uno', '5v', 'fl', 'vcc'), wire('g', 'uno', 'gnd-1', 'fl', 'gnd'),
    wire('ao', 'fl', 'ao', 'uno', 'a0'), wire('do', 'fl', 'do', 'uno', 'd3')];
  const code = 'void setup(){Serial.begin(9600);pinMode(3,INPUT);} void loop(){Serial.print(analogRead(A0));Serial.print(",");Serial.println(digitalRead(3));delay(100);}';
  let r = run([uno(), fl], wires, code);
  const near = Number(serialText(r).trim().split('\n').pop().split(',')[0]);
  check('flame near: AO high, DO LOW', near > 700 && r.elementStates.fl.customMetrics.doState === 'LOW', serialText(r).slice(-40));
  fl.properties.sensorValue = 40;
  r = run([uno(), fl], wires, code);
  const far = Number(serialText(r).trim().split('\n').pop().split(',')[0]);
  check('flame farther in range: AO lower', far < near && far > 100, `${near} -> ${far}`);
  fl.properties.sensorValue = 90;
  r = run([uno(), fl], wires, code);
  check('flame outside range: no detection', r.elementStates.fl.customMetrics.detected === 'no' && r.elementStates.fl.customMetrics.doState === 'HIGH');
}
{
  resetSimulationSession();
  const mic = comp('mic', 'sound-sensor-ky038', { sensorValue: 20, soundThreshold: 60 });
  const wires = [wire('v', 'uno', '5v', 'mic', 'vcc'), wire('g', 'uno', 'gnd-1', 'mic', 'gnd'),
    wire('ao', 'mic', 'ao', 'uno', 'a0'), wire('do', 'mic', 'do', 'uno', 'd3')];
  const code = 'void setup(){Serial.begin(9600);pinMode(3,INPUT);} void loop(){Serial.print(analogRead(A0));Serial.print(",");Serial.println(digitalRead(3));delay(100);}';
  let r = run([uno(), mic], wires, code);
  check('quiet: DO LOW', r.elementStates.mic.customMetrics.triggered === 'no' && serialText(r).trim().endsWith(',0'));
  mic.properties.sensorValue = 96; // clap
  r = run([uno(), mic], wires, code);
  check('clap above threshold: DO HIGH, AO high', r.elementStates.mic.customMetrics.triggered === 'yes' && serialText(r).trim().endsWith(',1') && r.elementStates.mic.customMetrics.adc > 900, serialText(r).slice(-40));
  mic.properties.soundThreshold = 99;
  r = run([uno(), mic], wires, code);
  check('threshold raised above clap: no trigger', r.elementStates.mic.customMetrics.triggered === 'no');
  r = run([uno(), mic], wires.filter(w => w.id !== 'v'), code);
  check('power off: no trigger', r.elementStates.mic.customMetrics.triggered === 'no' && !r.elementStates.mic.isPowered);
}

console.log('Water pump + tank');
{
  resetSimulationSession();
  const pump = comp('pump', 'water-pump');
  const wires = [wire('a', 'uno', 'd5', 'pump', 'pos'), wire('b', 'pump', 'neg', 'uno', 'gnd-1')];
  const code = 'void setup(){pinMode(5,OUTPUT);} void loop(){analogWrite(5,220);delay(100);}';
  let r = run([uno(), pump], wires, code, 4);
  const tank1 = r.elementStates.pump.customMetrics.tankPercent;
  check('pumping with flow', r.elementStates.pump.customMetrics.pumping === 'yes' && r.elementStates.pump.customMetrics.flowPercent > 55, JSON.stringify(r.elementStates.pump.customMetrics));
  r = run([uno(), pump], wires, code, 20);
  check('tank fills while pumping', r.elementStates.pump.customMetrics.tankPercent > tank1, `${tank1} -> ${r.elementStates.pump.customMetrics.tankPercent}`);
  const codeOff = 'void setup(){pinMode(5,OUTPUT);} void loop(){analogWrite(5,0);delay(100);}';
  r = run([uno(), pump], wires, codeOff, 4);
  check('code stops pump -> flow stops', r.elementStates.pump.customMetrics.pumping === 'no');
  r = run([uno(), pump], wires.filter(w => w.id !== 'a'), code, 4);
  check('power disconnected -> no flow', r.elementStates.pump.customMetrics.pumping === 'no');
}

console.log('Auto-Code coverage');
{
  const comps = [uno(),
    comp('joy', 'joystick-module'), comp('w', 'water-level-sensor'), comp('c', 'color-sensor-tcs3200'),
    comp('drv', 'l298n-driver'), comp('rf', 'rfid-rc522', { rfidCards: [{ uid: 'DE AD BE EF', shape: 'card' }] }),
    comp('df', 'dfplayer-mini'), comp('spk', 'speaker'), comp('pad', 'keypad-4x4'),
    comp('ir', 'ir-obstacle-sensor'), comp('fl', 'flame-sensor'), comp('mic', 'sound-sensor-ky038'),
    comp('rgb', 'rgb-led'), comp('pump', 'water-pump'), comp('sw', 'on-off-switch')];
  const code = generateAutoCode(comps, []);
  for (const needle of ['JOY_X_PIN', 'INPUT_PULLUP', 'WATER_PIN', 'pulseIn(TCS_OUT', 'ENA', 'MFRC522', 'Access Granted',
    'DFRobotDFPlayerMini', 'dfPlayer.play(1)', 'keypad.getKey()', 'IR_PIN', 'FLAME_AO', 'MIC_DO', 'RGB_R', 'PUMP_PIN']) {
    check(`auto-code contains ${needle}`, code.includes(needle));
  }
}

console.log('Blocks coverage');
{
  const mk = (type, params = {}) => ({ id: Math.random().toString(36).slice(2), type, category: 'sensors', params });
  const blocks = [
    { id: 's', type: 'event_setup', category: 'events', params: {}, children: [] },
    { id: 'l', type: 'event_loop', category: 'events', params: {}, children: [
      mk('sensor_joystick', { xPin: 'A0', yPin: 'A1', swPin: '2' }),
      mk('sensor_water_level', { pin: 'A2', varName: 'waterLevel' }),
      mk('sensor_color_tcs3200', {}),
      mk('sensor_switch', { pin: '3', varName: 'switchOn' }),
      mk('sensor_rfid', {}),
      mk('sensor_keypad', {}),
      mk('sensor_flex', { pin: 'A3', varName: 'flexValue' }),
      mk('sensor_flame', { pin: 'A4', varName: 'flameValue' }),
      mk('sensor_sound', { pin: 'A5', varName: 'soundLevel' }),
      mk('actuator_motor_driver', { direction: 'FORWARD', speed: 200 }),
      mk('actuator_rgb_led', { r: 255, g: 90, b: 0 }),
      mk('actuator_dfplayer', { command: 'play', track: 1 }),
      mk('actuator_pump', { pin: '5', state: 'HIGH' }),
    ] },
  ];
  const code = compileBlocksToCpp(blocks);
  for (const needle of ['joyX = analogRead(A0)', 'waterLevel = analogRead(A2)', 'redPulse = pulseIn', 'switchOn = digitalRead(3)',
    'MFRC522', 'PICC_IsNewCardPresent', 'key = keypad.getKey()', 'flexValue = analogRead(A3)', 'flameValue = analogRead(A4)',
    'soundLevel = analogRead(A5)', 'analogWrite(5,', 'analogWrite(6,', 'dfPlayer.play(1)', 'digitalWrite(5, HIGH)']) {
    check(`blocks contain ${needle}`, code.includes(needle), code.slice(0, 400));
  }
}


console.log('MAX30102 oximeter');
{
  resetSimulationSession();
  const max = comp('max', 'max30102-oximeter', { sensorValue: 72, spo2: 98, fingerPresent: true });
  const wires = [wire('v', 'uno', '3v3', 'max', 'vin'), wire('g', 'uno', 'gnd-1', 'max', 'gnd'),
    wire('sda', 'max', 'sda', 'uno', 'a4'), wire('scl', 'max', 'scl', 'uno', 'a5')];
  const code = `MAX30105 particleSensor;
    void setup(){Serial.begin(9600);particleSensor.begin();particleSensor.setup();}
    void loop(){long ir=particleSensor.getIR();
      if(ir<5000)Serial.println("No finger");
      else if(checkForBeat(ir)){Serial.print("BPM:");Serial.print(particleSensor.getBPM());Serial.print(" SpO2:");Serial.println(particleSensor.getSpO2());}
      delay(50);}`;
  let r = run([uno(), max], wires, code, 1);
  check('beat detected with BPM 72 SpO2 98', serialText(r).includes('BPM:72') && serialText(r).includes('SpO2:98'), serialText(r).slice(-100));
  max.properties.sensorValue = 120; max.properties.spo2 = 91;
  r = run([uno(), max], wires, code, 8);
  check('sliders live: BPM 120 SpO2 91', serialText(r).includes('BPM:120') && serialText(r).includes('SpO2:91'), serialText(r).slice(-100));
  max.properties.fingerPresent = false;
  r = run([uno(), max], wires, code, 4);
  check('no finger -> low IR message', serialText(r).includes('No finger'), serialText(r).slice(-80));
  max.properties.fingerPresent = true;
  r = run([uno(), max], wires.filter(w => w.id !== 'sda'), code, 4);
  check('I2C disconnected -> no readings', serialText(r).includes('No finger') && !serialText(r).includes('BPM:'), serialText(r).slice(-80));
  const ac = generateAutoCode([uno(), comp('max', 'max30102-oximeter')], []);
  check('auto-code MAX30102 example', ac.includes('particleSensor.getIR()') && ac.includes('checkForBeat'));
}

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
