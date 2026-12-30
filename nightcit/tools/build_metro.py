"""Метро изнутри: общая часть зала (пути, торцы, эскалаторы), убранство каждой станции, вагон, лобовая часть, створка, тоннель и панно для одиннадцати станций. Нужен bpy.
  python tools/build_metro.py куда.glb [папка для снимков] ; потом node pack_models.mjs куда.glb public/models/metro.glb
Размеры — в единицах игры (гости выше настоящих людей). x поперёк, y вдоль пути, пол платформы и вагона z = 0, путь на x = ±7,12.
Материалы *_t красит игра в цвета станции (public/js/metro/plan.js), на материалы x_… кладёт картинку public/img/metro/….webp
(build_metro_tex.py). Залы Райымбек батыра, Жібек Жолы, Алмалы, Абая, Байқоңыра, театра Ауэзова и Алатау повторяют настоящие
по описаниям и снимкам из открытых источников."""
import math
import random
import sys
from pathlib import Path

import bpy
import bmesh
from mathutils import Matrix, Vector

from kit3d import MATS, PARTS, ball, finish, horns, lathe, mat, obj_from, rbox, ribbon, tube

OUT = Path(sys.argv[1])
random.seed(9)
for name, color, *more in (
    ('wall_t', (226, 220, 208), 0.8), ('panel_t', (180, 200, 206), 0.5), ('floor_t', (206, 202, 196), 0.25), ('accent_t', (196, 150, 74), 0.35, 0.5), ('glow_t', (255, 236, 206), 0.5),
    ('granite', (58, 60, 66), 0.35), ('steel', (178, 182, 190), 0.3, 0.8), ('steel_dark', (72, 76, 84), 0.45, 0.6), ('black', (18, 19, 22), 0.8), ('rubber', (30, 32, 36), 0.9), ('concrete', (112, 110, 108), 0.95), ('gravel', (62, 58, 56), 1.0),
    ('yellow', (236, 186, 40), 0.6), ('wood', (164, 108, 62), 0.5), ('white', (238, 240, 242), 0.4), ('teal', (20, 126, 132), 0.35), ('gold', (222, 176, 88), 0.3, 0.7), ('inside', (222, 226, 230), 0.6), ('car_floor', (88, 92, 100), 0.7), ('seat', (30, 96, 128), 0.8), ('seat_gold', (206, 150, 50), 0.8),
    ('glass', (170, 200, 212), 0.05, 0, 0, 0.16), ('glass_dark', (20, 26, 34), 0.08), ('glow_lamp', (255, 250, 238), 0.5), ('glow_led', (255, 176, 60), 0.5), ('glow_green', (70, 230, 110), 0.5), ('glow_red', (255, 50, 36), 0.5), ('glow_day', (214, 230, 255), 0.5),
    ('a_night', (22, 34, 74), 0.6), ('a_blue', (44, 96, 168), 0.6), ('a_sky', (120, 178, 216), 0.6), ('a_teal', (24, 136, 142), 0.6), ('a_foam', (200, 232, 232), 0.6), ('a_white', (240, 240, 236), 0.6), ('a_sand', (222, 186, 126), 0.7), ('a_dune', (196, 146, 84), 0.7), ('a_brown', (112, 68, 40), 0.7),
    ('a_sun', (246, 184, 60), 0.4, 0.3), ('a_red', (186, 34, 36), 0.5), ('a_wine', (110, 20, 34), 0.6), ('a_green', (58, 128, 66), 0.6), ('a_leaf', (112, 168, 72), 0.6), ('a_dark', (30, 56, 46), 0.6), ('a_stone', (128, 138, 160), 0.7), ('a_black', (24, 24, 30), 0.6), ('a_cream', (238, 224, 196), 0.7),
    ('rib', (158, 124, 96), 0.6), ('glow_vault', (222, 222, 214), 0.6), ('glow_globe', (255, 250, 236), 0.4), ('chrome', (206, 210, 216), 0.2, 0.9), ('blue', (24, 104, 190), 0.4), ('green', (22, 60, 46), 0.3),
    *((f'x_{n}', (255, 255 - i, 200), 0.4) for i, n in enumerate('m_beige m_trav m_brown m_tile m_grey m_white m_green p_white p_blue w_almaly w_silk w_frieze f_silk f_almaly f_ray f_abay f_theatre f_baik f_alatau f_frame r_medal a_raiymbek a_alatau a_almaly a_abay a_silk a_theatre a_screen'.split()))):  # цвет у каждой свой, чтобы сжатие не слило их в одну; игра на него не смотрит
    mat(name, color, *more)


