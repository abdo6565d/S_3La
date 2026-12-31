/**
 * Auto-Code generator for the Circuit Workspace.
 *
 * Reads the components placed on the canvas and the wires between them,
 * detects which MCU pin each component signal is actually wired to
 * (tracing through resistors and breadboard rails), and synthesizes a
 * readable Arduino sketch that runs on the same simulation runtime as
 * hand-written text code and block-generated code.
 *
 * Special pairing requested for teaching: when an HC-SR04 ultrasonic and
 * an SG90 servo are both on the canvas, the measured distance in cm is
 * written to the servo as the same value in degrees (0-180 cm -> 0-180°),
 * so moving the distance slider moves the servo horn with it.
 */

import { breadboardTiePairs } from './breadboard.ts';

export interface AutoCodeComponent {
  id: string;
  defId: string;
  properties?: Record<string, any>;
}

export interface AutoCodeWire {
  fromComponentId: string;
  fromPinId: string;
  toComponentId: string;
  toPinId: string;
}

const MCU_DEF_IDS = new Set(['arduino-uno', 'esp32-devkit']);

/** Component pins that are electrically tied together inside the part. */
function internalTies(defId: string): [string, string][] {
  switch (defId) {
    case 'resistor':
    case 'resistor-220':
    case 'resistor-10k':
      return [['pin-a', 'pin-b']];
    case 'breadboard-half':
    case 'breadboard-full':
      return breadboardTiePairs(defId);
    case 'flex-sensor':
      return [['pin-a', 'pin-b']];
    case 'push-button':
      return [
        ['pin-1a', 'pin-1b'],
        ['pin-2a', 'pin-2b'],
      ];
    case 'arduino-uno':
      return [
        ['gnd-top', 'gnd-1'],
        ['gnd-1', 'gnd-2'],
        ['sda', 'a4'], // top SDA header = A4 net
        ['scl', 'a5'], // top SCL header = A5 net
        ['ioref', '5v'],
      ];
    case 'esp32-devkit':
      return [['gnd-l', 'gnd-r']];
    default:
      return [];
  }
}

const nodeKey = (compId: string, pinId: string) => `${compId}:${pinId}`;

/** All canvas nodes electrically connected to (compId, pinId). */
function connectedNodes(
  components: AutoCodeComponent[],
  wires: AutoCodeWire[],
  compId: string,
  pinId: string,
): Set<string> {
  const defById = new Map(components.map((c) => [c.id, c.defId]));
  const adjacency = new Map<string, Set<string>>();
  const link = (a: string, b: string) => {
    if (!adjacency.has(a)) adjacency.set(a, new Set());
    if (!adjacency.has(b)) adjacency.set(b, new Set());
    adjacency.get(a)!.add(b);
    adjacency.get(b)!.add(a);
  };
  for (const wire of wires) {
    link(nodeKey(wire.fromComponentId, wire.fromPinId), nodeKey(wire.toComponentId, wire.toPinId));
  }
  for (const comp of components) {
    for (const [a, b] of internalTies(comp.defId)) {
      link(nodeKey(comp.id, a), nodeKey(comp.id, b));
    }
  }
  void defById;
  const seen = new Set<string>([nodeKey(compId, pinId)]);
  const queue = [nodeKey(compId, pinId)];
  while (queue.length > 0) {
    const current = queue.pop()!;
    for (const next of adjacency.get(current) ?? []) {
      if (!seen.has(next)) {
        seen.add(next);
        queue.push(next);
      }
    }
  }
  return seen;
}

/**
 * The MCU pin label ('9', 'A0', ...) wired to a component pin, tracing
 * through resistors/breadboard rails. Null when not wired to the MCU.
 */
export function detectMcuPin(
  components: AutoCodeComponent[],
  wires: AutoCodeWire[],
  compId: string,
  pinId: string,
): string | null {
  const mcuIds = new Set(components.filter((c) => MCU_DEF_IDS.has(c.defId)).map((c) => c.id));
  if (mcuIds.size === 0) return null;
  const nodes = connectedNodes(components, wires, compId, pinId);
  for (const node of nodes) {
    const sep = node.lastIndexOf(':');
    const owner = node.slice(0, sep);
    const pin = node.slice(sep + 1);
    if (!mcuIds.has(owner)) continue;
    const digital = /^d(\d+)$/.exec(pin);
    if (digital) return digital[1];
    const analog = /^a(\d+)$/.exec(pin);
    if (analog) return `A${analog[1]}`;
    if (pin === 'sda') return 'A4';
    if (pin === 'scl') return 'A5';
  }
  return null;
}

/** True when the component pin's net reaches an MCU power/ground pin. */
function netReachesMcuPin(
  components: AutoCodeComponent[],
  wires: AutoCodeWire[],
  compId: string,
  pinId: string,
  mcuPinIds: string[],
): boolean {
  const mcuIds = new Set(components.filter((c) => MCU_DEF_IDS.has(c.defId)).map((c) => c.id));
  const nodes = connectedNodes(components, wires, compId, pinId);
  for (const node of nodes) {
    const sep = node.lastIndexOf(':');
    if (mcuIds.has(node.slice(0, sep)) && mcuPinIds.includes(node.slice(sep + 1))) return true;
  }
  return false;
}

interface Detected {
  comp: AutoCodeComponent;
  pin: string;
  wired: boolean;
}

