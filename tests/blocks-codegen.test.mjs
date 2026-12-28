// Block -> Arduino C++ codegen scenarios.
// Run directly with Node (>= 22, native TS type-stripping):
//   node tests/blocks-codegen.test.mjs
// blockCompiler.ts has no React dependency, so it imports cleanly here.
import assert from 'node:assert/strict';
import { compileBlocksToCpp, expressionToCpp } from '../src/lib/blockCompiler.ts';

let seq = 0;
const b = (type, category, params = {}, children, elseChildren) => ({
  id: `t${++seq}`, type, category, params, children, elseChildren,
});
const sketch = (setupChildren, loopChildren) => compileBlocksToCpp([
  b('event_setup', 'events', {}, setupChildren),
  b('event_loop', 'events', {}, loopChildren),
]);

// ---------------------------------------------------------------------------
// Scenario 1: push button on D2 (INPUT_PULLUP) -> LED on D13
// ---------------------------------------------------------------------------
const buttonLed = sketch(
  [
    b('io_pin_mode', 'pins', { pin: '2', mode: 'INPUT_PULLUP' }),
    b('io_pin_mode', 'pins', { pin: '13', mode: 'OUTPUT' }),
  ],
  [
    b('control_if_else', 'control',
      { left: { kind: 'digitalRead', pin: '2' }, operator: '==', right: { kind: 'number', value: 0 } },
      [b('actuator_led', 'actuators', { pin: '13', state: 'HIGH' })],
      [b('actuator_led', 'actuators', { pin: '13', state: 'LOW' })]),
    b('control_wait', 'control', { ms: 50 }),
  ],
);
console.log('=== Scenario 1: Button D2 -> LED D13 ===\n' + buttonLed + '\n');
assert.match(buttonLed, /pinMode\(2, INPUT_PULLUP\);/);
assert.match(buttonLed, /pinMode\(13, OUTPUT\);/);
assert.match(buttonLed, /if \(digitalRead\(2\) == 0\) \{/);
assert.match(buttonLed, /digitalWrite\(13, HIGH\);/);
assert.match(buttonLed, /digitalWrite\(13, LOW\);/);
assert.match(buttonLed, /void setup\(\) \{/);
assert.match(buttonLed, /void loop\(\) \{/);

// ---------------------------------------------------------------------------
// Scenario 2: LDR on A0 -> DC motor speed (map) + HC-SR04 -> buzzer alarm
// ---------------------------------------------------------------------------
const ldrMotorUltraBuzzer = sketch(
  [],
  [
    b('var_set', 'variables', { varName: 'lightLevel', expr: { kind: 'analogRead', pin: 'A0' } }),
    b('op_map', 'operators', {
      varName: 'motorSpeed',
      expr: { kind: 'variable', varName: 'lightLevel' },
      fromMin: 0, fromMax: 1023, toMin: 0, toMax: 255,
    }),
    b('actuator_dc_motor', 'actuators', { pin: '5', expr: { kind: 'variable', varName: 'motorSpeed' } }),
    b('sensor_ultrasonic', 'sensors', { trigPin: '9', echoPin: '10', varName: 'distance' }),
    b('control_if_else', 'control',
      { left: { kind: 'variable', varName: 'distance' }, operator: '<', right: { kind: 'number', value: 20 } },
      [b('actuator_buzzer_tone', 'actuators', { pin: '8', frequency: 1000 })],
      [b('actuator_buzzer_stop', 'actuators', { pin: '8' })]),
    b('serial_print', 'variables', { expr: { kind: 'variable', varName: 'distance' }, newline: true }),
    b('control_wait', 'control', { ms: 100 }),
  ],
);
console.log('=== Scenario 2: LDR A0 -> DC motor D5, HC-SR04 (9/10) -> buzzer D8 ===\n' + ldrMotorUltraBuzzer + '\n');
assert.match(ldrMotorUltraBuzzer, /int lightLevel = 0;/);          // auto-declared global
assert.match(ldrMotorUltraBuzzer, /lightLevel = analogRead\(A0\);/);
assert.match(ldrMotorUltraBuzzer, /motorSpeed = map\(lightLevel, 0, 1023, 0, 255\);/);
assert.match(ldrMotorUltraBuzzer, /analogWrite\(5, constrain\(motorSpeed, 0, 255\)\);/);
assert.match(ldrMotorUltraBuzzer, /pinMode\(5, OUTPUT\);/);         // auto pinMode
assert.match(ldrMotorUltraBuzzer, /pinMode\(8, OUTPUT\);/);
assert.match(ldrMotorUltraBuzzer, /long readUltrasonicDistance\(int trigPin, int echoPin\)/);
assert.match(ldrMotorUltraBuzzer, /distance = readUltrasonicDistance\(9, 10\);/);
assert.match(ldrMotorUltraBuzzer, /if \(distance < 20\) \{/);
assert.match(ldrMotorUltraBuzzer, /tone\(8, 1000\);/);
assert.match(ldrMotorUltraBuzzer, /noTone\(8\);/);
assert.match(ldrMotorUltraBuzzer, /Serial\.println\(distance\);/);

// ---------------------------------------------------------------------------
// Scenario 3: every remaining catalog component in one sketch
// potentiometer -> servo, PIR -> relay, DHT11 + DS18B20 -> LCD, repeat/forever
// ---------------------------------------------------------------------------
const kitchenSink = sketch(
  [b('var_declare', 'variables', { varName: 'threshold', varType: 'int', value: 30 })],
  [
    b('var_set', 'variables', { varName: 'potValue', expr: { kind: 'analogRead', pin: 'A1' } }),
    b('actuator_servo_angle', 'actuators', {
      pin: '9',
      expr: { kind: 'map', left: { kind: 'variable', varName: 'potValue' }, fromMin: 0, fromMax: 1023, toMin: 0, toMax: 180 },
    }),
    b('control_if_else', 'control',
      { left: { kind: 'digitalRead', pin: '3' }, operator: '==', right: { kind: 'number', value: 1 } }, // PIR
      [b('actuator_relay', 'actuators', { pin: '7', state: 'HIGH' })],
      [b('actuator_relay', 'actuators', { pin: '7', state: 'LOW' })]),
    b('sensor_dht11', 'sensors', { pin: '4' }),
    b('var_set', 'variables', { varName: 'probeTemp', expr: { kind: 'ds18Temp' } }),
    b('actuator_lcd_i2c', 'actuators', { action: 'clear' }),
    b('actuator_lcd_i2c', 'actuators', { text: 'Temp:', row: 0, col: 0 }),
    b('actuator_lcd_i2c', 'actuators', { expr: { kind: 'variable', varName: 'tempC' }, row: 0, col: 6 }),
    b('control_if', 'control',
      { left: { kind: 'variable', varName: 'probeTemp' }, operator: '>', right: { kind: 'variable', varName: 'threshold' } },
      [b('io_analog_write', 'pins', { pin: '6', value: 200 })]),
    b('control_repeat', 'control', { count: 3 }, [
      b('io_digital_write', 'pins', { pin: '12', state: 'HIGH' }),
      b('control_wait', 'control', { ms: 200 }),
      b('io_digital_write', 'pins', { pin: '12', state: 'LOW' }),
      b('control_wait', 'control', { ms: 200 }),
    ]),
    b('control_wait', 'control', { ms: 500 }),
  ],
);
console.log('=== Scenario 3: pot->servo, PIR->relay, DHT11+DS18B20->LCD ===\n' + kitchenSink + '\n');
assert.match(kitchenSink, /#include <Servo\.h>/);
assert.match(kitchenSink, /myServo\.attach\(9\);/);
assert.match(kitchenSink, /myServo\.write\(constrain\(map\(potValue, 0, 1023, 0, 180\), 0, 180\)\);/);
assert.match(kitchenSink, /pinMode\(3, INPUT\);/);                  // PIR auto pinMode
assert.match(kitchenSink, /digitalWrite\(7, HIGH\);/);              // relay
assert.match(kitchenSink, /#include <DHT\.h>/);
assert.match(kitchenSink, /#define DHTPIN 4/);                      // pin from block, not hardcoded
assert.match(kitchenSink, /dht\.begin\(\);/);
assert.match(kitchenSink, /tempC = dht\.readTemperature\(\);/);
assert.match(kitchenSink, /humidity = dht\.readHumidity\(\);/);
assert.match(kitchenSink, /#include <OneWire\.h>/);
assert.match(kitchenSink, /#include <DallasTemperature\.h>/);
assert.match(kitchenSink, /sensors\.requestTemperatures\(\);\n {2}probeTemp = sensors\.getTempCByIndex\(0\);/);
assert.match(kitchenSink, /float probeTemp = 0;/);                  // float inferred
assert.match(kitchenSink, /#include <LiquidCrystal_I2C\.h>/);
assert.match(kitchenSink, /lcd\.init\(\);/);
assert.match(kitchenSink, /lcd\.clear\(\);/);
assert.match(kitchenSink, /lcd\.print\("Temp:"\);/);
assert.match(kitchenSink, /lcd\.print\(tempC\);/);
assert.match(kitchenSink, /int threshold = 30;/);                   // declared var hoisted
assert.match(kitchenSink, /if \(probeTemp > threshold\) \{/);
assert.match(kitchenSink, /analogWrite\(6, 200\);/);
assert.match(kitchenSink, /for \(int i = 0; i < 3; i\+\+\) \{/);

// Expression compiler sanity
assert.equal(expressionToCpp({ kind: 'math', op: '*', left: { kind: 'variable', varName: 'x' }, right: { kind: 'number', value: 2 } }), '(x * 2)');
assert.equal(expressionToCpp({ kind: 'ultrasonic', trigPin: '9', echoPin: '10' }), 'readUltrasonicDistance(9, 10)');

console.log('All block codegen scenarios passed.');
