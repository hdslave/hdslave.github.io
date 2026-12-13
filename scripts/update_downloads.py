#!/usr/bin/env python3
"""Write data/downloads.json: the newest release of every public hdslave project.

Runs in GitHub Actions (see .github/workflows/update-site.yml) with the workflow's
own GITHUB_TOKEN, which can read public releases. Locally it also works without a
token, within GitHub's anonymous limit of 60 requests an hour.

Every public repository that is not a fork or archived and has at least one
published release is listed. A repository whose tags have prefixes (desktop-v1.2,
sp16-v0.4) gets one entry per prefix under "builds"; "latest" is the newest
release of the main line (plain v1.2.3 tags), or the newest overall if there is none.
"""
import json
import os
import re
import sys
import urllib.request
from datetime import datetime, timezone

OWNER = "hdslave"
SKIP_REPOS = {"hdslave.github.io"}
# Shown first, in this order; the rest follow by newest release.
PINNED = ["DriftOS", "DriftNet", "SPante", "hdslave-Synths-and-Drum-Machines"]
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

    projects = []
    for repo in repos:
        if repo["fork"] or repo["archived"] or repo["private"] or repo["name"] in SKIP_REPOS:
            continue
        try:
            releases = get(f"/repos/{OWNER}/{repo['name']}/releases?per_page=50")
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
        projects.append({
            "name": repo["name"],
            "description": clean(repo.get("description") or ""),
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