def bx(m, x0, x1, y0, y1, z0, z1, r=0.015):
    return rbox(m, (abs(x1 - x0), abs(y1 - y0), abs(z1 - z0)), ((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2), r)


def slab(m, x0, x1, y0, y1, z, step=3.0):
    """Ровный пол из клеток: мягкой тени нужны точки, на которые лечь."""
    bm = bmesh.new()
    nx, ny = max(1, round(abs(x1 - x0) / step)), max(1, round((y1 - y0) / step))
    v = [[bm.verts.new((x0 + (x1 - x0) * i / nx, y0 + (y1 - y0) * k / ny, z)) for i in range(nx + 1)] for k in range(ny + 1)]
    for k in range(ny):
        for i in range(nx):
            bm.faces.new((v[k][i], v[k][i + 1], v[k + 1][i + 1], v[k + 1][i]))
    return up(bm, m, (0, 0, 1))


def up(bm, m, to):
    bm.normal_update()
    for f in bm.faces:
        if f.normal.dot(Vector(to)) < 0:
            f.normal_flip()
    me = bpy.data.meshes.new('m')
    bm.to_mesh(me)
    bm.free()
    me.materials.append(MATS[m])
    o = bpy.data.objects.new('o', me)
    bpy.context.collection.objects.link(o)
    PARTS.append(o)
    return o


HALF, WALL, SPRING, RISE, BED = 31.0, 9.4, 3.3, 4.4, -1.15
TRACK, HP = 7.12, 5.5


def vault(x):
    return SPRING + RISE * (1 - (abs(x) / WALL) ** 2.3) ** 0.62


def sheet(m, holes, y, to):
    """Торцевая стена под сводом с проёмами: плоская кривая сама режет дырки."""
    curve = bpy.data.curves.new('w', 'CURVE')
    curve.dimensions, curve.fill_mode = '2D', 'BOTH'
    top = [(WALL * math.sin(math.radians(a)), 0) for a in range(-90, 91, 6)]
    outline = [(-WALL, BED), *[(x, vault(x)) for x, _ in top], (WALL, BED)]
    for ring in [outline, *holes]:
        sp = curve.splines.new('POLY')
        sp.points.add(len(ring) - 1)
        for p, (x, z) in zip(sp.points, ring):
            p.co = (x, z, 0, 1)
        sp.use_cyclic_u = True
    o = bpy.data.objects.new('w', curve)
    bpy.context.collection.objects.link(o)
    me = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    bpy.data.objects.remove(o)
    me.transform(Matrix.Translation((0, y, 0)) @ Matrix.Rotation(math.pi / 2, 4, 'X'))
    bm = bmesh.new()
    bm.from_mesh(me)
    return up(bm, m, (0, to, 0))


def arch(x0, x1, z0, z1, n=10):
    mid, r = (x0 + x1) / 2, (x1 - x0) / 2
    return [(x0, z0), *[(mid - math.cos(math.pi * i / n) * r, z1 - r * 0.45 + math.sin(math.pi * i / n) * r * 0.45) for i in range(n + 1)], (x1, z0)]


def hall():
    """Что одинаково на всех станциях: край платформы, пути, торцы с порталами, эскалаторы, указатели."""
    for s in (-1, 1):
        slab('granite', s * (HP - 0.6), s * HP, -HALF, HALF, 0.004, 1.55)
        bx('yellow', s * (HP - 0.86), s * (HP - 0.62), -HALF, HALF, -0.02, 0.014, 0.004)
        bx('granite', s * (HP - 0.12), s * HP, -HALF, HALF, BED, 0.0, 0.01)
        slab('gravel', s * HP, s * WALL, -HALF, HALF, BED, 2)
        for k in (-0.78, 0.78):
            bx('steel', s * TRACK + k - 0.04, s * TRACK + k + 0.04, -HALF, HALF, BED, BED + 0.16, 0.01)
        bx('yellow', s * TRACK + 1.12, s * TRACK + 1.3, -HALF, HALF, BED + 0.12, BED + 0.3, 0.03)  # короб контактного рельса
        for k in range(52):
            y = -HALF + 0.6 + k * 1.2
            bx('concrete', s * TRACK - 1.15, s * TRACK + 1.15, y - 0.13, y + 0.13, BED, BED + 0.07, 0.01)
        bx('granite', s * (WALL - 0.12), s * WALL, -HALF, HALF, BED, 0.1, 0.01)
    # торцы: в ближнем — подъём к эскалаторам; у путей порталы тоннелей
    ports = [arch(s * TRACK - 1.95, s * TRACK + 1.95, BED, 3.75) for s in (-1, 1)]
    sheet('wall_t', ports, -HALF, 1)
    gate = arch(-3.4, 3.4, 0.0, 4.3)
    sheet('wall_t', [*ports, gate], HALF, -1)
    for y, d in ((-HALF, 1), (HALF, -1)):
        for ring in [*ports, *([gate] if d < 0 else [])]:
            tube('accent_t', [(x, y + d * 0.03, z) for x, z in ring], 0.09, 6, 1)
        bx('granite', -HP, HP, y - 0.1, y + 0.1, 0, 0.35, 0.02) if d > 0 else [bx('granite', s * 3.4, s * HP, y - 0.1, y + 0.1, 0, 0.35, 0.02) for s in (-1, 1)]
        for s in (-1, 1):
            bx('steel_dark', s * (HP - 1.0), s * (HP - 0.1), y - 0.03, y + 0.03, 0.0, 2.1, 0.02)
            bx('glow_red', s * (HP - 0.6), s * (HP - 0.5), y + d * 0.03, y + d * 0.05, 2.2, 2.3, 0.01)
    escalators()
    for y in (-13, 13):  # указатели
        for x in (-1.7, 1.7):
            tube('steel_dark', [(x, y, 3.95), (x, y, 5.6)], 0.018, 6, 1)
        bx('blue', -2.3, 2.3, y - 0.12, y + 0.12, 3.05, 3.95, 0.04)


def bench(y, x=0.0, s=0):
    """Лавка: посередине зала в две стороны или у стены (s — с какой стороны стена)."""
    if s:
        bx('granite', x - 0.24, x + 0.24, y - 1.0, y + 1.0, 0, 0.42, 0.03)
        for k in range(3):
            bx('wood', x - 0.27 + k * 0.18, x - 0.12 + k * 0.18, y - 1.1, y + 1.1, 0.42, 0.5, 0.015)
        return
    bx('granite', -0.55, 0.55, y - 1.6, y + 1.6, 0, 0.44, 0.05)
    for s in (-1, 1):
        for k in range(3):
            bx('wood', s * (0.12 + k * 0.17), s * (0.26 + k * 0.17), y - 1.7, y + 1.7, 0.44, 0.52, 0.015)
    bx('granite', -0.09, 0.09, y - 1.6, y + 1.6, 0.44, 1.0, 0.03)
    bx('accent_t', -0.1, 0.1, y - 1.62, y + 1.62, 1.0, 1.04, 0.01)


def dome(m, ribs=True):
    """Один свод над всем залом."""
    bm = bmesh.new()
    xs = [WALL * math.sin(math.radians(a)) for a in range(-90, 91, 9)]
    ys = [-HALF + 2 * HALF * k / 20 for k in range(21)]
    v = [[bm.verts.new((x, y, vault(x))) for x in xs] for y in ys]
    for a, b in zip(v, v[1:]):
        for i in range(len(xs) - 1):
            bm.faces.new((a[i], a[i + 1], b[i + 1], b[i]))
    o = up(bm, m, (0, 0, -1))
    for p in o.data.polygons:
        p.use_smooth = True
    for k in range(11 if ribs else 0):
        hoop('accent_t' if k % 2 else 'wall_t', -HALF + k * 6.2, 0.16, 0.2)


def hoop(m, y, half, deep, span=WALL):
    """Нервюра под сводом."""
    xs = [span * math.sin(math.radians(a)) for a in range(-90, 91, 9)]
    for a, b in zip(xs, xs[1:]):
        bm = bmesh.new()
        k = 1 - deep / 9
        q = [(a, vault(a)), (b, vault(b)), (b * k, vault(b) - deep), (a * k, vault(a) - deep)]
        f = [[bm.verts.new((x, y + s * half, z)) for x, z in q] for s in (-1, 1)]
        bm.faces.new(f[0]), bm.faces.new(f[1]), bm.faces.new((f[0][3], f[0][2], f[1][2], f[1][3]))
        obj_from(bm, m, False)


def plain():
    """Простая отделка: плиты за путями, пол с орнаментом, свод с нервюрами."""
    slab('floor_t', -HP + 0.6, HP - 0.6, -HALF, HALF, 0, 1.55)
    for s in (-1, 1):
        n = 20
        for k in range(n):
            y0 = -HALF + 2 * HALF * k / n
            bx('panel_t', s * (WALL - 0.06), s * WALL, y0 + 0.02, y0 + 2 * HALF / n - 0.02, 0.12, 2.98, 0.02)
        bx('accent_t', s * (WALL - 0.1), s * WALL, -HALF, HALF, 2.98, 3.06, 0.01)
        bx('wall_t', s * (WALL - 0.36), s * WALL, -HALF, HALF, 3.06, SPRING, 0.02)
        bx('glow_t', s * (WALL - 0.34), s * (WALL - 0.2), -HALF, HALF, SPRING, SPRING + 0.05, 0.01)
    for k in range(20):
        y = -HALF + 1.55 + k * 3.1
        for line in horns(1.7):
            ribbon('accent_t', [(p, q + y - 0.85) for p, q in line], 0.1, 0.004, 0.0, lambda p, q, h: (p, q, h), (0, 0, 1))
    for x in (-1.5, 1.5):
        slab('accent_t', x - 0.05, x + 0.05, -HALF, HALF, 0.004, 3.1)
    dome('wall_t')
    for y in (-19, -7, 7, 19):
        bench(y)


# ---------- залы, повторяющие настоящие ----------
STEP = 7.75
GATES = [-27.125 + STEP * k for k in range(8)]
NARROW = [-27.9 + 6.2 * k for k in range(10)]
OUTER = 3.8


def bow(w, h, r, n=10):
    """Проём с полукруглым верхом: точки (вдоль, вверх) слева направо."""
    return [(-w, h - r), *[(-math.cos(math.pi * i / n) * w, h - r + math.sin(math.pi * i / n) * r) for i in range(1, n)], (w, h - r)]


def wall(m, s, xf, holes, lo, hi, to=-1, rows=6, lift=0.0, shape=None, smooth=True):
    """Стена вдоль зала с проёмами. xf(z) — на каком расстоянии от оси; to −1 — смотрит на ось, 1 — от неё."""
    bm, w = bmesh.new(), shape[-1][0] if shape else 0
    if shape and shape[0][1] <= 0.01:
        w = shape[0][0] * -1
    groups, last = [], -HALF
    for yc in [*holes, None]:
        end = yc - w if yc is not None else HALF
        n = max(1, round((end - last) / 1.3))
        if end - last > 0.02:
            groups.append([(last + (end - last) * i / n, lo) for i in range(n + 1)])
        if yc is not None:
            groups.append([(yc + dy, max(lo, z)) for dy, z in shape])
            last = yc + w
    for g in groups:
        line_ = [[bm.verts.new((s * (xf(z) + to * lift), y, z)) for z in (a + (hi - a) * i / rows for i in range(rows + 1))] for y, a in g]
        for p, q in zip(line_, line_[1:]):
            if p[0].co.z >= hi - 0.01 and q[0].co.z >= hi - 0.01:
                continue
            for i in range(rows):
                bm.faces.new((p[i], p[i + 1], q[i + 1], q[i]))
    bmesh.ops.dissolve_degenerate(bm, dist=1e-4, edges=bm.edges)
    o = up(bm, m, (s * to, 0, 0))
    if smooth and rows > 1:
        for p in o.data.polygons:
            p.use_smooth = True
    return o


def reveal(m, s, xf, holes, shape, frame=None, wide=0.42, floor_=0.0):
    """Толща стены в проёмах и каменный обвод вокруг них со стороны зала."""
    ring = [(shape[0][0], floor_), *shape, (shape[-1][0], floor_)] if shape[0][1] > 0.01 else shape
    top = max(z for _, z in shape)
    for yc in holes:
        for a, b in zip(ring, ring[1:]):
            bm = bmesh.new()
            bm.faces.new([bm.verts.new(p) for p in ((s * (xf(a[1]) - 0.03), yc + a[0], a[1]), (s * (xf(b[1]) - 0.03), yc + b[0], b[1]), (s * OUTER, yc + b[0], b[1]), (s * OUTER, yc + a[0], a[1]))])
            up(bm, m, (0, -(a[0] + b[0]) / 2, top * 0.45 - (a[1] + b[1]) / 2))
        if not frame:
            continue
        hs = shape[0][1]
        grow = lambda q: (q[0] * (1 + wide / abs(shape[0][0])), q[1] if q[1] <= hs + 0.001 else hs + (q[1] - hs) * (1 + wide / (top - hs)))
        far = [grow(q) for q in ring]
        for a, b, c, d in zip(ring, ring[1:], far[1:], far):
            n = max(1, round(math.dist(a, b) / 0.6))
            bm = bmesh.new()
            put = lambda q, e: bm.verts.new((s * (xf(q[1]) - e), yc + q[0], q[1]))
            at = lambda p, q, t: (p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t)
            rows = [(put(at(a, b, i / n), 0.05), put(at(d, c, i / n), 0.05), put(at(d, c, i / n), -0.02)) for i in range(n + 1)]
            for p, q in zip(rows, rows[1:]):
                bm.faces.new((p[0], p[1], q[1], q[0])), bm.faces.new((p[1], p[2], q[2], q[1]))
            up(bm, frame, (-s, 0, 0.2))


def barrel(m, x0, x1, z0, crown, z1=None, n=14, smooth=True):
    """Свод вдоль зала от (x0, z0) до (x1, z1)."""
    z1 = z0 if z1 is None else z1
    mid, r = (x0 + x1) / 2, (x1 - x0) / 2
    pts = [(mid - math.cos(math.pi * i / n) * r, z0 + (z1 - z0) * i / n + math.sin(math.pi * i / n) ** 0.85 * (crown - max(z0, z1))) for i in range(n + 1)]
    bm = bmesh.new()
    ys = [-HALF + 2 * HALF * k / 16 for k in range(17)]
    v = [[bm.verts.new((x, y, z)) for x, z in pts] for y in ys]
    for a, b in zip(v, v[1:]):
        for i in range(n):
            bm.faces.new((a[i], a[i + 1], b[i + 1], b[i]))
    o = up(bm, m, (0, 0, -1))
    for p in o.data.polygons:
        p.use_smooth = smooth


def shell(xf, wall_m, frame, holes, shape, floor_, plinth='x_m_brown', top=4.0, crown=6.9, cornice='steel_dark', outer='wall_t', jamb=None):
    """Пилонная станция: средний зал, арки, два боковых зала под своими сводами."""
    slab(floor_, -HP + 0.6, HP - 0.6, -HALF, HALF, 0, 1.55)
    for s in (-1, 1):
        wall(wall_m, s, xf, holes, 0, top, shape=shape)
        wall(plinth, s, xf, holes, 0, 0.42, rows=1, lift=0.025, shape=shape)
        wall(outer, s, lambda z: OUTER, holes, 0, 4.1, to=1, rows=3, shape=shape)
        wall(plinth, s, lambda z: OUTER, holes, 0, 0.42, to=1, rows=1, lift=0.025, shape=shape)
        reveal(jamb or frame or wall_m, s, xf, holes, shape, frame)
        barrel('wall_t', s * OUTER if s > 0 else -WALL, WALL if s > 0 else -OUTER, 4.0 if s > 0 else SPRING, 5.55, SPRING if s > 0 else 4.0, 10)
        bx('glow_lamp', s * 5.0 - 0.07, s * 5.0 + 0.07, -HALF + 0.5, HALF - 0.5, 4.52, 4.6, 0.01)  # лампы над платформой
        bx('steel_dark', s * 5.0 - 0.1, s * 5.0 + 0.1, -HALF + 0.4, HALF - 0.4, 4.6, 4.68, 0.01)
        x = xf(top)
        if cornice:
            tube(cornice, [(s * (x - 0.05), -HALF, top + 0.02), (s * (x - 0.05), HALF, top + 0.02)], 0.27, 12, 1)
            bx('glow_lamp', s * (x - 0.25), s * (x + 0.1), -HALF, HALF, top + 0.26, top + 0.31, 0.01)
    barrel('glow_vault', -xf(top) - 0.02, xf(top) + 0.02, top + 0.1, crown)


def panel(m, pts, y=-HALF + 0.07):
    """Панно в дальнем торце: картинку на него кладёт игра."""
    bm = bmesh.new()
    bm.faces.new([bm.verts.new((x, y, z)) for x, z in pts])
    bmesh.ops.triangulate(bm, faces=bm.faces[:])
    return up(bm, m, (0, 1, 0))


def lunette(w, z0, crown, n=14):
    return [(-w, 0.45), *[(-math.cos(math.pi * i / n) * w, z0 + math.sin(math.pi * i / n) ** 0.85 * (crown - z0)) for i in range(n + 1)], (w, 0.45)]


def edge(m, pts, r=0.12):
    tube(m, [(x, -HALF + 0.09, z) for x, z in pts], r, 6, 1)


def seats(ys):
    for y in ys:
        for s in (-1, 1):
            bench(y, s * 2.86, s)


PIERS = [-23.25, -7.75, 7.75, 23.25]


def track_wall(low, high, cut, plinth=None):
    for s in (-1, 1):
        wall(low, s, lambda z: WALL - 0.05, [], 0.1, cut, rows=1)
        wall(high, s, lambda z: WALL - 0.03, [], cut, SPRING, rows=1)
        if plinth:
            bx(plinth, s * (WALL - 0.16), s * WALL, -HALF, HALF, cut - 0.05, cut + 0.05, 0.01)
        bx('granite', s * (WALL - 0.2), s * WALL, -HALF, HALF, SPRING - 0.1, SPRING + 0.04, 0.02)


curve = lambda z: 3.18 + 0.2 * math.sin(math.pi * min(z, 4) / 4) - 0.24 * (max(z, 0) / 4) ** 3


def globes(y, z, r, n, m='gold', size=0.13, drop=0.0):
    """Люстра: дуги и белые шары."""
    tube(m, [(0, y, z + 0.1), (0, y, 6.75)], 0.03, 6, 1)
    ball(m, 0.16, (0, y, z), (1, 1, 1.5), 1)
    for i in range(n):
        a = i * 2 * math.pi / n
        c, q = math.cos(a), math.sin(a)
        tube(m, [(0, y, z - 0.1), (c * r * 0.5, y + q * r * 0.5, z - 0.32 - drop), (c * r, y + q * r, z - 0.1), (c * r, y + q * r, z + 0.02)], 0.022, 5, 2)
        ball('glow_globe', size, (c * r, y + q * r, z + 0.13), (1, 1, 1.05), 1)


def hall_silk():
    """Жібек Жолы: кремовая мозаика с тёмными рёбрами, арки из коричневого мрамора, медальоны на полу, люстры-чаши."""
    shell(curve, 'x_w_silk', 'x_m_brown', GATES, bow(1.2, 3.05, 1.15), 'x_f_silk', jamb='x_m_brown')
    track_wall('x_m_tile', 'x_w_silk', 1.75, 'x_m_brown')
    for y in (-23.25, -7.75, 7.75, 23.25):
        tube('accent_t', [(0, y, 5.9), (0, y, 6.85)], 0.025, 6, 1)
        tube('accent_t', [(math.cos(a) * 0.62, y + math.sin(a) * 0.62, 5.3) for a in (i * math.pi / 12 for i in range(25))], 0.035, 6, 1)
        for i in range(6):
            a = i * math.pi / 3
            tube('accent_t', [(math.cos(a) * 0.62, y + math.sin(a) * 0.62, 5.3), (0, y, 5.95)], 0.012, 5, 1)
        lathe('glow_globe', [(0.02, 0), (0.3, 0.05), (0.5, 0.16), (0.6, 0.3)], (0, y, 4.99), 18)
    pts = lunette(2.92, 4.1, 6.85)
    panel('x_a_silk', pts), edge('x_m_brown', pts[1:-1])
    seats(PIERS)


def hall_almaly():
    """Алмалы: мраморная мозаика с ромбами и рогами, арки, золотые люстры, витраж в торце."""
    shell(curve, 'x_w_almaly', 'x_m_brown', GATES, bow(1.2, 3.05, 1.15), 'x_f_almaly', cornice='chrome', jamb='x_m_beige')
    track_wall('x_m_tile', 'x_m_beige', 1.5, 'x_m_brown')
    for y in PIERS:
        globes(y, 5.35, 0.62, 10), globes(y, 5.75, 0.36, 6)
    pts = lunette(2.92, 4.1, 6.85)
    panel('x_a_almaly', pts), edge('chrome', pts, 0.07)
    for z in (1.05, 0.75):  # поручень перед витражом
        tube('chrome', [(-2.6, -HALF + 1.0, z), (2.6, -HALF + 1.0, z)], 0.03, 6, 1)
    for i in range(6):
        tube('chrome', [(-2.6 + i * 1.04, -HALF + 1.0, 0), (-2.6 + i * 1.04, -HALF + 1.0, 1.05)], 0.025, 6, 1)
    seats(PIERS)


def hall_abay():
    """Абай: наклонные пилоны бежевого мрамора, тяжёлый стальной карниз, свет из-за него, бронзовый рельеф."""
    lean = lambda z: 3.32 - 0.1 * z
    shape = [(-1.5, 0.0), (-1.22, 3.1), (0, 3.1), (1.22, 3.1), (1.5, 0.0)]
    shell(lean, 'x_m_beige', None, GATES, shape, 'x_f_abay', jamb='x_m_beige', outer='x_m_beige')
    for s in (-1, 1):
        for y in GATES:
            bx('x_m_brown', s * (lean(3.4) + 0.02), s * OUTER, y - 1.3, y + 1.3, 3.02, 3.72, 0.02)
        for y in PIERS + [-15.5, 0, 15.5]:  # огни у пола
            for d in (-1.7, 1.7):
                bx('glow_lamp', s * 3.27, s * 3.3, y + d - 0.13, y + d + 0.13, 0.62, 0.72, 0.01)
        for y0 in range(-30, 30, 10):  # тёмные плиты в стене за путём
            bx('x_m_grey', s * (WALL - 0.12), s * (WALL - 0.04), y0 + 3.6, y0 + 5.6, 0.12, 2.9, 0.01)
    track_wall('x_m_beige', 'x_m_beige', 2.0)
    pts = lunette(2.9, 4.1, 6.85)
    panel('x_a_abay', pts), edge('glow_lamp', pts[1:-1], 0.05)
    seats(PIERS)


def hall_theatre():
    """Театр Ауэзова: травертин рядами, резной карниз, медальоны между арками, люстры с белыми шарами, мозаика «Спектакль»."""
    flat = lambda z: 3.15
    shell(flat, 'x_m_trav', 'rib', GATES, bow(1.25, 3.0, 1.25), 'x_f_theatre', plinth='x_m_grey', cornice=None, jamb='x_m_trav')
    track_wall('x_m_grey', 'x_m_trav', 1.15)
    for s in (-1, 1):
        wall('x_w_frieze', s, flat, [], 3.67, 4.0, rows=1, lift=0.06)
        bx('rib', s * 2.86, s * 3.2, -HALF, HALF, 4.0, 4.14, 0.03)
        bx('rib', s * 3.02, s * 3.2, -HALF, HALF, 3.6, 3.67, 0.02)
        bx('glow_lamp', s * 2.92, s * 3.1, -HALF, HALF, 4.14, 4.17, 0.01)
        for k in range(7):  # медальоны
            y = -23.25 + STEP * k
            lathe('rib', [(0.68, 0), (0.72, 0.05), (0.66, 0.09), (0.62, 0.06)], (0, 0, 0), 28, 0, 0, (0, -s * math.pi / 2, 0)).location = (s * 3.15, y, 2.35)
            bm = bmesh.new()
            bm.faces.new([bm.verts.new((s * 3.07, y + math.cos(a) * 0.65, 2.35 + math.sin(a) * 0.65)) for a in (i * math.pi / 14 for i in range(28))])
            up(bm, 'x_r_medal', (-s, 0, 0))
        for y in GATES:  # бра
            globes_wall(s, y + STEP / 2 - 1.25), globes_wall(s, y - STEP / 2 + 1.25)
        for y in GATES:  # замковый камень
            bx('rib', s * 2.98, s * 3.15, y - 0.2, y + 0.2, 2.95, 3.5, 0.04)
    for y in [-23.25 + STEP * k for k in range(7)]:
        globes(y, 5.4, 0.66, 8, 'gold', 0.11, 0.1), globes(y, 5.75, 0.4, 5, 'gold', 0.09)
        lathe('glow_globe', [(0.02, 0), (0.16, 0.12), (0.3, 0.3), (0.05, 0.42)], (0, y, 4.78), 12)
    pts = lunette(2.85, 4.1, 6.85)
    panel('x_a_theatre', pts), edge('rib', pts, 0.17)
    seats(PIERS)


def globes_wall(s, y):
    if abs(y) > HALF - 1:
        return
    for d in (-0.16, 0, 0.16):
        tube('gold', [(s * 3.12, y, 2.95), (s * 2.95, y + d, 2.9), (s * 2.9, y + d, 3.02)], 0.014, 5, 2)
        ball('glow_globe', 0.07, (s * 2.9, y + d, 3.08), (1, 1, 1.1), 1)


def hall_baik():
    """Байқоңыр: свод из белых металлических панелей с точками света, синие арки, поручни, видеостена в торце."""
    base, r, rise_ = 2.3, 3.2, 3.5
    round_ = lambda z: r if z <= base else r * math.sqrt(max(0, 1 - ((z - base) / rise_) ** 2))
    shape = bow(0.98, 2.7, 0.9)
    slab('x_f_baik', -HP + 0.6, HP - 0.6, -HALF, HALF, 0, 1.55)
    for s in (-1, 1):
        wall('x_p_white', s, round_, NARROW, 0, 4.6, rows=9, shape=shape)
        reveal('x_p_blue', s, round_, NARROW, shape, 'x_p_blue', 0.72)
        for y in NARROW:  # синий щит выше арки
            bm = bmesh.new()
            top = [(-1.7, 1.6), (-1.7, 3.3), (-1.55, 3.75), (-1.15, 4.0), (0, 4.05), (1.15, 4.0), (1.55, 3.75), (1.7, 3.3), (1.7, 1.6)]
            low = [(-1.69, 1.6), (-1.66, 2.0), (-1.4, 2.7), (-0.9, 3.05), (0, 3.2), (0.9, 3.05), (1.4, 2.7), (1.66, 2.0), (1.69, 1.6)]
            rows = [[bm.verts.new((s * (round_(z) - 0.045), y + p, z)) for p, z in ((a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t) for t in (0, 0.5, 1))] for a, b in zip(low, top)]
            for p, q in zip(rows, rows[1:]):
                for i in range(2):
                    bm.faces.new((p[i], p[i + 1], q[i + 1], q[i]))
            up(bm, 'x_p_blue', (-s, 0, 0))
        wall('x_p_white', s, lambda z: OUTER, NARROW, 0, 4.1, to=1, rows=3, shape=shape)
        barrel('x_p_white', OUTER if s > 0 else -WALL, WALL if s > 0 else -OUTER, 4.0 if s > 0 else SPRING, 5.4, SPRING if s > 0 else 4.0, 10)
        wall('x_p_blue', s, lambda z: WALL - 0.05, [], 0.1, 2.4, rows=1), wall('x_p_white', s, lambda z: WALL - 0.03, [], 2.4, SPRING, rows=1)
        for k in range(24):  # ломаная линия света
            y = -HALF + 1.3 + k * 2.5
            tube('glow_day', [(s * 5.3, y, 4.75), (s * 5.3, y + 1.9, 4.75)], 0.045, 6, 1)
            tube('glow_day', [(s * 5.3, y + 1.9, 4.75), (s * 5.75, y + 2.3, 4.75)], 0.045, 6, 1)
        for a, b in zip(NARROW, NARROW[1:]):  # поручни вокруг простенков
            for x in (3.0, 4.0):
                tube('chrome', [(s * x, a + 1.15, 0.3), (s * x, b - 1.15, 0.3)], 0.03, 6, 1)
                for y in (a + 1.2, (a + b) / 2, b - 1.2):
                    tube('chrome', [(s * x, y, 0), (s * x, y, 0.3)], 0.022, 5, 1)
    n = 14  # верх свода
    a0 = math.asin((4.6 - base) / rise_)
    pts = [(math.cos(a) * r, base + math.sin(a) * rise_) for a in (a0 + (math.pi - 2 * a0) * i / n for i in range(n + 1))]
    bm = bmesh.new()
    ys = [-HALF + 2 * HALF * k / 16 for k in range(17)]
    v = [[bm.verts.new((x, y, z)) for x, z in pts] for y in ys]
    for a, b in zip(v, v[1:]):
        for i in range(n):
            bm.faces.new((a[i], a[i + 1], b[i + 1], b[i]))
    up(bm, 'x_p_white', (0, 0, -1))
    for a in (0.62, 0.95, 1.28, math.pi - 1.28, math.pi - 0.95, math.pi - 0.62):  # точки света рядами
        for k in range(24):
            y = -HALF + 1.3 + k * 2.58 + (1.29 if round(a * 100) % 2 else 0)
            if y < HALF:
                ball('glow_lamp', 0.055, (math.cos(a) * (r - 0.03), y, base + math.sin(a) * (rise_ - 0.03)), (1, 1, 1), 1)
    pts = [(-r, 0.1), (-r, base), *[(-math.cos(math.pi * i / 16) * r, base + math.sin(math.pi * i / 16) * rise_) for i in range(1, 16)], (r, base), (r, 0.1)]
    panel('x_p_blue', pts)
    bx('black', -2.05, 2.05, -HALF + 0.08, -HALF + 0.2, 1.75, 4.2, 0.03)
    panel('x_a_screen', [(-1.98, 1.82), (1.98, 1.82), (1.98, 4.13), (-1.98, 4.13)], -HALF + 0.21)
    for z in (1.05, 0.2):
        tube('chrome', [(-2.9, -HALF + 1.1, z), (2.9, -HALF + 1.1, z)], 0.03, 6, 1)
    for i in range(7):
        tube('chrome', [(-2.9 + i * 0.966, -HALF + 1.1, 0), (-2.9 + i * 0.966, -HALF + 1.1, 1.05)], 0.025, 6, 1)


def hall_ray():
    """Райымбек батыр: один свод, парные широкие рёбра, между ними световые окна, мраморные тумбы с экранами, мозаика с батыром."""
    slab('x_f_ray', -HP + 0.6, HP - 0.6, -HALF, HALF, 0, 1.55)
    dome('wall_t', False)
    track_wall('x_m_beige', 'x_m_beige', 1.0, 'x_m_brown')
    for k in range(9):
        y = -HALF + k * STEP
        for d in (-0.62, 0.62):
            if abs(y + d) < HALF:
                hoop('rib', y + d, 0.36, 0.34)
                for s in (-1, 1):
                    bx('x_m_beige', s * (WALL - 0.42), s * WALL, y + d - 0.36, y + d + 0.36, 0.1, SPRING + 0.3, 0.02)
        if k == 8:
            continue
        c = y + STEP / 2  # окно света
        xs = [-2.7 + 0.45 * i for i in range(13)]
        bm = bmesh.new()
        rows = [[bm.verts.new((x, c + q, vault(x) - 0.05)) for x in xs] for q in (-1.95, 1.95)]
        for i in range(12):
            bm.faces.new((rows[0][i], rows[0][i + 1], rows[1][i + 1], rows[1][i]))
        up(bm, 'glow_day', (0, 0, -1))
        for x in xs[::2]:
            tube('white', [(x, c - 1.95, vault(x) - 0.08), (x, c + 1.95, vault(x) - 0.08)], 0.035, 5, 1)
        for q in (-1.95, -0.98, 0, 0.98, 1.95):
            tube('white', [(x, c + q, vault(x) - 0.08) for x in xs], 0.05 if abs(q) > 1.9 else 0.035, 5, 1)
    for y in (-19, 0, 19):  # тумбы
        bx('x_m_brown', -0.95, 0.95, y - 0.95, y + 0.95, 0, 0.12, 0.02), bx('x_m_brown', -0.8, 0.8, y - 0.8, y + 0.8, 0.12, 0.48, 0.03)
        bx('x_m_beige', -0.42, 0.42, y - 0.42, y + 0.42, 0.48, 2.2, 0.01), bx('x_m_beige', -0.62, 0.62, y - 0.62, y + 0.62, 2.2, 3.15, 0.02)
        for s in (-1, 1):
            bx('blue', -0.64, 0.64, y + s * 0.62, y + s * 0.7, 2.16, 3.19, 0.02), bx('black', -0.5, 0.5, y + s * 0.7, y + s * 0.74, 2.38, 3.0, 0.02)
            bx('glow_day', -0.45, 0.45, y + s * 0.74, y + s * 0.75, 2.43, 2.95, 0.005)
    bx('rib', -5.55, 5.55, -HALF, -HALF + 0.42, 3.8, 4.2, 0.05), bx('x_m_beige', -HP + 0.9, HP - 0.9, -HALF, -HALF + 0.08, 0.35, 3.8, 0.02)
    pts = [(-5.4, 4.2), *[(x, min(7.52, vault(x) - 0.12)) for x in (-5.4 + 0.6 * i for i in range(19))], (5.4, 4.2)]
    panel('x_a_raiymbek', pts), edge('rib', pts[1:-1], 0.1)


def hall_alatau():
    """Алатау: гладкий свод с длинными линиями света, белый мрамор в зелёных рамах, фонари на стойках, мозаика с горами."""
    slab('x_f_alatau', -HP + 0.6, HP - 0.6, -HALF, HALF, 0, 1.55)
    dome('wall_t', False)
    for s in (-1, 1):
        wall('x_m_white', s, lambda z: WALL - 0.05, [], 0.1, 2.85, rows=1)
        bx('x_m_green', s * (WALL - 0.2), s * WALL, -HALF, HALF, 2.75, SPRING + 0.05, 0.02), bx('x_m_green', s * (WALL - 0.14), s * WALL, -HALF, HALF, 0.08, 0.55, 0.02)
        for k in range(24):
            y = -HALF + 1.2 + k * 2.59
            bx('x_m_green', s * (WALL - 0.16), s * WALL, y - 0.24, y + 0.24, 0.5, 2.8, 0.02)
            ball('glow_globe', 0.09, (s * (WALL - 0.3), y, 2.62), (1, 1, 1), 1), bx('steel', s * (WALL - 0.3), s * (WALL - 0.1), y - 0.03, y + 0.03, 2.68, 2.73, 0.01)
        x, z = 4.4, vault(4.4)
        bx('glow_lamp', s * x - 0.07, s * x + 0.07, -HALF + 0.4, HALF - 0.4, z - 0.5, z - 0.42, 0.01)
        for k in range(16):
            tube('steel', [(s * x, -HALF + 1.5 + k * 3.93, z - 0.42), (s * x, -HALF + 1.5 + k * 3.93, z)], 0.012, 5, 1)
    bx('x_m_green', -7.6, 7.6, -HALF, -HALF + 0.2, 3.78, 4.2, 0.03), bx('x_m_green', -HP + 0.9, HP - 0.9, -HALF, -HALF + 0.08, 0.35, 3.8, 0.02)
    pts = [(-7.3, 4.2), *[(x, vault(x) - 0.14) for x in (-7.3 + 0.73 * i for i in range(21))], (7.3, 4.2)]
    panel('x_a_alatau', pts), edge('x_m_green', pts[1:-1], 0.1)
    for y in (-19, -7, 7, 19):
        bench(y)


def hall_frame():
    """Сайран и Мәскеу: мелкие станции с колоннами в два тона и плоским потолком в квадратных светильниках."""
    slab('x_f_frame', -HP + 0.6, HP - 0.6, -HALF, HALF, 0, 1.55)
    H = 5.3
    for s in (-1, 1):
        for k in range(8):
            y = -27.1 + k * STEP
            bx('granite', s * 3.3 - 0.5, s * 3.3 + 0.5, y - 0.5, y + 0.5, 0, 0.16, 0.02)
            bx('panel_t', s * 3.3 - 0.42, s * 3.3 + 0.42, y - 0.42, y + 0.42, 0.16, H, 0.02)
            for p in (-1, 1):
                for q in (-1, 1):
                    bx('wall_t', s * 3.3 + p * 0.33 - 0.14, s * 3.3 + p * 0.33 + 0.14, y + q * 0.33 - 0.14, y + q * 0.33 + 0.14, 0.16, H, 0.03)
            for z in (1.5, 2.8, 4.1):
                bx('accent_t', s * 3.3 - 0.44, s * 3.3 + 0.44, y - 0.44, y + 0.44, z, z + 0.05, 0.005)
        for k in range(20):  # стена за путём
            y0 = -HALF + 3.1 * k
            bx('panel_t' if k % 4 == 1 else 'wall_t', s * (WALL - 0.08), s * WALL, y0 + 0.02, y0 + 3.08, 0.12, 3.0, 0.02)
        bx('accent_t', s * (WALL - 0.12), s * WALL, -HALF, HALF, 3.0, 3.16, 0.01), bx('wall_t', s * (WALL - 0.06), s * WALL, -HALF, HALF, 3.16, H, 0.02)
        bx('wall_t', s * 3.3 - 0.36, s * 3.3 + 0.36, -HALF, HALF, H - 0.45, H, 0.02)  # балка
        bx('accent_t', s * 3.3 - 0.38, s * 3.3 + 0.38, -HALF, HALF, H - 0.5, H - 0.44, 0.01)
    slab('wall_t', -WALL, WALL, -HALF, HALF, H, 2.6).data.flip_normals()
    for k in range(16):  # квадраты потолка
        y = -HALF + 1.94 + k * 3.875
        for x in (-6.9, -4.9, -1.9, 0, 1.9, 4.9, 6.9):
            big = abs(x) < 2.5
            bx('white', x - 0.8, x + 0.8, y - 1.5, y + 1.5, H - 0.12, H - 0.02, 0.02)
            if big or abs(x) < 5:
                bx('glow_t', x - 0.45, x + 0.45, y - 0.9, y + 0.9, H - 0.14, H - 0.11, 0.005)
    for y, d in ((-HALF, 1), (HALF, -1)):
        bx('wall_t', -WALL, WALL, y - 0.16, y - 0.06 if d > 0 else y + 0.16, 3.0, H, 0.01) if d > 0 else bx('wall_t', -WALL, WALL, y + 0.06, y + 0.16, 4.35, H, 0.01)
    for y in (-19, -7, 7, 19):
        bench(y)


RUN, LANES = 17.0, (-2.15, 0.0, 2.15)


def rise(d):
    """Высота ленты: сначала ступени идут ровно, потом плавно поднимаются. То же число в public/js/metro/plan.js."""
    return 0.0 if d <= 1 else 0.547 * (d - 1) ** 2 / 2.8 if d < 2.4 else 0.547 * (d - 1.7)


def escalators():
    """Шахта с тремя лентами. Сами ступени движутся, их ставит игра (metro_step)."""
    way = [1.0, 1.35, 1.7, 2.05, 2.4, 6.0, 9.6, 13.2, RUN]
    line_ = [-0.3, *way]
    for s in (-1, 1):
        for d0, d1 in zip(line_, line_[1:]):  # стены клетками, чтобы тень легла мягко
            bm = bmesh.new()
            bm.faces.new([bm.verts.new((s * 3.4, HALF + d, z)) for d, z in ((max(0, d0), rise(d0) - 1), (d1, rise(d1) - 1), (d1, rise(d1) + 4.3), (max(0, d0), rise(d0) + 4.3))])
            up(bm, 'wall_t', (-s, 0, 0))
        for k in range(6):
            d = 2.6 + k * 2.6
            rbox('glow_t', (0.05, 0.5, 0.9), (s * 3.37, HALF + d, rise(d) + 2.4), 0.02)
    for d0, d1 in zip(line_, line_[1:]):
        bm = bmesh.new()
        bm.faces.new([bm.verts.new(p) for p in ((-3.4, HALF + max(0, d0), rise(d0) + 4.28), (3.4, HALF + max(0, d0), rise(d0) + 4.28), (3.4, HALF + d1, rise(d1) + 4.28), (-3.4, HALF + d1, rise(d1) + 4.28))])
        up(bm, 'wall_t', (0, 0, -1))
    bx('glow_day', -3.4, 3.4, HALF + RUN, HALF + RUN + 0.05, rise(RUN) - 0.4, rise(RUN) + 4.3)
    # между лентами сплошные балюстрады: насквозь ничего не видно
    nose = [(-0.62, 0.0), (-0.72, 0.3), (-0.7, 0.62), (-0.58, 0.82), (-0.36, 0.92)]
    top = nose + [(d, rise(d) + 0.93) for d in way]
    for x0, x1 in ((-3.4, -2.79), (-1.51, -0.64), (0.64, 1.51), (2.79, 3.4)):
        for x, to in ((x0, -1), (x1, 1)):
            if abs(x) > 3.3:
                continue
            for (d0, z0), (d1, z1) in zip(top, top[1:]):
                bm = bmesh.new()
                bm.faces.new([bm.verts.new((x, HALF + d, z)) for d, z in ((d0, rise(d0) - 0.4), (d1, rise(d1) - 0.4), (d1, z1), (d0, z0 + 0.001))])
                up(bm, 'steel', (to, 0, 0))
            tube('black', [(x + to * 0.012, HALF + d, rise(d) + 0.1) for d in [-0.5, *way]], 0.055, 4, 1)  # фартук у ступеней
            tube('rubber', [(x - to * 0.09, HALF + d + (-0.05 if d < -0.5 else 0), z + 0.07) for d, z in top[1:]], 0.058, 8, 2)  # поручень огибает торец
        bm = bmesh.new()
        rows = [[bm.verts.new((x, HALF + d, z)) for x in (x0, x1)] for d, z in top]
        for p, q in zip(rows, rows[1:]):
            bm.faces.new((p[0], p[1], q[1], q[0]))
        up(bm, 'steel_dark', (0, -0.3, 1))
        tube('glow_t', [((x0 + x1) / 2, HALF + d, rise(d) + 0.95) for d in way], 0.022, 5, 1)
    for i, x in enumerate(LANES):
        bx('steel', x - 0.64, x + 0.64, HALF - 0.62, HALF + 0.86, -0.02, 0.022, 0.006)  # площадка и гребёнка
        bx('yellow', x - 0.64, x + 0.64, HALF + 0.8, HALF + 0.88, 0.0, 0.028, 0.004)
        # табло над входом: зелёная стрелка — вверх, красная полоса — лента идёт навстречу
        bx('black', x - 0.34, x + 0.34, HALF + 0.05, HALF + 0.12, 3.0, 3.56, 0.03)
        if i == 0:
            bx('glow_red', x - 0.2, x + 0.2, HALF + 0.03, HALF + 0.05, 3.23, 3.33, 0.01)
        else:
            bx('glow_green', x - 0.035, x + 0.035, HALF + 0.03, HALF + 0.05, 3.1, 3.4, 0.01)
            bm = bmesh.new()
            bm.faces.new([bm.verts.new((x + p, HALF + 0.035, z)) for p, z in ((-0.16, 3.32), (0.16, 3.32), (0, 3.5))])
            up(bm, 'glow_green', (0, -1, 0))


def metro_step():
    """Ступень: рифлёный настил, жёлтые края, подступёнок. Верх на нуле. Их больше сотни, поэтому без фасок."""
    def plank(m, x0, x1, y0, y1, z0, z1=None):  # верх, а при z1 ещё и передняя грань до z1
        bm = bmesh.new()
        bm.faces.new([bm.verts.new(p) for p in ((x0, y0, z0), (x1, y0, z0), (x1, y1, z0), (x0, y1, z0))])
        up(bm, m, (0, 0, 1))
        if z1 is not None:
            bm = bmesh.new()
            bm.faces.new([bm.verts.new(p) for p in ((x0, y0, z0), (x1, y0, z0), (x1, y0 + 0.02, z1), (x0, y0 + 0.02, z1))])
            up(bm, m, (0, -1, 0))
    plank('granite', -0.64, 0.64, -0.215, 0.215, 0, -0.3)
    for k in range(9):
        plank('steel', -0.555 + k * 0.13, -0.485 + k * 0.13, -0.19, 0.21, 0.006)
    for x in (-0.61, 0.61):
        plank('yellow', x - 0.022, x + 0.022, -0.21, 0.21, 0.007)
    plank('yellow', -0.62, 0.62, -0.216, -0.185, 0.008, -0.03)


def hall_rings():
    """Современное убранство: светящиеся кольца под сводом."""
    plain()
    for k in range(6):
        y, r = -26 + k * 10.4, 1.9 if k % 2 else 2.5
        pts = [(math.cos(a) * r, y + math.sin(a) * r, 5.9) for a in (i * math.pi / 12 for i in range(25))]
        tube('glow_t', pts, 0.085, 8, 1)
        tube('steel_dark', [(x * 1.02, y + (q - y) * 1.02, z + 0.12) for x, q, z in pts], 0.06, 6, 1)
        for a in (0.8, 2.4, 4.0, 5.5):
            tube('steel_dark', [(math.cos(a) * r, y + math.sin(a) * r, 6.0), (math.cos(a) * r, y + math.sin(a) * r, vault(r) - 0.05)], 0.012, 5, 1)
    for s in (-1, 1):  # линии света у края платформы
        for k in range(10):
            y = -HALF + 3.1 + k * 6.2
            tube('glow_t', [(s * 4.5, y - 2, vault(4.5) - 0.3), (s * 4.5, y + 2, vault(4.5) - 0.3)], 0.05, 6, 1)


def hall_columns():
    """Торжественное убранство: колонны с капителями и люстры."""
    plain()
    for s in (-1, 1):
        for k in range(8):
            y = -27.1 + k * 7.75
            top = vault(3.3)
            bx('granite', s * 3.3 - 0.5, s * 3.3 + 0.5, y - 0.5, y + 0.5, 0, 0.3, 0.03)
            lathe('panel_t', [(0.46, 0.3), (0.4, 0.42), (0.37, 0.9), (0.35, 4.3)], (s * 3.3, y, 0), 16)
            lathe('accent_t', [(0.42, 0.3), (0.47, 0.38), (0.42, 0.46)], (s * 3.3, y, 0), 16)
            lathe('accent_t', [(0.37, 4.2), (0.44, 4.3), (0.4, 4.42), (0.62, 4.85), (0.66, 5.0), (0.6, 5.05)], (s * 3.3, y, 0), 16)
            bx('wall_t', s * 3.3 - 0.62, s * 3.3 + 0.62, y - 0.62, y + 0.62, 5.05, top + 0.1, 0.03)
            for d in (-1, 1):  # бра
                lathe('glow_t', [(0.05, 0), (0.13, 0.1), (0.15, 0.34), (0.1, 0.36)], (s * 3.3, y + d * 0.52, 2.5), 10)
                tube('accent_t', [(s * 3.3, y + d * 0.34, 2.35), (s * 3.3, y + d * 0.52, 2.4), (s * 3.3, y + d * 0.52, 2.5)], 0.025, 6, 2)
        bx('wall_t', s * 3.3 - 0.3, s * 3.3 + 0.3, -HALF, HALF, 5.1, 5.5, 0.03)
    for k in range(4):
        y = -23.25 + k * 15.5
        tube('accent_t', [(0, y, 5.2), (0, y, 7.6)], 0.035, 6, 1)
        for r, z, n in ((1.25, 5.25, 12), (0.75, 5.75, 8)):
            tube('accent_t', [(math.cos(a) * r, y + math.sin(a) * r, z) for a in (i * math.pi / 12 for i in range(25))], 0.045, 6, 1)
            for i in range(n):
                a = i / n * 2 * math.pi
                lathe('glow_t', [(0.03, 0), (0.075, 0.08), (0.06, 0.26), (0.01, 0.34)], (math.cos(a) * r, y + math.sin(a) * r, z + 0.05), 8)
            for i in range(4):
                a = i * math.pi / 2
                tube('accent_t', [(math.cos(a) * r, y + math.sin(a) * r, z), (0, y, z + 0.7)], 0.018, 5, 1)


# ---------- вагон 19,6 × 3 м: двери на ±2,45 и ±7,35, проём 1,5 ----------
DOORS, OPEN, CW, CL = (-7.35, -2.45, 2.45, 7.35), 0.75, 1.5, 9.8


def metro_car():
    for s in (-1, 1):
        edge = [-CL, *[d + k * OPEN for d in DOORS for k in (-1, 1)], CL]
        for a, b in zip(edge[::2], edge[1::2]):
            long = b - a
            bx('white', s * (CW - 0.07), s * CW, a, b, -0.55, 0.95, 0.02)
            bx('teal', s * (CW - 0.02), s * (CW + 0.008), a, b, -0.5, 0.18, 0.006)
            bx('gold', s * (CW - 0.02), s * (CW + 0.01), a, b, 0.2, 0.25, 0.004)
            bx('inside', s * (CW - 0.1), s * (CW - 0.07), a, b, 0, 1.05, 0.004)
            bx('glass_dark', s * (CW - 0.066), s * (CW - 0.05), a, a + 0.22, 0.95, 2.25, 0.003)
            bx('glass_dark', s * (CW - 0.066), s * (CW - 0.05), b - 0.22, b, 0.95, 2.25, 0.003)
            for y in (a + 0.22, b - 0.22):
                bx('white', s * (CW - 0.09), s * CW, y - 0.05, y + 0.05, 0.95, 2.25, 0.015)
            bx('glass', s * (CW - 0.05), s * (CW - 0.035), a + 0.22, b - 0.22, 0.95, 2.25, 0.002)
            n = max(1, round(long / 1.7))
            for k in range(n):
                y = a + long * (k + 0.5) / n
                for line in horns(0.5):
                    ribbon('gold', [(p + y, q - 0.42) for p, q in line], 0.035, s * (CW + 0.012), 0.0, lambda p, q, x: (x, p, q), (s, 0, 0))
            # диван вдоль борта
            if long > 2:
                rbox('seat', (0.5, long - 0.5, 0.12), (s * (CW - 0.36), (a + b) / 2, 0.5), 0.05, 2)
                rbox('seat', (0.1, long - 0.5, 0.52), (s * (CW - 0.16), (a + b) / 2, 0.82), 0.04, 2)
                bx('steel_dark', s * (CW - 0.45), s * (CW - 0.12), a + 0.4, b - 0.4, 0.05, 0.42, 0.02)
                for k in range(1, 6):
                    y = a + 0.25 + (long - 0.5) * k / 6
                    bx('seat_gold', s * (CW - 0.6), s * (CW - 0.12), y - 0.012, y + 0.012, 0.555, 0.565, 0.002)
                for y in (a + 0.18, b - 0.18):
                    tube('steel', [(s * (CW - 0.1), y, 1.35), (s * (CW - 0.62), y, 1.3), (s * (CW - 0.62), y, 0.5)], 0.022, 8, 3)
                    tube('steel', [(s * (CW - 0.62), y, 1.3), (s * (CW - 0.62), y, 2.62)], 0.022, 8, 1)
                    bx('glass', s * (CW - 0.6), s * (CW - 0.1), y - 0.01, y + 0.01, 0.55, 1.28, 0.002)
        bx('white', s * (CW - 0.07), s * CW, -CL, CL, 2.25, 3.0, 0.02)
        bx('inside', s * (CW - 0.12), s * (CW - 0.07), -CL, CL, 2.3, 2.75, 0.01)
        for d in DOORS:
            bx('steel_dark', s * (CW - 0.14), s * (CW + 0.02), d - OPEN, d + OPEN, -0.06, 0.0, 0.01)
            bx('yellow', s * (CW - 0.16), s * (CW - 0.02), d - OPEN, d + OPEN, 0.0, 0.008, 0.002)
            bx('black', s * (CW - 0.15), s * (CW - 0.12), d - 0.62, d + 0.62, 2.36, 2.62, 0.01)  # табло над дверью
        bx('glow_lamp', s * 0.62, s * 0.82, -CL + 0.1, CL - 0.1, 2.76, 2.785, 0.005)
        tube('steel', [(s * 0.86, -CL + 0.2, 2.55), (s * 0.86, CL - 0.2, 2.55)], 0.02, 8, 1)
        for k in range(24):
            y = -CL + 0.7 + k * 0.8
            if min(abs(y - d) for d in DOORS) < 0.5:
                continue
            tube('black', [(s * 0.86, y, 2.54), (s * 0.86, y, 2.3)], 0.012, 5, 1)
            tube('gold', [(s * 0.86, y - 0.075, 2.17), (s * 0.86, y, 2.3), (s * 0.86, y + 0.075, 2.17), (s * 0.86, y - 0.075, 2.17)], 0.014, 5, 1)
    slab('car_floor', -CW + 0.1, CW - 0.1, -CL, CL, 0.003, 0.7)
    slab('teal', -0.28, 0.28, -CL, CL, 0.007, 1.2)
    for d in DOORS:
        tube('steel', [(0, d, 0), (0, d, 2.74)], 0.026, 8, 1)
    bx('inside', -CW + 0.08, CW - 0.08, -CL, CL, 2.78, 2.84, 0.01)
    bx('steel_dark', -CW + 0.08, CW - 0.08, -CL, CL, -0.6, -0.04, 0.02)
    bm = bmesh.new()
    arc = [(-CW, 2.98), (-CW + 0.05, 3.12), (-CW + 0.3, 3.28), (-0.6, 3.36), (0.6, 3.36), (CW - 0.3, 3.28), (CW - 0.05, 3.12), (CW, 2.98)]
    rows = [[bm.verts.new((x, y, z)) for x, z in arc] for y in (-CL, CL)]
    for i in range(len(arc) - 1):
        bm.faces.new((rows[0][i], rows[0][i + 1], rows[1][i + 1], rows[1][i]))
    for r in rows:
        bm.faces.new(r)
    obj_from(bm, 'steel')
    for y in (-6.6, 6.6):
        bx('black', -1.2, 1.2, y - 1.3, y + 1.3, -1.0, -0.6, 0.06)
        for s in (-1, 1):
            for k in (-0.8, 0.8):
                lathe('steel_dark', [(0.4, -0.06), (0.4, 0.06)], (s * 0.8, y + k, -0.62), 16, rot=(0, math.pi / 2, 0))
    # торцы: широкий проход между вагонами
    for e in (-1, 1):
        for s in (-1, 1):
            bx('inside', s * 0.8, s * (CW - 0.08), e * (CL - 0.06), e * CL, 0, 2.78, 0.01)
            bx('rubber', s * 0.78, s * 1.1, e * CL, e * (CL + 0.2), 0, 2.4, 0.03)
        bx('inside', -0.8, 0.8, e * (CL - 0.06), e * CL, 2.35, 2.78, 0.01)
        bx('rubber', -1.1, 1.1, e * CL, e * (CL + 0.2), 2.35, 2.6, 0.03)
        bx('steel_dark', -0.8, 0.8, e * CL, e * (CL + 0.2), -0.05, 0.004, 0.005)


def metro_nose():
    """Кабина на концах поезда, смотрит в -Y; стенка закрывает проход."""
    rows = [(-0.6, 0.75, 1.46), (0.2, 0.95, 1.5), (0.9, 0.98, 1.5), (0.95, 0.97, 1.5), (1.7, 0.84, 1.49), (2.4, 0.6, 1.47), (2.45, 0.58, 1.47), (2.95, 0.34, 1.42), (3.3, 0.06, 1.2)]
    n = 18
    def at(i, z, d, w):
        a = -math.pi / 2 + math.pi * i / n
        return (math.copysign(abs(math.sin(a)) ** 0.5, math.sin(a)) * w, -max(0.0, math.cos(a)) ** 0.5 * d, z)
    for m, part in (('white', rows[:4]), ('glass_dark', rows[3:6]), ('white', rows[5:])):
        bm = bmesh.new()
        for (z0, d0, w0), (z1, d1, w1) in zip(part, part[1:]):
            for i in range(n):
                bm.faces.new([bm.verts.new(p) for p in (at(i, z0, d0, w0), at(i + 1, z0, d0, w0), at(i + 1, z1, d1, w1), at(i, z1, d1, w1))])
        bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=0.0005)
        obj_from(bm, m)
    bm = bmesh.new()
    bm.faces.new([bm.verts.new(at(i, 3.3, 0.06, 1.2)) for i in range(n + 1)])
    obj_from(bm, 'white')
    for s in (-1, 1):
        rbox('glow_lamp', (0.34, 0.06, 0.12), (s * 1.0, -0.93, 0.6), 0.03, 2, (0, 0, s * 0.35))
        rbox('teal', (0.6, 0.03, 0.5), (s * 0.98, -0.93, 0.0), 0.03, 2, (0, 0, s * 0.3))
    for line in horns(0.8):
        ribbon('gold', [(p, q - 0.2) for p, q in line], 0.055, -0.985, 0.0)
    bx('black', -0.7, 0.7, -0.62, -0.5, 2.5, 2.8, 0.03)
    bx('inside', -CW + 0.08, CW - 0.08, 0.0, 0.05, 0, 2.8, 0.01)
    bx('steel_dark', -0.45, 0.45, 0.05, 0.07, 0, 2.1, 0.02)


