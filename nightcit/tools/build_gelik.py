"""«Гелик» новой кузовной серии. Запуск: python tools/build_gelik.py --out папка [--draft] → qaisar.glb и flow-qaisar.glb (нужен bpy).
Размеры сняты с открытого скана настоящей машины (Mercedes-Benz G500 2018, arttujulin, CC BY 4.0 — ссылка в README.md): в игру сам скан не идёт,
кузов построен заново ровными панелями. Нос в −y, левый борт в +x; числа — координаты скана, в конце кузов сдвигается на середину базы. Без знаков марки."""
import math
import sys
from pathlib import Path

import bpy
import bmesh
from mathutils import Matrix, Vector
from mathutils.geometry import delaunay_2d_cdt, intersect_point_tri_2d

import build_cars as cars
from build_cars import beam, curve, finish, join_copy, lighter, mix, plate_box, save, wheel
from build_open import thrift
from kit3d import MATS, PARTS, lathe, rbox, spline, tube

FRONT, REAR, HUB = -1.585, 1.3, 0.39
SHIFT = -(FRONT + REAR) / 2


# ---------- форма ----------
def half(y):
    """Полуширина двери у пояса."""
    return curve([(-2.3, 0.775), (-2.0, 0.8), (-1.0, 0.845), (0.0, 0.868), (1.0, 0.868), (2.1, 0.84)], y)


def side(y, z):
    """Борт: слегка выпуклая дверь, складка на 0.8, уступ по поясу и окна с небольшим завалом внутрь."""
    w = half(y)
    if z < 1.165:
        return w - 0.016 * ((z - 0.95) / 0.3) ** 2 - (0.007 if z < 0.795 else 0.007 * max(0, 1 - (z - 0.795) / 0.012) if z < 0.807 else 0)
    return w - 0.026 - max(0, z - 1.18) * 0.13


def nose(x):
    """Передок в плане выпуклый: решётка впереди фар."""
    return -2.3 + 0.105 * (abs(x) / 0.63) ** 2.2


def plan(x):
    """Передняя кромка в плане вместе с круглым углом у крыла."""
    a, w = abs(x), half(-2.15) - 0.002
    return nose(a) if a <= 0.7 else nose(0.7) + (-2.15 - nose(0.7)) * (1 - math.sqrt(max(0, 1 - min(1, (a - 0.7) / (w - 0.7)) ** 2)))


def fender(y):
    return curve([(-2.3, 1.06), (-2.0, 1.1), (-1.5, 1.132), (-0.95, 1.162)], y)


def hood(y):
    return curve([(-2.3, 1.155), (-2.1, 1.186), (-1.8, 1.225), (-1.5, 1.252), (-0.95, 1.279)], y)


def top(x, y):
    """Капот горбом между плоскими крыльями."""
    a = abs(x)
    k = mix(0.43, 0.64, (y + 2.2) / 1.25)
    f = mix(0.5, 0.735, (y + 2.2) / 1.25)
    z = hood(y) - 0.016 * (a / 0.6) ** 2 if a < k else mix(hood(y) - 0.016 * (k / 0.6) ** 2, fender(y) + 0.004, (a - k) / (f - k)) if a < f else fender(y) + 0.004 * max(0, 1 - (a - f) / 0.05)
    d = y - plan(a)
    drop = curve([(0, 1), (0.03, 0.62), (0.08, 0.22), (0.13, 0.03), (0.18, 0)], max(0, min(d, 0.18)))
    return mix(z, 1.028, drop)


def roof(x, y):
    mid = curve([(-0.63, 1.862), (-0.5, 1.888), (-0.4, 1.909), (-0.2, 1.934), (0.1, 1.952), (0.5, 1.972), (1.6, 1.972), (1.8, 1.958), (1.9, 1.94), (1.97, 1.91)], y)
    edge = curve([(-0.63, 1.846), (1.6, 1.846), (1.75, 1.85), (1.88, 1.878), (1.97, 1.898)], y)
    t = min(1, max(0, (abs(x) - 0.47) / 0.28))
    return mix(mid - 0.006 * (x / 0.5) ** 2 * (1 - t), edge, t * t * (3 - 2 * t))


def back(z):
    return curve([(0.5, 2.05), (0.7, 2.058), (1.17, 2.034), (1.3, 2.018), (1.9, 1.94)], z)


def glassy(x, t):
    """Лобовое: почти плоское, чуть выгнуто вперёд посередине."""
    return Vector((x, mix(-0.972, -0.622, t) + 0.045 * (x / 0.8) ** 2 - 0.045, mix(1.18, 1.848, t)))


# ---------- панели ----------
def inside(p, poly):
    got = False
    for (x0, y0), (x1, y1) in zip(poly, poly[1:] + poly[:1]):
        if (y0 > p[1]) != (y1 > p[1]) and p[0] < (x1 - x0) * (p[1] - y0) / (y1 - y0) + x0:
            got = not got
    return got


def far(p, poly):
    best = 9
    for (x0, y0), (x1, y1) in zip(poly, poly[1:] + poly[:1]):
        dx, dy = x1 - x0, y1 - y0
        t = max(0, min(1, ((p[0] - x0) * dx + (p[1] - y0) * dy) / (dx * dx + dy * dy + 1e-12)))
        best = min(best, math.hypot(p[0] - x0 - dx * t, p[1] - y0 - dy * t))
    return best


