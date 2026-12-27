"""Улица Алматы: лавки, заборы, детские площадки, киоски, щиты, камеры «Сергек», прохожие. Запуск: python tools/build_street.py [выход.glb]
Каждая вещь в игре рисуется сотнями копий, поэтому деталей ровно столько, сколько видно с дороги.
Материалы glow_* светятся ночью, tint_* перекрашиваются для каждой копии."""
import math
import random
import sys
from pathlib import Path

import bpy
import bmesh
from mathutils import Matrix, Vector

from kit3d import MATS, PARTS, ball, finish, lathe, mat, move, obj_from, rbox, tube

OUT = Path(sys.argv[1]) if len(sys.argv) > 1 else Path(__file__).resolve().parent.parent / 'public' / 'models' / 'street.glb'
rnd = random.Random(11)

mat('snow', (238, 243, 250), 0.95)
mat('metal', (108, 114, 122), 0.5, 0.4)
mat('dark', (34, 36, 42), 0.6)
mat('white', (228, 230, 232), 0.6)
mat('glass', (30, 42, 54), 0.12)
mat('wood', (132, 88, 52), 0.8)
mat('blue', (20, 80, 143), 0.6)
mat('red', (186, 36, 40), 0.6)
mat('concrete', (150, 150, 148), 0.9)
mat('glow_warm', (255, 206, 140), 0.6)
mat('glow_cold', (214, 232, 255), 0.6)
mat('glow_red', (255, 40, 40), 0.6)
mat('tint_coat', (255, 255, 255), 0.9)
mat('limb_leg', (38, 42, 56), 0.95)
mat('limb_boot', (24, 20, 20), 0.8)
mat('tint_arm', (255, 255, 255), 0.9)
mat('arm_glove', (24, 20, 20), 0.8)
mat('skin', (214, 164, 130), 0.8)
mat('boots', (24, 20, 20), 0.8)
mat('scarf', (170, 40, 44), 0.95)
mat('hair', (30, 24, 22), 0.9)
mat('brick', (150, 96, 74), 0.95)
mat('plaster', (206, 190, 164), 0.95)
mat('play_red', (206, 52, 44), 0.6)
mat('play_yellow', (240, 184, 40), 0.6)
mat('play_blue', (40, 110, 190), 0.6)


def limb(material, a, b, r0, r1, seg=5, bend=0.0, bent=True):
    """ветка одним конусом, без лишних граней"""
    a, b = Vector(a), Vector(b)
    d = b - a
    side = d.orthogonal().normalized()
    mid = a + d * 0.5 + Vector((rnd.uniform(-1, 1), rnd.uniform(-1, 1), rnd.uniform(0, 1))) * bend * d.length
    bm = bmesh.new()
    rings = []
    for p, r in ((a, r0), (mid, (r0 + r1) / 2), (b, r1)) if bent else ((a, r0), (b, r1)):
        rings.append([bm.verts.new(p + (side * math.cos(t) + d.normalized().cross(side) * math.sin(t)) * r) for t in (k / seg * math.tau for k in range(seg))])
    for p, q in zip(rings, rings[1:]):
        for i in range(seg):
            bm.faces.new((p[i], p[(i + 1) % seg], q[(i + 1) % seg], q[i]))
    return obj_from(bm, material)


# скамейка с чугунными боковинами
for x in (-0.75, 0.75):
    tube('dark', [(x, -0.22, 0), (x, -0.2, 0.42), (x, 0.18, 0.44), (x, 0.3, 0.86)], 0.028, 4, 3)
    tube('dark', [(x, 0.16, 0.44), (x, 0.26, 0)], 0.028, 4, 2)
for k in range(4):
    rbox('wood', (1.75, 0.085, 0.035), (0, -0.17 + k * 0.105, 0.46), 0.008)
for k in range(3):
    rbox('wood', (1.75, 0.03, 0.085), (0, 0.21 + k * 0.035, 0.57 + k * 0.115), 0.008)
rbox('snow', (1.6, 0.34, 0.05), (0, -0.02, 0.5), 0.02)
finish('bench')

lathe('dark', [(0.17, 0), (0.2, 0.1), (0.22, 0.75), (0.24, 0.78), (0.2, 0.8)], seg=10)
lathe('snow', [(0.21, 0.79), (0.16, 0.87), (0.02, 0.9)], seg=10)
finish('bin')

