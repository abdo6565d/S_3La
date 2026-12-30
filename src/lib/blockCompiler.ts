import type { CodeBlock, BlockExpr, BlockValidationWarning } from '../types/blockCoding';

// ============================================================================
// VALIDATION ENGINE
// Detects:
// 1. Unreachable blocks (e.g. statements outside setup/loop lifecycles)
// 2. Syntax-violating connection chains (e.g. digital read in constant variable context,
//    statement block inside condition slot, invalid non-PWM pin usage, type mismatch)
// 3. Hardware physical range violations (e.g. servo angle 0-180, distance > 0, PWM 0-255)
// ============================================================================
export function validateBlockTree(blocks: CodeBlock[]): BlockValidationWarning[] {
  const warnings: BlockValidationWarning[] = [];
  const UNO_PWM_PINS = ['3', '5', '6', '9', '10', '11'];
  const UNO_ANALOG_PINS = ['A0', 'A1', 'A2', 'A3', 'A4', 'A5'];

  // Check 1: Top-level Unreachable Blocks
  // Any statement/action block at the root level outside setup/loop is unreachable and invalid in Arduino runtime
  for (const block of blocks) {
    if (block.type !== 'event_setup' && block.type !== 'event_loop') {
      warnings.push({
        blockId: block.id,
        field: 'placement',
        message: 'Unreachable Block: This block is floating outside Arduino setup() or loop() lifecycles and cannot execute.',
        severity: 'error',
        errorType: 'unreachable_block',
        actionText: 'Move Inside Loop',
        suggestedValue: 'move_to_loop'
      });
    }
  }

  // Recursive inspect inside block hierarchies
  function inspect(block: CodeBlock, parentBlock?: CodeBlock, contextSlot?: string) {
    // ------------------------------------------------------------------------
    // Syntax Violation Check: Variable Assignment Type Mismatch
    // (e.g., placing a digital read block into a variable assignment context that expects a constant)
    // ------------------------------------------------------------------------
    if (block.type === 'var_set') {
      const isConstContext = block.params.isConstant === true || block.params.expectConstant === true || block.params.mode === 'const';
      const assignedVal = block.params.value;
      const assignedSource = block.params.sourceType;

      const isDynamicSource = assignedSource === 'digital_read' || 
                              assignedSource === 'analog_read' || 
                              assignedSource === 'sensor_read' || 
                              (typeof assignedVal === 'string' && (assignedVal.includes('digitalRead') || assignedVal.includes('analogRead') || assignedVal.includes('readUltrasonic')));

      if (isConstContext && isDynamicSource) {
        warnings.push({
          blockId: block.id,
          field: 'isConstant',
          message: 'Syntax Violation: Placing a digital/analog read block into a variable assignment context that expects a constant (const int) violates C++ static initialization rules. Constants require a compile-time numeric literal.',
          severity: 'error',
          errorType: 'type_mismatch',
          suggestedValue: false,
          actionText: 'Convert to Dynamic Variable'
        });
      }

      if (!block.params.varName || block.params.varName.trim() === '') {
        warnings.push({
          blockId: block.id,
          field: 'varName',
          message: 'Syntax Error: Variable identifier name cannot be empty.',
          severity: 'error',
          errorType: 'syntax_violation',
          suggestedValue: 'sensorVal',
          actionText: 'Set Name'
        });
      }
    }

    // ------------------------------------------------------------------------
    // Syntax Violation Check: Action Statement inside Condition Slot
    // If an action statement (e.g. servo write, delay, digitalWrite) was connected
    // into a condition slot
    // ------------------------------------------------------------------------
    if (contextSlot === 'condition') {
      const isStatement = [
        'io_digital_write', 'io_analog_write', 'control_wait', 'actuator_servo_angle',
        'actuator_led', 'actuator_buzzer_tone', 'actuator_buzzer_stop', 'actuator_relay',
        'actuator_dc_motor', 'actuator_lcd_i2c', 'serial_print'
      ].includes(block.type);

      if (isStatement) {
        warnings.push({
          blockId: block.id,
          field: 'contextSlot',
          message: `Syntax Violation: Statement block "${block.type}" cannot be used as a conditional boolean expression in an IF branch.`,
          severity: 'error',
          errorType: 'syntax_violation',
          suggestedValue: 'remove'
        });
      }
    }

    // ------------------------------------------------------------------------
    // Syntax Violation Check: Non-PWM Pin assigned to analogWrite (PWM output)
    // ------------------------------------------------------------------------
    if (block.type === 'io_analog_write' || block.type === 'actuator_dc_motor') {
      const pinStr = String(block.params.pin || '');
      const cleanPin = pinStr.replace('D', '');
      if (cleanPin && !UNO_PWM_PINS.includes(cleanPin)) {
        warnings.push({
          blockId: block.id,
          field: 'pin',
          message: `Hardware Pin Syntax Error: Pin D${cleanPin} does not support PWM (analogWrite). Arduino Uno PWM pins are limited to D3, D5, D6, D9, D10, D11.`,
          severity: 'error',
          errorType: 'syntax_violation',
          suggestedValue: '9',
          actionText: 'Switch to D9 (PWM)'
        });
      }

      const val = Number(block.params.value ?? block.params.speed);
      if (isNaN(val) || val < 0 || val > 255) {
        warnings.push({
          blockId: block.id,
          field: 'value',
          message: `Analog PWM value (${val}) exceeds 8-bit timer register bounds (0 - 255).`,
          severity: 'error',
          errorType: 'hardware_range',
          suggestedValue: Math.max(0, Math.min(255, isNaN(val) ? 128 : val)),
          actionText: 'Clamp to 0-255'
        });
      }
    }

    // ------------------------------------------------------------------------
    // Syntax Violation Check: Analog Read on Digital Pin
    // ------------------------------------------------------------------------
    if (block.type === 'io_analog_read') {
      const pinStr = String(block.params.pin || '');
      if (pinStr && !UNO_ANALOG_PINS.includes(pinStr)) {
        warnings.push({
          blockId: block.id,
          field: 'pin',
          message: `Syntax Error: analogRead() requires an ADC channel (A0 - A5). Pin ${pinStr} is a digital pin.`,
          severity: 'error',
          errorType: 'syntax_violation',
          suggestedValue: 'A0',
          actionText: 'Set Pin A0'
        });
      }
    }

    // ------------------------------------------------------------------------
    // Hardware Physical Range Validations
    // ------------------------------------------------------------------------
    // Servo angle validation: 0 - 180 degrees
    if (block.type === 'actuator_servo_angle') {
      const angle = Number(block.params.angle);
      if (isNaN(angle)) {
        warnings.push({
          blockId: block.id,
          field: 'angle',
          message: 'Servo angle must be a valid integer.',
          severity: 'error',
          errorType: 'hardware_range',
          suggestedValue: 90,
          actionText: 'Fix to 90°'
        });
      } else if (angle < 0) {
        warnings.push({
          blockId: block.id,
          field: 'angle',
          message: `Servo angle (${angle}°) cannot be negative. Standard hobby servos are restricted to 0° - 180°.`,
          severity: 'error',
          errorType: 'hardware_range',
          suggestedValue: 0,
          actionText: 'Clamp to 0°'
        });
      } else if (angle > 180) {
        warnings.push({
          blockId: block.id,
          field: 'angle',
          message: `Servo angle (${angle}°) exceeds mechanical stop limit (180°). Driving beyond 180° will strip plastic gears.`,
          severity: 'error',
          errorType: 'hardware_range',
          suggestedValue: 180,
          actionText: 'Clamp to 180°'
        });
      }
    }

    // Ultrasonic distance threshold validation: distance > 0 cm (HC-SR04: 2 - 400 cm)
    if (block.type === 'sensor_ultrasonic' || (block.type === 'control_if' && block.params.sensorType === 'ultrasonic') || (block.type === 'control_if_else' && block.params.sensorType === 'ultrasonic')) {
      const dist = Number(block.params.threshold ?? block.params.distance);
      if (dist !== undefined && !isNaN(dist)) {
        if (dist <= 0) {
          warnings.push({
            blockId: block.id,
            field: 'threshold',
            message: `Ultrasonic distance threshold (${dist} cm) must be > 0. Speed of sound reflection requires at least 2 cm.`,
            severity: 'error',
            errorType: 'hardware_range',
            suggestedValue: 20,
            actionText: 'Set to 20 cm'
          });
        } else if (dist > 400) {
          warnings.push({
            blockId: block.id,
            field: 'threshold',
            message: `Distance threshold (${dist} cm) exceeds HC-SR04 maximum sensing reach (~400 cm).`,
            severity: 'warning',
            errorType: 'hardware_range',
            suggestedValue: 100,
            actionText: 'Set to 100 cm'
          });
        }
      }
    }

    // Buzzer Tone Frequency: 20 - 20,000 Hz
    if (block.type === 'actuator_buzzer_tone' || block.type === 'actuator_speaker') {
      const freq = Number(block.params.frequency);
      if (isNaN(freq) || freq < 20 || freq > 20000) {
        warnings.push({
          blockId: block.id,
          field: 'frequency',
          message: `Audio tone frequency (${freq} Hz) is outside human audible spectrum (20 Hz - 20,000 Hz).`,
          severity: 'warning',
          errorType: 'hardware_range',
          suggestedValue: 1000,
          actionText: 'Set 1000 Hz'
        });
      }
    }

    // Stepper Motor Speed / Steps
    if (block.type === 'actuator_stepper_motor') {
      const speed = Number(block.params.speed ?? 10);
      if (speed <= 0 || speed > 60) {
        warnings.push({
          blockId: block.id,
          field: 'speed',
          message: `28BYJ-48 Stepper speed (${speed} RPM) is out of recommended range (1 - 30 RPM). Higher values cause motor slip.`,
          severity: 'warning',
          errorType: 'hardware_range',
          suggestedValue: 15,
          actionText: 'Set 15 RPM'
        });
      }
    }

    // Delay duration ms >= 0
    if (block.type === 'control_wait') {
      const ms = Number(block.params.ms);
      if (isNaN(ms) || ms < 0) {
        warnings.push({
          blockId: block.id,
          field: 'ms',
          message: `Delay time (${ms} ms) cannot be negative.`,
          severity: 'error',
          errorType: 'syntax_violation',
          suggestedValue: 100,
          actionText: 'Set 100 ms'
        });
      }
    }

    // Recursive traversal through children and else branches
    if (block.children) {
      block.children.forEach(c => inspect(c, block, 'statement'));
    }
    if (block.elseChildren) {
      block.elseChildren.forEach(c => inspect(c, block, 'statement'));
    }
  }

  blocks.forEach(b => inspect(b, undefined, 'root'));
  return warnings;
}

