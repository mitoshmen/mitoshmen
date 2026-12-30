"""Event Bar изнутри: барная стойка, сцена, мягкая зона, столы, фотозона, люстры. Нужен bpy.
  python tools/build_eventbar.py [куда.glb] [части через запятую], потом сжать: node pack_models.mjs eventbar.glb public/models/eventbar.glb
Координаты: x — вправо, y — вглубь зала, вход у y = 0, метры настоящие. План для игры — public/js/places/eventbar-plan.js."""
import math
import random
import sys
from pathlib import Path

import bpy
import bmesh
from mathutils import Matrix, Vector

from kit3d import MATS, PARTS, ball, finish, lathe, mat, obj_from, rbox, tube

OUT = Path(sys.argv[1]) if len(sys.argv) > 1 else Path(__file__).resolve().parent.parent / 'public' / 'models' / 'eventbar.glb'
W, D, H = 11.0, 18.0, 5.6  # половина ширины, глубина, потолок
rnd = random.Random(11)
for name, color, *more in (
    ('brick', (112, 62, 46), 0.9), ('brick_b', (92, 50, 38), 0.9), ('mortar', (62, 42, 36), 0.95), ('oak', (138, 90, 52), 0.5), ('oak_b', (118, 74, 42), 0.5), ('walnut', (72, 44, 28), 0.5), ('black', (24, 24, 27), 0.6),
    ('ceiling', (34, 31, 32), 0.95), ('green', (22, 74, 58), 0.95), ('green_b', (30, 92, 72), 0.95), ('wine', (110, 22, 40), 0.95), ('sand', (196, 172, 138), 0.95), ('cream', (232, 222, 204), 0.9), ('carpet', (58, 34, 40), 1.0),
    ('gold', (214, 168, 88), 0.24, 0.9), ('steel', (180, 184, 190), 0.25, 0.9), ('marble_black', (30, 31, 34), 0.12), ('lacquer', (12, 12, 15), 0.08), ('ivory', (240, 236, 224), 0.4), ('mirror', (150, 150, 156), 0.05, 1.0),
    ('leaf', (44, 96, 56), 0.7), ('leaf_b', (88, 132, 70), 0.7), ('pampas', (226, 204, 170), 0.98), ('rose', (222, 128, 138), 0.9), ('rose_b', (244, 214, 208), 0.9), ('paper', (244, 238, 224), 0.9),
    ('liquor_a', (178, 92, 28), 0.3), ('liquor_b', (52, 108, 62), 0.3), ('liquor_c', (150, 30, 38), 0.3), ('liquor_d', (206, 214, 218), 0.3), ('liquor_e', (40, 74, 132), 0.3),
    ('glass', (210, 226, 232), 0.05, 0.1, 0, 0.18), ('glow_warm', (255, 206, 140), 0.5), ('glow_gold', (255, 184, 92), 0.5), ('glow_onyx', (238, 158, 82), 0.5), ('glow_neon', (255, 104, 128), 0.5), ('glow_green', (92, 240, 180), 0.5),
    ('glow_wall', (62, 26, 74), 0.5), ('glow_spot', (255, 240, 214), 0.5)):
    mat(name, color, *more)


class place:
    """Построенное внутри блока поворачивается и встаёт на место; «вперёд» у вещи — минус Y."""
    def __init__(self, x, y, turn=0, z=0):
        self.m = Matrix.Translation((x, y, z)) @ Matrix.Rotation(math.radians(turn), 4, 'Z')

    def __enter__(self):
        self.n = len(PARTS)

    def __exit__(self, *_):
        for o in PARTS[self.n:]:
            o.data.transform(self.m)


def sheet(material, pts, face):
    """Плоскость, разбитая на клетки около 0,8 м: мягким теням нужны вершины."""
    a, b, d = Vector(pts[0]), Vector(pts[1]) - Vector(pts[0]), Vector(pts[2]) - Vector(pts[0])
    n, m = max(1, round(b.length / 0.8)), max(1, round(d.length / 0.8))
    bm = bmesh.new()
    g = [[bm.verts.new(a + b * i / n + d * j / m) for j in range(m + 1)] for i in range(n + 1)]
    for i in range(n):
        for j in range(m):
            f = bm.faces.new((g[i][j], g[i + 1][j], g[i + 1][j + 1], g[i][j + 1]))
            f.normal_update()
            if f.normal.dot(Vector(face)) < 0:
                f.normal_flip()
    raw(bm, material)


def raw(bm, material):
    me = bpy.data.meshes.new('m')
    bm.to_mesh(me)
    bm.free()
    me.materials.append(MATS[material])
    o = bpy.data.objects.new('o', me)
    bpy.context.collection.objects.link(o)
    PARTS.append(o)


