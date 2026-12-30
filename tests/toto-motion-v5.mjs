import assert from 'node:assert/strict';
import {existsSync,readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {POSES} from '../dist/js/toto-motion-poses.js';
import {isMotionReview,motionLayers,motionPreview,MOTION_REVIEW_ITEMS} from '../dist/js/toto-motion-review.js';
assert.equal(isMotionReview('?mock=1&totoMotionReview=1'),true);
for(const q of ['', '?android=1&totoMotionReview=1','?mock=1&totoMotionReview=1&flowerReview=1']) assert.equal(isMotionReview(q),false);
let count=0;
for(const p of POSES){
 assert.equal(createHash('sha256').update(readFileSync(new URL('../dist/'+p.body,import.meta.url))).digest('hex'),p.sha256);
 for(const head of [null,'headphones','cap','knit'])for(const neck of [null,'scarf'])for(const brooch of [null,'flower','star']){
  const {layers}=motionLayers(p.sheet,p.pose,{head,neck,brooch},MOTION_REVIEW_ITEMS);
  const ids=layers.map(x=>x.id), body=ids.indexOf('body');
  assert.equal(body,head==='headphones'?3:0);
  if(head==='headphones')assert.deepEqual(ids.slice(0,3),['band','left','right']);
  if(head==='headphones'&&p.fit.contactLeft)assert.deepEqual(ids.slice(body+1,body+3),['contactLeft','contactRight']);
  if(head==='knit'){
   const k=layers.find(l=>l.id==='knit');
   assert.equal(k.clip,'knit-front');
   assert.equal(k.src,p.fit.knit.src);
   assert.equal(k.x,p.fit.knit.x);
   assert.equal(k.w,p.fit.knit.w);
   assert.equal(k.h,p.fit.knit.h);
   assert.equal(k.y,p.fit.knit.y+Math.round(k.h*.075));
   assert.match(motionPreview(p.sheet,p.pose,{head,neck,brooch},MOTION_REVIEW_ITEMS),/clip-path="url\(#toto-knit-front-cuff\)"/);
  } else assert.ok(!motionPreview(p.sheet,p.pose,{head,neck,brooch},MOTION_REVIEW_ITEMS).includes('toto-knit-front-cuff'));
  if(brooch)assert.equal(ids.at(-1),brooch);
  if(neck)assert.ok(ids.includes('scarf'));
  assert.ok(layers.every(l=>existsSync(new URL('../dist/'+l.src,import.meta.url))));
  assert.match(motionPreview(p.sheet,p.pose,{head,neck,brooch},MOTION_REVIEW_ITEMS),/toto-motion-stack/);
  count++;
 }
}
assert.equal(count,288);
assert.deepEqual(motionLayers(1,'neutral',{head:'knit',neck:'scarf',brooch:'star'},['scarf']).layers.map(x=>x.id),['body','scarf']);
assert.equal(motionPreview(3,'neutral',{},MOTION_REVIEW_ITEMS),'');
console.log('PASS 288 combinations, original hashes, z-order, ownership, missing pose fallback and explicit mock gate');
