import assert from 'node:assert/strict';
import {ParkedRoomMotion,sampleRoomPose} from '../dist/js/parked-room-motion.js';
let now=1000,expiry=0,next=0,pending=new Map(),frames=[],ended=[];
const ctrl=new ParkedRoomMotion({now:()=>now,deadline:()=>expiry,paint:x=>frames.push(x),ended:x=>ended.push(x),
 request:fn=>{pending.set(++next,fn);return next},cancel:id=>pending.delete(id)});
const step=t=>{now=t;const [id,fn]=[...pending][0];pending.delete(id);fn()};
assert.equal(ctrl.start(),false);
expiry=15000;assert.equal(ctrl.start(),true);
step(3250);assert.equal(frames.at(-1).eyelid,3);
step(5708);assert.equal(frames.at(-1).eyelid,3);
ctrl.stop();assert.equal(pending.size,0);assert.deepEqual(frames.at(-1),sampleRoomPose(0));
assert(ctrl.start());step(6000);let stale=[...pending][0][1];expiry=6000;step(6001);assert.deepEqual(ended,[false]);
stale();assert.equal(pending.size,0);
expiry=20000;assert(ctrl.start());step(13001);assert.deepEqual(ended,[false,true]);
console.log('PASS exact two approved eye-smiles, deadline cancellation, stale callback protection and end');

const {blinkPreviewEnabled,blinkPreviewDeadline}=await import('../dist/js/parked-blink.js');
const launch='?blink-preview=1';
assert(blinkPreviewEnabled(launch,'127.0.0.1'));
for(const q of ['','?blink-preview=0',launch+'&android=1',launch+'&embedded=1',launch+'&record=1'])
 assert(!blinkPreviewEnabled(q,'localhost'),q);
assert(!blinkPreviewEnabled(launch,'example.test'));
const current=20000;
const state={preview:true,demo:true,home:true,hidden:false,reduced:false,parked:true,restricted:false,dangerous:false};
const keys=['gear','uxRestricted','ignition','safetyWarnings'];
const vehicle={isMock:true,gear:'P',uxRestricted:false,ignition:'ON',safetyWarnings:[],dataStatus:Object.fromEntries(keys.map(k=>[k,'OK'])),receivedAt:Object.fromEntries(keys.map(k=>[k,current]))};
assert.equal(blinkPreviewDeadline(vehicle,state,current),current+15000);
for(const delta of [{preview:false},{demo:false},{home:false},{hidden:true},{reduced:true},{parked:false},{restricted:true},{dangerous:true}])
 assert.equal(blinkPreviewDeadline(vehicle,{...state,...delta},current),0);
for(const delta of [{isMock:false},{gear:'D'},{uxRestricted:true},{uxRestricted:null},{ignition:'OFF'},{safetyWarnings:[{level:'red'}]}])
 assert.equal(blinkPreviewDeadline({...vehicle,...delta},state,current),0);
assert.equal(blinkPreviewDeadline(vehicle,state,current+15000),0);
console.log('PASS preview is loopback/browser only; D, restriction, danger, reduced motion and stale signals fail closed');
