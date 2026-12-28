/**
 * Circuit simulation entry point.
 *
 * The engine lives in ./sim/ in clear layers:
 *   sim/mna.ts     — DC electrical solver (nets, voltages, currents)
 *   sim/arduino.ts — Arduino sketch interpreter (real setup/loop execution)
 *   sim/engine.ts  — component models + wiring between code and circuit
 *
 * This module re-exports the public API so existing imports keep working.
 */
export * from './sim/engine.ts';
