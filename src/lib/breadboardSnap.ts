/**
 * Leg-to-hole breadboard insertion, like the real board: two-leg parts
 * (LED, resistor, buzzer, speaker, flex, push button) have leg spacing
 * that is an exact multiple of the hole pitch (9px columns, 11px rows),
 * so dropping the part over the board lands every leg in a hole at once.
 * A leg sitting in a hole is electrically tied to that hole's net — no
 * wire needed. The canvas uses snapOffset() while dragging; the physics
 * engine uses legHoleConnections() to union leg <-> hole.
 */
import { BREADBOARD_SPECS, breadboardHoles, isBreadboard } from './breadboard.ts';
import { transformLocalPoint } from './componentTransform.ts';

export interface LegDef {
  width: number;
  height: number;
  pins: Array<{ id: string; x: number; y: number }>;
}

/** Local leg coordinates — must match componentCatalog pin positions. */
export const LEG_DEFS: Record<string, LegDef> = {
  'led-5mm': { width: 80, height: 90, pins: [
    { id: 'anode', x: 26.5, y: 80 }, { id: 'cathode', x: 53.5, y: 69 }] },
  'resistor-220': { width: 100, height: 45, pins: [
    { id: 'pin-a', x: 9.5, y: 22 }, { id: 'pin-b', x: 90.5, y: 22 }] },
  'resistor-10k': { width: 100, height: 45, pins: [
    { id: 'pin-a', x: 9.5, y: 22 }, { id: 'pin-b', x: 90.5, y: 22 }] },
  'piezo-buzzer': { width: 80, height: 80, pins: [
    { id: 'pos', x: 26.5, y: 68 }, { id: 'gnd', x: 53.5, y: 68 }] },
  'speaker': { width: 90, height: 100, pins: [
    { id: 'pos', x: 31.5, y: 90 }, { id: 'neg', x: 58.5, y: 90 }] },
  'flex-sensor': { width: 150, height: 142, pins: [
    { id: 'pin-a', x: 12.5, y: 128 }, { id: 'pin-b', x: 39.5, y: 128 }] },
  'push-button': { width: 80, height: 80, pins: [
    { id: 'pin-1a', x: 17.5, y: 23.5 }, { id: 'pin-1b', x: 62.5, y: 23.5 },
    { id: 'pin-2a', x: 17.5, y: 56.5 }, { id: 'pin-2b', x: 62.5, y: 56.5 }] },
};

export interface SnapComp {
  id: string;
  defId: string;
  x: number;
  y: number;
  rotation?: number;
  mirrorX?: boolean;
  mirrorY?: boolean;
}

/** Absolute canvas position of every leg of a component. */
export function legPositions(comp: SnapComp): Array<{ pinId: string; x: number; y: number }> {
  const def = LEG_DEFS[comp.defId];
  if (!def) return [];
  return def.pins.map((p) => {
    const local = transformLocalPoint(p.x, p.y, def.width, def.height, comp);
    return { pinId: p.id, x: comp.x + local.x, y: comp.y + local.y };
  });
}

const holeCache = new Map<string, Array<{ id: string; x: number; y: number }>>();
function holesOf(defId: string) {
  let h = holeCache.get(defId);
  if (!h) { h = breadboardHoles(defId); holeCache.set(defId, h); }
  return h;
}

/** A leg counts as inserted when it sits within half a pitch of a hole. */
export const INSERT_RADIUS = 4.6;

export interface LegHoleConnection {
  compId: string;
  pinId: string;
  boardId: string;
  holeId: string;
}

/** Every leg currently inserted into a breadboard hole. */
export function legHoleConnections(components: SnapComp[]): LegHoleConnection[] {
  const boards = components.filter((c) => isBreadboard(c.defId));
  if (!boards.length) return [];
  const out: LegHoleConnection[] = [];
  for (const comp of components) {
    if (!LEG_DEFS[comp.defId]) continue;
    for (const leg of legPositions(comp)) {
      let best: LegHoleConnection | null = null;
      let bestDist = INSERT_RADIUS;
      for (const board of boards) {
        // Board itself may be rotated/mirrored: holes move with it.
        const spec = BREADBOARD_SPECS[board.defId];
        for (const hole of holesOf(board.defId)) {
          const local = transformLocalPoint(hole.x, hole.y, spec.width, spec.height, board);
          const hx = board.x + local.x;
          const hy = board.y + local.y;
          const d = Math.hypot(leg.x - hx, leg.y - hy);
          if (d <= bestDist) {
            bestDist = d;
            best = { compId: comp.id, pinId: leg.pinId, boardId: board.id, holeId: hole.id };
          }
        }
      }
      if (best) out.push(best);
    }
  }
  return out;
}

/**
 * While dragging a legged part near a board, the offset that snaps its
 * legs exactly into the nearest holes (null when too far to snap).
 * Because leg spacing is a pitch multiple, aligning one leg aligns all.
 */
export function snapOffset(comp: SnapComp, components: SnapComp[], maxDist = 8): { dx: number; dy: number } | null {
  if (!LEG_DEFS[comp.defId]) return null;
  const boards = components.filter((c) => isBreadboard(c.defId) && c.id !== comp.id);
  if (!boards.length) return null;
  let best: { dx: number; dy: number } | null = null;
  let bestDist = maxDist;
  for (const leg of legPositions(comp)) {
    for (const board of boards) {
      const spec = BREADBOARD_SPECS[board.defId];
      for (const hole of holesOf(board.defId)) {
        const local = transformLocalPoint(hole.x, hole.y, spec.width, spec.height, board);
        const dx = board.x + local.x - leg.x;
        const dy = board.y + local.y - leg.y;
        const d = Math.hypot(dx, dy);
        if (d <= bestDist) { bestDist = d; best = { dx, dy }; }
      }
    }
  }
  return best;
}
