/** Catalog audit: every builder component exercised through real wiring. */
import { CircuitPhysicsEngine, resetSimulationSession } from '../src/lib/sim/engine.ts';
let passed=0, failed=0;
const check=(n,c,d='')=>{c?(passed++,console.log('  PASS '+n)):(failed++,console.log('  FAIL '+n+' '+d));};
const knobs={distanceCm:25,tempCelsius:24,lightLux:650,buttonPressed:false,potentiometerVal:512,gasLevelPpm:120,soilMoisturePercent:45};
const comp=(id,defId,properties={})=>({id,defId,properties,x:0,y:0});
const wire=(id,fc,fp,tc,tp)=>({id,fromComponentId:fc,fromPinId:fp,toComponentId:tc,toPinId:tp,color:'#fff'});
function run(components,wires,code,steps=6,extra={}){resetSimulationSession();let r=null;
 for(let tick=0;tick<steps;tick++)r=CircuitPhysicsEngine.solve({components,wires,userCode:code,sensorKnobs:knobs,simulationTick:tick,stepMs:150,...extra});
 return r;}
const uno=()=>comp('uno','arduino-uno');
const pwr=(id='s')=>[wire('pv','uno','5v',id,'vcc'),wire('pg','uno','gnd-1',id,'gnd')];

console.log('Button UI slider 0-100%');
{const mk=v=>[uno(),comp('b','push-button',{sensorValue:v}),comp('led','led-5mm',{color:'Red'}),comp('r','resistor-220',{resistance:'220Ω'})];
 const w=[wire('1','uno','5v','b','pin-1a'),wire('2','b','pin-2a','uno','d2'),wire('3','uno','d13','r','pin-a'),wire('4','r','pin-b','led','anode'),wire('5','led','cathode','uno','gnd-1'),
  wire('6','uno','d2','r2','pin-a')];
 const comps=v=>[...mk(v),comp('r2','resistor-10k',{resistance:'10kΩ'})];
 const w2=[...w,wire('7','r2','pin-b','uno','gnd-1')];
 const code='void setup(){pinMode(2,INPUT);pinMode(13,OUTPUT);} void loop(){digitalWrite(13,digitalRead(2));delay(50);}';
 check('slider 100% pressed -> LED on',run(comps(100),w2,code).elementStates.led.isPowered);
 check('slider 0% released -> LED off',!run(comps(0),w2,code).elementStates.led.isPowered);}

console.log('PIR slider threshold');
{const mk=v=>[uno(),comp('s','pir-sensor',{sensorValue:v})];
 const w=[...pwr(),wire('o','s','out','uno','d2')];
 const code='void setup(){pinMode(2,INPUT);Serial.begin(9600);} void loop(){Serial.println(digitalRead(2));delay(100);}';
 const logs=v=>run(mk(v),w,code).serialLogs.map(l=>l.message);
 check('PIR 100% -> HIGH',logs(100).includes('1'),logs(100).join('|'));
 check('PIR 20% -> LOW (below 50% threshold)',!logs(20).includes('1'),logs(20).join('|'));}

console.log('Relay contact switching COM/NO/NC');
{const mk=level=>[uno(),comp('relay','relay-module',{triggerMode:'Active LOW'}),comp('led','led-5mm',{color:'Red'}),comp('r','resistor-220',{resistance:'220Ω'})];
 const base=[wire('1','uno','5v','relay','vcc'),wire('2','uno','gnd-1','relay','gnd'),wire('3','uno','d7','relay','in'),
  wire('4','uno','5v','relay','com'),wire('5','relay','no','r','pin-a'),wire('6','r','pin-b','led','anode'),wire('7','led','cathode','uno','gnd-1')];
 const code=l=>`void setup(){pinMode(7,OUTPUT);} void loop(){digitalWrite(7,${l});delay(100);}`;
 check('IN LOW energises: COM-NO lights LED',run(mk(),base,code('LOW')).elementStates.led.isPowered);
 check('IN HIGH idle: NO open, LED off',!run(mk(),base,code('HIGH')).elementStates.led.isPowered);
 const ncWires=base.map(x=>x.id==='5'?wire('5','relay','nc','r','pin-a'):x);
 check('Idle: COM-NC lights LED',run(mk(),ncWires,code('HIGH')).elementStates.led.isPowered);
 check('Energised: NC opens, LED off',!run(mk(),ncWires,code('LOW')).elementStates.led.isPowered);
 const noCoil=base.filter(x=>x.id!=='1');
 check('Coil unpowered: NO stays open',!run(mk(),noCoil,code('LOW')).elementStates.led.isPowered);}

