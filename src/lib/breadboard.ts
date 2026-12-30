/**
 * Real solderless breadboard geometry + internal ties, shared by the
 * catalog (every hole is a real pin), the SVG art (holes drawn exactly
 * where the pins are), the physics engine, Auto-Code and diagnostics.
 *
 * Half board (MB-102 style, 400 tie points): 30 columns.
 * Full board (830 tie points): 63 columns, power rails split in the
 * middle like the real board (left/right rail halves are NOT connected
 * until you jumper them).
 *
 * Terminal strips: rows a–e share a vertical tie per column, rows f–j
 * share another, and the centre channel separates the two halves.
 * Each power-rail strip (+ / −, top and bottom) is its own net; top and
 * bottom rails are NOT internally connected, exactly like the real part.
 */

export interface BreadboardSpec {
  defId: 'breadboard-half' | 'breadboard-full';
  columns: number;
  width: number;
  height: number;
  /** x of column 1 centre; column pitch in px */
  firstColX: number;
  pitchX: number;
  /** extra x shift for rail holes right of the centre split (full only) */
  railSplitShift: number;
  /** rail holes per strip: 25 on half (400 tie), 50 on full (830 tie) */
  railHoles: number;
  /** last rail hole of the left segment (full only; = railHoles on half) */
  railSplitAfter: number;
  rows: Record<string, number>; // letter -> y
  railY: { topPos: number; topNeg: number; botNeg: number; botPos: number };
}

const ROWS: Record<string, number> = {
  a: 56, b: 67, c: 78, d: 89, e: 100,
  f: 118, g: 129, h: 140, i: 151, j: 162,
};
const RAIL_Y = { topPos: 20, topNeg: 33, botNeg: 178, botPos: 191 };
const HEIGHT = 208;
const FIRST_X = 36;
const PITCH_X = 9;

function spec(defId: BreadboardSpec['defId'], columns: number, railHoles: number, railSplitAfter: number): BreadboardSpec {
  const railSplitShift = railSplitAfter < railHoles ? 12 : 0;
  return {
    defId,
    columns,
    width: FIRST_X * 2 + (columns - 1) * PITCH_X + railSplitShift,
    height: HEIGHT,
    firstColX: FIRST_X,
    pitchX: PITCH_X,
    railSplitShift,
    railHoles,
    railSplitAfter,
    rows: ROWS,
    railY: RAIL_Y,
  };
}

export const BREADBOARD_SPECS: Record<string, BreadboardSpec> = {
  'breadboard-half': spec('breadboard-half', 30, 25, 25),
  'breadboard-full': spec('breadboard-full', 63, 50, 25),
};

export const isBreadboard = (defId: string) => defId in BREADBOARD_SPECS;

export const colX = (s: BreadboardSpec, col: number) => s.firstColX + (col - 1) * s.pitchX;
/** Rail holes are spread evenly along the strip (25 per strip on a half
 *  board, 25+25 split on a full board — the real 400/830 tie counts). */
export const railColX = (s: BreadboardSpec, hole: number) => {
  const span = (s.columns - 1) * s.pitchX;
  const segHoles = s.railSplitShift ? s.railSplitAfter : s.railHoles;
  if (hole <= s.railSplitAfter) {
    const segSpan = s.railSplitShift ? span / 2 - 14 : span;
    return s.firstColX + ((hole - 1) / Math.max(1, segHoles - 1)) * segSpan;
  }
  const segSpan = span / 2 - 14;
  return s.firstColX + span / 2 + 14 + s.railSplitShift
    + ((hole - s.railSplitAfter - 1) / Math.max(1, s.railHoles - s.railSplitAfter - 1)) * segSpan;
};

export interface BreadboardHole {
  id: string;
  name: string;
  label: string;
  type: 'power' | 'gnd' | 'signal';
  x: number;
  y: number;
  description: string;
}

/** Every usable hole on the board, as catalog pins. */
export function breadboardHoles(defId: string): BreadboardHole[] {
  const s = BREADBOARD_SPECS[defId];
  if (!s) return [];
  const holes: BreadboardHole[] = [];
  const rails: Array<[string, string, 'power' | 'gnd', number, string]> = [
    ['rail-top-pos', 'Top + rail', 'power', s.railY.topPos, '+'],
    ['rail-top-neg', 'Top − rail', 'gnd', s.railY.topNeg, '−'],
    ['rail-bot-neg', 'Bottom − rail', 'gnd', s.railY.botNeg, '−'],
    ['rail-bot-pos', 'Bottom + rail', 'power', s.railY.botPos, '+'],
  ];
  for (const [prefix, name, type, y, sign] of rails) {
    for (let col = 1; col <= s.railHoles; col++) {
      holes.push({
        id: `${prefix}-${col}`,
        name: `${name} hole ${col}`,
        label: `${sign}${col}`,
        type,
        x: railColX(s, col),
        y,
        description: `${name}, hole ${col} (whole ${sign} strip is one net${s.railSplitShift ? ', split in the middle' : ''})`,
      });
    }
  }
  for (const [letter, y] of Object.entries(s.rows)) {
    for (let col = 1; col <= s.columns; col++) {
      holes.push({
        id: `${letter}${col}`,
        name: `Hole ${letter}${col}`,
        label: `${letter}${col}`,
        type: 'signal',
        x: colX(s, col),
        y,
        description: `Terminal hole ${letter}${col} (tied to ${letter <= 'e' ? 'a–e' : 'f–j'} of column ${col})`,
      });
    }
  }
  return holes;
}

/**
 * Groups of pin ids tied together inside the board (one group = one net).
 * Includes the legacy pre-hole pin ids (rail-top-pos, row-a, …) so old
 * saved projects keep working: legacy rail ids bridge top↔bottom exactly
 * as the old model did, but new holes follow the real board.
 */
export function breadboardTieGroups(defId: string): string[][] {
  const s = BREADBOARD_SPECS[defId];
  if (!s) return [];
  const groups: string[][] = [];
  for (let col = 1; col <= s.columns; col++) {
    groups.push(['a', 'b', 'c', 'd', 'e'].map((l) => `${l}${col}`));
    groups.push(['f', 'g', 'h', 'i', 'j'].map((l) => `${l}${col}`));
  }
  for (const prefix of ['rail-top-pos', 'rail-top-neg', 'rail-bot-neg', 'rail-bot-pos']) {
    if (s.railSplitShift) {
      groups.push(Array.from({ length: s.railSplitAfter }, (_, i) => `${prefix}-${i + 1}`));
      groups.push(Array.from({ length: s.railHoles - s.railSplitAfter }, (_, i) => `${prefix}-${s.railSplitAfter + i + 1}`));
    } else {
      groups.push(Array.from({ length: s.railHoles }, (_, i) => `${prefix}-${i + 1}`));
    }
  }
  // Legacy aliases (old projects wired to the 6 abstract pins).
  // Kept as their own nets (not tied to the new holes) so the real-board
  // behaviour of the holes themselves is never bridged by the old model.
  groups.push(['rail-top-pos', 'rail-bot-pos']);
  groups.push(['rail-top-neg', 'rail-bot-neg']);
  groups.push(['row-a']);
  groups.push(['row-e']);
  return groups;
}

/** Pairwise ties for adjacency-graph consumers (Auto-Code, diagnostics). */
export function breadboardTiePairs(defId: string): [string, string][] {
  const pairs: [string, string][] = [];
  for (const group of breadboardTieGroups(defId)) {
    for (let i = 1; i < group.length; i++) pairs.push([group[0], group[i]]);
  }
  return pairs;
}
