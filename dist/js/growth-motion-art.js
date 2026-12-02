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
