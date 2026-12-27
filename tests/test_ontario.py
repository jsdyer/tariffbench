from pathlib import Path
from xml.etree import ElementTree as ET
import json
import re
import shutil
import tempfile
import unittest
from test_build import ROOT, build


class Ontario(unittest.TestCase):
    def test_public_ontario_routes(self):
        with tempfile.TemporaryDirectory() as d:
            folder = Path(d)
            shutil.copytree(ROOT/'web', folder/'web')
            for key in ('tool.json', 'README.md'):
                shutil.copyfile(ROOT/key, folder/key)
            build(folder)
            out = folder/'dist'
            page = (out/'ontario/index.html').read_text()
            url = 'https://coolcode.ca/tariffbench/ontario/'
            self.assertIn('href="./ontario/"', (out/'index.html').read_text())
            locations = [node.text for node in ET.parse(out/'sitemap.xml').iterfind('.//{*}loc')]
            self.assertIn(url, locations)
            self.assertEqual(locations.count('https://coolcode.ca/tariffbench/away-watts/'), 1)
            self.assertIn(f'rel="canonical" href="{url}"', page)
            self.assertIn('/assets/tool-metrics.js', page)
            self.assertIn('37.7¢', page)
            self.assertNotIn('{{', page)
            self.assertIn('name="description"', page)
            ids = re.findall(r'id="([a-zA-Z]+)"',page)
            refs = re.findall(r"(?:text|\$|appendRow)\('([a-zA-Z]+)'", (out/'ontario/app.mjs').read_text())
            self.assertFalse(set(refs)-set(ids))
            rates = folder/'web/ontario/edition.json'
            e = json.loads(rates.read_text())
            e['cents']['ulo']['night'] = 0
            rates.write_text(json.dumps(e))
            with self.assertRaises(ValueError):
                build(folder)
            self.assertEqual(page, (out/'ontario/index.html').read_text())
