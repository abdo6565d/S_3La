import React, { useEffect, useMemo, useRef, useState } from 'react';
import { STEAMIVORA_LOGO_DATA_URI } from './circuit-workspace/steamivoraLogo';
import { WORKSPACE_COMPONENTS } from './circuit-workspace/componentCatalog';
import { CircuitPhysicsEngine, resetSimulationSession } from '../lib/sim/engine';
import {
  ARENA, ENG_PARTS, Obstacle, PlacedEngPart, RobotPose, TechProject,
  buildPlan, buildPlanText, demoRobotProject, engPart,
  motorRatioFromState, parseReadings, stepRobot, ultrasonicDistanceCm, wheelDriveRatio,
} from '../lib/engineering';

/**
 * Engineering Studio — build the real body (robot chassis / house) from
 * realistic market parts, mount the SAME electronic components wired in
 * the Technology workspace (shared draft in localStorage), and run the
 * same Arduino code + circuit engine: the robot moves in the arena by
 * its motors, the ultrasonic measures real obstacle distance, and the
 * Build Plan lists everything needed to build it in real life.
 */

const nameOf = (defId: string, fallback?: string) =>
  fallback || WORKSPACE_COMPONENTS.find((c) => c.id === defId)?.name || defId;

function readTechProject(): TechProject | null {
  try {
    const comps = JSON.parse(localStorage.getItem('steam_circuit_components') || '[]');
    if (!Array.isArray(comps) || comps.length === 0) return null;
    return {
      title: localStorage.getItem('steam_circuit_title') || 'My Project',
      components: comps,
      wires: JSON.parse(localStorage.getItem('steam_circuit_wires') || '[]'),
      code: localStorage.getItem('steam_circuit_code') || '',
      sketches: JSON.parse(localStorage.getItem('steam_circuit_sketches') || '{}'),
    };
  } catch { return null; }
}

interface MotorLink { motorId: string; side: 'left' | 'right'; screws: number; }
interface EngState {
  buildType: 'robot' | 'house';
  placed: PlacedEngPart[];
  mounted: string[];
  obstacles: Obstacle[];
  motorLinks: MotorLink[];
}
const DEFAULT_STATE: EngState = {
  buildType: 'robot',
  placed: [
    { uid: 'p1', partId: 'acrylic-chassis', widthCm: 20, heightCm: 15, qty: 1, fastener: 'screws', fastenerCount: 8 },
    { uid: 'p2', partId: 'wheel-65', widthCm: 6.5, heightCm: 6.5, qty: 2, fastener: 'joint', fastenerCount: 2 },
    { uid: 'p3', partId: 'caster', widthCm: 3, heightCm: 3, qty: 1, fastener: 'screws', fastenerCount: 2 },
    { uid: 'p4', partId: 'sensor-mount', widthCm: 5, heightCm: 3, qty: 1, fastener: 'screws', fastenerCount: 2 },
  ],
  mounted: [],
  obstacles: [{ id: 'obs1', x: 215, y: 78, w: 24, h: 44 }],
  motorLinks: [],
};
function readEngState(): EngState {
  try {
    const raw = JSON.parse(localStorage.getItem('steam_engineering_v1') || 'null');
    return raw && Array.isArray(raw.placed) ? { ...DEFAULT_STATE, ...raw } : DEFAULT_STATE;
  } catch { return DEFAULT_STATE; }
}

const uid = () => Math.random().toString(36).slice(2, 9);
const KNOBS = { distanceCm: 200, tempCelsius: 24, lightLux: 650, buttonPressed: false, potentiometerVal: 512, gasLevelPpm: 120, soilMoisturePercent: 45 };

