"""Модели Медеу и Шымбулака: стадион, станции и кабины канаток, дома, ворота трассы, лыжи. Нужен bpy.
  python tools/build_tau_models.py куда.glb [папка для снимков|-] [имена…] ; потом node pack_models.mjs куда.glb public/models/tau.glb
Перёд смотрит в -Y (в игре +Z). Материалы — как в stock.js: glow_ горит ночью, lit_ всегда, glass отражает небо, tint_ красит игра.
Вывески свои, без чужих названий и логотипов."""
import math
import random
import sys
from pathlib import Path

import bpy
import bmesh
from mathutils import Matrix, Vector

from kit3d import MATS, PARTS, ball, finish, horns, lathe, mat, move, obj_from, rbox, ribbon, tube

OUT = Path(sys.argv[1])
random.seed(5)
for name, color, *more in (
    ('concrete', (188, 188, 190), 0.9), ('concrete_dark', (128, 130, 136), 0.9), ('white', (236, 239, 243), 0.6), ('gold', (222, 176, 88), 0.4), ('blue', (38, 98, 168), 0.6), ('teal', (18, 128, 134), 0.5),
    ('red', (204, 44, 48), 0.6), ('orange', (240, 124, 34), 0.6), ('yellow', (242, 192, 44), 0.6), ('black', (26, 28, 32), 0.7), ('graphite', (54, 58, 66), 0.6), ('steel', (168, 174, 182), 0.4), ('steel_dark', (86, 92, 102), 0.5),
    ('timber', (148, 96, 58), 0.8), ('timber_dark', (92, 60, 40), 0.8), ('timber_pale', (196, 150, 100), 0.8), ('stone', (134, 130, 126), 0.95), ('plaster', (228, 220, 206), 0.9), ('ochre', (214, 160, 92), 0.9),
    ('snow', (240, 244, 251), 0.95), ('ice', (206, 226, 240), 0.3), ('seat_a', (40, 104, 176), 0.8), ('seat_b', (226, 178, 60), 0.8), ('rubber', (38, 40, 44), 0.9),
    ('glass', (34, 48, 62), 0.1), ('glass_warm', (72, 62, 50), 0.1), ('pane_clear', (176, 206, 216), 0.1), ('glow_warm', (255, 206, 130), 0.5), ('glow_white', (240, 246, 255), 0.5), ('lit_lamp', (250, 250, 240), 0.5),
    ('lit_board', (255, 170, 50), 0.5), ('skin', (222, 170, 134), 0.8), ('tint_suit', (255, 255, 255), 0.8), ('pants', (40, 46, 62), 0.8), ('fir', (44, 72, 60), 0.9)):
    mat(name, color, *more)
for path in ('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf', '/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf'):
    if Path(path).exists():
        FONT = bpy.data.fonts.load(path)
        break
pi = math.pi


def bx(m, x0, x1, y0, y1, z0, z1, r=0.02):
    return rbox(m, (abs(x1 - x0), abs(y1 - y0), abs(z1 - z0)), ((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2), r)


def words(text, size, loc, material, rot=(pi / 2, 0, 0), depth=0.03):
    curve = bpy.data.curves.new('t', 'FONT')
    curve.body, curve.size, curve.align_x, curve.align_y, curve.extrude, curve.resolution_u = text, size, 'CENTER', 'CENTER', depth, 2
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


def sheet(material, rows, smooth=False):
    """поверхность по рядам точек"""
    bm = bmesh.new()
    grid = [[bm.verts.new(p) for p in row] for row in rows]
    for a, b in zip(grid, grid[1:]):
        for i in range(len(a) - 1):
            bm.faces.new((a[i], a[i + 1], b[i + 1], b[i]))
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=0.001)
    return obj_from(bm, material, smooth)


# ---------- стадион «Медеу»: чаша вокруг льда. Прямые по 112 м, радиус поворота 36 ----------
S, ICE = 56, 36


def bend(r, a):
    """точка на стадионном овале: a — 0…4, четверти: восточная прямая, южный поворот, западная прямая, северный поворот"""
    k, t = int(a) % 4, a - int(a)
    if k == 0:
        return (r, S - 2 * S * t)
    if k == 1:
        return (r * math.cos(t * pi), -S - r * math.sin(t * pi))
    if k == 2:
        return (-r, -S + 2 * S * t)
    return (-r * math.cos(t * pi), S + r * math.sin(t * pi))


def band(material, profile, a0, a1, n, smooth=False):
    """профиль [(радиус, высота)] вдоль куска овала"""
    marks = [a0 + (a1 - a0) * i / n for i in range(n + 1)]
    return sheet(material, [[(*bend(r, min(a, 3.9999)), z) for r, z in profile] for a in marks], smooth)