# кофейный киоск
rbox('dark', (3.2, 2.2, 0.16), (0, 0, 0.08), 0.02)
rbox('wood', (3.0, 2.0, 1.05), (0, 0, 0.68), 0.03)
rbox('glass', (2.9, 1.9, 1.25), (0, 0, 1.8), 0.02)
rbox('glow_warm', (2.5, 0.03, 0.85), (0, -0.97, 1.86), 0.01)
rbox('dark', (3.1, 2.1, 0.18), (0, 0, 2.5), 0.03)
for x in (-1.45, 1.45):
    for y in (-0.95, 0.95):
        rbox('dark', (0.1, 0.1, 2.3), (x, y, 1.3), 0.01)
rbox('wood', (3.0, 0.42, 0.06), (0, -1.15, 1.22), 0.01)
rbox('glow_cold', (2.2, 0.06, 0.34), (0, -1.09, 2.52), 0.01)
rbox('snow', (3.3, 2.3, 0.16), (0, 0, 2.68), 0.07)
for x in (-0.7, 0, 0.7):
    rbox('white', (0.16, 0.16, 0.24), (x, -0.8, 1.5), 0.03)
finish('kiosk')

# рекламный щит 6×3 на ноге; картинку рисует игра (плоскость стоит на y = −0.2)
tube('metal', [(0, 0, 0), (0, 0, 4.6)], 0.17, 8, 1)
rbox('metal', (6.3, 0.34, 3.3), (0, 0, 6.2), 0.03)
rbox('snow', (6.35, 0.45, 0.14), (0, 0, 7.9), 0.05)
for x in (-2, 0, 2):
    tube('metal', [(x, -0.1, 4.55), (x, -1.0, 4.4)], 0.03, 4, 1)
    rbox('glow_cold', (0.4, 0.14, 0.08), (x, -1.05, 4.42), 0.01)
finish('billboard')

# камера «Сергек»: мачта справа, стрела над дорогой в сторону +x
lathe('metal', [(0.2, 0), (0.2, 0.3), (0.12, 0.35), (0.085, 6.9)], seg=10)
tube('metal', [(0, 0, 6.6), (2.4, 0, 6.85), (5.4, 0, 6.9)], (0.075, 0.045), 6, 3)
rbox('white', (0.5, 0.3, 0.72), (0, -0.24, 1.75), 0.03)
for x in (2.0, 3.7, 5.2):
    rbox('white', (0.2, 0.46, 0.2), (x, 0.06, 6.68), 0.03, rot=(0.22, 0, 0))
    rbox('dark', (0.16, 0.02, 0.16), (x, 0.29, 6.63), 0.005, rot=(0.22, 0, 0))
    lathe('glass', [(0.055, 0), (0.05, 0.05)], (x, 0.29, 6.63), 10, rot=(-math.pi / 2 + 0.22, 0, 0))
for x in (2.85, 4.5):
    rbox('dark', (0.3, 0.1, 0.22), (x, 0.12, 6.7), 0.02, rot=(0.22, 0, 0))
    rbox('glow_red', (0.03, 0.02, 0.03), (x + 0.18, 0.2, 6.78), 0.004)
rbox('blue', (0.86, 0.04, 0.86), (0, 0.12, 3.6), 0.02)
rbox('white', (0.5, 0.05, 0.26), (0, 0.13, 3.56), 0.02)
rbox('white', (0.18, 0.05, 0.12), (0, 0.13, 3.74), 0.01)
lathe('blue', [(0.09, 0), (0.09, 0.03)], (0, 0.15, 3.56), 12, rot=(-math.pi / 2, 0, 0))
finish('camera_pole')

# знак ограничения: число рисует игра
tube('metal', [(0, 0, 0), (0, 0, 3.0)], 0.035, 6, 1)
lathe('white', [(0.33, 0), (0.33, 0.02)], (0, -0.04, 2.75), 20, rot=(math.pi / 2, 0, 0))
finish('limit_post')

# чугунная ограда парка, секция 3 м
for z in (0.25, 1.05):
    rbox('dark', (3.0, 0.04, 0.05), (0, 0, z), 0.005)
for i in range(13):
    rbox('dark', (0.025, 0.025, 1.15), (-1.5 + i * 0.25, 0, 0.62), 0.004)
