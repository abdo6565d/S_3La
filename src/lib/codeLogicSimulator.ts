/**
 * Code Logic Simulator Engine for Arduino STEAM Lab
 * 
 * Strict Principle:
 * ONLY simulate components that are explicitly mentioned/used in the Arduino C++ code.
 * If a component is NOT mentioned in the code, it is NOT simulated.
 * Every simulated component's state is strictly driven by the Arduino code logic.
 */

import type { CircuitResult } from '../constants.ts';
import type { UnifiedRuleConfig } from '../types/ruleEngine.ts';
import { HAL } from './HAL.ts';

export interface SensorStateValues {
  tempC: number;
  humidity: number;
  distanceCm: number;
  lightLevel: number;
  isButtonPressed: boolean;
  isButtonLatched: boolean;
  isMotionDetected: boolean;
  waterLevelPercent: number;
  soilMoisture: number;
  gasPpm: number;
  potentiometerVal: number;
  joyX: number;
  joyY: number;
  joyBtn: boolean;
  irObstacle: boolean;
  colorDetected: 'Red' | 'Green' | 'Blue' | 'Yellow' | 'White' | 'Black';
  encoderVal: number;
  lastKeyPressed: string;
  accelPitch: number;
  accelRoll: number;
  bluetoothData: string;
  customSensorVals: Record<string, number | boolean | string>;
}

export interface ActuatorStateValues {
  leds: Record<string, boolean>; // e.g. led-red-0: true
  buzzerActive: boolean;
  buzzerFrequency: number;
  servoAngle: number;
  motorSpeed: number; // 0-255 PWM
  motorDirection: 'FORWARD' | 'REVERSE' | 'STOP';
  stepperAngle: number;
  stepperActive: boolean;
  relayEnergized: boolean;
  pumpActive: boolean;
  laserActive: boolean;
  vibratorActive: boolean;
  speakerActive: boolean;
  speakerFrequency: number;
  dfPlayerPlaying: boolean;
  dfPlayerTrack: number;
  lcdLine1: string;
  lcdLine2: string;
  customActuators: Record<string, boolean | number | string>;
}

export interface ExtractedCodeRule {
  id: string;
  sensorId: string;
  sensorVariable: string;
  operator: '<' | '<=' | '>' | '>=' | '==' | '!=' | 'between';
  threshold1: number;
  threshold2?: number;
  matchedCodeLine: string;
  actions: Array<{
    targetActuator: string;
    action: 'HIGH' | 'LOW' | 'TONE' | 'NO_TONE' | 'WRITE_ANGLE' | 'PWM' | 'CUSTOM';
    value?: number | string;
    codeLine?: string;
  }>;
  elseActions?: Array<{
    targetActuator: string;
    action: 'HIGH' | 'LOW' | 'TONE' | 'NO_TONE' | 'WRITE_ANGLE' | 'PWM' | 'CUSTOM';
    value?: number | string;
    codeLine?: string;
  }>;
}

export interface CodeSyncResult {
  actuators: ActuatorStateValues;
  activeRule: ExtractedCodeRule | null;
  activeCodeSnippet: string | null;
  activeSensors: string[];
  activeActuators: string[];
  isCodeDriven: boolean;
  activeVariables?: Record<string, string | number>;
  matchedBranchDescription?: string;
}

/** Serial Monitor keeps a bounded scrollback; streaming appends never stop at the cap. */
export const SERIAL_LOG_CAP = 100;

export function appendSerialLog<T>(logs: T[], entry: T, cap: number = SERIAL_LOG_CAP): T[] {
  const next = [...logs, entry];
  return next.length > cap ? next.slice(next.length - cap) : next;
}

export const KNOWN_SENSORS = new Set([
  'ds18b20', 'dht11', 'ultrasonic', 'ldr', 'push-button', 
  'pir-sensor', 'water-level', 'soil-moisture', 'gas-sensor', 
  'potentiometer', 'ir-sensor', 'color-sensor', 'mpu6050', 
  'joystick', 'keypad', 'rotary-encoder', 'hc-05'
]);

export const KNOWN_ACTUATORS = new Set([
  'led', 'servo-motor', 'dc-motor', 'motor-driver', 'buzzer', 
  'speaker', 'relay', 'lcd-i2c', 'laser', 'pump-motor', 
  'stepper-motor', 'vibrator', 'dfplayer'
]);

/**
 * Scan Arduino C++ code strictly to detect ONLY components that are mentioned in the code.
 * If code is provided, strictly only return components present in the code.
 * If a component is NOT mentioned in the code, it is NOT returned and will NOT be simulated.
 */
