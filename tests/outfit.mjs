import assert from 'node:assert/strict';
import {emptyOutfit,readOutfit,toggleOutfit,preferredOutfitItem} from '../dist/js/outfit.js';
import {outfitLayers,outfitPreview} from '../dist/js/outfit-art.js';
import {initial,load,save} from '../dist/js/logic.js';
import {DemoSession} from '../dist/js/demo-session.js';

const store=new Map();
globalThis.localStorage={getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,v)};
const initialSave=initial();
const {outfit:unused,...old}=initialSave;
const wear={head:'headphones',neck:'scarf',brooch:'flower'};
assert.deepEqual(load().outfit,emptyOutfit(),'fresh pet starts with separate empty slots');
store.set('bungbung-v1',JSON.stringify({...old,hat:'scarf',badges:['time']}));
const s=load();assert.deepEqual(s.outfit,{head:null,neck:'scarf',brooch:null});
assert.ok(s.items.includes('flower'),'legacy owned badge recovers flower before validating garments');
assert.deepEqual(readOutfit(undefined,'none',s.items),{head:'headphones',neck:null,brooch:null});
assert.deepEqual(readOutfit({head:'scarf',neck:'flower',brooch:'star'},'cap',s.items),emptyOutfit(),'no cross-slot, unowned, or legacy override');
assert.equal(toggleOutfit(s.outfit,'bowl',[...s.items,'bowl']),null);
assert.equal(toggleOutfit(s.outfit,'star',s.items),null);
s.outfit=toggleOutfit(s.outfit,'headphones',s.items).outfit;
s.outfit=toggleOutfit(s.outfit,'flower',s.items).outfit;
assert.deepEqual(s.outfit,wear);
assert.equal(preferredOutfitItem(s),'scarf');
save(s);assert.deepEqual(load().outfit,wear);
const swapped=toggleOutfit(wear,'cap',s.items).outfit;
assert.deepEqual(swapped,{...wear,head:'cap'});
const remove=toggleOutfit(swapped,'cap',s.items);
assert.equal(remove.removed,true);assert.deepEqual(remove.outfit,{...wear,head:null});
save({...s,hat:'cap',outfit:remove.outfit});
assert.deepEqual(load().outfit,remove.outfit,'explicit removal wins over the legacy alias');
const session=new DemoSession({load,save});
const orig=store.get('bungbung-v1');
session.enter(load());session.checkpoint({...s,outfit:emptyOutfit()});
assert.equal(store.get('bungbung-v1'),orig,'preview does not change real outfits');
assert.deepEqual(session.leave().outfit,remove.outfit);

const rig={width:512,height:512,body:'hmi-assets/test/toto.png',parts:{
 headphones:{back:'hmi-assets/test/band.png',front:'hmi-assets/test/cups.png'},
 scarf:{back:'hmi-assets/test/neck-back.png',front:'hmi-assets/test/knot.png'},
 flower:{front:'hmi-assets/test/flower.png'},
}};
assert.equal(outfitPreview(1,wear,s.items),'','unapproved or absent stage art never adds a broken frame');
assert.equal(outfitLayers({...rig,parts:{...rig.parts,flower:null}},wear,s.items),null);
assert.equal(outfitLayers({...rig,body:'hmi-assets/../bad.png'},wear,s.items),null);
assert.deepEqual(outfitLayers(rig,wear,s.items),[
 'hmi-assets/test/band.png','hmi-assets/test/neck-back.png','hmi-assets/test/toto.png',
 'hmi-assets/test/cups.png','hmi-assets/test/knot.png','hmi-assets/test/flower.png',
]);
assert.match(outfitPreview(1,wear,s.items,{1:rig}),/aspect-ratio:512\/512/);
console.log('PASS legacy migration, layered slot save/reopen, removal, ownership, no-save preview and rear/body/front order');
