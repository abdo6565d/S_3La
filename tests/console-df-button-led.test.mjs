/** Console tab in right sidebar, DFPlayer warnings + button-code track
 * flow, push-button press-and-hold (no panel), LED long/short legs. */
import { readFileSync } from 'node:fs';
import { CircuitPhysicsEngine, resetSimulationSession } from '../src/lib/sim/engine.ts';
import { WORKSPACE_COMPONENTS } from '../src/components/circuit-workspace/componentCatalog.ts';

let passed = 0, failed = 0;
const check = (n, c, d = '') => { c ? (passed++, console.log('  PASS ' + n)) : (failed++, console.log('  FAIL ' + n + ' ' + d)); };
const knobs = { distanceCm: 25, tempCelsius: 24, lightLux: 650, buttonPressed: false, potentiometerVal: 512, gasLevelPpm: 120, soilMoisturePercent: 45 };
const comp = (id, defId, properties = {}) => ({ id, defId, properties, x: 0, y: 0 });
const wire = (id, fc, fp, tc, tp) => ({ id, fromComponentId: fc, fromPinId: fp, toComponentId: tc, toPinId: tp, color: '#fff' });
let tick = 0;
function run(comps, wires, code, steps = 8) {
  let r = null; const allLogs = [];
  for (let i = 0; i < steps; i++) {
    r = CircuitPhysicsEngine.solve({ components: comps, wires, userCode: code, sensorKnobs: knobs, simulationTick: ++tick, stepMs: 150 });
    allLogs.push(...(r.serialLogs || []));
  }
  r.allLogs = allLogs;
  return r;
}
const uno = () => comp('uno', 'arduino-uno');
const src = (p) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');

console.log('DFPlayer warnings instead of silence');
{
  const df = comp('df', 'dfplayer-mini', { trackCount: 3 });
  const spk = comp('spk', 'speaker');
  const full = [wire('v', 'uno', '5v', 'df', 'vcc'), wire('g', 'uno', 'gnd-1', 'df', 'gnd'),
    wire('tx', 'df', 'tx', 'uno', 'd10'), wire('rx', 'df', 'rx', 'uno', 'd11'),
    wire('s1', 'df', 'spk1', 'spk', 'pos'), wire('s2', 'df', 'spk2', 'spk', 'neg')];
  const code = `SoftwareSerial dfSerial(10,11); DFRobotDFPlayerMini dfPlayer;
    void setup(){dfSerial.begin(9600);dfPlayer.begin(dfSerial);dfPlayer.volume(20);dfPlayer.play(3);}
    void loop(){delay(500);}`;

  resetSimulationSession();
  let r = run([uno(), df, spk], full, code);
  check('fully wired: track 3 (uploaded wav slot) playing, no warning',
    r.elementStates.df.customMetrics.playing === 'yes' && r.elementStates.df.customMetrics.track === 3 &&
    r.elementStates.df.customMetrics.warning === '', JSON.stringify(r.elementStates.df.customMetrics));

  resetSimulationSession();
  r = run([uno(), df, spk], full.filter(w => w.id !== 'v'), code);
  check('no power -> clear warning', /No power/.test(r.elementStates.df.customMetrics.warning),
    JSON.stringify(r.elementStates.df.customMetrics));

  resetSimulationSession();
  r = run([uno(), df, spk], full.filter(w => w.id !== 'tx' && w.id !== 'rx'), code);
  check('no TX/RX -> cross warning + warn log', /Cross TX/.test(r.elementStates.df.customMetrics.warning) &&
    (r.allLogs || []).some(l => /DFPlayer/.test(l.message || '')),
    JSON.stringify(r.elementStates.df.customMetrics));

  resetSimulationSession();
  r = run([uno(), df, spk], full.filter(w => w.id !== 's1'), code);
  check('no speaker -> speaker warning, commanded but silent',
    /speaker/i.test(r.elementStates.df.customMetrics.warning) &&
    r.elementStates.df.customMetrics.commanded === 'yes' &&
    r.elementStates.df.customMetrics.playing === 'no',
    JSON.stringify(r.elementStates.df.customMetrics));
}

