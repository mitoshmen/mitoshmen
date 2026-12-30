"""Квартира: комната с панорамным окном и вся мебель. Нужен bpy.
  python tools/build_flat.py [куда.glb], потом сжать: node pack_models.mjs flat.glb public/models/flat.glb
Всё стоит на своих местах в координатах комнаты: x — вправо, y — к окну, метры настоящие (игра увеличивает в 1,3 раза).
Имена: room — стены, пол и прихожая, shell_0…5 — отделка по классам жилья, дальше ячейка и номер вещи из public/js/flat/rules.js.
Материалы: glow_* светятся, wall и floor красит игра."""
import math
import os
import random
import sys
from pathlib import Path

import bpy
import bmesh
from mathutils import Matrix, Vector

from kit3d import MATS, PARTS, ball, finish, horns, lathe, mat, move, obj_from, rbox, ribbon, tube

OUT = Path(sys.argv[1]) if len(sys.argv) > 1 else Path(__file__).resolve().parent.parent / 'public' / 'models' / 'flat.glb'
W, D, H = 5.75, 4.25, 3.0  # половина ширины, половина глубины, потолок
random.seed(8)
for name, color, *more in (
    ('wall', (240, 238, 232), 0.9), ('floor', (190, 160, 122), 0.5), ('ceiling', (246, 246, 244), 0.95), ('white', (238, 238, 236), 0.6), ('gloss_white', (244, 244, 242), 0.18),
    ('black', (22, 23, 26), 0.55), ('steel_black', (30, 31, 34), 0.35, 0.6), ('steel', (176, 180, 186), 0.28, 0.9), ('gold', (212, 168, 92), 0.28, 0.9), ('chrome', (214, 218, 224), 0.1, 1.0),
    ('oak', (176, 128, 80), 0.6), ('oak_dark', (112, 74, 44), 0.6), ('walnut', (86, 54, 34), 0.55), ('lacquer', (14, 14, 17), 0.08),
    ('marble', (236, 234, 230), 0.16), ('marble_vein', (150, 146, 142), 0.2), ('marble_black', (34, 34, 38), 0.14), ('stone', (128, 124, 120), 0.8), ('stone_warm', (150, 134, 112), 0.85), ('stone_dark', (84, 82, 82), 0.85), ('water', (70, 170, 214), 0.05, 0, 0, 0.3), ('fish_a', (255, 120, 30), 0.4), ('fish_b', (250, 214, 60), 0.4), ('fish_c', (60, 110, 240), 0.4),
    ('linen', (206, 198, 184), 0.95), ('grey', (128, 132, 140), 0.95), ('grey_dark', (74, 78, 86), 0.95), ('sand', (196, 176, 146), 0.95), ('navy', (38, 54, 88), 0.95), ('green', (52, 84, 70), 0.95), ('mustard', (206, 150, 48), 0.95), ('terracotta', (176, 86, 58), 0.9),
    ('leather', (112, 58, 32), 0.38), ('leather_dark', (72, 36, 20), 0.4), ('snow', (242, 241, 238), 0.98), ('curtain', (214, 208, 198), 0.95), ('tulle', (246, 246, 244), 0.9, 0, 0, 0.42),
    ('glass', (200, 222, 230), 0.05, 0.1, 0, 0.13), ('glass_smoke', (40, 44, 50), 0.05, 0.1, 0, 0.45), ('screen', (10, 11, 14), 0.1),
    ('felt_red', (158, 32, 36), 0.98), ('felt_blue', (28, 58, 120), 0.98), ('felt_cream', (232, 222, 198), 0.98), ('felt_black', (28, 26, 28), 0.98),
    ('leaf', (52, 108, 52), 0.6), ('leaf_light', (104, 150, 66), 0.6), ('leaf_dark', (30, 74, 44), 0.55), ('fluff', (222, 214, 200), 0.98), ('soil', (52, 38, 28), 1.0), ('clay', (190, 104, 70), 0.85), ('basket', (178, 142, 96), 0.95),
    ('book_a', (150, 44, 40), 0.8), ('book_b', (40, 74, 112), 0.8), ('book_c', (222, 210, 182), 0.8), ('book_d', (58, 92, 72), 0.8), ('book_e', (206, 154, 62), 0.8), ('paper', (244, 240, 230), 0.95),
    ('sky_a', (246, 176, 120), 0.9), ('sky_b', (206, 116, 122), 0.9), ('hill_a', (120, 104, 150), 0.9), ('hill_b', (72, 78, 122), 0.9), ('hill_c', (36, 50, 74), 0.9),
    ('bread', (206, 146, 72), 0.8), ('tea', (120, 56, 22), 0.3), ('apple', (196, 38, 34), 0.35),
    ('glow_warm', (255, 214, 156), 0.5), ('glow_white', (250, 246, 236), 0.5), ('glow_led', (255, 190, 120), 0.5), ('glow_fire', (255, 132, 32), 0.5), ('glow_pink', (255, 70, 150), 0.5), ('glow_blue', (70, 170, 255), 0.5), ('glow_screen', (120, 170, 220), 0.5), ('glow_key', (150, 90, 255), 0.5)):
    mat(name, color, *more)


# ---------- приёмы ----------
class place:
    """Всё, что построено внутри блока, поворачивается и переносится на место. Своё «вперёд» у вещи — минус Y."""
    def __init__(self, x, y, turn=0, z=0):
        self.m = Matrix.Translation((x, y, z)) @ Matrix.Rotation(math.radians(turn), 4, 'Z')

    def __enter__(self):
        self.n = len(PARTS)

    def __exit__(self, *_):
        for o in PARTS[self.n:]:
            o.data.transform(self.m)


def soft(material, size, loc, power=5.0, cuts=5, rot=(0, 0, 0), sag=0.0):
    """Мягкая подушка: надутый куб; sag — просевшая середина."""
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=2)
    bmesh.ops.subdivide_edges(bm, edges=bm.edges, cuts=cuts, use_grid_fill=True)
    for v in bm.verts:
        p = Vector([math.copysign(abs(math.sin(c * math.pi / 2)), c) for c in v.co])
        k = (abs(p.x) ** power + abs(p.y) ** power + abs(p.z) ** power) ** (1 / power)
        p /= k
        if sag and p.z > 0:
            p.z -= sag * (1 - p.x * p.x) * (1 - p.y * p.y)
        v.co = Vector((p.x * size[0] / 2, p.y * size[1] / 2, p.z * size[2] / 2))
    return move(obj_from(bm, material), loc, rot)


def rod(material, a, b, r, seg=8):
    a, b = Vector(a), Vector(b)
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, segments=seg, radius1=r, radius2=r, depth=(b - a).length)
    o = obj_from(bm, material)
    o.data.transform(Matrix.Translation((a + b) / 2) @ (b - a).to_track_quat('Z', 'Y').to_matrix().to_4x4())
    return o


def sheet(material, pts, double=True):
    bm = bmesh.new()
    f = bm.faces.new([bm.verts.new(p) for p in pts])
    if double:
        bmesh.ops.solidify(bm, geom=[f], thickness=0.004)
    return obj_from(bm, material, False)


def drape(material, x0, x1, y, z0, z1, waves, deep=0.05, turn=0, center=(0, 0)):
    """Штора волнами вдоль x."""
    n = waves * 6
    bm = bmesh.new()
    rows = []
    for z, k in ((z1, 0.7), ((z0 + z1) / 2, 1), (z0, 1.15)):
        rows.append([bm.verts.new((x0 + (x1 - x0) * i / n, y + math.sin(i / 6 * 2 * math.pi) * deep * k, z)) for i in range(n + 1)])
    for a, b in zip(rows, rows[1:]):
        for i in range(n):
            bm.faces.new((a[i], a[i + 1], b[i + 1], b[i]))
    o = obj_from(bm, material)
    if turn:
        o.data.transform(Matrix.Translation((*center, 0)) @ Matrix.Rotation(turn, 4, 'Z'))
    return o


def words(text, size, loc, material, rot=(math.pi / 2, 0, 0), depth=0.004, bevel=0.0):
    c = bpy.data.curves.new('t', 'FONT')
    c.body, c.size, c.align_x, c.align_y, c.extrude, c.resolution_u, c.bevel_depth = text, size, 'CENTER', 'CENTER', depth, 3, bevel
    o = bpy.data.objects.new('t', c)
    bpy.context.collection.objects.link(o)
    me = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    bpy.data.objects.remove(o)
    me.materials.clear()
    me.materials.append(MATS[material])
    out = bpy.data.objects.new('o', me)
    bpy.context.collection.objects.link(out)
    PARTS.append(out)
    return move(out, loc, rot)


def books(x0, x1, y, z, tall=0.24, face=1):
    """Ряд книг вдоль x, корешками к минус Y"""
    x = x0
    while x < x1 - 0.03:
        w, h = random.uniform(0.02, 0.045), tall * random.uniform(0.72, 1)
        rbox(random.choice(('book_a', 'book_b', 'book_c', 'book_d', 'book_e', 'black')), (w - 0.002, 0.16, h), (x + w / 2, y, z + h / 2), 0.004)
        x += w
        if random.random() < 0.06:
            x += 0.05


def leaf(material, base, way, long, wide, bend=0.35):
    """Лист: лодочка, изогнутая вниз"""
    way = Vector(way).normalized()
    side = way.cross(Vector((0, 0, 1)))
    side = side.normalized() if side.length > 0.05 else Vector((1, 0, 0))
    bm = bmesh.new()
    rows = []
    for i in range(6):
        t = i / 5
        c = Vector(base) + way * long * t - Vector((0, 0, bend * long * t * t))
        w = wide * math.sin(math.pi * min(0.97, 0.06 + t * 0.94)) ** 0.8
        up = Vector((0, 0, wide * 0.16))
        rows.append((bm.verts.new(c - side * w + up), bm.verts.new(c), bm.verts.new(c + side * w + up)))
    for a, b in zip(rows, rows[1:]):
        for k in range(2):
            bm.faces.new((a[k], a[k + 1], b[k + 1], b[k]))
    return obj_from(bm, material)


def lamp_shade(material, r0, r1, h, loc, glow='glow_warm'):
    lathe(material, [(r0, 0), (r1, h)], loc, 24, caps=False)
    lathe(glow, [(r0 * 0.96, 0.004), (r1 * 0.96, h - 0.004)], loc, 24, caps=False)
    ball('glow_white', 0.045, (loc[0], loc[1], loc[2] + h * 0.45), sub=2)


def cup(x, y, z, material='gloss_white', tea=True, r=0.042):
    lathe(material, [(r * 0.5, 0), (r * 0.62, 0.006), (r, 0.05), (r * 1.04, 0.062)], (x, y, z), 14)
    if tea:
        lathe('tea', [(r * 0.93, 0.05), (0.001, 0.05)], (x, y, z), 14)


def vase(x, y, z, material='terracotta', h=0.24, twigs=5):
    lathe(material, [(0.04, 0), (0.07, h * 0.3), (0.06, h * 0.65), (0.028, h * 0.88), (0.036, h)], (x, y, z), 18)
    for i in range(twigs):
        a = i * 2.4
        tip = (x + math.cos(a) * 0.12, y + math.sin(a) * 0.12, z + h * 1.9 + (i % 3) * 0.05)
        tube('basket', [(x, y, z + h * 0.8), (x + math.cos(a) * 0.03, y + math.sin(a) * 0.03, z + h * 1.4), tip], 0.0025, 4, 3)
        ball('felt_cream', 0.024, tip, (0.7, 0.7, 1.7), 1)


