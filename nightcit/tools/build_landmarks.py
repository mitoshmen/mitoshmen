"""Известные здания Алматы. Запуск: python tools/build_landmarks.py (нужен bpy).
Контуры и места настоящие — из открытых данных (tools/landmarks.json, его пишет build_almaty.py),
объёмы и фасады сделаны по общему облику зданий. У окон в развёртке лежит случайное число: игра по нему зажигает свет."""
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
OUT = Path(sys.argv[1]) if len(sys.argv) > 1 else HERE.parent / 'public' / 'models' / 'landmarks.glb'
OUTLINES = json.loads((HERE / 'landmarks.json').read_text())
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
    print('landmark', name, len(o.data.loop_triangles), flush=True)


# ---------- гостиница «Казахстан»: 26 этажей, вертикальные рёбра и золотая корона ----------
block(outline('hotel'), 0, 9.5, 'lm_concrete', 'lm_bronze', 4.6, 4.2, 0.8, 0.7, ('lm_white', 0.6), 0.6, cornice='lm_white')
body = oval(9.6, 27, 2.7, 60)
block(body, 9.5, 91, 'lm_concrete', 'lm_bronze', 3.14, 2.7, 0.9, 0.56, ('lm_white', 0.42), 1.05, parapet=0)
block(grow(body, -1.6), 91, 95, 'lm_dark', None, parapet=0)
fins = oval(10.6, 28, 2.7, 60)
for i, (x, y) in enumerate(fins):  # корона: золотые лепестки, расходящиеся кверху
    d = math.hypot(x, y)
    nx, ny = x / d, y / d
    (px, py), (qx, qy) = fins[i - 1], fins[(i + 1) % 60]
    tx, ty = (qx - px) * 0.18, (qy - py) * 0.18
    rings = [(z, out, k) for z, out, k in ((89.5, 0.1, 1.0), (94, 0.5, 1.0), (98, 1.7, 0.9), (101, 3.0, 0.62), (102.4, 3.7, 0.1))]
    pts = [[(x + nx * o + s * tx * k, y + ny * o + s * ty * k, z) for s in (-1, 1)] for z, o, k in rings]
    for a, b in zip(pts, pts[1:]):
        quad('lm_gold', a[0], a[1], b[1], b[0])
        quad('lm_gold', *[(p[0] - nx * 0.5, p[1] - ny * 0.5, p[2]) for p in (a[1], a[0], b[0], b[1])])
for z, by in ((90.2, 0.4), (95.5, 0.9)):
    ring = [(x, y, z) for x, y in grow(fins, by)]
    tube('lm_gold', ring + ring[:1], 0.32, 6, 1)
slab('lm_white', -44, -12, -34, 12, 4.6, 5.4)
columns(row(-43, -10, -43, 10, 5), 0, 4.6, 0.35, capital=False)
finish('lm_hotel')

# ---------- Дворец Республики: стеклянный зал под тяжёлой нависающей крышей ----------
ring = outline('palace')
low = grow(ring, -13)
block(low, 1.5, 15, 'lm_white', 'lm_curtain', 6.6, 3.4, 0.86, 0.86, ('lm_white', 0.5), 0.8, roof='lm_white', parapet=0)
steps(-64, -46, 64, 46, 5, 1.5)
under, over = grow(ring, -10), grow(ring, 1)
for (z0, r0), (z1, r1), m in (((14.6, under), (18, over), 'lm_sand'), ((18, over), (23.5, over), 'lm_gold'), ((23.5, over), (24.4, grow(ring, -1)), 'lm_white')):
    for i in range(4):
        j = (i + 1) % 4
        quad(m, (*r0[i], z0), (*r0[j], z0), (*r1[j], z1), (*r1[i], z1))
for i in range(4):  # ламели на карнизе
    a, b = over[i], over[(i + 1) % 4]
    long = math.hypot(b[0] - a[0], b[1] - a[1])
    nx, ny = (b[1] - a[1]) / long, -(b[0] - a[0]) / long
    for k in range(int(long / 2)):
        t = (k + 0.5) / int(long / 2)
        rbox('lm_sand', (0.5, 0.5, 5.3), (a[0] + (b[0] - a[0]) * t + nx * 0.2, a[1] + (b[1] - a[1]) * t + ny * 0.2, 20.8), 0.0)
