import { AdminComponentDefinition } from '../types/adminComponent';

export const GY87_SENSOR_SVG_DATA_URL = `data:image/svg+xml;utf8,${encodeURIComponent(`
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 180 140" width="180" height="140">
  <rect x="10" y="10" width="160" height="120" rx="8" fill="#4c1d95" stroke="#6d28d9" stroke-width="2"/>
  <rect x="25" y="25" width="30" height="30" rx="3" fill="#0f172a" stroke="#a78bfa" stroke-width="1"/>
  <text x="40" y="44" font-family="monospace" font-size="7" fill="#c4b5fd" text-anchor="middle">MPU6050</text>
  <rect x="75" y="25" width="30" height="30" rx="3" fill="#0f172a" stroke="#a78bfa" stroke-width="1"/>
  <text x="90" y="44" font-family="monospace" font-size="7" fill="#c4b5fd" text-anchor="middle">HMC5883</text>
  <rect x="125" y="25" width="30" height="30" rx="3" fill="#0f172a" stroke="#a78bfa" stroke-width="1"/>
  <text x="140" y="44" font-family="monospace" font-size="7" fill="#c4b5fd" text-anchor="middle">BMP180</text>
  <text x="90" y="80" font-family="sans-serif" font-weight="bold" font-size="11" fill="#ffffff" text-anchor="middle">GY-87 10-DOF IMU</text>
  <text x="90" y="94" font-family="monospace" font-size="7.5" fill="#d8b4fe" text-anchor="middle">Accel + Gyro + Mag + Baro + Temp</text>
  <rect x="20" y="120" width="140" height="8" rx="2" fill="#0f172a"/>
</svg>
`)}`;

/**
 * Transparent SVG Electronics Assets encoded as Data URLs
 * for immediate use and testing by administrators.
 */

// 1. DHT11 Digital Temperature & Humidity Sensor
export const DHT11_SVG_DATA_URL = `data:image/svg+xml;utf8,${encodeURIComponent(`
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 200" width="160" height="200">
  <defs>
    <linearGradient id="dht-body" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#3b82f6"/>
      <stop offset="100%" stop-color="#1d4ed8"/>
    </linearGradient>
    <linearGradient id="pin-gold" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0%" stop-color="#fbbf24"/>
      <stop offset="50%" stop-color="#fef08a"/>
      <stop offset="100%" stop-color="#d97706"/>
    </linearGradient>
    <filter id="shadow" x="-10%" y="-10%" width="120%" height="120%">
      <feDropShadow dx="0" dy="4" stdDeviation="4" flood-color="#000" flood-opacity="0.35"/>
    </filter>
  </defs>

  <!-- Blue Plastic Gridded Enclosure -->
  <rect x="18" y="16" width="124" height="136" rx="8" fill="url(#dht-body)" stroke="#1e40af" stroke-width="2.5" filter="url(#shadow)"/>
  
  <!-- Ventilation Grids (Louver Vents) -->
  <g fill="#172554" opacity="0.75">
    <rect x="28" y="32" width="22" height="6" rx="2"/>
    <rect x="56" y="32" width="22" height="6" rx="2"/>
    <rect x="84" y="32" width="22" height="6" rx="2"/>
    <rect x="112" y="32" width="20" height="6" rx="2"/>

    <rect x="28" y="46" width="22" height="6" rx="2"/>
    <rect x="56" y="46" width="22" height="6" rx="2"/>
    <rect x="84" y="46" width="22" height="6" rx="2"/>
    <rect x="112" y="46" width="20" height="6" rx="2"/>

    <rect x="28" y="60" width="22" height="6" rx="2"/>
    <rect x="56" y="60" width="22" height="6" rx="2"/>
    <rect x="84" y="60" width="22" height="6" rx="2"/>
    <rect x="112" y="60" width="20" height="6" rx="2"/>

    <rect x="28" y="74" width="22" height="6" rx="2"/>
    <rect x="56" y="74" width="22" height="6" rx="2"/>
    <rect x="84" y="74" width="22" height="6" rx="2"/>
    <rect x="112" y="74" width="20" height="6" rx="2"/>
  </g>

  <!-- Sensor Label Plate -->
  <rect x="30" y="98" width="100" height="38" rx="4" fill="#ffffff" stroke="#93c5fd" stroke-width="1.5"/>
  <text x="80" y="116" font-family="system-ui, sans-serif" font-weight="900" font-size="14" fill="#1e3a8a" text-anchor="middle" letter-spacing="1">DHT11</text>
  <text x="80" y="128" font-family="system-ui, sans-serif" font-weight="600" font-size="7.5" fill="#64748b" text-anchor="middle">HUMIDITY &amp; TEMP</text>

  <!-- 3 Header Terminal Pins at Bottom -->
  <!-- Pin 1: VCC -->
  <rect x="38" y="152" width="8" height="36" rx="2" fill="url(#pin-gold)" stroke="#b45309" stroke-width="1"/>
  <text x="42" y="196" font-family="monospace" font-weight="bold" font-size="8" fill="#ef4444" text-anchor="middle">VCC</text>

  <!-- Pin 2: DATA -->
  <rect x="76" y="152" width="8" height="36" rx="2" fill="url(#pin-gold)" stroke="#b45309" stroke-width="1"/>
  <text x="80" y="196" font-family="monospace" font-weight="bold" font-size="8" fill="#38bdf8" text-anchor="middle">DAT</text>

  <!-- Pin 3: GND -->
  <rect x="114" y="152" width="8" height="36" rx="2" fill="url(#pin-gold)" stroke="#b45309" stroke-width="1"/>
  <text x="118" y="196" font-family="monospace" font-weight="bold" font-size="8" fill="#94a3b8" text-anchor="middle">GND</text>
