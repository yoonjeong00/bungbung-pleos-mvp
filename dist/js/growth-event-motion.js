import {stages} from './logic.js?v=20261128-motion-r1';
// Presentation only: use the existing event queue, never create or acknowledge events here.
export function growthEventMotion({event,state,preview,live,distanceHold}){
 if(preview||!state||state.activeEvent!==event)return null;
 if(event==='birth'&&state.onboardingComplete===false)return 'hatch';
 // The milestone is already trusted and saved; ODO may still be loading after restart.
 if(event==='growth'&&state.activeEventData?.stage===2&&state.ackStage===1&&
    live===true&&Number.isFinite(state.realBaseOdo)&&state.maxDistanceKm>=stages[2].km&&distanceHold===false)return 'child';
 return null;
}

// A single run per stage per WebView session; gear/visibility recovery does not restart it.
export class AutomaticGrowthMotion {
 #started=new Set();
 play(kind,eligible,start){
  if(!eligible||!['hatch','child'].includes(kind)||this.#started.has(kind))return false;
  if(!start(kind))return false;
  this.#started.add(kind);
  return true;
 }
}
