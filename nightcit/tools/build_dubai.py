"""Известные здания Дубая (как запускать — в build_landmarks.py). Контуры и высоты частей — с открытой карты (tools/landmarks_dubai.json,
tools/stacks_dubai.json, OpenStreetMap через Overture), фасады приблизительные. Названий и логотипов на стенах нет."""
import json
import math
import random
from pathlib import Path

from kit3d import ball, lathe, mat, tube
from landmark_kit import Side, block, cap, finish, quad, rect
from town_kit import TAU, Frame, band, centre, classic, door, loft, need, scale, tower, up, walls, longest, minaret, bulb

mat('lm_silver', (176, 190, 202), 0.28, 0.6)
mat('lm_teflon', (240, 240, 236), 0.6)
mat('lm_lawn', (70, 104, 48), 0.95)
mat('lm_goldskin', (206, 158, 74), 0.3, 0.7)
STACKS = json.loads(Path(__file__).with_name('stacks_dubai.json').read_text())
ROOF = 'lm_concrete'


def stack(f, glass='lm_curtain', wall='lm_steel', storey=3.7, bay=2.4, every=5, w=0.9, h=0.84, low=0, out=0.3):
    """Башня из частей: каждый уступ — свой контур, пояса по этажам."""
    for z0, z1, raw in STACKS[f.name]:
        ring = f.local(raw)
        if z0 < low:
            continue
        block(ring, z0, z1, wall, glass if z1 - z0 > 3 else None, storey, bay, w, h, parapet=0, roof=ROOF)
        for k in range(1, int((z1 - z0) / (storey * every)) + 1):
            z = z0 + k * storey * every
            if z < z1 - 1:
                band(ring, 'lm_silver', z - 0.25, z + 0.25, out)
        band(ring, 'lm_silver', z1 - 0.5, z1 + 0.5, out + 0.1)


# ---------- Бурдж-Халифа: три крыла уступами, 828 метров ----------
if need('burj_khalifa'):
    f = Frame('burj_khalifa', 0)
    for z0, z1, raw in STACKS['burj_khalifa']:
        ring = f.local(raw)
        if z1 <= 15:
            classic(ring, z1, 'lm_sand', 'lm_white', storey=5, bay=4, roof=ROOF)
            continue
        if z0 >= 605:  # шпиль: сталь
            if z0 >= 760:
                x, y = centre(ring)
                lathe('lm_silver', [(1.6, 0), (1.2, 20), (0.7, 45), (0.2, 68)], (x, y, z0), 8)
            else:
                block(ring, z0, z1, 'lm_silver', 'lm_skin' if z1 < 700 else None, 6, 3, 0.5, 0.7, parapet=0, roof='lm_silver')
            continue
        block(ring, z0, z1, 'lm_silver', 'lm_curtain', 11 if z0 > 130 else 7.4 if z0 > 30 else 3.7, 4.2, 0.88, 0.9, parapet=0, roof='lm_silver')
        band(ring, 'lm_silver', z1 - 1.2, z1 + 1.2, 0.5)
        for s in walls(ring, 9):  # вертикальные рёбра
            s.box('lm_silver', s.long / 2 - 0.2, s.long / 2 + 0.2, z0, z1, 0, 0.6)
    f.save()

