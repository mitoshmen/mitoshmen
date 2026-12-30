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
    ('bark', (92, 72, 58), 0.9), ('t_leaf', (112, 132, 78), 0.8), ('t_leaf_b', (160, 120, 84), 0.8), ('t_planter', (70, 66, 64), 0.8), ('t_soil', (48, 38, 32), 1.0), ('t_deck', (132, 96, 68), 0.7), ('t_deck_b', (116, 82, 58), 0.7),
    ('t_wall', (150, 142, 136), 0.9), ('t_frame', (44, 46, 52), 0.5), ('t_black', (22, 22, 26), 0.6), ('t_panel', (70, 48, 42), 0.6), ('t_steel', (168, 172, 180), 0.4), ('t_counter', (104, 72, 50), 0.6), ('t_top', (156, 112, 74), 0.5), ('t_seat', (130, 50, 46), 0.8),
    ('t_disc', (40, 30, 34), 0.4), ('t_glass', (40, 48, 62), 0.1), ('t_glass_b', (52, 62, 80), 0.1), ('c_white', (240, 242, 248), 0.6), ('c_dark', (20, 20, 26), 0.5),
    ('glow_portal', (255, 226, 158), 0.5), ('glow_letters', (255, 250, 238), 0.5), ('glow_office', (255, 214, 150), 0.5), ('glow_office_b', (206, 222, 240), 0.5), ('glow_disc', (40, 190, 96), 0.5), ('glow_led', (120, 220, 255), 0.5), ('glow_mag', (255, 90, 200), 0.5),
    ('glow_blue', (90, 120, 255), 0.5), ('glow_under', (255, 150, 70), 0.5), ('glow_fridge', (214, 232, 240), 0.5), ('glow_candle', (255, 190, 110), 0.5), ('glow_heat', (255, 120, 48), 0.5), ('glow_bulb', (255, 206, 130), 0.5), ('glow_ice', (190, 230, 255), 0.5),
    ('glow_sky', (14, 18, 42), 0.5), ('glow_far', (22, 26, 48), 0.5), ('glow_win', (232, 184, 116), 0.5),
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
    if holes:  # подложка вокруг проёма
        p, q, _, hi = holes[0]
        for s0, s1, lo in ((0, p, 0), (p, q, hi), (q, long, 0)):
            sheet('mortar', (a + u * s0 + Vector((0, 0, lo)), a + u * s1 + Vector((0, 0, lo)), a + u * s0 + Vector((0, 0, z1))), n)
    else:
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
    bricks(W, D, -W, D, H, ((1.1, 3.9, -1, 3.1),))  # проём на террасу: x 7,1…9,9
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


# ---------- терраса под открытым небом: по трём снимкам с restolife.kz (сами снимки в игру не входят) ----------
Y0, Y1 = D + 0.3, 33.0  # терраса за задней стеной зала
PORTALS = ((8.5, Y0 + 0.12, 0), (6.6, Y1 - 1.3, 0))
TREES = ((-9.4, 21.2, 1.0), (-3.2, 20.6, 0.92), (3.6, 21.0, 0.95), (10.0, 25.2, 1.0), (-9.8, 27.2, 1.05), (3.2, 30.9, 1.1))
SHOW = (-3.2, 23.4, 0)
HIGH = ((-6.6, 21.6), (-0.2, 21.4), (6.2, 23.2), (-6.8, 24.6), (8.6, 28.2), (5.4, 27.0), (0.4, 20.0 + 4.0))


