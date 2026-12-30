"""«Трёхсотка» — новый большой рамный внедорожник. Запуск: python tools/build_trehsotka.py --out папка [--draft] → tulpar.glb и flow-tulpar.glb (нужен bpy).
Кузов построен с нуля по паспортным размерам (4,98 × 1,98 × 1,94 м, база 2,85 м) и по виду настоящей машины; логотипов и названий нет.
Нос в −y, левый борт в +x, оси на y = ±1,425."""
import math
import sys
from pathlib import Path

import bpy
from mathutils import Matrix, Vector

import build_cars as cars
from build_cars import curve, finish, join_copy, lighter, mix, plate_box, save, spin, wheel
from build_gelik import add, arch, band, dense, grow, line, room, sheet, soft
from build_open import thrift
from kit3d import MATS, PARTS, lathe, rbox, tube

FRONT, REAR, HUB = -1.425, 1.425, 0.4


# ---------- форма ----------
def half(y):
    return curve([(-2.1, 0.885), (-1.8, 0.905), (-1.0, 0.935), (0.0, 0.945), (1.0, 0.945), (1.7, 0.935), (2.25, 0.905)], y)


def side(y, z):
    """Борт: выпуклая дверь с полкой внизу, плечо под окнами, заметный завал остекления внутрь."""
    w = half(y)
    if z <= 1.235:
        low = 0.018 * max(0, (0.72 - z) / 0.3) ** 1.5 - 0.012 * math.exp(-((z - 0.69) / 0.035) ** 2)
        return w - low - 0.075 * (max(0, z - 0.86) / 0.375) ** 2.4
    return w - 0.075 - (z - 1.235) * mix(0.3, 0.355, min(1, (z - 1.235) / 0.5))


def nose(x):
    return -2.4 + 0.075 * (abs(x) / 0.7) ** 2.2


def crest(y):
    """Верхняя кромка крыла."""
    return curve([(-2.3, 1.07), (-2.0, 1.1), (-1.6, 1.15), (-1.25, 1.195), (-0.93, 1.235)], y)


def middle(y):
    return curve([(-2.42, 1.118), (-2.34, 1.148), (-2.2, 1.178), (-1.9, 1.212), (-1.5, 1.246), (-1.2, 1.268), (-0.93, 1.285)], y)


def roof(x, y):
    mid = curve([(-0.36, 1.8), (-0.2, 1.835), (0.0, 1.862), (0.4, 1.885), (0.9, 1.89), (1.5, 1.88), (2.0, 1.855), (2.3, 1.825)], y)
    edge = curve([(-0.36, 1.755), (0.0, 1.788), (0.5, 1.8), (1.4, 1.795), (2.0, 1.775), (2.3, 1.75)], y)
    t = min(1, abs(x) / 0.735)
    return mix(mid, edge, t ** 3.2)


def tail(z):
    return curve([(0.3, 2.5), (0.74, 2.53), (0.95, 2.538), (1.15, 2.525), (1.24, 2.5), (1.5, 2.395), (1.74, 2.285), (1.84, 2.235)], z)


SPAN, END = 0.68, 1.16  # развёртка носа: до SPAN прямо, дальше угол до END уже на борту


def front(u, z):
    s, a = (1 if u >= 0 else -1), abs(u)
    lean = 0.13 * max(0, z - 0.8) ** 1.2 + 0.05 * max(0, z - 1.03) - 0.04 * min(1, max(0, 0.6 - z) / 0.05) + 0.16 * max(0, 0.42 - z)
    if a <= SPAN:
        return Vector((u, nose(a) + lean, z))
    t = min(1, (a - SPAN) / (END - SPAN)) * math.pi / 2
    w, y1 = side(-1.93, z), nose(SPAN) + lean
    return Vector((s * mix(SPAN, w, math.sin(t)), y1 + (-1.93 - y1) * (1 - math.cos(t)), z))


def rear(u, z):
    s, a = (1 if u >= 0 else -1), abs(u)
    w = side(2.2, z)
    k = min(0.7, w - 0.1)
    y = tail(z)
    bow = 0.05 * (min(a, 0.7) / 0.7) ** 2
    if a <= 0.7:
        return Vector((u * k / 0.7, y - bow, z))
    t = min(1, (a - 0.7) / 0.36) * math.pi / 2
    stop = shut(z)
    return Vector((s * mix(k, w, math.sin(t)), y - bow - (y - bow - stop) * (1 - math.cos(t)), z))


def shut(z):
    """Где борт кончается и начинается корма."""
    return curve([(0.3, 2.2), (1.2, 2.2), (1.5, 2.12), (1.8, 2.0)], z)


def glassy(x, t):
    return Vector((x, mix(-1.0, -0.36, t) + 0.1 * (x / 0.8) ** 2 - 0.1 * (1 - 0.4 * t), mix(1.245, 1.8 - 0.045 * min(1, abs(x) / 0.735) ** 3.2, t)))


