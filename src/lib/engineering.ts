/**
 * Engineering Studio core logic (pure, testable).
 *
 * The student builds a real-world body (chassis / house) from realistic
 * market parts, mounts the SAME electronic components they wired in the
 * Technology workspace, and the robot moves in a 2D arena driven by the
 * same Arduino code + circuit engine. The ultrasonic sensor reads the
 * real distance to obstacles in the arena, so code that stops before a
 * wall stops, and wrong code crashes — like reality.
 */

export interface EngPartDef {
  id: string;
  name: string;
  /** Real market size, shown to the student. */
  sizeLabel: string;
  widthCm: number;
  heightCm: number;
  /** Estimated Egypt market price, EGP. */
  priceEgp: number;
  /** Sheets the student can cut / reshape to any size. */
  cuttable: boolean;
  color: string;
  kind: 'chassis' | 'motor' | 'wheel' | 'bracket' | 'screw' | 'sheet' | 'hinge' | 'pulley' | 'battery' | 'mount' | 'joint';
}

export const ENG_PARTS: EngPartDef[] = [
  { id: 'acrylic-chassis', name: 'Acrylic Robot Chassis', sizeLabel: '20 × 15 cm', widthCm: 20, heightCm: 15, priceEgp: 180, cuttable: false, color: '#7dd3fc', kind: 'chassis' },
  { id: 'tt-motor', name: 'DC Motor TT (yellow)', sizeLabel: '7 × 2.2 cm', widthCm: 7, heightCm: 2.2, priceEgp: 95, cuttable: false, color: '#facc15', kind: 'motor' },
  { id: 'wheel-65', name: 'Robot Wheel', sizeLabel: 'Ø 6.5 cm', widthCm: 6.5, heightCm: 6.5, priceEgp: 45, cuttable: false, color: '#1f2937', kind: 'wheel' },
  { id: 'caster', name: 'Caster Wheel', sizeLabel: 'Ø 3 cm', widthCm: 3, heightCm: 3, priceEgp: 35, cuttable: false, color: '#94a3b8', kind: 'wheel' },
  { id: 'l-bracket', name: 'Metal L Bracket', sizeLabel: '4 × 4 cm', widthCm: 4, heightCm: 4, priceEgp: 15, cuttable: false, color: '#cbd5e1', kind: 'bracket' },
  { id: 'screws-m3', name: 'Screws + Nuts M3 (10 pcs)', sizeLabel: 'M3 × 10 mm', widthCm: 1, heightCm: 1, priceEgp: 30, cuttable: false, color: '#e2e8f0', kind: 'screw' },
  { id: 'mdf-sheet', name: 'MDF Sheet 3mm', sizeLabel: '30 × 20 cm', widthCm: 30, heightCm: 20, priceEgp: 60, cuttable: true, color: '#d6a35c', kind: 'sheet' },
  { id: 'plastic-sheet', name: 'Plastic Sheet', sizeLabel: '30 × 20 cm', widthCm: 30, heightCm: 20, priceEgp: 50, cuttable: true, color: '#38bdf8', kind: 'sheet' },
  { id: 'acrylic-sheet', name: 'Acrylic Sheet 3mm', sizeLabel: '30 × 20 cm', widthCm: 30, heightCm: 20, priceEgp: 110, cuttable: true, color: '#bae6fd', kind: 'sheet' },
  { id: 'foam-board', name: 'Foam Board 5mm', sizeLabel: '35 × 25 cm', widthCm: 35, heightCm: 25, priceEgp: 40, cuttable: true, color: '#f8fafc', kind: 'sheet' },
  { id: 'cardboard', name: 'Cardboard Sheet', sizeLabel: '40 × 30 cm', widthCm: 40, heightCm: 30, priceEgp: 20, cuttable: true, color: '#b45309', kind: 'sheet' },
  { id: 'hinge', name: 'Metal Hinge', sizeLabel: '5 × 3 cm', widthCm: 5, heightCm: 3, priceEgp: 25, cuttable: false, color: '#a8a29e', kind: 'hinge' },
  { id: 'pulley', name: 'Pulley + String', sizeLabel: 'Ø 4 cm', widthCm: 4, heightCm: 4, priceEgp: 40, cuttable: false, color: '#fb923c', kind: 'pulley' },
  { id: 'battery-pack', name: 'Battery Pack 7.4V', sizeLabel: '7 × 4 cm', widthCm: 7, heightCm: 4, priceEgp: 220, cuttable: false, color: '#334155', kind: 'battery' },
  { id: 'sensor-mount', name: 'Ultrasonic Sensor Mount', sizeLabel: '5 × 3 cm', widthCm: 5, heightCm: 3, priceEgp: 30, cuttable: false, color: '#0ea5e9', kind: 'mount' },
  { id: 'joint-set', name: 'Joint Connectors (4 pcs)', sizeLabel: '3 × 3 cm', widthCm: 3, heightCm: 3, priceEgp: 35, cuttable: false, color: '#f97316', kind: 'joint' },
];

