// Real ODO growth (spec 6.2, decided 2026-12-02) and display-only real range (spec 10.1).
// Anchor = first valid real ODO after the first meeting (0 km valid, restriction signal not required);
// old pets carry their earned distance; real ODO never saved; demo never anchors; ODO below anchor holds;
// +1,000 km in one step while the app is open is not credited. Real range: shown (0 km too), hidden after 15 s,
// never drives hunger / low fuel / refuel / rewards.
import assert from 'node:assert/strict';
import {VehicleProvider,baseline,originOf} from '../dist/js/vehicle.js';
import {createLiveConnector} from '../dist/js/vehicle-live.js';
import {derive,initial,load,save,ODO_JUMP_LIMIT_KM,validOdo} from '../dist/js/logic.js';
import {advance,takeEvent,completeEvent,enqueue} from '../dist/js/state-machine.js';
import {DemoSession} from '../dist/js/demo-session.js';
let checks=0;const test=async(name,fn)=>{await fn();checks++;console.log('PASS',name)};
let clock=1_764_600_000_000;const realNow=Date.now;Date.now=()=>clock;
const pk=(item,value,{status='OK',at=clock}={})=>({item,[item]:status==='OK'?value:null,status,source:item==='odometerKm'?'pleos-sdk':'aaos-car',
 state:status==='OK'?'live':'error',connected:true,supported:status==='OK',receivedAt:status==='OK'?at:0,via:'read'});

// A live car: provider + connector + saved state through DemoSession, like hmi-app.js.
function car(state=initial()){
 let blob=JSON.stringify(state),live=true;
 globalThis.localStorage={getItem:()=>blob,setItem:(_,v)=>{blob=v}};
 const provider=new VehicleProvider();provider.startLive(false);
 const conn=createLiveConnector({win:{addEventListener(){}},provider,isLive:()=>live,setTimer:()=>0,clearTimer(){}});
 const session=new DemoSession({load,save});let s=session.leave(),d=null;
 const put=(item,value,opt)=>conn.accept(pk(item,value,opt),{notify:false});
 // records:false — these checks are about growth; ride days / weekly stickers are tested in tests/reward-records.mjs.
 const step=()=>{d=advance(s,d,provider.value,{records:false});const event=d.parked?takeEvent(s,d):null;session.checkpoint(s);return {d,event}};
 return {provider,put,step,session,get s(){return s},set s(x){s=x},get d(){return d},set d(x){d=x},get blob(){return blob},setLive:x=>{live=x},
  parked(){put('uxRestricted',false);put('gear','P')},driving(){put('uxRestricted',true);put('gear','D')}};
}
const done=state=>({...initial(),onboardingComplete:true,...state});

