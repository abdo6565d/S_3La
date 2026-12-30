import type {
  UnifiedRuleConfig,
  MultiStageTableConfig,
  LogicRule,
  RangeStage,
  ActuatorTargetAction,
  ComponentOption,
  ActionMapping
} from '../types/ruleEngine.ts';
import { parseMissionIntent } from './promptIntentParser.ts';

export const COMPONENT_CATALOG: Record<string, ComponentOption> = {
  'ds18b20': {
    id: 'ds18b20',
    name: 'DS18B20 Temperature Sensor',
    role: 'sensor',
    unit: '°C',
    defaultMin: 10,
    defaultMax: 60,
    defaultThreshold: 30,
    allowedOperators: ['between', '>', '>=', '<', '<=']
  },
  'ultrasonic': {
    id: 'ultrasonic',
    name: 'HC-SR04 Ultrasonic Distance',
    role: 'sensor',
    unit: 'cm',
    defaultMin: 2,
    defaultMax: 120,
    defaultThreshold: 15,
    allowedOperators: ['<', '<=', '>', '>=', 'between']
  },
  'ldr': {
    id: 'ldr',
    name: 'LDR Ambient Light Sensor',
    role: 'sensor',
    unit: 'Lux (0-1023)',
    defaultMin: 0,
    defaultMax: 1023,
    defaultThreshold: 400,
    allowedOperators: ['<', '<=', '>', '>=', 'dark', 'between']
  },
  'push-button': {
    id: 'push-button',
    name: 'Push Button Switch',
    role: 'sensor',
    allowedOperators: ['pressed', '==']
  },
  'pir-sensor': {
    id: 'pir-sensor',
    name: 'PIR Motion Detector',
    role: 'sensor',
    allowedOperators: ['motion', '==']
  },
  'water-level': {
    id: 'water-level',
    name: 'Water Level Depth Sensor',
    role: 'sensor',
    unit: '%',
    defaultMin: 0,
    defaultMax: 100,
    defaultThreshold: 70,
    allowedOperators: ['>', '>=', '<', '<=', 'between']
  },
  'potentiometer': {
    id: 'potentiometer',
    name: 'Analog Potentiometer',
    role: 'sensor',
    unit: 'ADC (0-1023)',
    defaultMin: 0,
    defaultMax: 1023,
    defaultThreshold: 512,
    allowedOperators: ['>', '>=', '<', '<=', 'between']
  },
  'soil-moisture': {
    id: 'soil-moisture',
    name: 'Soil Moisture Sensor',
    role: 'sensor',
    unit: '%',
    defaultMin: 0,
    defaultMax: 100,
    defaultThreshold: 40,
    allowedOperators: ['<', '<=', 'dry', '>', '>=', 'between']
  },
  'gas-sensor': {
    id: 'gas-sensor',
    name: 'MQ-2 Gas / Smoke Sensor',
    role: 'sensor',
    unit: 'PPM',
    defaultMin: 50,
    defaultMax: 800,
    defaultThreshold: 350,
    allowedOperators: ['>', '>=', 'gas_alert', 'between']
  },
  // Actuators
  'led': {
    id: 'led',
    name: 'Indicator LED',
    role: 'actuator',
    allowedActions: ['ON', 'OFF']
  },
  'buzzer': {
    id: 'buzzer',
    name: 'Piezo Buzzer Alarm',
    role: 'actuator',
    allowedActions: ['TONE', 'NO_TONE', 'ON', 'OFF']
  },
  'servo-motor': {
    id: 'servo-motor',
    name: 'SG90 Micro Servo',
    role: 'actuator',
    allowedActions: ['SET_ANGLE']
  },
  'dc-motor': {
    id: 'dc-motor',
    name: 'DC Motor / Fan',
    role: 'actuator',
    allowedActions: ['PWM_SPEED', 'ON', 'OFF']
  },
  'relay': {
    id: 'relay',
    name: '5V Relay Switch',
    role: 'actuator',
    allowedActions: ['ON', 'OFF']
  }
};

/**
 * Creates default rule config tailored to selected components and intent
 */
