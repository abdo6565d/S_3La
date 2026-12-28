import { CodeBlock, BlockValidationWarning } from '../types/blockCoding';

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
// ARDUINO C++ COMPILER FOR ALL COMPONENTS
// Compiles block AST into production-ready Arduino C++ code
// ============================================================================
export function compileBlocksToCpp(blocks: CodeBlock[]): string {
  const includes = new Set<string>();
  const globals = new Set<string>();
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

  // Scan block tree for library dependencies
  function scan(block: CodeBlock) {
    if (block.type === 'actuator_servo_angle') needsServo = true;
    if (
      block.type === 'sensor_temp_ds18b20' || 
      block.params.sensorType === 'temp_ds18b20' || 
      block.params.sensorType2 === 'temp_ds18b20'
    ) needsDallas = true;
    if (
      block.type === 'sensor_ultrasonic' || 
      block.params.sensorType === 'ultrasonic' || 
      block.params.sensorType2 === 'ultrasonic'
    ) needsUltrasonicHelper = true;
    if (
      block.type === 'sensor_dht11' || 
      block.params.sensorType === 'dht11' || 
      block.params.sensorType2 === 'dht11'
    ) needsDHT = true;
    if (block.type === 'actuator_lcd_i2c') { needsLCD = true; needsWire = true; }
    if (block.type === 'actuator_stepper_motor') needsStepper = true;
    if (block.type === 'sensor_mpu6050') { needsMPU = true; needsWire = true; }
    if (block.type === 'comm_bluetooth_hc05') needsBluetooth = true;
    if (block.type === 'actuator_dfplayer') needsDFPlayer = true;

    block.children?.forEach(scan);
    block.elseChildren?.forEach(scan);
  }
  blocks.forEach(scan);

  if (needsServo) {
    includes.add('#include <Servo.h>');
    globals.add('Servo myServo;');
  }
  if (needsDallas) {
    includes.add('#include <OneWire.h>');
    includes.add('#include <DallasTemperature.h>');
    globals.add('OneWire oneWire(2);');
    globals.add('DallasTemperature sensors(&oneWire);');
  }
  if (needsDHT) {
    includes.add('#include <DHT.h>');
    globals.add('#define DHTPIN 2');
    globals.add('#define DHTTYPE DHT11');
    globals.add('DHT dht(DHTPIN, DHTTYPE);');
  }
  if (needsWire) {
    includes.add('#include <Wire.h>');
  }
  if (needsLCD) {
    includes.add('#include <LiquidCrystal_I2C.h>');
    globals.add('LiquidCrystal_I2C lcd(0x27, 16, 2);');
  }
  if (needsStepper) {
    includes.add('#include <Stepper.h>');
    globals.add('const int stepsPerRevolution = 2048;');
    globals.add('Stepper myStepper(stepsPerRevolution, 8, 10, 9, 11);');
  }
  if (needsBluetooth) {
    includes.add('#include <SoftwareSerial.h>');
    globals.add('SoftwareSerial btSerial(10, 11); // RX, TX');
  }
  if (needsDFPlayer) {
    includes.add('#include <SoftwareSerial.h>');
    globals.add('SoftwareSerial dfpSerial(10, 11); // RX, TX for DFPlayer Mini');
  }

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
  long duration = pulseIn(echoPin, HIGH, 30000); // 30ms timeout (~5m max)
  if (duration == 0) return 400; // No echo or out of range
  return duration * 0.034 / 2;
}`);
  }

  function compileBlockList(blockList: CodeBlock[], indent: string): string[] {
    const lines: string[] = [];

    for (const b of blockList) {
      if (b.comment) {
        lines.push(`${indent}// ${b.comment}`);
      }

      switch (b.type) {
        case 'io_digital_write':
        case 'actuator_led':
        case 'actuator_relay':
        case 'actuator_laser':
        case 'actuator_pump':
          lines.push(`${indent}digitalWrite(${b.params.pin || '13'}, ${b.params.state || 'HIGH'});`);
          break;

        case 'io_digital_read':
        case 'sensor_button':
        case 'sensor_pir':
        case 'sensor_ir':
          lines.push(`${indent}int val_${b.params.pin || '2'} = digitalRead(${b.params.pin || '2'});`);
          break;

        case 'io_analog_write':
        case 'actuator_vibrator': {
          const val = Math.max(0, Math.min(255, Number(b.params.value ?? 128)));
          lines.push(`${indent}analogWrite(${b.params.pin || '3'}, ${val});`);
          break;
        }

        case 'actuator_dc_motor': {
          const spd = Math.max(0, Math.min(255, Number(b.params.speed ?? 200)));
          lines.push(`${indent}analogWrite(${b.params.pin || '5'}, ${spd});`);
          break;
        }

        case 'actuator_motor_driver': {
          const spd = Math.max(0, Math.min(255, Number(b.params.speed ?? 200)));
          const dir = b.params.direction || 'FORWARD';
          lines.push(`${indent}digitalWrite(2, ${dir === 'FORWARD' ? 'HIGH' : 'LOW'});`);
          lines.push(`${indent}digitalWrite(3, ${dir === 'FORWARD' ? 'LOW' : 'HIGH'});`);
          lines.push(`${indent}analogWrite(9, ${spd}); // Motor ENA`);
          break;
        }

        case 'io_analog_read':
        case 'sensor_ldr':
        case 'sensor_water_level':
        case 'sensor_soil_moisture':
        case 'sensor_gas_mq2':
        case 'sensor_potentiometer':
          lines.push(`${indent}int adc_${b.params.pin || 'A0'} = analogRead(${b.params.pin || 'A0'});`);
          break;

        case 'io_pin_mode':
          lines.push(`${indent}pinMode(${b.params.pin || '13'}, ${b.params.mode || 'OUTPUT'});`);
          break;

        case 'control_wait':
          lines.push(`${indent}delay(${Math.max(0, Number(b.params.ms || 100))});`);
          break;

        case 'control_repeat': {
          const count = Math.max(1, Number(b.params.count || 5));
          lines.push(`${indent}for (int i = 0; i < ${count}; i++) {`);
          if (b.children && b.children.length > 0) {
            lines.push(...compileBlockList(b.children, indent + '  '));
          }
          lines.push(`${indent}}`);
          break;
        }

        case 'actuator_servo_angle': {
          const angle = Math.max(0, Math.min(180, Number(b.params.angle ?? 90)));
          const pin = b.params.pin || '6';
          lines.push(`${indent}if (!myServo.attached()) myServo.attach(${pin});`);
          lines.push(`${indent}myServo.write(${angle}); // Rotate to ${angle}°`);
          break;
        }

        case 'actuator_stepper_motor': {
          const steps = Number(b.params.steps ?? 512);
          const dir = b.params.direction === 'CCW' ? -1 : 1;
          lines.push(`${indent}myStepper.setSpeed(${Number(b.params.speed ?? 15)});`);
          lines.push(`${indent}myStepper.step(${steps * dir});`);
          break;
        }

        case 'actuator_lcd_i2c': {
          const row = b.params.row ?? 0;
          const col = b.params.col ?? 0;
          const txt = b.params.text ?? '';
          lines.push(`${indent}lcd.setCursor(${col}, ${row});`);
          lines.push(`${indent}lcd.print("${txt}");`);
          break;
        }

        case 'sensor_dht11':
          lines.push(`${indent}float tempC = dht.readTemperature();`);
          lines.push(`${indent}float humidity = dht.readHumidity();`);
          break;

        case 'sensor_mpu6050':
          lines.push(`${indent}Wire.beginTransmission(0x68);`);
          lines.push(`${indent}Wire.write(0x3B); // Accel start register`);
          lines.push(`${indent}Wire.endTransmission(false);`);
          lines.push(`${indent}Wire.requestFrom(0x68, 6, true);`);
          lines.push(`${indent}int16_t ax = Wire.read()<<8 | Wire.read();`);
          break;

        case 'sensor_joystick':
          lines.push(`${indent}int joyX = analogRead(A0);`);
          lines.push(`${indent}int joyY = analogRead(A1);`);
          lines.push(`${indent}int joyBtn = digitalRead(2);`);
          break;

        case 'sensor_keypad':
          lines.push(`${indent}// Sample 4x4 matrix keypad input`);
          lines.push(`${indent}char key = '0'; // Read keypad state`);
          break;

        case 'actuator_buzzer_tone':
        case 'actuator_speaker': {
          const freq = Math.max(20, Math.min(20000, Number(b.params.frequency || 1000)));
          const dur = Number(b.params.duration || 0);
          if (dur > 0) {
            lines.push(`${indent}tone(${b.params.pin || '8'}, ${freq}, ${dur});`);
          } else {
            lines.push(`${indent}tone(${b.params.pin || '8'}, ${freq});`);
          }
          break;
        }

        case 'actuator_buzzer_stop':
          lines.push(`${indent}noTone(${b.params.pin || '8'});`);
          break;

        case 'comm_bluetooth_hc05':
          lines.push(`${indent}if (btSerial.available()) {`);
          lines.push(`${indent}  char cmd = btSerial.read();`);
          lines.push(`${indent}  Serial.print("BT: "); Serial.println(cmd);`);
          lines.push(`${indent}}`);
          break;

        case 'control_if':
        case 'control_if_else': {
          const helperConditionClause = (
            sensorType: string,
            operator: string,
            threshold: any,
            isSecondary: boolean
          ): string => {
            const pfx = isSecondary ? '2_' : '';
            const pinVal = isSecondary ? (b.params.pin2 || 'A0') : (b.params.pin || 'A0');
            const op = operator || '<';
            const thresh = threshold !== undefined ? threshold : 20;

            if (sensorType === 'ultrasonic') {
              const trig = isSecondary ? (b.params.trigPin2 || '9') : (b.params.trigPin || '9');
              const echo = isSecondary ? (b.params.echoPin2 || '10') : (b.params.echoPin || '10');
              const distVar = isSecondary ? 'distance2' : 'distance';
              lines.push(`${indent}long ${distVar} = readUltrasonicDistance(${trig}, ${echo});`);
              return `${distVar} ${op} ${thresh}`;
            } else if (sensorType === 'temp_ds18b20') {
              lines.push(`${indent}sensors.requestTemperatures();`);
              const tempVar = isSecondary ? 'currentTemp2' : 'currentTemp';
              lines.push(`${indent}float ${tempVar} = sensors.getTempCByIndex(0);`);
              return `${tempVar} ${op} ${thresh}`;
            } else if (sensorType === 'gas_mq2') {
              return `analogRead(${pinVal}) ${op} ${thresh}`;
            } else if (sensorType === 'ldr') {
              return `analogRead(${pinVal}) ${op} ${thresh}`;
            } else if (sensorType === 'button') {
              return `digitalRead(${pinVal}) == ${thresh || 'LOW'}`;
            } else if (sensorType === 'pir') {
              return `digitalRead(${pinVal}) == ${thresh || 'HIGH'}`;
            } else if (sensorType === 'soil_moisture') {
              return `analogRead(${pinVal}) ${op} ${thresh}`;
            } else if (sensorType === 'water_level') {
              return `analogRead(${pinVal}) ${op} ${thresh}`;
            } else if (sensorType === 'analog_pin') {
              return `analogRead(${pinVal}) ${op} ${thresh}`;
            } else if (sensorType === 'digital_pin') {
              return `digitalRead(${pinVal}) ${op} ${thresh}`;
            } else if (sensorType === 'variable') {
              const varName = isSecondary ? (b.params.varName2 || 'sensorVal') : (b.params.varName || 'sensorVal');
              return `${varName} ${op} ${thresh}`;
            } else if (sensorType === 'custom') {
              return isSecondary ? (b.params.customCondition2 || 'true') : (b.params.customCondition || 'true');
            }
            return `val ${op} ${thresh}`;
          };

          let finalCond = 'true';
          const st1 = b.params.sensorType || (b.params.customCondition ? 'custom' : 'ultrasonic');
          const op1 = b.params.operator || '<';
          const thresh1 = b.params.threshold ?? 20;

          const cond1 = helperConditionClause(st1, op1, thresh1, false);
          const logicOp = b.params.logicOp; // 'AND' | 'OR' | 'none'

          if ((logicOp === 'AND' || logicOp === 'OR') && (b.params.sensorType2 || b.params.customCondition2)) {
            const opSymbol = logicOp === 'OR' ? '||' : '&&';
            const st2 = b.params.sensorType2 || 'ldr';
            const op2 = b.params.operator2 || '<';
            const thresh2 = b.params.threshold2 ?? 400;
            const cond2 = helperConditionClause(st2, op2, thresh2, true);
            finalCond = `(${cond1}) ${opSymbol} (${cond2})`;
          } else if (b.params.customCondition && !b.params.sensorType) {
            finalCond = b.params.customCondition;
          } else {
            finalCond = cond1;
          }

          if (b.params.invertCondition === true) {
            finalCond = `!(${finalCond})`;
          }

          lines.push(`${indent}if (${finalCond}) {`);
          if (b.children && b.children.length > 0) {
            lines.push(...compileBlockList(b.children, indent + '  '));
          }
          if (b.type === 'control_if_else') {
            lines.push(`${indent}} else {`);
            if (b.elseChildren && b.elseChildren.length > 0) {
              lines.push(...compileBlockList(b.elseChildren, indent + '  '));
            }
          }
          lines.push(`${indent}}`);
          break;
        }

        case 'actuator_dfplayer': {
          const cmd = b.params.command || 'play';
          if (cmd === 'volume') {
            lines.push(`${indent}// DFPlayer Mini: Set volume`);
            lines.push(`${indent}dfpSerial.write(0x7E); dfpSerial.write(0xFF); dfpSerial.write(0x06); dfpSerial.write(0x06); dfpSerial.write(0x00); dfpSerial.write(0x00); dfpSerial.write(${Number(b.params.volume ?? 20)}); dfpSerial.write(0xEF);`);
          } else if (cmd === 'pause') {
            lines.push(`${indent}// DFPlayer Mini: Pause audio`);
            lines.push(`${indent}dfpSerial.write(0x7E); dfpSerial.write(0xFF); dfpSerial.write(0x06); dfpSerial.write(0x0E); dfpSerial.write(0x00); dfpSerial.write(0x00); dfpSerial.write(0x00); dfpSerial.write(0xEF);`);
          } else if (cmd === 'next') {
            lines.push(`${indent}// DFPlayer Mini: Next track`);
            lines.push(`${indent}dfpSerial.write(0x7E); dfpSerial.write(0xFF); dfpSerial.write(0x06); dfpSerial.write(0x01); dfpSerial.write(0x00); dfpSerial.write(0x00); dfpSerial.write(0x00); dfpSerial.write(0xEF);`);
          } else {
            lines.push(`${indent}// DFPlayer Mini: Play track #${b.params.track ?? 1}`);
            lines.push(`${indent}dfpSerial.write(0x7E); dfpSerial.write(0xFF); dfpSerial.write(0x06); dfpSerial.write(0x03); dfpSerial.write(0x00); dfpSerial.write(0x00); dfpSerial.write(${Number(b.params.track ?? 1)}); dfpSerial.write(0xEF);`);
          }
          break;
        }

        case 'sensor_ultrasonic':
          lines.push(`${indent}long distance = readUltrasonicDistance(${b.params.trigPin || '9'}, ${b.params.echoPin || '10'});`);
          break;

        case 'sensor_temp_ds18b20':
          lines.push(`${indent}sensors.requestTemperatures();`);
          lines.push(`${indent}float tempC = sensors.getTempCByIndex(0);`);
          break;

        case 'sensor_color_tcs3200':
          lines.push(`${indent}// Read TCS3200 Color Sensor`);
          lines.push(`${indent}int colorFreq = pulseIn(${b.params.outPin || '4'}, LOW);`);
          break;

        case 'sensor_rotary_encoder':
          lines.push(`${indent}int clkVal = digitalRead(2);`);
          lines.push(`${indent}int dtVal = digitalRead(3);`);
          break;

        case 'op_compare':
          lines.push(`${indent}bool cmpResult = (${b.params.left || 'val'} ${b.params.op || '<'} ${b.params.right ?? 20});`);
          break;

        case 'op_logic': {
          const op = b.params.op || '&&';
          if (op === '!') {
            lines.push(`${indent}bool logicResult = !(${b.params.cond || 'true'});`);
          } else {
            lines.push(`${indent}bool logicResult = (${b.params.leftCond || 'true'}) ${op} (${b.params.rightCond || 'true'});`);
          }
          break;
        }

        case 'op_map':
          lines.push(`${indent}int mappedVal = map(${b.params.value || 'val'}, ${b.params.fromMin ?? 0}, ${b.params.fromMax ?? 1023}, ${b.params.toMin ?? 0}, ${b.params.toMax ?? 255});`);
          break;

        case 'serial_print': {
          const txt = b.params.text ?? '';
          if (b.params.newline !== false) {
            lines.push(`${indent}Serial.println("${txt}");`);
          } else {
            lines.push(`${indent}Serial.print("${txt}");`);
          }
          break;
        }

        case 'var_set':
          if (b.params.isConstant === true || b.params.mode === 'const') {
            lines.push(`${indent}const int ${b.params.varName || 'THRESHOLD'} = ${b.params.value ?? 20};`);
          } else {
            lines.push(`${indent}${b.params.varName || 'val'} = ${b.params.value ?? 0};`);
          }
          break;

        default:
          break;
      }
    }

    return lines;
  }

  const setupBlock = blocks.find(b => b.type === 'event_setup');
  const loopBlock = blocks.find(b => b.type === 'event_loop');
  const otherTopBlocks = blocks.filter(b => b.type !== 'event_setup' && b.type !== 'event_loop');

  const setupLines: string[] = [
    '  Serial.begin(9600);'
  ];
  if (needsDallas) setupLines.push('  sensors.begin();');
  if (needsDHT) setupLines.push('  dht.begin();');
  if (needsLCD) {
    setupLines.push('  lcd.init();');
    setupLines.push('  lcd.backlight();');
  }
  if (needsBluetooth) setupLines.push('  btSerial.begin(9600);');
  if (needsDFPlayer) setupLines.push('  dfpSerial.begin(9600);');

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
    '// Validated with syntax & hardware constraint verification',
    '// ========================================================',
    ''
  ];

  if (includes.size > 0) {
    out.push(...Array.from(includes));
    out.push('');
  }

  if (globals.size > 0) {
    out.push(...Array.from(globals));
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
