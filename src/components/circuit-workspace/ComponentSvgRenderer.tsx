import React, { useId } from 'react';
import { BREADBOARD_SPECS, colX, railColX } from '../../lib/breadboard.ts';
import { PlacedComponent, ComponentDefinition } from '../../types/circuitWorkspace';
import { cn } from '../../lib/utils';
import { resistorBands, formatResistance, resistanceOhmsFromProps } from '../../lib/resistorBands';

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
    // Per-element live values from the simulation engine, by component type:
    // servo {angle}, motor {speedPercent, direction, rpm}, buzzer
    // {frequencyHz}, relay {state}, lcd {line1, line2}, led {currentMa},
    // button {pressed}, ldr {aoVoltage, lux}, pir {outVoltage, motion},
    // potentiometer {wiperVoltage}. Each component draws its OWN state from
    // here; the global simulationValues are only a fallback when no
    // elementState is supplied, so two parts of the same type never move
    // together and an unconnected part stays still.
    customMetrics?: Record<string, any>;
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
  onKeypadPress?: (key: string) => void;
}

/**
 * Realistic market-style component artwork, ~70% the real part a student
 * would buy (teal Uno board, blue relay can, green PIR board, translucent
 * blue SG90, red/blue breadboard rails, resistor band codes, servo lead
 * colours brown/red/orange...) and ~30% Mindivora touches: navy + orange
 * accents, stripes, labels and highlights that finish the part without
 * changing its identity.
 *
 * Pin alignment: every header hole, lead and terminal below is drawn at the
 * exact x/y coordinates declared for that pin in componentCatalog.ts, so the
 * connection dots the canvas overlays land on the drawn hardware. The SVG
 * viewBox is 1:1 with the definition size and overflow is visible, because
 * a few catalog pins sit just outside the definition box (e.g. the Uno's
 * D13/GND header at x=220/231 on a 220px-wide definition).
 */
const NAVY = '#16324a';
const NAVY_DEEP = '#0c2236';
const NAVY_MID = '#1e4565';
const ORANGE = '#ff5a00';
const ORANGE_SOFT = '#ffb37a';
const SILK = '#dcebf5';
const SILK_DIM = '#9db9cc';
const GOLD = '#d9a441';

