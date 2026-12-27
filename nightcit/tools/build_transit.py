"""Уличная часть ЛРТ и метро: секции трамвая, створка двери, перрон, опора проводов, вход в метро. Нужен bpy.
  python tools/build_transit.py куда.glb [папка для снимков] ; потом node pack_models.mjs куда.glb public/models/transit.glb
Ливрея своя: бирюза, белый и золотой орнамент. Перёд смотрит в -Y (в игре +Z). Материалы — как в stock.js: lit_ светит всегда, glow_ ночью,
pane_ прозрачное стекло, glass отражает небо, blink_red — сигналы."""
import math
import random
import sys
from pathlib import Path

import bpy
import bmesh
from mathutils import Matrix, Vector

from kit3d import MATS, PARTS, ball, finish, horns, lathe, mat, move, obj_from, rbox, ribbon, tube

OUT = Path(sys.argv[1])
random.seed(4)
for name, color, *more in (
    ('teal', (18, 128, 134), 0.35), ('teal_dark', (12, 74, 84), 0.4), ('white', (236, 239, 241), 0.35), ('gold', (222, 176, 88), 0.35, 0.6), ('black', (20, 22, 26), 0.6), ('rubber', (34, 36, 40), 0.9),
    ('steel', (170, 176, 184), 0.35, 0.7), ('steel_dark', (72, 78, 88), 0.5, 0.5), ('graphite', (46, 50, 58), 0.6), ('concrete', (164, 163, 160), 0.9), ('paving', (142, 141, 140), 0.9), ('granite', (92, 94, 100), 0.7),
    ('yellow', (240, 190, 40), 0.6), ('seat', (36, 92, 150), 0.8), ('seat_warm', (206, 120, 44), 0.8), ('floor_car', (96, 100, 108), 0.8), ('inside', (226, 228, 230), 0.7), ('wood', (166, 112, 66), 0.7),
    ('snow', (236, 240, 246), 0.95), ('glass', (30, 42, 54), 0.1), ('pane_clear', (176, 206, 216), 0.1), ('pane_frost', (150, 200, 206), 0.2),
    ('lit_warm', (255, 236, 204), 0.5), ('lit_board', (255, 170, 50), 0.5), ('lit_lamp', (250, 250, 240), 0.5), ('glow_warm', (255, 206, 130), 0.5), ('glow_white', (240, 246, 255), 0.5), ('glow_teal', (70, 220, 220), 0.5), ('blink_red', (255, 40, 30), 0.5)):
    mat(name, color, *more)