// ============================================================================
// GENERATE DEFAULT BLOCKS FOR ALL BUILDER COMPONENTS
// Supports every component from POPULAR_COMPONENTS in custom builder
// ============================================================================
export function generateDefaultBlocks(
  selectedComponentIds: string[],
  ledColors: string[] = ['Red']
): CodeBlock[] {
  const b = (obj: CodeBlock): CodeBlock => obj;

  const has = (id: string) => selectedComponentIds.includes(id);

  const setupChildren: CodeBlock[] = [];
  const loopChildren: CodeBlock[] = [];

  // Setup Serial Monitor
  setupChildren.push(b({
    id: 'setup-serial',
    type: 'serial_print',
    category: 'variables',
    params: { text: 'Arduino Microcontroller Ready!', newline: true }
  }));

  // Setup Hardware Pinmodes & Initializers for all components
  if (has('led')) {
    setupChildren.push(b({
      id: 'setup-led',
      type: 'io_pin_mode',
      category: 'pins',
      params: { pin: '13', mode: 'OUTPUT' }
    }));
  }
  if (has('buzzer')) {
    setupChildren.push(b({
      id: 'setup-buzzer',
      type: 'io_pin_mode',
      category: 'pins',
      params: { pin: '8', mode: 'OUTPUT' }
    }));
  }
  if (has('relay')) {
    setupChildren.push(b({
      id: 'setup-relay',
      type: 'io_pin_mode',
      category: 'pins',
      params: { pin: '7', mode: 'OUTPUT' }
    }));
  }
  if (has('push-button')) {
    setupChildren.push(b({
      id: 'setup-btn',
      type: 'io_pin_mode',
      category: 'pins',
      params: { pin: '2', mode: 'INPUT_PULLUP' }
    }));
  }
  if (has('laser')) {
    setupChildren.push(b({
      id: 'setup-laser',
      type: 'io_pin_mode',
      category: 'pins',
      params: { pin: '4', mode: 'OUTPUT' }
    }));
  }
  if (has('vibrator')) {
    setupChildren.push(b({
      id: 'setup-vib',
      type: 'io_pin_mode',
      category: 'pins',
      params: { pin: '5', mode: 'OUTPUT' }
    }));
  }
  if (has('pump-motor')) {
    setupChildren.push(b({
      id: 'setup-pump',
      type: 'io_pin_mode',
      category: 'pins',
      params: { pin: '7', mode: 'OUTPUT' }
    }));
  }
  if (has('lcd-i2c')) {
    setupChildren.push(b({
      id: 'setup-lcd',
      type: 'actuator_lcd_i2c',
      category: 'actuators',
      params: { text: 'System Online', row: 0, col: 0 }
    }));
  }

  // --- Dynamic Loop Logic based on selected components ---

  // 1. Ultrasonic + Servo Barrier Gate
  if (has('ultrasonic') && has('servo-motor')) {
    loopChildren.push(b({
      id: 'loop-ultra-servo-if',
      type: 'control_if_else',
      category: 'control',
      params: {
        sensorType: 'ultrasonic',
        trigPin: '9',
        echoPin: '10',
        operator: '<',
        threshold: 20,
        unit: 'cm'
      },
      children: [
        b({
          id: 'action-servo-open',
          type: 'actuator_servo_angle',
          category: 'actuators',
          params: { pin: '6', angle: 90 },
          comment: 'Obstacle detected: Rotate servo barrier to 90°'
        }),
        ...(has('led') ? [b({
          id: 'action-led-on',
          type: 'actuator_led',
          category: 'actuators',
          params: { pin: '13', state: 'HIGH' }
        })] : []),
        ...(has('buzzer') ? [b({
          id: 'action-tone-on',
          type: 'actuator_buzzer_tone',
          category: 'actuators',
          params: { pin: '8', frequency: 1200, duration: 200 }
        })] : [])
      ],
      elseChildren: [
        b({
          id: 'action-servo-close',
          type: 'actuator_servo_angle',
          category: 'actuators',
          params: { pin: '6', angle: 0 },
          comment: 'Clear path: Return servo to 0°'
        }),
        ...(has('led') ? [b({
          id: 'action-led-off',
          type: 'actuator_led',
          category: 'actuators',
          params: { pin: '13', state: 'LOW' }
        })] : [])
      ]
    }));
    loopChildren.push(b({
      id: 'loop-delay',
      type: 'control_wait',
      category: 'control',
      params: { ms: 60 }
    }));
  }
  // 2. DHT11 Temp & Humidity + LCD Display or LED
  else if (has('dht11')) {
    loopChildren.push(b({
      id: 'loop-dht11-read',
      type: 'sensor_dht11',
      category: 'sensors',
      params: { pin: '2', readType: 'temperature' }
    }));
    if (has('lcd-i2c')) {
      loopChildren.push(b({
        id: 'loop-lcd-dht',
        type: 'actuator_lcd_i2c',
        category: 'actuators',
        params: { text: 'Temp: 24C Hum: 55%', row: 0, col: 0 }
      }));
    }
    loopChildren.push(b({
      id: 'loop-dht-delay',
      type: 'control_wait',
      category: 'control',
      params: { ms: 1000 }
    }));
  }
  // 3. MPU6050 Motion / Gyroscope
  else if (has('mpu6050')) {
    loopChildren.push(b({
      id: 'loop-mpu-read',
      type: 'sensor_mpu6050',
      category: 'sensors',
      params: { axis: 'pitch' }
    }));
    loopChildren.push(b({
      id: 'loop-mpu-delay',
      type: 'control_wait',
      category: 'control',
      params: { ms: 100 }
    }));
  }
  // 4. Gas MQ-2 Smoke Alert
  else if (has('gas-sensor')) {
    loopChildren.push(b({
      id: 'loop-gas-if',
      type: 'control_if_else',
      category: 'control',
      params: {
        sensorType: 'gas_mq2',
        pin: 'A0',
        operator: '>',
        threshold: 350
      },
      children: [
        ...(has('buzzer') ? [b({
          id: 'gas-alarm-buzzer',
          type: 'actuator_buzzer_tone',
          category: 'actuators',
          params: { pin: '8', frequency: 2000, duration: 300 }
        })] : []),
        ...(has('relay') ? [b({
          id: 'gas-fan-relay',
          type: 'actuator_relay',
          category: 'actuators',
          params: { pin: '7', state: 'HIGH' }
        })] : [])
      ],
      elseChildren: [
        ...(has('buzzer') ? [b({
          id: 'gas-mute-buzzer',
          type: 'actuator_buzzer_stop',
          category: 'actuators',
          params: { pin: '8' }
        })] : [])
      ]
    }));
  }
  // 5. Stepper Motor
  else if (has('stepper-motor')) {
    loopChildren.push(b({
      id: 'loop-stepper-move',
      type: 'actuator_stepper_motor',
      category: 'actuators',
      params: { steps: 512, speed: 15, direction: 'CW' }
    }));
    loopChildren.push(b({
      id: 'loop-stepper-wait',
      type: 'control_wait',
      category: 'control',
      params: { ms: 1000 }
    }));
  }
  // 6. Ultrasonic alone
  else if (has('ultrasonic')) {
    loopChildren.push(b({
      id: 'loop-ultra-if',
      type: 'control_if_else',
      category: 'control',
      params: {
        sensorType: 'ultrasonic',
        trigPin: '9',
        echoPin: '10',
        operator: '<',
        threshold: 15,
        unit: 'cm'
      },
      children: [
        ...(has('led') ? [b({
          id: 'action-led-on',
          type: 'actuator_led',
          category: 'actuators',
          params: { pin: '13', state: 'HIGH' }
        })] : []),
        ...(has('buzzer') ? [b({
          id: 'action-tone-on',
          type: 'actuator_buzzer_tone',
          category: 'actuators',
          params: { pin: '8', frequency: 1000, duration: 200 }
        })] : [])
      ],
      elseChildren: [
        ...(has('led') ? [b({
          id: 'action-led-off',
          type: 'actuator_led',
          category: 'actuators',
          params: { pin: '13', state: 'LOW' }
        })] : [])
      ]
    }));
  }
  // 7. DS18B20 Temp
  else if (has('ds18b20')) {
    loopChildren.push(b({
      id: 'loop-temp-if',
      type: 'control_if_else',
      category: 'control',
      params: {
        sensorType: 'temp_ds18b20',
        pin: '2',
        operator: '>',
        threshold: 30,
        unit: '°C'
      },
      children: [
        ...(has('led') ? [b({
          id: 'action-led-on',
          type: 'actuator_led',
          category: 'actuators',
          params: { pin: '13', state: 'HIGH' }
        })] : []),
        ...(has('buzzer') ? [b({
          id: 'action-tone-on',
          type: 'actuator_buzzer_tone',
          category: 'actuators',
          params: { pin: '8', frequency: 1000, duration: 300 }
        })] : [])
      ],
      elseChildren: [
        ...(has('led') ? [b({
          id: 'action-led-off',
          type: 'actuator_led',
          category: 'actuators',
          params: { pin: '13', state: 'LOW' }
        })] : [])
      ]
    }));
    loopChildren.push(b({
      id: 'loop-temp-delay',
      type: 'control_wait',
      category: 'control',
      params: { ms: 500 }
    }));
  }
  // 8. LDR Dark Light
  else if (has('ldr')) {
    loopChildren.push(b({
      id: 'loop-ldr-if',
      type: 'control_if_else',
      category: 'control',
      params: {
        sensorType: 'ldr',
        pin: 'A0',
        operator: '<',
        threshold: 400,
        unit: 'lux'
      },
      children: [
        ...(has('led') ? [b({
          id: 'action-led-on',
          type: 'actuator_led',
          category: 'actuators',
          params: { pin: '13', state: 'HIGH' }
        })] : []),
        ...(has('relay') ? [b({
          id: 'action-relay-on',
          type: 'actuator_relay',
          category: 'actuators',
          params: { pin: '7', state: 'HIGH' }
        })] : [])
      ],
      elseChildren: [
        ...(has('led') ? [b({
          id: 'action-led-off',
          type: 'actuator_led',
          category: 'actuators',
          params: { pin: '13', state: 'LOW' }
        })] : [])
      ]
    }));
  }
  // 9. Push Button
  else if (has('push-button')) {
    loopChildren.push(b({
      id: 'loop-btn-if',
      type: 'control_if_else',
      category: 'control',
      params: {
        sensorType: 'button',
        pin: '2',
        operator: '==',
        threshold: 'LOW',
        unit: ''
      },
      children: [
        ...(has('led') ? [b({
          id: 'action-led-on',
          type: 'actuator_led',
          category: 'actuators',
          params: { pin: '13', state: 'HIGH' }
        })] : [])
      ],
      elseChildren: [
        ...(has('led') ? [b({
          id: 'action-led-off',
          type: 'actuator_led',
          category: 'actuators',
          params: { pin: '13', state: 'LOW' }
        })] : [])
      ]
    }));
  }
  // 10. 2-Axis Joystick
  else if (has('joystick')) {
    loopChildren.push(b({
      id: 'loop-joy-read',
      type: 'sensor_joystick',
      category: 'sensors',
      params: { axis: 'X' }
    }));
    if (has('servo-motor')) {
      loopChildren.push(b({
        id: 'loop-joy-servo',
        type: 'actuator_servo_angle',
        category: 'actuators',
        params: { pin: '6', angle: 90 },
        comment: 'Position servo based on joystick'
      }));
    }
    loopChildren.push(b({
      id: 'loop-joy-wait',
      type: 'control_wait',
      category: 'control',
      params: { ms: 50 }
    }));
  }
  // 11. Water Level / Soil Moisture + Pump or Relay
  else if (has('water-level') || has('soil-moisture')) {
    const isWater = has('water-level');
    loopChildren.push(b({
      id: 'loop-level-if',
      type: 'control_if_else',
      category: 'control',
      params: {
        sensorType: isWater ? 'water_level' : 'soil_moisture',
        pin: 'A0',
        operator: '<',
        threshold: 300,
        unit: 'adc'
      },
      children: [
        ...(has('pump-motor') ? [b({
          id: 'action-pump-on',
          type: 'actuator_pump',
          category: 'actuators',
          params: { pin: '7', state: 'HIGH' }
        })] : has('relay') ? [b({
          id: 'action-relay-on',
          type: 'actuator_relay',
          category: 'actuators',
          params: { pin: '7', state: 'HIGH' }
        })] : has('led') ? [b({
          id: 'action-led-on',
          type: 'actuator_led',
          category: 'actuators',
          params: { pin: '13', state: 'HIGH' }
        })] : [])
      ],
      elseChildren: [
        ...(has('pump-motor') ? [b({
          id: 'action-pump-off',
          type: 'actuator_pump',
          category: 'actuators',
          params: { pin: '7', state: 'LOW' }
        })] : has('relay') ? [b({
          id: 'action-relay-off',
          type: 'actuator_relay',
          category: 'actuators',
          params: { pin: '7', state: 'LOW' }
        })] : has('led') ? [b({
          id: 'action-led-off',
          type: 'actuator_led',
          category: 'actuators',
          params: { pin: '13', state: 'LOW' }
        })] : [])
      ]
    }));
    loopChildren.push(b({
      id: 'loop-water-wait',
      type: 'control_wait',
      category: 'control',
      params: { ms: 500 }
    }));
  }
  // 12. PIR / IR Motion or Obstacle Sensor
  else if (has('pir-sensor') || has('ir-sensor')) {
    const isPir = has('pir-sensor');
    loopChildren.push(b({
      id: 'loop-motion-if',
      type: 'control_if_else',
      category: 'control',
      params: {
        sensorType: isPir ? 'pir' : 'ir',
        pin: '2',
        operator: '==',
        threshold: isPir ? 'HIGH' : 'LOW'
      },
      children: [
        ...(has('led') ? [b({
          id: 'action-led-alert',
          type: 'actuator_led',
          category: 'actuators',
          params: { pin: '13', state: 'HIGH' }
        })] : []),
        ...(has('buzzer') ? [b({
          id: 'action-buzzer-alert',
          type: 'actuator_buzzer_tone',
          category: 'actuators',
          params: { pin: '8', frequency: 1500, duration: 200 }
        })] : [])
      ],
      elseChildren: [
        ...(has('led') ? [b({
          id: 'action-led-quiet',
          type: 'actuator_led',
          category: 'actuators',
          params: { pin: '13', state: 'LOW' }
        })] : [])
      ]
    }));
    loopChildren.push(b({
      id: 'loop-motion-wait',
      type: 'control_wait',
      category: 'control',
      params: { ms: 100 }
    }));
  }
  // 13. DC Motor / Motor Driver
  else if (has('dc-motor') || has('motor-driver')) {
    loopChildren.push(b({
      id: 'loop-motor-run',
      type: has('motor-driver') ? 'actuator_motor_driver' : 'actuator_dc_motor',
      category: 'actuators',
      params: { speed: 200, direction: 'FORWARD', pin: '5' }
    }));
    loopChildren.push(b({
      id: 'loop-motor-wait',
      type: 'control_wait',
      category: 'control',
      params: { ms: 2000 }
    }));
  }
  // 14. Default LED blink
  else {
    loopChildren.push(b({
      id: 'default-led-on',
      type: 'io_digital_write',
      category: 'pins',
      params: { pin: '13', state: 'HIGH' }
    }));
    loopChildren.push(b({
      id: 'default-wait-1',
      type: 'control_wait',
      category: 'control',
      params: { ms: 1000 }
    }));
    loopChildren.push(b({
      id: 'default-led-off',
      type: 'io_digital_write',
      category: 'pins',
      params: { pin: '13', state: 'LOW' }
    }));
    loopChildren.push(b({
      id: 'default-wait-2',
      type: 'control_wait',
      category: 'control',
      params: { ms: 1000 }
    }));
  }

  return [
    b({
      id: 'root-setup',
      type: 'event_setup',
      category: 'events',
      params: {},
      children: setupChildren
    }),
    b({
      id: 'root-loop',
      type: 'event_loop',
      category: 'events',
      params: {},
      children: loopChildren
    })
  ];
}