# ---------- Бурдж-аль-Араб: парус на своём острове ----------
if need('burj_al_arab'):
    f = Frame('burj_al_arab', 0)
    raw = [(x, -z) for x, z in [(42.2, -6.6), (41.8, -16.1), (-55.0, -41.6), (-4.2, 46.6), (5.0, 44.1), (13.6, 40.1), (21.5, 34.7), (28.3, 28.1), (33.9, 20.4), (38.2, 11.9), (40.9, 2.8)]]
    mast, a, b = raw[2], raw[1], raw[3]  # мачта и концы крыльев
    top, H = 27, 200
    turn = sum(p[0] * q[1] - q[0] * p[1] for p, q in zip(raw, raw[1:] + raw[:1])) > 0
    block(raw if turn else raw[::-1], 0, 9, 'lm_white', 'lm_curtain', 4.5, 4, 0.7, 0.7, parapet=1, roof=ROOF)
    # профиль паруса: чем выше, тем уже крылья
    wide = lambda z: max(0.05, math.cos(min(1, max(0, (z - 9) / (H + 2 - 9))) ** 1.55 * math.pi / 2) ** 0.9)
    at = lambda p, k: (mast[0] + (p[0] - mast[0]) * k, mast[1] + (p[1] - mast[1]) * k)
    floors = [9 + i * (H - 9) / 27 for i in range(28)]
    for end, flip in ((a, 1), (b, -1)):
        d = (end[0] - mast[0], end[1] - mast[1])
        L = math.hypot(*d)
        nx, ny = (d[1] / L, -d[0] / L) if flip < 0 else (-d[1] / L, d[0] / L)
        for z0, z1 in zip(floors, floors[1:]):  # крыло толщиной 15 м: снаружи белые этажи, окна лентами
            k0, k1 = wide(z0), wide(z1)
            for o, s in ((0, 1), (-13, -1)):
                P = lambda k, z: (at(end, k)[0] + nx * o, at(end, k)[1] + ny * o, z)
                M = lambda z: (mast[0] + nx * o, mast[1] + ny * o, z)
                face = [M(z0), P(k0, z0), P(k1, z1), M(z1)]
                turn = face if (flip > 0) == (s < 0) else face[::-1]
                quad('lm_white', *turn)
                if k0 * L > 8:
                    n = max(2, round(k0 * L / 5))
                    for i in range(n):
                        u0, u1 = (i + 0.1) / n * k1, (i + 0.9) / n * k1
                        e = 0.08 * s
                        q = [(at(end, u)[0] + nx * (o + e), at(end, u)[1] + ny * (o + e), z) for u, z in ((u0, z0 + 1.6), (u1, z0 + 1.6), (u1, z1 - 1.2), (u0, z1 - 1.2))]
                        quad('lm_window', *(q if (flip > 0) == (s < 0) else q[::-1]), random.random())
            for o in (0,):  # торец и перекрытие
                e0, e1 = at(end, k0), at(end, k1)
                q = [(e0[0], e0[1], z0), (e0[0] - nx * 13, e0[1] - ny * 13, z0), (e1[0] - nx * 13, e1[1] - ny * 13, z1), (e1[0], e1[1], z1)]
                quad('lm_white', *(q if flip < 0 else q[::-1]))
    # мембрана между крыльями выгнута наружу
    steps, rows = 16, 30
    grid = []
    for r in range(rows + 1):
        z = 9 + (H - 6) * r / rows
        k = wide(min(z, H - 1))
        pa, pb = at(a, k), at(b, k)
        mid = ((pa[0] + pb[0]) / 2, (pa[1] + pb[1]) / 2)
        L = math.hypot(mid[0] - mast[0], mid[1] - mast[1]) or 1
        ux, uy = (mid[0] - mast[0]) / L, (mid[1] - mast[1]) / L
        line = []
        for i in range(steps + 1):
            t = i / steps
            bulge = math.sin(t * math.pi) * 19 * k
            line.append((pa[0] + (pb[0] - pa[0]) * t + ux * bulge, pa[1] + (pb[1] - pa[1]) * t + uy * bulge, z))
        grid.append(line)
    for r in range(rows):
        for i in range(steps):
            q = [grid[r][i], grid[r][i + 1], grid[r + 1][i + 1], grid[r + 1][i]]
            n = (q[1][0] - q[0][0]) * (mast[1] - q[0][1]) - (q[1][1] - q[0][1]) * (mast[0] - q[0][0])
            quad('lm_steel' if r % 7 == 6 else 'lm_teflon', *(q if n > 0 else q[::-1]))
    for d in (-1, 1):  # наружные дуги каркаса
        end = a if d < 0 else b
        tube('lm_white', [(*[c + e for c, e in zip(at(end, wide(z) * 1.05), (0, 0))], z) for z in floors], 1.3, 8, 1)
    lathe('lm_white', [(3.2, 0), (2.8, H), (2.2, H + 30), (1.1, H + 75), (0.5, H + 110), (0.05, H + 121)], (*mast, 0), 14)  # мачта до 321 м
    # вертолётная площадка — круг сбоку наверху, ресторан — крыло поперёк мачты
    pa = at(a, 0.45)
    lathe('lm_concrete', [(0, 0), (12, 0.4), (12, 1.3), (0.01, 1.3)], (pa[0], pa[1], H + 8), 30)
    lathe('lm_green', [(0.01, 1.35), (9, 1.35)], (pa[0], pa[1], H + 8), 30)
    tube('lm_white', [(pa[0], pa[1], H + 8), (*at(a, 0.15), H - 18)], 1.2, 8, 1)
    L = math.hypot(b[0] - a[0], b[1] - a[1])
    ux, uy = (b[0] - a[0]) / L, (b[1] - a[1]) / L
    m = at(((a[0] + b[0]) / 2, (a[1] + b[1]) / 2), 0.1)
    s = Side((m[0] - ux * 24, m[1] - uy * 24), (m[0] + ux * 24, m[1] + uy * 24))
    s.box('lm_white', 0, 48, H - 1, H + 5, -6, 6)
    f.save()