def bx(m, x0, x1, y0, y1, z0, z1, r=0.02):
    return rbox(m, (abs(x1 - x0), abs(y1 - y0), abs(z1 - z0)), ((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2), r)


def words(text, size, loc, material, rot=(math.pi / 2, 0, 0), depth=0.03):
    curve = bpy.data.curves.new('t', 'FONT')
    curve.body, curve.size, curve.align_x, curve.align_y, curve.extrude, curve.resolution_u = text, size, 'CENTER', 'CENTER', depth, 3
    curve.font = FONT
    o = bpy.data.objects.new('t', curve)
    bpy.context.collection.objects.link(o)
    me = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    bpy.data.objects.remove(o)
    me.materials.clear()
    me.materials.append(MATS[material])
    o = bpy.data.objects.new('o', me)
    bpy.context.collection.objects.link(o)
    PARTS.append(o)
    return move(o, loc, rot)


for path in ('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf', '/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf'):
    if Path(path).exists():
        FONT = bpy.data.fonts.load(path)
        break


def both(fn):  # всё, что внутри, повторить на другом борту
    n = len(PARTS)
    fn()
    for o in list(PARTS[n:]):
        c = o.copy()
        c.data = o.data.copy()
        c.data.transform(Matrix.Rotation(math.pi, 4, 'Z') if False else Matrix.Scale(-1, 4, (1, 0, 0)))
        c.data.flip_normals()
        bpy.context.collection.objects.link(c)
        PARTS.append(c)


# ---------- трамвай: ширина 2,65, пол 0,35, крыша 3,35; двери — проёмы 1,4 м ----------
HW, FLOOR, SILL, HEAD, TOP = 1.325, 0.35, 1.05, 2.52, 3.0
DOOR = 0.7


def side(y0, y1, doors, posts):
    """Борт от y0 до y1: низ с орнаментом, окна между стойками, проёмы дверей."""
    def one():
        cuts = [y0]
        for d in doors:
            cuts += [d - DOOR, d + DOOR]
        cuts.append(y1)
        for a, b in zip(cuts[::2], cuts[1::2]):
            bx('teal', HW - 0.07, HW, a, b, 0.2, SILL - 0.12, 0.015)
            bx('white', HW - 0.07, HW, a, b, SILL - 0.12, SILL, 0.01)
            bx('inside', HW - 0.09, HW - 0.07, a, b, FLOOR, SILL, 0.004)
            n = max(1, round((b - a) / posts))
            for k in range(n + 1):  # стойки
                y = a + (b - a) * k / n
                bx('black', HW - 0.065, HW - 0.005, max(a, y - 0.05), min(b, y + 0.05), SILL, HEAD, 0.01)
            bx('pane_clear', HW - 0.045, HW - 0.03, a, b, SILL, HEAD, 0.002)
            n = max(1, round((b - a) / 1.0))
            for k in range(n):  # орнамент золотом по бирюзе
                y = a + (b - a) * (k + 0.5) / n
                for line in horns(0.52):
                    ribbon('gold', [(p + y, q + 0.29) for p, q in line], 0.035, HW + 0.004, 0.0, lambda p, q, x: (x, p, q), (1, 0, 0))
        bx('white', HW - 0.07, HW, y0, y1, HEAD, TOP, 0.015)
        bx('gold', HW - 0.01, HW + 0.006, y0, y1, HEAD + 0.06, HEAD + 0.09, 0.004)
        for d in doors:
            for s in (-1, 1):
                bx('steel_dark', HW - 0.09, HW + 0.004, d + s * (DOOR + 0.02) - 0.03, d + s * (DOOR + 0.02) + 0.03, 0.25, HEAD, 0.01)
            bx('steel_dark', HW - 0.12, HW + 0.02, d - DOOR, d + DOOR, 0.24, FLOOR, 0.01)
            bx('yellow', HW - 0.1, HW + 0.024, d - DOOR, d + DOOR, FLOOR - 0.03, FLOOR + 0.006, 0.004)
            bx('lit_warm', HW - 0.13, HW - 0.09, d - 0.5, d + 0.5, HEAD - 0.05, HEAD - 0.02, 0.004)
    both(one)


def shell(y0, y1, roof=True):
    bx('graphite', -HW + 0.08, HW - 0.08, y0, y1, 0.16, 0.3, 0.02)
    bx('floor_car', -HW + 0.06, HW - 0.06, y0, y1, 0.3, FLOOR, 0.01)
    bx('inside', -HW + 0.06, HW - 0.06, y0, y1, 2.72, 2.78, 0.01)
    # крыша: скруглённая, с коробами и снегом
    bm = bmesh.new()
    arc = [(-HW, TOP - 0.02), (-HW + 0.04, TOP + 0.13), (-HW + 0.22, TOP + 0.26), (-0.6, TOP + 0.33), (0.6, TOP + 0.33), (HW - 0.22, TOP + 0.26), (HW - 0.04, TOP + 0.13), (HW, TOP - 0.02)]
    rows = [[bm.verts.new((x, y, z)) for x, z in arc] for y in (y0, y1)]
    for i in range(len(arc) - 1):
        bm.faces.new((rows[0][i], rows[0][i + 1], rows[1][i + 1], rows[1][i]))
    for r in rows:
        bm.faces.new(r)
    obj_from(bm, 'white')
    for s in (-1, 1):
        bx('lit_warm', s * 0.42 - 0.07, s * 0.42 + 0.07, y0 + 0.2, y1 - 0.2, 2.69, 2.725, 0.01)
        tube('yellow', [(s * 0.62, y0 + 0.2, 2.3), (s * 0.62, y1 - 0.2, 2.3)], 0.018, 8, 1)


def bench(y, face, warm=False):
    """Пара сидений у борта; face −1 — лицом вперёд, 1 — назад."""
    m = 'seat_warm' if warm else 'seat'
    for s in (-1, 1):
        for x in (0.62, 1.03):
            rbox(m, (0.39, 0.42, 0.09), (s * x, y, FLOOR + 0.46), 0.04, 2)
            rbox(m, (0.39, 0.09, 0.62), (s * x, y - face * 0.23, FLOOR + 0.78), 0.04, 2, (face * 0.12, 0, 0))
        bx('steel_dark', s * 0.75, s * 0.95, y - 0.08, y + 0.08, FLOOR, FLOOR + 0.43, 0.01)
        tube('yellow', [(s * 0.42, y - face * 0.28, FLOOR + 1.12), (s * 0.42, y - face * 0.28, 2.3)], 0.016, 8, 1)
        tube('yellow', [(s * 0.42, y - face * 0.28, FLOOR + 1.1), (s * 0.8, y - face * 0.28, FLOOR + 1.14)], 0.016, 8, 1)


def bellows(y):
    for k in range(4):
        bx('rubber', -HW + 0.1, HW - 0.1, y - 0.16 + k * 0.1, y - 0.1 + k * 0.1, 0.3, 0.36, 0.01)
        for s in (-1, 1):
            bx('rubber', s * (HW - 0.12), s * (HW - 0.04), y - 0.17 + k * 0.1, y - 0.09 + k * 0.1, 0.3, 3.1, 0.02)
        bx('rubber', -HW + 0.06, HW - 0.06, y - 0.17 + k * 0.1, y - 0.09 + k * 0.1, 3.0, 3.14, 0.02)


def bogie(y):
    bx('black', -1.05, 1.05, y - 0.95, y + 0.95, 0.12, 0.3, 0.05)
    for s in (-1, 1):
        for k in (-0.62, 0.62):
            lathe('steel_dark', [(0.3, -0.05), (0.3, 0.05)], (s * 0.78, y + k, 0.3), 16, rot=(0, math.pi / 2, 0))


def nose(y0):
    """Обтекаемая кабина: поверхность по высоте z и углу вокруг носа."""
    deep = [(0.2, 1.62, 1.29), (0.55, 1.8, 1.325), (1.0, 1.84, 1.325), (1.08, 1.83, 1.325), (1.7, 1.66, 1.32), (2.3, 1.36, 1.31), (2.52, 1.2, 1.3), (2.62, 1.1, 1.29), (2.9, 0.84, 1.27), (3.12, 0.5, 1.16), (3.3, 0.14, 0.8)]
    n = 22
    def at(i, z, d, w):
        a = -math.pi / 2 + math.pi * i / n
        s, c = math.sin(a), max(0.0, math.cos(a))
        return (math.copysign(abs(s) ** 0.62, s) * w, y0 - c ** 0.62 * d, z)
    def part(material, rows, keep, grow=0.0):
        bm = bmesh.new()
        for (z0, d0, w0), (z1, d1, w1) in zip(rows, rows[1:]):
            for i in range(n):
                if keep(i):
                    bm.faces.new([bm.verts.new(p) for p in (at(i, z0, d0 + grow, w0 + grow), at(i + 1, z0, d0 + grow, w0 + grow), at(i + 1, z1, d1 + grow, w1 + grow), at(i, z1, d1 + grow, w1 + grow))])
        bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=0.0005)
        return obj_from(bm, material)
    part('teal', deep[:3], lambda i: True)
    part('white', deep[2:4], lambda i: True)
    part('glass', deep[3:7], lambda i: True)
    part('glass', deep[6:8], lambda i: True)
    part('white', deep[7:], lambda i: True)
    part('gold', [(0.96, 1.845, 1.327), (0.99, 1.845, 1.327)], lambda i: True, 0.006)
    # крышка носа сверху
    bm = bmesh.new()
    z, d, w = deep[-1]
    bm.faces.new([bm.verts.new(at(i, z, d, w)) for i in range(n + 1)])
    obj_from(bm, 'white')
    # фары, табло, дворник, сцепка под юбкой
    for s in (-1, 1):
        for k, m in enumerate(('lit_lamp', 'glow_white')):
            rbox(m, (0.26, 0.05, 0.07), (s * (0.86 - k * 0.08), y0 - 1.62 - k * 0.1, 0.66 - k * 0.12), 0.02, 2, (0, 0, s * 0.42))
        rbox('blink_red' if False else 'graphite', (0.34, 0.04, 0.26), (s * 0.84, y0 - 1.615, 0.62), 0.03, 2, (0, 0, s * 0.42))
        tube('black', [(s * (HW + 0.02), y0 - 0.25, 2.5), (s * (HW + 0.2), y0 - 0.42, 2.42), (s * (HW + 0.2), y0 - 0.42, 2.0)], 0.02, 6, 3)
        rbox('black', (0.08, 0.12, 0.42), (s * (HW + 0.2), y0 - 0.42, 1.95), 0.03, 2)
    tube('black', [(0.1, y0 - 1.86, 1.12), (0.32, y0 - 1.72, 1.6), (0.5, y0 - 1.52, 1.98)], 0.014, 6, 3)
    for line in horns(0.62):
        ribbon('gold', [(p, q + 0.27) for p, q in line], 0.045, y0 - 1.83, 0.02)
    bx('black', -0.75, 0.75, y0 - 1.2, y0 - 1.05, 2.56, 2.86, 0.03)  # рамка маршрута: название рисует игра
    bx('graphite', -HW + 0.1, HW - 0.1, y0 - 1.4, y0, 0.14, 0.32, 0.03)


