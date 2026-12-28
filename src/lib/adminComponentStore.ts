import { AdminComponentDefinition, AdminComponentPin, AdminPinType } from '../types/adminComponent';
import { ComponentDefinition, ComponentPin, WorkspaceCategory } from '../types/circuitWorkspace';
import { SAMPLE_PRESET_COMPONENTS } from './sampleComponentPresets';

const STORAGE_KEY = 'steam_admin_custom_components';
const WORKSPACE_DEFS_STORAGE_KEY = 'steam_circuit_custom_defs';

type Listener = () => void;
const listeners = new Set<Listener>();

function notifyListeners() {
  listeners.forEach(fn => {
    try {
      fn();
    } catch (e) {
      console.error('Error notifying component store listener:', e);
    }
  });
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('steam_admin_components_updated'));
  }
}

/**
 * Maps admin pin type to workspace visual pin type
 */
export function mapAdminPinTypeToStandard(type: AdminPinType): 'power' | 'gnd' | 'digital' | 'analog' | 'signal' {
  switch (type) {
    case 'power': return 'power';
    case 'ground': return 'gnd';
    case 'digital_in':
    case 'digital_out': return 'digital';
    case 'analog_in': return 'analog';
    case 'communication': return 'signal';
    default: return 'digital';
  }
}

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
export function adminComponentToWorkspaceDef(adminDef: AdminComponentDefinition): ComponentDefinition {
  const w = adminDef.width || 140;
  const h = adminDef.height || 120;

  const pins: ComponentPin[] = (adminDef.pins || []).map(p => {
    // Exact relative coordinate mapped to canvas width/height
    const absX = (p.x_percent / 100) * w;
    const absY = (p.y_percent / 100) * h;

    return {
      id: p.id,
      name: p.name,
      label: p.label || p.name,
      type: mapAdminPinTypeToStandard(p.type),
      x: Math.round(absX * 10) / 10,
      y: Math.round(absY * 10) / 10,
      description: p.description || `${p.name} terminal`
    };
  });

  const sensorCtrl = adminDef.behavior?.sensorControl;
  let initialSensorVal: any = undefined;
  if (sensorCtrl?.enabled) {
    if (sensorCtrl.widgetType === 'slider') {
      initialSensorVal = sensorCtrl.sliderConfig?.defaultValue ?? 25;
    } else if (sensorCtrl.widgetType === 'toggle') {
      initialSensorVal = sensorCtrl.toggleConfig?.defaultState ?? false;
    } else if (sensorCtrl.widgetType === 'numerical') {
      initialSensorVal = sensorCtrl.numericalConfig?.defaultValue ?? 0;
    } else if (sensorCtrl.widgetType === 'dropdown') {
      initialSensorVal = sensorCtrl.dropdownConfig?.defaultOptionId ?? sensorCtrl.dropdownConfig?.options?.[0]?.id ?? '';
    }
  }

  const initialSignal = calculateSensorSignalOutputs(sensorCtrl, initialSensorVal);

  return {
    id: adminDef.id,
    name: adminDef.name,
    category: adminDef.category,
    description: adminDef.description,
    width: w,
    height: h,
    pins,
    previewImage: adminDef.imageUrl,
    defaultProperties: {
      customComponent: true,
      imageUrl: adminDef.imageUrl,
      behavior: adminDef.behavior,
      sensorControl: sensorCtrl,
      sensorValue: initialSensorVal,
      sensorSignalOutputs: initialSignal,
      operatingVoltage: adminDef.behavior?.operatingVoltage || '5V',
      protocols: adminDef.behavior?.protocols || ['None/Standard'],
      nominalCurrentMa: adminDef.behavior?.nominalCurrentMa || 20,
      adminDefId: adminDef.id
    },
    tags: [
      'admin-custom',
      adminDef.category,
      adminDef.behavior?.type || 'component',
      adminDef.behavior?.signal || 'digital',
      ...(adminDef.behavior?.protocols || [])
    ]
  };
}

/**
 * Synchronizes custom components to the CircuitWorkspace definitions in localStorage
 */
function syncToWorkspaceStorage(components: AdminComponentDefinition[]) {
  if (typeof window === 'undefined') return;
  try {
    const workspaceDefs = components.map(adminComponentToWorkspaceDef);
    localStorage.setItem(WORKSPACE_DEFS_STORAGE_KEY, JSON.stringify(workspaceDefs));
  } catch (e) {
    console.error('Failed to sync to workspace defs storage', e);
  }
}

/**
 * Loads all admin component definitions from localStorage, fallback to presets
 */