def metro_leaf():
    """Створка 0,75 × 2,3, наружу +X."""
    w = 0.375
    bx('white', -0.025, 0.025, -w, w, -0.04, 0.98, 0.01)
    bx('teal', 0.02, 0.032, -w, w, -0.04, 0.3, 0.004)
    for s in (-1, 1):
        bx('white', -0.025, 0.025, s * w, s * (w - 0.09), 0.98, 2.28, 0.01)
    bx('white', -0.025, 0.025, -w, w, 2.08, 2.3, 0.01)
    bx('glass', -0.008, 0.008, -w + 0.09, w - 0.09, 0.98, 2.08, 0.002)
    bx('rubber', -0.02, 0.02, w - 0.012, w + 0.004, -0.04, 2.28, 0.003)


def tunnel():
    """Шесть метров тоннеля вокруг пути."""
    ring = [(-1.95, BED), (-1.95, 1.9), (-1.75, 2.8), (-1.2, 3.45), (-0.4, 3.75), (0.4, 3.75), (1.2, 3.45), (1.75, 2.8), (1.95, 1.9), (1.95, BED)]
    bm = bmesh.new()
    v = [[bm.verts.new((x, y, z)) for x, z in ring] for y in (-3, 0, 3)]
    for a, b in zip(v, v[1:]):
        for i in range(len(ring) - 1):
            bm.faces.new((a[i], a[i + 1], b[i + 1], b[i]))
    bm.normal_update()
    for f in bm.faces:
        c = f.calc_center_median()
        if f.normal.dot(Vector((0, c.y, 1.2)) - c) < 0:
            f.normal_flip()
    me = bpy.data.meshes.new('m')
    bm.to_mesh(me)
    me.materials.append(MATS['concrete'])
    o = bpy.data.objects.new('o', me)
    bpy.context.collection.objects.link(o)
    PARTS.append(o)
    for y in (-2.9, -0.0):
        for (x0, z0), (x1, z1) in zip(ring, ring[1:]):
            tube('steel_dark', [(x0 * 0.985, y, z0), (x1 * 0.985, y, z1)], 0.05, 4, 1)
    slab('gravel', -1.95, 1.95, -3, 3, BED, 1.5)
    for k in (-0.78, 0.78):
        bx('steel', k - 0.04, k + 0.04, -3, 3, BED, BED + 0.16, 0.01)
    for k in range(5):
        bx('concrete', -1.15, 1.15, -2.5 + k * 1.2 - 0.13, -2.5 + k * 1.2 + 0.13, BED, BED + 0.07, 0.01)
    for s in (-1, 1):
        for z in (0.4, 0.6, 0.8):
            tube('black', [(s * 1.88, -3, z), (s * 1.88, 3, z)], 0.03, 5, 1)
        rbox('glow_lamp', (0.06, 0.8, 0.14), (s * 1.86, 0, 1.75), 0.02)


