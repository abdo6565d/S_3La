import React, { useState, useRef, useEffect } from 'react';
import { 
  GripVertical, Copy, Trash2, AlertTriangle, ArrowDownToLine,
  CornerDownRight, ZoomIn, ZoomOut, RotateCcw, AlertOctagon,
  Grid, CheckCircle2, Move, Layers, Sliders, ShieldAlert,
  HelpCircle, Sparkles, Terminal, X, ChevronRight, ChevronLeft,
  Zap, Compass, Info, Check, ArrowRight, BookOpen, Lightbulb,
  Activity
} from 'lucide-react';
import { cn } from '../lib/utils';
import { 
  CodeBlock, 
  BlockCategory, 
  BlockValidationWarning 
} from '../types/blockCoding';

export interface DragPayload {
  source: 'palette' | 'canvas';
  blockId?: string;
  template?: Partial<CodeBlock>;
}

export interface BlockWorkspaceProps {
  blocks: CodeBlock[];
  validationWarnings: BlockValidationWarning[];
  selectedBlockId: string | null;
  onSelectBlock: (blockId: string | null) => void;
  onUpdateBlockParam: (blockId: string, paramKey: string, val: any) => void;
  onDeleteBlock: (blockId: string) => void;
  onDuplicateBlock: (block: CodeBlock) => void;
  onAutoFixWarning: (warning: BlockValidationWarning) => void;
  onDropOnTarget: (
    targetType: 'inside_children' | 'inside_else' | 'before_block' | 'after_block' | 'condition_integrate',
    targetId: string,
    payload: DragPayload
  ) => void;
  onQuickAddAction?: (parentId: string, branch: 'children' | 'elseChildren') => void;
  onResetBlocks?: () => void;
  onClearCanvas?: () => void;
  draggedItem: DragPayload | null;
  setDraggedItem: (item: DragPayload | null) => void;
  activeDropZone: string | null;
  setActiveDropZone: (zone: string | null) => void;
  initialShowGuide?: boolean;
}

interface GuideStep {
  id: 'events' | 'control' | 'sensors' | 'overview';
  name: string;
  badge: string;
  badgeStyle: string;
  tabActiveStyle: string;
  tagline: string;
  icon: React.ComponentType<{ className?: string }>;
  summary: string;
  functionTitle: string;
  functionDetails: string;
  keyPoints: {
    title: string;
    description: string;
  }[];
  sampleBlocks: {
    name: string;
    sublabel: string;
    colorClasses: { bg: string; border: string; text: string };
    pills: string[];
    role: string;
  }[];
  connectionRule: string;
  proTip: string;
}

const GUIDE_STEPS: GuideStep[] = [
  {
    id: 'events',
    name: 'Events',
    badge: 'Events & Lifecycle',
    badgeStyle: 'bg-yellow-500/20 text-yellow-300 border-yellow-500/40',
    tabActiveStyle: 'bg-yellow-500/20 text-yellow-300 border border-yellow-500/50',
    tagline: 'Root execution lifecycles that define when your Arduino program runs',
    icon: Zap,
    summary: 'Events serve as the primary entrypoints for all Arduino programs. Without a root event block, no instructions can execute on the physical microcontroller.',
    functionTitle: 'How Events Function in Arduino',
    functionDetails: 'Arduino C++ code is divided into two fundamental lifecycles: an initialization phase that runs once on boot, and a continuous processing cycle that repeats endlessly. All logic must reside within these containers.',
    keyPoints: [
      {
        title: 'When Arduino Boots (setup)',
        description: 'Runs once when the board powers up or after pressing the reset button. Use it for one-time initialization: setting pinMode, initializing I2C LCDs, and starting Serial communication.'
      },
      {
        title: 'Forever In Loop (main cycle)',
        description: 'Runs endlessly in a loop as fast as the microcontroller cycles. This is where live sensor measurements are polled, decision rules are evaluated, and actuators are driven.'
      },
      {
        title: 'Root Container Requirement',
        description: 'Every operational block on the canvas must be attached inside either setup() or loop(). Floating blocks outside are flagged in red as UNREACHABLE by the validation engine.'
      }
    ],
    sampleBlocks: [
      {
        name: 'When Arduino Boots (setup)',
        sublabel: 'Runs once on power-up',
        colorClasses: { bg: 'bg-yellow-500/10', border: 'border-yellow-500/40', text: 'text-yellow-300' },
        pills: ['Startup Cycle', 'void setup()'],
        role: 'Initialize pin modes and one-time hardware configurations'
      },
      {
        name: 'Forever In Loop (main cycle)',
        sublabel: 'Continuous execution cycle',
        colorClasses: { bg: 'bg-yellow-500/10', border: 'border-yellow-500/40', text: 'text-yellow-300' },
        pills: ['Infinite Loop', 'void loop()'],
        role: 'Host real-time sensor polling, If-conditions, and hardware actions'
      }
    ],
    connectionRule: 'Always place your logic blocks inside either the "When Arduino Boots" or "Forever In Loop" blocks. Blocks floating in the void cannot be compiled!',
    proTip: 'Keep heavy delays (wait blocks) out of setup() to ensure your board initializes and stabilizes sensors immediately on power-up.'
  },
  {
    id: 'control',
    name: 'Control',
    badge: 'Control Flow & Logic',
    badgeStyle: 'bg-amber-500/20 text-amber-300 border-amber-500/40',
    tabActiveStyle: 'bg-amber-500/20 text-amber-300 border border-amber-500/50',
    tagline: 'Branching decisions, compound condition comparisons, and timing pacing',
    icon: Sliders,
    summary: 'Control blocks direct the execution flow of your microcontroller. They inspect incoming sensor data to make intelligent decisions and pace the system with millisecond delays.',
    functionTitle: 'How Control Blocks Function in Arduino',
    functionDetails: 'Microcontrollers need conditional logic to respond dynamically to changing environments. Control blocks evaluate boolean criteria, branch between alternative code paths, pause execution, or repeat subroutines.',
    keyPoints: [
      {
        title: 'If Condition Then ... Else',
        description: 'Evaluates comparisons (e.g. Distance < 20cm). If true, it runs the top branch; otherwise, it executes the optional Else fallback branch.'
      },
      {
        title: 'Compound Operators (AND, OR, NOT)',
        description: 'Combine multiple sensor conditions inside a single If block using AND (&&) or OR (||) logic, or invert criteria with the NOT (!) operator.'
      },
      {
        title: 'Wait Delay (ms)',
        description: 'Pauses program execution for a specified number of milliseconds (e.g., 500ms = 0.5s). Essential for pacing sensor readings and controlling LED blink intervals.'
      },
      {
        title: 'Repeat Loop',
        description: 'Executes an enclosed sequence of blocks multiple times in succession before continuing with the rest of the loop.'
      }
    ],
    sampleBlocks: [
      {
        name: 'If Condition Then ... Else',
        sublabel: 'Conditional branch selector',
        colorClasses: { bg: 'bg-amber-500/10', border: 'border-amber-500/40', text: 'text-amber-300' },
        pills: ['Distance < 20cm', 'AND', 'Light < 400'],
        role: 'Executes Then-actions when criteria match, or Else-actions otherwise'
      },
      {
        name: 'Wait Delay',
        sublabel: 'Execution pause',
        colorClasses: { bg: 'bg-amber-500/10', border: 'border-amber-500/40', text: 'text-amber-300' },
        pills: ['500 ms', 'delay()'],
        role: 'Pauses microcontroller execution to pace sensor readings or signal outputs'
      }
    ],
    connectionRule: 'Nest Control blocks inside "Forever In Loop". You can nest further Control blocks (e.g., an inner If block) inside any branch for complex multi-tier decision trees.',
    proTip: 'Use compound logic (AND / OR) directly inside an If block to trigger smart alerts only when multiple sensors meet specific thresholds simultaneously.'
  },
  {
    id: 'sensors',
    name: 'Sensors',
    badge: 'Environmental & Inputs',
    badgeStyle: 'bg-cyan-500/20 text-cyan-300 border-cyan-500/40',
    tabActiveStyle: 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/50',
    tagline: 'Reading real-world environmental phenomena and physical hardware inputs',
    icon: Activity,
    summary: 'Sensors are the input modules that read physical properties—distance, temperature, light, motion, humidity, gas PPM, and buttons—and convert them into numbers your code can measure.',
    functionTitle: 'How Sensors Function in Arduino',
    functionDetails: 'Sensors sample physical voltages from analog pins (A0-A5, 0-1023) or digital pins (D2-D13, HIGH/LOW or timing pulses). These blocks read the hardware bus and make values available for decision-making.',
    keyPoints: [
      {
        title: 'Ultrasonic Distance (HC-SR04)',
        description: 'Measures obstacle distances in centimeters (2-400cm) by measuring ultrasound round-trip pulse timing between Trigger and Echo pins.'
      },
      {
        title: 'Temperature Probes (DS18B20 / DHT11)',
        description: 'Reads calibrated temperature in Celsius (°C) via Dallas 1-Wire digital bus or DHT dual temperature and relative humidity percentage.'
      },
      {
        title: 'Light, Gas & Soil (LDR / MQ-2 / Moisture)',
        description: 'Reads analog light levels (dark-to-bright), combustible gas and smoke PPM, soil moisture, and water liquid depth.'
      },
      {
        title: 'User Input Hardware (Buttons / Keypads / Joysticks)',
        description: 'Samples tactile button presses (HIGH/LOW with pull-up resistors), 4x4 matrix keypad keys, and 2-axis analog joystick coordinates.'
      }
    ],
    sampleBlocks: [
      {
        name: 'Read Ultrasonic Distance',
        sublabel: 'HC-SR04 Ping Sensor',
        colorClasses: { bg: 'bg-cyan-500/10', border: 'border-cyan-500/40', text: 'text-cyan-300' },
        pills: ['Trig: D9', 'Echo: D10', 'Unit: cm'],
        role: 'Outputs distance in centimeters to trigger obstacle avoidance'
      },
      {
        name: 'Read DS18B20 Temperature',
        sublabel: 'Dallas 1-Wire Thermal Sensor',
        colorClasses: { bg: 'bg-cyan-500/10', border: 'border-cyan-500/40', text: 'text-cyan-300' },
        pills: ['OneWire: D4', 'Unit: °C'],
        role: 'Provides calibrated thermal readings for climate-controlled triggers'
      },
      {
        name: 'Read PIR Motion Detector',
        sublabel: 'Pyroelectric Infrared Sensor',
        colorClasses: { bg: 'bg-cyan-500/10', border: 'border-cyan-500/40', text: 'text-cyan-300' },
        pills: ['Signal: D2', 'State: HIGH/LOW'],
        role: 'Detects infrared motion shifts from people or objects'
      }
    ],
    connectionRule: 'Sensors can be selected as direct condition triggers inside "If" blocks, scaled with "Map Value Range", or printed to the Serial Monitor and I2C LCD displays.',
    proTip: 'Click any sensor block on the canvas to inspect and change its assigned Arduino pins (e.g. switching from D9 to D7).'
  },
  {
    id: 'overview',
    name: 'Circuit Workflow Map',
    badge: 'Full Architecture',
    badgeStyle: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40',
    tabActiveStyle: 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/50',
    tagline: 'How Events, Sensors, Control, Actuators, and Variables unite into a complete system',
    icon: BookOpen,
    summary: 'Building an embedded system is simple once you connect the 4-phase loop: Events initiate the cycle, Sensors read the world, Control makes decisions, and Actuators take physical action.',
    functionTitle: 'The Arduino Closed-Loop Architecture',
    functionDetails: 'Every robotics or automation circuit follows this exact loop repeatedly at high frequency to keep physical systems responsive.',
    keyPoints: [
      {
        title: 'Phase 1: Events (Yellow)',
        description: 'Provide the setup() initialization and loop() recurring lifecycle containers.'
      },
      {
        title: 'Phase 2: Sensors (Cyan)',
        description: 'Sample physical inputs: Ultrasonic, Temperature, Light, Motion, Gas, Buttons.'
      },
      {
        title: 'Phase 3: Control & Operators (Amber / Purple)',
        description: 'Execute decision logic: If-conditions, AND/OR logic, range mapping, and pacing delays.'
      },
      {
        title: 'Phase 4: Actuators & Telemetry (Emerald / Rose)',
        description: 'Drive outputs: Servo angles, Stepper steps, DC motors, LCD text, Buzzers, and Serial logs.'
      }
    ],
    sampleBlocks: [
      {
        name: 'Complete Circuit Loop Workflow',
        sublabel: 'Events ➔ Sensors ➔ Control ➔ Actuators',
        colorClasses: { bg: 'bg-emerald-500/10', border: 'border-emerald-500/40', text: 'text-emerald-300' },
        pills: ['Events: Loop', '➔', 'Sensors: Read', '➔', 'Control: If', '➔', 'Actuator: Run'],
        role: 'Complete closed-loop Arduino robotics and automation pipeline'
      }
    ],
    connectionRule: 'Keep your blocks organized inside the loop container. Drag blocks by their puzzle grip handles to reposition or nest them at any time.',
    proTip: 'Whenever you want to review this guide, click the "Onboarding Guide" button in the canvas toolbar at the top!'
  }
];