// ============================================================================
// EXPRESSIONS
// A BlockExpr is a value that plugs into a block slot (assignment, condition,
// servo angle, motor speed...). It compiles to a plain Arduino C++ expression
// so the generated sketch runs on the same runtime as hand-written text code.
// ============================================================================
export function sanitizeIdentifier(name: any, fallback = 'value'): string {
  const clean = String(name ?? '').trim().replace(/[^A-Za-z0-9_]/g, '_');
  if (!clean || /^[0-9]/.test(clean)) return fallback;
  return clean;
}

export function sanitizePin(pin: any, fallback = '13'): string {
  const p = String(pin ?? '').trim().toUpperCase().replace(/^D(?=\d+$)/, '');
  if (/^A[0-5]$/.test(p)) return p;
  if (/^\d{1,2}$/.test(p)) return p;
  return fallback;
}

function sanitizeNumber(value: any, fallback = 0): string {
  const n = Number(value);
  return Number.isFinite(n) ? String(n) : String(fallback);
}

function escapeCppString(text: any): string {
  return String(text ?? '').replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\n/g, '\\n');
}

const MATH_OPS = ['+', '-', '*', '/', '%'];
const COMPARE_OPS = ['<', '>', '<=', '>=', '==', '!='];

export function expressionToCpp(expr: BlockExpr | undefined | null): string {
  if (!expr || typeof expr !== 'object') return '0';
  switch (expr.kind) {
    case 'number':
      return sanitizeNumber(expr.value, 0);
    case 'variable':
      return sanitizeIdentifier(expr.varName, 'value');
    case 'digitalRead':
      return `digitalRead(${sanitizePin(expr.pin, '2')})`;
    case 'analogRead':
      return `analogRead(${sanitizePin(expr.pin, 'A0')})`;
    case 'ultrasonic':
      return `readUltrasonicDistance(${sanitizePin(expr.trigPin, '9')}, ${sanitizePin(expr.echoPin, '10')})`;
    case 'dhtTemp':
      return 'dht.readTemperature()';
    case 'dhtHumidity':
      return 'dht.readHumidity()';
    case 'ds18Temp':
      // DS18B20 needs requestTemperatures() before the read; the compiler
      // emits that call right before any statement using this expression.
      return 'sensors.getTempCByIndex(0)';
    case 'math': {
      const op = MATH_OPS.includes(expr.op || '') ? expr.op : '+';
      return `(${expressionToCpp(expr.left)} ${op} ${expressionToCpp(expr.right)})`;
    }
    case 'compare': {
      const op = COMPARE_OPS.includes(expr.op || '') ? expr.op : '<';
      return `(${expressionToCpp(expr.left)} ${op} ${expressionToCpp(expr.right)})`;
    }
    case 'map':
      return `map(${expressionToCpp(expr.left)}, ${sanitizeNumber(expr.fromMin, 0)}, ${sanitizeNumber(expr.fromMax, 1023)}, ${sanitizeNumber(expr.toMin, 0)}, ${sanitizeNumber(expr.toMax, 255)})`;
    case 'constrain':
      return `constrain(${expressionToCpp(expr.left)}, ${sanitizeNumber(expr.min, 0)}, ${sanitizeNumber(expr.max, 255)})`;
    default:
      return '0';
  }
}

