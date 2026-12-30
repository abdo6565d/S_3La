import React, { useEffect, useRef, useState } from 'react';
import { Play, Pause, RotateCcw, Box, Home, Radio, Eraser, Move3d, Maximize, PanelRightClose, PanelRightOpen } from 'lucide-react';
import {
  buildTrack, readSensors, arduinoLogic, stepPose, startPose,
  signedDistanceToTrack, sensorPositions, LINE_HALF_WIDTH, Pose, stepPhysics,
} from '../lib/sim/lineFollower';

const track = buildTrack();
type Tool = 'orbit' | 'block' | 'house' | 'sensor' | 'erase';
interface Placed { id: number; kind: 'block' | 'house' | 'sensor'; attached: boolean; x: number; y: number; color: string }
const COLORS = ['#f97316', '#22c55e', '#38bdf8', '#e879f9', '#facc15'];

export default function LineFollower3D() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [running, setRunning] = useState(true);
  const [basePwm, setBasePwm] = useState(150);
  const [gain, setGain] = useState(55);
  const [invert, setInvert] = useState(false);
  const [gravity, setGravity] = useState(9.8);
  const [friction, setFriction] = useState(0.8);
  const [power, setPower] = useState(1);
  const [mass, setMass] = useState(1);
  const [tool, setTool] = useState<Tool>('orbit');
  const [panelOpen, setPanelOpen] = useState(true);
  const panelOpenRef = useRef(true); panelOpenRef.current = panelOpen;
  const [objects, setObjects] = useState<Placed[]>([
    { id: 1, kind: 'house', attached: false, x: 0, y: 0, color: '#38bdf8' },
    { id: 2, kind: 'block', attached: true, x: -0.05, y: 0, color: '#e879f9' },
  ]);
  const objectsRef = useRef(objects); objectsRef.current = objects;
  const [hud, setHud] = useState({ sensors: [0, 0, 1, 0, 0], left: 0, right: 0, error: 0, off: false, laps: 0, crash: false });
  const HOME_CAM = { yaw: -0.6, pitch: 0.92, zoomF: 1, panX: 0, panY: 0 };
  const state = useRef({
    pose: startPose(track), angleAcc: 0, vel: { v: 0, omega: 0 },
    cam: { ...HOME_CAM }, camTarget: { ...HOME_CAM },
    drag: null as null | { x: number; y: number; mode: 'orbit' | 'pan' },
    pointers: new Map<number, { x: number; y: number }>(), pinchD: 0,
  });
  const resetView = () => { state.current.camTarget = { ...HOME_CAM }; };
  const params = useRef({ basePwm, gain, invert, running, gravity, friction, power, mass });
  params.current = { basePwm, gain, invert, running, gravity, friction, power, mass };

  const reset = () => { state.current.pose = startPose(track); state.current.angleAcc = 0; state.current.vel = { v: 0, omega: 0 }; setRunning(true); };

  useEffect(() => {
    let raf = 0; let last = performance.now(); let hudAt = 0;
    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      const dt = Math.min(0.05, (now - last) / 1000); last = now;
      const s = state.current; const p = params.current;
      const sensors = readSensors(track, s.pose);
      const cmd = arduinoLogic(sensors, p.basePwm, p.gain, p.invert);
      const crash = objectsRef.current.some((o) => o.kind === 'house' && Math.hypot(o.x - s.pose.x, o.y - s.pose.y) < 0.32);
      if (p.running && !crash) {
        const prev = Math.atan2(s.pose.y / 2.1, s.pose.x / 3.2);
        const stepped = stepPhysics(s.pose, s.vel, cmd, dt, p); s.pose = stepped.pose; s.vel = stepped.vel;
        const cur = Math.atan2(s.pose.y / 2.1, s.pose.x / 3.2);
        let d = cur - prev; if (d > Math.PI) d -= 2 * Math.PI; if (d < -Math.PI) d += 2 * Math.PI;
        s.angleAcc += d;
      }
      if (now - hudAt > 120) {
        hudAt = now;
        setHud({ sensors, left: crash ? 0 : cmd.leftPwm, right: crash ? 0 : cmd.rightPwm, error: cmd.error, off: !cmd.onLine, crash, laps: Math.max(0, Math.floor(Math.abs(s.angleAcc) / (2 * Math.PI))) });
      }
      // Smooth camera: ease current toward target every frame
      const k = 1 - Math.pow(0.0015, dt);
      (Object.keys(s.cam) as (keyof typeof s.cam)[]).forEach((key) => { s.cam[key] += (s.camTarget[key] - s.cam[key]) * k; });
      draw(s.pose, sensors);
    };
    const draw = (pose: Pose, sensors: number[]) => {
      const cv = canvasRef.current; if (!cv) return;
      const ctx = cv.getContext('2d'); if (!ctx) return;
      const cw = cv.clientWidth, ch = cv.clientHeight;
      if (!cw || !ch) return;
      const W = Math.round(cw * devicePixelRatio), H = Math.round(ch * devicePixelRatio);
      if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
      const s = state.current;
      // Fit the whole track to the canvas, then apply user zoom factor
      const panelW = panelOpenRef.current && cw > 700 ? 344 : 0;
      const fitZoom = Math.min((cw - panelW) / 7.4, ch / 4.4);
      const zoom = fitZoom * s.cam.zoomF;
      (s as any).effZoom = zoom;
      const project = (x: number, y: number, z = 0) => {
        const cy = Math.cos(s.cam.yaw), sy = Math.sin(s.cam.yaw);
        const rx = x * cy - y * sy, ry = x * sy + y * cy;
        const scale = zoom * devicePixelRatio;
        return {
          x: W / 2 + (rx * zoom + s.cam.panX - panelW / 2) * devicePixelRatio,
          y: H / 2 + (ry * Math.cos(s.cam.pitch) * zoom + s.cam.panY - z * zoom) * devicePixelRatio,
          depth: ry,
        };
      };
      const grad = ctx.createLinearGradient(0, 0, 0, H);
      grad.addColorStop(0, '#0b1226'); grad.addColorStop(1, '#111c3a');
      ctx.fillStyle = grad; ctx.fillRect(0, 0, W, H);
      // Floor grid
      ctx.strokeStyle = 'rgba(120,150,255,0.12)'; ctx.lineWidth = 1;
      for (let i = -5; i <= 5; i++) {
        let a = project(i, -4), b = project(i, 4); ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
        a = project(-5, i * 0.8); b = project(5, i * 0.8); ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
      }
      // Track: white border then black line
      const strokeTrack = (widthM: number, color: string) => {
        ctx.strokeStyle = color; ctx.lineWidth = widthM * zoom * devicePixelRatio; ctx.lineJoin = 'round';
        ctx.beginPath();
        track.forEach((pt, i) => { const q = project(pt.x, pt.y); i ? ctx.lineTo(q.x, q.y) : ctx.moveTo(q.x, q.y); });
        ctx.closePath(); ctx.stroke();
      };
      strokeTrack(LINE_HALF_WIDTH * 2 + 0.05, '#e8ecf5');
      strokeTrack(LINE_HALF_WIDTH * 2, '#101318');
      const polyEarly = (pts: { x: number; y: number }[], fill: string) => { ctx.fillStyle = fill; ctx.beginPath(); pts.forEach((q, i) => i ? ctx.lineTo(q.x, q.y) : ctx.moveTo(q.x, q.y)); ctx.closePath(); ctx.fill(); };
      // Placed houses / obstacles (world-fixed)
      const drawBox = (cx: number, cy: number, half: number, h: number, color: string, theta = 0) => {
        const c = Math.cos(theta), sn = Math.sin(theta);
        const pt = (a: number, b: number, z: number) => project(cx + a * c - b * sn, cy + a * sn + b * c, z);
        polyEarly([pt(half, half, 0), pt(half, -half, 0), pt(half, -half, h), pt(half, half, h)], color);
        polyEarly([pt(half, half, 0), pt(-half, half, 0), pt(-half, half, h), pt(half, half, h)], color + 'cc');
        polyEarly([pt(half, half, h), pt(half, -half, h), pt(-half, -half, h), pt(-half, half, h)], '#f8fafc');
      };
      objectsRef.current.filter((o) => !o.attached).forEach((o) => {
        drawBox(o.x, o.y, 0.22, 0.34, o.color);
        const roof = project(o.x, o.y, 0.52); const e1 = project(o.x - 0.28, o.y - 0.28, 0.34); const e2 = project(o.x + 0.28, o.y - 0.28, 0.34);
        const e3 = project(o.x + 0.28, o.y + 0.28, 0.34); const e4 = project(o.x - 0.28, o.y + 0.28, 0.34);
        polyEarly([e1, e2, roof], '#b45309'); polyEarly([e2, e3, roof], '#92400e'); polyEarly([e3, e4, roof], '#b45309'); polyEarly([e4, e1, roof], '#92400e');
      });
      // Robot body (box) + wheels + IR bar
      const fx = Math.cos(pose.theta), fy = Math.sin(pose.theta), lx = -fy, ly = fx;
      const corner = (f: number, l: number, z: number) => project(pose.x + fx * f + lx * l, pose.y + fy * f + ly * l, z);
      const poly = (pts: { x: number; y: number }[], fill: string) => {
        ctx.fillStyle = fill; ctx.beginPath(); pts.forEach((q, i) => i ? ctx.lineTo(q.x, q.y) : ctx.moveTo(q.x, q.y)); ctx.closePath(); ctx.fill();
      };
      const L = 0.13, Wd = 0.085, Hb = 0.055;
      poly([corner(L, Wd, 0.02), corner(L, -Wd, 0.02), corner(L, -Wd, Hb), corner(L, Wd, Hb)], '#f97316'); // front
      poly([corner(L, Wd, 0.02), corner(-L, Wd, 0.02), corner(-L, Wd, Hb), corner(L, Wd, Hb)], '#c2410c'); // left side
      poly([corner(-L, -Wd, 0.02), corner(L, -Wd, 0.02), corner(L, -Wd, Hb), corner(-L, -Wd, Hb)], '#9a3412'); // right side
      poly([corner(L, Wd, Hb), corner(L, -Wd, Hb), corner(-L, -Wd, Hb), corner(-L, Wd, Hb)], '#1e3a8a'); // top (Mindivora navy)
      // Arduino + L298N blocks on top
      poly([corner(0.02, 0.045, Hb + 0.012), corner(0.02, -0.045, Hb + 0.012), corner(-0.09, -0.045, Hb + 0.012), corner(-0.09, 0.045, Hb + 0.012)], '#0f766e');
      poly([corner(0.11, 0.04, Hb + 0.01), corner(0.11, -0.04, Hb + 0.01), corner(0.04, -0.04, Hb + 0.01), corner(0.04, 0.04, Hb + 0.01)], '#b91c1c');
      // Attached builder parts — stuck to chassis, move/rotate with car
      objectsRef.current.filter((o) => o.attached).forEach((o, idx) => {
        const wx = pose.x + fx * o.x + lx * o.y, wy = pose.y + fy * o.x + ly * o.y;
        if (o.kind === 'sensor') {
          const q = project(wx, wy, 0.09);
          ctx.fillStyle = Math.abs(signedDistanceToTrack(track, wx, wy)) <= LINE_HALF_WIDTH ? '#22c55e' : '#facc15';
          ctx.beginPath(); ctx.arc(q.x, q.y, 8 * devicePixelRatio, 0, 7); ctx.fill();
          ctx.strokeStyle = '#111827'; ctx.lineWidth = 2; ctx.stroke();
        } else {
          const half = 0.045, z0 = 0.07 + (idx % 3) * 0.001;
          const pt = (a: number, b: number, z: number) => project(wx + fx * a + lx * b, wy + fy * a + ly * b, z);
          poly([pt(half, half, z0), pt(half, -half, z0), pt(half, -half, z0 + 0.09), pt(half, half, z0 + 0.09)], o.color);
          poly([pt(half, half, z0 + 0.09), pt(half, -half, z0 + 0.09), pt(-half, -half, z0 + 0.09), pt(-half, half, z0 + 0.09)], '#f8fafc');
        }
      });
      // Wheels
      [[0, Wd + 0.015], [0, -Wd - 0.015]].forEach(([f, l]) => {
        const c = corner(f, l, 0.035);
        ctx.fillStyle = '#111827'; ctx.beginPath(); ctx.arc(c.x, c.y, 0.035 * zoom * devicePixelRatio, 0, 7); ctx.fill();
        ctx.fillStyle = '#facc15'; ctx.beginPath(); ctx.arc(c.x, c.y, 0.014 * zoom * devicePixelRatio, 0, 7); ctx.fill();
      });
      // IR array bar + sensor lights
      const sp = sensorPositions(pose);
      ctx.strokeStyle = '#e5e7eb'; ctx.lineWidth = 3 * devicePixelRatio; ctx.beginPath();
      sp.forEach((pt, i) => { const q = project(pt.x, pt.y, 0.015); i ? ctx.lineTo(q.x, q.y) : ctx.moveTo(q.x, q.y); }); ctx.stroke();
      sp.forEach((pt, i) => {
        const q = project(pt.x, pt.y, 0.015);
        ctx.fillStyle = sensors[i] ? '#22c55e' : '#ef4444';
        ctx.beginPath(); ctx.arc(q.x, q.y, 5 * devicePixelRatio, 0, 7); ctx.fill();
      });
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, []);

  const clampCam = () => {
    const t = state.current.camTarget;
    t.pitch = Math.max(0.18, Math.min(1.42, t.pitch));
    t.zoomF = Math.max(0.45, Math.min(3.5, t.zoomF));
    const maxPan = 420 * t.zoomF;
    t.panX = Math.max(-maxPan, Math.min(maxPan, t.panX));
    t.panY = Math.max(-maxPan, Math.min(maxPan, t.panY));
  };

  return (
    <div className="fixed inset-0 bg-[#0b1226] text-white overflow-hidden">
      {/* Fullscreen 3D scene — fills the whole page, top to bottom */}
      <canvas ref={canvasRef} data-testid="line-follower-3d-canvas"
        className="absolute inset-0 block h-full w-full touch-none cursor-grab active:cursor-grabbing"
        onContextMenu={(e) => e.preventDefault()}
        onPointerDown={(e) => {
          const s = state.current;
          (e.target as HTMLElement).setPointerCapture(e.pointerId);
          s.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
          if (s.pointers.size === 2) {
            const [a, b] = [...s.pointers.values()];
            s.pinchD = Math.hypot(a.x - b.x, a.y - b.y); s.drag = null; return;
          }
          if (tool !== 'orbit' && e.button === 0) {
            const rect = (e.target as HTMLElement).getBoundingClientRect();
            const zoom = (s as any).effZoom || 95;
            const panelW = panelOpenRef.current && rect.width > 700 ? 344 : 0;
            const rx = ((e.clientX - rect.left) - rect.width / 2 - s.cam.panX + panelW / 2) / zoom;
            const ry = ((e.clientY - rect.top) - rect.height / 2 - s.cam.panY) / (zoom * Math.cos(s.cam.pitch));
            const cy = Math.cos(s.cam.yaw), sy = Math.sin(s.cam.yaw);
            const wx = rx * cy + ry * sy, wy = -rx * sy + ry * cy;
            const id = Date.now();
            if (tool === 'house') setObjects((o) => [...o, { id, kind: 'house', attached: false, x: wx, y: wy, color: COLORS[o.length % COLORS.length] }]);
            else {
              const dx = wx - s.pose.x, dy = wy - s.pose.y;
              const fx = Math.cos(s.pose.theta), fy = Math.sin(s.pose.theta);
              const f = Math.max(-0.12, Math.min(0.16, dx * fx + dy * fy));
              const l = Math.max(-0.09, Math.min(0.09, -dx * fy + dy * fx));
              setObjects((o) => [...o, { id, kind: tool as 'block' | 'sensor', attached: true, x: f, y: l, color: COLORS[o.length % COLORS.length] }]);
            }
            return;
          }
          // Left drag = orbit, right/middle drag = pan
          s.drag = { x: e.clientX, y: e.clientY, mode: e.button === 0 ? 'orbit' : 'pan' };
        }}
        onPointerMove={(e) => {
          const s = state.current;
          if (s.pointers.has(e.pointerId)) s.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
          if (s.pointers.size === 2) {
            const [a, b] = [...s.pointers.values()];
            const d = Math.hypot(a.x - b.x, a.y - b.y);
            if (s.pinchD > 0) { s.camTarget.zoomF *= d / s.pinchD; clampCam(); }
            s.pinchD = d; return;
          }
          const dr = s.drag; if (!dr) return;
          const dx = e.clientX - dr.x, dy = e.clientY - dr.y;
          if (dr.mode === 'orbit') {
            s.camTarget.yaw += dx * 0.007;
            s.camTarget.pitch += dy * 0.005;
          } else {
            s.camTarget.panX += dx; s.camTarget.panY += dy;
          }
          clampCam();
          s.drag = { x: e.clientX, y: e.clientY, mode: dr.mode };
        }}
        onPointerUp={(e) => { state.current.pointers.delete(e.pointerId); state.current.drag = null; state.current.pinchD = 0; }}
        onPointerCancel={(e) => { state.current.pointers.delete(e.pointerId); state.current.drag = null; state.current.pinchD = 0; }}
        onWheel={(e) => {
          const s = state.current;
          const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
          const mx = e.clientX - rect.left - rect.width / 2, my = e.clientY - rect.top - rect.height / 2;
          const before = s.camTarget.zoomF;
          s.camTarget.zoomF *= Math.exp(-e.deltaY * 0.0012);
          clampCam();
          const ratio = s.camTarget.zoomF / before;
          // Zoom toward the cursor: keep the world point under it fixed
          s.camTarget.panX = mx - (mx - s.camTarget.panX) * ratio;
          s.camTarget.panY = my - (my - s.camTarget.panY) * ratio;
          clampCam();
        }}
        onDoubleClick={resetView}
      />

      {/* Title + run controls, floating over the scene */}
      <header className="absolute left-3 top-16 z-10 flex max-w-[calc(100vw-24px)] flex-wrap items-center gap-2 rounded-2xl border border-slate-700/80 bg-slate-900/85 px-3 py-2 shadow-2xl backdrop-blur-md">
        <Box className="h-5 w-5 text-orange-400" />
        <div className="font-bold">3D Lab — Line Follower</div>
        <span className="hidden text-xs text-slate-400 xl:inline">IR array → Arduino logic → L298N → DC motors · drag = orbit · right-drag = pan · wheel = zoom · double-click = reset view</span>
        <button onClick={() => setRunning(!running)} className="flex items-center gap-1 rounded-lg bg-orange-500 px-3 py-1.5 text-sm font-bold hover:bg-orange-400">
          {running ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}{running ? 'Pause' : 'Run'}
        </button>
        <button onClick={reset} className="flex items-center gap-1 rounded-lg bg-slate-800 px-3 py-1.5 text-sm font-bold hover:bg-slate-700">
          <RotateCcw className="h-4 w-4" />Reset car
        </button>
        <button onClick={resetView} className="flex items-center gap-1 rounded-lg bg-slate-800 px-3 py-1.5 text-sm font-bold hover:bg-slate-700">
          <Maximize className="h-4 w-4" />Reset view
        </button>
      </header>

      {/* Panel toggle */}
      <button onClick={() => setPanelOpen(!panelOpen)} aria-label={panelOpen ? 'Hide controls panel' : 'Show controls panel'}
        className="absolute right-3 top-16 z-20 flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-900/90 px-2.5 py-2 text-xs font-bold shadow-xl backdrop-blur-md hover:bg-slate-800 md:top-3">
        {panelOpen ? <PanelRightClose className="h-4 w-4" /> : <PanelRightOpen className="h-4 w-4" />}
        {panelOpen ? 'Hide' : 'Controls'}
      </button>

        {panelOpen && (
        <aside className="absolute bottom-3 right-3 top-[7.5rem] z-10 w-[min(320px,calc(100vw-24px))] space-y-4 overflow-y-auto rounded-2xl border border-slate-700/80 bg-slate-900/90 p-4 text-sm shadow-2xl backdrop-blur-md md:top-16">
          <div>
            <div className="text-xs font-bold uppercase text-slate-400 mb-2">3D Builder — pick a tool, click scene</div>
            <div className="grid grid-cols-2 gap-2">
              {([['orbit', Move3d, 'Orbit camera'], ['block', Box, 'Block → stick on car'], ['sensor', Radio, 'Sensor → stick on car'], ['house', Home, 'House / obstacle'], ['erase', Eraser, 'Erase last']] as const).map(([t, Icon, label]) => (
                <button key={t} onClick={() => { if (t === 'erase') setObjects((o) => o.slice(0, -1)); else setTool(t); }}
                  className={`flex items-center gap-1.5 px-2 py-2 rounded-lg text-xs font-bold text-left ${tool === t ? 'bg-orange-500 text-white' : 'bg-slate-800 hover:bg-slate-700'}`}>
                  <Icon className="w-4 h-4 shrink-0" />{label}
                </button>
              ))}
            </div>
            <p className="text-[11px] text-slate-400 mt-2">Blocks/sensors click onto the car and move with it. Houses are world obstacles — drive into one and the car stops (collision). Parts placed: {objects.length}</p>
            {hud.crash && <div className="mt-2 text-xs font-bold text-red-400">💥 Collision with house — motors stopped. Reset or erase it.</div>}
          </div>
          <div>
            <div className="text-xs font-bold uppercase text-slate-400 mb-2">IR sensor array (D2–D6)</div>
            <div className="flex gap-2">{hud.sensors.map((v, i) => (
              <div key={i} className={`flex-1 text-center py-2 rounded-lg font-mono font-bold ${v ? 'bg-green-500/20 text-green-300 border border-green-500/50' : 'bg-slate-800 text-slate-500'}`}>{v}</div>
            ))}</div>
            <div className={`mt-2 text-xs font-bold ${hud.off ? 'text-red-400' : 'text-green-400'}`}>{hud.off ? '⚠ Line lost — no sensor sees black' : `On line · error ${hud.error.toFixed(2)}`} · Laps: {hud.laps}</div>
          </div>
          <div className="grid grid-cols-2 gap-2 text-center">
            <div className="bg-slate-800 rounded-lg p-2"><div className="text-[10px] text-slate-400 uppercase">Left motor PWM</div><div className="font-mono font-bold text-lg">{hud.left}</div></div>
            <div className="bg-slate-800 rounded-lg p-2"><div className="text-[10px] text-slate-400 uppercase">Right motor PWM</div><div className="font-mono font-bold text-lg">{hud.right}</div></div>
          </div>
          <label className="block">Base speed (PWM {basePwm})<input type="range" min={60} max={255} value={basePwm} onChange={(e) => setBasePwm(+e.target.value)} className="w-full accent-orange-500" /></label>
          <label className="block">Steering gain Kp ({gain})<input type="range" min={0} max={140} value={gain} onChange={(e) => setGain(+e.target.value)} className="w-full accent-orange-500" /></label>
          <label className="flex items-center gap-2 bg-red-500/10 border border-red-500/30 rounded-lg p-2 cursor-pointer">
            <input type="checkbox" checked={invert} onChange={(e) => setInvert(e.target.checked)} className="accent-red-500" />
            <span><b>Wrong logic:</b> invert steering (watch it leave the line)</span>
          </label>
          <div className="border-t border-slate-800 pt-3 space-y-2">
            <div className="text-xs font-bold uppercase text-slate-400">World physics</div>
            <label className="block">Gravity ({gravity.toFixed(1)} m/s²) — low = slippery steering<input type="range" min={1} max={20} step={0.1} value={gravity} onChange={(e) => setGravity(+e.target.value)} className="w-full accent-sky-400" /></label>
            <label className="block">Floor friction μ ({friction.toFixed(2)})<input type="range" min={0.05} max={1.5} step={0.05} value={friction} onChange={(e) => setFriction(+e.target.value)} className="w-full accent-sky-400" /></label>
            <label className="block">Motor power ({Math.round(power * 100)}%)<input type="range" min={0.2} max={2} step={0.05} value={power} onChange={(e) => setPower(+e.target.value)} className="w-full accent-sky-400" /></label>
            <label className="block">Car mass ({mass.toFixed(1)} kg) — heavier = slower accel<input type="range" min={0.3} max={4} step={0.1} value={mass} onChange={(e) => setMass(+e.target.value)} className="w-full accent-sky-400" /></label>
            <div className="flex gap-2">
              <button onClick={() => { setGravity(9.8); setFriction(0.8); setPower(1); setMass(1); }} className="flex-1 bg-slate-800 hover:bg-slate-700 rounded-lg py-1.5 text-xs font-bold">🌍 Earth</button>
              <button onClick={() => { setGravity(1.6); setFriction(0.4); }} className="flex-1 bg-slate-800 hover:bg-slate-700 rounded-lg py-1.5 text-xs font-bold">🌙 Moon</button>
              <button onClick={() => { setGravity(3.7); setFriction(0.6); }} className="flex-1 bg-slate-800 hover:bg-slate-700 rounded-lg py-1.5 text-xs font-bold">🔴 Mars</button>
            </div>
          </div>
          <pre className="bg-black/50 border border-slate-800 rounded-lg p-3 text-[11px] leading-relaxed overflow-x-auto">{`// Same logic as 2D builder
int s[5]; // IR on D2..D6
int w[5] = {-2,-1,0,1,2};
int error = weighted(s, w);
analogWrite(ENA, base + Kp*error);
analogWrite(ENB, base - Kp*error);`}</pre>
          <p className="text-xs text-slate-400">Try: raise speed with low Kp — it overshoots curves. Correct Kp keeps all turns on the black line.</p>
        </aside>
      )}
    </div>
  );
}
