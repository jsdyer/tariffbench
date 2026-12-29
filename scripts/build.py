#!/usr/bin/env python3
"""Build a browser tool using Python's standard library; no network required."""
from decimal import Decimal
from html import escape
import json
from pathlib import Path
import re
import shutil
import subprocess
import sys
import tempfile
from urllib.parse import urlsplit
from xml.etree import ElementTree as ET

from search_metadata import add_search_metadata
from ontario import write_ontario
from hydro_history import write_history

ROOT = Path(__file__).resolve().parents[1]
SLUG = re.compile(r"[a-z0-9]+(?:-[a-z0-9]+)*")


def metadata(root=ROOT):
    tool = json.loads((root / "tool.json").read_text(encoding="utf-8"))
    required = {"id", "title", "description", "category", "tags", "icon", "url", "source", "hosting", "access", "data_info"}
    if not isinstance(tool, dict) or not required <= set(tool) <= required | {"use_cases"}:
        raise ValueError("tool.json has missing or unknown fields")
    for key in required - {"tags", "data_info"}:
        if not isinstance(tool[key], str) or not tool[key].strip():
            raise ValueError(f"tool.json: {key} must be a nonempty string")
    if not SLUG.fullmatch(tool["id"]) or tool["url"] != f'/{tool["id"]}/' or tool["hosting"] != "project":
        raise ValueError("Use a lowercase tool ID, matching /id/ URL and project hosting")
    if not isinstance(tool["tags"], list) or not all(isinstance(t, str) and t.strip() for t in tool["tags"]):
        raise ValueError("tags must be an array of nonempty strings")
    if tool["access"] != "browser":
        raise ValueError("This starter produces an immediately usable browser tool; use access: browser")
    info = tool["data_info"]
    if (not isinstance(info, dict) or info.get("mode") not in ("snapshot", "live", "local", "reference", "mixed")
            or not isinstance(info.get("detail"), str) or not info["detail"].strip()):
        raise ValueError("Describe the tool's inputs for its homepage card in data_info")
    guide = (root / "README.md").read_text(encoding="utf-8")
    begin, end = "<!-- coolcode:guide -->", "<!-- /coolcode:guide -->"
    if guide.count(begin) != 1 or guide.count(end) != 1 or not guide.partition(begin)[2].partition(end)[0].strip() or guide.index(begin) > guide.index(end):
        raise ValueError("Include a practical README note between the coolcode:guide markers")
    source = urlsplit(tool["source"])
    if source.scheme != "https" or not source.hostname or source.username is not None or any(c.isspace() for c in tool["source"]) or "\\" in tool["source"]:
        raise ValueError("source must be an HTTPS URL without credentials or whitespace")
    return tool


def write_prairie_examples(stage, tool, on_coolcode):
    rates = json.loads((stage / 'rates.json').read_text())
    origin = 'https://coolcode.ca' + tool['url']
    sitemap = ET.Element('urlset', xmlns='http://www.sitemaps.org/schemas/sitemap/0.9')
    ET.SubElement(ET.SubElement(sitemap, 'url'), 'loc').text = origin
    for key in ('mb', 'sk'):
        tariff = rates[key]
        slug = tariff['slug']
        if not SLUG.fullmatch(slug):
            raise ValueError('Invalid example path')
        folder = stage / slug
        folder.mkdir()
        url = origin + slug + '/'
        title = tariff['name'] + ' residential electricity bill and device cost'
        energy = Decimal(str(tariff['energy']))
        monthly = Decimal(str(tariff['fixed_per_month']))
        added = Decimal('43.2')
        baseline = Decimal(600)
        fees = [('E01 city, town, village or E03 rural', monthly)]
        if 'fixed_over_200_amps' in tariff:
            fees = [('Up to and including 200 A', monthly),
                    ('Over 200 A', Decimal(str(tariff['fixed_over_200_amps'])))]
        rows = ''.join(f'<tr><th scope="row">{label}</th><td>${fixed:.2f}</td>'
                       f'<td>${baseline * energy + fixed:.2f}</td>'
                       f'<td>${(baseline + added) * energy + fixed:.2f}</td></tr>' for label, fixed in fees)
        scope = escape(tariff['scope'])
        sources = ' · '.join(f'<a href="{escape(link["url"], quote=True)}">{escape(link["label"])}</a>'
                             for link in tariff['sources'])
        canonical = f'<link rel="canonical" href="{url}">' if on_coolcode else ''
        metrics = '<script defer src="/assets/tool-metrics.js" referrerpolicy="no-referrer"></script>' if on_coolcode else ''
        page = f'''<!doctype html><html lang="en-CA"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>{escape(title)} · Tariff Bench</title>
<meta name="description" content="Calculate a 30-day {escape(tariff['name'])} bill for 600 kWh plus a 60 W device. See the monthly basic charge, energy rate and added-device cost.">
{canonical}<link rel="stylesheet" href="../style.css">{metrics}</head>
<body><header class="topbar"><a href="https://coolcode.ca/">CoolCode.ca</a><a href="../">Tariff Bench</a></header>
<main><div class="hero"><h1>{escape(title)}</h1><p class="intro">A 60 W device running continuously for 30 days uses 43.2 kWh.
At the {escape(tariff['name'])} standard residential energy rate of {energy * 100:.3f}¢/kWh, it adds <strong>${added * energy:.2f}</strong> before tax and surcharges.</p>
<p><small>No CoolCode account · No ads · <a href="/about/#our-commitments">How CoolCode works</a></small></p></div>
<section class="card"><h2>What would the household pay?</h2><p>This household otherwise uses 600 kWh in 30 days, with one month of basic charges.
The device runs for 24 hours each day. Its 0.060 kW × 24 × 30 adds 43.2 kWh, bringing the household to 643.2 kWh.</p>
<div class="example-table" tabindex="0"><table><caption>Estimated CAD, before tax and surcharges</caption>
<thead><tr><th scope="col">Service</th><th scope="col">Basic charge</th><th scope="col">600 kWh</th><th scope="col">643.2 kWh</th></tr></thead>
<tbody>{rows}</tbody></table></div><p>Multiply kWh by the energy rate, then add the basic charge once. A new device on the same service adds energy cost only. Each displayed amount is rounded separately to cents. Subtracting two displayed bills can differ by one cent from the rounded device cost.</p>
<p><a href="../?region={key}#calculator">Open this example in the calculator</a> to change billing days, billed months, household use or device power.</p></section>
<section class="card"><h2>Which accounts does this cover?</h2><p>{scope}</p>
<p>Rate effective {tariff['effective_from']}. Source reviewed {tariff['reviewed_at']}. This reference edition runs through {rates['valid_through']}.</p>
<p>{sources}</p></section></main></body></html>'''
        (folder / 'index.html').write_text(page, encoding='utf-8')
        ET.SubElement(ET.SubElement(sitemap, 'url'), 'loc').text = url
    if on_coolcode:
        ET.SubElement(ET.SubElement(sitemap, 'url'), 'loc').text = origin + 'ontario/'
        ET.SubElement(ET.SubElement(sitemap, 'url'), 'loc').text = origin + 'away-watts/'
        ET.SubElement(ET.SubElement(sitemap, 'url'), 'loc').text = origin + 'bc-hydro-history/'
        for page in sorted((stage / 'heatbench').rglob('*.html')):
            path = page.relative_to(stage).as_posix().removesuffix("index.html")
            ET.SubElement(ET.SubElement(sitemap, 'url'), 'loc').text = origin + path
        for page in sorted((stage / 'applianceplate').rglob('index.html')):
            url = origin + page.parent.relative_to(stage).as_posix() + '/'
            ET.SubElement(ET.SubElement(sitemap, 'url'), 'loc').text = url
        ET.ElementTree(sitemap).write(stage / 'sitemap.xml', encoding='utf-8', xml_declaration=True)



