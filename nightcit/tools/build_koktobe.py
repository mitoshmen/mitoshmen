"""Парк на Көк-Төбе: рельеф, здания, аттракционы, телебашня. План — tools/koktobe_plan.py.
python tools/build_koktobe.py out.glb, затем pack_models.mjs. Координаты игры: x — восток, z — юг, y — вверх."""
import json
import math
import random
import sys
from pathlib import Path

import bpy
import bmesh
from mathutils import Matrix, Vector

from kit3d import ball, finish, lathe, mat, move, obj_from, rbox, tube

HERE = Path(__file__).parent
OUT = Path(sys.argv[1]) if len(sys.argv) > 1 else HERE.parent / 'public' / 'models' / 'koktobe.glb'
plan = json.loads((HERE.parent / 'public' / 'koktobe' / 'plan.json').read_text())
more = json.loads((HERE / 'koktobe.json').read_text())
rnd = random.Random(8)
pi = math.pi

for name, *look in [
    ('ground', (232, 238, 248), 0.95), ('plaza', (196, 200, 210), 0.9), ('planks', (150, 104, 66), 0.8), ('snow', (242, 247, 255), 0.6), ('white', (244, 244, 240), 0.45), ('grey', (138, 146, 156), 0.6),
    ('dark', (42, 46, 56), 0.5), ('steel', (176, 184, 194), 0.3, 0.7), ('wood', (142, 92, 54), 0.75), ('wood_dark', (88, 56, 36), 0.8), ('stone', (150, 142, 132), 0.9), ('red', (206, 38, 44), 0.4), ('blue', (32, 104, 190), 0.4),
    ('yellow', (246, 186, 36), 0.4), ('green', (54, 150, 84), 0.5), ('orange', (240, 120, 36), 0.45), ('teal', (24, 164, 172), 0.4), ('pink', (238, 96, 140), 0.45), ('violet', (118, 78, 196), 0.45), ('bronze', (128, 84, 44), 0.4, 0.65),
    ('gold', (232, 178, 70), 0.28, 0.85), ('granite', (90, 92, 100), 0.55), ('rubber', (28, 28, 32), 0.9), ('brick', (164, 88, 62), 0.9), ('cloth', (238, 230, 212), 0.9), ('fur', (226, 214, 192), 0.95), ('fur_dark', (112, 82, 60), 0.95), ('horn', (146, 124, 96), 0.7),
    ('needle', (34, 88, 62), 0.9), ('bark', (84, 62, 48), 0.95), ('twig', (112, 96, 88), 0.95), ('skin', (232, 178, 146), 0.6), ('rock', (178, 152, 122), 0.95), ('rock_b', (150, 124, 98), 0.95),
]:
    mat(name, *look)
for name, color, power in [('glow_warm', (255, 208, 130), 2.2), ('glow_white', (240, 246, 255), 2.2), ('glow_red', (255, 60, 60), 2.4), ('glow_blue', (70, 170, 255), 2.4), ('glow_pink', (255, 90, 180), 2.4), ('glow_green', (90, 240, 140), 2.2), ('glow_window', (255, 214, 150), 1.1)]:
    mat(name, color, 0.5, 0, power)
mat('glass', (120, 170, 196), 0.06, 0.1, 0, 0.32)
mat('pane', (34, 52, 72), 0.08, 0.3)
mat('water', (150, 206, 236), 0.08, 0.1, 0, 0.7)

G = lambda x, z, y=0: (x, -z, y)


def smooth(t):
    t = max(0, min(1, t))
    return t * t * (3 - 2 * t)


RISE = plan['rise']
walk = lambda z: RISE[2] * smooth((z - RISE[0]) / (RISE[1] - RISE[0]))


def bx(m, x1, z1, x2, z2, y0, y1, r=0.02):
    return rbox(m, (abs(x2 - x1), abs(z2 - z1), y1 - y0), G((x1 + x2) / 2, (z1 + z2) / 2, (y0 + y1) / 2), r)


def pole(m, x, z, y0, y1, r, seg=10):
    return lathe(m, [(r, y0), (r, y1)], G(x, z), seg)


def line(m, pts, r, seg=6, n=1):
    return tube(m, [G(*p) for p in pts], r, seg, n)


def text(words, m, x, z, y, size, ry=0.0, depth=0.06):
    curve = bpy.data.curves.new('t', 'FONT')
    curve.body, curve.size, curve.extrude, curve.resolution_u = words, size, depth, 3
    curve.align_x, curve.align_y = 'CENTER', 'CENTER'
    o = bpy.data.objects.new('t', curve)
    bpy.context.collection.objects.link(o)
    bpy.context.view_layer.update()
    me = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    bpy.data.objects.remove(o)
    bm = bmesh.new()
    bm.from_mesh(me)
    return move(obj_from(bm, m, False), G(x, z, y), (pi / 2, 0, ry))


def face(m, *pts):
    bm = bmesh.new()
    bm.faces.new([bm.verts.new(G(*p)) for p in pts])
    return obj_from(bm, m, False)


def prism(m, ring, y0, y1):
    """Тело по контуру [(x, z)…]."""
    bm = bmesh.new()
    low, top = ([bm.verts.new(G(x, z, y)) for x, z in ring] for y in (y0, y1))
    n = len(ring)
    for i in range(n):
        bm.faces.new((low[i], low[(i + 1) % n], top[(i + 1) % n], top[i]))
    bm.faces.new(low)
    bm.faces.new(top)
    return obj_from(bm, m, False)