cap('lm_snow', grow(ring, -1), 24.4)
columns([p for i in range(4) for p in row(*grow(ring, -5)[i], *grow(ring, -5)[(i + 1) % 4], 8)[:-1]], 1.5, 16.5, 0.7, capital=False)
finish('lm_palace')

# ---------- Вознесенский собор: жёлтые стены, белая резьба, пёстрые купола ----------
ring = outline('cathedral')
block(ring, 0, 11, 'lm_yellow', 'lm_window', 5.4, 3.6, 0.36, 0.62, ('lm_white', 0.55), 0.35, cornice='lm_white', roof='lm_green')
block(rect(-7, -8, 13, 8), 11, 17, 'lm_yellow', 'lm_window', 6, 3.3, 0.36, 0.6, ('lm_white', 0.5), 0.3, cornice='lm_white', roof='lm_green')
block(oval(5.6, 5.6, 2, 8, 3), 17, 26, 'lm_yellow', 'lm_window', 9, 3.4, 0.4, 0.66, ('lm_white', 0.5), 0.25, cornice='lm_white', roof='lm_green')
# главный купол: цветные дольки
lathe('lm_green', [(6.2, 0), (6.4, 0.6), (6.0, 2.4), (4.6, 4.6), (2.6, 6.2), (1.6, 6.8)], (3, 0, 26), 16)
for i in range(16):
    a = i / 16 * 2 * math.pi
    tube('lm_gold' if i % 2 else 'lm_white', [(3 + math.cos(a) * r, math.sin(a) * r, 26 + z) for r, z in ((6.42, 0.6), (6.02, 2.4), (4.62, 4.6), (2.62, 6.2))], 0.16, 5, 2)
block(oval(1.5, 1.5, 2, 8, 3), 32.6, 35, 'lm_yellow', 'lm_window', 2.4, 1.2, 0.5, 0.6, None, roof='lm_green', parapet=0)
onion('lm_blue', 3, 0, 35, 1.9)
for x in (-6, 12):
    for y in (-7, 7):
        block(oval(2.1, 2.1, 2, 8, x, y), 17, 22, 'lm_yellow', 'lm_window', 5, 1.6, 0.4, 0.66, ('lm_white', 0.25), 0.15, cornice='lm_white', roof='lm_green')
        onion(('lm_red', 'lm_blue')[(x > 0) ^ (y > 0)], x, y, 22.6, 2.3)
block(rect(-29, -4.5, -20, 4.5), 11, 19, 'lm_yellow', 'lm_window', 8, 3, 0.4, 0.66, ('lm_white', 0.5), 0.3, cornice='lm_white', roof='lm_green')
block(oval(3.8, 3.8, 2, 8, -24.5), 19, 29, 'lm_yellow', 'lm_window', 5, 2.8, 0.45, 0.66, ('lm_white', 0.4), 0.2, cornice='lm_white', roof='lm_green')
lathe('lm_green', [(4.3, 0), (3.2, 2.2), (1.6, 6), (1.0, 8)], (-24.5, 0, 29.6), 8)
onion('lm_blue', -24.5, 0, 37.4, 1.5)
steps(-33, -3, -27, 3, 4, 1.2)
finish('lm_cathedral')