def bricks(ax, ay, bx, by, z1, holes=()):
    """Кирпичная стена: швы — подложка, кирпичи — плоские плитки двух цветов чуть впереди. Комната слева от направления a → b."""
    a, b = Vector((ax, ay, 0)), Vector((bx, by, 0))
    u = (b - a).normalized()
    n = Vector((-u.y, u.x, 0))
    long = (b - a).length
    sheet('mortar', (a, b, a + Vector((0, 0, z1))), n)
    layers = {'brick': bmesh.new(), 'brick_b': bmesh.new()}
    h, w = 0.2, 0.62  # крупная кладка: мелкую телефон не вытянет
    for r in range(int(z1 / h)):
        s = -w / 2 if r % 2 else 0.0
        while s < long:
            s0, s1, z = max(s + 0.012, 0), min(s + w - 0.012, long), r * h
            s += w
            if s1 - s0 < 0.05 or any(s1 > p and s0 < q and z + h > lo and z < hi for p, q, lo, hi in holes):
                continue
            bm = layers['brick_b' if rnd.random() < 0.34 else 'brick']
            out = n * rnd.uniform(0.012, 0.03)
            f = bm.faces.new([bm.verts.new(a + u * p + out + Vector((0, 0, q))) for p, q in ((s0, z + 0.012), (s1, z + 0.012), (s1, z + h - 0.012), (s0, z + h - 0.012))])
            f.normal_update()
            if f.normal.dot(n) < 0:
                f.normal_flip()
    for k, bm in layers.items():
        raw(bm, k)


def words(text, size, loc, material, turn=0, depth=0.02):
    curve = bpy.data.curves.new('t', 'FONT')
    curve.body, curve.size, curve.extrude, curve.resolution_u = text, size, depth, 3
    curve.align_x, curve.align_y = 'CENTER', 'CENTER'
    o = bpy.data.objects.new('t', curve)
    bpy.context.collection.objects.link(o)
    bpy.context.view_layer.update()
    me = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    bpy.data.objects.remove(o)
    me.transform(Matrix.Translation(loc) @ Matrix.Rotation(math.radians(turn), 4, 'Z') @ Matrix.Rotation(math.pi / 2, 4, 'X'))
    me.materials.clear()
    me.materials.append(MATS[material])
    out = bpy.data.objects.new('t', me)
    bpy.context.collection.objects.link(out)
    PARTS.append(out)


def curtain(material, x0, x1, y, z0, z1, waves, deep=0.09):
    bm = bmesh.new()
    n = waves * 6
    rows = [[bm.verts.new((x0 + (x1 - x0) * i / n, y + math.sin(i / 6 * math.tau) * deep * (1.0 if z == z0 else 0.7), z)) for i in range(n + 1)] for z in (z0, (z0 + z1) / 2, z1)]
    for p, q in zip(rows, rows[1:]):
        for i in range(n):
            f = bm.faces.new((p[i], p[i + 1], q[i + 1], q[i]))
            f.normal_update()
            if f.normal.y > 0:
                f.normal_flip()
            f.smooth = True
    raw(bm, material)


# ---------- зал ----------
def room():
    # паркет ёлочкой
    a, b = bmesh.new(), bmesh.new()
    n = 28
    wide, tall = 2 * W / n, 0.2
    for i in range(n):  # планка — параллелограмм, соседний ряд смотрит в другую сторону: щелей не остаётся
        x = -W + i * wide
        up = wide if i % 2 else -wide
        for j in range(-5, int(D / tall) + 5):
            y = j * tall + (0 if i % 2 else wide)
            bm = a if (i + j) % 2 else b
            f = bm.faces.new([bm.verts.new((p, min(max(q, 0), D), 0.004)) for p, q in ((x + 0.004, y + 0.004), (x + wide - 0.004, y + up + 0.004), (x + wide - 0.004, y + up + tall - 0.004), (x + 0.004, y + tall - 0.004))])
            f.normal_update()
            if f.normal.z < 0:
                f.normal_flip()
    for bm in (a, b):
        bmesh.ops.dissolve_degenerate(bm, dist=0.0005, edges=bm.edges)
    raw(a, 'oak')
    raw(b, 'oak_b')
    sheet('walnut', ((-W, 0, 0), (W, 0, 0), (-W, D, 0)), (0, 0, 1))
    sheet('ceiling', ((-W, 0, H), (W, 0, H), (-W, D, H)), (0, 0, -1))
    for y in (2.4, 6.0, 9.6, 13.2):  # балки
        rbox('walnut', (2 * W, 0.28, 0.34), (0, y, H - 0.17), 0.02)
    for x in (-6.5, 6.5):
        tube('black', [(x, 0.2, H - 0.55), (x, D - 0.2, H - 0.55)], 0.13, 10, 1)
    bricks(W, 0, W, D, H)
    bricks(-W, D, -W, 0, H)
    bricks(W, D, -W, D, H)
    bricks(-W, 0, -1.6, 0, H)
    bricks(1.6, 0, W, 0, H)
    bricks(-1.6, 0.0, 1.6, 0.0, 0.01)
    rbox('brick', (3.2, 0.3, H - 3.1), (0, -0.15, 3.1 + (H - 3.1) / 2), 0.02)
    # вход: дубовые двери с латунью
    for s in (-1, 1):
        rbox('walnut', (1.5, 0.09, 2.95), (s * 0.77, -0.06, 1.5), 0.02)
        for z0, z1 in ((0.25, 1.15), (1.35, 2.75)):
            rbox('green', (1.14, 0.03, z1 - z0), (s * 0.77, 0.0, (z0 + z1) / 2), 0.02)
        tube('gold', [(s * 0.13, 0.12, 0.95), (s * 0.13, 0.12, 1.75)], 0.022, 8, 1)
        rbox('gold', (0.12, 0.2, 3.1), (s * 1.6, 0.02, 1.55), 0.02)
    rbox('gold', (3.32, 0.2, 0.12), (0, 0.02, 3.08), 0.02)
    # панели внизу стен и латунный кант
    for x, s in ((-W, 1), (W, -1)):
        rbox('green', (0.06, D, 1.15), (x + s * 0.05, D / 2, 0.58), 0.01)
        rbox('gold', (0.09, D, 0.05), (x + s * 0.06, D / 2, 1.18), 0.01)
        for k in range(12):
            rbox('green_b', (0.03, 1.1, 0.78), (x + s * 0.09, 0.95 + k * 1.47, 0.6), 0.012)
    for s in (-1, 1):
        rbox('green', (W - 1.7, 0.06, 1.15), (s * (W + 1.7) / 2, 0.05, 0.58), 0.01)
        rbox('gold', (W - 1.7, 0.09, 0.05), (s * (W + 1.7) / 2, 0.06, 1.18), 0.01)
    # арочные зеркала-окна на правой стене и бра между ними
    for k in range(4):
        with place(W - 0.06, 2.6 + k * 3.1, -90):
            arch(0, 0, 1.7, 1.5, 4.5, 'mirror' if k % 2 else 'glow_wall')
            sconce(1.55, 0.02, 2.6)


