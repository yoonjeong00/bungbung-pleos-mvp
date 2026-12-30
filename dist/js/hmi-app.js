import {rigPreview, RIG_STAGES, RIG_POSE_LABELS, isRigReview, situationPose} from './toto-rig.js?v=20261230-rig';
import {tripPresentation,reunionRewards,confirmReunion,outfitGoals} from './driver-experience.js?v=20261230-rig';
import {isMotionReview,motionPreview,MOTION_REVIEW_ITEMS,MOTION_POSE_LABELS} from './toto-motion-review.js?v=20261230-rig';
import {outfitHas,preferredOutfitItem,toggleOutfit} from './outfit.js?v=20261230-rig';
import {outfitPreview} from './outfit-art.js?v=20261230-rig';
import {installRecording} from './recording.js?v=20261230-rig';
import {welcome,cleanPetName,escapeHtml,petParticle} from './onboarding.js?v=20261230-rig';
import {DemoSession} from './demo-session.js?v=20261230-rig';
import {PresentationController} from './presentation.js?v=20261230-rig';
import {art as artwork,badgeArt,isBadgeArtReview} from './hmi-art.js?v=20261230-rig';
import {icon} from './hmi-icons.js?v=20261230-rig';
import {VehicleProvider,ScenarioPlayer,scenes,baseline,FUEL_THRESHOLDS,TEMP_THRESHOLDS,usesMockData,originOf} from './vehicle.js?v=20261230-rig';
import {derive,initial,load,save,stages,readValue,signalValid,DAY_BADGES,DISTANCE_BADGES,BADGE_ITEMS} from './logic.js?v=20261230-rig';
import {advance,takeEvent,completeEvent,enqueue,stickerCount} from './state-machine.js?v=20261230-rig';
import {createLiveConnector} from './vehicle-live.js?v=20261230-rig';
import {canPlayChildMotion,canPlayHatchMotion,ChildGrowthPlayback} from './growth-event-motion.js?v=20261230-rig';
import {CHILD_GROWTH_ART,HATCH_ART,childGrowthScene,hatchMotionScene} from './growth-motion-art.js?v=20261230-rig';
const art=(n,c='')=>artwork(n,`art ${c}`),$=s=>document.querySelector(s),fmt=n=>n===null?'—':Math.round(n).toLocaleString('ko-KR');
let adbSimulation=false;
const recordingMode=new URLSearchParams(location.search).get('record')==='1';
// Modes (VEHICLE_BRIDGE_CONTRACT.md 3.1): live = inside the Android app (?android=1), not recording, not forced mock (?mock=1)
// and not in a demo session. Browser = mock mode (saves as before). Demo session = previews/scenarios/manual/ADB (no save).
const liveCapable=new URLSearchParams(location.search).get('android')==='1'&&!recordingMode&&!new URLSearchParams(location.search).has('mock');
const isLive=()=>liveCapable&&!session.active;
// Entering a demo from live starts from the saved mock values (or mock defaults), never from live LOADING values.
function enterDemo(){if(isLive())provider.set({...baseline(),...(s.vehicleSnapshot||{odometerKm:s.baseOdo,tripDistanceKm:0,tripTimeMin:0})},false);session.enter(s);}
const session=new DemoSession({load,save});
let s=session.leave(),page='home',selectedBadge='meal',category='소품',pending=preferredOutfitItem(s),previewEvent=null,demoSpeedKmH=null,refuelUntil=0,refuelTimer=null;
const flowerReview=new URLSearchParams(location.search).get('flowerReview')==='1';
const motionReview=isMotionReview(location.search);
const rigReview=isRigReview(location.search), reviewMode=motionReview||rigReview;
// Integrated presentation in normal Android path only. Legacy recording and art QA stay isolated.
const driverExperience=liveCapable&&!reviewMode&&!flowerReview;
const foregroundAvailable=()=>!document.hidden&&(!driverExperience||location.origin!=='https://appassets.androidplatform.net'||window.__bungbungMotionForeground===true);
let reviewSheet=1,reviewPose=rigReview?'base':'neutral',reviewBowl=false;
if(reviewMode){
 s={...initial(),onboardingComplete:true,petName:'토토',metAt:Date.UTC(2026,11,26),items:[...MOTION_REVIEW_ITEMS,...(rigReview?['bowl']:[])],outfit:s.outfit};
 page='closet';pending=preferredOutfitItem(s);
}
if(flowerReview){
 // Native review only. Outside DemoSession so the real save/reload path runs, but in its own package and storage key.
 const head=s.outfit?.head==='headphones'?'headphones':null;
 const brooch=['flower','star'].includes(s.outfit?.brooch)?s.outfit.brooch:null;
 s={...initial(),onboardingComplete:true,petName:'토토',metAt:Date.UTC(2026,11,21),items:['headphones','flower','star'],outfit:{head,neck:null,brooch}};
 page='closet'; pending='headphones';
}
const provider=new VehicleProvider(liveCapable?null:s.vehicleSnapshot||{...baseline(),odometerKm:s.baseOdo,tripDistanceKm:0,tripTimeMin:0});if(liveCapable)provider.startLive(false);let v=provider.value,d=derive(v,s);if(!s.onboardingComplete)enqueue(s,'birth');takeEvent(s,d);
const motion=new PresentationController({onChange(active){
 document.querySelectorAll('.room-stage .bubble').forEach(node=>node.remove());
 const room=$('.room-stage');if(!room)return;
 room.classList.toggle('touch',Boolean(active));
 if(driverExperience){const pet=room.querySelector('.room-composite-pet');if(pet)pet.innerHTML=currentOutfitArt(visibleStage(),s.outfit,active?'happy':'base')||art('stage'+visibleStage());}
 if(active){const bubble=document.createElement('div');bubble.className='bubble';bubble.textContent=active.payload.text;room.append(bubble)}
}});
// Badge book (spec 7.5, rewards-3): 15 badges, 5×3. Milestone numbers come from logic.js; the reward item is named in the text.
const rewardName={bowl:'밥그릇',knit:'니트 모자',flower:'꽃 브로치',star:'별 브로치'};
const badges=[['first','첫 드라이브','토토와 첫 주행을 함께했어요'],['meal','배부른 날','주유 후 토토가 기운을 되찾았어요'],['grow','첫 성장','함께 달리며 한 단계 성장했어요'],
 ...DAY_BADGES.map(([n,id])=>[id,n===365?'함께한 1년':`함께한 ${n}일`,`처음 만난 날부터 ${n}일째예요`]),
 ...DISTANCE_BADGES.map(([km,id])=>[id,id==='mileage'?'1만 km의 추억':`${fmt(km)}km 기념`,`함께 ${fmt(km)}km를 달렸어요`]),
 ['cold','추운 날 드라이브',`${TEMP_THRESHOLDS.coldMaxC}° 이하 추운 날에 함께 달렸어요`],['hot','더운 날 드라이브',`${TEMP_THRESHOLDS.hotMinC}° 이상 더운 날에 함께 달렸어요`],['rain',driverExperience?'와이퍼 기록':'비 오는 날','와이퍼 작동을 기록한 날 함께 달렸어요'],['night',driverExperience?'전조등 기록':'밤 드라이브',driverExperience?'전조등 작동을 기록한 날 함께 달렸어요':'전조등을 켠 밤에 함께 달렸어요']
].map(([id,name,text])=>[id,name,BADGE_ITEMS[id]?`${text} · ${rewardName[BADGE_ITEMS[id]]}`:text]);
const bart=(id,c='')=>badgeArt(id,`art ${c}`);
const showAllBadgeArt=isBadgeArtReview(location); // Native ?qa=1 is only emitted by the debug build.
const canSeeBadgeArt=id=>s.badges.includes(id)||showAllBadgeArt;
const badgeGoal=Object.freeze({
 first:'토토와 첫 주행하기',
 meal:driverExperience?'기존 차량 관리 시연 기록 (실차 획득 미지원)':`주행 가능 거리 ${FUEL_THRESHOLDS.lowFuelKm}km 미만에서 ${FUEL_THRESHOLDS.refuelJumpKm}km 이상 늘리기 (시연)`,
 grow:`${fmt(stages[2].km)}km 달리고 첫 성장 확인하기`,
 ...Object.fromEntries(DAY_BADGES.map(([n,id])=>[id,`처음 만난 날부터 ${n}일 함께하기`])),
 ...Object.fromEntries(DISTANCE_BADGES.map(([km,id])=>[id,`함께 ${fmt(km)}km 달리기`])),
 cold:driverExperience?'평소 주행 중 낮은 외기온 기록':`외기온 ${TEMP_THRESHOLDS.coldMaxC}°C 이하에서 달리기`,
 hot:driverExperience?'평소 주행 중 높은 외기온 기록':`외기온 ${TEMP_THRESHOLDS.hotMinC}°C 이상에서 달리기`,
 rain:driverExperience?'평소 주행 중 와이퍼 작동 기록':'주행 중 와이퍼 켜기',
 night:driverExperience?'평소 주행 중 전조등 작동 기록':'주행 중 전조등 켜기'
});
const badgeLock=()=>`<span class="badge-placeholder" aria-hidden="true">${icon('lock','badge-placeholder-icon')}</span>`;
const growthNative=liveCapable&&location.origin==='https://appassets.androidplatform.net';
const growthReduced=window.matchMedia?.('(prefers-reduced-motion: reduce)');

