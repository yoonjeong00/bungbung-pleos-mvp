// rewards-2 (2026-12): first meeting date, stage reach dates, cumulative ride days, weekly stickers.
// Korean days (UTC+9), Monday weeks, counts never decrease, stickers shown only when parked, demo never records,
// real car counts a ride day only when the real ODO grew the shared distance.
import assert from 'node:assert/strict';
import {initial,load,save,derive,kstDay,kstWeekStart} from '../dist/js/logic.js';
import {advance,takeEvent,completeEvent,stickerCount,enqueue} from '../dist/js/state-machine.js';
import {VehicleProvider,baseline} from '../dist/js/vehicle.js';
import {createLiveConnector} from '../dist/js/vehicle-live.js';
import {DemoSession} from '../dist/js/demo-session.js';
let checks=0;const test=async(name,fn)=>{await fn();checks++;console.log('PASS',name)};
const KST=h=>h*3600000;
// 2026-12-07 is a Monday. Clock is UTC ms; Korean time = UTC+9.
const at=(y,mo,d,h=8,mi=0)=>Date.UTC(y,mo-1,d,h,mi)-KST(9); // given in Korean time
let clock=at(2026,12,7,8);const realNow=Date.now;Date.now=()=>clock;
const L=r=>{globalThis.localStorage={getItem:()=>JSON.stringify(r),setItem(){}};return load()};
const NEW_FIELDS={metAt:null,metAtEstimated:false,stageReachedAt:{},rideDayCount:0,lastRideDay:null,weeklyStickers:0,lastStickerWeek:null};

// ---- 1, 2: fields, defaults, bad values ----
await test('1. New fields: defaults in initial(); old saves load with defaults; load keeps exactly the initial() fields',()=>{
 for(const [k,v] of Object.entries(NEW_FIELDS))assert.deepEqual(initial()[k],v,k);
 const s=L({petName:'토토',onboardingComplete:false,ackStage:1});
 for(const [k,v] of Object.entries(NEW_FIELDS))assert.deepEqual(s[k],v,k);
 assert.deepEqual(Object.keys(s).sort(),Object.keys(initial()).sort());
});
await test('2. Bad values are dropped (negative/decimal/text counts, malformed days, future times, unknown stages)',()=>{
 const s=L({onboardingComplete:false,ackStage:2,pendingGrowthStage:2,rideDayCount:-1,weeklyStickers:'3',lastRideDay:'2026/12/01',lastStickerWeek:'x',
  metAt:clock+KST(48),stageReachedAt:{1:clock-KST(5),2:clock+KST(48),3:clock-KST(1),9:clock,a:clock}});
 assert.equal(s.rideDayCount,0);assert.equal(s.weeklyStickers,0);assert.equal(s.lastRideDay,null);assert.equal(s.lastStickerWeek,null);
 assert.equal(s.metAt,null,'future time dropped (not onboarded → no estimate)');
 assert.deepEqual(s.stageReachedAt,{1:clock-KST(5)},'future, above reached stage, unknown keys dropped');
 assert.equal(L({rideDayCount:1.5}).rideDayCount,0);assert.equal(L({lastRideDay:'2026-12-07'}).lastRideDay,'2026-12-07');
 assert.deepEqual(L({stageReachedAt:[1,2]}).stageReachedAt,{});
});

// ---- 4: first meeting of old pets ----
await test('4. Old pets: first meeting = earliest badge date (estimated), else first open after the update; saved dates kept',()=>{
 const t1=at(2026,11,20),t2=at(2026,11,25);
 let s=L({onboardingComplete:true,badges:['meal','first'],badgeEarnedAt:{meal:t2,first:t1}});
 assert.equal(s.metAt,t1);assert.equal(s.metAtEstimated,true);
 s=L({onboardingComplete:true,badges:[]});assert.equal(s.metAt,clock);assert.equal(s.metAtEstimated,true);
 s=L({onboardingComplete:true,ackStage:1,metAt:t1,metAtEstimated:false});assert.equal(s.metAt,t1);assert.equal(s.metAtEstimated,false);
 s=L({onboardingComplete:false});assert.equal(s.metAt,null);
 s=L({ackStage:2,hat:'cap'});assert.equal(s.onboardingComplete,true);assert.equal(s.metAtEstimated,true,'pre-onboarding saves count as met');
});

// ---- helpers: a car the app can drive (mock unless real given) ----
const car=p=>({...baseline(),...p});
const met=(extra={})=>({...initial(),onboardingComplete:true,metAt:at(2026,12,1),...extra});
const drive=(s,km,{d=null,gear='D'}={})=>advance(s,d,car({gear,odometerKm:10000+km}));