# ---------- Рамка: две башни и мост, золотая облицовка ----------
if need('dubai_frame'):
    f = Frame('dubai_frame')
    xs, ys = [p[0] for p in f.ring], [p[1] for p in f.ring]
    parts = [f.local(r) for z0, z1, r in STACKS['dubai_frame'] if z1 > 100]
    cs = sorted((centre(r) for r in parts), key=lambda p: p[0])
    half, y = 5.6, (cs[0][1] + cs[1][1]) / 2
    x0, x1 = min(p[0] for r in parts for p in r), max(p[0] for r in parts for p in r)
    block(rect(x0 - 4, y - 9, x1 + 4, y + 9), 0, 6, 'lm_sand', 'lm_curtain', 6, 3, 0.8, 0.7, roof=ROOF)
    for a, b in ((x0, x0 + 15), (x1 - 15, x1)):
        block(rect(a, y - half, b, y + half), 6, 150, 'lm_goldskin', None, parapet=0, roof='lm_goldskin')
        for z in range(9, 148, 6):  # кольца узора — общий для Залива геометрический орнамент
            for d in (-1, 1):
                for u in (a + 2.5, a + 7.5, b - 2.5):
                    c = [(u + math.cos(q) * 2.3, y + d * (half + 0.12), z + math.sin(q) * 2.3) for q in (i / 8 * TAU for i in range(9))]
                    tube('lm_gold', c, 0.22, 3, 1)
        s = Side((a + 5.5, y - half), (a + 9.5, y - half))
        s.box('lm_curtain', 0, 4, 10, 140, 0, 0.3)
    block(rect(x0, y - half, x1, y + half), 138, 150, 'lm_goldskin', None, parapet=0, roof='lm_goldskin')
    cap('lm_goldskin', rect(x0, y - half, x1, y + half)[::-1], 138)
    for d in (-1, 1):
        s = Side((x0 + 16, y + d * half), (x1 - 16, y + d * half)) if d < 0 else Side((x1 - 16, y + half), (x0 + 16, y + half))
        s.glass(0, s.long, 140.5, 147.5, 20, 2, 0.3)
    f.save()

