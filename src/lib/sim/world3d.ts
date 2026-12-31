// 3D world builder logic — every 2D catalog component as a real 3D solid
// (length × width × height) in the SAME colours/shapes as the 2D artwork,
// placeable on the ground, on a table top, on house walls, or into the
// car chassis slots (DC motor mounts, front sensor bar, deck).
// Pure data + geometry so placement rules are unit-testable without canvas.

export type DetailKind =
  | 'board' | 'eyes' | 'dome' | 'knob' | 'led' | 'servo' | 'motor' | 'buzzer'
  | 'lcd' | 'relay' | 'resistor' | 'button' | 'breadboard' | 'battery'
  | 'solar' | 'keypad' | 'rfid' | 'flex' | 'speaker' | 'pump' | 'avometer'
  | 'probe' | 'joystick' | 'switch' | 'water' | 'colour' | 'oximeter' | 'generic';

export interface Component3DSpec {
  /** metres: length (x), width (y), height (z, thickness standing on a surface) */
  l: number; w: number; h: number;
  /** main body colour — same as the 2D artwork / real market part */
  body: string;
  /** accent/detail colour from the 2D artwork */
  accent: string;
  detail: DetailKind;
  /** short label printed on the top face */
  label: string;
}

// Colours taken from ComponentSvgRenderer (the 2D artwork): teal Uno PCB,
// blue relay can, green PIR board + white dome, translucent-blue SG90,
// red L298N, yellow flex strip, white breadboard with red/blue rails, …
export const COMPONENT_3D: Record<string, Component3DSpec> = {
  'arduino-uno':        { l: 0.150, w: 0.105, h: 0.022, body: '#008b91', accent: '#101d29', detail: 'board', label: 'UNO' },
  'esp32-devkit':       { l: 0.100, w: 0.055, h: 0.018, body: '#22384c', accent: '#c3cedb', detail: 'board', label: 'ESP32' },
  'hc-sr04':            { l: 0.095, w: 0.045, h: 0.030, body: '#22639e', accent: '#c3cedb', detail: 'eyes', label: 'HC-SR04' },
  'ldr-module':         { l: 0.055, w: 0.040, h: 0.020, body: '#144a75', accent: '#b4552d', detail: 'board', label: 'LDR' },
  'ds18b20-probe':      { l: 0.110, w: 0.022, h: 0.022, body: '#c3cedb', accent: '#d93a2b', detail: 'probe', label: 'DS18B20' },
  'dht11-sensor':       { l: 0.045, w: 0.035, h: 0.055, body: '#1d5a8a', accent: '#7fb2d9', detail: 'board', label: 'DHT11' },
  'pir-sensor':         { l: 0.065, w: 0.050, h: 0.045, body: '#1e7f3c', accent: '#eef3f7', detail: 'dome', label: 'PIR' },
  'potentiometer':      { l: 0.050, w: 0.050, h: 0.045, body: '#1d4e79', accent: '#0a141f', detail: 'knob', label: 'POT' },
  'joystick-module':    { l: 0.075, w: 0.075, h: 0.060, body: '#2a3138', accent: '#d93a2b', detail: 'joystick', label: 'JOY' },
  'water-level-sensor': { l: 0.045, w: 0.020, h: 0.110, body: '#123c63', accent: '#d9a441', detail: 'water', label: 'WATER' },
  'color-sensor-tcs3200': { l: 0.070, w: 0.060, h: 0.022, body: '#14532d', accent: '#fef9c3', detail: 'colour', label: 'TCS3200' },
  'rfid-rc522':         { l: 0.090, w: 0.065, h: 0.018, body: '#123c63', accent: '#93c5fd', detail: 'rfid', label: 'RC522' },
  'flex-sensor':        { l: 0.130, w: 0.028, h: 0.010, body: '#f5b301', accent: '#92400e', detail: 'flex', label: 'FLEX' },
  'keypad-4x4':         { l: 0.085, w: 0.110, h: 0.014, body: '#1e293b', accent: '#f1f5f9', detail: 'keypad', label: '4×4' },
  'ir-obstacle-sensor': { l: 0.075, w: 0.040, h: 0.032, body: '#123c63', accent: '#f97316', detail: 'eyes', label: 'IR' },
  'flame-sensor':       { l: 0.075, w: 0.040, h: 0.035, body: '#123c63', accent: '#ef4444', detail: 'eyes', label: 'FLAME' },
  'mq-gas-sensor':      { l: 0.075, w: 0.045, h: 0.045, body: '#123c63', accent: '#c3cedb', detail: 'board', label: 'MQ GAS' },
  'sound-sensor-ky038': { l: 0.070, w: 0.040, h: 0.035, body: '#172554', accent: '#c3cedb', detail: 'board', label: 'KY-038' },
  'max30102-oximeter':  { l: 0.060, w: 0.045, h: 0.018, body: '#1e1b4b', accent: '#ef4444', detail: 'oximeter', label: 'MAX30102' },
  'gy87-imu':           { l: 0.090, w: 0.060, h: 0.020, body: '#123c63', accent: '#f59e0b', detail: 'board', label: 'GY-87' },
  'nrf24l01':           { l: 0.070, w: 0.035, h: 0.016, body: '#14532d', accent: '#111827', detail: 'board', label: 'nRF24' },
  'hc05-bluetooth':     { l: 0.075, w: 0.045, h: 0.016, body: '#123c63', accent: '#38bdf8', detail: 'board', label: 'HC-05' },
  'led-5mm':            { l: 0.030, w: 0.030, h: 0.055, body: '#ef4444', accent: '#ffffff', detail: 'led', label: 'LED' },
  'rgb-led':            { l: 0.035, w: 0.035, h: 0.055, body: '#e2e8f0', accent: '#dc2626', detail: 'led', label: 'RGB' },
  'sg90-servo':         { l: 0.065, w: 0.040, h: 0.055, body: '#2f83c4', accent: '#f1f5f9', detail: 'servo', label: 'SG90' },
  'dc-motor':           { l: 0.085, w: 0.050, h: 0.050, body: '#facc15', accent: '#33506b', detail: 'motor', label: 'DC' },
  'piezo-buzzer':       { l: 0.045, w: 0.045, h: 0.030, body: '#101d29', accent: '#c2410c', detail: 'buzzer', label: 'BUZZ' },
  'lcd-1602-i2c':       { l: 0.130, w: 0.055, h: 0.030, body: '#1e7f3c', accent: '#2f74b5', detail: 'lcd', label: 'LCD 16×2' },
  'relay-module':       { l: 0.075, w: 0.045, h: 0.040, body: '#22639e', accent: '#1d4e79', detail: 'relay', label: 'RELAY' },
  'l298n-driver':       { l: 0.110, w: 0.085, h: 0.035, body: '#b91c1c', accent: '#111827', detail: 'board', label: 'L298N' },
  'dfplayer-mini':      { l: 0.060, w: 0.045, h: 0.016, body: '#111827', accent: '#86efac', detail: 'board', label: 'DFPlayer' },
  'speaker':            { l: 0.065, w: 0.065, h: 0.035, body: '#1f2937', accent: '#c2410c', detail: 'speaker', label: 'SPK' },
  'water-pump':         { l: 0.085, w: 0.055, h: 0.060, body: '#0369a1', accent: '#38bdf8', detail: 'pump', label: 'PUMP' },
  'resistor':           { l: 0.075, w: 0.024, h: 0.024, body: '#dcb57e', accent: '#d93a2b', detail: 'resistor', label: 'Resistor' },
  'resistor-220':       { l: 0.075, w: 0.024, h: 0.024, body: '#dcb57e', accent: '#d93a2b', detail: 'resistor', label: '220Ω' },
  'resistor-10k':       { l: 0.075, w: 0.024, h: 0.024, body: '#dcb57e', accent: '#92400e', detail: 'resistor', label: '10kΩ' },
  'push-button':        { l: 0.045, w: 0.045, h: 0.028, body: '#1c1c1e', accent: '#d93a2b', detail: 'button', label: 'BTN' },
  'on-off-switch':      { l: 0.055, w: 0.035, h: 0.032, body: '#39434d', accent: '#d93a2b', detail: 'switch', label: 'ON/OFF' },
  'breadboard-half':    { l: 0.165, w: 0.110, h: 0.025, body: '#f7f5ef', accent: '#d93a2b', detail: 'breadboard', label: '400' },
  'breadboard-full':    { l: 0.240, w: 0.130, h: 0.025, body: '#f7f5ef', accent: '#2a6db0', detail: 'breadboard', label: '830' },
  'battery-9v':         { l: 0.055, w: 0.035, h: 0.095, body: '#17181a', accent: '#c77b2d', detail: 'battery', label: '9V' },
  'regulator-5v':       { l: 0.045, w: 0.035, h: 0.045, body: '#1c1c1e', accent: '#b8c6d4', detail: 'board', label: '7805' },
  'regulator-3v3':     { l: 0.045, w: 0.035, h: 0.012, body: '#144a75', accent: '#f97316', detail: 'board', label: 'AMS1117 3.3V' },
  'usb-power-5v':       { l: 0.070, w: 0.045, h: 0.030, body: '#144a75', accent: '#34d399', detail: 'board', label: 'USB 5V' },
  'solar-panel-5v':     { l: 0.140, w: 0.095, h: 0.014, body: '#0f2a52', accent: '#facc15', detail: 'solar', label: 'SOLAR' },
  'avometer-dmm':       { l: 0.095, w: 0.060, h: 0.035, body: '#d98e06', accent: '#0d151d', detail: 'avometer', label: 'DMM' },
};