let growthOverlay=null,growthAnchor=null,growthPageHidden=false;
const motionKinds={
 child:{ready:false,art:CHILD_GROWTH_ART,selector:'[data-action="confirm"]',page:'.simple-event',gate:canPlayChildMotion,
  scene:childGrowthScene,duration:4600,kicker:'주차 중 · 첫 성장',title:'어린이 토토로 성장했어요'},
 hatch:{ready:false,art:HATCH_ART,selector:'[data-action="welcome-start"]',page:'.page-content',gate:canPlayHatchMotion,
  scene:hatchMotionScene,duration:4900,kicker:'주차 중 · 첫 만남',title:'알에서 아기 토토가 태어나요'}
};
let growthKind=null;
function growthAnchorNode(kind){
 const item=motionKinds[kind];return item?$('.app-window:has('+item.page+' '+item.selector+')'):null;
}
function showGrowthMotion(kind,item){
 if(growthOverlay||!growthAnchorNode(kind))return false;
 growthOverlay=document.createElement('section');growthKind=kind;
 growthOverlay.className='tg-panel tg-overlay';growthOverlay.dataset.motion=kind;
 growthOverlay.setAttribute('aria-label',item.title);
 growthOverlay.innerHTML=item.scene()+
  '<header class="tg-caption"><div class="tg-kicker">'+item.kicker+'</div><h1>'+item.title+'</h1></header>'+
  '<button class="tg-button tg-skip" type="button">건너뛰기</button>';
 const skip=growthOverlay.querySelector('button');
 skip.onclick=()=>item.playback.stop();
 document.body.append(growthOverlay);placeGrowthMotion();skip.focus({preventScroll:true});
 return true;
}
function hideGrowthMotion(kind,item,reason){
 if(growthKind!==kind)return;
 growthOverlay?.remove();growthOverlay=null;growthKind=null;
 if(growthAnchor)growthAnchor.inert=false;
 growthAnchor=null;
 if(reason!=='safety')growthAnchorNode(kind)?.querySelector(item.selector)?.focus({preventScroll:true});
}
for(const [kind,item] of Object.entries(motionKinds)){
 item.playback=new ChildGrowthPlayback({
  duration:item.duration,
  eligible:()=>growthNative&&item.ready&&item.gate({
   vehicle:v,derived:d,state:s,live:isLive()&&!adbSimulation,preview:Boolean(previewEvent),
   visible:!document.hidden&&!growthPageHidden&&Boolean(growthAnchorNode(kind)),
   foreground:window.__bungbungMotionForeground===true,reduced:growthReduced?.matches===true
  }),
  show:()=>showGrowthMotion(kind,item),
  hide:reason=>hideGrowthMotion(kind,item,reason)
 });
}
function placeGrowthMotion(){
 if(!growthOverlay)return;
 const anchor=growthAnchorNode(growthKind);
 if(!anchor){motionKinds[growthKind].playback.stop('safety');return;}
 if(growthAnchor&&growthAnchor!==anchor)growthAnchor.inert=false;
 growthAnchor=anchor;anchor.inert=true;
 const r=anchor.getBoundingClientRect();
 Object.assign(growthOverlay.style,{left:r.left+'px',top:r.top+'px',width:r.width+'px',height:r.height+'px'});
}
function syncChildMotion(){
 for(const item of Object.values(motionKinds))item.playback.refresh();
 placeGrowthMotion();
}
if(growthNative){
 const preload=new Map();
 for(const item of Object.values(motionKinds)){
  Promise.all(item.art.map(src=>{
   if(!preload.has(src)){const img=new Image();img.src=src;preload.set(src,img.decode());}
   return preload.get(src);
  })).then(()=>{item.ready=true;syncChildMotion();}).catch(()=>{}); // The original form remains usable.
 }
 window.addEventListener('bungbung-motion-foreground',syncChildMotion);
 window.addEventListener('pagehide',()=>{growthPageHidden=true;syncChildMotion();});
 window.addEventListener('pageshow',()=>{growthPageHidden=false;syncChildMotion();});
 window.addEventListener('resize',placeGrowthMotion);
 document.addEventListener('visibilitychange',syncChildMotion);
 growthReduced?.addEventListener('change',syncChildMotion);
}
const items=[['headphones','헤드폰'],['scarf','머플러'],['cap','베레모'],['flower','꽃 브로치'],['star','별 브로치'],['knit','니트 모자']];
const btn=(label,action,cls='primary')=>`<button class="${cls}" data-action="${action}">${label}</button>`;
const progress=()=>d.distance===null||d.distancePending?0:d.next?Math.max(0,Math.min(100,(d.distance-stages[d.stage].km)/(d.next.km-stages[d.stage].km)*100)):100;
const remaining=()=>d.distance===null?'—':d.next?fmt(Math.max(0,d.next.km-d.distance)):0;
// Real car before the growth anchor (spec 6.2): never show a number that is not measured yet.
const distanceText=()=>d.distancePending?'준비 중':`${fmt(d.distance)} km`;
// One line for the SDK panel (live only): anchor status or an ODO jump that was not credited.
const growthNote=()=>!isLive()?'':d.odoJump?`ODO 급변 +${fmt(d.odoJump.toKm-d.odoJump.fromKm)} km · 성장에 넣지 않음 · 확인 필요`:!Number.isFinite(s.realBaseOdo)?(s.onboardingComplete?'성장 출발점 · 첫 ODO 기다리는 중':'성장 출발점 · 첫 만남 뒤 저장'):`성장 출발점 ${fmt(s.realBaseOdo)} km · 함께 ${fmt(d.distance)} km`;
const bar=()=>`<span class="progress" role="progressbar" aria-label="성장 진행도" aria-valuemin="0" aria-valuemax="100" ${d.distance===null?'aria-valuetext="주행 거리 미수신"':`aria-valuenow="${Math.round(progress())}"`}><i style="width:${progress()}%"></i></span>`;
function rail(){return `<aside class="vehicle-rail"><div class="rail-top"><span class="rail-gear">${v.gear||'—'}</span>${!d.parked&&!d.restricted?`<div class="rail-speed">${fmt(demoSpeedKmH)}<small>km/h</small></div>`:''}</div>${d.parked||d.restricted?'<div class="rail-speed">0<small> km/h</small></div>':'<div class="belt">♧ &nbsp; 안전벨트를 착용하세요</div>'}${art('car','rail-car')}<div class="rail-fuel"><div class="fuel-pill">${icon('fuel')}<b>${fmt(d.range)} <small>km</small></b></div>${d.range!==null?`<div class="fuel-track"><i style="width:${Math.min(100,d.range/7)}%"></i></div>`:''}</div></aside>`}
function tabs(){return `<nav class="app-tabs" aria-label="앱 메뉴">${[['home','home','내 방'],['growth','growth','성장 기록'],['closet','closet','꾸미기']].map(([id,i,t])=>`<button data-page="${id}" class="${page===id||(page==='badges'&&id==='growth')?'active':''}">${icon(i)}${t}</button>`).join('')}</nav>`}
function heading(title,sub='',back=false,extra=''){return `<div class="page-heading">${back?btn(icon('back'),'back','back'):''}<h1>${title}</h1>${sub?`<p class="subtitle">${sub}</p>`:''}${extra}</div>`}
const visibleStage=()=>s.ackStage||1;
const parkedIcon=(name,cls='parked-card-icon')=>`<img class="${cls}" src="hmi-assets/parked-ui/${name}.png" width="108" height="108" alt="" decoding="async">`;
function home(){
 const selected=outfitNames();
 const owned=items.filter(([id])=>s.items.includes(id)).length;
 const tripKm=readValue(v,'tripDistanceKm'),tripMin=readValue(v,'tripTimeMin');
 const trip=driverExperience?tripPresentation(v).text:(tripKm>0||tripMin>0)?[tripKm===null?'':fmt(tripKm)+' km',tripMin===null?'':fmt(tripMin)+'분'].filter(Boolean).join(' · '):'오늘 주행 기록이 아직 없어요';
 const next=d.next?(d.distancePending?'다음 성장 거리 준비 중':'다음 성장까지 '+remaining()+' km'):'모든 성장 완료';
 const totalProgress=d.distancePending||d.distance===null?0:d.next?Math.min(100,Math.max(0,d.distance/d.next.km*100)):100;
 const petName=s.petName||'토토';
 const cold=d.temp!==null&&d.temp<=TEMP_THRESHOLDS.coldMaxC;
 return `<div class="room-home-frame"><header class="room-home-head">
 <div><div class="room-eyebrow">마이카펫 <span aria-hidden="true">/</span> 01 내 방</div>
 <h1>${escapeHtml(petName)+petParticle(petName,'과','와')} 잠시 쉬어가요</h1>
 <p>${cold?'추운 날이에요 · 따뜻하게 챙겨 입어요':escapeHtml(petName)+petParticle(petName,'과','와')+' 쉬어가는 정차 화면'}</p></div>
 <div class="room-home-status">${btn('이름 바꾸기','rename','rename-button')}<span class="parked-chip">P · 주차 중</span></div>
 </header>
 <div class="page-content home-layout">
  <div class="home-room">
   <div class="room-stage">${driverExperience?roomComposite(visibleStage()):'<img class="room-image" src="hmi-assets/home-room.png" alt="하얀 음악방에서 쉬는 두 귀의 토토">'}<button class="room-pet-button" data-action="pet" aria-label="토토 쓰다듬기"></button></div>
   <div class="room-level surface"><b>Lv.${visibleStage()} ${stages[visibleStage()].name}</b>
    <span class="progress" role="progressbar" aria-label="다음 성장 목표까지 누적 거리 진행도" aria-valuemin="0" aria-valuemax="100" ${d.distancePending?'aria-valuetext="주행 거리 미수신"':`aria-valuenow="${Math.round(totalProgress)}"`}><i style="width:${totalProgress}%"></i></span>
    <span class="room-level-detail">함께 ${distanceText()} · ${next}</span></div>
  </div>
  <aside class="home-side" aria-label="토토와 함께">
   <h2>토토와 함께</h2>
   <button class="parked-link surface" data-action="summary"><span class="parked-link-head"><span class="parked-icon-tile">${parkedIcon('route')}</span><strong>오늘의 주행</strong>${icon('right','chev')}</span><span class="parked-link-meta">${trip}</span></button>
   <button class="parked-link surface" data-page="closet"><span class="parked-link-head"><span class="parked-icon-tile">${parkedIcon('closet')}</span><strong>토토의 옷장</strong>${icon('right','chev')}</span><span class="parked-link-meta">보유 소품 ${owned}개<br>${selected?'선택한 소품: '+selected+(driverExperience&&!supportedMotionStage(visibleStage())?'<br>이 단계 착용 이미지는 준비 중':''):'아직 선택한 소품이 없어요'}</span></button>
   ${driverExperience?'<p class="reunion-memory">함께한 주행일 <b>'+fmt(s.rideDayCount||0)+'일</b> · 모은 스티커 <b>'+fmt(s.weeklyStickers||0)+'장</b><br><small>평소의 이동만으로 차곡차곡 쌓여요.</small></p>':''}
  </aside>
 </div>${tabs()}</div>`;
}
function growth(){
 const stageNow=visibleStage();
 const cards=stages.slice(1).map((stage,i)=>{
  const level=i+1,locked=level>stageNow;
  return `<button data-stage="${level}" class="growth-card surface ${level===stageNow?'current':locked?'future':''}" aria-label="${stage.name}${locked?' · 잠김':''}"><span class="stage-visual">${locked?parkedIcon('lock','stage-lock'):driverExperience?rigPreview(level,'base',{},[])||art('stage'+level,'stage-art'):art('stage'+level,'stage-art')}</span><h2>0${level} ${stage.name}</h2><p>${i?fmt(stage.km)+' km':'첫 만남'}</p>${!locked&&stageDate(level)?`<small class="stage-date">${stageDate(level)}</small>`:''}</button>`;
 }).join('');
 return `${heading('함께 자라는 토토',`함께 달린 거리 ${distanceText()}${metText()?' · '+metText():''}`)}<div class="page-content growth-layout"><div class="growth-cards">${cards}</div><div class="growth-progress surface">${d.next?`다음 성장까지 ${d.distancePending?'준비 중':remaining()+' km'}`:'토토가 어른이 되었어요'}${bar()}</div><div class="badge-strip">${badges.slice(0,3).map(([id,name])=>{const owned=s.badges.includes(id);return `<button data-badge="${id}" class="${owned?'':'badge-locked'}" aria-label="${name}${owned?'':' · 잠김'}">${canSeeBadgeArt(id)?bart(id):badgeLock()}${name}</button>`}).join('')}</div></div>${tabs()}`;
}
// Earned date (badgeEarnedAt, saved since the badge was given). Older saves may not have one.
const earnedDate=id=>{const at=s.badgeEarnedAt?.[id];return Number.isFinite(at)&&at>0?new Date(at).toLocaleDateString('ko-KR'):''};
function badgePage(){
 const b=badges.find(x=>x[0]===selectedBadge),owned=s.badges.includes(b[0]);
 const subtitle=showAllBadgeArt?'검수용 · 미획득 배지 그림 표시':'함께 만든 작은 기록';
 const total=s.badges.filter(id=>badges.some(([b])=>b===id)).length;
 const cards=badges.map(([id,name])=>{
  const has=s.badges.includes(id),show=canSeeBadgeArt(id),selected=id===selectedBadge;
  return `<button data-badge="${id}" class="badge-card surface ${selected?'selected':''}" aria-pressed="${selected}" aria-label="${name}${has?' · 획득 완료':' · 미획득 · '+badgeGoal[id]}">${show?bart(id):badgeLock()}<span>${name}</span>${show&&!has?icon('lock','lock'):''}${show?'':`<small class="badge-goal">${badgeGoal[id]}</small>`}</button>`;
 }).join('');
 const detail=canSeeBadgeArt(b[0])?bart(b[0]):badgeLock();
 return `${heading('배지 도감',subtitle,true,`<span class="count">획득한 배지 <b>${total} / ${badges.length}</b></span>`)}<div class="page-content badge-layout"><div class="badge-grid">${cards}</div><div class="badge-detail surface">${detail}<h2>${b[1]}</h2><p>${owned?b[2]:badgeGoal[b[0]]}</p><span class="status-pill ${owned?'':'preview'}">${icon(owned?'check':'lock')}${owned?'획득 완료'+(earnedDate(b[0])?' · '+earnedDate(b[0]):''):'아직 잠겨 있어요'}</span>${driverExperience?currentOutfitArt(visibleStage(),s.outfit)||art('stage'+visibleStage(),'detail-pet'):art('stage'+visibleStage(),'detail-pet')}</div></div>${tabs()}`;
}
function outfitNames(){return items.filter(([id])=>outfitHas(s.outfit,id,s.items)).map(([,name])=>name).join(' · ')}
function outfitButtonLabel(){
 if(scarfUnavailable())return '어린이부터 착용 가능';
 return !s.items.includes(pending)?'아직 잠겨 있어요':outfitHas(s.outfit,pending,s.items)?'이 파츠 벗기기':'착용 설정 저장';
}
function updateItemSelection(){
 const owned=s.items.includes(pending),item=items.find(([id])=>id===pending);
 $('.fitting-name').textContent=driverExperience?fittingChoice():`${owned?'선택한 소품':'잠긴 소품'} · ${item[1]}`;
 document.querySelectorAll('[data-item]').forEach(card=>{
  card.classList.toggle('selected',card.dataset.item===pending);
  card.setAttribute('aria-pressed',String(card.dataset.item===pending));
  const mark=card.querySelector('.item-state');
  if(mark)mark.innerHTML=driverExperience&&!s.items.includes(card.dataset.item)?icon('lock'):card.dataset.item===pending?icon('check'):s.items.includes(card.dataset.item)?'':icon('lock');
 });
 const apply=$('.wardrobe-right [data-action="apply"]');apply.textContent=outfitButtonLabel();apply.disabled=!owned||scarfUnavailable();
}
const supportedMotionStage=stage=>Object.hasOwn(RIG_STAGES,stage);
const currentOutfitArt=(stage,wear,pose='base',options={})=>rigReview?rigPreview(reviewSheet,reviewPose,wear,s.items,{floorBowl:reviewBowl,...options}):motionReview?motionPreview(reviewSheet,reviewPose,wear,s.items):driverExperience&&supportedMotionStage(stage)?rigPreview(stage,pose,wear,s.items,options):outfitPreview(stage,wear,s.items);
const babyNeckUnavailable=()=> (driverExperience||rigReview)&&(rigReview?reviewSheet:visibleStage())===1;
const scarfUnavailable=()=>pending==='scarf'&&babyNeckUnavailable()&&!outfitHas(s.outfit,'scarf',s.items);
const savedOutfitLabel=()=> (outfitNames()||'없음')+(babyNeckUnavailable()&&outfitHas(s.outfit,'scarf',s.items)?' (머플러는 어린이부터 착용)':'');
function roomComposite(stage){
 const body=currentOutfitArt(stage,s.outfit)||art('stage'+stage);
 return '<img class="room-image" src="hmi-assets/growth-motion/room.jpg" alt="토토의 음악방"><div class="room-composite-pet">'+body+'</div>';
}
const outfitCondition=id=>driverExperience&&outfitGoals[id]?outfitGoals[id]:'';
const fittingChoice=()=>{const owned=s.items.includes(pending),item=items.find(([id])=>id===pending);return (owned?'선택한 소품':'잠긴 소품')+' · '+item[1]+(!owned&&outfitCondition(pending)?' · '+outfitCondition(pending):'')};
const motionReviewControls=()=>reviewMode?'<div class="toto-review-controls"><label>성장 시트 <select data-motion-sheet>'+stages.slice(1,rigReview?5:3).map((v,i)=>'<option value="'+(i+1)+'" '+(reviewSheet===i+1?'selected':'')+'>'+v.name+'</option>').join('')+'</select></label><label>상황 <select data-motion-pose>'+Object.entries(rigReview?RIG_POSE_LABELS:MOTION_POSE_LABELS).map(([id,label])=>'<option value="'+id+'" '+(reviewPose===id?'selected':'')+'>'+label+'</option>').join('')+'</select></label>'+(rigReview?'<label><input type="checkbox" data-motion-bowl '+(reviewBowl?'checked':'')+'>밥그릇</label>':'')+'</div>':'';
function applyOutfitChange(change){
 const stage=visibleStage(),oldArt=currentOutfitArt(stage,s.outfit);
 s.outfit=change.outfit;
 s.hat=change.removed||pending==='headphones'?'none':pending;
 const nextArt=currentOutfitArt(stage,s.outfit);
 // Preserve the app and wardrobe grid to avoid replacing Pleos compositor surfaces.
 if(oldArt!==nextArt){
  $('.fitting-art').innerHTML=nextArt||art('stage'+stage);
  $('.fitting-caption > b').textContent=(reviewMode||driverExperience?outfitNames()&&nextArt:nextArt)?'토토 착용 모습':'토토 기본 모습';
 }
 $('#outfit-summary').textContent='착용 설정 · '+savedOutfitLabel();
 updateItemSelection();
 session.checkpoint(s);
}
function closet(){const item=items.find(x=>x[0]===pending)||items[2],owned=s.items.includes(pending),worn=currentOutfitArt(visibleStage(),s.outfit);return `${heading('오늘의 토토를 꾸며요',reviewMode?'검수용 · 성장 기록과 별도':'',false,motionReviewControls())}<div class="page-content wardrobe-layout"><div class="fitting surface"><div class="fitting-art">${worn||art('stage'+visibleStage())}</div><div class="fitting-caption"><b>${(reviewMode||driverExperience?outfitNames()&&worn:worn)?'토토 착용 모습':'토토 기본 모습'}</b><small class="wardrobe-message">${reviewMode?'검수용 착용 설정 · 실제 기록에는 반영되지 않아요.':worn?'착용 설정은 내 토토에 저장돼요.':driverExperience?'착용 설정은 저장돼요. 이 성장 단계의 착용 이미지는 준비 중이에요.':'착용 설정은 저장돼요. 합성 미리보기는 준비 중이에요.'}</small><small class="wardrobe-message" aria-live="polite" id="outfit-summary">착용 설정 · ${savedOutfitLabel()}</small><p class="fitting-name">${driverExperience?fittingChoice():`${owned?'선택한 소품':'잠긴 소품'} · ${item[1]}`}</p></div></div><div class="wardrobe-right"><div class="category-tabs">${['소품','의상','방'].map(t=>`<button data-category="${t}" class="${category===t?'active':''}">${t}</button>`).join('')}</div>${category==='소품'?`<div class="item-grid">${items.map(([id,name])=>`<button data-item="${id}" aria-pressed="${pending===id}" class="item-card surface ${pending===id?'selected':''}">${art(id)}<span>${name}</span>${driverExperience&&!s.items.includes(id)&&outfitCondition(id)?'<small class="item-goal">'+outfitCondition(id)+'</small>':''}<span class="item-state">${driverExperience&&!s.items.includes(id)?icon('lock'):pending===id?icon('check'):s.items.includes(id)?'':icon('lock')}</span></button>`).join('')}</div>`:`<div class="simple-event surface" style="flex:1">${category==='방'?art('wardrobe'):art('stage2')}<p>${category==='방'?'방 꾸미기':'의상 변경'} · 준비 중</p><small>현재는 기본 디자인으로 보여드려요.</small></div>`}<div class="actions">${btn('취소','cancel','secondary')}${category==='소품'?`<button class="primary" data-action="apply" ${owned&&!scarfUnavailable()?'':'disabled'}>${outfitButtonLabel()}</button>`:''}</div></div></div>${tabs()}`}
// Reward dates (rewards-2). Stage dates exist only from this update on; earlier stages say "날짜 기록 전".
const dateText=at=>Number.isFinite(at)&&at>0?new Date(at).toLocaleDateString('ko-KR'):'';
const stageDate=k=>dateText(s.stageReachedAt?.[k])||(k<=visibleStage()?'날짜 기록 전':'');
const metText=()=>!dateText(s.metAt)?'':s.metAtEstimated?`${dateText(s.metAt)}부터 함께 기록`:`처음 만난 날 ${dateText(s.metAt)}`;
// Weekly sticker: earned on the first ride day of a week (usually the Monday commute), shown only when parked.
// Totals are cumulative counts only — never a streak (spec 7.1 원칙 2).
const eventPet=stage=>driverExperience?currentOutfitArt(stage,s.outfit)||art('stage'+stage):art('stage'+stage);
function stickerPage(){const n=Math.max(1,stickerCount(s));return `${heading('주간 스티커','한 주를 함께 시작해요',true)}<div class="page-content event-layout"><div class="event-picture ${driverExperience?'reunion-portrait':''}">${eventPet(visibleStage())}</div><div class="event-content"><span class="status-pill">${icon('check')} 이번 주 첫 출발</span><h2>이번 주도 같이 출발!</h2><p class="sticker-count">스티커 ${n}장</p><div class="reward-row surface">${icon('growth')}지금까지 모은 스티커 ${fmt(s.weeklyStickers||0)}장</div><div class="reward-row surface">${icon('route')}함께 달린 날 ${fmt(s.rideDayCount||0)}일</div>${btn('내 방으로 →','confirm')}</div></div>`}
function badgeEventPage(){const ids=(s.newBadges||[]).filter(id=>badges.some(b=>b[0]===id)),shown=ids.slice(0,3),more=ids.length-shown.length;return `${heading('새 배지','함께 모은 작은 기록',true)}<div class="page-content event-layout"><div class="event-picture ${driverExperience?'reunion-portrait':''}">${eventPet(visibleStage())}</div><div class="event-content"><span class="status-pill">${icon('check')} 배지 ${ids.length}개 획득</span><h2>새 배지를 받았어!</h2>${shown.map(id=>{const item=BADGE_ITEMS[id];return `<div class="reward-row surface">${bart(id)}<span>${badges.find(b=>b[0]===id)[1]}${item?` · ${rewardName[item]}`:''}</span></div>`}).join('')}${more>0?`<p class="badge-more">그 밖에 ${more}개는 배지 도감에서 볼 수 있어</p>`:''}${btn('내 방으로 →','confirm')}</div></div>`}
function reunionPage(bundle){
 const stage=bundle.stage||visibleStage(),ids=bundle.badges.slice(0,3),other=bundle.badges.length-ids.length;
 return `${heading('토토와 다시 만났어요','오늘의 작은 추억을 간직해요')}<div class="page-content event-layout reunion-layout"><div class="event-picture reunion-portrait">${currentOutfitArt(stage,s.outfit)||art('stage'+stage)}</div><div class="event-content"><span class="status-pill">${icon('check')} 함께 쌓은 기록</span><h2>오늘도 함께해 줘서 고마워요!</h2>${bundle.stage?`<div class="reward-row surface">${icon('growth')}${stages[stage].name} 토토로 성장했어요</div>`:''}${bundle.stickers?`<div class="reward-row surface">${icon('route')} 주간 스티커 ${bundle.stickers}장</div>`:''}${ids.map(id=>`<div class="reward-row surface">${bart(id)}<span>${badges.find(b=>b[0]===id)?.[1]||''}</span></div>`).join('')}${other>0?`<p>그 밖에 ${other}개는 배지 도감에서 볼 수 있어요.</p>`:''}<p class="reunion-counts">함께 달린 날 ${fmt(s.rideDayCount||0)}일 · 스티커 ${fmt(s.weeklyStickers||0)}장</p>${btn('한 번에 확인','confirm-bundle')}</div></div>`;
}
function eventPage(type){if(type==='sticker')return stickerPage();if(type==='badge')return badgeEventPage();if(type==='birth')return welcome(s.petName,icon,{rename:previewEvent==='birth'});const shownStage=type==='growth'?(s.activeEventData?.stage||d.stage):d.stage;if(type==='recovery'){const r=s.activeEventData?.refuel||s.refuelDetails||{beforeKm:49,afterKm:620};return `${heading('주유 회복 이벤트','주유로 되찾은 에너지',true)}<div class="page-content event-layout"><div class="event-picture">${driverExperience?currentOutfitArt(visibleStage(),s.outfit,'full',{floorBowl:true})||art('recovery'):art('recovery')}</div><div class="event-content"><span class="status-pill">${icon('check')} 주유 후 회복</span><h2>냠냠, 배불러요!</h2><p>다시 함께 달릴 준비가 됐어요</p><div class="range-card"><h3>${icon('fuel')} 주행 가능 거리</h3><div class="range-values"><span class="before">${fmt(r.beforeKm)}<small> km</small></span><span class="arrow">→</span><span class="after">${fmt(r.afterKm)}<small> km</small></span></div></div><div class="reward-row surface">${art('badge-meal')}배부른 날 · 배지 획득</div><div class="reward-row surface">${art('bowl')}밥그릇 · 소품 획득</div>${btn('내 방으로　→','confirm')}</div></div>`}
if(type==='summary')return `${heading('오늘도 함께 달렸어요','토토와 하루를 마무리해요',true)}<div class="page-content event-layout"><div class="event-picture ${driverExperience?'reunion-portrait':''}">${driverExperience?currentOutfitArt(visibleStage(),s.outfit)||art('stage'+visibleStage()):art('summary')}</div><div class="event-content"><div class="summary-metrics"><div class="surface"><h3>${icon('route')} 오늘 달린 거리</h3><strong>${fmt(readValue(v,'tripDistanceKm'))}<small> km</small></strong>${driverExperience&&readValue(v,'tripDistanceKm')===null?'<small class="data-missing">차량 정보 미수신</small>':''}</div><div class="surface"><h3>${icon('clock')} 함께한 시간</h3><strong>${fmt(readValue(v,'tripTimeMin'))}<small> 분</small></strong>${driverExperience&&readValue(v,'tripTimeMin')===null?'<small class="data-missing">차량 정보 미수신</small>':''}</div></div><div class="summary-total surface">${icon('growth')}함께 달린 거리<strong>${d.distancePending?'준비 중':`${fmt(d.distance)}<small> km</small>`}</strong></div><div class="reward-row surface">${art('badge-meal')}${s.badges.includes('meal')?'획득한 배지 · 배부른 날':'오늘의 기록을 간직해요'}</div><p class="farewell">오늘도 수고 많으셨어요.</p><button class="metric-link surface summary-range" data-action="summary-range">${icon('fuel')}<span>주행 가능 거리 <b>${d.range===null?(driverExperience?'미수신':'—'):fmt(d.range)+' km'}</b></span>${icon('right','chev')}</button><div class="actions">${driverExperience?btn('내 방으로','confirm'):btn('내 방으로','confirm','secondary')+btn('확인','confirm')}</div></div></div>`;
return `${heading(type==='birth'?'토토와의 첫 만남':'함께 달리며 자랐어요')}<div class="page-content simple-event growth-enter">${driverExperience?currentOutfitArt(shownStage,s.outfit,'happy')||art('stage'+shownStage):art('stage'+(type==='birth'?1:shownStage))}<h2>${type==='birth'?'안녕, 나는 토토야!':stages[shownStage].name+' 토토로 성장했어요'}</h2><p>${type==='birth'?'우리 함께 달려볼까요?':fmt(d.distance)+' km의 동행을 기억할게요'}</p>${btn('함께하기','confirm')}</div>`}
// Team driving artwork, adapted to the current isolated demo session and acknowledged stage.
// Refuel moment: shown for a short fixed time after the range jumps up, then one re-render clears it (no animation).
// Parked touch reaction in Toto's voice (spec 7.4 / 13.3 N3). Uses FUEL_THRESHOLDS, not logic.js d.hungry.
const petLine=()=>d.demoRange!==null&&d.demoRange<FUEL_THRESHOLDS.lowFuelKm?'배고파… 주유소 들를까?':d.demoRange!==null&&d.demoRange<FUEL_THRESHOLDS.hungryKm?`출출해… 주행 가능 ${fmt(d.range)}km`:'같이 쉬니까 좋다!';
// Rain comes from wiper data: any state other than OFF counts as rain (spec 5.1).
const raining=()=>signalValid(v,'wiperState')&&['INT','LOW','HIGH'].includes(v.wiperState);
function markRefuel(on=true){clearTimeout(refuelTimer);refuelTimer=null;refuelUntil=on?Date.now()+FUEL_THRESHOLDS.refuelShowMs:0;if(on){refuelTimer=setTimeout(()=>{refuelUntil=0;refuelTimer=null;render()},FUEL_THRESHOLDS.refuelShowMs);refuelTimer?.unref?.()}}
// One situation only. Priority: red (criticalWarning) > low fuel > tire/yellow > refuel > hungry > cold/hot > rain > night > default.
function driveMood(){
 const warnings=signalValid(v,'safetyWarnings')&&Array.isArray(v.safetyWarnings)?v.safetyWarnings:[];
 if(d.demoRange!==null&&d.demoRange<FUEL_THRESHOLDS.lowFuelKm)return {image:'hungry',icon:'fuel',label:'연료 부족',message:'배고파… 주유소 들를까?'};
 if(signalValid(v,'tireWarning')&&v.tireWarning===true)return {image:'hurt',icon:'alert',label:'타이어 확인 필요',message:'발이 아파… 타이어 봐줄래?'};
 if(warnings.some(w=>w.level==='yellow'))return {image:'worried',icon:'alert',label:'차량 알림 있음',message:'차가 알려줄 게 있대요'};
 if(Date.now()<refuelUntil)return {image:'happy',icon:'fuel',label:'주유 완료',message:'배불러! 고마워요'};
 if(d.demoRange!==null&&d.demoRange<FUEL_THRESHOLDS.hungryKm)return {image:'hungry',icon:'fuel',label:'주행 가능 거리',message:'주행 가능 '+fmt(d.range)+'km'};
 if(d.temp!==null&&d.temp<=TEMP_THRESHOLDS.coldMaxC)return {image:'cold',icon:'snow',label:'추운 날',message:'코끝이 시려요'};
 if(d.temp!==null&&d.temp>=TEMP_THRESHOLDS.hotMinC)return {image:'hot',icon:'sun',label:'더운 날',message:'오늘 덥다~'};
 if(driverExperience&&isLive())return null; // Actual wiper/headlamp state does not establish rain or night.
 if(raining())return null; // simulated rain keeps its team artwork below
 if(signalValid(v,'headlightOn')&&v.headlightOn===true)return {image:'sleepy',icon:'moon',label:'밤 운전 중',message:'별이 뜨는 밤이에요'};
 return null;
}
function criticalWarning(){return `<section class="critical-warning" role="alert"><h1>차량 경고를 확인해 주세요</h1><p>안전한 곳에 정차하고 차량의 경고 안내를 따라 주세요.</p><small>캐릭터·꾸미기·성장 처리가 잠시 중단돼요 · 모의 경고 시연</small></section>`;}
function mapPanel(){return `<section class="map-panel"><div class="map-fill">${art('map')}</div><div class="turn-card"><span class="turn-arrow"><svg viewBox="0 0 32 32" width="100%" height="100%"><path d="M6 28V15Q6 9 12 9H25M19 3L26 9L19 15" fill="none" stroke="currentColor" stroke-width="5" stroke-linejoin="round"/></svg></span><b>300 m 앞 우회전</b>${icon('right')}</div><div class="eta">${icon('route')}<b>12분 · <small>6.4 km</small></b></div></section>`}
function drive(){const visibleStage=s.ackStage||1,mood=driveMood(),rain=!mood&&raining()&&!(driverExperience&&isLive()),liveWiper=driverExperience&&isLive()&&!mood&&raining(),liveLamp=driverExperience&&isLive()&&!mood&&!liveWiper&&signalValid(v,'headlightOn')&&v.headlightOn===true,waiting=demoSpeedKmH===0&&v.gear==='D';return `${mapPanel()}<section class="drive-app"><div class="drive-brand">${art('logo')}<b>마이카펫</b><span class="weather-label">${icon(mood?mood.icon:rain?'wiper':'route')}${mood?mood.label:(rain||liveWiper)?'와이퍼 작동 중':liveLamp?'전조등 작동 중':waiting?'신호 대기 · D':'함께 달리는 중'}</span></div><div class="drive-character ${rain?'':'basic'} ${!mood&&!rain&&visibleStage===1?'departure-scene':''} ${mood?'mood-scene':''} ${!mood&&(rain||visibleStage!==1)?'cutout-scene':''}">${driverExperience?rigPreview(visibleStage,situationPose(mood?.image),s.outfit,s.items):mood?`<img class="art drive-pet" src="hmi-assets/bungbung_child_${mood.image}.png" alt="${mood.label} 상태의 토토" decoding="async">`:!rain&&visibleStage===1?'<div class="departure-visual"><img class="departure-art" src="hmi-assets/toto-departure.webp" width="1440" height="810" alt="안전벨트를 매고 함께 출발하는 토토" decoding="async"></div>':art(rain?'rain':'stage'+visibleStage)}<div class="drive-stats">${d.range===null?'':`<span>${icon('fuel')}${fmt(d.range)} km</span>`}${d.temp===null?'':`<span>${icon('temp')}${fmt(d.temp)}°</span>`}</div></div><div class="drive-message">${icon(mood?mood.icon:rain?'rain':'check')}<span>${mood?mood.message:rain?'톡톡, 비가 와요':liveWiper?'와이퍼가 켜져 있어요':liveLamp?'전조등이 켜져 있어요':waiting?'잠시 멈췄어요':'오늘도 함께 달려요'}</span><small class="drive-stage-label">성장 단계: ${stages[visibleStage].name}</small></div></section>`}
let lastScreenMarkup='';
function render(vehicleUpdate=false){if(liveCapable)window.__bungbungGrowthNote=growthNote();if(!driverExperience)motion.stop('render');motion.setParked(d.parked&&foregroundAvailable());const safeForeground=foregroundAvailable(),event=d.parked&&safeForeground?(previewEvent||takeEvent(s,d)):null;const bundle=driverExperience&&isLive()&&!previewEvent&&event?reunionRewards(s,d):null;$('#screen-body').classList.toggle('driving',!d.parked&&!d.restricted);// A live heartbeat must not destroy the focused name input or its IME connection.
 // Only retain the same parked naming screen; safety and navigation still replace it.
 const keepNameForm=vehicleUpdate&&isLive()&&!adbSimulation&&safeForeground&&event==='birth'&&!d.restricted&&!d.dangerous&&$('.welcome-layout #pet-name')?.isConnected===true;
 if(!keepNameForm){const markup=rail()+(d.dangerous?(!d.parked&&!d.restricted?mapPanel():'')+criticalWarning():(d.restricted||!safeForeground)?`<section class="locked">${icon('lock')}<h1>차량 상태를 확인하고 있어요</h1><p>사용 가능한 상태에서 다시 만나요.<br>캐릭터와 상호작용이 잠시 중단됩니다.</p></section>`:!d.parked?drive():`<section class="app-window${!event&&page==='home'?' app-window--room':''}">${!event&&page==='home'?'':`<div class="app-brand">${art('logo','logo')}마이카펫 <span class="parked-chip">주차 중</span></div>`}${bundle?reunionPage(bundle):event?eventPage(event):page==='home'?home():page==='growth'?growth():page==='badges'?badgePage():page==='closet'?closet():`${heading('주행 가능 거리','',true)}<div class="page-content metric-detail">${art('stage'+d.stage)}<div><h2>${d.range===null?'차량 정보를 기다리고 있어요':d.demoRange===null?'차에서 받은 주행 가능 거리예요':d.demoRange<FUEL_THRESHOLDS.lowFuelKm?'배고파… 주유소 들를까?':d.demoRange<FUEL_THRESHOLDS.hungryKm?'조금 출출해':'배불러, 든든해!'}</h2><strong>${fmt(d.range)} km</strong><p>${d.range===null?'차량에서 제공되지 않는 정보예요.':d.demoRange===null?'실차 값은 지금은 표시만 해요.':'현재는 모의 주행 가능 거리 증가로 회복을 시연해요.'}</p>${btn('내 방으로','home')}</div></div>`}</section>`);if((!driverExperience&&!reviewMode)||!vehicleUpdate||markup!==lastScreenMarkup){motion.stop('render');$('#screen-body').innerHTML=markup;lastScreenMarkup=markup;}}session.checkpoint(s);syncForm();$('#demo-return').hidden=!session.active;$('.mock-label').classList.toggle('live-source',isLive()&&!usesMockData(v));$('.mock-label').textContent=rigReview?'토토 새 착용 리그 검수 · 모의 데이터':motionReview?'토토 착용 v5 검수 · 모의 데이터':flowerReview?'헤드폰·꽃/별 브로치 검수 · 주차 모의 데이터':session.active?'모의 데이터 · 시연 중 (저장 안 함)':usesMockData(v)?'모의 데이터':'실차 연결 시험 중';$('#data-source').textContent=recordingMode?'시연용 모의 차량 데이터 · 실제 SDK 연동 영상 아님':adbSimulation?'앱 동작: ADB 모의 데이터 · SDK 거리는 별도 표시':isLive()?'앱 동작: 실차 연결 시험 중 · 주행 제한·기어 신호로 화면 판단':'앱 동작: 모의 차량 데이터 · SDK 거리는 별도 표시';syncChildMotion()}
