"""Check the built site at a project path, with external requests intercepted."""
import os, json, threading, tempfile, shutil
from functools import partial
from pathlib import Path
from http.server import SimpleHTTPRequestHandler,ThreadingHTTPServer
from playwright.sync_api import sync_playwright
root=Path(__file__).resolve().parents[1]
slug=json.loads((root/'tool.json').read_text())['id']
class Quiet(SimpleHTTPRequestHandler):
    def log_message(self,*args):pass
with tempfile.TemporaryDirectory() as tmp:
    shutil.copytree(root/'dist',Path(tmp)/slug)
    server=ThreadingHTTPServer(('127.0.0.1',0),partial(Quiet,directory=tmp))
    threading.Thread(target=server.serve_forever,daemon=True).start()
    base=f'http://127.0.0.1:{server.server_port}/{slug}/'
    (root/'browser-checks').mkdir(exist_ok=True)
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=os.getenv("CHROMIUM_PATH") or None)
        for width in (1280,320):
            page=browser.new_page(viewport=dict(width=width,height=900))
            errors=[]
            page.on('pageerror',lambda exc:errors.append(str(exc)))
            page.route('**/assets/tool-metrics.js',lambda r:r.fulfill(body='',content_type='text/javascript'))
            page.goto(base)
            page.wait_for_selector('#verdict h3')
            assert '111.50' in page.inner_text('#verdict')
            handoff='/repairreceipt/#a=2359704&b=4005825&oldKwh=439&newKwh=298'
            assert page.get_attribute('#repair-pair','href')==handoff
            assert '141 kWh less' in page.inner_text('#repair-rating')
            assert '$21.15 saved' in page.inner_text('#repair-rating')
            assert page.get_attribute('#repair-pair','referrerpolicy')=='no-referrer'
            page.click('#repair-jump')
            assert page.locator('#repair').bounding_box()['y']<60 and page.url==base
            page.click('#swap')
            assert page.input_value('#extra')=='-100'
            assert 'A costs' in page.inner_text('#verdict')
            assert 'oldKwh=298&newKwh=439' in page.get_attribute('#repair-pair','href')
            page.click('#swap')
            assert page.input_value('#extra')=='100'
            assert page.get_attribute('#repair-pair','href')==handoff
            assert 'appliance=4005825' in page.locator('#models a').last.get_attribute('href')
            page.fill('#extra','300')
            assert page.get_attribute('#repair-pair','href')==handoff
            assert 'A costs' in page.inner_text('#verdict')
            page.goto(page.locator('#share').evaluate('a=>a.href'))
            page.reload()
            page.wait_for_selector('#verdict h3')
            assert page.input_value('#extra')=='300'
            page.fill('#qa','no-such-fridge')
            assert page.is_hidden('#results')
            assert not page.get_attribute('#repair-pair','href')
            page.click('#reset')
            page.fill('#qb','LB12C2000Z')
            assert page.input_value('#b')=='4005825'
            page.fill('#years','0')
            assert page.is_hidden('#timeline')
            assert page.is_hidden('#quick') and page.is_disabled('#swap')
            assert page.is_hidden('#repair') and not page.get_attribute('#repair-pair','href')
            page.click('#reset')
            page.goto(base+'#a=4005825&b=4005825')
            page.wait_for_function("document.getElementById('a').value==='4005825'")
            assert page.input_value('#b')=='4005825'
            assert page.is_hidden('#repair') and not page.get_attribute('#repair-pair','href')
            page.goto(base+'#a=4005825&b=2359704&rate=20&years=4&extra=-11')
            page.wait_for_selector('#repair')
            assert page.get_attribute('#repair-pair','href')=='/repairreceipt/#a=4005825&b=2359704&oldKwh=298&newKwh=439'
            assert '$28.20 extra' in page.inner_text('#repair-rating')
            saved=page.url
            page.click('button[data-go="prices"]')
            assert page.url==saved and page.input_value('#extra')=='-11'
            assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
            page.goto(base+'?region=ns#compare=2359704')
            page.wait_for_selector('#origin-note')
            assert page.input_value('#a')=='2359704' and page.input_value('#extra')=='0'
            assert page.get_attribute('#bill-pair','href')=='/tariffbench/?region=ns#first=2359704&second='+page.input_value('#b')
            page.goto(base+'?region=mb#compare=2359704&compare=4005825')
            page.wait_for_selector('#missing')
            assert page.is_hidden('#results') and not page.get_attribute('#bill-pair','href')
            page.click('#reset')
            page.wait_for_selector('#verdict h3')
            assert not errors,errors
            page.route('**/settings.json',lambda r:r.fulfill(json={"a":"2359704","b":"4518603","tolerance":.15,"rate":12,"years":8,"extra":0}))
            page.reload()
            page.wait_for_selector('#repair-pair')
            assert page.input_value('#b')=='4518603'
            assert page.inner_text('#tolerance')=='15%'
            assert 'newKwh=285' in page.get_attribute('#repair-pair','href')
            page.unroute('**/settings.json')
            page.reload()
            page.wait_for_selector('#repair-pair')
            page.screenshot(path=root/'browser-checks'/f'{width}.png',full_page=True)
            for route, id_a, id_b, years, bill in [
                ('frigidaire-ffht1820v','2380780','2380779','5','$63.00'),
                ('fisher-paykel-rf210','4740555','4740557','10','$216.00'),
                ('mini-fridge-4-4','2399464','2336699','4','$61.80'),
                ('side-by-side-25-6','4570215','2399216','10','$172.50'),
            ]:
                page.locator(f'.label-links a[href="./compare/{route}/"]').click()
                page.wait_for_selector('.open-pair')
                assert page.evaluate('document.documentElement.scrollWidth<=innerWidth'),route
                assert bill in page.inner_text('#cost')
                assert page.locator('h1').count() == 1
                page.locator('.open-pair').click()
                page.wait_for_selector('#verdict h3')
                assert page.input_value('#a')==id_a and page.input_value('#b')==id_b
                assert page.input_value('#years')==years and page.input_value('#extra')=='0'
                assert page.input_value('#rate')=='15' and bill in page.inner_text('#verdict')
                assert not errors,errors
            assert page.is_hidden('#showdown')
            page.goto(base+'#fridge=2399464,4518603&view=play')
            page.wait_for_selector('#pick-a')
            assert page.inner_text('#edition-tag').startswith('Sample')
            assert page.locator('#rounds option').count()==7
            assert page.is_hidden('#payoff')
            page.press('#pick-a','Enter')
            assert 'Correct! A uses 44 kWh' in page.inner_text('#challenge')
            assert '$6.60' in page.inner_text('#annual-gap')
            assert page.url.endswith('#fridge=2399464,4518603&view=answer')
            assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
            page.fill('#game-rate','-1')
            assert page.is_disabled('#use-pair')
            page.fill('#game-rate','20')
            page.click('#use-pair')
            assert page.input_value('#extra')=='0' and '$8.80' in page.inner_text('#verdict')
            assert page.input_value('#a')=='2399464' and page.input_value('#b')=='4518603'
            page.click('#swap')
            page.click('#play-pair')
            assert page.url.endswith('#fridge=4518603,2399464&view=play')
            page.click('#duel button')
            assert 'B uses 44' in page.inner_text('#challenge')
            page.reload()
            page.wait_for_selector('#payoff')
            assert 'B uses 44' in page.inner_text('#challenge')
            page.select_option('#rounds','2')
            page.click('#pick-tie')
            assert 'Correct! An exact tie' in page.inner_text('#challenge')
            page.click('#another')
            assert 'With ice maker' in page.inner_text('#duel')
            page.goto(base+'#fridge=1,2&view=answer')
            page.wait_for_selector('#stale')
            assert page.is_hidden('#payoff')
            assert not errors,errors
            page.close()
        browser.close()
    server.shutdown()
print('Desktop and phone checks passed')