# ---------- Музей будущего: стальное кольцо с письменами на зелёном холме ----------
if need('museum_future'):
    f = Frame('museum_future')
    long_ = f.ring
    w = max(p[0] for p in long_) - min(p[0] for p in long_), max(p[1] for p in long_) - min(p[1] for p in long_)
    flip = w[1] > w[0]
    put = (lambda x, y, z: (-y, x, z)) if flip else (lambda x, y, z: (x, y, z))
    R = max(w) / 2
    for k in range(6):  # холм
        a, b = k / 6, (k + 1) / 6
        ra, rb = 1 - 0.42 * a, 1 - 0.42 * b
        ha, hb = 17 * math.sin(a * math.pi / 2), 17 * math.sin(b * math.pi / 2)
        loft('lm_lawn', [[(x, y, h) for x, y in scale(long_, r, centre(long_))] for r, h in ((ra, ha), (rb, hb))])
    cap('lm_lawn', scale(long_, 0.58, centre(long_)), 17)
    cx, cy = centre(long_)
    n, m = 56, 22
    grid = []
    for i in range(n):  # кольцо: сечение шире внизу и вверху, дыра смещена
        a = i / n * TAU
        hx, hz = math.cos(a), math.sin(a)
        out, hole = (37 * hx, 45 + 32 * hz), (17 * hx + 2.5, 46 + 15.5 * hz)
        mid, thick = ((out[0] + hole[0]) / 2, (out[1] + hole[1]) / 2), math.dist(out, hole) / 2
        deep = 15.5 - 3.5 * hx * hx
        grid.append([put(mid[0] + hx * math.cos(b) * thick, math.sin(b) * deep, mid[1] + hz * math.cos(b) * thick) for b in (j / m * TAU for j in range(m))])
    grid = [[(x + cx, y + cy, z) for x, y, z in r] for r in grid]
    for i in range(n):
        for j in range(m):
            k, l = (i + 1) % n, (j + 1) % m
            q = [grid[i][j], grid[k][j], grid[k][l], grid[i][l]]
            quad('lm_silver', *(q[::-1] if not flip else q[::-1]))
    random.seed(9)  # письмена: свои росчерки, не настоящий текст
    def on(u, v, o=0.15):
        i, j = u * n, v * m
        i0, j0 = int(i) % n, int(j) % m
        a, b, c, d = grid[i0][j0], grid[(i0 + 1) % n][j0], grid[(i0 + 1) % n][(j0 + 1) % m], grid[i0][(j0 + 1) % m]
        s, t = i % 1, j % 1
        p = [(a[k] * (1 - s) + b[k] * s) * (1 - t) + (d[k] * (1 - s) + c[k] * s) * t for k in range(3)]
        e1, e2 = [b[k] - a[k] for k in range(3)], [d[k] - a[k] for k in range(3)]
        nrm = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]]
        q = math.hypot(*nrm) or 1
        return tuple(p[k] - nrm[k] / q * o for k in range(3))
    for row in range(9):
        v0 = (row + 0.5) / 9
        u = random.random() * 0.02
        while u < 1:
            long = 0.012 + random.random() * 0.045
            kind = random.random()
            if kind < 0.45:  # волна с поднятым хвостом
                pts = [on((u + long * t) % 1, (v0 + 0.016 * math.sin(t * 7 + row) + 0.03 * max(0, t - 0.75) * 4) % 1) for t in (k / 7 for k in range(8))]
            elif kind < 0.8:  # петля
                pts = [on((u + long / 2 + math.cos(t * TAU) * long / 2) % 1, (v0 + math.sin(t * TAU) * 0.026) % 1) for t in (k / 9 for k in range(10))]
            else:  # высокая буква
                pts = [on((u + long * 0.2 * t) % 1, (v0 - 0.03 + 0.07 * t) % 1) for t in (k / 4 for k in range(5))]
            tube('lm_window', pts, 0.55, 3, 1)
            u += long + 0.008
    f.save()

# ---------- Башни Эмирейтс: треугольные, верх скошен ----------
for name, high in (('emirates_office', 355), ('emirates_hotel', 309)):
    if need(name):
        f = Frame(name, 0)
        if name == 'emirates_office':
            block(f.ring, 0, 12, 'lm_sand', 'lm_curtain', 4, 4, 0.7, 0.7, roof=ROOF)
        r = 27.5
        tri = [(r * math.cos(a), r * math.sin(a)) for a in (math.radians(d) for d in (270, 30, 150))]
        ring = []
        for p, q in zip(tri, tri[1:] + tri[:1]):  # срезанные углы
            ring += [(p[0] * 0.92 + q[0] * 0.08, p[1] * 0.92 + q[1] * 0.08), (p[0] * 0.08 + q[0] * 0.92, p[1] * 0.08 + q[1] * 0.92)]
        body = high * 0.8
        block(ring, 0, body, 'lm_silver', 'lm_curtain', 3.9 if high < 320 else 4.2, 2.6, 0.88, 0.62, parapet=0, roof='lm_steel')
        x0 = [p for p in ring]
        low = body
        tops = {i: body + (high * 0.97 - body) * max(0, min(1, (p[1] + r) / (1.5 * r))) for i, p in enumerate(ring)}
        for i in range(len(ring)):
            j = (i + 1) % len(ring)
            a, b = ring[i], ring[j]
            quad('lm_silver', (*a, body), (*b, body), (*b, tops[j]), (*a, tops[i]))
            s = Side(a, b)
            if s.long > 10:
                s.glass(2, s.long - 2, body + 1, min(tops[i], tops[j]) - 4, 8, max(1, int((min(tops[i], tops[j]) - 5 - body) / 4)), 0.2) if min(tops[i], tops[j]) - 5 > body else None
        quad('lm_silver', (*ring[0], tops[0]), (*ring[1], tops[1]), (*ring[2], tops[2]), (*ring[5], tops[5]))
        quad('lm_silver', (*ring[2], tops[2]), (*ring[3], tops[3]), (*ring[4], tops[4]), (*ring[5], tops[5]))
        tube('lm_silver', [(0, r * 0.25, body + 20), (0, r * 0.25, high * 0.95), (0, r * 0.25, high)], 0.8, 8, 1)
        door(longest(ring), 14, 6, words=None)
        f.save()