export const engPart = (id: string): EngPartDef =>
  ENG_PARTS.find((p) => p.id === id) ?? ENG_PARTS[0];

export interface PlacedEngPart {
  uid: string;
  partId: string;
  /** Free-build canvas position (cm, centre of the part). */
  x?: number;
  y?: number;
  /** Rotation on the canvas, degrees. */
  rotation?: number;
  /** Cut shape for sheets the student reshapes. */
  shape?: 'rect' | 'triangle' | 'circle' | 'arch';
  /** Cut size for sheets (cm); defaults to the part's real size. */
  widthCm: number;
  heightCm: number;
  qty: number;
  /** How it is fastened to the build. */
  fastener: 'screws' | 'joint' | 'hinge' | 'glue' | 'none';
  fastenerCount: number;
}

export interface Obstacle { id: string; x: number; y: number; w: number; h: number; }
export interface RobotPose { x: number; y: number; heading: number; }

export const ARENA = { widthCm: 300, heightCm: 200 };
export const ROBOT_RADIUS_CM = 11;
export const MAX_SPEED_CM_S = 40;
export const WHEELBASE_CM = 16;

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/**
 * Distance the ultrasonic sensor sees: a ray from the robot's front along
 * its heading, to the nearest obstacle or arena wall. Capped at 400 cm
 * (HC-SR04 real range).
 */
export function ultrasonicDistanceCm(pose: RobotPose, obstacles: Obstacle[]): number {
  const fx = pose.x + Math.cos(pose.heading) * ROBOT_RADIUS_CM;
  const fy = pose.y + Math.sin(pose.heading) * ROBOT_RADIUS_CM;
  const dx = Math.cos(pose.heading);
  const dy = Math.sin(pose.heading);
  let best = 400;
  // Arena walls.
  if (dx > 1e-6) best = Math.min(best, (ARENA.widthCm - fx) / dx);
  if (dx < -1e-6) best = Math.min(best, (0 - fx) / dx);
  if (dy > 1e-6) best = Math.min(best, (ARENA.heightCm - fy) / dy);
  if (dy < -1e-6) best = Math.min(best, (0 - fy) / dy);
  for (const o of obstacles) {
    // Ray vs AABB (slab method).
    let tmin = 0;
    let tmax = Infinity;
    if (Math.abs(dx) < 1e-9) {
      if (fx < o.x || fx > o.x + o.w) continue;
    } else {
      let t1 = (o.x - fx) / dx;
      let t2 = (o.x + o.w - fx) / dx;
      if (t1 > t2) [t1, t2] = [t2, t1];
      tmin = Math.max(tmin, t1);
      tmax = Math.min(tmax, t2);
    }
    if (Math.abs(dy) < 1e-9) {
      if (fy < o.y || fy > o.y + o.h) continue;
    } else {
      let t1 = (o.y - fy) / dy;
      let t2 = (o.y + o.h - fy) / dy;
      if (t1 > t2) [t1, t2] = [t2, t1];
      tmin = Math.max(tmin, t1);
      tmax = Math.min(tmax, t2);
    }
    if (tmax >= tmin && tmin > 0) best = Math.min(best, tmin);
  }
  return clamp(Math.round(best * 10) / 10, 2, 400);
}

export function robotCollides(pose: RobotPose, obstacles: Obstacle[]): boolean {
  const r = ROBOT_RADIUS_CM;
  if (pose.x - r < 0 || pose.y - r < 0 || pose.x + r > ARENA.widthCm || pose.y + r > ARENA.heightCm) return true;
  return obstacles.some((o) => {
    const cx = clamp(pose.x, o.x, o.x + o.w);
    const cy = clamp(pose.y, o.y, o.y + o.h);
    return (pose.x - cx) ** 2 + (pose.y - cy) ** 2 < r * r;
  });
}