def tram_head():
    y0, y1 = -3.3, 5.05
    shell(y0, y1)
    side(y0, y1, [1.6], 1.45)
    nose(y0)
    # стенка кабины с окном в салон
    bx('inside', -HW + 0.08, -0.45, y0 + 0.05, y0 + 0.13, FLOOR, 2.72)
    bx('inside', 0.45, HW - 0.08, y0 + 0.05, y0 + 0.13, FLOOR, 2.72)
    bx('graphite', -0.45, 0.45, y0 + 0.06, y0 + 0.12, FLOOR, 2.72)
    bx('lit_board', -0.4, 0.4, y0 + 0.13, y0 + 0.15, 2.46, 2.6, 0.005)
    for y, face, warm in ((-2.4, -1, False), (-1.45, -1, False), (-0.5, -1, True), (3.6, 1, False), (4.55, 1, False)):
        bench(y, face, warm)
    for s in (-1, 1):
        tube('yellow', [(s * 0.62, 0.75, FLOOR), (s * 0.62, 0.75, 2.3)], 0.018, 8, 1)
        tube('yellow', [(s * 0.62, 2.45, FLOOR), (s * 0.62, 2.45, 2.3)], 0.018, 8, 1)
    bogie(-1.6)
    bogie(3.6)
    for y in (-1.2, 1.7):
        rbox('steel', (1.6, 1.9, 0.26), (0, y, 3.42), 0.06, 2)
        rbox('snow', (1.45, 1.7, 0.06), (0, y, 3.56), 0.03, 2)
    bellows(5.2)