# ---------- Центральная мечеть: белый мрамор, голубой купол, пять минаретов ----------
ring = outline('mosque')
block(ring, 0, 12, 'lm_white', 'lm_curtain', 5.6, 4.0, 0.42, 0.72, ('lm_white', 0.7), 0.5, cornice='lm_white', roof='lm_white')
block(rect(-17, -15, 17, 15), 12, 17, 'lm_white', 'lm_curtain', 5, 4, 0.4, 0.6, ('lm_white', 0.5), 0.3, cornice='lm_blue', roof='lm_white')
block(oval(10.6, 10.6, 2, 24), 17, 23, 'lm_white', 'lm_curtain', 6, 2.7, 0.5, 0.7, ('lm_white', 0.4), 0.3, cornice='lm_blue', roof='lm_white')
dome('lm_blue', 0, 0, 23.4, 10.4, 11.5, 'lm_gold')
tube('lm_gold', [(0, 0, 34.6), (0, 0, 38.4)], (0.35, 0.08), 8, 1)
tube('lm_gold', [(math.cos(a) * 0.9, 0, 39 + math.sin(a) * 0.9) for a in (math.radians(120 + i * 30) for i in range(11))], 0.14, 6, 2)
for x, y, h in ((-25, -19, 30), (24, -19, 30), (-25, 20, 30), (24, 20, 30), (31, 3, 44)):
    lathe('lm_white', [(2.4, 0), (2.4, 12), (1.9, 12.6), (1.7, h * 0.72), (2.5, h * 0.74), (2.5, h * 0.76), (1.35, h * 0.77), (1.3, h * 0.9), (1.75, h * 0.91), (1.75, h * 0.925)], (x, y, 0), 16)
    lathe('lm_blue', [(1.72, h * 0.74), (2.54, h * 0.752), (2.54, h * 0.757)], (x, y, 0), 16)
    onion('lm_gold', x, y, h * 0.92, 1.45, False)
    tube('lm_gold', [(x, y, h * 0.92 + 3.3), (x, y, h * 0.92 + 5.2)], (0.12, 0.04), 6, 1)
slab('lm_white', -6, -25, 6, -17, 0, 15)
quad('lm_blue', (-4, -25.1, 0.4), (4, -25.1, 0.4), (4, -25.1, 9), (-4, -25.1, 9))
quad('lm_blue', (-4, -25.1, 9), (4, -25.1, 9), (0, -25.1, 13), (0, -25.1, 13))
finish('lm_mosque')

# ---------- Театр оперы и балета имени Абая: колоннада и ступенчатый объём ----------
ring = outline('opera')
block(ring, 0, 15, 'lm_beige', 'lm_window', 6.8, 4.2, 0.36, 0.62, ('lm_white', 0.8), 0.5, cornice='lm_white')
block(rect(-22, -30, 18, 40), 15, 22, 'lm_beige', 'lm_window', 6, 5, 0.3, 0.5, ('lm_white', 0.8), 0.4, cornice='lm_white')
block(rect(-16, 0, 13, 36), 22, 31, 'lm_beige', None, cornice='lm_white')
y = min(p[1] for p in ring)
steps(-46, y - 12, 40, y + 4, 6, 2.2)
columns(row(-32, y - 5, 27, y - 5, 10), 2.2, 16, 1.05)
slab('lm_white', -35, y - 7, 30, y + 2, 16, 18.6)
gable('lm_beige', -35, 30, y - 7, 18.6, 7, 9)
for x in (-30, -2.5, 25):
    ball('lm_white', 1.2, (x, y - 5, 20.2 if x != -2.5 else 27), (0.7, 0.6, 1.4), 2)
finish('lm_opera')

# ---------- КБТУ, бывший Дом правительства ----------
ring = outline('kbtu')
block(ring, 0, 20, 'lm_beige', 'lm_window', 4.1, 3.6, 0.42, 0.62, ('lm_white', 0.9, 4), 0.55, base=0.6, cornice='lm_white')
xs = [p[0] for p in ring]
for y, s in ((min(p[1] for p in ring), -1), (max(p[1] for p in ring), 1)):
    columns(row(-22, y + s * 4, 22, y + s * 4, 12), 1.4, 20, 1.1)
    slab('lm_white', -26, min(y, y + s * 6), 26, max(y, y + s * 6), 20, 24)
    slab('lm_granite', -28, min(y, y + s * 8), 28, max(y, y + s * 8), 0, 1.4)
block(rect(-18, -20, 18, 16), 20, 27, 'lm_beige', 'lm_window', 5, 4, 0.4, 0.5, ('lm_white', 0.8), 0.4, cornice='lm_white')
tube('lm_grey', [(0, 0, 27), (0, 0, 42)], (0.25, 0.08), 8, 1)
quad('lm_blue', (0.2, 0, 38.4), (5, 0, 38.4), (5, 0, 41.2), (0.2, 0, 41.2))
quad('lm_blue', (5, 0, 38.4), (0.2, 0, 38.4), (0.2, 0, 41.2), (5, 0, 41.2))
finish('lm_kbtu')

