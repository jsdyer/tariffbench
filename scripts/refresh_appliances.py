#!/usr/bin/env python3
"""Capture ENERGY STAR refrigerator records explicitly listed for Canada."""
import csv
from datetime import datetime, timezone
from decimal import Decimal
import hashlib
import io
import json
import math
from pathlib import Path
import re
from urllib.parse import urlencode, urlsplit
from urllib.request import Request, urlopen

ROOT = Path(__file__).resolve().parents[1]
FIELDS = ('pd_id,brand_name,model_number,markets,type,annual_energy_use_kwh_yr,'
          'capacity_total_volume_ft3,date_qualified')


def read(url):
    if urlsplit(url).scheme != 'https' or urlsplit(url).hostname != 'data.energystar.gov':
        raise ValueError('Unexpected appliance source')
    headers = {'User-Agent': 'CoolCode TariffBench/1.0 (+https://coolcode.ca/tariffbench/)'}
    with urlopen(Request(url, headers=headers), timeout=90) as response:
        body = response.read(10000001)
        if len(body) > 10000000:
            raise ValueError('Appliance source exceeds expected size')
        return body


def edition(config):
    metadata = json.loads(read(config['metadataUrl']))
    dataset, updated = metadata['id'], metadata['rowsUpdatedAt']
    if (not re.fullmatch(r'[a-z0-9]{4}-[a-z0-9]{4}', dataset)
            or urlsplit(config['exportUrl']).path != f'/api/v3/views/{dataset}/export.csv'
            or type(updated) is not int or updated <= 0):
        raise ValueError('Unexpected appliance dataset or edition')
    return dataset, updated


def reference(dataset):
    """Use a direct row count. Cached column counts can trail the published edition."""
    endpoint = f'https://data.energystar.gov/resource/{dataset}.json?'
    counts = json.loads(read(endpoint + urlencode({'$select': 'count(*)'})))
    if not isinstance(counts, list) or len(counts) != 1 or not str(counts[0]['count']).isdigit():
        raise ValueError('Invalid appliance source count')
    total = int(counts[0]['count'])
    if not total:
        raise ValueError('Empty appliance catalogue')
    records = json.loads(read(endpoint + urlencode({'$select': FIELDS, '$limit': total})))
    by_id = {r['pd_id']: r for r in records}
    if len(records) != total or len(by_id) != total:
        raise ValueError('Incomplete appliance reference or repeated ID')
    return by_id


def verify(row, other):
    if (not other or row['Brand Name'] != other['brand_name']
            or row['Model Number'] != other['model_number']
            or row['Markets'] != other['markets']
            or row['Type'] != other['type']
            or Decimal(row['Annual Energy Use (kWh/yr)']) != Decimal(other['annual_energy_use_kwh_yr'])
            or Decimal(row['Capacity (Total Volume) (ft3)']) != Decimal(other['capacity_total_volume_ft3'])
            or datetime.strptime(row['Date Certified'], '%m/%d/%Y').date()
               != datetime.fromisoformat(other['date_qualified']).date()):
        raise ValueError(f"Appliance records disagree for ID {row['ENERGY STAR Unique ID']}")


def parse(data, market, expected=None):
    reader = csv.DictReader(io.StringIO(data.decode('utf-8-sig'), newline=''), strict=True)
    required = {'ENERGY STAR Unique ID', 'Brand Name', 'Model Number', 'Markets', 'Annual Energy Use (kWh/yr)'}
    if expected is not None:
        required.update({'Type', 'Capacity (Total Volume) (ft3)', 'Date Certified'})
    fields = reader.fieldnames or []
    if not required <= set(fields) or len(fields) != len(set(fields)):
        raise ValueError('Appliance CSV schema changed')
    result = []
    seen = set()
    for r in reader:
        if None in r or None in r.values():
            raise ValueError('Malformed appliance CSV row')
        key = r['ENERGY STAR Unique ID']
        if not key.isdigit() or key in seen:
            raise ValueError('Invalid or repeated appliance ID')
        seen.add(key)
        if expected is not None:
            verify(r, expected.get(key))
        if market not in [x.strip() for x in r['Markets'].split(',')]:
            continue
        try:
            kwh = float(r['Annual Energy Use (kWh/yr)'])
        except ValueError:
            raise ValueError('Missing annual energy rating')
        if not math.isfinite(kwh) or not 0 < kwh < 10000:
            raise ValueError('Invalid annual energy rating')
        if not r['Brand Name'] or not r['Model Number']:
            raise ValueError('Incomplete model identity')
        result.append({'id': key, 'brand': r['Brand Name'], 'model': r['Model Number'],
                       'type': r.get('Type', ''), 'annualKwh': kwh,
                       'capacityFt3': r.get('Capacity (Total Volume) (ft3)', ''),
                       'certified': r.get('Date Certified', ''), 'markets': r['Markets']})
    if expected is not None and seen != expected.keys():
        raise ValueError('Appliance CSV is missing records')
    return sorted(result, key=lambda r: (r['brand'].lower(), r['model']))


def main():
    c = json.loads((ROOT / 'config/appliances.json').read_text())
    dataset, updated = edition(c)
    body = read(c['exportUrl'])
    rows = parse(body, c['market'], reference(dataset))
    if len(rows) < c['minimumRows']:
        raise ValueError('Appliance capture unexpectedly small')
    if edition(c) != (dataset, updated):
        raise ValueError('Appliance dataset changed during collection')
    status = {'capturedAt': datetime.now(timezone.utc).isoformat(),
              'sourceUpdatedAt': datetime.fromtimestamp(updated, timezone.utc).isoformat(),
              'source': c['sourceUrl'], 'download': c['exportUrl'],
              'sha256': hashlib.sha256(body).hexdigest(), 'count': len(rows), 'market': c['market'],
              'coverage': 'ENERGY STAR residential refrigeration catalogue records listing Canada; not all appliances sold in Canada.'}
    folder = ROOT / 'web/data'
    folder.mkdir(exist_ok=True)
    for name, value in [('appliances.json', {**status, 'records': rows}), ('appliances-status.json', status)]:
        tmp = folder / (name + '.tmp')
        tmp.write_text(json.dumps(value, ensure_ascii=False, separators=(',', ':')) + '\n')
        tmp.replace(folder / name)
    print(f'Captured {len(rows)} Canadian-market appliance records')


if __name__ == '__main__':
    main()
