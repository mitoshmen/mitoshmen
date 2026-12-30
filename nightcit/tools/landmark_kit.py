"""Приёмы для известных зданий: этажи с окнами, колонны, фронтоны, купола. finish() сохраняет здание в свой файл.
У окон в развёртке лежит случайное число: игра по нему зажигает свет."""
import json
import math
import random
import sys
from pathlib import Path

import bpy
import bmesh
from mathutils import Matrix, Vector
from mathutils.geometry import tessellate_polygon

from kit3d import MATS, PARTS, ball, lathe, mat, rbox, tube

HERE = Path(__file__).resolve().parent
OUT = Path(sys.argv[1])  # папка для несжатых моделей
WANT = set(sys.argv[2:])  # какие здания сохранить; пусто — все
OUTLINES = {k: v for f in sorted(HERE.glob('landmarks*.json')) for k, v in json.loads(f.read_text()).items()}  # все города
random.seed(3)

mat('lm_window', (38, 52, 66), 0.12, 0.2)
mat('lm_curtain', (52, 92, 118), 0.08, 0.35)
mat('lm_bronze', (74, 56, 40), 0.12, 0.35)
mat('lm_white', (232, 232, 228), 0.7)
mat('lm_concrete', (196, 192, 184), 0.8)
mat('lm_beige', (222, 204, 170), 0.8)
mat('lm_yellow', (232, 194, 108), 0.75)
mat('lm_sand', (204, 180, 146), 0.8)
mat('lm_granite', (112, 104, 100), 0.6)
mat('lm_grey', (120, 124, 130), 0.6)
mat('lm_dark', (40, 42, 48), 0.5)
mat('lm_gold', (232, 182, 74), 0.24, 0.85)
mat('lm_blue', (32, 122, 176), 0.3, 0.1)
mat('lm_green', (40, 122, 92), 0.4)
mat('lm_red', (172, 52, 44), 0.5)
mat('lm_snow', (238, 243, 250), 0.9)
mat('lm_turquoise', (70, 170, 168), 0.6)
mat('lm_brown', (120, 84, 62), 0.7)
mat('lm_sign', (255, 236, 200), 0.5, glow=0.6)
mat('lm_sign_red', (226, 44, 40), 0.5, glow=0.6)
mat('lm_sign_blue', (60, 140, 230), 0.5, glow=0.6)

TURN = 4.9  # улицы Алматы чуть повёрнуты относительно севера
quads = {}


def quad(material, a, b, c, d, seed=0.0):
    quads.setdefault(material, []).append(((a, b, c, d), seed))


def flush():
    for material, items in quads.items():
        bm = bmesh.new()
        uv = bm.loops.layers.uv.new('UVMap')
        for corners, seed in items:
            f = bm.faces.new([bm.verts.new(p) for p in corners])
            # u — номер окна (64 вида) и место внутри него, v — высота внутри окна
            for loop, (lx, ly) in zip(f.loops, ((0.02, 0), (0.98, 0), (0.98, 1), (0.02, 1))):
                loop[uv].uv = ((int(seed * 63) + lx) / 64, ly)
        me = bpy.data.meshes.new('m')
        bm.to_mesh(me)
        bm.free()
        me.materials.append(MATS[material])
        o = bpy.data.objects.new('o', me)
        bpy.context.collection.objects.link(o)
        PARTS.append(o)
    quads.clear()


def outline(name, turn=TURN):
    """Контур здания в его собственных осях (x — вдоль улицы на восток, y — на север), против часовой."""
    c, s = math.cos(math.radians(-turn)), math.sin(math.radians(-turn))
    ring = [(x * c + z * s, x * s - z * c) for x, z in OUTLINES[name]]
    area = sum(a[0] * b[1] - b[0] * a[1] for a, b in zip(ring, ring[1:] + ring[:1]))
    return ring if area > 0 else ring[::-1]


def rect(x0, y0, x1, y1):
    return [(x0, y0), (x1, y0), (x1, y1), (x0, y1)]


def oval(a, b, n=2.0, steps=48, cx=0, cy=0):
    out = []
    for i in range(steps):
        t = i / steps * 2 * math.pi
        x, y = math.cos(t), math.sin(t)
        out.append((cx + a * math.copysign(abs(x) ** (2 / n), x), cy + b * math.copysign(abs(y) ** (2 / n), y)))
    return out


