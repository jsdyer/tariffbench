"""Build the fixed BC Hydro edition from the two public data extracts."""
import csv
from datetime import date
from decimal import Decimal
import json
import re


def read_rows(path):
    with path.open(encoding="utf-8", newline="") as stream:
        records = list(csv.DictReader(stream, strict=True))
    if not records or any(None in row or None in row.values() for row in records):
        raise ValueError(f"Missing or malformed data in {path.name}")
    return records


def number(text):
    if not re.fullmatch(r"\d+(?:\.\d{1,8})?", text) or Decimal(text) <= 0:
        raise ValueError(f"Invalid historical amount {text!r}")
    return float(text)


def read_bills(path):
    bills = []
    for line, row in enumerate(read_rows(path), start=2):
        year = int(row["year"])
        if year != 1960 + line or int(row["sheet1_row"]) != line or row["kwh_per_month"] != "1000":
            raise ValueError("Expected ordered annual examples at 1,000 kWh/month")
        bills.append(dict(year=year, amount=number(row["nominal_cad_per_month_before_tax"]), row=line))
    if bills[-1]["year"] != 2013:
        raise ValueError("Wrong final year for the July 2013 edition")
    return bills


def read_rates(path):
    result, keys = [], set()
    for line, row in enumerate(read_rows(path), start=2):
        day = date.fromisoformat(row["effective_date"]).isoformat()
        stage = row["stage"]
        key = day + ("-" + stage.lower() if stage else "")
        if (stage not in ("", "Interim", "Final", "Rollback") or key in keys or
                (result and result[-1]["date"] > day)):
            raise ValueError(f"Invalid or repeated tariff at line {line}")
        keys.add(key)
        months = int(row["period_months"])
        if months != (1 if day < "1969-06-04" else 2):
            raise ValueError("Wrong billing period")
        fixed = row["fixed_charge"]
        if fixed:
            if fixed not in ("Basic", "Service") or row["per"] not in ("day", "period"):
                raise ValueError("Invalid charge or time unit")
            number(row["fixed_cad"])
        elif row["fixed_cad"] or row["per"]:
            raise ValueError("A fixed amount needs a charge label")
        for field in ("minimum_cad_per_period", "rider_percent"):
            if row[field]:
                number(row[field])
        if row["minimum_is_basic"] and (row["minimum_is_basic"] != "yes" or
                                         fixed != "Basic" or row["minimum_cad_per_period"]):
            raise ValueError("Conflicting minimums")
        blocks = []
        for n in (1, 2, 3):
            stop, cost = row[f"end{n}_kwh"], row[f"rate{n}_cad_per_kwh"]
            if stop or cost:
                end = int(stop)
                if len(blocks) != n - 1 or end <= (blocks[-1]["end"] if blocks else 0):
                    raise ValueError("Blocks must be consecutive and increase")
                blocks.append(dict(end=end, price=number(cost)))
        blocks.append(dict(end=None, price=number(row["remaining_cad_per_kwh"])))
        result.append(dict(key=key, date=day, stage=stage, row=line, months=months,
                           blocks=blocks, fixed=fixed, amount=row["fixed_cad"], per=row["per"],
                           minimum=row["minimum_cad_per_period"], basicMinimum=bool(row["minimum_is_basic"]),
                           rider=row["rider_percent"], note=row["note"]))
    if len(result) != 50 or result[0]["key"] != "1958-07-24" or result[-1]["key"] != "2013-04-01-interim":
        raise ValueError("Check the April 2013 rate history against the source")
    return result


def write_history(stage):
    directory = stage / "bc-hydro-history"
    archive = dict(bills=read_bills(directory / "bills.csv"), rates=read_rates(directory / "rates.csv"))
    path = directory / "index.html"
    page = path.read_text(encoding="utf-8")
    if page.count("{{HYDRO_DATA}}") != 1:
        raise ValueError("Missing history data slot")
    # Keep controls and downloads on the same edition, including on a cached page.
    payload = json.dumps(archive, separators=(",", ":"), allow_nan=False).replace("<", r"\u003c")
    path.write_text(page.replace("{{HYDRO_DATA}}", payload), encoding="utf-8")
