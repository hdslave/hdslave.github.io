# hdslave.github.io

The hdslave website, served free by GitHub Pages at https://hdslave.github.io

| Page | File |
| --- | --- |
| Home (acid landing: DriftOS, DriftNet, plug-ins, Quest) | `index.html`, `assets/rave.css`, `assets/fx.js`, `assets/orbit-still.webp` |
| Top bar on every page | `assets/bar.css`, `assets/bar.js`, written into each page by `scripts/sitebar.py` |
| Downloads | `downloads/index.html` |
| DriftOS Quest manual | `quest/` (copied from DriftOS, don't edit here) |
| Styles and download lists | `assets/site.css`, `assets/site.js` |

## What updates by itself

The **Update downloads and Quest** workflow (`.github/workflows/update-site.yml`)
runs every hour, on every push to `main`, and from the Actions tab
(**Run workflow**) when you want it now. It needs no tokens or secrets.

- `scripts/update_downloads.py` writes `data/downloads.json`: the newest
  published release of every public hdslave repository that has releases
  (forks and archived repositories are left out). The home and downloads pages
  read that file, so a new release appears within about an hour, or right away
  if you run the workflow.
- `scripts/sync_quest.sh` copies `docs/quest/index.html` and `docs/quest/img/`
  from DriftOS `main` into `quest/`, then `scripts/sitebar.py --quest` adds the
  site's top bar and a home link to that copy (the DriftOS repo stays untouched).
- `scripts/sync_previews.sh` copies the plug-in screens in `docs/previews/sp-16/`
  and `docs/previews/mpc/` from hdslave-Synths-and-Drum-Machines into
  `assets/previews/`, which the home page shows on each plug-in card.

If `data/downloads.json` can't be read, the pages ask GitHub's public API
directly, and if that fails the plain Releases links stay on the page.

The home page's moving pictures are in `assets/fx.js`, with no libraries: a
background shader and, in the hero, test particles falling through a
figure-eight three-body orbit. Both pause when the tab is hidden, the hero
pauses off screen, and both drop to fewer pixels or particles on slow devices.
With reduced motion the background draws one still frame and the hero shows
`assets/orbit-still.webp`, rendered by `scripts/make_orbit_still.py` (run it by
hand; the workflow doesn't use it).

After changing the top bar in `scripts/sitebar.py`, run `python3 scripts/sitebar.py`
to rewrite it into `index.html`, `downloads/index.html` and `404.html`.

Change which projects come first with `PINNED` in `scripts/update_downloads.py`.
Pushing to `main` redeploys in about a minute.
