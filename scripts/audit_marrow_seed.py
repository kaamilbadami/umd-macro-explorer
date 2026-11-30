"""Audit an authorized, same-date Marrow export against official menu placements.
No network requests, no live cache changes, no third-party publication.
Input CSV fields: date,hall,meal,station,food,serving,calories,protein_g,carbs_g,fat_g.
"""
import argparse
import csv
import json
import math
import re
from collections import defaultdict, Counter
from pathlib import Path

KEYS = ("calories", "protein_g", "carbs_g", "fat_g")
def norm(s):
    return " ".join(str(s or "").casefold().split())
def context(r):
    hall = norm(r.get("hall"))
    if hall == "yahentamitsi":
        hall = "yahentamitsi dining hall"
    return (hall, norm(r.get("meal")), norm(r.get("station")), norm(r.get("food")))
def serving(s):
    return re.sub(r"\beach\b", "ea", norm(s))
def values(r):
    try:
        v = tuple(float(r[k]) for k in KEYS)
        return v if all(math.isfinite(x) and x >= 0 for x in v) else None
    except (KeyError, ValueError, TypeError):
        return None

def audit(snapshot, external):
    index = defaultdict(list)
    known = {}
    for row in snapshot["labels"]:
        index[context(row)].append(row)
        if values(row) is not None and row.get("serving"):
            known[row["recipe_portion"]] = row
    candidates = defaultdict(set)
    counts = Counter()
    compared = set()
    for row in external:
        if row.get("date") != snapshot["date"]:
            counts["wrong_date"] += 1
            continue
        matches = index.get(context(row), [])
        ids = {r["recipe_portion"] for r in matches}
        if len(ids) != 1:
            counts["ambiguous_context" if ids else "unmatched_context"] += 1
            continue
        key = next(iter(ids))
        v = values(row)
        unit = serving(row.get("serving"))
        if not v or not unit:
            counts["invalid_values_or_serving"] += 1
            continue
        if key in known:
            ref = known[key]
            if key in compared:
                continue
            compared.add(key)
            if unit != serving(ref["serving"]):
                counts["verified_serving_mismatch"] += 1
            elif all(abs(a-b)<=t for a,b,t in zip(v,values(ref),(.51,.11,.11,.11))):
                counts["verified_agreement"] += 1
            else:
                counts["verified_macro_mismatch"] += 1
            continue
        candidates[key].add((unit,v))
    counts["conflicting_candidate_recipes"] = sum(len(v)>1 for v in candidates.values())
    counts["provisional_candidate_recipes"] = sum(len(v)==1 for v in candidates.values())
    return dict(date=snapshot["date"],official_complete_recipes=len(known),external_rows=len(external),
                counts=dict(counts),note="Candidate servings are unverified until official labels are fetched. No records imported.")

def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument("export", type=Path)
    p.add_argument("--snapshot", type=Path, default=Path("docs/data.json"))
    args=p.parse_args()
    snapshot=json.loads(args.snapshot.read_text())
    with args.export.open(newline="",encoding="utf-8-sig") as f:
        external=list(csv.DictReader(f))
    print(json.dumps(audit(snapshot,external),indent=2))

if __name__=="__main__":
    main()