rbox('concrete', (0.22, 0.22, 1.35), (-1.5, 0, 0.67), 0.02)
rbox('snow', (0.27, 0.27, 0.09), (-1.5, 0, 1.38), 0.03)
finish('fence')

# заборы: секции по 3 м. Решётка у школ и новых домов, профлист и кирпич в частном секторе
for z in (0.25, 1.55):
    rbox('tint_coat', (3.0, 0.035, 0.045), (0, 0, z), 0)
for i in range(15):
    rbox('tint_coat', (0.022, 0.022, 1.6), (-1.4 + i * 0.2, 0, 0.92), 0)
rbox('tint_coat', (0.07, 0.07, 1.8), (-1.5, 0, 0.9), 0)
finish('fence_bars')

bm = bmesh.new()
rows = []
for i in range(41):  # волна профлиста
    x, y = -1.5 + i * 0.075, 0.02 if i % 4 < 2 else -0.02
    rows.append([bm.verts.new((x, y, z)) for z in (0.12, 2.05)])
for p, q in zip(rows, rows[1:]):
    bm.faces.new((p[0], q[0], q[1], p[1]))
obj_from(bm, 'tint_coat', False)
rbox('tint_coat', (3.0, 0.07, 0.05), (0, 0, 2.06), 0)
rbox('concrete', (3.0, 0.2, 0.22), (0, 0, 0.08), 0)
rbox('snow', (3.0, 0.13, 0.07), (0, 0, 2.11), 0)
rbox('brick', (0.4, 0.4, 2.25), (-1.5, 0, 1.12), 0)
rbox('snow', (0.46, 0.46, 0.1), (-1.5, 0, 2.3), 0.03)
finish('fence_sheet')

rbox('brick', (3.0, 0.26, 1.9), (0, 0, 0.95), 0)
rbox('concrete', (3.0, 0.36, 0.08), (0, 0, 1.94), 0)
rbox('brick', (0.44, 0.44, 2.2), (-1.5, 0, 1.1), 0)
for x in (-0.72, 0.32, 1.02):
    rbox('plaster', (0.62, 0.3, 1.2), (x, 0, 0.98), 0)
rbox('snow', (3.0, 0.34, 0.08), (0, 0, 2.0), 0.02)
rbox('snow', (0.5, 0.5, 0.1), (-1.5, 0, 2.25), 0.03)
finish('fence_brick')

# детская площадка: башенка с крышей и горкой, качели
for x in (-0.7, 0.7):
    for y in (-0.7, 0.7):
        tube('play_red', [(x, y, 0), (x, y, 2.9)], 0.05, 6, 1)
rbox('play_yellow', (1.5, 1.5, 0.08), (0, 0, 1.25), 0.01)
for x in (-0.72, 0.72):
    rbox('play_blue', (0.04, 1.4, 0.7), (x, 0, 1.65), 0.01)
lathe('play_blue', [(1.2, 2.85), (0.06, 3.7)], seg=4, rot=(0, 0, math.pi / 4))
lathe('snow', [(1.0, 3.02), (0.04, 3.78)], seg=4, rot=(0, 0, math.pi / 4))
for s in (-0.28, 0.28):
    tube('play_red', [(s, -0.75, 1.5), (s, -2.6, 0.5), (s, -3.2, 0.42)], 0.04, 5, 4)
rbox('play_yellow', (0.52, 2.35, 0.04), (0, -1.85, 0.72), 0, rot=(0.42, 0, 0))
for k in range(5):
    rbox('play_red', (0.6, 0.05, 0.05), (0, 0.82 + k * 0.08, 1.1 - k * 0.24), 0)
finish('play_tower')

for x in (-1.5, 1.5):
    tube('play_blue', [(x, -0.7, 0), (x, 0, 2.3), (x, 0.7, 0)], 0.045, 5, 2)
tube('play_yellow', [(-1.5, 0, 2.3), (1.5, 0, 2.3)], 0.045, 5, 1)
for x in (-0.65, 0.65):
    for s in (-0.22, 0.22):
        tube('dark', [(x + s, 0, 2.3), (x + s, 0, 0.55)], 0.012, 3, 1)
    rbox('play_red', (0.5, 0.2, 0.05), (x, 0, 0.53), 0.01)
finish('play_swing')

