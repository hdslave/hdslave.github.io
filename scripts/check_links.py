#!/usr/bin/env python3
"""Fail when a page points at a picture, script, style or page that is not in this repository.

    python3 scripts/check_links.py

The update workflow runs this after copying Drift Quest and the plug-in previews. When a picture
was renamed or removed upstream, the workflow keeps the last good copy and fails with its name.
Only files in this repository are checked; nothing is downloaded.
"""
import sys
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import unquote, urljoin, urlsplit

ROOT = Path(__file__).resolve().parent.parent
HOST = "https://hdslave.github.io"


class Links(HTMLParser):
    def __init__(self):
        super().__init__()
        self.found = []

    def handle_starttag(self, tag, attrs):
        for name, value in attrs:
            if not value:
                continue
            if name in ("src", "href", "poster"):
                self.found.append((self.getpos()[0], value))
            elif name == "srcset":
                self.found += [(self.getpos()[0], part.split()[0]) for part in value.split(",") if part.strip()]
            elif name == "content" and value.startswith(HOST + "/"):
                self.found.append((self.getpos()[0], value))


def exists(path):
    target = ROOT / unquote(path).lstrip("/")
    return target.is_file() or (target / "index.html").is_file()


def main():
    missing, checked = [], 0
    for page in sorted(ROOT.rglob("*.html")):
        rel = page.relative_to(ROOT).as_posix()
        if rel.startswith("."):
            continue
        links = Links()
        links.feed(page.read_text(encoding="utf-8"))
        for line, value in links.found:
            url = urlsplit(urljoin(f"{HOST}/{rel}", value))
            if f"{url.scheme}://{url.netloc}" != HOST:
                continue
            checked += 1
            if not exists(url.path):
                missing.append(f"{rel}:{line}: {value}")
    for item in missing:
        print(f"missing: {item}", file=sys.stderr)
    print(f"{checked} local links checked, {len(missing)} missing")
    return 1 if missing else 0


if __name__ == "__main__":
    sys.exit(main())
