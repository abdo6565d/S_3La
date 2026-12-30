/**
 * Guided (WiringBridge / UniversalHardwareSimulator) regression tests.
 * Run: node tests/guided-sim.test.mjs
 * (Node >= 22 strips TypeScript types natively.)
 *
 * Covers the three live Guided bugs:
 *  1. Radar Sonar: SG90's "90" became an ultrasonic <90 threshold and
 *     servo.write(90)/LED never actuated (nested-paren condition parsing,
 *     else-branch leakage, unresolved servo angle variables).
 *  2. Serial Monitor stopped after ~10 lines (change-only effect + cap).
 *  3. Stale bench/code when switching templates/projects.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  evaluateSynchronizedSimulation,
  extractRulesFromArduinoCode,
  appendSerialLog,
  SERIAL_LOG_CAP,
} from '../src/lib/codeLogicSimulator.ts';
import { parseMissionIntent } from '../src/lib/promptIntentParser.ts';
import { buildDefaultRuleConfig, compileRuleConfigToCpp } from '../src/lib/ruleCompiler.ts';

let passed = 0;
function check(name, condition, detail = '') {
  assert.ok(condition, `${name} ${detail}`);
  passed++;
  console.log(`  PASS ${name}`);
}

const sensors = (distanceCm) => ({
  tempC: 25, humidity: 45, distanceCm, lightLevel: 650,
  isButtonPressed: false, isButtonLatched: false, isMotionDetected: false,
  waterLevelPercent: 35, soilMoisture: 55, gasPpm: 120, potentiometerVal: 512,
  joyX: 512, joyY: 512, joyBtn: false, irObstacle: false, colorDetected: 'Red',
  encoderVal: 50, lastKeyPressed: '', accelPitch: 0, accelRoll: 0,
  bluetoothData: '', customSensorVals: {},
});
const bench = new Set(['ultrasonic', 'servo-motor', 'led']);
const run = (code, distanceCm, ledColors = ['Blue']) =>
  evaluateSynchronizedSimulation(
    sensors(distanceCm), extractRulesFromArduinoCode(code), undefined,
    bench, ledColors.length, ledColors, code, {},
  );

/* ---------------- 1a. Intent parsing: SG90 is not a distance threshold ---- */
console.log('Radar intent parsing');
{
  const intent = 'Radar distance scanner sweeping SG90 servo motor back and forth with HC-SR04 ultrasonic distance sensor.';
  const parsed = parseMissionIntent(intent);
  check('SG90/HC-SR04 numbers are not the ultrasonic threshold', parsed.extractedThreshold === 20,
    `got ${parsed.extractedThreshold}`);
  check('condition is distanceCm < 20, not < 90', parsed.arduinoConditionCode.includes('< 20'),
    parsed.arduinoConditionCode);

  const explicit = parseMissionIntent('Ultrasonic alarm when closer than 35 cm, servo to 90 degrees');
  check('explicit cm threshold still parsed', explicit.extractedThreshold === 35,
    `got ${explicit.extractedThreshold}`);
}