def medeu():
    # борт вокруг льда: синие маты на поворотах, белый на прямых
    for a0, a1, m, n in ((0, 1, 'white', 4), (1, 2, 'blue', 20), (2, 3, 'white', 4), (3, 4, 'blue', 20)):
        band(m, [(ICE + 0.4, 0), (ICE + 0.4, 1.05), (ICE + 0.75, 1.05), (ICE + 0.75, 0)], a0, a1, n)
    band('concrete', [(ICE + 0.75, 0.06), (ICE + 6, 0.08)], 0, 4, 48)
    # трибуны: две прямые и поворот у входа — ступени бетона, на них ряды кресел
    ROWS, D, U = 12, 0.92, 0.44
    R0 = ICE + 6
    for a0, a1, n in ((0.02, 0.98, 4), (2.02, 2.98, 4)):
        steps = []
        for i in range(ROWS):
            steps += [(R0 + i * D, 0.1 + i * U + (U if i else 0.9)), (R0 + (i + 1) * D, 0.1 + i * U + (U if i else 0.9))]
        steps = [(R0, 0)] + steps
        band('concrete', steps, a0, a1, n)
        top = steps[-1]
        band('concrete_dark', [(top[0], top[1]), (top[0], top[1] + 1.1), (top[0] + 0.3, top[1] + 1.1), (top[0] + 0.3, -2.5)], a0, a1, n)
        # кресла секциями
        for sec in range(8):
            t0 = a0 + (a1 - a0) * (sec + 0.07) / 8
            t1 = a0 + (a1 - a0) * (sec + 0.93) / 8
            for i in range(1, ROWS):
                r, z = R0 + i * D + 0.36, steps[1 + 2 * i][1]
                band('seat_b' if (sec + i) % 9 == 0 else 'seat_a', [(r, z + 0.02), (r, z + 0.38), (r + 0.42, z + 0.42), (r + 0.5, z + 0.8), (r + 0.55, z + 0.8), (r + 0.52, z)], t0, t1, 1)
        # контрфорсы снаружи — ритм фасада, на торце золотой ромб
        for i in range(15):
            x, y = bend(top[0] + 0.3, a0 + (a1 - a0) * (i + 0.5) / 15)
            s = 1 if x > 0 else -1
            sheet('white', [[(x, y + d, -2.5), (x + s * 2.6, y + d, -2.5), (x + s * 0.9, y + d, top[1] + 1.1), (x, y + d, top[1] + 1.1)] for d in (-0.35, 0.35)])
            sheet('white', [[(x + s * 2.6, y + d, -2.5), (x + s * 0.9, y + d, top[1] + 1.1), (x, y + d, top[1] + 1.1)] for d in (-0.35, 0.35)])
            for d in (-0.35, 0.35):
                sheet('white', [[(x, y + d, -2.5), (x + s * 2.6, y + d, -2.5)], [(x, y + d, top[1] + 1.1), (x + s * 0.9, y + d, top[1] + 1.1)]])
    # поворот на юге: низкая насыпь под снегом, посередине табло
    band('snow', [(ICE + 6, 0.1), (ICE + 8, 1.0), (ICE + 13, 1.5), (ICE + 17, -1.5)], 1, 2, 24, True)
    y = -S - ICE - 11
    for x in (-7, 7):
        lathe('steel_dark', [(0.35, 0), (0.3, 7)], (x, y - 0.6, 0), 10)
    bx('graphite', -10, 10, y - 0.9, y, 6, 12.6, 0.12)
    bx('black', -9.5, 9.5, y, y + 0.06, 6.4, 12.2)
    words('МЕДЕУ', 2.0, (0, y + 0.12, 10.7), 'lit_board', (pi / 2, 0, pi))
    for k, t in enumerate(('500 М', 'РЕКОРД ДНЯ')):
        words(t, 0.95, (0, y + 0.12, 8.7 - k * 1.45), 'lit_lamp', (pi / 2, 0, pi))
    # главное здание на северном повороте: дуга с белыми пилонами, сверху козырёк
    def arc(r, t):  # t 0…1 вдоль дуги, центр поворота (0, S)
        a = pi * (0.14 + 0.72 * t)
        return (math.cos(a) * r, S + math.sin(a) * r)

    def wall(material, r0, z0, r1, z1, n=36, t0=0.0, t1=1.0):
        return sheet(material, [[(*arc(r, t0 + (t1 - t0) * i / n), z) for r, z in ((r0, z0), (r1, z1))] for i in range(n + 1)])
    IN, FACE = ICE + 8, ICE + 27
    wall('concrete', IN, 0, IN, 4)
    wall('glass', IN + 0.02, 4, IN + 0.02, 7.6)
    wall('concrete', IN, 7.6, IN, 8.6)
    for i in range(7):  # ступени-трибуна под стеклом
        wall('concrete', IN - 5 + i * 0.8, 0.5 + i * 0.5, IN - 4.2 + i * 0.8, 0.5 + i * 0.5)
        wall('seat_a' if i % 3 else 'seat_b', IN - 4.6 + i * 0.8, 0.55 + i * 0.5, IN - 4.45 + i * 0.8, 1.15 + i * 0.5, 36, 0.04, 0.96)
        wall('concrete', IN - 5 + i * 0.8, i * 0.5, IN - 5 + i * 0.8, 0.5 + i * 0.5)
    wall('stone', FACE, -3, FACE, 1.2)
    wall('glass_warm', FACE - 0.6, 1.2, FACE - 0.6, 10.2)
    for z in (4.1, 7.1):
        wall('white', FACE - 0.7, z, FACE - 0.2, z)
        wall('white', FACE - 0.2, z, FACE - 0.2, z + 0.45)
        wall('white', FACE - 0.2, z + 0.45, FACE - 0.7, z + 0.45)
    wall('snow', IN - 1.6, 9.35, FACE + 3.2, 10.75)
    wall('white', FACE + 3.2, 10.75, FACE + 3.2, 9.9)
    wall('concrete', FACE + 3.2, 9.9, IN - 1.6, 8.5)
    wall('white', IN - 1.6, 8.5, IN - 1.6, 9.35)
    wall('gold', FACE + 3.23, 10.12, FACE + 3.23, 10.36)
    for end in (0, 1):  # торцы
        p = [arc(r, end) for r in (IN, FACE)]
        sheet('stone', [[(*p[0], -3), (*p[1], -3)], [(*p[0], 8.6), (*p[1], 10)]])
    for i in range(23):  # белые пилоны-паруса
        t = (i + 0.5) / 23
        if 0.42 < t < 0.58:
            continue
        a = pi * (0.14 + 0.72 * t)
        out, sidev = Vector((math.cos(a), math.sin(a), 0)), Vector((-math.sin(a), math.cos(a), 0))
        c = Vector((0, S, 0))
        prof = [(FACE - 0.3, -2.5), (FACE + 1.9, -2.5), (FACE + 0.7, 3), (FACE + 1.0, 7.2), (FACE + 3.0, 10.3), (FACE - 0.3, 10.3)]
        for d in (-0.22, 0.22):
            bm = bmesh.new()
            bm.faces.new([bm.verts.new(c + out * r + sidev * d + Vector((0, 0, z))) for r, z in prof])
            obj_from(bm, 'white', False)
        sheet('white', [[c + out * r + sidev * d + Vector((0, 0, z)) for d in (-0.22, 0.22)] for r, z in prof[1:5]])
    # вход посередине: портал, двери, надпись и орнамент
    y = S + FACE
    bx('white', -7.2, -6.2, y - 1.5, y + 3.4, -3, 12.6, 0.15)
    bx('white', 6.2, 7.2, y - 1.5, y + 3.4, -3, 12.6, 0.15)
    bx('white', -7.2, 7.2, y - 1.5, y + 3.4, 10.4, 14.2, 0.2)
    bx('teal', -6.7, 6.7, y + 3.4, y + 3.48, 10.8, 13.8)
    words('МЕДЕУ', 2.5, (0, y + 3.52, 12.25), 'glow_white', (pi / 2, 0, pi), 0.06)
    bx('glass_warm', -6.2, 6.2, y - 0.4, y - 0.3, 0.2, 10.4)
    for i in range(6):
        bx('steel_dark', -6.2 + i * 2.48 - 0.06, -6.2 + i * 2.48 + 0.06, y - 0.3, y - 0.1, 0, 10.4)
    bx('stone', -9, 9, y - 0.6, y + 7, -1.2, -0.2, 0.05)
    for k in range(5):
        bx('concrete', -9, 9, y + 7 + k * 0.4, y + 7.4 + k * 0.4, -1.6, -0.36 - k * 0.16)
    for s in (-1, 1):
        for shape in horns(2.6):
            ribbon('gold', [(px * 1 + s * 6.7 * 0 , pz) for px, pz in shape], 0.17, 0, 0.04, plane=lambda a, b, _y, s=s: (s * 3.6 + a, y - 0.28, 5.0 + b), out=(0, 1, 0))