def both(poly):
    """Левая половина контура (от середины сверху по борту и обратно к середине снизу) → весь контур."""
    return poly + [(-x, z) for x, z in poly[::-1] if x > 1e-6]


# ---------- борт ----------
def flanks():
    face = lambda y, z: Vector((side(y, z), y, z))
    outer = [(-0.6, 0.36), (-0.592, 0.6), (-0.545, 0.805), (-0.44, 0.93), (-0.29, 0.985), (0, 1.0), (0.29, 0.985), (0.44, 0.93), (0.545, 0.805), (0.592, 0.6), (0.6, 0.36)]
    inner = [(-0.515, 0.3), (-0.507, 0.55), (-0.455, 0.745), (-0.355, 0.87), (-0.21, 0.918), (0, 0.93), (0.21, 0.918), (0.355, 0.87), (0.455, 0.745), (0.507, 0.55), (0.515, 0.3)]
    outs = {k: arch([(o + y, z) for y, z in outer]) for k, o in (('f', FRONT), ('r', REAR))}
    ins = {k: arch([(o + y, z) for y, z in inner]) for k, o in (('f', FRONT), ('r', REAR))}
    cut = {k: [(mix(a[0], b[0], 0.35), mix(a[1], b[1], 0.35)) for a, b in zip(outs[k], ins[k])] for k in outs}
    top = [(y / 100, crest(y / 100)) for y in range(-193, -92, 10)] + [(-0.93, 1.235)]
    low = [(-1.93, 0.36)] + top + [(2.2, 1.235), (2.2, 0.36)] + cut['r'][::-1] + cut['f'][::-1]
    sheet('paint', low, face, (1, 0, 0), step=0.08, both=True)
    # остекление одной чёрной лентой в хромовой окантовке
    lift = lambda d: (lambda y, z: Vector((side(y, max(z, 1.236)) + d, y, z)))
    ribbon = soft([(-0.9, 1.262), (1.7, 1.285), (1.955, 1.5), (1.9, 1.68), (1.74, 1.728), (-0.05, 1.745), (-0.3, 1.7)], [0.02, 0.05, 0.06, 0.08, 0.1, 0.25, 0.12], 7)
    up = [(-0.955, 1.235), (-0.62, 1.52), (-0.36, 1.755), (0.0, 1.788), (0.5, 1.8), (1.4, 1.795), (2.0, 1.775), (shut(1.6), 1.6), (shut(1.5), 1.5), (shut(1.35), 1.35), (2.2, 1.235)]
    sheet('paint', up, lift(0), (1, 0, 0), [ribbon], 0.09, True, 0.024)
    glass = [soft([(-0.8, 1.285), (0.06, 1.292), (0.06, 1.722), (-0.05, 1.722), (-0.27, 1.678)], [0.03, 0.03, 0.03, 0.2, 0.1]), soft([(0.2, 1.293), (0.93, 1.3), (0.93, 1.71), (0.2, 1.722)], 0.035),
             soft([(1.12, 1.302), (1.68, 1.308), (1.905, 1.505), (1.865, 1.655), (1.73, 1.703), (1.12, 1.71)], [0.03, 0.05, 0.05, 0.07, 0.07, 0.03])]
    sheet('gloss', ribbon, lift(-0.004), (1, 0, 0), glass, 0.1, True)
    for g in glass:
        sheet('car_glass', grow(g, 0.004), lift(-0.009), (1, 0, 0), step=0.2, both=True)
    rim = dense(ribbon, 0.05)
    band('chrome', [lift(0.0025)(*p) for p in grow(rim, 0.012)], [lift(0.005)(*p) for p in grow(rim, 0.004)], (1, 0, 0), both=True)
    band('chrome', [lift(0.005)(*p) for p in grow(rim, 0.004)], [lift(-0.004)(*p) for p in grow(rim, -0.005)], (1, 0, 0), both=True)
    for y in (0.13, 1.03):  # вертикальные стыки на чёрных стойках
        line([(y, 1.27), (y, 1.73)], 0.005, 'under', at=lift(-0.002))
    # швы
    seam = lambda pts, w=0.006: line(pts, w, at=face)
    seam([(-0.865, 0.44), (-0.865, 0.95), (-0.9, 1.15), (-0.93, 1.23)])
    seam([(0.13, 0.44), (0.13, 1.23)])
    seam([(1.03, 1.23), (1.03, 1.08), (0.96, 1.0), (0.88, 0.9)])
    seam([(-0.865, 0.44), (0.76, 0.44)], 0.008)
    line([(0.13, 1.24), (0.13, 1.262)], 0.006, at=lift(0))
    seam([(-1.93, 0.62), (-1.905, 0.9), (-1.8, 1.02), (-1.72, 1.128)], 0.005)
    seam([(2.03, 0.62), (2.2, 0.62)], 0.005)
    lid = soft([(1.86, 1.0), (2.06, 1.0), (2.06, 1.16), (1.86, 1.16)], 0.03)
    line(lid + lid[:1], 0.004, at=face, n=0.03)
    # ручки с выемкой
    for y in (-0.03, 0.87):
        for s in (-1, 1):
            x = side(y, 1.1)
            rbox('under', (0.006, 0.13, 0.05), (s * (x - 0.001), y - 0.01, 1.095), 0.02, 3)
            rbox('paint', (0.024, 0.235, 0.032), (s * (x + 0.026), y, 1.105), 0.011, 3)
            rbox('paint', (0.03, 0.035, 0.026), (s * (x + 0.01), y - 0.1, 1.105), 0.01, 2)
            rbox('paint', (0.036, 0.05, 0.034), (s * (x + 0.014), y + 0.105, 1.105), 0.012, 3)
    # расширители арок: ступенька от борта и плоская полка
    for k in outs:
        n, rows = len(outs[k]), []
        for t, put in ((0, None), (0.05, 0.3), (0.16, 0.8), (0.32, 1.0), (0.8, 1.0), (1.0, 0.93)):
            row = []
            for i, (a, b) in enumerate(zip(outs[k], ins[k])):
                x = side(a[0], min(a[1], 1.0))
                fade = min(1, min(a[1] - 0.3, 0.12) / 0.12)
                row.append(Vector((x - 0.004 if put is None else mix(x, mix(x + 0.008, max(x + 0.022, 0.972), fade), put), mix(a[0], b[0], t), mix(a[1], b[1], t))))
            rows.append(row)
        rows.append([Vector((0.93, p.y, p.z)) for p in rows[-1]])
        rows.append([Vector((0.76, p.y, p.z)) for p in rows[-1]])
        vs = [v for r in rows for v in r]
        mid = Vector((0, FRONT if k == 'f' else REAR, HUB))
        for part, material in ((range(0, 5), 'paint'), (range(5, 7), 'under')):
            fs = [(r * n + i, r * n + i + 1, (r + 1) * n + i + 1, (r + 1) * n + i) for r in part for i in range(n - 1)]
            for s in (1, -1):
                add([Vector((v.x * s, v.y, v.z)) for v in vs], fs, material, (lambda c, s=s: Vector((s, 0, 0.4))) if material == 'paint' else (lambda c: mid - Vector((0, c.y, c.z))), 46)
        for s in (1, -1):
            wide = [Vector((s * 0.76, p.y, p.z)) for p in rows[-1]]
            deep = [Vector((s * 0.5, p.y, p.z)) for p in rows[-1]]
            band('under', wide, deep, lambda c: mid - Vector((0, c.y, c.z)), False)
            add(deep + [Vector((s * 0.5, mid.y, 0.35))], [(i, i + 1, n) for i in range(n - 1)], 'under', (s, 0, 0))
    # подножки: светлая полка, рифлёный верх
    for s in (-1, 1):
        rbox('under', (0.1, 1.62, 0.12), (s * 0.86, 0.0, 0.42), 0.02, 2)
        rbox('satin', (0.12, 1.66, 0.08), (s * 0.915, 0.0, 0.405), 0.03, 3, rot=(0, s * 0.7, 0))
        rbox('paint', (0.15, 1.72, 0.05), (s * 0.965, 0.0, 0.345), 0.02, 3)
        rbox('plastic', (0.09, 1.55, 0.012), (s * 0.965, 0.0, 0.373), 0.004, 2)
        for y in (-0.86, 1.98):  # брызговики
            rbox('plastic', (0.2, 0.02, 0.26), (s * 0.86, y, 0.4), 0.008, 2)
    rbox('under', (1.5, 4.1, 0.1), (0, 0, 0.42), 0.02)
    rbox('under', (1.0, 4.4, 0.3), (0, 0, 0.55), 0.02)
    for y in (FRONT, REAR):
        tube('under', [(-0.75, y, HUB), (0, y, HUB - 0.02), (0.75, y, HUB)], 0.05, 8, 2)
    # зеркала на ножке
    for s, turn in ((-1, 'indicator_r'), (1, 'indicator_l')):
        x, y, z = 1.035, -0.62, 1.33
        rbox('paint', (0.24, 0.16, 0.185), (s * x, y, z), 0.066, 5, rot=(0, 0, s * 0.14))
        rbox('gloss', (0.225, 0.13, 0.05), (s * x, y + 0.006, z - 0.085), 0.024, 3, rot=(0, 0, s * 0.14))
        rbox('gloss', (0.21, 0.014, 0.15), (s * x, y + 0.077, z), 0.024, 3, rot=(0, 0, s * 0.05))
        rbox('mirror', (0.192, 0.012, 0.134), (s * x, y + 0.082, z), 0.02, 3, rot=(0, 0, s * 0.05))
        rbox(turn, (0.13, 0.02, 0.014), (s * (x + 0.05), y - 0.066, z + 0.022), 0.005, 2, rot=(0, 0, s * 0.42))
        tube('plastic', [(s * 0.86, y - 0.01, 1.17), (s * 0.915, y - 0.005, 1.2), (s * 0.96, y, z - 0.09)], (0.045, 0.034), 10, 3)


