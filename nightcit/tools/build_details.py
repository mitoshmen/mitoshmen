"""Город вблизи: автобус, остановки, кондиционеры, части мостов и тоннелей. Запуск: python tools/build_details.py [выход.glb] [папка для пробных картинок]
Лицо вещи смотрит в −Y (в игре +Z). Имена материалов читает public/js/drive/stock.js: glow_* светится ночью, lit_* всегда,
tint_* перекрашивается, glass_* отражает небо, cabin_* ещё и светится изнутри, pane_* прозрачное."""
import math
import random
import sys
from pathlib import Path

import bpy
import bmesh
from mathutils import Vector

import kit3d
from kit3d import ball, finish, horns, lathe, mat, move, obj_from, rbox, ribbon, tube

OUT = Path(sys.argv[1]) if len(sys.argv) > 1 else Path(__file__).resolve().parent.parent / 'public' / 'models' / 'details.glb'
random.seed(4)
for name, color, *more in (
    ('steel', (138, 144, 152), 0.45, 0.5), ('chrome', (196, 202, 210), 0.3, 0.6), ('dark', (32, 34, 40), 0.6), ('black', (12, 13, 16), 0.7), ('rubber', (22, 22, 25), 0.95), ('white', (232, 234, 234), 0.6),
    ('ivory', (214, 210, 196), 0.7), ('grille', (92, 97, 104), 0.6), ('rust', (124, 78, 50), 0.9), ('hose', (206, 204, 196), 0.8), ('snow', (238, 243, 250), 0.95), ('ice', (206, 226, 240), 0.2),
    ('concrete', (158, 156, 150), 0.95), ('concrete_dark', (112, 111, 108), 0.95), ('wood', (150, 98, 56), 0.7), ('red', (200, 28, 32), 0.6), ('blue', (18, 88, 168), 0.6), ('gold', (222, 170, 62), 0.5), ('turquoise', (22, 150, 160), 0.5),
    ('seat', (44, 74, 104), 0.8), ('rider', (13, 16, 22), 0.9), ('rim', (214, 218, 224), 0.4), ('orange', (226, 116, 34), 0.6), ('sand', (222, 200, 158), 0.8), ('green', (34, 128, 78), 0.7), ('tint_body', (255, 255, 255), 0.35), ('glass_front', (24, 32, 42), 0.1), ('cabin_side', (26, 34, 44), 0.1), ('pane_side', (196, 220, 234), 0.1),
    ('pane_frost', (236, 244, 250), 0.6), ('glow_warm', (255, 214, 150), 0.6), ('glow_cold', (222, 236, 255), 0.6), ('glow_ad', (90, 170, 220), 0.6), ('glow_red', (255, 40, 36), 0.6), ('glow_amber', (255, 160, 30), 0.6), ('lit_lamp', (255, 236, 200), 0.6),
    ('lit_tile', (206, 208, 200), 0.6), ('lit_wall', (150, 145, 136), 0.9), ('lit_roof', (112, 109, 106), 0.9), ('lit_gold', (232, 178, 70), 0.6), ('lit_teal', (22, 128, 140), 0.6), ('lit_green', (30, 190, 100), 0.6), ('lit_white', (250, 250, 246), 0.6), ('lit_red', (214, 34, 34), 0.6), ('lit_dark', (70, 74, 84), 0.6)):
    mat(name, color, *more)
half = math.pi / 2


def crate(material, x0, x1, y0, y1, z0, z1, skip=''):
    """коробка без фасок; skip — невидимые грани: b низ, t верх, w назад, f вперёд, l и r бока"""
    v = [(x, y, z) for z in (z0, z1) for y in (y0, y1) for x in (x0, x1)]
    bm = bmesh.new()
    p = [bm.verts.new(c) for c in v]
    for k, f in {'b': (0, 2, 3, 1), 't': (4, 5, 7, 6), 'f': (0, 1, 5, 4), 'w': (2, 6, 7, 3), 'l': (0, 4, 6, 2), 'r': (1, 3, 7, 5)}.items():
        if k not in skip:
            bm.faces.new([p[i] for i in f])
    return raw(bm, material)


def raw(bm, material):
    """без пересчёта сторон: открытые коробки иначе выворачиваются"""
    me = bpy.data.meshes.new('m')
    bm.to_mesh(me)
    bm.free()
    me.materials.append(kit3d.MATS[material])
    o = bpy.data.objects.new('o', me)
    bpy.context.collection.objects.link(o)
    kit3d.PARTS.append(o)
    return o


def quad(material, *points, out=None):
    """лист; out — в какую сторону он обязан смотреть"""
    bm = bmesh.new()
    f = bm.faces.new([bm.verts.new(p) for p in points])
    f.normal_update()
    if out and f.normal.dot(Vector(out)) < 0:
        f.normal_flip()
    return raw(bm, material)


def disc(material, r, loc, seg=12, face='y', hole=0.0, side=-1):
    """круг или кольцо лицом к −Y (или к side по X)"""
    bm = bmesh.new()
    at = lambda a, k: (loc[0] + math.cos(a) * k, loc[1], loc[2] + math.sin(a) * k) if face == 'y' else (loc[0], loc[1] - side * math.cos(a) * k, loc[2] + math.sin(a) * k)
    ring = [bm.verts.new(at(i / seg * math.tau, r)) for i in range(seg)]
    if hole:
        inner = [bm.verts.new(at(i / seg * math.tau, hole)) for i in range(seg)]
        for i in range(seg):
            k = (i + 1) % seg
            bm.faces.new((ring[i], ring[k], inner[k], inner[i]))
    else:
        bm.faces.new(ring)
    return raw(bm, material)


def text(words, material, x, y, z, size):
    curve = bpy.data.curves.new('t', 'FONT')
    curve.body, curve.size, curve.align_x, curve.align_y, curve.resolution_u = words, size, 'CENTER', 'CENTER', 2
    o = bpy.data.objects.new('t', curve)
    bpy.context.collection.objects.link(o)
    me = bpy.data.meshes.new_from_object(o)
    bpy.data.objects.remove(o)
    o = bpy.data.objects.new('t', me)
    bpy.context.collection.objects.link(o)
    me.materials.clear()
    me.materials.append(kit3d.MATS[material])
    kit3d.PARTS.append(o)
    return move(o, (x, y, z), (half, 0, 0))


