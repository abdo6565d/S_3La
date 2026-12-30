import React from 'react';
import { createPortal } from 'react-dom';
import { cn } from '../../lib/utils';
import { resistorBands, formatResistance, resistanceOhmsFromProps } from '../../lib/resistorBands';
import { DfPlayerSoundsPanel } from './RightSidebar';
import { Gy87TiltPanel } from './Gy87TiltPanel';

/**
 * Quick controls that appear BESIDE the selected component on the canvas
 * (never covering it), so the student does not have to hunt through the
 * right sidebar: RFID cards + tap, DFPlayer SD upload, LED colour,
 * resistor / potentiometer value + unit.
 */
interface Props {
  comp: any;
  elementState?: any;
  onUpdateComponentProperty?: (compId: string, key: string, value: any) => void;
}

const shell = 'absolute left-[calc(100%+14px)] top-0 min-w-[240px] max-w-[300px] bg-slate-950/95 border border-orange-500/60 rounded-xl p-2.5 shadow-2xl backdrop-blur-md pointer-events-auto z-40 select-none space-y-2';
const stop = {
  onClick: (e: React.MouseEvent) => e.stopPropagation(),
  onMouseDown: (e: React.MouseEvent) => e.stopPropagation(),
  onPointerDown: (e: React.PointerEvent) => e.stopPropagation(),
};


