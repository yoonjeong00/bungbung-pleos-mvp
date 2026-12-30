// Android automotive split-window available height is in dp, while WebView CSS
// width may be scaled independently. Never shrink a full-window or browser view.
export function usableViewportHeight(width,height,metrics){
 if(metrics?.split!==true||![width,height,metrics.widthDp,metrics.heightDp].every(v=>Number.isFinite(v)&&v>0))return null;
 const fit=Math.floor(width*metrics.heightDp/metrics.widthDp);
 if(fit<1||fit>=height)return null;
 return fit;
}
export function installNativeViewport(win,root){
 const fit=()=>{
  const height=usableViewportHeight(win.innerWidth,win.innerHeight,win.__bungbungNativeViewport);
  if(height===null)root.style.removeProperty('--pleos-usable-height');
  else root.style.setProperty('--pleos-usable-height',`${height}px`);
 };
 win.addEventListener('bungbung-native-viewport',fit);
 win.addEventListener('resize',fit);
 fit();
}
