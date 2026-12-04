# UMD Macro Explorer

A lightweight Chrome extension and userscript for comparing published nutrition information across the University of Maryland's three dining halls. Built to make daily meal planning easier.

## Project overview

Dining hall nutrition information can be difficult to compare across locations, serving sizes, and menus. Macro Explorer turns published menu data into a filterable decision-support tool, with explicit checks for missing or implausible values.

The project emphasizes data quality, transparent assumptions, practical ranking criteria, and actionable comparisons rather than treating every published number as accurate. My role focuses on defining the problem, setting analytical requirements, evaluating results, and directing AI-assisted implementation.

## Features

- Compare South Campus, Yahentamitsi and 251 North menus.
- Filter by meal, station, food name and macronutrients.
- Rank foods by protein efficiency, calorie density or heuristic carbohydrate satiety.
- Group identical food entries while preserving their locations and serving sizes.
- Flag suspicious nutrition values and clearly label selected USDA reference estimates.
- Save exclusions and display preferences locally; export visible results to CSV.

## Installation

### Tampermonkey (recommended during active development)

1. Install [Tampermonkey](https://www.tampermonkey.net/).
2. Disable any installed Macro Explorer Chrome extension to avoid conflicts.
3. [Install the userscript](https://raw.githubusercontent.com/kaamilbadami/umd-macro-explorer/main/umd-macro-explorer.user.js) and refresh Marrow. Enable userscript execution in Chrome if prompted.

Tampermonkey checks GitHub for newer userscript versions automatically. You can also check for updates manually from its dashboard. Preferences are stored separately from the Chrome extension.

### Unpacked Chrome extension

Requires Chrome and Git. Clone this repository:

```bash
git clone https://github.com/kaamilbadami/umd-macro-explorer.git
```

Open `chrome://extensions`, enable Developer mode, select **Load unpacked**, and choose the cloned folder containing `manifest.json`. Visit [Marrow UMD Dining](https://marrowhealthapp.com/campus/umd/south-campus) and click **Open Macro Explorer**.

## Updates

Userscript releases must increment `@version` and synchronize the userscript body with `content.js` (replace Chrome storage calls with `GM.getValue` / `GM.setValue`). Both distributions use the same core logic. Automatic Chrome Web Store publishing is separate and remains disabled during development.

For the unpacked extension, on Windows, double-click `update.bat` in the cloned folder, or run `git pull --ff-only` from that folder. Reload the extension on `chrome://extensions` and refresh Marrow. Keep the same installed folder to preserve preferences.

## Architecture and privacy

Manifest V3 content script; plain JavaScript, DOM parsing, a Shadow DOM interface and isolated local preference storage (Chrome storage or Tampermonkey GM storage). The script retrieves the three public menus on demand from the same origin and processes results in the browser. No backend, telemetry, remote code, browsing history or clipboard permissions. Site matching is restricted to UMD Marrow pages.

## Data and limitations

Marrow republishes UMD Dining's nutrition information. Coverage may be incomplete; parsed placements and advertised item counts can differ. Nutrition validation and satiety rankings are heuristics, not independent recipe verification. Reference estimates are labeled and published values are preserved in CSV. Stations with the same name share exclusions across halls. Version 1.0 was observed running in Chrome; version 1.1 still needs live browser testing.

This independent student project is not affiliated with UMD or Marrow. Developed with AI assistance.

## Version 1.1.0

Introduces duplicate grouping, per-hall coverage counts, single-portion anomaly checks and narrower potato-side validation.

## Version 1.2.0

Combines meal labels by hall and station, replaces station buttons with a dropdown, and adds parser coverage diagnostics. Live browser validation pending. Version 1.1.0 was subsequently observed running in Chrome.
