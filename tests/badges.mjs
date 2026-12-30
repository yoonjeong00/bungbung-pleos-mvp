// rewards-3 (2026-12): new badges — days together (30·100·365 from the first meeting, meeting day = day 1),
// distance milestones (1,000·3,000·4,000·5,000·10,000 km), weather (hot · rain · night) — and the parked "새 배지" card.
// Allowed lists, old saves, demo never records, real car counts real ODO growth only, every badge is drawn.
import assert from 'node:assert/strict';
import {existsSync,readFileSync} from 'node:fs';
import {initial,load,save,dayNumber,DAY_BADGES,DISTANCE_BADGES,ANNOUNCED_BADGES,BADGE_ITEMS} from '../dist/js/logic.js';
import {advance,takeEvent,completeEvent} from '../dist/js/state-machine.js';
import {VehicleProvider,baseline} from '../dist/js/vehicle.js';
import {createLiveConnector} from '../dist/js/vehicle-live.js';
import {DemoSession} from '../dist/js/demo-session.js';
import {badgeArt,crops,BADGE_FRAME,NEW_BADGE_ART,isBadgeArtReview} from '../dist/js/hmi-art.js';
let checks=0;const test=async(name,fn)=>{await fn();checks++;console.log('PASS',name)};
const H=h=>h*3600000,DAY=H(24);
const at=(y,mo,d,h=8,mi=0)=>Date.UTC(y,mo-1,d,h,mi)-H(9); // given in Korean time
let clock=at(2026,12,9,8);const realNow=Date.now;Date.now=()=>clock;
const L=r=>{globalThis.localStorage={getItem:()=>JSON.stringify(r),setItem(){}};return load()};
const car=p=>({...baseline(),...p});
const met=(extra={})=>({...initial(),onboardingComplete:true,metAt:at(2026,12,1),...extra});
const ALL=['first','meal','grow',...DAY_BADGES.map(x=>x[1]),...DISTANCE_BADGES.map(x=>x[1]),'cold','hot','rain','night'];
const NEW=ALL.filter(id=>!['first','meal','grow','cold'].includes(id));

// ---- allowed lists, save → load, old saves ----
await test('Allowed list: all 15 badges, their dates and reward items survive save → load; unknown ones are dropped',()=>{
 assert.equal(ALL.length,15);assert.equal(new Set(ALL).size,15);
 let blob='';globalThis.localStorage={getItem:()=>blob,setItem:(_,v)=>{blob=v}};
 const s=met({badges:[...ALL,'bogus'],badgeEarnedAt:Object.fromEntries(ALL.map((id,i)=>[id,clock-i*DAY])),items:['headphones','cap','scarf','bowl','knit','flower','star']});
 save(s);const r=load();
 assert.deepEqual(r.badges,ALL,'every badge kept, unknown dropped');
 for(const id of ALL)assert.equal(r.badgeEarnedAt[id],s.badgeEarnedAt[id],id+' date kept');
 for(const item of ['bowl','knit','flower','star'])assert.ok(r.items.includes(item),item+' kept');
 assert.equal(L({badges:['time']}).badges[0],'time','"함께한 시간" id is now the day-30 badge and is allowed');
});
await test('Old saves: newBadges defaults to [], is filtered (owned, announced kinds, once), and keeps the card in step',()=>{
 let s=L({onboardingComplete:true,badges:['first','cold']});
 assert.deepEqual(s.newBadges,[],'old pets: no card for badges they already had');assert.ok(!s.queuedEvents.includes('badge'));
 s=L({onboardingComplete:true,badges:['first','meal','km1000','rain'],newBadges:['km1000','km1000','meal','night','bogus','rain'],queuedEvents:['growth']});
 assert.deepEqual(s.newBadges,['km1000','rain'],'owned and announced only, no duplicates (meal has its own scene)');
 assert.deepEqual(s.queuedEvents,['growth','badge'],'a waiting badge always has its card');
 s=L({onboardingComplete:true,badges:['first'],newBadges:[],queuedEvents:['badge','growth'],activeEvent:'badge'});
 assert.equal(s.activeEvent,null);assert.deepEqual(s.queuedEvents,['growth'],'no badge waiting → no empty card');
 s=L({onboardingComplete:true,badges:['first','night'],newBadges:['first','night'],activeEvent:'badge',queuedEvents:['badge']});
 assert.equal(s.activeEvent,'badge');assert.deepEqual(s.queuedEvents,[],'card on screen is not queued twice');
 s=L({onboardingComplete:true,badges:['time','night'],items:[]});
 assert.ok(s.items.includes('flower')&&s.items.includes('star'),'day 30 → flower brooch, night drive → star brooch filled in');
});