def leaves(material, blobs, n, size):
    """Листва: россыпь мелких листьев, повёрнутых как попало; видна с обеих сторон."""
    bm = bmesh.new()
    for _ in range(n):
        c, r = rnd.choice(blobs)
        d = Vector((rnd.gauss(0, 1), rnd.gauss(0, 1), rnd.gauss(0, 0.8))).normalized() * r * rnd.uniform(0.55, 1.05)
        q = Matrix.Rotation(rnd.uniform(0, math.tau), 3, 'Z') @ Matrix.Rotation(rnd.uniform(-1.1, 1.1), 3, 'X')
        k = size * rnd.uniform(0.7, 1.35)
        bm.faces.new([bm.verts.new(Vector(c) + d + q @ Vector(p)) for p in ((0, -k, 0), (k * 0.5, 0, 0.02), (0, k, 0), (-k * 0.5, 0, 0.02))])
    raw(bm, material)


def tree(x, y, k):
    h = 3.4 * k
    tube('bark', [(x, y, 0), (x + 0.05, y, h * 0.5), (x - 0.04, y + 0.05, h)], (0.09 * k, 0.05 * k), 7, 3)
    blobs = []
    for i in range(7):
        a, r = i * 2.4 + x, (0.6 + 0.16 * (i % 4)) * k * 1.35
        tip = (x + math.cos(a) * r, y + math.sin(a) * r, h + (0.1 + 0.28 * (i % 3)) * k)
        tube('bark', [(x, y, h * (0.62 + 0.05 * (i % 4))), ((x + tip[0]) / 2, (y + tip[1]) / 2, tip[2] - 0.25), tip], (0.035 * k, 0.012), 5, 2)
        blobs.append((tip, 0.78 * k))
    blobs.append(((x, y, h + 0.95 * k), 0.85 * k))
    leaves('t_leaf', blobs, 760, 0.085)
    leaves('t_leaf_b', blobs, 460, 0.08)
    rbox('t_planter', (1.0, 1.0, 0.5), (x, y, 0.25), 0.03)
    rbox('t_soil', (0.9, 0.9, 0.04), (x, y, 0.5), 0.01)


def portal(x, y, turn, w=3.0, h=3.4):
    """Светящаяся арка, обвитая виноградом."""
    with place(x, y, turn):
        for s in (-1, 1):
            rbox('glow_portal', (0.52, 0.5, h), (s * (w / 2 + 0.26), 0, h / 2), 0.02)
        rbox('glow_portal', (w + 1.04, 0.5, 0.52), (0, 0, h + 0.26), 0.02)
        path = [(-w / 2 - 0.26, z) for z in (0.3, 0.9, 1.5, 2.1, 2.7, 3.3)] + [(u * w / 2, h + 0.3) for u in (-0.8, -0.4, 0, 0.4, 0.8)] + [(w / 2 + 0.26, z) for z in (3.3, 2.7, 2.1, 1.5, 0.9, 0.3)]
        for off in (-0.2, 0.2):
            tube('bark', [(px + off * math.sin(i * 1.7), -0.28 - 0.03 * (i % 2), pz) for i, (px, pz) in enumerate(path)], 0.018, 4, 2)
        side = [((px + (0.24 if px > 0 else -0.24) * (abs(px) > w / 2), -0.26, pz), 0.24) for px, pz in path]
        leaves('t_leaf', side, 330, 0.1)
        leaves('t_leaf_b', side, 200, 0.1)