# ---------- Академия наук ----------
ring = outline('academy')
block(ring, 0, 19, 'lm_sand', 'lm_window', 4.2, 3.7, 0.4, 0.62, ('lm_beige', 0.8, 4.4), 0.45, base=0.8, cornice='lm_beige')
block(rect(-26, -40, 26, 40), 19, 27, 'lm_sand', 'lm_window', 4, 4, 0.36, 0.55, ('lm_beige', 0.8), 0.4, cornice='lm_beige')
for y, s in ((min(p[1] for p in ring), -1), (max(p[1] for p in ring), 1)):
    slab('lm_sand', -21, min(y - s * 3, y + s * 5), 21, max(y - s * 3, y + s * 5), 21, 28)
    slab('lm_sand', -21, min(y, y + s * 5), -15, max(y, y + s * 5), 0, 21)
    slab('lm_sand', 15, min(y, y + s * 5), 21, max(y, y + s * 5), 0, 21)
    columns(row(-11, y + s * 3.4, 11, y + s * 3.4, 4), 1.2, 21, 1.35, 'lm_beige')
    slab('lm_granite', -24, min(y, y + s * 9), 24, max(y, y + s * 9), 0, 1.2)
dome('lm_blue', 0, 0, 27.5, 8, 6, 'lm_gold')
finish('lm_academy')

# ---------- Акимат города ----------
ring = outline('akimat')
block(ring, 0, 9, 'lm_granite', 'lm_window', 4.4, 4.0, 0.6, 0.62, ('lm_granite', 0.7), 0.5, cornice='lm_white')
block(grow(ring, -3), 9, 30, 'lm_white', 'lm_bronze', 4.1, 2.9, 0.62, 0.66, ('lm_white', 0.75), 1.3, cornice='lm_white')
block(grow(ring, -14), 30, 35, 'lm_white', 'lm_bronze', 4, 3.2, 0.7, 0.6, cornice='lm_white')
y = max(p[1] for p in ring)
slab('lm_white', -30, y - 1, 30, y + 7, 9, 10.6)
columns(row(-28, y + 6, 28, y + 6, 9), 0, 9, 0.6, capital=False)
tube('lm_grey', [(0, 0, 35.8), (0, 0, 49)], (0.25, 0.08), 8, 1)
quad('lm_blue', (0.2, 0, 45), (5.4, 0, 45), (5.4, 0, 48.2), (0.2, 0, 48.2))
quad('lm_blue', (5.4, 0, 45), (0.2, 0, 45), (0.2, 0, 48.2), (5.4, 0, 48.2))
finish('lm_akimat')

# ---------- Башня «Есентай»: стеклянный парус 160 м ----------
T = 46
ring = outline('esentai', T)
block(ring, 0, 14, 'lm_grey', 'lm_curtain', 4.6, 3.2, 0.9, 0.86, None, roof='lm_grey')
xs, ys = [p[0] for p in ring], [p[1] for p in ring]
cx, cy = (min(xs) + max(xs)) / 2, (min(ys) + max(ys)) / 2
a, b = (max(xs) - min(xs)) * 0.34, (max(ys) - min(ys)) * 0.34
low = oval(a, b, 3.2, 40, cx, cy)
top = oval(a * 0.82, b * 0.72, 3.2, 40, cx, cy)
block(low, 14, 146, 'lm_grey', 'lm_curtain', 4.0, 3.4, 0.94, 0.88, ('lm_white', 0.16), 0.3, parapet=0, top_ring=top)
for i in range(40):  # стеклянный венец срезан наискось
    j = (i + 1) % 40
    zi, zj = (152 + (top[k][0] - cx) / a * 7 for k in (i, j))
    quad('lm_curtain', (*top[i], 146), (*top[j], 146), (*top[j], zj), (*top[i], zi), 0.9)
    quad('lm_curtain', (*top[j], 146), (*top[i], 146), (*top[i], zi), (*top[j], zj), 0.9)