export const ComponentSvgRenderer: React.FC<ComponentSvgRendererProps> = ({
  component,
  definition,
  isSimulating = false,
  simulationValues = {},
  elementState,
  avometerReadout,
  onAvometerModeChange,
  onKeypadPress
}) => {
  const { width, height } = definition;
  const props = component.properties || {};
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '');
  const isBurnedOut = Boolean(elementState?.isBurnedOut);
  const metrics: Record<string, any> = elementState?.customMetrics || {};
  const hasElement = Boolean(elementState);

  // Shared gradients (ids are per-instance so several copies can coexist).
  const defs = (
    <defs>
      <linearGradient id={`${uid}-pcb`} x1="0" y1="0" x2="0.7" y2="1">
        <stop offset="0%" stopColor={NAVY_MID} />
        <stop offset="55%" stopColor={NAVY} />
        <stop offset="100%" stopColor={NAVY_DEEP} />
      </linearGradient>
      <linearGradient id={`${uid}-metal`} x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor="#f1f5f9" />
        <stop offset="45%" stopColor="#c3cedb" />
        <stop offset="100%" stopColor="#8fa1b5" />
      </linearGradient>
      <linearGradient id={`${uid}-metal-dark`} x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor="#94a7bb" />
        <stop offset="100%" stopColor="#5b6f84" />
      </linearGradient>
      <linearGradient id={`${uid}-orange`} x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor="#ff7a26" />
        <stop offset="100%" stopColor="#e64a00" />
      </linearGradient>
      <radialGradient id={`${uid}-dome`} cx="0.38" cy="0.32" r="0.85">
        <stop offset="0%" stopColor="#ffffff" />
        <stop offset="55%" stopColor="#eef3f7" />
        <stop offset="100%" stopColor="#c9d5df" />
      </radialGradient>
      <linearGradient id={`${uid}-screen`} x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor="#2f74b5" />
        <stop offset="100%" stopColor="#1d5a94" />
      </linearGradient>
      {/* real market PCB colours */}
      <linearGradient id={`${uid}-pcb-teal`} x1="0" y1="0" x2="0.7" y2="1">
        <stop offset="0%" stopColor="#00a3a8" />
        <stop offset="55%" stopColor="#008b91" />
        <stop offset="100%" stopColor="#00737a" />
      </linearGradient>
      <linearGradient id={`${uid}-pcb-blue`} x1="0" y1="0" x2="0.7" y2="1">
        <stop offset="0%" stopColor="#2f74b5" />
        <stop offset="55%" stopColor="#22639e" />
        <stop offset="100%" stopColor="#1a4f80" />
      </linearGradient>
      <linearGradient id={`${uid}-pcb-green`} x1="0" y1="0" x2="0.7" y2="1">
        <stop offset="0%" stopColor="#27984a" />
        <stop offset="55%" stopColor="#1e7f3c" />
        <stop offset="100%" stopColor="#17652f" />
      </linearGradient>
    </defs>
  );

  const svgProps = {
    width,
    height,
    viewBox: `0 0 ${width} ${height}`,
    className: 'select-none block',
    style: { overflow: 'visible' as const }
  };

  // A plated header hole / pad centred exactly on a catalog pin coordinate.
  const hole = (x: number, y: number, r = 2.6) => (
    <g key={`${x}-${y}`}>
      <circle cx={x} cy={y} r={r + 1.1} fill={GOLD} opacity="0.9" />
      <circle cx={x} cy={y} r={r} fill="#081726" />
    </g>
  );
  const screw = (x: number, y: number, r = 3.4) => (
    <g key={`s-${x}-${y}`}>
      <circle cx={x} cy={y} r={r} fill={`url(#${uid}-metal)`} stroke="#64798e" strokeWidth="0.7" />
      <line x1={x - r + 1} y1={y} x2={x + r - 1} y2={y} stroke="#5b6f84" strokeWidth="1" />
      <line x1={x} y1={y - r + 1} x2={x} y2={y + r - 1} stroke="#5b6f84" strokeWidth="1" />
    </g>
  );
  const silk = (x: number, y: number, text: string, size = 6, anchor: 'start' | 'middle' | 'end' = 'middle', fill = SILK) => (
    <text x={x} y={y} fill={fill} fontSize={size} fontFamily="monospace" fontWeight="bold" textAnchor={anchor}>
      {text}
    </text>
  );

  // Custom uploaded image for this component / definition (API unchanged).
  const effectiveImageUrl = component.customImageUrl || definition.previewImage;
  if (effectiveImageUrl) {
    const isPowered = elementState?.isPowered;
    const protocols: string[] = props?.behavior?.protocols || props?.protocols || [];

    return (
      <div
        className={cn(
          'w-full h-full relative flex items-center justify-center select-none bg-transparent border-none shadow-none',
          isBurnedOut ? 'outline outline-2 outline-[#ff5a00]/70 outline-offset-2' : ''
        )}
        style={{ width, height }}
      >
        <img
          src={effectiveImageUrl}
          alt={component.name}
          className={cn(
            'max-w-full max-h-full object-contain select-none pointer-events-none transition-opacity bg-transparent',
            isBurnedOut ? 'opacity-40 grayscale contrast-125' : 'opacity-100'
          )}
          onError={(e) => {
            (e.target as HTMLElement).style.display = 'none';
          }}
          draggable={false}
        />
        {isBurnedOut && (
          <div className="absolute inset-0 bg-[#2a0f08]/80 flex flex-col items-center justify-center p-1 text-center pointer-events-none z-10 animate-pulse">
            <span className="text-[10px] font-bold text-[#ffb37a] uppercase tracking-wider">Burnout Damaged</span>
            <span className="text-[8px] text-orange-100 mt-0.5 line-clamp-2 px-1">
              {elementState?.burnoutReason || 'Overvoltage exceeded rating'}
            </span>
          </div>
        )}
      </div>
    );
  }

  let art: React.ReactNode;

  switch (component.defId) {
    case 'arduino-uno': {
      // Catalog pins, real Uno R3 order: top y=14 left->right
      // SCL SDA AREF GND 13 12 ~11 ~10 ~9 8 7 ~6 ~5 4 ~3 2 1 0
      // (D0 on the far right); bottom y=148 power IOREF RESET 3.3V
      // 5V GND GND VIN then analog A0..A5.
      const digitalX = [68, 77.9, 87.8, 97.6, 107.5, 117.4, 127.3, 137.1, 147, 156.9, 166.8, 176.6, 186.5, 196.4, 206.3, 216.1, 226, 235.9];
      const digitalLabels = ['SCL', 'SDA', 'AREF', 'GND', '13', '12', '~11', '~10', '~9', '8', '7', '~6', '~5', '4', '~3', '2', '1', '0'];
      const powerX = [68, 80, 92, 104, 116, 128, 140];
      const powerLabels = ['IOREF', 'RESET', '3.3V', '5V', 'GND', 'GND', 'VIN'];
      const analogX = [165, 176, 187, 198, 209, 220];
      const onLed = isSimulating || Boolean(elementState?.isPowered);
      art = (
        <svg {...svgProps}>
          {defs}
          {/* PCB — extends past the 220px box so the header holes sit on the board */}
          <rect x="14" y="4" width="230" height="152" rx="9" fill={`url(#${uid}-pcb-teal)`} stroke="#005f64" strokeWidth="2" />
          <rect x="14" y="4" width="230" height="152" rx="9" fill="none" stroke="#7fd4d8" strokeWidth="0.8" opacity="0.6" />
          {/* silkscreen traces */}
          <g stroke="#ffffff" strokeWidth="1" opacity="0.13" fill="none">
            <path d="M60 44 H96 V64 M60 60 H84 M150 108 H196 V126 M92 112 H128 V132 M196 44 H222 V96" />
            <path d="M52 84 H70 V104 M170 30 V48 H196" />
          </g>
          <path d="M14 128 H244" stroke={ORANGE} strokeWidth="2" opacity="0.85" />
          {screw(26, 140, 4)}
          {screw(234, 34, 4)}
          <circle cx="234" cy="140" r="4" fill="#081726" stroke={SILK_DIM} strokeWidth="1.2" />

          {/* USB Type-B socket (left, top) */}
          <rect x="2" y="28" width="40" height="38" rx="3" fill={`url(#${uid}-metal)`} stroke="#64798e" strokeWidth="1.5" />
          <rect x="8" y="35" width="26" height="24" rx="2" fill="#22384c" />
          <rect x="12" y="44" width="18" height="7" fill="#d7e2ec" />
          <line x1="2" y1="47" x2="42" y2="47" stroke="#8fa1b5" strokeWidth="1" />

          {/* DC barrel jack (left, bottom) */}
          <rect x="2" y="92" width="42" height="40" rx="3" fill="#101d29" stroke="#000" strokeWidth="1.5" />
          <circle cx="16" cy="112" r="9" fill="#050b12" stroke="#3d5468" strokeWidth="2" />
          <circle cx="16" cy="112" r="2.6" fill="#8fa1b5" />
          {silk(30, 88, '7-12V', 6, 'middle', SILK_DIM)}

          {/* reset button + regulator + electrolytic caps */}
          <rect x="50" y="16" width="16" height="16" rx="2" fill="#22384c" stroke="#3d5468" />
          <circle cx="58" cy="24" r="5" fill={`url(#${uid}-orange)`} stroke="#b23c00" />
          {silk(58, 41, 'RESET', 5.5, 'middle', SILK_DIM)}
          <rect x="50" y="96" width="18" height="14" rx="1.5" fill="#101d29" />
          <rect x="53" y="92" width="12" height="5" fill={`url(#${uid}-metal-dark)`} />
          {[56, 76].map((cx) => (
            <g key={cx}>
              <circle cx={cx} cy="122" r="8.5" fill="#1b2f42" stroke="#3d5468" strokeWidth="1.2" />
              <circle cx={cx} cy="122" r="6.5" fill={`url(#${uid}-metal)`} />
              <path d={`M${cx - 4} 122 H${cx + 4} M${cx} 118 V126`} stroke="#64798e" strokeWidth="1.2" />
            </g>
          ))}

          {/* ATmega328P DIP + socket */}
          <rect x="90" y="66" width="92" height="38" rx="3" fill="#0a141f" stroke="#2c4256" />
          {Array.from({ length: 14 }).map((_, i) => (
            <React.Fragment key={i}>
              <rect x={95 + i * 6.1} y="61" width="3.2" height="6" fill="#c3cedb" />
              <rect x={95 + i * 6.1} y="103" width="3.2" height="6" fill="#c3cedb" />
            </React.Fragment>
          ))}
          <rect x="94" y="70" width="84" height="30" rx="2" fill="#16222e" stroke="#33475c" />
          <path d="M94 85 a6 6 0 0 1 0.1 0" fill="#0a141f" />
          <circle cx="100" cy="76" r="2.2" fill={ORANGE} />
          <text x="140" y="84" fill="#c7d6e2" fontSize="8.5" fontFamily="monospace" fontWeight="bold" textAnchor="middle">
            ATMEGA328P
          </text>
          <text x="140" y="94" fill="#7e97ab" fontSize="6" fontFamily="monospace" textAnchor="middle">
            -PU · 16MHz
          </text>

          {/* crystal + small parts */}
          <rect x="70" y="74" width="13" height="24" rx="6" fill={`url(#${uid}-metal)`} stroke="#64798e" />
          <text x="76.5" y="90" fill="#33506b" fontSize="6" fontFamily="monospace" fontWeight="bold" textAnchor="middle" transform="rotate(-90 76.5 86)">
            16.000
          </text>
          <rect x="188" y="74" width="26" height="14" rx="1.5" fill="#101d29" />
          {silk(201, 84, '16U2', 6.5, 'middle', '#c7d6e2')}

          {/* ICSP 2x3 header */}
          {[0, 1, 2].map((c) =>
            [0, 1].map((r) => <rect key={`${c}-${r}`} x={196 + c * 9} y={96 + r * 9} width="4" height="4" fill={GOLD} />)
          )}
          {silk(205, 118, 'ICSP', 5.5, 'middle', SILK_DIM)}

          {/* board identity + status LEDs */}
          <text x="96" y="52" fill="#ffffff" fontSize="17" fontWeight="900" fontFamily="sans-serif" letterSpacing="0.5">
            UNO
          </text>
          <text x="140" y="52" fill={ORANGE_SOFT} fontSize="10" fontWeight="bold" fontFamily="sans-serif">
            R3
          </text>
          <text x="96" y="63" fill={SILK_DIM} fontSize="6.5" fontFamily="monospace" letterSpacing="1.6">
            STEAMIVORA LAB
          </text>
          <circle cx="206" cy="42" r="3.4" fill={onLed ? '#34d399' : '#14532d'} className={onLed ? 'animate-pulse' : ''} />
          {silk(206, 35, 'ON', 6)}
          <circle cx="222" cy="42" r="3.4" fill={(metrics.ledLit ?? metrics.d13 ?? (!hasElement && simulationValues.ledLit)) ? '#fbbf24' : '#5b430a'} />
          {silk(222, 35, 'L', 6)}
          <circle cx="206" cy="58" r="2.6" fill={isSimulating ? ORANGE : '#5b2c0a'} />
          {silk(196, 60, 'TX', 5.5, 'end', SILK_DIM)}
          <circle cx="222" cy="58" r="2.6" fill={isSimulating ? ORANGE_SOFT : '#5b2c0a'} />
          {silk(232, 60, 'RX', 5.5, 'start', SILK_DIM)}

          {/* female header strips — holes exactly on catalog pin coordinates */}
          <rect x="62" y="8" width="180" height="12" rx="1.5" fill="#0a141f" stroke="#2c4256" />
          {digitalX.map((x) => hole(x, 14))}
          {digitalX.map((x, i) => (
            <text key={x} x={x} y="29" fill={SILK} fontSize="4.7" fontFamily="monospace" fontWeight="bold" textAnchor="middle">
              {digitalLabels[i]}
            </text>
          ))}
          {silk(165, 40, 'DIGITAL (PWM ~)', 6, 'middle', SILK_DIM)}

          <rect x="61" y="142" width="86" height="12" rx="1.5" fill="#0a141f" stroke="#2c4256" />
          {powerX.map((x) => hole(x, 148))}
          {powerX.map((x, i) => (
            <text key={x} x={x} y="138" fill={SILK} fontSize="4.7" fontFamily="monospace" fontWeight="bold" textAnchor="middle">
              {powerLabels[i]}
            </text>
          ))}
          <rect x="158" y="142" width="69" height="12" rx="1.5" fill="#0a141f" stroke="#2c4256" />
          {analogX.map((x) => hole(x, 148))}
          {analogX.map((x, i) => (
            <text key={x} x={x} y="138" fill={SILK} fontSize="5.5" fontFamily="monospace" fontWeight="bold" textAnchor="middle">
              {`A${i}`}
            </text>
          ))}
          {silk(110, 133, 'POWER', 6, 'middle', SILK_DIM)}
          {silk(192, 133, 'ANALOG IN', 6, 'middle', SILK_DIM)}
        </svg>
      );
      break;
    }

    case 'esp32-devkit': {
      // Catalog pins: left x=14 y=30/50/70/90/110, right x=126 y=30/50/90/110.
      const left: Array<[number, string]> = [[30, '3V3'], [50, 'EN'], [70, 'GND'], [90, 'D2'], [110, 'D4']];
      const right: Array<[number, string]> = [[30, 'VIN'], [50, 'GND'], [90, 'D21'], [110, 'D22']];
      art = (
        <svg {...svgProps}>
          {defs}
          <rect x="8" y="5" width="124" height="170" rx="7" fill="#101d29" stroke="#000" strokeWidth="2" />
          <rect x="8" y="5" width="124" height="170" rx="7" fill="none" stroke="#2c4a63" strokeWidth="0.8" />
          {/* PCB antenna meander (top) */}
          <rect x="34" y="9" width="72" height="26" rx="2" fill="#0a141f" stroke="#2c4256" />
          <path
            d="M40 30 V15 H52 V30 M58 30 V15 H70 V30 M76 30 V15 H88 V30 M94 30 V15 H100"
            fill="none"
            stroke={GOLD}
            strokeWidth="2.4"
          />
          {/* ESP-WROOM-32 shield can */}
          <rect x="32" y="40" width="76" height="60" rx="4" fill={`url(#${uid}-metal)`} stroke="#64798e" strokeWidth="1.5" />
          <rect x="38" y="46" width="64" height="48" rx="3" fill="none" stroke="#8fa1b5" strokeWidth="0.8" />
          <text x="70" y="66" fill="#22384c" fontSize="10.5" fontWeight="900" fontFamily="monospace" textAnchor="middle">
            ESP32
          </text>
          <text x="70" y="78" fill="#4a637c" fontSize="7" fontFamily="monospace" textAnchor="middle">
            WROOM-32 · WiFi+BLE
          </text>
          <text x="70" y="89" fill="#7e97ab" fontSize="5.5" fontFamily="monospace" textAnchor="middle">
            FCC ID: 2AC7Z-ESP32
          </text>
          {/* USB-serial chip, crystal, regulator */}
          <rect x="50" y="108" width="40" height="24" rx="2" fill="#16222e" stroke="#33475c" />
          {silk(70, 123, 'CP2102', 7, 'middle', '#c7d6e2')}
          <rect x="36" y="112" width="10" height="16" rx="4" fill={`url(#${uid}-metal-dark)`} />
          <rect x="94" y="112" width="12" height="10" rx="1" fill="#22384c" stroke="#3d5468" />
          {/* EN / BOOT buttons + power LED */}
          <rect x="26" y="138" width="16" height="12" rx="2" fill="#22384c" stroke="#3d5468" />
          <circle cx="34" cy="144" r="3.4" fill="#c3cedb" />
          {silk(34, 158, 'EN', 6, 'middle', SILK_DIM)}
          <rect x="98" y="138" width="16" height="12" rx="2" fill="#22384c" stroke="#3d5468" />
          <circle cx="106" cy="144" r="3.4" fill="#c3cedb" />
          {silk(106, 158, 'BOOT', 6, 'middle', SILK_DIM)}
          <circle cx="70" cy="144" r="3.2" fill={isSimulating || elementState?.isPowered ? '#f87171' : '#5b1a1a'} className={isSimulating ? 'animate-pulse' : ''} />
          {silk(70, 158, 'PWR', 6, 'middle', SILK_DIM)}
          {/* micro-USB socket (bottom) */}
          <path d="M52 160 H88 L84 176 H56 Z" fill={`url(#${uid}-metal)`} stroke="#64798e" strokeWidth="1.4" />
          <rect x="59" y="165" width="22" height="7" rx="2" fill="#22384c" />
          {/* side pin rows — pads exactly on catalog pin coordinates */}
          {left.map(([y, label]) => (
            <React.Fragment key={`l-${y}`}>
              {hole(14, y, 3)}
              {silk(22, y + 2.2, label, 6.5, 'start')}
            </React.Fragment>
          ))}
          {right.map(([y, label]) => (
            <React.Fragment key={`r-${y}`}>
              {hole(126, y, 3)}
              {silk(118, y + 2.2, label, 6.5, 'end')}
            </React.Fragment>
          ))}
          {[130, 150].map((y) => (
            <React.Fragment key={`x-${y}`}>
              {hole(14, y, 3)}
              {hole(126, y, 3)}
            </React.Fragment>
          ))}
          {hole(126, 70, 3)}
          <text x="70" y="104" fill={SILK_DIM} fontSize="6" fontFamily="monospace" letterSpacing="1.4" textAnchor="middle">
            ESP32 DEVKIT V1
          </text>
        </svg>
      );
      break;
    }

    case 'hc-sr04': {
      // Catalog pins: y=76, x=38 VCC / 62 TRIG / 88 ECHO / 112 GND.
      const pins: Array<[number, string]> = [[38, 'VCC'], [62, 'TRIG'], [88, 'ECHO'], [112, 'GND']];
      const eye = (cx: number, letter: string) => (
        <g>
          <circle cx={cx} cy="38" r="26" fill={`url(#${uid}-metal)`} stroke="#64798e" strokeWidth="2" />
          <circle cx={cx} cy="38" r="21" fill="#42586e" />
          <circle cx={cx} cy="38" r="21" fill="none" stroke="#2c4256" strokeWidth="1" />
          {[16, 11, 6].map((r) => (
            <circle key={r} cx={cx} cy="38" r={r} fill="none" stroke="#5f7a92" strokeWidth="1.4" strokeDasharray="2.5 2.5" />
          ))}
          <circle cx={cx} cy="38" r="3.4" fill="#22384c" />
          <ellipse cx={cx - 8} cy="27" rx="9" ry="5" fill="#ffffff" opacity="0.28" transform={`rotate(-24 ${cx - 8} 27)`} />
          <text x={cx} y="60" fill="#dcebf5" fontSize="8" fontWeight="900" fontFamily="sans-serif" textAnchor="middle">
            {letter}
          </text>
        </g>
      );
      art = (
        <svg {...svgProps}>
          {defs}
          <rect x="6" y="6" width="138" height="78" rx="7" fill={`url(#${uid}-pcb-blue)`} stroke="#144a75" strokeWidth="2" />
          {screw(14, 14, 3)}
          {screw(136, 14, 3)}
          {isSimulating && (
            <g fill="none" stroke={ORANGE} strokeWidth="2" className="animate-pulse">
              <path d="M24 4 A30 30 0 0 1 64 4" />
              <path d="M86 4 A30 30 0 0 1 126 4" />
            </g>
          )}
          {eye(44, 'T')}
          {eye(106, 'R')}
          {/* crystal + driver IC between/below the cans */}
          <rect x="69" y="12" width="12" height="20" rx="5" fill={`url(#${uid}-metal)`} stroke="#64798e" />
          <rect x="62" y="52" width="26" height="11" rx="1.5" fill="#101d29" />
          {silk(75, 60, 'MAX232', 5, 'middle', '#9db9cc')}
          {[30, 114].map((x) => (
            <rect key={x} x={x} y="66" width="8" height="4" rx="1" fill={ORANGE} opacity="0.9" />
          ))}
          <text x="75" y="46" fill="#ffffff" fontSize="8" fontWeight="900" fontFamily="sans-serif" textAnchor="middle">
            HC-SR04
          </text>
          {isSimulating && (metrics.distanceCm ?? (!hasElement ? simulationValues.distanceCm : undefined)) !== undefined && (
            <g>
              <rect x="52" y="-8" width="46" height="13" rx="4" fill={NAVY_DEEP} stroke={ORANGE} />
              <text x="75" y="1.5" fill={ORANGE_SOFT} fontSize="8" fontFamily="monospace" fontWeight="bold" textAnchor="middle">
                {`${Math.round(metrics.distanceCm ?? simulationValues.distanceCm ?? 0)} cm`}
              </text>
            </g>
          )}
          {/* header strip — holes on catalog pins */}
          <rect x="28" y="70" width="94" height="12" rx="1.5" fill="#0a141f" stroke="#2c4256" />
          {pins.map(([x, label]) => (
            <React.Fragment key={label}>
              {hole(x, 76)}
              {silk(x, 68, label, 6)}
            </React.Fragment>
          ))}
        </svg>
      );
      break;
    }

    case 'ldr-module': {
      // Catalog pins: y=68, x=25 VCC / 50 GND / 75 AO.
      const pins: Array<[number, string]> = [[25, 'VCC'], [50, 'GND'], [75, 'AO']];
      art = (
        <svg {...svgProps}>
          {defs}
          <rect x="7" y="6" width="86" height="68" rx="5" fill={`url(#${uid}-pcb-blue)`} stroke="#144a75" strokeWidth="2" />
          {screw(14, 13, 2.8)}
          {screw(86, 13, 2.8)}
          {/* LDR disc with serpentine CdS track */}
          <line x1="28" y1="40" x2="28" y2="50" stroke="#c3cedb" strokeWidth="2" />
          <line x1="40" y1="40" x2="40" y2="50" stroke="#c3cedb" strokeWidth="2" />
          <circle cx="34" cy="27" r="16" fill="#b4552d" stroke="#7c3418" strokeWidth="2" />
          <circle cx="34" cy="27" r="13.5" fill="#c96a3a" />
          <path
            d="M24 20 h20 M24 25 h20 M24 30 h20 M24 35 h14"
            stroke="#5e2410"
            strokeWidth="2.2"
            strokeLinecap="round"
            fill="none"
          />
          <path d="M44 20 v5 M24 25 v5 M44 30 v5" stroke="#5e2410" strokeWidth="2.2" fill="none" />
          <ellipse cx="28" cy="19" rx="6" ry="3.4" fill="#fff" opacity="0.3" transform="rotate(-24 28 19)" />
          {/* sensitivity trim pot */}
          <rect x="60" y="14" width="24" height="24" rx="3" fill="#2a6db0" stroke="#1d4e79" strokeWidth="1.4" />
          <circle cx="72" cy="26" r="7.5" fill={`url(#${uid}-metal)`} stroke="#64798e" />
          <path d="M67 21 L77 31 M77 21 L67 31" stroke="#4a637c" strokeWidth="1.6" />
          {silk(72, 45, 'SENS', 5.5, 'middle', SILK_DIM)}
          {/* comparator IC + indicator LED */}
          <rect x="38" y="48" width="24" height="10" rx="1.5" fill="#101d29" />
          {silk(50, 55.5, 'LM393', 5.5, 'middle', '#9db9cc')}
          <circle cx="84" cy="52" r="3" fill={elementState?.isPowered || isSimulating ? ORANGE : '#5b2c0a'} className={isSimulating ? 'animate-pulse' : ''} />
          {silk(84, 61, 'DO', 5, 'middle', SILK_DIM)}
          {isSimulating && (metrics.lux ?? metrics.aoVoltage ?? (!hasElement ? simulationValues.lightLux : undefined)) !== undefined && (
            <g>
              <rect x="24" y="-9" width="52" height="13" rx="4" fill={NAVY_DEEP} stroke={ORANGE} />
              <text x="50" y="0.5" fill={ORANGE_SOFT} fontSize="8" fontFamily="monospace" fontWeight="bold" textAnchor="middle">
                {metrics.lux !== undefined
                  ? `${Math.round(metrics.lux)} lux`
                  : metrics.aoVoltage !== undefined
                    ? `AO ${Number(metrics.aoVoltage).toFixed(2)}V`
                    : `${Math.round(simulationValues.lightLux ?? 0)} lux`}
              </text>
            </g>
          )}
          <rect x="15" y="62" width="70" height="12" rx="1.5" fill="#0a141f" stroke="#2c4256" />
          {pins.map(([x, label]) => (
            <React.Fragment key={label}>
              {hole(x, 68)}
              {silk(x, 60.5, label, 6)}
            </React.Fragment>
          ))}
        </svg>
      );
      break;
    }

    case 'ds18b20-probe': {
      // Catalog pins: y=56, x=30 VCC (red) / 60 DATA (yellow) / 90 GND (black).
      art = (
        <svg {...svgProps}>
          {defs}
          {/* split cable: red / yellow / black leads ending on the pin coords */}
          <path d="M84 22 C104 26 96 44 62 50 C48 53 38 54 30 55" fill="none" stroke="#d93a2b" strokeWidth="3.4" strokeLinecap="round" />
          <path d="M86 27 C102 34 84 48 60 55" fill="none" stroke="#e8b400" strokeWidth="3.4" strokeLinecap="round" />
          <path d="M86 32 C100 40 98 50 90 55" fill="none" stroke="#16222e" strokeWidth="3.4" strokeLinecap="round" />
          {/* stainless waterproof probe tube */}
          <rect x="6" y="15" width="74" height="21" rx="10" fill={`url(#${uid}-metal)`} stroke="#64798e" strokeWidth="1.6" />
          <rect x="10" y="18" width="66" height="5" rx="2.5" fill="#ffffff" opacity="0.55" />
          {[62, 68].map((x) => (
            <line key={x} x1={x} y1="16" x2={x} y2="35" stroke="#7e97ab" strokeWidth="2" />
          ))}
          <rect x="78" y="17" width="12" height="17" rx="3" fill="#16222e" />
          <text x="38" y="29.5" fill="#33506b" fontSize="8.5" fontWeight="900" fontFamily="monospace" textAnchor="middle">
            DS18B20
          </text>
          {isSimulating && (metrics.tempCelsius ?? (!hasElement ? simulationValues.tempCelsius : undefined)) !== undefined && (
            <g>
              <rect x="24" y="-4" width="52" height="14" rx="4" fill={NAVY_DEEP} stroke={ORANGE} />
              <text x="50" y="6" fill={ORANGE_SOFT} fontSize="8.5" fontFamily="monospace" fontWeight="bold" textAnchor="middle">
                {`${Number(metrics.tempCelsius ?? simulationValues.tempCelsius ?? 0).toFixed(1)} °C`}
              </text>
            </g>
          )}
          {/* Dupont tips on the pins */}
          {([
            [30, '#d93a2b', 'VCC'],
            [60, '#e8b400', 'DATA'],
            [90, '#16222e', 'GND']
          ] as Array<[number, string, string]>).map(([x, color, label]) => (
            <g key={label}>
              <rect x={x - 4.5} y="49" width="9" height="12" rx="1.5" fill={color} stroke="#0a141f" strokeWidth="0.8" />
              <rect x={x - 1.4} y="60" width="2.8" height="5" fill={GOLD} />
              {silk(x, 46, label, 6, 'middle', '#33506b')}
            </g>
          ))}
        </svg>
      );
      break;
    }

    case 'dht11-sensor': {
      // Catalog pins: y=88, x=22 VCC / 45 DATA / 68 GND.
      const pins: Array<[number, string]> = [[22, 'VCC'], [45, 'DATA'], [68, 'GND']];
      art = (
        <svg {...svgProps}>
          {defs}
          {pins.map(([x]) => (
            <rect key={x} x={x - 1.8} y="74" width="3.6" height="14" fill="#c3cedb" stroke="#8fa1b5" strokeWidth="0.6" />
          ))}
          {/* moulded sensor housing (market blue -> Mindivora navy) */}
          <rect x="15" y="7" width="60" height="70" rx="7" fill={`url(#${uid}-pcb-blue)`} stroke="#144a75" strokeWidth="2" />
          <rect x="20" y="12" width="50" height="52" rx="4" fill="#1d5a8a" stroke="#7fb2d9" strokeWidth="1" />
          {Array.from({ length: 6 }).map((_, row) =>
            Array.from({ length: 4 }).map((_, col) => (
              <rect
                key={`${row}-${col}`}
                x={25 + col * 11.5}
                y={16 + row * 8}
                width="7.5"
                height="4.6"
                rx="2.3"
                fill="#050f1a"
                stroke="#2c5a80"
                strokeWidth="0.5"
              />
            ))
          )}
          <rect x="15" y="64" width="60" height="4" fill={ORANGE} opacity="0.9" />
          <text x="45" y="76" fill="#ffffff" fontSize="9.5" fontWeight="900" fontFamily="sans-serif" textAnchor="middle" letterSpacing="1">
            DHT11
          </text>
          {isSimulating && (metrics.tempCelsius ?? (!hasElement ? simulationValues.tempCelsius : undefined)) !== undefined && (
            <g>
              <rect x="2" y="-9" width="86" height="14" rx="4" fill={NAVY_DEEP} stroke={ORANGE} />
              <text x="45" y="1" fill={ORANGE_SOFT} fontSize="8.5" fontFamily="monospace" fontWeight="bold" textAnchor="middle">
                {`${Number(metrics.tempCelsius ?? simulationValues.tempCelsius ?? 0).toFixed(1)} °C · ${Math.round(Number(metrics.humidity ?? props.humidity ?? 55))} %RH`}
              </text>
            </g>
          )}
          {pins.map(([x, label]) => silk(x, 97, label, 6, 'middle', '#33506b'))}
        </svg>
      );
      break;
    }

    case 'pir-sensor': {
      // Catalog pins: y=76, x=28 VCC / 55 OUT / 82 GND.
      const pins: Array<[number, string]> = [[28, 'VCC'], [55, 'OUT'], [82, 'GND']];
      const motion = isSimulating && !isBurnedOut && Boolean(metrics.motion === 'yes' || (!hasElement && props.motionActive));
      // Detection area in front of the dome (upwards): radius follows the
      // board SENS range (3-7 m), the person marker sits at their distance
      // and moves while motion is on. Orange = triggered, sky = idle area.
      const rangeM = Math.min(7, Math.max(3, Number(metrics.detectionRangeM ?? props.detectionRangeM ?? 5)));
      const personM = Math.min(10, Math.max(0, Number(metrics.personDistanceM ?? props.sensorValue ?? 3)));
      const detected = isSimulating && !isBurnedOut && metrics.detected === 'yes';
      const pxPerM = 22;
      const coneR = rangeM * pxPerM;
      const personY = 37 - personM * pxPerM;
      const coneColor = detected ? ORANGE : '#38bdf8';
      art = (
        <svg {...svgProps}>
          {defs}
          {/* detection area cone */}
          <path d={`M55 37 L${55 - coneR * 0.72} ${37 - coneR * 0.7} A${coneR} ${coneR} 0 0 1 ${55 + coneR * 0.72} ${37 - coneR * 0.7} Z`}
            fill={coneColor} opacity={detected ? 0.28 : 0.13} stroke={coneColor} strokeWidth="1.4" strokeDasharray="5 4" />
          <text x={55 + coneR * 0.72} y={37 - coneR * 0.7 - 4} fill={coneColor} fontSize="9" fontWeight="800" fontFamily="monospace" textAnchor="end">
            {rangeM}m
          </text>
          {/* person marker at their distance */}
          <g className={motion ? 'animate-bounce' : undefined} opacity={personM <= rangeM ? 1 : 0.45}>
            <circle cx="55" cy={personY - 8} r="5" fill={detected ? ORANGE : '#e2e8f0'} stroke="#0c2236" strokeWidth="1.2" />
            <path d={`M55 ${personY - 3} L55 ${personY + 7} M47 ${personY + 1} L63 ${personY + 1} M55 ${personY + 7} L48 ${personY + 15} M55 ${personY + 7} L62 ${personY + 15}`}
              stroke={detected ? ORANGE : '#e2e8f0'} strokeWidth="2.6" strokeLinecap="round" fill="none" />
            <text x="66" y={personY + 3} fill={detected ? ORANGE : '#cbd5e1'} fontSize="9" fontWeight="800" fontFamily="monospace">
              {personM}m
            </text>
          </g>
          <rect x="6" y="6" width="98" height="78" rx="6" fill={`url(#${uid}-pcb-green)`} stroke="#0f4d24" strokeWidth="2" />
          {motion && (
            <g fill="none" stroke={ORANGE} strokeWidth="2.2" strokeLinecap="round" className="animate-pulse">
              <path d="M28 12 A34 34 0 0 1 82 12" />
              <path d="M18 20 A46 46 0 0 1 92 20" opacity="0.6" />
            </g>
          )}
          {/* Fresnel dome */}
          <circle cx="55" cy="37" r="27" fill="#22384c" />
          <circle cx="55" cy="37" r="25" fill={`url(#${uid}-dome)`} stroke="#aebfcf" strokeWidth="1.4" />
          {[19, 13, 7].map((r) => (
            <circle key={r} cx="55" cy="37" r={r} fill="none" stroke="#b9c9d6" strokeWidth="1.3" />
          ))}
          {Array.from({ length: 12 }).map((_, i) => {
            const a = (i * Math.PI) / 6;
            return (
              <line
                key={i}
                x1={55 + Math.cos(a) * 7}
                y1={37 + Math.sin(a) * 7}
                x2={55 + Math.cos(a) * 24}
                y2={37 + Math.sin(a) * 24}
                stroke="#c3d2de"
                strokeWidth="1"
              />
            );
          })}
          <ellipse cx="44" cy="25" rx="9" ry="5" fill="#ffffff" opacity="0.75" transform="rotate(-26 44 25)" />
          {/* delay / sensitivity trim pots */}
          {[18, 92].map((cx) => (
            <g key={cx}>
              <circle cx={cx} cy="62" r="8" fill={`url(#${uid}-orange)`} stroke="#b23c00" strokeWidth="1.2" />
              <line x1={cx - 4.5} y1="58" x2={cx + 4.5} y2="66" stroke="#7c2d12" strokeWidth="2" strokeLinecap="round" />
            </g>
          ))}
          {silk(18, 76, `TIME ${Number(metrics.holdSeconds ?? props.holdSeconds ?? 3)}s`, 5, 'middle', SILK_DIM)}
          {silk(92, 76, `SENS ${rangeM}m`, 5, 'middle', SILK_DIM)}
          <text x="55" y="13" fill="#ffffff" fontSize="7.5" fontWeight="900" fontFamily="sans-serif" textAnchor="middle">
            PIR · HC-SR501
          </text>
          <rect x="18" y="70" width="74" height="12" rx="1.5" fill="#0a141f" stroke="#2c4256" />
          {pins.map(([x, label]) => (
            <React.Fragment key={label}>
              {hole(x, 76)}
              {silk(x, 68, label, 6)}
            </React.Fragment>
          ))}
        </svg>
      );
      break;
    }

    case 'potentiometer': {
      // Catalog pins: y=78, x=20 5V / 45 SIG / 70 GND.
      const pins: Array<[number, string]> = [[20, '5V'], [45, 'SIG'], [70, 'GND']];
      const raw = props.sensorValue ?? props.currentValue ?? 512;
      // Knob angle shows the wiper POSITION. It used to follow the wiper
      // voltage, so a pot fed from a sensor DO (0V/5V) looked frozen at
      // one end no matter how the position slider moved.
      const frac = Math.min(1, Math.max(0, raw <= 1 ? raw : raw / 1023));
      const knobAngle = -135 + frac * 270;
      art = (
        <svg {...svgProps}>
          {defs}
          <rect x="9" y="12" width="72" height="70" rx="6" fill={`url(#${uid}-pcb-blue)`} stroke="#144a75" strokeWidth="2" />
          {screw(16, 19, 2.8)}
          {screw(74, 19, 2.8)}
          {/* tick arc */}
          {Array.from({ length: 11 }).map((_, i) => {
            const a = ((-225 + i * 27) * Math.PI) / 180;
            const r1 = 27;
            const r2 = i % 5 === 0 ? 31.5 : 29.5;
            return (
              <line
                key={i}
                x1={45 + Math.cos(a) * r1}
                y1={42 + Math.sin(a) * r1}
                x2={45 + Math.cos(a) * r2}
                y2={42 + Math.sin(a) * r2}
                stroke={i === Math.round(frac * 10) ? ORANGE : SILK_DIM}
                strokeWidth={i % 5 === 0 ? 1.8 : 1.1}
                strokeLinecap="round"
              />
            );
          })}
          {/* knurled knob */}
          <circle cx="45" cy="42" r="22" fill="#0a141f" />
          <circle cx="45" cy="42" r="21" fill="none" stroke="#1d4e79" strokeWidth="3.4" strokeDasharray="2.6 2.2" />
          <circle cx="45" cy="42" r="18.5" fill="#2a6db0" stroke="#1d4e79" strokeWidth="1.4" />
          <circle cx="45" cy="42" r="12" fill="#22639e" stroke="#1d4e79" />
          <g transform={`rotate(${knobAngle} 45 42)`}>
            <line x1="45" y1="42" x2="45" y2="26.5" stroke={ORANGE} strokeWidth="3.4" strokeLinecap="round" />
            <circle cx="45" cy="26.5" r="2.4" fill={ORANGE} />
          </g>
          <circle cx="45" cy="42" r="4" fill={`url(#${uid}-metal)`} stroke="#64798e" />
          {silk(45, 15, (() => { const tot = Number(metrics.totalOhms ?? 0); const totTxt = tot >= 1e6 ? `${tot / 1e6}MΩ` : tot >= 1000 ? `${tot / 1000}kΩ` : tot > 0 ? `${tot}Ω` : `${props.resistanceValue ?? 10}${props.resistanceUnit ?? 'kΩ'}`; return metrics.wiperVoltage !== undefined && isSimulating ? `${totTxt} · ${Math.round(frac * 100)}% · SIG ${Number(metrics.wiperVoltage).toFixed(2)}V` : `${totTxt} POT · ${Math.round(frac * 100)}%`; })(), 6.5)}
          {pins.map(([x, label]) => (
            <React.Fragment key={label}>
              <rect x={x - 1.6} y="66" width="3.2" height="12" fill="#c3cedb" />
              {hole(x, 78)}
              {silk(x, 88, label, 6, 'middle', '#33506b')}
            </React.Fragment>
          ))}
        </svg>
      );
      break;
    }

    case 'led-5mm': {
      // Catalog pins: anode (26.5,80) LONG leg, cathode (53.5,69) SHORT leg — 27px = 3 hole columns, 11px = 1 row.
      const colorProp = String(props.color || 'Red');
      const isLitPhysically = elementState ? elementState.isPowered && !isBurnedOut : Boolean(simulationValues.ledLit);
      const isLit = isSimulating && isLitPhysically;
      const ratio = Math.min(1.4, Math.max(0, elementState?.operatingRatio ?? (isLit ? 1 : 0)));
      const named: Record<string, { fill: string; dark: string }> = {
        red: { fill: '#ef4444', dark: '#8c2b23' },
        green: { fill: '#22c55e', dark: '#1d6b3c' },
        blue: { fill: '#3b82f6', dark: '#274b8f' },
        yellow: { fill: '#eab308', dark: '#8a6d14' },
        white: { fill: '#f8fafc', dark: '#9db9cc' },
        orange: { fill: '#f97316', dark: '#9a4a12' },
        purple: { fill: '#a855f7', dark: '#5e3490' },
        pink: { fill: '#ec4899', dark: '#8f2c5c' }
      };
      const theme = colorProp.startsWith('#')
        ? { fill: colorProp, dark: colorProp }
        : named[colorProp.toLowerCase()] || named.red;
      art = (
        <svg {...svgProps}>
          {defs}
          {/* leads down to the pin coordinates (anode = long leg, left) */}
          <path d="M26.5 52 V80" stroke="#c3cedb" strokeWidth="3" strokeLinecap="round" />
          <path d="M53.5 52 V69" stroke="#aebfcf" strokeWidth="3" strokeLinecap="round" fill="none" />
          <circle cx="26.5" cy="80" r="2.6" fill="#e8eff5" stroke="#8fa1b5" />
          <circle cx="53.5" cy="69" r="2.6" fill="#e8eff5" stroke="#8fa1b5" />
          {silk(26.5, 89, '+ long', 7, 'middle', '#33506b')}
          {silk(62, 72, '− short', 7, 'middle', '#33506b')}
          {/* glow, proportional to operating ratio */}
          {isLit && !isBurnedOut && (
            <>
              <circle cx="40" cy="34" r={17 + ratio * 15} fill={theme.fill} opacity={0.14 + ratio * 0.22} className="animate-pulse" />
              <circle cx="40" cy="34" r={12 + ratio * 8} fill={theme.fill} opacity={0.25 + ratio * 0.35} className="animate-pulse" />
            </>
          )}
          {/* epoxy dome with the flat cathode side on the right */}
          <path
            d="M23 50 V34 A17 17 0 0 1 55 27 V50 Z"
            fill={isBurnedOut ? '#241d1a' : theme.fill}
            opacity={isBurnedOut ? 1 : isLit ? 0.96 : 0.62}
            stroke={isBurnedOut ? '#0d0a09' : theme.dark}
            strokeWidth="1.6"
          />
          <rect x="20" y="49" width="38" height="6" rx="1.6" fill={isBurnedOut ? '#1c1714' : theme.dark} />
          {/* internal reflector cup, post and bond wire */}
          <g stroke={isBurnedOut ? '#4a3f38' : '#ffffff'} strokeWidth="1.5" fill="none" opacity={isLit ? 0.95 : 0.55}>
            <path d="M30 50 V38 L35 34 L40 38 V50" />
            <path d="M50 50 V31" />
            <path d="M40 35 Q46 29 50 31" strokeWidth="1" />
          </g>
          {isLit && !isBurnedOut && <circle cx="40" cy="35" r={3 + ratio * 2.6} fill="#ffffff" opacity={0.55 + ratio * 0.4} />}
          <ellipse cx="31" cy="26" rx="5" ry="9" fill="#ffffff" opacity={isBurnedOut ? 0.05 : 0.4} transform="rotate(-18 31 26)" />
          {isBurnedOut && (
            <g>
              <path d="M28 24 L44 44 M46 26 L32 46 M38 18 L40 34" stroke="#0d0a09" strokeWidth="1.6" fill="none" />
              {[30, 42, 52].map((cx, i) => (
                <circle
                  key={cx}
                  cx={cx}
                  cy={14 - i * 2}
                  r={4.5 + i}
                  fill="#5b5148"
                  opacity="0.55"
                  className="mindivora-smoke"
                  style={{ animationDelay: `${i * 0.55}s` }}
                />
              ))}
              <text x="40" y="8" fill="#c2410c" fontSize="7.5" fontWeight="900" fontFamily="sans-serif" textAnchor="middle">
                BURNED OUT
              </text>
            </g>
          )}
          {isSimulating && elementState && !isBurnedOut && (
            <text x="40" y="9" fill="#33506b" fontSize="7" fontFamily="monospace" fontWeight="bold" textAnchor="middle">
              {`${elementState.voltageDrop.toFixed(1)}V · ${Number(metrics.currentMa ?? elementState.currentAmps * 1000).toFixed(0)}mA`}
            </text>
          )}
        </svg>
      );
      break;
    }

    case 'sg90-servo': {
      // Catalog pins: y=96, x=32 brown GND / 60 red VCC / 88 orange PWM.
      const angle = Math.min(180, Math.max(0, metrics.angle ?? (hasElement || !isSimulating ? (props.angle ?? 90) : (simulationValues.servoAngle ?? props.angle ?? 90))));
      art = (
        <svg {...svgProps}>
          {defs}
          {/* 3-wire lead in the real SG90 colours, ending on the pin coords */}
          <path d="M46 80 C40 88 34 90 32 95" fill="none" stroke="#7c4a21" strokeWidth="3.6" strokeLinecap="round" />
          <path d="M52 82 C54 88 58 91 60 95" fill="none" stroke="#d93a2b" strokeWidth="3.6" strokeLinecap="round" />
          <path d="M58 80 C68 86 82 89 88 95" fill="none" stroke={ORANGE} strokeWidth="3.6" strokeLinecap="round" />
          {([
            [32, '#7c4a21', 'GND'],
            [60, '#d93a2b', 'VCC'],
            [88, ORANGE, 'PWM']
          ] as Array<[number, string, string]>).map(([x, color, label]) => (
            <g key={label}>
              <rect x={x - 4.5} y="90" width="9" height="11" rx="1.5" fill="#16222e" stroke={color} strokeWidth="1.6" />
              {silk(x, 109, label, 6, 'middle', '#33506b')}
            </g>
          ))}
          {/* translucent blue SG90 case with the gears showing through */}
          <rect x="24" y="34" width="72" height="50" rx="5" fill="#2f83c4" opacity="0.94" stroke="#1d5a8a" strokeWidth="2" />
          <circle cx="44" cy="62" r="11" fill="none" stroke="#bcd9ef" strokeWidth="3" strokeDasharray="3 2.4" opacity="0.75" />
          <circle cx="66" cy="70" r="8" fill="none" stroke="#bcd9ef" strokeWidth="2.6" strokeDasharray="2.6 2.2" opacity="0.75" />
          <rect x="24" y="76" width="72" height="4" fill={ORANGE} opacity="0.9" />
          {/* mounting flange */}
          <rect x="9" y="50" width="102" height="13" rx="3" fill="#2f83c4" stroke="#1d5a8a" strokeWidth="1.6" />
          <circle cx="17" cy="56.5" r="3.4" fill="#081726" stroke={SILK_DIM} />
          <circle cx="103" cy="56.5" r="3.4" fill="#081726" stroke={SILK_DIM} />
          {/* output gear case + horn (90° = centred, pointing up) */}
          <circle cx="60" cy="42" r="17" fill="#357fbd" stroke="#1d5a8a" strokeWidth="1.8" />
          <circle cx="60" cy="42" r="17" fill="none" stroke="#7fb2d9" strokeWidth="2.4" strokeDasharray="3 2.6" />
          <g transform={`rotate(${angle - 90} 60 42)`} style={{ transition: 'transform 180ms ease-out' }}>
            <path d="M54 42 L56.5 10 Q60 6 63.5 10 L66 42 Q60 47 54 42 Z" fill="#f4f8fb" stroke="#9db9cc" strokeWidth="1.4" />
            {[16, 24, 32].map((y) => (
              <circle key={y} cx="60" cy={y} r="2" fill="#33506b" />
            ))}
          </g>
          <circle cx="60" cy="42" r="4.6" fill={`url(#${uid}-metal)`} stroke="#64798e" />
          <path d="M57 42 H63 M60 39 V45" stroke="#4a637c" strokeWidth="1.3" />
          <text x="60" y="72" fill="#ffffff" fontSize="9" fontWeight="900" fontFamily="sans-serif" textAnchor="middle">
            {`SG90 · ${Math.round(angle)}°`}
          </text>
        </svg>
      );
      break;
    }

    case 'dc-motor': {
      // Catalog pins: y=96, x=35 (+) / 75 (−).
      const directionSign =
        metrics.direction === 'CCW' || metrics.direction === -1 || metrics.direction === 'reverse' ? -1 : 1;
      const rawSpeed = !isSimulating || isBurnedOut
        ? 0
        : metrics.speedPercent !== undefined
          ? Number(metrics.speedPercent) * directionSign
          : hasElement
            ? (elementState?.isPowered ? (elementState?.operatingRatio ?? 0) * 100 : 0)
            : (simulationValues.motorSpeed ?? 0);
      const speedFrac = Math.min(1, Math.abs(rawSpeed) > 100 ? Math.abs(rawSpeed) / 255 : Math.abs(rawSpeed) / 100);
      const spinning = speedFrac > 0.01;
      art = (
        <svg {...svgProps}>
          {defs}
          {/* terminals down to the pin coordinates */}
          <path d="M42 74 C38 84 36 90 35 95" fill="none" stroke={ORANGE} strokeWidth="3.4" strokeLinecap="round" />
          <path d="M68 74 C72 84 74 90 75 95" fill="none" stroke="#16222e" strokeWidth="3.4" strokeLinecap="round" />
          {silk(35, 107, '+', 9, 'middle', '#c2410c')}
          {silk(75, 107, '−', 9, 'middle', '#33506b')}
          {/* pressed-steel can */}
          <circle cx="55" cy="46" r="35" fill={`url(#${uid}-metal-dark)`} stroke="#4a637c" strokeWidth="2" />
          <circle cx="55" cy="46" r="31" fill={`url(#${uid}-metal)`} />
          {[0, 60, 120, 180, 240, 300].map((deg) => {
            const a = (deg * Math.PI) / 180;
            return (
              <rect
                key={deg}
                x={55 + Math.cos(a) * 25 - 4}
                y={46 + Math.sin(a) * 25 - 1.6}
                width="8"
                height="3.2"
                rx="1.6"
                fill="#7e97ab"
                transform={`rotate(${deg + 90} ${55 + Math.cos(a) * 25} ${46 + Math.sin(a) * 25})`}
              />
            );
          })}
          <circle cx="55" cy="46" r="19" fill="#22384c" stroke="#4a637c" strokeWidth="1.4" />
          {/* fan propeller on the shaft */}
          <g
            className={spinning ? 'mindivora-spin' : undefined}
            style={
              spinning
                ? {
                    animationDuration: `${Math.max(0.12, 0.85 - speedFrac * 0.7)}s`,
                    animationDirection: rawSpeed < 0 ? 'reverse' : 'normal'
                  }
                : undefined
            }
          >
            {[0, 72, 144, 216, 288].map((deg) => (
              <path
                key={deg}
                d="M55 46 C63 38 74 36 79 41 C74 49 63 51 55 46 Z"
                fill={ORANGE}
                opacity="0.92"
                stroke="#b23c00"
                strokeWidth="0.8"
                transform={`rotate(${deg} 55 46)`}
              />
            ))}
          </g>
          <circle cx="55" cy="46" r="6.5" fill={NAVY} stroke={ORANGE} strokeWidth="1.8" />
          <circle cx="55" cy="46" r="2.4" fill="#c3cedb" />
          <text x="55" y="10" fill="#33506b" fontSize="7.5" fontWeight="900" fontFamily="sans-serif" textAnchor="middle">
            {spinning ? (metrics.rpm !== undefined ? `DC MOTOR · ${Math.round(metrics.rpm)} RPM` : `DC MOTOR · ${Math.round(speedFrac * 100)}%`) : 'DC MOTOR'}
          </text>
        </svg>
      );
      break;
    }

    case 'piezo-buzzer': {
      // Catalog pins: y=68, x=28 (+) / 52 (−).
      const isBeeping = isSimulating && !isBurnedOut && (hasElement ? Boolean(elementState?.isPowered) : Boolean(simulationValues.buzzerActive));
      // Vibration + sound rings follow the actual frequency: higher tone
      // shakes faster and rings expand quicker.
      const buzzFreq = Number(metrics.frequencyHz || 2000);
      const buzzDuration = Math.min(0.25, Math.max(0.03, 60 / buzzFreq));
      const ringDuration = Math.min(1.4, Math.max(0.35, 900 / buzzFreq));
      art = (
        <svg {...svgProps}>
          {defs}
          <path d="M26.5 54 V68 M53.5 54 V68" stroke="#c3cedb" strokeWidth="3" strokeLinecap="round" />
          <circle cx="26.5" cy="68" r="2.4" fill="#e8eff5" stroke="#8fa1b5" />
          <circle cx="53.5" cy="68" r="2.4" fill="#e8eff5" stroke="#8fa1b5" />
          {silk(26.5, 77, '+', 8, 'middle', '#c2410c')}
          {silk(53.5, 77, '−', 8, 'middle', '#33506b')}
          {isBeeping &&
            [0, 1].map((i) => (
              <circle
                key={i}
                cx="40"
                cy="32"
                r="30"
                fill="none"
                stroke={ORANGE}
                strokeWidth="2.2"
                className="mindivora-sound-ring"
                style={{ animationDelay: `${i * ringDuration * 0.5}s`, animationDuration: `${ringDuration}s` }}
              />
            ))}
          <g className={isBeeping ? 'mindivora-buzz' : undefined} style={isBeeping ? { animationDuration: `${buzzDuration}s` } : undefined}>
            <circle cx="40" cy="32" r="27" fill="#101d29" stroke="#000" strokeWidth="2" />
            <circle cx="40" cy="32" r="23" fill="#232326" stroke="#3a3a3e" strokeWidth="1.2" />
            <circle cx="40" cy="32" r="23" fill="none" stroke={ORANGE} strokeWidth="1.6" strokeDasharray="4 5" opacity="0.85" />
            <circle cx="40" cy="29" r="6" fill="#050b12" stroke="#3d5468" strokeWidth="1.4" />
            <text x="24" y="22" fill={ORANGE_SOFT} fontSize="12" fontWeight="900" fontFamily="sans-serif">
              +
            </text>
            <text x="40" y="50" fill={SILK} fontSize="7" fontWeight="900" fontFamily="sans-serif" textAnchor="middle">
              {isBeeping && metrics.frequencyHz !== undefined ? `${Math.round(metrics.frequencyHz)} Hz` : 'BUZZER 5V'}
            </text>
          </g>
        </svg>
      );
      break;
    }

    case 'lcd-1602-i2c': {
      // Catalog pins: y=78, x=30 GND / 60 VCC / 90 SDA / 120 SCL.
      const pins: Array<[number, string]> = [[30, 'GND'], [60, 'VCC'], [90, 'SDA'], [120, 'SCL']];
      let l1 = metrics.line1 ?? (!hasElement ? simulationValues.lcdLine1 : undefined);
      let l2 = metrics.line2 ?? (!hasElement ? simulationValues.lcdLine2 : undefined);
      if (!l1 && !hasElement && simulationValues.lcdText) {
        const parts = simulationValues.lcdText.split('\n');
        l1 = parts[0];
        l2 = parts[1] || '';
      }
      const line1 = (l1 !== undefined && l1 !== '' ? l1 : props.line1 || 'STEAM LAB 2026').slice(0, 16);
      const line2 = (l2 !== undefined && l2 !== '' ? l2 : props.line2 || 'Ready...').slice(0, 16);
      const backlight = props.backlight !== false;
      art = (
        <svg {...svgProps}>
          {defs}
          <rect x="5" y="4" width="160" height="84" rx="5" fill={`url(#${uid}-pcb-blue)`} stroke="#144a75" strokeWidth="2" />
          {screw(12, 11, 2.8)}
          {screw(158, 11, 2.8)}
          {/* metal bezel + backlit glass */}
          <rect x="15" y="10" width="140" height="50" rx="3" fill="#101d29" stroke="#3d5468" strokeWidth="1.6" />
          <rect
            x="21"
            y="16"
            width="128"
            height="38"
            rx="2"
            fill={backlight ? `url(#${uid}-screen)` : '#5f7163'}
            opacity={isSimulating ? 1 : 0.88}
          />
          {Array.from({ length: 15 }).map((_, i) => (
            <line key={i} x1={29 + i * 8} y1="17" x2={29 + i * 8} y2="53" stroke="#ffffff" strokeWidth="0.5" opacity="0.07" />
          ))}
          <text x="26" y="33" fill="#eaf6ff" fontSize="11" fontFamily="monospace" fontWeight="bold" letterSpacing="1.6">
            {line1}
          </text>
          <text x="26" y="49" fill="#bcd9ef" fontSize="11" fontFamily="monospace" letterSpacing="1.6">
            {line2}
          </text>
          {isSimulating && (
            <rect x={26 + line2.length * 8.1} y="41" width="6.5" height="10" fill={ORANGE} opacity="0.85" className="animate-pulse" />
          )}
          {/* I2C backpack hint + contrast pot */}
          <rect x="132" y="62" width="26" height="9" rx="1.5" fill="#101d29" />
          {silk(145, 69, 'PCF8574', 5, 'middle', SILK_DIM)}
          <circle cx="152" cy="66" r="0" fill="none" />
          {silk(85, 69, 'LCD 1602 · I2C', 6, 'middle', SILK_DIM)}
          <rect x="18" y="72" width="118" height="12" rx="1.5" fill="#0a141f" stroke="#2c4256" />
          {pins.map(([x, label]) => (
            <React.Fragment key={label}>
              {hole(x, 78)}
              {silk(x, 70, label, 6)}
            </React.Fragment>
          ))}
        </svg>
      );
      break;
    }

    case 'relay-module': {
      // Catalog pins: y=78, x=25 VCC / 55 GND / 85 IN.
      const pins: Array<[number, string]> = [[25, 'VCC'], [55, 'GND'], [85, 'IN']];
      const isOn = isSimulating && !isBurnedOut && (metrics.state !== undefined ? String(metrics.state).startsWith('ON') || metrics.state === true || metrics.state === 1 : hasElement ? Boolean(elementState?.isPowered) : Boolean(simulationValues.relayActive));
      art = (
        <svg {...svgProps}>
          {defs}
          <rect x="5" y="5" width="100" height="80" rx="6" fill={`url(#${uid}-pcb-blue)`} stroke="#144a75" strokeWidth="2" />
          {screw(12, 12, 2.8)}
          {screw(12, 78, 2.8)}
          {/* blue relay can, as sold on the common 5V module */}
          <rect x="14" y="12" width="44" height="52" rx="3" fill="#2f6fb4" stroke="#1d4e79" strokeWidth="1.6" />
          <rect x="14" y="12" width="44" height="10" rx="3" fill="#1d4e79" opacity="0.65" />
          <text x="36" y="20.5" fill="#ffffff" fontSize="7.5" fontWeight="900" fontFamily="sans-serif" textAnchor="middle">
            RELAY
          </text>
          <text x="36" y="33" fill={SILK} fontSize="7" fontFamily="monospace" fontWeight="bold" textAnchor="middle">
            5VDC
          </text>
          <text x="36" y="42" fill={SILK_DIM} fontSize="5.5" fontFamily="monospace" textAnchor="middle">
            10A 250VAC
          </text>
          {/* contact diagram: switch closes when energised */}
          <g stroke={SILK_DIM} strokeWidth="1.4">
            <line x1="24" y1="56" x2="36" y2="56" />
            <line x1="44" y1="50" x2="50" y2="50" />
            <line x1="44" y1="60" x2="50" y2="60" />
          </g>
          <line x1="36" y1="56" x2="44" y2={isOn ? 50 : 60} stroke={ORANGE} strokeWidth="2.2" strokeLinecap="round" />
          <circle cx="24" cy="56" r="2" fill={SILK} />
          {/* optocoupler + status LED */}
          <rect x="62" y="26" width="16" height="22" rx="2" fill="#101d29" stroke="#33475c" />
          {silk(70, 40, '817', 6, 'middle', '#9db9cc')}
          <circle cx="70" cy="17" r="4" fill={isOn ? '#ef4444' : '#5b1a1a'} className={isOn ? 'animate-pulse' : ''} />
          {isOn && <circle cx="70" cy="17" r="8" fill="#ef4444" opacity="0.3" />}
          {silk(70, 58, isOn ? 'ON' : 'OFF', 6.5, 'middle', isOn ? ORANGE_SOFT : SILK_DIM)}
          {/* screw terminal block */}
          <rect x="82" y="12" width="20" height="52" rx="2.5" fill="#123524" stroke="#0a2417" strokeWidth="1.4" />
          {([
            [22, 'NO'],
            [38, 'COM'],
            [54, 'NC']
          ] as Array<[number, string]>).map(([y, label]) => (
            <g key={label}>
              <rect x="84" y={y - 7} width="16" height="14" rx="1.5" fill="#1a4a33" stroke="#0a2417" />
              {screw(92, y, 3.6)}
              {silk(79, y + 2, label, 5.5, 'end', SILK_DIM)}
            </g>
          ))}
          <rect x="15" y="72" width="80" height="12" rx="1.5" fill="#0a141f" stroke="#2c4256" />
          {pins.map(([x, label]) => (
            <React.Fragment key={label}>
              {hole(x, 78)}
              {silk(x, 70, label, 6)}
            </React.Fragment>
          ))}
        </svg>
      );
      break;
    }

    case 'resistor':
    case 'resistor-220':
    case 'resistor-10k': {
      // Catalog pins: (10,22) and (90,22). Real band codes:
      // 220Ω = red-red-brown-gold, 10kΩ = brown-black-orange-gold.
      const is10k = component.defId === 'resistor-10k';
      const ohms = resistanceOhmsFromProps(props, is10k ? 10000 : 220);
      const bands = resistorBands(ohms).colors;
      art = (
        <svg {...svgProps}>
          {defs}
          <clipPath id={`${uid}-resbody`}>
            <path d="M30 13 Q26 22 30 31 L70 31 Q74 22 70 13 Z" />
          </clipPath>
          {/* axial leads to the pin coordinates */}
          <path d="M9.5 22 H32 M68 22 H90.5" stroke="#b8c6d4" strokeWidth="2.6" strokeLinecap="round" />
          <circle cx="9.5" cy="22" r="2.4" fill="#e8eff5" stroke="#8fa1b5" />
          <circle cx="90.5" cy="22" r="2.4" fill="#e8eff5" stroke="#8fa1b5" />
          {/* tan ceramic body with bulged ends */}
          <path
            d="M30 13 Q26 22 30 31 L70 31 Q74 22 70 13 Z"
            fill={isBurnedOut ? '#3a2c20' : '#dcb57e'}
            stroke={isBurnedOut ? '#17100a' : '#b98d4f'}
            strokeWidth="1.4"
          />
          <g clipPath={`url(#${uid}-resbody)`}>
            <rect x="30" y="13" width="40" height="6" fill="#ffffff" opacity="0.35" />
            {bands.map((color, i) => (
              <rect key={i} x={37 + i * 8 + (i === 3 ? 3 : 0)} y="12" width="4.6" height="20" fill={isBurnedOut ? '#241a10' : color} />
            ))}
            {isBurnedOut && <ellipse cx="50" cy="22" rx="13" ry="8" fill="#120c07" opacity="0.8" />}
          </g>
          <text x="50" y="42" fill="#33506b" fontSize="8" fontWeight="900" fontFamily="monospace" textAnchor="middle">
            {formatResistance(ohms)}
          </text>
        </svg>
      );
      break;
    }

    case 'push-button': {
      // Catalog pins: (15,25) 1A, (65,25) 1B, (15,55) 2A, (65,55) 2B.
      const pressed = metrics.pressed !== undefined ? metrics.pressed === 'yes' || metrics.pressed === true : Boolean(props.isPressed) || Number(props.sensorValue ?? 0) >= 50;
      const legs: Array<[number, number]> = [[17.5, 23.5], [62.5, 23.5], [17.5, 56.5], [62.5, 56.5]];
      art = (
        <svg {...svgProps}>
          {defs}
          {/* bent metal legs out to the pin coordinates */}
          {legs.map(([x, y]) => (
            <g key={`${x}-${y}`}>
              <path
                d={`M${x < 40 ? 26 : 54} ${y} H${x}`}
                stroke="#b8c6d4"
                strokeWidth="3.4"
                strokeLinecap="round"
              />
              <circle cx={x} cy={y} r="3" fill="#e8eff5" stroke="#8fa1b5" />
            </g>
          ))}
          {/* 6x6 tactile switch body with metal top plate */}
          <rect x="24" y="20" width="32" height="40" rx="3" fill="#1c1c1e" stroke="#000" strokeWidth="1.6" />
          <rect x="27" y="23" width="26" height="34" rx="2" fill={`url(#${uid}-metal)`} stroke="#8fa1b5" />
          {[[30, 26], [50, 26], [30, 54], [50, 54]].map(([x, y]) => (
            <circle key={`${x}-${y}`} cx={x} cy={y} r="1.8" fill="#7e97ab" />
          ))}
          <circle cx="40" cy="40" r="13" fill="#2c2c2e" />
          <circle
            cx="40"
            cy="40"
            r={pressed ? 9 : 10.5}
            fill={pressed ? '#c2410c' : `url(#${uid}-orange)`}
            stroke="#9a3400"
            strokeWidth="1.4"
            style={{ transition: 'r 90ms ease-out' }}
          />
          <ellipse cx="36" cy="35" rx="4" ry="2.6" fill="#ffffff" opacity={pressed ? 0.15 : 0.45} transform="rotate(-24 36 35)" />
          {pressed && <circle cx="40" cy="40" r="16" fill="none" stroke={ORANGE} strokeWidth="1.8" className="animate-pulse" />}
          {silk(17.5, 16, '1A', 6, 'middle', '#33506b')}
          {silk(62.5, 16, '1B', 6, 'middle', '#33506b')}
          {silk(17.5, 68, '2A', 6, 'middle', '#33506b')}
          {silk(62.5, 68, '2B', 6, 'middle', '#33506b')}
        </svg>
      );
      break;
    }

    case 'breadboard-half':
    case 'breadboard-full': {
      // Drawn from the same spec that generates the catalog pins, so every
      // drawn hole is a usable tie point at exactly that coordinate.
      const spec = BREADBOARD_SPECS[component.defId];
      const cols = Array.from({ length: spec.columns }, (_, i) => i + 1);
      const holeRect = (x: number, y: number, key: string) => (
        <rect key={key} x={x - 2.1} y={y - 2.1} width="4.2" height="4.2" rx="1" fill="#2e3238" />
      );
      const railLine = (y: number, color: string, key: string) => (
        <g key={key}>
          <line x1={railColX(spec, 1) - 8} y1={y} x2={railColX(spec, spec.railSplitAfter) + 8} y2={y} stroke={color} strokeWidth="1.8" />
          {spec.railSplitShift > 0 && (
            <line x1={railColX(spec, spec.railSplitAfter + 1) - 8} y1={y} x2={railColX(spec, spec.railHoles) + 8} y2={y} stroke={color} strokeWidth="1.8" />
          )}
        </g>
      );
      const sign = (y: number, ch: string, color: string) => (
        <>
          <text x="14" y={y + 3.5} fill={color} fontSize="11" fontWeight="900" fontFamily="sans-serif">{ch}</text>
          <text x={spec.width - 22} y={y + 3.5} fill={color} fontSize="11" fontWeight="900" fontFamily="sans-serif">{ch}</text>
        </>
      );
      art = (
        <svg {...svgProps}>
          {defs}
          <rect x="4" y="4" width={spec.width - 8} height={spec.height - 8} rx="8" fill="#f7f5ef" stroke="#c9c4b8" strokeWidth="2" />
          {/* rail colour lines run beside each +/− strip, broken at the split */}
          {railLine(spec.railY.topPos - 7.5, '#d93a2b', 'ltp')}
          {railLine(spec.railY.topNeg + 7.5, '#2a6db0', 'ltn')}
          {railLine(spec.railY.botNeg - 7.5, '#2a6db0', 'lbn')}
          {railLine(spec.railY.botPos + 7.5, '#d93a2b', 'lbp')}
          {sign(spec.railY.topPos, '+', '#d93a2b')}
          {sign(spec.railY.topNeg, '−', '#2a6db0')}
          {sign(spec.railY.botNeg, '−', '#2a6db0')}
          {sign(spec.railY.botPos, '+', '#d93a2b')}
          {Array.from({length: spec.railHoles},(_,i)=>i+1).map((c) => holeRect(railColX(spec, c), spec.railY.topPos, `tp${c}`))}
          {Array.from({length: spec.railHoles},(_,i)=>i+1).map((c) => holeRect(railColX(spec, c), spec.railY.topNeg, `tn${c}`))}
          {Array.from({length: spec.railHoles},(_,i)=>i+1).map((c) => holeRect(railColX(spec, c), spec.railY.botNeg, `bn${c}`))}
          {Array.from({length: spec.railHoles},(_,i)=>i+1).map((c) => holeRect(railColX(spec, c), spec.railY.botPos, `bp${c}`))}
          {/* terminal strips a–e / f–j with the centre channel */}
          {Object.entries(spec.rows).map(([letter, y]) => (
            <g key={letter}>
              <text x="18" y={y + 2.6} fill="#8a8578" fontSize="7.5" fontFamily="monospace" fontWeight="bold">{letter}</text>
              <text x={spec.width - 26} y={y + 2.6} fill="#8a8578" fontSize="7.5" fontFamily="monospace" fontWeight="bold">{letter}</text>
              {cols.map((c) => holeRect(colX(spec, c), y, `${letter}${c}`))}
            </g>
          ))}
          <rect x="14" y="104.5" width={spec.width - 28} height="8" rx="2.5" fill="#e3ded2" stroke="#cfc9ba" strokeWidth="0.7" />
          {cols.filter((c) => c === 1 || c % 5 === 0).map((c) => (
            <text key={`n${c}`} x={colX(spec, c)} y="48" fill="#8a8578" fontSize="6" fontFamily="monospace" textAnchor="middle">{c}</text>
          ))}
          {cols.filter((c) => c === 1 || c % 5 === 0).map((c) => (
            <text key={`nb${c}`} x={colX(spec, c)} y="172" fill="#8a8578" fontSize="6" fontFamily="monospace" textAnchor="middle">{c}</text>
          ))}
          <text x={spec.width / 2} y="110" fill={ORANGE} fontSize="6.5" fontWeight="900" fontFamily="monospace" letterSpacing="2" textAnchor="middle">
            STEAMIVORA · {component.defId === 'breadboard-full' ? 'MB-102 FULL · 830' : 'MB-102 · 400'}
          </text>
        </svg>
      );
      break;
    }

    case 'battery-9v': {
      // Catalog pins: + (35,22), − (65,22) — the real 9V snap terminals.
      art = (
        <svg {...svgProps}>
          {defs}
          {/* terminals: small hex positive, larger round negative socket */}
          <polygon
            points="35,11 41.5,15 41.5,23 35,27 28.5,23 28.5,15"
            fill={`url(#${uid}-metal)`}
            stroke="#64798e"
            strokeWidth="1.3"
          />
          <circle cx="35" cy="19" r="2.6" fill="#8fa1b5" />
          <circle cx="65" cy="19" r="8.5" fill={`url(#${uid}-metal)`} stroke="#64798e" strokeWidth="1.3" />
          <circle cx="65" cy="19" r="4.6" fill="#3a4754" />
          {/* black can with the copper/gold top band of a real 9V block */}
          <rect x="15" y="26" width="70" height="88" rx="7" fill="#17181a" stroke="#000" strokeWidth="2" />
          <rect x="15" y="26" width="70" height="24" rx="7" fill="#c77b2d" />
          <rect x="15" y="44" width="70" height="6" fill="#a8641f" />
          <rect x="19" y="30" width="7" height="80" rx="3.5" fill="#ffffff" opacity="0.14" />
          <text x="35" y="42" fill="#17181a" fontSize="13" fontWeight="900" fontFamily="sans-serif" textAnchor="middle">+</text>
          <text x="65" y="42" fill="#17181a" fontSize="13" fontWeight="900" fontFamily="sans-serif" textAnchor="middle">−</text>
          <text x="50" y="82" fill="#ffffff" fontSize="24" fontWeight="900" fontFamily="sans-serif" textAnchor="middle">
            9V
          </text>
          <text x="50" y="96" fill="#c9ced4" fontSize="7.5" fontFamily="monospace" letterSpacing="2.4" textAnchor="middle">
            ALKALINE
          </text>
          <text x="50" y="108" fill={ORANGE} fontSize="7" fontWeight="900" fontFamily="monospace" letterSpacing="1.6" textAnchor="middle">
            STEAMIVORA
          </text>
        </svg>
      );
      break;
    }

    case 'regulator-5v': {
      // Catalog pins: y=68, x=20 IN / 40 GND / 60 OUT (TO-220, formed leads).
      const pins: Array<[number, string]> = [[20, 'IN'], [40, 'GND'], [60, 'OUT']];
      art = (
        <svg {...svgProps}>
          {defs}
          {pins.map(([x], i) => (
            <path
              key={x}
              d={`M${28 + i * 12} 52 V60 Q${28 + i * 12} 65 ${x} 65 V68`}
              fill="none"
              stroke="#b8c6d4"
              strokeWidth="3.2"
              strokeLinecap="round"
            />
          ))}
          {/* TO-220 metal tab with mounting hole */}
          <rect x="25" y="5" width="30" height="22" rx="2.5" fill={`url(#${uid}-metal)`} stroke="#64798e" strokeWidth="1.4" />
          <circle cx="40" cy="14" r="4.4" fill="#eef3f7" stroke="#64798e" strokeWidth="1.2" />
          {/* epoxy body */}
          <rect x="19" y="24" width="42" height="30" rx="2.5" fill="#1c1c1e" stroke="#000" strokeWidth="1.6" />
          <rect x="19" y="24" width="42" height="5" fill="#2e2e30" />
          <text x="40" y="40" fill="#e8eff5" fontSize="9" fontWeight="900" fontFamily="monospace" textAnchor="middle">
            LM7805
          </text>
          <text x="40" y="50" fill={ORANGE_SOFT} fontSize="6.5" fontFamily="monospace" fontWeight="bold" textAnchor="middle">
            +5V · 1.5A
          </text>
          {pins.map(([x, label]) => silk(x, 77, label, 6.5, 'middle', '#33506b'))}
        </svg>
      );
      break;
    }

    case 'regulator-3v3': {
      // AMS1117-3.3 module: blue PCB, SOT-223 chip, two caps, IN/GND/OUT header.
      const pins: Array<[number, string]> = [[22, 'IN'], [45, 'GND'], [68, 'OUT']];
      art = (
        <svg {...svgProps}>
          {defs}
          <rect x="8" y="8" width="74" height="44" rx="4" fill={`url(#${uid}-pcb-blue)`} stroke="#144a75" strokeWidth="2" />
          <rect x="34" y="14" width="22" height="18" rx="2" fill="#1c1c1e" stroke="#000" strokeWidth="1.4" />
          <rect x="38" y="10" width="14" height="5" fill={`url(#${uid}-metal)`} stroke="#64798e" />
          <text x="45" y="26" fill="#e8eff5" fontSize="6" fontWeight="900" fontFamily="monospace" textAnchor="middle">AMS1117</text>
          <text x="45" y="39" fill={ORANGE_SOFT} fontSize="6.5" fontFamily="monospace" fontWeight="bold" textAnchor="middle">3.3V</text>
          <rect x="14" y="16" width="10" height="14" rx="2" fill="#7c4a21" stroke="#5b3413" />
          <rect x="66" y="16" width="10" height="14" rx="2" fill="#7c4a21" stroke="#5b3413" />
          <circle cx="15" cy="45" r="2.6" fill={elementState?.isPowered ? '#34d399' : '#14532d'} />
          {pins.map(([x, label]) => (
            <React.Fragment key={label}>
              <rect x={x - 3} y="50" width="6" height="8" fill="#111827" />
              {hole(x, 58)}
              {silk(x, 48, label, 6)}
            </React.Fragment>
          ))}
        </svg>
      );
      break;
    }

    case 'usb-power-5v': {
      // Catalog pins: y=44, x=25 +5V / 65 GND.
      const pins: Array<[number, string]> = [[25, '+5V'], [65, 'GND']];
      art = (
        <svg {...svgProps}>
          {defs}
          <rect x="7" y="7" width="76" height="46" rx="5" fill={`url(#${uid}-pcb-blue)`} stroke="#144a75" strokeWidth="2" />
          {/* USB-A female socket with tongue and gold contacts */}
          <rect x="27" y="11" width="38" height="24" rx="2.5" fill={`url(#${uid}-metal)`} stroke="#64798e" strokeWidth="1.5" />
          <rect x="31" y="15" width="30" height="16" rx="1.5" fill="#22384c" />
          <rect x="33" y="23" width="26" height="6" fill="#2a6db0" />
          {[37, 44, 51].map((x) => (
            <rect key={x} x={x} y="24" width="3.4" height="4" fill={GOLD} />
          ))}
          <circle cx="15" cy="17" r="3" fill={elementState?.isPowered || isSimulating ? '#34d399' : '#14532d'} className={isSimulating ? 'animate-pulse' : ''} />
          {silk(74, 20, 'USB', 6.5, 'end')}
          {silk(74, 29, '5V⎓2A', 6, 'end', ORANGE_SOFT)}
          <rect x="14" y="38" width="62" height="12" rx="1.5" fill="#0a141f" stroke="#2c4256" />
          {pins.map(([x, label]) => (
            <React.Fragment key={label}>
              {hole(x, 44)}
              {silk(x, 36, label, 6)}
            </React.Fragment>
          ))}
        </svg>
      );
      break;
    }

    case 'avometer-dmm': {
      // Catalog pins: y=165, x=45 V/Ω / 75 COM / 105 10A.
      const mode = (props.mode as 'voltmeter' | 'ammeter' | 'ohmmeter') || 'voltmeter';
      const readout =
        avometerReadout?.displayString ||
        (mode === 'voltmeter' ? '0.00 V' : mode === 'ammeter' ? '0.00 A' : 'O.L MΩ');
      const dialAngles: Record<string, number> = { voltmeter: -45, ammeter: 0, ohmmeter: 45 };
      const angle = dialAngles[mode] ?? -45;
      const jacks: Array<[number, string, string]> = [
        [45, 'V Ω', '#d93a2b'],
        [75, 'COM', '#3a4754'],
        [105, '10A', '#d93a2b']
      ];
      art = (
        <svg {...svgProps}>
          {defs}
          {/* amber/yellow rubber holster like a real handheld DMM */}
          <rect x="5" y="5" width="140" height="180" rx="16" fill="#f2a007" stroke="#c47e04" strokeWidth="3" />
          {[40, 70, 100, 130].map((y) => (
            <React.Fragment key={y}>
              <rect x="5" y={y} width="7" height="16" rx="3" fill="#d98e06" />
              <rect x="138" y={y} width="7" height="16" rx="3" fill="#d98e06" />
            </React.Fragment>
          ))}
          <rect x="14" y="13" width="122" height="164" rx="12" fill="#1c2733" stroke="#0d151d" strokeWidth="2" />
          <text x="75" y="26" fill={ORANGE_SOFT} fontSize="8.5" fontWeight="900" fontFamily="sans-serif" textAnchor="middle" letterSpacing="1.2">
            STEAMIVORA DMM-87
          </text>
          {/* LCD */}
          <rect x="22" y="31" width="106" height="40" rx="5" fill="#0d151d" stroke="#33475c" strokeWidth="1.5" />
          <rect x="26" y="35" width="98" height="32" rx="3" fill={isSimulating ? '#cfe3b8' : '#a9bfa0'} />
          <text x="30" y="45" fill="#3d5231" fontSize="7" fontWeight="bold" fontFamily="monospace">
            {`AUTO ${mode === 'voltmeter' ? 'DC V' : mode === 'ammeter' ? 'DC mA' : 'RES Ω'}`}
            {avometerReadout?.isReversedPolarity ? '  −REV' : ''}
          </text>
          <text
            x="120"
            y="63"
            fill={avometerReadout?.isOverload ? '#b91c1c' : '#1d2b17'}
            fontSize="15"
            fontWeight="900"
            fontFamily="monospace"
            textAnchor="end"
            letterSpacing="0.5"
          >
            {readout}
          </text>
          {isSimulating && <circle cx="31" cy="60" r="2.6" fill="#3d7a1e" className="animate-pulse" />}
          {/* soft buttons */}
          {['HOLD', 'REL', 'RANGE'].map((label, i) => (
            <g key={label}>
              <rect x={28 + i * 34} y="77" width="30" height="11" rx="5.5" fill="#2c3e50" stroke="#42586e" />
              <text x={43 + i * 34} y="85" fill="#c7d6e2" fontSize="6" fontWeight="bold" fontFamily="sans-serif" textAnchor="middle">
                {label}
              </text>
            </g>
          ))}
          {/* rotary selector — labels stay clickable (existing behaviour) */}
          <circle cx="75" cy="118" r="27" fill="#141f2a" stroke="#42586e" strokeWidth="1.5" />
          {(
            [
              ['voltmeter', 'V~', 48, 104, '#7dd3fc'],
              ['ammeter', 'mA', 75, 92, '#fbbf24'],
              ['ohmmeter', 'Ω', 102, 104, '#86efac']
            ] as Array<['voltmeter' | 'ammeter' | 'ohmmeter', string, number, number, string]>
          ).map(([m, label, x, y, color]) => (
            <text
              key={m}
              x={x}
              y={y}
              fill={mode === m ? color : '#8fa5b8'}
              fontSize="9"
              fontWeight="900"
              fontFamily="sans-serif"
              textAnchor="middle"
              className="cursor-pointer"
              onClick={(e) => {
                e.stopPropagation();
                onAvometerModeChange?.(m);
              }}
            >
              {label}
            </text>
          ))}
          <circle cx="75" cy="118" r="19" fill="#2c3e50" stroke="#5b7a94" strokeWidth="2" />
          {Array.from({ length: 16 }).map((_, i) => {
            const a = (i * Math.PI) / 8;
            return (
              <line
                key={i}
                x1={75 + Math.cos(a) * 16.5}
                y1={118 + Math.sin(a) * 16.5}
                x2={75 + Math.cos(a) * 19}
                y2={118 + Math.sin(a) * 19}
                stroke="#141f2a"
                strokeWidth="1.6"
              />
            );
          })}
          <g transform={`rotate(${angle} 75 118)`} style={{ transition: 'transform 200ms ease-out' }}>
            <line x1="75" y1="118" x2="75" y2="101" stroke={ORANGE} strokeWidth="3.6" strokeLinecap="round" />
          </g>
          <circle cx="75" cy="118" r="5" fill="#141f2a" stroke="#5b7a94" />
          {/* probe jacks exactly on the catalog pin coordinates */}
          {jacks.map(([x, label, color]) => (
            <g key={label}>
              <circle cx={x} cy="165" r="9.5" fill="#0d151d" stroke={color} strokeWidth="3" />
              <circle cx={x} cy="165" r="4" fill="#000" stroke="#42586e" />
              <text x={x} y="151" fill={label === 'COM' ? '#c7d6e2' : '#fca5a5'} fontSize="7" fontWeight="900" fontFamily="sans-serif" textAnchor="middle">
                {label}
              </text>
            </g>
          ))}
        </svg>
      );
      break;
    }

    case 'joystick-module': {
      const jx = Number(props.sensorValue ?? 512);
      const jy = Number(props.joyY ?? 512);
      const dx = ((jx - 512) / 512) * 13;
      const dy = ((512 - jy) / 512) * 13;
      const pressed = Boolean(props.joyPressed);
      const pinXs: Array<[number, string]> = [[20, 'GND'], [38, '+5V'], [56, 'VRx'], [74, 'VRy'], [92, 'SW']];
      art = (
        <svg {...svgProps}>
          {defs}
          <rect x="6" y="8" width="98" height="84" rx="5" fill="#151a20" stroke="#000" strokeWidth="1.5" />
          <rect x="14" y="16" width="34" height="34" rx="3" fill="#2a3138" stroke="#454f59" />
          <rect x="62" y="16" width="34" height="34" rx="3" fill="#2a3138" stroke="#454f59" />
          {silk(55, 15, 'JOYSTICK', 6.5)}
          <circle cx="55" cy="52" r="27" fill="#0b0e12" stroke="#3a434d" strokeWidth="2" />
          <circle cx="55" cy="52" r="20" fill="none" stroke="#232a31" strokeWidth="5" />
          <line x1="55" y1="52" x2={55 + dx} y2={52 + dy} stroke="#8fa1b5" strokeWidth="7" strokeLinecap="round" />
          <circle cx={55 + dx} cy={52 + dy} r={pressed ? 13 : 15} fill="#1d232a" stroke={pressed ? ORANGE : '#4a5561'} strokeWidth="2.4" />
          <circle cx={55 + dx} cy={52 + dy} r="8.5" fill="none" stroke="#39434d" strokeWidth="2.4" />
          <circle cx={50 + dx} cy={46 + dy} r="3" fill="#fff" opacity="0.22" />
          {pinXs.map(([x, label]) => (
            <g key={label}>
              <rect x={x - 3.4} y="88" width="6.8" height="13" fill="#0d1116" stroke="#39434d" strokeWidth="0.7" />
              <line x1={x} y1="92" x2={x} y2="101" stroke={GOLD} strokeWidth="2.2" />
              {hole(x, 100, 2)}
              {silk(x, 86, label, 5.6)}
            </g>
          ))}
          {silk(55, 109, `X ${Math.round(jx)} · Y ${Math.round(jy)}${pressed ? ' · SW' : ''}`, 6, 'middle', '#33506b')}
        </svg>
      );
      break;
    }

    case 'on-off-switch': {
      const on = Boolean(props.switchOn);
      art = (
        <svg {...svgProps}>
          {defs}
          <path d="M12 30 H26 M64 30 H78" stroke="#b8c6d4" strokeWidth="3" strokeLinecap="round" />
          {hole(12, 30, 2.2)}{hole(78, 30, 2.2)}
          <rect x="24" y="14" width="42" height="32" rx="4" fill="#171c22" stroke="#000" strokeWidth="1.5" />
          <rect x="29" y="21" width="32" height="18" rx="3" fill="#05080b" stroke="#39434d" />
          <rect x={on ? 44 : 30} y="19" width="16" height="22" rx="3" fill={on ? ORANGE : '#39434d'} stroke="#0b0e12" strokeWidth="1.2" />
          {[0, 1, 2].map(i => <line key={i} x1={(on ? 48 : 34) + i * 4} y1="23" x2={(on ? 48 : 34) + i * 4} y2="37" stroke="#0b0e12" strokeWidth="1.6" opacity="0.55" />)}
          {silk(33, 11, 'OFF', 6.5, 'middle', on ? '#7d8b99' : '#c2410c')}
          {silk(57, 11, 'ON', 6.5, 'middle', on ? '#15803d' : '#7d8b99')}
          {silk(45, 56, on ? 'ON — CONNECTED' : 'OFF — CUT', 6.5, 'middle', '#33506b')}
        </svg>
      );
      break;
    }

    case 'water-level-sensor': {
      const level = Math.min(100, Math.max(0, Number(props.sensorValue ?? 40)));
      const waterH = (level / 100) * 62;
      art = (
        <svg {...svgProps}>
          {defs}
          <path d="M28 8 H62 V92 H28 Z" fill={`url(#${uid}-pcb-blue)`} stroke="#123c63" strokeWidth="1.4" />
          {Array.from({ length: 7 }, (_, i) => (
            <g key={i} stroke="#d9a441" strokeWidth="2.6">
              <line x1="33" y1={16 + i * 9} x2="51" y2={16 + i * 9} />
              <line x1="39" y1={20.5 + i * 9} x2="57" y2={20.5 + i * 9} />
            </g>
          ))}
          <rect x="28" y={92 - waterH} width="34" height={waterH} fill="#38bdf8" opacity="0.5" />
          <path d={`M28 ${92 - waterH} q4 -3 8 0 t9 0 t9 0 t8 0`} fill="none" stroke="#7dd3fc" strokeWidth="2" opacity={level > 0 ? 0.95 : 0} />
          <rect x="18" y="92" width="64" height="12" rx="2" fill="#101820" stroke="#39434d" />
          {([[24, '+'], [42, '−'], [60, 'S'], [78, 'DO']] as Array<[number, string]>).map(([x, label]) => (
            <g key={label}><line x1={x} y1="96" x2={x} y2="111" stroke={GOLD} strokeWidth="2.2" />{hole(x, 110, 2)}{silk(x, 90, label, 5.6)}</g>
          ))}
          {silk(45, 119, `WATER ${Math.round(level)}%`, 6.5, 'middle', '#33506b')}
        </svg>
      );
      break;
    }

    case 'color-sensor-tcs3200': {
      const r = Number(metrics.red ?? props.sensorValue ?? 200);
      const g = Number(metrics.green ?? props.colorG ?? 60);
      const b = Number(metrics.blue ?? props.colorB ?? 40);
      const ledOn = metrics.ledOn === 'yes';
      const pinXs: Array<[number, string]> = [[18, 'VCC'], [34, 'GND'], [50, 'S0'], [66, 'S1'], [82, 'S2'], [98, 'S3']];
      art = (
        <svg {...svgProps}>
          {defs}
          <rect x="8" y="8" width="96" height="84" rx="5" fill="#14532d" stroke="#052e16" strokeWidth="1.5" />
          {silk(52, 17, 'TCS3200', 7)}
          {[[26, 30], [78, 30], [26, 66], [78, 66]].map(([x, y], i) => (
            <g key={i}>
              {ledOn && <circle cx={x} cy={y} r="11" fill="#fef9c3" opacity="0.55" className="animate-pulse" />}
              <rect x={x - 5} y={y - 4} width="10" height="8" rx="2" fill={ledOn ? '#fefce8' : '#d6d3c4'} stroke="#78716c" />
            </g>
          ))}
          <rect x="40" y="34" width="24" height="28" rx="2" fill="#111827" stroke="#374151" strokeWidth="1.4" />
          <circle cx="52" cy="48" r="8" fill={`rgb(${r},${g},${b})`} stroke="#e5e7eb" strokeWidth="1.4" />
          <circle cx="49" cy="45" r="2.4" fill="#fff" opacity="0.75" />
          {pinXs.map(([x, label]) => (
            <g key={label}><line x1={x} y1="90" x2={x} y2="101" stroke={GOLD} strokeWidth="2.2" />{hole(x, 100, 2)}{silk(x, 88, label, 5.4)}</g>
          ))}
          <line x1="102" y1="34" x2="111" y2="34" stroke={GOLD} strokeWidth="2.2" />{hole(110, 34, 2)}{silk(100, 28, 'LED', 5.4)}
          <line x1="102" y1="60" x2="111" y2="60" stroke={GOLD} strokeWidth="2.2" />{hole(110, 60, 2)}{silk(100, 54, 'OUT', 5.4)}
          {silk(56, 109, `RGB ${r},${g},${b}${metrics.frequencyHz ? ` · ${metrics.frequencyHz}Hz` : ''}`, 6, 'middle', '#33506b')}
        </svg>
      );
      break;
    }

    case 'l298n-driver': {
      const dirA = String(metrics.motorADirection || 'STOP');
      const dirB = String(metrics.motorBDirection || 'STOP');
      const pinXs: Array<[number, string]> = [[20, 'ENA'], [36, 'IN1'], [52, 'IN2'], [68, 'IN3'], [84, 'IN4'], [100, 'ENB'], [124, 'VS'], [140, 'GND'], [156, '5V']];
      art = (
        <svg {...svgProps}>
          {defs}
          <rect x="6" y="8" width="148" height="104" rx="5" fill="#b91c1c" stroke="#7f1d1d" strokeWidth="1.6" />
          {silk(78, 17, 'L298N', 8)}
          {/* heatsink */}
          <rect x="52" y="22" width="52" height="44" fill="#1f2937" stroke="#030712" strokeWidth="1.4" />
          {[0, 1, 2, 3, 4, 5].map(i => <rect key={i} x={56 + i * 8} y="18" width="4.5" height="52" fill="#374151" stroke="#111827" strokeWidth="0.6" />)}
          {screw(78, 44, 4)}
          {/* motor terminal blocks */}
          <rect x="132" y="16" width="26" height="38" rx="2" fill="#1d4ed8" stroke="#172554" />
          <rect x="132" y="58" width="26" height="38" rx="2" fill="#1d4ed8" stroke="#172554" />
          {screw(145, 26, 3.6)}{screw(145, 44, 3.6)}{screw(145, 68, 3.6)}{screw(145, 86, 3.6)}
          {([[162, 26, 'OUT1'], [162, 44, 'OUT2'], [162, 68, 'OUT3'], [162, 86, 'OUT4']] as Array<[number, number, string]>).map(([x, y, label]) => (
            <g key={label}><line x1="156" y1={y} x2={x} y2={y} stroke="#c3cedb" strokeWidth="2.4" />{hole(x, y, 2)}{silk(145, y - 8, label, 5)}</g>
          ))}
          {/* power terminal block */}
          <rect x="112" y="94" width="46" height="16" rx="2" fill="#1d4ed8" stroke="#172554" />
          {screw(124, 102, 3.2)}{screw(140, 102, 3.2)}{screw(156, 102, 3.2)}
          {/* enable jumpers + input header */}
          <rect x="14" y="78" width="12" height="14" fill="#111827" stroke="#374151" />
          <rect x="94" y="78" width="12" height="14" fill="#111827" stroke="#374151" />
          {pinXs.map(([x, label]) => (
            <g key={label}><line x1={x} y1="110" x2={x} y2="121" stroke={GOLD} strokeWidth="2.2" />{hole(x, 120, 2)}{silk(x, 108, label, 5.2)}</g>
          ))}
          {silk(40, 34, dirA, 6, 'middle', dirA === 'STOP' ? '#fecaca' : '#bbf7d0')}
          {silk(40, 76, dirB, 6, 'middle', dirB === 'STOP' ? '#fecaca' : '#bbf7d0')}
          {silk(40, 60, 'A ↑  B ↓', 5.4)}
        </svg>
      );
      break;
    }

    case 'rfid-rc522': {
      const cards: any[] = Array.isArray(props.rfidCards) ? props.rfidCards : [];
      const idx = Math.min(Math.max(0, Number(props.selectedCardIndex ?? 0)), Math.max(0, cards.length - 1));
      const card = cards[idx] || { uid: '', shape: 'card' };
      const present = Boolean(props.cardPresent);
      const pinXs: Array<[number, string]> = [[18, 'SDA'], [34, 'SCK'], [50, 'MOSI'], [66, 'MISO'], [82, 'IRQ'], [98, 'GND'], [114, 'RST']];
      art = (
        <svg {...svgProps}>
          {defs}
          <rect x="8" y="22" width="104" height="110" rx="6" fill={`url(#${uid}-pcb-blue)`} stroke="#123c63" strokeWidth="1.6" />
          {[0, 1, 2].map(i => (
            <rect key={i} x={16 + i * 7} y={30 + i * 7} width={88 - i * 14} height={72 - i * 10} rx="8" fill="none" stroke="#93c5fd" strokeWidth="2" opacity="0.85" />
          ))}
          <rect x="44" y="58" width="32" height="26" rx="2" fill="#111827" stroke="#374151" />
          {silk(60, 69, 'MFRC522', 5.6)}
          {silk(60, 79, '13.56MHz', 5)}
          {pinXs.map(([x, label]) => (
            <g key={label}><line x1={x} y1="130" x2={x} y2="141" stroke={GOLD} strokeWidth="2.2" />{hole(x, 140, 2)}{silk(x, 128, label, 5)}</g>
          ))}
          <line x1="110" y1="110" x2="123" y2="110" stroke={GOLD} strokeWidth="2.2" />{hole(122, 110, 2)}{silk(104, 104, '3.3V', 5.4)}
          {/* selected card / fob beside the reader */}
          <g transform={`translate(${present ? 34 : 58} ${present ? 0 : -4}) rotate(${present ? -4 : 7} 30 14)`} opacity={present ? 1 : 0.92}>
            {card.shape === 'fob' ? (
              <>
                <path d="M14 2 h34 l8 12 v16 l-10 8 H16 L6 28 V12 Z" fill="#2563eb" stroke="#172554" strokeWidth="1.6" />
                <circle cx="16" cy="10" r="4" fill="none" stroke="#bfdbfe" strokeWidth="2" />
                {silk(31, 24, 'RFID', 6)}
              </>
            ) : (
              <>
                <rect x="2" y="2" width="58" height="36" rx="4" fill="#f8fafc" stroke="#94a3b8" strokeWidth="1.5" />
                <rect x="8" y="8" width="14" height="10" rx="2" fill="#d9a441" stroke="#92400e" strokeWidth="0.8" />
                {silk(38, 15, 'RFID', 6, 'middle', '#33506b')}
              </>
            )}
            {silk(31, 34, String(card.uid || ''), 5.4, 'middle', card.shape === 'fob' ? '#dbeafe' : '#33506b')}
            {present && <circle cx="31" cy="19" r="24" fill="none" stroke={ORANGE} strokeWidth="2" opacity="0.8" className="animate-ping" />}
          </g>
          {present ? (
            <g>
              <rect x="14" y="104" width="92" height="14" rx="4" fill={metrics.access === 'denied' ? '#dc2626' : '#16a34a'} />
              <text x="60" y="114" fill="#fff" fontSize="8" fontWeight="900" fontFamily="sans-serif" textAnchor="middle">
                {metrics.access === 'denied' ? '✕ ACCESS DENIED' : '✓ ACCESS GRANTED'}
              </text>
            </g>
          ) : silk(64, 146, '👆 TAP A CARD →', 6.4, 'middle', '#b45309')}
        </svg>
      );
      break;
    }

    case 'solar-panel-5v': {
      const sun = Math.min(100, Math.max(0, Number(props.sensorValue ?? 80)));
      art = (
        <svg {...svgProps}>
          {defs}
          {sun > 0 && (
            <g opacity={0.25 + (sun / 100) * 0.75}>
              <circle cx="126" cy="12" r="8" fill="#facc15" stroke="#eab308" />
              {[0, 45, 90, 135, 180, 225, 270, 315].map(deg => {
                const a = (deg * Math.PI) / 180;
                return <line key={deg} x1={126 + Math.cos(a) * 10} y1={12 + Math.sin(a) * 10} x2={126 + Math.cos(a) * 14} y2={12 + Math.sin(a) * 14} stroke="#facc15" strokeWidth="2" strokeLinecap="round" />;
              })}
            </g>
          )}
          <rect x="10" y="16" width="112" height="62" rx="3" fill="#0f2a52" stroke="#94a3b8" strokeWidth="3" />
          {Array.from({ length: 4 }, (_, r) => Array.from({ length: 6 }, (_, c) => (
            <rect key={`${r}-${c}`} x={15 + c * 17.5} y={21 + r * 13.5} width="15" height="11" rx="2"
              fill={sun > 0 ? `rgba(37,99,235,${0.45 + (sun / 100) * 0.5})` : '#16283f'} stroke="#7dd3fc" strokeWidth="0.7" />
          )))}
          <path d="M18 72 L70 20 L92 20 L40 72 Z" fill="#fff" opacity={sun / 100 * 0.28} />
          <path d="M50 78 V92 M90 78 V92" stroke="#334155" strokeWidth="3" />
          {hole(50, 92, 2.2)}{hole(90, 92, 2.2)}
          {silk(50, 88, '+', 8, 'middle', '#c2410c')}{silk(90, 88, '−', 8, 'middle', '#33506b')}
          {silk(66, 99, `SOLAR 5V · ${Math.round(sun)}%${metrics.panelVoltage !== undefined ? ` · ${metrics.panelVoltage}V` : ''}`, 6.5, 'middle', '#33506b')}
        </svg>
      );
      break;
    }

    case 'flex-sensor': {
      // Long yellow striped strip (the real Spectra-Symbol style part)
      // standing vertical like a finger; increasing bend angle folds the
      // tip DOWN over the strip — not sideways — so the angle reads
      // clearly. Pins stay at the base (14,128)/(38,128).
      const bend = Math.min(90, Math.max(0, Number(props.sensorValue ?? 0)));
      const t = bend / 90;
      const kohm = metrics.resistanceKohm ?? Math.round((10 + t * 30) * 10) / 10;
      // Centreline cubic: base (26,102) up to tip; tip swings forward (+x)
      // and down as bend grows: 0deg -> (26,14) straight up (88 long),
      // 90deg -> (104,76) folded down over the strip.
      const p0 = { x: 26, y: 102 };
      const p1 = { x: 26 + t * 10, y: 58 };
      const p2 = { x: 26 + Math.sin(t * Math.PI / 2) * 52, y: 14 + t * 16 };
      const p3 = { x: 26 + Math.sin(t * Math.PI / 2) * 78, y: 14 + (1 - Math.cos(t * Math.PI / 2)) * 62 };
      const centre = `M${p0.x} ${p0.y} C ${p1.x} ${p1.y}, ${p2.x} ${p2.y}, ${p3.x} ${p3.y}`;
      // Stripes across the strip, placed on the actual curve with the
      // local tangent so they stay perpendicular while it bends.
      const onCurve = (f: number) => {
        const u = 1 - f;
        const x = u*u*u*p0.x + 3*u*u*f*p1.x + 3*u*f*f*p2.x + f*f*f*p3.x;
        const y = u*u*u*p0.y + 3*u*u*f*p1.y + 3*u*f*f*p2.y + f*f*f*p3.y;
        const dx = 3*u*u*(p1.x-p0.x) + 6*u*f*(p2.x-p1.x) + 3*f*f*(p3.x-p2.x);
        const dy = 3*u*u*(p1.y-p0.y) + 6*u*f*(p2.y-p1.y) + 3*f*f*(p3.y-p2.y);
        return { x, y, ang: Math.atan2(dy, dx) * 180 / Math.PI };
      };
      const stripes = [0.16, 0.3, 0.44, 0.58, 0.72, 0.86].map(onCurve);
      art = (
        <svg {...svgProps}>
          {defs}
          <path d="M14 128 V110 M38 128 V110" stroke="#b8c6d4" strokeWidth="3" strokeLinecap="round" />
          {hole(14, 128, 2.2)}{hole(38, 128, 2.2)}
          {/* base block the strip grows from */}
          <rect x="8" y="100" width="36" height="12" rx="2" fill="#94a3b8" stroke="#64748b" strokeWidth="1.2" />
          {/* yellow striped strip: dark edge, yellow body, pale centre track */}
          <path d={centre} fill="none" stroke="#92400e" strokeWidth="26" strokeLinecap="round" />
          <path d={centre} fill="none" stroke="#f5b301" strokeWidth="22" strokeLinecap="round" />
          <path d={centre} fill="none" stroke="#fde68a" strokeWidth="8" strokeLinecap="round" opacity="0.9" />
          {stripes.map((st, i) => (
            <line key={i} x1={st.x - 10} y1={st.y} x2={st.x + 10} y2={st.y} stroke="#78350f" strokeWidth="3" opacity="0.85"
              transform={`rotate(${st.ang + 90} ${st.x} ${st.y})`} />
          ))}
          {/* bend direction arrow */}
          {bend > 2 && (
            <path d={`M56 16 A 44 44 0 0 1 ${56 + t * 44} ${16 + t * 40}`} fill="none" stroke={ORANGE} strokeWidth="2" strokeDasharray="4 3" />
          )}
          {silk(98, 132, `FLEX ${Math.round(bend)}° · ${kohm}kΩ`, 7.5, 'middle', '#33506b')}
          {silk(26, 140, bend === 0 ? 'STRAIGHT' : 'BENDING ↓', 5.6, 'middle', '#64748b')}
        </svg>
      );
      break;
    }

    case 'dfplayer-mini': {
      const playing = metrics.playing === 'yes';
      const pinXs: Array<[number, string]> = [[18, 'VCC'], [36, 'RX'], [54, 'TX'], [76, 'SPK_1'], [94, 'SPK_2'], [110, 'GND']];
      art = (
        <svg {...svgProps}>
          {defs}
          <rect x="10" y="14" width="100" height="78" rx="4" fill="#111827" stroke="#000" strokeWidth="1.6" />
          {silk(60, 24, 'DFPlayer Mini', 7)}
          {/* microSD slot with card */}
          <rect x="28" y="30" width="64" height="30" rx="3" fill="#9ca3af" stroke="#4b5563" strokeWidth="1.4" />
          <rect x="36" y="24" width="48" height="30" rx="3" fill="#1f2937" stroke="#030712" />
          {silk(60, 38, 'microSD', 6)}
          {silk(60, 48, playing ? `▶ ${String(metrics.track ?? 1).padStart(4, '0')}.mp3` : '0001.mp3…', 5.6, 'middle', playing ? '#86efac' : '#d1d5db')}
          <circle cx="98" cy="38" r="3.4" fill={playing ? '#22c55e' : '#374151'} className={playing ? 'animate-pulse' : undefined} />
          {pinXs.map(([x, label]) => (
            <g key={label}><line x1={x} y1="90" x2={x} y2="101" stroke={GOLD} strokeWidth="2.2" />{hole(x, 100, 2)}{silk(x, 88, label, 5)}</g>
          ))}
          {silk(60, 109, playing ? `PLAYING · VOL ${metrics.volume ?? 20}` : metrics.warning ? String(metrics.warning) : 'DFPLAYER ✓ READY', 5.4, 'middle', metrics.warning && !playing ? '#dc2626' : '#33506b')}
        </svg>
      );
      break;
    }

    case 'speaker': {
      const sounding = metrics.sounding === 'yes';
      art = (
        <svg {...svgProps}>
          {defs}
          <path d="M34 72 C33 80 32 85 31.5 90 M56 72 C57 80 58 85 58.5 90" fill="none" stroke="#b8c6d4" strokeWidth="3" strokeLinecap="round" />
          {hole(31.5, 90, 2.2)}{hole(58.5, 90, 2.2)}
          {silk(31.5, 99, '+', 8, 'middle', '#c2410c')}{silk(58.5, 99, '−', 8, 'middle', '#33506b')}
          {sounding && [42, 50].map(r => (
            <circle key={r} cx="45" cy="42" r={r - 8} fill="none" stroke={ORANGE} strokeWidth="2" opacity="0.55" className="animate-ping" />
          ))}
          <circle cx="45" cy="42" r="34" fill="#1f2937" stroke="#030712" strokeWidth="2" />
          <circle cx="45" cy="42" r="27" fill="#374151" stroke="#111827" />
          <circle cx="45" cy="42" r="19" fill="#4b5563" />
          <circle cx="45" cy="42" r="10" fill="#1f2937" stroke="#6b7280" />
          <circle cx="41" cy="38" r="3" fill="#fff" opacity="0.25" />
          {[45, 135, 225, 315].map(deg => {
            const a = (deg * Math.PI) / 180;
            return <circle key={deg} cx={45 + Math.cos(a) * 30} cy={42 + Math.sin(a) * 30} r="2.4" fill="#9ca3af" />;
          })}
          {silk(45, 9, sounding ? 'SPEAKER ♪' : 'SPEAKER 8Ω', 7, 'middle', '#33506b')}
        </svg>
      );
      break;
    }

    case 'rgb-led': {
      const mixed = String(metrics.mixedColor || 'rgb(0,0,0)');
      const lit = isSimulating && Boolean(elementState?.isPowered);
      art = (
        <svg {...svgProps}>
          {defs}
          {/* legs: R, common cathode (longest), G, B */}
          <path d="M20 54 V80 M56 54 V80 M74 54 V80" stroke="#c3cedb" strokeWidth="3" strokeLinecap="round" />
          <path d="M38 54 V92" stroke="#e2e8f0" strokeWidth="3.4" strokeLinecap="round" />
          {silk(20, 89, 'R', 8, 'middle', '#dc2626')}
          {silk(38, 99, '−', 9, 'middle', '#33506b')}
          {silk(56, 89, 'G', 8, 'middle', '#16a34a')}
          {silk(74, 89, 'B', 8, 'middle', '#2563eb')}
          {lit && <circle cx="47" cy="34" r="30" fill={mixed} opacity="0.4" className="animate-pulse" />}
          <path d="M30 54 V34 A17 17 0 0 1 64 34 V54 Z" fill={lit ? mixed : '#e8f1f8'} opacity={lit ? 0.92 : 0.72} stroke="#9db9cc" strokeWidth="1.6" />
          <rect x="27" y="53" width="40" height="6" rx="1.6" fill="#b8c6d4" />
          <g stroke="#ffffff" strokeWidth="1.4" fill="none" opacity="0.8">
            <path d="M38 54 V36 M20 54 V42 L30 38 M56 54 V42 L47 38 M74 54 V42 L58 38" />
          </g>
          <ellipse cx="38" cy="27" rx="5" ry="9" fill="#fff" opacity="0.5" transform="rotate(-18 38 27)" />
          {silk(47, 11, lit ? `RGB ${metrics.redLevel ?? 0},${metrics.greenLevel ?? 0},${metrics.blueLevel ?? 0}` : 'RGB LED', 7, 'middle', '#33506b')}
        </svg>
      );
      break;
    }

    case 'keypad-4x4': {
      const keys = [['1', '2', '3', 'A'], ['4', '5', '6', 'B'], ['7', '8', '9', 'C'], ['*', '0', '#', 'D']];
      const pressedKey = String(props.pressedKey || '');
      const pinXs: Array<[number, string]> = [[18, 'R1'], [32, 'R2'], [46, 'R3'], [60, 'R4'], [78, 'C1'], [92, 'C2'], [106, 'C3'], [120, 'C4']];
      art = (
        <svg {...svgProps}>
          {defs}
          <rect x="10" y="6" width="110" height="126" rx="8" fill="#1e293b" stroke="#0f172a" strokeWidth="1.8" />
          {keys.map((row, ri) => row.map((k, ci) => {
            const x = 18 + ci * 26;
            const y = 14 + ri * 29;
            const active = pressedKey === k;
            return (
              <g key={k} onClick={(e) => { e.stopPropagation(); onKeypadPress?.(k); }} style={{ cursor: 'pointer' }}>
                <rect x={x} y={y} width="22" height="24" rx="5" fill={active ? ORANGE : '#f1f5f9'} stroke={active ? '#9a3412' : '#94a3b8'} strokeWidth="1.3" />
                <text x={x + 11} y={y + 16} fill={active ? '#fff' : '#1e293b'} fontSize="11" fontWeight="900" fontFamily="sans-serif" textAnchor="middle">{k}</text>
              </g>
            );
          }))}
          <rect x="34" y="132" width="62" height="10" fill="#d9a441" opacity="0.85" />
          {pinXs.map(([x, label]) => (
            <g key={label}><line x1={x} y1="140" x2={x} y2="151" stroke={GOLD} strokeWidth="2" />{hole(x, 150, 1.8)}{silk(x, 138, label, 4.8)}</g>
          ))}
        </svg>
      );
      break;
    }

    case 'ir-obstacle-sensor': {
      const dist = Number(props.sensorValue ?? 18);
      const range = Number(props.detectRangeCm ?? 30);
      // TEST lamp previews the threshold straight from the sliders, so it
      // lights the moment the obstacle enters the range even before VCC/GND
      // are wired or the code runs. The engine's OUT state (LOW) still
      // requires real power; the caption below says so when unpowered.
      const detected = dist <= range;
      const outLive = metrics.outState === 'LOW' || metrics.outState === 'HIGH';
      const coneLen = 34 + (range / 50) * 62;
      const obstacleX = 58 + Math.min(1, dist / 80) * 62;
      art = (
        <svg {...svgProps}>
          {defs}
          <path d={`M52 34 L${52 + coneLen} 14 L${52 + coneLen} 54 Z`} fill={detected ? '#f97316' : '#38bdf8'} opacity={detected ? 0.3 : 0.16} />
          <path d={`M52 34 L${52 + coneLen} 34`} stroke={detected ? '#f97316' : '#38bdf8'} strokeWidth="1.6" strokeDasharray="4 3" opacity="0.8" />
          {/* obstacle wall/box */}
          <g transform={`translate(${obstacleX} 12)`}>
            <rect x="0" y="0" width="18" height="46" rx="2" fill="#b45309" stroke="#78350f" strokeWidth="1.4" />
            <path d="M0 12 H18 M0 24 H18 M0 36 H18 M9 0 V12 M5 12 V24 M13 24 V36 M9 36 V46" stroke="#78350f" strokeWidth="1.2" />
          </g>
          {/* module board */}
          <rect x="8" y="18" width="46" height="66" rx="4" fill={`url(#${uid}-pcb-blue)`} stroke="#123c63" strokeWidth="1.5" />
          <circle cx="24" cy="34" r="8" fill="#1e3a5f" stroke="#93c5fd" strokeWidth="1.6" />
          <circle cx="24" cy="34" r="4" fill={detected ? '#f97316' : '#334155'} className={detected ? 'animate-pulse' : undefined} />
          <circle cx="42" cy="34" r="8" fill="#111827" stroke="#6b7280" strokeWidth="1.6" />
          <circle cx="42" cy="34" r="3.6" fill="#374151" />
          {silk(24, 50, 'IR LED', 4.8)}{silk(42, 50, 'RX', 4.8)}
          <circle cx="31" cy="62" r="7" fill="#2563eb" stroke="#172554" />
          <line x1="31" y1="62" x2={31 + Math.cos((range / 50) * 4 - 2) * 5} y2={62 + Math.sin((range / 50) * 4 - 2) * 5} stroke="#fff" strokeWidth="1.8" />
          {silk(31, 76, 'RANGE', 4.8)}
          {detected && <circle cx="46" cy="60" r="9" fill="#22c55e" opacity="0.35" className="animate-pulse" />}
          <circle cx="46" cy="60" r="4.6" fill={detected ? '#22c55e' : '#14532d'} stroke={detected ? '#bbf7d0' : '#052e16'} strokeWidth="1.2" className={detected ? 'animate-pulse' : undefined} />
          {silk(46, 72, 'TEST', 4.6)}
          {silk(46, 78, detected ? '● DETECTED' : '○ clear', 4.8, 'middle', detected ? '#15803d' : '#64748b')}
          {([[30, 'VCC'], [52, 'GND'], [74, 'OUT']] as Array<[number, string]>).map(([x, label]) => (
            <g key={label}><line x1={x} y1="88" x2={x} y2="101" stroke={GOLD} strokeWidth="2.2" />{hole(x, 100, 2)}{silk(x, 86, label, 5.4)}</g>
          ))}
          {silk(65, 109, !outLive ? (detected ? `OBSTACLE ${dist}cm · wire VCC+GND` : `CLEAR ${dist}cm · wire VCC+GND`) : detected ? `OBSTACLE ${dist}cm · OUT LOW 0V` : `CLEAR ${dist}cm · OUT HIGH 5V`, 6, 'middle', '#33506b')}
        </svg>
      );
      break;
    }

    case 'flame-sensor': {
      const dist = Number(props.sensorValue ?? 25);
      const range = Number(props.detectRangeCm ?? 50);
      // Same threshold preview as the IR module: lamp follows the sliders
      // immediately; DO/AO only go live once VCC/GND are wired.
      const detected = dist <= range;
      const doLive = metrics.doState === 'LOW' || metrics.doState === 'HIGH';
      const aoPreview = (0.2 + (detected ? Math.max(0, 1 - dist / range) : 0) * 4.3).toFixed(2);
      const coneLen = 34 + (range / 100) * 62;
      const flameX = 62 + Math.min(1, dist / 100) * 56;
      art = (
        <svg {...svgProps}>
          {defs}
          <path d={`M52 40 L${52 + coneLen} 16 L${52 + coneLen} 64 Z`} fill={detected ? '#ef4444' : '#38bdf8'} opacity={detected ? 0.24 : 0.13} />
          {/* animated flame */}
          <g transform={`translate(${flameX} 18)`} className="animate-pulse">
            <path d="M10 0 C16 12 22 18 20 30 C18 42 2 42 0 30 C-1 20 6 14 10 0 Z" fill="#f97316" opacity="0.95" />
            <path d="M10 12 C14 19 16 23 15 30 C14 37 6 37 5 30 C4 24 8 19 10 12 Z" fill="#facc15" />
            <path d="M10 22 C12 26 12 30 10 33 C8 30 8 26 10 22 Z" fill="#fff7ed" />
          </g>
          <rect x="8" y="22" width="46" height="72" rx="4" fill="#7f1d1d" stroke="#450a0a" strokeWidth="1.5" />
          <circle cx="31" cy="42" r="11" fill="#111827" stroke="#9ca3af" strokeWidth="2" />
          <circle cx="31" cy="42" r="6" fill={detected ? '#7c2d12' : '#1f2937'} />
          <circle cx="28" cy="39" r="2" fill="#fff" opacity="0.5" />
          {silk(31, 62, 'FLAME IR', 5)}
          <circle cx="20" cy="76" r="6" fill="#2563eb" stroke="#172554" />
          <line x1="20" y1="76" x2={20 + Math.cos((range / 100) * 4 - 2) * 4} y2={76 + Math.sin((range / 100) * 4 - 2) * 4} stroke="#fff" strokeWidth="1.6" />
          {detected && <circle cx="42" cy="74" r="9" fill="#ef4444" opacity="0.35" className="animate-pulse" />}
          <circle cx="42" cy="74" r="4.6" fill={detected ? '#ef4444' : '#450a0a'} stroke={detected ? '#fecaca' : '#2a0505'} strokeWidth="1.2" className={detected ? 'animate-pulse' : undefined} />
          {silk(42, 86, 'TEST', 4.6)}
          {silk(42, 92, detected ? '● DETECTED' : '○ clear', 4.8, 'middle', detected ? '#b91c1c' : '#64748b')}
          {([[30, 'VCC'], [52, 'GND'], [74, 'DO'], [96, 'AO']] as Array<[number, string]>).map(([x, label]) => (
            <g key={label}><line x1={x} y1="98" x2={x} y2="111" stroke={GOLD} strokeWidth="2.2" />{hole(x, 110, 2)}{silk(x, 96, label, 5.4)}</g>
          ))}
          {silk(65, 119, !doLive ? (detected ? `FLAME ${dist}cm · wire VCC+GND` : `NO FLAME ${dist}cm · wire VCC+GND`) : detected ? `FLAME ${dist}cm · DO LOW 0V · AO ${metrics.aoVoltage ?? aoPreview}V` : `NO FLAME ${dist}cm · DO HIGH 5V · AO 0V`, 6, 'middle', '#33506b')}
        </svg>
      );
      break;
    }

    case 'water-pump': {
      const flow = Number(metrics.flowPercent ?? 0) / 100;
      const pumping = metrics.pumping === 'yes';
      const tank = Number(metrics.tankPercent ?? 0);
      const tankH = (tank / 100) * 52;
      art = (
        <svg {...svgProps}>
          {defs}
          {/* source water tub */}
          <path d="M8 62 H74 L68 102 H14 Z" fill="#0ea5e9" opacity="0.28" stroke="#0369a1" strokeWidth="1.6" />
          <path d="M10 70 q8 -4 16 0 t16 0 t16 0 t14 0" fill="none" stroke="#38bdf8" strokeWidth="2" opacity="0.8" />
          {/* pump body */}
          <rect x="26" y="66" width="30" height="34" rx="6" fill="#1d4ed8" stroke="#172554" strokeWidth="1.6" />
          <rect x="32" y="58" width="18" height="12" rx="3" fill="#172554" />
          {[0, 1, 2].map(i => <line key={i} x1={31 + i * 10} y1="92" x2={31 + i * 10} y2="98" stroke="#93c5fd" strokeWidth="2.4" />)}
          {silk(41, 84, 'PUMP', 6)}
          {/* hose to tank */}
          <path d="M50 58 C72 30 96 26 112 34" fill="none" stroke="#334155" strokeWidth="7" strokeLinecap="round" />
          <path d="M50 58 C72 30 96 26 112 34" fill="none" stroke="#64748b" strokeWidth="3" strokeLinecap="round" />
          {/* water stream */}
          {pumping && (
            <path d={`M112 36 C116 ${52 + flow * 8} 114 62 112 ${78 - tankH * 0.4}`}
              fill="none" stroke="#38bdf8" strokeWidth={2 + flow * 5} strokeLinecap="round" opacity={0.45 + flow * 0.5} className="animate-pulse" />
          )}
          {pumping && [0, 1, 2].map(i => (
            <circle key={i} cx={108 + i * 5} cy={80 - tankH * 0.4} r={2 + flow * 2} fill="#7dd3fc" opacity="0.8" className="animate-ping" />
          ))}
          {/* tank */}
          <path d="M92 44 H136 L132 102 H96 Z" fill="rgba(224,242,254,0.35)" stroke="#64748b" strokeWidth="1.8" />
          <rect x="95" y={100 - tankH} width="38" height={tankH} fill="#0ea5e9" opacity="0.65" />
          {silk(114, 112, `TANK ${Math.round(tank)}%`, 6, 'middle', '#33506b')}
          <path d="M36 100 V110 M64 100 V110" stroke="#b8c6d4" strokeWidth="3" />
          {hole(36, 110, 2.2)}{hole(64, 110, 2.2)}
          {silk(36, 106, '+', 8, 'middle', '#c2410c')}{silk(64, 106, '−', 8, 'middle', '#33506b')}
          {silk(41, 119, pumping ? `FLOW ${Math.round(flow * 100)}%` : 'PUMP OFF', 6.5, 'middle', '#33506b')}
        </svg>
      );
      break;
    }


    case 'mq-gas-sensor': {
      const ppm = Math.min(1000, Math.max(0, Number(props.sensorValue ?? 120)));
      const threshold = Math.min(1000, Math.max(0, Number(props.mqThresholdPpm ?? 350)));
      const variant = String(props.mqVariant || 'MQ-2');
      const gases = variant === 'MQ-135' ? 'AIR QUALITY' : variant === 'MQ-7' ? 'CO GAS' : variant === 'MQ-3' ? 'ALCOHOL' : 'SMOKE · LPG';
      const warmPct = typeof metrics.warmupPercent === 'number' ? metrics.warmupPercent : null;
      const ready = metrics.ready === 'yes';
      const alarm = metrics.alarm === 'yes' || (warmPct === null && ppm >= threshold);
      const doLive = metrics.doState === 'HIGH' || metrics.doState === 'LOW';
      const barX = 12, barW = 106, barY = 104;
      const thrX = barX + (threshold / 1000) * barW;
      art = (
        <svg {...svgProps}>
          {defs}
          {/* gas wisps rising into the mesh cap, stronger with ppm */}
          {[0, 1, 2].map(i => (
            <path key={i} d={`M${92 + i * 10} ${58 - i * 4} q6 -12 0 -22 q-6 -10 0 -20`}
              fill="none" stroke={alarm ? '#ef4444' : '#38bdf8'} strokeWidth="2.4" strokeLinecap="round"
              opacity={ppm > 120 + i * 260 ? 0.9 : 0.15} className={alarm ? 'animate-pulse' : undefined} />
          ))}
          {/* real MQ module: blue PCB, frameless */}
          <rect x="10" y="34" width="74" height="66" rx="4" fill={`url(#${uid}-pcb-blue)`} stroke="#123c63" strokeWidth="1.5" />
          {/* silver mesh sensor can on black base (the market MQ cap) */}
          <rect x="22" y="52" width="34" height="10" rx="2" fill="#111827" stroke="#374151" />
          <path d="M24 52 V30 a15 12 0 0 1 30 0 V52 Z" fill={`url(#${uid}-metal)`} stroke="#64798e" strokeWidth="1.6" />
          {[30, 35, 40, 45, 50].map(x => <line key={x} x1={x} y1="24" x2={x} y2="52" stroke="#94a3b8" strokeWidth="1" opacity="0.75" />)}
          {[30, 37, 44].map(y => <path key={y} d={`M24 ${y} q15 6 30 0`} fill="none" stroke="#94a3b8" strokeWidth="1" opacity="0.75" />)}
          {warmPct !== null && warmPct < 100 && <circle cx="39" cy="38" r="17" fill="#f97316" opacity="0.28" className="animate-pulse" />}
          {silk(39, 72, variant, 7)}
          {silk(39, 80, gases, 4.6)}
          {/* comparator + threshold pot */}
          <rect x="60" y="40" width="16" height="10" rx="1.5" fill="#111827" stroke="#374151" />
          {silk(68, 47, 'LM393', 3.8)}
          <rect x="59" y="62" width="18" height="18" rx="2" fill="#2563eb" stroke="#172554" />
          <circle cx="68" cy="71" r="5" fill="#dbeafe" stroke="#172554" />
          <line x1="68" y1="71" x2={68 + Math.cos((threshold / 1000) * 4 - 2) * 4} y2={71 + Math.sin((threshold / 1000) * 4 - 2) * 4} stroke="#172554" strokeWidth="1.6" />
          {silk(68, 88, 'THR', 4.6)}
          {/* power + alarm LEDs */}
          <circle cx="18" cy="42" r="3.6" fill={doLive ? '#22c55e' : '#14532d'} stroke="#052e16" />
          {silk(18, 51, 'PWR', 4)}
          {alarm && doLive && <circle cx="68" cy="94" r="8" fill="#ef4444" opacity="0.35" className="animate-pulse" />}
          <circle cx="68" cy="94" r="4.2" fill={alarm ? '#ef4444' : '#450a0a'} stroke={alarm ? '#fecaca' : '#2a0505'} className={alarm ? 'animate-pulse' : undefined} />
          {([[30, 'VCC'], [52, 'GND'], [74, 'DO'], [96, 'AO']] as Array<[number, string]>).map(([x, label]) => (
            <g key={label}><line x1={x} y1="100" x2={x} y2="123" stroke={GOLD} strokeWidth="2.2" />{hole(x, 122, 2)}{silk(x, 98, label, 5.4, 'middle', '#33506b')}</g>
          ))}
          {/* ppm bar + threshold + warm-up state */}
          {silk(barX, barY - 3, `GAS ${Math.round(ppm)} ppm`, 5.6, 'start', '#33506b')}
          {silk(thrX, barY - 3, `THR ${Math.round(threshold)}`, 5.2, 'middle', '#b91c1c')}
          <rect x={barX} y={barY} width={barW} height="8" rx="3" fill="#0b1220" stroke="#33506b" />
          <rect x={barX + 1} y={barY + 1} width={Math.max(0, (ppm / 1000) * barW - 2)} height="6" rx="2" fill={alarm ? '#ef4444' : '#38bdf8'} />
          <line x1={thrX} y1={barY - 2} x2={thrX} y2={barY + 10} stroke="#ef4444" strokeWidth="2" />
          {silk(65, 128, !doLive ? 'wire VCC+GND · heater warms up'
            : !ready ? `HEATER WARMING ${warmPct ?? 0}% · wait…`
            : alarm ? 'GAS ALARM! · DO LOW 0V' : 'READY · safe · DO HIGH 5V', 6.4, 'middle', alarm && ready ? '#b91c1c' : '#33506b')}
        </svg>
      );
      break;
    }

    case 'sound-sensor-ky038': {
      const level = Math.min(100, Math.max(0, Number(props.sensorValue ?? 20)));
      const threshold = Math.min(100, Math.max(0, Number(props.soundThreshold ?? 60)));
      // Same threshold preview as IR/flame: TEST lamp + level bar follow
      // the sliders/mic immediately; DO only goes live with VCC+GND wired.
      const triggered = level >= threshold;
      const doLive = metrics.doState === 'HIGH' || metrics.doState === 'LOW';
      const barX = 10, barW = 100, barY = 116;
      const thrX = barX + (threshold / 100) * barW;
      art = (
        <svg {...svgProps}>
          {defs}
          {/* sound waves */}
          {[16, 26, 36].map((r, i) => (
            <path key={r} d={`M ${86 + i * 2} ${42 - r * 0.7} A ${r} ${r} 0 0 1 ${86 + i * 2} ${42 + r * 0.7}`}
              fill="none" stroke={triggered ? ORANGE : '#38bdf8'} strokeWidth="2.4"
              opacity={level > 15 + i * 25 ? 0.9 : 0.18} className={triggered ? 'animate-pulse' : undefined} />
          ))}
          <rect x="10" y="16" width="72" height="72" rx="4" fill={`url(#${uid}-pcb-blue)`} stroke="#123c63" strokeWidth="1.5" />
          {/* electret mic can */}
          <circle cx="34" cy="42" r="15" fill={`url(#${uid}-metal)`} stroke="#64798e" strokeWidth="1.6" />
          <circle cx="34" cy="42" r="9" fill="#334155" />
          {[0, 60, 120, 180, 240, 300].map(deg => {
            const a = (deg * Math.PI) / 180;
            return <circle key={deg} cx={34 + Math.cos(a) * 5} cy={42 + Math.sin(a) * 5} r="1.3" fill="#94a3b8" />;
          })}
          {silk(34, 64, 'MIC', 5.4)}
          {/* threshold pot (pointer follows the threshold slider) */}
          <rect x="56" y="56" width="18" height="18" rx="2" fill="#2563eb" stroke="#172554" />
          <circle cx="65" cy="65" r="5" fill="#dbeafe" stroke="#172554" />
          <line x1="65" y1="65" x2={65 + Math.cos((threshold / 100) * 4 - 2) * 4} y2={65 + Math.sin((threshold / 100) * 4 - 2) * 4} stroke="#172554" strokeWidth="1.6" />
          {silk(65, 82, 'THR', 4.6)}
          {/* TEST lamp: lights when sound level reaches the threshold */}
          {triggered && <circle cx="65" cy="32" r="9" fill="#22c55e" opacity="0.35" className="animate-pulse" />}
          <circle cx="65" cy="32" r="4.6" fill={triggered ? '#22c55e' : '#14532d'} stroke={triggered ? '#bbf7d0' : '#052e16'} strokeWidth="1.2" className={triggered ? 'animate-pulse' : undefined} />
          {silk(65, 44, 'TEST', 4.6)}
          {silk(65, 50, triggered ? '● LOUD' : '○ quiet', 4.8, 'middle', triggered ? '#15803d' : '#64748b')}
          {([[24, 'VCC'], [44, 'GND'], [64, 'DO'], [84, 'AO']] as Array<[number, string]>).map(([x, label]) => (
            <g key={label}><line x1={x} y1="88" x2={x} y2="101" stroke={GOLD} strokeWidth="2.2" />{hole(x, 100, 2)}{silk(x, 86, label, 5.4)}</g>
          ))}
          {/* live sound-level bar with the threshold marked on it */}
          {silk(barX, barY - 3, `LEVEL ${Math.round(level)}%`, 5.4, 'start', '#33506b')}
          {silk(thrX, barY - 3, `THR ${Math.round(threshold)}%`, 5.4, 'middle', '#b91c1c')}
          <rect x={barX} y={barY} width={barW} height="9" rx="3" fill="#0b1220" stroke="#33506b" strokeWidth="1" />
          <rect x={barX + 1} y={barY + 1} width={Math.max(0, (level / 100) * barW - 2)} height="7" rx="2"
            fill={triggered ? '#f97316' : '#38bdf8'} />
          <line x1={thrX} y1={barY - 2} x2={thrX} y2={barY + 11} stroke="#ef4444" strokeWidth="2" />
          <path d={`M${thrX - 3.5} ${barY + 14} L${thrX + 3.5} ${barY + 14} L${thrX} ${barY + 10.5} Z`} fill="#ef4444" />
          {silk(60, barY + 24, !doLive
            ? (triggered ? 'LOUD · wire VCC+GND' : 'quiet · wire VCC+GND')
            : triggered ? 'LOUD! · DO HIGH 5V' : 'quiet · DO LOW 0V', 6.5, 'middle', triggered ? '#c2410c' : '#33506b')}
        </svg>
      );
      break;
    }

    case 'max30102-oximeter': {
      const bpm = Number(metrics.bpm ?? props.sensorValue ?? 72);
      const spo2 = Number(metrics.spo2 ?? props.spo2 ?? 98);
      const finger = props.fingerPresent !== false;
      const beatSeconds = 60 / Math.max(20, bpm);
      art = (
        <svg {...svgProps}>
          {defs}
          {/* module board */}
          <rect x="8" y="34" width="72" height="68" rx="6" fill="#3b0764" stroke="#1e1b4b" strokeWidth="1.6" />
          {silk(44, 45, 'MAX30102', 6.5)}
          {/* sensor window with red/IR glow */}
          {finger && <circle cx="44" cy="68" r="19" fill="#ef4444" opacity="0.35" className="animate-pulse" />}
          <rect x="30" y="54" width="28" height="28" rx="4" fill="#111827" stroke="#6b7280" strokeWidth="1.4" />
          <circle cx="38" cy="68" r="5" fill={finger ? '#ef4444' : '#450a0a'} className={finger ? 'animate-pulse' : undefined} />
          <circle cx="50" cy="68" r="5" fill={finger ? '#f97316' : '#431407'} />
          {/* finger on the sensor */}
          {finger && (
            <g transform="rotate(-18 44 52)">
              <rect x="32" y="8" width="24" height="48" rx="12" fill="#f2c09a" stroke="#c98a5e" strokeWidth="1.4" />
              <ellipse cx="44" cy="20" rx="7" ry="10" fill="#f8dcc4" stroke="#c98a5e" strokeWidth="0.8" />
              <path d="M36 42 q8 5 16 0 M36 48 q8 5 16 0" fill="none" stroke="#c98a5e" strokeWidth="1.1" opacity="0.7" />
            </g>
          )}
          {/* beating heart, speed follows BPM */}
          <g transform="translate(98 34)">
            <path
              className={finger ? 'mindivora-heartbeat' : undefined}
              style={finger ? { animationDuration: `${beatSeconds}s` } : undefined}
              d="M0 12 C-14 -2 -22 -10 -22 -19 C-22 -28 -13 -33 -6 -29 C-2 -27 0 -24 0 -21 C0 -24 2 -27 6 -29 C13 -33 22 -28 22 -19 C22 -10 14 -2 0 12 Z"
              fill={finger ? '#e11d48' : '#9f1239'} stroke="#881337" strokeWidth="1.6" opacity={finger ? 1 : 0.55}
            />
            <ellipse cx="-8" cy="-20" rx="5" ry="3" fill="#fff" opacity="0.45" transform="rotate(-24 -8 -20)" />
          </g>
          {/* PPG wave, scroll speed follows BPM */}
          <rect x="80" y="52" width="38" height="34" rx="4" fill="#0b1220" stroke="#1e3a5f" />
          <path
            className={finger ? 'mindivora-ppg' : undefined}
            style={finger ? { animationDuration: `${beatSeconds * 2}s` } : undefined}
            d="M82 74 H88 L92 74 L95 62 L98 80 L101 74 H107 L110 74 L113 62 L116 80 L119 74"
            fill="none" stroke={finger ? '#22c55e' : '#14532d'} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round"
          />
          {silk(99, 94, finger ? `${Math.round(bpm)} BPM` : 'NO FINGER', 7, 'middle', '#33506b')}
          {([[24, 'VIN'], [44, 'GND'], [64, 'SDA'], [84, 'SCL'], [104, 'INT']] as Array<[number, string]>).map(([x, label]) => (
            <g key={label}><line x1={x} y1="100" x2={x} y2="111" stroke={GOLD} strokeWidth="2.2" />{hole(x, 110, 2)}{silk(x, 98, label, 5.2)}</g>
          ))}
          {silk(60, 119, `SpO2 ${Math.round(spo2)}%`, 7, 'middle', '#33506b')}
        </svg>
      );
      break;
    }

    case 'nrf24l01': {
      // Real black module: meander PCB antenna on top, nRF chip + crystal,
      // 2x4 header at the bottom (GND|VCC, CE|CSN, SCK|MOSI, MISO|IRQ).
      const status = String(metrics.status || (hasElement ? 'off' : 'searching'));
      const linked = status === 'linked';
      const over = status === 'overvoltage';
      const channel = metrics.channel ?? props.channel ?? 76;
      const address = String(metrics.pipeAddress ?? props.pipeAddress ?? '00001');
      const role = String(metrics.role || props.role || 'transmitter').toUpperCase();
      const header: Array<[number, number, string]> = [
        [28, 124, 'GND'], [56, 124, 'VCC'], [84, 124, 'CE'], [112, 124, 'CSN'],
        [28, 142, 'SCK'], [56, 142, 'MOSI'], [84, 142, 'MISO'], [112, 142, 'IRQ'],
      ];
      art = (
        <svg {...svgProps}>
          {defs}
          {/* radio waves when linked */}
          {linked && [0, 1, 2].map(i => (
            <path key={i} d={`M${52 - i * 9} ${26 - i * 2} A ${20 + i * 9} ${20 + i * 9} 0 0 1 ${88 + i * 9} ${26 - i * 2}`}
              fill="none" stroke="#22c55e" strokeWidth="2.4" strokeLinecap="round" opacity={0.9 - i * 0.25} className="animate-pulse" />
          ))}
          {/* board */}
          <rect x="16" y="30" width="108" height="88" rx="5" fill="#111827" stroke="#000" strokeWidth="1.8" />
          {/* meander antenna trace */}
          <path d="M28 44 h84 M28 44 v-7 h18 v7 M46 37 v-7 h18 v7 M64 37 v-7 h18 v7 M82 37 v-7 h18 v7 M100 37 v-7 h12"
            fill="none" stroke="#d9a441" strokeWidth="3" strokeLinejoin="round" />
          {/* nRF chip + crystal + caps */}
          <rect x="48" y="56" width="44" height="34" rx="3" fill="#1f2937" stroke="#374151" strokeWidth="1.4" />
          {silk(70, 70, 'nRF24L01', 7.5)}
          {silk(70, 81, '2.4GHz', 6, 'middle', SILK_DIM)}
          <rect x="98" y="62" width="16" height="10" rx="4" fill={`url(#${uid}-metal)`} stroke="#64798e" />
          {[34, 42].map(x => <rect key={x} x={x} y="60" width="5" height="9" fill="#b45309" stroke="#78350f" strokeWidth="0.7" />)}
          {/* status LED + link text */}
          <circle cx="30" cy="100" r="5" fill={over ? '#ef4444' : linked ? '#22c55e' : status === 'searching' ? '#f59e0b' : '#374151'}
            stroke="#000" strokeWidth="1" className={status === 'searching' || over ? 'animate-pulse' : undefined} />
          {linked && <circle cx="30" cy="100" r="10" fill="#22c55e" opacity="0.3" className="animate-ping" />}
          {silk(78, 98, over ? '⚠ 5V! BURNING' : linked ? '● LINKED' : status === 'searching' ? '◌ SEARCHING…' : '○ NO POWER',
            8, 'middle', over ? '#fca5a5' : linked ? '#86efac' : status === 'searching' ? '#fcd34d' : '#9ca3af')}
          {silk(70, 112, over ? 'VCC must be 3.3V only!' : `CH ${channel} · "${address}" · ${role}`,
            6.4, 'middle', over ? '#fca5a5' : SILK_DIM)}
          {/* 2x4 header pins down to the catalog coordinates */}
          {header.map(([x, y, label]) => (
            <g key={label}>
              <line x1={x} y1="116" x2={x} y2={y + 1} stroke={GOLD} strokeWidth="2.4" />
              {hole(x, y, 2)}
              {silk(x, y - 6, label, 5.4, 'middle', label === 'VCC' ? '#fca5a5' : SILK)}
            </g>
          ))}
          {silk(70, 154, 'nRF24L01 · VCC = 3.3V ONLY', 6.2, 'middle', '#dc2626')}
        </svg>
      );
      break;
    }

    case 'hc05-bluetooth': {
      // Real blue breakout: silver shield can, meander antenna, STATE LED
      // (fast blink searching, solid when linked), 6-pin header.
      const status = String(metrics.status || (hasElement ? 'off' : 'searching'));
      const linked = status === 'linked';
      const role = String(metrics.role || props.role || 'slave').toUpperCase();
      const name = String(metrics.deviceName ?? props.deviceName ?? 'HC-05');
      const pinXs: Array<[number, string]> = [[20, 'VCC'], [42, 'GND'], [64, 'TXD'], [86, 'RXD'], [108, 'STATE'], [130, 'EN']];
      art = (
        <svg {...svgProps}>
          {defs}
          {linked && [0, 1].map(i => (
            <path key={i} d={`M${58 - i * 9} 16 A ${18 + i * 9} ${18 + i * 9} 0 0 1 ${92 + i * 9} 16`}
              fill="none" stroke="#38bdf8" strokeWidth="2.4" strokeLinecap="round" opacity={0.9 - i * 0.3} className="animate-pulse" />
          ))}
          {/* blue board */}
          <rect x="12" y="18" width="126" height="96" rx="6" fill={`url(#${uid}-pcb-blue)`} stroke="#123c63" strokeWidth="1.8" />
          {/* antenna meander */}
          <path d="M22 34 h30 M22 34 v-6 h10 v6 M32 28 v-6 h10 v6 M42 28 v-6 h10"
            fill="none" stroke="#d9a441" strokeWidth="2.6" strokeLinejoin="round" />
          {/* silver shield can */}
          <rect x="56" y="28" width="72" height="58" rx="4" fill={`url(#${uid}-metal)`} stroke="#64798e" strokeWidth="1.6" />
          {silk(92, 48, 'HC-05', 11, 'middle', '#1e3a5f')}
          {silk(92, 61, 'Bluetooth', 7, 'middle', '#33506b')}
          {silk(92, 74, name, 6.4, 'middle', '#33506b')}
          {/* STATE LED */}
          <circle cx="30" cy="62" r="5.5" fill={linked ? '#22c55e' : status === 'searching' ? '#ef4444' : '#374151'}
            stroke="#0b2239" strokeWidth="1" className={status === 'searching' ? 'animate-ping' : undefined} />
          {linked && <circle cx="30" cy="62" r="11" fill="#22c55e" opacity="0.3" className="animate-ping" />}
          {silk(30, 78, 'STATE', 5.4)}
          {/* pairing button (real board) */}
          <rect x="20" y="86" width="20" height="12" rx="2" fill="#111827" stroke="#374151" />
          <circle cx="30" cy="92" r="3.4" fill="#374151" />
          {silk(88, 98, linked ? '● LINKED' : status === 'searching' ? '◌ SEARCHING…' : status === 'disabled' ? '○ EN LOW — OFF' : '○ NO POWER',
            8.4, 'middle', linked ? '#86efac' : status === 'searching' ? '#fcd34d' : '#cbd5e1')}
          {silk(88, 110, `${role} · "${name}"`, 6.6, 'middle', SILK_DIM)}
          {pinXs.map(([x, label]) => (
            <g key={label}>
              <line x1={x} y1="112" x2={x} y2="127" stroke={GOLD} strokeWidth="2.4" />
              {hole(x, 126, 2)}
              {silk(x, 120, label, 5.2)}
            </g>
          ))}
          {silk(75, 138, 'TXD→Arduino RX · RXD←Arduino TX', 6.2, 'middle', '#33506b')}
        </svg>
      );
      break;
    }

    case 'gy87-imu': {
      // Real blue GY-87 board: MPU6050 + HMC5883L + BMP180 chips,
      // regulator + crystal, 8-pin header VCC_IN 3V3 GND SCL SDA
      // FSYNC INTA DRDY. The mini horizon bubble + compass needle
      // follow the tilt panel so the part itself shows its attitude.
      const status = String(metrics.status || (hasElement ? 'off' : 'no-i2c'));
      const live = status === 'live';
      const pitch = Number(metrics.pitchDeg ?? props.pitchDeg ?? 0);
      const roll = Number(metrics.rollDeg ?? props.rollDeg ?? 0);
      const heading = Number(metrics.headingDeg ?? props.yawDeg ?? 0);
      const pressureHpa = Number(metrics.pressureHpa ?? 1013.25);
      const bubbleX = 150 + Math.max(-11, Math.min(11, roll * 0.22));
      const bubbleY = 44 + Math.max(-11, Math.min(11, pitch * 0.22));
      const pinXs: Array<[number, string]> = [
        [18, 'VCC_IN'], [39, '3V3'], [60, 'GND'], [81, 'SCL'],
        [102, 'SDA'], [123, 'FSYNC'], [144, 'INTA'], [165, 'DRDY'],
      ];
      const chip = (x: number, y: number, w: number, h: number, label: string, sub: string) => (
        <g key={label}>
          <rect x={x} y={y} width={w} height={h} rx="2.5" fill="#16222e" stroke="#33475c" strokeWidth="1.2" />
          <circle cx={x + 5} cy={y + 5} r="1.8" fill={ORANGE} />
          {silk(x + w / 2, y + h / 2 + 1, label, 6.4, 'middle', '#c7d6e2')}
          {silk(x + w / 2, y + h / 2 + 9, sub, 4.8, 'middle', SILK_DIM)}
        </g>
      );
      art = (
        <svg {...svgProps}>
          {defs}
          {/* blue PCB, frameless like the real module */}
          <rect x="6" y="8" width="168" height="104" rx="6" fill={`url(#${uid}-pcb-blue)`} stroke="#123c63" strokeWidth="1.8" />
          {screw(15, 17, 3.2)}
          {screw(165, 17, 3.2)}
          {silk(90, 20, 'GY-87 · 10-DOF IMU', 8)}
          {/* the three sensor chips */}
          {chip(16, 28, 56, 34, 'MPU6050', 'gyro + accel')}
          {chip(80, 28, 56, 34, 'HMC5883L', 'compass')}
          {chip(16, 70, 56, 30, 'BMP180', 'pressure')}
          {/* regulator, crystal, passives */}
          <rect x="80" y="70" width="22" height="14" rx="1.5" fill="#101d29" />
          {silk(91, 79.5, 'LDO', 5.4, 'middle', '#c7d6e2')}
          <rect x="108" y="70" width="16" height="10" rx="4" fill={`url(#${uid}-metal)`} stroke="#64798e" />
          {[84, 94, 104].map((x) => <rect key={x} x={x} y="90" width="6" height="8" fill="#b45309" stroke="#78350f" strokeWidth="0.7" />)}
          {/* power LED */}
          {live && <circle cx="126" cy="94" r="8" fill="#22c55e" opacity="0.3" className="animate-pulse" />}
          <circle cx="126" cy="94" r="3.6" fill={live ? '#22c55e' : status === 'no-i2c' ? '#f59e0b' : '#374151'} stroke="#0b2239" />
          {silk(126, 105, 'PWR', 4.8)}
          {/* artificial horizon bubble (pitch/roll) */}
          <circle cx="150" cy="44" r="15" fill="#0b1220" stroke="#38bdf8" strokeWidth="1.4" />
          <line x1="136" y1="44" x2="164" y2="44" stroke="#38bdf8" strokeWidth="0.8" opacity="0.6" />
          <line x1="150" y1="30" x2="150" y2="58" stroke="#38bdf8" strokeWidth="0.8" opacity="0.6" />
          <circle cx={bubbleX} cy={bubbleY} r="4" fill={ORANGE} stroke="#fff" strokeWidth="1" />
          {silk(150, 66, `${Math.round(pitch)}°/${Math.round(roll)}°`, 5.6, 'middle', '#bae6fd')}
          {/* compass needle (yaw/heading) */}
          <circle cx="150" cy="88" r="13" fill="#0b1220" stroke="#f59e0b" strokeWidth="1.4" />
          {silk(150, 80, 'N', 5.4, 'middle', '#fca5a5')}
          <g transform={`rotate(${heading} 150 88)`}>
            <path d="M150 77 L153.5 88 L146.5 88 Z" fill="#ef4444" />
            <path d="M150 99 L153.5 88 L146.5 88 Z" fill="#e2e8f0" />
          </g>
          <circle cx="150" cy="88" r="2" fill="#f59e0b" />
          {/* axis arrows */}
          <path d="M16 108 H40" stroke="#fca5a5" strokeWidth="1.6" markerEnd="none" />
          <path d="M40 108 l-5 -2.4 v4.8 Z" fill="#fca5a5" />
          {silk(46, 110, 'X', 5.6, 'start', '#fca5a5')}
          <path d="M16 108 V96" stroke="#86efac" strokeWidth="1.6" />
          <path d="M16 96 l-2.4 5 h4.8 Z" fill="#86efac" />
          {silk(11, 94, 'Y', 5.6, 'middle', '#86efac')}
          {silk(90, 110, live ? `● LIVE · ${Math.round(heading)}° · ${pressureHpa.toFixed(0)} hPa`
            : status === 'no-i2c' ? '◌ POWERED — wire SDA→A4 SCL→A5' : '○ NO POWER — VCC_IN→5V GND→GND',
            6.6, 'middle', live ? '#86efac' : status === 'no-i2c' ? '#fcd34d' : '#cbd5e1')}
          {/* 8-pin header down to catalog coordinates */}
          {pinXs.map(([x, label]) => (
            <g key={label}>
              <line x1={x} y1="110" x2={x} y2="123" stroke={GOLD} strokeWidth="2.4" />
              {hole(x, 122, 2)}
              {silk(x, 119, label, 4.9)}
            </g>
          ))}
          {silk(90, 137, 'I2C: SDA→A4 · SCL→A5 · click to tilt me', 6.4, 'middle', '#33506b')}
        </svg>
      );
      break;
    }

    default:
      art = (
        <div
          className="rounded-lg bg-[#16324a] border border-[#ff5a00]/50 flex flex-col items-center justify-center p-2 text-center"
          style={{ width, height }}
        >
          <span className="text-xs font-semibold text-slate-100">{component.name}</span>
          <span className="text-[9px] text-[#ffb37a] font-mono mt-1">{component.category}</span>
        </div>
      );
  }

  return (
    <div className="relative select-none" style={{ width, height }}>
      {art}
      {/* Generic burnout state for every part (the LED draws its own) */}
      {isBurnedOut && component.defId !== 'led-5mm' && (
        <div className="absolute inset-0 pointer-events-none z-10">
          <div
            className="absolute inset-0 rounded-lg"
            style={{ background: 'radial-gradient(ellipse at 50% 42%, rgba(20,12,7,0.55), rgba(20,12,7,0.12) 62%, transparent 78%)' }}
          />
          {[38, 50, 62].map((left, i) => (
            <div
              key={left}
              className="mindivora-smoke absolute rounded-full bg-[#5b5148]/60 blur-[3px]"
              style={{
                left: `${left}%`,
                top: '6%',
                width: 14 + i * 4,
                height: 14 + i * 4,
                animationDelay: `${i * 0.55}s`
              }}
            />
          ))}
          <div className="absolute top-1 left-1/2 -translate-x-1/2 bg-[#2a0f08]/90 border border-[#ff5a00]/70 text-[#ffb37a] text-[8px] font-black tracking-wider px-1.5 py-0.5 rounded whitespace-nowrap animate-pulse">
            BURNED OUT
          </div>
        </div>
      )}
    </div>
  );
};