// ---- anchor ----
await test('No anchor before the first meeting, even when a real ODO arrives (first meeting does not wait for ODO)',()=>{
 const f=car();f.parked();f.put('odometerKm',52000);let r=f.step();
 assert.equal(f.s.onboardingComplete,false);assert.equal(f.s.realBaseOdo,null);assert.equal(r.d.distance,0);assert.equal(r.d.distancePending,true);
 const f2=car();f2.parked();enqueue(f2.s,'birth');r=f2.step();assert.equal(r.event,'birth','the first meeting shows with no ODO at all');
 f2.s.onboardingComplete=true;completeEvent(f2.s,r.d);f2.step();assert.equal(f2.s.realBaseOdo,null,'still no ODO → still no anchor');
 f2.put('odometerKm',52000);f2.step();assert.equal(f2.s.realBaseOdo,52000,'first valid ODO after the meeting is the anchor');
});
await test('Anchor does not need the restriction signal',()=>{
 const f=car(done());f.put('odometerKm',7000);const {d}=f.step();
 assert.equal(d.distanceHold,true,'no restriction signal → growth held');assert.equal(f.s.realBaseOdo,7000,'…but the anchor is still taken');
});
await test('ODO 0 km is a valid anchor; 300 km later the child-growth event waits for P',()=>{
 const f=car(done());f.driving();f.put('odometerKm',0);let r=f.step();
 assert.equal(f.s.realBaseOdo,0,'0 km is not "missing"');assert.equal(r.d.distance,0);assert.equal(r.d.distancePending,false);
 assert.equal(JSON.parse(f.blob).realBaseOdo,0,'0 is saved, not dropped');
 clock+=5000;f.driving();f.put('odometerKm',299);r=f.step();assert.equal(r.d.distance,299);assert.deepEqual(f.s.queuedEvents,[]);
 clock+=5000;f.driving();f.put('odometerKm',300);r=f.step();assert.equal(r.d.stage,2);assert.equal(r.event,null,'not while driving');assert.deepEqual(f.s.queuedEvents,['growth']);
 clock+=5000;f.parked();f.put('odometerKm',300);r=f.step();assert.equal(r.event,'growth','shown on P');assert.equal(f.s.activeEventData.stage,2);
 completeEvent(f.s,r.d);assert.equal(f.s.ackStage,2);assert.ok(f.s.badges.includes('grow'));
});
await test('A 45,000 km car on first connection: stage 1, 0 km, no badges, no growth event (no instant adult)',()=>{
 const f=car(done());f.driving();f.put('odometerKm',45000);let r=f.step();
 assert.equal(r.d.distance,0);assert.equal(r.d.stage,1);assert.equal(f.s.maxDistanceKm,0);assert.deepEqual(f.s.badges,[]);assert.deepEqual(f.s.queuedEvents,[]);
 f.parked();r=f.step();assert.equal(r.event,null);
});
await test('Restart at the same ODO earns 0; driving with the app closed is counted from the saved anchor',()=>{
 let f=car(done());f.parked();f.put('odometerKm',65432);f.step();
 f=car(JSON.parse(f.blob));f.parked();f.put('odometerKm',65432);assert.equal(f.step().d.distance,0);
 f=car(JSON.parse(f.blob));f.parked();f.put('odometerKm',66000);assert.equal(f.step().d.distance,568,'first reading after restart is not jump-checked');
});
await test('Old pet (mock baseOdo 10,000): keeps stage and badges, carries earned distance',()=>{
 const old={...initial(),onboardingComplete:true,petName:'보리',hat:'scarf',badges:['first','grow'],ackStage:2,pendingGrowthStage:2,maxDistanceKm:350,
  vehicleSnapshot:{...baseline(),odometerKm:10350}};delete old.realBaseOdo;delete old.realCarryKm;
 const f=car(old);assert.equal(f.s.realBaseOdo,null);assert.equal(f.s.realCarryKm,0);
 f.parked();let r=f.step();assert.equal(r.d.distance,350,'earned distance kept before the anchor');assert.equal(r.d.distancePending,true);
 f.put('odometerKm',45000);r=f.step();assert.equal(f.s.realBaseOdo,45000);assert.equal(f.s.realCarryKm,350);assert.equal(r.d.distance,350);
 clock+=5000;f.parked();f.put('odometerKm',45050);r=f.step();assert.equal(r.d.distance,400);
 assert.equal(f.s.ackStage,2);assert.deepEqual(f.s.badges,['first','grow']);assert.equal(f.s.petName,'보리');assert.equal(f.s.hat,'scarf');
 assert.equal(f.s.baseOdo,10000,'mock baseOdo untouched');
});

