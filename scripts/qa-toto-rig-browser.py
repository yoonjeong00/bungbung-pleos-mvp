from pathlib import Path
from playwright.sync_api import sync_playwright,expect
import os, json
base=os.environ.get('TOTO_BASE','http://127.0.0.1:8767')+'/?android=1&mock=1'
qa=base+'&totoRigReview=1';out=Path(os.environ.get('TOTO_SCREENSHOTS','/tmp/toto-rig-v7'));out.mkdir(parents=True,exist_ok=True)
poses=['base','happy','hungry','worry','full','sleepy']
with sync_playwright() as p:
 b=p.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH','/tmp/chromium'),args=['--no-sandbox'])
 for w,h in [(2048,1152),(1280,720)]:
  ctx=b.new_context(viewport={'width':w,'height':h},device_scale_factor=1,has_touch=True)
  page=ctx.new_page(); errs=[];bad=[]
  page.on('pageerror',lambda e:errs.append(str(e)))
  page.on('response',lambda r:bad.append((r.status,r.url)) if r.status>=400 else None)
  page.goto(base);page.locator('#screen-body').wait_for(); old=page.evaluate("localStorage.getItem('bungbung-v1')")
  page.goto(qa);rig=page.locator('.fitting-art .toto-rig-stack');expect(rig).to_be_visible()
  def save():return page.evaluate("JSON.parse(localStorage.getItem('bungbung-rig-v7-qa')).outfit")
  def layers():return rig.locator('svg image').evaluate_all("(a)=>a.map(n=>n.dataset.layer)")
  def tap(sel): page.locator(sel).first.tap()
  def select(item):tap(f'[data-item="{item}"]')
  def wear(item):select(item);tap('[data-action="apply"]')
  def validate():
   assert rig.evaluate("""async e=>{await Promise.all([...e.querySelectorAll('image')].map(n=>new Promise((res,rej)=>{let i=new Image();i.onload=res;i.onerror=rej;i.src=n.getAttribute('href')})));return true;}""")
   a=rig.bounding_box(); f=page.locator('.fitting-art').bounding_box(); c=page.locator('.fitting-caption').bounding_box()
   assert a['y']+a['height']<=c['y']+2 and a['x']>=f['x']-2 and a['x']+a['width']<=f['x']+f['width']+2,(a,f,c)
  def stage(n):page.locator('[data-motion-sheet]').select_option(str(n))
  def pose(n):page.locator('[data-motion-pose]').select_option(n)
  def screenshot(label):page.screenshot(path=str(out/(str(w)+'-'+label+'.png')),animations='disabled')
  assert save()=={'head':None,'neck':None,'brooch':None}
  select('scarf');expect(page.locator('[data-action="apply"]')).to_be_disabled()
  stage(2);wear('scarf');wear('headphones');wear('flower')
  assert save()=={'head':'headphones','neck':'scarf','brooch':'flower'}
  for sn,st in enumerate(['baby','kid','teen','adult'],1):
   stage(sn)
   for pn in poses:
    pose(pn);expect(rig).to_have_attribute('data-toto-stage',st);expect(rig).to_have_attribute('data-toto-pose',pn)
    expected=['character_body']+([] if sn==1 else ['muffler_front'])+['flower_front','character_head','headphones_back','character_ears','headphones_front']
    assert layers()==expected,(st,pn,layers())
    assert rig.locator('image[href*="_noscarf"]').count()==(0 if sn==1 else 3)
    validate()
    if w==2048 and pn=='base':screenshot(st+'-headphones')
   assert save()['neck']=='scarf'
  # Each stage's original hat and brooch art, switch head slot, maintain separate chest and neck.
  for sn,st in enumerate(['baby','kid','teen','adult'],1):
   stage(sn);pose('base')
   for item,layer in [('cap','beret_front'),('knit','knit_front'),('headphones','headphones_front')]:
    if save()['head']!=item:wear(item)
    assert layer in layers();validate()
    if w==2048 and item=='knit':screenshot(st+'-knit')
  stage(3);pose('base');page.locator('[data-motion-bowl]').check();assert 'bowl_front' in layers();assert rig.locator('image[data-layer="bowl_front"]').get_attribute('x')=='441';validate();screenshot('teen-floor-bowl');page.locator('[data-motion-bowl]').uncheck();assert 'bowl_front' not in layers()
  stage(4);wear('star');assert 'star_front' in layers() and 'flower_front' not in layers()
  wear('scarf');assert 'muffler_front' not in layers() and rig.locator('image[href*="_noscarf"]').count()==0
  assert save()=={'head':'headphones','neck':None,'brooch':'star'}
  page.reload();expect(rig).to_be_visible();assert save()=={'head':'headphones','neck':None,'brooch':'star'};validate()
  tap('#app-demo-toggle');page.locator('[name="gear"]').select_option('D');tap('#manual button[type="submit"]')
  expect(page.locator('.wardrobe-layout')).to_have_count(0);assert save()['brooch']=='star'
  assert page.evaluate("localStorage.getItem('bungbung-v1')")==old
  assert not errs,errs;assert not bad,bad
  print(f'PASS {w}x{h}: all 24 poses rendered, real selection, stage IDs, all six accessories, alpha image decode, no clipping, legacy scarf suppression, replace/reload, D block, storage isolation')
  ctx.close()
 b.close()