def pitched(m, x1, z1, x2, z2, y, rise, over=0.7, snowy=True, along='z'):
    """Двускатная крыша; along — куда идёт конёк."""
    x1, z1, x2, z2 = x1 - over, z1 - over, x2 + over, z2 + over
    cx, cz = (x1 + x2) / 2, (z1 + z2) / 2
    for t, name in ((0.0, m), (0.16, 'snow') if snowy else (0.0, m)):
        if along == 'z':
            face(name, (x1, z1, y + t), (cx, z1, y + rise + t), (cx, z2, y + rise + t), (x1, z2, y + t))
            face(name, (cx, z1, y + rise + t), (x2, z1, y + t), (x2, z2, y + t), (cx, z2, y + rise + t))
        else:
            face(name, (x1, z1, y + t), (x2, z1, y + t), (x2, cz, y + rise + t), (x1, cz, y + rise + t))
            face(name, (x1, cz, y + rise + t), (x2, cz, y + rise + t), (x2, z2, y + t), (x1, z2, y + t))
    if along == 'z':
        for z in (z1, z2):
            face(m, (x1, z, y), (x2, z, y), (cx, z, y + rise))
            line(m, [(x1, z, y), (cx, z, y + rise)], 0.12, 5)
            line(m, [(x2, z, y), (cx, z, y + rise)], 0.12, 5)
    else:
        for x in (x1, x2):
            face(m, (x, z1, y), (x, z2, y), (x, cz, y + rise))
            line(m, [(x, z1, y), (x, cz, y + rise)], 0.12, 5)
            line(m, [(x, z2, y), (x, cz, y + rise)], 0.12, 5)


def windows(m, axis, at, a, b, y0, y1, n, out):
    """Ряд окон на стене: axis 'x' — стена стоит на x=at и тянется по z."""
    w = (b - a) / n
    for i in range(n):
        p, q = a + i * w + 0.12, a + (i + 1) * w - 0.12
        if axis == 'x':
            bx(m, at, p, at + out * 0.06, q, y0, y1)
            bx('dark', at, p - 0.14, at + out * 0.14, p - 0.02, y0 - 0.1, y1 + 0.1)
            bx('dark', at, p, at + out * 0.12, q, y1, y1 + 0.1)
        else:
            bx(m, p, at, q, at + out * 0.06, y0, y1)
            bx('dark', p - 0.14, at, p - 0.02, at + out * 0.14, y0 - 0.1, y1 + 0.1)
            bx('dark', p, at, q, at + out * 0.12, y1, y1 + 0.1)


# ---------- рельеф, мощение, настил ----------
grid, (x0, nx), (z0, nz), step = more['grid'], more['xs'], more['zs'], more['step']
bm = bmesh.new()
rows = [[bm.verts.new(G(x0 + i * step, z0 + k * step, grid[k][i])) for i in range(nx)] for k in range(nz)]
for k in range(nz - 1):
    for i in range(nx - 1):
        bm.faces.new((rows[k][i], rows[k + 1][i], rows[k + 1][i + 1], rows[k][i + 1]))
obj_from(bm, 'ground')
finish('terrain')
bm = bmesh.new()
for t in more['paved']:
    bm.faces.new([bm.verts.new(G(x, z, walk(z) + 0.015)) for x, z in t])
bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=0.005)
obj_from(bm, 'plaza')
finish('paving')
prism('planks', more['deck'], -0.3, 0.05)
finish('deck')


# ---------- ограда: стекло на смотровой, дальше столбики с перилами ----------
edge = plan['plateau']
for a, b in zip(edge, edge[1:] + edge[:1]):
    long = math.dist(a, b)
    glass = min(a[1], b[1]) < -55
    n = max(1, round(long / (2.4 if glass else 3)))
    at = lambda t: (a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t)
    for i in range(n):
        (px, pz), (qx, qz) = at(i / n), at((i + 1) / n)
        if px < -43 and 27 < (pz + qz) / 2 < 51:
            continue  # выезд горки
        py, qy = walk(pz), walk(qz)
        pole('steel' if glass else 'dark', px, pz, py - 0.4, py + 1.15, 0.045, 6)
        line('steel' if glass else 'dark', [(px, pz, py + 1.15), (qx, qz, qy + 1.15)], 0.05, 6)
        if glass:
            face('glass', (px, pz, py + 0.1), (qx, qz, qy + 0.1), (qx, qz, qy + 1.05), (px, pz, py + 1.05))
        else:
            for h in (0.35, 0.75):
                line('dark', [(px, pz, py + h), (qx, qz, qy + h)], 0.025, 5)
finish('fence')

# ---------- верхняя станция канатной дороги ----------
bx('granite', -35, -56.5, -22, -43.5, 0, 0.35)
for x in (-34.4, -22.6):
    for z in (-55.9, -50, -44.1):
        bx('white', x - 0.35, z - 0.35, x + 0.35, z + 0.35, 0.3, 6.6)
bx('dark', -34.8, -44.4, -22.2, -43.9, 0.35, 6.4)
windows('glow_window', 'z', -43.9, -34.2, -22.8, 0.8, 5.6, 6, 1)
bx('pane', -22.6, -55.8, -22.3, -51.6, 0.4, 5.8)
bx('pane', -22.6, -47.4, -22.3, -44.2, 0.4, 5.8)
prism('white', [(-37, -58), (-20.6, -58), (-20.6, -42.2), (-37, -42.2)], 6.4, 7.0)
prism('snow', [(-36.8, -57.8), (-20.8, -57.8), (-20.8, -42.4), (-36.8, -42.4)], 7.0, 7.25)
bx('red', -20.7, -58, -20.45, -42.2, 6.3, 7.1)
bx('glow_warm', -36, -42.3, -21.6, -42.15, 6.3, 6.4)
text('КӨК-ТӨБЕ', 'glow_red', -20.35, -50, 8.2, 1.7, pi / 2, 0.12)
for z in (-56.4, -43.6):
    bx('dark', -20.7, z - 0.1, -20.5, z + 0.1, 7, 9)
lathe('yellow', [(2.3, -0.12), (2.5, -0.12), (2.5, 0.12), (2.3, 0.12)], G(-28.5, -50, 5.4), 28)  # колесо канатки
for i in range(6):
    a = i / 6 * pi
    line('yellow', [(-28.5 + math.cos(a) * 2.4, -50 + math.sin(a) * 2.4, 5.4), (-28.5 - math.cos(a) * 2.4, -50 - math.sin(a) * 2.4, 5.4)], 0.07, 6)
