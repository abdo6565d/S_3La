import React, { useState } from 'react';
import CircuitWorkspace from './components/circuit-workspace/CircuitWorkspace';
import LineFollower3D from './components/LineFollower3D';
import EngineeringStudio from './components/EngineeringStudio';
import { TimerProvider } from './context/TimerContext';
import FloatingTimer from './components/FloatingTimer';
import UpdateNotification from './components/UpdateNotification';

const ModeSwitch = ({ mode, onMode, desktop }: { mode: Mode; onMode: (m: Mode) => void; desktop: boolean }) => (
  <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-[9999] flex bg-slate-900/95 border border-slate-700 rounded-full p-1 shadow-2xl" role="group" aria-label="2D or 3D lab">
    {(desktop ? (['2d', 'eng'] as const) : (['2d', '3d', 'eng'] as const)).map((m) => (
      <button key={m} type="button" aria-pressed={mode === m} aria-label={m === '2d' ? '2D circuit workspace' : m === '3d' ? '3D lab' : 'Engineering Studio'} onClick={() => onMode(m)}
        className={`px-5 py-1.5 rounded-full text-sm font-black tracking-wide transition-colors ${mode === m ? 'bg-orange-500 text-white' : 'text-slate-300 hover:text-white'}`}>
        {m === 'eng' ? 'Engineering' : m.toUpperCase()}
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

type Mode = '2d' | '3d' | 'eng';

export default function App() {
  const [mode, setMode] = useState<Mode>('2d');
  // Desktop keeps the fixed workspace (no 3D chooser) but gains Engineering.
  const effectiveMode: Mode = IS_DESKTOP && mode === '3d' ? '2d' : mode;

  return (
    <TimerProvider>
      <h1 className="sr-only">{effectiveMode === '2d' ? 'STEAM Lab — 2D Circuit Workspace' : effectiveMode === '3d' ? 'STEAM Lab — 3D Lab' : 'Steamivora — Engineering Studio'}</h1>
      <ModeSwitch mode={effectiveMode} onMode={setMode} desktop={IS_DESKTOP} />
      {effectiveMode === '2d' ? <CircuitWorkspace /> : effectiveMode === '3d' ? <LineFollower3D /> : <EngineeringStudio />}
      <FloatingTimer />
      {IS_DESKTOP && <UpdateNotification />}
    </TimerProvider>
  );
}