def frieze(material, x0, x1, z, size, y, width=0.02, turns=7):
    """ряд бараньих рогов вдоль стены"""
    n = max(1, round((x1 - x0) / (size * 1.02)))
    step = (x1 - x0) / n
    for i in range(n):
        for line in horns(size, turns):
            ribbon(material, [(x0 + (i + 0.5) * step + a, z + b) for a, b in line], width, y)


# ======================== кондиционеры ========================
def split_unit(shell, grate, old):
    """наружный блок: корпус, решётка с вентилятором, кронштейны, шланги в стену, снег и сосульки"""
    w, d = 0.42, 0.30
    crate(shell, -w, w, -0.1 - d, -0.1, -0.28, 0.28)
    crate('black', -w + 0.03, w - 0.27, -0.104 - d, -0.1 - d, -0.24, 0.24, 'wblrt')
    crate(shell, w - 0.25, w - 0.03, -0.118 - d, -0.1 - d, -0.25, 0.25, 'w')  # правая крышка с ручкой
    crate('dark', w - 0.2, w - 0.09, -0.121 - d, -0.118 - d, 0.02, 0.06, 'wblrt')
    cx, y = -0.125, -0.11 - d
    for k in range(3):  # лопасти за решёткой
        a = k / 3 * math.tau
        quad('grille', *[(cx + math.cos(a + t) * r, y + 0.003, math.sin(a + t) * r) for r, t in ((0.05, 0), (0.2, 0.05), (0.2, 0.8), (0.05, 0.6))])
    for r in (0.09, 0.15, 0.215):
        disc(grate, r, (cx, y - 0.012, 0), 14, hole=r - 0.012)
    for k in range(8):
        a = k / 8 * math.pi
        c, s = math.cos(a), math.sin(a)
        quad(grate, *[(cx + c * r - s * t, y - 0.014, s * r + c * t) for r, t in ((-0.215, -0.005), (0.215, -0.005), (0.215, 0.005), (-0.215, 0.005))])
    disc(shell, 0.045, (cx, y - 0.02, 0), 8)
    for i in range(4):  # щели сбоку
        crate('dark', -w - 0.003, -w, -0.36, -0.16, -0.18 + i * 0.1, -0.15 + i * 0.1, 'rwftb')
    for x in (-0.3, 0.3):
        crate('rust' if old else 'steel', x - 0.02, x + 0.02, -0.46, 0, -0.32, -0.28)
        crate('rust' if old else 'steel', x - 0.02, x + 0.02, -0.03, 0, -0.62, -0.32, 'w')
        tube('rust' if old else 'steel', [(x, -0.4, -0.31), (x, -0.02, -0.6)], 0.014, 4, 1)
    tube('hose', [(w, -0.2, -0.12), (w + 0.12, -0.17, -0.2), (w + 0.13, -0.07, -0.1), (w + 0.13, 0.02, 0.04)], 0.028, 5, 3)
    tube('dark', [(w - 0.1, -0.12, -0.28), (w - 0.06, -0.04, -0.5), (w - 0.06, -0.03, -1.15)], 0.012, 4, 2)
    bm = bmesh.new()  # шапка снега
    rows = [[bm.verts.new((x * (w + 0.01), -0.1 - d * 0.5 + v * (d / 2 + 0.01), 0.28 + (0 if abs(v) == 1 or abs(x) == 1 else 0.075 + 0.03 * math.sin(x * 5 + v)))) for x in (-1, -0.8, -0.1, 0.6, 1)] for v in (-1, -0.7, 0.5, 1)]
    for a, b in zip(rows, rows[1:]):
        for i in range(4):
            bm.faces.new((a[i], a[i + 1], b[i + 1], b[i]))
    obj_from(bm, 'snow')
    for x, long in ((-0.36, 0.2), (-0.22, 0.11), (0.05, 0.26), (0.31, 0.15)):
        lathe('ice', [(0.001, -long), (0.018, 0)], (x, -0.08 - d, -0.28), 4, caps=False)


rusty = lambda co, n: (1, 1, 1) if co.z > -0.1 else (0.93, 0.89, 0.83)
split_unit('white', 'chrome', False)
finish('aircon', rays=24, reach=0.7, strength=0.8, tint=rusty)
split_unit('ivory', 'grille', True)
crate('rust', -0.42, 0.42, -0.403, -0.4, -0.28, -0.25, 'wblrt')
finish('aircon_old', rays=24, reach=0.7, strength=0.8, tint=lambda co, n: tuple(c * 0.92 for c in rusty(co, n)))
# тот же блок издалека
crate('white', -0.42, 0.42, -0.4, 0, -0.28, 0.28, 'w')
disc('grille', 0.21, (-0.125, -0.405, 0), 8)
crate('snow', -0.42, 0.42, -0.4, 0, 0.28, 0.35, 'wb')
finish('aircon_far', rays=8, reach=0.3)

# ======================== остановки ========================
PEOPLE_SIGN = 2.44  # на этой высоте игра пишет название


def seat(x0, x1, y=0.32):
    for i in range(4):
        rbox('wood', (x1 - x0, 0.085, 0.035), ((x0 + x1) / 2, y - 0.15 + i * 0.1, 0.47), 0.01)
    for i in range(2):
        rbox('wood', (x1 - x0, 0.03, 0.09), ((x0 + x1) / 2, y + 0.24 + i * 0.02, 0.68 + i * 0.13), 0.01)
    for x in (x0 + 0.2, x1 - 0.2):
        tube('dark', [(x, y - 0.16, 0), (x, y - 0.16, 0.44), (x, y + 0.2, 0.44), (x, y + 0.28, 0.9)], 0.022, 5, 1)


def icicles(x0, x1, y, z, n):
    for i in range(n):
        x = random.uniform(x0, x1)
        lathe('ice', [(0.001, -random.uniform(0.08, 0.3)), (0.02, 0)], (x, y, z), 4, caps=False)


def drift(x0, x1, y0, y1, z, h, nx=9, ny=4):
    """снежная шапка с мягким краем"""
    bm = bmesh.new()
    rows = []
    for k in range(ny + 1):
        v = k / ny * 2 - 1
        rows.append([bm.verts.new((x0 + (x1 - x0) * i / nx, y0 + (y1 - y0) * k / ny, z + h * (1 - abs(v) ** 4) * (1 - abs(i / nx * 2 - 1) ** 6) * (0.8 + 0.25 * math.sin(i * 1.7 + k * 2.1)))) for i in range(nx + 1)])
    for a, b in zip(rows, rows[1:]):
        for i in range(nx):
            bm.faces.new((a[i], a[i + 1], b[i + 1], b[i]))
    return obj_from(bm, 'snow')