# ---------- капот ----------
def bonnet():
    cols = [0, 0.1, 0.2, 0.3, 0.38, 0.45, 0.51, 0.57, 0.63, 0.7, 0.78, 0.85, 0.91, 0.96, 0.985, 1]
    ups = [0, 0.012, 0.03, 0.06, 0.1, 0.16, 0.24, 0.34, 0.46, 0.6, 0.74, 0.88, 1]

    def lid(u, v):
        s, a = (1 if u >= 0 else -1), abs(u)
        w1 = side(-0.93, 1.235)
        far = front(a * END, mix(1.118, 1.092, min(1, (a / 0.86) ** 3)))  # верхняя кромка передка
        x = mix(far.x, a * w1, v)
        y = mix(far.y, -0.965 + 0.06 * a * a, v)
        w = side(max(y, -1.93), crest(y)) if y > -1.93 else far.x if a == 1 else None
        wide = mix(front(END, 1.09).x, w1, v)
        q = x / wide
        e = crest(y)
        f = 1 - max(0, (q - 0.6) / 0.4) ** 2.2
        z = mix(e, middle(y), f)
        ridge = curve([(0, 0), (0.12, 0.6), (0.4, 1), (0.8, 0.8), (1, 0.35)], v)
        z += ridge * (0.02 * math.exp(-((q - 0.52) / 0.13) ** 2) - 0.012 * math.exp(-(q / 0.3) ** 2))  # два горба, между ними впадина
        if v < 0.07:
            z = mix(far.z, z, math.sin(v / 0.07 * math.pi / 2))
        return Vector((s * x, y, z))
    grid = sorted({-c for c in cols} | set(cols))
    n = len(grid)
    vs = [lid(u, v) for v in ups for u in grid]
    add(vs, [(r * n + i, r * n + i + 1, (r + 1) * n + i + 1, (r + 1) * n + i) for r in range(len(ups) - 1) for i in range(n - 1)], 'paint', (0, 0, 1), 34)
    for s in (1, -1):  # шов капота
        pts = [lid(s * mix(0.815, 0.93, v), v) + Vector((0, 0, 0.002)) for v in [i / 16 for i in range(1, 17)]]
        band('under', pts, [p + Vector((s * 0.007, 0, -0.0008)) for p in pts], (0, 0, 1), False)
    add([lid(u, 1) + Vector((0, d, h)) for d, h in ((0, 0), (0.09, -0.03)) for u in grid], [(i, i + 1, n + i + 1, n + i) for i in range(n - 1)], 'plastic', (0, 0, 1))


