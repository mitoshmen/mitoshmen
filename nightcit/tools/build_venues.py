"""Заведения в Алматы снаружи: клуб, той-холл, библиотека, кинотеатр, игровой зал, парк с катком.
Запуск: python tools/build_venues.py [выход.glb] [имена]. Заправка лежит отдельно: build_venues.py public/models/station.glb station. Фасад смотрит в -Y, размеры участков — в public/js/drive/venues.js.
Материалы: glow_* светятся ночью, dim_* светятся вполсилы (окна), glass отражает небо."""
import math
import random
import sys
from pathlib import Path

import bpy
import bmesh
from mathutils import Matrix, Vector

from kit3d import MATS, PARTS, ball, finish, lathe, mat, obj_from, rbox, tube

OUT = Path(sys.argv[1]) if len(sys.argv) > 1 else Path(__file__).resolve().parent.parent / 'public' / 'models' / 'venues.glb'
rnd = random.Random(5)
for name, color in dict(
    glass=(26, 38, 52), frame=(40, 44, 52), snow=(238, 243, 250), graphite=(38, 40, 48), graphite2=(54, 57, 68), black=(18, 18, 22), stone=(226, 214, 192), stone2=(198, 180, 150),
    marble=(236, 232, 224), gold=(206, 158, 72), wine=(108, 24, 38), white=(232, 234, 238), concrete=(158, 160, 164), wood=(150, 98, 56), wood2=(112, 70, 40), brick=(146, 72, 52), brick2=(124, 58, 42),
    teal=(18, 74, 88), navy=(22, 32, 66), steel=(120, 126, 136), ice=(196, 224, 240), blue=(24, 96, 170), red=(186, 34, 44), carpet=(150, 18, 34), green=(34, 74, 56),
    glow_pink=(255, 60, 170), glow_blue=(60, 140, 255), glow_violet=(150, 80, 255), glow_cyan=(80, 235, 255), glow_gold=(255, 206, 110), glow_warm=(255, 214, 150), glow_white=(240, 246, 255), glow_red=(255, 60, 60), glow_green=(80, 255, 150),
    dim_warm=(255, 190, 110), dim_warm2=(226, 150, 84), dim_cold=(150, 190, 230), dim_violet=(110, 60, 190),
).items():
    mat(name, color, 0.6)


def bx(material, x0, x1, y0, y1, z0, z1, skip=''):
    """Коробка; skip — невидимые грани: b низ, t верх, w сзади, f спереди, l, r."""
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
    return o


def poly(material, points, face=None):
    """Плоский многоугольник; face — куда смотрит."""
    bm = bmesh.new()
    f = bm.faces.new([bm.verts.new(p) for p in points])
    f.normal_update()
    if face is not None and f.normal.dot(Vector(face)) < 0:
        f.normal_flip()
    me = bpy.data.meshes.new('m')
    bm.to_mesh(me)
    bm.free()
    me.materials.append(MATS[material])
    o = bpy.data.objects.new('o', me)
    bpy.context.collection.objects.link(o)
    PARTS.append(o)


def prism(material, outline, y0, y1, skip_caps=False):
    """Контур в плоскости XZ, вытянутый по Y."""
    n = len(outline)
    if not skip_caps:
        poly(material, [(x, y0, z) for x, z in outline], (0, -1, 0))
        poly(material, [(x, y1, z) for x, z in outline], (0, 1, 0))
    bm = bmesh.new()
    a, b = [bm.verts.new((x, y0, z)) for x, z in outline], [bm.verts.new((x, y1, z)) for x, z in outline]
    for i in range(n):
        bm.faces.new((a[i], a[(i + 1) % n], b[(i + 1) % n], b[i]))
    obj_from(bm, material, False)


def letters(words, material, x, y, z, size, back=False, depth=0.09, flat=0):
    curve = bpy.data.curves.new('t', 'FONT')
    curve.body, curve.size, curve.extrude, curve.resolution_u = words, size, depth, 3
    curve.align_x, curve.align_y = 'CENTER', 'CENTER'
    o = bpy.data.objects.new('t', curve)
    bpy.context.collection.objects.link(o)
    bpy.context.view_layer.update()
    me = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    bpy.data.objects.remove(o)
    me.transform(Matrix.Translation((x, y, z)) @ Matrix.Rotation(math.pi if back else 0, 4, 'Z') @ Matrix.Rotation(math.pi / 2, 4, 'X'))
    me.materials.clear()
    me.materials.append(MATS[material])
    out = bpy.data.objects.new('t', me)
    bpy.context.collection.objects.link(out)
    PARTS.append(out)


def glazing(x0, x1, z0, z1, y, nx, nz, frame='frame', lit=('dim_warm', 'dim_warm2'), share=0.5, bar=0.07, out=-1):
    """Витраж из ячеек: часть светится, часть отражает небо. out — куда смотрит (-1 вперёд)."""
    w, h = (x1 - x0) / nx, (z1 - z0) / nz
    for i in range(nx):
        for k in range(nz):
            a, c = x0 + i * w, z0 + k * h
            m = rnd.choice(lit) if rnd.random() < share else 'glass'
            poly(m, [(a, y, c), (a + w, y, c), (a + w, y, c + h), (a, y, c + h)], (0, out, 0))
    for i in range(nx + 1):
        x = x0 + i * w
        bx(frame, x - bar / 2, x + bar / 2, *sorted((y, y + out * 0.12)), z0, z1, 'btw' if out < 0 else 'btf')
    for k in range(nz + 1):
        z = z0 + k * h
        bx(frame, x0, x1, *sorted((y, y + out * 0.1)), z - bar / 2, z + bar / 2, 'lrw' if out < 0 else 'lrf')


def side_glazing(x, y0, y1, z0, z1, ny, nz, out, **kw):
    """То же на боковой стене: строим спереди и поворачиваем."""
    start = len(PARTS)
    glazing(y0, y1, z0, z1, 0, ny, nz, **kw)
    turn = Matrix.Translation((x, 0, 0)) @ (Matrix((((0, -1, 0, 0), (1, 0, 0, 0), (0, 0, 1, 0), (0, 0, 0, 1)))) if out > 0 else Matrix(((0, 1, 0, 0), (1, 0, 0, 0), (0, 0, 1, 0), (0, 0, 0, 1))))
    for o in PARTS[start:]:
        o.data.transform(turn)
        if turn.determinant() < 0:
            o.data.flip_normals()


def doors(x, y, w=3.2, h=2.9, frame='gold', inside='dim_warm'):
    bx(frame, x - w / 2 - 0.18, x - w / 2, y - 0.3, y + 0.1, 0.3, 0.3 + h + 0.18)
    bx(frame, x + w / 2, x + w / 2 + 0.18, y - 0.3, y + 0.1, 0.3, 0.3 + h + 0.18)
    bx(frame, x - w / 2, x + w / 2, y - 0.3, y + 0.1, 0.3 + h, 0.3 + h + 0.18)
    poly(inside, [(x - w / 2, y - 0.02, 0.3), (x + w / 2, y - 0.02, 0.3), (x + w / 2, y - 0.02, 0.3 + h), (x - w / 2, y - 0.02, 0.3 + h)], (0, -1, 0))
    for k in range(3):
        bx(frame, x - w / 2 + (k * w) / 2 - 0.05, x - w / 2 + (k * w) / 2 + 0.05, y - 0.12, y, 0.3, 0.3 + h, 'bt')
    for s in (-1, 1):
        tube(frame, [(x + s * 0.16, y - 0.2, 1.1), (x + s * 0.16, y - 0.2, 2.2)], 0.03, 6, 1)


def steps(x, y, w, n=2, material='concrete', d=0.4):
    for i in range(n):
        bx(material, x - w / 2 - (n - i) * 0.1, x + w / 2 + (n - i) * 0.1, y - (n - i) * d, y, i * 0.15, (i + 1) * 0.15, 'bw')