pole('dark', -28.5, -50, 5.2, 6.5, 0.3)
bx('steel', -34, -45.4, -30, -44.6, 0.35, 1.4)
text('ВНИЗ В ГОРОД', 'white', -22.2, -49.5, 4.6, 0.46, pi / 2)
bx('blue', -22.36, -52.2, -22.26, -46.8, 4.2, 5.0)

# ---------- буквы «АЛМАТЫ» и сердце-яблоко ----------
bx('granite', 1, -58.9, 17, -57.7, 0.04, 0.45)
text('АЛМАТЫ', 'red', 10.2, -58.3, 1.45, 2.7, 0, 0.32)
text('АЛМАТЫ', 'glow_white', 10.2, -57.94, 1.45, 2.52, 0, 0.02)
ball('red', 0.95, G(2.6, -58.3, 1.35), (1.05, 0.8, 0.95), 3)
line('bark', [(2.6, -58.3, 2.1), (2.7, -58.3, 2.55)], 0.05)
ball('green', 0.3, G(2.95, -58.3, 2.5), (1.2, 0.3, 0.5), 2)

# ---------- фонтан «Алма»: гранитное яблоко, вода стекает по бокам ----------
lathe('granite', [(3.5, 0), (3.5, 0.55), (3.1, 0.62), (3.0, 0.3)], G(2, -24), 40)
lathe('water', [(3.02, 0.42), (0.01, 0.44)], G(2, -24), 40, caps=False)
lathe('granite', [(1.0, 0.3), (0.7, 0.9), (0.9, 1.15)], G(2, -24), 24)
lathe('red', [(0.25, 1.05), (0.9, 1.15), (1.35, 1.7), (1.5, 2.4), (1.3, 3.0), (0.85, 3.3), (0.35, 3.22), (0.1, 3.0)], G(2, -24), 32)
line('bark', [(2, -24, 3.0), (2.1, -24, 3.5), (2.3, -24, 3.9)], 0.07, 6, 4)
ball('green', 0.5, G(2.75, -24, 3.85), (1.2, 0.5, 0.22), 2)
for i in range(16):
    a = i / 16 * 2 * pi
    ball('glow_blue', 0.09, G(2 + math.cos(a) * 2.75, -24 + math.sin(a) * 2.75, 0.5), sub=1)
lathe('snow', [(3.5, 0.55), (3.45, 0.68), (3.15, 0.66), (3.12, 0.6)], G(2, -24), 40)

# ---------- кафе с террасой ----------
bx('stone', -37.5, -28, -25, -12, 0, 0.5)
bx('wood', -37.2, -27.7, -25.3, -12.3, 0.5, 4.2)
for y in range(8):
    bx('wood_dark', -25.32, -27.7, -25.24, -12.3, 0.8 + y * 0.44, 0.83 + y * 0.44, 0)
windows('glow_window', 'x', -25.24, -27, -21.6, 1.1, 3.2, 3, 1)
windows('glow_window', 'x', -25.24, -18.4, -13, 1.1, 3.2, 3, 1)
bx('dark', -25.4, -21.3, -25.1, -18.7, 0.5, 3.4)  # окно выдачи
bx('glow_warm', -25.2, -21.1, -25.04, -18.9, 1.25, 3.2)
bx('wood_dark', -25.1, -21.4, -24.2, -18.6, 1.0, 1.12)
bx('white', -25.1, -21.3, -24.3, -18.7, 0, 1.0)
for i in range(8):  # полосатый навес
    z = -23 + i * 0.76
    face('red' if i % 2 else 'white', (-25.1, z, 3.7), (-22.9, z, 3.15), (-22.9, z + 0.76, 3.15), (-25.1, z + 0.76, 3.7))
pitched('wood_dark', -37.2, -27.7, -25.3, -12.3, 4.2, 3.1)
text('КАФЕ', 'glow_warm', -24.4, -20, 4.75, 1.1, pi / 2, 0.08)
bx('brick', -34, -16, -32.8, -14.8, 5, 8.6)
for x, z in ((-20, -26.5), (-20, -14), (-15.5, -28.5)):  # столики
    pole('steel', x, z, 0, 0.95, 0.05)
    lathe('wood', [(0.55, 0.95), (0.55, 1.02)], G(x, z), 18)
    lathe('white', [(0.32, 0), (0.32, 0.05)], G(x, z), 14)
    pole('steel', x, z, 1, 2.9, 0.03, 6)
    for i in range(8):
        a, b = i / 8 * 2 * pi, (i + 1) / 8 * 2 * pi
        face('red' if i % 2 else 'cloth', (x + math.cos(a) * 1.5, z + math.sin(a) * 1.5, 2.5), (x + math.cos(b) * 1.5, z + math.sin(b) * 1.5, 2.5), (x, z, 3.0))
    lathe('glow_warm', [(0.06, 1.02), (0.07, 1.16)], G(x, z), 8)
    for a in (0.4, 2.5, 4.6):
        sx, sz = x + math.cos(a) * 1.05, z + math.sin(a) * 1.05
        pole('dark', sx, sz, 0, 0.62, 0.035, 6)
        lathe('wood', [(0.24, 0.62), (0.24, 0.69)], G(sx, sz), 12)

# ---------- ресторан-павильон ----------
ring = [(24, -36), (42, -36), (42, -23.5), (24, -23.5)]
prism('stone', ring, 0, 0.6)
bx('dark', 24.4, -35.6, 41.6, -23.9, 0.6, 8.4)
for y0, y1 in ((0.9, 4.0), (4.9, 8.0)):
    windows('glow_window', 'x', 24.4, -35, -24.5, y0, y1, 5, -1)
    windows('glow_window', 'z', -23.9, 25, 41, y0, y1, 7, 1)
    windows('pane', 'z', -35.6, 25, 41, y0, y1, 7, -1)
bx('white', 23, -37, 43, -22.5, 4.2, 4.7)
bx('white', 22.4, -37.6, 43.6, -21.9, 8.4, 9.0)
bx('snow', 22.6, -37.4, 43.4, -22.1, 9.0, 9.25)
for x in (23.3, 42.7):
    for z in (-36.7, -22.8):
        pole('white', x, z, 0, 8.4, 0.18)