/**
 * Differential-drive step. left/right are signed motor ratios -1..1
 * coming from the real circuit engine (motor voltage). Returns the new
 * pose and whether the robot crashed into something this step.
 */
export function stepRobot(
  pose: RobotPose,
  leftRatio: number,
  rightRatio: number,
  dtSeconds: number,
  obstacles: Obstacle[],
): { pose: RobotPose; crashed: boolean; speedCmS: number } {
  const vl = clamp(leftRatio, -1, 1) * MAX_SPEED_CM_S;
  const vr = clamp(rightRatio, -1, 1) * MAX_SPEED_CM_S;
  const v = (vl + vr) / 2;
  const omega = (vr - vl) / WHEELBASE_CM;
  const heading = pose.heading + omega * dtSeconds;
  const mid = pose.heading + (omega * dtSeconds) / 2;
  const next: RobotPose = {
    x: pose.x + Math.cos(mid) * v * dtSeconds,
    y: pose.y + Math.sin(mid) * v * dtSeconds,
    heading,
  };
  if (robotCollides(next, obstacles)) {
    // Reality: the body stops against the obstacle; it does not pass through.
    return { pose: { ...pose, heading }, crashed: Math.abs(v) > 1, speedCmS: 0 };
  }
  return { pose: next, crashed: false, speedCmS: Math.round(Math.abs(v) * 10) / 10 };
}

/** Signed motor ratio from an engine element state (voltage across motor). */
export function motorRatioFromState(state: { voltageDrop?: number; operatingRatio?: number } | undefined): number {
  if (!state) return 0;
  const v = Number(state.voltageDrop ?? 0);
  if (Number.isFinite(v) && Math.abs(v) > 0.01) return clamp(v / 9, -1, 1);
  return 0;
}

export interface BuildPlanLine {
  name: string;
  detail: string;
  qty: number;
  unitPriceEgp: number;
  totalEgp: number;
}

/** Build Plan: everything needed to build the same thing in real life. */
export function buildPlan(
  placed: PlacedEngPart[],
  electronics: Array<{ name: string; defId: string }>,
): { lines: BuildPlanLine[]; totalEgp: number; totalPieces: number } {
  const lines: BuildPlanLine[] = [];
  for (const p of placed) {
    const def = engPart(p.partId);
    const cut = def.cuttable && (p.widthCm !== def.widthCm || p.heightCm !== def.heightCm);
    lines.push({
      name: def.name,
      detail: cut ? `cut to ${p.widthCm} × ${p.heightCm} cm (sheet ${def.sizeLabel})` : def.sizeLabel,
      qty: p.qty,
      unitPriceEgp: def.priceEgp,
      totalEgp: def.priceEgp * p.qty,
    });
    if (p.fastener !== 'none' && p.fastenerCount > 0) {
      const fName = p.fastener === 'screws' ? 'Screws M3 + nuts' : p.fastener === 'joint' ? 'Joint connectors' : p.fastener === 'hinge' ? 'Metal hinges' : 'Hot glue sticks';
      const fPrice = p.fastener === 'screws' ? 3 : p.fastener === 'joint' ? 9 : p.fastener === 'hinge' ? 25 : 10;
      lines.push({ name: fName, detail: `fastening ${def.name}`, qty: p.fastenerCount * p.qty, unitPriceEgp: fPrice, totalEgp: fPrice * p.fastenerCount * p.qty });
    }
  }
  const elecPrices: Record<string, number> = {
    'arduino-uno': 450, 'esp32-devkit': 350, 'hc-sr04': 90, 'l298n-driver': 140,
    'dc-motor': 95, 'battery-9v': 60, 'sg90-servo': 85, 'led-5mm': 5, 'breadboard-half': 70,
  };
  const grouped = new Map<string, { name: string; defId: string; qty: number }>();
  for (const e of electronics) {
    const g = grouped.get(e.defId) ?? { name: e.name, defId: e.defId, qty: 0 };
    g.qty++;
    grouped.set(e.defId, g);
  }
  for (const g of grouped.values()) {
    const price = elecPrices[g.defId] ?? 50;
    lines.push({ name: g.name, detail: 'from Technology project', qty: g.qty, unitPriceEgp: price, totalEgp: price * g.qty });
  }
  return {
    lines,
    totalEgp: lines.reduce((s, l) => s + l.totalEgp, 0),
    totalPieces: lines.reduce((s, l) => s + l.qty, 0),
  };
}