# ---------- панно 4,8 × 2,4: слои рельефа, смотрит в -Y ----------
def cut(m, pts, layer=1, thick=0.05):
    bm = bmesh.new()
    face = bm.faces.new([bm.verts.new((x, 0, z)) for x, z in pts])
    bm.normal_update()
    if face.normal.y > 0:
        face.normal_flip()
    ext = bmesh.ops.extrude_face_region(bm, geom=[face])
    bmesh.ops.translate(bm, vec=(0, -thick, 0), verts=[g for g in ext['geom'] if isinstance(g, bmesh.types.BMVert)])
    bmesh.ops.triangulate(bm, faces=[f for f in bm.faces if len(f.verts) > 4])
    bmesh.ops.translate(bm, vec=(0, -0.03 - layer * 0.035, 0), verts=bm.verts)
    return obj_from(bm, m, False)


def disc(m, x, z, r, layer=1, n=20, rz=None, a0=0, a1=360):
    whole = a1 - a0 >= 360
    return cut(m, [(x + math.cos(math.radians(a0 + (a1 - a0) * i / n)) * r, z + math.sin(math.radians(a0 + (a1 - a0) * i / n)) * (rz or r)) for i in range(n + (0 if whole else 1))], layer)


def star(m, x, z, r, n=5, inner=0.4, layer=1, turn=90):
    return cut(m, [(x + math.cos(math.radians(turn + 180 * i / n)) * r * (inner if i % 2 else 1), z + math.sin(math.radians(turn + 180 * i / n)) * r * (inner if i % 2 else 1)) for i in range(2 * n)], layer)