// ---- saving ----
await test('Load: new fields default, bad values dropped, carry capped, 0 kept',()=>{
 const L=r=>{globalThis.localStorage={getItem:()=>JSON.stringify(r),setItem(){}};return load()};
 let s=L({...initial(),onboardingComplete:true});assert.equal(s.realBaseOdo,null);assert.equal(s.realCarryKm,0);
 s=L({onboardingComplete:true,maxDistanceKm:100});assert.equal(s.realBaseOdo,null);assert.equal(s.realCarryKm,0,'old save without the fields');
 for(const bad of [-1,1000000,'45000',NaN,null,true])assert.equal(L({onboardingComplete:true,realBaseOdo:bad}).realBaseOdo,null,String(bad));
 s=L({onboardingComplete:true,realBaseOdo:0,realCarryKm:0});assert.equal(s.realBaseOdo,0);
 s=L({onboardingComplete:true,realBaseOdo:45000,realCarryKm:999,maxDistanceKm:350});assert.equal(s.realCarryKm,350,'carry ≤ earned');
 s=L({onboardingComplete:true,realCarryKm:200,maxDistanceKm:350});assert.equal(s.realCarryKm,0,'no carry without an anchor');
 assert.equal(validOdo(0),true);assert.equal(validOdo(-0.1),false);
});
await test('Saving: anchor and carry only; the current real ODO is never written',()=>{
 const f=car(done());f.parked();f.put('odometerKm',65432);f.step();clock+=5000;f.parked();f.put('odometerKm',65731.75);f.step();
 const saved=JSON.parse(f.blob);assert.equal(saved.realBaseOdo,65432);assert.equal(saved.realCarryKm,0);assert.equal(saved.maxDistanceKm,299.75);
 assert.ok(!f.blob.includes('65731'),'current ODO not saved');assert.equal(saved.vehicleSnapshot,null,'no real snapshot');
});

// ---- demo / mock ----
await test('Demo: real ODO ignored, demo values never become the anchor, nothing saved; return re-applies',()=>{
 const f=car(done());f.parked();
 f.session.enter(f.s);f.setLive(false);f.provider.set({...baseline(),odometerKm:10000},false);
 f.put('odometerKm',45000);let r=f.step();assert.equal(f.s.realBaseOdo,null,'mock 10,000 is not an anchor');assert.equal(originOf(f.provider.value,'odometerKm'),'mock');
 assert.equal(JSON.parse(f.blob).realBaseOdo,null,'demo saves nothing');
 f.s=f.session.leave();f.setLive(true);f.provider.startLive(false);f.put('uxRestricted',false);f.put('gear','P');f.put('odometerKm',45000);f.d=null;r=f.step();
 assert.equal(f.s.realBaseOdo,45000,'anchored only after returning to live');
});
await test('Mock mode keeps the old rule (mock ODO − 10,000)',()=>{
 const p=new VehicleProvider();p.set({odometerKm:10300},false);const s={...initial(),onboardingComplete:true};
 const d=advance(s,null,p.value);assert.equal(d.distance,300);assert.equal(d.distancePending,false);assert.equal(s.realBaseOdo,null);
});

// ---- ODO edge cases ----
await test('ODO below the anchor: stage kept, distance holds; rising again continues',()=>{
 const f=car(done({maxDistanceKm:0}));f.parked();f.put('odometerKm',50000);f.step();
 clock+=5000;f.put('odometerKm',50400);let r=f.step();assert.equal(r.d.distance,400);assert.equal(r.d.stage,2);
 clock+=5000;f.put('odometerKm',49900);r=f.step();assert.equal(r.d.distance,400,'distance holds');assert.equal(r.d.stage,2,'stage kept');
 clock+=5000;f.put('odometerKm',50450);r=f.step();assert.equal(r.d.distance,450,'rising again continues');
 // A big drop followed by a big rise is itself a >1,000 km step: treated as a jump, not credited.
 clock+=5000;f.put('odometerKm',49000);f.step();clock+=5000;f.put('odometerKm',50500);r=f.step();
 assert.equal(r.d.distance,450);assert.deepEqual(r.d.odoJump,{fromKm:49000,toKm:50500});
});
await test('ODO missing or older than 45 s: distance kept (not 0), no new anchor',()=>{
 const f=car(done());f.parked();f.put('odometerKm',50000);f.step();clock+=5000;f.parked();f.put('odometerKm',50120);f.step();
 f.put('odometerKm',null,{status:'ERROR'});let r=f.step();assert.equal(r.d.distance,120);assert.equal(f.s.realBaseOdo,50000);
 clock+=60000;f.parked();r=f.step();assert.equal(r.d.distance,120,'stale ODO keeps what was earned');
});
await test('Growth pauses only without a restriction signal or under a red warning, then catches up',()=>{
 const f=car(done());f.parked();f.put('odometerKm',50000);f.step();
 clock+=20000;f.put('odometerKm',50200);let r=f.step();assert.equal(r.d.distanceHold,true,'restriction signal stale');assert.equal(r.d.distance,0);
 f.driving();r=f.step();assert.equal(r.d.distanceHold,false);assert.equal(r.d.distance,200,'caught up while restricted (true)');
});

