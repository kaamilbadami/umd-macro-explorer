"""Menu parsing adapted from Open-Sourcery-UMD/umd-mcp, Apache-2.0.
Source: https://github.com/Open-Sourcery-UMD/umd-mcp/blob/main/src/integrations/nutrition/parsers.ts
Upstream parser blob: 89c1236a5d1676beee94e70ef98e4e2d93aaf647.
Modified: Python/BeautifulSoup port, flat placements, coverage checks, unknown labels retained.
License: third_party/umd-mcp/LICENSE.
"""
from urllib.parse import urljoin, urlparse, parse_qs, urlencode
from bs4 import BeautifulSoup
from umd_nutrition_poc import parse_label

BASE = "https://nutrition.umd.edu/"
HALLS = {"South Campus": 16, "Yahentamitsi Dining Hall": 19, "251 North": 51}

def parse_structured_menu(html, hall):
    soup = BeautifulSoup(html, "html.parser")
    rows, issues = [], []
    links = soup.select("a.menu-item-name")
    seen = set()
    for tab in soup.select('ul.nav-tabs a[role="tab"]'):
        target = tab.get("href", "")
        pane = soup.find(id=target[1:]) if target.startswith("#") else None
        meal = tab.get_text(" ", strip=True)
        if pane is None:
            issues.append(f"Missing pane: {meal}")
            continue
        for card in pane.select(".card"):
            title = card.select_one(".card-title")
            station = title.get_text(" ", strip=True) if title else ""
            for item in card.select(".menu-item-row"):
                link = item.select_one("a.menu-item-name")
                if not link:
                    issues.append(f"Missing dish link: {meal}/{station}")
                    continue
                url = urljoin(BASE, link.get("href", ""))
                parsed = urlparse(url)
                recipe = parse_qs(parsed.query).get("RecNumAndPort", [""])[0]
                if parsed.scheme != "https" or parsed.netloc != "nutrition.umd.edu" or parsed.path.lower() != "/label.aspx" or not recipe:
                    issues.append(f"Invalid recipe link: {meal}/{station}")
                    continue
                seen.add(id(link))
                allergens, labels = [], []
                for icon in item.select("img.nutri-icon"):
                    alt = icon.get("alt", "").strip()
                    if alt.lower().startswith("contains "):
                        allergens.append(alt[9:].strip().lower())
                    elif alt:
                        labels.append({"halalfriendly": "halal_friendly"}.get(alt.lower(), alt.lower()))
                rows.append(dict(hall=hall, meal=meal, station=station,
                    food=link.get_text(" ", strip=True), recipe_portion=recipe,
                    url=url, allergens=allergens, dietary_labels=labels))
    return rows, {"menu_links":len(links), "covered_links":len(seen), "placements":len(rows),
        "uncovered_links":len(links)-len(seen), "issues":issues}

def parse_structured_label(html):
    result = parse_label(html)
    soup = BeautifulSoup(html, "html.parser")
    serving = soup.select(".nutfactsservsize")
    if serving:
        result["serving"] = serving[-1].get_text(" ", strip=True)
    for key, selector in [("ingredients", ".labelingredientsvalue"), ("label_allergens", ".labelallergensvalue")]:
        node = soup.select_one(selector)
        result[key] = node.get_text(" ", strip=True) if node else None
    return result
