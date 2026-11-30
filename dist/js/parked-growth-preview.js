import {nativeParkedDeadline} from './parked-motion-native.js?v=20261128-motion-r1';
// Playback only. Never reads/writes save data; a stopped run cannot resume.
export class ParkedGrowthPreview {
 constructor({read,paint,clear,now=Date.now,frame=fn=>requestAnimationFrame(fn),cancel=id=>cancelAnimationFrame(id)}){
  Object.assign(this,{read,paint,clear,now,frame,cancel});this.run=null;
 }
 allowed(now){
  const {vehicle,debugLive,sceneVisible,hidden,reduced,parked,restricted,dangerous}=this.read();
  return nativeParkedDeadline(vehicle,{enabled:debugLive,home:sceneVisible,hidden,reduced,parked,restricted,dangerous},now)>now;
 }
 stop(reason='stopped'){
  const run=this.run;if(!run)return;this.run=null;
  if(run.frameId!==null)this.cancel(run.frameId);
  this.clear(run.kind,reason);
 }
 refresh(){if(this.run&&!this.allowed(this.now()))this.stop('safety');}
 start(kind,durationMs){
  if(!['hatch','child'].includes(kind)||!Number.isFinite(durationMs)||durationMs<=0)return false;
  const start=this.now();if(!this.allowed(start)){this.stop('safety');return false;}
  this.stop('replaced');
  const run={kind,start,frameId:null};this.run=run;
  const tick=()=>{
   if(this.run!==run)return;run.frameId=null;
   const t=this.now();if(!this.allowed(t)){this.stop('safety');return;}
   const elapsed=Math.max(0,t-run.start);
   if(elapsed>=durationMs){this.stop('finished');return;}
   this.paint(kind,elapsed);if(this.run===run)run.frameId=this.frame(tick);
  };tick();return true;
 }
}
