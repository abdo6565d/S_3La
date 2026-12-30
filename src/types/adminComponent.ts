import { WorkspaceCategory } from './circuitWorkspace';

export type ComponentBehaviorType = 'input' | 'output' | 'bidirectional';
export type ComponentSignalType = 'digital' | 'analog' | 'mixed';
export type CommunicationProtocol = 
  | 'None/Standard'
  | 'I2C'
  | 'SPI'
  | 'UART'
  | 'PWM'
  | 'OneWire'
  | 'Analog/ADC';

export type AdminPinType = 
  | 'power'
  | 'ground'
  | 'digital_in'
  | 'digital_out'
  | 'analog_in'
  | 'communication';

export interface AdminComponentPin {
  id: string;
  name: string;        // e.g. VCC, GND, Trig, Echo, SDA, SCL, D1, OUT, IN
  label?: string;      // displayed on tooltip / badge
  type: AdminPinType;  // Power, Ground, Digital Input, Digital Output, Analog Input, Communication
  x_percent: number;   // 0 - 100 relative to image width
  y_percent: number;   // 0 - 100 relative to image height
  description?: string;
  protocolRole?: string; // e.g. 'SDA', 'SCL', 'MOSI', 'MISO', 'TX', 'RX'
  voltageRating?: string; // e.g. '3.3V', '5V'
}

/**
 * Interactive Sensor Simulation Control Types
 */
export type SensorControlWidgetType = 'slider' | 'toggle' | 'numerical' | 'dropdown' | 'none';
export type DataSignalMappingType = 'raw_analog' | 'calculated_digital' | 'signal_state';

export interface SliderControlConfig {
  label?: string; // e.g. 'Person distance'
  minValue: number;
  maxValue: number;
  defaultValue: number;
  step: number;
  unit: string; // e.g. 'cm', '°C', 'Lux', '%', 'ppm'
}

export interface ToggleControlConfig {
  activeState: 'HIGH' | 'LOW'; // Active State: HIGH = 1, LOW = 0
  highLabel: string;           // e.g. "Motion Detected", "Touch Pressed", "Obstacle Close"
  lowLabel: string;            // e.g. "Clear / Idle", "Released", "No Obstacle"
  defaultState: boolean;       // false = LOW, true = HIGH
}

export interface NumericalControlConfig {
  minValue: number;
  maxValue: number;
  defaultValue: number;
  step: number;
  unit: string;
  precision: number; // Decimal places, e.g. 0 or 2
}

export interface DropdownStateOption {
  id: string;
  label: string;          // e.g. "Low Gas", "Medium Smoke", "Critical Hazard"
  value: number | string; // e.g. 100, 450, 950 or "LOW", "MED", "HIGH"
  outputVoltage: number;  // e.g. 0.8, 2.5, 4.8
  digitalState: 'HIGH' | 'LOW';
}

export interface DropdownControlConfig {
  options: DropdownStateOption[];
  defaultOptionId: string;
}

export interface DataSignalMapping {
  targetPinId: string;                 // Output pin receiving data signal (e.g. 'OUT', 'SIG', 'Echo', 'A0')
  signalFormat: DataSignalMappingType; // 'raw_analog' | 'calculated_digital' | 'signal_state'
  adcResolution: 1023 | 4095;          // 10-bit Arduino (1023) or 12-bit ESP32 (4095)
  voltageScale: number;                // e.g. 5.0 or 3.3
  codeFunctionName?: string;           // e.g. 'readDistance()', 'readTemperature()', 'analogRead()'
  variableBindingName?: string;        // e.g. 'distance_cm', 'lux_value', 'pir_state'
}

export interface InteractiveSensorControlConfig {
  enabled: boolean;
  widgetType: SensorControlWidgetType;
  label: string;
  description?: string;
  sliderConfig?: SliderControlConfig;
  /**
   * Optional second, independent physical quantity with its own slider
   * (e.g. DHT11 humidity %RH beside temperature °C). Its value lives in
   * component properties under `propertyKey`, separate from sensorValue.
   */
  secondarySliderConfig?: SliderControlConfig & {
    label: string;          // e.g. 'Humidity'
    propertyKey: string;    // e.g. 'humidity'
    codeFunctionName?: string; // e.g. 'dht.readHumidity()'
  };
  /** Extra independent physical sliders beyond primary+secondary
   * (e.g. PIR hold time beside person distance and detection range). */
  extraSliders?: Array<SliderControlConfig & {
    label: string;
    propertyKey: string;
    codeFunctionName?: string;
  }>;
  /** Boolean physical state stored under its own property (e.g. PIR
   * motionActive) instead of overwriting the primary slider value. */
  toggleProperty?: { propertyKey: string; label: string; onLabel: string; offLabel: string };
  toggleConfig?: ToggleControlConfig;
  numericalConfig?: NumericalControlConfig;
  dropdownConfig?: DropdownControlConfig;
  signalMapping: DataSignalMapping;
}