for a, b in (((23.1, -37, 5.7), (23.1, -22.6, 5.7)), ((23.1, -22.6, 5.7), (42.9, -22.6, 5.7))):
    line('steel', [a, b], 0.05)
text('ДАСТАРХАН', 'glow_warm', 22.2, -29.5, 9.9, 1.4, -pi / 2, 0.08)
bx('wood_dark', 24.15, -30.8, 24.4, -28.4, 0.5, 3.4)
bx('gold', 24.05, -29.65, 24.2, -29.55, 1.2, 2.4)


# ---------- бронзовые музыканты у скамейки ----------
def figure(x, z, ry, pose, m='bronze'):
    c, s = math.cos(ry), math.sin(ry)
    p = lambda a, b, y: (x + a * c + b * s, z - a * s + b * c, y)  # a — вправо, b — вперёд
    seat = 0.55 if pose == 'sit' else 0.95
    for k in (-1, 1):
        if pose == 'sit':
            line(m, [p(k * 0.13, 0, seat), p(k * 0.16, 0.48, seat + 0.02)], (0.1, 0.085), 8)
            line(m, [p(k * 0.16, 0.48, seat + 0.02), p(k * 0.16, 0.52, 0.08)], (0.085, 0.06), 8)
            ball(m, 0.09, G(*p(k * 0.16, 0.6, 0.07)), (1, 1.7, 0.7), 1, (0, 0, ry))
        else:
            line(m, [p(k * 0.11, 0, seat), p(k * 0.15, 0.03, 0.08)], (0.1, 0.06), 8)
            ball(m, 0.09, G(*p(k * 0.15, 0.1, 0.07)), (1, 1.7, 0.7), 1, (0, 0, ry))
    line(m, [p(0, 0, seat - 0.05), p(0, 0.02, seat + 0.3), p(0, 0, seat + 0.62)], (0.17, 0.21), 10, 3)
    ball(m, 0.13, G(*p(0, 0.03, seat + 0.86)), (0.92, 1, 1.15), 2)
    ball(m, 0.145, G(*p(0, -0.02, seat + 0.92)), (1, 1.02, 0.85), 2)
    a = seat + 0.32
    if pose == 'drum':
        hands = [(-0.35, 0.42, a), (0.35, 0.42, a)]
    else:
        hands = [(-0.42, 0.3, a + 0.16), (0.12, 0.28, a - 0.06)]
        ball(m, 0.2, G(*p(0.18, 0.2, a - 0.04)), (1.15, 0.35, 0.9), 2, (0, 0, ry))
        line(m, [p(0.1, 0.24, a), p(-0.62, 0.3, a + 0.24)], 0.035, 6)
        ball(m, 0.06, G(*p(-0.66, 0.3, a + 0.25)), (1.5, 0.5, 0.8), 1, (0, 0, ry))
    for k, h in zip((-1, 1), hands):
        elbow = p(k * 0.36, 0.05, seat + 0.32)
        line(m, [p(k * 0.21, 0, seat + 0.56), elbow, p(*h)], (0.07, 0.05), 7, 3)


bx('granite', 11.4, -12.2, 16.8, -8.6, 0, 0.12)
for z in (-10.9, -10.55, -10.2):
    bx('wood', 11.9, z - 0.13, 16.3, z + 0.13, 0.5, 0.56)
bx('wood', 11.9, -11.25, 16.3, -11.15, 0.75, 1.1)
for x in (12.2, 14.1, 16):
    bx('dark', x - 0.05, -11.2, x + 0.05, -10.1, 0.12, 0.5)
figure(12.6, -10.6, 0, 'sit')
figure(15.7, -10.6, 0, 'sit')
figure(11.6, -9.0, 0.5, 'stand')
figure(17.6, -10.2, -0.6, 'stand')
lathe('bronze', [(0.0, 0.5), (0.3, 0.52), (0.3, 0.8), (0.0, 0.82)], G(17.2, -9.3), 16)
finish('north')

# ---------- тир ----------
bx('wood', 28.6, 2.6, 43.4, 17.4, 0, 0.16)
for z0_, z1_ in ((3, 3.2), (16.8, 17)):
    bx('blue', 29, z0_, 43, z1_, 0.1, 4.6)
bx('dark', 42.6, 3, 43, 17, 0.1, 4.6)
pitched('red', 28.4, 2.8, 43.2, 17.2, 4.6, 2.2, 0.5, True, 'x')
bx('white', 28.3, 2.6, 28.6, 17.4, 4.1, 5.0)
text('ТИР', 'glow_red', 28.1, 10, 5.75, 1.5, -pi / 2, 0.1)
for i in range(12):
    ball('glow_warm', 0.09, G(28.2, 3.4 + i * 1.2, 4.1), sub=1)
bx('wood', 28.9, 3.2, 29.9, 16.8, 0.16, 1.05)
bx('wood_dark', 28.7, 3.1, 30.1, 16.9, 1.05, 1.15)
for k, x in enumerate((35.5, 38.6, 41.5)):  # полки для мишеней
    bx('wood', x - 0.15, 3.4, x + 0.15, 16.6, 0.8 + k * 0.95, 0.9 + k * 0.95)
    bx(('red', 'yellow', 'teal')[k], x - 0.2, 3.4, x - 0.14, 16.6, 0.45 + k * 0.95, 0.85 + k * 0.95)
for i in range(5):
    ball(('yellow', 'pink', 'teal', 'orange', 'white')[i], 0.34, G(42.2, 4.4 + i * 2.8, 4.0), (1, 1, 1.1), 2)  # призы

# ---------- скалодром: стена со зацепами смотрит на запад ----------
prism('rock_b', [(33.4, 29.6), (38, 30.4), (38, 38.2), (33.4, 39)], 0, 11.6)
for i in range(4):
    for k in range(6):  # гранёные плиты
        za, zb, ya, yb = 29.8 + i * 2.3, 29.8 + (i + 1) * 2.3, 0.2 + k * 1.9, 0.2 + (k + 1) * 1.9
        o = 0.12 + ((i * 7 + k * 5) % 4) * 0.09
        face('rock' if (i + k) % 2 else 'rock_b', (33.42 - o, za, ya), (33.42 - o * 0.4, zb, ya), (33.42 - o * 0.7, zb, yb))
        face('rock_b' if (i + k) % 2 else 'rock', (33.42 - o, za, ya), (33.42 - o * 0.7, zb, yb), (33.42 - o * 0.3, za, yb))
