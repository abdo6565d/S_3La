import { useState, useEffect } from 'react';

export type PinMode = 'INPUT' | 'INPUT_PULLUP' | 'OUTPUT' | 'PWM' | 'ANALOG';

export interface VirtualPinRecord {
  pinNumber: number;
  pinName: string;
  isDigitalHigh: boolean;
  analogValue: number; // 0-1023 for ADC or 0-255 for PWM
  mode: PinMode;
  voltage: number; // 0.0V to 5.0V
  frequencyHz?: number; // Tone frequency if active
  lastUpdated: number;
}

export type PinListener = (value: boolean, pinRecord: VirtualPinRecord) => void;
export type HALListener = (pin: number, value: boolean, pinRecord: VirtualPinRecord) => void;

/**
 * Normalizes any pin identifier (number, "13", "D13", "A0", "LED_BUILTIN") to standard integer pin number.
 * On Arduino Uno:
 *   D0 - D13 -> 0 - 13
 *   A0 - A5  -> 14 - 19
 *   LED_BUILTIN -> 13
 */
export function normalizePinNumber(pin: number | string): number {
  if (typeof pin === 'number') {
    return Math.floor(pin);
  }

  const clean = pin.trim().toUpperCase();

  if (clean === 'LED_BUILTIN') {
    return 13;
  }

  if (clean.startsWith('A')) {
    const aIdx = parseInt(clean.slice(1), 10);
    if (!isNaN(aIdx)) {
      return 14 + Math.max(0, Math.min(5, aIdx));
    }
  }

  if (clean.startsWith('D')) {
    const dIdx = parseInt(clean.slice(1), 10);
    if (!isNaN(dIdx)) {
      return dIdx;
    }
  }

  const parsed = parseInt(clean, 10);
  return isNaN(parsed) ? 13 : parsed;
}

/**
 * Converts a normalized pin number to its human-readable Arduino pin label.
 */
export function formatPinLabel(pin: number | string): string {
  const num = normalizePinNumber(pin);
  if (num >= 14 && num <= 19) {
    return `A${num - 14}`;
  }
  return `D${num}`;
}

/**
 * HardwareAbstractionLayer (HAL)
 * 
 * Central reactive single-source-of-truth state store for virtual micro-controller pins.
 * Bridges code execution logic (digitalWrite, analogWrite, tone) with visual hardware UI.
 */
export class HardwareAbstractionLayer {
  // Primary reactive map for digital state: pin number -> HIGH (true) / LOW (false)
  public pinStates: Map<number, boolean> = new Map();

  // Additional pin registers
  private analogValues: Map<number, number> = new Map();
  private pinModes: Map<number, PinMode> = new Map();
  private pinFrequencies: Map<number, number> = new Map();
  private componentBindings: Map<string, Set<number>> = new Map();

  // Reactive event listener sets
  private globalListeners: Set<HALListener> = new Set();
  private pinListeners: Map<number, Set<PinListener>> = new Map();

  constructor() {
    this.initializeDefaultPins();
  }

  /**
   * Initializes standard Arduino Uno pin registers (D0 - D13, A0 - A5) to clean default states.
   */
  public initializeDefaultPins(): void {
    this.pinStates.clear();
    this.analogValues.clear();
    this.pinModes.clear();
    this.pinFrequencies.clear();

    // Digital pins D0 through D13
    for (let p = 0; p <= 13; p++) {
      this.pinStates.set(p, false);
      this.analogValues.set(p, 0);
      this.pinModes.set(p, p === 13 ? 'OUTPUT' : 'INPUT');
    }

    // Analog pins A0 through A5 (pins 14 through 19)
    for (let a = 14; a <= 19; a++) {
      this.pinStates.set(a, false);
      this.analogValues.set(a, 0);
      this.pinModes.set(a, 'ANALOG');
    }

    // Standard bindings
    this.bindComponent('led', 13);
    this.bindComponent('led-red', 13);
    this.bindComponent('buzzer', 8);
    this.bindComponent('servo-motor', 6);
  }

  /**
   * Set the digital state of a virtual pin.
   * Notifies all registered listeners immediately.
   */
  public setPinState(pin: number | string, value: boolean | number): void {
    const pinNum = normalizePinNumber(pin);
    const boolVal = typeof value === 'boolean' ? value : value > 0;
    const previous = this.pinStates.get(pinNum);

    this.pinStates.set(pinNum, boolVal);

    // If analog wasn't explicitly set, sync analog/voltage register
    if (boolVal) {
      if ((this.analogValues.get(pinNum) || 0) === 0) {
        this.analogValues.set(pinNum, 255);
      }
    } else {
      this.analogValues.set(pinNum, 0);
    }

    const record = this.getPinRecord(pinNum);

    // Dispatch if state changed or for heartbeat update
    if (previous !== boolVal) {
      this.notifyListeners(pinNum, boolVal, record);
    }
  }