export function buildDefaultRuleConfig(
  selectedIds: string[],
  intent: string = '',
  ledColors: string[] = ['Red', 'Green', 'Blue'],
  componentCounts: Record<string, number> = {}
): UnifiedRuleConfig {
  // If user provided a mission prompt, extract the exact conditions, thresholds, and mappings
  if (intent && intent.trim()) {
    try {
      const parsed = parseMissionIntent(intent);
      if (parsed.ruleConfig && (parsed.ruleConfig.actionMappings?.length || parsed.ruleConfig.rangeTable?.stages?.length)) {
        // The intent parser only knows what the text mentions. A starter
        // template may select actuators the intent never names (Radar Sonar
        // selects an LED its intent omits, and its Blue LED differs from the
        // parser's default Green) — without this, generated code drives
        // PIN_LED_GREEN, which is never declared, and the LED never lights.
        const selected = new Set(selectedIds);
        const palette = ledColors.length > 0 ? ledColors : ['Red'];
        const normalizeActions = (actions: ActuatorTargetAction[] = []): ActuatorTargetAction[] =>
          actions.map(act => {
            if (act.targetCompId.startsWith('led-')) {
              const color = act.targetCompId.replace('led-', '');
              if (!palette.some(c => c.toLowerCase() === color.toLowerCase())) {
                return { ...act, targetCompId: `led-${palette[0]}` };
              }
            }
            return act;
          });
        const actionMappings = (parsed.ruleConfig.actionMappings || []).map(mapping => {
          const thenActions = normalizeActions(mapping.thenActions);
          const elseActions = normalizeActions(mapping.elseActions);
          const has = (list: ActuatorTargetAction[], prefix: string) =>
            list.some(a => a.targetCompId === prefix || a.targetCompId.startsWith(`${prefix}-`));
          if (selected.has('led') && !has(thenActions, 'led')) {
            thenActions.push({ targetCompId: `led-${palette[0]}`, actionType: 'ON' });
            if (!has(elseActions, 'led')) elseActions.push({ targetCompId: `led-${palette[0]}`, actionType: 'OFF' });
          }
          if (selected.has('servo-motor') && !has(thenActions, 'servo-motor')) {
            thenActions.push({ targetCompId: 'servo-motor', actionType: 'SET_ANGLE', paramValue: 90 });
            if (!has(elseActions, 'servo-motor')) elseActions.push({ targetCompId: 'servo-motor', actionType: 'SET_ANGLE', paramValue: 0 });
          }
          if (selected.has('buzzer') && !has(thenActions, 'buzzer')) {
            thenActions.push({ targetCompId: 'buzzer', actionType: 'TONE', paramValue: 1000 });
            if (!has(elseActions, 'buzzer')) elseActions.push({ targetCompId: 'buzzer', actionType: 'NO_TONE' });
          }
          return { ...mapping, thenActions, elseActions };
        });
        return { ...parsed.ruleConfig, actionMappings };
      }
    } catch (e) {
      console.warn("Could not parse mission intent", e);
    }
  }

  const selectedSet = new Set(selectedIds);
  const lowerIntent = intent.toLowerCase();

  // If intent mentions buzzer/alarm, ensure buzzer is included in available set
  if (lowerIntent.includes('buzzer') || lowerIntent.includes('alarm') || lowerIntent.includes('beep') || lowerIntent.includes('sound')) {
    selectedSet.add('buzzer');
  }
  if (lowerIntent.includes('temp') || lowerIntent.includes('ds18b20')) {
    selectedSet.add('ds18b20');
  }
  if (lowerIntent.includes('led')) {
    selectedSet.add('led');
  }

  const hasTemp = selectedSet.has('ds18b20');
  const hasLED = selectedSet.has('led');
  const hasBuzzer = selectedSet.has('buzzer');
  const hasUltrasonic = selectedSet.has('ultrasonic');
  const hasLDR = selectedSet.has('ldr');
  const hasButton = selectedSet.has('push-button');
  const hasServo = selectedSet.has('servo-motor');
  const hasRelay = selectedSet.has('relay');

  const ledCount = Math.max(1, Math.min(8, componentCounts['led'] || ledColors.length || 3));
  const effectiveColors = ledColors.slice(0, ledCount);
  while (effectiveColors.length < ledCount) {
    const palette = ['Red', 'Green', 'Blue', 'Yellow', 'White', 'Orange'];
    effectiveColors.push(palette[effectiveColors.length % palette.length]);
  }

  // 1. If DS18B20 is selected: configure the Multi-Stage Range Table by default
  if (hasTemp) {
    const stages: RangeStage[] = [];

    // Parse ranges from intent if present (e.g. 20-30 red, 31-40 green, 41-50 blue)
    const rangeRegex = /(?:(?:from|between)\s*)?(\d+(?:\.\d+)?)\s*(?:-|to|\.\.|and)\s*(\d+(?:\.\d+)?)\s*(?:\(([^)]*)\)|:([^\n,]+)|(?:(?:light\s*up|turn\s*on)\s*([a-zA-Z]+))|([a-zA-Z]+(?:\s*led)?))?/gi;
    let match;
    const parsed: Array<{ min: number; max: number; color?: string }> = [];
    while ((match = rangeRegex.exec(intent)) !== null) {
      const v1 = parseFloat(match[1]);
      const v2 = parseFloat(match[2]);
      const text = match[0].toLowerCase();
      const detectedColor = ['red', 'green', 'blue', 'yellow', 'white', 'orange'].find(c => text.includes(c));
      parsed.push({
        min: Math.min(v1, v2),
        max: Math.max(v1, v2),
        color: detectedColor ? (detectedColor.charAt(0).toUpperCase() + detectedColor.slice(1)) : undefined
      });
    }

    const defaultBands = [
      { min: 20.0, max: 30.0, label: 'Range 1 (20°C - 30°C)' },
      { min: 31.0, max: 40.0, label: 'Range 2 (31°C - 40°C)' },
      { min: 41.0, max: 50.0, label: 'Range 3 (41°C - 50°C [High Alert])' }
    ];

    effectiveColors.forEach((color, idx) => {
      const p = parsed[idx];
      const def = defaultBands[idx] || { min: 20.0 + idx * 10, max: 29.0 + idx * 10, label: `Range ${idx + 1}` };
      const min = p ? p.min : def.min;
      const max = p ? p.max : def.max;
      const stageLabel = `${min}°C - ${max}°C (${color} LED${(hasBuzzer && idx === effectiveColors.length - 1) ? ' + Buzzer' : ''})`;

      const actions: ActuatorTargetAction[] = [];
      // Turn this LED ON, others OFF
      effectiveColors.forEach((c) => {
        actions.push({
          targetCompId: `led-${c}`,
          actionType: c === color ? 'ON' : 'OFF'
        });
      });

      // If buzzer exists, sound buzzer on highest range (or >= 41°C)
      if (hasBuzzer) {
        actions.push({
          targetCompId: 'buzzer',
          actionType: (idx === effectiveColors.length - 1 || min >= 40.0) ? 'TONE' : 'NO_TONE',
          paramValue: 1000
        });
      }

      stages.push({
        id: `stage-${idx + 1}`,
        label: stageLabel,
        min,
        max,
        actions
      });
    });

    // Fallback actions: when temperature is outside all ranges
    const fallbackActions: ActuatorTargetAction[] = effectiveColors.map(c => ({
      targetCompId: `led-${c}`,
      actionType: 'OFF'
    }));
    if (hasBuzzer) {
      fallbackActions.push({ targetCompId: 'buzzer', actionType: 'NO_TONE' });
    }

    const rangeTable: MultiStageTableConfig = {
      enabled: true,
      sensorId: 'ds18b20',
      unit: '°C',
      stages,
      fallbackActions
    };

    const defaultMappings: ActionMapping[] = [
      {
        id: 'map-temp-overheat',
        name: 'Overheat Temperature Alert',
        enabled: true,
        sensorId: 'ds18b20',
        operator: '>',
        threshold1: 30.0,
        thenActions: [
          ...(hasLED ? [{ targetCompId: `led-${effectiveColors[0]}`, actionType: 'ON' as const }] : []),
          ...(hasBuzzer ? [{ targetCompId: 'buzzer', actionType: 'TONE' as const, paramValue: 1000 }] : [])
        ],
        elseActions: [
          ...(hasLED ? [{ targetCompId: `led-${effectiveColors[0]}`, actionType: 'OFF' as const }] : []),
          ...(hasBuzzer ? [{ targetCompId: 'buzzer', actionType: 'NO_TONE' as const }] : [])
        ]
      }
    ];

    if (effectiveColors.length > 1) {
      defaultMappings.push({
        id: 'map-temp-normal',
        name: 'Normal Safe Range',
        enabled: true,
        sensorId: 'ds18b20',
        operator: '<=',
        threshold1: 30.0,
        thenActions: [
          { targetCompId: `led-${effectiveColors[1]}`, actionType: 'ON' as const },
          { targetCompId: `led-${effectiveColors[0]}`, actionType: 'OFF' as const },
          ...(hasBuzzer ? [{ targetCompId: 'buzzer', actionType: 'NO_TONE' as const }] : [])
        ],
        elseActions: [
          { targetCompId: `led-${effectiveColors[1]}`, actionType: 'OFF' as const }
        ]
      });
    }

    return {
      mode: 'action_mappings',
      actionMappings: defaultMappings,
      rangeTable,
      rules: []
    };
  }

  // 2. Non-temperature projects: generate Action Mappings
  const defaultMappings: ActionMapping[] = [];

  if (hasUltrasonic) {
    defaultMappings.push({
      id: 'map-ultrasonic-1',
      name: 'Proximity Hazard Warning',
      enabled: true,
      sensorId: 'ultrasonic',
      operator: '<',
      threshold1: 15,
      thenActions: [
        ...(hasBuzzer ? [{ targetCompId: 'buzzer', actionType: 'TONE' as const, paramValue: 1000 }] : []),
        ...(hasLED ? [{ targetCompId: `led-${effectiveColors[0]}`, actionType: 'ON' as const }] : []),
        ...(hasServo ? [{ targetCompId: 'servo-motor', actionType: 'SET_ANGLE' as const, paramValue: 180 }] : [])
      ],
      elseActions: [
        ...(hasBuzzer ? [{ targetCompId: 'buzzer', actionType: 'NO_TONE' as const }] : []),
        ...(hasLED ? [{ targetCompId: `led-${effectiveColors[0]}`, actionType: 'OFF' as const }] : []),
        ...(hasServo ? [{ targetCompId: 'servo-motor', actionType: 'SET_ANGLE' as const, paramValue: 0 }] : [])
      ]
    });
  } else if (hasLDR) {
    defaultMappings.push({
      id: 'map-ldr-1',
      name: 'Automatic Night Illumination',
      enabled: true,
      sensorId: 'ldr',
      operator: '<',
      threshold1: 400,
      thenActions: [
        ...(hasRelay ? [{ targetCompId: 'relay', actionType: 'ON' as const }] : []),
        ...(hasLED ? [{ targetCompId: `led-${effectiveColors[0]}`, actionType: 'ON' as const }] : [])
      ],
      elseActions: [
        ...(hasRelay ? [{ targetCompId: 'relay', actionType: 'OFF' as const }] : []),
        ...(hasLED ? [{ targetCompId: `led-${effectiveColors[0]}`, actionType: 'OFF' as const }] : [])
      ]
    });
  } else if (hasButton) {
    defaultMappings.push({
      id: 'map-button-1',
      name: 'Push Button Trigger',
      enabled: true,
      sensorId: 'push-button',
      operator: 'pressed',
      threshold1: 0,
      thenActions: [
        ...(hasServo ? [{ targetCompId: 'servo-motor', actionType: 'SET_ANGLE' as const, paramValue: 180 }] : []),
        ...(hasLED ? [{ targetCompId: `led-${effectiveColors[0]}`, actionType: 'ON' as const }] : []),
        ...(hasBuzzer ? [{ targetCompId: 'buzzer', actionType: 'TONE' as const, paramValue: 1200 }] : [])
      ],
      elseActions: [
        ...(hasServo ? [{ targetCompId: 'servo-motor', actionType: 'SET_ANGLE' as const, paramValue: 0 }] : []),
        ...(hasLED ? [{ targetCompId: `led-${effectiveColors[0]}`, actionType: 'OFF' as const }] : []),
        ...(hasBuzzer ? [{ targetCompId: 'buzzer', actionType: 'NO_TONE' as const }] : [])
      ]
    });
  }

  return {
    mode: 'action_mappings',
    actionMappings: defaultMappings,
    rules: []
  };
}

