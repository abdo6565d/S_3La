import type { UnifiedRuleConfig, ActionMapping, MultiStageTableConfig, RangeStage, ActuatorTargetAction, SensorOperator } from '../types/ruleEngine.ts';
import type { ResistorValueCount } from '../constants.ts';

export interface ParsedMission {
  componentIds: string[];
  componentCounts: Record<string, number>;
  ledColors: string[];
  resistorValueCounts: ResistorValueCount[];
  ruleConfig: UnifiedRuleConfig;
  primaryConditionSummary: string;
  primaryActionSummary: string;
  arduinoConditionCode: string;
  extractedThreshold?: number;
  extractedOperator?: string;
  sensorId?: string;
}

/**
 * Intelligent Natural Language Parser for STEAM Project Prompts
 * Extracts exact hardware components, threshold values, comparison operators, and actuator responses.
 */
export function parseMissionIntent(intent: string): ParsedMission {
  const lower = (intent || '').toLowerCase();
  const componentIdsSet = new Set<string>(['uno']); // Uno is always core

  // 1. HARDWARE COMPONENT DETECTION
  // --- Sensors ---
  let sensorId: string | undefined;

  // Ultrasonic / Sonar / Distance
  if (
    lower.includes('ultrasonic') || 
    lower.includes('hc-sr04') || 
    lower.includes('sonar') || 
    lower.includes('distance') || 
    lower.includes('proximity') || 
    lower.includes('obstacle') ||
    lower.includes('radar') ||
    /\b(\d+)\s*(?:cm|centimeter|m|meter|inch)\b/i.test(lower)
  ) {
    componentIdsSet.add('ultrasonic');
    componentIdsSet.add('breadboard');
    if (!sensorId) sensorId = 'ultrasonic';
  }

  // Temperature / DS18B20
  if (
    lower.includes('temp') || 
    lower.includes('ds18b20') || 
    lower.includes('celsius') ||
    lower.includes('°c') ||
    // Bare "degrees" is a servo angle ("servo to 90 degrees"), not temperature.
    /degrees?\s*(?:c\b|celsius)/i.test(lower) ||
    lower.includes('heat') || 
    lower.includes('thermal') ||
    lower.includes('weather') ||
    lower.includes('aquarium') ||
    lower.includes('overheat')
  ) {
    componentIdsSet.add('ds18b20');
    componentIdsSet.add('breadboard');
    if (!sensorId || sensorId === 'ultrasonic') sensorId = 'ds18b20';
  }

  // DHT11 Humidity & Temp
  if (lower.includes('dht') || lower.includes('humidity') || lower.includes('relative humidity')) {
    componentIdsSet.add('dht11');
    componentIdsSet.add('breadboard');
    if (!sensorId) sensorId = 'dht11';
  }

  // LDR Light Sensor
  if (
    lower.includes('ldr') || 
    lower.includes('photoresistor') || 
    lower.includes('photocell') || 
    lower.includes('light sensor') || 
    lower.includes('ambient light') || 
    lower.includes('night light') || 
    lower.includes('darkness') || 
    lower.includes('lux')
  ) {
    componentIdsSet.add('ldr');
    componentIdsSet.add('breadboard');
    if (!sensorId) sensorId = 'ldr';
  }

  // Push Button
  if (
    lower.includes('push button') || 
    lower.includes('button') || 
    lower.includes('tactile') || 
    lower.includes('switch') || 
    lower.includes('momentary') ||
    lower.includes('press')
  ) {
    componentIdsSet.add('push-button');
    componentIdsSet.add('breadboard');
    if (!sensorId) sensorId = 'push-button';
  }

  // PIR Motion Sensor
  if (
    lower.includes('pir') || 
    lower.includes('motion') || 
    lower.includes('movement') || 
    lower.includes('occupancy') || 
    lower.includes('intruder') ||
    lower.includes('presence')
  ) {
    componentIdsSet.add('pir-sensor');
    if (!sensorId) sensorId = 'pir-sensor';
  }

  // Gas / Smoke Sensor
  if (
    lower.includes('gas') || 
    lower.includes('smoke') || 
    lower.includes('mq-2') || 
    lower.includes('mq2') || 
    lower.includes('air quality') ||
    lower.includes('methane') ||
    lower.includes('ppm')
  ) {
    componentIdsSet.add('gas-sensor');
    if (!sensorId) sensorId = 'gas-sensor';
  }

  // Water Level Sensor
  if (
    lower.includes('water level') || 
    lower.includes('water depth') || 
    lower.includes('flood') || 
    lower.includes('overflow') || 
    lower.includes('liquid level')
  ) {
    componentIdsSet.add('water-level');
    if (!sensorId) sensorId = 'water-level';
  }

  // Soil Moisture Sensor
  if (
    lower.includes('soil') || 
    lower.includes('moisture') || 
    lower.includes('irrigation') || 
    lower.includes('plant watering')
  ) {
    componentIdsSet.add('soil-moisture');
    if (!sensorId) sensorId = 'soil-moisture';
  }

  // Potentiometer
  if (
    lower.includes('potentiometer') || 
    lower.includes('pot ') || 
    lower.includes('dial') || 
    lower.includes('knob') || 
    lower.includes('dimmer') ||
    lower.includes('rotary')
  ) {
    componentIdsSet.add('potentiometer');
    componentIdsSet.add('breadboard');
    if (!sensorId) sensorId = 'potentiometer';
  }

  // IR proximity
  if (lower.includes('ir sensor') || lower.includes('infrared') || lower.includes('line follower')) {
    componentIdsSet.add('ir-sensor');
    if (!sensorId) sensorId = 'ir-sensor';
  }

  // --- Actuators & Indicators ---
  // Buzzer
  if (
    lower.includes('buzzer') || 
    lower.includes('alarm') || 
    lower.includes('beep') || 
    lower.includes('siren') || 
    lower.includes('piezo') || 
    lower.includes('sound') || 
    lower.includes('tone') ||
    lower.includes('alert')
  ) {
    componentIdsSet.add('buzzer');
  }

  // Servo Motor
  if (
    lower.includes('servo') || 
    lower.includes('sg90') || 
    lower.includes('barrier') || 
    lower.includes('gate') || 
    lower.includes('angle') || 
    /\b\d+\s*deg(?:rees?)?\b/i.test(lower)
  ) {
    componentIdsSet.add('servo-motor');
  }

  // Relay Module
  if (
    lower.includes('relay') || 
    lower.includes('mains') || 
    lower.includes('appliance') || 
    lower.includes('solenoid') || 
    lower.includes('heater') || 
    lower.includes('high power')
  ) {
    componentIdsSet.add('relay');
  }

  // DC Motor / Fan
  if (
    lower.includes('dc motor') || 
    lower.includes('fan') || 
    lower.includes('pump') || 
    lower.includes('motor') && !lower.includes('servo')
  ) {
    componentIdsSet.add('dc-motor');
  }

  // 16x2 LCD
  if (
    lower.includes('lcd') || 
    lower.includes('screen') || 
    lower.includes('display') || 
    lower.includes('16x2') || 
    lower.includes('i2c display')
  ) {
    componentIdsSet.add('lcd-i2c');
  }

  // LED (explicitly or default output)
  const explicitLed = lower.includes('led') || lower.includes('light up') || lower.includes('illuminate') || lower.includes('flash') || lower.includes('blink') || lower.includes('lamp');
  if (explicitLed || (!componentIdsSet.has('buzzer') && !componentIdsSet.has('servo-motor') && !componentIdsSet.has('relay'))) {
    componentIdsSet.add('led');
    componentIdsSet.add('breadboard');
    componentIdsSet.add('resistor');
  }

  // 2. LED COUNTS & COLORS DETECTION
  const componentCounts: Record<string, number> = {};
  let detectedLedColors: string[] = [];

  // Color keywords in order of mention
  const standardColors = ['red', 'green', 'blue', 'yellow', 'white', 'orange'];
  const matches: { color: string; index: number }[] = [];
  standardColors.forEach(c => {
    let idx = lower.indexOf(c);
    while (idx !== -1) {
      const prev = idx === 0 ? ' ' : lower[idx - 1];
      const next = idx + c.length >= lower.length ? ' ' : lower[idx + c.length];
      if (/[\s\(\[\,\-\:\;\)\.\/]/.test(prev) && /[\s\(\[\,\-\:\;\)\.\/]/.test(next)) {
        matches.push({ color: c.charAt(0).toUpperCase() + c.slice(1), index: idx });
      }
      idx = lower.indexOf(c, idx + 1);
    }
  });
  matches.sort((a, b) => a.index - b.index);
  matches.forEach(m => {
    if (!detectedLedColors.includes(m.color)) {
      detectedLedColors.push(m.color);
    }
  });

  // Explicit count e.g. "3 leds", "2 leds"
  const countMatch = lower.match(/(\d+)\s*(?:rgb\s*)?leds?/i);
  let totalLeds = countMatch ? parseInt(countMatch[1], 10) : detectedLedColors.length || 1;
  totalLeds = Math.max(1, Math.min(8, totalLeds));

  if (detectedLedColors.length === 0) {
    if (componentIdsSet.has('ds18b20')) {
      detectedLedColors = ['Red', 'Green', 'Blue'].slice(0, totalLeds);
    } else if (componentIdsSet.has('buzzer')) {
      detectedLedColors = ['Red'];
    } else {
      detectedLedColors = ['Green'];
    }
  }

  while (detectedLedColors.length < totalLeds) {
    const palette = ['Red', 'Green', 'Blue', 'Yellow', 'White', 'Orange'];
    detectedLedColors.push(palette[detectedLedColors.length % palette.length]);
  }

  if (componentIdsSet.has('led')) {
    componentCounts['led'] = totalLeds;
  }

  // 3. EXACT NUMERICAL VALUES & CONDITIONS EXTRACTION
  let extractedThreshold: number | undefined;
  let extractedOperator: SensorOperator = '<';
  let extractedThreshold2: number | undefined;

  // Check for comparison operator words
  const isGreaterThan = /\b(greater\s*than|more\s*than|above|exceeds?|hotter\s*than|over|higher\s*than|rises?\s*above|surpasses?|>|>=)\b/i.test(lower);
  const isLessThan = /\b(less\s*than|below|under|closer\s*than|nearer\s*than|colder\s*than|darker\s*than|drops?\s*below|falls?\s*below|<|<=)\b/i.test(lower);
  const isEquals = /\b(equals?|reaches?|is\s*at|at\s*exactly|==)\b/i.test(lower);
  const isBetween = /\b(between|from)\s*(\d+(?:\.\d+)?)\s*(?:to|and|-)\s*(\d+(?:\.\d+)?)\b/i.exec(lower);

  if (isBetween) {
    extractedOperator = 'between';
    const v1 = parseFloat(isBetween[2]);
    const v2 = parseFloat(isBetween[3]);
    extractedThreshold = Math.min(v1, v2);
    extractedThreshold2 = Math.max(v1, v2);
  } else if (isGreaterThan) {
    extractedOperator = '>';
  } else if (isLessThan) {
    extractedOperator = '<';
  } else if (isEquals) {
    extractedOperator = '==';
  }

  // Extract explicit numerical values based on sensor type
  if (sensorId === 'ultrasonic' && !extractedThreshold) {
    // Only a number tied to a distance unit or a comparison phrase is a
    // threshold. Model names and servo angles are not: in "sweeping SG90
    // servo motor ... HC-SR04 ultrasonic" the old first-number match turned
    // SG90 into `distanceCm < 90`, the same 90 as servo.write(90).
    const scrubbed = lower
      .replace(/\b(?:sg90|hc-?sr04|dht11|dht22|ds18b20|mq-?2|l298n|28byj(?:-48)?|uln2003|hc-?05|16x2|tcs3200|mpu6050)\b/gi, ' ')
      .replace(/\b\d{1,3}\s*(?:deg|degrees?|°)\b/gi, ' ')
      .replace(/\bservo(?:\s+motor)?\s+(?:to\s+)?\d{1,3}\b/gi, 'servo')
      .replace(/\b[da]\d{1,2}\b/gi, ' ');
    const specificCm = scrubbed.match(/(\d+(?:\.\d+)?)\s*(?:cm|centimeters?)\b/i);
    const distMatch = scrubbed.match(/(?:closer\s*than|less\s*than|below|under|greater\s*than|more\s*than|above|distance\s*(?:of|is)?|<=|>=|<|>)\s*(\d+(?:\.\d+)?)/i);
    if (specificCm) {
      extractedThreshold = parseFloat(specificCm[1]);
    } else if (distMatch && parseFloat(distMatch[1]) > 0 && parseFloat(distMatch[1]) <= 400) {
      extractedThreshold = parseFloat(distMatch[1]);
    } else {
      extractedThreshold = 20; // Sensible default
    }
  } else if (sensorId === 'ds18b20' && !extractedThreshold) {
    // Look for e.g. "32C", "35 °c", "degrees", "above 30"
    const tempMatch = lower.match(/(\d+(?:\.\d+)?)\s*(?:°c|celsius|degrees?|deg|c)\b/i);
    const genericNumber = lower.match(/(?:above|exceeds?|over|below|colder\s*than|hotter\s*than|>|<)\s*(\d+(?:\.\d+)?)/i);
    if (tempMatch) {
      extractedThreshold = parseFloat(tempMatch[1]);
    } else if (genericNumber && parseFloat(genericNumber[1]) >= 0 && parseFloat(genericNumber[1]) <= 120) {
      extractedThreshold = parseFloat(genericNumber[1]);
    } else {
      extractedThreshold = 30.0;
    }
  } else if (sensorId === 'ldr' && !extractedThreshold) {
    // Look for light thresholds: e.g. "below 300", "< 400", "lux 250"
    const ldrMatch = lower.match(/(\d{2,4})\s*(?:lux|adc)?\b/i);
    if (ldrMatch) {
      extractedThreshold = parseInt(ldrMatch[1], 10);
    } else {
      extractedThreshold = 400;
    }
  } else if (sensorId === 'gas-sensor' && !extractedThreshold) {
    const gasMatch = lower.match(/(\d{2,4})\s*(?:ppm)?\b/i);
    extractedThreshold = gasMatch ? parseInt(gasMatch[1], 10) : 350;
    extractedOperator = '>';
  } else if (sensorId === 'water-level' && !extractedThreshold) {
    const waterMatch = lower.match(/(\d{1,3})\s*%/i);
    extractedThreshold = waterMatch ? parseInt(waterMatch[1], 10) : 70;
  } else if (sensorId === 'soil-moisture' && !extractedThreshold) {
    const soilMatch = lower.match(/(\d{1,3})\s*%/i);
    extractedThreshold = soilMatch ? parseInt(soilMatch[1], 10) : 40;
    extractedOperator = '<';
  }

  // Servo Angle extraction
  let extractedServoAngle = 90;
  const servoAngleMatch = lower.match(/(\d{1,3})\s*(?:deg|degrees?)\b/i);
  if (servoAngleMatch) {
    const val = parseInt(servoAngleMatch[1], 10);
    if (val >= 0 && val <= 180) extractedServoAngle = val;
  }

  // Fallback defaults if still undefined
  if (extractedThreshold === undefined) {
    if (sensorId === 'ultrasonic') extractedThreshold = 20;
    else if (sensorId === 'ds18b20') extractedThreshold = 30;
    else if (sensorId === 'ldr') extractedThreshold = 400;
    else if (sensorId === 'push-button') extractedOperator = 'pressed';
    else if (sensorId === 'pir-sensor') extractedOperator = 'motion';
    else extractedThreshold = 15;
  }

  // 4. CONSTRUCT RESISTORS
  const resistorValueCounts: ResistorValueCount[] = [];
  if (componentIdsSet.has('led')) {
    componentIdsSet.add('resistor');
    resistorValueCounts.push({
      value: '220Ω',
      count: totalLeds,
      label: 'LED Current Limiter'
    });
  }
  if (componentIdsSet.has('ds18b20')) {
    componentIdsSet.add('resistor');
    resistorValueCounts.push({
      value: '4.7kΩ',
      count: 1,
      label: 'DS18B20 1-Wire Pull-Up'
    });
  }
  if (componentIdsSet.has('ldr') || componentIdsSet.has('push-button')) {
    componentIdsSet.add('resistor');
    resistorValueCounts.push({
      value: '10kΩ',
      count: (componentIdsSet.has('ldr') ? 1 : 0) + (componentIdsSet.has('push-button') ? 1 : 0),
      label: 'Pull-Down / Voltage Divider'
    });
  }

  // 5. CONSTRUCT ACTION RESPONSES
  const thenActions: ActuatorTargetAction[] = [];
  const elseActions: ActuatorTargetAction[] = [];

  const primaryLedColor = detectedLedColors[0] || 'Red';
  const secondaryLedColor = detectedLedColors[1];

  if (componentIdsSet.has('buzzer')) {
    thenActions.push({ targetCompId: 'buzzer', actionType: 'TONE', paramValue: 1000 });
    elseActions.push({ targetCompId: 'buzzer', actionType: 'NO_TONE' });
  }

  if (componentIdsSet.has('led')) {
    thenActions.push({ targetCompId: `led-${primaryLedColor}`, actionType: 'ON' });
    elseActions.push({ targetCompId: `led-${primaryLedColor}`, actionType: 'OFF' });

    if (secondaryLedColor) {
      thenActions.push({ targetCompId: `led-${secondaryLedColor}`, actionType: 'OFF' });
      elseActions.push({ targetCompId: `led-${secondaryLedColor}`, actionType: 'ON' });
    }
  }

  if (componentIdsSet.has('servo-motor')) {
    thenActions.push({ targetCompId: 'servo-motor', actionType: 'SET_ANGLE', paramValue: extractedServoAngle });
    elseActions.push({ targetCompId: 'servo-motor', actionType: 'SET_ANGLE', paramValue: 0 });
  }

  if (componentIdsSet.has('relay')) {
    thenActions.push({ targetCompId: 'relay', actionType: 'ON' });
    elseActions.push({ targetCompId: 'relay', actionType: 'OFF' });
  }

  if (componentIdsSet.has('dc-motor')) {
    thenActions.push({ targetCompId: 'dc-motor', actionType: 'PWM_SPEED', paramValue: 255 });
    elseActions.push({ targetCompId: 'dc-motor', actionType: 'PWM_SPEED', paramValue: 0 });
  }

  // 6. BUILD ACTION MAPPING & RULE CONFIG
  const activeSensorId = sensorId || 'ultrasonic';
  const actionMapping: ActionMapping = {
    id: `map-${activeSensorId}-${Date.now().toString(36)}`,
    name: `${activeSensorId.toUpperCase()} Trigger Logic`,
    enabled: true,
    sensorId: activeSensorId,
    operator: extractedOperator,
    threshold1: extractedThreshold || 0,
    threshold2: extractedThreshold2,
    thenActions,
    elseActions
  };

  // Multi-stage temperature ranges if DS18B20 and multiple LEDs
  let rangeTable: MultiStageTableConfig | undefined;
  if (activeSensorId === 'ds18b20' && detectedLedColors.length >= 2) {
    const t = extractedThreshold || 30.0;
    const stages: RangeStage[] = [
      {
        id: 'stage-low',
        label: `Safe Range (< ${t}°C)`,
        min: 0,
        max: t - 0.1,
        actions: [
          { targetCompId: `led-${detectedLedColors[1] || 'Green'}`, actionType: 'ON' },
          { targetCompId: `led-${primaryLedColor}`, actionType: 'OFF' },
          ...(componentIdsSet.has('buzzer') ? [{ targetCompId: 'buzzer', actionType: 'NO_TONE' as const }] : [])
        ]
      },
      {
        id: 'stage-high',
        label: `Alert Range (>= ${t}°C)`,
        min: t,
        max: 80.0,
        actions: [
          { targetCompId: `led-${primaryLedColor}`, actionType: 'ON' },
          { targetCompId: `led-${detectedLedColors[1] || 'Green'}`, actionType: 'OFF' },
          ...(componentIdsSet.has('buzzer') ? [{ targetCompId: 'buzzer', actionType: 'TONE' as const, paramValue: 1000 }] : [])
        ]
      }
    ];

    rangeTable = {
      enabled: true,
      sensorId: 'ds18b20',
      unit: '°C',
      stages,
      fallbackActions: [
        { targetCompId: `led-${primaryLedColor}`, actionType: 'OFF' },
        ...(componentIdsSet.has('buzzer') ? [{ targetCompId: 'buzzer', actionType: 'NO_TONE' as const }] : [])
      ]
    };
  }

  const ruleConfig: UnifiedRuleConfig = {
    mode: 'action_mappings',
    actionMappings: [actionMapping],
    rangeTable,
    rules: []
  };

  // 7. ARDUINO C++ CONDITION CODE & SUMMARIES
  let arduinoConditionCode = 'true';
  let primaryConditionSummary = '';

  if (activeSensorId === 'ultrasonic') {
    if (extractedOperator === '<') {
      arduinoConditionCode = `(distanceCm > 0 && distanceCm < ${extractedThreshold}.0)`;
      primaryConditionSummary = `Distance < ${extractedThreshold}cm`;
    } else if (extractedOperator === '>') {
      arduinoConditionCode = `(distanceCm > ${extractedThreshold}.0)`;
      primaryConditionSummary = `Distance > ${extractedThreshold}cm`;
    } else if (extractedOperator === 'between') {
      arduinoConditionCode = `(distanceCm >= ${extractedThreshold}.0 && distanceCm <= ${extractedThreshold2}.0)`;
      primaryConditionSummary = `Distance between ${extractedThreshold}cm and ${extractedThreshold2}cm`;
    } else {
      arduinoConditionCode = `(distanceCm > 0 && distanceCm < ${extractedThreshold}.0)`;
      primaryConditionSummary = `Distance < ${extractedThreshold}cm`;
    }
  } else if (activeSensorId === 'ds18b20') {
    if (extractedOperator === '>') {
      arduinoConditionCode = `currentTempC >= ${extractedThreshold}.0`;
      primaryConditionSummary = `Temperature >= ${extractedThreshold}°C`;
    } else if (extractedOperator === '<') {
      arduinoConditionCode = `currentTempC <= ${extractedThreshold}.0`;
      primaryConditionSummary = `Temperature <= ${extractedThreshold}°C`;
    } else if (extractedOperator === 'between') {
      arduinoConditionCode = `(currentTempC >= ${extractedThreshold}.0 && currentTempC <= ${extractedThreshold2}.0)`;
      primaryConditionSummary = `Temperature between ${extractedThreshold}°C and ${extractedThreshold2}°C`;
    } else {
      arduinoConditionCode = `currentTempC >= ${extractedThreshold}.0`;
      primaryConditionSummary = `Temperature >= ${extractedThreshold}°C`;
    }
  } else if (activeSensorId === 'ldr') {
    if (extractedOperator === '<') {
      arduinoConditionCode = `lightLevel < ${extractedThreshold}`;
      primaryConditionSummary = `Ambient Light < ${extractedThreshold} Lux (Dark)`;
    } else {
      arduinoConditionCode = `lightLevel > ${extractedThreshold}`;
      primaryConditionSummary = `Ambient Light > ${extractedThreshold} Lux (Bright)`;
    }
  } else if (activeSensorId === 'push-button') {
    arduinoConditionCode = `buttonPressed == true`;
    primaryConditionSummary = `Push Button Pressed`;
  } else if (activeSensorId === 'pir-sensor') {
    arduinoConditionCode = `motionDetected == true`;
    primaryConditionSummary = `PIR Motion Detected`;
  } else if (activeSensorId === 'gas-sensor') {
    arduinoConditionCode = `gasPpm > ${extractedThreshold}`;
    primaryConditionSummary = `Smoke / Gas > ${extractedThreshold} PPM`;
  } else if (activeSensorId === 'water-level') {
    arduinoConditionCode = `waterPercent > ${extractedThreshold}`;
    primaryConditionSummary = `Water Level > ${extractedThreshold}%`;
  } else if (activeSensorId === 'soil-moisture') {
    arduinoConditionCode = `soilMoisture < ${extractedThreshold}`;
    primaryConditionSummary = `Soil Moisture < ${extractedThreshold}% (Dry)`;
  } else {
    arduinoConditionCode = `(millis() % 2000 < 1000)`;
    primaryConditionSummary = `Periodic 1s Interval`;
  }

  const primaryActionSummary = thenActions.map(a => {
    if (a.targetCompId === 'buzzer') return 'Buzzer [TONE]';
    if (a.targetCompId.startsWith('led')) return `${a.targetCompId.replace('led-', '')} LED [ON]`;
    if (a.targetCompId === 'servo-motor') return `Servo [${a.paramValue}°]`;
    if (a.targetCompId === 'relay') return 'Relay [ENERGIZED]';
    if (a.targetCompId === 'dc-motor') return 'Motor [RUN]';
    return `${a.targetCompId} [${a.actionType}]`;
  }).join(' + ') || 'Indicator ON';

  return {
    componentIds: Array.from(componentIdsSet),
    componentCounts,
    ledColors: detectedLedColors,
    resistorValueCounts,
    ruleConfig,
    primaryConditionSummary,
    primaryActionSummary,
    arduinoConditionCode,
    extractedThreshold,
    extractedOperator,
    sensorId: activeSensorId
  };
}