// ---- 5: stage dates ----
await test('5. Stage dates: set when the distance crosses; two stages at once share the time; never overwritten; old passed stages stay empty',()=>{
 let s=met();drive(s,0);clock+=KST(1);const cross=clock;drive(s,2100);
 assert.equal(s.stageReachedAt[2],cross);assert.equal(s.stageReachedAt[3],cross,'300 and 2,000 km crossed together');
 clock+=KST(1);drive(s,2200);assert.equal(s.stageReachedAt[2],cross,'not overwritten');
 const d=derive(car({odometerKm:12200}),s);takeEvent(s,d);completeEvent(s,d);assert.equal(s.stageReachedAt[2],cross,'confirming the scene keeps the crossing time');
 const old=L({onboardingComplete:true,ackStage:3,pendingGrowthStage:3,maxDistanceKm:2500});drive(old,2600);
 assert.equal(old.stageReachedAt[2],undefined);assert.equal(old.stageReachedAt[3],undefined);
});

// ---- 6–9: ride days, Korean days, Monday weeks, stickers ----
await test('6. Ride day: +1 when the shared distance grows; once per day; next day +1; no growth → no count',()=>{
 clock=at(2026,12,8,8);const s=met();let d=drive(s,0);assert.equal(s.rideDayCount,0,'no growth yet');
 d=drive(s,10,{d});assert.equal(s.rideDayCount,1);assert.equal(s.lastRideDay,'2026-12-08');
 clock=at(2026,12,8,18);d=drive(s,25,{d});assert.equal(s.rideDayCount,1,'same day: once');
 d=drive(s,25,{d,gear:'P'});d=drive(s,20,{d});assert.equal(s.rideDayCount,1,'same or lower ODO is not a ride');
 clock=at(2026,12,9,8);d=drive(s,25,{d});assert.equal(s.rideDayCount,1,'next day but no growth (ODO not above max)');
 d=drive(s,40,{d});assert.equal(s.rideDayCount,2,'next day with growth');
 const before=met();drive(before,0);before.onboardingComplete=false;drive(before,50);assert.equal(before.rideDayCount,0,'before the first meeting');
});
await test('7. Korean day boundary: 23:59 and 00:00 KST are different days',()=>{
 assert.equal(kstDay(Date.UTC(2026,11,6,14,59)),'2026-12-06');assert.equal(kstDay(Date.UTC(2026,11,6,15,0)),'2026-12-07');
 const s=met();clock=at(2026,12,9,23,59);let d=drive(s,0);d=drive(s,5,{d});clock=at(2026,12,10,0,0);d=drive(s,10,{d});
 assert.equal(s.rideDayCount,2);assert.equal(s.lastRideDay,'2026-12-10');
});
await test('8. Weeks start on Monday (KST): Sunday 23:59 and Monday 00:00 are different weeks',()=>{
 assert.equal(kstWeekStart(at(2026,12,13,23,59)),'2026-12-07');assert.equal(kstWeekStart(at(2026,12,14,0,0)),'2026-12-14');
 assert.equal(kstWeekStart(at(2026,12,7,0,0)),'2026-12-07');assert.equal(kstWeekStart(at(2027,1,1,12)),'2026-12-28','year boundary');
});
await test('9. Weekly sticker: one per week, next week +1, quiet weeks change nothing, a backwards clock never decreases',()=>{
 const s=met();clock=at(2026,12,7,8);let d=drive(s,0);d=drive(s,10,{d});
 assert.equal(s.weeklyStickers,1);assert.equal(s.lastStickerWeek,'2026-12-07');
 clock=at(2026,12,9,8);d=drive(s,20,{d});assert.equal(s.weeklyStickers,1,'same week');assert.equal(s.rideDayCount,2);
 clock=at(2026,12,28,8);d=drive(s,30,{d});assert.equal(s.weeklyStickers,2,'two quiet weeks: nothing lost, next ride +1');
 clock=at(2026,12,1,8);d=drive(s,40,{d});assert.equal(s.weeklyStickers,2);assert.equal(s.rideDayCount,3,'clock went back: no count');assert.equal(s.lastRideDay,'2026-12-28');
});

