"""Verify the four static comparison pages independently of the interactive calculator."""
from html import unescape
import json
from pathlib import Path
import re
import shutil
import sys
from tempfile import TemporaryDirectory
import unittest

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'scripts'))
from comparisons import publish
from refresh_labels import read_records


class Comparisons(unittest.TestCase):
    def setUp(self):
        temp = TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.site = Path(temp.name) / 'plate'
        shutil.copytree(ROOT / 'web', self.site)

    def test_costs_records_and_routes(self):
        publish(self.site)
        home = (self.site / 'index.html').read_text()
        expected = {
            'frigidaire-ffht1820v': ('2380780', '2380779', 73, 5, 84, '$63.00'),
            'mini-fridge-4-4': ('2399464', '2336699', 114, 4, 103, '$61.80'),
            'fisher-paykel-rf210': ('4740555', '4740557', 14, 10, 144, '$216.00'),
            'side-by-side-25-6': ('4570215', '2399216', 17, 10, 115, '$172.50'),
        }
        self.assertEqual(set(p.name for p in (self.site / 'compare').iterdir()), set(expected))
        titles, descriptions = set(), set()
        for slug, (a, b, count, years, gap, total) in expected.items():
            with self.subTest(slug=slug):
                self.assertIn(f'href="./compare/{slug}/"', home)
                page = unescape((self.site / 'compare' / slug / 'index.html').read_text())
                titles.add(re.search(r'<title>(.+?)</title>', page)[1])
                descriptions.add(re.search(r'name="description" content="([^"]+)"', page)[1])
                self.assertIn(f'rel="canonical" href="https://coolcode.ca/applianceplate/compare/{slug}/"', page)
                self.assertEqual(page.count('/assets/tool-metrics.js'), 1)
                self.assertEqual(page.count('<h1>'), 1)
                self.assertNotIn('noindex', page)
                self.assertIn(f'{count} ENERGY STAR listings', page)
                self.assertEqual(sum(map(int, re.findall(r'<span>(\d+)</span></li>', page))), count)
                self.assertIn(f'{gap} fewer rated kWh per year', page)
                self.assertIn(f'{total} over {years} years', page)
                for key in [a, b]:
                    self.assertIn(f'details/{key}"', page)
                    self.assertIn(f'pd_id={key}"', page)
                for rate in (10, 15, 20, 25):
                    self.assertIn(f'#a={a}&b={b}&rate={rate}&years={years}&extra=0"', page)
                    self.assertIn(f'<td>${gap * rate * years / 100:.2f}</td>', page)
                for other in set(expected) - {slug}:
                    self.assertIn(f'href="../{other}/"', page)
        self.assertEqual((len(titles), len(descriptions)), (4, 4))

    def test_changed_features_require_review(self):
        path = self.site / 'guide-labels.json'
        labels = json.loads(path.read_text())
        labels['features']['2380780']['Ice Maker'] = 'No'
        path.write_text(json.dumps(labels))
        with self.assertRaisesRegex(ValueError, 'Review label claims'):
            publish(self.site)

    def test_partial_distribution_is_rejected(self):
        path = self.site / 'guide-labels.json'
        labels = json.loads(path.read_text())
        labels['groups'] += 1
        path.write_text(json.dumps(labels))
        with self.assertRaisesRegex(ValueError, 'Reconcile group coverage'):
            publish(self.site)

    def test_duplicates_are_rejected(self):
        with self.assertRaisesRegex(ValueError, 'Duplicate'):
            read_records([{'id': '1'}, {'id': '1'}], 'id')