/**
 * Compiles a structured UnifiedRuleConfig into pure, error-free C++ code lines for void loop()
 */
export function compileRuleConfigToCpp(
  config: UnifiedRuleConfig,
  assignedPins: Record<string, Record<string, string>>,
  effectiveLedColors: string[]
): string[] {
  const lines: string[] = [];

  // Helper to resolve Arduino C++ pin variable name
  const resolveTargetVar = (targetId: string): string => {
    if (targetId.startsWith('led-')) {
      const color = targetId.replace('led-', '').toUpperCase();
      return `PIN_LED_${color}`;
    }
    if (targetId === 'led') {
      const c = (effectiveLedColors[0] || 'RED').toUpperCase();
      return `PIN_LED_${c}`;
    }
    if (targetId === 'buzzer') return 'PIN_BUZZER';
    if (targetId === 'relay') return 'PIN_RELAY';
    if (targetId === 'servo-motor') return 'projectServo';
    if (targetId === 'dc-motor') return 'PIN_MOTOR_ENA';
    return targetId;
  };

  // Helper to compile an action list
  const compileActions = (actions: ActuatorTargetAction[], indent: string = '  '): string[] => {
    const actLines: string[] = [];
    actions.forEach(act => {
      const varName = resolveTargetVar(act.targetCompId);
      if (act.actionType === 'ON') {
        actLines.push(`${indent}digitalWrite(${varName}, HIGH);`);
      } else if (act.actionType === 'OFF') {
        actLines.push(`${indent}digitalWrite(${varName}, LOW);`);
      } else if (act.actionType === 'TONE') {
        const freq = act.paramValue || 1000;
        actLines.push(`${indent}tone(PIN_BUZZER, ${freq});`);
      } else if (act.actionType === 'NO_TONE') {
        actLines.push(`${indent}noTone(PIN_BUZZER);`);
      } else if (act.actionType === 'SET_ANGLE') {
        const angle = act.paramValue ?? 90;
        actLines.push(`${indent}projectServo.write(${angle});`);
      } else if (act.actionType === 'PWM_SPEED') {
        const pwm = act.paramValue ?? 255;
        actLines.push(`${indent}analogWrite(PIN_MOTOR_ENA, ${pwm});`);
      }
    });
    return actLines;
  };

  // Compile Action Mappings Mode (Primary user-defined mapping engine)
  if (config.mode === 'action_mappings' || (config.actionMappings && config.actionMappings.length > 0)) {
    const mappings = (config.actionMappings || []).filter(m => m.enabled);
    if (mappings.length > 0) {
      lines.push('// --- User-Defined Action Mapping Logic ---');
      mappings.forEach(mapping => {
        let condStr = 'false';
        const sensor = mapping.sensorId;
        const op = mapping.operator;
        const val1 = mapping.threshold1;
        const val2 = mapping.threshold2 ?? (val1 + 10);

        if (sensor === 'ds18b20') {
          if (op === 'between') {
            condStr = `(currentTempC >= ${val1.toFixed(1)} && currentTempC <= ${val2.toFixed(1)})`;
          } else if (op === '==') {
            condStr = `(abs(currentTempC - ${val1.toFixed(1)}) < 0.5)`;
          } else {
            condStr = `(currentTempC ${op} ${val1.toFixed(1)})`;
          }
        } else if (sensor === 'ultrasonic') {
          if (op === 'between') {
            condStr = `(distanceCm >= ${val1} && distanceCm <= ${val2})`;
          } else if (op === '<' || op === '<=') {
            condStr = `(distanceCm > 0 && distanceCm ${op} ${val1})`;
          } else {
            condStr = `(distanceCm ${op} ${val1})`;
          }
        } else if (sensor === 'ldr') {
          if (op === 'dark' || op === '<') {
            condStr = `(lightLevel < ${val1})`;
          } else {
            condStr = `(lightLevel ${op} ${val1})`;
          }
        } else if (sensor === 'push-button') {
          condStr = 'buttonPressed';
        } else if (sensor === 'pir-sensor') {
          condStr = 'motionDetected';
        } else {
          condStr = `(sensorVal ${op} ${val1})`;
        }

        lines.push(`// [Event Link]: ${mapping.name} (${sensor.toUpperCase()} ${op} ${val1})`);
        lines.push(`if (${condStr}) {`);
        lines.push(...compileActions(mapping.thenActions, '  '));
        if (mapping.elseActions && mapping.elseActions.length > 0) {
          lines.push('} else {');
          lines.push(...compileActions(mapping.elseActions, '  '));
        }
        lines.push('}');
      });
      return lines;
    }
  }

  // Compile Range Table Mode
  if (config.mode === 'range_table' && config.rangeTable && config.rangeTable.enabled) {
    const { sensorId, stages, fallbackActions } = config.rangeTable;
    const varName = sensorId === 'ds18b20' ? 'currentTempC' : (sensorId === 'ultrasonic' ? 'distanceCm' : 'sensorVal');

    lines.push(`// --- Deterministic Multi-Stage Logic Matrix (${sensorId.toUpperCase()}) ---`);
    stages.forEach((stage, idx) => {
      const isFirst = idx === 0;
      const kw = isFirst ? 'if' : '} else if';
      const cond = `${varName} >= ${stage.min.toFixed(1)} && ${varName} <= ${stage.max.toFixed(1)}`;

      lines.push(`${kw} (${cond}) {`);
      lines.push(`  // ${stage.label}`);
      lines.push(...compileActions(stage.actions, '  '));
    });

    lines.push('} else {');
    lines.push('  // Out-of-bounds fallback state');
    lines.push(...compileActions(fallbackActions, '  '));
    lines.push('}');
    return lines;
  }

  // Compile Discrete Rules Mode
  if (config.rules && config.rules.length > 0) {
    lines.push('// --- Deterministic Trigger-Action Rule Matrix ---');
    config.rules.filter(r => r.enabled).forEach(rule => {
      let condStr = 'false';
      if (rule.sensorId === 'ds18b20') {
        if (rule.operator === 'between') {
          condStr = `(currentTempC >= ${rule.threshold1.toFixed(1)} && currentTempC <= ${(rule.threshold2 ?? (rule.threshold1 + 10)).toFixed(1)})`;
        } else {
          condStr = `(currentTempC ${rule.operator} ${rule.threshold1.toFixed(1)})`;
        }
      } else if (rule.sensorId === 'ultrasonic') {
        if (rule.operator === 'between') {
          condStr = `(distanceCm >= ${rule.threshold1} && distanceCm <= ${(rule.threshold2 ?? (rule.threshold1 + 20))})`;
        } else {
          condStr = `(distanceCm > 0 && distanceCm ${rule.operator} ${rule.threshold1})`;
        }
      } else if (rule.sensorId === 'ldr') {
        if (rule.operator === 'dark') {
          condStr = `(lightLevel < ${rule.threshold1})`;
        } else {
          condStr = `(lightLevel ${rule.operator} ${rule.threshold1})`;
        }
      } else if (rule.sensorId === 'push-button') {
        condStr = 'buttonPressed';
      } else if (rule.sensorId === 'pir-sensor') {
        condStr = 'motionDetected';
      }

      lines.push(`// Rule: ${rule.name}`);
      lines.push(`if (${condStr}) {`);
      lines.push(...compileActions(rule.thenActions, '  '));
      if (rule.elseActions && rule.elseActions.length > 0) {
        lines.push('} else {');
        lines.push(...compileActions(rule.elseActions, '  '));
      }
      lines.push('}');
    });
  }

  return lines;
}