# ---------- передок ----------
def face():
    grin = both([(0, 1.106), (0.55, 1.1), (0.6, 1.092), (0.98, 1.082), (1.035, 1.072), (1.015, 0.99), (0.975, 0.945), (0.865, 0.925), (0.83, 0.77), (0.77, 0.64), (0.62, 0.586), (0, 0.586)])
    grin = soft(grin, 0.02, 3)
    whole = both([(0, 1.118), (0.6, 1.114), (0.98, 1.095), (END, 1.09), (END, 0.36), (0.9, 0.335), (0.6, 0.3), (0, 0.3)])
    slot = soft(both([(0, 0.53), (0.4, 0.53), (0.47, 0.47), (0, 0.47)]), 0.012, 3)
    fogs = [soft([(s * a, b) for a, b in ((0.69, 0.515), (1.0, 0.525), (0.985, 0.42), (0.76, 0.405))], 0.018, 3) for s in (1, -1)]
    sheet('paint', whole, front, lambda c: Vector((c.x * 0.8, -1, 0)), [grin, slot, *fogs], 0.05)
    back = lambda d: (lambda u, z: front(u, z) + Vector((0, d, 0)))
    away = lambda c: Vector((c.x * 0.8, -1, 0))
    centre = lambda z: (lambda c: Vector((0, c.y, z)) - Vector(c))
    ring = dense(grin, 0.05)
    band('gloss', [front(*p) for p in ring], [back(0.035)(*p) for p in ring], centre(0.86))
    sheet('gloss', ring, back(0.035), away, step=0.07)
    band('gloss', [front(*p) + Vector((0, -0.003, 0)) for p in grow(ring, 0.006)], [front(*p) + Vector((0, -0.003, 0)) for p in grow(ring, -0.014)], away)
    # решётка: хромовая рама и пять широких планок с просветами
    mouth = soft(both([(0, 1.088), (0.47, 1.086), (0.53, 1.0), (0.525, 0.86), (0.46, 0.712), (0, 0.712)]), 0.02, 3)
    ring = dense(mouth, 0.05)
    sheet('under', ring, back(0.03), away, step=0.1)
    band('chrome', [back(-0.006)(*p) for p in grow(ring, 0.012)], [back(-0.012)(*p) for p in grow(ring, 0.002)], away)
    band('chrome', [back(-0.012)(*p) for p in grow(ring, 0.002)], [back(0.02)(*p) for p in grow(ring, -0.01)], centre(0.9))
    band('chrome', [back(-0.006)(*p) for p in grow(ring, 0.012)], [back(0.03)(*p) for p in grow(ring, 0.014)], lambda c: Vector(c) - Vector((0, c.y, 0.9)))

    def edge(z):
        return curve([(0.712, 0.455), (0.86, 0.52), (1.0, 0.525), (1.086, 0.465)], z)

    def slat(z0, z1, d=0.0):
        n = 24
        rows = []
        for z, k in ((z0 - 0.004, 0.02), (z0, 0.0), (mix(z0, z1, 0.22), -0.007), (mix(z0, z1, 0.3), -0.003), (z1 - 0.004, 0.004), (z1, 0.02)):
            rows.append([back(k + d)(mix(-1, 1, i / n) * edge(z), z) for i in range(n + 1)])
        for i, (a, b) in enumerate(zip(rows, rows[1:])):
            band('chrome' if i in (1, 2) else 'satin', a, b, (0, -1, 0.1), False)
    slat(1.03, 1.081, -0.005)
    for z0, z1 in ((0.965, 1.007), (0.89, 0.932), (0.815, 0.857), (0.735, 0.78)):
        slat(z0, z1)
    # белая «скоба» вокруг решётки с зубцами в сторону воздуховодов
    for s in (1, -1):
        teeth = [(0.655, 0.925), (0.655, 0.905), (0.632, 0.9), (0.632, 0.888), (0.66, 0.868), (0.655, 0.845), (0.625, 0.84), (0.625, 0.828), (0.65, 0.808), (0.643, 0.785), (0.612, 0.78), (0.612, 0.768), (0.633, 0.748), (0.605, 0.69), (0.56, 0.66)]
        claw = [(0.565, 0.925)] + teeth + [(0, 0.66), (0, 0.688), (0.475, 0.688), (0.548, 0.85)]
        sheet('paint', [(s * u, z) for u, z in claw], back(-0.004), away, step=0.05)
        ring = dense([(s * u, z) for u, z in teeth], 0.05, False)
        band('paint', [back(-0.004)(*p) for p in ring], [back(0.034)(*p) for p in ring], lambda c: Vector((c.x, 0, -0.4)))
        for z in (0.875, 0.82, 0.765, 0.715):  # рёбра в воздуховоде
            band('plastic', [back(0.01)(s * mix(0.68, 0.815 - (0.93 - z) * 0.28, t), z) for t in (0, 0.5, 1)], [back(0.03)(s * mix(0.68, 0.815 - (0.93 - z) * 0.28, t), z + 0.022) for t in (0, 0.5, 1)], (0, -1, 0.3), False)
        turn = 'indicator_l' if s > 0 else 'indicator_r'
        # фара: чёрный корпус, четыре линзы, Г-образный ходовой огонь
        lamp = soft([(s * u, z) for u, z in ((0.575, 1.078), (0.97, 1.068), (1.015, 1.06), (0.998, 0.995), (0.955, 0.955), (0.565, 0.94))], 0.014, 3)
        sheet('under', lamp, back(0.022), away, step=0.05)
        for i in range(4):
            u = 0.655 + i * 0.066
            p = back(0.012)(s * u, 1.036)
            yaw = s * (0.12 + max(0, u - SPAN) * 1.5)
            rbox('satin', (0.056, 0.02, 0.044), p, 0.006, 2, rot=(0, 0, yaw))
            rbox('headlight', (0.044, 0.024, 0.032), p + Vector((0, -0.003, 0)), 0.008, 2, rot=(0, 0, yaw))
        sheet('headlight', [(s * u, z) for u, z in ((0.576, 0.943), (0.945, 0.957), (0.984, 0.996), (0.999, 1.054), (0.955, 1.056), (0.935, 1.003), (0.905, 0.985), (0.576, 0.98))], back(0.004), away, step=0.03)
        sheet(turn, [(s * u, z) for u, z in ((0.6, 0.985), (0.9, 0.991), (0.93, 1.008), (0.945, 1.05), (0.938, 1.05), (0.922, 1.014), (0.896, 0.999), (0.6, 0.993))], back(0.002), away, step=0.03)
        ring = dense(lamp, 0.05)
        band('gloss', [back(-0.004)(*p) for p in grow(ring, 0.004)], [back(-0.004)(*p) for p in grow(ring, -0.006)], away)
        sheet('lens', grow(ring, -0.004), back(-0.003), away, step=0.07)
        # противотуманка в хромовой скобе
        fog = fogs[0 if s > 0 else 1]
        ring = dense(fog, 0.05)
        band('gloss', [front(*p) for p in ring], [back(0.05)(*p) for p in ring], centre(0.465))
        sheet('gloss', ring, back(0.05), away, step=0.08)
        sheet('chrome', [(s * u, z) for u, z in ((0.755, 0.404), (0.988, 0.418), (1.002, 0.526), (0.985, 0.524), (0.972, 0.436), (0.765, 0.422))], back(-0.004), away, step=0.05)
        p = back(0.018)(s * 0.905, 0.468)
        lathe('satin', [(0.038, 0.02), (0.038, 0.0), (0.032, -0.004)], p, 18, rot=(math.pi / 2, 0, s * 0.5))
        lathe('headlight', [(0.032, 0.012), (0.026, 0.02), (0.0, 0.024)], p, 18, rot=(math.pi / 2, 0, s * 0.5))
    ring = dense(slot, 0.05)
    band('gloss', [front(*p) for p in ring], [back(0.06)(*p) for p in ring], centre(0.5))
    sheet('under', ring, back(0.06), away, step=0.1)
    band('satin', [back(-0.003)(u / 10 * 0.45, 0.478) for u in range(-10, 11)], [back(-0.003)(u / 10 * 0.46, 0.458) for u in range(-10, 11)], (0, -1, 0), False)
    # нижняя губа и защита
    lip = both([(0, 0.385), (0.52, 0.385), (0.64, 0.345), (0.62, 0.305), (0, 0.305)])
    sheet('satin', soft(lip, 0.015, 3), back(-0.006), (0, -1, 0), step=0.08)
    pts = [front(u / 12 * 1.1, 0.31 + 0.03 * min(1, abs(u) / 9) ** 3) for u in range(-12, 13)]
    band('plastic', [p + Vector((0, 0.01, 0.0)) for p in pts], [Vector((p.x * 0.9, max(p.y + 0.35, -1.98), 0.33)) for p in pts], (0, 0, -1), False)
    plate_box(front(0, 0.44).y - 0.012, 0.452)


