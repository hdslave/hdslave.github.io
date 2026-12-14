#!/usr/bin/env python3
"""Write the shared top bar into every page, so it stays identical everywhere.

    python3 scripts/sitebar.py            # refresh index.html, downloads/index.html, 404.html
    python3 scripts/sitebar.py --quest    # add the bar and a home chip to quest/index.html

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

# (label, href on the home page, href elsewhere, page key, section id, small note in the menu)
ITEMS = [
    ("Home", "/", "/", "home", None, ""),
    ("Drift Quest", "/quest/", "/quest/", "quest", None, "Manual"),
    ("DriftOS", "#driftos", "/#driftos", None, "driftos", "SP-16"),
    ("DriftNet", "#driftnet", "/#driftnet", None, "driftnet", "Mac"),
    ("Plug-ins", "#plugins", "/#plugins", None, "plugins", "CLAP"),
    ("Downloads", "/downloads/", "/downloads/", "downloads", None, "Latest"),
]
EXT = [("GitHub", "https://github.com/hdslave"), ("Discord", "https://discord.gg/vUWnj4nGCv")]


def render(page, static=False):
    def link(item, cls=""):
        label, home_href, other_href, key, sec, note = item
        href = home_href if page == "home" else other_href
        attrs = f' href="{href}"'
        if sec:
            attrs += f' data-sec="{sec}"'
        if key and key == page:
            attrs += ' aria-current="page"'
        small = f"<small>{note}</small>" if (note and cls == "panel") else ""
        return f"<a{attrs}>{label}{small}</a>"

    nav = "".join(link(i) for i in ITEMS)
    panel = "".join(link(i, "panel") for i in ITEMS)
    ext = "".join(f'<a href="{u}">{n} <span aria-hidden="true">↗</span></a>' for n, u in EXT)
    ext_panel = "".join(f'<a href="{u}">{n}<small>↗</small></a>' for n, u in EXT)
    quest_cur = ' aria-current="page"' if page == "quest" else ""
    cls = "sitebar static" if static else "sitebar"
    return (
        f'<!-- sitebar -->\n<header class="{cls}"><div class="sb-wrap">\n'
        f'  <a class="sb-logo" href="/" aria-label="hdslave, home">{LOGO}hdslave</a>\n'
        f'  <nav class="sb-nav" aria-label="Site">{nav}</nav>\n'
        f'  <div class="sb-ext">{ext}</div>\n'
        f'  <a class="sb-quest" href="/quest/"{quest_cur}>Drift Quest</a>\n'
        f'  <details class="sb-menu"><summary><span class="sb-burger" aria-hidden="true"></span>Menu</summary>'
        f'<nav class="sb-panel" aria-label="Site menu">{panel}<hr>{ext_panel}</nav></details>\n'
        f'</div></header>\n<!-- /sitebar -->'
    )


BLOCK = re.compile(r"<!-- sitebar -->.*?<!-- /sitebar -->", re.S)


def refresh(path, page):
    html = path.read_text()
    if not BLOCK.search(html):
        raise SystemExit(f"{path}: no <!-- sitebar --> block")
    path.write_text(BLOCK.sub(lambda _: render(page), html, count=1))


def quest(path):
    html = path.read_text()
    if "<!-- sitebar -->" in html:
        return
    head = FONTS + '\n<link rel="stylesheet" href="/assets/bar.css">\n'
    if "</head>" not in html or "<body>" not in html:
        print("quest: page layout changed; top bar not added", file=sys.stderr)
        return
    html = html.replace("</head>", head + "</head>", 1)
    # the Quest has its own sticky chapter bar, so the site bar sits above it and scrolls away,
    # and a home chip goes into the Quest's bar so home stays one tap away
    bar = "\n" + render("quest", static=True)
    html, n = re.subn(r'(<a class="skip"[^>]*>.*?</a>)', lambda m: m.group(1) + bar, html, count=1, flags=re.S)
    if not n:  # keep the skip link first when there is one
        html = re.sub(r"(<body[^>]*>)", lambda m: m.group(1) + bar, html, count=1)
    chip = '<a class="sb-home-chip" href="/" aria-label="hdslave home page"><span aria-hidden="true">←</span>hdslave</a>'
    html, n = re.subn(r'(<header class="bar">\s*<div class="wrap">)', lambda m: m.group(1) + "\n    " + chip, html, count=1)
    if not n:
        print("quest: chapter bar not found; home chip not added", file=sys.stderr)
    html = html.replace("</body>", '<script src="/assets/bar.js" defer></script>\n</body>', 1)
    path.write_text(html)


if __name__ == "__main__":
    if "--quest" in sys.argv:
        quest(ROOT / "quest" / "index.html")
    else:
        refresh(ROOT / "index.html", "home")
        refresh(ROOT / "downloads" / "index.html", "downloads")
        refresh(ROOT / "404.html", "404")
