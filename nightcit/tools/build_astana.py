"""Известные здания Астаны (как запускать — в build_landmarks.py). Контуры, части, их высоты и часть цветов — с открытой карты
(tools/landmarks_astana.json, tools/parts_astana.json), фасады приблизительные. Названий магазинов и фирм на стенах нет."""
import math
import random

from kit3d import ball, lathe, tube
from landmark_kit import OUTLINES, Side, block, bounds, cap, columns, dome, oval, quad, rect
from town_kit import (TAU, Frame, area, band, bulb, centre, classic, door, drum, estate, even, facing, lift, loft, longest, mall, minaret, need, office,
                      pyramid_roof, radius, rotunda, scale, shell, skin, spire, tower, up, walls)

# ================= главная ось: Хан Шатыр — Байтерек — Ақорда =================
if need('baiterek'):
    f = Frame('baiterek', 0)
    lathe('lm_granite', [(30, 0), (30, 0.7), (27, 0.7), (27, 1.4), (24, 1.4), (22, 3.2), (13, 3.6), (13, 0.2)], (0, 0, 0), 48)
    for i in range(24):  # стеклянный нижний зал
        a, b = i / 24 * TAU, (i + 1) / 24 * TAU
        quad('lm_curtain', (22.1 * math.cos(a), 22.1 * math.sin(a), 1.5), (22.1 * math.cos(b), 22.1 * math.sin(b), 1.5), (21.9 * math.cos(b), 21.9 * math.sin(b), 3.1), (21.9 * math.cos(a), 21.9 * math.sin(a), 3.1), random.random())
    lathe('lm_skin', [(3.1, 3), (3.0, 84)], (0, 0, 0), 20)  # ствол с лифтами
    for k in range(1, 20):
        lathe('lm_white', [(3.15, 3 + k * 4), (3.45, 3.1 + k * 4), (3.45, 3.5 + k * 4), (3.15, 3.6 + k * 4)], (0, 0, 0), 20)

    def bough(t):  # ветви: у земли широко, в середине узко, к шару распускаются
        z = 3 + t * 94
        return (8.4 - 3.6 * math.sin(min(1, t / 0.55) * math.pi / 2) if t < 0.55 else 4.8 + 10.8 * ((t - 0.55) / 0.45) ** 1.9), z
    n = 20
    for i in range(n):
        for twist in (-1, 1):
            pts = []
            for k in range(15):
                t = k / 14
                r, z = bough(t)
                a = (i + twist * 0.5 * math.sin(t * math.pi * 3)) / n * TAU
                pts.append((r * math.cos(a), r * math.sin(a), z))
            tube('lm_white', pts, 0.34, 5, 1)
        r, z = bough(1)
        a = i / n * TAU
        tube('lm_white', [(r * math.cos(a), r * math.sin(a), z), ((r + 1.3) * math.cos(a), (r + 1.3) * math.sin(a), z + 5)], 0.2, 5, 1)
    for t in (0.06, 0.16, 0.27, 0.38, 0.5, 0.6, 0.69, 0.77, 0.84, 0.9, 0.96):
        r, z = bough(t)
        tube('lm_white', [(r * math.cos(a), r * math.sin(a), z) for a in (i / 40 * TAU for i in range(41))], 0.24, 5, 1)
    ball('lm_amber', 11, (0, 0, 91), (1, 1, 1), 4)
    for i in range(16):  # рёбра шара
        a = i / 16 * TAU
        tube('lm_gold', [(11.08 * math.cos(q) * math.cos(a), 11.08 * math.cos(q) * math.sin(a), 91 + 11.08 * math.sin(q)) for q in (math.radians(-80 + k * 16) for k in range(11))], 0.13, 4, 1)
    for q in (-50, -25, 0, 25, 50):
        r = 11.08 * math.cos(math.radians(q))
        tube('lm_gold', [(r * math.cos(a), r * math.sin(a), 91 + 11.08 * math.sin(math.radians(q))) for a in (i / 40 * TAU for i in range(41))], 0.13, 4, 1)
    lathe('lm_warm', [(5.2, 82.2), (5.6, 82.2), (5.6, 82.8), (5.2, 82.8)], (0, 0, 0), 32)
    f.save()

if need('khan_shatyr'):
    f = Frame('khan_shatyr')
    base = f.ring
    block(base, 0, 6, 'lm_granite', 'lm_curtain', 6, 4.5, 0.82, 0.72, parapet=1.0, roof='lm_concrete')
    rings = sorted((p for p in f.parts), key=lambda p: -area(p[3]))
    foot = even(rings[0][3], 72)
    ax, ay = centre(min((p[3] for p in f.parts), key=area))  # макушка сдвинута от середины
    start = min(range(72), key=lambda i: math.atan2(foot[i][1] - ay, foot[i][0] - ax) % TAU)
    foot = foot[start:] + foot[:start]

    def sail(t, lean=0.0):
        k = 1 - t
        out = []
        for i, (x, y) in enumerate(foot):
            sag = k ** 1.55 * (0.965 if i % 6 else 1.0)
            out.append((ax + (x - ax) * sag, ay + (y - ay) * sag, 6 + 122 * t ** 0.92))
        return out
    steps = [0, 0.03, 0.07, 0.12, 0.18, 0.25, 0.33, 0.42, 0.52, 0.63, 0.75, 0.88, 0.985]
    loft('lm_tent', [sail(t) for t in steps])
    for i in range(0, 72, 3):  # ванты
        tube('lm_steel' if i % 6 else 'lm_white', [tuple(sail(t)[i][k] + (0, 0, 0.35)[k] for k in range(3)) for t in steps], 0.32 if i % 6 == 0 else 0.16, 4, 1)
    for t in steps[1:-1]:
        tube('lm_white', [(x, y, z + 0.25) for x, y, z in sail(t) + sail(t)[:1]], 0.16, 4, 1)
    for i in range(0, 72, 6):  # свет у подножия
        x, y, z = sail(0.02)[i]
        lathe('lm_warm', [(1.0, z), (1.0, z + 0.4)], (x, y, 0), 8)
    for i in range(3):  # трёхногая мачта
        a = i / 3 * TAU
        tube('lm_white', [(ax + 5 * math.cos(a), ay + 5 * math.sin(a), 118), (ax, ay, 138)], 0.7, 6, 1)
    lathe('lm_steel', [(4.2, 126), (4.6, 127), (2.4, 129.5), (0.7, 133), (0.5, 150)], (ax, ay, 0), 16)
    s = facing(base, 1, 0, 10)
    door(s, 20, 8, 9, 'lm_dark', 'lm_white')
    f.save()

if need('akorda'):
    f = Frame('akorda')
    body = max((p for p in f.parts if (p[1] or 0) < 45), key=lambda p: area(p[3]))
    for low, top, roof, ring in f.parts:
        if (top or 0) < 45 and area(ring) > 60:
            classic(ring, top or 24, 'lm_marble', 'lm_white', 0, 'lm_navy', 4.3, 4.2, 0.52)
            for s in walls(ring, 12):
                n = max(3, round(s.long / 4.2))
                s.columns(1.2, s.long - 1.2, n, 4.8, (top or 24) - 1.5, 0.55, 0.9)
    big = next(p for p in f.parts if p[2] == 'dome')
    x, y = centre(big[3])
    r = radius(big[3]) * 0.86
    drum(x, y, 28, 44, r, 'lm_marble', 24, 'lm_navy')
    for i in range(24):
        a = (i + 0.5) / 24 * TAU
        columns([(x + (r + 1.1) * math.cos(a), y + (r + 1.1) * math.sin(a))], 30, 43.6, 0.45, 'lm_white')
    lathe('lm_white', [(r + 1.8, 43.4), (r + 2.0, 44.2), (r + 1.2, 45.0), (r, 45.2)], (x, y, 0), 48)
    dome('lm_azure', x, y, 45, r * 0.98, r * 1.02, 'lm_gold', 48)
    lathe('lm_gold', [(3, 45 + r), (3.2, 46 + r), (2.2, 47 + r), (2.4, 50 + r), (0.8, 53 + r), (0.4, 62 + r)], (x, y, 0), 16)
    ball('lm_gold', 1.5, (x, y, 63 + r), (1, 1, 1), 2)
    spire(x, y, 64 + r, 6, 0.3)
    f.save()