def tower():
    """Стеклянный фасад башни за баром и слева: витраж, часть окон светится."""
    def wall(ax, ay, bx_, by, z1, holes=()):
        a, b = Vector((ax, ay, 0)), Vector((bx_, by, 0))
        u, long = (b - a).normalized(), (b - a).length
        n = Vector((-u.y, u.x, 0))
        cols, rows = round(long / 1.5), round(z1 / 1.6)
        w, h = long / cols, z1 / rows
        layers = {m: bmesh.new() for m in ('t_glass', 't_glass_b', 'glow_office', 'glow_office_b')}
        for i in range(cols):
            for j in range(rows):
                m = 't_glass' if rnd.random() < 0.6 else 't_glass_b'
                if j > 2 and rnd.random() < 0.11:
                    m = rnd.choice(('glow_office', 'glow_office_b'))
                bm = layers[m]
                f = bm.faces.new([bm.verts.new(a + u * p + Vector((0, 0, q))) for p, q in ((i * w, j * h), ((i + 1) * w, j * h), ((i + 1) * w, (j + 1) * h), (i * w, (j + 1) * h))])
                f.normal_update()
                if f.normal.dot(n) < 0:
                    f.normal_flip()
        for m, bm in layers.items():
            raw(bm, m) if bm.faces else bm.free()
        for i in range(cols + 1):
            c = a + u * i * w + n * 0.05
            rbox('t_frame', (0.09, 0.1, z1), (c.x, c.y, z1 / 2), 0.0, rot=(0, 0, math.atan2(u.y, u.x)))
        for j in range(rows + 1):
            c = (a + b) / 2 + n * 0.04
            rbox('t_frame', (long, 0.08, 0.07 if j % 2 else 0.16), (c.x, c.y, j * h), 0.0, rot=(0, 0, math.atan2(u.y, u.x)))
    wall(W, Y1, -W, Y1, 16)
    wall(-W, Y1, -W, Y0, 16)


def ground():
    for i in range(22):  # настил поперёк
        x = -W + i
        rbox('t_deck' if i % 2 else 't_deck_b', (1.0, Y1 - Y0, 0.03), (x + 0.5, (Y0 + Y1) / 2, 0.0), 0.0)
    rbox('t_wall', (W + 7.1, 0.3, 7.2), ((7.1 - W) / 2, Y0 - 0.15, 3.6), 0.0)  # стена зала снаружи и проём
    rbox('t_wall', (W - 9.9, 0.3, 7.2), ((W + 9.9) / 2, Y0 - 0.15, 3.6), 0.0)
    rbox('t_wall', (2.8, 0.3, 4.1), (8.5, Y0 - 0.15, 5.15), 0.0)
    rbox('t_frame', (2 * W, 0.5, 0.18), (0, Y0 - 0.1, 7.25), 0.01)
    for k in range(34):  # стена зала: рейки, поверху вьётся зелень
        x = -W + 0.3 + k * 0.52
        rbox('t_deck_b' if k % 2 else 't_deck', (0.16, 0.06, 3.0), (x, Y0 + 0.03, 1.75), 0.0)
    rbox('glow_under', (17.6, 0.03, 0.05), (-2.1, Y0 + 0.08, 3.32), 0.0)
    vine = [((-W + 0.4 + k * 0.6, Y0 + 0.1, 3.75 + 0.22 * math.sin(k * 1.9)), 0.42) for k in range(29)]
    leaves('t_leaf', vine, 900, 0.09)
    leaves('t_leaf_b', vine, 500, 0.085)
    # правая сторона: белая стена, круглые диски с зелёной подсветкой, живая изгородь
    rbox('t_wall', (0.3, Y1 - Y0, 4.6), (W + 0.15, (Y0 + Y1) / 2, 2.3), 0.0)
    for k, y in enumerate((21.2, 23.0, 24.8)):
        lathe('t_disc', [(0.0, 0), (0.82, 0), (0.86, 0.05), (0.8, 0.09), (0.0, 0.09)], (W - 0.02, y, 2.35), 32, rot=(0, -math.pi / 2, 0))
        lathe('glow_disc', [(0.98, 0.0), (0.84, 0.03)], (W - 0.0, y, 2.35), 32, rot=(0, -math.pi / 2, 0), caps=False)
        tube('t_frame', [(W - 0.2, y, 1.5), (W - 0.2, y, 0)], 0.03, 5, 1)
    for k in range(9):
        blobs = [((W - 0.35, 26.4 + k * 0.72 + d, 0.9 + e), 0.42) for d, e in ((0, 0), (0.2, 0.7), (-0.1, 1.3))]
        leaves('t_leaf', blobs, 130, 0.1)
        leaves('t_leaf_b', blobs, 70, 0.1)


