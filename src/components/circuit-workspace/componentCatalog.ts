import type { CircuitWire, ComponentDefinition, PlacedComponent, WorkspaceCategory } from '../../types/circuitWorkspace';
import { BREADBOARD_SPECS, breadboardHoles } from '../../lib/breadboard.ts';

export const COMPONENT_CATEGORIES: { id: WorkspaceCategory; name: string; description: string }[] = [
  { id: 'microcontrollers', name: 'Microcontrollers', description: 'Programmable brain boards & dev kits' },
  { id: 'sensors', name: 'Sensors', description: 'Distance, temperature, light, motion & analog inputs' },
  { id: 'output', name: 'Output & Actuators', description: 'LEDs, motors, buzzers, screens & relays' },
  { id: 'basic', name: 'Basic Components', description: 'Breadboards, resistors, capacitors & switches' },
  { id: 'power', name: 'Power & Regulators', description: 'Batteries, DC sources & 5V regulators' },
  { id: 'wireless', name: 'Wireless', description: 'nRF24L01 radio & HC-05 Bluetooth modules' },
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
      // Real Uno R3 header order (pin IDs never change, only x/y, so
      // old projects keep working): top row left->right is
      // SCL SDA AREF GND D13 D12 ... D1 D0 (D0 on the far right),
      // bottom row left->right is IOREF RESET 3.3V 5V GND GND VIN
      // then the analog header A0..A5.
      { id: 'scl', name: 'SCL (A5)', label: 'SCL', type: 'digital', x: 68, y: 14, description: 'I2C clock (same net as A5)' },
      { id: 'sda', name: 'SDA (A4)', label: 'SDA', type: 'digital', x: 77.9, y: 14, description: 'I2C data (same net as A4)' },
      { id: 'aref', name: 'AREF', label: 'AREF', type: 'analog', x: 87.8, y: 14, description: 'Analog reference input (analogReference(EXTERNAL))' },
      { id: 'gnd-top', name: 'GND', label: 'GND', type: 'gnd', x: 97.6, y: 14, description: 'Ground' },
      { id: 'd13', name: 'D13', label: 'D13', type: 'digital', x: 107.5, y: 14, description: 'Digital Pin 13 (SCK/Built-in LED)' },
      { id: 'd12', name: 'D12', label: 'D12', type: 'digital', x: 117.4, y: 14, description: 'Digital Pin 12 (MISO)' },
      { id: 'd11', name: 'D11 (~)', label: 'D11', type: 'digital', x: 127.3, y: 14, description: 'Digital Pin 11 (PWM/MOSI)' },
      { id: 'd10', name: 'D10 (~)', label: 'D10', type: 'digital', x: 137.1, y: 14, description: 'Digital Pin 10 (PWM/SS)' },
      { id: 'd9', name: 'D9 (~)', label: 'D9', type: 'digital', x: 147, y: 14, description: 'Digital Pin 9 (PWM)' },
      { id: 'd8', name: 'D8', label: 'D8', type: 'digital', x: 156.9, y: 14, description: 'Digital Pin 8' },
      { id: 'd7', name: 'D7', label: 'D7', type: 'digital', x: 166.8, y: 14, description: 'Digital Pin 7' },
      { id: 'd6', name: 'D6 (~)', label: 'D6', type: 'digital', x: 176.6, y: 14, description: 'Digital Pin 6 (PWM)' },
      { id: 'd5', name: 'D5 (~)', label: 'D5', type: 'digital', x: 186.5, y: 14, description: 'Digital Pin 5 (PWM)' },
      { id: 'd4', name: 'D4', label: 'D4', type: 'digital', x: 196.4, y: 14, description: 'Digital Pin 4' },
      { id: 'd3', name: 'D3 (~)', label: 'D3', type: 'digital', x: 206.3, y: 14, description: 'Digital Pin 3 (PWM)' },
      { id: 'd2', name: 'D2', label: 'D2', type: 'digital', x: 216.1, y: 14, description: 'Digital Pin 2' },
      { id: 'd1', name: 'D1 (TX)', label: 'D1', type: 'digital', x: 226, y: 14, description: 'Digital Pin 1 / Serial TX' },
      { id: 'd0', name: 'D0 (RX)', label: 'D0', type: 'digital', x: 235.9, y: 14, description: 'Digital Pin 0 / Serial RX' },
      // Bottom header: Power (IOREF..VIN) then Analog A0..A5
      { id: 'ioref', name: 'IOREF', label: 'IOREF', type: 'power', x: 68, y: 148, description: 'I/O reference voltage (5V on Uno)' },
      { id: 'reset', name: 'RESET', label: 'RESET', type: 'signal', x: 80, y: 148, description: 'Reset Pin (LOW resets the board)' },
      { id: '3v3', name: '3.3V', label: '3.3V', type: 'power', x: 92, y: 148, description: '3.3V Regulated Output' },
      { id: '5v', name: '5V', label: '5V', type: 'power', x: 104, y: 148, description: '5V Regulated Output' },
      { id: 'gnd-1', name: 'GND 1', label: 'GND', type: 'gnd', x: 116, y: 148, description: 'Ground' },
      { id: 'gnd-2', name: 'GND 2', label: 'GND', type: 'gnd', x: 128, y: 148, description: 'Ground' },
      { id: 'vin', name: 'VIN', label: 'VIN', type: 'power', x: 140, y: 148, description: 'Voltage In (7-12V)' },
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
    description: 'Variable resistor with smooth control dial for analog tuning. Total value is editable (Ω/kΩ/MΩ, e.g. 10kΩ or 1MΩ); the wiper splits it in the engine.',
    width: 90,
    height: 90,
    tags: ['Potentiometer', 'Knob', 'Analog', '10k'],
    defaultProperties: {
      resistance: '10kΩ', resistanceValue: 10, resistanceUnit: 'kΩ',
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


  {
    id: 'joystick-module',
    name: 'Joystick Module',
    category: 'sensors',
    description: 'Two-axis analog thumb joystick: VRx/VRy read 0-1023 (centre ~512), SW button reads LOW when pressed with INPUT_PULLUP.',
    width: 110, height: 110,
    tags: ['Joystick', 'KY-023', 'Analog', 'VRx', 'VRy', 'SW'],
    defaultProperties: {
      sensorValue: 512, joyY: 512, joyPressed: false,
      sensorControl: {
        enabled: true, widgetType: 'slider',
        label: 'Joystick — X / Y / Button',
        description: 'Drag the stick (or use the sliders): X and Y are independent analog axes, centre 512. Press SW for the button (LOW with INPUT_PULLUP).',
        sliderConfig: { label: 'Axis X (VRx)', minValue: 0, maxValue: 1023, defaultValue: 512, step: 1, unit: 'ADC' },
        secondarySliderConfig: { label: 'Axis Y (VRy)', propertyKey: 'joyY', codeFunctionName: 'analogRead(A1)', minValue: 0, maxValue: 1023, defaultValue: 512, step: 1, unit: 'ADC' },
        toggleProperty: { propertyKey: 'joyPressed', label: 'Stick button (SW)', onLabel: 'Pressed — SW LOW', offLabel: 'Released — SW HIGH' },
        signalMapping: { targetPinId: 'vrx', signalFormat: 'raw_analog', adcResolution: 1023, voltageScale: 5.0, codeFunctionName: 'analogRead(A0)', variableBindingName: 'joyX' }
      }
    },
    pins: [
      { id: 'gnd', name: 'GND', label: 'GND', type: 'gnd', x: 20, y: 100, description: 'Ground' },
      { id: 'vcc', name: 'VCC (+5V)', label: '+5V', type: 'power', x: 38, y: 100, description: '5V Supply' },
      { id: 'vrx', name: 'VRx (Axis X)', label: 'VRx', type: 'analog', x: 56, y: 100, description: 'Analog X output (A0)' },
      { id: 'vry', name: 'VRy (Axis Y)', label: 'VRy', type: 'analog', x: 74, y: 100, description: 'Analog Y output (A1)' },
      { id: 'sw', name: 'SW (Button)', label: 'SW', type: 'digital', x: 92, y: 100, description: 'Button to GND, use INPUT_PULLUP' }
    ]
  },
  {
    id: 'water-level-sensor',
    name: 'Water Level Sensor',
    category: 'sensors',
    description: 'Resistive water level board: analog S rises with the water level, DO goes HIGH above half level.',
    width: 90, height: 120,
    tags: ['Water', 'Level', 'Analog', 'Rain'],
    defaultProperties: {
      sensorValue: 40,
      sensorControl: {
        enabled: true, widgetType: 'slider',
        label: 'Water Level',
        description: 'Raise the water: S voltage rises with level (analogRead), DO switches HIGH above 50%.',
        sliderConfig: { label: 'Water level', minValue: 0, maxValue: 100, defaultValue: 40, step: 1, unit: '%' },
        signalMapping: { targetPinId: 'sig', signalFormat: 'raw_analog', adcResolution: 1023, voltageScale: 5.0, codeFunctionName: 'analogRead(A0)', variableBindingName: 'waterLevel' }
      }
    },
    pins: [
      { id: 'vcc', name: '+ (VCC 5V)', label: '+', type: 'power', x: 24, y: 110, description: '5V Supply' },
      { id: 'gnd', name: '- (GND)', label: '-', type: 'gnd', x: 42, y: 110, description: 'Ground' },
      { id: 'sig', name: 'S (Analog)', label: 'S', type: 'analog', x: 60, y: 110, description: 'Analog level output' },
      { id: 'do', name: 'DO (Digital)', label: 'DO', type: 'digital', x: 78, y: 110, description: 'HIGH above 50% level' }
    ]
  },
  {
    id: 'color-sensor-tcs3200',
    name: 'Colour Sensor (TCS3200)',
    category: 'sensors',
    description: 'TCS3200 colour-to-frequency sensor. S2/S3 select the R/G/B/clear filter, S0/S1 set frequency scaling, OUT is a square wave: pulseIn(OUT, LOW) gets shorter as that colour gets stronger. White LEDs light the target.',
    width: 120, height: 110,
    tags: ['TCS3200', 'Color', 'RGB', 'Frequency'],
    defaultProperties: {
      sensorValue: 200, colorG: 60, colorB: 40, targetColorName: 'Red',
      sensorControl: {
        enabled: true, widgetType: 'slider',
        label: 'Target Colour (R / G / B)',
        description: 'Pick the colour in front of the sensor. S2/S3 choose which channel OUT reports; stronger colour = higher OUT frequency = shorter pulseIn.',
        sliderConfig: { label: 'Red channel', minValue: 0, maxValue: 255, defaultValue: 200, step: 1, unit: '' },
        secondarySliderConfig: { label: 'Green channel', propertyKey: 'colorG', minValue: 0, maxValue: 255, defaultValue: 60, step: 1, unit: '' },
        extraSliders: [{ label: 'Blue channel', propertyKey: 'colorB', minValue: 0, maxValue: 255, defaultValue: 40, step: 1, unit: '' }],
        signalMapping: { targetPinId: 'out', signalFormat: 'calculated_digital', adcResolution: 1023, voltageScale: 5.0, codeFunctionName: 'pulseIn(OUT, LOW)', variableBindingName: 'colorPulse' }
      }
    },
    pins: [
      { id: 'vcc', name: 'VCC (5V)', label: 'VCC', type: 'power', x: 18, y: 100, description: '5V Supply' },
      { id: 'gnd', name: 'GND', label: 'GND', type: 'gnd', x: 34, y: 100, description: 'Ground' },
      { id: 's0', name: 'S0 (Scaling)', label: 'S0', type: 'digital', x: 50, y: 100, description: 'Frequency scaling bit 0' },
      { id: 's1', name: 'S1 (Scaling)', label: 'S1', type: 'digital', x: 66, y: 100, description: 'Frequency scaling bit 1' },
      { id: 's2', name: 'S2 (Filter)', label: 'S2', type: 'digital', x: 82, y: 100, description: 'Filter select bit 0' },
      { id: 's3', name: 'S3 (Filter)', label: 'S3', type: 'digital', x: 98, y: 100, description: 'Filter select bit 1' },
      { id: 'out', name: 'OUT (Frequency)', label: 'OUT', type: 'digital', x: 110, y: 60, description: 'Square-wave output, read with pulseIn' },
      { id: 'led', name: 'LED (Illumination)', label: 'LED', type: 'digital', x: 110, y: 34, description: 'White LEDs on when HIGH / jumpered to VCC' }
    ]
  },
  {
    id: 'rfid-rc522',
    name: 'RFID Card Reader (RC522)',
    category: 'sensors',
    description: 'MFRC522 13.56MHz RFID reader on SPI (3.3V only). Tap a card/fob to read its UID with the MFRC522 library.',
    width: 130, height: 150,
    tags: ['RFID', 'RC522', 'MFRC522', 'SPI', 'Card'],
    defaultProperties: {
      rfidCards: [
        { uid: 'DE AD BE EF', shape: 'card', label: 'White card', authorized: true },
        { uid: '04 A3 1F 2B', shape: 'fob', label: 'Blue fob', authorized: false }
      ],
      selectedCardIndex: 0,
      cardPresent: false,
      tapCounter: 0
    },
    pins: [
      { id: 'sda', name: 'SDA (SS)', label: 'SDA', type: 'digital', x: 18, y: 140, description: 'SPI slave select (D10)' },
      { id: 'sck', name: 'SCK', label: 'SCK', type: 'digital', x: 34, y: 140, description: 'SPI clock (D13)' },
      { id: 'mosi', name: 'MOSI', label: 'MOSI', type: 'digital', x: 50, y: 140, description: 'SPI MOSI (D11)' },
      { id: 'miso', name: 'MISO', label: 'MISO', type: 'digital', x: 66, y: 140, description: 'SPI MISO (D12)' },
      { id: 'irq', name: 'IRQ', label: 'IRQ', type: 'digital', x: 82, y: 140, description: 'Interrupt (usually unused)' },
      { id: 'gnd', name: 'GND', label: 'GND', type: 'gnd', x: 98, y: 140, description: 'Ground' },
      { id: 'rst', name: 'RST', label: 'RST', type: 'digital', x: 114, y: 140, description: 'Reset (D9)' },
      { id: 'vcc33', name: '3.3V (NOT 5V)', label: '3.3V', type: 'power', x: 122, y: 110, description: '3.3V supply only' }
    ]
  },


  {
    id: 'flex-sensor',
    name: 'Bend Sensor (Flex)',
    category: 'sensors',
    description: 'Bend strip variable resistor: ~10kΩ straight, rising to ~40kΩ fully bent. Use in a voltage divider and read with analogRead.',
    width: 150, height: 142,
    tags: ['Flex', 'Bend', 'Variable Resistor'],
    defaultProperties: {
      sensorValue: 0,
      sensorControl: {
        enabled: true, widgetType: 'slider',
        label: 'Flex Sensor — Bend',
        description: 'Bend the strip: resistance rises from ~10kΩ (straight) to ~40kΩ (fully bent), so the divider voltage changes.',
        sliderConfig: { label: 'Bend angle', minValue: 0, maxValue: 90, defaultValue: 0, step: 1, unit: '°' },
        signalMapping: { targetPinId: 'pin-b', signalFormat: 'raw_analog', adcResolution: 1023, voltageScale: 5.0, codeFunctionName: 'analogRead(A0)', variableBindingName: 'flexValue' }
      }
    },
    pins: [
      { id: 'pin-a', name: 'Terminal A', label: 'A', type: 'signal', x: 12.5, y: 128, description: 'Flex terminal A' },
      { id: 'pin-b', name: 'Terminal B', label: 'B', type: 'signal', x: 39.5, y: 128, description: 'Flex terminal B' }
    ]
  },


  {
    id: 'keypad-4x4',
    name: 'Keypad 4×4',
    category: 'sensors',
    description: 'Membrane matrix keypad: 4 row pins + 4 column pins. Pressing a key really connects its row to its column; read it with the Keypad library getKey().',
    width: 130, height: 160,
    tags: ['Keypad', '4x4', 'Matrix', 'Buttons'],
    defaultProperties: { pressedKey: '', pressCounter: 0 },
    pins: [
      { id: 'r1', name: 'Row 1 (1 2 3 A)', label: 'R1', type: 'digital', x: 18, y: 150, description: 'Row 1 pin' },
      { id: 'r2', name: 'Row 2 (4 5 6 B)', label: 'R2', type: 'digital', x: 32, y: 150, description: 'Row 2 pin' },
      { id: 'r3', name: 'Row 3 (7 8 9 C)', label: 'R3', type: 'digital', x: 46, y: 150, description: 'Row 3 pin' },
      { id: 'r4', name: 'Row 4 (* 0 # D)', label: 'R4', type: 'digital', x: 60, y: 150, description: 'Row 4 pin' },
      { id: 'c1', name: 'Column 1 (1 4 7 *)', label: 'C1', type: 'digital', x: 78, y: 150, description: 'Column 1 pin' },
      { id: 'c2', name: 'Column 2 (2 5 8 0)', label: 'C2', type: 'digital', x: 92, y: 150, description: 'Column 2 pin' },
      { id: 'c3', name: 'Column 3 (3 6 9 #)', label: 'C3', type: 'digital', x: 106, y: 150, description: 'Column 3 pin' },
      { id: 'c4', name: 'Column 4 (A B C D)', label: 'C4', type: 'digital', x: 120, y: 150, description: 'Column 4 pin' }
    ]
  },


  {
    id: 'ir-obstacle-sensor',
    name: 'Obstacle Sensor (Infrared)',
    category: 'sensors',
    description: 'Infrared obstacle module (IR LED + receiver + range potentiometer): OUT goes LOW and the onboard LED lights when an obstacle is inside the set range.',
    width: 130, height: 110,
    tags: ['IR', 'Obstacle', 'Infrared', 'Avoidance'],
    defaultProperties: {
      sensorValue: 18, detectRangeCm: 30,
      sensorControl: {
        enabled: true, widgetType: 'slider',
        label: 'IR Obstacle — Distance / Range',
        description: 'Move the obstacle and set the detection range (board potentiometer). Inside range: OUT = LOW, LED on. Outside: OUT = HIGH.',
        sliderConfig: { label: 'Obstacle distance', minValue: 2, maxValue: 80, defaultValue: 18, step: 1, unit: 'cm' },
        secondarySliderConfig: { label: 'Detection range (pot)', propertyKey: 'detectRangeCm', minValue: 5, maxValue: 50, defaultValue: 30, step: 1, unit: 'cm' },
        signalMapping: { targetPinId: 'out', signalFormat: 'calculated_digital', adcResolution: 1023, voltageScale: 5.0, codeFunctionName: 'digitalRead(IR_PIN)', variableBindingName: 'obstacleDetected' }
      }
    },
    pins: [
      { id: 'vcc', name: 'VCC (5V)', label: 'VCC', type: 'power', x: 30, y: 100, description: '5V Supply' },
      { id: 'gnd', name: 'GND', label: 'GND', type: 'gnd', x: 52, y: 100, description: 'Ground' },
      { id: 'out', name: 'OUT (LOW = obstacle)', label: 'OUT', type: 'digital', x: 74, y: 100, description: 'LOW when obstacle detected' }
    ]
  },
  {
    id: 'flame-sensor',
    name: 'Flame Sensor',
    category: 'sensors',
    description: 'IR flame module: AO analog rises as the flame gets closer, DO goes LOW when a flame is inside the set range.',
    width: 130, height: 120,
    tags: ['Flame', 'Fire', 'IR', 'Analog'],
    defaultProperties: {
      sensorValue: 25, detectRangeCm: 50,
      sensorControl: {
        enabled: true, widgetType: 'slider',
        label: 'Flame — Distance / Range',
        description: 'Move the flame and set the detection range. Inside range DO = LOW and AO rises as it nears; outside, no detection.',
        sliderConfig: { label: 'Flame distance', minValue: 0, maxValue: 100, defaultValue: 25, step: 1, unit: 'cm' },
        secondarySliderConfig: { label: 'Detection range (pot)', propertyKey: 'detectRangeCm', minValue: 10, maxValue: 100, defaultValue: 50, step: 1, unit: 'cm' },
        signalMapping: { targetPinId: 'ao', signalFormat: 'raw_analog', adcResolution: 1023, voltageScale: 5.0, codeFunctionName: 'analogRead(A0)', variableBindingName: 'flameValue' }
      }
    },
    pins: [
      { id: 'vcc', name: 'VCC (5V)', label: 'VCC', type: 'power', x: 30, y: 110, description: '5V Supply' },
      { id: 'gnd', name: 'GND', label: 'GND', type: 'gnd', x: 52, y: 110, description: 'Ground' },
      { id: 'do', name: 'DO (LOW = flame)', label: 'DO', type: 'digital', x: 74, y: 110, description: 'LOW when flame detected' },
      { id: 'ao', name: 'AO (Analog)', label: 'AO', type: 'analog', x: 96, y: 110, description: 'Analog flame intensity' }
    ]
  },


  {
    id: 'mq-gas-sensor',
    name: 'Gas Sensor (MQ Series)',
    category: 'sensors',
    description: 'MQ gas module (MQ-2 smoke/LPG, MQ-135 air quality, MQ-7 carbon monoxide, MQ-3 alcohol): AO rises with gas concentration in ppm, DO goes LOW when gas passes the threshold potentiometer. The heater must warm up after power is connected before readings are trusted.',
    width: 130, height: 132,
    tags: ['MQ-2', 'MQ-135', 'MQ-7', 'MQ-3', 'Gas', 'Smoke', 'PPM', 'Air Quality'],
    defaultProperties: {
      sensorValue: 120, mqThresholdPpm: 350, mqWarmupSeconds: 20, mqVariant: 'MQ-2',
      sensorControl: {
        enabled: true, widgetType: 'slider',
        label: 'Gas Concentration / Threshold',
        description: 'Gas in the air (ppm). AO voltage rises with ppm: analogRead(A0) mapped 0-1023 -> 0-1000 ppm. DO = LOW when gas reaches the threshold (like the real comparator module). Wait for the heater warm-up bar to finish after wiring VCC+GND.',
        sliderConfig: { label: 'Gas concentration', minValue: 0, maxValue: 1000, defaultValue: 120, step: 5, unit: 'ppm' },
        secondarySliderConfig: { label: 'DO threshold (pot)', propertyKey: 'mqThresholdPpm', minValue: 50, maxValue: 1000, defaultValue: 350, step: 5, unit: 'ppm' },
        extraSliders: [{ label: 'Heater warm-up', propertyKey: 'mqWarmupSeconds', minValue: 0, maxValue: 60, defaultValue: 20, step: 1, unit: 's' }],
        signalMapping: { targetPinId: 'ao', signalFormat: 'raw_analog', adcResolution: 1023, voltageScale: 5.0, codeFunctionName: 'analogRead(A0)', variableBindingName: 'gasPpm' }
      }
    },
    pins: [
      { id: 'vcc', name: 'VCC (5V heater)', label: 'VCC', type: 'power', x: 30, y: 122, description: '5V Supply (heater)' },
      { id: 'gnd', name: 'GND', label: 'GND', type: 'gnd', x: 52, y: 122, description: 'Ground' },
      { id: 'do', name: 'DO (LOW = gas alarm)', label: 'DO', type: 'digital', x: 74, y: 122, description: 'LOW when gas >= threshold' },
      { id: 'ao', name: 'AO (Analog ppm)', label: 'AO', type: 'analog', x: 96, y: 122, description: 'Analog gas concentration output' }
    ]
  },

  {
    id: 'sound-sensor-ky038',
    name: 'Sound Sensor — Microphone (KY-038)',
    category: 'sensors',
    description: 'Microphone sound module: AO analog follows sound level, DO goes HIGH when sound passes the threshold potentiometer. Use your real microphone or the slider/clap button.',
    width: 120, height: 146,
    tags: ['KY-038', 'Sound', 'Microphone', 'Clap'],
    defaultProperties: {
      sensorValue: 20, soundThreshold: 60,
      sensorControl: {
        enabled: true, widgetType: 'slider',
        label: 'Sound Level / Threshold',
        description: 'Sound level (real mic in Properties, or this slider). DO = HIGH when level reaches the threshold; AO follows the level.',
        sliderConfig: { label: 'Sound level', minValue: 0, maxValue: 100, defaultValue: 20, step: 1, unit: '%' },
        secondarySliderConfig: { label: 'Threshold (pot)', propertyKey: 'soundThreshold', minValue: 5, maxValue: 100, defaultValue: 60, step: 1, unit: '%' },
        signalMapping: { targetPinId: 'ao', signalFormat: 'raw_analog', adcResolution: 1023, voltageScale: 5.0, codeFunctionName: 'analogRead(A0)', variableBindingName: 'soundLevel' }
      }
    },
    pins: [
      { id: 'vcc', name: 'VCC (5V)', label: 'VCC', type: 'power', x: 24, y: 100, description: '5V Supply' },
      { id: 'gnd', name: 'GND', label: 'GND', type: 'gnd', x: 44, y: 100, description: 'Ground' },
      { id: 'do', name: 'DO (HIGH = loud)', label: 'DO', type: 'digital', x: 64, y: 100, description: 'HIGH above threshold' },
      { id: 'ao', name: 'AO (Analog)', label: 'AO', type: 'analog', x: 84, y: 100, description: 'Analog sound level' }
    ]
  },


  {
    id: 'max30102-oximeter',
    name: 'Heartbeat & Oxygen Sensor (MAX30102)',
    category: 'sensors',
    description: 'Heart-rate + SpO2 module (I2C): put a finger on the sensor, read BPM and blood oxygen. Educational model: sliders set BPM/SpO2, getIR() pulses with each beat.',
    width: 120, height: 120,
    tags: ['MAX30102', 'MAX30105', 'Heart', 'BPM', 'SpO2', 'Oximeter', 'I2C'],
    defaultProperties: {
      sensorValue: 72, spo2: 98, fingerPresent: true,
      sensorControl: {
        enabled: true, widgetType: 'slider',
        label: 'Heart Rate / SpO2',
        description: 'Set BPM and SpO2, keep the finger on the sensor. checkForBeat() fires once per beat; getIR() is low with no finger.',
        sliderConfig: { label: 'Heart rate', minValue: 40, maxValue: 180, defaultValue: 72, step: 1, unit: 'BPM' },
        secondarySliderConfig: { label: 'Blood oxygen', propertyKey: 'spo2', minValue: 70, maxValue: 100, defaultValue: 98, step: 1, unit: '% SpO2' },
        toggleProperty: { propertyKey: 'fingerPresent', label: 'Finger on sensor', onLabel: 'Finger placed', offLabel: 'No finger' },
        signalMapping: { targetPinId: 'sda', signalFormat: 'calculated_digital', adcResolution: 1023, voltageScale: 3.3, codeFunctionName: 'particleSensor.getIR()', variableBindingName: 'irValue' }
      }
    },
    pins: [
      { id: 'vin', name: 'VIN (3.3-5V)', label: 'VIN', type: 'power', x: 24, y: 110, description: 'Supply 3.3-5V' },
      { id: 'gnd', name: 'GND', label: 'GND', type: 'gnd', x: 44, y: 110, description: 'Ground' },
      { id: 'sda', name: 'SDA (A4)', label: 'SDA', type: 'digital', x: 64, y: 110, description: 'I2C data (A4)' },
      { id: 'scl', name: 'SCL (A5)', label: 'SCL', type: 'digital', x: 84, y: 110, description: 'I2C clock (A5)' },
      { id: 'int', name: 'INT', label: 'INT', type: 'digital', x: 104, y: 110, description: 'Interrupt (optional)' }
    ]
  },

  {
    id: 'gy87-imu',
    name: 'GY-87 IMU 10-DOF (MPU6050+HMC5883L+BMP180)',
    category: 'sensors',
    description: 'All-in-one motion module (I2C): MPU6050 gyroscope + accelerometer, HMC5883L compass and BMP180 pressure/temperature on one board. Wire VCC_IN->5V (or 3V3->3.3V), GND->GND, SDA->A4, SCL->A5, then click the module and drag/tilt it: pitch, roll, yaw, height and temperature sliders drive the real readings. Libraries: Adafruit_MPU6050 getEvent() (m/s2 + rad/s), HMC5883L getHeading() (degrees), Adafruit_BMP085 readPressure()/readTemperature()/readAltitude(). No wiring or no power = no readings, like the real board.',
    width: 180, height: 140,
    tags: ['GY-87', 'GY87', 'MPU6050', 'HMC5883L', 'BMP180', 'IMU', 'Gyroscope', 'Accelerometer', 'Compass', 'I2C', '10DOF'],
    defaultProperties: {
      // Physical state the student controls from the tilt panel.
      pitchDeg: 0,
      rollDeg: 0,
      yawDeg: 0,
      altitudeM: 0,
      temperatureC: 25,
    },
    pins: [
      // Real GY-87 8-pin header: VCC_IN 3V3 GND SCL SDA FSYNC INTA DRDY
      { id: 'vcc', name: 'VCC_IN (5V)', label: 'VCC_IN', type: 'power', x: 18, y: 122, description: 'Module supply in (5V, onboard regulator)' },
      { id: 'v33', name: '3V3', label: '3V3', type: 'power', x: 39, y: 122, description: '3.3V supply in (alternative to VCC_IN)' },
      { id: 'gnd', name: 'GND', label: 'GND', type: 'gnd', x: 60, y: 122, description: 'Ground (join Arduino GND)' },
      { id: 'scl', name: 'SCL (A5)', label: 'SCL', type: 'digital', x: 81, y: 122, description: 'I2C clock (A5 / SCL header)' },
      { id: 'sda', name: 'SDA (A4)', label: 'SDA', type: 'digital', x: 102, y: 122, description: 'I2C data (A4 / SDA header)' },
      { id: 'fsync', name: 'FSYNC', label: 'FSYNC', type: 'digital', x: 123, y: 122, description: 'MPU6050 frame-sync input (usually unused)' },
      { id: 'inta', name: 'INTA', label: 'INTA', type: 'digital', x: 144, y: 122, description: 'MPU6050 interrupt output (optional)' },
      { id: 'drdy', name: 'DRDY', label: 'DRDY', type: 'digital', x: 165, y: 122, description: 'HMC5883L data-ready output (HIGH when powered)' }
    ]
  },

  // --- WIRELESS ---
  {
    id: 'nrf24l01',
    name: 'nRF24L01 Radio (2.4GHz)',
    category: 'wireless',
    description: '2.4GHz radio transceiver (SPI): two modules on the same channel + pipe address talk wirelessly with the RF24 library. VCC is 3.3V ONLY — 5V burns it! Wire CE/CSN to the pins in RF24 radio(CE, CSN), SCK=D13 MOSI=D11 MISO=D12.',
    width: 140, height: 156,
    tags: ['nRF24L01', 'RF24', 'Radio', 'Wireless', '2.4GHz', 'SPI'],
    defaultProperties: {
      channel: 76,
      pipeAddress: '00001',
      role: 'transmitter'
    },
    pins: [
      // Real 2x4 header: GND|VCC, CE|CSN, SCK|MOSI, MISO|IRQ
      { id: 'gnd', name: 'GND', label: 'GND', type: 'gnd', x: 28, y: 124, description: 'Ground (join Arduino GND)' },
      { id: 'vcc', name: 'VCC (3.3V ONLY!)', label: 'VCC', type: 'power', x: 56, y: 124, description: '3.3V supply ONLY — 5V burns the module!' },
      { id: 'ce', name: 'CE', label: 'CE', type: 'digital', x: 84, y: 124, description: 'Chip enable (RF24 radio(CE, CSN), e.g. D7)' },
      { id: 'csn', name: 'CSN', label: 'CSN', type: 'digital', x: 112, y: 124, description: 'SPI chip select (e.g. D8)' },
      { id: 'sck', name: 'SCK', label: 'SCK', type: 'digital', x: 28, y: 142, description: 'SPI clock (D13)' },
      { id: 'mosi', name: 'MOSI', label: 'MOSI', type: 'digital', x: 56, y: 142, description: 'SPI MOSI (D11)' },
      { id: 'miso', name: 'MISO', label: 'MISO', type: 'digital', x: 84, y: 142, description: 'SPI MISO (D12)' },
      { id: 'irq', name: 'IRQ', label: 'IRQ', type: 'digital', x: 112, y: 142, description: 'Interrupt, active LOW when a packet waits (usually unused)' }
    ]
  },
  {
    id: 'hc05-bluetooth',
    name: 'HC-05 Bluetooth',
    category: 'wireless',
    description: 'Bluetooth serial module: a master pairs with a slave by name, then bytes travel between the two Arduinos. Cross the wires: module TXD -> Arduino RX pin, module RXD -> Arduino TX pin, talk with SoftwareSerial(rx, tx). STATE goes HIGH when linked.',
    width: 150, height: 140,
    tags: ['HC-05', 'Bluetooth', 'Wireless', 'Serial', 'UART'],
    defaultProperties: {
      role: 'slave',
      deviceName: 'HC-05',
      pairWith: 'HC-05'
    },
    pins: [
      { id: 'vcc', name: 'VCC (5V)', label: 'VCC', type: 'power', x: 20, y: 126, description: 'Supply 3.6-6V (Arduino 5V)' },
      { id: 'gnd', name: 'GND', label: 'GND', type: 'gnd', x: 42, y: 126, description: 'Ground (join Arduino GND)' },
      { id: 'txd', name: 'TXD', label: 'TXD', type: 'digital', x: 64, y: 126, description: 'Module TX -> Arduino RX pin (SoftwareSerial rx)' },
      { id: 'rxd', name: 'RXD', label: 'RXD', type: 'digital', x: 86, y: 126, description: 'Module RX <- Arduino TX pin (SoftwareSerial tx)' },
      { id: 'state', name: 'STATE', label: 'STATE', type: 'digital', x: 108, y: 126, description: 'HIGH when paired/linked, LOW while searching' },
      { id: 'en', name: 'EN', label: 'EN', type: 'digital', x: 130, y: 126, description: 'Enable (leave unwired = on; GND = off)' }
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
      { id: 'anode', name: 'Anode (+) Long Leg', label: 'A(+)', type: 'digital', x: 26.5, y: 80, description: 'Positive leg (Connect to Digital Pin via Resistor)' },
      { id: 'cathode', name: 'Cathode (-) Short Leg', label: 'K(-)', type: 'gnd', x: 53.5, y: 69, description: 'Negative short leg (Connect to GND)' }
    ]
  },

  {
    id: 'rgb-led',
    name: 'RGB LED — Colour Mixing',
    category: 'output',
    description: 'Four-leg RGB LED: R/G/B anodes (PWM each channel through a resistor to mix colours), longest leg is common cathode to GND.',
    width: 95, height: 100,
    tags: ['RGB', 'LED', 'PWM', 'Colour Mixing'],
    defaultProperties: { },
    pins: [
      { id: 'red', name: 'Red Anode (R)', label: 'R', type: 'digital', x: 20, y: 80, description: 'Red channel PWM via resistor' },
      { id: 'cathode', name: 'Common Cathode (-) Longest', label: '-', type: 'gnd', x: 38, y: 92, description: 'Common cathode, longest leg, to GND' },
      { id: 'green', name: 'Green Anode (G)', label: 'G', type: 'digital', x: 56, y: 80, description: 'Green channel PWM via resistor' },
      { id: 'blue', name: 'Blue Anode (B)', label: 'B', type: 'digital', x: 74, y: 80, description: 'Blue channel PWM via resistor' }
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
      { id: 'pos', name: 'Positive (+)', label: '+', type: 'digital', x: 26.5, y: 68, description: 'Positive signal' },
      { id: 'gnd', name: 'Negative (-)', label: '-', type: 'gnd', x: 53.5, y: 68, description: 'Ground' }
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


  {
    id: 'l298n-driver',
    name: 'Motor Driver — Two Motors (L298N)',
    category: 'output',
    description: 'Dual H-bridge: IN1/IN2 + ENA (PWM) drive motor A on OUT1/OUT2, IN3/IN4 + ENB drive motor B on OUT3/OUT4. Motor power comes from VS (separate supply), logic from 5V.',
    width: 170, height: 130,
    tags: ['L298N', 'H-Bridge', 'Motor Driver', 'PWM'],
    defaultProperties: { },
    pins: [
      { id: 'ena', name: 'ENA (PWM A)', label: 'ENA', type: 'digital', x: 20, y: 120, description: 'Motor A speed PWM' },
      { id: 'in1', name: 'IN1', label: 'IN1', type: 'digital', x: 36, y: 120, description: 'Motor A direction 1' },
      { id: 'in2', name: 'IN2', label: 'IN2', type: 'digital', x: 52, y: 120, description: 'Motor A direction 2' },
      { id: 'in3', name: 'IN3', label: 'IN3', type: 'digital', x: 68, y: 120, description: 'Motor B direction 1' },
      { id: 'in4', name: 'IN4', label: 'IN4', type: 'digital', x: 84, y: 120, description: 'Motor B direction 2' },
      { id: 'enb', name: 'ENB (PWM B)', label: 'ENB', type: 'digital', x: 100, y: 120, description: 'Motor B speed PWM' },
      { id: 'vs', name: 'VS (Motor +12V)', label: 'VS', type: 'power', x: 124, y: 120, description: 'Motor supply (e.g. 9V battery)' },
      { id: 'gnd', name: 'GND', label: 'GND', type: 'gnd', x: 140, y: 120, description: 'Common ground' },
      { id: 'vcc5', name: '5V (Logic)', label: '5V', type: 'power', x: 156, y: 120, description: 'Logic 5V' },
      { id: 'out1', name: 'OUT1 (Motor A)', label: 'OUT1', type: 'signal', x: 162, y: 26, description: 'Motor A terminal 1' },
      { id: 'out2', name: 'OUT2 (Motor A)', label: 'OUT2', type: 'signal', x: 162, y: 44, description: 'Motor A terminal 2' },
      { id: 'out3', name: 'OUT3 (Motor B)', label: 'OUT3', type: 'signal', x: 162, y: 68, description: 'Motor B terminal 1' },
      { id: 'out4', name: 'OUT4 (Motor B)', label: 'OUT4', type: 'signal', x: 162, y: 86, description: 'Motor B terminal 2' }
    ]
  },


  {
    id: 'dfplayer-mini',
    name: 'MP3 Player Module (DFPlayer Mini)',
    category: 'output',
    description: 'MP3 player module with microSD slot: tracks 0001.mp3, 0002.mp3... controlled over serial (TX/RX), sound out on SPK_1/SPK_2 to a speaker.',
    width: 120, height: 110,
    tags: ['DFPlayer', 'MP3', 'SD', 'Audio', 'Speaker'],
    defaultProperties: { trackCount: 2 },
    pins: [
      { id: 'vcc', name: 'VCC (5V)', label: 'VCC', type: 'power', x: 18, y: 100, description: '5V Supply' },
      { id: 'rx', name: 'RX', label: 'RX', type: 'digital', x: 36, y: 100, description: 'Serial RX (from Arduino TX via 1k)' },
      { id: 'tx', name: 'TX', label: 'TX', type: 'digital', x: 54, y: 100, description: 'Serial TX (to Arduino RX)' },
      { id: 'spk1', name: 'SPK_1', label: 'SPK_1', type: 'signal', x: 76, y: 100, description: 'Speaker + terminal' },
      { id: 'spk2', name: 'SPK_2', label: 'SPK_2', type: 'signal', x: 94, y: 100, description: 'Speaker - terminal' },
      { id: 'gnd', name: 'GND', label: 'GND', type: 'gnd', x: 110, y: 100, description: 'Ground' }
    ]
  },
  {
    id: 'speaker',
    name: 'Speaker (8Ω)',
    category: 'output',
    description: 'Small 8Ω speaker: connect to DFPlayer SPK_1/SPK_2 (or a tone pin through a capacitor) to hear sound.',
    width: 90, height: 100,
    tags: ['Speaker', 'Audio', '8 ohm'],
    defaultProperties: { },
    pins: [
      { id: 'pos', name: 'Positive (+)', label: '+', type: 'signal', x: 31.5, y: 90, description: 'Speaker + terminal' },
      { id: 'neg', name: 'Negative (-)', label: '-', type: 'signal', x: 58.5, y: 90, description: 'Speaker - terminal' }
    ]
  },


  {
    id: 'water-pump',
    name: 'Water Pump',
    category: 'output',
    description: 'Small submersible DC pump with hose: flow follows voltage/PWM and fills the tank beside it. Drive through a transistor/relay/L298N in real life.',
    width: 150, height: 120,
    tags: ['Pump', 'Water', 'Motor', 'Submersible'],
    defaultProperties: { },
    pins: [
      { id: 'pos', name: 'Positive (+)', label: '+', type: 'power', x: 36, y: 110, description: 'Pump positive' },
      { id: 'neg', name: 'Negative (-)', label: '-', type: 'gnd', x: 64, y: 110, description: 'Pump negative' }
    ]
  },

  // --- 4. BASIC COMPONENTS ---
  {
    id: 'resistor',
    name: 'Resistor',
    category: 'basic',
    description: 'Axial carbon film resistor with color code bands. Drop it on the canvas, then set any value you like (Ω/kΩ/MΩ).',
    width: 100,
    height: 45,
    tags: ['Resistor', 'Passive', 'Current Limiter', 'Pull-up', 'Pull-down'],
    defaultProperties: {
      resistance: '220Ω', resistanceValue: 220, resistanceUnit: 'Ω',
      bands: ['Red', 'Red', 'Brown', 'Gold']
    },
    pins: [
      { id: 'pin-a', name: 'Terminal A', label: 'A', type: 'signal', x: 9.5, y: 22, description: 'Resistor Lead A' },
      { id: 'pin-b', name: 'Terminal B', label: 'B', type: 'signal', x: 90.5, y: 22, description: 'Resistor Lead B' }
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
        enabled: false,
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
      { id: 'pin-1a', name: 'Pin 1A', label: '1A', type: 'signal', x: 17.5, y: 23.5, description: 'Contact Terminal 1' },
      { id: 'pin-1b', name: 'Pin 1B', label: '1B', type: 'signal', x: 62.5, y: 23.5, description: 'Contact Terminal 1 (Tied)' },
      { id: 'pin-2a', name: 'Pin 2A', label: '2A', type: 'signal', x: 17.5, y: 56.5, description: 'Contact Terminal 2' },
      { id: 'pin-2b', name: 'Pin 2B', label: '2B', type: 'signal', x: 62.5, y: 56.5, description: 'Contact Terminal 2 (Tied)' }
    ]
  },

  {
    id: 'on-off-switch',
    name: 'ON/OFF Switch',
    category: 'basic',
    description: 'Latching slide switch: stays ON or OFF and really connects/cuts current to whatever load is wired through it.',
    width: 90, height: 60,
    tags: ['Switch', 'ON OFF', 'Slide', 'Toggle'],
    defaultProperties: {
      switchOn: false, sensorValue: 0,
      sensorControl: {
        enabled: true, widgetType: 'toggle',
        label: 'Sensor reading',
        description: 'Slide the switch to connect or disconnect the circuit.',
        toggleProperty: { propertyKey: 'switchOn', label: 'Switch state', onLabel: 'Circuit connected', offLabel: 'Circuit disconnected' },
        toggleConfig: { activeState: 'HIGH', highLabel: 'Circuit connected', lowLabel: 'Circuit disconnected', defaultState: false },
        signalMapping: { targetPinId: 'pin-b', signalFormat: 'signal_state', adcResolution: 1023, voltageScale: 5.0, codeFunctionName: 'digitalRead(switchPin)', variableBindingName: 'switchState' }
      }
    },
    pins: [
      { id: 'pin-a', name: 'Terminal A', label: 'A', type: 'signal', x: 12, y: 30, description: 'Switch terminal A' },
      { id: 'pin-b', name: 'Terminal B', label: 'B', type: 'signal', x: 78, y: 30, description: 'Switch terminal B' }
    ]
  },
  {
    id: 'breadboard-half',
    name: 'Half Breadboard (400 Tie)',
    category: 'basic',
    description: 'Real half breadboard: every hole usable — 30 columns a–e / f–j plus +/− power rails top and bottom.',
    width: BREADBOARD_SPECS['breadboard-half'].width,
    height: BREADBOARD_SPECS['breadboard-half'].height,
    tags: ['Breadboard', 'Prototyping', 'Rails'],
    defaultProperties: { tiePoints: 400 },
    pins: breadboardHoles('breadboard-half')
  },
  {
    id: 'breadboard-full',
    name: 'Full Breadboard (830 Tie)',
    category: 'basic',
    description: 'Real full breadboard: every hole usable — 63 columns a–e / f–j, +/− rails split in the middle like the real board.',
    width: BREADBOARD_SPECS['breadboard-full'].width,
    height: BREADBOARD_SPECS['breadboard-full'].height,
    tags: ['Breadboard', 'Prototyping', 'Rails'],
    defaultProperties: { tiePoints: 830 },
    pins: breadboardHoles('breadboard-full')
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
    id: 'regulator-3v3',
    name: '3.3V Voltage Regulator (AMS1117-3.3)',
    category: 'power',
    description: 'AMS1117-3.3 module: feed IN with 5V (4.5-12V), OUT gives a stable 3.3V for RFID, ESP and 3.3V sensors. Below ~4.4V input the output sags (dropout); no input = no output.',
    width: 90, height: 70,
    tags: ['Regulator', 'AMS1117', '3.3V', 'Power', 'RFID'],
    defaultProperties: { inputVoltage: '4.5-12V', outputVoltage: '3.3V', maxCurrent: '800mA' },
    pins: [
      { id: 'in', name: 'Input (IN 4.5-12V)', label: 'IN', type: 'power', x: 22, y: 58, description: 'Voltage input, 5V typical' },
      { id: 'gnd', name: 'Ground (GND)', label: 'GND', type: 'gnd', x: 45, y: 58, description: 'Common ground' },
      { id: 'out', name: 'Output (OUT 3.3V)', label: 'OUT', type: 'power', x: 68, y: 58, description: 'Regulated 3.3V output' }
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
    id: 'solar-panel-5v',
    name: 'Solar Panel 5V',
    category: 'power',
    description: '5V solar panel: output voltage follows sunlight (0V in the dark, up to 5V in full sun) and really powers the circuit.',
    width: 140, height: 100,
    tags: ['Solar', 'Panel', '5V', 'Sunlight', 'Power'],
    defaultProperties: {
      sensorValue: 80,
      sensorControl: {
        enabled: true, widgetType: 'slider',
        label: 'Sunlight',
        description: 'More sunlight = higher panel voltage (max 5V). No light = no voltage.',
        sliderConfig: { label: 'Sunlight', minValue: 0, maxValue: 100, defaultValue: 80, step: 1, unit: '%' },
        signalMapping: { targetPinId: 'pos', signalFormat: 'raw_analog', adcResolution: 1023, voltageScale: 5.0, codeFunctionName: 'analogRead(A0)', variableBindingName: 'solarVoltage' }
      }
    },
    pins: [
      { id: 'pos', name: 'Positive (+)', label: '+', type: 'power', x: 50, y: 92, description: 'Panel positive output' },
      { id: 'neg', name: 'Negative (-)', label: '-', type: 'gnd', x: 90, y: 92, description: 'Panel negative output' }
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

export interface StarterCodeTemplate {
  id: string;
  title: string;
  description: string;
  language: string;
  code: string;
  /**
   * Optional ready circuit: when present, selecting the template also
   * places and wires these components on the canvas (replacing it;
   * undo restores the previous canvas), so the sketch runs as-is.
   */
  circuit?: {
    components: PlacedComponent[];
    wires: CircuitWire[];
  };
  /**
   * Multi-board templates: one sketch per MCU component id in `circuit`.
   * `code` remains the first board's sketch for single-code callers.
   */
  sketches?: Record<string, string>;
}

export const STARTER_CODE_TEMPLATES: StarterCodeTemplate[] = [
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
    description: 'Ready circuit placed & wired for you: DHT11 VCC->5V, GND->GND, DATA->D8 with a 10kΩ pull-up to 5V, plus LED on D11. Reads temperature (°C) and humidity (%); move the DHT11 sliders and watch Serial.',
    language: 'cpp',
    code: `// --- STEAM Lab: DHT11 Climate Sensor & LED ---
// WIRING (placed & wired for you when you pick this template):
//   DHT11 VCC -> Arduino 5V, GND -> Arduino GND, DATA -> Arduino D8
//   10k ohm pull-up resistor between DATA and 5V
//   LED: D11 -> 220 ohm resistor -> LED anode (+), cathode (-) -> GND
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
`,
    circuit: {
      components: [
        { id: 'comp-uno-dht', defId: 'arduino-uno', name: 'Arduino Uno R3', category: 'microcontrollers', x: 60, y: 120, rotation: 0, properties: { operatingVoltage: '5V' } },
        { id: 'comp-dht11', defId: 'dht11-sensor', name: 'DHT11 Temp & Humidity', category: 'sensors', x: 400, y: 70, rotation: 0, properties: { sensorValue: 25, humidity: 55 } },
        { id: 'comp-r10k-dht', defId: 'resistor', name: 'Resistor', category: 'basic', x: 400, y: 230, rotation: 0, properties: { resistance: '10kΩ', resistanceValue: 10, resistanceUnit: 'kΩ' } },
        { id: 'comp-r220-dht', defId: 'resistor', name: 'Resistor', category: 'basic', x: 560, y: 230, rotation: 0, properties: { resistance: '220Ω', resistanceValue: 220, resistanceUnit: 'Ω' } },
        { id: 'comp-led-dht', defId: 'led-5mm', name: 'LED (5mm)', category: 'output', x: 620, y: 70, rotation: 0, properties: { color: 'Red', state: 'OFF', blinkRateMs: 500 } }
      ],
      wires: [
        { id: 'wire-dht-1', fromComponentId: 'comp-dht11', fromPinId: 'vcc', toComponentId: 'comp-uno-dht', toPinId: '5v', color: '#ef4444' },
        { id: 'wire-dht-2', fromComponentId: 'comp-dht11', fromPinId: 'gnd', toComponentId: 'comp-uno-dht', toPinId: 'gnd-1', color: '#0f172a' },
        { id: 'wire-dht-3', fromComponentId: 'comp-dht11', fromPinId: 'data', toComponentId: 'comp-uno-dht', toPinId: 'd8', color: '#0284c7' },
        // 10kΩ pull-up: DATA -> resistor -> 5V (single-wire bus idle HIGH)
        { id: 'wire-dht-4', fromComponentId: 'comp-dht11', fromPinId: 'data', toComponentId: 'comp-r10k-dht', toPinId: 'pin-a', color: '#0284c7' },
        { id: 'wire-dht-5', fromComponentId: 'comp-r10k-dht', fromPinId: 'pin-b', toComponentId: 'comp-uno-dht', toPinId: '5v', color: '#ef4444' },
        { id: 'wire-dht-6', fromComponentId: 'comp-uno-dht', fromPinId: 'd11', toComponentId: 'comp-r220-dht', toPinId: 'pin-a', color: '#3b82f6' },
        { id: 'wire-dht-7', fromComponentId: 'comp-r220-dht', fromPinId: 'pin-b', toComponentId: 'comp-led-dht', toPinId: 'anode', color: '#3b82f6' },
        { id: 'wire-dht-8', fromComponentId: 'comp-led-dht', fromPinId: 'cathode', toComponentId: 'comp-uno-dht', toPinId: 'gnd-2', color: '#0f172a' }
      ]
    }
  },
  {
    id: 'mq-gas-alarm',
    title: 'MQ Gas Alarm (MQ-2 + LED + Buzzer)',
    description: 'Ready circuit placed & wired: MQ VCC->5V GND->GND AO->A0 DO->D3, LED D11, buzzer D8. Move the gas ppm slider: after heater warm-up, ppm prints in Serial and LED+buzzer alarm at 350 ppm. Change MQ type in Properties (MQ-2/MQ-135/MQ-7/MQ-3).',
    language: 'cpp',
    code: `// --- STEAM Lab: MQ Gas Sensor Alarm ---
// WIRING (placed & wired for you):
//   MQ module VCC->5V, GND->GND, AO->A0, DO->D3
//   LED: D11 -> 220 ohm -> LED anode(+), cathode(-)->GND
//   Buzzer: D8 -> buzzer(+), buzzer(-)->GND
// HOW IT WORKS:
//   1) The MQ heater warms up first (watch the bar on the module).
//   2) AO gives an analog voltage that rises with gas (ppm).
//   3) DO is the module comparator: LOW means gas >= threshold pot.
const int MQ_AO = A0;
const int MQ_DO = 3;
const int LED_PIN = 11;
const int BUZZER_PIN = 8;
const int GAS_LIMIT_PPM = 350;

void setup() {
  Serial.begin(9600);
  pinMode(MQ_DO, INPUT);
  pinMode(LED_PIN, OUTPUT);
  pinMode(BUZZER_PIN, OUTPUT);
  Serial.println("MQ gas sensor warming up...");
}

void loop() {
  int raw = analogRead(MQ_AO);              // 0..1023
  int gasPpm = map(raw, 0, 1023, 0, 1000);  // educational ppm scale
  bool gasAlarm = digitalRead(MQ_DO) == LOW; // DO LOW = gas detected

  Serial.print("Gas: ");
  Serial.print(gasPpm);
  Serial.print(" ppm | DO: ");
  Serial.println(gasAlarm ? "LOW - ALARM" : "HIGH - safe");

  if (gasPpm >= GAS_LIMIT_PPM || gasAlarm) {
    digitalWrite(LED_PIN, HIGH);
    tone(BUZZER_PIN, 1200);
  } else {
    digitalWrite(LED_PIN, LOW);
    noTone(BUZZER_PIN);
  }
  delay(300);
}
`,
    circuit: {
      components: [
        { id: 'comp-uno-mq', defId: 'arduino-uno', name: 'Arduino Uno R3', category: 'microcontrollers', x: 60, y: 120, rotation: 0, properties: { operatingVoltage: '5V' } },
        { id: 'comp-mq', defId: 'mq-gas-sensor', name: 'Gas Sensor (MQ Series)', category: 'sensors', x: 410, y: 60, rotation: 0, properties: { sensorValue: 120, mqThresholdPpm: 350, mqWarmupSeconds: 20, mqVariant: 'MQ-2' } },
        { id: 'comp-r220-mq', defId: 'resistor', name: 'Resistor', category: 'basic', x: 580, y: 230, rotation: 0, properties: { resistance: '220Ω', resistanceValue: 220, resistanceUnit: 'Ω' } },
        { id: 'comp-led-mq', defId: 'led-5mm', name: 'LED (5mm)', category: 'output', x: 650, y: 70, rotation: 0, properties: { color: 'Red', state: 'OFF', blinkRateMs: 500 } },
        { id: 'comp-buzzer-mq', defId: 'piezo-buzzer', name: 'Piezo Buzzer', category: 'output', x: 650, y: 300, rotation: 0, properties: {} }
      ],
      wires: [
        { id: 'wire-mq-1', fromComponentId: 'comp-mq', fromPinId: 'vcc', toComponentId: 'comp-uno-mq', toPinId: '5v', color: '#ef4444' },
        { id: 'wire-mq-2', fromComponentId: 'comp-mq', fromPinId: 'gnd', toComponentId: 'comp-uno-mq', toPinId: 'gnd-1', color: '#0f172a' },
        { id: 'wire-mq-3', fromComponentId: 'comp-mq', fromPinId: 'ao', toComponentId: 'comp-uno-mq', toPinId: 'a0', color: '#f59e0b' },
        { id: 'wire-mq-4', fromComponentId: 'comp-mq', fromPinId: 'do', toComponentId: 'comp-uno-mq', toPinId: 'd3', color: '#0284c7' },
        { id: 'wire-mq-5', fromComponentId: 'comp-uno-mq', fromPinId: 'd11', toComponentId: 'comp-r220-mq', toPinId: 'pin-a', color: '#3b82f6' },
        { id: 'wire-mq-6', fromComponentId: 'comp-r220-mq', fromPinId: 'pin-b', toComponentId: 'comp-led-mq', toPinId: 'anode', color: '#3b82f6' },
        { id: 'wire-mq-7', fromComponentId: 'comp-led-mq', fromPinId: 'cathode', toComponentId: 'comp-uno-mq', toPinId: 'gnd-2', color: '#0f172a' },
        { id: 'wire-mq-8', fromComponentId: 'comp-uno-mq', fromPinId: 'd8', toComponentId: 'comp-buzzer-mq', toPinId: 'pos', color: '#a855f7' },
        { id: 'wire-mq-9', fromComponentId: 'comp-buzzer-mq', fromPinId: 'neg', toComponentId: 'comp-uno-mq', toPinId: 'gnd-l', color: '#0f172a' }
      ]
    }
  },
  {
    id: 'ams1117-rfid-power',
    title: 'AMS1117-3.3 Powers RFID (5V in, 3.3V out)',
    description: 'Ready circuit: Arduino 5V -> AMS1117 IN, OUT 3.3V -> RFID VCC, common GND. RFID needs 3.3V, never 5V. Tap a card and watch Serial.',
    language: 'cpp',
    code: `// --- STEAM Lab: AMS1117-3.3 regulator powering RFID ---
// WIRING (placed & wired for you):
//   Arduino 5V -> AMS1117 IN | AMS1117 OUT (3.3V) -> RFID VCC
//   Arduino GND -> AMS1117 GND -> RFID GND (common ground)
//   RFID: SDA=D10 SCK=D13 MOSI=D11 MISO=D12 RST=D9
// WHY: RC522 runs on 3.3V only. The AMS1117 turns 5V into stable
// 3.3V. Input must stay above ~4.4V or the output sags (dropout).
#include <SPI.h>
#include <MFRC522.h>
MFRC522 rfid(10, 9);
void setup() {
  Serial.begin(9600);
  SPI.begin();
  rfid.PCD_Init();
  Serial.println("RFID powered by AMS1117 3.3V - tap a card...");
}
void loop() {
  if (rfid.PICC_IsNewCardPresent() && rfid.PICC_ReadCardSerial()) {
    Serial.print("Card UID:");
    for (byte i = 0; i < rfid.uid.size; i++) { Serial.print(" "); Serial.print(rfid.uid.uidByte[i], HEX); }
    Serial.println();
    rfid.PICC_HaltA();
  }
  delay(100);
}
`,
    circuit: {
      components: [
        { id: 'comp-uno-reg33', defId: 'arduino-uno', name: 'Arduino Uno R3', category: 'microcontrollers', x: 60, y: 120, rotation: 0, properties: { operatingVoltage: '5V' } },
        { id: 'comp-reg33', defId: 'regulator-3v3', name: '3.3V Voltage Regulator (AMS1117-3.3)', category: 'power', x: 400, y: 90, rotation: 0, properties: {} },
        { id: 'comp-rfid-reg33', defId: 'rfid-rc522', name: 'RFID Reader (RC522)', category: 'sensors', x: 600, y: 90, rotation: 0, properties: {} }
      ],
      wires: [
        { id: 'wire-reg33-1', fromComponentId: 'comp-uno-reg33', fromPinId: '5v', toComponentId: 'comp-reg33', toPinId: 'in', color: '#ef4444' },
        { id: 'wire-reg33-2', fromComponentId: 'comp-uno-reg33', fromPinId: 'gnd-1', toComponentId: 'comp-reg33', toPinId: 'gnd', color: '#0f172a' },
        { id: 'wire-reg33-3', fromComponentId: 'comp-reg33', fromPinId: 'out', toComponentId: 'comp-rfid-reg33', toPinId: 'vcc33', color: '#f97316' },
        { id: 'wire-reg33-4', fromComponentId: 'comp-reg33', fromPinId: 'gnd', toComponentId: 'comp-rfid-reg33', toPinId: 'gnd', color: '#0f172a' },
        { id: 'wire-reg33-5', fromComponentId: 'comp-rfid-reg33', fromPinId: 'sda', toComponentId: 'comp-uno-reg33', toPinId: 'd10', color: '#0284c7' },
        { id: 'wire-reg33-6', fromComponentId: 'comp-rfid-reg33', fromPinId: 'sck', toComponentId: 'comp-uno-reg33', toPinId: 'd13', color: '#0284c7' },
        { id: 'wire-reg33-7', fromComponentId: 'comp-rfid-reg33', fromPinId: 'mosi', toComponentId: 'comp-uno-reg33', toPinId: 'd11', color: '#0284c7' },
        { id: 'wire-reg33-8', fromComponentId: 'comp-rfid-reg33', fromPinId: 'miso', toComponentId: 'comp-uno-reg33', toPinId: 'd12', color: '#0284c7' },
        { id: 'wire-reg33-9', fromComponentId: 'comp-rfid-reg33', fromPinId: 'rst', toComponentId: 'comp-uno-reg33', toPinId: 'd9', color: '#0284c7' }
      ]
    }
  },
  {
    id: 'rfid-access',
    title: 'RFID Access (RC522 + LED)',
    description: 'Tap a card: known UID = Access Granted + LED on, unknown = Access Denied. SDA=D10 SCK=D13 MOSI=D11 MISO=D12 RST=D9 3.3V.',
    language: 'cpp',
    code: `// --- STEAM Lab: RFID RC522 Access ---
#include <SPI.h>
#include <MFRC522.h>

MFRC522 rfid(10, 9); // SS=D10, RST=D9
const int LED_PIN = 7;

void setup() {
  Serial.begin(9600);
  SPI.begin();
  rfid.PCD_Init();
  pinMode(LED_PIN, OUTPUT);
  Serial.println("Tap an RFID card...");
}

void loop() {
  if (rfid.PICC_IsNewCardPresent() && rfid.PICC_ReadCardSerial()) {
    Serial.print("Card UID:");
    for (byte i = 0; i < rfid.uid.size; i++) {
      Serial.print(" ");
      Serial.print(rfid.uid.uidByte[i], HEX);
    }
    Serial.println();
    byte authorized[] = {0xDE, 0xAD, 0xBE, 0xEF};
    bool ok = rfid.uid.size == sizeof(authorized);
    for (byte i = 0; ok && i < rfid.uid.size; i++) ok = rfid.uid.uidByte[i] == authorized[i];
    Serial.println(ok ? "Access Granted" : "Access Denied");
    digitalWrite(LED_PIN, ok ? HIGH : LOW);
    rfid.PICC_HaltA();
  }
  delay(100);
}
`
  },
  {
    id: 'dfplayer-speaker',
    title: 'DFPlayer Mini + Speaker',
    description: 'Plays 0001.mp3 from the SD card through the speaker. DF TX->D10, RX->D11 (1k), SPK_1/SPK_2->speaker, VCC 5V.',
    language: 'cpp',
    code: `// --- STEAM Lab: DFPlayer Mini + Speaker ---
#include <SoftwareSerial.h>
#include <DFRobotDFPlayerMini.h>

SoftwareSerial dfSerial(10, 11); // RX, TX
DFRobotDFPlayerMini dfPlayer;

void setup() {
  Serial.begin(9600);
  dfSerial.begin(9600);
  if (dfPlayer.begin(dfSerial)) {
    dfPlayer.volume(20); // 0-30
    dfPlayer.play(1);    // 0001.mp3
    Serial.println("Playing track 1");
  } else {
    Serial.println("DFPlayer not found - check TX/RX and power");
  }
}

void loop() {
  delay(5000);
  dfPlayer.next();
  Serial.println("Next track");
}
`
  },
  {
    id: 'keypad-4x4',
    title: 'Keypad 4x4 Reader',
    description: 'Click keys on the canvas; each press prints its character. Rows D9-D6, Cols D5-D2.',
    language: 'cpp',
    code: `// --- STEAM Lab: Keypad 4x4 ---
#include <Keypad.h>

char keys[4][4] = {
  {'1','2','3','A'},
  {'4','5','6','B'},
  {'7','8','9','C'},
  {'*','0','#','D'}
};
byte rowPins[4] = {9, 8, 7, 6};
byte colPins[4] = {5, 4, 3, 2};
Keypad keypad = Keypad(makeKeymap(keys), rowPins, colPins, 4, 4);

void setup() {
  Serial.begin(9600);
  Serial.println("Press a key on the keypad...");
}

void loop() {
  char key = keypad.getKey();
  if (key) {
    Serial.print("Key pressed: ");
    Serial.write(key);
    Serial.println();
  }
  delay(50);
}
`
  },
  {
    id: 'joystick-l298n-car',
    title: 'Joystick Car (L298N + 2 Motors)',
    description: 'Joystick Y = speed, X = turn. VRx=A0 VRy=A1 SW=D2; L298N ENA=D5 IN1=D7 IN2=D8 IN3=D12 IN4=D13 ENB=D6, VS=battery.',
    language: 'cpp',
    code: `// --- STEAM Lab: Joystick + L298N Car ---
const int JOY_X = A0;
const int JOY_Y = A1;
const int ENA = 5;  const int IN1 = 7;  const int IN2 = 8;
const int IN3 = 12; const int IN4 = 13; const int ENB = 6;

void setup() {
  Serial.begin(9600);
  pinMode(ENA, OUTPUT); pinMode(IN1, OUTPUT); pinMode(IN2, OUTPUT);
  pinMode(IN3, OUTPUT); pinMode(IN4, OUTPUT); pinMode(ENB, OUTPUT);
}

void loop() {
  int joyX = analogRead(JOY_X);
  int joyY = analogRead(JOY_Y);
  int speedY = map(joyY, 0, 1023, -255, 255);
  int turnX = map(joyX, 0, 1023, -120, 120);
  int speedA = constrain(speedY + turnX, -255, 255);
  int speedB = constrain(speedY - turnX, -255, 255);
  digitalWrite(IN1, speedA >= 0 ? HIGH : LOW);
  digitalWrite(IN2, speedA >= 0 ? LOW : HIGH);
  analogWrite(ENA, abs(speedA));
  digitalWrite(IN3, speedB >= 0 ? HIGH : LOW);
  digitalWrite(IN4, speedB >= 0 ? LOW : HIGH);
  analogWrite(ENB, abs(speedB));
  Serial.print("Motor A: "); Serial.print(speedA);
  Serial.print("  Motor B: "); Serial.println(speedB);
  delay(100);
}
`
  },
  {
    id: 'attach-interrupt-button',
    title: 'Interrupt Button Counter (attachInterrupt, D2 + LED)',
    description: 'Ready circuit placed & wired for you: push button on interrupt pin D2 (10kΩ pull-down, pressed = HIGH) toggles the LED and counts presses inside the ISR — even while loop() is stuck in delay(2000). Press the button on the canvas and watch Serial.',
    language: 'cpp',
    code: `// --- STEAM Lab: attachInterrupt Button Counter ---
// WIRING (placed & wired for you when you pick this template):
//   Push button: one side -> 5V, other side -> D2 and -> 10k ohm
//                resistor -> GND (pull-down: released = LOW,
//                pressed = HIGH, so the edge we want is RISING)
//   LED: D13 -> 220 ohm resistor -> LED anode (+), cathode (-) -> GND
//
// loop() below is deliberately lazy: it prints, then sleeps in
// delay(2000). A normal digitalRead() check would miss presses
// during that sleep. The interrupt does not: the moment D2 rises,
// onButtonPress() runs immediately, toggles the LED and counts.

const int BUTTON_PIN = 2;  // D2 is an external-interrupt pin on Uno
const int LED_PIN = 13;

// Shared between the ISR and loop(), so both must be volatile:
// the compiler may not cache them, they can change at any moment.
volatile int pressCount = 0;
volatile bool ledOn = false;

// Interrupt Service Routine (ISR): keep it short — no Serial,
// no delay() in here. Just count and toggle.
void onButtonPress() {
  pressCount++;
  ledOn = !ledOn;
  digitalWrite(LED_PIN, ledOn ? HIGH : LOW);
}

void setup() {
  Serial.begin(9600);
  pinMode(BUTTON_PIN, INPUT); // external 10k pull-down holds D2 LOW
  pinMode(LED_PIN, OUTPUT);
  digitalWrite(LED_PIN, LOW);
  attachInterrupt(digitalPinToInterrupt(2), onButtonPress, RISING);
  Serial.println("Interrupt ready: press the button on D2!");
}

void loop() {
  Serial.print("Presses: ");
  Serial.println(pressCount);
  Serial.println("loop() sleeping in delay(2000) - press now, LED still toggles!");
  delay(2000); // the ISR fires even while we are stuck here
}
`,
    circuit: {
      components: [
        { id: 'comp-uno-int', defId: 'arduino-uno', name: 'Arduino Uno R3', category: 'microcontrollers', x: 60, y: 120, rotation: 0, properties: { operatingVoltage: '5V' } },
        { id: 'comp-btn-int', defId: 'push-button', name: 'Tactile Push Button', category: 'basic', x: 400, y: 70, rotation: 0, properties: { isPressed: false, pullMode: 'Pull-down', sensorValue: 0 } },
        { id: 'comp-r10k-int', defId: 'resistor', name: 'Resistor', category: 'basic', x: 400, y: 220, rotation: 0, properties: { resistance: '10kΩ', resistanceValue: 10, resistanceUnit: 'kΩ' } },
        { id: 'comp-r220-int', defId: 'resistor', name: 'Resistor', category: 'basic', x: 560, y: 220, rotation: 0, properties: { resistance: '220Ω', resistanceValue: 220, resistanceUnit: 'Ω' } },
        { id: 'comp-led-int', defId: 'led-5mm', name: 'LED (5mm)', category: 'output', x: 620, y: 70, rotation: 0, properties: { color: 'Red', state: 'OFF', blinkRateMs: 500 } }
      ],
      wires: [
        { id: 'wire-int-1', fromComponentId: 'comp-uno-int', fromPinId: '5v', toComponentId: 'comp-btn-int', toPinId: 'pin-1a', color: '#ef4444' },
        { id: 'wire-int-2', fromComponentId: 'comp-btn-int', fromPinId: 'pin-2a', toComponentId: 'comp-uno-int', toPinId: 'd2', color: '#eab308' },
        { id: 'wire-int-3', fromComponentId: 'comp-btn-int', fromPinId: 'pin-2b', toComponentId: 'comp-r10k-int', toPinId: 'pin-a', color: '#eab308' },
        { id: 'wire-int-4', fromComponentId: 'comp-r10k-int', fromPinId: 'pin-b', toComponentId: 'comp-uno-int', toPinId: 'gnd-1', color: '#0f172a' },
        { id: 'wire-int-5', fromComponentId: 'comp-uno-int', fromPinId: 'd13', toComponentId: 'comp-r220-int', toPinId: 'pin-a', color: '#3b82f6' },
        { id: 'wire-int-6', fromComponentId: 'comp-r220-int', fromPinId: 'pin-b', toComponentId: 'comp-led-int', toPinId: 'anode', color: '#3b82f6' },
        { id: 'wire-int-7', fromComponentId: 'comp-led-int', fromPinId: 'cathode', toComponentId: 'comp-uno-int', toPinId: 'gnd-2', color: '#0f172a' }
      ]
    }  },
  {
    id: 'two-arduino-uart',
    title: 'Two Arduinos Talking (UART TX/RX)',
    description: 'Ready circuit placed & wired for you: Arduino 1 sends a value every 800 ms on TX (D1); Arduino 2 receives it on RX (D0), prints it in its own Serial Monitor tab and lights its LED when the value is 150 or more. Cross TX->RX both ways and join GND to GND — remove a wire and the data stops.',
    language: 'cpp',
    code: `// --- STEAM Lab: Two Arduinos Talking (UART) — Arduino 1 (sender) ---
// WIRING (placed & wired for you when you pick this template):
//   Arduino 1 TX (D1) -> Arduino 2 RX (D0)
//   Arduino 2 TX (D1) -> Arduino 1 RX (D0)
//   Arduino 1 GND     -> Arduino 2 GND   (common ground!)
//   LED on Arduino 2: D13 -> 220 ohm -> LED anode (+), cathode -> GND
//
// This board sends a value that climbs 0, 50, 100 ... 250, then repeats.
// Serial.println() shows in THIS board's Serial Monitor tab AND travels
// out of the TX pin to the other board. Switch to the "Arduino 2" code
// tab to see the receiving sketch, and to its Serial Monitor to watch
// the values arrive.

int value = 0;

void setup() {
  Serial.begin(9600);
}

void loop() {
  Serial.println(value); // to my monitor + out of TX (D1) to Arduino 2
  value += 50;
  if (value > 250) value = 0;
  delay(800);
}
`,
    sketches: {
      'comp-uno-a': `// --- STEAM Lab: Two Arduinos Talking (UART) — Arduino 1 (sender) ---
// WIRING (placed & wired for you when you pick this template):
//   Arduino 1 TX (D1) -> Arduino 2 RX (D0)
//   Arduino 2 TX (D1) -> Arduino 1 RX (D0)
//   Arduino 1 GND     -> Arduino 2 GND   (common ground!)
//   LED on Arduino 2: D13 -> 220 ohm -> LED anode (+), cathode -> GND
//
// This board sends a value that climbs 0, 50, 100 ... 250, then repeats.
// Serial.println() shows in THIS board's Serial Monitor tab AND travels
// out of the TX pin to the other board. Switch to the "Arduino 2" code
// tab to see the receiving sketch, and to its Serial Monitor to watch
// the values arrive.

int value = 0;

void setup() {
  Serial.begin(9600);
}

void loop() {
  Serial.println(value); // to my monitor + out of TX (D1) to Arduino 2
  value += 50;
  if (value > 250) value = 0;
  delay(800);
}
`,
      'comp-uno-b': `// --- STEAM Lab: Two Arduinos Talking (UART) — Arduino 2 (receiver) ---
// Bytes from Arduino 1 arrive on RX (D0). Serial.available() counts the
// bytes waiting, Serial.read() takes one byte at a time. The sender
// transmits digits then a newline, so we rebuild the number digit by
// digit and act when the newline arrives: print it in THIS board's
// Serial Monitor and light the LED (D13) for values of 150 or more.

const int LED_PIN = 13;
int receivedValue = 0;

void setup() {
  Serial.begin(9600);
  pinMode(LED_PIN, OUTPUT);
}

void loop() {
  while (Serial.available() > 0) {
    int incoming = Serial.read();
    if (incoming >= '0' && incoming <= '9') {
      receivedValue = receivedValue * 10 + (incoming - '0');
    }
    if (incoming == '\n') {
      Serial.print("Received ");
      Serial.println(receivedValue);
      digitalWrite(LED_PIN, receivedValue >= 150 ? HIGH : LOW);
      receivedValue = 0;
    }
  }
  delay(50);
}
`
    },
    circuit: {
      components: [
        { id: 'comp-uno-a', defId: 'arduino-uno', name: 'Arduino Uno R3', category: 'microcontrollers', x: 40, y: 110, rotation: 0, properties: { operatingVoltage: '5V' } },
        { id: 'comp-uno-b', defId: 'arduino-uno', name: 'Arduino Uno R3', category: 'microcontrollers', x: 430, y: 110, rotation: 0, properties: { operatingVoltage: '5V' } },
        { id: 'comp-r220-uart', defId: 'resistor', name: 'Resistor', category: 'basic', x: 430, y: 330, rotation: 0, properties: { resistance: '220Ω', resistanceValue: 220, resistanceUnit: 'Ω' } },
        { id: 'comp-led-uart', defId: 'led-5mm', name: 'LED (5mm)', category: 'output', x: 590, y: 330, rotation: 0, properties: { color: 'Red', state: 'OFF', blinkRateMs: 500 } }
      ],
      wires: [
        { id: 'wire-uart-1', fromComponentId: 'comp-uno-a', fromPinId: 'd1', toComponentId: 'comp-uno-b', toPinId: 'd0', color: '#eab308' },
        { id: 'wire-uart-2', fromComponentId: 'comp-uno-b', fromPinId: 'd1', toComponentId: 'comp-uno-a', toPinId: 'd0', color: '#f97316' },
        { id: 'wire-uart-3', fromComponentId: 'comp-uno-a', fromPinId: 'gnd-1', toComponentId: 'comp-uno-b', toPinId: 'gnd-1', color: '#0f172a' },
        { id: 'wire-uart-4', fromComponentId: 'comp-uno-b', fromPinId: 'd13', toComponentId: 'comp-r220-uart', toPinId: 'pin-a', color: '#3b82f6' },
        { id: 'wire-uart-5', fromComponentId: 'comp-r220-uart', fromPinId: 'pin-b', toComponentId: 'comp-led-uart', toPinId: 'anode', color: '#3b82f6' },
        { id: 'wire-uart-6', fromComponentId: 'comp-led-uart', fromPinId: 'cathode', toComponentId: 'comp-uno-b', toPinId: 'gnd-2', color: '#0f172a' }
      ]
    }
  },
  {
    id: 'glove-car-nrf24',
    title: 'Glove Car (Flex Sensors + nRF24L01 + L298N)',
    description: 'Ready circuit placed & wired for you: bend the glove flex sensors and the car drives — flex 1 (A0) = speed, flex 2 (A1) = steering. The glove Arduino sends {speed, steer} over nRF24L01 radio (channel 76, pipe "00001", VCC on 3.3V — never 5V!); the car Arduino receives it and drives two DC motors through the L298N. Select a flex sensor and move its bend slider while simulating.',
    language: 'cpp',
    code: `// --- STEAM Lab: Glove Car — GLOVE Arduino (transmitter) ---
// WIRING (placed & wired for you when you pick this template):
//   Flex 1 (speed): 5V -> 10k -> node -> A0, flex from node -> GND
//   Flex 2 (steer): 5V -> 10k -> node -> A1, flex from node -> GND
//     (bending raises flex resistance, so the node voltage rises:
//      straight ~512, fully bent ~818 on analogRead)
//   nRF24L01: VCC -> 3.3V (NOT 5V, it burns!), GND -> GND,
//     CE -> D7, CSN -> D8, SCK -> D13, MOSI -> D11, MISO -> D12
//
// Bend flex 1 to go faster, bend flex 2 to steer. The glove sends
// {speed, steer} by radio 10 times a second; switch to the car
// Arduino code/Serial tabs to see the receiving side.

#include <SPI.h>
#include <RF24.h>

RF24 radio(7, 8); // CE, CSN
const byte address[6] = "00001"; // both radios must use the same pipe

const int FLEX_SPEED = A0;
const int FLEX_STEER = A1;

void setup() {
  Serial.begin(9600);
  if (!radio.begin()) {
    Serial.println("nRF24L01 not found - check 3.3V power and SPI wiring!");
  }
  radio.setChannel(76);
  radio.setPALevel(RF24_PA_LOW);
  radio.openWritingPipe(address);
  radio.stopListening(); // this glove only transmits
  Serial.println("Glove ready: bend flex 1 = speed, flex 2 = steer");
}

void loop() {
  int speedRaw = analogRead(FLEX_SPEED);
  int steerRaw = analogRead(FLEX_STEER);
  int speed = map(constrain(speedRaw, 512, 818), 512, 818, 0, 255);
  int steer = map(constrain(steerRaw, 512, 818), 512, 818, 0, 140);

  int data[2];
  data[0] = speed;
  data[1] = steer;
  bool ok = radio.write(&data, sizeof(data)); // true = car ACKed

  Serial.print("Speed: ");
  Serial.print(speed);
  Serial.print("  Steer: ");
  Serial.print(steer);
  Serial.println(ok ? "  (sent)" : "  (NO ACK - car radio?)");
  delay(100);
}
`,
    sketches: {
      'comp-glove-uno': `// --- STEAM Lab: Glove Car — GLOVE Arduino (transmitter) ---
// WIRING (placed & wired for you when you pick this template):
//   Flex 1 (speed): 5V -> 10k -> node -> A0, flex from node -> GND
//   Flex 2 (steer): 5V -> 10k -> node -> A1, flex from node -> GND
//     (bending raises flex resistance, so the node voltage rises:
//      straight ~512, fully bent ~818 on analogRead)
//   nRF24L01: VCC -> 3.3V (NOT 5V, it burns!), GND -> GND,
//     CE -> D7, CSN -> D8, SCK -> D13, MOSI -> D11, MISO -> D12
//
// Bend flex 1 to go faster, bend flex 2 to steer. The glove sends
// {speed, steer} by radio 10 times a second; switch to the car
// Arduino code/Serial tabs to see the receiving side.

#include <SPI.h>
#include <RF24.h>

RF24 radio(7, 8); // CE, CSN
const byte address[6] = "00001"; // both radios must use the same pipe

const int FLEX_SPEED = A0;
const int FLEX_STEER = A1;

void setup() {
  Serial.begin(9600);
  if (!radio.begin()) {
    Serial.println("nRF24L01 not found - check 3.3V power and SPI wiring!");
  }
  radio.setChannel(76);
  radio.setPALevel(RF24_PA_LOW);
  radio.openWritingPipe(address);
  radio.stopListening(); // this glove only transmits
  Serial.println("Glove ready: bend flex 1 = speed, flex 2 = steer");
}

void loop() {
  int speedRaw = analogRead(FLEX_SPEED);
  int steerRaw = analogRead(FLEX_STEER);
  int speed = map(constrain(speedRaw, 512, 818), 512, 818, 0, 255);
  int steer = map(constrain(steerRaw, 512, 818), 512, 818, 0, 140);

  int data[2];
  data[0] = speed;
  data[1] = steer;
  bool ok = radio.write(&data, sizeof(data)); // true = car ACKed

  Serial.print("Speed: ");
  Serial.print(speed);
  Serial.print("  Steer: ");
  Serial.print(steer);
  Serial.println(ok ? "  (sent)" : "  (NO ACK - car radio?)");
  delay(100);
}
`,
      'comp-car-uno': `// --- STEAM Lab: Glove Car — CAR Arduino (receiver) ---
// WIRING (placed & wired for you when you pick this template):
//   nRF24L01: VCC -> 3.3V (NOT 5V!), GND -> GND, CE -> D7, CSN -> D8,
//     SCK -> D13, MOSI -> D11, MISO -> D12
//   L298N: ENA -> D5, IN1 -> D2, IN2 -> D3 (left motor OUT1/OUT2)
//          ENB -> D6, IN3 -> D4, IN4 -> D9 (right motor OUT3/OUT4)
//          VS -> 9V battery +, GND -> battery - and Arduino GND,
//          5V (logic) -> Arduino 5V
//
// Packets {speed, steer} arrive from the glove. Steering slows the
// right motor and speeds the left, so the car turns. If no packet
// arrives for a second, the car stops by itself (failsafe).

#include <SPI.h>
#include <RF24.h>

RF24 radio(7, 8); // CE, CSN
const byte address[6] = "00001"; // same pipe as the glove

const int ENA = 5;  const int IN1 = 2;  const int IN2 = 3;
const int ENB = 6;  const int IN3 = 4;  const int IN4 = 9;

long lastPacketMs = 0;

void driveMotor(int enPin, int inA, int inB, int speed) {
  digitalWrite(inA, speed >= 0 ? HIGH : LOW);
  digitalWrite(inB, speed >= 0 ? LOW : HIGH);
  analogWrite(enPin, abs(speed));
}

void setup() {
  Serial.begin(9600);
  pinMode(ENA, OUTPUT); pinMode(IN1, OUTPUT); pinMode(IN2, OUTPUT);
  pinMode(ENB, OUTPUT); pinMode(IN3, OUTPUT); pinMode(IN4, OUTPUT);
  if (!radio.begin()) {
    Serial.println("nRF24L01 not found - check 3.3V power and SPI wiring!");
  }
  radio.setChannel(76);
  radio.setPALevel(RF24_PA_LOW);
  radio.openReadingPipe(1, address);
  radio.startListening(); // this car only receives
  Serial.println("Car ready: waiting for glove packets...");
}

void loop() {
  if (radio.available()) {
    int data[2];
    radio.read(&data, sizeof(data));
    int speed = data[0];
    int steer = data[1];
    int leftSpeed = constrain(speed + steer, 0, 255);
    int rightSpeed = constrain(speed - steer, 0, 255);
    driveMotor(ENA, IN1, IN2, leftSpeed);
    driveMotor(ENB, IN3, IN4, rightSpeed);
    lastPacketMs = millis();
    Serial.print("Car speed: ");
    Serial.print(speed);
    Serial.print("  steer: ");
    Serial.print(steer);
    Serial.print("  L: ");
    Serial.print(leftSpeed);
    Serial.print("  R: ");
    Serial.println(rightSpeed);
  }
  if (millis() - lastPacketMs > 1000) {
    driveMotor(ENA, IN1, IN2, 0); // failsafe stop
    driveMotor(ENB, IN3, IN4, 0);
  }
  delay(20);
}
`
    },
    circuit: {
      components: [
        { id: 'comp-glove-uno', defId: 'arduino-uno', name: 'Glove Arduino', category: 'microcontrollers', x: 30, y: 30, rotation: 0, properties: { operatingVoltage: '5V' } },
        { id: 'comp-flex-speed', defId: 'flex-sensor', name: 'Flex 1 — Speed', category: 'sensors', x: 330, y: 10, rotation: 0, properties: { sensorValue: 0 } },
        { id: 'comp-flex-steer', defId: 'flex-sensor', name: 'Flex 2 — Steering', category: 'sensors', x: 520, y: 10, rotation: 0, properties: { sensorValue: 0 } },
        { id: 'comp-r10k-speed', defId: 'resistor', name: 'Resistor', category: 'basic', x: 330, y: 190, rotation: 0, properties: { resistance: '10kΩ', resistanceValue: 10, resistanceUnit: 'kΩ' } },
        { id: 'comp-r10k-steer', defId: 'resistor', name: 'Resistor', category: 'basic', x: 520, y: 190, rotation: 0, properties: { resistance: '10kΩ', resistanceValue: 10, resistanceUnit: 'kΩ' } },
        { id: 'comp-nrf-glove', defId: 'nrf24l01', name: 'nRF24L01 (Glove TX)', category: 'wireless', x: 30, y: 240, rotation: 0, properties: { channel: 76, pipeAddress: '00001', role: 'transmitter' } },
        { id: 'comp-car-uno', defId: 'arduino-uno', name: 'Car Arduino', category: 'microcontrollers', x: 30, y: 470, rotation: 0, properties: { operatingVoltage: '5V' } },
        { id: 'comp-nrf-car', defId: 'nrf24l01', name: 'nRF24L01 (Car RX)', category: 'wireless', x: 330, y: 470, rotation: 0, properties: { channel: 76, pipeAddress: '00001', role: 'receiver' } },
        { id: 'comp-l298n-car', defId: 'l298n-driver', name: 'Motor Driver — Two Motors (L298N)', category: 'output', x: 540, y: 470, rotation: 0, properties: {} },
        { id: 'comp-motor-left', defId: 'dc-motor', name: 'Left Motor', category: 'output', x: 760, y: 440, rotation: 0, properties: { speedPercent: 0, direction: 'CW' } },
        { id: 'comp-motor-right', defId: 'dc-motor', name: 'Right Motor', category: 'output', x: 760, y: 580, rotation: 0, properties: { speedPercent: 0, direction: 'CW' } },
        { id: 'comp-battery-car', defId: 'battery-9v', name: '9V Alkaline Battery', category: 'power', x: 540, y: 640, rotation: 0, properties: { voltage: '9.0V', capacityMah: 550 } }
      ],
      wires: [
        { id: 'wire-glove-1', fromComponentId: 'comp-glove-uno', fromPinId: '5v', toComponentId: 'comp-r10k-speed', toPinId: 'pin-a', color: '#ef4444' },
        { id: 'wire-glove-2', fromComponentId: 'comp-r10k-speed', fromPinId: 'pin-b', toComponentId: 'comp-glove-uno', toPinId: 'a0', color: '#eab308' },
        { id: 'wire-glove-3', fromComponentId: 'comp-r10k-speed', fromPinId: 'pin-b', toComponentId: 'comp-flex-speed', toPinId: 'pin-a', color: '#eab308' },
        { id: 'wire-glove-4', fromComponentId: 'comp-flex-speed', fromPinId: 'pin-b', toComponentId: 'comp-glove-uno', toPinId: 'gnd-1', color: '#0f172a' },
        { id: 'wire-glove-5', fromComponentId: 'comp-glove-uno', fromPinId: '5v', toComponentId: 'comp-r10k-steer', toPinId: 'pin-a', color: '#ef4444' },
        { id: 'wire-glove-6', fromComponentId: 'comp-r10k-steer', fromPinId: 'pin-b', toComponentId: 'comp-glove-uno', toPinId: 'a1', color: '#f97316' },
        { id: 'wire-glove-7', fromComponentId: 'comp-r10k-steer', fromPinId: 'pin-b', toComponentId: 'comp-flex-steer', toPinId: 'pin-a', color: '#f97316' },
        { id: 'wire-glove-8', fromComponentId: 'comp-flex-steer', fromPinId: 'pin-b', toComponentId: 'comp-glove-uno', toPinId: 'gnd-2', color: '#0f172a' },
        { id: 'wire-glove-9', fromComponentId: 'comp-glove-uno', fromPinId: '3v3', toComponentId: 'comp-nrf-glove', toPinId: 'vcc', color: '#ef4444' },
        { id: 'wire-glove-10', fromComponentId: 'comp-glove-uno', fromPinId: 'gnd-top', toComponentId: 'comp-nrf-glove', toPinId: 'gnd', color: '#0f172a' },
        { id: 'wire-glove-11', fromComponentId: 'comp-glove-uno', fromPinId: 'd7', toComponentId: 'comp-nrf-glove', toPinId: 'ce', color: '#a855f7' },
        { id: 'wire-glove-12', fromComponentId: 'comp-glove-uno', fromPinId: 'd8', toComponentId: 'comp-nrf-glove', toPinId: 'csn', color: '#a855f7' },
        { id: 'wire-glove-13', fromComponentId: 'comp-glove-uno', fromPinId: 'd13', toComponentId: 'comp-nrf-glove', toPinId: 'sck', color: '#3b82f6' },
        { id: 'wire-glove-14', fromComponentId: 'comp-glove-uno', fromPinId: 'd11', toComponentId: 'comp-nrf-glove', toPinId: 'mosi', color: '#22c55e' },
        { id: 'wire-glove-15', fromComponentId: 'comp-glove-uno', fromPinId: 'd12', toComponentId: 'comp-nrf-glove', toPinId: 'miso', color: '#eab308' },
        { id: 'wire-car-1', fromComponentId: 'comp-car-uno', fromPinId: '3v3', toComponentId: 'comp-nrf-car', toPinId: 'vcc', color: '#ef4444' },
        { id: 'wire-car-2', fromComponentId: 'comp-car-uno', fromPinId: 'gnd-top', toComponentId: 'comp-nrf-car', toPinId: 'gnd', color: '#0f172a' },
        { id: 'wire-car-3', fromComponentId: 'comp-car-uno', fromPinId: 'd7', toComponentId: 'comp-nrf-car', toPinId: 'ce', color: '#a855f7' },
        { id: 'wire-car-4', fromComponentId: 'comp-car-uno', fromPinId: 'd8', toComponentId: 'comp-nrf-car', toPinId: 'csn', color: '#a855f7' },
        { id: 'wire-car-5', fromComponentId: 'comp-car-uno', fromPinId: 'd13', toComponentId: 'comp-nrf-car', toPinId: 'sck', color: '#3b82f6' },
        { id: 'wire-car-6', fromComponentId: 'comp-car-uno', fromPinId: 'd11', toComponentId: 'comp-nrf-car', toPinId: 'mosi', color: '#22c55e' },
        { id: 'wire-car-7', fromComponentId: 'comp-car-uno', fromPinId: 'd12', toComponentId: 'comp-nrf-car', toPinId: 'miso', color: '#eab308' },
        { id: 'wire-car-8', fromComponentId: 'comp-car-uno', fromPinId: 'd5', toComponentId: 'comp-l298n-car', toPinId: 'ena', color: '#a855f7' },
        { id: 'wire-car-9', fromComponentId: 'comp-car-uno', fromPinId: 'd2', toComponentId: 'comp-l298n-car', toPinId: 'in1', color: '#3b82f6' },
        { id: 'wire-car-10', fromComponentId: 'comp-car-uno', fromPinId: 'd3', toComponentId: 'comp-l298n-car', toPinId: 'in2', color: '#3b82f6' },
        { id: 'wire-car-11', fromComponentId: 'comp-car-uno', fromPinId: 'd4', toComponentId: 'comp-l298n-car', toPinId: 'in3', color: '#22c55e' },
        { id: 'wire-car-12', fromComponentId: 'comp-car-uno', fromPinId: 'd9', toComponentId: 'comp-l298n-car', toPinId: 'in4', color: '#22c55e' },
        { id: 'wire-car-13', fromComponentId: 'comp-car-uno', fromPinId: 'd6', toComponentId: 'comp-l298n-car', toPinId: 'enb', color: '#a855f7' },
        { id: 'wire-car-14', fromComponentId: 'comp-battery-car', fromPinId: 'pos', toComponentId: 'comp-l298n-car', toPinId: 'vs', color: '#ef4444' },
        { id: 'wire-car-15', fromComponentId: 'comp-battery-car', fromPinId: 'neg', toComponentId: 'comp-l298n-car', toPinId: 'gnd', color: '#0f172a' },
        { id: 'wire-car-16', fromComponentId: 'comp-l298n-car', fromPinId: 'gnd', toComponentId: 'comp-car-uno', toPinId: 'gnd-1', color: '#0f172a' },
        { id: 'wire-car-17', fromComponentId: 'comp-car-uno', fromPinId: '5v', toComponentId: 'comp-l298n-car', toPinId: 'vcc5', color: '#ef4444' },
        { id: 'wire-car-18', fromComponentId: 'comp-l298n-car', fromPinId: 'out1', toComponentId: 'comp-motor-left', toPinId: 'pos', color: '#f97316' },
        { id: 'wire-car-19', fromComponentId: 'comp-l298n-car', fromPinId: 'out2', toComponentId: 'comp-motor-left', toPinId: 'neg', color: '#0f172a' },
        { id: 'wire-car-20', fromComponentId: 'comp-l298n-car', fromPinId: 'out3', toComponentId: 'comp-motor-right', toPinId: 'pos', color: '#f97316' },
        { id: 'wire-car-21', fromComponentId: 'comp-l298n-car', fromPinId: 'out4', toComponentId: 'comp-motor-right', toPinId: 'neg', color: '#0f172a' }
      ]
    }
  }
];
