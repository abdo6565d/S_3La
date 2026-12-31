import React, { useEffect, useMemo, useRef, useState } from 'react';
import { STEAMIVORA_LOGO_DATA_URI } from './circuit-workspace/steamivoraLogo';
import { WORKSPACE_COMPONENTS } from './circuit-workspace/componentCatalog';
import { CircuitPhysicsEngine, resetSimulationSession } from '../lib/sim/engine';
import {
  ARENA, ENG_PARTS, Obstacle, PlacedEngPart, RobotPose, TechProject,
  buildPlan, buildPlanText, cutInHalf, demoRobotProject, engPart,
  motorRatioFromState, nearestWheelForMotor, parseReadings, stepRobot,
  ultrasonicDistanceCm, wheelDriveRatio,
} from '../lib/engineering';

/**
 * Engineering Studio — FREE BUILD on the canvas itself.
 * Drag realistic parts from the library onto the white canvas, move /
 * rotate / resize / cut / reshape them, fasten with screws, joints and
 * hinges, drag the SAME electronic components from Technology inside
 * the chassis or house, then Run: the robot drives by its Arduino code
 * and stops before obstacles. No serial panel, no code on this screen;
 * readings live in the bottom bar.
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
interface Pos { x: number; y: number; rotation: number; }
interface EngState {
  buildType: 'robot' | 'house';
  placed: PlacedEngPart[];
  mounted: string[];
  mountedPos: Record<string, Pos>;
  obstacles: Obstacle[];
  motorLinks: MotorLink[];
}
const uid = () => Math.random().toString(36).slice(2, 9);
const part = (partId: string, x: number, y: number, extra: Partial<PlacedEngPart> = {}): PlacedEngPart => {
  const def = engPart(partId);
  return {
    uid: uid(), partId, x, y, rotation: 0, shape: 'rect',
    widthCm: def.widthCm, heightCm: def.heightCm, qty: 1,
    fastener: def.kind === 'sheet' || def.kind === 'chassis' ? 'screws' : 'none',
    fastenerCount: def.kind === 'sheet' || def.kind === 'chassis' ? 4 : 0,
    ...extra,
  };
};
const robotStarter = (): PlacedEngPart[] => [
  part('acrylic-chassis', 75, 50, { widthCm: 24, heightCm: 18, fastenerCount: 8 }),
  part('wheel-65', 68, 38, { widthCm: 9, heightCm: 9 }),
  part('wheel-65', 68, 62, { widthCm: 9, heightCm: 9 }),
  part('caster', 86, 50, { widthCm: 5, heightCm: 5 }),
  part('sensor-mount', 90, 50, { widthCm: 7, heightCm: 5 }),
];
const houseStarter = (): PlacedEngPart[] => [
  part('mdf-sheet', 75, 66, { widthCm: 56, heightCm: 36 }),
  part('mdf-sheet', 60, 40, { widthCm: 38, heightCm: 20, rotation: -30 }),
  part('mdf-sheet', 90, 40, { widthCm: 38, heightCm: 20, rotation: 30 }),
  part('plastic-sheet', 60, 64, { widthCm: 12, heightCm: 13 }),
  part('plastic-sheet', 92, 64, { widthCm: 12, heightCm: 13 }),
  part('cardboard', 76, 72, { widthCm: 11, heightCm: 20 }),
];
const DEFAULT_STATE: EngState = {
  buildType: 'robot', placed: robotStarter(), mounted: [], mountedPos: {},
  obstacles: [{ id: 'obs1', x: 235, y: 72, w: 24, h: 56 }], motorLinks: [],
};
function readEngState(): EngState {
  try {
    const raw = JSON.parse(localStorage.getItem('steam_engineering_v2') || 'null');
    if (raw && Array.isArray(raw.placed)) return { ...DEFAULT_STATE, ...raw };
    const old = JSON.parse(localStorage.getItem('steam_engineering_v1') || 'null');
    if (old && Array.isArray(old.placed)) {
      // Migrate the old list build onto the free canvas.
      return {
        ...DEFAULT_STATE, buildType: old.buildType ?? 'robot',
        placed: old.placed.map((p: PlacedEngPart, i: number) => ({
          ...p, x: 35 + (i % 4) * 28, y: 30 + Math.floor(i / 4) * 28, rotation: 0, shape: 'rect' as const,
        })),
        mounted: old.mounted ?? [], obstacles: old.obstacles ?? DEFAULT_STATE.obstacles,
        motorLinks: old.motorLinks ?? [],
      };
    }
    return DEFAULT_STATE;
  } catch { return DEFAULT_STATE; }
}

const KNOBS = { distanceCm: 200, tempCelsius: 24, lightLux: 650, buttonPressed: false, potentiometerVal: 512, gasLevelPpm: 120, soilMoisturePercent: 45 };
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** Realistic market-form drawing of one placed part, centred on (0,0), size in cm. */
function PartShape({ p }: { p: PlacedEngPart }) {
  const def = engPart(p.partId);
  const w = p.widthCm, h = p.heightCm, x = -w / 2, y = -h / 2;
  const screws = p.fastener === 'screws' && p.fastenerCount > 0
    ? Array.from({ length: Math.min(p.fastenerCount, 12) }, (_, i) => {
        const n = Math.min(p.fastenerCount, 12);
        const t = n === 1 ? 0.5 : i / (n - 1);
        const per = 2 * (w + h); let d = t * per; let sx = x, sy = y;
        if (d < w) { sx = x + d; sy = y; } else if ((d -= w) < h) { sx = x + w; sy = y + d; }
        else if ((d -= h) < w) { sx = x + w - d; sy = y + h; } else { sx = x; sy = y + h - (d - w); }
        return (
          <g key={i}>
            <circle cx={sx} cy={sy} r={1.15} fill="#e5e7eb" stroke="#6b7280" strokeWidth={0.35} />
            <line x1={sx - 0.8} y1={sy} x2={sx + 0.8} y2={sy} stroke="#6b7280" strokeWidth={0.35} />
            <line x1={sx} y1={sy - 0.8} x2={sx} y2={sy + 0.8} stroke="#6b7280" strokeWidth={0.35} />
          </g>
        );
      }) : null;
  const fastenerBadge = p.fastener === 'joint' || p.fastener === 'hinge' ? (
    <g>
      <rect x={-4.5} y={-2.2} width={9} height={4.4} rx={1} fill="#f97316" stroke="#9a3412" strokeWidth={0.4} />
      <circle cx={-2.4} cy={0} r={0.9} fill="#fff" /><circle cx={2.4} cy={0} r={0.9} fill="#fff" />
    </g>
  ) : null;

  let body: React.ReactNode;
  if (def.id === 'caster') {
    body = (
      <g>
        <rect x={-w * 0.42} y={y} width={w * 0.84} height={h * 0.22} rx={0.6} fill="#cbd5e1" stroke="#64748b" strokeWidth={0.4} />
        {[-w * 0.3, w * 0.3].map((cx) => <circle key={cx} cx={cx} cy={y + h * 0.11} r={0.7} fill="#fff" stroke="#64748b" strokeWidth={0.3} />)}
        <circle cy={h * 0.14} r={w * 0.34} fill="#334155" />
        <circle cy={h * 0.14} r={w * 0.2} fill="#94a3b8" />
        <circle cy={h * 0.14} r={w * 0.08} fill="#1e293b" />
      </g>
    );
  } else if (def.kind === 'wheel') {
    body = (
      <g>
        <circle r={w / 2} fill="#111827" />
        {Array.from({ length: 16 }, (_, i) => {
          const a = (i / 16) * Math.PI * 2;
          return <line key={i} x1={Math.cos(a) * w * 0.34} y1={Math.sin(a) * w * 0.34}
            x2={Math.cos(a + 0.18) * w * 0.49} y2={Math.sin(a + 0.18) * w * 0.49} stroke="#4b5563" strokeWidth={1.2} />;
        })}
        <circle r={w * 0.33} fill="#e5e7eb" stroke="#6b7280" strokeWidth={0.4} />
        {Array.from({ length: 5 }, (_, i) => {
          const a = (i / 5) * Math.PI * 2;
          return <circle key={i} cx={Math.cos(a) * w * 0.2} cy={Math.sin(a) * w * 0.2} r={w * 0.055} fill="#9ca3af" />;
        })}
        <circle r={w * 0.1} fill="#374151" />
      </g>
    );
  } else if (def.kind === 'motor') {
    body = (
      <g>
        <rect x={x} y={y} width={w * 0.78} height={h} rx={1.4} fill="#facc15" stroke="#a16207" strokeWidth={0.5} />
        {[0.18, 0.38, 0.58].map((t) => <line key={t} x1={x + w * t} y1={y + 0.6} x2={x + w * t} y2={y + h - 0.6} stroke="#ca8a04" strokeWidth={0.5} />)}
        <rect x={x + w * 0.78} y={y + h * 0.18} width={w * 0.22} height={h * 0.64} rx={0.8} fill="#e5e7eb" stroke="#9ca3af" strokeWidth={0.4} />
        <circle cx={x + w * 0.89} cy={0} r={Math.min(w, h) * 0.14} fill="#6b7280" />
        <line x1={x + w * 0.39} y1={h / 2} x2={x + w * 0.39} y2={h * 0.95} stroke="#6b7280" strokeWidth={1.4} />
        <path d={`M ${x + 1} ${h / 2} q -2.4 1.6 -3.4 4`} stroke="#ef4444" fill="none" strokeWidth={0.7} />
        <path d={`M ${x + 2.6} ${h / 2} q -1.4 2 -1.8 4.4`} stroke="#111827" fill="none" strokeWidth={0.7} />
        <text x={x + w * 0.39} y={1.3} textAnchor="middle" fontSize={3.2} fontWeight="bold" fill="#713f12">TT</text>
      </g>
    );
  } else if (def.kind === 'chassis') {
    body = (
      <g>
        <rect x={x + 0.8} y={y + 0.8} width={w} height={h} rx={3} fill="#000" opacity={0.14} />
        <rect x={x} y={y} width={w} height={h} rx={3} fill="#bae6fd" fillOpacity={0.6} stroke="#0284c7" strokeWidth={0.8} />
        <rect x={x + 1.2} y={y + 1.2} width={w - 2.4} height={h * 0.32} rx={2} fill="#fff" opacity={0.35} />
        {Array.from({ length: Math.max(2, Math.floor(w / 5)) }, (_, i) =>
          Array.from({ length: Math.max(2, Math.floor(h / 5)) }, (_, j) => (
            <circle key={`${i}-${j}`} cx={x + 3.4 + i * 5} cy={y + 3.4 + j * 5} r={0.95}
              fill="#fff" stroke="#0284c7" strokeWidth={0.3} />
          )))}
        <rect x={x + w * 0.36} y={y + h * 0.36} width={w * 0.28} height={h * 0.28} rx={1.6} fill="none" stroke="#0284c7" strokeWidth={0.5} strokeDasharray="2 1.4" />
      </g>
    );
  } else if (def.kind === 'sheet') {
    const fill = def.color, stroke = '#92400e';
    const grain = def.id === 'mdf-sheet' || def.id === 'cardboard'
      ? [0.18, 0.38, 0.58, 0.78].map((t) => (
          <path key={t} d={`M ${x + 1.5} ${y + h * t} q ${w * 0.3} ${h * 0.05} ${w * 0.55} 0 t ${w * 0.4} 0`}
            stroke={def.id === 'mdf-sheet' ? '#b07f3f' : '#8a5a2b'} strokeWidth={0.45} fill="none" opacity={0.65} />
        ))
      : def.id === 'foam-board'
        ? [0.3, 0.6].map((t) => <line key={t} x1={x + 2} y1={y + h * t} x2={x + w - 2} y2={y + h * t} stroke="#cbd5e1" strokeWidth={0.5} />)
        : <rect x={x + 1.4} y={y + 1.4} width={w * 0.5} height={h * 0.3} rx={1.4} fill="#fff" opacity={0.4} />;
    if (p.shape === 'triangle') body = <g><polygon points={`${x},${y + h} ${x + w},${y + h} ${0},${y}`} fill={fill} stroke={stroke} strokeWidth={0.7} /></g>;
    else if (p.shape === 'circle') body = <ellipse rx={w / 2} ry={h / 2} fill={fill} stroke={stroke} strokeWidth={0.7} />;
    else if (p.shape === 'arch') body = <path d={`M ${x} ${y + h} L ${x} ${y + h * 0.35} Q 0 ${y - h * 0.25} ${x + w} ${y + h * 0.35} L ${x + w} ${y + h} Z`} fill={fill} stroke={stroke} strokeWidth={0.7} />;
    else body = (
      <g>
        <rect x={x + 0.7} y={y + 0.7} width={w} height={h} fill="#000" opacity={0.13} />
        <rect x={x} y={y} width={w} height={h} fill={fill} fillOpacity={def.id.includes('acrylic') ? 0.55 : 0.96} stroke={stroke} strokeWidth={0.7} />
        {grain}
        <rect x={x} y={y + h - 1.1} width={w} height={1.1} fill="#000" opacity={0.16} />
      </g>
    );
  } else if (def.kind === 'battery') {
    body = (
      <g>
        <rect x={x} y={y} width={w} height={h} rx={1.4} fill="#1f2937" stroke="#000" strokeWidth={0.5} />
        <rect x={x + 1} y={y + 1} width={w - 2} height={h * 0.34} rx={0.8} fill="#f97316" />
        <text y={y + h * 0.34} textAnchor="middle" fontSize={2.9} fontWeight="bold" fill="#fff">Li-ion</text>
        <text y={h * 0.34} textAnchor="middle" fontSize={3.8} fontWeight="bold" fill="#facc15">7.4V</text>
        <path d={`M ${x + w} ${-1.2} q 4.4 0 4.4 4.4`} stroke="#ef4444" fill="none" strokeWidth={0.85} />
        <path d={`M ${x + w} ${1.4} q 3.4 0.6 3.6 4`} stroke="#111827" fill="none" strokeWidth={0.85} />
      </g>
    );
  } else if (def.kind === 'screw') {
    body = (
      <g>
        {[-w * 0.26, w * 0.26].map((cx, i) => (
          <g key={cx}>
            <rect x={cx - 0.65} y={0} width={1.3} height={h * 0.44} fill="#9ca3af" />
            {[0.1, 0.22, 0.34].map((t) => <line key={t} x1={cx - 0.85} y1={h * t} x2={cx + 0.85} y2={h * t - 0.5} stroke="#6b7280" strokeWidth={0.4} />)}
            <circle cx={cx} cy={-h * 0.16} r={Math.min(w, h) * (i ? 0.3 : 0.34)} fill="#e5e7eb" stroke="#6b7280" strokeWidth={0.4} />
            <line x1={cx - 1.5} y1={-h * 0.16} x2={cx + 1.5} y2={-h * 0.16} stroke="#6b7280" strokeWidth={0.5} />
            <line x1={cx} y1={-h * 0.16 - 1.5} x2={cx} y2={-h * 0.16 + 1.5} stroke="#6b7280" strokeWidth={0.5} />
          </g>
        ))}
      </g>
    );
  } else if (def.kind === 'hinge') {
    body = (
      <g>
        <rect x={x} y={y} width={w * 0.46} height={h} rx={0.8} fill="#d6d3d1" stroke="#78716c" strokeWidth={0.5} />
        <rect x={x + w * 0.54} y={y} width={w * 0.46} height={h} rx={0.8} fill="#e7e5e4" stroke="#78716c" strokeWidth={0.5} />
        {[-h * 0.3, 0, h * 0.3].map((cy) => <rect key={cy} x={-1.1} y={cy - h * 0.13} width={2.2} height={h * 0.26} rx={0.8} fill="#a8a29e" stroke="#57534e" strokeWidth={0.35} />)}
        {[x + w * 0.23, x + w * 0.77].map((cx) => [-h * 0.28, h * 0.28].map((cy) => (
          <circle key={`${cx}-${cy}`} cx={cx} cy={cy} r={0.95} fill="#fff" stroke="#78716c" strokeWidth={0.35} />
        )))}
      </g>
    );
  } else if (def.kind === 'bracket') {
    body = (
      <g>
        <polygon points={`${x},${y + h} ${x},${y} ${x + w * 0.34},${y} ${x + w * 0.34},${y + h * 0.66} ${x + w},${y + h * 0.66} ${x + w},${y + h}`}
          fill="#cbd5e1" stroke="#64748b" strokeWidth={0.55} />
        <circle cx={x + w * 0.17} cy={y + h * 0.24} r={1} fill="#fff" stroke="#64748b" strokeWidth={0.35} />
        <circle cx={x + w * 0.72} cy={y + h * 0.83} r={1} fill="#fff" stroke="#64748b" strokeWidth={0.35} />
        <line x1={x + w * 0.34} y1={y + h * 0.66} x2={x + w * 0.05} y2={y + h * 0.95} stroke="#94a3b8" strokeWidth={0.7} />
      </g>
    );
  } else if (def.kind === 'joint') {
    body = (
      <g>
        {[-w * 0.26, w * 0.26].map((cx) => (
          <g key={cx}>
            <rect x={cx - w * 0.2} y={-h * 0.34} width={w * 0.4} height={h * 0.68} rx={1.2} fill="#f97316" stroke="#9a3412" strokeWidth={0.5} />
            <circle cx={cx} cy={0} r={1.5} fill="#fff" stroke="#9a3412" strokeWidth={0.4} />
            <circle cx={cx} cy={0} r={0.6} fill="#9a3412" />
          </g>
        ))}
      </g>
    );
  } else if (def.kind === 'pulley') {
    body = (
      <g>
        <path d={`M ${-w * 0.42} ${-h * 0.2} q ${w * 0.42} ${-h * 0.34} ${w * 0.84} 0`} stroke="#92400e" fill="none" strokeWidth={0.8} />
        <circle r={w / 2} fill="#fb923c" stroke="#9a3412" strokeWidth={0.6} />
        <circle r={w * 0.34} fill="none" stroke="#9a3412" strokeWidth={1} />
        {[0, 60, 120, 180, 240, 300].map((deg) => {
          const a = deg * Math.PI / 180;
          return <line key={deg} x1={Math.cos(a) * w * 0.12} y1={Math.sin(a) * w * 0.12} x2={Math.cos(a) * w * 0.32} y2={Math.sin(a) * w * 0.32} stroke="#9a3412" strokeWidth={0.8} />;
        })}
        <circle r={1.3} fill="#374151" />
      </g>
    );
  } else if (def.kind === 'mount') {
    body = (
      <g>
        <rect x={x} y={y} width={w} height={h} rx={1.4} fill="#0ea5e9" stroke="#075985" strokeWidth={0.55} />
        {[-w * 0.24, w * 0.24].map((cx) => (
          <g key={cx}>
            <circle cx={cx} cy={0} r={Math.min(w, h) * 0.3} fill="#e0f2fe" stroke="#075985" strokeWidth={0.5} />
            <circle cx={cx} cy={0} r={Math.min(w, h) * 0.16} fill="#0369a1" />
          </g>
        ))}
        <rect x={-w * 0.14} y={h * 0.28} width={w * 0.28} height={h * 0.2} rx={0.6} fill="#075985" />
      </g>
    );
  } else {
    body = (
      <g>
        <rect x={x} y={y} width={w} height={h} rx={1.2} fill={def.color} stroke="#475569" strokeWidth={0.6} />
        <circle cx={x + 2.4} cy={y + 2.4} r={0.9} fill="#fff" stroke="#64748b" strokeWidth={0.3} />
        <circle cx={x + w - 2.4} cy={y + h - 2.4} r={0.9} fill="#fff" stroke="#64748b" strokeWidth={0.3} />
      </g>
    );
  }
  return <g>{body}{screws}{fastenerBadge}</g>;
}