console.log('DFPlayer button code (the sketch we sent him)');
{
  resetSimulationSession();
  const df = comp('df', 'dfplayer-mini', { trackCount: 3 });
  const spk = comp('spk', 'speaker');
  const btn = comp('btn', 'push-button', { isPressed: false, sensorValue: 0 });
  const wires = [wire('v', 'uno', '5v', 'df', 'vcc'), wire('g', 'uno', 'gnd-1', 'df', 'gnd'),
    wire('tx', 'df', 'tx', 'uno', 'd10'), wire('rx', 'df', 'rx', 'uno', 'd11'),
    wire('s1', 'df', 'spk1', 'spk', 'pos'), wire('s2', 'df', 'spk2', 'spk', 'neg'),
    wire('b1', 'btn', 'pin-1a', 'uno', 'd2'), wire('b2', 'btn', 'pin-2a', 'uno', 'gnd-2')];
  const code = `#include <SoftwareSerial.h>
    #include <DFRobotDFPlayerMini.h>
    SoftwareSerial dfSerial(10, 11);
    DFRobotDFPlayerMini dfPlayer;
    const int buttonPin = 2;
    const int totalTracks = 3;
    int currentTrack = 0;
    int lastButtonState = HIGH;
    void setup() {
      Serial.begin(9600); dfSerial.begin(9600);
      pinMode(buttonPin, INPUT_PULLUP);
      if (!dfPlayer.begin(dfSerial)) { Serial.println("DFPlayer not found!"); while (true) delay(100); }
      dfPlayer.volume(20);
    }
    void loop() {
      int buttonState = digitalRead(buttonPin);
      if (buttonState == LOW && lastButtonState == HIGH) {
        currentTrack++;
        if (currentTrack > totalTracks) currentTrack = 1;
        dfPlayer.play(currentTrack);
        delay(200);
      }
      lastButtonState = buttonState;
    }`;
  let r = run([uno(), df, spk, btn], wires, code);
  check('idle: nothing playing yet', r.elementStates.df.customMetrics.playing === 'no');
  btn.properties.isPressed = true; btn.properties.sensorValue = 100;
  r = run([uno(), df, spk, btn], wires, code);
  check('press 1 -> track 1 playing', r.elementStates.df.customMetrics.track === 1 &&
    r.elementStates.df.customMetrics.playing === 'yes', JSON.stringify(r.elementStates.df.customMetrics));
  btn.properties.isPressed = false; btn.properties.sensorValue = 0;
  r = run([uno(), df, spk, btn], wires, code);
  btn.properties.isPressed = true; btn.properties.sensorValue = 100;
  r = run([uno(), df, spk, btn], wires, code);
  check('press 2 -> track 2', r.elementStates.df.customMetrics.track === 2, JSON.stringify(r.elementStates.df.customMetrics));
  btn.properties.isPressed = false; btn.properties.sensorValue = 0;
  r = run([uno(), df, spk, btn], wires, code);
  btn.properties.isPressed = true; btn.properties.sensorValue = 100;
  r = run([uno(), df, spk, btn], wires, code);
  check('press 3 -> track 3 = uploaded file slot, playing',
    r.elementStates.df.customMetrics.track === 3 && r.elementStates.df.customMetrics.playing === 'yes',
    JSON.stringify(r.elementStates.df.customMetrics));
}

console.log('Push button: press-and-hold, no panel');
{
  const def = WORKSPACE_COMPONENTS.find(c => c.id === 'push-button');
  check('catalog sensor panel disabled', def.defaultProperties.sensorControl.enabled === false);
  const canvas = src('src/components/circuit-workspace/InteractiveCanvas.tsx');
  check('canvas press sets isPressed on mousedown, releases on mouseup',
    canvas.includes("comp.defId === 'push-button'") &&
    canvas.includes("'isPressed', true") && canvas.includes("'isPressed', false") &&
    canvas.includes("window.addEventListener('mouseup', release)"));
  check('canvas never shows sensor panel for button',
    canvas.includes("if (comp.defId === 'push-button') return null;"));
  const sidebar = src('src/components/circuit-workspace/RightSidebar.tsx');
  check('sidebar never shows sensor slider for button',
    sidebar.includes("selectedComponent.defId === 'push-button' ? null"));
}

console.log('LED long anode / short cathode');
{
  const def = WORKSPACE_COMPONENTS.find(c => c.id === 'led-5mm');
  const anode = def.pins.find(p => p.id === 'anode');
  const cathode = def.pins.find(p => p.id === 'cathode');
  check('anode pin clearly lower (longer leg) than cathode', anode.y - cathode.y >= 11,
    `anode y=${anode.y} cathode y=${cathode.y}`);
}

console.log('Console merged into right sidebar, hidden by default');
{
  const ws = src('src/components/circuit-workspace/CircuitWorkspace.tsx');
  check('no fixed console column in workspace', !ws.includes('<BottomDrawer'));
  check('console passed into right sidebar', ws.includes('consolePanel={{'));
  const sidebar = src('src/components/circuit-workspace/RightSidebar.tsx');
  check('console is a sidebar tab, default tab is properties',
    sidebar.includes("'properties' | 'code' | 'console'") &&
    sidebar.includes("useState<'properties' | 'code' | 'console'>('properties')") &&
    sidebar.includes("activeTab === 'console'"));
}

console.log(`\nconsole-df-button-led: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
