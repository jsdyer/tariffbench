"""Source-linked refrigeration comparisons built entirely from reviewed Canadian records."""
from collections import Counter
from datetime import date
from decimal import Decimal
from hashlib import sha256
from html import escape
import json
from urllib.parse import urlencode

# The editorial notes quote these eight source records verbatim or compare their fields.
REVIEWED_LABELS = 'a23a01bab4974bd65af69478be5422bcb2238c4002e41a3fc849cf1778f3788b'

EXAMPLES = {
    'frigidaire-ffht1820v': {
        'ids': ('2380780','2380779'),
        'title': 'Frigidaire FFHT1820V ice maker and annual electricity use',
        'headline': 'Why does the Frigidaire FFHT1820V have two energy ratings?',
        'label': 'Two ratings for one Frigidaire model',
        'intro': 'The 18 ft³ FFHT1820V* has a 452 kWh/year listing with an ice maker and a 368 kWh/year listing without one.',
        'check': 'Which label should you use?',
        'note': 'Both records give the same model pattern, dimensions and certification date. Look for the ice maker and the annual kWh on the energy label, then match the record number below. A search by model alone returns both.',
        'limit': 'The difference compares two certified configurations. Switching off an installed ice maker may change consumption by a different amount.',
        'years': 5,
    },
    'mini-fridge-4-4': {
        'ids': ('2399464','2336699'),
        'title': 'How much electricity does a 4.4 cubic foot mini fridge use?',
        'headline': 'What does it cost to run a 4.4 ft³ mini fridge?',
        'label': 'A mini fridge with or without a freezer',
        'intro': 'At 15¢/kWh, the Hisense HRT044VE costs $49.35 a year to run and the Arctic King ARM044S1ARSV costs $33.90, based on their Canadian-market ratings.',
        'check': 'Will it fit under the counter?',
        'note': 'The Arctic King is 33.9 inches tall. The narrower Hisense stands 46.1 inches tall. Check the height and ventilation space before you compare prices. The Hisense includes a freezer compartment, while the Arctic King is an all-refrigerator model.',
        'limit': 'Both listings use total volume. Freezer space reduces the room available for fresh food. For a residence room, first check which appliances the building allows.',
        'years': 4,
    },
    'fisher-paykel-rf210': {
        'ids': ('4740555','4740557'),
        'title': 'Fisher & Paykel RF210ADJX1 vs RF210ADX1 energy cost',
        'headline': 'RF210ADJX1 or RF210ADX1? One letter changes the comparison.',
        'label': 'Fisher & Paykel RF210 ice maker comparison',
        'intro': 'Fisher & Paykel lists the RF210ADJX1 at 566 kWh/year and the RF210ADX1 at 422. Both have a bottom freezer and 21.6 ft³ of total capacity.',
        'check': 'Look for the J on the quote',
        'note': 'ENERGY STAR lists an ice maker on the RF210ADJX1. The RF210ADX1 has none. Both are counter-depth models with the same listed height and width. Check the full model on the order and ask what the quoted installation includes.',
        'limit': 'The rating gap applies to these complete models. It cannot isolate the electricity used by the ice maker. Check door swing, actual depth and water connection requirements separately.',
        'years': 10,
    },
    'side-by-side-25-6': {
        'ids': ('4570215','2399216'),
        'title': '25.6 ft³ side-by-side refrigerators compared by width and energy use',
        'headline': 'Will two 25.6 ft³ side-by-side fridges fit the same opening?',
        'label': 'Side-by-side refrigerators with different widths',
        'intro': 'The LG SIGNATURE US26WBB92* is 42 inches wide and the Frigidaire FRSS2623A* is 35.6 inches wide. Both list 25.6 ft³ of total capacity.',
        'check': 'Start with the cabinet opening',
        'note': 'A 36-inch opening is six inches too narrow for the built-in LG. It leaves just 0.4 inches of total width beyond the Frigidaire cabinet before any required clearance. The LG is also 13.6 inches taller.',
        'limit': 'Check the installation drawing for clearances, trim, depth, door swing and ventilation. Rated volume alone cannot establish fit. Both models list an ice maker.',
        'years': 10,
    },
}

RECORD = 'https://www.energystar.gov/productfinder/product/certified-residential-refrigerators/details/'
DATA = 'https://data.energystar.gov/resource/p5st-her9.json?pd_id='


def money(kwh, rate=15, years=1):
    return f'${Decimal(str(kwh))*rate*years/100:,.2f}'