export function generateAutoCode(
  components: AutoCodeComponent[],
  wires: AutoCodeWire[],
): string {
  const first = (defIds: string[]) => components.find((c) => defIds.includes(c.defId));
  const usedPins = new Set<string>();

  const detect = (
    comp: AutoCodeComponent | undefined,
    pinId: string,
    fallback: string,
  ): Detected | null => {
    if (!comp) return null;
    const found = detectMcuPin(components, wires, comp.id, pinId);
    let pin = found ?? fallback;
    if (!found) {
      // Keep unwired defaults from colliding with pins already in use.
      const alternatives = ['11', '6', '5', '3', '12', '7', '4', '2'];
      while (usedPins.has(pin) && alternatives.length > 0) pin = alternatives.shift()!;
    }
    usedPins.add(pin);
    return { comp, pin, wired: found !== null };
  };

  const ultrasonicComp = first(['hc-sr04']);
  const servoComp = first(['sg90-servo']);
  const ledComp = first(['led-5mm']);
  const buzzerComp = first(['piezo-buzzer']);
  const ldrComp = first(['ldr-module']);
  const potComp = first(['potentiometer']);
  const pirComp = first(['pir-sensor']);
  const buttonComp = first(['push-button']);
  const dhtComp = first(['dht11-sensor', 'dht11']);
  const ds18Comp = first(['ds18b20-probe', 'ds18b20']);
  const relayComp = first(['relay-module']);
  const motorComp = first(['dc-motor']);
  const lcdComp = first(['lcd-1602-i2c']);
  const joystickComp = first(['joystick-module']);
  const switchComp = first(['on-off-switch']);
  const waterComp = first(['water-level-sensor']);
  const colorComp = first(['color-sensor-tcs3200']);
  const l298nComp = first(['l298n-driver']);
  const rfidComp = first(['rfid-rc522']);
  const solarComp = first(['solar-panel-5v']);
  const flexComp = first(['flex-sensor']);
  const dfComp = first(['dfplayer-mini']);
  const rgbComp = first(['rgb-led']);
  const keypadComp = first(['keypad-4x4']);
  const irComp = first(['ir-obstacle-sensor']);
  const flameComp = first(['flame-sensor']);
  const pumpComp = first(['water-pump']);
  const micComp = first(['sound-sensor-ky038']);
  const mqComp = first(['mq-gas-sensor']);
  const maxComp = first(['max30102-oximeter']);
  const nrfComp = first(['nrf24l01']);
  const hc05Comp = first(['hc05-bluetooth']);
  const gy87Comp = first(['gy87-imu']);

  // Detect in an order that lets the servo avoid the ultrasonic pins.
  const trig = detect(ultrasonicComp, 'trig', '9');
  const echo = detect(ultrasonicComp, 'echo', '10');
  const servo = detect(servoComp, 'pwm', '11');
  const led = detect(ledComp, 'anode', '13');
  const buzzer = detect(buzzerComp, 'pos', '8');
  const ldr = detect(ldrComp, 'ao', 'A0');
  const pot = detect(potComp, 'wiper', 'A1');
  const pir = detect(pirComp, 'out', '3');
  const dht = detect(dhtComp, 'data', '4');
  const ds18 = detect(ds18Comp, 'data', '2');
  const relay = detect(relayComp, 'in', '7');
  const motor = detect(motorComp, 'pos', '5');
  const joyX = detect(joystickComp, 'vrx', 'A0');
  const joyY = detect(joystickComp, 'vry', 'A1');
  const joySw = detect(joystickComp, 'sw', '2');
  const water = detect(waterComp, 'sig', 'A0');
  const waterDo = detect(waterComp, 'do', '3');
  const colorS0 = detect(colorComp, 's0', '4');
  const colorS1 = detect(colorComp, 's1', '5');
  const colorS2 = detect(colorComp, 's2', '6');
  const colorS3 = detect(colorComp, 's3', '7');
  const colorOut = detect(colorComp, 'out', '8');
  const l298nEna = detect(l298nComp, 'ena', '5');
  const l298nIn1 = detect(l298nComp, 'in1', '7');
  const l298nIn2 = detect(l298nComp, 'in2', '8');
  const l298nIn3 = detect(l298nComp, 'in3', '12');
  const l298nIn4 = detect(l298nComp, 'in4', '13');
  const l298nEnb = detect(l298nComp, 'enb', '6');
  const rfidSs = detect(rfidComp, 'sda', '10');
  const rfidRst = detect(rfidComp, 'rst', '9');
  const solar = detect(solarComp, 'pos', 'A0');
  const flex = detect(flexComp, 'pin-b', 'A0');
  const dfRx = detect(dfComp, 'tx', '10'); // DFPlayer TX -> Arduino RX pin
  const dfTx = detect(dfComp, 'rx', '11'); // DFPlayer RX -> Arduino TX pin
  const rgbR = detect(rgbComp, 'red', '9');
  const rgbG = detect(rgbComp, 'green', '10');
  const rgbB = detect(rgbComp, 'blue', '11');
  const ir = detect(irComp, 'out', '3');
  const flameAo = detect(flameComp, 'ao', 'A0');
  const flameDo = detect(flameComp, 'do', '3');
  const pump = detect(pumpComp, 'pos', '5');
  const micAo = detect(micComp, 'ao', 'A0');
  const micDo = detect(micComp, 'do', '3');
  const mqAo = detect(mqComp, 'ao', 'A0');
  const mqDo = detect(mqComp, 'do', '3');
  const nrfCe = detect(nrfComp, 'ce', '7');
  const nrfCsn = detect(nrfComp, 'csn', '8');
  const hc05Rx = detect(hc05Comp, 'txd', '10'); // module TXD -> Arduino RX pin
  const hc05Tx = detect(hc05Comp, 'rxd', '11'); // module RXD <- Arduino TX pin
  const keypadRows = keypadComp ? ['r1', 'r2', 'r3', 'r4'].map((pinId, i) => detectMcuPin(components, wires, keypadComp.id, pinId) ?? String(9 - i)) : [];
  const keypadCols = keypadComp ? ['c1', 'c2', 'c3', 'c4'].map((pinId, i) => detectMcuPin(components, wires, keypadComp.id, pinId) ?? String(5 - i)) : [];
  // ON/OFF switch wired to an MCU input pin (other side usually GND).
  let switchIn: Detected | null = null;
  if (switchComp) {
    for (const side of ['pin-a', 'pin-b']) {
      const found = detectMcuPin(components, wires, switchComp.id, side);
      if (found) { switchIn = { comp: switchComp, pin: found, wired: true }; usedPins.add(found); break; }
    }
  }

  // Push button: whichever terminal reaches a digital pin; the other
  // terminal tells us whether it is wired active-low (to GND, use the
  // internal pull-up) or active-high (to 5V with a pull-down resistor).
  let button: (Detected & { activeLow: boolean }) | null = null;
  if (buttonComp) {
    for (const side of ['pin-1a', 'pin-2a'] as const) {
      const found = detectMcuPin(components, wires, buttonComp.id, side);
      if (found) {
        const other = side === 'pin-1a' ? 'pin-2a' : 'pin-1a';
        const activeLow = netReachesMcuPin(components, wires, buttonComp.id, other, [
          'gnd-top', 'gnd-1', 'gnd-2', 'gnd-l', 'gnd-r',
        ]);
        button = { comp: buttonComp, pin: found, wired: true, activeLow };
        usedPins.add(found);
        break;
      }
    }
    if (!button) button = { comp: buttonComp, pin: '2', wired: false, activeLow: true };
  }

  const gy87SdaWired = gy87Comp ? detectMcuPin(components, wires, gy87Comp.id, 'sda') === 'A4' : false;
  const gy87SclWired = gy87Comp ? detectMcuPin(components, wires, gy87Comp.id, 'scl') === 'A5' : false;
  const gy87Powered = gy87Comp
    ? (netReachesMcuPin(components, wires, gy87Comp.id, 'vcc', ['5v', 'ioref']) ||
       netReachesMcuPin(components, wires, gy87Comp.id, 'v33', ['3v3'])) &&
      netReachesMcuPin(components, wires, gy87Comp.id, 'gnd', ['gnd-top', 'gnd-1', 'gnd-2', 'gnd-l', 'gnd-r'])
    : false;

  const note = (d: Detected | null, label: string) =>
    d && !d.wired ? ` // ${label} not wired yet - default pin, wire it to use this` : '';

  const lines: string[] = [];
  lines.push('// --- Generated Circuit Code for STEAM Lab ---');
  lines.push(`// Auto-compiled from ${components.length} canvas components & ${wires.length} wires`);
  lines.push('// Pin numbers below were detected from your actual wiring.');
  lines.push('');

  if (servo) lines.push('#include <Servo.h>');
  if (dht) lines.push('#include <DHT.h>');
  if (ds18) {
    lines.push('#include <OneWire.h>');
    lines.push('#include <DallasTemperature.h>');
  }
  if (lcdComp) lines.push('#include <LiquidCrystal_I2C.h>');
  if (rfidComp) { lines.push('#include <SPI.h>'); lines.push('#include <MFRC522.h>'); }
  if (dfComp) { lines.push('#include <SoftwareSerial.h>'); lines.push('#include <DFRobotDFPlayerMini.h>'); }
  if (keypadComp) lines.push('#include <Keypad.h>');
  if (maxComp) { lines.push('#include <Wire.h>'); lines.push('#include "MAX30105.h"'); lines.push('#include "heartRate.h"'); }
  if (nrfComp) { lines.push('#include <SPI.h>'); lines.push('#include <RF24.h>'); }
  if (hc05Comp && !dfComp) lines.push('#include <SoftwareSerial.h>');
  if (gy87Comp) {
    lines.push('#include <Wire.h>');
    lines.push('#include <Adafruit_MPU6050.h>'); // MPU6050 gyro + accelerometer (0x68)
    lines.push('#include <Adafruit_Sensor.h>');
    lines.push('#include <HMC5883L.h>'); // compass (0x1E), getHeading() in degrees
    lines.push('#include <Adafruit_BMP085.h>'); // BMP180 pressure + temperature (0x77)
  }
  if (servo || dht || ds18 || lcdComp || rfidComp || dfComp || keypadComp || nrfComp || hc05Comp || gy87Comp) lines.push('');

  if (trig && echo) {
    lines.push(`const int TRIG_PIN = ${trig.pin};${note(trig, 'HC-SR04 Trig')}`);
    lines.push(`const int ECHO_PIN = ${echo.pin};${note(echo, 'HC-SR04 Echo')}`);
  }
  if (servo) lines.push(`const int SERVO_PIN = ${servo.pin};${note(servo, 'Servo signal')}`);
  if (led) lines.push(`const int LED_PIN = ${led.pin};${note(led, 'LED')}`);
  if (buzzer) lines.push(`const int BUZZER_PIN = ${buzzer.pin};${note(buzzer, 'Buzzer')}`);
  if (ldr) lines.push(`const int LDR_PIN = ${ldr.pin};${note(ldr, 'LDR')}`);
  if (pot) lines.push(`const int POT_PIN = ${pot.pin};${note(pot, 'Potentiometer')}`);
  if (pir) lines.push(`const int PIR_PIN = ${pir.pin};${note(pir, 'PIR')}`);
  if (button) lines.push(`const int BUTTON_PIN = ${button.pin};${note(button, 'Push button')}`);
  if (relay) lines.push(`const int RELAY_PIN = ${relay.pin};${note(relay, 'Relay')}`);
  if (motor) lines.push(`const int MOTOR_PIN = ${motor.pin};${note(motor, 'DC motor')}`);
  if (dht) {
    lines.push(`#define DHTPIN ${dht.pin}${note(dht, 'DHT11 data')}`);
    lines.push('#define DHTTYPE DHT11');
  }
  if (ds18) lines.push(`const int ONE_WIRE_BUS = ${ds18.pin};${note(ds18, 'DS18B20 data')}`);
  if (joyX) lines.push(`const int JOY_X_PIN = ${joyX.pin};${note(joyX, 'Joystick VRx')}`);
  if (joyY) lines.push(`const int JOY_Y_PIN = ${joyY.pin};${note(joyY, 'Joystick VRy')}`);
  if (joySw) lines.push(`const int JOY_SW_PIN = ${joySw.pin};${note(joySw, 'Joystick SW')}`);
  if (switchIn) lines.push(`const int SWITCH_PIN = ${switchIn.pin}; // ON/OFF switch input (INPUT_PULLUP)`);
  else if (switchComp) lines.push('// ON/OFF switch is in series with a load: it physically connects/cuts current, no code needed.');
  if (water) lines.push(`const int WATER_PIN = ${water.pin};${note(water, 'Water level S')}`);
  if (waterDo) lines.push(`const int WATER_DO_PIN = ${waterDo.pin};${note(waterDo, 'Water level DO')}`);
  if (colorComp && colorS0 && colorS1 && colorS2 && colorS3 && colorOut) {
    lines.push(`const int TCS_S0 = ${colorS0.pin};`);
    lines.push(`const int TCS_S1 = ${colorS1.pin};`);
    lines.push(`const int TCS_S2 = ${colorS2.pin};`);
    lines.push(`const int TCS_S3 = ${colorS3.pin};`);
    lines.push(`const int TCS_OUT = ${colorOut.pin};${note(colorOut, 'TCS3200 OUT')}`);
  }
  if (l298nComp && l298nEna && l298nIn1 && l298nIn2 && l298nIn3 && l298nIn4 && l298nEnb) {
    lines.push(`const int ENA = ${l298nEna.pin}; const int IN1 = ${l298nIn1.pin}; const int IN2 = ${l298nIn2.pin};`);
    lines.push(`const int IN3 = ${l298nIn3.pin}; const int IN4 = ${l298nIn4.pin}; const int ENB = ${l298nEnb.pin};`);
  }
  if (rfidSs && rfidRst) lines.push(`const int RFID_SS = ${rfidSs.pin}; const int RFID_RST = ${rfidRst.pin}; // SCK=D13 MOSI=D11 MISO=D12, power 3.3V`);
  if (solar) lines.push(`const int SOLAR_PIN = ${solar.pin};${note(solar, 'Solar panel + (via divider)')}`);
  if (flex) lines.push(`const int FLEX_PIN = ${flex.pin};${note(flex, 'Flex divider node')}`);
  if (rgbComp && rgbR && rgbG && rgbB) lines.push(`const int RGB_R = ${rgbR.pin}; const int RGB_G = ${rgbG.pin}; const int RGB_B = ${rgbB.pin}; // common cathode -> GND`);
  if (ir) lines.push(`const int IR_PIN = ${ir.pin};${note(ir, 'IR obstacle OUT (LOW = obstacle)')}`);
  if (flameAo) lines.push(`const int FLAME_AO = ${flameAo.pin};${note(flameAo, 'Flame AO')}`);
  if (flameDo) lines.push(`const int FLAME_DO = ${flameDo.pin};${note(flameDo, 'Flame DO (LOW = flame)')}`);
  if (pump) lines.push(`const int PUMP_PIN = ${pump.pin};${note(pump, 'Pump (via transistor/relay/L298N)')}`);
  if (micAo) lines.push(`const int MIC_AO = ${micAo.pin};${note(micAo, 'Sound AO')}`);
  if (micDo) lines.push(`const int MIC_DO = ${micDo.pin};${note(micDo, 'Sound DO (HIGH = loud)')}`);
  if (mqAo) lines.push(`const int MQ_AO = ${mqAo.pin};${note(mqAo, 'MQ gas AO')}`);
  if (mqDo) lines.push(`const int MQ_DO = ${mqDo.pin};${note(mqDo, 'MQ gas DO (LOW = gas alarm)')}`);
  const nrfChannel = Math.max(0, Math.min(125, Math.trunc(Number(nrfComp?.properties?.channel ?? 76)) || 0));
  const nrfAddress = String(nrfComp?.properties?.pipeAddress ?? '00001').replace(/["\\]/g, '') || '00001';
  const nrfIsReceiver = String(nrfComp?.properties?.role || 'transmitter') === 'receiver';
  if (nrfCe && nrfCsn) {
    lines.push(`const int NRF_CE = ${nrfCe.pin};${note(nrfCe, 'nRF24 CE')}`);
    lines.push(`const int NRF_CSN = ${nrfCsn.pin};${note(nrfCsn, 'nRF24 CSN')} // SCK=D13 MOSI=D11 MISO=D12, VCC=3.3V ONLY (not 5V!)`);
  }
  if (hc05Rx && hc05Tx) {
    lines.push(`const int BT_RX = ${hc05Rx.pin};${note(hc05Rx, 'HC-05 TXD -> Arduino RX')}`);
    lines.push(`const int BT_TX = ${hc05Tx.pin};${note(hc05Tx, 'HC-05 RXD <- Arduino TX')}`);
  }
  if (gy87Comp) {
    lines.push('// GY-87 on I2C: SDA->A4, SCL->A5, VCC_IN->5V (or 3V3->3.3V), GND->GND');
    if (!gy87SdaWired || !gy87SclWired) lines.push('// WARNING: GY-87 SDA/SCL are not wired to A4/A5 yet - no readings until they are');
    if (!gy87Powered) lines.push('// WARNING: GY-87 power/GND not wired yet (VCC_IN->5V or 3V3->3.3V, GND->GND)');
  }
  lines.push('');

  if (servo) lines.push('Servo circuitServo;');
  if (dht) lines.push('DHT dht(DHTPIN, DHTTYPE);');
  if (ds18) {
    lines.push('OneWire oneWire(ONE_WIRE_BUS);');
    lines.push('DallasTemperature sensors(&oneWire);');
  }
  if (lcdComp) lines.push('LiquidCrystal_I2C lcd(0x27, 16, 2);');
  if (rfidComp) lines.push('MFRC522 rfid(RFID_SS, RFID_RST);');
  if (dfComp && dfRx && dfTx) {
    lines.push(`SoftwareSerial dfSerial(${dfRx.pin}, ${dfTx.pin}); // RX, TX`);
    lines.push('DFRobotDFPlayerMini dfPlayer;');
  }
  if (keypadComp) {
    lines.push('char keys[4][4] = {');
    lines.push("  {'1','2','3','A'}, {'4','5','6','B'},");
    lines.push("  {'7','8','9','C'}, {'*','0','#','D'}");
    lines.push('};');
    lines.push(`byte rowPins[4] = {${keypadRows.join(', ')}};`);
    lines.push(`byte colPins[4] = {${keypadCols.join(', ')}};`);
    lines.push('Keypad keypad = Keypad(makeKeymap(keys), rowPins, colPins, 4, 4);');
  }
  if (micComp && led) lines.push('bool clapLightOn = false;');
  if (micComp && led) lines.push('bool lastLoud = false;');
  if (maxComp) lines.push('MAX30105 particleSensor; // SDA=A4 SCL=A5, finger on sensor');
  if (nrfComp) {
    lines.push('RF24 radio(NRF_CE, NRF_CSN);');
    lines.push(`const byte pipeAddress[6] = "${nrfAddress}"; // partner radio must match channel + address`);
    if (!nrfIsReceiver) lines.push('int radioCounter = 0;');
  }
  if (gy87Comp) {
    lines.push('Adafruit_MPU6050 mpu;');
    lines.push('HMC5883L compass;');
    lines.push('Adafruit_BMP085 bmp;');
  }
  if (hc05Comp && hc05Rx && hc05Tx) {
    const btRole = String(hc05Comp.properties?.role || 'slave');
    const btName = String(hc05Comp.properties?.deviceName ?? 'HC-05');
    lines.push(`SoftwareSerial bluetooth(BT_RX, BT_TX); // HC-05 ${btRole} "${btName}", crossed TXD/RXD wiring`);
  }
  if (servo && !ultrasonicComp && !potComp) {
    lines.push('int servoAngle = 0;');
    lines.push('int servoStep = 1;');
  }
  lines.push('');
  lines.push('void setup() {');
  lines.push('  Serial.begin(9600);');
  if (trig && echo) {
    lines.push('  pinMode(TRIG_PIN, OUTPUT);');
    lines.push('  pinMode(ECHO_PIN, INPUT);');
  }
  if (servo) lines.push('  circuitServo.attach(SERVO_PIN);');
  if (led) lines.push('  pinMode(LED_PIN, OUTPUT);');
  if (buzzer) lines.push('  pinMode(BUZZER_PIN, OUTPUT);');
  if (pir) lines.push('  pinMode(PIR_PIN, INPUT);');
  if (button) lines.push(`  pinMode(BUTTON_PIN, ${button.activeLow ? 'INPUT_PULLUP' : 'INPUT'});`);
  if (relay) lines.push('  pinMode(RELAY_PIN, OUTPUT);');
  if (motor) lines.push('  pinMode(MOTOR_PIN, OUTPUT);');
  if (dht) lines.push('  dht.begin();');
  if (ds18) lines.push('  sensors.begin();');
  if (lcdComp) {
    lines.push('  lcd.init();');
    lines.push('  lcd.backlight();');
    lines.push('  lcd.print("STEAM Lab");');
  }
  if (joySw) lines.push('  pinMode(JOY_SW_PIN, INPUT_PULLUP);');
  if (switchIn) lines.push('  pinMode(SWITCH_PIN, INPUT_PULLUP);');
  if (waterDo) lines.push('  pinMode(WATER_DO_PIN, INPUT);');
  if (mqDo) lines.push('  pinMode(MQ_DO, INPUT);');
  if (colorComp) {
    lines.push('  pinMode(TCS_S0, OUTPUT); pinMode(TCS_S1, OUTPUT);');
    lines.push('  pinMode(TCS_S2, OUTPUT); pinMode(TCS_S3, OUTPUT);');
    lines.push('  pinMode(TCS_OUT, INPUT);');
    lines.push('  digitalWrite(TCS_S0, HIGH); digitalWrite(TCS_S1, LOW); // 20% frequency scaling');
  }
  if (l298nComp) lines.push('  pinMode(ENA, OUTPUT); pinMode(IN1, OUTPUT); pinMode(IN2, OUTPUT); pinMode(IN3, OUTPUT); pinMode(IN4, OUTPUT); pinMode(ENB, OUTPUT);');
  if (rfidComp) { lines.push('  SPI.begin();'); lines.push('  rfid.PCD_Init();'); lines.push('  Serial.println("Tap an RFID card...");'); }
  if (dfComp) {
    lines.push('  dfSerial.begin(9600);');
    lines.push('  if (dfPlayer.begin(dfSerial)) {');
    lines.push('    dfPlayer.volume(20); // 0-30');
    lines.push('    dfPlayer.play(1); // 0001.mp3 on the SD card');
    lines.push('  }');
  }
  if (rgbComp) lines.push('  pinMode(RGB_R, OUTPUT); pinMode(RGB_G, OUTPUT); pinMode(RGB_B, OUTPUT);');
  if (ir) lines.push('  pinMode(IR_PIN, INPUT);');
  if (flameDo) lines.push('  pinMode(FLAME_DO, INPUT);');
  if (pump) lines.push('  pinMode(PUMP_PIN, OUTPUT);');
  if (micDo) lines.push('  pinMode(MIC_DO, INPUT);');
  if (maxComp) {
    lines.push('  if (!particleSensor.begin()) Serial.println("MAX30102 not found - check I2C wiring and power");');
    lines.push('  particleSensor.setup();');
  }
  if (nrfComp) {
    lines.push('  if (!radio.begin()) Serial.println("nRF24L01 not found - VCC must be 3.3V, check SPI wiring");');
    lines.push(`  radio.setChannel(${nrfChannel});`);
    lines.push('  radio.setPALevel(RF24_PA_LOW);');
    if (nrfIsReceiver) {
      lines.push('  radio.openReadingPipe(1, pipeAddress);');
      lines.push('  radio.startListening(); // receiver');
    } else {
      lines.push('  radio.openWritingPipe(pipeAddress);');
      lines.push('  radio.stopListening(); // transmitter');
    }
  }
  if (hc05Comp) lines.push('  bluetooth.begin(9600);');
  if (gy87Comp) {
    lines.push('  Wire.begin();');
    lines.push('  if (!mpu.begin()) Serial.println("MPU6050 not found - check GY-87 wiring/power");');
    lines.push('  mpu.setAccelerometerRange(MPU6050_RANGE_8_G);');
    lines.push('  mpu.setGyroRange(MPU6050_RANGE_500_DEG);');
    lines.push('  compass.begin();');
    lines.push('  if (!bmp.begin()) Serial.println("BMP180 not found - check GY-87 wiring/power");');
  }
  lines.push('  Serial.println("Circuit Initialized and Running");');
  lines.push('}');
  lines.push('');
  lines.push('void loop() {');

  const body: string[] = [];

  if (trig && echo) {
    body.push('  // Pulse HC-SR04 sonar and measure the echo');
    body.push('  digitalWrite(TRIG_PIN, LOW);');
    body.push('  delayMicroseconds(2);');
    body.push('  digitalWrite(TRIG_PIN, HIGH);');
    body.push('  delayMicroseconds(10);');
    body.push('  digitalWrite(TRIG_PIN, LOW);');
    body.push('  long duration = pulseIn(ECHO_PIN, HIGH);');
    body.push('  float distance = duration / 58.2; // echo microseconds -> cm');
    body.push('  Serial.print("Read: ");');
    body.push('  Serial.print(distance);');
    body.push('  Serial.println(" cm");');
  }

  if (servo && ultrasonicComp) {
    body.push('');
    body.push('  // Distance -> servo angle, same value: 0-180 cm moves the');
    body.push('  // servo horn 0-180 degrees. Move the distance slider and');
    body.push('  // the servo follows it immediately.');
    body.push('  int angle = constrain((int)distance, 0, 180);');
    body.push('  circuitServo.write(angle);');
    body.push('  Serial.print("Servo Angle: ");');
    body.push('  Serial.print(angle);');
    body.push('  Serial.println(" deg");');
  } else if (servo && potComp) {
    body.push('  int potValue = analogRead(POT_PIN);');
    body.push('  int angle = map(potValue, 0, 1023, 0, 180);');
    body.push('  circuitServo.write(angle);');
    body.push('  Serial.print("Servo Angle: ");');
    body.push('  Serial.print(angle);');
    body.push('  Serial.println(" deg");');
  } else if (servo) {
    body.push('  // Sweep the servo back and forth 0 -> 180 -> 0');
    body.push('  circuitServo.write(servoAngle);');
    body.push('  servoAngle += servoStep;');
    body.push('  if (servoAngle >= 180 || servoAngle <= 0) servoStep = -servoStep;');
  }

  if (ldr) {
    body.push('  int lightLevel = analogRead(LDR_PIN);');
    body.push('  Serial.print("Light: ");');
    body.push('  Serial.println(lightLevel);');
  }
  if (pir) {
    body.push('  int motion = digitalRead(PIR_PIN);');
    body.push('  if (motion == HIGH) Serial.println("Motion: DETECTED");');
  }
  if (button) {
    body.push(`  int buttonState = digitalRead(BUTTON_PIN);`);
    body.push(`  bool pressed = buttonState == ${button.activeLow ? 'LOW' : 'HIGH'};`);
    body.push('  if (pressed) Serial.println("Button: PRESSED");');
  }
  if (dht) {
    body.push('  float tempC = dht.readTemperature();');
    body.push('  float humidity = dht.readHumidity();');
    body.push('  if (!isnan(tempC) && !isnan(humidity)) {');
    body.push('    Serial.print("Temperature: ");');
    body.push('    Serial.print(tempC);');
    body.push('    Serial.print(" C | Humidity: ");');
    body.push('    Serial.print(humidity);');
    body.push('    Serial.println(" %");');
    body.push('  }');
  }
  if (ds18) {
    body.push('  sensors.requestTemperatures();');
    body.push('  float probeTemp = sensors.getTempCByIndex(0);');
    body.push('  Serial.print("Probe Temperature: ");');
    body.push('  Serial.print(probeTemp);');
    body.push('  Serial.println(" C");');
  }


  if (joyX && joyY && joySw) {
    body.push('  int joyX = analogRead(JOY_X_PIN); // 0-1023, centre ~512');
    body.push('  int joyY = analogRead(JOY_Y_PIN);');
    body.push('  bool joyPressed = digitalRead(JOY_SW_PIN) == LOW; // INPUT_PULLUP');
    body.push('  Serial.print("Joystick X: "); Serial.print(joyX);');
    body.push('  Serial.print(" Y: "); Serial.print(joyY);');
    body.push('  Serial.print(" SW: "); Serial.println(joyPressed ? "PRESSED" : "released");');
  }
  if (switchIn) {
    body.push('  bool switchOn = digitalRead(SWITCH_PIN) == LOW; // switch to GND');
    body.push('  Serial.println(switchOn ? "Switch: ON" : "Switch: OFF");');
  }
  if (water) {
    body.push('  int waterRaw = analogRead(WATER_PIN);');
    body.push('  int waterPercent = map(waterRaw, 0, 1023, 0, 100);');
    body.push('  Serial.print("Water level: "); Serial.print(waterPercent); Serial.println(" %");');
    if (waterDo) body.push('  if (digitalRead(WATER_DO_PIN) == HIGH) Serial.println("Water: HIGH LEVEL!");');
  }
  if (colorComp) {
    body.push('  // TCS3200: S2/S3 select filter, pulseIn gets shorter for stronger colour');
    body.push('  digitalWrite(TCS_S2, LOW); digitalWrite(TCS_S3, LOW);');
    body.push('  long redPulse = pulseIn(TCS_OUT, LOW);');
    body.push('  digitalWrite(TCS_S2, HIGH); digitalWrite(TCS_S3, HIGH);');
    body.push('  long greenPulse = pulseIn(TCS_OUT, LOW);');
    body.push('  digitalWrite(TCS_S2, LOW); digitalWrite(TCS_S3, HIGH);');
    body.push('  long bluePulse = pulseIn(TCS_OUT, LOW);');
    body.push('  Serial.print("R:"); Serial.print(redPulse);');
    body.push('  Serial.print(" G:"); Serial.print(greenPulse);');
    body.push('  Serial.print(" B:"); Serial.println(bluePulse);');
    body.push('  if (redPulse < greenPulse && redPulse < bluePulse) Serial.println("Dominant: RED");');
    body.push('  else if (greenPulse < bluePulse) Serial.println("Dominant: GREEN");');
    body.push('  else Serial.println("Dominant: BLUE");');
  }
  if (l298nComp) {
    if (joystickComp) {
      body.push('  // Joystick Y drives both motors, X turns');
      body.push('  int speedY = map(joyY, 0, 1023, -255, 255);');
      body.push('  int turnX = map(joyX, 0, 1023, -120, 120);');
      body.push('  int speedA = constrain(speedY + turnX, -255, 255);');
      body.push('  int speedB = constrain(speedY - turnX, -255, 255);');
      body.push('  digitalWrite(IN1, speedA >= 0 ? HIGH : LOW);');
      body.push('  digitalWrite(IN2, speedA >= 0 ? LOW : HIGH);');
      body.push('  analogWrite(ENA, abs(speedA));');
      body.push('  digitalWrite(IN3, speedB >= 0 ? HIGH : LOW);');
      body.push('  digitalWrite(IN4, speedB >= 0 ? LOW : HIGH);');
      body.push('  analogWrite(ENB, abs(speedB));');
    } else {
      body.push('  // L298N: both motors forward at ~70%, then reverse');
      body.push('  digitalWrite(IN1, HIGH); digitalWrite(IN2, LOW); analogWrite(ENA, 180);');
      body.push('  digitalWrite(IN3, HIGH); digitalWrite(IN4, LOW); analogWrite(ENB, 180);');
      body.push('  Serial.println("Motors: FORWARD");');
      body.push('  delay(2000);');
      body.push('  digitalWrite(IN1, LOW); digitalWrite(IN2, HIGH);');
      body.push('  digitalWrite(IN3, LOW); digitalWrite(IN4, HIGH);');
      body.push('  Serial.println("Motors: REVERSE");');
      body.push('  delay(2000);');
      body.push('  analogWrite(ENA, 0); analogWrite(ENB, 0); // stop');
    }
  }
  if (rfidComp) {
    const cards = Array.isArray(rfidComp.properties?.rfidCards) ? rfidComp.properties!.rfidCards : [];
    const firstUid = String(cards[0]?.uid || 'DE AD BE EF').replace(/[^0-9a-fA-F]/g, '').toUpperCase();
    const bytes = (firstUid.match(/.{2}/g) || ['DE', 'AD', 'BE', 'EF']).map((h: string) => `0x${h}`).join(', ');
    body.push('  if (rfid.PICC_IsNewCardPresent() && rfid.PICC_ReadCardSerial()) {');
    body.push('    Serial.print("Card UID:");');
    body.push('    for (byte i = 0; i < rfid.uid.size; i++) {');
    body.push('      Serial.print(" ");');
    body.push('      Serial.print(rfid.uid.uidByte[i], HEX);');
    body.push('    }');
    body.push('    Serial.println();');
    body.push(`    byte authorized[] = {${bytes}}; // first card in Properties`);
    body.push('    bool ok = rfid.uid.size == sizeof(authorized);');
    body.push('    for (byte i = 0; ok && i < rfid.uid.size; i++) ok = rfid.uid.uidByte[i] == authorized[i];');
    body.push('    Serial.println(ok ? "Access Granted" : "Access Denied");');
    if (led) body.push('    digitalWrite(LED_PIN, ok ? HIGH : LOW);');
    body.push('    rfid.PICC_HaltA();');
    body.push('  }');
  }
  if (solar) {
    body.push('  int solarRaw = analogRead(SOLAR_PIN);');
    body.push('  float solarVolts = solarRaw * 5.0 / 1023.0;');
    body.push('  Serial.print("Solar panel: "); Serial.print(solarVolts); Serial.println(" V");');
  }
  if (flex) {
    body.push('  int flexRaw = analogRead(FLEX_PIN); // divider: 5V - flex - node - 10k - GND');
    body.push('  Serial.print("Flex bend reading: "); Serial.println(flexRaw);');
  }
  if (rgbComp) {
    if (potComp) {
      body.push('  int hue = map(analogRead(POT_PIN), 0, 1023, 0, 255);');
      body.push('  analogWrite(RGB_R, hue); analogWrite(RGB_G, 255 - hue); analogWrite(RGB_B, 128);');
    } else {
      body.push('  // RGB colour mix demo: orange');
      body.push('  analogWrite(RGB_R, 255); analogWrite(RGB_G, 90); analogWrite(RGB_B, 0);');
    }
  }
  if (keypadComp) {
    body.push('  char key = keypad.getKey();');
    body.push('  if (key) {');
    body.push('    Serial.print("Key pressed: ");');
    body.push('    Serial.write(key);');
    body.push('    Serial.println();');
    body.push('  }');
  }
  if (ir) {
    body.push('  bool obstacle = digitalRead(IR_PIN) == LOW; // module OUT is LOW on detection');
    body.push('  Serial.println(obstacle ? "Obstacle: DETECTED" : "Obstacle: clear");');
  }
  if (flameAo) {
    body.push('  int flameRaw = analogRead(FLAME_AO);');
    body.push('  Serial.print("Flame intensity: "); Serial.println(flameRaw);');
    if (flameDo) body.push('  if (digitalRead(FLAME_DO) == LOW) Serial.println("FLAME DETECTED!");');
  }
  if (micAo) {
    body.push('  int soundRaw = analogRead(MIC_AO);');
    body.push('  Serial.print("Sound level: "); Serial.println(soundRaw);');
    if (micDo) body.push('  bool loud = digitalRead(MIC_DO) == HIGH;');
  }
  if (mqAo) {
    body.push('  // MQ gas: wait for heater warm-up after power, then AO rises with ppm');
    body.push('  int gasRaw = analogRead(MQ_AO);');
    body.push('  int gasPpm = map(gasRaw, 0, 1023, 0, 1000);');
    body.push('  Serial.print("Gas: "); Serial.print(gasPpm); Serial.println(" ppm");');
    if (mqDo) body.push('  bool gasAlarm = digitalRead(MQ_DO) == LOW; // DO LOW = gas >= threshold');
  }
  if (pump) {
    if (water) {
      body.push('  // Fill while water level is low, stop when high');
      body.push('  analogWrite(PUMP_PIN, waterPercent < 70 ? 220 : 0);');
    } else if (switchIn) {
      body.push('  analogWrite(PUMP_PIN, switchOn ? 220 : 0);');
    } else {
      body.push('  analogWrite(PUMP_PIN, 200); // pump running ~80%');
    }
  }


  if (maxComp) {
    body.push('  long irValue = particleSensor.getIR();');
    body.push('  if (irValue < 5000) {');
    body.push('    Serial.println("No finger on sensor");');
    body.push('  } else if (checkForBeat(irValue)) {');
    body.push('    Serial.print("Beat! BPM: ");');
    body.push('    Serial.print(particleSensor.getBPM());');
    body.push('    Serial.print("  SpO2: ");');
    body.push('    Serial.print(particleSensor.getSpO2());');
    body.push('    Serial.println(" %");');
    body.push('  }');
  }
  if (nrfComp) {
    if (nrfIsReceiver) {
      body.push('  if (radio.available()) {');
      body.push('    int received = 0;');
      body.push('    radio.read(&received, sizeof(received));');
      body.push('    Serial.print("Radio received: ");');
      body.push('    Serial.println(received);');
      body.push('  }');
    } else {
      body.push('  radioCounter++;');
      body.push('  bool sent = radio.write(&radioCounter, sizeof(radioCounter));');
      body.push('  Serial.print("Radio sent: ");');
      body.push('  Serial.print(radioCounter);');
      body.push('  Serial.println(sent ? " (ACK)" : " (no ACK - partner radio?)");');
    }
  }
  if (gy87Comp) {
    body.push('  // GY-87: tilt the module on the canvas and watch these change');
    body.push('  sensors_event_t accel, gyro, temp;');
    body.push('  mpu.getEvent(&accel, &gyro, &temp);');
    body.push('  Serial.print("Accel m/s2 X:"); Serial.print(accel.acceleration.x);');
    body.push('  Serial.print(" Y:"); Serial.print(accel.acceleration.y);');
    body.push('  Serial.print(" Z:"); Serial.println(accel.acceleration.z);');
    body.push('  Serial.print("Gyro rad/s X:"); Serial.print(gyro.gyro.x);');
    body.push('  Serial.print(" Y:"); Serial.print(gyro.gyro.y);');
    body.push('  Serial.print(" Z:"); Serial.println(gyro.gyro.z);');
    body.push('  Serial.print("Heading deg:"); Serial.println(compass.getHeading());');
    body.push('  Serial.print("Pressure Pa:"); Serial.print(bmp.readPressure());');
    body.push('  Serial.print(" Temp C:"); Serial.print(bmp.readTemperature());');
    body.push('  Serial.print(" Altitude m:"); Serial.println(bmp.readAltitude());');
  }
  if (hc05Comp) {
    body.push('  // Bluetooth <-> Serial Monitor bridge: type in the monitor,');
    body.push('  // it leaves over Bluetooth; paired module bytes print here.');
    body.push('  while (bluetooth.available()) Serial.write(bluetooth.read());');
    body.push('  while (Serial.available()) bluetooth.write(Serial.read());');
  }

  // One driver for the LED, in priority order, so sections never fight.
  if (led) {
    if (mqAo && mqDo) {
      body.push('  digitalWrite(LED_PIN, gasAlarm ? HIGH : LOW);');
      if (buzzer) body.push('  if (gasAlarm) tone(BUZZER_PIN, 1200); else noTone(BUZZER_PIN);');
    } else if (micComp && micDo) {
      body.push('  // Clap to toggle the LED');
      body.push('  if (loud && !lastLoud) clapLightOn = !clapLightOn;');
      body.push('  lastLoud = loud;');
      body.push('  digitalWrite(LED_PIN, clapLightOn ? HIGH : LOW);');
    } else if (ir) {
      body.push('  digitalWrite(LED_PIN, obstacle ? HIGH : LOW);');
    } else if (flameDo) {
      body.push('  digitalWrite(LED_PIN, digitalRead(FLAME_DO) == LOW ? HIGH : LOW);');
    } else if (switchIn) {
      body.push('  digitalWrite(LED_PIN, switchOn ? HIGH : LOW);');
    } else if (trig && echo) {
      body.push('  if (distance < 15 && distance > 0) {');
      body.push('    digitalWrite(LED_PIN, HIGH);');
      if (buzzer) body.push('    tone(BUZZER_PIN, 1000);');
      body.push('  } else {');
      body.push('    digitalWrite(LED_PIN, LOW);');
      if (buzzer) body.push('    noTone(BUZZER_PIN);');
      body.push('  }');
    } else if (pir) {
      body.push('  digitalWrite(LED_PIN, motion == HIGH ? HIGH : LOW);');
    } else if (button) {
      body.push('  digitalWrite(LED_PIN, pressed ? HIGH : LOW);');
    } else if (ldr) {
      body.push('  digitalWrite(LED_PIN, lightLevel < 400 ? HIGH : LOW);');
    } else if (dht) {
      body.push('  digitalWrite(LED_PIN, tempC > 20 ? HIGH : LOW);');
    } else if (!servo) {
      body.push('  digitalWrite(LED_PIN, HIGH);');
      body.push('  delay(1000);');
      body.push('  digitalWrite(LED_PIN, LOW);');
      body.push('  delay(1000);');
    }
  } else if (buzzer && trig && echo) {
    body.push('  if (distance < 15 && distance > 0) {');
    body.push('    tone(BUZZER_PIN, 1000);');
    body.push('  } else {');
    body.push('    noTone(BUZZER_PIN);');
    body.push('  }');
  }

  if (relay) {
    if (pir) body.push('  digitalWrite(RELAY_PIN, motion == HIGH ? HIGH : LOW);');
    else if (trig && echo) body.push('  digitalWrite(RELAY_PIN, (distance < 15 && distance > 0) ? HIGH : LOW);');
    else if (button) body.push('  digitalWrite(RELAY_PIN, pressed ? HIGH : LOW);');
  }

  if (motor) {
    if (potComp && !servoComp) {
      body.push('  int motorSpeed = map(analogRead(POT_PIN), 0, 1023, 0, 255);');
      body.push('  analogWrite(MOTOR_PIN, motorSpeed);');
    } else {
      body.push('  analogWrite(MOTOR_PIN, 180); // ~70% speed');
    }
  }

  if (lcdComp) {
    body.push('  lcd.clear();');
    body.push('  lcd.setCursor(0, 0);');
    if (trig && echo) {
      body.push('  lcd.print("Distance cm:");');
      body.push('  lcd.setCursor(0, 1);');
      body.push('  lcd.print(distance);');
      if (servo) {
        body.push('  lcd.setCursor(8, 1);');
        body.push('  lcd.print(angle);');
      }
    } else if (dht) {
      body.push('  lcd.print("Temp C:");');
      body.push('  lcd.setCursor(0, 1);');
      body.push('  lcd.print(tempC);');
    } else {
      body.push('  lcd.print("STEAM Lab");');
    }
  }

  if (body.length === 0) {
    body.push('  Serial.println("System Running - Status OK");');
  }
  lines.push(...body);
  lines.push(servo && !ultrasonicComp && !potComp ? '  delay(15);' : '  delay(100);');
  lines.push('}');
  lines.push('');
  return lines.join('\n');
}
