/** Sensor control signal maths for the builder widgets (voltage/ADC/logic). */
/**
 * Computes the electrical output voltage, digital state, and ADC reading
 * based on sensor control configuration and current input value.
 */
export function calculateSensorSignalOutputs(
  sensorCtrl: any,
  value: any
): {
  outputVoltage: number;
  digitalValue: 0 | 1;
  adcValue: number;
  displayValue: string;
} {
  if (!sensorCtrl || !sensorCtrl.enabled) {
    return { outputVoltage: 0, digitalValue: 0, adcValue: 0, displayValue: '' };
  }

  const { widgetType, sliderConfig, toggleConfig, numericalConfig, dropdownConfig, signalMapping } = sensorCtrl;
  const vScale = signalMapping?.voltageScale || 5.0;
  const adcMax = signalMapping?.adcResolution || 1023;

  if (widgetType === 'slider' && sliderConfig) {
    const val = typeof value === 'number' ? value : (sliderConfig.defaultValue ?? 0);
    const min = sliderConfig.minValue ?? 0;
    const max = sliderConfig.maxValue ?? 100;
    const ratio = max > min ? Math.max(0, Math.min(1, (val - min) / (max - min))) : 0;
    const outputVoltage = Math.round(ratio * vScale * 100) / 100;
    const adcValue = Math.round(ratio * adcMax);
    const digitalValue: 0 | 1 = ratio >= 0.5 ? 1 : 0;
    return {
      outputVoltage,
      digitalValue,
      adcValue,
      displayValue: `${val} ${sliderConfig.unit || ''}`.trim()
    };
  }

  if (widgetType === 'toggle' && toggleConfig) {
    const isHigh = Boolean(value);
    const outputVoltage = isHigh ? vScale : 0.0;
    const digitalValue: 0 | 1 = isHigh ? 1 : 0;
    const adcValue = isHigh ? adcMax : 0;
    return {
      outputVoltage,
      digitalValue,
      adcValue,
      displayValue: isHigh ? toggleConfig.highLabel : toggleConfig.lowLabel
    };
  }

  if (widgetType === 'numerical' && numericalConfig) {
    const val = typeof value === 'number' ? value : (numericalConfig.defaultValue ?? 0);
    const min = numericalConfig.minValue ?? 0;
    const max = numericalConfig.maxValue ?? 100;
    const ratio = max > min ? Math.max(0, Math.min(1, (val - min) / (max - min))) : 0;
    const outputVoltage = Math.round(ratio * vScale * 100) / 100;
    const adcValue = Math.round(ratio * adcMax);
    const digitalValue: 0 | 1 = ratio >= 0.5 ? 1 : 0;
    return {
      outputVoltage,
      digitalValue,
      adcValue,
      displayValue: `${val} ${numericalConfig.unit || ''}`.trim()
    };
  }

  if (widgetType === 'dropdown' && dropdownConfig) {
    const optId = String(value);
    const selectedOpt = dropdownConfig.options?.find((o: any) => o.id === optId) || dropdownConfig.options?.[0];
    if (selectedOpt) {
      const outputVoltage = selectedOpt.outputVoltage ?? (selectedOpt.digitalState === 'HIGH' ? vScale : 0.0);
      const digitalValue: 0 | 1 = selectedOpt.digitalState === 'HIGH' ? 1 : 0;
      const adcValue = Math.round((outputVoltage / vScale) * adcMax);
      return {
        outputVoltage,
        digitalValue,
        adcValue,
        displayValue: selectedOpt.label
      };
    }
  }

  return { outputVoltage: 0, digitalValue: 0, adcValue: 0, displayValue: String(value ?? '') };
}

/**
 * Converts an AdminComponentDefinition into a standard ComponentDefinition
 * used across the interactive circuit workspace canvas and physics engine.
 */
