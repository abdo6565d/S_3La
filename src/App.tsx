import React, { useState } from 'react';
import CircuitWorkspace from './components/circuit-workspace/CircuitWorkspace';
import LineFollower3D from './components/LineFollower3D';
import { TimerProvider } from './context/TimerContext';
import FloatingTimer from './components/FloatingTimer';
import UpdateNotification from './components/UpdateNotification';

const ModeSwitch = ({ mode, onMode }: { mode: '2d' | '3d'; onMode: (m: '2d' | '3d') => void }) => (
  <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-[9999] flex bg-slate-900/95 border border-slate-700 rounded-full p-1 shadow-2xl" role="group" aria-label="2D or 3D lab">
    {(['2d', '3d'] as const).map((m) => (
      <button key={m} type="button" aria-pressed={mode === m} aria-label={m === '2d' ? '2D circuit workspace' : '3D lab'} onClick={() => onMode(m)}
        className={`px-5 py-1.5 rounded-full text-sm font-black tracking-wide transition-colors ${mode === m ? 'bg-orange-500 text-white' : 'text-slate-300 hover:text-white'}`}>
        {m.toUpperCase()}
      </button>
    ))}
  </div>
);

// Desktop (Electron) build: VITE_DESKTOP=1 at build time, or the preload
// bridge at runtime. The desktop app shows the fixed workspace with no
// 2D/3D chooser; the web build keeps the switch.
const IS_DESKTOP =
  import.meta.env.VITE_DESKTOP === '1' ||
  (typeof window !== 'undefined' &&
    (window as unknown as { steamivoraDesktop?: { isDesktop?: boolean } })
      .steamivoraDesktop?.isDesktop === true);

export default function App() {
  const [mode, setMode] = useState<'2d' | '3d'>('2d');
  const effectiveMode = IS_DESKTOP ? '2d' : mode;

  return (
    <TimerProvider>
      {effectiveMode === '2d'
        ? <h1 className="sr-only">STEAM Lab — 2D Circuit Workspace</h1>
        : <h1 className="sr-only">STEAM Lab — 3D Lab</h1>}
      {!IS_DESKTOP && <ModeSwitch mode={mode} onMode={setMode} />}
      {effectiveMode === '2d' ? <CircuitWorkspace /> : <LineFollower3D />}
      <FloatingTimer />
      {IS_DESKTOP && <UpdateNotification />}
    </TimerProvider>
  );
}
