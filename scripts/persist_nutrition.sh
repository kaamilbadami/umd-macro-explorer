#!/usr/bin/env bash
set -euo pipefail
git config user.name 'github-actions[bot]'
git config user.email '41898282+github-actions[bot]@users.noreply.github.com'
git add nutrition-cache.json docs/data.json
if [ -f docs/future.json ]; then git add docs/future.json; fi
if git diff --cached --quiet; then exit 0; fi
git commit -m "Checkpoint dining nutrition snapshot"
git pull --rebase origin main
git push origin HEAD:main
