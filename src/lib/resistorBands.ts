/**
 * Resistor colour-band maths shared by the SVG artwork and tests.
 * 4-band code: digit, digit, multiplier, gold tolerance (±5%).
 */
export const BAND_COLORS = [
  '#161616', // 0 black
  '#7c4a21', // 1 brown
  '#d93a2b', // 2 red
  '#f97316', // 3 orange
  '#eab308', // 4 yellow
  '#22c55e', // 5 green
  '#2563eb', // 6 blue
  '#7c3aed', // 7 violet
  '#6b7280', // 8 grey
  '#f8fafc', // 9 white
];
export const BAND_NAMES = ['black', 'brown', 'red', 'orange', 'yellow', 'green', 'blue', 'violet', 'grey', 'white'];

export interface ResistorBands {
  digits: [number, number];
  multiplierPower: number; // -1 = gold x0.1, -2 = silver x0.01
  colors: [string, string, string, string];
  names: [string, string, string, string];
  nominalOhms: number;
}

export function resistorBands(ohms: number): ResistorBands {
  const value = Math.max(0.1, Number.isFinite(ohms) ? ohms : 220);
  let power = Math.floor(Math.log10(value)) - 1;
  let mantissa = Math.round(value / Math.pow(10, power));
  if (mantissa >= 100) { mantissa = Math.round(mantissa / 10); power += 1; }
  if (mantissa < 10) { mantissa *= 10; power -= 1; }
  const d1 = Math.floor(mantissa / 10);
  const d2 = mantissa % 10;
  const multColor = power === -1 ? '#d9a441' : power === -2 ? '#c0c8d0' : BAND_COLORS[Math.min(9, Math.max(0, power))];
  const multName = power === -1 ? 'gold' : power === -2 ? 'silver' : BAND_NAMES[Math.min(9, Math.max(0, power))];
  return {
    digits: [d1, d2],
    multiplierPower: power,
    colors: [BAND_COLORS[d1], BAND_COLORS[d2], multColor, '#d9a441'],
    names: [BAND_NAMES[d1], BAND_NAMES[d2], multName, 'gold'],
    nominalOhms: mantissa * Math.pow(10, power),
  };
}

export function formatResistance(ohms: number): string {
  if (ohms >= 1_000_000) return `${trimNum(ohms / 1_000_000)}MΩ`;
  if (ohms >= 1000) return `${trimNum(ohms / 1000)}kΩ`;
  return `${trimNum(ohms)}Ω`;
}
function trimNum(n: number): string {
  return String(Math.round(n * 100) / 100);
}

/** Ohms from component properties: numeric value + unit wins over legacy string. */
export function resistanceOhmsFromProps(p: Record<string, any>, fallback = 220): number {
  const v = Number(p?.resistanceValue);
  if (Number.isFinite(v) && v > 0) {
    const unit = String(p.resistanceUnit || 'Ω');
    return v * (unit.startsWith('M') ? 1_000_000 : unit.startsWith('k') ? 1000 : 1);
  }
  const m = String(p?.resistance || '').match(/([\d.]+)\s*([kKM])?/);
  if (m) {
    const base = parseFloat(m[1]);
    if (Number.isFinite(base)) return base * (m[2] === 'M' ? 1_000_000 : m[2] ? 1000 : 1);
  }
  return fallback;
}