if need('pyramid'):
    f = Frame('pyramid')
    foot = f.ring
    x, y = centre(foot)
    mound = scale(foot, 1.3)
    for a, b, c, d in zip(mound, mound[1:] + mound[:1], scale(foot, 1.02)[1:] + scale(foot, 1.02)[:1], scale(foot, 1.02)):
        quad('lm_snow', (*a, 0), (*b, 0), (*c, 9), (*d, 9))
    cap('lm_granite', scale(foot, 1.02), 9)
    n = 12
    for i in range(4):  # грани из треугольников: гранит понизу, витраж у вершины
        a, b = foot[i], foot[(i + 1) % 4]
        long = math.dist(a, b)
        nx, ny = (b[1] - a[1]) / long * 0.12, -(b[0] - a[0]) / long * 0.12
        apex = (x, y, 71)

        def at(u, v, o=0):  # v — ряд снизу, u — место в ряду
            t = v / n
            k = u / (n - v) if v < n else 0
            p = (a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, 9)
            return p[0] + (apex[0] - p[0]) * t + nx * o, p[1] + (apex[1] - p[1]) * t + ny * o, p[2] + (apex[2] - p[2]) * t + 0.1 * o

        def tile(material, p, q, r, k=0.93):
            m = [(p[j] + q[j] + r[j]) / 3 for j in range(3)]
            p, q, r = ([m[j] + (v[j] - m[j]) * k for j in range(3)] for v in (p, q, r))
            quad(material, p, q, r, r, random.random())
        quad('lm_steel', (*a, 9), (*b, 9), apex, apex)
        for v in range(n):
            for u in range(n - v):
                hue = 'lm_stained' if v >= 8 else 'lm_concrete' if (u + v) % 3 else 'lm_sand'
                tile(hue, at(u, v, 1), at(u + 1, v, 1), at(u, v + 1, 1))
                if u + 1 < n - v:
                    tile('lm_stained' if v >= 8 else 'lm_curtain' if (u * 2 + v) % 7 == 0 else 'lm_concrete', at(u + 1, v, 1), at(u + 1, v + 1, 1), at(u, v + 1, 1))
        tube('lm_white', [(*a, 9), apex], 0.45, 5, 1)
    s = longest(foot)
    s.box('lm_dark', s.long / 2 - 9, s.long / 2 + 9, 0, 8, 2, 11)
    s.glass(s.long / 2 - 8, s.long / 2 + 8, 0.4, 7, 8, 3, 11.1)
    f.save()

if need('independence'):
    f = Frame('independence')
    main = max(f.parts, key=lambda p: area(p[3]))[3]
    for low, top, roof, ring in f.parts:
        if ring is not main:
            block(ring, 0, 8, 'lm_white', 'lm_curtain', 8, 3.4, 0.86, 0.8, parapet=0.6)
    top = scale(main, 1.05)
    skin([up(scale(main, 0.97), 0), up(top, 22)], 'lm_skin', 'lm_dark', 5.5, 4.4)
    for a, b, c, d in zip(main, main[1:] + main[:1], top[1:] + top[:1], top):  # белая решётка поверх стекла
        long = math.dist(a, b)
        nx, ny = (b[1] - a[1]) / long, -(b[0] - a[0]) / long
        n = max(2, round(long / 11))
        lo, hi = (lambda u: (a[0] + (b[0] - a[0]) * u + nx * 1.4, a[1] + (b[1] - a[1]) * u + ny * 1.4, 0.5)), (lambda u: (d[0] + (c[0] - d[0]) * u + nx * 1.4, d[1] + (c[1] - d[1]) * u + ny * 1.4, 21.5))
        for k in range(-1, n + 1):
            for p, q in ((k, k + 1.0), (k + 1.0, k)):
                if 0 <= p <= n and 0 <= q <= n:
                    tube('lm_white', [lo(p / n), hi(q / n)], 0.42, 4, 1)
    band(top, 'lm_white', 21, 23.4, 1.6)
    cap('lm_snow', top, 22.4)
    door(facing(main, -1, 0), 26, 8, 9)
    f.save()

if need('arts_university'):  # «Шабыт»: стеклянная чаша-кольцо
    f = Frame('arts_university', 0)
    x, y = centre(f.parts[0][3] if f.parts else f.ring)
    r = max(math.dist(p, (x, y)) for p in f.ring) * 0.985
    circle = lambda q, z: [(x + q * math.cos(i / 72 * TAU), y + q * math.sin(i / 72 * TAU), z) for i in range(72)]
    skin([circle(r, 0.3), circle(r * 0.965, 11), circle(r * 0.92, 22)], 'lm_deep', 'lm_navy', 3.7, 2.6, 0.24)
    lathe('lm_steel', [(r * 0.93, 21.6), (r * 0.94, 23), (r * 0.9, 23.6), (r * 0.66, 22.4), (r * 0.6, 20.5)], (x, y, 0), 72)
    lathe('lm_snow', [(r * 0.9, 23.65), (r * 0.67, 22.5)], (x, y, 0), 72, caps=False)
    lathe('lm_curtain', [(r * 0.61, 20.4), (r * 0.3, 27), (0.1, 29)], (x, y, 0), 36)
    for i in range(36):
        a = i / 36 * TAU
        tube('lm_white', [(x + r * 0.61 * math.cos(a), y + r * 0.61 * math.sin(a), 20.6), (x + r * 0.3 * math.cos(a), y + r * 0.3 * math.sin(a), 27.2), (x, y, 29.2)], 0.14, 4, 1)
    door(Side((x - 9, y - r), (x + 9, y - r)), 14, 7, 8)
    f.save()

if need('national_museum'):  # белые и стеклянные клинья
    f = Frame('national_museum', 0)
    block(f.ring, 0, 6, 'lm_marble', 'lm_curtain', 6, 5, 0.7, 0.6, parapet=0.6)
    hues = ['lm_marble', 'lm_navy', 'lm_marble', 'lm_amber', 'lm_marble', 'lm_navy']
    for i, (low, top, roof, ring) in enumerate(sorted(f.parts, key=lambda p: -(p[1] or 0))):
        x, y = centre(ring)
        far = max(ring, key=lambda p: math.dist(p, (x, y)))
        dx, dy = far[0] - x, far[1] - y
        d = math.hypot(dx, dy)
        high = [(top or 14) * (0.86 + 0.32 * ((p[0] - x) * dx + (p[1] - y) * dy) / d / d) for p in ring]  # крыша взлетает к острому краю
        for k, (a, b) in enumerate(zip(ring, ring[1:] + ring[:1])):
            j = (k + 1) % len(ring)
            quad(hues[i], (*a, 0), (*b, 0), (*b, high[j]), (*a, high[k]), 0)
            s = Side(a, b)
            if s.long > 9:
                n = round(s.long / 5)
                for q in range(n):
                    t0, t1 = (q + 0.12) / n, (q + 0.88) / n
                    z0, z1 = high[k] + (high[j] - high[k]) * t0, high[k] + (high[j] - high[k]) * t1
                    if hues[i] != 'lm_marble':
                        for v in range(4):
                            quad('lm_curtain', s.at(s.long * t0, z0 * (v + 0.1) / 4, 0.1), s.at(s.long * t1, z1 * (v + 0.1) / 4, 0.1), s.at(s.long * t1, z1 * (v + 0.92) / 4, 0.1), s.at(s.long * t0, z0 * (v + 0.92) / 4, 0.1), random.random())
                    elif q % 3 == 1:
                        quad('lm_window', s.at(s.long * t0, 7, 0.1), s.at(s.long * (t0 + (t1 - t0) * 0.35), 7, 0.1), s.at(s.long * (t0 + (t1 - t0) * 0.35), min(z0, z1) - 2, 0.1), s.at(s.long * t0, min(z0, z1) - 2, 0.1), random.random())
        from mathutils import Vector
        from mathutils.geometry import tessellate_polygon
        for a, b, c in tessellate_polygon([[Vector((*p, 0)) for p in ring]]):
            if (ring[b][0] - ring[a][0]) * (ring[c][1] - ring[a][1]) - (ring[b][1] - ring[a][1]) * (ring[c][0] - ring[a][0]) < 0:
                b, c = c, b
            quad('lm_snow', (*ring[a], high[a]), (*ring[b], high[b]), (*ring[c], high[c]), (*ring[c], high[c]))
    door(facing(f.ring, 0, -1), 18, 6, 7)
    f.save()