def mast():  # прожекторная мачта катка, 35 м
    lathe('steel', [(0.55, 0), (0.42, 12), (0.3, 25), (0.24, 33)], seg=10)
    bx('concrete', -0.9, 0.9, -0.9, 0.9, -1.5, 0.5, 0.06)
    for row in range(4):
        z = 30.6 + row * 1.35
        bx('steel_dark', -2.6, 2.6, -0.12, 0.05, z - 0.08, z + 0.08)
        for i in range(5):
            x = -2.2 + i * 1.1
            rbox('graphite', (0.85, 0.35, 0.85), (x, -0.35, z), 0.08, 1, (0.45, 0, 0))
            rbox('glow_white', (0.7, 0.05, 0.7), (x, -0.54, z - 0.08), 0.02, 1, (0.45, 0, 0))
    for x in (-2.6, 2.6):
        bx('steel_dark', x - 0.05, x + 0.05, -0.12, 0.05, 30.3, 35)


# ---------- канатки ----------
def station():  # открытая с -Y: туда уходит канат. Пол 0, трос на 6,5
    W, L = 7.5, 13
    bx('concrete', -W - 1, W + 1, -L, L, -2.5, 0.02, 0.05)
    bx('snow', -W - 3, W + 3, -L - 5, -L, -2.5, 0.0, 0.1)
    for x in (-W, W):
        for y in (-L + 1, -L / 3, L / 3, L - 1):
            bx('timber', x - 0.28, x + 0.28, y - 0.28, y + 0.28, 0, 6.7, 0.03)
        bx('glass', x - 0.05, x + 0.05, -L / 3, L - 1, 0.9, 6.0)
        bx('stone', x - 0.25, x + 0.25, -L / 3, L - 1, 0, 0.95, 0.05)
        for y in range(-3, 12, 3):
            bx('timber_dark', x - 0.1, x + 0.1, y - 0.07, y + 0.07, 0.9, 6.2)
    bx('timber_pale', -W, W, L - 1.2, L - 0.9, 0, 6.6)
    bx('glass_warm', -5.5, 5.5, L - 0.88, L - 0.8, 1, 5)
    # крыша — волна, как снежный надув: из реек, сверху снег
    rows, under = [], []
    for i in range(17):
        t = i / 16
        y = -L - 3.2 + t * (2 * L + 5)
        h = 8.4 + 2.2 * math.sin(t * pi * 0.9 + 0.35) - 0.8 * t
        rows.append([(x * (W + 2.4) / 6, y, h - 0.055 * x * x * 0.9) for x in range(-6, 7)])
        under.append([(p[0] * 0.985, p[1], p[2] - 0.42) for p in rows[-1]])
    sheet('snow', rows, True)
    sheet('timber_pale', under, True)
    for a, b in ((rows[0], under[0]), (rows[-1], under[-1])):
        sheet('timber', [a, b])
    for e in (0, -1):
        sheet('timber', [[r[e] for r in rows], [r[e] for r in under]])
    for y in (-L + 1, -L / 3, L / 3, L - 1):
        t = (y + L + 3.2) / (2 * L + 5)
        h = 8.4 + 2.2 * math.sin(t * pi * 0.9 + 0.35) - 0.8 * t - 0.5
        tube('timber', [(-W, y, 6.4), (-W * 0.55, y, h - 0.75), (0, y, h - 0.3), (W * 0.55, y, h - 0.75), (W, y, 6.4)], 0.2, 6, 3)
    # механизм: колесо на 5,2 м в поперечнике и рельсы, по которым едут кабины
    bx('steel_dark', -3.2, 3.2, -9, 7.5, 7.0, 7.35, 0.08)
    bx('white', -2.4, 2.4, -7.5, 5, 7.3, 8.1, 0.25)
    bx('teal', -2.45, 2.45, -7.55, 5.05, 7.52, 7.72)
    lathe('steel', [(0.3, 0), (2.6, 0.02), (2.6, 0.2), (0.3, 0.24)], (0, 4.2, 6.45), 28)
    lathe('rubber', [(2.66, 0), (2.66, 0.12), (2.5, 0.12), (2.5, 0)], (0, 4.2, 6.5), 28, caps=False)
    for x in (-2.6, 2.6):
        tube('steel', [(x, -11, 6.62), (x, 4.2, 6.62)], 0.07, 6, 1)
        for y in range(-10, 4, 1):
            lathe('rubber', [(0.16, -0.04), (0.16, 0.04)], (x, y, 6.86), 8, rot=(0, pi / 2, 0))
    for y in (-8, 6.5):
        bx('steel_dark', -3.9, 3.9, y - 0.2, y + 0.2, 7.05, 7.4)
        for x in (-3.9, 3.9):
            bx('steel_dark', x - 0.2, x + 0.2, y - 0.2, y + 0.2, 0, 7.4)
    # перрон: жёлтая кромка, перила, табло, лампы
    for x in (-4.3, 4.3):
        bx('yellow', x - 0.08, x + 0.08, -9, 8, 0.02, 0.05)
    for s in (-1, 1):
        tube('steel', [(s * 1.0, -8, 0), (s * 1.0, -8, 1.05), (s * 1.0, 2, 1.05), (s * 1.0, 2, 0)], 0.035, 6, 1)
        for y in (-10, -3, 4, 10):
            bx('glow_warm', s * 5.6 - 0.5, s * 5.6 + 0.5, y - 0.1, y + 0.1, 6.6, 6.7)
    bx('black', -2, 2, L - 1.4, L - 1.25, 5.2, 6.2, 0.04)