def grow(ring, by):
    cx, cy = sum(p[0] for p in ring) / len(ring), sum(p[1] for p in ring) / len(ring)
    out = []
    for x, y in ring:
        d = math.hypot(x - cx, y - cy) or 1
        out.append((x + (x - cx) / d * by, y + (y - cy) / d * by))
    return out


def cap(material, ring, z):
    bm = bmesh.new()
    verts = [bm.verts.new((x, y, z)) for x, y in ring]
    for a, b, c in tessellate_polygon([[Vector((x, y, 0)) for x, y in ring]]):
        p, q, r = (ring[i] for i in (a, b, c))
        up = (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]) > 0
        bm.faces.new((verts[a], verts[b], verts[c]) if up else (verts[a], verts[c], verts[b]))
    me = bpy.data.meshes.new('m')
    bm.to_mesh(me)
    bm.free()
    me.materials.append(MATS[material])
    o = bpy.data.objects.new('o', me)
    bpy.context.collection.objects.link(o)
    PARTS.append(o)


def block(ring, z0, z1, wall='lm_beige', window='lm_window', storey=3.6, bay=3.4, w=0.5, h=0.62, pier=None, depth=0.5, base=0.0, cornice=None, roof='lm_snow', parapet=0.8, top_ring=None):
    """Объём с окнами. pier — вертикальные рёбра между окнами, cornice — карниз, top_ring — суженный верх."""
    n = len(ring)
    upper = top_ring or ring
    floors = max(1, round((z1 - z0 - base) / storey))
    lift = (z1 - z0 - base) / floors
    for i in range(n):
        (ax, ay), (bx, by) = ring[i], ring[(i + 1) % n]
        (cx, cy), (dx, dy) = upper[i], upper[(i + 1) % n]
        long = math.hypot(bx - ax, by - ay)
        if long < 0.05:
            continue
        nx, ny = (by - ay) / long, -(bx - ax) / long
        quad(wall, (ax, ay, z0), (bx, by, z0), (dx, dy, z1 + parapet), (cx, cy, z1 + parapet))

        def at(t, z, out):
            k = (z - z0) / (z1 - z0)
            x0, y0, x1, y1 = ax + (cx - ax) * k, ay + (cy - ay) * k, bx + (dx - bx) * k, by + (dy - by) * k
            return (x0 + (x1 - x0) * t + nx * out, y0 + (y1 - y0) * t + ny * out, z)
        bays = int(long / bay + 0.35)
        if window and bays:
            for f in range(floors):
                z = z0 + base + (f + (1 - h) / 2 + 0.04) * lift
                for k in range(bays):
                    a, b = (k + 0.5 - w / 2) / bays, (k + 0.5 + w / 2) / bays
                    quad(window, at(a, z, 0.05), at(b, z, 0.05), at(b, z + h * lift, 0.05), at(a, z + h * lift, 0.05), random.random())
        if pier and bays:
            for k in range(bays + 1):
                t, half = k / bays, 0.5 * pier[1] / long
                lo, hi = z0 + pier[2] if len(pier) > 2 else z0, z1
                a, b = max(0, t - half), min(1, t + half)
                p = [at(a, lo, 0), at(a, lo, depth), at(b, lo, depth), at(b, lo, 0)]
                q = [at(a, hi, 0), at(a, hi, depth), at(b, hi, depth), at(b, hi, 0)]
                for j in range(3):
                    quad(pier[0], p[j], p[j + 1], q[j + 1], q[j])
                quad(pier[0], q[0], q[1], q[2], q[3])
        if cornice:
            for z, out, high in ((z1 - 0.2, 0.7, 0.6), (z1 - 0.9, 0.35, 0.7)):
                e = 0.5 / long
                a0, b0, a1, b1 = at(-e, z, out), at(1 + e, z, out), at(-e, z, 0), at(1 + e, z, 0)
                up = lambda p: (p[0], p[1], p[2] + high)
                quad(cornice, a0, b0, up(b0), up(a0))
                quad(cornice, up(a0), up(b0), up(b1), up(a1))
                quad(cornice, a1, b1, b0, a0)
    if roof:
        cap(roof, upper, z1)


def columns(line, z0, z1, r=0.8, material='lm_white', capital=True):
    for x, y in line:
        lathe(material, [(r * 1.25, z0), (r * 1.25, z0 + 0.5), (r, z0 + 0.7), (r * 0.86, z1 - 0.9)] + ([(r * 1.25, z1 - 0.35), (r * 1.3, z1)] if capital else [(r * 0.86, z1)]), (x, y, 0), 12)