// ---- jump guard ----
await test(`+${ODO_JUMP_LIMIT_KM.toLocaleString()} km is credited; more than that in one step is not, and is reported`,()=>{
 assert.equal(ODO_JUMP_LIMIT_KM,1000);
 const f=car(done());f.driving();f.put('odometerKm',20000);f.step();
 clock+=5000;f.driving();f.put('odometerKm',21000);let r=f.step();assert.equal(r.d.distance,1000,'exactly 1,000 km is fine');assert.equal(r.d.odoJump,null);
 clock+=5000;f.driving();f.put('odometerKm',22001);r=f.step();
 assert.equal(r.d.distance,1000,'the 1,001 km jump is not credited');assert.deepEqual(r.d.odoJump,{fromKm:21000,toKm:22001});
 assert.equal(f.s.realBaseOdo,22001);assert.equal(f.s.realCarryKm,1000);
 clock+=5000;f.driving();f.put('odometerKm',22051);r=f.step();assert.equal(r.d.distance,1050,'growth continues from the new reading');
 assert.deepEqual(r.d.odoJump,{fromKm:21000,toKm:22001},'warning stays for this app session');
});

// ---- real range: display only ----
await test('Real range 0 km is a value; hunger, low fuel, refuel and rewards ignore real range',()=>{
 const f=car(done());f.driving();f.put('rangeRemainingKm',0);let r=f.step();
 assert.equal(r.d.range,0,'0 km shown');assert.equal(r.d.demoRange,null);assert.equal(r.d.hungry,false);assert.equal(f.s.lowRangeKm,null);
 clock+=5000;f.parked();f.put('rangeRemainingKm',620);r=f.step();
 assert.equal(r.d.range,620);assert.deepEqual(f.s.queuedEvents,[]);assert.equal(f.s.badges.includes('meal'),false);assert.equal(f.s.items.includes('bowl'),false);assert.equal(f.s.refuelDetails,null);
});
await test('Real range is hidden after 15 s without an update',()=>{
 const f=car(done());f.parked();f.put('rangeRemainingKm',150);assert.equal(f.step().d.range,150);
 clock+=15001;assert.equal(derive(f.provider.value,f.s).range,null);
});
await test('Mock range keeps hunger and refuel exactly as before',()=>{
 const p=new VehicleProvider(),s={...initial(),onboardingComplete:true};p.set({rangeRemainingKm:49},false);let d=advance(s,null,p.value);
 assert.equal(d.hungry,true);assert.equal(s.lowRangeKm,49);p.set({rangeRemainingKm:620},false);d=advance(s,d,p.value);
 assert.ok(s.queuedEvents.includes('recovery'));assert.ok(s.badges.includes('meal'));
});