def line(m, pts, width, layer=2):
    return ribbon(m, pts, width, -0.045 - layer * 0.035, 0.0)


def ridge(m, tops, layer, low=-1.2):
    return cut(m, [(-2.4, low), *tops, (2.4, low)], layer)


def wave(m, z, amp, n, layer, phase=0.0, low=-1.2):
    pts = [(-2.4 + 4.8 * i / 48, z + amp * math.sin(i / 48 * n * 2 * math.pi + phase)) for i in range(49)]
    return cut(m, [(-2.4, low), *pts, (2.4, low)], layer)


def sun(x, z, r, layer=1, rays=16, m='a_sun'):
    disc(m, x, z, r, layer)
    for i in range(rays):
        a = i / rays * 2 * math.pi
        c, s = math.cos(a), math.sin(a)
        q = 0.05
        cut(m, [(x + c * r * 1.18 - s * q, z + s * r * 1.18 + c * q), (x + c * r * 1.18 + s * q, z + s * r * 1.18 - c * q), (x + c * r * 1.7, z + s * r * 1.7)], layer)


def base(m):
    bx(m, -2.4, 2.4, -0.045, 0, -1.2, 1.2, 0.01)
    for s in (-1, 1):
        bx('accent_t', -2.46, 2.46, -0.2, 0, s * 1.2, s * 1.27, 0.015)
        bx('accent_t', s * 2.4, s * 2.47, -0.2, 0, -1.2, 1.2, 0.015)