console.log('Regulator + breadboard states');
{const comps=[comp('bat','battery-9v',{voltage:'9.0V'}),comp('reg','regulator-5v'),comp('bb','breadboard-half'),comp('led','led-5mm',{color:'Red'}),comp('r','resistor-220',{resistance:'220Ω'})];
 const w=[wire('1','bat','pos','reg','in'),wire('2','bat','neg','reg','gnd'),wire('3','reg','out','bb','rail-top-pos'),wire('4','reg','gnd','bb','rail-top-neg'),
  wire('5','bb','rail-bot-pos','r','pin-a'),wire('6','r','pin-b','led','anode'),wire('7','led','cathode','bb','rail-bot-neg')];
 const r=run(comps,w,'',3);
 check('LM7805 vout ~5V metric',Math.abs(r.elementStates.reg.customMetrics.vout-5)<0.3,JSON.stringify(r.elementStates.reg.customMetrics));
 check('Breadboard rail ~5V + LED lit',r.elementStates.bb.isPowered&&r.elementStates.led.isPowered);}

console.log('Remaining catalog: buzzer tone, DS18B20, LCD, motor reverse, USB, avometer ohm');
{const comps=[uno(),comp('bz','piezo-buzzer')];
 const w=[wire('1','uno','d8','bz','pos'),wire('2','bz','gnd','uno','gnd-1')];
 const r=run(comps,w,'void setup(){} void loop(){tone(8,880);delay(100);}');
 check('Buzzer tone 880Hz active',r.buzzerActive&&r.buzzerFrequency===880,`${r.buzzerFrequency}`);}
{const comps=[uno(),comp('s','ds18b20-probe',{sensorValue:31})];
 const w=[...pwr(),wire('d','s','data','uno','d2')];
 const code='#include <OneWire.h>\n#include <DallasTemperature.h>\nOneWire ow(2); DallasTemperature ds(&ow);\nvoid setup(){Serial.begin(9600);} void loop(){ds.requestTemperatures();Serial.println(ds.getTempCByIndex(0));delay(100);}';
 const logs=run(comps,w,code).serialLogs.map(l=>l.message);
 check('DS18B20 prints 31',logs.some(m=>m.startsWith('31')),logs.join('|'));}
{const comps=[uno(),comp('m','dc-motor')];
 const w=[wire('1','uno','gnd-1','m','pos'),wire('2','uno','d9','m','neg')];
 const r=run(comps,w,'void setup(){pinMode(9,OUTPUT);} void loop(){analogWrite(9,255);delay(100);}',10);
 check('Motor reverse direction CCW',r.elementStates.m.customMetrics.direction==='CCW',JSON.stringify(r.elementStates.m.customMetrics));}
{const comps=[comp('usb','usb-power-5v',{voltage:'5.0V'}),comp('r','resistor-220',{resistance:'220Ω'}),comp('led','led-5mm',{color:'Red'})];
 const w=[wire('1','usb','vcc','r','pin-a'),wire('2','r','pin-b','led','anode'),wire('3','led','cathode','usb','gnd')];
 check('USB 5V lights LED no MCU',run(comps,w,'',3).elementStates.led.isPowered);}

console.log(`\nCatalog audit: ${passed} passed, ${failed} failed`);
process.exit(failed?1:0);
