import test from 'node:test';
import assert from 'node:assert/strict';
import {VehicleProvider,baseline} from '../dist/js/vehicle.js';
import {createLiveConnector} from '../dist/js/vehicle-live.js';
import {derive,initial,load,save,captureRealOdo} from '../dist/js/logic.js';
import {advance,completeEvent,enqueue,takeEvent} from '../dist/js/state-machine.js';
import {growthEventMotion,AutomaticGrowthMotion} from '../dist/js/growth-event-motion.js';
import {DemoSession} from '../dist/js/demo-session.js';

const pk=(item,value,receivedAt=Date.now(),status='OK')=>({item,[item]:value,status,
  source:item==='odometerKm'?'pleos-sdk':'aaos-car',state:status==='OK'?'live':'error',
  connected:true,supported:true,receivedAt:status==='OK'?receivedAt:0});

function setup(state=initial()){
 let blob=JSON.stringify(state),live=true;
 globalThis.localStorage={getItem:()=>blob,setItem:(_,v)=>{blob=v}};
 const provider=new VehicleProvider();provider.startLive(false);
 const conn=createLiveConnector({win:{},provider,isLive:()=>live});
 const put=(item,value,at,status)=>conn.accept(pk(item,value,at,status),{notify:false});
 const signals=(gear,ux)=>{put('gear',gear);put('uxRestricted',ux)};
 const session=new DemoSession({load,save});
 let s=session.leave(),d=null;
 const step=()=>{d=advance(s,d,provider.value);const event=takeEvent(s,d);session.checkpoint(s);return {d,event}};
 return {provider,put,signals,step,session,setLive:v=>{live=v},get s(){return s},get blob(){return blob}};
}
test('first parked hatch anchors actual ODO, restart at same reading earns zero, 299/300 while driving queues, only P presents it',()=>{
 let f=setup();f.signals('P',false);f.put('odometerKm',65432);
 enqueue(f.s,'birth');
 let {d,event}=f.step();assert.equal(event,'birth');assert.equal(f.s.realBaseOdo,null);
 assert.equal(captureRealOdo(f.s,f.provider.value,d),true); // same path as the first render
 f.s.onboardingComplete=true;completeEvent(f.s,d);f.step();
 assert.equal(f.s.maxDistanceKm,0);assert.equal(f.s.realBaseOdo,65432);
 f=setup(JSON.parse(f.blob));f.signals('D',true);f.put('odometerKm',65432);
 assert.equal(f.step().d.distance,0);
 f.put('odometerKm',65731.75);assert.equal(f.step().d.distance,299.75);assert.deepEqual(f.s.queuedEvents,[]);
 f.put('odometerKm',65732);assert.equal(f.step().event,null);assert.equal(f.s.maxDistanceKm,300);
 assert.deepEqual(f.s.queuedEvents,['growth']);
 const persisted=JSON.parse(f.blob);assert(!f.blob.includes('65732'));assert.equal(persisted.vehicleSnapshot,null);
 f=setup(persisted);f.signals('N',false);assert.equal(f.step().event,null);
 f.signals('R',false);assert.equal(f.step().event,null);
 f.signals('P',true);assert.equal(f.step().event,null);
 f.signals('P',false);({d,event}=f.step());assert.equal(event,'growth');
 assert.equal(f.s.activeEventData.stage,2);assert.equal(f.s.ackStage,1);
 assert.equal(f.provider.value.odometerKm,null,'earned cue must not wait for another odometer read after restart');
 const start=growthEventMotion({event,state:f.s,live:true,distanceHold:d.distanceHold});
 assert.equal(start,'child');
 const auto=new AutomaticGrowthMotion();
 assert.equal(auto.play(start,true,()=>true),true);
 assert.equal(auto.play(start,true,()=>true),false);
 completeEvent(f.s,d);assert.equal(f.s.ackStage,2);assert(f.s.badges.includes('grow'));
 assert.equal(f.step().event,null);
});
test('missing ODO at first meeting and legacy mock baseline never credit past distance; progress and identity remain',()=>{
 const old={...initial(),onboardingComplete:true,petName:'보리',hat:'scarf',badges:['first'],maxDistanceKm:120,
  realBaseOdo:undefined,realCarryKm:undefined,vehicleSnapshot:{...baseline(),odometerKm:10120}};
 const f=setup(old);f.signals('P',false);assert.equal(f.step().d.distance,120);
 assert.equal(f.s.realBaseOdo,null);
 f.put('odometerKm',99000);assert.equal(f.step().d.distance,120);
 assert.equal(f.s.realBaseOdo,99000);assert.equal(f.s.realCarryKm,120);
 assert.equal(f.s.petName,'보리');assert.equal(f.s.hat,'scarf');assert.deepEqual(f.s.badges,['first']);
 assert.equal(f.s.vehicleSnapshot.odometerKm,10120);
 f.put('odometerKm',99179);assert.equal(f.step().d.distance,299);
 f.put('odometerKm',99180);assert.equal(f.step().event,'growth');
 const fresh=setup();fresh.signals('P',false);enqueue(fresh.s,'birth');let r=fresh.step();
 assert.equal(r.event,'birth');assert.equal(captureRealOdo(fresh.s,fresh.provider.value,r.d),false);
 fresh.s.onboardingComplete=true;completeEvent(fresh.s,r.d);fresh.step();
 fresh.signals('D',true);fresh.put('odometerKm',200);assert.equal(fresh.step().d.distance,0);
});
test('out-of-order, repeated, regressing, stale and unavailable values never re-credit; pause resumes from anchor',()=>{
 const f=setup({...initial(),onboardingComplete:true});
 const t=Date.now()-500;
 f.signals('D',true);f.put('odometerKm',10000,t);f.step();
 f.put('odometerKm',10100,t+100);assert.equal(f.step().d.distance,100);
 f.put('odometerKm',null,undefined,'ERROR');assert.equal(f.step().d.distance,100);
 assert.equal(f.put('odometerKm',10900,t+50),false);assert.equal(f.step().d.distance,100);
 f.put('odometerKm',10090,t+150);assert.equal(f.step().d.distance,100);
 f.put('odometerKm',10100,t+200);assert.equal(f.step().d.distance,100);
 f.put('uxRestricted',null,undefined,'ERROR');
 f.put('odometerKm',10300,t+250);assert.equal(f.step().d.distance,100);assert.deepEqual(f.s.queuedEvents,[]);
 f.signals('D',true);assert.equal(f.step().d.distance,300);
 assert.equal(derive(f.provider.value,f.s,Date.now()+46000).distance,300);
 assert.equal(derive(f.provider.value,f.s,Date.now()+46000).parked,false);
});
test('trusted zero is an anchor, stale ODO cannot anchor, and demo never persists a real anchor or growth',()=>{
 const f=setup({...initial(),onboardingComplete:true});
 f.signals('P',false);
 f.put('odometerKm',44000,Date.now()-46000);f.step();assert.equal(f.s.realBaseOdo,null);
 f.put('odometerKm',0);assert.equal(f.step().d.distance,0);assert.equal(f.s.realBaseOdo,0);
 const before=f.blob;f.session.enter(f.s);f.setLive(false);
 f.provider.set({...baseline(),odometerKm:13300},false);
 f.put('odometerKm',305);assert.equal(f.provider.value.odometerKm,13300);
 f.step();assert.equal(f.blob,before);
});
