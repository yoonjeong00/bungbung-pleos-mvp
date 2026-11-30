// Web connector: Android bridge packets → VehicleProvider (docs/VEHICLE_BRIDGE_CONTRACT.md).
// - Reads the per-item snapshot Java fills first, then the ODO-only legacy global, then 'bungbung-vehicle' events.
// - Remembers the last real packet per item in every mode; applies it only while live (not demo).
// - Real ODO is applied only in live mode; growth has a separate measured hatch baseline.
// - A 1 s timer re-checks freshness so stale safety signals expire even when no packet arrives.
import {bridgePatch} from './vehicle.js?v=20261128-motion-r1';
export const TICK_MS=1000;
export function createLiveConnector({win,provider,isLive,onTick=()=>{},setTimer=(fn,ms)=>win.setInterval(fn,ms),clearTimer=id=>win.clearInterval(id)}){
 const last=new Map(), newestGoodAt=new Map();let timer=null;
 const apply=(b,notify)=>{provider.set(b.patch,notify,{origin:'real',receivedAt:b.receivedAt});};
 function accept(packet,{notify=true}={}){
  const b=bridgePatch(packet);if(!b)return false;
  if(b.item==='odometerKm'&&(packet.source!=='pleos-sdk'||(b.patch.odometerKm!==null&&
     (packet.state!=='live'||packet.connected!==true||packet.supported!==true))))return false;
  // Keep the successful timestamp watermark even after an error. Failures still close the signal.
  const at=b.receivedAt, good=b.patch[b.item]!==null;
  const newest=newestGoodAt.get(b.item)??0;
  if(good&&(at<=0||at>Date.now()||at<newest||(at===newest&&last.get(b.item)?.patch[b.item]===null)))return false;
  if(good)newestGoodAt.set(b.item,at);
  last.set(b.item,b);
  if(isLive())apply(b,notify);
  return true;
 }
 const onEvent=e=>accept(e?.detail);
 // Re-apply every remembered real packet (after startLive, e.g. when leaving demo). Caller re-derives.
 function applyRemembered(){for(const b of last.values())apply(b,false);}
 function start(){
  const items=win.__bungbungVehicleItems;
  if(items&&typeof items==='object')for(const packet of Object.values(items))accept(packet,{notify:false});
  const legacy=win.__bungbungVehicle;
  if(!last.has('odometerKm')&&legacy&&(legacy.item===undefined||legacy.item==='odometerKm'))accept(legacy,{notify:false});
  win.addEventListener('bungbung-vehicle',onEvent);
  timer=setTimer(()=>{if(isLive())onTick();},TICK_MS);
 }
 function stop(){win.removeEventListener?.('bungbung-vehicle',onEvent);if(timer!==null)clearTimer(timer);timer=null;}
 return {start,stop,accept,applyRemembered,remembered:item=>last.get(item)??null};
}