def comparison_url(a, b, years, rate=15):
    return '../../#' + escape(urlencode({'a':a['id'],'b':b['id'],'rate':rate,'years':years,'extra':0}))


def badge(row, role):
    key = row['id']
    return f"""<div class="label"><p class="tag">{role} · {escape(row['brand'])}</p>
<strong>{escape(row['model'])}</strong><p class="rating">{row['annualKwh']:g} <small>kWh/year</small></p>
<p>{money(row['annualKwh'])} per year at 15¢/kWh</p>
<a href="{RECORD}{key}">ENERGY STAR #{key}</a> · <a href="{DATA}{key}">Data row</a></div>"""


def render(stage,slug,example,data,details,records):
    a,b = [records[k] for k in example['ids']]
    years = example['years']
    difference = a['annualKwh'] - b['annualKwh']
    size = a['capacityFt3']
    kind = a['type']
    if (b['type'],b['capacityFt3']) != (kind,size) or difference <= 0:
        raise ValueError(f'Review the comparison at {slug}')
    fa,fb = [details['features'][r['id']] for r in [a,b]]
    readings = [('Energy per year',f"{a['annualKwh']:g} kWh",f"{b['annualKwh']:g} kWh"),
                ('Total capacity',f'{size} ft³',f'{size} ft³')]
    readings.extend((k,fa[k],fb[k]) for k in ('Width (in)','Height (in)','Built-in','Counter Depth','Ice Maker','Defrost Type'))
    readings.append(('Certified',*(date_string(r['certified']) for r in [a,b])))
    spec_rows = ''.join(f'<tr><th scope="row">{escape(name)}</th><td>{escape(one)}</td><td>{escape(two)}</td></tr>'
                        for name,one,two in readings)
    cohort = [r for r in records.values() if (r['type'],r['capacityFt3']) == (kind,size)]
    counts = Counter(r['annualKwh'] for r in cohort)
    if len(cohort)<2 or any('Canada' not in r['markets'].split(', ') for r in cohort):
        raise ValueError('Check Canadian record coverage')
    bars = []
    for k,n in sorted(counts.items()):
        marker = 'A' if k==a['annualKwh'] else 'B' if k==b['annualKwh'] else ''
        bars.append(f'<li><span>{k:g} kWh <b>{marker}</b></span>'
                    f'<span aria-hidden="true"><i style="width:{100*n/max(counts.values()):.3f}%"></i></span>'
                    f'<span>{n}</span></li>')
    rates = ''.join(f'<tr><th scope="row"><a href="{comparison_url(a,b,years,r)}">{r}¢/kWh</a></th>'
                    f'<td>{money(a["annualKwh"],r)}</td><td>{money(b["annualKwh"],r)}</td>'
                    f'<td>{money(difference,r,years)}</td></tr>' for r in (10,15,20,25))
    further = ''.join(f'<li><a href="../{s}/">{escape(e["label"])}</a></li>' for s,e in EXAMPLES.items() if s!=slug)
    url = comparison_url(a,b,years)
    head = escape(example['headline'])
    page = f"""<!doctype html>
<html lang="en-CA"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>{escape(example['title'])} · CoolCode</title><meta name="description" content="{escape(example['intro'])}">
<link rel="canonical" href="https://coolcode.ca/applianceplate/compare/{slug}/">
<link rel="icon" href="../../mark.svg"><link rel="stylesheet" href="../../style.css"><link rel="stylesheet" href="../../compare.css">
<script defer src="/assets/tool-metrics.js" referrerpolicy="no-referrer"></script></head>
<body data-tool-id="applianceplate"><a class="skip" href="#main">Skip to comparison</a>
<header><a href="../../"><img src="../../mark.svg" width="32" height="32" alt=""> Appliance Plate</a>
<nav><a href="#specs">Dimensions</a> · <a href="#cost">Costs</a> · <a href="#sources">Sources</a></nav></header>
<main class="guide" id="main" data-no-coolcode-discovery>
<div class="tag">Canada · {escape(kind)} · {escape(size)} ft³</div>
<h1>{head}</h1><p class="intro">{escape(example['intro'])}</p>
<p data-coolcode-commitments><small>No CoolCode account · No ads · <a href="/about/#our-commitments">How CoolCode works</a></small></p>
<div class="panel dark pair">{badge(a,'A')}{badge(b,'B')}</div>
<p><strong>B uses {difference:g} fewer rated kWh per year.</strong> At 15 Canadian cents per kWh that saves {money(difference)} per year, or {money(difference,15,years)} over {years} years.</p>
<a class="open-pair" href="{url}">Compare these labels at your own rate →</a>
<div class="pair"><section id="specs"><h2>Compare the two labels</h2>
<table><thead><tr><th scope="col">Published field</th><th scope="col">A</th><th scope="col">B</th></tr></thead>
<tbody>{spec_rows}</tbody></table></section>
<section class="fit"><h2>{escape(example['check'])}</h2><p>{escape(example['note'])}</p><p>{escape(example['limit'])}</p>
<p class="note">A star in a product code can stand for a variant. Match the full code and configuration to the label.</p></section></div>
<section id="cost"><h2>What would a different electricity price change?</h2>
<p>Select a rate to open both records at equal purchase prices. Enter the difference between your quotes to find the break-even point.</p>
<table><thead><tr><th scope="col">Rate</th><th scope="col">A per year</th><th scope="col">B per year</th><th scope="col">B saves over {years} years</th></tr></thead>
<tbody>{rates}</tbody></table>
<p>At 15¢/kWh, B could cost up to {money(difference,15,years)} more to buy before its {years}-year electricity advantage disappears. The calculation is {difference:g} kWh × $0.15 × {years} years.</p>
<p class="note">All figures are in Canadian dollars. These example rates stay constant. Annual cost is rated kWh × cents per kWh ÷ 100. Both appliances are assumed to last the full period. Actual bills depend on use and local tariffs. Fixed charges, taxes, financing, installation and repairs are excluded.</p></section>
<section class="panel distribution"><h2>What else appears at this capacity?</h2>
<p>The Canadian extract from {data['capturedAt'][:10]} has {len(cohort)} ENERGY STAR listings in the {escape(kind)} category at exactly {size} ft³. A and B mark the ratings used above.</p>
<div class="axis"><span>Annual rating</span><span>Listings</span></div>
<ul>{''.join(bars)}</ul>
<p class="note">Each bar counts unique product IDs, including separate certifications that share a model pattern. The longest bar represents {max(counts.values())} listings. A record does not establish stock, market share or sales.</p></section>
<section id="sources"><h2>Check the original records</h2>
<p>Source · <a href="{escape(data['source'])}">ENERGY STAR Certified Residential Refrigerators</a> · <a href="{escape(data['download'])}">Publisher’s current CSV</a>.
Use the ENERGY STAR Unique ID above to find either row. The comparison uses the total volume field.</p>
<p>We checked the Canadian catalogue ratings and dimensions against the publisher’s file on {details['checked']}.
The catalogue in the calculator may update. These pages retain the reviewed figures.</p>
<p><a href="../../sample.json">Saved rating records</a> · <a href="../../guide-labels.json">Dimensions, features and source file checksum</a></p></section>
<section><h2>More fridge comparisons</h2><ul>{further}</ul></section>
</main><footer>By Jeffrey Dyer · <a href="../../">Look up another model</a> · <a href="https://coolcode.ca/">CoolCode.ca</a></footer>
</body></html>"""
    target = stage / 'compare' / slug
    target.mkdir(parents=True)
    (target/'index.html').write_text(page,encoding='utf-8')
    return {r['id'] for r in cohort}


