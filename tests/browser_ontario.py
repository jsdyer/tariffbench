"""Exercise local-file privacy, meter parsing and the published Ontario examples."""
from pathlib import Path


def meter_xml(multiplier=0, channel=1):
    rows = ''.join(
        f'<e:IntervalReading><e:timePeriod><e:duration>3600</e:duration><e:start>{1793505600 + 3600*i}</e:start></e:timePeriod><e:value>{1000 if multiplier==0 else 1}</e:value></e:IntervalReading>'
        for i in range(721))
    return f"""<?xml version="1.0"?>
<feed xmlns="http://www.w3.org/2005/Atom" xmlns:e="http://naesb.org/espi">
<entry><link rel="self" href="/UsagePoint/2/MeterReading/1"/><link rel="related" href="/ReadingType/7"/><content><e:MeterReading/></content></entry>
<entry><link rel="self" href="/ReadingType/7"/><content><e:ReadingType>
<e:accumulationBehaviour>4</e:accumulationBehaviour><e:commodity>1</e:commodity><e:flowDirection>{channel}</e:flowDirection><e:kind>12</e:kind><e:uom>72</e:uom><e:powerOfTenMultiplier>{multiplier}</e:powerOfTenMultiplier>
</e:ReadingType></content></entry>
<entry><link rel="self" href="/UsagePoint/2/MeterReading/1/IntervalBlock/2"/><content>
<e:IntervalBlock>{rows}</e:IntervalBlock></content></entry></feed>"""


def check_ontario(page, root, screenshots=None):
    page.set_default_timeout(40000)
    page.goto(root+'ontario/#overnight', wait_until='domcontentloaded', timeout=90000)
    page.wait_for_selector('#ranked .low strong')
    assert page.inner_text('#ranked .low strong') == '$98.36'
    assert page.inner_text('#verdict').startswith('Ultra-low')
    assert '917.56' in page.inner_text('#caption')
    assert page.locator('#bars .col').count()==24
    page.locator('#hour').press('ArrowRight')
    assert '01:00' in page.inner_text('#readout')
    page.locator('#dinner').click()
    assert page.inner_text('#ranked .low strong') == '$102.77'
    assert '$85.68' in page.inner_text('#tip')
    page.locator('#kwh').fill('')
    assert not page.is_visible('#totals') and page.is_visible('#invalid')
    page.locator('#kwh').fill('12')
    assert page.is_visible('#totals')
    page.locator('#mode').select_option('move')
    assert 'kWh moved' in page.inner_text('#tip')
    assert '665.56 kWh' in page.inner_text('#tip')
    page.locator('#mode').select_option('add')
    page.locator('#duration').select_option('8')
    assert page.is_disabled('#dinner')
    page.locator('[data-demo=overnight]').click()
    assert page.inner_text('#ranked .low strong')=='$98.36'
    if screenshots:
        page.screenshot(path=str(screenshots/'ontario.png'), full_page=True, timeout=120000)
    assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
    requests=[]
    def log(req):
        if req.url.startswith(('http:','https:')):
            requests.append(req.url)
    page.on('request',log)
    def load(content, ext='xml'):
        page.set_input_files('#file',{'name':'PRIVATE.'+ext, 'mimeType':'application/xml' if ext=='xml' else 'text/csv', 'buffer':content.encode()})
        page.wait_for_function("!document.getElementById('feed').textContent.includes('Checking')")
    for power in [0,3]:
        load(meter_xml(power))
        assert '721 kWh' in page.inner_text('#caption'),page.inner_text('#importError')+' '+page.inner_text('#feed')
        assert 'Green Button' in page.inner_text('#feed')
        assert page.input_value('#mode')=='base'
    with page.expect_download() as event:
        page.locator('#csv').click()
    f=event.value
    csv=Path(f.path()).read_text()
    assert len(csv.splitlines())==722 and 'PRIVATE' not in csv
    assert '2026-11-01T01:00-04:00,1' in csv and '2026-11-01T01:00-05:00,1' in csv
    load(csv,'csv')
    assert '721 kWh' in page.inner_text('#caption')
    load('\n'.join(csv.splitlines()[:-1]),'csv')
    assert not page.is_visible('#desk') and '1 incomplete hour' in page.inner_text('#skipped')
    load(csv+csv.splitlines()[1],'csv')
    assert 'overlap' in page.inner_text('#importError')
    assert not page.is_visible('#desk')
    load(meter_xml(channel=19))
    assert 'forward electricity' in page.inner_text('#importError')
    load('<!DOCTYPE test><test/>')
    assert 'DTD' in page.inner_text('#importError')
    assert not requests, requests
    page.remove_listener('request',log)
    assert 'PRIVATE' not in page.url
    page.click('#reset')
    page.wait_for_selector('#ranked .low strong')
    assert page.inner_text('#ranked .low strong')=='$98.36'
    page.evaluate("location.hash='#evening&kwh=12.5'")
    page.wait_for_function("document.getElementById('kwh').value==='12.5'")
    assert '928.06 kWh' in page.inner_text('#caption')
    for w in [390,320]:
        page.set_viewport_size({'width':w,'height':860})
        assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
        if w==390 and screenshots:
            page.screenshot(path=str(screenshots/'ontario-mobile.png'),full_page=True, timeout=120000)
    page.emulate_media(media='print')
    assert page.is_visible('#caption')
    page.emulate_media(media='screen')