def framed(x0, x1, y, z0, z1, along='x', frost=0.35):
    """стекло с инеем снизу и тонкой рамой"""
    at = (lambda a, z, o=0: (a, y + o, z)) if along == 'x' else (lambda a, z, o=0: (y + o, a, z))
    for m, a, b in (('pane_side', z0 + frost, z1), ('pane_frost', z0, z0 + frost)):
        for o, order in ((0, 1), (0.01, -1)):
            quad(m, *[at(p, q, o) for p, q in ((x0, a), (x1, a), (x1, b), (x0, b))][::order * (1 if along == 'x' else -1)])
    for a, b, c, d in ((x0, x1, z0 - 0.04, z0), (x0, x1, z1, z1 + 0.04), (x0 - 0.02, x0 + 0.02, z0, z1), (x1 - 0.02, x1 + 0.02, z0, z1)):
        crate('dark', *((a, b, y - 0.02, y + 0.03) if along == 'x' else (y - 0.02, y + 0.03, a, b)), c, d)


def board(x, y):
    """стенд с маршрутами и схемой"""
    rbox('dark', (0.62, 0.06, 1.25), (x, y, 1.5), 0.015)
    crate('glow_cold', x - 0.27, x + 0.27, y - 0.036, y - 0.03, 1.02, 1.96, 'wblrt')
    crate('blue', x - 0.27, x + 0.27, y - 0.04, y - 0.034, 1.98, 2.08, 'wblrt')
    for i in range(6):
        crate(('red', 'green', 'blue', 'orange')[i % 4], x - 0.23, x - 0.13, y - 0.04, y - 0.037, 1.86 - i * 0.13, 1.92 - i * 0.13, 'wblrt')
        crate('grille', x - 0.09, x + 0.12 + 0.03 * (i % 3), y - 0.04, y - 0.037, 1.875 - i * 0.13, 1.9 - i * 0.13, 'wblrt')


# 1. стеклянная: рама, закалённое стекло, козырёк с подсветкой, реклама сбоку
for x in (-1.95, 1.95):
    for y in (-0.42, 0.66):
        rbox('dark', (0.08, 0.08, 2.42), (x, y, 1.21), 0.012)
    rbox('dark', (0.06, 1.6, 0.1), (x, -0.02, 2.4), 0.01)
rbox('dark', (4.4, 1.74, 0.09), (0, 0, 2.47), 0.03, 2)
rbox('chrome', (4.44, 0.05, 0.3), (0, -0.862, 2.44), 0.015)
crate('blue', -1.85, 1.85, -0.889, -0.88, 2.31, 2.57, 'w')
crate('glow_warm', -1.8, 1.8, -0.35, -0.25, 2.4, 2.425, 't')
drift(-2.15, 2.15, -0.82, 0.84, 2.51, 0.2)
icicles(-2.1, 2.1, -0.85, 2.3, 13)
for x0, x1 in ((-1.88, -0.66), (-0.62, 0.62), (0.66, 1.88)):
    framed(x0, x1, 0.66, 0.22, 2.2)
framed(-0.36, 0.6, -1.95, 0.22, 2.2, 'y')
frieze('pane_frost', -1.8, 1.8, 1.2, 0.42, 0.652, 0.026)
seat(-1.5, 0.55)
board(1.25, 0.56)
rbox('dark', (0.16, 1.24, 1.9), (2.0, 0.1, 1.2), 0.03, 2)  # световая реклама
for s in (-1, 1):
    crate('glow_ad', *sorted((2.0 + s * 0.082, 2.0 + s * 0.088)), -0.44, 0.64, 0.36, 2.04, 'tbfw')
    for r, m in ((0.3, 'gold'), (0.2, 'glow_warm')):
        disc(m, r, (2.0 + s * 0.092, 0.1, 1.4), 16, 'x', side=s)
crate('concrete', -2.2, 2.2, -0.75, 0.85, -0.02, 0.05, 'b')
finish('bus_stop', rays=32, reach=1.2, floor=0.0, strength=0.7)

# 2. тёплая остановка: закрытый павильон с раздвижной дверью и светом внутри
crate('concrete', -2.2, 2.2, -0.8, 0.85, -0.02, 0.07, 'b')
for x in (-2.05, -0.62, 0.62, 2.05):
    rbox('dark', (0.09, 0.09, 2.36), (x, -0.62, 1.22), 0.012)
rbox('white', (4.2, 0.09, 2.36), (0, 0.76, 1.22), 0.02)
for x0, x1 in ((-2.0, -0.67), (0.67, 2.0)):
    framed(x0, x1, -0.62, 0.72, 2.2, frost=0.12)
    crate('tint_body', x0 - 0.03, x1 + 0.03, -0.66, -0.58, 0.07, 0.68)
    frieze('gold', x0 + 0.06, x1 - 0.06, 0.14, 0.46, -0.662, 0.03)
framed(-0.56, 0.0, -0.66, 0.12, 2.2, frost=0.5)
framed(0.02, 0.58, -0.6, 0.12, 2.2, frost=0.5)
for x in (-0.06, 0.08):
    tube('chrome', [(x, -0.72, 0.85), (x, -0.72, 1.35)], 0.016, 5, 1)
for x in (-2.05, 2.05):
    framed(-0.55, 0.7, x, 0.72, 2.2, 'y', 0.12)
    crate('tint_body', x - 0.04, x + 0.04, -0.58, 0.74, 0.07, 0.68)
rbox('dark', (4.5, 1.86, 0.12), (0, 0.02, 2.46), 0.04, 2)
crate('blue', -1.85, 1.85, -0.889, -0.86, 2.31, 2.57, 'w')
crate('glow_warm', -1.7, 1.7, 0.0, 0.3, 2.36, 2.395, 't')
drift(-2.2, 2.2, -0.86, 0.9, 2.52, 0.24)
icicles(-2.2, 2.2, -0.9, 2.4, 11)
seat(-1.8, -0.2, 0.4)
crate('glow_cold', 0.7, 1.75, 0.69, 0.71, 1.0, 1.95, 'w')  # экран с прибытием
for i in range(4):
    crate('dark', 0.78, 1.66, 0.683, 0.69, 1.76 - i * 0.2, 1.86 - i * 0.2, 'w')
rbox('white', (0.8, 0.34, 0.3), (1.2, 0.35, 2.76), 0.03)
finish('stop_warm', rays=32, reach=1.2, floor=0.0, strength=0.65)

