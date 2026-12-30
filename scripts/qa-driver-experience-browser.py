from pathlib import Path
from playwright.sync_api import sync_playwright,expect
import os,json
base=os.environ.get("TOTO_BASE","http://127.0.0.1:8767")+"/?android=1"
out=Path(os.environ.get("TOTO_SCREENSHOTS","/tmp/toto-driver-v6"));out.mkdir(exist_ok=True,parents=True)
with sync_playwright() as p:
 b=p.chromium.launch(executable_path=os.environ.get("CHROMIUM_PATH","/tmp/chromium"),args=["--no-sandbox"])
 for w,h in [(1680,1210),(1120,720)]:
  ctx=b.new_context(viewport={"width":w,"height":h},has_touch=True)
  page=ctx.new_page();errors=[];bad=[]
  page.on("pageerror",lambda e:errors.append(str(e)))
  page.on("response",lambda r:bad.append((r.status,r.url)) if r.status>=400 else None)
  def send(**vals):
   page.evaluate("""vals=>{for(const [item,val] of Object.entries(vals)){let ok=val!==null;window.dispatchEvent(new CustomEvent('bungbung-vehicle',{detail:{item,[item]:val,status:ok?'OK':'UNSUPPORTED',source:item==='odometerKm'?'pleos-sdk':'aaos-car',state:ok?'live':'unsupported',connected:ok,supported:ok,receivedAt:ok?Date.now():0}}))}}""",vals)
   page.wait_for_timeout(130)
  def tap(selector): page.locator(selector).first.tap();page.wait_for_timeout(180)
  def shot(name): page.screenshot(path=str(out/(str(w)+"-"+name+".png")),animations="disabled")
  def text():return page.locator("#screen-body").inner_text()
  def layers(sel):return page.locator(sel+" svg image").evaluate_all("(nodes)=>nodes.map(n=>n.dataset.layer)")
  def storage():return page.evaluate("JSON.parse(localStorage.getItem('bungbung-v1'))")
  def image_check(sel):assert page.locator(sel).evaluate("""async el=>{await Promise.all([...el.querySelectorAll('svg image')].map(n=>new Promise((res,rej)=>{const i=new Image();i.onload=res;i.onerror=rej;i.src=n.getAttribute('href')})));return true;}""")
  page.goto(base);expect(page.locator(".locked")).to_be_visible()
  send(uxRestricted=False,gear="P",odometerKm=42000,tripDistanceKm=0,tripTimeMin=0)
  tap('[data-action="welcome-start"]');assert "오늘 주행 기록이 없어요" in text()
  expect(page.locator('.room-composite-pet .toto-motion-stack')).to_be_visible()
  assert layers('.room-composite-pet')==['character_body','character_head','character_ears']
  shot('home-no-outfit')
  tap('[data-page="closet"]')
  tap('[data-item="knit"]');assert '평소 주행 중 외기온 3°C 이하 기록' in text();assert page.locator('[data-action="apply"]').is_disabled()
  tap('[data-item="headphones"]');tap('[data-action="apply"]')
  tap('[data-item="scarf"]');assert page.locator('[data-action="apply"]').is_disabled()
  assert '어린이부터 착용 가능' in text()
  # Seed an old saved scarf to verify the legacy choice is preserved but not painted.
  page.evaluate("const s=JSON.parse(localStorage.getItem('bungbung-v1'));s.outfit.neck='scarf';localStorage.setItem('bungbung-v1',JSON.stringify(s))")
  page.reload();send(uxRestricted=False,gear="P",odometerKm=42000,tripDistanceKm=0,tripTimeMin=0)
  tap('[data-page="closet"]')
  assert layers('.fitting-art')==['character_body','character_head','headphones_back','character_ears','headphones_front']
  image_check('.fitting-art');shot('closet')
  tap('[data-page="home"]')
  assert layers('.room-composite-pet')==['character_body','character_head','headphones_back','character_ears','headphones_front']
  image_check('.room-composite-pet');shot('room-dressed')
  page.reload();send(uxRestricted=False,gear="P",odometerKm=42000,tripDistanceKm=0,tripTimeMin=0)
  assert 'muffler_front' not in layers('.room-composite-pet') and storage()['outfit']['neck']=='scarf'
  tap('[data-page="closet"]')
  send(gear="D",uxRestricted=True,odometerKm=42150,tripDistanceKm=None,tripTimeMin=None,rangeRemainingKm=49,wiperState="LOW")
  assert page.locator('#screen-body button:visible').count()==0
  assert '와이퍼 작동 중' in text() and '비가 와요' not in text()
  assert page.locator('.drive-character .toto-rig-stack').is_visible()
  assert '연료 부족' not in text() # live range stays display-only
  shot('driving')
  send(uxRestricted=None);expect(page.locator('.locked')).to_be_visible()
  send(uxRestricted=True,gear="D",odometerKm=42300)
  send(gear="P",uxRestricted=False)
  expect(page.locator('[data-action="confirm-bundle"]')).to_be_visible()
  assert storage()['ackStage']==1
  assert '어린이 토토로 성장했어요' in text() and '첫 드라이브' in text()
  shot('reunion')
  # One action acknowledges both badges and growth, returns to interrupted wardrobe.
  tap('[data-action="confirm-bundle"]')
  assert storage()['ackStage']==2 and storage()['queuedEvents']==[];assert page.locator('.wardrobe-layout').is_visible()
  assert layers('.fitting-art')==['character_body','muffler_front','character_head','headphones_back','character_ears','headphones_front']
  tap('[data-page="home"]')
  assert '오늘 기록을 아직 불러오지 못했어요' in text()
  assert '함께 300 km' in text()
  assert 'kid_base_noscarf' in page.locator('.room-composite-pet [data-layer="character_body"]').get_attribute('href')
  shot('child-room')
  tap('[data-page="growth"]')
  assert page.locator('.growth-card .toto-rig-stack').count()==2
  assert page.locator('.growth-card.future .toto-rig-stack').count()==0
  assert page.locator('.growth-card.future .stage-lock').count()==2
  shot('growth')
  tap('[data-page="home"]')
  tap('[data-action="summary"]')
  assert text().count("차량 정보 미수신")==2
  assert 'muffler_front' in layers('.reunion-portrait')
  shot('summary-missing')
  tap('[data-action="confirm"]')
  send(tripDistanceKm=0,tripTimeMin=None);assert '0 km · 일부 정보 미수신' in text()
  send(tripTimeMin=0);assert '오늘 주행 기록이 없어요' in text()
  send(tripDistanceKm=30,tripTimeMin=55);assert '30 km · 55분' in text()
  # Safety signal expiry without new packet. Simulate wall-clock advance.
  page.evaluate("window.__qaOriginalNow=Date.now;Date.now=()=>window.__qaOriginalNow()+16000")
  page.wait_for_timeout(1400);expect(page.locator('.locked')).to_be_visible()
  assert page.locator('#screen-body button:visible').count()==0
  page.evaluate("Date.now=window.__qaOriginalNow")
  send(uxRestricted=False,gear="P",odometerKm=42300)
  assert page.locator('.room-composite-pet').is_visible()
  assert not errors,errors;assert not bad,bad
  print(f'PASS {w}×{h}: normal app, P/D/unknown/stale, owned vs locked, independent outfit + room + reload, grouped rewards, restore interrupted page, missing/zero/partial and same child outfit')
  ctx.close()
 # Native origin lifecycle, using locally intercepted assets (not an actual WebView).
 ctx=b.new_context(viewport={"width":1680,"height":1210},reduced_motion="reduce",has_touch=True)
 page=ctx.new_page()
 import mimetypes
 root=Path(__file__).resolve().parents[1]/"dist"
 def handler(route):
  from urllib.parse import urlparse
  rel=urlparse(route.request.url).path.removeprefix("/assets/")
  file=(root/rel).resolve()
  if not file.is_relative_to(root) or not file.is_file():route.abort();return
  route.fulfill(status=200,content_type=mimetypes.guess_type(str(file))[0] or "application/octet-stream",body=file.read_bytes())
 page.route("https://appassets.androidplatform.net/assets/**",handler)
 page.goto("https://appassets.androidplatform.net/assets/index.html?android=1")
 page.locator("#screen-body").wait_for()
 send(uxRestricted=False,gear="P",odometerKm=0)
 expect(page.locator(".locked")).to_be_visible() # no foreground yet
 page.evaluate("window.__bungbungMotionForeground=true;window.dispatchEvent(new Event('bungbung-motion-foreground'))")
 expect(page.locator("#pet-name")).to_be_visible()
 tap('[data-action="welcome-start"]')
 expect(page.locator(".room-composite-pet")).to_be_visible()
 tap('[data-page="closet"]')
 # Identical heartbeat doesn't replace the wardrobe node.
 page.evaluate("window.qaWardrobe=document.querySelector('.wardrobe-layout')")
 send(uxRestricted=False,gear="P",odometerKm=0)
 assert page.evaluate("window.qaWardrobe===document.querySelector('.wardrobe-layout')")
 page.evaluate("window.__bungbungMotionForeground=false;window.dispatchEvent(new Event('bungbung-motion-foreground'))")
 expect(page.locator(".locked")).to_be_visible()
 assert page.locator('#screen-body button:visible').count()==0
 page.evaluate("window.__bungbungMotionForeground=true;window.dispatchEvent(new Event('bungbung-motion-foreground'))")
 expect(page.locator(".wardrobe-layout")).to_be_visible()
 print("PASS simulated native asset origin: foreground gate, unchanged heartbeat preserves wardrobe node, background lock and return")
 ctx.close()
 b.close()