  /**
   * Get the digital state of a virtual pin (true = HIGH / false = LOW).
   */
  public getPinState(pin: number | string): boolean {
    const pinNum = normalizePinNumber(pin);
    return this.pinStates.get(pinNum) ?? false;
  }

  /**
   * Set analog PWM (0-255) or ADC reading (0-1023).
   */
  public setAnalogValue(pin: number | string, value: number): void {
    const pinNum = normalizePinNumber(pin);
    const clamped = Math.max(0, Math.min(1023, Math.round(value)));
    const prevAnalog = this.analogValues.get(pinNum);

    this.analogValues.set(pinNum, clamped);
    const digitalBool = clamped > 0;
    const prevDigital = this.pinStates.get(pinNum);
    this.pinStates.set(pinNum, digitalBool);

    const record = this.getPinRecord(pinNum);
    if (prevAnalog !== clamped || prevDigital !== digitalBool) {
      this.notifyListeners(pinNum, digitalBool, record);
    }
  }

  /**
   * Get the analog/PWM value for a pin.
   */
  public getAnalogValue(pin: number | string): number {
    const pinNum = normalizePinNumber(pin);
    return this.analogValues.get(pinNum) ?? (this.getPinState(pinNum) ? 255 : 0);
  }

  /**
   * Set pin operational mode (INPUT, OUTPUT, INPUT_PULLUP, PWM, ANALOG).
   */
  public setPinMode(pin: number | string, mode: PinMode): void {
    const pinNum = normalizePinNumber(pin);
    this.pinModes.set(pinNum, mode);
  }

  /**
   * Get pin operational mode.
   */
  public getPinMode(pin: number | string): PinMode {
    const pinNum = normalizePinNumber(pin);
    return this.pinModes.get(pinNum) ?? 'OUTPUT';
  }

  /**
   * Set active tone frequency on a pin (e.g., piezo buzzer).
   */
  public setTone(pin: number | string, frequencyHz: number): void {
    const pinNum = normalizePinNumber(pin);
    const freq = Math.max(20, Math.min(20000, frequencyHz));
    this.pinFrequencies.set(pinNum, freq);
    this.setPinState(pinNum, true);
  }

  /**
   * Silence tone on a pin.
   */
  public clearTone(pin: number | string): void {
    const pinNum = normalizePinNumber(pin);
    this.pinFrequencies.delete(pinNum);
    this.setPinState(pinNum, false);
  }

  /**
   * Get active tone frequency if playing.
   */
  public getTone(pin: number | string): number | null {
    const pinNum = normalizePinNumber(pin);
    return this.pinFrequencies.get(pinNum) ?? null;
  }

  /**
   * Bind a physical workbench component ID to a specific Arduino pin.
   */
  public bindComponent(componentId: string, pin: number | string): void {
    const pinNum = normalizePinNumber(pin);
    const key = componentId.toLowerCase();
    if (!this.componentBindings.has(key)) {
      this.componentBindings.set(key, new Set());
    }
    this.componentBindings.get(key)!.add(pinNum);
  }

  /**
   * Retrieve all pins bound to a given component ID.
   */
  public getComponentPins(componentId: string): number[] {
    const key = componentId.toLowerCase();
    const set = this.componentBindings.get(key);
    return set ? Array.from(set) : [];
  }

  /**
   * Query if any pin bound to this component is currently HIGH.
   */
  public isComponentActive(componentId: string): boolean {
    const pins = this.getComponentPins(componentId);
    if (pins.length === 0) {
      // Fallback heuristics: check D13 for LED, D8 for Buzzer
      if (componentId.includes('led')) return this.getPinState(13);
      if (componentId.includes('buzzer')) return this.getPinState(8);
      return false;
    }
    return pins.some(p => this.getPinState(p));
  }

  /**
   * Construct a full snapshot record of a pin's electrical state.
   */
  public getPinRecord(pin: number | string): VirtualPinRecord {
    const pinNum = normalizePinNumber(pin);
    const isDigitalHigh = this.pinStates.get(pinNum) ?? false;
    const analog = this.analogValues.get(pinNum) ?? (isDigitalHigh ? 255 : 0);
    const mode = this.pinModes.get(pinNum) ?? 'OUTPUT';
    const frequencyHz = this.pinFrequencies.get(pinNum);

    // Calculated voltage (0.0V - 5.0V)
    let voltage = isDigitalHigh ? 5.0 : 0.0;
    if (mode === 'PWM') {
      voltage = parseFloat(((analog / 255) * 5.0).toFixed(2));
    } else if (mode === 'ANALOG') {
      voltage = parseFloat(((analog / 1023) * 5.0).toFixed(2));
    }

    return {
      pinNumber: pinNum,
      pinName: formatPinLabel(pinNum),
      isDigitalHigh,
      analogValue: analog,
      mode,
      voltage,
      frequencyHz,
      lastUpdated: Date.now()
    };
  }

