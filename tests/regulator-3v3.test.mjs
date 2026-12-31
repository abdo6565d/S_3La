/** TO-220 3.3V regulator: 5V->3.3V, dropout sag, no input, RFID power template. */
import { CircuitPhysicsEngine, resetSimulationSession } from '../src/lib/sim/engine.ts';
import { WORKSPACE_COMPONENTS, STARTER_CODE_TEMPLATES } from '../src/components/circuit-workspace/componentCatalog.ts';
import fs from 'node:fs';
let passed=0,failed=0; const check=(n,c,d='')=>{c?(passed++,console.log(' PASS '+n)):(failed++,console.log(' FAIL '+n+' '+d))};
const knobs={distanceCm:25,tempCelsius:24,lightLux:650,buttonPressed:false,potentiometerVal:512,gasLevelPpm:120,soilMoisturePercent:45};
const comp=(id,defId,properties={})=>({id,defId,properties,x:0,y:0});
const wire=(id,fc,fp,tc,tp)=>({id,fromComponentId:fc,fromPinId:fp,toComponentId:tc,toPinId:tp,color:'#fff'});
function run(comps,wires,code='',steps=6){let r;for(let i=0;i<steps;i++)r=CircuitPhysicsEngine.solve({components:comps,wires,userCode:code,sensorKnobs:knobs,simulationTick:i,stepMs:100});return r;}
const def=WORKSPACE_COMPONENTS.find(c=>c.id==='regulator-3v3');
check('catalog power category + IN/GND/OUT pins',def&&def.category==='power'&&def.pins.map(p=>p.id).join()==='in,gnd,out');
resetSimulationSession();
// 5V from Uno -> stable 3.3V out, RFID powered
let comps=[comp('uno','arduino-uno'),comp('reg','regulator-3v3'),comp('rfid','rfid-rc522')];
let w=[wire('1','uno','5v','reg','in'),wire('2','uno','gnd-1','reg','gnd'),wire('3','reg','out','rfid','vcc33'),wire('4','reg','gnd','rfid','gnd')];
let r=run(comps,w);
check('5V in -> 3.3V out regulated',Math.abs(r.elementStates.reg.customMetrics.vout-3.3)<0.15&&r.elementStates.reg.customMetrics.regulated==='yes',JSON.stringify(r.elementStates.reg.customMetrics));
check('RFID powered from regulator OUT',r.elementStates.rfid.isPowered,JSON.stringify(r.elementStates.rfid));
// 9V battery in -> still 3.3V
r=run([comp('bat','battery-9v',{voltage:'9.0V'}),comp('reg','regulator-3v3')],[wire('1','bat','pos','reg','in'),wire('2','bat','neg','reg','gnd')]);
check('9V in -> 3.3V out',Math.abs(r.elementStates.reg.customMetrics.vout-3.3)<0.15,JSON.stringify(r.elementStates.reg.customMetrics));
// 3.3V in (below dropout headroom) -> sag below 3.3 + warning
r=run(comps,[wire('1','uno','3v3','reg','in'),wire('2','uno','gnd-1','reg','gnd')]);
check('low input sags (dropout)',r.elementStates.reg.customMetrics.vout<3.0&&r.elementStates.reg.customMetrics.regulated==='no',JSON.stringify(r.elementStates.reg.customMetrics));
check('dropout warning shown',(r.warnings||[]).some(x=>/dropout/i.test(x)),JSON.stringify(r.warnings));
// No input -> no output
r=run([comp('reg','regulator-3v3')],[]);
check('no input -> 0V out, not powered',r.elementStates.reg.customMetrics.vout<0.1&&!r.elementStates.reg.isPowered,JSON.stringify(r.elementStates.reg.customMetrics));
const tpl=STARTER_CODE_TEMPLATES.find(t=>t.id==='ams1117-rfid-power');
check('ready template wires regulator to RFID vcc33',!!tpl&&tpl.circuit.wires.some(x=>x.toPinId==='vcc33')&&tpl.code.includes('3.3V'));
const art=fs.readFileSync(new URL('../src/components/circuit-workspace/ComponentSvgRenderer.tsx',import.meta.url),'utf8');
check('normal TO-220 regulator artwork, no SMD module',art.includes("case 'regulator-3v3'")&&art.includes('LD33V')&&!art.includes('AMS1117'));
const widget=fs.readFileSync(new URL('../src/components/circuit-workspace/InteractiveSensorControlWidget.tsx',import.meta.url),'utf8');
const catalog=fs.readFileSync(new URL('../src/components/circuit-workspace/componentCatalog.ts',import.meta.url),'utf8');
const swDef=WORKSPACE_COMPONENTS.find(c=>c.id==='on-off-switch');
check('switch has one state control only, no duplicate toggleConfig',!!swDef&&!!swDef.defaultProperties.sensorControl.toggleProperty&&!swDef.defaultProperties.sensorControl.toggleConfig);
check('widget suppresses duplicate binary buttons when toggleProperty exists',widget.includes('toggleConfig && !toggleProperty'));
check('full panel toggleProperty is a single toggling button',widget.includes('onUpdateToggleValue(!toggleValue)')&&!widget.includes('grid grid-cols-2 gap-2">\n            <button type="button" onClick={() => onUpdateToggleValue(false)}'));
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed?1:0);
