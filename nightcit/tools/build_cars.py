"""Машины NightCit. Запуск: python tools/build_cars.py [папка с CarConcept.glb] (нужен bpy).
Кузов — одна гладкая поверхность: сечения поперёк машины, протянутые вдоль неё по кривым.
Стёкла, фары, решётка и стыки ложатся на эту поверхность лучами, а затенение считается в вершинах."""
import math
import random
import sys
from pathlib import Path

import bpy
import bmesh
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree

import kit3d
from kit3d import MATS, PARTS, ball, lathe, mat, obj_from, rbox, tube

OUT = Path(__file__).resolve().parent.parent / 'public' / 'models' / 'cars'
random.seed(5)

mat('paint', (40, 90, 180), 0.25, 0.3)
mat('car_glass', (9, 12, 16), 0.03, 0.0)
mat('gloss', (8, 8, 10), 0.1)
mat('plastic', (22, 22, 24), 0.75)
mat('under', (6, 6, 7), 0.95)
mat('chrome', (214, 218, 224), 0.12, 1.0)
mat('satin', (132, 136, 142), 0.35, 0.9)
mat('rim', (166, 170, 176), 0.24, 0.9)
mat('rim_dark', (38, 40, 44), 0.35, 0.8)
mat('disc', (92, 94, 98), 0.4, 0.9)
mat('tyre', (17, 17, 18), 0.88)
mat('red_glass', (96, 5, 10), 0.06)

mat('mirror', (190, 196, 204), 0.16, 0.95)
mat('gold', (224, 176, 82), 0.25, 0.9)
mat('lens', (120, 132, 142), 0.03, 0.0, 0.0, 0.16)
mat('headlight', (236, 242, 250), 0.12, 0.1, 0.25)
mat('taillight', (150, 6, 12), 0.12, 0.0, 0.2)
mat('indicator_l', (240, 120, 14), 0.16, 0.0, 0.15)
mat('indicator_r', (240, 120, 15), 0.16, 0.0, 0.15)
mat('reverse_light', (214, 220, 226), 0.16, 0.0, 0.1)
mat('cabin', (26, 27, 30), 0.85)
mat('leather', (34, 34, 38), 0.55)
mat('leather_tan', (176, 122, 74), 0.5)
mat('leather_red', (120, 18, 24), 0.5)
mat('livery', (18, 58, 150), 0.22, 0.1)
mat('livery_white', (244, 246, 250), 0.35)
mat('beacon_r', (170, 10, 16), 0.1, 0.0, 0.1)
mat('beacon_b', (14, 48, 190), 0.1, 0.0, 0.1)
mat('red_line', (196, 14, 22), 0.35)
mat('plate_f', (240, 240, 236), 0.5)
mat('plate_r', (240, 240, 236), 0.51)


def curve(points, x):
    """Плавная кривая без выбросов через точки (x, y) — монотонный кубический сплайн."""
    if x <= points[0][0]:
        return points[0][1]
    if x >= points[-1][0]:
        return points[-1][1]
    i = max(k for k in range(len(points) - 1) if points[k][0] <= x)
    slope = [(b[1] - a[1]) / (b[0] - a[0]) for a, b in zip(points, points[1:])]

    def tangent(k):
        if k == 0:
            return slope[0]
        if k == len(points) - 1:
            return slope[-1]
        a, b = slope[k - 1], slope[k]
        if a * b <= 0:
            return 0.0
        ha, hb = points[k][0] - points[k - 1][0], points[k + 1][0] - points[k][0]
        wa, wb = 2 * hb + ha, hb + 2 * ha
        return (wa + wb) / (wa / a + wb / b)
    h = points[i + 1][0] - points[i][0]
    t = (x - points[i][0]) / h
    return ((1 + 2 * t) * (1 - t) ** 2 * points[i][1] + t * (1 - t) ** 2 * h * tangent(i)
            + t * t * (3 - 2 * t) * points[i + 1][1] + t * t * (t - 1) * h * tangent(i + 1))


def mix(a, b, t):
    return a + (b - a) * t


def spin(material, profile, seg, loc=(0, 0, 0)):
    """Тело вращения вокруг оси X без крышек: profile — (радиус, x)."""
    bm = bmesh.new()
    rings = [[bm.verts.new((x, math.cos(i / seg * 2 * math.pi) * r, math.sin(i / seg * 2 * math.pi) * r)) for i in range(seg)] for r, x in profile]
    for a, b in zip(rings, rings[1:]):
        for i in range(seg):
            bm.faces.new((a[i], a[(i + 1) % seg], b[(i + 1) % seg], b[i]))
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=0.0004)
    o = obj_from(bm, material)
    o.data.transform(Matrix.Translation(loc))
    return o


RIBS = [(0, 0), (1, 0.1), (2, 0.19), (3, 0.275), (4, 0.42), (5, 0.6), (6, 0.78), (7, 0.905), (8, 0.977), (9, 1)]  # где по высоте борта ложатся точки


class Car:
    """Кривые вдоль машины (y от носа к корме):
    top — силуэт по оси; rail — (y, x, z) линия стойки, крыши и края капота; belt — (y, x, z) плечо кузова;
    wide — самая широкая полуширина; crease — высота ребра на борту; nose, tail — вынос по высоте."""

    def __init__(self, top, rail, belt, wide, crease, wheels, arch, floor, nose, tail, ends=(0.5, 3.2, 0.4, 3.6), sill=0.05, scoop=0.012, flare=0.012, hub=0.35):
        self.top, self.belt, self.wide, self.crease = top, belt, wide, crease
        self.rail_x, self.rail_z = [(y, x) for y, x, _ in rail], [(y, z) for y, _, z in rail]
        self.belt_x, self.belt_z = [(y, x) for y, x, _ in belt], [(y, z) for y, _, z in belt]
        self.wheels, self.arch, self.floor, self.hub = wheels, arch, floor, hub
        self.nose, self.tail, self.ends = nose, tail, ends
        self.sill, self.scoop, self.flare = sill, scoop, flare
        self.sink = 0.0  # на сколько утоплено всё, что ставится сейчас (внутренности фар и решёток)
        self.front, self.rear = top[0][0], top[-1][0]
        self.build(1)
        self.tree = BVHTree.FromBMesh(self.mesh(3))

    def pinch(self, y):
        """Насколько сужается план у носа и кормы: скруглённый прямоугольник."""
        ln, pn, lt, pt = self.ends
        s = min(1, (y - self.front) / ln)
        f = (1 - (1 - max(0, s)) ** pn) ** (1 / pn)
        s = min(1, (self.rear - y) / lt)
        return min(f, (1 - (1 - max(0, s)) ** pt) ** (1 / pt))

    def low(self, y):
        z = self.floor
        for wy in self.wheels:
            d = abs(y - wy)
            if d < self.arch:
                z = max(z, self.hub + math.sqrt(self.arch ** 2 - d * d))
        end = min(y - self.front, self.rear - y)
        return z + 0.07 * max(0, 1 - end / 0.45) ** 2

    def section(self, y, fine):
        """Половина сечения снизу вверх: порог, ребро, плечо, стекло, край крыши, ось."""
        zb, w = self.low(y), curve(self.wide, y)
        bx, bz = curve(self.belt_x, y), curve(self.belt_z, y)
        rx, rz = curve(self.rail_x, y), curve(self.rail_z, y)
        zc = min(curve(self.crease, y), bz - 0.05)
        zt = max(curve(self.top, y), rz)
        bulge = sum(max(0, 1 - ((y - wy) / (self.arch * 1.35)) ** 2) ** 2 for wy in self.wheels) * self.flare
        # борт штампованный: внизу двери ребро, над ним вогнутость, под верхним ребром резкая полка — на них и ломается отражение
        cut = self.scoop + min(self.scoop * 1.6, 0.011)
        key = [(self.floor, w - self.sill), (self.floor + 0.07, w - self.sill * 0.45), (self.floor + 0.125, w - 0.005), (self.floor + 0.165, w - 0.006 - cut * 0.8), (mix(self.floor, zc, 0.6), w - 0.004 - cut * 0.75), (zc - 0.06, w - cut), (zc - 0.014, w - cut * 0.82)]
        key = [k for i, k in enumerate(key) if not i or k[0] > key[i - 1][0] + 0.004]
        out = []
        n = 9 * fine
        for i in range(n):  # низ борта: точки сидят на рёбрах
            z = mix(zb, max(zb + 0.004, zc), curve(RIBS, i / fine))
            out.append((curve(key + [(zc, w)], z) + bulge * min(1, max(0, (z - 0.3) / 0.25)), z))
        n = 5 * fine
        for i in range(n):  # от ребра до плеча: сразу наклон к крыше, у плеча круче
            t = i / n
            z = mix(max(zb + 0.004, zc), bz, t)
            out.append((mix(w, bx, 0.5 * t + 0.5 * t ** 2.4) + bulge * (1 - t), z))
        n = 3 * fine
        for i in range(n):  # скругление плеча
            t = i / n
            a = t * math.pi / 2
            out.append((bx - 0.022 * (1 - math.cos(a)), bz + 0.012 * math.sin(a)))
        x0, z0 = bx - 0.022, bz + 0.012
        n = 6 * fine
        for i in range(n):  # боковое стекло
            t = i / n
            out.append((mix(x0, rx, t) + 0.018 * math.sin(math.pi * t) * min(1, (rz - z0) / 0.2 if rz > z0 else 0), mix(z0, rz, t)))
        n = 10 * fine
        for i in range(n + 1):  # крыша, капот, лобовое
            t = i / n
            out.append((rx * (1 - t), rz + (zt - rz) * (1 - (1 - t) ** 2.3)))
        return out

    def stations(self, fine):
        ln, pn, lt, pt = self.ends
        ys = set()
        f = [i / (9 * fine) for i in range(9 * fine)]
        ys |= {self.front + ln * (1 - (1 - v ** pn) ** (1 / pn)) for v in f} | {self.rear - lt * (1 - (1 - v ** pt) ** (1 / pt)) for v in f}
        # вдоль силуэта шаг по длине кривой: на стёклах точки гуще
        y, step = self.front + 0.01, 0.075 / fine
        while y < self.rear:
            ys.add(y)
            dz = abs(curve(self.top, y + 0.004) - curve(self.top, y - 0.004)) / 0.008
            y += step / math.sqrt(1 + dz * dz)
        for wy in self.wheels:
            ys = {v for v in ys if abs(v - wy) > self.arch + 0.02}
            ys |= {wy + self.arch * math.sin(math.radians(a / fine)) for a in range(-90 * fine, 91 * fine, 9)} | {wy - self.arch - 0.008, wy + self.arch + 0.008}
        out = []
        for v in sorted(ys):
            if not out or v - out[-1] > 0.0012:
                out.append(v)
        while out[-1] > self.rear - 0.0012:
            out.pop()
        return out + [self.rear]  # самый край нужен всегда, иначе в корме останется щель

    def rows(self, fine):
        rows = []
        ln, _, lt, _ = self.ends
        for y in self.stations(fine):
            f, row = self.pinch(y), []
            a, b = max(0, 1 - (y - self.front) / ln), max(0, 1 - (self.rear - y) / lt)
            for x, z in self.section(y, fine):
                row.append(Vector((x * f, y - curve(self.nose, z) * a ** 0.6 + curve(self.tail, z) * b ** 0.6, z)))
            rows.append(row)
        return rows

    def mesh(self, fine):
        bm = bmesh.new()
        rows = self.rows(fine)
        grid = [[bm.verts.new(p) for p in row] + [bm.verts.new((-p.x, p.y, p.z)) for p in row[-2::-1]] for row in rows]
        for a, b in zip(grid, grid[1:]):
            for i in range(len(a) - 1):
                bm.faces.new((a[i], b[i], b[i + 1], a[i + 1]))
        bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=0.0004)
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        return bm

    def build(self, fine):
        self.holes, self.frames = [], []
        o = self.body = obj_from(self.mesh(fine), 'paint')
        o.data.set_sharp_from_angle(angle=math.radians(50))
        # тёмное днище и ниши колёс
        bm = bmesh.new()
        lines = []
        for row in self.rows(1):
            p = row[0]
            lines.append([bm.verts.new((x, p.y, p.z + 0.004)) for x in (p.x, p.x * 0.5, 0, -p.x * 0.5, -p.x)])
        for a, b in zip(lines, lines[1:]):
            for i in range(4):
                bm.faces.new((a[i], a[i + 1], b[i + 1], b[i]))
        obj_from(bm, 'under')
        for wy in self.wheels:
            for s in (-1, 1):
                w = curve(self.wide, wy)
                bm = bmesh.new()
                rings = [[bm.verts.new((s * x, wy + math.cos(a) * r, self.hub + math.sin(a) * r)) for a in (math.radians(-25 + i * 11.5) for i in range(21))]
                         for x, r in ((w - 0.02, self.arch - 0.002), (w - 0.06, self.arch - 0.012), (w - 0.36, self.arch - 0.012), (w - 0.36, 0.02))]
                for a, b in zip(rings, rings[1:]):
                    for i in range(20):
                        bm.faces.new((a[i], a[i + 1], b[i + 1], b[i]))
                obj_from(bm, 'under')

    # ---------- точки на поверхности ----------
    def hit(self, origin, way):
        p, n, *_ = self.tree.ray_cast(Vector(origin), Vector(way).normalized())
        return (p, n if n.dot(Vector(way)) < 0 else -n) if p else None

    def side(self, y, z):
        return self.hit((2.5, y, z), (-1, 0, 0))

    def above(self, x, y):
        return self.hit((x, y, 4), (0, 0, -1))

    def end(self, q, z, back=False):
        """Точка на носу или корме: q — поперёк, как на листе перед бампером; за углом лист огибает кузов."""
        y0 = self.rear if back else self.front
        way = Vector((q, (1 if back else -1) * 0.85, 0)).normalized()
        centre = Vector((0, y0 - (1 if back else -1) * 0.85, z))
        found = self.hit(centre + way * 4, -way)
        return found if found and abs(found[0].y - y0) < 0.84 else None  # ниже бампера луч уходит под машину

    def patch(self, material, at, nu, nv, off=0.003, tuck=0.004, both=True):
        """Накладка: at(u, v) возвращает точку поверхности; края утоплены в кузов."""
        for s in (1, -1) if both else (1,):
            name = {'turn': 'indicator_l' if s > 0 else 'indicator_r'}.get(material, material)
            bm, grid = bmesh.new(), []
            us = [-1] + list(range(nu + 1)) + [nu + 1]
            vs = [-1] + list(range(nv + 1)) + [nv + 1]
            for i in us:
                row = []
                for k in vs:
                    edge = i in (-1, nu + 1) or k in (-1, nv + 1)
                    found = at(min(1, max(0, i / nu)), min(1, max(0, k / nv)))
                    if not found:
                        row.append(None)
                        continue
                    p, n = found
                    p = p + n * ((-tuck if edge else off) - self.sink)
                    row.append(bm.verts.new((p.x * s, p.y, p.z)))
                grid.append(row)
            for a, b in zip(grid, grid[1:]):
                for k in range(len(a) - 1):
                    quad = [a[k], b[k], b[k + 1], a[k + 1]]
                    if None not in quad:
                        bm.faces.new(quad if s > 0 else quad[::-1])
            bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=0.0003)
            me = bpy.data.meshes.new('m')
            bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
            bm.to_mesh(me)
            bm.free()
            me.materials.append(MATS[name])
            for f in me.polygons:
                f.use_smooth = True
            me.set_sharp_from_angle(angle=math.radians(35))
            o = bpy.data.objects.new('o', me)
            bpy.context.collection.objects.link(o)
            PARTS.append(o)

    def pocket(self, corners, depth, back=False, floor='gloss', wall='gloss', bow=(0, 0), both=True, n=(14, 6), rim='under', edge=0.004, round_=0.0):
        """Настоящее углубление в кузове: прорезает в нём окно по четырём углам, ставит стенки и дно.
        Так утоплены фары, решётки и воздухозаборники. Дальше внутренности ставятся при self.sink = глубина."""
        def spot(u, v):
            a, b, c, d = corners
            q = [mix(mix(a[k], b[k], v), mix(d[k], c[k], v), u) for k in (0, 1)]
            q[1] += math.sin(math.pi * u) * mix(bow[0], bow[1], v)
            if round_:  # скруглённые углы: у краёв высота меньше
                e = min(u, 1 - u) / round_
                if e < 1:
                    mid = [mix(mix(a[1], b[1], 0.5), mix(d[1], c[1], 0.5), u), 1 - (1 - math.sqrt(max(0, 1 - (1 - e) ** 2))) * 0.42]
                    q[1] = mid[0] + (q[1] - mid[0]) * mid[1]
            return q
        nu, nv = max(n[0], 10), max(n[1], 4)
        line = [spot(i / nu, 0) for i in range(nu)] + [spot(1, i / nv) for i in range(nv)] + [spot(1 - i / nu, 1) for i in range(nu)] + [spot(0, 1 - i / nv) for i in range(nv)]
        y0, k = (self.rear, -1) if back else (self.front, 1)

        def flat(p):
            d = (y0 + k * 0.85 - p.y) * k
            return (0.85 * p.x / d, p.z) if d > 0.25 and (p.y - y0) * k < 0.85 else None

        def within(q, poly):
            odd = False
            for (x1, z1), (x2, z2) in zip(poly, poly[1:] + poly[:1]):
                if (z1 > q[1]) != (z2 > q[1]) and q[0] < (x2 - x1) * (q[1] - z1) / (z2 - z1) + x1:
                    odd = not odd
            return odd
        for s in (1, -1) if both else (1,):
            poly = [(x * s, z) for x, z in line]
            lo = [min(p[i] for p in poly) - 0.012 for i in (0, 1)]
            hi = [max(p[i] for p in poly) + 0.012 for i in (0, 1)]
            bm = bmesh.new()
            bm.from_mesh(self.body.data)
            for _ in range(3):  # мельче сетка у выреза, новые точки кладём на истинную поверхность
                long = set()
                for f in bm.faces:
                    pts = [flat(v.co) for v in f.verts]
                    if None in pts or max(p[0] for p in pts) < lo[0] or min(p[0] for p in pts) > hi[0] or max(p[1] for p in pts) < lo[1] or min(p[1] for p in pts) > hi[1]:
                        continue
                    if all(within(p, poly) for p in pts) and max(e.calc_length() for e in f.edges) < 0.05:
                        continue
                    long |= {e for e in f.edges if e.calc_length() > 0.03}
                if not long:
                    break
                old = set(bm.verts)
                bmesh.ops.subdivide_edges(bm, edges=list(long), cuts=1, use_grid_fill=True)
                for v in bm.verts:
                    if v not in old:
                        q = flat(v.co)
                        found = q and self.end(q[0], q[1], back)
                        if found and (found[0] - v.co).length < 0.03:
                            v.co = found[0]
            bm.to_mesh(self.body.data)
            bm.free()

            def inside(p, _):
                q = flat(p)
                return bool(q) and lo[0] < q[0] < hi[0] and within(q, poly)
            keep, self.holes = self.holes, [inside]
            self.cut(self.body, 0)
            self.holes = keep
            for f in self.body.data.polygons:
                f.use_smooth = True
            mid = [sum(p[i] for p in poly) / len(poly) for i in (0, 1)]
            rings = []
            for q in poly:
                away = Vector((q[0] - mid[0], q[1] - mid[1])).normalized() * edge
                p, m = self.end(q[0], q[1], back) or (None, None)
                o, on = self.end(q[0] + away.x, q[1] + away.y, back) or (p, m)
                if p:
                    rings.append((o - on * 0.002, o + on * 0.0012, p + m * 0.0012, p - m * depth))
            for name, a, b in ((rim, 0, 2), (wall, 2, 3)):
                bm = bmesh.new()
                loops = [[bm.verts.new(r[i]) for r in rings] for i in range(a, b + 1)]
                for p, q in zip(loops, loops[1:]):
                    for i in range(len(p)):
                        j = (i + 1) % len(p)
                        bm.faces.new((p[i], p[j], q[j], q[i]) if (s * k > 0) else (p[j], p[i], q[i], q[j]))
                o = obj_from(bm, name)
                f = o.data.polygons[0]
                near = min(rings, key=lambda r: (r[2] - f.center).length)
                middle = sum((r[2] for r in rings), Vector()) / len(rings)
                if name == wall and f.normal.dot(middle - near[2]) < 0:
                    o.data.flip_normals()
        was, self.sink = self.sink, 0.0
        self.patch(floor, lambda u, v: self.end(*spot(u, v), back), *n, off=-depth, tuck=depth, both=both)
        self.sink = was
        return line

    def trim(self, line, r, material='chrome', off=0.004, back=False, both=True):
        """Объёмная окантовка по контуру (q, z): хромовая рамка решётки или фары."""
        for s in (1, -1) if both else (1,):
            pts = [h[0] + h[1] * (off - self.sink) for h in (self.end(q * s, z, back) for q, z in line) if h]
            tube(material, pts + pts[:1], r, 7, 1)

    def led(self, points, r, material='headlight', off=0.004, back=False, both=True, n=4):
        """Светящаяся нить: объёмная трубка по точкам (q, z)."""
        for s in (1, -1) if both else (1,):
            path = [self.end(q.x * s, q.y, back) for q in kit3d.spline([(a, b, 0) for a, b in points], n)]
            name = {'turn': 'indicator_l' if s > 0 else 'indicator_r'}.get(material, material)
            tube(name, [h[0] + h[1] * (off - self.sink) for h in path if h], r, 6, 1)

    def projector(self, q, z, r, back=False, glow='headlight', ring=True):
        """Линза прожектора: чёрный стакан, хромовый ободок, выпуклое стекло и светящееся кольцо вокруг."""
        p, n = self.end(q, z, back)
        for s in (-1, 1):
            at = Vector((p.x * s, p.y, p.z)) - Vector((n.x * s, n.y, n.z)) * self.sink
            aim = Vector((n.x * s * 0.35, n.y, n.z * 0.3)).to_track_quat('Z', 'Y').to_matrix().to_4x4()
            parts = [('gloss', [(r * 1.5, -0.02), (r * 1.46, 0.012), (r * 1.3, 0.016), (r * 1.18, -0.004)]), ('chrome', [(r * 1.18, -0.004), (r * 1.14, 0.012), (r * 1.0, 0.014), (r * 0.98, 0.004)]),
                     (glow, [(r * 0.98, 0.006), (r * 0.8, 0.018), (r * 0.45, 0.026), (0.0, 0.029)])]
            if ring:
                parts.append((glow, [(r * 1.72, -0.004), (r * 1.7, 0.012), (r * 1.54, 0.012), (r * 1.5, -0.004)]))
            for m, prof in parts:
                o = lathe(m, prof, seg=26)
                o.data.transform(Matrix.Translation(at) @ aim)

    def mesh_grille(self, x0, x1, z0, z1, step, material='gloss', width=0.0032, back=False, wide=None):
        """Сетка решётки ромбами; wide(z) — полуширина проёма на высоте z."""
        wide = wide or (lambda z: x1)
        h = step * 0.62
        rows = int((z1 - z0) / h)
        for i in range(rows):
            a, b = z0 + i * h, z0 + (i + 1) * h
            w = min(wide(a), wide(b))
            k = int((w - max(x0, -w)) / step)
            for j in range(k):
                u = max(x0, -w) + j * step
                m = u + step / 2
                pts = [(u, a), (m, b)] if i % 2 else [(m, a), (u, b)]
                self.seam(pts, 'back' if back else 'front', width, material, 0.003, both=x0 > -0.001, n=1)
                pts = [(m, b), (u + step, a)] if i % 2 else [(m, a), (u + step, b)]
                self.seam(pts, 'back' if back else 'front', width, material, 0.003, both=x0 > -0.001, n=1)

    def quad(self, material, corners, back=None, off=0.003, bow=(0, 0), both=True, n=(12, 5)):
        """Накладка по четырём углам: внутренний нижний, внутренний верхний, внешний верхний, внешний нижний.
        back: False — нос, True — корма, 'side' — борт (y, z), 'top' — сверху (x, y). bow — прогиб нижней и верхней кромок."""
        pick = {'side': self.side, 'top': self.above}.get(back) or (lambda q, z: self.end(q, z, back))

        def at(u, v):
            a, b, c, d = corners
            p = [mix(mix(a[k], b[k], v), mix(d[k], c[k], v), u) for k in (0, 1)]
            p[1] += math.sin(math.pi * u) * mix(bow[0], bow[1], v)
            return pick(*p)
        self.patch(material, at, *n, off=off, both=both)

    def seam(self, points, kind='side', width=0.0035, material='under', off=0.0012, both=True, n=8):
        """Тонкая линия по кузову: стык панелей или молдинг."""
        pick = {'side': self.side, 'top': self.above, 'front': self.end, 'back': lambda q, z: self.end(q, z, True)}[kind]
        path = [(p[0] - p[1] * self.sink, p[1]) for p in (pick(a.x, a.y) for a in kit3d.spline([(x, y, 0) for x, y in points], n)) if p]
        for s in (1, -1) if both else (1,):
            bm = bmesh.new()
            rows = []
            for i, (p, nrm) in enumerate(path):
                d = (path[min(i + 1, len(path) - 1)][0] - path[max(i - 1, 0)][0]).normalized()
                e = nrm.cross(d).normalized() * width
                rows.append([bm.verts.new((v.x * s, v.y, v.z)) for v in (p - e - nrm * 0.002, p - e * 0.8 + nrm * off, p + e * 0.8 + nrm * off, p + e - nrm * 0.002)])
            for a, b in zip(rows, rows[1:]):
                for k in range(3):
                    bm.faces.new((a[k], a[k + 1], b[k + 1], b[k]))
            obj_from(bm, material)

    # ---------- прозрачные стёкла и салон ----------
    def cut(self, o, margin):
        """Прорезает в детали окна ровно по линии стекла."""
        bm = bmesh.new()
        bm.from_mesh(o.data)
        for inside in self.holes:
            fresh = set()
            for e in list(bm.edges):
                a, b = e.verts
                ina, inb = inside(a.co, margin), inside(b.co, margin)
                if ina == inb:
                    continue
                lo, hi = (a.co.copy(), b.co.copy()) if ina else (b.co.copy(), a.co.copy())
                for _ in range(14):
                    mid = (lo + hi) / 2
                    lo, hi = (mid, hi) if inside(mid, margin) else (lo, mid)
                spot, long = (lo + hi) / 2, (b.co - a.co).length
                t = (spot - a.co).length / long
                if 0.002 < t < 0.998:
                    _, v = bmesh.utils.edge_split(e, a, t)
                    fresh.add(v)
                else:
                    fresh.add(a if t < 0.5 else b)
            for f in list(bm.faces):
                on = [v for v in f.verts if v in fresh]
                if len(on) == 2 and not any(set(e.verts) == set(on) for e in f.edges):
                    bmesh.utils.face_split(f, *on)
            gone = []
            for f in bm.faces:
                rest = [v for v in f.verts if v not in fresh]
                if inside(f.calc_center_median(), margin * 0.5) and (not rest or all(inside(v.co, margin * 0.5) for v in rest)):
                    gone.append(f)
            bmesh.ops.delete(bm, geom=gone, context='FACES')
        bm.to_mesh(o.data)
        bm.free()

    def cabin(self, front, rear, z, roof, leather='leather', back=True):
        """Открывает стёкла и ставит салон. front, rear — подушки сидений по длине, z — высота подушки, roof — до потолка."""
        for o in [self.body, *self.frames]:
            self.cut(o, 0.004 if o is self.body else 0.012)
        # изнанка кузова: двери, стойки и потолок
        bm = bmesh.new()
        bm.from_mesh(self.body.data)
        a, b = front - 1.15, rear + 0.75
        bmesh.ops.delete(bm, geom=[f for f in bm.faces if not (a < f.calc_center_median().y < b and f.calc_center_median().z > z - 0.2)], context='FACES')
        bm.normal_update()
        for v in bm.verts:
            v.co -= v.normal * 0.02
        bmesh.ops.reverse_faces(bm, faces=bm.faces)
        me = bpy.data.meshes.new('m')
        bm.to_mesh(me)
        bm.free()
        me.materials.clear()
        me.materials.append(MATS['cabin'])
        o = bpy.data.objects.new('o', me)
        bpy.context.collection.objects.link(o)
        PARTS.append(o)
        w = curve(self.belt_x, front) - 0.06
        rbox('cabin', (w * 2, b - a, 0.04), (0, (a + b) / 2, z - 0.16), 0.01)
        rbox('cabin', (w * 2, 0.5, 0.16), (0, front - 0.86, z + 0.3), 0.06, 3)  # торпедо
        rbox('gloss', (w * 1.5, 0.02, 0.05), (0, front - 0.605, z + 0.31), 0.008, 2)
        rbox('gloss', (0.26, 0.015, 0.15), (0, front - 0.62, z + 0.37), 0.006, 2, rot=(-0.12, 0, 0))
        rbox('cabin', (0.24, 0.95, 0.2), (0, front - 0.1, z - 0.02), 0.04, 3)
        rbox(leather, (0.2, 0.4, 0.06), (0, front + 0.12, z + 0.11), 0.025, 3)
        for s in (-1, 1):
            rbox(leather, (0.03, 1.0, 0.09), (s * (w - 0.02), front - 0.1, z + 0.16), 0.014, 2)
        ring = [(0.37 + math.cos(t) * 0.18, front - 0.5 + math.sin(t) * 0.075, z + 0.36 + math.sin(t) * 0.165) for t in (i / 20 * 2 * math.pi for i in range(21))]
        tube('leather', ring, 0.015, 7, 1)
        rbox('cabin', (0.3, 0.05, 0.05), (0.37, front - 0.505, z + 0.36), 0.02, 2)
        for x in (-0.37, 0.37):
            self.seat(x, front, z, 0.5, leather, min(roof - 0.03, z + 0.86))
        if back:
            for x in (-0.38, 0.38):
                self.seat(x, rear, z + 0.01, 0.52, leather, min(roof - 0.09, z + 0.76), 0.16)
            rbox(leather, (0.26, 0.46, 0.13), (0, rear, z + 0.01), 0.04, 3)

    def seat(self, x, y, z, w, leather, top, lean=0.32):
        """Кресло: подушка и спинка с валиками, подголовник."""
        rbox(leather, (w * 0.62, 0.5, 0.13), (x, y - 0.02, z), 0.05, 3, rot=(-0.1, 0, 0))
        h = top - z - 0.22
        for s in (-1, 1):
            rbox(leather, (w * 0.19, 0.48, 0.17), (x + s * w * 0.4, y - 0.01, z + 0.02), 0.045, 3, rot=(-0.1, 0, 0))
            rbox(leather, (w * 0.19, 0.17, h * 0.86), (x + s * w * 0.38, y + 0.25 + lean * h * 0.5, z + 0.04 + h * 0.46), 0.05, 3, rot=(-lean, 0, 0))
        for i in range(4):  # простёжка спинки
            t = (i + 0.5) / 4
            rbox(leather, (w * 0.62, 0.13, h / 4 + 0.012), (x, y + 0.26 + lean * h * t, z + 0.04 + h * t), 0.03, 3, rot=(-lean, 0, 0))
        rbox(leather, (w * 0.52, 0.1, 0.17), (x, y + 0.285 + lean * (h + 0.1), top - 0.085), 0.04, 3, rot=(-lean * 0.6, 0, 0))
        for s in (-1, 1):
            tube('satin', [(x + s * 0.06, y + 0.275 + lean * h, z + h), (x + s * 0.06, y + 0.285 + lean * (h + 0.1), z + h + 0.1)], 0.006, 5, 1)

    # ---------- готовые узлы ----------
    def windows(self, cuts, lift=0.018, drop=0.03, frame='gloss', trim=None):
        """Боковое остекление; cuts — границы стёкол [(низ y, верх y), ...] от передней стойки к задней."""
        first, last = cuts[0], cuts[-1]

        def pane(a, b, grow):
            def at(u, v):
                y = mix(mix(a[0], b[0], u), mix(a[1], b[1], u), v)
                lo, hi = curve(self.belt_z, y) + lift - grow, curve(self.rail_z, y) - drop + grow
                return self.side(y, mix(lo, max(lo + 0.001, hi), v))
            return at
        self.patch(frame, pane((first[0] - 0.02, first[1] - 0.02), (last[0] + 0.02, last[1] + 0.02), 0.012), 34, 6, 0.002)
        self.frames += PARTS[-2:]

        def opening(a, b):
            def inside(p, m):
                lo, hi = curve(self.belt_z, p.y) + lift, curve(self.rail_z, p.y) - drop
                if abs(p.x) < 0.4 or hi - lo < 0.03:
                    return False
                v = min(1, max(0, (p.z - lo) / (hi - lo)))
                return lo + m < p.z < hi - m and mix(a[0], a[1], v) + 0.016 + m < p.y < mix(b[0], b[1], v) - 0.016 - m
            return inside
        for a, b in zip(cuts, cuts[1:]):
            self.holes.append(opening(a, b))
            self.patch('car_glass', pane((a[0] + 0.016, a[1] + 0.016), (b[0] - 0.016, b[1] - 0.016), 0), 12, 6, 0.0045)
        if trim:
            line = [first[0] - 0.03 + (last[0] - first[0] + 0.05) * i / 9 for i in range(10)]
            self.seam([(y, curve(self.belt_z, y) + lift - 0.02) for y in line], width=0.008, material=trim, off=0.005, n=3)
            line = [mix(first[0], last[0], i / 13) for i in range(14)]
            self.seam([(y, max(curve(self.rail_z, y) - drop + 0.018, curve(self.belt_z, y) + lift)) for y in line], width=0.006, material=trim, off=0.005, n=3)

    def screen(self, y0, y1, x0, x1, curve0=0.0, curve1=0.0, axis='top', frame=0.03):
        """Лобовое или заднее стекло: низ y0 (z для axis='back'), верх y1, полуширины, прогиб к оси."""
        pick = self.above if axis == 'top' else (lambda x, z: self.hit((x, 5, z), (0, -1, 0)))

        def at(grow):
            def f(u, v):
                x = mix(-1, 1, u) * (mix(x0, x1, v) + grow)
                k = 1 - mix(-1, 1, u) ** 2
                d = grow if y1 > y0 else -grow
                return pick(x, mix(y0 - d + curve0 * k, y1 + d + curve1 * k, v))
            return f
        self.patch('gloss', at(frame), 22, 10, 0.002, both=False)
        self.frames.append(PARTS[-1])

        def inside(p, m):
            q = p.y if axis == 'top' else p.z
            if p.z < 0.6 or (axis != 'top' and p.y < 0.8):
                return False
            v = min(1, max(0, (q - y0) / (y1 - y0)))
            w = mix(x0, x1, v) - m
            k = 1 - min(1, abs(p.x) / (w + m)) ** 2
            a, b = sorted((y0 + curve0 * k, y1 + curve1 * k))
            return abs(p.x) < w and a + m < q < b - m
        self.holes.append(inside)
        self.patch('car_glass', at(0), 22, 10, 0.0045, both=False)

    def handle(self, y, z, material='paint', long=0.095):
        p, n = self.side(y, z)
        self.quad('under', [(y - long * 0.7, z - 0.018), (y - long * 0.7, z + 0.02), (y + long * 0.7, z + 0.02), (y + long * 0.7, z - 0.018)], 'side', 0.0015, n=(6, 2))
        for s in (-1, 1):
            rbox(material, (0.02, long * 2, 0.024), (s * (p.x + 0.022), y, z + 0.002), 0.009, 3)
            for e in (-1, 1):
                rbox(material, (0.03, 0.022, 0.022), (s * (p.x + 0.008), y + e * long * 0.86, z + 0.002), 0.008, 2)

    def mirror(self, y, z, material='paint', size=1.0):
        p, n = self.side(y, z - 0.02)
        x = p.x + 0.115 * size
        for s, turn in ((-1, 'indicator_r'), (1, 'indicator_l')):
            rbox(material, (0.215 * size, 0.125 * size, 0.135 * size), (s * x, y, z + 0.055), 0.05 * size, 4, rot=(0, 0, s * 0.12))
            rbox('gloss', (0.19 * size, 0.012, 0.115 * size), (s * x, y + 0.058 * size, z + 0.055), 0.005, 2)
            rbox('chrome', (0.175 * size, 0.012, 0.1 * size), (s * x, y + 0.062 * size, z + 0.055), 0.004)
            rbox(turn, (0.13 * size, 0.012, 0.02), (s * (x + 0.03), y - 0.073 * size, z + 0.05), 0.004, 1, rot=(0, 0, s * 0.35))
            tube('gloss', [(s * (p.x - 0.02), y + 0.02, z - 0.012), (s * (p.x + 0.05), y + 0.01, z + 0.012), (s * (x - 0.02), y, z + 0.03)], (0.032, 0.022), 8, 3)

    def plate(self, z, back=False, tilt=None):
        """Место под номер: рамка и сама табличка с развёрткой — надпись рисует игра."""
        p, n = self.end(0, z, back)
        s = 1 if back else -1
        angle = math.atan2(n.z, abs(n.y)) if tilt is None else tilt
        y = max((s * self.end(q, h, back)[0].y for q in (0, 0.25) for h in (z - 0.055, z, z + 0.055))) * s - s * self.sink
        rbox('plastic', (0.545, 0.014, 0.135), (0, y + s * 0.006, z), 0.006, 2, rot=(-s * angle, 0, 0))
        bm = bmesh.new()
        uv = bm.loops.layers.uv.new('UVMap')
        turn = Matrix.Rotation(-s * angle, 4, 'X')
        vs = [bm.verts.new(turn @ Vector((x, s * 0.009, h)) + Vector((0, y + s * 0.006, z))) for x, h in ((-0.26, -0.056), (0.26, -0.056), (0.26, 0.056), (-0.26, 0.056))]
        face = bm.faces.new(vs if not back else vs[::-1])
        for loop, v in zip(face.loops, (vs if not back else vs[::-1])):
            i = vs.index(v)
            u = (0, 1, 1, 0)[i]
            loop[uv].uv = (1 - u if back else u, (0, 0, 1, 1)[i])
        me = bpy.data.meshes.new('m')
        bm.to_mesh(me)
        bm.free()
        me.materials.append(MATS['plate_r' if back else 'plate_f'])
        o = bpy.data.objects.new('o', me)
        bpy.context.collection.objects.link(o)
        PARTS.append(o)

    def badge(self, z, back=False, r=0.045):
        """Знак NightCit: полумесяц в кольце."""
        p, n = self.end(0, z, back)
        s = 1 if back else -1
        turn = (math.radians(90) - s * math.atan2(n.z, abs(n.y)) * -1, 0, 0)
        c = p + n * 0.004
        lathe('gloss', [(0.0, 0.004), (r * 0.9, 0.004), (r * 0.9, -0.006)], c, 24, rot=turn)
        ring = [(math.cos(a) * r, 0, math.sin(a) * r) for a in (i / 20 * 2 * math.pi for i in range(21))]
        tube('chrome', [c + n * 0.003 + Vector((x, -n.z * h * s * s, h * abs(n.y))) for x, _, h in ring], 0.0045, 6, 1)
        moon = [(math.cos(a) * r * 0.55 - r * 0.05, math.sin(a) * r * 0.55) for a in (math.radians(55 + i * 25) for i in range(11))]
        tube('chrome', [c + n * 0.007 + Vector((x * -s, -n.z * h, h * abs(n.y))) for x, h in moon], 0.005, 6, 2)

    def bulb(self, q, z, r, off=0.0, material='headlight'):
        """Линза ближнего света: хромовое кольцо и сам рассеиватель."""
        p, n = self.end(q, z)
        for s in (-1, 1):
            c = Vector((p.x * s, p.y, p.z)) + Vector((n.x * s, n.y, n.z)) * (off - self.sink)
            lathe('satin', [(r * 1.25, 0.002), (r * 1.18, 0.012), (r * 1.0, 0.01), (r * 0.96, 0.0)], c, 24, rot=(math.radians(90), 0, 0))
            ball(material, r, c, (1, 0.42, 1), 3)

    def lip(self, wide, z, low, out, material='gloss', back=False, line=None):
        """Полка бампера: выступает вперёд на out, стоит на высоте low..low+0.018; line — цвет кромки."""
        s = 1 if back else -1
        rows = []
        for i in range(33):
            q = mix(-wide, wide, i / 32)
            hit = self.end(q, z, back)
            if hit:
                p, n = hit
                n = Vector((n.x, n.y, 0)).normalized()
                rows.append((Vector((p.x, p.y, 0)), n))
        for name, a, b, z0, z1 in ((material, -0.05, out, low, low + 0.018), (line, out - 0.01, out + 0.004, low - 0.004, low + 0.008)):
            if not name:
                continue
            bm = bmesh.new()
            rings = [[bm.verts.new((v.x, v.y, h)) for v, h in ((p + n * a, z0), (p + n * b, z0), (p + n * b, z1), (p + n * a, z1))] for p, n in rows]
            for r, q in zip(rings, rings[1:]):
                for i in range(4):
                    bm.faces.new((r[i], r[(i + 1) % 4], q[(i + 1) % 4], q[i]))
            bm.faces.new(rings[0])
            bm.faces.new(rings[-1])
            obj_from(bm, name)

    def pipes(self, spots, z, r=0.04, y=0.02):
        for x in spots:
            p = (self.end(x, z, True) or self.end(x, z + 0.08, True))[0]
            for s in (-1, 1):
                lathe('chrome', [(r * 0.92, -0.12), (r, 0.0), (r * 1.06, 0.012), (r * 0.94, 0.016), (r * 0.86, 0.0), (r * 0.8, -0.1), (0.0, -0.1)], (s * x, p.y + y, z), 20, rot=(math.radians(-90), 0, 0))

    def wipers(self, y0, z=None):
        for x0, x1 in ((-0.5, 0.06), (0.02, 0.58)):
            pts = [self.above(mix(x0, x1, t), y0 + 0.02 + 0.11 * t) for t in (0, 0.33, 0.66, 1)]
            tube('plastic', [p + n * 0.014 for p, n in pts], (0.009, 0.005), 6, 2)

    def fin(self, y):
        """Антенна-плавник на крыше."""
        bm = bmesh.new()
        rings = []
        for k in range(8):
            t = k / 7
            h, w = 0.058 * t ** 1.3 * (1 if k < 7 else 0.15), 0.024 * math.sin(math.pi * (0.15 + 0.6 * t)) * (1 if k < 7 else 0.5)
            z = self.above(0, y + 0.17 * t)[0].z - 0.003
            rings.append([bm.verts.new((x * w, y + 0.17 * t, z + h * e)) for x, e in ((-1, 0), (-0.62, 0.6), (-0.15, 1), (0.15, 1), (0.62, 0.6), (1, 0))])
        for a, b in zip(rings, rings[1:]):
            for i in range(5):
                bm.faces.new((a[i], a[i + 1], b[i + 1], b[i]))
        bm.faces.new(rings[-1])
        obj_from(bm, 'gloss')