$('#system-dock').innerHTML=`<div class="climate">22° ${icon('seat')}</div><span class="dock-separator"></span><div class="dock-apps">${['home','nav','music','phone','grid','settings'].map(n=>`<span class="dock-item ${n==='nav'?'selected':''}" aria-hidden="true">${icon(n)}</span>`).join('')}</div><span class="dock-separator"></span><div class="climate">${icon('seat')} 22°</div>`;
let toastTimer;function toast(text){$('#toast').textContent=text;$('#toast').classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('#toast').classList.remove('show'),2200)}
function syncForm(){for(const k of ['gear','ignition','odometerKm','rangeRemainingKm','outsideTempC','tripDistanceKm','tripTimeMin','uxRestricted']){const el=$('#manual').elements[k];el.value=v[k]===null?(k==='uxRestricted'?'null':''):String(v[k])}}
provider.subscribe(next=>{const before=originOf(v,'rangeRemainingKm')==='mock'?readValue(v,'rangeRemainingKm'):null,after=originOf(next,'rangeRemainingKm')==='mock'?readValue(next,'rangeRemainingKm'):null;if(before!==null&&after!==null&&after-before>=FUEL_THRESHOLDS.refuelJumpKm)markRefuel();v=next;d=advance(s,d,v,{records:!session.active});if(!d.parked)previewEvent=null;render(true)});
$('#screen-body').addEventListener('change',e=>{if(!reviewMode||!d.parked||d.restricted||d.dangerous||growthOverlay||document.hidden)return;if(e.target.matches('[data-motion-sheet]')){reviewSheet=rigReview?Math.max(1,Math.min(4,Number(e.target.value)||1)):(e.target.value==='2'?2:1);}else if(rigReview&&e.target.matches('[data-motion-bowl]')){reviewBowl=e.target.checked;}else if(e.target.matches('[data-motion-pose]')&&Object.hasOwn(rigReview?RIG_POSE_LABELS:MOTION_POSE_LABELS,e.target.value)){reviewPose=e.target.value;}else return;const target=$('.fitting-art');if(target)target.innerHTML=currentOutfitArt(visibleStage(),s.outfit);if(rigReview){$('#outfit-summary').textContent='착용 설정 · '+savedOutfitLabel();updateItemSelection();}});
$('#screen-body').addEventListener('click',e=>{const el=e.target.closest('button');if(!el||growthOverlay||!d.parked||!foregroundAvailable()||(driverExperience&&!derive(v,s).parked)||el.isConnected===false||el.disabled)return;if(el.dataset.page){if(page===el.dataset.page)return;page=el.dataset.page;pending=preferredOutfitItem(s);render();return}if(el.dataset.badge){selectedBadge=el.dataset.badge;page='badges';render();return}if(el.dataset.stage){toast(`${stages[+el.dataset.stage].name} · ${+el.dataset.stage<=visibleStage()?'성장 기록':'함께 '+fmt(stages[+el.dataset.stage].km)+' km를 달리면 만나요'}`);return}if(el.dataset.category){if(category===el.dataset.category)return;category=el.dataset.category;render();return}if(el.dataset.item){if(pending===el.dataset.item)return;pending=el.dataset.item;updateItemSelection();return}switch(el.dataset.action){case'rename':previewEvent='birth';break;case'welcome-start':{const input=$('#pet-name');if(!input)return;s.petName=cleanPetName(input.value);s.onboardingComplete=true;const renaming=Boolean(previewEvent);if(previewEvent)previewEvent=null;else if(s.activeEvent==='birth')completeEvent(s,d);if(!renaming&&!Number.isFinite(s.metAt)){const at=Date.now();s.metAt=at;s.metAtEstimated=false;(s.stageReachedAt??={})[1]=at;}if(isLive())d=advance(s,d,v,{records:!session.active});page='home';break;}case'pet':motion.start('joy',{duration:1600,payload:{text:petLine()}});return;case'closet':page='closet';pending=preferredOutfitItem(s);category='소품';break;case'home':page='home';previewEvent=null;break;case'back':if(previewEvent)previewEvent=null;else if(s.activeEvent)completeEvent(s,d);page=page==='badges'?'growth':'home';break;case'summary':previewEvent='summary';break;case'summary-range':previewEvent=null;page='range';break;case'cancel':pending=preferredOutfitItem(s);page='home';break;case'apply':if(scarfUnavailable())return;if(category!=='소품'){toast('현재 기본 제공 디자인을 사용 중이에요.');return}if(!s.items.includes(pending)){toast('아직 잠긴 소품이에요. 미리보기만 가능해요.');return}const change=toggleOutfit(s.outfit,pending,s.items);if(!change)return;applyOutfitChange(change);toast(change.removed?'이 파츠를 벗겼어요.':'착용 설정을 저장했어요.');return;case'confirm-bundle':if(driverExperience&&isLive()&&!previewEvent)confirmReunion(s,d);break;case'confirm':if(previewEvent){previewEvent=null;page='home'}else{completeEvent(s,d);if(!driverExperience||session.active)page='home'}break}render()});
function fixture(view){enterDemo();player.reset();const driveViews={rain:{wiperState:'LOW'},tire:{tireWarning:true},yellow:{safetyWarnings:[{id:'washer',level:'yellow',label:'워셔액 부족'}]},red:{safetyWarnings:[{id:'brake',level:'red',label:'브레이크 경고'}]},hungry:{rangeRemainingKm:49},refuel:{rangeRemainingKm:620},cold:{outsideTempC:1},hot:{outsideTempC:33},night:{headlightOn:true}};markRefuel(view==='refuel');demoSpeedKmH=view in driveViews?48:0;s={...initial(),ackStage:3,maxDistanceKm:2180,hat:'cap',outfit:{head:'cap',neck:null,brooch:null},badges:['first','meal','grow'],items:['headphones','cap','scarf','bowl'],...(view==='sticker'?{weeklyStickers:5,rideDayCount:23}:{}),...(view==='newbadge'?{badges:['first','meal','grow','days100','km1000','rain','night'],items:['headphones','cap','scarf','bowl','star'],newBadges:['days100','km1000','rain','night']}:view==='badges'?{badges:['first','meal','grow','time','km1000','rain'],items:['headphones','cap','scarf','bowl','flower']}:{})};v={...baseline(),odometerKm:12180,gear:view in driveViews?'D':'P',rangeRemainingKm:view==='recovery'?620:420,...(driveViews[view]||{})};provider.set(v,false);v=provider.value;d=advance(s,null,v,{detect:false});page=['home','growth','badges','closet'].includes(view)?view:'home';pending='cap';category='소품';previewEvent=view==='newbadge'?'badge':['recovery','summary','sticker'].includes(view)?view:null;render()}
function runScene(i,{continuous=false}={}){
 enterDemo();demoSpeedKmH=[1,2,5].includes(i)?48:0;
 // In the demo player only, moving to the next scene acknowledges its visible card.
 // Ordinary vehicle updates keep an unacknowledged event suspended until parked again.
 if(continuous&&i>0&&d.parked&&s.activeEvent)completeEvent(s,d);
 previewEvent=null;markRefuel(false);page='home';category='소품';
 if(!continuous||i===0){
  s=initial();provider.set({...baseline(),odometerKm:10000,rangeRemainingKm:i===3?49:420},false);d=derive(provider.value,s);
 }
 const scene=scenes[i];provider.set(scene[3],false);v=provider.value;d=advance(s,d,v,{records:!session.active});
 if(scene[4])enqueue(s,scene[4]);takeEvent(s,d);pending=preferredOutfitItem(s);
 $('#scenario-status').textContent=`${scene[0]} · ${scene[1]} — ${scene[2]} · 다음 장면 이동은 현재 카드 확인으로 처리됩니다`;
 document.querySelectorAll('[data-scene]').forEach(b=>b.classList.toggle('active',+b.dataset.scene===i));render();
}
const player=new ScenarioPlayer(runScene,playing=>{$('#play').disabled=playing;$('#scenario-status').textContent=playing?'S1–S5 시나리오 재생 중':'시나리오 재생 대기'});
$('#scenario-list').innerHTML=scenes.map(([id,title],i)=>`<button data-scene="${i}"><b>${id}</b>${title}</button>`).join('');
$('#scenario-list').onclick=e=>{const b=e.target.closest('[data-scene]');if(b){player.seek(+b.dataset.scene+1);runScene(+b.dataset.scene);if(recordingMode)$('#demo-panel').hidden=true}};
document.querySelectorAll('[data-preview]').forEach(b=>b.onclick=()=>fixture(b.dataset.preview));
const toggleDemo=()=>{$('#demo-panel').hidden=!$('#demo-panel').hidden};
$('#demo-toggle').onclick=toggleDemo;
$('#app-demo-toggle').onclick=toggleDemo;
$('#fullscreen').onclick=()=>document.fullscreenElement?document.exitFullscreen():$('.device').requestFullscreen();
// Recording mode fills the whole page so the mock-data notice stays visible on camera.
const recordingFullscreen=()=>{const operation=document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen();operation?.catch(()=>toast('크롬 메뉴에서 전체 화면을 선택해 주세요.'));};
$('#demo-close').onclick=()=>{$('#demo-panel').hidden=true};
if(recordingMode)installRecording({doc:document,runScene,preview:fixture,pause:()=>player.pause(),togglePanel:toggleDemo,fullscreen:recordingFullscreen});
$('#play').onclick=()=>player.play();$('#pause').onclick=()=>player.pause();$('#resume').onclick=()=>player.resume();$('#step').onclick=()=>player.step();$('#reset').onclick=()=>{player.reset();fixture('home');toast('모의 시연 상태를 초기화했어요')};
$('#manual').onsubmit=e=>{e.preventDefault();enterDemo();player.stop();demoSpeedKmH=null;const f=new FormData(e.target),patch={gear:f.get('gear'),uxRestricted:JSON.parse(f.get('uxRestricted')),ignition:f.get('ignition')};for(const k of ['odometerKm','rangeRemainingKm','outsideTempC','tripDistanceKm','tripTimeMin'])patch[k]=f.get(k)===''?null:Number(f.get(k));provider.set(patch)};
$('#demo-return').onclick=()=>{player.reset();motion.stop('return');adbSimulation=false;s=session.leave();if(liveCapable){provider.startLive(false);live.applyRemembered();}else provider.set({...baseline(),...(s.vehicleSnapshot||{odometerKm:s.baseOdo,tripDistanceKm:0,tripTimeMin:0})},false);v=provider.value;d=derive(v,s);previewEvent=null;markRefuel(false);demoSpeedKmH=null;page='home';pending=preferredOutfitItem(s);$('#scenario-status').textContent='저장된 내 토토 상태로 돌아왔어요.';document.querySelectorAll('[data-scene]').forEach(b=>b.classList.remove('active'));render()};
// Debug Android intent injection. This is simulation, never SDK telemetry.
window.addEventListener('bungbung-simulation',event=>{
 if(!new URLSearchParams(location.search).has('android'))return;
 const packet=event.detail;
 if(!packet || typeof packet!=='object')return;
 adbSimulation=true;
 if(Number.isInteger(packet.scene)&&packet.scene>=1&&packet.scene<=10){
  player.pause();runScene(packet.scene-1,{continuous:packet.scene<=5});
 }else if(packet.patch && typeof packet.patch==='object' && !Array.isArray(packet.patch)){
  enterDemo();player.pause();demoSpeedKmH=null;provider.set(packet.patch);
 }
});
window.addEventListener('pagehide',()=>{player.pause();motion.setParked(false)});
window.addEventListener('pageshow',()=>motion.setParked(d.parked&&!document.hidden));
document.addEventListener('visibilitychange',()=>{if(document.hidden){player.pause();motion.setParked(false)}else motion.setParked(d.parked&&foregroundAvailable());if(driverExperience)render()});
if(driverExperience)window.addEventListener('bungbung-motion-foreground',()=>render());
if(['embedded','android'].some(key=>new URLSearchParams(location.search).has(key)))document.body.classList.add('embedded');
if(new URLSearchParams(location.search).has('android'))document.body.classList.add('android-app');
render();
// Web connector (live mode only). The 1 s tick re-renders only when the screen decision changes.
let lastDisplaySignature='';
const displaySignature=()=>JSON.stringify([readValue(v,'tripDistanceKm'),readValue(v,'tripTimeMin'),readValue(v,'outsideTempC'),signalValid(v,'wiperState'),signalValid(v,'headlightOn'),signalValid(v,'tireWarning')]);
const live=createLiveConnector({win:window,provider,isLive,setTimer:(fn,ms)=>setInterval(fn,ms),clearTimer:id=>clearInterval(id),onTick(){const next=derive(v,s),signature=displaySignature(),displayChanged=signature!==lastDisplaySignature;lastDisplaySignature=signature;if(displayChanged||next.restricted!==d.restricted||next.parked!==d.parked||next.dangerous!==d.dangerous||next.range!==d.range||next.temp!==d.temp||next.distance!==d.distance||next.distancePending!==d.distancePending){d=advance(s,d,v,{records:!session.active});if(!d.parked)previewEvent=null;render(true);}}});
if(liveCapable){live.start();v=provider.value;d=advance(s,d,v,{records:!session.active});render();}