export function buildPlanText(projectName: string, placed: PlacedEngPart[], electronics: Array<{ name: string; defId: string }>): string {
  const plan = buildPlan(placed, electronics);
  const rows = plan.lines.map((l) => `- ${l.name} (${l.detail}) x${l.qty}  ~${l.totalEgp} EGP`);
  return [
    `Steamivora Build Plan — ${projectName}`,
    `Build it in real life exactly like your simulation.`,
    '',
    ...rows,
    '',
    `Total pieces: ${plan.totalPieces}`,
    `Estimated cost: ~${plan.totalEgp} EGP (Egypt market estimate)`,
  ].join('\n');
}

/* ---------------- demo robot project (Technology side) ---------------- */

export const DEMO_ROBOT_CODE = `// Obstacle-avoiding robot: drive forward, stop before a wall.
const int trigPin = 9;
const int echoPin = 10;
const int ena = 5, in1 = 2, in2 = 3;
const int in3 = 4, in4 = 7, enb = 6;

long readDistanceCm() {
  digitalWrite(trigPin, LOW);
  delayMicroseconds(2);
  digitalWrite(trigPin, HIGH);
  delayMicroseconds(10);
  digitalWrite(trigPin, LOW);
  long duration = pulseIn(echoPin, HIGH);
  return duration * 0.034 / 2;
}

void drive(int speed) {
  digitalWrite(in1, HIGH); digitalWrite(in2, LOW);
  digitalWrite(in3, HIGH); digitalWrite(in4, LOW);
  analogWrite(ena, speed);
  analogWrite(enb, speed);
}

void stopMotors() {
  analogWrite(ena, 0);
  analogWrite(enb, 0);
}

void setup() {
  Serial.begin(9600);
  pinMode(trigPin, OUTPUT);
  pinMode(echoPin, INPUT);
  pinMode(ena, OUTPUT); pinMode(in1, OUTPUT); pinMode(in2, OUTPUT);
  pinMode(in3, OUTPUT); pinMode(in4, OUTPUT); pinMode(enb, OUTPUT);
}

void loop() {
  long distance = readDistanceCm();
  Serial.print("Distance: ");
  Serial.print(distance);
  Serial.println(" cm");
  if (distance > 0 && distance < 25) {
    stopMotors();
    Serial.println("Obstacle! Stopping");
  } else {
    drive(180);
  }
  delay(100);
}
`;

export interface TechProject {
  components: Array<{ id: string; defId: string; name?: string; properties: Record<string, any>; x: number; y: number; rotation?: number }>;
  wires: Array<{ id: string; fromComponentId: string; fromPinId: string; toComponentId: string; toPinId: string; color?: string }>;
  code: string;
  sketches?: Record<string, string>;
  title: string;
}

