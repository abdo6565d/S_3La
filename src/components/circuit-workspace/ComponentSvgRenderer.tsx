import React from 'react';
import { PlacedComponent, ComponentDefinition } from '../../types/circuitWorkspace';
import { cn } from '../../lib/utils';

interface ComponentSvgRendererProps {
  component: PlacedComponent;
  definition: ComponentDefinition;
  isSimulating?: boolean;
  simulationValues?: {
    ledLit?: boolean;
    servoAngle?: number;
    motorSpeed?: number;
    buzzerActive?: boolean;
    relayActive?: boolean;
    distanceCm?: number;
    tempCelsius?: number;
    lightLux?: number;
    lcdText?: string;
    lcdLine1?: string;
    lcdLine2?: string;
  };
  elementState?: {
    voltageDrop: number;
    currentAmps: number;
    powerWatts: number;
    isPowered: boolean;
    isBurnedOut: boolean;
    burnoutReason?: string;
    operatingRatio: number;
  };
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
  onAvometerModeChange?: (mode: 'voltmeter' | 'ammeter' | 'ohmmeter') => void;
}

export const ComponentSvgRenderer: React.FC<ComponentSvgRendererProps> = ({
  component,
  definition,
  isSimulating = false,
  simulationValues = {},
  elementState,
  avometerReadout,
  onAvometerModeChange
}) => {
  const { width, height } = definition;
  const props = component.properties;

  // If a custom uploaded image exists for this component or definition
  const effectiveImageUrl = component.customImageUrl || definition.previewImage;
  if (effectiveImageUrl) {
    const isPowered = elementState?.isPowered;
    const isBurnedOut = elementState?.isBurnedOut;
    const protocols: string[] = props?.behavior?.protocols || props?.protocols || [];

    return (
      <div 
        className={cn(
          "w-full h-full relative flex items-center justify-center p-1 overflow-hidden select-none transition-all bg-transparent border-none shadow-none",
          isBurnedOut ? "bg-rose-950/80 border border-rose-600/80 rounded-xl" : ""
        )}
        style={{ width, height }}
      >
        {/* Transparent Base Image */}
        <img 
          src={effectiveImageUrl} 
          alt={component.name} 
          className={cn(
            "max-w-full max-h-full object-contain filter drop-shadow select-none pointer-events-none transition-opacity",
            isBurnedOut ? "opacity-40 grayscale contrast-125" : "opacity-100"
          )}
          onError={(e) => {
            (e.target as HTMLElement).style.display = 'none';
          }}
          draggable={false}
        />

        {/* Burnout Warning Overlay */}
        {isBurnedOut && (
          <div className="absolute inset-0 bg-rose-950/80 backdrop-blur-xs flex flex-col items-center justify-center p-1 text-center pointer-events-none z-10 animate-pulse">
            <span className="text-[10px] font-bold text-rose-300 uppercase tracking-wider">Burnout Damaged</span>
            <span className="text-[8px] text-rose-200 mt-0.5 line-clamp-2 px-1">
              {elementState?.burnoutReason || 'Overvoltage exceeded rating'}
            </span>
          </div>
        )}

        {/* Status Power LED Dot Indicator in Top Right */}
        <div className="absolute top-1.5 right-2 flex items-center gap-1 bg-black/70 px-1.5 py-0.5 rounded-full pointer-events-none z-10">
          <div className={cn(
            "w-2 h-2 rounded-full transition-all",
            isBurnedOut ? "bg-rose-500 animate-ping" :
            isPowered ? "bg-emerald-400 shadow-sm shadow-emerald-400 animate-pulse" :
            "bg-slate-600"
          )} />
          <span className="text-[8px] font-mono font-semibold text-slate-300">
            {isBurnedOut ? 'FAIL' : isPowered ? 'PWR' : 'OFF'}
          </span>
        </div>

        {/* Protocol Badges in Top Left */}
        {protocols.length > 0 && protocols[0] !== 'None/Standard' && (
          <div className="absolute top-1.5 left-2 flex items-center gap-1 pointer-events-none z-10">
            {protocols.map(proto => (
              <span key={proto} className="bg-purple-950/90 text-purple-300 border border-purple-800/80 px-1 py-0.2 rounded text-[7.5px] font-mono font-bold">
                {proto}
              </span>
            ))}
          </div>
        )}

        {/* Component Name Badge in Bottom Center */}
        <div className="absolute bottom-1 left-1/2 -translate-x-1/2 bg-slate-950/90 border border-slate-800 px-1.5 py-0.5 rounded text-[8.5px] font-mono text-slate-300 whitespace-nowrap max-w-[90%] truncate pointer-events-none z-10">
          {component.name}
        </div>
      </div>
    );
  }

  // Visual SVG for each built-in component
  switch (component.defId) {
    case 'arduino-uno':
      return (
        <svg viewBox="0 0 220 160" width={width} height={height} className="drop-shadow-lg select-none">
          {/* Main PCB board */}
          <rect x="10" y="8" width="200" height="144" rx="8" fill="#0284c7" stroke="#0369a1" strokeWidth="2" />
          {/* Mounting holes */}
          <circle cx="24" cy="22" r="5" fill="#0f172a" stroke="#38bdf8" strokeWidth="1.5" />
          <circle cx="24" cy="138" r="5" fill="#0f172a" stroke="#38bdf8" strokeWidth="1.5" />
          <circle cx="196" cy="22" r="5" fill="#0f172a" stroke="#38bdf8" strokeWidth="1.5" />
          <circle cx="196" cy="138" r="5" fill="#0f172a" stroke="#38bdf8" strokeWidth="1.5" />

          {/* Silver USB Type-B Port */}
          <rect x="2" y="32" width="36" height="38" rx="2" fill="#cbd5e1" stroke="#94a3b8" strokeWidth="1.5" />
          <rect x="8" y="40" width="22" height="22" rx="1" fill="#475569" />

          {/* Black DC Barrel Power Jack */}
          <rect x="2" y="92" width="40" height="42" rx="2" fill="#1e293b" stroke="#0f172a" strokeWidth="1.5" />
          <rect x="8" y="104" width="26" height="18" fill="#334155" />

          {/* ATmega328P DIP IC Socket & Chip */}
          <rect x="82" y="70" width="84" height="34" rx="3" fill="#0f172a" stroke="#334155" strokeWidth="1" />
          <text x="124" y="91" fill="#94a3b8" fontSize="8" fontFamily="monospace" textAnchor="middle" fontWeight="bold">ATMEGA328P</text>
          {/* IC pins */}
          {Array.from({ length: 14 }).map((_, i) => (
            <React.Fragment key={i}>
              <rect x={86 + i * 5.6} y="66" width="3" height="4" fill="#cbd5e1" />
              <rect x={86 + i * 5.6} y="104" width="3" height="4" fill="#cbd5e1" />
            </React.Fragment>
          ))}

          {/* Crystal Oscillator */}
          <rect x="62" y="66" width="12" height="24" rx="4" fill="#94a3b8" stroke="#64748b" strokeWidth="1" />
          <text x="68" y="80" fill="#0f172a" fontSize="6" fontFamily="sans-serif" textAnchor="middle" transform="rotate(-90 68 80)">16.0</text>

          {/* Reset Button */}
          <rect x="52" y="24" width="14" height="14" rx="2" fill="#b91c1c" stroke="#991b1b" strokeWidth="1" />
          <circle cx="59" cy="31" r="3.5" fill="#f87171" />

          {/* Onboard LEDs */}
          <circle cx="180" cy="52" r="3" fill="#22c55e" className={isSimulating ? 'animate-pulse' : ''} />
          <text x="180" y="46" fill="#bae6fd" fontSize="6" fontFamily="sans-serif" textAnchor="middle">ON</text>

          <circle cx="180" cy="72" r="3" fill={simulationValues.ledLit ? '#eab308' : '#713f12'} className={simulationValues.ledLit ? 'filter drop-shadow' : ''} />
          <text x="180" y="66" fill="#bae6fd" fontSize="6" fontFamily="sans-serif" textAnchor="middle">L</text>

          {/* Top Digital Header Socket Strip */}
          <rect x="70" y="10" width="138" height="12" rx="1" fill="#0f172a" stroke="#334155" strokeWidth="1" />
          {/* Header pins labels */}
          <text x="139" y="30" fill="#e0f2fe" fontSize="7" fontFamily="monospace" fontWeight="bold" textAnchor="middle">DIGITAL (PWM ~)</text>

          {/* Bottom Power & Analog Header Socket Strip */}
          <rect x="74" y="138" width="68" height="12" rx="1" fill="#0f172a" stroke="#334155" strokeWidth="1" />
          <rect x="158" y="138" width="50" height="12" rx="1" fill="#0f172a" stroke="#334155" strokeWidth="1" />
          <text x="108" y="134" fill="#e0f2fe" fontSize="6" fontFamily="monospace" textAnchor="middle">POWER</text>
          <text x="183" y="134" fill="#e0f2fe" fontSize="6" fontFamily="monospace" textAnchor="middle">ANALOG IN</text>

          {/* Board Label */}
          <text x="124" y="55" fill="#f8fafc" fontSize="12" fontWeight="bold" fontFamily="sans-serif" letterSpacing="0.5">UNO</text>
          <text x="156" y="52" fill="#bae6fd" fontSize="8" fontFamily="sans-serif">R3</text>
          <text x="124" y="122" fill="#bae6fd" fontSize="7" fontFamily="sans-serif" letterSpacing="0.8">STEAM LAB</text>
        </svg>
      );

    case 'esp32-devkit':
      return (
        <svg viewBox="0 0 140 180" width={width} height={height} className="drop-shadow-lg select-none">
          <rect x="10" y="10" width="120" height="160" rx="6" fill="#1e293b" stroke="#334155" strokeWidth="2" />
          {/* Antenna trace */}
          <rect x="35" y="12" width="70" height="24" rx="2" fill="#0f172a" stroke="#eab308" strokeWidth="1" strokeDasharray="3,2" />
          <text x="70" y="27" fill="#eab308" fontSize="8" fontFamily="sans-serif" textAnchor="middle" fontWeight="bold">WIFI / BLE</text>
          {/* Metal RF Shield */}
          <rect x="30" y="44" width="80" height="56" rx="4" fill="#94a3b8" stroke="#cbd5e1" strokeWidth="1.5" />
          <text x="70" y="74" fill="#0f172a" fontSize="11" fontWeight="bold" fontFamily="monospace" textAnchor="middle">ESP-WROOM-32</text>
          {/* Micro USB */}
          <rect x="52" y="162" width="36" height="16" rx="2" fill="#cbd5e1" stroke="#64748b" strokeWidth="1" />
          {/* Left and Right header strips */}
          <rect x="10" y="24" width="10" height="130" fill="#0f172a" />
          <rect x="120" y="24" width="10" height="130" fill="#0f172a" />
        </svg>
      );

    case 'hc-sr04':
      return (
        <svg viewBox="0 0 150 90" width={width} height={height} className="drop-shadow-lg select-none">
          {/* Blue PCB */}
          <rect x="10" y="8" width="130" height="74" rx="6" fill="#0284c7" stroke="#0369a1" strokeWidth="2" />
          {/* Left Ultrasonic transducer (T) */}
          <circle cx="48" cy="40" r="24" fill="#cbd5e1" stroke="#94a3b8" strokeWidth="3" />
          <circle cx="48" cy="40" r="18" fill="#64748b" stroke="#475569" strokeWidth="1.5" />
          <circle cx="48" cy="40" r="12" fill="#334155" />
          <text x="48" y="44" fill="#f8fafc" fontSize="12" fontWeight="bold" textAnchor="middle">T</text>

          {/* Right Ultrasonic transducer (R) */}
          <circle cx="102" cy="40" r="24" fill="#cbd5e1" stroke="#94a3b8" strokeWidth="3" />
          <circle cx="102" cy="40" r="18" fill="#64748b" stroke="#475569" strokeWidth="1.5" />
          <circle cx="102" cy="40" r="12" fill="#334155" />
          <text x="102" y="44" fill="#f8fafc" fontSize="12" fontWeight="bold" textAnchor="middle">R</text>

          {/* Sensor crystal */}
          <rect x="70" y="16" width="10" height="18" rx="2" fill="#e2e8f0" stroke="#94a3b8" strokeWidth="1" />

          {/* Header pins strip */}
          <rect x="30" y="72" width="90" height="8" rx="1" fill="#0f172a" />
          <text x="75" y="70" fill="#e0f2fe" fontSize="7" fontFamily="monospace" textAnchor="middle" fontWeight="bold">HC-SR04</text>
        </svg>
      );

    case 'ldr-module':
      return (
        <svg viewBox="0 0 100 80" width={width} height={height} className="drop-shadow-lg select-none">
          <rect x="8" y="8" width="84" height="64" rx="4" fill="#1e3a8a" stroke="#1d4ed8" strokeWidth="1.5" />
          {/* LDR sensor head */}
          <circle cx="50" cy="28" r="16" fill="#f87171" stroke="#b91c1c" strokeWidth="1.5" />
          {/* Serpentine track */}
          <path d="M 40 24 Q 45 20 50 24 T 60 24 M 40 28 Q 45 32 50 28 T 60 28 M 40 32 Q 45 36 50 32 T 60 32" stroke="#450a0a" strokeWidth="1.5" fill="none" />
          {/* Potentiometer trimmer on board */}
          <rect x="38" y="48" width="24" height="14" rx="2" fill="#0284c7" />
          <circle cx="50" cy="55" r="4" fill="#e2e8f0" />
        </svg>
      );

    case 'ds18b20-probe':
      return (
        <svg viewBox="0 0 120 70" width={width} height={height} className="drop-shadow-lg select-none">
          {/* Stainless steel waterproof metal tube */}
          <rect x="10" y="18" width="70" height="22" rx="4" fill="#94a3b8" stroke="#cbd5e1" strokeWidth="2" />
          <rect x="68" y="16" width="10" height="26" rx="2" fill="#64748b" />
          {/* Cable wires extending out */}
          <path d="M 78 22 C 90 22 95 35 110 50" stroke="#ef4444" strokeWidth="3" fill="none" />
          <path d="M 78 29 C 90 29 95 40 110 54" stroke="#eab308" strokeWidth="3" fill="none" />
          <path d="M 78 36 C 90 36 95 45 110 58" stroke="#0f172a" strokeWidth="3" fill="none" />
          <text x="42" y="32" fill="#0f172a" fontSize="8" fontWeight="bold" fontFamily="monospace">DS18B20</text>
        </svg>
      );

    case 'dht11-sensor':
      return (
        <svg viewBox="0 0 90 100" width={width} height={height} className="drop-shadow-lg select-none">
          <rect x="10" y="10" width="70" height="74" rx="6" fill="#0ea5e9" stroke="#0284c7" strokeWidth="2" />
          {/* Perforated air vent grid */}
          {Array.from({ length: 4 }).map((_, row) => (
            <React.Fragment key={row}>
              {Array.from({ length: 4 }).map((_, col) => (
                <rect key={col} x={22 + col * 12} y={22 + row * 12} width="7" height="7" rx="1.5" fill="#0369a1" />
              ))}
            </React.Fragment>
          ))}
          <text x="45" y="76" fill="#f0f9ff" fontSize="9" fontWeight="bold" fontFamily="sans-serif" textAnchor="middle">DHT11</text>
        </svg>
      );

    case 'pir-sensor':
      return (
        <svg viewBox="0 0 110 90" width={width} height={height} className="drop-shadow-lg select-none">
          <rect x="8" y="8" width="94" height="74" rx="4" fill="#15803d" stroke="#166534" strokeWidth="2" />
          {/* White Fresnel hemisphere dome */}
          <circle cx="55" cy="40" r="26" fill="#f8fafc" stroke="#cbd5e1" strokeWidth="2" />
          <circle cx="55" cy="40" r="18" fill="#f1f5f9" stroke="#e2e8f0" strokeWidth="1" />
          <circle cx="55" cy="40" r="10" fill="#e2e8f0" />
          <text x="55" y="76" fill="#dcfce7" fontSize="8" fontWeight="bold" fontFamily="sans-serif" textAnchor="middle">PIR MOTION</text>
        </svg>
      );

    case 'potentiometer':
      return (
        <svg viewBox="0 0 90 90" width={width} height={height} className="drop-shadow-lg select-none">
          <rect x="10" y="10" width="70" height="66" rx="4" fill="#0284c7" stroke="#0369a1" strokeWidth="2" />
          {/* Rotating dial */}
          <circle cx="45" cy="42" r="22" fill="#475569" stroke="#cbd5e1" strokeWidth="2" />
          <circle cx="45" cy="42" r="15" fill="#0f172a" />
          {/* Indicator notch */}
          <line x1="45" y1="28" x2="45" y2="35" stroke="#38bdf8" strokeWidth="3" strokeLinecap="round" />
          <text x="45" y="72" fill="#e0f2fe" fontSize="7" fontWeight="bold" textAnchor="middle">10kΩ POT</text>
        </svg>
      );

    case 'led-5mm': {
      const color = props.color || 'Red';
      const isBurnedOut = Boolean(elementState?.isBurnedOut);
      const isLitPhysically = elementState ? elementState.isPowered && !isBurnedOut : Boolean(simulationValues.ledLit);
      const isLit = isSimulating && isLitPhysically;
      const brightness = elementState?.operatingRatio ?? 1.0;

      const colorMap: Record<string, { fill: string; glow: string; dark: string }> = {
        Red: { fill: '#ef4444', glow: 'rgba(239, 68, 68, 0.85)', dark: '#7f1d1d' },
        Green: { fill: '#22c55e', glow: 'rgba(34, 197, 94, 0.85)', dark: '#14532d' },
        Blue: { fill: '#3b82f6', glow: 'rgba(59, 130, 246, 0.85)', dark: '#1e3a8a' },
        Yellow: { fill: '#eab308', glow: 'rgba(234, 179, 8, 0.85)', dark: '#713f12' },
        White: { fill: '#f8fafc', glow: 'rgba(255, 255, 255, 0.9)', dark: '#475569' },
        Orange: { fill: '#f97316', glow: 'rgba(249, 115, 22, 0.85)', dark: '#7c2d12' }
      };
      const theme = colorMap[color] || colorMap.Red;

      return (
        <svg viewBox="0 0 80 90" width={width} height={height} className="drop-shadow-lg select-none">
          {/* Overcurrent Burnout Smoke / Damage Effect */}
          {isBurnedOut && (
            <g>
              <circle cx="40" cy="36" r="22" fill="#1e1e1e" opacity="0.85" />
              <path d="M 32 28 L 48 44 M 48 28 L 32 44" stroke="#f43f5e" strokeWidth="2.5" strokeLinecap="round" />
              <text x="40" y="20" fill="#f43f5e" fontSize="7" fontWeight="bold" fontFamily="sans-serif" textAnchor="middle">BURNED OUT!</text>
            </g>
          )}

          {/* Glow effect when lit dynamically proportional to forward current */}
          {isLit && !isBurnedOut && (
            <circle 
              cx="40" 
              cy="36" 
              r={24 * Math.max(0.6, brightness)} 
              fill={theme.glow} 
              className="animate-pulse filter blur-sm"
              opacity={Math.min(1.0, 0.4 + brightness * 0.6)}
            />
          )}

          {/* LED Epoxy dome */}
          <path 
            d="M 24 45 L 24 35 A 16 16 0 0 1 56 35 L 56 45 Z" 
            fill={isBurnedOut ? '#262626' : (isLit ? theme.fill : theme.dark)} 
            stroke={isBurnedOut ? '#450a0a' : theme.fill} 
            strokeWidth="1.5" 
          />
          <rect 
            x="20" 
            y="45" 
            width="40" 
            height="6" 
            rx="1" 
            fill={isBurnedOut ? '#262626' : (isLit ? theme.fill : theme.dark)} 
          />
          {/* Internal anode anvil and post */}
          <path 
            d="M 32 45 L 32 36 L 36 34 M 48 45 L 48 30 L 40 32" 
            stroke={isBurnedOut ? '#525252' : '#ffffff'} 
            strokeWidth="1.2" 
            opacity={isLit ? 0.9 : 0.4} 
            fill="none" 
          />
          {/* Long lead (Anode) & Short lead (Cathode) */}
          <line x1="30" y1="51" x2="30" y2="78" stroke="#cbd5e1" strokeWidth="2.5" />
          <line x1="50" y1="51" x2="50" y2="78" stroke="#cbd5e1" strokeWidth="2.5" />
          <text x="30" y="86" fill="#94a3b8" fontSize="7" textAnchor="middle">+</text>
          <text x="50" y="86" fill="#94a3b8" fontSize="7" textAnchor="middle">-</text>

          {/* Real-time voltage and current tag during simulation */}
          {isSimulating && elementState && (
            <text x="40" y="10" fill={isBurnedOut ? '#f43f5e' : '#38bdf8'} fontSize="6.5" fontFamily="monospace" fontWeight="bold" textAnchor="middle">
              {elementState.voltageDrop.toFixed(1)}V | {(elementState.currentAmps * 1000).toFixed(0)}mA
            </text>
          )}
        </svg>
      );
    }

    case 'sg90-servo': {
      const angle = isSimulating ? (simulationValues.servoAngle ?? props.angle ?? 90) : (props.angle ?? 90);
      return (
        <svg viewBox="0 0 120 110" width={width} height={height} className="drop-shadow-lg select-none">
          {/* Translucent blue servo body */}
          <rect x="20" y="24" width="80" height="66" rx="4" fill="#0284c7" stroke="#0369a1" strokeWidth="2" opacity="0.9" />
          <rect x="8" y="44" width="104" height="12" rx="2" fill="#0369a1" />
          {/* Mounting screw holes */}
          <circle cx="14" cy="50" r="3" fill="#0f172a" />
          <circle cx="106" cy="50" r="3" fill="#0f172a" />
          {/* Gear head base */}
          <circle cx="60" cy="46" r="16" fill="#e2e8f0" stroke="#94a3b8" strokeWidth="1.5" />
          {/* Rotating White Servo Horn */}
          <g transform={`rotate(${angle} 60 46)`} className="transition-transform duration-200">
            <rect x="55" y="16" width="10" height="38" rx="5" fill="#f8fafc" stroke="#94a3b8" strokeWidth="1.5" />
            <circle cx="60" cy="22" r="2" fill="#0f172a" />
            <circle cx="60" cy="46" r="3" fill="#0f172a" />
          </g>
          <text x="60" y="82" fill="#f0f9ff" fontSize="8" fontWeight="bold" fontFamily="sans-serif" textAnchor="middle">
            SG90 {angle}°
          </text>
        </svg>
      );
    }

    case 'dc-motor': {
      const isSpinning = isSimulating && (simulationValues.motorSpeed ?? 0) > 0;
      return (
        <svg viewBox="0 0 110 110" width={width} height={height} className="drop-shadow-lg select-none">
          {/* Motor metal can */}
          <circle cx="55" cy="55" r="38" fill="#cbd5e1" stroke="#94a3b8" strokeWidth="3" />
          <circle cx="55" cy="55" r="24" fill="#94a3b8" />
          <circle cx="55" cy="55" r="6" fill="#475569" />
          {/* Fan Propeller blades */}
          <g transform="translate(55,55)" className={isSpinning ? 'animate-spin' : ''}>
            <ellipse cx="0" cy="-24" rx="6" ry="16" fill="#38bdf8" opacity="0.8" />
            <ellipse cx="24" cy="0" rx="16" ry="6" fill="#38bdf8" opacity="0.8" />
            <ellipse cx="0" cy="24" rx="6" ry="16" fill="#38bdf8" opacity="0.8" />
            <ellipse cx="-24" cy="0" rx="16" ry="6" fill="#38bdf8" opacity="0.8" />
          </g>
          <text x="55" y="104" fill="#94a3b8" fontSize="7" fontWeight="bold" textAnchor="middle">DC MOTOR</text>
        </svg>
      );
    }

    case 'piezo-buzzer': {
      const isBeeping = isSimulating && (simulationValues.buzzerActive ?? false);
      return (
        <svg viewBox="0 0 80 80" width={width} height={height} className="drop-shadow-lg select-none">
          {isBeeping && (
            <circle cx="40" cy="38" r="32" fill="none" stroke="#eab308" strokeWidth="2" strokeDasharray="4 4" className="animate-ping" />
          )}
          <circle cx="40" cy="38" r="28" fill="#1e293b" stroke="#0f172a" strokeWidth="2.5" />
          <circle cx="40" cy="38" r="8" fill="#0f172a" />
          <text x="22" y="24" fill="#ef4444" fontSize="11" fontWeight="bold">+</text>
          <text x="40" y="60" fill="#94a3b8" fontSize="7" fontWeight="bold" textAnchor="middle">BUZZER</text>
        </svg>
      );
    }

    case 'lcd-1602-i2c': {
      let l1 = simulationValues.lcdLine1;
      let l2 = simulationValues.lcdLine2;
      if (!l1 && simulationValues.lcdText) {
        if (simulationValues.lcdText.includes('\n')) {
          const parts = simulationValues.lcdText.split('\n');
          l1 = parts[0];
          l2 = parts[1] || '';
        } else {
          l1 = simulationValues.lcdText;
        }
      }
      const displayLine1 = (l1 !== undefined && l1 !== '') ? l1 : (props.line1 || 'STEAM LAB 2026');
      const displayLine2 = (l2 !== undefined && l2 !== '') ? l2 : (props.line2 || 'System Active');

      return (
        <svg viewBox="0 0 170 90" width={width} height={height} className="drop-shadow-lg select-none">
          {/* Blue PCB frame */}
          <rect x="6" y="6" width="158" height="78" rx="4" fill="#1e3a8a" stroke="#1d4ed8" strokeWidth="2" />
          {/* Black metal bezel */}
          <rect x="18" y="14" width="134" height="52" rx="3" fill="#0f172a" stroke="#334155" strokeWidth="1.5" />
          {/* Backlit screen area */}
          <rect x="24" y="20" width="122" height="40" rx="2" fill="#0284c7" className={isSimulating ? 'brightness-125' : ''} />
          {/* LCD Text readout Line 1 (16 chars max) */}
          <text x="30" y="36" fill="#f0f9ff" fontSize="9" fontFamily="monospace" fontWeight="bold">
            {displayLine1.slice(0, 16).padEnd(16, ' ')}
          </text>
          {/* LCD Text readout Line 2 (16 chars max) */}
          <text x="30" y="50" fill="#bae6fd" fontSize="8" fontFamily="monospace">
            {displayLine2.slice(0, 16).padEnd(16, ' ')}
          </text>
        </svg>
      );
    }

    case 'relay-module': {
      const isRelayOn = (simulationValues.relayActive ?? false) || Boolean(elementState?.isPowered);
      return (
        <svg viewBox="0 0 110 90" width={width} height={height} className="drop-shadow-lg select-none">
          <rect x="8" y="8" width="94" height="74" rx="4" fill="#1e293b" stroke="#334155" strokeWidth="2" />
          {/* Blue Songle Relay Box */}
          <rect x="18" y="16" width="50" height="48" rx="2" fill="#0284c7" stroke="#0369a1" strokeWidth="1.5" />
          <text x="43" y="36" fill="#f8fafc" fontSize="7" fontWeight="bold" textAnchor="middle">SONGLE</text>
          <text x="43" y="46" fill="#bae6fd" fontSize="6" fontFamily="monospace" textAnchor="middle">5V RELAY</text>
          {/* Status LED */}
          <circle cx="26" cy="22" r="3" fill={isRelayOn ? "#22c55e" : "#475569"} className={isRelayOn ? "drop-shadow" : ""} />
          {/* Terminal Block */}
          <rect x="74" y="18" width="20" height="44" rx="2" fill="#15803d" />
          <circle cx="84" cy="28" r="3" fill="#94a3b8" />
          <circle cx="84" cy="40" r="3" fill="#94a3b8" />
          <circle cx="84" cy="52" r="3" fill="#94a3b8" />
        </svg>
      );
    }

    case 'resistor-220':
    case 'resistor-10k': {
      const is10k = component.defId === 'resistor-10k';
      return (
        <svg viewBox="0 0 100 45" width={width} height={height} className="drop-shadow-md select-none">
          {/* Metal axial leads */}
          <line x1="8" y1="22" x2="28" y2="22" stroke="#cbd5e1" strokeWidth="3" />
          <line x1="72" y1="22" x2="92" y2="22" stroke="#cbd5e1" strokeWidth="3" />
          {/* Ceramic Resistor Body */}
          <rect x="28" y="12" width="44" height="20" rx="8" fill="#d97706" stroke="#b45309" strokeWidth="1.5" />
          {/* Color bands */}
          {is10k ? (
            <>
              <rect x="36" y="12" width="4" height="20" fill="#78350f" /> {/* Brown */}
              <rect x="44" y="12" width="4" height="20" fill="#000000" /> {/* Black */}
              <rect x="52" y="12" width="4" height="20" fill="#ea580c" /> {/* Orange */}
              <rect x="62" y="12" width="4" height="20" fill="#eab308" /> {/* Gold */}
            </>
          ) : (
            <>
              <rect x="36" y="12" width="4" height="20" fill="#ef4444" /> {/* Red */}
              <rect x="44" y="12" width="4" height="20" fill="#ef4444" /> {/* Red */}
              <rect x="52" y="12" width="4" height="20" fill="#78350f" /> {/* Brown */}
              <rect x="62" y="12" width="4" height="20" fill="#eab308" /> {/* Gold */}
            </>
          )}
          <text x="50" y="40" fill="#94a3b8" fontSize="7" fontWeight="bold" textAnchor="middle">{props.resistance || (is10k ? '10kΩ' : '220Ω')}</text>
        </svg>
      );
    }

    case 'push-button':
      return (
        <svg viewBox="0 0 80 80" width={width} height={height} className="drop-shadow-md select-none">
          <rect x="14" y="14" width="52" height="52" rx="4" fill="#334155" stroke="#1e293b" strokeWidth="2" />
          {/* 4 metal leads */}
          <rect x="8" y="22" width="6" height="6" fill="#cbd5e1" />
          <rect x="66" y="22" width="6" height="6" fill="#cbd5e1" />
          <rect x="8" y="52" width="6" height="6" fill="#cbd5e1" />
          <rect x="66" y="52" width="6" height="6" fill="#cbd5e1" />
          {/* Center round button cap */}
          <circle cx="40" cy="40" r="16" fill="#0f172a" stroke="#475569" strokeWidth="2" />
          <circle cx="40" cy="40" r="11" fill="#ef4444" className="cursor-pointer active:scale-90 transition-transform" />
        </svg>
      );

    case 'breadboard-half':
      return (
        <svg viewBox="0 0 250 140" width={width} height={height} className="drop-shadow-lg select-none">
          {/* White Breadboard plastic body */}
          <rect x="6" y="6" width="238" height="128" rx="6" fill="#f8fafc" stroke="#cbd5e1" strokeWidth="2" />
          {/* Top power bus lines */}
          <line x1="20" y1="12" x2="230" y2="12" stroke="#ef4444" strokeWidth="1.5" />
          <line x1="20" y1="22" x2="230" y2="22" stroke="#3b82f6" strokeWidth="1.5" />
          {/* Bottom power bus lines */}
          <line x1="20" y1="118" x2="230" y2="118" stroke="#ef4444" strokeWidth="1.5" />
          <line x1="20" y1="128" x2="230" y2="128" stroke="#3b82f6" strokeWidth="1.5" />

          {/* Center divider channel */}
          <rect x="16" y="68" width="218" height="4" fill="#e2e8f0" />
          
          {/* Matrix pin holes visual dots */}
          {Array.from({ length: 16 }).map((_, c) => (
            <React.Fragment key={c}>
              <circle cx={30 + c * 12} cy="38" r="2" fill="#94a3b8" />
              <circle cx={30 + c * 12} cy="48" r="2" fill="#94a3b8" />
              <circle cx={30 + c * 12} cy="58" r="2" fill="#94a3b8" />
              <circle cx={30 + c * 12} cy="82" r="2" fill="#94a3b8" />
              <circle cx={30 + c * 12} cy="92" r="2" fill="#94a3b8" />
              <circle cx={30 + c * 12} cy="102" r="2" fill="#94a3b8" />
            </React.Fragment>
          ))}
          <text x="125" y="70" fill="#94a3b8" fontSize="7" fontWeight="bold" fontFamily="monospace" textAnchor="middle">HALF BREADBOARD</text>
        </svg>
      );

    case 'battery-9v':
      return (
        <svg viewBox="0 0 100 120" width={width} height={height} className="drop-shadow-lg select-none">
          {/* Battery body */}
          <rect x="14" y="24" width="72" height="88" rx="6" fill="#1e293b" stroke="#0f172a" strokeWidth="2" />
          {/* Top brass contacts */}
          <circle cx="35" cy="18" r="7" fill="#eab308" stroke="#ca8a04" strokeWidth="1.5" />
          <rect x="58" y="12" width="14" height="12" rx="2" fill="#cbd5e1" stroke="#94a3b8" strokeWidth="1.5" />
          {/* Golden accent strip */}
          <rect x="14" y="24" width="72" height="18" fill="#eab308" />
          <text x="50" y="36" fill="#0f172a" fontSize="10" fontWeight="bold" fontFamily="sans-serif" textAnchor="middle">9V DC</text>
          <text x="50" y="74" fill="#f8fafc" fontSize="11" fontWeight="bold" fontFamily="sans-serif" textAnchor="middle">STEAM</text>
          <text x="50" y="86" fill="#94a3b8" fontSize="7" fontFamily="monospace" textAnchor="middle">ALKALINE</text>
        </svg>
      );

    case 'regulator-5v':
      return (
        <svg viewBox="0 0 80 80" width={width} height={height} className="drop-shadow-lg select-none">
          {/* TO-220 Metal heatsink tab */}
          <rect x="22" y="8" width="36" height="20" rx="2" fill="#cbd5e1" stroke="#94a3b8" strokeWidth="1.5" />
          <circle cx="40" cy="18" r="4" fill="#475569" />
          {/* Black epoxy body */}
          <rect x="18" y="24" width="44" height="32" rx="2" fill="#1e293b" stroke="#0f172a" strokeWidth="2" />
          <text x="40" y="42" fill="#f8fafc" fontSize="8" fontWeight="bold" fontFamily="monospace" textAnchor="middle">LM7805</text>
          <text x="40" y="51" fill="#94a3b8" fontSize="6" fontFamily="sans-serif" textAnchor="middle">+5V REG</text>
          {/* 3 metal leads */}
          <line x1="26" y1="56" x2="26" y2="72" stroke="#cbd5e1" strokeWidth="2.5" />
          <line x1="40" y1="56" x2="40" y2="72" stroke="#cbd5e1" strokeWidth="2.5" />
          <line x1="54" y1="56" x2="54" y2="72" stroke="#cbd5e1" strokeWidth="2.5" />
        </svg>
      );

    case 'usb-power-5v':
      return (
        <svg viewBox="0 0 90 60" width={width} height={height} className="drop-shadow-md select-none">
          <rect x="8" y="8" width="74" height="44" rx="4" fill="#0f172a" stroke="#334155" strokeWidth="1.5" />
          <rect x="24" y="16" width="42" height="28" rx="2" fill="#cbd5e1" stroke="#94a3b8" strokeWidth="1.5" />
          <rect x="30" y="22" width="30" height="16" fill="#1e293b" />
          <circle cx="16" cy="30" r="3" fill="#22c55e" className="animate-pulse" />
          <text x="45" y="50" fill="#38bdf8" fontSize="7" fontWeight="bold" textAnchor="middle">5V USB</text>
        </svg>
      );

    case 'avometer-dmm': {
      const mode = (props.mode as 'voltmeter' | 'ammeter' | 'ohmmeter') || 'voltmeter';
      const readout = avometerReadout?.displayString || (mode === 'voltmeter' ? '0.00 V' : mode === 'ammeter' ? '0.00 A' : 'O.L MΩ');

      // Rotary dial angles
      // Voltmeter: -45 deg, Ammeter: 0 deg, Ohmmeter: 45 deg
      const dialAngles: Record<string, number> = {
        voltmeter: -45,
        ammeter: 0,
        ohmmeter: 45
      };
      const angle = dialAngles[mode] ?? -45;

      return (
        <svg viewBox="0 0 150 190" width={width} height={height} className="drop-shadow-2xl select-none">
          {/* Ruggedized Multimeter Outer Shell (Yellow Fluke / STEAM Holster) */}
          <rect x="6" y="6" width="138" height="178" rx="14" fill="#f59e0b" stroke="#d97706" strokeWidth="3" />
          {/* Inner dark body */}
          <rect x="12" y="12" width="126" height="166" rx="10" fill="#0f172a" stroke="#1e293b" strokeWidth="2" />

          {/* Top Brand Name */}
          <text x="75" y="24" fill="#fbbf24" fontSize="8" fontWeight="bold" fontFamily="sans-serif" textAnchor="middle" letterSpacing="1">
            STEAM DMM-87V
          </text>

          {/* High-Contrast LCD Screen Bezel */}
          <rect x="20" y="28" width="110" height="38" rx="4" fill="#1e293b" stroke="#334155" strokeWidth="1.5" />
          {/* LCD Screen Display Glass (Greenish/Grey backlight) */}
          <rect x="24" y="32" width="102" height="30" rx="3" fill={isSimulating ? '#a3e635' : '#84cc16'} opacity={isSimulating ? '0.9' : '0.65'} />

          {/* LCD Display Content */}
          <g fontFamily="monospace">
            {/* Mode & Auto indicator */}
            <text x="28" y="42" fill="#14532d" fontSize="7" fontWeight="bold">
              AUTO  {mode === 'voltmeter' ? 'DC V' : mode === 'ammeter' ? 'DC mA' : 'RES Ω'}
            </text>
            {/* Live Numerical Readout */}
            <text x="122" y="55" fill="#052e16" fontSize="13" fontWeight="900" textAnchor="end" letterSpacing="0.5">
              {readout}
            </text>
            {/* Simulation Active dot */}
            {isSimulating && (
              <circle cx="28" cy="53" r="2.5" fill="#15803d" className="animate-pulse" />
            )}
          </g>

          {/* Rotary Mode Selector Dial */}
          <g transform="translate(75, 105)">
            {/* Dial Bezel markings */}
            <circle cx="0" cy="0" r="26" fill="#1e293b" stroke="#475569" strokeWidth="1.5" />
            
            {/* Clickable Mode labels around dial */}
            {/* Voltmeter Mode Label (V) */}
            <text 
              x="-24" 
              y="-12" 
              fill={mode === 'voltmeter' ? '#38bdf8' : '#94a3b8'} 
              fontSize="8" 
              fontWeight="bold" 
              className="cursor-pointer hover:fill-sky-300"
              onClick={(e) => {
                e.stopPropagation();
                onAvometerModeChange?.('voltmeter');
              }}
            >
              V~
            </text>

            {/* Ammeter Mode Label (A / mA) */}
            <text 
              x="-6" 
              y="-28" 
              fill={mode === 'ammeter' ? '#f59e0b' : '#94a3b8'} 
              fontSize="8" 
              fontWeight="bold" 
              className="cursor-pointer hover:fill-amber-300"
              onClick={(e) => {
                e.stopPropagation();
                onAvometerModeChange?.('ammeter');
              }}
            >
              mA
            </text>

            {/* Ohmmeter Mode Label (Ω) */}
            <text 
              x="14" 
              y="-12" 
              fill={mode === 'ohmmeter' ? '#22c55e' : '#94a3b8'} 
              fontSize="8" 
              fontWeight="bold" 
              className="cursor-pointer hover:fill-green-300"
              onClick={(e) => {
                e.stopPropagation();
                onAvometerModeChange?.('ohmmeter');
              }}
            >
              Ω
            </text>

            {/* Rotary knob body */}
            <circle cx="0" cy="0" r="18" fill="#334155" stroke="#64748b" strokeWidth="2" />
            <circle cx="0" cy="0" r="10" fill="#0f172a" />
            {/* Rotary pointer notch */}
            <g transform={`rotate(${angle})`}>
              <line x1="0" y1="0" x2="0" y2="-17" stroke="#ffffff" strokeWidth="3" strokeLinecap="round" />
            </g>
          </g>

          {/* Bottom Jack Terminal Sockets */}
          {/* Jack 1: V/Ω (Red) */}
          <circle cx="45" cy="160" r="8" fill="#7f1d1d" stroke="#ef4444" strokeWidth="2" />
          <circle cx="45" cy="160" r="4" fill="#0f172a" />
          <text x="45" y="148" fill="#ef4444" fontSize="6.5" fontWeight="bold" textAnchor="middle">V Ω</text>

          {/* Jack 2: COM (Black) */}
          <circle cx="75" cy="160" r="8" fill="#1e293b" stroke="#64748b" strokeWidth="2" />
          <circle cx="75" cy="160" r="4" fill="#0f172a" />
          <text x="75" y="148" fill="#cbd5e1" fontSize="6.5" fontWeight="bold" textAnchor="middle">COM</text>

          {/* Jack 3: 10A (Red Current) */}
          <circle cx="105" cy="160" r="8" fill="#7f1d1d" stroke="#f97316" strokeWidth="2" />
          <circle cx="105" cy="160" r="4" fill="#0f172a" />
          <text x="105" y="148" fill="#f97316" fontSize="6.5" fontWeight="bold" textAnchor="middle">10A</text>
        </svg>
      );
    }

    default:
      return (
        <div 
          className="w-full h-full rounded-lg bg-slate-800 border border-slate-700 flex flex-col items-center justify-center p-2 text-center"
          style={{ width, height }}
        >
          <span className="text-xs font-semibold text-slate-200">{component.name}</span>
          <span className="text-[9px] text-slate-400 font-mono mt-1">{component.category}</span>
        </div>
      );
  }
};
