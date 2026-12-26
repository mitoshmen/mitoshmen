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

OUT = Path(__file__).resolve().parent.parent / 'public' / 'models' / 'cars.glb'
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
mat('gold', (224, 176, 82), 0.25, 0.9)
mat('lens', (120, 132, 142), 0.03, 0.0, 0.0, 0.16)
mat('headlight', (236, 242, 250), 0.12, 0.1, 0.25)
mat('taillight', (150, 6, 12), 0.12, 0.0, 0.2)
mat('indicator_l', (240, 120, 14), 0.16, 0.0, 0.15)
mat('indicator_r', (240, 120, 15), 0.16, 0.0, 0.15)
mat('reverse_light', (214, 220, 226), 0.16, 0.0, 0.1)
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
        key = [(self.floor, w - self.sill), (self.floor + 0.07, w - self.sill * 0.45), (mix(self.floor, zc, 0.55), w - 0.012), (zc - 0.05, w - self.scoop)]
        out = []
        n = 9 * fine
        for i in range(n):  # низ борта
            z = mix(zb, max(zb + 0.004, zc), i / n)
            out.append((curve(key + [(zc, w)], z) + bulge * min(1, max(0, (z - 0.3) / 0.25)), z))
        n = 5 * fine
        for i in range(n):  # от ребра до плеча, чуть выпукло
            t = i / n
            z = mix(max(zb + 0.004, zc), bz, t)
            out.append((mix(w, bx, t ** 1.9) + bulge * (1 - t), z))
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
        o = obj_from(self.mesh(fine), 'paint')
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
        return self.hit(centre + way * 4, -way)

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
                    p = p + n * (-tuck if edge else off)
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
        path = [p for p in (pick(a.x, a.y) for a in kit3d.spline([(x, y, 0) for x, y in points], n)) if p]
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
        for a, b in zip(cuts, cuts[1:]):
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
            rbox(turn, (0.1 * size, 0.01, 0.012), (s * (x + 0.03), y - 0.073 * size, z + 0.05), 0.004, 1, rot=(0, 0, s * 0.35))
            tube('gloss', [(s * (p.x - 0.02), y + 0.02, z - 0.012), (s * (p.x + 0.05), y + 0.01, z + 0.012), (s * (x - 0.02), y, z + 0.03)], (0.032, 0.022), 8, 3)

    def plate(self, z, back=False, tilt=None):
        """Место под номер: рамка и сама табличка с развёрткой — надпись рисует игра."""
        p, n = self.end(0, z, back)
        s = 1 if back else -1
        angle = math.atan2(n.z, abs(n.y)) if tilt is None else tilt
        y = max((s * self.end(q, h, back)[0].y for q in (0, 0.25) for h in (z - 0.055, z, z + 0.055))) * s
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
            c = Vector((p.x * s, p.y, p.z)) + Vector((n.x * s, n.y, n.z)) * off
            lathe('satin', [(r * 1.25, 0.002), (r * 1.18, 0.012), (r * 1.0, 0.01), (r * 0.96, 0.0)], c, 24, rot=(math.radians(90), 0, 0))
            ball(material, r, c, (1, 0.42, 1), 3)

    def pipes(self, spots, z, r=0.04, y=0.02):
        for x in spots:
            p, _ = self.end(x, z, True)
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
        top=[(-2.42, 0.665), (-2.38, 0.71), (-2.2, 0.765), (-1.8, 0.84), (-1.3, 0.905), (-0.98, 0.94), (-0.93, 0.955), (-0.5, 1.17), (-0.1, 1.335), (0.15, 1.385), (0.5, 1.4), (0.85, 1.375), (1.15, 1.305), (1.72, 1.085), (1.78, 1.07), (2.1, 1.07), (2.34, 1.06), (2.4, 1.03), (2.42, 0.97)],
        rail=[(-2.42, 0.62, 0.655), (-2.2, 0.72, 0.745), (-1.6, 0.76, 0.86), (-1.0, 0.77, 0.925), (-0.8, 0.765, 0.955), (-0.4, 0.69, 1.14), (0.0, 0.615, 1.29), (0.3, 0.585, 1.335), (0.7, 0.585, 1.335), (1.05, 0.61, 1.26), (1.45, 0.67, 1.115), (1.75, 0.72, 1.045), (2.1, 0.73, 1.045), (2.42, 0.66, 0.965)],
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
    # нос: прищур фар, узкая решётка с орнаментом, воздухозаборники
    c.quad('gloss', [(0.36, 0.565), (0.38, 0.655), (1.42, 0.735), (1.3, 0.645)], False, 0.002, (0, 0.006), n=(20, 5))
    c.bulb(0.6, 0.618, 0.036)
    c.bulb(0.76, 0.632, 0.036)
    for a, b in (((0.4, 0.572), (1.25, 0.64)),):
        c.quad('headlight', [(a[0], a[1]), (a[0], a[1] + 0.013), (b[0], b[1] + 0.013), (b[0], b[1])], False, 0.006, n=(18, 1))
    c.quad('headlight', [(0.4, 0.575), (0.4, 0.642), (0.415, 0.643), (0.415, 0.575)], False, 0.006, n=(1, 4))
    c.quad('turn', [(0.92, 0.655), (0.93, 0.688), (1.33, 0.715), (1.3, 0.678)], False, 0.006, n=(8, 2))
    c.quad('lens', [(0.355, 0.56), (0.375, 0.66), (1.43, 0.74), (1.31, 0.64)], False, 0.018, n=(20, 5))
    c.quad('gloss', [(-0.34, 0.535), (-0.36, 0.63), (0.36, 0.63), (0.34, 0.535)], False, 0.002, (-0.012, 0.004), both=False, n=(16, 4))
    for k in range(9):
        x = -0.28 + k * 0.07
        c.seam([(x - 0.03, 0.55), (x, 0.612), (x + 0.03, 0.55)], 'front', 0.003, 'chrome', 0.007, both=False, n=2)
    c.seam([(-0.36, 0.638), (0, 0.643), (0.36, 0.638)], 'front', 0.006, 'chrome', 0.007, both=False)
    c.quad('gloss', [(-0.52, 0.27), (-0.6, 0.42), (0.6, 0.42), (0.52, 0.27)], False, 0.002, both=False, n=(18, 4))
    for z in (0.305, 0.34, 0.375):
        c.seam([(-0.53, z), (0, z), (0.53, z)], 'front', 0.004, 'plastic', 0.007, both=False)
    c.quad('gloss', [(0.72, 0.27), (0.76, 0.43), (1.16, 0.47), (1.02, 0.29)], False, 0.002, n=(8, 4))
    c.seam([(0.74, 0.42), (0.9, 0.4), (1.08, 0.45)], 'front', 0.006, 'satin', 0.006)
    c.quad('plastic', [(-1.1, 0.215), (-1.12, 0.25), (1.12, 0.25), (1.1, 0.215)], False, 0.016, both=False, n=(30, 2))
    c.badge(0.59, r=0.04)
    c.plate(0.47)
    # корма: сплошная полоса света
    c.quad('gloss', [(-0.02, 0.79), (-0.02, 0.865), (1.5, 0.905), (1.38, 0.79)], True, 0.002, n=(24, 4))
    c.quad('taillight', [(-0.02, 0.838), (-0.02, 0.852), (1.42, 0.892), (1.42, 0.874)], True, 0.006, n=(24, 1))
    c.quad('taillight', [(0.52, 0.806), (0.5, 0.83), (1.36, 0.862), (1.33, 0.812)], True, 0.006, n=(14, 2))
    c.quad('turn', [(0.86, 0.796), (0.86, 0.806), (1.33, 0.808), (1.32, 0.794)], True, 0.007, n=(10, 1))
    c.quad('reverse_light', [(0.4, 0.806), (0.39, 0.828), (0.49, 0.831), (0.51, 0.808)], True, 0.006, n=(3, 1))
    c.quad('gloss', [(-0.3, 0.6), (-0.33, 0.765), (0.33, 0.765), (0.3, 0.6)], True, 0.0015, both=False, n=(10, 4))
    c.quad('plastic', [(-0.78, 0.23), (-0.9, 0.4), (0.9, 0.4), (0.78, 0.23)], True, 0.004, both=False, n=(22, 4))
    for x in (-0.24, -0.08, 0.08, 0.24):
        rbox('gloss', (0.012, 0.16, 0.12), (x, 2.36, 0.29), 0.004)
    c.quad('taillight', [(0.94, 0.42), (0.94, 0.436), (1.24, 0.446), (1.24, 0.43)], True, 0.005, n=(5, 1))
    c.seam([(-1.3, 0.56), (-0.6, 0.545), (0.6, 0.545), (1.3, 0.56)], 'back', both=False)
    c.pipes((0.56, 0.69), 0.315)
    c.quad('gloss', [(-0.7, 2.24), (-0.68, 2.33), (0.68, 2.33), (0.7, 2.24)], 'top', 0.02, (0.03, 0.055), both=False, n=(24, 3))
    c.badge(0.945, True, 0.04)
    c.plate(0.685, True)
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
        c.quad('plastic', [(-0.8, 0.25), (-0.86, 0.36), (0.86, 0.36), (0.8, 0.25)], back, 0.003, both=False, n=(20, 2))
    c.quad('headlight', [(0.45, 0.26), (0.45, 0.33), (0.6, 0.33), (0.6, 0.26)], False, 0.007, n=(4, 2))
    c.quad('gloss', [(-0.95, 0.575), (-0.95, 0.712), (0.95, 0.712), (0.95, 0.575)], False, 0.002, both=False, n=(28, 3))
    for k in range(6):
        z = 0.592 + k * 0.02
        c.seam([(-0.4, z), (0, z), (0.4, z)], 'front', 0.0035, 'satin', 0.008, both=False, n=4)
    c.seam([(-0.43, 0.582), (-0.43, 0.708), (0.43, 0.708), (0.43, 0.582), (-0.43, 0.582)], 'front', 0.006, 'chrome', 0.009, both=False, n=1)
    c.quad('satin', [(0.47, 0.588), (0.47, 0.7), (0.9, 0.7), (0.9, 0.588)], False, 0.004, n=(10, 3))
    c.quad('headlight', [(0.49, 0.6), (0.49, 0.688), (0.66, 0.688), (0.66, 0.6)], False, 0.007, n=(5, 3))
    c.quad('headlight', [(0.69, 0.6), (0.69, 0.688), (0.88, 0.688), (0.88, 0.6)], False, 0.007, n=(5, 3))
    c.quad('lens', [(0.465, 0.584), (0.465, 0.705), (0.91, 0.705), (0.91, 0.584)], False, 0.014, n=(10, 3))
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
    c.quad('gloss', [(0.46, 0.625), (0.5, 0.735), (1.3, 0.83), (1.22, 0.68)], False, 0.002, (0, 0.012), n=(18, 5))
    c.bulb(0.72, 0.695, 0.042)
    c.quad('headlight', [(0.5, 0.632), (0.5, 0.645), (1.2, 0.698), (1.2, 0.684)], False, 0.006, n=(14, 1))
    c.quad('turn', [(0.93, 0.72), (0.94, 0.762), (1.22, 0.79), (1.2, 0.735)], False, 0.006, n=(6, 2))
    c.quad('lens', [(0.455, 0.62), (0.495, 0.74), (1.31, 0.835), (1.23, 0.675)], False, 0.018, n=(18, 5))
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
    c.quad('gloss', [(0.62, 0.78), (0.66, 0.965), (1.42, 1.0), (1.32, 0.8)], True, 0.002, n=(14, 5))
    c.quad('taillight', [(0.68, 0.915), (0.69, 0.95), (1.38, 0.982), (1.36, 0.93)], True, 0.006, n=(12, 2))
    c.quad('taillight', [(0.66, 0.855), (0.67, 0.9), (0.98, 0.91), (0.96, 0.86)], True, 0.006, n=(6, 2))
    c.quad('turn', [(1.0, 0.86), (1.02, 0.908), (1.35, 0.918), (1.33, 0.868)], True, 0.006, n=(6, 2))
    c.quad('reverse_light', [(0.66, 0.8), (0.66, 0.838), (1.3, 0.85), (1.28, 0.81)], True, 0.006, n=(10, 1))
    c.quad('plastic', [(-0.7, 0.25), (-0.82, 0.44), (0.82, 0.44), (0.7, 0.25)], True, 0.004, both=False, n=(20, 4))
    c.quad('taillight', [(0.86, 0.44), (0.86, 0.465), (1.12, 0.475), (1.12, 0.45)], True, 0.006, n=(5, 1))
    c.seam([(-1.05, 0.6), (-0.5, 0.585), (0.5, 0.585), (1.05, 0.6)], 'back', both=False)
    c.quad('gloss', [(-0.3, 0.63), (-0.33, 0.8), (0.33, 0.8), (0.3, 0.63)], True, 0.0015, both=False, n=(10, 4))
    p = [c.above(x, 1.42) for x in (-0.52, -0.26, 0, 0.26, 0.52)]
    tube('paint', [v + Vector((0, 0.05, 0.004)) for v, _ in p], (0.028, 0.028), 8, 3)
    rbox('taillight', (0.3, 0.012, 0.014), (0, 1.5, p[2][0].z + 0.002), 0.004)
    tube('plastic', [(-0.02, 1.605, 1.1), (0.2, 1.63, 1.105), (0.42, 1.62, 1.12)], (0.011, 0.006), 6, 2)
    c.badge(0.87, True)
    c.plate(0.715, True)
    c.mirror(-0.68, 1.0)
    c.wipers(-1.05)
    c.fin(1.15)
    return c


