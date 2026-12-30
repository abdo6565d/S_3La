import type { ComponentDefinition, WorkspaceCategory } from '../../types/circuitWorkspace';

export const COMPONENT_CATEGORIES: { id: WorkspaceCategory; name: string; description: string }[] = [
  { id: 'microcontrollers', name: 'Microcontrollers', description: 'Programmable brain boards & dev kits' },
  { id: 'sensors', name: 'Sensors', description: 'Distance, temperature, light, motion & analog inputs' },
  { id: 'output', name: 'Output & Actuators', description: 'LEDs, motors, buzzers, screens & relays' },
  { id: 'basic', name: 'Basic Components', description: 'Breadboards, resistors, capacitors & switches' },
  { id: 'power', name: 'Power & Regulators', description: 'Batteries, DC sources & 5V regulators' },
];

export const WORKSPACE_COMPONENTS: ComponentDefinition[] = [
  // --- 1. MICROCONTROLLERS ---
  {
    id: 'arduino-uno',
    name: 'Arduino Uno R3',
    category: 'microcontrollers',
    description: 'ATmega328P microcontroller with 14 digital I/O pins, 6 analog inputs, and 16 MHz clock.',
    width: 245,
    height: 160,
    tags: ['Arduino', 'Uno', 'ATmega328P', 'MCU'],
    defaultProperties: {
      boardType: 'Arduino Uno R3',
      clockSpeed: '16 MHz',
      operatingVoltage: '5V'
    },
    pins: [
      // Top header: Digital pins D0-D13, GND, AREF
      { id: 'd0', name: 'D0 (RX)', label: 'D0', type: 'digital', x: 75, y: 14, description: 'Digital Pin 0 / Serial RX' },
      { id: 'd1', name: 'D1 (TX)', label: 'D1', type: 'digital', x: 86, y: 14, description: 'Digital Pin 1 / Serial TX' },
      { id: 'd2', name: 'D2', label: 'D2', type: 'digital', x: 97, y: 14, description: 'Digital Pin 2' },
      { id: 'd3', name: 'D3 (~)', label: 'D3', type: 'digital', x: 108, y: 14, description: 'Digital Pin 3 (PWM)' },
      { id: 'd4', name: 'D4', label: 'D4', type: 'digital', x: 119, y: 14, description: 'Digital Pin 4' },
      { id: 'd5', name: 'D5 (~)', label: 'D5', type: 'digital', x: 130, y: 14, description: 'Digital Pin 5 (PWM)' },
      { id: 'd6', name: 'D6 (~)', label: 'D6', type: 'digital', x: 141, y: 14, description: 'Digital Pin 6 (PWM)' },
      { id: 'd7', name: 'D7', label: 'D7', type: 'digital', x: 152, y: 14, description: 'Digital Pin 7' },
      { id: 'd8', name: 'D8', label: 'D8', type: 'digital', x: 165, y: 14, description: 'Digital Pin 8' },
      { id: 'd9', name: 'D9 (~)', label: 'D9', type: 'digital', x: 176, y: 14, description: 'Digital Pin 9 (PWM)' },
      { id: 'd10', name: 'D10 (~)', label: 'D10', type: 'digital', x: 187, y: 14, description: 'Digital Pin 10 (PWM/SS)' },
      { id: 'd11', name: 'D11 (~)', label: 'D11', type: 'digital', x: 198, y: 14, description: 'Digital Pin 11 (PWM/MOSI)' },
      { id: 'd12', name: 'D12', label: 'D12', type: 'digital', x: 209, y: 14, description: 'Digital Pin 12 (MISO)' },
      { id: 'd13', name: 'D13', label: 'D13', type: 'digital', x: 220, y: 14, description: 'Digital Pin 13 (SCK/Built-in LED)' },
      { id: 'gnd-top', name: 'GND', label: 'GND', type: 'gnd', x: 231, y: 14, description: 'Ground' },
      
      // Bottom header: Power and Analog
      { id: 'vin', name: 'VIN', label: 'VIN', type: 'power', x: 80, y: 148, description: 'Voltage In (7-12V)' },
      { id: 'gnd-1', name: 'GND 1', label: 'GND', type: 'gnd', x: 92, y: 148, description: 'Ground' },
      { id: 'gnd-2', name: 'GND 2', label: 'GND', type: 'gnd', x: 104, y: 148, description: 'Ground' },
      { id: '5v', name: '5V', label: '5V', type: 'power', x: 116, y: 148, description: '5V Regulated Output' },
      { id: '3v3', name: '3.3V', label: '3.3V', type: 'power', x: 128, y: 148, description: '3.3V Regulated Output' },
      { id: 'reset', name: 'RESET', label: 'RST', type: 'signal', x: 140, y: 148, description: 'Reset Pin' },
      { id: 'a0', name: 'A0', label: 'A0', type: 'analog', x: 165, y: 148, description: 'Analog Input 0' },
      { id: 'a1', name: 'A1', label: 'A1', type: 'analog', x: 176, y: 148, description: 'Analog Input 1' },
      { id: 'a2', name: 'A2', label: 'A2', type: 'analog', x: 187, y: 148, description: 'Analog Input 2' },
      { id: 'a3', name: 'A3', label: 'A3', type: 'analog', x: 198, y: 148, description: 'Analog Input 3' },
      { id: 'a4', name: 'A4 (SDA)', label: 'A4', type: 'analog', x: 209, y: 148, description: 'Analog Input 4 / I2C SDA' },
      { id: 'a5', name: 'A5 (SCL)', label: 'A5', type: 'analog', x: 220, y: 148, description: 'Analog Input 5 / I2C SCL' }
    ]
  },
  {
    id: 'esp32-devkit',
    name: 'ESP32 NodeMCU',
    category: 'microcontrollers',
    description: 'Dual-core 240MHz Wi-Fi and Bluetooth IoT board with 30 header pins.',
    width: 140,
    height: 180,
    tags: ['ESP32', 'WiFi', 'Bluetooth', 'IoT'],
    defaultProperties: {
      boardType: 'ESP32 DevKit V1',
      flashSize: '4MB',
      operatingVoltage: '3.3V'
    },
    pins: [
      { id: '3v3', name: '3V3', label: '3V3', type: 'power', x: 14, y: 30, description: '3.3V Output' },
      { id: 'en', name: 'EN', label: 'EN', type: 'signal', x: 14, y: 50, description: 'Enable/Reset' },
      { id: 'gnd-l', name: 'GND', label: 'GND', type: 'gnd', x: 14, y: 70, description: 'Ground' },
      { id: 'd2', name: 'D2', label: 'D2', type: 'digital', x: 14, y: 90, description: 'GPIO2' },
      { id: 'd4', name: 'D4', label: 'D4', type: 'digital', x: 14, y: 110, description: 'GPIO4' },
      { id: 'vin', name: 'VIN (5V)', label: 'VIN', type: 'power', x: 126, y: 30, description: '5V Input' },
      { id: 'gnd-r', name: 'GND', label: 'GND', type: 'gnd', x: 126, y: 50, description: 'Ground' },
      { id: 'd21', name: 'D21 (SDA)', label: 'D21', type: 'digital', x: 126, y: 90, description: 'I2C SDA' },
      { id: 'd22', name: 'D22 (SCL)', label: 'D22', type: 'digital', x: 126, y: 110, description: 'I2C SCL' }
    ]
  },

  // --- 2. SENSORS ---
  {
    id: 'hc-sr04',
    name: 'HC-SR04 Ultrasonic',
    category: 'sensors',
    description: 'Sonar distance sensor measuring from 2 cm to 400 cm with millimeter precision.',
    width: 150,
    height: 90,
    tags: ['Ultrasonic', 'Sonar', 'Distance', 'Range'],
    defaultProperties: {
      thresholdCm: 20,
      maxRangeCm: 400,
      minRangeCm: 2,
      triggerPin: 'D9',
      echoPin: 'D10',
      sensorValue: 25,
      sensorControl: {
        enabled: true,
        widgetType: 'slider',
        label: 'Ultrasonic Distance (Echo Timing)',
        description: 'Echo pin generates digital high pulse proportional to distance (duration = distance * 58.2 µs).',
        sliderConfig: {
          minValue: 2,
          maxValue: 400,
          defaultValue: 25,
          step: 1,
          unit: 'cm'
        },
        signalMapping: {
          targetPinId: 'echo',
          signalFormat: 'calculated_digital',
          adcResolution: 1023,
          voltageScale: 5.0,
          codeFunctionName: 'pulseIn(echoPin, HIGH)',
          variableBindingName: 'distance'
        }
      }
    },
    pins: [
      { id: 'vcc', name: 'VCC (+5V)', label: 'VCC', type: 'power', x: 38, y: 76, description: '5V Power Supply' },
      { id: 'trig', name: 'Trig', label: 'TRIG', type: 'digital', x: 62, y: 76, description: 'Trigger Pulse Input' },
      { id: 'echo', name: 'Echo', label: 'ECHO', type: 'digital', x: 88, y: 76, description: 'Echo Pulse Output' },
      { id: 'gnd', name: 'GND', label: 'GND', type: 'gnd', x: 112, y: 76, description: 'Ground' }
    ]
  },
  {
    id: 'ldr-module',
    name: 'LDR Light Sensor',
    category: 'sensors',
    description: 'Cadmium-sulfide photoresistor module measuring ambient illumination levels.',
    width: 100,
    height: 80,
    tags: ['Light', 'Photoresistor', 'LDR', 'Lux'],
    defaultProperties: {
      luxThreshold: 500,
      dayNightMode: 'Auto',
      sensorValue: 500,
      sensorControl: {
        enabled: true,
        widgetType: 'slider',
        label: 'LDR Ambient Light Illumination',
        description: 'Photoresistor module outputs analog voltage (0-5V) to Arduino ADC (0-1023).',
        sliderConfig: {
          minValue: 0,
          maxValue: 1000,
          defaultValue: 500,
          step: 10,
          unit: 'lux'
        },
        signalMapping: {
          targetPinId: 'ao',
          signalFormat: 'raw_analog',
          adcResolution: 1023,
          voltageScale: 5.0,
          codeFunctionName: 'analogRead(ldrPin)',
          variableBindingName: 'lightLux'
        }
      }
    },
    pins: [
      { id: 'vcc', name: 'VCC (5V)', label: 'VCC', type: 'power', x: 25, y: 68, description: 'Power 5V' },
      { id: 'gnd', name: 'GND', label: 'GND', type: 'gnd', x: 50, y: 68, description: 'Ground' },
      { id: 'ao', name: 'AO (Analog)', label: 'AO', type: 'analog', x: 75, y: 68, description: 'Analog Light Output' }
    ]
  },
  {
    id: 'ds18b20-probe',
    name: 'DS18B20 Temp Probe',
    category: 'sensors',
    description: 'High-accuracy 1-Wire digital thermometer (-55°C to +125°C).',
    width: 120,
    height: 70,
    tags: ['Temperature', 'Thermometer', '1-Wire', 'Temp'],
    defaultProperties: {
      targetTemp: 28,
      alertThreshold: 35,
      unit: 'Celsius',
      sensorValue: 28,
      sensorControl: {
        enabled: true,
        widgetType: 'slider',
        label: 'DS18B20 Digital Temperature',
        description: 'Dallas 1-Wire digital bus protocol sensor returning calibrated temperature readings.',
        sliderConfig: {
          minValue: -55,
          maxValue: 125,
          defaultValue: 28,
          step: 0.5,
          unit: '°C'
        },
        signalMapping: {
          targetPinId: 'data',
          signalFormat: 'calculated_digital',
          adcResolution: 1023,
          voltageScale: 5.0,
          codeFunctionName: 'sensors.getTempCByIndex(0)',
          variableBindingName: 'tempCelsius'
        }
      }
    },
    pins: [
      { id: 'vcc', name: 'Red (VCC 5V)', label: 'VCC', type: 'power', x: 30, y: 56, description: 'Red wire (5V)' },
      { id: 'data', name: 'Yellow (DATA)', label: 'DATA', type: 'signal', x: 60, y: 56, description: 'Yellow wire (Digital 1-Wire)' },
      { id: 'gnd', name: 'Black (GND)', label: 'GND', type: 'gnd', x: 90, y: 56, description: 'Black wire (GND)' }
    ]
  },
  {
    id: 'dht11-sensor',
    name: 'DHT11 Temp & Humidity',
    category: 'sensors',
    description: 'Digital ambient temperature and relative humidity sensor.',
    width: 90,
    height: 100,
    tags: ['DHT11', 'Humidity', 'Temperature', 'Weather'],
    defaultProperties: {
      tempThreshold: 30,
      humidityThreshold: 60,
      sensorValue: 25,
      humidity: 55,
      sensorControl: {
        enabled: true,
        widgetType: 'slider',
        label: 'DHT11 Temperature & Humidity',
        description: 'Single-bus serial digital packet streaming humidity percentage and temperature. Temperature and humidity each have their own independent slider.',
        sliderConfig: {
          minValue: 0,
          maxValue: 50,
          defaultValue: 25,
          step: 0.5,
          unit: '°C'
        },
        secondarySliderConfig: {
          label: 'Humidity',
          propertyKey: 'humidity',
          codeFunctionName: 'dht.readHumidity()',
          minValue: 0,
          maxValue: 100,
          defaultValue: 55,
          step: 1,
          unit: '%RH'
        },
        signalMapping: {
          targetPinId: 'data',
          signalFormat: 'calculated_digital',
          adcResolution: 1023,
          voltageScale: 5.0,
          codeFunctionName: 'dht.readTemperature()',
          variableBindingName: 'tempCelsius'
        }
      }
    },
    pins: [
      { id: 'vcc', name: 'VCC (5V)', label: 'VCC', type: 'power', x: 22, y: 88, description: '5V Power' },
      { id: 'data', name: 'DATA', label: 'DATA', type: 'digital', x: 45, y: 88, description: 'Serial Data Pin' },
      { id: 'gnd', name: 'GND', label: 'GND', type: 'gnd', x: 68, y: 88, description: 'Ground' }
    ]
  },
  {
    id: 'pir-sensor',
    name: 'PIR Motion Detector',
    category: 'sensors',
    description: 'HC-SR501 passive infrared motion sensor. Detection range (3-7 m) and hold time are set manually on the board, like its real trim pots; OUT goes HIGH only when a moving person is inside that range.',
    width: 110,
    height: 90,
    tags: ['PIR', 'Motion', 'Security', 'Infrared', 'HC-SR501'],
    defaultProperties: {
      // Person distance in metres (primary slider / sensorValue).
      sensorValue: 3,
      // Board configuration, like the HC-SR501 trim pots:
      detectionRangeM: 5,   // SENS pot: 3-7 m detection range
      holdSeconds: 3,       // TIME pot: OUT stays HIGH this long after motion
      motionActive: false,  // is the person moving right now?
      sensorControl: {
        enabled: true,
        widgetType: 'slider',
        label: 'PIR Motion — Person & Detection Area',
        description: 'Set the detection range on the board (SENS, 3-7 m) and the hold time (TIME). OUT triggers HIGH only when the person moves inside the detection area; outside the range it never triggers.',
        sliderConfig: {
          label: 'Person distance',
          minValue: 0,
          maxValue: 10,
          defaultValue: 3,
          step: 0.5,
          unit: 'm'
        },
        secondarySliderConfig: {
          label: 'Detection range (board SENS)',
          propertyKey: 'detectionRangeM',
          minValue: 3,
          maxValue: 7,
          defaultValue: 5,
          step: 0.5,
          unit: 'm'
        },
        extraSliders: [
          {
            label: 'Hold time (board TIME)',
            propertyKey: 'holdSeconds',
            minValue: 1,
            maxValue: 30,
            defaultValue: 3,
            step: 1,
            unit: 's'
          }
        ],
        toggleProperty: {
          propertyKey: 'motionActive',
          label: 'Person motion',
          onLabel: 'Moving — motion in the area',
          offLabel: 'Still — no motion'
        },
        toggleConfig: {
          activeState: 'HIGH',
          highLabel: 'Motion Detected (HIGH / 1)',
          lowLabel: 'No Motion / Idle (LOW / 0)',
          defaultState: false
        },
        signalMapping: {
          targetPinId: 'out',
          signalFormat: 'signal_state',
          adcResolution: 1023,
          voltageScale: 5.0,
          codeFunctionName: 'digitalRead(pirPin)',
          variableBindingName: 'motionDetected'
        }
      }
    },
    pins: [
      { id: 'vcc', name: 'VCC (5V)', label: 'VCC', type: 'power', x: 28, y: 76, description: '5V Supply' },
      { id: 'out', name: 'OUT (Signal)', label: 'OUT', type: 'digital', x: 55, y: 76, description: 'Digital Motion High/Low' },
      { id: 'gnd', name: 'GND', label: 'GND', type: 'gnd', x: 82, y: 76, description: 'Ground' }
    ]
  },
  {
    id: 'potentiometer',
    name: 'Rotary Potentiometer',
    category: 'sensors',
    description: '10kΩ variable resistor with smooth control dial for analog tuning.',
    width: 90,
    height: 90,
    tags: ['Potentiometer', 'Knob', 'Analog', '10k'],
    defaultProperties: {
      resistance: '10kΩ',
      currentValue: 512,
      sensorValue: 512,
      sensorControl: {
        enabled: true,
        widgetType: 'slider',
        label: 'Potentiometer Wiper Output',
        description: 'Analog voltage divider producing 0–1023 ADC digital output into Arduino.',
        sliderConfig: {
          minValue: 0,
          maxValue: 1023,
          defaultValue: 512,
          step: 1,
          unit: 'ADC'
        },
        signalMapping: {
          targetPinId: 'wiper',
          signalFormat: 'raw_analog',
          adcResolution: 1023,
          voltageScale: 5.0,
          codeFunctionName: 'analogRead(potPin)',
          variableBindingName: 'potValue'
        }
      }
    },
    pins: [
      { id: 'vcc', name: 'Terminal 1 (5V)', label: '5V', type: 'power', x: 20, y: 78, description: 'VCC 5V' },
      { id: 'wiper', name: 'Wiper (Analog Out)', label: 'SIG', type: 'analog', x: 45, y: 78, description: 'Analog Output' },
      { id: 'gnd', name: 'Terminal 2 (GND)', label: 'GND', type: 'gnd', x: 70, y: 78, description: 'Ground' }
    ]
  },

  // --- 3. OUTPUT & ACTUATORS ---
  {
    id: 'led-5mm',
    name: 'LED (5mm)',
    category: 'output',
    description: 'Standard 5mm light emitting diode for status indication and illumination.',
    width: 80,
    height: 90,
    tags: ['LED', 'Light', 'Indicator', 'Diode'],
    defaultProperties: {
      color: 'Red',
      state: 'OFF',
      blinkRateMs: 500
    },
    pins: [
      { id: 'anode', name: 'Anode (+) Long Leg', label: 'A(+)', type: 'digital', x: 30, y: 80, description: 'Positive leg (Connect to Digital Pin via Resistor)' },
      { id: 'cathode', name: 'Cathode (-) Short Leg', label: 'K(-)', type: 'gnd', x: 50, y: 80, description: 'Negative leg (Connect to GND)' }
    ]
  },
  {
    id: 'sg90-servo',
    name: 'SG90 Micro Servo',
    category: 'output',
    description: 'Precision position motor with 0° to 180° rotation angle via PWM.',
    width: 120,
    height: 110,
    tags: ['Servo', 'Motor', 'SG90', 'PWM', 'Robot'],
    defaultProperties: {
      angle: 90,
      minAngle: 0,
      maxAngle: 180
    },
    pins: [
      { id: 'gnd', name: 'Brown Wire (GND)', label: 'GND', type: 'gnd', x: 32, y: 96, description: 'Ground' },
      { id: 'vcc', name: 'Red Wire (VCC 5V)', label: 'VCC', type: 'power', x: 60, y: 96, description: '5V Power' },
      { id: 'pwm', name: 'Orange Wire (PWM)', label: 'PWM', type: 'digital', x: 88, y: 96, description: 'PWM Signal (e.g. Pin 9)' }
    ]
  },
  {
    id: 'dc-motor',
    name: 'DC Motor & Fan',
    category: 'output',
    description: 'High-speed rotary DC motor with propeller fan blade.',
    width: 110,
    height: 110,
    tags: ['Motor', 'Fan', 'DC', 'Actuator'],
    defaultProperties: {
      speedPercent: 0,
      direction: 'CW'
    },
    pins: [
      { id: 'pos', name: 'Positive Terminal (+)', label: '+', type: 'power', x: 35, y: 96, description: 'Positive DC Power' },
      { id: 'neg', name: 'Negative Terminal (-)', label: '-', type: 'gnd', x: 75, y: 96, description: 'Ground / Driver Output' }
    ]
  },
  {
    id: 'piezo-buzzer',
    name: 'Piezo Buzzer',
    category: 'output',
    description: 'Acoustic audio transducer for alert beeps and tone frequencies.',
    width: 80,
    height: 80,
    tags: ['Buzzer', 'Sound', 'Alarm', 'Speaker'],
    defaultProperties: {
      frequencyHz: 1000,
      state: 'OFF'
    },
    pins: [
      { id: 'pos', name: 'Positive (+)', label: '+', type: 'digital', x: 28, y: 68, description: 'Positive signal' },
      { id: 'gnd', name: 'Negative (-)', label: '-', type: 'gnd', x: 52, y: 68, description: 'Ground' }
    ]
  },
  {
    id: 'lcd-1602-i2c',
    name: '16x2 LCD Display (I2C)',
    category: 'output',
    description: 'Liquid crystal alphanumeric display with I2C backpack interface (0x27).',
    width: 170,
    height: 90,
    tags: ['LCD', 'Display', 'Screen', 'I2C'],
    defaultProperties: {
      line1: 'STEAM LAB 2026',
      line2: 'Ready...',
      backlight: true
    },
    pins: [
      { id: 'gnd', name: 'GND', label: 'GND', type: 'gnd', x: 30, y: 78, description: 'Ground' },
      { id: 'vcc', name: 'VCC (5V)', label: 'VCC', type: 'power', x: 60, y: 78, description: '5V Power' },
      { id: 'sda', name: 'SDA (Data)', label: 'SDA', type: 'signal', x: 90, y: 78, description: 'I2C Serial Data (A4)' },
      { id: 'scl', name: 'SCL (Clock)', label: 'SCL', type: 'signal', x: 120, y: 78, description: 'I2C Serial Clock (A5)' }
    ]
  },
  {
    id: 'relay-module',
    name: '5V Relay Module',
    category: 'output',
    description: 'Optocoupled electromechanical switch with NO / NC contact terminals.',
    width: 110,
    height: 90,
    tags: ['Relay', 'Switch', 'AC', 'High Power'],
    defaultProperties: {
      state: 'OPEN',
      triggerMode: 'Active LOW'
    },
    pins: [
      { id: 'vcc', name: 'VCC (5V)', label: 'VCC', type: 'power', x: 25, y: 78, description: '5V Supply' },
      { id: 'gnd', name: 'GND', label: 'GND', type: 'gnd', x: 55, y: 78, description: 'Ground' },
      { id: 'in', name: 'IN (Trigger)', label: 'IN', type: 'digital', x: 85, y: 78, description: 'Control Trigger Pin' },
      { id: 'no', name: 'NO (Normally Open)', label: 'NO', type: 'signal', x: 104, y: 22, description: 'Contact: closes to COM when energised' },
      { id: 'com', name: 'COM (Common)', label: 'COM', type: 'signal', x: 104, y: 38, description: 'Contact common terminal' },
      { id: 'nc', name: 'NC (Normally Closed)', label: 'NC', type: 'signal', x: 104, y: 54, description: 'Contact: closed to COM when idle' }
    ]
  },

  // --- 4. BASIC COMPONENTS ---
  {
    id: 'resistor-220',
    name: 'Resistor (220Ω)',
    category: 'basic',
    description: 'Current limiting axial carbon film resistor with color code bands.',
    width: 100,
    height: 45,
    tags: ['Resistor', '220', 'Current Limiter', 'Passive'],
    defaultProperties: {
      resistance: '220Ω',
      bands: ['Red', 'Red', 'Brown', 'Gold']
    },
    pins: [
      { id: 'pin-a', name: 'Terminal A', label: 'A', type: 'signal', x: 10, y: 22, description: 'Resistor Lead A' },
      { id: 'pin-b', name: 'Terminal B', label: 'B', type: 'signal', x: 90, y: 22, description: 'Resistor Lead B' }
    ]
  },
  {
    id: 'resistor-10k',
    name: 'Resistor (10kΩ)',
    category: 'basic',
    description: 'Pull-up / pull-down resistor for sensor circuits and buttons.',
    width: 100,
    height: 45,
    tags: ['Resistor', '10k', 'Pull-up', 'Passive'],
    defaultProperties: {
      resistance: '10kΩ',
      bands: ['Brown', 'Black', 'Orange', 'Gold']
    },
    pins: [
      { id: 'pin-a', name: 'Terminal A', label: 'A', type: 'signal', x: 10, y: 22, description: 'Resistor Lead A' },
      { id: 'pin-b', name: 'Terminal B', label: 'B', type: 'signal', x: 90, y: 22, description: 'Resistor Lead B' }
    ]
  },
  {
    id: 'push-button',
    name: 'Tactile Push Button',
    category: 'basic',
    description: '4-pin momentary push button switch for user triggers.',
    width: 80,
    height: 80,
    tags: ['Button', 'Switch', 'Tactile', 'Input'],
    defaultProperties: {
      isPressed: false,
      pullMode: 'Pull-down',
      sensorValue: 0,
      sensorControl: {
        enabled: true,
        widgetType: 'slider',
        label: 'Push Button Contact Force',
        description: 'Tactile switch input: slider simulates pressing the button (>= 50% gives HIGH / 1).',
        sliderConfig: {
          minValue: 0,
          maxValue: 100,
          defaultValue: 0,
          step: 10,
          unit: '%'
        },
        toggleConfig: {
          activeState: 'HIGH',
          highLabel: 'Pressed (HIGH / 1)',
          lowLabel: 'Released (LOW / 0)',
          defaultState: false
        },
        signalMapping: {
          targetPinId: 'pin-1b',
          signalFormat: 'signal_state',
          adcResolution: 1023,
          voltageScale: 5.0,
          codeFunctionName: 'digitalRead(buttonPin)',
          variableBindingName: 'buttonPressed'
        }
      }
    },
    pins: [
      { id: 'pin-1a', name: 'Pin 1A', label: '1A', type: 'signal', x: 15, y: 25, description: 'Contact Terminal 1' },
      { id: 'pin-1b', name: 'Pin 1B', label: '1B', type: 'signal', x: 65, y: 25, description: 'Contact Terminal 1 (Tied)' },
      { id: 'pin-2a', name: 'Pin 2A', label: '2A', type: 'signal', x: 15, y: 55, description: 'Contact Terminal 2' },
      { id: 'pin-2b', name: 'Pin 2B', label: '2B', type: 'signal', x: 65, y: 55, description: 'Contact Terminal 2 (Tied)' }
    ]
  },
  {
    id: 'breadboard-half',
    name: 'Half Breadboard (400 Tie)',
    category: 'basic',
    description: 'Solderless prototyping breadboard with split power rails (+ and -).',
    width: 250,
    height: 140,
    tags: ['Breadboard', 'Prototyping', 'Rails'],
    defaultProperties: {
      tiePoints: 400
    },
    pins: [
      { id: 'rail-top-pos', name: 'Top (+) Power Rail', label: '+', type: 'power', x: 40, y: 16, description: 'Positive Top Rail' },
      { id: 'rail-top-neg', name: 'Top (-) Ground Rail', label: '-', type: 'gnd', x: 210, y: 16, description: 'Negative Top Rail' },
      { id: 'row-a', name: 'Row A Center', label: 'A', type: 'signal', x: 70, y: 50, description: 'Terminal Tie Row A' },
      { id: 'row-e', name: 'Row E Center', label: 'E', type: 'signal', x: 180, y: 50, description: 'Terminal Tie Row E' },
      { id: 'rail-bot-pos', name: 'Bottom (+) Power Rail', label: '+', type: 'power', x: 40, y: 124, description: 'Positive Bottom Rail' },
      { id: 'rail-bot-neg', name: 'Bottom (-) Ground Rail', label: '-', type: 'gnd', x: 210, y: 124, description: 'Negative Bottom Rail' }
    ]
  },

  // --- 5. POWER & REGULATORS ---
  {
    id: 'battery-9v',
    name: '9V Alkaline Battery',
    category: 'power',
    description: 'Heavy duty 9V DC battery with snap connector terminals.',
    width: 100,
    height: 120,
    tags: ['Battery', '9V', 'Power', 'DC'],
    defaultProperties: {
      voltage: '9.0V',
      capacityMah: 550
    },
    pins: [
      { id: 'pos', name: 'Positive (+9V)', label: '+9V', type: 'power', x: 35, y: 22, description: 'Positive +9V Terminal' },
      { id: 'neg', name: 'Negative (GND)', label: 'GND', type: 'gnd', x: 65, y: 22, description: 'Negative Ground Terminal' }
    ]
  },
  {
    id: 'regulator-5v',
    name: '5V Voltage Regulator (LM7805)',
    category: 'power',
    description: 'Linear voltage regulator converting 7-18V input down to steady 5.0V.',
    width: 80,
    height: 80,
    tags: ['Regulator', 'LM7805', '5V', 'Power'],
    defaultProperties: {
      inputVoltage: '7-12V',
      outputVoltage: '5.0V',
      maxCurrent: '1.5A'
    },
    pins: [
      { id: 'in', name: 'Input (Vin 7-12V)', label: 'IN', type: 'power', x: 20, y: 68, description: 'Voltage Input' },
      { id: 'gnd', name: 'Ground (GND)', label: 'GND', type: 'gnd', x: 40, y: 68, description: 'Common Ground' },
      { id: 'out', name: 'Output (5V Vout)', label: 'OUT', type: 'power', x: 60, y: 68, description: 'Regulated 5V Output' }
    ]
  },
  {
    id: 'usb-power-5v',
    name: '5V USB Power Source',
    category: 'power',
    description: 'Standard 5.0V DC regulated USB lab power supply.',
    width: 90,
    height: 60,
    tags: ['USB', 'Power', '5V', 'VCC'],
    defaultProperties: {
      voltage: '5.0V',
      maxCurrent: '2.0A'
    },
    pins: [
      { id: 'vcc', name: 'USB +5V VBUS', label: '+5V', type: 'power', x: 25, y: 44, description: 'Regulated 5V Output' },
      { id: 'gnd', name: 'USB Ground', label: 'GND', type: 'gnd', x: 65, y: 44, description: 'Power Ground' }
    ]
  },
  {
    id: 'avometer-dmm',
    name: 'Digital Avometer (Multimeter)',
    category: 'basic',
    description: 'Precision digital multimeter with LCD screen, rotary dial (Volts, Amperes, Ohms), and Red/Black test probes.',
    width: 150,
    height: 190,
    tags: ['Avometer', 'Multimeter', 'Voltmeter', 'Ammeter', 'Tester', 'DMM', 'Probes'],
    defaultProperties: {
      mode: 'voltmeter', // 'voltmeter' | 'ammeter' | 'ohmmeter'
      range: 'auto',
      redAttachedTo: '',
      blackAttachedTo: ''
    },
    pins: [
      { id: 'probe-v-omega', name: 'V/Ω Input Jack (Red +)', label: 'V/Ω', type: 'signal', x: 45, y: 165, description: 'Red Positive Probe Socket (Voltage / Ohms)' },
      { id: 'probe-com', name: 'COM Common Jack (Black -)', label: 'COM', type: 'gnd', x: 75, y: 165, description: 'Black Common Ground Socket (Reference)' },
      { id: 'probe-10a', name: '10A Current Jack (Red +)', label: '10A', type: 'signal', x: 105, y: 165, description: 'Red Current Probe Socket (Ammeter)' }
    ]
  }
];

