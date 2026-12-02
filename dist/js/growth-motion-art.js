export const CHILD_GROWTH_ART=['room.jpg','stage1.webp','stage2.webp'].map(name=>'hmi-assets/growth-motion/'+name);
const confetti=Array.from({length:14},(_,i)=>`<i style="--x:${Math.round(Math.cos(i*2.4)*(110+(i%3)*30))}px;--y:${-55-(i*37)%160}px;--r:${i%2===0?100+i*14:-100-i*14}deg;--c:${['#f4ce75','#e8a0ae','#a7b9ed','#a3cdaa'][i%4]};--d:${(i%4)*50}ms"></i>`).join('');
export function childGrowthScene(){
 return `<div class="tg-scene tg-child" aria-hidden="true"><div class="tg-layers">
  <img class="tg-room" src="${CHILD_GROWTH_ART[0]}" alt="">
  <img class="tg-pet tg-before" src="${CHILD_GROWTH_ART[1]}" alt="">
  <div class="tg-glow"></div>
  <img class="tg-pet tg-after" src="${CHILD_GROWTH_ART[2]}" alt="">
  <div class="tg-confetti">${confetti}</div></div></div>`;
}