def arch(x, y, w, z0, z1, m):
    r, n = w / 2, 16
    top = z1 - r
    curve = [(x + math.cos(math.pi * i / n) * r, top + math.sin(math.pi * i / n) * r) for i in range(n + 1)]
    bm = bmesh.new()
    f = bm.faces.new([bm.verts.new((a, y - 0.03, b)) for a, b in [(x + r, z0), *curve, (x - r, z0)]])
    f.normal_update()
    if f.normal.y > 0:
        f.normal_flip()
    raw(bm, m)
    ring = [(x + r, z0), *curve, (x - r, z0), (x + r, z0)]
    for (a, b), (c, d) in zip(ring, ring[1:]):
        tube('gold', [(a, y - 0.04, b), (c, y - 0.04, d)], 0.04, 6, 1)


def sconce(x, y, z):
    lathe('gold', [(0.09, 0), (0.09, 0.03), (0.02, 0.05)], (x, y, z), 12, rot=(math.pi / 2, 0, 0))
    tube('gold', [(x, y - 0.04, z), (x, y - 0.15, z - 0.02), (x, y - 0.17, z + 0.1)], 0.014, 6, 4)
    lathe('glow_warm', [(0.07, 0.1), (0.11, 0.3)], (x, y - 0.17, z), 14, caps=False)
    lathe('glow_warm', [(0.0, 0.12), (0.06, 0.12)], (x, y - 0.17, z), 14)