def roof(x0, x1, y0, y1, z, wall='white', lip=0.7):
    """Плоская кровля с парапетом, снегом и техникой."""
    for a, b, c, d in ((x0, x1, y0, y0 + 0.3), (x0, x1, y1 - 0.3, y1), (x0, x0 + 0.3, y0, y1), (x1 - 0.3, x1, y0, y1)):
        bx(wall, a, b, c, d, z, z + lip, 'b')
        bx('snow', a - 0.06, b + 0.06, c - 0.06, d + 0.06, z + lip, z + lip + 0.12, 'b')
    poly('snow', [(x0, y0, z + 0.18), (x1, y0, z + 0.18), (x1, y1, z + 0.18), (x0, y1, z + 0.18)], (0, 0, 1))
    for i in range(3):
        x, y = x0 + (x1 - x0) * (0.25 + i * 0.25), y0 + (y1 - y0) * 0.68
        bx('steel', x - 1, x + 1, y - 0.7, y + 0.7, z, z + 1.3, 'b')
        lathe('black', [(0.5, 0), (0.5, 0.06)], (x, y, z + 1.3), 12)


def ram_horn(material, x, y, z, k, r=0.045):
    """Қошқар мүйіз — бараньи рога, трубкой."""
    for s in (-1, 1):
        pts = [(0, -0.9), (0.02, -0.2), (0.28, 0.35), (0.72, 0.42), (0.9, 0.05), (0.66, -0.2), (0.46, 0.0), (0.6, 0.12)]
        tube(material, [(x + s * px * k, y, z + pz * k) for px, pz in pts], r, 5, 3)


# ================= клуб: графитовые грани, мансарда со скошенными окнами, неон =================
def club():
    X, F, B = 20, -14, 14  # половина ширины, фасад, тыл
    bx('graphite', -X, X, F, B, 0, 8.4, 'b')
    # мансарда: наклонные стены с окнами
    ring = lambda x, y0, y1, z: [(-x, y0, z), (x, y0, z), (x, y1, z), (-x, y1, z)]
    low, high = ring(X, F, B, 8.4), ring(X - 2.6, F + 2.6, B - 2.6, 13)
    for i in range(4):
        j = (i + 1) % 4
        mid = Vector(low[i]).lerp(Vector(low[j]), 0.5)
        poly('black', [low[i], low[j], high[j], high[i]], (mid.x, mid.y, 6))
    poly('snow', high, (0, 0, 1))
    for i in range(7):
        x = -13.5 + i * 4.5
        at = lambda dx, t, up=0.12: (x + dx, F + 2.6 * t - up * 0.87, 8.4 + 4.6 * t + up * 0.5)
        poly(['dim_violet', 'glass', 'dim_warm'][i % 3], [at(-1.2, 0.2), at(1.2, 0.2), at(1.2, 0.82), at(-1.2, 0.82)], (0, -1, 0.5))
        for s in (-1, 1):
            tube('steel', [at(s * 1.2, 0.18, 0.18), at(s * 1.2, 0.84, 0.18)], 0.07, 4, 1)
        for t in (0.18, 0.84):
            tube('steel', [at(-1.2, t, 0.18), at(1.2, t, 0.18)], 0.07, 4, 1)
    for a, b in ((low[0], low[1]), (low[1], low[2]), (low[3], low[0])):  # светящийся карниз
        tube('glow_pink', [Vector(a) + Vector((0, 0, 0.05)), Vector(b) + Vector((0, 0, 0.05))], 0.1, 6, 1)
    for a, b in ((high[0], high[1]), (high[1], high[2]), (high[3], high[0])):
        tube('glow_blue', [a, b], 0.08, 6, 1)
    # рельеф фасада: треугольные панели
    n = 10
    for i in range(n):
        for k in range(2):
            x0, x1, z0, z1 = -X + i * 4, -X + i * 4 + 4, 4.2 + k * 2.1, 6.3 + k * 2.1
            if abs(x0 + 2) < 7:
                continue
            tip = (x0 + rnd.uniform(1.2, 2.8), F - rnd.uniform(0.35, 0.7), (z0 + z1) / 2)
            c = [(x0, F - 0.02, z0), (x1, F - 0.02, z0), (x1, F - 0.02, z1), (x0, F - 0.02, z1)]
            for j in range(4):
                poly('graphite2' if (i + j + k) % 2 else 'graphite', [c[j], c[(j + 1) % 4], tip], (0, -1, 0))
    for s in (-1, 1):
        glazing(s * 13.5 - 5.6, s * 13.5 + 5.6, 0.5, 3.9, F - 0.05, 6, 1, 'black', ('dim_violet', 'dim_warm2'), 0.7)
        for k in range(9):  # неоновые рёбра
            x = s * (8.2 + k * 1.42)
            tube(('glow_pink', 'glow_violet', 'glow_blue')[k % 3], [(x, F - 0.82, 4.4), (x + s * 0.5, F - 0.82, 8.1)], 0.045, 5, 1)
    # портал: рамы одна в другой
    for k, m in enumerate(('glow_pink', 'glow_violet', 'glow_blue')):
        w, h, y = 6.4 - k * 0.7, 7.6 - k * 0.75, F - 2.4 + k * 0.75
        bx('black', -w - 0.35, -w, y, F, 0, h, 'bw')
        bx('black', w, w + 0.35, y, F, 0, h, 'bw')
        bx('black', -w - 0.35, w + 0.35, y, F, h, h + 0.35, 'w')
        tube(m, [(-w, y - 0.04, 0.1), (-w, y - 0.04, h), (-w + 0.01, y - 0.04, h)], 0.07, 6, 1)
        tube(m, [(-w, y - 0.04, h), (w, y - 0.04, h)], 0.07, 6, 1)
        tube(m, [(w, y - 0.04, 0.1), (w, y - 0.04, h)], 0.07, 6, 1)
    bx('black', -5, 5, F - 0.3, F, 3.6, 6.1, 'bw')
    letters('БХБ', 'glow_pink', -0.0, F - 0.45, 4.85, 2.5)
    doors(0, F, 4.2, 2.9, 'gold', 'dim_violet')
    steps(0, F, 9, 2, 'black', 0.5)
    bx('carpet', -1.5, 1.5, F - 9, F - 1.0, 0, 0.06, 'b')
    for s in (-1, 1):  # столбики с канатом, шары-туи
        for k in range(4):
            y = F - 2.4 - k * 2
            lathe('gold', [(0.2, 0), (0.18, 0.06), (0.04, 0.1), (0.035, 0.95), (0.07, 1.0), (0.0, 1.05)], (s * 1.9, y, 0), 10)
            if k:
                tube('wine', [(s * 1.9, y + 2, 0.9), (s * 1.9, y + 1, 0.62), (s * 1.9, y, 0.9)], 0.035, 5, 5)
        lathe('graphite2', [(0.55, 0), (0.7, 0.9), (0.6, 0.9)], (s * 8.6, F - 1.6, 0), 14)
        ball('green', 0.85, (s * 8.6, F - 1.6, 1.6), sub=2)
        ball('snow', 0.7, (s * 8.6, F - 1.6, 2.1), (1, 1, 0.6), 2)
        # прожекторы на крыше
        lathe('black', [(0.4, 0), (0.45, 1.0), (0.5, 1.05)], (s * 15, F + 3.4, 13), 12, rot=(0.5, s * 0.3, 0))
        lathe('glow_white', [(0.42, 1.06), (0.0, 1.07)], (s * 15, F + 3.4, 13), 12, rot=(0.5, s * 0.3, 0))
        side_glazing(s * (X + 0.04), -8, 8, 4.6, 7.4, 8, 1, s, lit=('dim_violet', 'dim_warm2'), share=0.45, frame='black')
    finish('venue_club')