// ---- days together ----
await test('Days together: Korean dates, the first-meeting day is day 1',()=>{
 const m=at(2026,11,1,23,30);
 assert.equal(dayNumber(m,at(2026,11,1,23,59)),1);assert.equal(dayNumber(m,at(2026,11,2,0,5)),2,'Korean midnight starts day 2');
 assert.equal(dayNumber(at(2026,11,1,8),at(2026,11,1,23)),1,'same Korean date (UTC date differs) → day 1');
 assert.equal(dayNumber(m,m+29*DAY),30);assert.equal(dayNumber(m,m+99*DAY),100);assert.equal(dayNumber(m,m+364*DAY),365);
});
await test('Days 30 · 100 · 365: given on that day without driving (parked), with the flower brooch on day 30; estimated dates too',()=>{
 const m=at(2026,11,1,10),s=met({metAt:m});const park=()=>advance(s,null,car({gear:'P',odometerKm:10000}));
 clock=m+28*DAY;park();assert.ok(!s.badges.includes('time'),'day 29: not yet');
 clock=m+29*DAY;park();assert.ok(s.badges.includes('time'));assert.ok(s.items.includes('flower'),'day 30 reward');assert.deepEqual(s.newBadges,['time']);
 clock=m+98*DAY;park();assert.ok(!s.badges.includes('days100'));
 clock=m+99*DAY;park();assert.ok(s.badges.includes('days100'));
 clock=m+364*DAY;park();assert.ok(s.badges.includes('days365'));
 assert.equal(s.badgeEarnedAt.days365,clock);
 clock=m+400*DAY;park();clock=m+10*DAY;park();assert.equal(s.badges.length,3,'clock going back never removes or repeats');
 // Old pet: first meeting estimated from the earliest badge → same rule.
 clock=at(2026,12,9,8);const old=L({onboardingComplete:true,badges:['first'],badgeEarnedAt:{first:at(2026,8,1)}});
 assert.equal(old.metAtEstimated,true);advance(old,null,car({gear:'P',odometerKm:10000}));
 assert.ok(old.badges.includes('time')&&old.badges.includes('days100')&&!old.badges.includes('days365'));
 assert.deepEqual(old.newBadges,['time','days100'],'both on one card');
 // Not before the first meeting, never in a demo session.
 const fresh={...initial()};advance(fresh,null,car({gear:'P'}));assert.deepEqual(fresh.badges,[]);
 const demo=met({metAt:at(2026,8,1)});advance(demo,null,car({gear:'P'}),{records:false});assert.deepEqual(demo.badges,[]);
});

// ---- distance ----
await test('Distance 1,000 · 3,000 · 4,000 · 5,000 · 10,000 km: when the shared distance grows past it; several → one card',()=>{
 clock=at(2026,12,9,8);const s=met();let d=null;const go=km=>{d=advance(s,d,car({gear:'D',odometerKm:10000+km,tripDistanceKm:1}))};
 go(999);assert.ok(!s.badges.some(id=>id.startsWith('km')));
 go(1000);assert.ok(s.badges.includes('km1000'));
 go(5200);for(const id of ['km3000','km4000','km5000'])assert.ok(s.badges.includes(id),id);assert.ok(!s.badges.includes('mileage'));
 go(10000);assert.ok(s.badges.includes('mileage'),'"1만 km의 추억" is the 10,000 km badge');
 assert.equal(s.queuedEvents.filter(x=>x==='badge').length,1,'one card however many');
 // Old pet already past milestones: nothing on opening; all at the next real growth.
 const old=met({maxDistanceKm:12000,badges:['first']});d=advance(old,null,car({gear:'P',odometerKm:22000}));
 assert.ok(!old.badges.includes('km1000'),'distance did not grow → no badge yet');
 d=advance(old,d,car({gear:'D',odometerKm:22001,tripDistanceKm:1}));
 assert.deepEqual(old.newBadges,['km1000','km3000','km4000','km5000','mileage']);
 // Demo: none.
 const demo=met();advance(demo,null,car({gear:'D',odometerKm:12000,tripDistanceKm:1}),{records:false});assert.ok(!demo.badges.includes('km1000'));
});
await test('Real car: distance badges only from real ODO growth past the anchor; a jump is not credited',()=>{
 const run=(carryKm,steps)=>{
  const provider=new VehicleProvider();provider.startLive(false);
  const conn=createLiveConnector({win:{addEventListener(){}},provider,isLive:()=>true,setTimer:()=>0,clearTimer(){}});
  const put=(item,value)=>conn.accept({item,[item]:value,status:'OK',source:item==='odometerKm'?'pleos-sdk':'aaos-car',state:'live',connected:true,supported:true,receivedAt:clock},{notify:false});
  const s=met({maxDistanceKm:carryKm,badges:['first']});let d=null;
  for(const odo of steps){clock+=5000;put('uxRestricted',true);put('gear','D');put('odometerKm',odo);d=advance(s,d,provider.value)}
  return s;
 };
 let s=run(995,[50000,50000]);assert.equal(s.realBaseOdo,50000);assert.ok(!s.badges.includes('km1000'),'anchoring adds nothing');
 s=run(995,[50000,50010]);assert.equal(s.maxDistanceKm,1005);assert.ok(s.badges.includes('km1000'),'real ODO grew past 1,000 km');
 s=run(995,[50000,51600]);assert.ok(!s.badges.includes('km1000'),'a 1,600 km jump is not credited, so no badge');
});