# ---------- бар вдоль левой стены ----------
def bar():
    x, y0, y1 = -W, 4.4, 13.4
    mid, long = (y0 + y1) / 2, y1 - y0
    # стойка: чёрный мрамор с подсвеченным ониксом, латунная рейка для ног
    rbox('lacquer', (0.62, long, 1.06), (x + 2.15, mid, 0.53), 0.03)
    for k in range(9):
        rbox('glow_onyx', (0.03, 0.8, 0.62), (x + 2.47, y0 + 0.5 + k, 0.6), 0.02)
        rbox('gold', (0.05, 0.045, 0.98), (x + 2.485, y0 + k, 0.52), 0.01)
    rbox('gold', (0.05, 0.045, 0.98), (x + 2.485, y1, 0.52), 0.01)
    rbox('marble_black', (0.98, long + 0.3, 0.07), (x + 2.2, mid, 1.12), 0.02, 2)
    rbox('gold', (0.02, long + 0.32, 0.03), (x + 2.7, mid, 1.12), 0.005)
    tube('gold', [(x + 2.68, y0, 0.2), (x + 2.68, y1, 0.2)], 0.03, 8, 1)
    # задняя стенка: рабочий стол, светящиеся арки с полками
    rbox('walnut', (0.62, long, 0.95), (x + 0.36, mid, 0.475), 0.02)
    rbox('marble_black', (0.68, long, 0.05), (x + 0.38, mid, 0.97), 0.01)
    rbox('walnut', (0.14, long + 0.3, 3.4), (x + 0.1, mid, 2.65), 0.02)
    for k in range(3):
        with place(x + 0.2, y0 + 1.5 + k * 3, 90):
            arch(0, 0, 2.7, 1.12, 4.15, 'glow_onyx')
            for z in (1.55, 2.12, 2.69):
                rbox('glass', (2.6, 0.26, 0.025), (0, -0.16, z), 0.005)
                rbox('gold', (2.6, 0.02, 0.03), (0, -0.29, z), 0.004)
                i = -1.16
                while i < 1.2:
                    bottle(i, -0.16, z + 0.013)
                    i += rnd.uniform(0.15, 0.2)
    words('EVENT BAR', 0.62, (x + 0.3, mid, 4.72), 'glow_gold', 90)
    # подвесная полка с бокалами
    for yy in (y0 + 0.5, mid, y1 - 0.5):
        tube('gold', [(x + 2.1, yy, H), (x + 2.1, yy, 2.55)], 0.018, 6, 1)
    for dx in (-0.18, 0.18):
        tube('gold', [(x + 2.1 + dx, y0 + 0.3, 2.55), (x + 2.1 + dx, y1 - 0.3, 2.55)], 0.018, 6, 1)
    for k in range(26):
        lathe('glass', [(0.045, 0.0), (0.006, -0.01), (0.006, -0.09), (0.042, -0.13), (0.036, -0.2)], (x + 2.1 + (-0.18 if k % 2 else 0.18), y0 + 0.5 + k * 0.32, 2.53), 8, caps=False)
    for k in range(6):  # лампы над стойкой
        pendant(x + 2.5, y0 + 0.75 + k * 1.5, 2.95)
    # краны, шейкеры, вазочка, касса
    for yy in (6.4, 6.62, 6.84):
        lathe('gold', [(0.045, 0), (0.045, 0.32), (0.06, 0.36), (0.0, 0.4)], (x + 2.02, yy, 1.155), 10)
        tube('gold', [(x + 2.02, yy, 1.42), (x + 1.9, yy, 1.42), (x + 1.88, yy, 1.34)], 0.014, 6, 3)
        rbox('black', (0.035, 0.05, 0.16), (x + 2.02, yy, 1.62), 0.01)
    for yy in (8.6, 11.9):
        lathe('steel', [(0.04, 0), (0.055, 0.15), (0.035, 0.2), (0.02, 0.25), (0.0, 0.26)], (x + 2.0, yy, 1.155), 14)
        lathe('steel', [(0.11, 0), (0.13, 0.2), (0.12, 0.2), (0.1, 0.02)], (x + 1.98, yy + 0.4, 1.155), 16)
    rbox('black', (0.05, 0.36, 0.24), (x + 1.95, 12.8, 1.33), 0.01, rot=(0, -0.3, 0))
    for k, yy in enumerate((5.2, 7.6, 9.7, 10.9)):
        drink(x + 2.35, yy, 1.155, k)


def bottle(x, y, z):
    h, r, m = rnd.uniform(0.26, 0.36), rnd.uniform(0.034, 0.045), rnd.choice(('liquor_a', 'liquor_b', 'liquor_c', 'liquor_d', 'liquor_e'))
    lathe(m, [(r, 0), (r, h * 0.62), (r * 0.36, h * 0.78), (r * 0.34, h)], (x, y, z), 6)
    lathe('gold' if rnd.random() < 0.5 else 'black', [(r * 0.42, h * 0.94), (r * 0.42, h * 1.05), (0, h * 1.05)], (x, y, z), 6)
    lathe('paper', [(r * 1.03, h * 0.18), (r * 1.03, h * 0.45)], (x, y, z), 6, caps=False)