export function specFor(defId: string): Component3DSpec {
  return COMPONENT_3D[defId] || { l: 0.07, w: 0.05, h: 0.03, body: '#16324a', accent: '#ff5a00', detail: 'generic', label: defId };
}

// ---------------------------------------------------------------- surfaces
export type SurfaceKind = 'ground' | 'table' | 'wall' | 'car-slot' | 'car-deck';

export interface Placed3D {
  id: number;
  defId: string;
  surface: SurfaceKind;
  /** structure id for table/wall (house), slot id for car-slot */
  hostId?: string;
  /** local coords on the surface: u along surface, v across (wall: v = height) */
  u: number; v: number;
  /** rotation in the surface plane, radians */
  yaw: number;
}

export interface Table3D { id: string; x: number; y: number; yaw: number }
export interface House3D { id: string; x: number; y: number; yaw: number }

export const TABLE = { l: 1.15, w: 0.72, topZ: 0.46, legH: 0.44 };
export const HOUSE = { l: 1.05, w: 0.95, wallH: 0.78, roofH: 0.34 };
export type WallSide = 'front' | 'back' | 'left' | 'right';
export const WALL_SIDES: WallSide[] = ['front', 'back', 'left', 'right'];

/** Wall frame: origin (centre of wall at floor), u axis along wall, outward normal. */
export function wallFrame(house: House3D, side: WallSide) {
  const c = Math.cos(house.yaw), s = Math.sin(house.yaw);
  const rot = (x: number, y: number) => ({ x: house.x + x * c - y * s, y: house.y + x * s + y * c });
  const hl = HOUSE.l / 2, hw = HOUSE.w / 2;
  switch (side) {
    case 'front': return { origin: rot(0, -hw), u: { x: c, y: s }, normal: { x: s, y: -c }, length: HOUSE.l };
    case 'back': return { origin: rot(0, hw), u: { x: -c, y: -s }, normal: { x: -s, y: c }, length: HOUSE.l };
    case 'left': return { origin: rot(-hl, 0), u: { x: -s, y: c }, normal: { x: -c, y: -s }, length: HOUSE.w };
    case 'right': return { origin: rot(hl, 0), u: { x: s, y: -c }, normal: { x: c, y: s }, length: HOUSE.w };
  }
}