def tram_mid():
    shell(-5.05, 5.05)
    side(-5.05, 5.05, [-2.5, 2.5], 1.45)
    for y, face, warm in ((-4.5, 1, False), (-0.95, -1, True), (0.0, -1, False), (0.95, 1, False), (4.5, -1, False)):
        bench(y, face, warm)
    for s in (-1, 1):
        for y in (-3.35, -1.65, 1.65, 3.35):
            tube('yellow', [(s * 0.62, y, FLOOR), (s * 0.62, y, 2.3)], 0.018, 8, 1)
    bogie(-3.4)
    bogie(3.4)
    rbox('steel', (1.6, 2.2, 0.28), (0, 2.6, 3.43), 0.06, 2)
    rbox('snow', (1.45, 2.0, 0.06), (0, 2.6, 3.58), 0.03, 2)
    # токоприёмник касается провода на высоте 5,6
    for s in (-1, 1):
        tube('steel_dark', [(s * 0.5, -1.2, 3.42), (s * 0.44, -2.5, 4.5)], 0.03, 6, 1)
        tube('steel_dark', [(s * 0.44, -2.5, 4.5), (s * 0.4, -1.35, 5.48)], 0.024, 6, 1)
        rbox('steel', (0.16, 0.9, 0.12), (s * 0.5, -1.2, 3.4), 0.03)
    for y in (-1.5, -1.2):
        tube('black', [(-0.95, y, 5.42), (-0.7, y, 5.52), (0.7, y, 5.52), (0.95, y, 5.42)], 0.024, 6, 2)
    tube('steel_dark', [(-0.44, -2.5, 4.5), (0.44, -2.5, 4.5)], 0.02, 6, 1)


