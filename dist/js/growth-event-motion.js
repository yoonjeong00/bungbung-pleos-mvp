import {originOf} from './vehicle.js?v=20261203-child1';
import {signalValid} from './logic.js?v=20261203-child1';

// Presentation only. The existing state machine alone creates and acknowledges growth.
export function canPlayChildMotion({vehicle:v,derived:d,state:s,visible,foreground,live,preview,reduced},now=Date.now()){
 if(!live||!visible||!foreground||preview||reduced||!d?.parked||d.restricted||d.dangerous||d.distanceHold||
    s?.activeEvent!=='growth'||s.activeEventData?.stage!==2||s.ackStage!==1||
    v?.gear!=='P'||v?.uxRestricted!==false)return false;
 return ['gear','uxRestricted','odometerKm'].every(k=>originOf(v,k)==='real'&&signalValid(v,k,now));
}

export class ChildGrowthPlayback {
 constructor({eligible,show,hide,now=Date.now,frame=fn=>requestAnimationFrame(fn),cancel=id=>cancelAnimationFrame(id)}){
  Object.assign(this,{eligible,show,hide,now,frame,cancel});this.played=false;this.running=false;this.id=null;
 }
 refresh(){
  if(!this.eligible()){this.stop('safety');return;}
  if(this.played||!this.show())return;
  this.played=true;this.running=true;
  const end=this.now()+4600;
  const tick=()=>{
   this.id=null;
   if(!this.running)return;
   if(!this.eligible()){this.stop('safety');return;}
   if(this.now()>=end){this.stop('finished');return;}
   this.id=this.frame(tick);
  };
  this.id=this.frame(tick);
 }
 stop(reason='dismissed'){
  if(!this.running)return;
  this.running=false;
  if(this.id!==null)this.cancel(this.id);
  this.id=null;
  this.hide(reason);
 }
}
