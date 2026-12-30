/** Piezo buzzer: tone freq/duration, noTone, PWM, digital HIGH, disconnect. */
import { CircuitPhysicsEngine, resetSimulationSession } from '../src/lib/sim/engine.ts';
import { buzzerAudioParams } from '../src/lib/buzzerAudio.ts';
let passed = 0, failed = 0;
const check = (n, c, d = '') => { c ? (passed++, console.log('  PASS ' + n)) : (failed++, console.log('  FAIL ' + n + ' ' + d)); };
const knobs = { distanceCm: 25, tempCelsius: 24, lightLux: 650, buttonPressed: false, potentiometerVal: 512, gasLevelPpm: 120, soilMoisturePercent: 45 };
const comp = (id, defId, properties = {}) => ({ id, defId, properties, x: 0, y: 0 });
const wire = (id, fc, fp, tc, tp) => ({ id, fromComponentId: fc, fromPinId: fp, toComponentId: tc, toPinId: tp, color: '#fff' });

function scenario(code) {
  resetSimulationSession();
  const comps = [comp('uno', 'arduino-uno'), comp('bz', 'piezo-buzzer')];
  let wires = [wire('s', 'uno', 'd8', 'bz', 'pos'), wire('g', 'bz', 'gnd', 'uno', 'gnd-1')];
  let tick = 0;
  const step = (n = 4) => {
    let r = null;
    for (let i = 0; i < n; i++) r = CircuitPhysicsEngine.solve({ components: comps, wires, userCode: code, sensorKnobs: knobs, simulationTick: tick++, stepMs: 150 });
    return r;
  };
  return { step, setWires: (w) => { wires = w; }, getWires: () => wires };
}

console.log('Buzzer tone / noTone / duration');
{
  const { step, setWires, getWires } = scenario('void setup(){} void loop(){tone(8,440);delay(200);}');
  let r = step();
  check('tone 440 active at 440Hz', r.buzzerActive && r.buzzerFrequency === 440, `${r.buzzerFrequency}`);
  setWires(getWires().filter((w) => w.id !== 's'));
  r = step(2);
  check('signal wire disconnected -> silent', !r.buzzerActive && r.elementStates.bz.customMetrics.frequencyHz === 0);
}
{
  const { step } = scenario('void setup(){} void loop(){tone(8,1760);delay(200);}');
  const r = step();
  check('tone 1760 active at 1760Hz (higher pitch)', r.buzzerActive && r.buzzerFrequency === 1760, `${r.buzzerFrequency}`);
}
{
  const { step } = scenario('void setup(){tone(8,880,300);} void loop(){delay(100);}');
  check('tone with duration sounds first', step(1).buzzerActive);
  check('tone duration elapsed -> silent', !step(6).buzzerActive);
}
{
  const { step } = scenario('void setup(){tone(8,880);} void loop(){delay(300);noTone(8);delay(1000);}');
  step(1);
  check('noTone stops the buzzer', !step(6).buzzerActive);
}
{
  const { step, setWires, getWires } = scenario('void setup(){pinMode(8,OUTPUT);digitalWrite(8,HIGH);} void loop(){delay(100);}');
  let r = step();
  check('digitalWrite HIGH -> active buzzer at own freq', r.buzzerActive && r.buzzerFrequency === 2000, `${r.buzzerFrequency}`);
  setWires(getWires().filter((w) => w.id !== 'g'));
  r = step(2);
  check('ground disconnected -> silent', !r.buzzerActive);
}
{
  const { step } = scenario('void setup(){} void loop(){analogWrite(8,128);delay(100);}');
  const r = step();
  check('analogWrite PWM -> 490Hz carrier, duty ~0.5', r.buzzerActive && r.buzzerFrequency === 490 && Math.abs(r.elementStates.bz.customMetrics.duty - 0.5) < 0.02,
    `${r.buzzerFrequency} duty=${r.elementStates.bz.customMetrics.duty}`);
}
{
  const { step } = scenario('void setup(){} void loop(){analogWrite(8,0);delay(100);}');
  check('analogWrite 0 -> silent', !step().buzzerActive);
}

console.log('Buzzer audio params (Web Audio mapping)');
{
  const a = buzzerAudioParams(true, 440, 1, false, 0.7);
  const b = buzzerAudioParams(true, 1760, 1, false, 0.7);
  check('higher freq -> higher oscillator pitch', a.audible && b.audible && b.frequencyHz > a.frequencyHz);
  check('muted -> inaudible gain 0', !buzzerAudioParams(true, 440, 1, true, 0.7).audible && buzzerAudioParams(true, 440, 1, true, 0.7).gain === 0);
  check('inactive -> inaudible', !buzzerAudioParams(false, 440, 1, false, 0.7).audible);
  check('volume scales gain', buzzerAudioParams(true, 440, 1, false, 1).gain > buzzerAudioParams(true, 440, 1, false, 0.3).gain);
  check('PWM duty scales gain', buzzerAudioParams(true, 490, 1, false, 0.7).gain > buzzerAudioParams(true, 490, 0.25, false, 0.7).gain);
}

console.log(`\nBuzzer audio: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
