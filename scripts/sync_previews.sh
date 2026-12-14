#!/usr/bin/env bash
# Copy the plug-in interface previews from hdslave-Synths-and-Drum-Machines (docs/previews)
# into assets/previews/, so the landing page shows the current screens.
set -euo pipefail
root="$(cd "$(dirname "$0")/.." && pwd)"
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT
git clone --quiet --depth 1 --filter=blob:none --sparse https://github.com/hdslave/hdslave-Synths-and-Drum-Machines.git "$tmp/rack"
git -C "$tmp/rack" sparse-checkout set docs/previews/sp-16 docs/previews/mpc
src="$tmp/rack/docs/previews"
test -d "$src/sp-16" && test -d "$src/mpc"
rm -rf "$root/assets/previews"
mkdir -p "$root/assets/previews/sp-16" "$root/assets/previews/mpc"
cp "$src"/sp-16/*.webp "$root/assets/previews/sp-16/"
cp "$src"/mpc/*.webp "$root/assets/previews/mpc/"
git -C "$tmp/rack" rev-parse HEAD > "$root/assets/previews/.source-commit"
echo "Previews synced from hdslave-Synths-and-Drum-Machines $(cat "$root/assets/previews/.source-commit")"