def dense(poly, step, closed=True):
    out = []
    pairs = list(zip(poly, poly[1:] + poly[:1])) if closed else list(zip(poly, poly[1:]))
    for a, b in pairs:
        n = max(1, round(math.hypot(b[0] - a[0], b[1] - a[1]) / step))
        out += [(mix(a[0], b[0], i / n), mix(a[1], b[1], i / n)) for i in range(n)]
    return out if closed else out + [poly[-1]]


def soft(poly, r, n=5):
    """Многоугольник со скруглёнными углами; r — радиус или свой для каждого угла."""
    out = []
    for i, p in enumerate(poly):
        q = r[i] if isinstance(r, (list, tuple)) else r
        a, b, p = Vector(poly[i - 1]), Vector(poly[(i + 1) % len(poly)]), Vector(p)
        if not q:
            out.append(tuple(p))
            continue
        u, v = (a - p).normalized(), (b - p).normalized()
        d = min(q / math.tan(math.acos(max(-1, min(1, u.dot(v)))) / 2), (a - p).length * 0.49, (b - p).length * 0.49)
        s, e = p + u * d, p + v * d
        out += [tuple(s * (1 - t) ** 2 + p * 2 * t * (1 - t) + e * t * t) for t in (k / n for k in range(n + 1))]
    return out


def grow(poly, d):
    """Сдвиг контура: d > 0 — наружу."""
    area = sum(a[0] * b[1] - b[0] * a[1] for a, b in zip(poly, poly[1:] + poly[:1]))
    k = d if area > 0 else -d
    out = []
    for i, p in enumerate(poly):
        a, b = poly[i - 1], poly[(i + 1) % len(poly)]
        t = Vector((b[0] - a[0], b[1] - a[1]))
        t = t.normalized() if t.length > 1e-9 else Vector((1, 0))
        out.append((p[0] + t.y * k, p[1] - t.x * k))
    return out


def add(vs, fs, material, out, smooth=38):
    """Сетка с нормалями в сторону out (вектор или функция точки)."""
    me = bpy.data.meshes.new('m')
    me.from_pydata([tuple(v) for v in vs], [], [tuple(f) for f in fs])
    way = 0
    for p in me.polygons:
        way += p.area * p.normal.dot(out(p.center) if callable(out) else Vector(out))
    if way < 0:
        me.flip_normals()
    me.materials.append(MATS[material])
    for p in me.polygons:
        p.use_smooth = True
    me.set_sharp_from_angle(angle=math.radians(smooth))
    o = bpy.data.objects.new('o', me)
    bpy.context.collection.objects.link(o)
    PARTS.append(o)
    return o


def sheet(material, poly, at, out, holes=(), step=0.09, both=False, inner=0.0):
    """Панель по контуру с вырезами: at переносит точку развёртки на форму; inner — ещё и изнанка салона на такой глубине."""
    poly = dense(poly, step)
    holes = [dense(h, step) for h in holes]
    xs, ys = [p[0] for p in poly], [p[1] for p in poly]
    pts, edges = [], []
    for ring in [poly, *holes]:
        n = len(pts)
        pts += ring
        edges += [(n + i, n + (i + 1) % len(ring)) for i in range(len(ring))]
    x = math.floor(min(xs) / step) * step
    while x < max(xs):
        y = math.floor(min(ys) / step) * step
        while y < max(ys):
            p = (x + 0.0001, y + 0.0001)
            if inside(p, poly) and far(p, poly) > step * 0.4 and not any(inside(p, h) or far(p, h) < step * 0.4 for h in holes):
                pts.append(p)
            y += step
        x += step
    vs, _, fs, *_ = delaunay_2d_cdt([Vector(p) for p in pts], edges, [], 0, 1e-6)
    good = []
    for f in fs:
        c = sum((vs[i] for i in f), Vector((0, 0))) / 3
        if inside(c, poly) and not any(inside(c, h) for h in holes):
            good.append(f)
    for s in (1, -1) if both else (1,):
        w = [Vector(at(*v)) for v in vs]
        turn = (lambda d: Vector((d[0] * s, d[1], d[2])))
        aim = (lambda c: turn(out(Vector((c.x * s, c.y, c.z))))) if callable(out) else turn(out)
        add([turn(v) for v in w], good, material, aim)
    if inner:  # изнанка чуть меньше самой панели, чтобы не выглядывала на углах
        d = Vector(out).normalized() * inner
        sheet('cabin', grow(poly, -0.045), lambda u, v: Vector(at(u, v)) - d, tuple(-Vector(out)), holes, step * 1.6, both)


def band(material, a, b, out, closed=True, both=False, smooth=38):
    """Лента между двумя рядами точек."""
    n = len(a)
    for s in (1, -1) if both else (1,):
        vs = [Vector((v[0] * s, v[1], v[2])) for v in [*a, *b]]
        fs = [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n if closed else n - 1)]
        add(vs, fs, material, (lambda c: (lambda d: Vector((d[0] * s, d[1], d[2])))(out(Vector((c.x * s, c.y, c.z))))) if callable(out) else (out[0] * s, out[1], out[2]), smooth)


def window(poly, at, out, way, both=False, frame=0.026, deep=0.014):
    """Стекло в резиновой рамке: проём, чёрный кант, стекло чуть утоплено. way — куда уходит глубина."""
    poly = dense(poly, 0.12)
    w = Vector(way)
    p0 = [Vector(at(*p)) for p in poly]
    slim = grow(poly, -frame)
    p1 = [Vector(at(*p)) for p in slim]
    band('gloss', [p - w * 0.004 for p in grow_at(poly, at, 0.006)], [p - w * 0.004 for p in p0], out, both=both)
    band('gloss', [p - w * 0.004 for p in p0], [p + w * deep * 0.7 for p in p1], out, both=both)
    sheet('car_glass', slim, lambda u, v: Vector(at(u, v)) + w * deep, out, step=0.2, both=both)


