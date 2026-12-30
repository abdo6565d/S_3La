/**
 * GY-87 10-DOF module model: MPU6050 (3-axis accelerometer + 3-axis
 * gyroscope) + HMC5883L (3-axis magnetometer / compass) + BMP180
 * (barometric pressure + temperature), all on one I2C bus
 * (MPU6050 = 0x68, HMC5883L = 0x1E, BMP180 = 0x77).
 *
 * This is the pure physical model shared by the simulation engine and
 * the on-canvas tilt panel, so what the student sees while dragging
 * the board is exactly what the sketch reads.
 *
 * Orientation convention (documented on the component itself):
 *   - X points out of the front edge of the board, Y to the left,
 *     Z up out of the board face (right-handed).
 *   - pitchDeg > 0: front edge (X) tilts UP.
 *   - rollDeg  > 0: left edge (Y) tilts UP (right side down).
 *   - yawDeg: compass heading of the front edge, 0 = North,
 *     90 = East, clockwise seen from above.
 *
 * The accelerometer measures specific force: flat on the table it
 * reads (0, 0, +9.81) m/s^2, and tilting distributes that same
 * 1 g over the axes — the magnitude stays 9.81 at rest, like the
 * real chip. The magnetometer sees the Earth's field (horizontal
 * component pointing North + a downward vertical component), so
 * heading follows yaw and tilting changes the axis values.
 * Pressure follows the standard barometric formula from altitude:
 * the higher the board, the lower the pressure.
 */

export interface Gy87Orientation {
  pitchDeg: number;
  rollDeg: number;
  yawDeg: number;
  /** Height above sea level in metres (the panel's height slider). */
  altitudeM: number;
  temperatureC: number;
}

export interface Gy87Rates {
  /** Angular velocity about each body axis, degrees per second. */
  gxDegPerSec: number;
  gyDegPerSec: number;
  gzDegPerSec: number;
}

export interface Gy87Reading extends Gy87Orientation {
  /** Accelerometer, m/s^2 (Adafruit_MPU6050 getEvent units). */
  ax: number; ay: number; az: number;
  /** Gyroscope, rad/s (Adafruit_MPU6050 getEvent units). */
  gx: number; gy: number; gz: number;
  /** Gyroscope, deg/s (what the panel shows; gx = gxDegPerSec in rad). */
  gxDegPerSec: number; gyDegPerSec: number; gzDegPerSec: number;
  /** Magnetometer, micro-tesla (Adafruit_HMC5883_Unified units). */
  magX: number; magY: number; magZ: number;
  /** Compass heading of the front edge, 0..360 (0=N, 90=E). */
  headingDeg: number;
  /** BMP180 pressure in Pascal and hPa, temperature in C. */
  pressurePa: number;
  pressureHpa: number;
  /** Altitude back-computed from pressure (BMP180 readAltitude). */
  altitudeFromPressureM: number;
}

export const GY87_GRAVITY = 9.80665;
/** Earth field used by the model: horizontal (to North) + vertical (down). */
export const GY87_EARTH_FIELD_HORIZONTAL_UT = 25;
export const GY87_EARTH_FIELD_VERTICAL_UT = 40;
export const GY87_SEA_LEVEL_PRESSURE_PA = 101325;

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const num = (v: any, fallback: number) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
};
const rad = (deg: number) => (deg * Math.PI) / 180;

/** Orientation from a placed component's properties (panel sliders). */
export function gy87OrientationFromProps(p: Record<string, any> | undefined): Gy87Orientation {
  const props = p || {};
  return {
    pitchDeg: clamp(num(props.pitchDeg, 0), -180, 180),
    rollDeg: clamp(num(props.rollDeg, 0), -180, 180),
    yawDeg: ((num(props.yawDeg, 0) % 360) + 360) % 360,
    altitudeM: clamp(num(props.altitudeM, 0), -500, 9000),
    temperatureC: clamp(num(props.temperatureC, 25), -40, 85),
  };
}

/** Barometric pressure (Pa) at a height above sea level (metres). */
export function gy87PressurePaAtAltitude(altitudeM: number): number {
  const h = clamp(altitudeM, -500, 9000);
  return GY87_SEA_LEVEL_PRESSURE_PA * Math.pow(1 - 2.25577e-5 * h, 5.25588);
}

/** Altitude (m) from a pressure, BMP180 readAltitude() style. */
export function gy87AltitudeFromPressure(
  pressurePa: number,
  seaLevelPa: number = GY87_SEA_LEVEL_PRESSURE_PA,
): number {
  if (!(pressurePa > 0) || !(seaLevelPa > 0)) return 0;
  return 44330 * (1 - Math.pow(pressurePa / seaLevelPa, 1 / 5.25588));
}

