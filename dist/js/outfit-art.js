import {OUTFIT_SLOTS,readOutfit} from './outfit.js?v=20261216-outfit';

// Add a rig only once the designer approves the neutral frame for that EXISTING stage ID.
// Reference-sheet indices are not saved stage IDs. No provisional images are linked.
const reviewBody='hmi-assets/cutouts/stage1.webp';
const reviewPart='hmi-assets/cutouts/headphones.webp';
const reviewFlower='hmi-assets/cutouts/flower.webp';
const reviewStar='hmi-assets/cutouts/star.webp';
// Preview geometry only, reusing existing unmodified WebPs.
const reviewRig={width:685,height:768,body:reviewBody,parts:{headphones:{back:reviewPart,front:reviewPart},flower:{front:reviewFlower},star:{front:reviewStar}}};
export const OUTFIT_RIGS=Object.freeze(new URLSearchParams(globalThis.location?.search).get('flowerReview')==='1'?{1:reviewRig}:{});
const srcOK=src=>typeof src==='string'&&/^hmi-assets\/[a-z0-9_/-]+\.(png|webp)$/.test(src);
const validCanvas=n=>Number.isInteger(n)&&n>0&&n<=4096;
export function outfitLayers(rig,outfit,items){
 if(!rig||!srcOK(rig.body)||!validCanvas(rig.width)||!validCanvas(rig.height))return null;
 const worn=readOutfit(outfit,undefined,items);
 const rear=[],front=[];
 for(const slot of OUTFIT_SLOTS){
  const id=worn[slot];if(!id)continue;
  const p=rig.parts?.[id];
  // No partially dressed visual if that pose does not have the matching part yet.
  if(!p||(!p.back&&!p.front)||(p.back&&!srcOK(p.back))||(p.front&&!srcOK(p.front)))return null;
  if(p.back)rear.push(p.back);
  if(p.front)front.push(p.front);
 }
 return [...rear,rig.body,...front];
}
export function outfitPreview(stage,outfit,items,rigs=OUTFIT_RIGS){
 const rig=Object.hasOwn(rigs,stage)?rigs[stage]:null,layers=outfitLayers(rig,outfit,items);
 if(!layers)return '';
 if(rig===reviewRig){
  // QA-only SVG fit: three separately anchored clips from the original thumbnail asset.
  // Lower the band behind both ears. The far cup tucks behind the head; only the near cup overlaps in front.
  const piece=(clip,matrix)=>'<image href="'+reviewPart+'" x="0" y="0" width="670" height="592.53" clip-path="url(#toto-qa-'+clip+')" transform="matrix('+matrix+')" />';
  const rear=piece('rear','1 0 0 1 0 0');
  const far=piece('left','1 0 0 1 0 0');
  const near=piece('right','1 0 0 1 0 0');
  const body='<image href="'+reviewBody+'" x="0" y="0" width="685" height="768" />';
  const worn=readOutfit(outfit,undefined,items);
  const equipped=worn.head==='headphones',hasFlower=worn.brooch==='flower',hasStar=worn.brooch==='star';
  const flower='<image href="'+reviewFlower+'" x="247" y="499" width="152" height="113.525" />';
  // Keep the original headphones and flower geometry unmodified. The star is centred
  // on the same bib anchor; only one brooch can occupy this slot.
  const star='<image href="'+reviewStar+'" x="271" y="506" width="102" height="97.5375" />';
  const brooch=hasFlower?'꽃 브로치':hasStar?'별 브로치':'';
  const label=equipped?(brooch?'헤드폰과 '+brooch+'를 착용한 토토':'헤드폰을 쓴 토토'):(brooch?brooch+'를 착용한 토토':'토토 기본 모습');
  return '<div class="toto-outfit-stack" style="aspect-ratio:685/768" role="img" aria-label="'+label+'"><svg aria-hidden="true" style="display:block;width:100%;height:100%;grid-area:1/1" viewBox="0 0 685 768"><defs><clipPath id="toto-qa-rear"><rect width="685" height="279"/></clipPath><clipPath id="toto-qa-left"><rect width="320" y="278.8" height="489.2"/></clipPath><clipPath id="toto-qa-right"><rect x="320" width="365" y="278.8" height="489.2"/></clipPath></defs>'+(equipped?rear+far:'')+body+(equipped?near:'')+(hasFlower?flower:hasStar?star:'')+'</svg></div>';
 }
 return `<div class="toto-outfit-stack" style="aspect-ratio:${rig.width}/${rig.height}" role="img" aria-label="토토의 착용 모습">${layers.map(src=>`<img src="${src}" width="${rig.width}" height="${rig.height}" alt="" decoding="async">`).join('')}</div>`;
}