def build_section(stage, section):
    """Build the nested application without copying tests or source into the site."""
    source = ROOT / "merged" / section
    subprocess.run([sys.executable, "scripts/build.py"], cwd=source, check=True)
    target = stage / section
    shutil.copytree(source / "dist", target, ignore=shutil.ignore_patterns(".nojekyll"))
    for page in target.rglob("*.html"):
        text = page.read_text(encoding="utf-8")
        text = text.replace(f"https://coolcode.ca/{section}/", f"https://coolcode.ca/tariffbench/{section}/")
        text = text.replace(f"https://github.com/jsdyer/{section}", f"https://github.com/jsdyer/tariffbench/tree/main/merged/{section}")
        text = text.replace(f"/report/?tool={section}", "/report/?tool=tariffbench")
        page.write_text(text, encoding="utf-8")


def build(root=ROOT):
    tool = metadata(root)
    output = root / "dist"
    if output.is_symlink():
        raise ValueError("dist must not be a symlink")
    web = root / "web"
    if web.is_symlink() or any(p.is_symlink() for p in web.rglob("*")):
        raise ValueError("web/ must not contain symlinks")
    with tempfile.TemporaryDirectory(prefix="coolcode-tool-") as temporary:
        stage = Path(temporary) / "site"
        shutil.copytree(web, stage)
        index = stage / "index.html"
        page = index.read_text(encoding="utf-8")
        for token, key in {"TITLE": "title", "DESCRIPTION": "description", "TOOL_ID": "id", "SOURCE_URL": "source"}.items():
            placeholder = "{{" + token + "}}"
            if placeholder not in page:
                raise ValueError(f"Missing template placeholder: {placeholder}")
            page = page.replace(placeholder, escape(tool[key], quote=True))
        slug = tool["id"]
        on_coolcode = (
            slug != "coolcode-tool-template"
            and tool["source"].rstrip("/") == f"https://github.com/jsdyer/{slug}"
        )
        reporting = {
            "{{VISIT_COUNTER}}": '<script defer src="/assets/tool-metrics.js" referrerpolicy="no-referrer"></script>',
            "{{ISSUE_LINK}}": f'<a href="https://coolcode.ca/report/?tool={slug}" referrerpolicy="no-referrer">Report an issue</a>',
        }
        for placeholder, markup in reporting.items():
            if placeholder not in page:
                raise ValueError(f"Missing template placeholder: {placeholder}")
            page = page.replace(placeholder, markup if on_coolcode else "")
        if re.search(r"\{\{[A-Z_]+\}\}", page):
            raise ValueError("Unresolved template placeholder in web/index.html")
        page = add_search_metadata(page, tool)
        index.write_text(page, encoding="utf-8")
        write_ontario(stage, tool, on_coolcode, reporting)
        write_history(stage)
        if root == ROOT:
            for section in ("applianceplate", "heatbench"):
                build_section(stage, section)
        write_prairie_examples(stage, tool, on_coolcode)
        (stage / ".nojekyll").touch()
        if output.exists():
            shutil.rmtree(output)
        shutil.copytree(stage, output)
    print(f'Built dist/ for {tool["id"]}')


if __name__ == "__main__":
    try:
        build()
    except (OSError, ValueError) as exc:
        raise SystemExit(f"Build failed: {exc}")
