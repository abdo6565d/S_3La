export type ActionType = 
  | 'ON' 
  | 'OFF' 
  | 'TONE' 
  | 'NO_TONE' 
  | 'SET_ANGLE' 
  | 'PWM_SPEED';

export interface ActuatorTargetAction {
  targetCompId: string; // e.g. 'led-1', 'led-Red', 'buzzer', 'servo-motor', 'relay', 'dc-motor'
  actionType: ActionType;
  paramValue?: number | string; // e.g. 1000 (tone freq), 90 (angle), 255 (speed)
}

export type SensorOperator = 
  | '<' 
  | '<=' 
  | '>' 
  | '>=' 
  | '==' 
  | 'between' 
  | 'pressed' 
  | 'motion' 
  | 'dark' 
  | 'dry' 
  | 'gas_alert';

export interface LogicRule {
  id: string;
  name: string;
  enabled: boolean;
  sensorId: string;
  operator: SensorOperator;
  threshold1: number;
  threshold2?: number; // For 'between'
  thenActions: ActuatorTargetAction[];
  elseActions?: ActuatorTargetAction[];
}

export interface ActionMapping {
  id: string;
  name: string;
  enabled: boolean;
  sensorId: string; // e.g. 'ds18b20', 'ultrasonic', 'push-button', 'ldr', 'pir-sensor'
  operator: SensorOperator; // e.g. '>', '<', '>=', '<=', '==', 'between', 'pressed', 'motion'
  threshold1: number;
  threshold2?: number; // for 'between'
  thenActions: ActuatorTargetAction[];
  elseActions?: ActuatorTargetAction[];
}

export interface RangeStage {
  id: string;
  label: string;
  min: number;
  max: number;
  actions: ActuatorTargetAction[];
}

export interface MultiStageTableConfig {
  enabled: boolean;
  sensorId: string; // e.g. 'ds18b20', 'ultrasonic', 'ldr', 'potentiometer'
  unit: string;
  stages: RangeStage[];
  fallbackActions: ActuatorTargetAction[];
}

export interface UnifiedRuleConfig {
  mode: 'action_mappings' | 'range_table' | 'rules' | 'hybrid';
  actionMappings?: ActionMapping[];
  rangeTable?: MultiStageTableConfig;
  rules: LogicRule[];
}

export interface ComponentOption {
  id: string;
  name: string;
  role: 'sensor' | 'actuator';
  unit?: string;
  defaultMin?: number;
  defaultMax?: number;
  defaultThreshold?: number;
  allowedOperators?: SensorOperator[];
  allowedActions?: ActionType[];
}