// ---------------------------------------------------------------- car chassis
export interface CarSlot {
  id: string; label: string;
  /** local car coords: f = forward, l = left, z = base height */
  f: number; l: number; z: number;
  /** which components fit; 'any' = deck */
  accepts: 'motor' | 'sensor' | 'any';
}
export const CHASSIS = { l: 0.34, w: 0.22, deckZ: 0.075, wheelR: 0.045 };
export const CAR_SLOTS: CarSlot[] = [
  { id: 'motor-left', label: 'Left DC motor', f: -0.02, l: 0.115, z: 0.045, accepts: 'motor' },
  { id: 'motor-right', label: 'Right DC motor', f: -0.02, l: -0.115, z: 0.045, accepts: 'motor' },
  { id: 'sensor-front', label: 'Front sensor', f: 0.185, l: 0, z: 0.035, accepts: 'sensor' },
  { id: 'sensor-front-left', label: 'Front-left sensor', f: 0.175, l: 0.075, z: 0.035, accepts: 'sensor' },
  { id: 'sensor-front-right', label: 'Front-right sensor', f: 0.175, l: -0.075, z: 0.035, accepts: 'sensor' },
  { id: 'deck-front', label: 'Deck front', f: 0.085, l: 0, z: CHASSIS.deckZ, accepts: 'any' },
  { id: 'deck-mid', label: 'Deck middle', f: -0.015, l: 0, z: CHASSIS.deckZ, accepts: 'any' },
  { id: 'deck-rear', label: 'Deck rear', f: -0.115, l: 0, z: CHASSIS.deckZ, accepts: 'any' },
];