</svg>
`)}`;

// 2. SSD1306 0.96" OLED I2C Display
export const OLED_SSD1306_SVG_DATA_URL = `data:image/svg+xml;utf8,${encodeURIComponent(`
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 180 150" width="180" height="150">
  <defs>
    <linearGradient id="oled-pcb" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#1e1b4b"/>
      <stop offset="100%" stop-color="#0f172a"/>
    </linearGradient>
    <linearGradient id="oled-glass" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#020617"/>
      <stop offset="100%" stop-color="#0a0a0a"/>
    </linearGradient>
    <filter id="oled-glow" x="-20%" y="-20%" width="140%" height="140%">
      <feGaussianBlur stdDeviation="2" result="blur"/>
      <feComposite in="SourceGraphic" in2="blur" operator="over"/>
    </filter>
  </defs>

  <!-- Main PCB Board -->
  <rect x="10" y="24" width="160" height="116" rx="8" fill="url(#oled-pcb)" stroke="#312e81" stroke-width="2"/>
  
  <!-- Mounting Holes -->
  <circle cx="20" cy="34" r="3.5" fill="#020617" stroke="#e2e8f0" stroke-width="1"/>
  <circle cx="160" cy="34" r="3.5" fill="#020617" stroke="#e2e8f0" stroke-width="1"/>
  <circle cx="20" cy="130" r="3.5" fill="#020617" stroke="#e2e8f0" stroke-width="1"/>
  <circle cx="160" cy="130" r="3.5" fill="#020617" stroke="#e2e8f0" stroke-width="1"/>

  <!-- Top 4 Header Pins -->
  <!-- Pin 1: GND -->
  <rect x="42" y="6" width="7" height="20" rx="1.5" fill="#facc15" stroke="#ca8a04" stroke-width="1"/>
  <text x="45.5" y="4" font-family="monospace" font-weight="bold" font-size="7" fill="#cbd5e1" text-anchor="middle">GND</text>

  <!-- Pin 2: VCC -->
  <rect x="68" y="6" width="7" height="20" rx="1.5" fill="#facc15" stroke="#ca8a04" stroke-width="1"/>
  <text x="71.5" y="4" font-family="monospace" font-weight="bold" font-size="7" fill="#ef4444" text-anchor="middle">VCC</text>

  <!-- Pin 3: SCL -->
  <rect x="94" y="6" width="7" height="20" rx="1.5" fill="#facc15" stroke="#ca8a04" stroke-width="1"/>
  <text x="97.5" y="4" font-family="monospace" font-weight="bold" font-size="7" fill="#eab308" text-anchor="middle">SCL</text>

  <!-- Pin 4: SDA -->
  <rect x="120" y="6" width="7" height="20" rx="1.5" fill="#facc15" stroke="#ca8a04" stroke-width="1"/>
  <text x="123.5" y="4" font-family="monospace" font-weight="bold" font-size="7" fill="#a855f7" text-anchor="middle">SDA</text>

  <!-- Glass OLED Panel -->
  <rect x="25" y="46" width="130" height="78" rx="4" fill="url(#oled-glass)" stroke="#38bdf8" stroke-width="1.5"/>
  <rect x="30" y="52" width="120" height="66" rx="2" fill="#020617"/>

  <!-- Pixel Graphics on Screen (Active Display Simulation) -->
  <g filter="url(#oled-glow)">
    <text x="90" y="70" font-family="monospace" font-weight="bold" font-size="9" fill="#38bdf8" text-anchor="middle">0.96" I2C OLED</text>
    <text x="90" y="86" font-family="monospace" font-size="8" fill="#38bdf8" text-anchor="middle">128 x 64 PIXELS</text>
    <line x1="38" y1="94" x2="142" y2="94" stroke="#0284c7" stroke-width="1"/>
    <text x="90" y="107" font-family="monospace" font-weight="bold" font-size="8" fill="#a855f7" text-anchor="middle">ADDR: 0x3C [ACK]</text>
  </g>
