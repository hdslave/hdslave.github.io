#!/usr/bin/env python3
"""Write the shared top bar into every page, so it stays identical everywhere.

    python3 scripts/sitebar.py            # refresh every page listed in PAGES
    python3 scripts/sitebar.py --quest    # add the bar and a home chip to DriftOS/quest/index.html

hdslave.github.io holds three sites that share one look:
  /           hdslave's portfolio (plus /downloads/ and the 404 page)
  /DriftOS/   DriftOS for the TORAIZ SP-16, with the Drift Quest at /DriftOS/quest/
  /hdslaveOS/ DriftOS-Sample for the Akai MPC Sample (the hdslaveOS repo)
Each site has its own logo and menu; every menu also links the other two sites.

The bar sits between <!-- sitebar --> and <!-- /sitebar --> in each page. The Quest is copied
from the DriftOS repo every hour (scripts/sync_quest.sh), so its bar is added after each copy;
nothing site-specific goes into the DriftOS repo itself.
"""
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
LOGO = ('<svg viewBox="-10 -10 20 20" aria-hidden="true"><path d="M0-9 1.6-1.6 9 0 1.6 1.6 0 9-1.6 1.6-9 0-1.6-1.6Z" fill="#c5ee22"/></svg>')
FONTS = ('<link rel="preconnect" href="https://fonts.googleapis.com">\n'
         '<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>\n'
         '<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Unbounded:wght@500;600;700'
         '&family=Space+Grotesk:wght@400;500&family=JetBrains+Mono&family=Silkscreen&display=swap">')
EXT = [("GitHub", "https://github.com/hdslave"), ("Discord", "https://discord.gg/vUWnj4nGCv")]

# Each site: logo text and link, its menu items, a highlighted chip for narrow screens,
# and links to the other sites at the foot of the menu.
# Menu item: (label, href, page key or None, section id or None, small note)
# A section item's href is "#id" on the site's home page and "<root>#id" on its other pages.
SITES = {
    "hub": {
        "root": "/", "logo": "hdslave", "aria": "hdslave, home",
        "items": [
            ("Home", "/", "home", None, ""),
            ("Systems", "#systems", None, "systems", "OS"),
            ("Instruments", "#instruments", None, "instruments", "CLAP"),
            ("Apps and tools", "#tools", None, "tools", "More"),
            ("Downloads", "/downloads/", "downloads", None, "Latest"),
        ],
        "chip": ("DriftOS", "/DriftOS/"),
        "sites": [("DriftOS", "/DriftOS/", "SP-16"), ("DriftOS-Sample", "/hdslaveOS/", "MPC Sample")],
    },
    "driftos": {
        "root": "/DriftOS/", "logo": "DriftOS", "aria": "DriftOS, home",
        "items": [
            ("Overview", "/DriftOS/", "home", None, ""),
            ("Drift Quest", "/DriftOS/quest/", "quest", None, "Manual"),
            ("Features", "#features", None, "features", "Stock vs"),
            ("Plug-ins", "#plugins", None, "plugins", "SP-16"),
            ("Get DriftOS", "#get", None, "get", "Setup"),
            ("DriftNet", "#driftnet", None, "driftnet", "Mac"),
        ],
        "chip": ("Drift Quest", "/DriftOS/quest/"),
        "sites": [("hdslave", "/", "Home"), ("DriftOS-Sample", "/hdslaveOS/", "MPC Sample"), ("All downloads", "/downloads/", "Latest")],
    },
    "sample": {
        "root": "/hdslaveOS/", "logo": "DriftOS-Sample", "aria": "DriftOS-Sample, home",
        "items": [
            ("Overview", "/hdslaveOS/", "home", None, ""),
            ("Features", "#features", None, "features", "Techno"),
            ("Screens", "#screens", None, "screens", "Palettes"),
            ("Plug-ins", "#plugins", None, "plugins", "Eleven"),
            ("Get it", "#get", None, "get", "SD card"),
        ],
        "chip": ("Get it", "/hdslaveOS/#get"),
        "sites": [("hdslave", "/", "Home"), ("DriftOS", "/DriftOS/", "SP-16"), ("All downloads", "/downloads/", "Latest")],
    },
}

# page file -> (site, page key)
PAGES = {
    "index.html": ("hub", "home"),
    "downloads/index.html": ("hub", "downloads"),
    "404.html": ("hub", "404"),
    "DriftOS/index.html": ("driftos", "home"),
    "hdslaveOS/index.html": ("sample", "home"),
}