def shade(o, rays=40, reach=1.1):
    """Затенение вершин: сколько неба видно из каждой точки (земля и сам кузов его закрывают)."""
    me = o.data
    tree = BVHTree.FromPolygons([v.co for v in me.vertices], [p.vertices for p in me.polygons])
    dirs = []
    for i in range(rays):
        z = 1 - (i + 0.5) / rays
        a = i * 2.399963
        dirs.append(Vector((math.cos(a) * math.sqrt(1 - z * z), math.sin(a) * math.sqrt(1 - z * z), z)))
    layer = me.color_attributes.new('ao', 'BYTE_COLOR', 'CORNER')
    done = {}
    normals = [Vector(n.vector) for n in me.corner_normals]  # один раз: каждое обращение пересчитывает всё заново
    corner = [l.vertex_index for l in me.loops]
    colors = [1.0] * (4 * len(corner))
    for poly in me.polygons:
        for li in poly.loop_indices:
            v = corner[li]
            n = normals[li]
            k = (v, round(n.x, 1), round(n.y, 1), round(n.z, 1))
            if k not in done:
                up = n.to_track_quat('Z', 'Y')
                p = me.vertices[v].co + n * 0.006
                light = total = 0.0
                for d in dirs:
                    w = up @ d
                    weight = d.z
                    total += weight
                    hit = tree.ray_cast(p, w, reach)
                    if hit[0] is None:
                        seen = 1.0
                        if w.z < 0 and p.z / -w.z < 2.5:
                            seen = 0.35 + 0.4 * min(1, p.z)  # свет от дороги слабее, чем от неба
                        light += weight * seen
                    else:
                        light += weight * 0.45 * (hit[3] / reach) ** 0.7
                a = min(1, light / total * 1.12)
                done[k] = 0.16 + 0.84 * a
            c = done[k]
            colors[li * 4:li * 4 + 3] = c, c, c
    layer.data.foreach_set('color', colors)


def finish(name, ao=True):
    bpy.ops.object.select_all(action='DESELECT')
    for o in PARTS:
        o.select_set(True)
        if not o.data.uv_layers:
            o.data.uv_layers.new(name='UVMap')
    bpy.context.view_layer.objects.active = PARTS[0]
    bpy.ops.object.join()
    o = PARTS[0]
    o.name = name
    PARTS.clear()
    if ao:
        shade(o)
    o.data.calc_loop_triangles()
    print('car', name, len(o.data.loop_triangles), flush=True)
    return o


