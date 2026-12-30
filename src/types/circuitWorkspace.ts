export type WorkspaceCategory = 'microcontrollers' | 'sensors' | 'output' | 'basic' | 'power' | 'wireless';

export interface ComponentPin {
  id: string;
  name: string;
  label: string;
  type: 'power' | 'gnd' | 'digital' | 'analog' | 'signal';
  // Pin position relative to component (0 to 1 normalized, or absolute px offset)
  x: number;
  y: number;
  description?: string;
}

export interface ComponentDefinition {
  id: string;
  name: string;
  category: WorkspaceCategory;
  description: string;
  width: number;
  height: number;
  pins: ComponentPin[];
  defaultProperties: Record<string, any>;
  previewImage?: string; // fallback SVG or data URL
  tags: string[];
}

export interface PlacedComponent {
  id: string;
  defId: string;
  name: string;
  category: WorkspaceCategory;
  x: number;
  y: number;
  rotation: number;
  mirrorX?: boolean;
  mirrorY?: boolean;
  customImageUrl?: string;
  properties: Record<string, any>;
}

export interface CircuitWire {
  id: string;
  fromComponentId: string;
  fromPinId: string;
  toComponentId: string;
  toPinId: string;
  color: string; // hex or tailwind color
  routingStyle?: 'curved' | 'orthogonal';
  waypoints?: { x: number; y: number }[];
}

export interface WireColorOption {
  name: string;
  hex: string;
  label: string;
  recommendedFor: string;
}

export const WIRE_COLOR_PRESETS: WireColorOption[] = [
  { name: 'Red', hex: '#ef4444', label: '5V / VCC (Power)', recommendedFor: 'Positive Supply (+5V/VCC)' },
  { name: 'Black', hex: '#0f172a', label: 'GND (Ground)', recommendedFor: 'Common Ground (GND)' },
  { name: 'Blue', hex: '#3b82f6', label: 'Signal / Logic', recommendedFor: 'Digital Data / Control Signals' },
  { name: 'Green', hex: '#22c55e', label: 'Analog / Sensor', recommendedFor: 'Analog Reads / Sensor Out' },
  { name: 'Yellow', hex: '#eab308', label: 'Clock / Trigger', recommendedFor: 'SCL / Trig / PWM' },
  { name: 'Orange', hex: '#f97316', label: 'Echo / PWM', recommendedFor: 'Echo / Serial TX' },
  { name: 'Purple', hex: '#a855f7', label: 'I2C / SPI', recommendedFor: 'SDA / MISO' },
  { name: 'White', hex: '#f8fafc', label: 'General Wire', recommendedFor: 'General Jumper Wire' }
];

export interface SimulationLog {
  id: string;
  timestamp: string;
  level: 'info' | 'read' | 'pin' | 'warn' | 'error';
  message: string;
}

export interface SimulationState {
  isRunning: boolean;
  isPaused: boolean;
  tick: number;
  sensorReadings: {
    distanceCm: number;
    tempCelsius: number;
    lightLux: number;
    buttonPressed: boolean;
    potentiometerVal: number;
    gasLevelPpm: number;
    soilMoisturePercent: number;
  };
  actuatorStates: {
    ledLit: boolean;
    servoAngle: number;
    motorSpeed: number;
    buzzerActive: boolean;
    buzzerFrequency?: number;
    buzzerDuty?: number;
    relayActive: boolean;
    lcdText: string;
    lcdLine1?: string;
    lcdLine2?: string;
  };
  logs: SimulationLog[];
  metrics: {
    gpuLoad: number;
    fps: number;
    clockSpeedMhz: number;
  };
  elementStates?: Record<string, {
    voltageDrop: number;
    currentAmps: number;
    powerWatts: number;
    isPowered: boolean;
    isBurnedOut: boolean;
    burnoutReason?: string;
    operatingRatio: number;
  }>;
  avometerReadouts?: Record<string, NonNullable<SimulationState['avometerReadout']>>;
  avometerReadout?: {
    mode: 'voltmeter' | 'ammeter' | 'ohmmeter';
    range: string;
    value: number;
    displayString: string;
    unit: string;
    isOverload: boolean;
    isReversedPolarity: boolean;
    probeStatus: {
      redConnected: boolean;
      blackConnected: boolean;
    };
  };
  isShortCircuit?: boolean;
  wireStates?: Record<string, {
    wireId: string;
    voltage: number;
    currentAmps: number;
    netId: number;
  }>;
  simWarnings?: string[];
  mcuPins?: Record<string, {
    pinNumber: number | string;
    mode: string;
    digitalValue: 0 | 1;
    analogValue: number;
    pwmValue: number;
  }>;
}