# ================= Event Bar: тёмный кирпич, арочные окна, латунь, терраса с лампочками =================
def eventbar():
    X, F, B, H = 19, -13, 14, 8.6
    bx('brick2', -X, X, F, B, 0, H, 'b')
    bx('graphite', -X - 0.2, X + 0.2, F - 0.2, B + 0.2, 0, 0.7, 'b')
    for z0, z1, out in ((4.75, 5.0, 0.14), (H - 0.5, H - 0.25, 0.18), (H - 0.25, H + 0.05, 0.34)):  # кирпичные пояса
        bx('graphite2', -X - out, X + out, F - out, B + out, z0, z1)
    roof(-X, X, F, B, H, 'graphite2', 1.0)

    def window(x, y, w, z0, z1, m, arch=True):
        r, n = w / 2, 12
        top = z1 - r if arch else z1
        curve = [(x + math.cos(math.pi * i / n) * r, top + math.sin(math.pi * i / n) * r) for i in range(n + 1)] if arch else [(x + r, z1), (x - r, z1)]
        poly(m, [(x + r, y - 0.03, z0), *[(a, y - 0.03, b) for a, b in curve], (x - r, y - 0.03, z0)], (0, -1, 0))
        for (a, b), (c, d) in zip([(x + r, z0), *curve], [*curve, (x - r, z0)]):  # откос и латунная кромка
            tube('gold', [(a, y - 0.1, b), (c, y - 0.1, d)], 0.05, 4, 1)
        for k in range(1, 4):
            bx('black', x - r + k * w / 4 - 0.03, x - r + k * w / 4 + 0.03, y - 0.1, y - 0.02, z0, top + (r * (0.8 if k != 2 else 0.97) if arch else 0), 'btw')
        for k in range(1, 3 + int(z1 - z0 > 3)):
            z = z0 + (top - z0) * k / (3 if z1 - z0 > 3 else 2)
            bx('black', x - r, x + r, y - 0.1, y - 0.02, z - 0.03, z + 0.03, 'lrw')
        bx('stone2', x - r - 0.15, x + r + 0.15, y - 0.3, y, z0 - 0.18, z0)

    for s in (-1, 1):
        for k in range(3):
            x = s * (7.2 + k * 4.5)
            window(x, F, 3.1, 0.95, 4.45, ('dim_warm', 'dim_warm2')[k % 2])
            window(x, F, 2.4, 5.5, 7.7, ('dim_warm2', 'glass', 'dim_warm')[k], False)
            if k < 2:  # кирпичные пилястры и бра
                bx('brick', x + s * 2.25 - 0.32, x + s * 2.25 + 0.32, F - 0.22, F, 0.7, 4.75, 'bw')
                lathe('gold', [(0.05, 0), (0.17, 0.1), (0.17, 0.5), (0.05, 0.6)], (x + s * 2.25, F - 0.42, 2.7), 10)
                lathe('glow_gold', [(0.13, 0.11), (0.19, 0.3), (0.13, 0.49)], (x + s * 2.25, F - 0.42, 2.7), 10)
            for z, w in ((4.42, 3.6),):  # маркизы над окнами
                poly('green', [(x - w / 2, F - 0.02, z + 0.3), (x + w / 2, F - 0.02, z + 0.3), (x + w / 2, F - 1.1, z - 0.25), (x - w / 2, F - 1.1, z - 0.25)], (0, -0.4, 1))
                poly('green', [(x - w / 2, F - 1.1, z - 0.5), (x + w / 2, F - 1.1, z - 0.5), (x + w / 2, F - 1.1, z - 0.25), (x - w / 2, F - 1.1, z - 0.25)], (0, -1, 0))
        for k in range(5):  # боковые окна
            start = len(PARTS)
            window(0, 0, 2.6, 0.95, 4.3, 'dim_warm2' if k % 2 else 'glass')
            window(0, 0, 2.2, 5.5, 7.7, 'glass' if k % 2 else 'dim_warm2', False)
            turn = Matrix.Translation((s * X, F + 3.4 + k * 5, 0)) @ Matrix.Rotation(s * math.pi / 2, 4, 'Z')
            for o in PARTS[start:]:
                o.data.transform(turn)
    # вход: чёрный портал, латунный козырёк с лампочками, вывеска
    P = F - 1.2
    bx('black', -4.4, 4.4, P, F, 0, 7.9, 'bw')
    for s in (-1, 1):
        for k in range(5):
            tube('gold', [(s * (2.6 + k * 0.4), P - 0.04, 0.3), (s * (2.6 + k * 0.4), P - 0.04, 4.6)], 0.035, 4, 1)
    bx('gold', -4.7, 4.7, P - 2.6, P, 4.7, 4.95)
    bx('black', -4.6, 4.6, P - 2.5, P, 4.62, 4.7)
    for i in range(12):
        for k in range(3):
            ball('glow_gold', 0.07, (-4.1 + i * 0.745, P - 0.5 - k * 0.8, 4.58), sub=1)
    for i in range(25):
        ball('glow_gold', 0.08, (-4.6 + i * 0.383, P - 2.66, 4.83), sub=1)
    letters('EVENT', 'glow_gold', 0, P - 0.12, 6.95, 1.55)
    letters('BAR', 'glow_gold', 0, P - 0.12, 5.75, 1.0)
    for s in (-1, 1):
        tube('glow_gold', [(s * 1.35, P - 0.08, 5.75), (s * 3.6, P - 0.08, 5.75)], 0.045, 5, 1)
    doors(0, P, 3.4, 3.1, 'gold', 'dim_warm')
    steps(0, P, 9.2, 2, 'graphite2', 0.5)
    bx('green', -1.4, 1.4, P - 8, P - 1.0, 0, 0.05, 'b')
    for s in (-1, 1):
        for k in range(3):
            y = P - 2.4 - k * 2
            lathe('gold', [(0.2, 0), (0.18, 0.06), (0.04, 0.1), (0.035, 0.95), (0.07, 1.0), (0.0, 1.05)], (s * 1.8, y, 0), 10)
            if k:
                tube('green', [(s * 1.8, y + 2, 0.9), (s * 1.8, y + 1, 0.62), (s * 1.8, y, 0.9)], 0.035, 5, 5)
        lathe('gold', [(0.5, 0), (0.62, 0.8), (0.52, 0.8)], (s * 5.6, P - 1.3, 0), 14)
        lathe('green', [(0.5, 0.8), (0.46, 1.6), (0.03, 3.0)], (s * 5.6, P - 1.3, 0), 10)
        for t in range(9):
            a = t * 2.1
            ball('glow_warm', 0.045, (s * 5.6 + math.cos(a) * (0.5 - t * 0.045), P - 1.3 + math.sin(a) * (0.5 - t * 0.045), 1.0 + t * 0.21), sub=1)
    # терраса на крыше: перголы, гирлянды, силуэты столов
    for x in (-15, -7.5, 0, 7.5, 15):
        for y in (F + 1.2, F + 9):
            bx('wood2', x - 0.11, x + 0.11, y - 0.11, y + 0.11, H, H + 3.3, 'b')
        bx('wood2', x - 0.09, x + 0.09, F + 0.6, F + 9.6, H + 3.3, H + 3.5)
    for y in (F + 1.2, F + 5.1, F + 9):
        bx('wood2', -15.6, 15.6, y - 0.08, y + 0.08, H + 3.5, H + 3.68)
        for k in range(4):
            x0 = -15 + k * 7.5
            pts = [(x0 + u * 7.5, y, H + 3.4 - math.sin(u * math.pi) * 0.75) for u in (0, 0.2, 0.4, 0.6, 0.8, 1)]
            tube('black', pts, 0.018, 4, 2)
            for u in range(1, 10):
                ball('glow_gold', 0.09, (x0 + u * 0.75, y, H + 3.32 - math.sin(u / 10 * math.pi) * 0.75), sub=1)
    for x in (-11, -3.7, 3.7, 11):
        lathe('wood', [(0.7, 0.72), (0.7, 0.78)], (x, F + 5, H), 14)
        lathe('black', [(0.3, 0.18), (0.05, 0.25), (0.05, 0.72)], (x, F + 5, H), 8)
        lathe('glow_warm', [(0.09, 0.8), (0.06, 1.05)], (x, F + 5, H), 8)
    finish('venue_eventbar')


