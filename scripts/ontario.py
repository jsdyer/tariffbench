"""Build Ontario's self-contained calculator page from its reviewed prices."""
from datetime import date
from html import escape
import json
import re

from search_metadata import add_search_metadata


def write_ontario(stage, tool, on_coolcode, reporting):
    folder = stage / 'ontario'
    edition = json.loads((folder / 'edition.json').read_text())
    title = 'Ontario electricity plan comparison'
    description = ('Compare Ontario TOU, Tiered and Ultra-Low Overnight electricity costs. '
                   'Open Green Button XML or an hourly CSV privately, then try different EV charging times.')
    page = (folder / 'index.html').read_text()
    reviewed, effective, review_by = [date.fromisoformat(edition[k]) for k in ('reviewed', 'effective', 'reviewBy')]
    if review_by < reviewed or review_by < effective:
        raise ValueError('Check the Ontario rate review dates')
    for year, days in edition['holidays'].items():
        if len(set(days)) < 10 or len(set(days)) != len(days):
            raise ValueError('Incomplete Ontario holiday calendar')
        for day in days:
            date.fromisoformat(year + '-' + day)
    cents, limit = edition['cents'], edition['limit']
    def price(plan, band):
        amount = cents[plan][band]
        if type(amount) not in (int, float) or not 0 < amount < 100:
            raise ValueError('Check Ontario electricity prices')
        return f'{amount:g}¢'
    if not all(type(limit[k]) is int and limit[k] > 0 for k in ['winter', 'summer']):
        raise ValueError('Check Ontario residential tiers')
    table = f'''<div class="wrap" tabindex="0" role="region" aria-label="Electricity price table">
<table><caption>Cents per kWh · Effective {effective} · Reviewed {reviewed}</caption>
<thead><tr><th scope="col">Plan</th><th scope="col">Overnight</th><th scope="col">Off-peak</th><th scope="col">Mid-peak</th><th scope="col">Peak</th></tr></thead>
<tbody><tr><th scope="row">Time-of-use</th><td colspan="2">{price("tou","off")}</td><td>{price("tou","mid")}</td><td>{price("tou","peak")}</td></tr>
<tr><th scope="row">Ultra-low overnight</th><td>{price("ulo","night")}</td><td>{price("ulo","off")}</td><td>{price("ulo","mid")}</td><td>{price("ulo","peak")}</td></tr></tbody></table></div>
<p><b>Tiered</b> costs {price("tier","first")}/kWh for the first {limit["winter"]:,} kWh in winter or {limit["summer"]:,} kWh in summer each month, then {price("tier","next")}/kWh.</p>'''
    page = page.replace('{{ON_DESCRIPTION}}', escape(description)).replace('{{RATE_TABLE}}', table)
    page = page.replace('{{TOOL_ID}}', escape(tool['id'])).replace('{{SOURCE_URL}}', escape(tool['source']))
    for key, value in reporting.items():
        page = page.replace(key, value if on_coolcode else '')
    if re.search(r"\{\{[A-Z_]+\}\}", page):
        raise ValueError("Unresolved placeholder in Ontario calculator")
    meta = dict(tool, title=title, description=description, url=tool['url']+'ontario/')
    (folder / 'index.html').write_text(add_search_metadata(page, meta, category='FinanceApplication'))