def render(site_key, page, static=False):
    site = SITES[site_key]
    on_home = page == "home"

    def link(item, panel=False):
        label, href, key, sec, note = item
        if sec and not on_home:
            href = site["root"] + href
        attrs = f' href="{href}"'
        if sec:
            attrs += f' data-sec="{sec}"'
        if key and key == page:
            attrs += ' aria-current="page"'
        small = f"<small>{note}</small>" if (note and panel) else ""
        return f"<a{attrs}>{label}{small}</a>"

    # the logo already goes home, so the wide bar skips the Home/Overview item
    nav = "".join(link(i) for i in site["items"] if i[2] != "home")
    panel = "".join(link(i, True) for i in site["items"])
    others = "".join(f'<a href="{u}">{n}<small>{s}</small></a>' for n, u, s in site["sites"])
    ext_panel = "".join(f'<a href="{u}">{n}<small>↗</small></a>' for n, u in EXT)
    chip_label, chip_href = site["chip"]
    chip_cur = ' aria-current="page"' if (site_key == "driftos" and page == "quest") else ""
    # the hub's bar names the two OS sites; each OS site's bar leads back to hdslave
    if site_key == "hub":
        cross = "".join(f'<a class="sb-site" href="{u}">{n}</a>' for n, u, _ in site["sites"])
        cross += "".join(f'<a href="{u}">{n} <span aria-hidden="true">↗</span></a>' for n, u in EXT)
    else:
        cross = '<a class="sb-site sb-back" href="/"><span aria-hidden="true">←</span> hdslave</a>'
    cls = "sitebar static" if static else "sitebar"
    by = '<small class="sb-by">by hdslave</small>' if site_key != "hub" else ""
    return (
        f'<!-- sitebar -->\n<header class="{cls}" data-site="{site_key}"><div class="sb-wrap">\n'
        f'  <a class="sb-logo" href="{site["root"]}" aria-label="{site["aria"]}">{LOGO}<span>{site["logo"]}</span>{by}</a>\n'
        f'  <nav class="sb-nav" aria-label="{site["logo"]}">{nav}</nav>\n'
        f'  <div class="sb-ext">{cross}</div>\n'
        f'  <a class="sb-quest" href="{chip_href}"{chip_cur}>{chip_label}</a>\n'
        f'  <details class="sb-menu"><summary><span class="sb-burger" aria-hidden="true"></span>Menu</summary>'
        f'<nav class="sb-panel" aria-label="{site["logo"]} menu">{panel}<hr>{others}<hr>{ext_panel}</nav></details>\n'
        f'</div></header>\n<!-- /sitebar -->'
    )


BLOCK = re.compile(r"<!-- sitebar -->.*?<!-- /sitebar -->", re.S)


def refresh(path, site, page):
    html = path.read_text()
    if not BLOCK.search(html):
        raise SystemExit(f"{path}: no <!-- sitebar --> block")
    path.write_text(BLOCK.sub(lambda _: render(site, page), html, count=1))


def quest(path):
    html = path.read_text()
    if "<!-- sitebar -->" in html:
        return
    head = FONTS + '\n<link rel="stylesheet" href="/assets/bar.css?v=3s">\n'
    if "</head>" not in html or "<body>" not in html:
        print("quest: page layout changed; top bar not added", file=sys.stderr)
        return
    html = html.replace("</head>", head + "</head>", 1)
    # the Quest has its own sticky chapter bar, so the site bar sits above it and scrolls away,
    # and a chip back to the DriftOS site goes into the Quest's bar so it stays one tap away
    bar = "\n" + render("driftos", "quest", static=True)
    html, n = re.subn(r'(<a class="skip"[^>]*>.*?</a>)', lambda m: m.group(1) + bar, html, count=1, flags=re.S)
    if not n:  # keep the skip link first when there is one
        html = re.sub(r"(<body[^>]*>)", lambda m: m.group(1) + bar, html, count=1)
    chip = '<a class="sb-home-chip" href="/DriftOS/" aria-label="DriftOS site"><span aria-hidden="true">←</span>DriftOS</a>'
    html, n = re.subn(r'(<header class="bar">\s*<div class="wrap">)', lambda m: m.group(1) + "\n    " + chip, html, count=1)
    if not n:
        print("quest: chapter bar not found; home chip not added", file=sys.stderr)
    html = html.replace("</body>", '<script src="/assets/bar.js?v=3s" defer></script>\n</body>', 1)
    path.write_text(html)


if __name__ == "__main__":
    if "--quest" in sys.argv:
        quest(ROOT / "DriftOS" / "quest" / "index.html")
    else:
        for rel, (site, page) in PAGES.items():
            refresh(ROOT / rel, site, page)
