import React, { useRef, useState } from 'react';
import { 
  Sliders, ToggleLeft, ToggleRight, Hash, Zap, 
  Activity, Sparkles, CheckCircle2, ChevronRight, Gauge,
  Cpu, ArrowRight, CornerDownRight, Binary
} from 'lucide-react';
import { InteractiveSensorControlConfig } from '../../types/adminComponent';
import { calculateSensorSignalOutputs } from '../../lib/sensorSignal';
import { cn } from '../../lib/utils';

interface InteractiveSensorControlWidgetProps {
  componentId: string;
  componentName: string;
  controlConfig: InteractiveSensorControlConfig;
  currentValue: any;
  onUpdateValue: (newValue: any) => void;
  /** Second independent quantity (e.g. DHT11 humidity), when configured. */
  secondaryValue?: any;
  onUpdateSecondaryValue?: (newValue: any) => void;
  /** Extra independent quantities (e.g. PIR hold time), by propertyKey. */
  extraValues?: Record<string, any>;
  onUpdateExtraValue?: (propertyKey: string, newValue: any) => void;
  /** Boolean physical state (e.g. PIR motionActive), when configured. */
  toggleValue?: boolean;
  onUpdateToggleValue?: (newValue: boolean) => void;
  variant?: 'canvas-overlay' | 'properties-panel';
  isSimulating?: boolean;
  /** Component definition id, so output readouts can show the REAL
   *  DO/AO voltages of threshold sensors instead of a generic
   *  slider-ratio voltage (which read backwards for flame/IR). */
  defId?: string;
  /** Live engine metrics for this component (doState, doVoltage,
   *  aoVoltage, outState, outVoltage, digitalOut, sigVoltage). */
  liveMetrics?: Record<string, any>;
}

