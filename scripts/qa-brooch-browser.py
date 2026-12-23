"""Isolated QA browser check, not a Pleos or actual vehicle test.
Run while serving dist locally: python3 -m http.server 8765 --directory dist
Requires Playwright + Chromium. Optional screenshots are written outside the repo.
"""
import argparse, os
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

parser = argparse.ArgumentParser()
parser.add_argument("--url", default="http://127.0.0.1:8765")
parser.add_argument("--screenshots", type=Path)
args = parser.parse_args()
normal = args.url + "/?android=1&mock=1"
review = normal + "&flowerReview=1"
if args.screenshots:
    args.screenshots.mkdir(parents=True, exist_ok=True)

with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.environ.get("CHROMIUM_PATH", "/usr/bin/chromium"), args=["--no-sandbox"])
    context = browser.new_context(viewport={"width": 2048, "height": 1152}, device_scale_factor=1, has_touch=True)
    page = context.new_page()
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.goto(normal)
    page.locator("#screen-body .app-window").wait_for()
    original = page.evaluate("localStorage.getItem('bungbung-v1')")
    assert original, "ordinary save is present"
    page.goto(review)
    outfit = page.locator(".fitting-art .toto-outfit-stack")
    expect(outfit).to_be_visible()
    def storage():
        return page.evaluate("JSON.parse(localStorage.getItem('bungbung-flower-qa-v1')).outfit")
    def apply(item):
        page.locator(f'[data-item="{item}"]').tap()
        page.locator('[data-action="apply"]').tap()
    def sources():
        return outfit.locator("svg image").evaluate_all("(nodes)=>nodes.map(n=>n.getAttribute('href'))")
    def shot(name):
        if args.screenshots:
            page.screenshot(path=str(args.screenshots / (name+".png")), animations="disabled")
    assert storage()=={"head":None,"neck":None,"brooch":None}
    apply("headphones")
    assert storage()["head"]=="headphones"
    assert sources().count("hmi-assets/cutouts/headphones.webp")==3
    geometry = outfit.locator('svg image[href$="headphones.webp"]').evaluate_all("(nodes)=>nodes.map(n=>[n.getAttribute('x'),n.getAttribute('y'),n.getAttribute('width'),n.getAttribute('height')])")
    assert geometry==[["0","0","670","592.53"]]*3
    apply("flower")
    assert storage()=={"head":"headphones","neck":None,"brooch":"flower"}
    assert sources()[-1]=="hmi-assets/cutouts/flower.webp"
    shot("01-headphones-flower")
    apply("star")
    assert storage()=={"head":"headphones","neck":None,"brooch":"star"}
    expect(outfit).to_have_attribute("aria-label","헤드폰과 별 브로치를 착용한 토토")
    assert "hmi-assets/cutouts/flower.webp" not in sources()
    assert sources()[-1]=="hmi-assets/cutouts/star.webp"
    assert outfit.locator('svg image[href$="headphones.webp"]').count()==3
    shot("02-headphones-star")
    page.reload()
    expect(outfit).to_have_attribute("aria-label","헤드폰과 별 브로치를 착용한 토토")
    assert storage()["brooch"]=="star"
    page.locator('[data-item="cap"]').tap()
    expect(page.locator('[data-action="apply"]')).to_be_disabled()
    assert storage()["brooch"]=="star"
    apply("star")
    assert storage()=={"head":"headphones","neck":None,"brooch":None}
    expect(outfit).to_have_attribute("aria-label","헤드폰을 쓴 토토")
    shot("03-headphones-only")
    apply("star")
    apply("headphones")
    assert storage()=={"head":None,"neck":None,"brooch":"star"}
    expect(outfit).to_have_attribute("aria-label","별 브로치를 착용한 토토")
    shot("04-star-only")
    page.reload()
    expect(outfit).to_have_attribute("aria-label","별 브로치를 착용한 토토")
    page.locator('#app-demo-toggle').tap()
    page.locator('[name="gear"]').select_option("D")
    page.locator('#manual button[type="submit"]').tap()
    expect(page.locator(".wardrobe-layout")).to_have_count(0)
    assert storage()["brooch"]=="star", "demo does not change saved outfit"
    assert page.evaluate("localStorage.getItem('bungbung-v1')")==original
    assert not errors, errors
    page.goto(normal)
    expect(page.locator(".toto-outfit-stack")).to_have_count(0)
    assert page.evaluate("localStorage.getItem('bungbung-flower-qa-v1')") is not None
    print("PASS: Fit4 exact geometry, flower/star mutual exclusion, independent removal, locked item, reload, D-mode hide, normal-save isolation.")
    browser.close()
