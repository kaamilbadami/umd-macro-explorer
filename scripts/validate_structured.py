"""One-off validation; no scheduled or bulk collection."""
import json
import time
from datetime import datetime
from zoneinfo import ZoneInfo
from pathlib import Path
from urllib.parse import urlencode
import requests
from umd_structured import BASE, HALLS, parse_structured_menu, parse_structured_label

def main():
    day = datetime.now(ZoneInfo("America/New_York")).date()
    report = {"date": day.isoformat(), "halls": {}, "labels": [], "errors": [], "requests": 0}
    session = requests.Session()
    session.headers["User-Agent"] = "UMD-Macro-Explorer/0.2 (bounded student pilot; github.com/kaamilbadami/umd-macro-explorer)"
    def get(url):
        if report["requests"]:
            time.sleep(3)
        report["requests"] += 1
        r = session.get(url, timeout=20, allow_redirects=False)
        if r.status_code != 200:
            raise RuntimeError(f"HTTP {r.status_code}")
        return r.text
    try:
        samples = {}
        all_rows = []
        for hall, number in HALLS.items():
            url = BASE + "?" + urlencode({"locationNum": number, "dtdate": day.strftime("%m/%d/%Y")})
            rows, stats = parse_structured_menu(get(url), hall)
            stats["meals"] = sorted(set(row["meal"] for row in rows))
            stats["stations"] = sorted(set(row["station"] for row in rows))
            stats["unique_recipes"] = len({row["recipe_portion"] for row in rows})
            report["halls"][hall] = stats
            all_rows.extend(rows)
            if not rows or stats["issues"] or stats["uncovered_links"] or any(not r["meal"] or not r["station"] or not r["food"] for r in rows):
                report["errors"].append(f"Coverage or hierarchy incomplete: {hall}")
            for r in rows:
                if r["recipe_portion"] not in samples:
                    samples[r["recipe_portion"]] = r
                    break
        report["unique_recipes"] = len({r["recipe_portion"] for r in all_rows})
        report["placements"] = len(all_rows)
        report["menu_rows"] = all_rows
        for r in samples.values():
            label = parse_structured_label(get(r["url"]))
            report["labels"].append({**r, **label})
            if any(label[k] is None for k in ("calories","protein_g","carbs_g","fat_g")):
                report["errors"].append(f"Incomplete label: {r['recipe_portion']}")
    except (requests.RequestException, RuntimeError) as exc:
        report["errors"].append(str(exc))
    finally:
        Path("structured-report.json").write_text(json.dumps(report, indent=2), encoding="utf-8")
        print(json.dumps({k:v for k,v in report.items() if k != "menu_rows"}, indent=2))
    if report["errors"] or len(report["halls"]) != 3 or len(report["labels"]) != 3:
        raise SystemExit(1)

if __name__ == "__main__":
    main()