const SENSOR_IDS = new Set([
  'hc-sr04', 'ir-obstacle-sensor', 'flame-sensor', 'pir-sensor', 'ldr-module',
  'dht11-sensor', 'ds18b20-probe', 'sound-sensor-ky038', 'color-sensor-tcs3200',
  'water-level-sensor', 'max30102-oximeter', 'gy87-imu', 'flex-sensor',
]);
export function slotAccepts(slot: CarSlot, defId: string): boolean {
  if (slot.accepts === 'any') return true;
  if (slot.accepts === 'motor') return defId === 'dc-motor';
  return SENSOR_IDS.has(defId);
}

/** Which motor slots are filled → which wheels can actually turn. */
export function driveState(placed: Placed3D[]): { left: boolean; right: boolean; canDrive: boolean } {
  const has = (slot: string) => placed.some((p) => p.surface === 'car-slot' && p.hostId === slot && p.defId === 'dc-motor');
  const left = has('motor-left'), right = has('motor-right');
  return { left, right, canDrive: left || right };
}

/** Default build: motors in their mounts, Uno + L298N on deck, IR at front — drives immediately. */
export function defaultPlaced(): Placed3D[] {
  let id = 1;
  const mk = (defId: string, hostId: string, yaw = 0): Placed3D =>
    ({ id: id++, defId, surface: 'car-slot', hostId, u: 0, v: 0, yaw });
  return [
    mk('dc-motor', 'motor-left'),
    mk('dc-motor', 'motor-right'),
    mk('ir-obstacle-sensor', 'sensor-front'),
    mk('l298n-driver', 'deck-front', Math.PI / 2),
    mk('arduino-uno', 'deck-mid', Math.PI / 2),
    mk('battery-9v', 'deck-rear'),
  ];
}

export function clampToSurface(p: Placed3D, tables: Table3D[], houses: House3D[]): Placed3D {
  const spec = specFor(p.defId);
  const cl = (v: number, lim: number) => Math.max(-lim, Math.min(lim, v));
  if (p.surface === 'table') {
    p.u = cl(p.u, TABLE.l / 2 - spec.l / 2 + 0.03);
    p.v = cl(p.v, TABLE.w / 2 - spec.w / 2 + 0.03);
  } else if (p.surface === 'wall') {
    const house = houses.find((h) => h.id === p.hostId?.split(':')[0]);
    const side = (p.hostId?.split(':')[1] || 'front') as WallSide;
    const len = house ? wallFrame(house, side).length : HOUSE.l;
    p.u = cl(p.u, len / 2 - spec.l / 2);
    p.v = Math.max(spec.w / 2 + 0.02, Math.min(HOUSE.wallH - spec.w / 2 - 0.02, p.v));
  } else if (p.surface === 'ground') {
    p.u = cl(p.u, 4.6); p.v = cl(p.v, 3.4);
  }
  return p;
}
