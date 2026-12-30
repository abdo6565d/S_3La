// Line Follower 3D demo logic — same chain as the 2D builder:
// IR sensor array -> Arduino logic -> L298N driver -> DC motors -> robot motion.
// Pure functions so the behaviour is unit-testable without the canvas.

export interface Pose { x: number; y: number; theta: number }
export interface TrackPoint { x: number; y: number }

/** Closed rounded-rectangle-ish track centreline (metres). */
export function buildTrack(samples = 400): TrackPoint[] {
  const pts: TrackPoint[] = [];
  for (let i = 0; i < samples; i++) {
    const t = (i / samples) * Math.PI * 2;
    // Superellipse-ish loop with a wiggle so steering actually matters.
    const r = 1 + 0.12 * Math.sin(3 * t);
    pts.push({ x: Math.cos(t) * 3.2 * r, y: Math.sin(t) * 2.1 * r });
  }
  return pts;
}

/** Signed distance from a point to the centreline (sign = side of travel). */
export function signedDistanceToTrack(track: TrackPoint[], x: number, y: number): number {
  let best = Infinity; let sign = 1;
  for (let i = 0; i < track.length; i++) {
    const a = track[i]; const b = track[(i + 1) % track.length];
    const abx = b.x - a.x; const aby = b.y - a.y;
    const len2 = abx * abx + aby * aby || 1e-9;
    let u = ((x - a.x) * abx + (y - a.y) * aby) / len2;
    u = Math.max(0, Math.min(1, u));
    const px = a.x + abx * u; const py = a.y + aby * u;
    const d = Math.hypot(x - px, y - py);
    if (d < best) { best = d; sign = (abx * (y - py) - aby * (x - px)) >= 0 ? 1 : -1; }
  }
  return best * sign;
}

export const LINE_HALF_WIDTH = 0.035; // 7 cm black line
export const SENSOR_COUNT = 5;
export const SENSOR_SPACING = 0.025; // 2.5 cm apart
export const SENSOR_FORWARD = 0.11; // ahead of axle centre

/** World positions of the IR array for a pose. */
export function sensorPositions(pose: Pose): TrackPoint[] {
  const fx = Math.cos(pose.theta); const fy = Math.sin(pose.theta);
  const lx = -fy; const ly = fx; // left
  const out: TrackPoint[] = [];
  for (let i = 0; i < SENSOR_COUNT; i++) {
    const off = (i - (SENSOR_COUNT - 1) / 2) * SENSOR_SPACING; // -left..+right? i=0 is leftmost below
    out.push({
      x: pose.x + fx * SENSOR_FORWARD - lx * off,
      y: pose.y + fy * SENSOR_FORWARD - ly * off,
    });
  }
  return out;
}

/** Digital IR readings: 1 = sensor over black line (typical module: LOW on black, shown as detected). */
export function readSensors(track: TrackPoint[], pose: Pose): number[] {
  return sensorPositions(pose).map((p) =>
    Math.abs(signedDistanceToTrack(track, p.x, p.y)) <= LINE_HALF_WIDTH ? 1 : 0);
}

export interface DriveCommand { leftPwm: number; rightPwm: number; error: number; onLine: boolean }

/**
 * Arduino logic: weighted error from the array, P steering into L298N PWM.
 * invert=true models the classic wiring/logic mistake — robot steers away
 * from the line and leaves the track.
 */
export function arduinoLogic(sensors: number[], basePwm: number, gain: number, invert = false): DriveCommand {
  const weights = [-2, -1, 0, 1, 2]; // leftmost..rightmost
  const hits = sensors.reduce((s, v) => s + v, 0);
  if (hits === 0) return { leftPwm: basePwm, rightPwm: basePwm, error: 0, onLine: false };
  const error = sensors.reduce((s, v, i) => s + v * weights[i], 0) / hits; // + = line is to the right
  const steer = gain * error * (invert ? -1 : 1);
  const clamp = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
  // Line to the right -> right motor slower, left faster -> turn right.
  return { leftPwm: clamp(basePwm + steer), rightPwm: clamp(basePwm - steer), error, onLine: true };
}

export const WHEEL_BASE = 0.14;
export const MAX_SPEED = 0.55; // m/s at PWM 255

/** Differential-drive integration step. */
export function stepPose(pose: Pose, cmd: DriveCommand, dt: number): Pose {
  const vl = (cmd.leftPwm / 255) * MAX_SPEED;
  const vr = (cmd.rightPwm / 255) * MAX_SPEED;
  const v = (vl + vr) / 2;
  const omega = (vr - vl) / WHEEL_BASE;
  const theta = pose.theta + omega * dt;
  return { x: pose.x + v * Math.cos(theta) * dt, y: pose.y + v * Math.sin(theta) * dt, theta };
}

export function startPose(track: TrackPoint[]): Pose {
  const a = track[0]; const b = track[4];
  return { x: a.x, y: a.y, theta: Math.atan2(b.y - a.y, b.x - a.x) };
}

export interface PhysicsParams { gravity: number; friction: number; power: number; mass: number }
export interface Velocity { v: number; omega: number }
/** Inertia physics: motor force vs mass, rolling friction drag, gravity-limited tyre grip (low g or low friction = steering slip). */
export function stepPhysics(pose: Pose, vel: Velocity, cmd: DriveCommand, dt: number, p: PhysicsParams): { pose: Pose; vel: Velocity } {
  const targetV = ((cmd.leftPwm + cmd.rightPwm) / 2 / 255) * MAX_SPEED * p.power;
  const targetOmega = (((cmd.rightPwm - cmd.leftPwm) / 255) * MAX_SPEED * p.power) / WHEEL_BASE;
  const accelCap = Math.max(0.05, (p.power * 2.2) / Math.max(0.2, p.mass));
  const grip = Math.min(1, (p.friction * p.gravity) / (0.8 * 9.8)); // 1 = full grip at Earth defaults
  const dv = Math.max(-accelCap * dt, Math.min(accelCap * dt, targetV - vel.v));
  let v = vel.v + dv;
  v -= v * Math.min(0.9, p.friction * 0.25) * dt * 4; // rolling drag
  if (cmd.leftPwm === 0 && cmd.rightPwm === 0) v *= Math.max(0, 1 - p.friction * dt * 3);
  const omega = vel.omega + (targetOmega * (0.25 + 0.75 * grip) - vel.omega) * Math.min(1, dt * (2 + 8 * grip));
  const theta = pose.theta + omega * dt;
  return { pose: { x: pose.x + v * Math.cos(theta) * dt, y: pose.y + v * Math.sin(theta) * dt, theta }, vel: { v, omega } };
}