if need('kazakh_eli'):  # стела с птицей Самұрық и колоннада
    f = Frame('kazakh_eli', -14.5)
    for k in range(5):
        lathe('lm_granite', [(22 - k * 2.2, k * 0.5), (22 - k * 2.2, k * 0.5 + 0.5)], (0, 0, 0), 48)
    lathe('lm_marble', [(5.5, 2.5), (5.5, 6), (4.4, 7), (3.4, 9), (2.7, 80), (3.4, 81), (4.2, 83), (4.2, 84), (2, 84.4)], (0, 0, 0), 24)
    for z in (22, 38, 54, 70):
        lathe('lm_gold', [(3.4 - z * 0.009, z), (3.7 - z * 0.009, z + 0.4), (3.4 - z * 0.009, z + 0.8)], (0, 0, 0), 24)
    ball('lm_gold', 1.7, (0, 0, 86), (1, 0.8, 1.2), 3)  # Самұрық с поднятыми крыльями
    for s in (-1, 1):
        for k in range(6):
            tube('lm_gold', [(s * 0.6, 0, 85.6 + k * 0.2), (s * (2.4 + k * 0.25), 0, 87.4 + k * 0.7), (s * (3.6 - k * 0.15), 0, 89.6 + k * 0.75)], 0.24, 5, 3)
    ball('lm_gold', 0.6, (0, -0.8, 88.2), (1, 1, 1), 2)
    for s in (-1, 1):  # дуги колоннады по бокам
        pts = [(s * 30 * math.sin(math.radians(35 + k * 9)), 6 - 30 * math.cos(math.radians(35 + k * 9))) for k in range(10)]
        columns(pts, 0.8, 12, 0.8, 'lm_marble')
        if s < 0:
            pts = pts[::-1]
        for a, b in zip(pts, pts[1:]):
            q = Side(a, b)
            q.box('lm_marble', -0.5, q.long + 0.5, 12, 13.6, -1.2, 1.2)
            q.box('lm_granite', -0.5, q.long + 0.5, 0, 0.8, -2, 2)
    f.save()

# ================= мечети =================
if need('hazret_sultan'):
    f = Frame('hazret_sultan', 45 - 14.5 + 9)
    pts = f.ring
    x0, y0, x1, y1 = bounds(pts)
    classic(pts, 15, 'lm_marble', 'lm_white', 0, 'lm_window', 7, 4.4, 0.42, base=False)
    for s in walls(pts, 6):
        for k in range(max(1, round(s.long / 6))):
            u = s.long * (k + 0.5) / max(1, round(s.long / 6))
            s.arch(u, 1.2, 12.6, 3.4, 'lm_white', 'lm_window', 0.45, 0.4, 0.35)
    domes = sorted(f.parts, key=lambda p: -area(p[3]))
    x, y = centre(domes[0][3])
    block(rect(x - 21, y - 21, x + 21, y + 21), 15, 24, 'lm_marble', 'lm_window', 9, 4, 0.36, 0.6, cornice='lm_white')
    drum(x, y, 24, 31, 14.5, 'lm_marble', 28)
    bulb('lm_marble', x, y, 31, 14.4, 21, 'lm_steel')
    for dx in (-1, 1):
        for dy in (-1, 1):
            drum(x + dx * 16.5, y + dy * 16.5, 24, 26.5, 4.2, 'lm_marble', 14)
            bulb('lm_marble', x + dx * 16.5, y + dy * 16.5, 26.5, 4.2, 6)
            minaret(x + dx * 27, y + dy * 25, 77, 2.3)
    x2, y2 = centre(domes[1][3])
    drum(x2, y2, 15, 19, 8.6, 'lm_marble', 20)
    bulb('lm_marble', x2, y2, 19, 8.5, 12)
    s = min((s for s in walls(pts, 12)), key=lambda s: math.dist(s.at(s.long / 2, 0)[:2], (x2 * 2 - x, y2 * 2 - y)))
    s.box('lm_marble', s.long / 2 - 8, s.long / 2 + 8, 0, 20, 0, 3)
    s.arch(s.long / 2, 0.3, 17.5, 11, 'lm_white', 'lm_turquoise', 3.1, 0.6, 0.35)
    door(Side(s.at(s.long / 2 - 4, 0, 3)[:2], s.at(s.long / 2 + 4, 0, 3)[:2]), 6, 5, 1.2)
    f.save()

if need('mosque_nur'):
    f = Frame('mosque_nur')
    pts = f.ring
    classic(pts, 16, 'lm_marble', 'lm_gold', 0, 'lm_window', 8, 4.6, 0.4, base=False)
    for s in walls(pts, 7):
        n = max(1, round(s.long / 6.4))
        for k in range(n):
            s.arch(s.long * (k + 0.5) / n, 1, 13.4, 3.6, 'lm_white', 'lm_navy', 0.45, 0.4, 0.35)
    big = max(f.parts, key=lambda p: area(p[3]) if p[2] == 'dome' else 0)
    x, y = centre(big[3])
    r = radius(big[3])
    block(scale([(x - 18, y - 18), (x + 18, y - 18), (x + 18, y + 18), (x - 18, y + 18)], 1), 16, 22, 'lm_marble', 'lm_window', 6, 4, 0.4, 0.6, cornice='lm_gold')
    drum(x, y, 22, 27, r, 'lm_marble', 26)
    bulb('lm_gold', x, y, 27, r, r * 1.35, 'lm_amber')
    x0, y0, x1, y1 = bounds(pts)
    for dx in (-1, 1):
        for dy in (-1, 1):
            drum(x + dx * 14, y + dy * 14, 22, 24, 3.6, 'lm_marble', 14)
            bulb('lm_gold', x + dx * 14, y + dy * 14, 24, 3.6, 5)
    cx, cy = centre(pts)
    for k in range(4):  # малые купола над двором
        q = (cx + (cx - x) * (0.4 + k * 0.32), cy + (cy - y) * (0.4 + k * 0.32))
        drum(*q, 16, 18, 3.4, 'lm_marble', 12)
        bulb('lm_gold', *q, 18, 3.4, 4.6)
    for p in f.parts:
        if p[2] != 'dome':
            minaret(*centre(p[3]), 62, 1.9)
    f.save()

