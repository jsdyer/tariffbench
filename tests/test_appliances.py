import sys,unittest
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'scripts'))
from refresh_appliances import parse
class ApplianceTests(unittest.TestCase):
 def test_filters_explicit_market_and_preserves_model(self):
  b=b'ENERGY STAR Unique ID,Brand Name,Model Number,Markets,Annual Energy Use (kWh/yr)\n1,Brand,AB-12,"United States, Canada",432\n2,Other,CD,United States,500\n'
  rows=parse(b,'Canada');self.assertEqual(len(rows),1);self.assertEqual(rows[0]['annualKwh'],432)
 def test_missing_rating_and_schema_rejected(self):
  with self.assertRaises(ValueError):parse(b'<html>down</html>','Canada')
  with self.assertRaises(ValueError):parse(b'ENERGY STAR Unique ID,Brand Name,Model Number,Markets,Annual Energy Use (kWh/yr)\n1,Brand,AB,Canada,\n','Canada')


class CheckExport(unittest.TestCase):
    header = ('ENERGY STAR Unique ID,Brand Name,Model Number,Markets,Annual Energy Use (kWh/yr),'
              'Type,Capacity (Total Volume) (ft3),Date Certified\n')
    first = '1,A,ABC,Canada,456,Top Freezer,18,01/02/2026\n'
    second = '2,B,BCD,United States,567,Top Freezer,18,01/02/2026\n'

    def setUp(self):
        self.reference = {
            key: dict(pd_id=key, brand_name=brand, model_number=model, markets=market,
                      annual_energy_use_kwh_yr=kwh, type='Top Freezer', capacity_total_volume_ft3='18.0',
                      date_qualified='2026-01-02T00:00:00.000')
            for key, brand, model, market, kwh in [('1', 'A', 'ABC', 'Canada', '456'),
                                                   ('2', 'B', 'BCD', 'United States', '567')]
        }

    def test_full_export_checked_before_market_filter(self):
        result = parse((self.header + self.second + self.first).encode(), 'Canada', self.reference)
        self.assertEqual([r['id'] for r in result], ['1'])
        valid = self.first + self.second
        for body in (self.first, self.first * 2, self.first.replace('1,A', '2,A') + self.second.replace('2,B', '1,B'),
                     valid.replace('456', '123'), valid.replace('United States', 'Canada'),
                     valid.replace('18,', '19,'), valid.replace('01/02/', '02/01/'),
                     valid.replace('1,A,', '1,A,X,'), valid.replace('1,A,', '1,')):
            with self.subTest(body=body), self.assertRaises(ValueError):
                parse((self.header + body).encode(), 'Canada', self.reference)

    def test_truncated_or_duplicate_reference(self):
        import json
        from unittest.mock import patch
        import refresh_appliances as app
        for bad in [[self.reference['1']], [self.reference['1']] * 2]:
            with patch.object(app, 'read', side_effect=[b'[{"count":"2"}]', json.dumps(bad)]):
                with self.assertRaisesRegex(ValueError, 'reference'):
                    app.reference('p5st-her9')

    def test_catalogue_drift_preserves_the_previous_snapshot(self):
        import json
        import tempfile
        from unittest.mock import patch
        import refresh_appliances as app
        with tempfile.TemporaryDirectory() as temp, patch.object(app, 'ROOT', Path(temp)):
            (app.ROOT/'config').mkdir()
            (app.ROOT/'config/appliances.json').write_text(json.dumps({
                'exportUrl': 'https://data.energystar.gov/api/v3/views/p5st-her9/export.csv',
                'market': 'Canada', 'metadataUrl': 'https://data.energystar.gov/api/views/p5st-her9.json',
                'minimumRows': 1, 'sourceUrl': 'https://data.energystar.gov/d/p5st-her9'}))
            folder = app.ROOT/'web/data'
            folder.mkdir(parents=True)
            files = [folder/'appliances.json', folder/'appliances-status.json']
            for p in files:
                p.write_text('previous')
            before = dict(id='p5st-her9', rowsUpdatedAt=1, columns=[{'cachedContents': {'count': '1'}}])
            for end in (2, 1):
                responses = [json.dumps(before), (self.header + self.first + self.second).encode(),
                             b'[{"count":"2"}]', json.dumps(list(self.reference.values())),
                             json.dumps(dict(before, rowsUpdatedAt=end))]
                with patch.object(app, 'read', side_effect=responses):
                    if end == 2:
                        with self.assertRaisesRegex(ValueError, 'changed during'):
                            app.main()
                        self.assertEqual([p.read_text() for p in files], ['previous', 'previous'])
                    else:
                        app.main()
                        self.assertEqual(json.loads(files[0].read_text())['records'][0]['id'], '1')
