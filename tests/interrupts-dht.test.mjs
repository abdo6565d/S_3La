/**
 * attachInterrupt/detachInterrupt + DHT11 independent humidity tests.
 * Run: node tests/interrupts-dht.test.mjs
 *
 * Interrupts are exercised the way a student triggers them: the button
 * state changes between engine ticks (slider drag / press) while loop()
 * is suspended in delay(), and the ISR must still fire from the real
 * wired net level.
 */
import { readFileSync } from 'node:fs';
import { CircuitPhysicsEngine, resetSimulationSession } from '../src/lib/sim/engine.ts';
import { WORKSPACE_COMPONENTS } from '../src/components/circuit-workspace/componentCatalog.ts';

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
  distanceCm: 25, tempCelsius: 24, lightLux: 650, buttonPressed: false,
  potentiometerVal: 512, gasLevelPpm: 120, soilMoisturePercent: 45,
};
const comp = (id, defId, properties = {}) => ({ id, defId, properties, x: 0, y: 0 });
const wire = (id, fc, fp, tc, tp) => ({ id, fromComponentId: fc, fromPinId: fp, toComponentId: tc, toPinId: tp, color: '#fff' });

/** Live session: mutate components between ticks, collect all Serial lines. */
function liveSession(components, wires, code) {
  resetSimulationSession();
  const printed = [];
  let tick = 0;
  let result = null;
  return {
    printed,
    get result() { return result; },
    step(n = 1) {
      for (let i = 0; i < n; i++) {
        result = CircuitPhysicsEngine.solve({
          components, wires, userCode: code, sensorKnobs: knobs,
          simulationTick: tick++, stepMs: 150,
        });
        printed.push(...result.serialLogs.map((l) => l.message));
      }
      return result;
    },
    setButton(pressed) {
      const idx = components.findIndex((c) => c.id === 'btn');
      components[idx] = comp('btn', 'push-button', { isPressed: pressed });
    },
  };
}

/** Pull-down button on D2 (pressed = HIGH) + LED on D13. */
function pullDownCircuit() {
  return {
    components: [
      comp('uno', 'arduino-uno'),
      comp('btn', 'push-button', { isPressed: false }),
      comp('r10k', 'resistor-10k', { resistance: '10kΩ' }),
      comp('r220', 'resistor-220', { resistance: '220Ω' }),
      comp('led', 'led-5mm', { color: 'Red' }),
    ],
    wires: [
      wire('w1', 'uno', '5v', 'btn', 'pin-1a'),
      wire('w2', 'btn', 'pin-2a', 'uno', 'd2'),
      wire('w3', 'btn', 'pin-2b', 'r10k', 'pin-a'),
      wire('w4', 'r10k', 'pin-b', 'uno', 'gnd-1'),
      wire('w5', 'uno', 'd13', 'r220', 'pin-a'),
      wire('w6', 'r220', 'pin-b', 'led', 'anode'),
      wire('w7', 'led', 'cathode', 'uno', 'gnd-2'),
    ],
  };
}

/* ---------------- RISING via digitalPinToInterrupt ---------------- */
console.log('attachInterrupt RISING (pull-down button, ISR during delay)');
{
  const { components, wires } = pullDownCircuit();
  const code = `
    volatile int count = 0;
    void onPress() { count++; digitalWrite(13, HIGH); }
    void setup() {
      pinMode(2, INPUT);
      pinMode(13, OUTPUT);
      Serial.begin(9600);
      attachInterrupt(digitalPinToInterrupt(2), onPress, RISING);
    }
    void loop() {
      Serial.print("count=");
      Serial.println(count);
      delay(1000);
    }`;
  const s = liveSession(components, wires, code);
  s.step(3); // released: baseline only, no spurious fire
  check('no ISR fire before first press', s.printed.includes('count=0') && !s.printed.some((m) => m === 'count=1'),
    s.printed.join(' | '));
  s.setButton(true);
  s.step(6); // press lands while loop() is inside delay(1000)
  check('RISING ISR fires on button press edge', s.printed.includes('count=1'), s.printed.join(' | '));
  check('ISR digitalWrite lights the wired LED', s.result.elementStates.led.isPowered);
  s.step(4); // held pressed: no repeat edge
  check('held button does not re-fire RISING', !s.printed.some((m) => m === 'count=2'), s.printed.join(' | '));
  s.setButton(false);
  s.step(8);
  check('release does not fire RISING', !s.printed.some((m) => m === 'count=2'), s.printed.join(' | '));
  s.setButton(true);
  s.step(8);
  check('second press fires again (count=2)', s.printed.includes('count=2'), s.printed.join(' | '));
}