function exprUsesKind(expr: any, kind: string): boolean {
  if (!expr || typeof expr !== 'object') return false;
  if (expr.kind === kind) return true;
  return exprUsesKind(expr.left, kind) || exprUsesKind(expr.right, kind);
}

// ============================================================================
// ARDUINO C++ COMPILER FOR ALL COMPONENTS
// Compiles block AST into standard Arduino C++ (setup/loop, pinMode,
// digitalRead/Write, analogRead/Write, delay, Servo, DHT, OneWire/
// DallasTemperature, LiquidCrystal_I2C) for the same runtime as text code.
// - Variable declarations are hoisted to globals so setup/loop share them.
// - pinMode() calls are auto-generated in setup() for every pin a block uses
//   (explicit io_pin_mode blocks win, e.g. INPUT_PULLUP for a push button).
// - Sensor statement blocks assign into hoisted variables (distance, tempC,
//   humidity, val_<pin>, adc_<pin>) instead of re-declaring them each loop.
// ============================================================================
export function compileBlocksToCpp(blocks: CodeBlock[]): string {
  const includes = new Set<string>();
  const globals: string[] = [];
  const helperFunctions: string[] = [];

  let needsServo = false;
  let needsDallas = false;
  let needsUltrasonicHelper = false;
  let needsDHT = false;
  let needsLCD = false;
  let needsStepper = false;
  let needsMPU = false;
  let needsWire = false;
  let needsBluetooth = false;
  let needsDFPlayer = false;
  let needsRFID = false;
  let needsKeypad = false;
  let needsColor = false;
  let needsMAX30102 = false;

  let dhtPin = '2';
  let dsPin = '2';
  const servoPins: string[] = [];               // one Servo object per pin
  const pinModes = new Map<string, string>();    // pin -> mode (auto)
  const explicitPinModes = new Set<string>();    // pins with io_pin_mode block
  const declaredVars = new Map<string, string>();// name -> full declaration
  const assignedVars = new Map<string, string>();// name -> inferred type

  const servoNameFor = (pin: string): string => {
    const idx = servoPins.indexOf(pin);
    return idx <= 0 ? 'myServo' : `myServo${idx + 1}`;
  };
  const notePinMode = (pin: any, mode: string, fallback: string) => {
    const p = sanitizePin(pin, fallback);
    if (!pinModes.has(p)) pinModes.set(p, mode);
  };
  const noteAssigned = (name: string, type = 'int') => {
    if (!assignedVars.has(name)) assignedVars.set(name, type);
  };
  const inferType = (expr: any, rawValue: any): string => {
    if (expr?.kind === 'compare') return 'bool';
    if (exprUsesKind(expr, 'dhtTemp') || exprUsesKind(expr, 'dhtHumidity') || exprUsesKind(expr, 'ds18Temp')) return 'float';
    if (typeof rawValue === 'string' && /^-?\d+\.\d+$/.test(rawValue.trim())) return 'float';
    return 'int';
  };

  // Scan an expression tree for library + pin dependencies
  function scanExpr(expr: any) {
    if (!expr || typeof expr !== 'object') return;
    if (expr.kind === 'ultrasonic') {
      needsUltrasonicHelper = true;
      notePinMode(expr.trigPin, 'OUTPUT', '9');
      notePinMode(expr.echoPin, 'INPUT', '10');
    }
    if (expr.kind === 'dhtTemp' || expr.kind === 'dhtHumidity') needsDHT = true;
    if (expr.kind === 'ds18Temp') needsDallas = true;
    if (expr.kind === 'digitalRead') notePinMode(expr.pin, 'INPUT', '2');
    scanExpr(expr.left);
    scanExpr(expr.right);
  }

  // Scan block tree for library dependencies, pins and variables
  function scan(block: CodeBlock) {
    const p = block.params || {};
    Object.values(p).forEach(scanExpr);

    switch (block.type) {
      case 'actuator_servo_angle': {
        needsServo = true;
        const pin = sanitizePin(p.pin, '9');
        if (!servoPins.includes(pin)) servoPins.push(pin);
        break;
      }
      case 'sensor_temp_ds18b20':
        needsDallas = true;
        if (p.pin) dsPin = sanitizePin(p.pin, '2');
        noteAssigned(sanitizeIdentifier(p.varName, 'tempC'), 'float');
        break;
      case 'sensor_dht11':
        needsDHT = true;
        if (p.pin) dhtPin = sanitizePin(p.pin, '2');
        noteAssigned('tempC', 'float');
        noteAssigned('humidity', 'float');
        break;
      case 'sensor_ultrasonic':
        needsUltrasonicHelper = true;
        notePinMode(p.trigPin, 'OUTPUT', '9');
        notePinMode(p.echoPin, 'INPUT', '10');
        noteAssigned(sanitizeIdentifier(p.varName, 'distance'), 'long');
        break;
      case 'actuator_lcd_i2c':
        needsLCD = true; needsWire = true;
        break;
      case 'actuator_stepper_motor': needsStepper = true; break;
      case 'sensor_mpu6050': needsMPU = true; needsWire = true; break;
      case 'comm_bluetooth_hc05': needsBluetooth = true; break;
      case 'actuator_dfplayer': needsDFPlayer = true; break;
      case 'sensor_rfid': needsRFID = true; noteAssigned('rfidOk', 'bool'); break;
      case 'sensor_max30102': needsMAX30102 = true; noteAssigned('bpm'); noteAssigned('spo2'); noteAssigned('irValue', 'long'); break;
      case 'sensor_keypad': needsKeypad = true; noteAssigned('key'); break;
      case 'sensor_color_tcs3200':
        needsColor = true;
        notePinMode(p.s0Pin ?? '4', 'OUTPUT', '4'); notePinMode(p.s1Pin ?? '5', 'OUTPUT', '5');
        notePinMode(p.s2Pin ?? '6', 'OUTPUT', '6'); notePinMode(p.s3Pin ?? '7', 'OUTPUT', '7');
        notePinMode(p.outPin ?? '8', 'INPUT', '8');
        noteAssigned('redPulse', 'long'); noteAssigned('greenPulse', 'long'); noteAssigned('bluePulse', 'long');
        break;
      case 'actuator_rgb_led':
        notePinMode(p.rPin ?? '9', 'OUTPUT', '9'); notePinMode(p.gPin ?? '10', 'OUTPUT', '10'); notePinMode(p.bPin ?? '11', 'OUTPUT', '11');
        break;
      case 'io_pin_mode':
        explicitPinModes.add(sanitizePin(p.pin, '13'));
        break;
      case 'io_digital_write':
      case 'actuator_led':
      case 'actuator_relay':
      case 'actuator_laser':
      case 'actuator_pump':
        notePinMode(p.pin, 'OUTPUT', '13');
        break;
      case 'io_analog_write':
      case 'actuator_vibrator':
        notePinMode(p.pin, 'OUTPUT', '3');
        break;
      case 'actuator_dc_motor':
        notePinMode(p.pin, 'OUTPUT', '5');
        break;
      case 'actuator_motor_driver':
        notePinMode(p.in1Pin ?? '7', 'OUTPUT', '7'); notePinMode(p.in2Pin ?? '8', 'OUTPUT', '8');
        notePinMode(p.in3Pin ?? '12', 'OUTPUT', '12'); notePinMode(p.in4Pin ?? '13', 'OUTPUT', '13');
        notePinMode(p.enaPin ?? '5', 'OUTPUT', '5'); notePinMode(p.enbPin ?? '6', 'OUTPUT', '6');
        break;
      case 'actuator_buzzer_tone':
      case 'actuator_buzzer_stop':
      case 'actuator_speaker':
        notePinMode(p.pin, 'OUTPUT', '8');
        break;
      case 'io_digital_read':
      case 'sensor_button':
      case 'sensor_pir':
      case 'sensor_ir':
        notePinMode(p.pin, p.pullup ? 'INPUT_PULLUP' : 'INPUT', '2');
        noteAssigned(sanitizeIdentifier(p.varName, `val_${sanitizePin(p.pin, '2')}`));
        break;
      case 'io_analog_read':
      case 'sensor_ldr':
      case 'sensor_flex':
      case 'sensor_flame':
      case 'sensor_sound':
      case 'sensor_water_level':
      case 'sensor_soil_moisture':
      case 'sensor_gas_mq2':
      case 'sensor_potentiometer':
        noteAssigned(sanitizeIdentifier(p.varName, `adc_${sanitizePin(p.pin, 'A0')}`));
        break;
      case 'sensor_joystick':
        noteAssigned('joyX'); noteAssigned('joyY'); noteAssigned('joyBtn');
        notePinMode(p.swPin ?? '2', 'INPUT_PULLUP', '2');
        break;
      case 'sensor_switch':
        notePinMode(p.pin ?? '2', 'INPUT_PULLUP', '2');
        noteAssigned(sanitizeIdentifier(p.varName, 'switchOn'));
        break;
      case 'var_declare': {
        const name = sanitizeIdentifier(p.varName, 'value');
        const type = ['int', 'float', 'long', 'bool'].includes(p.varType) ? p.varType : 'int';
        const init = p.expr ? expressionToCpp(p.expr) : sanitizeNumber(p.value, 0);
        if (!declaredVars.has(name)) declaredVars.set(name, `${type} ${name} = ${init};`);
        break;
      }
      case 'var_set': {
        const name = sanitizeIdentifier(p.varName, 'value');
        if (p.isConstant === true || p.mode === 'const') {
          if (!declaredVars.has(name)) {
            declaredVars.set(name, `const int ${name} = ${sanitizeNumber(p.value, 0)};`);
          }
        } else {
          noteAssigned(name, inferType(p.expr, p.value));
        }
        break;
      }
      case 'op_math':
      case 'op_map':
      case 'op_constrain':
        noteAssigned(sanitizeIdentifier(p.varName, 'result'));
        break;
      case 'op_compare':
      case 'op_logic':
        noteAssigned(sanitizeIdentifier(p.varName, 'cmpResult'), 'bool');
        break;
      default:
        break;
    }

    // Legacy condition style (sensorType on if/while blocks)
    const sensorTypes = [p.sensorType, p.sensorType2];
    if (sensorTypes.includes('temp_ds18b20')) needsDallas = true;
    if (sensorTypes.includes('ultrasonic')) {
      needsUltrasonicHelper = true;
      notePinMode(p.trigPin, 'OUTPUT', '9');
      notePinMode(p.echoPin, 'INPUT', '10');
    }
    if (sensorTypes.includes('dht11')) needsDHT = true;
    if (p.pin && (sensorTypes.includes('button') || sensorTypes.includes('pir'))) {
      notePinMode(p.pin, 'INPUT', '2');
    }

    block.children?.forEach(scan);
    block.elseChildren?.forEach(scan);
  }
  blocks.forEach(scan);

  if (needsServo) {
    includes.add('#include <Servo.h>');
    servoPins.forEach((pin, i) => {
      globals.push(`Servo ${i === 0 ? 'myServo' : `myServo${i + 1}`}; // pin ${pin}`);
    });
  }
  if (needsDallas) {
    includes.add('#include <OneWire.h>');
    includes.add('#include <DallasTemperature.h>');
    globals.push(`OneWire oneWire(${dsPin});`);
    globals.push('DallasTemperature sensors(&oneWire);');
  }
  if (needsDHT) {
    includes.add('#include <DHT.h>');
    globals.push(`#define DHTPIN ${dhtPin}`);
    globals.push('#define DHTTYPE DHT11');
    globals.push('DHT dht(DHTPIN, DHTTYPE);');
  }
  if (needsWire) includes.add('#include <Wire.h>');
  if (needsLCD) {
    includes.add('#include <LiquidCrystal_I2C.h>');
    globals.push('LiquidCrystal_I2C lcd(0x27, 16, 2);');
  }
  if (needsStepper) {
    includes.add('#include <Stepper.h>');
    globals.push('const int stepsPerRevolution = 2048;');
    globals.push('Stepper myStepper(stepsPerRevolution, 8, 10, 9, 11);');
  }
  if (needsBluetooth) {
    includes.add('#include <SoftwareSerial.h>');
    globals.push('SoftwareSerial btSerial(10, 11); // RX, TX');
  }
  if (needsDFPlayer) {
    includes.add('#include <SoftwareSerial.h>');
    includes.add('#include <DFRobotDFPlayerMini.h>');
    globals.push('SoftwareSerial dfpSerial(10, 11); // RX, TX for DFPlayer Mini');
    globals.push('DFRobotDFPlayerMini dfPlayer;');
  }
  if (needsRFID) {
    includes.add('#include <SPI.h>');
    includes.add('#include <MFRC522.h>');
    globals.push('MFRC522 rfid(10, 9); // SS=D10, RST=D9, SCK=D13, MOSI=D11, MISO=D12, 3.3V');
  }
  if (needsMAX30102) {
    includes.add('#include <Wire.h>');
    includes.add('#include "MAX30105.h"');
    includes.add('#include "heartRate.h"');
    globals.push('MAX30105 particleSensor; // SDA=A4 SCL=A5');
  }
  if (needsKeypad) {
    includes.add('#include <Keypad.h>');
    globals.push("char keys[4][4] = {{'1','2','3','A'},{'4','5','6','B'},{'7','8','9','C'},{'*','0','#','D'}};");
    globals.push('byte rowPins[4] = {9, 8, 7, 6};');
    globals.push('byte colPins[4] = {5, 4, 3, 2};');
    globals.push('Keypad keypad = Keypad(makeKeymap(keys), rowPins, colPins, 4, 4);');
  }

  // Declared variables first, then auto-declared assignment targets
  declaredVars.forEach(decl => globals.push(decl));
  assignedVars.forEach((type, name) => {
    if (!declaredVars.has(name)) globals.push(`${type} ${name} = 0;`);
  });

  if (needsUltrasonicHelper) {
    helperFunctions.push(`// Ultrasonic HC-SR04 distance measurement in cm
long readUltrasonicDistance(int trigPin, int echoPin) {
  pinMode(trigPin, OUTPUT);
  pinMode(echoPin, INPUT);
  digitalWrite(trigPin, LOW);
  delayMicroseconds(2);
  digitalWrite(trigPin, HIGH);
  delayMicroseconds(10);
  digitalWrite(trigPin, LOW);
  long duration = pulseIn(echoPin, HIGH);
  if (duration == 0) return 400; // No echo or out of range
  return duration * 0.034 / 2;
}`);
  }

  // DS18B20 reads need a conversion request first; emit it before the
  // statement whenever one of the block's expressions reads the probe.
  function ds18Prelude(block: CodeBlock, indent: string): string[] {
    const uses = Object.values(block.params || {}).some(v => exprUsesKind(v, 'ds18Temp'));
    return uses ? [`${indent}sensors.requestTemperatures();`] : [];
  }

  function conditionToCpp(block: CodeBlock, indent: string, lines: string[]): string {
    const p = block.params || {};
    // New style: left <operator> right, both plug-in expressions
    if (p.left && typeof p.left === 'object') {
      lines.push(...ds18Prelude(block, indent));
      const op = COMPARE_OPS.includes(p.operator) ? p.operator : '<';
      const cond = `${expressionToCpp(p.left)} ${op} ${expressionToCpp(p.right)}`;
      return p.invertCondition ? `!(${cond})` : cond;
    }
    if (typeof p.conditionExpr === 'string' && p.conditionExpr.trim()) {
      return p.conditionExpr.trim();
    }
    // Legacy style: sensorType + threshold (+ optional second clause)
    const clause = (sensorType: string, operator: string, threshold: any, secondary: boolean): string => {
      const pinVal = sanitizePin(secondary ? (p.pin2 || 'A0') : (p.pin || 'A0'), 'A0');
      const op = COMPARE_OPS.includes(operator) ? operator : '<';
      const thresh = threshold !== undefined ? threshold : 20;
      switch (sensorType) {
        case 'ultrasonic': {
          const trig = sanitizePin(secondary ? (p.trigPin2 || '9') : (p.trigPin || '9'), '9');
          const echo = sanitizePin(secondary ? (p.echoPin2 || '10') : (p.echoPin || '10'), '10');
          const distVar = secondary ? 'distance2' : 'distance';
          lines.push(`${indent}long ${distVar} = readUltrasonicDistance(${trig}, ${echo});`);
          return `${distVar} ${op} ${sanitizeNumber(thresh, 20)}`;
        }
        case 'temp_ds18b20': {
          lines.push(`${indent}sensors.requestTemperatures();`);
          const tempVar = secondary ? 'currentTemp2' : 'currentTemp';
          lines.push(`${indent}float ${tempVar} = sensors.getTempCByIndex(0);`);
          return `${tempVar} ${op} ${sanitizeNumber(thresh, 30)}`;
        }
        case 'dht11':
          return `dht.readTemperature() ${op} ${sanitizeNumber(thresh, 30)}`;
        case 'gas_mq2':
        case 'ldr':
        case 'soil_moisture':
        case 'water_level':
        case 'analog_pin':
          return `analogRead(${pinVal}) ${op} ${sanitizeNumber(thresh, 400)}`;
        case 'button':
          return `digitalRead(${pinVal}) == ${thresh === 'HIGH' ? 'HIGH' : 'LOW'}`;
        case 'pir':
          return `digitalRead(${pinVal}) == ${thresh === 'LOW' ? 'LOW' : 'HIGH'}`;
        case 'digital_pin':
          return `digitalRead(${pinVal}) ${op} ${sanitizeNumber(thresh, 1)}`;
        case 'variable':
          return `${sanitizeIdentifier(secondary ? p.varName2 : p.varName, 'sensorVal')} ${op} ${sanitizeNumber(thresh, 20)}`;
        case 'custom':
          return secondary ? (p.customCondition2 || 'true') : (p.customCondition || 'true');
        default:
          return `true`;
      }
    };

    const st1 = p.sensorType || (p.customCondition ? 'custom' : 'ultrasonic');
    const cond1 = clause(st1, p.operator || '<', p.threshold ?? 20, false);
    let finalCond = cond1;
    if ((p.logicOp === 'AND' || p.logicOp === 'OR') && (p.sensorType2 || p.customCondition2)) {
      const opSymbol = p.logicOp === 'OR' ? '||' : '&&';
      const cond2 = clause(p.sensorType2 || 'ldr', p.operator2 || '<', p.threshold2 ?? 400, true);
      finalCond = `(${cond1}) ${opSymbol} (${cond2})`;
    }
    return p.invertCondition === true ? `!(${finalCond})` : finalCond;
  }

  function compileBlockList(blockList: CodeBlock[], indent: string): string[] {
    const lines: string[] = [];

    for (const b of blockList) {
      const p = b.params || {};
      if (b.comment) lines.push(`${indent}// ${b.comment}`);

      switch (b.type) {
        case 'io_digital_write':
        case 'actuator_led':
        case 'actuator_relay':
        case 'actuator_laser':
        case 'actuator_pump': {
          const state = p.expr
            ? `(${expressionToCpp(p.expr)} ? HIGH : LOW)`
            : (p.state === 'LOW' ? 'LOW' : 'HIGH');
          lines.push(`${indent}digitalWrite(${sanitizePin(p.pin, '13')}, ${state});`);
          break;
        }

        case 'io_digital_read':
        case 'sensor_button':
        case 'sensor_pir':
        case 'sensor_ir': {
          const pin = sanitizePin(p.pin, '2');
          lines.push(`${indent}${sanitizeIdentifier(p.varName, `val_${pin}`)} = digitalRead(${pin});`);
          break;
        }

        case 'io_analog_write':
        case 'actuator_vibrator': {
          const val = p.expr
            ? `constrain(${expressionToCpp(p.expr)}, 0, 255)`
            : String(Math.max(0, Math.min(255, Number(p.value ?? 128) || 0)));
          lines.push(`${indent}analogWrite(${sanitizePin(p.pin, '3')}, ${val});`);
          break;
        }

        case 'actuator_dc_motor': {
          const spd = p.expr
            ? `constrain(${expressionToCpp(p.expr)}, 0, 255)`
            : String(Math.max(0, Math.min(255, Number(p.speed ?? 200) || 0)));
          lines.push(`${indent}analogWrite(${sanitizePin(p.pin, '5')}, ${spd}); // DC motor speed`);
          break;
        }

        case 'actuator_motor_driver': {
          const spd = p.expr
            ? `constrain(${expressionToCpp(p.expr)}, 0, 255)`
            : String(Math.max(0, Math.min(255, Number(p.speed ?? 200) || 0)));
          const dir = p.direction || 'FORWARD';
          const in1 = sanitizePin(p.in1Pin ?? '7', '7'); const in2 = sanitizePin(p.in2Pin ?? '8', '8');
          const in3 = sanitizePin(p.in3Pin ?? '12', '12'); const in4 = sanitizePin(p.in4Pin ?? '13', '13');
          const ena = sanitizePin(p.enaPin ?? '5', '5'); const enb = sanitizePin(p.enbPin ?? '6', '6');
          if (dir === 'STOP') {
            lines.push(`${indent}analogWrite(${ena}, 0); analogWrite(${enb}, 0); // L298N stop both motors`);
          } else {
            lines.push(`${indent}digitalWrite(${in1}, ${dir === 'FORWARD' ? 'HIGH' : 'LOW'}); digitalWrite(${in2}, ${dir === 'FORWARD' ? 'LOW' : 'HIGH'}); analogWrite(${ena}, ${spd}); // motor A`);
            lines.push(`${indent}digitalWrite(${in3}, ${dir === 'FORWARD' ? 'HIGH' : 'LOW'}); digitalWrite(${in4}, ${dir === 'FORWARD' ? 'LOW' : 'HIGH'}); analogWrite(${enb}, ${spd}); // motor B`);
          }
          break;
        }

        case 'actuator_rgb_led': {
          const r = Math.max(0, Math.min(255, Number(p.r ?? 255) || 0));
          const g = Math.max(0, Math.min(255, Number(p.g ?? 90) || 0));
          const bch = Math.max(0, Math.min(255, Number(p.b ?? 0) || 0));
          lines.push(`${indent}analogWrite(${sanitizePin(p.rPin ?? '9', '9')}, ${r}); analogWrite(${sanitizePin(p.gPin ?? '10', '10')}, ${g}); analogWrite(${sanitizePin(p.bPin ?? '11', '11')}, ${bch}); // RGB mix`);
          break;
        }

        case 'io_analog_read':
        case 'sensor_ldr':
        case 'sensor_flex':
        case 'sensor_flame':
        case 'sensor_sound':
        case 'sensor_water_level':
        case 'sensor_soil_moisture':
        case 'sensor_gas_mq2':
        case 'sensor_potentiometer': {
          const pin = sanitizePin(p.pin, 'A0');
          lines.push(`${indent}${sanitizeIdentifier(p.varName, `adc_${pin}`)} = analogRead(${pin});`);
          break;
        }

        case 'io_pin_mode':
          lines.push(`${indent}pinMode(${sanitizePin(p.pin, '13')}, ${['INPUT', 'INPUT_PULLUP', 'OUTPUT'].includes(p.mode) ? p.mode : 'OUTPUT'});`);
          break;

        case 'control_wait': {
          const ms = p.expr ? expressionToCpp(p.expr) : sanitizeNumber(Math.max(0, Number(p.ms ?? 100) || 0), 100);
          lines.push(`${indent}delay(${ms});`);
          break;
        }

        case 'control_repeat': {
          const count = p.expr ? expressionToCpp(p.expr) : sanitizeNumber(Math.max(1, Number(p.count ?? 5) || 5), 5);
          const loopVar = sanitizeIdentifier(p.loopVar, 'i');
          lines.push(`${indent}for (int ${loopVar} = 0; ${loopVar} < ${count}; ${loopVar}++) {`);
          if (b.children?.length) lines.push(...compileBlockList(b.children, indent + '  '));
          lines.push(`${indent}}`);
          break;
        }

        case 'control_forever':
          lines.push(`${indent}while (true) {`);
          if (b.children?.length) lines.push(...compileBlockList(b.children, indent + '  '));
          lines.push(`${indent}}`);
          break;

        case 'control_while': {
          const cond = conditionToCpp(b, indent, lines);
          lines.push(`${indent}while (${cond}) {`);
          if (b.children?.length) lines.push(...compileBlockList(b.children, indent + '  '));
          lines.push(`${indent}}`);
          break;
        }

        case 'actuator_servo_angle': {
          const pin = sanitizePin(p.pin, '9');
          const angle = p.expr
            ? `constrain(${expressionToCpp(p.expr)}, 0, 180)`
            : String(Math.max(0, Math.min(180, Number(p.angle ?? 90) || 0)));
          lines.push(`${indent}${servoNameFor(pin)}.write(${angle});`);
          break;
        }

        case 'actuator_stepper_motor': {
          const steps = Number(p.steps ?? 512) || 0;
          const dir = p.direction === 'CCW' ? -1 : 1;
          lines.push(`${indent}myStepper.setSpeed(${sanitizeNumber(p.speed ?? 15, 15)});`);
          lines.push(`${indent}myStepper.step(${steps * dir});`);
          break;
        }

        case 'actuator_lcd_i2c': {
          if (p.action === 'clear') {
            lines.push(`${indent}lcd.clear();`);
          } else {
            lines.push(...ds18Prelude(b, indent));
            lines.push(`${indent}lcd.setCursor(${sanitizeNumber(p.col ?? 0, 0)}, ${sanitizeNumber(p.row ?? 0, 0)});`);
            lines.push(p.expr
              ? `${indent}lcd.print(${expressionToCpp(p.expr)});`
              : `${indent}lcd.print("${escapeCppString(p.text ?? '')}");`);
          }
          break;
        }

        case 'sensor_dht11':
          lines.push(`${indent}tempC = dht.readTemperature();`);
          lines.push(`${indent}humidity = dht.readHumidity();`);
          break;

        case 'sensor_mpu6050':
          lines.push(`${indent}Wire.beginTransmission(0x68);`);
          lines.push(`${indent}Wire.write(0x3B); // Accel start register`);
          lines.push(`${indent}Wire.endTransmission(false);`);
          lines.push(`${indent}Wire.requestFrom(0x68, 6, true);`);
          lines.push(`${indent}int16_t ax = Wire.read()<<8 | Wire.read();`);
          break;

        case 'sensor_joystick':
          lines.push(`${indent}joyX = analogRead(${sanitizePin(p.xPin ?? 'A0', 'A0')}); // centre ~512`);
          lines.push(`${indent}joyY = analogRead(${sanitizePin(p.yPin ?? 'A1', 'A1')});`);
          lines.push(`${indent}joyBtn = digitalRead(${sanitizePin(p.swPin ?? '2', '2')}); // LOW = pressed (INPUT_PULLUP)`);
          break;

        case 'sensor_switch':
          lines.push(`${indent}${sanitizeIdentifier(p.varName, 'switchOn')} = digitalRead(${sanitizePin(p.pin ?? '2', '2')}) == LOW; // ON/OFF switch to GND`);
          break;

        case 'sensor_rfid':
          lines.push(`${indent}rfidOk = false;`);
          lines.push(`${indent}if (rfid.PICC_IsNewCardPresent() && rfid.PICC_ReadCardSerial()) {`);
          lines.push(`${indent}  Serial.print("Card UID:");`);
          lines.push(`${indent}  for (byte i = 0; i < rfid.uid.size; i++) { Serial.print(" "); Serial.print(rfid.uid.uidByte[i], HEX); }`);
          lines.push(`${indent}  Serial.println();`);
          lines.push(`${indent}  rfidOk = true;`);
          lines.push(`${indent}  rfid.PICC_HaltA();`);
          lines.push(`${indent}}`);
          break;

        case 'sensor_max30102':
          lines.push(`${indent}irValue = particleSensor.getIR();`);
          lines.push(`${indent}bpm = particleSensor.getBPM();`);
          lines.push(`${indent}spo2 = particleSensor.getSpO2();`);
          break;

        case 'sensor_keypad':
          lines.push(`${indent}key = keypad.getKey(); // 0 = no key pressed`);
          break;

        case 'actuator_buzzer_tone':
        case 'actuator_speaker': {
          const freq = p.expr
            ? `constrain(${expressionToCpp(p.expr)}, 20, 20000)`
            : String(Math.max(20, Math.min(20000, Number(p.frequency ?? 1000) || 1000)));
          const dur = Number(p.duration ?? 0) || 0;
          lines.push(dur > 0
            ? `${indent}tone(${sanitizePin(p.pin, '8')}, ${freq}, ${dur});`
            : `${indent}tone(${sanitizePin(p.pin, '8')}, ${freq});`);
          break;
        }

        case 'actuator_buzzer_stop':
          lines.push(`${indent}noTone(${sanitizePin(p.pin, '8')});`);
          break;

        case 'comm_bluetooth_hc05':
          lines.push(`${indent}if (btSerial.available()) {`);
          lines.push(`${indent}  char cmd = btSerial.read();`);
          lines.push(`${indent}  Serial.print("BT: "); Serial.println(cmd);`);
          lines.push(`${indent}}`);
          break;

        case 'control_if':
        case 'control_if_else': {
          const cond = conditionToCpp(b, indent, lines);
          lines.push(`${indent}if (${cond}) {`);
          if (b.children?.length) lines.push(...compileBlockList(b.children, indent + '  '));
          if (b.type === 'control_if_else') {
            lines.push(`${indent}} else {`);
            if (b.elseChildren?.length) lines.push(...compileBlockList(b.elseChildren, indent + '  '));
          }
          lines.push(`${indent}}`);
          break;
        }

        case 'actuator_dfplayer': {
          const cmd = p.command || 'play';
          if (cmd === 'volume') lines.push(`${indent}dfPlayer.volume(${sanitizeNumber(p.volume ?? 20, 20)}); // 0-30`);
          else if (cmd === 'pause') lines.push(`${indent}dfPlayer.pause();`);
          else if (cmd === 'start') lines.push(`${indent}dfPlayer.start();`);
          else if (cmd === 'stop') lines.push(`${indent}dfPlayer.stop();`);
          else if (cmd === 'next') lines.push(`${indent}dfPlayer.next();`);
          else if (cmd === 'previous') lines.push(`${indent}dfPlayer.previous();`);
          else lines.push(`${indent}dfPlayer.play(${sanitizeNumber(p.track ?? 1, 1)}); // 000${sanitizeNumber(p.track ?? 1, 1)}.mp3`);
          break;
        }

        case 'sensor_ultrasonic': {
          const name = sanitizeIdentifier(p.varName, 'distance');
          lines.push(`${indent}${name} = readUltrasonicDistance(${sanitizePin(p.trigPin, '9')}, ${sanitizePin(p.echoPin, '10')});`);
          break;
        }

        case 'sensor_temp_ds18b20': {
          const name = sanitizeIdentifier(p.varName, 'tempC');
          lines.push(`${indent}sensors.requestTemperatures();`);
          lines.push(`${indent}${name} = sensors.getTempCByIndex(0);`);
          break;
        }

        case 'sensor_color_tcs3200': {
          const s2 = sanitizePin(p.s2Pin ?? '6', '6'); const s3 = sanitizePin(p.s3Pin ?? '7', '7');
          const out = sanitizePin(p.outPin ?? '8', '8');
          lines.push(`${indent}digitalWrite(${s2}, LOW); digitalWrite(${s3}, LOW); redPulse = pulseIn(${out}, LOW);`);
          lines.push(`${indent}digitalWrite(${s2}, HIGH); digitalWrite(${s3}, HIGH); greenPulse = pulseIn(${out}, LOW);`);
          lines.push(`${indent}digitalWrite(${s2}, LOW); digitalWrite(${s3}, HIGH); bluePulse = pulseIn(${out}, LOW);`);
          break;
        }

        case 'sensor_rotary_encoder':
          lines.push(`${indent}int clkVal = digitalRead(2);`);
          lines.push(`${indent}int dtVal = digitalRead(3);`);
          break;

        case 'op_compare': {
          lines.push(...ds18Prelude(b, indent));
          const left = p.left && typeof p.left === 'object' ? expressionToCpp(p.left) : sanitizeIdentifier(p.left, 'value');
          const right = p.right && typeof p.right === 'object' ? expressionToCpp(p.right) : sanitizeNumber(p.right ?? 20, 20);
          const op = COMPARE_OPS.includes(p.op) ? p.op : '<';
          lines.push(`${indent}${sanitizeIdentifier(p.varName, 'cmpResult')} = (${left} ${op} ${right});`);
          break;
        }

        case 'op_logic': {
          const name = sanitizeIdentifier(p.varName, 'cmpResult');
          if (p.op === '!') {
            lines.push(`${indent}${name} = !(${p.cond || 'true'});`);
          } else {
            lines.push(`${indent}${name} = (${p.leftCond || 'true'}) ${p.op === '||' ? '||' : '&&'} (${p.rightCond || 'true'});`);
          }
          break;
        }

        case 'op_math': {
          lines.push(...ds18Prelude(b, indent));
          const left = p.left && typeof p.left === 'object' ? expressionToCpp(p.left) : sanitizeNumber(p.left ?? 0, 0);
          const right = p.right && typeof p.right === 'object' ? expressionToCpp(p.right) : sanitizeNumber(p.right ?? 0, 0);
          const op = MATH_OPS.includes(p.op) ? p.op : '+';
          lines.push(`${indent}${sanitizeIdentifier(p.varName, 'result')} = (${left} ${op} ${right});`);
          break;
        }

        case 'op_map': {
          lines.push(...ds18Prelude(b, indent));
          const value = p.expr ? expressionToCpp(p.expr) : sanitizeIdentifier(p.value, 'value');
          lines.push(`${indent}${sanitizeIdentifier(p.varName, 'result')} = map(${value}, ${sanitizeNumber(p.fromMin ?? 0, 0)}, ${sanitizeNumber(p.fromMax ?? 1023, 1023)}, ${sanitizeNumber(p.toMin ?? 0, 0)}, ${sanitizeNumber(p.toMax ?? 255, 255)});`);
          break;
        }

        case 'op_constrain': {
          lines.push(...ds18Prelude(b, indent));
          const value = p.expr ? expressionToCpp(p.expr) : sanitizeIdentifier(p.value, 'value');
          lines.push(`${indent}${sanitizeIdentifier(p.varName, 'result')} = constrain(${value}, ${sanitizeNumber(p.min ?? 0, 0)}, ${sanitizeNumber(p.max ?? 255, 255)});`);
          break;
        }

        case 'serial_print': {
          lines.push(...ds18Prelude(b, indent));
          const fn = p.newline !== false ? 'Serial.println' : 'Serial.print';
          lines.push(p.expr
            ? `${indent}${fn}(${expressionToCpp(p.expr)});`
            : `${indent}${fn}("${escapeCppString(p.text ?? '')}");`);
          break;
        }

        case 'var_declare':
          // Hoisted to a global declaration above setup()
          break;

        case 'var_set': {
          if (p.isConstant === true || p.mode === 'const') break; // hoisted const
          lines.push(...ds18Prelude(b, indent));
          const value = p.expr
            ? expressionToCpp(p.expr)
            : (typeof p.value === 'string' && /^-?\d+(\.\d+)?$/.test(p.value.trim())
                ? p.value.trim()
                : sanitizeNumber(p.value ?? 0, 0));
          lines.push(`${indent}${sanitizeIdentifier(p.varName, 'value')} = ${value};`);
          break;
        }

        default:
          break;
      }
    }

    return lines;
  }

  const setupBlock = blocks.find(b => b.type === 'event_setup');
  const loopBlock = blocks.find(b => b.type === 'event_loop');
  const otherTopBlocks = blocks.filter(b => b.type !== 'event_setup' && b.type !== 'event_loop');

  const setupLines: string[] = ['  Serial.begin(9600);'];
  // Auto pinMode for every pin a block uses (explicit io_pin_mode blocks
  // are emitted with the setup children below and take precedence).
  pinModes.forEach((mode, pin) => {
    if (!explicitPinModes.has(pin)) setupLines.push(`  pinMode(${pin}, ${mode});`);
  });
  servoPins.forEach(pin => {
    setupLines.push(`  ${servoNameFor(pin)}.attach(${pin});`);
  });
  if (needsDallas) setupLines.push('  sensors.begin();');
  if (needsDHT) setupLines.push('  dht.begin();');
  if (needsLCD) {
    setupLines.push('  lcd.init();');
    setupLines.push('  lcd.backlight();');
  }
  if (needsBluetooth) setupLines.push('  btSerial.begin(9600);');
  if (needsDFPlayer) {
    setupLines.push('  dfpSerial.begin(9600);');
    setupLines.push('  dfPlayer.begin(dfpSerial);');
    setupLines.push('  dfPlayer.volume(20);');
  }
  if (needsRFID) { setupLines.push('  SPI.begin();'); setupLines.push('  rfid.PCD_Init();'); }
  if (needsMAX30102) { setupLines.push('  particleSensor.begin();'); setupLines.push('  particleSensor.setup();'); }
  if (needsColor) setupLines.push('  digitalWrite(4, HIGH); digitalWrite(5, LOW); // TCS3200 20% scaling');

  if (setupBlock?.children) {
    setupLines.push(...compileBlockList(setupBlock.children, '  '));
  }

  const loopLines: string[] = [];
  if (loopBlock?.children) {
    loopLines.push(...compileBlockList(loopBlock.children, '  '));
  }
  if (otherTopBlocks.length > 0) {
    loopLines.push(...compileBlockList(otherTopBlocks, '  '));
  }

  const out: string[] = [
    '// ========================================================',
    '// Auto-Generated Arduino Code from STEAM Block Visual Logic',
    '// Blocks compile to standard Arduino C++ for the same runtime as text code',
    '// ========================================================',
    ''
  ];

  if (includes.size > 0) {
    out.push(...Array.from(includes));
    out.push('');
  }
  if (globals.length > 0) {
    out.push(...globals);
    out.push('');
  }
  if (helperFunctions.length > 0) {
    out.push(...helperFunctions);
    out.push('');
  }

  out.push('void setup() {');
  out.push(...setupLines);
  out.push('}');
  out.push('');
  out.push('void loop() {');
  out.push(...loopLines);
  out.push('}');

  return out.join('\n');
}
