import React, { useState, useEffect, useRef, useMemo } from 'react';
import { 
  Play, Pause, RotateCcw, Thermometer, Activity, Terminal, 
  Zap, CheckCircle2, Sliders, Cpu, Eye, ShieldCheck, 
  ArrowRight, Radio, Sparkles, ChevronDown, ChevronUp, AlertCircle,
  Volume2, VolumeX, Move, Sun, Droplets, Bell, RotateCw, 
  ToggleLeft, ToggleRight, CircleDot, Wind, Sprout, Monitor,
  Compass, Gauge, Target, Layers, Code, Smartphone, Grid,
  Keyboard, Settings2, Bluetooth, Palette, Flame, Waves, Music,
  Plus, X, Search, Trash2, PackagePlus, Boxes, Wrench, Check
} from 'lucide-react';
import { cn } from '../lib/utils';
import { CircuitResult } from '../constants';
import { UnifiedRuleConfig } from '../types/ruleEngine';
import {
  detectAllComponents,
  extractRulesFromArduinoCode,
  evaluateSynchronizedSimulation,
  appendSerialLog,
  SERIAL_LOG_CAP,
  SensorStateValues
} from '../lib/codeLogicSimulator';
import { motion, AnimatePresence } from 'motion/react';
import PinSelectorBadge from './PinSelectorBadge';
import HardwarePinCustomizerModal from './HardwarePinCustomizerModal';
import { HAL } from '../lib/HAL';

export interface UniversalHardwareSimulatorProps {
  intent?: string;
  aiResult?: CircuitResult | null;
  selectedComponentIds?: string[];
  ledColors?: string[];
  componentCounts?: Record<string, number>;
  ruleConfig?: UnifiedRuleConfig;
  onDeployNotice?: () => void;
  customPinOverrides?: Record<string, Record<string, string>>;
  onUpdatePinOverrides?: (newOverrides: Record<string, Record<string, string>>) => void;
  burnedCode?: string;
  lastBurnedTime?: string | null;
  onReburnCode?: () => void;
  /** Identity of the loaded template/project; changing it reloads bench + serial. */
  projectKey?: string;
}

interface SimulatedLed {
  id: string;
  name: string;
  color: 'Red' | 'Green' | 'Blue' | 'Yellow' | 'White' | 'Orange';
  pinName: string;
  pinNumber: number;
  minTemp: number;
  maxTemp: number;
  resistorValue: string;
  hexColor: string;
  glowColor: string;
  unlitColor: string;
}

export interface WorkbenchCatalogItem {
  id: string;
  name: string;
  category: 'sensor' | 'actuator' | 'module';
  icon: any;
  color: string;
  description: string;
  typicalPin: string;
}

// Complete Simulation Catalog available for students to pick and place
export const WORKSPACE_CATALOG: WorkbenchCatalogItem[] = [
  // Sensors
  { id: 'ds18b20', name: 'DS18B20 Temp Probe', category: 'sensor', icon: Thermometer, color: 'text-orange-400', description: 'Waterproof 1-Wire temperature sensor (-55°C to 125°C)', typicalPin: 'D2' },
  { id: 'dht11', name: 'DHT11 Temp & Humidity', category: 'sensor', icon: Thermometer, color: 'text-cyan-400', description: 'Digital ambient temperature & relative humidity sensor', typicalPin: 'D4' },
  { id: 'ultrasonic', name: 'HC-SR04 Sonar Distance', category: 'sensor', icon: Radio, color: 'text-cyan-400', description: 'Ultrasonic echo distance sensor (2-400 cm)', typicalPin: 'D9/D10' },
  { id: 'ldr', name: 'LDR Light Sensor', category: 'sensor', icon: Sun, color: 'text-amber-400', description: 'Photoresistor ambient light level sensor (0-1023 ADC)', typicalPin: 'A0' },
  { id: 'push-button', name: 'Push Button Switch', category: 'sensor', icon: CircleDot, color: 'text-blue-400', description: 'Momentary tactile switch with pull-up/pull-down', typicalPin: 'D2' },
  { id: 'pir-sensor', name: 'PIR Motion Sensor', category: 'sensor', icon: Move, color: 'text-purple-400', description: 'Passive infrared human motion detector', typicalPin: 'D7' },
  { id: 'soil-moisture', name: 'Soil Moisture Sensor', category: 'sensor', icon: Sprout, color: 'text-emerald-400', description: 'Volumetric soil moisture conductivity sensor', typicalPin: 'A1' },
  { id: 'gas-sensor', name: 'MQ-2 Gas / Smoke', category: 'sensor', icon: Flame, color: 'text-orange-400', description: 'Gas, smoke, LPG and air quality detector (PPM)', typicalPin: 'A2' },
  { id: 'water-level', name: 'Water Depth Level', category: 'sensor', icon: Droplets, color: 'text-blue-400', description: 'Liquid depth and immersion sensor (0-100%)', typicalPin: 'A3' },
  { id: 'potentiometer', name: 'Potentiometer Knob', category: 'sensor', icon: Gauge, color: 'text-emerald-400', description: '10kΩ rotary analog potentiometer (0-1023 ADC)', typicalPin: 'A0' },
  { id: 'joystick', name: '2-Axis Joystick', category: 'sensor', icon: Target, color: 'text-purple-400', description: 'Thumbstick with dual analog X/Y and push button', typicalPin: 'A0, A1, D2' },
  { id: 'ir-sensor', name: 'IR Proximity Sensor', category: 'sensor', icon: Eye, color: 'text-red-400', description: 'Infrared reflective obstacle detector', typicalPin: 'D2' },
  { id: 'color-sensor', name: 'TCS3200 Color Sensor', category: 'sensor', icon: Palette, color: 'text-pink-400', description: 'RGB color recognition sensor with photodiode matrix', typicalPin: 'D4' },
  { id: 'mpu6050', name: 'MPU6050 Gyro / Accel', category: 'sensor', icon: Compass, color: 'text-cyan-400', description: '6-axis motion tracking sensor with pitch & roll tilt', typicalPin: 'A4/A5' },
  { id: 'rotary-encoder', name: 'Rotary Encoder', category: 'sensor', icon: Settings2, color: 'text-emerald-400', description: 'Incremental knob with CW/CCW stepping and push switch', typicalPin: 'D2, D3, D4' },
  { id: 'keypad', name: '4x4 Matrix Keypad', category: 'sensor', icon: Keyboard, color: 'text-blue-400', description: '16-key matrix keypad for PIN or code entry', typicalPin: 'D2-D9' },
  { id: 'hc-05', name: 'HC-05 Bluetooth Serial', category: 'module', icon: Bluetooth, color: 'text-blue-400', description: 'Wireless serial communication receiver / transceiver', typicalPin: 'D0/D1' },

  // Actuators
  { id: 'led', name: 'Multi-Color LEDs', category: 'actuator', icon: Zap, color: 'text-yellow-400', description: 'Visual light emitting diodes with series 220Ω resistors', typicalPin: 'D11, D12, D13' },
  { id: 'servo-motor', name: 'SG90 Servo Motor', category: 'actuator', icon: RotateCcw, color: 'text-blue-400', description: 'Position-controlled precision angular servo (0-180°)', typicalPin: 'D9 (PWM)' },
  { id: 'dc-motor', name: 'DC Motor / Fan', category: 'actuator', icon: RotateCw, color: 'text-amber-400', description: 'Direct current motor with PWM speed control', typicalPin: 'D5 (PWM)' },
  { id: 'pump-motor', name: 'Submersible Water Pump', category: 'actuator', icon: Waves, color: 'text-cyan-400', description: 'Mini water pump for automated irrigation and fluid transfer', typicalPin: 'D6' },
  { id: 'buzzer', name: 'Piezo Acoustic Buzzer', category: 'actuator', icon: Bell, color: 'text-yellow-400', description: 'Acoustic sounder for alert beeps and tone frequencies', typicalPin: 'D8' },
  { id: 'speaker', name: 'Dynamic Audio Speaker', category: 'actuator', icon: Volume2, color: 'text-purple-400', description: 'Audio transducer for synthesized tones and melodies', typicalPin: 'D8' },
  { id: 'relay', name: '5V Relay Module', category: 'actuator', icon: Zap, color: 'text-cyan-400', description: 'Electromechanical switch with NO/NC contacts', typicalPin: 'D7' },
  { id: 'laser', name: 'Laser Diode Module', category: 'actuator', icon: Target, color: 'text-red-500', description: 'Collimated 650nm red laser beam emitter', typicalPin: 'D4' },
  { id: 'stepper-motor', name: '28BYJ-48 Stepper Motor', category: 'actuator', icon: RotateCw, color: 'text-emerald-400', description: '4-phase precision stepping motor with ULN2003 driver', typicalPin: 'D8-D11' },
  { id: 'vibrator', name: 'Haptic Vibration Motor', category: 'actuator', icon: Activity, color: 'text-amber-400', description: 'Coin vibration motor for silent tactile alerts', typicalPin: 'D3' },
  { id: 'lcd-i2c', name: '16x2 I2C Character LCD', category: 'module', icon: Monitor, color: 'text-blue-400', description: 'Liquid crystal alphanumeric display (0x27 address)', typicalPin: 'A4/A5 (I2C)' },
  { id: 'dfplayer', name: 'DFPlayer Mini MP3', category: 'module', icon: Music, color: 'text-emerald-400', description: 'Audio & MP3 file playback module with MicroSD slot', typicalPin: 'D10/D11' },
];