hue = ('red', 'yellow', 'blue', 'green', 'pink', 'orange')
for i in range(64):
    z, y = rnd.uniform(30.2, 38.4), rnd.uniform(0.8, 11)
    ball(hue[i % 6], rnd.uniform(0.07, 0.13), G(33.2, z, y), (0.8, 1.3, 0.9), 1)
bx('dark', 32.6, 29.6, 38.2, 39, 11.6, 11.9)
bx('snow', 32.7, 29.7, 38.1, 38.9, 11.9, 12.05)
bx('red', 31.0, 30, 33.3, 38.6, 0.02, 0.3, 0.08)
line('steel', [(33.0, 34.3, 11.6), (32.4, 34.3, 11.9), (32.4, 34.3, 11.2)], 0.04)
lathe('gold', [(0.24, 10.75), (0.2, 10.95), (0.08, 11.15), (0.02, 11.2)], G(32.4, 34.3), 16)
text('СКАЛОДРОМ', 'glow_blue', 32.5, 34.3, 12.6, 1.2, -pi / 2, 0.08)
for z in (30, 38.6):
    bx('dark', 32.6, z - 0.06, 32.72, z + 0.06, 11.9, 12.9)

# ---------- «Автодром»: крыша на столбах, борта, гирлянда ----------
bx('granite', -11, 44.4, 15, 61.6, 0, 0.05)
bx('steel', -10.4, 45, 14.4, 61, 0.04, 0.07)
for x1, z1, x2, z2 in ((-11, 44.4, -0.6, 45), (4.6, 44.4, 15, 45), (-11, 61, 15, 61.6), (-11, 45, -10.4, 61), (14.4, 45, 15, 61)):
    bx('yellow', x1, z1, x2, z2, 0.05, 0.62, 0.05)
    bx('rubber', x1 - 0.04, z1 - 0.04, x2 + 0.04, z2 + 0.04, 0.24, 0.44, 0.05)
for x in (-10.7, -2.2, 6.2, 14.7):
    for z in (44.7, 61.3):
        pole('violet', x, z, 0, 4.6, 0.16)
        ball('glow_pink', 0.2, G(x, z, 4.4), sub=1)
bx('violet', -11.6, 43.8, 15.6, 62.2, 4.6, 5.4)
bx('snow', -11.4, 44, 15.4, 62, 5.4, 5.65)
for i in range(26):
    for z in (43.75, 62.25):
        ball(('glow_warm', 'glow_pink', 'glow_blue')[i % 3], 0.1, G(-11 + i * 1.04, z, 4.75), sub=1)
for x in (-6, 2, 10):
    bx('glow_white', x - 1.6, 52.8, x + 1.6, 53.2, 4.5, 4.62)
text('АВТОДРОМ', 'glow_blue', 2, 43.6, 6.2, 1.5, pi, 0.1)

# ---------- ферма: два загона ----------
for x1, z1, x2, z2 in ((22.5, 51.5, 43.6, 51.5), (22.5, 60, 43.6, 60), (22.5, 68.5, 43.6, 68.5), (22.8, 51.5, 22.8, 68.5), (43.6, 51.5, 43.6, 68.5)):
    n = round(math.dist((x1, z1), (x2, z2)) / 2.4)
    for i in range(n + 1):
        x, z = x1 + (x2 - x1) * i / n, z1 + (z2 - z1) * i / n
        bx('wood_dark', x - 0.07, z - 0.07, x + 0.07, z + 0.07, 0, 1.25)
    for y in (0.4, 0.75, 1.1):
        line('wood', [(x1, z1, y), (x2, z2, y)], 0.05, 5)
for z in (52.2, 61):
    bx('wood', 38.6, z, 43.2, z + 4, 0, 2.5)
    bx('dark', 38.5, z + 1, 38.64, z + 3, 0, 1.9)
    pitched('wood_dark', 38.6, z, 43.2, z + 4, 2.5, 1.3, 0.4)
for z in (57.5, 66):
    bx('wood', 25, z - 0.4, 27.6, z + 0.4, 0.3, 0.7)
    bx('yellow', 25.1, z - 0.3, 27.5, z + 0.3, 0.6, 0.78, 0.1)
text('ФЕРМА', 'wood_dark', 22.4, 60, 2.0, 0.8, -pi / 2, 0.06)

# ---------- станция горки ----------
bx('wood', -46.4, 29, -40.5, 51, 0, 0.18)
for z in (30, 36.6, 43.4, 50):
    bx('wood_dark', -41.3, z - 0.12, -41.05, z + 0.12, 0, 3.6)
    bx('wood_dark', -47.8, z - 0.12, -47.55, z + 0.12, -1, 3.6)
pitched('green', -47.6, 29.4, -41, 50.6, 3.5, 1.5, 0.6)
bx('white', -40.5, 36.6, -40.36, 43.4, 3.0, 3.9)
text('ГОРКА', 'glow_green', -40.25, 40, 4.6, 1.15, pi / 2, 0.08)
finish('middle')

# ---------- рельсы на опорах ----------
track = plan['track']
n = len(track)
P = [Vector(G(x, z, y)) for x, y, z in track]
side = []
for i in range(n):
    d = P[(i + 1) % n] - P[i - 1]
    side.append(Vector((d.y, -d.x, 0)).normalized())
for off in (-0.42, 0.42):
    bm = bmesh.new()
    rings = []
    for i in range(n):
        c, s = P[i] + side[i] * off, side[i]
        rings.append([bm.verts.new(c + s * a + Vector((0, 0, b))) for a, b in ((-0.05, -0.05), (0.05, -0.05), (0.05, 0.05), (-0.05, 0.05))])
    for i in range(n):
        for k in range(4):
            bm.faces.new((rings[i][k], rings[i][(k + 1) % 4], rings[(i + 1) % n][(k + 1) % 4], rings[(i + 1) % n][k]))
    obj_from(bm, 'steel')


