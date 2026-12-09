export const CHILD_GROWTH_ART=['room.jpg','stage1.webp','stage2.webp'].map(name=>'hmi-assets/growth-motion/'+name);
const colors=['#edb847','#d77e93','#849ddd','#77ad8a','#d493d3'];
// Two outward fans start beside Toto rather than directly behind the face.
const confetti=[-1,1].map(side=>`<div class="tg-fan ${side<0?'tg-fan-left':'tg-fan-right'}">`+
 Array.from({length:10},(_,i)=>{
  const x=side*(3+(i*3)%10), y=-5-(i*7)%16;
  return `<i style="--x:${x};--y:${y};--r:${side*(95+i*28)}deg;--c:${colors[i%5]};--d:${(i%5)*40}ms"></i>`;
 }).join('')+'</div>').join('');
export function childGrowthScene(){
 return `<div class="tg-scene tg-child" aria-hidden="true"><div class="tg-layers">
  <img class="tg-room" src="${CHILD_GROWTH_ART[0]}" alt="">
  <img class="tg-pet tg-before" src="${CHILD_GROWTH_ART[1]}" alt="">
  <div class="tg-glow"></div>
  <img class="tg-pet tg-after" src="${CHILD_GROWTH_ART[2]}" alt="">
  <div class="tg-confetti">${confetti}</div></div></div>`;
}

const egg=`<svg class="tg-egg" viewBox="0 0 160 192"><defs><radialGradient id="tg-shell" cx="38%" cy="25%" r="75%"><stop stop-color="#fffefa"/><stop offset="1" stop-color="#d9c5ac"/></radialGradient></defs>
 <path fill="url(#tg-shell)" stroke="#dfd3bf" stroke-width="2" d="M80 9c31 1 66 40 71 98 5 52-23 75-71 75-49 0-77-23-72-75C13 49 48 10 80 9Z"/>
 <path class="tg-crack" fill="none" stroke-linecap="round" stroke-linejoin="round" stroke="#b58557" stroke-width="3" d="m148 100-20 9-17-6-16 14-19-9-19 13-19-12-29 11m86-3 8 15-6 14" /></svg>`;

export const HATCH_ART=CHILD_GROWTH_ART.slice(0,2);
export function hatchMotionScene(){
 return `<div class="tg-scene tg-hatch" aria-hidden="true"><div class="tg-layers">
  <img class="tg-room" src="${HATCH_ART[0]}" alt="">
  ${egg}<div class="tg-glow"></div>
  <img class="tg-pet tg-after" src="${HATCH_ART[1]}" alt=""></div></div>`;
}