if need('grand_mosque'):
    f = Frame('grand_mosque')
    # 188 частей на карте: молитвенный зал с куполами, галереи двора, четыре минарета
    for low, top, roof, ring in f.parts:
        r = radius(ring)
        x, y = centre(ring)
        high = top or (16 if area(ring) > 60 else 12)
        if (high > 45 and r < 7) or area(ring) < 4:  # это минареты
            continue
        if roof == 'dome' or (len(ring) > 7 and high < 60 and area(ring) > 0.8 * math.pi * r * r * 0.9 and r < 9):
            if r > 18:
                drum(x, y, 39, 50, r * 0.97, 'lm_marble', 36, 'lm_navy')
                bulb('lm_azure', x, y, 50, r * 0.95, 34, 'lm_white', seg=56)
            elif r > 9:
                drum(x, y, 30, 38, r * 0.92, 'lm_marble', 20, 'lm_navy')
                bulb('lm_azure', x, y, 38, r * 0.9, r * 1.1, 'lm_white', seg=32)
            else:
                z = max(12, high - r)
                lathe('lm_marble', [(r * 0.9, max(low, z - 3)), (r * 0.9, z - 0.3), (r * 0.98, z), (r * 0.88, z + 0.2)], (x, y, 0), 14)
                bulb('lm_azure' if r > 4 else 'lm_marble', x, y, z, r * 0.88, r * 1.25, seg=24 if r > 4 else 12)
        else:
            block(ring, low, min(high, 39), 'lm_marble', 'lm_window' if area(ring) > 160 else None, 8, 5.2, 0.4, 0.66, cornice='lm_white' if r > 8 else None, parapet=0.6)
    stood = []
    for p in f.parts:
        q = centre(p[3])
        if (p[1] or 0) > 45 and radius(p[3]) < 7 and all(math.dist(q, o) > 9 for o in stood):
            stood.append(q)
            minaret(*q, 118, 3.4, rings=(0.3, 0.52, 0.74))
    outer = f.ring
    for s in walls(outer, 9):
        n = max(1, round(s.long / 7))
        for k in range(n):
            s.arch(s.long * (k + 0.5) / n, 0.6, 9.6, 4, 'lm_white', 'lm_navy', 0.3, 0.4, 0.35)
    f.save()

# ================= театры и музеи =================
if need('opera_astana'):
    f = Frame('opera_astana')
    x0, y0, x1, y1 = bounds(f.ring)
    classic(f.ring, 19, 'lm_beige', 'lm_white', 0, 'lm_window', 6.2, 5, 0.4)
    for low, top, roof, ring in f.parts:
        if (top or 0) > 22:
            classic(ring, 29, 'lm_beige', 'lm_white', 19, 'lm_window', 5, 5.4, 0.34, base=False)
    front = facing(f.ring, 0, -1, 25)  # портик к площади
    n, wide = 10, front.long - 3
    for k in range(5):
        front.box('lm_granite', -2 + k * 0.4, front.long + 2 - k * 0.4, 0, 0.5 * (k + 1), 0, 13 - k * 0.7)
    front.columns(2.4, front.long - 2.4, n, 2.5, 19, 1.05, 7.6, 'lm_white')
    front.box('lm_beige', 0, front.long, 19, 22.4, 0, 9)
    front.box('lm_white', -0.6, front.long + 0.6, 22.4, 23.2, 0, 9.6)
    front.shape('lm_beige', [(0.4, 23.2), (front.long - 0.4, 23.2), (front.long / 2, 30.4)], 0, 8.6)
    front.shape('lm_white', [(4, 24), (front.long - 4, 24), (front.long / 2, 29)], 8.6, 8.8)
    for k in range(9):
        front.arch(front.long * (k + 0.5) / 9, 2.8, 15, 3.4, 'lm_white', 'lm_warm' if k % 2 else 'lm_window', 0.3, 0.3)
    m = front.at(front.long / 2, 30.4, 7.6)
    lathe('lm_bronze', [(2.6, 0), (2.6, 0.8), (1.4, 1), (0.8, 2.4), (1.1, 3), (0.5, 3.8), (0.1, 4.2)], m, 10)
    for s in (-1, 1):  # кони
        for j in (1.8, 3.4):
            q = front.at(front.long / 2 + s * j, 0, 9)
            ball('lm_bronze', 0.9, (q[0], q[1], 31.6 - j * 0.35 + 0.5), (0.6, 1.5, 0.9), 2)
            tube('lm_bronze', [(q[0], q[1], 32 - j * 0.35), front.at(front.long / 2 + s * j, 34 - j * 0.35, 10.4)], 0.42, 6, 1)
    f.save()

if need('concert_hall'):  # лепестки
    f = Frame('concert_hall', 0)
    x, y = centre(f.ring)
    for low, top, roof, ring in sorted(f.parts, key=lambda p: -area(p[3])):
        cx, cy = centre(ring)
        r = radius(ring)
        thin = area(ring) < 700
        if thin:
            out = [(px + (px - x) * 0.05, py + (py - y) * 0.05) for px, py in ring]
            high = (top or 16) * 1.12
            n = max(14, len(ring))
            loft('lm_petal', [up(ring, 0), up(out, high)], 2, 'lm_petal2')
            cap('lm_petal', out, high)
            for s in walls(ring, 3):  # панели разной тени
                q = max(1, round(s.long / 3))
                for k in range(q):
                    for v in range(5):
                        if (k * 7 + v * 5) % 4 == 0:
                            s.panel('lm_petal2', s.long * k / q + 0.15, s.long * (k + 1) / q - 0.15, high * v / 5 + 0.15, high * (v + 1) / 5 - 0.15, 0.2 + v * 0.25)
        else:
            block(ring, 0, (top or 16) - 1.5, 'lm_dark', 'lm_curtain', 4.6, 2.6, 0.92, 0.88, parapet=0.4, roof='lm_grey')
    door(facing(f.ring, 0, 1, 6), 16, 6, 7)
    f.save()

if need('ballet'):
    f = Frame('ballet')
    block(f.ring, 0, 9, 'lm_marble', 'lm_curtain', 9, 5.4, 0.6, 0.72, ('lm_marble', 0.8), 0.6, cornice='lm_white')
    x0, y0, x1, y1 = bounds(f.ring)
    cells = [(0.03, 0.24, 17), (0.32, 0.5, 23), (0.76, 0.96, 15)]
    long = y1 - y0
    for a, b, high in cells:  # три зала над общим нижним этажом
        ys = (y1 - long * a, y1 - long * b)
        mid = [p for p in f.ring if ys[1] <= p[1] <= ys[0]]
        if len(mid) < 2:
            continue
        xa, xb = min(p[0] for p in mid) + 3, max(p[0] for p in mid) - 3
        r = rect(xa, ys[1] + 2, xb, ys[0] - 2)
        tower(r, high, 'lm_curtain', 'lm_marble', 'lm_gold', 9, 4.4, 2.6, 9, 0)
        band(r, 'lm_marble', high - 0.6, high + 1.4, 0.8)
        cap('lm_snow', r, high + 0.8)
    door(longest(f.ring), 20, 7, 8)
    f.save()

