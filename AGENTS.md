# Macro Explorer development instructions

- Inspect the latest main branch before editing. Preserve nutrition refreshes and other concurrent changes.
- Make related code, regression tests and the `docs/index.html` asset version increase in a single atomic commit. Never publish a separate version-bump commit. The update checker derives its version from the script URL; do not add a second hard-coded build identifier.
- Before committing, run `node scripts/preflight.cjs` against the actual proposed files and menu snapshots. Fix failures before pushing. If the available environment cannot run the full suite, explicitly report that limitation; prefer a review branch with successful CI before merging.
- Use the full audit for all food categories and available future menus; add regression fixtures for ranking changes. Do not weaken checks to get a green result.
- After pushing, inspect the exact commit's GitHub Actions runs and failed job logs. Verify the deployment and live asset comparison when web code changes. A commit alone is not a successful release. Report pending checks as pending, not passed.
- Do not force-push or overwrite automated data refresh commits. Re-read main and reconcile if it advances.