# ---------- остальные ----------
if need('trade_tower'):  # Всемирный торговый центр, 1979: бетонная решётка
    f = Frame('trade_tower')
    block(f.ring, 0, 9, 'lm_concrete', 'lm_curtain', 4.5, 4, 0.7, 0.7, roof=ROOF)
    x, y = centre(f.ring)
    ring = rect(x - 19, y - 19, x + 19, y + 19)
    block(ring, 9, 140, 'lm_white', 'lm_window', 3.5, 3.8, 0.62, 0.72, ('lm_white', 0.7), 1.1, parapet=2, roof=ROOF)
    block(rect(x - 11, y - 11, x + 11, y + 11), 140, 149, 'lm_white', None, parapet=0.5, roof=ROOF)
    f.save()
for name, high, other in (('zabeel_one', 305, None), ('zabeel_two', 235, None)):  # два небоскрёба и висячая галерея между ними на высоте ста метров
    if need(name):
        f = Frame(name, 0)
        block(f.ring, 0, 14, 'lm_sand', 'lm_curtain', 4.6, 4, 0.75, 0.7, roof=ROOF)
        ring = rect(-22, -17, 22, 17)
        tower(ring, high, 'lm_curtain', 'lm_dark', 'lm_silver', 14, 4, 2.4, 6)
        if name == 'zabeel_one':
            dx, dy = (55.29254 - 55.29142) * 111320 * math.cos(math.radians(25.195)), (25.22732 - 25.22744) * 111132
            L = math.hypot(dx, dy)
            ux, uy = dx / L, dy / L
            s = [(t * ux + o * -uy, t * uy + o * ux) for t, o in ((-62, -15), (L + 24, -15), (L + 24, 15), (-62, 15))]
            block(s, 100, 125, 'lm_silver', 'lm_skin', 8, 4, 0.86, 0.8, parapet=0.5, roof='lm_silver')
            cap('lm_silver', s[::-1], 100)
        f.save()
if need('rose_rayhaan'):
    f = Frame('rose_rayhaan')
    tower(scale(f.ring, 0.92), 300, 'lm_curtain', 'lm_silver', 'lm_silver', 0, 3.9, 2.6, 8)
    x, y = centre(f.ring)
    ball('lm_silver', 9, (x, y, 305), (1, 1, 1.2), 3)
    lathe('lm_silver', [(1, 0), (0.2, 18)], (x, y, 315), 8)
    f.save()
if need('mall_address'):
    f = Frame('mall_address')
    tower(f.ring, 186, 'lm_curtain', 'lm_beige', 'lm_white', 0, 3.8, 2.8, 5, h=0.66)
    f.save()
if need('address_downtown'):
    f = Frame('address_downtown', 0)
    block(f.ring, 0, 22, 'lm_beige', 'lm_window', 4.4, 4, 0.66, 0.66, cornice='lm_white', roof=ROOF)
    ring = f.local(STACKS['address_downtown'][-1][2])
    tower(ring, 285, 'lm_curtain', 'lm_beige', 'lm_white', 22, 3.7, 2.6, 6, crown=0, h=0.7)
    x, y = centre(ring)
    block(scale(ring, 0.6), 285, 296, 'lm_beige', None, parapet=0, roof=ROOF)
    for d in (-1, 1):  # арка на макушке
        tube('lm_white', [(x + d * 9 * math.cos(q), y + 9 * math.sin(q) * 0, 284 + 22 * math.sin(q)) for q in (i / 10 * math.pi / 2 for i in range(11))], 1.1, 8, 1)
    f.save()