</svg>
`)}`;

// 3. HC-SR501 PIR Motion Sensor
export const PIR_SENSOR_SVG_DATA_URL = `data:image/svg+xml;utf8,${encodeURIComponent(`
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 170" width="160" height="170">
  <defs>
    <radialGradient id="fresnel-dome" cx="45%" cy="40%" r="55%">
      <stop offset="0%" stop-color="#ffffff"/>
      <stop offset="70%" stop-color="#e2e8f0"/>
      <stop offset="100%" stop-color="#94a3b8"/>
    </radialGradient>
  </defs>

  <!-- Green PCB -->
  <rect x="15" y="15" width="130" height="110" rx="8" fill="#15803d" stroke="#166534" stroke-width="2"/>

  <!-- Adjustment Trimpots (Sensitivity & Time Delay) -->
  <rect x="25" y="25" width="14" height="14" rx="2" fill="#ea580c"/>
  <circle cx="32" cy="32" r="4" fill="#cbd5e1"/>
  <line x1="30" y1="32" x2="34" y2="32" stroke="#0f172a" stroke-width="1.5"/>

  <rect x="121" y="25" width="14" height="14" rx="2" fill="#ea580c"/>
  <circle cx="128" cy="32" r="4" fill="#cbd5e1"/>
  <line x1="126" y1="32" x2="130" y2="32" stroke="#0f172a" stroke-width="1.5"/>

  <!-- Faceted Fresnel Dome Lens -->
  <circle cx="80" cy="70" r="38" fill="url(#fresnel-dome)" stroke="#cbd5e1" stroke-width="2"/>
  <!-- Facet Rings -->
  <circle cx="80" cy="70" r="28" fill="none" stroke="#94a3b8" stroke-dasharray="3 3"/>
  <circle cx="80" cy="70" r="18" fill="none" stroke="#94a3b8" stroke-dasharray="2 2"/>
  <circle cx="80" cy="70" r="8" fill="#f8fafc" stroke="#64748b"/>

  <!-- Label -->
  <text x="80" y="120" font-family="system-ui, sans-serif" font-weight="bold" font-size="8" fill="#f8fafc" text-anchor="middle">HC-SR501 PIR</text>

  <!-- 3 Header Terminal Pins at Bottom -->
  <!-- Pin 1: VCC -->
  <rect x="36" y="125" width="7" height="28" rx="1.5" fill="#facc15" stroke="#b45309" stroke-width="1"/>
  <text x="39.5" y="162" font-family="monospace" font-weight="bold" font-size="7.5" fill="#ef4444" text-anchor="middle">VCC</text>

  <!-- Pin 2: OUT -->
  <rect x="76.5" y="125" width="7" height="28" rx="1.5" fill="#facc15" stroke="#b45309" stroke-width="1"/>
  <text x="80" y="162" font-family="monospace" font-weight="bold" font-size="7.5" fill="#38bdf8" text-anchor="middle">OUT</text>

  <!-- Pin 3: GND -->
  <rect x="117" y="125" width="7" height="28" rx="1.5" fill="#facc15" stroke="#b45309" stroke-width="1"/>
  <text x="120.5" y="162" font-family="monospace" font-weight="bold" font-size="7.5" fill="#94a3b8" text-anchor="middle">GND</text>
</svg>
`)}`;

