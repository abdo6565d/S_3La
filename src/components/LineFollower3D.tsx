import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Play, Pause, RotateCcw, Box, Home, Eraser, Maximize, PanelRightClose, PanelRightOpen,
  Search, Table2, Car, Trash2, RotateCw, Move, MousePointer2,
} from 'lucide-react';
import {
  buildTrack, readSensors, arduinoLogic, startPose,
  signedDistanceToTrack, sensorPositions, LINE_HALF_WIDTH, Pose, stepPhysics,
} from '../lib/sim/lineFollower';
import {
  specFor, Placed3D, Table3D, House3D, TABLE, HOUSE, WALL_SIDES, WallSide, wallFrame,
  CAR_SLOTS, CHASSIS, slotAccepts, driveState, defaultPlaced, clampToSurface,
} from '../lib/sim/world3d';
import { WORKSPACE_COMPONENTS, COMPONENT_CATEGORIES } from './circuit-workspace/componentCatalog';

const track = buildTrack();
const LS_KEY = 'steam-lab-3d-world-v1';

type V3 = { x: number; y: number; z: number };
interface HitRegion { kind: 'slot' | 'wall' | 'table' | 'placed'; poly: { x: number; y: number }[]; hostId?: string; placedId?: number }
interface WorldState { placed: Placed3D[]; tables: Table3D[]; houses: House3D[] }

const defaultWorld = (): WorldState => ({
  placed: [
    ...defaultPlaced(),
    { id: 101, defId: 'lcd-1602-i2c', surface: 'wall', hostId: 'house-1:front', u: -0.36, v: 0.66, yaw: 0 },
    { id: 102, defId: 'pir-sensor', surface: 'wall', hostId: 'house-1:front', u: 0.4, v: 0.66, yaw: 0 },
    { id: 103, defId: 'breadboard-half', surface: 'table', hostId: 'table-1', u: -0.18, v: 0, yaw: 0.15 },
    { id: 104, defId: 'sg90-servo', surface: 'table', hostId: 'table-1', u: 0.28, v: 0.08, yaw: -0.4 },
    { id: 105, defId: 'solar-panel-5v', surface: 'ground', u: -2.5, v: -1.15, yaw: 0.5 },
    { id: 106, defId: 'hc-sr04', surface: 'ground', u: 2.45, v: 1.05, yaw: -0.7 },
  ],
  tables: [{ id: 'table-1', x: -1.55, y: 0.3, yaw: 0.18 }],
  houses: [{ id: 'house-1', x: 0.62, y: -0.05, yaw: Math.PI }],
});

function loadWorld(): WorldState {
  try {
    const raw = localStorage.getItem(LS_KEY);
    if (raw) { const w = JSON.parse(raw); if (w && Array.isArray(w.placed)) return w; }
  } catch { /* fresh world */ }
  return defaultWorld();
}

