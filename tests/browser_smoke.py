"""Exercise the built electricity calculator at a project subpath in Chromium."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import json
import os
import shutil
import tempfile
import threading
from playwright.sync_api import sync_playwright
from browser_ontario import check_ontario
from browser_hydro import check_hydro

ROOT = Path(__file__).resolve().parents[1]


class QuietHandler(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


def main():
    screenshots = ROOT / "browser-checks"
    screenshots.mkdir(exist_ok=True)
    with tempfile.TemporaryDirectory() as temporary:
        shutil.copytree(ROOT / "dist", Path(temporary) / "tariffbench")
        server = ThreadingHTTPServer(("127.0.0.1", 0), partial(QuietHandler, directory=temporary))
        threading.Thread(target=server.serve_forever, daemon=True).start()
        try:
            with sync_playwright() as p:
                options = {"executable_path": os.environ["CHROMIUM_PATH"]} if os.environ.get("CHROMIUM_PATH") else {}
                browser = p.chromium.launch(args=["--disable-gpu"], timeout=90000, **options)
                page = browser.new_page(viewport={"width": 1280, "height": 1000}, accept_downloads=True)
                errors = []
                page.on("pageerror", lambda error: errors.append(str(error)))
                page.goto(f"http://127.0.0.1:{server.server_port}/tariffbench/")
                page.wait_for_selector('[data-plan="bc-tiered"]')
                page.locator('#shift').fill('100')
                assert page.inner_text('#shift-percent')=='100%'
                assert page.locator('#shift-bills p').count()==2
                assert page.locator('#added-kwh').inner_text() == '43.2'
                assert page.locator('#total-kwh').inner_text() == '643.2'
                assert page.locator('[data-plan="bc-tiered"] .plan-price strong').first.inner_text() == '$82.13'
                assert page.locator('[data-plan="bc-tiered"] .increment strong').inner_text() == '$5.05'
                assert page.evaluate('localStorage.length') == 0
                assert page.inner_text('#meter-cost') == '$5.05'
                assert page.inner_text('#share-reading') == '6.72%'
                page.select_option('#meter-plan','bc-flat')
                assert page.inner_text('#meter-cost') == page.inner_text('[data-plan="bc-flat"] .increment strong')
                page.locator('#test-hours').fill('8')
                assert '14.4 kWh' in page.inner_text('#test-result')
                assert page.inner_text('#added-kwh') == '43.2'
                page.click('#use-hours')
                assert page.input_value('#devices [data-key="hours"]') == '8'
                assert page.inner_text('#added-kwh') == '14.4'
                assert page.input_value('#meter-plan') == 'bc-flat'
                page.fill('#devices [data-key="hours"]','24')
                page.select_option('#meter-plan','bc-tiered')
                page.locator('#base-kwh').fill('650')
                assert page.locator('[data-plan="bc-tiered"] .increment strong').inner_text() == '$5.65'
                page.locator('#days').fill('')
                assert page.locator('#validation').is_visible()
                assert page.locator('#result-content').is_hidden()
                assert page.locator('#export-csv').is_disabled()
                assert page.locator('#runtime').is_hidden()
                assert page.inner_text('#meter-cost') == '—'
                assert page.locator('#needle').is_hidden()
                page.locator('#days').fill('30')
                page.locator('#base-night').fill('90')
                page.locator('#base-peak').fill('20')
                assert page.locator('#validation').is_visible()
                page.locator('#region').select_option('ns')
                assert page.locator('#validation').is_hidden()
                assert page.locator('#months-field').is_visible()
                assert page.locator('#time-card').is_hidden()
                assert page.locator('#meter-plan').is_disabled()
                assert page.input_value('#meter-plan') == 'ns-standard'
                page.locator('#months').fill('2')
                assert page.locator('.plan').count() == 1
                page.locator('#add-device').click()
                page.locator('.device').last.locator('[data-key="name"]').fill('<img src=x onerror="alert(1)">')
                assert page.locator('img').count() == 0
                page.locator('#save').click()
                page.locator('#base-kwh').fill('1')
                page.locator('#restore').click()
                assert page.locator('#base-kwh').input_value() == '650'
                assert page.locator('.device').count() == 2
                with page.expect_download() as download:
                    page.locator('#export-json').click()
                scenario = json.loads(Path(download.value.path()).read_text())
                assert scenario['scenario']['months'] == 2
                assert scenario['scenario']['devices'][1]['name'].startswith('<img')
                scenario['scenario']['baseKwh'] = 777
                page.locator('#import-file').set_input_files({'name': 'scenario.json', 'mimeType': 'application/json', 'buffer': json.dumps(scenario).encode()})
                page.wait_for_function('document.querySelector("#base-kwh").value === "777"')
                with page.expect_download() as download:
                    page.locator('#export-csv').click()
                assert json.loads((ROOT / 'web/rates.json').read_text())['edition'] in Path(download.value.path()).read_text()
                page.locator('#forget').click()
                assert page.evaluate('localStorage.length') == 0
                page.locator('#region').select_option('bc')
                page.locator('#base-night').fill('33.3333333333')
                page.locator('#base-peak').fill('20.8333333333')
                page.locator('#appliance-model option').first.wait_for(state='attached')
                before=page.locator('#devices .device').count()
                page.locator('#appliance-query').fill('Whirlpool')
                page.locator('#add-appliance').click()
                assert page.locator('#devices .device').count()==before+1
                assert 'Added' in page.inner_text('#appliance-added')
                assert 'kWh/yr' in page.locator('#devices .device').last.locator('[data-key="name"]').input_value()
                page.screenshot(path=str(screenshots / 'desktop.png'), full_page=True, timeout=120000)
                page.set_viewport_size({'width': 390, 'height': 844})
                assert page.evaluate('document.documentElement.scrollWidth <= window.innerWidth')
                page.screenshot(path=str(screenshots / 'mobile.png'), full_page=True, timeout=120000)
                sample = json.loads((ROOT / 'dist/data/appliances.json').read_text())['records'][0]
                page.goto(f"http://127.0.0.1:{server.server_port}/tariffbench/?from=label#appliance={sample['id']}")
                page.wait_for_function("model => document.querySelector('#devices [data-key=name]')?.value.includes(model)", arg=sample['model'])
                assert page.locator('#devices .device').count()==1
                for province, slug, plan, expected in [
                    ('mb', 'manitoba-hydro-electricity-cost', 'mb-standard', '$4.31'),
                    ('sk', 'saskpower-electricity-cost', 'sk-standard', '$6.69'),
                ]:
                    page.goto(f"http://127.0.0.1:{server.server_port}/tariffbench/{slug}/")
                    assert expected in page.locator('.hero').inner_text()
                    page.get_by_role('link', name='Open this example in the calculator').click()
                    page.wait_for_selector(f'[data-plan="{plan}"]')
                    assert page.locator('#region').input_value() == province
                    assert page.locator(f'[data-plan="{plan}"] .increment strong').inner_text() == expected
                    assert page.locator('#time-card').is_hidden()
                    assert page.evaluate('document.documentElement.scrollWidth <= window.innerWidth')
                base=f'http://127.0.0.1:{server.server_port}/tariffbench/'
                records=json.loads((ROOT/'dist/data/appliances.json').read_text())['records']
                a,b=[r['id'] for r in records if r.get('capacityFt3')][:2]
                fragment=f'#first={a}&second={b}'
                page.goto(base+'?region=ns'+fragment)
                page.wait_for_selector('#side-by-side article')
                assert page.locator('#side-by-side article').count()==1
                page.click('.bench-nav a[href="#fridges"]')
                assert page.url.endswith(fragment)
                assert page.evaluate("document.activeElement.id") == 'fridges'
                page.click('#side-by-side button')
                page.select_option('#region','bc')
                page.click('#return-comparison')
                assert page.url.endswith(fragment)
                assert page.locator('#side-by-side article').count()==4
                assert page.get_attribute('#side-by-side a','href')==f'/tariffbench/applianceplate/?region=bc#a={a}&b={b}'
                page.fill('#days','')
                assert page.locator('#side-by-side article').count()==0
                page.goto(base+'?region=zz'+fragment)
                page.wait_for_selector('#side-by-side h2')
                assert 'unavailable' in page.inner_text('#side-by-side')
                page.evaluate("sessionStorage.setItem('coolcode:tariffbench:heat-v1',JSON.stringify({version:1,at:Date.now(),region:'mb',low:1200,high:2000}))")
                page.goto(base+'#heating')
                page.wait_for_selector('#side-by-side article')
                assert page.url==base and page.input_value('#region')=='mb'
                assert not page.evaluate("sessionStorage.getItem('coolcode:tariffbench:heat-v1')")
                assert page.evaluate('document.documentElement.scrollWidth <= window.innerWidth')
                page.set_viewport_size({'width':1280,'height':980})
                check_ontario(page, base, screenshots)
                page.set_viewport_size({'width':390,'height':844})
                page.goto(base+'?region=sk')
                page.locator('[data-fridge-game]').first.click()
                page.wait_for_selector('#pick-a')
                assert page.input_value('#area') == 'sk'
                page.click('#pick-a')
                page.fill('#game-rate', '22.14')
                page.wait_for_selector('#winner-bill')
                pair = page.url.split('#fridge=')[1].split('&')[0].split(',')
                records = json.loads((ROOT/'dist/data/appliances.json').read_text())['records']
                winner = min((r for r in records if r['id'] in pair), key=lambda r: r['annualKwh'])
                assert page.get_attribute('#winner-bill','href') == '/tariffbench/?region=sk#appliance='+winner['id']
                assert page.evaluate('document.documentElement.scrollWidth <= window.innerWidth')
                page.click('#winner-bill')
                page.wait_for_function("model => document.querySelector('#devices [data-key=name]')?.value.includes(model)", arg=winner['model'])
                assert page.input_value('#region') == 'sk'
                assert page.locator('#devices .device').count() == 1
                for width in (320,390,1180):
                    page.set_viewport_size({'width':width,'height':890})
                    page.goto(base+'away-watts/')
                    page.wait_for_selector('#results')
                    assert '300 W' in page.inner_text('#headline')
                    assert '9.57' in page.inner_text('#energy')
                    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
                    page.locator('#step').fill('350')
                    assert 'No jump' in page.inner_text('#headline')
                    page.set_input_files('#file',str(ROOT/'web/ontario/sample.csv'))
                    page.wait_for_function("document.querySelector('#dataset').textContent.includes('CSV')")
                    assert page.input_value('#place')=='all'
                    page.click('#demo')
                    with page.expect_download() as export:
                        page.click('#csv')
                    assert len(export.value.path().read_text().splitlines())==11
                    page.click('#carry')
                    page.wait_for_selector('#devices [data-key=watts]')
                    assert page.input_value('#devices [data-key=watts]')=='300'
                    assert page.input_value('#devices [data-key=hours]')=='1'
                page.set_viewport_size({'width':390, 'height':844})
                page.goto(base + '?region=mb')
                page.wait_for_selector('[data-heating][href$="#area=MB"]')
                page.locator('.heating-example a').press('Enter')
                page.wait_for_function("document.querySelector('#annualUnits').value==='12000'")
                assert page.input_value('#area') == 'MB'
                assert page.get_attribute('body', 'data-tool-id') == 'heatbench'
                page.fill('#annualUnits', '13000')
                page.locator('#check-power').press('Enter')
                page.wait_for_selector('#side-by-side article')
                assert page.locator('#side-by-side article').first.bounding_box()['y'] < 844
                assert page.input_value('#region') == 'mb'
                assert page.url == base and '13000' not in page.url
                assert page.get_attribute('#side-by-side a','href') == './heatbench/#area=MB'
                page.click('#side-by-side a')
                page.wait_for_function("document.querySelector('#area').value==='MB'")
                assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
                check_hydro(page, base, screenshots)
                assert not errors, errors
                browser.close()
            print('Browser checks passed: rates, tiers, invalid states, provider switch, custom devices, save/load, JSON/CSV and mobile layout')
        finally:
            server.shutdown()


if __name__ == '__main__':
    main()