// 4. SG90 Micro Servo Motor
export const SG90_SERVO_SVG_DATA_URL = `data:image/svg+xml;utf8,${encodeURIComponent(`
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 170 160" width="170" height="160">
  <defs>
    <linearGradient id="servo-blue" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#0284c7"/>
      <stop offset="100%" stop-color="#0369a1"/>
    </linearGradient>
  </defs>

  <!-- Blue Servo Case Body -->
  <rect x="35" y="38" width="100" height="74" rx="6" fill="url(#servo-blue)" stroke="#075985" stroke-width="2"/>
  <rect x="20" y="60" width="130" height="16" rx="3" fill="#0369a1" stroke="#075985" stroke-width="1.5"/>

  <!-- Mounting Screw Holes -->
  <circle cx="27" cy="68" r="3.5" fill="#0f172a" stroke="#38bdf8" stroke-width="1"/>
  <circle cx="143" cy="68" r="3.5" fill="#0f172a" stroke="#38bdf8" stroke-width="1"/>

  <!-- Gear Shaft Cylinder & White Horn -->
  <circle cx="65" cy="40" r="18" fill="#f8fafc" stroke="#cbd5e1" stroke-width="2"/>
  <circle cx="65" cy="40" r="7" fill="#64748b"/>
  <!-- Arm -->
  <path d="M 65 33 L 130 18 C 135 17, 138 23, 133 27 L 65 47 Z" fill="#ffffff" stroke="#cbd5e1" stroke-width="1.5"/>
  <circle cx="120" cy="23" r="2.5" fill="#64748b"/>
  <circle cx="100" cy="28" r="2.5" fill="#64748b"/>

  <!-- Label on Servo -->
  <text x="85" y="98" font-family="system-ui, sans-serif" font-weight="900" font-size="11" fill="#ffffff" text-anchor="middle">SG90 9g</text>

  <!-- 3 Ribbon Terminals at Bottom -->
  <!-- Pin 1: GND (Brown) -->
  <rect x="52" y="112" width="7" height="26" rx="1.5" fill="#78350f" stroke="#451a03" stroke-width="1"/>
  <text x="55.5" y="148" font-family="monospace" font-weight="bold" font-size="7" fill="#a16207" text-anchor="middle">GND</text>

  <!-- Pin 2: VCC (Red) -->
  <rect x="81.5" y="112" width="7" height="26" rx="1.5" fill="#dc2626" stroke="#991b1b" stroke-width="1"/>
  <text x="85" y="148" font-family="monospace" font-weight="bold" font-size="7" fill="#ef4444" text-anchor="middle">5V</text>

  <!-- Pin 3: PWM (Orange) -->
  <rect x="111" y="112" width="7" height="26" rx="1.5" fill="#f97316" stroke="#c2410c" stroke-width="1"/>
  <text x="114.5" y="148" font-family="monospace" font-weight="bold" font-size="7" fill="#f97316" text-anchor="middle">PWM</text>
</svg>
`)}`;

// 5. MQ-2 Flammable Gas Sensor
export const MQ2_SENSOR_SVG_DATA_URL = `data:image/svg+xml;utf8,${encodeURIComponent(`
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 170 170" width="170" height="170">
  <defs>
    <radialGradient id="mesh-metal" cx="50%" cy="50%" r="50%">
      <stop offset="0%" stop-color="#f1f5f9"/>
      <stop offset="70%" stop-color="#cbd5e1"/>
      <stop offset="100%" stop-color="#64748b"/>
    </radialGradient>
  </defs>

  <!-- Blue PCB Breakout -->
  <rect x="20" y="20" width="130" height="110" rx="8" fill="#1e3a8a" stroke="#172554" stroke-width="2"/>
  <circle cx="28" cy="28" r="3.5" fill="#0f172a" stroke="#38bdf8"/>
  <circle cx="142" cy="28" r="3.5" fill="#0f172a" stroke="#38bdf8"/>

  <!-- Metal Cylindrical Sensor Mesh Cap -->
  <circle cx="85" cy="65" r="34" fill="url(#mesh-metal)" stroke="#475569" stroke-width="2.5"/>
  <circle cx="85" cy="65" r="26" fill="none" stroke="#94a3b8" stroke-dasharray="2 2"/>
  <circle cx="85" cy="65" r="16" fill="none" stroke="#94a3b8" stroke-dasharray="2 2"/>
  <text x="85" y="70" font-family="system-ui, sans-serif" font-weight="bold" font-size="11" fill="#1e293b" text-anchor="middle">MQ-2</text>

  <!-- 4 Pins at Bottom -->
  <!-- Pin 1: VCC -->
  <rect x="36" y="130" width="7" height="24" rx="1.5" fill="#facc15" stroke="#b45309"/>
  <text x="39.5" y="163" font-family="monospace" font-weight="bold" font-size="7" fill="#ef4444" text-anchor="middle">VCC</text>

  <!-- Pin 2: GND -->
  <rect x="65" y="130" width="7" height="24" rx="1.5" fill="#facc15" stroke="#b45309"/>
  <text x="68.5" y="163" font-family="monospace" font-weight="bold" font-size="7" fill="#94a3b8" text-anchor="middle">GND</text>

  <!-- Pin 3: D0 -->
  <rect x="94" y="130" width="7" height="24" rx="1.5" fill="#facc15" stroke="#b45309"/>
  <text x="97.5" y="163" font-family="monospace" font-weight="bold" font-size="7" fill="#38bdf8" text-anchor="middle">D0</text>

  <!-- Pin 4: A0 -->
  <rect x="123" y="130" width="7" height="24" rx="1.5" fill="#facc15" stroke="#b45309"/>
  <text x="126.5" y="163" font-family="monospace" font-weight="bold" font-size="7" fill="#22c55e" text-anchor="middle">A0</text>
