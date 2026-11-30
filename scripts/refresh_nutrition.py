"""Refresh public menu snapshots with a bounded, persistent recipe cache."""
import argparse
import json
import time
import subprocess
from datetime import datetime, timedelta, timezone
from pathlib import Path
from urllib.parse import urlencode
from urllib.robotparser import RobotFileParser
from zoneinfo import ZoneInfo
import requests
from umd_structured import BASE, HALLS, parse_structured_menu, parse_structured_label

CACHE = Path("nutrition-cache.json")
DATA = Path("docs/data.json")
KEYS = ("calories", "protein_g", "carbs_g", "fat_g")
AGENT = "UMD-Macro-Explorer"
def complete(row):
    return all(isinstance(row.get(k), (int, float)) and row[k] >= 0 for k in KEYS)

def main():
    p = argparse.ArgumentParser()
    p.add_argument("--limit", type=int, default=60)
    p.add_argument("--bootstrap", action="store_true")
    p.add_argument("--checkpoint", action="store_true")
    args = p.parse_args()
    if not 0 <= args.limit <= 60:
        p.error("Maximum 60 labels per normal run")
    now = datetime.now(timezone.utc)
    day = now.astimezone(ZoneInfo("America/New_York")).date()
    cache = json.loads(CACHE.read_text()) if CACHE.exists() else {}
    if not CACHE.exists():
        previous = json.loads(DATA.read_text())
        for row in previous.get("labels", []):
            if complete(row):
                cache[row["recipe_portion"]] = {k:row.get(k) for k in (*KEYS,"serving")}
                cache[row["recipe_portion"]]["checked_at"] = previous["retrieved_at"]
    session = requests.Session()
    session.headers["User-Agent"] = AGENT + "/0.3 (+https://github.com/kaamilbadami/umd-macro-explorer)"
    robots = RobotFileParser()
    r = session.get(BASE+"robots.txt", timeout=20, allow_redirects=False)
    if r.status_code == 200:
        robots.parse(r.text.splitlines())
    elif r.status_code == 404:
        robots.parse([])
    else:
        raise RuntimeError(f"Cannot establish robots policy: HTTP {r.status_code}")
    delay = max(3, robots.crawl_delay(AGENT) or 0, robots.crawl_delay("*") or 0)
    for agent in (AGENT, "*"):
        rate = robots.request_rate(agent)
        if rate and rate.requests > 0:
            delay = max(delay, rate.seconds / rate.requests)
    def get(url):
        if not robots.can_fetch(AGENT, url):
            raise RuntimeError("URL disallowed by robots.txt")
        time.sleep(delay)
        r = session.get(url, timeout=20, allow_redirects=False)
        if r.status_code != 200:
            raise RuntimeError(f"HTTP {r.status_code}; stopping collection")
        return r.text
    rows = []
    for hall, number in HALLS.items():
        url = BASE+"?"+urlencode({"locationNum":number,"dtdate":day.strftime("%m/%d/%Y")})
        placements, stats = parse_structured_menu(get(url), hall)
        if not placements or stats["issues"] or stats["uncovered_links"] or any(not r["meal"] or not r["station"] for r in placements):
            raise RuntimeError(f"Incomplete menu for {hall}; retaining previous snapshot")
        rows.extend(placements)
    recipes = {r["recipe_portion"]:r for r in rows}
    def due(key):
        entry = cache.get(key)
        if not entry:
            return True
        age = now-datetime.fromisoformat(entry["checked_at"])
        return age > timedelta(days=30 if complete(entry) else 3)
    pending = sorted((k for k in recipes if due(k)), key=lambda k:(k in cache, cache.get(k,{}).get("checked_at","")))
    fetched = 0
    error = None
    def save():
        labels = []
        for row in rows:
            entry = cache.get(row["recipe_portion"],{})
            labels.append({**row, **entry})
        ready = sum(complete(cache.get(k,{})) for k in recipes)
        output = dict(date=day.isoformat(), retrieved_at=datetime.now(timezone.utc).isoformat(), unique_recipes=len(recipes),
                      complete_recipes=ready, placements=len(rows), labels=labels,
                      refresh_error=error, fetched=fetched)
        for path, value in [(CACHE,cache),(DATA,output)]:
            tmp = path.with_suffix(".tmp")
            tmp.write_text(json.dumps(value, ensure_ascii=False, separators=(",",":"))+"\n")
            tmp.replace(path)
        print(json.dumps({k:v for k,v in output.items() if k!="labels"},indent=2))
        if args.checkpoint:
            subprocess.run(["bash", "scripts/persist_nutrition.sh"], check=True)
    targets = pending if args.bootstrap else pending[:args.limit]
    # Checkpoint after each batch without repeating menu requests.
    for key in targets:
        try:
            label = parse_structured_label(get(recipes[key]["url"]))
            entry = {k:label.get(k) for k in (*KEYS,"serving")}
            entry["checked_at"] = datetime.now(timezone.utc).isoformat()
            if complete(entry) or not complete(cache.get(key,{})):
                cache[key] = entry
            fetched += 1
        except (RuntimeError, requests.RequestException) as exc:
            error = str(exc)
            break
        if fetched % 60 == 0:
            save()
    save()
    if error:
        raise RuntimeError(error)

if __name__ == "__main__":
    main()