# ---------- стекло и крыша ----------
def top():
    wide = lambda t: mix(side(-0.95, 1.245), side(-0.36, 1.755), t)
    screen = lambda u, t: glassy(u * wide(t), t)
    out = (0, -1, 0.9)
    sheet('gloss', [(-1, 0), (1, 0), (1, 1), (-1, 1)], screen, out, [soft([(-0.94, 0.05), (0.94, 0.05), (0.93, 0.955), (-0.93, 0.955)], 0.04)], 0.1)
    sheet('car_glass', soft([(-0.95, 0.04), (0.95, 0.04), (0.94, 0.965), (-0.94, 0.965)], 0.04), lambda u, t: screen(u, t) + Vector((0, 0.003, -0.003)), out, step=0.16)
    for s in (-1, 1):  # крашеная стойка
        tube('paint', [screen(s * 1.005, t) + Vector((s * -0.012, 0.012, 0.002)) for t in (0, 0.2, 0.4, 0.6, 0.8, 1)], 0.022, 10, 2)
    for x0, x1 in ((-0.66, -0.02), (0.02, 0.62)):
        pts = [screen(mix(x0, x1, t) / 0.86, 0.09 - 0.03 * t) + Vector((0, -0.014, 0.012)) for t in (0, 0.33, 0.66, 1)]
        tube('plastic', pts, 0.008, 6, 2)
    ups = [-0.36, -0.32, -0.25, -0.12, 0.05, 0.3, 0.6, 0.9, 1.2, 1.5, 1.75, 1.95, 2.08, 2.16]
    cols = [0, 0.15, 0.3, 0.42, 0.52, 0.6, 0.66, 0.7, 0.735]
    grid = sorted({-c for c in cols} | set(cols))
    n = len(grid)

    def put(c, y):
        w = side(min(y, 2.0), 1.79) + 0.004
        x = c / 0.735 * w
        bend = 0.1 * (x / 0.8) ** 2 - 0.06 if y < -0.3 else (0.1 * (x / 0.8) ** 2 - 0.06) * max(0, 1 - (y + 0.3) / 0.35)
        return Vector((x, y + bend, roof(c, y)))
    vs = [put(c, y) for y in ups for c in grid]
    fs = [(r * n + i, r * n + i + 1, (r + 1) * n + i + 1, (r + 1) * n + i) for r in range(len(ups) - 1) for i in range(n - 1)]
    add(vs, fs, 'paint', (0, 0, 1), 40)
    add([v - Vector((0, 0, 0.03)) for v in vs], fs, 'cabin', (0, 0, -1), 40)
    sheet('gloss', soft([(-0.44, -0.12), (0.44, -0.12), (0.44, 0.72), (-0.44, 0.72)], 0.05), lambda u, v: Vector((u, v, roof(u, v) + 0.003)), (0, 0, 1), step=0.12)
    for s in (-1, 1):
        at = lambda y, h, s=s: put(s * 0.655, y) + Vector((0, 0, h))
        tube('plastic', [at(-0.06, 0.0), at(0.02, 0.035), at(0.15, 0.062), at(0.9, 0.066), at(1.65, 0.062), at(1.82, 0.035), at(1.92, 0.0)], 0.017, 8, 4)
        for y in (0.15, 0.9, 1.65):
            rbox('plastic', (0.03, 0.11, 0.06), at(y, 0.03), 0.012, 2)
        line([(0, 0), (1, 0)], 0.01, 'under', at=lambda t, d, s=s: put(s * 0.7, mix(-0.28, 2.0, t)) + Vector((d, 0, 0.0015)), both=False, out=(0, 0, 1), n=0.12)
    rbox('gloss', (0.03, 0.14, 0.05), (0, 1.85, roof(0, 1.85) + 0.02), 0.012, 3, rot=(-0.25, 0, 0))