def dj():
    """Пульт на высоком помосте с названием, перед ним стойка с барменами."""
    x0, x1, y = -8.2, 1.0, 30.6
    cx, w = (x0 + x1) / 2, x1 - x0
    rbox('t_panel', (w, 1.9, 2.5), (cx, y + 0.95, 1.25), 0.02)
    rbox('t_frame', (w + 0.1, 2.0, 0.08), (cx, y + 0.95, 2.52), 0.01)
    words('event', 2.15, (cx, y - 0.03, 1.86), 'glow_letters', 0, 0.05)
    rbox('t_panel', (2.6, 0.7, 1.0), (cx, y + 0.7, 3.02), 0.03)  # пульт
    for s in (-0.7, 0.7):
        lathe('t_frame', [(0.24, 0), (0.24, 0.05), (0, 0.05)], (cx + s, y + 0.7, 3.52), 20)
        lathe('glow_led', [(0.2, 0.052), (0.18, 0.06)], (cx + s, y + 0.7, 3.52), 20, caps=False)
    rbox('t_frame', (0.4, 0.5, 0.12), (cx, y + 0.7, 3.58), 0.01)
    for k in range(6):
        rbox('glow_led', (0.03, 0.03, 0.02), (cx - 0.13 + (k % 3) * 0.13, y + 0.6 + (k // 3) * 0.16, 3.65), 0.0)
    # фермы с подвешенными колонками
    for x in (x0 - 0.45, x1 + 0.45):
        for dx in (-0.17, 0.17):
            for dy in (-0.17, 0.17):
                tube('t_steel', [(x + dx, y + 0.6 + dy, 0), (x + dx, y + 0.6 + dy, 6.3)], 0.028, 5, 1)
        for k in range(15):
            a, b, z = (-0.17, 0.17, k * 0.42) if k % 2 else (0.17, -0.17, k * 0.42)
            tube('t_steel', [(x + a, y + 0.43, z), (x + b, y + 0.43, z + 0.42)], 0.014, 4, 1)
            tube('t_steel', [(x - 0.17, y + 0.6 + a, z), (x - 0.17, y + 0.6 + b, z + 0.42)], 0.014, 4, 1)
        s = 1 if x < cx else -1
        with place(x + s * 0.1, y - 0.15, s * 14):
            for k in range(3):
                rbox('t_black', (0.86, 0.55, 0.42), (0, -0.02 * k * k, 5.75 - k * 0.45), 0.03, rot=(0.14 * k, 0, 0))
                rbox('t_frame', (0.74, 0.02, 0.32), (0, -0.29 - 0.02 * k * k, 5.74 - k * 0.45), 0.01, rot=(0.14 * k, 0, 0))
    for z in (5.95, 6.25):
        tube('t_steel', [(x0 - 0.45, y + 0.6, z), (x1 + 0.45, y + 0.6, z)], 0.028, 5, 1)
    for k in range(7):
        x = x0 + 0.6 + k * (w - 1.2) / 6
        lathe('t_black', [(0.1, 0.2), (0.14, -0.1), (0.13, -0.12)], (x, y + 0.4, 5.75), 12, rot=(-0.5, 0, 0))
        lathe(('glow_mag', 'glow_blue')[k % 2], [(0.12, -0.11), (0.0, -0.11)], (x, y + 0.4, 5.75), 12, rot=(-0.5, 0, 0))
    # стойка
    b = 28.7
    rbox('t_counter', (w, 0.55, 1.05), (cx, b, 0.53), 0.02)
    rbox('t_top', (w + 0.16, 0.75, 0.07), (cx, b, 1.1), 0.015)
    rbox('glow_under', (w - 0.1, 0.02, 0.04), (cx, b - 0.29, 0.98), 0.0)
    for k in range(14):
        rbox('t_deck_b', (0.05, 0.03, 0.86), (x0 + 0.3 + k * (w - 0.6) / 13, b - 0.29, 0.48), 0.005)
    for k in range(16):
        bottle(x0 + 0.5 + k * 0.54, b + 0.18, 1.135) if k % 4 else drink(x0 + 0.5 + k * 0.54, b - 0.1, 1.135, k)
    # холодильник с подсветкой
    rbox('t_black', (1.0, 0.7, 2.0), (2.6, 28.9, 1.0), 0.03)
    rbox('glow_fridge', (0.84, 0.02, 1.7), (2.6, 28.54, 1.02), 0.0)
    for j in range(4):
        rbox('t_steel', (0.84, 0.05, 0.02), (2.6, 28.5, 0.3 + j * 0.42), 0.0)
        for i in range(8):
            lathe(('liquor_b', 'liquor_a', 'liquor_c')[(i + j) % 3], [(0.035, 0), (0.035, 0.18), (0.013, 0.25), (0.013, 0.3), (0, 0.3)], (2.25 + i * 0.1, 28.48, 0.31 + j * 0.42), 6)


def high_table():
    rbox('t_top', (1.15, 0.75, 0.06), (0, 0, 1.06), 0.015)
    for s in (-1, 1):
        for q in (-1, 1):
            tube('t_frame', [(s * 0.5, q * 0.3, 1.04), (s * 0.5, q * 0.3, 0)], 0.022, 5, 1)
        tube('t_frame', [(s * 0.5, -0.3, 0.3), (s * 0.5, 0.3, 0.3)], 0.016, 5, 1)
    drink(-0.3, 0.1, 1.09, 0), drink(0.25, -0.15, 1.09, 1), drink(0.32, 0.18, 1.09, 2)
    bottle(0.0, 0.12, 1.09)
    lathe('glow_candle', [(0.045, 0), (0.05, 0.1), (0.0, 0.1)], (0.05, -0.16, 1.09), 10)
    for s in (-1, 1):
        for x in (-0.3, 0.3):
            with place(x, s * 0.72, 0 if s < 0 else 180):
                lathe('t_seat', [(0.0, 0.7), (0.18, 0.7), (0.19, 0.76), (0.0, 0.77)], (0, 0, 0), 14)
                for a in (45, 135, 225, 315):
                    c, q = math.cos(math.radians(a)), math.sin(math.radians(a))
                    tube('t_frame', [(c * 0.13, q * 0.13, 0.7), (c * 0.2, q * 0.2, 0)], 0.013, 4, 1)
                tube('t_frame', [(math.cos(a) * 0.175, math.sin(a) * 0.175, 0.26) for a in (i / 8 * math.tau for i in range(9))], 0.01, 4, 1)


def heater(x, y):
    lathe('t_steel', [(0.26, 0), (0.26, 0.5), (0.05, 0.56), (0.04, 2.0), (0.12, 2.03), (0.12, 2.12)], (x, y, 0), 16)
    lathe('glow_heat', [(0.11, 2.02), (0.13, 2.24)], (x, y, 0), 14, caps=False)
    lathe('t_steel', [(0.0, 2.38), (0.46, 2.26), (0.47, 2.28), (0.0, 2.42)], (x, y, 0), 22)


def outdoor():
    ground()
    tower()
    dj()
    for t in TREES:
        tree(*t)
    for p in PORTALS:
        portal(*p)
    keep = PARTS[:]
    PARTS.clear()
    high_table()
    one = PARTS[:]
    PARTS.clear()
    PARTS.extend(keep)
    for i, (x, y) in enumerate(HIGH):
        for o in one:
            me = o.data.copy()
            me.transform(Matrix.Translation((x, y, 0)) @ Matrix.Rotation(math.radians((i * 47) % 40 - 20), 4, 'Z'))
            q = bpy.data.objects.new('h', me)
            bpy.context.collection.objects.link(q)
            PARTS.append(q)
    for o in one:
        bpy.data.objects.remove(o)
    for x, y in ((-10.2, 24.2), (10.2, 21.4), (3.0, 26.0)):
        heater(x, y)
    for i, (x0, y0, x1, y1) in enumerate(((-11, 19, 11, 24), (-11, 24.5, 11, 20), (-11, 27, 11, 26.5))):  # гирлянды
        pts = [(x0 + (x1 - x0) * u, y0 + (y1 - y0) * u, 5.4 - math.sin(u * math.pi * 3) ** 2 * 0.55) for u in (k / 18 for k in range(19))]
        tube('t_black', pts, 0.01, 3, 2)
        for u in range(1, 36):
            q = u / 36
            ball('glow_bulb', 0.05, (x0 + (x1 - x0) * q, y0 + (y1 - y0) * q, 5.33 - math.sin(q * math.pi * 3) ** 2 * 0.55), sub=1)


def performer():
    """Артистка в белом костюме из светящихся дисков, как на снимке."""
    lathe('c_white', [(0.34, 0), (0.3, 0.5), (0.2, 1.0), (0.15, 1.3), (0.19, 1.5), (0.16, 1.62), (0.06, 1.68), (0.05, 1.78)], (0, 0, 0), 18)
    ball('c_white', 0.12, (0, 0, 1.88), (0.9, 1, 1.15), 3)
    rbox('c_dark', (0.17, 0.05, 0.05), (0, -0.1, 1.9), 0.02)
    for z, r, tilt in ((0.62, 0.62, 0), (0.86, 0.68, 0.03), (1.52, 0.56, -0.1), (2.06, 0.42, 0.2)):
        with place(0, 0, 0):
            rot = (tilt, tilt * 0.6, 0)
            lathe('c_white', [(0.1, 0.05), (r, 0.0), (r, 0.02), (0.1, 0.075)], (0, 0, z), 30, rot=rot)
            m = Matrix.Translation((0, 0, z)) @ Matrix.Rotation(rot[1], 4, 'Y') @ Matrix.Rotation(rot[0], 4, 'X')
            for i in range(18):
                a = i / 18 * math.tau
                ball('glow_ice', 0.018, m @ Vector((math.cos(a) * r, math.sin(a) * r, 0.01)), sub=1)
    for s in (-1, 1):
        tube('c_white', [(s * 0.17, 0, 1.5), (s * 0.3, -0.12, 1.25), (s * 0.12, -0.3, 1.42)], (0.05, 0.035), 7, 3)


def sky():
    """Небо и дальние дома вокруг террасы: город в зале спрятан."""
    x, y0, y1, z = 15.0, 14.0, 37.0, 22.0
    for pts, face in (
        (((-x, y0, z), (x, y0, z), (-x, y1, z)), (0, 0, -1)), (((-x, Y0 - 0.4, 5.7), (x, Y0 - 0.4, 5.7), (-x, Y0 - 0.4, z)), (0, 1, 0)),
        (((x, Y0 - 0.4, 0), (x, y1, 0), (x, Y0 - 0.4, z)), (-1, 0, 0)), (((-x, Y0 - 0.4, 0), (-x, y1, 0), (-x, Y0 - 0.4, z)), (1, 0, 0)), (((-x, y1, 0), (x, y1, 0), (-x, y1, z)), (0, -1, 0))):
        sheet('glow_sky', pts, face)
    for y, w, h in ((19.4, 2.2, 7.4), (22.4, 2.6, 10.6), (25.6, 2.0, 8.2), (28.4, 2.8, 12.0), (31.6, 2.2, 9.0)):
        rbox('glow_far', (0.4, w, h), (x - 0.4, y, h / 2), 0.0)
        for j in range(int(h / 0.7)):
            for i in range(int(w / 0.4)):
                if rnd.random() < 0.38:
                    rbox('glow_win', (0.02, 0.2, 0.32), (x - 0.62, y - w / 2 + 0.3 + i * 0.4, 0.5 + j * 0.7), 0.0)


# свет террасы, запечённый в вершины: [точка, цвет, сила, дальность]
LAMPS = [((x + dx, y - 0.9, z), (1.0, 0.72, 0.34), 1.15, 4.2) for x, y, _ in PORTALS for dx, z in ((-1.8, 1.8), (1.8, 1.8), (0, 3.4))] + [
    ((-3.6, 28.0, 5.4), (1.0, 0.2, 0.75), 1.5, 9.0), ((-8.0, 26.0, 4.6), (0.32, 0.36, 1.0), 1.2, 8.0), ((0.8, 25.5, 4.6), (0.62, 0.25, 1.0), 1.1, 8.0),
    ((-9.4, 21.2, 0.8), (1.0, 0.25, 0.6), 1.1, 4.4), ((3.6, 21.0, 0.8), (1.0, 0.3, 0.55), 1.0, 4.4), ((-3.2, 20.6, 0.8), (0.9, 0.3, 0.8), 1.0, 4.4), ((3.2, 30.9, 0.8), (0.45, 0.45, 1.0), 1.0, 4.6), ((-9.8, 27.2, 0.8), (0.55, 0.3, 1.0), 1.0, 4.6),
    ((10.2, 23.0, 2.4), (0.12, 1.0, 0.4), 1.1, 3.6), ((2.6, 27.9, 1.2), (0.8, 0.95, 1.0), 0.8, 2.2), ((-3.6, 28.0, 0.8), (1.0, 0.55, 0.25), 0.7, 3.0)] + [((x, y, 2.6), (1.0, 0.5, 0.25), 0.75, 3.4) for x, y in HIGH]


def lit(name, both=(), base=(0.13, 0.125, 0.17), at=(0, 0, 0)):
    """Собирает деталь и запекает цветной свет в вершины."""
    bpy.ops.object.select_all(action='DESELECT')
    finish(name)
    me = bpy.data.objects[name].data
    layer, memo, normals = me.color_attributes.new('Color', 'FLOAT_COLOR', 'CORNER'), {}, me.corner_normals
    lamps = [(Vector(p) - Vector(at), c, k, r) for p, c, k, r in LAMPS]
    soft = {i for i, m in enumerate(me.materials) if m.name in both}
    for poly in me.polygons:
        flat = poly.material_index in soft
        for li in poly.loop_indices:
            co, n = me.vertices[me.loops[li].vertex_index].co, normals[li].vector
            key = (round(co.x, 2), round(co.y, 2), round(co.z, 2), round(n.x, 1), round(n.y, 1), round(n.z, 1), flat)
            if key not in memo:
                out = list(base)
                for p, c, k, r in lamps:
                    d = p - co
                    far = d.length
                    if far < r:
                        fall = (1 - far / r) ** 1.6 * k * (0.75 if flat else max(0.0, n.dot(d) / max(far, 0.05)) * 0.9 + 0.1)
                        for i in range(3):
                            out[i] += c[i] * fall
                memo[key] = tuple(min(1.0, v) for v in out)
            layer.data[li].color = (*memo[key], 1)
    me.color_attributes.active_color = layer
    me.color_attributes.render_color_index = me.color_attributes.active_color_index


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
for name, fn, both in (('terrace', outdoor, ('t_leaf', 't_leaf_b')), ('performer', performer, ()), ('sky', sky, ())):
    if only is None or name in only:
        rnd.seed(name)
        fn()
        lit(name, both, (0.12, 0.12, 0.17), SHOW if name == 'performer' else (0, 0, 0))
bpy.ops.export_scene.gltf(filepath=str(OUT), export_format='GLB', export_yup=True, export_apply=True, export_texcoords=False, export_vertex_color='ACTIVE', export_active_vertex_color_when_no_material=True, export_materials='EXPORT', export_animations=False)
print('готово', OUT.stat().st_size)
