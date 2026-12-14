#!/usr/bin/env bash
# Copy the DriftOS Quest web manual (docs/quest on DriftOS main) into DriftOS/quest/,
# which the site serves at /DriftOS/quest/. The old /quest/ address is a redirect (quest/index.html).
# Only the page and its pictures are copied; the build tools and README stay in DriftOS.
set -euo pipefail
root="$(cd "$(dirname "$0")/.." && pwd)"
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT
git clone --quiet --depth 1 --filter=blob:none --sparse https://github.com/hdslave/DriftOS.git "$tmp/DriftOS"
git -C "$tmp/DriftOS" sparse-checkout set docs/quest
src="$tmp/DriftOS/docs/quest"
test -f "$src/index.html"
dest="$root/DriftOS/quest"
rm -rf "$dest"
mkdir -p "$dest"
cp "$src/index.html" "$dest/index.html"
cp -R "$src/img" "$dest/img"
git -C "$tmp/DriftOS" rev-parse HEAD > "$dest/.source-commit"
# the site's top bar and a home link go into the site's copy only
python3 "$root/scripts/sitebar.py" --quest
echo "Quest synced from DriftOS $(cat "$dest/.source-commit")"