# ---------- корма ----------
def stern():
    out = lambda c: Vector((c.x * 0.8, 1, 0.1))
    push = lambda d: (lambda u, z: rear(u, z) + Vector((0, d, 0)))
    pane = soft([(-0.66, 1.275), (0.66, 1.275), (0.655, 1.72), (-0.655, 1.72)], 0.05)
    sheet('paint', [(-1.06, 0.36), (1.06, 0.36), (1.06, 1.8), (-1.06, 1.8)], rear, out, [pane], 0.07)
    ring = dense(pane, 0.08)
    sheet('gloss', grow(ring, 0.022), push(0.003), out, [grow(ring, -0.02)], 0.1)
    sheet('car_glass', ring, push(-0.004), out, step=0.2)
    sheet('cabin', [(-0.62, 0.8), (0.62, 0.8), (0.6, 1.76), (-0.6, 1.76)], push(-0.05), (0, -1, 0), [pane], 0.16)
    aft = dict(at=lambda u, z: rear(u, z), both=False, out=(0, 1, 0))
    line([(-0.735, 1.76), (-0.735, 1.18), (-0.66, 1.15), (-0.66, 0.78), (0.66, 0.78), (0.66, 1.15), (0.735, 1.18), (0.735, 1.76)], 0.007, **aft)
    # фонари лежат полосой: чёрный корпус, красная рамка-скоба, внутри поворотник и задний ход
    for s, turn in ((-1, 'indicator_r'), (1, 'indicator_l')):
        way = lambda c, s=s: Vector((s * 0.7, 1, 0))
        put = lambda d, s=s: (lambda u, z: rear(u, z) + Vector((s * 0.5 * d, d, 0)))
        shape = [(0.5, 1.165), (1.02, 1.175), (1.03, 1.06), (1.0, 0.985), (0.56, 0.985)]
        body = soft([(s * u, z) for u, z in shape], 0.02, 3)
        sheet('red_glass', body, put(0.012), way, step=0.05)
        ring = dense(body, 0.05)
        band('gloss', [put(0.013)(*p) for p in grow(ring, 0.006)], [put(0.0)(*p) for p in grow(ring, 0.012)], lambda c: Vector(c) - rear(s * 0.77, 1.075))
        sheet('taillight', [(s * u, z) for u, z in ((0.525, 1.148), (1.0, 1.158), (1.008, 1.122), (0.59, 1.115), (0.61, 1.04), (0.575, 1.035))], put(0.016), way, step=0.04)
        sheet(turn, [(s * u, z) for u, z in ((0.64, 1.095), (0.99, 1.102), (0.985, 1.065), (0.648, 1.058))], put(0.015), way, step=0.04)
        sheet('reverse_light', [(s * u, z) for u, z in ((0.655, 1.04), (0.9, 1.045), (0.88, 1.008), (0.66, 1.006))], put(0.015), way, step=0.04)
        sheet('red_glass', soft([(s * u, z) for u, z in ((0.74, 0.55), (0.93, 0.555), (0.93, 0.52), (0.75, 0.515))], 0.008, 2), put(0.055), way, step=0.05)
    # планка между фонарями и ниша номера
    sheet('chrome', soft([(-0.49, 1.125), (0.49, 1.125), (0.47, 1.075), (-0.47, 1.075)], 0.01, 2), push(0.016), out, step=0.08)
    sheet('gloss', soft([(-0.49, 1.07), (0.49, 1.07), (0.45, 1.05), (-0.45, 1.05)], 0.004, 2), push(0.012), out, step=0.08)
    sheet('gloss', soft([(-0.33, 1.03), (0.33, 1.03), (0.31, 0.86), (-0.31, 0.86)], 0.02, 3), push(0.004), out, step=0.1)
    plate_box(tail(0.945) + 0.006, 0.945, True)
    # бампер с полкой
    n = 25
    rows = []
    for z, d in ((0.735, 0.0), (0.735, 0.05), (0.715, 0.07), (0.6, 0.075), (0.48, 0.068), (0.38, 0.04), (0.345, 0.0)):
        rows.append([rear(u, z) + Vector((0.35 * d * (u / 1.04), d * (1 - 0.35 * abs(u / 1.04) ** 6), 0)) for u in (mix(-1.055, 1.055, i / (n - 1)) for i in range(n))])
    for i, (a, b) in enumerate(zip(rows, rows[1:])):
        band('plastic' if i == 0 else 'paint', a, b, (lambda c: Vector((0, 0, 1))) if i == 0 else out, False)
    sheet('plastic', soft([(-0.62, 0.45), (0.62, 0.45), (0.56, 0.35), (-0.56, 0.35)], 0.015, 3), push(0.066), out, step=0.09)
    sheet('satin', soft([(-0.45, 0.42), (0.45, 0.42), (0.42, 0.355), (-0.42, 0.355)], 0.012, 3), push(0.07), out, step=0.09)
    pts = [rear(u / 10 * 1.0, 0.35) for u in range(-10, 11)]
    band('plastic', pts, [Vector((p.x * 0.9, 2.0, 0.36)) for p in pts], (0, 0, -1), False)
    tube('satin', [(-0.62, 2.2, 0.34), (-0.62, 2.5, 0.335)], 0.032, 12, 1)
    lathe('under', [(0.0, 0.0), (0.027, 0.0)], (-0.62, 2.501, 0.335), 12, rot=(-math.pi / 2, 0, 0))
    # спойлер над стеклом
    k = 17
    rows = []
    for d, z in ((-0.09, 1.868), (0.06, 1.852), (0.125, 1.83), (0.128, 1.812), (0.05, 1.795), (-0.02, 1.76)):
        rows.append([Vector((x * (1 - 0.02 * (d > 0)), tail(1.78) - 0.05 * (x / 0.7) ** 2 + d, z - 0.075 * (abs(x) / 0.735) ** 3.2)) for x in (mix(-0.672, 0.672, i / (k - 1)) for i in range(k))])
    for a, b in zip(rows, rows[1:]):
        band('paint', a, b, lambda c: Vector((0, c.y - tail(1.78) - 0.02, (c.z - 1.82) * 3)), False, smooth=50)
    for e in (0, -1):
        side_ = [r[e] for r in rows]
        add(side_, [tuple(range(len(side_)))], 'paint', (1 if e else -1, 0, 0))
    rbox('taillight', (0.34, 0.012, 0.014), (0, tail(1.78) + 0.13, 1.82), 0.004, 2)
    pts = [push(0.016)(u, z) for u, z in ((0.0, 1.29), (-0.2, 1.31), (-0.42, 1.335))]
    tube('plastic', pts, 0.009, 6, 2)