finish('lm_esentai', T)

# ---------- Almaty Towers: две стеклянные башни ----------
ring = outline('towers')
block(ring, 0, 13, 'lm_white', 'lm_curtain', 4.3, 3.6, 0.84, 0.74, ('lm_white', 0.4), 0.3)
for s in (-1, 1):
    plan = rect(s * 27 - 15, -21, s * 27 + 15, 21)
    plan = [(x, y) for x, y in oval(15.5, 22, 5, 32, s * 27, 0)]
    block(plan, 13, 92, 'lm_grey', 'lm_curtain', 3.7, 3.0, 0.9, 0.84, ('lm_white', 0.22), 0.35, parapet=0, roof='lm_grey')
    for i in range(32):
        j = (i + 1) % 32
        zi, zj = (97 + s * (plan[k][0] - s * 27) * -0.35 for k in (i, j))
        quad('lm_white', (*plan[i], 92), (*plan[j], 92), (*plan[j], zj), (*plan[i], zi))
        quad('lm_grey', (*plan[j], 92), (*plan[i], 92), (*plan[i], zi), (*plan[j], zj))
    tube('lm_grey', [(s * 27, 0, 92), (s * 27, 0, 116)], (0.5, 0.1), 8, 1)
slab('lm_curtain', -12, -5, 12, 5, 40, 47)
finish('lm_towers')