// ---- weather ----
await test('Weather: hot (≥30°), rain (wiper on), night (headlight, star brooch) only while moving; never in demo',()=>{
 const move=(p,o)=>{const s=met({badges:['first']});advance(s,null,car({gear:'D',odometerKm:10010,tripDistanceKm:10,...p}),o);return s};
 assert.ok(move({outsideTempC:30}).badges.includes('hot'));assert.ok(!move({outsideTempC:29}).badges.includes('hot'));
 assert.ok(move({wiperState:'LOW'}).badges.includes('rain'));assert.ok(move({wiperState:'INT'}).badges.includes('rain'));assert.ok(!move({wiperState:'OFF'}).badges.includes('rain'));
 const night=move({headlightOn:true});assert.ok(night.badges.includes('night'));assert.ok(night.items.includes('star'),'night drive → star brooch');
 const parked=met();advance(parked,null,car({gear:'P',outsideTempC:33,wiperState:'HIGH',headlightOn:true}));
 assert.deepEqual(parked.badges,[],'parked: no weather badge');
 const demo=move({outsideTempC:33,wiperState:'LOW',headlightOn:true},{records:false});
 assert.deepEqual(demo.badges.filter(id=>['hot','rain','night'].includes(id)),[],'demo: no weather badge');
 const none=met();advance(none,null,car({gear:'D',odometerKm:10010,tripDistanceKm:10,outsideTempC:null,wiperState:null,headlightOn:null}));
 assert.deepEqual(none.badges,['first'],'values missing → no weather badge');
});

// ---- the parked card ----
await test('Card: badges earned while driving wait; shown once parked on one card; first and cold included, meal/grow not',()=>{
 // Already a child with this week's sticker, so only the badge card waits.
 clock=at(2026,12,9,8);const s=met({ackStage:2,pendingGrowthStage:2,lastRideDay:'2026-12-09',lastStickerWeek:'2026-12-07'});let d=advance(s,null,car({gear:'D',odometerKm:11000,tripDistanceKm:5,outsideTempC:-2,headlightOn:true}));
 assert.deepEqual(s.newBadges,['km1000','first','night','cold']);assert.deepEqual(s.queuedEvents,['badge']);
 assert.equal(takeEvent(s,d),null,'driving: no card');
 d=advance(s,d,car({gear:'P',odometerKm:11000}));assert.equal(takeEvent(s,d),'badge');
 completeEvent(s,d);assert.deepEqual(s.newBadges,[]);assert.equal(s.activeEvent,null);
 for(const id of ['meal','grow'])assert.ok(!ANNOUNCED_BADGES.includes(id),id+' has its own scene');
 for(const id of ['first','cold',...NEW])assert.ok(ANNOUNCED_BADGES.includes(id),id+' is announced');
 assert.deepEqual(Object.keys(BADGE_ITEMS).sort(),['cold','meal','night','time']);
});
await test('Demo session: badges are never saved and no card is queued for the real pet',()=>{
 let blob=JSON.stringify(met());globalThis.localStorage={getItem:()=>blob,setItem:(_,v)=>{blob=v}};
 const session=new DemoSession({load,save});let st=session.leave();const before=blob;
 session.enter(st);advance(st,null,car({gear:'D',odometerKm:21000,tripDistanceKm:5,outsideTempC:35,headlightOn:true}),{records:false});session.checkpoint(st);
 assert.deepEqual(st.newBadges,[],'no card in demo');assert.equal(blob,before,'nothing saved');
 st=session.leave();assert.deepEqual(st.badges,[]);assert.deepEqual(st.newBadges,[]);
});

