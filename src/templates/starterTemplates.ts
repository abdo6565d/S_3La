import type { ResistorItem, ResistorValueCount, ConnectionMode } from '../constants';

export type TemplateCategory = 
  | 'All'
  | 'Basics & Digital I/O'
  | 'Sensors & Security'
  | 'Home Automation'
  | 'Environmental & Climate'
  | 'Robotics & Actuators';

export type TemplateDifficulty = 'Beginner' | 'Intermediate' | 'Advanced';

export interface TemplatePinAssignment {
  pin: string;
  component: string;
  role: string;
}

export interface StarterTemplate {
  id: string;
  name: string;
  category: Exclude<TemplateCategory, 'All'>;
  difficulty: TemplateDifficulty;
  estimatedTime: string;
  summary: string;
  description: string;
  learningObjectives: string[];
  tags: string[];
  selectedComponentIds: string[];
  componentCounts: Record<string, number>;
  ledColors: string[];
  resistorValueCounts: ResistorValueCount[];
  resistors: ResistorItem[];
  componentConnectionModes: Record<string, ConnectionMode>;
  intent: string;
  circuitOverview: {
    powerRails: string;
    pinAssignments: TemplatePinAssignment[];
    logicSummary: string;
  };
}

export const STARTER_TEMPLATES: StarterTemplate[] = [
  {
    id: 'blink-led',
    name: 'Blink LED',
    category: 'Basics & Digital I/O',
    difficulty: 'Beginner',
    estimatedTime: '5 mins',
    summary: 'The fundamental physical computing "Hello World": toggles an LED on and off at 1-second intervals.',
    description: 'Master the basics of Arduino digital output pins, current-limiting resistor protection, and the core Arduino void loop() timing structure with an illuminated LED.',
    learningObjectives: [
      'Understand digital pin voltage states (HIGH = 5V, LOW = 0V)',
      'Calculate current-limiting resistor protection (220Ω prevents LED burnout)',
      'Construct a closed circuit from Arduino Pin ➔ Anode ➔ Cathode ➔ GND'
    ],
    tags: ['Digital Output', 'Hello World', 'Timing', 'Beginner'],
    selectedComponentIds: ['uno', 'led', 'resistor', 'breadboard'],
    componentCounts: { led: 1, resistor: 1 },
    ledColors: ['Red'],
    resistorValueCounts: [
      { value: '220Ω', count: 1, label: 'LED Current Limiter' }
    ],
    resistors: [
      { id: 'R1', value: '220Ω', label: 'LED Resistor' }
    ],
    componentConnectionModes: {
      led: 'breadboard',
      resistor: 'breadboard'
    },
    intent: 'Blink a red LED every 1000 milliseconds on digital pin 13 with a 220 ohm resistor.',
    circuitOverview: {
      powerRails: '5V / GND via Arduino Uno USB interface',
      pinAssignments: [
        { pin: 'D13', component: 'Red LED Anode', role: 'Digital output PWM signal' },
        { pin: 'GND', component: '220Ω Resistor to Cathode', role: 'Circuit return ground' }
      ],
      logicSummary: 'Digital pin 13 alternates HIGH for 1000ms and LOW for 1000ms.'
    }
  },
  {
    id: 'distance-sensor-alarm',
    name: 'Distance Sensor Alarm',
    category: 'Sensors & Security',
    difficulty: 'Intermediate',
    estimatedTime: '15 mins',
    summary: 'Ultrasonic proximity perimeter alarm using HC-SR04 that beeps and strobes when objects approach within 20cm.',
    description: 'Build an echolocation distance detector using the HC-SR04 sensor. Measures speed-of-sound time of flight and activates an audible piezo warning buzzer and flashing red alert LED when an intrusion is detected.',
    learningObjectives: [
      'Interface HC-SR04 ultrasonic sensor with Trigger and Echo pulses',
      'Compute microsecond sound propagation to centimeters (time * 0.034 / 2)',
      'Implement conditional alert thresholds triggering simultaneous buzzer & LED'
    ],
    tags: ['HC-SR04', 'Piezo Buzzer', 'Proximity', 'Security', 'Sound'],
    selectedComponentIds: ['uno', 'ultrasonic', 'buzzer', 'led', 'resistor', 'breadboard'],
    componentCounts: { ultrasonic: 1, buzzer: 1, led: 1, resistor: 1 },
    ledColors: ['Red'],
    resistorValueCounts: [
      { value: '220Ω', count: 1, label: 'LED Current Limiter' }
    ],
    resistors: [
      { id: 'R1', value: '220Ω', label: 'LED Resistor' }
    ],
    componentConnectionModes: {
      ultrasonic: 'direct',
      buzzer: 'breadboard',
      led: 'breadboard',
      resistor: 'breadboard'
    },
    intent: 'Distance sensor proximity alarm using HC-SR04 ultrasonic sensor, buzzer, and red LED. Sound alarm when distance is less than 20 cm.',
    circuitOverview: {
      powerRails: '5V VCC and Common Ground rails on breadboard',
      pinAssignments: [
        { pin: 'D9', component: 'HC-SR04 Trig', role: '10μs trigger pulse output' },
        { pin: 'D10', component: 'HC-SR04 Echo', role: 'Echo pulse width input' },
        { pin: 'D8', component: 'Piezo Buzzer (+)', role: 'Audible alarm frequency output' },
        { pin: 'D13', component: 'Red LED Anode', role: 'Visual strobe warning indicator' }
      ],
      logicSummary: 'Pings ultrasonic echo; if calculated distance < 20cm, triggers buzzer tone and flashes red LED.'
    }
  },
  {
    id: 'smart-night-light',
    name: 'Smart Night Light (LDR)',
    category: 'Home Automation',
    difficulty: 'Beginner',
    estimatedTime: '10 mins',
    summary: 'Automatic light-sensitive night lamp that illuminates a warm LED when darkness is sensed.',
    description: 'Learn analog-to-digital conversion using a Light Dependent Resistor (LDR photoresistor). Configured as a voltage divider with a 10kΩ resistor, the analog pin reads ambient lux levels to turn on an LED in the dark.',
    learningObjectives: [
      'Construct an analog voltage divider circuit with a photoresistor',
      'Read 10-bit analog values (0 to 1023) using analogRead(A0)',
      'Calibrate darkness thresholds for smart home lighting automation'
    ],
    tags: ['LDR', 'Analog Read', 'Photoresistor', 'Automation', 'Energy'],
    selectedComponentIds: ['uno', 'ldr', 'resistor', 'led', 'breadboard'],
    componentCounts: { ldr: 1, resistor: 2, led: 1 },
    ledColors: ['Yellow'],
    resistorValueCounts: [
      { value: '10kΩ', count: 1, label: 'LDR Voltage Divider' },
      { value: '220Ω', count: 1, label: 'LED Current Limiter' }
    ],
    resistors: [
      { id: 'R1', value: '10kΩ', label: 'LDR Voltage Divider' },
      { id: 'R2', value: '220Ω', label: 'Yellow LED Resistor' }
    ],
    componentConnectionModes: {
      ldr: 'breadboard',
      resistor: 'breadboard',
      led: 'breadboard'
    },
    intent: 'Automatic night light using LDR light sensor and yellow LED. Turn LED on when darkness is detected.',
    circuitOverview: {
      powerRails: '5V VCC to LDR top leg, GND to 10k resistor bottom leg',
      pinAssignments: [
        { pin: 'A0', component: 'LDR / 10kΩ Node', role: 'Analog light level voltage sensing' },
        { pin: 'D13', component: 'Yellow LED Anode', role: 'Warm night lamp illumination' }
      ],
      logicSummary: 'Continuously reads A0. When analog voltage drops below darkness threshold, energizes yellow LED.'
    }
  },
  {
    id: 'pir-motion-guard',
    name: 'PIR Motion Security Guard',
    category: 'Sensors & Security',
    difficulty: 'Beginner',
    estimatedTime: '12 mins',
    summary: 'Infrared motion sensor security system with rapid audible alarm and flashing red beacon.',
    description: 'Utilize a Passive Infrared (PIR) sensor to detect human presence by measuring changes in ambient thermal radiation. Ideal for doorway alarms, smart lighting, and security monitors.',
    learningObjectives: [
      'Interface digital PIR motion sensors with trigger output pins',
      'Handle sensor warm-up stabilization and re-trigger hold times',
      'Coordinate multi-component alerts (buzzer audio siren + LED strobe)'
    ],
    tags: ['PIR', 'Motion Sensor', 'Security', 'Infrared', 'Alarm'],
    selectedComponentIds: ['uno', 'pir-sensor', 'buzzer', 'led', 'resistor', 'breadboard'],
    componentCounts: { 'pir-sensor': 1, buzzer: 1, led: 1, resistor: 1 },
    ledColors: ['Red'],
    resistorValueCounts: [
      { value: '220Ω', count: 1, label: 'LED Current Limiter' }
    ],
    resistors: [
      { id: 'R1', value: '220Ω', label: 'LED Resistor' }
    ],
    componentConnectionModes: {
      'pir-sensor': 'direct',
      buzzer: 'breadboard',
      led: 'breadboard',
      resistor: 'breadboard'
    },
    intent: 'PIR motion sensor alarm with buzzer and warning red LED strobe when motion is detected.',
    circuitOverview: {
      powerRails: '5V VCC and Ground bus rails',
      pinAssignments: [
        { pin: 'D2', component: 'PIR Sensor OUT', role: 'Digital motion detection interrupt' },
        { pin: 'D8', component: 'Piezo Buzzer (+)', role: 'Intrusion siren output' },
        { pin: 'D13', component: 'Red LED Anode', role: 'Warning strobe LED' }
      ],
      logicSummary: 'When PIR OUT reads HIGH (motion detected), sounds 1kHz buzzer and flashes red strobe.'
    }
  },
  {
    id: 'rgb-traffic-light',
    name: 'RGB Traffic Light Controller',
    category: 'Basics & Digital I/O',
    difficulty: 'Beginner',
    estimatedTime: '10 mins',
    summary: 'Realistic 3-phase municipal intersection controller with Red, Yellow, and Green LEDs.',
    description: 'Construct a multi-LED traffic intersection sequencing system. Practice non-blocking timing or sequential state control across separate current-limiting resistors and LED channels.',
    learningObjectives: [
      'Manage multiple digital outputs simultaneously across different pins',
      'Implement finite state machine (FSM) traffic cycles (Red ➔ Green ➔ Yellow)',
      'Organize neat breadboard bus wiring for multi-component arrays'
    ],
    tags: ['Traffic Light', 'Multi-LED', 'State Machine', 'Sequencer'],
    selectedComponentIds: ['uno', 'led', 'resistor', 'breadboard'],
    componentCounts: { led: 3, resistor: 3 },
    ledColors: ['Red', 'Yellow', 'Green'],
    resistorValueCounts: [
      { value: '220Ω', count: 3, label: 'LED Current Limiter' }
    ],
    resistors: [
      { id: 'R1', value: '220Ω', label: 'Red LED Resistor' },
      { id: 'R2', value: '220Ω', label: 'Yellow LED Resistor' },
      { id: 'R3', value: '220Ω', label: 'Green LED Resistor' }
    ],
    componentConnectionModes: {
      led: 'breadboard',
      resistor: 'breadboard'
    },
    intent: 'Traffic light controller with 3 LEDs: Red, Yellow, and Green cycling through normal traffic intersection sequence.',
    circuitOverview: {
      powerRails: 'Shared GND rail on breadboard; digital pins provide anode power',
      pinAssignments: [
        { pin: 'D13', component: 'Red LED Anode', role: 'Stop phase indicator' },
        { pin: 'D12', component: 'Yellow LED Anode', role: 'Caution transition phase' },
        { pin: 'D11', component: 'Green LED Anode', role: 'Proceed phase indicator' }
      ],
      logicSummary: 'Sequences Red (5000ms), Green (4000ms), and Yellow (1500ms) with clean phase transitions.'
    }
  },
  {
    id: 'ds18b20-temp-alert',
    name: 'DS18B20 Temp Alert Station',
    category: 'Environmental & Climate',
    difficulty: 'Intermediate',
    estimatedTime: '15 mins',
    summary: 'Waterproof Dallas 1-Wire temperature monitor with 4.7kΩ pull-up, status LEDs, and overheat buzzer.',
    description: 'Learn high-precision digital temperature measurement with the DS18B20 1-Wire protocol. Features a dedicated 4.7kΩ pull-up resistor on the data bus, blue normal temp LED, red overheat alarm LED, and audio alert buzzer.',
    learningObjectives: [
      'Understand Dallas 1-Wire bus architecture requiring a 4.7kΩ pull-up to 5V',
      'Read 12-bit digital temperature in Celsius (-55°C to +125°C)',
      'Design safety alert thresholds for laboratory equipment or aquariums'
    ],
    tags: ['DS18B20', '1-Wire', 'Temperature', 'Buzzer', 'Pull-Up'],
    selectedComponentIds: ['uno', 'ds18b20', 'resistor', 'led', 'buzzer', 'breadboard'],
    componentCounts: { ds18b20: 1, resistor: 2, led: 2, buzzer: 1 },
    ledColors: ['Blue', 'Red'],
    resistorValueCounts: [
      { value: '4.7kΩ', count: 1, label: 'DS18B20 1-Wire Pull-Up' },
      { value: '220Ω', count: 2, label: 'LED Current Limiter' }
    ],
    resistors: [
      { id: 'R1', value: '4.7kΩ', label: 'DS18B20 1-Wire Pull-Up' },
      { id: 'R2', value: '220Ω', label: 'Blue LED Resistor' }
    ],
    componentConnectionModes: {
      ds18b20: 'direct',
      buzzer: 'breadboard',
      led: 'breadboard',
      resistor: 'breadboard'
    },
    intent: 'DS18B20 waterproof temperature sensor with 4.7k ohm pull-up resistor, blue and red LEDs, and buzzer alert if temperature exceeds 30 degrees Celsius.',
    circuitOverview: {
      powerRails: '5V VCC and GND with 4.7k pull-up between VCC and DQ data pin',
      pinAssignments: [
        { pin: 'D2', component: 'DS18B20 Yellow (DATA)', role: '1-Wire bidirectional data bus' },
        { pin: 'D12', component: 'Blue LED Anode', role: 'Normal temperature status indicator' },
        { pin: 'D13', component: 'Red LED Anode', role: 'Overheat warning LED' },
        { pin: 'D8', component: 'Piezo Buzzer (+)', role: 'High temperature emergency siren' }
      ],
      logicSummary: 'Queries DS18B20 via 1-Wire; if temp >= 30.0°C, activates red LED and alarm buzzer; otherwise blue LED is on.'
    }
  },
  {
    id: 'smart-plant-watering',
    name: 'Smart Plant Watering System',
    category: 'Home Automation',
    difficulty: 'Intermediate',
    estimatedTime: '15 mins',
    summary: 'Automated plant irrigation system with soil moisture probe, 5V relay module, and pump motor.',
    description: 'Keep your indoor garden thriving automatically. Reads analog soil moisture probe resistance and fires an optically isolated 5V relay to drive a DC water pump when soil moisture drops below threshold.',
    learningObjectives: [
      'Read analog volumetric soil moisture probe values',
      'Safely switch high-current inductive loads (pump motor) via relay module',
      'Prevent soil over-watering with hysteresis delay timing'
    ],
    tags: ['Soil Moisture', 'Relay', 'Pump Motor', 'Gardening', 'Smart Home'],
    selectedComponentIds: ['uno', 'soil-moisture', 'relay', 'pump-motor', 'led', 'resistor', 'breadboard'],
    componentCounts: { 'soil-moisture': 1, relay: 1, 'pump-motor': 1, led: 1, resistor: 1 },
    ledColors: ['Green'],
    resistorValueCounts: [
      { value: '220Ω', count: 1, label: 'LED Current Limiter' }
    ],
    resistors: [
      { id: 'R1', value: '220Ω', label: 'LED Resistor' }
    ],
    componentConnectionModes: {
      'soil-moisture': 'direct',
      relay: 'direct',
      'pump-motor': 'direct',
      led: 'breadboard',
      resistor: 'breadboard'
    },
    intent: 'Automatic plant irrigation system with soil moisture sensor, 5V relay module, pump motor, and green indicator LED.',
    circuitOverview: {
      powerRails: '5V VCC to soil sensor and relay; separate motor power supply recommended',
      pinAssignments: [
        { pin: 'A0', component: 'Soil Moisture AO', role: 'Analog volumetric moisture reading' },
        { pin: 'D7', component: '5V Relay IN', role: 'Active-LOW / Active-HIGH pump power switch' },
        { pin: 'D13', component: 'Green LED Anode', role: 'Pumping active indicator' }
      ],
      logicSummary: 'Monitors soil moisture on A0. If moisture drops below 400 (dry), energizes relay and green LED for 3 seconds.'
    }
  },
  {
    id: 'radar-distance-scanner',
    name: 'Radar Sonar Distance Scanner',
    category: 'Robotics & Actuators',
    difficulty: 'Advanced',
    estimatedTime: '20 mins',
    summary: 'Rotary sonar radar: sweeps SG90 servo motor 180° while taking pulsed ultrasonic range measurements.',
    description: 'Build a physical radar scanner inspired by submarine sonar. The SG90 servo motor pivots the HC-SR04 ultrasonic sensor from 15° to 165° while transmitting range findings over serial to map physical room obstacles.',
    learningObjectives: [
      'Control precision servo motor angular positions using PWM pulses (Servo.h)',
      'Synchronize motor positioning with ultrasonic echo ping timing',
      'Format real-time coordinate data for radar visualizations'
    ],
    tags: ['Servo Motor', 'HC-SR04', 'Radar', 'Robotics', 'Mapping'],
    selectedComponentIds: ['uno', 'servo-motor', 'ultrasonic', 'led', 'resistor', 'breadboard'],
    componentCounts: { 'servo-motor': 1, ultrasonic: 1, led: 1, resistor: 1 },
    ledColors: ['Blue'],
    resistorValueCounts: [
      { value: '220Ω', count: 1, label: 'LED Current Limiter' }
    ],
    resistors: [
      { id: 'R1', value: '220Ω', label: 'LED Resistor' }
    ],
    componentConnectionModes: {
      'servo-motor': 'direct',
      ultrasonic: 'direct',
      led: 'breadboard',
      resistor: 'breadboard'
    },
    intent: 'Radar distance scanner sweeping SG90 servo motor back and forth with HC-SR04 ultrasonic distance sensor.',
    circuitOverview: {
      powerRails: '5V / GND shared rails (ensure sufficient current for servo movement)',
      pinAssignments: [
        { pin: 'D9', component: 'SG90 Servo PWM', role: '50Hz angular position signal' },
        { pin: 'D10', component: 'HC-SR04 Trig', role: 'Ultrasonic trigger pulse' },
        { pin: 'D11', component: 'HC-SR04 Echo', role: 'Ultrasonic echo return pulse' },
        { pin: 'D13', component: 'Blue LED Anode', role: 'Sweep active status indicator' }
      ],
      logicSummary: 'Sweeps servo 15° to 165° in 1° steps; at each angle triggers ultrasonic ping and transmits angle & distance.'
    }
  },
  {
    id: 'button-toggle-debounce',
    name: 'Push Button Latch & Debounce',
    category: 'Basics & Digital I/O',
    difficulty: 'Beginner',
    estimatedTime: '8 mins',
    summary: 'Tactile momentary push button latching switch with robust software debouncing algorithm.',
    description: 'Learn how to handle real-world mechanical switch bounce. Implements digital input pull-down conditioning with a 10kΩ resistor and software debouncing to cleanly toggle an LED on and off with each press.',
    learningObjectives: [
      'Master digital switch input using digitalRead() with pull-down resistor',
      'Understand mechanical contact bounce and write software debouncing routines',
      'Toggle boolean system states on button press release edges'
    ],
    tags: ['Push Button', 'Debounce', 'Digital Input', 'Latching Switch'],
    selectedComponentIds: ['uno', 'push-button', 'resistor', 'led', 'breadboard'],
    componentCounts: { 'push-button': 1, resistor: 2, led: 1 },
    ledColors: ['Green'],
    resistorValueCounts: [
      { value: '10kΩ', count: 1, label: 'Button Pull-Down' },
      { value: '220Ω', count: 1, label: 'LED Current Limiter' }
    ],
    resistors: [
      { id: 'R1', value: '10kΩ', label: 'Button Pull-Down' },
      { id: 'R2', value: '220Ω', label: 'Green LED Resistor' }
    ],
    componentConnectionModes: {
      'push-button': 'breadboard',
      resistor: 'breadboard',
      led: 'breadboard'
    },
    intent: 'Push button toggle switch controlling a green LED with 10k ohm pull-down resistor and button debouncing.',
    circuitOverview: {
      powerRails: '5V to Button terminal 1; GND through 10k resistor to terminal 2',
      pinAssignments: [
        { pin: 'D2', component: 'Push Button Signal', role: 'Digital input with 10kΩ pull-down' },
        { pin: 'D13', component: 'Green LED Anode', role: 'Latched state illumination' }
      ],
      logicSummary: 'Debounces button input over 50ms window; on valid press edge, inverts the LED boolean state.'
    }
  },
  {
    id: 'gas-smoke-detector',
    name: 'MQ-2 Gas & Smoke Detector',
    category: 'Environmental & Climate',
    difficulty: 'Intermediate',
    estimatedTime: '15 mins',
    summary: 'Combustible gas and smoke detection monitor with safe/danger LEDs and high-pitch buzzer siren.',
    description: 'Construct an industrial safety monitor using the MQ-2 analog electrochemical gas sensor. Monitors methane, butane, LPG, and smoke concentration with Green (Safe) and Red (Hazard) indicator LEDs and an alarm buzzer.',
    learningObjectives: [
      'Interface MQ-2 analog heating sensor and read PPM proportional voltages',
      'Establish baseline clean-air calibration vs smoke hazard thresholds',
      'Trigger multi-level escalation alarms (audible tone + visual warning)'
    ],
    tags: ['Gas Sensor', 'MQ-2', 'Smoke Alarm', 'Safety', 'Analog Read'],
    selectedComponentIds: ['uno', 'gas-sensor', 'buzzer', 'led', 'resistor', 'breadboard'],
    componentCounts: { 'gas-sensor': 1, buzzer: 1, led: 2, resistor: 2 },
    ledColors: ['Green', 'Red'],
    resistorValueCounts: [
      { value: '220Ω', count: 2, label: 'LED Current Limiter' }
    ],
    resistors: [
      { id: 'R1', value: '220Ω', label: 'Green LED Resistor' },
      { id: 'R2', value: '220Ω', label: 'Red LED Resistor' }
    ],
    componentConnectionModes: {
      'gas-sensor': 'direct',
      buzzer: 'breadboard',
      led: 'breadboard',
      resistor: 'breadboard'
    },
    intent: 'Gas and smoke detector using MQ-2 sensor, buzzer, green safe LED and red alarm LED.',
    circuitOverview: {
      powerRails: '5V VCC and Common GND (sensor internal heater requires stable 5V)',
      pinAssignments: [
        { pin: 'A0', component: 'MQ-2 Sensor AO', role: 'Analog gas concentration signal' },
        { pin: 'D12', component: 'Green LED Anode', role: 'Clean air / safe baseline status' },
        { pin: 'D13', component: 'Red LED Anode', role: 'Hazardous gas warning indicator' },
        { pin: 'D8', component: 'Piezo Buzzer (+)', role: 'Hazard alarm siren' }
      ],
      logicSummary: 'Continuously reads A0 analog voltage; if gas reading exceeds 350, activates red LED and sounds siren.'
    }
  },
  {
    id: 'dht11-weather-station',
    name: 'DHT11 Climate Weather Station',
    category: 'Environmental & Climate',
    difficulty: 'Intermediate',
    estimatedTime: '12 mins',
    summary: 'Digital ambient weather monitor measuring temperature and relative humidity with comfort LED.',
    description: 'Interface the DHT11 digital humidity and temperature composite sensor. Decodes capacitive relative humidity and thermistor temperature data using a single wire bus with 10kΩ pull-up resistor.',
    learningObjectives: [
      'Communicate with single-bus digital climate sensors (DHT11 protocol)',
      'Simultaneously capture relative humidity (%) and temperature (°C)',
      'Format serialized telemetry data for weather station dashboards'
    ],
    tags: ['DHT11', 'Humidity', 'Temperature', 'Climate', 'Weather'],
    selectedComponentIds: ['uno', 'dht11', 'resistor', 'led', 'buzzer', 'breadboard'],
    componentCounts: { dht11: 1, resistor: 2, led: 1, buzzer: 1 },
    ledColors: ['Blue'],
    resistorValueCounts: [
      { value: '10kΩ', count: 1, label: 'DHT11 Data Pull-Up' },
      { value: '220Ω', count: 1, label: 'LED Current Limiter' }
    ],
    resistors: [
      { id: 'R1', value: '10kΩ', label: 'DHT11 Pull-Up' },
      { id: 'R2', value: '220Ω', label: 'Blue LED Resistor' }
    ],
    componentConnectionModes: {
      dht11: 'direct',
      buzzer: 'breadboard',
      led: 'breadboard',
      resistor: 'breadboard'
    },
    intent: 'DHT11 digital temperature and humidity sensor with 10k pull up resistor and LED indicator.',
    circuitOverview: {
      powerRails: '5V VCC and GND with 10k pull-up resistor on DATA line',
      pinAssignments: [
        { pin: 'D2', component: 'DHT11 DATA', role: 'Single-wire bidirectional data bus' },
        { pin: 'D13', component: 'Blue LED Anode', role: 'Comfort range status indicator' },
        { pin: 'D8', component: 'Piezo Buzzer (+)', role: 'Threshold alarm' }
      ],
      logicSummary: 'Queries DHT11 every 2 seconds; prints temperature and humidity to serial and updates status LED.'
    }
  },
  {
    id: 'joystick-servo-steer',
    name: 'Dual-Axis Joystick Robotic Steering',
    category: 'Robotics & Actuators',
    difficulty: 'Advanced',
    estimatedTime: '15 mins',
    summary: 'Interactive manual robotic steering: translates 2-axis analog joystick positions into servo angles.',
    description: 'Build an interactive analog robotic teleoperation controller. Reads X-axis and Y-axis potentiometers from an analog thumb joystick, maps 0-1023 ADC values into 0-180 servo degrees, and responds to joystick push-button clicks.',
    learningObjectives: [
      'Read 2-axis analog joystick potentiometers via dual ADC channels (A0, A1)',
      'Use the map() function to scale potentiometer ranges to 0-180 degree servo limits',
      'Incorporate joystick push-button click for reset or emergency brake triggers'
    ],
    tags: ['Joystick', 'Servo Motor', 'Analog Read', 'Robotics', 'Mapping'],
    selectedComponentIds: ['uno', 'joystick', 'servo-motor', 'led', 'resistor', 'breadboard'],
    componentCounts: { joystick: 1, 'servo-motor': 1, led: 1, resistor: 1 },
    ledColors: ['Orange'],
    resistorValueCounts: [
      { value: '220Ω', count: 1, label: 'LED Current Limiter' }
    ],
    resistors: [
      { id: 'R1', value: '220Ω', label: 'Orange LED Resistor' }
    ],
    componentConnectionModes: {
      joystick: 'direct',
      'servo-motor': 'direct',
      led: 'breadboard',
      resistor: 'breadboard'
    },
    intent: 'Analog 2-axis joystick controlling SG90 servo motor angle with orange status LED.',
    circuitOverview: {
      powerRails: '5V VCC and Common GND rails',
      pinAssignments: [
        { pin: 'A0', component: 'Joystick VRx', role: 'Analog X-axis potentiometer reading' },
        { pin: 'A1', component: 'Joystick VRy', role: 'Analog Y-axis potentiometer reading' },
        { pin: 'D9', component: 'SG90 Servo PWM', role: 'Real-time steering position signal' },
        { pin: 'D13', component: 'Orange LED Anode', role: 'Control active status indicator' }
      ],
      logicSummary: 'Reads VRx (0-1023), maps to servo angle (0-180°), writes PWM pulse to servo, and lights orange LED.'
    }
  },
  {
    id: 'interrupt-button-counter',
    name: 'Interrupt Button Counter (attachInterrupt)',
    category: 'Basics & Digital I/O',
    difficulty: 'Intermediate',
    estimatedTime: '12 mins',
    summary: 'Push button on interrupt pin D2 toggles an LED and counts presses inside an ISR — even while loop() is stuck in delay().',
    description: 'Learn hardware interrupts with attachInterrupt(): a tactile push button wired to D2 with a 10kΩ pull-down resistor (pressed = HIGH) fires an Interrupt Service Routine on the RISING edge. The ISR toggles a red LED and increments a volatile counter instantly, even while loop() is sleeping in delay(2000) — something polling with digitalRead() would miss. Serial prints the press count each loop.',
    learningObjectives: [
      'Wire a push button to external-interrupt pin D2 with a 10kΩ pull-down resistor (pressed = HIGH)',
      'Register an ISR with attachInterrupt(digitalPinToInterrupt(2), handler, RISING)',
      'Share data between ISR and loop() safely with volatile variables',
      'See why interrupts beat polling: presses are caught even during delay(2000)'
    ],
    tags: ['attachInterrupt', 'Interrupt', 'ISR', 'Push Button', 'volatile', 'D2'],
    selectedComponentIds: ['uno', 'push-button', 'resistor', 'led', 'breadboard'],
    componentCounts: { 'push-button': 1, resistor: 2, led: 1 },
    ledColors: ['Red'],
    resistorValueCounts: [
      { value: '10kΩ', count: 1, label: 'Button Pull-Down' },
      { value: '220Ω', count: 1, label: 'LED Current Limiter' }
    ],
    resistors: [
      { id: 'R1', value: '10kΩ', label: 'Button Pull-Down' },
      { id: 'R2', value: '220Ω', label: 'Red LED Resistor' }
    ],
    componentConnectionModes: {
      'push-button': 'breadboard',
      resistor: 'breadboard',
      led: 'breadboard'
    },
    intent: 'Push button interrupt counter using attachInterrupt on digital pin 2 with 10k ohm pull-down resistor: each press toggles a red LED on pin 13 and increments a volatile counter printed to Serial, even during delay.',
    circuitOverview: {
      powerRails: '5V to Button terminal 1; GND through 10kΩ pull-down resistor to terminal 2 / D2 node',
      pinAssignments: [
        { pin: 'D2', component: 'Push Button Signal', role: 'External interrupt input (RISING edge, 10kΩ pull-down)' },
        { pin: 'D13', component: 'Red LED Anode', role: 'LED toggled inside the ISR via 220Ω resistor' }
      ],
      logicSummary: 'attachInterrupt(digitalPinToInterrupt(2), onButtonPress, RISING): each press runs the ISR immediately — volatile pressCount++ and LED toggle — while loop() prints the count and sleeps in delay(2000).'
    }
  }
];

export const TEMPLATE_CATEGORIES: TemplateCategory[] = [
  'All',
  'Basics & Digital I/O',
  'Sensors & Security',
  'Home Automation',
  'Environmental & Climate',
  'Robotics & Actuators'
];