// ---- 10: parked only ----
await test('10. Stickers wait while driving and show on P; several weeks → one card "n장", cleared together',()=>{
 // First drive already earned, so its new-badge card (rewards-3, tests/badges.mjs) does not come first.
 const s=met({badges:['first']});clock=at(2026,12,7,8);let d=drive(s,0);d=drive(s,10,{d});
 assert.equal(takeEvent(s,d),null,'driving: no card');assert.deepEqual(s.queuedEvents,['sticker']);
 clock=at(2026,12,14,8);d=drive(s,20,{d});assert.equal(stickerCount(s),2,'two weeks waiting');
 d=advance(s,d,car({gear:'P',odometerKm:10020}));assert.equal(takeEvent(s,d),'sticker');assert.equal(stickerCount(s),2);
 completeEvent(s,d);assert.equal(stickerCount(s),0);assert.equal(s.weeklyStickers,2,'total kept');
 const q={...met(),queuedEvents:['sticker','growth','sticker'],activeEvent:'sticker'};
 assert.deepEqual(L(q).queuedEvents,['sticker','growth','sticker'],'load keeps waiting stickers in order (others de-duplicated)');
 const one={...met(),queuedEvents:[]};enqueue(one,'growth');enqueue(one,'growth');assert.deepEqual(one.queuedEvents,['growth'],'other events still once');
});

// ---- 11: demo never records ----
await test('11. Demo: records:false counts nothing; a demo session never saves the records',()=>{
 const s=met();clock=at(2026,12,7,8);let d=advance(s,null,car({gear:'D',odometerKm:10000}),{records:false});
 advance(s,d,car({gear:'D',odometerKm:10500}),{records:false});assert.equal(s.rideDayCount,0);assert.equal(s.weeklyStickers,0);
 let blob=JSON.stringify(met());globalThis.localStorage={getItem:()=>blob,setItem:(_,v)=>{blob=v}};
 const session=new DemoSession({load,save});let st=session.leave();const savedBefore=blob;
 session.enter(st);d=advance(st,null,car({gear:'D',odometerKm:10000}));advance(st,d,car({gear:'D',odometerKm:10300}));session.checkpoint(st);
 assert.equal(blob,savedBefore,'nothing saved during demo');st=session.leave();assert.equal(st.rideDayCount,0);
});

// ---- 12: real car ----
await test('12. Real car: a ride day needs the real ODO to grow past the anchor; before the meeting/anchor nothing counts',()=>{
 const provider=new VehicleProvider();provider.startLive(false);const conn=createLiveConnector({win:{addEventListener(){}},provider,isLive:()=>true,setTimer:()=>0,clearTimer(){}});
 const pk=(item,value)=>({item,[item]:value,status:'OK',source:item==='odometerKm'?'pleos-sdk':'aaos-car',state:'live',connected:true,supported:true,receivedAt:clock});
 const put=(i,v)=>conn.accept(pk(i,v),{notify:false});
 clock=at(2026,12,7,8);const s={...initial()};put('uxRestricted',true);put('gear','D');put('odometerKm',50000);let d=advance(s,null,provider.value);
 put('odometerKm',50020);d=advance(s,d,provider.value);assert.equal(s.rideDayCount,0,'before the first meeting');
 s.onboardingComplete=true;s.metAt=clock;put('uxRestricted',true);put('odometerKm',50020);d=advance(s,d,provider.value);assert.equal(s.realBaseOdo,50020);assert.equal(s.rideDayCount,0,'anchoring itself is not a ride');
 clock+=5000;put('uxRestricted',true);put('odometerKm',50030);d=advance(s,d,provider.value);assert.equal(s.rideDayCount,1);assert.equal(s.weeklyStickers,1);
 clock+=5000;put('uxRestricted',true);put('odometerKm',52000);d=advance(s,d,provider.value);assert.equal(s.rideDayCount,1,'a not-credited jump is not a new count');
});

