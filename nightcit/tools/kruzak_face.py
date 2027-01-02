"""«Крузак»: вместо тюнингового обвеса авторской модели — обычный заводской бампер и хром под окнами. Зовёт build_open.py."""
import math

from mathutils import Vector

import build_cars as cars
from build_cars import curve
from kit3d import PARTS, lathe, rbox

ALL = 'paint plastic gloss chrome satin under headlight lens cabin red_glass indicator_l indicator_r'
CUT = [(ALL, ((-1.2, -3.2, 0.0), (1.2, -2.05, 0.775)), None)]
RING = [(0, -2.312), (0.2, -2.306), (0.4, -2.288), (0.5, -2.267), (0.6, -2.213), (0.7, -2.162), (0.8, -2.112), (0.87, -2.066), (0.915, -2.005), (0.94, -1.925)]
WAY = [0]
for a, b in zip(RING, RING[1:]):
    WAY.append(WAY[-1] + math.hypot(b[0] - a[0], b[1] - a[1]))
END = WAY[-1]


def front(u, z):
    """Развёртка бампера: u — длина вдоль него от середины, верхний край совпадает с кузовом."""
    s, a = (1 if u >= 0 else -1), min(abs(u), END)
    x, y = curve(list(zip(WAY, [p[0] for p in RING])), a), curve(list(zip(WAY, [p[1] for p in RING])), a)
    k = min(1, (END - a) / 0.14)
    return Vector((s * x, y + k * curve([(0.36, 0.05), (0.43, -0.012), (0.55, -0.034), (0.68, -0.032), (0.735, -0.018), (0.775, 0.0)], z), z))


def both(poly):
    return poly + [(-x, z) for x, z in poly[::-1] if x > 1e-6]


def restyle(tree):
    from build_gelik import band, dense, grow, sheet, soft
    away = lambda c: Vector((c.x * 0.9, -1, 0))
    back = lambda d: (lambda u, z: front(u, z) + Vector((0, d, 0)))
    centre = lambda z, x=0: (lambda c: Vector((x, c.y, z)) - Vector(c))
    slot = soft(both([(0, 0.7), (0.56, 0.7), (0.6, 0.685), (0.5, 0.545), (0, 0.545)]), 0.02, 3)
    fogs = [soft([(s * a, b) for a, b in ((0.7, 0.7), (0.965, 0.7), (0.965, 0.575), (0.63, 0.575))], 0.02, 3) for s in (1, -1)]
    sheet('paint', both([(0, 0.776), (END, 0.776), (END, 0.4), (0.9, 0.365), (0, 0.365)]), front, away, [slot, *fogs], 0.05)
    for ring, x, material in ((slot, 0, 'under'), (fogs[0], 0.8, 'gloss'), (fogs[1], -0.8, 'gloss')):
        ring = dense(ring, 0.05)
        band('gloss', [front(*p) for p in ring], [back(0.045)(*p) for p in ring], centre(0.63, x))
        sheet(material, ring, back(0.045), away, step=0.08)
    for z in (0.575, 0.612, 0.65, 0.685):  # планки нижней решётки
        w = curve([(0.545, 0.49), (0.685, 0.59)], z)
        row = [(i / 14 * w, z) for i in range(-14, 15)]
        band('gloss', [back(0.012)(*p) for p in row], [back(0.018)(u, v - 0.016) for u, v in row], (0, -1, 0), False)
    for s in (1, -1):
        sheet('chrome', [(s * a, b) for a, b in ((0.655, 0.6), (0.955, 0.6), (0.955, 0.69), (0.94, 0.69), (0.94, 0.615), (0.665, 0.615))], back(-0.002), away, step=0.05)
        p = back(0.012)(s * 0.845, 0.655)
        rot = (math.pi / 2, 0, s * 0.45)
        lathe('satin', [(0.042, 0.012), (0.042, -0.004), (0.036, -0.006)], p, 20, rot=rot)
        lathe('headlight', [(0.036, 0.008), (0.03, 0.016), (0.0, 0.02)], p, 20, rot=rot)
        sheet('gloss', soft([(s * a, b) for a, b in ((0.72, 0.752), (0.78, 0.752), (0.78, 0.73), (0.72, 0.73))], 0.006, 2), back(-0.002), away, step=0.05)  # омыватель фар
    sheet('satin', soft(both([(0, 0.47), (0.44, 0.47), (0.54, 0.385), (0, 0.38)]), 0.015, 3), back(-0.006), away, step=0.07)
    row = [front(i / 14 * END, 0.367) for i in range(-14, 15)]
    band('plastic', row, [Vector((p.x * 0.93, max(-1.9, p.y + 0.3), 0.385)) for p in row], (0, 0, -1), False)
    belt_line(tree)


def belt_line(tree):
    """Хром под окнами: ложится на настоящий борт."""
    from build_gelik import band
    belt = [(-0.76, 1.224), (-0.4, 1.232), (0.2, 1.243), (0.6, 1.262), (1.0, 1.284), (1.45, 1.306), (1.86, 1.328)]
    for s in (1, -1):
        rows = [[], []]
        for i in range(41):
            y = -0.74 + i / 40 * 2.6
            z = curve(belt, y)
            x = []
            for d in (-0.012, 0.012):
                hit = tree.ray_cast(Vector((s * 3, y, z + d)), Vector((-s, 0, 0)))[0]
                x.append(abs(hit.x) if hit and abs(hit.x) < 0.9 else None)
            if None in x:
                continue
            for r, d, v in zip(rows, (-0.012, 0.012), x):
                r.append(Vector((s * (max(x) * 0.5 + v * 0.5 + 0.007), y, z + d)))
        band('chrome', *rows, (s, 0, 0.2), False)