def art_0():  # Бауыржан Момышұлы: звезда, лучи, лавр
    base('a_dark')
    for i in range(24):
        a, b = math.radians(i * 15), math.radians(i * 15 + 6)
        far = lambda t: min(2.36 / max(1e-3, abs(math.cos(t))), 1.16 / max(1e-3, abs(math.sin(t))))
        cut('a_green', [(math.cos(a) * 0.6, math.sin(a) * 0.6), (math.cos(b) * 0.6, math.sin(b) * 0.6), (math.cos(b) * far(b), math.sin(b) * far(b)), (math.cos(a) * far(a), math.sin(a) * far(a))], 0, 0.02)
    star('a_sun', 0, 0.02, 0.95, layer=1)
    star('a_red', 0, 0.02, 0.72, layer=2)
    for s in (-1, 1):
        line('a_sun', [(s * (0.3 + 0.95 * math.sin(t * 0.25)), -1.05 + 1.75 * (t / 6)) for t in range(7)], 0.05, 2)
        for k in range(7):
            x, z = s * (0.42 + 0.92 * math.sin(k * 0.25)), -0.98 + 0.26 * k
            for d in (-1, 1):
                cut('a_sun', [(x, z), (x + d * 0.1 + s * 0.04, z + 0.12), (x + d * 0.12, z + 0.3), (x + d * 0.01, z + 0.16)], 2)


