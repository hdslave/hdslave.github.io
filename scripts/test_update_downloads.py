"""Check the download index without a network connection."""
import json
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch

import update_downloads as downloads


class DownloadIndexTest(unittest.TestCase):
    def test_transferred_repositories(self):
        def repo(full_name):
            return dict(name=full_name.split("/")[1], full_name=full_name,
                        html_url=f"https://github.com/{full_name}",
                        private=False, archived=False, fork=False)

        def api(path):
            if path.startswith("/users/hdslave/repos?"):
                return [repo("hdslave/DriftOS")]
            if "/releases?" not in path:
                return repo(path.removeprefix("/repos/"))
            full_name = path.split("/releases?")[0].removeprefix("/repos/")
            if full_name == "PimpMySP16/sp16-projects":
                return []
            return [dict(tag_name="v1", published_at="2026-12-31T00:00:00Z",
                         html_url=f"https://github.com/{full_name}/releases/tag/v1")]

        with tempfile.TemporaryDirectory() as folder:
            out = Path(folder) / "downloads.json"
            with patch.object(downloads, "get", api), patch.object(downloads, "OUT", out):
                downloads.main()
            projects = json.loads(out.read_text())["projects"]

        self.assertEqual(len(projects), 3)
        self.assertEqual({p["repo_url"] for p in projects}, {
            "https://github.com/hdslave/DriftOS",
            "https://github.com/PimpMySP16/sp16-bootloader",
            "https://github.com/PimpMySP16/sp16plugins",
        })
        for project in projects:
            self.assertEqual(project["latest"]["url"], project["repo_url"] + "/releases/tag/v1")


if __name__ == "__main__":
    unittest.main()
