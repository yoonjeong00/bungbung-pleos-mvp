// rewards-1 (2026-12): badge book count/date, locked badge strip, star/knit allowed, cold-day reward = knit hat.
// Save format unchanged: no new saved fields; only item ids and the wearable list grow.
import assert from 'node:assert/strict';
import {initial,load,derive} from '../dist/js/logic.js';
import {advance} from '../dist/js/state-machine.js';
import {baseline} from '../dist/js/vehicle.js';
let checks=0;const test=async(name,fn)=>{await fn();checks++;console.log('PASS',name)};
const L=r=>{globalThis.localStorage={getItem:()=>JSON.stringify(r),setItem(){}};return load()};

await test('star and knit are allowed items and wearable; unknown ones are still dropped',()=>{
 const s=L({...initial(),onboardingComplete:true,items:['headphones','cap','scarf','star','knit','crown'],hat:'knit'});
 assert.ok(s.items.includes('star'));assert.ok(s.items.includes('knit'));assert.equal(s.items.includes('crown'),false);
 assert.equal(s.hat,'knit');assert.equal(L({...initial(),hat:'star'}).hat,'star');assert.equal(L({...initial(),hat:'crown'}).hat,'none');
});
await test('Older pets with the cold badge get the knit hat on load; others do not',()=>{
 const withCold=L({...initial(),onboardingComplete:true,badges:['first','cold'],items:['headphones','cap','scarf']});
 assert.ok(withCold.items.includes('knit'));
 const without=L({...initial(),onboardingComplete:true,badges:['first'],items:['headphones','cap','scarf']});
 assert.equal(without.items.includes('knit'),false);
 assert.ok(L({...initial(),badges:['meal']}).items.includes('bowl'),'meal → bowl still works');
});
await test('Earning the cold badge now gives the knit hat once (scarf stays the default item)',()=>{
 const s=initial();const car=p=>({...baseline(),...p});
 advance(s,derive(car(),s),car({gear:'D',tripDistanceKm:1,outsideTempC:-3}),{now:5});
 assert.ok(s.badges.includes('cold'));assert.equal(s.items.filter(x=>x==='knit').length,1);assert.equal(s.items.filter(x=>x==='scarf').length,1);
 advance(s,null,car({gear:'D',tripDistanceKm:2,outsideTempC:-5}),{now:6});assert.equal(s.items.filter(x=>x==='knit').length,1);
});
await test('Save format unchanged: load returns exactly the same fields as initial()',()=>{
 assert.deepEqual(Object.keys(L({...initial(),badges:['cold']})).sort(),Object.keys(initial()).sort());
});

// ---- HMI (fake DOM, app layout on mock data) ----
class Element{constructor(){this.innerHTML='';this.textContent='';this.hidden=false;this.listeners={};this.children=[];this.dataset={};this.classes=new Set();this.classList={add:x=>this.classes.add(x),remove:x=>this.classes.delete(x),toggle:(x,on)=>on?this.classes.add(x):this.classes.delete(x)};}addEventListener(t,fn){this.listeners[t]=fn}append(c){this.children.push(c)}remove(){}}
const nodes=new Map(),node=k=>{if(!nodes.has(k))nodes.set(k,new Element());return nodes.get(k)};
globalThis.document={hidden:false,body:node('body'),querySelector:node,querySelectorAll:()=>[],createElement:()=>new Element(),addEventListener(){}};
globalThis.window={addEventListener(){}};globalThis.location={search:'?android=1&mock=1'};
node('#manual').elements=Object.fromEntries(['gear','ignition','odometerKm','rangeRemainingKm','outsideTempC','tripDistanceKm','tripTimeMin','uxRestricted'].map(k=>[k,{value:''}]));
globalThis.FormData=class{get(){return ''}};
const earnedAt=new Date(2026,10,24,9,0).getTime();
const saved={...initial(),onboardingComplete:true,badges:['first','meal'],badgeEarnedAt:{first:earnedAt},items:['headphones','cap','scarf','bowl'],vehicleSnapshot:{...baseline()}};
const storage=new Map([['bungbung-v1',JSON.stringify(saved)]]);globalThis.localStorage={getItem:k=>storage.get(k)||null,setItem:(k,v)=>storage.set(k,v)};
await import('../dist/js/hmi-app.js?rewards');
const screen=()=>node('#screen-body').innerHTML;
const press=dataset=>node('#screen-body').listeners.click({target:{closest:()=>({dataset,isConnected:true})}});
await test('Growth page badge strip: badges not earned look locked',()=>{
 press({page:'growth'});const html=screen();
 assert.match(html,/data-badge="first" class="" aria-label="첫 드라이브"/,'earned: normal');
 assert.match(html,/data-badge="grow" class="badge-locked" aria-label="첫 성장 · 잠김"/,'not earned: locked');
 assert.equal((html.match(/badge-locked/g)||[]).length,1,'only the one not earned (first, meal earned; grow not)');
});
await test('Badge book: total comes from the badge list, earned date shown when saved',()=>{
 press({badge:'first'});let html=screen();
 assert.match(html,/획득한 배지 <b>2 \/ 15<\/b>/);
 assert.match(html,new RegExp('획득 완료 · '+new Date(earnedAt).toLocaleDateString('ko-KR').replace(/\./g,'\\.')));
 press({badge:'meal'});html=screen();assert.match(html,/획득 완료<\/span>/,'no date saved → no date shown');
 // rewards-3: "1만 km의 추억" is the 10,000 km badge now; no badge is "준비 중".
 press({badge:'mileage'});assert.match(screen(),/함께 10,000km 달리기/);assert.doesNotMatch(screen(),/badge-mileage\.webp/);assert.doesNotMatch(screen(),/준비 중/);
});
await test('Closet: star stays locked until earned (no source yet)',()=>{
 press({page:'closet'});assert.match(screen(),/data-item="star"[^>]*>[\s\S]*?별 브로치<\/span><span class="item-state"><svg/);
});
console.log(`${checks} reward checks passed (badge book, locked strip, star/knit allowed, cold → knit, save format unchanged)`);
