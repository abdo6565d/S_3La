/**
 * Real piezo buzzer sound via Web Audio.
 *
 * The oscillator frequency follows the simulation exactly: tone(pin, f)
 * sounds at f Hz, analogWrite PWM sounds at the Arduino carrier, and a
 * plain digitalWrite HIGH sounds at the active buzzer's own frequency.
 * Stopping the simulation, noTone(), or disconnecting a wire silences it.
 *
 * Browsers only allow audio after a user gesture, so the context is
 * created/resumed from the Run button and the mute/volume control.
 */

export interface BuzzerAudioParams {
  audible: boolean;
  frequencyHz: number;
  gain: number;
}

/** Pure mapping used by the player and unit tests. */
export function buzzerAudioParams(
  active: boolean,
  frequencyHz: number,
  duty: number,
  muted: boolean,
  volume: number,
): BuzzerAudioParams {
  const freq = Math.min(12000, Math.max(20, frequencyHz || 0));
  const audible = active && !muted && volume > 0 && frequencyHz > 0;
  // Square-wave piezo at modest level; duty (PWM) scales loudness.
  const gain = audible ? 0.12 * Math.min(1, Math.max(0, volume)) * Math.min(1, Math.max(0.15, duty)) : 0;
  return { audible, frequencyHz: freq, gain };
}

class BuzzerAudio {
  private ctx: AudioContext | null = null;
  private osc: OscillatorNode | null = null;
  private gainNode: GainNode | null = null;

  /** Call from a user gesture (Run button / volume control). */
  unlock() {
    if (typeof window === 'undefined') return;
    if (!this.ctx) {
      const AC = window.AudioContext || (window as any).webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.osc = this.ctx.createOscillator();
      this.osc.type = 'square';
      this.gainNode = this.ctx.createGain();
      this.gainNode.gain.value = 0;
      this.osc.connect(this.gainNode).connect(this.ctx.destination);
      this.osc.start();
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume();
  }

  update(active: boolean, frequencyHz: number, duty: number, muted: boolean, volume: number) {
    const params = buzzerAudioParams(active, frequencyHz, duty, muted, volume);
    // Exposed for live verification / debugging.
    (window as any).__steamBuzzerAudio = params;
    if (!this.ctx || !this.osc || !this.gainNode) return;
    const now = this.ctx.currentTime;
    if (params.audible) {
      this.osc.frequency.setTargetAtTime(params.frequencyHz, now, 0.01);
    }
    this.gainNode.gain.setTargetAtTime(params.gain, now, 0.015);
  }

  silence() {
    this.update(false, 0, 0, true, 0);
  }
}

export const buzzerAudio = new BuzzerAudio();