# 3. старая остановка: бетонная раковина с мозаикой, каких много осталось по стране
bm = bmesh.new()
line = [(0.86, 0.0), (0.9, 0.9), (0.84, 1.7), (0.62, 2.25), (0.15, 2.56), (-0.5, 2.68), (-0.92, 2.62)]
rows = [[bm.verts.new((x, y, z)) for x in (-2.2, -1.1, 0, 1.1, 2.2)] for y, z in line]
back = [[bm.verts.new((x, y + 0.16, z + (0.14 if i > 2 else 0))) for x in (-2.2, -1.1, 0, 1.1, 2.2)] for i, (y, z) in enumerate(line)]
for a, b in zip(rows, rows[1:]):
    for i in range(4):
        bm.faces.new((a[i], a[i + 1], b[i + 1], b[i]))
for a, b in zip(back, back[1:]):
    for i in range(4):
        bm.faces.new((a[i + 1], a[i], b[i], b[i + 1]))
for side in (0, 4):
    for k in range(len(line) - 1):
        q = (rows[k][side], rows[k + 1][side], back[k + 1][side], back[k][side])
        bm.faces.new(q if side else q[::-1])
bm.faces.new((*rows[-1], *back[-1][::-1]))
obj_from(bm, 'concrete')
for s in (-1, 1):  # боковые рёбра
    bm = bmesh.new()
    ring = [(0.95, 0), (0.95, 2.3), (0.2, 2.62), (-0.35, 2.66), (0.1, 1.5), (0.18, 0)]
    a, b = [[bm.verts.new((s * 2.2 + o, y, z)) for y, z in ring] for o in (-0.09, 0.09)]
    bm.faces.new(a)
    bm.faces.new(b[::-1])
    for i in range(len(ring)):
        k = (i + 1) % len(ring)
        bm.faces.new((a[k], a[i], b[i], b[k]))
    obj_from(bm, 'concrete')
crate('blue', -1.85, 1.85, -0.94, -0.88, 2.5 - 0.19, 2.57, 'w')
# мозаика: кусочки смальты, рисунок — солнце над горами и рога по краям
size = 0.115
for i in range(34):
    for k in range(13):
        x, z = -1.95 + (i + 0.5) * size, 0.62 + (k + 0.5) * size * 0.9
        u, v = x, z - 0.62
        peak = 0.5 + 0.42 * abs(math.sin(u * 1.5 + 0.7)) - 0.12 * abs(math.sin(u * 4.1))
        sun = math.hypot(u - 0.55, v - 0.95)
        tone = 'white' if peak - 0.22 < v < peak else 'turquoise' if v < peak and (i + k) % 3 else 'blue' if v < peak else 'gold' if sun < 0.3 else 'orange' if sun < 0.43 else 'sand' if (math.atan2(v - 0.95, u - 0.55) * 5 / math.pi) % 1 < 0.45 and sun < 0.95 else 'turquoise' if (i * 7 + k * 3) % 5 == 0 else 'blue' if v > 0.9 and (i + k) % 4 == 0 else 'ice'
        y = 0.86 + 0.04 * min(1, (z / 0.9)) - (0.06 * max(0, z - 0.9) / 0.8) - 0.012
        g = size * 0.44
        quad(tone, (x - g, y, z - g * 0.9), (x + g, y, z - g * 0.9), (x + g, y - 0.006, z + g * 0.9), (x - g, y - 0.006, z + g * 0.9))
seat(-1.5, 1.5, 0.3)
drift(-2.3, 2.3, -0.9, 0.75, 2.62, 0.2)
icicles(-2.1, 2.1, -0.92, 2.5, 12)
crate('concrete', -2.35, 2.35, -0.8, 1.05, -0.02, 0.06, 'b')
stain = lambda co, n: (1, 1, 1) if n.z > 0.5 else (0.95 - 0.12 * max(0, math.sin(co.x * 5.3)) ** 3, 0.93 - 0.14 * max(0, math.sin(co.x * 5.3)) ** 3, 0.9 - 0.16 * max(0, math.sin(co.x * 5.3)) ** 3)
finish('stop_mosaic', rays=32, reach=1.3, floor=0.0, strength=0.75, tint=stain)

# ======================== городской автобус, 12 м ========================
FRONT, REAR, AXLES, ARCH = -5.95, 5.95, (-3.15, 2.75), 0.6
section = [(0, 0.3), (1.14, 0.3), (1.24, 0.38), (1.27, 0.55), (1.275, 0.86), (1.275, 1.14), (1.272, 1.2), (1.245, 2.4), (1.238, 2.48), (1.2, 2.68), (1.08, 2.84), (0.85, 2.92), (0, 2.96)]
loop = section + [(-x, z) for x, z in section[-2:0:-1]]
stations = [(FRONT, 0.84), (FRONT + 0.05, 0.91), (FRONT + 0.16, 0.965), (FRONT + 0.42, 1), *[(y, 1) for y in (-4.6, -3.9, -2.4, -1.4, -0.2, 0.9, 2.0, 3.5, 4.5, 5.3)], (REAR - 0.2, 1), (REAR - 0.05, 0.975), (REAR, 0.93)]
bm = bmesh.new()
rings = []
for y, k in stations:
    lean = lambda z: 0.17 * max(0, (z - 1.0) / 1.9) ** 1.4 * max(0, 1 - (y - FRONT) / 0.45)  # лобовое стекло чуть завалено назад
    rings.append([bm.verts.new((x * k, y + lean(z), z if y > FRONT + 0.1 or z < 2.5 else z - 0.05)) for x, z in loop])
faces = []
for a, b in zip(rings, rings[1:]):
    for i in range(len(loop)):
        faces.append(bm.faces.new((a[i], a[(i + 1) % len(loop)], b[(i + 1) % len(loop)], b[i])))
faces += [bm.faces.new(rings[0]), bm.faces.new(rings[-1])]
bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
SKIN = ['tint_body', 'cabin_side', 'white', 'black']
for f in bm.faces:
    c = f.calc_center_median()
    f.material_index = 1 if 1.2 < c.z < 2.4 and abs(c.x) > 0.9 and -5.75 < c.y < 5.7 else 2 if c.z > 2.88 else 3 if c.z < 0.31 else 0
    f.smooth = True
me = bpy.data.meshes.new('bus')
bm.to_mesh(me)
bm.free()
for m in SKIN:
    me.materials.append(kit3d.MATS[m])
