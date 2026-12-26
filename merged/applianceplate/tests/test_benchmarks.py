import json,unittest
from collections import Counter
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
class Benchmarks(unittest.TestCase):
 def test_source(self):
  rows=json.loads((ROOT/'web/benchmarks/scales-2016.json').read_text())['rows'];self.assertEqual(len(rows),137);self.assertEqual(Counter(r['category'] for r in rows)['Refrigerators'],71)
  self.assertEqual(len({(r['category'],r['type'],r['size']) for r in rows}),137)
  self.assertEqual(len({r['category'] for r in rows}),11)
  r=next(r for r in rows if r['type'].startswith('Type 3 ·') and r['size']=='18.5–20.4 ft³')
  self.assertEqual((r['lower'],r['upper'],r['page']),(318,505,4))
  self.assertTrue(any(r['lower']==r['upper'] for r in rows))
  self.assertTrue(all(0<r['lower']<=r['upper'] for r in rows))
  self.assertTrue(all(1<=r['page']<=27 for r in rows))