</svg>
`)}`;

/**
 * Pre-seeded sample components in the modular JSON schema format
 */
export const SAMPLE_PRESET_COMPONENTS: AdminComponentDefinition[] = [
  {
    id: 'admin-dht11-sensor',
    name: 'DHT11 Humidity & Temp Sensor',
    category: 'sensors',
    imageUrl: DHT11_SVG_DATA_URL,
    description: 'Calibrated digital temperature and humidity module with single-bus OneWire protocol.',
    width: 140,
    height: 175,
    behavior: {
      type: 'input',
      signal: 'digital',
      protocols: ['OneWire', 'None/Standard'],
      operatingVoltage: '3.3V-5V',
      nominalCurrentMa: 15,
      maxVoltage: 5.5,
      dataRefreshRateMs: 500,
      codeSnippet: `// Reading DHT11 on Digital Pin
#include <DHT.h>
#define DHTPIN 2
#define DHTTYPE DHT11
DHT dht(DHTPIN, DHTTYPE);

void setup() {
  Serial.begin(9600);
  dht.begin();
}

void loop() {
  float h = dht.readHumidity();
  float t = dht.readTemperature();
  Serial.print("Humidity: "); Serial.print(h);
  Serial.print("% Temp: "); Serial.println(t);
  delay(1000);
}`,
      sensorControl: {
        enabled: true,
        widgetType: 'slider',
        label: 'Ambient Temperature & Humidity',
        description: 'Live continuous analog/digital data stream for temperature in degrees Celsius.',
        sliderConfig: {
          minValue: 0,
          maxValue: 50,
          defaultValue: 25,
          step: 0.5,
          unit: '°C'
        },
        signalMapping: {
          targetPinId: 'pin-data',
          signalFormat: 'calculated_digital',
          adcResolution: 1023,
          voltageScale: 5.0,
          codeFunctionName: 'dht.readTemperature()',
          variableBindingName: 'tempCelsius'
        }
      }
    },
    pins: [
      {
        id: 'pin-vcc',
        name: 'VCC',
        label: 'VCC (+5V)',
        type: 'power',
        x_percent: 26.2,
        y_percent: 88.0,
        voltageRating: '3.3V-5V',
        description: 'Power supply input (+3.3V to +5V)'
      },
      {
        id: 'pin-data',
        name: 'DAT',
        label: 'DATA',
        type: 'digital_out',
        x_percent: 50.0,
        y_percent: 88.0,
        protocolRole: 'OneWire Signal',
        description: 'Single-bus serial digital data stream'
      },
      {
        id: 'pin-gnd',
        name: 'GND',
        label: 'GND (0V)',
        type: 'ground',
        x_percent: 73.8,
        y_percent: 88.0,
        description: 'Ground connection (0V)'
      }
    ],
    createdAt: '2026-10-10T12:00:00Z',
    updatedAt: '2026-10-10T12:00:00Z',
    isBuiltinTemplate: true
  },
  {
    id: 'admin-ssd1306-oled',
    name: 'SSD1306 0.96" OLED I2C Display',
    category: 'output',
    imageUrl: OLED_SSD1306_SVG_DATA_URL,
    description: '128x64 monochrome graphic display screen communicating over 2-wire I2C bus at address 0x3C.',
    width: 170,
    height: 140,
    behavior: {
      type: 'output',
      signal: 'digital',
      protocols: ['I2C'],
      operatingVoltage: '3.3V-5V',
      nominalCurrentMa: 25,
      maxVoltage: 5.5,
      dataRefreshRateMs: 100,
      codeSnippet: `// Driving SSD1306 OLED via I2C (SDA/SCL)
#include <Wire.h>
#include <Adafruit_SSD1306.h>

Adafruit_SSD1306 display(128, 64, &Wire, -1);

void setup() {
  Wire.begin();
  display.begin(SSD1306_SWITCHCAPVCC, 0x3C);
  display.clearDisplay();
  display.setTextSize(1);
  display.setTextColor(WHITE);
  display.setCursor(0, 10);
  display.println("STEAM LAB 2026");
  display.display();
}`
    },
    pins: [
      {
        id: 'pin-gnd',
        name: 'GND',
        label: 'GND',
        type: 'ground',
        x_percent: 25.3,
        y_percent: 10.5,
        description: 'Common ground (0V)'
      },
      {
        id: 'pin-vcc',
        name: 'VCC',
        label: 'VCC',
        type: 'power',
        x_percent: 42.1,
        y_percent: 10.5,
        voltageRating: '3.3V-5V',
        description: 'Power supply (+3.3V / +5V)'
      },
      {
        id: 'pin-scl',
        name: 'SCL',
        label: 'SCL (Clock)',
        type: 'communication',
        protocolRole: 'I2C SCL (A5)',
        x_percent: 57.4,
        y_percent: 10.5,
        description: 'I2C Serial Clock (Connects to Arduino A5 / ESP32 GPIO 22)'
      },
      {
        id: 'pin-sda',
        name: 'SDA',
        label: 'SDA (Data)',
        type: 'communication',
        protocolRole: 'I2C SDA (A4)',
        x_percent: 72.6,
        y_percent: 10.5,
        description: 'I2C Serial Data (Connects to Arduino A4 / ESP32 GPIO 21)'
      }
    ],
    createdAt: '2026-10-10T12:00:00Z',
    updatedAt: '2026-10-10T12:00:00Z',
    isBuiltinTemplate: true
  },
  {
    id: 'admin-hc-sr501-pir',
    name: 'HC-SR501 PIR Motion Sensor',
    category: 'sensors',
    imageUrl: PIR_SENSOR_SVG_DATA_URL,
    description: 'Pyroelectric infrared motion detector module providing active HIGH digital output on human motion detection.',
    width: 150,
    height: 160,
    behavior: {
      type: 'input',
      signal: 'digital',
      protocols: ['None/Standard'],
      operatingVoltage: '5V',
      nominalCurrentMa: 10,
      maxVoltage: 12.0,
      codeSnippet: `int pirPin = 7;
void setup() {
  pinMode(pirPin, INPUT);
  Serial.begin(9600);
}
void loop() {
  int motion = digitalRead(pirPin);
  if (motion == HIGH) {
    Serial.println("MOTION DETECTED!");
  }
  delay(200);
}`,
      sensorControl: {
        enabled: true,
        widgetType: 'toggle',
        label: 'Human Motion Trigger (PIR)',
        description: 'Binary state sensor switching digital pin between LOW (0V) and HIGH (3.3V/5V) when motion is sensed.',
        toggleConfig: {
          activeState: 'HIGH',
          highLabel: 'Motion Detected (HIGH)',
          lowLabel: 'No Motion / Idle (LOW)',
          defaultState: false
        },
        signalMapping: {
          targetPinId: 'pin-out',
          signalFormat: 'signal_state',
          adcResolution: 1023,
          voltageScale: 5.0,
          codeFunctionName: 'digitalRead(pirPin)',
          variableBindingName: 'pir_motion'
        }
      }
    },
    pins: [
      {
        id: 'pin-vcc',
        name: 'VCC',
        label: 'VCC (5V)',
        type: 'power',
        x_percent: 24.7,
        y_percent: 86.5,
        voltageRating: '5V-12V',
        description: 'DC Power Supply (5V to 12V)'
      },
      {
        id: 'pin-out',
        name: 'OUT',
        label: 'OUT (3.3V TTL)',
        type: 'digital_out',
        x_percent: 50.0,
        y_percent: 86.5,
        description: 'Digital Output (HIGH 3.3V when motion detected, LOW 0V idle)'
      },
      {
        id: 'pin-gnd',
        name: 'GND',
        label: 'GND',
        type: 'ground',
        x_percent: 75.3,
        y_percent: 86.5,
        description: 'Ground connection (0V)'
      }
    ],
    createdAt: '2026-10-10T12:00:00Z',
    updatedAt: '2026-10-10T12:00:00Z',
    isBuiltinTemplate: true
  },
  {
    id: 'admin-mq2-gas',
    name: 'MQ-2 Combustible Gas & Smoke Sensor',
    category: 'sensors',
    imageUrl: MQ2_SENSOR_SVG_DATA_URL,
    description: 'Electrochemical sensor for detecting LPG, Smoke, Alcohol, Propane, Hydrogen, Methane, and Carbon Monoxide.',
    width: 155,
    height: 165,
    behavior: {
      type: 'input',
      signal: 'analog',
      protocols: ['Analog/ADC', 'None/Standard'],
      operatingVoltage: '5V',
      nominalCurrentMa: 150,
      maxVoltage: 6.0,
      codeSnippet: `int gasPin = A0;
void setup() {
  Serial.begin(9600);
}
void loop() {
  int gasVal = analogRead(gasPin);
  Serial.print("Gas Concentration: ");
  Serial.println(gasVal);
  delay(500);
}`,
      sensorControl: {
        enabled: true,
        widgetType: 'dropdown',
        label: 'Gas & Smoke Concentration',
        description: 'Discrete multi-state selection simulating different environmental air conditions with mapped voltage & ADC.',
        dropdownConfig: {
          options: [
            { id: 'clean', label: 'Clean Air (35 ppm)', value: 35, outputVoltage: 0.6, digitalState: 'LOW' },
            { id: 'alcohol', label: 'Alcohol Vapor (180 ppm)', value: 180, outputVoltage: 1.8, digitalState: 'LOW' },
            { id: 'smoke', label: 'Medium Smoke (450 ppm)', value: 450, outputVoltage: 3.2, digitalState: 'HIGH' },
            { id: 'lpg_critical', label: 'LPG Gas Leak (950 ppm - Critical)', value: 950, outputVoltage: 4.8, digitalState: 'HIGH' }
          ],
          defaultOptionId: 'clean'
        },
        signalMapping: {
          targetPinId: 'pin-a0',
          signalFormat: 'raw_analog',
          adcResolution: 1023,
          voltageScale: 5.0,
          codeFunctionName: 'analogRead(gasPin)',
          variableBindingName: 'gas_ppm'
        }
      }
    },
    pins: [
      {
        id: 'pin-vcc',
        name: 'VCC',
        label: 'VCC (5V)',
        type: 'power',
        x_percent: 22.5,
        y_percent: 88.0,
        voltageRating: '5V',
        description: 'Power +5V (Internal heater)'
      },
      {
        id: 'pin-gnd',
        name: 'GND',
        label: 'GND',
        type: 'ground',
        x_percent: 42.8,
        y_percent: 88.0,
        description: 'Common Ground (0V)'
      },
      {
        id: 'pin-d0',
        name: 'D0',
        label: 'D0 (Digital)',
        type: 'digital_out',
        x_percent: 61.2,
        y_percent: 88.0,
        description: 'Digital Threshold Comparator Out'
      },
      {
        id: 'pin-a0',
        name: 'A0',
        label: 'A0 (Analog)',
        type: 'analog_in',
        x_percent: 79.5,
        y_percent: 88.0,
        description: 'Analog Voltage Out (0-5V)'
      }
    ],
    createdAt: '2026-10-10T12:00:00Z',
    updatedAt: '2026-10-10T12:00:00Z',
    isBuiltinTemplate: true
  },
  {
    id: 'admin-sg90-servo',
    name: 'SG90 Micro Servo 9g',
    category: 'output',
    imageUrl: SG90_SERVO_SVG_DATA_URL,
    description: 'High-torque miniature positional servo motor controlled via 50Hz PWM pulse width modulation (1ms - 2ms).',
    width: 160,
    height: 150,
    behavior: {
      type: 'output',
      signal: 'analog',
      protocols: ['PWM'],
      operatingVoltage: '5V',
      nominalCurrentMa: 150,
      maxVoltage: 6.0,
      codeSnippet: `#include <Servo.h>
Servo myServo;
void setup() {
  myServo.attach(9); // PWM pin 9
}
void loop() {
  myServo.write(0);
  delay(1000);
  myServo.write(90);
  delay(1000);
  myServo.write(180);
  delay(1000);
}`
    },
    pins: [
      {
        id: 'pin-gnd',
        name: 'GND',
        label: 'GND (Brown)',
        type: 'ground',
        x_percent: 32.6,
        y_percent: 82.0,
        description: 'Ground return (Brown wire)'
      },
      {
        id: 'pin-vcc',
        name: '5V',
        label: 'VCC (Red 5V)',
        type: 'power',
        x_percent: 50.0,
        y_percent: 82.0,
        voltageRating: '4.8V-6V',
        description: 'Positive supply voltage (Red wire)'
      },
      {
        id: 'pin-pwm',
        name: 'PWM',
        label: 'PWM (Orange)',
        type: 'digital_in',
        protocolRole: 'PWM Signal (D9)',
        x_percent: 67.4,
        y_percent: 82.0,
        description: 'PWM Control Signal (Orange wire, 50Hz)'
      }
    ],
    createdAt: '2026-10-10T12:00:00Z',
    updatedAt: '2026-10-10T12:00:00Z',
    isBuiltinTemplate: true
  },
  {
    id: 'admin-gy87-imu',
    name: 'GY-87 10-DOF Multi-Output IMU & Barometer Module',
    category: 'sensors',
    imageUrl: GY87_SENSOR_SVG_DATA_URL,
    description: 'Industrial 10-DOF sensor combining MPU6050 (3-axis Accel & Gyro), HMC5883L (Magnetometer), and BMP180 (Barometric Pressure & Temperature) over I2C bus.',
    width: 170,
    height: 135,
    behavior: {
      type: 'input',
      signal: 'digital',
      protocols: ['I2C', 'SPI'],
      operatingVoltage: '5V',
      nominalCurrentMa: 25,
      maxVoltage: 6.0,
      dataBusProtocol: 'I2C',
      multiOutputMappers: [
        { id: 'accel', functionName: 'getDataFromGY87_Acceleration', label: 'Acceleration (X/Y/Z)', unit: 'm/s²', defaultValue: 9.81, minValue: -20, maxValue: 20, step: 0.1 },
        { id: 'gyro', functionName: 'getDataFromGY87_Gyro', label: 'Gyroscope (Rotation)', unit: '°/s', defaultValue: 0, minValue: -250, maxValue: 250, step: 1 },
        { id: 'temp', functionName: 'getDataFromGY87_Temperature', label: 'Temperature', unit: '°C', defaultValue: 25.0, minValue: -40, maxValue: 85, step: 0.1 },
        { id: 'pressure', functionName: 'getDataFromGY87_Pressure', label: 'Barometric Pressure', unit: 'hPa', defaultValue: 1013.25, minValue: 300, maxValue: 1100, step: 0.5 },
        { id: 'mag', functionName: 'getDataFromGY87_Mag', label: 'Magnetometer (Compass)', unit: 'µT', defaultValue: 45.0, minValue: -100, maxValue: 100, step: 0.1 }
      ],
      codeSnippet: `// GY-87 10-DOF Sensor Driver Example
#include <Wire.h>

void setup() {
  Serial.begin(115200);
  Wire.begin();
  Serial.println("GY-87 Sensor Initialized on I2C bus (0x68 / 0x1E / 0x77)");
}

void loop() {
  float ax = getDataFromGY87_Acceleration();
  float gz = getDataFromGY87_Gyro();
  float temp = getDataFromGY87_Temperature();
  float pressure = getDataFromGY87_Pressure();
  float mag = getDataFromGY87_Mag();

  Serial.print("Accel: "); Serial.print(ax);
  Serial.print(" | Gyro: "); Serial.print(gz);
  Serial.print(" | Temp: "); Serial.print(temp);
  Serial.print(" C | Pressure: "); Serial.print(pressure);
  Serial.print(" hPa | Mag: "); Serial.println(mag);
  
  delay(1000);
}`,
      sensorControl: {
        enabled: true,
        widgetType: 'slider',
        label: 'GY-87 Simulation Factor (Motion / Temp)',
        description: 'Simulates multi-axis motion and environmental barometric changes.',
        sliderConfig: { minValue: -180, maxValue: 180, defaultValue: 45, unit: 'deg/s', step: 1 },
        signalMapping: {
          targetPinId: 'pin-sda',
          signalFormat: 'raw_analog',
          adcResolution: 1023,
          voltageScale: 5.0,
          codeFunctionName: 'getDataFromGY87_Acceleration',
          variableBindingName: 'gy87_accel'
        }
      }
    },
    pins: [
      { id: 'pin-vcc', name: 'VCC', label: 'VCC (5V)', type: 'power', x_percent: 25, y_percent: 92 },
      { id: 'pin-gnd', name: 'GND', label: 'GND', type: 'ground', x_percent: 45, y_percent: 92 },
      { id: 'pin-scl', name: 'SCL', label: 'SCL (A5)', type: 'communication', x_percent: 65, y_percent: 92 },
      { id: 'pin-sda', name: 'SDA', label: 'SDA (A4)', type: 'communication', x_percent: 85, y_percent: 92 }
    ],
    createdAt: '2026-10-10T12:00:00Z',
    updatedAt: '2026-10-10T12:00:00Z',
    isBuiltinTemplate: true
  }
];