if need('circus_astana'):  # летающая тарелка
    f = Frame('circus_astana', 0)
    block(f.ring, 0, 7, 'lm_concrete', 'lm_curtain', 7, 4, 0.7, 0.62, parapet=0.8)
    ring = [p for p in f.ring if p[0] > 0]  # круглая часть — восточная
    x0, y0, x1, y1 = bounds(ring)
    pts = sorted(f.ring, key=lambda p: -p[1])
    r = 32
    x = x1 - r - 1
    y = max(p[1] for p in f.ring) - r
    prof = [(r * 0.62, 7), (r * 0.7, 9), (r * 1.18, 15), (r * 1.3, 17), (r * 1.3, 18.2), (r * 1.12, 20), (r * 0.72, 23.5), (r * 0.5, 25)]
    lathe('lm_steel', prof, (x, y, 0), 72)
    lathe('lm_roofblue', [(r * 0.5, 25), (r * 0.44, 28), (r * 0.28, 31), (r * 0.06, 32.4)], (x, y, 0), 48)
    for i in range(36):  # иллюминаторы и рёбра
        a, b = (i + 0.2) / 36 * TAU, (i + 0.8) / 36 * TAU
        P = lambda q, k, z: (x + k * math.cos(q), y + k * math.sin(q), z)
        quad('lm_warm' if i % 2 else 'lm_curtain', P(a, r * 1.306, 17.1), P(b, r * 1.306, 17.1), P(b, r * 1.306, 18.1), P(a, r * 1.306, 18.1), random.random())
        quad('lm_curtain', P(a, r * 0.8, 9.9), P(b, r * 0.8, 9.9), P(b, r * 1.08, 13.6), P(a, r * 1.08, 13.6), random.random())
        q = i / 36 * TAU
        tube('lm_white', [P(q, k * r, z + 0.1) for k, z in ((1.3, 18.2), (1.12, 20), (0.72, 23.5), (0.5, 25))], 0.16, 4, 1)
    lathe('lm_steel', [(0.5, 32), (0.3, 40)], (x, y, 0), 8)
    door(Side((x - 9, y - r * 0.9), (x + 9, y - r * 0.9)), 16, 6, 14)
    f.save()

# ================= башни =================
if need('ktz'):
    f = Frame('ktz')
    block(f.ring, 0, 32, 'lm_dark', 'lm_navy', 4, 2.6, 0.9, 0.84, parapet=1)
    band(f.ring, 'lm_steel', 31.6, 33, 0.4)
    for low, top, roof, ring in f.parts:
        q = even(ring, 44)
        x, y = centre(ring)
        flat = lambda k, z, slope=0: [(x + (a - x) * k, y + (b - y) * k, z + slope * (b - y)) for a, b in q]
        skin([flat(1, 32), flat(1, top * 0.55), flat(0.985, top - 26), flat(0.94, top - 7, 0.32)], 'lm_navy', 'lm_steel', 4.1, 2.8, 0.3)
        loft('lm_steel', [flat(0.94, top - 7, 0.32), flat(0.6, top - 5, 0.32), flat(0.01, top - 4, 0.32)])
        for v in range(6):
            z = 40 + (top - 70) * v / 5
            tube('lm_led', [(a, b, c) for a, b, c in flat(1.004, z) + flat(1.004, z)[:1]], 0.14, 4, 1)
        tube('lm_white', [(x, y, top - 6), (x, y, top + 8)], 0.25, 5, 1)
    s = longest(f.ring)
    door(s, 18, 7, 9)
    f.save()

if need('transport_tower'):  # «зажигалка»
    f = Frame('transport_tower')
    block(f.ring, 0, 16, 'lm_white', 'lm_curtain', 4, 3, 0.78, 0.7, parapet=1, cornice='lm_steel')
    q = even(f.parts[0][3], 48)
    x, y = centre(f.parts[0][3])
    tip = max(q, key=lambda p: math.dist(p, (x, y)))
    dx, dy = tip[0] - x, tip[1] - y
    d = math.hypot(dx, dy)

    def at(k, z, rise=0):  # верх срезан наискось и поднимается к острому краю
        return [(x + (a - x) * k, y + (b - y) * k, z + rise * (((a - x) * dx + (b - y) * dy) / d / d)) for a, b in q]
    skin([at(1, 16), at(1.03, 60), at(1, 100), at(0.9, 128, 24)], 'lm_amber', 'lm_bronze', 4, 2.4, 0.26)
    loft('lm_steel', [at(0.9, 128, 24), at(0.5, 129, 24), at(0.01, 130, 24)])
    tube('lm_white', at(0.905, 128.4, 24) + at(0.905, 128.4, 24)[:1], 0.6, 6, 1)
    door(longest(f.ring), 16, 6, 7)
    f.save()

for name, top_, others in (('emerald', 210, []), ('emerald_b', 182, [])):  # башни, которые раскрываются кверху
    if not need(name):
        continue
    f = Frame(name)
    block(f.ring, 0, 15, 'lm_dark', 'lm_emerald', 5, 3, 0.9, 0.82, parapet=1, cornice='lm_steel')
    ring = max(f.parts, key=lambda p: p[1] or 0)[3]
    q = even(ring, 40)
    x, y = centre(ring)
    side = 1 if name == 'emerald' else -1
    at = lambda z, k, lean: [(x + (a - x) * k + lean * side, y + (b - y) * k, z) for a, b in q]
    skin([at(15, 1, 0), at(top_ * 0.5, 0.985, 0), at(top_ * 0.72, 0.98, 1), at(top_ * 0.88, 1.03, 4), at(top_, 1.14, 10)], 'lm_emerald', 'lm_dark', 4, 3, 0.3)
    loft('lm_steel', [at(top_, 1.14, 10), at(top_ - 3, 0.6, 9), at(top_ - 3, 0.01, 9)])
    tube('lm_white', at(top_, 1.15, 10) + at(top_, 1.15, 10)[:1], 0.4, 5, 1)
    for k in range(1, 9):
        z = 15 + (top_ * 0.72 - 15) * k / 9
        tube('lm_steel', at(z, 1.0, 0) + at(z, 1.0, 0)[:1], 0.22, 4, 1)
    door(longest(f.ring), 16, 6, 8)
    f.save()

if need('north_lights'):  # волна «Северного сияния»
    f = Frame('north_lights')
    block(f.ring, 0, 9, 'lm_granite', 'lm_curtain', 4.5, 4, 0.8, 0.72, parapet=1, roof='lm_concrete')
    for (low, top, roof, ring), high in zip(sorted(f.parts, key=lambda p: -p[1]), (180, 152, 128)):
        x, y = centre(ring)
        r = radius(ring) / 1.12
        n = 56

        def at(t):  # этажи поворачиваются, стороны выгибаются волной
            turn, out = 0.62 * math.sin(t * math.pi * 1.25), []
            for i in range(n):
                a = i / n * TAU
                k = r / (abs(math.cos(a)) ** 5 + abs(math.sin(a)) ** 5) ** (1 / 5) * (1 + 0.05 * math.sin(a * 2 + t * 7))
                out.append((x + k * math.cos(a + turn), y + k * math.sin(a + turn), 9 + (high - 9) * t))
            return out
        rows = 14
        skin([at(k / rows) for k in range(rows + 1)], 'lm_navy', 'lm_steel', 4, 3.2, 0.34)
        loft('lm_steel', [at(1), [(x + (a - x) * 0.01, y + (b - y) * 0.01, high + 1) for a, b, _ in at(1)]])
        for k in range(1, rows, 2):
            tube('lm_led', [(x + (a - x) * 1.006, y + (b - y) * 1.006, c) for a, b, c in at(k / rows) + at(k / rows)[:1]], 0.13, 4, 1)
    door(longest(f.ring), 14, 6, 7)
    f.save()

if need('talan'):
    f = Frame('talan')
    block(f.ring, 0, 13, 'lm_sand', 'lm_curtain', 4.4, 3.2, 0.7, 0.7, ('lm_sand', 0.6), 0.5, parapet=1, cornice='lm_bronze')
    tall = sorted((p for p in f.parts if (p[1] or 0) > 60), key=lambda p: -p[1])
    for (low, top, roof, ring), high in zip(tall, (145, 121)):
        tower(ring, high - 14, 'lm_amber', 'lm_dark', 'lm_steel', 13, 4, 2.4, 6, 0, rib=('lm_steel', 0.3))
        block(scale(ring, 0.86), high - 14, high, 'lm_dark', 'lm_amber', 4.6, 2.4, 0.9, 0.86, parapet=1.4)
        band(scale(ring, 0.86), 'lm_warm', high + 0.4, high + 0.9, 0.1)
    door(longest(f.ring), 16, 6, 8)
    f.save()