# парковый фонарь
lathe('dark', [(0.16, 0), (0.15, 0.25), (0.06, 0.4), (0.045, 3.1), (0.1, 3.16)], seg=8)
ball('glow_warm', 0.2, (0, 0, 3.36), sub=2)
lathe('dark', [(0.22, 3.5), (0.05, 3.66)], seg=8)
lathe('snow', [(0.2, 3.56), (0.04, 3.72)], seg=8)
finish('park_lamp')


def crate(material, x0, x1, y0, y1, z0, z1, skip=''):
    """коробка без фасок; skip — невидимые грани: b низ, t верх, w к стене, f к улице"""
    v = [(x, y, z) for z in (z0, z1) for y in (y0, y1) for x in (x0, x1)]
    faces = {'b': (0, 2, 3, 1), 't': (4, 5, 7, 6), 'f': (0, 1, 5, 4), 'w': (2, 6, 7, 3), 'l': (0, 4, 6, 2), 'r': (1, 3, 7, 5)}
    bm = bmesh.new()
    p = [bm.verts.new(c) for c in v]
    for k, f in faces.items():
        if k not in skip:
            bm.faces.new([p[i] for i in f])
    me = bpy.data.meshes.new('m')
    bm.to_mesh(me)
    bm.free()
    me.materials.append(MATS[material])
    o = bpy.data.objects.new('o', me)
    bpy.context.collection.objects.link(o)
    PARTS.append(o)


# то, что крепится к стенам домов, копируется тысячами: только коробки
crate('white', -0.42, 0.42, -0.36, 0, -0.29, 0.29, 'w')
lathe('dark', [(0.21, 0), (0.21, 0.01)], (-0.12, -0.365, 0), 8, rot=(math.pi / 2, 0, 0))
crate('snow', -0.42, 0.42, -0.36, 0, 0.29, 0.35, 'wb')
finish('aircon')

crate('concrete', -1.38, 1.38, -1.12, 0, -0.14, 0.02, 'w')
crate('tint_coat', -1.33, 1.33, -1.08, 0, 0.02, 1.02, 'wb')
crate('glass', -1.31, 1.31, -1.06, 0, 1.02, 2.4, 'wbt')
for x in (-1.33, -0.46, 0.41, 1.27):
    crate('white', x, x + 0.07, -1.1, -1.03, 1.02, 2.4, 'wbt')
crate('white', -1.36, 1.36, -1.12, 0, 2.4, 2.48, 'wt')
crate('snow', -1.36, 1.36, -1.12, 0, 2.48, 2.58, 'wb')
finish('balcony')

crate('concrete', -1.32, 1.32, -1.0, 0, -0.14, 0.02, 'w')
for k in range(12):
    crate('dark', -1.3 + k * 0.23, -1.27 + k * 0.23, -0.98, -0.95, 0.02, 1.0, 'bt')
crate('dark', -1.32, 1.32, -1.0, -0.94, 1.0, 1.05, '')
crate('snow', -1.28, 1.28, -0.92, 0, 0.02, 0.1, 'wb')
finish('balcony_open')