def pylon_shaft():  # высота 1 м, растягивается
    lathe('steel', [(0.62, 0), (0.5, 1.0)], seg=12)


def pylon_head():  # ось каната на z = 0
    bx('steel_dark', -3.3, 3.3, -0.22, 0.22, -0.9, -0.5, 0.05)
    lathe('steel', [(0.5, -1.4), (0.5, -0.3), (0.3, 0.5)], seg=12)
    for x in (-2.6, 2.6):
        bx('steel', x - 0.12, x + 0.12, -1.7, 1.7, -0.5, -0.3, 0.04)
        for y in (-1.5, -0.9, -0.3, 0.3, 0.9, 1.5):
            lathe('rubber', [(0.21, -0.06), (0.21, 0.06)], (x, y, -0.24), 10, rot=(0, pi / 2, 0))
        bx('steel_dark', x + math.copysign(0.4, x) - 0.2, x + math.copysign(0.4, x) + 0.2, -1.8, 1.8, -0.62, -0.56)
    for x in (-1.6, 1.6):
        tube('steel_dark', [(x, 0, -0.6), (x, 0, 0.9), (0, 0, 1.3)], 0.06, 6, 1)


def hanger(top, drop):
    tube('steel_dark', [(0, 0, top), (0, 0.0, top - 0.5), (0, 0, drop)], 0.055, 6, 1)
    bx('graphite', -0.12, 0.12, -0.32, 0.32, top - 0.1, top + 0.1, 0.03)


def cabin():  # канат на z = 0, пол на −4,1; внутри можно ехать, стекло отдельно
    hanger(0, -1.6)
    W, L, Z0, Z1 = 0.95, 1.12, -4.12, -1.95
    bx('graphite', -W, W, -L, L, Z0 - 0.1, Z0 + 0.02, 0.05)
    bx('steel_dark', -0.5, 0.5, -0.8, 0.8, -1.75, -1.6, 0.05)
    rbox('teal', (2 * W, 2 * L, 0.3), (0, 0, Z1 + 0.13), 0.12, 2)
    for s in (-1, 1):
        sheet('teal', [[(s * W, -L, Z0), (s * W, L, Z0)], [(s * (W + 0.1), -L - 0.05, Z0 + 0.7), (s * (W + 0.1), L + 0.05, Z0 + 0.7)], [(s * (W + 0.1), -L - 0.05, Z0 + 0.82), (s * (W + 0.1), L + 0.05, Z0 + 0.82)]])
        sheet('teal', [[(-W, s * L, Z0), (W, s * L, Z0)], [(-W - 0.1, s * (L + 0.05), Z0 + 0.7), (W + 0.1, s * (L + 0.05), Z0 + 0.7)], [(-W - 0.1, s * (L + 0.05), Z0 + 0.82), (W + 0.1, s * (L + 0.05), Z0 + 0.82)]])
        for y in (-L, L):
            tube('graphite', [(s * (W + 0.08), y, Z0 + 0.8), (s * W, y * 0.98, Z1 + 0.05)], 0.05, 6, 1)
        bx('timber_pale', s * (W - 0.45), s * (W - 0.03), -L + 0.12, L - 0.12, Z0 + 0.42, Z0 + 0.5, 0.03)
        bx('graphite', s * (W - 0.42), s * (W - 0.06), -L + 0.15, L - 0.15, Z0, Z0 + 0.42)
        ribbon('gold', [(-0.95 + i * 0.19, 0.32 + (0.07 if i % 2 else -0.07)) for i in range(11)], 0.035, 0, 0.012, plane=lambda a, b, _y, s=s: (s * (W + 0.072), a, Z0 + b), out=(s, 0, 0))
        for k in range(3):  # карман для лыж
            tube('steel', [(s * (W + 0.12), -0.7 + k * 0.7, Z0 + 0.5), (s * (W + 0.26), -0.7 + k * 0.7, Z0 + 0.42), (s * (W + 0.26), -0.7 + k * 0.7, Z0 + 0.7)], 0.018, 5, 1)


def cabin_glass():
    W, L, Z0, Z1 = 0.95, 1.12, -4.12, -1.95
    for s in (-1, 1):
        sheet('pane_clear', [[(s * (W + 0.09), -L, Z0 + 0.8), (s * (W + 0.09), L, Z0 + 0.8)], [(s * W, -L, Z1 + 0.05), (s * W, L, Z1 + 0.05)]])
        sheet('pane_clear', [[(-W, s * (L + 0.04), Z0 + 0.8), (W, s * (L + 0.04), Z0 + 0.8)], [(-W, s * L, Z1 + 0.05), (W, s * L, Z1 + 0.05)]])


def chair():  # кресло на шестерых, канат на z = 0, сиденье на −3,6, лицом в -Y
    hanger(0, -1.7)
    for x in (-1.45, 1.45):
        tube('steel_dark', [(0, 0.1, -1.7), (x * 0.8, 0.25, -1.75), (x, 0.35, -2.2), (x, 0.38, -3.1), (x, 0.05, -3.62)], 0.045, 6, 3)
    bx('graphite', -1.42, 1.42, -0.35, 0.25, -3.68, -3.56, 0.05)
    rbox('graphite', (2.84, 0.1, 0.75), (0, 0.33, -3.2), 0.05, 1, (0.18, 0, 0))
    for i in range(6):
        x = -1.18 + i * 0.472
        rbox('orange' if i % 2 else 'teal', (0.42, 0.5, 0.09), (x, -0.06, -3.53), 0.04)
        rbox('orange' if i % 2 else 'teal', (0.42, 0.08, 0.6), (x, 0.25, -3.18), 0.04, 1, (0.18, 0, 0))
    tube('steel', [(-1.42, 0.3, -2.9), (-1.42, -0.5, -3.05), (1.42, -0.5, -3.05), (1.42, 0.3, -2.9)], 0.03, 6, 1)
    tube('steel', [(-1.0, -0.5, -3.05), (-1.0, -0.62, -4.0), (1.0, -0.62, -4.0), (1.0, -0.5, -3.05)], 0.025, 6, 1)


