// Render-only adapter. Inventory, growth IDs, badge rules, and saved slots are unchanged.
import {TOTO_RIGS} from './toto-rigs-data.js?v=20261230-rig';
import {readOutfit} from './outfit.js?v=20261230-rig';
export const RIG_STAGES=Object.freeze({1:'baby',2:'kid',3:'teen',4:'adult'});
const LABELS=Object.freeze({1:'아기',2:'어린이',3:'청소년',4:'어른'});
export const RIG_POSE_LABELS=Object.freeze({base:'기본',happy:'신남',hungry:'배고픔',worry:'걱정',full:'만족',sleepy:'졸림'});
const CHAR_IDS=['character_body','character_head','character_ears'];
const pathOK=s=>typeof s==='string'&&/^hmi-assets\/toto\/(poses|accessories)\/[a-z0-9_]+\.png$/.test(s);
const finite=n=>Number.isInteger(n)&&n>=0&&n<=4096;
const rectOK=l=>[l.x,l.y,l.width,l.height,l.order].every(finite)&&l.width>0&&l.height>0;
export function isRigReview(search=''){
 const p=new URLSearchParams(search);return p.get('mock')==='1'&&p.get('totoRigReview')==='1'&&p.get('totoMotionReview')!=='1'&&p.get('flowerReview')!=='1';
}
export function rigLayers(stage,pose,outfit,items,{floorBowl=false}={}){
 const name=RIG_STAGES[stage];if(!name||!Object.hasOwn(RIG_POSE_LABELS,pose))return null;
 const rig=TOTO_RIGS[name+'_'+pose];
 if(!rig||![rig.canvas.width,rig.canvas.height].every(n=>finite(n)&&n>0))return null;
 const worn=readOutfit(outfit,undefined,items);
 const neck=worn.neck==='scarf'&&stage!==1&&rig.noscarf!=null;
 const picked=new Set([worn.head==='cap'?'beret':worn.head,neck?'muffler':null,worn.brooch].filter(Boolean));
 if(floorBowl&&items?.includes('bowl'))picked.add('bowl');
 const layers=[];
 for(const l of rig.layers){
  const character=l.kind==='character';
  if(!character&&(l.kind!=='accessory'||!picked.has(l.item)))continue;
  const src=character&&neck?rig.noscarf[l.id]:l.src;
  if(!pathOK(src)||!rectOK(l))return null;
  // The teen bowl has two opaque columns outside its approved canvas.
  // Keep the source JSON unchanged; shift the optional floor prop inward only by the overflow.
  const x=l.item==='bowl'?Math.max(0,Math.min(l.x,rig.canvas.width-l.width)):l.x;
  layers.push({...l,src,x});
 }
 if(CHAR_IDS.some(id=>layers.filter(l=>l.id===id).length!==1))return null;
 // Floor art is optional and never persisted as an outfit slot.
 return {rig,layers:layers.sort((a,b)=>a.order-b.order),scarfSuppressed:worn.neck==='scarf'&&!neck};
}
export function rigPreview(stage,pose,outfit,items,options={}){
 const result=rigLayers(stage,pose,outfit,items,options);if(!result)return '';
 const {rig,layers}=result;
 return '<div class="toto-outfit-stack toto-motion-stack toto-rig-stack" data-toto-stage="'+rig.stage+'" data-toto-pose="'+rig.pose+'"'+(result.scarfSuppressed?' data-scarf-suppressed="true"':'')+' style="aspect-ratio:'+rig.canvas.width+'/'+rig.canvas.height+'" role="img" aria-label="'+LABELS[stage]+' 토토 · '+RIG_POSE_LABELS[pose]+'"><svg aria-hidden="true" style="display:block;width:100%;height:100%;grid-area:1/1;overflow:hidden" viewBox="0 0 '+rig.canvas.width+' '+rig.canvas.height+'">'+layers.map(l=>'<image data-layer="'+l.id+'" href="'+l.src+'" x="'+l.x+'" y="'+l.y+'" width="'+l.width+'" height="'+l.height+'" preserveAspectRatio="none"/>').join('')+'</svg></div>';
}
export function situationPose(mood){
 return ({hungry:'hungry',hurt:'worry',worried:'worry',happy:'full',sleepy:'sleepy',cold:'worry',hot:'worry'})[mood]||'base';
}
