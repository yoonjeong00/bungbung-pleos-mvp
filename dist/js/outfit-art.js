import {OUTFIT_SLOTS,readOutfit} from './outfit.js?v=20261216-outfit';

// Add a rig only once the designer approves the neutral frame for that EXISTING stage ID.
// Reference-sheet indices are not saved stage IDs. No provisional images are linked.
export const OUTFIT_RIGS=Object.freeze({});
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
 return `<div class="toto-outfit-stack" style="aspect-ratio:${rig.width}/${rig.height}" role="img" aria-label="토토의 착용 모습">${layers.map(src=>`<img src="${src}" width="${rig.width}" height="${rig.height}" alt="" decoding="async">`).join('')}</div>`;
}