def land(x, z):
    i, k = (x - x0) / step, (z - z0) / step
    a, b = int(max(0, min(nx - 2, i))), int(max(0, min(nz - 2, k)))
    u, v = i - a, k - b
    return (grid[b][a] * (1 - u) + grid[b][a + 1] * u) * (1 - v) + (grid[b + 1][a] * (1 - u) + grid[b + 1][a + 1] * u) * v


bm = bmesh.new()


def stick(a, b, w):
    d = (b - a).normalized()
    u = d.orthogonal().normalized() * w
    v = d.cross(u)
    ends = [[bm.verts.new(p + u * s + v * t) for s, t in ((-1, -1), (1, -1), (1, 1), (-1, 1))] for p in (a, b)]
    for k in range(4):
        bm.faces.new((ends[0][k], ends[0][(k + 1) % 4], ends[1][(k + 1) % 4], ends[1][k]))


for i in range(n):
    stick(P[i] - side[i] * 0.55 - Vector((0, 0, 0.1)), P[i] + side[i] * 0.55 - Vector((0, 0, 0.1)), 0.04)
    if i % 4 == 0:
        x, z = P[i].x, -P[i].y
        floor = land(x, z)
        if P[i].z - floor > 0.4:
            high = P[i].z - floor
            foot = min(1.6, 0.3 + high * 0.09)
            for k in (-1, 1):
                stick(P[i] + side[i] * 0.45 * k - Vector((0, 0, 0.1)), Vector((x, -z, floor - 0.6)) + side[i] * foot * k, 0.07)
            for h in range(6, int(high), 6):
                w = 0.45 + (foot - 0.45) * h / high
                stick(P[i] - side[i] * w - Vector((0, 0, h)), P[i] + side[i] * w - Vector((0, 0, h)), 0.05)
a, b = plan['lift']
for i in range(a, b):
    stick(P[i] - Vector((0, 0, 0.02)), P[i + 1] - Vector((0, 0, 0.02)), 0.05)
obj_from(bm, 'green')
finish('rails')

# ---------- телебашня: стальной ствол, две корзины, антенна ----------
tx, tz = plan['tower']
base = walk(tz)
T = lambda m, prof, seg=28, caps=True: lathe(m, [(r, y + base) for r, y in prof], G(tx, tz), seg, caps=caps)
T('granite', [(15, -0.2), (15, 0.5)], 40)
T('white', [(9.6, 0.4), (9.6, 7), (9.0, 7.4)], 32)
T('snow', [(10.4, 7.4), (10.4, 7.7), (6, 8.2)], 32)
for i in range(16):
    a = i / 16 * 2 * pi
    if abs(math.sin(a) - 1) > 0.05:
        x, z = tx + math.cos(a) * 9.62, tz - math.sin(a) * 9.62
        move(rbox('glow_window', (2.4, 0.1, 4.4), (0, 0, 0), 0.02), G(x, z, base + 3.6), (0, 0, a + pi / 2))
bx('dark', tx - 3, tz - 10.6, tx + 3, tz - 9, base, base + 4.6)
bx('glass', tx - 2.6, tz - 10.75, tx + 2.6, tz - 10.6, base + 0.4, base + 4)
bx('glow_warm', tx - 3, tz - 10.8, tx + 3, tz - 10.65, base + 4.2, base + 4.5)
text('ТЕЛЕБАШНЯ', 'glow_white', tx, tz - 10.75, base + 5.6, 1.3, pi, 0.08)
T('white', [(7.4, 7), (5.4, 40), (4.6, 100), (4.3, 146)])
for i in range(8):  # рёбра ствола
    a = i / 8 * 2 * pi + 0.2
    line('steel', [(tx + math.cos(a) * r, tz + math.sin(a) * r, base + y) for r, y in ((7.6, 7), (5.6, 40), (4.8, 100), (4.5, 140))], 0.16, 5)
# нижняя корзина: открытая смотровая на 146 м
T('white', [(4.4, 132), (9, 140), (12.4, 144.6), (12.6, 145.6)], 40)
T('dark', [(12.6, 145.6), (12.6, 145.96), (4.4, 146)], 40)
T('pane', [(6.2, 146), (6.2, 149.6)], 28)
for i in range(14):
    a = i / 14 * 2 * pi
    pole('white', tx + math.cos(a) * 6.3, tz + math.sin(a) * 6.3, base + 146, base + 149.6, 0.12, 6)
T('white', [(6.2, 149.6), (8.6, 149.9), (8.6, 150.5), (6, 152.4), (4.2, 156)], 40)
T('glow_warm', [(8.4, 149.86), (6.6, 149.8)], 40, False)
T('steel', [(12.35, 147.18), (12.45, 147.18), (12.45, 147.26), (12.35, 147.26)], 40)
T('glass', [(12.4, 146), (12.4, 147.15)], 40, False)
for i in range(28):
    a = i / 28 * 2 * pi
    pole('steel', tx + math.cos(a) * 12.4, tz + math.sin(a) * 12.4, base + 146, base + 147.2, 0.04, 5)
T('white', [(4.0, 150), (3.4, 252)])
T('white', [(3.4, 240), (7.6, 247), (8.2, 250), (8.2, 256), (6.4, 259), (2.4, 264)], 32)
T('pane', [(8.25, 250.6), (8.25, 255)], 32, False)
for i in range(7):
    T('red' if i % 2 == 0 else 'white', [(2.2 - i * 0.26, 262 + i * 15.6), (1.96 - i * 0.26, 277.6 + i * 15.6)], 12)
for y, r in ((160, 4.4), (264, 3), (371, 0.7)):
    for a in (0, pi / 2, pi, 1.5 * pi):
        ball('glow_red', 0.5, G(tx + math.cos(a) * r, tz + math.sin(a) * r, base + y), sub=1)
finish('tower')

