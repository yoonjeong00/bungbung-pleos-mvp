import {emptyOutfit,readOutfit} from './outfit.js?v=20261230-fit';
import {cleanPetName} from './onboarding.js?v=20261230-fit';
import {FUEL_THRESHOLDS,originOf} from './vehicle.js?v=20261230-fit';
// TEAM 2: pure state and persistence boundary. Demo thresholds, not diagnostic rules.
export const stages=[{name:'알',km:0},{name:'아기',km:0},{name:'어린이',km:300},{name:'청소년',km:2000},{name:'어른',km:6000}];
// Highest stage number comes from the list length (0 = 알 ... 4 = 어른). Keep only stages in `stages`.
export const MAX_STAGE=stages.length-1;
// Stage reached by distance, using only the km values in `stages` (spec 6.1 / 13.3 N7).
// Returns the last stage passed. Never returns 0 (알): 0km and unknown distance are 1 (아기).
export function stageForDistance(km){
 if(!Number.isFinite(km))return 1;
 let stage=1;
 for(let i=1;i<stages.length;i++)if(km>=stages[i].km)stage=i;
 return stage;
}
// baseOdo: mock/demo hatch ODO (unchanged). realBaseOdo/realCarryKm: real-car growth anchor (spec 6.2, 2026-12-02).
// realBaseOdo = first valid real ODO after the first meeting (0 km is valid); realCarryKm = distance already earned then.
// Reward records (rewards-2, 2026-12): metAt/metAtEstimated (first meeting), stageReachedAt {stage: ms},
// rideDayCount (cumulative ride days, never a streak), lastRideDay 'YYYY-MM-DD' (KST), weeklyStickers, lastStickerWeek (KST Monday).
export const initial=()=>({petName:'토토',onboardingComplete:false,metAt:null,metAtEstimated:false,stageReachedAt:{},rideDayCount:0,lastRideDay:null,weeklyStickers:0,lastStickerWeek:null,baseOdo:10000,realBaseOdo:null,realCarryKm:0,hat:'none',outfit:emptyOutfit(),badges:[],badgeEarnedAt:{},newBadges:[],items:['headphones','cap','scarf'],ackStage:1,pendingGrowthStage:1,maxDistanceKm:0,queuedEvents:[],activeEvent:null,activeEventData:null,lowRangeKm:null,refuelDetails:null,vehicleSnapshot:null});
const limits={odometerKm:[0,999999],tripDistanceKm:[0,2000],tripTimeMin:[0,1440],rangeRemainingKm:[0,1500],outsideTempC:[-40,60]};
// How long a real (bridge) value stays valid without a new successful read (VEHICLE_BRIDGE_CONTRACT.md 0장).
// Java re-reads safety signals every 5 s and ODO every 15 s.
export const REAL_MAX_AGE_MS=Object.freeze({default:15000,odometerKm:45000});
export const realMaxAgeMs=k=>REAL_MAX_AGE_MS[k]??REAL_MAX_AGE_MS.default;
// While the app is open, a real ODO that rises more than this in one step is not credited to growth (spec 6.2).
export const ODO_JUMP_LIMIT_KM=1000;
// 0 km is a valid ODO. Never test ODO values for truthiness.
export const validOdo=n=>Number.isFinite(n)&&n>=0&&n<=limits.odometerKm[1];
export function signalValid(v,k,now=Date.now()){
 const status=v.dataStatus?.[k];
 if(status&&status!=='OK')return false;
 // N11: judge each item by its own origin. A mock item is always current; a real item must be OK and fresh.
 if(originOf(v,k)==='mock')return true;
 const at=v.receivedAt?.[k];
 return status==='OK'&&Number.isFinite(at)&&now>=at&&now-at<=realMaxAgeMs(k);
}
export function readValue(v,k){const n=v[k],bounds=limits[k];return signalValid(v,k)&&Number.isFinite(n)&&(!bounds||(n>=bounds[0]&&n<=bounds[1]))?n:null}
export function derive(v,s){
 // Old snapshots have no warning contract; an explicit unknown signal must fail closed.
 const hasWarningSignal=Object.hasOwn(v,'safetyWarnings')||Object.hasOwn(v.dataStatus||{},'safetyWarnings');
 const warningUnknown=hasWarningSignal&&(!Array.isArray(v.safetyWarnings)||!signalValid(v,'safetyWarnings'));
 // Spec 3.1 (2026-11-25): lock only when the driving-restriction signal is missing or stale.
 // uxRestricted:true means "driving UX" → drive screen, not lock. Gear and ignition never lock the screen.
 const restrictionKnown=signalValid(v,'uxRestricted')&&typeof v.uxRestricted==='boolean';
 const restricted=warningUnknown||!restrictionKnown;
 const dangerous=signalValid(v,'safetyWarnings')&&Array.isArray(v.safetyWarnings)&&v.safetyWarnings.some(w=>w?.level==='red');
 // Spec 6.2: growth distance pauses ONLY while the restriction signal is missing/stale or a red warning is on.
 // A real car reports uxRestricted:true the whole time it drives, so "restricted" must never pause growth.
 const distanceHold=!restrictionKnown||dangerous;
 // Growth distance (spec 6.2). A real ODO is never subtracted from the mock baseOdo (10,000): that would
 // jump a real car straight to adult. Real ODO counts only from the real anchor; mock ODO keeps the old rule.
 const odo=readValue(v,'odometerKm'),realOdo=originOf(v,'odometerKm')==='real';
 const earned=Math.max(0,s.maxDistanceKm||0),anchored=validOdo(s.realBaseOdo);
 const rawDistance=odo===null?null:realOdo
  ?(anchored?Math.max(0,s.realCarryKm||0)+Math.max(0,odo-s.realBaseOdo):null)
  :Math.max(0,odo-s.baseOdo);
 // A real car keeps what it earned when the ODO is missing, stale, not anchored yet, or below the anchor.
 const distance=rawDistance===null?(realOdo?earned:null):distanceHold?earned:Math.max(earned,rawDistance);
 // Screen shows "함께 달린 거리 준비 중" until the real anchor exists.
 const distancePending=realOdo&&!anchored;
 const rawStage=stageForDistance(distance);
 const stage=Math.max(rawStage,s.ackStage||1),range=readValue(v,'rangeRemainingKm');
 // Real range is display-only (spec 10.1, 2026-12-02): hunger/low fuel/refuel/rewards use mock range only.
 const demoRange=originOf(v,'rangeRemainingKm')==='mock'?range:null;
 return {restricted,dangerous,warningUnknown,distanceHold,parked:!restricted&&!dangerous&&v.uxRestricted===false&&signalValid(v,'gear')&&v.gear==='P',distance,distancePending,realOdoKm:realOdo?odo:null,rawStage,stage,range,demoRange,hungry:demoRange!==null&&demoRange<FUEL_THRESHOLDS.lowFuelKm,temp:readValue(v,'outsideTempC'),next:stages[stage+1]||null};
}
const eventTypes=['recovery','growth','summary','birth','sticker','badge'];
// Korean time (UTC+9, no daylight saving). Days are 'YYYY-MM-DD'; a week is named by its Monday.
const KST_MS=9*3600000,DAY_MS=86400000;
export const kstDay=ms=>new Date(ms+KST_MS).toISOString().slice(0,10);
export const kstWeekStart=ms=>{const local=ms+KST_MS,dow=(new Date(local).getUTCDay()+6)%7;return new Date(local-dow*DAY_MS).toISOString().slice(0,10)};
const dayKey=x=>typeof x==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(x)?x:null;
const count=n=>Number.isInteger(n)&&n>=0?n:0;
// Days together counted on Korean dates, the first-meeting day being day 1 (decided 2026-12, rewards-3).
export const dayNumber=(from,now)=>Math.floor((Date.parse(kstDay(now))-Date.parse(kstDay(from)))/DAY_MS)+1;
// Badge milestones (spec 7.5, rewards-3). 'time' (was "함께한 시간") is day 30; 'mileage' ("1만 km의 추억") is 10,000 km.
export const DAY_BADGES=Object.freeze([[30,'time'],[100,'days100'],[365,'days365']]);
export const DISTANCE_BADGES=Object.freeze([[1000,'km1000'],[3000,'km3000'],[4000,'km4000'],[5000,'km5000'],[10000,'mileage']]);
// Shown on the parked "새 배지" card. meal and grow are not: the recovery and growth scenes already show them.
export const ANNOUNCED_BADGES=Object.freeze(['first','cold',...DAY_BADGES.map(x=>x[1]),...DISTANCE_BADGES.map(x=>x[1]),'hot','rain','night']);
// Item given with a badge. load() also fills it in for pets that have the badge but not the item.
export const BADGE_ITEMS=Object.freeze({meal:'bowl',cold:'knit',time:'flower',night:'star'});
const badgeIds=['first','meal','grow',...DAY_BADGES.map(x=>x[1]),...DISTANCE_BADGES.map(x=>x[1]),'cold','hot','rain','night'];
// Allowed items (load drops anything else). knit = cold day, flower = day 30, star = night drive (2026-12).
const itemIds=['headphones','cap','scarf','flower','bowl','star','knit'];
// Legacy display alias only. Actual independent selections are stored in outfit.
const hatIds=['none','cap','flower','scarf','star','knit'];
const qaParams=new URLSearchParams(globalThis.location?.search);
const saveKey=qaParams.get('flowerReview')==='1'?'bungbung-flower-qa-v1':qaParams.get('mock')==='1'&&qaParams.get('totoMotionReview')==='1'?'bungbung-motion-v5-qa':qaParams.get('mock')==='1'&&qaParams.get('totoRigReview')==='1'?'bungbung-rig-v7-qa':'bungbung-v1';
const validRange=n=>Number.isFinite(n)&&n>=0&&n<=1500;
export function load(){
 try {
  const r=JSON.parse(localStorage.getItem(saveKey)||'{}'),s=initial();
  const badges=Array.isArray(r.badges)?[...new Set(r.badges.filter(x=>badgeIds.includes(x)))]:s.badges;
  const items=[...new Set([...s.items,...(Array.isArray(r.items)?r.items.filter(x=>itemIds.includes(x)):[]),...badges.map(id=>BADGE_ITEMS[id]).filter(Boolean)])];
  // Badges not shown yet (new 2026-12, rewards-3): owned, announced kinds only, once each. The 'badge' card follows them.
  const newBadges=Array.isArray(r.newBadges)?[...new Set(r.newBadges.filter(x=>badges.includes(x)&&ANNOUNCED_BADGES.includes(x)))]:[];
  const activeEvent=eventTypes.includes(r.activeEvent)&&!(r.activeEvent==='badge'&&!newBadges.length)?r.activeEvent:null;
  const refuelDetails=validRange(r.refuelDetails?.beforeKm)&&validRange(r.refuelDetails?.afterKm)?{beforeKm:r.refuelDetails.beforeKm,afterKm:r.refuelDetails.afterKm}:null;
  const savedEventData=r.activeEventData;
  const activeEventData=activeEvent?{
   stage:Number.isInteger(savedEventData?.stage)?Math.max(1,Math.min(MAX_STAGE,savedEventData.stage)):null,
   refuel:validRange(savedEventData?.refuel?.beforeKm)&&validRange(savedEventData?.refuel?.afterKm)?{beforeKm:savedEventData.refuel.beforeKm,afterKm:savedEventData.refuel.afterKm}:null
  }:null;
  const ackStage=Number.isInteger(r.ackStage)?Math.max(1,Math.min(MAX_STAGE,r.ackStage)):1;
  // Migrate queued/active growth in legacy saves without losing the earned stage.
  const earnedStage=stageForDistance(r.maxDistanceKm);
  const legacyPending=Math.max(ackStage,activeEvent==='growth'?(activeEventData?.stage||1):1,Array.isArray(r.queuedEvents)&&r.queuedEvents.includes('growth')?earnedStage:1);
  const pendingGrowthStage=Number.isInteger(r.pendingGrowthStage)?Math.max(ackStage,Math.min(MAX_STAGE,r.pendingGrowthStage)):legacyPending;
  // Existing valid saves predate onboarding; never reset their pet.
  const onboardingComplete=typeof r.onboardingComplete==='boolean'?r.onboardingComplete:['baseOdo','ackStage','hat','vehicleSnapshot'].some(key=>Object.hasOwn(r,key));
  const badgeEarnedAt=Object.fromEntries(badges.filter(id=>Number.isFinite(r.badgeEarnedAt?.[id])&&r.badgeEarnedAt[id]>0).map(id=>[id,r.badgeEarnedAt[id]]));
  const now=Date.now(),validTime=n=>Number.isFinite(n)&&n>0&&n<=now+DAY_MS;
  // First meeting. Old pets met before this was saved: estimate from the earliest badge, else the first open after the
  // update, and say so (metAtEstimated) instead of presenting a guessed date as fact.
  const earliestBadge=Object.values(badgeEarnedAt).filter(validTime).sort((a,b)=>a-b)[0];
  const metAt=validTime(r.metAt)?r.metAt:onboardingComplete?(earliestBadge??now):null;
  const metAtEstimated=validTime(r.metAt)?r.metAtEstimated===true:onboardingComplete;
  // Stage dates only for stages already reached; stages passed before this update stay "날짜 기록 전".
  const reached=Math.max(ackStage,pendingGrowthStage);
  const stageReachedAt=Object.fromEntries(Object.entries(r.stageReachedAt&&typeof r.stageReachedAt==='object'&&!Array.isArray(r.stageReachedAt)?r.stageReachedAt:{}).filter(([k,at])=>/^[1-9]$/.test(k)&&+k<=Math.min(MAX_STAGE,reached)&&validTime(at)));
  // Queue: one entry per type, except stickers (one per week not shown yet, so the card can say "스티커 n장").
  const queued=Array.isArray(r.queuedEvents)?r.queuedEvents.filter(x=>eventTypes.includes(x)):[];
  // Preserve presentation order when the app closes before returning to Park.
  const ordinary=new Set();let pendingStickers=0;
  const queuedEvents=queued.filter(x=>{
   if(x==='sticker')return pendingStickers++<60;
   if(x===activeEvent||ordinary.has(x)||(x==='badge'&&!newBadges.length))return false;
   ordinary.add(x);return true;
  });
  if(newBadges.length&&activeEvent!=='badge'&&!queuedEvents.includes('badge'))queuedEvents.push('badge');
  return {...s,
   petName:cleanPetName(r.petName),
   onboardingComplete,metAt,metAtEstimated,stageReachedAt,
   rideDayCount:count(r.rideDayCount),lastRideDay:dayKey(r.lastRideDay),weeklyStickers:count(r.weeklyStickers),lastStickerWeek:dayKey(r.lastStickerWeek),
   baseOdo:validOdo(r.baseOdo)?r.baseOdo:s.baseOdo,
   // Real anchor (new 2026-12-02). Old saves have none → null/0 → anchored at the next valid real ODO.
   // The carried distance can never exceed what the save had actually earned.
   realBaseOdo:validOdo(r.realBaseOdo)?r.realBaseOdo:null,
   realCarryKm:validOdo(r.realBaseOdo)&&Number.isFinite(r.realCarryKm)&&r.realCarryKm>=0?Math.min(r.realCarryKm,Math.max(0,Number.isFinite(r.maxDistanceKm)?r.maxDistanceKm:0)):0,
   hat:hatIds.includes(r.hat)?r.hat:'none',outfit:readOutfit(r.outfit,r.hat,items),badges,
   badgeEarnedAt,newBadges,
   items,
   ackStage,pendingGrowthStage,
   maxDistanceKm:Math.max(0,Number.isFinite(r.maxDistanceKm)?r.maxDistanceKm:0),
   queuedEvents,
   activeEvent,activeEventData,refuelDetails,
   lowRangeKm:validRange(r.lowRangeKm)&&r.lowRangeKm<FUEL_THRESHOLDS.lowFuelKm?r.lowRangeKm:null,
   vehicleSnapshot:r.vehicleSnapshot?.isMock===true?r.vehicleSnapshot:null
  };
 }catch{return initial()}
}
export function save(s){try{localStorage.setItem(saveKey,JSON.stringify(s))}catch{}}