def grow_at(poly, at, d):
    return [Vector(at(*p)) for p in grow(poly, d)]


def line(points, width, material='under', off=0.0015, at=None, both=True, out=(1, 0, 0), n=0.06):
    """Полоска по борту: шов двери или молдинг."""
    pts = dense(points, n, False)
    at = at or (lambda y, z: Vector((side(y, z), y, z)))
    a, b = [], []
    o = Vector(out)
    for i, p in enumerate(pts):
        q, r = pts[max(0, i - 1)], pts[min(len(pts) - 1, i + 1)]
        t = Vector((r[0] - q[0], r[1] - q[1])).normalized()
        a.append(Vector(at(p[0] - t.y * width / 2, p[1] + t.x * width / 2)) + o * off)
        b.append(Vector(at(p[0] + t.y * width / 2, p[1] - t.x * width / 2)) + o * off)
    band(material, a, b, out, False, both)


def arch(points, n=6):
    return [(p.x, p.y) for p in spline([Vector((y, z, 0)) for y, z in points], n)]


# ---------- машина ----------
def body():
    face = lambda y, z: Vector((side(y, z), y, z))
    outer = {'f': [(-2.12, 0.6), (-2.02, 0.72), (-1.9, 0.875), (-1.76, 0.935), (-1.585, 0.955), (-1.4, 0.935), (-1.27, 0.88), (-1.16, 0.77), (-1.07, 0.63), (-0.965, 0.475)],
             'r': [(0.7, 0.475), (0.79, 0.61), (0.885, 0.755), (0.985, 0.885), (1.1, 0.94), (1.3, 0.96), (1.5, 0.94), (1.63, 0.88), (1.74, 0.75), (1.86, 0.6)]}
    inner = {'f': [(-2.05, 0.52), (-1.97, 0.65), (-1.87, 0.81), (-1.75, 0.872), (-1.585, 0.892), (-1.41, 0.872), (-1.3, 0.815), (-1.2, 0.7), (-1.12, 0.58), (-1.03, 0.44)],
             'r': [(0.765, 0.44), (0.85, 0.57), (0.94, 0.71), (1.03, 0.825), (1.13, 0.877), (1.3, 0.897), (1.47, 0.877), (1.58, 0.815), (1.68, 0.69), (1.79, 0.52)]}
    outer, inner = {k: arch(v) for k, v in outer.items()}, {k: arch(v) for k, v in inner.items()}
    cut = {k: [(mix(a[0], b[0], 0.5), mix(a[1], b[1], 0.5)) for a, b in zip(outer[k], inner[k])] for k in outer}
    # нижняя часть борта одним листом: крыло, двери, задняя боковина
    edge = [(-2.17 + 0.02, 0.6)] + [(-2.15, 1.05)] + [(y / 100, fender(y / 100) - 0.012) for y in range(-213, -96, 9)] + [(-0.965, 1.152)]
    low = edge + [(-0.965, 1.165), (1.975, 1.165), (1.985, 0.6)] + cut['r'][::-1] + cut['f'][::-1]
    sheet('paint', low, face, (1, 0, 0), step=0.085, both=True)
    # верх: стойки и окна
    pillar = lambda y, z: Vector((side(y, max(z, 1.166)) + (0.02 if z < 1.17 else 0), y, z))
    up = [(-0.972 + 0.02, 1.165), (-0.612, 1.846), (1.75, 1.85), (1.88, 1.876), (1.9, 1.88), (1.975, 1.165)]
    glass = [soft([(-0.735, 1.275), (0.022, 1.275), (0.022, 1.775), (-0.47, 1.775)], [0.03, 0.06, 0.07, 0.07]), soft([(0.22, 1.27), (0.89, 1.27), (0.89, 1.78), (0.22, 1.78)], 0.07),
             soft([(1.105, 1.27), (1.84, 1.27), (1.755, 1.785), (1.045, 1.785)], 0.075)]
    sheet('paint', up, pillar, (1, 0, 0), glass, 0.1, True, 0.022)
    for g in glass:
        window(g, pillar, (1, 0, 0), (-1, 0, 0), True)
    # швы дверей, петли, ручки, молдинг с хромом, складка внизу
    seam = lambda pts, w=0.007: line(pts, w)
    seam([(-0.865, 0.56), (-0.865, 1.16)])
    line([(-0.865, 1.18), (-0.86, 1.24), (-0.55, 1.815), (0.09, 1.82)], 0.006, at=pillar)
    line([(0.115, 1.18), (0.115, 1.82), (0.93, 1.815), (0.97, 1.76), (0.985, 1.18)], 0.006, at=pillar)
    seam([(0.13, 0.56), (0.13, 1.16)])
    seam([(0.985, 1.16), (0.985, 0.98), (0.93, 0.85)])
    seam([(-0.865, 0.56), (-0.84, 0.535), (0.1, 0.535), (0.13, 0.56)])
    seam([(0.13, 0.56), (0.16, 0.535), (0.72, 0.535)])
    seam([(-2.09, 0.72), (-2.09, 1.07)], 0.005)
    seam([(-1.18, 0.83), (-0.99, 1.14)], 0.005)
    for y in (-0.875, 0.12):
        for z in (0.69, 1.1):
            for s in (-1, 1):
                rbox('paint', (0.022, 0.034, 0.09), (s * (side(y, z) + 0.006), y, z), 0.009, 3)
    for a, b in ((-2.02, -1.1), (-1.01, -0.905), (-0.83, -0.2), (0.19, 0.7), (1.02, 1.87)):
        y, long = (a + b) / 2, b - a
        for s in (-1, 1):
            turn = s * -math.atan2(half(b) - half(a), long)
            rbox('plastic', (0.026, long, 0.044), (s * (side(y, 1.012) + 0.006), y, 1.012), 0.008, 2, rot=(0, 0, turn))
            rbox('chrome', (0.012, long - 0.03, 0.013), (s * (side(y, 1.012) + 0.016), y, 1.006), 0.004, 1, rot=(0, 0, turn))
    for y in (-0.035, 0.845):
        for s in (-1, 1):
            x = side(y, 1.0)
            lathe('under', [(0.0, 0.004), (0.036, 0.003), (0.046, 0.0015)], (s * (x - 0.001), y - 0.02, 1.0), 20, rot=(0, s * math.pi / 2, 0))
            rbox('paint', (0.022, 0.2, 0.026), (s * (x + 0.03), y, 1.005), 0.009, 3)
            rbox('paint', (0.045, 0.045, 0.04), (s * (x + 0.012), y + 0.075, 1.003), 0.014, 3)
            rbox('chrome', (0.012, 0.018, 0.016), (s * (x + 0.036), y + 0.075, 1.003), 0.006, 3)
    # накладки арок: скос от борта наружу и толстая кромка
    for k in outer:
        n = len(outer[k])
        rows = []
        for t, put in ((0, None), (0.06, 0.25), (0.34, 0.86), (0.62, 1.0), (1.0, 1.0)):
            row = []
            for a, b in zip(outer[k], inner[k]):
                y, z = mix(a[0], b[0], t), mix(a[1], b[1], t)
                x = side(*a)
                row.append(Vector((x - 0.004 if put is None else mix(x, 0.963, put), y, z)))
            rows.append(row)
        rows.append([Vector((0.95, y, z)) for y, z in [(p.y, p.z - 0.008) for p in rows[-1]]])
        rows.append([Vector((0.8, p.y, p.z)) for p in rows[-1]])
        vs = [v for r in rows for v in r]
        for part, material in ((range(0, 5), 'paint'), (range(5, 6), 'plastic')):
            fs = [(r * n + i, r * n + i + 1, (r + 1) * n + i + 1, (r + 1) * n + i) for r in part for i in range(n - 1)]
            mid = Vector((0, FRONT if k == 'f' else REAR, HUB))
            for s in (1, -1):
                add([Vector((v.x * s, v.y, v.z)) for v in vs], fs, material, (lambda c, s=s: Vector((s, 0, 0.4))) if material == 'paint' else (lambda c: mid - Vector((0, c.y, c.z))), 50)
        for s in (1, -1):  # подкрылок
            wide = [Vector((s * 0.8, p.y, p.z)) for p in rows[-1]]
            deep = [Vector((s * 0.55, p.y, p.z)) for p in rows[-1]]
            band('under', wide, deep, lambda c: mid - Vector((0, c.y, c.z)), False)
            vs2 = deep + [Vector((s * 0.55, mid.y, 0.35))]
            add(vs2, [(i, i + 1, n) for i in range(n - 1)], 'under', (s, 0, 0))
    # подножка, порог, трубы выхлопа перед задним колесом
    for s in (-1, 1):
        rbox('plastic', (0.05, 1.68, 0.1), (s * 0.835, -0.13, 0.5), 0.015, 2)
        rbox('plastic', (0.17, 1.72, 0.045), (s * 0.905, -0.135, 0.425), 0.018, 3)
        rbox('satin', (0.03, 1.7, 0.034), (s * 0.985, -0.135, 0.43), 0.014, 3)
        rbox('satin', (0.12, 1.55, 0.006), (s * 0.905, -0.135, 0.45), 0.002)
        for k in (0, 1):
            tube('chrome', [(s * 0.72, 0.5 + k * 0.1, 0.375), (s * 0.95, 0.53 + k * 0.1, 0.36), (s * 1.0, 0.54 + k * 0.1, 0.355)], 0.038, 14, 2)
            lathe('under', [(0.0, 0.0), (0.031, 0.0)], (s * 1.0025, 0.5405 + k * 0.1, 0.355), 14, rot=(0, s * math.pi / 2, 0))
    rbox('under', (1.5, 4.0, 0.1), (0, -0.05, 0.47), 0.02)
    rbox('under', (1.1, 4.2, 0.28), (0, -0.05, 0.6), 0.02)
    for y in (FRONT, REAR):
        tube('under', [(-0.75, y, HUB), (0, y, HUB - 0.02), (0.75, y, HUB)], 0.05, 8, 2)
    # капот и крылья
    cols = [0, 0.08, 0.16, 0.24, 0.32, 0.4, 0.47, 0.54, 0.61, 0.68, 0.74, 0.8, 0.86, 0.93, 0.98, 1]
    ups = [0, 0.02, 0.045, 0.07, 0.1, 0.14, 0.22, 0.32, 0.44, 0.56, 0.68, 0.8, 0.9, 1]

    def lid(u, v):
        s = 1 if u >= 0 else -1
        a = abs(u)
        k, f = mix(0.43, 0.64, v), mix(0.5, 0.735, v)
        y1 = -0.955
        w = half(mix(-2.15, y1, v))
        x = a / 0.4 * k if a <= 0.4 else mix(k, f, (a - 0.4) / 0.14) if a < 0.54 else mix(f, w, (a - 0.54) / 0.46)
        y0 = plan(x)
        y = mix(y0, y1, v)
        z = top(x, y)
        if x > w - 0.03:  # мягкая кромка крыла переходит в борт
            t = (x - w + 0.03) / 0.03
            z -= 0.014 * (1 - math.sqrt(max(0, 1 - t * t)))
        return Vector((s * x, y, z))
    grid = sorted({-c for c in cols} | set(cols))
    vs = [lid(u, v) for v in ups for u in grid]
    n = len(grid)
    add(vs, [(r * n + i, r * n + i + 1, (r + 1) * n + i + 1, (r + 1) * n + i) for r in range(len(ups) - 1) for i in range(n - 1)], 'paint', (0, 0, 1), 24)
    for s in (1, -1):  # шов капота вдоль подножия горба
        pts = [lid(s * 0.56, v) + Vector((0, 0, 0.0015)) for v in [i / 14 for i in range(1, 15)]]
        band('under', pts, [p + Vector((s * 0.007, 0, 0)) for p in pts], (0, 0, 1), False)
    rbox('plastic', (1.36, 0.1, 0.02), (0, -0.985, 1.277), 0.006, 2)
    for s, turn in ((-1, 'indicator_r'), (1, 'indicator_l')):  # поворотники на крыльях
        rbox('plastic', (0.12, 0.17, 0.03), (s * 0.7, -1.995, 1.106), 0.012, 3, rot=(0.06, 0, 0))
        rbox(turn, (0.1, 0.145, 0.034), (s * 0.7, -1.997, 1.126), 0.016, 4, rot=(0.06, 0, 0))
    # передок: лист с проёмом решётки, круглые фары с кольцом
    r = 0.075
    span = 0.7

    def front(u, z):
        s, a = (1 if u >= 0 else -1), abs(u)
        if a <= span:
            x, y = a, nose(a)
        else:
            t = min(1, (a - span) / 0.11)
            x, y = mix(span, half(-2.15) - 0.002, math.sin(t * math.pi / 2)), nose(span) + (-2.15 - nose(span)) * (1 - math.cos(t * math.pi / 2))
        return Vector((s * x, y + 0.012 * max(0, (z - 0.9) / 0.13) ** 2, z))
    grille = soft([(-0.46, 0.765), (0.46, 0.765), (0.475, 1.0), (-0.475, 1.0)], 0.035)
    sheet('paint', [(-0.81, 0.6), (0.81, 0.6), (0.81, 1.03), (0.4, 1.032), (-0.4, 1.032), (-0.81, 1.03)], front, (0, -1, 0), [grille], 0.06)
    deep = Vector((0, 0.05, 0))
    rim = dense(grille, 0.08)
    band('gloss', [front(*p) for p in rim], [front(*p) + deep for p in rim], lambda c: Vector((0, 0, 0.885)) - Vector((c.x, 0, c.z)))
    sheet('under', rim, lambda u, v: front(u, v) + deep, (0, -1, 0), step=0.12)
    band('chrome', [front(*p) - deep * 0.12 for p in grow(rim, 0.004)], [front(*p) - deep * 0.12 for p in grow(rim, -0.011)], (0, -1, 0))
    band('chrome', [front(*p) - deep * 0.12 for p in grow(rim, 0.004)], [front(*p) for p in grow(rim, 0.006)], lambda c: Vector((c.x, 0, c.z)) - Vector((0, 0, 0.885)))
    for i in range(17):  # вертикальные планки
        x = (i - 8) * 0.0535
        y = nose(x) + 0.004
        rbox('chrome', (0.0135, 0.03, 0.222), (x, y + 0.004, 0.883), 0.006, 3)
    rbox('gloss', (0.92, 0.012, 0.012), (0, nose(0) + 0.045, 0.883), 0.003)
    for s in (-1, 1):
        x, z = s * 0.625, 0.912
        y = nose(0.625) + 0.004
        rot = (math.radians(90), 0, -s * math.radians(0))
        lean = Matrix.Translation((x, y, z)) @ Matrix.Rotation(s * 0.2, 4, 'Z') @ Matrix.Rotation(math.radians(90), 4, 'X')
        n0 = len(PARTS)
        lathe('paint', [(0.138, -0.02), (0.133, 0.006), (0.124, 0.012), (0.117, 0.008)], (0, 0, 0), 40)
        lathe('gloss', [(0.118, 0.012), (0.111, 0.017), (0.108, -0.02), (0.0, -0.028)], (0, 0, 0), 40, caps=False)
        lathe('headlight', [(0.108, 0.0), (0.106, 0.016), (0.1, 0.02), (0.0925, 0.016), (0.091, 0.0)], (0, 0, 0), 44, caps=False)  # ходовое кольцо
        lathe('satin', [(0.091, 0.006), (0.088, -0.01), (0.06, -0.02), (0.0, -0.022)], (0, 0, 0), 32)
        lathe('headlight', [(0.036, -0.02), (0.036, 0.002), (0.026, 0.011), (0.0, 0.014)], (0, 0, 0), 24)
        for k in (-1, 1):
            rbox('headlight', (0.115, 0.016, 0.02), (0, k * 0.056, -0.004), 0.005, 2)
            rbox('gloss', (0.13, 0.008, 0.024), (0, k * 0.04, -0.004), 0.003)
        lathe('lens', [(0.092, 0.016), (0.075, 0.026), (0.04, 0.032), (0.0, 0.034)], (0, 0, 0), 32)
        for o in PARTS[n0:]:
            o.data.transform(lean)
    # бампер: большие боковые воздухозаборники с планками, посередине решётка, снизу стальная полоса
    beam('paint', 0.905, -2.41, -1.965, 0.17, 0.45, 0.705, bow=0.03)
    rbox('paint', (1.62, 0.3, 0.02), (0, -2.24, 0.697), 0.006)
    rbox('under', (0.8, 0.03, 0.15), (0, -2.404, 0.575), 0.02, 3)
    for z in (0.53, 0.56, 0.59, 0.62):
        rbox('gloss', (0.78, 0.01, 0.009), (0, -2.42, z), 0.002)
    for i in range(27):
        rbox('gloss', (0.006, 0.008, 0.13), ((i - 13) * 0.029, -2.419, 0.575), 0.001)
    for s in (-1, 1):
        rot = (0, 0, s * 0.075)
        rbox('gloss', (0.35, 0.03, 0.2), (s * 0.635, -2.39, 0.577), 0.022, 3, rot=rot)
        rbox('under', (0.32, 0.03, 0.17), (s * 0.635, -2.395, 0.577), 0.016, 3, rot=rot)
        for z in (0.545, 0.605):
            rbox('gloss', (0.32, 0.024, 0.012), (s * 0.635, -2.404, z), 0.004, 2, rot=rot)
        rbox('paint', (0.03, 0.03, 0.2), (s * 0.435, -2.41, 0.577), 0.01, 3, rot=(0, 0, s * 0.04))
        rbox('chrome', (0.31, 0.012, 0.012), (s * 0.635, -2.402, 0.668), 0.004, 2, rot=rot)
    rbox('satin', (1.25, 0.06, 0.035), (0, -2.385, 0.452), 0.014, 3)
    rbox('plastic', (1.6, 0.28, 0.05), (0, -2.24, 0.445), 0.02, 3)
    plate_box(-2.427, 0.59)
    # лобовое стекло и рамка
    wide = lambda t: mix(side(-0.95, 1.18), side(-0.62, 1.84), t)
    screen = lambda u, t: glassy(u * wide(t), t)
    pane = soft([(-0.925, 0.13), (0.925, 0.13), (0.925, 0.925), (-0.925, 0.925)], [0.06] * 4)
    sheet('paint', [(-1, 0), (1, 0), (1, 1), (-1, 1)], screen, (0, -1, 0.5), [pane], 0.12, inner=0.02)
    window(pane, screen, (0, -1, 0.5), (0, 0.88, -0.48), frame=0.03, deep=0.008)
    for s in (-1, 1):
        tube('paint', [screen(s * 1.0, t) + Vector((s * -0.006, 0.006, 0)) for t in (0, 0.25, 0.5, 0.75, 1)], 0.015, 8, 2)
    for x0, x1 in ((-0.62, -0.06), (0.0, 0.56)):  # дворники
        pts = [screen(mix(x0, x1, t) / 0.8, 0.2 - 0.045 * t) + Vector((0, -0.014, 0.008)) for t in (0, 0.33, 0.66, 1)]
        tube('plastic', pts, (0.008, 0.008), 6, 2)
        tube('plastic', [mix_v(pts[1], pts[2], 0.3) + Vector((0, -0.012, 0.006)), Vector((x1 + 0.05, -1.0, 1.288))], (0.007, 0.011), 6, 1)
    # крыша с рёбрами, водосток
    ups = [-0.625, -0.58, -0.5, -0.4, -0.25, -0.05, 0.2, 0.5, 0.9, 1.3, 1.6, 1.74, 1.82, 1.89, 1.94, 1.97]
    cols = [0, 0.12, 0.24, 0.36, 0.46, 0.53, 0.59, 0.65, 0.71, 0.76]
    grid = sorted({-c for c in cols} | set(cols))
    n = len(grid)
    rim_ = lambda y: side(y, 1.846) + 0.012
    put = lambda c, y: Vector((c / 0.76 * rim_(y), y + (0.05 * (c / 0.8) ** 2 - 0.045 if y < -0.6 else 0), roof(c / 0.76 * rim_(y), y)))
    vs = [put(c, y) for y in ups for c in grid]
    fs = [(r * n + i, r * n + i + 1, (r + 1) * n + i + 1, (r + 1) * n + i) for r in range(len(ups) - 1) for i in range(n - 1)]
    add(vs, fs, 'paint', (0, 0, 1), 40)
    add([v - Vector((0, 0, 0.03)) for v in vs], fs, 'cabin', (0, 0, -1), 40)
    for s in (-1, 1):
        gutter = [Vector((s * (rim_(y) - 0.002), y, roof(0.76, y) - 0.004)) for y in (-0.6, -0.2, 0.4, 1.0, 1.5, 1.7, 1.8, 1.88, 1.965)]
        tube('paint', gutter, 0.013, 8, 3)
        tube('under', [g + Vector((-s * 0.006, 0, -0.02)) for g in gutter], 0.007, 6, 3)
    tube('paint', [put(c, 1.968) + Vector((0, 0, -0.004)) for c in (-0.76, -0.5, -0.25, 0, 0.25, 0.5, 0.76)], 0.013, 8, 3)
    tube('paint', [put(c, -0.625) + Vector((0, 0, -0.004)) for c in (-0.76, -0.5, -0.25, 0, 0.25, 0.5, 0.76)], 0.013, 8, 3)
    for x in (-0.45, -0.27, -0.09, 0.09, 0.27, 0.45):
        tube('paint', [(x, y, roof(x, y) - 0.012) for y in (0.42, 0.7, 1.1, 1.5, 1.72)], 0.0195, 8, 2)
    hatch = soft([(-0.4, -0.3), (0.4, -0.3), (0.4, 0.28), (-0.4, 0.28)], 0.04)
    sheet('gloss', hatch, lambda u, v: Vector((u, v, roof(u, v) + 0.003)), (0, 0, 1), step=0.12)
    # корма
    def rear(u, z):
        s, a = (1 if u >= 0 else -1), abs(u)
        w = side(1.98, z)
        y = back(z)
        t = max(0, min(1, (a - 0.76) / 0.12))
        return Vector((s * (a if a <= 0.76 and a <= w - 0.09 else mix(min(0.76, w - 0.09), w, math.sin(t * math.pi / 2)) if a > 0.76 else mix(0, w - 0.09, a / 0.76)), y - (y - 1.978 if z < 1.165 else y - mix(1.975, 1.9, (z - 1.165) / 0.715)) * (1 - math.cos(t * math.pi / 2)), z))
    pane = soft([(-0.54, 1.28), (0.54, 1.28), (0.55, 1.795), (-0.55, 1.795)], 0.06)
    sheet('paint', [(-0.88, 0.6), (0.88, 0.6), (0.88, 1.88), (-0.88, 1.88)], rear, (0, 1, 0), [pane], 0.08)
    sheet('cabin', [(-0.74, 0.7), (0.74, 0.7), (0.68, 1.86), (-0.68, 1.86)], lambda u, z: rear(u, z) - Vector((0, 0.03, 0)), (0, -1, 0), [pane], 0.14)
    window(pane, rear, (0, 1, 0), (0, -1, 0))
    at = rear
    aft = dict(at=at, both=False, out=(0, 1, 0))
    line([(-0.6, 0.72), (-0.6, 1.83), (0.6, 1.83), (0.6, 0.72), (-0.6, 0.72)], 0.007, **aft)
    line([(-0.85, 1.168), (0.85, 1.168)], 0.012, 'paint', 0.006, **aft)
    for z in (0.95, 1.22):
        p = rear(0.62, z)
        rbox('plastic', (0.07, 0.03, 0.08), (p.x, p.y + 0.008, z), 0.01, 2)
    p = rear(-0.44, 1.0)
    rbox('paint', (0.22, 0.03, 0.028), (p.x, p.y + 0.034, 1.005), 0.01, 3)
    rbox('under', (0.1, 0.006, 0.075), (p.x, p.y + 0.002, 0.995), 0.02, 2)
    rbox('paint', (0.045, 0.05, 0.04), (p.x - 0.08, p.y + 0.016, 1.003), 0.014, 3)
    y = back(1.17)
    spare = (0.14, y - 0.005, 1.165)
    rot = (math.radians(-90), 0, 0)
    lathe('paint', [(0.0, 0.352), (0.2, 0.35), (0.3, 0.345), (0.325, 0.332)], spare, 52, rot=rot)
    lathe('gloss', [(0.325, 0.332), (0.332, 0.326), (0.338, 0.33)], spare, 52, rot=rot, caps=False)
    lathe('satin', [(0.336, 0.334), (0.362, 0.32), (0.376, 0.292), (0.38, 0.25)], spare, 52, rot=rot, caps=False)
    lathe('paint', [(0.38, 0.25), (0.382, 0.1), (0.372, 0.075), (0.33, 0.07)], spare, 52, rot=rot, caps=False)
    lathe('under', [(0.33, 0.07), (0.16, 0.05), (0.15, 0.0)], spare, 30, rot=rot, caps=False)
    rbox('taillight', (0.42, 0.016, 0.02), (0, back(1.822) + 0.004, 1.822), 0.005, 2)
    for s, turn in ((-1, 'indicator_r'), (1, 'indicator_l')):  # фонари: красная рамка, внутри поворотник и задний ход
        frame = lambda a, b, c, d: [(s * a, b), (s * c, b), (s * c, d), (s * a, d)]
        put = lambda off: (lambda u, z: rear(u, z) + Vector((s * 0.35 * off, off, 0)))
        way = lambda c: Vector((s * 0.35, 1, 0))
        sheet('gloss', soft(frame(0.625, 0.722, 0.873, 0.83), 0.012), put(0.007), way, step=0.03)
        hole = soft(frame(0.655, 0.755, 0.835, 0.797), 0.006)
        sheet('taillight', soft(frame(0.632, 0.729, 0.868, 0.823), 0.012), put(0.017), way, [hole], step=0.03)
        sheet(turn, frame(0.72, 0.755, 0.835, 0.797), put(0.012), way, step=0.03)
        sheet('reverse_light', frame(0.655, 0.755, 0.715, 0.797), put(0.012), way, step=0.03)
    beam('paint', 0.905, 2.185, 1.8, 0.16, 0.45, 0.695, bow=0.025)
    rbox('paint', (1.6, 0.22, 0.02), (0, 2.05, 0.687), 0.006)
    rbox('gloss', (0.62, 0.02, 0.17), (0, 2.181, 0.6), 0.014, 2)
    for s in (-1, 1):
        rbox('red_glass', (0.2, 0.014, 0.022), (s * 0.66, 2.173, 0.635), 0.005, 2, rot=(0, 0, -s * 0.05))
    rbox('satin', (1.1, 0.05, 0.035), (0, 2.165, 0.452), 0.014, 3)
    rbox('plastic', (1.6, 0.25, 0.05), (0, 2.03, 0.445), 0.02, 3)
    plate_box(2.194, 0.6, True)
    # зеркала
    for s, turn in ((-1, 'indicator_r'), (1, 'indicator_l')):
        x, y, z = 0.945, -0.715, 1.345
        rbox('paint', (0.215, 0.15, 0.165), (s * x, y, z), 0.062, 5, rot=(0, 0, s * 0.12))
        rbox('gloss', (0.185, 0.014, 0.135), (s * x, y + 0.071, z), 0.02, 3, rot=(0, 0, s * 0.05))
        rbox('mirror', (0.168, 0.012, 0.118), (s * x, y + 0.076, z), 0.016, 3, rot=(0, 0, s * 0.05))
        rbox(turn, (0.17, 0.02, 0.016), (s * (x + 0.012), y - 0.07, z + 0.012), 0.005, 2, rot=(0, 0, s * 0.3))
        tube('plastic', [(s * 0.82, y - 0.01, 1.235), (s * 0.87, y - 0.005, 1.25), (s * 0.905, y, z - 0.06)], (0.045, 0.034), 10, 3)
    tube('gloss', [(-0.72, -1.05, 1.17), (-0.73, -1.02, 1.36)], 0.0045, 5, 1)


