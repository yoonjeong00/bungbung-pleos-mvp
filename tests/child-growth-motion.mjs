import assert from 'node:assert/strict';
import {canPlayChildMotion,ChildGrowthPlayback} from '../dist/js/growth-event-motion.js';
import {childGrowthScene,CHILD_GROWTH_ART} from '../dist/js/growth-motion-art.js';
import {existsSync} from 'node:fs';
const n=60000;
const v={gear:'P',uxRestricted:false,odometerKm:300,
 origin:{gear:'real',uxRestricted:'real',odometerKm:'real'},
 dataStatus:{gear:'OK',uxRestricted:'OK',odometerKm:'OK'},
 receivedAt:{gear:n,uxRestricted:n,odometerKm:n}};
const d={parked:true,restricted:false,dangerous:false,distanceHold:false};
const s={activeEvent:'growth',activeEventData:{stage:2},ackStage:1};
const good={vehicle:v,derived:d,state:s,live:true,visible:true,foreground:true,preview:false,reduced:false};
assert.equal(canPlayChildMotion(good,n),true);
for(const context of [
 ...['D','R','N',null].map(gear=>({vehicle:{...v,gear}})),
 ...[true,null].map(uxRestricted=>({vehicle:{...v,uxRestricted}})),
 {vehicle:{...v,origin:{...v.origin,gear:'mock'}}},
 {vehicle:{...v,dataStatus:{...v.dataStatus,odometerKm:'ERROR'}}},
 {vehicle:{...v,receivedAt:{...v.receivedAt,odometerKm:n-46000}}},
 {vehicle:{...v,receivedAt:{...v.receivedAt,uxRestricted:n-16000}}},
 {state:{...s,activeEvent:'recovery'}},{state:{...s,activeEventData:{stage:3}}},{state:{...s,ackStage:2}},
 {derived:{...d,dangerous:true}},{derived:{...d,distanceHold:true}},
 {live:false},{preview:true},{foreground:false},{visible:false},{reduced:true}
])assert.equal(canPlayChildMotion({...good,...context},n),false,JSON.stringify(context));

const harness=()=>{
 let now=0,ok=true,renderable=true,shows=0,reasons=[],count=0;
 const queued=new Map();
 const p=new ChildGrowthPlayback({eligible:()=>ok,show(){if(!renderable)return false;shows++;return true;},hide:r=>reasons.push(r),
  now:()=>now,frame:f=>{queued.set(++count,f);return count;},cancel:i=>queued.delete(i)});
 const tick=t=>{now=t;const ready=[...queued.values()];queued.clear();ready.forEach(f=>f());};
 return {p,tick,counts:()=>({shows,reasons,queued:queued.size}),allow:b=>ok=b,renderable:b=>renderable=b};
};
const a=harness();
a.renderable(false);a.p.refresh();assert.equal(a.p.played,false);
a.renderable(true);a.p.refresh();a.tick(100);a.p.refresh();
assert.deepEqual(a.counts(),{shows:1,reasons:[],queued:1});
a.allow(false);a.tick(101);
assert.deepEqual(a.counts(),{shows:1,reasons:['safety'],queued:0});
a.allow(true);a.p.refresh();assert.equal(a.p.running,false);
const b=harness();b.p.refresh();b.tick(4599);assert.equal(b.p.running,true);
b.tick(4600);assert.deepEqual(b.counts(),{shows:1,reasons:['finished'],queued:0});
const c=harness();c.p.refresh();c.p.stop();c.p.refresh();assert.deepEqual(c.counts(),{shows:1,reasons:['dismissed'],queued:0});
assert.equal((childGrowthScene().match(/<i /g)||[]).length,20);
assert.match(childGrowthScene(),/tg-fan-left[^]*tg-fan-right/);
for(const src of CHILD_GROWTH_ART)assert.ok(existsSync(new URL('../dist/'+src,import.meta.url)));
console.log('PASS child motion: eligible only with fresh real parked signals, stops safely, never repeats in a session, skips without writing growth');
