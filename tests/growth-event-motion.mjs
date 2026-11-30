import test from 'node:test';
import assert from 'node:assert/strict';
import {initial,derive} from '../dist/js/logic.js';
import {advance,enqueue,takeEvent} from '../dist/js/state-machine.js';
import {VehicleProvider} from '../dist/js/vehicle.js';
import {AutomaticGrowthMotion,growthEventMotion} from '../dist/js/growth-event-motion.js';
import {ParkedGrowthPreview} from '../dist/js/parked-growth-preview.js';
import {HELD_ITEMS} from '../dist/js/vehicle-live.js';

function fixture(gear='P'){
 const provider=new VehicleProvider();provider.startLive(false);
 const put=(patch,origin='real')=>provider.set(patch,false,{origin,receivedAt:Date.now()});
 put({gear,uxRestricted:false});return {provider,put};
}
test('uses existing first-visit event but not rename or an already onboarded profile',()=>{
 const f=fixture(),s=initial(),d=derive(f.provider.value,s);
 enqueue(s,'birth');const event=takeEvent(s,d);
 assert.equal(growthEventMotion({event,state:s}),'hatch');
 assert.equal(growthEventMotion({event,state:s,preview:'birth'}),null);
 s.onboardingComplete=true;
 assert.equal(growthEventMotion({event,state:s}),null);
});
test('child cue uses an earned stage 2 event after Park and rejects demo or held distance',()=>{
 const {provider,put}=fixture('D'),s={...initial(),onboardingComplete:true};
 put({odometerKm:10325});let d=advance(s,null,provider.value);
 assert.equal(takeEvent(s,d),null);
 assert.equal(s.queuedEvents.includes('growth'),true);
 put({gear:'P'});d=advance(s,d,provider.value);
 const event=takeEvent(s,d);
 assert.equal(event,'growth');assert.equal(s.activeEventData.stage,2);
 assert.equal(growthEventMotion({event,state:s,realOdo:true,distanceHold:false}),'child');
 assert.equal(growthEventMotion({event,state:s,realOdo:false,distanceHold:false}),null);
 assert.equal(growthEventMotion({event,state:s,realOdo:true,distanceHold:true}),null);
 assert.equal(growthEventMotion({event,state:s,realOdo:true,distanceHold:false,preview:'growth'}),null);
 assert.equal(HELD_ITEMS.includes('odometerKm'),true,'Do not turn on lifetime ODO without recording hatch baseline.');
 assert.equal(s.ackStage,1,'the presentation never acknowledges or saves');
});
test('only starts on real eligible P; interruption and returning to P never replay that cue',()=>{
 const {provider,put}=fixture();
 const audio=[],auto=new AutomaticGrowthMotion();
 const controller=new ParkedGrowthPreview({read:()=>({vehicle:provider.value,debugLive:true,sceneVisible:true,parked:true}),
  paint:kind=>audio.push(kind),clear:(_kind,reason)=>audio.push(reason),frame:()=>1,cancel(){}});
 const start=k=>controller.start(k,2500);
 assert.equal(auto.play('hatch',false,start),false);
 put({uxRestricted:true});assert.equal(auto.play('hatch',true,start),false);
 put({uxRestricted:false});assert.equal(auto.play('hatch',true,start),true);
 put({gear:'D'});controller.refresh();
 put({gear:'P'});assert.equal(auto.play('hatch',true,start),false);
 assert.deepEqual(audio,['hatch','safety']);
});