# машина у тротуара, занесённая снегом
def parked(name, length, width, body, roof, front, rear, wheel, cap):
    """front, rear — где начинается и кончается стекло; cap — высота снега"""
    half, rows = width / 2, []
    L = length / 2
    shape = [(-L, 0.42, 0.62, 0.9), (-L + 0.12, 0.26, body - 0.16, 0.97), (-L * 0.55, 0.24, body - 0.02, 1.0), (0, 0.24, body, 1.0), (L * 0.6, 0.24, body, 1.0), (L - 0.1, 0.3, body - 0.06, 0.95), (L, 0.45, body - 0.2, 0.9)]
    bm = bmesh.new()
    for y, z0, z1, k in shape:
        w = half * k
        rows.append([bm.verts.new(p) for p in ((-w * 0.94, y, z0), (-w, y, (z0 + z1) * 0.52), (-w * 0.9, y, z1), (w * 0.9, y, z1), (w, y, (z0 + z1) * 0.52), (w * 0.94, y, z0))])
    for a, b in zip(rows, rows[1:]):
        for i in range(5):
            bm.faces.new((a[i], a[i + 1], b[i + 1], b[i]))
    bm.faces.new(rows[0])
    bm.faces.new(rows[-1])
    obj_from(bm, 'tint_coat')
    top = half * 0.72
    ring = lambda y0, y1, w, z: [(-w, y0, z), (w, y0, z), (w, y1, z), (-w, y1, z)]
    bm = bmesh.new()
    low = [bm.verts.new(p) for p in ring(front, rear, half * 0.9, body - 0.03)]
    high = [bm.verts.new(p) for p in ring(front + 0.7, rear - (0.5 if rear < L - 0.3 else 0.2), top, roof)]
    for i in range(4):
        bm.faces.new((low[i], low[(i + 1) % 4], high[(i + 1) % 4], high[i]))
    obj_from(bm, 'glass', False)
    rbox('tint_coat', (top * 2.02, rear - front - 1.15, 0.05), (0, (front + rear) / 2 + 0.1, roof), 0.02)
    if cap:
        rbox('snow', (top * 1.9, rear - front - 1.3, cap), (0, (front + rear) / 2 + 0.1, roof + cap / 2), 0.05)
        rbox('snow', (half * 1.5, front + L - 0.4, cap * 0.7), (0, (front - L) / 2 + 0.05, body + cap * 0.2 - 0.03), 0.04)
    for x in (-1, 1):
        for y in (-L * 0.6, L * 0.6):
            lathe('boots', [(wheel, 0), (wheel, 0.2)], (x * (half - 0.12) - 0.1, y, wheel), 10, rot=(0, math.pi / 2, 0))
            lathe('metal', [(wheel * 0.62, 0), (wheel * 0.62, 0.012)], (x * (half - 0.015) - (0.0 if x > 0 else 0.012), y, wheel), 8, rot=(0, math.pi / 2, 0))
        crate('white', x * half * 0.72 - 0.17, x * half * 0.72 + 0.17, -L - 0.01, -L + 0.12, 0.6, 0.74, 'w')
        crate('red', x * half * 0.72 - 0.17, x * half * 0.72 + 0.17, L - 0.1, L + 0.01, body - 0.38, body - 0.22, 'f')
    crate('white', -0.26, 0.26, -L - 0.03, -L, 0.42, 0.53, 'w')
    crate('white', -0.26, 0.26, L, L + 0.03, 0.55, 0.66, 'f')
    finish(name)


parked('parked_a', 4.5, 1.76, 0.98, 1.46, -0.85, 1.65, 0.32, 0.1)
parked('parked_b', 4.75, 1.92, 1.12, 1.78, -1.05, 2.3, 0.38, 0.12)
parked('parked_c', 3.95, 1.7, 1.0, 1.52, -0.85, 1.85, 0.31, 0)

# на крыше: вытяжка и антенна
crate('concrete', -0.6, 0.6, -0.45, 0.45, 0, 1.3, 'b')
crate('snow', -0.65, 0.65, -0.5, 0.5, 1.3, 1.42, 'b')
finish('vent')
tube('metal', [(0, 0, 0), (0, 0, 3.2)], 0.03, 4, 1)
for z, w in ((3.1, 0.5), (2.85, 0.7), (2.6, 0.9)):
    crate('metal', -w, w, -0.015, 0.015, z, z + 0.03)
finish('antenna')

# подъезд с козырьком
rbox('concrete', (3.0, 1.7, 0.3), (0, -0.85, 0.15), 0.02)
rbox('dark', (1.3, 0.1, 2.2), (0, -0.06, 1.4), 0.02)
rbox('glass', (0.35, 0.04, 0.9), (0.3, -0.12, 1.75), 0.01)
rbox('concrete', (3.0, 1.8, 0.16), (0, -0.9, 2.95), 0.02)
rbox('snow', (3.05, 1.85, 0.12), (0, -0.92, 3.08), 0.05)
for x in (-1.35, 1.35):
    tube('metal', [(x, -1.6, 0.3), (x, -1.6, 2.9)], 0.045, 6, 1)
rbox('glow_warm', (0.3, 0.12, 0.12), (0, -0.12, 2.72), 0.01)
finish('porch')


# вход в школу: ступени, навес на колоннах, стеклянные двери, доска для вывески и флагшток
for i in range(3):
    rbox('concrete', (11 - i * 0.6, 4.6 - i * 0.6, 0.16), (0, -2.3 + i * 0.3, 0.08 + i * 0.16), 0.01)
rbox('white', (9.6, 3.9, 0.36), (0, -1.95, 4.0), 0.03)
rbox('snow', (9.5, 3.8, 0.14), (0, -1.95, 4.24), 0.05)
for x in (-4.3, -1.6, 1.6, 4.3):
    lathe('white', [(0.24, 0.48), (0.24, 0.6), (0.17, 0.66), (0.17, 3.6), (0.24, 3.82)], (x, -3.4, 0), 12)
