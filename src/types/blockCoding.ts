export type BlockCategory = 
  | 'events' 
  | 'control' 
  | 'pins' 
  | 'sensors' 
  | 'actuators' 
  | 'operators' 
  | 'variables';

export type BlockType = 
  // Events
  | 'event_setup'
  | 'event_loop'
  | 'event_timer'
  // Control
  | 'control_if'
  | 'control_if_else'
  | 'control_repeat'
  | 'control_while'
  | 'control_forever'
  | 'control_wait'
  // Pins & IO (Digital & Analog Read / Write)
  | 'io_digital_write'
  | 'io_digital_read'
  | 'io_analog_write'
  | 'io_analog_read'
  | 'io_pin_mode'
  // Sensors (Full catalog from custom builder)
  | 'sensor_ultrasonic'       // HC-SR04
  | 'sensor_temp_ds18b20'     // DS18B20 1-Wire
  | 'sensor_dht11'            // DHT11 Temp & Humidity
  | 'sensor_ldr'              // LDR Light
  | 'sensor_ir'               // IR Proximity/Obstacle
  | 'sensor_pir'              // PIR Motion
  | 'sensor_water_level'      // Water Level Depth
  | 'sensor_soil_moisture'    // Soil Moisture
  | 'sensor_gas_mq2'          // MQ-2 Gas/Smoke
  | 'sensor_color_tcs3200'    // TCS3200 RGB Color
  | 'sensor_mpu6050'          // MPU6050 6-Axis Gyro/Accel
  | 'sensor_joystick'         // 2-Axis Joystick
  | 'sensor_button'           // Push Button
  | 'sensor_keypad'           // 4x4 Keypad
  | 'sensor_rotary_encoder'   // Rotary Encoder
  | 'sensor_potentiometer'    // Analog Potentiometer
  | 'sensor_switch'           // ON/OFF slide switch input
  | 'sensor_rfid'             // RFID RC522 card read
  | 'sensor_flex'             // Flex bend sensor
  | 'sensor_flame'            // Flame sensor
  | 'sensor_sound'            // KY-038 sound/clap sensor
  | 'sensor_max30102'         // MAX30102 BPM + SpO2
  // Actuators & Outputs (Full catalog from custom builder)
  | 'actuator_servo_angle'    // SG90 Micro Servo (0-180°)
  | 'actuator_stepper_motor'  // Stepper 28BYJ-48
  | 'actuator_dc_motor'       // DC Motor
  | 'actuator_motor_driver'   // L298N Dual Motor Driver
  | 'actuator_lcd_i2c'        // 16x2 I2C LCD Display
  | 'actuator_led'            // Colored Indicator LEDs
  | 'actuator_buzzer_tone'    // Piezo Buzzer tone
  | 'actuator_buzzer_stop'    // Piezo Buzzer noTone
  | 'actuator_speaker'        // Speaker tone
  | 'actuator_dfplayer'       // DFPlayer Mini MP3
  | 'actuator_relay'          // High-power Relay
  | 'actuator_laser'          // Laser Diode Module
  | 'actuator_vibrator'       // Haptic Vibration Motor
  | 'actuator_pump'           // Submersible Water Pump
  | 'actuator_rgb_led'        // RGB LED colour mix
  | 'comm_bluetooth_hc05'     // HC-05 Bluetooth Serial
  // Operators & Logic
  | 'op_compare'
  | 'op_logic'
  | 'op_math'
  | 'op_map'
  | 'op_constrain'
  // Variables & Serial
  | 'serial_print'
  | 'var_declare'
  | 'var_set';

/**
 * A value expression that can be plugged into a block slot
 * (variable assignment, if-condition side, servo angle, motor speed, ...).
 * Compiled to a plain Arduino C++ expression by expressionToCpp().
 */
export interface BlockExpr {
  kind:
    | 'number'
    | 'variable'
    | 'digitalRead'   // push button / PIR / any digital input
    | 'analogRead'    // LDR / potentiometer / any analog input
    | 'ultrasonic'    // HC-SR04 distance in cm
    | 'dhtTemp'       // DHT11 temperature °C
    | 'dhtHumidity'   // DHT11 humidity %
    | 'ds18Temp'      // DS18B20 temperature °C
    | 'math'          // left <op> right
    | 'compare'       // left <op> right  (boolean)
    | 'map'           // map(left, fromMin, fromMax, toMin, toMax)
    | 'constrain';    // constrain(left, min, max)
  value?: number | string;
  varName?: string;
  pin?: string;
  trigPin?: string;
  echoPin?: string;
  op?: string;
  left?: BlockExpr;
  right?: BlockExpr;
  fromMin?: number;
  fromMax?: number;
  toMin?: number;
  toMax?: number;
  min?: number;
  max?: number;
}

export interface CodeBlock {
  id: string;
  type: BlockType;
  category: BlockCategory;
  params: Record<string, any>;
  children?: CodeBlock[];     // For container blocks (loop, if-then, repeat)
  elseChildren?: CodeBlock[]; // For if-else
  comment?: string;
  contextSlot?: 'statement' | 'condition' | 'expression' | 'root';
}

export type ValidationErrorType = 
  | 'unreachable_block'       // Block outside loop/setup or floating
  | 'syntax_violation'        // Statement block dropped into condition/expression slot or vice versa
  | 'type_mismatch'           // Variable assigned invalid type when constant expected
  | 'pin_conflict'            // Conflicting duplicate pin usage
  | 'hardware_range';         // Value exceeds physical limit (e.g. servo > 180°, dist <= 0)

export interface BlockValidationWarning {
  blockId: string;
  field: string;
  message: string;
  severity: 'error' | 'warning';
  errorType?: ValidationErrorType;
  suggestedValue?: any;
  actionText?: string;
}

export type CodingViewMode = 'blocks' | 'text' | 'both';

export interface BlockCategoryMeta {
  id: BlockCategory;
  label: string;
  color: string;
  bgColor: string;
  borderColor: string;
  description: string;
}