def barys():
    """«Барыс» — низкий спортивный седан."""
    c = Car(
        top=[(-2.42, 0.665), (-2.38, 0.71), (-2.2, 0.765), (-1.8, 0.84), (-1.3, 0.905), (-0.98, 0.94), (-0.93, 0.956), (-0.5, 1.203), (-0.1, 1.393), (0.15, 1.45), (0.5, 1.467), (0.85, 1.439), (1.15, 1.358), (1.72, 1.105), (1.78, 1.088), (2.1, 1.088), (2.34, 1.077), (2.4, 1.042), (2.42, 0.973)],
        rail=[(-2.42, 0.62, 0.655), (-2.2, 0.72, 0.745), (-1.6, 0.76, 0.86), (-1, 0.77, 0.925), (-0.8, 0.765, 0.956), (-0.4, 0.69, 1.168), (0, 0.615, 1.341), (0.3, 0.585, 1.393), (0.7, 0.585, 1.393), (1.05, 0.61, 1.306), (1.45, 0.67, 1.14), (1.75, 0.72, 1.059), (2.1, 0.73, 1.059), (2.42, 0.66, 0.967)],
        belt=[(-2.42, 0.83, 0.63), (-2.2, 0.855, 0.71), (-1.5, 0.87, 0.83), (-0.8, 0.865, 0.89), (0.2, 0.86, 0.915), (1.0, 0.875, 0.945), (1.5, 0.885, 0.965), (2.1, 0.855, 0.975), (2.42, 0.8, 0.93)],
        wide=[(-2.42, 0.89), (-1.5, 0.93), (-0.6, 0.918), (0.4, 0.915), (1.45, 0.942), (2.1, 0.92), (2.42, 0.88)],
        crease=[(-2.42, 0.56), (-1.5, 0.67), (0, 0.705), (1.4, 0.77), (2.42, 0.82)],
        wheels=(-1.5, 1.45), arch=0.378, floor=0.2, hub=0.355,
        nose=[(0.2, -0.09), (0.32, 0.0), (0.45, 0.012), (0.56, 0.0), (0.68, -0.05), (0.9, -0.1)],
        tail=[(0.2, -0.1), (0.35, 0.0), (0.55, 0.015), (0.7, -0.012), (0.95, -0.03), (1.06, 0.004)], ends=(0.52, 3.0, 0.42, 3.4))
    c.screen(-0.9, -0.07, 0.71, 0.55, -0.045, -0.02)
    c.screen(1.7, 1.0, 0.63, 0.53, 0.03, 0.03)
    c.windows([(-0.72, -0.25), (0.2, 0.26), (0.99, 0.9), (1.36, 1.08)], trim='chrome')
    c.seam([(-0.78, 0.3), (-0.8, 0.55), (-0.76, 0.87)])
    c.seam([(0.17, 0.26), (0.19, 0.6), (0.21, 0.92)])
    c.seam([(1.0, 0.45), (1.07, 0.62), (1.13, 0.8), (1.1, 0.95)])
    c.seam([(-0.78, 0.265), (0.2, 0.255), (0.98, 0.27)])
    c.handle(-0.02, 0.79)
    c.handle(0.82, 0.815)
    c.seam([(0.66, -2.12), (0.735, -1.7), (0.745, -1.06)], 'top')
    c.seam([(-0.62, -2.2), (0, -2.33), (0.62, -2.2)], 'top', both=False)
    c.seam([(0.3, -2.1), (0.4, -1.6), (0.52, -1.05)], 'top', 0.012, 'paint', 0.002)
    c.seam([(0.69, 1.8), (0.7, 2.1), (0.66, 2.33)], 'top')
    c.seam([(-2.02, 0.68), (-1.98, 0.6), (-1.93, 0.52)], 'side')
    c.seam([(1.98, 0.68), (1.93, 0.6), (1.88, 0.52)], 'side')
    c.quad('plastic', [(-1.05, 0.2), (-1.05, 0.262), (1.02, 0.262), (1.02, 0.2)], 'side', 0.012, n=(26, 2))
    # нос: широкие двойные «ноздри», фары с крючками света, три больших воздухозаборника
    c.pocket([(0.325, 0.547), (0.36, 0.68), (1.46, 0.75), (1.25, 0.614)], 0.05, False, 'mirror', 'mirror', bow=(0, 0.006), n=(20, 5))
    c.sink = 0.044
    for q, z in ((0.56, 0.617), (0.84, 0.645)):
        c.projector(q, z, 0.0275, ring=False)
        c.quad('headlight', [(q - 0.1, z - 0.045), (q - 0.09, z - 0.031), (q + 0.12, z - 0.015), (q + 0.11, z - 0.029)], False, 0.013, n=(7, 1))
        c.quad('headlight', [(q + 0.1, z - 0.03), (q + 0.13, z + 0.042), (q + 0.146, z + 0.044), (q + 0.12, z - 0.03)], False, 0.013, n=(2, 4))
    c.quad('turn', [(0.4, 0.654), (0.4, 0.664), (1.34, 0.722), (1.33, 0.71)], False, 0.013, n=(20, 1))
    c.sink = 0
    c.quad('lens', [(0.325, 0.547), (0.36, 0.68), (1.46, 0.75), (1.25, 0.614)], False, 0.0025, (0, 0.006), n=(20, 5))
    kidney = [(0.022, 0.5), (0.02, 0.655), (0.3, 0.665), (0.325, 0.6), (0.27, 0.5)]
    c.pocket([(0.022, 0.502), (0.02, 0.655), (0.312, 0.663), (0.272, 0.502)], 0.06, False, 'under', 'plastic', n=(9, 5))
    c.sink = 0.02
    for a, b in zip(kidney, kidney[1:] + kidney[:1]):
        c.seam([a, b], 'front', 0.014, 'chrome', 0.024, n=5)
    for k in range(7):
        x = 0.052 + k * 0.036
        c.seam([(x, 0.51), (x + 0.004, 0.652)], 'front', 0.011, 'gloss', 0.017, n=3)
    c.sink = 0
    c.pocket([(-0.5, 0.235), (-0.56, 0.405), (0.56, 0.405), (0.5, 0.235)], 0.06, False, 'under', 'plastic', both=False, n=(22, 5))
    c.sink = 0.02
    for k in range(-9, 10):
        c.seam([(k * 0.055 - 0.03, 0.245), (k * 0.055 + 0.03, 0.395)], 'front', 0.0035, 'gloss', 0.009, both=False, n=2)
        c.seam([(k * 0.055 + 0.03, 0.245), (k * 0.055 - 0.03, 0.395)], 'front', 0.0035, 'gloss', 0.0095, both=False, n=2)
    c.sink = 0
    c.pocket([(0.68, 0.235), (0.66, 0.4), (1.16, 0.485), (1.06, 0.25)], 0.06, False, 'under', 'plastic', n=(11, 6))
    c.seam([(0.7, 0.34), (0.86, 0.345), (1.1, 0.4)], 'front', 0.012, 'gloss', 0.012, n=6)
    c.quad('gloss', [(-1.16, 0.205), (-1.18, 0.232), (1.18, 0.232), (1.16, 0.205)], False, 0.02, both=False, n=(34, 2))
    c.badge(0.7, r=0.038)
    c.plate(0.4)
    # корма: фонари буквой Г, тонкая полоска на крышке
    c.pocket([(0.5, 0.81), (0.46, 0.9), (1.5, 0.93), (1.4, 0.78)], 0.03, True, 'red_glass', 'gloss', n=(24, 6))
    c.sink = 0.024
    c.quad('taillight', [(0.49, 0.868), (0.475, 0.89), (1.46, 0.918), (1.45, 0.892)], True, 0.004, n=(26, 1))
    c.quad('taillight', [(0.94, 0.796), (0.94, 0.815), (1.4, 0.815), (1.39, 0.792)], True, 0.004, n=(12, 1))
    c.quad('taillight', [(1.32, 0.812), (1.35, 0.895), (1.44, 0.897), (1.4, 0.812)], True, 0.004, n=(3, 4))
    c.quad('turn', [(0.94, 0.828), (0.94, 0.856), (1.32, 0.862), (1.31, 0.828)], True, 0.004, n=(10, 1))
    c.quad('reverse_light', [(0.54, 0.826), (0.535, 0.852), (0.87, 0.856), (0.87, 0.826)], True, 0.004, n=(9, 1))
    c.sink = 0
    c.quad('lens', [(0.5, 0.81), (0.46, 0.9), (1.5, 0.93), (1.4, 0.78)], True, 0.002, n=(24, 6))
    c.seam([(0.905, 0.79), (0.9, 0.93)], 'back', 0.005, n=5)
    c.pocket([(-0.3, 0.6), (-0.33, 0.765), (0.33, 0.765), (0.3, 0.6)], 0.026, True, 'paint', 'paint', both=False, n=(12, 4))
    c.quad('plastic', [(-0.78, 0.23), (-0.9, 0.4), (0.9, 0.4), (0.78, 0.23)], True, 0.004, both=False, n=(22, 4))
    for x in (-0.24, -0.08, 0.08, 0.24):
        rbox('gloss', (0.012, 0.16, 0.12), (x, 2.36, 0.29), 0.004)
    c.quad('taillight', [(0.94, 0.42), (0.94, 0.436), (1.24, 0.446), (1.24, 0.43)], True, 0.005, n=(5, 1))
    c.seam([(-1.3, 0.56), (-0.6, 0.545), (0.6, 0.545), (1.3, 0.56)], 'back', both=False)
    c.pipes((0.56, 0.69), 0.315)
    c.quad('gloss', [(-0.6, 2.18), (-0.58, 2.26), (0.58, 2.26), (0.6, 2.18)], 'top', 0.014, (0.02, 0.035), both=False, n=(24, 3))
    c.badge(0.945, True, 0.04)
    c.sink = 0.02
    c.plate(0.685, True)
    c.sink = 0
    c.mirror(-0.6, 0.93)
    c.wipers(-0.93)
    c.fin(0.92)
    return c


def sunqar():
    """«Сұңқар» — седан девяностых: ровные плоскости, чёткие рёбра."""
    c = Car(
        top=[(-2.3, 0.74), (-2.27, 0.775), (-2.1, 0.805), (-1.5, 0.86), (-0.95, 0.9), (-0.9, 0.915), (-0.5, 1.15), (-0.2, 1.315), (-0.05, 1.355), (0.3, 1.38), (0.7, 1.375), (0.92, 1.33), (1.42, 0.995), (1.48, 0.975), (1.9, 0.975), (2.24, 0.965), (2.29, 0.94), (2.3, 0.9)],
        rail=[(-2.3, 0.7, 0.735), (-2.0, 0.74, 0.8), (-1.0, 0.75, 0.885), (-0.8, 0.745, 0.91), (-0.4, 0.68, 1.125), (-0.12, 0.625, 1.275), (0.2, 0.605, 1.325), (0.65, 0.605, 1.32), (0.9, 0.62, 1.265), (1.25, 0.685, 1.045), (1.42, 0.72, 0.965), (2.0, 0.74, 0.962), (2.3, 0.7, 0.9)],
        belt=[(-2.3, 0.8, 0.715), (-2.0, 0.815, 0.77), (-1.2, 0.825, 0.845), (-0.6, 0.825, 0.87), (0.4, 0.825, 0.89), (1.4, 0.825, 0.92), (2.1, 0.815, 0.92), (2.3, 0.79, 0.88)],
        wide=[(-2.3, 0.825), (-1.4, 0.848), (0, 0.85), (1.4, 0.85), (2.3, 0.82)],
        crease=[(-2.3, 0.665), (0, 0.72), (2.3, 0.78)],
        wheels=(-1.38, 1.32), arch=0.352, floor=0.23, hub=0.33,
        nose=[(0.23, -0.05), (0.36, 0.03), (0.5, 0.035), (0.53, 0.0), (0.74, -0.012), (0.9, -0.03)],
        tail=[(0.23, -0.05), (0.36, 0.03), (0.5, 0.035), (0.54, 0.0), (0.9, -0.015)], ends=(0.34, 4.2, 0.32, 4.2), sill=0.035, scoop=0.004, flare=0.008)
    c.screen(-0.87, -0.14, 0.69, 0.57, -0.03, -0.012)
    c.screen(1.38, 0.86, 0.63, 0.55, 0.02, 0.015)
    c.windows([(-0.7, -0.32), (0.2, 0.22), (0.86, 0.8), (1.1, 0.93)], frame='plastic', trim='plastic')
    c.seam([(-0.76, 0.3), (-0.78, 0.6), (-0.76, 0.85)])
    c.seam([(0.18, 0.28), (0.19, 0.6), (0.2, 0.88)])
    c.seam([(0.9, 0.42), (0.99, 0.62), (1.04, 0.8), (1.0, 0.9)])
    c.seam([(-0.76, 0.285), (0.2, 0.28), (0.9, 0.29)])
    c.seam([(0.69, -2.1), (0.725, -1.6), (0.73, -1.0)], 'top')
    c.seam([(0.71, 1.5), (0.715, 1.9), (0.69, 2.24)], 'top')
    c.handle(0.03, 0.8, 'plastic', 0.08)
    c.handle(0.76, 0.81, 'plastic', 0.08)
    for a, b in ((-1.0, -0.79), (-0.75, 0.17), (0.21, 0.93)):  # молдинг дверей
        c.quad('plastic', [(a, 0.535), (a, 0.59), (b, 0.59), (b, 0.535)], 'side', 0.012, n=(12, 2))
    c.quad('plastic', [(-0.98, 0.232), (-0.98, 0.28), (0.92, 0.28), (0.92, 0.232)], 'side', 0.006, n=(24, 1))
    # бамперы чёрные снизу, с хромом
    for back in (False, True):
        c.quad('plastic', [(-1.5, 0.385), (-1.5, 0.52), (1.5, 0.52), (1.5, 0.385)], back, 0.014, both=False, n=(34, 3))
        c.seam([(-1.45, 0.525), (-0.7, 0.525), (0.7, 0.525), (1.45, 0.525)], 'back' if back else 'front', 0.007, 'chrome', 0.014, both=False)
        c.quad('plastic', [(-0.8, 0.25), (-0.86, 0.36), (0.86, 0.36), (0.8, 0.25)], back, 0.009, both=False, n=(28, 3))
    c.quad('headlight', [(0.45, 0.26), (0.45, 0.33), (0.6, 0.33), (0.6, 0.26)], False, 0.007, n=(4, 2))
    c.quad('gloss', [(-0.95, 0.575), (-0.95, 0.712), (0.95, 0.712), (0.95, 0.575)], False, 0.002, both=False, n=(28, 3))
    for k in range(6):
        z = 0.592 + k * 0.02
        c.seam([(-0.4, z), (0, z), (0.4, z)], 'front', 0.0035, 'satin', 0.008, both=False, n=4)
    c.seam([(-0.43, 0.582), (-0.43, 0.708), (0.43, 0.708), (0.43, 0.582), (-0.43, 0.582)], 'front', 0.006, 'chrome', 0.009, both=False, n=1)
    c.pocket([(0.465, 0.584), (0.465, 0.705), (0.91, 0.705), (0.91, 0.584)], 0.05, False, 'mirror', 'mirror', n=(10, 5))
    c.sink = 0.044
    c.quad('headlight', [(0.49, 0.6), (0.49, 0.688), (0.66, 0.688), (0.66, 0.6)], False, 0.007, n=(5, 3))
    c.quad('headlight', [(0.69, 0.6), (0.69, 0.688), (0.88, 0.688), (0.88, 0.6)], False, 0.007, n=(5, 3))
    c.sink = 0
    c.quad('lens', [(0.465, 0.584), (0.465, 0.705), (0.91, 0.705), (0.91, 0.584)], False, 0.0025, n=(10, 5))
    c.quad('turn', [(0.93, 0.588), (0.93, 0.704), (1.75, 0.704), (1.75, 0.588)], False, 0.006, n=(12, 3))
    c.badge(0.645, r=0.038)
    c.plate(0.455, tilt=0)
    c.quad('gloss', [(-1.62, 0.63), (-1.62, 0.83), (1.62, 0.83), (1.62, 0.63)], True, 0.002, both=False, n=(36, 4))
    c.quad('taillight', [(0.62, 0.735), (0.62, 0.818), (1.58, 0.818), (1.58, 0.735)], True, 0.006, n=(16, 2))
    c.quad('taillight', [(0.36, 0.645), (0.36, 0.72), (0.6, 0.72), (0.6, 0.645)], True, 0.006, n=(5, 2))
    c.quad('turn', [(0.84, 0.645), (0.84, 0.722), (1.58, 0.722), (1.58, 0.645)], True, 0.006, n=(12, 2))
    c.quad('reverse_light', [(0.63, 0.645), (0.63, 0.722), (0.81, 0.722), (0.81, 0.645)], True, 0.006, n=(4, 2))
    c.badge(0.875, True, 0.03)
    c.plate(0.735, True, 0)
    c.pipes((0.5,), 0.27, 0.026, 0.03)
    c.mirror(-0.6, 0.89, 'plastic', 0.92)
    c.wipers(-0.9)
    p, _ = c.above(0.56, -1.0)
    tube('chrome', [(-0.62, 1.2, 0.95), (-0.62, 1.46, 0.97)], 0.004, 5, 1)
    return c


def samal():
    """«Самал» — городской хэтчбек."""
    c = Car(
        top=[(-2.0, 0.735), (-1.97, 0.79), (-1.8, 0.86), (-1.4, 0.94), (-1.1, 0.985), (-1.05, 1.0), (-0.6, 1.24), (-0.25, 1.4), (0.0, 1.465), (0.4, 1.49), (0.9, 1.475), (1.35, 1.43), (1.5, 1.4), (1.6, 1.3), (1.78, 1.1), (1.86, 1.02), (1.95, 0.97), (1.98, 0.88)],
        rail=[(-2.0, 0.6, 0.725), (-1.7, 0.7, 0.86), (-1.1, 0.735, 0.97), (-0.9, 0.735, 1.005), (-0.5, 0.675, 1.21), (-0.15, 0.62, 1.365), (0.2, 0.6, 1.42), (0.8, 0.6, 1.415), (1.25, 0.6, 1.365), (1.45, 0.615, 1.3), (1.62, 0.65, 1.14), (1.8, 0.69, 1.0), (1.98, 0.66, 0.87)],
        belt=[(-2.0, 0.76, 0.695), (-1.7, 0.795, 0.82), (-1.1, 0.81, 0.92), (-0.5, 0.81, 0.955), (0.4, 0.82, 0.985), (1.1, 0.835, 1.02), (1.6, 0.815, 1.02), (1.98, 0.76, 0.86)],
        wide=[(-2.0, 0.83), (-1.25, 0.868), (-0.4, 0.86), (0.4, 0.862), (1.22, 0.885), (1.98, 0.83)],
        crease=[(-2.0, 0.6), (-1.0, 0.72), (0.4, 0.77), (1.3, 0.84), (1.98, 0.8)],
        wheels=(-1.25, 1.22), arch=0.352, floor=0.22, hub=0.33,
        nose=[(0.22, -0.08), (0.36, 0.0), (0.5, 0.012), (0.66, -0.005), (0.8, -0.05)],
        tail=[(0.22, -0.08), (0.38, 0.012), (0.55, 0.02), (0.66, -0.01), (0.88, -0.02), (1.02, -0.02)], ends=(0.55, 2.7, 0.42, 3.0), sill=0.05, scoop=0.014, flare=0.014)
    c.screen(-1.02, -0.2, 0.69, 0.56, -0.05, -0.02)
    c.screen(1.06, 1.34, 0.58, 0.5, 0, 0, 'back', 0.016)
    c.windows([(-0.82, -0.42), (0.2, 0.24), (0.86, 0.8), (1.28, 1.12)])
    c.seam([(-0.8, 0.32), (-0.83, 0.6), (-0.8, 0.93)])
    c.seam([(0.17, 0.28), (0.19, 0.6), (0.21, 0.98)])
    c.seam([(0.82, 0.45), (0.9, 0.62), (0.98, 0.84), (0.94, 1.0)])
    c.seam([(-0.8, 0.285), (0.2, 0.275), (0.8, 0.29)])
    c.seam([(0.63, -1.74), (0.7, -1.5), (0.715, -1.12)], 'top')
    c.handle(0.0, 0.845)
    c.handle(0.72, 0.87)
    c.quad('plastic', [(-0.83, 0.222), (-0.83, 0.29), (0.8, 0.29), (0.8, 0.222)], 'side', 0.012, n=(22, 2))
    for wy in c.wheels:  # накладки арок
        c.seam([(wy + math.cos(a) * 0.37, 0.33 + math.sin(a) * 0.37) for a in (math.radians(-8 + i * 19.6) for i in range(11))], 'side', 0.02, 'plastic', 0.008, n=4)
    c.pocket([(0.455, 0.62), (0.495, 0.74), (1.31, 0.835), (1.23, 0.675)], 0.05, False, 'mirror', 'mirror', n=(18, 5))
    c.sink = 0.044
    c.projector(0.72, 0.695, 0.0361, ring=False)
    c.quad('headlight', [(0.5, 0.632), (0.5, 0.645), (1.2, 0.698), (1.2, 0.684)], False, 0.006, n=(14, 1))
    c.quad('turn', [(0.93, 0.72), (0.94, 0.762), (1.22, 0.79), (1.2, 0.735)], False, 0.006, n=(6, 2))
    c.sink = 0
    c.quad('lens', [(0.455, 0.62), (0.495, 0.74), (1.31, 0.835), (1.23, 0.675)], False, 0.0025, n=(18, 5))
    c.quad('gloss', [(-0.44, 0.62), (-0.42, 0.66), (0.42, 0.66), (0.44, 0.62)], False, 0.002, both=False, n=(14, 2))
    c.seam([(-0.44, 0.64), (0, 0.632), (0.44, 0.64)], 'front', 0.006, 'chrome', 0.006, both=False)
    c.quad('gloss', [(-0.5, 0.3), (-0.58, 0.44), (0.58, 0.44), (0.5, 0.3)], False, 0.002, both=False, n=(16, 4))
    for z in (0.33, 0.36, 0.39, 0.42):
        c.seam([(-0.5, z), (0, z), (0.5, z)], 'front', 0.0035, 'plastic', 0.007, both=False, n=4)
    c.quad('plastic', [(0.72, 0.31), (0.75, 0.42), (1.08, 0.45), (1.0, 0.33)], False, 0.002, n=(7, 3))
    c.bulb(0.86, 0.375, 0.032)
    c.quad('plastic', [(-1.0, 0.235), (-1.02, 0.275), (1.02, 0.275), (1.0, 0.235)], False, 0.014, both=False, n=(26, 2))
    c.badge(0.71)
    c.plate(0.5)
    c.pocket([(0.62, 0.78), (0.66, 0.965), (1.42, 1.0), (1.32, 0.8)], 0.03, True, 'red_glass', 'gloss', n=(14, 6))
    c.sink = 0.024
    c.quad('taillight', [(0.68, 0.915), (0.69, 0.95), (1.38, 0.982), (1.36, 0.93)], True, 0.004, n=(12, 2))
    c.quad('taillight', [(0.66, 0.855), (0.67, 0.9), (0.98, 0.91), (0.96, 0.86)], True, 0.004, n=(6, 2))
    c.quad('turn', [(1.0, 0.86), (1.02, 0.908), (1.35, 0.918), (1.33, 0.868)], True, 0.004, n=(6, 2))
    c.quad('reverse_light', [(0.66, 0.8), (0.66, 0.838), (1.3, 0.85), (1.28, 0.81)], True, 0.004, n=(10, 1))
    c.sink = 0
    c.quad('lens', [(0.62, 0.78), (0.66, 0.965), (1.42, 1.0), (1.32, 0.8)], True, 0.002, n=(14, 6))
    c.quad('plastic', [(-0.7, 0.25), (-0.82, 0.44), (0.82, 0.44), (0.7, 0.25)], True, 0.004, both=False, n=(20, 4))
    c.quad('taillight', [(0.86, 0.44), (0.86, 0.465), (1.12, 0.475), (1.12, 0.45)], True, 0.006, n=(5, 1))
    c.seam([(-1.05, 0.6), (-0.5, 0.585), (0.5, 0.585), (1.05, 0.6)], 'back', both=False)
    c.pocket([(-0.3, 0.63), (-0.33, 0.8), (0.33, 0.8), (0.3, 0.63)], 0.026, True, 'paint', 'paint', both=False, n=(12, 4))
    p = [c.above(x, 1.42) for x in (-0.52, -0.26, 0, 0.26, 0.52)]
    tube('paint', [v + Vector((0, 0.05, 0.004)) for v, _ in p], (0.028, 0.028), 8, 3)
    rbox('taillight', (0.3, 0.012, 0.014), (0, 1.5, p[2][0].z + 0.002), 0.004)
    tube('plastic', [(-0.02, 1.605, 1.1), (0.2, 1.63, 1.105), (0.42, 1.62, 1.12)], (0.011, 0.006), 6, 2)
    c.badge(0.87, True)
    c.sink = 0.02
    c.plate(0.715, True)
    c.sink = 0
    c.mirror(-0.68, 1.0)
    c.wipers(-1.05)
    c.fin(1.15)
    return c