export default function UniversalHardwareSimulator({
  intent = '',
  aiResult,
  selectedComponentIds = [],
  ledColors = ['Red', 'Green', 'Blue'],
  componentCounts = {},
  ruleConfig,
  onDeployNotice,
  customPinOverrides,
  onUpdatePinOverrides,
  burnedCode,
  lastBurnedTime,
  onReburnCode,
  projectKey
}: UniversalHardwareSimulatorProps) {
  // Effective Arduino C++ sketch code (burned code from Block/Text studio takes highest precedence)
  const effectiveCode = (burnedCode !== undefined && burnedCode !== null && burnedCode.trim().length > 0)
    ? burnedCode
    : (aiResult?.code || '');

  // Simulator View State
  const [isExpanded, setIsExpanded] = useState<boolean>(true);
  const [soundEnabled, setSoundEnabled] = useState<boolean>(false);
  const [isAutoSweep, setIsAutoSweep] = useState<boolean>(false);
  const [sweepSpeed, setSweepSpeed] = useState<number>(1);

  // Default Pin Mapping baseline for Arduino Uno
  const DEFAULT_SIMULATOR_PINS: Record<string, string> = {
    'led': 'D13',
    'led-red': 'D13',
    'led-green': 'D12',
    'led-blue': 'D11',
    'led-yellow': 'D10',
    'led-white': 'D9',
    'buzzer': 'D8',
    'speaker': 'D9',
    'servo-motor': 'D6',
    'ultrasonic-trig': 'D9',
    'ultrasonic-echo': 'D10',
    'ds18b20': 'D2',
    'dht11': 'D2',
    'ldr': 'A0',
    'push-button': 'D4',
    'pir-sensor': 'D7',
    'relay': 'D7',
    'pump-motor': 'D5',
    'laser': 'D7',
    'dc-motor': 'D5',
    'potentiometer': 'A1',
    'soil-moisture': 'A0',
    'water-level': 'A0',
    'gas-sensor': 'A0',
    'ir-sensor': 'D8',
    'joystick-x': 'A1',
    'joystick-y': 'A2',
    'joystick-sw': 'D2',
    'mpu6050-sda': 'A4',
    'mpu6050-scl': 'A5',
    'lcd-sda': 'A4',
    'lcd-scl': 'A5',
    'encoder-clk': 'D2',
    'encoder-dt': 'D3',
    'encoder-sw': 'D4',
    'color-sensor': 'D8',
    'stepper-motor': 'D8',
    'vibrator': 'D6',
    'dfplayer-tx': 'D10',
    'dfplayer-rx': 'D11',
    'hc05-rx': 'D10',
    'hc05-tx': 'D11'
  };

  // Customizable hardware pins for each component
  const buildCustomPins = (overrides?: Record<string, Record<string, string>>) => {
    const initial = { ...DEFAULT_SIMULATOR_PINS };
    if (overrides) {
      Object.entries(overrides).forEach(([compId, pinMap]) => {
        Object.entries(pinMap).forEach(([role, pin]) => {
          initial[compId] = pin;
          if (role.toLowerCase().includes('trig')) initial['ultrasonic-trig'] = pin;
          if (role.toLowerCase().includes('echo')) initial['ultrasonic-echo'] = pin;
        });
      });
    }
    return initial;
  };
  const [customPins, setCustomPins] = useState<Record<string, string>>(() => buildCustomPins(customPinOverrides));

  const [isPinCustomizerOpen, setIsPinCustomizerOpen] = useState(false);

  const handleUpdateComponentPin = (key: string, newPin: string) => {
    setCustomPins(prev => {
      const next = { ...prev, [key]: newPin };
      // Register in HAL single-source-of-truth
      const num = parseInt(newPin.replace(/[^0-9]/g, ''), 10);
      if (!isNaN(num)) {
        HAL.bindComponent(key, num);
        if (key === 'led') HAL.bindComponent('led-red', num);
      }
      return next;
    });

    if (onUpdatePinOverrides) {
      onUpdatePinOverrides({
        [key]: { 'Signal': newPin }
      });
    }
  };

  const handleResetPins = () => {
    setCustomPins({ ...DEFAULT_SIMULATOR_PINS });
    HAL.initializeDefaultPins();
    if (onUpdatePinOverrides) {
      onUpdatePinOverrides({});
    }
  };

  // Simulation Mode: 'flexible' allows choosing & simulating ANY component on the bench.
  // 'code-only' filters the workbench strictly to components declared in the C++ sketch.
  const [simulationMode, setSimulationMode] = useState<'flexible' | 'code-only'>('flexible');

  // Manual sandbox states for actuators not driven by current code
  const [manualLedStates, setManualLedStates] = useState<Record<string, boolean>>({});
  const [manualServoAngle, setManualServoAngle] = useState<number>(0);
  const [manualRelayEnergized, setManualRelayEnergized] = useState<boolean>(false);
  const [manualBuzzerActive, setManualBuzzerActive] = useState<boolean>(false);
  const [manualPumpActive, setManualPumpActive] = useState<boolean>(false);
  const [manualLaserActive, setManualLaserActive] = useState<boolean>(false);
  const [manualMotorSpeed, setManualMotorSpeed] = useState<number>(0);
  const [manualStepperAngle, setManualStepperAngle] = useState<number>(0);

  // 1. WORKSPACE WORKBENCH STATE: Student picks and places components onto the bench
  const [isToolboxOpen, setIsToolboxOpen] = useState<boolean>(true);
  const [toolboxSearch, setToolboxSearch] = useState<string>('');
  const [toolboxCategory, setToolboxCategory] = useState<'all' | 'sensor' | 'actuator' | 'module'>('all');
  const [toolboxFilter, setToolboxFilter] = useState<'all' | 'in-code'>('all');
  const [unmentionedNotice, setUnmentionedNotice] = useState<string | null>(null);

  // Detect project components strictly from code (or selections if pre-generation)
  const detected = useMemo(() => {
    const dummyResult = aiResult 
      ? { ...aiResult, code: effectiveCode } 
      : (effectiveCode ? { code: effectiveCode } as any : null);
    return detectAllComponents(selectedComponentIds, dummyResult, intent);
  }, [selectedComponentIds, aiResult, effectiveCode, intent]);

  const isCodePresent = effectiveCode.trim().length > 0;
  const codeMentionedIds = detected.allComponentIds;

  // The active components currently placed onto the simulation workspace
  const [workbenchComponentIds, setWorkbenchComponentIds] = useState<string[]>(() => {
    if (detected.allComponentIds.size > 0) {
      return Array.from(detected.allComponentIds);
    }
    if (selectedComponentIds && selectedComponentIds.length > 0) {
      const matched = selectedComponentIds.filter(id => WORKSPACE_CATALOG.some(c => c.id === id));
      if (matched.length > 0) return matched;
    }
    return ['ds18b20', 'led', 'buzzer'];
  });

  const userManuallyEditedRef = useRef<boolean>(false);

  // Synchronize workbench whenever Arduino code changes (unless student has manually chosen their bench)
  useEffect(() => {
    if (!userManuallyEditedRef.current) {
      if (detected.allComponentIds.size > 0) {
        setWorkbenchComponentIds(Array.from(detected.allComponentIds));
      } else if (selectedComponentIds && selectedComponentIds.length > 0) {
        const valid = selectedComponentIds.filter(id => WORKSPACE_CATALOG.some(c => c.id === id));
        if (valid.length > 0) setWorkbenchComponentIds(valid);
      }
    }
  }, [detected.allComponentIds, selectedComponentIds]);

  // ACTIVE COMPONENTS:
  // In flexible mode (default), user has complete freedom to choose and simulate ANY component!
  // In code-only mode, only components present in the Arduino sketch are simulated.
  const activeComponentIds = useMemo(() => {
    if (simulationMode === 'code-only' && isCodePresent) {
      const valid = workbenchComponentIds.filter(id => codeMentionedIds.has(id));
      if (valid.length === 0 && codeMentionedIds.size > 0 && !userManuallyEditedRef.current) {
        return codeMentionedIds;
      }
      return new Set(valid);
    }
    return new Set(workbenchComponentIds);
  }, [simulationMode, isCodePresent, codeMentionedIds, workbenchComponentIds]);

  const KNOWN_SENSORS = new Set([
    'ds18b20', 'dht11', 'ultrasonic', 'ldr', 'push-button', 
    'pir-sensor', 'water-level', 'soil-moisture', 'gas-sensor', 
    'potentiometer', 'ir-sensor', 'color-sensor', 'mpu6050', 
    'joystick', 'keypad', 'rotary-encoder', 'hc-05'
  ]);

  const KNOWN_ACTUATORS = new Set([
    'led', 'servo-motor', 'dc-motor', 'motor-driver', 'buzzer', 
    'speaker', 'relay', 'lcd-i2c', 'laser', 'pump-motor', 
    'stepper-motor', 'vibrator', 'dfplayer'
  ]);

  const activeSensors = useMemo(() => {
    return Array.from(activeComponentIds).filter(id => KNOWN_SENSORS.has(id));
  }, [activeComponentIds]);

  const activeActuators = useMemo(() => {
    return Array.from(activeComponentIds).filter(id => KNOWN_ACTUATORS.has(id));
  }, [activeComponentIds]);

  const customComponentIds = useMemo(() => {
    return Array.from(activeComponentIds).filter(id => !KNOWN_SENSORS.has(id) && !KNOWN_ACTUATORS.has(id));
  }, [activeComponentIds]);

  // 2. Comprehensive Sensor States (Inputs)
  const [tempC, setTempC] = useState<number>(25.0);
  const [humidity, setHumidity] = useState<number>(45); // % for DHT11
  const [distanceCm, setDistanceCm] = useState<number>(45); // cm for HC-SR04
  const [lightLevel, setLightLevel] = useState<number>(650); // 0 (dark) to 1023 (bright)
  const [isButtonPressed, setIsButtonPressed] = useState<boolean>(false);
  const [isButtonLatched, setIsButtonLatched] = useState<boolean>(false);
  const [isMotionDetected, setIsMotionDetected] = useState<boolean>(false);
  const [motionTimer, setMotionTimer] = useState<number>(0);
  const [waterLevelPercent, setWaterLevelPercent] = useState<number>(35); // 0 to 100%
  const [soilMoisture, setSoilMoisture] = useState<number>(55); // 0 (dry) to 100%
  const [gasPpm, setGasPpm] = useState<number>(120); // 50 to 1000 ppm
  const [potentiometerVal, setPotentiometerVal] = useState<number>(512); // 0 to 1023
  const [joyX, setJoyX] = useState<number>(512); // 0 to 1023
  const [joyY, setJoyY] = useState<number>(512); // 0 to 1023
  const [joyBtn, setJoyBtn] = useState<boolean>(false);
  const [irObstacle, setIrObstacle] = useState<boolean>(false);
  const [colorDetected, setColorDetected] = useState<'Red' | 'Green' | 'Blue' | 'Yellow' | 'White' | 'Black'>('Red');
  const [encoderVal, setEncoderVal] = useState<number>(50); // 0 to 100
  const [lastKeyPressed, setLastKeyPressed] = useState<string>('');
  const [keypadBuffer, setKeypadBuffer] = useState<string>('');
  const [accelPitch, setAccelPitch] = useState<number>(0); // -90° to +90°
  const [accelRoll, setAccelRoll] = useState<number>(0); // -90° to +90°
  const [bluetoothData, setBluetoothData] = useState<string>('');
  const [bluetoothInput, setBluetoothInput] = useState<string>('');
  const [bluetoothLog, setBluetoothLog] = useState<string[]>(['[HC-05] Ready. Baud: 9600']);
  const [customSensorVals, setCustomSensorVals] = useState<Record<string, number | boolean | string>>({});

  // Serial Monitor Log Stream
  const [serialLogs, setSerialLogs] = useState<Array<{ timestamp: string; text: string }>>([]);
  const terminalScrollRef = useRef<HTMLDivElement>(null);
  const lastLogTimeRef = useRef<number>(0);
  const sweepDirRef = useRef<'up' | 'down'>('up');

  // RAF handles and timing state for buttery-smooth non-blocking sweep
  const rafIdRef = useRef<number | null>(null);
  const lastRafTimeRef = useRef<number>(0);

  // Audio Context for buzzer/tone synthesis
  const audioCtxRef = useRef<AudioContext | null>(null);

  // Template/project switch: reload bench + code-driven state instead of
  // keeping the previous project's bench. userManuallyEditedRef otherwise
  // blocks the bench sync forever after one manual bench edit, and manual
  // actuator/pin/serial state from the old project leaks into the new one.
  // Parents that pass projectKey get an exact identity; otherwise fall back
  // to intent + selection + code so a switch still resets.
  const benchIdentity = projectKey ?? `${intent}|${selectedComponentIds.join(',')}|${effectiveCode}`;
  const prevBenchIdentityRef = useRef<string>(benchIdentity);
  useEffect(() => {
    if (prevBenchIdentityRef.current === benchIdentity) return;
    prevBenchIdentityRef.current = benchIdentity;
    userManuallyEditedRef.current = false;
    if (detected.allComponentIds.size > 0) {
      setWorkbenchComponentIds(Array.from(detected.allComponentIds));
    } else if (selectedComponentIds.length > 0) {
      const valid = selectedComponentIds.filter(id => WORKSPACE_CATALOG.some(c => c.id === id));
      if (valid.length > 0) setWorkbenchComponentIds(valid);
    }
    setManualLedStates({});
    setManualServoAngle(0);
    setManualRelayEnergized(false);
    setManualBuzzerActive(false);
    setManualPumpActive(false);
    setManualLaserActive(false);
    setManualMotorSpeed(0);
    setManualStepperAngle(0);
    setCustomPins(buildCustomPins(customPinOverrides));
    setSerialLogs([]);
    lastLogTimeRef.current = 0;
    setUnmentionedNotice(null);
    // detected/selected/customPinOverrides are read for the new identity's
    // first render; the identity itself is the trigger.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [benchIdentity]);

  // 3. PARSE CODE LOGIC RULES from Arduino C++ code
  const codeRules = useMemo(() => {
    return extractRulesFromArduinoCode(effectiveCode);
  }, [effectiveCode]);

  // Bootloader Flash Log Trigger when new code is burned from Block/Text studio
  useEffect(() => {
    if (lastBurnedTime) {
      setSerialLogs(prev => [
        ...prev,
        { timestamp: lastBurnedTime, text: '⚡ [AVRDUDE] Burning sketch to ATmega328P Flash ROM (32KB)...' },
        { timestamp: lastBurnedTime, text: '✅ [AVRDUDE] Flash verified (100%). Resetting microcontroller.' },
        { timestamp: lastBurnedTime, text: '🚀 [ARDUINO] Bootloader started. setup() executed. loop() running.' }
      ].slice(-SERIAL_LOG_CAP));
    }
  }, [lastBurnedTime]);

  // 4. Extract Multi-LED configurations
  const leds: SimulatedLed[] = useMemo(() => {
    if (!activeComponentIds.has('led')) return [];

    const defaultPalette: Array<{
      color: 'Red' | 'Green' | 'Blue';
      hex: string;
      glow: string;
      unlit: string;
      min: number;
      max: number;
      defaultPin: number;
    }> = [
      { color: 'Red', hex: '#ef4444', glow: 'rgba(239, 68, 68, 0.85)', unlit: '#451a1a', min: 20.0, max: 30.0, defaultPin: 13 },
      { color: 'Green', hex: '#22c55e', glow: 'rgba(34, 197, 94, 0.85)', unlit: '#143820', min: 31.0, max: 40.0, defaultPin: 12 },
      { color: 'Blue', hex: '#3b82f6', glow: 'rgba(59, 130, 246, 0.85)', unlit: '#172554', min: 41.0, max: 50.0, defaultPin: 11 },
    ];

    const configuredCount = Math.max(1, Math.min(8, componentCounts['led'] || ledColors.length || 3));

    // Try to extract actual pin numbers from code
    const code = effectiveCode;
    const pinMap: Record<string, number> = {};
    const pinMatches = code.matchAll(/const\s+int\s+PIN_LED_?([a-zA-Z0-9_]*)\s*=\s*(\d+);/gi);
    for (const m of pinMatches) {
      const tag = m[1].toUpperCase();
      const num = parseInt(m[2], 10);
      if (tag.includes('RED')) pinMap['Red'] = num;
      else if (tag.includes('GREEN')) pinMap['Green'] = num;
      else if (tag.includes('BLUE')) pinMap['Blue'] = num;
      else if (tag.includes('YELLOW')) pinMap['Yellow'] = num;
      else if (tag.includes('WHITE')) pinMap['White'] = num;
      else if (tag.includes('ORANGE')) pinMap['Orange'] = num;
    }

    const effectiveColors = ledColors.slice(0, configuredCount);
    if (effectiveColors.length === 0) {
      effectiveColors.push('Red', 'Green', 'Blue');
    }

    const colorConfigMap: Record<string, { hex: string; glow: string; unlit: string }> = {
      'Red': { hex: '#ef4444', glow: 'rgba(239, 68, 68, 0.85)', unlit: '#451a1a' },
      'Green': { hex: '#22c55e', glow: 'rgba(34, 197, 94, 0.85)', unlit: '#143820' },
      'Blue': { hex: '#3b82f6', glow: 'rgba(59, 130, 246, 0.85)', unlit: '#172554' },
      'Yellow': { hex: '#eab308', glow: 'rgba(234, 179, 8, 0.85)', unlit: '#423210' },
      'White': { hex: '#f8fafc', glow: 'rgba(248, 250, 252, 0.85)', unlit: '#334155' },
      'Orange': { hex: '#f97316', glow: 'rgba(249, 115, 22, 0.85)', unlit: '#452211' }
    };

    return effectiveColors.map((colorName, idx) => {
      const def = defaultPalette[idx] || defaultPalette[0];
      const customLedPin = customPins[`led-${colorName.toLowerCase()}`] || (idx === 0 ? customPins['led'] : undefined);
      const customPinNum = customLedPin ? parseInt(customLedPin.replace(/[^0-9]/g, ''), 10) : undefined;
      const pinNum = (customPinNum !== undefined && !isNaN(customPinNum)) ? customPinNum : (pinMap[colorName] || (13 - idx));
      const styling = colorConfigMap[colorName] || colorConfigMap['Red'];

      return {
        id: `led-${colorName.toLowerCase()}-${idx}`,
        name: `${colorName} LED`,
        color: colorName as any,
        pinName: `D${pinNum}`,
        pinNumber: pinNum,
        minTemp: def.min,
        maxTemp: def.max,
        resistorValue: '220Ω',
        hexColor: styling.hex,
        glowColor: styling.glow,
        unlitColor: styling.unlit,
      };
    });
  }, [activeComponentIds, effectiveCode, ledColors, componentCounts, customPins]);

  // 5. EVALUATE SYNCHRONIZED SIMULATION: Synchronize Live Sensors to C++ Code Logic & Actuators
  const sensorValues: SensorStateValues = useMemo(() => ({
    tempC,
    humidity,
    distanceCm,
    lightLevel,
    isButtonPressed,
    isButtonLatched,
    isMotionDetected,
    waterLevelPercent,
    soilMoisture,
    gasPpm,
    potentiometerVal,
    joyX,
    joyY,
    joyBtn,
    irObstacle,
    colorDetected,
    encoderVal,
    lastKeyPressed,
    accelPitch,
    accelRoll,
    bluetoothData,
    customSensorVals
  }), [
    tempC, humidity, distanceCm, lightLevel, isButtonPressed, isButtonLatched,
    isMotionDetected, waterLevelPercent, soilMoisture, gasPpm, potentiometerVal,
    joyX, joyY, joyBtn, irObstacle, colorDetected, encoderVal, lastKeyPressed,
    accelPitch, accelRoll, bluetoothData, customSensorVals
  ]);

  const syncResult = useMemo(() => {
    return evaluateSynchronizedSimulation(
      sensorValues,
      codeRules,
      ruleConfig,
      activeComponentIds,
      leds.length,
      ledColors,
      effectiveCode,
      customPins
    );
  }, [sensorValues, codeRules, ruleConfig, activeComponentIds, leds.length, ledColors, effectiveCode, customPins]);

  // Effective Actuator States: merges C++ code logic results with manual sandbox test controls & HAL
  const actuatorStates = useMemo(() => {
    const isLedInCode = codeMentionedIds.has('led') || (effectiveCode ? /13|d13|led/i.test(effectiveCode) : false);
    const isServoInCode = codeMentionedIds.has('servo-motor');
    const isBuzzerInCode = codeMentionedIds.has('buzzer');
    const isRelayInCode = codeMentionedIds.has('relay');
    const isPumpInCode = codeMentionedIds.has('pump-motor');
    const isLaserInCode = codeMentionedIds.has('laser');
    const isMotorInCode = codeMentionedIds.has('dc-motor');

    const mergedLeds: Record<string, boolean> = {};
    leds.forEach(led => {
      const halActive = HAL.getPinState(led.pinNumber);
      if (isLedInCode) {
        mergedLeds[led.id] = !!syncResult.actuators.leds[led.id] || halActive;
      } else {
        mergedLeds[led.id] = !!manualLedStates[led.id] || halActive;
      }
    });

    return {
      ...syncResult.actuators,
      leds: mergedLeds,
      servoAngle: isServoInCode ? syncResult.actuators.servoAngle : manualServoAngle,
      buzzerActive: isBuzzerInCode ? syncResult.actuators.buzzerActive : manualBuzzerActive,
      buzzerFrequency: syncResult.actuators.buzzerFrequency || 880,
      relayEnergized: isRelayInCode ? syncResult.actuators.relayEnergized : manualRelayEnergized,
      pumpActive: isPumpInCode ? syncResult.actuators.pumpActive : manualPumpActive,
      laserActive: isLaserInCode ? syncResult.actuators.laserActive : manualLaserActive,
      motorSpeed: isMotorInCode ? syncResult.actuators.motorSpeed : manualMotorSpeed,
      motorDirection: isMotorInCode 
        ? syncResult.actuators.motorDirection 
        : (manualMotorSpeed > 0 ? 'FORWARD' : 'STOP') as 'FORWARD' | 'REVERSE' | 'STOP',
      stepperAngle: syncResult.actuators.stepperAngle || manualStepperAngle,
      stepperActive: syncResult.actuators.stepperActive || (manualStepperAngle !== 0),
    };
  }, [
    syncResult.actuators,
    codeMentionedIds,
    leds,
    manualLedStates,
    manualServoAngle,
    manualBuzzerActive,
    manualRelayEnergized,
    manualPumpActive,
    manualLaserActive,
    manualMotorSpeed,
    manualStepperAngle
  ]);

  const activeCodeSnippet = syncResult.activeCodeSnippet;

  // Workspace Component Picking Handlers: Complete freedom to pick ANY component!
  const handleToggleComponent = (compId: string) => {
    userManuallyEditedRef.current = true;
    setUnmentionedNotice(null);
    setWorkbenchComponentIds(prev => {
      if (prev.includes(compId)) {
        return prev.filter(id => id !== compId);
      } else {
        return [...prev, compId];
      }
    });
  };

  const handleRemoveFromWorkbench = (compId: string) => {
    userManuallyEditedRef.current = true;
    setWorkbenchComponentIds(prev => prev.filter(id => id !== compId));
  };

  const handleClearWorkbench = () => {
    userManuallyEditedRef.current = true;
    setWorkbenchComponentIds([]);
  };

  const handleAutoLoadProjectComponents = () => {
    userManuallyEditedRef.current = false;
    setUnmentionedNotice(null);
    if (detected.allComponentIds.size > 0) {
      setWorkbenchComponentIds(Array.from(detected.allComponentIds));
    } else if (selectedComponentIds && selectedComponentIds.length > 0) {
      setWorkbenchComponentIds(selectedComponentIds.filter(id => WORKSPACE_CATALOG.some(c => c.id === id)));
    }
  };

  const handleLoadStarterBundle = (bundleIds: string[]) => {
    userManuallyEditedRef.current = true;
    setUnmentionedNotice(null);
    setWorkbenchComponentIds(bundleIds);
  };

  const handleSelectAllComponents = () => {
    userManuallyEditedRef.current = true;
    setUnmentionedNotice(null);
    setWorkbenchComponentIds(WORKSPACE_CATALOG.map(c => c.id));
  };

  // Motion Sensor Auto-Reset Timer
  useEffect(() => {
    if (motionTimer <= 0) return;
    const interval = setInterval(() => {
      setMotionTimer(prev => {
        if (prev <= 1) {
          setIsMotionDetected(false);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(interval);
  }, [motionTimer]);

  // Buzzer Audio Feedback Synthesis
  useEffect(() => {
    if (!soundEnabled || !actuatorStates.buzzerActive) return;

    try {
      if (!audioCtxRef.current) {
        audioCtxRef.current = new (window.AudioContext || (window as any).webkitAudioContext)();
      }
      const ctx = audioCtxRef.current;
      if (ctx.state === 'suspended') {
        ctx.resume();
      }

      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = 'square';
      osc.frequency.setValueAtTime(actuatorStates.buzzerFrequency || 880, ctx.currentTime);

      gain.gain.setValueAtTime(0.08, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.15);

      osc.connect(gain);
      gain.connect(ctx.destination);

      osc.start();
      osc.stop(ctx.currentTime + 0.16);
    } catch {
      // Audio autoplay policy catch
    }
  }, [soundEnabled, actuatorStates.buzzerActive, actuatorStates.buzzerFrequency]);

  // Buttery-smooth Auto-Sweep Animation Frame Loop
  useEffect(() => {
    if (!isAutoSweep) {
      if (rafIdRef.current !== null) {
        cancelAnimationFrame(rafIdRef.current);
        rafIdRef.current = null;
      }
      return;
    }

    lastRafTimeRef.current = performance.now();

    const tick = (now: number) => {
      const delta = now - lastRafTimeRef.current;
      lastRafTimeRef.current = now;

      if (delta > 0 && delta < 100) {
        const timeScale = (delta / 1000) * sweepSpeed;

        if (activeComponentIds.has('ds18b20') || activeComponentIds.has('dht11')) {
          setTempC(prev => {
            const step = 8.5 * timeScale;
            if (sweepDirRef.current === 'up') {
              if (prev >= 54.0) {
                sweepDirRef.current = 'down';
                return 53.8;
              }
              return parseFloat((prev + step).toFixed(1));
            } else {
              if (prev <= 16.0) {
                sweepDirRef.current = 'up';
                return 16.2;
              }
              return parseFloat((prev - step).toFixed(1));
            }
          });
        }

        if (activeComponentIds.has('ultrasonic')) {
          setDistanceCm(prev => {
            const distStep = Math.max(1, Math.round(18 * timeScale));
            const next = prev + (sweepDirRef.current === 'up' ? -distStep : distStep);
            return Math.max(8, Math.min(120, next));
          });
        }

        if (activeComponentIds.has('ldr')) {
          setLightLevel(prev => {
            const lightStep = Math.max(5, Math.round(150 * timeScale));
            const next = prev + (sweepDirRef.current === 'up' ? -lightStep : lightStep);
            return Math.max(100, Math.min(950, next));
          });
        }

        if (activeComponentIds.has('soil-moisture')) {
          setSoilMoisture(prev => {
            const step = Math.round(15 * timeScale);
            const next = prev + (sweepDirRef.current === 'up' ? step : -step);
            return Math.max(10, Math.min(95, next));
          });
        }

        if (activeComponentIds.has('gas-sensor')) {
          setGasPpm(prev => {
            const step = Math.round(80 * timeScale);
            const next = prev + (sweepDirRef.current === 'up' ? step : -step);
            return Math.max(60, Math.min(650, next));
          });
        }
      }

      rafIdRef.current = requestAnimationFrame(tick);
    };

    rafIdRef.current = requestAnimationFrame(tick);

    return () => {
      if (rafIdRef.current !== null) {
        cancelAnimationFrame(rafIdRef.current);
        rafIdRef.current = null;
      }
    };
  }, [isAutoSweep, sweepSpeed, activeComponentIds]);

  // Serial Monitor Telemetry Logger. This must stream on a timer like a real
  // loop() printing every iteration: the old effect only ran when a sensor
  // value changed (and dropped changes inside its 1200ms throttle with no
  // trailing timer), so with static sliders Serial stopped after ~10 lines.
  let telemetryText = '';
  if (activeComponentIds.has('ds18b20') || activeComponentIds.has('dht11')) {
    telemetryText = `Temp: ${tempC.toFixed(1)}°C | Hum: ${humidity}% -> ${actuatorStates.buzzerActive ? 'ALERT' : 'NORMAL'}`;
  } else if (activeComponentIds.has('ultrasonic')) {
    const ledOn = Object.values(actuatorStates.leds).some(Boolean);
    telemetryText = `Sonar Ping: ${distanceCm} cm | Servo: ${actuatorStates.servoAngle}° | LED: ${ledOn ? 'ON' : 'OFF'} | ${actuatorStates.buzzerActive ? 'ALARM ACTIVE' : 'CLEAR'}`;
  } else if (activeComponentIds.has('ldr')) {
    telemetryText = `Light: ${lightLevel} ADC | Relay -> ${actuatorStates.relayEnergized ? 'ON' : 'OFF'}`;
  } else if (activeComponentIds.has('soil-moisture')) {
    telemetryText = `Soil Moisture: ${soilMoisture}% | Pump -> ${actuatorStates.pumpActive ? 'ACTIVE' : 'IDLE'}`;
  } else if (activeComponentIds.has('gas-sensor')) {
    telemetryText = `Gas Concentration: ${gasPpm} PPM | State -> ${gasPpm > 350 ? 'HAZARD!' : 'SAFE'}`;
  } else {
    telemetryText = `Telemetry: ${activeCodeSnippet || 'loop() evaluating inputs -> OK'}`;
  }
  const telemetryTextRef = useRef<string>(telemetryText);
  telemetryTextRef.current = telemetryText;

  useEffect(() => {
    const appendTelemetry = () => {
      lastLogTimeRef.current = Date.now();
      const now = new Date();
      const timeStr = now.toTimeString().split(' ')[0] + '.' + String(now.getMilliseconds()).padStart(3, '0').slice(0, 2);
      setSerialLogs(prev => appendSerialLog(prev, { timestamp: timeStr, text: telemetryTextRef.current }, SERIAL_LOG_CAP));
    };
    appendTelemetry();
    const interval = setInterval(appendTelemetry, 1200);
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    if (terminalScrollRef.current) {
      terminalScrollRef.current.scrollTop = terminalScrollRef.current.scrollHeight;
    }
  }, [serialLogs]);

  // Handle Keypad Press
  const handleKeypadPress = (key: string) => {
    setLastKeyPressed(key);
    setKeypadBuffer(prev => (prev + key).slice(-8));
  };

  // Handle Bluetooth Send
  const handleBluetoothSend = (msgToSend?: string) => {
    const text = (msgToSend !== undefined ? msgToSend : bluetoothInput).trim();
    if (!text) return;
    setBluetoothData(text);
    setBluetoothLog(prev => [...prev.slice(-8), `[TX -> Arduino]: "${text}"`]);
    setBluetoothInput('');
  };

  const codeMentionedCount = useMemo(() => {
    return WORKSPACE_CATALOG.filter(item => codeMentionedIds.has(item.id)).length;
  }, [codeMentionedIds]);

  // Filtered Toolbox Catalog
  const filteredCatalog = useMemo(() => {
    return WORKSPACE_CATALOG.filter(item => {
      const matchesSearch = item.name.toLowerCase().includes(toolboxSearch.toLowerCase()) || 
                            item.description.toLowerCase().includes(toolboxSearch.toLowerCase()) ||
                            item.id.toLowerCase().includes(toolboxSearch.toLowerCase());
      const inCode = codeMentionedIds.has(item.id);
      const matchesCodeFilter = toolboxFilter === 'all' || (toolboxFilter === 'in-code' && inCode);
      const matchesCategory = toolboxCategory === 'all' || item.category === toolboxCategory;
      return matchesSearch && matchesCodeFilter && matchesCategory;
    });
  }, [toolboxSearch, toolboxCategory, toolboxFilter, codeMentionedIds]);

  return (
    <div className="bg-gradient-to-b from-[#161a22] to-[#0f1217] border border-lab-border/80 rounded-2xl p-6 shadow-xl space-y-6">
      {/* Simulation Workspace Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-lab-border/50 pb-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-lab-accent/20 to-orange-500/10 border border-lab-accent/40 flex items-center justify-center text-lab-accent shadow-inner">
            <Wrench className="w-5 h-5 text-lab-accent animate-pulse" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-sm font-bold uppercase tracking-wider text-white">
                Interactive Simulation Workspace & Workbench
              </h3>
              <span className="text-[10px] bg-lab-accent/15 text-lab-accent border border-lab-accent/30 px-2 py-0.5 rounded font-mono font-bold flex items-center gap-1">
                <Boxes className="w-3 h-3" />
                {workbenchComponentIds.length} On Bench
              </span>
              {isCodePresent && codeMentionedCount > 0 && (
                <span className="text-[10px] bg-blue-500/15 text-blue-300 border border-blue-500/30 px-2 py-0.5 rounded font-mono font-bold flex items-center gap-1">
                  <Code className="w-3 h-3" />
                  {codeMentionedCount} In Code
                </span>
              )}
            </div>
            <p className="text-xs text-lab-muted mt-0.5">
              Choose and simulate <strong>ANY</strong> component from the catalog. Components in your sketch follow Arduino C++ logic; other chosen components have direct sandbox controls.
            </p>
          </div>
        </div>

        {/* Global Simulation Actions & Mode Switcher */}
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {/* Simulation Mode Toggle */}
          <div className="flex items-center bg-black/60 border border-white/10 rounded-xl p-1 text-xs">
            <button aria-label="Full flexibility: Pick and simulate ANY components from the catalog on your bench"
              type="button"
              onClick={() => setSimulationMode('flexible')}
              className={cn(
                "px-2.5 py-1 rounded-lg font-bold transition-all text-[11px] flex items-center gap-1",
                simulationMode === 'flexible'
                  ? "bg-lab-accent text-black shadow-sm"
                  : "text-lab-muted hover:text-white"
              )}
              title="Full flexibility: Pick and simulate ANY components from the catalog on your bench"
            >
              <span>🌐 Flexible (All Chosen)</span>
            </button>
            <button aria-label="Filter bench to only components declared in your Arduino C++ sketch"
              type="button"
              onClick={() => setSimulationMode('code-only')}
              className={cn(
                "px-2.5 py-1 rounded-lg font-bold transition-all text-[11px] flex items-center gap-1",
                simulationMode === 'code-only'
                  ? "bg-blue-600 text-white shadow-sm"
                  : "text-lab-muted hover:text-white"
              )}
              title="Filter bench to only components declared in your Arduino C++ sketch"
            >
              <span>⚡ Code-Only Filter</span>
            </button>
          </div>

          {/* Toggle Toolbox Button */}
          <button aria-label="Open or collapse component toolbox tray"
            type="button"
            onClick={() => setIsToolboxOpen(!isToolboxOpen)}
            className={cn(
              "px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 border transition-all",
              isToolboxOpen 
                ? "bg-lab-accent/20 text-lab-accent border-lab-accent/40 shadow-sm" 
                : "bg-white/10 hover:bg-white/15 text-white border-white/10"
            )}
            title="Open or collapse component toolbox tray"
          >
            <PackagePlus className="w-3.5 h-3.5" />
            <span>{isToolboxOpen ? 'Hide Toolbox' : 'Pick Components (+)'}</span>
          </button>

          {(activeComponentIds.has('buzzer') || activeComponentIds.has('speaker')) && (
            <button aria-label={soundEnabled ? "Audio sound enabled" : "Muted"}
              type="button"
              onClick={() => setSoundEnabled(!soundEnabled)}
              className={cn(
                "p-2 rounded-xl text-xs font-bold border transition-all",
                soundEnabled 
                  ? "bg-amber-500/20 text-amber-300 border-amber-500/40" 
                  : "bg-black/30 text-lab-muted border-lab-border hover:text-white"
              )}
              title={soundEnabled ? "Audio sound enabled" : "Muted"}
            >
              {soundEnabled ? <Volume2 className="w-4 h-4 text-amber-400" /> : <VolumeX className="w-4 h-4" />}
            </button>
          )}

          {/* Customize Pins Modal Button */}
          <button aria-label="Customize hardware pins for any component"
            type="button"
            onClick={() => setIsPinCustomizerOpen(true)}
            className="px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 bg-cyan-500/15 hover:bg-cyan-500/25 text-cyan-300 border border-cyan-500/30 transition-all shadow-sm"
            title="Customize hardware pins for any component"
          >
            <Cpu className="w-3.5 h-3.5 text-cyan-400" />
            <span>Customize Pins ({activeComponentIds.size})</span>
          </button>

          {/* Flash ROM Burned Code Status & Re-burn Action */}
          <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-orange-500/15 border border-orange-500/30 text-orange-300 text-xs font-mono shadow-sm">
            <span className="w-2 h-2 rounded-full bg-orange-400 animate-pulse shrink-0" />
            <span className="font-bold">⚡ Flash ROM:</span>
            <span className="text-white text-[11px] font-semibold truncate max-w-[130px] sm:max-w-none">
              {lastBurnedTime ? `Burned ${lastBurnedTime}` : isCodePresent ? 'Studio Code Active' : 'Sandbox Ready'}
            </span>
            {onReburnCode && (
              <button aria-label="Re-Burn latest sketch code into simulation microcontroller"
                type="button"
                onClick={onReburnCode}
                className="ml-1 px-2 py-0.5 rounded bg-orange-500/30 hover:bg-orange-500/50 text-orange-200 text-[10px] font-sans font-bold transition-colors"
                title="Re-Burn latest sketch code into simulation microcontroller"
              >
                Re-Burn
              </button>
            )}
          </div>

          {/* Auto-Sweep Cycle */}
          <button aria-label="Automatically sweep active sensor conditions to test triggers"
            type="button"
            onClick={() => setIsAutoSweep(!isAutoSweep)}
            className={cn(
              "px-3.5 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all shadow-sm",
              isAutoSweep 
                ? "bg-amber-500 text-black shadow-amber-500/20" 
                : "bg-white/10 hover:bg-white/15 text-white border border-white/10"
            )}
            title="Automatically sweep active sensor conditions to test triggers"
          >
            {isAutoSweep ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
            <span>{isAutoSweep ? 'Pause Sweep' : 'Auto-Sweep'}</span>
          </button>

          {/* Reset Sensor Inputs */}
          <button aria-label="Reset Sensors and Overrides to Baseline"
            type="button"
            onClick={() => {
              setIsAutoSweep(false);
              setTempC(25.0);
              setHumidity(45);
              setDistanceCm(45);
              setLightLevel(650);
              setIsButtonPressed(false);
              setIsButtonLatched(false);
              setIsMotionDetected(false);
              setSoilMoisture(55);
              setGasPpm(120);
              setWaterLevelPercent(35);
              setPotentiometerVal(512);
              setJoyX(512);
              setJoyY(512);
              setJoyBtn(false);
              setIrObstacle(false);
              setAccelPitch(0);
              setAccelRoll(0);
              setEncoderVal(50);
              setKeypadBuffer('');
              setManualLedStates({});
              setManualServoAngle(0);
              setManualRelayEnergized(false);
              setManualBuzzerActive(false);
              setManualPumpActive(false);
              setManualLaserActive(false);
              setManualMotorSpeed(0);
            }}
            className="p-1.5 text-lab-muted hover:text-white rounded-lg hover:bg-white/5 transition-colors"
            title="Reset Sensors and Overrides to Baseline"
          >
            <RotateCcw className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => setIsExpanded(!isExpanded)}
            className="p-1.5 text-lab-muted hover:text-white rounded-lg hover:bg-white/5 transition-colors"
          >
            {isExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </button>
        </div>
      </div>

      <AnimatePresence>
        {isExpanded && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            className="space-y-6"
          >
            {/* ================= COMPONENT TOOLBOX TRAY ================= */}
            <AnimatePresence>
              {isToolboxOpen && (
                <motion.div
                  initial={{ opacity: 0, y: -10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -10 }}
                  className="bg-black/50 border border-lab-accent/30 rounded-2xl p-4 space-y-4 shadow-lg"
                >
                  <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 border-b border-white/10 pb-3">
                    <div className="flex items-center gap-2">
                      <PackagePlus className="w-4 h-4 text-lab-accent" />
                      <span className="text-xs font-bold uppercase tracking-wider text-white">
                        Component Toolbox: Click to Pick Up or Remove Any Hardware
                      </span>
                      <span className="text-[10px] text-lab-muted">
                        ({filteredCatalog.length} available)
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button aria-label="Auto-load components specified in project or C++ code"
                        type="button"
                        onClick={handleAutoLoadProjectComponents}
                        className="text-[11px] px-2.5 py-1 rounded-lg bg-blue-500/15 border border-blue-500/40 text-blue-300 hover:bg-blue-600 hover:text-white font-semibold transition-all flex items-center gap-1"
                        title="Auto-load components specified in project or C++ code"
                      >
                        <Sparkles className="w-3 h-3" />
                        <span>Load Sketch Hardware</span>
                      </button>

                      <button aria-label="Add all 29 components to the workbench"
                        type="button"
                        onClick={handleSelectAllComponents}
                        className="text-[11px] px-2.5 py-1 rounded-lg bg-emerald-500/15 border border-emerald-500/40 text-emerald-300 hover:bg-emerald-600 hover:text-white font-semibold transition-all flex items-center gap-1"
                        title="Add all 29 components to the workbench"
                      >
                        <Boxes className="w-3 h-3" />
                        <span>Select All Hardware</span>
                      </button>

                      <button aria-label="Clear workbench to start picking from blank slate"
                        type="button"
                        onClick={handleClearWorkbench}
                        className="text-[11px] px-2.5 py-1 rounded-lg bg-white/5 border border-white/10 text-slate-300 hover:text-red-400 hover:border-red-500/30 transition-all flex items-center gap-1"
                        title="Clear workbench to start picking from blank slate"
                      >
                        <Trash2 className="w-3 h-3" />
                        <span>Clear Bench</span>
                      </button>
                    </div>
                  </div>

                  {/* Filter and Search Bar */}
                  <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
                    {/* Primary Mode Filter */}
                    <div className="flex flex-wrap items-center gap-2">
                      <div className="flex items-center gap-1 bg-black/60 border border-white/10 rounded-xl p-1 text-xs">
                        <button
                          type="button"
                          onClick={() => setToolboxFilter('all')}
                          className={cn(
                            "px-3 py-1 rounded-lg font-bold transition-all shrink-0 text-xs",
                            toolboxFilter === 'all'
                              ? "bg-lab-accent text-black shadow-sm"
                              : "text-lab-muted hover:text-white"
                          )}
                        >
                          All Catalog ({WORKSPACE_CATALOG.length})
                        </button>
                        <button
                          type="button"
                          onClick={() => setToolboxFilter('in-code')}
                          className={cn(
                            "px-3 py-1 rounded-lg font-bold transition-all shrink-0 flex items-center gap-1.5 text-xs",
                            toolboxFilter === 'in-code'
                              ? "bg-blue-600 text-white shadow-sm"
                              : "text-lab-muted hover:text-white"
                          )}
                        >
                          <Code className="w-3 h-3" />
                          <span>In Sketch Code ({codeMentionedCount})</span>
                        </button>
                      </div>

                      {/* Category Selector */}
                      <div className="flex items-center gap-1 bg-black/60 border border-white/10 rounded-xl p-1 text-xs">
                        {(['all', 'sensor', 'actuator', 'module'] as const).map(cat => (
                          <button
                            key={cat}
                            type="button"
                            onClick={() => setToolboxCategory(cat)}
                            className={cn(
                              "px-2.5 py-1 rounded-lg font-bold capitalize transition-all shrink-0 text-[11px]",
                              toolboxCategory === cat 
                                ? "bg-white/20 text-white" 
                                : "text-lab-muted hover:text-white"
                            )}
                          >
                            {cat === 'all' ? 'All' : cat === 'sensor' ? 'Sensors' : cat === 'actuator' ? 'Actuators' : 'Modules'}
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Search Input */}
                    <div className="relative min-w-[200px]">
                      <Search className="w-3.5 h-3.5 text-lab-muted absolute left-3 top-1/2 -translate-y-1/2" />
                      <input aria-label="Search components..."
                        type="text"
                        placeholder="Search components..."
                        value={toolboxSearch}
                        onChange={(e) => setToolboxSearch(e.target.value)}
                        className="w-full bg-black/60 border border-white/10 rounded-xl pl-8 pr-3 py-1.5 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-lab-accent/50"
                      />
                    </div>
                  </div>

                  {/* Component Picker Grid - FULL FLEXIBILITY: Choose ANY component! */}
                  <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-2.5 max-h-64 overflow-y-auto pr-1">
                    {filteredCatalog.length === 0 ? (
                      <div className="col-span-full py-6 text-center text-xs text-slate-400 bg-white/5 rounded-xl border border-dashed border-white/10">
                        {toolboxFilter === 'in-code' 
                          ? 'No components from the catalog are declared in your current Arduino sketch. Switch to "All Catalog" to pick any components for simulation.'
                          : 'No components match your search filter.'}
                      </div>
                    ) : (
                      filteredCatalog.map(item => {
                        const Icon = item.icon;
                        const isMentionedInCode = isCodePresent ? codeMentionedIds.has(item.id) : false;
                        const isOnBench = activeComponentIds.has(item.id);

                        return (
                          <div
                            key={item.id}
                            onClick={() => handleToggleComponent(item.id)}
                            className={cn(
                              "p-2.5 rounded-xl border transition-all cursor-pointer flex flex-col justify-between select-none group relative",
                              isOnBench 
                                ? "bg-lab-accent/15 border-lab-accent text-white shadow-md shadow-lab-accent/15 ring-1 ring-lab-accent/40" 
                                : "bg-white/5 border-white/10 text-slate-300 hover:border-lab-accent/50 hover:bg-white/10"
                            )}
                            title={`${item.name} (${item.typicalPin}) - Click to ${isOnBench ? 'remove from' : 'place on'} bench`}
                          >
                            <div className="flex items-start justify-between gap-1 mb-1.5">
                              <div className={cn("p-1.5 rounded-lg border", isOnBench ? "bg-lab-accent/20 border-lab-accent/30" : "bg-black/40 border-white/10")}>
                                <Icon className={cn("w-3.5 h-3.5", item.color)} />
                              </div>
                              <span className={cn(
                                "text-[9px] font-mono px-1.5 py-0.5 rounded font-bold uppercase",
                                isOnBench 
                                  ? "bg-emerald-500/25 text-emerald-300 border border-emerald-500/40" 
                                  : isMentionedInCode
                                    ? "bg-blue-500/20 text-blue-300 border border-blue-500/30"
                                    : "bg-white/10 text-slate-300 border border-white/10"
                              )}>
                                {isOnBench ? '✓ On Bench' : isMentionedInCode ? '+ In Code' : '+ Pick'}
                              </span>
                            </div>

                            <div>
                              <div className="text-xs font-bold truncate leading-tight group-hover:text-lab-accent transition-colors">
                                {item.name}
                              </div>
                              <div className="flex items-center justify-between text-[10px] text-lab-muted font-mono mt-0.5">
                                <span>{item.typicalPin}</span>
                                <span className={cn(
                                  "text-[9px]",
                                  isMentionedInCode ? "text-blue-400 font-semibold" : "text-slate-500"
                                )}>
                                  {isMentionedInCode ? '⚡ Sketch' : '🎮 Sandbox'}
                                </span>
                              </div>
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>

            {/* Live Code Logic Synchronization Inspector Banner */}
            <div className="bg-gradient-to-r from-blue-950/60 via-purple-950/40 to-slate-900 border border-blue-500/30 rounded-xl p-3.5 flex flex-col md:flex-row items-start md:items-center justify-between gap-3 shadow-md">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-blue-500/20 border border-blue-500/40 flex items-center justify-center text-blue-300 shrink-0">
                  <Code className="w-4 h-4" />
                </div>
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-bold uppercase tracking-wider text-blue-300">
                      Simulation Engine
                    </span>
                    <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-blue-500/20 text-blue-200 border border-blue-500/30">
                      {codeRules.length > 0 ? `${codeRules.length} C++ Rules Synchronized` : isCodePresent ? 'Code Synchronized' : 'Sandbox Ready'}
                    </span>
                    <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                      Workbench: {activeComponentIds.size} Active ({Array.from(activeComponentIds).filter(id => codeMentionedIds.has(id)).length} Code-Driven, {Array.from(activeComponentIds).filter(id => !codeMentionedIds.has(id)).length} Sandbox/Manual)
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-300 font-mono mt-0.5">
                    {activeCodeSnippet ? (
                      <span className="text-emerald-400 font-semibold flex items-center gap-1.5 flex-wrap">
                        <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                        Active Code Branch: <code className="bg-black/50 px-1.5 py-0.5 rounded text-white border border-emerald-500/30">{activeCodeSnippet}</code>
                      </span>
                    ) : (
                      <span className="text-slate-400">
                        {isCodePresent 
                          ? 'Components in your sketch follow Arduino C++ logic. You can choose ANY additional hardware from the toolbox to test in Sandbox mode.'
                          : 'Choose any components from the toolbox above to place on the simulation workbench.'}
                      </span>
                    )}
                  </p>
                  {syncResult.activeVariables && Object.keys(syncResult.activeVariables).length > 0 && (
                    <div className="flex flex-wrap items-center gap-1.5 mt-1.5">
                      <span className="text-[10px] text-slate-400 font-sans font-medium">Live Trace:</span>
                      {Object.entries(syncResult.activeVariables).slice(0, 6).map(([vName, vVal]) => (
                        <span key={vName} className="px-1.5 py-0.5 rounded text-[10px] font-mono bg-slate-800/80 text-cyan-300 border border-slate-700/60">
                          {vName} = {String(vVal)}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-mono">
                <span className="text-slate-400 text-xs">Bench:</span>
                {Array.from(activeComponentIds).length === 0 ? (
                  <span className="text-slate-500 italic">Empty bench</span>
                ) : (
                  Array.from(activeComponentIds).slice(0, 7).map(id => (
                    <span key={id} className={cn(
                      "px-2 py-0.5 rounded font-bold text-[10px] border",
                      codeMentionedIds.has(id) 
                        ? "bg-blue-500/20 border-blue-500/40 text-blue-300"
                        : "bg-lab-accent/15 border-lab-accent/30 text-lab-accent"
                    )}>
                      {id.toUpperCase()}
                    </span>
                  ))
                )}
                {Array.from(activeComponentIds).length > 7 && (
                  <span className="text-slate-400 text-[10px]">+{Array.from(activeComponentIds).length - 7} more</span>
                )}
              </div>
            </div>

            {/* ================= SIMULATION WORKBENCH (EMPTY STATE) ================= */}
            {activeComponentIds.size === 0 ? (
              <div className="bg-gradient-to-b from-[#141820] to-[#0d1015] border-2 border-dashed border-lab-border/80 rounded-2xl p-10 text-center space-y-4">
                <div className="w-14 h-14 rounded-2xl bg-lab-accent/10 border border-lab-accent/30 text-lab-accent mx-auto flex items-center justify-center shadow-lg">
                  <PackagePlus className="w-7 h-7 animate-bounce" />
                </div>
                <div className="max-w-md mx-auto space-y-1">
                  <h3 className="text-base font-bold text-white uppercase tracking-wider">
                    Simulation Workbench is Empty
                  </h3>
                  <p className="text-xs text-lab-muted leading-relaxed">
                    Pick up any components from the toolbox above to place them onto your simulation workbench, or choose one of these popular starter setups:
                  </p>
                  {isCodePresent && codeMentionedIds.size > 0 && (
                    <div className="pt-2">
                      <button
                        type="button"
                        onClick={handleAutoLoadProjectComponents}
                        className="px-4 py-2 bg-lab-accent hover:bg-orange-600 text-black font-bold text-xs rounded-xl transition-all shadow-md inline-flex items-center gap-1.5"
                      >
                        <Sparkles className="w-4 h-4" />
                        <span>Auto-Load Sketch Hardware ({codeMentionedIds.size} components)</span>
                      </button>
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap items-center justify-center gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => handleLoadStarterBundle(['ultrasonic', 'buzzer', 'servo-motor', 'led'])}
                    className="px-3 py-2 bg-white/5 hover:bg-white/10 border border-white/10 rounded-xl text-xs text-slate-200 font-semibold transition-all flex items-center gap-1.5"
                  >
                    <span>🚨</span>
                    <span>Distance Intrusion Alarm</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleLoadStarterBundle(['ldr', 'relay', 'led'])}
                    className="px-3 py-2 bg-white/5 hover:bg-white/10 border border-white/10 rounded-xl text-xs text-slate-200 font-semibold transition-all flex items-center gap-1.5"
                  >
                    <span>💡</span>
                    <span>Smart Streetlight</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleLoadStarterBundle(['soil-moisture', 'pump-motor', 'lcd-i2c'])}
                    className="px-3 py-2 bg-white/5 hover:bg-white/10 border border-white/10 rounded-xl text-xs text-slate-200 font-semibold transition-all flex items-center gap-1.5"
                  >
                    <span>🌱</span>
                    <span>Plant Hydration Guard</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleLoadStarterBundle(['ds18b20', 'led', 'buzzer'])}
                    className="px-3 py-2 bg-white/5 hover:bg-white/10 border border-white/10 rounded-xl text-xs text-slate-200 font-semibold transition-all flex items-center gap-1.5"
                  >
                    <span>🌡️</span>
                    <span>Temperature Monitor</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleSelectAllComponents}
                    className="px-3 py-2 bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/30 rounded-xl text-xs text-emerald-300 font-semibold transition-all flex items-center gap-1.5"
                  >
                    <span>🌟</span>
                    <span>Select All 29 Components</span>
                  </button>
                </div>
              </div>
            ) : (
              /* ================= SIMULATION WORKBENCH (ACTIVE COMPONENTS GRID) ================= */
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                
                {/* ================= SENSOR STAGE (Inputs) ================= */}
                {activeSensors.length > 0 && (
                  <div className={cn(
                    "space-y-4",
                    activeActuators.length === 0 ? "lg:col-span-12" : "lg:col-span-5"
                  )}>
                    <div className="flex items-center justify-between text-xs font-bold uppercase tracking-wider text-lab-muted border-b border-white/5 pb-2">
                      <span className="flex items-center gap-1.5 text-orange-400">
                        <Sliders className="w-4 h-4" />
                        Workbench Sensor Stimuli ({activeSensors.length})
                      </span>
                      <span className="text-[10px] font-mono text-slate-500">Pick / Remove anytime</span>
                    </div>

                    {/* 1. DS18B20 Temperature Probe */}
                    {activeComponentIds.has('ds18b20') && (
                      <div className="bg-black/50 border border-lab-border/70 rounded-xl p-4 space-y-3 relative group">
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-2 flex-wrap">
                            <Thermometer className="w-4 h-4 text-orange-400" />
                            <span className="text-xs font-bold text-white uppercase">DS18B20 Probe</span>
                            <PinSelectorBadge 
                              label="1-Wire" 
                              currentPin={customPins['ds18b20'] || 'D2'} 
                              onChangePin={(p) => handleUpdateComponentPin('ds18b20', p)} 
                              compact 
                            />
                          </div>
                          <div className="flex items-center gap-3">
                            <div className="text-right font-mono">
                              <span className="text-base font-bold text-white">{tempC.toFixed(1)}°C</span>
                              <span className="text-xs text-lab-muted ml-1.5">{((tempC * 9/5) + 32).toFixed(1)}°F</span>
                            </div>
                            <button aria-label="Remove DS18B20 from workbench"
                              type="button"
                              onClick={() => handleRemoveFromWorkbench('ds18b20')}
                              className="text-slate-500 hover:text-red-400 p-1 rounded hover:bg-white/10"
                              title="Remove DS18B20 from workbench"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>

                        <input aria-label="Temperature Celsius"
                          type="range"
                          min="10"
                          max="60"
                          step="0.5"
                          value={tempC}
                          onChange={(e) => {
                            setIsAutoSweep(false);
                            setTempC(parseFloat(e.target.value));
                          }}
                          className="w-full accent-orange-500 cursor-pointer h-2 bg-slate-800 rounded-lg appearance-none"
                        />

                        <div className="flex justify-between text-[9px] font-mono text-slate-500 px-1">
                          <span>10°C</span>
                          <span className="text-red-400 font-semibold">20°C (Red)</span>
                          <span className="text-emerald-400 font-semibold">31°C (Green)</span>
                          <span className="text-blue-400 font-semibold">41°C (Blue)</span>
                          <span>60°C</span>
                        </div>

                        <div className="flex items-center justify-between gap-1 text-[10px] font-mono pt-1">
                          {[15, 25, 35, 45, 55].map(deg => (
                            <button
                              key={deg}
                              type="button"
                              onClick={() => {
                                setIsAutoSweep(false);
                                setTempC(deg);
                              }}
                              className={cn(
                                "px-2 py-1 rounded border transition-colors flex-1 text-center",
                                Math.abs(tempC - deg) < 0.3 
                                  ? "bg-lab-accent text-white border-lab-accent font-bold" 
                                  : "bg-white/5 text-slate-300 border-white/10 hover:bg-white/10"
                              )}
                            >
                              {deg}°C
                            </button>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* 2. DHT11 Temp & Humidity Sensor */}
                    {activeComponentIds.has('dht11') && (
                      <div className="bg-black/50 border border-lab-border/70 rounded-xl p-4 space-y-3 relative group">
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-2 flex-wrap">
                            <Thermometer className="w-4 h-4 text-cyan-400" />
                            <span className="text-xs font-bold text-white uppercase">DHT11 Temp & Hum</span>
                            <PinSelectorBadge 
                              label="Pin" 
                              currentPin={customPins['dht11'] || 'D2'} 
                              onChangePin={(p) => handleUpdateComponentPin('dht11', p)} 
                              compact 
                            />
                          </div>
                          <div className="flex items-center gap-2">
                            <span className="font-mono text-xs text-cyan-300">
                              {tempC.toFixed(1)}°C | {humidity}% RH
                            </span>
                            <button aria-label="Remove DHT11 from workbench"
                              type="button"
                              onClick={() => handleRemoveFromWorkbench('dht11')}
                              className="text-slate-500 hover:text-red-400 p-1 rounded hover:bg-white/10"
                              title="Remove DHT11 from workbench"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>

                        <div className="space-y-1">
                          <div className="flex justify-between text-[10px] text-lab-muted font-mono">
                            <span>Temperature</span>
                            <span>{tempC.toFixed(1)}°C</span>
                          </div>
                          <input aria-label="Temperature Celsius"
                            type="range"
                            min="0"
                            max="50"
                            value={tempC}
                            onChange={(e) => setTempC(parseFloat(e.target.value))}
                            className="w-full accent-cyan-500 cursor-pointer h-2 bg-slate-800 rounded-lg appearance-none"
                          />
                        </div>

                        <div className="space-y-1">
                          <div className="flex justify-between text-[10px] text-lab-muted font-mono">
                            <span>Relative Humidity</span>
                            <span>{humidity}%</span>
                          </div>
                          <input aria-label="Humidity percent"
                            type="range"
                            min="20"
                            max="90"
                            value={humidity}
                            onChange={(e) => setHumidity(parseInt(e.target.value, 10))}
                            className="w-full accent-blue-500 cursor-pointer h-2 bg-slate-800 rounded-lg appearance-none"
                          />
                        </div>
                      </div>
                    )}

                    {/* 3. HC-SR04 Ultrasonic Distance Sensor */}
                    {activeComponentIds.has('ultrasonic') && (
                      <div className="bg-black/50 border border-lab-border/70 rounded-xl p-4 space-y-3 relative group">
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-2 flex-wrap">
                            <Radio className="w-4 h-4 text-cyan-400" />
                            <span className="text-xs font-bold text-white uppercase">HC-SR04 Sonar</span>
                            <PinSelectorBadge 
                              label="Trig" 
                              currentPin={customPins['ultrasonic-trig'] || 'D9'} 
                              onChangePin={(p) => handleUpdateComponentPin('ultrasonic-trig', p)} 
                              compact 
                            />
                            <PinSelectorBadge 
                              label="Echo" 
                              currentPin={customPins['ultrasonic-echo'] || 'D10'} 
                              onChangePin={(p) => handleUpdateComponentPin('ultrasonic-echo', p)} 
                              compact 
                            />
                          </div>
                          <div className="flex items-center gap-2">
                            <div className="font-mono text-base font-bold text-cyan-300">
                              {distanceCm} cm
                            </div>
                            <button aria-label="Remove Ultrasonic from workbench"
                              type="button"
                              onClick={() => handleRemoveFromWorkbench('ultrasonic')}
                              className="text-slate-500 hover:text-red-400 p-1 rounded hover:bg-white/10"
                              title="Remove Ultrasonic from workbench"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>

                        <input aria-label="Distance centimetres"
                          type="range"
                          min="2"
                          max="120"
                          value={distanceCm}
                          onChange={(e) => setDistanceCm(parseInt(e.target.value, 10))}
                          className="w-full accent-cyan-500 cursor-pointer h-2 bg-slate-800 rounded-lg appearance-none"
                        />

                        <div className="flex items-center justify-between text-[10px] text-lab-muted font-mono">
                          <span>2 cm (Near)</span>
                          <span className={distanceCm < 15 ? "text-red-400 font-bold" : "text-emerald-400"}>
                            {distanceCm < 15 ? 'Trigger Active (<15cm)' : 'Clear Zone'}
                          </span>
                          <span>120 cm (Far)</span>
                        </div>
                      </div>
                    )}

                    {/* 4. LDR Ambient Light Sensor */}
                    {activeComponentIds.has('ldr') && (
                      <div className="bg-black/50 border border-lab-border/70 rounded-xl p-4 space-y-3 relative group">
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-2 flex-wrap">
                            <Sun className="w-4 h-4 text-amber-400" />
                            <span className="text-xs font-bold text-white uppercase">LDR Light</span>
                            <PinSelectorBadge 
                              label="ADC" 
                              currentPin={customPins['ldr'] || 'A0'} 
                              allowedTypes="analog"
                              onChangePin={(p) => handleUpdateComponentPin('ldr', p)} 
                              compact 
                            />
                          </div>
                          <div className="flex items-center gap-2">
                            <div className="font-mono text-base font-bold text-amber-300">
                              {lightLevel} ADC
                            </div>
                            <button aria-label="Remove LDR from workbench"
                              type="button"
                              onClick={() => handleRemoveFromWorkbench('ldr')}
                              className="text-slate-500 hover:text-red-400 p-1 rounded hover:bg-white/10"
                              title="Remove LDR from workbench"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>

                        <input aria-label="Light level"
                          type="range"
                          min="0"
                          max="1023"
                          value={lightLevel}
                          onChange={(e) => setLightLevel(parseInt(e.target.value, 10))}
                          className="w-full accent-amber-500 cursor-pointer h-2 bg-slate-800 rounded-lg appearance-none"
                        />

                        <div className="flex items-center justify-between text-[10px] text-lab-muted font-mono">
                          <span>0 (Dark)</span>
                          <span className={lightLevel < 400 ? "text-amber-400 font-bold" : "text-slate-400"}>
                            {lightLevel < 400 ? 'Night Mode (<400 ADC)' : 'Daylight'}
                          </span>
                          <span>1023 (Bright)</span>
                        </div>
                      </div>
                    )}

                    {/* 5. Push Button Switch */}
                    {activeComponentIds.has('push-button') && (
                      <div className="bg-black/50 border border-lab-border/70 rounded-xl p-4 space-y-3 relative group">
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-2 flex-wrap">
                            <CircleDot className="w-4 h-4 text-blue-400" />
                            <span>Push Button Switch</span>
                            <PinSelectorBadge 
                              label="Pin" 
                              currentPin={customPins['push-button'] || 'D4'} 
                              onChangePin={(p) => handleUpdateComponentPin('push-button', p)} 
                              compact 
                            />
                          </div>
                          <div className="flex items-center gap-2">
                            <span className="text-[10px] font-mono text-lab-muted">Active LOW</span>
                            <button aria-label="Remove button from workbench"
                              type="button"
                              onClick={() => handleRemoveFromWorkbench('push-button')}
                              className="text-slate-500 hover:text-red-400 p-1 rounded hover:bg-white/10"
                              title="Remove button from workbench"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>

                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onMouseDown={() => setIsButtonPressed(true)}
                            onMouseUp={() => setIsButtonPressed(false)}
                            onTouchStart={() => setIsButtonPressed(true)}
                            onTouchEnd={() => setIsButtonPressed(false)}
                            className={cn(
                              "flex-1 py-3 rounded-xl text-xs font-bold uppercase transition-all shadow-inner border",
                              isButtonPressed || isButtonLatched 
                                ? "bg-blue-600 text-white border-blue-400 scale-[0.98]" 
                                : "bg-white/10 hover:bg-white/15 text-slate-200 border-white/10"
                            )}
                          >
                            {isButtonPressed || isButtonLatched ? 'PRESSED (LOW)' : 'PRESS & HOLD'}
                          </button>

                          <button aria-label="Toggle Latching"
                            type="button"
                            onClick={() => setIsButtonLatched(!isButtonLatched)}
                            className="px-3 py-3 rounded-xl text-xs bg-white/5 border border-white/10 text-lab-muted hover:text-white"
                            title="Toggle Latching"
                          >
                            Latch: {isButtonLatched ? 'ON' : 'OFF'}
                          </button>
                        </div>
                      </div>
                    )}

                    {/* 6. PIR Motion Sensor */}
                    {activeComponentIds.has('pir-sensor') && (
                      <div className="bg-black/50 border border-lab-border/70 rounded-xl p-4 space-y-3 relative group">
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-2 flex-wrap">
                            <Move className="w-4 h-4 text-purple-400" />
                            <span>PIR Motion</span>
                            <PinSelectorBadge 
                              label="Signal" 
                              currentPin={customPins['pir-sensor'] || 'D7'} 
                              onChangePin={(p) => handleUpdateComponentPin('pir-sensor', p)} 
                              compact 
                            />
                          </div>
                          <div className="flex items-center gap-2">
                            <span className="text-[10px] font-mono text-purple-400">
                              {isMotionDetected ? `ACTIVE (${motionTimer}s)` : 'STANDBY'}
                            </span>
                            <button aria-label="Remove PIR sensor"
                              type="button"
                              onClick={() => handleRemoveFromWorkbench('pir-sensor')}
                              className="text-slate-500 hover:text-red-400 p-1 rounded hover:bg-white/10"
                              title="Remove PIR sensor"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => {
                            setIsMotionDetected(true);
                            setMotionTimer(3);
                          }}
                          className={cn(
                            "w-full py-3 rounded-xl text-xs font-bold uppercase transition-all border",
                            isMotionDetected 
                              ? "bg-purple-600 text-white border-purple-400" 
                              : "bg-white/10 hover:bg-white/15 text-slate-200 border-white/10"
                          )}
                        >
                          {isMotionDetected ? 'MOTION DETECTED (HIGH)' : 'TRIGGER MOTION'}
                        </button>
                      </div>
                    )}

                    {/* 7. Soil Moisture Sensor */}
                    {activeComponentIds.has('soil-moisture') && (
                      <div className="bg-black/50 border border-lab-border/70 rounded-xl p-4 space-y-3 relative group">
                        <div className="flex items-center justify-between text-xs font-bold text-white">
                          <span className="flex items-center gap-1.5 flex-wrap">
                            <Sprout className="w-4 h-4 text-emerald-400" />
                            <span>Soil Moisture</span>
                            <PinSelectorBadge 
                              label="ADC" 
                              currentPin={customPins['soil-moisture'] || 'A0'} 
                              allowedTypes="analog"
                              onChangePin={(p) => handleUpdateComponentPin('soil-moisture', p)} 
                              compact 
                            />
                          </span>
                          <div className="flex items-center gap-2">
                            <span className={cn(
                              "font-mono font-bold text-xs",
                              soilMoisture < 35 ? "text-amber-400" : "text-emerald-400"
                            )}>
                              {soilMoisture}% ({soilMoisture < 35 ? 'DRY' : 'WET'})
                            </span>
                            <button aria-label="Remove soil moisture sensor"
                              type="button"
                              onClick={() => handleRemoveFromWorkbench('soil-moisture')}
                              className="text-slate-500 hover:text-red-400 p-1 rounded hover:bg-white/10"
                              title="Remove soil moisture sensor"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>

                        <input aria-label="Soil moisture percent"
                          type="range"
                          min="0"
                          max="100"
                          value={soilMoisture}
                          onChange={(e) => setSoilMoisture(parseInt(e.target.value, 10))}
                          className="w-full accent-emerald-500 cursor-pointer h-2 bg-slate-800 rounded-lg appearance-none"
                        />

                        <div className="flex justify-between text-[10px] text-lab-muted font-mono">
                          <span className="text-amber-400">0% (Dry - Pump Trigger)</span>
                          <span>50%</span>
                          <span className="text-emerald-400">100% (Wet)</span>
                        </div>
                      </div>
                    )}

                    {/* 8. MQ-2 Gas / Smoke Sensor */}
                    {activeComponentIds.has('gas-sensor') && (
                      <div className="bg-black/50 border border-lab-border/70 rounded-xl p-4 space-y-3 relative group">
                        <div className="flex items-center justify-between text-xs font-bold text-white">
                          <span className="flex items-center gap-1.5 flex-wrap">
                            <Flame className="w-4 h-4 text-orange-400" />
                            <span>MQ-2 Gas / Smoke</span>
                            <PinSelectorBadge 
                              label="ADC" 
                              currentPin={customPins['gas-sensor'] || 'A0'} 
                              allowedTypes="analog"
                              onChangePin={(p) => handleUpdateComponentPin('gas-sensor', p)} 
                              compact 
                            />
                          </span>
                          <div className="flex items-center gap-2">
                            <span className={cn(
                              "font-mono font-bold text-xs",
                              gasPpm > 350 ? "text-red-400 animate-pulse" : "text-emerald-400"
                            )}>
                              {gasPpm} PPM
                            </span>
                            <button aria-label="Remove gas sensor"
                              type="button"
                              onClick={() => handleRemoveFromWorkbench('gas-sensor')}
                              className="text-slate-500 hover:text-red-400 p-1 rounded hover:bg-white/10"
                              title="Remove gas sensor"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>

                        <input aria-label="Gas concentration ppm"
                          type="range"
                          min="50"
                          max="800"
                          value={gasPpm}
                          onChange={(e) => setGasPpm(parseInt(e.target.value, 10))}
                          className="w-full accent-orange-500 cursor-pointer h-2 bg-slate-800 rounded-lg appearance-none"
                        />

                        <div className="flex justify-between text-[10px] text-lab-muted font-mono">
                          <span>50 PPM (Clean)</span>
                          <span className="text-red-400 font-semibold">&gt;350 PPM (Alarm)</span>
                          <span>800 PPM</span>
                        </div>
                      </div>
                    )}

                    {/* 9. Water Depth Level Sensor */}
                    {activeComponentIds.has('water-level') && (
                      <div className="bg-black/50 border border-lab-border/70 rounded-xl p-4 space-y-3 relative group">
                        <div className="flex items-center justify-between text-xs font-bold text-white">
                          <span className="flex items-center gap-1.5 flex-wrap">
                            <Droplets className="w-4 h-4 text-blue-400" />
                            <span>Water Level</span>
                            <PinSelectorBadge 
                              label="ADC" 
                              currentPin={customPins['water-level'] || 'A0'} 
                              allowedTypes="analog"
                              onChangePin={(p) => handleUpdateComponentPin('water-level', p)} 
                              compact 
                            />
                          </span>
                          <div className="flex items-center gap-2">
                            <span className="font-mono text-blue-300 text-xs">{waterLevelPercent}%</span>
                            <button
                              type="button"
                              onClick={() => handleRemoveFromWorkbench('water-level')}
                              className="text-slate-500 hover:text-red-400 p-1 rounded hover:bg-white/10"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                        <input aria-label="Water level percent"
                          type="range"
                          min="0"
                          max="100"
                          value={waterLevelPercent}
                          onChange={(e) => setWaterLevelPercent(parseInt(e.target.value, 10))}
                          className="w-full accent-blue-500 cursor-pointer h-2 bg-slate-800 rounded-lg appearance-none"
                        />
                      </div>
                    )}

                    {/* 10. Potentiometer Knob */}
                    {activeComponentIds.has('potentiometer') && (
                      <div className="bg-black/50 border border-lab-border/70 rounded-xl p-4 space-y-3 relative group">
                        <div className="flex items-center justify-between text-xs font-bold text-white">
                          <span className="flex items-center gap-1.5 flex-wrap">
                            <Gauge className="w-4 h-4 text-emerald-400" />
                            <span>Potentiometer</span>
                            <PinSelectorBadge 
                              label="Wiper" 
                              currentPin={customPins['potentiometer'] || 'A1'} 
                              allowedTypes="analog"
                              onChangePin={(p) => handleUpdateComponentPin('potentiometer', p)} 
                              compact 
                            />
                          </span>
                          <div className="flex items-center gap-2">
                            <span className="font-mono text-emerald-300 text-xs">{potentiometerVal} ADC</span>
                            <button
                              type="button"
                              onClick={() => handleRemoveFromWorkbench('potentiometer')}
                              className="text-slate-500 hover:text-red-400 p-1 rounded hover:bg-white/10"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                        <input aria-label="Potentiometer value"
                          type="range"
                          min="0"
                          max="1023"
                          value={potentiometerVal}
                          onChange={(e) => setPotentiometerVal(parseInt(e.target.value, 10))}
                          className="w-full accent-emerald-500 cursor-pointer h-2 bg-slate-800 rounded-lg appearance-none"
                        />
                      </div>
                    )}

                    {/* 11. Analog Joystick */}
                    {activeComponentIds.has('joystick') && (
                      <div className="bg-black/50 border border-lab-border/70 rounded-xl p-4 space-y-3 relative group">
                        <div className="flex items-center justify-between text-xs font-bold text-white">
                          <span className="flex items-center gap-1.5 flex-wrap">
                            <Target className="w-4 h-4 text-purple-400" />
                            <span>2-Axis Joystick</span>
                            <PinSelectorBadge 
                              label="VRx" 
                              currentPin={customPins['joystick-x'] || 'A1'} 
                              allowedTypes="analog"
                              onChangePin={(p) => handleUpdateComponentPin('joystick-x', p)} 
                              compact 
                            />
                            <PinSelectorBadge 
                              label="VRy" 
                              currentPin={customPins['joystick-y'] || 'A2'} 
                              allowedTypes="analog"
                              onChangePin={(p) => handleUpdateComponentPin('joystick-y', p)} 
                              compact 
                            />
                            <PinSelectorBadge 
                              label="SW" 
                              currentPin={customPins['joystick-sw'] || 'D2'} 
                              allowedTypes="digital"
                              onChangePin={(p) => handleUpdateComponentPin('joystick-sw', p)} 
                              compact 
                            />
                          </span>
                          <button
                            type="button"
                            onClick={() => handleRemoveFromWorkbench('joystick')}
                            className="text-slate-500 hover:text-red-400 p-1 rounded hover:bg-white/10"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>

                        <div className="grid grid-cols-2 gap-2">
                          <div>
                            <span className="text-[10px] text-slate-400 font-mono">X Axis ({customPins['joystick-x'] || 'A1'}): {joyX}</span>
                            <input aria-label="Joystick X"
                              type="range"
                              min="0"
                              max="1023"
                              value={joyX}
                              onChange={(e) => setJoyX(parseInt(e.target.value, 10))}
                              className="w-full accent-purple-500 cursor-pointer h-2 bg-slate-800 rounded-lg appearance-none"
                            />
                          </div>
                          <div>
                            <span className="text-[10px] text-slate-400 font-mono">Y Axis ({customPins['joystick-y'] || 'A2'}): {joyY}</span>
                            <input aria-label="Joystick Y"
                              type="range"
                              min="0"
                              max="1023"
                              value={joyY}
                              onChange={(e) => setJoyY(parseInt(e.target.value, 10))}
                              className="w-full accent-purple-500 cursor-pointer h-2 bg-slate-800 rounded-lg appearance-none"
                            />
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => setJoyBtn(!joyBtn)}
                          className={cn(
                            "w-full py-2 rounded-lg text-xs font-bold font-mono transition-all border",
                            joyBtn ? "bg-purple-600 text-white border-purple-400" : "bg-white/5 text-slate-300 border-white/10"
                          )}
                        >
                          Thumb Button ({customPins['joystick-sw'] || 'D2'}): {joyBtn ? 'PRESSED (LOW)' : 'RELEASED (HIGH)'}
                        </button>
                      </div>
                    )}

                    {/* 12. IR Obstacle Proximity Sensor */}
                    {activeComponentIds.has('ir-sensor') && (
                      <div className="bg-black/50 border border-lab-border/70 rounded-xl p-4 space-y-3 relative group">
                        <div className="flex items-center justify-between text-xs font-bold text-white">
                          <span className="flex items-center gap-1.5 flex-wrap">
                            <Eye className="w-4 h-4 text-red-400" />
                            <span>IR Obstacle Sensor</span>
                            <PinSelectorBadge 
                              label="OUT" 
                              currentPin={customPins['ir-sensor'] || 'D8'} 
                              allowedTypes="digital"
                              onChangePin={(p) => handleUpdateComponentPin('ir-sensor', p)} 
                              compact 
                            />
                          </span>
                          <button
                            type="button"
                            onClick={() => handleRemoveFromWorkbench('ir-sensor')}
                            className="text-slate-500 hover:text-red-400 p-1 rounded hover:bg-white/10"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>

                        <button
                          type="button"
                          onClick={() => setIrObstacle(!irObstacle)}
                          className={cn(
                            "w-full py-2.5 rounded-xl text-xs font-bold uppercase transition-all border",
                            irObstacle 
                              ? "bg-red-600 text-white border-red-400" 
                              : "bg-white/10 hover:bg-white/15 text-slate-200 border-white/10"
                          )}
                        >
                          {irObstacle ? 'Obstacle In Front (LOW)' : 'Place Obstacle'}
                        </button>
                      </div>
                    )}

                    {/* 13. MPU6050 6-Axis Gyro / Accelerometer */}
                    {activeComponentIds.has('mpu6050') && (
                      <div className="bg-black/50 border border-lab-border/70 rounded-xl p-4 space-y-3 relative group">
                        <div className="flex items-center justify-between text-xs font-bold text-white">
                          <span className="flex items-center gap-1.5 flex-wrap">
                            <Compass className="w-4 h-4 text-cyan-400" />
                            <span>MPU6050 Gyro & Accel</span>
                            <PinSelectorBadge 
                              label="SDA" 
                              currentPin={customPins['mpu6050-sda'] || 'A4'} 
                              onChangePin={(p) => handleUpdateComponentPin('mpu6050-sda', p)} 
                              compact 
                            />
                            <PinSelectorBadge 
                              label="SCL" 
                              currentPin={customPins['mpu6050-scl'] || 'A5'} 
                              onChangePin={(p) => handleUpdateComponentPin('mpu6050-scl', p)} 
                              compact 
                            />
                          </span>
                          <button
                            type="button"
                            onClick={() => handleRemoveFromWorkbench('mpu6050')}
                            className="text-slate-500 hover:text-red-400 p-1 rounded hover:bg-white/10"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>

                        <div className="grid grid-cols-2 gap-2">
                          <div>
                            <span className="text-[10px] text-slate-400 font-mono">Pitch: {accelPitch}°</span>
                            <input aria-label="Accelerometer pitch degrees"
                              type="range"
                              min="-90"
                              max="90"
                              value={accelPitch}
                              onChange={(e) => setAccelPitch(parseInt(e.target.value, 10))}
                              className="w-full accent-cyan-500 cursor-pointer h-2 bg-slate-800 rounded-lg appearance-none"
                            />
                          </div>
                          <div>
                            <span className="text-[10px] text-slate-400 font-mono">Roll: {accelRoll}°</span>
                            <input aria-label="Accelerometer roll degrees"
                              type="range"
                              min="-90"
                              max="90"
                              value={accelRoll}
                              onChange={(e) => setAccelRoll(parseInt(e.target.value, 10))}
                              className="w-full accent-cyan-500 cursor-pointer h-2 bg-slate-800 rounded-lg appearance-none"
                            />
                          </div>
                        </div>
                      </div>
                    )}

                    {/* 14. TCS3200 Color Sensor */}
                    {activeComponentIds.has('color-sensor') && (
                      <div className="bg-black/50 border border-lab-border/70 rounded-xl p-4 space-y-3 relative group">
                        <div className="flex items-center justify-between text-xs font-bold text-white">
                          <span className="flex items-center gap-1.5 flex-wrap">
                            <Palette className="w-4 h-4 text-pink-400" />
                            <span>TCS3200 Color Sensor</span>
                            <PinSelectorBadge 
                              label="OUT" 
                              currentPin={customPins['color-sensor'] || 'D8'} 
                              allowedTypes="digital"
                              onChangePin={(p) => handleUpdateComponentPin('color-sensor', p)} 
                              compact 
                            />
                          </span>
                          <button
                            type="button"
                            onClick={() => handleRemoveFromWorkbench('color-sensor')}
                            className="text-slate-500 hover:text-red-400 p-1 rounded hover:bg-white/10"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>

                        <div className="flex items-center gap-2">
                          {(['Red', 'Green', 'Blue', 'Yellow', 'White', 'Black'] as const).map(color => (
                            <button
                              key={color}
                              type="button"
                              onClick={() => setColorDetected(color)}
                              className={cn(
                                "flex-1 py-1.5 rounded-lg text-[10px] font-bold border transition-all",
                                colorDetected === color 
                                  ? "ring-2 ring-white border-white scale-105" 
                                  : "opacity-60 hover:opacity-100"
                              )}
                              style={{
                                backgroundColor: color === 'Black' ? '#18181b' : color.toLowerCase(),
                                color: color === 'White' || color === 'Yellow' ? '#000' : '#fff'
                              }}
                            >
                              {color}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* 15. Rotary Encoder */}
                    {activeComponentIds.has('rotary-encoder') && (
                      <div className="bg-black/50 border border-lab-border/70 rounded-xl p-4 space-y-3 relative group">
                        <div className="flex items-center justify-between text-xs font-bold text-white">
                          <span className="flex items-center gap-1.5 flex-wrap">
                            <Settings2 className="w-4 h-4 text-emerald-400" />
                            <span>Rotary Encoder</span>
                            <PinSelectorBadge 
                              label="CLK" 
                              currentPin={customPins['encoder-clk'] || 'D2'} 
                              allowedTypes="digital"
                              onChangePin={(p) => handleUpdateComponentPin('encoder-clk', p)} 
                              compact 
                            />
                            <PinSelectorBadge 
                              label="DT" 
                              currentPin={customPins['encoder-dt'] || 'D3'} 
                              allowedTypes="digital"
                              onChangePin={(p) => handleUpdateComponentPin('encoder-dt', p)} 
                              compact 
                            />
                            <PinSelectorBadge 
                              label="SW" 
                              currentPin={customPins['encoder-sw'] || 'D4'} 
                              allowedTypes="digital"
                              onChangePin={(p) => handleUpdateComponentPin('encoder-sw', p)} 
                              compact 
                            />
                          </span>
                          <button
                            type="button"
                            onClick={() => handleRemoveFromWorkbench('rotary-encoder')}
                            className="text-slate-500 hover:text-red-400 p-1 rounded hover:bg-white/10"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>

                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setEncoderVal(prev => Math.max(0, prev - 1))}
                            className="px-3 py-2 bg-white/10 hover:bg-white/15 text-white rounded-lg text-xs font-bold font-mono"
                          >
                            - Step (CCW)
                          </button>
                          <input aria-label="Encoder value"
                            type="range"
                            min="0"
                            max="100"
                            value={encoderVal}
                            onChange={(e) => setEncoderVal(parseInt(e.target.value, 10))}
                            className="flex-1 accent-emerald-500 cursor-pointer h-2 bg-slate-800 rounded-lg appearance-none"
                          />
                          <button
                            type="button"
                            onClick={() => setEncoderVal(prev => Math.min(100, prev + 1))}
                            className="px-3 py-2 bg-white/10 hover:bg-white/15 text-white rounded-lg text-xs font-bold font-mono"
                          >
                            + Step (CW)
                          </button>
                        </div>
                      </div>
                    )}

                    {/* 16. 4x4 Matrix Keypad */}
                    {activeComponentIds.has('keypad') && (
                      <div className="bg-black/50 border border-lab-border/70 rounded-xl p-4 space-y-3 relative group">
                        <div className="flex items-center justify-between text-xs font-bold text-white">
                          <span className="flex items-center gap-1.5">
                            <Keyboard className="w-4 h-4 text-blue-400" />
                            <span>4x4 Matrix Keypad (D2-D9)</span>
                          </span>
                          <button
                            type="button"
                            onClick={() => handleRemoveFromWorkbench('keypad')}
                            className="text-slate-500 hover:text-red-400 p-1 rounded hover:bg-white/10"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>

                        <div className="grid grid-cols-4 gap-1.5">
                          {['1','2','3','A','4','5','6','B','7','8','9','C','*','0','#','D'].map(key => (
                            <button
                              key={key}
                              type="button"
                              onClick={() => handleKeypadPress(key)}
                              className="py-2 bg-white/5 hover:bg-white/15 active:bg-blue-600 text-white rounded font-mono font-bold text-xs border border-white/10"
                            >
                              {key}
                            </button>
                          ))}
                        </div>

                        {keypadBuffer && (
                          <div className="flex items-center justify-between text-xs font-mono">
                            <span className="text-blue-300">Buffer: {keypadBuffer}</span>
                            <button
                              type="button"
                              onClick={() => setKeypadBuffer('')}
                              className="text-[10px] text-lab-muted hover:text-white underline"
                            >
                              Clear Buffer
                            </button>
                          </div>
                        )}
                      </div>
                    )}

                    {/* 17. HC-05 Bluetooth Serial Module */}
                    {activeComponentIds.has('hc-05') && (
                      <div className="bg-black/50 border border-lab-border/70 rounded-xl p-4 space-y-3 relative group">
                        <div className="flex items-center justify-between text-xs font-bold text-white">
                          <span className="flex items-center gap-1.5 flex-wrap">
                            <Bluetooth className="w-4 h-4 text-blue-400" />
                            <span>HC-05 Bluetooth</span>
                            <PinSelectorBadge 
                              label="RX" 
                              currentPin={customPins['hc05-rx'] || 'D10'} 
                              onChangePin={(p) => handleUpdateComponentPin('hc05-rx', p)} 
                              compact 
                            />
                            <PinSelectorBadge 
                              label="TX" 
                              currentPin={customPins['hc05-tx'] || 'D11'} 
                              onChangePin={(p) => handleUpdateComponentPin('hc05-tx', p)} 
                              compact 
                            />
                          </span>
                          <button
                            type="button"
                            onClick={() => handleRemoveFromWorkbench('hc-05')}
                            className="text-slate-500 hover:text-red-400 p-1 rounded hover:bg-white/10"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>

                        <div className="bg-black/60 rounded p-2 text-[10px] font-mono text-slate-300 space-y-0.5 max-h-16 overflow-y-auto">
                          {bluetoothLog.map((log, i) => (
                            <div key={i}>{log}</div>
                          ))}
                        </div>

                        <div className="flex items-center gap-1.5">
                          <input aria-label="Send command..."
                            type="text"
                            placeholder="Send command..."
                            value={bluetoothInput}
                            onChange={(e) => setBluetoothInput(e.target.value)}
                            onKeyDown={(e) => e.key === 'Enter' && handleBluetoothSend()}
                            className="flex-1 bg-black/40 border border-lab-border rounded-lg px-2.5 py-1.5 text-xs text-white"
                          />
                          <button
                            type="button"
                            onClick={() => handleBluetoothSend()}
                            className="px-3 py-1.5 bg-blue-600 hover:bg-blue-500 text-white rounded-lg text-xs font-bold"
                          >
                            Send
                          </button>
                        </div>
                      </div>
                    )}

                    {/* 18. Custom Sensors */}
                    {customComponentIds.map(compId => (
                      <div key={compId} className="bg-purple-950/20 border border-purple-500/30 rounded-xl p-4 space-y-2 relative group">
                        <div className="flex items-center justify-between text-xs font-bold text-purple-200">
                          <span className="flex items-center gap-1.5">
                            <Sparkles className="w-4 h-4 text-purple-400" />
                            Custom: {compId.toUpperCase()}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleRemoveFromWorkbench(compId)}
                            className="text-slate-500 hover:text-red-400 p-1 rounded hover:bg-white/10"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>

                        <button
                          type="button"
                          onClick={() => setCustomSensorVals(prev => ({ ...prev, [compId]: !prev[compId] }))}
                          className="w-full py-2 bg-purple-600/30 hover:bg-purple-600/50 border border-purple-500/40 rounded-lg text-xs font-bold text-white"
                        >
                          Toggle State: {customSensorVals[compId] ? 'HIGH (1)' : 'LOW (0)'}
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                {/* ================= ACTUATOR STAGE (Outputs) ================= */}
                {activeActuators.length > 0 && (
                  <div className={cn(
                    "space-y-4",
                    activeSensors.length === 0 ? "lg:col-span-12" : "lg:col-span-7"
                  )}>
                    <div className="flex items-center justify-between text-xs font-bold uppercase tracking-wider text-lab-muted border-b border-white/5 pb-2">
                      <span className="flex items-center gap-1.5 text-lab-accent">
                        <Zap className="w-4 h-4" />
                        Workbench Actuators ({activeActuators.length})
                      </span>
                      <span className="text-[10px] font-mono text-slate-500">Live Hardware Response</span>
                    </div>

                    {/* 1. Multi-LED Bench */}
                    {activeComponentIds.has('led') && leds.length > 0 && (
                      <div className="bg-black/50 border border-lab-border/70 rounded-xl p-5 space-y-4 relative group">
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-2">
                            <Zap className="w-4 h-4 text-yellow-400" />
                            <span className="text-xs font-bold text-white uppercase">
                              {leds.length}-Stage LEDs ({leds.map(l => l.color).join(', ')})
                            </span>
                            <span className={cn(
                              "text-[9px] font-mono px-1.5 py-0.5 rounded font-bold uppercase",
                              codeMentionedIds.has('led') 
                                ? "bg-blue-500/20 text-blue-300 border border-blue-500/30" 
                                : "bg-lab-accent/15 text-lab-accent border border-lab-accent/30"
                            )}>
                              {codeMentionedIds.has('led') ? '⚡ Code-Driven' : '🎮 Sandbox Control'}
                            </span>
                          </div>
                          <button aria-label="Remove LEDs from workbench"
                            type="button"
                            onClick={() => handleRemoveFromWorkbench('led')}
                            className="text-slate-500 hover:text-red-400 p-1 rounded hover:bg-white/10"
                            title="Remove LEDs from workbench"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>

                        <div className={cn(
                          "grid gap-4",
                          leds.length === 1 ? "grid-cols-1" : leds.length === 2 ? "grid-cols-2" : "grid-cols-3"
                        )}>
                          {leds.map((led) => {
                            const isOn = !!actuatorStates.leds[led.id];

                            return (
                              <div
                                key={led.id}
                                className={cn(
                                  "relative flex flex-col items-center p-4 rounded-xl border transition-all duration-300",
                                  isOn ? "bg-black/90 shadow-lg" : "bg-black/30 border-white/5 opacity-70"
                                )}
                                style={{
                                  borderColor: isOn ? led.hexColor : 'rgba(255,255,255,0.08)',
                                  boxShadow: isOn ? `0 0 25px ${led.glowColor}` : 'none'
                                }}
                              >
                                <div className="flex items-center justify-between w-full text-[10px] font-mono mb-2 text-lab-muted">
                                  <PinSelectorBadge
                                    label={led.color}
                                    currentPin={led.pinName}
                                    allowedTypes="digital"
                                    onChangePin={(p) => handleUpdateComponentPin(led.color === 'Red' ? 'led' : `led-${led.color.toLowerCase()}`, p)}
                                    compact
                                    title={`Click to customize ${led.color} LED pin (currently ${led.pinName})`}
                                  />
                                  <span className={cn("font-bold uppercase", isOn ? "text-white" : "text-slate-600")}>
                                    {isOn ? 'HIGH (5V)' : 'LOW (0V)'}
                                  </span>
                                </div>

                                {/* 3D Physical LED Lens */}
                                <div className="relative my-2 flex flex-col items-center">
                                  {isOn && (
                                    <div
                                      className="absolute -top-3 w-20 h-20 rounded-full blur-xl pointer-events-none animate-pulse"
                                      style={{ backgroundColor: led.glowColor }}
                                    />
                                  )}
                                  <div
                                    className="relative w-12 h-14 rounded-t-full rounded-b-md border transition-all shadow-inner flex flex-col items-center pt-1.5 cursor-pointer"
                                    onClick={() => {
                                      if (!codeMentionedIds.has('led')) {
                                        setManualLedStates(prev => ({ ...prev, [led.id]: !prev[led.id] }));
                                      }
                                    }}
                                    title={!codeMentionedIds.has('led') ? "Click to toggle LED ON/OFF in sandbox mode" : undefined}
                                    style={{
                                      backgroundColor: isOn ? led.hexColor : led.unlitColor,
                                      borderColor: isOn ? '#ffffff' : 'rgba(255,255,255,0.2)',
                                      boxShadow: isOn 
                                        ? `inset 0 2px 6px rgba(255,255,255,0.8), 0 0 16px ${led.hexColor}` 
                                        : 'inset 0 2px 4px rgba(0,0,0,0.6)'
                                    }}
                                  >
                                    <div className="w-4 h-2 bg-white/70 rounded-full blur-[0.5px]" />
                                  </div>
                                  <div 
                                    className="w-14 h-2 rounded-sm border-t border-white/20 -mt-0.5"
                                    style={{ backgroundColor: isOn ? led.hexColor : led.unlitColor }}
                                  />
                                  <div className="flex items-center gap-3 mt-1">
                                    <div className="w-0.5 h-3.5 bg-slate-400" />
                                    <div className="w-0.5 h-3 bg-slate-500" />
                                  </div>
                                </div>

                                <div className="text-center mt-1 w-full">
                                  <div className="text-xs font-bold text-white flex items-center justify-center gap-1.5">
                                    <span className="w-2 h-2 rounded-full" style={{ backgroundColor: led.hexColor }} />
                                    <span>{led.name}</span>
                                  </div>
                                  {!codeMentionedIds.has('led') && (
                                    <button
                                      type="button"
                                      onClick={() => setManualLedStates(prev => ({ ...prev, [led.id]: !prev[led.id] }))}
                                      className="mt-2 w-full py-1 text-[10px] font-bold rounded-lg bg-white/10 hover:bg-white/20 text-white transition-all flex items-center justify-center gap-1"
                                    >
                                      <span>{isOn ? 'Turn OFF' : 'Turn ON'}</span>
                                    </button>
                                  )}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {/* 2. SG90 Servo Motor */}
                    {activeComponentIds.has('servo-motor') && (
                      <div className="bg-black/50 border border-lab-border/70 rounded-xl p-4 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-4 relative group">
                        <div className="flex-1">
                          <div className="flex items-center gap-2 text-xs font-bold text-white mb-1 flex-wrap">
                            <RotateCcw className="w-4 h-4 text-blue-400" />
                            <span>SG90 Servo Position</span>
                            <PinSelectorBadge 
                              label="PWM" 
                              currentPin={customPins['servo-motor'] || 'D6'} 
                              allowedTypes="pwm"
                              onChangePin={(p) => handleUpdateComponentPin('servo-motor', p)} 
                              compact 
                              title="Click to customize Servo PWM signal pin"
                            />
                            <span className={cn(
                              "text-[9px] font-mono px-1.5 py-0.5 rounded font-bold uppercase",
                              codeMentionedIds.has('servo-motor') 
                                ? "bg-blue-500/20 text-blue-300 border border-blue-500/30" 
                                : "bg-lab-accent/15 text-lab-accent border border-lab-accent/30"
                            )}>
                              {codeMentionedIds.has('servo-motor') ? '⚡ Code-Driven' : '🎮 Sandbox Slider'}
                            </span>
                          </div>
                          <div className="text-xl font-bold font-mono text-blue-400">
                            {actuatorStates.servoAngle}°
                          </div>
                          <div className="text-[10px] font-mono text-lab-muted mt-0.5">
                            {codeMentionedIds.has('servo-motor') 
                              ? `Pin ${customPins['servo-motor'] || 'D6'} | Command: servo.write(${actuatorStates.servoAngle})`
                              : `Pin ${customPins['servo-motor'] || 'D6'} | Adjust slider or angle presets below`}
                          </div>

                          {!codeMentionedIds.has('servo-motor') && (
                            <div className="mt-2.5 space-y-1.5 max-w-xs">
                              <input aria-label="Servo angle degrees"
                                type="range"
                                min="0"
                                max="180"
                                value={manualServoAngle}
                                onChange={(e) => setManualServoAngle(parseInt(e.target.value, 10))}
                                className="w-full accent-blue-500 cursor-pointer h-2 bg-slate-800 rounded-lg appearance-none"
                              />
                              <div className="flex items-center gap-1 text-[10px] font-mono">
                                {[0, 45, 90, 135, 180].map(ang => (
                                  <button
                                    key={ang}
                                    type="button"
                                    onClick={() => setManualServoAngle(ang)}
                                    className={cn(
                                      "px-1.5 py-0.5 rounded font-bold transition-all",
                                      manualServoAngle === ang ? "bg-blue-600 text-white" : "bg-white/5 hover:bg-white/10 text-slate-300"
                                    )}
                                  >
                                    {ang}°
                                  </button>
                                ))}
                              </div>
                            </div>
                          )}
                        </div>

                        <div className="flex items-center gap-3 self-end sm:self-center">
                          <div className="w-24 h-24 bg-blue-950/40 border border-blue-500/20 rounded-xl flex items-center justify-center">
                            <div className="w-14 h-16 bg-blue-600 rounded-md border border-blue-400 flex items-center justify-center relative">
                              <motion.div
                                animate={{ rotate: actuatorStates.servoAngle - 90 }}
                                transition={{ type: "spring", stiffness: 120, damping: 15 }}
                                className="w-2 h-14 bg-white rounded-full origin-center shadow-md absolute"
                              />
                            </div>
                          </div>
                          <button aria-label="Remove servo from workbench"
                            type="button"
                            onClick={() => handleRemoveFromWorkbench('servo-motor')}
                            className="text-slate-500 hover:text-red-400 p-1 rounded hover:bg-white/10"
                            title="Remove servo from workbench"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    )}

                    {/* 3. DC Motor / Fan */}
                    {activeComponentIds.has('dc-motor') && (
                      <div className="bg-black/50 border border-lab-border/70 rounded-xl p-4 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-4 relative group">
                        <div className="flex-1">
                          <div className="flex items-center gap-2 text-xs font-bold text-white mb-1 flex-wrap">
                            <RotateCw className="w-4 h-4 text-amber-400" />
                            <span>DC Motor Output</span>
                            <PinSelectorBadge 
                              label="ENA" 
                              currentPin={customPins['dc-motor'] || 'D5'} 
                              allowedTypes="pwm"
                              onChangePin={(p) => handleUpdateComponentPin('dc-motor', p)} 
                              compact 
                              title="Click to customize DC motor speed pin (ENA)"
                            />
                            <span className={cn(
                              "text-[9px] font-mono px-1.5 py-0.5 rounded font-bold uppercase",
                              codeMentionedIds.has('dc-motor') 
                                ? "bg-blue-500/20 text-blue-300 border border-blue-500/30" 
                                : "bg-lab-accent/15 text-lab-accent border border-lab-accent/30"
                            )}>
                              {codeMentionedIds.has('dc-motor') ? '⚡ Code-Driven' : '🎮 Sandbox Control'}
                            </span>
                          </div>
                          <div className="text-xl font-bold font-mono text-amber-400">
                            {actuatorStates.motorSpeed} PWM ({actuatorStates.motorDirection})
                          </div>
                          <div className="text-[10px] font-mono text-lab-muted mt-1">
                            Driver: L298N / ENA Pin {customPins['dc-motor'] || 'D5'}
                          </div>

                          {!codeMentionedIds.has('dc-motor') && (
                            <div className="mt-2.5 space-y-1.5 max-w-xs">
                              <input aria-label="Motor speed"
                                type="range"
                                min="0"
                                max="255"
                                value={manualMotorSpeed}
                                onChange={(e) => setManualMotorSpeed(parseInt(e.target.value, 10))}
                                className="w-full accent-amber-500 cursor-pointer h-2 bg-slate-800 rounded-lg appearance-none"
                              />
                              <div className="flex items-center gap-1 text-[10px] font-mono">
                                {[0, 100, 180, 255].map(spd => (
                                  <button
                                    key={spd}
                                    type="button"
                                    onClick={() => setManualMotorSpeed(spd)}
                                    className={cn(
                                      "px-1.5 py-0.5 rounded font-bold transition-all",
                                      manualMotorSpeed === spd ? "bg-amber-600 text-white" : "bg-white/5 hover:bg-white/10 text-slate-300"
                                    )}
                                  >
                                    {spd === 0 ? 'Stop' : `${spd}`}
                                  </button>
                                ))}
                              </div>
                            </div>
                          )}
                        </div>

                        <div className="flex items-center gap-3 self-end sm:self-center">
                          <div className="w-20 h-20 bg-black/60 border border-white/10 rounded-full flex items-center justify-center">
                            <div className={cn(
                              "w-14 h-14 rounded-full border-2 border-dashed border-amber-400/60 flex items-center justify-center",
                              actuatorStates.motorSpeed > 0 && "animate-spin"
                            )}
                            style={{
                              animationDuration: actuatorStates.motorSpeed > 0 
                                ? `${Math.max(0.15, 1.2 - (actuatorStates.motorSpeed / 255))}s` 
                                : '0s'
                            }}
                            >
                              <div className="w-12 h-1.5 bg-amber-400 rounded-full" />
                              <div className="w-1.5 h-12 bg-amber-400 rounded-full absolute" />
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleRemoveFromWorkbench('dc-motor')}
                            className="text-slate-500 hover:text-red-400 p-1 rounded hover:bg-white/10"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    )}

                    {/* 4. Submersible Water Pump */}
                    {activeComponentIds.has('pump-motor') && (
                      <div className="bg-black/50 border border-lab-border/70 rounded-xl p-4 flex items-center justify-between relative group">
                        <div>
                          <div className="flex items-center gap-2 text-xs font-bold text-white mb-1 flex-wrap">
                            <Waves className="w-4 h-4 text-cyan-400" />
                            <span>Submersible Water Pump</span>
                            <PinSelectorBadge 
                              label="Signal" 
                              currentPin={customPins['pump-motor'] || 'D5'} 
                              allowedTypes="digital"
                              onChangePin={(p) => handleUpdateComponentPin('pump-motor', p)} 
                              compact 
                              title="Click to customize Pump trigger pin"
                            />
                            <span className={cn(
                              "text-[9px] font-mono px-1.5 py-0.5 rounded font-bold uppercase",
                              codeMentionedIds.has('pump-motor') 
                                ? "bg-blue-500/20 text-blue-300 border border-blue-500/30" 
                                : "bg-lab-accent/15 text-lab-accent border border-lab-accent/30"
                            )}>
                              {codeMentionedIds.has('pump-motor') ? '⚡ Code-Driven' : '🎮 Sandbox'}
                            </span>
                          </div>
                          <div className={cn(
                            "text-base font-bold font-mono",
                            actuatorStates.pumpActive ? "text-cyan-300 animate-pulse" : "text-slate-500"
                          )}>
                            {actuatorStates.pumpActive ? 'PUMPING WATER (1.2 L/min)' : 'OFF / IDLE'}
                          </div>
                          <div className="text-[10px] font-mono text-lab-muted mt-1">
                            Relay / Driver Pin {customPins['pump-motor'] || 'D5'}
                          </div>

                          {!codeMentionedIds.has('pump-motor') && (
                            <button
                              type="button"
                              onClick={() => setManualPumpActive(prev => !prev)}
                              className="mt-2 px-3 py-1 bg-cyan-600/20 hover:bg-cyan-600/30 text-cyan-300 border border-cyan-500/30 rounded-lg text-xs font-bold transition-all"
                            >
                              {actuatorStates.pumpActive ? 'Turn Pump OFF' : 'Turn Pump ON'}
                            </button>
                          )}
                        </div>

                        <div className="flex items-center gap-3">
                          <div className={cn(
                            "w-14 h-14 rounded-xl border-2 flex items-center justify-center transition-all",
                            actuatorStates.pumpActive 
                              ? "bg-cyan-500/20 border-cyan-400 text-cyan-300 shadow-lg shadow-cyan-500/30" 
                              : "bg-black/60 border-white/10 text-slate-600"
                          )}>
                            <Waves className={cn("w-7 h-7", actuatorStates.pumpActive && "animate-bounce")} />
                          </div>
                          <button
                            type="button"
                            onClick={() => handleRemoveFromWorkbench('pump-motor')}
                            className="text-slate-500 hover:text-red-400 p-1 rounded hover:bg-white/10"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    )}

                    {/* 5. Piezo Acoustic Buzzer */}
                    {activeComponentIds.has('buzzer') && (
                      <div className="bg-black/50 border border-lab-border/70 rounded-xl p-4 flex items-center justify-between relative group">
                        <div>
                          <div className="flex items-center gap-2 text-xs font-bold text-white mb-1 flex-wrap">
                            <Bell className="w-4 h-4 text-yellow-400" />
                            <span>Piezo Acoustic Buzzer</span>
                            <PinSelectorBadge 
                              label="Signal" 
                              currentPin={customPins['buzzer'] || 'D8'} 
                              allowedTypes="digital"
                              onChangePin={(p) => handleUpdateComponentPin('buzzer', p)} 
                              compact 
                              title="Click to customize Piezo Buzzer pin"
                            />
                            <span className={cn(
                              "text-[9px] font-mono px-1.5 py-0.5 rounded font-bold uppercase",
                              codeMentionedIds.has('buzzer') 
                                ? "bg-blue-500/20 text-blue-300 border border-blue-500/30" 
                                : "bg-lab-accent/15 text-lab-accent border border-lab-accent/30"
                            )}>
                              {codeMentionedIds.has('buzzer') ? '⚡ Code-Driven' : '🎮 Sandbox'}
                            </span>
                          </div>
                          <div className={cn(
                            "text-base font-bold font-mono",
                            actuatorStates.buzzerActive ? "text-red-400 animate-pulse" : "text-slate-500"
                          )}>
                            {actuatorStates.buzzerActive ? `BEEPING! (${actuatorStates.buzzerFrequency} Hz)` : 'IDLE (0V)'}
                          </div>
                          <div className="text-[10px] font-mono text-lab-muted mt-1">
                            Pin {customPins['buzzer'] || 'D8'} | Digital Alert
                          </div>

                          {!codeMentionedIds.has('buzzer') && (
                            <button
                              type="button"
                              onMouseDown={() => setManualBuzzerActive(true)}
                              onMouseUp={() => setManualBuzzerActive(false)}
                              onTouchStart={() => setManualBuzzerActive(true)}
                              onTouchEnd={() => setManualBuzzerActive(false)}
                              className="mt-2 px-3 py-1 bg-yellow-500/20 hover:bg-yellow-500/30 text-yellow-300 border border-yellow-500/30 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 select-none"
                            >
                              <Volume2 className="w-3.5 h-3.5" />
                              <span>Hold to Beep</span>
                            </button>
                          )}
                        </div>

                        <div className="flex items-center gap-3">
                          <div className={cn(
                            "w-14 h-14 rounded-full border-2 flex items-center justify-center transition-all",
                            actuatorStates.buzzerActive 
                              ? "bg-red-500/20 border-red-500 text-red-400 scale-105 shadow-lg shadow-red-500/20 animate-pulse" 
                              : "bg-black/60 border-white/10 text-slate-600"
                          )}>
                            <Volume2 className="w-6 h-6" />
                          </div>
                          <button
                            type="button"
                            onClick={() => handleRemoveFromWorkbench('buzzer')}
                            className="text-slate-500 hover:text-red-400 p-1 rounded hover:bg-white/10"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    )}

                    {/* 6. 5V Relay Switch */}
                    {activeComponentIds.has('relay') && (
                      <div className="bg-black/50 border border-lab-border/70 rounded-xl p-4 flex items-center justify-between relative group">
                        <div>
                          <div className="flex items-center gap-2 text-xs font-bold text-white mb-1 flex-wrap">
                            <Zap className="w-4 h-4 text-cyan-400" />
                            <span>5V Relay Module</span>
                            <PinSelectorBadge 
                              label="IN" 
                              currentPin={customPins['relay'] || 'D7'} 
                              allowedTypes="digital"
                              onChangePin={(p) => handleUpdateComponentPin('relay', p)} 
                              compact 
                              title="Click to customize Relay IN pin"
                            />
                            <span className={cn(
                              "text-[9px] font-mono px-1.5 py-0.5 rounded font-bold uppercase",
                              codeMentionedIds.has('relay') 
                                ? "bg-blue-500/20 text-blue-300 border border-blue-500/30" 
                                : "bg-lab-accent/15 text-lab-accent border border-lab-accent/30"
                            )}>
                              {codeMentionedIds.has('relay') ? '⚡ Code-Driven' : '🎮 Sandbox'}
                            </span>
                          </div>
                          <div className="text-base font-bold font-mono text-cyan-300">
                            {actuatorStates.relayEnergized ? 'NO Contact: CLOSED' : 'NC Contact: OPEN'}
                          </div>
                          <div className="text-[10px] font-mono text-lab-muted mt-1">
                            Pin {customPins['relay'] || 'D7'} | Optocoupler Protected
                          </div>

                          {!codeMentionedIds.has('relay') && (
                            <button
                              type="button"
                              onClick={() => setManualRelayEnergized(prev => !prev)}
                              className="mt-2 px-3 py-1 bg-cyan-600/20 hover:bg-cyan-600/30 text-cyan-300 border border-cyan-500/30 rounded-lg text-xs font-bold transition-all"
                            >
                              {actuatorStates.relayEnergized ? 'De-energize Relay' : 'Click to Energize Relay'}
                            </button>
                          )}
                        </div>

                        <div className="flex items-center gap-3">
                          <div className={cn(
                            "px-3 py-2 rounded-lg border font-mono text-xs font-bold uppercase transition-all",
                            actuatorStates.relayEnergized 
                              ? "bg-cyan-600 text-white border-cyan-400 shadow-cyan-500/20" 
                              : "bg-blue-950/40 text-slate-400 border-white/10"
                          )}>
                            {actuatorStates.relayEnergized ? 'CLICK! ENERGIZED' : 'DE-ENERGIZED'}
                          </div>
                          <button
                            type="button"
                            onClick={() => handleRemoveFromWorkbench('relay')}
                            className="text-slate-500 hover:text-red-400 p-1 rounded hover:bg-white/10"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    )}

                    {/* 7. Laser Diode Module */}
                    {activeComponentIds.has('laser') && (
                      <div className="bg-black/50 border border-lab-border/70 rounded-xl p-4 flex items-center justify-between relative group">
                        <div>
                          <div className="flex items-center gap-2 text-xs font-bold text-white mb-1 flex-wrap">
                            <Target className="w-4 h-4 text-red-500" />
                            <span>Laser Diode Module</span>
                            <PinSelectorBadge 
                              label="Signal" 
                              currentPin={customPins['laser'] || 'D7'} 
                              allowedTypes="digital"
                              onChangePin={(p) => handleUpdateComponentPin('laser', p)} 
                              compact 
                              title="Click to customize Laser trigger pin"
                            />
                            <span className={cn(
                              "text-[9px] font-mono px-1.5 py-0.5 rounded font-bold uppercase",
                              codeMentionedIds.has('laser') 
                                ? "bg-blue-500/20 text-blue-300 border border-blue-500/30" 
                                : "bg-lab-accent/15 text-lab-accent border border-lab-accent/30"
                            )}>
                              {codeMentionedIds.has('laser') ? '⚡ Code-Driven' : '🎮 Sandbox'}
                            </span>
                          </div>
                          <div className={cn(
                            "text-base font-bold font-mono",
                            actuatorStates.laserActive ? "text-red-400 animate-pulse" : "text-slate-500"
                          )}>
                            {actuatorStates.laserActive ? 'BEAM EMITTING (650nm Red)' : 'BEAM OFF'}
                          </div>
                          <div className="text-[10px] font-mono text-lab-muted mt-1">
                            Pin {customPins['laser'] || 'D7'} | Collimated Beam
                          </div>

                          {!codeMentionedIds.has('laser') && (
                            <button
                              type="button"
                              onClick={() => setManualLaserActive(prev => !prev)}
                              className="mt-2 px-3 py-1 bg-red-600/20 hover:bg-red-600/30 text-red-300 border border-red-500/30 rounded-lg text-xs font-bold transition-all"
                            >
                              {actuatorStates.laserActive ? 'Turn Laser OFF' : 'Turn Laser ON'}
                            </button>
                          )}
                        </div>

                        <div className="flex items-center gap-3">
                          <div className={cn(
                            "w-12 h-12 rounded-xl border flex items-center justify-center transition-all",
                            actuatorStates.laserActive 
                              ? "bg-red-600/30 border-red-500 text-red-400 shadow-lg shadow-red-500/50" 
                              : "bg-black/60 border-white/10 text-slate-600"
                          )}>
                            <Target className="w-6 h-6" />
                          </div>
                          <button
                            type="button"
                            onClick={() => handleRemoveFromWorkbench('laser')}
                            className="text-slate-500 hover:text-red-400 p-1 rounded hover:bg-white/10"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    )}

                    {/* 8. 28BYJ-48 Stepper Motor */}
                    {activeComponentIds.has('stepper-motor') && (
                      <div className="bg-black/50 border border-lab-border/70 rounded-xl p-4 flex items-center justify-between relative group">
                        <div>
                          <div className="flex items-center gap-2 text-xs font-bold text-white mb-1 flex-wrap">
                            <RotateCw className="w-4 h-4 text-emerald-400" />
                            <span>28BYJ-48 Stepper Motor</span>
                            <PinSelectorBadge 
                              label="IN1" 
                              currentPin={customPins['stepper-motor'] || 'D8'} 
                              allowedTypes="digital"
                              onChangePin={(p) => handleUpdateComponentPin('stepper-motor', p)} 
                              compact 
                            />
                            <span className={cn(
                              "text-[9px] font-mono px-1.5 py-0.5 rounded font-bold uppercase",
                              codeMentionedIds.has('stepper-motor') 
                                ? "bg-blue-500/20 text-blue-300 border border-blue-500/30" 
                                : "bg-lab-accent/15 text-lab-accent border border-lab-accent/30"
                            )}>
                              {codeMentionedIds.has('stepper-motor') ? '⚡ Code-Driven' : '🎮 Sandbox'}
                            </span>
                          </div>
                          <div className="text-base font-bold font-mono text-emerald-300">
                            {actuatorStates.stepperActive ? 'STEPPING 4-Phase (ULN2003)' : 'HOLDING TORQUE'}
                          </div>
                          <div className="text-[10px] font-mono text-lab-muted mt-1">
                            Pins {customPins['stepper-motor'] || 'D8'}, D9, D10, D11
                          </div>

                          {!codeMentionedIds.has('stepper-motor') && (
                            <div className="flex items-center gap-1.5 mt-2">
                              <button
                                type="button"
                                onClick={() => setManualStepperAngle(prev => (prev === 0 ? 1 : 0))}
                                className="px-2.5 py-1 bg-emerald-600/20 hover:bg-emerald-600/30 text-emerald-300 border border-emerald-500/30 rounded-lg text-xs font-bold transition-all"
                              >
                                {manualStepperAngle !== 0 ? 'Stop Motor' : 'Run Stepper'}
                              </button>
                            </div>
                          )}
                        </div>

                        <div className="flex items-center gap-3">
                          <div className="w-14 h-14 bg-black/60 border border-white/10 rounded-full flex items-center justify-center">
                            <div className={cn(
                              "w-10 h-10 rounded-full border-2 border-dashed border-emerald-400/80 flex items-center justify-center",
                              actuatorStates.stepperActive && "animate-spin"
                            )}>
                              <div className="w-1 h-8 bg-emerald-400 rounded-full" />
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleRemoveFromWorkbench('stepper-motor')}
                            className="text-slate-500 hover:text-red-400 p-1 rounded hover:bg-white/10"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    )}

                    {/* 9. Vibration Motor */}
                    {activeComponentIds.has('vibrator') && (
                      <div className="bg-black/50 border border-lab-border/70 rounded-xl p-4 flex items-center justify-between relative group">
                        <div>
                          <div className="flex items-center gap-2 text-xs font-bold text-white mb-1 flex-wrap">
                            <Activity className="w-4 h-4 text-amber-400" />
                            <span>Haptic Vibration Motor</span>
                            <PinSelectorBadge 
                              label="Signal" 
                              currentPin={customPins['vibrator'] || 'D6'} 
                              allowedTypes="digital"
                              onChangePin={(p) => handleUpdateComponentPin('vibrator', p)} 
                              compact 
                            />
                            <span className={cn(
                              "text-[9px] font-mono px-1.5 py-0.5 rounded font-bold uppercase",
                              codeMentionedIds.has('vibrator') 
                                ? "bg-blue-500/20 text-blue-300 border border-blue-500/30" 
                                : "bg-lab-accent/15 text-lab-accent border border-lab-accent/30"
                            )}>
                              {codeMentionedIds.has('vibrator') ? '⚡ Code-Driven' : '🎮 Sandbox'}
                            </span>
                          </div>
                          <div className={cn(
                            "text-base font-bold font-mono",
                            actuatorStates.vibratorActive ? "text-amber-300 animate-bounce" : "text-slate-500"
                          )}>
                            {actuatorStates.vibratorActive ? 'VIBRATING! (Tactile Buzz)' : 'STILL'}
                          </div>
                        </div>

                        <div className="flex items-center gap-3">
                          <div className={cn(
                            "w-12 h-12 rounded-full border flex items-center justify-center transition-all",
                            actuatorStates.vibratorActive 
                              ? "bg-amber-500/20 border-amber-400 text-amber-300 animate-ping" 
                              : "bg-black/60 border-white/10 text-slate-600"
                          )}>
                            <Activity className="w-6 h-6" />
                          </div>
                          <button
                            type="button"
                            onClick={() => handleRemoveFromWorkbench('vibrator')}
                            className="text-slate-500 hover:text-red-400 p-1 rounded hover:bg-white/10"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    )}

                    {/* 10. 16x2 I2C LCD Display */}
                    {activeComponentIds.has('lcd-i2c') && (
                      <div className="bg-black/60 border border-lab-border/70 rounded-xl p-4 space-y-2 relative group">
                        <div className="flex items-center justify-between text-xs font-bold text-white">
                          <span className="flex items-center gap-1.5 flex-wrap">
                            <Monitor className="w-3.5 h-3.5 text-blue-400" />
                            <span>16x2 I2C Character Display</span>
                            <PinSelectorBadge 
                              label="SDA" 
                              currentPin={customPins['lcd-sda'] || 'A4'} 
                              onChangePin={(p) => handleUpdateComponentPin('lcd-sda', p)} 
                              compact 
                            />
                            <PinSelectorBadge 
                              label="SCL" 
                              currentPin={customPins['lcd-scl'] || 'A5'} 
                              onChangePin={(p) => handleUpdateComponentPin('lcd-scl', p)} 
                              compact 
                            />
                          </span>
                          <div className="flex items-center gap-2">
                            <span className="font-mono text-[10px] text-emerald-400">Address 0x27</span>
                            <button
                              type="button"
                              onClick={() => handleRemoveFromWorkbench('lcd-i2c')}
                              className="text-slate-500 hover:text-red-400 p-1 rounded hover:bg-white/10"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>

                        <div className="bg-[#102436] border-2 border-[#1e496e] rounded-md p-3 font-mono text-xs text-[#a2f0ff] shadow-inner tracking-widest space-y-1">
                          <div>{actuatorStates.lcdLine1.padEnd(16, ' ').slice(0, 16)}</div>
                          <div>{actuatorStates.lcdLine2.padEnd(16, ' ').slice(0, 16)}</div>
                        </div>
                      </div>
                    )}

                    {/* 11. Audio Speaker */}
                    {activeComponentIds.has('speaker') && !activeComponentIds.has('buzzer') && (
                      <div className="bg-black/50 border border-lab-border/70 rounded-xl p-4 flex items-center justify-between relative group">
                        <div>
                          <div className="flex items-center gap-2 text-xs font-bold text-white mb-1 flex-wrap">
                            <Volume2 className="w-4 h-4 text-purple-400" />
                            <span>Dynamic Audio Speaker</span>
                            <PinSelectorBadge 
                              label="PWM" 
                              currentPin={customPins['speaker'] || 'D9'} 
                              allowedTypes="pwm"
                              onChangePin={(p) => handleUpdateComponentPin('speaker', p)} 
                              compact 
                            />
                          </div>
                          <div className="text-base font-bold font-mono text-purple-300">
                            {actuatorStates.speakerActive ? `Playing Tone: ${actuatorStates.speakerFrequency} Hz` : 'Silent'}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleRemoveFromWorkbench('speaker')}
                          className="text-slate-500 hover:text-red-400 p-1 rounded hover:bg-white/10"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}

                    {/* 12. DFPlayer Mini MP3 Player */}
                    {activeComponentIds.has('dfplayer') && (
                      <div className="bg-black/50 border border-lab-border/70 rounded-xl p-4 flex items-center justify-between relative group">
                        <div>
                          <div className="flex items-center gap-2 text-xs font-bold text-white mb-1 flex-wrap">
                            <Music className="w-4 h-4 text-emerald-400" />
                            <span>DFPlayer Mini MP3</span>
                            <PinSelectorBadge 
                              label="TX" 
                              currentPin={customPins['dfplayer-tx'] || 'D10'} 
                              onChangePin={(p) => handleUpdateComponentPin('dfplayer-tx', p)} 
                              compact 
                            />
                            <PinSelectorBadge 
                              label="RX" 
                              currentPin={customPins['dfplayer-rx'] || 'D11'} 
                              onChangePin={(p) => handleUpdateComponentPin('dfplayer-rx', p)} 
                              compact 
                            />
                          </div>
                          <div className="text-base font-bold font-mono text-emerald-300">
                            {actuatorStates.dfPlayerPlaying ? 'PLAYING: Track 001.mp3' : 'STOPPED'}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleRemoveFromWorkbench('dfplayer')}
                          className="text-slate-500 hover:text-red-400 p-1 rounded hover:bg-white/10"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* Serial Monitor Log Stream */}
            <div className="bg-black/70 border border-lab-border/80 rounded-xl p-4 space-y-2">
              <div className="flex items-center justify-between text-xs font-bold text-white">
                <span className="flex items-center gap-1.5 font-mono text-slate-300">
                  <Terminal className="w-3.5 h-3.5 text-lab-accent" />
                  Arduino Serial Monitor (9600 baud)
                </span>
                <button
                  type="button"
                  onClick={() => setSerialLogs([])}
                  className="text-[10px] text-lab-muted hover:text-white underline"
                >
                  Clear Terminal
                </button>
              </div>

              <div 
                ref={terminalScrollRef}
                className="bg-black/90 rounded-lg p-3 font-mono text-xs text-emerald-400 h-28 overflow-y-auto space-y-1 shadow-inner border border-white/5"
              >
                {serialLogs.length === 0 ? (
                  <div className="text-slate-600 italic">Serial telemetry waiting for data...</div>
                ) : (
                  serialLogs.map((log, idx) => (
                    <div key={idx} className="flex gap-2">
                      <span className="text-slate-500 shrink-0">[{log.timestamp}]</span>
                      <span className="text-emerald-400 break-all">{log.text}</span>
                    </div>
                  ))
                )}
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Hardware Pin Customizer Modal */}
      <HardwarePinCustomizerModal
        isOpen={isPinCustomizerOpen}
        onClose={() => setIsPinCustomizerOpen(false)}
        activeComponentIds={Array.from(activeComponentIds)}
        customPins={customPins}
        onUpdatePin={handleUpdateComponentPin}
        onResetPins={handleResetPins}
      />
    </div>
  );
}
