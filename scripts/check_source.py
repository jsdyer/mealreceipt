"""Independent row-by-row comparison of the fallback or candidate against Statistics Canada."""
import argparse
import csv
from decimal import Decimal
import hashlib
import io
import json
from pathlib import Path
from zipfile import ZipFile


def check(data, csv_bytes):
    integrity = data["integrity"]
    if hashlib.sha256(csv_bytes).hexdigest() != integrity["csvSha256"]:
        raise ValueError("CSV edition differs from the Price Atlas source. Review before replacing.")
    geography = {**data["groups"], "YT": "Whitehorse, Yukon", "NT": "Yellowknife, Northwest Territories"}
    series = {}
    for item in data["products"]:
        for area, vector in item["vectors"].items():
            if vector in series:
                raise ValueError("Duplicate vector")
            series[vector] = (item["name"], geography[area],
                              dict(zip(data["months"], item["regions"][area], strict=True)))
    seen, observed = set(), 0
    for row in csv.DictReader(io.StringIO(csv_bytes.decode("utf-8-sig")), strict=True):
        key = (row["VECTOR"], row["REF_DATE"])
        name, place, entries = series[key[0]]
        if key in seen or name != row["Products"].strip() or place != row["GEO"]:
            raise ValueError(f"Duplicate or mismatched identity at {key}")
        seen.add(key)
        if row["UOM"] != "Dollars" or row["SCALAR_FACTOR"] != "units" or row["DECIMALS"] != "2":
            raise ValueError(f"Unexpected units at {key}")
        expected = None if row["STATUS"] in {"x", "F", "..", "..."} else Decimal(row["VALUE"])
        if entries.pop(key[1]) != expected:
            raise ValueError(f"Price mismatch at {key}")
        observed += expected is not None
    if any(v is not None for _, _, entries in series.values() for v in entries.values()):
        raise ValueError("Price without a source observation")
    if (len(seen), observed, len(seen)-observed, len(series)) != (
            integrity["sourceRows"], integrity["observedRows"], integrity["unavailableRows"], integrity["seriesCount"]):
        raise ValueError("Source counts differ")
    return f"{len(seen):,} source rows matched, including {observed:,} prices across {len(series):,} vectors"


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("archive", type=Path)
    parser.add_argument("--data", type=Path, default=Path(__file__).resolve().parents[1] / "web/backup.json")
    args = parser.parse_args()
    data = json.loads(args.data.read_text(encoding="utf-8"), parse_float=Decimal)
    with ZipFile(args.archive) as archive:
        if archive.namelist().count("18100245.csv") != 1 or archive.getinfo("18100245.csv").file_size > 125_000_000:
            raise ValueError("Unexpected CSV archive")
        print(check(data, archive.read("18100245.csv")))
