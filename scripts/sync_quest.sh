#!/usr/bin/env bash
# Copy the DriftOS Quest web manual (docs/quest on DriftOS main) into quest/.
# Only the page and its pictures are copied; the build tools and README stay in DriftOS.
set -euo pipefail
root="$(cd "$(dirname "$0")/.." && pwd)"
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT
git clone --quiet --depth 1 --filter=blob:none --sparse https://github.com/hdslave/DriftOS.git "$tmp/DriftOS"
git -C "$tmp/DriftOS" sparse-checkout set docs/quest
src="$tmp/DriftOS/docs/quest"
test -f "$src/index.html"
rm -rf "$root/quest"
mkdir -p "$root/quest"
cp "$src/index.html" "$root/quest/index.html"
cp -R "$src/img" "$root/quest/img"
git -C "$tmp/DriftOS" rev-parse HEAD > "$root/quest/.source-commit"
# the site's top bar and a home link go into the site's copy only
python3 "$root/scripts/sitebar.py" --quest
echo "Quest synced from DriftOS $(cat "$root/quest/.source-commit")"
