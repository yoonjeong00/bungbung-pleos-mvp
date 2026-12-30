from pathlib import Path
from playwright.sync_api import sync_playwright,expect
import os,json
base=os.environ.get('TOTO_BASE','http://127.0.0.1:8766')+'/?android=1&mock=1'
qa=base+'&totoMotionReview=1'
out=Path(os.environ.get('TOTO_SCREENSHOTS','/tmp/toto-motion-screenshots'));out.mkdir(parents=True,exist_ok=True)
with sync_playwright() as p:
 browser=p.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH','/usr/bin/chromium'),args=['--no-sandbox'])
 for width,height in [(2048,1152),(1280,720)]:
  ctx=browser.new_context(viewport={'width':width,'height':height},device_scale_factor=1,has_touch=True)
  page=ctx.new_page();errors=[];failed=[]
  page.on('pageerror',lambda e:errors.append(str(e)))
  page.on('response',lambda r:failed.append((r.status,r.url)) if r.status>=400 and 'toto-motion-v5' in r.url else None)
  page.goto(base);page.locator('#screen-body .app-window').wait_for()
  old=page.evaluate("localStorage.getItem('bungbung-v1')")
  page.goto(qa)
  rig=page.locator('.toto-motion-stack');expect(rig).to_be_visible()
  def storage():return page.evaluate("JSON.parse(localStorage.getItem('bungbung-motion-v5-qa')).outfit")
  def ids():return rig.locator('svg image').evaluate_all("(nodes)=>nodes.map(n=>n.dataset.layer)")
  def apply(item):
   page.locator('[data-item="'+item+'"]').tap()
   page.locator('[data-action="apply"]').tap()
  def validate_images():
   assert rig.evaluate("""async el=>{await Promise.all([...el.querySelectorAll('image')].map(n=>new Promise((res,rej)=>{const i=new Image();i.onload=res;i.onerror=rej;i.src=n.getAttribute('href')})));return true;}""")
   a=rig.bounding_box();b=page.locator('.fitting-art').bounding_box();c=page.locator('.fitting-caption').bounding_box()
   assert a['y']+a['height']<=c['y']+2,(a,c)
  assert storage()=={'head':None,'neck':None,'brooch':None}
  apply('headphones');apply('scarf');apply('flower')
  assert storage()=={'head':'headphones','neck':'scarf','brooch':'flower'}
  assert ids()==['band','left','right','body','contactLeft','contactRight','scarf','flower']
  validate_images()
  if width==2048:page.screenshot(path=str(out/'01-baby-headphones.png'),animations='disabled')
  for sheet in ['1','2']:
   page.locator('[data-motion-sheet]').select_option(sheet)
   for pose in ['neutral','excited','hungry','worried','content','sleepy']:
    page.locator('[data-motion-pose]').select_option(pose)
    validate_images()
    assert ids()[-2:]==['scarf','flower']
    if pose in ['hungry','worried','sleepy']:assert 'contactLeft' not in ids()
   assert storage()=={'head':'headphones','neck':'scarf','brooch':'flower'}
  page.locator('[data-motion-pose]').select_option('neutral')
  apply('cap');assert storage()=={'head':'cap','neck':'scarf','brooch':'flower'}
  validate_images()
  if width==2048:page.screenshot(path=str(out/'02-child-beret.png'),animations='disabled')
  apply('knit');apply('star');assert storage()=={'head':'knit','neck':'scarf','brooch':'star'}
  assert ids()==['body','knit','scarf','star']
  validate_images()
  if width==1280:page.screenshot(path=str(out/'03-child-knit-1280.png'),animations='disabled')
  # Verify the curved front cuff clip applies through actual SVG on each pose.
  for sheet in ['1','2']:
   page.locator('[data-motion-sheet]').select_option(sheet)
   for pose in ['neutral','excited','hungry','worried','content','sleepy']:
    page.locator('[data-motion-pose]').select_option(pose)
    expect(rig.locator('image[data-layer="knit"]')).to_have_attribute('clip-path','url(#toto-knit-front-cuff)')
    assert rig.locator('#toto-knit-front-cuff path').count()==1
    validate_images()
    if width==2048:
     rig.screenshot(path=str(out/f'knit-sheet{sheet}-{pose}.png'),animations='disabled')
     if pose=='neutral': page.screenshot(path=str(out/f'knit-sheet{sheet}-screen.png'),animations='disabled')
  apply('scarf');assert storage()=={'head':'knit','neck':None,'brooch':'star'}
  page.reload();expect(rig).to_be_visible()
  assert storage()=={'head':'knit','neck':None,'brooch':'star'}
  assert ids()==['body','knit','star']
  page.locator('#app-demo-toggle').tap()
  page.locator('[name="gear"]').select_option('D');page.locator('#manual button[type="submit"]').tap()
  expect(page.locator('.wardrobe-layout')).to_have_count(0)
  assert storage()=={'head':'knit','neck':None,'brooch':'star'}
  assert page.evaluate("localStorage.getItem('bungbung-v1')")==old
  page.goto(base)
  expect(page.locator('.toto-motion-stack')).to_have_count(0)
  assert not errors,errors
  assert not failed,failed
  print(f'PASS {width}×{height}: 12 pose switches, 6 accessories, independent remove/reload, D gate, storage isolation and image decode')
  ctx.close()
 browser.close()
