#!/usr/bin/env python3
"""Write data/downloads.json: latest releases for hdslave and the shared SP-16 projects.

Runs in GitHub Actions (see .github/workflows/update-site.yml) with the workflow's
own GITHUB_TOKEN, which can read public releases. Locally it also works without a
token, within GitHub's anonymous limit of 60 requests an hour.

List public hdslave repositories and the projects shared with PimpMySP16.
Skip archived repositories and projects without published releases.
Forks are left out, except the ones in FORKS. A repository whose tags have prefixes (desktop-v1.2,
sp16-v0.4) gets one entry per prefix under "builds"; "latest" is the newest
release of the main line (plain v1.2.3 tags), or the newest overall if there is none.
When none of those has a Mac or Windows file but an older release does, the newest of
those older releases is added as the "Mac and Windows" build, except for NO_DESKTOP.
"""
import json
import os
import re
import sys
import urllib.request
from datetime import datetime, timezone

OWNER = "hdslave"
SHARED_REPOS = ("sp16-bootloader", "sp16plugins", "sp16-projects")
SKIP_REPOS = {"hdslave.github.io"}
# Shown first, in this order; the rest follow by newest release.
PINNED = ["DriftOS", "DriftNet", "hdslave-Synths-and-Drum-Machines"]
# Forks to list like hdslave's own projects.
FORKS = {"Fonic", "PRO8-SP16"}
# Repository descriptions that are out of date, as (start of the old text, text to show).
# Once the description on GitHub changes, that one is shown again.
OLD_DESCRIPTIONS = {
    "Fonic": ("Minitonic Fork",
              "Monophonic drum synth for DriftOS on SP-16 with 462 presets and two panel skins. "
              "A fork of Nicolas Kaniak's Minitonic."),
    "Zilla": ("Syllable",
              "Playable vocal processor and vocoder for DriftOS on SP-16, with a Mac build for Apple silicon."),
    "hdslave-Synths-and-Drum-Machines": (
        "Ten instruments and one stereo effect",
        "Fourteen instruments and four effects in one place, with downloads for the SP-16, MPC Sample, "
        "macOS and Windows, control guides and interface galleries."),
}
# DriftOS dropped its desktop installers, so an old release that still has them is not listed.
NO_DESKTOP = {"DriftOS"}
# Tag prefixes that are not user downloads.
SKIP_FAMILIES = {"plugin-license"}
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "data", "downloads.json")

TOKEN = os.environ.get("GITHUB_TOKEN", "")


def get(path):
    req = urllib.request.Request("https://api.github.com" + path)
    req.add_header("Accept", "application/vnd.github+json")
    req.add_header("X-GitHub-Api-Version", "2022-11-28")
    req.add_header("User-Agent", "hdslave.github.io-downloads")
    if TOKEN:
        req.add_header("Authorization", "Bearer " + TOKEN)
    with urllib.request.urlopen(req, timeout=30) as resp:
        return json.load(resp)


def family(tag):
    """'desktop-v0.3.16' -> 'desktop', 'v0.6.9' -> '', 'sp16-v0.4.4-sp16.29' -> 'sp16'."""
    m = re.match(r"^(.*?)(?:^|-)v?\d", tag)
    prefix = (m.group(1) if m else tag).strip("-_ ")
    return "" if prefix.lower() == "v" else prefix


def clean(desc):
    """Drop the shared ' | hdslave Discord (...): https://...' tail from repo descriptions."""
    parts = [p for p in desc.split(" | ") if "discord" not in p.lower()]
    return " | ".join(parts).strip()


def describe(name, desc):
    """The repository's description, or the text in OLD_DESCRIPTIONS while it is out of date."""
    desc = clean(desc)
    old, new = OLD_DESCRIPTIONS.get(name, (None, None))
    return new if old and desc.startswith(old) else desc


def desktop(rel):
    """True when the release has a Mac or Windows file ("Machine" is not a Mac)."""
    return any(re.search(r"macos|\bmac\b|darwin|\.dmg$|\.pkg$|windows|\.exe$|\.msi$", a["name"], re.I)
               for a in rel.get("assets", []))


def slim(rel):
    return {
        "name": rel.get("name") or rel["tag_name"],
        "tag": rel["tag_name"],
        "published_at": rel.get("published_at"),
        "prerelease": rel.get("prerelease", False),
        "url": rel["html_url"],
        "assets": [
            {
                "name": a["name"],
                "size": a["size"],
                "url": a["browser_download_url"],
                "downloads": a.get("download_count", 0),
            }
            for a in rel.get("assets", [])
        ],
    }


def main():
    repos, page = [], 1
    while True:
        batch = get(f"/users/{OWNER}/repos?type=owner&per_page=100&page={page}")
        repos += batch
        if len(batch) < 100:
            break
        page += 1

    # Query the transferred projects directly so future org projects stay separate.
    repos = [repo for repo in repos if repo["name"] not in SHARED_REPOS]
    repos.extend(get(f"/repos/PimpMySP16/{name}") for name in SHARED_REPOS)

    projects = []
    for repo in repos:
        if (repo["fork"] and repo["name"] not in FORKS) or repo["archived"] or repo["private"] or repo["name"] in SKIP_REPOS:
            continue
        try:
            releases = get(f"/repos/{repo['full_name']}/releases?per_page=50")
        except Exception as exc:  # one bad repo must not stop the rest
            print(f"skip {repo['name']}: {exc}", file=sys.stderr)
            continue
        releases = [r for r in releases if not r.get("draft") and r.get("published_at")]
        releases = [r for r in releases if family(r["tag_name"]) not in SKIP_FAMILIES]
        if not releases:
            continue
        releases.sort(key=lambda r: r["published_at"], reverse=True)
        newest = {}
        for r in releases:
            newest.setdefault(family(r["tag_name"]), r)
        # The main line (tags like v1.2.3) leads; prefixed lines become "builds".
        latest = newest.get("", releases[0])
        builds = [
            dict(slim(r), family=fam)
            for fam, r in newest.items()
            if r is not latest
        ]
        older = next((r for r in releases if desktop(r)), None)
        if older and repo["name"] not in NO_DESKTOP and not any(desktop(r) for r in newest.values()) and latest is not older:
            builds.append(dict(slim(older), family="Mac and Windows"))
        projects.append({
            "name": repo["name"],
            "description": describe(repo["name"], repo.get("description") or ""),
            "repo_url": repo["html_url"],
            "releases_url": repo["html_url"] + "/releases",
            "release_count": len(releases),
            "latest": dict(slim(latest), family=family(latest["tag_name"])),
            "builds": builds,
        })

    pinned = sorted((p for p in projects if p["name"] in PINNED), key=lambda p: PINNED.index(p["name"]))
    rest = sorted((p for p in projects if p["name"] not in PINNED),
                  key=lambda p: p["latest"]["published_at"], reverse=True)
    projects = pinned + rest
    data = {
        "owner": OWNER,
        "updated_at": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "projects": projects,
    }
    # Keep the file unchanged when only the timestamp would move, so the
    # workflow commits only when a release actually changed.
    try:
        with open(OUT) as fh:
            old = json.load(fh)
        if old.get("projects") == projects:
            print("no release changes")
            return
    except (OSError, ValueError):
        pass
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    with open(OUT, "w") as fh:
        json.dump(data, fh, indent=1)
        fh.write("\n")
    print(f"wrote {len(projects)} projects")


if __name__ == "__main__":
    main()
