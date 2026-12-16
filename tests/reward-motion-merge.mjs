import assert from 'node:assert/strict';
import {initial,load,save} from '../dist/js/logic.js';
import {advance,takeEvent,completeEvent} from '../dist/js/state-machine.js';
import {baseline} from '../dist/js/vehicle.js';

// Monday 00:05 KST. A real-like vehicle status is represented by a test fixture;
// no emulator or hardware is involved.
const now=Date.UTC(2026,11,6,15,5), storage=new Map();
globalThis.localStorage={getItem:k=>storage.get(k)??null,setItem:(k,v)=>storage.set(k,v)};
const car=(odo,parked)=>({...baseline(),odometerKm:odo,gear:parked?'P':'D',uxRestricted:!parked});
for(const reopen of ['none','queued','active']){
 let s={...initial(),petName:'검수토토',onboardingComplete:true,metAt:now-86400000,baseOdo:10000,maxDistanceKm:299};
 let d=advance(s,null,car(10300,false),{now});
 assert.deepEqual(s.queuedEvents,['sticker','growth','badge'],reopen);
 assert.equal(takeEvent(s,d),null,'no reward opens while restricted');
 if(reopen==='queued'){save(s);s=load();}
 d=advance(s,d,car(10300,true),{now});
 assert.equal(takeEvent(s,d),'sticker',reopen);
 assert.equal(s.ackStage,1,'child is not yet acknowledged');
 if(reopen==='active'){save(s);s=load();assert.equal(takeEvent(s,d),'sticker');}
 assert.equal(completeEvent(s,d,{now}),'growth');
 assert.equal(s.activeEventData.stage,2);
 assert.equal(completeEvent(s,d,{now}),'badge');
 assert.deepEqual(s.newBadges,['first']);
 assert.equal(completeEvent(s,d,{now}),null);
 save(s);s=load();
 assert.equal(s.petName,'검수토토');
 assert.equal(s.ackStage,2);
 assert.equal(s.weeklyStickers,1);
 assert.equal(s.rideDayCount,1);
 assert.equal(s.badges.filter(x=>x==='grow').length,1);
 assert.equal(takeEvent(s,d),null,'no replay after both confirmations');
}
// A badge queued before this drive stays queued and follows the new milestone.
let waiting={...initial(),onboardingComplete:true,metAt:now-29*86400000,
 badges:['time'],newBadges:['time'],queuedEvents:['badge','sticker','growth'],
 maxDistanceKm:300,pendingGrowthStage:2};
save(waiting);waiting=load();
assert.deepEqual(waiting.newBadges,['time']);
assert.deepEqual(waiting.queuedEvents,['badge','sticker','growth']);
let d=advance(waiting,null,car(10300,true),{now});
assert.equal(takeEvent(waiting,d),'sticker');
assert.equal(completeEvent(waiting,d,{now}),'growth');
assert.equal(completeEvent(waiting,d,{now}),'badge');
save(waiting);waiting=load();
assert.equal(takeEvent(waiting,d),'badge');
assert.deepEqual(waiting.newBadges,['time']);
assert.equal(completeEvent(waiting,d,{now}),null);
assert.deepEqual(waiting.newBadges,[]);
const capped={...initial(),queuedEvents:['sticker','growth','growth',...Array(65).fill('sticker')]};
save(capped);
const queued=load().queuedEvents;
assert.deepEqual(queued.slice(0,2),['sticker','growth']);
assert.equal(queued.filter(x=>x==='sticker').length,60);
assert.equal(queued.filter(x=>x==='growth').length,1);
console.log('PASS combined rewards: parked order, pending/active reload, no replay, stable cap');