// ---- 3, 10, 5 on screen (fake DOM, app layout on mock data) ----
class Element{constructor(){this.innerHTML='';this.textContent='';this.hidden=false;this.listeners={};this.children=[];this.dataset={};this.classes=new Set();this.classList={add:x=>this.classes.add(x),remove:x=>this.classes.delete(x),toggle:(x,on)=>on?this.classes.add(x):this.classes.delete(x)};}addEventListener(t,fn){this.listeners[t]=fn}append(c){this.children.push(c)}remove(){}}
const previewButtons=['home','growth','sticker'].map(p=>Object.assign(new Element(),{dataset:{preview:p}}));
const nodes=new Map(),node=k=>{if(!nodes.has(k))nodes.set(k,new Element());return nodes.get(k)};
globalThis.document={hidden:false,body:node('body'),querySelector:node,querySelectorAll:sel=>sel==='[data-preview]'?previewButtons:[],createElement:()=>new Element(),addEventListener(){}};
globalThis.window={addEventListener(){}};globalThis.location={search:'?android=1&mock=1'};
node('#manual').elements=Object.fromEntries(['gear','ignition','odometerKm','rangeRemainingKm','outsideTempC','tripDistanceKm','tripTimeMin','uxRestricted'].map(k=>[k,{value:''}]));
globalThis.FormData=class{get(){return ''}};
const storage=new Map();globalThis.localStorage={getItem:k=>storage.get(k)||null,setItem:(k,v)=>storage.set(k,v)};
const screen=()=>node('#screen-body').innerHTML;
const press=dataset=>node('#screen-body').listeners.click({target:{closest:()=>({dataset,isConnected:true})}});
await test('3. New pet: "함께 시작하기" saves the real first-meeting date (not estimated) and stage 1 date',async()=>{
 clock=at(2026,12,7,9);storage.clear();await import('../dist/js/hmi-app.js?records-new');
 assert.match(screen(),/우리의 첫 드라이브/);node('#pet-name').value='토토';press({action:'welcome-start'});
 const saved=JSON.parse(storage.get('bungbung-v1'));assert.equal(saved.metAt,clock);assert.equal(saved.metAtEstimated,false);assert.equal(saved.stageReachedAt['1'],clock);
});
await test('10. Sticker card on the parked screen: week-start line, "스티커 n장", cumulative totals only (no streak)',async()=>{
 storage.set('bungbung-v1',JSON.stringify({...met(),rideDayCount:5,weeklyStickers:3,lastStickerWeek:'2026-12-07',queuedEvents:['sticker','sticker'],vehicleSnapshot:baseline()}));
 await import('../dist/js/hmi-app.js?records-sticker');
 const html=screen();assert.match(html,/이번 주도 같이 출발!/);assert.match(html,/스티커 2장/);assert.match(html,/지금까지 모은 스티커 3장/);assert.match(html,/함께 달린 날 5일/);
 assert.doesNotMatch(html,/연속/);
 press({action:'confirm'});assert.doesNotMatch(screen(),/주간 스티커/);assert.deepEqual(JSON.parse(storage.get('bungbung-v1')).queuedEvents,[]);
});
await test('5. Growth record: dates for recorded stages, "날짜 기록 전" for stages passed before, nothing for future; first-meeting line',async()=>{
 const t1=at(2026,11,20),t2=at(2026,12,3);
 storage.set('bungbung-v1',JSON.stringify({...met(),metAt:t1,metAtEstimated:true,ackStage:3,pendingGrowthStage:3,maxDistanceKm:2100,stageReachedAt:{2:t2},vehicleSnapshot:{...baseline(),odometerKm:12100}}));
 await import('../dist/js/hmi-app.js?records-growth');press({page:'growth'});const html=screen();
 const D=t=>new Date(t).toLocaleDateString('ko-KR');
 assert.ok(html.includes(`${D(t1)}부터 함께 기록`),'estimated first meeting is labelled as such');
 assert.ok(html.includes(`<small class="stage-date">${D(t2)}</small>`),'stage 2 date');
 assert.equal((html.match(/날짜 기록 전/g)||[]).length,2,'stages 1 and 3 passed before the update');
 assert.doesNotMatch(html,/연속/);
});
await test('14. Demo preview "주간 스티커" (button and recording key 9): example card only; real stickers, ride days and the save never change',async()=>{
 const real={...met(),rideDayCount:7,lastRideDay:'2026-12-07',weeklyStickers:2,lastStickerWeek:'2026-12-07',queuedEvents:[],vehicleSnapshot:baseline()};
 storage.set('bungbung-v1',JSON.stringify(real));await import('../dist/js/hmi-app.js?records-preview');
 const before=storage.get('bungbung-v1');assert.doesNotMatch(screen(),/주간 스티커/,'no sticker waiting: the real screen has no card');
 previewButtons.find(b=>b.dataset.preview==='sticker').onclick();
 const html=screen();assert.match(html,/이번 주도 같이 출발!/);assert.match(html,/스티커 1장/);assert.match(html,/지금까지 모은 스티커 5장/);assert.match(html,/함께 달린 날 23일/);assert.doesNotMatch(html,/연속/);
 assert.equal(storage.get('bungbung-v1'),before,'opening the preview saves nothing');
 press({action:'confirm'});assert.doesNotMatch(screen(),/주간 스티커/);assert.equal(storage.get('bungbung-v1'),before,'closing the preview saves nothing');
 node('#demo-return').onclick();const after=JSON.parse(storage.get('bungbung-v1'));
 for(const k of ['rideDayCount','lastRideDay','weeklyStickers','lastStickerWeek','queuedEvents'])assert.deepEqual(after[k],real[k],k+' unchanged after returning');
 assert.doesNotMatch(screen(),/주간 스티커/,'back to my Toto: no sticker card');
});
Date.now=realNow;
console.log(`${checks} reward record checks passed (fields, bad values, first meeting, stage dates, ride days, KST days/weeks, stickers, parked only, demo, real car, sticker preview)`);
