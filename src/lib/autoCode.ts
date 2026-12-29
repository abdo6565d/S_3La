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

export interface AutoCodeComponent {
  id: string;
  defId: string;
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
    case 'resistor-220':
    case 'resistor-10k':
      return [['pin-a', 'pin-b']];
    case 'breadboard-half':
      return [
        ['rail-top-pos', 'rail-bot-pos'],
        ['rail-top-neg', 'rail-bot-neg'],
      ];
    case 'push-button':
      return [
        ['pin-1a', 'pin-1b'],
        ['pin-2a', 'pin-2b'],
      ];
    case 'arduino-uno':
      return [
        ['gnd-top', 'gnd-1'],
        ['gnd-1', 'gnd-2'],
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
  if (servo || dht || ds18 || lcdComp) lines.push('');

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
  lines.push('');

  if (servo) lines.push('Servo circuitServo;');
  if (dht) lines.push('DHT dht(DHTPIN, DHTTYPE);');
  if (ds18) {
    lines.push('OneWire oneWire(ONE_WIRE_BUS);');
    lines.push('DallasTemperature sensors(&oneWire);');
  }
  if (lcdComp) lines.push('LiquidCrystal_I2C lcd(0x27, 16, 2);');
  if (servo && !ultrasonicComp && !potComp) {
    lines.push('int servoAngle = 0;');
    lines.push('int servoStep = 1;');
  }
  if (servo || dht || ds18 || lcdComp) lines.push('');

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

  // One driver for the LED, in priority order, so sections never fight.
  if (led) {
    if (trig && echo) {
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