  /**
   * Return a plain JavaScript object mapping all pin numbers to their digital boolean states.
   */
  public getAllPinStates(): Record<number, boolean> {
    const result: Record<number, boolean> = {};
    for (const [pin, state] of this.pinStates.entries()) {
      result[pin] = state;
    }
    return result;
  }

  /**
   * Return full VirtualPinRecord snapshots for all registered pins.
   */
  public getAllVirtualPins(): Record<number, VirtualPinRecord> {
    const result: Record<number, VirtualPinRecord> = {};
    for (const pin of this.pinStates.keys()) {
      result[pin] = this.getPinRecord(pin);
    }
    return result;
  }

  /**
   * Subscribe to state changes on ANY pin.
   * Returns an unsubscribe callback function.
   */
  public subscribe(listener: HALListener): () => void {
    this.globalListeners.add(listener);
    return () => {
      this.globalListeners.delete(listener);
    };
  }

  /**
   * Subscribe to state changes on a SPECIFIC pin (e.g. Pin 13).
   * Returns an unsubscribe callback function.
   */
  public subscribeToPin(pin: number | string, listener: PinListener): () => void {
    const pinNum = normalizePinNumber(pin);
    if (!this.pinListeners.has(pinNum)) {
      this.pinListeners.set(pinNum, new Set());
    }
    const set = this.pinListeners.get(pinNum)!;
    set.add(listener);

    return () => {
      set.delete(listener);
      if (set.size === 0) {
        this.pinListeners.delete(pinNum);
      }
    };
  }

  /**
   * Reset all virtual pins to LOW / default state.
   */
  public reset(): void {
    this.initializeDefaultPins();
    for (const [pinNum, state] of this.pinStates.entries()) {
      this.notifyListeners(pinNum, state, this.getPinRecord(pinNum));
    }
  }

  // --- Internal Notification Dispatcher ---
  private notifyListeners(pinNum: number, value: boolean, record: VirtualPinRecord): void {
    // Notify global listeners
    this.globalListeners.forEach(listener => {
      try {
        listener(pinNum, value, record);
      } catch (err) {
        console.error(`[HAL] Error in global listener for pin ${pinNum}:`, err);
      }
    });

    // Notify dedicated pin listeners
    const specific = this.pinListeners.get(pinNum);
    if (specific) {
      specific.forEach(listener => {
        try {
          listener(value, record);
        } catch (err) {
          console.error(`[HAL] Error in specific listener for pin ${pinNum}:`, err);
        }
      });
    }
  }
}

// Global Singleton Instance
export const HAL = new HardwareAbstractionLayer();

// ----------------------------------------------------------------------------
// React Integration Hooks
// ----------------------------------------------------------------------------

/**
 * Hook to reactively observe a specific pin's digital boolean state in a React component.
 * Re-renders automatically when `HAL.setPinState(pin, ...)` is called.
 * 
 * Example:
 *   const isLedOn = useHALPinState(13);
 */
export function useHALPinState(pin: number | string): boolean {
  const pinNum = normalizePinNumber(pin);
  const [state, setState] = useState<boolean>(() => HAL.getPinState(pinNum));

  useEffect(() => {
    setState(HAL.getPinState(pinNum));
    return HAL.subscribeToPin(pinNum, (newVal) => {
      setState(newVal);
    });
  }, [pinNum]);

  return state;
}

/**
 * Hook to reactively observe full virtual pin details (voltage, analog, frequency, mode).
 */
export function useHALPinRecord(pin: number | string): VirtualPinRecord {
  const pinNum = normalizePinNumber(pin);
  const [record, setRecord] = useState<VirtualPinRecord>(() => HAL.getPinRecord(pinNum));

  useEffect(() => {
    setRecord(HAL.getPinRecord(pinNum));
    return HAL.subscribeToPin(pinNum, (_val, newRecord) => {
      setRecord(newRecord);
    });
  }, [pinNum]);

  return record;
}

/**
 * Hook to reactively observe all virtual pin states across the whole microcontroller.
 */
export function useHALPinStates(): Record<number, boolean> {
  const [states, setStates] = useState<Record<number, boolean>>(() => HAL.getAllPinStates());

  useEffect(() => {
    return HAL.subscribe(() => {
      setStates(HAL.getAllPinStates());
    });
  }, []);

  return states;
}

/**
 * Hook to reactively observe if a component (e.g., 'led', 'buzzer') is actively driven HIGH.
 */
export function useHALComponentActive(componentId: string): boolean {
  const [isActive, setIsActive] = useState<boolean>(() => HAL.isComponentActive(componentId));

  useEffect(() => {
    const check = () => setIsActive(HAL.isComponentActive(componentId));
    check();
    return HAL.subscribe(check);
  }, [componentId]);

  return isActive;
}

export default HAL;
