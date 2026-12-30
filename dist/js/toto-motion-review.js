import {POSES} from './toto-motion-poses.js?v=20261230-rig';
import {readOutfit} from './outfit.js?v=20261230-rig';
export const MOTION_REVIEW_ITEMS=Object.freeze(['headphones','cap','knit','scarf','flower','star']);
export const MOTION_POSE_LABELS=Object.freeze({neutral:'기본',excited:'신남',hungry:'배고픔',worried:'걱정',content:'만족',sleepy:'졸림'});
export function isMotionReview(search=''){
 const p=new URLSearchParams(search);
 // Explicitly mock-only, never live vehicle mode, never legacy flower review.
 return p.get('mock')==='1'&&p.get('totoMotionReview')==='1'&&p.get('flowerReview')!=='1';
}
// The source knit PNG includes the inside/back of the opening below the
// curved front cuff. Keep the original artwork intact; display only its front
// silhouette when worn. Coords are in the original 1004×941 asset space.
const KNIT_FRONT_CUFF='M 0 0 H 1004 V 817 C 1004 860 983 892 947 900 C 890 888 827 866 751 855 C 670 843 594 839 502 839 C 409 839 326 842 252 853 C 172 865 111 885 57 900 C 21 892 0 860 0 817 Z';
export function motionLayers(sheet,pose,outfit,owned){
 const rig=POSES.find(p=>p.sheet===sheet&&p.pose===pose);
 if(!rig)return null;
 const wear=readOutfit(outfit,undefined,owned),layers=[];
 const add=id=>{const part=rig.fit[id];if(!part)throw Error('Missing reviewed patch: '+id);layers.push({...part,id})};
 if(wear.head==='headphones'){add('band');add('left');add('right')}
 layers.push({src:rig.body,x:0,y:0,w:rig.width,h:rig.height,id:'body'});
 if(wear.head==='headphones'&&rig.fit.contactLeft&&rig.fit.contactRight){add('contactLeft');add('contactRight')}
 if(wear.head==='cap')add('cap');
 if(wear.head==='knit'){
  // Bring the visible cuff down to the former contact line, without changing
  // the item's width, source-image scale, or the approved pose anchors.
  const k=rig.fit.knit;
  layers.push({...k,y:k.y+Math.round(k.h*.075),id:'knit',clip:'knit-front'});
 }
 if(wear.neck==='scarf')add('scarf');
 if(wear.brooch)add(wear.brooch);
 return {rig,layers};
}
export function motionPreview(sheet,pose,outfit,owned,{review=true}={}){
 const result=motionLayers(sheet,pose,outfit,owned);
 if(!result)return '';
 const {rig,layers}=result;
 if(layers.some(l=>!/^hmi-assets\/toto-motion-v5\/(body|parts)\/[a-z0-9_-]+\.png$/.test(l.src)||![l.x,l.y,l.w,l.h].every(Number.isFinite)))return '';
 const knit=layers.find(l=>l.clip==='knit-front');
 const mask=knit?'<defs><clipPath id="toto-knit-front-cuff" clipPathUnits="userSpaceOnUse"><path transform="translate('+knit.x+' '+knit.y+') scale('+(knit.w/1004)+' '+(knit.h/941)+')" d="'+KNIT_FRONT_CUFF+'"/></clipPath></defs>':'';
 return '<div class="toto-outfit-stack toto-motion-stack" style="aspect-ratio:'+rig.width+'/'+rig.height+'" role="img" aria-label="토토 착용 '+(review?'검수 · ':'모습 · ')+(sheet===1?'아기':'어린이')+' · '+MOTION_POSE_LABELS[pose]+'">'+
 '<svg aria-hidden="true" style="display:block;width:100%;height:100%;grid-area:1/1" viewBox="0 0 '+rig.width+' '+rig.height+'">'+mask+layers.map(l=>'<image data-layer="'+l.id+'" href="'+l.src+'" x="'+l.x+'" y="'+l.y+'" width="'+l.w+'" height="'+l.h+'" preserveAspectRatio="none"'+(l.clip==='knit-front'?' clip-path="url(#toto-knit-front-cuff)"':'')+'/>').join('')+'</svg></div>';
}
