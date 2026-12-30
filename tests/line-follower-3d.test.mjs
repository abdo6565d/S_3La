import assert from 'node:assert/strict';
import { buildTrack, readSensors, arduinoLogic, stepPose, startPose, signedDistanceToTrack } from '../src/lib/sim/lineFollower.ts';
let passed = 0; const check = (n, c, d='') => { assert.ok(c, `${n} ${d}`); passed++; console.log('  PASS', n); };
const track = buildTrack();
function run(invert, seconds=60, base=150, gain=55) {
  let pose = startPose(track); let offSteps = 0; let maxDist = 0;
  const steps = seconds * 60;
  for (let i=0;i<steps;i++){ const s=readSensors(track,pose); const cmd=arduinoLogic(s,base,gain,invert); if(!cmd.onLine)offSteps++; pose=stepPose(pose,cmd,1/60); maxDist=Math.max(maxDist,Math.abs(signedDistanceToTrack(track,pose.x,pose.y))); }
  return { pose, offSteps, maxDist };
}
const good = run(false);
check('correct logic stays near line 60s', good.maxDist < 0.25, `maxDist=${good.maxDist.toFixed(3)}`);
check('correct logic rarely loses line', good.offSteps < 600, `off=${good.offSteps}`);
const bad = run(true, 20);
check('inverted logic leaves the line', bad.maxDist > 0.4 || bad.offSteps > 300, `maxDist=${bad.maxDist.toFixed(3)} off=${bad.offSteps}`);
const s0 = readSensors(track, startPose(track));
check('start pose sensors see line', s0.some(v=>v===1), JSON.stringify(s0));
const cmd = arduinoLogic([0,0,0,1,0],150,55);
check('line right slows right motor', cmd.rightPwm < cmd.leftPwm);
console.log(`line-follower-3d: ${passed} passed`);
import { stepPhysics } from '../src/lib/sim/lineFollower.ts';
const cmdF = { leftPwm: 200, rightPwm: 200, error: 0, onLine: true };
function phys(p, sec=3){ let pose={x:0,y:0,theta:0}, vel={v:0,omega:0}; for(let i=0;i<sec*60;i++){const r=stepPhysics(pose,vel,cmdF,1/60,p); pose=r.pose; vel=r.vel;} return {pose,vel}; }
const earth = phys({gravity:9.8,friction:0.8,power:1,mass:1});
const heavy = phys({gravity:9.8,friction:0.8,power:1,mass:4});
const strong = phys({gravity:9.8,friction:0.8,power:2,mass:1});
check('heavier car accelerates slower', heavy.pose.x < earth.pose.x, `${heavy.pose.x} vs ${earth.pose.x}`);
check('more motor power goes further', strong.pose.x > earth.pose.x);
const cmdTurn = { leftPwm: 255, rightPwm: 0, error: 2, onLine: true };
function turn(g,f){ let pose={x:0,y:0,theta:0}, vel={v:0,omega:0}; for(let i=0;i<120;i++){const r=stepPhysics(pose,vel,cmdTurn,1/60,{gravity:g,friction:f,power:1,mass:1}); pose=r.pose; vel=r.vel;} return Math.abs(pose.theta); }
check('low gravity/friction slips (less turn)', turn(1.6,0.2) < turn(9.8,0.8));
console.log(`physics: ${passed} total passed`);