body = bpy.data.objects.new('bus', me)
bpy.context.collection.objects.link(body)
for y in AXLES:  # настоящие вырезы под колёса
    for s in (-1, 1):
        bpy.ops.mesh.primitive_cylinder_add(vertices=20, radius=ARCH, depth=0.62, location=(s * 1.15, y, 0.5), rotation=(0, half, 0))
        cutter = bpy.context.object
        for m in SKIN:
            cutter.data.materials.append(kit3d.MATS[m])
        for p in cutter.data.polygons:
            p.material_index = 3
        mod = body.modifiers.new('cut', 'BOOLEAN')
        mod.operation, mod.object, mod.solver = 'DIFFERENCE', cutter, 'EXACT'
        bpy.context.view_layer.objects.active = body
        bpy.ops.object.modifier_apply(modifier=mod.name)
        bpy.data.objects.remove(cutter)
body.data.set_sharp_from_angle(angle=math.radians(35))
kit3d.PARTS.append(body)
SIDE = lambda z: 1.275 - max(0, z - 1.2) * 0.0225  # борт чуть сужается кверху
for s in (-1, 1):
    doors = (-4.72, -0.62, 4.0) if s < 0 else ()  # правый борт у едущего в −Y — это −X
    for y in (-5.45, -3.9, -2.45, -1.35, 0.15, 1.6, 3.1, 4.75, 5.55) if s < 0 else (-5.0, -3.6, -2.1, -0.6, 0.9, 2.4, 3.9, 5.4):  # стойки
        quad('black', *[(s * (SIDE(z) + 0.004), y + d, z) for d, z in ((-0.045, 1.2), (0.045, 1.2), (0.045, 2.42), (-0.045, 2.42))], out=(s, 0, 0))
    for i in range(13):  # спинки сидений и пассажиры за стеклом
        y = -4.4 + i * 0.76
        if any(abs(y - d) < 0.9 for d in doors):
            continue
        quad('seat', *[(s * (SIDE(z) + 0.002), y + d, z) for d, z in ((-0.2, 1.2), (0.2, 1.2), (0.17, 1.62), (-0.17, 1.62))], out=(s, 0, 0))
        if i % 3 == (0 if s < 0 else 1):
            shape = [(-0.21, 1.3), (0.21, 1.3), (0.2, 1.58), (0.07, 1.7), (0.11, 1.8), (0.09, 1.93), (0, 1.97), (-0.09, 1.93), (-0.11, 1.8), (-0.07, 1.7), (-0.2, 1.58)]
            quad('rider', *[(s * (SIDE(z) + 0.003), y + d, z) for d, z in shape], out=(s, 0, 0))
    for a, b in ((-3.5, -2.2), (-0.5, 0.8), (1.0, 2.3)) if s > 0 else ((-3.8, -2.55), (0.25, 1.5)):  # форточки
        crate('black', *sorted((s * (SIDE(2.05)), s * (SIDE(2.05) + 0.008))), a, b, 2.03, 2.06, 'l' if s > 0 else 'r')
    # цветная волна и орнамент по борту
    crate('white', *sorted((s * 1.272, s * 1.281)), -5.45, 5.7, 1.135, 1.175)
    for i in range(9):
        y = -4.6 + i * 1.18
        if any(abs(y - d) < 0.95 for d in doors) or any(abs(y - d) < 0.78 for d in AXLES):
            continue
        for curl in horns(0.46, 8):
            ribbon('gold', [(y + a, 0.63 + b) for a, b in curl], 0.026, 0, 0, lambda a, b, _y, s=s: (s * 1.281, a, b), (s, 0, 0))
    for y in (-4.2, -1.6, 0.6, 4.8):  # нижние люки
        crate('black', *sorted((s * 1.262, s * 1.272)), y - 0.004, y + 0.004, 0.42, 1.1)
    for y in (-5.2, -2.2, 0.2, 1.8, 5.3):
        crate('glow_amber', *sorted((s * 1.268, s * 1.279)), y - 0.05, y + 0.05, 0.5, 0.54)
    for y in doors:  # двери: рама, две створки, резина посередине, поручни
        x = -1.268
        crate('black', x - 0.02, x + 0.02, y - 0.68, y + 0.68, 0.36, 2.5)
        for d in (-0.33, 0.33):
            crate('cabin_side', x - 0.034, x - 0.018, y + d - 0.27, y + d + 0.27, 0.52, 2.4)
            for e in (-0.29, 0.29):
                crate('tint_body', x - 0.036, x - 0.016, y + d + e - 0.022, y + d + e + 0.022, 0.42, 2.46)
            tube('chrome', [(x - 0.06, y + d * 0.35, 1.0), (x - 0.06, y + d * 0.35, 1.7)], 0.014, 5, 1)
        crate('glow_cold', x - 0.05, x - 0.01, y - 0.3, y + 0.3, 2.5, 2.54)
    for y in AXLES:  # окантовка арки
        bm = bmesh.new()
        arcs = [[bm.verts.new((s * 1.283, y + math.cos(a) * r, 0.5 + math.sin(a) * r)) for a in (i / 12 * math.pi - 0.15 + i * 0.025 for i in range(13))] for r in (ARCH - 0.01, ARCH + 0.05)]
        for i in range(12):
            q = (arcs[0][i], arcs[0][i + 1], arcs[1][i + 1], arcs[1][i])
            bm.faces.new(q if s < 0 else q[::-1])
        raw(bm, 'black')
# лицо: стекло с чёрной маской, табло, фары, решётка, бампер, дворники, зеркала-«рога»


def nose(material, points, out):
    """лист по форме лба: точки (x, z)"""
    bend = lambda x, z: FRONT + 0.17 * max(0, (z - 1.0) / 1.9) ** 1.4 + 0.11 * max(0, abs(x) / 1.16) ** 5
    xs = sorted({x for x, _ in points})
    z0, z1 = min(z for _, z in points), max(z for _, z in points)
    cols = [xs[0] + (xs[-1] - xs[0]) * i / 8 for i in range(9)]
    bm = bmesh.new()
    grid = [[bm.verts.new((x, bend(x, z) - out, z)) for x in cols] for z in (z0 + (z1 - z0) * k / 3 for k in range(4))]
    for a, b in zip(grid, grid[1:]):
        for i in range(8):
            bm.faces.new((a[i], a[i + 1], b[i + 1], b[i]))
    for f in bm.faces:
        f.smooth = True
    return raw(bm, material)