# ================= той-холл: светлый камень, высокие арки, золотой орнамент =================
def hall():
    X, F, B, H = 23, -14, 16, 11
    bx('stone', -X, X, F, B, 0, H, 'b')
    bx('stone2', -X - 0.15, X + 0.15, F - 0.15, B + 0.15, 0, 0.9, 'b')
    # центральный объём выше и вперёд
    P = F - 3
    bx('marble', -10, 10, P, F, 0, H + 2.4, 'bw')
    bx('stone', -10, 10, F, F + 14, H, H + 2.4, 'b')
    for z0, z1, out in ((H - 0.35, H, 0.25), (H, H + 0.3, 0.45)):
        bx('marble', -X - out, X + out, F - out, B + out, z0, z1)
    bx('marble', -10.4, 10.4, P - 0.4, F + 14.2, H + 2.4, H + 2.8)
    bx('gold', -10.45, 10.45, P - 0.45, P - 0.4, H + 2.35, H + 2.5)

    def arch(x, y, w, z0, z1, m='dim_warm', out=0.28):
        r, n = w / 2, 14
        top = z1 - r
        curve = [(x + math.cos(math.pi * i / n) * r, top + math.sin(math.pi * i / n) * r) for i in range(n + 1)]
        poly(m, [(x + r, y - 0.03, z0), *[(a, y - 0.03, b) for a, b in curve], (x - r, y - 0.03, z0)], (0, -1, 0))
        ring = [(x + r, y - out, z0), *[(a, y - out, b) for a, b in curve], (x - r, y - out, z0)]
        for a, b in zip(ring, ring[1:]):  # наличник
            a, b = Vector(a), Vector(b)
            c = Vector((x, y - out, top))
            grow = lambda p: p + ((Vector((p.x, p.y, max(p.z, top))) - c).normalized() if p.z >= top else Vector((math.copysign(1, p.x - x), 0, 0))) * 0.32
            poly('marble', [a, b, grow(b), grow(a)], (0, -1, 0))
            back = Vector((0, out, 0))
            poly('gold', [a, b, b + back, a + back], c + Vector((0, 0, -1)) - a)
        for dx in (-w / 6, w / 6):
            bx('gold', x + dx - 0.035, x + dx + 0.035, y - 0.1, y, z0, z1 - 0.5, 'btw')
        for z in (z0 + (z1 - z0) * 0.32, top):
            bx('gold', x - r, x + r, y - 0.1, y, z - 0.035, z + 0.035, 'lrw')
        lathe('glow_gold', [(0.0, 0), (0.5, 0.25), (0.62, 0.4), (0.2, 0.75), (0.02, 1.4)], (x, y - 0.1, top - 1.2), 8)  # люстра за стеклом

    for s in (-1, 1):
        for k in range(3):
            arch(s * (12.6 + k * 3.7), F, 2.7, 1.0, 9.0, 'dim_warm' if k % 2 else 'dim_warm2')
        for k in range(4):  # пилястры
            x = s * (10.75 + k * 3.72)
            bx('marble', x - 0.36, x + 0.36, F - 0.4, F, 0.9, H - 0.35, 'bw')
            bx('gold', x - 0.44, x + 0.44, F - 0.48, F, H - 1.0, H - 0.75, 'w')
        for k in range(5):  # бока
            start = len(PARTS)
            arch(0, 0, 2.7, 1.0, 9.0, 'dim_warm2' if k % 2 else 'glass')
            turn = Matrix.Translation((s * X, F + 4 + k * 5.4, 0)) @ Matrix.Rotation(s * math.pi / 2, 4, 'Z')
            for o in PARTS[start:]:
                o.data.transform(turn)
    for k in (-1, 0, 1):
        arch(k * 5.8, P, 4.3 if k == 0 else 3.6, 0.45 if k == 0 else 1.0, 9.9 if k == 0 else 9.0, 'dim_warm', 0.4)
    for x in (-9.1, -3.0, 3.0, 9.1):  # колонны
        lathe('marble', [(0.62, 0.3), (0.62, 0.7), (0.46, 0.85), (0.42, 9.6), (0.6, 9.9), (0.6, 10.2)], (x, P - 1.9, 0), 20)
        lathe('gold', [(0.5, 9.3), (0.55, 9.45), (0.5, 9.6)], (x, P - 1.9, 0), 20)
    bx('marble', -10.2, 10.2, P - 2.7, P, 10.2, 11.2)
    bx('snow', -10.1, 10.1, P - 2.6, P, 11.2, 11.38, 'b')
    for i in range(13):
        ram_horn('gold', -8.7 + i * 1.45, P - 2.75, 10.7, 0.36, 0.035)
    # шанырак — круг юрты с перекрестьем и лучами, над входом
    z, y = H + 1.35, P - 0.12
    for r, t in ((1.0, 0.1), (0.72, 0.05)):
        tube('glow_gold', [(math.cos(a) * r, y, z + math.sin(a) * r) for a in (i / 24 * math.tau for i in range(25))], t, 6, 1)
    for a in (-0.35, 0, 0.35):
        for flip in (0, math.pi / 2):
            tube('gold', [(math.cos(flip) * u - math.sin(flip) * a, y, z + math.sin(flip) * u + math.cos(flip) * a) for u in (-0.72, 0, 0.72)], 0.03, 5, 1)
    letters('ТОЙХАНА', 'glow_gold', -5.4, y, z, 1.25)
    letters('ШАҢЫРАҚ', 'glow_gold', 5.4, y, z, 1.25)
    doors(0, P - 0.35, 3.4, 3.4)
    steps(0, P - 2.8, 20.5, 2, 'marble', 0.45)
    bx('marble', -10.2, 10.2, P - 2.8, P, 0, 0.3, 'b')
    bx('carpet', -1.7, 1.7, P - 8, P - 0.3, 0.3, 0.34, 'b')
    bx('carpet', -1.7, 1.7, P - 9, P - 3.6, 0, 0.05, 'b')
    for s in (-1, 1):
        lathe('marble', [(0.7, 0), (0.7, 0.5), (0.3, 0.7), (0.3, 1.1), (0.75, 1.5), (0.66, 1.5)], (s * 11.8, P - 2.2, 0), 16)
        ball('glow_gold', 0.42, (s * 11.8, P - 2.2, 1.95), sub=2)
        for k in range(3):
            lathe('stone2', [(0.5, 0), (0.62, 0.7), (0.5, 0.7)], (s * (14.5 + k * 3.7), F - 1.3, 0), 12)
            lathe('green', [(0.5, 0.7), (0.42, 1.5), (0.03, 2.8)], (s * (14.5 + k * 3.7), F - 1.3, 0), 9)
            lathe('snow', [(0.3, 1.9), (0.03, 2.86)], (s * (14.5 + k * 3.7), F - 1.3, 0.03), 9)
    roof(-X, X, F, B, H + 0.1, 'marble', 0.8)
    poly('snow', [(-10, P, H + 2.95), (10, P, H + 2.95), (10, F + 14, H + 2.95), (-10, F + 14, H + 2.95)], (0, 0, 1))
    finish('venue_hall')


# ================= библиотека: раскрытая книга на стеклянном зале =================
def library():
    X, F, B, H = 21, -13, 15, 9
    bx('concrete', -X, X, F + 0.4, B, 0, H, 'b')
    glazing(-X + 0.6, X - 0.6, 0.45, H - 0.3, F, 28, 3, 'frame', ('dim_warm', 'dim_warm2'), 0.68)
    for s in (-1, 1):
        bx('white', *sorted((s * (X - 0.6), s * X)), F - 0.4, F + 0.5, 0, H, 'b')
        side_glazing(s * (X + 0.03), F + 2, B - 3, 1, H - 0.8, 10, 2, s, share=0.5)
    # книжные полки во всю высоту за стеклом
    colors = ('red', 'navy', 'wood', 'green', 'wine', 'stone2', 'blue', 'white')
    for zone in (-1, 1):
        for shelf in range(5):
            z = 0.9 + shelf * 1.55
            x = zone * 5.4 if zone > 0 else -19
            end = 19 if zone > 0 else -5.4
            bx('wood2', x, end, F - 0.32, F - 0.02, z - 0.1, z, 'w')
            while x < end - 0.4:
                w, h = rnd.uniform(0.14, 0.3), rnd.uniform(0.75, 1.25)
                if rnd.random() < 0.86:
                    bx(rnd.choice(colors), x, x + w, F - 0.28, F - 0.05, z, z + h, 'bw')
                x += w + 0.03
    # крыша — страницы раскрытой книги, выгнутые вверх к краям
    for layer, (m, lift, over) in enumerate((('white', 0.0, 2.6), ('stone', 0.22, 2.3), ('white', 0.42, 2.0), ('snow', 0.62, 2.3))):
        for s in (-1, 1):
            top = [(s * (X + over) * t, H + 0.35 + lift + 3.4 * math.sin(min(1, t * 1.15) * math.pi / 2) - 0.7 * t * t) for t in (i / 12 for i in range(13))]
            outline = top + [(x, z - 0.2) for x, z in reversed(top)]
            prism(m, outline, F - 3.4 + layer * 0.14, B + 0.6 - layer * 0.14)
    for s in (-1, 1):  # стекло под страницами
        pts = [(s * X * t, H + 0.3 + 3.4 * math.sin(min(1, t * 1.0) * math.pi / 2) - 0.6 * t * t) for t in (i / 10 for i in range(11))]
        for (a, za), (b, zb) in zip(pts, pts[1:]):
            poly('dim_warm' if rnd.random() < 0.6 else 'glass', [(a, F, H - 0.2), (b, F, H - 0.2), (b, F, zb), (a, F, za)], (0, -1, 0))
            bx('white', a - 0.06, a + 0.06, F - 0.25, F, H - 0.2, za, 'btw')
    tube('gold', [(0, F - 3.5, H - 0.6), (0, F - 3.5, H + 1.0)], 0.12, 8, 1)  # корешок
    for x in (-17, -9, 9, 17):
        tube('white', [(x, F - 2.6, 0.2), (x * 1.04, F - 2.9, H + 1.6)], 0.2, 10, 2)
    bx('navy', -8.6, 8.6, F - 1.4, F - 1.1, H - 2.5, H - 0.7)
    letters('КІТАПХАНА', 'glow_warm', 0, F - 1.5, H - 1.6, 1.75)
    doors(0, F - 0.4, 3.6, 3.0, 'gold')
    steps(0, F, 42, 3, 'concrete', 0.55)
    for s in (-1, 1):  # лавки-книги и ели
        for k, m in enumerate(('navy', 'wine', 'green')):
            bx(m, s * 12 - 1.4 + k * 0.1, s * 12 + 1.4 - k * 0.1, F - 5.6, F - 4.7, k * 0.17, k * 0.17 + 0.05)
            bx('white', s * 12 - 1.36 + k * 0.1, s * 12 + 1.32 - k * 0.1, F - 5.56, F - 4.72, k * 0.17 + 0.05, k * 0.17 + 0.17)
    # Абай: бронзовый бюст на постаменте
    lathe('stone2', [(0.9, 0), (0.9, 0.2), (0.6, 0.3), (0.55, 1.9), (0.7, 2.0)], (7, F - 5, 0), 4)
    lathe('gold', [(0.1, 2.0), (0.62, 2.12), (0.55, 2.5), (0.18, 2.78), (0.16, 2.9)], (7, F - 5, 0), 14)
    ball('gold', 0.3, (7, F - 5.03, 3.12), (0.9, 1, 1.15), 2)
    lathe('gold', [(0.33, 3.2), (0.31, 3.4), (0.16, 3.62), (0.0, 3.68)], (7, F - 5, 0), 14)
    finish('venue_library')