# ---------- комната ----------
def room():
    # общее для всех классов: пол, стены, прихожая, площадка. Потолок, окна и отделка — в shell()
    rbox('floor', (W * 2 + 0.1, D * 2 + 0.1, 0.1), (0, 0, -0.05), 0.001)
    # стены: восток, запад, юг с проёмом двери (x −0.5…0.5)
    rbox('wall', (0.12, D * 2 + 0.24, H), (W + 0.06, 0, H / 2), 0.002)
    rbox('wall', (0.12, D * 2 + 0.24, H), (-W - 0.06, 0, H / 2), 0.002)
    rbox('wall', (W - 0.5, 0.12, H), (0.5 + (W - 0.5) / 2, -D - 0.06, H / 2), 0.002)
    rbox('wall', (W - 0.5, 0.12, H), (-0.5 - (W - 0.5) / 2, -D - 0.06, H / 2), 0.002)
    rbox('wall', (1.0, 0.12, H - 2.2), (0, -D - 0.06, 2.2 + (H - 2.2) / 2), 0.002)
    # санузел с гардеробом: x −5.75…−2.2, y −4.25…−1.5
    rbox('wall', (0.1, D - 1.5, H), (-2.25, -1.5 - (D - 1.5) / 2, H / 2), 0.002)
    rbox('wall', (W - 2.22, 0.1, H), (-2.22 - (W - 2.22) / 2, -1.55, H / 2), 0.002)
    # плинтус
    for a, b in (((W - 0.01, -D), (W - 0.01, D)), ((0.56, -D + 0.01), (W, -D + 0.01)), ((-2.19, -D), (-2.19, -1.5)), ((-W + 0.01, -1.5), (-W + 0.01, D)), ((-2.2, -D + 0.01), (-0.56, -D + 0.01))):
        rbox('white', (abs(b[0] - a[0]) + 0.02, abs(b[1] - a[1]) + 0.02, 0.09), ((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, 0.045), 0.004)
    # дверь в санузел
    for z, h in ((1.06, 2.12),):
        rbox('oak', (0.03, 0.8, h), (-2.185, -2.35, z), 0.006, 2)
        for y in (-2.79, -1.91):
            rbox('white', (0.04, 0.08, 2.2), (-2.18, y, 1.1), 0.006)
        rbox('white', (0.04, 0.96, 0.08), (-2.18, -2.35, 2.17), 0.006)
        tube('steel', [(-2.16, -2.05, 1.02), (-2.12, -2.05, 1.02), (-2.115, -2.09, 1.02), (-2.115, -2.17, 1.02)], 0.009, 8)
    # входная дверь распахнута наружу, за ней площадка с лифтом
    for x in (-0.54, 0.54):
        rbox('oak_dark', (0.09, 0.16, 2.26), (x, -D - 0.04, 1.13), 0.008)
    rbox('oak_dark', (1.17, 0.16, 0.09), (0, -D - 0.04, 2.25), 0.008)
    rbox('oak_dark', (0.05, 0.96, 2.16), (0.52, -D - 0.62, 1.09), 0.008, 2)
    for z in (0.55, 1.1, 1.65):
        rbox('walnut', (0.012, 0.74, 0.34), (0.489, -D - 0.62, z), 0.004)
    rbox('steel', (0.04, 0.05, 0.22), (0.475, -D - 1.02, 1.05), 0.008, 2)
    rbox('stone', (3.4, 2.2, 0.08), (0, -D - 1.22, -0.045), 0.002)
    rbox('ceiling', (3.4, 2.2, 0.08), (0, -D - 1.22, 2.7), 0.002)
    rbox('stone', (3.4, 0.1, 2.7), (0, -D - 2.3, 1.35), 0.002)
    for s in (-1, 1):
        rbox('stone', (0.1, 2.2, 2.7), (s * 1.7, -D - 1.22, 1.35), 0.002)
        rbox('steel', (0.42, 0.03, 2.05), (s * 0.215, -D - 2.23, 1.03), 0.003)
    rbox('steel_black', (1.02, 0.02, 0.07), (0, -D - 2.23, 2.1), 0.004)
    rbox('glow_warm', (0.5, 0.5, 0.02), (0, -D - 1.2, 2.65), 0.004)
    rbox('glow_warm', (0.08, 0.012, 0.05), (0, -D - 2.215, 2.2), 0.004)
    # прихожая: коврик, вешалка, зеркало, полка для обуви, домофон, выключатели
    rbox('grey_dark', (0.95, 0.62, 0.014), (0, -D + 0.42, 0.007), 0.005)
    rbox('oak', (0.025, 0.9, 0.16), (-2.18, -3.55, 1.72), 0.006, 2)
    for i in range(4):
        y = -3.85 + i * 0.2
        tube('steel_black', [(-2.165, y, 1.72), (-2.1, y, 1.7), (-2.08, y, 1.75)], 0.008, 6)
    for i, m in ((0, 'navy'), (2, 'sand')):
        y = -3.85 + i * 0.2
        soft(m, (0.16, 0.42, 0.95), (-2.08, y, 1.24), 3.2, 4)
        for s in (-1, 1):
            soft(m, (0.12, 0.13, 0.66), (-2.05, y + s * 0.22, 1.32), 3, 3, (s * 0.1, 0, 0))
    rbox('oak', (0.32, 0.9, 0.03), (-2.02, -3.55, 0.44), 0.006, 2)
    rbox('oak', (0.32, 0.9, 0.03), (-2.02, -3.55, 0.16), 0.006, 2)
    for s in (-1, 1):
        rbox('oak', (0.32, 0.03, 0.45), (-2.02, -3.55 + s * 0.45, 0.225), 0.006)
    for i, m in enumerate(('white', 'black', 'leather')):
        for s in (-0.045, 0.045):
            soft(m, (0.25, 0.085, 0.09), (-2.0, -3.82 + i * 0.26 + s, 0.22), 3, 3)
    rbox('steel_black', (0.62, 0.025, 1.72), (-1.3, -D + 0.015, 1.12), 0.01, 2)
    rbox('chrome', (0.58, 0.01, 1.68), (-1.3, -D + 0.03, 1.12), 0.002)
    rbox('gloss_white', (0.13, 0.03, 0.2), (0.85, -D + 0.015, 1.45), 0.01, 2)
    rbox('glow_screen', (0.09, 0.006, 0.06), (0.85, -D + 0.032, 1.48), 0.002)
    for x, y, turn in ((1.1, -D + 0.008, 0), (-2.19, -1.65, 90)):
        with place(x, y, turn):
            rbox('gloss_white', (0.085, 0.014, 0.085), (0, 0, 1.0), 0.008, 2)


# ---------- отделка по классам жилья (public/js/flat/rules.js, CLASSES) ----------
def wall_with(openings, top, y=None, material='wall'):
    """Наружная стена с проёмами (x0, x1, z0, z1): куски вокруг них."""
    y = D + 0.1 if y is None else y
    x = -W - 0.12
    for x0, x1, z0, z1 in sorted(openings):
        rbox(material, (x0 - x, 0.24, top), ((x + x0) / 2, y, top / 2), 0.002)
        if z0 > 0.02:
            rbox(material, (x1 - x0, 0.24, z0), ((x0 + x1) / 2, y, z0 / 2), 0.002)
        if top - z1 > 0.02:
            rbox(material, (x1 - x0, 0.24, top - z1), ((x0 + x1) / 2, y, (top + z1) / 2), 0.002)
        x = x1
    rbox(material, (W + 0.12 - x, 0.24, top), ((x + W + 0.12) / 2, y, top / 2), 0.002)


def frame(x0, x1, z0, z1, material, cols=2, rows=1, t=0.07, sill='white', handle=True):
    y = D + 0.1
    for i in range(cols + 1):
        x = x0 + t / 2 + (x1 - x0 - t) * i / cols
        rbox(material, (t, 0.09, z1 - z0), (x, y, (z0 + z1) / 2), 0.008, 2)
    for i in range(rows + 1):
        z = z0 + t / 2 + (z1 - z0 - t) * i / rows
        rbox(material, (x1 - x0, 0.08, t * (1 if i in (0, rows) else 0.6)), ((x0 + x1) / 2, y, z), 0.008, 2)
    sheet('glass', [(x0, y + 0.02, z0), (x1, y + 0.02, z0), (x1, y + 0.02, z1), (x0, y + 0.02, z1)], False)
    if sill and z0 > 0.2:
        rbox(sill, (x1 - x0 + 0.16, 0.3, 0.035), ((x0 + x1) / 2, D - 0.02, z0 - 0.015), 0.01, 2)
    if handle:
        rbox('steel', (0.018, 0.05, 0.13), (x0 + (x1 - x0) / cols + 0.04, D + 0.035, min(z0 + 0.75, (z0 + z1) / 2)), 0.006, 2)


def radiator(x, n):
    """Чугунная батарея с трубами."""
    for i in range(n):
        px = x + (i - (n - 1) / 2) * 0.083
        for s in (-0.03, 0.03):
            rbox('white', (0.05, 0.032, 0.5), (px, D - 0.1 + s, 0.42), 0.015, 3)
        for z in (0.2, 0.64):
            rbox('white', (0.086, 0.1, 0.07), (px, D - 0.1, z), 0.028, 3)
    end = x + n / 2 * 0.083
    for z in (0.2, 0.64):
        rod('white', (end - 0.05, D - 0.1, z), (end + 0.16, D - 0.1, z), 0.014)
    rod('white', (end + 0.16, D - 0.1, 0), (end + 0.16, D - 0.1, 2.75), 0.016)


def downlights(points, z):
    for x, y in points:
        lathe('white', [(0.06, z - 0.006), (0.045, z - 0.008)], (x, y, 0), 16)
        lathe('glow_warm', [(0.044, z - 0.009), (0.001, z - 0.009)], (x, y, 0), 16, caps=False)


def bottles(x0, x1, y, z):
    x = x0
    while x < x1:
        lathe(random.choice(('leaf_dark', 'lacquer', 'leather_dark')), [(0.036, 0), (0.037, 0.19), (0.013, 0.24), (0.013, 0.3)], (x, y, z), 12)
        x += 0.095


def shell(cls):
    [economy, comfort, business, elite, house, mansion][cls]()


def economy():
    top = 2.7  # потолок ниже, окна обычные пластиковые, под ними чугунные батареи
    rbox('ceiling', (W * 2 + 0.3, D * 2 + 0.3, 0.12), (0, 0, top + 0.06), 0.001)
    for s in (-1, 1):
        rbox('white', (0.05, D * 2, 0.05), (s * (W - 0.025), 0, top - 0.025), 0.018, 2)
        rbox('white', (W * 2, 0.05, 0.05), (0, s * (D - 0.025), top - 0.025), 0.018, 2)
    holes = [(-5.0, -3.0, 0.84, 2.26), (-1.75, -0.35, 0.84, 2.26), (0.75, 2.75, 0.84, 2.26), (2.78, 3.6, 0.03, 2.26)]
    wall_with(holes, top)
    for x0, x1, z0, z1 in holes[:3]:
        frame(x0, x1, z0, z1, 'white', 2)
        radiator((x0 + x1) / 2, 11 if x1 - x0 > 1.6 else 8)
        rod('oak', (x0 - 0.3, D - 0.14, 2.46), (x1 + 0.3, D - 0.14, 2.46), 0.014)
        for a, b in ((x0 - 0.25, x0 + 0.2), (x1 - 0.2, x1 + 0.25)):
            drape('sand', a, b, D - 0.15, 0.75, 2.46, 5, 0.035)
        drape('tulle', x0 + 0.2, x1 - 0.2, D - 0.09, 0.78, 2.45, 13, 0.018)
    # балконная дверь
    x0, x1, z0, z1 = holes[3]
    frame(x0, x1, z0, z1, 'white', 1, 1, 0.09, None)
    rbox('white', (x1 - x0 - 0.1, 0.07, 0.72), ((x0 + x1) / 2, D + 0.09, 0.42), 0.01, 2)
    # капитальная стена спальни
    rbox('wall', (0.12, D - 0.42, top), (-2.2, 0.5 + (D - 0.42) / 2, top / 2), 0.002)
    # полированная «стенка»: шкаф, антресоли, сервант
    rbox('walnut', (2.62, 0.56, 2.3), (-4.4, -1.2, 1.2), 0.008)
    for i in range(4):
        x = -5.38 + i * 0.653
        rbox('oak_dark', (0.635, 0.02, 1.56), (x, -0.912, 0.92), 0.006, 2)
        rbox('oak_dark', (0.635, 0.02, 0.52), (x, -0.912, 2.0), 0.006, 2)
        for z in (0.95, 1.82):
            ball('gold', 0.016, (x + (0.26 if i % 2 == 0 else -0.26), -0.892, z), sub=2)
    # открытая проводка-короб, розетки, часы над проёмом
    rbox('white', (0.025, 0.03, top - 0.1), (0.68, -D + 0.016, top / 2), 0.004)
    lathe('white', [(0.15, 0), (0.15, 0.03), (0.135, 0.035), (0.135, 0.022)], (-1.2, -D + 0.002, 2.32), 28, rot=(-math.pi / 2, 0, 0))
    rbox('black', (0.012, 0.008, 0.09), (-1.2, -D + 0.032, 2.36), 0.002)
    rbox('black', (0.07, 0.008, 0.012), (-1.17, -D + 0.032, 2.32), 0.002)


def comfort():
    rbox('ceiling', (W * 2 + 0.3, D * 2 + 0.3, 0.12), (0, 0, H + 0.06), 0.001)
    # короб по периметру с тёплой подсветкой
    for s in (-1, 1):
        rbox('ceiling', (0.42, D * 2, 0.12), (s * (W - 0.21), 0, H - 0.06), 0.004)
        rbox('glow_led', (0.02, D * 2 - 0.9, 0.018), (s * (W - 0.43), 0, H - 0.03), 0.002)
        rbox('ceiling', (W * 2 - 0.84, 0.42, 0.12), (0, s * (D - 0.21), H - 0.06), 0.004)
        rbox('glow_led', (W * 2 - 0.9, 0.02, 0.018), (0, s * (D - 0.43), H - 0.03), 0.002)
    # панорамное окно: низкий подоконник, рамы, стекло
    rbox('wall', (W * 2 + 0.24, 0.24, 0.28), (0, D + 0.1, 0.14), 0.002)
    rbox('wall', (W * 2 + 0.24, 0.24, 0.24), (0, D + 0.1, H - 0.12), 0.002)
    rbox('marble', (W * 2, 0.24, 0.035), (0, D + 0.07, 0.297), 0.008, 2)
    n = 7
    for i in range(n + 1):
        x = -W + i * W * 2 / n
        rbox('steel_black', (0.07, 0.1, H - 0.52), (x, D + 0.12, 0.28 + (H - 0.52) / 2), 0.008)
    for z in (0.33, H - 0.27):
        rbox('steel_black', (W * 2, 0.1, 0.06), (0, D + 0.12, z), 0.008)
    for i in (1, 5):  # створки, которые открываются
        x0, x1 = -W + i * W * 2 / n + 0.05, -W + (i + 1) * W * 2 / n - 0.05
        for x in (x0 + 0.03, x1 - 0.03):
            rbox('steel_black', (0.05, 0.07, H - 0.66), (x, D + 0.07, H / 2 + 0.03), 0.006)
        for z in (0.39, H - 0.33):
            rbox('steel_black', (x1 - x0, 0.07, 0.05), ((x0 + x1) / 2, D + 0.07, z), 0.006)
        rbox('steel', (0.018, 0.05, 0.14), (x1 - 0.03, D + 0.02, 1.35), 0.006, 2)
    sheet('glass', [(-W, D + 0.13, 0.3), (W, D + 0.13, 0.3), (W, D + 0.13, H - 0.25), (-W, D + 0.13, H - 0.25)], False)
    # шторы по краям и тюль
    rod('steel_black', (-W + 0.06, D - 0.16, H - 0.16), (W - 0.06, D - 0.16, H - 0.16), 0.012)
    for a, b in ((-W + 0.05, -W + 0.7), (-2.85, -2.3), (-2.1, -1.55), (W - 0.75, W - 0.05)):
        drape('curtain', a, b, D - 0.16, 0.02, H - 0.17, 5, 0.045)
    drape('tulle', W - 1.6, W - 0.7, D - 0.1, 0.03, H - 0.17, 9, 0.03)
    # конвектор под окном
    for x in (-4.0, 0.6, 3.4):
        rbox('white', (1.4, 0.09, 0.2), (x, D - 0.08, 0.14), 0.012, 2)
        for k in range(18):
            rbox('grey', (0.03, 0.03, 0.004), (x - 0.62 + k * 0.073, D - 0.08, 0.242), 0.001)
    # стеклянная перегородка спальни: чёрные рамы, проход у дальнего края
    y0, y1 = 0.55, D - 0.35
    for i in range(5):
        y = y0 + (y1 - y0) * i / 4
        rbox('steel_black', (0.05, 0.045, H - 0.12), (-2.2, y, (H - 0.12) / 2), 0.004)
    for z in (0.03, 1.0, 1.95, H - 0.15):
        rbox('steel_black', (0.05, y1 - y0, 0.045), (-2.2, (y0 + y1) / 2, z), 0.004)
    sheet('glass', [(-2.2, y0, 0.03), (-2.2, y1, 0.03), (-2.2, y1, H - 0.15), (-2.2, y0, H - 0.15)], False)
    # гардероб вдоль стены санузла
    rbox('oak_dark', (2.62, 0.56, 2.62), (-4.4, -1.2, 1.31), 0.008)
    for i in range(4):
        x = -5.38 + i * 0.653
        rbox('white', (0.64, 0.022, 2.5), (x, -0.91, 1.32), 0.006, 2)
        rbox('steel_black', (0.012, 0.022, 0.42), (x + (0.27 if i % 2 == 0 else -0.27), -0.888, 1.25), 0.004)
    # точечные светильники
    for x in (-4.6, -3.3, -0.9, 1.2, 3.0, 4.7):
        for y in (-2.9, 3.3) if x > -2 else (3.3,):
            lathe('white', [(0.06, H - 0.006), (0.045, H - 0.008)], (x, y, 0), 16)
            lathe('glow_warm', [(0.044, H - 0.009), (0.001, H - 0.009)], (x, y, 0), 16, caps=False)

def business():
    # парящий потолок со световым контуром, трек, рейки, окна почти от пола
    rbox('ceiling', (W * 2 + 0.3, D * 2 + 0.3, 0.12), (0, 0, H + 0.06), 0.001)
    rbox('ceiling', (W * 2 - 1.1, D * 2 - 1.1, 0.06), (0, 0, H - 0.13), 0.012, 2)
    for s in (-1, 1):
        rbox('glow_led', (0.03, D * 2 - 1.24, 0.04), (s * (W - 0.64), 0, H - 0.08), 0.004)
        rbox('glow_led', (W * 2 - 1.24, 0.03, 0.04), (0, s * (D - 0.64), H - 0.08), 0.004)
        rbox('glow_led', (0.02, D * 2, 0.025), (s * (W - 0.012), 0, H - 0.02), 0.002)  # теневой профиль
    for y, x0, x1 in ((0.75, -1.6, 4.8), (-2.05, -1.6, 4.8), (0.2, -5.1, -2.7)):  # магнитный трек
        rbox('steel_black', (x1 - x0, 0.035, 0.03), ((x0 + x1) / 2, y, H - 0.172), 0.003)
        for i in range(5):
            x = x0 + (x1 - x0) * (i + 0.5) / 5
            lathe('steel_black', [(0.032, H - 0.36), (0.034, H - 0.355), (0.034, H - 0.2)], (x, y, 0), 14)
            lathe('glow_warm', [(0.028, H - 0.361), (0.001, H - 0.361)], (x, y, 0), 14, caps=False)
    holes = [(-W + 0.05, -2.45, 0.1, 2.8), (-2.05, W - 0.05, 0.1, 2.8)]
    wall_with(holes, H)
    frame(*holes[0], 'steel_black', 3, 1, 0.05, None)
    frame(*holes[1], 'steel_black', 5, 1, 0.05, None)
    for a, b in ((-W + 0.05, -W + 0.6), (-2.8, -2.3), (-2.1, -1.7), (W - 0.6, W - 0.05)):
        drape('grey', a, b, D - 0.17, 0.02, H - 0.05, 6, 0.045)
    drape('tulle', W - 1.7, W - 0.6, D - 0.1, 0.02, H - 0.05, 12, 0.026)
    drape('tulle', -W + 0.6, -W + 1.5, D - 0.1, 0.02, H - 0.05, 10, 0.026)
    # рейки: перегородка спальни и стена у изголовья
    for i in range(29):
        rbox('walnut', (0.09, 0.035, H - 0.16), (-2.2, 0.56 + i * 0.12, (H - 0.16) / 2), 0.004)
    rbox('walnut', (0.12, 3.46, 0.06), (-2.2, 2.24, 0.03), 0.004)
    for i in range(58):
        rbox('walnut', (0.03, 0.045, H - 0.02), (-W + 0.016, -0.8 + i * 0.082, H / 2), 0.004)
    # гардероб за дымчатым стеклом со светом внутри
    rbox('steel_black', (2.62, 0.03, 2.66), (-4.4, -1.47, 1.33), 0.004)
    for x in (-5.7, -4.4, -3.1):
        rbox('steel_black', (0.03, 0.56, 2.66), (x, -1.2, 1.33), 0.004)
    for z in (0.02, 0.5, 2.1, 2.64):
        rbox('walnut', (2.6, 0.5, 0.025), (-4.4, -1.21, z), 0.003)
        rbox('glow_led', (2.5, 0.012, 0.012), (-4.4, -0.97, z - 0.02 if z > 0.1 else 0.045), 0.002)
    rod('steel', (-5.68, -1.2, 1.95), (-3.12, -1.2, 1.95), 0.012)
    for i in range(17):
        if i != 8:
            soft(random.choice(('white', 'navy', 'grey_dark', 'sand', 'black', 'linen')), (0.07, 0.4, random.uniform(0.75, 1.15)), (-5.55 + i * 0.145, -1.2, 1.36), 3, 2)
    sheet('glass_smoke', [(-5.7, -0.93, 0.03), (-3.1, -0.93, 0.03), (-3.1, -0.93, 2.63), (-5.7, -0.93, 2.63)], False)
    # тёмный портал входа
    rbox('walnut', (0.02, 1.25, H), (-2.188, -3.55, H / 2), 0.003)
    downlights([(-0.9, -3.2), (0.9, -3.2)], H - 0.16)


def elite():
    # стекло от пола до потолка, мрамор, латунь и стена-аквариум
    rbox('ceiling', (W * 2 + 0.3, D * 2 + 0.3, 0.12), (0, 0, H + 0.06), 0.001)
    for inset, drop, w in ((0.0, 0.16, 0.55), (0.55, 0.09, 0.22)):  # два уступа и латунная нить
        for s in (-1, 1):
            rbox('ceiling', (w, (D - inset) * 2, drop), (s * (W - inset - w / 2), 0, H - drop / 2), 0.004)
            rbox('ceiling', ((W - inset) * 2, w, drop), (0, s * (D - inset - w / 2), H - drop / 2), 0.004)
            rbox('gold', (0.014, (D - inset - w) * 2, 0.02), (s * (W - inset - w - 0.004), 0, H - drop + 0.008), 0.002)
            rbox('gold', ((W - inset - w) * 2, 0.014, 0.02), (0, s * (D - inset - w - 0.004), H - drop + 0.008), 0.002)
    for s in (-1, 1):
        rbox('glow_led', (0.02, (D - 0.8) * 2, 0.02), (s * (W - 0.8), 0, H - 0.02), 0.002)
        rbox('glow_led', ((W - 0.8) * 2, 0.02, 0.02), (0, s * (D - 0.8), H - 0.02), 0.002)
    holes = [(-W, W, 0.05, 2.9)]
    wall_with(holes, H, material='marble_black')
    for i in range(6):
        x = -W + 0.03 + i * (W * 2 - 0.06) / 5
        rbox('gold', (0.035, 0.09, 2.85), (x, D + 0.08, 1.47), 0.006, 2)
    for z in (0.06, 2.88):
        rbox('gold', (W * 2, 0.09, 0.03), (0, D + 0.08, z), 0.006, 2)
    sheet('glass', [(-W, D + 0.1, 0.05), (W, D + 0.1, 0.05), (W, D + 0.1, 2.9), (-W, D + 0.1, 2.9)], False)
    for a, b in ((-W + 0.05, -W + 0.75), (W - 0.8, W - 0.05)):
        drape('fluff', a, b, D - 0.2, 0.02, H - 0.17, 7, 0.055)
    # мрамор у изголовья: четыре плиты «книжкой», жилы зеркальны
    for i in range(4):
        y = -0.8 + 1.24 * (i + 0.5)
        rbox('marble', (0.03, 1.232, H - 0.16), (-W + 0.015, y, (H - 0.16) / 2), 0.003)
        s = 1 if i % 2 else -1
        for k, (u, v) in enumerate(((0.55, 0.2), (0.3, 0.9), (0.5, 1.5), (0.1, 2.1))):
            tube('marble_vein' if k % 2 else 'gold', [(-W + 0.031, y + s * u, v), (-W + 0.031, y + s * (u - 0.35), v + 0.32), (-W + 0.031, y + s * (u - 0.5), v + 0.5), (-W + 0.031, y + s * (u - 0.95 if u > 0.5 else -0.55), v + 0.72)], 0.004, 4, 5)
    rbox('gold', (0.02, 0.012, H - 0.16), (-W + 0.02, -0.81, (H - 0.16) / 2), 0.002)
    # аквариум между гостиной и спальней
    y0, y1, x0, x1 = 0.55, D - 0.35, -2.44, -2.17
    mid, long = (y0 + y1) / 2, y1 - y0
    rbox('lacquer', (x1 - x0, long, 0.62), ((x0 + x1) / 2, mid, 0.31), 0.01, 2)
    rbox('lacquer', (x1 - x0, long, H - 0.16 - 1.86), ((x0 + x1) / 2, mid, (H - 0.16 + 1.86) / 2), 0.01, 2)
    for z in (0.63, 1.85):
        rbox('gold', (x1 - x0 + 0.02, long + 0.02, 0.02), ((x0 + x1) / 2, mid, z), 0.004)
    for y in (y0 + 0.02, y1 - 0.02):
        rbox('lacquer', (x1 - x0, 0.04, 1.24), ((x0 + x1) / 2, y, 1.24), 0.004)
    rbox('glow_white', (0.2, long - 0.2, 0.012), ((x0 + x1) / 2, mid, 1.83), 0.002)
    rbox('sand', (x1 - x0 - 0.02, long - 0.06, 0.07), ((x0 + x1) / 2, mid, 0.67), 0.02, 3)
    for x in (x0, x1):
        sheet('water', [(x, y0, 0.64), (x, y1, 0.64), (x, y1, 1.84), (x, y0, 1.84)], False)
    for i in range(34):
        x, y, h = random.uniform(x0 + 0.06, x1 - 0.06), random.uniform(y0 + 0.15, y1 - 0.15), random.uniform(0.2, 0.75)
        for k in range(4):
            a = random.uniform(0, 6.3)
            tube(random.choice(('leaf', 'leaf_light', 'leaf_dark')), [(x, y, 0.69), (x + math.cos(a) * 0.02, y + math.sin(a) * 0.05, 0.69 + h * 0.5), (x + math.cos(a) * 0.03, y + math.sin(a) * 0.12, 0.69 + h * random.uniform(0.8, 1.1))], 0.007, 5, 3)
    for i in range(9):
        ball('stone', random.uniform(0.05, 0.13), (random.uniform(x0 + 0.1, x1 - 0.1), random.uniform(y0 + 0.2, y1 - 0.2), 0.72), (1, 1.3, 0.8), 2)
    for i in range(26):
        x, y, z, s = random.uniform(x0 + 0.06, x1 - 0.06), random.uniform(y0 + 0.2, y1 - 0.2), random.uniform(0.95, 1.7), random.choice((-1, 1))
        m = random.choice(('fish_a', 'fish_a', 'fish_b', 'fish_c'))
        ball(m, 0.036, (x, y, z), (0.35, 1.25, 0.72), 2)
        sheet(m, [(x, y - s * 0.035, z), (x, y - s * 0.078, z + 0.03), (x, y - s * 0.078, z - 0.03)])
    # винный шкаф и гардероб за дымчатым стеклом
    rbox('lacquer', (2.62, 0.03, 2.7), (-4.4, -1.47, 1.35), 0.004)
    for x in (-5.7, -4.85, -3.1):
        rbox('lacquer', (0.03, 0.55, 2.7), (x, -1.2, 1.35), 0.003)
        rbox('gold', (0.034, 0.012, 2.7), (x, -0.925, 1.35), 0.002)
    for z in (0.03, 0.55, 2.2, 2.68):
        rbox('lacquer', (2.6, 0.5, 0.025), (-4.4, -1.21, z), 0.003)
        rbox('glow_led', (2.55, 0.012, 0.012), (-4.4, -0.97, max(z - 0.02, 0.05)), 0.002)
    for i in range(5):
        rbox('gold', (0.82, 0.42, 0.012), (-5.27, -1.21, 0.56 + i * 0.33), 0.003)
        bottles(-5.6, -4.92, -1.15, 0.566 + i * 0.33)
    rod('gold', (-4.84, -1.2, 2.05), (-3.12, -1.2, 2.05), 0.012)
    for i in range(11):
        soft(random.choice(('white', 'black', 'fluff', 'linen', 'navy')), (0.08, 0.42, random.uniform(0.85, 1.25)), (-4.72 + i * 0.15, -1.2, 1.4), 3, 2)
    sheet('glass_smoke', [(-5.7, -0.93, 0.03), (-3.1, -0.93, 0.03), (-3.1, -0.93, 2.68), (-5.7, -0.93, 2.68)], False)
    # холл: чёрный мрамор с латунными швами
    rbox('marble_black', (0.02, 1.25, H - 0.16), (-2.188, -3.55, (H - 0.16) / 2), 0.003)
    rbox('gold', (0.022, 0.012, H - 0.16), (-2.186, -2.91, (H - 0.16) / 2), 0.002)
    for x in (-1.95, -0.72):
        rbox('gold', (0.012, 0.012, H - 0.16), (x, -D + 0.006, (H - 0.16) / 2), 0.002)
    downlights([(x, y) for x in (-4.6, -3.3, -0.9, 1.2, 3.0, 4.7) for y in ((-D + 0.28, D - 0.28) if x > -2 else (D - 0.28,))], H - 0.16)


def house():
    # свой дом: двускатный потолок из доски, балки, каменный камин, окна с переплётом
    peak = 4.5
    slope = math.hypot(D + 0.2, peak - H)
    tilt = math.atan2(peak - H, D)
    for s in (-1, 1):
        n = 24
        for i in range(n):  # доски вдоль конька
            t = (i + 0.5) / n
            y, z = s * (D + 0.15) * t, peak - (peak - H) * t * (D + 0.15) / D
            rbox('oak', (W * 2 + 0.3, slope / n + 0.012, 0.03), (0, y, z + 0.03 + (i % 2) * 0.004), 0.004, 1, (-s * tilt, 0, 0))
        for i in range(8):  # стропила
            x = -W + 0.1 + i * (W * 2 - 0.2) / 7
            rbox('oak_dark', (0.12, slope, 0.17), (x, s * D / 2, (peak + H) / 2 - 0.07), 0.012, 2, (-s * tilt, 0, 0))
    rbox('oak_dark', (W * 2, 0.2, 0.28), (0, 0, peak - 0.2), 0.02, 2)
    for y in (2.0, -0.6, -2.75):  # затяжки: на них висит свет
        rbox('oak_dark', (W * 2, 0.2, 0.22), (0, y, H + 0.11), 0.02, 2)
        for x in (-3.0, 0.4, 3.6):
            top = peak - (peak - H) * abs(y) / D
            rbox('oak_dark', (0.14, 0.14, top - H - 0.15), (x, y, (top + H) / 2 + 0.08), 0.012, 2)
    for s in (-1, 1):  # фронтоны
        bm = bmesh.new()
        f = bm.faces.new([bm.verts.new((s * (W + 0.02), y, z)) for y, z in ((-D - 0.1, H - 0.02), (D + 0.1, H - 0.02), (0, peak + 0.06))])
        bmesh.ops.solidify(bm, geom=[f], thickness=0.08)
        obj_from(bm, 'wall', False)
    holes = [(-5.1, -3.1, 0.55, 2.5), (-1.7, 0.1, 0.55, 2.5), (0.9, 4.7, 0.06, 2.5)]
    wall_with(holes, H)
    for k, (x0, x1, z0, z1) in enumerate(holes):
        frame(x0, x1, z0, z1, 'walnut', 4 if k == 2 else 2, 3 if k == 2 else 2, 0.09, 'oak', k < 2)
        for z, h in ((z1 + 0.07, 0.14),):
            rbox('oak_dark', (x1 - x0 + 0.34, 0.05, h), ((x0 + x1) / 2, D - 0.03, z), 0.01, 2)
        for x in (x0 - 0.07, x1 + 0.07):
            rbox('oak_dark', (0.14, 0.05, z1 - (z0 if k < 2 else 0)), (x, D - 0.03, (z1 + (z0 if k < 2 else 0)) / 2), 0.01, 2)
        rod('steel_black', (x0 - 0.35, D - 0.12, 2.75), (x1 + 0.35, D - 0.12, 2.75), 0.014)
        for a, b in ((x0 - 0.32, x0 + 0.1), (x1 - 0.1, x1 + 0.32)):
            drape('linen', a, b, D - 0.13, 0.03 if k == 2 else 0.35, 2.75, 5, 0.04)
    # камин в проёме между гостиной и спальней, труба до крыши
    x0, x1, y0, y1 = -2.5, -1.9, 0.5, 2.05
    random.seed(4)
    rbox('stone', (x1 - x0 - 0.1, y1 - y0 - 0.1, 0.32), ((x0 + x1) / 2, (y0 + y1) / 2, 0.16), 0.01)
    rbox('stone', (x1 - x0 - 0.1, y1 - y0 - 0.1, 2.9), ((x0 + x1) / 2, (y0 + y1) / 2, 2.6), 0.01)
    for y in (y0 + 0.17, y1 - 0.17):
        rbox('stone', (x1 - x0 - 0.1, 0.24, 1.0), ((x0 + x1) / 2, y, 0.75), 0.01)
    rbox('black', (0.03, y1 - y0 - 0.3, 0.9), ((x0 + x1) / 2 - 0.05, (y0 + y1) / 2, 0.75), 0.004)
    z = 0
    while z < 3.95:  # дикий камень рядами
        h = random.uniform(0.13, 0.2)
        for side in range(4):
            long = (y1 - y0) if side < 2 else (x1 - x0)
            u = 0
            while u < long - 0.02:
                w = min(random.uniform(0.18, 0.42), long - u)
                c = u + w / 2
                hole = side == 0 and 0.33 < z + h / 2 < 1.17 and 0.28 < c < long - 0.28
                if not hole:
                    at = (x1 - 0.045, y0 + c) if side == 0 else (x0 + 0.045, y0 + c) if side == 1 else (x0 + c, y0 + 0.045) if side == 2 else (x0 + c, y1 - 0.045)
                    size = (random.uniform(0.09, 0.13), w - 0.014, h - 0.014) if side < 2 else (w - 0.014, random.uniform(0.09, 0.13), h - 0.014)
                    rbox(random.choice(('stone', 'stone', 'stone_warm', 'stone_dark')), size, (*at, z + h / 2), 0.022)
                u += w
        z += h
    rbox('oak_dark', (0.3, 1.75, 0.13), (x1 + 0.08, (y0 + y1) / 2, 1.3), 0.02, 3)
    rbox('stone_dark', (0.42, 1.5, 0.07), (x1 + 0.18, (y0 + y1) / 2, 0.035), 0.015, 2)
    for i, (y, r) in enumerate(((-0.16, 0.06), (0.14, 0.055), (0, 0.05))):
        rod('oak_dark', (x1 - 0.32, (y0 + y1) / 2 + y - 0.2, 0.39 + (i == 2) * 0.1), (x1 - 0.16, (y0 + y1) / 2 + y + 0.24, 0.39 + (i == 2) * 0.12), r, 10)
    for i in range(9):
        y, h = (y0 + y1) / 2 + random.uniform(-0.26, 0.26), random.uniform(0.18, 0.42)
        lathe('glow_fire', [(0.045, 0), (0.06, h * 0.25), (0.03, h * 0.65), (0.002, h)], (x1 - 0.24 + random.uniform(-0.05, 0.05), y, 0.42), 9)
    for y, m, h in ((0.72, 'clay', 0.2), (1.8, 'terracotta', 0.26)):
        vase(x1 + 0.08, y, 1.365, m, h, 4)
    # антресоль над санузлом: настил, перила, лестница-стремянка
    rbox('oak', (3.62, 2.82, 0.06), (-W + 1.78, -D + 1.39, H + 0.03), 0.006)
    for i in range(20):
        rbox('oak_dark', (0.03, 0.03, 0.8), (-W + 0.1 + i * 0.184, -1.48, H + 0.45), 0.006)
    for i in range(14):
        rbox('oak_dark', (0.03, 0.03, 0.62 if i < 3 else 0.8), (-2.17, -D + 0.45 + i * 0.175, H + (0.36 if i < 3 else 0.45)), 0.006)
    rbox('oak_dark', (3.62, 0.06, 0.05), (-W + 1.78, -1.48, H + 0.86), 0.012, 2)
    rbox('oak_dark', (0.06, 2.0, 0.05), (-2.17, -2.5, H + 0.86), 0.012, 2)
    # гардероб из дуба с филёнкой
    rbox('oak_dark', (2.62, 0.56, 2.62), (-4.4, -1.2, 1.31), 0.008)
    for i in range(4):
        x = -5.38 + i * 0.653
        rbox('oak', (0.64, 0.022, 2.5), (x, -0.91, 1.32), 0.006, 2)
        for z, h in ((0.65, 0.95), (1.85, 1.2)):
            rbox('oak_dark', (0.44, 0.012, h), (x, -0.896, z), 0.004)
            rbox('oak', (0.38, 0.016, h - 0.06), (x, -0.893, z), 0.006, 2)
        ball('steel_black', 0.018, (x + (0.27 if i % 2 == 0 else -0.27), -0.885, 1.25), sub=2)
    # вагонка по низу стен
    for x0, x1, y in ((0.62, W, -D + 0.012), (-2.18, -0.62, -D + 0.012)):
        n = round((x1 - x0) / 0.11)
        for i in range(n):
            rbox('oak', ((x1 - x0) / n - 0.006, 0.02, 1.0), (x0 + (x1 - x0) * (i + 0.5) / n, y, 0.58), 0.004)
        rbox('oak_dark', (x1 - x0, 0.045, 0.05), ((x0 + x1) / 2, y + 0.01, 1.1), 0.01, 2)


def mansion():
    # особняк: зал в два света, арочные окна, винтовая лестница на галерею, лепнина с золотом
    top = 5.2
    rbox('ceiling', (W * 2 + 0.3, D * 2 + 0.3, 0.12), (0, 0, top + 0.06), 0.001)
    for s in (-1, 1):  # стены выше трёх метров
        rbox('wall', (0.12, D * 2 + 0.24, top - H), (s * (W + 0.06), 0, (top + H) / 2), 0.002)
    rbox('wall', (W * 2, 0.12, top - H), (0, -D - 0.06, (top + H) / 2), 0.002)
    for k, (d, z) in enumerate(((0.1, 0.05), (0.2, 0.03), (0.06, 0.13))):  # карниз
        for s in (-1, 1):
            rbox('white', (d, D * 2, 0.07), (s * (W - d / 2), 0, top - z), 0.02, 2)
            rbox('white', (W * 2, d, 0.07), (0, s * (D - d / 2), top - z), 0.02, 2)
    for s in (-1, 1):
        rbox('gold', (0.025, D * 2, 0.025), (s * (W - 0.012), 0, top - 0.24), 0.006, 2)
        rbox('gold', (W * 2, 0.025, 0.025), (0, s * (D - 0.012), top - 0.24), 0.006, 2)
        rbox('glow_led', (0.02, D * 2 - 0.5, 0.02), (s * (W - 0.21), 0, top - 0.02), 0.002)
        rbox('glow_led', (W * 2 - 0.5, 0.02, 0.02), (0, s * (D - 0.21), top - 0.02), 0.002)
    for x, y, r in ((2.75, 2.1, 0.62), (2.2, -0.6, 0.45), (-3.9, 1.9, 0.45)):  # розетки и цепи под люстры
        lathe('white', [(r, 0.05), (r, 0.02), (r * 0.86, 0.0), (r * 0.8, 0.02), (r * 0.42, 0.02), (r * 0.36, -0.01), (0.05, -0.02)], (x, y, top - 0.05), 40, 0.03, 16)
        rod('gold', (x, y, H - 0.05), (x, y, top - 0.03), 0.011, 8)
        lathe('gold', [(0.1, 0), (0.1, 0.02), (0.02, 0.09)], (x, y, H - 0.02), 20)
    # арочные окна
    r, z0, z1 = 0.78, 0.32, 3.55
    centers = (-4.6, -3.0 + 0.02, -1.05, 0.95, 2.85, 4.72)
    holes = [(c - r, c + r, z0, z1 + r) for c in centers]
    wall_with(holes, top)
    for c in centers:
        for s in (-1, 1):  # пазухи арки
            for a in range(8):
                p, q = ((c + s * r * math.cos(t * math.pi / 16), z1 + r * math.sin(t * math.pi / 16)) for t in (a, a + 1))
                bm, up = bmesh.new(), z1 + r + 0.01
                bmesh.ops.convex_hull(bm, input=[bm.verts.new((x, y, z)) for x, z in (p, q, (p[0], up), (q[0], up)) for y in (D - 0.02, D + 0.22)])
                obj_from(bm, 'wall', False)
        arc = [(c + r * math.cos(a * math.pi / 16), D - 0.03, z1 + r * math.sin(a * math.pi / 16)) for a in range(17)]
        tube('white', arc, 0.045, 8, 1)
        tube('gold', [(x, y - 0.03, z) for x, y, z in arc], 0.012, 6, 1)
        for s in (-1, 1):
            rbox('white', (0.09, 0.07, z1 - z0), (c + s * r, D - 0.03, (z0 + z1) / 2), 0.02, 2)
        rbox('white', (0.05, 0.08, z1 + r - z0), (c, D + 0.1, (z0 + z1 + r) / 2), 0.008)
        for z in (z0 + 0.03, 1.35, 2.45, z1):
            rbox('white', (r * 2, 0.08, 0.05), (c, D + 0.1, z), 0.008)
        for a in (math.pi / 4, 3 * math.pi / 4):
            rod('white', (c, D + 0.1, z1), (c + math.cos(a) * r, D + 0.1, z1 + math.sin(a) * r), 0.02, 6)
        sheet('glass', [(c - r, D + 0.12, z0), (c + r, D + 0.12, z0), (c + r, D + 0.12, z1 + r), (c - r, D + 0.12, z1 + r)], False)
        rbox('marble', (r * 2 + 0.2, 0.32, 0.045), (c, D - 0.02, z0 - 0.02), 0.012, 2)
        ball('gold', 0.05, (c, D - 0.05, z1 + r + 0.03), (1.3, 0.6, 1.5), 2)
    for x in (-3.79, -2.02, -0.05, 1.9, 3.79):  # пилястры между окнами
        rbox('white', (0.2, 0.06, 4.1), (x, D - 0.03, 2.05), 0.01, 2)
        for k in (-0.06, 0, 0.06):
            rbox('gold' if k == 0 else 'white', (0.012, 0.014, 3.5), (x + k, D - 0.064, 2.0), 0.004)
        for z, w in ((0.12, 0.28), (3.98, 0.27), (4.1, 0.33)):
            rbox('white', (w, 0.12, 0.12 if z > 1 else 0.24), (x, D - 0.05, z), 0.02, 2)
        ball('gold', 0.055, (x, D - 0.1, 3.86), (1.5, 0.5, 1.2), 2)
    # перегородка спальни: белая с золотыми рамами и зеркалами
    y0, y1 = 1.0, D - 0.3
    rbox('white', (0.12, y1 - y0, 3.0), (-2.22, (y0 + y1) / 2, 1.5), 0.006)
    rbox('white', (0.24, y1 - y0 + 0.1, 0.12), (-2.22, (y0 + y1) / 2, 3.05), 0.025, 3)
    for y in (1.5, 2.475, 3.45):
        for side in (-1, 1):
            x = -2.22 + side * 0.066
            rbox('chrome', (0.006, 0.76, 2.0), (x, y, 1.62), 0.001)
            for s in (-1, 1):
                rbox('gold', (0.022, 0.03, 2.06), (x, y + s * 0.39, 1.62), 0.006, 2)
                rbox('gold', (0.022, 0.8, 0.03), (x, y, 1.62 + s * 1.015), 0.006, 2)
    # галерея над санузлом
    rbox('white', (3.7, 2.95, 0.16), (-W + 1.82, -D + 1.44, H + 0.08), 0.02, 2)
    rbox('gold', (0.02, 2.95, 0.03), (-W + 3.68, -D + 1.44, H + 0.05), 0.006, 2)
    rbox('gold', (3.7, 0.02, 0.03), (-W + 1.82, -D + 2.92, H + 0.05), 0.006, 2)

    def rail(pts):
        n = 0
        for a, b in zip(pts, pts[1:]):
            a, b = Vector(a), Vector(b)
            m = max(1, round((b - a).length / 0.14))
            for i in range(m + (b == Vector(pts[-1]))):
                p = a.lerp(b, i / m)
                rod('steel_black', p, p + Vector((0, 0, 0.88)), 0.009, 6)
                if n % 2:
                    ball('gold', 0.022, p + Vector((0, 0, 0.45)), (1, 1, 1.5), 1)
                n += 1
        tube('walnut', [tuple(Vector(p) + Vector((0, 0, 0.9))) for p in pts], 0.028, 8, 1)
    rbox('white', (1.1, 1.02, 0.16), (-2.47, -0.87, H + 0.08), 0.02, 2)  # мостик к лестнице
    rail([(-W + 0.05, -1.38, H + 0.16), (-2.98, -1.38, H + 0.16), (-2.98, -0.4, H + 0.16), (-1.96, -0.4, H + 0.16)])
    rail([(-1.96, -1.34, H + 0.16), (-2.1, -1.4, H + 0.16), (-2.1, -D + 0.05, H + 0.16)])
    # винтовая лестница: от зала к галерее, 17 ступеней вокруг столба
    cx, cy, R, steps = -1.2, -0.45, 0.82, 17
    start, turn = math.radians(140), math.radians(-300)
    lathe('steel_black', [(0.05, 0), (0.05, H + 1.1), (0.0, H + 1.16)], (cx, cy, 0), 18)
    ball('gold', 0.075, (cx, cy, H + 1.2), sub=3)
    line = []
    for i in range(steps):
        a, z = start + turn * i / (steps - 1), (i + 1) * (H + 0.16) / steps
        half = math.radians(12)
        bm = bmesh.new()
        f = bm.faces.new([bm.verts.new((cx + math.cos(a + b) * q, cy + math.sin(a + b) * q, z)) for q, b in ((0.05, -half * 1.5), (R, -half), (R * 1.01, 0), (R, half), (0.05, half * 1.5))])
        bmesh.ops.solidify(bm, geom=[f], thickness=0.045)
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
        obj_from(bm, 'walnut', False)
        line.append((cx + math.cos(a) * (R - 0.03), cy + math.sin(a) * (R - 0.03), z))
        rod('gold', (cx + math.cos(a) * 0.05, cy + math.sin(a) * 0.05, z - 0.05), (cx + math.cos(a) * R, cy + math.sin(a) * R, z - 0.05), 0.01, 6)
    for p in line:
        rod('steel_black', p, (p[0], p[1], p[2] + 0.88), 0.01, 6)
        ball('gold', 0.02, (p[0], p[1], p[2] + 0.45), (1, 1, 1.5), 1)
    tube('walnut', [(x, y, z + 0.9) for x, y, z in line], 0.028, 8, 3)
    tube('steel_black', [(x, y, z - 0.03) for x, y, z in line], 0.03, 8, 3)
    # гардероб с золотыми рамами: ниже галереи
    rbox('white', (2.2, 0.56, 2.62), (-4.62, -1.2, 1.31), 0.008)
    for i in range(3):
        x = -5.36 + i * 0.73
        rbox('gloss_white', (0.71, 0.022, 2.5), (x, -0.91, 1.32), 0.006, 2)
        for s in (-1, 1):
            rbox('gold', (0.016, 0.014, 2.16), (x + s * 0.26, -0.894, 1.32), 0.004)
            rbox('gold', (0.536, 0.014, 0.016), (x, -0.894, 1.32 + s * 1.08), 0.004)
        ball('gold', 0.02, (x + (0.31 if i % 2 == 0 else -0.31), -0.88, 1.25), sub=2)
    # лепные рамы на стенах
    for x0, x1, y in ((-2.05, -0.72, -D), (0.72, 1.62, -D)):
        for z0, z1 in ((0.25, 0.95), (1.1, 2.75)) if x0 > 0 else ((3.4, 4.7),):
            for s in (x0 + 0.1, x1 - 0.1):
                rbox('white', (0.035, 0.03, z1 - z0), (s, y + 0.015, (z0 + z1) / 2), 0.01, 2)
            for z in (z0, z1):
                rbox('white', (x1 - x0 - 0.165, 0.03, 0.035), ((x0 + x1) / 2, y + 0.015, z), 0.01, 2)
    for i in range(3):
        y = -2.7 + i * 2.75
        for s in (-1.2, 1.2):
            for wall in (-1, 1):
                rbox('white', (0.03, 0.035, 1.35), (wall * (W - 0.015), y + s, 4.05), 0.01, 2)
        for z in (3.38, 4.72):
            for wall in (-1, 1):
                rbox('white', (0.03, 2.43, 0.035), (wall * (W - 0.015), y, z), 0.01, 2)
        for wall in (-1, 1):  # бра
            lathe('gold', [(0.05, 0), (0.06, 0.02), (0.02, 0.05)], (wall * (W - 0.06), y, 3.8), 14)
            for s in (-0.09, 0.09):
                tube('gold', [(wall * (W - 0.03), y, 3.82), (wall * (W - 0.13), y + s * 0.7, 3.78), (wall * (W - 0.14), y + s, 3.9)], 0.008, 6)
                lathe('glow_warm', [(0.022, 0), (0.03, 0.05), (0.002, 0.12)], (wall * (W - 0.14), y + s, 3.92), 12)


# ---------- диван (комната: x 0.5, лицом к телевизору на востоке) ----------
def coffee(x, y, kind):
    if kind == 1:
        rbox('oak', (0.55, 0.95, 0.035), (x, y, 0.38), 0.012, 2)
        for a in (-1, 1):
            for b in (-1, 1):
                rod('steel_black', (x + a * 0.22, y + b * 0.4, 0), (x + a * 0.2, y + b * 0.38, 0.37), 0.011)
    else:
        for dx, dy, r, h in ((0, 0.2, 0.4, 0.4), (0.12, -0.42, 0.29, 0.31)):
            top = 'marble' if kind == 2 else 'marble_black'
            lathe(top, [(r - 0.01, h - 0.028), (r, h - 0.02), (r, h - 0.006), (r - 0.008, h)], (x + dx, y + dy, 0), 36)
            for k in range(3):
                a = k * 2.094 + dx * 5
                rod('gold' if kind == 2 else 'steel_black', (x + dx + math.cos(a) * r * 0.85, y + dy + math.sin(a) * r * 0.85, 0), (x + dx + math.cos(a) * r * 0.5, y + dy + math.sin(a) * r * 0.5, h - 0.03), 0.011)
    h = 0.4
    cup(x - 0.05, y + 0.28, h)
    for i, m in enumerate(('book_b', 'book_c', 'book_a')):
        rbox(m, (0.17 - i * 0.012, 0.24 - i * 0.02, 0.028), (x + 0.06, y - 0.02 + (0 if kind == 1 else 0.12), h + 0.014 + i * 0.028), 0.004, 1, (0, 0, i * 0.2))


def sofa(kind):
    cloth, seat = {1: ('grey', 'grey'), 2: ('linen', 'linen'), 3: ('leather', 'leather')}[kind]
    long, deep = {1: (2.1, 0.9), 2: (2.9, 0.98), 3: (2.35, 0.95)}[kind]
    with place(0.95, 2.1, 90):  # лицом на восток
        arm = {1: 0.16, 2: 0.24, 3: 0.24}[kind]
        soft(cloth, (long, deep, 0.26), (0, 0, 0.25), 9, 4)
        soft(cloth, (long, 0.24, 0.62 if kind != 3 else 0.52), (0, deep / 2 - 0.12, 0.5), 7, 5)
        for s in (-1, 1):
            if kind == 3:  # круглые подлокотники
                rod(cloth, (s * (long / 2 - 0.02), -deep / 2 + 0.03, 0.58), (s * (long / 2 - 0.02), deep / 2 - 0.05, 0.6), 0.13, 20)
                soft(cloth, (arm, deep - 0.04, 0.5), (s * (long / 2 - 0.08), 0, 0.36), 9, 4)
                for r in (0.09, 0.05):
                    lathe('leather_dark', [(r, 0), (r, 0.006), (r - 0.012, 0.006)], (s * (long / 2 - 0.02), -deep / 2 + 0.028, 0.58), 18, rot=(math.pi / 2, 0, 0))
            elif not (kind == 2 and s > 0):
                soft(cloth, (arm, deep, 0.6), (s * (long / 2 - arm / 2), 0, 0.36), 9, 4)
        n = {1: 2, 2: 3, 3: 2}[kind]
        x0, x1 = -long / 2 + arm, long / 2 - (arm if kind != 2 else 0)
        for i in range(n):
            w = (x1 - x0) / n
            x = x0 + w * (i + 0.5)
            soft(seat, (w - 0.012, deep - 0.24, 0.17), (x, -0.1, 0.45), 5.5, 6, sag=0.06)
            if kind != 3:
                soft(seat, (w - 0.02, 0.19, 0.46), (x, deep / 2 - 0.3, 0.72), 3.6, 6, (-0.2, 0, 0))
        if kind == 2:  # оттоманка у окна
            soft(cloth, (1.0, 0.85, 0.26), (long / 2 - 0.5, -deep / 2 - 0.42, 0.25), 9, 4)
            soft(seat, (0.98, 0.9, 0.17), (long / 2 - 0.5, -deep / 2 - 0.36, 0.45), 5.5, 6, sag=0.05)
            soft('grey_dark', (0.62, 0.95, 0.03), (long / 2 - 0.5, -deep / 2 - 0.34, 0.545), 8, 6, (0, 0, 0.08))
        if kind == 3:  # каретная стяжка: пуговицы на спинке
            for r in range(2):
                for i in range(9 + r):
                    ball('leather_dark', 0.017, (-0.9 + i * 0.2 + (0.1 if not r else 0) - r * 0.0, deep / 2 - 0.243, 0.62 + r * 0.12), (1, 0.5, 1), 1)
            for i in range(16):
                ball('gold', 0.008, (-long / 2 + 0.12 + i * (long - 0.24) / 15, -deep / 2 + 0.005, 0.19), sub=1)
        for i, (x, m, a) in enumerate({1: ((-0.72, 'mustard', 0.25),), 2: ((-1.0, 'navy', 0.3), (-0.7, 'mustard', 0.1), (0.95, 'green', -0.2)), 3: ((-0.78, 'felt_cream', 0.25), (0.76, 'green', -0.25))}[kind]):
            soft(m, (0.44, 0.17, 0.44), (x, 0.06, 0.72), 2.6, 6, (-0.35, a, a * 0.6))
        for s in (-1, 1):
            for y in (-deep / 2 + 0.1, deep / 2 - 0.1):
                lathe('oak_dark' if kind != 2 else 'gold', [(0.018, 0), (0.03, 0.13)], (s * (long / 2 - 0.12), y, 0), 10)
    if kind == 3:  # кресло напротив окна
        with place(2.75, 3.62, 0):
            soft(cloth, (0.84, 0.8, 0.26), (0, 0, 0.26), 9, 4)
            soft(cloth, (0.84, 0.2, 0.52), (0, 0.32, 0.52), 7, 5)
            soft(cloth, (0.5, 0.6, 0.16), (0, -0.08, 0.44), 5, 5, sag=0.05)
            for s in (-1, 1):
                rod(cloth, (s * 0.36, -0.37, 0.56), (s * 0.36, 0.36, 0.58), 0.1, 18)
                soft(cloth, (0.18, 0.76, 0.42), (s * 0.34, 0, 0.36), 9, 4)
                for y in (-0.32, 0.32):
                    lathe('oak_dark', [(0.018, 0), (0.028, 0.14)], (s * 0.34, y, 0), 10)
    coffee(2.55 if kind != 2 else 2.75, 1.75 if kind == 2 else 2.0, kind)


# ---------- телевизор на восточной стене ----------
def telly(w, z, y=0.0):
    h = w * 0.5625
    rbox('black', (w + 0.02, 0.045, h + 0.02), (0, y, z), 0.008, 2)
    rbox('screen_tv', (w, 0.004, h), (0, y - 0.0245, z), 0.0005)


mat('screen_tv', (90, 130, 170), 0.2)


def tv(kind):
    with place(W - 0.02, 2.1, -90):  # лицом на запад
        if kind == 1:
            rbox('oak', (1.6, 0.4, 0.42), (0, -0.22, 0.33), 0.01, 2)
            for i in (-1, 1):
                rbox('white', (0.76, 0.02, 0.36), (i * 0.39, -0.425, 0.33), 0.006, 2)
            for i in (-1, 1):
                for y in (-0.36, -0.08):
                    rod('steel_black', (i * 0.7, y, 0), (i * 0.68, y, 0.13), 0.013)
            telly(1.2, 0.95, -0.2)
            rbox('black', (0.5, 0.22, 0.015), (0, -0.22, 0.548), 0.004, 2)
            rbox('black', (0.06, 0.04, 0.09), (0, -0.2, 0.59), 0.004)
            rbox('gloss_white', (0.11, 0.24, 0.3), (0.65, -0.22, 0.69), 0.02, 3)
            vase(-0.68, -0.22, 0.54, 'terracotta', 0.2, 4)
        else:
            wide = 3.3
            if kind == 2:  # рейки во всю стену, за экраном свет
                rbox('oak_dark', (wide, 0.02, H - 0.13), (0, -0.01, (H - 0.13) / 2), 0.002)
                for i in range(48):
                    rbox('oak', (0.04, 0.03, H - 0.13), (-wide / 2 + 0.035 + i * wide / 48, -0.035, (H - 0.13) / 2), 0.004)
                rbox('gloss_white', (wide - 0.2, 0.42, 0.3), (0, -0.26, 0.42), 0.01, 2)
                rbox('glow_led', (wide - 0.35, 0.02, 0.012), (0, -0.1, 0.262), 0.002)
                rbox('steel_black', (wide - 0.2, 0.426, 0.012), (0, -0.26, 0.42), 0.002)
            else:  # мрамор, биокамин, полки по бокам
                rbox('marble', (wide, 0.1, H - 0.13), (0, -0.05, (H - 0.13) / 2), 0.004)
                for k in range(7):
                    pts, x, z = [], -wide / 2 + random.uniform(0, 1.6), random.uniform(0.1, 2.6)
                    while x < wide / 2 - 0.05 and len(pts) < 14 and 0.05 < z < H - 0.2:
                        pts.append((x, z))
                        x += random.uniform(0.1, 0.26)
                        z += random.uniform(-0.08, 0.16)
                    if len(pts) > 3:
                        ribbon('marble_vein', pts, 0.008, -0.1, 0.001)
                rbox('marble_black', (wide, 0.42, 0.1), (0, -0.21, 0.3), 0.008, 2)
                rbox('black', (1.7, 0.06, 0.4), (0, -0.105, 0.6), 0.006)
                rbox('glass_smoke', (1.66, 0.008, 0.36), (0, -0.142, 0.6), 0.001)
                for i in range(22):  # пламя
                    x, h = -0.72 + i * 0.0685, random.uniform(0.1, 0.24)
                    lathe('glow_fire', [(0.001, 0), (0.024, h * 0.25), (0.016, h * 0.6), (0.001, h)], (x, -0.15 + random.uniform(-0.01, 0.01), 0.43), 7)
                rbox('stone', (1.6, 0.05, 0.03), (0, -0.15, 0.425), 0.008)
                for s in (-1, 1):
                    for k in range(4):
                        rbox('walnut', (0.42, 0.24, 0.025), (s * 1.42, -0.2, 0.75 + k * 0.52), 0.004)
                        rbox('glow_led', (0.38, 0.012, 0.008), (s * 1.42, -0.12, 0.733 + k * 0.52), 0.001)
                    books(s * 1.42 - 0.19, s * 1.42 + 0.12, -0.2, 0.763, 0.26)
                    books(s * 1.42 - 0.1, s * 1.42 + 0.19, -0.2, 0.763 + 1.04, 0.24)
                    vase(s * 1.42, -0.2, 0.763 + 0.52, 'gloss_white' if s > 0 else 'terracotta', 0.2, 0)
                    ball('gold', 0.07, (s * 1.42, -0.2, 0.833 + 1.56), sub=3)
            w = 2.05 if kind == 2 else 1.75
            z = 1.42 if kind == 2 else 1.5
            telly(w, z, -0.1 if kind == 2 else -0.14)
            rbox('glow_led', (w - 0.2, 0.012, w * 0.5625 - 0.2), (0, -0.062 if kind == 2 else -0.107, z), 0.001)
            if kind == 2:
                vase(-1.3, -0.26, 0.57, 'black', 0.26)
                rbox('black', (1.0, 0.09, 0.07), (0, -0.3, 0.605), 0.02, 3)
                for i in range(3):
                    rbox(('book_c', 'book_b', 'book_a')[i], (0.24 - i * 0.02, 0.17, 0.028), (1.25, -0.27, 0.584 + i * 0.028), 0.004)


# ---------- кровать (голова у западной стены) ----------
def bed(kind):
    wide, long = {1: (1.4, 2.0), 2: (1.8, 2.05), 3: (2.0, 2.05)}[kind]
    with place(-W + 0.05, 1.75, 90):  # изголовье сзади (+Y вещи), ноги к минус Y
        m, base = {1: ('oak', 'oak'), 2: ('grey_dark', 'grey_dark'), 3: ('sand', 'walnut')}[kind]
        y1 = -0.1
        if kind == 3:
            rbox('walnut', (wide + 0.7, long + 0.45, 0.16), (0, -long / 2 - 0.12, 0.16), 0.01, 2)
            for s in (-1, 1):
                rbox('glow_led', (0.012, long + 0.2, 0.012), (s * (wide / 2 + 0.3), -long / 2 - 0.12, 0.07), 0.002)
            rbox('glow_led', (wide + 0.5, 0.012, 0.012), (0, -long - 0.3, 0.07), 0.002)
        else:
            rbox(base, (wide + 0.1, long + 0.08, 0.2), (0, y1 - long / 2, 0.22), 0.03, 3)
            for s in (-1, 1):
                for y in (y1 - 0.15, y1 - long + 0.1):
                    lathe('oak_dark', [(0.022, 0), (0.03, 0.13)], (s * (wide / 2 - 0.08), y, 0), 10)
        # изголовье
        if kind == 1:
            for z in (0.5, 0.72, 0.94):
                rbox('oak', (wide + 0.1, 0.03, 0.14), (0, -0.05, z), 0.01, 2)
            for s in (-1, 1):
                rbox('oak', (0.07, 0.05, 1.05), (s * (wide / 2 + 0.02), -0.05, 0.52), 0.01, 2)
        else:
            n, tall = (6, 0.98) if kind == 2 else (9, 1.2)
            w = (wide + (0.12 if kind == 2 else 1.5)) / n
            for i in range(n):
                soft(m, (w - 0.004, 0.13, tall), ((i - (n - 1) / 2) * w, -0.05, tall / 2 + 0.18), 8, 4)
            if kind == 3:
                rbox('glow_led', (wide + 1.4, 0.012, 0.012), (0, -0.0, tall + 0.2), 0.002)
        z = 0.42
        soft('white', (wide, long, 0.24), (0, y1 - long / 2, z), 9, 5)
        # одеяло: складки по краю
        quilt = {1: 'navy', 2: 'linen', 3: 'snow'}[kind]
        soft(quilt, (wide + 0.12, long * 0.7, 0.2), (0, y1 - long * 0.65, z + 0.08), 7, 8)
        soft({1: 'white', 2: 'grey', 3: 'sand'}[kind], (wide + 0.13, 0.3, 0.12), (0, y1 - long * 0.36, z + 0.15), 5, 6)
        if kind > 1:
            soft({2: 'mustard', 3: 'green'}[kind], (wide + 0.15, 0.55, 0.05), (0.02, y1 - long * 0.84, z + 0.18), 7, 8, (0, 0, 0.03))
        for s in (-1, 1):
            soft('snow', (wide * 0.42, 0.42, 0.17), (s * wide * 0.23, y1 - 0.28, z + 0.2), 2.8, 6, (0.35, 0, 0))
            if kind > 1:
                soft(m if kind == 2 else 'linen', (0.46, 0.3, 0.14), (s * wide * 0.2, y1 - 0.5, z + 0.24), 2.6, 6, (0.6, 0, 0))
        # тумбы и лампы
        for s in ((1,) if kind == 1 else (-1, 1)):
            x = s * (wide / 2 + (0.36 if kind < 3 else 0.62))
            top = 0.5 if kind < 3 else 0.46
            rbox('oak' if kind == 1 else 'walnut', (0.44, 0.38, 0.3), (x, -0.25, top - 0.15), 0.01, 2)
            rbox('steel_black' if kind == 1 else 'gold', (0.16, 0.012, 0.012), (x, -0.448, top - 0.1), 0.003)
            for a in (-1, 1):
                for b in (-1, 1):
                    rod('steel_black' if kind == 1 else 'gold', (x + a * 0.18, -0.25 + b * 0.15, 0), (x + a * 0.18, -0.25 + b * 0.15, top - 0.3), 0.01)
            if kind == 3:
                rod('gold', (x, -0.18, H - 0.13), (x, -0.18, 1.32), 0.004, 6)
                ball('glow_warm', 0.09, (x, -0.18, 1.24), sub=3)
                lathe('gold', [(0.03, 0.0), (0.034, 0.05), (0.012, 0.07)], (x, -0.18, 1.3), 14)
            else:
                lathe('terracotta' if kind == 1 else 'gloss_white', [(0.055, 0), (0.075, 0.07), (0.05, 0.16), (0.014, 0.2), (0.012, 0.25)], (x + 0.06, -0.2, top), 18)
                lamp_shade('linen', 0.13, 0.09, 0.17, (x + 0.06, -0.2, top + 0.23))
            rbox('book_d', (0.13, 0.19, 0.025), (x - 0.12, -0.28, top + 0.013), 0.003, 1, (0, 0, 0.3))
        # коврик у кровати
        soft('felt_cream', (wide + 0.9 if kind > 1 else 1.0, 0.75, 0.025), (0, -long - 0.42, 0.013), 9, 5)


# ---------- кухня вдоль южной стены, x 1.75…5.7 ----------
def kitchen(kind):
    front, top, body, metal = {1: ('gloss_white', 'oak', 'white', 'steel'), 2: ('oak', 'marble', 'white', 'steel_black'), 3: ('black', 'marble_black', 'black', 'gold')}[kind]
    with place(0, -D, 180):  # лицом к окну; своё x = −x комнаты
        # колонна: холодильник и духовка у входа
        def door(x, w, z0, z1, m=front, y=-0.6, handle=0):
            rbox(m, (w - 0.006, 0.02, z1 - z0 - 0.006), (x, y - 0.01, (z0 + z1) / 2), 0.004, 2)
            if handle:
                rbox(metal, (0.012, 0.022, min(0.3, (z1 - z0) * 0.4)), (x + handle * (w / 2 - 0.05), y - 0.03, (z0 + z1) / 2), 0.004, 2)
        x = -2.05
        rbox(body, (0.62, 0.6, 2.3), (x, -0.3, 1.15), 0.004)  # холодильник
        cool = {1: 'white', 2: 'steel', 3: 'steel_black'}[kind]
        rbox(cool, (0.6, 0.05, 1.32), (x, -0.63, 1.0 + 0.62), 0.015, 3)
        rbox(cool, (0.6, 0.05, 0.86), (x, -0.63, 0.5), 0.015, 3)
        for z, h in ((1.35, 0.5), (0.68, 0.34)):
            rod('steel', (x - 0.24, -0.69, z - h / 2), (x - 0.24, -0.69, z + h / 2), 0.011)
        rbox('glow_screen', (0.1, 0.004, 0.05), (x + 0.12, -0.657, 1.62), 0.001)
        x = -2.68
        rbox(body, (0.6, 0.58, 2.3), (x, -0.29, 1.15), 0.004)
        door(x, 0.6, 0.1, 0.75, handle=0)
        door(x, 0.6, 1.95, 2.3)
        rbox('black', (0.585, 0.025, 0.58), (x, -0.592, 1.06), 0.008, 2)  # духовка и микроволновка
        rbox('glass_smoke', (0.46, 0.006, 0.34), (x, -0.607, 1.0), 0.002)
        rbox('glow_led', (0.4, 0.002, 0.012), (x, -0.6045, 1.12), 0.0005)
        rod('steel', (x - 0.24, -0.64, 1.24), (x + 0.24, -0.64, 1.24), 0.01)
        rbox('glow_screen', (0.09, 0.004, 0.03), (x, -0.607, 1.31), 0.001)
        rbox('black', (0.585, 0.025, 0.4), (x, -0.592, 1.6), 0.008, 2)
        rbox('glass_smoke', (0.36, 0.006, 0.26), (x - 0.08, -0.607, 1.6), 0.002)
        # нижние шкафы x −3.0…−5.7
        a, b = -5.72, -2.98
        rbox('steel_black', (b - a, 0.5, 0.1), ((a + b) / 2, -0.27, 0.05), 0.002)
        rbox(body, (b - a, 0.56, 0.76), ((a + b) / 2, -0.29, 0.48), 0.003)
        n = 5
        w = (b - a) / n
        for i in range(n):
            x = a + w * (i + 0.5)
            if i in (1, 3):
                for z0, z1 in ((0.1, 0.4), (0.4, 0.68), (0.68, 0.86)):
                    door(x, w, z0, z1)
                    rbox(metal, (0.2, 0.02, 0.012), (x, -0.628, z1 - 0.05), 0.003)
            else:
                door(x, w, 0.1, 0.86, handle=1 if i % 2 else -1)
        rbox(top, (b - a, 0.64, 0.04), ((a + b) / 2, -0.31, 0.885), 0.006, 2)
        # фартук и верхние шкафы с подсветкой
        rbox({1: 'white', 2: 'marble', 3: 'marble_black'}[kind], (b - a, 0.012, 0.56), ((a + b) / 2, -0.006, 1.185), 0.001)
        if kind == 1:  # плитка кабанчик
            for r in range(7):
                for i in range(19):
                    x = a + 0.075 + (i + (r % 2) * 0.5) * 0.145
                    if x < b - 0.07:
                        rbox('gloss_white', (0.139, 0.012, 0.074), (x, -0.014, 0.945 + r * 0.08), 0.004)
        up = [i for i in range(n) if i != 2]
        for i in up:
            x = a + w * (i + 0.5)
            if kind == 3 and i > 2:  # открытые полки
                for z in (1.5, 1.9, 2.28):
                    rbox('walnut', (w, 0.3, 0.025), (x, -0.15, z), 0.003)
                for k in range(4):
                    lathe('glass', [(0.026, 0), (0.004, 0.006), (0.004, 0.07), (0.032, 0.1), (0.03, 0.17)], (x - 0.18 + k * 0.12, -0.15, 1.515), 12)
                    lathe(('clay', 'gloss_white', 'black', 'gloss_white')[k], [(0.03, 0), (0.045, 0.05), (0.045, 0.13)], (x - 0.18 + k * 0.12, -0.15, 1.915), 14)
            else:
                rbox(body, (w, 0.32, 0.82), (x, -0.16, 1.89), 0.003)
                door(x, w, 1.48, 2.3, front, -0.32, handle=0)
        rbox('glow_led', (b - a - 0.1, 0.012, 0.01), ((a + b) / 2, -0.1, 1.468), 0.001)
        # вытяжка, варочная панель, кастрюля
        x = a + w * 2.5
        rbox(metal if kind == 3 else 'steel', (w - 0.02, 0.42, 0.06), (x, -0.21, 1.6), 0.008, 2)
        rbox(metal if kind == 3 else 'steel', (0.24, 0.24, H - 0.13 - 1.62), (x, -0.13, (H - 0.13 + 1.62) / 2), 0.004)
        rbox('lacquer', (0.56, 0.5, 0.008), (x, -0.31, 0.909), 0.003, 2)
        for dx in (-0.14, 0.14):
            for dy in (-0.12, 0.12):
                lathe('steel', [(0.085, 0), (0.085, 0.001), (0.08, 0.001)], (x + dx, -0.31 + dy, 0.913), 24, caps=False)
        lathe('steel', [(0.088, 0), (0.092, 0.01), (0.092, 0.12), (0.096, 0.124), (0.09, 0.13), (0.03, 0.146), (0.001, 0.148)], (x + 0.14, -0.2, 0.914), 26)
        ball('black', 0.014, (x + 0.14, -0.2, 1.074), sub=2)
        # раковина и кран
        x = a + w * 3.7
        rbox('steel', (0.5, 0.4, 0.006), (x, -0.31, 0.907), 0.003)
        rbox('steel_black', (0.44, 0.34, 0.004), (x, -0.31, 0.911), 0.002)
        tube(metal, [(x, -0.09, 0.9), (x, -0.09, 1.2), (x, -0.13, 1.28), (x, -0.22, 1.26), (x, -0.24, 1.18)], 0.012, 10, 5)
        rod(metal, (x + 0.02, -0.09, 0.98), (x + 0.09, -0.1, 1.01), 0.007)
        # чайник, доска, специи, фрукты
        x = a + w * 0.75
        lathe('chrome', [(0.07, 0), (0.078, 0.02), (0.062, 0.14), (0.045, 0.17), (0.012, 0.18), (0.012, 0.195), (0.001, 0.2)], (x, -0.24, 0.905), 22)
        tube('black', [(x + 0.06, -0.24, 0.95), (x + 0.12, -0.24, 0.97), (x + 0.12, -0.24, 1.05), (x + 0.05, -0.24, 1.07)], 0.009, 8)
        rbox('oak_dark', (0.26, 0.02, 0.36), (x + 0.42, -0.05, 1.09), 0.01, 2, (0.14, 0, 0))
        rbox('oak', (0.2, 0.02, 0.28), (x + 0.55, -0.08, 1.05), 0.01, 2, (0.16, 0, 0))
        for k in range(4):
            lathe(('tea', 'felt_red', 'mustard', 'leaf')[k], [(0.022, 0), (0.022, 0.06)], (x + 0.22 + k * 0.05, -0.1, 0.905), 12)
        x = a + w * 4.75
        lathe('oak', [(0.05, 0), (0.12, 0.05), (0.14, 0.08), (0.13, 0.08), (0.06, 0.02)], (x, -0.3, 0.905), 22)
        for k in range(6):
            ball('apple' if k % 3 else 'leaf_light', 0.038, (x + math.cos(k * 1.05) * 0.065, -0.3 + math.sin(k * 1.05) * 0.065, 0.975 + (k % 2) * 0.012), sub=2)
    if kind == 3:  # остров с барными стульями
        x, y = 3.9, -2.3
        rbox('black', (1.75, 0.62, 0.86), (x, y - 0.06, 0.43), 0.004)
        rbox('marble_black', (1.95, 0.9, 0.045), (x, y, 0.885), 0.008, 2)
        for s in (-1, 1):
            rbox('marble_black', (0.045, 0.9, 0.87), (x + s * 0.955, y, 0.435), 0.006, 2)
        for i in range(4):
            rbox('walnut', (0.42, 0.02, 0.74), (x - 0.645 + i * 0.43, y - 0.375, 0.44), 0.004, 2)
        rbox('glow_led', (1.8, 0.012, 0.012), (x, y + 0.26, 0.852), 0.002)
        for i in range(3):
            bx, by = x - 0.6 + i * 0.6, y + 0.62
            soft('leather', (0.4, 0.38, 0.09), (bx, by, 0.67), 5, 5)
            soft('leather', (0.4, 0.06, 0.26), (bx, by + 0.18, 0.84), 5, 5)
            for a in (-1, 1):
                for b in (-1, 1):
                    rod('gold', (bx + a * 0.18, by + b * 0.17, 0), (bx + a * 0.14, by + b * 0.13, 0.64), 0.011)
            for a, b in (((-1, 1), (1, 1)), ((-1, -1), (1, -1))):
                rod('gold', (bx + a[0] * 0.167, by + a[1] * 0.157, 0.24), (bx + b[0] * 0.167, by + b[1] * 0.157, 0.24), 0.008)
        for i in range(3):
            lathe('glass', [(0.03, 0), (0.004, 0.006), (0.004, 0.08), (0.036, 0.12), (0.032, 0.2)], (x - 0.5 + i * 0.1, y + 0.1 + (i % 2) * 0.06, 0.908), 14)
        vase(x + 0.55, y, 0.908, 'gold', 0.22, 6)
        for i in range(3):  # светильники над островом
            rod('steel_black', (x - 0.6 + i * 0.6, y, H), (x - 0.6 + i * 0.6, y, 2.05), 0.004, 6)
            lathe('black', [(0.03, 0.24), (0.034, 0.2), (0.12, 0.02), (0.12, 0)], (x - 0.6 + i * 0.6, y, 1.85), 22, caps=False)
            lathe('glow_warm', [(0.112, 0.012), (0.001, 0.02)], (x - 0.6 + i * 0.6, y, 1.85), 22, caps=False)


# ---------- стол, середина (2.2, −0.6) ----------
def chair(kind):
    if kind == 1:
        rbox('oak', (0.42, 0.42, 0.03), (0, 0, 0.45), 0.012, 2)
        for i in range(5):
            rod('oak', (-0.16 + i * 0.08, 0.19, 0.46), (-0.17 + i * 0.085, 0.25, 0.86), 0.008)
        rbox('oak', (0.42, 0.025, 0.08), (0, 0.255, 0.88), 0.01, 2, (-0.12, 0, 0))
        for a in (-1, 1):
            for b in (-1, 1):
                rod('oak', (a * 0.19, b * 0.19, 0), (a * 0.15, b * 0.15, 0.44), 0.014)
    else:
        soft('green', (0.5, 0.48, 0.12), (0, -0.02, 0.45), 5, 5, sag=0.05)
        for i in range(-3, 4):  # спинка раковиной
            a = i * 0.27
            soft('green', (0.085, 0.09, 0.42), (math.sin(a) * 0.24, 0.02 + math.cos(a) * 0.23, 0.66), 4, 3, (0, 0, -a))
        for a in (-1, 1):
            for b in (-1, 1):
                rod('gold', (a * 0.21, b * 0.2, 0), (a * 0.15, b * 0.14, 0.4), 0.011)


def setting(ring):
    """Прибор: тарелка с бортом и цветным ободком, вилка, нож, салфетка."""
    lathe('white', [(0.075, 0.003), (0.122, 0.014), (0.126, 0.018), (0.08, 0.009)], (0, 0, 0), 28)
    lathe(ring, [(0.119, 0.0186), (0.124, 0.0188), (0.119, 0.0195)], (0, 0, 0), 28, caps=False)
    rbox('steel', (0.014, 0.1, 0.003), (0.155, -0.045, 0.005), 0.001, 2)
    rbox('steel', (0.018, 0.11, 0.002), (0.155, 0.06, 0.005), 0.001, 2)
    rbox('steel', (0.012, 0.13, 0.003), (-0.16, -0.03, 0.007), 0.001, 2)
    for k in (-1, 0, 1):
        rbox('steel', (0.0035, 0.055, 0.002), (-0.16 + k * 0.006, 0.06, 0.007), 0.0008)
    rbox(ring, (0.055, 0.17, 0.004), (-0.16, 0, 0.003), 0.001)


def table(kind):
    x, y = 2.2, -0.6
    if kind == 1:
        rbox('oak', (1.5, 0.85, 0.035), (x, y, 0.74), 0.012, 2)
        for a in (-1, 1):
            for b in (-1, 1):
                rod('oak', (x + a * 0.68, y + b * 0.36, 0), (x + a * 0.64, y + b * 0.33, 0.73), 0.024, 10)
        for a, b, t in ((-0.38, -0.62, 180), (0.38, -0.62, 180), (-0.38, 0.62, 0), (0.38, 0.62, 0)):
            with place(x + a, y + b, t):
                chair(1)
        for a, b in ((-0.4, -0.2), (0.4, -0.2), (-0.4, 0.2), (0.4, 0.2)):
            with place(x + a, y + b, 0 if b < 0 else 180, 0.758):
                rbox('linen', (0.42, 0.3, 0.003), (0, 0, 0.0015), 0.001)
                setting('clay')
        vase(x, y, 0.758, 'terracotta', 0.2)
    elif kind == 2:
        lathe('marble', [(0.62, 0.72), (0.65, 0.73), (0.65, 0.745), (0.635, 0.755)], (x, y, 0), 48)
        for k in range(5):
            a = k * 1.3
            pts = [(math.cos(a) * r + math.sin(a * 3 + r * 9) * 0.03, math.sin(a) * r + math.cos(r * 11) * 0.03) for r in [i * 0.09 - 0.1 for i in range(8)]]
            ribbon('marble_vein', pts, 0.006, 0.7555, 0.001, lambda p, q, h: (x + p, y + q, h + 0.002), (0, 0, 1))
        lathe('gold', [(0.3, 0), (0.3, 0.02), (0.07, 0.05), (0.05, 0.3), (0.05, 0.6), (0.14, 0.72)], (x, y, 0), 32)
        for k in range(4):
            a = math.pi / 4 + k * math.pi / 2
            with place(x + math.cos(a) * 0.82, y + math.sin(a) * 0.82, math.degrees(a) - 90):
                chair(2)
            px, py = x + math.cos(a) * 0.42, y + math.sin(a) * 0.42
            with place(px, py, math.degrees(a) + 90, 0.756):
                setting('grey_dark')
            lathe('glass', [(0.03, 0), (0.004, 0.006), (0.004, 0.08), (0.036, 0.12), (0.032, 0.19)], (x + math.cos(a + 0.45) * 0.42, y + math.sin(a + 0.45) * 0.42, 0.756), 14)
        vase(x, y, 0.756, 'gloss_white', 0.26, 7)
    else:  # дастархан: низкий стол, көрпе вокруг, самовар и баурсаки
        lathe('oak_dark', [(0.7, 0.3), (0.74, 0.31), (0.74, 0.335), (0.72, 0.345)], (x, y, 0), 44)
        lathe('felt_cream', [(0.66, 0.346), (0.3, 0.3465)], (x, y, 0), 44, caps=False)
        for k in range(8):
            a = k * math.pi / 4
            for line in horns(0.2, 7):
                pts = [(p * math.cos(a) - (q + 0.42) * math.sin(a), p * math.sin(a) + (q + 0.42) * math.cos(a)) for p, q in line]
                ribbon('felt_red' if k % 2 else 'felt_blue', pts, 0.014, 0.35, 0.001, lambda p, q, h: (x + p, y + q, h + 0.0005), (0, 0, 1))
        for k in range(4):
            a = k * math.pi / 2 + math.pi / 4
            lathe('oak_dark', [(0.05, 0), (0.035, 0.12), (0.05, 0.3)], (x + math.cos(a) * 0.5, y + math.sin(a) * 0.5, 0), 14)
        for k in range(6):  # көрпе
            a = k * math.pi / 3 + 0.26
            with place(x + math.cos(a) * 1.04, y + math.sin(a) * 1.04, math.degrees(a) + 90):
                m = ('felt_red', 'felt_blue', 'mustard')[k % 3]
                soft(m, (1.0, 0.62, 0.13), (0, 0, 0.07), 7, 7)
                for s in (-1, 1):
                    rbox('felt_cream', (0.94, 0.02, 0.006), (0, s * 0.24, 0.133), 0.002)
                for line in horns(0.34, 7):
                    ribbon('felt_cream', line, 0.022, 0.136, 0.001, lambda p, q, h: (p, q - 0.17, h + 0.002), (0, 0, 1))
        # самовар
        z = 0.348
        lathe('gold', [(0.09, 0), (0.09, 0.02), (0.045, 0.05), (0.05, 0.08), (0.115, 0.15), (0.13, 0.24), (0.115, 0.32), (0.075, 0.35), (0.08, 0.37), (0.04, 0.4), (0.04, 0.43), (0.055, 0.44)], (x, y, z), 28)
        for s in (-1, 1):
            tube('gold', [(x + s * 0.12, y, z + 0.27), (x + s * 0.17, y, z + 0.29), (x + s * 0.17, y, z + 0.22), (x + s * 0.125, y, z + 0.2)], 0.008, 8)
        tube('gold', [(x, y - 0.12, z + 0.14), (x, y - 0.17, z + 0.14), (x, y - 0.18, z + 0.11)], 0.009, 8)
        lathe('gloss_white', [(0.03, 0), (0.055, 0.03), (0.05, 0.07), (0.02, 0.09), (0.012, 0.11)], (x, y, z + 0.44), 18)
        lathe('oak', [(0.07, 0), (0.15, 0.05), (0.17, 0.07), (0.16, 0.07), (0.08, 0.02)], (x + 0.36, y + 0.12, z), 24)
        for k in range(16):
            ball('bread', 0.036, (x + 0.36 + math.cos(k * 2.4) * 0.03 * math.sqrt(k), y + 0.12 + math.sin(k * 2.4) * 0.03 * math.sqrt(k), z + 0.08 + (16 - k) * 0.004), (1, 0.9, 0.8), 2)
        lathe('gloss_white', [(0.05, 0), (0.14, 0.02), (0.15, 0.03), (0.05, 0.008)], (x - 0.34, y - 0.14, z), 24)
        for k in range(7):
            ball(('apple', 'leaf_light', 'mustard')[k % 3], 0.036, (x - 0.34 + math.cos(k) * 0.07, y - 0.14 + math.sin(k) * 0.07, z + 0.045), sub=2)
        for k in range(6):
            a = k * math.pi / 3 + 0.5
            cup(x + math.cos(a) * 0.56, y + math.sin(a) * 0.56, z, 'gloss_white', True, 0.05)


# ---------- у окна: x −2.1…−0.1, y 2.2…4 ----------
def corner(kind):
    if kind == 1:
        with place(-1.98, 3.05, 90):  # стеллаж спиной к перегородке
            for i in range(4):
                rbox('oak', (0.03, 0.3, 2.1), (-0.84 + i * 0.56, 0, 1.05), 0.004)
            for k in range(6):
                rbox('oak', (1.71, 0.3, 0.028), (0, 0, 0.1 + k * 0.4), 0.004)
            for k in range(5):
                for i in range(3):
                    x = -0.56 + i * 0.56
                    if (k * 3 + i) % 5 != 3:
                        books(x - 0.255, x + 0.255 - (0.18 if (k + i) % 3 == 0 else 0), -0.02, 0.116 + k * 0.4, 0.31)
                    elif k % 2:
                        vase(x, 0, 0.114 + k * 0.4, 'clay', 0.17, 3)
                    else:
                        rbox('oak_dark', (0.24, 0.02, 0.2), (x, 0.02, 0.22 + k * 0.4), 0.004)
                        rbox('sky_a', (0.2, 0.004, 0.16), (x, 0.008, 0.22 + k * 0.4), 0.001)
        with place(-0.75, 3.2, 140):  # кресло с высокой спинкой
            soft('mustard', (0.72, 0.7, 0.2), (0, 0, 0.36), 6, 6, sag=0.06)
            soft('mustard', (0.74, 0.17, 0.85), (0, 0.33, 0.72), 5, 6, (-0.16, 0, 0))
            for s in (-1, 1):
                soft('mustard', (0.13, 0.62, 0.34), (s * 0.35, 0.02, 0.5), 5, 5)
                soft('mustard', (0.12, 0.3, 0.42), (s * 0.35, 0.3, 0.92), 4, 5)
                for y in (-0.26, 0.26):
                    rod('oak_dark', (s * 0.31, y * 1.12, 0), (s * 0.27, y, 0.28), 0.016)
            soft('felt_cream', (0.38, 0.14, 0.3), (0, 0.18, 0.62), 2.6, 5, (-0.25, 0, 0))
        lathe('oak', [(0.2, 0.49), (0.21, 0.5), (0.21, 0.515)], (-0.35, 2.55, 0), 28)
        rod('steel_black', (-0.35, 2.55, 0.01), (-0.35, 2.55, 0.5), 0.014)
        lathe('steel_black', [(0.15, 0), (0.15, 0.012)], (-0.35, 2.55, 0), 24)
        cup(-0.3, 2.6, 0.515)
        rbox('book_a', (0.13, 0.18, 0.022), (-0.42, 2.5, 0.527), 0.003, 1, (0, 0, 0.5))
    elif kind == 2:
        with place(-1.75, 3.1, 90):  # стол у перегородки: сидим спиной к дивану
            rbox('oak_dark', (1.7, 0.72, 0.035), (0, 0, 0.74), 0.008, 2)
            for s in (-1, 1):
                rbox('steel_black', (0.05, 0.62, 0.03), (s * 0.76, 0, 0.015), 0.006)
                rbox('steel_black', (0.05, 0.08, 0.72), (s * 0.76, 0.05, 0.36), 0.006)
            for dx, a, w in ((-0.33, 0.16, 0.72), (0.38, -0.2, 0.62)):  # два монитора
                n = len(PARTS)
                rbox('black', (w, 0.03, w * 0.56), (0, 0, 1.09), 0.006, 2)
                rbox('glow_screen', (w - 0.02, 0.004, w * 0.56 - 0.02), (0, -0.0165, 1.09), 0.0005)
                for k in range(7):  # код на экране
                    rbox(('glow_white', 'glow_key', 'glow_pink')[k % 3], (random.uniform(0.1, 0.4), 0.002, 0.012), (-0.08 + (k % 3) * 0.02, -0.0195, 1.23 - k * 0.04), 0.0003)
                rbox('steel_black', (0.05, 0.03, 0.3), (0, 0.03, 0.9), 0.004)
                rbox('steel_black', (0.24, 0.18, 0.012), (0, 0.03, 0.764), 0.004, 2)
                for o in PARTS[n:]:
                    o.data.transform(Matrix.Translation((dx, 0.18, 0)) @ Matrix.Rotation(-a, 4, 'Z'))
            rbox('grey_dark', (0.9, 0.36, 0.004), (-0.05, -0.14, 0.76), 0.001)
            rbox('black', (0.42, 0.14, 0.022), (-0.12, -0.14, 0.773), 0.006, 2)
            for r in range(4):
                for k in range(13):
                    rbox('glow_key' if (r * 5 + k) % 4 else 'glow_blue', (0.024, 0.024, 0.008), (-0.12 - 0.18 + k * 0.03, -0.185 + r * 0.03, 0.787), 0.003)
            soft('black', (0.062, 0.1, 0.036), (0.24, -0.16, 0.777), 2.6, 4)
            cup(0.62, -0.1, 0.758, 'terracotta', True, 0.045)
            rbox('black', (0.21, 0.42, 0.44), (0.72, 0.12, 0.98), 0.01, 2)  # системный блок со светом
            rbox('glass_smoke', (0.004, 0.38, 0.4), (0.613, 0.12, 0.98), 0.001)
            for k in range(3):
                lathe('glow_key' if k % 2 else 'glow_blue', [(0.055, 0), (0.055, 0.004), (0.045, 0.004)], (0.72, -0.092, 0.85 + k * 0.13), 20, caps=False, rot=(math.pi / 2, 0, 0))
        with place(-0.95, 3.05, 90):  # игровое кресло
            soft('black', (0.52, 0.5, 0.13), (0, 0, 0.5), 5, 5)
            soft('black', (0.5, 0.13, 0.78), (0, -0.27, 0.95), 4, 6, (0.14, 0, 0))
            for s in (-1, 1):
                soft('felt_red', (0.1, 0.13, 0.6), (s * 0.22, -0.26, 0.92), 4, 4, (0.14, 0, 0))
                rbox('black', (0.06, 0.26, 0.03), (s * 0.31, 0.02, 0.72), 0.012, 2)
                rod('steel_black', (s * 0.31, 0, 0.5), (s * 0.31, 0, 0.71), 0.014)
            soft('felt_red', (0.26, 0.08, 0.14), (0, -0.25, 1.24), 3, 4)
            rod('steel_black', (0, 0, 0.1), (0, 0, 0.46), 0.03)
            for k in range(5):
                a = k * 1.2566
                rod('steel_black', (0, 0, 0.12), (math.cos(a) * 0.28, math.sin(a) * 0.28, 0.07), 0.016)
                ball('black', 0.03, (math.cos(a) * 0.28, math.sin(a) * 0.28, 0.03), sub=1)
    else:  # рояль: клавиши к комнате
        with place(-1.05, 2.95, 0):
            outline = [(-0.74, -0.62), (0.74, -0.62), (0.74, -0.2), (0.7, 0.18), (0.5, 0.42), (0.26, 0.56), (0.1, 0.76), (-0.1, 0.95), (-0.4, 1.0), (-0.66, 0.92), (-0.74, 0.72)]
            def slab(m, pts, z0, z1, grow=1.0, rot=None):
                bm = bmesh.new()
                f = bm.faces.new([bm.verts.new((x * grow, y * grow, z0)) for x, y in pts])
                out = bmesh.ops.extrude_face_region(bm, geom=[f])
                bmesh.ops.translate(bm, vec=(0, 0, z1 - z0), verts=[v for v in out['geom'] if isinstance(v, bmesh.types.BMVert)])
                o = obj_from(bm, m)
                if rot:
                    o.data.transform(rot)
                return o
            slab('lacquer', outline, 0.62, 0.92)
            slab('gold', [(x * 0.94, y * 0.94 + 0.04) for x, y in outline[2:]] + [(-0.69, -0.2)], 0.921, 0.924)
            for k in range(30):  # струны
                x = -0.62 + k * 0.04
                rod('steel', (x, -0.16, 0.932), (x * 0.82 - 0.05, 0.75 - max(0, x + 0.2) * 0.62, 0.932), 0.0022, 4)
            lift = Matrix.Translation((-0.74, 0, 0.94)) @ Matrix.Rotation(math.radians(-38), 4, 'Y') @ Matrix.Translation((0.74, 0, 0))
            slab('lacquer', [(x, y) for x, y in outline[2:]] + [(-0.74, -0.2)], 0, 0.022, 1, lift)
            rod('lacquer', (0.55, 0.05, 0.92), (0.24, 0.05, 1.56), 0.01)
            rbox('lacquer', (1.48, 0.05, 0.05), (0, -0.6, 0.72), 0.01, 2)
            for s in (-1, 1):
                rbox('lacquer', (0.08, 0.34, 0.13), (s * 0.7, -0.64, 0.76), 0.02, 3)
            for k in range(44):
                rbox('gloss_white', (0.0275, 0.16, 0.02), (-0.632 + k * 0.0294, -0.7, 0.75), 0.002)
                if k % 7 in (0, 1, 3, 4, 5):
                    rbox('black', (0.014, 0.1, 0.018), (-0.617 + k * 0.0294, -0.67, 0.768), 0.002)
            rbox('lacquer', (1.4, 0.12, 0.03), (0, -0.74, 0.725), 0.006, 2)
            rbox('lacquer', (0.7, 0.015, 0.24), (0, -0.3, 1.04), 0.004, 1, (-0.25, 0, 0))
            for s in (-1, 1):
                rbox('paper', (0.21, 0.003, 0.28), (s * 0.108, -0.33, 1.075), 0.0005, 1, (-0.25, 0, 0))
                for r in range(6):
                    rbox('black', (0.17, 0.001, 0.004), (s * 0.108, -0.36 + r * 0.0095, 0.975 + r * 0.038), 0.0002, 1, (-0.25, 0, 0))
            for x, y in ((-0.62, -0.42), (0.62, -0.42), (-0.4, 0.78)):
                lathe('lacquer', [(0.045, 0.06), (0.04, 0.2), (0.07, 0.6), (0.075, 0.62)], (x, y, 0), 14)
                lathe('gold', [(0.03, 0), (0.035, 0.03), (0.025, 0.06)], (x, y, 0), 12)
            rbox('lacquer', (0.1, 0.05, 0.56), (0, -0.2, 0.34), 0.01)
            for s in (-1, 0, 1):
                rbox('gold', (0.02, 0.1, 0.012), (s * 0.05, -0.26, 0.07), 0.004, 2)
            soft('black', (0.72, 0.34, 0.09), (0, -1.12, 0.49), 6, 6)
            for a in (-1, 1):
                for b in (-1, 1):
                    rod('lacquer', (a * 0.31, -1.12 + b * 0.12, 0), (a * 0.31, -1.12 + b * 0.12, 0.45), 0.018)


# ---------- ковёр, середина (2.75, 2.1) ----------
def rug(kind):
    x, y = 2.75, 2.1
    if kind == 1:
        rbox('grey', (2.3, 2.9, 0.014), (x, y, 0.008), 0.006, 2)
        for s in (-1, 1):
            rbox('grey_dark', (2.1, 0.05, 0.003), (x, y + s * 1.33, 0.0165), 0.001)
            rbox('grey_dark', (0.05, 2.7, 0.003), (x + s * 1.03, y, 0.0165), 0.001)
    elif kind == 2:  # пушистый: много мелких прядей
        soft('fluff', (2.5, 3.0, 0.05), (x, y, 0.02), 14, 7)
        bm = bmesh.new()
        for i in range(2600):
            px, py = x + random.uniform(-1.22, 1.22), y + random.uniform(-1.47, 1.47)
            a, h = random.uniform(0, 6.28), random.uniform(0.02, 0.04)
            lean = Vector((math.cos(a), math.sin(a), 0)) * 0.03
            side = Vector((-math.sin(a), math.cos(a), 0)) * 0.012
            p = Vector((px, py, 0.036))
            bm.faces.new([bm.verts.new(p - side), bm.verts.new(p + side), bm.verts.new(p + lean + Vector((0, 0, h)))])
        obj_from(bm, 'fluff', False)
    else:  # сырмақ: войлочная мозаика с рогами
        flat = lambda p, q, h: (x + p, y + q, h)
        rbox('felt_black', (2.4, 3.1, 0.016), (x, y, 0.009), 0.006, 2)
        rbox('felt_red', (2.26, 2.96, 0.004), (x, y, 0.018), 0.001)
        rbox('felt_cream', (1.7, 2.4, 0.004), (x, y, 0.0205), 0.001)
        rbox('felt_blue', (1.62, 2.32, 0.004), (x, y, 0.0225), 0.001)
        def curl(cx, cy, size, m, h, wide):
            for line in horns(size, 10):
                ribbon(m, [(cx + p, cy + q - size / 2) for p, q in line], wide, h, 0.001, lambda p, q, z: flat(p, q, z + 0.002), (0, 0, 1))
        for j in (-0.76, 0, 0.76):
            curl(0, j, 0.95, 'felt_cream', 0.0255, 0.055)
            curl(0, j, 0.95, 'felt_red', 0.0265, 0.026)
        for s in (-1, 1):
            for j in (-0.76, 0, 0.76):
                curl(s * 0.56, j, 0.42, 'mustard', 0.0255, 0.03)
            for i in range(9):  # кайма
                curl(s * 0.99, -1.28 + i * 0.32, 0.25, 'felt_cream', 0.021, 0.024)
            for i in range(6):
                curl(-0.8 + i * 0.32, s * 1.34, 0.25, 'felt_cream', 0.021, 0.024)


# ---------- свет ----------
def lamps(kind):
    spots = ((2.75, 2.1), (2.2, -0.6), (-3.9, 1.9))
    if kind < 2:  # патрон на проводе
        for x, y in spots:
            tube('black', [(x, y, H), (x + 0.01, y, H - 0.3), (x, y, H - 0.55)], 0.004, 5, 3)
            lathe('black', [(0.02, 0), (0.022, 0.05), (0.008, 0.07)], (x, y, H - 0.6), 12)
            ball('glow_warm', 0.042, (x, y, H - 0.64), (1, 1, 1.25), 2)
            lathe('black', [(0.05, 0), (0.04, 0.025)], (x, y, H - 0.025), 14)
    if kind == 1:
        x, y = 0.35, 3.75
        for k in range(3):
            a = k * 2.094 + 0.5
            rod('oak', (x + math.cos(a) * 0.27, y + math.sin(a) * 0.27, 0), (x + math.cos(a) * 0.03, y + math.sin(a) * 0.03, 1.35), 0.014)
        lathe('steel_black', [(0.05, 1.33), (0.05, 1.37), (0.012, 1.38), (0.012, 1.45)], (x, y, 0), 16)
        lamp_shade('linen', 0.24, 0.19, 0.32, (x, y, 1.42))
    elif kind == 2:
        for (x, y), n, spread in zip(spots, (7, 5, 3), (0.42, 0.34, 0.2)):
            lathe('gold', [(0.17, 0), (0.17, 0.025), (0.15, 0.03)], (x, y, H - 0.03), 28)
            for k in range(n):
                a, r = k * 2.4, spread * math.sqrt((k + 0.4) / n)
                px, py, z = x + math.cos(a) * r, y + math.sin(a) * r, H - 0.45 - (k * 0.37 % 1) * 0.42
                tube('gold', [(x + math.cos(a) * 0.08, y + math.sin(a) * 0.08, H - 0.03), (px, py, H - 0.12), (px, py, z + 0.08)], 0.0035, 5, 3)
                R = 0.085 + (k % 3) * 0.018
                ball('glass', R, (px, py, z), sub=3)
                ball('glow_warm', R * 0.5, (px, py, z), sub=2)
                lathe('gold', [(0.022, 0), (0.026, 0.03), (0.01, 0.04)], (px, py, z + R - 0.012), 12)
    elif kind == 3:  # люстра-шаңырақ: обод, перекрещённые күлдіреуіш, свечи по кругу
        for (x, y), R in zip(spots, (0.78, 0.55, 0.5)):
            z = H - 0.62
            for r, m, t in ((R, 'walnut', 0.032), (R * 0.93, 'gold', 0.01)):
                tube(m, [(x + math.cos(i / 32 * 2 * math.pi) * r, y + math.sin(i / 32 * 2 * math.pi) * r, z) for i in range(33)], t, 10, 1)
            for way in (0, math.pi / 2):  # три дуги крест-накрест
                for off in (-0.16, 0, 0.16):
                    half = math.sqrt(1 - off * off) * R
                    pts = [(t * half, off * R, z + 0.2 * (1 - t * t) * (R / 0.78)) for t in [i / 8 - 1 for i in range(17)]]
                    tube('walnut', [(x + p * math.cos(way) - q * math.sin(way), y + p * math.sin(way) + q * math.cos(way), h) for p, q, h in pts], 0.013, 7, 1)
            n = 16 if R > 0.6 else 10
            for k in range(n):
                a = k / n * 2 * math.pi
                px, py = x + math.cos(a) * R, y + math.sin(a) * R
                lathe('gold', [(0.012, 0), (0.03, 0.012), (0.034, 0.03)], (px, py, z + 0.03), 12)
                lathe('gloss_white', [(0.011, 0), (0.011, 0.07)], (px, py, z + 0.05), 8)
                ball('glow_warm', 0.022, (px, py, z + 0.145), (1, 1, 1.5), 1)
            tube('glow_led', [(x + math.cos(i / 32 * 2 * math.pi) * R * 0.955, y + math.sin(i / 32 * 2 * math.pi) * R * 0.955, z - 0.028) for i in range(33)], 0.008, 6, 1)
            for k in range(4):
                a = k * math.pi / 2 + math.pi / 4
                rod('gold', (x + math.cos(a) * R * 0.98, y + math.sin(a) * R * 0.98, z + 0.03), (x, y, H - 0.12), 0.005, 6)
            lathe('gold', [(0.02, 0), (0.05, 0.07), (0.09, 0.09), (0.09, 0.12)], (x, y, H - 0.12), 22)


# ---------- растения ----------
def pot(x, y, r, h, m):
    lathe(m, [(r * 0.72, 0), (r * 0.76, 0.01), (r, h - 0.02), (r * 1.02, h), (r * 0.92, h), (r * 0.9, h - 0.04)], (x, y, 0), 26, caps=False)
    lathe('soil', [(r * 0.92, h - 0.045), (0.001, h - 0.035)], (x, y, 0), 18, caps=False)


def ficus(x, y, tall=1.75):
    pot(x, y, 0.2, 0.36, 'gloss_white')
    for k in range(2):
        s = k * 2 - 1
        tube('oak_dark', [(x + s * 0.02, y, 0.32), (x - s * 0.05, y + 0.03, tall * 0.4), (x + s * 0.06, y - 0.02, tall * 0.65), (x + s * 0.03, y, tall * 0.92)], (0.02, 0.008), 7)
    for i in range(110):
        t = random.uniform(0.42, 1)
        a, r = random.uniform(0, 6.28), random.uniform(0.05, 0.34) * math.sin(math.pi * min(1, 0.25 + (1 - t) * 1.3)) + 0.05
        b = (x + math.cos(a) * r * 0.7, y + math.sin(a) * r * 0.7, tall * t)
        leaf(random.choice(('leaf', 'leaf_dark', 'leaf_light')), b, (math.cos(a), math.sin(a), random.uniform(-0.1, 0.7)), random.uniform(0.11, 0.18), 0.032, 0.5)


def monstera(x, y):
    pot(x, y, 0.2, 0.32, 'basket')
    for i in range(13):
        a, h = i * 2.4, 0.5 + (i * 0.37 % 1) * 0.55
        r = 0.16 + (i * 0.61 % 1) * 0.26
        tip = Vector((x + math.cos(a) * r, y + math.sin(a) * r, h))
        tube('leaf', [(x, y, 0.28), (x + math.cos(a) * r * 0.4, y + math.sin(a) * r * 0.4, h * 0.75), tuple(tip)], 0.008, 5, 3)
        side, out = Vector((-math.sin(a), math.cos(a), 0)), Vector((math.cos(a), math.sin(a), -0.45)).normalized()
        L = 0.2 + (i % 3) * 0.04
        for s in (-1, 1):  # резной лист: доли с вырезами
            for k in range(5):
                t0, t1 = k / 5, k / 5 + 0.16
                w = L * 0.62 * math.sin(math.pi * (0.18 + t0 * 0.74))
                p = [tip + out * L * t0, tip + out * L * t1, tip + out * L * (t1 + 0.1) + side * s * w, tip + out * L * (t0 + 0.06) + side * s * w * 0.96]
                sheet('leaf_dark' if i % 3 else 'leaf', p if s > 0 else p[::-1], False)


def snakeplant(x, y):
    pot(x, y, 0.14, 0.26, 'terracotta')
    for i in range(14):
        a, r, h = i * 2.4, 0.02 + (i % 4) * 0.024, random.uniform(0.45, 0.8)
        cx, cy = x + math.cos(a) * r, y + math.sin(a) * r
        side = Vector((-math.sin(a), math.cos(a), 0))
        bm, rows = bmesh.new(), []
        for t, w in ((0, 0.018), (0.4, 0.03), (0.75, 0.026), (1, 0.002)):
            c = Vector((cx + math.cos(a) * 0.09 * t * t, cy + math.sin(a) * 0.09 * t * t, 0.22 + h * t))
            rows.append((bm.verts.new(c - side * w), bm.verts.new(c + side * w)))
        for p, q in zip(rows, rows[1:]):
            bm.faces.new((p[0], p[1], q[1], q[0]))
        obj_from(bm, 'leaf_light' if i % 3 == 0 else 'leaf_dark')


def plants(kind):
    ficus(5.2, 3.65)
    if kind > 1:
        monstera(-5.2, 3.55)
        snakeplant(-1.85, -1.1)
    if kind == 3:  # живая стена у кухни и кашпо под потолком
        rbox('oak_dark', (0.05, 1.5, 2.1), (W - 0.03, -2.65, 1.5), 0.01, 2)
        for i in range(330):
            y, z = -2.65 + random.uniform(-0.7, 0.7), random.uniform(0.52, 2.5)
            leaf(random.choice(('leaf', 'leaf_dark', 'leaf_light', 'leaf')), (W - 0.06, y, z), (-1, random.uniform(-0.9, 0.9), random.uniform(-0.2, 0.9)), random.uniform(0.12, 0.24), 0.045, 0.7)
        for x, y in ((0.0, 3.6), (4.2, 3.7), (-3.4, 3.7)):
            rod('basket', (x, y, H), (x, y, 2.35), 0.004, 5)
            lathe('clay', [(0.05, 0), (0.12, 0.05), (0.13, 0.14), (0.12, 0.14)], (x, y, 2.2), 20)
            for k in range(12):
                a = k * 0.52
                long = 0.3 + (k * 0.41 % 1) * 0.55
                pts = [(x + math.cos(a) * 0.1, y + math.sin(a) * 0.1, 2.34), (x + math.cos(a) * 0.18, y + math.sin(a) * 0.18, 2.3), (x + math.cos(a) * 0.19, y + math.sin(a) * 0.19, 2.3 - long)]
                tube('leaf', pts, 0.003, 4, 3)
                for j in range(int(long / 0.07)):
                    leaf('leaf_light' if j % 2 else 'leaf', (pts[2][0], pts[2][1], 2.27 - j * 0.07), (math.cos(a + j * 2), math.sin(a + j * 2), 0.2), 0.06, 0.02, 0.4)


# ---------- на восточную стену у стола, середина y −1 ----------
def decor(kind):
    with place(W - 0.005, -1.0, -90):  # лицом на запад
        if kind == 1:  # большой снимок ночного города с подсветкой
            photo(1, 0, 0, 0, 1.62, 1.6, 0.86, 'steel_black', 0.06, lamp=True)
        elif kind == 2:  # домбыра на панели с орнаментом
            rbox('walnut', (1.5, 0.03, 1.5), (0, -0.015, 1.55), 0.01, 2)
            for line in horns(1.34, 12):
                ribbon('gold', [(p, q + 0.88) for p, q in line], 0.05, -0.031, 0.002)
            for s in (-1, 1):
                rbox('gold', (0.012, 0.006, 1.4), (s * 0.7, -0.033, 1.55), 0.002)
                rbox('gold', (1.4, 0.006, 0.012), (0, -0.033, 1.55 + s * 0.7), 0.002)
            n = len(PARTS)
            bm = bmesh.new()  # кузов каплей
            bmesh.ops.create_uvsphere(bm, u_segments=28, v_segments=14, radius=1)
            for v in bm.verts:
                v.co = Vector((v.co.x * 0.15 * (1 - 0.32 * max(0, v.co.z)), v.co.y * (0.07 if v.co.y > 0 else 0.012), v.co.z * 0.2))
            obj_from(bm, 'oak')
            lathe('black', [(0.02, 0), (0.02, 0.003)], (0, -0.012, 0.02), 18, rot=(math.pi / 2, 0, 0))
            rbox('oak_dark', (0.034, 0.026, 0.62), (0, -0.004, 0.48), 0.008, 2)
            rbox('oak_dark', (0.055, 0.022, 0.15), (0, 0.004, 0.86), 0.01, 2)
            for s in (-1, 1):
                rod('snow', (s * 0.006, -0.02, -0.1), (s * 0.006, -0.021, 0.84), 0.0014, 4)
                rod('black', (s * 0.02, -0.002, 0.85 + s * 0.03), (s * 0.065, -0.002, 0.85 + s * 0.03), 0.007)
            rbox('oak_dark', (0.06, 0.012, 0.01), (0, -0.018, -0.08), 0.002)
            for k in range(8):
                rbox('snow', (0.036, 0.002, 0.003), (0, -0.018, 0.24 + k * 0.066), 0.0005)
            for o in PARTS[n:]:
                o.data.transform(Matrix.Translation((0, -0.1, 1.3)) @ Matrix.Rotation(math.radians(-14), 4, 'Y'))
            for s in (-1, 1):  # подсветка
                rod('steel_black', (s * 0.4, -0.03, 2.36), (s * 0.4, -0.2, 2.42), 0.008)
                lathe('black', [(0.03, 0), (0.035, 0.09)], (s * 0.4, -0.2, 2.34), 14)
                lathe('glow_warm', [(0.028, 0.002), (0.001, 0.002)], (s * 0.4, -0.2, 2.34), 14, caps=False)
        else:  # неон: яблоко и имя города
            rbox('black', (1.7, 0.02, 0.95), (0, -0.01, 1.65), 0.01, 2)
            apple = [(0.0, 0.13), (0.09, 0.17), (0.18, 0.12), (0.2, 0.0), (0.15, -0.13), (0.06, -0.19), (0.0, -0.165), (-0.06, -0.19), (-0.15, -0.13), (-0.2, 0.0), (-0.18, 0.12), (-0.09, 0.17), (0.0, 0.13)]
            tube('glow_pink', [(p * 1.05, -0.05, q * 1.05 + 1.82) for p, q in apple], 0.011, 8, 6)
            tube('glow_white', [(0, -0.05, 1.955), (0.02, -0.05, 2.02), (0.05, -0.05, 2.05)], 0.009, 8, 4)
            tube('glow_white', [(0.04, -0.05, 2.0), (0.1, -0.05, 2.05), (0.16, -0.05, 2.03), (0.1, -0.05, 1.99), (0.04, -0.05, 2.0)], 0.008, 8, 4)
            words('АЛМАТЫ', 0.3, (0, -0.05, 1.42), 'glow_blue', depth=0.004, bevel=0.004)
            for s in (-1, 1):
                for z in (1.25, 2.05):
                    lathe('steel', [(0.014, 0), (0.014, 0.012)], (s * 0.8, -0.02, z), 12, rot=(math.pi / 2, 0, 0))


soft_light = dict(rays=26, reach=0.9, floor=0.0, strength=0.7)
only = set(sys.argv[2:])
DRAFT = 'DRAFT' in os.environ  # без запечённых теней: быстро посмотреть форму
# ---------- декор стен и пола по классам: чтобы не было голых углов ----------
def photo(cell, x, y, turn, z, wide, high, edge='steel_black', mat_=0.05, lamp=False):
    """Снимок города в раме с паспарту; картинку на место кладёт игра (public/img/flat/photos.webp, вид photo_<часть>)."""
    with place(x, y, turn):
        for s in (-1, 1):
            rbox(edge, (0.022, 0.03, high + 0.022), (s * wide / 2, -0.015, z), 0.004, 2)
            rbox(edge, (wide + 0.022, 0.03, 0.022), (0, -0.015, z + s * high / 2), 0.004, 2)
        rbox('snow', (wide, 0.01, high), (0, -0.008, z), 0.001)
        a, b = wide / 2 - mat_, high / 2 - mat_
        sheet(f'photo_{cell}', [(-a, -0.0145, z - b), (a, -0.0145, z - b), (a, -0.0145, z + b), (-a, -0.0145, z + b)], False)
        if lamp:
            tube('gold', [(0, -0.01, z + high / 2 + 0.05), (0, -0.1, z + high / 2 + 0.1), (0, -0.16, z + high / 2 + 0.06)], 0.007, 8)
            rod('gold', (-0.14, -0.16, z + high / 2 + 0.05), (0.14, -0.16, z + high / 2 + 0.05), 0.016, 12)
            rod('glow_warm', (-0.12, -0.16, z + high / 2 + 0.038), (0.12, -0.16, z + high / 2 + 0.038), 0.009, 8)


def moulding(x, y, turn, z0, z1, wide, material='white', w=0.028):
    """Рамка из лепнины на стене."""
    with place(x, y, turn):
        for s in (-1, 1):
            rbox(material, (w, 0.018, z1 - z0), (s * (wide - w) / 2, -0.008, (z0 + z1) / 2), 0.006, 2)
        for z in (z0 + w / 2, z1 - w / 2):
            rbox(material, (wide, 0.018, w), (0, -0.008, z), 0.006, 2)


def sconce(x, y, turn, z, metal='gold'):
    with place(x, y, turn):
        lathe(metal, [(0.05, 0), (0.05, 0.012), (0.02, 0.02)], (0, 0, z), 20, rot=(math.pi / 2, 0, 0))
        tube(metal, [(0, -0.01, z), (0, -0.09, z), (0, -0.1, z + 0.04)], 0.008, 8)
        lamp_shade('linen', 0.065, 0.045, 0.13, (0, -0.1, z + 0.03))


def runner(x, y, wide, long, ground, edge, tassel=True, sign=None):
    rbox(ground, (wide, long, 0.012), (x, y, 0.007), 0.004)
    for s in (-1, 1):
        rbox(edge, (0.05, long - 0.16, 0.003), (x + s * (wide / 2 - 0.12), y, 0.0138), 0.001)
        rbox(edge, (wide - 0.19, 0.05, 0.003), (x, y + s * (long / 2 - 0.12), 0.0138), 0.001)
        if tassel:
            for i in range(round(long / 0.05)):
                rbox('fluff', (0.055, 0.012, 0.004), (x + s * (wide / 2 + 0.025), y - long / 2 + 0.03 + i * 0.05, 0.004), 0.001)
    if sign:
        for k in (-1, 0, 1):
            for line in horns(0.62, 9):
                ribbon(sign, [(p + k * 0.68, q) for p, q in line], 0.04, 0.0142, 0.001, lambda p, q, h: (x + p, y + q - 0.31, h), (0, 0, 1))


def console(x, y, turn, top, legs, long=1.1):
    with place(x, y, turn):
        rbox(top, (long, 0.3, 0.03), (0, -0.16, 0.8), 0.008, 2)
        rbox(top, (long - 0.08, 0.26, 0.02), (0, -0.16, 0.22), 0.006, 2)
        for s in (-1, 1):
            for v in (-0.29, -0.03):
                rbox(legs, (0.022, 0.022, 0.79), (s * (long / 2 - 0.03), v, 0.395), 0.003)
        lathe('white', [(0.05, 0), (0.09, 0.06), (0.095, 0.12), (0.05, 0.2), (0.022, 0.24), (0.022, 0.27)], (-long / 2 + 0.2, -0.16, 0.815), 22, )
        lamp_shade('linen', 0.15, 0.1, 0.2, (-long / 2 + 0.2, -0.16, 1.08))
        for i, (m, w) in enumerate((('book_c', 0.26), ('book_b', 0.23), ('clay', 0.2))):
            rbox(m, (w, 0.18, 0.03), (0.12, -0.16, 0.832 + i * 0.031), 0.004, 2)
        ball('gold', 0.045, (0.12, -0.16, 0.95), sub=3)
        vase(long / 2 - 0.16, -0.16, 0.815, 'black', 0.2, 6)
        for s in (-0.27, 0.12):
            soft('basket', (0.34, 0.24, 0.22), (s, -0.16, 0.34), 7, 4)


def trim(cls):
    west, east, south, part = -W + 0.002, W - 0.002, -D + 0.002, -2.138
    narrow = (-2.66, -1.498, 180)  # простенок у гардероба, лицом к окну
    if cls == 0:
        photo(0, part, 1.32, 90, 1.62, 1.1, 0.6, 'oak')
        console(part + 0.002, 1.32, 90, 'oak', 'steel_black')
        photo(3, west, 1.45, 90, 1.62, 0.46, 0.46, 'oak', 0.04)
        photo(4, west, 2.05, 90, 1.62, 0.46, 0.46, 'oak', 0.04)
        photo(2, *narrow, 1.55, 0.42, 0.78, 'oak', 0.04)
        runner(-0.75, -0.55, 2.3, 1.35, 'linen', 'grey')
    elif cls == 1:
        photo(0, west, 1.75, 90, 1.95, 1.5, 0.8, 'steel_black')
        for y, w in ((-0.25, 0.95), (1.75, 2.7), (3.65, 0.85)):
            moulding(west, y, 90, 0.35 if w < 1 else 1.4, 2.6, w)
        for y in (-3.05, 0.35):
            moulding(east, y, -90, 0.35, 2.6, 0.8)
        moulding(1.15, south, 180, 0.35, 0.9, 0.95)
        photo(2, *narrow, 1.55, 0.5, 0.95, 'steel_black')
        runner(-0.75, -0.55, 2.3, 1.45, 'sand', 'linen')
        for x in (-1.78, -0.82):
            sconce(x, south, 180, 1.85, 'steel_black')
    elif cls == 2:
        photo(2, *narrow, 1.55, 0.5, 0.95, 'steel_black', lamp=True)
        runner(-0.7, -0.55, 2.4, 1.5, 'grey', 'grey_dark', False)
        for x in (-1.78, -0.82):
            sconce(x, south, 180, 1.85)
        for i in range(12):
            rbox('walnut', (0.045, 0.03, H - 0.16), (0.68 + i * 0.086, -D + 0.016, (H - 0.16) / 2), 0.004)
    elif cls == 3:
        photo(2, *narrow, 1.55, 0.5, 0.95, 'gold', lamp=True)
        runner(-0.7, -0.55, 2.4, 1.5, 'snow', 'sand', False)
        for x in (-1.78, -0.82):
            sconce(x, south, 180, 1.85)
        for y in (0.35,):
            moulding(east, y, -90, 0.3, 2.65, 0.8, 'gold', 0.012)
    elif cls == 4:
        photo(0, west, 1.75, 90, 1.9, 1.5, 0.8, 'oak_dark')
        photo(3, *narrow, 1.75, 0.46, 0.46, 'oak_dark', 0.04)
        photo(4, *narrow, 1.22, 0.46, 0.46, 'oak_dark', 0.04)
        runner(-0.75, -0.55, 2.4, 1.4, 'felt_red', 'felt_cream', True, 'felt_cream')
        for x in (-1.78, -0.82):
            sconce(x, south, 180, 1.85, 'steel_black')
        for x, y, h in ((-1.55, 2.3, 0.42), (-1.62, 2.5, 0.3)):  # дрова у камина
            for k in range(6):
                rod('oak_dark', (x - 0.3, y + (k % 3) * 0.11, 0.06 + (k // 3) * 0.1), (x + 0.05, y + (k % 3) * 0.11, 0.06 + (k // 3) * 0.1), 0.05, 9)
            break
    else:
        photo(2, *narrow, 1.55, 0.5, 0.95, 'gold', lamp=True)
        for y in (0.35,):
            moulding(east, y, -90, 0.35, 2.75, 0.85, 'gold', 0.018)
            sconce(east, y, -90, 1.8)


for i in range(5):
    mat(f'photo_{i}', (150 + i * 9, 140, 130 - i * 8), 0.5)


def make(name, fn, *args, **light):
    if only and name not in only:
        return
    random.seed(name)
    fn(*args)
    finish(name, **({} if DRAFT else {**soft_light, **light}))


make('room', room, reach=1.3, strength=0.55, floor=None)
for i in range(6):
    make(f'shell_{i}', shell, i, reach=1.1, strength=0.5, floor=None, rays=8 if i == 4 else 14)
    make(f'trim_{i}', trim, i, reach=0.6, strength=0.45, floor=None, rays=14)
for i in (1, 2, 3):
    make(f'sofa_{i}', sofa, i)
    make(f'tv_{i}', tv, i)
    make(f'bed_{i}', bed, i)
    make(f'kitchen_{i}', kitchen, i)
    make(f'table_{i}', table, i)
    make(f'corner_{i}', corner, i)
    make(f'rug_{i}', rug, i, reach=0.05, strength=0.3)
    make(f'plant_{i}', plants, i)
    make(f'decor_{i}', decor, i)
for i in range(4):
    make(f'lamp_{i}', lamps, i, floor=None)
bpy.ops.export_scene.gltf(filepath=str(OUT), export_format='GLB', export_yup=True, export_apply=True, export_texcoords=False, export_vertex_color='ACTIVE', export_active_vertex_color_when_no_material=True)
print('готово', OUT, OUT.stat().st_size)