function ElecShape({ defId, name, ledOn }: { defId: string; name: string; ledOn?: boolean }) {
  const isUno = defId.includes('uno') || defId.includes('esp32');
  const isSonic = defId === 'hc-sr04';
  const isMotor = defId === 'dc-motor';
  const isDriver = defId.includes('l298n') || defId.includes('driver');
  const isBattery = defId.includes('battery');
  const w = isUno ? 16 : isMotor ? 11 : 12, h = isUno ? 10 : isMotor ? 6 : 8;
  return (
    <g>
      <rect x={-w / 2 + 0.5} y={-h / 2 + 0.5} width={w} height={h} rx={1.6} fill="#000" opacity={0.15} />
      <rect x={-w / 2} y={-h / 2} width={w} height={h} rx={1.6}
        fill={isUno ? '#0e7490' : isSonic ? '#1d4ed8' : isMotor ? '#facc15' : isDriver ? '#b91c1c' : isBattery ? '#1f2937' : '#166534'}
        stroke="#0f172a" strokeWidth={0.6} />
      {isUno && (<>
        {[-6.4, -3.8, -1.2, 1.4, 4, 6.6].map((hx) => <rect key={hx} x={hx - 1} y={-h / 2 + 0.7} width={2} height={1.9} fill="#111827" stroke="#f8fafc" strokeWidth={0.25} />)}
        {[-6.4, -3.8, -1.2, 1.4, 4].map((hx) => <rect key={'b' + hx} x={hx - 1} y={h / 2 - 2.6} width={2} height={1.9} fill="#111827" stroke="#f8fafc" strokeWidth={0.25} />)}
        <rect x={-5.6} y={-2.2} width={9.5} height={4.6} rx={0.7} fill="#111827" />
        {[-4.6, -2.6, -0.6, 1.4].map((hx) => <line key={hx} x1={hx} y1={-2.2} x2={hx} y2={-3.1} stroke="#d1d5db" strokeWidth={0.45} />)}
        <rect x={-7.4} y={1.2} width={3.4} height={2.8} rx={0.5} fill="#d1d5db" stroke="#6b7280" strokeWidth={0.35} />
        <circle cx={6.4} cy={3.2} r={1.15} fill="#22c55e" stroke="#14532d" strokeWidth={0.3} />
        <circle cx={4} cy={3.2} r={0.8} fill="#facc15" />
        <text x={1.2} y={1.4} textAnchor="middle" fontSize={2.5} fontWeight="bold" fill="#fff">UNO</text>
      </>)}
      {isSonic && (<>
        {[-3.1, 3.1].map((cx) => (
          <g key={cx}>
            <circle cx={cx} cy={-0.6} r={2.7} fill="#e5e7eb" stroke="#6b7280" strokeWidth={0.55} />
            <circle cx={cx} cy={-0.6} r={1.75} fill="#9ca3af" />
            <circle cx={cx} cy={-0.6} r={0.85} fill="#374151" />
            <circle cx={cx - 0.7} cy={-1.4} r={0.4} fill="#f8fafc" />
          </g>
        ))}
        {[-3.6, -1.2, 1.2, 3.6].map((hx) => <line key={hx} x1={hx} y1={h / 2 - 0.6} x2={hx} y2={h / 2 + 1.8} stroke="#d1d5db" strokeWidth={0.55} />)}
        <rect x={-1.7} y={2} width={3.4} height={1.7} rx={0.4} fill="#111827" />
      </>)}
      {isMotor && (<>
        <rect x={w * 0.28} y={-h * 0.32} width={w * 0.2} height={h * 0.64} rx={0.7} fill="#e5e7eb" stroke="#9ca3af" strokeWidth={0.35} />
        <line x1={0} y1={h / 2} x2={0} y2={h * 0.95} stroke="#6b7280" strokeWidth={1.2} />
        <path d={`M ${-w / 2 + 1} ${h / 2} q -2 1.4 -2.6 3.6`} stroke="#ef4444" fill="none" strokeWidth={0.65} />
        <text x={-w * 0.14} y={1.3} textAnchor="middle" fontSize={3.1} fontWeight="bold" fill="#713f12">TT</text>
      </>)}
      {isDriver && (<>
        <rect x={-3.4} y={-3.2} width={6.8} height={5.2} rx={0.7} fill="#111827" />
        {[-2.4, -0.8, 0.8, 2.4].map((hx) => <line key={hx} x1={hx} y1={-3.2} x2={hx} y2={-4.2} stroke="#d1d5db" strokeWidth={0.6} />)}
        {[-4.8, 4.8].map((cx) => <rect key={cx} x={cx - 1.5} y={1.6} width={3} height={2.2} rx={0.4} fill="#15803d" stroke="#052e16" strokeWidth={0.3} />)}
        <text y={0.9} textAnchor="middle" fontSize={2.3} fontWeight="bold" fill="#fff">L298N</text>
      </>)}
      {isBattery && (<>
        <rect x={-w / 2 + 1} y={-h / 2 + 1} width={w - 2} height={2.6} rx={0.7} fill="#f97316" />
        <text y={h * 0.3} textAnchor="middle" fontSize={3.4} fontWeight="bold" fill="#facc15">9V</text>
        <circle cx={-2.4} cy={-h / 2 - 0.8} r={1} fill="#d1d5db" stroke="#6b7280" strokeWidth={0.3} />
        <circle cx={2.4} cy={-h / 2 - 0.8} r={0.75} fill="#9ca3af" stroke="#6b7280" strokeWidth={0.3} />
      </>)}
      {!isUno && !isSonic && !isMotor && !isDriver && !isBattery && (<>
        <rect x={-3.2} y={-2.4} width={6.4} height={4.8} rx={0.7} fill="#111827" />
        {[-4.4, -2.2, 0, 2.2, 4.4].map((hx) => <line key={hx} x1={hx} y1={h / 2 - 0.5} x2={hx} y2={h / 2 + 1.7} stroke="#d1d5db" strokeWidth={0.55} />)}
        <circle cx={4.4} cy={-2.6} r={0.85} fill="#ef4444" />
      </>)}
      {defId.startsWith('led') && <circle r={3.2} fill={ledOn ? '#fde047' : '#fecaca'} stroke="#dc2626" strokeWidth={0.8} />}
      <text textAnchor="middle" y={h / 2 + 3.6} fontSize={2.6} fontWeight="bold" fill="#0f172a">{name}</text>
    </g>
  );
}