def date_string(value):
    month,day,year = map(int,value.split('/'))
    return date(year,month,day).isoformat()


def publish(stage):
    data = json.loads((stage/'sample.json').read_text())
    details = json.loads((stage/'guide-labels.json').read_text())
    records = {r['id']:r for r in data['records']}
    if len(records) != len(data['records']) or len(records) != data['count']:
        raise ValueError('Check saved sample IDs and count')
    evidence = {key: [records[key], details['features'][key]]
                for example in EXAMPLES.values() for key in example['ids']}
    digest = sha256(json.dumps(evidence, sort_keys=True).encode()).hexdigest()
    if digest != REVIEWED_LABELS:
        raise ValueError(f'Review label claims before accepting revised records {digest}')
    seen = set()
    links = []
    for slug,example in EXAMPLES.items():
        seen.update(render(stage,slug,example,data,details,records))
        links.append(f'<li><a href="./compare/{slug}/">{escape(example["label"])}</a></li>')
    if len(seen)!=details['groups']:
        raise ValueError('Reconcile group coverage against the source export')
    home = stage/'index.html'
    marker = '<!-- label-links -->'
    if marker not in home.read_text():
        raise ValueError('Keep the comparison links on the main page')
    nav = '<section class="label-links"><h2>Which fridge label should you compare?</h2><ul>'+''.join(links)+'</ul></section>'
    home.write_text(home.read_text().replace(marker,nav))