def tulpar():
    """«Тұлпар» — большой внедорожник."""
    c = Car(
        top=[(-2.42, 1.02), (-2.38, 1.08), (-2.2, 1.12), (-1.6, 1.155), (-1.1, 1.17), (-1.05, 1.185), (-0.75, 1.45), (-0.45, 1.68), (-0.3, 1.75), (0.0, 1.795), (0.8, 1.82), (1.6, 1.81), (2.05, 1.775), (2.16, 1.73), (2.24, 1.6), (2.34, 1.28), (2.39, 1.15), (2.42, 1.0)],
        rail=[(-2.42, 0.78, 1.005), (-2.1, 0.84, 1.1), (-1.2, 0.86, 1.15), (-0.98, 0.855, 1.18), (-0.7, 0.8, 1.41), (-0.4, 0.735, 1.63), (-0.1, 0.71, 1.715), (0.6, 0.705, 1.745), (1.6, 0.705, 1.735), (2.0, 0.71, 1.69), (2.14, 0.725, 1.62), (2.26, 0.75, 1.36), (2.34, 0.77, 1.16), (2.42, 0.76, 0.98)],
        belt=[(-2.42, 0.87, 0.97), (-2.1, 0.9, 1.05), (-1.2, 0.915, 1.1), (-0.4, 0.915, 1.115), (0.8, 0.915, 1.13), (1.8, 0.91, 1.145), (2.2, 0.9, 1.14), (2.42, 0.87, 0.96)],
        wide=[(-2.42, 0.935), (-1.46, 0.972), (-0.3, 0.958), (0.5, 0.958), (1.42, 0.975), (2.42, 0.935)],
        crease=[(-2.42, 0.9), (0, 0.965), (2.42, 1.0)],
        wheels=(-1.46, 1.42), arch=0.424, floor=0.36, hub=0.395,
        nose=[(0.36, -0.06), (0.5, 0.03), (0.66, 0.035), (0.72, 0.0), (0.95, -0.01), (1.08, -0.05)],
        tail=[(0.36, -0.05), (0.5, 0.035), (0.68, 0.04), (0.74, 0.0), (1.1, -0.01), (1.7, -0.01)], ends=(0.4, 4.0, 0.3, 4.2), sill=0.05, scoop=0.008, flare=0.022)
    c.screen(-1.02, -0.4, 0.78, 0.67, -0.04, -0.015)
    c.screen(1.22, 1.64, 0.68, 0.62, 0, 0, 'back', 0.025)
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
    # решётка «шаңырақ», квадратные фары, силовой бампер
    c.quad('gloss', [(-0.5, 0.74), (-0.54, 1.0), (0.54, 1.0), (0.5, 0.74)], False, 0.002, (0, 0.01), both=False, n=(18, 6))
    c.seam([(-0.51, 0.735), (-0.55, 0.87), (-0.54, 1.005), (0, 1.018), (0.54, 1.005), (0.55, 0.87), (0.51, 0.735), (0, 0.73), (-0.51, 0.735)], 'front', 0.013, 'chrome', 0.012, both=False, n=6)
    for k in range(-3, 4):
        x = k * 0.14
        c.seam([(x - 0.1, 0.75), (x - 0.02, 0.87), (x + 0.1, 0.995)], 'front', 0.0065, 'satin', 0.008, both=False, n=4)
        c.seam([(x + 0.1, 0.75), (x + 0.02, 0.87), (x - 0.1, 0.995)], 'front', 0.0065, 'satin', 0.0085, both=False, n=4)
    c.quad('gloss', [(0.6, 0.8), (0.62, 0.99), (1.42, 1.0), (1.36, 0.82)], False, 0.002, n=(16, 5))
    c.bulb(0.72, 0.92, 0.042)
    c.bulb(0.86, 0.922, 0.042)
    c.quad('headlight', [(0.63, 0.965), (0.63, 0.98), (1.38, 0.988), (1.38, 0.972)], False, 0.006, n=(14, 1))
    c.quad('headlight', [(0.63, 0.86), (0.63, 0.98), (0.645, 0.98), (0.645, 0.86)], False, 0.006, n=(1, 5))
    c.quad('turn', [(0.63, 0.815), (0.63, 0.85), (1.36, 0.866), (1.35, 0.83)], False, 0.006, n=(14, 1))
    c.quad('lens', [(0.595, 0.795), (0.615, 0.995), (1.43, 1.005), (1.37, 0.815)], False, 0.018, n=(16, 5))
    for back in (False, True):
        c.quad('plastic', [(-1.45, 0.4), (-1.45, 0.56), (1.45, 0.56), (1.45, 0.4)], back, 0.012, both=False, n=(34, 3))
        c.quad('satin', [(-0.42, 0.385), (-0.48, 0.47), (0.48, 0.47), (0.42, 0.385)], back, 0.022, both=False, n=(12, 2))
    c.quad('gloss', [(-0.5, 0.585), (-0.56, 0.68), (0.56, 0.68), (0.5, 0.585)], False, 0.002, both=False, n=(16, 3))
    c.quad('gloss', [(0.78, 0.585), (0.8, 0.67), (1.1, 0.68), (1.08, 0.59)], False, 0.004, n=(6, 3))
    c.bulb(0.94, 0.628, 0.034)
    c.badge(0.875, r=0.06)
    c.plate(0.63, tilt=0)
    c.quad('gloss', [(1.02, 0.8), (1.02, 1.12), (1.52, 1.12), (1.52, 0.8)], True, 0.002, n=(10, 7))
    c.quad('taillight', [(1.05, 0.98), (1.05, 1.1), (1.49, 1.1), (1.49, 0.98)], True, 0.006, n=(8, 3))
    c.quad('turn', [(1.05, 0.895), (1.05, 0.965), (1.49, 0.965), (1.49, 0.895)], True, 0.006, n=(8, 2))
    c.quad('reverse_light', [(1.05, 0.815), (1.05, 0.88), (1.49, 0.88), (1.49, 0.815)], True, 0.006, n=(8, 2))
    c.quad('chrome', [(-0.5, 1.03), (-0.5, 1.06), (0.5, 1.06), (0.5, 1.03)], True, 0.008, both=False, n=(16, 1))
    c.quad('gloss', [(-0.32, 0.82), (-0.34, 1.0), (0.34, 1.0), (0.32, 0.82)], True, 0.0015, both=False, n=(10, 4))
    c.seam([(0.86, 0.72), (0.9, 0.9), (0.9, 1.15)], 'back')
    c.seam([(-0.86, 0.72), (0, 0.715), (0.86, 0.72)], 'back', both=False)
    c.quad('taillight', [(0.8, 0.57), (0.8, 0.6), (1.12, 0.6), (1.12, 0.57)], True, 0.006, n=(5, 1))
    p = c.above(0, 2.08)[0]
    rbox('paint', (1.16, 0.16, 0.026), (0, 2.16, p.z - 0.022), 0.012, 3, rot=(-0.16, 0, 0))
    rbox('taillight', (0.34, 0.012, 0.014), (0, 2.242, p.z - 0.036), 0.004)
    tube('plastic', [(-0.05, 2.33, 1.24), (0.2, 2.335, 1.25), (0.5, 2.31, 1.28)], (0.012, 0.007), 6, 2)
    c.badge(1.095, True, 0.045)
    c.plate(0.9, True)
    c.mirror(-0.84, 1.17, 'paint', 1.22)
    c.wipers(-1.06)
    c.fin(1.75)
    return c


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
    c.seam([(0.5, 0.5), (0.62, 0.505), (0.74, 0.52)], 'front', 0.007, 'indicator_l', 0.006, both=False, n=4)
    c.seam([(-0.5, 0.5), (-0.62, 0.505), (-0.74, 0.52)], 'front', 0.007, 'indicator_r', 0.006, both=False, n=4)
    c.quad('reverse_light', [(0.1, 0.9), (0.1, 0.915), (0.3, 0.915), (0.3, 0.9)], True, 0.006, n=(4, 1))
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
    lighter(finish('car_qyran', '--draft' not in sys.argv), 0.17)