def tulpar():
    """«Тұлпар» — большой внедорожник."""
    c = Car(
        top=[(-2.42, 1.02), (-2.38, 1.08), (-2.2, 1.12), (-1.6, 1.156), (-1.1, 1.172), (-1.05, 1.189), (-0.75, 1.483), (-0.45, 1.738), (-0.3, 1.816), (0, 1.866), (0.8, 1.894), (1.6, 1.883), (2.05, 1.844), (2.16, 1.794), (2.24, 1.65), (2.34, 1.294), (2.39, 1.15), (2.42, 1)],
        rail=[(-2.42, 0.78, 1.005), (-2.1, 0.84, 1.1), (-1.2, 0.86, 1.15), (-0.98, 0.855, 1.183), (-0.7, 0.8, 1.439), (-0.4, 0.735, 1.683), (-0.1, 0.71, 1.777), (0.6, 0.705, 1.81), (1.6, 0.705, 1.799), (2, 0.71, 1.749), (2.14, 0.725, 1.672), (2.26, 0.75, 1.383), (2.34, 0.77, 1.161), (2.42, 0.76, 0.98)],
        belt=[(-2.42, 0.87, 0.97), (-2.1, 0.9, 1.05), (-1.2, 0.915, 1.1), (-0.4, 0.915, 1.115), (0.8, 0.915, 1.13), (1.8, 0.91, 1.145), (2.2, 0.9, 1.14), (2.42, 0.87, 0.96)],
        wide=[(-2.42, 0.935), (-1.46, 0.972), (-0.3, 0.958), (0.5, 0.958), (1.42, 0.975), (2.42, 0.935)],
        crease=[(-2.42, 0.9), (0, 0.965), (2.42, 1.0)],
        wheels=(-1.46, 1.42), arch=0.424, floor=0.36, hub=0.395,
        nose=[(0.36, -0.06), (0.5, 0.03), (0.66, 0.035), (0.72, 0.0), (0.95, -0.01), (1.08, -0.05)],
        tail=[(0.36, -0.05), (0.5, 0.035), (0.68, 0.04), (0.74, 0.0), (1.1, -0.01), (1.7, -0.01)], ends=(0.4, 4.0, 0.3, 4.2), sill=0.05, scoop=0.008, flare=0.022)
    c.screen(-1.02, -0.4, 0.78, 0.67, -0.04, -0.015)
    c.screen(1.24, 1.72, 0.68, 0.62, 0, 0, 'back', 0.025)
    c.windows([(-0.88, -0.56), (0.12, 0.14), (1.02, 1.0), (1.98, 1.86)], drop=0.045, trim='chrome')
    for pts in ([(-0.94, 0.5), (-0.96, 0.8), (-0.93, 1.1)], [(0.1, 0.45), (0.11, 0.8), (0.12, 1.12)], [(0.92, 0.72), (1.0, 0.86), (1.05, 1.0), (1.03, 1.14)]):
        c.seam(pts)
    c.seam([(-0.94, 0.47), (0.1, 0.46), (0.88, 0.48)])
    c.seam([(0.77, -2.1), (0.815, -1.7), (0.825, -1.12)], 'top')
    c.seam([(0.45, -2.2), (0.5, -1.7), (0.6, -1.12)], 'top', 0.014, 'paint', 0.004)
    c.handle(-0.06, 1.0, 'chrome')
    c.handle(0.84, 1.01, 'chrome')
    for wy in c.wheels:
        c.seam([(wy + math.cos(a) * 0.448, 0.395 + math.sin(a) * 0.448) for a in (math.radians(-4 + i * 18.8) for i in range(11))], 'side', 0.027, 'plastic', 0.014, n=4)
    c.quad('plastic', [(-0.93, 0.362), (-0.93, 0.5), (0.86, 0.5), (0.86, 0.362)], 'side', 0.012, n=(24, 3))
    c.quad('chrome', [(-0.9, 0.5), (-0.9, 0.514), (0.84, 0.514), (0.84, 0.5)], 'side', 0.016, n=(24, 1))
    for s in (-1, 1):
        rbox('plastic', (0.2, 1.72, 0.05), (s * 0.98, -0.02, 0.37), 0.02, 3)
        rbox('satin', (0.12, 1.6, 0.008), (s * 1.0, -0.02, 0.398), 0.003)
        rail = [c.above(0.64, y)[0] for y in (-0.2, 0.3, 0.9, 1.5, 1.95)]
        tube('satin', [Vector((s * v.x, v.y, v.z + (0.012 if i in (0, 4) else 0.05))) for i, v in enumerate(rail)], 0.017, 8, 5)
    # решётка из толстых хромовых планок, которые переходят в фары
    c.pocket([(-0.5, 0.76), (-0.55, 1.0), (0.55, 1.0), (0.5, 0.76)], 0.06, False, 'under', 'plastic', bow=(0, 0.01), both=False, n=(20, 6))
    c.sink = 0.02
    for z, w in ((0.795, 0.5), (0.865, 0.52), (0.935, 0.535)):
        c.quad('chrome', [(-w, z - 0.019), (-w, z + 0.019), (w, z + 0.019), (w, z - 0.019)], False, 0.026, both=False, n=(20, 2))
        c.quad('gloss', [(-w, z - 0.004), (-w, z + 0.004), (w, z + 0.004), (w, z - 0.004)], False, 0.03, both=False, n=(20, 1))
    for a, b in (((-0.5, 0.75), (0.5, 0.75)), ((-0.57, 1.012), (0.57, 1.012)), ((-0.5, 0.75), (-0.57, 1.012)), ((0.5, 0.75), (0.57, 1.012))):
        c.seam([a, b], 'front', 0.03, 'chrome', 0.022, both=False, n=14)
    c.sink = 0
    c.pocket([(0.59, 0.805), (0.62, 1.008), (1.48, 1.018), (1.37, 0.842)], 0.05, False, 'mirror', 'mirror', n=(20, 5))
    c.sink = 0.044
    c.projector(0.74, 0.91, 0.0344, ring=False)
    c.projector(0.89, 0.915, 0.0344, ring=False)
    c.quad('headlight', [(0.63, 0.978), (0.632, 0.992), (1.43, 1.0), (1.42, 0.985)], False, 0.013, n=(20, 1))
    c.quad('headlight', [(0.62, 0.83), (0.62, 0.842), (1.3, 0.872), (1.3, 0.86)], False, 0.013, n=(17, 1))
    c.quad('turn', [(1.02, 0.88), (1.02, 0.965), (1.4, 0.97), (1.36, 0.893)], False, 0.012, n=(9, 3))
    c.sink = 0
    c.quad('lens', [(0.59, 0.805), (0.62, 1.008), (1.48, 1.018), (1.37, 0.842)], False, 0.0025, n=(20, 5))
    for back in (False, True):
        c.quad('plastic', [(-1.45, 0.4), (-1.45, 0.56), (1.45, 0.56), (1.45, 0.4)], back, 0.012, both=False, n=(34, 3))
        c.quad('satin', [(-0.42, 0.385), (-0.48, 0.47), (0.48, 0.47), (0.42, 0.385)], back, 0.022, both=False, n=(12, 2))
    c.quad('gloss', [(-0.5, 0.585), (-0.56, 0.68), (0.56, 0.68), (0.5, 0.585)], False, 0.002, both=False, n=(16, 3))
    c.quad('gloss', [(0.78, 0.585), (0.8, 0.67), (1.1, 0.68), (1.08, 0.59)], False, 0.004, n=(6, 3))
    c.bulb(0.94, 0.628, 0.034)
    c.badge(0.865, r=0.062)
    c.plate(0.63, tilt=0)
    c.pocket([(0.6, 0.93), (0.6, 1.115), (1.52, 1.12), (1.52, 0.9)], 0.03, True, 'red_glass', 'gloss', n=(24, 6))
    c.sink = 0.024
    c.quad('taillight', [(0.62, 1.055), (0.62, 1.1), (1.5, 1.105), (1.5, 1.055)], True, 0.004, n=(24, 2))
    c.quad('taillight', [(1.3, 0.92), (1.3, 1.05), (1.5, 1.05), (1.5, 0.915)], True, 0.004, n=(6, 4))
    c.quad('turn', [(0.88, 0.945), (0.88, 1.04), (1.28, 1.04), (1.28, 0.935)], True, 0.004, n=(12, 4))
    c.quad('reverse_light', [(0.62, 0.95), (0.62, 1.04), (0.83, 1.04), (0.83, 0.947)], True, 0.004, n=(7, 4))
    c.sink = 0
    c.quad('lens', [(0.6, 0.93), (0.6, 1.115), (1.52, 1.12), (1.52, 0.9)], True, 0.002, n=(24, 6))
    c.quad('chrome', [(-0.58, 0.995), (-0.58, 1.06), (0.58, 1.06), (0.58, 0.995)], True, 0.014, both=False, n=(18, 2))
    c.pocket([(-0.32, 0.8), (-0.34, 0.985), (0.34, 0.985), (0.32, 0.8)], 0.026, True, 'paint', 'paint', both=False, n=(12, 4))
    c.seam([(0.86, 0.72), (0.9, 0.9), (0.9, 1.15)], 'back')
    c.seam([(-0.86, 0.72), (0, 0.715), (0.86, 0.72)], 'back', both=False)
    c.quad('taillight', [(0.8, 0.57), (0.8, 0.6), (1.12, 0.6), (1.12, 0.57)], True, 0.006, n=(5, 1))
    p = c.above(0, 2.08)[0]
    rbox('paint', (1.16, 0.16, 0.026), (0, 2.16, p.z - 0.022), 0.012, 3, rot=(-0.16, 0, 0))
    rbox('taillight', (0.34, 0.012, 0.014), (0, 2.242, p.z - 0.036), 0.004)
    tube('plastic', [(-0.05, 2.335, 1.25), (0.2, 2.34, 1.26), (0.5, 2.315, 1.29)], (0.012, 0.007), 6, 2)
    c.badge(1.105, True, 0.036)
    c.sink = 0.02
    c.plate(0.885, True)
    c.sink = 0
    c.mirror(-0.84, 1.17, 'paint', 1.22)
    c.wipers(-1.06)
    c.fin(1.75)
    return c


def ring_lamp(c, q, z, r, material='taillight', back=True):
    """Круглый фонарь: светящееся кольцо в тёмном стакане."""
    p, n = c.end(q, z, back)
    p = p + n * (0.012 - c.sink)
    for s in (-1, 1):
        at = Vector((p.x * s, p.y, p.z))
        aim = Vector((n.x * s, n.y, n.z)).to_track_quat('Z', 'Y').to_matrix().to_4x4()
        for m, prof in (('gloss', [(r * 1.12, -0.03), (r * 1.12, 0.006), (r * 1.04, 0.01), (r * 0.98, 0.0), (0.0, -0.004)]),
                        (material, [(r * 0.96, 0.0), (r * 0.9, 0.012), (r * 0.66, 0.012), (r * 0.6, 0.0)]),
                        (material, [(r * 0.3, 0.0), (r * 0.26, 0.012), (0.0, 0.014)])):
            o = lathe(m, prof, seg=26)
            o.data.transform(Matrix.Translation(at) @ aim)


def sultan():
    """«Сұлтан» — длинный представительский седан со светлым салоном, по фото игрока."""
    c = Car(
        top=[(-2.6, 0.735), (-2.565, 0.79), (-2.42, 0.838), (-1.9, 0.92), (-1.3, 0.985), (-1.02, 1.005), (-0.96, 1.02), (-0.5, 1.235), (-0.12, 1.395), (0.18, 1.455), (0.55, 1.482), (1.0, 1.468), (1.4, 1.395), (1.95, 1.165), (2.04, 1.142), (2.3, 1.135), (2.5, 1.12), (2.57, 1.085), (2.6, 1.02)],
        rail=[(-2.6, 0.7, 0.72), (-2.42, 0.78, 0.815), (-1.7, 0.82, 0.93), (-1.05, 0.82, 0.985), (-0.82, 0.805, 1.02), (-0.4, 0.725, 1.215), (0.0, 0.655, 1.36), (0.4, 0.625, 1.415), (0.9, 0.625, 1.415), (1.3, 0.65, 1.34), (1.7, 0.72, 1.185), (2.0, 0.77, 1.115), (2.35, 0.77, 1.105), (2.6, 0.7, 1.005)],
        belt=[(-2.6, 0.87, 0.69), (-2.4, 0.895, 0.775), (-1.7, 0.91, 0.895), (-0.9, 0.905, 0.955), (0.3, 0.9, 0.98), (1.1, 0.91, 1.005), (1.7, 0.915, 1.02), (2.3, 0.885, 1.03), (2.6, 0.835, 0.98)],
        wide=[(-2.6, 0.925), (-1.74, 0.953), (-0.7, 0.945), (0.5, 0.945), (1.47, 0.96), (2.2, 0.945), (2.6, 0.905)],
        crease=[(-2.6, 0.64), (-1.7, 0.79), (0, 0.83), (1.5, 0.87), (2.6, 0.92)],
        wheels=(-1.7, 1.47), arch=0.4, floor=0.2, hub=0.37,
        nose=[(0.2, -0.07), (0.32, 0.0), (0.45, 0.012), (0.56, 0.006), (0.74, -0.012), (0.95, -0.06)],
        tail=[(0.2, -0.09), (0.35, 0.0), (0.55, 0.015), (0.62, 0.0), (0.78, -0.012), (1.02, -0.012), (1.13, 0.01)], ends=(0.5, 3.2, 0.42, 3.4), sill=0.045, scoop=0.018)
    c.screen(-0.93, -0.06, 0.755, 0.595, -0.045, -0.02)
    c.screen(1.94, 1.2, 0.675, 0.57, 0.03, 0.03)
    c.windows([(-0.74, -0.26), (0.3, 0.34), (1.28, 1.2), (1.6, 1.36)], trim='chrome')
    c.seam([(1.63, 1.045), (1.66, 1.09), (1.56, 1.2), (1.4, 1.315)], 'side', 0.008, 'chrome', 0.006, n=5)  # излом у задней стойки
    c.seam([(-0.86, 0.3), (-0.89, 0.6), (-0.84, 0.94)])
    c.seam([(0.27, 0.26), (0.29, 0.6), (0.31, 0.98)])
    c.seam([(1.0, 0.45), (1.1, 0.64), (1.27, 0.84), (1.3, 1.01)])
    c.seam([(-0.86, 0.265), (0.27, 0.255), (0.98, 0.27)])
    c.handle(0.07, 0.86, 'chrome')
    c.handle(1.04, 0.885, 'chrome')
    c.seam([(0.72, -2.3), (0.79, -1.85), (0.8, -1.1)], 'top')
    c.seam([(-0.7, -2.44), (0, -2.52), (0.7, -2.44)], 'top', both=False)
    c.seam([(0.34, -2.36), (0.43, -1.8), (0.57, -1.1)], 'top', 0.013, 'paint', 0.004)
    c.seam([(0.73, 2.02), (0.74, 2.25), (0.7, 2.5)], 'top')
    c.quad('gloss', [(-1.2, 0.2), (-1.2, 0.25), (1.02, 0.25), (1.02, 0.2)], 'side', 0.012, n=(26, 2))
    c.quad('under', [(-1.16, 0.572), (-1.14, 0.652), (-0.78, 0.672), (-0.8, 0.625)], 'side', 0.003, n=(8, 2))
    c.quad('chrome', [(-1.15, 0.584), (-1.13, 0.643), (-0.79, 0.665), (-0.81, 0.632)], 'side', 0.012, n=(8, 2))  # хромовая жабра
    # нос: две отдельные «ноздри» в толстом хроме, за ними глубина; фары светлые внутри, с кольцами
    nose = c.pocket([(0.052, 0.53), (0.045, 0.79), (0.325, 0.785), (0.285, 0.54)], 0.07, False, 'under', 'gloss', (-0.006, 0.006), n=(14, 8), round_=0.22)
    c.sink = 0.028
    for k in range(9):
        t = (k + 0.5) / 9
        c.seam([(mix(0.055, 0.28, t), 0.54), (mix(0.05, 0.312, t), 0.66), (mix(0.05, 0.318, t), 0.785)], 'front', 0.0058, 'satin', 0.012, n=4)
    c.sink = 0
    c.trim(nose, 0.0125, 'chrome', 0.006)
    lamp = [(0.425, 0.628), (0.44, 0.758), (1.52, 0.842), (1.4, 0.7)]
    eye = c.pocket(lamp, 0.055, False, 'mirror', 'mirror', (-0.014, 0.006), n=(24, 6))
    c.sink = 0.05
    c.projector(0.62, 0.69, 0.031)
    c.projector(0.86, 0.712, 0.031)
    for k in range(5):  # поворотник — столбик светлых полосок у края
        t = k / 4
        c.led([(mix(1.04, 1.05, t), mix(0.69, 0.79, t)), (mix(1.32, 1.42, t), mix(0.722, 0.816, t))], 0.0048, 'turn', 0.016, n=5)
    c.sink = 0.012
    c.quad('gloss', [(0.44, 0.742), (0.44, 0.757), (1.5, 0.84), (1.49, 0.822)], False, 0.0, (0.004, 0.006), n=(20, 1))  # «бровь»
    c.sink = 0
    c.quad('lens', lamp, False, 0.0025, (-0.014, 0.006), n=(24, 6))
    c.pocket([(-0.6, 0.282), (-0.655, 0.372), (0.655, 0.372), (0.6, 0.282)], 0.07, False, 'under', 'plastic', both=False, n=(24, 4))
    c.sink = 0.02
    for z in (0.3, 0.325, 0.35):
        c.seam([(-0.62, z), (0, z), (0.62, z)], 'front', 0.0055, 'plastic', 0.007, both=False)
    c.sink = 0
    side = [(0.72, 0.284), (0.745, 0.388), (1.3, 0.425), (1.13, 0.3)]
    c.pocket(side, 0.05, False, 'under', 'plastic', n=(14, 5))
    c.sink = 0.035
    c.projector(0.98, 0.342, 0.03, ring=False)
    c.sink = 0
    c.seam([(0.0, 0.392), (0.6, 0.396), (0.95, 0.41), (1.38, 0.455)], 'front', 0.0085, 'chrome', 0.012)
    c.lip(1.2, 0.235, 0.195, 0.012, 'plastic')
    c.quad('under', [(1.2, 0.5), (1.2, 0.505), (1.75, 0.515), (1.75, 0.51)], False, 0.001, n=(8, 1))
    c.plate(0.455)
    # корма: Г-образные фонари заходят на крышку, хромовая линия между ними, ниша номера
    tail = [(0.5, 0.835), (0.5, 0.968), (1.66, 1.005), (1.46, 0.76)]
    c.pocket(tail, 0.03, True, 'red_glass', 'gloss', n=(26, 8))
    c.sink = 0.024
    for k, z in enumerate((0.945, 0.92, 0.895)):
        c.led([(0.53, z), (1.0, z + 0.006), (1.55, z + 0.026)], 0.0062, 'taillight', 0.004, True)
    c.led([(1.0, 0.87), (1.3, 0.878), (1.52, 0.892)], 0.0062, 'taillight', 0.004, True)
    c.quad('turn', [(1.02, 0.808), (1.02, 0.852), (1.5, 0.862), (1.44, 0.79)], True, 0.004, n=(10, 3))
    c.quad('reverse_light', [(0.54, 0.846), (0.54, 0.876), (0.95, 0.876), (0.95, 0.838)], True, 0.004, n=(6, 2))
    c.sink = 0
    c.quad('lens', tail, True, 0.002, n=(26, 8))
    c.seam([(0.985, 0.8), (0.985, 0.985)], 'back', 0.003, 'under', 0.004, n=6)
    c.quad('chrome', [(-0.49, 0.925), (-0.49, 0.953), (0.49, 0.953), (0.49, 0.925)], True, 0.009, both=False, n=(16, 2))
    c.pocket([(-0.32, 0.685), (-0.345, 0.9), (0.345, 0.9), (0.32, 0.685)], 0.03, True, 'paint', 'paint', both=False, n=(14, 5))
    c.pocket([(-1.0, 0.284), (-1.08, 0.36), (1.08, 0.36), (1.0, 0.284)], 0.03, True, 'plastic', 'plastic', both=False, n=(26, 3))
    c.quad('taillight', [(0.96, 0.43), (0.96, 0.446), (1.28, 0.455), (1.28, 0.44)], True, 0.005, n=(5, 1))
    c.seam([(-1.3, 0.62), (-0.6, 0.605), (0.6, 0.605), (1.3, 0.62)], 'back', both=False)
    c.seam([(0.93, 0.62), (0.95, 0.8)], 'back')
    for s in (-1, 1):  # прямоугольные патрубки
        y = c.end(0.6, 0.3, True)[0].y
        rbox('chrome', (0.21, 0.08, 0.078), (s * 0.62, y - 0.02, 0.288), 0.022, 3)
        rbox('under', (0.18, 0.06, 0.05), (s * 0.62, y - 0.007, 0.288), 0.014, 2)
    c.seam([(-1.2, 0.86), (-0.4, 0.858), (0.6, 0.875), (1.4, 0.905), (2.1, 0.95)], 'side', 0.016, 'paint', 0.007, n=8)  # плечевая линия через ручки
    c.mirror(-0.6, 1.0, 'paint', 1.02)
    c.wipers(-0.96)
    c.fin(1.02)
    c.sink = 0.024
    c.plate(0.775, True)
    c.sink = 0
    return c, dict(front=0.2, rear=1.16, z=0.44, roof=1.43, leather='leather_tan')