def art_1():  # Сарыарқа: степь, солнце, ковыль
    base('a_sky')
    sun(0.9, 0.35, 0.36, 0, 18)
    ridge('a_sand', [(-2.4, 0.0), (-1.5, 0.18), (-0.4, -0.05), (0.8, 0.12), (1.7, 0.0), (2.4, 0.1)], 1)
    ridge('a_dune', [(-2.4, -0.4), (-1.2, -0.25), (0.2, -0.5), (1.4, -0.32), (2.4, -0.45)], 2)
    for k in range(20):
        x = -2.25 + k * 0.235
        h, lean = 0.75 + 0.45 * abs(math.sin(k * 2.7)), 0.24
        pts = [(x, -1.18), (x + lean * 0.25, -1.18 + h * 0.55), (x + lean * 0.7, -1.18 + h * 0.9), (x + lean * 1.4, -1.18 + h)]
        line('a_sun', pts, 0.035, 4)
        cut('a_cream', [(pts[2][0] - 0.03, pts[2][1] - 0.12), (pts[3][0] + 0.12, pts[3][1] - 0.02), (pts[2][0] + 0.03, pts[2][1] + 0.05)], 4)
    for x, z in ((-1.5, 0.75), (-1.1, 0.88), (-0.75, 0.7)):
        line('a_night', [(x - 0.17, z + 0.06), (x - 0.06, z + 0.09), (x, z), (x + 0.06, z + 0.09), (x + 0.17, z + 0.06)], 0.03, 2)