export interface AdminComponentBehavior {
  type: ComponentBehaviorType;    // input | output | bidirectional
  signal: ComponentSignalType;    // digital | analog | mixed
  protocols: CommunicationProtocol[]; // e.g. ['I2C'], ['PWM']
  operatingVoltage?: string;     // '3.3V' | '5V' | '3.3V-5V' | '9V' | '12V'
  nominalCurrentMa?: number;     // e.g. 15
  maxVoltage?: number;           // e.g. 5.5
  dataRefreshRateMs?: number;    // e.g. 200
  dataBusProtocol?: string;      // e.g. 'I2C', 'SPI', 'UART', 'Multiplexed Bus'
  multiOutputMappers?: Array<{
    id: string;
    functionName: string;        // e.g. 'getDataFromGY87_Acceleration'
    label: string;               // e.g. 'Acceleration (X/Y/Z)'
    unit: string;                // e.g. 'm/s²'
    defaultValue: number;
    minValue: number;
    maxValue: number;
    step: number;
  }>;
  codeSnippet?: string;          // Starter C++/Python sample code
  sensorControl?: InteractiveSensorControlConfig; // Sensor Input Behavior & Interactive Controls Configurator
}

export interface AdminComponentDefinition {
  id: string;
  name: string;
  category: WorkspaceCategory;
  imageUrl: string;
  description: string;
  width: number;                 // Canvas width in pixels (e.g. 140)
  height: number;                // Canvas height in pixels (e.g. 120)
  behavior: AdminComponentBehavior;
  pins: AdminComponentPin[];
  createdAt: string;
  updatedAt: string;
  isBuiltinTemplate?: boolean;
}

/**
 * Standard JSON Schema definition representing an electronic STEAM component
 * including Interactive Sensor Simulation Controls and Signal Mappings
 */
export const COMPONENT_DEFINITION_JSON_SCHEMA = {
  $schema: "http://json-schema.org/draft-07/schema#",
  title: "STEAMLabComponentDefinition",
  type: "object",
  required: ["id", "name", "category", "imageUrl", "behavior", "pins"],
  properties: {
    id: { type: "string", description: "Unique identifier for component definition" },
    name: { type: "string", description: "Human-readable component name" },
    category: { 
      type: "string", 
      enum: ["microcontrollers", "sensors", "output", "basic", "power"] 
    },
    imageUrl: { type: "string", description: "Transparent PNG or SVG asset Data URL or URI" },
    description: { type: "string" },
    width: { type: "number", default: 140 },
    height: { type: "number", default: 120 },
    behavior: {
      type: "object",
      required: ["type", "signal", "protocols"],
      properties: {
        type: { type: "string", enum: ["input", "output", "bidirectional"] },
        signal: { type: "string", enum: ["digital", "analog", "mixed"] },
        protocols: {
          type: "array",
          items: { 
            type: "string", 
            enum: ["None/Standard", "I2C", "SPI", "UART", "PWM", "OneWire", "Analog/ADC"] 
          }
        },
        operatingVoltage: { type: "string", default: "5V" },
        nominalCurrentMa: { type: "number", default: 20 },
        sensorControl: {
          type: "object",
          description: "Interactive Simulation Control and Signal Mapping definition",
          properties: {
            enabled: { type: "boolean" },
            widgetType: { 
              type: "string", 
              enum: ["slider", "toggle", "numerical", "dropdown", "none"] 
            },
            label: { type: "string" },
            sliderConfig: {
              type: "object",
              properties: {
                minValue: { type: "number" },
                maxValue: { type: "number" },
                defaultValue: { type: "number" },
                step: { type: "number" },
                unit: { type: "string" }
              }
            },
            toggleConfig: {
              type: "object",
              properties: {
                activeState: { type: "string", enum: ["HIGH", "LOW"] },
                highLabel: { type: "string" },
                lowLabel: { type: "string" },
                defaultState: { type: "boolean" }
              }
            },
            numericalConfig: {
              type: "object",
              properties: {
                minValue: { type: "number" },
                maxValue: { type: "number" },
                defaultValue: { type: "number" },
                step: { type: "number" },
                unit: { type: "string" },
                precision: { type: "number" }
              }
            },
            dropdownConfig: {
              type: "object",
              properties: {
                options: {
                  type: "array",
                  items: {
                    type: "object",
                    properties: {
                      id: { type: "string" },
                      label: { type: "string" },
                      value: { type: ["number", "string"] },
                      outputVoltage: { type: "number" },
                      digitalState: { type: "string", enum: ["HIGH", "LOW"] }
                    }
                  }
                },
                defaultOptionId: { type: "string" }
              }
            },
            signalMapping: {
              type: "object",
              required: ["targetPinId", "signalFormat", "adcResolution", "voltageScale"],
              properties: {
                targetPinId: { type: "string" },
                signalFormat: { 
                  type: "string", 
                  enum: ["raw_analog", "calculated_digital", "signal_state"] 
                },
                adcResolution: { type: "number", enum: [1023, 4095] },
                voltageScale: { type: "number", default: 5.0 },
                codeFunctionName: { type: "string" },
                variableBindingName: { type: "string" }
              }
            }
          }
        }
      }
    },
    pins: {
      type: "array",
      items: {
        type: "object",
        required: ["id", "name", "type", "x_percent", "y_percent"],
        properties: {
          id: { type: "string" },
          name: { type: "string" },
          type: { 
            type: "string", 
            enum: ["power", "ground", "digital_in", "digital_out", "analog_in", "communication"] 
          },
          x_percent: { type: "number", minimum: 0, maximum: 100 },
          y_percent: { type: "number", minimum: 0, maximum: 100 },
          description: { type: "string" },
          protocolRole: { type: "string" }
        }
      }
    }
  }
};