def altai():
    """«Алтай» — рамный внедорожник во всю полосу, по фото игрока."""
    c = Car(
        top=[(-2.69, 1.1), (-2.665, 1.165), (-2.55, 1.215), (-2.0, 1.275), (-1.5, 1.315), (-1.4, 1.33), (-1.32, 1.35), (-0.95, 1.59), (-0.6, 1.785), (-0.35, 1.86), (0.0, 1.9), (0.8, 1.922), (1.7, 1.91), (2.2, 1.88), (2.36, 1.85), (2.44, 1.74), (2.53, 1.42), (2.58, 1.28), (2.66, 1.14), (2.69, 1.0)],
        rail=[(-2.69, 0.88, 1.07), (-2.5, 0.925, 1.175), (-1.6, 0.94, 1.285), (-1.25, 0.935, 1.33), (-0.9, 0.86, 1.56), (-0.55, 0.795, 1.74), (-0.2, 0.765, 1.815), (0.7, 0.76, 1.845), (1.8, 0.76, 1.83), (2.2, 0.765, 1.79), (2.35, 0.78, 1.72), (2.47, 0.805, 1.45), (2.54, 0.825, 1.29), (2.69, 0.81, 0.98)],
        belt=[(-2.69, 0.95, 1.0), (-2.4, 0.98, 1.1), (-1.5, 0.99, 1.225), (-0.4, 0.99, 1.27), (0.9, 0.99, 1.28), (2.0, 0.985, 1.28), (2.5, 0.965, 1.27), (2.69, 0.94, 0.97)],
        wide=[(-2.69, 0.985), (-1.72, 1.03), (-0.3, 1.02), (0.6, 1.02), (1.35, 1.03), (2.69, 0.985)],
        crease=[(-2.69, 0.93), (-1.7, 1.03), (0, 1.07), (2.69, 1.09)],
        wheels=(-1.72, 1.35), arch=0.472, floor=0.34, hub=0.43,
        nose=[(0.34, -0.05), (0.48, 0.02), (0.62, 0.02), (0.78, 0.012), (1.0, 0.0), (1.15, -0.05)],
        tail=[(0.34, -0.02), (0.5, 0.02), (0.62, 0.02), (0.68, -0.05), (0.9, -0.08), (1.2, -0.05), (1.85, -0.01)], ends=(0.42, 3.6, 0.26, 4.8), sill=0.045, scoop=0.007, flare=0.02)
    c.screen(-1.28, -0.58, 0.85, 0.735, -0.04, -0.015)
    c.screen(1.38, 1.74, 0.73, 0.68, 0, 0, 'back', 0.025)
    c.windows([(-1.02, -0.62), (0.03, 0.05), (0.78, 0.77), (1.28, 1.08)], drop=0.045, trim='chrome')
    c.windows([(1.66, 1.42), (2.36, 2.2)], drop=0.045, trim='gloss')
    lo, hi = curve(c.belt_z, 1.4) + 0.012, curve(c.rail_z, 1.2) - 0.02
    c.quad('gloss', [(1.3, lo), (1.08, hi), (1.42, hi), (1.68, lo)], 'side', 0.004, n=(6, 10))
    c.quad('chrome', [(1.34, lo), (1.125, hi), (1.29, hi), (1.53, lo)], 'side', 0.011, n=(5, 10))  # светлый клинок задней стойки
    for pts in ([(-1.12, 0.52), (-1.13, 0.85), (-1.1, 1.24)], [(0.02, 0.45), (0.03, 0.85), (0.04, 1.27)], [(0.8, 0.72), (0.88, 0.92), (1.06, 1.08), (1.12, 1.27)]):
        c.seam(pts)
    c.seam([(-1.12, 0.49), (0.02, 0.48), (0.78, 0.5)])
    c.seam([(0.84, -2.36), (0.9, -1.95), (0.91, -1.36)], 'top')
    c.seam([(0.5, -2.45), (0.56, -2.0), (0.68, -1.36)], 'top', 0.018, 'paint', 0.007)
    c.quad('gloss', [(0.6, -2.2), (0.56, -2.18), (0.68, -1.62), (0.71, -1.64)], 'top', 0.006, n=(2, 8))  # прорези на капоте
    c.handle(-0.13, 1.13, 'chrome')
    c.handle(0.86, 1.14, 'chrome')
    c.quad('gloss', [(-1.16, 0.344), (-1.16, 0.45), (0.8, 0.45), (0.8, 0.344)], 'side', 0.012, n=(24, 3))
    c.quad('chrome', [(-1.05, 0.47), (-1.05, 0.488), (0.72, 0.488), (0.72, 0.47)], 'side', 0.012, n=(24, 1))
    for wy in c.wheels:  # широкие накладки арок
        c.seam([(wy + math.cos(a) * 0.497, 0.43 + math.sin(a) * 0.497) for a in (math.radians(-6 + i * 19.2) for i in range(11))], 'side', 0.028, 'gloss', 0.02, n=4)
    for s in (-1, 1):
        rbox('gloss', (0.2, 1.86, 0.05), (s * 1.03, -0.18, 0.36), 0.02, 3)
        rbox('satin', (0.12, 1.74, 0.008), (s * 1.055, -0.18, 0.388), 0.003)
        rail = [c.above(0.69, y)[0] for y in (-0.3, 0.3, 1.0, 1.8, 2.15)]
        tube('gloss', [Vector((s * v.x, v.y, v.z + (0.01 if i in (0, 4) else 0.034))) for i, v in enumerate(rail)], 0.016, 8, 5)
    c.quad('gloss', [(-0.46, -0.32), (-0.46, 0.85), (0.46, 0.85), (0.46, -0.32)], 'top', 0.004, both=False, n=(12, 14))  # люк
    # нос: огромный глубокий щит решётки, под капотом узкие фары, по углам бампера вертикальные огни
    shield = c.pocket([(-0.47, 0.63), (-0.66, 1.1), (0.66, 1.1), (0.47, 0.63)], 0.075, False, 'under', 'gloss', (0, 0.008), both=False, n=(30, 12), round_=0.06)
    c.sink = 0.03
    c.mesh_grille(-1, 1, 0.65, 1.085, 0.062, 'rim_dark', 0.0042, wide=lambda z: 0.475 + 0.185 * (z - 0.63) / 0.47)
    c.sink = 0.012
    for z in (0.74, 0.86, 0.98):
        w = 0.47 + 0.185 * (z - 0.63) / 0.47
        c.seam([(-w, z), (0, z), (w, z)], 'front', 0.008, 'gloss', 0.004, both=False, n=8)
    c.sink = 0
    c.trim(shield, 0.017, 'gloss', 0.008, both=False)
    lamp = [(0.755, 1.0), (0.735, 1.092), (1.66, 1.112), (1.6, 1.028)]
    c.pocket(lamp, 0.045, False, 'gloss', 'gloss', n=(24, 5))
    c.sink = 0.036
    for q in (0.84, 0.98, 1.12, 1.26):
        c.projector(q, mix(1.043, 1.058, (q - 0.84) / 0.42), 0.017, ring=False)
    c.led([(1.34, 1.052), (1.6, 1.068)], 0.011, 'turn', 0.008)
    c.sink = 0.01
    c.led([(0.755, 1.084), (1.2, 1.092), (1.62, 1.102)], 0.0065, 'headlight', 0.0, n=8)
    c.sink = 0
    c.quad('lens', lamp, False, 0.0025, n=(24, 5))
    blade = [(1.0, 0.5), (1.14, 0.965), (1.32, 0.965), (1.16, 0.5)]
    c.pocket(blade, 0.04, False, 'gloss', 'gloss', n=(10, 12))
    c.sink = 0.026
    c.led([(1.08, 0.53), (1.15, 0.72), (1.235, 0.945)], 0.0125, 'headlight', 0.006, n=6)
    c.led([(1.12, 0.53), (1.19, 0.72), (1.28, 0.945)], 0.006, 'turn', 0.006, n=6)
    c.sink = 0
    c.pocket([(-0.84, 0.425), (-0.88, 0.555), (0.88, 0.555), (0.84, 0.425)], 0.06, False, 'under', 'plastic', both=False, n=(28, 4))
    c.sink = 0.02
    for z in (0.445, 0.475, 0.505, 0.535):
        c.seam([(-0.85, z), (0, z), (0.85, z)], 'front', 0.006, 'gloss', 0.007, both=False)
    c.sink = 0
    c.lip(1.42, 0.42, 0.335, 0.03)
    c.plate(0.57, tilt=0)
    # корма: фонари от бампера до крыши
    lamp = [(1.12, 0.8), (1.13, 1.262), (1.5, 1.262), (1.5, 0.8)]
    c.pocket(lamp, 0.03, True, 'red_glass', 'gloss', n=(12, 12))
    c.sink = 0.024
    c.led([(1.19, 0.83), (1.195, 1.05), (1.2, 1.245)], 0.012, 'taillight', 0.006, True, n=6)
    c.led([(1.28, 1.09), (1.28, 1.245)], 0.009, 'taillight', 0.006, True)
    c.led([(1.36, 1.09), (1.36, 1.245)], 0.009, 'taillight', 0.006, True)
    c.quad('turn', [(1.27, 0.93), (1.27, 1.07), (1.44, 1.07), (1.44, 0.93)], True, 0.004, n=(4, 5))
    c.quad('reverse_light', [(1.27, 0.83), (1.27, 0.91), (1.44, 0.91), (1.44, 0.83)], True, 0.004, n=(4, 3))
    c.sink = 0
    c.quad('lens', lamp, True, 0.002, n=(12, 12))
    for s in (-1, 1):
        for r, m, d in ((0.024, 'gloss', -0.006), (0.014, 'taillight', 0.013)):
            tube(m, [c.hit((s * x, 5, z), (0, -1, 0))[0] + Vector((0, d, 0)) for x, z in ((0.87, 1.29), (0.835, 1.45), (0.795, 1.62), (0.77, 1.74))], r, 7, 4)
    c.quad('chrome', [(-0.62, 1.16), (-0.62, 1.185), (0.62, 1.185), (0.62, 1.16)], True, 0.008, both=False, n=(16, 1))
    c.pocket([(-0.33, 0.865), (-0.36, 1.075), (0.36, 1.075), (0.33, 0.865)], 0.032, True, 'paint', 'paint', both=False, n=(14, 5))
    c.seam([(0.93, 0.76), (0.98, 0.98), (0.98, 1.28)], 'back')
    c.seam([(-0.93, 0.76), (0, 0.755), (0.93, 0.76)], 'back', both=False)
    c.quad('gloss', [(-1.05, 0.36), (-1.1, 0.48), (1.1, 0.48), (1.05, 0.36)], True, 0.006, both=False, n=(24, 3))
    c.lip(1.2, 0.42, 0.35, 0.03, back=True)
    c.quad('taillight', [(0.8, 0.6), (0.8, 0.63), (1.15, 0.63), (1.15, 0.6)], True, 0.008, n=(5, 1))
    for s in (-1, 1):
        for x in (0.66, 0.78):
            y = c.end(x, 0.42, True)[0].y
            rbox('satin', (0.1, 0.05, 0.075), (s * x, y + 0.01, 0.42), 0.02, 3)
            rbox('under', (0.076, 0.05, 0.05), (s * x, y + 0.016, 0.42), 0.012, 2)
    p = c.above(0, 2.3)[0]
    rbox('gloss', (1.3, 0.3, 0.026), (0, 2.42, p.z + 0.002), 0.012, 3, rot=(0.06, 0, 0))
    rbox('taillight', (0.5, 0.012, 0.014), (0, 2.572, p.z + 0.008), 0.004)
    tube('plastic', [(-0.05, 2.54, 1.4), (0.2, 2.54, 1.41), (0.5, 2.52, 1.44)], (0.012, 0.007), 6, 2)
    c.sink = 0.026
    c.plate(0.955, True)
    c.sink = 0
    c.mirror(-0.86, 1.33, 'gloss', 1.3)
    c.wipers(-1.33)
    c.fin(1.9)
    return c, dict(front=-0.1, rear=0.94, z=0.8, roof=1.84, leather='leather')


def dauyl():
    """«Дауыл» — заряженное купе с антикрылом и красной линией по низу, по фото игрока."""
    c = Car(
        top=[(-2.345, 0.68), (-2.31, 0.73), (-2.15, 0.785), (-1.6, 0.885), (-1.0, 0.96), (-0.76, 0.985), (-0.7, 1.0), (-0.3, 1.19), (0.02, 1.32), (0.25, 1.362), (0.5, 1.372), (0.8, 1.35), (1.15, 1.27), (1.55, 1.14), (1.78, 1.07), (1.86, 1.055), (2.1, 1.05), (2.28, 1.035), (2.33, 1.0), (2.345, 0.94)],
        rail=[(-2.345, 0.66, 0.665), (-2.1, 0.76, 0.775), (-1.5, 0.81, 0.905), (-0.8, 0.81, 0.97), (-0.58, 0.79, 1.0), (-0.2, 0.69, 1.165), (0.12, 0.615, 1.275), (0.4, 0.595, 1.31), (0.75, 0.6, 1.3), (1.0, 0.625, 1.25), (1.4, 0.7, 1.11), (1.75, 0.765, 1.02), (2.1, 0.775, 1.01), (2.345, 0.71, 0.925)],
        belt=[(-2.345, 0.86, 0.635), (-2.1, 0.9, 0.735), (-1.45, 0.925, 0.86), (-0.7, 0.91, 0.915), (0.3, 0.9, 0.94), (1.0, 0.93, 0.965), (1.5, 0.95, 0.985), (2.1, 0.915, 0.985), (2.345, 0.85, 0.9)],
        wide=[(-2.345, 0.925), (-1.41, 0.955), (-0.5, 0.928), (0.4, 0.925), (1.37, 0.972), (2.1, 0.95), (2.345, 0.905)],
        crease=[(-2.345, 0.6), (-1.4, 0.76), (0, 0.79), (1.4, 0.85), (2.345, 0.86)],
        wheels=(-1.41, 1.37), arch=0.392, floor=0.15, hub=0.36,
        nose=[(0.15, -0.0), (0.28, 0.015), (0.42, 0.012), (0.58, 0.004), (0.72, -0.03), (0.9, -0.1)],
        tail=[(0.15, -0.1), (0.32, 0.0), (0.5, 0.02), (0.62, 0.005), (0.85, 0.0), (1.05, 0.012)], ends=(0.42, 3.6, 0.36, 3.8), sill=0.05, scoop=0.024, flare=0.026)
    c.screen(-0.66, 0.08, 0.745, 0.565, -0.045, -0.02)
    c.screen(1.72, 0.92, 0.64, 0.52, 0.03, 0.03)
    c.windows([(-0.5, -0.1), (0.6, 0.55), (1.12, 0.95)], trim='gloss')
    c.seam([(-0.67, 0.25), (-0.68, 0.55), (-0.62, 0.9)])
    c.seam([(0.44, 0.25), (0.5, 0.5), (0.6, 0.75), (0.61, 0.95)])
    c.seam([(-0.67, 0.25), (0.05, 0.24), (0.44, 0.25)])
    c.handle(0.44, 0.845, 'satin', 0.07)
    c.seam([(0.7, -2.08), (0.775, -1.6), (0.79, -0.86)], 'top')
    c.seam([(-0.66, -2.17), (0, -2.24), (0.66, -2.17)], 'top', both=False)
    c.seam([(0.3, -2.08), (0.4, -1.5), (0.54, -0.86)], 'top', 0.014, 'paint', 0.006)
    c.quad('under', [(0.44, -1.18), (0.45, -1.02), (0.62, -1.0), (0.6, -1.14)], 'top', 0.004, n=(5, 4))  # воздухозаборники на капоте
    c.quad('gloss', [(-1.02, 0.152), (-1.02, 0.24), (0.97, 0.24), (0.97, 0.152)], 'side', 0.014, n=(26, 2))
    c.quad('red_line', [(-1.02, 0.152), (-1.02, 0.163), (0.97, 0.163), (0.97, 0.152)], 'side', 0.02, n=(26, 1))
    for s in (-1, 1):
        rbox('gloss', (0.12, 1.94, 0.02), (s * 0.945, -0.02, 0.158), 0.006, 2)
        rbox('red_line', (0.012, 1.94, 0.014), (s * 1.005, -0.02, 0.158), 0.004)
    # косая прорезь за передней аркой с клинком наверху и складка по низу двери
    c.quad('under', [(-0.76, 0.38), (-0.98, 0.765), (-0.89, 0.765), (-0.7, 0.4)], 'side', 0.003, n=(4, 10))
    c.seam([(-0.89, 0.765), (-0.79, 0.57), (-0.7, 0.4), (-0.55, 0.365), (0.1, 0.355), (0.92, 0.35)], 'side', 0.009, 'paint', 0.01)
    c.quad('satin', [(-1.0, 0.765), (-1.0, 0.8), (-0.72, 0.81), (-0.78, 0.785)], 'side', 0.014, n=(8, 2))
    # нос: высокий тёмный проём с карбоновой перемычкой и красными вставками
    c.pocket([(-0.58, 0.265), (-0.53, 0.65), (0.53, 0.65), (0.58, 0.265)], 0.06, False, 'under', 'plastic', bow=(0, 0.008), both=False, n=(20, 6))
    c.quad('gloss', [(-0.56, 0.435), (-0.54, 0.572), (0.54, 0.572), (0.56, 0.435)], False, 0.014, both=False, n=(18, 4))
    c.seam([(-0.53, 0.61), (0, 0.617), (0.53, 0.61)], 'front', 0.007, 'satin', 0.01, both=False)
    c.sink = 0.025
    c.mesh_grille(-1, 1, 0.285, 0.43, 0.05, 'gloss', 0.0032, wide=lambda z: 0.56)
    c.sink = 0
    c.quad('red_line', [(0.49, 0.28), (0.42, 0.425), (0.555, 0.425), (0.565, 0.28)], False, 0.012, n=(3, 4))
    c.pocket([(0.75, 0.448), (0.76, 0.486), (1.18, 0.504), (1.15, 0.463)], 0.03, False, 'gloss', 'gloss', n=(12, 4))
    c.quad('headlight', [(0.8, 0.462), (0.8, 0.473), (1.11, 0.488), (1.1, 0.476)], False, 0.01, n=(8, 1))
    for k in range(3):  # прорези на углу бампера
        c.quad('under', [(1.4 + k * 0.09, 0.32), (1.4 + k * 0.09, 0.53), (1.44 + k * 0.09, 0.53), (1.44 + k * 0.09, 0.32)], False, 0.003, n=(2, 5))
    c.pocket([(0.61, 0.568), (0.63, 0.66), (1.69, 0.83), (1.51, 0.71)], 0.05, False, 'mirror', 'mirror', bow=(-0.012, 0.02), n=(20, 5))
    c.sink = 0.044
    c.projector(0.8, 0.627, 0.031, ring=False)
    c.projector(0.98, 0.655, 0.0292, ring=False)
    c.seam([(0.65, 0.588), (0.95, 0.606), (1.25, 0.65), (1.5, 0.735)], 'front', 0.006, 'headlight', 0.008, n=6)
    c.quad('turn', [(1.06, 0.664), (1.06, 0.692), (1.52, 0.772), (1.47, 0.732)], False, 0.007, n=(10, 2))
    c.sink = 0
    c.quad('lens', [(0.61, 0.568), (0.63, 0.66), (1.69, 0.83), (1.51, 0.71)], False, 0.0025, (-0.012, 0.02), n=(20, 5))
    c.quad('gloss', [(-1.36, 0.175), (-1.36, 0.255), (1.36, 0.255), (1.36, 0.175)], False, 0.006, both=False, n=(38, 2))
    c.lip(1.45, 0.24, 0.165, 0.035, line='red_line')
    c.plate(0.5)
    # корма: четыре круглых фонаря прямо на кузове, чёрный диффузор с красной кромкой, овальные трубы
    ring_lamp(c, 0.64, 0.79, 0.068)
    ring_lamp(c, 0.92, 0.8, 0.082)
    c.quad('turn', [(0.6, 0.672), (0.6, 0.698), (1.24, 0.71), (1.22, 0.682)], True, 0.007, n=(12, 1))
    c.pocket([(-0.32, 0.6), (-0.34, 0.76), (0.34, 0.76), (0.32, 0.6)], 0.026, True, 'paint', 'paint', both=False, n=(12, 4))
    c.seam([(-0.5, 0.9), (0, 0.905), (0.5, 0.9)], 'back', both=False)
    c.seam([(0.5, 0.905), (0.5, 0.7), (0.46, 0.57)], 'back')
    c.seam([(-0.46, 0.57), (0, 0.565), (0.46, 0.57)], 'back', both=False)
    c.seam([(1.42, 0.58), (1.3, 0.62), (1.28, 0.8), (1.3, 0.96)], 'back')
    c.quad('gloss', [(-0.48, 0.2), (-0.46, 0.43), (0.46, 0.43), (0.48, 0.2)], True, 0.004, both=False, n=(14, 6))
    c.quad('gloss', [(0.48, 0.22), (0.46, 0.43), (1.5, 0.53), (1.52, 0.22)], True, 0.004, n=(20, 6))
    c.seam([(0, 0.44), (0.44, 0.44), (0.56, 0.36), (0.62, 0.235), (1.5, 0.235)], 'back', 0.008, 'red_line', 0.01)
    c.quad('reverse_light', [(0.1, 0.375), (0.1, 0.405), (0.26, 0.405), (0.26, 0.375)], True, 0.008, n=(3, 1))
    for z in (0.26, 0.3, 0.34):
        c.seam([(-0.42, z), (0, z), (0.42, z)], 'back', 0.004, 'plastic', 0.012, both=False)
    c.lip(1.35, 0.24, 0.17, 0.04, back=True, line='red_line')
    for s in (-1, 1):
        y = c.end(0.8, 0.345, True)[0].y
        rbox('chrome', (0.25, 0.12, 0.125), (s * 0.76, y - 0.02, 0.345), 0.055, 5)
        rbox('under', (0.215, 0.1, 0.09), (s * 0.76, y - 0.004, 0.345), 0.042, 5)
    for s in (-1, 1):  # стойки и крыло
        rbox('gloss', (0.022, 0.19, 0.27), (s * 0.44, 2.1, 1.15), 0.006, 2, rot=(-0.16, 0, 0))
        rbox('gloss', (0.018, 0.36, 0.17), (s * 0.86, 2.18, 1.3), 0.02, 3, rot=(0.06, 0, 0))
    bm = bmesh.new()
    rows = []
    for i in range(13):
        x = mix(-0.86, 0.86, i / 12)
        lift = 0.016 * (1 - (x / 0.86) ** 2)
        rows.append([bm.verts.new((x, 2.02 + u * 0.31, 1.275 + lift + 0.05 * u * u + h)) for u, h in ((0, 0), (0.12, 0.018), (0.4, 0.024), (0.75, 0.018), (1, 0.004), (1, -0.002), (0.6, -0.006), (0.15, -0.012))])
    for a, b in zip(rows, rows[1:]):
        for i in range(8):
            bm.faces.new((a[i], a[(i + 1) % 8], b[(i + 1) % 8], b[i]))
    obj_from(bm, 'gloss')
    c.sink = 0.02
    c.plate(0.68, True)
    c.sink = 0
    c.mirror(-0.42, 0.965, 'gloss', 0.95)
    c.wipers(-0.7)
    return c, dict(front=0.24, rear=0.98, z=0.34, roof=1.33, leather='leather_red', back=True)


# салоны прежних машин
def round_lamp(c, q, z, r):
    """Круглая фара старой школы: хромовый ободок, отражатель и выпуклое стекло."""
    p, n = c.end(q, z)
    for s in (-1, 1):
        at = (p.x * s, p.y - 0.004, p.z)
        rot = (math.radians(90), 0, 0)
        lathe('chrome', [(r * 1.0, -0.03), (r * 1.16, -0.02), (r * 1.16, 0.014), (r * 1.08, 0.024), (r * 0.98, 0.016), (r * 0.96, 0.0)], at, 30, rot=rot)
        lathe('headlight', [(r * 0.97, 0.008), (r * 0.8, 0.02), (r * 0.45, 0.028), (0.0, 0.03)], at, 30, rot=rot)


def frame(c, q0, z0, q1, z1, w, material='chrome', off=0.012, back=False, both=False):
    """Прямоугольная рамка с чёткими углами."""
    for a, b, d, e in ((q0 - w, z0 - w, q1 + w, z0), (q0 - w, z1, q1 + w, z1 + w), (q0 - w, z0, q0, z1), (q1, z0, q1 + w, z1)):
        c.quad(material, [(a, b), (a, e), (d, e), (d, b)], back, off, both=both, n=(max(2, int((d - a) / 0.05)), 2))


def plate_box(y, z, back=False):
    k = 1 if back else -1
    rbox('plastic', (0.545, 0.014, 0.135), (0, y + k * 0.006, z), 0.006, 2)
    bm = bmesh.new()
    uv = bm.loops.layers.uv.new('UVMap')
    turn = Matrix.Rotation(0, 4, 'X')
    vs = [bm.verts.new(turn @ Vector((x, k * 0.009, h)) + Vector((0, y + k * 0.006, z))) for x, h in ((-0.26, -0.056), (0.26, -0.056), (0.26, 0.056), (-0.26, 0.056))]
    face = bm.faces.new(vs if not back else vs[::-1])
    for loop, v in zip(face.loops, (vs if not back else vs[::-1])):
        i = vs.index(v)
        u = (0, 1, 1, 0)[i]
        loop[uv].uv = (1 - u if back else u, (0, 0, 1, 1)[i])
    me = bpy.data.meshes.new('m')
    bm.to_mesh(me)
    bm.free()
    me.materials.append(MATS['plate_r' if back else 'plate_f'])
    o = bpy.data.objects.new('o', me)
    bpy.context.collection.objects.link(o)
    PARTS.append(o)