export function detectAllComponents(
  selectedIds: string[] = [],
  aiResult?: CircuitResult | null,
  _intent: string = ''
): {
  sensors: string[];
  actuators: string[];
  allComponentIds: Set<string>;
  customComponentIds: string[];
  isCodeDriven: boolean;
} {
  const all = new Set<string>();
  const code = (aiResult?.code || '').trim();
  const lowerCode = code.toLowerCase();

  if (code.length > 0) {
    // STRICT MODE: Code is present -> Only include components mentioned in the code!

    // 1. Ultrasonic HC-SR04
    if (
      lowerCode.includes('trig') || lowerCode.includes('echo') || 
      lowerCode.includes('pulsein') || lowerCode.includes('distancecm') || 
      lowerCode.includes('echoduration') || lowerCode.includes('hc-sr04') ||
      lowerCode.includes('hcsr04') || lowerCode.includes('ultrasonic')
    ) {
      all.add('ultrasonic');
    }

    // 2. DS18B20 Temp Probe (Only if OneWire/DallasTemperature or DS18B20 explicitly used, NOT if DHT is used)
    if (
      lowerCode.includes('dallastemperature') || lowerCode.includes('onewire') || 
      lowerCode.includes('ds18b20') || lowerCode.includes('gettempc') ||
      (lowerCode.includes('temp') && !lowerCode.includes('dht') && !lowerCode.includes('humidity'))
    ) {
      all.add('ds18b20');
    }

    // 3. DHT11 Temp & Humidity
    if (
      lowerCode.includes('dht') || lowerCode.includes('readhumidity') || 
      lowerCode.includes('dhttype') || lowerCode.includes('dht11') || 
      lowerCode.includes('dht22')
    ) {
      all.add('dht11');
    }

    // 4. LDR Light Sensor
    if (
      lowerCode.includes('ldr') || lowerCode.includes('lightlevel') || 
      lowerCode.includes('photoresistor') || lowerCode.includes('pin_ldr') ||
      lowerCode.includes('ldr_pin') || lowerCode.includes('ldrpin')
    ) {
      all.add('ldr');
    }

    // 5. Push Button
    if (
      lowerCode.includes('input_pullup') || lowerCode.includes('pin_button') || 
      lowerCode.includes('buttonpressed') || lowerCode.includes('button_pin') ||
      lowerCode.includes('buttonpin') || (lowerCode.includes('button') && lowerCode.includes('digitalread')) ||
      lowerCode.includes('btn')
    ) {
      all.add('push-button');
    }

    // 6. PIR Motion Sensor
    if (
      lowerCode.includes('pin_pir') || lowerCode.includes('motiondetected') || 
      lowerCode.includes('pir_pin') || lowerCode.includes('pirpin') ||
      (lowerCode.includes('pir') && lowerCode.includes('motion'))
    ) {
      all.add('pir-sensor');
    }

    // 7. Water Level
    if (
      lowerCode.includes('pin_water') || lowerCode.includes('waterlevel') || 
      lowerCode.includes('water_level') || (lowerCode.includes('water') && lowerCode.includes('depth'))
    ) {
      all.add('water-level');
    }

    // 8. Soil Moisture
    if (
      lowerCode.includes('pin_soil') || lowerCode.includes('soilmoisture') || 
      lowerCode.includes('soil_moisture') || lowerCode.includes('soilvalue') || 
      lowerCode.includes('soilpin')
    ) {
      all.add('soil-moisture');
    }

    // 9. MQ-2 Gas / Smoke Sensor
    if (
      lowerCode.includes('pin_gas') || lowerCode.includes('gaslevel') || 
      lowerCode.includes('gasppm') || lowerCode.includes('mq2') || 
      lowerCode.includes('mq-2') || lowerCode.includes('smoke') ||
      lowerCode.includes('gas_pin')
    ) {
      all.add('gas-sensor');
    }

    // 10. Potentiometer
    if (
      lowerCode.includes('pin_pot') || lowerCode.includes('potval') || 
      lowerCode.includes('potentiometer') || lowerCode.includes('pot_pin') ||
      lowerCode.includes('potpin')
    ) {
      all.add('potentiometer');
    }

    // 11. Joystick
    if (
      lowerCode.includes('pin_joy') || lowerCode.includes('joyx') || 
      lowerCode.includes('joyy') || lowerCode.includes('joystick') ||
      lowerCode.includes('joy_x') || lowerCode.includes('joy_y')
    ) {
      all.add('joystick');
    }

    // 12. IR Sensor
    if (
      lowerCode.includes('pin_ir') || lowerCode.includes('irobstacle') || 
      lowerCode.includes('irsensor') || lowerCode.includes('ir_sensor') ||
      lowerCode.includes('ir_pin')
    ) {
      all.add('ir-sensor');
    }

    // 13. Color Sensor
    if (
      lowerCode.includes('tcs3200') || lowerCode.includes('colorsensor') || 
      lowerCode.includes('color_sensor')
    ) {
      all.add('color-sensor');
    }

    // 14. MPU6050
    if (
      lowerCode.includes('mpu6050') || lowerCode.includes('0x68') || 
      (lowerCode.includes('gyro') && lowerCode.includes('accel'))
    ) {
      all.add('mpu6050');
    }

    // 15. Rotary Encoder
    if (
      lowerCode.includes('encoder') || lowerCode.includes('rotary') || 
      (lowerCode.includes('clk') && lowerCode.includes('dt'))
    ) {
      all.add('rotary-encoder');
    }

    // 16. Keypad
    if (
      lowerCode.includes('keypad') || lowerCode.includes('getkey()') || 
      lowerCode.includes('customkeypad')
    ) {
      all.add('keypad');
    }

    // 17. Bluetooth HC-05
    if (
      lowerCode.includes('softwareserial') || lowerCode.includes('hc05') || 
      lowerCode.includes('hc-05') || lowerCode.includes('bluetooth') || 
      lowerCode.includes('btserial')
    ) {
      all.add('hc-05');
    }

    // 18. GY-87 10-DOF Module
    if (
      lowerCode.includes('gy87') || lowerCode.includes('gy-87') || 
      lowerCode.includes('getdatafromgy87') || lowerCode.includes('bmp180') || 
      lowerCode.includes('hmc5883')
    ) {
      all.add('admin-gy87-imu');
      all.add('gy-87');
    }

    // 18. LEDs
    if (
      lowerCode.includes('led') || lowerCode.includes('pin_led') || 
      lowerCode.includes('led_pin') || lowerCode.includes('ledpin') ||
      lowerCode.includes('led_builtin') ||
      /digitalwrite\s*\(\s*(?:[^,]*led|13|d13|led_builtin)/i.test(code) || 
      /pinmode\s*\(\s*(?:[^,]*led|13|d13|led_builtin)\s*,\s*output/i.test(code)
    ) {
      all.add('led');
    }

    // 19. Buzzer
    if (
      lowerCode.includes('buzzer') || lowerCode.includes('tone(') || 
      lowerCode.includes('notone(') || lowerCode.includes('pin_buzzer') ||
      lowerCode.includes('buzzer_pin') || lowerCode.includes('buzzerpin')
    ) {
      all.add('buzzer');
    }

    // 20. Servo Motor
    if (
      lowerCode.includes('servo') || lowerCode.includes('pin_servo') || 
      lowerCode.includes('servo.write') || lowerCode.includes('myservo') || 
      lowerCode.includes('projectservo') || lowerCode.includes('servo_pin')
    ) {
      all.add('servo-motor');
    }

    // 21. DC Motor / Driver
    if (
      lowerCode.includes('motor_ena') || lowerCode.includes('in1') || 
      lowerCode.includes('in2') || lowerCode.includes('l298n') || 
      lowerCode.includes('dcmotor') || lowerCode.includes('dc_motor') ||
      (lowerCode.includes('motor') && !lowerCode.includes('servo') && !lowerCode.includes('stepper'))
    ) {
      all.add('dc-motor');
    }

    // 22. Relay
    if (
      lowerCode.includes('relay') || lowerCode.includes('pin_relay') || 
      lowerCode.includes('relay_pin') || lowerCode.includes('relaypin')
    ) {
      all.add('relay');
    }

    // 23. Submersible Pump
    if (
      lowerCode.includes('pump') || lowerCode.includes('pin_pump') || 
      lowerCode.includes('waterpump') || lowerCode.includes('pump_pin')
    ) {
      all.add('pump-motor');
    }

    // 24. Laser Module
    if (
      lowerCode.includes('laser') || lowerCode.includes('pin_laser') || 
      lowerCode.includes('laser_pin')
    ) {
      all.add('laser');
    }

    // 25. Vibration Motor
    if (
      lowerCode.includes('vibrat') || lowerCode.includes('pin_vibrator') || 
      lowerCode.includes('vibrator_pin')
    ) {
      all.add('vibrator');
    }

    // 26. Audio Speaker
    if (
      (lowerCode.includes('speaker') || lowerCode.includes('pin_speaker')) && 
      !lowerCode.includes('buzzer')
    ) {
      all.add('speaker');
    }

    // 27. DFPlayer Mini
    if (lowerCode.includes('dfplayer') || lowerCode.includes('dfrobot') || lowerCode.includes('mp3')) {
      all.add('dfplayer');
    }

    // 28. 16x2 I2C LCD
    if (
      lowerCode.includes('liquidcrystal') || lowerCode.includes('lcd.print') || 
      lowerCode.includes('lcd.init') || lowerCode.includes('lcd.begin') || 
      lowerCode.includes('lcd.setcursor')
    ) {
      all.add('lcd-i2c');
    }

    // 29. Stepper Motor
    if (
      lowerCode.includes('stepper') || lowerCode.includes('28byj') || 
      lowerCode.includes('uln2003')
    ) {
      all.add('stepper-motor');
    }

    // Check connections for any custom component explicitly mentioned in the code
    if (aiResult?.connections) {
      aiResult.connections.forEach(c => {
        const id = c.compId.toLowerCase();
        if (id && id !== 'uno' && id !== 'breadboard' && id !== 'resistor' && lowerCode.includes(id)) {
          all.add(c.compId);
        }
      });
    }

    const sensors = Array.from(all).filter(id => KNOWN_SENSORS.has(id));
    const actuators = Array.from(all).filter(id => KNOWN_ACTUATORS.has(id));
    const customComponentIds = Array.from(all).filter(id => !KNOWN_SENSORS.has(id) && !KNOWN_ACTUATORS.has(id));

    return {
      sensors,
      actuators,
      allComponentIds: all,
      customComponentIds,
      isCodeDriven: true
    };
  }

  // If no code is present, use selected IDs (excluding passive accessories)
  selectedIds.forEach(id => {
    if (id !== 'resistor' && id !== 'breadboard' && id !== 'uno' && id !== 'resistor-330') {
      all.add(id);
    }
  });

  const sensors = Array.from(all).filter(id => KNOWN_SENSORS.has(id));
  const actuators = Array.from(all).filter(id => KNOWN_ACTUATORS.has(id));
  const customComponentIds = Array.from(all).filter(id => !KNOWN_SENSORS.has(id) && !KNOWN_ACTUATORS.has(id));

  return {
    sensors,
    actuators,
    allComponentIds: all,
    customComponentIds,
    isCodeDriven: false
  };
}

/**
 * Symbol resolution and variable binding table
 */
export interface SymbolResolution {
  actuatorMap: Record<string, string>; // e.g. PIN_BUZZER -> buzzer, redLed -> led-red
  pinToActuator: Record<number, string>; // e.g. 8 -> buzzer, 13 -> led
  sensorMap: Record<string, { sensorId: string; sensorVariable: string }>; // e.g. PIN_BUTTON -> push-button, PIN_TRIG -> ultrasonic
  pinToSensor: Record<number, { sensorId: string; sensorVariable: string }>; // e.g. 2 -> push-button
  variableBindings: Record<string, { sensorId: string; sensorVariable: string }>; // e.g. "dist" -> ultrasonic.distanceCm
  variableExpressions: Record<string, string>; // e.g. "val" -> "map(potVal, 0, 1023, 0, 180)", "angle" -> "90"
  numericVariables: Record<string, number>; // e.g. "angle" -> 90, "ledState" -> 1 (HIGH)
  servoObjects: Set<string>; // e.g. "myServo", "servo", "arm"
  pullupPins: Set<number>;
  pullupVars: Set<string>;
  lcdMessages: string[];
}

export interface ExtractedStatement {
  targetActuator: string;
  action: 'HIGH' | 'LOW' | 'TONE' | 'NO_TONE' | 'WRITE_ANGLE' | 'PWM' | 'CUSTOM';
  value?: number;
  expression?: string; // e.g. "map(val, 0, 1023, 0, 180)"
  codeLine: string;
}

export interface ParsedConditionalBranch {
  rawCondition: string;
  actions: ExtractedStatement[];
  matchedCodeLine: string;
}

export interface ParsedConditionalChain {
  id: string;
  branches: ParsedConditionalBranch[];
  elseBranch?: {
    actions: ExtractedStatement[];
    matchedCodeLine: string;
  };
}

/**
 * Find matching curly brace in source code starting from an open brace index
 */
function findMatchingBrace(code: string, openIndex: number): number {
  let depth = 0;
  for (let i = openIndex; i < code.length; i++) {
    const char = code[i];
    if (char === '{') {
      depth++;
    } else if (char === '}') {
      depth--;
      if (depth === 0) return i;
    }
  }
  return -1;
}

/**
 * Find the ')' matching the '(' at openIndex. Conditions such as
 * `if ((distanceCm > 0 && distanceCm < 20))` and calls such as
 * `servo.write(constrain(angle, 0, 180))` nest parentheses, so a
 * `[^)]+` regex stops early and loses the rest of the statement.
 */
function findMatchingParen(code: string, openIndex: number): number {
  let depth = 0;
  for (let i = openIndex; i < code.length; i++) {
    const char = code[i];
    if (char === '(') {
      depth++;
    } else if (char === ')') {
      depth--;
      if (depth === 0) return i;
    }
  }
  return -1;
}

/** Split a call argument list on commas that are not nested in ()/[]/{} or quotes. */
function splitTopLevelArgs(argList: string): string[] {
  const args: string[] = [];
  let depth = 0;
  let quote = '';
  let start = 0;
  for (let i = 0; i < argList.length; i++) {
    const char = argList[i];
    if (quote) {
      if (char === quote) quote = '';
    } else if (char === '"' || char === "'") {
      quote = char;
    } else if (char === '(' || char === '[' || char === '{') {
      depth++;
    } else if (char === ')' || char === ']' || char === '}') {
      depth--;
    } else if (char === ',' && depth === 0) {
      args.push(argList.slice(start, i).trim());
      start = i + 1;
    }
  }
  const last = argList.slice(start).trim();
  if (last) args.push(last);
  return args;
}

/** Extract the balanced argument list of `name(...)` starting the search at fromIndex. */
function extractCallArgs(code: string, callRegex: RegExp): { args: string[]; index: number } | null {
  const match = callRegex.exec(code);
  if (!match) return null;
  const openParen = code.indexOf('(', match.index);
  if (openParen === -1) return null;
  const closeParen = findMatchingParen(code, openParen);
  if (closeParen === -1) return null;
  return { args: splitTopLevelArgs(code.slice(openParen + 1, closeParen)), index: match.index };
}

/**
 * Two-pass Symbol & Variable Binding Engine
 */
function buildSymbolTable(code: string, customPins?: Record<string, string>): SymbolResolution {
  const actuatorMap: Record<string, string> = {
    '13': 'led',
    'd13': 'led',
    'D13': 'led',
    'LED_BUILTIN': 'led',
    'led_builtin': 'led',
  };
  const pinToActuator: Record<number, string> = {
    13: 'led'
  };
  const sensorMap: Record<string, { sensorId: string; sensorVariable: string }> = {};
  const pinToSensor: Record<number, { sensorId: string; sensorVariable: string }> = {};
  const variableBindings: Record<string, { sensorId: string; sensorVariable: string }> = {};
  const variableExpressions: Record<string, string> = {};
  const numericVariables: Record<string, number> = {};
  const servoObjects = new Set<string>(['servo', 'myservo']);
  const pullupPins = new Set<number>();
  const pullupVars = new Set<string>();
  const lcdMessages: string[] = [];

  // Apply custom hardware simulator pin mappings if provided
  if (customPins) {
    Object.entries(customPins).forEach(([compId, pinStr]) => {
      const pinNum = parseInt(pinStr.replace(/[^0-9]/g, ''), 10);
      const isAnalog = pinStr.toUpperCase().startsWith('A');
      const normalizedNum = isAnalog ? 14 + parseInt(pinStr.slice(1), 10) : pinNum;

      if (!isNaN(normalizedNum)) {
        if (compId.startsWith('led')) {
          actuatorMap[pinStr] = compId;
          actuatorMap[pinStr.toLowerCase()] = compId;
          pinToActuator[normalizedNum] = compId;
        } else if (compId === 'buzzer') {
          actuatorMap[pinStr] = 'buzzer';
          actuatorMap[pinStr.toLowerCase()] = 'buzzer';
          pinToActuator[normalizedNum] = 'buzzer';
        } else if (compId === 'servo-motor') {
          actuatorMap[pinStr] = 'servo-motor';
          actuatorMap[pinStr.toLowerCase()] = 'servo-motor';
          pinToActuator[normalizedNum] = 'servo-motor';
        } else if (compId === 'relay') {
          actuatorMap[pinStr] = 'relay';
          actuatorMap[pinStr.toLowerCase()] = 'relay';
          pinToActuator[normalizedNum] = 'relay';
        } else if (compId === 'pump-motor') {
          actuatorMap[pinStr] = 'pump-motor';
          actuatorMap[pinStr.toLowerCase()] = 'pump-motor';
          pinToActuator[normalizedNum] = 'pump-motor';
        } else if (compId === 'dc-motor') {
          actuatorMap[pinStr] = 'dc-motor';
          actuatorMap[pinStr.toLowerCase()] = 'dc-motor';
          pinToActuator[normalizedNum] = 'dc-motor';
        } else if (compId === 'ldr') {
          sensorMap[pinStr] = { sensorId: 'ldr', sensorVariable: 'lightLevel' };
          pinToSensor[normalizedNum] = { sensorId: 'ldr', sensorVariable: 'lightLevel' };
        } else if (compId === 'push-button') {
          sensorMap[pinStr] = { sensorId: 'push-button', sensorVariable: 'isButtonPressed' };
          pinToSensor[normalizedNum] = { sensorId: 'push-button', sensorVariable: 'isButtonPressed' };
        } else if (compId === 'potentiometer') {
          sensorMap[pinStr] = { sensorId: 'potentiometer', sensorVariable: 'potentiometerVal' };
          pinToSensor[normalizedNum] = { sensorId: 'potentiometer', sensorVariable: 'potentiometerVal' };
        }
      }
    });
  }

  // 0. Detect Servo, LCD, and other object instances
  const servoObjRegex = /\bServo\s+([a-zA-Z0-9_]+)/g;
  let sMatch;
  while ((sMatch = servoObjRegex.exec(code)) !== null) {
    servoObjects.add(sMatch[1]);
    servoObjects.add(sMatch[1].toLowerCase());
  }

  // 1. Scan Pin Declarations (const int, int, #define, byte, constexpr, uint8_t)
  // Supports comma-separated: int red = 13, green = 12; as well as #define PIN 8
  const defineRegex = /#define\s+([a-zA-Z0-9_]+)\s+([0-9A-Za-z_]+)/gi;
  let dMatch;
  while ((dMatch = defineRegex.exec(code)) !== null) {
    const varName = dMatch[1];
    const valStr = dMatch[2];
    registerPinMapping(varName, valStr);
  }

  const typedPinRegex = /(?:const\s+)?(?:int|byte|uint8_t|constexpr\s+int)\s+([^;]+);/gi;
  let tMatch;
  while ((tMatch = typedPinRegex.exec(code)) !== null) {
    const declarations = tMatch[1].split(',');
    for (const decl of declarations) {
      const parts = decl.split('=');
      if (parts.length === 2) {
        const varName = parts[0].trim().replace(/^(const\s+|int\s+|byte\s+|uint8_t\s+)/, '');
        const valStr = parts[1].trim();
        registerPinMapping(varName, valStr);
      }
    }
  }

  function registerPinMapping(varName: string, valStr: string) {
    const lowerVar = varName.toLowerCase();
    let pinNum = parseInt(valStr.replace(/[^0-9]/g, ''), 10);
    if (valStr.toUpperCase().startsWith('A')) {
      const aNum = parseInt(valStr.slice(1), 10);
      if (!isNaN(aNum)) pinNum = 14 + aNum; // A0 is 14 on Uno
    }
    if (valStr === 'LED_BUILTIN') {
      pinNum = 13;
    }
    // Plain numeric constants double as values: `const int ANGLE = 90; servo.write(ANGLE);`
    if (/^-?\d+(?:\.\d+)?$/.test(valStr.trim())) {
      numericVariables[varName] = parseFloat(valStr);
    }

    // Actuators
    let actuatorType = '';
    if (lowerVar.includes('buzzer') || lowerVar.includes('sound') || lowerVar.includes('piezo') || lowerVar.includes('horn')) {
      actuatorType = 'buzzer';
    } else if (lowerVar.includes('led')) {
      if (lowerVar.includes('red') || lowerVar.endsWith('1') || lowerVar.includes('_1')) actuatorType = 'led-red';
      else if (lowerVar.includes('green') || lowerVar.endsWith('2') || lowerVar.includes('_2')) actuatorType = 'led-green';
      else if (lowerVar.includes('blue') || lowerVar.endsWith('3') || lowerVar.includes('_3')) actuatorType = 'led-blue';
      else if (lowerVar.includes('yellow')) actuatorType = 'led-yellow';
      else if (lowerVar.includes('white')) actuatorType = 'led-white';
      else if (lowerVar.includes('orange')) actuatorType = 'led-orange';
      else actuatorType = 'led';
    } else if (lowerVar.includes('servo')) {
      actuatorType = 'servo-motor';
    } else if (lowerVar.includes('relay')) {
      actuatorType = 'relay';
    } else if (lowerVar.includes('pump')) {
      actuatorType = 'pump-motor';
    } else if (lowerVar.includes('laser')) {
      actuatorType = 'laser';
    } else if (lowerVar.includes('vibrat') || lowerVar.includes('haptic')) {
      actuatorType = 'vibrator';
    } else if (lowerVar.includes('motor') || lowerVar.includes('fan') || lowerVar.includes('ena') || lowerVar.includes('in1') || lowerVar.includes('in2')) {
      actuatorType = 'dc-motor';
    } else if (lowerVar.includes('speaker')) {
      actuatorType = 'speaker';
    }

    if (actuatorType) {
      actuatorMap[varName] = actuatorType;
      actuatorMap[lowerVar] = actuatorType;
      if (!isNaN(pinNum)) pinToActuator[pinNum] = actuatorType;
    }

    // Sensors
    let sensorInfo: { sensorId: string; sensorVariable: string } | null = null;
    if (lowerVar.includes('trig') || lowerVar.includes('echo') || lowerVar.includes('sonar')) {
      sensorInfo = { sensorId: 'ultrasonic', sensorVariable: 'distanceCm' };
    } else if (lowerVar.includes('dht') || lowerVar.includes('temp') || lowerVar.includes('ds18b20') || lowerVar.includes('onewire')) {
      sensorInfo = { sensorId: lowerVar.includes('dht') ? 'dht11' : 'ds18b20', sensorVariable: 'tempC' };
    } else if (lowerVar.includes('ldr') || lowerVar.includes('light') || lowerVar.includes('photo')) {
      sensorInfo = { sensorId: 'ldr', sensorVariable: 'lightLevel' };
    } else if (lowerVar.includes('btn') || lowerVar.includes('button') || lowerVar.includes('switch') || lowerVar.includes('sw')) {
      sensorInfo = { sensorId: 'push-button', sensorVariable: 'isButtonPressed' };
    } else if (lowerVar.includes('pir') || lowerVar.includes('motion')) {
      sensorInfo = { sensorId: 'pir-sensor', sensorVariable: 'isMotionDetected' };
    } else if (lowerVar.includes('soil') || lowerVar.includes('moisture')) {
      sensorInfo = { sensorId: 'soil-moisture', sensorVariable: 'soilMoisture' };
    } else if (lowerVar.includes('gas') || lowerVar.includes('smoke') || lowerVar.includes('mq2')) {
      sensorInfo = { sensorId: 'gas-sensor', sensorVariable: 'gasPpm' };
    } else if (lowerVar.includes('water') || lowerVar.includes('depth')) {
      sensorInfo = { sensorId: 'water-level', sensorVariable: 'waterLevelPercent' };
    } else if (lowerVar.includes('pot') || lowerVar.includes('knob') || lowerVar.includes('dial')) {
      sensorInfo = { sensorId: 'potentiometer', sensorVariable: 'potentiometerVal' };
    } else if (lowerVar.includes('ir') || lowerVar.includes('obstacle')) {
      sensorInfo = { sensorId: 'ir-sensor', sensorVariable: 'irObstacle' };
    }

    if (sensorInfo) {
      sensorMap[varName] = sensorInfo;
      sensorMap[lowerVar] = sensorInfo;
      if (!isNaN(pinNum)) pinToSensor[pinNum] = sensorInfo;
    }
  }

  // 2. Scan pinMode calls for INPUT_PULLUP
  const pullupRegex = /pinMode\s*\(\s*([a-zA-Z0-9_]+)\s*,\s*INPUT_PULLUP\s*\)/gi;
  let pMatch;
  while ((pMatch = pullupRegex.exec(code)) !== null) {
    const pVar = pMatch[1];
    pullupVars.add(pVar);
    pullupVars.add(pVar.toLowerCase());
    const pNum = parseInt(pVar, 10);
    if (!isNaN(pNum)) pullupPins.add(pNum);
    else {
      const numMatch = code.match(new RegExp(`(?:const\\s+int|int|#define)\\s+${pVar}\\s*(?:=|\\s)\\s*(\\d+)`, 'i'));
      if (numMatch) pullupPins.add(parseInt(numMatch[1], 10));
    }
  }

  // 3. Scan Variable Data Flow Assignments (e.g. float temp = dht.readTemperature(); int dist = pulseIn(...);)
  const assignRegex = /(?:float|int|long|double|auto|bool|uint16_t|int16_t)?\s*([a-zA-Z0-9_]+)\s*=\s*([^;]+);/gi;
  let aMatch;
  while ((aMatch = assignRegex.exec(code)) !== null) {
    const varName = aMatch[1].trim();
    const expr = aMatch[2].trim().toLowerCase();
    const lowerVar = varName.toLowerCase();

    // Record map() expressions for continuous transfers
    if (expr.includes('map(')) {
      variableExpressions[varName] = aMatch[2].trim();
    }

    // Record plain numeric / arithmetic initializers so servo.write(angle),
    // analogWrite(pin, speed) and digitalWrite(pin, ledState) can resolve the
    // variable. First assignment wins: it is the declaration/initializer
    // (e.g. `int angle = 90;`, `for (int angle = 15; ...)`); branch-local
    // reassignments are handled where the action is parsed. Comparisons,
    // ternaries and sensor reads are not numeric initializers.
    const rawExpr = aMatch[2].trim();
    if (!(varName in numericVariables)) {
      if (/^-?\d+(?:\.\d+)?$/.test(rawExpr)) {
        numericVariables[varName] = parseFloat(rawExpr);
        variableExpressions[varName] = rawExpr;
      } else if (/^(HIGH|true)$/i.test(rawExpr)) {
        numericVariables[varName] = 1;
        variableExpressions[varName] = '1';
      } else if (/^(LOW|false)$/i.test(rawExpr)) {
        numericVariables[varName] = 0;
        variableExpressions[varName] = '0';
      } else if (
        /^[A-Za-z0-9_.\s()+\-*/%]+$/.test(rawExpr) &&
        !/^(?:analogRead|digitalRead|pulseIn)\b/i.test(rawExpr) &&
        !(varName in variableExpressions)
      ) {
        // e.g. `int target = baseAngle + 10;` or `int target = constrain(x, 0, 180);`
        variableExpressions[varName] = rawExpr;
      }
    }

    // Ultrasonic
    if (
      expr.includes('pulsein') || expr.includes('ping') || expr.includes('duration') || 
      expr.includes('readdistance') || expr.includes('getdistance') || expr.includes('readultrasonic') ||
      lowerVar.includes('dist') || lowerVar === 'd' || lowerVar.includes('distance') || lowerVar.includes('range')
    ) {
      variableBindings[varName] = { sensorId: 'ultrasonic', sensorVariable: 'distanceCm' };
    }
    // DHT Temperature / DS18B20
    else if (
      expr.includes('readtemperature') || expr.includes('gettemp') || expr.includes('dhttemp') || 
      (lowerVar.includes('temp') && !lowerVar.includes('humidity')) || lowerVar === 't'
    ) {
      variableBindings[varName] = { sensorId: expr.includes('dht') ? 'dht11' : 'ds18b20', sensorVariable: 'tempC' };
    }
    // DHT Humidity
    else if (
      expr.includes('readhumidity') || lowerVar.includes('humidity') || lowerVar.includes('hum') || lowerVar === 'h'
    ) {
      variableBindings[varName] = { sensorId: 'dht11', sensorVariable: 'humidity' };
    }
    // Analog Reads
    else if (expr.includes('analogread')) {
      const readPinMatch = expr.match(/analogread\s*\(\s*([a-zA-Z0-9_]+)\s*\)/i);
      const readPin = readPinMatch ? readPinMatch[1] : '';
      const mapped = sensorMap[readPin] || sensorMap[readPin.toLowerCase()];
      if (mapped) {
        variableBindings[varName] = mapped;
      } else if (lowerVar.includes('light') || lowerVar.includes('ldr') || lowerVar.includes('photo')) {
        variableBindings[varName] = { sensorId: 'ldr', sensorVariable: 'lightLevel' };
      } else if (lowerVar.includes('pot') || lowerVar.includes('knob') || lowerVar.includes('dial')) {
        variableBindings[varName] = { sensorId: 'potentiometer', sensorVariable: 'potentiometerVal' };
      } else if (lowerVar.includes('soil')) {
        variableBindings[varName] = { sensorId: 'soil-moisture', sensorVariable: 'soilMoisture' };
      } else if (lowerVar.includes('gas') || lowerVar.includes('mq2')) {
        variableBindings[varName] = { sensorId: 'gas-sensor', sensorVariable: 'gasPpm' };
      } else if (lowerVar.includes('water')) {
        variableBindings[varName] = { sensorId: 'water-level', sensorVariable: 'waterLevelPercent' };
      } else {
        variableBindings[varName] = { sensorId: 'potentiometer', sensorVariable: 'potentiometerVal' };
      }
    }
    // Digital Reads
    else if (expr.includes('digitalread')) {
      const readPinMatch = expr.match(/digitalread\s*\(\s*([a-zA-Z0-9_]+)\s*\)/i);
      const readPin = readPinMatch ? readPinMatch[1] : '';
      const mapped = sensorMap[readPin] || sensorMap[readPin.toLowerCase()];
      if (mapped) {
        variableBindings[varName] = mapped;
      } else if (lowerVar.includes('pir') || lowerVar.includes('motion')) {
        variableBindings[varName] = { sensorId: 'pir-sensor', sensorVariable: 'isMotionDetected' };
      } else if (lowerVar.includes('ir') || lowerVar.includes('obstacle')) {
        variableBindings[varName] = { sensorId: 'ir-sensor', sensorVariable: 'irObstacle' };
      } else {
        variableBindings[varName] = { sensorId: 'push-button', sensorVariable: 'isButtonPressed' };
      }

      // Propagate pullup status if read pin is pullup
      if (pullupVars.has(readPin) || pullupVars.has(readPin.toLowerCase())) {
        pullupVars.add(varName);
        pullupVars.add(lowerVar);
      }
    }
  }

  // Pre-seed common default variable names
  if (!variableBindings['distance']) variableBindings['distance'] = { sensorId: 'ultrasonic', sensorVariable: 'distanceCm' };
  if (!variableBindings['dist']) variableBindings['dist'] = { sensorId: 'ultrasonic', sensorVariable: 'distanceCm' };
  if (!variableBindings['temperature']) variableBindings['temperature'] = { sensorId: 'ds18b20', sensorVariable: 'tempC' };
  if (!variableBindings['temp']) variableBindings['temp'] = { sensorId: 'ds18b20', sensorVariable: 'tempC' };
  if (!variableBindings['light']) variableBindings['light'] = { sensorId: 'ldr', sensorVariable: 'lightLevel' };
  if (!variableBindings['lightLevel']) variableBindings['lightLevel'] = { sensorId: 'ldr', sensorVariable: 'lightLevel' };
  if (!variableBindings['ldrValue']) variableBindings['ldrValue'] = { sensorId: 'ldr', sensorVariable: 'lightLevel' };
  if (!variableBindings['soilMoisture']) variableBindings['soilMoisture'] = { sensorId: 'soil-moisture', sensorVariable: 'soilMoisture' };
  if (!variableBindings['gasPpm']) variableBindings['gasPpm'] = { sensorId: 'gas-sensor', sensorVariable: 'gasPpm' };
  if (!variableBindings['potVal']) variableBindings['potVal'] = { sensorId: 'potentiometer', sensorVariable: 'potentiometerVal' };
  if (!variableBindings['buttonState']) variableBindings['buttonState'] = { sensorId: 'push-button', sensorVariable: 'isButtonPressed' };
  if (!variableBindings['btnState']) variableBindings['btnState'] = { sensorId: 'push-button', sensorVariable: 'isButtonPressed' };

  return {
    actuatorMap,
    pinToActuator,
    sensorMap,
    pinToSensor,
    variableBindings,
    variableExpressions,
    numericVariables,
    servoObjects,
    pullupPins,
    pullupVars,
    lcdMessages
  };
}

/**
 * Parse actions inside any code block (delimited by semicolons or newlines)
 */
function parseActionsFromBlock(block: string, symbols: SymbolResolution): ExtractedStatement[] {
  const actions: ExtractedStatement[] = [];
  // Split on ';' and '\n' to catch multi-statement single lines
  const statements = block.split(/[;\n]/).map(s => s.trim()).filter(Boolean);
  // Assignments seen earlier in this same block, so `angle = 90; servo.write(angle);`
  // (and the `for (int angle = 15; ...)` sweep header) resolve at the write.
  const localAssignments: Record<string, string> = {};
  const resolveArg = (arg: string): string => {
    const trimmed = arg.trim();
    if (/^[A-Za-z_][A-Za-z0-9_]*$/.test(trimmed) && localAssignments[trimmed]) {
      return localAssignments[trimmed];
    }
    return trimmed;
  };

  for (const stmt of statements) {
    if (stmt.startsWith('//') || stmt.startsWith('/*')) continue;
    const lower = stmt.toLowerCase();

    const assignMatch = stmt.match(/^(?:for\s*\(\s*)?(?:const\s+)?(?:int|float|long|double|bool|byte|auto|uint8_t|uint16_t)?\s*([A-Za-z_][A-Za-z0-9_]*)\s*=(?!=)\s*(.+)$/);
    if (assignMatch && !/digitalWrite|analogWrite|\.write\s*\(|tone\s*\(/i.test(assignMatch[2])) {
      const assignedExpr = assignMatch[2].trim().replace(/\)\s*\{?\s*$/, '');
      if (/^[A-Za-z0-9_.\s()+\-*/%]+$/.test(assignedExpr) || /^(HIGH|LOW|true|false)$/i.test(assignedExpr)) {
        localAssignments[assignMatch[1]] = assignedExpr;
      }
    }

    // 1. digitalWrite(pin, HIGH/LOW/stateVariable/(cond ? HIGH : LOW))
    const dwCall = extractCallArgs(stmt, /\bdigitalWrite\s*\(/i);
    if (dwCall && dwCall.args.length >= 2) {
      const pinOrVar = dwCall.args[0].trim();
      const stateArg = resolveArg(dwCall.args[1]);
      const stateStr = stateArg.toUpperCase();
      const isLiteralState = ['HIGH', 'LOW', '1', '0', 'TRUE', 'FALSE'].includes(stateStr);
      const isHigh = stateStr === 'HIGH' || stateStr === '1' || stateStr === 'TRUE';
      const pinNum = parseInt(pinOrVar, 10);

      let target = symbols.actuatorMap[pinOrVar] || symbols.actuatorMap[pinOrVar.toLowerCase()];
      if (!target && !isNaN(pinNum)) {
        target = symbols.pinToActuator[pinNum];
      }
      if (!target) {
        const lowerPin = pinOrVar.toLowerCase();
        if (lowerPin.includes('led')) {
          if (lowerPin.includes('red') || lowerPin.endsWith('1')) target = 'led-red';
          else if (lowerPin.includes('green') || lowerPin.endsWith('2')) target = 'led-green';
          else if (lowerPin.includes('blue') || lowerPin.endsWith('3')) target = 'led-blue';
          else if (lowerPin.includes('yellow')) target = 'led-yellow';
          else target = 'led';
        } else if (lowerPin.includes('buzzer') || lowerPin.includes('sound')) target = 'buzzer';
        else if (lowerPin.includes('relay')) target = 'relay';
        else if (lowerPin.includes('pump')) target = 'pump-motor';
        else if (lowerPin.includes('laser')) target = 'laser';
        else if (lowerPin.includes('vibrat')) target = 'vibrator';
        else if (lowerPin.includes('motor')) target = 'dc-motor';
      }

      if (target) {
        actions.push({
          targetActuator: target,
          action: isHigh ? 'HIGH' : 'LOW',
          // Variable/ternary state: evaluated against live sensors at apply time.
          expression: isLiteralState ? undefined : stateArg,
          codeLine: stmt
        });
      }
    }

    // 2. tone(pin, freq) or tone(pin, freq, duration)
    const toneCall = extractCallArgs(stmt, /\btone\s*\(/i);
    if (toneCall && !lower.includes('notone(')) {
      const freqArg = toneCall.args[1] ? resolveArg(toneCall.args[1]) : '1000';
      const freq = (/^-?\d+(?:\.\d+)?$/.test(freqArg) ? parseFloat(freqArg) : symbols.numericVariables[freqArg]) || 1000;
      actions.push({
        targetActuator: 'buzzer',
        action: 'TONE',
        value: freq,
        codeLine: stmt
      });
    }

    // 3. noTone(pin)
    if (lower.includes('notone(')) {
      actions.push({
        targetActuator: 'buzzer',
        action: 'NO_TONE',
        codeLine: stmt
      });
    }

    // 4. servo.write(...) - supports numbers, variables, map(...)/constrain(...)
    // and custom Servo names. Balanced parens: write(constrain(angle, 0, 180)).
    const servoMatch = stmt.match(/([a-zA-Z_][a-zA-Z0-9_]*)\.write\s*\(/i);
    if (servoMatch) {
      const objName = servoMatch[1];
      const servoCall = extractCallArgs(stmt, /[a-zA-Z_][a-zA-Z0-9_]*\.write\s*\(/i);
      const rawArg = resolveArg(servoCall?.args[0] || '');
      const isServo = symbols.servoObjects.has(objName) || symbols.servoObjects.has(objName.toLowerCase()) || objName.toLowerCase().includes('servo');

      if (isServo && rawArg) {
        const numAngle = /^-?\d+(?:\.\d+)?$/.test(rawArg) ? parseFloat(rawArg) : NaN;
        if (!isNaN(numAngle)) {
          actions.push({
            targetActuator: 'servo-motor',
            action: 'WRITE_ANGLE',
            value: numAngle,
            codeLine: stmt
          });
        } else {
          actions.push({
            targetActuator: 'servo-motor',
            action: 'WRITE_ANGLE',
            expression: rawArg,
            codeLine: stmt
          });
        }
      }
    }

    // 5. analogWrite(pin, pwm) - supports numbers, map(...)/constrain(...), variables
    const awCall = extractCallArgs(stmt, /\banalogWrite\s*\(/i);
    if (awCall && awCall.args.length >= 2) {
      const pinOrVar = awCall.args[0].trim();
      const rawVal = resolveArg(awCall.args[1]);
      const pwm = /^-?\d+(?:\.\d+)?$/.test(rawVal) ? parseFloat(rawVal) : NaN;
      let target = symbols.actuatorMap[pinOrVar] || symbols.actuatorMap[pinOrVar.toLowerCase()];
      if (!target && !isNaN(parseInt(pinOrVar, 10))) target = symbols.pinToActuator[parseInt(pinOrVar, 10)];
      if (!target) target = 'dc-motor';

      if (!isNaN(pwm)) {
        actions.push({
          targetActuator: target,
          action: 'PWM',
          value: pwm,
          codeLine: stmt
        });
      } else {
        actions.push({
          targetActuator: target,
          action: 'PWM',
          expression: rawVal,
          codeLine: stmt
        });
      }
    }

    // 6. Stepper motor step: stepper.step(steps)
    const stepperMatch = stmt.match(/(?:[a-zA-Z0-9_]+)?stepper(?:[a-zA-Z0-9_]+)?\.step\s*\(\s*([^)]+)\s*\)/i);
    if (stepperMatch) {
      const steps = parseInt(stepperMatch[1], 10) || 100;
      actions.push({
        targetActuator: 'stepper-motor',
        action: 'CUSTOM',
        value: steps,
        codeLine: stmt
      });
    }
  }

  return actions;
}

/**
 * Robust parsing of complete if / else if / else conditional chains
 * Supports both block braces `{ ... }` and single-statement brace-less blocks
 */
function parseConditionalChains(code: string, symbols: SymbolResolution): ParsedConditionalChain[] {
  const chains: ParsedConditionalChain[] = [];
  let chainIndex = 0;
  let idx = 0;

  while (idx < code.length) {
    // Search for next `if` statement. The condition may nest parentheses
    // (`if ((distanceCm > 0 && distanceCm < 20))`, `if (readDistance() < 20)`),
    // so match the closing paren by balance, not by `[^)]+` — the old regex
    // truncated the condition and dropped every action after the first ';'
    // in the block (e.g. servo.write(90) after digitalWrite(...)).
    const ifRegex = /\bif\s*\(/g;
    ifRegex.lastIndex = idx;
    const ifMatch = ifRegex.exec(code);
    if (!ifMatch) break;

    const condOpen = code.indexOf('(', ifMatch.index);
    const condClose = findMatchingParen(code, condOpen);
    if (condClose === -1) break;
    const rawCond = code.slice(condOpen + 1, condClose).trim();
    let afterIfIndex = condClose + 1;
    while (afterIfIndex < code.length && /\s/.test(code[afterIfIndex])) afterIfIndex++;
    let thenBody = '';
    let endOfThen = -1;

    // Check if body starts with '{'
    if (code[afterIfIndex] === '{') {
      const openBrace = afterIfIndex;
      const closeBrace = findMatchingBrace(code, openBrace);
      if (closeBrace === -1) {
        idx = openBrace + 1;
        continue;
      }
      thenBody = code.slice(openBrace + 1, closeBrace);
      endOfThen = closeBrace + 1;
    } else {
      // Single statement up to ';'
      const semicolon = code.indexOf(';', afterIfIndex);
      if (semicolon === -1) {
        idx = afterIfIndex;
        continue;
      }
      thenBody = code.slice(afterIfIndex, semicolon + 1);
      endOfThen = semicolon + 1;
    }

    const branches: ParsedConditionalBranch[] = [
      {
        rawCondition: rawCond,
        actions: parseActionsFromBlock(thenBody, symbols),
        matchedCodeLine: `if (${rawCond})`
      }
    ];

    let currentCursor = endOfThen;
    let elseBranch: ParsedConditionalChain['elseBranch'] | undefined = undefined;

    // Follow the chain: look for `else if` or `else`
    while (currentCursor < code.length) {
      const rest = code.slice(currentCursor);
      const elseIfMatch = rest.match(/^\s*else\s+if\s*\(/);
      if (elseIfMatch) {
        const condOpen = currentCursor + elseIfMatch[0].length - 1;
        const condClose = findMatchingParen(code, condOpen);
        if (condClose === -1) break;
        const elseIfCond = code.slice(condOpen + 1, condClose).trim();
        let afterElseIfIndex = condClose + 1;
        while (afterElseIfIndex < code.length && /\s/.test(code[afterElseIfIndex])) afterElseIfIndex++;
        let elseIfBody = '';
        let nextClose = -1;

        if (code[afterElseIfIndex] === '{') {
          const nextOpen = afterElseIfIndex;
          nextClose = findMatchingBrace(code, nextOpen);
          if (nextClose === -1) break;
          elseIfBody = code.slice(nextOpen + 1, nextClose);
          currentCursor = nextClose + 1;
        } else {
          const semicolon = code.indexOf(';', afterElseIfIndex);
          if (semicolon === -1) break;
          elseIfBody = code.slice(afterElseIfIndex, semicolon + 1);
          currentCursor = semicolon + 1;
        }

        branches.push({
          rawCondition: elseIfCond,
          actions: parseActionsFromBlock(elseIfBody, symbols),
          matchedCodeLine: `else if (${elseIfCond})`
        });
        continue;
      }

      const elseMatch = rest.match(/^\s*else\s*/);
      if (elseMatch) {
        const afterElseIndex = currentCursor + elseMatch[0].length;
        let elseBody = '';

        if (code[afterElseIndex] === '{') {
          const elseOpenBrace = afterElseIndex;
          const elseCloseBrace = findMatchingBrace(code, elseOpenBrace);
          if (elseCloseBrace !== -1) {
            elseBody = code.slice(elseOpenBrace + 1, elseCloseBrace);
            currentCursor = elseCloseBrace + 1;
          }
        } else {
          const semicolon = code.indexOf(';', afterElseIndex);
          if (semicolon !== -1) {
            elseBody = code.slice(afterElseIndex, semicolon + 1);
            currentCursor = semicolon + 1;
          }
        }

        if (elseBody) {
          elseBranch = {
            actions: parseActionsFromBlock(elseBody, symbols),
            matchedCodeLine: `else { /* Fallback */ }`
          };
        }
        break;
      }

      // No more else/else-if attached to this chain
      break;
    }

    chains.push({
      id: `chain-${chainIndex++}`,
      branches,
      elseBranch
    });

    idx = currentCursor;
  }

  return chains;
}

/**
 * Scan unconditional actions in loop() that execute continuously (e.g. continuous servo mapping or baseline writes)
 */
function parseUnconditionalLoopActions(code: string, symbols: SymbolResolution): ExtractedStatement[] {
  const loopMatch = code.match(/void\s+loop\s*\(\s*\)\s*\{/i);
  if (!loopMatch || loopMatch.index === undefined) return [];

  const openBrace = loopMatch.index + loopMatch[0].length - 1;
  const closeBrace = findMatchingBrace(code, openBrace);
  if (closeBrace === -1) return [];

  const loopBody = code.slice(openBrace + 1, closeBrace);
  // Strip out all `if (...) { ... } else if (...) { ... } else { ... }` chains
  // to isolate top-level loop statements. Balanced parens/braces are required:
  // with nested-paren conditions the old regex failed to strip the chain, so
  // BOTH branches leaked in as unconditional actions and the else branch
  // (servo.write(0) / digitalWrite LOW) overwrote the then branch.
  let cleanBody = loopBody;
  for (;;) {
    const ifMatch = /\bif\s*\(/.exec(cleanBody);
    if (!ifMatch) break;
    const condOpen = cleanBody.indexOf('(', ifMatch.index);
    const condClose = findMatchingParen(cleanBody, condOpen);
    if (condClose === -1) break;

    // End of one branch body starting after `)` or after `else`.
    const branchEnd = (from: number): number => {
      let i = from;
      while (i < cleanBody.length && /\s/.test(cleanBody[i])) i++;
      if (cleanBody[i] === '{') {
        const cb = findMatchingBrace(cleanBody, i);
        return cb === -1 ? cleanBody.length : cb + 1;
      }
      const semicolon = cleanBody.indexOf(';', i);
      return semicolon === -1 ? cleanBody.length : semicolon + 1;
    };

    let endPos = branchEnd(condClose + 1);
    // Follow attached else-if / else branches.
    for (;;) {
      const rest = cleanBody.slice(endPos);
      const elseIfM = rest.match(/^\s*else\s+if\s*\(/);
      if (elseIfM) {
        const eCondOpen = endPos + elseIfM[0].length - 1;
        const eCondClose = findMatchingParen(cleanBody, eCondOpen);
        if (eCondClose === -1) { endPos = cleanBody.length; break; }
        endPos = branchEnd(eCondClose + 1);
        continue;
      }
      const elseM = rest.match(/^\s*else\b/);
      if (elseM) {
        endPos = branchEnd(endPos + elseM[0].length);
      }
      break;
    }
    cleanBody = cleanBody.slice(0, ifMatch.index) + cleanBody.slice(endPos);
  }

  return parseActionsFromBlock(cleanBody, symbols);
}

/**
 * Evaluate a numeric Arduino expression against current sensor values:
 * literals, variables (`servo.write(angle)` where `int angle = 90;`),
 * arithmetic, map()/constrain()/abs()/min()/max(), analogRead/digitalRead,
 * ultrasonic helpers and ternaries (`cond ? HIGH : LOW`).
 */
function evaluateNumericExpression(
  expr: string,
  sensors: SensorStateValues,
  symbols: SymbolResolution,
  depth: number = 0
): number {
  if (!expr || !expr.trim() || depth > 8) return 0;
  let targetExpr = expr.trim();

  // Strip one pair of wrapping parentheses when they span the whole expression.
  if (targetExpr.startsWith('(') && findMatchingParen(targetExpr, 0) === targetExpr.length - 1) {
    targetExpr = targetExpr.slice(1, -1).trim();
  }

  // Ternary: (distanceCm < 20 ? HIGH : LOW)
  {
    let parenDepth = 0;
    for (let i = 0; i < targetExpr.length; i++) {
      const char = targetExpr[i];
      if (char === '(') parenDepth++;
      else if (char === ')') parenDepth--;
      else if (char === '?' && parenDepth === 0) {
        const rest = targetExpr.slice(i + 1);
        const colon = rest.lastIndexOf(':');
        if (colon !== -1) {
          const cond = targetExpr.slice(0, i);
          return evaluateConditionString(cond, sensors, symbols)
            ? evaluateNumericExpression(rest.slice(0, colon), sensors, symbols, depth + 1)
            : evaluateNumericExpression(rest.slice(colon + 1), sensors, symbols, depth + 1);
        }
      }
    }
  }

  if (/^-?\d+(?:\.\d+)?$/.test(targetExpr)) return parseFloat(targetExpr);
  if (/^(HIGH|true)$/i.test(targetExpr)) return 1;
  if (/^(LOW|false)$/i.test(targetExpr)) return 0;

  // Whole-expression function calls with balanced arguments.
  const callMatch = targetExpr.match(/^(map|constrain|abs|min|max)\s*\(/i);
  if (callMatch) {
    const openParen = targetExpr.indexOf('(');
    if (findMatchingParen(targetExpr, openParen) === targetExpr.length - 1) {
      const args = splitTopLevelArgs(targetExpr.slice(openParen + 1, -1))
        .map(arg => evaluateNumericExpression(arg, sensors, symbols, depth + 1));
      const fn = callMatch[1].toLowerCase();
      if (fn === 'abs') return Math.abs(args[0] ?? 0);
      if (fn === 'min') return Math.min(...args);
      if (fn === 'max') return Math.max(...args);
      if (fn === 'constrain') {
        const [value = 0, lo = 0, hi = 0] = args;
        return Math.max(lo, Math.min(hi, value));
      }
      // map(value, inMin, inMax, outMin, outMax)
      const [inputVal = 0, inMin = 0, inMax = 0, outMin = 0, outMax = 0] = args;
      if (inMax === inMin) return outMin;
      const clamped = Math.max(Math.min(inputVal, Math.max(inMin, inMax)), Math.min(inMin, inMax));
      return Math.round(((clamped - inMin) * (outMax - outMin)) / (inMax - inMin) + outMin);
    }
  }

  const resolveIdentifier = (name: string): number => {
    if (/^(HIGH|true)$/i.test(name)) return 1;
    if (/^(LOW|false)$/i.test(name)) return 0;
    // Live sensor-bound variables (distanceCm, potVal, ...) read the bench.
    const binding = symbols.variableBindings[name];
    if (binding) {
      const live = (sensors as any)[binding.sensorVariable];
      if (typeof live === 'number') return live;
      if (typeof live === 'boolean') return live ? 1 : 0;
    }
    if (name in symbols.numericVariables) return symbols.numericVariables[name];
    if (symbols.variableExpressions[name]) {
      return evaluateNumericExpression(symbols.variableExpressions[name], sensors, symbols, depth + 1);
    }
    const lower = name.toLowerCase();
    if (lower.includes('light') || lower.includes('ldr')) return sensors.lightLevel;
    if (lower.includes('temp')) return sensors.tempC;
    if (lower.includes('dist')) return sensors.distanceCm;
    if (lower.includes('pot')) return sensors.potentiometerVal;
    return 0;
  };

  if (/^[A-Za-z_][A-Za-z0-9_]*$/.test(targetExpr)) {
    return resolveIdentifier(targetExpr);
  }

  // Arithmetic: substitute reads and identifiers, then evaluate the
  // remaining pure-numeric expression.
  let arithmetic = targetExpr
    .replace(/(?:readUltrasonicDistance|readDistance|getDistance|sonar\.ping_cm)\s*\([^)]*\)/gi, String(sensors.distanceCm))
    .replace(/analogRead\s*\(\s*([A-Za-z0-9_]+)\s*\)/gi, (_, pinOrVar: string) => {
      const mapped = symbols.sensorMap[pinOrVar] || symbols.sensorMap[pinOrVar.toLowerCase()];
      if (mapped) return String((sensors as any)[mapped.sensorVariable] ?? sensors.potentiometerVal);
      const lower = pinOrVar.toLowerCase();
      if (lower.includes('ldr') || lower.includes('light')) return String(sensors.lightLevel);
      if (lower.includes('soil')) return String(sensors.soilMoisture);
      if (lower.includes('gas')) return String(sensors.gasPpm);
      if (lower.includes('water')) return String(sensors.waterLevelPercent);
      return String(sensors.potentiometerVal);
    })
    .replace(/digitalRead\s*\([^)]*\)/gi, (sensors.isButtonPressed || sensors.isButtonLatched) ? '1' : '0')
    .replace(/\b[A-Za-z_][A-Za-z0-9_]*\b/g, (name) => `(${resolveIdentifier(name)})`);

  if (/^[0-9.+\-*/%()\s]+$/.test(arithmetic)) {
    try {
      // eslint-disable-next-line no-new-func
      const value = new Function(`return (${arithmetic});`)();
      return typeof value === 'number' && isFinite(value) ? value : 0;
    } catch {
      return 0;
    }
  }
  return 0;
}

function evaluateMapExpression(expr: string, sensors: SensorStateValues, symbols: SymbolResolution): number {
  return evaluateNumericExpression(expr, sensors, symbols);
}

/**
 * Evaluate a boolean condition from C++ code against live sensor values
 */
function evaluateConditionString(cond: string, sensors: SensorStateValues, symbols: SymbolResolution): boolean {
  if (!cond || !cond.trim()) return false;

  let expr = cond;

  // 0. Replace sensor helper functions: dht.readTemperature(), sonar.ping_cm(), readDistance()
  expr = expr.replace(/(?:dht|dht11|dht22)\.readTemperature\s*\([^)]*\)/gi, String(sensors.tempC));
  expr = expr.replace(/(?:dht|dht11|dht22)\.readHumidity\s*\([^)]*\)/gi, String(sensors.humidity));
  expr = expr.replace(/(?:sonar\.ping_cm|readDistance|getDistance|readUltrasonicDistance)\s*\([^)]*\)/gi, String(sensors.distanceCm));

  // 1. Replace digitalRead function calls with live values
  expr = expr.replace(/digitalRead\s*\(\s*([a-zA-Z0-9_]+)\s*\)/gi, (_, pinOrVar) => {
    const isExplicitPullup = symbols.pullupVars.has(pinOrVar) || symbols.pullupVars.has(pinOrVar.toLowerCase()) || symbols.pullupPins.has(parseInt(pinOrVar, 10));
    const lower = pinOrVar.toLowerCase();

    if (lower.includes('pir') || lower.includes('motion')) {
      return sensors.isMotionDetected ? '1' : '0';
    } else if (lower.includes('ir') || lower.includes('obstacle')) {
      return sensors.irObstacle ? '1' : '0';
    } else {
      // Push button: Detect active-low from condition context or explicit pullup
      const isContextActiveLow = isExplicitPullup || cond.includes('== LOW') || cond.includes('== 0') || cond.includes('!= HIGH') || cond.includes('!digitalRead');
      const isPressed = sensors.isButtonPressed || sensors.isButtonLatched;
      if (isContextActiveLow) {
        // Active-low: pressed = 0 (LOW), released = 1 (HIGH)
        return isPressed ? '0' : '1';
      } else {
        // Active-high: pressed = 1 (HIGH), released = 0 (LOW)
        return isPressed ? '1' : '0';
      }
    }
  });

  // 2. Replace analogRead function calls with live ADC values
  expr = expr.replace(/analogRead\s*\(\s*([a-zA-Z0-9_]+)\s*\)/gi, (_, pinOrVar) => {
    const lower = pinOrVar.toLowerCase();
    const mapped = symbols.sensorMap[pinOrVar] || symbols.sensorMap[lower];
    if (mapped) {
      return String((sensors as any)[mapped.sensorVariable] ?? sensors.potentiometerVal);
    }
    if (lower.includes('ldr') || lower.includes('light')) return String(sensors.lightLevel);
    if (lower.includes('soil')) return String(sensors.soilMoisture);
    if (lower.includes('gas')) return String(sensors.gasPpm);
    if (lower.includes('water')) return String(sensors.waterLevelPercent);
    return String(sensors.potentiometerVal);
  });

  // 3. Replace bound variable names with current sensor numeric values
  for (const [varName, binding] of Object.entries(symbols.variableBindings)) {
    const regex = new RegExp(`\\b${varName}\\b`, 'g');
    if (regex.test(expr)) {
      let sensorVal: any = (sensors as any)[binding.sensorVariable];
      if (binding.sensorId === 'push-button') {
        const isExplicitPullup = symbols.pullupVars.has(varName) || symbols.pullupVars.has(varName.toLowerCase());
        const isContextActiveLow = isExplicitPullup || cond.includes(`${varName} == LOW`) || cond.includes(`${varName} == 0`) || cond.includes(`!${varName}`);
        const isPressed = sensors.isButtonPressed || sensors.isButtonLatched;
        sensorVal = isContextActiveLow ? (isPressed ? 0 : 1) : (isPressed ? 1 : 0);
      } else if (binding.sensorId === 'pir-sensor') {
        sensorVal = sensors.isMotionDetected ? 1 : 0;
      } else if (binding.sensorId === 'ir-sensor') {
        sensorVal = sensors.irObstacle ? 1 : 0;
      }
      expr = expr.replace(regex, String(sensorVal ?? 0));
    }
  }

  // 3b. Replace plain numeric variables/constants (e.g. `distanceCm < THRESHOLD`)
  for (const [varName, value] of Object.entries(symbols.numericVariables)) {
    if (symbols.variableBindings[varName]) continue; // live sensor value already substituted
    expr = expr.replace(new RegExp(`\\b${varName}\\b`, 'g'), String(value));
  }

  // 4. Substitute Arduino Math, Logic & Constants
  expr = expr.replace(/\bHIGH\b/g, '1');
  expr = expr.replace(/\bLOW\b/g, '0');
  expr = expr.replace(/\btrue\b/gi, '1');
  expr = expr.replace(/\bfalse\b/gi, '0');
  expr = expr.replace(/\babs\s*\(/g, 'Math.abs(');
  expr = expr.replace(/\bmin\s*\(/g, 'Math.min(');
  expr = expr.replace(/\bmax\s*\(/g, 'Math.max(');
  expr = expr.replace(/\bmillis\s*\(\s*\)/g, '10000'); // Virtual monotonic timestamp

  // 5. Evaluate clean logical expression
  try {
    // eslint-disable-next-line no-new-func
    const fn = new Function(`return Boolean(${expr});`);
    return fn();
  } catch {
    // Regex fallback for simple operators (e.g. "25.0 > 30.0")
    const compMatch = expr.match(/([0-9.]+)\s*(<=|>=|==|!=|<|>)\s*([0-9.]+)/);
    if (compMatch) {
      const v1 = parseFloat(compMatch[1]);
      const op = compMatch[2];
      const v2 = parseFloat(compMatch[3]);
      if (op === '<') return v1 < v2;
      if (op === '<=') return v1 <= v2;
      if (op === '>') return v1 > v2;
      if (op === '>=') return v1 >= v2;
      if (op === '==') return Math.abs(v1 - v2) < 0.001;
      if (op === '!=') return Math.abs(v1 - v2) >= 0.001;
    }
    return false;
  }
}

/**
 * Public export: Parse rules from Arduino code (wraps full execution engine)
 */
export function extractRulesFromArduinoCode(code: string): ExtractedCodeRule[] {
  if (!code || !code.trim()) return [];

  const symbols = buildSymbolTable(code);
  const chains = parseConditionalChains(code, symbols);
  const legacyRules: ExtractedCodeRule[] = [];
  let ruleIdx = 0;

  chains.forEach(chain => {
    chain.branches.forEach(branch => {
      // Find primary sensor
      let sensorId = 'unknown';
      let sensorVariable = '';
      let sensorVarName = '';
      for (const [varName, binding] of Object.entries(symbols.variableBindings)) {
        if (new RegExp(`\\b${varName}\\b`, 'i').test(branch.rawCondition)) {
          sensorId = binding.sensorId;
          sensorVariable = binding.sensorVariable;
          sensorVarName = varName;
          break;
        }
      }

      // Threshold/operator come from the comparison against the sensor
      // variable itself — not the first number in the condition (the `> 0`
      // guard in `(distanceCm > 0 && distanceCm < 20)`) and never from an
      // action argument such as servo.write(90).
      let operator: ExtractedCodeRule['operator'] = branch.rawCondition.includes('<=') ? '<=' : branch.rawCondition.includes('>=') ? '>=' : branch.rawCondition.includes('==') ? '==' : branch.rawCondition.includes('!=') ? '!=' : branch.rawCondition.includes('<') ? '<' : '>';
      let threshold1 = parseFloat((branch.rawCondition.match(/[-+]?[0-9]*\.?[0-9]+/) || ['0'])[0]);
      if (sensorVarName) {
        const comparisons = [...branch.rawCondition.matchAll(
          new RegExp(`\\b${sensorVarName}\\b\\s*(<=|>=|==|!=|<|>)\\s*([-+]?[0-9]*\\.?[0-9]+|[A-Za-z_][A-Za-z0-9_]*)`, 'gi')
        )];
        // Prefer the bounding comparison over a `> 0` validity guard.
        const chosen = comparisons.find(c => !(c[1] === '>' && parseFloat(c[2]) === 0)) || comparisons[0];
        if (chosen) {
          operator = chosen[1] as ExtractedCodeRule['operator'];
          const parsed = parseFloat(chosen[2]);
          threshold1 = isNaN(parsed) ? (symbols.numericVariables[chosen[2]] ?? 0) : parsed;
        }
      }

      legacyRules.push({
        id: `rule-${ruleIdx++}`,
        sensorId,
        sensorVariable,
        operator,
        threshold1,
        matchedCodeLine: branch.matchedCodeLine,
        actions: branch.actions,
        elseActions: chain.elseBranch?.actions
      });
    });
  });

  return legacyRules;
}

/**
 * Execute the synchronized code logic against current sensor values.
 * Uses Variable Trace & Symbol Resolution Engine for complete execution fidelity.
 */
export function evaluateSynchronizedSimulation(
  sensors: SensorStateValues,
  codeRules: ExtractedCodeRule[],
  ruleConfig?: UnifiedRuleConfig,
  activeComponentIds: Set<string> = new Set(),
  ledCount: number = 3,
  ledColors: string[] = ['Red', 'Green', 'Blue'],
  rawCode?: string,
  customPins?: Record<string, string>
): CodeSyncResult {
  // 1. Initialize default actuator states (ALL OFF / IDLE)
  const ledActiveMap: Record<string, boolean> = {};
  for (let i = 0; i < ledCount; i++) {
    const color = ledColors[i] || 'Red';
    ledActiveMap[`led-${color.toLowerCase()}-${i}`] = false;
  }

  let buzzerActive = false;
  let buzzerFrequency = 880;
  let servoAngle = 0;
  let motorSpeed = 0;
  let motorDirection: 'FORWARD' | 'REVERSE' | 'STOP' = 'STOP';
  let stepperAngle = 0;
  let stepperActive = false;
  let relayEnergized = false;
  let pumpActive = false;
  let laserActive = false;
  let vibratorActive = false;
  let speakerActive = false;
  let speakerFrequency = 440;
  let dfPlayerPlaying = false;
  let dfPlayerTrack = 1;
  const customActuators: Record<string, boolean | number | string> = {};

  let activeRule: ExtractedCodeRule | null = null;
  let activeCodeSnippet: string | null = null;
  let matchedBranchDescription: string | undefined = undefined;
  const activeVariables: Record<string, string | number> = {};

  // Build full symbol and chain model directly from raw sketch source with customPins bindings
  const codeText = (rawCode && rawCode.trim().length > 0) 
    ? rawCode 
    : (codeRules.length > 0 ? codeRules.map(r => r.matchedCodeLine).join('\n') : '');
    
  const symbols = buildSymbolTable(codeText, customPins);
  const chains = parseConditionalChains(codeText, symbols);
  const unconditionalActions = parseUnconditionalLoopActions(codeText, symbols);

  // Helper to apply action list to live hardware state and synchronize with HAL
  const applyActions = (actions: ExtractedStatement[]) => {
    // digitalWrite state may be a variable/ternary expression, not just HIGH/LOW.
    const isHighFor = (act: ExtractedStatement): boolean => {
      if (act.expression && (act.action === 'HIGH' || act.action === 'LOW')) {
        return evaluateNumericExpression(act.expression, sensors, symbols) !== 0;
      }
      return act.action === 'HIGH';
    };
    actions.forEach(act => {
      // LEDs
      if (act.targetActuator.startsWith('led')) {
        if (!activeComponentIds.has('led')) return;
        const colorKey = act.targetActuator.replace('led-', '').toLowerCase();
        const isHigh = act.action === 'PWM'
          ? (act.expression ? evaluateNumericExpression(act.expression, sensors, symbols) : (act.value ?? 0)) > 0
          : isHighFor(act);
        const ledKeys = Object.keys(ledActiveMap);
        const matchingKeys = ledKeys.filter(key => act.targetActuator === 'led' || key.includes(colorKey));
        // A single bench LED is the project LED even when generated code names
        // a different colour (PIN_LED_GREEN vs a Blue template LED).
        const targetKeys = matchingKeys.length > 0 ? matchingKeys : (ledKeys.length === 1 ? ledKeys : []);
        targetKeys.forEach(key => {
          ledActiveMap[key] = isHigh;
        });

        // Sync to HAL Virtual Pin Table
        const customPinStr = customPins?.['led'] || 'D13';
        const customPinNum = parseInt(customPinStr.replace(/[^0-9]/g, ''), 10);
        HAL.setPinState(!isNaN(customPinNum) ? customPinNum : 13, isHigh);
      }
      // Buzzer
      else if (act.targetActuator === 'buzzer') {
        if (!activeComponentIds.has('buzzer')) return;
        buzzerActive = (act.action === 'TONE' || isHighFor(act));
        if (act.value) buzzerFrequency = act.value;

        // Sync to HAL
        const customPinStr = customPins?.['buzzer'] || 'D8';
        const customPinNum = parseInt(customPinStr.replace(/[^0-9]/g, ''), 10);
        if (!isNaN(customPinNum)) {
          if (buzzerActive) {
            HAL.setTone(customPinNum, buzzerFrequency);
          } else {
            HAL.clearTone(customPinNum);
          }
        }
      }
      // Servo Motor
      else if (act.targetActuator === 'servo-motor') {
        if (!activeComponentIds.has('servo-motor')) return;
        if (act.expression) {
          servoAngle = evaluateMapExpression(act.expression, sensors, symbols);
        } else if (act.value !== undefined) {
          servoAngle = act.value;
        } else {
          servoAngle = 90;
        }
        servoAngle = Math.max(0, Math.min(180, Math.round(servoAngle)));

        // Sync to HAL PWM
        const customPinStr = customPins?.['servo-motor'] || 'D6';
        const customPinNum = parseInt(customPinStr.replace(/[^0-9]/g, ''), 10);
        if (!isNaN(customPinNum)) {
          HAL.setAnalogValue(customPinNum, Math.round((servoAngle / 180) * 255));
        }
      }
      // Relay
      else if (act.targetActuator === 'relay') {
        if (!activeComponentIds.has('relay')) return;
        relayEnergized = isHighFor(act);
        const customPinStr = customPins?.['relay'] || 'D7';
        HAL.setPinState(customPinStr, relayEnergized);
      }
      // Pump
      else if (act.targetActuator === 'pump-motor') {
        if (!activeComponentIds.has('pump-motor')) return;
        pumpActive = isHighFor(act);
        const customPinStr = customPins?.['pump-motor'] || 'D5';
        HAL.setPinState(customPinStr, pumpActive);
      }
      // Laser
      else if (act.targetActuator === 'laser') {
        if (!activeComponentIds.has('laser')) return;
        laserActive = isHighFor(act);
        const customPinStr = customPins?.['laser'] || 'D7';
        HAL.setPinState(customPinStr, laserActive);
      }
      // Vibrator
      else if (act.targetActuator === 'vibrator') {
        if (!activeComponentIds.has('vibrator')) return;
        vibratorActive = isHighFor(act);
        const customPinStr = customPins?.['vibrator'] || 'D3';
        HAL.setPinState(customPinStr, vibratorActive);
      }
      // DC Motor
      else if (act.targetActuator === 'dc-motor') {
        if (!activeComponentIds.has('dc-motor')) return;
        if (act.expression) {
          motorSpeed = evaluateMapExpression(act.expression, sensors, symbols);
        } else if (act.value !== undefined) {
          motorSpeed = act.value;
        } else {
          motorSpeed = act.action === 'HIGH' ? 220 : 0;
        }
        motorSpeed = Math.max(0, Math.min(255, Math.round(motorSpeed)));
        motorDirection = motorSpeed > 0 ? 'FORWARD' : 'STOP';
        const customPinStr = customPins?.['dc-motor'] || 'D5';
        HAL.setAnalogValue(customPinStr, motorSpeed);
      }
      // Stepper
      else if (act.targetActuator === 'stepper-motor') {
        if (!activeComponentIds.has('stepper-motor')) return;
        stepperActive = true;
        stepperAngle = (stepperAngle + (act.value || 90)) % 360;
      }
    });
  };

  // 1. Run top-level unconditional statements in loop() (e.g. continuous servo write, baseline reads)
  if (unconditionalActions.length > 0) {
    applyActions(unconditionalActions);
  }

  // 2. Run parsed Conditional Chains (accurate if / else if / else execution)
  let anyChainMatched = false;
  const activeSnippets: string[] = [];

  for (const chain of chains) {
    let chainMatched = false;

    for (const branch of chain.branches) {
      const isMet = evaluateConditionString(branch.rawCondition, sensors, symbols);
      if (isMet) {
        applyActions(branch.actions);
        chainMatched = true;
        anyChainMatched = true;
        activeSnippets.push(branch.matchedCodeLine);
        matchedBranchDescription = branch.matchedCodeLine;
        break; // Stop evaluating remaining else-if branches in this chain
      }
    }

    // If no branch in this chain matched, run the else branch if present
    if (!chainMatched && chain.elseBranch) {
      applyActions(chain.elseBranch.actions);
    }
  }

  if (activeSnippets.length > 0) {
    activeCodeSnippet = activeSnippets.join(' & ');
  } else if (chains.length > 0 && chains.some(c => c.elseBranch)) {
    activeCodeSnippet = 'else { /* Normal / Standby */ }';
    matchedBranchDescription = 'else (fallback)';
  }

  // Record active variables for live UI inspection
  if (activeComponentIds.has('ultrasonic')) activeVariables['Distance'] = `${sensors.distanceCm} cm`;
  if (activeComponentIds.has('ds18b20') || activeComponentIds.has('dht11')) activeVariables['Temperature'] = `${sensors.tempC.toFixed(1)} °C`;
  if (activeComponentIds.has('dht11')) activeVariables['Humidity'] = `${sensors.humidity}%`;
  if (activeComponentIds.has('ldr')) activeVariables['Light (ADC)'] = sensors.lightLevel;
  if (activeComponentIds.has('push-button')) activeVariables['Button'] = (sensors.isButtonPressed || sensors.isButtonLatched) ? 'PRESSED' : 'RELEASED';
  if (activeComponentIds.has('potentiometer')) activeVariables['Potentiometer'] = sensors.potentiometerVal;
  if (activeComponentIds.has('soil-moisture')) activeVariables['Soil Moisture'] = `${sensors.soilMoisture}%`;
  if (activeComponentIds.has('gas-sensor')) activeVariables['Gas PPM'] = `${sensors.gasPpm} PPM`;

  // 3. Fallback: User Rule Configuration Engine Execution (if active and not already matched by C++ code)
  if (!anyChainMatched && ruleConfig?.actionMappings && ruleConfig.actionMappings.length > 0) {
    ruleConfig.actionMappings.filter(m => m.enabled).forEach(mapping => {
      let isMet = false;
      if (mapping.sensorId === 'ds18b20') isMet = evalNumeric(sensors.tempC, mapping.operator, mapping.threshold1, mapping.threshold2);
      else if (mapping.sensorId === 'dht11') isMet = evalNumeric(sensors.tempC, mapping.operator, mapping.threshold1, mapping.threshold2);
      else if (mapping.sensorId === 'ultrasonic') isMet = evalNumeric(sensors.distanceCm, mapping.operator, mapping.threshold1, mapping.threshold2);
      else if (mapping.sensorId === 'ldr') isMet = evalNumeric(sensors.lightLevel, mapping.operator, mapping.threshold1, mapping.threshold2);
      else if (mapping.sensorId === 'push-button') isMet = sensors.isButtonPressed || sensors.isButtonLatched;
      else if (mapping.sensorId === 'pir-sensor') isMet = sensors.isMotionDetected;
      else if (mapping.sensorId === 'soil-moisture') isMet = evalNumeric(sensors.soilMoisture, mapping.operator, mapping.threshold1, mapping.threshold2);
      else if (mapping.sensorId === 'gas-sensor') isMet = evalNumeric(sensors.gasPpm, mapping.operator, mapping.threshold1, mapping.threshold2);
      else if (mapping.sensorId === 'water-level') isMet = evalNumeric(sensors.waterLevelPercent, mapping.operator, mapping.threshold1, mapping.threshold2);

      const actions = isMet ? mapping.thenActions : (mapping.elseActions || []);
      if (isMet && !activeCodeSnippet) {
        activeCodeSnippet = `Rule: ${mapping.name} (${mapping.sensorId} ${mapping.operator} ${mapping.threshold1})`;
      }

      actions.forEach(act => {
        if (act.targetCompId.startsWith('led-') || act.targetCompId === 'led') {
          if (!activeComponentIds.has('led')) return;
          const colorKey = act.targetCompId.replace('led-', '').toLowerCase();
          Object.keys(ledActiveMap).forEach(key => {
            if (act.targetCompId === 'led' || key.includes(colorKey)) {
              ledActiveMap[key] = (act.actionType === 'ON');
            }
          });
        } else if (act.targetCompId === 'buzzer') {
          if (!activeComponentIds.has('buzzer')) return;
          buzzerActive = (act.actionType === 'ON' || act.actionType === 'TONE');
        } else if (act.targetCompId === 'servo-motor') {
          if (!activeComponentIds.has('servo-motor')) return;
          servoAngle = Number(act.paramValue) || 90;
        } else if (act.targetCompId === 'relay') {
          if (!activeComponentIds.has('relay')) return;
          relayEnergized = (act.actionType === 'ON');
        } else if (act.targetCompId === 'pump-motor') {
          if (!activeComponentIds.has('pump-motor')) return;
          pumpActive = (act.actionType === 'ON');
        } else if (act.targetCompId === 'laser') {
          if (!activeComponentIds.has('laser')) return;
          laserActive = (act.actionType === 'ON');
        } else if (act.targetCompId === 'vibrator') {
          if (!activeComponentIds.has('vibrator')) return;
          vibratorActive = (act.actionType === 'ON');
        }
      });
    });
  }

  // 4. Potentiometer Continuous Servo/Motor Mapping if no explicit servo command exists
  if (activeComponentIds.has('potentiometer') && activeComponentIds.has('servo-motor') && chains.length === 0 && unconditionalActions.length === 0) {
    servoAngle = Math.round((sensors.potentiometerVal / 1023) * 180);
  }
  if (activeComponentIds.has('potentiometer') && activeComponentIds.has('dc-motor') && chains.length === 0 && unconditionalActions.length === 0) {
    motorSpeed = Math.round((sensors.potentiometerVal / 1023) * 255);
    motorDirection = motorSpeed > 0 ? 'FORWARD' : 'STOP';
  }

  // 5. Generate LCD 16x2 Text: check for explicit lcd.print in user code
  let lcdLine1 = 'STEAM Lab Uno';
  let lcdLine2 = 'SYS: READY';
  let hasExplicitLcd = false;

  if (codeText.includes('lcd.print')) {
    let curRow = 0;
    const statements = codeText.split(';').map(s => s.trim());
    for (const stmt of statements) {
      const curMatch = stmt.match(/lcd\.setCursor\s*\(\s*[^,]+\s*,\s*([0-1])\s*\)/i);
      if (curMatch) {
        curRow = parseInt(curMatch[1], 10);
      }
      const pMatch = stmt.match(/lcd\.(?:print|println)\s*\(\s*(?:F\s*\(\s*)?["']?([^"')]+)["']?\s*\)?/i);
      if (pMatch) {
        hasExplicitLcd = true;
        let content = pMatch[1].trim();
        if (content.toLowerCase() === 'distance' || content.toLowerCase() === 'dist') content = `${sensors.distanceCm} cm`;
        else if (content.toLowerCase() === 'temp' || content.toLowerCase() === 'temperature') content = `${sensors.tempC.toFixed(1)} C`;
        else if (content.toLowerCase() === 'light' || content.toLowerCase() === 'ldrvalue') content = `${sensors.lightLevel} lux`;

        if (curRow === 0) {
          lcdLine1 = (lcdLine1 === 'STEAM Lab Uno' ? '' : lcdLine1 + ' ') + content;
        } else {
          lcdLine2 = (lcdLine2 === 'SYS: READY' ? '' : lcdLine2 + ' ') + content;
        }
      }
    }
  }

  if (!hasExplicitLcd) {
    if (activeComponentIds.has('ds18b20') || activeComponentIds.has('dht11')) {
      lcdLine1 = `Temp: ${sensors.tempC.toFixed(1)}C ${activeComponentIds.has('dht11') ? `H:${sensors.humidity}%` : ''}`;
    } else if (activeComponentIds.has('ultrasonic')) {
      lcdLine1 = `Dist: ${sensors.distanceCm} cm`;
    } else if (activeComponentIds.has('ldr')) {
      lcdLine1 = `Light: ${sensors.lightLevel} ADC`;
    } else if (activeComponentIds.has('soil-moisture')) {
      lcdLine1 = `Soil: ${sensors.soilMoisture}% | ${sensors.soilMoisture < 35 ? 'DRY' : 'WET'}`;
    } else if (activeComponentIds.has('gas-sensor')) {
      lcdLine1 = `Gas: ${sensors.gasPpm} PPM`;
    }

    if (buzzerActive) lcdLine2 = 'STATUS: ALARM!';
    else if (pumpActive) lcdLine2 = 'PUMP: RUNNING';
    else if (relayEnergized) lcdLine2 = 'RELAY: [ACTIVE]';
    else if (laserActive) lcdLine2 = 'LASER: [BEAM ON]';
    else if (motorSpeed > 0) lcdLine2 = `MOTOR: ${motorSpeed} PWM`;
  }

  const activeSensorsList = Array.from(activeComponentIds).filter(id => KNOWN_SENSORS.has(id));
  const activeActuatorsList = Array.from(activeComponentIds).filter(id => KNOWN_ACTUATORS.has(id));

  return {
    actuators: {
      leds: activeComponentIds.has('led') ? ledActiveMap : {},
      buzzerActive: activeComponentIds.has('buzzer') ? buzzerActive : false,
      buzzerFrequency,
      servoAngle: activeComponentIds.has('servo-motor') ? servoAngle : 0,
      motorSpeed: activeComponentIds.has('dc-motor') ? motorSpeed : 0,
      motorDirection,
      stepperAngle,
      stepperActive: activeComponentIds.has('stepper-motor') ? stepperActive : false,
      relayEnergized: activeComponentIds.has('relay') ? relayEnergized : false,
      pumpActive: activeComponentIds.has('pump-motor') ? pumpActive : false,
      laserActive: activeComponentIds.has('laser') ? laserActive : false,
      vibratorActive: activeComponentIds.has('vibrator') ? vibratorActive : false,
      speakerActive: activeComponentIds.has('speaker') ? (speakerActive || buzzerActive) : false,
      speakerFrequency: buzzerFrequency,
      dfPlayerPlaying: activeComponentIds.has('dfplayer') ? dfPlayerPlaying : false,
      dfPlayerTrack,
      lcdLine1,
      lcdLine2,
      customActuators
    },
    activeRule,
    activeCodeSnippet,
    activeSensors: activeSensorsList,
    activeActuators: activeActuatorsList,
    isCodeDriven: (chains.length > 0 || unconditionalActions.length > 0 || codeRules.length > 0),
    activeVariables,
    matchedBranchDescription
  };
}

function evalNumeric(val: number, op: string, t1: number, t2?: number): boolean {
  if (op === '<') return val < t1;
  if (op === '<=') return val <= t1;
  if (op === '>') return val > t1;
  if (op === '>=') return val >= t1;
  if (op === '==') return Math.abs(val - t1) < 0.5;
  if (op === '!=') return Math.abs(val - t1) >= 0.5;
  if (op === 'between') return val >= t1 && val <= (t2 ?? (t1 + 10));
  return false;
}