export function demoRobotProject(): TechProject {
  const c = (id: string, defId: string, name: string, x: number, y: number, properties: Record<string, any> = {}) =>
    ({ id, defId, name, x, y, properties });
  const w = (id: string, fc: string, fp: string, tc: string, tp: string) =>
    ({ id, fromComponentId: fc, fromPinId: fp, toComponentId: tc, toPinId: tp, color: '#f97316' });
  return {
    title: 'Obstacle Robot',
    code: DEMO_ROBOT_CODE,
    components: [
      c('eng-uno', 'arduino-uno', 'Arduino Uno', 100, 100),
      c('eng-sonic', 'hc-sr04', 'Ultrasonic Sensor', 420, 100, { sensorValue: 200 }),
      c('eng-l298n', 'l298n-driver', 'Motor Driver (L298N)', 100, 340),
      c('eng-motor-l', 'dc-motor', 'Left DC Motor', 420, 300),
      c('eng-motor-r', 'dc-motor', 'Right DC Motor', 420, 440),
      c('eng-battery', 'battery-9v', '9V Battery', 100, 560, { voltage: '9.0V' }),
    ],
    wires: [
      w('w1', 'eng-uno', 'd9', 'eng-sonic', 'trig'),
      w('w2', 'eng-uno', 'd10', 'eng-sonic', 'echo'),
      w('w3', 'eng-uno', '5v', 'eng-sonic', 'vcc'),
      w('w4', 'eng-uno', 'gnd-1', 'eng-sonic', 'gnd'),
      w('w5', 'eng-uno', 'd5', 'eng-l298n', 'ena'),
      w('w6', 'eng-uno', 'd2', 'eng-l298n', 'in1'),
      w('w7', 'eng-uno', 'd3', 'eng-l298n', 'in2'),
      w('w8', 'eng-uno', 'd4', 'eng-l298n', 'in3'),
      w('w9', 'eng-uno', 'd7', 'eng-l298n', 'in4'),
      w('w10', 'eng-uno', 'd6', 'eng-l298n', 'enb'),
      w('w11', 'eng-l298n', 'out1', 'eng-motor-l', 'pos'),
      w('w12', 'eng-l298n', 'out2', 'eng-motor-l', 'neg'),
      w('w13', 'eng-l298n', 'out3', 'eng-motor-r', 'pos'),
      w('w14', 'eng-l298n', 'out4', 'eng-motor-r', 'neg'),
      w('w15', 'eng-battery', 'pos', 'eng-l298n', 'vs'),
      w('w16', 'eng-battery', 'neg', 'eng-l298n', 'gnd'),
      w('w17', 'eng-uno', 'gnd-2', 'eng-l298n', 'gnd'),
      w('w18', 'eng-uno', '5v', 'eng-l298n', 'vcc5'),
    ],
  };
}

/** A motor only drives a wheel it is physically connected to. */
export function wheelDriveRatio(motorRatio: number, connectedToWheel: boolean): number {
  return connectedToWheel ? motorRatio : 0;
}

export interface Reading { label: string; value: string; }

/**
 * Auto-generate bottom-bar readings from what the student's code prints.
 * "Distance: 42 cm" -> {label:'Distance', value:'42 cm'}; plain messages
 * like "Obstacle! Stopping" become the Status reading. Latest wins.
 */
export function parseReadings(lines: string[]): Reading[] {
  const byLabel = new Map<string, string>();
  for (const raw of lines) {
    const line = raw.trim();
    if (!line) continue;
    const m = line.match(/^([A-Za-z][A-Za-z0-9 _-]{0,24}?)\s*[:=]\s*(.+)$/);
    if (m) byLabel.set(m[1].trim(), m[2].trim());
    else byLabel.set('Status', line);
  }
  return [...byLabel.entries()].map(([label, value]) => ({ label, value }));
}


/** Cut a sheet in half: returns the two resulting pieces (cm sizes). */
export function cutInHalf(part: PlacedEngPart): [PlacedEngPart, PlacedEngPart] {
  const half = Math.max(1, Math.round((part.widthCm / 2) * 10) / 10);
  const base = { ...part, widthCm: half };
  return [
    { ...base, x: (part.x ?? 150) - half / 2 },
    { ...base, uid: part.uid + '-cut', x: (part.x ?? 150) + half / 2 },
  ];
}

/**
 * A DC motor drives only a wheel it is physically mounted next to.
 * Finds the nearest wheel part within reach of the motor's canvas
 * position; side is left/right of the build centre line.
 */
export function nearestWheelForMotor(
  motor: { x: number; y: number },
  placed: PlacedEngPart[],
  centreY: number,
  reachCm = 20,
): { wheelUid: string; side: 'left' | 'right'; distanceCm: number } | null {
  let best: { wheelUid: string; side: 'left' | 'right'; distanceCm: number } | null = null;
  for (const p of placed) {
    if (engPart(p.partId).kind !== 'wheel' || p.partId === 'caster') continue;
    const d = Math.hypot((p.x ?? 0) - motor.x, (p.y ?? 0) - motor.y);
    if (d <= reachCm && (!best || d < best.distanceCm)) {
      best = { wheelUid: p.uid, side: (p.y ?? centreY) < centreY ? 'left' : 'right', distanceCm: Math.round(d * 10) / 10 };
    }
  }
  return best;
}
