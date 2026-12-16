import {derive,readValue,signalValid,validOdo,ODO_JUMP_LIMIT_KM,kstDay,kstWeekStart,dayNumber,DAY_BADGES,DISTANCE_BADGES,ANNOUNCED_BADGES,BADGE_ITEMS} from './logic.js?v=20261216-integration';
import {FUEL_THRESHOLDS,TEMP_THRESHOLDS,vehicleKeys,originOf} from './vehicle.js?v=20261216-integration';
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
const eventTypes=['recovery','growth','summary','birth','sticker','badge'];
// A badge is given once, with its item (BADGE_ITEMS). announce: also wait for the parked "새 배지" card
// (one card for every badge waiting, spec 7.5). Callers pass announce only outside demo sessions.
export function addBadge(s,id,at=Date.now(),{announce=false}={}){
 if(s.badges.includes(id))return false;
 s.badges.push(id);(s.badgeEarnedAt??={})[id]=at;
 const item=BADGE_ITEMS[id];if(item){s.items??=[];if(!s.items.includes(item))s.items.push(item)}
 if(announce&&ANNOUNCED_BADGES.includes(id)){s.newBadges??=[];if(!s.newBadges.includes(id))s.newBadges.push(id);enqueue(s,'badge')}
 return true;
}
// One entry per event type, except stickers: one per week not shown yet ("스티커 n장"), capped like load().
export function enqueue(s,type){
 if(!eventTypes.includes(type))return;
 if(type==='sticker'){if(s.queuedEvents.filter(x=>x==='sticker').length<60)s.queuedEvents.push(type);return}
 if(s.activeEvent!==type&&!s.queuedEvents.includes(type))s.queuedEvents.push(type);
}
// Stickers waiting to be shown, counting the card on screen (spec 7.2 "매주").
export const stickerCount=s=>(s.activeEvent==='sticker'?1:0)+s.queuedEvents.filter(x=>x==='sticker').length;
// Stage reach dates: the moment the distance crosses a boundary (spec 6.3). Never overwritten.
function markStages(s,from,to,now){
 s.stageReachedAt??={};
 for(let k=from+1;k<=to;k++)if(!Number.isFinite(s.stageReachedAt[k]))s.stageReachedAt[k]=now;
}
// Ride days and weekly stickers (spec 7.2, decided 2026-12): a day counts when the shared distance grew
// (real car: real ODO past the anchor). Cumulative only — never a streak, never decreases. Korean days, Monday weeks.
// The sticker is queued now and shown only when parked (principle 3).
function recordRideDay(s,now){
 const day=kstDay(now);
 if(typeof s.lastRideDay==='string'&&day<=s.lastRideDay)return; // same day, or the clock went backwards
 s.rideDayCount=(Number.isInteger(s.rideDayCount)?s.rideDayCount:0)+1;s.lastRideDay=day;
 const week=kstWeekStart(now);
 if(typeof s.lastStickerWeek==='string'&&week<=s.lastStickerWeek)return;
 s.weeklyStickers=(Number.isInteger(s.weeklyStickers)?s.weeklyStickers:0)+1;s.lastStickerWeek=week;enqueue(s,'sticker');
}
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
// records:false (demo sessions) skips ride days and weekly stickers so a scripted demo is never interrupted.
export function advance(s,previous,vehicle,{detect=true,now=Date.now(),records=true}={}){
 let d=derive(vehicle,s);
 const anchor=anchorRealOdo(s,previous,vehicle,d);
 if(anchor.changed)d=derive(vehicle,s);
 d.lastRealOdoKm=anchor.lastRealOdoKm;d.odoJump=anchor.odoJump;
 const earnedBefore=Math.max(0,s.maxDistanceKm||0);
 if(!d.distanceHold&&d.distance!==null)s.maxDistanceKm=Math.max(s.maxDistanceKm||0,d.distance);
 if(detect&&records&&s.onboardingComplete===true&&s.maxDistanceKm>earnedBefore)recordRideDay(s,now);
 if(detect&&records&&s.onboardingComplete===true){
  // Distance milestones (spec 7.2): checked only when the shared distance grew (real car: real ODO past the anchor).
  if(s.maxDistanceKm>earnedBefore)for(const [km,id] of DISTANCE_BADGES)if(s.maxDistanceKm>=km)addBadge(s,id,now,{announce:true});
  // Days together since the first meeting (estimated for older pets). No driving needed (principle 2).
  if(Number.isFinite(s.metAt)){const day=dayNumber(s.metAt,now);for(const [n,id] of DAY_BADGES)if(day>=n)addBadge(s,id,now,{announce:true})}
 }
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
  const pendingBefore=Math.max(s.ackStage||1,s.pendingGrowthStage||1);
  s.pendingGrowthStage=Math.max(s.ackStage||1,s.pendingGrowthStage||1,d.stage);
  markStages(s,pendingBefore,s.pendingGrowthStage,now);
  if(s.pendingGrowthStage>s.ackStage)enqueue(s,'growth');
  const trip=readValue(vehicle,'tripDistanceKm');
  const hasMoved=(d.distance!==null&&d.distance>0)||(trip!==null&&trip>0);
  if(!d.parked&&hasMoved){
   addBadge(s,'first',now,{announce:records});
   // Weather badges (rewards-3): only while moving, like the cold day, and never in demo sessions.
   if(records){
    if(d.temp!==null&&d.temp>=TEMP_THRESHOLDS.hotMinC)addBadge(s,'hot',now,{announce:true});
    if(signalValid(vehicle,'wiperState')&&['INT','LOW','HIGH'].includes(vehicle.wiperState))addBadge(s,'rain',now,{announce:true});
    if(signalValid(vehicle,'headlightOn')&&vehicle.headlightOn===true)addBadge(s,'night',now,{announce:true});
   }
   if(d.temp!==null&&d.temp<=TEMP_THRESHOLDS.coldMaxC){
    addBadge(s,'cold',now,{announce:records});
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
 // Keep any already-visible card. A waiting badge must not reveal a new stage
 // before the sticker and growth that belong to the just-completed drive.
 const milestone=s.queuedEvents[0]==='badge'?s.queuedEvents.findIndex(x=>x==='sticker'||x==='growth'):-1;
 s.activeEvent=s.queuedEvents.splice(Math.max(0,milestone),1)[0]||null;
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
 // One sticker card shows every waiting week at once ("스티커 n장").
 if(s.activeEvent==='sticker')s.queuedEvents=s.queuedEvents.filter(x=>x!=='sticker');
 // One badge card shows every badge waiting.
 if(s.activeEvent==='badge')s.newBadges=[];
 s.activeEvent=null;s.activeEventData=null;
 const pendingBefore=Math.max(s.ackStage,s.pendingGrowthStage||1);
 s.pendingGrowthStage=Math.max(s.ackStage,s.pendingGrowthStage||1,d.stage);
 markStages(s,pendingBefore,s.pendingGrowthStage,now);
 if(s.pendingGrowthStage>s.ackStage)enqueue(s,'growth');
 return takeEvent(s,d);
}