def tram_leaf():
    """Одна створка: 0,68 × 2,2, наружу смотрит +X."""
    w = 0.34
    bx('white', -0.02, 0.025, -w, w, 0.0, 0.42, 0.01)
    bx('teal', 0.02, 0.03, -w, w, 0.06, 0.36, 0.006)
    bx('black', -0.02, 0.025, -w, -w + 0.06, 0.42, 2.12, 0.008)
    bx('black', -0.02, 0.025, w - 0.06, w, 0.42, 2.12, 0.008)
    bx('black', -0.02, 0.025, -w, w, 2.04, 2.14, 0.008)
    bx('pane_clear', -0.005, 0.01, -w + 0.05, w - 0.05, 0.42, 2.05, 0.002)
    bx('glow_teal', 0.026, 0.034, -0.05, 0.05, 1.0, 1.1, 0.004)


# ---------- перрон: 34 × 2,2 м, путь со стороны -X ----------
def tram_stop():
    L, W, T = 17, 1.1, 0.28
    bx('concrete', -W, W, -L + 2.2, L - 2.2, 0, T, 0.02)
    for s in (-1, 1):  # пандусы на торцах
        bm = bmesh.new()
        v = [bm.verts.new(p) for p in ((-W, s * (L - 2.2), T), (W, s * (L - 2.2), T), (W, s * L, 0.02), (-W, s * L, 0.02), (-W, s * (L - 2.2), 0), (W, s * (L - 2.2), 0))]
        for f in ((0, 1, 2, 3), (0, 3, 4), (1, 5, 2)):
            bm.faces.new([v[i] for i in f])
        obj_from(bm, 'concrete', False)
    bx('paving', -W + 0.5, W - 0.1, -L + 2.3, L - 2.3, T, T + 0.012, 0.003)
    bx('yellow', -W + 0.3, -W + 0.48, -L + 2.2, L - 2.2, T, T + 0.018, 0.004)
    bx('granite', -W - 0.02, -W + 0.12, -L + 2.2, L - 2.2, T - 0.05, T + 0.02, 0.01)
    for k in range(13):  # снег у дальнего края
        rbox('snow', (0.24, 1.6 + random.random(), 0.08), (W - 0.2, -13 + k * 2.17, T + 0.03), 0.04, 2)
    # ограждение от машин
    for k in range(20):
        y = -14 + k * 28 / 19
        if abs(y) < 6.4 and k % 1 == 0 and abs(y) > 6.2:
            continue
        tube('steel_dark', [(W - 0.06, y, T), (W - 0.06, y, T + 1.02)], 0.022, 6, 1)
    for z in (0.5, 1.02):
        tube('steel_dark', [(W - 0.06, -14, T + z), (W - 0.06, 14, T + z)], 0.02, 6, 1)
    for k in range(9):
        y = -12.6 + k * 3.15
        for line in horns(0.42):
            ribbon('gold', [(p + y, q + T + 0.54) for p, q in line], 0.03, W - 0.03, 0.0, lambda p, q, x: (x, p, q), (1, 0, 0))
    # два стеклянных навеса с деревянной спинкой
    for c in (-6.2, 6.2):
        for y in (c - 2.7, c, c + 2.7):
            bx('graphite', W - 0.32, W - 0.2, y - 0.06, y + 0.06, T, T + 2.55, 0.02)
            tube('graphite', [(W - 0.26, y, T + 2.5), (W - 0.8, y, T + 2.68), (-W + 0.35, y, T + 2.84)], 0.045, 8, 4)
        bm = bmesh.new()
        rows = [[bm.verts.new((x, y, z)) for x, z in ((W - 0.1, T + 2.56), (0.2, T + 2.78), (-W + 0.28, T + 2.9))] for y in (c - 3, c + 3)]
        for i in range(2):
            bm.faces.new((rows[0][i], rows[0][i + 1], rows[1][i + 1], rows[1][i]))
        o = obj_from(bm, 'graphite')
        o.data.materials.clear()
        o.data.materials.append(MATS['pane_frost'])
        rbox('snow', (0.9, 5.7, 0.07), (W - 0.62, c, T + 2.72), 0.03, 2, (0, 0.22, 0))
        bx('glow_warm', -W + 0.3, -W + 0.36, c - 2.9, c + 2.9, T + 2.79, T + 2.84, 0.01)
        bx('pane_clear', W - 0.24, W - 0.22, c - 2.7, c + 2.7, T + 0.35, T + 2.3, 0.003)
        for k in range(5):
            bx('wood', W - 0.74, W - 0.36, c - 1.9, c + 1.9, T + 0.44, T + 0.48, 0.01) if k == 0 else bx('wood', W - 0.34, W - 0.3, c - 1.9, c + 1.9, T + 0.52 + k * 0.12, T + 0.6 + k * 0.12, 0.01)
        for y in (c - 1.6, c + 1.6):
            bx('graphite', W - 0.7, W - 0.4, y - 0.04, y + 0.04, T, T + 0.44, 0.01)
    # стойка с часами прибытия (цифры рисует игра) и урна
    bx('graphite', 0.35, 0.47, -0.55, 0.55, T, T + 2.5, 0.03)
    bx('teal', 0.33, 0.49, -0.58, 0.58, T + 2.5, T + 2.72, 0.02)
    lathe('steel_dark', [(0.17, 0), (0.2, 0.7), (0.17, 0.72)], (0.7, 1.4, T), 14)
    for y in (-14.4, 14.4):
        tube('steel_dark', [(W - 0.15, y, T), (W - 0.15, y, T + 3.6)], 0.05, 8, 1)
        rbox('lit_lamp', (0.5, 0.16, 0.05), (W - 0.42, y, T + 3.58), 0.02)