rbox('glass', (5.4, 0.12, 2.7), (0, -0.08, 1.9), 0.01)
for x in (-2.7, -1.35, 0, 1.35, 2.7):
    rbox('white', (0.1, 0.18, 2.8), (x, -0.1, 1.9), 0.01)
rbox('white', (5.6, 0.2, 0.14), (0, -0.1, 3.3), 0.01)
rbox('blue', (9.4, 0.14, 1.2), (0, -3.86, 4.9), 0.02)
for x in (-4, 4):
    rbox('metal', (0.08, 0.5, 0.08), (x, -3.6, 4.5), 0)
tube('metal', [(7.4, -4.4, 0), (7.4, -4.4, 9)], (0.07, 0.04), 8, 1)
rbox('play_blue', (0.03, 1.9, 0.95), (7.4, -5.4, 8.4), 0)
ball('play_yellow', 0.2, (7.4, -5.4, 8.42), (0.2, 1, 1), 2)
finish('school_porch')

# камень с названием жилого комплекса у въезда: стенка, клумба, подсветка
rbox('brick', (6.2, 0.55, 1.9), (0, 0, 0.95), 0.04)
rbox('white', (6.5, 0.7, 0.16), (0, 0, 1.96), 0.03)
rbox('snow', (6.4, 0.64, 0.12), (0, 0, 2.08), 0.05)
rbox('dark', (5.6, 0.08, 1.2), (0, -0.3, 1.05), 0.01)
rbox('concrete', (7.4, 1.5, 0.34), (0, -0.9, 0.17), 0.04)
rbox('snow', (7.0, 1.2, 0.16), (0, -0.9, 0.38), 0.07)
for x in (-2.6, 0, 2.6):
    rbox('glow_warm', (0.34, 0.14, 0.1), (x, -1.45, 0.42), 0.01)
for x in (-3.3, 3.3):
    rbox('white', (0.6, 0.7, 2.5), (x, 0, 1.25), 0.03)
    ball('glow_warm', 0.2, (x, 0, 2.72), (1, 1, 1), 2)
finish('estate_stone')


# ---------- прохожие: ноги и руки качает игра, поэтому они разнесены по материалам limb_* ----------
def person(name, skirt=False, hat='scarf', height=1.0, hair=False):
    lathe('tint_coat', [(0.2 if not skirt else 0.27, 0.62 if not skirt else 0.45), (0.2, 0.95), (0.235, 1.3), (0.2, 1.45), (0.08, 1.52)], seg=9)
    lathe('scarf', [(0.1, 1.46), (0.12, 1.5), (0.09, 1.57)], seg=8)
    ball('skin', 0.115, (0, -0.01, 1.66), (0.92, 1, 1.12), 2)
    if hair:
        ball('hair', 0.13, (0, 0.03, 1.67), (1, 0.95, 1.12), 2)
    ball(hat, 0.13, (0, 0.012, 1.73), (1, 1.05, 0.72), 2)
    # нога и рука для каждой стороны; сторона определяется по знаку x
    for s in (-1, 1):
        limb('limb_leg', (s * 0.09, 0, 0.9), (s * 0.095, 0, 0.12), 0.085, 0.055, 6)
        rbox('limb_boot', (0.1, 0.25, 0.12), (s * 0.095, -0.045, 0.07), 0.03)
        limb('tint_arm', (s * 0.22, 0, 1.42), (s * 0.275, -0.03, 0.88), 0.07, 0.05, 6)
        ball('arm_glove', 0.05, (s * 0.277, -0.03, 0.84), sub=1)
    finish(name)
    o = bpy.data.objects[name]
    o.data.transform(Matrix.Scale(height, 4))


person('walker_a', height=1.03)
person('walker_b', skirt=True, hat='snow', height=0.95, hair=True)
person('walker_c', hat='hair', height=1.0)

for o in list(bpy.context.scene.objects):
    print(o.name, sum(len(p.vertices) - 2 for p in o.data.polygons), [m.name for m in o.data.materials])
bpy.ops.export_scene.gltf(filepath=str(OUT), export_format='GLB', export_yup=True, export_apply=True, export_texcoords=False, export_materials='EXPORT', export_animations=False)
