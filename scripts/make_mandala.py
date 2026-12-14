#!/usr/bin/env python3
"""Draw the landing page's mandala linework.

Writes assets/mandala.svg (the faint background layer) and prints the hero mandala's
inner SVG markup, which is pasted into index.html. Run once; nothing in the workflow uses it.
"""
import math, pathlib

def f(x):
    return f"{x:.2f}".rstrip("0").rstrip(".")

def polar(r, deg):
    a = math.radians(deg - 90)
    return r * math.cos(a), r * math.sin(a)

def petal(r0, r1, w, deg, cls):
    # vesica petal from r0 to r1, width w, pointing at angle deg
    mid = (r0 + r1) / 2
    return (f'<path class="{cls}" transform="rotate({f(deg)})" '
            f'd="M0 {f(-r0)} Q{f(w)} {f(-mid)} 0 {f(-r1)} Q{f(-w)} {f(-mid)} 0 {f(-r0)}Z"/>')

def polygon(r, n, rot, cls):
    pts = " ".join(f"{f(x)},{f(y)}" for x, y in (polar(r, rot + i * 360 / n) for i in range(n)))
    return f'<polygon class="{cls}" points="{pts}"/>'

def circle(r, cls, cx=0, cy=0, extra=""):
    return f'<circle class="{cls}" cx="{f(cx)}" cy="{f(cy)}" r="{f(r)}"{extra}/>'

def line(r0, r1, deg, cls):
    x0, y0 = polar(r0, deg); x1, y1 = polar(r1, deg)
    return f'<line class="{cls}" x1="{f(x0)}" y1="{f(y0)}" x2="{f(x1)}" y2="{f(y1)}"/>'

def hero():
    out = []
    # outer ring: double circle, 72 ticks, 24 spokes
    a = [circle(192, "d"), circle(184, "i")]
    a += [line(184, 192 if i % 3 else 196, i * 5, "d") for i in range(72)]
    a += [line(64, 178, i * 15, "d") for i in range(24)]
    out.append('<g class="m-a">' + "".join(a) + "</g>")
    # petals, two layers
    b = [petal(44, 172, 30, i * 30, "i") for i in range(12)]
    b += [petal(78, 136, 15, i * 30 + 15, "d") for i in range(12)]
    out.append('<g class="m-b">' + "".join(b) + "</g>")
    # two hexagrams and rings
    c = [circle(152, "d"), circle(118, "acid", extra=' stroke-dasharray="2 6"'), circle(76, "d")]
    c += [polygon(152, 3, 0, "i"), polygon(152, 3, 60, "i"), polygon(152, 3, 30, "d"), polygon(152, 3, 90, "d")]
    c += [polygon(76, 6, 0, "d"), polygon(76, 6, 30, "i")]
    out.append('<g class="m-c">' + "".join(c) + "</g>")
    # seed of life
    d = [circle(26, "d")] + [circle(26, "d", *polar(26, i * 60)) for i in range(6)]
    out.append('<g class="m-d">' + "".join(d) + "</g>")
    # wireframe globe core
    e = [circle(30, "i"), '<ellipse class="d" rx="30" ry="10"/>', '<ellipse class="d" rx="30" ry="20" />']
    e.append('<g class="lon">' + '<ellipse class="i" rx="10" ry="30"/><ellipse class="d" rx="20" ry="30"/>' + "</g>")
    e.append(circle(3, "dot"))
    out.append('<g class="m-e">' + "".join(e) + "</g>")
    return "\n".join(out)

def background():
    s = []
    s += [circle(r, "b") for r in (500, 486, 420, 360, 300, 240, 180, 120)]
    s += [line(120, 486, i * 5, "b") for i in range(72)]
    s += [petal(120, 480, 48, i * 10, "b") for i in range(36)]
    s += [petal(180, 360, 22, i * 10 + 5, "b") for i in range(36)]
    for k in range(3):
        s += [polygon(420, 3, k * 40, "b"), polygon(420, 3, k * 40 + 60, "b")]
    s += [polygon(300, 12, 0, "b"), polygon(240, 12, 15, "b")]
    # flower of life inside r=120
    s.append(circle(40, "b"))
    for ring in (1, 2):
        for i in range(6 * ring):
            s.append(circle(40, "b", *polar(40 * ring, i * 360 / (6 * ring))))
    svg = ('<svg xmlns="http://www.w3.org/2000/svg" viewBox="-510 -510 1020 1020">'
           '<style>.b{fill:none;stroke:#e8e8e3;stroke-width:.6}</style>' + "".join(s) + "</svg>\n")
    return svg

if __name__ == "__main__":
    root = pathlib.Path(__file__).resolve().parent.parent
    (root / "assets" / "mandala.svg").write_text(background())
    print(hero())