def beam(material, half, y, end, r, z0, z1, depth=0.16, bow=0.02, edge=0.022):
    """Цельный бампер: лента вокруг носа (y < 0) или кормы, с круглыми углами и заходом на борт до end."""
    k = 1 if y > 0 else -1
    pts = [(-half, end), (-half, y - k * r)]
    pts += [(-half + r - r * math.cos(a), y - k * r + k * r * math.sin(a)) for a in (math.radians(i * 9) for i in range(1, 11))]
    flat = [(mix(-half + r, half - r, i / 16), y) for i in range(1, 16)]
    pts = pts + flat + [(-x, v) for x, v in pts[::-1]]
    pts = [(x, v - k * bow * (x / half) ** 2) for x, v in pts]
    bm = bmesh.new()
    rings = []
    for i, (x, v) in enumerate(pts):
        a, b = pts[max(0, i - 1)], pts[min(len(pts) - 1, i + 1)]
        t = Vector((b[0] - a[0], b[1] - a[1], 0)).normalized()
        n = Vector((-t.y, t.x, 0))
        if n.dot(Vector((0 - x, 0 - v, 0))) < 0:
            n = -n
        rings.append([bm.verts.new((x + n.x * o, v + n.y * o, z)) for o, z in ((depth, z0), (edge, z0), (edge * 0.3, z0 + edge * 0.3), (0, z0 + edge), (0, z1 - edge), (edge * 0.3, z1 - edge * 0.3), (edge, z1), (depth, z1))])
    for a, b in zip(rings, rings[1:]):
        for j in range(7):
            bm.faces.new((a[j], b[j], b[j + 1], a[j + 1]))
    bm.faces.new(rings[0])
    bm.faces.new(rings[-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    obj_from(bm, material)


def qaisar():
    """«Қайсар» — квадратный рамный внедорожник: отвесные борта, круглые фары, наружные петли, запаска на двери."""
    c = Car(
        top=[(-2.22, 1.13), (-2.21, 1.175), (-2.1, 1.2), (-1.5, 1.222), (-0.95, 1.235), (-0.9, 1.25), (-0.74, 1.54), (-0.585, 1.82), (-0.5, 1.905), (-0.25, 1.94), (0.6, 1.962), (1.8, 1.958), (2.08, 1.945), (2.13, 1.9), (2.16, 1.5), (2.185, 1.2), (2.2, 1.1)],
        rail=[(-2.22, 0.8, 1.115), (-2.05, 0.815, 1.19), (-1.1, 0.82, 1.222), (-0.88, 0.82, 1.25), (-0.71, 0.795, 1.53), (-0.54, 0.77, 1.82), (-0.25, 0.76, 1.885), (0.6, 0.757, 1.905), (1.9, 0.757, 1.9), (2.07, 0.765, 1.87), (2.14, 0.785, 1.55), (2.18, 0.8, 1.22), (2.2, 0.8, 1.08)],
        belt=[(-2.22, 0.868, 1.08), (-2.0, 0.872, 1.165), (-1.0, 0.875, 1.19), (0.5, 0.875, 1.195), (2.05, 0.872, 1.2), (2.2, 0.865, 1.05)],
        wide=[(-2.22, 0.88), (-1.0, 0.885), (1.0, 0.885), (2.2, 0.88)],
        crease=[(-2.22, 1.03), (0, 1.09), (2.2, 1.04)],
        wheels=(-1.47, 1.42), arch=0.46, floor=0.46, hub=0.422,
        nose=[(0.43, -0.02), (0.52, 0.0), (1.12, 0.0), (1.2, -0.012)],
        tail=[(0.43, -0.02), (0.52, 0.0), (1.9, 0.0)], ends=(0.085, 5.0, 0.085, 5.0), sill=0.025, scoop=0.0, flare=0.0)
    c.screen(-0.89, -0.545, 0.755, 0.7, -0.012, -0.008)
    c.screen(1.32, 1.79, 0.6, 0.58, 0, 0, 'back', 0.022)
    c.windows([(-0.74, -0.57), (0.17, 0.17), (0.98, 0.98)], drop=0.06, frame='plastic')
    c.windows([(1.18, 1.18), (1.98, 1.96)], drop=0.06, frame='plastic')  # заднее боковое — отдельным окном за широкой стойкой
    for pts in ([(-0.78, 0.56), (-0.79, 0.85), (-0.76, 1.19)], [(0.2, 0.5), (0.2, 0.85), (0.2, 1.2)], [(0.93, 0.66), (0.98, 0.85), (1.05, 1.02), (1.06, 1.2), (1.06, 1.85)]):
        c.seam(pts, width=0.005)
    c.seam([(-0.78, 0.52), (0.2, 0.5), (0.9, 0.52)], width=0.005)
    # капот между выступающими крыльями
    c.seam([(0.6, -2.22), (0.62, -1.6), (0.64, -0.92)], 'top', 0.006)
    c.seam([(0.7, -2.14), (0.71, -1.6), (0.73, -1.0)], 'top', 0.06, 'paint', 0.026, n=14)
    c.seam([(0.28, -2.1), (0.29, -1.6), (0.3, -1.0)], 'top', 0.012, 'paint', 0.006)
    for s, turn in ((-1, 'indicator_r'), (1, 'indicator_l')):
        p, _ = c.above(0.72, -1.98)
        rbox('plastic', (0.115, 0.25, 0.06), (s * 0.71, -1.98, p.z + 0.012), 0.012, 3)
        rbox(turn, (0.082, 0.2, 0.046), (s * 0.71, -1.985, p.z + 0.052), 0.018, 4)
    for wy in c.wheels:  # широкие накладки арок
        c.seam([(wy + math.cos(a) * 0.5, 0.422 + math.sin(a) * 0.5) for a in (math.radians(4 + i * 17.2) for i in range(11))], 'side', 0.034, 'paint', 0.045, n=4)
        c.seam([(wy + math.cos(a) * 0.472, 0.422 + math.sin(a) * 0.472) for a in (math.radians(2 + i * 17.6) for i in range(11))], 'side', 0.012, 'plastic', 0.046, n=4)
    for a, b in ((-2.17, -1.99), (-0.95, -0.8), (-0.765, 0.185), (0.215, 0.9), (1.95, 2.15)):  # молдинг во всю длину
        c.quad('plastic', [(a, 0.815), (a, 0.885), (b, 0.885), (b, 0.815)], 'side', 0.017, n=(10, 2))
        c.quad('satin', [(a + 0.01, 0.842), (a + 0.01, 0.858), (b - 0.01, 0.858), (b - 0.01, 0.842)], 'side', 0.021, n=(10, 1))
    c.handle(0.08, 1.07, 'paint', 0.075)
    c.handle(0.88, 1.07, 'paint', 0.075)
    for y in (-0.8, 0.215):
        for z in (0.72, 1.12):
            p, _ = c.side(y, z)
            for s in (-1, 1):
                tube('paint', [(s * (p.x + 0.012), y - 0.01, z - 0.035), (s * (p.x + 0.012), y - 0.01, z + 0.035)], 0.013, 8, 1)
    for s in (-1, 1):
        rbox('plastic', (0.16, 1.62, 0.05), (s * 0.95, -0.02, 0.41), 0.02, 3)
        rbox('satin', (0.1, 1.5, 0.008), (s * 0.965, -0.02, 0.438), 0.003)
        for k in (0, 1):  # выхлоп сбоку перед задним колесом
            tube('chrome', [(s * 0.8, 0.58 + k * 0.1, 0.37), (s * 0.97, 0.6 + k * 0.1, 0.365), (s * 1.0, 0.61 + k * 0.1, 0.36)], 0.032, 10, 2)
        gutter = [c.above(0.745, y)[0] for y in (-0.36, 0.2, 0.9, 1.5, 2.06)]
        tube('paint', [Vector((s * (v.x + 0.012), v.y, v.z + 0.004)) for v in gutter], 0.013, 6, 5)
    # нос: прямая решётка с тремя планками между большими круглыми фарами
    c.pocket([(-0.485, 0.865), (-0.485, 1.115), (0.485, 1.115), (0.485, 0.865)], 0.06, False, 'under', 'plastic', both=False, n=(16, 6))
    frame(c, -0.485, 0.865, 0.485, 1.115, 0.02, 'gloss', 0.022)
    for z in (0.915, 0.99, 1.065):
        rbox('chrome', (0.95, 0.03, 0.034), (0, c.end(0, z)[0].y - 0.022, z), 0.008, 2)
    for x in (-0.36, -0.24, 0.24, 0.36):
        rbox('gloss', (0.012, 0.02, 0.24), (x, c.end(0, 0.99)[0].y - 0.012, 0.99), 0.003)
    round_lamp(c, 0.685, 0.99, 0.106)
    p, _ = c.end(0.685, 0.99)
    for s in (-1, 1):
        ring = [(p.x * s + math.cos(a) * 0.094, p.y - 0.032, p.z + math.sin(a) * 0.094) for a in (i / 24 * 2 * math.pi for i in range(25))]
        tube('headlight', ring, 0.007, 6, 1)
    y = c.end(0, 0.99)[0].y - 0.04
    lathe('gloss', [(0.0, 0.02), (0.085, 0.018), (0.09, 0.0)], (0, y + 0.01, 0.99), 30, rot=(math.radians(90), 0, 0))
    ring = [(math.cos(a) * 0.082, y - 0.012, 0.99 + math.sin(a) * 0.082) for a in (i / 28 * 2 * math.pi for i in range(29))]
    tube('chrome', ring, 0.006, 6, 1)
    # бамперы цельные, с заходом на крылья; спереди три воздухозаборника и полоски света
    beam('paint', 0.955, -2.36, -1.99, 0.1, 0.5, 0.8)
    beam('plastic', 0.93, -2.33, -1.99, 0.1, 0.43, 0.52)
    beam('paint', 0.955, 2.33, 1.93, 0.09, 0.52, 0.76)
    beam('plastic', 0.93, 2.3, 1.93, 0.09, 0.44, 0.54)
    rbox('under', (0.86, 0.03, 0.17), (0, -2.356, 0.655), 0.012, 2)
    for z in (0.6, 0.635, 0.67, 0.705):
        rbox('gloss', (0.84, 0.012, 0.01), (0, -2.372, z), 0.002)
    for s in (-1, 1):
        rbox('under', (0.3, 0.03, 0.17), (s * 0.665, -2.344, 0.655), 0.012, 2, rot=(0, 0, s * 0.028))
        for z in (0.62, 0.66, 0.7):
            rbox('gloss', (0.28, 0.012, 0.009), (s * 0.665, -2.361, z), 0.002, rot=(0, 0, s * 0.028))
        rbox('headlight', (0.26, 0.012, 0.016), (s * 0.665, -2.366, 0.732), 0.004, rot=(0, 0, s * 0.028))
        rbox('taillight', (0.17, 0.012, 0.04), (s * 0.72, 2.322, 0.64), 0.006, rot=(0, 0, -s * 0.028))
    rbox('satin', (0.9, 0.05, 0.05), (0, -2.33, 0.468), 0.015, 3)
    rbox('satin', (0.7, 0.05, 0.05), (0, 2.3, 0.478), 0.015, 3)
    plate_box(-2.374, 0.655)
    # корма: распашная дверь, запаска в кожухе, фонари на бампере
    c.quad('gloss', [(0.6, 0.78), (0.6, 0.94), (0.86, 0.94), (0.86, 0.78)], True, 0.01, n=(7, 5))
    c.quad('taillight', [(0.615, 0.865), (0.615, 0.93), (0.845, 0.93), (0.845, 0.865)], True, 0.016, n=(6, 2))
    c.quad('turn', [(0.735, 0.79), (0.735, 0.855), (0.845, 0.855), (0.845, 0.79)], True, 0.016, n=(3, 2))
    c.quad('reverse_light', [(0.615, 0.79), (0.615, 0.855), (0.72, 0.855), (0.72, 0.79)], True, 0.016, n=(3, 2))
    c.seam([(0.77, 0.76), (0.78, 1.2), (0.74, 1.82)], 'back', 0.005)
    c.seam([(-0.77, 0.76), (0.77, 0.76)], 'back', 0.005, both=False)
    y = c.end(0, 1.05, True)[0].y
    spare = (0.0, y, 1.12)
    lathe('paint', [(0.0, 0.225), (0.12, 0.225), (0.29, 0.22), (0.335, 0.2), (0.35, 0.16), (0.35, 0.02), (0.33, 0.0)], spare, 44, rot=(math.radians(-90), 0, 0))
    lathe('chrome', [(0.352, 0.12), (0.359, 0.125), (0.359, 0.165), (0.352, 0.17)], spare, 44, rot=(math.radians(-90), 0, 0))
    rbox('taillight', (0.3, 0.014, 0.02), (0, c.end(0, 1.84, True)[0].y + 0.004, 1.85), 0.005)
    plate_box(2.336, 0.645, True)
    c.mirror(-0.7, 1.23, 'paint', 1.18)
    c.wipers(-0.92)
    c.fin(1.85)
    return c


def jorga():
    """«Жорға» — городской кроссовер: чёрный обвес, рубленые крылья, рейлинги."""
    c = Car(
        top=[(-2.27, 0.91), (-2.24, 0.965), (-2.1, 1.015), (-1.6, 1.07), (-1.05, 1.115), (-0.98, 1.13), (-0.6, 1.36), (-0.22, 1.565), (0.02, 1.635), (0.45, 1.67), (1.2, 1.66), (1.78, 1.62), (1.98, 1.585), (2.06, 1.5), (2.17, 1.24), (2.25, 1.12), (2.33, 0.93)],
        rail=[(-2.27, 0.72, 0.895), (-2.05, 0.785, 0.995), (-1.3, 0.81, 1.08), (-0.98, 0.805, 1.125), (-0.83, 0.795, 1.18), (-0.45, 0.735, 1.4), (-0.05, 0.68, 1.565), (0.4, 0.66, 1.605), (1.2, 0.66, 1.595), (1.75, 0.67, 1.55), (1.97, 0.685, 1.48), (2.08, 0.71, 1.29), (2.2, 0.74, 1.12), (2.33, 0.72, 0.91)],
        belt=[(-2.27, 0.85, 0.86), (-2.0, 0.88, 0.955), (-1.2, 0.892, 1.03), (-0.4, 0.892, 1.05), (0.6, 0.892, 1.065), (1.1, 0.892, 1.085), (1.5, 0.89, 1.14), (1.9, 0.88, 1.17), (2.33, 0.84, 0.89)],
        wide=[(-2.27, 0.895), (-1.345, 0.926), (-0.4, 0.905), (0.5, 0.905), (1.345, 0.928), (2.33, 0.89)],
        crease=[(-2.27, 0.8), (-1.3, 0.92), (0, 0.9), (1.4, 0.98), (2.33, 0.97)],
        wheels=(-1.345, 1.345), arch=0.405, floor=0.3, hub=0.37,
        nose=[(0.3, -0.07), (0.42, 0.0), (0.62, 0.012), (0.8, 0.014), (0.9, -0.01), (1.05, -0.06)],
        tail=[(0.3, -0.08), (0.45, 0.01), (0.65, 0.02), (0.85, 0.0), (1.05, -0.02), (1.6, -0.02)], ends=(0.34, 3.5, 0.32, 3.7), sill=0.05, scoop=0.024, flare=0.02)
    c.screen(-0.95, -0.17, 0.75, 0.615, -0.05, -0.02)
    c.screen(1.25, 1.51, 0.62, 0.57, 0, 0, 'back', 0.022)
    c.windows([(-0.78, -0.4), (0.16, 0.2), (1.04, 0.98), (1.78, 1.56)], drop=0.036, trim='gloss')
    for pts in ([(-0.86, 0.44), (-0.89, 0.72), (-0.85, 1.03)], [(0.13, 0.42), (0.15, 0.75), (0.17, 1.07)], [(0.9, 0.66), (0.99, 0.82), (1.07, 0.97), (1.05, 1.1)]):
        c.seam(pts)
    c.seam([(-0.86, 0.41), (0.15, 0.4), (0.87, 0.42)])
    c.seam([(0.72, -2.0), (0.77, -1.6), (0.785, -1.12)], 'top')
    c.seam([(-0.66, -2.14), (0, -2.24), (0.66, -2.14)], 'top', both=False)
    c.seam([(0.36, -2.1), (0.46, -1.65), (0.58, -1.14)], 'top', 0.016, 'paint', 0.006)
    c.handle(-0.04, 0.94)
    c.handle(0.8, 0.965)
    c.seam([(-0.8, 0.6), (0.0, 0.58), (0.82, 0.66)], 'side', 0.014, 'paint', 0.007, n=12)
    for wy in c.wheels:  # гранёные чёрные арки
        arch = [(-0.455, 0.33), (-0.44, 0.6), (-0.27, 0.8), (0.27, 0.8), (0.44, 0.6), (0.455, 0.33)]
        c.seam([(wy + y, z) for y, z in arch], 'side', 0.03, 'plastic', 0.012, n=9)
        c.seam([(wy + math.cos(a) * 0.43, 0.37 + math.sin(a) * 0.435) for a in (math.radians(-4 + i * 18.8) for i in range(11))], 'side', 0.062, 'plastic', 0.011, n=4)
    c.quad('plastic', [(-0.9, 0.302), (-0.9, 0.44), (0.86, 0.44), (0.86, 0.302)], 'side', 0.012, n=(24, 3))
    for s in (-1, 1):
        rail = [c.above(0.6, y)[0] for y in (-0.05, 0.3, 0.8, 1.3, 1.7)]
        tube('satin', [Vector((s * v.x, v.y, v.z + (0.01 if i in (0, 4) else 0.045))) for i, v in enumerate(rail)], 0.015, 8, 5)
    # нос: верхняя решётка сужается книзу, нижняя расширяется — «песочные часы»; фары острые, с уголком света
    c.pocket([(-0.4, 0.765), (-0.49, 0.895), (0.49, 0.895), (0.4, 0.765)], 0.06, False, 'under', 'plastic', both=False, n=(22, 5))
    c.sink = 0.02
    for k in range(-7, 8):  # соты
        x = k * 0.058
        c.seam([(x - 0.03, 0.772), (x + 0.03, 0.888)], 'front', 0.005, 'gloss', 0.011, both=False, n=2)
        c.seam([(x + 0.03, 0.772), (x - 0.03, 0.888)], 'front', 0.005, 'gloss', 0.0115, both=False, n=2)
    c.sink = 0
    c.quad('gloss', [(-0.49, 0.893), (-0.5, 0.915), (0.5, 0.915), (0.49, 0.893)], False, 0.012, both=False, n=(22, 1))
    c.quad('satin', [(-0.44, 0.728), (-0.41, 0.762), (0.41, 0.762), (0.44, 0.728)], False, 0.02, both=False, n=(20, 2))
    c.pocket([(0.43, 0.8), (0.49, 0.922), (1.42, 0.958), (1.19, 0.822)], 0.05, False, 'mirror', 'mirror', n=(20, 5))
    c.sink = 0.044
    c.projector(0.68, 0.862, 0.0267, ring=False)
    c.projector(0.81, 0.868, 0.0267, ring=False)
    c.projector(0.94, 0.874, 0.0241, ring=False)
    c.quad('headlight', [(0.5, 0.822), (0.5, 0.833), (1.16, 0.853), (1.15, 0.842)], False, 0.013, n=(16, 1))
    c.quad('headlight', [(1.14, 0.842), (1.3, 0.928), (1.325, 0.93), (1.165, 0.842)], False, 0.013, n=(5, 4))
    c.quad('turn', [(0.54, 0.898), (0.54, 0.908), (1.26, 0.934), (1.25, 0.923)], False, 0.012, n=(16, 1))
    c.sink = 0
    c.quad('lens', [(0.43, 0.8), (0.49, 0.922), (1.42, 0.958), (1.19, 0.822)], False, 0.0025, n=(20, 5))
    c.pocket([(-0.68, 0.43), (-0.5, 0.71), (0.5, 0.71), (0.68, 0.43)], 0.06, False, 'under', 'plastic', both=False, n=(22, 6))
    c.sink = 0.02
    for k in range(6):
        z = 0.46 + k * 0.045
        w = mix(0.66, 0.51, k / 5.4)
        c.seam([(-w, z), (0, z), (w, z)], 'front', 0.008, 'gloss', 0.012, both=False, n=8)
    c.sink = 0
    c.quad('plastic', [(0.8, 0.44), (0.66, 0.7), (0.72, 0.7), (1.2, 0.47)], False, 0.012, n=(8, 7))
    c.pocket([(0.84, 0.475), (0.79, 0.56), (0.98, 0.56), (1.1, 0.49)], 0.06, False, 'under', 'plastic', n=(7, 4))
    c.bulb(0.91, 0.52, 0.03, 0.01)
    c.quad('plastic', [(-1.42, 0.325), (-1.4, 0.425), (1.4, 0.425), (1.42, 0.325)], False, 0.008, both=False, n=(44, 3))
    c.quad('satin', [(-0.5, 0.335), (-0.6, 0.41), (0.6, 0.41), (0.5, 0.335)], False, 0.024, both=False, n=(22, 2))
    c.badge(0.833, r=0.056)
    c.plate(0.565, tilt=0)
    # корма
    c.pocket([(0.4, 0.94), (0.4, 1.06), (1.5, 1.09), (1.42, 0.9)], 0.03, True, 'red_glass', 'gloss', n=(24, 6))
    c.sink = 0.024
    c.quad('taillight', [(0.42, 1.025), (0.42, 1.047), (1.46, 1.077), (1.45, 1.05)], True, 0.004, n=(32, 1))
    c.quad('taillight', [(0.92, 0.925), (0.92, 1.01), (0.95, 1.011), (0.95, 0.923)], True, 0.004, n=(1, 3))
    c.quad('taillight', [(0.98, 0.985), (0.98, 1.015), (1.44, 1.035), (1.43, 1.0)], True, 0.004, n=(12, 1))
    c.quad('turn', [(0.98, 0.935), (0.98, 0.97), (1.42, 0.984), (1.4, 0.922)], True, 0.004, n=(18, 3))
    c.quad('reverse_light', [(0.52, 0.965), (0.52, 0.995), (0.84, 0.997), (0.84, 0.962)], True, 0.004, n=(12, 2))
    c.sink = 0
    c.quad('lens', [(0.4, 0.94), (0.4, 1.06), (1.5, 1.09), (1.42, 0.9)], True, 0.002, n=(24, 6))
    c.quad('gloss', [(-0.41, 0.985), (-0.41, 1.02), (0.41, 1.02), (0.41, 0.985)], True, 0.01, both=False, n=(16, 2))
    c.pocket([(-0.32, 0.77), (-0.34, 0.92), (0.34, 0.92), (0.32, 0.77)], 0.026, True, 'paint', 'paint', both=False, n=(12, 4))
    c.quad('plastic', [(-1.4, 0.34), (-1.42, 0.58), (1.42, 0.58), (1.4, 0.34)], True, 0.01, both=False, n=(38, 5))
    c.quad('satin', [(-0.5, 0.33), (-0.56, 0.42), (0.56, 0.42), (0.5, 0.33)], True, 0.022, both=False, n=(16, 2))
    c.quad('taillight', [(0.9, 0.5), (0.9, 0.522), (1.24, 0.535), (1.24, 0.512)], True, 0.017, n=(6, 1))
    c.seam([(-1.2, 0.68), (-0.6, 0.665), (0.6, 0.665), (1.2, 0.68)], 'back', both=False)
    c.pipes((0.66,), 0.4, 0.04)
    p = c.above(0, 1.86)[0]
    rbox('paint', (1.1, 0.17, 0.026), (0, 1.95, p.z - 0.022), 0.012, 3, rot=(-0.12, 0, 0))
    rbox('taillight', (0.3, 0.012, 0.014), (0, 2.037, p.z - 0.034), 0.004)
    tube('plastic', [(-0.02, 2.17, 1.25), (0.22, 2.18, 1.255), (0.48, 2.155, 1.28)], (0.011, 0.006), 6, 2)
    c.badge(1.125, True, 0.045)
    c.sink = 0.02
    c.plate(0.845, True)
    c.sink = 0
    c.mirror(-0.72, 1.11, 'paint', 1.08)
    c.wipers(-1.03)
    c.fin(1.5)
    return c


def naizagai():
    """«Найзағай» — электромобиль: гладкий нос без решётки, узкие фары, фонари скобой, стеклянная крыша."""
    c = Car(
        top=[(-2.3, 0.6), (-2.275, 0.655), (-2.12, 0.735), (-1.8, 0.825), (-1.4, 0.905), (-1.1, 0.955), (-1.03, 0.972), (-0.6, 1.175), (-0.18, 1.35), (0.08, 1.415), (0.35, 1.441), (0.7, 1.425), (1.1, 1.352), (1.5, 1.24), (1.85, 1.135), (2.02, 1.095), (2.28, 1.088), (2.39, 1.065), (2.42, 0.97)],
        rail=[(-2.3, 0.56, 0.59), (-2.05, 0.725, 0.725), (-1.5, 0.775, 0.875), (-1.04, 0.78, 0.96), (-0.85, 0.765, 1.035), (-0.42, 0.69, 1.215), (-0.02, 0.625, 1.335), (0.38, 0.6, 1.383), (0.8, 0.6, 1.36), (1.2, 0.625, 1.275), (1.6, 0.67, 1.16), (1.98, 0.705, 1.075), (2.42, 0.65, 0.955)],
        belt=[(-2.3, 0.8, 0.575), (-2.05, 0.86, 0.695), (-1.4, 0.88, 0.835), (-0.7, 0.88, 0.9), (0.3, 0.875, 0.93), (1.1, 0.885, 0.958), (1.7, 0.885, 0.985), (2.1, 0.86, 0.99), (2.42, 0.8, 0.915)],
        wide=[(-2.3, 0.86), (-1.44, 0.925), (-0.5, 0.908), (0.5, 0.908), (1.44, 0.93), (2.42, 0.865)],
        crease=[(-2.3, 0.53), (-1.4, 0.68), (0, 0.72), (1.4, 0.8), (2.42, 0.85)],
        wheels=(-1.4375, 1.4375), arch=0.378, floor=0.165, hub=0.352,
        nose=[(0.165, -0.06), (0.26, 0.0), (0.42, 0.012), (0.54, 0.004), (0.64, -0.035), (0.9, -0.09)],
        tail=[(0.165, -0.1), (0.32, 0.0), (0.55, 0.012), (0.78, -0.01), (0.98, -0.015), (1.08, 0.012)], ends=(0.6, 2.6, 0.46, 3.0), sill=0.05, scoop=0.012, flare=0.016)
    c.screen(-0.99, -0.13, 0.7, 0.56, -0.06, -0.02)
    c.screen(1.9, 1.06, 0.6, 0.545, 0.03, 0.02)
    c.windows([(-0.78, -0.3), (0.2, 0.24), (1.04, 0.94), (1.6, 1.28)], trim='gloss')
    c.quad('gloss', [(-0.53, -0.03), (-0.53, 0.42), (0.53, 0.42), (0.53, -0.03)], 'top', 0.003, both=False, n=(18, 8))  # стеклянная крыша
    c.quad('gloss', [(-0.53, 0.45), (-0.53, 0.92), (0.53, 0.92), (0.53, 0.45)], 'top', 0.003, both=False, n=(18, 8))
    for pts in ([(-0.86, 0.28), (-0.9, 0.56), (-0.86, 0.89)], [(0.15, 0.26), (0.17, 0.6), (0.19, 0.945)], [(0.99, 0.45), (1.08, 0.64), (1.18, 0.82), (1.17, 0.975)]):
        c.seam(pts)
    c.seam([(-0.86, 0.255), (0.17, 0.255), (0.97, 0.27)])
    for y, z in ((-0.02, 0.83), (0.84, 0.855)):  # ручки вровень с дверью
        c.quad('under', [(y - 0.105, z - 0.017), (y - 0.105, z + 0.017), (y + 0.105, z + 0.017), (y + 0.105, z - 0.017)], 'side', 0.0015, n=(8, 2))
        c.quad('satin', [(y - 0.1, z - 0.012), (y - 0.1, z + 0.012), (y + 0.1, z + 0.012), (y + 0.1, z - 0.012)], 'side', 0.004, n=(8, 2))
    c.seam([(0.6, -2.06), (0.7, -1.7), (0.745, -1.1)], 'top')
    c.seam([(-0.58, -2.08), (0, -2.2), (0.58, -2.08)], 'top', both=False)
    c.seam([(0.63, 1.98), (0.64, 2.12), (0.62, 2.26)], 'top')
    c.quad('turn', [(-1.02, 0.7), (-1.02, 0.715), (-0.93, 0.715), (-0.93, 0.7)], 'side', 0.004, n=(4, 1))
    c.quad('gloss', [(-1.03, 0.168), (-1.03, 0.228), (1.02, 0.228), (1.02, 0.168)], 'side', 0.012, n=(26, 2))
    # нос: узкие фары-лезвия, гладкий бампер, одна нижняя щель
    c.pocket([(0.585, 0.572), (0.565, 0.618), (1.52, 0.752), (1.41, 0.642)], 0.05, False, 'mirror', 'mirror', bow=(-0.012, 0.004), n=(20, 5))
    c.sink = 0.044
    c.projector(0.86, 0.622, 0.0181, ring=False)
    c.projector(0.98, 0.638, 0.0189, ring=False)
    c.projector(1.1, 0.656, 0.0189, ring=False)
    c.quad('headlight', [(0.61, 0.6), (0.6, 0.609), (1.45, 0.73), (1.44, 0.718)], False, 0.012, (0.002, 0.002), n=(22, 1))
    c.quad('turn', [(0.68, 0.585), (0.68, 0.592), (1.36, 0.656), (1.35, 0.648)], False, 0.012, (-0.01, -0.01), n=(16, 1))
    c.sink = 0
    c.quad('lens', [(0.585, 0.572), (0.565, 0.618), (1.52, 0.752), (1.41, 0.642)], False, 0.0025, (-0.012, 0.004), n=(20, 5))
    c.pocket([(-0.78, 0.2), (-0.86, 0.285), (0.86, 0.285), (0.78, 0.2)], 0.06, False, 'under', 'plastic', both=False, n=(22, 4))
    c.sink = 0.02
    for z in (0.225, 0.245, 0.265):
        c.seam([(-0.76, z), (0, z), (0.76, z)], 'front', 0.004, 'gloss', 0.01, both=False, n=10)
    c.sink = 0
    c.quad('gloss', [(-1.2, 0.172), (-1.22, 0.198), (1.22, 0.198), (1.2, 0.172)], False, 0.016, both=False, n=(34, 2))
    c.seam([(1.02, 0.3), (1.08, 0.36), (1.1, 0.46)], 'front', 0.018, 'under', 0.004, n=5)
    c.badge(0.655, r=0.036)
    c.plate(0.42)
    # корма: фонари скобой, крышка с острой кромкой, тёмный низ
    c.pocket([(0.6, 0.8), (0.56, 0.945), (1.5, 0.965), (1.36, 0.8)], 0.03, True, 'red_glass', 'gloss', n=(24, 6))
    c.sink = 0.024
    c.quad('taillight', [(0.59, 0.915), (0.585, 0.937), (1.48, 0.957), (1.46, 0.93)], True, 0.004, n=(26, 1))
    c.quad('taillight', [(1.32, 0.81), (1.38, 0.925), (1.46, 0.93), (1.36, 0.81)], True, 0.004, n=(4, 6))
    c.quad('taillight', [(0.63, 0.81), (0.627, 0.832), (1.33, 0.832), (1.32, 0.81)], True, 0.004, n=(20, 1))
    c.quad('turn', [(0.8, 0.848), (0.8, 0.87), (1.33, 0.872), (1.32, 0.848)], True, 0.004, n=(16, 1))
    c.quad('reverse_light', [(0.65, 0.848), (0.65, 0.87), (0.77, 0.87), (0.77, 0.848)], True, 0.004, n=(4, 1))
    c.quad('taillight', [(0.65, 0.882), (0.65, 0.898), (1.36, 0.912), (1.35, 0.884)], True, 0.004, n=(20, 1))
    c.sink = 0
    c.quad('lens', [(0.6, 0.8), (0.56, 0.945), (1.5, 0.965), (1.36, 0.8)], True, 0.002, n=(24, 6))
    c.seam([(0.88, 0.79), (0.9, 0.97)], 'back', 0.005, n=5)
    c.pocket([(-0.3, 0.655), (-0.34, 0.8), (0.34, 0.8), (0.3, 0.655)], 0.026, True, 'paint', 'paint', both=False, n=(12, 4))
    c.quad('plastic', [(-0.92, 0.19), (-1.1, 0.345), (1.1, 0.345), (0.92, 0.19)], True, 0.005, both=False, n=(32, 5))
    c.quad('under', [(-0.5, 0.2), (-0.56, 0.29), (0.56, 0.29), (0.5, 0.2)], True, 0.011, both=False, n=(16, 3))
    c.quad('taillight', [(1.06, 0.385), (1.06, 0.4), (1.3, 0.41), (1.3, 0.395)], True, 0.006, n=(5, 1))
    c.seam([(-1.3, 0.6), (-0.6, 0.585), (0.6, 0.585), (1.3, 0.6)], 'back', both=False)
    c.badge(0.9, True, 0.036)
    c.sink = 0.02
    c.plate(0.725, True)
    c.sink = 0
    c.mirror(-0.66, 0.955, 'gloss', 0.95)
    c.wipers(-1.04)
    return c


def tarlan():
    """«Тарлан» — советская классика: хром, четыре круглые фары, тонкие стойки."""
    c = Car(
        top=[(-2.08, 0.8), (-2.065, 0.84), (-1.9, 0.868), (-1.3, 0.905), (-0.88, 0.925), (-0.83, 0.94), (-0.55, 1.15), (-0.31, 1.33), (-0.19, 1.39), (0.1, 1.425), (0.5, 1.43), (0.85, 1.4), (0.98, 1.345), (1.28, 1.045), (1.35, 0.985), (1.5, 0.972), (1.95, 0.95), (2.05, 0.925), (2.08, 0.87)],
        rail=[(-2.08, 0.68, 0.79), (-1.9, 0.7, 0.86), (-1.0, 0.715, 0.915), (-0.77, 0.705, 0.945), (-0.45, 0.65, 1.18), (-0.23, 0.607, 1.32), (0.1, 0.59, 1.375), (0.6, 0.59, 1.375), (0.9, 0.6, 1.32), (1.15, 0.645, 1.12), (1.33, 0.685, 0.975), (1.6, 0.7, 0.96), (2.08, 0.68, 0.86)],
        belt=[(-2.08, 0.758, 0.765), (-1.8, 0.77, 0.835), (-0.9, 0.78, 0.875), (0.0, 0.78, 0.885), (1.2, 0.78, 0.9), (1.9, 0.77, 0.895), (2.08, 0.752, 0.84)],
        wide=[(-2.08, 0.795), (-1.0, 0.806), (1.0, 0.806), (2.08, 0.79)],
        crease=[(-2.08, 0.71), (0, 0.76), (2.08, 0.78)],
        wheels=(-1.36, 1.064), arch=0.335, floor=0.2, hub=0.3,
        nose=[(0.2, -0.08), (0.34, 0.0), (0.8, 0.0), (0.9, -0.02)],
        tail=[(0.2, -0.09), (0.34, 0.0), (0.9, -0.01)], ends=(0.2, 4.6, 0.2, 4.6), sill=0.04, scoop=0.004, flare=0.006)
    c.screen(-0.8, -0.26, 0.65, 0.555, -0.03, -0.012)
    c.screen(1.25, 0.93, 0.6, 0.54, 0.02, 0.015)
    c.windows([(-0.66, -0.36), (0.16, 0.17), (0.82, 0.78), (1.08, 0.92)], frame='plastic', trim='chrome')
    for pts in ([(-0.72, 0.3), (-0.74, 0.6), (-0.72, 0.86)], [(0.15, 0.28), (0.155, 0.6), (0.16, 0.885)], [(0.7, 0.4), (0.8, 0.62), (0.92, 0.8), (0.9, 0.895)]):
        c.seam(pts, width=0.0045)
    c.seam([(-0.72, 0.28), (0.15, 0.275), (0.68, 0.285)], width=0.0045)
    c.seam([(0.64, -1.95), (0.68, -1.5), (0.69, -0.95)], 'top', 0.0045)
    c.seam([(0.65, 1.42), (0.66, 1.75), (0.64, 2.02)], 'top', 0.0045)
    c.seam([(0.2, -1.95), (0.22, -1.5), (0.26, -0.95)], 'top', 0.014, 'paint', 0.006)
    c.handle(0.02, 0.8, 'chrome', 0.07)
    c.handle(0.66, 0.81, 'chrome', 0.07)
    for a, b in ((-1.99, -1.72), (-1.0, -0.745), (-0.715, 0.14), (0.17, 0.74), (1.42, 2.0)):  # молдинг с хромом
        c.quad('plastic', [(a, 0.6), (a, 0.63), (b, 0.63), (b, 0.6)], 'side', 0.009, n=(12, 1))
        c.quad('chrome', [(a, 0.608), (a, 0.622), (b, 0.622), (b, 0.608)], 'side', 0.013, n=(12, 1))
    c.quad('chrome', [(-1.0, 0.212), (-1.0, 0.245), (0.7, 0.245), (0.7, 0.212)], 'side', 0.006, n=(22, 1))
    for wy in c.wheels:
        c.seam([(wy + math.cos(a) * 0.343, 0.3 + math.sin(a) * 0.343) for a in (math.radians(0 + i * 18) for i in range(11))], 'side', 0.008, 'chrome', 0.007, n=4)
    for s in (-1, 1):  # водосток
        gutter = [c.above(0.583, y)[0] for y in (-0.2, 0.1, 0.5, 0.86)]
        tube('chrome', [Vector((s * (v.x + 0.012), v.y, v.z - 0.004)) for v in gutter], 0.008, 6, 4)
    # нос: чёрная решётка, сдвоенные круглые фары в хромовых «очках»
    c.quad('gloss', [(-0.72, 0.56), (-0.72, 0.77), (0.72, 0.77), (0.72, 0.56)], False, 0.003, both=False, n=(28, 5))
    frame(c, -0.285, 0.575, 0.285, 0.755, 0.01, 'chrome', 0.016)
    for k in range(8):
        z = 0.588 + k * 0.022
        c.quad('plastic', [(-0.28, z), (-0.28, z + 0.009), (0.28, z + 0.009), (0.28, z)], False, 0.016, both=False, n=(10, 1))
    for k in range(-6, 7):
        c.quad('plastic', [(k * 0.043 - 0.003, 0.578), (k * 0.043 - 0.003, 0.752), (k * 0.043 + 0.003, 0.752), (k * 0.043 + 0.003, 0.578)], False, 0.014, both=False, n=(1, 4))
    for z, top in ((0.665, 0.0),):
        pod = [(0.395 + math.cos(a) * 0.088, z + math.sin(a) * 0.088) for a in (math.radians(90 + i * 15) for i in range(13))]
        pod += [(0.592 + math.cos(a) * 0.088, z + math.sin(a) * 0.088) for a in (math.radians(-90 + i * 15) for i in range(13))]
        c.seam(pod + pod[:1], 'front', 0.012, 'chrome', 0.022, n=2)
    round_lamp(c, 0.395, 0.665, 0.07)
    round_lamp(c, 0.592, 0.665, 0.07)
    c.quad('turn', [(0.33, 0.352), (0.33, 0.408), (0.56, 0.408), (0.56, 0.352)], False, 0.024, n=(6, 2))
    c.quad('gloss', [(0.32, 0.344), (0.32, 0.416), (0.57, 0.416), (0.57, 0.344)], False, 0.014, n=(6, 2))
    c.quad('turn', [(-1.86, 0.66), (-1.86, 0.69), (-1.78, 0.69), (-1.78, 0.66)], 'side', 0.012, n=(3, 1))
    c.badge(0.665, r=0.05)
    # чёрные решётки вентиляции на задних стойках
    c.quad('plastic', [(1.13, 0.985), (1.03, 1.15), (1.085, 1.16), (1.215, 0.985)], 'side', 0.008, n=(5, 7))
    for k in range(5):
        v = 0.12 + k * 0.19
        a, b, z = mix(1.137, 1.043, v), mix(1.2, 1.083, v), mix(0.985, 1.153, v)
        c.quad('satin', [(a, z), (a, z + 0.007), (b, z + 0.007), (b, z)], 'side', 0.013, n=(3, 1))
    for back in (False, True):  # хромированные бамперы с клыками и резиной
        c.quad('chrome', [(-1.02, 0.435), (-1.02, 0.525), (1.02, 0.525), (1.02, 0.435)], back, 0.062, both=False, n=(44, 5))
        c.quad('plastic', [(-1.0, 0.47), (-1.0, 0.493), (1.0, 0.493), (1.0, 0.47)], back, 0.07, both=False, n=(44, 1))
        y = c.end(0.36, 0.48, back)[0].y + (0.066 if back else -0.066)
        for s in (-1, 1):
            rbox('chrome', (0.05, 0.05, 0.15), (s * 0.42, y, 0.485), 0.018, 3)
    c.plate(0.345, tilt=0)
    # корма: прямоугольные фонари из трёх секций в хромовой рамке, номер между ними
    c.quad('gloss', [(0.36, 0.628), (0.36, 0.808), (0.742, 0.808), (0.742, 0.628)], True, 0.008, n=(12, 6))
    frame(c, 0.36, 0.628, 0.742, 0.808, 0.009, 'chrome', 0.02, True, True)
    c.quad('reverse_light', [(0.368, 0.636), (0.368, 0.71), (0.488, 0.71), (0.488, 0.636)], True, 0.018, n=(5, 3))
    c.quad('taillight', [(0.368, 0.718), (0.368, 0.8), (0.488, 0.8), (0.488, 0.718)], True, 0.018, n=(5, 3))
    c.quad('taillight', [(0.496, 0.636), (0.496, 0.8), (0.612, 0.8), (0.612, 0.636)], True, 0.018, n=(5, 5))
    c.quad('turn', [(0.62, 0.636), (0.62, 0.8), (0.734, 0.8), (0.734, 0.636)], True, 0.018, n=(5, 5))
    c.quad('gloss', [(-0.33, 0.64), (-0.33, 0.81), (0.33, 0.81), (0.33, 0.64)], True, 0.002, both=False, n=(10, 4))
    c.seam([(-0.7, 0.84), (0, 0.84), (0.7, 0.84)], 'back', 0.007, 'chrome', 0.006, both=False)
    c.badge(0.885, True, 0.026)
    c.plate(0.725, True, 0)
    p, _ = c.end(0.45, 0.28, True)
    tube('satin', [(-0.45, p.y - 0.12, 0.25), (-0.45, p.y + 0.05, 0.245)], 0.02, 10, 1)
    c.mirror(-0.56, 0.885, 'chrome', 0.72)
    c.wipers(-0.83)
    tube('chrome', [(0.7, -0.98, 0.9), (0.71, -0.86, 1.62)], 0.0035, 5, 1)  # антенна на крыле
    return c


def arlan(badge=True):
    """«Арлан» — городской бизнес-седан, каких в Алматы больше всего: размеры и пропорции настоящей машины этого класса."""
    c = Car(
        top=[(-2.44, 0.7), (-2.4, 0.745), (-2.25, 0.795), (-1.9, 0.865), (-1.4, 0.94), (-1.08, 0.985), (-1.02, 1.0), (-0.6, 1.195), (-0.2, 1.36), (0.1, 1.425), (0.45, 1.445), (0.85, 1.425), (1.2, 1.35), (1.5, 1.235), (1.8, 1.115), (1.88, 1.1), (2.15, 1.105), (2.37, 1.1), (2.42, 1.07), (2.44, 1.0)],
        rail=[(-2.44, 0.64, 0.69), (-2.25, 0.735, 0.775), (-1.6, 0.785, 0.895), (-1.08, 0.79, 0.965), (-0.88, 0.785, 1.0), (-0.45, 0.705, 1.185), (-0.05, 0.635, 1.33), (0.3, 0.605, 1.385), (0.75, 0.6, 1.38), (1.1, 0.615, 1.315), (1.5, 0.67, 1.17), (1.84, 0.725, 1.075), (2.15, 0.735, 1.08), (2.44, 0.67, 0.995)],
        belt=[(-2.44, 0.83, 0.655), (-2.2, 0.865, 0.745), (-1.5, 0.885, 0.865), (-0.8, 0.88, 0.925), (0.2, 0.875, 0.95), (1.0, 0.885, 0.98), (1.5, 0.89, 0.998), (2.1, 0.86, 1.0), (2.44, 0.8, 0.955)],
        wide=[(-2.44, 0.885), (-1.48, 0.925), (-0.6, 0.915), (0.4, 0.915), (1.35, 0.93), (2.1, 0.915), (2.44, 0.875)],
        crease=[(-2.44, 0.6), (-1.5, 0.71), (0, 0.76), (1.35, 0.835), (2.44, 0.88)],
        wheels=(-1.48, 1.345), arch=0.375, floor=0.2, hub=0.35,
        nose=[(0.2, -0.07), (0.3, 0.0), (0.44, 0.014), (0.58, 0.004), (0.7, -0.03), (0.92, -0.08)],
        tail=[(0.2, -0.09), (0.34, 0.0), (0.55, 0.016), (0.74, -0.004), (0.98, -0.026), (1.1, 0.002)], ends=(0.55, 2.9, 0.44, 3.3))
    c.screen(-0.99, -0.13, 0.725, 0.57, -0.05, -0.02)
    c.screen(1.78, 1.08, 0.64, 0.545, 0.03, 0.03)
    c.windows([(-0.8, -0.32), (0.18, 0.23), (1.02, 0.94), (1.46, 1.16)], trim='chrome')
    c.seam([(-0.84, 0.3), (-0.87, 0.58), (-0.83, 0.91)])
    c.seam([(0.15, 0.26), (0.17, 0.6), (0.19, 0.95)])
    c.seam([(0.93, 0.45), (1.02, 0.64), (1.13, 0.83), (1.12, 0.985)])
    c.seam([(-0.84, 0.268), (0.18, 0.258), (0.91, 0.27)])
    c.handle(-0.05, 0.825, 'chrome')
    c.handle(0.82, 0.85, 'chrome')
    c.seam([(-0.78, 0.4), (0.1, 0.385), (0.86, 0.425)], 'side', 0.012, 'paint', 0.005, n=12)  # подштамповка внизу дверей
    c.seam([(0.68, -2.14), (0.755, -1.75), (0.765, -1.12)], 'top')
    c.seam([(-0.64, -2.24), (0, -2.36), (0.64, -2.24)], 'top', both=False)
    c.seam([(0.27, -2.2), (0.39, -1.7), (0.55, -1.12)], 'top', 0.013, 'paint', 0.004)
    c.seam([(0.7, 1.9), (0.71, 2.15), (0.67, 2.36)], 'top')
    c.quad('plastic', [(-1.04, 0.2), (-1.04, 0.255), (0.92, 0.255), (0.92, 0.2)], 'side', 0.012, n=(26, 2))
    # нос: узкая верхняя щель с крыльями вокруг значка, под ней широкая решётка из тонких планок
    c.pocket([(0.055, 0.59), (0.065, 0.642), (0.455, 0.69), (0.44, 0.645)], 0.03, False, 'under', 'gloss', n=(12, 4))
    c.seam([(0.05, 0.582), (0.26, 0.61), (0.45, 0.638)], 'front', 0.012, 'chrome', 0.01)
    c.seam([(0.06, 0.65), (0.3, 0.678), (0.455, 0.7)], 'front', 0.0065, 'chrome', 0.007)
    c.pocket([(0.465, 0.616), (0.485, 0.714), (1.51, 0.798), (1.37, 0.684)], 0.05, False, 'mirror', 'mirror', bow=(-0.01, 0.006), n=(20, 5))
    c.sink = 0.044
    c.quad('gloss', [(0.47, 0.622), (0.49, 0.708), (1.5, 0.792), (1.36, 0.69)], False, 0.002, (-0.01, 0.006), n=(22, 6))
    c.projector(0.66, 0.672, 0.031, ring=False)
    c.projector(0.82, 0.684, 0.031, ring=False)
    for k, (a, b) in enumerate(((1.0, 1.36), (1.0, 1.4), (1.02, 1.44))):  # три световые ступеньки
        z = 0.683 + k * 0.021
        c.quad('headlight', [(a, z), (a, z + 0.007), (b, z + 0.035), (b, z + 0.026)], False, 0.007, n=(8, 1))
    c.quad('turn', [(0.52, 0.638), (0.52, 0.648), (1.32, 0.694), (1.31, 0.682)], False, 0.007, n=(16, 1))
    c.sink = 0
    c.quad('lens', [(0.465, 0.616), (0.485, 0.714), (1.51, 0.798), (1.37, 0.684)], False, 0.0025, (-0.01, 0.006), n=(20, 5))
    c.pocket([(-0.74, 0.262), (-0.6, 0.535), (0.6, 0.535), (0.74, 0.262)], 0.06, False, 'under', 'plastic', bow=(0.004, 0.012), both=False, n=(22, 6))
    c.sink = 0.02
    for k in range(7):
        z, w = 0.29 + k * 0.036, mix(0.7, 0.6, k / 6)
        c.seam([(-w, z), (-w / 2, z), (0, z), (w / 2, z), (w, z)], 'front', 0.0065, 'gloss', 0.012, both=False, n=6)
    c.sink = 0
    c.seam([(0.0, 0.552), (0.4, 0.55), (0.63, 0.54), (0.7, 0.44), (0.785, 0.258)], 'front', 0.007, 'chrome', 0.008, n=8)
    c.quad('gloss', [(0.86, 0.29), (0.84, 0.47), (1.2, 0.52), (1.13, 0.315)], False, 0.002, n=(7, 4))
    c.seam([(0.845, 0.475), (0.94, 0.4), (1.13, 0.33)], 'front', 0.008, 'chrome', 0.009, n=6)
    c.bulb(1.0, 0.35, 0.03)
    c.quad('plastic', [(-1.1, 0.212), (-1.12, 0.246), (1.12, 0.246), (1.1, 0.212)], False, 0.016, both=False, n=(30, 2))
    if badge:
        c.badge(0.612, r=0.045)
    c.plate(0.41)
    # корма: фонари углом, хромовая планка между ними, номер в бампере
    c.pocket([(0.44, 0.835), (0.46, 0.965), (1.52, 1.0), (1.42, 0.79)], 0.03, True, 'red_glass', 'gloss', n=(24, 6))
    c.sink = 0.024
    c.quad('taillight', [(0.47, 0.922), (0.475, 0.952), (1.47, 0.986), (1.47, 0.95)], True, 0.004, n=(44, 1))
    c.quad('taillight', [(1.26, 0.82), (1.3, 0.938), (1.47, 0.945), (1.415, 0.812)], True, 0.004, n=(5, 4))
    c.quad('taillight', [(0.86, 0.873), (0.86, 0.905), (1.25, 0.925), (1.236, 0.882)], True, 0.004, n=(8, 2))
    c.quad('turn', [(0.86, 0.834), (0.86, 0.864), (1.232, 0.872), (1.215, 0.826)], True, 0.004, n=(8, 2))
    c.quad('taillight', [(0.485, 0.888), (0.487, 0.909), (0.755, 0.915), (0.755, 0.888)], True, 0.004, n=(5, 1))
    c.quad('reverse_light', [(0.49, 0.85), (0.49, 0.878), (0.755, 0.878), (0.755, 0.845)], True, 0.004, n=(5, 1))
    c.sink = 0
    c.quad('lens', [(0.44, 0.835), (0.46, 0.965), (1.52, 1.0), (1.42, 0.79)], True, 0.002, n=(24, 6))
    c.quad('chrome', [(-0.44, 0.88), (-0.445, 0.91), (0.445, 0.91), (0.44, 0.88)], True, 0.009, both=False, n=(16, 1))
    c.pocket([(-0.32, 0.68), (-0.34, 0.83), (0.34, 0.83), (0.32, 0.68)], 0.026, True, 'paint', 'paint', both=False, n=(12, 4))
    c.quad('plastic', [(-0.8, 0.225), (-0.9, 0.345), (0.9, 0.345), (0.8, 0.225)], True, 0.004, both=False, n=(22, 3))
    c.quad('taillight', [(0.98, 0.42), (0.98, 0.437), (1.26, 0.45), (1.26, 0.433)], True, 0.005, n=(5, 1))
    c.seam([(-1.3, 0.6), (-0.6, 0.585), (0.6, 0.585), (1.3, 0.6)], 'back', both=False)
    c.seam([(0.88, 0.6), (0.9, 0.78), (0.9, 0.99)], 'back')
    c.pipes((0.6,), 0.285, 0.042)
    c.quad('paint', [(-0.58, 2.3), (-0.56, 2.36), (0.56, 2.36), (0.58, 2.3)], 'top', 0.012, (0.02, 0.03), both=False, n=(24, 3))
    if badge:
        c.badge(0.975, True, 0.042)
    c.sink = 0.02
    c.plate(0.755, True)
    c.sink = 0
    c.mirror(-0.66, 0.985)
    c.wipers(-1.03)
    c.fin(1.02)
    return c


def letters(text, material, pick, middle, long, off=0.0035, flip=1):
    """Надпись, лежащая на кузове. pick(a, b) — точка поверхности, middle — середина, long — длина надписи, flip — куда читается."""
    line = bpy.data.curves.new('t', 'FONT')
    line.body, line.align_x, line.align_y, line.resolution_u = text, 'CENTER', 'CENTER', 2
    line.space_character = 1.06
    line.offset = 0.022  # буквы пожирнее
    o = bpy.data.objects.new('t', line)
    bpy.context.collection.objects.link(o)
    bpy.context.view_layer.update()
    me = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    bpy.data.objects.remove(o)
    k = long / (max(v.co.x for v in me.vertices) - min(v.co.x for v in me.vertices))
    bm = bmesh.new()
    bm.from_mesh(me)
    bmesh.ops.triangulate(bm, faces=bm.faces)
    for v in bm.verts:
        found = pick(middle[0] + v.co.x * k * flip, middle[1] + v.co.y * k)
        v.co = found[0] + found[1] * off if found else Vector((0, 0, 0.5))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    for f in bm.faces:  # лицом наружу
        p, n = f.calc_center_median(), f.normal
        if n.dot(Vector((p.x, p.y * 0.2, p.z - 0.6))) < 0:
            f.normal_flip()
    obj_from(bm, material)


def kuzet():
    """«Күзет» — патрульная машина: кузов «Арлана», своя раскраска, маячки и громкоговоритель. Гербов и настоящих знаков нет."""
    c = arlan()
    # синий пояс по дверям, косой спереди, и тонкая полоса во весь борт
    c.quad('livery', [(-0.98, 0.47), (-0.86, 0.735), (0.93, 0.735), (0.93, 0.47)], 'side', 0.0032, n=(34, 6))
    c.quad('livery', [(-2.12, 0.752), (-2.1, 0.785), (2.2, 0.875), (2.2, 0.835)], 'side', 0.0032, n=(64, 2))
    c.seam([(-0.99, 0.455), (0, 0.45), (0.9, 0.455)], 'side', 0.008, 'gold', 0.004, n=14)
    for s in (1, -1):
        door = lambda y, z, s=s: (lambda h: h and (Vector((h[0].x * s, h[0].y, h[0].z)), Vector((h[1].x * s, h[1].y, h[1].z))))(c.side(y, z))
        letters('ПОЛИЦИЯ', 'livery_white', door, (0.02, 0.603), 1.32, 0.0068, s)
    letters('ПОЛИЦИЯ', 'livery', c.above, (0, -1.62), 0.86, 0.01, 1)
    letters('ПОЛИЦИЯ', 'livery', lambda x, y: c.above(-x, 4.16 - y), (0, 2.08), 0.7, 0.008, 1)  # читается сзади
    # маячки: чёрное основание, красный и синий колпаки, посередине громкоговоритель
    y, z = 0.3, c.above(0, 0.3)[0].z
    for x in (-0.42, 0.42):
        rbox('plastic', (0.05, 0.2, 0.05), (x, y, z + 0.005), 0.012, 2)
    rbox('gloss', (1.16, 0.29, 0.045), (0, y, z + 0.05), 0.02, 3)
    for x, w, m in ((0.4, 0.33, 'beacon_r'), (-0.4, 0.33, 'beacon_b')):
        rbox(m, (w, 0.25, 0.075), (x, y, z + 0.105), 0.03, 4)
    rbox('plastic', (0.4, 0.22, 0.06), (0, y, z + 0.1), 0.02, 3)
    for k in range(5):
        rbox('satin', (0.3, 0.012, 0.006), (0, y - 0.113, z + 0.081 + k * 0.01), 0.002, 1)
    rbox('gloss', (1.12, 0.26, 0.012), (0, y, z + 0.145), 0.005, 2)
    # вспышки в решётке, антенна на крышке багажника
    c.quad('beacon_r', [(0.36, 0.44), (0.36, 0.468), (0.52, 0.468), (0.52, 0.44)], False, 0.022, both=False, n=(4, 1))
    c.quad('beacon_b', [(-0.52, 0.44), (-0.52, 0.468), (-0.36, 0.468), (-0.36, 0.44)], False, 0.022, both=False, n=(4, 1))
    p = c.above(0.42, 1.92)[0]
    tube('plastic', [(p.x, p.y, p.z), (p.x, p.y + 0.05, p.z + 0.3), (p.x, p.y + 0.12, p.z + 0.62)], 0.004, 6)
    return c


CABINS = {'kuzet': dict(front=0.14, rear=1.02, z=0.4, roof=1.4), 'qaisar': dict(front=-0.06, rear=0.86, z=0.8, roof=1.9), 'jorga': dict(front=0.1, rear=0.98, z=0.6, roof=1.63),
          'naizagai': dict(front=0.1, rear=1.0, z=0.38, roof=1.4, leather='leather_tan'), 'tarlan': dict(front=0.1, rear=0.8, z=0.4, roof=1.4, leather='leather_tan'),
          'arlan': dict(front=0.14, rear=1.02, z=0.4, roof=1.4, leather='leather_tan'),
          'barys': dict(front=0.2, rear=1.08, z=0.38, roof=1.36), 'sunqar': dict(front=0.12, rear=0.92, z=0.38, roof=1.34),
          'samal': dict(front=0.12, rear=0.9, z=0.44, roof=1.44, leather='leather_tan'), 'tulpar': dict(front=0.06, rear=1.0, z=0.72, roof=1.76, leather='leather_tan')}
MAKES = (kuzet, qaisar, jorga, naizagai, tarlan, arlan, barys, sunqar, samal, tulpar, sultan, altai, dauyl)
WHEELS = {'kuzet': 'wheel_steel', 'qaisar': 'wheel_block', 'jorga': 'wheel_fork', 'naizagai': 'wheel_aero', 'tarlan': 'wheel_steel', 'arlan': 'wheel_wing', 'barys': 'wheel_sport', 'sunqar': 'wheel_classic', 'samal': 'wheel_sport', 'tulpar': 'wheel_suv', 'sultan': 'wheel_blade', 'altai': 'wheel_mono', 'dauyl': 'wheel_six', 'qyran': 'wheel_qyran'}


def qyran(path):
    """«Қыран» — спорткар из открытого концепт-кара Car Concept (© DGG, Eric Chadwick, CC BY 4.0).
    Логотипы, салон и мелочь убраны, краски и огни переведены на материалы игры, сетка облегчена."""
    bpy.ops.import_scene.gltf(filepath=str(path))
    made = [o for o in bpy.context.scene.objects if o.type == 'MESH' and not o.name.startswith(('car_', 'wheel_'))]
    names = {'Paint 1': 'paint', 'Paint 2': 'gloss', 'Glass': 'car_glass', 'Headlight': 'headlight', 'Brakelight': 'taillight', 'Mirror': 'chrome',
             'Mechanical': 'under', 'Rim1': 'rim', 'Rim2': 'rim_dark', 'Brake': 'gold', 'Disc': 'disc', 'Tire': 'tyre'}
    skip = ('Interior', 'License', 'Engine', 'Axles', 'BodyWindshieldWipers')
    deps = bpy.context.evaluated_depsgraph_get()
    wheels, wheel_at = [], []
    for o in made:
        part = o.name
        up = o.parent
        in_wheel = bool(up and up.name.startswith('Wheel'))
        if (part.startswith(skip) and not part.startswith('InteriorRear')) or (in_wheel and not up.name.startswith('WheelRearL')):
            continue
        me = bpy.data.meshes.new_from_object(o.evaluated_get(deps))
        me.transform(o.matrix_world)
        mats = [next((v for k, v in names.items() if m and m.name.startswith(k)), 'plastic') for m in me.materials]
        if part.startswith('BodyTurnsignals'):
            mats = ['indicator_l']
        me.materials.clear()
        for m in mats:
            me.materials.append(MATS[m])
        if part.startswith('BodyTurnsignals'):
            me.materials.append(MATS['indicator_r'])
            for f in me.polygons:
                f.material_index = 0 if f.center.x > 0 else 1
        n = bpy.data.objects.new('o', me)
        bpy.context.collection.objects.link(n)
        faces = len(me.polygons)
        if faces > 1200:
            m = n.modifiers.new('d', 'DECIMATE')
            m.ratio = max(0.3, 1200 / faces) if in_wheel else 0.62 if faces > 5000 else 0.8
            bpy.context.view_layer.objects.active = n
            bpy.ops.object.modifier_apply(modifier='d')
        (wheels if in_wheel else PARTS).append(n)
    for o in list(bpy.context.scene.objects):
        if o not in PARTS and o not in wheels and not o.name.startswith(('car_', 'wheel_')):
            bpy.data.objects.remove(o)
    # свои приборы света и номера: ложатся на кузов теми же приёмами
    c = object.__new__(Car)
    lo, hi = bounds(PARTS)
    c.front, c.rear, c.belt_z = lo.y, hi.y, None
    bm = bmesh.new()
    for o in PARTS:
        bm.from_mesh(o.data)
    c.tree = BVHTree.FromBMesh(bm)
    c.seam([(0.5, 0.5), (0.62, 0.505), (0.74, 0.52)], 'front', 0.016, 'indicator_l', 0.007, both=False, n=4)
    c.seam([(-0.5, 0.5), (-0.62, 0.505), (-0.74, 0.52)], 'front', 0.016, 'indicator_r', 0.007, both=False, n=4)
    c.quad('reverse_light', [(0.1, 0.9), (0.1, 0.915), (0.3, 0.915), (0.3, 0.9)], True, 0.006, n=(4, 1))
    c.quad('turn', [(0.36, 0.893), (0.36, 0.917), (0.7, 0.93), (0.68, 0.903)], True, 0.006, n=(8, 1))
    c.plate(0.3)
    c.plate(0.62, True)
    lo, hi = bounds(wheels)
    centre = (lo + hi) / 2
    print('qyran wheel', centre, hi - lo)
    body = PARTS[:]
    PARTS.clear()
    PARTS.extend(wheels)
    for o in PARTS:
        o.data.transform(Matrix.Scale(0.352 * 2 / (hi.z - lo.z), 4) @ Matrix.Translation(-centre))
    finish('wheel_qyran')
    PARTS.extend(body)
    lighter(join_copy(), 'car_qyran', 6000, '--draft' not in sys.argv)
    finish('car_qyran', '--draft' not in sys.argv)


def bounds(objects):
    points = [v.co for o in objects for v in o.data.vertices]
    return Vector([min(p[i] for p in points) for i in range(3)]), Vector([max(p[i] for p in points) for i in range(3)])


def wheel(name, spokes, pair, width, r_rim=0.25, dark=False, extra=None):
    """Колесо лицом к +X: шина со скруглёнными плечами и рисунком, обод, спицы, тормозной диск. Радиус 0.352."""
    spin('tyre', [(r_rim - 0.012, -0.095), (r_rim + 0.006, -0.112), (r_rim + 0.035, -0.119), (0.322, -0.116), (0.341, -0.104), (0.3495, -0.085), (0.352, -0.05), (0.352, 0.05), (0.3495, 0.085), (0.341, 0.104), (0.322, 0.116), (r_rim + 0.035, 0.119), (r_rim + 0.006, 0.112), (r_rim - 0.012, 0.095)], 52)
    for x in (-0.055, -0.018, 0.018, 0.055):
        spin('under', [(0.3526, x - 0.004), (0.3526, x + 0.004)], 40)
    for i in range(40):  # ламели на плече
        a = i / 40 * 2 * math.pi
        rbox('under', (0.05, 0.007, 0.004), (0.083, math.cos(a) * 0.3495, math.sin(a) * 0.3495), 0.001, rot=(a + math.pi / 2, 0, 0))
    face = 'rim_dark' if dark else 'rim'
    spin(face, [(r_rim + 0.004, 0.106), (r_rim + 0.007, 0.114), (r_rim - 0.002, 0.116), (r_rim - 0.011, 0.104), (r_rim - 0.018, 0.06), (r_rim - 0.03, -0.09)], 48)
    spin('under', [(r_rim - 0.03, -0.088), (0.0, -0.088)], 24)
    spin('disc', [(0.17, -0.02), (0.176, 0.0), (0.172, 0.018), (0.07, 0.02), (0.066, 0.04), (0.0, 0.04)], 40)
    for i in range(spokes):
        for d in ((-pair, pair) if pair else (0,)):
            a = i / spokes * 2 * math.pi
            bm = bmesh.new()
            rings = []
            for k in range(7):
                t = k / 6
                r = mix(0.034, r_rim - 0.008, t)
                b = a + d * mix(0.6, 1, t)
                w = mix(width * 0.8, width, t) * (1 + 0.35 * max(0, t - 0.8) / 0.2)
                x = 0.09 + 0.016 * math.sin(math.pi * min(1, t * 1.1)) ** 2 - 0.002 * t
                along, across = Vector((0, math.cos(b), math.sin(b))), Vector((0, -math.sin(b), math.cos(b)))
                rings.append([bm.verts.new(along * r + across * (w * e) + Vector((x - h, 0, 0))) for e, h in ((-1, 0.04), (-0.86, 0.006), (-0.45, 0), (0.45, 0), (0.86, 0.006), (1, 0.04))])
            for p, q in zip(rings, rings[1:]):
                for j in range(5):
                    bm.faces.new((p[j], p[j + 1], q[j + 1], q[j]))
            obj_from(bm, face)
    if extra:
        extra(face, r_rim)
        return finish(name)
    spin(face, [(0.0, 0.106), (0.03, 0.105), (0.05, 0.097), (0.058, 0.06)], 28)
    spin('gloss', [(0.0, 0.109), (0.024, 0.108), (0.025, 0.1)], 20)
    for i in range(5):
        a = (i + 0.5) / 5 * 2 * math.pi
        spin('satin', [(0.0, 0.103), (0.006, 0.102), (0.007, 0.09)], 6, (0, math.cos(a) * 0.041, math.sin(a) * 0.041))
    finish(name)


def aero(face, r):
    """Диск электромобиля: почти глухой, с тонкими прорезями, чтобы меньше тормозил воздух."""
    spin('rim_dark', [(r - 0.012, 0.09), (r * 0.6, 0.096), (0.0, 0.098)], 48)
    for i in range(7):
        a = i / 7 * 2 * math.pi
        bm = bmesh.new()
        rings = []
        for k in range(8):
            t = k / 7
            d, b = mix(0.045, r - 0.01, t), a + 0.5 * t ** 1.4
            w = mix(0.012, 0.075, t)
            along, across = Vector((0, math.cos(b), math.sin(b))), Vector((0, -math.sin(b), math.cos(b)))
            rings.append([bm.verts.new(along * d + across * (w * e) + Vector((0.112 - h, 0, 0))) for e, h in ((-1, 0.014), (-0.9, 0.002), (0, 0), (0.9, 0.002), (1, 0.014))])
        for p, q in zip(rings, rings[1:]):
            for j in range(4):
                bm.faces.new((p[j], p[j + 1], q[j + 1], q[j]))
        obj_from(bm, face)
    spin(face, [(0.0, 0.118), (0.04, 0.117), (0.05, 0.11), (0.052, 0.09)], 28)


def steel(face, r):
    """Штампованный диск с отверстиями и хромовым колпаком."""
    spin(face, [(r - 0.012, 0.05), (r - 0.035, 0.03), (r * 0.78, 0.045), (r * 0.6, 0.075), (r * 0.45, 0.078), (r * 0.4, 0.06), (0.0, 0.058)], 48)
    spin('chrome', [(r + 0.002, 0.108), (r + 0.006, 0.117), (r - 0.006, 0.12), (r - 0.02, 0.112), (r - 0.024, 0.09)], 48)
    spin('chrome', [(0.0, 0.112), (0.05, 0.108), (0.078, 0.095), (0.09, 0.074), (0.094, 0.06)], 36)
    for i in range(12):
        a = i / 12 * 2 * math.pi
        spin('under', [(0.0, 0.0625), (0.013, 0.0625), (0.0145, 0.058)], 10, (0.0, math.cos(a) * r * 0.7, math.sin(a) * r * 0.7))


def wheel_lo(name, spokes, dark):
    face = 'rim_dark' if dark else 'rim'
    spin('tyre', [(0.238, -0.108), (0.33, -0.114), (0.35, -0.08), (0.35, 0.08), (0.33, 0.114), (0.238, 0.108)], 22)
    spin('under', [(0.0, 0.05), (0.24, 0.05)], 18)
    spin(face, [(0.244, 0.11), (0.226, 0.1), (0.222, 0.05)], 22)
    for i in range(spokes):
        a = i / spokes * 2 * math.pi
        rbox(face, (0.02, 0.05, 0.22), (0.09, -math.sin(a) * 0.12, math.cos(a) * 0.12), 0.006, rot=(a, 0, 0))
    finish(name, False)


def join_copy(c=None):
    """Склеенная копия всех деталей, пока окна ещё глухие: из неё получается машина для потока."""
    copies = []
    for o in PARTS:
        n = o.copy()
        n.data = o.data.copy()
        bpy.context.collection.objects.link(n)
        copies.append(n)
        if c and o in (c.body, *c.frames):  # краска под стёклами не нужна: после упрощения она вылезала осколками
            bm = bmesh.new()
            bm.from_mesh(n.data)
            bmesh.ops.delete(bm, geom=[f for f in bm.faces if any(all(hole(v.co, 0.012) for v in f.verts) for hole in c.holes)], context='FACES')
            bm.to_mesh(n.data)
            bm.free()
    keep = PARTS[:]
    PARTS[:] = copies
    low = finish('low', False)
    PARTS[:] = keep
    return low


def lighter(low, name, faces, ao=True):
    """Копия с меньшим числом граней — для потока машин."""
    low.data.calc_loop_triangles()
    low.name = f'{name}_lo'
    m = low.modifiers.new('d', 'DECIMATE')
    m.ratio = min(1, faces / len(low.data.loop_triangles))
    bpy.context.view_layer.objects.active = low
    bpy.ops.object.select_all(action='DESELECT')
    low.select_set(True)
    bpy.ops.object.modifier_apply(modifier='d')
    # кузов стал грубее, и решётки, стёкла и накладки местами ушли под краску: приподнимаем их на 5 мм
    raised = {i for i, m in enumerate(low.data.materials) if m.name.split('.')[0] in ('gloss', 'car_glass', 'lens', 'plastic', 'chrome', 'red_glass', 'headlight', 'taillight', 'indicator_l', 'indicator_r', 'reverse_light')}
    panes = {i for i, m in enumerate(low.data.materials) if m.name.startswith('car_glass')}
    bm = bmesh.new()
    bm.from_mesh(low.data)
    bm.normal_update()
    for v in bm.verts:
        if v.link_faces and all(f.material_index in raised for f in v.link_faces) and all(f.normal.dot(v.normal) > 0.5 for f in v.link_faces):
            v.co += v.normal * (0.009 if all(f.material_index in panes for f in v.link_faces) else 0.005)
    bm.to_mesh(low.data)
    bm.free()
    if ao:
        shade(low, 24)
    low.data.calc_loop_triangles()
    print('car', low.name, len(low.data.loop_triangles), flush=True)


def save(path, names):
    bpy.ops.object.select_all(action='DESELECT')
    for n in names:
        bpy.data.objects[n].select_set(True)
    bpy.ops.export_scene.gltf(filepath=str(path), export_format='GLB', export_yup=True, export_apply=True, export_animations=False, export_vertex_color='ACTIVE', use_selection=True)
    print('saved', path.name, path.stat().st_size, flush=True)


if __name__ == '__main__':
    only = [a for a in sys.argv[1:] if a in WHEELS]
    draft = '--draft' in sys.argv
    made = []
    for make in MAKES:
        name = make.__name__
        if only and name not in only:
            continue
        got = make()
        c, room = got if isinstance(got, tuple) else (got, CABINS[name])
        lighter(join_copy(c), f'car_{name}', 9500 if name == 'kuzet' else 6400, not draft)
        c.cabin(**room)
        finish(f'car_{name}', not draft)
        made.append(name)
    source = next((a for a in sys.argv[1:] if a.endswith('.glb') and 'Concept' in a), None)
    if source:
        qyran(source)
        made.append('qyran')
    wheel('wheel_sport', 5, 0.14, 0.017, 0.262)
    wheel('wheel_classic', 8, 0, 0.026, 0.236)
    wheel('wheel_suv', 6, 0, 0.036, 0.25)
    wheel('wheel_blade', 10, 0.115, 0.024, 0.272)
    wheel('wheel_mono', 12, 0.07, 0.011, 0.272, True)
    wheel('wheel_six', 6, 0, 0.03, 0.264, True)
    wheel('wheel_wing', 10, 0.1, 0.014, 0.266)
    wheel('wheel_block', 5, 0, 0.05, 0.25)
    wheel('wheel_fork', 5, 0.17, 0.021, 0.262, True)
    wheel('wheel_aero', 0, 0, 0, 0.268, extra=aero)
    wheel('wheel_steel', 0, 0, 0, 0.232, extra=steel)
    wheel_lo('wheel_lo', 5, False)
    out = Path(sys.argv[sys.argv.index('--out') + 1]) if '--out' in sys.argv else OUT
    out.mkdir(parents=True, exist_ok=True)
    for name in made:
        save(out / f'{name}.glb', [f'car_{name}', WHEELS[name]])
    save(out / ('flow.glb' if not only else f'flow-{only[0]}.glb'), [f'car_{n}_lo' for n in made] + ['wheel_lo'])