/* ---------------- 1b. Template rule config keeps LED + servo -------------- */
console.log('Radar template rule config -> generated code -> simulation');
{
  const config = buildDefaultRuleConfig(
    ['uno', 'servo-motor', 'ultrasonic', 'led', 'resistor', 'breadboard'],
    'Radar distance scanner sweeping SG90 servo motor back and forth with HC-SR04 ultrasonic distance sensor.',
    ['Blue'], { 'servo-motor': 1, ultrasonic: 1, led: 1, resistor: 1 },
  );
  const mapping = config.actionMappings[0];
  check('threshold is 20cm, not 90', mapping.threshold1 === 20, `got ${mapping.threshold1}`);
  check('selected Blue LED is driven ON/OFF',
    mapping.thenActions.some(a => a.targetCompId === 'led-Blue' && a.actionType === 'ON') &&
    mapping.elseActions.some(a => a.targetCompId === 'led-Blue' && a.actionType === 'OFF'),
    JSON.stringify(mapping));
  check('servo SET_ANGLE 90/0 present',
    mapping.thenActions.some(a => a.targetCompId === 'servo-motor' && a.paramValue === 90) &&
    mapping.elseActions.some(a => a.targetCompId === 'servo-motor' && a.paramValue === 0));

  const loopLines = compileRuleConfigToCpp(config, {}, ['Blue']).join('\n');
  const sketch = `
    #include <Servo.h>
    Servo projectServo;
    const int PIN_SERVO = 9;
    const int PIN_TRIG = 10;
    const int PIN_ECHO = 11;
    const int PIN_LED_BLUE = 13;
    long echoDuration = 0;
    float distanceCm = 0.0;
    void setup() { projectServo.attach(PIN_SERVO); pinMode(PIN_LED_BLUE, OUTPUT); }
    void loop() {
      echoDuration = pulseIn(PIN_ECHO, HIGH, 30000);
      distanceCm = (echoDuration == 0) ? -1 : (echoDuration * 0.0343) / 2.0;
      ${loopLines}
    }`;
  const near = run(sketch, 10);
  check('near obstacle: servo actuates to 90', near.actuators.servoAngle === 90,
    `got ${near.actuators.servoAngle}`);
  check('near obstacle: LED on', near.actuators.leds['led-blue-0'] === true,
    JSON.stringify(near.actuators.leds));
  const far = run(sketch, 45);
  check('far: servo returns to 0 (else branch, no leakage)', far.actuators.servoAngle === 0,
    `got ${far.actuators.servoAngle}`);
  check('far: LED off', far.actuators.leds['led-blue-0'] === false,
    JSON.stringify(far.actuators.leds));

  const rules = extractRulesFromArduinoCode(sketch);
  check('extracted rule threshold from sensor comparison, not servo.write(90)',
    rules.length === 1 && rules[0].sensorId === 'ultrasonic' &&
    rules[0].operator === '<' && rules[0].threshold1 === 20,
    JSON.stringify(rules));
  check('rule actions include servo write + LED write',
    rules[0].actions.some(a => a.targetActuator === 'servo-motor' && a.value === 90) &&
    rules[0].actions.some(a => a.targetActuator.startsWith('led') && a.action === 'HIGH'),
    JSON.stringify(rules[0].actions));
}

/* ---------------- 1c. Code parsing shapes --------------------------------- */
console.log('Guided code parsing');
{
  // Nested-paren condition, LED first then servo (servo was dropped before).
  const nested = `
    #include <Servo.h>
    Servo projectServo;
    const int PIN_LED = 13;
    float distanceCm = 0;
    void setup() { projectServo.attach(9); }
    void loop() {
      if ((distanceCm > 0 && distanceCm < 20.0)) {
        digitalWrite(PIN_LED, HIGH);
        projectServo.write(90);
      } else {
        digitalWrite(PIN_LED, LOW);
        projectServo.write(0);
      }
    }`;
  check('nested-paren if: near -> servo 90 + LED on',
    run(nested, 10).actuators.servoAngle === 90 && run(nested, 10).actuators.leds['led-blue-0']);
  check('nested-paren if: far -> servo 0 + LED off',
    run(nested, 45).actuators.servoAngle === 0 && !run(nested, 45).actuators.leds['led-blue-0']);

  // servo.write(variable) forms.
  const varAngle = `
    #include <Servo.h>
    Servo servo;
    const int PIN_LED = 13;
    void setup() { servo.attach(9); }
    void loop() { int angle = 90; servo.write(angle); digitalWrite(PIN_LED, HIGH); }`;
  check('servo.write(angle) with int angle = 90 actuates',
    run(varAngle, 45).actuators.servoAngle === 90);

  const constAngle = `
    #include <Servo.h>
    Servo arm;
    const int TARGET_ANGLE = 135;
    void setup() { arm.attach(9); }
    void loop() { arm.write(TARGET_ANGLE); }`;
  check('servo.write(CONST) with custom Servo name actuates',
    run(constAngle, 45).actuators.servoAngle === 135);

  const sweep = `
    #include <Servo.h>
    Servo servo;
    const int PIN_LED = 13;
    float distanceCm = 0;
    void setup() { servo.attach(9); }
    void loop() {
      for (int angle = 15; angle <= 165; angle++) {
        servo.write(angle);
        if (distanceCm < 30) { digitalWrite(PIN_LED, HIGH); }
        else { digitalWrite(PIN_LED, LOW); }
        delay(30);
      }
    }`;
  const swept = run(sweep, 10);
  check('sweep for-loop servo.write(angle) actuates (initializer angle)',
    swept.actuators.servoAngle === 15, `got ${swept.actuators.servoAngle}`);
  check('sweep LED follows distance', swept.actuators.leds['led-blue-0'] === true);

  const constrained = `
    #include <Servo.h>
    Servo servo;
    void setup() { servo.attach(9); }
    void loop() { int angle = 90; servo.write(constrain(angle, 0, 180)); }`;
  check('servo.write(constrain(angle, 0, 180)) actuates',
    run(constrained, 45).actuators.servoAngle === 90);

  const mapped = `
    #include <Servo.h>
    Servo servo;
    void setup() { servo.attach(9); }
    void loop() { int potVal = analogRead(A0); int angle = map(potVal, 0, 1023, 0, 180); servo.write(angle); }`;
  check('servo.write(map(...)) variable actuates from potentiometer',
    run(mapped, 45).actuators.servoAngle === 90,
    `got ${run(mapped, 45).actuators.servoAngle}`);

  // digitalWrite with a state variable / ternary, LED colour mismatch.
  const stateVar = `
    const int PIN_LED_GREEN = 13;
    float distanceCm = 0;
    void setup() { pinMode(PIN_LED_GREEN, OUTPUT); }
    void loop() {
      int ledState = HIGH;
      digitalWrite(PIN_LED_GREEN, ledState);
    }`;
  check('digitalWrite(pin, ledState) drives the single bench LED (colour mismatch tolerated)',
    run(stateVar, 45).actuators.leds['led-blue-0'] === true);

  const ternary = `
    const int PIN_LED = 13;
    float distanceCm = 0;
    void setup() { pinMode(PIN_LED, OUTPUT); }
    void loop() { digitalWrite(PIN_LED, (distanceCm < 20 ? HIGH : LOW)); }`;
  check('digitalWrite ternary state follows distance',
    run(ternary, 10).actuators.leds['led-blue-0'] === true &&
    run(ternary, 45).actuators.leds['led-blue-0'] === false);

  // Threshold variable in the condition.
  const thresholdVar = `
    #include <Servo.h>
    Servo servo;
    const int THRESHOLD = 20;
    float distanceCm = 0;
    void setup() { servo.attach(9); }
    void loop() {
      if (distanceCm < THRESHOLD) { servo.write(90); } else { servo.write(0); }
    }`;
  check('condition with threshold variable evaluates',
    run(thresholdVar, 10).actuators.servoAngle === 90 &&
    run(thresholdVar, 45).actuators.servoAngle === 0);
}