// ---- on screen (fake DOM, app layout on mock data) ----
class Element{constructor(){this.innerHTML='';this.textContent='';this.hidden=false;this.listeners={};this.children=[];this.dataset={};this.classes=new Set();this.classList={add:x=>this.classes.add(x),remove:x=>this.classes.delete(x),toggle:(x,on)=>on?this.classes.add(x):this.classes.delete(x)};}addEventListener(t,fn){this.listeners[t]=fn}append(c){this.children.push(c)}remove(){}}
const previewButtons=['badges','newbadge'].map(p=>Object.assign(new Element(),{dataset:{preview:p}}));
const nodes=new Map(),node=k=>{if(!nodes.has(k))nodes.set(k,new Element());return nodes.get(k)};
globalThis.document={hidden:false,body:node('body'),querySelector:node,querySelectorAll:sel=>sel==='[data-preview]'?previewButtons:[],createElement:()=>new Element(),addEventListener(){}};
globalThis.window={addEventListener(){}};globalThis.location={search:'?android=1&mock=1'};
node('#manual').elements=Object.fromEntries(['gear','ignition','odometerKm','rangeRemainingKm','outsideTempC','tripDistanceKm','tripTimeMin','uxRestricted'].map(k=>[k,{value:''}]));
globalThis.FormData=class{get(){return ''}};
const storage=new Map();globalThis.localStorage={getItem:k=>storage.get(k)||null,setItem:(k,v)=>storage.set(k,v)};
const screen=()=>node('#screen-body').innerHTML;
const press=dataset=>node('#screen-body').listeners.click({target:{closest:()=>({dataset,isConnected:true})}});
const dist=src=>new URL('../dist/'+src,import.meta.url);