export const QuickControlsOverlay: React.FC<Props> = ({ comp, elementState, onUpdateComponentProperty }) => {
  if (!onUpdateComponentProperty) return null;
  const set = (key: string, value: any) => onUpdateComponentProperty(comp.id, key, value);
  const metrics = elementState?.customMetrics || {};

  if (comp.defId === 'rfid-rc522') {
    const cards: any[] = Array.isArray(comp.properties.rfidCards) ? comp.properties.rfidCards : [];
    const sel = Math.min(Math.max(0, Number(comp.properties.selectedCardIndex ?? 0)), Math.max(0, cards.length - 1));
    const present = Boolean(comp.properties.cardPresent);
    const access = metrics.access || (present ? (cards[sel]?.authorized === false ? 'denied' : 'granted') : 'none');
    return (
      <div className={shell} {...stop}>
        <div className="text-[11px] font-bold text-sky-300">💳 RFID Cards — pick one &amp; tap it</div>
        <div className="space-y-1">
          {cards.map((card, i) => (
            <button key={i} type="button" onClick={() => set('selectedCardIndex', i)}
              className={cn('w-full flex items-center gap-2 px-2 py-1.5 rounded-lg border text-left text-[11px] font-mono',
                i === sel ? 'border-sky-400 bg-slate-900 text-white' : 'border-slate-800 bg-slate-900/60 text-slate-300 hover:border-slate-600')}>
              <span>{card.shape === 'fob' ? '🔵' : '⬜'}</span>
              <span className="font-bold">{card.uid || '—'}</span>
              <span className={cn('ml-auto text-[9px] font-bold', card.authorized === false ? 'text-red-400' : 'text-emerald-400')}>
                {card.authorized === false ? 'NOT authorized' : 'authorized ✓'}
              </span>
            </button>
          ))}
        </div>
        <div className="flex gap-1.5">
          <button type="button"
            onClick={() => { set('cardPresent', true); set('tapCounter', Number(comp.properties.tapCounter ?? 0) + 1); }}
            className="flex-1 py-1.5 rounded-lg bg-orange-500 hover:bg-orange-400 text-white text-xs font-bold">
            👆 Tap / Present card
          </button>
          <button type="button" onClick={() => set('cardPresent', false)}
            className="flex-1 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold">
            Remove card
          </button>
        </div>
        {present && (
          <div className={cn('text-center py-1.5 rounded-lg text-xs font-black text-white',
            access === 'denied' ? 'bg-red-600' : 'bg-emerald-600')}>
            {access === 'denied' ? '✕ ACCESS DENIED' : '✓ ACCESS GRANTED'} · {cards[sel]?.uid}
          </div>
        )}
        <p className="text-[10px] text-slate-400 leading-relaxed">
          Add / edit cards &amp; UIDs in the Properties panel. Wire 3.3V (not 5V!), SDA→D10, RST→D9.
        </p>
      </div>
    );
  }

  if (comp.defId === 'dfplayer-mini') {
    return (
      <div className={shell} {...stop}>
        <div className="text-[11px] font-bold text-sky-300">🎵 MP3 Player — SD card sounds</div>
        {metrics.playing === 'yes' ? (
          <div className="text-center py-1.5 rounded-lg text-xs font-black text-white bg-emerald-600">
            ▶ PLAYING track {metrics.track} · VOL {metrics.volume ?? 20}
          </div>
        ) : metrics.warning ? (
          <div className="text-center py-1.5 px-2 rounded-lg text-[11px] font-bold text-white bg-red-600">
            {String(metrics.warning)}
          </div>
        ) : metrics.commanded === 'yes' ? (
          <div className="text-center py-1.5 rounded-lg text-[11px] font-bold text-white bg-amber-600">
            Track {metrics.track} commanded — check speaker / power
          </div>
        ) : (
          <div className="text-center py-1 rounded-lg text-[11px] font-semibold text-slate-300 bg-slate-800">
            ✓ Wired &amp; powered — ready. Run the code to play.
          </div>
        )}
        <DfPlayerSoundsPanel componentId={comp.id} onUpdateComponentProperty={onUpdateComponentProperty} />
      </div>
    );
  }

  if (comp.defId === 'led-5mm') {
    const colors: Array<[string, string]> = [
      ['Red', '#ef4444'], ['Green', '#22c55e'], ['Blue', '#3b82f6'],
      ['Yellow', '#eab308'], ['White', '#f8fafc'], ['Orange', '#f97316'],
    ];
    const cur = comp.properties.color || 'Red';
    return (
      <div className={shell} {...stop}>
        <div className="text-[11px] font-bold text-sky-300">💡 LED Colour (5mm)</div>
        <div className="grid grid-cols-3 gap-1.5">
          {colors.map(([name, hex]) => (
            <button key={name} type="button" onClick={() => set('color', name)}
              className={cn('flex items-center gap-1.5 px-2 py-1.5 rounded-lg border text-[11px] font-bold',
                cur === name ? 'border-sky-400 bg-slate-800 text-white' : 'border-slate-800 bg-slate-900/60 text-slate-300 hover:border-slate-600')}>
              <span className="w-3.5 h-3.5 rounded-full border border-black/40 shrink-0" style={{ backgroundColor: hex }} />
              {name}
            </button>
          ))}
        </div>
        <p className="text-[10px] text-slate-400">Body + glow change together. Blue/White ≈3.2V, Red ≈2.0V forward voltage in the engine.</p>
      </div>
    );
  }

  if (comp.defId === 'resistor-220' || comp.defId === 'resistor-10k' || comp.defId === 'potentiometer') {
    const isPot = comp.defId === 'potentiometer';
    const fallback = comp.defId === 'resistor-220' ? 220 : 10000;
    const ohms = resistanceOhmsFromProps(comp.properties, fallback);
    const bands = resistorBands(ohms);
    const curValue = Number(comp.properties.resistanceValue ?? (comp.defId === 'resistor-220' ? 220 : 10));
    const curUnit = String(comp.properties.resistanceUnit ?? (comp.defId === 'resistor-220' ? 'Ω' : 'kΩ'));
    const setValue = (value: number, unit: string) => {
      const mult = unit.startsWith('M') ? 1_000_000 : unit.startsWith('k') ? 1000 : 1;
      set('resistanceValue', value);
      set('resistanceUnit', unit);
      set('resistance', formatResistance(value * mult));
    };
    return (
      <div className={shell} {...stop}>
        <div className="text-[11px] font-bold text-sky-300">
          {isPot ? '🎛️ Potentiometer — total value' : '🟫 Resistor — value'}
        </div>
        <div className="flex gap-1.5">
          <input type="number" min="0.1" step="any" value={curValue} aria-label="Resistance value"
            onChange={(e) => setValue(Math.max(0.1, parseFloat(e.target.value) || 0.1), curUnit)}
            className="flex-1 min-w-0 bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-sm text-white font-mono" />
          <select value={curUnit} aria-label="Resistance unit"
            onChange={(e) => setValue(curValue, e.target.value)}
            className="bg-slate-900 border border-slate-700 rounded-lg px-2 py-1.5 text-sm text-white">
            <option value="Ω">Ω ohm</option>
            <option value="kΩ">kΩ kilo</option>
            <option value="MΩ">MΩ mega</option>
          </select>
        </div>
        <div className="flex flex-wrap gap-1">
          {([[100, 'Ω'], [220, 'Ω'], [1, 'kΩ'], [4.7, 'kΩ'], [10, 'kΩ'], [100, 'kΩ'], [1, 'MΩ']] as Array<[number, string]>).map(([v, u]) => (
            <button key={`${v}${u}`} type="button" onClick={() => setValue(v, u)}
              className={cn('px-2 py-1 rounded text-[11px] font-mono font-bold',
                Math.abs(ohms - v * (u === 'MΩ' ? 1e6 : u === 'kΩ' ? 1000 : 1)) < 0.5
                  ? 'bg-orange-500 text-white' : 'bg-slate-800 hover:bg-slate-700 text-slate-200')}>
              {v}{u}
            </button>
          ))}
        </div>
        {!isPot && (
          <div className="flex items-center gap-1.5">
            {bands.colors.map((c, i) => (
              <span key={i} title={bands.names[i]} className="w-5 h-7 rounded border border-slate-700" style={{ backgroundColor: c }} />
            ))}
            <span className="text-[11px] font-mono text-slate-300 ml-1">{bands.names.join(' · ')} = {formatResistance(ohms)}</span>
          </div>
        )}
        {isPot && (
          <p className="text-[10px] text-slate-400 leading-relaxed">
            Total <b className="text-slate-200">{formatResistance(ohms)}</b>
            {metrics.upperOhms !== undefined && <> · upper {formatResistance(Number(metrics.upperOhms))} + lower {formatResistance(Number(metrics.lowerOhms))} (wiper {metrics.wiperPercent}%)</>}
            . The knob/slider splits this total in the engine.
          </p>
        )}
      </div>
    );
  }

  if (comp.defId === 'nrf24l01') {
    const status = String(metrics.status || 'searching');
    const channel = Number(comp.properties.channel ?? 76);
    return (
      <div className={shell} {...stop}>
        <div className="text-[11px] font-bold text-sky-300">📻 nRF24L01 Radio — 2.4GHz</div>
        <div className={cn('text-center py-1.5 rounded-lg text-xs font-black text-white',
          status === 'linked' ? 'bg-emerald-600' : status === 'overvoltage' ? 'bg-red-600' : 'bg-amber-600')}>
          {status === 'linked' ? '● LINKED to partner radio'
            : status === 'overvoltage' ? '⚠ 5V ON VCC — 3.3V ONLY, IT BURNS!'
            : status === 'off' ? '○ NO POWER — VCC to 3.3V, GND to GND'
            : '◌ SEARCHING — same channel + pipe as partner?'}
        </div>
        <div>
          <div className="flex justify-between text-[11px] font-semibold text-slate-300">
            <span>Channel</span><span className="font-mono text-sky-300">{channel}</span>
          </div>
          <input type="range" min="0" max="125" step="1" value={channel} aria-label="nRF24 channel"
            onChange={(e) => set('channel', parseInt(e.target.value))}
            className="w-full accent-sky-500 cursor-pointer" />
        </div>
        <div className="flex items-center gap-1.5">
          <label className="text-[11px] font-semibold text-slate-300 shrink-0">Pipe address</label>
          <input type="text" value={String(comp.properties.pipeAddress ?? '00001')} aria-label="Pipe address"
            onChange={(e) => set('pipeAddress', e.target.value)}
            className="flex-1 min-w-0 bg-slate-900 border border-slate-700 rounded-lg px-2 py-1 text-[11px] font-mono text-white" />
        </div>
        <div className="flex gap-1.5">
          {(['transmitter', 'receiver'] as const).map((r) => (
            <button key={r} type="button" onClick={() => set('role', r)}
              className={cn('flex-1 py-1.5 rounded-lg text-[11px] font-bold border',
                (comp.properties.role || 'transmitter') === r
                  ? 'border-sky-400 bg-slate-800 text-white' : 'border-slate-800 bg-slate-900/60 text-slate-300')}>
              {r === 'transmitter' ? '📤 Transmitter' : '📥 Receiver'}
            </button>
          ))}
        </div>
        <p className="text-[10px] text-slate-400 leading-relaxed">
          VCC→<b className="text-red-300">3.3V only</b>, GND→GND, CE/CSN→pins in <span className="font-mono text-sky-300">RF24 radio(CE, CSN)</span>,
          SCK→D13, MOSI→D11, MISO→D12. Channel/address here are defaults — <span className="font-mono">setChannel()</span> /
          <span className="font-mono"> openWritingPipe()</span> in code override them. Role is for Auto-Code; in code,
          <span className="font-mono"> startListening()</span> = receiver.
          {metrics.txCount !== undefined && <> Sent {metrics.txCount} · Received {metrics.rxCount} packets.</>}
        </p>
      </div>
    );
  }

  if (comp.defId === 'hc05-bluetooth') {
    const status = String(metrics.status || 'searching');
    const role = comp.properties.role || 'slave';
    return (
      <div className={shell} {...stop}>
        <div className="text-[11px] font-bold text-sky-300">🔵 HC-05 Bluetooth</div>
        <div className={cn('text-center py-1.5 rounded-lg text-xs font-black text-white',
          status === 'linked' ? 'bg-emerald-600' : status === 'overvoltage' ? 'bg-red-600' : 'bg-amber-600')}>
          {status === 'linked' ? `● LINKED${metrics.partnerName ? ` to "${metrics.partnerName}"` : ''}`
            : status === 'overvoltage' ? '⚠ VCC TOO HIGH — 3.6-6V ONLY'
            : status === 'off' ? '○ NO POWER — VCC to 5V, GND to GND'
            : status === 'disabled' ? '○ EN PIN LOW — MODULE OFF'
            : '◌ SEARCHING — not paired yet'}
        </div>
        <div className="flex gap-1.5">
          {(['master', 'slave'] as const).map((r) => (
            <button key={r} type="button" onClick={() => set('role', r)}
              className={cn('flex-1 py-1.5 rounded-lg text-[11px] font-bold border',
                role === r ? 'border-sky-400 bg-slate-800 text-white' : 'border-slate-800 bg-slate-900/60 text-slate-300')}>
              {r === 'master' ? '👑 Master' : '🎧 Slave'}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-1.5">
          <label className="text-[11px] font-semibold text-slate-300 shrink-0 w-[74px]">My name</label>
          <input type="text" value={String(comp.properties.deviceName ?? 'HC-05')} aria-label="Device name"
            onChange={(e) => set('deviceName', e.target.value)}
            className="flex-1 min-w-0 bg-slate-900 border border-slate-700 rounded-lg px-2 py-1 text-[11px] font-mono text-white" />
        </div>
        <div className="flex items-center gap-1.5">
          <label className="text-[11px] font-semibold text-slate-300 shrink-0 w-[74px]">Pair with</label>
          <input type="text" value={String(comp.properties.pairWith ?? 'HC-05')} aria-label="Pair with name"
            onChange={(e) => set('pairWith', e.target.value)}
            className="flex-1 min-w-0 bg-slate-900 border border-slate-700 rounded-lg px-2 py-1 text-[11px] font-mono text-white" />
        </div>
        <p className="text-[10px] text-slate-400 leading-relaxed">
          One master + one slave: the master pairs with the slave whose <b className="text-slate-200">name</b> matches
          its “Pair with”. Cross wires: TXD→Arduino RX pin, RXD←Arduino TX pin, then
          <span className="font-mono text-sky-300"> SoftwareSerial(rx, tx)</span> in code. STATE pin = HIGH when linked.
        </p>
      </div>
    );
  }

  if (comp.defId === 'gy87-imu') {
    // Near-fullscreen overlay (portal to body, escaping the canvas
    // transform): the little beside-the-component panel was far too
    // small to tilt the board and read the compass comfortably.
    return <Gy87FullscreenOverlay comp={comp} elementState={elementState}
      onUpdateComponentProperty={onUpdateComponentProperty} />;
  }

  return null;
};

/** GY-87 near-fullscreen control overlay: huge draggable 3D board,
 * compass rose, height/temperature sliders and live readings.
 * Closes with the ✕ button, Esc, or a click on the backdrop; the
 * component stays selected, so re-clicking it reopens the panel. */
const Gy87FullscreenOverlay: React.FC<Props> = ({ comp, elementState, onUpdateComponentProperty }) => {
  const [closed, setClosed] = React.useState(false);
  React.useEffect(() => { setClosed(false); }, [comp.id]);
  React.useEffect(() => {
    if (closed) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setClosed(true); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [closed]);
  if (closed || !onUpdateComponentProperty) return null;
  return createPortal(
    <div
      className="fixed inset-0 z-[90] flex items-center justify-center bg-slate-950/80 p-2 backdrop-blur-sm sm:p-3"
      onClick={(e) => { e.stopPropagation(); setClosed(true); }}
      onMouseDown={(e) => e.stopPropagation()}
      onPointerDown={(e) => e.stopPropagation()}
    >
      <div
        role="dialog" aria-label="GY-87 IMU control panel"
        className="relative flex h-[96vh] w-[98vw] max-w-[1800px] flex-col rounded-2xl border-2 border-orange-500/70 bg-slate-950/95 p-4 shadow-2xl sm:p-5"
        onClick={(e) => e.stopPropagation()}
      >
        <button type="button" aria-label="Close GY-87 panel" title="Close (Esc)"
          onClick={() => setClosed(true)}
          className="absolute right-3 top-3 z-10 flex h-11 w-11 items-center justify-center rounded-full bg-red-600 text-xl font-black text-white shadow-lg hover:bg-red-500">
          ✕
        </button>
        <Gy87TiltPanel large comp={comp} elementState={elementState}
          onUpdateComponentProperty={onUpdateComponentProperty} />
      </div>
    </div>,
    document.body,
  );
};