/* ---------------- 2. Serial streaming -------------------------------------- */
console.log('Serial streaming');
{
  let logs = [];
  for (let i = 0; i < 250; i++) logs = appendSerialLog(logs, { timestamp: `${i}`, text: `line ${i}` });
  check('serial buffer is capped, not stopped', logs.length === SERIAL_LOG_CAP,
    `got ${logs.length}`);
  check('serial keeps the newest lines', logs[logs.length - 1].text === 'line 249' &&
    logs[0].text === `line ${250 - SERIAL_LOG_CAP}`);

  const universal = readFileSync(new URL('../src/components/UniversalHardwareSimulator.tsx', import.meta.url), 'utf8');
  check('serial telemetry streams on setInterval (not only on sensor change)',
    /setInterval\(appendTelemetry, 1200\)/.test(universal) && universal.includes('clearInterval(interval)'));
  check('old 16-line slice cap is gone', !universal.includes('prev.slice(-15)'));
}

/* ---------------- 3. Template/project switching ---------------------------- */
console.log('Template/project switching');
{
  const bridge = readFileSync(new URL('../src/components/WiringBridge.tsx', import.meta.url), 'utf8');
  const universal = readFileSync(new URL('../src/components/UniversalHardwareSimulator.tsx', import.meta.url), 'utf8');

  check('template load clears previous burned code',
    /handleLoadStarterTemplate[\s\S]{0,600}setBurnedCode\(null\)/.test(bridge));
  check('autosave echo does not reload the same project id',
    bridge.includes('loadedProjectIdRef.current === initialProject.id'));
  check('localStorage draft cannot overwrite a loaded template/project',
    bridge.includes('if (loadedProjectIdRef.current) return;'));
  check('simulator and block studio remount per project id',
    (bridge.match(/key=\{projectId\}/g) || []).length >= 3 &&
    bridge.includes('projectKey={projectId}'));
  check('bench identity change resets manual-edit block + bench + serial',
    universal.includes('prevBenchIdentityRef') &&
    universal.includes('userManuallyEditedRef.current = false') &&
    universal.includes('setSerialLogs([])'));
}

console.log(`\nguided-sim: ${passed} checks passed`);