if need('abu_dhabi'):  # самая высокая башня Центральной Азии и подиум
    f = Frame('abu_dhabi')
    block(f.ring, 0, 22, 'lm_grey', 'lm_curtain', 5.5, 3.4, 0.86, 0.8, ('lm_steel', 0.4), 0.5, parapet=1.2, cornice='lm_white')
    x, y = centre(f.ring)
    w, d = 21, 17
    body = lambda k, m=1: rect(x - w * k, y - d * k * m, x + w * k, y + d * k * m)
    tower(body(1), 232, 'lm_skin', 'lm_dark', 'lm_white', 22, 4, 2.4, 10, 0, rib=('lm_steel', 0.35), cap_=False)
    tower(rect(x - w, y - d, x + w * 0.55, y + d), 276, 'lm_skin', 'lm_dark', 'lm_white', 232, 4, 2.4, 11, 0, rib=('lm_steel', 0.35))
    cap('lm_snow', body(1), 232)
    tower(rect(x - w, y - d, x + w * 0.1, y + d * 0.6), 304, 'lm_skin', 'lm_dark', 'lm_white', 276, 4, 2.4, 9, 0, rib=('lm_steel', 0.35))
    band(rect(x - w, y - d, x + w * 0.1, y + d * 0.6), 'lm_white', 303, 310, 0.5)
    for s in walls(body(1)):
        for u in (0, s.long):
            s.box('lm_white', u - 0.5, u + 0.5, 22, 232, 0, 0.6)
    door(longest(f.ring), 20, 7, 9, words='САУДА ОРТАЛЫҒЫ')
    f.save()
for name, high in (('abu_dhabi_b', None), ('abu_dhabi_c', None)):
    if need(name):
        f = Frame(name)
        for low, top, roof, ring in f.parts:
            tower(ring, (top or 40) * 1.1, 'lm_skin' if name.endswith('c') else 'lm_curtain', 'lm_dark' if name.endswith('c') else 'lm_beige', 'lm_white', 0, 4, 2.6, 5, 3)
        door(longest(f.ring), 12, 6, 6)
        f.save()

