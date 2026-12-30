import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  COMPONENT_3D, specFor, CAR_SLOTS, slotAccepts, driveState, defaultPlaced,
  wallFrame, clampToSurface, HOUSE, TABLE,
} from '../src/lib/sim/world3d.ts';

let passed = 0;
const check = (n, c, d = '') => { assert.ok(c, `${n} ${d}`); passed++; console.log('  PASS', n); };

// Every 2D catalog component has a 3D solid with L×W×H and colours
const catalog = readFileSync(new URL('../src/components/circuit-workspace/componentCatalog.ts', import.meta.url), 'utf8');
const ids = [...catalog.split('STARTER_CODE_TEMPLATES')[0].matchAll(/^    id: '([\w-]+)',/gm)].map((m) => m[1]);
check('catalog ids found', ids.length >= 40, `n=${ids.length}`);
for (const id of ids) {
  const s = COMPONENT_3D[id];
  check(`3D solid for ${id}`, !!s && s.l > 0 && s.w > 0 && s.h > 0 && /^#[0-9a-f]{6}$/i.test(s.body) && !!s.label);
}
// Same colours as 2D artwork (spot checks)
check('Uno teal like 2D', specFor('arduino-uno').body === '#008b91');
check('L298N red like 2D', specFor('l298n-driver').body === '#b91c1c');
check('flex yellow striped like 2D', specFor('flex-sensor').body === '#f5b301');
check('breadboard white like 2D', specFor('breadboard-half').body === '#f7f5ef');
check('SG90 blue like 2D', specFor('sg90-servo').body === '#2f83c4');

// Car chassis slots
check('motor slots accept only DC motor',
  slotAccepts(CAR_SLOTS[0], 'dc-motor') && !slotAccepts(CAR_SLOTS[0], 'sg90-servo') && !slotAccepts(CAR_SLOTS[0], 'led-5mm'));
check('front sensor slot accepts sensors not motors',
  slotAccepts(CAR_SLOTS[2], 'hc-sr04') && slotAccepts(CAR_SLOTS[2], 'ir-obstacle-sensor') && !slotAccepts(CAR_SLOTS[2], 'dc-motor'));
check('deck accepts anything', slotAccepts(CAR_SLOTS[5], 'arduino-uno') && slotAccepts(CAR_SLOTS[5], 'battery-9v'));

// Drive gating: no motors in mounts = car cannot move
check('empty chassis cannot drive', driveState([]).canDrive === false);
const def = defaultPlaced();
check('default build drives (both motors mounted)', driveState(def).left && driveState(def).right);
check('removing left motor stops left wheel',
  driveState(def.filter((p) => p.hostId !== 'motor-left')).left === false);
check('motor on deck does not drive',
  driveState([{ id: 9, defId: 'dc-motor', surface: 'car-slot', hostId: 'deck-mid', u: 0, v: 0, yaw: 0 }]).canDrive === false);

// House walls: frames point outward, length matches side
const house = { id: 'h1', x: 1, y: 2, yaw: 0 };
const front = wallFrame(house, 'front');
check('front wall at -y side, normal outward', Math.abs(front.origin.y - (2 - HOUSE.w / 2)) < 1e-9 && front.normal.y === -1);
check('front wall length = house length', front.length === HOUSE.l);
const right = wallFrame(house, 'right');
check('right wall length = house width, normal +x', right.length === HOUSE.w && right.normal.x === 1);
const rotated = wallFrame({ ...house, yaw: Math.PI / 2 }, 'front');
check('rotated house front normal rotates too', Math.abs(rotated.normal.x - 1) < 1e-9);

// Placement clamping per surface
const table = { id: 't1', x: 0, y: 0, yaw: 0 };
const onTable = clampToSurface({ id: 1, defId: 'arduino-uno', surface: 'table', hostId: 't1', u: 99, v: 99, yaw: 0 }, [table], []);
check('table placement clamped to top', onTable.u <= TABLE.l / 2 && onTable.v <= TABLE.w / 2);
const onWall = clampToSurface({ id: 2, defId: 'lcd-1602-i2c', surface: 'wall', hostId: 'h1:front', u: 99, v: 99, yaw: 0 }, [], [house]);
check('wall placement clamped to wall', onWall.u <= HOUSE.l / 2 && onWall.v <= HOUSE.wallH);
const onGround = clampToSurface({ id: 3, defId: 'led-5mm', surface: 'ground', u: 99, v: -99, yaw: 0 }, [], []);
check('ground placement clamped to yard', onGround.u <= 4.6 && onGround.v >= -3.4);

console.log(`world-3d: ${passed} passed`);