# ---------- дома. Ширина по X, глубина по Y, низ на 0; цоколь уходит в склон ----------
def windows(w, y, z0, rows, cols, step, size=(1.0, 1.3), out=-1, lit=0.45, frame='timber_dark'):
    for r in range(rows):
        for c in range(cols):
            x = (c - (cols - 1) / 2) * (w / cols)
            z = z0 + r * step
            bx(frame, x - size[0] / 2 - 0.09, x + size[0] / 2 + 0.09, y, y + out * 0.08, z - 0.09, z + size[1] + 0.09)
            bx('glow_warm' if random.random() < lit else 'glass', x - size[0] / 2, x + size[0] / 2, y + out * 0.08, y + out * 0.1, z, z + size[1], 0.005)


def gable(w, d, z, rise, over=0.7, thick=0.28, snow=0.35, under='timber_dark'):
    """двускатная крыша, конёк вдоль Y, сверху снежная шапка"""
    for s in (-1, 1):
        run = w / 2 + over
        drop = rise * over / (w / 2)
        lo, hi = (s * run, z - drop), (0, z + rise)
        for m, t0, t1, cut in ((under, 0, thick, 0.0), ('snow', thick, thick + snow, 0.12)):
            y0, y1 = -d / 2 - over + cut, d / 2 + over - cut
            a = [(lo[0] - s * cut, y0, lo[1] + t0), (hi[0], y0, hi[1] + t0), (hi[0], y0, hi[1] + t1), (lo[0] - s * cut, y0, lo[1] + t1)]
            b = [(x, y1, q) for x, _, q in a]
            bm = bmesh.new()
            va, vb = [bm.verts.new(p) for p in a], [bm.verts.new(p) for p in b]
            bm.faces.new(va)
            bm.faces.new(vb)
            for i in range(4):
                bm.faces.new((va[i], va[(i + 1) % 4], vb[(i + 1) % 4], vb[i]))
            obj_from(bm, m, False)


def prism(material, w, d, z, rise):  # фронтон под крышей
    for y in (-d / 2, d / 2):
        bm = bmesh.new()
        bm.faces.new([bm.verts.new(p) for p in ((-w / 2, y, z), (w / 2, y, z), (0, y, z + rise))])
        obj_from(bm, material, False)


def chalet_a():  # домик 9 × 8, два этажа
    w, d = 8, 9
    bx('stone', -w / 2 - 0.1, w / 2 + 0.1, -d / 2 - 0.1, d / 2 + 0.1, -5, 0.9, 0.06)
    bx('plaster', -w / 2, w / 2, -d / 2, d / 2, 0.8, 3.3)
    bx('timber', -w / 2 - 0.05, w / 2 + 0.05, -d / 2 - 0.05, d / 2 + 0.05, 3.2, 5.6)
    prism('timber', w, d + 0.1, 5.6, 3.2)
    for k in range(6):
        for y in (-d / 2 - 0.06, d / 2 + 0.06):
            bx('timber_dark', -w / 2, w / 2, y - 0.02, y + 0.02, 3.5 + k * 0.38, 3.53 + k * 0.38)
    gable(w, d, 5.5, 3.2)
    windows(w - 1, -d / 2 - 0.05, 1.4, 1, 3, 1)
    windows(w - 1, -d / 2 - 0.06, 3.75, 1, 3, 1, (0.9, 1.5))
    windows(3, -d / 2 - 0.05, 6.2, 1, 1, 1, (1.1, 1.1), lit=1)
    windows(w - 1, d / 2 + 0.05, 3.8, 1, 2, 1, out=1)
    bx('timber_dark', -w / 2 - 0.1, w / 2 + 0.1, -d / 2 - 1.3, -d / 2, 3.2, 3.36)
    for i in range(17):
        x = -w / 2 + i * w / 16
        bx('timber_pale', x - 0.05, x + 0.05, -d / 2 - 1.3, -d / 2 - 1.22, 3.36, 4.2)
    bx('timber', -w / 2 - 0.1, w / 2 + 0.1, -d / 2 - 1.36, -d / 2 - 1.18, 4.2, 4.3)
    bx('stone', 1.6, 2.5, 1.2, 2.1, 5, 9.4)
    bx('snow', 1.5, 2.6, 1.1, 2.2, 9.4, 9.65, 0.08)


def chalet_b():  # гостевой дом 16 × 11, три этажа
    w, d = 11, 16
    bx('stone', -w / 2 - 0.12, w / 2 + 0.12, -d / 2 - 0.12, d / 2 + 0.12, -6, 3.0, 0.08)
    bx('ochre', -w / 2, w / 2, -d / 2, d / 2, 3.0, 6.0)
    bx('timber', -w / 2 - 0.06, w / 2 + 0.06, -d / 2 - 0.06, d / 2 + 0.06, 6.0, 8.6)
    prism('timber', w, d + 0.12, 8.6, 4.0)
    gable(w, d, 8.5, 4.0, 1.0)
    for z, h in ((0.7, 1.6), (3.7, 1.5), (6.6, 1.5)):
        windows(w - 1, -d / 2 - 0.12, z, 1, 4, 1, (1.2, h))
        windows(w - 1, d / 2 + 0.12, z, 1, 4, 1, (1.2, h), out=1)
        n = len(PARTS)
        windows(d - 1, 0, z, 1, 6, 1, (1.1, h))
        for o in PARTS[n:]:
            move(o, (-w / 2 - 0.12, 0, 0), (0, 0, -pi / 2))
        n = len(PARTS)
        windows(d - 1, 0, z, 1, 6, 1, (1.1, h))
        for o in PARTS[n:]:
            move(o, (w / 2 + 0.12, 0, 0), (0, 0, pi / 2))
    for z in (3.1, 6.05):
        bx('timber_dark', -w / 2, w / 2, -d / 2 - 1.5, -d / 2, z, z + 0.18)
        bx('timber', -w / 2, w / 2, -d / 2 - 1.52, -d / 2 - 1.42, z + 1.0, z + 1.12)
        for i in range(23):
            x = -w / 2 + 0.05 + i * (w - 0.1) / 22
            bx('timber_pale', x - 0.05, x + 0.05, -d / 2 - 1.5, -d / 2 - 1.44, z + 0.18, z + 1.0)
    windows(4, -d / 2 - 0.12, 9.4, 1, 2, 1, (1.1, 1.4), lit=1)
    for y in (-3, 4):
        bx('stone', 1.9, 3.0, y, y + 1.1, 9, 13.6)
        bx('snow', 1.8, 3.1, y - 0.1, y + 1.2, 13.6, 13.9, 0.08)