def mix_v(a, b, t):
    return a * (1 - t) + b * t


def room(front, rear, z, roof_z, leather='leather'):
    """Салон, который видно через стёкла."""
    seat = cars.Car.seat
    w, a, b = 0.77, front - 0.66, rear + 1.1
    rbox('cabin', (w * 2, b - a, 0.04), (0, (a + b) / 2, z - 0.16), 0.01)
    for s in (-1, 1):
        rbox('cabin', (0.03, b - a, 0.52), (s * w, (a + b) / 2, z + 0.12), 0.01)
        rbox(leather, (0.03, 0.9, 0.09), (s * (w - 0.02), front - 0.1, z + 0.2), 0.014, 2)
    rbox('cabin', (1.46, 0.3, 0.2), (0, front - 0.55, z + 0.3), 0.05, 3)
    rbox('gloss', (0.72, 0.02, 0.12), (0.2, front - 0.41, z + 0.44), 0.012, 2, rot=(-0.12, 0, 0))
    for x in (-0.14, 0.0, 0.14):
        lathe('satin', [(0.0, 0.0), (0.03, 0.0), (0.036, 0.012), (0.04, 0.0)], (x, front - 0.4, z + 0.31), 16, rot=(math.radians(90), 0, 0))
    rbox('cabin', (0.26, 0.95, 0.24), (0, front - 0.05, z - 0.02), 0.04, 3)
    rbox(leather, (0.22, 0.4, 0.06), (0, front + 0.14, z + 0.12), 0.025, 3)
    ring = [(0.38 + math.cos(t) * 0.185, front - 0.3 + math.sin(t) * 0.075, z + 0.36 + math.sin(t) * 0.17) for t in (i / 24 * 2 * math.pi for i in range(25))]
    tube('leather', ring, 0.016, 7, 1)
    rbox('cabin', (0.3, 0.05, 0.06), (0.38, front - 0.31, z + 0.36), 0.02, 2)
    for x in (-0.38, 0.38):
        seat(None, x, front, z, 0.52, leather, min(roof_z - 0.03, z + 0.86))
        seat(None, x, rear, z + 0.01, 0.54, leather, min(roof_z - 0.09, z + 0.78), 0.16)
    rbox(leather, (0.26, 0.46, 0.13), (0, rear, z + 0.01), 0.04, 3)


