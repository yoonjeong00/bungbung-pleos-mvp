import assert from 'node:assert/strict';
import {canPlayHatchMotion,ChildGrowthPlayback} from '../dist/js/growth-event-motion.js';
import {hatchMotionScene,HATCH_ART} from '../dist/js/growth-motion-art.js';
import {readFileSync,existsSync} from 'node:fs';
const now=60000;
const vehicle={gear:'P',uxRestricted:false,odometerKm:null,
 origin:{gear:'real',uxRestricted:'real'},dataStatus:{gear:'OK',uxRestricted:'OK',odometerKm:'LOADING'},
 receivedAt:{gear:now,uxRestricted:now}};
const state={activeEvent:'birth',onboardingComplete:false,realBaseOdo:null};
const derived={parked:true,restricted:false,dangerous:false,distanceHold:true};
const good={vehicle,state,derived,live:true,visible:true,foreground:true,preview:false,reduced:false};
assert.equal(canPlayHatchMotion(good,now),true,'independent of missing odometer at first meeting');
for(const no of [
 ...['D','R','N',null].map(gear=>({vehicle:{...vehicle,gear}})),
 ...[true,null].map(uxRestricted=>({vehicle:{...vehicle,uxRestricted}})),
 {vehicle:{...vehicle,origin:{...vehicle.origin,gear:'mock'}}},
 {vehicle:{...vehicle,receivedAt:{...vehicle.receivedAt,uxRestricted:now-16000}}},
 {vehicle:{...vehicle,receivedAt:{...vehicle.receivedAt,gear:now-16000}}},
 {vehicle:{...vehicle,dataStatus:{...vehicle.dataStatus,uxRestricted:'LOADING'}}},
 {derived:{...derived,parked:false}},{derived:{...derived,restricted:true}},{derived:{...derived,dangerous:true}},
 {state:{...state,onboardingComplete:true}},{state:{...state,activeEvent:'growth'}},
 {live:false},{visible:false},{foreground:false},{preview:true},{reduced:true}
])assert.equal(canPlayHatchMotion({...good,...no},now),false,JSON.stringify(no));
const snapshot=JSON.stringify(state);
let allow=true,clock=0,next=null,shows=0,hidden=[];
const playback=new ChildGrowthPlayback({duration:4900,eligible:()=>allow,show(){shows++;return true},
 hide:reason=>hidden.push(reason),now:()=>clock,frame:f=>{next=f;return 1},cancel:()=>next=null});
playback.refresh();
clock=3000;next();assert(playback.running);
allow=false;playback.refresh();allow=true;playback.refresh();
assert.equal(shows,1);assert.deepEqual(hidden,['safety']);assert.equal(JSON.stringify(state),snapshot);
let finish;
const timed=new ChildGrowthPlayback({duration:4900,eligible:()=>true,show:()=>true,hide:r=>finish=r,
 now:()=>clock,frame:f=>{next=f;return 1},cancel:()=>next=null});
clock=0;timed.refresh();clock=4800;next();assert(timed.running);clock=4900;next();
assert.equal(finish,'finished');
assert.match(hatchMotionScene(),/tg-room[^]*tg-egg[^]*tg-crack[^]*tg-glow[^]*tg-after/);
assert.doesNotMatch(hatchMotionScene(),/tg-confetti/);
for(const asset of HATCH_ART)assert(existsSync(new URL('../dist/'+asset,import.meta.url)));
const onboarding=readFileSync(new URL('../dist/js/onboarding.js',import.meta.url),'utf8');
const app=readFileSync(new URL('../dist/js/hmi-app.js',import.meta.url),'utf8');
assert.match(onboarding,/<section class="page-content [^"]*"[^]*data-action="welcome-start"/);
assert.match(app,/hatch:\{[^]*?selector:'\[data-action="welcome-start"\]',page:'\.page-content'/);
console.log('PASS first meeting: normal birth event only, no ODO prerequisite, interrupted without replay or persistence, full animation duration and anchor');
