/**
 * Reference tests for the STEAM Lab simulation engine.
 * Run: node tests/sim-engine.test.mjs
 * (Node >= 22 strips TypeScript types natively; the engine has no enums.)
 */
import { CircuitPhysicsEngine, resetSimulationSession } from '../src/lib/sim/engine.ts';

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

function run(components, wires, code, steps, stepMs = 150, knobOverrides = {}) {
  resetSimulationSession();
  let result = null;
  for (let tick = 0; tick < steps; tick++) {
    result = CircuitPhysicsEngine.solve({
      components, wires, userCode: code,
      sensorKnobs: { ...knobs, ...knobOverrides },
      simulationTick: tick, stepMs,
    });
  }
  return result;
}

/* ------------------------------ Blink ------------------------------ */
console.log('Blink (pin13 -> 220Ω -> LED -> GND)');
{
  const components = [comp('uno', 'arduino-uno'), comp('r', 'resistor-220', { resistance: '220Ω' }), comp('led', 'led-5mm', { color: 'Red' })];
  const wires = [
    wire('w1', 'uno', 'd13', 'r', 'pin-a'),
    wire('w2', 'r', 'pin-b', 'led', 'anode'),
    wire('w3', 'led', 'cathode', 'uno', 'gnd-2'),
  ];
  const code = `
    const int LED_PIN = 13;
    void setup() { pinMode(LED_PIN, OUTPUT); }
    void loop() {
      digitalWrite(LED_PIN, HIGH); delay(1000);
      digitalWrite(LED_PIN, LOW); delay(1000);
    }`;
  const on = run(components, wires, code, 3); // ~450ms in: HIGH phase
  check('LED lit during HIGH phase', on.elementStates.led.isPowered, JSON.stringify(on.elementStates.led));
  const ma = on.elementStates.led.currentAmps * 1000;
  check('LED current ~13mA (5V, Vf=2V, 220Ω)', ma > 10 && ma < 16, `${ma.toFixed(1)}mA`);
  const off = run(components, wires, code, 10); // ~1500ms: LOW phase
  check('LED off during LOW phase', !off.elementStates.led.isPowered);
  const onAgain = run(components, wires, code, 16); // ~2400ms: HIGH again
  check('LED lit again next cycle', onAgain.elementStates.led.isPowered);
  // Disconnect the LED: pin still toggles, LED must stay off.
  const disconnected = run(components, wires.slice(0, 2), code, 3);
  check('Disconnected LED stays off', !disconnected.elementStates.led.isPowered);
  check('Wire carries voltage', Math.abs(on.wireStates.w1.voltage - 5) < 0.6, `${on.wireStates.w1.voltage}`);
  check('Wire carries current', on.wireStates.w2.currentAmps > 0.005, `${on.wireStates.w2.currentAmps}`);
}