nose('black', [(-1.12, 0.98), (1.12, 2.78)], 0.004)
nose('glass_front', [(-1.06, 1.04), (1.06, 2.42)], 0.012)
nose('tint_body', [(-0.5, 0.98), (0.5, 1.0)], 0.02)
nose('dark', [(-0.72, 0.56), (0.72, 0.72)], 0.012)
nose('black', [(-1.1, 0.3), (1.1, 0.47)], 0.03)
for i in range(3):
    nose('chrome', [(-0.7, 0.575 + i * 0.05), (0.7, 0.59 + i * 0.05)], 0.02)
nose('white', [(-0.26, 0.36), (0.26, 0.45)], 0.036)
for line in horns(0.26, 7):
    ribbon('gold', [(a, 0.75 + b) for a, b in line], 0.022, FRONT - 0.012)
for s in (-1, 1):
    rbox('black', (0.46, 0.1, 0.22), (s * 0.88, FRONT + 0.05, 0.82), 0.04, 2, (0, 0, s * 0.18))
    for x, r in ((0.78, 0.075), (0.96, 0.065)):
        disc('chrome', r + 0.014, (s * x, FRONT - 0.018 + (x - 0.78) * 0.3, 0.82), 14)
        disc('glow_cold', r, (s * x, FRONT - 0.022 + (x - 0.78) * 0.3, 0.82), 14)
    rbox('glow_amber', (0.08, 0.06, 0.16), (s * 1.09, FRONT + 0.1, 0.82), 0.02)
    disc('glow_cold', 0.05, (s * 0.92, FRONT - 0.036, 0.4), 10)
    tube('black', [(s * 0.12, FRONT - 0.03, 1.03), (s * 0.5, FRONT - 0.03, 1.13), (s * 0.94, FRONT + 0.03, 1.5)], 0.011, 4, 1)
    tube('dark', [(s * 1.04, FRONT + 0.2, 2.72), (s * 1.3, FRONT - 0.12, 2.7), (s * 1.42, FRONT - 0.24, 2.5)], 0.028, 5, 3)
    rbox('dark', (0.22, 0.1, 0.44), (s * 1.43, FRONT - 0.25, 2.26), 0.04, 2)
    crate('chrome', s * 1.43 - 0.085, s * 1.43 + 0.085, FRONT - 0.198, FRONT - 0.194, 2.08, 2.44, 'fblrt')
# корма: стекло, решётка двигателя, фонари столбиком, номер, выхлоп
crate('cabin_side', -0.98, 0.98, REAR - 0.02, REAR + 0.008, 1.5, 2.36)
crate('black', -0.6, 0.6, REAR - 0.01, REAR + 0.012, 2.46, 2.74)
crate('glow_amber', -0.2, 0.2, REAR + 0.012, REAR + 0.016, 2.52, 2.68, 'fblrt')
for i in range(6):
    crate('black', -0.7, 0.7, REAR - 0.01, REAR + 0.012, 0.8 + i * 0.085, 0.84 + i * 0.085)
crate('white', -0.26, 0.26, REAR, REAR + 0.014, 0.52, 0.64)
rbox('black', (2.3, 0.14, 0.2), (0, REAR + 0.01, 0.4), 0.05)
for s in (-1, 1):
    rbox('black', (0.2, 0.05, 0.86), (s * 1.06, REAR - 0.005, 1.12), 0.02)
    for z, m in ((0.8, 'white'), (1.1, 'red'), (1.42, 'orange')):
        disc(m, 0.075, (s * 1.06, REAR + 0.024, z), 12, side=1).data.flip_normals()
tube('dark', [(0.85, REAR - 0.3, 0.32), (0.85, REAR + 0.1, 0.3)], 0.05, 7, 1)
# крыша: блок климата, баллоны, люки, снег
rbox('white', (1.9, 2.5, 0.26), (0, -1.6, 3.05), 0.08, 2)
for x in (-0.45, 0.45):
    for y in (-2.2, -1.1):
        lathe('grille', [(0.3, 0), (0.3, 0.03), (0.02, 0.02)], (x, y, 3.17), 14)
rbox('white', (2.0, 3.0, 0.3), (0, 2.5, 3.05), 0.12, 2)
for y in (0.35, 4.75):
    rbox('grille', (0.8, 0.7, 0.07), (0, y, 2.98), 0.03)
drift(-0.95, 0.95, -5.4, -3.1, 2.93, 0.13)
drift(-0.98, 0.98, 1.05, 3.95, 3.18, 0.12)
mud = lambda co, n: (1, 1, 1) if co.z > 1.05 else tuple(1 - (1 - c) * min(1, (1.05 - co.z) / 0.7) ** 1.3 for c in (0.62, 0.57, 0.5))
finish('bus', rays=36, reach=1.6, floor=0.0, strength=0.65, tint=mud)
# ось с двумя колёсами: крутится отдельно
for s in (-1, 1):
    x = s * 1.1
    lathe('rubber', [(0.29, -0.14), (0.44, -0.145), (0.49, -0.11), (0.5, 0.0), (0.49, 0.11), (0.44, 0.145), (0.29, 0.14)], (x, 0, 0), 22, rot=(0, half, 0), caps=False)
    rim = lathe('rim', [(0.29, 0.1), (0.27, 0.06), (0.16, 0.03), (0.13, 0.1), (0.05, 0.12), (0.001, 0.12)] if s > 0 else [(0.001, -0.12), (0.05, -0.12), (0.13, -0.1), (0.16, -0.03), (0.27, -0.06), (0.29, -0.1)], (x, 0, 0), 22, rot=(0, half, 0), caps=False)
    if sum(p.normal.x * p.area for p in rim.data.polygons) * s < 0:
        rim.data.flip_normals()
    for i in range(8):
        a = i / 8 * math.tau
        ball('dark', 0.022, (x + s * 0.045, math.cos(a) * 0.215, math.sin(a) * 0.215), sub=1)
finish('bus_axle', rays=24, reach=0.25, strength=0.45)

# ======================== мост ========================
# борт моста, 12 м вдоль Y, дорога со стороны +X: бетонный отбойник, перила, карниз с рогами, капли льда
Lm = 12
prof = [(0.0, 0.0), (0.0, 0.1), (-0.07, 0.3), (-0.1, 0.8), (-0.3, 0.8), (-0.32, 0.12), (-0.5, 0.08), (-0.52, -0.16), (-0.42, -0.22), (-0.4, -1.1), (-0.16, -1.15), (-0.14, -0.3)]
bm = bmesh.new()
a, b = [[bm.verts.new((x, y, z)) for x, z in prof] for y in (-Lm / 2, Lm / 2)]
for i in range(len(prof) - 1):
    bm.faces.new((b[i], b[i + 1], a[i + 1], a[i]))