export const STARTER_CODE_TEMPLATES = [
  {
    id: 'ultrasonic-radar',
    title: 'Ultrasonic Distance Radar & LED Alarm',
    description: 'Measures obstacle distance with HC-SR04; sounds buzzer and illuminates LED if closer than 15 cm.',
    language: 'cpp',
    code: `// --- STEAM Lab: Ultrasonic Radar & Alarm ---
// Reads HC-SR04 sonar distance and alarms if threshold reached

const int TRIG_PIN = 9;
const int ECHO_PIN = 10;
const int LED_PIN  = 13;
const int BUZZER_PIN = 8;
const int DISTANCE_THRESHOLD = 15; // cm

void setup() {
  Serial.begin(9600);
  pinMode(TRIG_PIN, OUTPUT);
  pinMode(ECHO_PIN, INPUT);
  pinMode(LED_PIN, OUTPUT);
  pinMode(BUZZER_PIN, OUTPUT);
  Serial.println("System Initialized: Radar Active");
}

void loop() {
  // Trigger 10us ultrasonic pulse
  digitalWrite(TRIG_PIN, LOW);
  delayMicroseconds(2);
  digitalWrite(TRIG_PIN, HIGH);
  delayMicroseconds(10);
  digitalWrite(TRIG_PIN, LOW);

  // Read echo bounce back duration in microseconds
  long duration = pulseIn(ECHO_PIN, HIGH);
  float distance = duration * 0.034 / 2; // speed of sound 340 m/s

  Serial.print("Simulation: Logs: Read: ");
  Serial.print(distance);
  Serial.println(" cm");

  if (distance < DISTANCE_THRESHOLD && distance > 0) {
    digitalWrite(LED_PIN, HIGH);
    tone(BUZZER_PIN, 1000); // 1 kHz alert tone
  } else {
    digitalWrite(LED_PIN, LOW);
    noTone(BUZZER_PIN);
  }

  delay(200);
}
`
  },
  {
    id: 'blink-led',
    title: 'Blink LED (Pin 13 + 220Ω Resistor)',
    description: 'Classic starter code: blinks LED at 1-second intervals with correct series current-limiting resistor.',
    language: 'cpp',
    code: `// --- STEAM Lab: Blink LED with Series Resistor ---
// WIRING: Arduino Pin 13 -> 220Ω Resistor -> LED Anode (+) -> LED Cathode (-) -> GND
const int LED_PIN = 13;

void setup() {
  Serial.begin(9600);
  pinMode(LED_PIN, OUTPUT);
  Serial.println("Simulation: Logs: LED Blink Sequence Started");
}

void loop() {
  digitalWrite(LED_PIN, HIGH);
  Serial.println("Simulation: Logs: Digital Pin 13 -> HIGH (LED ON)");
  delay(1000);

  digitalWrite(LED_PIN, LOW);
  Serial.println("Simulation: Logs: Digital Pin 13 -> LOW (LED OFF)");
  delay(1000);
}
`
  },
  {
    id: 'smart-light-ldr',
    title: 'Smart Streetlight (LDR + Resistor + LED)',
    description: 'Monitors ambient light. Automatically turns on LED/Relay output via current-limiting resistor when dark.',
    language: 'cpp',
    code: `// --- STEAM Lab: Smart LDR Light Controller ---
// WIRING: Arduino Pin 11 -> 220Ω Resistor -> LED Anode (+) -> LED Cathode (-) -> GND
const int LDR_PIN = A0;
const int LED_PIN = 11;
const int LUX_THRESHOLD = 400;

void setup() {
  Serial.begin(9600);
  pinMode(LED_PIN, OUTPUT);
  Serial.println("Simulation: Smart Light Monitor Activated");
}

void loop() {
  int ldrValue = analogRead(LDR_PIN);
  Serial.print("Simulation: Logs: Read: ");
  Serial.print(ldrValue);
  Serial.println(" ADC Light Level");

  if (ldrValue < LUX_THRESHOLD) {
    digitalWrite(LED_PIN, HIGH);
    Serial.println("Simulation: Logs: Low Light Detected -> LED ON");
  } else {
    digitalWrite(LED_PIN, LOW);
  }
  delay(300);
}
`
  },
  {
    id: 'servo-sweep',
    title: 'Servo Sweep & Distance Positioning',
    description: 'Controls SG90 micro-servo motor angle proportional to distance or sensor readings.',
    language: 'cpp',
    code: `// --- STEAM Lab: Servo Motor Positioning ---
#include <Servo.h>

Servo myServo;
const int SERVO_PIN = 9;
int pos = 0;

void setup() {
  Serial.begin(9600);
  myServo.attach(SERVO_PIN);
  Serial.println("Simulation: Servo Calibrated to 0 Degrees");
}

void loop() {
  for (pos = 0; pos <= 180; pos += 15) {
    myServo.write(pos);
    Serial.print("Simulation: Logs: Servo Angle: ");
    Serial.print(pos);
    Serial.println(" deg");
    delay(100);
  }
  for (pos = 180; pos >= 0; pos -= 15) {
    myServo.write(pos);
    delay(100);
  }
}
`
  },
  {
    id: 'ultrasonic-servo',
    title: 'Ultrasonic Distance -> Servo Angle (0-180)',
    description: 'HC-SR04 distance in cm becomes the SG90 servo angle with the same value: move the distance slider 0-180 and the servo horn follows 0-180 degrees.',
    language: 'cpp',
    code: `// --- STEAM Lab: Ultrasonic Distance -> Servo Angle ---
// WIRING: HC-SR04 VCC->5V, GND->GND, Trig->D9, Echo->D10
//         SG90 Servo VCC(red)->5V, GND(brown)->GND, Signal(orange)->D11
// The measured distance (cm) is written to the servo as the same
// value in degrees: distance 0 -> 0 deg, 90 -> 90 deg, 180 -> 180 deg.
#include <Servo.h>

Servo myServo;
const int TRIG_PIN = 9;
const int ECHO_PIN = 10;
const int SERVO_PIN = 11;

void setup() {
  Serial.begin(9600);
  pinMode(TRIG_PIN, OUTPUT);
  pinMode(ECHO_PIN, INPUT);
  myServo.attach(SERVO_PIN);
  Serial.println("Ultrasonic -> Servo ready: move the distance slider");
}

void loop() {
  // Trigger 10us ultrasonic pulse
  digitalWrite(TRIG_PIN, LOW);
  delayMicroseconds(2);
  digitalWrite(TRIG_PIN, HIGH);
  delayMicroseconds(10);
  digitalWrite(TRIG_PIN, LOW);

  long duration = pulseIn(ECHO_PIN, HIGH);
  float distance = duration / 58.2; // echo microseconds -> cm

  // Same value, new unit: cm in, degrees out (clamped to servo range)
  int angle = constrain((int)distance, 0, 180);
  myServo.write(angle);

  Serial.print("Read: ");
  Serial.print(distance);
  Serial.print(" cm | Servo Angle: ");
  Serial.print(angle);
  Serial.println(" deg");

  delay(100);
}
`
  },
  {
    id: 'temp-alert-ds18b20',
    title: 'Temperature Alert System (DS18B20 + Pull-up + LED)',
    description: 'Monitors DS18B20 1-Wire temperature probe with 4.7kΩ pull-up resistor; turns on Alert LED above 30°C.',
    language: 'cpp',
    code: `// --- STEAM Lab: DS18B20 1-Wire Temperature Alarm ---
#include <OneWire.h>
#include <DallasTemperature.h>

const int ONE_WIRE_BUS = 2; // Data line (Yellow wire with 4.7kΩ pull-up to 5V)
const int LED_PIN = 13;      // Alert LED
const float TEMP_LIMIT = 30.0; // °C alarm threshold

OneWire oneWire(ONE_WIRE_BUS);
DallasTemperature sensors(&oneWire);

void setup() {
  Serial.begin(9600);
  sensors.begin();
  pinMode(LED_PIN, OUTPUT);
  Serial.println("DS18B20 1-Wire Probe Online & Initialized");
}

void loop() {
  sensors.requestTemperatures(); // Issue global temperature conversion request
  float tempC = sensors.getTempCByIndex(0); // Read probe 0 temperature in Celsius

  Serial.print("Temperature: ");
  Serial.print(tempC);
  Serial.println(" °C");

  if (tempC > TEMP_LIMIT) {
    digitalWrite(LED_PIN, HIGH);
    Serial.println("ALERT: High Temperature Detected! Alert LED ON");
  } else {
    digitalWrite(LED_PIN, LOW);
  }

  delay(500);
}
`
  },
  {
    id: 'dht11-climate',
    title: 'DHT11 Climate Sensor (Temp & Humidity + LED)',
    description: 'Reads ambient temperature (°C) and humidity (%) from DHT11 single-wire sensor and controls LED indicator.',
    language: 'cpp',
    code: `// --- STEAM Lab: DHT11 Climate Sensor & LED ---
#include <DHT.h>

#define DHTPIN 8       // DHT11 DATA pin connected to Arduino Pin 8
#define DHTTYPE DHT11  // Sensor type DHT11

DHT dht(DHTPIN, DHTTYPE);

const int ledPin = 11; // Status LED connected to Arduino Pin 11

void setup() {
  Serial.begin(9600);
  dht.begin();
  pinMode(ledPin, OUTPUT);
  Serial.println("DHT11 Sensor & LED Initialized");
}

void loop() {
  delay(2000); // 2-second sampling interval for DHT11

  float tempC = dht.readTemperature();
  float humidity = dht.readHumidity();

  if (isnan(tempC) || isnan(humidity)) {
    Serial.println("Error: Failed to read from DHT sensor!");
    digitalWrite(ledPin, LOW);
    return;
  }

  Serial.print("Humidity: ");
  Serial.print(humidity);
  Serial.print("%  |  ");
  Serial.print("Temperature: ");
  Serial.print(tempC);
  Serial.println(" °C");

  if (tempC > 20) {
    digitalWrite(ledPin, HIGH); // Turn LED ON
    Serial.println("Warning: Temperature exceeded 20°C!");
  } else {
    digitalWrite(ledPin, LOW);  // Turn LED OFF
  }
}
`
  }
];