type Vec3 = [number, number, number];
const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

/**
 * Body axes expressed in the world frame (East, North, Up).
 * Front edge starts pointing North and yaws clockwise (compass),
 * pitch lifts the front edge, roll lifts the left edge.
 */
function bodyAxes(o: Gy87Orientation): { x: Vec3; y: Vec3; z: Vec3 } {
  const yaw = rad(o.yawDeg);
  const pitch = rad(o.pitchDeg);
  const roll = rad(o.rollDeg);
  const forward: Vec3 = [Math.sin(yaw), Math.cos(yaw), 0]; // compass heading
  const left: Vec3 = [-Math.cos(yaw), Math.sin(yaw), 0];
  const up: Vec3 = [0, 0, 1];
  // Pitch: front edge rises toward Up.
  const x: Vec3 = [
    forward[0] * Math.cos(pitch) + up[0] * Math.sin(pitch),
    forward[1] * Math.cos(pitch) + up[1] * Math.sin(pitch),
    forward[2] * Math.cos(pitch) + up[2] * Math.sin(pitch),
  ];
  const zAfterPitch: Vec3 = [
    -forward[0] * Math.sin(pitch) + up[0] * Math.cos(pitch),
    -forward[1] * Math.sin(pitch) + up[1] * Math.cos(pitch),
    -forward[2] * Math.sin(pitch) + up[2] * Math.cos(pitch),
  ];
  // Roll about the (pitched) X axis: left edge rises.
  const y: Vec3 = [
    left[0] * Math.cos(roll) + zAfterPitch[0] * Math.sin(roll),
    left[1] * Math.cos(roll) + zAfterPitch[1] * Math.sin(roll),
    left[2] * Math.cos(roll) + zAfterPitch[2] * Math.sin(roll),
  ];
  const z: Vec3 = [
    -left[0] * Math.sin(roll) + zAfterPitch[0] * Math.cos(roll),
    -left[1] * Math.sin(roll) + zAfterPitch[1] * Math.cos(roll),
    -left[2] * Math.sin(roll) + zAfterPitch[2] * Math.cos(roll),
  ];
  return { x, y, z };
}

/**
 * Full sensor reading for one orientation. `rates` is the current
 * angular velocity (the engine derives it from how fast the student
 * is moving the tilt panel; a still board reads ~0 on the gyro).
 */
export function gy87Reading(
  orientation: Gy87Orientation,
  rates: Gy87Rates = { gxDegPerSec: 0, gyDegPerSec: 0, gzDegPerSec: 0 },
): Gy87Reading {
  const axes = bodyAxes(orientation);
  // Specific force at rest points Up with magnitude 1 g.
  const specificForce: Vec3 = [0, 0, GY87_GRAVITY];
  // Earth field: horizontal component to North, vertical component down.
  const earthField: Vec3 = [0, GY87_EARTH_FIELD_HORIZONTAL_UT, -GY87_EARTH_FIELD_VERTICAL_UT];
  const magX = dot(axes.x, earthField);
  const magY = dot(axes.y, earthField);
  const magZ = dot(axes.z, earthField);
  // Tilt-compensated heading: project the front edge onto the ground
  // plane and measure its compass bearing, so pitch/roll do not swing
  // the compass the way a naive atan2(magY, magX) would when tilted.
  const headingDeg = ((Math.atan2(axes.x[0], axes.x[1]) * 180) / Math.PI + 360) % 360;
  const pressurePa = gy87PressurePaAtAltitude(orientation.altitudeM);
  return {
    ...orientation,
    ax: dot(axes.x, specificForce),
    ay: dot(axes.y, specificForce),
    az: dot(axes.z, specificForce),
    gx: rad(rates.gxDegPerSec),
    gy: rad(rates.gyDegPerSec),
    gz: rad(rates.gzDegPerSec),
    gxDegPerSec: rates.gxDegPerSec,
    gyDegPerSec: rates.gyDegPerSec,
    gzDegPerSec: rates.gzDegPerSec,
    magX, magY, magZ,
    headingDeg,
    pressurePa,
    pressureHpa: pressurePa / 100,
    altitudeFromPressureM: gy87AltitudeFromPressure(pressurePa),
  };
}

/** Compass point label for a heading, for the panel ("N", "NE", ...). */
export function gy87CompassPoint(headingDeg: number): string {
  const points = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  return points[Math.round((((headingDeg % 360) + 360) % 360) / 45) % 8];
}
