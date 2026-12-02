import {derive,readValue,validOdo,ODO_JUMP_LIMIT_KM} from './logic.js?v=20261203-parked-ui';
import {FUEL_THRESHOLDS,TEMP_THRESHOLDS,vehicleKeys,originOf} from './vehicle.js?v=20261203-parked-ui';
// Spec 13.1 (2026-11-25): real vehicle values are never saved. The saved snapshot is the previous snapshot
// with only the mock items overwritten; `origin` itself is never saved, so the format stays the same.
function snapshotForSave(previous,vehicle){
 const {origin,...current}=vehicle;
 const present=vehicleKeys.filter(k=>Object.hasOwn(vehicle,k));
 const mockKeys=present.filter(k=>originOf(vehicle,k)==='mock');
 if(mockKeys.length===present.length)return structuredClone(current); // all mock: exactly as before
 if(!previous||mockKeys.length===0)return previous??null;             // live: keep what was saved
 // Only fields the previous snapshot already had are touched, so the saved shape never changes.
 const next=structuredClone(previous);
 for(const k of mockKeys){
  next[k]=structuredClone(vehicle[k]);
  for(const map of ['dataStatus','receivedAt']){
   if(!next[map]||typeof next[map]!=='object')continue;
   if(Object.hasOwn(vehicle[map]||{},k))next[map][k]=vehicle[map][k];else delete next[map][k];
  }
 }
 next.isMock=true;
 return next;
}
const eventTypes=['recovery','growth','summary','birth'];
export function addBadge(s,id,at=Date.now()){
 if(!s.badges.includes(id)){s.badges.push(id);(s.badgeEarnedAt??={})[id]=at}
}
export function enqueue(s,type){if(eventTypes.includes(type)&&s.activeEvent!==type&&!s.queuedEvents.includes(type))s.queuedEvents.push(type)}
// Real-car growth anchor (spec 6.2, 2026-12-02). Runs before distance is recorded.
// - Anchor = the first valid real ODO after the first meeting (0 km counts). Restriction signal not required.
//   Distance already earned is carried, so connecting a 45,000 km car adds 0 km.
// - While the app is open, a real ODO rising more than ODO_JUMP_LIMIT_KM in one step is not credited:
//   the anchor moves to the new reading and the jump is reported (d.odoJump) for the SDK panel.
// The last real reading lives only in the returned `d` (never saved), so the check restarts with the app.
function anchorRealOdo(s,previous,vehicle,d){
 const last=Number.isFinite(previous?.lastRealOdoKm)?previous.lastRealOdoKm:null;
 let odoJump=previous?.odoJump??null,changed=false;
 const odo=d.realOdoKm;
 if(odo!==null){
  const anchored=validOdo(s.realBaseOdo);
  if(anchored&&last!==null&&odo-last>ODO_JUMP_LIMIT_KM){
   odoJump={fromKm:last,toKm:odo};
   s.realCarryKm=Math.max(0,s.maxDistanceKm||0);s.realBaseOdo=odo;changed=true;
  }else if(!anchored&&s.onboardingComplete===true){
   s.realBaseOdo=odo;s.realCarryKm=Math.max(0,s.maxDistanceKm||0);changed=true;
  }
 }
 return {changed,odoJump,lastRealOdoKm:odo!==null?odo:last};
}
export function advance(s,previous,vehicle,{detect=true,now=Date.now()}={}){
 let d=derive(vehicle,s);
 const anchor=anchorRealOdo(s,previous,vehicle,d);
 if(anchor.changed)d=derive(vehicle,s);
 d.lastRealOdoKm=anchor.lastRealOdoKm;d.odoJump=anchor.odoJump;
 if(!d.distanceHold&&d.distance!==null)s.maxDistanceKm=Math.max(s.maxDistanceKm||0,d.distance);
 if(detect&&!d.distanceHold){
  // Keep the low-range observation until a meaningful total increase occurs.
  // This is a mock heuristic, not a claim that range alone proves a real refuel.
  // Real range is display-only (spec 10.1): only mock range (demoRange) can latch low fuel or reward a refuel.
  if(originOf(vehicle,'rangeRemainingKm')==='mock'){
   const lows=[s.lowRangeKm,previous?.demoRange,d.demoRange].filter(n=>Number.isFinite(n)&&n>=0&&n<FUEL_THRESHOLDS.lowFuelKm);
   if(lows.length)s.lowRangeKm=Math.min(...lows);
   if(Number.isFinite(s.lowRangeKm)&&d.demoRange!==null&&d.demoRange-s.lowRangeKm>=FUEL_THRESHOLDS.refuelJumpKm){
    s.refuelDetails={beforeKm:s.lowRangeKm,afterKm:d.demoRange};s.lowRangeKm=null;
    enqueue(s,'recovery');addBadge(s,'meal',now);
    s.items??=[];if(!s.items.includes('bowl'))s.items.push('bowl');
   }
  }
  s.pendingGrowthStage=Math.max(s.ackStage||1,s.pendingGrowthStage||1,d.stage);
  if(s.pendingGrowthStage>s.ackStage)enqueue(s,'growth');
  const trip=readValue(vehicle,'tripDistanceKm');
  const hasMoved=(d.distance!==null&&d.distance>0)||(trip!==null&&trip>0);
  if(!d.parked&&hasMoved){
   addBadge(s,'first',now);
   if(d.temp!==null&&d.temp<=TEMP_THRESHOLDS.coldMaxC){
    addBadge(s,'cold',now);
    // Cold-day reward is the knit hat (2026-12). Older pets with the badge get it in load().
    s.items??=[];if(!s.items.includes('knit'))s.items.push('knit');
   }
  }
 }else if(!detect){
  // An explicit fixture reset must not inherit a prior low-fuel latch.
  s.lowRangeKm=d.hungry?d.demoRange:null;
  s.pendingGrowthStage=Math.max(s.ackStage||1,d.stage||1);
 }
 s.vehicleSnapshot=snapshotForSave(s.vehicleSnapshot,vehicle);
 return d;
}
// Activate once, then return the same pending presentation until explicit acknowledgment.
export function takeEvent(s,d){
 if(!d.parked)return null;
 if(s.activeEvent)return s.activeEvent;
 s.activeEvent=s.queuedEvents.shift()||null;
 if(s.activeEvent)s.activeEventData={stage:s.activeEvent==='growth'?Math.max(d.stage,s.pendingGrowthStage||1):d.stage,refuel:s.refuelDetails?{...s.refuelDetails}:null};
 return s.activeEvent;
}
export function completeEvent(s,d,{now=Date.now()}={}){
 if(!d.parked)return null;
 if(s.activeEvent==='growth'){
  s.ackStage=Math.max(s.ackStage,s.activeEventData?.stage||d.stage);
  s.pendingGrowthStage=Math.max(s.ackStage,s.pendingGrowthStage||1);
  addBadge(s,'grow',now);
 }
 s.activeEvent=null;s.activeEventData=null;
 s.pendingGrowthStage=Math.max(s.ackStage,s.pendingGrowthStage||1,d.stage);
 if(s.pendingGrowthStage>s.ackStage)enqueue(s,'growth');
 return takeEvent(s,d);
}