def row(x0, y0, x1, y1, n):
    return [(x0 + (x1 - x0) * i / (n - 1), y0 + (y1 - y0) * i / (n - 1)) for i in range(n)]


def slab(material, x0, y0, x1, y1, z0, z1):
    rbox(material, (x1 - x0, y1 - y0, z1 - z0), ((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2), 0.0)


def gable(material, x0, x1, y, z, high, depth):
    """Фронтон над колоннами, лицом к -Y."""
    m = (x0 + x1) / 2
    for a, b, c in (((x0, y, z), (x1, y, z), (m, y, z + high)), ((x1, y + depth, z), (x0, y + depth, z), (m, y + depth, z + high))):
        quad(material, a, b, c, c)
    quad('lm_snow', (x0, y, z), (m, y, z + high), (m, y + depth, z + high), (x0, y + depth, z))
    quad('lm_snow', (m, y, z + high), (x1, y, z), (x1, y + depth, z), (m, y + depth, z + high))


def steps(x0, y0, x1, y1, n=5, high=1.5):
    for i in range(n):
        k = i * 0.6
        slab('lm_granite', x0 + k, y0 + k, x1 - k, y1 - k, 0, high * (i + 1) / n)


def dome(material, x, y, z, r, high=None, rib=None, seg=36):
    high = high or r
    lathe(material, [(r * math.cos(a), high * math.sin(a)) for a in (i / 10 * math.pi / 2 for i in range(11))], (x, y, z), seg)
    if rib:
        for i in range(16):
            a = i / 16 * 2 * math.pi
            tube(rib, [(x + math.cos(a) * math.cos(t) * r * 1.005, y + math.sin(a) * math.cos(t) * r * 1.005, z + math.sin(t) * high * 1.005) for t in (k / 6 * math.pi / 2 for k in range(7))], r * 0.012, 5, 1)


def onion(material, x, y, z, r, cross=True):
    lathe(material, [(r * 0.72, 0), (r * 0.98, r * 0.3), (r * 1.05, r * 0.6), (r * 0.9, r * 1.05), (r * 0.55, r * 1.5), (r * 0.22, r * 1.95), (r * 0.08, r * 2.4)], (x, y, z), 24)
    if cross:
        top = z + r * 2.4
        ball('lm_gold', r * 0.13, (x, y, top + r * 0.1), (1, 1, 1), 2)
        h = max(1.4, r * 0.9)
        rbox('lm_gold', (0.12, 0.12, h), (x, y, top + h / 2), 0.0)
        rbox('lm_gold', (h * 0.5, 0.12, 0.12), (x, y, top + h * 0.68), 0.0)
        rbox('lm_gold', (h * 0.3, 0.12, 0.12), (x, y, top + h * 0.86), 0.0)


class Side:
    """Одна сторона здания: от a к b так, чтобы улица была справа. u — метры вдоль, z — вверх, o — наружу."""

    def __init__(self, a, b):
        self.a, self.b = a, b
        self.long = math.hypot(b[0] - a[0], b[1] - a[1])
        self.ux, self.uy = (b[0] - a[0]) / self.long, (b[1] - a[1]) / self.long
        self.face = math.atan2(self.uy, self.ux)

    def at(self, u, z, o=0.0):
        return (self.a[0] + self.ux * u + self.uy * o, self.a[1] + self.uy * u - self.ux * o, z)

    def panel(self, material, u0, u1, z0, z1, o=0.06, seed=0.0):
        quad(material, self.at(u0, z0, o), self.at(u1, z0, o), self.at(u1, z1, o), self.at(u0, z1, o), seed)

    def shape(self, material, points, o0=0.0, o1=0.5):
        """Плоская фигура [(u, z)] против часовой стрелки, толщиной от o0 до o1."""
        for i, (u, z) in enumerate(points):
            v, w = points[(i + 1) % len(points)]
            quad(material, self.at(u, z, o1), self.at(u, z, o0), self.at(v, w, o0), self.at(v, w, o1))
        mid = [(p[0], p[1], 0) for p in points]
        for a, b, c in tessellate_polygon([[Vector(p) for p in mid]]):
            p, q, r = points[a], points[b], points[c]
            if (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]) < 0:
                q, r = r, q
            quad(material, self.at(*p, o1), self.at(*q, o1), self.at(*r, o1), self.at(*r, o1))

    def box(self, material, u0, u1, z0, z1, o0=0.0, o1=0.5):
        self.shape(material, [(u0, z0), (u1, z0), (u1, z1), (u0, z1)], o0, o1)

    def glass(self, u0, u1, z0, z1, nu, nz, o=0.08, material='lm_curtain', gap=0.14, frame=None):
        """Витраж: nu × nz стёкол, между ними переплёт."""
        if frame:
            self.panel(frame, u0, u1, z0, z1, o - 0.03)
        w, h = (u1 - u0) / nu, (z1 - z0) / nz
        for i in range(nu):
            for k in range(nz):
                self.panel(material, u0 + i * w + gap / 2, u0 + (i + 1) * w - gap / 2, z0 + k * h + gap / 2, z0 + (k + 1) * h - gap / 2, o, random.random())

    def fins(self, material, u0, u1, z0, z1, n, wide=0.4, o0=0.0, o1=0.7):
        for i in range(n):
            u = u0 + (u1 - u0) * i / (n - 1)
            self.box(material, u - wide / 2, u + wide / 2, z0, z1, o0, o1)

    def arch(self, u, z0, z1, wide, frame='lm_white', pane='lm_window', o=0.1, rim=0.35, point=0.0):
        """Арочное окно с наличником; point > 0 — стрельчатое."""
        r, top = wide / 2, z1 - wide / 2 * (1 + point)

        def edge(k):
            pts = [(u - r * k, z0), (u + r * k, z0)]
            return pts + [(u + math.cos(t) * r * k, top + math.sin(t) * r * k * (1 + point)) for t in (i / 8 * math.pi for i in range(9))]
        if frame:
            self.shape(frame, edge(1 + rim / r), 0.0, o)
        seed, pts = random.random(), edge(1)
        c = (u, top)
        for i in range(len(pts)):
            p, q = pts[i], pts[(i + 1) % len(pts)]
            quad(pane, self.at(*c, o + 0.04), self.at(*p, o + 0.04), self.at(*q, o + 0.04), self.at(*q, o + 0.04), seed)

    def columns(self, u0, u1, n, z0, z1, r=0.6, o=3.0, material='lm_white', capital=True):
        columns([self.at(u0 + (u1 - u0) * i / (n - 1), 0, o)[:2] for i in range(n)], z0, z1, r, material, capital)

    def sign(self, words, material, u, z, size, o=0.4, depth=0.12):
        """Объёмные буквы."""
        curve = bpy.data.curves.new('t', 'FONT')
        curve.body, curve.size, curve.extrude, curve.resolution_u = words, size, depth, 2
        curve.align_x, curve.align_y = 'CENTER', 'CENTER'
        o3 = bpy.data.objects.new('t', curve)
        bpy.context.collection.objects.link(o3)
        bpy.context.view_layer.update()
        me = bpy.data.meshes.new_from_object(o3.evaluated_get(bpy.context.evaluated_depsgraph_get()))
        bpy.data.objects.remove(o3)
        me.transform(Matrix.Translation(self.at(u, z, o)) @ Matrix.Rotation(self.face, 4, 'Z') @ Matrix.Rotation(math.pi / 2, 4, 'X'))
        me.materials.clear()
        me.materials.append(MATS[material])
        out = bpy.data.objects.new('t', me)
        bpy.context.collection.objects.link(out)
        PARTS.append(out)


def sides(x0, y0, x1, y1):
    """Стороны прямоугольника: юг, восток, север, запад."""
    return Side((x0, y0), (x1, y0)), Side((x1, y0), (x1, y1)), Side((x1, y1), (x0, y1)), Side((x0, y1), (x0, y0))


def bounds(ring):
    xs, ys = [p[0] for p in ring], [p[1] for p in ring]
    return min(xs), min(ys), max(xs), max(ys)


def finish(name, turn=TURN):
    flush()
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
    o.data.transform(Matrix.Rotation(math.radians(turn), 4, 'Z'))
    o.data.calc_loop_triangles()
    if not WANT or name[3:] in WANT:
        bpy.ops.export_scene.gltf(filepath=str(OUT / f'{name[3:]}.glb'), export_format='GLB', use_selection=True, export_yup=True, export_apply=True, export_animations=False)
        print('landmark', name, len(o.data.loop_triangles), flush=True)
    bpy.data.objects.remove(o)