def spokes(face_, r):
    """Двенадцать парных лучей с чёрными карманами — двадцатидюймовый диск."""
    import bmesh
    from kit3d import obj_from
    for i in range(12):
        for d, m in ((-0.085, face_), (0.085, face_)):
            a = i / 12 * math.tau
            bm = bmesh.new()
            rings = []
            for k in range(8):
                t = k / 7
                q = mix(0.05, r - 0.006, t)
                b = a + d * t ** 1.5 * 1.25
                w = mix(0.0125, 0.0105, t) + 0.006 * max(0, t - 0.8) / 0.2
                x = 0.086 + 0.02 * math.sin(math.pi * min(1, t * 1.05)) ** 1.5
                along, across = Vector((0, math.cos(b), math.sin(b))), Vector((0, -math.sin(b), math.cos(b)))
                rings.append([bm.verts.new(along * q + across * (w * e) + Vector((x - h, 0, 0))) for e, h in ((-1, 0.04), (-0.8, 0.004), (0, 0), (0.8, 0.004), (1, 0.04))])
            for p, q in zip(rings, rings[1:]):
                for j in range(4):
                    bm.faces.new((p[j], p[j + 1], q[j + 1], q[j]))
            obj_from(bm, m)
    spin(face_, [(0.0, 0.104), (0.034, 0.104), (0.052, 0.098), (0.066, 0.09), (0.07, 0.055)], 30)
    spin('gloss', [(0.0, 0.108), (0.026, 0.107), (0.028, 0.1)], 22)
    for i in range(6):
        a = (i + 0.5) / 6 * math.tau
        spin('under', [(0.0, 0.101), (0.0065, 0.1005), (0.007, 0.09)], 8, (0, math.cos(a) * 0.046, math.sin(a) * 0.046))