export default function BlockWorkspace({
  blocks,
  validationWarnings,
  selectedBlockId,
  onSelectBlock,
  onUpdateBlockParam,
  onDeleteBlock,
  onDuplicateBlock,
  onAutoFixWarning,
  onDropOnTarget,
  onResetBlocks,
  draggedItem,
  setDraggedItem,
  activeDropZone,
  setActiveDropZone,
  initialShowGuide
}: BlockWorkspaceProps) {
  // Canvas zoom & pan state
  const [zoomLevel, setZoomLevel] = useState<number>(100);
  const [showGrid, setShowGrid] = useState<boolean>(true);
  const canvasContainerRef = useRef<HTMLDivElement>(null);

  // Onboarding Guide Overlay state
  const [showOnboardingGuide, setShowOnboardingGuide] = useState<boolean>(() => {
    if (initialShowGuide !== undefined) return initialShowGuide;
    try {
      return localStorage.getItem('block_workspace_onboarding_seen') !== 'true';
    } catch {
      return true;
    }
  });
  const [currentGuideStep, setCurrentGuideStep] = useState<number>(0);
  const [dontShowAgain, setDontShowAgain] = useState<boolean>(true);

  const handleDismissGuide = () => {
    setShowOnboardingGuide(false);
    if (dontShowAgain) {
      try {
        localStorage.setItem('block_workspace_onboarding_seen', 'true');
      } catch (e) {
        // ignore
      }
    }
  };

  const handleOpenGuide = (stepIdx: number = 0) => {
    setCurrentGuideStep(stepIdx);
    setShowOnboardingGuide(true);
  };

  // Keyboard navigation for Onboarding Guide (Esc to close, arrows to step)
  useEffect(() => {
    if (!showOnboardingGuide) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        handleDismissGuide();
      } else if (e.key === 'ArrowRight') {
        setCurrentGuideStep(prev => Math.min(prev + 1, GUIDE_STEPS.length - 1));
      } else if (e.key === 'ArrowLeft') {
        setCurrentGuideStep(prev => Math.max(prev - 1, 0));
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [showOnboardingGuide, dontShowAgain]);

  const handleZoomIn = () => setZoomLevel(prev => Math.min(prev + 10, 140));
  const handleZoomOut = () => setZoomLevel(prev => Math.max(prev - 10, 70));
  const handleResetZoom = () => setZoomLevel(100);

  // Category styles dictionary
  const CATEGORY_STYLES: Record<string, { badge: string; bg: string; border: string; glow: string }> = {
    control: { badge: 'text-amber-400', bg: 'bg-amber-500/10', border: 'border-amber-500/30', glow: 'shadow-amber-500/10' },
    events: { badge: 'text-yellow-400', bg: 'bg-yellow-500/10', border: 'border-yellow-500/30', glow: 'shadow-yellow-500/10' },
    operators: { badge: 'text-purple-400', bg: 'bg-purple-500/10', border: 'border-purple-500/30', glow: 'shadow-purple-500/10' },
    sensors: { badge: 'text-cyan-400', bg: 'bg-cyan-500/10', border: 'border-cyan-500/30', glow: 'shadow-cyan-500/10' },
    actuators: { badge: 'text-emerald-400', bg: 'bg-emerald-500/10', border: 'border-emerald-500/30', glow: 'shadow-emerald-500/10' },
    pins: { badge: 'text-sky-400', bg: 'bg-sky-500/10', border: 'border-sky-500/30', glow: 'shadow-sky-500/10' },
    variables: { badge: 'text-rose-400', bg: 'bg-rose-500/10', border: 'border-rose-500/30', glow: 'shadow-rose-500/10' }
  };

  // Helper to format block title for all builder components
  const getBlockTitle = (b: CodeBlock): string => {
    switch (b.type) {
      case 'event_setup': return 'When Arduino Boots (setup)';
      case 'event_loop': return 'Forever In Loop (main cycle)';
      case 'control_if_else': return 'If Condition Then ... Else';
      case 'control_if': return 'If Condition Then';
      case 'control_wait': return 'Wait Delay';
      case 'control_repeat': return 'Repeat Loop';
      case 'io_digital_write': return 'Digital Write Pin';
      case 'io_digital_read': return 'Digital Read Pin';
      case 'io_analog_write': return 'PWM Analog Write';
      case 'io_analog_read': return 'Analog Read (ADC)';
      // Sensors
      case 'sensor_ultrasonic': return 'Read Ultrasonic Distance';
      case 'sensor_temp_ds18b20': return 'Read DS18B20 Temperature';
      case 'sensor_dht11': return 'Read DHT11 Temp & Humidity';
      case 'sensor_ldr': return 'Read LDR Ambient Light';
      case 'sensor_button': return 'Read Push Button State';
      case 'sensor_pir': return 'Read PIR Motion Detector';
      case 'sensor_ir': return 'Read IR Proximity Obstacle';
      case 'sensor_water_level': return 'Read Water Level Depth';
      case 'sensor_soil_moisture': return 'Read Soil Moisture Level';
      case 'sensor_gas_mq2': return 'Read MQ-2 Gas / Smoke';
      case 'sensor_color_tcs3200': return 'Read TCS3200 RGB Color';
      case 'sensor_mpu6050': return 'Read MPU6050 6-Axis Gyro/Accel';
      case 'sensor_joystick': return 'Read 2-Axis Joystick';
      case 'sensor_keypad': return 'Read 4x4 Keypad Key';
      case 'sensor_rotary_encoder': return 'Read Rotary Encoder Knob';
      case 'sensor_potentiometer': return 'Read Analog Potentiometer';
      // Actuators
      case 'actuator_servo_angle': return 'Rotate Servo Motor (0-180°)';
      case 'actuator_stepper_motor': return 'Rotate 28BYJ-48 Stepper';
      case 'actuator_dc_motor': return 'Drive DC Motor';
      case 'actuator_motor_driver': return 'L298N Dual Motor Driver';
      case 'actuator_lcd_i2c': return 'Display Text on I2C LCD';
      case 'actuator_led': return 'LED Indicator Output';
      case 'actuator_buzzer_tone': return 'Play Piezo Buzzer Tone';
      case 'actuator_buzzer_stop': return 'Stop Piezo Buzzer';
      case 'actuator_speaker': return 'Speaker Audio Output';
      case 'actuator_dfplayer': return 'DFPlayer Mini MP3 Player';
      case 'actuator_relay': return 'High-Power Relay Switch';
      case 'actuator_laser': return 'Laser Diode Module';
      case 'actuator_vibrator': return 'Haptic Vibration Motor';
      case 'actuator_pump': return 'Water Pump Submersible';
      case 'comm_bluetooth_hc05': return 'HC-05 Bluetooth Serial';
      // Logic & Variables
      case 'op_compare': return 'Comparison Operator';
      case 'op_logic': return 'Boolean Logic Operator';
      case 'op_map': return 'Map Value Range';
      case 'serial_print': return 'Serial Monitor Print';
      case 'var_set': return 'Set Variable';
      default: return b.type;
    }
  };

  // Helper to format compound IF condition labels
  const formatConditionLabel = (params: Record<string, any>) => {
    if (params.customCondition && !params.sensorType) {
      return params.customCondition;
    }

    const getClause = (st?: string, pin?: string, op?: string, thresh?: any) => {
      const o = op || '<';
      const t = thresh !== undefined ? thresh : 20;
      switch (st) {
        case 'ultrasonic': return `Distance ${o} ${t}cm`;
        case 'temp_ds18b20': return `Temp ${o} ${t}°C`;
        case 'gas_mq2': return `Gas ${o} ${t}ppm`;
        case 'ldr': return `Light ${o} ${t}`;
        case 'button': return `Button(D${pin || '2'}) == ${t || 'LOW'}`;
        case 'pir': return `Motion(D${pin || '2'}) == ${t || 'HIGH'}`;
        case 'soil_moisture': return `Moisture ${o} ${t}`;
        case 'water_level': return `Water Level ${o} ${t}`;
        case 'analog_pin': return `analogRead(${pin || 'A0'}) ${o} ${t}`;
        case 'digital_pin': return `digitalRead(${pin || '2'}) ${o} ${t}`;
        case 'variable': return `${pin || 'val'} ${o} ${t}`;
        case 'custom': return thresh || 'true';
        default: return `Distance ${o} ${t}cm`;
      }
    };

    const cond1 = getClause(params.sensorType || 'ultrasonic', params.pin, params.operator, params.threshold);
    const logicOp = params.logicOp;
    let label = cond1;

    if ((logicOp === 'AND' || logicOp === 'OR') && (params.sensorType2 || params.customCondition2)) {
      const cond2 = params.sensorType2 === 'custom'
        ? (params.customCondition2 || 'true')
        : getClause(params.sensorType2 || 'ldr', params.pin2, params.operator2, params.threshold2 ?? 400);
      const opText = logicOp === 'OR' ? 'OR' : 'AND';
      label = `(${cond1}) ${opText} (${cond2})`;
    }

    if (params.invertCondition) {
      label = `NOT (${label})`;
    }

    return label;
  };

  // Drop insertion line between blocks
  const renderDropInsertionLine = (targetType: 'before_block' | 'after_block', targetId: string) => {
    const isOver = activeDropZone === `${targetType}-${targetId}`;

    return (
      <div
        onDragOver={(e) => {
          e.preventDefault();
          e.stopPropagation();
          setActiveDropZone(`${targetType}-${targetId}`);
        }}
        onDragLeave={(e) => {
          e.stopPropagation();
          if (activeDropZone === `${targetType}-${targetId}`) {
            setActiveDropZone(null);
          }
        }}
        onDrop={(e) => {
          e.preventDefault();
          e.stopPropagation();
          if (draggedItem) {
            onDropOnTarget(targetType, targetId, draggedItem);
          }
        }}
        className={cn(
          "transition-all duration-150 flex items-center justify-center my-0.5 rounded-lg select-none",
          isOver
            ? "h-9 bg-cyan-500/20 border-2 border-dashed border-cyan-400 text-cyan-300 font-bold text-[11px] gap-2 shadow-lg shadow-cyan-500/20 z-10"
            : draggedItem
              ? "h-3.5 hover:h-7 border border-dashed border-white/20 hover:border-cyan-400/60 hover:bg-cyan-500/10 cursor-pointer"
              : "h-1"
        )}
      >
        {isOver && (
          <div className="flex items-center gap-1.5 animate-pulse">
            <ArrowDownToLine className="w-3.5 h-3.5" />
            <span>Drop block to insert here</span>
          </div>
        )}
      </div>
    );
  };

  // Render a single block node with syntax validation error handling in RED
  const renderBlockNode = (block: CodeBlock, parentId?: string, isChild?: boolean, keyOverride?: string) => {
    // Find validation warning / error for this block
    const blockWarning = validationWarnings.find(w => w.blockId === block.id);
    const hasError = blockWarning?.severity === 'error';
    const hasWarning = blockWarning?.severity === 'warning';

    const style = CATEGORY_STYLES[block.category] || CATEGORY_STYLES.control;
    const isRoot = block.type === 'event_setup' || block.type === 'event_loop';
    const isSelected = selectedBlockId === block.id;

    return (
      <React.Fragment key={keyOverride || block.id}>
        {!isRoot && renderDropInsertionLine('before_block', block.id)}

        <div
          draggable={!isRoot}
          onClick={(e) => {
            e.stopPropagation();
            onSelectBlock(isSelected ? null : block.id);
          }}
          onDragStart={(e) => {
            if (isRoot) return;
            e.stopPropagation();
            setDraggedItem({ source: 'canvas', blockId: block.id });
            e.dataTransfer.setData('application/json', JSON.stringify({ source: 'canvas', blockId: block.id }));
            e.dataTransfer.effectAllowed = 'move';
          }}
          onDragEnd={() => {
            setDraggedItem(null);
            setActiveDropZone(null);
          }}
          className={cn(
            "rounded-xl border transition-all text-xs select-none shadow-sm relative group cursor-pointer",
            // Red Error Highlighting when syntax violation or unreachable block is detected!
            hasError
              ? "border-red-500 bg-red-950/40 ring-2 ring-red-500/80 shadow-xl shadow-red-500/25 animate-pulse-subtle"
              : hasWarning
                ? "border-amber-400/90 ring-1 ring-amber-400/50"
                : cn(style.bg, style.border, style.glow),
            isSelected && !hasError ? "ring-2 ring-cyan-400 border-cyan-400 shadow-lg shadow-cyan-500/20" : "",
            isChild ? "ml-4 my-1.5" : isRoot ? "my-3.5" : "my-1.5",
            draggedItem?.blockId === block.id ? "opacity-35 scale-98 border-dashed" : "opacity-100"
          )}
        >
          {/* Puzzle Notch Header Bar */}
          <div className={cn(
            "flex flex-wrap items-center justify-between gap-2 p-2.5 border-b transition-colors",
            hasError ? "bg-red-900/50 border-red-500/40" : "bg-black/30 border-white/5"
          )}>
            <div className="flex items-center gap-2 flex-wrap">
              {!isRoot && (
                <div 
                  className="cursor-grab active:cursor-grabbing p-1 text-slate-400 hover:text-white rounded hover:bg-white/10 transition-colors"
                  title="Drag to reposition or nest into another block"
                >
                  <GripVertical className="w-3.5 h-3.5" />
                </div>
              )}

              {/* Red Syntax/Unreachable Error Badge */}
              {hasError && (
                <span className="font-mono font-extrabold uppercase px-2 py-0.5 rounded text-[10px] bg-red-500/20 text-red-300 border border-red-500/60 flex items-center gap-1 shadow-sm">
                  <AlertOctagon className="w-3 h-3 text-red-400 animate-spin-slow" />
                  <span>{blockWarning?.errorType === 'unreachable_block' ? 'UNREACHABLE' : 'SYNTAX ERROR'}</span>
                </span>
              )}

              <span className={cn("font-bold tracking-wide", hasError ? "text-red-100" : "text-white")}>
                {getBlockTitle(block)}
              </span>

              {isSelected && !hasError && (
                <span className="text-[10px] text-cyan-300 font-mono bg-cyan-500/20 px-1.5 py-0.2 rounded border border-cyan-400/40">
                  Selected (Sync active)
                </span>
              )}
            </div>

            {/* Block tools */}
            <div className="flex items-center gap-1 opacity-80 group-hover:opacity-100 transition-opacity">
              {!isRoot && (
                <>
                  <button aria-label="Duplicate block"
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onDuplicateBlock(block);
                    }}
                    className="p-1 text-slate-400 hover:text-white hover:bg-white/10 rounded transition-colors"
                    title="Duplicate block"
                  >
                    <Copy className="w-3 h-3" />
                  </button>
                  <button aria-label="Delete block"
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onDeleteBlock(block.id);
                    }}
                    className="p-1 text-slate-400 hover:text-red-400 hover:bg-red-500/10 rounded transition-colors"
                    title="Delete block"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </>
              )}
            </div>
          </div>

          {/* RED SYNTAX / UNREACHABLE ERROR BANNER */}
          {hasError && blockWarning && (
            <div className="mx-2.5 my-2 p-2.5 bg-red-500/20 border border-red-500/60 rounded-lg flex flex-wrap items-center justify-between gap-2 text-[11px] text-red-200">
              <div className="flex items-center gap-2 min-w-0">
                <AlertOctagon className="w-4 h-4 text-red-400 shrink-0" />
                <span className="font-semibold leading-relaxed">{blockWarning.message}</span>
              </div>
              {blockWarning.actionText && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onAutoFixWarning(blockWarning);
                  }}
                  className="px-2.5 py-1 bg-red-500/40 hover:bg-red-500/60 border border-red-400/80 rounded text-[10px] font-extrabold text-white transition-colors shrink-0 shadow-sm"
                >
                  {blockWarning.actionText}
                </button>
              )}
            </div>
          )}

          {/* Amber Hardware Range Warning Banner */}
          {!hasError && hasWarning && blockWarning && (
            <div className="mx-2.5 my-2 p-2 bg-amber-500/15 border border-amber-500/40 rounded-lg flex items-center justify-between gap-2 text-[11px] text-amber-200">
              <div className="flex items-center gap-1.5">
                <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                <span>{blockWarning.message}</span>
              </div>
              {blockWarning.suggestedValue !== undefined && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onAutoFixWarning(blockWarning);
                  }}
                  className="px-2 py-0.5 bg-amber-500/30 hover:bg-amber-500/50 border border-amber-400/60 rounded text-[10px] font-bold text-amber-100 transition-colors shrink-0"
                >
                  Auto-Fix
                </button>
              )}
            </div>
          )}

          {/* Condition Header Integration Slot for IF blocks */}
          {(block.type === 'control_if' || block.type === 'control_if_else') && (
            <div 
              onDragOver={(e) => {
                e.preventDefault();
                e.stopPropagation();
                setActiveDropZone(`condition-${block.id}`);
              }}
              onDragLeave={(e) => {
                e.stopPropagation();
                if (activeDropZone === `condition-${block.id}`) setActiveDropZone(null);
              }}
              onDrop={(e) => {
                e.preventDefault();
                e.stopPropagation();
                if (draggedItem) {
                  onDropOnTarget('condition_integrate', block.id, draggedItem);
                }
              }}
              className={cn(
                "mx-2.5 my-1.5 p-2 rounded-lg border transition-all text-[11px] flex flex-wrap items-center justify-between gap-2",
                activeDropZone === `condition-${block.id}`
                  ? "bg-amber-500/25 border-amber-400 text-amber-200 shadow-md ring-2 ring-amber-400/50"
                  : "bg-black/50 border-white/10 text-slate-300"
              )}
            >
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="font-bold text-orange-400 uppercase font-mono">IF CONDITION:</span>
                <span className="font-mono text-cyan-300 font-bold bg-cyan-950/60 px-2 py-0.5 rounded border border-cyan-500/30">
                  {formatConditionLabel(block.params)}
                </span>
              </div>

              <span className="text-[10px] text-slate-400 italic">
                {activeDropZone === `condition-${block.id}`
                  ? 'Release to integrate sensor/operator condition!'
                  : 'Drop Sensor/Operator block here to integrate'}
              </span>
            </div>
          )}

          {/* Parameter Controls */}
          <div className="p-2.5 space-y-2 bg-black/40" onClick={(e) => e.stopPropagation()}>
            {renderBlockParameters(block)}
          </div>

          {/* Nested Children Container (THEN Branch / Loop body) */}
          {block.children !== undefined && (
            <div
              onDragOver={(e) => {
                e.preventDefault();
                e.stopPropagation();
                setActiveDropZone(`then-${block.id}`);
              }}
              onDragLeave={(e) => {
                e.stopPropagation();
                if (activeDropZone === `then-${block.id}`) setActiveDropZone(null);
              }}
              onDrop={(e) => {
                e.preventDefault();
                e.stopPropagation();
                if (draggedItem) {
                  onDropOnTarget('inside_children', block.id, draggedItem);
                }
              }}
              className={cn(
                "p-2.5 bg-black/50 border-t border-white/5 space-y-1 transition-all rounded-b-xl",
                activeDropZone === `then-${block.id}`
                  ? "bg-emerald-500/15 border-2 border-dashed border-emerald-400/80 ring-2 ring-emerald-500/30"
                  : ""
              )}
            >
              <div className="flex items-center justify-between text-[11px] font-bold text-slate-400 mb-1">
                <div className="flex items-center gap-1.5">
                  <CornerDownRight className="w-3.5 h-3.5 text-emerald-400" />
                  <span className="uppercase tracking-wider text-emerald-300">
                    {block.type === 'event_loop' ? 'LOOP CYCLE (ACTIONS TO RUN):' : block.type === 'event_setup' ? 'STARTUP SETUP ACTIONS:' : 'THEN DO ACTIONS:'}
                  </span>
                </div>

                <span className="text-[10px] text-slate-400 font-normal">
                  Drop block here to nest
                </span>
              </div>

              {block.children.length === 0 ? (
                <div className={cn(
                  "p-3 border-2 border-dashed rounded-lg text-center text-[11px] transition-colors",
                  activeDropZone === `then-${block.id}`
                    ? "border-emerald-400 bg-emerald-500/20 text-emerald-200 font-bold animate-pulse"
                    : "border-white/10 text-slate-500 hover:border-white/20"
                )}>
                  {activeDropZone === `then-${block.id}`
                    ? '📥 Drop now to nest inside this block!'
                    : 'Empty branch. Drag any block from the toolbox and drop it here.'}
                </div>
              ) : (
                <div className="space-y-0">
                  {block.children.map((child, idx) => renderBlockNode(child, block.id, true, `child-${child.id}-${idx}`))}
                </div>
              )}
            </div>
          )}

          {/* Else Children Container (ELSE Branch for IF-ELSE) */}
          {block.elseChildren !== undefined && (
            <div
              onDragOver={(e) => {
                e.preventDefault();
                e.stopPropagation();
                setActiveDropZone(`else-${block.id}`);
              }}
              onDragLeave={(e) => {
                e.stopPropagation();
                if (activeDropZone === `else-${block.id}`) setActiveDropZone(null);
              }}
              onDrop={(e) => {
                e.preventDefault();
                e.stopPropagation();
                if (draggedItem) {
                  onDropOnTarget('inside_else', block.id, draggedItem);
                }
              }}
              className={cn(
                "p-2.5 bg-black/70 border-t border-white/10 space-y-1 transition-all rounded-b-xl",
                activeDropZone === `else-${block.id}`
                  ? "bg-rose-500/15 border-2 border-dashed border-rose-400/80 ring-2 ring-rose-500/30"
                  : ""
              )}
            >
              <div className="flex items-center justify-between text-[11px] font-bold text-slate-400 mb-1">
                <div className="flex items-center gap-1.5">
                  <CornerDownRight className="w-3.5 h-3.5 text-rose-400" />
                  <span className="uppercase tracking-wider text-rose-300">
                    ELSE (WHEN CONDITION IS FALSE):
                  </span>
                </div>

                <span className="text-[10px] text-slate-400 font-normal">
                  Drop block here to nest
                </span>
              </div>

              {block.elseChildren.length === 0 ? (
                <div className={cn(
                  "p-3 border-2 border-dashed rounded-lg text-center text-[11px] transition-colors",
                  activeDropZone === `else-${block.id}`
                    ? "border-rose-400 bg-rose-500/20 text-rose-200 font-bold animate-pulse"
                    : "border-white/10 text-slate-500 hover:border-white/20"
                )}>
                  {activeDropZone === `else-${block.id}`
                    ? '📥 Drop now to nest in ELSE branch!'
                    : 'No ELSE actions. Drag a block here to handle false condition.'}
                </div>
              ) : (
                <div className="space-y-0">
                  {block.elseChildren.map((child, idx) => renderBlockNode(child, block.id, true, `else-${child.id}-${idx}`))}
                </div>
              )}
            </div>
          )}
        </div>

        {!isRoot && renderDropInsertionLine('after_block', block.id)}
      </React.Fragment>
    );
  };

  // Specific parameter inputs supporting ALL custom builder components
  const renderBlockParameters = (block: CodeBlock) => {
    switch (block.type) {
      // 1. Servo Motor
      case 'actuator_servo_angle': {
        const angle = block.params.angle ?? 90;
        const isInvalid = angle < 0 || angle > 180 || isNaN(angle);

        return (
          <div className="flex flex-wrap items-center gap-2 font-mono">
            <span className="text-slate-400">Pin:</span>
            <select
              value={block.params.pin || '6'}
              onChange={(e) => onUpdateBlockParam(block.id, 'pin', e.target.value)}
              className="bg-slate-900 border border-white/15 rounded px-2 py-0.5 text-xs text-white"
            >
              {['3', '5', '6', '9', '10', '11'].map(p => (
                <option key={p} value={p}>D{p} (PWM)</option>
              ))}
            </select>

            <span className="text-slate-400">Angle:</span>
            <div className={cn(
              "flex items-center gap-1 bg-slate-900 border rounded px-2 py-0.5",
              isInvalid ? "border-red-500 text-red-300" : "border-white/15 text-white"
            )}>
              <input
                type="number"
                min="0"
                max="180"
                value={angle}
                onChange={(e) => onUpdateBlockParam(block.id, 'angle', parseFloat(e.target.value))}
                className="w-12 bg-transparent text-center font-bold outline-none"
              />
              <span className="text-slate-400">°</span>
            </div>

            <div className="flex items-center gap-1 ml-auto">
              {[0, 45, 90, 180].map(deg => (
                <button
                  key={deg}
                  type="button"
                  onClick={() => onUpdateBlockParam(block.id, 'angle', deg)}
                  className={cn(
                    "px-1.5 py-0.5 rounded text-[10px] font-bold border transition-colors",
                    angle === deg ? "bg-emerald-500/20 border-emerald-500/50 text-emerald-300" : "bg-black/30 border-white/5 text-slate-400 hover:text-white"
                  )}
                >
                  {deg}°
                </button>
              ))}
            </div>
          </div>
        );
      }

      // 2. Stepper Motor
      case 'actuator_stepper_motor': {
        return (
          <div className="flex flex-wrap items-center gap-2 font-mono">
            <span className="text-slate-400">Speed:</span>
            <div className="flex items-center gap-1 bg-slate-900 border border-white/15 rounded px-2 py-0.5">
              <input
                type="number"
                min="1"
                max="30"
                value={block.params.speed ?? 15}
                onChange={(e) => onUpdateBlockParam(block.id, 'speed', parseInt(e.target.value, 10))}
                className="w-12 bg-transparent text-center font-bold text-white outline-none"
              />
              <span className="text-slate-400 text-[10px]">RPM</span>
            </div>

            <span className="text-slate-400">Steps:</span>
            <select
              value={block.params.steps ?? 512}
              onChange={(e) => onUpdateBlockParam(block.id, 'steps', parseInt(e.target.value, 10))}
              className="bg-slate-900 border border-white/15 rounded px-2 py-0.5 text-xs text-white"
            >
              <option value="512">512 steps (90°)</option>
              <option value="1024">1024 steps (180°)</option>
              <option value="2048">2048 steps (360° full)</option>
            </select>

            <span className="text-slate-400">Dir:</span>
            <button
              type="button"
              onClick={() => onUpdateBlockParam(block.id, 'direction', block.params.direction === 'CCW' ? 'CW' : 'CCW')}
              className="px-2 py-0.5 bg-black/40 border border-white/15 rounded text-xs font-bold text-cyan-300"
            >
              {block.params.direction === 'CCW' ? 'Counter-Clockwise (CCW)' : 'Clockwise (CW)'}
            </button>
          </div>
        );
      }

      // 3. I2C 16x2 LCD Display
      case 'actuator_lcd_i2c': {
        return (
          <div className="flex flex-wrap items-center gap-2 font-mono">
            <span className="text-slate-400">Row:</span>
            <select
              value={block.params.row ?? 0}
              onChange={(e) => onUpdateBlockParam(block.id, 'row', parseInt(e.target.value, 10))}
              className="bg-slate-900 border border-white/15 rounded px-2 py-0.5 text-xs text-white"
            >
              <option value="0">Row 0 (Top)</option>
              <option value="1">Row 1 (Bottom)</option>
            </select>

            <span className="text-slate-400">Col:</span>
            <input
              type="number"
              min="0"
              max="15"
              value={block.params.col ?? 0}
              onChange={(e) => onUpdateBlockParam(block.id, 'col', parseInt(e.target.value, 10))}
              className="w-10 bg-slate-900 border border-white/15 rounded text-center text-white font-bold"
            />

            <span className="text-slate-400">Text:</span>
            <input
              type="text"
              maxLength={16}
              value={block.params.text ?? 'Hello World'}
              onChange={(e) => onUpdateBlockParam(block.id, 'text', e.target.value)}
              className="bg-slate-900 border border-white/15 rounded px-2 py-0.5 text-xs text-cyan-300 font-bold flex-1 min-w-[120px]"
            />
          </div>
        );
      }

      // 4. L298N Motor Driver
      case 'actuator_motor_driver': {
        return (
          <div className="flex flex-wrap items-center gap-2 font-mono">
            <span className="text-slate-400">Direction:</span>
            <select
              value={block.params.direction || 'FORWARD'}
              onChange={(e) => onUpdateBlockParam(block.id, 'direction', e.target.value)}
              className="bg-slate-900 border border-white/15 rounded px-2 py-0.5 text-xs text-emerald-300 font-bold"
            >
              <option value="FORWARD">FORWARD</option>
              <option value="REVERSE">REVERSE</option>
            </select>

            <span className="text-slate-400">Speed (0-255):</span>
            <input
              type="number"
              min="0"
              max="255"
              value={block.params.speed ?? 200}
              onChange={(e) => onUpdateBlockParam(block.id, 'speed', parseInt(e.target.value, 10))}
              className="w-14 bg-slate-900 border border-white/15 rounded text-center text-white font-bold"
            />
          </div>
        );
      }

      // 5. DHT11 Sensor
      case 'sensor_dht11': {
        return (
          <div className="flex items-center gap-2 font-mono">
            <span className="text-slate-400">Pin:</span>
            <span className="text-cyan-300 font-bold px-1.5 py-0.5 bg-black/40 rounded border border-white/10">D{block.params.pin || '2'}</span>
            <span className="text-slate-400">Measure:</span>
            <select
              value={block.params.readType || 'temperature'}
              onChange={(e) => onUpdateBlockParam(block.id, 'readType', e.target.value)}
              className="bg-slate-900 border border-white/15 rounded px-2 py-0.5 text-xs text-cyan-300 font-bold"
            >
              <option value="temperature">Temperature (°C)</option>
              <option value="humidity">Humidity (%RH)</option>
            </select>
          </div>
        );
      }

      // 6. Variable Set Block (With type check detection!)
      case 'var_set': {
        const isConst = block.params.isConstant === true || block.params.mode === 'const';
        const sourceType = block.params.sourceType || 'constant';
        const isInvalidConstAssignment = isConst && (sourceType === 'digital_read' || sourceType === 'analog_read' || sourceType === 'sensor_read');

        return (
          <div className="space-y-2 font-mono">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-slate-400">Variable:</span>
              <input aria-label="varName"
                type="text"
                value={block.params.varName ?? 'threshold'}
                onChange={(e) => onUpdateBlockParam(block.id, 'varName', e.target.value)}
                className="w-24 bg-slate-900 border border-white/15 rounded px-2 py-0.5 text-xs text-white font-bold"
                placeholder="varName"
              />

              <span className="text-slate-400">Mode:</span>
              <select
                value={isConst ? 'const' : 'dynamic'}
                onChange={(e) => {
                  const makeConst = e.target.value === 'const';
                  onUpdateBlockParam(block.id, 'isConstant', makeConst);
                  onUpdateBlockParam(block.id, 'mode', makeConst ? 'const' : 'dynamic');
                }}
                className={cn(
                  "bg-slate-900 border rounded px-2 py-0.5 text-xs font-bold transition-colors",
                  isInvalidConstAssignment 
                    ? "border-red-500 bg-red-950/80 text-red-300 ring-1 ring-red-500" 
                    : "border-white/15 text-amber-300"
                )}
              >
                <option value="const">Constant (const int)</option>
                <option value="dynamic">Dynamic (runtime variable)</option>
              </select>

              <span className="text-slate-400">Assign:</span>
              <select
                value={sourceType}
                onChange={(e) => {
                  const newSource = e.target.value;
                  onUpdateBlockParam(block.id, 'sourceType', newSource);
                  if (newSource === 'digital_read') {
                    onUpdateBlockParam(block.id, 'value', 'digitalRead(2)');
                  } else if (newSource === 'analog_read') {
                    onUpdateBlockParam(block.id, 'value', 'analogRead(A0)');
                  } else if (newSource === 'sensor_read') {
                    onUpdateBlockParam(block.id, 'value', 'readUltrasonicDistance(9, 10)');
                  } else {
                    onUpdateBlockParam(block.id, 'value', 20);
                  }
                }}
                className={cn(
                  "bg-slate-900 border rounded px-2 py-0.5 text-xs font-bold transition-colors",
                  isInvalidConstAssignment 
                    ? "border-red-500 bg-red-950/80 text-red-300 ring-1 ring-red-500" 
                    : "border-white/15 text-cyan-300"
                )}
              >
                <option value="constant">Constant Number</option>
                <option value="digital_read">Digital Read (D2)</option>
                <option value="analog_read">Analog Read (A0)</option>
                <option value="sensor_read">Sensor Read (Ultrasonic)</option>
              </select>

              {sourceType === 'constant' && (
                <input
                  type="number"
                  value={block.params.value ?? 20}
                  onChange={(e) => onUpdateBlockParam(block.id, 'value', parseFloat(e.target.value) || 0)}
                  className="w-16 bg-slate-900 border border-white/15 rounded text-center text-white font-bold"
                />
              )}
            </div>

            {isInvalidConstAssignment && (
              <div className="flex items-center gap-1.5 text-[11px] text-red-300 bg-red-500/10 border border-red-500/30 rounded p-1.5">
                <AlertOctagon className="w-3.5 h-3.5 text-red-400 shrink-0" />
                <span>
                  <strong>Syntax Violation:</strong> Placing a dynamic digital/analog read into a constant variable assignment is invalid in C++.
                </span>
                <button
                  type="button"
                  onClick={() => {
                    onUpdateBlockParam(block.id, 'isConstant', false);
                    onUpdateBlockParam(block.id, 'mode', 'dynamic');
                  }}
                  className="ml-auto px-2 py-0.5 bg-red-500/30 hover:bg-red-500/50 border border-red-400/60 rounded text-[10px] font-bold text-white transition-colors"
                >
                  Make Dynamic
                </button>
              </div>
            )}
          </div>
        );
      }

      // 7. HC-05 Bluetooth Serial
      case 'comm_bluetooth_hc05': {
        return (
          <div className="flex items-center gap-2 font-mono">
            <span className="text-slate-400">Command Target:</span>
            <input
              type="text"
              maxLength={1}
              value={block.params.command ?? 'A'}
              onChange={(e) => onUpdateBlockParam(block.id, 'command', e.target.value)}
              className="w-10 bg-slate-900 border border-white/15 rounded text-center text-white font-bold"
            />
            <span className="text-slate-500 italic text-[11px]">(RX: D10, TX: D11 at 9600 baud)</span>
          </div>
        );
      }

      // 8. Conditionals (IF, IF-ELSE with compound AND / OR / NOT operators)
      case 'control_if_else':
      case 'control_if': {
        const isUltrasonic = block.params.sensorType === 'ultrasonic' || !block.params.sensorType;
        const isButton = block.params.sensorType === 'button';
        const isPir = block.params.sensorType === 'pir';
        const isCustom = block.params.sensorType === 'custom';
        const isVar = block.params.sensorType === 'variable';
        const isAnalogPin = block.params.sensorType === 'analog_pin';
        const isDigitalPin = block.params.sensorType === 'digital_pin';

        const logicOp = block.params.logicOp || 'none'; // 'none' | 'AND' | 'OR'
        const hasCompound = logicOp === 'AND' || logicOp === 'OR';
        const isInverted = block.params.invertCondition === true;

        const isUltrasonic2 = block.params.sensorType2 === 'ultrasonic';
        const isButton2 = block.params.sensorType2 === 'button';
        const isPir2 = block.params.sensorType2 === 'pir';
        const isCustom2 = block.params.sensorType2 === 'custom';
        const isVar2 = block.params.sensorType2 === 'variable';
        const isAnalogPin2 = block.params.sensorType2 === 'analog_pin';
        const isDigitalPin2 = block.params.sensorType2 === 'digital_pin';

        return (
          <div className="space-y-3 font-mono">
            {/* Condition 1 Row */}
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-orange-400 font-bold">IF</span>

              {/* NOT Inversion Button */}
              <button aria-label="Toggle NOT (!) boolean inversion"
                type="button"
                onClick={() => onUpdateBlockParam(block.id, 'invertCondition', !isInverted)}
                className={cn(
                  "px-2 py-0.5 rounded text-xs font-bold border transition-colors",
                  isInverted 
                    ? "bg-purple-500/25 border-purple-400 text-purple-200 ring-1 ring-purple-400/50" 
                    : "bg-black/30 border-white/10 text-slate-400 hover:text-white"
                )}
                title="Toggle NOT (!) boolean inversion"
              >
                {isInverted ? 'NOT (!)' : '!'}
              </button>

              {/* Primary Sensor / Expression Selector */}
              <select
                value={block.params.sensorType || 'ultrasonic'}
                onChange={(e) => {
                  const val = e.target.value;
                  onUpdateBlockParam(block.id, 'sensorType', val);
                  if (val === 'button' || val === 'pir') {
                    onUpdateBlockParam(block.id, 'operator', '==');
                    onUpdateBlockParam(block.id, 'threshold', val === 'pir' ? 'HIGH' : 'LOW');
                  } else if (val === 'ldr') {
                    onUpdateBlockParam(block.id, 'operator', '<');
                    onUpdateBlockParam(block.id, 'threshold', 400);
                  } else if (val === 'temp_ds18b20') {
                    onUpdateBlockParam(block.id, 'operator', '>');
                    onUpdateBlockParam(block.id, 'threshold', 30);
                  } else if (val === 'gas_mq2') {
                    onUpdateBlockParam(block.id, 'operator', '>');
                    onUpdateBlockParam(block.id, 'threshold', 350);
                  }
                }}
                className="bg-slate-900 border border-white/15 rounded px-2 py-0.5 text-xs text-white"
              >
                <option value="ultrasonic">Ultrasonic HC-SR04 Distance</option>
                <option value="temp_ds18b20">DS18B20 Temp Probe</option>
                <option value="gas_mq2">MQ-2 Smoke / Gas Sensor</option>
                <option value="ldr">LDR Light Sensor</option>
                <option value="button">Push Button Switch</option>
                <option value="pir">PIR Motion Detector</option>
                <option value="soil_moisture">Soil Moisture Sensor</option>
                <option value="water_level">Water Level Sensor</option>
                <option value="analog_pin">Analog Read (Pin)</option>
                <option value="digital_pin">Digital Read (Pin)</option>
                <option value="variable">Variable Value</option>
                <option value="custom">Custom C++ Expression</option>
              </select>

              {/* Pin pickers if pin-dependent */}
              {(isButton || isPir || isDigitalPin) && (
                <select
                  value={block.params.pin || '2'}
                  onChange={(e) => onUpdateBlockParam(block.id, 'pin', e.target.value)}
                  className="bg-slate-900 border border-white/15 rounded px-1.5 py-0.5 text-xs text-cyan-300 font-bold"
                >
                  {[2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13].map(p => (
                    <option key={p} value={String(p)}>D{p}</option>
                  ))}
                </select>
              )}

              {(block.params.sensorType === 'ldr' || block.params.sensorType === 'gas_mq2' || block.params.sensorType === 'soil_moisture' || block.params.sensorType === 'water_level' || isAnalogPin) && (
                <select
                  value={block.params.pin || 'A0'}
                  onChange={(e) => onUpdateBlockParam(block.id, 'pin', e.target.value)}
                  className="bg-slate-900 border border-white/15 rounded px-1.5 py-0.5 text-xs text-cyan-300 font-bold"
                >
                  {['A0', 'A1', 'A2', 'A3', 'A4', 'A5'].map(p => (
                    <option key={p} value={p}>{p}</option>
                  ))}
                </select>
              )}

              {isVar && (
                <input aria-label="varName"
                  type="text"
                  value={block.params.varName ?? 'sensorVal'}
                  onChange={(e) => onUpdateBlockParam(block.id, 'varName', e.target.value)}
                  className="w-20 bg-slate-900 border border-white/15 rounded px-1.5 py-0.5 text-xs text-cyan-300 font-bold"
                  placeholder="varName"
                />
              )}

              {!isCustom && (
                <>
                  <select
                    value={block.params.operator || '<'}
                    onChange={(e) => onUpdateBlockParam(block.id, 'operator', e.target.value)}
                    className="bg-slate-900 border border-white/15 rounded px-2 py-0.5 text-xs text-cyan-300 font-bold"
                  >
                    <option value="<">&lt; Less</option>
                    <option value="<=">&le; Less/Eq</option>
                    <option value=">">&gt; Greater</option>
                    <option value=">=">&ge; Greater/Eq</option>
                    <option value="==">== Equal</option>
                    <option value="!=">!= Not Eq</option>
                  </select>

                  {isButton || isPir ? (
                    <select
                      value={block.params.threshold || (isButton ? 'LOW' : 'HIGH')}
                      onChange={(e) => onUpdateBlockParam(block.id, 'threshold', e.target.value)}
                      className="bg-slate-900 border border-white/15 rounded px-2 py-0.5 text-xs text-emerald-300 font-bold"
                    >
                      <option value="LOW">LOW (Pressed/Active)</option>
                      <option value="HIGH">HIGH (Triggered)</option>
                    </select>
                  ) : (
                    <div className="flex items-center gap-1 bg-slate-900 border border-white/15 rounded px-2 py-0.5">
                      <input
                        type="number"
                        value={block.params.threshold ?? (isUltrasonic ? 20 : 400)}
                        onChange={(e) => onUpdateBlockParam(block.id, 'threshold', parseFloat(e.target.value))}
                        className="w-14 bg-transparent text-center font-bold text-white outline-none"
                      />
                      <span className="text-slate-400 text-[10px]">
                        {isUltrasonic ? 'cm' : block.params.sensorType === 'temp_ds18b20' ? '°C' : block.params.sensorType === 'gas_mq2' ? 'ppm' : ''}
                      </span>
                    </div>
                  )}
                </>
              )}

              {isCustom && (
                <input aria-label="e.g. digitalRead(2) == LOW"
                  type="text"
                  value={block.params.customCondition ?? 'digitalRead(2) == LOW'}
                  onChange={(e) => onUpdateBlockParam(block.id, 'customCondition', e.target.value)}
                  placeholder="e.g. digitalRead(2) == LOW"
                  className="bg-slate-900 border border-white/15 rounded px-2 py-0.5 text-xs text-cyan-300 font-bold flex-1 min-w-[160px]"
                />
              )}
            </div>

            {/* Ultrasonic Pin Info */}
            {isUltrasonic && (
              <div className="flex items-center gap-3 text-[11px] text-slate-400 pl-4 border-l-2 border-orange-500/30">
                <span>Trig: <strong>D{block.params.trigPin || '9'}</strong></span>
                <span>Echo: <strong>D{block.params.echoPin || '10'}</strong></span>
                <span className="text-slate-500 italic">(Range: 2–400 cm)</span>
              </div>
            )}

            {/* Operator Chain Selector: Single Condition vs AND (&&) vs OR (||) */}
            <div className="flex items-center gap-2 pt-1 border-t border-white/10">
              <span className="text-slate-400 text-xs">Compound Logic:</span>
              <div className="flex items-center gap-1 bg-black/40 border border-white/10 p-0.5 rounded-lg">
                <button
                  type="button"
                  onClick={() => onUpdateBlockParam(block.id, 'logicOp', 'none')}
                  className={cn(
                    "px-2 py-0.5 rounded text-[11px] font-bold transition-all",
                    !hasCompound ? "bg-white/20 text-white shadow-sm" : "text-slate-400 hover:text-white"
                  )}
                >
                  Single Condition
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onUpdateBlockParam(block.id, 'logicOp', 'AND');
                    if (!block.params.sensorType2) {
                      onUpdateBlockParam(block.id, 'sensorType2', 'ldr');
                      onUpdateBlockParam(block.id, 'operator2', '<');
                      onUpdateBlockParam(block.id, 'threshold2', 400);
                    }
                  }}
                  className={cn(
                    "px-2 py-0.5 rounded text-[11px] font-bold transition-all flex items-center gap-1",
                    logicOp === 'AND' ? "bg-cyan-500/25 border border-cyan-400/50 text-cyan-200 shadow-sm" : "text-slate-400 hover:text-cyan-300"
                  )}
                >
                  <span>AND (&amp;&amp;)</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onUpdateBlockParam(block.id, 'logicOp', 'OR');
                    if (!block.params.sensorType2) {
                      onUpdateBlockParam(block.id, 'sensorType2', 'button');
                      onUpdateBlockParam(block.id, 'operator2', '==');
                      onUpdateBlockParam(block.id, 'threshold2', 'LOW');
                    }
                  }}
                  className={cn(
                    "px-2 py-0.5 rounded text-[11px] font-bold transition-all flex items-center gap-1",
                    logicOp === 'OR' ? "bg-purple-500/25 border border-purple-400/50 text-purple-200 shadow-sm" : "text-slate-400 hover:text-purple-300"
                  )}
                >
                  <span>OR (||)</span>
                </button>
              </div>
            </div>

            {/* Condition 2 Row (When AND / OR is active) */}
            {hasCompound && (
              <div className="flex flex-wrap items-center gap-2 p-2 bg-black/50 border border-cyan-500/20 rounded-lg">
                <span className={cn(
                  "font-mono font-bold text-xs px-2 py-0.5 rounded border",
                  logicOp === 'AND' ? "bg-cyan-500/20 border-cyan-400/50 text-cyan-300" : "bg-purple-500/20 border-purple-400/50 text-purple-300"
                )}>
                  {logicOp === 'AND' ? 'AND (&&)' : 'OR (||)'}
                </span>

                <select
                  value={block.params.sensorType2 || 'ldr'}
                  onChange={(e) => {
                    const val = e.target.value;
                    onUpdateBlockParam(block.id, 'sensorType2', val);
                    if (val === 'button' || val === 'pir') {
                      onUpdateBlockParam(block.id, 'operator2', '==');
                      onUpdateBlockParam(block.id, 'threshold2', val === 'pir' ? 'HIGH' : 'LOW');
                    } else if (val === 'ldr') {
                      onUpdateBlockParam(block.id, 'operator2', '<');
                      onUpdateBlockParam(block.id, 'threshold2', 400);
                    } else if (val === 'temp_ds18b20') {
                      onUpdateBlockParam(block.id, 'operator2', '>');
                      onUpdateBlockParam(block.id, 'threshold2', 30);
                    } else if (val === 'gas_mq2') {
                      onUpdateBlockParam(block.id, 'operator2', '>');
                      onUpdateBlockParam(block.id, 'threshold2', 350);
                    }
                  }}
                  className="bg-slate-900 border border-white/15 rounded px-2 py-0.5 text-xs text-white"
                >
                  <option value="ldr">LDR Light Sensor</option>
                  <option value="button">Push Button Switch</option>
                  <option value="pir">PIR Motion Detector</option>
                  <option value="ultrasonic">Ultrasonic HC-SR04 Distance</option>
                  <option value="temp_ds18b20">DS18B20 Temp Probe</option>
                  <option value="gas_mq2">MQ-2 Smoke / Gas Sensor</option>
                  <option value="soil_moisture">Soil Moisture Sensor</option>
                  <option value="water_level">Water Level Sensor</option>
                  <option value="analog_pin">Analog Read (Pin)</option>
                  <option value="digital_pin">Digital Read (Pin)</option>
                  <option value="variable">Variable Value</option>
                  <option value="custom">Custom C++ Expression</option>
                </select>

                {(isButton2 || isPir2 || isDigitalPin2) && (
                  <select
                    value={block.params.pin2 || '2'}
                    onChange={(e) => onUpdateBlockParam(block.id, 'pin2', e.target.value)}
                    className="bg-slate-900 border border-white/15 rounded px-1.5 py-0.5 text-xs text-cyan-300 font-bold"
                  >
                    {[2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13].map(p => (
                      <option key={p} value={String(p)}>D{p}</option>
                    ))}
                  </select>
                )}

                {(block.params.sensorType2 === 'ldr' || block.params.sensorType2 === 'gas_mq2' || block.params.sensorType2 === 'soil_moisture' || block.params.sensorType2 === 'water_level' || isAnalogPin2) && (
                  <select
                    value={block.params.pin2 || 'A0'}
                    onChange={(e) => onUpdateBlockParam(block.id, 'pin2', e.target.value)}
                    className="bg-slate-900 border border-white/15 rounded px-1.5 py-0.5 text-xs text-cyan-300 font-bold"
                  >
                    {['A0', 'A1', 'A2', 'A3', 'A4', 'A5'].map(p => (
                      <option key={p} value={p}>{p}</option>
                    ))}
                  </select>
                )}

                {isVar2 && (
                  <input aria-label="varName"
                    type="text"
                    value={block.params.varName2 ?? 'sensorVal2'}
                    onChange={(e) => onUpdateBlockParam(block.id, 'varName2', e.target.value)}
                    className="w-20 bg-slate-900 border border-white/15 rounded px-1.5 py-0.5 text-xs text-cyan-300 font-bold"
                    placeholder="varName"
                  />
                )}

                {!isCustom2 && (
                  <>
                    <select
                      value={block.params.operator2 || '<'}
                      onChange={(e) => onUpdateBlockParam(block.id, 'operator2', e.target.value)}
                      className="bg-slate-900 border border-white/15 rounded px-2 py-0.5 text-xs text-cyan-300 font-bold"
                    >
                      <option value="<">&lt; Less</option>
                      <option value="<=">&le; Less/Eq</option>
                      <option value=">">&gt; Greater</option>
                      <option value=">=">&ge; Greater/Eq</option>
                      <option value="==">== Equal</option>
                      <option value="!=">!= Not Eq</option>
                    </select>

                    {isButton2 || isPir2 ? (
                      <select
                        value={block.params.threshold2 || (isButton2 ? 'LOW' : 'HIGH')}
                        onChange={(e) => onUpdateBlockParam(block.id, 'threshold2', e.target.value)}
                        className="bg-slate-900 border border-white/15 rounded px-2 py-0.5 text-xs text-emerald-300 font-bold"
                      >
                        <option value="LOW">LOW (Pressed/Active)</option>
                        <option value="HIGH">HIGH (Triggered)</option>
                      </select>
                    ) : (
                      <div className="flex items-center gap-1 bg-slate-900 border border-white/15 rounded px-2 py-0.5">
                        <input
                          type="number"
                          value={block.params.threshold2 ?? (isUltrasonic2 ? 20 : 400)}
                          onChange={(e) => onUpdateBlockParam(block.id, 'threshold2', parseFloat(e.target.value))}
                          className="w-14 bg-transparent text-center font-bold text-white outline-none"
                        />
                        <span className="text-slate-400 text-[10px]">
                          {isUltrasonic2 ? 'cm' : block.params.sensorType2 === 'temp_ds18b20' ? '°C' : block.params.sensorType2 === 'gas_mq2' ? 'ppm' : ''}
                        </span>
                      </div>
                    )}
                  </>
                )}

                {isCustom2 && (
                  <input aria-label="e.g. analogRead(A0) < 400"
                    type="text"
                    value={block.params.customCondition2 ?? 'analogRead(A0) < 400'}
                    onChange={(e) => onUpdateBlockParam(block.id, 'customCondition2', e.target.value)}
                    placeholder="e.g. analogRead(A0) < 400"
                    className="bg-slate-900 border border-white/15 rounded px-2 py-0.5 text-xs text-cyan-300 font-bold flex-1 min-w-[160px]"
                  />
                )}

                <button aria-label="Remove compound condition"
                  type="button"
                  onClick={() => onUpdateBlockParam(block.id, 'logicOp', 'none')}
                  className="ml-auto p-1 text-slate-500 hover:text-red-400 rounded transition-colors"
                  title="Remove compound condition"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
          </div>
        );
      }

      // 9. Digital Write (LED, Relay, Laser, Pump)
      case 'io_digital_write':
      case 'actuator_led':
      case 'actuator_relay':
      case 'actuator_laser':
      case 'actuator_pump': {
        return (
          <div className="flex flex-wrap items-center gap-2 font-mono">
            <span className="text-slate-400">Pin:</span>
            <select
              value={block.params.pin || '13'}
              onChange={(e) => onUpdateBlockParam(block.id, 'pin', e.target.value)}
              className="bg-slate-900 border border-white/15 rounded px-2 py-0.5 text-xs text-white"
            >
              {[2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13].map(p => (
                <option key={p} value={String(p)}>D{p}</option>
              ))}
            </select>

            <span className="text-slate-400">State:</span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => onUpdateBlockParam(block.id, 'state', 'HIGH')}
                className={cn(
                  "px-2 py-0.5 rounded text-xs font-bold border transition-colors",
                  block.params.state === 'HIGH' ? "bg-emerald-500/20 border-emerald-500/50 text-emerald-300" : "bg-black/30 border-white/10 text-slate-500"
                )}
              >
                HIGH (ON)
              </button>
              <button
                type="button"
                onClick={() => onUpdateBlockParam(block.id, 'state', 'LOW')}
                className={cn(
                  "px-2 py-0.5 rounded text-xs font-bold border transition-colors",
                  block.params.state === 'LOW' ? "bg-rose-500/20 border-rose-500/50 text-rose-300" : "bg-black/30 border-white/10 text-slate-500"
                )}
              >
                LOW (OFF)
              </button>
            </div>
          </div>
        );
      }

      // 10. PWM Analog Write (Motor, Vibrator)
      case 'io_analog_write':
      case 'actuator_vibrator': {
        const val = block.params.value ?? 128;
        const pin = String(block.params.pin || '3').replace('D', '');
        const isNonPwm = !['3', '5', '6', '9', '10', '11'].includes(pin);

        return (
          <div className="flex flex-wrap items-center gap-2 font-mono">
            <span className="text-slate-400">PWM Pin:</span>
            <select
              value={block.params.pin || '3'}
              onChange={(e) => onUpdateBlockParam(block.id, 'pin', e.target.value)}
              className={cn(
                "bg-slate-900 border rounded px-2 py-0.5 text-xs",
                isNonPwm ? "border-red-500 text-red-300" : "border-white/15 text-white"
              )}
            >
              {['3', '5', '6', '9', '10', '11'].map(p => (
                <option key={p} value={p}>D{p} (~PWM)</option>
              ))}
            </select>

            <span className="text-slate-400">Value (0-255):</span>
            <div className="flex items-center gap-1 bg-slate-900 border border-white/15 rounded px-2 py-0.5">
              <input
                type="number"
                min="0"
                max="255"
                value={val}
                onChange={(e) => onUpdateBlockParam(block.id, 'value', parseInt(e.target.value, 10))}
                className="w-14 bg-transparent text-center font-bold text-white outline-none"
              />
            </div>
            <input aria-label="Value"
              type="range"
              min="0"
              max="255"
              value={Math.max(0, Math.min(255, val))}
              onChange={(e) => onUpdateBlockParam(block.id, 'value', parseInt(e.target.value, 10))}
              className="w-20 accent-sky-400"
            />
          </div>
        );
      }

      // 11. Delay
      case 'control_wait': {
        return (
          <div className="flex items-center gap-2 font-mono">
            <span className="text-slate-400">Delay Time:</span>
            <div className="flex items-center gap-1 bg-slate-900 border border-white/15 rounded px-2 py-0.5">
              <input
                type="number"
                min="0"
                value={block.params.ms ?? 500}
                onChange={(e) => onUpdateBlockParam(block.id, 'ms', parseInt(e.target.value, 10))}
                className="w-16 bg-transparent text-center font-bold text-white outline-none"
              />
              <span className="text-slate-400 text-[10px]">ms</span>
            </div>
            <span className="text-slate-500 text-[11px]">
              ({((block.params.ms ?? 500) / 1000).toFixed(2)} sec)
            </span>
          </div>
        );
      }

      // 12. Buzzer Tone
      case 'actuator_buzzer_tone':
      case 'actuator_speaker': {
        return (
          <div className="flex flex-wrap items-center gap-2 font-mono">
            <span className="text-slate-400">Pin:</span>
            <select
              value={block.params.pin || '8'}
              onChange={(e) => onUpdateBlockParam(block.id, 'pin', e.target.value)}
              className="bg-slate-900 border border-white/15 rounded px-2 py-0.5 text-xs text-white"
            >
              {[3, 5, 6, 8, 9, 10, 11].map(p => (
                <option key={p} value={String(p)}>D{p}</option>
              ))}
            </select>
            <span className="text-slate-400">Frequency:</span>
            <div className="flex items-center gap-1 bg-slate-900 border border-white/15 rounded px-2 py-0.5">
              <input
                type="number"
                value={block.params.frequency ?? 1000}
                onChange={(e) => onUpdateBlockParam(block.id, 'frequency', parseInt(e.target.value, 10))}
                className="w-16 bg-transparent text-center font-bold text-white outline-none"
              />
              <span className="text-slate-400 text-[10px]">Hz</span>
            </div>
            <span className="text-slate-400">Duration:</span>
            <div className="flex items-center gap-1 bg-slate-900 border border-white/15 rounded px-2 py-0.5">
              <input
                type="number"
                value={block.params.duration ?? 250}
                onChange={(e) => onUpdateBlockParam(block.id, 'duration', parseInt(e.target.value, 10))}
                className="w-14 bg-transparent text-center font-bold text-white outline-none"
              />
              <span className="text-slate-400 text-[10px]">ms</span>
            </div>
          </div>
        );
      }

      // 13. Buzzer Stop
      case 'actuator_buzzer_stop': {
        return (
          <div className="flex items-center gap-2 font-mono">
            <span className="text-slate-400">Pin:</span>
            <select
              value={block.params.pin || '8'}
              onChange={(e) => onUpdateBlockParam(block.id, 'pin', e.target.value)}
              className="bg-slate-900 border border-white/15 rounded px-2 py-0.5 text-xs text-white"
            >
              {[3, 5, 6, 8, 9, 10, 11].map(p => (
                <option key={p} value={String(p)}>D{p}</option>
              ))}
            </select>
            <span className="text-slate-500 text-[11px] italic">Silences tone output on pin with noTone()</span>
          </div>
        );
      }

      // 14. HC-SR04 Ultrasonic Distance Sensor
      case 'sensor_ultrasonic': {
        const trig = block.params.trigPin || '9';
        const echo = block.params.echoPin || '10';
        return (
          <div className="flex flex-wrap items-center gap-2 font-mono">
            <span className="text-slate-400">Trig Pin:</span>
            <select
              value={trig}
              onChange={(e) => onUpdateBlockParam(block.id, 'trigPin', e.target.value)}
              className="bg-slate-900 border border-white/15 rounded px-2 py-0.5 text-xs text-cyan-300 font-bold"
            >
              {[2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map(p => (
                <option key={p} value={String(p)}>D{p}</option>
              ))}
            </select>

            <span className="text-slate-400">Echo Pin:</span>
            <select
              value={echo}
              onChange={(e) => onUpdateBlockParam(block.id, 'echoPin', e.target.value)}
              className="bg-slate-900 border border-white/15 rounded px-2 py-0.5 text-xs text-cyan-300 font-bold"
            >
              {[2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map(p => (
                <option key={p} value={String(p)}>D{p}</option>
              ))}
            </select>

            <span className="text-slate-400">Unit:</span>
            <span className="px-1.5 py-0.5 bg-black/40 border border-white/10 rounded text-cyan-300 font-bold text-xs">Centimeters (cm)</span>
          </div>
        );
      }

      // 15. DS18B20 1-Wire Temperature Sensor
      case 'sensor_temp_ds18b20': {
        return (
          <div className="flex items-center gap-2 font-mono">
            <span className="text-slate-400">Data Pin:</span>
            <select
              value={block.params.pin || '2'}
              onChange={(e) => onUpdateBlockParam(block.id, 'pin', e.target.value)}
              className="bg-slate-900 border border-white/15 rounded px-2 py-0.5 text-xs text-cyan-300 font-bold"
            >
              {[2, 3, 4, 5, 6, 7].map(p => (
                <option key={p} value={String(p)}>D{p}</option>
              ))}
            </select>
            <span className="text-slate-500 text-[11px] italic">(Dallas 1-Wire with 4.7kΩ pull-up, -55°C to +125°C)</span>
          </div>
        );
      }

      // 16. LDR / Light Dependent Resistor
      case 'sensor_ldr': {
        return (
          <div className="flex items-center gap-2 font-mono">
            <span className="text-slate-400">Analog Pin:</span>
            <select
              value={block.params.pin || 'A0'}
              onChange={(e) => onUpdateBlockParam(block.id, 'pin', e.target.value)}
              className="bg-slate-900 border border-white/15 rounded px-2 py-0.5 text-xs text-cyan-300 font-bold"
            >
              {['A0', 'A1', 'A2', 'A3', 'A4', 'A5'].map(p => (
                <option key={p} value={p}>{p}</option>
              ))}
            </select>
            <span className="text-slate-500 text-[11px] italic">(Reads 0-1023 ambient brightness)</span>
          </div>
        );
      }

      // 17. Push Button
      case 'sensor_button': {
        return (
          <div className="flex flex-wrap items-center gap-2 font-mono">
            <span className="text-slate-400">Pin:</span>
            <select
              value={block.params.pin || '2'}
              onChange={(e) => onUpdateBlockParam(block.id, 'pin', e.target.value)}
              className="bg-slate-900 border border-white/15 rounded px-2 py-0.5 text-xs text-cyan-300 font-bold"
            >
              {[2, 3, 4, 5, 6, 7, 8].map(p => (
                <option key={p} value={String(p)}>D{p}</option>
              ))}
            </select>
            <span className="text-slate-400">Active State:</span>
            <select
              value={block.params.activeState || 'LOW'}
              onChange={(e) => onUpdateBlockParam(block.id, 'activeState', e.target.value)}
              className="bg-slate-900 border border-white/15 rounded px-2 py-0.5 text-xs text-white"
            >
              <option value="LOW">LOW (Pressed with Pull-Up)</option>
              <option value="HIGH">HIGH (Pressed with Pull-Down)</option>
            </select>
          </div>
        );
      }

      // 18. IR Obstacle Sensor
      case 'sensor_ir': {
        return (
          <div className="flex items-center gap-2 font-mono">
            <span className="text-slate-400">OUT Pin:</span>
            <select
              value={block.params.pin || '2'}
              onChange={(e) => onUpdateBlockParam(block.id, 'pin', e.target.value)}
              className="bg-slate-900 border border-white/15 rounded px-2 py-0.5 text-xs text-cyan-300 font-bold"
            >
              {[2, 3, 4, 5, 6, 7, 8].map(p => (
                <option key={p} value={String(p)}>D{p}</option>
              ))}
            </select>
            <span className="text-slate-500 text-[11px] italic">(Detects obstacles when LOW)</span>
          </div>
        );
      }

      // 19. PIR Motion Sensor
      case 'sensor_pir': {
        return (
          <div className="flex items-center gap-2 font-mono">
            <span className="text-slate-400">OUT Pin:</span>
            <select
              value={block.params.pin || '2'}
              onChange={(e) => onUpdateBlockParam(block.id, 'pin', e.target.value)}
              className="bg-slate-900 border border-white/15 rounded px-2 py-0.5 text-xs text-cyan-300 font-bold"
            >
              {[2, 3, 4, 5, 6, 7, 8].map(p => (
                <option key={p} value={String(p)}>D{p}</option>
              ))}
            </select>
            <span className="text-slate-500 text-[11px] italic">(Goes HIGH when motion detected)</span>
          </div>
        );
      }

      // 20. Water Level / Depth Sensor
      case 'sensor_water_level': {
        return (
          <div className="flex items-center gap-2 font-mono">
            <span className="text-slate-400">Signal (S) Pin:</span>
            <select
              value={block.params.pin || 'A0'}
              onChange={(e) => onUpdateBlockParam(block.id, 'pin', e.target.value)}
              className="bg-slate-900 border border-white/15 rounded px-2 py-0.5 text-xs text-cyan-300 font-bold"
            >
              {['A0', 'A1', 'A2', 'A3', 'A4', 'A5'].map(p => (
                <option key={p} value={p}>{p}</option>
              ))}
            </select>
            <span className="text-slate-500 text-[11px] italic">(Reads 0-1023 water depth level)</span>
          </div>
        );
      }

      // 21. Soil Moisture Sensor
      case 'sensor_soil_moisture': {
        return (
          <div className="flex items-center gap-2 font-mono">
            <span className="text-slate-400">Analog Pin:</span>
            <select
              value={block.params.pin || 'A0'}
              onChange={(e) => onUpdateBlockParam(block.id, 'pin', e.target.value)}
              className="bg-slate-900 border border-white/15 rounded px-2 py-0.5 text-xs text-cyan-300 font-bold"
            >
              {['A0', 'A1', 'A2', 'A3', 'A4', 'A5'].map(p => (
                <option key={p} value={p}>{p}</option>
              ))}
            </select>
            <span className="text-slate-500 text-[11px] italic">(Higher value = drier soil)</span>
          </div>
        );
      }

      // 22. MQ-2 Gas / Smoke Sensor
      case 'sensor_gas_mq2': {
        return (
          <div className="flex items-center gap-2 font-mono">
            <span className="text-slate-400">AO Pin:</span>
            <select
              value={block.params.pin || 'A0'}
              onChange={(e) => onUpdateBlockParam(block.id, 'pin', e.target.value)}
              className="bg-slate-900 border border-white/15 rounded px-2 py-0.5 text-xs text-cyan-300 font-bold"
            >
              {['A0', 'A1', 'A2', 'A3', 'A4', 'A5'].map(p => (
                <option key={p} value={p}>{p}</option>
              ))}
            </select>
            <span className="text-slate-500 text-[11px] italic">(Detects Smoke, LPG, and CO in ppm)</span>
          </div>
        );
      }

      // 23. TCS3200 RGB Color Sensor
      case 'sensor_color_tcs3200': {
        return (
          <div className="flex flex-wrap items-center gap-2 font-mono">
            <span className="text-slate-400">OUT Pin:</span>
            <select
              value={block.params.outPin || '4'}
              onChange={(e) => onUpdateBlockParam(block.id, 'outPin', e.target.value)}
              className="bg-slate-900 border border-white/15 rounded px-2 py-0.5 text-xs text-cyan-300 font-bold"
            >
              {[2, 3, 4, 5, 6, 7].map(p => (
                <option key={p} value={String(p)}>D{p}</option>
              ))}
            </select>
            <span className="text-slate-400">Channel:</span>
            <select
              value={block.params.channel || 'red'}
              onChange={(e) => onUpdateBlockParam(block.id, 'channel', e.target.value)}
              className="bg-slate-900 border border-white/15 rounded px-2 py-0.5 text-xs text-white"
            >
              <option value="red">Red Filter</option>
              <option value="green">Green Filter</option>
              <option value="blue">Blue Filter</option>
              <option value="clear">Clear (No Filter)</option>
            </select>
          </div>
        );
      }

      // 24. MPU6050 6-Axis Gyro / Accelerometer
      case 'sensor_mpu6050': {
        return (
          <div className="flex items-center gap-2 font-mono">
            <span className="text-slate-400">Read Axis:</span>
            <select
              value={block.params.axis || 'pitch'}
              onChange={(e) => onUpdateBlockParam(block.id, 'axis', e.target.value)}
              className="bg-slate-900 border border-white/15 rounded px-2 py-0.5 text-xs text-cyan-300 font-bold"
            >
              <option value="pitch">Pitch Angle</option>
              <option value="roll">Roll Angle</option>
              <option value="accel_x">Accel X</option>
              <option value="accel_y">Accel Y</option>
              <option value="accel_z">Accel Z</option>
            </select>
            <span className="text-slate-500 text-[11px] italic">(I2C: SDA A4, SCL A5)</span>
          </div>
        );
      }

      // 25. 2-Axis Joystick
      case 'sensor_joystick': {
        return (
          <div className="flex items-center gap-2 font-mono">
            <span className="text-slate-400">Measure:</span>
            <select
              value={block.params.axis || 'X'}
              onChange={(e) => onUpdateBlockParam(block.id, 'axis', e.target.value)}
              className="bg-slate-900 border border-white/15 rounded px-2 py-0.5 text-xs text-cyan-300 font-bold"
            >
              <option value="X">VRx Axis (A0)</option>
              <option value="Y">VRy Axis (A1)</option>
              <option value="SW">Button SW (D2)</option>
            </select>
          </div>
        );
      }

      // 26. 4x4 Keypad
      case 'sensor_keypad': {
        return (
          <div className="flex items-center gap-2 font-mono">
            <span className="text-slate-400">Keypad Matrix:</span>
            <span className="px-2 py-0.5 bg-black/40 border border-white/10 rounded text-cyan-300 font-bold text-xs">
              4x4 Matrix (Rows D9-D6, Cols D5-D2)
            </span>
          </div>
        );
      }

      // 27. Rotary Encoder
      case 'sensor_rotary_encoder': {
        return (
          <div className="flex items-center gap-2 font-mono">
            <span className="text-slate-400">Pins:</span>
            <span className="px-2 py-0.5 bg-black/40 border border-white/10 rounded text-cyan-300 font-bold text-xs">
              CLK: D2, DT: D3, SW: D4
            </span>
          </div>
        );
      }

      // 28. Potentiometer
      case 'sensor_potentiometer': {
        return (
          <div className="flex items-center gap-2 font-mono">
            <span className="text-slate-400">Pin:</span>
            <select
              value={block.params.pin || 'A0'}
              onChange={(e) => onUpdateBlockParam(block.id, 'pin', e.target.value)}
              className="bg-slate-900 border border-white/15 rounded px-2 py-0.5 text-xs text-cyan-300 font-bold"
            >
              {['A0', 'A1', 'A2', 'A3', 'A4', 'A5'].map(p => (
                <option key={p} value={p}>{p}</option>
              ))}
            </select>
            <span className="text-slate-500 text-[11px] italic">(Reads 0-1023 knob position)</span>
          </div>
        );
      }

      // 29. DC Motor Speed & Direction
      case 'actuator_dc_motor': {
        const speed = block.params.speed ?? 200;
        return (
          <div className="flex flex-wrap items-center gap-2 font-mono">
            <span className="text-slate-400">PWM Pin:</span>
            <select
              value={block.params.pin || '5'}
              onChange={(e) => onUpdateBlockParam(block.id, 'pin', e.target.value)}
              className="bg-slate-900 border border-white/15 rounded px-2 py-0.5 text-xs text-white"
            >
              {['3', '5', '6', '9', '10', '11'].map(p => (
                <option key={p} value={p}>D{p} (~PWM)</option>
              ))}
            </select>
            <span className="text-slate-400">Speed (0-255):</span>
            <input
              type="number"
              min="0"
              max="255"
              value={speed}
              onChange={(e) => onUpdateBlockParam(block.id, 'speed', parseInt(e.target.value, 10))}
              className="w-14 bg-slate-900 border border-white/15 rounded text-center text-white font-bold"
            />
            <input aria-label="Motor speed"
              type="range"
              min="0"
              max="255"
              value={Math.max(0, Math.min(255, speed))}
              onChange={(e) => onUpdateBlockParam(block.id, 'speed', parseInt(e.target.value, 10))}
              className="w-20 accent-emerald-400"
            />
          </div>
        );
      }

      // 30. DFPlayer Mini MP3 Player
      case 'actuator_dfplayer': {
        return (
          <div className="flex flex-wrap items-center gap-2 font-mono">
            <span className="text-slate-400">Action:</span>
            <select
              value={block.params.command || 'play'}
              onChange={(e) => onUpdateBlockParam(block.id, 'command', e.target.value)}
              className="bg-slate-900 border border-white/15 rounded px-2 py-0.5 text-xs text-cyan-300 font-bold"
            >
              <option value="play">Play Track Number</option>
              <option value="pause">Pause Audio</option>
              <option value="next">Next Track</option>
              <option value="volume">Set Volume (0-30)</option>
            </select>
            {block.params.command === 'volume' ? (
              <>
                <span className="text-slate-400">Vol:</span>
                <input
                  type="number"
                  min="0"
                  max="30"
                  value={block.params.volume ?? 20}
                  onChange={(e) => onUpdateBlockParam(block.id, 'volume', parseInt(e.target.value, 10))}
                  className="w-12 bg-slate-900 border border-white/15 rounded text-center text-white font-bold"
                />
              </>
            ) : (
              <>
                <span className="text-slate-400">Track #:</span>
                <input
                  type="number"
                  min="1"
                  max="99"
                  value={block.params.track ?? 1}
                  onChange={(e) => onUpdateBlockParam(block.id, 'track', parseInt(e.target.value, 10))}
                  className="w-12 bg-slate-900 border border-white/15 rounded text-center text-white font-bold"
                />
              </>
            )}
          </div>
        );
      }

      // 31. Serial Print
      case 'serial_print': {
        return (
          <div className="flex flex-wrap items-center gap-2 font-mono">
            <span className="text-slate-400">Text:</span>
            <input
              type="text"
              value={block.params.text ?? 'Hello World'}
              onChange={(e) => onUpdateBlockParam(block.id, 'text', e.target.value)}
              className="bg-slate-900 border border-white/15 rounded px-2 py-0.5 text-xs text-white font-bold flex-1 min-w-[140px]"
            />
            <button
              type="button"
              onClick={() => onUpdateBlockParam(block.id, 'newline', block.params.newline === false ? true : false)}
              className={cn(
                "px-2 py-0.5 rounded text-xs font-bold border transition-colors",
                block.params.newline !== false ? "bg-cyan-500/20 border-cyan-500/50 text-cyan-300" : "bg-black/30 border-white/10 text-slate-500"
              )}
            >
              {block.params.newline !== false ? 'println (with Newline)' : 'print (same line)'}
            </button>
          </div>
        );
      }

      // 32. Comparison Operator
      case 'op_compare': {
        return (
          <div className="flex flex-wrap items-center gap-2 font-mono">
            <input
              type="text"
              value={block.params.left ?? 'val'}
              onChange={(e) => onUpdateBlockParam(block.id, 'left', e.target.value)}
              className="w-16 bg-slate-900 border border-white/15 rounded px-1.5 py-0.5 text-xs text-cyan-300 font-bold text-center"
            />
            <select
              value={block.params.op || '<'}
              onChange={(e) => onUpdateBlockParam(block.id, 'op', e.target.value)}
              className="bg-slate-900 border border-white/15 rounded px-2 py-0.5 text-xs text-purple-300 font-bold"
            >
              <option value="<">&lt; Less Than</option>
              <option value="<=">&le; Less or Equal</option>
              <option value=">">&gt; Greater Than</option>
              <option value=">=">&ge; Greater or Equal</option>
              <option value="==">== Equal</option>
              <option value="!=">!= Not Equal</option>
            </select>
            <input
              type="number"
              value={block.params.right ?? 20}
              onChange={(e) => onUpdateBlockParam(block.id, 'right', parseFloat(e.target.value))}
              className="w-16 bg-slate-900 border border-white/15 rounded px-1.5 py-0.5 text-xs text-white font-bold text-center"
            />
          </div>
        );
      }

      // 32b. Boolean Logic Operator (AND, OR, NOT)
      case 'op_logic': {
        const isNot = block.params.op === '!';
        return (
          <div className="flex flex-wrap items-center gap-2 font-mono">
            <span className="text-slate-400">Logic:</span>
            <select
              value={block.params.op || '&&'}
              onChange={(e) => onUpdateBlockParam(block.id, 'op', e.target.value)}
              className="bg-slate-900 border border-white/15 rounded px-2 py-0.5 text-xs text-purple-300 font-bold"
            >
              <option value="&&">AND (&amp;&amp;)</option>
              <option value="||">OR (||)</option>
              <option value="!">NOT (!)</option>
            </select>

            {isNot ? (
              <input aria-label="Condition to invert"
                type="text"
                value={block.params.cond ?? 'digitalRead(2) == HIGH'}
                onChange={(e) => onUpdateBlockParam(block.id, 'cond', e.target.value)}
                placeholder="Condition to invert"
                className="bg-slate-900 border border-white/15 rounded px-2 py-0.5 text-xs text-cyan-300 font-bold flex-1 min-w-[150px]"
              />
            ) : (
              <>
                <input aria-label="Condition 1"
                  type="text"
                  value={block.params.leftCond ?? 'distance < 20'}
                  onChange={(e) => onUpdateBlockParam(block.id, 'leftCond', e.target.value)}
                  placeholder="Condition 1"
                  className="w-28 bg-slate-900 border border-white/15 rounded px-2 py-0.5 text-xs text-cyan-300 font-bold"
                />
                <span className="text-purple-400 font-bold">{block.params.op === '||' ? 'OR' : 'AND'}</span>
                <input aria-label="Condition 2"
                  type="text"
                  value={block.params.rightCond ?? 'analogRead(A0) < 400'}
                  onChange={(e) => onUpdateBlockParam(block.id, 'rightCond', e.target.value)}
                  placeholder="Condition 2"
                  className="w-28 bg-slate-900 border border-white/15 rounded px-2 py-0.5 text-xs text-cyan-300 font-bold"
                />
              </>
            )}
          </div>
        );
      }

      // 33. Map Range Operator
      case 'op_map': {
        return (
          <div className="flex flex-wrap items-center gap-2 font-mono text-xs">
            <span className="text-slate-400">Map from:</span>
            <input
              type="number"
              value={block.params.fromMin ?? 0}
              onChange={(e) => onUpdateBlockParam(block.id, 'fromMin', parseInt(e.target.value, 10))}
              className="w-12 bg-slate-900 border border-white/15 rounded text-center text-white font-bold"
            />
            <span className="text-slate-400">..</span>
            <input
              type="number"
              value={block.params.fromMax ?? 1023}
              onChange={(e) => onUpdateBlockParam(block.id, 'fromMax', parseInt(e.target.value, 10))}
              className="w-14 bg-slate-900 border border-white/15 rounded text-center text-white font-bold"
            />
            <span className="text-slate-400">to:</span>
            <input
              type="number"
              value={block.params.toMin ?? 0}
              onChange={(e) => onUpdateBlockParam(block.id, 'toMin', parseInt(e.target.value, 10))}
              className="w-12 bg-slate-900 border border-white/15 rounded text-center text-white font-bold"
            />
            <span className="text-slate-400">..</span>
            <input
              type="number"
              value={block.params.toMax ?? 255}
              onChange={(e) => onUpdateBlockParam(block.id, 'toMax', parseInt(e.target.value, 10))}
              className="w-12 bg-slate-900 border border-white/15 rounded text-center text-white font-bold"
            />
          </div>
        );
      }

      // 34. Repeat Count Loop
      case 'control_repeat': {
        return (
          <div className="flex items-center gap-2 font-mono">
            <span className="text-slate-400">Repeat count:</span>
            <input
              type="number"
              min="1"
              max="100"
              value={block.params.count ?? 5}
              onChange={(e) => onUpdateBlockParam(block.id, 'count', parseInt(e.target.value, 10))}
              className="w-14 bg-slate-900 border border-white/15 rounded text-center text-white font-bold"
            />
            <span className="text-slate-400">times</span>
          </div>
        );
      }

      // 35. Raw Digital Read
      case 'io_digital_read': {
        return (
          <div className="flex items-center gap-2 font-mono">
            <span className="text-slate-400">Digital Pin:</span>
            <select
              value={block.params.pin || '2'}
              onChange={(e) => onUpdateBlockParam(block.id, 'pin', e.target.value)}
              className="bg-slate-900 border border-white/15 rounded px-2 py-0.5 text-xs text-cyan-300 font-bold"
            >
              {[2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13].map(p => (
                <option key={p} value={String(p)}>D{p}</option>
              ))}
            </select>
            <span className="text-slate-500 text-[11px] italic">(Reads HIGH or LOW)</span>
          </div>
        );
      }

      // 36. Raw Analog Read
      case 'io_analog_read': {
        return (
          <div className="flex items-center gap-2 font-mono">
            <span className="text-slate-400">Analog Pin:</span>
            <select
              value={block.params.pin || 'A0'}
              onChange={(e) => onUpdateBlockParam(block.id, 'pin', e.target.value)}
              className="bg-slate-900 border border-white/15 rounded px-2 py-0.5 text-xs text-cyan-300 font-bold"
            >
              {['A0', 'A1', 'A2', 'A3', 'A4', 'A5'].map(p => (
                <option key={p} value={p}>{p}</option>
              ))}
            </select>
            <span className="text-slate-500 text-[11px] italic">(10-bit ADC channel: 0 - 1023)</span>
          </div>
        );
      }

      // 37. Pin Mode Setup
      case 'io_pin_mode': {
        return (
          <div className="flex flex-wrap items-center gap-2 font-mono">
            <span className="text-slate-400">Pin:</span>
            <select
              value={block.params.pin || '13'}
              onChange={(e) => onUpdateBlockParam(block.id, 'pin', e.target.value)}
              className="bg-slate-900 border border-white/15 rounded px-2 py-0.5 text-xs text-white"
            >
              {[2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 'A0', 'A1', 'A2', 'A3', 'A4', 'A5'].map(p => (
                <option key={p} value={String(p)}>{String(p).startsWith('A') ? p : `D${p}`}</option>
              ))}
            </select>
            <span className="text-slate-400">Mode:</span>
            <select
              value={block.params.mode || 'OUTPUT'}
              onChange={(e) => onUpdateBlockParam(block.id, 'mode', e.target.value)}
              className="bg-slate-900 border border-white/15 rounded px-2 py-0.5 text-xs text-cyan-300 font-bold"
            >
              <option value="OUTPUT">OUTPUT</option>
              <option value="INPUT">INPUT</option>
              <option value="INPUT_PULLUP">INPUT_PULLUP (Internal Resistor)</option>
            </select>
          </div>
        );
      }

      default:
        return null;
    }
  };

  // Render the Onboarding Guide Overlay with category tooltips (Events, Control, Sensors)
  const renderOnboardingGuideOverlay = () => {
    const currentStep = GUIDE_STEPS[currentGuideStep] || GUIDE_STEPS[0];
    const StepIcon = currentStep.icon;
    const isFirstStep = currentGuideStep === 0;
    const isLastStep = currentGuideStep === GUIDE_STEPS.length - 1;

    return (
      <div 
        className="absolute inset-0 z-40 bg-black/85 backdrop-blur-md rounded-xl flex items-center justify-center p-3 sm:p-4 overflow-y-auto animate-fadeIn"
        role="dialog"
        aria-modal="true"
        aria-label="Block Category Onboarding Guide"
        onClick={(e) => {
          if (e.target === e.currentTarget) {
            handleDismissGuide();
          }
        }}
      >
        <div 
          className="w-full max-w-2xl bg-[#0c1017] border border-white/15 rounded-2xl shadow-2xl shadow-black/90 flex flex-col max-h-[92vh] overflow-hidden my-auto"
          onClick={(e) => e.stopPropagation()}
        >
          {/* Header */}
          <div className="p-4 sm:p-5 border-b border-white/10 bg-gradient-to-r from-black/80 via-black/40 to-black/80 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className={cn("p-2 rounded-xl border flex items-center justify-center", currentStep.badgeStyle)}>
                <StepIcon className="w-5 h-5" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-xs uppercase font-mono tracking-wider font-extrabold text-slate-400">
                    Onboarding Guide
                  </span>
                  <span className="text-slate-600">·</span>
                  <span className="text-xs font-mono text-cyan-400">
                    Step {currentGuideStep + 1} of {GUIDE_STEPS.length}
                  </span>
                </div>
                <h3 className="text-base sm:text-lg font-bold text-white tracking-tight flex items-center gap-2">
                  <span>{currentStep.name} Category</span>
                </h3>
              </div>
            </div>

            <button
              type="button"
              onClick={handleDismissGuide}
              className="p-1.5 text-slate-400 hover:text-white rounded-lg hover:bg-white/10 transition-colors"
              title="Close guide (Esc)"
              aria-label="Close onboarding guide"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Category Tabs */}
          <div className="px-4 sm:px-5 pt-3 pb-1 border-b border-white/5 bg-black/40 overflow-x-auto">
            <div className="flex items-center gap-1.5 min-w-max pb-2">
              {GUIDE_STEPS.map((step, idx) => {
                const isActive = currentGuideStep === idx;
                const Icon = step.icon;
                return (
                  <button
                    key={step.id}
                    type="button"
                    onClick={() => setCurrentGuideStep(idx)}
                    className={cn(
                      "px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-all",
                      isActive
                        ? cn(step.tabActiveStyle, "shadow-sm font-bold")
                        : "text-slate-400 hover:text-white hover:bg-white/5"
                    )}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    <span>{step.name}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Scrollable Body */}
          <div className="p-4 sm:p-5 space-y-4 overflow-y-auto text-xs leading-relaxed">
            {/* Tagline & Summary */}
            <div className="space-y-1.5">
              <div className="text-xs font-semibold text-slate-300">
                {currentStep.tagline}
              </div>
              <p className="text-slate-400">
                {currentStep.summary}
              </p>
            </div>

            {/* Function in Arduino Box */}
            <div className="bg-black/50 border border-white/10 rounded-xl p-3.5 space-y-2">
              <div className="flex items-center gap-2 text-white font-bold text-xs">
                <Info className="w-3.5 h-3.5 text-cyan-400" />
                <span>{currentStep.functionTitle}</span>
              </div>
              <p className="text-slate-300 text-[11px] leading-relaxed">
                {currentStep.functionDetails}
              </p>
            </div>

            {/* Key Capabilities */}
            <div className="space-y-2">
              <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                Key Blocks & Capabilities
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {currentStep.keyPoints.map((kp, kidx) => (
                  <div key={kidx} className="p-2.5 bg-black/40 border border-white/5 rounded-xl space-y-1">
                    <div className="font-semibold text-white flex items-center gap-1.5">
                      <span className="w-1.5 h-1.5 rounded-full bg-cyan-400 shrink-0" />
                      <span>{kp.title}</span>
                    </div>
                    <div className="text-[11px] text-slate-400">
                      {kp.description}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Sample Block Previews (Visual Tooltip) */}
            <div className="space-y-2">
              <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400 flex items-center justify-between">
                <span>Visual Block Examples</span>
                <span className="text-[10px] text-slate-500 font-mono">Found in toolbox palette</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {currentStep.sampleBlocks.map((sb, sidx) => (
                  <div 
                    key={sidx}
                    className={cn(
                      "p-2.5 rounded-xl border flex flex-col justify-between gap-1.5 transition-all",
                      sb.colorClasses.bg,
                      sb.colorClasses.border
                    )}
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span className={cn("font-bold text-xs tracking-tight", sb.colorClasses.text)}>
                          {sb.name}
                        </span>
                        <GripVertical className="w-3 h-3 text-slate-500" />
                      </div>
                      <div className="text-[10px] text-slate-400">
                        {sb.sublabel}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1 pt-1">
                      {sb.pills.map((pill, pidx) => (
                        <span key={pidx} className="px-1.5 py-0.5 rounded bg-black/50 text-[9px] font-mono text-slate-300 border border-white/10">
                          {pill}
                        </span>
                      ))}
                    </div>

                    <div className="text-[10px] text-slate-400 pt-1 border-t border-white/5 flex items-center gap-1">
                      <ArrowRight className="w-2.5 h-2.5 text-cyan-400" />
                      <span>{sb.role}</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Connection Rule & Pro Tip */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
              <div className="p-3 bg-amber-500/10 border border-amber-500/20 rounded-xl space-y-1">
                <div className="flex items-center gap-1.5 font-bold text-amber-300 text-[11px]">
                  <ShieldAlert className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                  <span>Connection Rule</span>
                </div>
                <p className="text-[11px] text-amber-200/90 leading-relaxed">
                  {currentStep.connectionRule}
                </p>
              </div>

              <div className="p-3 bg-cyan-500/10 border border-cyan-500/20 rounded-xl space-y-1">
                <div className="flex items-center gap-1.5 font-bold text-cyan-300 text-[11px]">
                  <Lightbulb className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
                  <span>Pro Tip</span>
                </div>
                <p className="text-[11px] text-cyan-200/90 leading-relaxed">
                  {currentStep.proTip}
                </p>
              </div>
            </div>
          </div>

          {/* Footer Controls */}
          <div className="p-4 sm:p-5 border-t border-white/10 bg-black/60 flex flex-wrap items-center justify-between gap-3">
            <label className="flex items-center gap-2 cursor-pointer select-none text-[11px] text-slate-400 hover:text-slate-300">
              <input
                type="checkbox"
                checked={dontShowAgain}
                onChange={(e) => setDontShowAgain(e.target.checked)}
                className="rounded border-white/20 bg-black/50 text-cyan-500 focus:ring-0 focus:ring-offset-0 w-3.5 h-3.5"
              />
              <span>Don't show automatically on start</span>
            </label>

            <div className="flex items-center gap-2">
              {!isLastStep && (
                <button
                  type="button"
                  onClick={handleDismissGuide}
                  className="px-3 py-1.5 text-xs text-slate-400 hover:text-white transition-colors"
                >
                  Skip Tour
                </button>
              )}

              <button
                type="button"
                disabled={isFirstStep}
                onClick={() => setCurrentGuideStep(prev => Math.max(prev - 1, 0))}
                className={cn(
                  "px-3 py-1.5 rounded-lg border text-xs font-semibold flex items-center gap-1 transition-all",
                  isFirstStep
                    ? "opacity-30 cursor-not-allowed border-white/5 text-slate-500"
                    : "border-white/15 bg-white/5 hover:bg-white/10 text-white"
                )}
              >
                <ChevronLeft className="w-3.5 h-3.5" />
                <span>Previous</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  if (isLastStep) {
                    handleDismissGuide();
                  } else {
                    setCurrentGuideStep(prev => Math.min(prev + 1, GUIDE_STEPS.length - 1));
                  }
                }}
                className="px-4 py-1.5 rounded-lg bg-cyan-500 hover:bg-cyan-400 text-black font-bold text-xs flex items-center gap-1.5 transition-all shadow-md shadow-cyan-500/20"
              >
                <span>{isLastStep ? 'Got It! Start Coding' : `Next: ${GUIDE_STEPS[currentGuideStep + 1]?.name}`}</span>
                {isLastStep ? <Check className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="flex flex-col h-full space-y-2 select-none relative">
      {/* Onboarding Guide Overlay */}
      {showOnboardingGuide && renderOnboardingGuideOverlay()}

      {/* Canvas Controls Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 p-2 bg-[#0c1017] border border-white/10 rounded-xl text-xs">
        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1 bg-black/50 border border-white/10 rounded-lg p-0.5">
            <button aria-label="Zoom out"
              type="button"
              onClick={handleZoomOut}
              className="p-1 text-slate-400 hover:text-white rounded hover:bg-white/10 transition-colors"
              title="Zoom out"
            >
              <ZoomOut className="w-3.5 h-3.5" />
            </button>
            <span className="px-1.5 font-mono text-[11px] text-slate-300">
              {zoomLevel}%
            </span>
            <button aria-label="Zoom in"
              type="button"
              onClick={handleZoomIn}
              className="p-1 text-slate-400 hover:text-white rounded hover:bg-white/10 transition-colors"
              title="Zoom in"
            >
              <ZoomIn className="w-3.5 h-3.5" />
            </button>
            <button aria-label="Reset Zoom to 100%"
              type="button"
              onClick={handleResetZoom}
              className="p-1 text-slate-400 hover:text-white rounded hover:bg-white/10 transition-colors"
              title="Reset Zoom to 100%"
            >
              <RotateCcw className="w-3 h-3" />
            </button>
          </div>

          <button aria-label="Toggle canvas dot grid pattern"
            type="button"
            onClick={() => setShowGrid(!showGrid)}
            className={cn(
              "px-2 py-1 rounded-lg border text-[11px] font-semibold flex items-center gap-1 transition-colors",
              showGrid ? "bg-white/10 border-white/20 text-white" : "bg-black/30 border-white/5 text-slate-500"
            )}
            title="Toggle canvas dot grid pattern"
          >
            <Grid className="w-3 h-3" />
            <span>Grid</span>
          </button>

          <button aria-label="Open Onboarding Guide & Block Categories Tour"
            type="button"
            onClick={() => handleOpenGuide(0)}
            className="px-2.5 py-1 rounded-lg border border-cyan-500/30 bg-cyan-500/10 hover:bg-cyan-500/20 text-cyan-300 hover:text-white text-[11px] font-semibold flex items-center gap-1.5 transition-all shadow-sm"
            title="Open Onboarding Guide & Block Categories Tour"
          >
            <HelpCircle className="w-3.5 h-3.5 text-cyan-400" />
            <span>Onboarding Guide</span>
          </button>
        </div>

        {/* Selected block indicator / Actions */}
        <div className="flex items-center gap-2">
          {validationWarnings.filter(w => w.severity === 'error').length > 0 && (
            <span className="text-[11px] text-red-400 font-bold bg-red-500/15 border border-red-500/40 px-2 py-0.5 rounded-lg flex items-center gap-1">
              <AlertOctagon className="w-3.5 h-3.5 text-red-400" />
              <span>{validationWarnings.filter(w => w.severity === 'error').length} Syntax Error(s)</span>
            </span>
          )}

          {selectedBlockId && (
            <button
              type="button"
              onClick={() => onSelectBlock(null)}
              className="text-[11px] text-cyan-400 hover:underline flex items-center gap-1"
            >
              <span>Clear selection</span>
            </button>
          )}

          {onResetBlocks && (
            <button
              type="button"
              onClick={onResetBlocks}
              className="px-2 py-1 bg-black/40 hover:bg-white/10 border border-white/10 rounded-lg text-[11px] text-slate-300 transition-colors"
            >
              Reset Circuit Blocks
            </button>
          )}
        </div>
      </div>

      {/* Main Canvas Area with Blueprint Grid */}
      <div
        ref={canvasContainerRef}
        onClick={() => onSelectBlock(null)}
        style={{
          backgroundImage: showGrid 
            ? 'radial-gradient(rgba(255, 255, 255, 0.12) 1.2px, transparent 1.2px)' 
            : 'none',
          backgroundSize: '24px 24px'
        }}
        className={cn(
          "bg-[#07090e] border border-lab-border rounded-xl p-4 min-h-[460px] max-h-[640px] overflow-y-auto overflow-x-hidden relative transition-all duration-150",
          draggedItem ? "ring-1 ring-cyan-500/30" : ""
        )}
      >
        {/* Canvas Zoom Wrapper */}
        <div 
          style={{ 
            transform: `scale(${zoomLevel / 100})`, 
            transformOrigin: 'top left',
            width: `${100 * (100 / zoomLevel)}%`
          }}
          className="space-y-2 transition-transform duration-100"
        >
          {blocks.length === 0 ? (
            <div className="p-12 text-center space-y-3 border-2 border-dashed border-white/10 rounded-2xl max-w-md mx-auto my-8">
              <Layers className="w-8 h-8 text-slate-500 mx-auto" />
              <div className="text-sm font-bold text-white">Workspace is Empty</div>
              <p className="text-xs text-slate-400">
                Pick blocks from the toolbox on the left and drag & drop them onto the canvas, or restore starter circuit blocks.
              </p>
              <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                {onResetBlocks && (
                  <button
                    type="button"
                    onClick={onResetBlocks}
                    className="px-3 py-1.5 bg-lab-accent/20 border border-lab-accent/40 rounded-lg text-xs font-bold text-lab-accent hover:bg-lab-accent/30 transition-colors"
                  >
                    Load Starter Blocks
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => handleOpenGuide(0)}
                  className="px-3 py-1.5 bg-white/5 hover:bg-white/10 border border-white/15 rounded-lg text-xs font-semibold text-slate-300 hover:text-white transition-colors flex items-center gap-1.5"
                >
                  <HelpCircle className="w-3.5 h-3.5 text-cyan-400" />
                  <span>Category Guide</span>
                </button>
              </div>
            </div>
          ) : (
            blocks.map((block, idx) => renderBlockNode(block, undefined, false, `root-${block.id}-${idx}`))
          )}
        </div>
      </div>
    </div>
  );
}