if __name__ == '__main__':
    out = Path(sys.argv[sys.argv.index('--out') + 1]) if '--out' in sys.argv else cars.OUT
    draft = '--draft' in sys.argv
    out.mkdir(parents=True, exist_ok=True)
    body()
    for o in PARTS:
        o.data.transform(Matrix.Translation((0, SHIFT, 0)))
    if not draft:
        rich = join_copy()
        fine = rich.copy()
        fine.data = rich.data.copy()
        bpy.context.collection.objects.link(fine)
        light = thrift(rich, 8200)
        m = light.modifiers.new('n', 'DATA_TRANSFER')
        m.object, m.use_loop_data, m.data_types_loops, m.loop_mapping = fine, True, {'CUSTOM_NORMAL'}, 'POLYINTERP_NEAREST'
        bpy.context.view_layer.objects.active = light
        bpy.ops.object.modifier_apply(modifier='n')
        bpy.data.objects.remove(fine)
        lighter(light, 'car_qaisar', 1e9)
    n = len(PARTS)
    room(-0.18, 0.72, 0.86, 1.87)
    for o in PARTS[n:]:
        o.data.transform(Matrix.Translation((0, SHIFT, 0)))
    finish('car_qaisar', not draft)
    wheel('wheel_qaisar', 5, 0.15, 0.027, 0.27, True)
    save(out / 'qaisar.glb', ['car_qaisar', 'wheel_qaisar'])
    if not draft:
        save(out / 'flow-qaisar.glb', ['car_qaisar_lo'])