def hotel():  # большая гостиница 44 × 15: дерево, камень, мансарда
    w, d = 44, 15
    bx('stone', -w / 2, w / 2, -d / 2, d / 2, -6, 3.6, 0.1)
    bx('plaster', -w / 2 + 0.1, w / 2 - 0.1, -d / 2 + 0.1, d / 2 - 0.1, 3.6, 13)
    for s in (-1, 1):
        y = s * d / 2
        for r in range(3):
            z = 4.4 + r * 3
            windows(w - 1, y - s * 0.1, z, 1, 13, 1, (1.5, 1.7), out=s, lit=0.5)
            bx('timber_dark', -w / 2 + 0.6, w / 2 - 0.6, y - s * 0.1, y + s * 1.2, z - 0.55, z - 0.4)
            bx('timber', -w / 2 + 0.6, w / 2 - 0.6, y + s * 1.1, y + s * 1.2, z + 0.3, z + 0.45)
            for i in range(14):
                x = -w / 2 + 0.6 + i * (w - 1.2) / 13
                bx('timber', x - 0.12, x + 0.12, y, y + s * 1.2, z - 0.55, z + 2.4)
        windows(w - 2, y, 0.6, 1, 9, 1, (2.6, 2.3), out=s, lit=0.8)
    for s in (-1, 1):
        n = len(PARTS)
        windows(d - 1, 0, 4.4, 3, 3, 3, (1.4, 1.6))
        for o in PARTS[n:]:
            move(o, (s * (w / 2 - 0.1), 0, 0), (0, 0, s * pi / 2))
    # крыша: конёк вдоль дома
    n = len(PARTS)
    gable(d, w, 13, 5.2, 1.6, 0.35, 0.45)
    prism('timber', d, w - 0.2, 13, 5.2)
    for o in PARTS[n:]:
        move(o, (0, 0, 0), (0, 0, pi / 2))
    for i in range(5):  # слуховые окна
        x = -16 + i * 8
        bx('timber', x - 1.3, x + 1.3, -d / 2 - 0.2, -2, 13.4, 16.0)
        bx('glow_warm' if i % 2 else 'glass', x - 0.9, x + 0.9, -d / 2 - 0.26, -d / 2 - 0.18, 13.9, 15.5)
        bx('snow', x - 1.6, x + 1.6, -d / 2 - 0.6, -2, 16.0, 16.4, 0.1)
    bx('timber', -5, 5, -d / 2 - 5, -d / 2, 3.5, 3.9, 0.05)
    bx('snow', -5.2, 5.2, -d / 2 - 5.2, -d / 2, 3.9, 4.25, 0.1)
    for x in (-4.6, 4.6):
        bx('timber', x - 0.25, x + 0.25, -d / 2 - 4.8, -d / 2 - 4.3, -1, 3.5)


def shed():
    w, d = 4, 6
    bx('stone', -w / 2 - 0.05, w / 2 + 0.05, -d / 2 - 0.05, d / 2 + 0.05, -4, 0.3)
    bx('timber', -w / 2, w / 2, -d / 2, d / 2, 0.3, 2.9)
    prism('timber', w, d, 2.9, 1.4)
    gable(w, d, 2.85, 1.4, 0.45, 0.16, 0.28)
    bx('timber_dark', -0.5, 0.5, -d / 2 - 0.06, -d / 2, 0.3, 2.3)
    windows(1.4, d / 2, 1.2, 1, 1, 1, (0.9, 0.9), out=1)


def lodge():  # прокат и кафе на нижней площади: 22 × 12
    w, d = 22, 11
    bx('stone', -w / 2, w / 2, -d / 2, d / 2, -4, 0.6, 0.06)
    bx('timber', -w / 2 + 0.1, w / 2 - 0.1, -d / 2 + 0.1, d / 2, 0.5, 4.3)
    bx('glass_warm', -w / 2 + 0.6, w / 2 - 0.6, -d / 2 + 0.02, -d / 2 + 0.12, 0.7, 3.4)
    for i in range(11):
        x = -w / 2 + 0.6 + i * (w - 1.2) / 10
        bx('timber_dark', x - 0.1, x + 0.1, -d / 2 - 0.04, -d / 2 + 0.14, 0.5, 4.2)
    n = len(PARTS)
    gable(d, w, 4.3, 3.4, 1.8, 0.3, 0.4)
    prism('timber_pale', d, w - 0.2, 4.3, 3.4)
    for o in PARTS[n:]:
        move(o, (0, 0, 0), (0, 0, pi / 2))
    for x, t in ((-5.5, 'ПРОКАТ'), (5.5, 'КАФЕ')):
        bx('teal' if x < 0 else 'red', x - 3, x + 3, -d / 2 - 1.95, -d / 2 - 1.85, 3.3, 4.5, 0.03)
        words(t, 0.85, (x, -d / 2 - 1.98, 3.88), 'glow_white')
    for x in (-10, -3.5, 0, 3.5, 10):
        bx('timber', x - 0.14, x + 0.14, -d / 2 - 1.8, -d / 2 - 1.5, 0, 3.7)
    for i in range(12):  # стойка с лыжами
        x = -9.4 + i * 0.36
        rbox(('red', 'blue', 'yellow', 'teal')[i % 4], (0.09, 0.03, 1.75), (x, -d / 2 - 1.0, 0.95), 0.012, 1, (-0.14, 0, 0))
    bx('timber_dark', -9.7, -5, -d / 2 - 1.2, -d / 2 - 1.1, 1.0, 1.1)
    for x in (2.4, 5.4, 8.4):  # столики
        lathe('timber_pale', [(0.62, 0), (0.62, 0.05)], (x, -d / 2 - 3.6, 0.76), 16)
        lathe('steel_dark', [(0.3, 0), (0.04, 0.05), (0.04, 0.76)], (x, -d / 2 - 3.6, 0), 10)
        for s in (-1, 1):
            bx('timber', x + s * 0.95 - 0.22, x + s * 0.95 + 0.22, -d / 2 - 3.85, -d / 2 - 3.35, 0.42, 0.48)
            bx('timber_dark', x + s * 0.95 - 0.18, x + s * 0.95 + 0.18, -d / 2 - 3.8, -d / 2 - 3.4, 0, 0.42)


