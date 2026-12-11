# UMD Macro Explorer

An automated nutrition analytics and meal-planning web application for the University of Maryland's three dining halls.

**[Open Macro Explorer](https://kaamilbadami.github.io/umd-macro-explorer/)** — no extension, userscript or installation required.

## Project overview

Dining hall nutrition information can be difficult to compare across locations, serving sizes and menus. Macro Explorer transforms published menu data into a filterable decision-support tool, with checks for missing or implausible values.

The project emphasizes data quality, transparent assumptions, practical ranking criteria and actionable comparisons. My role focuses on defining the problem, setting analytical requirements, evaluating results and directing AI-assisted implementation.

## Features

- Compare South Campus, Yahentamitsi and 251 North menus, including available upcoming dates.
- Identify lean protein options, high-volume foods and satiating carbohydrate options using nutritional and ingredient-based heuristics.
- Flag suspicious nutrition values and label selected reference estimates.
- Automatically audit menu placements and generate a review queue for unresolved protein records.
- Use a browser-based interface without installing software.

## Architecture and automation

- **Data collection:** Python scripts collect published UMD Dining nutrition and ingredient information, maintain `nutrition-cache.json` and publish current and future menu snapshots.
- **Analysis:** JavaScript ranking, validation and classification logic in `docs/explorer.js`; menu audits and protein review queue generation in `scripts/`.
- **Automation:** GitHub Actions schedules nutrition refreshes twice hourly, audits menu placements and retains review artifacts. Refreshes are time-bounded; scheduling does not guarantee that every record is complete or that a run starts exactly on time.
- **Delivery:** GitHub Pages serves the static web application from `docs/`. The deployment workflow checks public application assets against the main branch and redeploys when needed.

## Repository structure

| Path | Purpose |
| --- | --- |
| `docs/index.html`, `docs/explorer.js` | Standalone web application |
| `docs/data.json`, `docs/future.json` | Published menu snapshots |
| `scripts/` | Collection, validation, auditing and review tooling |
| `nutrition-cache.json` | Persistent nutrition cache |
| `.github/workflows/` | Scheduled collection, audits and deployment |

## Data and limitations

The primary application uses published [UMD Dining nutrition information](https://nutrition.umd.edu/). Menu coverage and ingredient information may be incomplete. Nutrition corrections, reference estimates, and food rankings are analytical heuristics, not independent recipe or laboratory verification. Unknown portion weights and unresolved records remain sources of uncertainty. The application is not an allergen safety tool.

This independent student project is not affiliated with UMD. Developed with AI assistance.

## Legacy browser distributions

The repository retains an earlier Manifest V3 Chrome extension (`manifest.json`, `content.js`), Tampermonkey userscript (`umd-macro-explorer.user.js`) and Windows update helper (`update.bat`). These originally operated on Marrow UMD Dining pages and are separate from the current standalone web application. They are not required to use Macro Explorer and should not be assumed to have feature parity with the web app. Current browser compatibility has not been verified.

The Chrome packaging workflow and extension-specific privacy policy are retained for historical compatibility. No new extension release or publication is implied by updates to the web application.

### Nutrition correction policy

Preserve original UMD labels. Prefer an ingredient-matched USDA or manufacturer reference over a published value only when the discrepancy is supported by evidence and the reference basis is compatible. Generic references are comparisons, not proof of recipe composition. Keep plausible labels unchanged; distinguish conditional oil/yield scenarios from verified corrections. Do not automatically increase calories for cutting. Record the recipe ID, ingredient evidence, reference URL, assumptions and unresolved questions in reviews.

December 11 review: Chicken Philly Meat (080259) lists only sliced breast with retained water; published 21 g protein/100 kcal is unusually high relative to USDA roasted breast (18.8 g/100 kcal, https://fdc.nal.usda.gov/food-details/171477/nutrients), but product specification and preparation remain unknown. Retain label pending verification. Vegan Szechuan Chicken (100346) and Vegan Chicken and Artichoke Stew (100902) list strips whose ingredients closely match Gardein foodservice UPC 74267 00010 (https://www.webstaurantstore.com/documents/nutrition/gardein_plant-based_chick_n_strips_160_oz.pdf); finished recipe proportions and supplier identity remain unverified. Do not downgrade solely because the protein is plant-based. Grilled Chicken Breast (126036) and Southwestern Chipotle Pesto Thigh (080522) list added fat; published values remain plausible, with retained oil unknown.