/* ---------------- FALLING with INPUT_PULLUP, direct pin ------------ */
console.log('attachInterrupt FALLING (INPUT_PULLUP, pin passed directly)');
{
  const components = [
    comp('uno', 'arduino-uno'),
    comp('btn', 'push-button', { isPressed: false }),
  ];
  const wires = [
    wire('w1', 'uno', 'd2', 'btn', 'pin-1a'),
    wire('w2', 'btn', 'pin-2a', 'uno', 'gnd-1'),
  ];
  const code = `
    volatile int count = 0;
    void onPress() { count++; }
    void setup() {
      pinMode(2, INPUT_PULLUP);
      Serial.begin(9600);
      attachInterrupt(2, onPress, FALLING);
    }
    void loop() { Serial.print("count="); Serial.println(count); delay(200); }`;
  const s = liveSession(components, wires, code);
  s.step(4);
  check('released (HIGH) does not fire FALLING', !s.printed.some((m) => m === 'count=1'), s.printed.join(' | '));
  s.setButton(true); // pressed pulls D2 to GND: HIGH -> LOW
  s.step(6);
  check('press (HIGH->LOW) fires FALLING', s.printed.includes('count=1'), s.printed.join(' | '));
  s.setButton(false);
  s.step(6);
  check('release (LOW->HIGH) does not fire FALLING', !s.printed.some((m) => m === 'count=2'), s.printed.join(' | '));
}

/* ------------------------------ CHANGE ---------------------------- */
console.log('attachInterrupt CHANGE counts both edges');
{
  const { components, wires } = pullDownCircuit();
  const code = `
    volatile int count = 0;
    void onEdge() { count++; }
    void setup() {
      pinMode(2, INPUT);
      Serial.begin(9600);
      attachInterrupt(digitalPinToInterrupt(2), onEdge, CHANGE);
    }
    void loop() { Serial.print("count="); Serial.println(count); delay(200); }`;
  const s = liveSession(components, wires, code);
  s.step(3);
  s.setButton(true);
  s.step(5);
  check('CHANGE fires on press', s.printed.includes('count=1'), s.printed.join(' | '));
  s.setButton(false);
  s.step(5);
  check('CHANGE fires again on release', s.printed.includes('count=2'), s.printed.join(' | '));
}

/* --------------------------- detachInterrupt ---------------------- */
console.log('detachInterrupt stops the ISR');
{
  const { components, wires } = pullDownCircuit();
  const code = `
    volatile int count = 0;
    void onPress() { count++; }
    void setup() {
      pinMode(2, INPUT);
      Serial.begin(9600);
      attachInterrupt(digitalPinToInterrupt(2), onPress, RISING);
    }
    void loop() {
      if (millis() > 1200) detachInterrupt(digitalPinToInterrupt(2));
      Serial.print("count=");
      Serial.println(count);
      delay(200);
    }`;
  const s = liveSession(components, wires, code);
  s.step(2);
  s.setButton(true);
  s.step(4);
  check('ISR fires before detach', s.printed.includes('count=1'), s.printed.join(' | '));
  s.setButton(false);
  s.step(8); // run past 1200ms so loop() detaches
  s.setButton(true);
  s.step(8);
  check('press after detach does not fire', !s.printed.some((m) => m === 'count=2'), s.printed.join(' | '));
  check('count stays at 1 after detach', s.printed[s.printed.length - 1] === 'count=1', s.printed.join(' | '));
}

/* ------------------------------ unwired --------------------------- */
console.log('unwired interrupt pin never fires');
{
  const { components, wires } = pullDownCircuit();
  const noSignalWire = wires.filter((w) => w.id !== 'w2'); // button never reaches D2
  const code = `
    volatile int count = 0;
    void onPress() { count++; }
    void setup() {
      pinMode(2, INPUT);
      Serial.begin(9600);
      attachInterrupt(digitalPinToInterrupt(2), onPress, CHANGE);
    }
    void loop() { Serial.print("count="); Serial.println(count); delay(200); }`;
  const s = liveSession(components, noSignalWire, code);
  s.step(3);
  s.setButton(true);
  s.step(5);
  s.setButton(false);
  s.step(5);
  check('pressing a button not wired to D2 fires nothing',
    s.printed.length > 0 && s.printed.every((m) => m === 'count=0'), s.printed.join(' | '));
}

/* --------------------- digitalPinToInterrupt map ------------------ */
console.log('digitalPinToInterrupt Uno mapping (2->0, 3->1, else -1)');
{
  const components = [comp('uno', 'arduino-uno')];
  const code = `
    void setup() {
      Serial.begin(9600);
      Serial.println(digitalPinToInterrupt(2));
      Serial.println(digitalPinToInterrupt(3));
      Serial.println(digitalPinToInterrupt(7));
    }
    void loop() { delay(500); }`;
  const s = liveSession(components, [], code);
  s.step(3);
  check('mapping prints 0, 1, -1',
    s.printed[0] === '0' && s.printed[1] === '1' && s.printed[2] === '-1',
    s.printed.join(' | '));
}