def drink(x, y, z, kind):
    if kind % 2:
        lathe('glass', [(0.036, 0.002), (0.004, 0.008), (0.004, 0.1), (0.055, 0.17)], (x, y, z), 12, caps=False)
        lathe(('liquor_a', 'liquor_c')[kind // 2 % 2], [(0.0, 0.112), (0.043, 0.153), (0.0, 0.153)], (x, y, z), 12)
    else:
        lathe('glass', [(0.034, 0.0), (0.04, 0.14)], (x, y, z), 12, caps=False)
        lathe(('liquor_b', 'liquor_a')[kind // 2 % 2], [(0.031, 0.006), (0.036, 0.11), (0.0, 0.11)], (x, y, z), 12)
        tube('gold', [(x, y, z + 0.02), (x + 0.03, y, z + 0.2)], 0.004, 5, 1)


def pendant(x, y, z):
    tube('black', [(x, y, H), (x, y, z + 0.26)], 0.008, 4, 1)
    lathe('gold', [(0.02, 0.28), (0.05, 0.24), (0.17, 0.02), (0.165, 0.02), (0.045, 0.22)], (x, y, z), 18, caps=False)
    ball('glow_warm', 0.065, (x, y, z + 0.07), sub=2)


def stool(x, y, turn=0):
    with place(x, y, turn):
        lathe('gold', [(0.23, 0), (0.23, 0.02), (0.04, 0.05), (0.03, 0.72)], (0, 0, 0), 16)
        tube('gold', [(0.17 * math.cos(a), 0.17 * math.sin(a), 0.3) for a in (i / 12 * math.tau for i in range(13))], 0.012, 6, 1)
        lathe('green', [(0.0, 0.7), (0.19, 0.7), (0.21, 0.75), (0.2, 0.81), (0.0, 0.83)], (0, 0, 0), 18)
        rbox('green', (0.36, 0.06, 0.24), (0, 0.18, 0.95), 0.03, 2, (-0.12, 0, 0))


# ---------- сцена в глубине ----------
def stage():
    y0, y1 = 14.3, D
    rbox('walnut', (11.6, y1 - y0, 0.42), (0, (y0 + y1) / 2, 0.21), 0.03)
    rbox('gold', (11.64, 0.05, 0.05), (0, y0 - 0.01, 0.4), 0.01)
    rbox('glow_gold', (11.4, 0.03, 0.05), (0, y0 - 0.015, 0.3), 0.005)
    for k in range(2):
        rbox('walnut', (2.2, 0.34, 0.14 + 0.14 * k), (0, y0 - 0.5 + 0.33 * k, 0.07 + 0.07 * k), 0.015)
    rbox('glow_wall', (6.6, 0.06, 3.2), (0, y1 - 0.1, 2.35), 0.02)
    for s in (-1, 1):
        curtain('wine', s * 3.35, s * 5.7, y1 - 0.3, 0.42, H - 0.1, 9)
        rbox('gold', (0.07, 0.12, 3.3), (s * 3.34, y1 - 0.14, 2.35), 0.02)
        with place(s * 5.15, 15.2, s * 24):  # колонки
            rbox('black', (0.62, 0.55, 1.5), (0, 0, 1.17), 0.03)
            for z, r in ((0.92, 0.23), (1.55, 0.13)):
                lathe('steel', [(r, 0), (r * 0.9, 0.02), (r * 0.3, 0.0)], (0, -0.28, z), 18, rot=(math.pi / 2, 0, 0))
    for z in (0.74, 3.96):
        rbox('gold', (6.75, 0.12, 0.07), (0, y1 - 0.14, z), 0.02)
    # неон: шанырак с лучами, на его фоне фотографируются
    c = (0, y1 - 0.2, 2.5)
    for r, t in ((1.15, 0.035), (0.8, 0.022)):
        tube('glow_neon', [(c[0] + math.cos(a) * r, c[1], c[2] + math.sin(a) * r) for a in (i / 40 * math.tau for i in range(41))], t, 6, 1)
    for o in (-0.17, 0, 0.17):
        h = math.sqrt(0.8 ** 2 - o ** 2)
        tube('glow_gold', [(c[0] + o, c[1], c[2] - h), (c[0] + o, c[1], c[2]), (c[0] + o, c[1], c[2] + h)], 0.018, 5, 3)
        tube('glow_gold', [(c[0] - h, c[1], c[2] + o), (c[0], c[1], c[2] + o), (c[0] + h, c[1], c[2] + o)], 0.018, 5, 3)
    for i in range(20):
        a = i / 20 * math.tau
        tube('glow_neon', [(c[0] + math.cos(a) * 1.25, c[1], c[2] + math.sin(a) * 1.25), (c[0] + math.cos(a) * (1.5 if i % 2 else 1.42), c[1], c[2] + math.sin(a) * (1.5 if i % 2 else 1.42))], 0.016, 5, 1)
    # рояль
    with place(-2.7, 15.7, 20, 0.42):
        shape = [(-0.75, -0.7), (0.75, -0.7), (0.76, 0.2), (0.6, 0.75), (0.25, 0.95), (-0.05, 1.25), (-0.45, 1.35), (-0.75, 1.1)]
        slab('lacquer', shape, 0.62, 0.95)
        with place(0, 0, 0):
            lid = [(-0.75, 0), (0.75, 0), (0.75, 0.9), (0.55, 1.35), (-0.1, 1.7), (-0.75, 1.55)]
            bm = bmesh.new()
            lay = lambda t: [bm.verts.new((-0.75 + (a + 0.75) * 0.5, b - 0.28, 0.98 + t + (a + 0.75) * 0.86)) for a, b in lid]
            p, q = lay(0), lay(0.025)
            bm.faces.new(p), bm.faces.new(q)
            for i in range(len(p)):
                j = (i + 1) % len(p)
                bm.faces.new((p[i], p[j], q[j], q[i]))
            obj_from(bm, 'lacquer', False)
        rbox('ivory', (1.3, 0.16, 0.03), (0, -0.76, 0.72), 0.004)
        for i in range(36):
            if i % 7 not in (2, 6):
                rbox('black', (0.018, 0.1, 0.025), (-0.62 + i * 0.036, -0.73, 0.745), 0.002)
        rbox('lacquer', (1.5, 0.24, 0.06), (0, -0.76, 0.67), 0.01)
        for x, y in ((-0.6, -0.5), (0.6, -0.5), (-0.35, 0.95)):
            tube('lacquer', [(x, y, 0.62), (x, y, 0.05)], 0.05, 8, 1)
        rbox('lacquer', (0.8, 0.34, 0.09), (0, -1.35, 0.45), 0.03)
        for x in (-0.34, 0.34):
            tube('lacquer', [(x, -1.35, 0.42), (x, -1.35, 0.0)], 0.03, 6, 1)
    # микрофон, домбыра на подставке, кубыз
    lathe('black', [(0.16, 0), (0.16, 0.02), (0.012, 0.04), (0.012, 1.45)], (0.6, 14.95, 0.42), 14)
    lathe('steel', [(0.0, -0.05), (0.03, -0.03), (0.035, 0.03), (0.0, 0.06)], (0.6, 14.92, 1.93), 12, rot=(0.5, 0, 0))
    with place(2.7, 16.1, -14, 0.42):
        ball('oak', 0.2, (0, 0, 0.5), (0.8, 0.42, 1.2), 3, (-0.2, 0, 0))
        tube('walnut', [(0, 0.04, 0.68), (0, 0.24, 1.45)], (0.022, 0.016), 6, 1)
        rbox('walnut', (0.06, 0.03, 0.14), (0, 0.27, 1.5), 0.01, rot=(-0.25, 0, 0))
        for s in (-1, 1):
            tube('black', [(s * 0.18, -0.12, 0), (s * 0.12, -0.02, 0.3), (0, 0.16, 0.95)], 0.013, 5, 2)
    for x, m in ((-4.4, 'rose'), (4.4, 'rose_b')):
        pampas(x, 17.0, 0.42, 1.0)
    # рампа с прожекторами
    for s in (0, 0.28):
        tube('black', [(-5.4, 13.9 + s, H - 0.5), (5.4, 13.9 + s, H - 0.5)], 0.03, 6, 1)
    for k in range(15):
        tube('black', [(-5.4 + k * 0.72, 13.9 + (k % 2) * 0.28, H - 0.5), (-4.68 + k * 0.72, 14.18 - (k % 2) * 0.28, H - 0.5)], 0.014, 4, 1)
    for k in range(6):
        with place(-4.6 + k * 1.84, 14.05, 0, H - 0.72):
            lathe('black', [(0.1, 0.16), (0.12, -0.12), (0.115, -0.13)], (0, 0, 0), 14, rot=(-0.6, 0, 0))
            lathe('glow_spot', [(0.1, -0.125), (0.0, -0.125)], (0, 0, 0), 14, rot=(-0.6, 0, 0))


def slab(material, outline, z0, z1):
    bm = bmesh.new()
    p, q = [bm.verts.new((x, y, z0)) for x, y in outline], [bm.verts.new((x, y, z1)) for x, y in outline]
    bm.faces.new(p), bm.faces.new(q)
    for i in range(len(p)):
        j = (i + 1) % len(p)
        bm.faces.new((p[i], p[j], q[j], q[i]))
    obj_from(bm, material, False)


def pampas(x, y, z, k):
    lathe('gold', [(0.16 * k, 0), (0.24 * k, 0.35 * k), (0.13 * k, 0.62 * k), (0.15 * k, 0.66 * k)], (x, y, z), 18)
    for i in range(13):
        a, lean, h = i * 2.4, 0.1 + (i % 5) * 0.09, (1.35 + (i * 7 % 5) * 0.13) * k
        p = lambda t: (x + math.cos(a) * lean * t * t * 1.6 * k, y + math.sin(a) * lean * t * t * 1.6 * k, z + 0.55 * k + h * t)
        tube('pampas', [p(0), p(0.5), p(0.72)], 0.007, 4, 1)
        tube('pampas', [p(0.6), p(0.75), p(0.88), p(1.0)], (0.062 * k, 0.008), 6, 2)


# ---------- мягкая зона, столы ----------
def sofa(x, y, turn, long, m='green'):
    with place(x, y, turn):
        rbox('black', (long - 0.1, 0.72, 0.12), (0, 0, 0.1), 0.02)
        n = max(2, round(long / 0.85))
        for i in range(n):
            rbox(m, (long / n - 0.02, 0.72, 0.24), (-long / 2 + (i + 0.5) * long / n, -0.02, 0.33), 0.07, 3)
        ribs = max(6, round(long / 0.17))
        for i in range(ribs):  # спинка каннелюрами
            rbox(m, (long / ribs, 0.2, 0.72), (-long / 2 + (i + 0.5) * long / ribs, 0.36, 0.68), 0.075, 3, (-0.1, 0, 0))
        for s in (-1, 1):
            rbox(m, (0.2, 0.78, 0.44), (s * (long / 2 + 0.08), 0.02, 0.44), 0.09, 3)
        rbox('gold', (long + 0.3, 0.02, 0.04), (0, -0.37, 0.18), 0.005)
        for s in (-0.3, 0.32):
            rbox('sand' if s < 0 else 'wine', (0.42, 0.14, 0.4), (long * s, 0.2, 0.62), 0.06, 3, (-0.35, 0.1, 0))


def armchair(x, y, turn, m='wine'):
    with place(x, y, turn):
        lathe(m, [(0.0, 0.2), (0.33, 0.2), (0.37, 0.28), (0.36, 0.42), (0.0, 0.45)], (0, 0, 0), 22)
        for i in range(13):
            a = math.radians(-20 + i * 220 / 12)
            rbox(m, (0.2, 0.13, 0.5), (math.cos(a) * 0.37, math.sin(a) * 0.37, 0.6), 0.05, 2, (0, 0, a + math.pi / 2))
        for a in (0.8, 2.35, 3.9, 5.5):
            tube('gold', [(math.cos(a) * 0.26, math.sin(a) * 0.26, 0.2), (math.cos(a) * 0.31, math.sin(a) * 0.31, 0)], 0.015, 6, 1)


def low_table(x, y, r=0.42):
    lathe('gold', [(0.2, 0), (0.2, 0.02), (0.05, 0.05), (0.05, 0.4)], (x, y, 0), 16)
    lathe('marble_black', [(r, 0.4), (r, 0.44), (0, 0.44)], (x, y, 0), 28)
    lathe('gold', [(r + 0.01, 0.395), (r + 0.01, 0.43)], (x, y, 0), 28, caps=False)
    lathe('glow_warm', [(0.03, 0.45), (0.045, 0.5), (0.0, 0.6)], (x + 0.12, y + 0.12, 0), 10)
    drink(x - 0.16, y + 0.05, 0.44, 1)
    drink(x + 0.08, y - 0.18, 0.44, 0)


def dining(x, y, r=0.62):
    lathe('gold', [(0.34, 0), (0.34, 0.02), (0.07, 0.07), (0.05, 0.72)], (x, y, 0), 20)
    lathe('walnut', [(r, 0.73), (r, 0.77), (0, 0.77)], (x, y, 0), 32)
    for k in range(4):
        a = math.radians(45 + k * 90)
        px, py = x + math.cos(a) * r * 0.68, y + math.sin(a) * r * 0.68
        lathe('cream', [(0.0, 0.775), (0.09, 0.775), (0.14, 0.79), (0.13, 0.79)], (px, py, 0), 18)
        drink(x + math.cos(a + 0.55) * r * 0.6, y + math.sin(a + 0.55) * r * 0.6, 0.77, k)
    lathe('gold', [(0.05, 0.77), (0.02, 0.8), (0.015, 0.98)], (x, y, 0), 10)
    lathe('glow_warm', [(0.05, 1.12), (0.1, 0.96)], (x, y, 0), 16, caps=False)
    for i in range(5):
        a = i * 1.26
        ball('rose' if i % 2 else 'rose_b', 0.045, (x + math.cos(a) * 0.1, y + math.sin(a) * 0.1, 0.81), sub=1)


def chair(x, y, turn):
    with place(x, y, turn):
        rbox('green_b', (0.46, 0.46, 0.09), (0, 0, 0.46), 0.04, 2)
        for i in range(5):
            a = math.radians(38 + i * 26)
            rbox('green_b', (0.13, 0.07, 0.4), (math.cos(a) * 0.25, math.sin(a) * 0.25, 0.72), 0.03, 2, (0, 0, a + math.pi / 2))
        for sx in (-1, 1):
            for sy in (-1, 1):
                tube('gold', [(sx * 0.17, sy * 0.17, 0.44), (sx * 0.21, sy * 0.21, 0)], 0.012, 5, 1)


LOUNGE = ((8.6, 3.2), (8.6, 7.4), (8.6, 11.6))
TABLES = ((-3.6, 11.4), (0.6, 11.4), (4.4, 10.2), (-3.6, 7.6), (0.6, 7.6), (4.4, 5.6), (-3.6, 3.8))


def stamp(fn, spots):
    """Одну вещь затеняем один раз, а потом расставляем копиями: [x, y, поворот]."""
    keep = PARTS[:]
    PARTS.clear()
    fn()
    first = PARTS[0]
    finish('stamp', **SOFT)
    for x, y, turn in spots:
        me = first.data.copy()
        me.transform(Matrix.Translation((x, y, 0)) @ Matrix.Rotation(math.radians(turn), 4, 'Z'))
        o = bpy.data.objects.new('s', me)
        bpy.context.collection.objects.link(o)
        keep.append(o)
    bpy.data.objects.remove(first)
    PARTS.extend(keep)


def lounge():
    slab('carpet', [(-1.9, -1.6), (1.6, -1.6), (1.6, 1.6), (-1.9, 1.6)], 0.005, 0.02)
    sofa(1.75, 0, -90, 2.5)
    low_table(0.3, 0)
    armchair(-0.85, -0.65, 110)
    armchair(-0.85, 0.65, 70, 'sand')


def table_set():
    dining(0, 0)
    for t in (0, 90, 180, 270):
        a = math.radians(t)
        chair(math.cos(a) * 0.98, math.sin(a) * 0.98, t - 90)


def seats():
    stamp(lounge, [(x, y, 0) for x, y in LOUNGE])


def tables():
    stamp(table_set, [(x, y, i * 90) for i, (x, y) in enumerate(TABLES)])
    stamp(lambda: stool(0, 0), [(-W + 3.25, 5.0 + k * 1.1, -90) for k in range(8)])


# ---------- фотозона у входа ----------
def photo():
    with place(6.4, 0.55, 180):
        for r, m in ((1.32, 'gold'), (1.2, 'gold')):
            tube(m, [(math.cos(a) * r, 0, 1.55 + math.sin(a) * r) for a in (i / 32 * math.tau for i in range(33))], 0.028, 6, 1)
        r2 = random.Random(3)
        for i in range(150):
            a = math.radians(r2.uniform(100, 300))
            r = 1.26 + r2.gauss(0, 0.13)
            c = (math.cos(a) * r, r2.uniform(-0.16, 0.1), 1.55 + math.sin(a) * r)
            if c[2] > 0.06:
                ball(('rose', 'rose_b', 'leaf', 'cream', 'leaf_b')[i % 5], r2.uniform(0.05, 0.12), c, (1, 0.8, 0.85), 1)
        words('той болсын!', 0.36, (0, -0.1, 1.62), 'glow_neon')
        for s in (-1, 1):
            tube('gold', [(s * 0.5, 0, 0.3), (s * 0.6, 0.3, 0)], 0.02, 5, 1)
    pampas(4.6, 0.7, 0, 1.05)
    pampas(8.2, 0.7, 0, 1.05)
    # гардероб слева от входа и список гостей
    rbox('walnut', (3.4, 0.62, 1.05), (-6.2, 1.5, 0.52), 0.03)
    rbox('marble_black', (3.5, 0.72, 0.05), (-6.2, 1.5, 1.07), 0.015)
    tube('gold', [(-8.6, 0.55, 1.85), (-3.9, 0.55, 1.85)], 0.025, 6, 1)
    for i in range(17):
        x = -8.4 + i * 0.27
        rbox(('black', 'wine', 'sand', 'green', 'cream', 'walnut')[i * 5 % 6], (0.12, 0.44, 0.95 + (i % 3) * 0.12), (x, 0.55, 1.3 - (i % 3) * 0.06), 0.05, 2)
    lathe('gold', [(0.06, 0), (0.06, 0.02), (0.01, 0.03), (0.01, 0.1)], (-5.2, 1.5, 1.1), 10)
    lathe('glow_warm', [(0.12, 0.1), (0.07, 0.28)], (-5.2, 1.5, 1.1), 14, caps=False)
    rbox('paper', (0.3, 0.22, 0.015), (-6.4, 1.45, 1.105), 0.003, rot=(0, 0, 0.2))


# ---------- свет под потолком ----------
def chandelier(x, y, r, z):
    for k, (q, up) in enumerate(((r, 0), (r * 0.66, 0.34), (r * 0.36, 0.64))):
        ring = [(x + math.cos(a) * q, y + math.sin(a) * q, z + up) for a in (i / 36 * math.tau for i in range(37))]
        tube('gold', ring, 0.03, 6, 1)
        n = round(q * 15)
        for i in range(n):
            a = i / n * math.tau
            p = (x + math.cos(a) * q, y + math.sin(a) * q)
            lathe('glow_warm', [(0.0, -0.3), (0.035, -0.22), (0.035, -0.03), (0.0, -0.02)], (*p, z + up), 7)
    for a in (0.4, 2.5, 4.6):
        tube('gold', [(x + math.cos(a) * r, y + math.sin(a) * r, z), (x, y, H)], 0.008, 4, 1)


def lights():
    chandelier(0.4, 7.4, 1.35, 4.05)
    chandelier(0.4, 11.8, 1.0, 4.2)
    chandelier(0.4, 3.2, 1.0, 4.2)
    for x, y in LOUNGE:
        pendant(x + 0.3, y, 2.5)
    for x in (-7.2, 5.6):  # гирлянды ретро-лампочек
        pts = [(x, 1 + i * 1.3, H - 0.62 - 0.22 * (i % 2)) for i in range(11)]
        tube('black', pts, 0.008, 4, 3)
        for p in pts[1::2]:
            ball('glow_gold', 0.055, (p[0], p[1], p[2] - 0.06), sub=1)


SOFT = dict(rays=24, reach=1.0, floor=0.0, strength=0.66)
only = set(sys.argv[2].split(',')) if len(sys.argv) > 2 else None


def make(name, fn, **light):
    if only is None or name in only:
        rnd.seed(name)
        fn()
        finish(name, **({**SOFT, **light} if light.get('rays', 1) else {}))


make('room', room, reach=1.2, strength=0.45, floor=None, rays=14)
make('bar', bar, rays=9)
make('stage', stage)
make('seats', seats, rays=0)
make('tables', tables, rays=0)
make('photo', photo)
make('lights', lights, strength=0.2, floor=None, rays=8)
bpy.ops.export_scene.gltf(filepath=str(OUT), export_format='GLB', export_yup=True, export_apply=True, export_texcoords=False, export_vertex_color='ACTIVE', export_active_vertex_color_when_no_material=True, export_materials='EXPORT', export_animations=False)
print('готово', OUT.stat().st_size)
