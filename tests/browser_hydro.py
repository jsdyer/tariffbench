"""Check a direct historical record, the home entry and both exports."""


def check_hydro(page, base, screenshots):
    url = base + 'bc-hydro-history/'
    # A slow or unavailable module must not expose responsive-looking presets that ignore taps.
    page.route("**/history.mjs*", lambda route: route.abort())
    page.goto(url)
    assert page.is_disabled('[data-years="1994,2003"]')
    assert page.is_disabled('#unit')
    assert page.inner_text('#first') == '$16.25'
    page.unroute("**/history.mjs*")
    page.goto(base)
    page.locator('.history-link').press('Enter')
    page.wait_for_url(url)
    for width in (320, 390, 1280):
        page.set_viewport_size({'width': width, 'height': 844})
        page.goto(url)
        page.wait_for_selector('#chart polyline', state='attached')
        assert page.locator('#rate option').count() == 50
        assert page.locator('#from option').count() == 52
        assert page.inner_text('#second') == '$89.08'
        assert page.locator('#second').bounding_box()['y'] < 600
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
        page.screenshot(path=screenshots / f'bc-history-{width}.png')
        page.locator('[data-years="1994,2003"]').press('Enter')
        assert 'Same monthly cost' in page.inner_text('#change')
        page.reload()
        page.wait_for_selector('#chart polyline', state='attached')
        assert page.inner_text('#first') == '$61.16' == page.inner_text('#second')
        page.locator('#chart').click(position={'x': 34, 'y': 70})
        assert page.input_value('#to') == '1962'
        page.select_option('#from','1965')
        assert page.inner_text('#first') == '$14.00'
        page.fill('#unit','70')
        assert page.inner_text('#unit-price').startswith('5¢')
        page.locator('#blocks button').nth(2).press('Enter')
        assert page.input_value('#unit') == '296'
        assert '0.9¢' in page.inner_text('#unit-price')
        page.locator('[data-rate="2008-10-01-final"]').click()
        assert '7.21¢' in page.inner_text('#unit-price')
        page.reload()
        page.wait_for_selector('#chart polyline', state='attached')
        assert page.input_value('#rate') == '2008-10-01-final'
        assert page.input_value('#unit') == '1351'
        assert page.input_value('#from') == '1965'
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
        page.fill('#unit','0')
        assert page.is_disabled('[data-share="rates"]')
        page.fill('#unit','1350')
        assert '5.46¢' in page.inner_text('#unit-price')
    for stem, length in [('bills',53),('rates',51)]:
        with page.expect_download() as download:
            page.click(f'a[download][href="./{stem}.csv"]')
        assert len(download.value.path().read_text().splitlines()) == length
