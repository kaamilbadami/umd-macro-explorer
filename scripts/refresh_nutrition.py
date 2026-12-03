"""Refresh public menu snapshots with a bounded, persistent recipe cache."""
import argparse
import json
import re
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
FUTURE = Path("docs/future.json")
KEYS = ("calories", "protein_g", "carbs_g", "fat_g")
# A checked but absent ingredient list is distinct from a legacy record never checked.
META = ("ingredients", "ingredients_checked_at")
AGENT = "UMD-Macro-Explorer"
def complete(row):
    return all(isinstance(row.get(k), (int, float)) and row[k] >= 0 for k in KEYS)

def main():
    p = argparse.ArgumentParser()
    p.add_argument("--limit", type=int, default=60)
    p.add_argument("--full-backfill", action="store_true", help="Process all due recipes within the runtime budget")
    p.add_argument("--max-minutes", type=int, default=75)
    p.add_argument("--bootstrap", action="store_true")
    p.add_argument("--checkpoint", action="store_true")
    args = p.parse_args()
    if not 0 <= args.limit <= 60:
        p.error("Maximum 60 labels per normal run")
    if not 1 <= args.max_minutes <= 75:
        p.error("Runtime budget must be between 1 and 75 minutes")
    deadline = time.monotonic() + args.max_minutes * 60
    now = datetime.now(timezone.utc)
    day = now.astimezone(ZoneInfo("America/New_York")).date()
    cache = json.loads(CACHE.read_text()) if CACHE.exists() else {}
    if not CACHE.exists():
        previous = json.loads(DATA.read_text())
        for row in previous.get("labels", []):
            if complete(row):
                cache[row["recipe_portion"]] = {k:row.get(k) for k in (*KEYS,"serving",*META)}
                cache[row["recipe_portion"]]["checked_at"] = row.get("checked_at") or previous["retrieved_at"]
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
    def menu_for(date):
        rows = []
        for hall, number in HALLS.items():
            url = BASE+"?"+urlencode({"locationNum":number,"dtdate":date.strftime("%m/%d/%Y")})
            html = get(url)
            placements, stats = parse_structured_menu(html, hall)
            if not placements or stats["issues"] or stats["uncovered_links"] or any(not r["meal"] or not r["station"] for r in placements):
                return None
            rows.extend(placements)
        return rows
    rows = menu_for(day)
    if not rows:
        raise RuntimeError("Incomplete current menu; retaining previous snapshot")
    recipes = {r["recipe_portion"]:r for r in rows}
    def signature(items):
        return sorted((r["hall"],r["meal"],r["station"],r["recipe_portion"]) for r in items)
    current_signature = signature(rows)
    old = json.loads(FUTURE.read_text()) if FUTURE.exists() else {}
    future = {k:v for k,v in old.get("menus",{}).items()
              if day.isoformat()<k<=(day+timedelta(days=6)).isoformat()}
    scan_date = old.get("scan_date")
    future_error = None
    if args.bootstrap or scan_date != day.isoformat():
        for offset in range(1,7):
            date = day+timedelta(days=offset)
            try:
                upcoming = menu_for(date)
                if upcoming and signature(upcoming) != current_signature and all(signature(upcoming) != signature(m['labels']) for k,m in future.items() if k != date.isoformat()):
                    future[date.isoformat()] = {"date":date.isoformat(),"retrieved_at":datetime.now(timezone.utc).isoformat(),"labels":upcoming}
                    print(f"Distinct requested future menu {date}: {len(upcoming)} placements")
                else:
                    future.pop(date.isoformat(),None)
                    print(f"Future menu unavailable or duplicate: {date}")
            except (RuntimeError, requests.RequestException) as exc:
                future_error = str(exc)
                break
        if not future_error:
            scan_date = day.isoformat()
    all_recipes = dict(recipes)
    for date, menu in sorted(future.items()):
        for row in menu["labels"]:
            all_recipes.setdefault(row["recipe_portion"],row)
    def due(key):
        entry = cache.get(key)
        if not entry:
            return True
        age = now-datetime.fromisoformat(entry["checked_at"])
        return age > timedelta(days=30 if complete(entry) else 3) or not entry.get("ingredients_checked_at")
    # Prioritize actual dishes, regardless of station or cuisine.
    def priority(row):
        food = re.sub(r"\s+", " ", row["food"].lower().strip())
        station = row["station"].lower()
        if re.search(r"\b(?:burger buns?|hamburger rolls?|hot dog (?:buns?|rolls?)|au jus|stock|broth|dressing|vinaigrette|mayonnaise|aioli|topping)\b", food) or re.search(r"^(?:sliced|diced|chopped) (?:ham|turkey)|^(?:ham|turkey) sliced$|^bacon bits$", food):
            return 3
        if re.search(r"\b(?:chicken|pollo|turkey|beef|pork|lamb|duck|ham|bacon|salmon|tilapia|cod|catfish|swai|fish|tuna|shrimp|crab|tofu|tempeh|seitan|lentils?|chickpeas?|edamame|beans?|eggs?|frittata|paneer|dal|daal|dahl|chana|rajma|burger|cheeseburger|sausage|barbacoa|carnitas|fajitas?|enchiladas?|shawarma|kofta|kebab|cottage cheese|greek yogurt|french dip|cuban sandwich)\b", food) and not re.search(r"\b(?:green beans?|string beans?|bean sprouts)\b", food) or re.search(r"\b(?:chicken|beef|turkey|tofu|fish|shrimp)\b", food):
            return 0
        if re.search(r"\b(?:roast|roasted|grilled|steamed|sauteed|braised|baked|vegetables?|broccoli|cauliflower|potato(?:es)?|rice|oatmeal|fruit)\b", food):
            return 1
        if re.search(r"salad bar|deli|bakery|treats|dessert", station):
            return 3
        return 2

    priorities = {}
    for row in rows:
        key = row["recipe_portion"]
        priorities[key] = min(priorities.get(key, 3), priority(row))

    # Finish missing current nutrition first, then unchecked current ingredients,
    # then routine refreshes. Old checked metadata must not starve backfill.
    pending = sorted((k for k in all_recipes if due(k)), key=lambda k:(
        k not in recipes, complete(cache.get(k, {})),
        bool(cache.get(k, {}).get("ingredients_checked_at")),
        priorities.get(k, priority(all_recipes[k])),
        cache.get(k, {}).get("checked_at", ""), k))
    print("Pending current ingredient checks:", sum(k in recipes and not cache.get(k,{}).get("ingredients_checked_at") for k in pending))
    print("Pending current incomplete main protein labels:",
          sum(k in recipes and priorities.get(k)==0 and not complete(cache.get(k,{})) for k in pending))
    fetched = 0
    error = future_error
    def save():
        labels = []
        for row in rows:
            entry = cache.get(row["recipe_portion"],{})
            labels.append({**row, **entry})
        ready = sum(complete(cache.get(k,{})) for k in recipes)
        output = dict(date=day.isoformat(), retrieved_at=datetime.now(timezone.utc).isoformat(), unique_recipes=len(recipes),
                      complete_recipes=ready, placements=len(rows), labels=labels,
                      refresh_error=error, fetched=fetched,
                      collection_mode="full_backfill" if args.full_backfill else "routine",
                      pending_due_recipes=sum(due(k) for k in all_recipes),
                      ingredient_recipes=sum(bool(cache.get(k,{}).get("ingredients")) for k in recipes),
                      ingredient_checked_recipes=sum(bool(cache.get(k,{}).get("ingredients_checked_at")) for k in recipes))
        upcoming = {}
        for date, menu in sorted(future.items()):
            items = [{**{k:v for k,v in row.items() if k not in (*KEYS,"serving","checked_at",*META)}, **cache.get(row["recipe_portion"],{})} for row in menu["labels"]]
            ids = {row["recipe_portion"] for row in items}
            upcoming[date] = dict(date=date,retrieved_at=menu["retrieved_at"],labels=items,
                                  unique_recipes=len(ids),complete_recipes=sum(complete(cache.get(k,{})) for k in ids),
                                  placements=len(items))
        for path, value in [(CACHE,cache),(DATA,output),(FUTURE,dict(scan_date=scan_date,menus=upcoming))]:
            tmp = path.with_suffix(".tmp")
            tmp.write_text(json.dumps(value, ensure_ascii=False, separators=(",",":"))+"\n")
            tmp.replace(path)
        print(json.dumps({k:v for k,v in output.items() if k!="labels"},indent=2))
        if args.checkpoint:
            subprocess.run(["bash", "scripts/persist_nutrition.sh"], check=True)
    targets = [] if error else (pending if args.full_backfill else pending[:args.limit])
    print(f"Collection mode: {'full backfill' if args.full_backfill else 'routine'}; {len(targets)} queued recipes")
    # Checkpoint after each batch without repeating menu requests.
    for key in targets:
        if time.monotonic() + delay + 20 >= deadline:
            print("Runtime budget reached; preserving progress for the next run")
            break
        try:
            label = parse_structured_label(get(all_recipes[key]["url"]))
            entry = {k:label.get(k) for k in (*KEYS,"serving")}
            entry["checked_at"] = datetime.now(timezone.utc).isoformat()
            raw_ingredients = label.get("ingredients")
            entry["ingredients"] = raw_ingredients.strip() if isinstance(raw_ingredients,str) and raw_ingredients.strip() else None
            entry["ingredients_checked_at"] = entry["checked_at"]
            if complete(entry) or not complete(cache.get(key,{})):
                cache[key] = entry
            else:
                # A partial label must not erase previously complete nutrition.
                cache[key]["ingredients_checked_at"] = entry["ingredients_checked_at"]
                if entry["ingredients"]:
                    cache[key]["ingredients"] = entry["ingredients"]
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