raw(bm, 'concrete')
for i in range(6):
    y = -5 + i * 2
    tube('steel', [(-0.2, y, 0.78), (-0.2, y, 1.16)], 0.026, 5, 1)
    crate('black', -0.325, -0.099, y + 0.99, y + 1.01, 0.1, 0.802, 'b')  # шов
for z in (1.0, 1.16):
    tube('steel', [(-0.2, -Lm / 2, z), (-0.2, Lm / 2, z)], 0.024, 5, 1)
crate('snow', -0.29, -0.11, -Lm / 2, Lm / 2, 0.8, 0.85, 'bfw')
crate('snow', -0.5, -0.34, -Lm / 2, Lm / 2, 0.09, 0.14, 'bfw')
for i in range(4):
    y = -4.5 + i * 3
    crate('concrete_dark', -0.428, -0.415, y - 0.75, y + 0.75, -0.98, -0.3, 'r')
    for curl in horns(0.62, 8):
        ribbon('sand', [(y + p, -0.95 + q) for p, q in curl], 0.05, 0, 0, lambda p, q, _y: (-0.436, p, q), (-1, 0, 0))
for y in (-3, 3):  # водосток
    tube('dark', [(-0.45, y, -0.15), (-0.45, y, -1.3)], 0.05, 6, 1)
for i in range(7):
    lathe('ice', [(0.001, -random.uniform(0.15, 0.5)), (0.03, 0)], (-0.5, random.uniform(-5.8, 5.8), -0.17), 4, caps=False)
streak = lambda co, n: (1, 1, 1) if n.z > 0.5 else tuple(1 - k * (0.1 + 0.3 * max(0, math.sin(co.y * 2.3 + 1)) ** 6 + (0.18 if co.z < -0.6 else 0)) for k in (1, 1.05, 1.15))
finish('bridge_side', rays=28, reach=0.9, strength=0.8, tint=streak)


def span(name, wide, girders):
    """низ пролёта, 12 м: плита, балки-тавры, поперечины"""
    w = wide / 2
    quad('concrete_dark', (-w - 0.15, 6, -0.32), (w + 0.15, 6, -0.32), (w + 0.15, -6, -0.32), (-w - 0.15, -6, -0.32))
    for i in range(girders):
        x = -w + 0.5 + (wide - 1) * i / (girders - 1)
        crate('concrete', x - 0.13, x + 0.13, -6, 6, -0.95, -0.32, 'tfwb')
        crate('concrete', x - 0.3, x + 0.3, -6, 6, -1.15, -0.95, 'fw')
    for y in (-5.8, 0, 5.8):
        crate('concrete_dark', -w + 0.5, w - 0.5, y - 0.14, y + 0.14, -0.9, -0.32, 't')
    finish(name, rays=24, reach=1.4, strength=0.85)


span('span_s', 7, 4)
span('span_l', 12, 6)
# опора: колонна с широким низом и отдельно ригель (1 м, растягивается на ширину моста)
lathe('concrete', [(0.92, -0.2), (0.92, 0.25), (0.62, 0.5), (0.58, 1.2), (0.56, 4.2), (0.66, 4.75), (0.9, 4.95)], seg=16, caps=False)
lathe('snow', [(1.35, 0.0), (1.0, 0.14), (0.8, 0.3), (0.62, 0.36)], seg=14, caps=False)
for z in (1.5, 3.0):
    lathe('concrete_dark', [(0.595, z), (0.575, z + 0.04)], seg=16, caps=False)
finish('bridge_leg', rays=28, reach=1.6, floor=0.0, strength=0.8, tint=lambda co, n: (1, 1, 1) if co.z > 1.4 else (0.8, 0.76, 0.7))
bm = bmesh.new()
ring = [(-0.75, 4.95), (0.75, 4.95), (0.85, 5.3), (0.85, 5.82), (-0.85, 5.82), (-0.85, 5.3)]
a, b = [[bm.verts.new((x, y, z)) for y, z in ring] for x in (-0.5, 0.5)]
for i in range(6):
    k = (i + 1) % 6
    bm.faces.new((a[k], a[i], b[i], b[k]))
bm.faces.new(a)
bm.faces.new(b[::-1])
obj_from(bm, 'concrete', False)
for i in range(4):
    for y in (-0.4, 0.4):
        crate('dark', -0.42 + i * 0.26, -0.36 + i * 0.26, y - 0.22, y + 0.22, 5.82, 5.95, 'b')
finish('bridge_head', rays=24, reach=0.8, strength=0.6)

# ======================== тоннель ========================
# кусок тоннеля 12 м; дорога на высоте 0, внутренняя ширина 12 (растягивается), свет в нём горит всегда
W = 6.0
for s in (-1, 1):
    side = lambda y, z, o=0.0: (s * (W + 0.3 - o), y, z)
    sheet = lambda m, z0, z1, o=0.0, y0=-6, y1=6: quad(m, *[side(y, z, o) for y, z in ((y0, z0), (y1, z0), (y1, z1), (y0, z1))], out=(-s, 0, 0))
    crate('lit_wall', *sorted((s * (W - 0.05), s * (W + 0.3))), -6, 6, 0, 0.22, 'bfw')
    sheet('lit_dark', 0.22, 0.6)
    for i in range(8):  # эмалевые панели
        sheet('lit_tile', 0.62, 3.0, 0.02, -6 + i * 1.5 + 0.02, -4.5 + i * 1.5 - 0.02)
    sheet('lit_dark', 0.6, 3.02, 0.005)
    sheet('lit_teal', 3.02, 3.7, 0.02)
    sheet('lit_gold', 2.98, 3.03, 0.03)
    sheet('lit_gold', 3.69, 3.74, 0.03)
    for i in range(10):
        for curl in horns(0.62, 8):
            ribbon('lit_gold', [(-5.4 + i * 1.2 + p, 3.05 + q) for p, q in curl], 0.055, 0, 0, lambda p, q, _y, s=s: (s * (W + 0.265), p, q), (-s, 0, 0))
    sheet('lit_wall', 3.74, 4.7)
    for z in (4.0, 4.14):
        tube('lit_dark', [side(-6, z, 0.12), side(6, z, 0.12)], 0.045, 4, 1)
    quad('lit_roof', *[(x, y, z) for x, y, z in ((s * (W + 0.3), -6, 4.7), (s * (W + 0.3), 6, 4.7), (s * (W - 0.5), 6, 5.3), (s * (W - 0.5), -6, 5.3))], out=(-s, 0, -1))
    for y in (-4.5, -1.5, 1.5, 4.5):
        rbox('lit_dark', (0.36, 1.7, 0.12), (s * 2.9, y, 5.2), 0.02)
        crate('lit_lamp', s * 2.9 - 0.14, s * 2.9 + 0.14, y - 0.8, y + 0.8, 5.12, 5.142, 't')