# ---------- опора канатки на склоне и подвесы ----------
for k, m in ((-1, 'yellow'), (1, 'yellow')):
    line(m, [(k * 2.6, 0, -34), (k * 0.7, 0, 0)], (0.45, 0.3), 10)
for y in (-26, -17, -8):
    w = 0.7 + 1.9 * -y / 34
    line('yellow', [(-w, 0, y), (w, 0, y)], 0.14, 6)
line('yellow', [(0, -3.2, 0.4), (0, 3.2, 0.4)], 0.22, 8)
for z in (-3, 3):
    line('dark', [(-1.3, z, 0.75), (1.3, z, 0.75)], 0.12, 6)
finish('pylon')
# кабина: подвешена за начало координат
line('dark', [(0, 0, 0), (0, 0, -2.1)], 0.07)
bx('dark', -0.5, -0.18, 0.5, 0.18, -0.12, 0.12)
bx('red', -1.25, -1.05, 1.25, 1.05, -2.35, -2.1, 0.1)
bx('red', -1.25, -1.05, 1.25, 1.05, -4.5, -3.6, 0.14)
for x in (-1.2, 1.2):
    for z in (-1.0, 1.0):
        bx('white', x - 0.05, z - 0.05, x + 0.05, z + 0.05, -3.6, -2.3)
finish('cabin')
face('glass', (-1.2, -1, -3.6), (1.2, -1, -3.6), (1.2, -1, -2.35), (-1.2, -1, -2.35))
face('glass', (-1.2, 1, -3.6), (1.2, 1, -3.6), (1.2, 1, -2.35), (-1.2, 1, -2.35))
for x in (-1.22, 1.22):
    face('glass', (x, -1, -3.6), (x, 1, -3.6), (x, 1, -2.35), (x, -1, -2.35))
finish('cabin_glass')

# ---------- тележка горки ----------
bx('orange', -0.55, -0.95, 0.55, 0.95, 0.12, 0.34, 0.08)
bx('orange', -0.55, -0.98, 0.55, -0.72, 0.3, 0.95, 0.1)
bx('dark', -0.42, -0.72, 0.42, 0.1, 0.34, 0.46, 0.05)
bx('dark', -0.42, -0.76, 0.42, -0.62, 0.4, 1.1, 0.06)
ball('orange', 0.5, G(0, 0.95, 0.3), (1.1, 0.7, 0.55), 2)
for k in (-1, 1):
    line('dark', [(k * 0.5, 0.1, 0.35), (k * 0.52, 0.2, 0.85)], 0.04)
    ball('red', 0.06, G(k * 0.52, 0.2, 0.9), sub=1)
    for z in (-0.65, 0.65):
        lathe('rubber', [(0.13, -0.05), (0.13, 0.05)], G(k * 0.44, z, 0.1), 12, rot=(0, pi / 2, 0))
finish('cart')

# ---------- машинка автодрома: цвет красит игра ----------
mat('tint', (255, 255, 255), 0.3)
ring = [(math.cos(a) * 0.86 * (1 + 0.06 * math.cos(4 * a)), math.sin(a) * 1.16) for a in (i / 24 * 2 * pi for i in range(24))]
prism('rubber', ring, 0.12, 0.42)
prism('tint', [(x * 0.92, z * 0.92) for x, z in ring], 0.4, 0.62)
ball('tint', 0.6, G(0, 0.42, 0.6), (1.05, 0.95, 0.5), 2)
bx('dark', -0.42, -0.62, 0.42, 0.02, 0.6, 0.72, 0.05)
bx('tint', -0.5, -0.86, 0.5, -0.62, 0.6, 1.2, 0.1)
bx('dark', -0.42, -0.64, 0.42, -0.58, 0.7, 1.12, 0.03)
line('dark', [(0, 0.35, 0.8), (0, 0.16, 1.02)], 0.03)
lathe('dark', [(0.17, -0.02), (0.2, 0), (0.17, 0.02)], G(0, 0.14, 1.04), 14, rot=(-0.7, 0, 0))
for k in (-1, 1):
    ball('glow_white', 0.09, G(k * 0.42, 0.92, 0.62), sub=1)
line('steel', [(0, -0.84, 1.1), (0, -0.9, 4.4)], 0.03, 6)
bx('steel', -0.12, -1.05, 0.12, -0.8, 4.38, 4.46)
finish('bumper')

# ---------- тир: мишени и ружьё ----------
lathe('white', [(0.34, -0.03), (0.34, 0.03)], (0, 0, 0.42), 24, rot=(pi / 2, 0, 0))
for r, m in ((0.27, 'red'), (0.19, 'white'), (0.11, 'red')):
    lathe(m, [(r, -0.012), (r, 0.012)], (0, -0.03 - 0.04 * (0.3 - r), 0.42), 24, rot=(pi / 2, 0, 0))
bx('wood', -0.03, -0.02, 0.03, 0.02, 0, 0.12)
finish('target')
ball('yellow', 0.24, G(0, 0, 0.26), (0.62, 1.25, 0.85), 2)
ball('yellow', 0.14, G(0, 0.26, 0.55), sub=2)
ball('orange', 0.06, G(0, 0.42, 0.53), (1.2, 1.6, 0.5), 1)
ball('yellow', 0.1, G(0, -0.34, 0.36), (0.6, 1.2, 0.7), 1)
for k in (-1, 1):
    ball('dark', 0.022, G(k * 0.1, 0.34, 0.6), sub=1)
finish('duck')
lathe('steel', [(0.22, 0), (0.24, 0.1), (0.22, 0.2), (0.22, 0.42), (0.24, 0.5), (0.2, 0.52)], seg=16)
lathe('teal', [(0.225, 0.18), (0.225, 0.4)], seg=16)
finish('can')
line('steel', [(0, 0.1, 0.02), (0, 1.0, 0.02)], 0.022, 8)
bx('wood', -0.03, -0.25, 0.03, 0.55, -0.06, 0.03, 0.02)
bx('wood', -0.03, -0.72, 0.03, -0.2, -0.2, 0.0, 0.03)
line('dark', [(0, -0.1, -0.05), (0, -0.04, -0.14), (0, 0.04, -0.06)], 0.012, 6, 3)
bx('dark', -0.01, 0.94, 0.01, 0.98, 0.03, 0.08)
finish('rifle')