def bounds(objects):
    points = [v.co for o in objects for v in o.data.vertices]
    return Vector([min(p[i] for p in points) for i in range(3)]), Vector([max(p[i] for p in points) for i in range(3)])


def wheel(name, spokes, pair, width, r_rim=0.25, dark=False):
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
    spin(face, [(0.0, 0.106), (0.03, 0.105), (0.05, 0.097), (0.058, 0.06)], 28)
    spin('gloss', [(0.0, 0.109), (0.024, 0.108), (0.025, 0.1)], 20)
    for i in range(5):
        a = (i + 0.5) / 5 * 2 * math.pi
        spin('satin', [(0.0, 0.103), (0.006, 0.102), (0.007, 0.09)], 6, (0, math.cos(a) * 0.041, math.sin(a) * 0.041))
    finish(name)


def wheel_lo(name, spokes, dark):
    face = 'rim_dark' if dark else 'rim'
    spin('tyre', [(0.238, -0.108), (0.33, -0.114), (0.35, -0.08), (0.35, 0.08), (0.33, 0.114), (0.238, 0.108)], 22)
    spin('under', [(0.0, 0.05), (0.24, 0.05)], 18)
    spin(face, [(0.244, 0.11), (0.226, 0.1), (0.222, 0.05)], 22)
    for i in range(spokes):
        a = i / spokes * 2 * math.pi
        rbox(face, (0.02, 0.05, 0.22), (0.09, -math.sin(a) * 0.12, math.cos(a) * 0.12), 0.006, rot=(a, 0, 0))
    finish(name, False)