quad('lit_roof', (-W + 0.5, 6, 5.3), (W - 0.5, 6, 5.3), (W - 0.5, -6, 5.3), (-W + 0.5, -6, 5.3), out=(0, 0, -1))
crate('lit_wall', -W + 0.5, W - 0.5, -0.2, 0.2, 5.05, 5.3, 't')


def lamps(co, n):
    """свет ламп на стенах: ярче под светильником"""
    k = 0.72 + 0.28 * math.cos((co.y + 1.5) / 3 * math.tau) if abs(co.x) > 5 else 1
    return (k, k * 0.99, k * 0.96)


finish('tunnel_ring', rays=24, reach=1.2, strength=0.5, tint=lamps)
# вентилятор под потолком и пожарный шкаф с указателем выхода
lathe('lit_wall', [(0.42, -1.5), (0.5, -1.3), (0.5, 1.3), (0.42, 1.5)], (0, 0, 4.55), 16, rot=(half, 0, 0), caps=False)
for y, s in ((-1.38, 1), (1.38, -1)):
    d = disc('lit_dark', 0.44, (0, y, 4.55), 16)
    if s < 0:
        d.data.flip_normals()
for x in (-0.3, 0.3):
    tube('lit_dark', [(x, 0, 4.9), (x, 0, 5.3)], 0.03, 4, 1)
finish('tunnel_fan', rays=20, reach=0.8)
rbox('lit_red', (0.7, 0.16, 0.9), (0, -0.1, 1.5), 0.03)
crate('lit_white', -0.24, 0.24, -0.186, -0.18, 1.3, 1.7, 'wblrt')
rbox('lit_green', (0.9, 0.1, 0.42), (0, -0.12, 2.45), 0.02)
crate('lit_white', 0.02, 0.36, -0.176, -0.17, 2.41, 2.49, 'wblrt')
quad('lit_white', (0.3, -0.176, 2.33), (0.42, -0.176, 2.45), (0.3, -0.176, 2.57))
disc('lit_white', 0.045, (-0.2, -0.176, 2.58), 8)
for p, q in (((-0.2, 2.54), (-0.25, 2.42)), ((-0.25, 2.42), (-0.14, 2.32)), ((-0.25, 2.42), (-0.36, 2.32)), ((-0.22, 2.51), (-0.1, 2.46)), ((-0.22, 2.51), (-0.34, 2.45))):
    ribbon('lit_white', [p, q], 0.035, -0.172)
finish('tunnel_box', rays=8, reach=0.2)
# портал: дорога на −6, земля на 0; проём 12 × 5,3
crate('concrete', -0.74, 0.74, -0.55, 1, -6.1, 1.2, 'w')  # опора: отдельно, чтобы не ставить её на соседнюю полосу
crate('sand', -0.51, 0.51, -0.62, -0.55, -5.6, 0.7, 'bw')
for i in range(5):
    for curl in horns(1.0, 7):
        ribbon('turquoise' if i % 2 else 'gold', [(p, -5.4 + i * 1.2 + q) for p, q in curl], 0.085, -0.625)
crate('glow_warm', -0.26, 0.26, -0.8, -0.62, 0.78, 0.95)
crate('snow', -0.79, 0.79, -0.6, 1, 1.2, 1.36, 'w')
finish('portal_leg', rays=28, reach=1.6, strength=0.75, tint=lambda co, n: (1, 1, 1) if co.z > -4.8 else (0.82, 0.78, 0.72))

crate('concrete', -W - 0.02, W + 0.02, -0.4, 1, -0.7, 1.2, 'w')
for s in (-1, 1):  # скос в углах проёма
    q = [(s * W, -0.4, -1.3), (s * W, -0.4, -0.7), (s * (W - 0.8), -0.4, -0.7)]
    quad('concrete', *(q if s < 0 else q[::-1]))
    q = [(s * W, -0.4, -1.3), (s * (W - 0.8), -0.4, -0.7), (s * (W - 0.8), 1, -0.7), (s * W, 1, -1.3)]
    quad('concrete_dark', *(q if s < 0 else q[::-1]))
crate('turquoise', -W + 0.4, W - 0.4, -0.44, -0.4, -0.42, 0.72, 'w')
for z in (-0.46, 0.72):
    crate('gold', -W + 0.35, W - 0.35, -0.46, -0.4, z, z + 0.05, 'w')
frieze('gold', -W + 0.6, -1.0, -0.38, 1.04, -0.45, 0.085, 7)
frieze('gold', 1.0, W - 0.6, -0.38, 1.04, -0.45, 0.085, 7)
disc('red', 0.56, (0, -0.47, 0.15), 24)
disc('white', 0.45, (0, -0.475, 0.15), 24)
text('5,0', 'black', 0, -0.48, 0.15, 0.5)
crate('snow', -W - 0.02, W + 0.02, -0.5, 1, 1.2, 1.36, 'w')
for i in range(16):
    lathe('ice', [(0.001, -random.uniform(0.2, 0.7)), (0.045, 0)], (random.uniform(-W + 1, W - 1), -0.42, -0.7), 4, caps=False)
finish('tunnel_portal', rays=28, reach=1.6, strength=0.75, tint=lambda co, n: (1, 1, 1) if co.z > -4.8 else (0.82, 0.78, 0.72))

things = [o for o in bpy.data.objects if o.type == 'MESH']
bpy.ops.export_scene.gltf(filepath=str(OUT), export_format='GLB', export_yup=True, export_apply=True, export_texcoords=False, export_vertex_color='ACTIVE', export_active_vertex_color_when_no_material=True)
print('готово', OUT, OUT.stat().st_size)

if len(sys.argv) > 2:  # пробные картинки
    from preview import show
    show(things, Path(sys.argv[2]))