export default function EngineeringStudio() {
  const [project, setProject] = useState<TechProject | null>(() => readTechProject());
  const [usingDemo, setUsingDemo] = useState(false);
  const [state, setState] = useState<EngState>(readEngState);
  const [view, setView] = useState<'outside' | 'inside'>('outside');
  const [selectedUid, setSelectedUid] = useState<string | null>(null);
  const [running, setRunning] = useState(false);
  const [pose, setPose] = useState<RobotPose>({ x: 55, y: 100, heading: 0 });
  const [distance, setDistance] = useState(200);
  const [speed, setSpeed] = useState(0);
  const [crashed, setCrashed] = useState(false);
  const [serial, setSerial] = useState<string[]>([]);
  const [ledOn, setLedOn] = useState(false);
  const [motorStatus, setMotorStatus] = useState('Stopped');
  const tickRef = useRef(0);
  const poseRef = useRef(pose);
  poseRef.current = pose;
  const dragRef = useRef<{ id: string; dx: number; dy: number } | null>(null);
  const arenaRef = useRef<SVGSVGElement>(null);

  useEffect(() => { localStorage.setItem('steam_engineering_v1', JSON.stringify(state)); }, [state]);

  const electronics = useMemo(() => project?.components ?? [], [project]);
  const mountedComps = electronics.filter((c) => state.mounted.includes(c.id));
  const plan = useMemo(
    () => buildPlan(state.placed, mountedComps.map((c) => ({ name: nameOf(c.defId, c.name), defId: c.defId }))),
    [state.placed, mountedComps],
  );
  const selected = state.placed.find((p) => p.uid === selectedUid) ?? null;
  const printReadings = parseReadings(serial).filter((r) => !/^(distance|speed|motors?)$/i.test(r.label));

  const patch = (fn: (s: EngState) => EngState) => setState((s) => fn(s));
  const addPart = (partId: string) => {
    const def = engPart(partId);
    const part: PlacedEngPart = {
      uid: uid(), partId, widthCm: def.widthCm, heightCm: def.heightCm, qty: 1,
      fastener: def.kind === 'sheet' ? 'screws' : 'none', fastenerCount: def.kind === 'sheet' ? 4 : 0,
    };
    patch((s) => ({ ...s, placed: [...s.placed, part] }));
    setSelectedUid(part.uid);
  };
  const updatePart = (u: string, changes: Partial<PlacedEngPart>) =>
    patch((s) => ({ ...s, placed: s.placed.map((p) => (p.uid === u ? { ...p, ...changes } : p)) }));
  const toggleMount = (id: string) =>
    patch((s) => ({ ...s, mounted: s.mounted.includes(id) ? s.mounted.filter((m) => m !== id) : [...s.mounted, id] }));
  const mountAll = () => patch((s) => ({ ...s, mounted: electronics.map((c) => c.id) }));
  const linkOf = (motorId: string) => state.motorLinks.find((l) => l.motorId === motorId);
  const connectMotor = (motorId: string, side: 'left' | 'right') =>
    patch((s) => ({ ...s, motorLinks: [...s.motorLinks.filter((l) => l.motorId !== motorId && l.side !== side), { motorId, side, screws: 4 }] }));
  const setLinkScrews = (motorId: string, screws: number) =>
    patch((s) => ({ ...s, motorLinks: s.motorLinks.map((l) => l.motorId === motorId ? { ...l, screws: Math.max(0, Math.min(8, screws)) } : l) }));
  const disconnectMotor = (motorId: string) =>
    patch((s) => ({ ...s, motorLinks: s.motorLinks.filter((l) => l.motorId !== motorId) }));

  const loadDemo = () => {
    const demo = demoRobotProject();
    setProject(demo);
    setUsingDemo(true);
    patch((s) => ({ ...s, buildType: 'robot', mounted: demo.components.map((c) => c.id),
      motorLinks: [
        { motorId: 'eng-motor-l', side: 'left' as const, screws: 4 },
        { motorId: 'eng-motor-r', side: 'right' as const, screws: 4 },
      ] }));
    resetSim();
  };
  const reloadTech = () => { setProject(readTechProject()); setUsingDemo(false); };

  const resetSim = () => {
    setRunning(false);
    setPose({ x: 55, y: 100, heading: 0 });
    setCrashed(false);
    setSpeed(0);
    setSerial([]);
    tickRef.current = 0;
    resetSimulationSession();
  };

  /* ---- simulation loop: same engine, same code, arena physics ---- */
  useEffect(() => {
    if (!running || !project) return;
    const timer = window.setInterval(() => {
      const current = poseRef.current;
      const dist = ultrasonicDistanceCm(current, state.obstacles);
      setDistance(dist);
      const components = project.components.map((c) =>
        c.defId === 'hc-sr04' ? { ...c, properties: { ...c.properties, sensorValue: dist } } : c);
      const result = CircuitPhysicsEngine.solve({
        components, wires: project.wires, userCode: project.code,
        sketches: project.sketches, sensorKnobs: KNOBS,
        simulationTick: tickRef.current++, stepMs: 100,
      });
      const lines = result.serialLogs.map((l) => l.message);
      if (lines.length) setSerial((prev) => [...prev, ...lines].slice(-30));
      const motors = mountedComps.filter((c) => c.defId === 'dc-motor');
      const ratioFor = (side: 'left' | 'right') => {
        const link = state.motorLinks.find((l) => l.side === side);
        const motor = link ? motors.find((m) => m.id === link.motorId) : undefined;
        return wheelDriveRatio(motorRatioFromState(result.elementStates[motor?.id]), !!link && link.screws > 0);
      };
      const left = ratioFor('left');
      const right = ratioFor('right');
      const anyMotorPowered = motors.some((m) => Math.abs(motorRatioFromState(result.elementStates[m.id])) > 0.05);
      setMotorStatus(Math.abs(left) + Math.abs(right) > 0.05 ? 'Running'
        : anyMotorPowered ? 'Powered — not connected to a wheel' : 'Stopped');
      const stepped = stepRobot(current, left, right, 0.1, state.obstacles);
      setPose(stepped.pose);
      setSpeed(stepped.speedCmS);
      if (stepped.crashed) setCrashed(true);
      const led = mountedComps.find((c) => c.defId.startsWith('led'));
      if (led) setLedOn((result.elementStates[led.id]?.operatingRatio ?? 0) > 0.1);
    }, 100);
    return () => window.clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [running, project, state.obstacles, state.mounted, state.motorLinks]);

  const exportPlan = () => {
    const text = buildPlanText(project?.title ?? 'My Build', state.placed,
      mountedComps.map((c) => ({ name: nameOf(c.defId, c.name), defId: c.defId })));
    const url = URL.createObjectURL(new Blob([text], { type: 'text/plain' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = 'steamivora-build-plan.txt';
    a.click();
    URL.revokeObjectURL(url);
  };

  const arenaPoint = (e: React.PointerEvent) => {
    const rect = arenaRef.current?.getBoundingClientRect();
    if (!rect) return { x: 0, y: 0 };
    return { x: ((e.clientX - rect.left) / rect.width) * ARENA.widthCm, y: ((e.clientY - rect.top) / rect.height) * ARENA.heightCm };
  };

  const btn = 'px-3 py-1.5 rounded-full text-xs font-black transition-colors';
  const card = 'bg-[#0a1730] border border-slate-700/70 rounded-2xl p-3';

  return (
    <div className="min-h-screen bg-[#050f2d] text-slate-100 pb-24">
      {/* header: big logo top center */}
      <header className="relative flex items-center justify-center pt-3 pb-1 px-4">
        <div className="absolute left-4 flex gap-2">
          {(['robot', 'house'] as const).map((t) => (
            <button key={t} type="button" aria-pressed={state.buildType === t}
              onClick={() => patch((s) => ({ ...s, buildType: t }))}
              className={`${btn} ${state.buildType === t ? 'bg-orange-500 text-white' : 'bg-slate-800 text-slate-300'}`}>
              {t === 'robot' ? 'Robot' : 'House'}
            </button>
          ))}
        </div>
        <img src={STEAMIVORA_LOGO_DATA_URI} alt="Steamivora" className="h-20 w-auto" />
        <div className="absolute right-4 flex gap-2">
          {(['outside', 'inside'] as const).map((v) => (
            <button key={v} type="button" aria-pressed={view === v} onClick={() => setView(v)}
              className={`${btn} ${view === v ? 'bg-orange-500 text-white' : 'bg-slate-800 text-slate-300'}`}>
              {v === 'outside' ? 'Outside' : 'Inside'}
            </button>
          ))}
        </div>
      </header>
      <h2 className="text-center text-lg font-black tracking-wide">Engineering Studio
        <span className="block text-xs font-semibold text-slate-400">Build the real body, mount your Technology components, run your code</span>
      </h2>

      <div className="grid grid-cols-1 xl:grid-cols-[300px_1fr_320px] gap-3 p-3 max-w-[1800px] mx-auto">
        {/* left: parts library + From Technology */}
        <div className="flex flex-col gap-3">
          <section className={card} aria-label="Real parts library">
            <h3 className="font-black text-sm mb-1">Real Parts Library</h3>
            <p className="text-[11px] text-slate-400 mb-2">Real market parts with real sizes — click to add to your build.</p>
            <div className="grid grid-cols-2 gap-1.5 max-h-[330px] overflow-auto pr-1">
              {ENG_PARTS.map((p) => (
                <button key={p.id} type="button" onClick={() => addPart(p.id)}
                  className="text-left bg-slate-800/70 hover:bg-slate-700/70 border border-slate-700 rounded-xl p-2">
                  <span className="block h-7 rounded-md mb-1 border border-black/30" style={{ background: p.color }} aria-hidden />
                  <span className="block text-[11px] font-bold leading-tight">{p.name}</span>
                  <span className="block text-[10px] text-orange-300">{p.sizeLabel} · ~{p.priceEgp} EGP{p.cuttable ? ' · cuttable' : ''}</span>
                </button>
              ))}
            </div>
          </section>

          <section className={card} aria-label="From Technology">
            <div className="flex items-center justify-between">
              <h3 className="font-black text-sm">From Technology</h3>
              <button type="button" onClick={reloadTech} className="text-[11px] font-bold text-orange-300">Reload</button>
            </div>
            {project ? (
              <>
                <p className="text-[11px] text-slate-400 mb-2">
                  {usingDemo ? 'Demo project' : `Project: ${project.title}`} — same components, same wiring, same code.
                  Mount them inside your {state.buildType}.
                </p>
                <table className="w-full text-xs">
                  <tbody>
                    {electronics.map((c) => {
                      const mounted = state.mounted.includes(c.id);
                      return (
                        <tr key={c.id} className="border-b border-slate-800">
                          <td className="py-1.5 font-semibold">{nameOf(c.defId, c.name)}
                            {mounted && <span className="ml-2 text-[10px] bg-emerald-600/25 text-emerald-300 border border-emerald-600/50 rounded-full px-2 py-0.5">✓ Linked</span>}
                            {c.defId === 'dc-motor' && mounted && (() => {
                              const link = linkOf(c.id);
                              return link ? (
                                <span className="block mt-1 text-[11px] text-slate-300">
                                  Axle → {link.side} wheel · {link.screws} screws in chassis
                                  <button type="button" aria-label="Add screw" className="ml-2 bg-slate-700 rounded px-1.5" onClick={() => setLinkScrews(c.id, link.screws + 1)}>+ screw</button>
                                  <button type="button" aria-label="Remove screw" className="ml-1 bg-slate-700 rounded px-1.5" onClick={() => setLinkScrews(c.id, link.screws - 1)}>−</button>
                                  <button type="button" className="ml-1 text-red-300 font-bold" onClick={() => disconnectMotor(c.id)}>Disconnect</button>
                                </span>
                              ) : (
                                <span className="block mt-1">
                                  <button type="button" className="bg-orange-500 text-white rounded-full px-2 py-0.5 text-[11px] font-black" onClick={() => connectMotor(c.id, 'left')}>Connect to left wheel</button>
                                  <button type="button" className="bg-orange-500 text-white rounded-full px-2 py-0.5 text-[11px] font-black ml-1" onClick={() => connectMotor(c.id, 'right')}>right wheel</button>
                                </span>
                              );
                            })()}
                          </td>
                          <td className="py-1.5 text-right">
                            <button type="button" aria-pressed={mounted} onClick={() => toggleMount(c.id)}
                              className={`${btn} ${mounted ? 'bg-emerald-600 text-white' : 'bg-slate-700 text-slate-200'}`}>
                              {mounted ? 'Mounted ✓' : 'Mount'}
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
                <button type="button" onClick={mountAll} className={`${btn} bg-orange-500 text-white mt-2 w-full`}>Mount all</button>
              </>
            ) : (
              <div className="text-xs text-slate-300">
                <p className="mb-2">No Technology project yet. Build a circuit in 2D first — or try the demo robot:</p>
                <button type="button" onClick={loadDemo} className={`${btn} bg-orange-500 text-white w-full`}>
                  Load demo: Uno + Ultrasonic + 2 Motors
                </button>
              </div>
            )}
            {project && !usingDemo && (
              <button type="button" onClick={loadDemo} className="text-[11px] font-bold text-slate-400 mt-2">
                Or load the demo robot project
              </button>
            )}
          </section>
        </div>

        {/* center: arena / house */}
        <section className={card} aria-label="Build arena">
          <div className="flex flex-wrap items-center gap-2 mb-2">
            <button type="button" onClick={() => { if (!running) resetSimulationSession(); setRunning(!running); }}
              className={`${btn} ${running ? 'bg-red-500 text-white' : 'bg-emerald-600 text-white'}`}>
              {running ? 'Stop' : 'Run simulation'}
            </button>
            <button type="button" onClick={resetSim} className={`${btn} bg-slate-700 text-slate-100`}>Reset robot</button>
            <button type="button" className={`${btn} bg-slate-700 text-slate-100`}
              onClick={() => patch((s) => ({ ...s, obstacles: [...s.obstacles, { id: uid(), x: 150, y: 30, w: 24, h: 40 }] }))}>
              Add obstacle
            </button>
            <span className="text-xs font-bold text-slate-300">
              Ultrasonic: <span className="text-orange-300">{distance.toFixed(0)} cm</span> · Speed: {speed} cm/s
              {crashed && <span className="text-red-400"> · CRASHED into obstacle!</span>}
            </span>
          </div>

          {state.buildType === 'robot' ? (
            <svg ref={arenaRef} viewBox={`0 0 ${ARENA.widthCm} ${ARENA.heightCm}`} className="w-full rounded-xl bg-white"
              role="img" aria-label="Robot arena, drag obstacles to move them"
              onPointerMove={(e) => {
                if (!dragRef.current) return;
                const p = arenaPoint(e);
                const { id, dx, dy } = dragRef.current;
                patch((s) => ({ ...s, obstacles: s.obstacles.map((o) => o.id === id ? { ...o, x: Math.max(0, Math.min(ARENA.widthCm - o.w, p.x - dx)), y: Math.max(0, Math.min(ARENA.heightCm - o.h, p.y - dy)) } : o) }));
              }}
              onPointerUp={() => { dragRef.current = null; }}>
              {Array.from({ length: 15 }, (_, i) => (
                <line key={'v' + i} x1={i * 20} y1={0} x2={i * 20} y2={ARENA.heightCm} stroke="#e2e8f0" strokeWidth={0.4} />
              ))}
              {Array.from({ length: 10 }, (_, i) => (
                <line key={'h' + i} x1={0} y1={i * 20} x2={ARENA.widthCm} y2={i * 20} stroke="#e2e8f0" strokeWidth={0.4} />
              ))}
              {state.obstacles.map((o) => (
                <g key={o.id} className="cursor-move"
                  onPointerDown={(e) => { const p = arenaPoint(e); dragRef.current = { id: o.id, dx: p.x - o.x, dy: p.y - o.y }; }}>
                  <rect x={o.x + 2.5} y={o.y + 2.5} width={o.w} height={o.h} rx={1.5} fill="#000" opacity={0.18} />
                  <rect x={o.x} y={o.y} width={o.w} height={o.h} rx={1.5} fill="#c98a4b" stroke="#8a5a2b" strokeWidth={0.8} />
                  <line x1={o.x} y1={o.y + o.h / 2} x2={o.x + o.w} y2={o.y + o.h / 2} stroke="#a06a35" strokeWidth={0.7} />
                  <line x1={o.x + o.w / 2} y1={o.y} x2={o.x + o.w / 2} y2={o.y + o.h} stroke="#a06a35" strokeWidth={0.7} />
                  <rect x={o.x + o.w / 2 - 2} y={o.y} width={4} height={o.h} fill="#e7c493" opacity={0.55} />
                </g>
              ))}
              {/* ultrasonic beam */}
              <line x1={pose.x + Math.cos(pose.heading) * 11} y1={pose.y + Math.sin(pose.heading) * 11}
                x2={pose.x + Math.cos(pose.heading) * (11 + Math.min(distance, 120))}
                y2={pose.y + Math.sin(pose.heading) * (11 + Math.min(distance, 120))}
                stroke="#f97316" strokeWidth={1.2} strokeDasharray="3 2" opacity={0.8} />
              {/* robot: realistic acrylic chassis, TT motors, wheels, screws */}
              <ellipse cx={pose.x + 2} cy={pose.y + 3} rx={15} ry={11} fill="#000" opacity={0.16} />
              <g transform={`translate(${pose.x} ${pose.y}) rotate(${(pose.heading * 180) / Math.PI})`}>
                {/* wheels with tire tread + hub */}
                {[-1, 1].map((side) => (
                  <g key={side}>
                    <rect x={-6.5} y={side > 0 ? 8 : -11.6} width={13} height={3.6} rx={1.8} fill="#111827" />
                    {[-5, -2.5, 0, 2.5, 5].map((x) => (
                      <line key={x} x1={x} y1={side > 0 ? 8.3 : -11.3} x2={x - 1} y2={side > 0 ? 11.3 : -8.3} stroke="#374151" strokeWidth={0.7} />
                    ))}
                    <rect x={-2.2} y={side > 0 ? 8.7 : -10.9} width={4.4} height={2.2} rx={1} fill="#d1d5db" />
                  </g>
                ))}
                {/* yellow TT motors + axle to each wheel */}
                {[-1, 1].map((side) => {
                  const link = state.motorLinks.find((l) => (side < 0 ? l.side === 'left' : l.side === 'right'));
                  return (
                    <g key={'m' + side}>
                      <rect x={-5.5} y={side > 0 ? 3.4 : -7.6} width={9} height={4.2} rx={1} fill="#facc15" stroke="#a16207" strokeWidth={0.5} />
                      <rect x={3.5} y={side > 0 ? 4.4 : -6.6} width={2.4} height={2.2} fill="#e5e7eb" stroke="#9ca3af" strokeWidth={0.4} />
                      {link && <line x1={-1} y1={side > 0 ? 7.6 : -7.6} x2={-1} y2={side > 0 ? 9.8 : -9.8} stroke="#6b7280" strokeWidth={1.1} />}
                      {link && Array.from({ length: link.screws }, (_, i) => (
                        <g key={i}>
                          <circle cx={-4.5 + i * 2.4} cy={side > 0 ? 5.5 : -5.5} r={0.85} fill="#e5e7eb" stroke="#6b7280" strokeWidth={0.35} />
                          <line x1={-5.1 + i * 2.4} y1={side > 0 ? 5.5 : -5.5} x2={-3.9 + i * 2.4} y2={side > 0 ? 5.5 : -5.5} stroke="#6b7280" strokeWidth={0.35} />
                        </g>
                      ))}
                    </g>
                  );
                })}
                {/* clear acrylic chassis with drilled holes */}
                <rect x={-11} y={-8} width={22} height={16} rx={3} fill="#bae6fd" fillOpacity={view === 'inside' ? 0.3 : 0.55} stroke="#0284c7" strokeWidth={0.8} />
                {[-9.5, -6, 6, 9.5].map((x) => [-6.5, 6.5].map((y) => (
                  <circle key={`${x}-${y}`} cx={x} cy={y} r={0.9} fill="#fff" stroke="#0284c7" strokeWidth={0.3} />
                )))}
                {/* Arduino Uno: blue board, chip, headers */}
                <g>
                  <rect x={-8.5} y={-3.6} width={10.5} height={7.2} rx={1} fill="#0e7490" stroke="#164e63" strokeWidth={0.5} />
                  <rect x={-5.5} y={-1.6} width={5} height={3.2} rx={0.4} fill="#111827" />
                  {[-7.5, -5.5, -3.5, -1.5, 0.5].map((x) => (
                    <rect key={x} x={x} y={-3.4} width={1.1} height={1} fill="#f8fafc" />
                  ))}
                  <rect x={-8.2} y={1.8} width={2.6} height={1.5} fill="#d1d5db" />
                  <circle cx={1} cy={2.4} r={0.7} fill="#22c55e" />
                </g>
                {/* battery pack */}
                <rect x={3.2} y={-6.8} width={6.4} height={4.4} rx={0.8} fill="#1f2937" stroke="#000" strokeWidth={0.4} />
                <text x={6.4} y={-3.9} textAnchor="middle" fontSize={2.1} fontWeight="bold" fill="#facc15">7.4V</text>
                {/* wires */}
                <path d="M2 -1 Q5 -3 6.5 -4" stroke="#ef4444" fill="none" strokeWidth={0.55} />
                <path d="M2 1 Q4 3 6 4.5" stroke="#111827" fill="none" strokeWidth={0.55} />
                <path d="M-3 3.6 Q0 5.5 4 5" stroke="#f97316" fill="none" strokeWidth={0.55} />
                {/* ultrasonic: blue board, two metal eyes */}
                <g>
                  <rect x={8.2} y={-3.4} width={3.4} height={6.8} rx={0.8} fill="#1d4ed8" stroke="#172554" strokeWidth={0.5} />
                  {[-1.7, 1.7].map((y) => (
                    <g key={y}>
                      <circle cx={10.6} cy={y} r={1.45} fill="#e5e7eb" stroke="#6b7280" strokeWidth={0.45} />
                      <circle cx={10.6} cy={y} r={0.85} fill="#9ca3af" />
                      <circle cx={10.6} cy={y} r={0.4} fill="#374151" />
                    </g>
                  ))}
                </g>
                {view === 'inside' && ledOn && <circle cx={4} cy={-5} r={1.6} fill="#fde047" stroke="#f59e0b" />}
              </g>
              {/* distance badge like the reference */}
              <g>
                <rect x={pose.x + Math.cos(pose.heading) * 34 - 11} y={pose.y + Math.sin(pose.heading) * 34 - 14} width={22} height={9} rx={3} fill="#fff" stroke="#e2e8f0" />
                <circle cx={pose.x + Math.cos(pose.heading) * 34 - 7.5} cy={pose.y + Math.sin(pose.heading) * 34 - 9.5} r={1.4} fill="#f97316" />
                <text x={pose.x + Math.cos(pose.heading) * 34 + 2} y={pose.y + Math.sin(pose.heading) * 34 - 6.8} textAnchor="middle" fontSize={5.2} fontWeight="bold" fill="#0f172a">{distance.toFixed(0)} cm</text>
              </g>
            </svg>
          ) : (
            <svg viewBox="0 0 300 200" className="w-full rounded-xl bg-white" role="img" aria-label="House build">
              <rect x={70} y={70} width={160} height={105} fill={view === 'inside' ? '#fef3c7' : '#d6a35c'} stroke="#92400e" strokeWidth={2} />
              <polygon points="55,72 150,18 245,72" fill="#b45309" stroke="#78350f" strokeWidth={2} />
              {view === 'outside' ? (
                <>
                  <rect x={135} y={120} width={30} height={55} fill="#78350f" />
                  <circle cx={159} cy={150} r={2.4} fill="#facc15" />
                  <rect x={88} y={92} width={34} height={30} fill="#bae6fd" stroke="#92400e" strokeWidth={2} />
                  <rect x={180} y={92} width={34} height={30} fill="#bae6fd" stroke="#92400e" strokeWidth={2} />
                  <text x={150} y={195} textAnchor="middle" fontSize={9} fill="#334155">MDF house — press Inside to see the electronics</text>
                </>
              ) : (
                <>
                  <rect x={88} y={120} width={52} height={34} rx={3} fill="#0f766e" />
                  <text x={114} y={140} textAnchor="middle" fontSize={10} fontWeight="bold" fill="#fff">Arduino</text>
                  <circle cx={185} cy={95} r={11} fill={ledOn ? '#fde047' : '#e2e8f0'} stroke="#f59e0b" strokeWidth={2} />
                  <text x={185} y={118} textAnchor="middle" fontSize={8} fill="#334155">Light {ledOn ? 'ON' : 'OFF'}</text>
                  <path d="M140 130 Q165 115 176 102" stroke="#ef4444" fill="none" strokeWidth={2.4} />
                  <path d="M140 145 Q170 150 205 140" stroke="#111827" fill="none" strokeWidth={2.4} />
                  <rect x={198} y={128} width={26} height={16} rx={2} fill="#0ea5e9" />
                  <text x={211} y={139} textAnchor="middle" fontSize={7} fontWeight="bold" fill="#fff">Sensor</text>
                  {mountedComps.slice(0, 6).map((c, i) => (
                    <text key={c.id} x={80} y={86 + i * 0} fontSize={0}>{nameOf(c.defId, c.name)}</text>
                  ))}
                  <text x={150} y={195} textAnchor="middle" fontSize={9} fill="#334155">
                    Inside: {mountedComps.length} mounted component{mountedComps.length === 1 ? '' : 's'} wired by your code
                  </text>
                </>
              )}
            </svg>
          )}

          {/* placed parts editor */}
          <h3 className="font-black text-sm mt-3 mb-1">Your build ({state.placed.length} parts)</h3>
          <div className="flex flex-wrap gap-1.5">
            {state.placed.map((p) => {
              const def = engPart(p.partId);
              return (
                <button key={p.uid} type="button" onClick={() => setSelectedUid(p.uid)}
                  className={`text-left rounded-xl border p-2 text-[11px] ${selectedUid === p.uid ? 'border-orange-400 bg-orange-500/15' : 'border-slate-700 bg-slate-800/70'}`}>
                  <span className="block h-4 rounded mb-1" style={{ background: def.color }} aria-hidden />
                  <b>{def.name}</b> ×{p.qty}
                  <span className="block text-slate-400">{p.widthCm} × {p.heightCm} cm{p.fastener !== 'none' ? ` · ${p.fastenerCount} ${p.fastener}` : ''}</span>
                </button>
              );
            })}
          </div>
          {selected && (
            <div className="mt-2 bg-slate-800/70 border border-slate-700 rounded-xl p-3 text-xs">
              <div className="flex items-center justify-between mb-2">
                <b>{engPart(selected.partId).name}</b>
                <button type="button" className="text-red-300 font-bold"
                  onClick={() => { patch((s) => ({ ...s, placed: s.placed.filter((p) => p.uid !== selected.uid) })); setSelectedUid(null); }}>
                  Remove
                </button>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                <label>Qty
                  <input type="number" min={1} max={50} value={selected.qty} className="w-full bg-slate-900 rounded px-2 py-1 mt-0.5"
                    onChange={(e) => updatePart(selected.uid, { qty: Math.max(1, Number(e.target.value) || 1) })} />
                </label>
                <label>{engPart(selected.partId).cuttable ? 'Cut width (cm)' : 'Width (cm)'}
                  <input type="number" min={1} max={100} value={selected.widthCm} disabled={!engPart(selected.partId).cuttable}
                    className="w-full bg-slate-900 rounded px-2 py-1 mt-0.5 disabled:opacity-50"
                    onChange={(e) => updatePart(selected.uid, { widthCm: Math.max(1, Number(e.target.value) || 1) })} />
                </label>
                <label>{engPart(selected.partId).cuttable ? 'Cut height (cm)' : 'Height (cm)'}
                  <input type="number" min={1} max={100} value={selected.heightCm} disabled={!engPart(selected.partId).cuttable}
                    className="w-full bg-slate-900 rounded px-2 py-1 mt-0.5 disabled:opacity-50"
                    onChange={(e) => updatePart(selected.uid, { heightCm: Math.max(1, Number(e.target.value) || 1) })} />
                </label>
                <label>Fastened with
                  <select value={selected.fastener} className="w-full bg-slate-900 rounded px-2 py-1 mt-0.5"
                    onChange={(e) => updatePart(selected.uid, { fastener: e.target.value as PlacedEngPart['fastener'], fastenerCount: selected.fastenerCount || 4 })}>
                    <option value="none">Nothing</option>
                    <option value="screws">Screws M3</option>
                    <option value="joint">Joints</option>
                    <option value="hinge">Hinges</option>
                    <option value="glue">Hot glue</option>
                  </select>
                </label>
              </div>
              {selected.fastener !== 'none' && (
                <label className="block mt-2">How many {selected.fastener}?
                  <input type="number" min={0} max={100} value={selected.fastenerCount}
                    className="w-24 bg-slate-900 rounded px-2 py-1 ml-2"
                    onChange={(e) => updatePart(selected.uid, { fastenerCount: Math.max(0, Number(e.target.value) || 0) })} />
                </label>
              )}
            </div>
          )}

          {/* bottom readings bar: auto from the student's prints + live sensors */}
          <div className="mt-3 grid grid-cols-2 sm:grid-cols-4 gap-2" aria-label="Readings">
            <div className="bg-[#0a1730] border border-slate-700 rounded-2xl px-4 py-3">
              <span className="block text-[11px] text-slate-400 font-bold">Motors</span>
              <b className={motorStatus === 'Running' ? 'text-emerald-400 text-lg' : 'text-red-400 text-lg'}>{motorStatus}</b>
            </div>
            <div className="bg-[#0a1730] border border-slate-700 rounded-2xl px-4 py-3">
              <span className="block text-[11px] text-slate-400 font-bold">Distance</span>
              <b className="text-lg">{distance.toFixed(0)} cm</b>
            </div>
            <div className="bg-[#0a1730] border border-slate-700 rounded-2xl px-4 py-3">
              <span className="block text-[11px] text-slate-400 font-bold">Speed</span>
              <b className="text-lg">{speed} cm/s</b>
            </div>
            {printReadings.slice(0, 5).map((r) => (
              <div key={r.label} className="bg-[#0a1730] border border-orange-500/40 rounded-2xl px-4 py-3">
                <span className="block text-[11px] text-orange-300 font-bold">{r.label}</span>
                <b className="text-lg">{r.value}</b>
              </div>
            ))}
            {printReadings.length === 0 && (
              <div className="bg-[#0a1730] border border-dashed border-slate-700 rounded-2xl px-4 py-3 text-[11px] text-slate-400">
                Readings from your code prints appear here automatically
              </div>
            )}
          </div>
        </section>

        {/* right: build plan */}
        <section className={card} aria-label="Build Plan">
          <h3 className="font-black text-sm">Build Plan</h3>
          <p className="text-[11px] text-slate-400 mb-2">Everything you need to build it in real life, exactly like the simulation.</p>
          <table className="w-full text-xs">
            <tbody>
              {plan.lines.map((l, i) => (
                <tr key={i} className="border-b border-slate-800">
                  <td className="py-1.5"><b>{l.name}</b><span className="block text-[10px] text-slate-400">{l.detail}</span></td>
                  <td className="py-1.5 text-center">×{l.qty}</td>
                  <td className="py-1.5 text-right whitespace-nowrap">~{l.totalEgp} EGP</td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="flex justify-between font-black text-sm mt-2">
            <span>{plan.totalPieces} pieces</span><span className="text-orange-300">~{plan.totalEgp} EGP</span>
          </div>
          <button type="button" onClick={exportPlan} className={`${btn} bg-orange-500 text-white w-full mt-3`}>Export Plan</button>
          <p className="text-[10px] text-slate-500 mt-2">Prices are Egypt market estimates. Physics here is strong educational simulation, not a 100% copy of reality.</p>
        </section>
      </div>
    </div>
  );
}
