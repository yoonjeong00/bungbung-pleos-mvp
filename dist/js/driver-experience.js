// Presentation-only helper. No new saved fields, reward criteria, or vehicle inference.
import {TEMP_THRESHOLDS} from './vehicle.js?v=20261230-fit';
import {readValue} from './logic.js?v=20261230-fit';
import {completeEvent,stickerCount} from './state-machine.js?v=20261230-fit';
const fmt=n=>Math.round(n).toLocaleString('ko-KR');
export function tripPresentation(v){
 const km=readValue(v,'tripDistanceKm'),minutes=readValue(v,'tripTimeMin');
 const values=[km===null?'':fmt(km)+' km',minutes===null?'':fmt(minutes)+'분'].filter(Boolean);
 const partial=km===null||minutes===null;
 return {km,minutes,partial,text:km===null&&minutes===null?'오늘 기록을 아직 불러오지 못했어요':partial?values.join(' · ')+' · 일부 정보 미수신':km===0&&minutes===0?'오늘 주행 기록이 없어요':values.join(' · ')};
}
const MERGEABLE=new Set(['sticker','growth','badge']);
// Simulate the existing acknowledgement sequence on a clone. The displayed
// bundle never changes the real state until the parked user confirms it.
export function reunionRewards(s,d){
 if(!d.parked||!MERGEABLE.has(s.activeEvent))return null;
 const copy=structuredClone(s),events=[],badges=new Set();
 let stickers=0,stage=null;
 for(let i=0;i<6&&MERGEABLE.has(copy.activeEvent);i++){
  const type=copy.activeEvent;events.push(type);
  if(type==='sticker')stickers+=stickerCount(copy);
  if(type==='growth')stage=Math.max(stage||0,copy.activeEventData?.stage||d.stage);
  if(type==='badge')for(const id of copy.newBadges||[])badges.add(id);
  completeEvent(copy,d);
 }
 return events.length>1?{events,stickers,stage,badges:[...badges]}:null;
}
export function confirmReunion(s,d){
 const bundle=reunionRewards(s,d);
 if(!bundle)return false;
 for(const type of bundle.events){
  if(s.activeEvent!==type||!d.parked)break;
  completeEvent(s,d);
 }
 return true;
}
// Existing rewards are passive souvenirs, not tasks requiring extra trips.
export const outfitGoals=Object.freeze({
 flower:'처음 만난 날부터 30일',
 star:'평소 주행 중 전조등 작동 기록',
 knit:`평소 주행 중 외기온 ${TEMP_THRESHOLDS.coldMaxC}°C 이하 기록`
});