# ---------- опора между путями: два кронштейна, провод на 5,6 ----------
def tram_pole():
    lathe('granite', [(0.26, 0), (0.26, 0.16), (0.2, 0.2)], (0, 0, 0), 12)
    lathe('graphite', [(0.13, 0.2), (0.11, 3.0), (0.085, 6.9)], (0, 0, 0), 12)
    lathe('gold', [(0.15, 1.1), (0.16, 1.16), (0.15, 1.22)], (0, 0, 0), 12)
    lathe('gold', [(0.115, 6.86), (0.13, 6.95), (0.02, 7.12)], (0, 0, 0), 12)
    for s in (-1, 1):
        tube('graphite', [(0, 0, 6.35), (s * 1.2, 0, 6.42), (s * 2.35, 0, 6.42)], 0.035, 8, 3)
        tube('graphite', [(s * 0.05, 0, 5.7), (s * 0.9, 0, 6.38)], 0.025, 8, 1)
        tube('steel', [(s * 1.9, 0, 6.42), (s * 1.9, 0, 5.62)], 0.014, 6, 1)
        lathe('teal', [(0.05, 0), (0.06, 0.05), (0.05, 0.1), (0.06, 0.15), (0.04, 0.2)], (s * 1.9, 0, 6.1), 10)
        tube('graphite', [(s * 0.1, 0, 4.7), (s * 0.7, 0, 5.0), (s * 1.5, 0, 5.02)], 0.03, 8, 3)  # фонарь
        rbox('lit_lamp', (0.62, 0.2, 0.05), (s * 1.6, 0, 4.98), 0.02)
        rbox('graphite', (0.68, 0.24, 0.06), (s * 1.6, 0, 5.03), 0.02)