const shade = (hex: string, f: number) => {
  const n = parseInt(hex.slice(1), 16);
  const r = Math.min(255, Math.round(((n >> 16) & 255) * f));
  const g = Math.min(255, Math.round(((n >> 8) & 255) * f));
  const b = Math.min(255, Math.round((n & 255) * f));
  return `rgb(${r},${g},${b})`;
};
const pointInPoly = (x: number, y: number, poly: { x: number; y: number }[]) => {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i], b = poly[j];
    if ((a.y > y) !== (b.y > y) && x < ((b.x - a.x) * (y - a.y)) / (b.y - a.y) + a.x) inside = !inside;
  }
  return inside;
};
const nameOf = (defId: string) => WORKSPACE_COMPONENTS.find((c) => c.id === defId)?.name || defId;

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
  const [panelOpen, setPanelOpen] = useState(true);
  const panelOpenRef = useRef(true); panelOpenRef.current = panelOpen;
  const [world, setWorld] = useState<WorldState>(loadWorld);
  const worldRef = useRef(world); worldRef.current = world;
  const [placing, setPlacing] = useState<string | null>(null);
  const placingRef = useRef<string | null>(null); placingRef.current = placing;
  const [ghost, setGhost] = useState<Placed3D | null>(null);
  const ghostRef = useRef<Placed3D | null>(null); ghostRef.current = ghost;
  const [ghostYaw, setGhostYaw] = useState(0);
  const ghostYawRef = useRef(0); ghostYawRef.current = ghostYaw;
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const selectedIdRef = useRef<number | null>(null); selectedIdRef.current = selectedId;
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState<string>('all');
  const [hud, setHud] = useState({ sensors: [0, 0, 1, 0, 0], left: 0, right: 0, error: 0, off: false, laps: 0, crash: false, front: '' });
  const HOME_CAM = { yaw: -0.6, pitch: 0.92, zoomF: 1, panX: 0, panY: 0 };
  const state = useRef({
    pose: startPose(track), angleAcc: 0, wheelAcc: 0, vel: { v: 0, omega: 0 },
    cam: { ...HOME_CAM }, camTarget: { ...HOME_CAM },
    drag: null as null | { x: number; y: number; mode: 'orbit' | 'pan' | 'move'; placedId?: number; moved: boolean },
    pointers: new Map<number, { x: number; y: number }>(), pinchD: 0,
    hits: [] as HitRegion[],
    proj: { zoom: 100, cw: 800, ch: 600, panelW: 0 },
  });
  const resetView = () => { state.current.camTarget = { ...HOME_CAM }; };
  const params = useRef({ basePwm, gain, invert, running, gravity, friction, power, mass });
  params.current = { basePwm, gain, invert, running, gravity, friction, power, mass };

  useEffect(() => { try { localStorage.setItem(LS_KEY, JSON.stringify(world)); } catch { /* ignore */ } }, [world]);

  const reset = () => { state.current.pose = startPose(track); state.current.angleAcc = 0; state.current.vel = { v: 0, omega: 0 }; setRunning(true); };
  const drive = driveState(world.placed);
  const selected = world.placed.find((p) => p.id === selectedId) || null;

  const palette = useMemo(() => WORKSPACE_COMPONENTS.filter((c) =>
    (category === 'all' || c.category === category) &&
    (c.name.toLowerCase().includes(search.toLowerCase()) || c.id.includes(search.toLowerCase()))), [search, category]);

  // ---------------------------------------------------------- projection helpers (CSS px)
  const projectCss = (x: number, y: number, z = 0) => {
    const s = state.current; const { zoom, cw, ch, panelW } = s.proj;
    const cy = Math.cos(s.cam.yaw), sy = Math.sin(s.cam.yaw);
    const rx = x * cy - y * sy, ry = x * sy + y * cy;
    return {
      x: cw / 2 + rx * zoom + s.cam.panX - panelW / 2,
      y: ch / 2 + ry * Math.cos(s.cam.pitch) * zoom + s.cam.panY - z * zoom,
      depth: ry,
    };
  };
  const screenToGround = (mx: number, my: number, z = 0) => {
    const s = state.current; const { zoom, cw, ch, panelW } = s.proj;
    const rx = (mx - cw / 2 - s.cam.panX + panelW / 2) / zoom;
    const ry = (my - ch / 2 - s.cam.panY + z * zoom) / (zoom * Math.cos(s.cam.pitch));
    const cy = Math.cos(s.cam.yaw), sy = Math.sin(s.cam.yaw);
    return { x: rx * cy + ry * sy, y: -rx * sy + ry * cy };
  };

  /** Resolve a click/hover into a placement for defId (auto surface). */
  const resolvePlacement = (defId: string, mx: number, my: number, ignoreId?: number): Placed3D => {
    const s = state.current; const w = worldRef.current;
    const base: Placed3D = { id: ignoreId ?? -1, defId, surface: 'ground', u: 0, v: 0, yaw: ghostYawRef.current };
    // 1) car slots (topmost)
    for (let i = s.hits.length - 1; i >= 0; i--) {
      const hit = s.hits[i];
      if (hit.kind !== 'slot' || !pointInPoly(mx, my, hit.poly)) continue;
      const slot = CAR_SLOTS.find((sl) => sl.id === hit.hostId)!;
      const occupied = w.placed.some((p) => p.surface === 'car-slot' && p.hostId === slot.id && p.id !== ignoreId);
      if (slotAccepts(slot, defId) && !occupied) return { ...base, surface: 'car-slot', hostId: slot.id, yaw: 0 };
    }
    // 2) house walls
    for (let i = s.hits.length - 1; i >= 0; i--) {
      const hit = s.hits[i];
      if (hit.kind !== 'wall' || !pointInPoly(mx, my, hit.poly)) continue;
      const [houseId, side] = (hit.hostId || '').split(':') as [string, WallSide];
      const house = w.houses.find((h) => h.id === houseId); if (!house) continue;
      const fr = wallFrame(house, side);
      const o = projectCss(fr.origin.x, fr.origin.y, 0);
      const pu = projectCss(fr.origin.x + fr.u.x, fr.origin.y + fr.u.y, 0);
      const pz = projectCss(fr.origin.x, fr.origin.y, 1);
      const ax = pu.x - o.x, ay = pu.y - o.y, bx = pz.x - o.x, by = pz.y - o.y;
      const det = ax * by - bx * ay || 1e-9;
      const dx = mx - o.x, dy = my - o.y;
      const u = (dx * by - bx * dy) / det, v = (ax * dy - dx * ay) / det;
      return clampToSurface({ ...base, surface: 'wall', hostId: hit.hostId, u, v }, w.tables, w.houses);
    }
    // 3) table tops
    for (let i = s.hits.length - 1; i >= 0; i--) {
      const hit = s.hits[i];
      if (hit.kind !== 'table' || !pointInPoly(mx, my, hit.poly)) continue;
      const table = w.tables.find((t) => t.id === hit.hostId); if (!table) continue;
      const g = screenToGround(mx, my, TABLE.topZ);
      const dx = g.x - table.x, dy = g.y - table.y;
      const c = Math.cos(-table.yaw), sn = Math.sin(-table.yaw);
      return clampToSurface({ ...base, surface: 'table', hostId: table.id, u: dx * c - dy * sn, v: dx * sn + dy * c }, w.tables, w.houses);
    }
    // 4) ground
    const g = screenToGround(mx, my, 0);
    return clampToSurface({ ...base, surface: 'ground', u: g.x, v: g.y }, w.tables, w.houses);
  };

  const placeAt = (mx: number, my: number) => {
    const defId = placingRef.current; if (!defId) return;
    const p = resolvePlacement(defId, mx, my);
    const placed: Placed3D = { ...p, id: Date.now() + Math.floor(Math.random() * 1000) };
    setWorld((w) => ({ ...w, placed: [...w.placed, placed] }));
    setSelectedId(placed.id);
    setPlacing(null); setGhost(null);
  };

  const addStructure = (kind: 'table' | 'house') => {
    const id = `${kind}-${Date.now()}`;
    setWorld((w) => kind === 'table'
      ? { ...w, tables: [...w.tables, { id, x: -1.9 + (w.tables.length - 1) * 1.5, y: -2.0, yaw: 0.1 }] }
      : { ...w, houses: [...w.houses, { id, x: 2.0 - (w.houses.length - 1) * 1.6, y: -1.85, yaw: -0.25 }] });
  };

  // ---------------------------------------------------------- simulation + drawing
  useEffect(() => {
    let raf = 0; let last = performance.now(); let hudAt = 0;
    const obstacleHit = (x: number, y: number) => {
      const w = worldRef.current;
      const inRect = (cx: number, cy: number, yaw: number, hl: number, hw: number, pad: number) => {
        const dx = x - cx, dy = y - cy;
        const c = Math.cos(-yaw), sn = Math.sin(-yaw);
        return Math.abs(dx * c - dy * sn) < hl + pad && Math.abs(dx * sn + dy * c) < hw + pad;
      };
      return w.houses.some((h) => inRect(h.x, h.y, h.yaw, HOUSE.l / 2, HOUSE.w / 2, 0.1)) ||
        w.tables.some((t) => inRect(t.x, t.y, t.yaw, TABLE.l / 2, TABLE.w / 2, 0.08));
    };
    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      const dt = Math.min(0.05, (now - last) / 1000); last = now;
      const s = state.current; const p = params.current; const w = worldRef.current;
      const sensors = readSensors(track, s.pose);
      const raw = arduinoLogic(sensors, p.basePwm, p.gain, p.invert);
      const drv = driveState(w.placed);
      // Motors only turn if a DC motor is actually mounted in that slot.
      const cmd = { ...raw, leftPwm: drv.left ? raw.leftPwm : 0, rightPwm: drv.right ? raw.rightPwm : 0 };
      const crash = obstacleHit(s.pose.x, s.pose.y);
      if (p.running && !crash && drv.canDrive) {
        const prev = Math.atan2(s.pose.y / 2.1, s.pose.x / 3.2);
        const stepped = stepPhysics(s.pose, s.vel, cmd, dt, p); s.pose = stepped.pose; s.vel = stepped.vel;
        s.wheelAcc += s.vel.v * dt / CHASSIS.wheelR;
        const cur = Math.atan2(s.pose.y / 2.1, s.pose.x / 3.2);
        let d = cur - prev; if (d > Math.PI) d -= 2 * Math.PI; if (d < -Math.PI) d += 2 * Math.PI;
        s.angleAcc += d;
      }
      if (now - hudAt > 150) {
        hudAt = now;
        // Front sensor readout (whatever is plugged into the front slot)
        let front = '';
        const fs = w.placed.find((pl) => pl.surface === 'car-slot' && pl.hostId === 'sensor-front');
        if (fs) {
          const fx = Math.cos(s.pose.theta), fy = Math.sin(s.pose.theta);
          if (fs.defId === 'hc-sr04') {
            let dist = 3;
            for (let d = 0.05; d < 3; d += 0.03) {
              if (obstacleHit(s.pose.x + fx * (0.2 + d), s.pose.y + fy * (0.2 + d))) { dist = d; break; }
            }
            front = `HC-SR04: ${Math.round(dist * 100)} cm ahead`;
          } else {
            const onLine = Math.abs(signedDistanceToTrack(track, s.pose.x + fx * 0.19, s.pose.y + fy * 0.19)) <= LINE_HALF_WIDTH;
            front = `${nameOf(fs.defId)}: ${onLine ? '● DETECTED' : '○ clear'}`;
          }
        }
        setHud({ sensors, left: crash ? 0 : cmd.leftPwm, right: crash ? 0 : cmd.rightPwm, error: cmd.error, off: !cmd.onLine, crash, laps: Math.max(0, Math.floor(Math.abs(s.angleAcc) / (2 * Math.PI))), front });
      }
      const k = 1 - Math.pow(0.0015, dt);
      (Object.keys(s.cam) as (keyof typeof s.cam)[]).forEach((key) => { s.cam[key] += (s.camTarget[key] - s.cam[key]) * k; });
      draw(s.pose, sensors);
    };
    const draw = (pose: Pose, sensors: number[]) => {
      const cv = canvasRef.current; if (!cv) return;
      const ctx = cv.getContext('2d'); if (!ctx) return;
      const cw = cv.clientWidth, ch = cv.clientHeight;
      if (!cw || !ch) return;
      const dpr = devicePixelRatio;
      const W = Math.round(cw * dpr), H = Math.round(ch * dpr);
      if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
      const s = state.current; const w = worldRef.current;
      const panelW = panelOpenRef.current && cw > 700 ? 344 : 0;
      const fitZoom = Math.min((cw - panelW) / 7.4, ch / 4.4);
      const zoom = fitZoom * s.cam.zoomF;
      s.proj = { zoom, cw, ch, panelW };
      const P = (x: number, y: number, z = 0) => {
        const q = projectCss(x, y, z);
        return { x: q.x * dpr, y: q.y * dpr, depth: q.depth, css: q };
      };
      const poly = (pts: { x: number; y: number }[], fill: string, stroke?: string) => {
        ctx.fillStyle = fill; ctx.beginPath();
        pts.forEach((q, i) => i ? ctx.lineTo(q.x, q.y) : ctx.moveTo(q.x, q.y));
        ctx.closePath(); ctx.fill();
        if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = 1.2 * dpr; ctx.stroke(); }
      };
      const line = (a: { x: number; y: number }, b: { x: number; y: number }, color: string, width = 2) => {
        ctx.strokeStyle = color; ctx.lineWidth = width * dpr; ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
      };
      s.hits = [];

      const grad = ctx.createLinearGradient(0, 0, 0, H);
      grad.addColorStop(0, '#0b1226'); grad.addColorStop(1, '#14234a');
      ctx.fillStyle = grad; ctx.fillRect(0, 0, W, H);
      // Floor
      poly([P(-5, -3.6), P(5, -3.6), P(5, 3.6), P(-5, 3.6)], '#16264d');
      ctx.strokeStyle = 'rgba(120,150,255,0.14)'; ctx.lineWidth = 1;
      for (let i = -5; i <= 5; i++) {
        let a = P(i, -3.6), b = P(i, 3.6); ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
        a = P(-5, i * 0.72), b = P(5, i * 0.72); ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
      }
      const strokeTrack = (widthM: number, color: string) => {
        ctx.strokeStyle = color; ctx.lineWidth = widthM * zoom * dpr; ctx.lineJoin = 'round';
        ctx.beginPath();
        track.forEach((pt, i) => { const q = P(pt.x, pt.y); i ? ctx.lineTo(q.x, q.y) : ctx.moveTo(q.x, q.y); });
        ctx.closePath(); ctx.stroke();
      };
      strokeTrack(LINE_HALF_WIDTH * 2 + 0.05, '#e8ecf5');
      strokeTrack(LINE_HALF_WIDTH * 2, '#101318');

      // ---- generic 3D solid for a placed component
      interface Frame { o: V3; a: V3; b: V3; n: V3 }
      const frameFor = (p: Placed3D): Frame | null => {
        if (p.surface === 'ground') {
          const c = Math.cos(p.yaw), sn = Math.sin(p.yaw);
          return { o: { x: p.u, y: p.v, z: 0 }, a: { x: c, y: sn, z: 0 }, b: { x: -sn, y: c, z: 0 }, n: { x: 0, y: 0, z: 1 } };
        }
        if (p.surface === 'table') {
          const t = w.tables.find((tb) => tb.id === p.hostId); if (!t) return null;
          const c = Math.cos(t.yaw), sn = Math.sin(t.yaw);
          const ox = t.x + p.u * c - p.v * sn, oy = t.y + p.u * sn + p.v * c;
          const yaw = t.yaw + p.yaw, cy = Math.cos(yaw), sy = Math.sin(yaw);
          return { o: { x: ox, y: oy, z: TABLE.topZ }, a: { x: cy, y: sy, z: 0 }, b: { x: -sy, y: cy, z: 0 }, n: { x: 0, y: 0, z: 1 } };
        }
        if (p.surface === 'wall') {
          const [houseId, side] = (p.hostId || '').split(':') as [string, WallSide];
          const house = w.houses.find((h) => h.id === houseId); if (!house) return null;
          const fr = wallFrame(house, side);
          const o = { x: fr.origin.x + fr.u.x * p.u + fr.normal.x * 0.004, y: fr.origin.y + fr.u.y * p.u + fr.normal.y * 0.004, z: p.v };
          const c = Math.cos(p.yaw), sn = Math.sin(p.yaw);
          return {
            o,
            a: { x: fr.u.x * c, y: fr.u.y * c, z: sn },
            b: { x: -fr.u.x * sn, y: -fr.u.y * sn, z: c },
            n: { x: fr.normal.x, y: fr.normal.y, z: 0 },
          };
        }
        // car slot / deck
        const slot = CAR_SLOTS.find((sl) => sl.id === p.hostId); if (!slot) return null;
        const fx = Math.cos(pose.theta), fy = Math.sin(pose.theta), lx = -fy, ly = fx;
        const o = { x: pose.x + fx * slot.f + lx * slot.l, y: pose.y + fy * slot.f + ly * slot.l, z: slot.z };
        const yaw = pose.theta + p.yaw + (slot.accepts === 'motor' ? Math.PI / 2 : 0);
        const c = Math.cos(yaw), sn = Math.sin(yaw);
        return { o, a: { x: c, y: sn, z: 0 }, b: { x: -sn, y: c, z: 0 }, n: { x: 0, y: 0, z: 1 } };
      };

      const drawComponent = (p: Placed3D, alpha = 1, highlight = false) => {
        const fr = frameFor(p); if (!fr) return;
        const spec = specFor(p.defId);
        const pt = (a: number, b: number, n: number) => P(
          fr.o.x + fr.a.x * a + fr.b.x * b + fr.n.x * n,
          fr.o.y + fr.a.y * a + fr.b.y * b + fr.n.y * n,
          fr.o.z + fr.a.z * a + fr.b.z * b + fr.n.z * n);
        const hl = spec.l / 2, hw = spec.w / 2, hh = spec.h;
        ctx.save(); ctx.globalAlpha = alpha;
        // shadow
        if (p.surface === 'ground' || p.surface === 'table') {
          poly([pt(hl, hw, 0.002), pt(hl, -hw, 0.002), pt(-hl, -hw, 0.002), pt(-hl, hw, 0.002)], 'rgba(0,0,0,0.35)');
        }
        // sides
        poly([pt(hl, hw, 0), pt(hl, -hw, 0), pt(hl, -hw, hh), pt(hl, hw, hh)], shade(spec.body, 0.72));
        poly([pt(hl, -hw, 0), pt(-hl, -hw, 0), pt(-hl, -hw, hh), pt(hl, -hw, hh)], shade(spec.body, 0.55));
        poly([pt(-hl, -hw, 0), pt(-hl, hw, 0), pt(-hl, hw, hh), pt(-hl, -hw, hh)], shade(spec.body, 0.62));
        poly([pt(-hl, hw, 0), pt(hl, hw, 0), pt(hl, hw, hh), pt(-hl, hw, hh)], shade(spec.body, 0.85));
        // top face (the face you see in 2D)
        const top = [pt(hl, hw, hh), pt(hl, -hw, hh), pt(-hl, -hw, hh), pt(-hl, hw, hh)];
        poly(top, spec.body, highlight ? '#ffb37a' : 'rgba(0,0,0,0.35)');
        if (highlight) { ctx.strokeStyle = '#ff5a00'; ctx.lineWidth = 2.5 * dpr; ctx.beginPath(); top.forEach((q, i) => i ? ctx.lineTo(q.x, q.y) : ctx.moveTo(q.x, q.y)); ctx.closePath(); ctx.stroke(); }
        // detail drawing in top-face coordinates (a,b in -0.5..0.5 of l/w)
        const tp = (a: number, b: number, n = hh + 0.002) => pt(a * spec.l, b * spec.w, n);
        const rect = (a0: number, b0: number, a1: number, b1: number, fill: string) =>
          poly([tp(a1, b1), tp(a1, b0), tp(a0, b0), tp(a0, b1)], fill);
        const circ = (a: number, b: number, r: number, fill: string, n = hh + 0.002) => {
          const pts = Array.from({ length: 16 }, (_, i) => {
            const t = (i / 16) * Math.PI * 2;
            return pt(a * spec.l + Math.cos(t) * r, b * spec.w + Math.sin(t) * r, n);
          });
          poly(pts, fill);
        };
        const ln = (a0: number, b0: number, a1: number, b1: number, color: string, width = 2) => line(tp(a0, b0), tp(a1, b1), color, width);
        switch (spec.detail) {
          case 'board':
            rect(-0.22, -0.3, 0.22, 0.3, '#101d29');
            for (let i = 0; i < 6; i++) { circ(-0.42 + i * 0.17, 0.42, 0.004, '#d9a441'); circ(-0.42 + i * 0.17, -0.42, 0.004, '#d9a441'); }
            circ(0.38, 0.32, 0.006, '#22c55e');
            break;
          case 'eyes':
            circ(0.28, 0.24, spec.w * 0.3, '#c3cedb'); circ(0.28, -0.24, spec.w * 0.3, '#c3cedb');
            circ(0.28, 0.24, spec.w * 0.18, '#22384c'); circ(0.28, -0.24, spec.w * 0.18, '#22384c');
            circ(-0.32, 0.3, 0.005, spec.accent); circ(-0.32, -0.3, 0.005, '#22c55e');
            break;
          case 'dome':
            circ(0.05, 0, spec.w * 0.42, '#eef3f7'); circ(-0.02, 0.12, spec.w * 0.2, '#ffffff');
            break;
          case 'knob': case 'joystick':
            circ(0, 0, spec.w * 0.36, spec.accent); circ(0, 0, spec.w * 0.2, shade(spec.body, 1.25));
            ln(0, 0, 0.3, 0.3, '#f8fafc', 3);
            if (spec.detail === 'joystick') { const tip = tp(0.1, 0.1, hh + 0.05); line(tp(0, 0), tip, '#111827', 4); ctx.fillStyle = '#d93a2b'; ctx.beginPath(); ctx.arc(tip.x, tip.y, 0.016 * zoom * dpr, 0, 7); ctx.fill(); }
            break;
          case 'led':
            circ(0, 0, spec.w * 0.38, shade(spec.body, 1.3)); circ(-0.12, 0.12, spec.w * 0.14, '#ffffff');
            ln(-0.2, 0.15, -0.75, 0.15, '#c3cedb', 2); ln(-0.2, -0.15, -0.6, -0.15, '#c3cedb', 2);
            break;
          case 'servo':
            rect(-0.45, -0.4, 0.1, 0.4, shade(spec.body, 0.8));
            circ(0.28, 0, spec.w * 0.22, '#f1f5f9');
            ln(0.28, -0.45, 0.28, 0.45, '#f1f5f9', 5); ln(0.02, 0, 0.48, 0, '#f1f5f9', 5);
            break;
          case 'motor':
            rect(-0.42, -0.42, 0.3, 0.42, shade(spec.body, 0.9));
            ln(-0.2, -0.42, -0.2, 0.42, spec.accent, 3); ln(0.05, -0.42, 0.05, 0.42, spec.accent, 3);
            ln(0.3, 0, 0.72, 0, '#c3cedb', 4);
            break;
          case 'buzzer': case 'speaker':
            circ(0, 0, spec.w * 0.4, shade(spec.body, 0.75)); circ(0, 0, spec.w * 0.22, '#030712'); circ(0, 0, 0.006, spec.accent);
            break;
          case 'lcd':
            rect(-0.44, -0.38, 0.44, 0.38, spec.accent);
            ln(-0.38, 0.16, 0.3, 0.16, '#eaf6ff', 3); ln(-0.38, -0.14, 0.12, -0.14, '#eaf6ff', 3);
            break;
          case 'relay':
            rect(-0.3, -0.36, 0.34, 0.36, spec.accent); circ(0.42, 0.28, 0.005, '#ef4444');
            break;
          case 'resistor':
            ln(-0.85, 0, 0.85, 0, '#c3cedb', 2);
            rect(-0.42, -0.42, 0.42, 0.42, spec.body);
            ln(-0.22, -0.42, -0.22, 0.42, spec.accent, 4); ln(0, -0.42, 0, 0.42, '#17100a', 4); ln(0.22, -0.42, 0.22, 0.42, '#d9a441', 4);
            break;
          case 'button':
            rect(-0.42, -0.42, 0.42, 0.42, '#2e3238'); circ(0, 0, spec.w * 0.3, spec.accent);
            break;
          case 'switch':
            rect(-0.32, -0.36, 0.32, 0.36, '#171c22'); rect(-0.05, -0.3, 0.32, 0.3, spec.accent);
            break;
          case 'breadboard':
            ln(-0.46, 0.4, 0.46, 0.4, '#d93a2b', 2); ln(-0.46, 0.3, 0.46, 0.3, '#2a6db0', 2);
            ln(-0.46, -0.4, 0.46, -0.4, '#d93a2b', 2); ln(-0.46, -0.3, 0.46, -0.3, '#2a6db0', 2);
            for (let i = 0; i < 12; i++) for (let j = 0; j < 4; j++) circ(-0.42 + i * 0.076, -0.18 + j * 0.12, 0.0035, '#8a8578');
            break;
          case 'battery':
            circ(0.18, 0.18, 0.009, '#c3cedb'); circ(0.18, -0.18, 0.009, '#64798e');
            rect(-0.45, -0.45, 0.05, 0.45, spec.accent);
            break;
          case 'solar':
            for (let i = 1; i < 4; i++) ln(-0.5 + i * 0.25, -0.46, -0.5 + i * 0.25, 0.46, '#33506b', 2);
            for (let i = 1; i < 3; i++) ln(-0.46, -0.5 + i * 0.33, 0.46, -0.5 + i * 0.33, '#33506b', 2);
            rect(-0.5, -0.5, 0.5, -0.44, '#c3cedb');
            break;
          case 'keypad':
            for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++)
              rect(-0.44 + c * 0.23, -0.44 + r * 0.23, -0.27 + c * 0.23, -0.27 + r * 0.23, '#f1f5f9');
            break;
          case 'rfid':
            rect(-0.4, -0.4, 0.4, 0.4, 'rgba(147,197,253,0.25)');
            rect(-0.28, -0.28, 0.28, 0.28, 'rgba(147,197,253,0.35)');
            rect(-0.14, -0.14, 0.14, 0.14, spec.body);
            break;
          case 'flex':
            for (let i = 0; i < 7; i++) ln(-0.42 + i * 0.14, -0.45, -0.42 + i * 0.14, 0.45, spec.accent, 3);
            break;
          case 'pump':
            circ(-0.1, 0, spec.w * 0.36, shade(spec.body, 1.2)); ln(0.2, 0, 0.55, 0, spec.accent, 6);
            break;
          case 'avometer':
            rect(-0.42, 0.08, 0.42, 0.42, '#b7e3c8'); circ(0, -0.18, spec.w * 0.26, '#0d151d'); ln(0, -0.18, 0.18, -0.02, '#f8fafc', 3);
            break;
          case 'probe':
            ln(-0.5, 0.12, -0.95, 0.3, '#d93a2b', 3); ln(-0.5, 0, -0.95, 0, '#e8b400', 3); ln(-0.5, -0.12, -0.95, -0.3, '#16222e', 3);
            rect(0.1, -0.4, 0.5, 0.4, '#e8eff5');
            break;
          case 'water':
            for (let i = 0; i < 5; i++) ln(-0.35 + i * 0.17, -0.45, -0.35 + i * 0.17, 0.45, spec.accent, 3);
            break;
          case 'colour':
            circ(-0.25, 0.25, 0.008, '#fef9c3'); circ(-0.25, -0.25, 0.008, '#fef9c3');
            rect(0.02, -0.22, 0.34, 0.22, '#111827');
            break;
          case 'oximeter':
            circ(0.15, 0.15, 0.009, '#ef4444'); circ(0.15, -0.15, 0.009, '#22c55e');
            rect(-0.4, -0.3, -0.05, 0.3, '#111827');
            break;
          default:
            break;
        }
        // label
        const centre = tp(0, -0.62);
        const screenW = Math.hypot(top[0].x - top[2].x, top[0].y - top[2].y) / dpr;
        if (screenW > 42) {
          ctx.fillStyle = 'rgba(248,250,252,0.92)';
          ctx.font = `bold ${Math.max(9, Math.min(13, screenW / 7)) * dpr}px monospace`;
          ctx.textAlign = 'center';
          ctx.fillText(spec.label, centre.x, centre.y);
        }
        ctx.restore();
        // hit region (top face expanded a bit)
        if (alpha === 1) {
          s.hits.push({ kind: 'placed', placedId: p.id, poly: top.map((q) => ({ x: q.css.x, y: q.css.y })) });
        }
      };
      // ---- structures
      const drawTable = (t: Table3D) => {
        const c = Math.cos(t.yaw), sn = Math.sin(t.yaw);
        const pt = (a: number, b: number, z: number) => P(t.x + a * c - b * sn, t.y + a * sn + b * c, z);
        const hl = TABLE.l / 2, hw = TABLE.w / 2;
        [[hl - 0.06, hw - 0.06], [hl - 0.06, -hw + 0.06], [-hl + 0.06, hw - 0.06], [-hl + 0.06, -hw + 0.06]].forEach(([a, b]) =>
          line(pt(a, b, 0), pt(a, b, TABLE.legH), '#5b3a1e', 6));
        poly([pt(hl, hw, TABLE.legH), pt(hl, -hw, TABLE.legH), pt(hl, -hw, TABLE.topZ), pt(hl, hw, TABLE.topZ)], '#8a5a2b');
        poly([pt(hl, -hw, TABLE.legH), pt(-hl, -hw, TABLE.legH), pt(-hl, -hw, TABLE.topZ), pt(hl, -hw, TABLE.topZ)], '#6f451f');
        const top = [pt(hl, hw, TABLE.topZ), pt(hl, -hw, TABLE.topZ), pt(-hl, -hw, TABLE.topZ), pt(-hl, hw, TABLE.topZ)];
        poly(top, '#b07a3f', 'rgba(0,0,0,0.4)');
        for (let i = 1; i < 4; i++) line(pt(-hl + i * TABLE.l / 4, -hw, TABLE.topZ + 0.001), pt(-hl + i * TABLE.l / 4, hw, TABLE.topZ + 0.001), 'rgba(90,55,20,0.5)', 2);
        s.hits.push({ kind: 'table', hostId: t.id, poly: top.map((q) => ({ x: q.css.x, y: q.css.y })) });
      };

      const drawHouse = (h: House3D) => {
        const hl = HOUSE.l / 2, hw = HOUSE.w / 2, wh = HOUSE.wallH;
        // walls sorted far→near
        const walls = WALL_SIDES.map((side) => {
          const fr = wallFrame(h, side);
          const a = { x: fr.origin.x - fr.u.x * fr.length / 2, y: fr.origin.y - fr.u.y * fr.length / 2 };
          const b = { x: fr.origin.x + fr.u.x * fr.length / 2, y: fr.origin.y + fr.u.y * fr.length / 2 };
          const quad = [P(a.x, a.y, 0), P(b.x, b.y, 0), P(b.x, b.y, wh), P(a.x, a.y, wh)];
          return { side, fr, quad, depth: P(fr.origin.x, fr.origin.y, 0).depth };
        }).sort((x, y) => x.depth - y.depth);
        walls.forEach(({ side, fr, quad }) => {
          const base = side === 'front' ? '#f3e2c7' : side === 'back' ? '#cbb693' : '#e2cda6';
          poly(quad, base, 'rgba(90,60,30,0.45)');
          // windows + door on front, window on sides
          const wp = (u: number, z: number) => P(fr.origin.x + fr.u.x * u + fr.normal.x * 0.006, fr.origin.y + fr.u.y * u + fr.normal.y * 0.006, z);
          const win = (u: number) => poly([wp(u - 0.11, 0.38), wp(u + 0.11, 0.38), wp(u + 0.11, 0.62), wp(u - 0.11, 0.62)], '#7dd3fc', '#5b3a1e');
          if (side === 'front') {
            win(-0.3); win(0.32);
            poly([wp(0.02, 0), wp(0.24, 0), wp(0.24, 0.52), wp(0.02, 0.52)], '#7c4a21', '#4a2c10');
            const knob = wp(0.2, 0.26); ctx.fillStyle = '#facc15'; ctx.beginPath(); ctx.arc(knob.x, knob.y, 3 * dpr, 0, 7); ctx.fill();
          } else if (side !== 'back') win(0);
          s.hits.push({ kind: 'wall', hostId: `${h.id}:${side}`, poly: quad.map((q) => ({ x: q.css.x, y: q.css.y })) });
        });
        // roof prism
        const c = Math.cos(h.yaw), sn = Math.sin(h.yaw);
        const pt = (a: number, b: number, z: number) => P(h.x + a * c - b * sn, h.y + a * sn + b * c, z);
        const e = 0.07;
        poly([pt(-hl - e, -hw - e, wh), pt(hl + e, -hw - e, wh), pt(hl + e, 0, wh + HOUSE.roofH), pt(-hl - e, 0, wh + HOUSE.roofH)], '#b45309');
        poly([pt(hl + e, hw + e, wh), pt(-hl - e, hw + e, wh), pt(-hl - e, 0, wh + HOUSE.roofH), pt(hl + e, 0, wh + HOUSE.roofH)], '#92400e');
        poly([pt(hl + e, -hw - e, wh), pt(hl + e, hw + e, wh), pt(hl + e, 0, wh + HOUSE.roofH)], '#e2cda6');
        poly([pt(-hl - e, hw + e, wh), pt(-hl - e, -hw - e, wh), pt(-hl - e, 0, wh + HOUSE.roofH)], '#cbb693');
      };

      // ---- car chassis + mounted parts
      const drawCar = () => {
        const fx = Math.cos(pose.theta), fy = Math.sin(pose.theta), lx = -fy, ly = fx;
        const corner = (f: number, l: number, z: number) => P(pose.x + fx * f + lx * l, pose.y + fy * f + ly * l, z);
        const hl = CHASSIS.l / 2, hw = CHASSIS.w / 2;
        // shadow
        poly([corner(hl, hw, 0.003), corner(hl, -hw, 0.003), corner(-hl, -hw, 0.003), corner(-hl, hw, 0.003)], 'rgba(0,0,0,0.4)');
        // chassis plate: navy deck, orange edges (Mindivora)
        poly([corner(hl, hw, 0.035), corner(hl, -hw, 0.035), corner(hl, -hw, CHASSIS.deckZ), corner(hl, hw, CHASSIS.deckZ)], '#f97316');
        poly([corner(hl, hw, 0.035), corner(-hl, hw, 0.035), corner(-hl, hw, CHASSIS.deckZ), corner(hl, hw, CHASSIS.deckZ)], '#c2410c');
        poly([corner(-hl, -hw, 0.035), corner(hl, -hw, 0.035), corner(hl, -hw, CHASSIS.deckZ), corner(-hl, -hw, CHASSIS.deckZ)], '#9a3412');
        poly([corner(hl, hw, CHASSIS.deckZ), corner(hl, -hw, CHASSIS.deckZ), corner(-hl, -hw, CHASSIS.deckZ), corner(-hl, hw, CHASSIS.deckZ)], '#1e3a8a', 'rgba(0,0,0,0.4)');
        // slot markers
        CAR_SLOTS.forEach((slot) => {
          const occupied = w.placed.some((p) => p.surface === 'car-slot' && p.hostId === slot.id);
          const r = slot.accepts === 'motor' ? 0.045 : 0.055;
          const quad = [corner(slot.f + r, slot.l + r, slot.z + 0.002), corner(slot.f + r, slot.l - r, slot.z + 0.002),
            corner(slot.f - r, slot.l - r, slot.z + 0.002), corner(slot.f - r, slot.l + r, slot.z + 0.002)];
          if (!occupied) {
            ctx.save();
            ctx.setLineDash([5 * dpr, 4 * dpr]);
            poly(quad, placingRef.current ? 'rgba(249,115,22,0.25)' : 'rgba(148,197,255,0.13)', placingRef.current ? '#f97316' : '#7dd3fc');
            ctx.restore();
            const cpt = corner(slot.f, slot.l, slot.z + 0.004);
            ctx.fillStyle = '#e0f2fe'; ctx.font = `bold ${9 * dpr}px sans-serif`; ctx.textAlign = 'center';
            if (placingRef.current) ctx.fillText(slot.accepts === 'motor' ? 'MOTOR' : slot.accepts === 'sensor' ? 'SENSOR' : 'DECK', cpt.x, cpt.y);
          }
          s.hits.push({ kind: 'slot', hostId: slot.id, poly: quad.map((q) => ({ x: q.css.x, y: q.css.y })) });
        });
        // wheels (only where a DC motor is mounted) + rear caster
        const drv = driveState(w.placed);
        ([['left', hw + 0.02, drv.left], ['right', -hw - 0.02, drv.right]] as const).forEach(([, l, hasMotor]) => {
          if (!hasMotor) return;
          const cpt = corner(-0.02, l, CHASSIS.wheelR);
          ctx.fillStyle = '#111827'; ctx.beginPath(); ctx.arc(cpt.x, cpt.y, CHASSIS.wheelR * zoom * dpr, 0, 7); ctx.fill();
          ctx.strokeStyle = '#374151'; ctx.lineWidth = 3 * dpr; ctx.stroke();
          ctx.fillStyle = '#facc15'; ctx.beginPath(); ctx.arc(cpt.x, cpt.y, 0.016 * zoom * dpr, 0, 7); ctx.fill();
          const a = s.wheelAcc;
          line(cpt, { x: cpt.x + Math.cos(a) * CHASSIS.wheelR * 0.8 * zoom * dpr, y: cpt.y + Math.sin(a) * CHASSIS.wheelR * 0.8 * zoom * dpr }, '#9ca3af', 3);
        });
        const caster = corner(-hl + 0.03, 0, 0.02);
        ctx.fillStyle = '#4b5563'; ctx.beginPath(); ctx.arc(caster.x, caster.y, 0.02 * zoom * dpr, 0, 7); ctx.fill();
        // mounted components
        w.placed.filter((p) => p.surface === 'car-slot')
          .sort((a, b) => (CAR_SLOTS.find((sl) => sl.id === a.hostId)?.z || 0) - (CAR_SLOTS.find((sl) => sl.id === b.hostId)?.z || 0))
          .forEach((p) => drawComponent(p, 1, p.id === selectedIdRef.current));
        // IR array bar + lights
        const sp = sensorPositions(pose);
        ctx.strokeStyle = '#e5e7eb'; ctx.lineWidth = 3 * dpr; ctx.beginPath();
        sp.forEach((pt2, i) => { const q = P(pt2.x, pt2.y, 0.015); i ? ctx.lineTo(q.x, q.y) : ctx.moveTo(q.x, q.y); }); ctx.stroke();
        sp.forEach((pt2, i) => {
          const q = P(pt2.x, pt2.y, 0.015);
          ctx.fillStyle = sensors[i] ? '#22c55e' : '#ef4444';
          ctx.beginPath(); ctx.arc(q.x, q.y, 5 * dpr, 0, 7); ctx.fill();
        });
      };

      // ---- painter-sorted drawables
      interface Drawable { depth: number; draw: () => void }
      const drawables: Drawable[] = [];
      w.tables.forEach((t) => drawables.push({ depth: P(t.x, t.y, 0).depth, draw: () => drawTable(t) }));
      w.houses.forEach((h) => drawables.push({ depth: P(h.x, h.y, 0).depth, draw: () => drawHouse(h) }));
      w.placed.filter((p) => p.surface !== 'car-slot').forEach((p) => {
        const fr = frameFor(p); if (!fr) return;
        let depth = P(fr.o.x, fr.o.y, 0).depth + fr.o.z * 0.35;
        if (p.surface === 'wall') {
          const house = w.houses.find((h) => h.id === p.hostId?.split(':')[0]);
          if (house) {
            const facing = fr.n.x * Math.sin(s.cam.yaw) + fr.n.y * Math.cos(s.cam.yaw) > 0;
            depth = P(house.x, house.y, 0).depth + (facing ? 0.55 : -0.55);
          }
        }
        drawables.push({ depth, draw: () => drawComponent(p, 1, p.id === selectedIdRef.current) });
      });
      drawables.push({ depth: P(pose.x, pose.y, 0).depth + 0.02, draw: drawCar });
      drawables.sort((a, b) => a.depth - b.depth).forEach((d) => d.draw());

      // ghost preview while placing
      if (ghostRef.current) drawComponent(ghostRef.current, 0.65, true);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);


  const clampCam = () => {
    const t = state.current.camTarget;
    t.pitch = Math.max(0.18, Math.min(1.42, t.pitch));
    t.zoomF = Math.max(0.45, Math.min(3.5, t.zoomF));
    const maxPan = 420 * t.zoomF;
    t.panX = Math.max(-maxPan, Math.min(maxPan, t.panX));
    t.panY = Math.max(-maxPan, Math.min(maxPan, t.panY));
  };

  const surfaceLabel = (p: Placed3D) => p.surface === 'car-slot'
    ? `Car · ${CAR_SLOTS.find((s) => s.id === p.hostId)?.label || p.hostId}`
    : p.surface === 'wall' ? `House wall (${p.hostId?.split(':')[1]})`
    : p.surface === 'table' ? 'Table top' : 'Ground';

  return (
    <main aria-label="3D lab: build and drive" className="fixed inset-0 bg-[#0b1226] text-white overflow-hidden">
      <canvas ref={canvasRef} data-testid="line-follower-3d-canvas" role="application" aria-label="3D scene. Drag to orbit, scroll to zoom, right-drag to pan. Press R to rotate the selected part, Delete to remove it, Escape to cancel placing."
        className={`absolute inset-0 block h-full w-full touch-none ${placing ? 'cursor-copy' : 'cursor-grab active:cursor-grabbing'}`}
        onContextMenu={(e) => { e.preventDefault(); setPlacing(null); setGhost(null); }}
        onPointerDown={(e) => {
          const s = state.current;
          (e.target as HTMLElement).setPointerCapture(e.pointerId);
          s.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
          if (s.pointers.size === 2) {
            const [a, b] = [...s.pointers.values()];
            s.pinchD = Math.hypot(a.x - b.x, a.y - b.y); s.drag = null; return;
          }
          const rect = (e.target as HTMLElement).getBoundingClientRect();
          const mx = e.clientX - rect.left, my = e.clientY - rect.top;
          if (placingRef.current && e.button === 0) { placeAt(mx, my); return; }
          if (e.button === 0) {
            // click a placed component → select + drag it on surfaces
            for (let i = s.hits.length - 1; i >= 0; i--) {
              const hit = s.hits[i];
              if (hit.kind === 'placed' && hit.placedId != null && pointInPoly(mx, my, hit.poly)) {
                setSelectedId(hit.placedId);
                s.drag = { x: e.clientX, y: e.clientY, mode: 'move', placedId: hit.placedId, moved: false };
                return;
              }
            }
            setSelectedId(null);
          }
          s.drag = { x: e.clientX, y: e.clientY, mode: e.button === 0 ? 'orbit' : 'pan', moved: false };
        }}
        onPointerMove={(e) => {
          const s = state.current;
          const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
          const mx = e.clientX - rect.left, my = e.clientY - rect.top;
          if (placingRef.current) setGhost(resolvePlacement(placingRef.current, mx, my));
          if (s.pointers.has(e.pointerId)) s.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
          if (s.pointers.size === 2) {
            const [a, b] = [...s.pointers.values()];
            const d = Math.hypot(a.x - b.x, a.y - b.y);
            if (s.pinchD > 0) { s.camTarget.zoomF *= d / s.pinchD; clampCam(); }
            s.pinchD = d; return;
          }
          const dr = s.drag; if (!dr) return;
          const dx = e.clientX - dr.x, dy = e.clientY - dr.y;
          if (Math.abs(dx) + Math.abs(dy) > 2) dr.moved = true;
          if (dr.mode === 'move' && dr.placedId != null && dr.moved) {
            const cur = worldRef.current.placed.find((p) => p.id === dr.placedId);
            if (cur) {
              const next = resolvePlacement(cur.defId, mx, my, cur.id);
              setWorld((w) => ({ ...w, placed: w.placed.map((p) => p.id === cur.id ? { ...next, id: cur.id, yaw: next.surface === 'car-slot' ? 0 : cur.yaw } : p) }));
            }
            return;
          }
          if (dr.mode === 'orbit') {
            s.camTarget.yaw += dx * 0.007;
            s.camTarget.pitch += dy * 0.005;
          } else if (dr.mode === 'pan') {
            s.camTarget.panX += dx; s.camTarget.panY += dy;
          }
          clampCam();
          s.drag = { ...dr, x: e.clientX, y: e.clientY };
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
          s.camTarget.panX = mx - (mx - s.camTarget.panX) * ratio;
          s.camTarget.panY = my - (my - s.camTarget.panY) * ratio;
          clampCam();
        }}
        onDoubleClick={resetView}
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === 'Escape') { setPlacing(null); setGhost(null); setSelectedId(null); }
          if (e.key.toLowerCase() === 'r') {
            if (placingRef.current) setGhostYaw((y) => y + Math.PI / 4);
            else if (selectedId != null) setWorld((w) => ({ ...w, placed: w.placed.map((p) => p.id === selectedId ? { ...p, yaw: p.yaw + Math.PI / 4 } : p) }));
          }
          if ((e.key === 'Delete' || e.key === 'Backspace') && selectedId != null) {
            setWorld((w) => ({ ...w, placed: w.placed.filter((p) => p.id !== selectedId) }));
            setSelectedId(null);
          }
        }}
      />

      <header className="absolute left-3 top-16 z-10 flex max-w-[calc(100vw-24px)] flex-wrap items-center gap-2 rounded-2xl border border-slate-700/80 bg-slate-900/85 px-3 py-2 shadow-2xl backdrop-blur-md">
        <Box className="h-5 w-5 text-orange-400" />
        <h2 className="font-bold">3D Lab — Build &amp; Drive</h2>
        <span className="hidden text-xs text-slate-400 xl:inline">Pick a component, click ground / table / house wall / car slot to place it · drag parts to move · R = rotate · drag = orbit</span>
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

      {placing && (
        <div className="absolute bottom-3 left-3 z-10 flex items-center gap-2 rounded-xl border border-orange-500/60 bg-slate-900/90 px-3 py-2 text-sm shadow-2xl">
          <MousePointer2 className="h-4 w-4 text-orange-400" />
          Placing <b>{nameOf(placing)}</b> — click ground, table, house wall or a car slot
          <button onClick={() => setGhostYaw((y) => y + Math.PI / 4)} className="rounded bg-slate-800 px-2 py-1 text-xs font-bold hover:bg-slate-700">Rotate (R)</button>
          <button onClick={() => { setPlacing(null); setGhost(null); }} className="rounded bg-slate-800 px-2 py-1 text-xs font-bold hover:bg-slate-700">Cancel</button>
        </div>
      )}

      <button onClick={() => setPanelOpen(!panelOpen)} aria-label={panelOpen ? 'Hide controls panel' : 'Show controls panel'}
        className="absolute right-3 top-16 z-20 flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-900/90 px-2.5 py-2 text-xs font-bold shadow-xl backdrop-blur-md hover:bg-slate-800 md:top-3">
        {panelOpen ? <PanelRightClose className="h-4 w-4" /> : <PanelRightOpen className="h-4 w-4" />}
        {panelOpen ? 'Hide' : 'Controls'}
      </button>

      {panelOpen && (
        <aside aria-label="3D components and physics controls" className="absolute bottom-3 right-3 top-[7.5rem] z-10 w-[min(320px,calc(100vw-24px))] space-y-4 overflow-y-auto rounded-2xl border border-slate-700/80 bg-slate-900/90 p-4 text-sm shadow-2xl backdrop-blur-md md:top-16">
          <div>
            <h3 className="mb-2 text-xs font-bold uppercase text-slate-400">Components — same parts as 2D, now 3D solids</h3>
            <div className="relative mb-2">
              <Search className="absolute left-2 top-2 h-4 w-4 text-slate-500" />
              <input aria-label="Search components…" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search components…"
                className="w-full rounded-lg border border-slate-700 bg-slate-800 py-1.5 pl-8 pr-2 text-sm outline-none focus:border-orange-500" />
            </div>
            <div className="mb-2 flex flex-wrap gap-1">
              {[{ id: 'all', name: 'All' }, ...COMPONENT_CATEGORIES].map((c) => (
                <button key={c.id} onClick={() => setCategory(c.id)} aria-pressed={category === c.id}
                  className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${category === c.id ? 'bg-orange-500' : 'bg-slate-800 hover:bg-slate-700'}`}>{c.name}</button>
              ))}
            </div>
            <div className="grid max-h-72 grid-cols-2 gap-2 overflow-y-auto pr-1">
              {palette.map((c) => {
                const spec = specFor(c.id);
                return (
                  <button key={c.id} onClick={() => { setPlacing(c.id); setGhostYaw(0); }} title={c.name} aria-label={`Place ${c.name} in 3D scene`} aria-pressed={placing === c.id}
                    className={`flex aspect-square flex-col items-center justify-center gap-1.5 rounded-xl p-2 text-center text-[11px] font-bold ${placing === c.id ? 'bg-orange-500 text-white' : 'bg-slate-800 hover:bg-slate-700'}`}>
                    <span className="h-8 w-8 shrink-0 rounded-md border border-black/40" style={{ background: spec.body }} />
                    <span className="leading-tight">{c.name}</span>
                  </button>
                );
              })}
              {palette.length === 0 && <div className="col-span-2 text-xs text-slate-400">No components match.</div>}
            </div>
            <p className="mt-2 text-[11px] text-slate-400">Click a part, then click the ground, a table top, a house wall, or a glowing car slot. Drag placed parts to move them.</p>
          </div>

          <div>
            <div className="mb-2 text-xs font-bold uppercase text-slate-400">Structures</div>
            <div className="grid grid-cols-3 gap-2">
              <button onClick={() => addStructure('table')} className="flex items-center justify-center gap-1 rounded-lg bg-slate-800 px-2 py-2 text-xs font-bold hover:bg-slate-700"><Table2 className="h-4 w-4" />Table</button>
              <button onClick={() => addStructure('house')} className="flex items-center justify-center gap-1 rounded-lg bg-slate-800 px-2 py-2 text-xs font-bold hover:bg-slate-700"><Home className="h-4 w-4" />House</button>
              <button onClick={() => setWorld((w) => {
                const tables = [...w.tables], houses = [...w.houses];
                if (houses.length > 1) houses.pop(); else if (tables.length > 1) tables.pop();
                const hosts = new Set([...tables.map((t) => t.id), ...houses.map((h) => h.id)]);
                return { tables, houses, placed: w.placed.filter((p) => !p.hostId || p.surface === 'car-slot' || hosts.has(p.hostId.split(':')[0])) };
              })} className="flex items-center justify-center gap-1 rounded-lg bg-slate-800 px-2 py-2 text-xs font-bold hover:bg-slate-700"><Eraser className="h-4 w-4" />Remove</button>
            </div>
            <p className="mt-1 text-[11px] text-slate-400">{world.tables.length} table(s) · {world.houses.length} house(s) · {world.placed.length} part(s) placed. Layout auto-saves in this browser.</p>
          </div>

          <div>
            <div className="mb-2 flex items-center gap-1 text-xs font-bold uppercase text-slate-400"><Car className="h-4 w-4" /> Car chassis slots</div>
            <div className="space-y-1">
              {CAR_SLOTS.map((slot) => {
                const occ = world.placed.find((p) => p.surface === 'car-slot' && p.hostId === slot.id);
                return (
                  <button key={slot.id} disabled={!!occ || !placing || !slotAccepts(slot, placing)}
                    onClick={() => {
                      if (!placing) return;
                      const placed: Placed3D = { id: Date.now(), defId: placing, surface: 'car-slot', hostId: slot.id, u: 0, v: 0, yaw: 0 };
                      setWorld((w) => ({ ...w, placed: [...w.placed, placed] }));
                      setSelectedId(placed.id); setPlacing(null); setGhost(null);
                    }}
                    className={`flex w-full items-center justify-between rounded-lg px-2 py-1.5 text-xs ${occ ? 'bg-slate-800' : placing && slotAccepts(slot, placing) ? 'bg-orange-500/25 ring-1 ring-orange-500 hover:bg-orange-500/40' : 'bg-slate-800/50 text-slate-500'}`}>
                    <span className="font-bold">{slot.label}</span>
                    <span>{occ ? nameOf(occ.defId) : slot.accepts === 'motor' ? 'needs DC motor' : slot.accepts === 'sensor' ? 'empty sensor mount' : 'empty deck'}</span>
                  </button>
                );
              })}
            </div>
            {(!drive.left || !drive.right) && (
              <div className="mt-2 rounded-lg bg-red-500/10 p-2 text-xs font-bold text-red-300">
                ⚠ {!drive.canDrive ? 'No DC motors mounted — the car cannot move. Put DC motors in the left/right mounts.' : `Only the ${drive.left ? 'left' : 'right'} motor is mounted — the car will pivot.`}
              </div>
            )}
            {hud.front && <div className="mt-2 rounded-lg bg-sky-500/10 p-2 text-xs font-bold text-sky-300">{hud.front}</div>}
            {hud.crash && <div className="mt-2 text-xs font-bold text-red-400">💥 Collision — motors stopped. Reset car or move the obstacle.</div>}
          </div>

          {selected && (
            <div className="rounded-xl border border-orange-500/40 bg-orange-500/10 p-3">
              <div className="font-bold">{nameOf(selected.defId)}</div>
              <div className="text-xs text-slate-300">{surfaceLabel(selected)} · {Math.round(specFor(selected.defId).l * 100)}×{Math.round(specFor(selected.defId).w * 100)}×{Math.round(specFor(selected.defId).h * 100)} cm</div>
              <div className="mt-2 flex gap-2">
                <button onClick={() => setWorld((w) => ({ ...w, placed: w.placed.map((p) => p.id === selected.id ? { ...p, yaw: p.yaw + Math.PI / 4 } : p) }))}
                  className="flex items-center gap-1 rounded-lg bg-slate-800 px-2 py-1.5 text-xs font-bold hover:bg-slate-700"><RotateCw className="h-3.5 w-3.5" />Rotate</button>
                <span className="flex items-center gap-1 rounded-lg bg-slate-800/60 px-2 py-1.5 text-xs text-slate-300"><Move className="h-3.5 w-3.5" />Drag in scene to move</span>
                <button onClick={() => { setWorld((w) => ({ ...w, placed: w.placed.filter((p) => p.id !== selected.id) })); setSelectedId(null); }}
                  className="flex items-center gap-1 rounded-lg bg-red-600 px-2 py-1.5 text-xs font-bold hover:bg-red-500"><Trash2 className="h-3.5 w-3.5" />Delete</button>
              </div>
            </div>
          )}

          <div>
            <div className="mb-2 text-xs font-bold uppercase text-slate-400">IR sensor array (D2–D6)</div>
            <div className="flex gap-2">{hud.sensors.map((v, i) => (
              <div key={i} className={`flex-1 rounded-lg py-2 text-center font-mono font-bold ${v ? 'border border-green-500/50 bg-green-500/20 text-green-300' : 'bg-slate-800 text-slate-500'}`}>{v}</div>
            ))}</div>
            <div className={`mt-2 text-xs font-bold ${hud.off ? 'text-red-400' : 'text-green-400'}`}>{hud.off ? '⚠ Line lost — no sensor sees black' : `On line · error ${hud.error.toFixed(2)}`} · Laps: {hud.laps}</div>
          </div>
          <div className="grid grid-cols-2 gap-2 text-center">
            <div className="rounded-lg bg-slate-800 p-2"><div className="text-[10px] uppercase text-slate-400">Left motor PWM</div><div className="font-mono text-lg font-bold">{hud.left}</div></div>
            <div className="rounded-lg bg-slate-800 p-2"><div className="text-[10px] uppercase text-slate-400">Right motor PWM</div><div className="font-mono text-lg font-bold">{hud.right}</div></div>
          </div>
          <label className="block">Base speed (PWM {basePwm})<input aria-label="Base speed PWM" type="range" min={60} max={255} value={basePwm} onChange={(e) => setBasePwm(+e.target.value)} className="w-full accent-orange-500" /></label>
          <label className="block">Steering gain Kp ({gain})<input aria-label="Steering gain Kp" type="range" min={0} max={140} value={gain} onChange={(e) => setGain(+e.target.value)} className="w-full accent-orange-500" /></label>
          <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-red-500/30 bg-red-500/10 p-2">
            <input aria-label="Invert steering" type="checkbox" checked={invert} onChange={(e) => setInvert(e.target.checked)} className="accent-red-500" />
            <span><b>Wrong logic:</b> invert steering (watch it leave the line)</span>
          </label>
          <details>
            <summary className="cursor-pointer text-xs font-bold uppercase text-slate-400">World physics</summary>
            <div className="mt-2 space-y-2">
              <label className="block">Gravity ({gravity.toFixed(1)} m/s²)<input aria-label="Gravity metres per second squared" type="range" min={1} max={20} step={0.1} value={gravity} onChange={(e) => setGravity(+e.target.value)} className="w-full accent-sky-400" /></label>
              <label className="block">Floor friction μ ({friction.toFixed(2)})<input aria-label="Floor friction" type="range" min={0.05} max={1.5} step={0.05} value={friction} onChange={(e) => setFriction(+e.target.value)} className="w-full accent-sky-400" /></label>
              <label className="block">Motor power ({Math.round(power * 100)}%)<input aria-label="Motor power" type="range" min={0.2} max={2} step={0.05} value={power} onChange={(e) => setPower(+e.target.value)} className="w-full accent-sky-400" /></label>
              <label className="block">Car mass ({mass.toFixed(1)} kg)<input aria-label="Car mass kilograms" type="range" min={0.3} max={4} step={0.1} value={mass} onChange={(e) => setMass(+e.target.value)} className="w-full accent-sky-400" /></label>
              <div className="flex gap-2">
                <button onClick={() => { setGravity(9.8); setFriction(0.8); setPower(1); setMass(1); }} className="flex-1 rounded-lg bg-slate-800 py-1.5 text-xs font-bold hover:bg-slate-700">🌍 Earth</button>
                <button onClick={() => { setGravity(1.6); setFriction(0.4); }} className="flex-1 rounded-lg bg-slate-800 py-1.5 text-xs font-bold hover:bg-slate-700">🌙 Moon</button>
                <button onClick={() => { setGravity(3.7); setFriction(0.6); }} className="flex-1 rounded-lg bg-slate-800 py-1.5 text-xs font-bold hover:bg-slate-700">🔴 Mars</button>
              </div>
            </div>
          </details>
          <button onClick={() => { setWorld(defaultWorld()); setSelectedId(null); reset(); }}
            className="w-full rounded-lg bg-slate-800 py-2 text-xs font-bold hover:bg-slate-700">Reset whole 3D world</button>
        </aside>
      )}
    </main>
  );
}
