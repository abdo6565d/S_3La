import React, { useState } from 'react';
import { 
  Sliders, ToggleLeft, ToggleRight, Hash, ListFilter, Zap, Cpu,
  Check, AlertCircle, Sparkles, Play, Activity, HelpCircle, Plus, Trash2, ArrowRight
} from 'lucide-react';
import { 
  InteractiveSensorControlConfig, 
  SensorControlWidgetType, 
  DataSignalMappingType, 
  AdminComponentPin,
  DropdownStateOption
} from '../../types/adminComponent';
import { calculateSensorSignalOutputs } from '../../lib/adminComponentStore';
import { cn } from '../../lib/utils';

interface SensorInputControlConfiguratorProps {
  pins: AdminComponentPin[];
  config: InteractiveSensorControlConfig;
  onChange: (newConfig: InteractiveSensorControlConfig) => void;
  operatingVoltage?: string;
}

export const SensorInputControlConfigurator: React.FC<SensorInputControlConfiguratorProps> = ({
  pins,
  config,
  onChange,
  operatingVoltage = '5V'
}) => {
  // Local test value for live interactive preview in admin
  const [testValue, setTestValue] = useState<any>(() => {
    if (config.widgetType === 'slider') return config.sliderConfig?.defaultValue ?? 25;
    if (config.widgetType === 'toggle') return config.toggleConfig?.defaultState ?? false;
    if (config.widgetType === 'numerical') return config.numericalConfig?.defaultValue ?? 10;
    if (config.widgetType === 'dropdown') return config.dropdownConfig?.defaultOptionId ?? config.dropdownConfig?.options?.[0]?.id ?? '';
    return 0;
  });

  // Calculate live preview outputs
  const liveOutputs = calculateSensorSignalOutputs(config, testValue);

  // Suggested output pins
  const outputPins = pins.filter(p => 
    p.type === 'digital_out' || 
    p.type === 'analog_in' || 
    p.type === 'communication' ||
    p.name.toLowerCase().includes('out') ||
    p.name.toLowerCase().includes('sig') ||
    p.name.toLowerCase().includes('dat') ||
    p.name.toLowerCase().includes('echo')
  );

  const fallbackPins = outputPins.length > 0 ? outputPins : pins;

  const handleToggleEnabled = (enabled: boolean) => {
    onChange({
      ...config,
      enabled
    });
  };

  const handleSelectWidgetType = (widgetType: SensorControlWidgetType) => {
    let nextConfig: InteractiveSensorControlConfig = {
      ...config,
      widgetType,
      enabled: widgetType !== 'none'
    };

    // Ensure default sub-configs exist
    if (widgetType === 'slider' && !nextConfig.sliderConfig) {
      nextConfig.sliderConfig = {
        minValue: 0,
        maxValue: 100,
        defaultValue: 25,
        step: 1,
        unit: 'cm'
      };
      setTestValue(25);
    } else if (widgetType === 'toggle' && !nextConfig.toggleConfig) {
      nextConfig.toggleConfig = {
        activeState: 'HIGH',
        highLabel: 'Active / Triggered',
        lowLabel: 'Idle / Standby',
        defaultState: false
      };
      setTestValue(false);
    } else if (widgetType === 'numerical' && !nextConfig.numericalConfig) {
      nextConfig.numericalConfig = {
        minValue: 0,
        maxValue: 1000,
        defaultValue: 100,
        step: 5,
        unit: 'Lux',
        precision: 0
      };
      setTestValue(100);
    } else if (widgetType === 'dropdown' && (!nextConfig.dropdownConfig || nextConfig.dropdownConfig.options.length === 0)) {
      nextConfig.dropdownConfig = {
        options: [
          { id: 'state-low', label: 'Low Level (Normal)', value: 50, outputVoltage: 0.8, digitalState: 'LOW' },
          { id: 'state-med', label: 'Medium Level (Warning)', value: 300, outputVoltage: 2.5, digitalState: 'HIGH' },
          { id: 'state-high', label: 'High Level (Critical)', value: 850, outputVoltage: 4.8, digitalState: 'HIGH' }
        ],
        defaultOptionId: 'state-low'
      };
      setTestValue('state-low');
    }

    onChange(nextConfig);
  };

  const handleUpdateSlider = (patch: Partial<NonNullable<InteractiveSensorControlConfig['sliderConfig']>>) => {
    if (!config.sliderConfig) return;
    const updated = { ...config.sliderConfig, ...patch };
    onChange({
      ...config,
      sliderConfig: updated
    });
    if (patch.defaultValue !== undefined) setTestValue(patch.defaultValue);
  };

  const handleUpdateToggle = (patch: Partial<NonNullable<InteractiveSensorControlConfig['toggleConfig']>>) => {
    if (!config.toggleConfig) return;
    const updated = { ...config.toggleConfig, ...patch };
    onChange({
      ...config,
      toggleConfig: updated
    });
    if (patch.defaultState !== undefined) setTestValue(patch.defaultState);
  };

  const handleUpdateNumerical = (patch: Partial<NonNullable<InteractiveSensorControlConfig['numericalConfig']>>) => {
    if (!config.numericalConfig) return;
    const updated = { ...config.numericalConfig, ...patch };
    onChange({
      ...config,
      numericalConfig: updated
    });
    if (patch.defaultValue !== undefined) setTestValue(patch.defaultValue);
  };

  const handleAddDropdownOption = () => {
    if (!config.dropdownConfig) return;
    const newId = `opt-${Date.now()}`;
    const newOption: DropdownStateOption = {
      id: newId,
      label: `State ${config.dropdownConfig.options.length + 1}`,
      value: config.dropdownConfig.options.length * 200,
      outputVoltage: Math.min(5.0, config.dropdownConfig.options.length * 1.5),
      digitalState: 'HIGH'
    };
    onChange({
      ...config,
      dropdownConfig: {
        ...config.dropdownConfig,
        options: [...config.dropdownConfig.options, newOption]
      }
    });
  };

  const handleUpdateDropdownOption = (optId: string, patch: Partial<DropdownStateOption>) => {
    if (!config.dropdownConfig) return;
    const updatedOptions = config.dropdownConfig.options.map(opt => 
      opt.id === optId ? { ...opt, ...patch } : opt
    );
    onChange({
      ...config,
      dropdownConfig: {
        ...config.dropdownConfig,
        options: updatedOptions
      }
    });
  };

  const handleRemoveDropdownOption = (optId: string) => {
    if (!config.dropdownConfig || config.dropdownConfig.options.length <= 1) return;
    const updatedOptions = config.dropdownConfig.options.filter(opt => opt.id !== optId);
    const newDefault = config.dropdownConfig.defaultOptionId === optId 
      ? updatedOptions[0]?.id || '' 
      : config.dropdownConfig.defaultOptionId;
    onChange({
      ...config,
      dropdownConfig: {
        options: updatedOptions,
        defaultOptionId: newDefault
      }
    });
    if (testValue === optId) setTestValue(newDefault);
  };

  const handleUpdateSignalMapping = (patch: Partial<InteractiveSensorControlConfig['signalMapping']>) => {
    onChange({
      ...config,
      signalMapping: {
        ...config.signalMapping,
        ...patch
      }
    });
  };

  return (
    <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 space-y-4 shadow-sm">
      {/* Header & Master Toggle */}
      <div className="flex items-start justify-between gap-3 pb-3 border-b border-slate-800">
        <div>
          <div className="flex items-center gap-2">
            <span className="p-1 rounded-lg bg-emerald-500/10 text-emerald-400">
              <Activity className="w-4 h-4" />
            </span>
            <h3 className="font-bold text-xs text-white uppercase tracking-wider">
              Interactive Simulation Control &amp; Signal Mapping
            </h3>
          </div>
          <p className="text-[11px] text-slate-400 mt-1">
            Specify how this sensor receives, simulates, and streams data into circuit pins and microcontroller loops during live simulation.
          </p>
        </div>

        <label className="relative inline-flex items-center cursor-pointer select-none">
          <input
            type="checkbox"
            checked={config.enabled}
            onChange={(e) => handleToggleEnabled(e.target.checked)}
            className="sr-only peer"
          />
          <div className="w-9 h-5 bg-slate-800 peer-focus:outline-hidden rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-emerald-500"></div>
          <span className="ml-2 text-xs font-semibold text-slate-300">
            {config.enabled ? 'Enabled' : 'Disabled'}
          </span>
        </label>
      </div>

      {config.enabled && (
        <div className="space-y-4">
          {/* 1. Control Widget Selector */}
          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-1.5">
              1. Choose Sensor Interactive Control Widget Type *
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {/* Option A: Slider */}
              <button
                type="button"
                onClick={() => handleSelectWidgetType('slider')}
                className={cn(
                  "p-2.5 rounded-xl border text-left transition-all flex flex-col justify-between",
                  config.widgetType === 'slider'
                    ? "bg-sky-500/15 border-sky-500 text-sky-200 ring-1 ring-sky-500/50 shadow-sm"
                    : "bg-slate-950/60 border-slate-800 text-slate-400 hover:border-slate-700 hover:text-slate-200"
                )}
              >
                <div className="flex items-center justify-between mb-1.5">
                  <Sliders className="w-4 h-4 text-sky-400" />
                  {config.widgetType === 'slider' && <Check className="w-3.5 h-3.5 text-sky-400" />}
                </div>
                <div>
                  <div className="text-xs font-bold text-white">Slider / Range</div>
                  <div className="text-[10px] text-slate-400 mt-0.5 line-clamp-1">Continuous analog/digital</div>
                </div>
              </button>

              {/* Option B: Toggle Switch */}
              <button
                type="button"
                onClick={() => handleSelectWidgetType('toggle')}
                className={cn(
                  "p-2.5 rounded-xl border text-left transition-all flex flex-col justify-between",
                  config.widgetType === 'toggle'
                    ? "bg-emerald-500/15 border-emerald-500 text-emerald-200 ring-1 ring-emerald-500/50 shadow-sm"
                    : "bg-slate-950/60 border-slate-800 text-slate-400 hover:border-slate-700 hover:text-slate-200"
                )}
              >
                <div className="flex items-center justify-between mb-1.5">
                  <ToggleRight className="w-4 h-4 text-emerald-400" />
                  {config.widgetType === 'toggle' && <Check className="w-3.5 h-3.5 text-emerald-400" />}
                </div>
                <div>
                  <div className="text-xs font-bold text-white">Toggle Switch</div>
                  <div className="text-[10px] text-slate-400 mt-0.5 line-clamp-1">Binary HIGH / LOW state</div>
                </div>
              </button>

              {/* Option C: Numerical Input */}
              <button
                type="button"
                onClick={() => handleSelectWidgetType('numerical')}
                className={cn(
                  "p-2.5 rounded-xl border text-left transition-all flex flex-col justify-between",
                  config.widgetType === 'numerical'
                    ? "bg-amber-500/15 border-amber-500 text-amber-200 ring-1 ring-amber-500/50 shadow-sm"
                    : "bg-slate-950/60 border-slate-800 text-slate-400 hover:border-slate-700 hover:text-slate-200"
                )}
              >
                <div className="flex items-center justify-between mb-1.5">
                  <Hash className="w-4 h-4 text-amber-400" />
                  {config.widgetType === 'numerical' && <Check className="w-3.5 h-3.5 text-amber-400" />}
                </div>
                <div>
                  <div className="text-xs font-bold text-white">Numerical Input</div>
                  <div className="text-[10px] text-slate-400 mt-0.5 line-clamp-1">Direct float / integer</div>
                </div>
              </button>

              {/* Option D: Custom State Dropdown */}
              <button
                type="button"
                onClick={() => handleSelectWidgetType('dropdown')}
                className={cn(
                  "p-2.5 rounded-xl border text-left transition-all flex flex-col justify-between",
                  config.widgetType === 'dropdown'
                    ? "bg-purple-500/15 border-purple-500 text-purple-200 ring-1 ring-purple-500/50 shadow-sm"
                    : "bg-slate-950/60 border-slate-800 text-slate-400 hover:border-slate-700 hover:text-slate-200"
                )}
              >
                <div className="flex items-center justify-between mb-1.5">
                  <ListFilter className="w-4 h-4 text-purple-400" />
                  {config.widgetType === 'dropdown' && <Check className="w-3.5 h-3.5 text-purple-400" />}
                </div>
                <div>
                  <div className="text-xs font-bold text-white">State Dropdown</div>
                  <div className="text-[10px] text-slate-400 mt-0.5 line-clamp-1">Discrete multi-states</div>
                </div>
              </button>
            </div>
          </div>

          {/* Widget Label & Description */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <div>
              <label className="block text-slate-300 font-semibold mb-1">
                Control Widget Label *
              </label>
              <input
                type="text"
                value={config.label}
                onChange={(e) => onChange({ ...config, label: e.target.value })}
                placeholder="e.g. Distance Sensor Knob, PIR Motion, Gas Level"
                className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-1.5 text-white focus:border-sky-500"
              />
            </div>
            <div>
              <label className="block text-slate-300 font-semibold mb-1">
                Widget Purpose / Hint
              </label>
              <input
                type="text"
                value={config.description || ''}
                onChange={(e) => onChange({ ...config, description: e.target.value })}
                placeholder="e.g. Move slider to simulate distance in centimeters"
                className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-1.5 text-white focus:border-sky-500"
              />
            </div>
          </div>

          {/* Detailed Config Panels by Widget Type */}
          {/* A. SLIDER CONFIG */}
          {config.widgetType === 'slider' && config.sliderConfig && (
            <div className="bg-slate-950/70 border border-slate-800 rounded-xl p-3.5 space-y-3">
              <div className="text-xs font-bold text-sky-400 flex items-center gap-1.5">
                <Sliders className="w-3.5 h-3.5" />
                <span>Slider Parameters Configuration</span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 text-xs">
                <div>
                  <label className="block text-slate-400 mb-1">Min Value</label>
                  <input
                    type="number"
                    value={config.sliderConfig.minValue}
                    onChange={(e) => handleUpdateSlider({ minValue: parseFloat(e.target.value) || 0 })}
                    className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2 py-1 text-white font-mono"
                  />
                </div>
                <div>
                  <label className="block text-slate-400 mb-1">Max Value</label>
                  <input
                    type="number"
                    value={config.sliderConfig.maxValue}
                    onChange={(e) => handleUpdateSlider({ maxValue: parseFloat(e.target.value) || 100 })}
                    className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2 py-1 text-white font-mono"
                  />
                </div>
                <div>
                  <label className="block text-slate-400 mb-1">Default Value</label>
                  <input
                    type="number"
                    value={config.sliderConfig.defaultValue}
                    onChange={(e) => handleUpdateSlider({ defaultValue: parseFloat(e.target.value) || 0 })}
                    className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2 py-1 text-white font-mono"
                  />
                </div>
                <div>
                  <label className="block text-slate-400 mb-1">Step Size</label>
                  <input
                    type="number"
                    step="0.1"
                    value={config.sliderConfig.step}
                    onChange={(e) => handleUpdateSlider({ step: parseFloat(e.target.value) || 1 })}
                    className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2 py-1 text-white font-mono"
                  />
                </div>
                <div>
                  <label className="block text-slate-400 mb-1">Unit Label</label>
                  <input
                    type="text"
                    value={config.sliderConfig.unit}
                    onChange={(e) => handleUpdateSlider({ unit: e.target.value })}
                    placeholder="e.g. cm, °C, Lux, %"
                    className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2 py-1 text-white font-mono"
                  />
                </div>
              </div>
            </div>
          )}

          {/* B. TOGGLE CONFIG */}
          {config.widgetType === 'toggle' && config.toggleConfig && (
            <div className="bg-slate-950/70 border border-slate-800 rounded-xl p-3.5 space-y-3">
              <div className="text-xs font-bold text-emerald-400 flex items-center gap-1.5">
                <ToggleRight className="w-3.5 h-3.5" />
                <span>Digital Toggle Switch Parameters</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                <div>
                  <label className="block text-slate-400 mb-1">Active Output Voltage</label>
                  <select
                    value={config.toggleConfig.activeState}
                    onChange={(e) => handleUpdateToggle({ activeState: e.target.value as 'HIGH' | 'LOW' })}
                    className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-white"
                  >
                    <option value="HIGH">Active = HIGH (1 / VCC 5V)</option>
                    <option value="LOW">Active = LOW (0 / GND 0V)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-slate-400 mb-1">Active (HIGH) State Label</label>
                  <input
                    type="text"
                    value={config.toggleConfig.highLabel}
                    onChange={(e) => handleUpdateToggle({ highLabel: e.target.value })}
                    placeholder="e.g. Motion Detected, Pressed"
                    className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1 text-white"
                  />
                </div>
                <div>
                  <label className="block text-slate-400 mb-1">Idle (LOW) State Label</label>
                  <input
                    type="text"
                    value={config.toggleConfig.lowLabel}
                    onChange={(e) => handleUpdateToggle({ lowLabel: e.target.value })}
                    placeholder="e.g. No Motion, Released"
                    className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1 text-white"
                  />
                </div>
              </div>
            </div>
          )}

          {/* C. NUMERICAL CONFIG */}
          {config.widgetType === 'numerical' && config.numericalConfig && (
            <div className="bg-slate-950/70 border border-slate-800 rounded-xl p-3.5 space-y-3">
              <div className="text-xs font-bold text-amber-400 flex items-center gap-1.5">
                <Hash className="w-3.5 h-3.5" />
                <span>Numerical Input Parameters</span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 text-xs">
                <div>
                  <label className="block text-slate-400 mb-1">Min Value</label>
                  <input
                    type="number"
                    value={config.numericalConfig.minValue}
                    onChange={(e) => handleUpdateNumerical({ minValue: parseFloat(e.target.value) || 0 })}
                    className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2 py-1 text-white font-mono"
                  />
                </div>
                <div>
                  <label className="block text-slate-400 mb-1">Max Value</label>
                  <input
                    type="number"
                    value={config.numericalConfig.maxValue}
                    onChange={(e) => handleUpdateNumerical({ maxValue: parseFloat(e.target.value) || 1000 })}
                    className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2 py-1 text-white font-mono"
                  />
                </div>
                <div>
                  <label className="block text-slate-400 mb-1">Default</label>
                  <input
                    type="number"
                    value={config.numericalConfig.defaultValue}
                    onChange={(e) => handleUpdateNumerical({ defaultValue: parseFloat(e.target.value) || 0 })}
                    className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2 py-1 text-white font-mono"
                  />
                </div>
                <div>
                  <label className="block text-slate-400 mb-1">Step</label>
                  <input
                    type="number"
                    step="0.1"
                    value={config.numericalConfig.step}
                    onChange={(e) => handleUpdateNumerical({ step: parseFloat(e.target.value) || 1 })}
                    className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2 py-1 text-white font-mono"
                  />
                </div>
                <div>
                  <label className="block text-slate-400 mb-1">Unit</label>
                  <input
                    type="text"
                    value={config.numericalConfig.unit}
                    onChange={(e) => handleUpdateNumerical({ unit: e.target.value })}
                    placeholder="e.g. Lux, ppm, kg"
                    className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2 py-1 text-white font-mono"
                  />
                </div>
              </div>
            </div>
          )}

          {/* D. DROPDOWN STATES CONFIG */}
          {config.widgetType === 'dropdown' && config.dropdownConfig && (
            <div className="bg-slate-950/70 border border-slate-800 rounded-xl p-3.5 space-y-3">
              <div className="flex items-center justify-between">
                <div className="text-xs font-bold text-purple-400 flex items-center gap-1.5">
                  <ListFilter className="w-3.5 h-3.5" />
                  <span>Discrete State Options Configuration</span>
                </div>
                <button
                  type="button"
                  onClick={handleAddDropdownOption}
                  className="px-2.5 py-1 rounded-lg bg-purple-600/30 hover:bg-purple-600/50 text-purple-300 text-[11px] font-semibold flex items-center gap-1"
                >
                  <Plus className="w-3 h-3" />
                  <span>Add State Option</span>
                </button>
              </div>

              <div className="space-y-2">
                {config.dropdownConfig.options.map((opt, idx) => (
                  <div
                    key={opt.id}
                    className="grid grid-cols-12 gap-2 items-center bg-slate-900/90 border border-slate-800 p-2 rounded-lg text-xs"
                  >
                    <div className="col-span-4">
                      <label className="text-[10px] text-slate-500 block mb-0.5">Label</label>
                      <input
                        type="text"
                        value={opt.label}
                        onChange={(e) => handleUpdateDropdownOption(opt.id, { label: e.target.value })}
                        placeholder="State label"
                        className="w-full bg-slate-950 border border-slate-700 rounded px-2 py-1 text-white text-xs"
                      />
                    </div>
                    <div className="col-span-3">
                      <label className="text-[10px] text-slate-500 block mb-0.5">Numeric / Value</label>
                      <input
                        type="number"
                        value={opt.value}
                        onChange={(e) => handleUpdateDropdownOption(opt.id, { value: parseFloat(e.target.value) || 0 })}
                        className="w-full bg-slate-950 border border-slate-700 rounded px-2 py-1 text-white text-xs font-mono"
                      />
                    </div>
                    <div className="col-span-2">
                      <label className="text-[10px] text-slate-500 block mb-0.5">Volts (0-5V)</label>
                      <input
                        type="number"
                        step="0.1"
                        min="0"
                        max="5"
                        value={opt.outputVoltage}
                        onChange={(e) => handleUpdateDropdownOption(opt.id, { outputVoltage: parseFloat(e.target.value) || 0 })}
                        className="w-full bg-slate-950 border border-slate-700 rounded px-2 py-1 text-white text-xs font-mono"
                      />
                    </div>
                    <div className="col-span-2">
                      <label className="text-[10px] text-slate-500 block mb-0.5">Digital</label>
                      <select
                        value={opt.digitalState}
                        onChange={(e) => handleUpdateDropdownOption(opt.id, { digitalState: e.target.value as 'HIGH' | 'LOW' })}
                        className="w-full bg-slate-950 border border-slate-700 rounded px-1.5 py-1 text-white text-xs"
                      >
                        <option value="LOW">LOW (0)</option>
                        <option value="HIGH">HIGH (1)</option>
                      </select>
                    </div>
                    <div className="col-span-1 text-center pt-3.5">
                      <button
                        type="button"
                        onClick={() => handleRemoveDropdownOption(opt.id)}
                        disabled={config.dropdownConfig?.options.length === 1}
                        className="text-slate-500 hover:text-rose-400 disabled:opacity-30 transition-colors"
                        title="Delete state option"
                      >
                        <Trash2 className="w-3.5 h-3.5 mx-auto" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* 2. DATA SIGNAL MAPPING SECTION */}
          <div className="bg-slate-950/70 border border-slate-800 rounded-xl p-3.5 space-y-3">
            <div className="text-xs font-bold text-indigo-400 flex items-center gap-1.5">
              <Zap className="w-3.5 h-3.5" />
              <span>2. Data Signal Mapping Logic (Pin &amp; Microcontroller Binding)</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              {/* Target Pin Selection */}
              <div>
                <label className="block text-slate-300 font-semibold mb-1">
                  Target Sensor Output Pin *
                </label>
                <select
                  value={config.signalMapping.targetPinId}
                  onChange={(e) => handleUpdateSignalMapping({ targetPinId: e.target.value })}
                  className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-white font-mono"
                >
                  {fallbackPins.length === 0 ? (
                    <option value="pin-out">Default Pin: OUT / SIG</option>
                  ) : (
                    fallbackPins.map(p => (
                      <option key={p.id} value={p.id}>
                        {p.name} ({p.type}) {p.label ? `- ${p.label}` : ''}
                      </option>
                    ))
                  )}
                </select>
                <span className="text-[10px] text-slate-500 block mt-0.5">
                  Voltage and data will be driven onto this pin terminal during simulation.
                </span>
              </div>

              {/* Data Signal Format */}
              <div>
                <label className="block text-slate-300 font-semibold mb-1">
                  Data Signal Format *
                </label>
                <select
                  value={config.signalMapping.signalFormat}
                  onChange={(e) => handleUpdateSignalMapping({ signalFormat: e.target.value as DataSignalMappingType })}
                  className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-white"
                >
                  <option value="calculated_digital">Calculated Digital Reading (readDistance(), temp)</option>
                  <option value="raw_analog">Raw Analog Reading (0-1023 / 0-4095 ADC)</option>
                  <option value="signal_state">Signal State (HIGH/LOW logic voltage)</option>
                </select>
                <span className="text-[10px] text-slate-500 block mt-0.5">
                  How Arduino / MCU code reads the incoming signal stream.
                </span>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs pt-1">
              <div>
                <label className="block text-slate-300 font-semibold mb-1">
                  ADC Resolution (ADC Bits)
                </label>
                <select
                  value={config.signalMapping.adcResolution}
                  onChange={(e) => handleUpdateSignalMapping({ adcResolution: parseInt(e.target.value) as 1023 | 4095 })}
                  className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-white font-mono"
                >
                  <option value="1023">10-bit ADC (Arduino Uno 0 - 1023)</option>
                  <option value="4095">12-bit ADC (ESP32 0 - 4095)</option>
                </select>
              </div>

              <div>
                <label className="block text-slate-300 font-semibold mb-1">
                  Max Output Voltage Scale
                </label>
                <select
                  value={config.signalMapping.voltageScale}
                  onChange={(e) => handleUpdateSignalMapping({ voltageScale: parseFloat(e.target.value) || 5.0 })}
                  className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-white font-mono"
                >
                  <option value="5.0">5.0V DC (Standard TTL)</option>
                  <option value="3.3">3.3V DC (Low-Power CMOS)</option>
                </select>
              </div>

              <div>
                <label className="block text-slate-300 font-semibold mb-1">
                  Code Read Function / Variable
                </label>
                <input
                  type="text"
                  value={config.signalMapping.codeFunctionName || ''}
                  onChange={(e) => handleUpdateSignalMapping({ codeFunctionName: e.target.value })}
                  placeholder="e.g. readDistance(), analogRead()"
                  className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-white font-mono text-xs"
                />
              </div>
            </div>
          </div>

          {/* 3. LIVE INTERACTIVE SIMULATION PREVIEW & TEST HARNESS */}
          <div className="bg-slate-950 border border-indigo-950/80 rounded-xl p-3.5 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                <span className="text-xs font-bold text-white uppercase tracking-wider">
                  Live Control Preview &amp; Signal Telemetry
                </span>
              </div>
              <span className="text-[10px] text-slate-400 font-mono">
                Real-Time Physics Test
              </span>
            </div>

            {/* Render the actual interactive widget */}
            <div className="p-3 bg-slate-900/90 border border-slate-800 rounded-lg space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-slate-200">{config.label}</span>
                <span className="font-mono text-sky-400 font-bold bg-sky-950/60 px-2 py-0.5 rounded border border-sky-800/60">
                  {liveOutputs.displayValue}
                </span>
              </div>

              {/* Slider widget */}
              {config.widgetType === 'slider' && config.sliderConfig && (
                <div className="space-y-1">
                  <input
                    type="range"
                    min={config.sliderConfig.minValue}
                    max={config.sliderConfig.maxValue}
                    step={config.sliderConfig.step}
                    value={typeof testValue === 'number' ? testValue : config.sliderConfig.defaultValue}
                    onChange={(e) => setTestValue(parseFloat(e.target.value))}
                    className="w-full accent-sky-500 cursor-pointer"
                  />
                  <div className="flex justify-between text-[10px] text-slate-500 font-mono">
                    <span>{config.sliderConfig.minValue} {config.sliderConfig.unit}</span>
                    <span>{config.sliderConfig.maxValue} {config.sliderConfig.unit}</span>
                  </div>
                </div>
              )}

              {/* Toggle switch widget */}
              {config.widgetType === 'toggle' && config.toggleConfig && (
                <div className="flex items-center gap-3 pt-1">
                  <button
                    type="button"
                    onClick={() => setTestValue(!testValue)}
                    className={cn(
                      "px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-2",
                      testValue
                        ? "bg-emerald-600 text-white shadow-md shadow-emerald-600/30 ring-1 ring-emerald-400"
                        : "bg-slate-800 text-slate-400 hover:text-white"
                    )}
                  >
                    {testValue ? <ToggleRight className="w-4 h-4 text-white" /> : <ToggleLeft className="w-4 h-4" />}
                    <span>{testValue ? config.toggleConfig.highLabel : config.toggleConfig.lowLabel}</span>
                  </button>
                  <span className="text-[11px] text-slate-400">
                    Click to switch state
                  </span>
                </div>
              )}

              {/* Numerical input widget */}
              {config.widgetType === 'numerical' && config.numericalConfig && (
                <div className="flex items-center gap-2">
                  <input
                    type="number"
                    min={config.numericalConfig.minValue}
                    max={config.numericalConfig.maxValue}
                    step={config.numericalConfig.step}
                    value={testValue}
                    onChange={(e) => setTestValue(parseFloat(e.target.value) || 0)}
                    className="bg-slate-950 border border-slate-700 rounded px-2.5 py-1.5 text-white font-mono text-xs w-32"
                  />
                  <span className="text-xs text-slate-400 font-mono">
                    {config.numericalConfig.unit}
                  </span>
                </div>
              )}

              {/* State dropdown widget */}
              {config.widgetType === 'dropdown' && config.dropdownConfig && (
                <select
                  value={testValue}
                  onChange={(e) => setTestValue(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-white"
                >
                  {config.dropdownConfig.options.map(opt => (
                    <option key={opt.id} value={opt.id}>
                      {opt.label} (Output: {opt.outputVoltage}V, Logic: {opt.digitalState})
                    </option>
                  ))}
                </select>
              )}
            </div>

            {/* Live Telemetry Outputs */}
            <div className="grid grid-cols-3 gap-2 text-center font-mono">
              <div className="bg-slate-900 border border-slate-800 rounded-lg p-2">
                <span className="text-[10px] text-slate-400 block uppercase">Terminal Voltage</span>
                <span className="text-sm font-bold text-emerald-400">{liveOutputs.outputVoltage.toFixed(2)} V</span>
              </div>
              <div className="bg-slate-900 border border-slate-800 rounded-lg p-2">
                <span className="text-[10px] text-slate-400 block uppercase">ADC Raw (0-{config.signalMapping.adcResolution})</span>
                <span className="text-sm font-bold text-sky-400">{liveOutputs.adcValue}</span>
              </div>
              <div className="bg-slate-900 border border-slate-800 rounded-lg p-2">
                <span className="text-[10px] text-slate-400 block uppercase">Logic Level</span>
                <span className={cn("text-sm font-bold", liveOutputs.digitalValue === 1 ? "text-amber-400" : "text-slate-400")}>
                  {liveOutputs.digitalValue === 1 ? 'HIGH (1)' : 'LOW (0)'}
                </span>
              </div>
            </div>

            {/* Simulated Serial Monitor Log output */}
            <div className="bg-slate-900/90 border border-slate-800 rounded-lg p-2 font-mono text-[11px] text-slate-300 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="text-emerald-400 font-bold">[Serial Bus]:</span>
                <span className="text-slate-300">
                  {config.signalMapping.codeFunctionName || 'sensor.read()'} -&gt; {liveOutputs.displayValue}
                </span>
              </div>
              <span className="text-[10px] text-slate-500">Live Synchronized</span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