def art_2():  # Мәскеу: купола и башня
    base('a_wine')
    for k in range(9):
        star('a_sun', -2.1 + k * 0.53, 0.98 - (k % 2) * 0.16, 0.07, 4, 0.35, 1)
    def tower(x, w, h, m, cap, top):
        cut(m, [(x - w, -1.2), (x - w, h), (x + w, h), (x + w, -1.2)], 1 + (w > 0.3))
        if cap == 'onion':
            pts = [(x + s * w * r, h + t * w * 2.2) for s, prof in ((1, ((0.7, 0), (1.15, 0.28), (1.2, 0.5), (0.8, 0.82), (0.25, 1.05), (0.03, 1.4))), (-1, ((0.03, 1.4), (0.25, 1.05), (0.8, 0.82), (1.2, 0.5), (1.15, 0.28), (0.7, 0)))) for r, t in prof]
            cut(top, pts, 3)
        else:
            cut(top, [(x - w * 1.1, h), (x, h + w * 4.2), (x + w * 1.1, h)], 3)
            star('a_red', x, h + w * 4.5, 0.12, layer=4)
        for k in range(1):
            disc('a_wine', x, h - 0.22 - k * 0.34, w * 0.35, 3, 10, w * 0.5)
    tower(-1.55, 0.26, -0.15, 'a_white', 'onion', 'a_blue')
    tower(-0.85, 0.32, 0.12, 'a_cream', 'onion', 'a_sun')
    tower(-0.15, 0.24, -0.2, 'a_white', 'onion', 'a_green')
    tower(1.2, 0.27, 0.05, 'a_red', 'spire', 'a_dark')
    ridge('a_red', [(-2.4, -0.75), (2.4, -0.75)], 3)
    for k in range(16):
        cut('a_red', [(-2.35 + k * 0.3, -0.76), (-2.35 + k * 0.3, -0.6), (-2.2 + k * 0.3, -0.66), (-2.17 + k * 0.3, -0.6), (-2.17 + k * 0.3, -0.76)], 3)


def art_3():  # Сайран: вода, парус, чайки
    base('a_sky')
    disc('a_sun', -1.45, 0.62, 0.32, 0)
    ridge('a_stone', [(-2.4, 0.1), (-1.7, 0.4), (-1.2, 0.15), (-0.4, 0.55), (0.3, 0.2), (1.1, 0.48), (1.8, 0.2), (2.4, 0.42)], 1)
    for i, m in enumerate(('a_blue', 'a_teal', 'a_foam', 'a_teal', 'a_blue')):
        wave(m, -0.08 - i * 0.22, 0.07, 5 + i % 2, 2 + i, i * 1.3)
    cut('a_white', [(0.86, -0.12), (0.86, 0.98), (1.55, -0.12)], 3)
    cut('a_red', [(0.8, -0.12), (0.8, 0.8), (0.36, -0.12)], 3)
    cut('a_brown', [(0.2, -0.17), (1.66, -0.17), (1.4, -0.38), (0.45, -0.38)], 4)
    for x, z in ((-0.4, 0.85), (0.0, 0.98), (1.9, 0.8)):
        line('a_white', [(x - 0.2, z + 0.06), (x - 0.07, z + 0.1), (x, z), (x + 0.07, z + 0.1), (x + 0.2, z + 0.06)], 0.04, 2)


soft = dict(rays=24, reach=1.6, strength=0.55)
want = [('hall', dict(reach=2.4)), *[(f'hall_{n}', dict(rays=12, reach=1.2, strength=0.5)) for n in 'rings columns silk almaly abay theatre baik ray alatau frame'.split()], ('metro_car', dict(reach=0.9)), ('metro_nose', dict(strength=0.4)), ('metro_step', dict(strength=0.3)), ('metro_leaf', dict(strength=0.2)), ('tunnel', dict(reach=1.0)), *[(f'art_{i}', dict(rays=16, reach=0.1, strength=0.45)) for i in range(4)]]
only = set(sys.argv[3:])
for name, more in want:
    if only and name not in only:
        continue
    globals()[name]()
    finish(name, **{**soft, **more})
bpy.ops.export_scene.gltf(filepath=str(OUT), export_format='GLB', export_yup=True, export_apply=True, export_texcoords=False, export_vertex_color='ACTIVE', export_active_vertex_color_when_no_material=True)
print('готово', OUT.stat().st_size)
if len(sys.argv) > 2 and sys.argv[2] != '-':
    from preview import show
    show([o for o in bpy.context.scene.objects if o.type == 'MESH'], Path(sys.argv[2]), None, -14, 8, 420)