def lighter(o, ratio):
    """Копия с меньшим числом граней — для потока машин."""
    low = o.copy()
    low.data = o.data.copy()
    low.name = f'{o.name}_lo'
    bpy.context.collection.objects.link(low)
    m = low.modifiers.new('d', 'DECIMATE')
    m.ratio = ratio
    bpy.context.view_layer.objects.active = low
    bpy.ops.object.select_all(action='DESELECT')
    low.select_set(True)
    bpy.ops.object.modifier_apply(modifier='d')
    low.data.calc_loop_triangles()
    print('car', low.name, len(low.data.loop_triangles), flush=True)


if __name__ == '__main__':
    only = [a for a in sys.argv[1:] if a in ('barys', 'sunqar', 'samal', 'tulpar', 'qyran')]
    for make in (barys, sunqar, samal, tulpar):
        if only and make.__name__ not in only:
            continue
        make()
        lighter(finish(f'car_{make.__name__}', '--draft' not in sys.argv), 0.2)
    source = next((a for a in sys.argv[1:] if a.endswith('.glb') and 'Concept' in a), None)
    if source:
        qyran(source)
    wheel('wheel_sport', 5, 0.14, 0.017, 0.262)
    wheel('wheel_classic', 8, 0, 0.026, 0.236)
    wheel('wheel_suv', 6, 0, 0.036, 0.25)
    wheel_lo('wheel_lo', 5, False)
    out = Path(sys.argv[sys.argv.index('--out') + 1]) if '--out' in sys.argv else OUT
    bpy.ops.export_scene.gltf(filepath=str(out), export_format='GLB', export_yup=True, export_apply=True, export_animations=False, export_vertex_color='ACTIVE')
    print('saved', out, out.stat().st_size)
