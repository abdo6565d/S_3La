import React from 'react';
import UniversalHardwareSimulator, { UniversalHardwareSimulatorProps } from './UniversalHardwareSimulator';

export type TemperatureLedSimulatorProps = UniversalHardwareSimulatorProps;

export default function TemperatureLedSimulator(props: TemperatureLedSimulatorProps) {
  return <UniversalHardwareSimulator {...props} />;
}

export { UniversalHardwareSimulator };
