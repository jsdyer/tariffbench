import json
from pathlib import Path
import re
import shutil
import sys
import tempfile
import unittest

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "scripts"))
from build import build
from hydro_history import read_bills, read_rates

HERE = ROOT / "web/bc-hydro-history"


class HydroHistory(unittest.TestCase):
    def test_edition_and_freeze(self):
        bills = read_bills(HERE / "bills.csv")
        self.assertEqual(len(bills), 52)
        self.assertEqual(bills[-1], dict(year=2013, amount=89.0792175, row=53))
        self.assertEqual([b["year"] for b in bills if b["amount"] == 61.16], list(range(1994, 2004)))

    def test_tariffs_keep_revisions_and_special_cases(self):
        rates = read_rates(HERE / "rates.csv")
        by_key = {r["key"]: r for r in rates}
        self.assertEqual(len(by_key), 50)
        self.assertEqual([b["end"] for b in rates[0]["blocks"]], [70, 295, 795, None])
        self.assertEqual(rates[0]["minimum"], "0.50")
        self.assertEqual(by_key["1969-06-04"]["months"], 2)
        self.assertEqual(by_key["1982-04-01-interim"]["amount"], "5.58")
        self.assertIn("11.5%", by_key["1982-04-01-interim"]["note"])
        self.assertEqual(by_key["1994-04-01-rollback"]["blocks"][0]["price"], .0577)
        self.assertEqual(by_key["2009-04-01-interim"]["rider"], "2.5")
        self.assertEqual(by_key["2009-04-01-final"]["rider"], "1")
        self.assertIn("4.71%",by_key["2010-04-01-final"]["note"])
        self.assertEqual(rates[-1]["per"], "day")
        self.assertEqual(rates[-1]["stage"], "Interim")

    def test_bad_archives_fail_closed(self):
        with tempfile.TemporaryDirectory() as temp:
            path = Path(temp) / "input.csv"
            lines = (HERE / "bills.csv").read_text().splitlines()
            path.write_text("\n".join(lines[:-1]))
            with self.assertRaises(ValueError):
                read_bills(path)
            lines = (HERE / "rates.csv").read_text().splitlines()
            for bad in [lines[:1]+lines[2:], lines[:2]+lines[1:], lines[:1]+list(reversed(lines[1:])),
                        [line.replace('295,0.0250','69,0.0250') for line in lines]]:
                path.write_text("\n".join(bad))
                with self.assertRaises(ValueError):
                    read_rates(path)

    def test_nested_path_in_sitemap_and_artifact(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            shutil.copytree(ROOT/"web",root/"web")
            for f in ("tool.json", "README.md"):
                shutil.copyfile(ROOT/f, root/f)
            build(root)
            dist = root / "dist"
            target = dist / "bc-hydro-history"
            url = "https://coolcode.ca/tariffbench/bc-hydro-history/"
            self.assertEqual((dist/"sitemap.xml").read_text().count(f"<loc>{url}</loc>"),1)
            html = (target/"index.html").read_text()
            self.assertIn(f'rel="canonical" href="{url}"',html)
            self.assertIn('data-tool-id="tariffbench"',html)
            self.assertEqual(html.count("/assets/tool-metrics.js"),1)
            data = json.loads(re.search(r'id="archive">(.+?)</script>', html)[1])
            self.assertEqual(data["bills"],read_bills(target/"bills.csv"))
            self.assertEqual(data["rates"],read_rates(target/"rates.csv"))
            self.assertEqual({p.suffix for p in target.iterdir()}, {".svg",".mjs",".csv",".html",".css"})
