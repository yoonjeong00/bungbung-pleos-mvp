const egg=`<svg class="tg-egg" viewBox="0 0 160 192"><defs><radialGradient id="tg-shell" cx="38%" cy="25%" r="75%"><stop stop-color="#fffefa"/><stop offset="1" stop-color="#d9c5ac"/></radialGradient></defs>
 <path fill="url(#tg-shell)" stroke="#dfd3bf" stroke-width="2" d="M80 9c31 1 66 40 71 98 5 52-23 75-71 75-49 0-77-23-72-75C13 49 48 10 80 9Z"/>
 <path class="tg-crack" fill="none" stroke-linecap="round" stroke-linejoin="round" stroke="#b58557" stroke-width="3" d="m148 100-20 9-17-6-16 14-19-9-19 13-19-12-29 11m86-3 8 15-6 14" /></svg>`;
const sprite=(stage,cls)=>`<img class="tg-pet ${cls}" alt="" src="hmi-assets/growth-motion/stage${stage}.webp">`;
const confetti=Array.from({length:14},(_,i)=>`<i style="--x:${Math.round(Math.cos(i*2.4)*(110+(i%3)*30))}px;--y:${-55-(i*37)%160}px;--r:${i%2===0?100+i*14:-100-i*14}deg;--c:${['#f4ce75','#e8a0ae','#a7b9ed','#a3cdaa'][i%4]};--d:${(i%4)*50}ms"></i>`).join('');
export function growthScene(mode){
 const isHatch=mode==='hatch';
 const label=isHatch?'알이 흔들리고 껍질이 갈라진 뒤 아기 토토가 나타나요':'빛이 번지고, 어린이 토토가 나타나며 색종이 폭죽이 터져요';
 return `<div class="tg-scene tg-${isHatch?'hatch':'child'}" role="img" aria-label="${label}"><div class="tg-layers" aria-hidden="true">
  <img class="tg-room" src="hmi-assets/growth-motion/room.jpg" alt="">
  ${isHatch?egg:sprite(1,'tg-before')}<div class="tg-glow"></div>${sprite(isHatch?1:2,'tg-after')}
  ${isHatch?'':`<div class="tg-confetti">${confetti}</div>`}</div></div>`;
}