if __name__ == '__main__':
    out = Path(sys.argv[sys.argv.index('--out') + 1]) if '--out' in sys.argv else cars.OUT
    draft = '--draft' in sys.argv
    out.mkdir(parents=True, exist_ok=True)
    for part in (flanks, bonnet, face, top, stern):
        part()
    if not draft:
        rich = join_copy()
        fine = rich.copy()
        fine.data = rich.data.copy()
        bpy.context.collection.objects.link(fine)
        light = thrift(rich, 8600)
        m = light.modifiers.new('n', 'DATA_TRANSFER')
        m.object, m.use_loop_data, m.data_types_loops, m.loop_mapping = fine, True, {'CUSTOM_NORMAL'}, 'POLYINTERP_NEAREST'
        bpy.context.view_layer.objects.active = light
        bpy.ops.object.modifier_apply(modifier='n')
        bpy.data.objects.remove(fine)
        lighter(light, 'car_tulpar', 1e9)
    room(-0.08, 0.86, 0.8, 1.8, 'leather_tan')
    finish('car_tulpar', not draft)
    wheel('wheel_tulpar', 0, 0, 0, 0.262, False, spokes)
    save(out / 'tulpar.glb', ['car_tulpar', 'wheel_tulpar'])
    if not draft:
        save(out / 'flow-tulpar.glb', ['car_tulpar_lo'])