if need('jumeirah_beach'):  # гостиница-волна: крыша поднимается гребнем
    f = Frame('jumeirah_beach', 0)
    ring = f.ring
    ys = [p[1] for p in ring]
    y0, y1 = min(ys), max(ys)
    crest = lambda y: 42 + 62 * math.sin(max(0, min(1, (y - y0) / (y1 - y0))) ** 1.35 * math.pi * 0.86)
    for a, b in zip(ring, ring[1:] + ring[:1]):
        s = Side(a, b)
        if s.long < 0.3:
            continue
        n = max(1, round(s.long / 9))
        for k in range(n):
            p, q = [tuple(a[i] + (b[i] - a[i]) * t for i in (0, 1)) for t in (k / n, (k + 1) / n)]
            hp, hq = crest(p[1]), crest(q[1])
            quad('lm_white', (*p, 0), (*q, 0), (*q, hq), (*p, hp))
            g = Side(p, q)
            for z in range(4, int(min(hp, hq)) - 3, 4):
                g.box('lm_curtain', 0.25, g.long - 0.25, z, z + 2.6, 0, 0.14)
    from mathutils import Vector
    from mathutils.geometry import tessellate_polygon
    for t in tessellate_polygon([[Vector((*p, 0)) for p in ring]]):
        pts = [ring[i] for i in t]
        if sum(a[0] * b[1] - b[0] * a[1] for a, b in zip(pts, pts[1:] + pts[:1])) < 0:
            pts.reverse()
        p = [(*q, crest(q[1])) for q in pts]
        quad('lm_blue', p[0], p[1], p[2], p[2])
    f.save()
if need('dubai_opera'):  # корпус-лодка доу: стекло и тёмные рёбра
    f = Frame('dubai_opera')
    x, y = centre(f.ring)
    rings = [[(a, b, z) for a, b in scale(f.ring, k, (x, y))] for k, z in ((0.86, 0), (0.93, 10), (0.98, 20), (1.0, 30))]
    from town_kit import skin
    skin(rings, 'lm_curtain', 'lm_dark', 5, 3)
    xs = [p[0] for p in f.ring]
    for lo, hi, k0, k1 in ((30, 36, 1.05, 1.06),):
        loft('lm_brown', [[(a, b, z) for a, b in scale(f.ring, k, (x, y))] for k, z in ((k0, lo), (k1, hi))])
        cap('lm_brown', scale(f.ring, k0, (x, y))[::-1], lo)
        cap(ROOF, scale(f.ring, k1, (x, y)), hi)
    block(scale(f.ring, 0.45, (x + (max(xs) - min(xs)) * 0.1, y)), 36, 44, 'lm_dark', None, parapet=0, roof=ROOF)
    f.save()
if need('jumeirah_mosque'):  # два минарета и большой купол, светлый камень
    f = Frame('jumeirah_mosque')
    block(f.ring, 0, 11, 'lm_sand', None, cornice='lm_white', parapet=1.2, roof=ROOF)
    for s in walls(f.ring, 5):
        n = max(1, round(s.long / 4.6))
        for k in range(n):
            s.arch(s.long * (k + 0.5) / n, 1.6, 8.6, 2.3, 'lm_white', 'lm_window', 0.2, 0.35, 0.3)
    x, y = centre(f.ring)
    lathe('lm_sand', [(8.6, 10), (8.6, 17), (8.2, 17.4)], (x, y, 0), 32)
    bulb('lm_sand', x, y, 17, 8.2, 10, 'lm_white')
    far = max(f.ring, key=lambda p: math.dist(p, (x, y)))
    pts = sorted(f.ring, key=lambda p: p[1])[:2]
    for px, py in pts:
        minaret(px * 0.93, py * 0.93, 38, 1.9, 'lm_sand', 'lm_sand')
    for d in range(4):
        a = math.radians(45 + 90 * d)
        bulb('lm_sand', x + 11.5 * math.cos(a), y + 11.5 * math.sin(a), 11, 2.8, 3.8)
    f.save()
for name, high in (('palace_downtown', 24), ('souk_bahar', 17)):  # гостиница-дворец и базар в аравийском стиле: зубцы и ветровые башни
    if need(name):
        f = Frame(name)
        classic(f.ring, high, 'lm_sand', 'lm_beige', storey=4, bay=3.8, w=0.4, roof=ROOF)
        for s in walls(f.ring, 6):
            for k in range(int(s.long / 2.4)):
                s.box('lm_sand', k * 2.4 + 0.5, k * 2.4 + 1.6, high + 0.8, high + 1.9, -0.4, 0)
        big = sorted(walls(f.ring, 12), key=lambda s: -s.long)[:5]
        for s in big:
            m = s.long / 2
            px, py = s.at(m, 0, -4.5)[:2]
            tw = rect(px - 3, py - 3, px + 3, py + 3)
            block(tw, high - 2, high + 9, 'lm_sand', None, cornice='lm_beige', parapet=0.6, roof=ROOF)
            for w_ in walls(tw):
                for u in (1.2, 3, 4.8):
                    w_.box('lm_dark', u - 0.5, u + 0.5, high + 3, high + 7.4, 0, 0.12)
        f.save()