# ---------- бинокль на стойке: смотрит в +z ----------
pole('grey', 0, 0, 0, 1.25, 0.07)
lathe('grey', [(0.26, 0), (0.26, 0.05), (0.09, 0.12)], seg=16)
ball('blue', 0.26, G(0, 0, 1.5), (1.15, 1.2, 0.95), 2)
for k in (-1, 1):
    line('blue', [(k * 0.12, 0.1, 1.55), (k * 0.12, 0.42, 1.55)], 0.1, 12)
    line('pane', [(k * 0.12, 0.42, 1.55), (k * 0.12, 0.45, 1.55)], 0.085, 12)
    line('dark', [(k * 0.08, -0.2, 1.55), (k * 0.08, -0.34, 1.55)], 0.05, 10)
finish('binocular')

# ---------- подсвеченный зацеп, кружка, ёлка и дерево для леса ----------
ball('glow_green', 0.17, (0, 0, 0), (1.25, 0.8, 1), 2)
finish('hold')
lathe('red', [(0.045, 0), (0.05, 0.12), (0.044, 0.12), (0.04, 0.02)], seg=14)
lathe('wood_dark', [(0.043, 0.1), (0.001, 0.1)], seg=14, caps=False)
tube('red', [(0.05, 0, 0.1), (0.085, 0, 0.08), (0.085, 0, 0.04), (0.05, 0, 0.025)], 0.008, 5, 2)
finish('mug')
for z, r, h in ((0.9, 1.9, 2.7), (2.6, 1.45, 2.4), (4.2, 0.95, 2.4)):
    lathe('needle', [(r, z), (r * 0.42, z + h * 0.55), (0.0, z + h)], seg=7, caps=False)
    lathe('snow', [(r * 0.8, z + 0.42), (r * 0.36, z + h * 0.6 + 0.1), (0.0, z + h + 0.12)], (0.1, 0.12, 0), 6, caps=False)
lathe('bark', [(0.16, -0.5), (0.13, 1.2)], seg=5, caps=False)
finish('fir_far')
line('bark', [(0, 0, -0.5), (0.1, 0, 2.2)], (0.16, 0.12), 5)
for i in range(6):
    a, h = i * 2.4, 1.7 + i * 0.32
    tip = (math.cos(a) * 1.5, math.sin(a) * 1.5, h + 2.0)
    line('twig', [(0.08, 0, h), tip], (0.07, 0.02), 4)
    for b in (-0.6, 0.7):
        m = (tip[0] * 0.5, tip[1] * 0.5, h + 1.0)
        line('twig', [m, (m[0] + math.cos(a + b) * 0.9, m[1] + math.sin(a + b) * 0.9, h + 2.1)], (0.035, 0.012), 3)
finish('tree_far')


# ---------- животные: ноги отдельно не двигаются, игра покачивает целиком ----------
def beast(name, body, legs, head, coat, long=0.62, high=0.75, thick=0.3, neck=0.35, horns=False, wool=False):
    ball(coat, thick, G(0, 0, high), (0.95, long / thick, 0.95), 3)
    if wool:
        for i in range(26):
            a, b = rnd.uniform(0, 2 * pi), rnd.uniform(-0.9, 0.9)
            ball(coat, 0.13, G(math.cos(a) * thick * 0.85, b * long * 0.8, high + math.sin(a) * thick * 0.75), sub=1)
    for x in (-1, 1):
        for z in (-0.62, 0.62):
            line(legs, [(x * thick * 0.55, z * long, high - 0.1), (x * thick * 0.55, z * long, 0.04)], (0.075, 0.045), 6)
            ball('dark', 0.055, G(x * thick * 0.55, z * long + 0.01, 0.035), (1, 1.2, 0.7), 1)
    top = (0, long * 0.95 + neck * 0.3, high + neck)
    line(coat, [(0, long * 0.7, high + 0.05), top], (0.17, 0.11), 8, 3)
    ball(head, 0.14, G(0, top[1] + 0.08, top[2] + 0.04), (0.8, 1.35, 0.9), 2)
    ball(head, 0.085, G(0, top[1] + 0.25, top[2] - 0.02), (0.85, 1.1, 0.8), 2)
    for k in (-1, 1):
        ball('dark', 0.022, G(k * 0.095, top[1] + 0.15, top[2] + 0.09), sub=1)
        ball(head, 0.06, G(k * 0.14, top[1] - 0.02, top[2] + 0.12), (1.5, 0.5, 0.7), 1)
        if horns:
            pts = [(k * (0.07 + math.sin(t * 2.6) * 0.2 * t ** 0.5), top[1] - 0.02 - math.sin(t * 4.4) * 0.17, top[2] + 0.14 + math.sin(t * 3.4) * 0.17 - t * 0.07) for t in (i / 9 for i in range(10))]
            line('horn', pts, (0.06, 0.018), 7, 2)
    ball(coat, 0.07, G(0, -long - 0.02, high + 0.1), (0.7, 1.1, 1), 1)
    finish(name)


beast('ram', None, 'fur_dark', 'fur_dark', 'fur', horns=True, wool=True)
beast('sheep', None, 'dark', 'cloth', 'cloth', wool=True, thick=0.32, neck=0.25, high=0.66)
beast('alpaca', None, 'fur', 'cloth', 'cloth', wool=True, high=0.95, neck=0.85, long=0.55)
beast('goat', None, 'grey', 'white', 'grey', high=0.7, thick=0.24, neck=0.32, horns=False)

bpy.ops.object.select_all(action='DESELECT')
for o in list(bpy.context.scene.objects):
    print(o.name, sum(len(p.vertices) - 2 for p in o.data.polygons), len(o.data.materials))
bpy.ops.export_scene.gltf(filepath=str(OUT), export_format='GLB', export_yup=True, export_apply=True, export_texcoords=False, export_materials='EXPORT', export_animations=False)