# ---------- Нурлы Тау: гранёные стеклянные башни вдоль Аль-Фараби ----------
for name in ('nurly_a', 'nurly_b'):
    ring = outline(name)
    block(ring, 0, 9, 'lm_grey', 'lm_curtain', 4.4, 4, 0.86, 0.8, ('lm_white', 0.3), 0.3)
    xs, ys = [p[0] for p in ring], [p[1] for p in ring]
    x0, x1, y0, y1 = min(xs), max(xs), min(ys), max(ys)

    def room(x, y):
        """Расстояние от точки внутри контура до ближайшей стены; снаружи — 0."""
        inside, near = False, 1e9
        for (ax, ay), (bx, by) in zip(ring, ring[1:] + ring[:1]):
            if (ay > y) != (by > y) and x < (bx - ax) * (y - ay) / (by - ay) + ax:
                inside = not inside
            t = max(0, min(1, ((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / ((bx - ax) ** 2 + (by - ay) ** 2)))
            near = min(near, math.hypot(x - ax - (bx - ax) * t, y - ay - (by - ay) * t))
        return near if inside else 0
    # башни стоят там, где комплекс шире всего
    spots, chosen = sorted(((room(x0 + i * 2, y0 + k * 2), x0 + i * 2, y0 + k * 2) for i in range(int((x1 - x0) / 2)) for k in range(int((y1 - y0) / 2))), reverse=True), []
    for free, x, y in spots:
        if free > 6 and all(math.hypot(x - a, y - b) > 34 for a, b in chosen):
            chosen.append((x, y))
    for n, (cx, cy) in enumerate(chosen):
        h, w, d = 46 + (n * 17) % 34, 11, 11
        lean = 5 if n % 2 else -5
        plan = [(cx - w, cy - d + 4), (cx - w + 4, cy - d), (cx + w - 4, cy - d), (cx + w, cy - d + 4), (cx + w, cy + d - 4), (cx + w - 4, cy + d), (cx - w + 4, cy + d), (cx - w, cy + d - 4)]
        peak = [(cx + (x - cx) * 0.8 + lean * 0.4, cy + (y - cy) * 0.7) for x, y in plan]
        block(plan, 9, h, 'lm_grey', 'lm_curtain', 3.8, 3.1, 0.94, 0.88, ('lm_grey', 0.14), 0.15, parapet=0, roof='lm_grey', top_ring=peak)
        for i in range(8):
            j = (i + 1) % 8
            zi, zj = (h + 7 + (peak[k][0] - cx) * 0.7 * (1 if n % 2 else -1) for k in (i, j))
            quad('lm_curtain', (*peak[i], h), (*peak[j], h), (*peak[j], zj), (*peak[i], zi), 0.2)
            quad('lm_curtain', (*peak[j], h), (*peak[i], h), (*peak[i], zi), (*peak[j], zj), 0.2)
    finish(f'lm_{name}')

# ---------- вокзал Алматы-2 ----------
ring = outline('station')
block(ring, 0, 13, 'lm_beige', 'lm_window', 6, 4.2, 0.42, 0.66, ('lm_white', 0.8), 0.45, cornice='lm_white')
block(rect(-22, -14, 26, 12), 13, 23, 'lm_beige', 'lm_window', 9, 5, 0.42, 0.7, ('lm_white', 1.0), 0.6, cornice='lm_white')
y = min(p[1] for p in ring if -22 < p[0] < 30)
columns(row(-18, y - 3, 22, y - 3, 8), 0.8, 14, 0.95)
slab('lm_white', -21, y - 5, 25, y + 2, 14, 16.4)
gable('lm_beige', -21, 25, y - 5, 16.4, 5.4, 7)
slab('lm_granite', -24, y - 7, 28, y + 2, 0, 0.8)
tube('lm_gold', [(2, 0, 23.8), (2, 0, 38)], (0.5, 0.06), 8, 1)
finish('lm_station')

# ---------- бани «Арасан»: гладкие стены и ряд куполов ----------
ring = outline('arasan')
block(ring, 0, 13, 'lm_concrete', 'lm_bronze', 6, 5.6, 0.22, 0.7, ('lm_sand', 1.1), 0.6, cornice='lm_sand', roof='lm_concrete')
for x, y, r in ((-14, 36, 11), (18, 22, 13), (-16, 6, 10), (24, -18, 9), (-22, -28, 9)):
    block(oval(r, r, 2, 20, x, y), 13, 17, 'lm_concrete', 'lm_bronze', 4, 3.4, 0.4, 0.6, ('lm_sand', 0.5), 0.3, parapet=0, roof='lm_concrete')
    dome('lm_grey', x, y, 17, r * 0.98, r * 0.62, 'lm_gold')
    ball('lm_gold', 0.6, (x, y, 17.4 + r * 0.62), (1, 1, 1.6), 2)
finish('lm_arasan')

# ---------- театр имени Ауэзова: белый куб с высоким порталом ----------
ring = outline('auezov')
block(ring, 0, 12, 'lm_white', 'lm_window', 5.6, 4.6, 0.5, 0.6, ('lm_white', 0.9), 0.8, cornice='lm_sand')
block(grow(ring, -7), 12, 27, 'lm_white', None, cornice='lm_sand')
y0, y1 = min(p[1] for p in ring), max(p[1] for p in ring)
slab('lm_white', -30, y1 - 6, 30, y1 + 6, 17, 27)
slab('lm_sand', -30.4, y1 + 5.6, 30.4, y1 + 6.4, 17.6, 18.6)
for i in range(13):
    x = -29 + i * 58 / 12
    rbox('lm_white', (0.7, 1.4, 16.2), (x, y1 + 5, 8.9), 0.0)
for i in range(10):  # узор «қошқар мүйіз» по фризу
    x = -26 + i * 52 / 9
    for s in (-1, 1):
        tube('lm_gold', [(x, y1 + 6.1, 20), (x + s * 0.9, y1 + 6.1, 22.6), (x + s * 1.9, y1 + 6.1, 22.8), (x + s * 1.8, y1 + 6.1, 21.6), (x + s * 1.2, y1 + 6.1, 21.8)], 0.16, 5, 3)
steps(-34, y1 - 2, 34, y1 + 13, 5, 1.0)
finish('lm_auezov')

# ---------- Центральный государственный музей: длинный белый корпус и синие купола ----------
ring = outline('museum')
block(ring, 0, 15, 'lm_white', 'lm_window', 6.6, 4.8, 0.34, 0.7, ('lm_sand', 0.7), 0.6, cornice='lm_white')
block(rect(-15, -15, 15, 15), 15, 22, 'lm_white', 'lm_window', 6, 5, 0.3, 0.66, ('lm_sand', 0.6), 0.4, cornice='lm_white')
dome('lm_blue', 0, 0, 22.4, 12.5, 9.5, 'lm_gold')
for y in (-42, 42):
    block(oval(9.5, 9.5, 2, 24, 1, y), 15, 18, 'lm_white', None, cornice='lm_white')
    dome('lm_blue', 1, y, 18.4, 9, 7, 'lm_gold')
x = max(p[0] for p in ring if abs(p[1]) < 20)
slab('lm_white', x - 2, -11, x + 6, 11, 0, 18)
quad('lm_curtain', (x + 6.1, -6, 0.5), (x + 6.1, 6, 0.5), (x + 6.1, 6, 11), (x + 6.1, -6, 11), 0.9)
quad('lm_curtain', (x + 6.1, -6, 11), (x + 6.1, 6, 11), (x + 6.1, 0, 15.6), (x + 6.1, 0, 15.6), 0.9)
finish('lm_museum')

# ---------- цирк: круглый шатёр ----------
block(oval(31, 31, 2, 48), 0, 9, 'lm_white', 'lm_curtain', 8, 4, 0.72, 0.8, ('lm_white', 0.8), 1.4, cornice='lm_gold')
block(oval(24, 24, 2, 48), 9, 15, 'lm_white', 'lm_window', 6, 3.2, 0.5, 0.5, ('lm_white', 0.5), 0.6, parapet=0)
lathe('lm_white', [(26.5, 15), (26.5, 16.4), (20, 20.5), (11, 25), (5, 27.6), (5, 30)], (0, 0, 0), 48)
for i in range(24):
    a = i / 24 * 2 * math.pi
    tube('lm_gold' if i % 2 else 'lm_red', [(math.cos(a) * r, math.sin(a) * r, z) for r, z in ((26.6, 16.6), (20, 20.8), (11, 25.3), (5, 27.9))], 0.4, 5, 1)
lathe('lm_gold', [(5.2, 30), (3, 32), (0.6, 33.4), (0.25, 38)], (0, 0, 0), 24)
finish('lm_circus')

# ---------- Монумент Независимости: стела с крылатым барсом ----------
for r, z in ((7, 0.5), (6, 1.0), (5, 1.5)):
    lathe('lm_granite', [(r, z - 0.5), (r, z), (0, z)], (0, 0, 0), 32)
rbox('lm_granite', (4, 4, 3.2), (0, 0, 3.1), 0.1)
lathe('lm_sand', [(1.5, 4.7), (1.3, 5.4), (0.95, 23), (1.35, 23.6), (1.35, 24.2), (0, 24.2)], (0, 0, 0), 12)
ball('lm_gold', 0.9, (0, 0, 25.3), (0.55, 1.5, 0.62), 3)
ball('lm_gold', 0.42, (0, -1.5, 25.8), (0.9, 1.1, 0.95), 2)
for s in (-1, 1):
    for y in (-0.9, 0.9):
        tube('lm_gold', [(s * 0.3, y, 25.1), (s * 0.32, y - 0.15, 24.6), (s * 0.32, y - 0.1, 24.2)], (0.17, 0.12), 8, 2)
    tube('lm_gold', [(s * 0.3, -0.2, 25.6), (s * 1.0, 0.2, 26.7), (s * 1.5, 0.9, 27.6)], (0.3, 0.05), 8, 3)
tube('lm_gold', [(0, 1.2, 25.4), (0, 2.0, 25.6), (0, 2.3, 26.4)], (0.12, 0.05), 8, 3)
tube('lm_gold', [(0, 0, 25.8), (0, 0, 26.8)], (0.32, 0.2), 10, 2)
ball('lm_gold', 0.24, (0, 0, 27.05), (1, 1, 1.1), 2)
lathe('lm_gold', [(0.26, 27.1), (0.03, 28.2)], (0, 0, 0), 12)
finish('lm_monument')

if __name__ == '__main__':
    bpy.ops.export_scene.gltf(filepath=str(OUT), export_format='GLB', export_yup=True, export_apply=True, export_animations=False)
    print('saved', OUT, OUT.stat().st_size)