await test('All 15 badges have art assets; the nine new files use true-alpha PNG headers',()=>{
 assert.ok(existsSync(dist(BADGE_FRAME)),'generic fallback remains in the package');
 assert.equal(NEW_BADGE_ART.length,9);
 for(const id of ALL){
  const src=badgeArt(id).match(/src="([^"]+)"/)[1];
  assert.ok(existsSync(dist(src)),id+': '+src);
  if(crops['badge-'+id])assert.match(src,/\.webp$/);
  else{
   assert.equal(src,`hmi-assets/badges/badge-${id}.png`);
   const img=readFileSync(dist(src));
   assert.equal(img.readUInt32BE(16),432);assert.equal(img.readUInt32BE(20),432);assert.equal(img[25],6);
  }
 }
 assert.throws(()=>badgeArt('bogus'));
});
await test('Normal mode: unearned pictures are absent from the growth strip, badge grid and selected detail',async()=>{
 clock=at(2026,12,9,8);storage.set('bungbung-v1',JSON.stringify({...met(),badges:['first','km1000'],badgeEarnedAt:{km1000:at(2026,12,5)},vehicleSnapshot:baseline()}));
 await import('../dist/js/hmi-app.js?badges-book');press({page:'growth'});
 assert.doesNotMatch(screen(),/badge-meal\.webp|badge-grow\.webp/);
 press({badge:'km1000'});
 const html=screen();const cards=html.match(/<button data-badge="[^"]+" class="badge-card[\s\S]*?<\/button>/g);
 assert.equal(cards.length,15);
 for(const c of cards){
  const id=c.match(/data-badge="([^"]+)"/)[1];
  if(['first','km1000'].includes(id)) assert.match(c,/src="[^"]+badge-/);
  else{assert.doesNotMatch(c,/src=/);assert.match(c,/badge-goal/);}
 }
 assert.match(html,/획득한 배지 <b>2 \/ 15<\/b>/);
 assert.match(html,new RegExp('획득 완료 · '+new Date(at(2026,12,5)).toLocaleDateString('ko-KR').replace(/\./g,'\\.')));
 press({badge:'night'});assert.match(screen(),/주행 중 전조등 켜기/);
 assert.doesNotMatch(screen(),/badge-night\.png/);
});
await test('Native QA explicitly shows every picture without changing award state or persistence',async()=>{
 const origin='https://appassets.androidplatform.net';
 assert.equal(isBadgeArtReview({origin,search:'?android=1'}),false);
 assert.equal(isBadgeArtReview({origin:'https://example.org',search:'?android=1&qa=1'}),false);
 assert.equal(isBadgeArtReview({origin,search:'?android=1&qa=1&record=1'}),false);
 const prev=globalThis.location,timer=globalThis.setInterval,Img=globalThis.Image,foreground=window.__bungbungMotionForeground;
 window.__bungbungMotionForeground=true;
 globalThis.location={origin,search:'?android=1&qa=1'};
 globalThis.setInterval=()=>0;globalThis.Image=class{decode(){return Promise.resolve()}};
 try{
  const real={...met(),badges:['first'],newBadges:[],queuedEvents:[],vehicleSnapshot:baseline()};
  storage.set('bungbung-v1',JSON.stringify(real));
  await import('../dist/js/hmi-app.js?native-badges-review');
  const before=storage.get('bungbung-v1');
  previewButtons.find(b=>b.dataset.preview==='badges').onclick();press({badge:'night'});
  const html=screen();
  assert.match(html,/검수용 · 미획득 배지 그림 표시/);
  assert.match(html,/획득한 배지 <b>6 \/ 15<\/b>/);
  assert.match(html,/아직 잠겨 있어요/);
  for(const id of ALL)assert.match(html,new RegExp('badge-'+id+'\\.(?:webp|png)'));
  assert.equal(storage.get('bungbung-v1'),before);
 }finally{globalThis.location=prev;globalThis.setInterval=timer;globalThis.Image=Img;window.__bungbungMotionForeground=foreground}
});
await test('New-badge card on the parked screen: up to 3 rows with rewards, the rest by count; confirm clears it and saves',async()=>{
 clock=at(2026,12,9,8);
 storage.set('bungbung-v1',JSON.stringify({...met(),badges:['first','time','km1000','night'],newBadges:['time','km1000','night','first'],queuedEvents:['badge'],items:['headphones','cap','scarf','flower','star'],vehicleSnapshot:baseline()}));
 await import('../dist/js/hmi-app.js?badges-card');
 const html=screen();assert.match(html,/새 배지를 받았어!/);assert.match(html,/배지 4개 획득/);
 assert.match(html,/함께한 30일 · 꽃 브로치/);assert.match(html,/1,000km 기념/);assert.match(html,/밤 드라이브 · 별 브로치/);
 assert.match(html,/그 밖에 1개는 배지 도감에서 볼 수 있어/);assert.doesNotMatch(html,/첫 드라이브<\/span>/,'4th is counted, not listed');
 press({action:'confirm'});assert.doesNotMatch(screen(),/새 배지를 받았어/);
 const saved=JSON.parse(storage.get('bungbung-v1'));assert.deepEqual(saved.newBadges,[]);assert.deepEqual(saved.queuedEvents,[]);
});
await test('Demo preview "새 배지": example card only; the real save, badges and waiting list never change',async()=>{
 const real={...met(),badges:['first'],newBadges:[],queuedEvents:[],vehicleSnapshot:baseline()};
 storage.set('bungbung-v1',JSON.stringify(real));await import('../dist/js/hmi-app.js?badges-preview');const before=storage.get('bungbung-v1');
 previewButtons.find(b=>b.dataset.preview==='newbadge').onclick();
 const html=screen();assert.match(html,/새 배지를 받았어!/);assert.match(html,/배지 4개 획득/);assert.match(html,/그 밖에 1개는/);
 assert.equal(storage.get('bungbung-v1'),before,'opening the preview saves nothing');
 press({action:'confirm'});assert.equal(storage.get('bungbung-v1'),before,'closing it saves nothing');
 previewButtons.find(b=>b.dataset.preview==='badges').onclick();assert.match(screen(),/획득한 배지 <b>6 \/ 15<\/b>/);
 node('#demo-return').onclick();const after=JSON.parse(storage.get('bungbung-v1'));
 for(const k of ['badges','newBadges','queuedEvents','items'])assert.deepEqual(after[k],real[k],k+' unchanged after returning');
});
Date.now=realNow;
console.log(`${checks} badge checks passed (allowed lists, old saves, days together, distance, real car, weather, parked card, demo, drawing, preview)`);
