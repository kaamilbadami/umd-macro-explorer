"""Bounded, opt-in UMD nutrition proof of concept. No scheduled collection."""
import argparse
import json
import re
import time
from datetime import datetime, timezone
from pathlib import Path
from urllib.parse import urljoin, urlparse, parse_qs
import requests
from bs4 import BeautifulSoup

BASE = "https://nutrition.umd.edu/"
def parse_menu(html):
    soup = BeautifulSoup(html, "html.parser")
    options = [{"name": o.get_text(" ", strip=True), "value": o.get("value")} for o in soup.select("select option")]
    rows = []
    station = None
    for node in soup.find_all(["h2", "h3", "h4", "h5", "a"]):
        if node.name != "a":
            station = node.get_text(" ", strip=True)
            continue
        url = urljoin(BASE, node.get("href", ""))
        p = urlparse(url)
        query = {k.lower(): v for k,v in parse_qs(p.query).items()}
        if p.hostname != "nutrition.umd.edu" or p.path.lower() != "/label.aspx" or "recnumandport" not in query:
            continue
        rows.append({"food": node.get_text(" ", strip=True), "station_candidate": station,
                     "recipe_portion": query["recnumandport"][0], "url": url})
    return options, rows

def parse_label(html):
    soup = BeautifulSoup(html, "html.parser")
    text = soup.get_text(" ", strip=True)
    def match(pattern):
        m = re.search(pattern, text, re.I)
        return float(m.group(1)) if m else None
    serving = re.search(r"Serving size\s*(.*?)\s*Calories", text, re.I)
    return {"food": soup.h1.get_text(" ", strip=True) if soup.h1 else None,
            "serving": serving.group(1).strip() if serving else None,
            "calories": match(r"\bCalories\s*(\d+(?:\.\d+)?)\s*kcal"),
            "protein_g": match(r"\bProtein\s*(\d+(?:\.\d+)?)\s*g"),
            "carbs_g": match(r"\b(?:Total Carbohydrate\.?|Carbohydrates)\s*(\d+(?:\.\d+)?)\s*g"),
            "fat_g": match(r"\bTotal Fat\s*(\d+(?:\.\d+)?)\s*g")}

def main():
    p = argparse.ArgumentParser()
    p.add_argument("--menu-url", default=BASE)
    p.add_argument("--limit", type=int, default=5)
    p.add_argument("--out", default="poc-report.json")
    args = p.parse_args()
    if not 0 <= args.limit <= 10: p.error("Limit must be 0–10 for this pilot")
    parsed = urlparse(args.menu_url)
    if parsed.scheme != "https" or parsed.netloc != "nutrition.umd.edu": p.error("Official HTTPS UMD URL only")
    session = requests.Session()
    session.headers["User-Agent"] = "UMD-Macro-Explorer/0.1 (bounded student research; github.com/kaamilbadami/umd-macro-explorer)"
    requests_made = 0
    start = time.monotonic()
    def get(url):
        nonlocal requests_made
        if requests_made: time.sleep(3)
        requests_made += 1
        r = session.get(url, timeout=20, allow_redirects=False)
        r.raise_for_status()
        if r.status_code != 200: raise RuntimeError(f"Unexpected HTTP {r.status_code}")
        return r.text
    options, rows = parse_menu(get(args.menu_url))
    unique = {r["recipe_portion"]: r for r in rows}
    report = {"retrieved_at": datetime.now(timezone.utc).isoformat(), "menu_url": args.menu_url,
              "select_options": options, "placements": len(rows), "unique_recipe_portions": len(unique),
              "menu_rows": rows, "labels": [], "errors": []}
    for row in list(unique.values())[:args.limit]:
        try:
            label = parse_label(get(row["url"]))
            report["labels"].append({**row, **label})
        except (requests.RequestException, RuntimeError) as exc:
            report["errors"].append(str(exc))
            break
    report["requests"] = requests_made
    report["elapsed_seconds"] = round(time.monotonic()-start,2)
    report["complete_sample_labels"] = sum(all(r[k] is not None for k in ("calories","protein_g","carbs_g","fat_g")) for r in report["labels"])
    Path(args.out).write_text(json.dumps(report, indent=2), encoding="utf-8")
    print(json.dumps({k:v for k,v in report.items() if k not in ("menu_rows","labels")},indent=2))
    if not rows or report["errors"] or report["complete_sample_labels"] != min(args.limit,len(unique)): raise SystemExit(1)

if __name__ == "__main__":
    main()