# ---------- трасса ----------
def arch(text, material):
    for s in (-1, 1):
        tube(material, [(s * 5.2, 0, -0.5), (s * 5.2, 0, 3.0), (s * 4.0, 0, 4.4), (0, 0, 4.8)], 0.42, 12, 5)
        bx('steel_dark', s * 5.2 - 0.7, s * 5.2 + 0.7, -0.6, 0.6, -0.6, 0.05)
    bx('white', -3.4, 3.4, -0.52, 0.52, 3.55, 4.7, 0.12)
    words(text, 0.8, (0, -0.54, 4.1), 'red' if material == 'orange' else 'blue')
    words(text, 0.8, (0, 0.54, 4.1), 'red' if material == 'orange' else 'blue', (pi / 2, 0, pi))


def arch_start():
    arch('СТАРТ', 'teal')


def arch_finish():
    arch('ФИНИШ', 'orange')


def gate_pole():  # одна вешка слалома с полотнищем; цвет красит игра
    tube('tint_suit', [(0, 0, -0.3), (0, 0, 1.75)], 0.028, 6, 1)
    bx('tint_suit', 0.03, 0.75, -0.008, 0.008, 1.0, 1.55, 0.002)
    ball('tint_suit', 0.045, (0, 0, 1.77), sub=1)


def net():  # оранжевая сетка, 6 м
    for x in (-3, 0, 3):
        tube('red', [(x, 0, -0.4), (x, 0, 1.45)], 0.03, 6, 1)
    for i in range(6):
        bx('orange', -3, 3, -0.006, 0.006, 0.2 + i * 0.22, 0.235 + i * 0.22, 0.001)
    for i in range(25):
        x = -3 + i * 0.25
        bx('orange', x - 0.012, x + 0.012, -0.006, 0.006, 0.2, 1.33, 0.001)


def kicker():  # трамплин 9 × 6 × 1,7: та же парабола, что в plan.js; разгон с +Y на -Y
    rows = [[(x, -9 * t / 12, 1.7 * (t / 12) ** 2 + 0.03) for x in (-3, 3)] for t in range(13)]
    sheet('snow', rows, True)
    for x in (-3, 3):
        sheet('ice', [[(x, r[0][1], r[0][2]) for r in rows], [(x * 1.12, r[0][1], -1.5) for r in rows]])
    sheet('ice', [[(-3, -9, 1.73), (3, -9, 1.73)], [(-3.3, -9.2, -3), (3.3, -9.2, -3)]])
    for x in (-3, 3):
        bx('blue', x - 0.09, x + 0.09, -9.02, -8.6, 1.56, 1.76)
    bx('blue', -3, 3, -9.03, -8.93, 1.6, 1.74)


def lamp():  # мачта над трассой, 9 м
    lathe('steel', [(0.14, -0.5), (0.09, 9)], seg=8)
    bx('steel_dark', -0.9, 0.9, -0.1, 0.1, 8.7, 8.85)
    for x in (-0.6, 0.6):
        rbox('graphite', (0.7, 0.4, 0.3), (x, -0.25, 8.95), 0.05, 1, (0.5, 0, 0))
        rbox('glow_white', (0.6, 0.05, 0.24), (x, -0.45, 8.86), 0.01, 1, (0.5, 0, 0))


def snowgun():
    lathe('yellow', [(0.55, 0), (0.6, 0.15), (0.5, 0.9), (0.42, 1.0)], (0, 0.5, 1.9), 18, rot=(pi / 2 - 0.35, 0, 0))
    lathe('graphite', [(0.4, 0), (0.4, 0.1)], (0, -0.42, 2.24), 18, rot=(pi / 2 - 0.35, 0, 0))
    bx('steel_dark', -0.1, 0.1, -0.1, 0.1, 0.4, 1.7)
    for a in (0, 2.1, 4.2):
        tube('steel_dark', [(0, 0, 0.7), (math.cos(a) * 1.1, math.sin(a) * 1.1, 0)], 0.05, 6, 1)


def signpost():
    for x in (-1.5, 1.5):
        bx('timber', x - 0.09, x + 0.09, -0.09, 0.09, -0.6, 2.7)
    bx('timber_dark', -1.75, 1.75, -0.12, 0.12, 1.1, 2.5, 0.04)
    bx('snow', -1.85, 1.85, -0.2, 0.2, 2.68, 2.85, 0.06)


def viewpoint():  # перевал: деревянный помост, перила, флагшток с орнаментом
    bx('timber', -5, 5, -3, 3, 0.0, 0.18)
    bx('stone', -4.6, 4.6, -2.6, 2.6, -4, 0.0)
    for i in range(20):
        bx('timber_dark', -5, 5, -3 + i * 0.3, -2.985 + i * 0.3, 0.18, 0.186, 0.001)
    for x in range(-5, 6, 2):
        bx('timber_dark', x - 0.07, x + 0.07, -3, -2.86, 0.18, 1.25)
    for z in (0.7, 1.2):
        bx('timber', -5, 5, -2.99, -2.89, z, z + 0.08)
    bx('teal', -3.4, 3.4, 2.2, 2.4, 1.4, 3.5, 0.05)
    words('ТАЛҒАР АСУЫ', 0.72, (0, 2.18, 2.75), 'glow_white')
    words('перевал', 0.42, (0, 2.18, 1.95), 'gold')
    for x in (-3.1, 3.1):
        bx('timber', x - 0.12, x + 0.12, 2.35, 2.6, 0, 3.7)


