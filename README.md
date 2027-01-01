# hdslave.github.io

The hdslave website, served free by GitHub Pages at https://hdslave.github.io

The repository holds three sites that share one look and one top bar:

| Site | Address | File |
| --- | --- | --- |
| hdslave: portfolio of everything | https://hdslave.github.io/ | `index.html` |
| DriftOS: the TORAIZ SP-16 system | https://hdslave.github.io/DriftOS/ | `DriftOS/index.html` |
| Drift Quest (DriftOS manual) | https://hdslave.github.io/DriftOS/quest/ | `DriftOS/quest/` (copied from DriftOS, don't edit here) |
| hdslaveOS: the MPC Sample system | https://hdslave.github.io/hdslaveOS/ | `hdslaveOS/index.html`, `hdslaveOS/img/` |
| Every download | https://hdslave.github.io/downloads/ | `downloads/index.html` |

Shared files: `assets/rave.css` (look), `assets/fx.js` and `assets/orbit-still.webp`
(moving pictures), `assets/site.js` (download data), `assets/bar.css` and
`assets/bar.js` (top bar, written into each page by `scripts/sitebar.py`).
`assets/site.css` styles the downloads and 404 pages.

Old addresses still work: `quest/index.html` sends `/quest/` to `/DriftOS/quest/`,
and `404.html` sends lowercase spellings such as `/driftos/` and `/hdslaveos/` to
the right site. Each site uses root-relative links under its own folder, so
`DriftOS/` can move to its own repository (for example a DriftOS organization's
`driftos.github.io`) by copying the folder and the shared `assets/`.

## What updates by itself

The **Update downloads and Quest** workflow (`.github/workflows/update-site.yml`)
runs every hour, on every push to `main`, and from the Actions tab
(**Run workflow**) when you want it now. It needs no tokens or secrets.

- `scripts/update_downloads.py` writes `data/downloads.json`: the newest
  published release of every public hdslave repository that has releases,
  plus the three transferred projects in `PimpMySP16` listed in `SHARED_REPOS`.
  Archived repositories are left out, and so are forks, except the ones in `FORKS`.
  A Mac or Windows build that is only in an older release is listed too, except
  for the projects in `NO_DESKTOP`.
  `OLD_DESCRIPTIONS` replaces a repository description that is out of date until
  it is changed on GitHub. The home and downloads pages
  read that file, so a new release appears within about an hour, or right away
  if you run the workflow.
- `scripts/sync_quest.sh` copies the pages, styles, scripts and pictures in
  `docs/quest/` from DriftOS `main` into `DriftOS/quest/`, then `scripts/sitebar.py --quest` adds the
  site's top bar and a home link to that copy (the DriftOS repo stays untouched).
- `scripts/sync_previews.sh` copies the plug-in screens in `docs/previews/sp-16/`
  and `docs/previews/mpc/` from hdslave-Synths-and-Drum-Machines into
  `assets/previews/`, which the plug-in cards on all three sites show.
- `scripts/check_links.py` then looks for pages that point at a picture or page
  that isn't there. If it finds one, the workflow keeps the last good copy of the
  Quest and previews, still updates the downloads, and ends as failed with the
  missing file's name. Run it yourself with `python3 scripts/check_links.py`.

The SP-16 screens of Foundry, MoonBass, Mystik, Nexus, Echelon and Mist in
`assets/sp16/` came from those plug-ins' own repositories (Echelon's was drawn
by its host test at 0.4.10). The workflow doesn't refresh these manual copies.
PRO1 uses the synced SP-16 tour and a still of its Voice bank for reduced motion.
Fonic uses the synced tour in `assets/previews/sp-16/fonic.webp` and a still of
the Classic panel in `assets/sp16/fonic.webp` for visitors who prefer reduced motion.

If `data/downloads.json` can't be read, the pages ask GitHub's public API
directly, and if that fails the plain Releases links stay on the page.

The moving pictures are in `assets/fx.js`, with no libraries: a
background shader and, in the hero, test particles falling through a
figure-eight three-body orbit. Both pause when the tab is hidden, the hero
pauses off screen, and both drop to fewer pixels or particles on slow devices.
With reduced motion the background draws one still frame and the hero shows
`assets/orbit-still.webp`, rendered by `scripts/make_orbit_still.py` (run it by
hand; the workflow doesn't use it).

After changing the top bar in `scripts/sitebar.py`, run `python3 scripts/sitebar.py`
to rewrite it into every page listed in its `PAGES`. Each site has its own menu there.

Change which projects come first with `PINNED` in `scripts/update_downloads.py`.
Pushing to `main` redeploys in about a minute.