if need('triumph'):  # сталинский ампир: ступенчатая башня со шпилем
    f = Frame('triumph')
    block(f.ring, 0, 9, 'lm_granite', 'lm_curtain', 4.5, 4, 0.6, 0.7, parapet=0.8)
    order = sorted(f.parts, key=lambda p: p[1] or 0)
    for low, top, roof, ring in order:
        x, y = centre(ring)
        r = radius(ring)
        classic(ring, top * 0.94, 'lm_sand', 'lm_white', 0, 'lm_window', 3.4, 3.6, 0.42)
        if top < 60 and area(ring) < 900:  # угловые дома с башенками
            block(scale(ring, 0.62), top * 0.94, top + 5, 'lm_sand', 'lm_window', 4, 3, 0.4, 0.6, cornice='lm_white', roof=None)
            pyramid_roof(scale(ring, 0.62), top + 5, 8, 'lm_brown')
            spire(x, y, top + 12, 5, 0.3)
        elif top < 100 and area(ring) > 1000:
            for px, py in scale(ring, 0.86)[::max(1, len(ring) // 4)][:4]:
                block(rect(px - 3, py - 3, px + 3, py + 3), top * 0.94, top + 8, 'lm_sand', 'lm_window', 4, 3, 0.4, 0.6, cornice='lm_white', roof=None)
                pyramid_roof(rect(px - 3, py - 3, px + 3, py + 3), top + 8, 6, 'lm_brown')
    low, top, roof, ring = order[-1]
    x, y = centre(ring)
    block(scale(ring, 0.72), top * 0.94, top + 9, 'lm_sand', 'lm_window', 4, 3, 0.42, 0.6, ('lm_white', 0.5), 0.5, cornice='lm_white')
    lathe('lm_sand', [(6, top + 9), (6, top + 16), (5, top + 16.5), (3.6, top + 19), (3.4, top + 22)], (x, y, 0), 12)
    columns([(x + 6.4 * math.cos(i / 12 * TAU), y + 6.4 * math.sin(i / 12 * TAU)) for i in range(12)], top + 9, top + 16, 0.4)
    spire(x, y, top + 21, 142 - top - 21 if top < 115 else 16, 1.0)
    door(longest(f.ring), 12, 6, 6, plate='lm_beige')
    f.save()

if need('moskva_bc'):
    f = Frame('moskva_bc')
    block(f.ring, 0, 13, 'lm_dark', 'lm_curtain', 4.4, 3, 0.86, 0.8, parapet=1, cornice='lm_steel')
    ring = min((p[3] for p in f.parts if area(p[3]) > 700), key=area)
    q = even(ring, 44)
    x, y = centre(ring)
    at = lambda z, k, rise=0: [(x + (a - x) * k, y + (b - y) * k, z + rise * (a - x)) for a, b in q]
    skin([at(13, 1), at(60, 1), at(96, 0.97, 0.24)], 'lm_navy', 'lm_white', 4, 2.8, 0.36)
    loft('lm_steel', [at(96, 0.97, 0.24), at(97, 0.01, 0.24)])
    door(longest(f.ring), 14, 6, 7, words='МӘСКЕУ', sign='lm_sign_red')
    f.save()
if need('spb_bc'):
    f = Frame('spb_bc')
    block(f.ring, 0, 13, 'lm_beige', 'lm_curtain', 4.4, 3, 0.7, 0.7, parapet=1, cornice='lm_white')
    ring = min((p[3] for p in f.parts), key=lambda p: abs(area(p) - 700))
    q = even(ring, 40)
    x, y = centre(ring)
    at = lambda z, k: [(x + (a - x) * k, y + (b - y) * k, z) for a, b in q]
    skin([at(13, 1), at(74, 1)], 'lm_curtain', 'lm_beige', 3.8, 2.6, 0.7)
    lathe('lm_white', [(radius(ring) + 0.8, 73), (radius(ring) + 1, 75), (radius(ring) - 2, 75.4), (radius(ring) * 0.6, 80), (0.1, 84)], (x, y, 0), 40)
    spire(x, y, 83, 14, 0.5)
    door(longest(f.ring), 14, 6, 7, words='САНКТ-ПЕТЕРБУРГ')
    f.save()

# ================= правительственный квартал =================
estate('ministries', 'lm_yellow', 'lm_white', least=10.8)
estate('ministries_b', 'lm_yellow', 'lm_white', least=10.8)
estate('kmg_a', 'lm_beige', 'lm_white', 'lm_curtain', least=25)
estate('kmg_b', 'lm_beige', 'lm_white', 'lm_curtain', least=25)
estate('mfa', 'lm_beige', 'lm_white', blue='lm_roofblue')
estate('defence', 'lm_beige', 'lm_white', least=18)
estate('mazhilis', 'lm_beige', 'lm_white', 'lm_curtain', least=14)
estate('senate', 'lm_beige', 'lm_white', 'lm_curtain', least=12, blue='lm_azure')
estate('government', 'lm_white', 'lm_steel', 'lm_navy', least=15)
estate('supreme_court', 'lm_marble', 'lm_white', least=18, blue='lm_bluegrey')
estate('etalon', 'lm_grey', 'lm_white', 'lm_curtain', least=22)
estate('arc_north', 'lm_beige', 'lm_roofblue', 'lm_curtain', least=8)
if need('arc_south'):
    f = Frame('arc_south')
    classic(f.ring, 40, 'lm_beige', 'lm_roofblue', 0, 'lm_curtain')
    door(longest(f.ring), 14, 6, 6)
    f.save()
if need('kazmedia'):  # телецентр: стеклянный корпус с башней
    f = Frame('kazmedia')
    block(f.ring, 0, 19, 'lm_white', 'lm_curtain', 4.6, 3, 0.84, 0.78, parapet=1, cornice='lm_steel')
    x, y = centre(f.parts[0][3]) if f.parts else centre(f.ring)
    ring = rect(x - 14, y - 13, x + 14, y + 13)
    tower(ring, 92, 'lm_navy', 'lm_white', 'lm_white', 19, 4, 2.4, 5, 0)
    loft('lm_white', [up(scale(ring, 1.02), 92), up(scale(ring, 1.12), 98)])
    cap('lm_snow', scale(ring, 1.12), 98)
    for k in range(4):
        tube('lm_red' if k % 2 else 'lm_white', [(x, y, 98 + k * 6), (x, y, 104 + k * 6)], 0.5 - k * 0.09, 6, 1)
    door(longest(f.ring), 18, 7, 8, words='МЕДИА ОРТАЛЫҒЫ')
    f.save()
if need('president_library'):  # стеклянный глаз
    f = Frame('president_library', 0)
    q = even(f.ring, 60)
    x, y = centre(f.ring)
    at = lambda z, k, dy=0: [(x + (a - x) * k, y + (b - y) * k + dy, z) for a, b in q]
    skin([at(0.2, 0.86), at(8, 0.96), at(18, 1.05), at(24, 1.0)], 'lm_skin', 'lm_steel', 4, 3, 0.3)
    loft('lm_white', [at(24, 1.0), at(27, 0.8), at(28.5, 0.5)])
    loft('lm_curtain', [at(28.6, 0.5), at(30.5, 0.25), at(31, 0.01)])
    tube('lm_white', at(18, 1.06) + at(18, 1.06)[:1], 0.7, 6, 1)
    door(facing(f.ring, 0, -1, 4), 9, 5, 10)
    f.save()

# ================= ЭКСПО =================
if need('expo_sphere'):
    f = Frame('expo_sphere', 0)
    x, y = centre(max(f.parts, key=lambda p: p[1] or 0)[3])
    foot = max(f.parts, key=lambda p: -(p[1] or 99))[3]
    block(foot, 0, 7, 'lm_white', 'lm_curtain', 7, 3.6, 0.88, 0.8, parapet=0.6)
    r, z0 = 40, 52
    n, rows = 48, 18
    P = lambda i, k, o=0: ((r + o) * math.cos(math.radians(-68 + k * 142 / rows)) * math.cos(i / n * TAU) + x, (r + o) * math.cos(math.radians(-68 + k * 142 / rows)) * math.sin(i / n * TAU) + y, z0 + (r + o) * math.sin(math.radians(-68 + k * 142 / rows)))
    for k in range(rows):
        for i in range(n):
            a, b, c, d = P(i, k), P(i + 1, k), P(i + 1, k + 1), P(i, k + 1)
            quad('lm_steel', a, b, c, d)
            for tri in ((a, b, c), (a, c, d)) if (i + k) % 2 else ((a, b, d), (b, c, d)):
                m = [sum(p[j] for p in tri) / 3 for j in range(3)]
                q = [[m[j] + (p[j] - m[j]) * 0.9 for j in range(3)] for p in tri]
                q = [[(p[0] - x) * 1.004 + x, (p[1] - y) * 1.004 + y, (p[2] - z0) * 1.004 + z0] for p in q]
                quad('lm_deep', *q, q[2], random.random())
    k = rows
    rim = r * math.cos(math.radians(74))
    lathe('lm_white', [(rim, z0 + r * 0.955), (rim + 0.6, z0 + r * 0.98), (rim, z0 + r), (rim * 0.86, z0 + r * 0.95), (rim * 0.5, z0 + r * 0.9)], (x, y, 0), 32)
    for s in (-1, 1):  # два ветряка в проёме наверху
        lathe('lm_white', [(1.2, z0 + r * 0.9), (1.4, z0 + r * 0.97), (0.4, z0 + r * 1.0)], (x + s * 5, y, 0), 10)
    lathe('lm_concrete', [(r * 0.5, 0), (r * 0.46, 7), (r * 0.42, 15)], (x, y, 0), 32)
    for i in range(16):
        a = i / 16 * TAU
        tube('lm_white', [(x + r * 0.95 * math.cos(a), y + r * 0.95 * math.sin(a), 0), (x + r * 0.62 * math.cos(a + 0.2), y + r * 0.62 * math.sin(a + 0.2), z0 - r * 0.8)], 0.7, 6, 1)
    door(Side((x - 9, y - 44), (x + 9, y - 44)), 16, 6, 8)
    f.save()

for name in ('expo_c1', 'expo_c2', 'expo_c3', 'expo_c4'):  # павильоны-лепестки вокруг сферы
    if need(name):
        f = Frame(name, 0)
        q = even(f.ring, 90)
        x, y = centre(f.ring)
        wave = [15.5 + 3 * math.sin(i / 90 * TAU * 3 + 1) for i in range(90)]
        loft('lm_dark', [up(scale(q, 0.95), 0), [(a, b, wave[i] - 1.5) for i, (a, b) in enumerate(scale(q, 0.95))]])
        skin([up(scale(q, 0.952), 0.3), [(a, b, wave[i] - 1.9) for i, (a, b) in enumerate(scale(q, 0.952))]], 'lm_curtain', 'lm_steel', 4.2, 2.8, 0.3)
        rise = lambda k, up_: [(x + (a - x) * k, y + (b - y) * k, wave[i] * (0.35 + 0.65 * min(1, k)) + (1 - 0.65 * min(1, k) - 0.35) * 21 + up_) for i, (a, b) in enumerate(q)]
        loft('lm_white', [rise(0.95, -1.7), rise(1.0, -1.2), rise(1.0, 0)])
        loft('lm_snow', [rise(1.0, 0), rise(0.8, 0.8), rise(0.55, 1.2), rise(0.3, 1.4), rise(0.01, 1.5)], 6, 'lm_steel')
        for i in range(0, 90, 6):
            a, b = scale(q, 0.985)[i]
            tube('lm_white', [(a, b, 0), (*scale(q, 0.975)[i], wave[i] - 1.4)], 0.32, 5, 1)
        f.save()
mall('mega_silk_way', 17, 'lm_white', 'lm_turquoise', glass=0.2, face=(0, 1))
if need('congress'):
    f = Frame('congress')
    q = even(f.ring, 80)
    x, y = centre(f.ring)
    at = lambda z, k: [(x + (a - x) * k, y + (b - y) * k, z) for a, b in q]
    skin([at(0.2, 0.95), at(20, 0.97)], 'lm_curtain', 'lm_dark', 5, 3, 0.3)
    loft('lm_marble', [at(19.6, 0.96), at(20.4, 1.03), at(23, 1.04), at(23.4, 1.02)])
    loft('lm_snow', [at(23.4, 1.02), at(25, 0.6), at(25.6, 0.01)])
    for i in range(0, 80, 2):
        a, b = scale(q, 1.02)[i]
        tube('lm_marble', [(a, b, 0), (a, b, 20.6)], 0.5, 6, 1)
    door(longest(f.ring), 22, 7, 9, words='КОНГРЕСС-ОРТАЛЫҚ')
    f.save()

# ================= спорт =================
f = shell('astana_arena', 26, 34, 'lm_white', stripes='lm_steel')
if f:  # раздвижная крыша на двух фермах
    x, y = centre(f.ring)
    x0, y0, x1, y1 = bounds(f.ring)
    for s in (-1, 1):
        tube('lm_white', [(x + s * 34, y + (y1 - y0) * 0.47 * math.sin(t), 25 + 17 * math.cos(t)) for t in (-1.5 + k * 0.25 for k in range(13))], 1.2, 6, 1)
        tube('lm_steel', [(x + s * 34, y + (y1 - y0) * 0.47 * math.sin(t), 31 + 17 * math.cos(t) * 0.55) for t in (-1.2 + k * 0.24 for k in range(11))], 0.6, 5, 1)
    f.save()
f = shell('velodrome', 14, 24, 'lm_blue', roof='lm_steel', stripes='lm_white')
if f:  # гребни «шлема велосипедиста»
    x, y = centre(f.ring)
    x0, y0, x1, y1 = bounds(f.ring)
    for k in range(-3, 4):
        w = (x1 - x0) * 0.13 * k
        tube('lm_blue' if k % 2 else 'lm_white', [(x + w * (1 - 0.25 * abs(t)), y + (y1 - y0) * 0.44 * t, 14 + 12 * (1 - t * t) * (1 - (k / 4.4) ** 2) + 0.6) for t in (-1 + i / 8 for i in range(17))], 0.9, 6, 1)
    f.save()
if need('barys_arena'):  # шайба и тренировочный каток
    f = Frame('barys_arena')
    block(f.ring, 0, 14, 'lm_white', 'lm_navy', 4.6, 4, 0.8, 0.74, parapet=1, cornice='lm_blue')
    right = [p for p in f.ring if p[0] > bounds(f.ring)[2] - 60]
    x0, y0, x1, y1 = bounds(right)
    r = (y1 - y0) / 2 * 0.97
    x, y = x1 - r, (y0 + y1) / 2
    ring = [(x + r * math.cos(i / 80 * TAU), y + r * math.sin(i / 80 * TAU)) for i in range(80)]
    at = lambda z, k: up(scale(ring, k, (x, y)), z)
    skin([at(0.3, 0.97), at(9, 0.98)], 'lm_curtain', 'lm_dark', 4.4, 3, 0.3)
    loft('lm_navy', [at(9, 0.98), at(10, 1.03), at(30, 1.03)], 2, 'lm_blue')
    loft('lm_white', [at(30, 1.03), at(32, 1.0), at(33.5, 0.7), at(34.5, 0.01)])
    for k in range(5):  # насечка, как на ребре шайбы
        tube('lm_white', [(p[0], p[1], 11 + k * 4.4 + 1.2 * math.sin(i / 80 * TAU * 20)) for i, p in enumerate(scale(ring, 1.034, (x, y)) + scale(ring, 1.034, (x, y))[:1])], 0.25, 4, 1)
    door(Side((x - 9, y - r), (x + 9, y - r)), 18, 7, 12)
    f.save()
f = shell('alau', 17, 24, 'lm_white', roof='lm_snow', stripes='lm_navy', flare=1.015)
if f:
    f.save()
f = shell('wrestling', 17, 22, 'lm_white', stripes='lm_blue', flare=1.015)
if f:
    f.save()
f = shell('athletics', 19, 27, 'lm_white', stripes='lm_red', flare=1.02)
if f:
    f.save()

# ================= остальное =================
mall('keruen', 17, 'lm_sand', 'lm_bronze', face=(0, -1))
f = mall('keruen_city', 12, 'lm_white', 'lm_navy', show=False)
if f:
    for p, high in zip(sorted(f.parts, key=lambda p: -area(p[3])), (26, 20)):
        x, y = centre(p[3])
        rotunda(f, x, y, radius(p[3]) * 1.6, 12, 15, 'lm_navy')
    f.save()
mall('asia_park_astana', 17, 'lm_white', 'lm_red', face=(0, -1))
mall('saryarka_mall', 18, 'lm_beige', 'lm_blue')
mall('astana_mall', 17, 'lm_grey', 'lm_yellow')
f = mall('ailand', 13, 'lm_sand', 'lm_turquoise', 'ОЙЫН-САУЫҚ ОРТАЛЫҒЫ', show=False)
if f:
    x, y = centre(f.parts[0][3])
    rotunda(f, x, y, radius(f.parts[0][3]) * 1.15, 13, 17, 'lm_red', 'lm_sand')
    f.save()
mall('respublika', 18, 'lm_sand', 'lm_red')
mall('artem', 20, 'lm_beige', 'lm_blue')
mall('eurasia_mall', 14, 'lm_white', 'lm_green')
mall('eurasia_mall_b', 14, 'lm_white', 'lm_green')
mall('eurasia_mall_c', 16, 'lm_white', 'lm_green')
office('ibc', 19, None, 'lm_navy', 'lm_white', words=None)
office('rixos_astana', 10, 'lm_sand', 'lm_window', 'lm_white', words='ҚОНАҚ ҮЙ', storey=3.5)
office('forte', 6, 'lm_granite', 'lm_curtain', 'lm_steel', words='БАНК', storey=4.2)
office('syganaq', 6, 'lm_white', 'lm_curtain', 'lm_blue', storey=4)
office('natlib_astana', 4, 'lm_concrete', 'lm_curtain', 'lm_white', words='КІТАПХАНА', storey=5)
office('korme', 4, 'lm_white', 'lm_curtain', 'lm_blue', words='КӨРМЕ', storey=5.4)
office('nazarbayev_uni', 5, 'lm_concrete', 'lm_curtain', 'lm_white', words='УНИВЕРСИТЕТ', storey=4.2, face=(0, -1))
office('enu', 5, 'lm_beige', 'lm_window', 'lm_white', words='УНИВЕРСИТЕТ', storey=4.2)
office('zhastar_palace', 4, 'lm_marble', 'lm_curtain', 'lm_white', words='ЖАСТАР САРАЙЫ', storey=5.4)
if need('military_museum'):
    f = Frame('military_museum')
    classic(f.ring, 15, 'lm_marble', 'lm_white', 0, 'lm_navy', 7, 4.4, 0.4)
    low, top, roof, ring = max(f.parts, key=lambda p: area(p[3]))
    x, y = centre(ring)
    r = radius(ring)
    drum(x, y, 15, 24, r, 'lm_marble', 22, 'lm_navy')
    dome('lm_azure', x, y, 24, r * 0.98, r * 0.9, 'lm_gold')
    spire(x, y, 24 + r * 0.88, 12, 0.6)
    door(longest(f.ring), 12, 6, 6, words='МУЗЕЙ')
    f.save()
if need('pupils_palace'):  # диск, конус и куб
    f = Frame('pupils_palace', 0)
    x, y = centre(f.ring)
    r = radius(f.ring)
    ring = [(x + r * 0.8 * math.cos(i / 80 * TAU), y + r * 0.8 * math.sin(i / 80 * TAU)) for i in range(80)]
    at = lambda z, k: up(scale(ring, k, (x, y)), z)
    skin([at(0.3, 0.86), at(14, 0.92)], 'lm_curtain', 'lm_white', 4.4, 3, 0.3)
    loft('lm_white', [at(14, 0.92), at(15, 1.22), at(20, 1.24), at(20.6, 1.18)], 3, 'lm_steel')
    loft('lm_snow', [at(20.6, 1.18), at(21.4, 0.4)])
    skin([at(21, 0.42), at(33, 0.3), at(46, 0.12)], 'lm_amber', 'lm_steel', 4, 3, 0.25)
    lathe('lm_white', [(7, 46), (7.4, 47), (0.5, 49), (0.2, 62)], (x, y, 0), 20)
    for i in range(16):
        a = i / 16 * TAU
        tube('lm_white', [(x + r * 0.92 * math.cos(a), y + r * 0.92 * math.sin(a), 0), (x + r * 0.92 * math.cos(a), y + r * 0.92 * math.sin(a), 15)], 0.6, 6, 1)
    door(Side((x - 9, y - r * 0.72), (x + 9, y - r * 0.72)), 16, 6, 16)
    f.save()