// ---- HMI (live mode, fake DOM): first meeting, "준비 중", 0 km range, 15 s hide, panel note ----
class Element{constructor(){this.innerHTML='';this.textContent='';this.hidden=false;this.listeners={};this.children=[];this.dataset={};this.classes=new Set();this.classList={add:x=>this.classes.add(x),remove:x=>this.classes.delete(x),toggle:(x,on)=>on?this.classes.add(x):this.classes.delete(x)};}addEventListener(t,fn){this.listeners[t]=fn}append(c){this.children.push(c)}remove(){}}
const nodes=new Map(),node=k=>{if(!nodes.has(k))nodes.set(k,new Element());return nodes.get(k)};
const windowListeners={};
globalThis.document={hidden:false,body:node('body'),querySelector:node,querySelectorAll:()=>[],createElement:()=>new Element(),addEventListener(){}};
globalThis.window={addEventListener:(t,fn)=>windowListeners[t]=fn};
globalThis.location={search:'?android=1'};
node('#manual').elements=Object.fromEntries(['gear','ignition','odometerKm','rangeRemainingKm','outsideTempC','tripDistanceKm','tripTimeMin','uxRestricted'].map(k=>[k,{value:''}]));
globalThis.FormData=class{get(){return ''}};
const storage=new Map();globalThis.localStorage={getItem:k=>storage.get(k)||null,setItem:(k,v)=>storage.set(k,v)};
let tick=null;const realSetInterval=globalThis.setInterval;globalThis.setInterval=(fn,ms)=>{if(ms===1000)tick=fn;return 0};
await import('../dist/js/hmi-app.js?odo-growth');globalThis.setInterval=realSetInterval;
const screen=()=>node('#screen-body').innerHTML,send=p=>windowListeners['bungbung-vehicle']({detail:p});
const click=action=>node('#screen-body').listeners.click({target:{closest:()=>({dataset:{action},isConnected:true})}});
await test('HMI: first meeting proceeds with no ODO; then "준비 중" until the first ODO; 0 km anchors',()=>{
 send(pk('uxRestricted',false));send(pk('gear','P'));assert.match(screen(),/우리의 첫 드라이브/,'first meeting with no ODO');
 node('#pet-name').value='토토';click('welcome-start');assert.match(screen(),/class="room-level-detail">함께 준비 중/);assert.match(screen(),/다음 성장 거리 준비 중/);
 assert.match(window.__bungbungGrowthNote,/첫 ODO 기다리는 중/);
 send(pk('odometerKm',0));assert.match(screen(),/class="room-level-detail">함께 0 km/);
 assert.equal(JSON.parse(storage.get('bungbung-v1')).realBaseOdo,0);assert.match(window.__bungbungGrowthNote,/성장 출발점 0 km · 함께 0 km/);
});
await test('HMI: real range 0 km is shown and hunger stays off; hidden after 15 s by the timer',()=>{
 send(pk('uxRestricted',true));send(pk('gear','D'));send(pk('rangeRemainingKm',0));
 assert.match(screen(),/<span>[^<]*<svg[\s\S]*?<\/svg>0 km<\/span>/,'0 km in the drive numbers');assert.doesNotMatch(screen(),/배고파/);assert.doesNotMatch(screen(),/연료 부족/);
 clock+=14000;send(pk('uxRestricted',true));send(pk('gear','D'));tick();assert.match(screen(),/0 km<\/span>/,'14 s: still shown');
 clock+=2000;send(pk('uxRestricted',true));send(pk('gear','D'));tick();assert.doesNotMatch(screen(),/0 km<\/span>/,'16 s without a range update: hidden');
});
await test('HMI: a +1,001 km jump is not credited and the SDK panel note warns',()=>{
 send(pk('odometerKm',100));assert.equal(JSON.parse(storage.get('bungbung-v1')).maxDistanceKm,100);
 send(pk('odometerKm',1101.5));const saved=JSON.parse(storage.get('bungbung-v1'));
 assert.equal(saved.maxDistanceKm,100,'jump not credited');assert.match(window.__bungbungGrowthNote,/ODO 급변 \+1,002 km · 성장에 넣지 않음 · 확인 필요/);
});
Date.now=realNow;
console.log(`${checks} real ODO growth checks passed (anchor, 0 km, old pets, saving, demo, below-anchor, stale, jump, range display-only)`);