/* --------------------- Button pull-down / pull-up ------------------- */
console.log('Button pull-down (5V -> button -> D2, 10k -> GND; LED follows)');
{
  const code = `
    void setup() { pinMode(2, INPUT); pinMode(13, OUTPUT); }
    void loop() { digitalWrite(13, digitalRead(2)); delay(50); }`;
  const mk = (pressed) => ({
    components: [
      comp('uno', 'arduino-uno'),
      comp('btn', 'push-button', { isPressed: pressed }),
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
  });
  let { components, wires } = mk(false);
  check('Released: LED off', !run(components, wires, code, 4).elementStates.led.isPowered);
  ({ components, wires } = mk(true));
  check('Pressed: LED on', run(components, wires, code, 4).elementStates.led.isPowered);
  // Remove the pull-down resistor: pin floats, reading must change behavior
  // (pressed still works through the button, released is no longer held LOW
  // by the resistor — with leakage it reads LOW, but crucially removing the
  // button wire must kill the pressed signal).
  const noButtonWire = wires.filter((w) => w.id !== 'w2');
  check('Button wire removed: LED off even when pressed',
    !run(components, noButtonWire, code, 4).elementStates.led.isPowered);
}

console.log('Button INPUT_PULLUP (button D2 -> GND; pressed = LOW)');
{
  const code = `
    void setup() { pinMode(2, INPUT_PULLUP); pinMode(13, OUTPUT); Serial.begin(9600); }
    void loop() {
      int v = digitalRead(2);
      Serial.println(v);
      digitalWrite(13, v == LOW ? HIGH : LOW);
      delay(50);
    }`;
  const mk = (pressed) => ({
    components: [
      comp('uno', 'arduino-uno'),
      comp('btn', 'push-button', { isPressed: pressed }),
      comp('r220', 'resistor-220', { resistance: '220Ω' }),
      comp('led', 'led-5mm', { color: 'Red' }),
    ],
    wires: [
      wire('w1', 'uno', 'd2', 'btn', 'pin-1a'),
      wire('w2', 'btn', 'pin-2a', 'uno', 'gnd-1'),
      wire('w3', 'uno', 'd13', 'r220', 'pin-a'),
      wire('w4', 'r220', 'pin-b', 'led', 'anode'),
      wire('w5', 'led', 'cathode', 'uno', 'gnd-2'),
    ],
  });
  let { components, wires } = mk(false);
  const released = run(components, wires, code, 4);
  check('Released: pin reads HIGH (pull-up), LED off',
    released.mcuPins['2'].digitalValue === 1 && !released.elementStates.led.isPowered,
    JSON.stringify(released.mcuPins['2']));
  ({ components, wires } = mk(true));
  const pressed = run(components, wires, code, 4);
  check('Pressed: pin reads LOW, LED on',
    pressed.mcuPins['2'].digitalValue === 0 && pressed.elementStates.led.isPowered,
    JSON.stringify(pressed.mcuPins['2']));
}

/* --------------------------- Voltage divider ------------------------ */
console.log('Voltage divider (5V -> 10k -> A0 node -> 10k -> GND = 2.5V)');
{
  const components = [
    comp('uno', 'arduino-uno'),
    comp('r1', 'resistor-10k', { resistance: '10kΩ' }),
    comp('r2', 'resistor-10k', { resistance: '10kΩ' }),
  ];
  const wires = [
    wire('w1', 'uno', '5v', 'r1', 'pin-a'),
    wire('w2', 'r1', 'pin-b', 'uno', 'a0'),
    wire('w3', 'r1', 'pin-b', 'r2', 'pin-a'),
    wire('w4', 'r2', 'pin-b', 'uno', 'gnd-1'),
  ];
  const code = `
    void setup() { Serial.begin(9600); }
    void loop() { Serial.println(analogRead(A0)); delay(100); }`;
  const result = run(components, wires, code, 3);
  const adc = result.mcuPins['A0'].analogValue;
  check('ADC ~512 at divider midpoint', adc > 490 && adc < 535, `adc=${adc}`);
  check('Midpoint voltage ~2.5V', Math.abs(result.mcuPins['A0'].voltage - 2.5) < 0.15,
    `${result.mcuPins['A0'].voltage}`);
}

/* ------------------------------ LDR --------------------------------- */
console.log('LDR module divider -> A0, LED on when dark');
{
  const code = `
    const int LDR_PIN = A0; const int LED_PIN = 11;
    void setup() { pinMode(LED_PIN, OUTPUT); }
    void loop() {
      int v = analogRead(LDR_PIN);
      digitalWrite(LED_PIN, v < 400 ? HIGH : LOW);
      delay(100);
    }`;
  const mk = (lux) => ({
    components: [
      comp('uno', 'arduino-uno'),
      comp('ldr', 'ldr-module', { sensorValue: lux }),
      comp('r220', 'resistor-220', { resistance: '220Ω' }),
      comp('led', 'led-5mm', { color: 'Red' }),
    ],
    wires: [
      wire('w1', 'uno', '5v', 'ldr', 'vcc'),
      wire('w2', 'uno', 'gnd-1', 'ldr', 'gnd'),
      wire('w3', 'ldr', 'ao', 'uno', 'a0'),
      wire('w4', 'uno', 'd11', 'r220', 'pin-a'),
      wire('w5', 'r220', 'pin-b', 'led', 'anode'),
      wire('w6', 'led', 'cathode', 'uno', 'gnd-2'),
    ],
  });
  let { components, wires } = mk(50);
  check('Dark (50 lux): LED on', run(components, wires, code, 4).elementStates.led.isPowered);
  ({ components, wires } = mk(1000));
  check('Bright (1000 lux): LED off', !run(components, wires, code, 4).elementStates.led.isPowered);
  // Unpower the LDR: AO collapses, reading changes.
  ({ components, wires } = mk(1000));
  const unpowered = wires.filter((w) => w.id !== 'w1');
  const result = run(components, unpowered, code, 4);
  check('LDR VCC disconnected: ADC drops', result.mcuPins['A0'].analogValue < 100,
    `adc=${result.mcuPins['A0'].analogValue}`);
}

/* --------------------------- Servo / motor -------------------------- */
console.log('Servo sweep conditioned on wiring + power');
{
  const code = `
    #include <Servo.h>
    Servo myServo;
    void setup() { myServo.attach(9); }
    void loop() {
      for (int pos = 0; pos <= 180; pos += 15) { myServo.write(pos); delay(100); }
      for (int pos = 180; pos >= 0; pos -= 15) { myServo.write(pos); delay(100); }
    }`;
  const components = [comp('uno', 'arduino-uno'), comp('servo', 'sg90-servo')];
  const wires = [
    wire('w1', 'uno', '5v', 'servo', 'vcc'),
    wire('w2', 'uno', 'gnd-1', 'servo', 'gnd'),
    wire('w3', 'uno', 'd9', 'servo', 'pwm'),
  ];
  const early = run(components, wires, code, 2);
  const later = run(components, wires, code, 12);
  check('Servo angle moves over time', later.servoAngle !== early.servoAngle,
    `${early.servoAngle} -> ${later.servoAngle}`);
  const unwired = run(components, wires.slice(0, 2), code, 12);
  check('Servo signal unwired: angle stays at 90', unwired.servoAngle === 90, `${unwired.servoAngle}`);
  const unpowered = run(components, wires.slice(1), code, 12);
  check('Servo unpowered: angle stays at 90', unpowered.servoAngle === 90, `${unpowered.servoAngle}`);
}

console.log('DC motor PWM + direction, conditioned on wiring');
{
  const code = `
    void setup() { pinMode(5, OUTPUT); }
    void loop() { analogWrite(5, 200); delay(100); }`;
  const components = [comp('uno', 'arduino-uno'), comp('motor', 'dc-motor')];
  const wires = [
    wire('w1', 'uno', 'd5', 'motor', 'pos'),
    wire('w2', 'motor', 'neg', 'uno', 'gnd-1'),
  ];
  const result = run(components, wires, code, 8);
  check('Motor spins from PWM pin', result.elementStates.motor.operatingRatio > 0.4,
    JSON.stringify(result.elementStates.motor));
  const unwired = run(components, [], code, 8);
  check('Motor unwired: stopped', unwired.elementStates.motor.operatingRatio < 0.05);
}

/* ------------------------- HC-SR04 ultrasonic ----------------------- */
console.log('HC-SR04 trig/echo + buzzer/LED alarm');
{
  const code = `
    const int TRIG_PIN = 9; const int ECHO_PIN = 10;
    const int LED_PIN = 13; const int BUZZER_PIN = 8;
    void setup() {
      pinMode(TRIG_PIN, OUTPUT); pinMode(ECHO_PIN, INPUT);
      pinMode(LED_PIN, OUTPUT); pinMode(BUZZER_PIN, OUTPUT);
    }
    void loop() {
      digitalWrite(TRIG_PIN, LOW); delayMicroseconds(2);
      digitalWrite(TRIG_PIN, HIGH); delayMicroseconds(10);
      digitalWrite(TRIG_PIN, LOW);
      long duration = pulseIn(ECHO_PIN, HIGH);
      float distance = duration * 0.034 / 2;
      if (distance < 15 && distance > 0) {
        digitalWrite(LED_PIN, HIGH); tone(BUZZER_PIN, 1000);
      } else {
        digitalWrite(LED_PIN, LOW); noTone(BUZZER_PIN);
      }
      delay(200);
    }`;
  const mk = (distance) => ({
    components: [
      comp('uno', 'arduino-uno'),
      comp('sonar', 'hc-sr04', { sensorValue: distance }),
      comp('r220', 'resistor-220', { resistance: '220Ω' }),
      comp('led', 'led-5mm', { color: 'Red' }),
      comp('buzz', 'piezo-buzzer'),
    ],
    wires: [
      wire('w1', 'uno', '5v', 'sonar', 'vcc'),
      wire('w2', 'uno', 'gnd-top', 'sonar', 'gnd'),
      wire('w3', 'uno', 'd9', 'sonar', 'trig'),
      wire('w4', 'uno', 'd10', 'sonar', 'echo'),
      wire('w5', 'uno', 'd13', 'r220', 'pin-a'),
      wire('w6', 'r220', 'pin-b', 'led', 'anode'),
      wire('w7', 'led', 'cathode', 'uno', 'gnd-2'),
      wire('w8', 'uno', 'd8', 'buzz', 'pos'),
      wire('w9', 'buzz', 'gnd', 'uno', 'gnd-1'),
    ],
  });
  let { components, wires } = mk(10);
  const near = run(components, wires, code, 6);
  check('Obstacle at 10cm: LED on + buzzer active',
    near.elementStates.led.isPowered && near.buzzerActive,
    JSON.stringify({ led: near.elementStates.led.isPowered, buzz: near.buzzerActive }));
  ({ components, wires } = mk(80));
  const far = run(components, wires, code, 6);
  check('Obstacle at 80cm: LED off, buzzer silent',
    !far.elementStates.led.isPowered && !far.buzzerActive);
  ({ components, wires } = mk(10));
  const echoCut = wires.filter((w) => w.id !== 'w4');
  const cut = run(components, echoCut, code, 6);
  check('Echo wire cut: no alarm', !cut.elementStates.led.isPowered && !cut.buzzerActive);
}

/* ------------- HC-SR04 value changed live, no reset ------------- */
console.log('HC-SR04 slider changed during run (no reset): pulseIn + Serial follow');
{
  const code = `
    const int TRIG_PIN = 9; const int ECHO_PIN = 10;
    void setup() {
      pinMode(TRIG_PIN, OUTPUT); pinMode(ECHO_PIN, INPUT);
      Serial.begin(9600);
    }
    void loop() {
      digitalWrite(TRIG_PIN, LOW); delayMicroseconds(2);
      digitalWrite(TRIG_PIN, HIGH); delayMicroseconds(10);
      digitalWrite(TRIG_PIN, LOW);
      long duration = pulseIn(ECHO_PIN, HIGH);
      float distance = duration * 0.034 / 2;
      Serial.print("Distance: ");
      Serial.print(distance);
      Serial.println(" cm");
      delay(200);
    }`;
  const sonar = comp('sonar', 'hc-sr04', { sensorValue: 25 });
  const components = [comp('uno', 'arduino-uno'), sonar];
  const wires = [
    wire('w1', 'uno', '5v', 'sonar', 'vcc'),
    wire('w2', 'uno', 'gnd-top', 'sonar', 'gnd'),
    wire('w3', 'uno', 'd9', 'sonar', 'trig'),
    wire('w4', 'uno', 'd10', 'sonar', 'echo'),
  ];
  resetSimulationSession();
  const printed = [];
  let result = null;
  const step = (tick) => {
    result = CircuitPhysicsEngine.solve({
      components, wires, userCode: code, sensorKnobs: knobs,
      simulationTick: tick, stepMs: 150,
    });
    printed.push(...result.serialLogs.map((l) => l.message));
  };
  for (let tick = 0; tick < 6; tick++) step(tick);
  check('Badge metric shows slider value 25cm',
    result.elementStates.sonar.customMetrics.distanceCm === 25,
    JSON.stringify(result.elementStates.sonar.customMetrics));
  check('Serial prints ~25cm before change',
    printed.some((m) => /Distance: 2[45](\.\d+)? cm/.test(m)), printed.join(' | '));
  // User drags the slider mid-run: React replaces the component object;
  // same session, no reset.
  components[1] = comp('sonar', 'hc-sr04', { sensorValue: 80 });
  printed.length = 0;
  for (let tick = 6; tick < 14; tick++) step(tick);
  check('Badge metric follows slider to 80cm without reset',
    result.elementStates.sonar.customMetrics.distanceCm === 80,
    JSON.stringify(result.elementStates.sonar.customMetrics));
  check('Serial prints ~80cm after live change',
    printed.some((m) => /Distance: (79|80)(\.\d+)? cm/.test(m)), printed.join(' | '));
}

/* --------------------------- Short circuit -------------------------- */
console.log('Short circuit detection');
{
  const components = [comp('uno', 'arduino-uno'), comp('btn', 'push-button', { isPressed: true })];
  const wires = [
    wire('w1', 'uno', '5v', 'btn', 'pin-1a'),
    wire('w2', 'btn', 'pin-2a', 'uno', 'gnd-1'),
  ];
  const result = run(components, wires, 'void setup() {} void loop() { delay(100); }', 2);
  check('5V shorted to GND through pressed button is flagged', result.isShortCircuit,
    JSON.stringify(result.warnings));
}

/* --------------------- Interpreter state / millis ------------------- */
console.log('Interpreter state: counter + millis (no regex hacks)');
{
  const code = `
    int count = 0;
    unsigned long last = 0;
    void setup() { pinMode(13, OUTPUT); Serial.begin(9600); }
    void loop() {
      if (millis() - last >= 500) {
        last = millis();
        count++;
        digitalWrite(13, count % 2);
        Serial.println(count);
      }
    }`;
  const components = [
    comp('uno', 'arduino-uno'),
    comp('r', 'resistor-220', { resistance: '220Ω' }),
    comp('led', 'led-5mm', { color: 'Red' }),
  ];
  const wires = [
    wire('w1', 'uno', 'd13', 'r', 'pin-a'),
    wire('w2', 'r', 'pin-b', 'led', 'anode'),
    wire('w3', 'led', 'cathode', 'uno', 'gnd-2'),
  ];
  resetSimulationSession();
  let logs = [];
  let result;
  for (let tick = 0; tick < 20; tick++) {
    result = CircuitPhysicsEngine.solve({
      components, wires, userCode: code, sensorKnobs: knobs,
      simulationTick: tick, stepMs: 150,
    });
    logs.push(...result.serialLogs.map((l) => l.message));
  }
  check('Counter increments with preserved state', logs.includes('1') && logs.includes('2'),
    JSON.stringify(logs));
}

/* ------------------------------ DHT11 ------------------------------- */
console.log('DHT11 conditioned on wiring/power');
{
  const code = `
    #include <DHT.h>
    #define DHTPIN 8
    #define DHTTYPE DHT11
    DHT dht(DHTPIN, DHTTYPE);
    const int ledPin = 11;
    void setup() { dht.begin(); pinMode(ledPin, OUTPUT); }
    void loop() {
      delay(200);
      float tempC = dht.readTemperature();
      if (isnan(tempC)) { digitalWrite(ledPin, LOW); return; }
      digitalWrite(ledPin, tempC > 20 ? HIGH : LOW);
    }`;
  const components = [
    comp('uno', 'arduino-uno'),
    comp('dht', 'dht11-sensor', { sensorValue: 30 }),
    comp('r', 'resistor-220', { resistance: '220Ω' }),
    comp('led', 'led-5mm', { color: 'Red' }),
  ];
  const wires = [
    wire('w1', 'uno', '5v', 'dht', 'vcc'),
    wire('w2', 'uno', 'gnd-1', 'dht', 'gnd'),
    wire('w3', 'uno', 'd8', 'dht', 'data'),
    wire('w4', 'uno', 'd11', 'r', 'pin-a'),
    wire('w5', 'r', 'pin-b', 'led', 'anode'),
    wire('w6', 'led', 'cathode', 'uno', 'gnd-2'),
  ];
  check('Hot + wired: LED on', run(components, wires, code, 6).elementStates.led.isPowered);
  const dataCut = wires.filter((w) => w.id !== 'w3');
  check('Data wire cut: NaN path, LED off', !run(components, dataCut, code, 6).elementStates.led.isPowered);
}

/* --------------------------- Breadboard ----------------------------- */
console.log('Breadboard rails');
{
  const components = [
    comp('uno', 'arduino-uno'),
    comp('bb', 'breadboard-half'),
    comp('r', 'resistor-220', { resistance: '220Ω' }),
    comp('led', 'led-5mm', { color: 'Red' }),
  ];
  const wires = [
    wire('w1', 'uno', '5v', 'bb', 'rail-top-pos'),
    wire('w2', 'uno', 'gnd-1', 'bb', 'rail-top-neg'),
    wire('w3', 'bb', 'rail-bot-pos', 'r', 'pin-a'),
    wire('w4', 'r', 'pin-b', 'led', 'anode'),
    wire('w5', 'led', 'cathode', 'bb', 'rail-bot-neg'),
  ];
  const result = run(components, wires, 'void setup() {} void loop() { delay(100); }', 2);
  check('LED lit through breadboard rails (no code)', result.elementStates.led.isPowered);
}


/* ---------------- Blocks-generated code on same runtime ------------- */
console.log('Blocks-generated code (button -> LED, LDR -> motor + ultrasonic -> buzzer)');
{
  const blocksCode1 = `
void setup() {
  Serial.begin(9600);
  pinMode(2, INPUT_PULLUP);
  pinMode(13, OUTPUT);
}
void loop() {
  if (digitalRead(2) == 0) {
    digitalWrite(13, HIGH);
  } else {
    digitalWrite(13, LOW);
  }
  delay(50);
}`;
  const mk = (pressed) => ({
    components: [
      comp('uno', 'arduino-uno'),
      comp('btn', 'push-button', { isPressed: pressed }),
      comp('r', 'resistor-220', { resistance: '220Ω' }),
      comp('led', 'led-5mm', { color: 'Red' }),
    ],
    wires: [
      wire('w1', 'uno', 'd2', 'btn', 'pin-1a'),
      wire('w2', 'btn', 'pin-2a', 'uno', 'gnd-1'),
      wire('w3', 'uno', 'd13', 'r', 'pin-a'),
      wire('w4', 'r', 'pin-b', 'led', 'anode'),
      wire('w5', 'led', 'cathode', 'uno', 'gnd-2'),
    ],
  });
  let { components, wires } = mk(true);
  check('Blocks sketch: pressed -> LED on', run(components, wires, blocksCode1, 4).elementStates.led.isPowered);
  ({ components, wires } = mk(false));
  check('Blocks sketch: released -> LED off', !run(components, wires, blocksCode1, 4).elementStates.led.isPowered);
}

/* --------------------- LCD / relay / PIR / pot ---------------------- */
console.log('LCD I2C text, relay, PIR, potentiometer');
{
  const code = `
    #include <LiquidCrystal_I2C.h>
    LiquidCrystal_I2C lcd(0x27, 16, 2);
    void setup() {
      lcd.init(); lcd.backlight();
      pinMode(3, INPUT); pinMode(7, OUTPUT);
      lcd.setCursor(0, 0); lcd.print("Hello Mindivora");
      lcd.setCursor(0, 1); lcd.print("STEAM Lab");
    }
    void loop() {
      digitalWrite(7, digitalRead(3) == HIGH ? LOW : HIGH);
      delay(100);
    }`;
  const components = [
    comp('uno', 'arduino-uno'),
    comp('lcd', 'lcd-1602-i2c'),
    comp('pir', 'pir-sensor', { sensorValue: 1 }),
    comp('relay', 'relay-module', { triggerMode: 'Active LOW' }),
  ];
  const wires = [
    wire('w1', 'uno', '5v', 'lcd', 'vcc'),
    wire('w2', 'uno', 'gnd-1', 'lcd', 'gnd'),
    wire('w3', 'uno', 'a4', 'lcd', 'sda'),
    wire('w4', 'uno', 'a5', 'lcd', 'scl'),
    wire('w5', 'uno', '5v', 'pir', 'vcc'),
    wire('w6', 'uno', 'gnd-2', 'pir', 'gnd'),
    wire('w7', 'pir', 'out', 'uno', 'd3'),
    wire('w8', 'uno', '5v', 'relay', 'vcc'),
    wire('w9', 'uno', 'gnd-top', 'relay', 'gnd'),
    wire('w10', 'uno', 'd7', 'relay', 'in'),
  ];
  const result = run(components, wires, code, 5);
  check('LCD shows printed text when wired+powered',
    (result.lcdLine1 || '').includes('Hello Mindivora'), JSON.stringify(result.lcdLine1));
  check('PIR motion -> relay energized (active LOW)', result.relayActive === true);
  const sdaCut = wires.filter((w) => w.id !== 'w3');
  const cut = run(components, sdaCut, code, 5);
  check('LCD SDA cut: blank', !(cut.lcdLine1 || '').includes('Hello'));
}
{
  const code = `
    void setup() { Serial.begin(9600); }
    void loop() { Serial.println(analogRead(A1)); delay(100); }`;
  const components = [comp('uno', 'arduino-uno'), comp('pot', 'potentiometer', { sensorValue: 768 })];
  const wires = [
    wire('w1', 'uno', '5v', 'pot', 'vcc'),
    wire('w2', 'uno', 'gnd-1', 'pot', 'gnd'),
    wire('w3', 'pot', 'wiper', 'uno', 'a1'),
  ];
  const result = run(components, wires, code, 3);
  check('Potentiometer at 75% -> ADC ~768', Math.abs(result.mcuPins['A1'].analogValue - 768) < 30,
    `adc=${result.mcuPins['A1'].analogValue}`);
}

/* ------------------- Battery + regulator + burnout ------------------ */
console.log('Battery 9V -> LM7805 -> LED; LED without resistor burns');
{
  const components = [
    comp('bat', 'battery-9v', { voltage: '9.0V' }),
    comp('reg', 'regulator-5v'),
    comp('r', 'resistor-220', { resistance: '220Ω' }),
    comp('led', 'led-5mm', { color: 'Red' }),
  ];
  const wires = [
    wire('w1', 'bat', 'pos', 'reg', 'in'),
    wire('w2', 'bat', 'neg', 'reg', 'gnd'),
    wire('w3', 'reg', 'out', 'r', 'pin-a'),
    wire('w4', 'r', 'pin-b', 'led', 'anode'),
    wire('w5', 'led', 'cathode', 'reg', 'gnd'),
  ];
  const result = run(components, wires, '', 2);
  check('Regulated 5V lights LED', result.elementStates.led.isPowered,
    JSON.stringify(result.elementStates.led));

  const noResistor = [
    comp('uno', 'arduino-uno'),
    comp('led', 'led-5mm', { color: 'Red' }),
  ];
  const directWires = [
    wire('w1', 'uno', 'd13', 'led', 'anode'),
    wire('w2', 'led', 'cathode', 'uno', 'gnd-1'),
  ];
  const code = 'void setup() { pinMode(13, OUTPUT); digitalWrite(13, HIGH); } void loop() { delay(100); }';
  const burned = run(noResistor, directWires, code, 3);
  check('LED without resistor: overcurrent warning/burnout',
    burned.elementStates.led.isBurnedOut || burned.warnings.length > 0,
    JSON.stringify(burned.warnings));
}


/* ------------------------- ESP32 + avometer ------------------------- */
console.log('ESP32 3.3V logic + avometer voltmeter');
{
  const code = 'void setup() { pinMode(2, OUTPUT); digitalWrite(2, HIGH); } void loop() { delay(100); }';
  const components = [
    comp('esp', 'esp32-devkit'),
    comp('r', 'resistor-220', { resistance: '220Ω' }),
    comp('led', 'led-5mm', { color: 'Red' }),
    comp('avo', 'avometer-dmm', { mode: 'voltmeter' }),
  ];
  const wires = [
    wire('w1', 'esp', 'd2', 'r', 'pin-a'),
    wire('w2', 'r', 'pin-b', 'led', 'anode'),
    wire('w3', 'led', 'cathode', 'esp', 'gnd-l'),
    wire('w4', 'avo', 'probe-v-omega', 'esp', '3v3'),
    wire('w5', 'avo', 'probe-com', 'esp', 'gnd-r'),
  ];
  resetSimulationSession();
  let result;
  for (let tick = 0; tick < 3; tick++) {
    result = CircuitPhysicsEngine.solve({
      components, wires, userCode: code, sensorKnobs: knobs,
      simulationTick: tick, stepMs: 150,
      avometerConfig: {
        mode: 'voltmeter',
        redProbe: { targetCompId: 'esp', targetPinId: '3v3', canvasX: 0, canvasY: 0, isAttached: true },
        blackProbe: { targetCompId: 'esp', targetPinId: 'gnd-r', canvasX: 0, canvasY: 0, isAttached: true },
      },
    });
  }
  check('ESP32 pin drives LED at 3.3V logic', result.elementStates.led.isPowered);
  check('ESP32 pin voltage ~3.3V', Math.abs(result.mcuPins['2'].voltage - 3.3) < 0.4,
    `${result.mcuPins['2'].voltage}`);
  check('Avometer reads ~3.3V on ESP32 rail', Math.abs(result.avometerReadout.value - 3.3) < 0.2,
    result.avometerReadout.displayString);
}

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed > 0 ? 1 : 0);