export const InteractiveSensorControlWidget: React.FC<InteractiveSensorControlWidgetProps> = ({
  componentId,
  componentName,
  controlConfig,
  currentValue,
  onUpdateValue,
  secondaryValue,
  onUpdateSecondaryValue,
  extraValues,
  onUpdateExtraValue,
  toggleValue,
  onUpdateToggleValue,
  variant = 'canvas-overlay',
  isSimulating = false,
  defId,
  liveMetrics
}) => {
  const [sliderMode, setSliderMode] = useState<'physical' | 'digital'>('physical');
  // Canvas overlay: sits BESIDE the component (never covering it), can be
  // dragged anywhere and collapsed; stays visible while simulating.
  const [overlayOffset, setOverlayOffset] = useState({ x: 0, y: 0 });
  const [overlayCollapsed, setOverlayCollapsed] = useState(false);
  const dragRef = useRef<{ startX: number; startY: number; baseX: number; baseY: number } | null>(null);

  if (!controlConfig || !controlConfig.enabled) return null;

  const { widgetType, label, sliderConfig, secondarySliderConfig, extraSliders, toggleProperty, toggleConfig, numericalConfig, dropdownConfig, signalMapping } = controlConfig;
  // Multi-quantity physical sensors (PIR: distance/range/hold/motion) have
  // no meaningful ADC number; their OUT is a plain digital HIGH/LOW.
  const hideAdc = Boolean(extraSliders?.length || toggleProperty || defId === 'flame-sensor' || defId === 'ir-obstacle-sensor' || defId === 'sound-sensor-ky038' || defId === 'water-level-sensor' || defId === 'mq-gas-sensor');
  const secondaryDisplayValue = typeof secondaryValue === 'number'
    ? secondaryValue
    : secondarySliderConfig?.defaultValue;
  const outputs = calculateSensorSignalOutputs(controlConfig, currentValue);

  // REAL output voltages for threshold sensors. The generic widget maths
  // (slider ratio x 5V) reads backwards for flame/IR distance sensors:
  // flame far away showed "5.00V HIGH" while AO was really 0V and DO was
  // the 5V pin; flame close showed ~0V while AO was ~4.5V. Show the
  // actual DO (full 5V HIGH / 0V LOW) and AO pins, live from the engine
  // metrics when wired+powered, previewed from the sliders otherwise.
  const realOut = (() => {
    const m = liveMetrics || {};
    const cur = typeof currentValue === 'number' ? currentValue : undefined;
    const sec = typeof secondaryValue === 'number' ? secondaryValue : secondarySliderConfig?.defaultValue;
    const mk = (digitalLabel: string, high: boolean, analogLabel: string | undefined, analogVolts: number | undefined, note: string) => {
      const liveState = m.doState || m.outState || m.digitalOut;
      const liveDigV = m.doVoltage ?? m.outVoltage;
      const liveAnaV = m.aoVoltage ?? m.sigVoltage;
      return {
        digitalLabel,
        digitalState: (liveState === 'HIGH' || liveState === 'LOW' || liveState === 'OFF')
          ? liveState : (high ? 'HIGH' : 'LOW'),
        digitalVolts: typeof liveDigV === 'number' ? liveDigV : (high ? 5 : 0),
        analogLabel,
        analogVolts: typeof liveAnaV === 'number' ? liveAnaV : analogVolts,
        powered: liveState !== 'OFF' && m.powered !== 'no',
        note,
      };
    };
    switch (defId) {
      case 'flame-sensor': {
        const dist = cur ?? 25, range = sec ?? 50, det = dist <= range;
        return mk('DO', !det, 'AO', det ? Math.max(0, 1 - dist / range) * 5 : 0,
          det ? 'Flame detected: DO = LOW 0V, AO rises as flame gets closer' : 'No flame: DO = HIGH 5V, AO = 0V');
      }
      case 'ir-obstacle-sensor': {
        const dist = cur ?? 18, range = sec ?? 30, det = dist <= range;
        return mk('OUT', !det, undefined, undefined,
          det ? 'Obstacle inside range: OUT = LOW 0V' : 'Clear: OUT = HIGH 5V');
      }
      case 'sound-sensor-ky038': {
        const level = cur ?? 20, thr = sec ?? 60, loud = level >= thr;
        return mk('DO', loud, 'AO', level / 100 * 5,
          loud ? 'Loud (above threshold): DO = HIGH 5V' : 'Quiet (below threshold): DO = LOW 0V');
      }
      case 'water-level-sensor': {
        const level = cur ?? 40;
        return mk('DO', level >= 50, 'S (analog)', level / 100 * 5,
          level >= 50 ? 'Level above half: DO = HIGH 5V' : 'Level below half: DO = LOW 0V');
      }
      case 'mq-gas-sensor': {
        const ppm = cur ?? 120, thr = sec ?? 350;
        const warm = typeof m.warmupPercent === 'number' ? m.warmupPercent : 100;
        const alarm = m.alarm === 'yes' || (m.alarm === undefined && ppm >= thr);
        return mk('DO', !alarm, 'AO', Math.min(1000, ppm) / 1000 * 5,
          warm < 100 ? `Heater warming up ${warm}% — readings settle when ready`
            : alarm ? 'Gas at/above threshold: DO = LOW 0V (alarm), AO rises with ppm'
            : 'Safe air: DO = HIGH 5V, AO follows ppm');
      }
      case 'pir-sensor': {
        const high = typeof m.outVoltage === 'number' ? m.outVoltage > 2.5
          : Boolean(toggleValue) && (cur ?? 3) <= (sec ?? 5);
        return mk('OUT', high, undefined, undefined,
          high ? 'Motion inside range: OUT = HIGH 5V' : 'No motion in range: OUT = LOW 0V');
      }
      default: return null;
    }
  })();
  const realOutStrip = realOut && (
    <div className="mt-1.5 pt-1.5 border-t border-slate-800/80 space-y-1">
      <div className="flex items-center gap-1.5 font-mono text-[10px]">
        <span className={cn('flex-1 text-center px-1.5 py-1 rounded border font-bold',
          !realOut.powered ? 'bg-slate-900 border-slate-700 text-slate-400'
            : realOut.digitalState === 'HIGH' ? 'bg-emerald-950/70 border-emerald-700 text-emerald-300'
            : 'bg-slate-900 border-slate-700 text-slate-200')}>
          {realOut.digitalLabel} = {realOut.powered ? `${realOut.digitalState} · ${realOut.digitalVolts.toFixed(2)}V` : 'OFF — wire VCC+GND'}
        </span>
        {realOut.analogLabel && (
          <span className="flex-1 text-center px-1.5 py-1 rounded border font-bold bg-amber-950/50 border-amber-800 text-amber-300">
            {realOut.analogLabel} = {(realOut.analogVolts ?? 0).toFixed(2)}V
          </span>
        )}
      </div>
      <p className="text-[9px] text-slate-400 leading-snug">{realOut.note}</p>
    </div>
  );

  const adcMax = signalMapping?.adcResolution || 1023;
  const vScale = signalMapping?.voltageScale || 5.0;

  // Helper to convert ADC value (0 - adcMax) back to physical sensor value
  const handleAdcSliderChange = (newAdc: number) => {
    if (sliderConfig) {
      const ratio = Math.max(0, Math.min(1, newAdc / adcMax));
      const range = sliderConfig.maxValue - sliderConfig.minValue;
      let calculatedPhysical = sliderConfig.minValue + ratio * range;
      // Round to step precision
      if (sliderConfig.step) {
        calculatedPhysical = Math.round(calculatedPhysical / sliderConfig.step) * sliderConfig.step;
      }
      onUpdateValue(Number(calculatedPhysical.toFixed(2)));
    } else if (toggleConfig) {
      onUpdateValue(newAdc >= adcMax / 2);
    } else {
      onUpdateValue(newAdc);
    }
  };

  // Ultrasonic microsecond calculation helper
  const isUltrasonic = controlConfig.label?.toLowerCase().includes('ultrasonic') || 
                       signalMapping?.variableBindingName === 'distance' ||
                       componentId.includes('hc-sr04');
  const echoDurationUs = isUltrasonic && typeof currentValue === 'number' 
    ? Math.round(currentValue * 58.2) 
    : undefined;


  // Joystick: draggable stick pad (X = primary, Y = secondary joyY).
  const isJoystick = secondarySliderConfig?.propertyKey === 'joyY';
  const joyPad = isJoystick ? (() => {
    const jx = typeof currentValue === 'number' ? currentValue : 512;
    const jy = typeof secondaryValue === 'number' ? secondaryValue : 512;
    const setFromEvent = (e: React.PointerEvent<HTMLDivElement>) => {
      const rect = (e.currentTarget as HTMLDivElement).getBoundingClientRect();
      const fx = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
      const fy = Math.min(1, Math.max(0, (e.clientY - rect.top) / rect.height));
      onUpdateValue(Math.round(fx * 1023));
      onUpdateSecondaryValue?.(Math.round((1 - fy) * 1023));
    };
    return (
      <div className="flex items-center gap-3 py-1">
        <div
          className="relative w-24 h-24 shrink-0 rounded-full bg-slate-900 border-2 border-slate-700 cursor-crosshair touch-none"
          onPointerDown={(e) => { (e.currentTarget as HTMLDivElement).setPointerCapture(e.pointerId); setFromEvent(e); }}
          onPointerMove={(e) => { if (e.buttons) setFromEvent(e); }}
          title="Drag the stick"
        >
          <div className="absolute left-1/2 top-1 bottom-1 w-px bg-slate-700" />
          <div className="absolute top-1/2 left-1 right-1 h-px bg-slate-700" />
          <div
            className="absolute w-9 h-9 rounded-full bg-slate-700 border-2 border-orange-500 shadow-lg"
            style={{ left: `calc(${(jx / 1023) * 100}% - 18px)`, top: `calc(${((1023 - jy) / 1023) * 100}% - 18px)` }}
          />
        </div>
        <div className="text-[10px] font-mono text-slate-300 space-y-1">
          <div>X (VRx): <span className="text-emerald-400 font-bold">{Math.round(jx)}</span></div>
          <div>Y (VRy): <span className="text-cyan-300 font-bold">{Math.round(jy)}</span></div>
          <button
            type="button"
            onClick={() => { onUpdateValue(512); onUpdateSecondaryValue?.(512); }}
            className="px-2 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-200"
          >Centre X+Y</button>
          <div className="text-slate-500">Drag diagonally — X &amp; Y together</div>
        </div>
      </div>
    );
  })() : null;

  // ==========================================
  // VARIANT 1: COMPACT FLOATING OVERLAY ON CANVAS
  // ==========================================
  if (variant === 'canvas-overlay') {
    return (
      <div
        className={cn(
          "absolute left-[calc(100%+14px)] top-0 min-w-[260px] max-w-[320px] bg-slate-950/95 border border-sky-500/60 rounded-xl p-2.5 shadow-2xl backdrop-blur-md pointer-events-auto z-40 select-none",
          overlayCollapsed && "[&>*:not(:first-child)]:hidden"
        )}
        style={{ transform: `translate(${overlayOffset.x}px, ${overlayOffset.y}px)` }}
        onClick={(e) => e.stopPropagation()}
        onMouseDown={(e) => e.stopPropagation()}
      >
        {/* Header with Title and Mode Switcher */}
        <div
          className="flex items-center justify-between gap-1.5 mb-1.5 cursor-move touch-none"
          title="Drag to move this panel"
          onPointerDown={(e) => {
            dragRef.current = { startX: e.clientX, startY: e.clientY, baseX: overlayOffset.x, baseY: overlayOffset.y };
            (e.currentTarget as HTMLDivElement).setPointerCapture(e.pointerId);
          }}
          onPointerMove={(e) => {
            const d = dragRef.current;
            if (d && e.buttons) setOverlayOffset({ x: d.baseX + e.clientX - d.startX, y: d.baseY + e.clientY - d.startY });
          }}
          onPointerUp={() => { dragRef.current = null; }}
        >
          <div className="flex items-center gap-1.5 overflow-hidden">
            <span className="text-slate-500 text-[10px] shrink-0">⠿</span>
            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse shrink-0" />
            <span className="text-[10px] font-bold text-sky-300 truncate uppercase tracking-wider">
              {label || 'Sensor Digital Out'}
            </span>
            <button aria-label={overlayCollapsed ? 'Expand panel' : 'Collapse panel'}
              type="button"
              title={overlayCollapsed ? 'Expand panel' : 'Collapse panel'}
              onPointerDown={(e) => e.stopPropagation()}
              onClick={() => setOverlayCollapsed(!overlayCollapsed)}
              className="px-1.5 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 text-[10px] shrink-0"
            >{overlayCollapsed ? '▸' : '▾'}</button>
          </div>

          {/* Mode Switcher: Physical vs Digital ADC */}
          {!hideAdc && (<div className="flex items-center bg-slate-900 rounded-md p-0.5 border border-slate-800 text-[9px] shrink-0 font-mono">
            <button aria-label="Control physical measurement (cm, lux, °C)"
              type="button"
              onClick={() => setSliderMode('physical')}
              className={cn(
                "px-1.5 py-0.5 rounded transition-all font-semibold",
                sliderMode === 'physical' ? "bg-sky-500 text-white shadow-xs" : "text-slate-400 hover:text-white"
              )}
              title="Control physical measurement (cm, lux, °C)"
            >
              Phys
            </button>
            <button aria-label="Control direct digital integer (ADC 0-1023) into Arduino"
              type="button"
              onClick={() => setSliderMode('digital')}
              className={cn(
                "px-1.5 py-0.5 rounded transition-all font-semibold",
                sliderMode === 'digital' ? "bg-purple-600 text-white shadow-xs" : "text-slate-400 hover:text-white"
              )}
              title="Control direct digital integer (ADC 0-1023) into Arduino"
            >
              ADC #{outputs.adcValue}
            </button>
          </div>)}
        </div>

        {joyPad}
        {/* PRIMARY SLIDER: Swappable Physical or Digital ADC Mode */}
        {hideAdc || sliderMode === 'physical' ? (
          /* Physical Slider Mode */
          <div className="space-y-1">
            <div className="flex items-center justify-between text-[10px] font-mono">
              <span className="text-slate-400">{sliderConfig?.label || 'Sensor Reading'}:</span>
              <span className="text-emerald-400 font-bold bg-emerald-950/60 px-1 rounded border border-emerald-800/50">
                {outputs.displayValue}
              </span>
            </div>

            {sliderConfig && (
              <input aria-label={sliderConfig.label}
                type="range"
                min={sliderConfig.minValue}
                max={sliderConfig.maxValue}
                step={sliderConfig.step}
                value={typeof currentValue === 'number' ? currentValue : sliderConfig.defaultValue}
                onChange={(e) => onUpdateValue(parseFloat(e.target.value))}
                className="w-full h-1.5 bg-slate-800 rounded-lg appearance-none cursor-pointer accent-sky-400"
              />
            )}

            <div className="flex justify-between text-[8px] font-mono text-slate-500">
              <span>{sliderConfig?.minValue ?? 0} {sliderConfig?.unit}</span>
              {!hideAdc && <span className="text-sky-400 font-semibold">{outputs.outputVoltage.toFixed(2)}V</span>}
              <span>{sliderConfig?.maxValue ?? 100} {sliderConfig?.unit}</span>
            </div>
          </div>
        ) : (
          /* Direct Digital Number Slider Mode */
          <div className="space-y-1">
            <div className="flex items-center justify-between text-[10px] font-mono">
              <span className="text-purple-300 font-semibold flex items-center gap-1">
                <Binary className="w-3 h-3 text-purple-400" />
                Digital MCU Number:
              </span>
              <span className="text-purple-400 font-bold bg-purple-950/80 px-1.5 py-0.2 rounded border border-purple-800/60">
                ADC: {outputs.adcValue} / {adcMax}
              </span>
            </div>

            <input aria-label="Digital MCU number, ADC value"
              type="range"
              min="0"
              max={adcMax}
              step="1"
              value={outputs.adcValue}
              onChange={(e) => handleAdcSliderChange(parseInt(e.target.value))}
              className="w-full h-1.5 bg-purple-950/60 rounded-lg appearance-none cursor-pointer accent-purple-400"
            />

            <div className="flex justify-between text-[8px] font-mono text-purple-400/80">
              <span>0 (0.00V / LOW)</span>
              <span className="text-amber-400 font-semibold">{outputs.outputVoltage.toFixed(2)}V</span>
              <span>{adcMax} (5.00V / HIGH)</span>
            </div>
          </div>
        )}

        {/* SECOND INDEPENDENT SLIDER (e.g. DHT11 humidity %RH) */}
        {secondarySliderConfig && onUpdateSecondaryValue && (
          <div className="space-y-1 pt-1.5 mt-1.5 border-t border-slate-800/80">
            <div className="flex items-center justify-between text-[10px] font-mono">
              <span className="text-slate-400">{secondarySliderConfig.label}:</span>
              <span className="text-cyan-300 font-bold bg-cyan-950/60 px-1 rounded border border-cyan-800/50">
                {secondaryDisplayValue} {secondarySliderConfig.unit}
              </span>
            </div>
            <input
              type="range"
              aria-label={secondarySliderConfig.label}
              min={secondarySliderConfig.minValue}
              max={secondarySliderConfig.maxValue}
              step={secondarySliderConfig.step}
              value={secondaryDisplayValue}
              onChange={(e) => onUpdateSecondaryValue(parseFloat(e.target.value))}
              className="w-full h-1.5 bg-slate-800 rounded-lg appearance-none cursor-pointer accent-cyan-400"
            />
            <div className="flex justify-between text-[8px] font-mono text-slate-500">
              <span>{secondarySliderConfig.minValue} {secondarySliderConfig.unit}</span>
              {secondarySliderConfig.codeFunctionName && (
                <span className="text-cyan-400 font-semibold">{secondarySliderConfig.codeFunctionName}</span>
              )}
              <span>{secondarySliderConfig.maxValue} {secondarySliderConfig.unit}</span>
            </div>
          </div>
        )}

        {/* EXTRA INDEPENDENT SLIDERS (e.g. PIR hold time) */}
        {extraSliders?.map((cfg) => {
          const val = typeof extraValues?.[cfg.propertyKey] === 'number' ? extraValues[cfg.propertyKey] : cfg.defaultValue;
          return (
            <div key={cfg.propertyKey} className="space-y-1 pt-1.5 mt-1.5 border-t border-slate-800/80">
              <div className="flex items-center justify-between text-[10px] font-mono">
                <span className="text-slate-400">{cfg.label}:</span>
                <span className="text-amber-300 font-bold bg-amber-950/60 px-1 rounded border border-amber-800/50">{val} {cfg.unit}</span>
              </div>
              <input type="range" aria-label={cfg.label} min={cfg.minValue} max={cfg.maxValue} step={cfg.step} value={val}
                onChange={(e) => onUpdateExtraValue?.(cfg.propertyKey, parseFloat(e.target.value))}
                className="w-full h-1.5 bg-slate-800 rounded-lg appearance-none cursor-pointer accent-amber-400" />
              <div className="flex justify-between text-[8px] font-mono text-slate-500">
                <span>{cfg.minValue} {cfg.unit}</span><span>{cfg.maxValue} {cfg.unit}</span>
              </div>
            </div>
          );
        })}

        {/* BOOLEAN PHYSICAL STATE (e.g. PIR person motion) */}
        {toggleProperty && onUpdateToggleValue && (
          <div className="pt-1.5 mt-1.5 border-t border-slate-800/80">
            <button type="button" onClick={() => onUpdateToggleValue(!toggleValue)}
              className={cn("w-full py-1 px-2 rounded-lg text-[10px] font-bold transition-all flex items-center justify-center gap-1.5 shadow-xs cursor-pointer",
                toggleValue ? "bg-orange-600 text-white shadow-orange-500/30 ring-1 ring-orange-400" : "bg-slate-800 text-slate-400 hover:text-white")}>
              {toggleValue ? <ToggleRight className="w-3.5 h-3.5" /> : <ToggleLeft className="w-3.5 h-3.5" />}
              <span className="truncate">{toggleProperty.label}: {toggleValue ? toggleProperty.onLabel : toggleProperty.offLabel}</span>
            </button>
          </div>
        )}

        {/* Binary Toggle Alternative for Digital Sensors (PIR, Button) */}
        {widgetType === 'toggle' && toggleConfig && (
          <div className="pt-1">
            <button
              type="button"
              onClick={() => onUpdateValue(!currentValue)}
              className={cn(
                "w-full py-1 px-2 rounded-lg text-[10px] font-bold transition-all flex items-center justify-center gap-1.5 shadow-xs cursor-pointer",
                currentValue 
                  ? "bg-emerald-600 text-white shadow-emerald-500/30 ring-1 ring-emerald-400" 
                  : "bg-slate-800 text-slate-400 hover:text-white"
              )}
            >
              {currentValue ? <ToggleRight className="w-3.5 h-3.5" /> : <ToggleLeft className="w-3.5 h-3.5" />}
              <span className="truncate">
                {currentValue ? toggleConfig.highLabel : toggleConfig.lowLabel}
              </span>
            </button>
          </div>
        )}

        {realOut ? realOutStrip : (<>
        {/* Bottom Signal Telemetry Strip: Shows Exact Digital Number going to Arduino */}
        <div className="mt-1.5 pt-1.5 border-t border-slate-800/80 flex items-center justify-between text-[9px] font-mono">
          <span className="text-slate-400 flex items-center gap-1">
            <ArrowRight className="w-2.5 h-2.5 text-sky-400" />
            Pin {signalMapping?.targetPinId?.toUpperCase() || 'OUT'}
          </span>
          {echoDurationUs !== undefined && (
            <span className="text-indigo-300 font-semibold">{echoDurationUs} µs</span>
          )}
          <span className="text-amber-400 font-semibold">{outputs.outputVoltage.toFixed(2)}V</span>
          <span className="text-emerald-400 font-bold bg-slate-900 px-1 rounded border border-slate-800">
            {outputs.digitalValue === 1 ? 'HIGH (1)' : 'LOW (0)'}
          </span>
        </div>
        </>)}
      </div>
    );
  }

  // ==========================================
  // VARIANT 2: EXPANDED IN RIGHTSIDEBAR PROPERTIES PANEL
  // ==========================================
  return (
    <div className="space-y-3.5 bg-slate-950/80 border border-sky-950/80 rounded-xl p-3.5 shadow-sm">
      {/* Title & Status */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span className="p-1.5 rounded-lg bg-sky-500/10 text-sky-400">
            <Activity className="w-4 h-4" />
          </span>
          <div>
            <h4 className="text-xs font-bold text-white uppercase tracking-wider">
              {label || 'Sensor Calibration & Digital Output'}
            </h4>
            <span className="text-[10px] text-slate-400 font-mono">
              Target Pin: {signalMapping?.targetPinId?.toUpperCase() || 'OUT'} &bull; {signalMapping?.signalFormat?.replace('_', ' ').toUpperCase()}
            </span>
          </div>
        </div>

        <span className="text-xs font-mono font-bold text-emerald-400 bg-emerald-950/80 border border-emerald-800/80 px-2 py-0.5 rounded-lg">
          {outputs.displayValue}
        </span>
      </div>

      {joyPad}
      {/* 1. PHYSICAL SENSOR READING SLIDER */}
      {sliderConfig && (
        <div className="space-y-1.5 bg-slate-900/60 p-2.5 rounded-xl border border-slate-800/80">
          <div className="flex justify-between text-xs font-semibold text-slate-300">
            <span className="flex items-center gap-1.5">
              <Sliders className="w-3.5 h-3.5 text-sky-400" />
              {sliderConfig.label || 'Physical Measurement'}
            </span>
            <span className="text-sky-400 font-mono font-bold">
              {currentValue ?? sliderConfig.defaultValue} {sliderConfig.unit}
            </span>
          </div>
          <input aria-label={sliderConfig.label}
            type="range"
            min={sliderConfig.minValue}
            max={sliderConfig.maxValue}
            step={sliderConfig.step}
            value={typeof currentValue === 'number' ? currentValue : sliderConfig.defaultValue}
            onChange={(e) => onUpdateValue(parseFloat(e.target.value))}
            className="w-full h-2 bg-slate-800 rounded-lg appearance-none cursor-pointer accent-sky-400"
          />
          <div className="flex justify-between text-[10px] text-slate-500 font-mono">
            <span>{sliderConfig.minValue} {sliderConfig.unit}</span>
            <span className="text-slate-400">Step: {sliderConfig.step}</span>
            <span>{sliderConfig.maxValue} {sliderConfig.unit}</span>
          </div>
        </div>
      )}

      {/* 1b. SECOND INDEPENDENT PHYSICAL SLIDER (e.g. DHT11 humidity) */}
      {secondarySliderConfig && onUpdateSecondaryValue && (
        <div className="space-y-1.5 bg-slate-900/60 p-2.5 rounded-xl border border-cyan-900/50">
          <div className="flex justify-between text-xs font-semibold text-slate-300">
            <span className="flex items-center gap-1.5">
              <Sliders className="w-3.5 h-3.5 text-cyan-400" />
              {secondarySliderConfig.label}
              {secondarySliderConfig.codeFunctionName && (
                <span className="text-[10px] font-mono text-cyan-400">{secondarySliderConfig.codeFunctionName}</span>
              )}
            </span>
            <span className="text-cyan-300 font-mono font-bold">
              {secondaryDisplayValue} {secondarySliderConfig.unit}
            </span>
          </div>
          <input
            type="range"
            aria-label={secondarySliderConfig.label}
            min={secondarySliderConfig.minValue}
            max={secondarySliderConfig.maxValue}
            step={secondarySliderConfig.step}
            value={secondaryDisplayValue}
            onChange={(e) => onUpdateSecondaryValue(parseFloat(e.target.value))}
            className="w-full h-2 bg-slate-800 rounded-lg appearance-none cursor-pointer accent-cyan-400"
          />
          <div className="flex justify-between text-[10px] text-slate-500 font-mono">
            <span>{secondarySliderConfig.minValue} {secondarySliderConfig.unit}</span>
            <span className="text-slate-400">Step: {secondarySliderConfig.step}</span>
            <span>{secondarySliderConfig.maxValue} {secondarySliderConfig.unit}</span>
          </div>
        </div>
      )}

      {/* 2. DEDICATED DIGITAL NUMBER (ADC 0-1023 / VOLTAGE) SLIDER */}
      {!hideAdc && (<div className="space-y-2 bg-purple-950/30 p-2.5 rounded-xl border border-purple-900/40">
        <div className="flex items-center justify-between text-xs font-semibold text-purple-200">
          <span className="flex items-center gap-1.5">
            <Binary className="w-3.5 h-3.5 text-purple-400" />
            Digital Number into Arduino MCU
          </span>
          <span className="text-purple-400 font-mono font-bold bg-purple-950/80 border border-purple-800/60 px-2 py-0.5 rounded">
            ADC: {outputs.adcValue} / {adcMax}
          </span>
        </div>

        <input aria-label="Digital MCU number, ADC value"
          type="range"
          min="0"
          max={adcMax}
          step="1"
          value={outputs.adcValue}
          onChange={(e) => handleAdcSliderChange(parseInt(e.target.value))}
          className="w-full h-2 bg-purple-950/60 rounded-lg appearance-none cursor-pointer accent-purple-400"
        />

        {/* Quick Digital Preset Buttons */}
        <div className="grid grid-cols-5 gap-1 pt-1 font-mono text-[9px]">
          {[
            { label: '0 (0V)', val: 0 },
            { label: '256 (1.2V)', val: Math.round(adcMax * 0.25) },
            { label: '512 (2.5V)', val: Math.round(adcMax * 0.5) },
            { label: '768 (3.8V)', val: Math.round(adcMax * 0.75) },
            { label: '1023 (5V)', val: adcMax }
          ].map((preset) => (
            <button
              key={preset.label}
              type="button"
              onClick={() => handleAdcSliderChange(preset.val)}
              className={cn(
                "py-1 px-1 rounded border text-center transition-all cursor-pointer font-semibold truncate",
                Math.abs(outputs.adcValue - preset.val) <= 5
                  ? "bg-purple-600 text-white border-purple-400 shadow-xs"
                  : "bg-slate-900/80 text-purple-300 border-purple-900/60 hover:bg-purple-900/50 hover:text-white"
              )}
            >
              {preset.label}
            </button>
          ))}
        </div>
      </div>)}

      {/* EXTRA INDEPENDENT SLIDERS (e.g. PIR hold time) */}
      {extraSliders?.map((cfg) => {
        const val = typeof extraValues?.[cfg.propertyKey] === 'number' ? extraValues[cfg.propertyKey] : cfg.defaultValue;
        return (
          <div key={cfg.propertyKey} className="space-y-1.5 bg-slate-900/60 p-2.5 rounded-xl border border-amber-900/50">
            <div className="flex justify-between text-xs font-semibold text-slate-300">
              <span className="flex items-center gap-1.5"><Sliders className="w-3.5 h-3.5 text-amber-400" />{cfg.label}</span>
              <span className="text-amber-300 font-mono font-bold">{val} {cfg.unit}</span>
            </div>
            <input type="range" aria-label={cfg.label} min={cfg.minValue} max={cfg.maxValue} step={cfg.step} value={val}
              onChange={(e) => onUpdateExtraValue?.(cfg.propertyKey, parseFloat(e.target.value))}
              className="w-full h-2 bg-slate-800 rounded-lg appearance-none cursor-pointer accent-amber-400" />
            <div className="flex justify-between text-[10px] text-slate-500 font-mono">
              <span>{cfg.minValue} {cfg.unit}</span><span className="text-slate-400">Step: {cfg.step}</span><span>{cfg.maxValue} {cfg.unit}</span>
            </div>
          </div>
        );
      })}

      {/* BOOLEAN PHYSICAL STATE (e.g. PIR person motion) */}
      {toggleProperty && onUpdateToggleValue && (
        <div className="space-y-2 pt-1">
          <label className="block text-xs font-semibold text-slate-300">{toggleProperty.label}</label>
          <div className="grid grid-cols-2 gap-2">
            <button type="button" onClick={() => onUpdateToggleValue(false)}
              className={cn("py-2 px-3 rounded-lg border text-xs font-bold transition-all cursor-pointer",
                !toggleValue ? "bg-slate-800 border-slate-600 text-white shadow-xs" : "bg-slate-950 border-slate-800 text-slate-500 hover:text-slate-300")}>
              {toggleProperty.offLabel}
            </button>
            <button type="button" onClick={() => onUpdateToggleValue(true)}
              className={cn("py-2 px-3 rounded-lg border text-xs font-bold transition-all cursor-pointer",
                toggleValue ? "bg-orange-600 border-orange-500 text-white shadow-md shadow-orange-600/30" : "bg-slate-950 border-slate-800 text-slate-500 hover:text-slate-300")}>
              {toggleProperty.onLabel}
            </button>
          </div>
        </div>
      )}

      {/* Binary / Digital Switch Alternative */}
      {widgetType === 'toggle' && toggleConfig && (
        <div className="space-y-2 pt-1">
          <label className="block text-xs font-semibold text-slate-300">
            Digital Binary Logic State
          </label>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => onUpdateValue(false)}
              className={cn(
                "py-2 px-3 rounded-lg border text-xs font-bold transition-all cursor-pointer",
                !currentValue
                  ? "bg-slate-800 border-slate-600 text-white shadow-xs"
                  : "bg-slate-950 border-slate-800 text-slate-500 hover:text-slate-300"
              )}
            >
              {toggleConfig.lowLabel || 'Idle / LOW (0)'}
            </button>
            <button
              type="button"
              onClick={() => onUpdateValue(true)}
              className={cn(
                "py-2 px-3 rounded-lg border text-xs font-bold transition-all cursor-pointer",
                currentValue
                  ? "bg-emerald-600 border-emerald-500 text-white shadow-md shadow-emerald-600/30"
                  : "bg-slate-950 border-slate-800 text-slate-500 hover:text-slate-300"
              )}
            >
              {toggleConfig.highLabel || 'Active / HIGH (1)'}
            </button>
          </div>
        </div>
      )}

      {realOut && realOutStrip}
      {/* Real-time Hardware Pin Signal Telemetry Grid */}
      {!realOut && (<div className="grid grid-cols-4 gap-1.5 pt-1 text-center font-mono">
        <div className="bg-slate-900/90 border border-slate-800 rounded-lg p-2">
          <span className="text-[9px] text-slate-500 block uppercase">Voltage</span>
          <span className="text-xs font-bold text-amber-400">{outputs.outputVoltage.toFixed(2)} V</span>
        </div>
        <div className="bg-slate-900/90 border border-slate-800 rounded-lg p-2">
          <span className="text-[9px] text-slate-500 block uppercase">ADC Code</span>
          <span className="text-xs font-bold text-purple-400">{outputs.adcValue}</span>
        </div>
        <div className="bg-slate-900/90 border border-slate-800 rounded-lg p-2">
          <span className="text-[9px] text-slate-500 block uppercase">Logic</span>
          <span className={cn("text-xs font-bold", outputs.digitalValue === 1 ? "text-emerald-400" : "text-slate-400")}>
            {outputs.digitalValue === 1 ? 'HIGH (1)' : 'LOW (0)'}
          </span>
        </div>
        <div className="bg-slate-900/90 border border-slate-800 rounded-lg p-2">
          <span className="text-[9px] text-slate-500 block uppercase">
            {echoDurationUs !== undefined ? 'Echo µs' : 'Hex Reg'}
          </span>
          <span className="text-xs font-bold text-sky-400 truncate">
            {echoDurationUs !== undefined 
              ? `${echoDurationUs}µs` 
              : `0x${outputs.adcValue.toString(16).toUpperCase().padStart(3, '0')}`
            }
          </span>
        </div>
      </div>)}

      {/* Code Loop Integration Note */}
      {signalMapping?.codeFunctionName && (
        <div className="text-[11px] font-mono text-slate-400 bg-slate-900/60 p-2 rounded-lg border border-slate-800/80 flex items-center justify-between">
          <span className="text-sky-400 font-semibold">C++ Binding:</span>
          <span className="text-white truncate font-bold">{signalMapping.codeFunctionName}</span>
        </div>
      )}
    </div>
  );
};
