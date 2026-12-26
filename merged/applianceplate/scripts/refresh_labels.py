"""Reconcile reviewed examples against the Canadian extract and the detailed publisher export."""
import argparse
import csv
from datetime import date
from hashlib import sha256
import json
from pathlib import Path

from comparisons import EXAMPLES


def read_records(rows, key):
    indexed = {r[key]:r for r in rows}
    if len(indexed) != len(rows):
        raise ValueError('Duplicate ENERGY STAR IDs')
    return indexed


def reconcile(catalogue, export, original, checked):
    data = json.loads(catalogue.read_text(encoding='utf-8'))
    snapshot = read_records(data['records'], 'id')
    with export.open(encoding='utf-8-sig', newline='') as handle:
        publisher = read_records([r for r in csv.DictReader(handle) if 'Canada' in r['Markets'].split(', ')],
                                 'ENERGY STAR Unique ID')
    keep = {r['id'] for r in original['records']}
    features = {}
    sizes = set()
    for example in EXAMPLES.values():
        for key in example['ids']:
            r = publisher[key]
            sizes.add((r['Type'],float(r['Capacity (Total Volume) (ft3)'])))
            features[key] = {field:r[field] for field in ('Height (in)','Width (in)','Ice Maker','Built-in',
                                                          'Counter Depth','Defrost Type','Product Class')}
    ids = {k for k,r in snapshot.items() if r['capacityFt3'] and (r['type'],float(r['capacityFt3'])) in sizes}
    current = {k for k,r in publisher.items() if r['Capacity (Total Volume) (ft3)'] and
               (r['Type'],float(r['Capacity (Total Volume) (ft3)'])) in sizes}
    if current != ids or not keep <= snapshot.keys():
        raise ValueError('Review the cohort or missing fallback IDs before updating')
    for key in ids:
        a,b = snapshot[key], publisher[key]
        if (a['model'], a['brand'], a['annualKwh'], a['type'], float(a['capacityFt3'])) != (
            b['Model Number'], b['Brand Name'], float(b['Annual Energy Use (kWh/yr)']),
            b['Type'], float(b['Capacity (Total Volume) (ft3)'])
        ):
            raise ValueError(f'Check model or rating for {key}')
    data['records'] = [snapshot[k] for k in dict.fromkeys([r['id'] for r in original['records']] + sorted(ids))]
    data['count'] = len(data['records'])
    return data, {'checked':date.fromisoformat(checked).isoformat(), 'sha256':sha256(export.read_bytes()).hexdigest(),
                  'groups':len(ids),'features':features}


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('catalogue',type=Path)
    parser.add_argument('publisher_csv',type=Path)
    parser.add_argument('checked')
    args = parser.parse_args()
    web = Path(__file__).resolve().parents[1] / 'web'
    sample = web / 'sample.json'
    data, details = reconcile(args.catalogue, args.publisher_csv, json.loads(sample.read_text()), args.checked)
    sample.write_text(json.dumps(data,separators=(',',':'),ensure_ascii=False)+'\n',encoding='utf-8')
    (web/'guide-labels.json').write_text(json.dumps(details,indent=2,ensure_ascii=False)+'\n',encoding='utf-8')
