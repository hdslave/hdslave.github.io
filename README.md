# hdslave.github.io

The hdslave website, served free by GitHub Pages at https://hdslave.github.io

| Page | File |
| --- | --- |
| Home (acid landing: DriftOS, DriftNet, plug-ins, Quest) | `index.html`, `assets/rave.css`, `assets/mandala.svg` |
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
  from DriftOS `main` into `quest/`.
- `scripts/sync_previews.sh` copies the plug-in screens in `docs/previews/sp-16/`
  and `docs/previews/mpc/` from hdslave-Synths-and-Drum-Machines into
  `assets/previews/`, which the home page shows on each plug-in card.

If `data/downloads.json` can't be read, the pages ask GitHub's public API
directly, and if that fails the plain Releases links stay on the page.

The mandala linework is drawn by `scripts/make_mandala.py` (run it by hand if
you want to change it; the workflow doesn't use it).

Change which projects come first with `PINNED` in `scripts/update_downloads.py`.
Pushing to `main` redeploys in about a minute.