# ================= кинотеатр: изогнутый экран-фасад и козырёк с лампочками =================
def cinema():
    X, F, B, H = 21, -14, 17, 13
    bx('graphite', -X, X, F + 4, B, 0, H, 'b')
    roof(-X, X, F + 4, B, H, 'graphite', 0.6)
    # дуга фасада
    N = 28
    arc = [(-X + 2 * X * i / N, F + 4 - 4.4 * math.sin(math.pi * i / N) ** 0.8) for i in range(N + 1)]
    for i, ((xa, ya), (xb, yb)) in enumerate(zip(arc, arc[1:])):
        out = Vector((yb - ya, -(xb - xa), 0))
        lit = 'dim_warm' if rnd.random() < 0.7 else 'dim_warm2'
        poly(lit, [(xa, ya, 0.4), (xb, yb, 0.4), (xb, yb, 5), (xa, ya, 5)], out)
        poly('wine' if i % 2 else 'black', [(xa, ya, 5), (xb, yb, 5), (xb, yb, H + 1.4), (xa, ya, H + 1.4)], out)
        for z in (0.4, 2.7, 5):
            tube('frame', [(xa, ya - 0.03, z), (xb, yb - 0.03, z)], 0.06, 4, 1)
        tube('frame', [(xa, ya - 0.05, 0.4), (xa, ya - 0.05, 5)], 0.05, 4, 1)
        tube('glow_gold' if i % 2 else 'glow_red', [(xa, ya - 0.12, 5.4), (xa, ya - 0.12, H + 1.2)], 0.05, 5, 1)
        tube('glow_gold', [(xa, ya - 0.05, H + 1.4), (xb, yb - 0.05, H + 1.4)], 0.09, 5, 1)
        poly('snow', [(xa, ya, H + 1.4), (xb, yb, H + 1.4), (xb, F + 4.4, H + 1.4), (xa, F + 4.4, H + 1.4)], (0, 0, 1))
    # афиши: у каждой свой сюжет из простых фигур
    for k, x in enumerate((-15.2, -10.4, 10.4, 15.2)):
        i = min(range(N + 1), key=lambda n: abs(arc[n][0] - x))
        y = arc[i][1] - 0.75
        bx('black', x - 1.75, x + 1.75, y, y + 0.25, 6.2, 11.4)
        for a in (x - 1.8, x + 1.8):
            tube('glow_warm', [(a, y - 0.03, 6.2), (a, y - 0.03, 11.4)], 0.05, 5, 1)
        base = ('navy', 'wine', 'teal', 'wood2')[k]
        poly(base, [(x - 1.6, y - 0.02, 6.35), (x + 1.6, y - 0.02, 6.35), (x + 1.6, y - 0.02, 11.25), (x - 1.6, y - 0.02, 11.25)], (0, -1, 0))
        disc = lambda m, cx, cz, r, d: poly(m, [(cx + math.cos(a) * r, y - d, cz + math.sin(a) * r) for a in (j / 20 * math.tau for j in range(20))], (0, -1, 0))
        if k == 0:  # степь и луна
            disc('glow_white', x + 0.6, 10, 0.55, 0.03)
            poly('blue', [(x - 1.6, y - 0.04, 6.35), (x + 1.6, y - 0.04, 6.35), (x + 1.6, y - 0.04, 7.9), (x + 0.5, y - 0.04, 8.9), (x - 0.4, y - 0.04, 7.9), (x - 1.0, y - 0.04, 8.5), (x - 1.6, y - 0.04, 7.8)], (0, -1, 0))
        elif k == 1:  # закат и всадник-сопка
            disc('glow_gold', x, 9, 1.1, 0.03)
            poly('black', [(x - 1.6, y - 0.04, 6.35), (x + 1.6, y - 0.04, 6.35), (x + 1.6, y - 0.04, 7.6), (x, y - 0.04, 8.3), (x - 1.6, y - 0.04, 7.4)], (0, -1, 0))
        elif k == 2:  # ракета Байконура
            poly('white', [(x - 0.35, y - 0.04, 7.4), (x + 0.35, y - 0.04, 7.4), (x + 0.35, y - 0.04, 9.6), (x, y - 0.04, 10.5), (x - 0.35, y - 0.04, 9.6)], (0, -1, 0))
            poly('glow_red', [(x - 0.3, y - 0.04, 7.35), (x, y - 0.04, 6.5), (x + 0.3, y - 0.04, 7.35)], (0, -1, 0))
            for q in range(7):
                disc('glow_white', x + rnd.uniform(-1.4, 1.4), rnd.uniform(8, 11), 0.05, 0.03)
        else:  # юрта
            poly('white', [(x - 1.1, y - 0.04, 7.0), (x + 1.1, y - 0.04, 7.0), (x + 1.1, y - 0.04, 8.2), (x + 0.3, y - 0.04, 9.1), (x - 0.3, y - 0.04, 9.1), (x - 1.1, y - 0.04, 8.2)], (0, -1, 0))
            poly('red', [(x - 0.3, y - 0.05, 7.0), (x + 0.3, y - 0.05, 7.0), (x + 0.3, y - 0.05, 8.0), (x - 0.3, y - 0.05, 8.0)], (0, -1, 0))
    # экран с названием
    y = F - 0.9
    bx('black', -7.4, 7.4, y, y + 0.5, 7.4, 12.6)
    letters('КИНО', 'glow_white', 0, y - 0.1, 10.7, 2.9)
    letters('ТЕАТР · VIP', 'glow_red', 0, y - 0.1, 8.4, 1.25)
    for a, b in (((-7.4, 7.4), (7.4, 7.4)), ((-7.4, 12.6), (7.4, 12.6)), ((-7.4, 7.4), (-7.4, 12.6)), ((7.4, 7.4), (7.4, 12.6))):
        tube('glow_gold', [(a[0], y - 0.03, a[1]), (b[0], y - 0.03, b[1])], 0.09, 5, 1)
    # козырёк
    prism('black', [(-9, 5.2), (9, 5.2), (9, 6.4), (-9, 6.4)], F - 5, F + 1)
    bx('snow', -9, 9, F - 5, F + 0.2, 6.4, 6.6, 'b')
    bx('white', -8.8, 8.8, F - 5.06, F - 5, 5.35, 6.25)
    letters('БҮГІН КИНОДА', 'red', 0, F - 5.08, 5.8, 0.85, depth=0.02)
    for i in range(37):
        ball('glow_gold', 0.09, (-9 + i * 0.5, F - 5.08, 5.2), sub=1)
        ball('glow_gold', 0.09, (-9 + i * 0.5, F - 5.08, 6.4), sub=1)
    for i in range(5):
        for k in range(12):
            ball('glow_warm', 0.09, (-8 + k * 1.45, F - 4.3 + i * 1.1, 5.16), sub=1)
    for s in (-1, 1):
        lathe('gold', [(0.32, 0), (0.22, 0.3), (0.2, 5.2)], (s * 7.6, F - 4.2, 0), 14)
    doors(0, F - 0.5, 5, 3.1, 'gold')
    doors(-6.2, F - 0.2, 3, 3.0, 'gold')
    doors(6.2, F - 0.2, 3, 3.0, 'gold')
    steps(0, F - 0.4, 18, 2, 'graphite2', 0.5)
    bx('carpet', -2, 2, F - 9, F - 1.4, 0, 0.05, 'b')
    finish('venue_cinema')


