/* Top bar behaviour: close the menu after a choice, on Escape or on a tap outside it,
   and on the home page mark the section you are reading. */
(function () {
  "use strict";
  /* gentle reveals as sections scroll in: opacity and transform only, off with reduced motion */
  var still = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;
  var groups = document.querySelectorAll("[data-reveal]");
  if (groups.length && !still && "IntersectionObserver" in window) {
    document.documentElement.classList.add("js-reveal");
    var rio = new IntersectionObserver(function (es) {
      es.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add("in"); rio.unobserve(e.target); } });
    }, { rootMargin: "0px 0px -8% 0px", threshold: 0.08 });
    groups.forEach(function (g) {
      g.querySelectorAll(g.getAttribute("data-reveal") || ":scope > *").forEach(function (el, i) {
        el.classList.add("rv"); el.style.setProperty("--rv-d", Math.min(i, 6) * 0.07 + "s"); rio.observe(el);
      });
    });
    addEventListener("beforeprint", function () { document.querySelectorAll(".rv").forEach(function (el) { el.classList.add("in"); }); });
  }
  var menu = document.querySelector(".sb-menu");
  if (menu) {
    var close = function () { if (menu.open) menu.open = false; };
    menu.addEventListener("click", function (e) { if (e.target.closest("a")) close(); });
    document.addEventListener("keydown", function (e) { if (e.key === "Escape" && menu.open) { close(); menu.querySelector("summary").focus(); } });
    document.addEventListener("click", function (e) { if (!menu.contains(e.target)) close(); });
  }
  var links = document.querySelectorAll(".sitebar a[data-sec]");
  if (!links.length || !("IntersectionObserver" in window)) return;
  var ids = [], seen = {};
  links.forEach(function (a) { var id = a.getAttribute("data-sec"); if (!seen[id] && document.getElementById(id)) { seen[id] = 1; ids.push(id); } });
  if (!ids.length) return;
  var inView = {};
  function mark() {
    var cur = null;
    for (var i = 0; i < ids.length; i++) if (inView[ids[i]]) { cur = ids[i]; break; }
    links.forEach(function (a) { if (a.getAttribute("data-sec") === cur) a.setAttribute("aria-current", "location"); else a.removeAttribute("aria-current"); });
  }
  /* a section counts as current while it crosses a band just under the bar */
  var io = new IntersectionObserver(function (es) {
    es.forEach(function (e) { inView[e.target.id] = e.isIntersecting; });
    mark();
  }, { rootMargin: "-80px 0px -55% 0px" });
  ids.forEach(function (id) { io.observe(document.getElementById(id)); });
})();