export default function EngineeringStudio() {
  const [project, setProject] = useState<TechProject | null>(() => readTechProject());
  const [usingDemo, setUsingDemo] = useState(false);
  const [state, setState] = useState<EngState>(readEngState);
  const [view, setView] = useState<'outside' | 'inside'>('outside');
  const [mode, setMode] = useState<'build' | 'run'>('build');
  const [selected, setSelected] = useState<{ kind: 'part' | 'elec'; id: string } | null>(null);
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
  const svgRef = useRef<SVGSVGElement>(null);
  const dragRef = useRef<null | {
    kind: 'part' | 'elec' | 'obstacle' | 'rotate' | 'resize';
    id: string; dx: number; dy: number; cx: number; cy: number;
  }>(null);

  useEffect(() => { localStorage.setItem('steam_engineering_v2', JSON.stringify(state)); }, [state]);

  const electronics = useMemo(() => project?.components ?? [], [project]);
  const mountedComps = electronics.filter((c) => state.mounted.includes(c.id));
  const plan = useMemo(
    () => buildPlan(state.placed, mountedComps.map((c) => ({ name: nameOf(c.defId, c.name), defId: c.defId }))),
    [state.placed, mountedComps],
  );
  const selPart = selected?.kind === 'part' ? state.placed.find((p) => p.uid === selected.id) ?? null : null;
  const printReadings = parseReadings(serial).filter((r) => !/^(distance|speed|motors?)$/i.test(r.label));
  const patch = (fn: (s: EngState) => EngState) => setState((s) => fn(s));

  const elecPos = (id: string, i = 0): Pos => state.mountedPos[id] ?? { x: 58 + (i % 3) * 20, y: 44 + Math.floor(i / 3) * 16, rotation: 0 };

  /* ---------- free-build actions ---------- */
  const addPartAt = (partId: string, x = 75, y = 50) => {
    const def = engPart(partId);
    const p = part(partId, clamp(x, 8, 142), clamp(y, 8, 92), {
      widthCm: def.widthCm, heightCm: def.heightCm,
    });
    patch((s) => ({ ...s, placed: [...s.placed, p] }));
    setSelected({ kind: 'part', id: p.uid });
    setMode('build');
  };
  const updatePart = (u: string, changes: Partial<PlacedEngPart>) =>
    patch((s) => ({ ...s, placed: s.placed.map((p) => (p.uid === u ? { ...p, ...changes } : p)) }));
  const mountAt = (id: string, x: number, y: number) =>
    patch((s) => ({
      ...s,
      mounted: s.mounted.includes(id) ? s.mounted : [...s.mounted, id],
      mountedPos: { ...s.mountedPos, [id]: { x: clamp(x, 8, 142), y: clamp(y, 8, 92), rotation: s.mountedPos[id]?.rotation ?? 0 } },
    }));
  const toggleMount = (id: string, i: number) => {
    if (state.mounted.includes(id)) patch((s) => ({ ...s, mounted: s.mounted.filter((m) => m !== id) }));
    else { const pos = elecPos(id, i); mountAt(id, pos.x, pos.y); setSelected({ kind: 'elec', id }); }
  };
  const loadDemo = () => {
    const demo = demoRobotProject();
    setProject(demo); setUsingDemo(true);
    const placed = robotStarter();
    patch((s) => ({
      ...s, buildType: 'robot', placed,
      mounted: demo.components.map((c) => c.id),
      mountedPos: {
        'eng-uno': { x: 72, y: 50, rotation: 0 },
        'eng-sonic': { x: 90, y: 50, rotation: 0 },
        'eng-l298n': { x: 78, y: 57, rotation: 0 },
        'eng-motor-l': { x: 68, y: 42, rotation: 0 },
        'eng-motor-r': { x: 68, y: 58, rotation: 0 },
        'eng-battery': { x: 82, y: 43, rotation: 0 },
      },
      motorLinks: [
        { motorId: 'eng-motor-l', side: 'left', screws: 4 },
        { motorId: 'eng-motor-r', side: 'right', screws: 4 },
      ],
    }));
    setMode('build'); resetSim();
  };
  const reloadTech = () => { setProject(readTechProject()); setUsingDemo(false); };
  const startBuild = (t: 'robot' | 'house') => {
    patch((s) => ({ ...s, buildType: t, placed: t === 'robot' ? robotStarter() : houseStarter() }));
    setMode('build'); setSelected(null);
  };
  const clearCanvas = () => { patch((s) => ({ ...s, placed: [], mounted: [], mountedPos: {}, motorLinks: [] })); setSelected(null); };

  const linkOf = (motorId: string) => state.motorLinks.find((l) => l.motorId === motorId);
  const connectMotor = (motorId: string, side: 'left' | 'right') =>
    patch((s) => ({ ...s, motorLinks: [...s.motorLinks.filter((l) => l.motorId !== motorId && l.side !== side), { motorId, side, screws: 4 }] }));
  const setLinkScrews = (motorId: string, screws: number) =>
    patch((s) => ({ ...s, motorLinks: s.motorLinks.map((l) => l.motorId === motorId ? { ...l, screws: clamp(screws, 0, 8) } : l) }));
  const disconnectMotor = (motorId: string) =>
    patch((s) => ({ ...s, motorLinks: s.motorLinks.filter((l) => l.motorId !== motorId) }));

  /* Auto-connect each mounted DC motor to the wheel it sits next to. */
  const autoConnectMotors = (): MotorLink[] => {
    const chassis = state.placed.find((p) => engPart(p.partId).kind === 'chassis');
    const centreY = chassis?.y ?? 50;
    const links: MotorLink[] = [];
    for (const m of mountedComps.filter((c) => c.defId === 'dc-motor')) {
      const pos = elecPos(m.id);
      const near = nearestWheelForMotor(pos, state.placed, centreY, 16);
      const manual = linkOf(m.id);
      if (near && !links.some((l) => l.side === near.side)) {
        links.push({ motorId: m.id, side: near.side, screws: manual?.screws ?? 4 });
      } else if (manual) links.push(manual);
    }
    return links;
  };

  const resetSim = () => {
    setRunning(false); setPose({ x: 55, y: 100, heading: 0 });
    setCrashed(false); setSpeed(0); setSerial([]); tickRef.current = 0;
    resetSimulationSession();
  };
  const startRun = () => {
    const links = autoConnectMotors();
    patch((s) => ({ ...s, motorLinks: links }));
    setMode('run'); resetSim(); resetSimulationSession(); setRunning(true);
  };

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
      const left = ratioFor('left'), right = ratioFor('right');
      const anyPowered = motors.some((m) => Math.abs(motorRatioFromState(result.elementStates[m.id])) > 0.05);
      setMotorStatus(Math.abs(left) + Math.abs(right) > 0.05 ? 'Running'
        : anyPowered ? 'Powered — mount motor next to a wheel + screws' : 'Stopped');
      const stepped = stepRobot(current, left, right, 0.1, state.obstacles);
      setPose(stepped.pose); setSpeed(stepped.speedCmS);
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
    a.href = url; a.download = 'steamivora-build-plan.txt'; a.click();
    URL.revokeObjectURL(url);
  };

  /* ---------- pointer dragging on the canvas ---------- */
  const canvasPoint = (e: { clientX: number; clientY: number }) => {
    const rect = svgRef.current?.getBoundingClientRect();
    if (!rect) return { x: 0, y: 0 };
    const W = mode === 'build' ? 150 : ARENA.widthCm, H = mode === 'build' ? 100 : ARENA.heightCm;
    return { x: ((e.clientX - rect.left) / rect.width) * W, y: ((e.clientY - rect.top) / rect.height) * H };
  };
  const onPointerMove = (e: React.PointerEvent) => {
    const d = dragRef.current;
    if (!d) return;
    const p = canvasPoint(e);
    if (d.kind === 'part') updatePart(d.id, { x: clamp(p.x - d.dx, 3, 147), y: clamp(p.y - d.dy, 3, 97) });
    else if (d.kind === 'elec') patch((s) => ({ ...s, mountedPos: { ...s.mountedPos, [d.id]: { ...elecPos(d.id), x: clamp(p.x - d.dx, 4, 146), y: clamp(p.y - d.dy, 4, 96) } } }));
    else if (d.kind === 'obstacle') patch((s) => ({ ...s, obstacles: s.obstacles.map((o) => o.id === d.id ? { ...o, x: clamp(p.x - d.dx, 0, 276), y: clamp(p.y - d.dy, 0, 160) } : o) }));
    else if (d.kind === 'rotate' && selPart) {
      const ang = Math.atan2(p.y - d.cy, p.x - d.cx) * 180 / Math.PI + 90;
      updatePart(d.id, { rotation: Math.round(ang) });
    } else if (d.kind === 'resize' && selPart) {
      const rad = -(selPart.rotation ?? 0) * Math.PI / 180;
      const lx = (p.x - d.cx) * Math.cos(rad) - (p.y - d.cy) * Math.sin(rad);
      const ly = (p.x - d.cx) * Math.sin(rad) + (p.y - d.cy) * Math.cos(rad);
      updatePart(d.id, { widthCm: clamp(Math.round(Math.abs(lx) * 2 * 10) / 10, 2, 160), heightCm: clamp(Math.round(Math.abs(ly) * 2 * 10) / 10, 2, 140) });
    }
  };
  const beginDrag = (e: React.PointerEvent, kind: 'part' | 'elec' | 'obstacle', id: string, cx: number, cy: number) => {
    e.stopPropagation();
    const p = canvasPoint(e);
    dragRef.current = { kind, id, dx: p.x - cx, dy: p.y - cy, cx, cy };
    (e.target as Element).setPointerCapture?.(e.pointerId);
  };

  const btn = 'px-3 py-1.5 rounded-full text-xs font-black transition-colors';
  const card = 'bg-[#0a1730] border border-slate-700/70 rounded-2xl p-3';
  const origin = useMemo(() => {
    const chassis = state.placed.find((p) => engPart(p.partId).kind === 'chassis');
    if (chassis) return { x: chassis.x ?? 75, y: chassis.y ?? 50 };
    if (!state.placed.length) return { x: 75, y: 50 };
    return {
      x: state.placed.reduce((s, p) => s + (p.x ?? 75), 0) / state.placed.length,
      y: state.placed.reduce((s, p) => s + (p.y ?? 50), 0) / state.placed.length,
    };
  }, [state.placed]);

  const renderPart = (p: PlacedEngPart, interactive: boolean) => (
    <g key={p.uid}
      transform={`translate(${p.x ?? 75} ${p.y ?? 50}) rotate(${p.rotation ?? 0})`}
      className={interactive ? 'cursor-move' : undefined}
      onPointerDown={interactive ? (e) => { setSelected({ kind: 'part', id: p.uid }); beginDrag(e, 'part', p.uid, p.x ?? 75, p.y ?? 50); } : undefined}>
      <PartShape p={p} />
      {interactive && selected?.kind === 'part' && selected.id === p.uid && (
        <text textAnchor="middle" y={p.heightCm / 2 + 3.6} fontSize={2.7} fontWeight="bold" fill="#334155">
          {engPart(p.partId).name} · {p.widthCm}×{p.heightCm} cm
        </text>
      )}
    </g>
  );
  const renderElec = (c: (typeof electronics)[number], i: number, interactive: boolean) => {
    const pos = elecPos(c.id, i);
    return (
      <g key={c.id} transform={`translate(${pos.x} ${pos.y}) rotate(${pos.rotation})`}
        className={interactive ? 'cursor-move' : undefined}
        onPointerDown={interactive ? (e) => { setSelected({ kind: 'elec', id: c.id }); beginDrag(e, 'elec', c.id, pos.x, pos.y); } : undefined}>
        <ElecShape defId={c.defId} name={nameOf(c.defId, c.name)} ledOn={ledOn} />
      </g>
    );
  };

  return (
    <div className="min-h-screen bg-[#050f2d] text-slate-100 pb-24">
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
        <span className="block text-xs font-semibold text-slate-400">Drag real parts onto the canvas, cut and rotate them, mount your Technology components, run your robot</span>
      </h2>

      <div className="grid grid-cols-1 xl:grid-cols-[300px_1fr_320px] gap-3 p-3 max-w-[1800px] mx-auto">
        <div className="flex flex-col gap-3">
          <section className={card} aria-label="Real parts library">
            <h3 className="font-black text-sm mb-1">Real Parts Library</h3>
            <p className="text-[11px] text-slate-400 mb-2">Drag a part onto the canvas (or click to add it).</p>
            <div className="grid grid-cols-2 gap-1.5 max-h-[330px] overflow-auto pr-1">
              {ENG_PARTS.map((p) => (
                <button key={p.id} type="button" draggable
                  onDragStart={(e) => e.dataTransfer.setData('text/eng-part', p.id)}
                  onClick={() => addPartAt(p.id)}
                  className="text-left bg-slate-800/70 hover:bg-slate-700/70 border border-slate-700 rounded-xl p-2 cursor-grab">
                  <svg viewBox={`${-Math.max(p.widthCm, 10) * 0.72} ${-Math.max(p.heightCm, 7) * 0.85} ${Math.max(p.widthCm, 10) * 1.44} ${Math.max(p.heightCm, 7) * 1.7}`}
                    className="block w-full h-14 rounded-md mb-1 bg-white" aria-hidden>
                    <PartShape p={{ uid: 'lib-' + p.id, partId: p.id, widthCm: p.widthCm, heightCm: p.heightCm, qty: 1, fastener: 'none', fastenerCount: 0, shape: 'rect' }} />
                  </svg>
                  <span className="block text-[11px] font-bold leading-tight">{p.name}</span>
                  <span className="block text-[10px] text-orange-300">{p.sizeLabel} · ~{p.priceEgp} EGP{p.cuttable ? ' · cuttable' : ''}</span>
                </button>
              ))}
            </div>
            <div className="flex gap-1.5 mt-2">
              <button type="button" onClick={() => startBuild('robot')} className={`${btn} bg-slate-700 flex-1`}>Start robot</button>
              <button type="button" onClick={() => startBuild('house')} className={`${btn} bg-slate-700 flex-1`}>Start house</button>
              <button type="button" onClick={clearCanvas} className={`${btn} bg-red-900/70 text-red-200 flex-1`}>Clear</button>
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
                  {usingDemo ? 'Demo project' : `Project: ${project.title}`} — drag each component into your {state.buildType}.
                  Motors must sit next to a wheel with screws to drive it.
                </p>
                <table className="w-full text-xs">
                  <tbody>
                    {electronics.map((c, i) => {
                      const mounted = state.mounted.includes(c.id);
                      return (
                        <tr key={c.id} className="border-b border-slate-800" draggable
                          onDragStart={(e) => e.dataTransfer.setData('text/eng-elec', c.id)}>
                          <td className="py-1.5 font-semibold cursor-grab">{nameOf(c.defId, c.name)}
                            {mounted && <span className="ml-2 text-[10px] bg-emerald-600/25 text-emerald-300 border border-emerald-600/50 rounded-full px-2 py-0.5">✓ Linked</span>}
                            {c.defId === 'dc-motor' && mounted && (() => {
                              const link = linkOf(c.id);
                              return link ? (
                                <span className="block mt-1 text-[11px] text-slate-300">
                                  Axle → {link.side} wheel · {link.screws} screws
                                  <button type="button" aria-label="Add screw" className="ml-2 bg-slate-700 rounded px-1.5" onClick={() => setLinkScrews(c.id, link.screws + 1)}>+ screw</button>
                                  <button type="button" aria-label="Remove screw" className="ml-1 bg-slate-700 rounded px-1.5" onClick={() => setLinkScrews(c.id, link.screws - 1)}>−</button>
                                  <button type="button" className="ml-1 text-red-300 font-bold" onClick={() => disconnectMotor(c.id)}>Disconnect</button>
                                </span>
                              ) : (
                                <span className="block mt-1 text-[11px] text-slate-400">Drag it next to a wheel, then Run — or
                                  <button type="button" className="bg-orange-500 text-white rounded-full px-2 py-0.5 text-[11px] font-black ml-1" onClick={() => connectMotor(c.id, 'left')}>left wheel</button>
                                  <button type="button" className="bg-orange-500 text-white rounded-full px-2 py-0.5 text-[11px] font-black ml-1" onClick={() => connectMotor(c.id, 'right')}>right wheel</button>
                                </span>
                              );
                            })()}
                          </td>
                          <td className="py-1.5 text-right">
                            <button type="button" aria-pressed={mounted} onClick={() => toggleMount(c.id, i)}
                              className={`${btn} ${mounted ? 'bg-emerald-600 text-white' : 'bg-slate-700 text-slate-200'}`}>
                              {mounted ? 'Mounted ✓' : 'Mount'}
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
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

        <section className={card} aria-label="Build canvas">
          <div className="flex flex-wrap items-center gap-2 mb-2">
            <button type="button" aria-pressed={mode === 'build'} onClick={() => { setMode('build'); setRunning(false); }}
              className={`${btn} ${mode === 'build' ? 'bg-orange-500 text-white' : 'bg-slate-700'}`}>🔨 Build</button>
            <button type="button" onClick={startRun}
              className={`${btn} bg-emerald-600 text-white`}>▶ Run simulation</button>
            {mode === 'run' && (
              <>
                <button type="button" onClick={() => setRunning(!running)} className={`${btn} ${running ? 'bg-red-500 text-white' : 'bg-emerald-600 text-white'}`}>
                  {running ? 'Stop' : 'Resume'}
                </button>
                <button type="button" onClick={resetSim} className={`${btn} bg-slate-700`}>Reset robot</button>
                <button type="button" className={`${btn} bg-slate-700`}
                  onClick={() => patch((s) => ({ ...s, obstacles: [...s.obstacles, { id: uid(), x: 180, y: 30, w: 24, h: 44 }] }))}>
                  Add obstacle
                </button>
              </>
            )}
            <span className="text-xs font-bold text-slate-300">
              {mode === 'build'
                ? 'Drag parts to move · orange handle rotates · corner handle resizes · click empty space to deselect'
                : <>Ultrasonic: <span className="text-orange-300">{distance.toFixed(0)} cm</span> · Speed: {speed} cm/s
                  {crashed && <span className="text-red-400"> · CRASHED into obstacle!</span>}</>}
            </span>
          </div>

          <svg ref={svgRef} viewBox={mode === 'build' ? '0 0 150 100' : `0 0 ${ARENA.widthCm} ${ARENA.heightCm}`}
            className="w-full rounded-xl bg-white touch-none select-none"
            role="img" aria-label={mode === 'build' ? 'Free build canvas' : 'Robot arena'}
            onPointerMove={onPointerMove}
            onPointerUp={() => { dragRef.current = null; }}
            onPointerDown={() => setSelected(null)}
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              const p = canvasPoint(e);
              const partId = e.dataTransfer.getData('text/eng-part');
              const elecId = e.dataTransfer.getData('text/eng-elec');
              if (partId) addPartAt(partId, p.x, p.y);
              else if (elecId) { mountAt(elecId, p.x, p.y); setSelected({ kind: 'elec', id: elecId }); setMode('build'); }
            }}>
            {Array.from({ length: 16 }, (_, i) => (
              <line key={'v' + i} x1={i * 10} y1={0} x2={i * 10} y2={mode === 'build' ? 100 : ARENA.heightCm} stroke="#e2e8f0" strokeWidth={0.25} />
            ))}
            {Array.from({ length: 11 }, (_, i) => (
              <line key={'h' + i} x1={0} y1={i * 10} x2={mode === 'build' ? 150 : ARENA.widthCm} y2={i * 10} stroke="#e2e8f0" strokeWidth={0.25} />
            ))}

            {mode === 'build' ? (
              <>
                {/* house outside: electronics hidden behind the sheets */}
                {state.buildType === 'house' && view === 'outside' && mountedComps.map((c, i) => renderElec(c, i, false))}
                <g opacity={state.buildType === 'house' && view === 'inside' ? 0.45 : 1}>
                  {state.placed.map((p) => renderPart(p, true))}
                </g>
                {!(state.buildType === 'house' && view === 'outside') && mountedComps.map((c, i) => renderElec(c, i, true))}
                {state.placed.length === 0 && (
                  <text x={75} y={50} textAnchor="middle" fontSize={4.5} fill="#94a3b8">
                    Drag parts here to start building
                  </text>
                )}
                {/* selection handles */}
                {selPart && (
                  <g transform={`translate(${selPart.x ?? 75} ${selPart.y ?? 50}) rotate(${selPart.rotation ?? 0})`}>
                    <rect x={-selPart.widthCm / 2 - 2} y={-selPart.heightCm / 2 - 2}
                      width={selPart.widthCm + 4} height={selPart.heightCm + 4}
                      fill="none" stroke="#f97316" strokeWidth={0.9} strokeDasharray="3 2" pointerEvents="none" />
                    <line x1={0} y1={-selPart.heightCm / 2 - 2} x2={0} y2={-selPart.heightCm / 2 - 7} stroke="#f97316" strokeWidth={0.8} pointerEvents="none" />
                    <circle cx={0} cy={-selPart.heightCm / 2 - 9} r={2.6} fill="#f97316" stroke="#fff" strokeWidth={0.8}
                      className="cursor-grab" aria-label="Rotate handle"
                      onPointerDown={(e) => { e.stopPropagation(); dragRef.current = { kind: 'rotate', id: selPart.uid, dx: 0, dy: 0, cx: selPart.x ?? 75, cy: selPart.y ?? 50 }; }} />
                    <text x={0} y={-selPart.heightCm / 2 - 8} textAnchor="middle" fontSize={3.2} fill="#fff" pointerEvents="none">⟳</text>
                    <rect x={selPart.widthCm / 2 - 1.4} y={selPart.heightCm / 2 - 1.4} width={4.6} height={4.6} rx={1}
                      fill="#fff" stroke="#f97316" strokeWidth={1} className="cursor-nwse-resize" aria-label="Resize handle"
                      onPointerDown={(e) => { e.stopPropagation(); dragRef.current = { kind: 'resize', id: selPart.uid, dx: 0, dy: 0, cx: selPart.x ?? 75, cy: selPart.y ?? 50 }; }} />
                  </g>
                )}
              </>
            ) : (
              <>
                {state.obstacles.map((o) => (
                  <g key={o.id} className="cursor-move"
                    onPointerDown={(e) => beginDrag(e, 'obstacle', o.id, o.x, o.y)}>
                    <rect x={o.x + 2.5} y={o.y + 2.5} width={o.w} height={o.h} rx={1.5} fill="#000" opacity={0.18} />
                    <rect x={o.x} y={o.y} width={o.w} height={o.h} rx={1.5} fill="#c98a4b" stroke="#8a5a2b" strokeWidth={0.8} />
                    <line x1={o.x} y1={o.y + o.h / 2} x2={o.x + o.w} y2={o.y + o.h / 2} stroke="#a06a35" strokeWidth={0.7} />
                    <line x1={o.x + o.w / 2} y1={o.y} x2={o.x + o.w / 2} y2={o.y + o.h} stroke="#a06a35" strokeWidth={0.7} />
                    <text x={o.x + o.w / 2} y={o.y - 2} textAnchor="middle" fontSize={4.4} fontWeight="bold" fill="#92400e">Obstacle</text>
                  </g>
                ))}
                <line x1={pose.x + Math.cos(pose.heading) * 14} y1={pose.y + Math.sin(pose.heading) * 14}
                  x2={pose.x + Math.cos(pose.heading) * (14 + Math.min(distance, 130))}
                  y2={pose.y + Math.sin(pose.heading) * (14 + Math.min(distance, 130))}
                  stroke="#f97316" strokeWidth={1.2} strokeDasharray="3 2" opacity={0.85} />
                {/* the student's own build, driving */}
                <ellipse cx={pose.x + 2} cy={pose.y + 4} rx={24} ry={17} fill="#000" opacity={0.14} />
                <g transform={`translate(${pose.x} ${pose.y}) rotate(${(pose.heading * 180) / Math.PI}) scale(2.2)`}>
                  <g transform={`translate(${-origin.x} ${-origin.y})`}>
                    {state.placed.map((p) => renderPart(p, false))}
                    {mountedComps.map((c, i) => renderElec(c, i, false))}
                  </g>
                </g>
                <g>
                  <rect x={pose.x + Math.cos(pose.heading) * 40 - 12} y={pose.y + Math.sin(pose.heading) * 40 - 16} width={24} height={10} rx={3} fill="#fff" stroke="#e2e8f0" />
                  <circle cx={pose.x + Math.cos(pose.heading) * 40 - 8} cy={pose.y + Math.sin(pose.heading) * 40 - 11} r={1.5} fill="#f97316" />
                  <text x={pose.x + Math.cos(pose.heading) * 40 + 2.5} y={pose.y + Math.sin(pose.heading) * 40 - 7.6} textAnchor="middle" fontSize={5.6} fontWeight="bold" fill="#0f172a">{distance.toFixed(0)} cm</text>
                </g>
              </>
            )}
          </svg>

          {/* selected part toolbar */}
          {mode === 'build' && selPart && (
            <div className="mt-2 bg-slate-800/70 border border-orange-500/50 rounded-xl p-3 text-xs">
              <div className="flex flex-wrap items-center gap-1.5 mb-2">
                <b className="mr-1">{engPart(selPart.partId).name}</b>
                <button type="button" className={`${btn} bg-slate-700`} onClick={() => updatePart(selPart.uid, { rotation: ((selPart.rotation ?? 0) - 15 + 360) % 360 })}>⟲ Rotate</button>
                <button type="button" className={`${btn} bg-slate-700`} onClick={() => updatePart(selPart.uid, { rotation: ((selPart.rotation ?? 0) + 15) % 360 })}>⟳ Rotate</button>
                <button type="button" className={`${btn} bg-slate-700`} onClick={() => updatePart(selPart.uid, { rotation: ((selPart.rotation ?? 0) + 90) % 360 })}>90°</button>
                {engPart(selPart.partId).cuttable && (
                  <>
                    <button type="button" className={`${btn} bg-orange-500 text-white`}
                      onClick={() => {
                        const [a, b] = cutInHalf(selPart);
                        patch((s) => ({ ...s, placed: s.placed.flatMap((p) => p.uid === selPart.uid ? [a, { ...b, uid: uid() }] : [p]) }));
                      }}>✂ Cut in half</button>
                    {(['rect', 'triangle', 'circle', 'arch'] as const).map((sh) => (
                      <button key={sh} type="button" aria-pressed={selPart.shape === sh}
                        className={`${btn} ${selPart.shape === sh ? 'bg-orange-500 text-white' : 'bg-slate-700'}`}
                        onClick={() => updatePart(selPart.uid, { shape: sh })}>{sh}</button>
                    ))}
                  </>
                )}
                <button type="button" className={`${btn} bg-slate-700`}
                  onClick={() => {
                    const copy = { ...selPart, uid: uid(), x: clamp((selPart.x ?? 75) + 8, 6, 144), y: clamp((selPart.y ?? 50) + 6, 6, 94) };
                    patch((s) => ({ ...s, placed: [...s.placed, copy] }));
                    setSelected({ kind: 'part', id: copy.uid });
                  }}>Duplicate</button>
                <button type="button" className={`${btn} bg-red-900/70 text-red-200`}
                  onClick={() => { patch((s) => ({ ...s, placed: s.placed.filter((p) => p.uid !== selPart.uid) })); setSelected(null); }}>
                  Delete
                </button>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                <label>Width (cm)
                  <input type="number" min={2} max={160} value={selPart.widthCm} className="w-full bg-slate-900 rounded px-2 py-1 mt-0.5"
                    onChange={(e) => updatePart(selPart.uid, { widthCm: clamp(Number(e.target.value) || 2, 2, 160) })} />
                </label>
                <label>Height (cm)
                  <input type="number" min={2} max={140} value={selPart.heightCm} className="w-full bg-slate-900 rounded px-2 py-1 mt-0.5"
                    onChange={(e) => updatePart(selPart.uid, { heightCm: clamp(Number(e.target.value) || 2, 2, 140) })} />
                </label>
                <label>Rotation (°)
                  <input type="number" min={0} max={359} value={Math.round(selPart.rotation ?? 0)} className="w-full bg-slate-900 rounded px-2 py-1 mt-0.5"
                    onChange={(e) => updatePart(selPart.uid, { rotation: clamp(Number(e.target.value) || 0, 0, 359) })} />
                </label>
                <label>Fastened with
                  <select value={selPart.fastener} className="w-full bg-slate-900 rounded px-2 py-1 mt-0.5"
                    onChange={(e) => updatePart(selPart.uid, { fastener: e.target.value as PlacedEngPart['fastener'], fastenerCount: selPart.fastenerCount || 4 })}>
                    <option value="none">Nothing</option>
                    <option value="screws">Screws M3</option>
                    <option value="joint">Joints</option>
                    <option value="hinge">Hinges</option>
                    <option value="glue">Hot glue</option>
                  </select>
                </label>
                {selPart.fastener !== 'none' && (
                  <label>How many {selPart.fastener}?
                    <input type="number" min={0} max={100} value={selPart.fastenerCount} className="w-full bg-slate-900 rounded px-2 py-1 mt-0.5"
                      onChange={(e) => updatePart(selPart.uid, { fastenerCount: clamp(Number(e.target.value) || 0, 0, 100) })} />
                  </label>
                )}
              </div>
            </div>
          )}
          {mode === 'build' && selected?.kind === 'elec' && (
            <div className="mt-2 bg-slate-800/70 border border-orange-500/50 rounded-xl p-3 text-xs flex flex-wrap items-center gap-1.5">
              <b className="mr-1">{nameOf(electronics.find((c) => c.id === selected.id)?.defId ?? '', electronics.find((c) => c.id === selected.id)?.name)}</b>
              <button type="button" className={`${btn} bg-slate-700`}
                onClick={() => patch((s) => ({ ...s, mountedPos: { ...s.mountedPos, [selected.id]: { ...elecPos(selected.id), rotation: (elecPos(selected.id).rotation + 15) % 360 } } }))}>⟳ Rotate</button>
              <button type="button" className={`${btn} bg-red-900/70 text-red-200`}
                onClick={() => { patch((s) => ({ ...s, mounted: s.mounted.filter((m) => m !== selected.id) })); setSelected(null); }}>
                Unmount
              </button>
              <span className="text-slate-400">Drag it anywhere inside your {state.buildType}.</span>
            </div>
          )}

          {/* bottom readings bar */}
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

        <section className={card} aria-label="Build Plan">
          <h3 className="font-black text-sm">Build Plan</h3>
          <p className="text-[11px] text-slate-400 mb-2">Everything on your canvas, with cut sizes — build it in real life exactly like this.</p>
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
