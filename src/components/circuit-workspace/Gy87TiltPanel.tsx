import React from 'react';
import { cn } from '../../lib/utils';
import { gy87CompassPoint, gy87OrientationFromProps, gy87Reading } from '../../lib/gy87';

/**
 * GY-87 tilt panel: drag the little board to pitch/yaw it (Shift-drag
 * rolls), or use the sliders. Height drives BMP180 pressure, yaw
 * spins the compass, pitch/roll redistribute gravity over the
 * accelerometer axes — the readouts below are the same numbers the
 * sketch reads (shared model in lib/gy87.ts). Used beside the
 * component on canvas and again in the Properties sidebar.
 */
export const Gy87TiltPanel: React.FC<{
  comp: any;
  elementState?: any;
  onUpdateComponentProperty: (compId: string, key: string, value: any) => void;
  /** Fullscreen overlay variant: huge 3D board + side controls. */
  large?: boolean;
}> = ({ comp, elementState, onUpdateComponentProperty, large = false }) => {
  const set = (key: string, value: any) => onUpdateComponentProperty(comp.id, key, value);
  const metrics = elementState?.customMetrics || {};
  const o = gy87OrientationFromProps(comp.properties);
  const r = gy87Reading(o, {
    gxDegPerSec: Number(metrics.gxDegPerSec ?? 0),
    gyDegPerSec: Number(metrics.gyDegPerSec ?? 0),
    gzDegPerSec: Number(metrics.gzDegPerSec ?? 0),
  });
  const status = String(metrics.status || 'off');
  const live = status === 'live';
  const clampDeg = (v: number) => Math.max(-90, Math.min(90, Math.round(v)));
  const dragRef = React.useRef<{ x: number; y: number; pitch: number; roll: number; yaw: number } | null>(null);

  const slider = (label: string, key: string, value: number, min: number, max: number, unit: string, step = 1) => (
    <div key={key}>
      <div className={cn('flex justify-between font-semibold text-slate-300', large ? 'text-sm' : 'text-[11px]')}>
        <span>{label}</span>
        <span className="font-mono text-sky-300">{Math.round(value * 10) / 10}{unit}</span>
      </div>
      <input type="range" min={min} max={max} step={step} value={value} aria-label={label}
        onChange={(e) => set(key, parseFloat(e.target.value))}
        className={cn('w-full accent-sky-500 cursor-pointer', large && 'h-2.5')} />
    </div>
  );

  return (
    <div className={large ? 'flex h-full min-h-0 flex-col gap-3' : 'space-y-2'}>
      <div className={cn('font-bold text-sky-300', large ? 'text-xl' : 'text-[11px]')}>🧭 GY-87 IMU — tilt me! (MPU6050 + HMC5883L + BMP180)</div>
      <div className={cn('text-center px-2 rounded-lg font-black text-white', large ? 'py-2.5 text-base' : 'py-1.5 text-[11px]',
        live ? 'bg-emerald-600' : status === 'no-i2c' ? 'bg-amber-600' : 'bg-red-600')}>
        {live ? `● LIVE on I2C · heading ${Math.round(r.headingDeg)}° ${gy87CompassPoint(r.headingDeg)}`
          : status === 'no-i2c' ? '◌ Powered — wire SDA→A4, SCL→A5 for readings'
          : '○ No power — VCC_IN→5V (or 3V3→3.3V), GND→GND'}
      </div>

      <div className={large ? 'grid min-h-0 flex-1 gap-4 lg:grid-cols-[minmax(0,1fr)_400px]' : 'space-y-2'}>
      {/* Draggable 3D board: drag = yaw + pitch, Shift-drag = roll */}
      <div
        data-testid="gy87-3d-stage"
        className={cn('relative rounded-xl bg-slate-900 border border-slate-700 overflow-hidden cursor-grab active:cursor-grabbing touch-none select-none',
          large ? 'h-full min-h-[420px]' : 'h-[118px]')}
        style={{ perspective: large ? '1100px' : '520px' }}
        title="Drag to tilt: left/right = yaw (compass), up/down = pitch, Shift+drag = roll"
        onPointerDown={(e) => {
          (e.currentTarget as HTMLDivElement).setPointerCapture(e.pointerId);
          dragRef.current = { x: e.clientX, y: e.clientY, pitch: o.pitchDeg, roll: o.rollDeg, yaw: o.yawDeg };
        }}
        onPointerMove={(e) => {
          const d = dragRef.current;
          if (!d || !e.buttons) return;
          const dx = e.clientX - d.x;
          const dy = e.clientY - d.y;
          if (e.shiftKey) {
            set('rollDeg', clampDeg(d.roll + dx * 0.6));
          } else {
            set('yawDeg', Math.round(((d.yaw + dx * 0.8) % 360 + 360) % 360));
            set('pitchDeg', clampDeg(d.pitch - dy * 0.6));
          }
        }}
        onPointerUp={() => { dragRef.current = null; }}
      >
        {/* ground grid + compass rose behind the board */}
        <div className="absolute inset-0 opacity-25"
          style={{ backgroundImage: 'linear-gradient(#1e3a5f 1px, transparent 1px), linear-gradient(90deg, #1e3a5f 1px, transparent 1px)', backgroundSize: large ? '44px 44px' : '18px 18px' }} />
        <div className={cn('absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full border border-amber-500/50',
          large ? 'h-[min(72vh,640px)] w-[min(72vh,640px)] border-2' : 'h-[104px] w-[104px]')}>
          <span className={cn('absolute left-1/2 -translate-x-1/2 font-black text-red-400', large ? 'top-2 text-2xl' : 'top-0.5 text-[9px]')}>N</span>
          <span className={cn('absolute top-1/2 -translate-y-1/2 font-bold text-slate-400', large ? 'right-3 text-xl' : 'right-1 text-[9px]')}>E</span>
          <span className={cn('absolute left-1/2 -translate-x-1/2 font-bold text-slate-400', large ? 'bottom-2 text-xl' : 'bottom-0.5 text-[9px]')}>S</span>
          <span className={cn('absolute top-1/2 -translate-y-1/2 font-bold text-slate-400', large ? 'left-3 text-xl' : 'left-1 text-[9px]')}>W</span>
        </div>
        {/* the board itself, rotating in 3D */}
        <div className={cn('absolute left-1/2 top-1/2', large ? 'h-[min(44vh,380px)] w-[min(72vh,620px)]' : 'h-[72px] w-[118px]')}
          style={{
            transform: `translate(-50%, -50%) rotateZ(${-o.yawDeg}deg) rotateX(${o.pitchDeg}deg) rotateY(${-o.rollDeg}deg)`,
            transformStyle: 'preserve-3d',
            transition: dragRef.current ? 'none' : 'transform 120ms ease-out',
          }}>
          <div className={cn('absolute inset-0 bg-[#22639e] border-[#123c63] shadow-2xl flex flex-col items-center justify-center',
            large ? 'rounded-2xl border-4' : 'rounded-md border-2')}>
            <div className={cn('font-black text-white tracking-wide', large ? 'text-5xl' : 'text-[10px]')}>GY-87</div>
            <div className={cn('font-mono text-sky-200', large ? 'mt-2 text-lg' : 'text-[7px]')}>MPU6050 · HMC5883L · BMP180</div>
            <div className={cn('flex', large ? 'mt-6 gap-4' : 'mt-1 gap-1')}>
              <span className={cn('bg-[#16222e] border border-slate-500', large ? 'h-16 w-24 rounded-lg' : 'h-4 w-6 rounded-sm')} />
              <span className={cn('bg-[#16222e] border border-slate-500', large ? 'h-16 w-24 rounded-lg' : 'h-4 w-6 rounded-sm')} />
              <span className={cn('bg-[#16222e] border border-slate-500', large ? 'h-16 w-24 rounded-lg' : 'h-4 w-6 rounded-sm')} />
            </div>
            <div className={cn('absolute left-1/2 -translate-x-1/2 font-black text-red-300', large ? 'top-3 text-lg' : 'top-1 text-[8px]')}>▲ X front</div>
          </div>
        </div>
        <div className={cn('absolute font-mono text-slate-400', large ? 'bottom-3 left-4 text-sm' : 'bottom-1 left-2 text-[9px]')}>
          drag: yaw+pitch · Shift+drag: roll
        </div>
        <div className={cn('absolute font-mono font-bold text-amber-300', large ? 'right-4 top-3 text-2xl' : 'right-2 top-1 text-[10px]')}>
          {Math.round(r.headingDeg)}° {gy87CompassPoint(r.headingDeg)}
        </div>
      </div>

      <div className={large ? 'min-h-0 space-y-3 overflow-y-auto pr-1' : 'space-y-2'}>
      {slider('Pitch (front up +)', 'pitchDeg', o.pitchDeg, -90, 90, '°')}
      {slider('Roll (left up +)', 'rollDeg', o.rollDeg, -90, 90, '°')}
      {slider('Yaw / heading (0=N, 90=E)', 'yawDeg', o.yawDeg, 0, 359, '°')}
      {slider('Height above sea level', 'altitudeM', o.altitudeM, 0, 3000, ' m', 10)}
      {slider('Temperature', 'temperatureC', o.temperatureC, -10, 50, ' °C', 0.5)}

      <div className="flex gap-1.5">
        <button type="button" onClick={() => { set('pitchDeg', 0); set('rollDeg', 0); }}
          className={cn('flex-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold', large ? 'py-3 text-sm' : 'py-1.5 text-[11px]')}>
          ⚖ Level board
        </button>
        <button type="button" onClick={() => set('yawDeg', 0)}
          className={cn('flex-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold', large ? 'py-3 text-sm' : 'py-1.5 text-[11px]')}>
          🧭 Face North
        </button>
        <button type="button" onClick={() => set('altitudeM', 0)}
          className={cn('flex-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold', large ? 'py-3 text-sm' : 'py-1.5 text-[11px]')}>
          🌊 Sea level
        </button>
      </div>

      {/* Live readings — exactly what the sketch reads */}
      <div className={cn('grid grid-cols-2 rounded-lg bg-slate-900/80 border border-slate-800 font-mono',
        large ? 'gap-x-4 gap-y-2 px-4 py-3 text-sm' : 'gap-x-3 gap-y-0.5 px-2.5 py-2 text-[10.5px]',
        live ? 'text-slate-200' : 'text-slate-500')}>
        <div>Accel X <b className="text-sky-300">{r.ax.toFixed(2)}</b> m/s²</div>
        <div>Gyro X <b className="text-sky-300">{Math.round(r.gxDegPerSec)}</b> °/s</div>
        <div>Accel Y <b className="text-sky-300">{r.ay.toFixed(2)}</b> m/s²</div>
        <div>Gyro Y <b className="text-sky-300">{Math.round(r.gyDegPerSec)}</b> °/s</div>
        <div>Accel Z <b className="text-sky-300">{r.az.toFixed(2)}</b> m/s²</div>
        <div>Gyro Z <b className="text-sky-300">{Math.round(r.gzDegPerSec)}</b> °/s</div>
        <div>Heading <b className="text-amber-300">{Math.round(r.headingDeg)}° {gy87CompassPoint(r.headingDeg)}</b></div>
        <div>Mag <b className="text-amber-300">{r.magX.toFixed(0)},{r.magY.toFixed(0)},{r.magZ.toFixed(0)}</b> µT</div>
        <div>Pressure <b className="text-emerald-300">{r.pressureHpa.toFixed(1)}</b> hPa</div>
        <div>Temp <b className="text-emerald-300">{r.temperatureC.toFixed(1)}</b> °C</div>
      </div>
      <p className={cn('text-slate-400 leading-relaxed', large ? 'text-xs' : 'text-[10px]')}>
        Flat board: Accel Z = 9.81 (1g), X/Y = 0. Tilt and gravity spreads over the axes;
        the gyro only reads while you are actually rotating. Higher = lower pressure.
        Code: <span className="font-mono text-sky-300">mpu.getEvent(&amp;a,&amp;g,&amp;t)</span>,{' '}
        <span className="font-mono text-sky-300">compass.getHeading()</span>,{' '}
        <span className="font-mono text-sky-300">bmp.readPressure()</span> — SDA→A4, SCL→A5.
        {!live && ' Readings above are the target values; the sketch reads 0 until wired + powered.'}
      </p>
      </div>
      </div>
    </div>
  );
};