# ---------- снаряжение: перёд в -Y, подошва на 0 ----------
def ski():
    path = [(-0.98, 0.1), (-0.9, 0.035), (-0.72, 0.012), (0, 0.016), (0.62, 0.01), (0.74, 0.022)]
    rows = []
    for y, z in path:
        half = 0.048 if y > -0.75 else 0.05 if y > -0.92 else 0.018
        half -= 0.012 if abs(y) < 0.3 else 0
        rows.append([(-half, y, z), (half, y, z), (half, y, z + 0.014), (-half, y, z + 0.014), (-half, y, z)])
    sheet('tint_suit', rows)
    bx('black', -0.035, 0.035, -0.22, 0.2, 0.026, 0.05)
    bx('white', -0.045, 0.045, -0.27, -0.16, 0.035, 0.085, 0.015)
    bx('white', -0.045, 0.045, 0.15, 0.25, 0.035, 0.09, 0.015)


def board():
    rows = []
    for i in range(17):
        t = i / 16 * 2 - 1
        half = 0.148 * math.sqrt(max(0.02, 1 - abs(t) ** 7)) - 0.018 * (1 - t * t)
        z = 0.012 + max(0, abs(t) - 0.82) * 0.5
        rows.append([(-half, t * 0.78, z), (half, t * 0.78, z), (half, t * 0.78, z + 0.013), (-half, t * 0.78, z + 0.013), (-half, t * 0.78, z)])
    sheet('tint_suit', rows)
    for y in (-0.27, 0.27):
        bx('black', -0.13, 0.13, y - 0.07, y + 0.07, 0.025, 0.05, 0.01)
        tube('graphite', [(-0.12, y, 0.05), (-0.08, y, 0.12), (0.06, y, 0.13), (0.11, y, 0.05)], 0.018, 6, 2)


def ski_pole():  # ручка в 0, остриё вниз
    tube('steel', [(0, 0, 0.05), (0, 0, -1.12)], 0.009, 5, 1)
    lathe('black', [(0.016, -0.08), (0.02, 0.0), (0.017, 0.06)], seg=8)
    lathe('tint_suit', [(0.045, -1.04), (0.012, -1.02)], seg=8)


# люди вдали: лыжник и конькобежец, куртку красит игра
def figure(ski_on):
    for s in (-1, 1):
        tube('pants', [(s * 0.1, 0.06, 0.92), (s * 0.13, -0.14, 0.52), (s * 0.14, 0.05, 0.1)] if ski_on else [(s * 0.1, 0.1, 0.92), (s * 0.13, -0.12, 0.52), (s * 0.14, 0.02 + s * 0.12, 0.1)], (0.1, 0.07), 6, 3)
        bx('graphite', s * 0.14 - 0.06, s * 0.14 + 0.06, -0.12, 0.17, 0.02, 0.2, 0.03)
        tube('tint_suit', [(s * 0.2, -0.02, 1.4), (s * 0.34, -0.06, 1.15), (s * 0.3, -0.34, 1.08)], (0.075, 0.05), 6, 3)
        ball('black', 0.06, (s * 0.3, -0.37, 1.07), sub=1)
        if ski_on:
            bx('red' if s > 0 else 'red', s * 0.14 - 0.045, s * 0.14 + 0.045, -1.0, 0.75, 0, 0.022, 0.005)
            tube('steel', [(s * 0.3, -0.38, 1.12), (s * 0.42, 0.75, 0.5)], 0.012, 4, 1)
        else:
            bx('steel', s * 0.14 - 0.008, s * 0.14 + 0.008, -0.18, 0.22, 0.0, 0.05, 0.002)
    lathe('tint_suit', [(0.17, 0.86), (0.2, 1.05), (0.22, 1.32), (0.1, 1.5)], (0, 0.06, 0), 10, rot=(0.12, 0, 0))
    ball('skin', 0.11, (0, -0.16, 1.62), sub=1)
    ball('tint_suit' if not ski_on else 'white', 0.125, (0, -0.13, 1.67), (1, 1.05, 0.85), sub=1)
    if ski_on:
        bx('black', -0.09, 0.09, -0.27, -0.2, 1.6, 1.68, 0.02)


def skier():
    figure(True)


def skater():
    figure(False)


SOFT = {'rays': 24, 'reach': 1.6, 'strength': 0.6}
ALL = {
    'medeu': (medeu, {'reach': 3.2, 'rays': 20}), 'mast': (mast, {}), 'station': (station, {'reach': 3}), 'pylon_shaft': (pylon_shaft, None), 'pylon_head': (pylon_head, {}), 'cabin': (cabin, {}), 'cabin_glass': (cabin_glass, None), 'chair': (chair, {}),
    'chalet_a': (chalet_a, {}), 'chalet_b': (chalet_b, {'reach': 2.2}), 'hotel': (hotel, {'reach': 2.4}), 'shed': (shed, {}), 'lodge': (lodge, {'reach': 2.4}),
    'arch_start': (arch_start, {}), 'arch_finish': (arch_finish, {}), 'gate_pole': (gate_pole, None), 'net': (net, None), 'lamp': (lamp, {}), 'kicker': (kicker, {}), 'snowgun': (snowgun, {}), 'signpost': (signpost, {}), 'viewpoint': (viewpoint, {}),
    'ski': (ski, None), 'board': (board, None), 'ski_pole': (ski_pole, None), 'skier': (skier, {'reach': 0.5}), 'skater': (skater, {'reach': 0.5}),
}
wanted = sys.argv[3:] or list(ALL)
for name in wanted:
    fn, soft = ALL[name]
    fn()
    finish(name, **({} if soft is None else {**SOFT, **soft}))
bpy.ops.export_scene.gltf(filepath=str(OUT), export_format='GLB', export_yup=True, export_apply=True, export_texcoords=False, export_vertex_color='ACTIVE', export_active_vertex_color_when_no_material=True)
print('готово', OUT.stat().st_size)
if len(sys.argv) > 2 and sys.argv[2] != '-':
    from preview import show
    show([o for o in bpy.context.scene.objects if o.type == 'MESH'], Path(sys.argv[2]), turn=148 if wanted == ['medeu'] else -32, up=24)
