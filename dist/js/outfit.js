/** Cosmetic state only. Never award inventory or change stage/vehicle state here. */
export const OUTFIT_SLOTS=Object.freeze(['head','neck','brooch']);
export const SLOT_FOR_ITEM=Object.freeze({
 headphones:'head',cap:'head',knit:'head',scarf:'neck',flower:'brooch',star:'brooch'
});
export function emptyOutfit(){return {head:null,neck:null,brooch:null}}
const slotOf=id=>Object.hasOwn(SLOT_FOR_ITEM,id)?SLOT_FOR_ITEM[id]:null;
const owns=(items,id)=>Array.isArray(items)&&items.includes(id);
export function readOutfit(value,legacyHat,items){
 const result=emptyOutfit();
 if(value&&typeof value==='object'&&!Array.isArray(value)){
  for(const slot of OUTFIT_SLOTS){
   const id=Object.hasOwn(value,slot)?value[slot]:null;
   if(id&&slotOf(id)===slot&&owns(items,id))result[slot]=id;
  }
  return result;
 }
 // Historical 'none' displayed headphones as the representative selection.
 // Keep that choice for old saves with an explicit field, not fresh profiles.
 const id=legacyHat==='none'?'headphones':legacyHat,slot=slotOf(id);
 if(slot&&owns(items,id))result[slot]=id;
 return result;
}
// Toggling one slot cannot clear any other slot. An explicitly empty slot stays empty on reload.
export function toggleOutfit(value,id,items){
 const slot=slotOf(id);
 if(!slot||!owns(items,id))return null;
 const outfit=readOutfit(value,undefined,items);
 const removed=outfit[slot]===id;
 outfit[slot]=removed?null:id;
 return {outfit,removed};
}
export function outfitHas(value,id,items){
 const slot=slotOf(id);
 return Boolean(slot&&readOutfit(value,undefined,items)[slot]===id);
}
export function preferredOutfitItem(state){
 const selected=Object.values(readOutfit(state.outfit,undefined,state.items));
 return selected.includes(state.hat)&&state.hat!=='none'?state.hat:(selected.find(Boolean)||'headphones');
}