/* ------------------------- LOW level trigger ---------------------- */
console.log('attachInterrupt LOW is level-triggered while held');
{
  const components = [
    comp('uno', 'arduino-uno'),
    comp('btn', 'push-button', { isPressed: false }),
  ];
  const wires = [
    wire('w1', 'uno', 'd2', 'btn', 'pin-1a'),
    wire('w2', 'btn', 'pin-2a', 'uno', 'gnd-1'),
  ];
  const code = `
    volatile int count = 0;
    void onLow() { count++; }
    void setup() {
      pinMode(2, INPUT_PULLUP);
      Serial.begin(9600);
      attachInterrupt(digitalPinToInterrupt(2), onLow, LOW);
    }
    void loop() { Serial.print("count="); Serial.println(count); delay(200); }`;
  const s = liveSession(components, wires, code);
  s.step(4); // released = HIGH: LOW level inactive
  check('LOW does not fire while pin is HIGH', s.printed.every((m) => m === 'count=0'), s.printed.join(' | '));
  s.setButton(true);
  s.step(6); // held LOW across several ticks
  const counts = s.printed.filter((m) => m.startsWith('count=')).map((m) => Number(m.slice(6)));
  check('LOW keeps firing while held (count grows past 1)', Math.max(...counts) >= 2, s.printed.join(' | '));
}

/* -------------------- DHT11 independent humidity ------------------ */
console.log('DHT11 humidity slider value reaches readHumidity, temperature independent');
{
  const dhtDef = WORKSPACE_COMPONENTS.find((c) => c.id === 'dht11-sensor');
  check('catalog DHT11 has humidity default property', dhtDef.defaultProperties.humidity === 55,
    JSON.stringify(dhtDef.defaultProperties.humidity));
  const secondary = dhtDef.defaultProperties.sensorControl.secondarySliderConfig;
  check('catalog DHT11 has independent humidity slider config (0-100 %RH)',
    secondary?.propertyKey === 'humidity' && secondary?.minValue === 0 &&
    secondary?.maxValue === 100 && secondary?.unit === '%RH',
    JSON.stringify(secondary));
  const widgetSrc = readFileSync(new URL('../src/components/circuit-workspace/InteractiveSensorControlWidget.tsx', import.meta.url), 'utf8');
  const canvasSrc = readFileSync(new URL('../src/components/circuit-workspace/InteractiveCanvas.tsx', import.meta.url), 'utf8');
  const sidebarSrc = readFileSync(new URL('../src/components/circuit-workspace/RightSidebar.tsx', import.meta.url), 'utf8');
  check('widget renders the secondary slider and reports changes',
    widgetSrc.includes('secondarySliderConfig') && widgetSrc.includes('onUpdateSecondaryValue'));
  check('canvas + properties panel wire it to properties[propertyKey]',
    canvasSrc.includes('secondarySliderConfig.propertyKey') &&
    sidebarSrc.includes('secondarySliderConfig.propertyKey'));

  const components = [
    comp('uno', 'arduino-uno'),
    comp('dht', 'dht11-sensor', { sensorValue: 31, humidity: 20 }),
  ];
  const wires = [
    wire('w1', 'uno', '5v', 'dht', 'vcc'),
    wire('w2', 'uno', 'gnd-1', 'dht', 'gnd'),
    wire('w3', 'uno', 'd8', 'dht', 'data'),
  ];
  const code = `
    #include <DHT.h>
    #define DHTPIN 8
    #define DHTTYPE DHT11
    DHT dht(DHTPIN, DHTTYPE);
    void setup() { dht.begin(); Serial.begin(9600); }
    void loop() {
      Serial.print("T=");
      Serial.print(dht.readTemperature());
      Serial.print(" H=");
      Serial.println(dht.readHumidity());
      delay(200);
    }`;
  const s = liveSession(components, wires, code);
  s.step(5);
  check('readHumidity follows humidity=20, readTemperature=31',
    s.printed.some((m) => m === 'T=31 H=20'), s.printed.join(' | '));
  // Drag only the humidity slider mid-run (React replaces the component).
  components[1] = comp('dht', 'dht11-sensor', { sensorValue: 31, humidity: 85 });
  s.printed.length = 0;
  s.step(6);
  check('humidity slider to 85: readHumidity=85, temperature still 31',
    s.printed.some((m) => m === 'T=31 H=85'), s.printed.join(' | '));
  check('DHT metrics show temp 31 and humidity 85 independently',
    s.result.elementStates.dht.customMetrics.tempCelsius === 31 &&
    s.result.elementStates.dht.customMetrics.humidity === 85,
    JSON.stringify(s.result.elementStates.dht.customMetrics));
  // And temperature alone: humidity must not move.
  components[1] = comp('dht', 'dht11-sensor', { sensorValue: 18, humidity: 85 });
  s.printed.length = 0;
  s.step(6);
  check('temperature slider to 18: humidity stays 85',
    s.printed.some((m) => m === 'T=18 H=85'), s.printed.join(' | '));
}

console.log(`\nInterrupts + DHT humidity: ${passed} passed, ${failed} failed`);
process.exit(failed > 0 ? 1 : 0);
