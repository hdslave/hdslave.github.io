// Download lists for hdslave.github.io.
// Reads data/downloads.json, which a GitHub Action refreshes every hour from each
// project's GitHub releases. If that file can't be read, it asks the public GitHub
// API directly, and if that fails too the plain Releases links in the page stay.
(function () {
  "use strict";
  var OWNER = "hdslave";
  var FALLBACK_REPOS = ["DriftOS", "DriftNet", "SPante", "hdslave-Synths-and-Drum-Machines"];
  var EXTRA = /sha256|checksum|\.sig$|\.asc$|source|src\.(zip|tar)/i;

  function el(tag, attrs, kids) {
    var n = document.createElement(tag);
    if (attrs) for (var k in attrs) {
      if (k === "text") n.textContent = attrs[k];
      else if (k === "cls") n.className = attrs[k];
      else n.setAttribute(k, attrs[k]);
    }
    (kids || []).forEach(function (c) { if (c) n.appendChild(typeof c === "string" ? document.createTextNode(c) : c); });
    return n;
  }
  function size(b) {
    if (!b && b !== 0) return "";
    var u = ["B", "KB", "MB", "GB"], i = 0;
    while (b >= 1024 && i < u.length - 1) { b /= 1024; i++; }
    return (i ? b.toFixed(b < 10 ? 1 : 0) : b) + " " + u[i];
  }
  function date(iso) {
    if (!iso) return "";
    return new Date(iso).toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });
  }
  function slug(name) { return name.toLowerCase().replace(/[^a-z0-9]+/g, "-"); }
  // Names shown on the site where they differ from the GitHub repo or release name.
  // The repos keep their names, so links and anchors still use the original.
  // hdslaveOS-SP16 is DriftOS's older name and stays as it is.
  function show(text) { return (text || "").replace(/\bhdslaveOS\b(?!-SP16)/g, "DriftOS-Sample"); }
  function platform(name) {
    if (/stick.*\.zip$/i.test(name)) return "USB stick ZIP";
    if (/mac|darwin|\.dmg$|\.pkg$/i.test(name)) return "Mac";
    if (/windows|win64|win-x64|\.exe$|\.msi$/i.test(name)) return "Windows";
    if (/linux|appimage|\.deb$/i.test(name)) return "Linux";
    return "";
  }

  function slimRelease(r) {
    return {
      name: r.name || r.tag_name, tag: r.tag_name, published_at: r.published_at,
      prerelease: r.prerelease, url: r.html_url,
      assets: (r.assets || []).map(function (a) {
        return { name: a.name, size: a.size, url: a.browser_download_url, downloads: a.download_count };
      })
    };
  }
  function live() {
    return Promise.all(FALLBACK_REPOS.map(function (repo) {
      return fetch("https://api.github.com/repos/" + OWNER + "/" + repo + "/releases?per_page=10")
        .then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
        .then(function (rels) {
          rels = rels.filter(function (r) { return !r.draft && r.published_at && !/^plugin-license/.test(r.tag_name); });
          if (!rels.length) return null;
          return {
            name: repo, description: "", repo_url: "https://github.com/" + OWNER + "/" + repo,
            releases_url: "https://github.com/" + OWNER + "/" + repo + "/releases",
            release_count: rels.length, latest: slimRelease(rels[0]), builds: []
          };
        })
        .catch(function () { return null; });
    })).then(function (list) {
      list = list.filter(Boolean);
      if (!list.length) throw new Error("no data");
      return { projects: list, updated_at: null, live: true };
    });
  }
  function load() {
    return fetch("/data/downloads.json", { cache: "no-cache" })
      .then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
      .then(function (d) { if (!d.projects || !d.projects.length) throw new Error("empty"); return d; })
      .catch(live);
  }

  function assetLink(a) {
    var p = platform(a.name);
    return el("li", null, [el("a", { href: a.url }, [
      (p ? p + " · " : "") + a.name,
      el("span", { text: size(a.size) })
    ])]);
  }
  function releaseBlock(rel) {
    var frag = document.createDocumentFragment();
    var line = el("p", { cls: "release-line" }, [
      el("a", { href: rel.url, text: show(rel.name) }), " · " + date(rel.published_at)
    ]);
    if (rel.prerelease) { line.appendChild(document.createTextNode(" ")); line.appendChild(el("span", { cls: "badge pre", text: "pre-release" })); }
    frag.appendChild(line);
    var main = rel.assets.filter(function (a) { return !EXTRA.test(a.name); });
    var extra = rel.assets.filter(function (a) { return EXTRA.test(a.name); });
    if (!rel.assets.length) {
      frag.appendChild(el("p", { cls: "notice" }, ["No files attached. ", el("a", { href: rel.url, text: "Open the release" }), "."]));
    } else {
      // Platform installers first, then the rest in release order.
      main.sort(function (a, b) { return (platform(b.name) ? 1 : 0) - (platform(a.name) ? 1 : 0); });
      frag.appendChild(el("ul", { cls: "assets" }, (main.length ? main : extra).map(assetLink)));
      if (main.length && extra.length) {
        frag.appendChild(el("details", null, [
          el("summary", { text: "Checksums and source files (" + extra.length + ")" }),
          el("ul", { cls: "assets", style: "margin-top:.5rem" }, extra.map(assetLink))
        ]));
      }
    }
    return frag;
  }

  function renderDownloads(root, data) {
    root.textContent = "";
    root.appendChild(el("nav", { cls: "toc", "aria-label": "Projects" }, data.projects.map(function (p) {
      return el("a", { href: "#" + slug(p.name), text: show(p.name) });
    })));
    data.projects.forEach(function (p) {
      var card = el("section", { cls: "card project", id: slug(p.name) }, [
        el("div", { cls: "project-head" }, [
          el("h3", null, [el("a", { href: p.repo_url, text: show(p.name) })]),
          el("span", { cls: "badge ver", text: p.latest.tag })
        ]),
        p.description ? el("p", { text: show(p.description) }) : null
      ]);
      card.appendChild(releaseBlock(p.latest));
      if (p.builds && p.builds.length) {
        var d = el("details", null, [el("summary", { text: "Other builds (" + p.builds.length + ")" })]);
        p.builds.forEach(function (b) {
          var wrap = el("div", { cls: "build" }, [el("h4", { text: b.family ? b.family + " builds" : "Main builds" })]);
          wrap.appendChild(releaseBlock(b));
          d.appendChild(wrap);
        });
        card.appendChild(d);
      }
      card.appendChild(el("p", { cls: "more" }, [el("a", { href: p.releases_url, text: "All " + p.release_count + " releases on GitHub" })]));
      root.appendChild(card);
    });
    stamp(data);
  }

  function renderTiles(root, data) {
    root.textContent = "";
    data.projects.forEach(function (p) {
      root.appendChild(el("a", { cls: "card tile", href: "/downloads/#" + slug(p.name) }, [
        el("h3", { text: show(p.name) }),
        p.description ? el("p", { text: show(p.description) }) : null,
        el("div", { cls: "meta" }, [
          el("span", { cls: "badge ver", text: p.latest.tag }), " ",
          el("span", { cls: "badge", text: date(p.latest.published_at) })
        ])
      ]));
    });
  }

  function renderDriftOS(root, data) {
    var p = data.projects.filter(function (x) { return x.name === "DriftOS"; })[0];
    if (!p) return;
    var rel = p.latest, picks = [];
    [["Mac", /^DriftOS-Setup-macOS/i], ["Windows", /^DriftOS-Setup-Windows/i], ["Linux", /^DriftOS-Setup-Linux/i], ["USB stick ZIP", /-stick\.zip$/i]]
      .forEach(function (want) {
        var a = rel.assets.filter(function (x) { return want[1].test(x.name); })[0];
        if (a) picks.push(el("a", { cls: "btn" + (picks.length ? "" : " primary"), href: a.url }, [
          want[0] === "USB stick ZIP" ? "Stick ZIP " : "Setup for " + want[0] + " ", el("small", { text: size(a.size) })
        ]));
      });
    root.textContent = "";
    root.appendChild(el("p", { cls: "release-line" }, [
      "Latest: ", el("a", { href: rel.url, text: show(rel.name) }), " · " + date(rel.published_at),
      rel.prerelease ? " (pre-release)" : ""
    ]));
    if (picks.length) root.appendChild(el("div", { cls: "btns" }, picks));
  }

  function stamp(data) {
    var s = document.getElementById("data-status");
    if (!s) return;
    s.textContent = data.live
      ? "Read live from GitHub just now."
      : "This list is checked against GitHub every hour" + (data.updated_at ? " and last changed " + new Date(data.updated_at).toLocaleString() : "") + ".";
  }

  // Landing page: version tags on [data-latest="Repo"], and download buttons
  // a[data-asset="Repo"][data-match="regex"] pointed at the newest matching file.
  function renderLive(data) {
    var by = {};
    data.projects.forEach(function (p) { by[p.name] = p; });
    Array.prototype.forEach.call(document.querySelectorAll("[data-latest]"), function (n) {
      var p = by[n.getAttribute("data-latest")];
      if (p && p.latest) n.textContent = p.latest.tag;
    });
    Array.prototype.forEach.call(document.querySelectorAll("[data-release]"), function (n) {
      var p = by[n.getAttribute("data-release")];
      if (!p || !p.latest) return;
      var rel = p.latest;
      n.textContent = "";
      n.appendChild(document.createTextNode("Latest: "));
      n.appendChild(el("a", { href: rel.url, text: show(rel.name) }));
      n.appendChild(document.createTextNode(" · " + date(rel.published_at) + (rel.prerelease ? " (pre-release)" : "")));
    });
    Array.prototype.forEach.call(document.querySelectorAll("a[data-asset][data-match]"), function (a) {
      var p = by[a.getAttribute("data-asset")], re;
      try { re = new RegExp(a.getAttribute("data-match"), "i"); } catch (e) { return; }
      if (!p || !p.latest) return;
      var hit = p.latest.assets.filter(function (x) { return re.test(x.name); })[0];
      if (hit) { a.href = hit.url; a.title = hit.name + " (" + size(hit.size) + ")"; }
    });
  }

  var targets = {
    downloads: document.getElementById("downloads"),
    tiles: document.getElementById("project-tiles"),
    driftos: document.getElementById("driftos-latest"),
    live: document.querySelector("[data-latest], [data-release], a[data-asset]")
  };
  if (!targets.downloads && !targets.tiles && !targets.driftos && !targets.live) return;
  load().then(function (data) {
    if (targets.downloads) renderDownloads(targets.downloads, data);
    if (targets.tiles) renderTiles(targets.tiles, data);
    if (targets.driftos) renderDriftOS(targets.driftos, data);
    if (targets.live) renderLive(data);
  }).catch(function () {
    var s = document.getElementById("data-status");
    if (s) s.textContent = "Couldn't reach GitHub just now. The Releases links above still work.";
  });
})();