export function loadAllAdminComponents(): AdminComponentDefinition[] {
  if (typeof window === 'undefined') return SAMPLE_PRESET_COMPONENTS;

  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      // First run: save presets
      localStorage.setItem(STORAGE_KEY, JSON.stringify(SAMPLE_PRESET_COMPONENTS));
      syncToWorkspaceStorage(SAMPLE_PRESET_COMPONENTS);
      return SAMPLE_PRESET_COMPONENTS;
    }
    const parsed: AdminComponentDefinition[] = JSON.parse(raw);
    if (Array.isArray(parsed) && parsed.length > 0) {
      return parsed;
    }
    return SAMPLE_PRESET_COMPONENTS;
  } catch (err) {
    console.error('Failed to parse admin custom components from storage', err);
    return SAMPLE_PRESET_COMPONENTS;
  }
}

/**
 * Saves or updates a component definition
 */
export function saveAdminComponent(component: AdminComponentDefinition): void {
  const current = loadAllAdminComponents();
  const existingIdx = current.findIndex(c => c.id === component.id);
  
  const updatedComp: AdminComponentDefinition = {
    ...component,
    updatedAt: new Date().toISOString()
  };

  let updatedList: AdminComponentDefinition[];
  if (existingIdx >= 0) {
    updatedList = [...current];
    updatedList[existingIdx] = updatedComp;
  } else {
    updatedList = [updatedComp, ...current];
  }

  localStorage.setItem(STORAGE_KEY, JSON.stringify(updatedList));
  syncToWorkspaceStorage(updatedList);
  notifyListeners();
}

/**
 * Deletes a component definition by ID
 */
export function deleteAdminComponent(id: string): void {
  const current = loadAllAdminComponents();
  const updatedList = current.filter(c => c.id !== id);
  localStorage.setItem(STORAGE_KEY, JSON.stringify(updatedList));
  syncToWorkspaceStorage(updatedList);
  notifyListeners();
}

/**
 * Duplicates an existing component definition
 */
export function duplicateAdminComponent(id: string): AdminComponentDefinition | null {
  const current = loadAllAdminComponents();
  const target = current.find(c => c.id === id);
  if (!target) return null;

  const newId = `custom-${target.name.toLowerCase().replace(/[^a-z0-9]/g, '-')}-${Date.now().toString(36)}`;
  const duplicate: AdminComponentDefinition = {
    ...target,
    id: newId,
    name: `${target.name} (Copy)`,
    isBuiltinTemplate: false,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  };

  saveAdminComponent(duplicate);
  return duplicate;
}

/**
 * Resets the component library back to default sample presets
 */
export function resetAdminComponentsToDefaults(): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(SAMPLE_PRESET_COMPONENTS));
  syncToWorkspaceStorage(SAMPLE_PRESET_COMPONENTS);
  notifyListeners();
}

/**
 * Exports all admin components as formatted JSON
 */
export function exportAdminComponentsJson(): string {
  const all = loadAllAdminComponents();
  const payload = {
    version: '1.0.0',
    exportedAt: new Date().toISOString(),
    generator: 'STEAM Lab Admin Component Studio',
    components: all
  };
  return JSON.stringify(payload, null, 2);
}

/**
 * Imports component definitions from JSON
 */
export function importAdminComponentsJson(jsonString: string): { success: boolean; count: number; error?: string } {
  try {
    const parsed = JSON.parse(jsonString);
    let incomingList: AdminComponentDefinition[] = [];

    if (Array.isArray(parsed)) {
      incomingList = parsed;
    } else if (parsed && Array.isArray(parsed.components)) {
      incomingList = parsed.components;
    } else if (parsed && parsed.id && parsed.name && parsed.pins) {
      incomingList = [parsed];
    } else {
      return { success: false, count: 0, error: 'JSON does not match component specification schema.' };
    }

    const current = loadAllAdminComponents();
    const currentMap = new Map(current.map(c => [c.id, c]));

    incomingList.forEach(item => {
      if (item.id && item.name && Array.isArray(item.pins)) {
        currentMap.set(item.id, {
          ...item,
          updatedAt: new Date().toISOString()
        });
      }
    });

    const merged = Array.from(currentMap.values());
    localStorage.setItem(STORAGE_KEY, JSON.stringify(merged));
    syncToWorkspaceStorage(merged);
    notifyListeners();

    return { success: true, count: incomingList.length };
  } catch (err: any) {
    return { success: false, count: 0, error: err.message || 'Invalid JSON syntax' };
  }
}

/**
 * Subscribe to store changes across components
 */
export function subscribeAdminComponents(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