# ---------- вход в метро: стеклянный свод над лестницей, перёд открыт в -Y ----------
def metro_entry():
    W, L = 2.6, 5.5
    bx('granite', -W, W, -L, L, 0, 0.16, 0.02)
    for s in (-1, 1):
        bx('granite', s * (W - 0.3), s * W, -L + 0.6, L, 0.16, 1.0, 0.03)
        bx('steel', s * (W - 0.34), s * (W + 0.03), -L + 0.6, L, 1.0, 1.07, 0.02)
        for k in range(7):
            for line in horns(0.62):
                ribbon('gold', [(p + (-3.9 + k * 1.4) * s, q + 0.27) for p, q in line], 0.045, s * (W + 0.004), 0.0, lambda p, q, x, s=s: (x, p * s, q), (s, 0, 0))
    bx('granite', -W, W, L - 0.3, L, 0.16, 1.0, 0.03)
    # ступени вниз: темнеют к глубине, внизу свет зала
    for k in range(11):
        y = -L + 1.6 + k * 0.62
        bx('concrete' if k < 7 else 'steel_dark', -W + 0.3, W - 0.3, y, y + 0.62, 0.17 - 0.01 * k, 0.172 - 0.01 * k, 0.001)
    bx('black', -W + 0.32, W - 0.32, -L + 1.5, L - 0.35, 0.165, 0.18, 0.002)
    for k in range(9):  # светлые кромки ступеней рисуют спуск
        y = -L + 1.7 + k * 0.52 * (1 - k * 0.035)
        w = (W - 0.4) * (1 - k * 0.035)
        bx('glow_warm' if k % 1 else 'steel', -w, w, y, y + 0.09, 0.182, 0.188, 0.001)
    for s in (-0.03, 0.03):
        tube('steel', [(s, -L + 1.4, 0.18), (s, -L + 1.4, 1.1), (s, 0.6, 1.0)], 0.03, 8, 1)
    # арки и стекло свода
    def arc(r_x, r_z, n=14):
        return [(-math.cos(math.pi * i / n) * r_x, 1.0 + math.sin(math.pi * i / n) ** 0.8 * r_z) for i in range(n + 1)]
    for k in range(7):
        y = -L + 0.7 + k * (2 * L - 0.9) / 6
        tube('steel' if k else 'teal', [(x, y, z) for x, z in arc(W - 0.12, 2.75)], 0.06 if k else 0.15, 8, 1)
    bm = bmesh.new()
    rows = [[bm.verts.new((x, y, z)) for x, z in arc(W - 0.14, 2.72)] for y in (-L + 0.7, L - 0.2)]
    for i in range(14):
        bm.faces.new((rows[0][i], rows[0][i + 1], rows[1][i + 1], rows[1][i]))
    obj_from(bm, 'pane_frost')
    bm = bmesh.new()
    bm.faces.new([bm.verts.new((x, L - 0.2, z)) for x, z in arc(W - 0.14, 2.72)])
    obj_from(bm, 'pane_frost')
    bx('glow_warm', -0.06, 0.06, -L + 0.9, L - 0.4, 3.6, 3.65, 0.01)
    bx('teal_dark', -W + 0.15, W - 0.15, -L + 0.45, -L + 0.62, 3.0, 3.62, 0.04)
    words('МЕТРО', 0.44, (0, -L + 0.44, 3.31), 'glow_white')
    # столб с буквой: виден издалека
    x, y = W + 0.75, -L + 0.4
    lathe('graphite', [(0.09, 0), (0.08, 4.6)], (x, y, 0), 10)
    rbox('teal', (1.15, 0.24, 1.15), (x, y, 5.1), 0.16, 4)
    for s in (-1, 1):
        words('М', 0.92, (x, y + s * 0.13, 5.09), 'glow_white', (math.pi / 2, 0, 0 if s < 0 else math.pi), 0.02)


soft = dict(rays=24, reach=0.9, strength=0.6)
for name, fn, more in (('tram_head', tram_head, {}), ('tram_mid', tram_mid, {}), ('tram_leaf', tram_leaf, dict(strength=0.2)), ('tram_stop', tram_stop, dict(floor=0.0)), ('tram_pole', tram_pole, dict(floor=0.0)), ('metro_entry', metro_entry, dict(floor=0.0))):
    fn()
    finish(name, **{**soft, **more})
bpy.ops.export_scene.gltf(filepath=str(OUT), export_format='GLB', export_yup=True, export_apply=True, export_texcoords=False, export_vertex_color='ACTIVE', export_active_vertex_color_when_no_material=True)
print('готово', OUT.stat().st_size)
if len(sys.argv) > 2:
    from preview import show
    show([o for o in bpy.context.scene.objects if o.type == 'MESH'], Path(sys.argv[2]))
