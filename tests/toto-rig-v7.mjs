import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
import {RIG_STAGES,RIG_POSE_LABELS,rigLayers,rigPreview,isRigReview,situationPose} from '../dist/js/toto-rig.js';
import {TOTO_RIGS} from '../dist/js/toto-rigs-data.js';
const stages=Object.keys(RIG_STAGES).map(Number),poses=Object.keys(RIG_POSE_LABELS),items=['headphones','cap','knit','scarf','flower','star','bowl'];
const root=new URL('../dist/',import.meta.url);
let count=0;
for(const stage of stages)for(const pose of poses){
 const name=RIG_STAGES[stage]+'_'+pose,r=TOTO_RIGS[name];
 assert.deepEqual(r,JSON.parse(readFileSync(new URL('hmi-assets/toto/rigs/'+name+'.json',root))));
 assert.equal(r.layers.filter(l=>l.kind==='character').length,3);
 for(const src of [...r.layers.map(l=>l.src),...Object.values(r.noscarf||{})]){
  assert.ok(existsSync(new URL(src,root)),src);
  const b=readFileSync(new URL(src,root));assert.equal(b.readUInt32BE(12),0x49484452);assert.ok([4,6].includes(b[25]),src+' PNG must include alpha');
 }
 for(const head of [null,'headphones','cap','knit'])for(const neck of [null,'scarf'])for(const brooch of [null,'flower','star']){
  const wear={head,neck,brooch};const before=structuredClone(wear);
  const {layers,scarfSuppressed}=rigLayers(stage,pose,wear,items);
  assert.deepEqual(wear,before);assert.equal(scarfSuppressed,stage===1&&neck==='scarf');
  assert.ok(layers.every((l,i)=>!i||l.order>=layers[i-1].order));
  const ids=layers.map(l=>l.id);
  for(const id of ['character_body','character_head','character_ears'])assert.ok(ids.includes(id));
  assert.equal(ids.includes('muffler_front'),stage!==1&&neck==='scarf');
  assert.equal(ids.includes('beret_front'),head==='cap');
  assert.equal(ids.includes('knit_front'),head==='knit');
  assert.equal(ids.includes('flower_front'),brooch==='flower');
  assert.equal(ids.includes('star_front'),brooch==='star');
  assert.equal(ids.includes('bowl_front'),false);
  assert.equal(layers.filter(l=>l.kind==='character'&&l.src.includes('_noscarf')).length,stage!==1&&neck==='scarf'?3:0);
  if(head==='headphones')assert.ok(ids.indexOf('character_head')<ids.indexOf('headphones_back')&&ids.indexOf('headphones_back')<ids.indexOf('character_ears')&&ids.indexOf('character_ears')<ids.indexOf('headphones_front'));
  if(stage!==1&&neck)assert.ok(ids.indexOf('muffler_front')<ids.indexOf('character_head'));
  assert.match(rigPreview(stage,pose,wear,items),new RegExp('data-toto-stage="'+RIG_STAGES[stage]+'"'));
  const noOwned=rigLayers(stage,pose,wear,[]);assert.equal(noOwned.layers.length,3);
  const bowl=rigLayers(stage,pose,wear,items,{floorBowl:true}).layers.find(l=>l.item==='bowl');assert.ok(bowl);assert.ok(bowl.x+bowl.width<=r.canvas.width);assert.equal(bowl.x,stage===3?441:r.layers.find(l=>l.item==='bowl').x);
  assert.equal(rigLayers(stage,pose,wear,[],{floorBowl:true}).layers.filter(l=>l.item==='bowl').length,0);
  count++;
 }
}
assert.equal(Object.keys(TOTO_RIGS).length,24);
assert.equal(rigLayers(0,'base',{},items),null);
assert.equal(rigLayers(1,'invalid',{},items),null);
assert.equal(situationPose('happy'),'full');
assert.equal(isRigReview('?android=1&totoRigReview=1'),false);
assert.equal(isRigReview('?android=1&mock=1&totoRigReview=1'),true);
assert.equal(isRigReview('?mock=1&totoMotionReview=1&totoRigReview=1'),false);
console.log('PASS PR #27 source parity, true alpha, '+count+' combinations, exact layer order, no mutation, noscarf switch, owned-only, optional floor item and stage/QA separation');