# ================= игровой зал: кирпичный лофт с арочными окнами и большой вывеской =================
def games():
    X, F, B, H = 17, -11, 13, 7.6
    bx('brick', -X, X, F, B, 0, H, 'b')
    for i in range(24):  # швы кладки полосами
        z = 0.35 + i * 0.31
        bx('brick2', -X - 0.015, X + 0.015, F - 0.02, F, z, z + 0.05, 'w')
    for x in (-X, -11.2, -5.4, 5.4, 11.2, X):
        bx('brick2', x - 0.45, x + 0.45, F - 0.35, F, 0, H + 0.6, 'bw')
        bx('snow', x - 0.5, x + 0.5, F - 0.4, F + 0.3, H + 0.6, H + 0.75, 'b')
    for x in (-14.1, -8.3, 8.3, 14.1):
        r, z0, top, n = 1.95, 1.0, 4.2, 12
        curve = [(x + math.cos(math.pi * i / n) * r, top + math.sin(math.pi * i / n) * r * 0.7) for i in range(n + 1)]
        poly('dim_warm' if x < 0 else 'dim_cold', [(x + r, F - 0.03, z0), *[(a, F - 0.03, b) for a, b in curve], (x - r, F - 0.03, z0)], (0, -1, 0))
        tube('black', [(x + r, F - 0.06, z0), *[(a, F - 0.06, b) for a, b in curve], (x - r, F - 0.06, z0), (x + r, F - 0.06, z0)], 0.09, 5, 1)
        for dx in (-1.3, -0.65, 0, 0.65, 1.3):
            bx('black', x + dx - 0.03, x + dx + 0.03, F - 0.09, F, z0, top + 1.2, 'btw')
        for z in (2.0, 3.1, 4.2):
            bx('black', x - r, x + r, F - 0.09, F, z - 0.03, z + 0.03, 'lrw')
        bx('stone2', x - 2.2, x + 2.2, F - 0.3, F, z0 - 0.2, z0, 'w')
        bx('snow', x - 2.15, x + 2.15, F - 0.28, F, z0, z0 + 0.08, 'wb')
    for s in (-1, 1):
        side_glazing(s * (X + 0.03), -7, 9, 1.2, 5.4, 8, 3, s, frame='black', share=0.55)
    roof(-X, X, F, B, H, 'brick2', 0.6)
    # пилообразные фонари крыши, как у старого цеха
    for k in range(3):
        y = -5 + k * 6
        poly('dim_cold', [(-12, y, H), (12, y, H), (12, y, H + 2.2), (-12, y, H + 2.2)], (0, -1, 0))
        poly('snow', [(-12, y, H + 2.2), (12, y, H + 2.2), (12, y + 4.4, H + 0.1), (-12, y + 4.4, H + 0.1)], (0, 0, 1))
        for s in (-12, 12):
            poly('graphite', [(s, y, H), (s, y, H + 2.2), (s, y + 4.4, H)], (s, 0, 0))
        for i in range(9):
            bx('black', -12 + i * 3 - 0.05, -12 + i * 3 + 0.05, y - 0.06, y, H, H + 2.2, 'btw')
    # вход: чёрная рама и вывеска на ферме
    bx('black', -4.6, 4.6, F - 1.6, F, 0, 4.4, 'bw')
    doors(0, F - 1.62, 3.4, 3.0, 'gold', 'dim_cold')
    steps(0, F - 1.6, 6, 2, 'concrete', 0.45)
    for x in (-6, -3, 0, 3, 6):
        tube('black', [(x, F - 1.0, 4.4), (x, F - 1.0, 8.4)], 0.06, 4, 1)
    letters('ОЙЫН ЗАЛЫ', 'glow_cyan', 0, F - 1.25, 6.6, 2.0)
    tube('glow_pink', [(-6.2, F - 1.25, 5.3), (6.2, F - 1.25, 5.3)], 0.06, 5, 1)
    # объёмные знаки: бильярдная пирамида, кости, карта
    for row in range(4):
        for i in range(row + 1):
            m = ('glow_gold', 'blue', 'red', 'glow_violet', 'green', 'wine', 'black', 'glow_cyan', 'white', 'glow_red')[(row * (row + 1) // 2 + i) % 10]
            ball(m, 0.42, (-9.6 + (i - row / 2) * 0.86, F - 0.9, 7.9 + (3 - row) * 0.75 - 1.1), sub=2)
    for (x, z, turn) in ((8.6, 7.2, 0.3), (10.2, 7.6, -0.25)):
        rbox('white', (1.4, 1.4, 1.4), (x, F - 0.9, z), 0.22, 2, rot=(0, turn, 0))
        for dx, dz in ((-0.38, -0.38), (0.38, 0.38), (0, 0), (-0.38, 0.38), (0.38, -0.38))[: 5 if turn > 0 else 3]:
            c, s = math.cos(-turn), math.sin(-turn)
            lathe('black', [(0.13, 0), (0.0, 0.03)], (x + dx * c - dz * s, F - 1.61, z + dx * s + dz * c), 10, rot=(math.pi / 2, 0, 0))
    finish('venue_games')


# ================= парк: арка входа, каток с бортами, гирлянды, прокат =================
def park():
    # площадка 80 на 60: каток в середине
    rx, ry, cy = 26, 15, 6
    oval = lambda r, z, n=56: [(math.copysign(abs(math.cos(a)) ** 0.75, math.cos(a)) * (rx + r), cy + math.copysign(abs(math.sin(a)) ** 0.75, math.sin(a)) * (ry + r), z) for a in (i / n * math.tau for i in range(n))]
    poly('ice', oval(0, 0.12), (0, 0, 1))
    inner, outer = oval(0, 0), oval(0.22, 0)
    for i in range(56):
        a, b, c, d = (Vector(v) for v in (inner[i], inner[(i + 1) % 56], outer[(i + 1) % 56], outer[i]))
        if 41 <= i <= 42:
            continue  # проход на лёд
        up = Vector((0, 0, 1.15))
        poly('white', [d, c, c + up, d + up], d - Vector((0, cy, 0)))
        poly('white', [a, b, b + up, a + up], Vector((0, cy, 0)) - a)
        poly('blue', [d + up * 0.72, c + up * 0.72, c + up * 0.9, d + up * 0.9], d - Vector((0, cy, 0)))
        PARTS[-1].data.transform(Matrix.Translation((d - Vector((0, cy, 0))).normalized() * 0.02))
        poly('blue', [a + up, b + up, c + up, d + up], (0, 0, 1))
    # мачты с гирляндами к центру
    lathe('steel', [(0.22, 0), (0.12, 10)], (0, cy, 0.1), 10)
    ball('glow_gold', 0.5, (0, cy, 10.4), sub=2)
    colors = ('glow_red', 'glow_gold', 'glow_cyan', 'glow_green', 'glow_pink')
    for i in range(12):
        a = i / 12 * math.tau
        x, y = math.cos(a) * (rx + 2), cy + math.sin(a) * (ry + 2)
        lathe('steel', [(0.12, 0), (0.07, 5.4)], (x, y, 0), 8)
        ball('glow_warm', 0.26, (x, y, 5.55), sub=1)
        wire = [Vector((x, y, 5.3)).lerp(Vector((0, cy, 10)), t) - Vector((0, 0, math.sin(t * math.pi) * 1.6)) for t in (k / 14 for k in range(15))]
        tube('black', wire, 0.015, 3, 1)
        for k, p in enumerate(wire[1:-1]):
            ball(colors[(i + k) % 5], 0.11, p, sub=1)
    # ёлка у катка
    for k in range(6):
        lathe('green', [(2.3 - k * 0.36, 0), (0.25, 1.7)], (-33, 14, 0.8 + k * 1.15), 12)
        for j in range(9):
            a = j / 9 * math.tau + k
            ball(colors[(j + k) % 5], 0.12, (-33 + math.cos(a) * (2.25 - k * 0.36), 14 + math.sin(a) * (2.25 - k * 0.36), 0.9 + k * 1.15), sub=1)
        lathe('snow', [(1.5 - k * 0.24, 0), (0.25, 0.95)], (-33, 14, 1.58 + k * 1.15), 12)
    ball('glow_gold', 0.4, (-33, 14, 8.6), sub=1)
    # павильон проката
    bx('wood', 28, 38, 14, 21, 0, 3.4, 'b')
    for i in range(20):
        bx('wood2', 28 + i * 0.5, 28.05 + i * 0.5, 13.97, 14, 0, 3.4, 'w')
    glazing(29, 34.5, 1.0, 2.8, 13.94, 4, 1, 'white', ('dim_warm',), 1)
    prism('graphite', [(27.4, 3.4), (38.6, 3.4), (33, 5.6)], 13.2, 21.8)
    for s, a, b in ((-1, 27.4, 33), (1, 38.6, 33)):
        poly('snow', [(a, 13.1, 3.55), (b, 13.1, 5.78), (b, 21.9, 5.78), (a, 21.9, 3.55)], (0, 0, 1))
    letters('ПРОКАТ', 'glow_cyan', 31.7, 13.7, 3.2, 0.8)
    # арка входа
    for s in (-1, 1):
        for o in (4.2, 6.6):
            lathe('marble', [(0.55, 0), (0.55, 0.6), (0.36, 0.8), (0.33, 6.2), (0.5, 6.5), (0.5, 6.8)], (s * o, -26, 0), 16)
        bx('marble', s * 5.4 - 1.9, s * 5.4 + 1.9, -26.7, -25.3, 6.8, 7.6)
        ram_horn('gold', s * 5.4, -26.75, 7.2, 0.4, 0.04)
        ball('glow_warm', 0.45, (s * 5.4, -26, 8.2), sub=2)
    n = 22
    curve = [(math.cos(math.pi * i / n) * 5.4, 7.6 + math.sin(math.pi * i / n) * 2.6) for i in range(n + 1)]
    for y in (-26.5, -25.5):
        tube('gold', [(x, y, z) for x, z in curve], 0.12, 6, 1)
    for i, (x, z) in enumerate(curve):
        tube('gold', [(x, -26.5, z), (x, -25.5, z)], 0.05, 4, 1)
        ball('glow_gold', 0.13, (x, -26.65, z), sub=1)
    bx('navy', -3.8, 3.8, -26.6, -26.3, 7.5, 9.0)
    letters('ОРТАЛЫҚ САЯБАҚ', 'glow_gold', 0, -26.7, 8.55, 0.82)
    letters('МҰЗ АЙДЫНЫ', 'glow_cyan', 0, -26.7, 7.85, 0.6)
    bx('stone2', -2.4, 2.4, -34, -9.6, 0, 0.05, 'b')
    for s in (-1, 1):  # ограда
        for i in range(10):
            x = s * (8.4 + i * 3)
            bx('concrete', x - 0.15, x + 0.15, -26.15, -25.85, 0, 1.5, 'b')
            if i < 9:
                a, b = sorted((x, x + s * 3))
                for z in (0.3, 1.15):
                    bx('black', a, b, -26.02, -25.98, z, z + 0.05, 'lr')
                for k in range(8):
                    q = a + 0.35 + k * 0.33
                    bx('black', q, q + 0.03, -26.02, -25.99, 0.1, 1.35, 'bt')
        for k in range(3):
            y = -22 + k * 5
            lathe('black', [(0.14, 0), (0.05, 0.3), (0.045, 3.0)], (s * 3.4, y, 0), 8)
            ball('glow_warm', 0.24, (s * 3.4, y, 3.2), sub=2)
    finish('venue_park')


# ---------- заправка: магазин, мойка справа, СТО слева, навес с колонками над площадкой ----------
def station():
    bx('concrete', -20, 20, -7, 7, 0, 0.12, 'b')
    # магазин
    bx('white', -7, 7, -5.6, 6.6, 0.12, 4.3, 'bf')
    bx('graphite', -7, 7, -5.75, -5.5, 3.3, 4.3, 'b')
    glazing(-6.8, -1.4, 0.3, 3.3, -5.6, 4, 1, share=0.95)
    glazing(1.4, 6.8, 0.3, 3.3, -5.6, 4, 1, share=0.95)
    doors(0, -5.6, 2.6, 3.0, 'steel', 'dim_warm')
    roof(-7, 7, -5.6, 6.6, 4.3, 'white')
    letters('ДҮКЕН', 'glow_warm', 0, -5.84, 3.8, 0.72)
    for x in (-5.4, -4.2, 4.4):  # омывайка и дрова у входа
        for k in range(3):
            lathe('blue' if x < 0 else 'red', [(0.13, 0), (0.13, 0.26), (0.05, 0.31), (0.05, 0.34)], (x + k * 0.3, -6.15, 0.12), 10)
    # мойка: два бокса, стеклянные ворота подняты наполовину
    bx('teal', 7.4, 20, -5.6, 6.6, 0.12, 5.2, 'bf')
    bx('teal', 7.4, 20, -5.75, -5.5, 4.0, 5.2, 'b')
    for x in (7.4, 13.45, 19.5):
        bx('teal', x, x + 0.5, -5.7, -5.2, 0.12, 4.0, 'b')
    for x0, x1 in ((7.9, 13.45), (13.95, 19.5)):
        mid = (x0 + x1) / 2
        bx('dim_cold', x0, x1, 6.0, 6.1, 0.12, 4.0, 'b')
        bx('glow_cyan', x0 + 0.4, x1 - 0.4, -4.6, -4.5, 3.8, 3.9)
        bx('glow_cyan', x0 + 0.4, x1 - 0.4, 0.5, 0.6, 3.8, 3.9)
        for k in range(3):
            bx('dim_cold', x0 + 0.08, x1 - 0.08, -5.42, -5.38, 2.75 + k * 0.42, 3.13 + k * 0.42)
        for s, color in ((-1, 'blue'), (1, 'red')):  # щётки-барабаны
            lathe('steel', [(0.08, 0.1), (0.08, 3.4)], (mid + s * 1.95, -2.6, 0.1), 8)
            for k in range(11):
                lathe(color if k % 2 else 'white', [(0.12, 0), (0.56, 0.1), (0.5, 0.2), (0.12, 0.26)], (mid + s * 1.95, -2.6, 0.3 + k * 0.26), 14, 0.1, 9)
        for k in range(9):  # верхняя шторка
            bx('blue' if k % 2 else 'white', mid - 1.5 + k * 0.34, mid - 1.22 + k * 0.34, 0.4, 0.46, 1.5, 3.2)
        bx('steel', x0 + 0.2, x1 - 0.2, 0.36, 0.5, 3.2, 3.34)
    roof(7.4, 20, -5.6, 6.6, 5.2, 'teal')
    letters('ЖУУ · МОЙКА', 'glow_cyan', 13.7, -5.84, 4.6, 0.8)
    # СТО: подъёмник, стеллаж с шинами, инструмент
    bx('graphite2', -20, -7.4, -5.6, 6.6, 0.12, 5.2, 'bf')
    bx('graphite2', -20, -7.4, -5.75, -5.5, 4.0, 5.2, 'b')
    for x in (-20, -13.95, -7.9):
        bx('graphite2', x, x + 0.5, -5.7, -5.2, 0.12, 4.0, 'b')
    for x0, x1 in ((-19.5, -13.95), (-13.45, -7.9)):
        mid = (x0 + x1) / 2
        bx('dim_warm2', x0, x1, 6.0, 6.1, 0.12, 4.0, 'b')
        bx('glow_white', x0 + 0.5, x1 - 0.5, -2.1, -1.95, 3.85, 3.93)
        bx('glow_white', x0 + 0.5, x1 - 0.5, 2.0, 2.15, 3.85, 3.93)
        for k in range(4):
            bx('white', x0 + 0.06, x1 - 0.06, -5.44, -5.38, 3.0 + k * 0.25, 3.22 + k * 0.25)
        for s in (-1, 1):  # подъёмник
            bx('blue', mid + s * 1.75 - 0.15, mid + s * 1.75 + 0.15, -1.2, -0.85, 0.12, 3.5, 'b')
            bx('glow_gold', mid + s * 1.75 - 0.16, mid + s * 1.75 + 0.16, -1.22, -1.2, 1.2, 1.35)
            for y in (-2.0, 0.0):
                bx('red', min(mid + s * 1.65, mid + s * 0.75), max(mid + s * 1.65, mid + s * 0.75), y - 0.07 - 0.0, y + 0.07, 0.3, 0.42)
            bx('red', mid + s * 1.6 - 0.07, mid + s * 1.6 + 0.07, -2.05, 0.05, 0.3, 0.42)
        for row in range(3):  # шины на стеллаже
            bx('steel', mid - 2.2, mid + 0.4, 5.2, 5.9, 0.7 + row * 0.95, 0.76 + row * 0.95)
            for k in range(8):
                tube('black', [(mid - 2.02 + k * 0.3, 5.55 + 0.27 * math.cos(a * math.pi / 5), 1.12 + row * 0.95 + 0.27 * math.sin(a * math.pi / 5)) for a in range(11)], 0.1, 6, 1)
        bx('red', mid + 0.9, mid + 1.9, 5.2, 5.8, 0.3, 1.25, 'b')  # тележка с инструментом
        for k in range(4):
            bx('steel', mid + 0.98, mid + 1.82, 5.16, 5.2, 0.42 + k * 0.21, 0.45 + k * 0.21)
    roof(-20, -7.4, -5.6, 6.6, 5.2, 'graphite2')
    letters('СТО · СЕРВИС', 'glow_gold', -13.7, -5.84, 4.6, 0.8)
    # навес: белый борт с синей и янтарной полосой, светильники снизу
    x0, x1, y0, y1 = -13, 13, -23.4, -10.6
    bx('white', x0, x1, y0, y1, 5.3, 6.35, 'b')
    poly('white', [(x0, y0, 5.3), (x1, y0, 5.3), (x1, y1, 5.3), (x0, y1, 5.3)], (0, 0, -1))
    for a, b, c, d in ((x0 - 0.05, x1 + 0.05, y0 - 0.05, y0), (x0 - 0.05, x1 + 0.05, y1, y1 + 0.05), (x0 - 0.05, x0, y0, y1), (x1, x1 + 0.05, y0, y1)):
        bx('navy', a, b, c, d, 5.42, 6.2)
        bx('glow_gold', a - 0.01, b + 0.01, c - 0.01, d + 0.01, 5.36, 5.46)
    letters('NIGHT OIL', 'glow_white', -6.4, y0 - 0.14, 5.83, 0.82)
    letters('ЖАНАРМАЙ', 'glow_gold', 6.4, y0 - 0.14, 5.83, 0.7)
    letters('NIGHT OIL', 'glow_white', 0, y1 + 0.14, 5.83, 0.82, True)
    poly('snow', [(x0, y0, 6.42), (x1, y0, 6.42), (x1, y1, 6.42), (x0, y1, 6.42)], (0, 0, 1))
    for s in (-1, 1):
        for a, b, c, d in ((x0, x1, min(s * 6.4, s * 6.2) - 17, max(s * 6.4, s * 6.2) - 17), (min(s * 13, s * 12.8), max(s * 13, s * 12.8), y0, y1)):
            bx('snow', a, b, c, d, 6.35, 6.52, 'b')
    for x in (-10.4, -5.2, 0, 5.2, 10.4):
        for y in (-20.6, -13.4):
            bx('glow_white', x - 0.55, x + 0.55, y - 0.3, y + 0.3, 5.24, 5.3)
    # островки, колонки и опоры
    for cx in (-7, 7):
        prism_ = [(cx - 2.6, -17.55), (cx + 2.6, -17.55), (cx + 2.75, -17), (cx + 2.6, -16.45), (cx - 2.6, -16.45), (cx - 2.75, -17)]
        for i, a in enumerate(prism_):
            b = prism_[(i + 1) % 6]
            poly('gold' if i % 2 else 'black', [(*a, 0.05), (*b, 0.05), (*b, 0.24), (*a, 0.24)], ((a[0] + b[0]) / 2 - cx, (a[1] + b[1]) / 2 + 17, 0))
        poly('concrete', [(*p, 0.24) for p in prism_], (0, 0, 1))
        rbox('white', (0.5, 0.5, 5.1), (cx, -17, 2.8), 0.06, 2)
        rbox('navy', (0.54, 0.54, 0.9), (cx, -17, 0.75), 0.06, 2)
        for s in (-1, 1):
            px = cx + s * 1.55
            rbox('white', (0.95, 0.56, 1.75), (px, -17, 1.12), 0.05, 2)
            rbox('navy', (0.99, 0.6, 0.34), (px, -17, 1.98), 0.05, 2)
            for f in (-1, 1):
                bx('glow_blue', px - 0.3, px + 0.3, -17 + f * 0.29 - 0.01, -17 + f * 0.29 + 0.01, 1.42, 1.7)
                for k, color in enumerate(('green', 'red', 'black')):
                    hx = px - 0.3 + k * 0.3
                    rbox(color, (0.12, 0.13, 0.26), (hx, -17 + f * 0.34, 1.12), 0.03, 2)
                    tube('black', [(hx, -17 + f * 0.36, 1.0), (hx + 0.02, -17 + f * 0.46, 0.55), (hx + 0.08, -17 + f * 0.42, 0.42), (hx + 0.13, -17 + f * 0.3, 0.8)], 0.02, 5, 4)
        rbox('red', (0.34, 0.34, 0.8), (cx + 0.62, -17, 0.64), 0.08, 2)
    # стела с ценами
    for s in (-1, 1):
        bx('steel', s * 1.05 - 0.09, s * 1.05 + 0.09, -27.6, -27.4, 0, 7.2, 'b')
    rbox('navy', (2.5, 0.42, 5.6), (0, -27.5, 4.5), 0.08, 2)
    for back in (False, True):
        y = -27.5 + (0.26 if back else -0.26)
        letters('NIGHT', 'glow_white', 0, y, 6.65, 0.58, back, 0.04)
        letters('OIL', 'glow_gold', 0, y, 6.08, 0.58, back, 0.04)
        for k, (kind, price) in enumerate((('АИ-92', '205'), ('АИ-95', '245'), ('ДТ', '295'), ('EV', '90'))):
            z = 5.15 - k * 0.72
            s = -1 if back else 1
            bx('black', -1.1, 1.1, min(y, y - s * 0.03), max(y, y - s * 0.03), z - 0.29, z + 0.29)
            letters(kind, 'glow_white', -s * 0.55, y - s * 0.04, z, 0.32, back, 0.02)
            letters(price, 'glow_gold', s * 0.6, y - s * 0.04, z, 0.42, back, 0.02)
    # зарядка для электромобилей у стены
    for x in (8.4, 10.2):
        rbox('white', (0.6, 0.4, 1.9), (x, -9.6, 1.0), 0.06, 2)
        bx('glow_cyan', x - 0.2, x + 0.2, -9.82, -9.8, 1.35, 1.65)
        tube('black', [(x + 0.31, -9.6, 1.3), (x + 0.5, -9.7, 0.6), (x + 0.42, -9.75, 0.35), (x + 0.31, -9.75, 0.95)], 0.03, 5, 4)
    finish('venue_station')


want = sys.argv[2].split(',') if len(sys.argv) > 2 else ['club', 'eventbar', 'hall', 'library', 'cinema', 'games', 'park']
for name in want:
    globals()[name]()
for o in list(bpy.context.scene.objects):
    print(o.name, sum(len(p.vertices) - 2 for p in o.data.polygons), [round(v, 1) for v in o.dimensions])
bpy.ops.export_scene.gltf(filepath=str(OUT), export_format='GLB', export_yup=True, export_apply=True, export_texcoords=False, export_materials='EXPORT', export_animations=False)
