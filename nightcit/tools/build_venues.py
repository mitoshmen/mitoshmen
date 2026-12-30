"""Заведения в Алматы снаружи: клуб, той-холл, библиотека, кинотеатр, игровой зал, парк с катком.
Запуск: python tools/build_venues.py [выход.glb] [имена]. Заправка лежит отдельно: build_venues.py public/models/station.glb station,service_kit. Фасад смотрит в -Y, размеры участков — в public/js/drive/venues.js.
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
    ochre=(214, 180, 124), wine2=(66, 40, 38), bark=(96, 78, 66), leaf=(74, 108, 62), leaf2=(150, 104, 66), dim_red=(170, 40, 44), dim_office=(236, 206, 158), dim_office2=(196, 204, 214),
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


CURVES = 3  # гладкость букв


def letters(words, material, x, y, z, size, back=False, depth=0.09, flat=0):
    curve = bpy.data.curves.new('t', 'FONT')
    curve.body, curve.size, curve.extrude, curve.resolution_u = words, size, depth, CURVES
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


# ================= клуб «БХБ»: подвальный этаж старого дома на Курмангазы =================
def club(name='club', words='BHB'):
    """Адрес и подвал — из открытых справочников, снимков фасада в открытом доступе нет: дом обычный для этой улицы."""
    X, F, B, H = 20, -9, 12, 13.6
    bx('ochre', -X, X, F, B, 0, H, 'b')
    bx('stone2', -X - 0.15, X + 0.15, F - 0.15, B + 0.15, 0, 1.0, 'b')
    for z0, z1, o in ((4.4, 4.7, 0.18), (H - 0.9, H - 0.6, 0.22), (H - 0.6, H - 0.25, 0.42), (H - 0.25, H, 0.62)):
        bx('white', -X - o, X + o, F - o, B + o, z0, z1)
    for k in range(66):  # сухарики под карнизом
        x = -X + 0.3 + k * 0.6
        bx('white', x - 0.12, x + 0.12, F - 0.4, F, H - 1.2, H - 0.9, 'w')
    poly('snow', [(-X - 0.5, F - 0.5, H + 0.05), (X + 0.5, F - 0.5, H + 0.05), (X + 0.5, (F + B) / 2, H + 3.4), (-X - 0.5, (F + B) / 2, H + 3.4)], (0, -1, 1))
    poly('snow', [(-X - 0.5, B + 0.5, H + 0.05), (X + 0.5, B + 0.5, H + 0.05), (X + 0.5, (F + B) / 2, H + 3.4), (-X - 0.5, (F + B) / 2, H + 3.4)], (0, 1, 1))
    for s in (-1, 1):
        poly('ochre', [(s * X, F - 0.4, H), (s * X, B + 0.4, H), (s * X, (F + B) / 2, H + 3.3)], (s, 0, 0))

    def window(x, y, z0, w, h, m, head):
        poly(m, [(x - w / 2, y - 0.03, z0), (x + w / 2, y - 0.03, z0), (x + w / 2, y - 0.03, z0 + h), (x - w / 2, y - 0.03, z0 + h)], (0, -1, 0))
        for q in (-w / 2, 0, w / 2):
            bx('white', x + q - 0.05, x + q + 0.05, y - 0.1, y, z0, z0 + h, 'btw')
        bx('white', x - w / 2, x + w / 2, y - 0.1, y, z0 + h * 0.68, z0 + h * 0.68 + 0.08, 'lrw')
        for q in (-1, 1):  # наличник
            bx('white', x + q * (w / 2 + 0.14) - 0.12, x + q * (w / 2 + 0.14) + 0.12, y - 0.16, y, z0 - 0.1, z0 + h + 0.1, 'w')
        bx('white', x - w / 2 - 0.4, x + w / 2 + 0.4, y - 0.28, y, z0 - 0.26, z0 - 0.08, 'w')
        bx('white', x - w / 2 - 0.34, x + w / 2 + 0.34, y - 0.24, y, z0 + h + 0.1, z0 + h + 0.32, 'w')
        if head:
            prism('white', [(x - w / 2 - 0.36, z0 + h + 0.32), (x + w / 2 + 0.36, z0 + h + 0.32), (x, z0 + h + 0.78)], y - 0.22, y)

    n = 11
    for i in range(n):
        x = -X + 2.2 + i * (2 * X - 4.4) / (n - 1)
        for level, (z0, h) in enumerate(((5.6, 2.2), (9.4, 2.1))):
            window(x, F, z0, 1.35, h, rnd.choice(('dim_warm', 'dim_warm2', 'glass', 'glass')), level == 0)
        if abs(x) > 5.5:
            window(x, F, 1.6, 1.7, 2.1, rnd.choice(('dim_warm2', 'glass', 'dim_cold')), False)
        window_back = len(PARTS)
        for z0 in (1.7, 5.6, 9.4):
            window(x, 0, z0, 1.3, 2.0, rnd.choice(('dim_warm', 'glass', 'glass')), False)
        for o in PARTS[window_back:]:
            o.data.transform(Matrix.Translation((0, B, 0)) @ Matrix.Rotation(math.pi, 4, 'Z'))
    for s in (-1, 1):
        for k in range(4):
            start = len(PARTS)
            for z0 in (1.7, 5.6, 9.4):
                window(0, 0, z0, 1.3, 2.0, rnd.choice(('dim_warm', 'glass')), False)
            for o in PARTS[start:]:
                o.data.transform(Matrix.Translation((s * X, F + 3 + k * 5, 0)) @ Matrix.Rotation(s * math.pi / 2, 4, 'Z'))
        for x in (s * X * 0.995, s * 5.2):  # рустованные лопатки
            for k in range(9):
                bx('white', x - 0.42, x + 0.42, F - 0.14, F, 1.05 + k * 0.37, 1.35 + k * 0.37, 'w')
        tube('steel', [(s * (X - 1), F - 0.2, H - 0.9), (s * (X - 1), F - 0.2, 0.3)], 0.08, 6, 1)
    for i in range(4):  # балконы
        x = (-14.24, -7.12, 7.12, 14.24)[i]
        bx('white', x - 1.3, x + 1.3, F - 1.1, F, 8.8, 8.98)
        for k in range(12):
            tube('black', [(x - 1.2 + k * 0.218, F - 1.02, 8.98), (x - 1.2 + k * 0.218, F - 1.02, 9.85)], 0.022, 4, 1)
        bx('black', x - 1.25, x + 1.25, F - 1.06, F - 0.98, 9.85, 9.92)
    # вход в подвал: чёрная коробка-портал, лестница вниз, вывеска
    P = F - 3.4
    bx('black', -4.6, 4.6, P, F, 3.5, 4.3, 'w')
    for s in (-1, 1):
        bx('black', s * 4.6 - 0.18, s * 4.6 + 0.18, P, F, 0, 3.5, 'bw')
        tube('glow_red', [(s * 4.38, P - 0.03, 0.05), (s * 4.38, P - 0.03, 3.42)], 0.05, 6, 1)
        bx('graphite', s * 2.9 - 1.5, s * 2.9 + 1.5, F - 0.12, F, 0, 3.5, 'bw')
    tube('glow_red', [(-4.4, P - 0.03, 3.42), (4.4, P - 0.03, 3.42)], 0.05, 6, 1)
    letters(words, 'glow_white', 0, P - 0.12, 3.9, 0.95)
    letters('ТҮНГІ КЛУБ', 'glow_red', 3.1, P - 0.06, 3.9, 0.3)
    for i in range(5):  # ступени вниз: видно верхние, дальше темно
        bx('concrete', -1.8, 1.8, P + 0.5 + i * 0.42, P + 0.5 + (i + 1) * 0.42, 0.05 - 0.02 * i, 0.06, 'b')
    doors(0, F, 3.2, 2.7, 'black', 'dim_red')
    for s in (-1, 1):
        for k in range(5):
            tube('steel', [(s * 2.0, P + 0.4 + k * 0.62, 0), (s * 2.0, P + 0.4 + k * 0.62, 1.0)], 0.03, 5, 1)
        tube('steel', [(s * 2.0, P + 0.4, 1.0), (s * 2.0, F - 0.5, 1.0)], 0.035, 6, 1)
        for k in range(3):  # очередь: столбики с лентой
            y = P - 0.8 - k * 1.9
            lathe('black', [(0.2, 0), (0.18, 0.05), (0.035, 0.08), (0.035, 0.95), (0.06, 1.0), (0.0, 1.03)], (s * 1.8, y, 0), 10)
            if k:
                tube('red', [(s * 1.8, y + 1.9, 0.86), (s * 1.8, y, 0.86)], 0.03, 4, 1)
        rbox('graphite2', (1.5, 0.6, 0.9), (s * 7.4, F - 1.2, 0.45), 0.05, 2)
        ball('green', 0.5, (s * 7.4 - 0.35, F - 1.2, 1.05), sub=2)
        ball('green', 0.45, (s * 7.4 + 0.4, F - 1.2, 1.0), sub=2)
    # афиша в световой рамке
    for x, words, color in ((-7.6, 'LIVE', 'glow_red'), (7.6, 'DJ', 'glow_blue')):
        bx('black', x - 0.8, x + 0.8, F - 0.2, F, 1.7, 3.9, 'w')
        tube(color, [(x - 0.7, F - 0.23, 1.8), (x + 0.7, F - 0.23, 1.8), (x + 0.7, F - 0.23, 3.8), (x - 0.7, F - 0.23, 3.8), (x - 0.7, F - 0.23, 1.8)], 0.03, 4, 1)
        letters(words, color, x, F - 0.24, 2.85, 0.6, depth=0.02)
    finish(f'venue_{name}')


def nightclub():  # тот же клуб без имени — для Астаны и Шымкента (лежит отдельно: models/nightclub.glb)
    club('nightclub', 'CLUB')


# ================= Event Bar: терраса под деревьями у подножия стеклянной башни — по снимкам с restolife.kz =================
def leaves(material, blobs, n, size):
    bm = bmesh.new()
    for _ in range(n):
        c, r = rnd.choice(blobs)
        d = Vector((rnd.gauss(0, 1), rnd.gauss(0, 1), rnd.gauss(0, 0.8))).normalized() * r * rnd.uniform(0.6, 1.05)
        q = Matrix.Rotation(rnd.uniform(0, math.tau), 3, 'Z') @ Matrix.Rotation(rnd.uniform(-1.1, 1.1), 3, 'X')
        k = size * rnd.uniform(0.7, 1.35)
        pts = [Vector(c) + d + q @ Vector(p) for p in ((0, -k, 0), (k * 0.55, 0, 0.02), (0, k, 0), (-k * 0.55, 0, 0.02))]
        bm.faces.new([bm.verts.new(p) for p in pts])
        bm.faces.new([bm.verts.new(p) for p in reversed(pts)])
    obj_from(bm, material, False)


def eventbar():
    X, F, T, B, H = 19, -13, 1.5, 14, 46.0
    glazing(-X, X, 0.2, H, T, 19, 23, 'black', ('dim_office', 'dim_office2'), 0.13, 0.09)
    for s in (-1, 1):
        side_glazing(s * X, T, B, 0.2, H, 6, 23, s, frame='black', lit=('dim_office', 'dim_office2'), share=0.12, bar=0.09)
    start = len(PARTS)
    glazing(-X, X, 0.2, H, 0, 12, 15, 'black', ('dim_office', 'dim_office2'), 0.1, 0.09)
    for o in PARTS[start:]:
        o.data.transform(Matrix.Translation((0, B, 0)) @ Matrix.Rotation(math.pi, 4, 'Z'))
    for z in (5.6, H):
        bx('black', -X - 0.25, X + 0.25, T - 0.25, B + 0.25, z, z + 0.6)
    bx('snow', -X, X, T, B, H + 0.6, H + 0.72, 'b')
    bx('graphite2', -9, 9, T + 3, B - 3, H + 0.6, H + 4.2, 'b')
    # настил, ограда из кашпо с зеленью
    bx('wood2', -X, X, F, T, 0, 0.16, 'b')
    for s in (-1, 1):
        for k in range(5):
            x = s * (5.6 + k * 2.9)
            rbox('graphite2', (2.7, 0.7, 0.75), (x, F + 0.35, 0.38), 0.03)
            blobs = [((x + d, F + 0.35, 1.05), 0.5) for d in (-0.95, -0.3, 0.35, 0.95)]
            leaves('leaf', blobs, 110, 0.13), leaves('leaf2', blobs, 60, 0.13)
        for k in range(4):
            rbox('graphite2', (0.7, 2.7, 0.75), (s * (X - 0.35), F + 2.2 + k * 3.1, 0.38), 0.03)
            leaves('leaf', [((s * (X - 0.35), F + 2.2 + k * 3.1 + d, 1.05), 0.5) for d in (-0.9, 0, 0.9)], 120, 0.13)
    # светящаяся арка входа, обвитая виноградом, название над ней
    w, h = 4.6, 4.3
    for s in (-1, 1):
        bx('glow_warm', s * (w / 2 + 0.45) - 0.45, s * (w / 2 + 0.45) + 0.45, F - 0.4, F + 0.5, 0, h)
    bx('glow_warm', -w / 2 - 0.9, w / 2 + 0.9, F - 0.4, F + 0.5, h, h + 0.9)
    edge = [((s * (w / 2 + 0.85), F - 0.45, z * 0.62 + 0.3), 0.36) for s in (-1, 1) for z in range(8)] + [((x * 0.55, F - 0.45, h + 0.92), 0.34) for x in range(-5, 6)]
    leaves('leaf', edge, 420, 0.13), leaves('leaf2', edge, 260, 0.13)
    letters('event', 'black', 0, F - 0.46, h + 0.42, 0.95, depth=0.05)
    bx('carpet', -1.5, 1.5, F - 7, T - 0.3, 0.16, 0.2, 'b')
    bx('carpet', -1.5, 1.5, F - 7, F, 0, 0.06, 'b')
    doors(0, T - 0.1, 3.4, 3.1, 'black', 'dim_warm')
    # пульт диджея с большими буквами, фермы, колонки
    bx('wine2', 5.0, 14.6, -4.4, -2.4, 0.16, 3.4, 'b')
    letters('event', 'glow_white', 9.8, -4.5, 2.05, 2.3)
    rbox('black', (2.6, 0.7, 0.9), (9.8, -3.9, 3.8), 0.03)
    for x in (4.4, 15.2):
        for a in (-0.18, 0.18):
            for b in (-0.18, 0.18):
                tube('steel', [(x + a, -3.6 + b, 0), (x + a, -3.6 + b, 6.6)], 0.035, 5, 1)
        for k in range(13):
            tube('steel', [(x + (0.18 if k % 2 else -0.18), -3.78, k * 0.5), (x - (0.18 if k % 2 else -0.18), -3.78, k * 0.5 + 0.5)], 0.018, 4, 1)
        for k in range(3):
            rbox('black', (0.95, 0.6, 0.46), (x, -4.3 - 0.03 * k * k, 6.0 - k * 0.5), 0.03, rot=(0.14 * k, 0, 0))
    tube('steel', [(4.4, -3.6, 6.5), (15.2, -3.6, 6.5)], 0.05, 6, 1)
    for k in range(6):
        x = 5.6 + k * 1.7
        lathe('black', [(0.13, 0.2), (0.17, -0.12)], (x, -3.9, 6.2), 10, rot=(-0.6, 0, 0))
        lathe(('glow_pink', 'glow_violet')[k % 2], [(0.15, -0.121), (0.0, -0.121)], (x, -3.9, 6.2), 10, rot=(-0.6, 0, 0))
    # бар слева, холодильник
    bx('wood', -15.5, -6.5, -1.6, -0.9, 0.16, 1.25, 'b')
    bx('wood2', -15.6, -6.4, -1.75, -0.8, 1.25, 1.33)
    tube('glow_gold', [(-15.4, -1.64, 1.15), (-6.6, -1.64, 1.15)], 0.03, 4, 1)
    bx('dim_cold', -5.6, -4.5, -1.4, -0.8, 0.16, 2.2, 'b')
    for x, y, k in ((-15.5, -9, 1.0), (-8.2, -7.6, 1.1), (5.2, -9.2, 1.05), (15.6, -8.4, 1.0)):
        rbox('graphite2', (1.3, 1.3, 0.7), (x, y, 0.5), 0.04)
        tube('bark', [(x, y, 0.6), (x + 0.08, y, 2.2 * k), (x - 0.05, y, 3.9 * k)], (0.13, 0.06), 7, 3)
        blobs = []
        for i in range(7):
            a, r = i * 2.4 + x, (0.9 + 0.22 * (i % 4)) * k
            tip = (x + math.cos(a) * r, y + math.sin(a) * r, (3.9 + 0.36 * (i % 3)) * k)
            tube('bark', [(x, y, (2.4 + 0.25 * (i % 4)) * k), tip], (0.05, 0.015), 5, 1)
            blobs.append((tip, 0.95 * k))
        blobs.append(((x, y, 5.1 * k), 1.0 * k))
        leaves('leaf', blobs, 620, 0.14), leaves('leaf2', blobs, 380, 0.14)
        for i in range(26):
            c, r = rnd.choice(blobs)
            a = rnd.uniform(0, math.tau)
            ball('glow_gold', 0.05, (c[0] + math.cos(a) * r, c[1] + math.sin(a) * r, c[2] + rnd.uniform(-0.6, 0.6) * r), sub=1)
    for i, (x, y) in enumerate(((-12, -5.4), (-5.2, -4.6), (-12.4, -10.4), (-6.2, -11), (9, -8.6), (12.6, -11))):
        bx('wood', x - 0.7, x + 0.7, y - 0.45, y + 0.45, 1.2, 1.28)
        for a in (-0.6, 0.6):
            for b in (-0.35, 0.35):
                tube('black', [(x + a, y + b, 0.16), (x + a, y + b, 1.2)], 0.03, 4, 1)
        for a in (-0.4, 0.4):
            for s in (-1, 1):
                lathe('red', [(0.0, 0.84), (0.2, 0.84), (0.2, 0.9), (0.0, 0.9)], (x + a, y + s * 0.85, 0), 10)
                tube('black', [(x + a, y + s * 0.85, 0.16), (x + a, y + s * 0.85, 0.84)], 0.03, 4, 1)
        lathe('glow_gold', [(0.05, 1.28), (0.05, 1.4), (0.0, 1.4)], (x, y, 0), 8)
    for i in range(4):  # гирлянды
        x0, x1 = -X + 1 + i * 9.2, -X + 1 + (i + 1) * 9.2
        for y0, y1 in ((F + 1, T - 0.3),):
            pts = [(x0 + (x1 - x0) * u, y0 + (y1 - y0) * u, 6.3 - math.sin(u * math.pi) * 1.1) for u in (k / 8 for k in range(9))]
            tube('black', pts, 0.02, 3, 1)
            for u in range(1, 16):
                q = u / 16
                ball('glow_gold', 0.08, (x0 + (x1 - x0) * q, y0 + (y1 - y0) * q, 6.2 - math.sin(q * math.pi) * 1.1), sub=1)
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
    global CURVES
    CURVES = 1
    bx('concrete', -20, 20, -7, 7, 0, 0.12, 'b')
    room = random.Random(12)
    GOODS = ('red', 'blue', 'dim_red', 'dim_office', 'green', 'gold', 'white', 'ochre', 'dim_cold')
    # магазин: за витриной виден зал — полки, касса, кофе с выпечкой, холодильники
    bx('white', -7, 7, -1.9, 6.6, 0.12, 4.3, 'bf')
    for x0, x1, c in ((-7.0, -6.75, 'white'), (6.75, 7.0, 'white')):
        bx(c, x0, x1, -5.6, -1.9, 0.12, 4.3, 'b')
    bx('graphite', -7.05, 7.05, -5.8, -5.5, 3.25, 4.3, 'b')
    bx('glow_gold', -7.06, 7.06, -5.82, -5.5, 3.2, 3.26, 'w')
    poly('dim_office', [(-6.75, -1.92, 0.14), (6.75, -1.92, 0.14), (6.75, -1.92, 3.3), (-6.75, -1.92, 3.3)], (0, -1, 0))
    poly('white', [(-6.75, -5.6, 3.24), (6.75, -5.6, 3.24), (6.75, -1.9, 3.24), (-6.75, -1.9, 3.24)], (0, 0, -1))
    poly('stone', [(-6.75, -5.6, 0.14), (6.75, -5.6, 0.14), (6.75, -1.9, 0.14), (-6.75, -1.9, 0.14)], (0, 0, 1))
    for x in (-4.6, 0, 4.6):
        for y in (-4.7, -3.1):
            bx('glow_white', x - 0.8, x + 0.8, y - 0.12, y + 0.12, 3.19, 3.23, 't')
    for x0 in (-6.6, -4.9):  # стеллажи у задней стены
        bx('steel', x0, x0 + 1.6, -2.4, -1.95, 0.14, 0.3, 'bw')
        for r in range(5):
            z = 0.32 + r * 0.46
            bx('white', x0, x0 + 1.6, -2.4, -1.95, z - 0.03, z, 'w')
            x = x0 + 0.05
            while x < x0 + 1.45:
                w, t, c = room.uniform(0.08, 0.2), room.uniform(0.16, 0.34), room.choice(GOODS)
                bx(c, x, min(x + w, x0 + 1.55), -2.36, -2.0, z, z + t, 'bw')
                x += w + 0.015
    for i in range(3):  # холодильники с напитками
        x0 = 2.3 + i * 1.45
        bx('graphite', x0, x0 + 1.4, -2.55, -1.95, 0.14, 2.5, 'bw')
        bx('dim_cold', x0 + 0.08, x0 + 1.32, -2.56, -2.55, 0.3, 2.3, 'w')
        for r in range(4):
            for k in range(8):
                lathe(room.choice(GOODS), [(0.05, 0), (0.05, 0.2), (0.02, 0.3)], (x0 + 0.17 + k * 0.152, -2.63, 0.36 + r * 0.48), 5)
    bx('wood2', -2.9, 1.4, -3.4, -2.7, 0.14, 1.05, 'b')  # касса
    bx('marble', -3.0, 1.5, -3.5, -2.65, 1.05, 1.11)
    for k in range(24):
        bx('black', -2.86 + k * 0.18, -2.83 + k * 0.18, -3.41, -3.4, 0.2, 1.0, 'btw')
    for x in (-1.9, 0.6):
        rbox('black', (0.42, 0.05, 0.32), (x, -3.0, 1.42), 0.02)
        bx('glow_cyan', x - 0.18, x + 0.18, -3.035, -3.03, 1.3, 1.54, 'w')
    rbox('red', (0.62, 0.5, 0.62), (-0.75, -3.0, 1.42), 0.05, 2)  # кофемашина
    bx('black', -0.98, -0.52, -3.27, -3.25, 1.2, 1.5, 'w')
    for k in range(6):
        lathe('white', [(0.035, 0), (0.05, 0.11)], (-1.4 + k * 0.1, -3.15, 1.11), 7)
    for k in range(3):  # меню над кассой
        x = -2.1 + k * 1.35
        bx('black', x - 0.6, x + 0.6, -2.02, -1.95, 2.2, 2.95, 'w')
        for q in range(4):
            bx('glow_warm', x - 0.5, x + 0.1 + 0.08 * (q % 3), -2.03, -2.02, 2.8 - q * 0.15, 2.84 - q * 0.15, 'w')
            bx('glow_gold', x + 0.34, x + 0.5, -2.03, -2.02, 2.8 - q * 0.15, 2.84 - q * 0.15, 'w')
    for x in (-5.4, 4.5):  # столики у окна
        lathe('wood', [(0.36, 1.05), (0.36, 1.1)], (x, -4.6, 0), 14)
        lathe('black', [(0.24, 0.14), (0.24, 0.17), (0.035, 0.2), (0.035, 1.05)], (x, -4.6, 0), 10)
        for q in (-0.6, 0.6):
            lathe('wine', [(0.17, 0.74), (0.19, 0.8), (0.12, 0.84)], (x + q, -4.6, 0), 10)
            lathe('black', [(0.16, 0.14), (0.03, 0.17), (0.025, 0.74)], (x + q, -4.6, 0), 8)
    for x in (-6.8, -5.45, -4.1, -2.75, -1.4, 1.4, 2.75, 4.1, 5.45, 6.8):  # переплёт витрины
        bx('graphite', x - 0.035, x + 0.035, -5.66, -5.56, 0.12, 3.25, 'bt')
    for x0, x1 in ((-6.8, -1.4), (1.4, 6.8)):
        bx('graphite', x0, x1, -5.68, -5.52, 0.12, 0.42, 'b')
        bx('graphite', x0, x1, -5.65, -5.57, 2.5, 2.55)
    for s in (-1, 1):  # раздвижная дверь приоткрыта
        for x0, x1 in ((s * 0.6, s * 0.66), (s * 1.34, s * 1.4)):
            bx('steel', min(x0, x1), max(x0, x1), -5.7, -5.62, 0.14, 2.5, 'b')
        bx('steel', min(s * 0.6, s * 1.4), max(s * 0.6, s * 1.4), -5.7, -5.62, 2.42, 2.5)
        bx('steel', min(s * 0.6, s * 1.4), max(s * 0.6, s * 1.4), -5.7, -5.62, 0.14, 0.26, 'b')
    bx('graphite2', -1.9, 1.9, -7.0, -5.7, 3.0, 3.16)  # козырёк над входом
    bx('snow', -1.85, 1.85, -6.95, -5.75, 3.16, 3.26, 'b')
    bx('black', -1.2, 1.2, -6.8, -5.9, 0.12, 0.14, 'b')
    roof(-7, 7, -5.6, 6.6, 4.3, 'white')
    letters('ДҮКЕН', 'glow_warm', -2.2, -5.86, 3.78, 0.66)
    letters('КОФЕ', 'glow_gold', 2.6, -5.86, 3.78, 0.66)
    for x in (-5.4, -4.2, 4.4):  # омывайка и дрова у входа
        for k in range(3):
            lathe('blue' if x < 0 else 'red', [(0.13, 0), (0.13, 0.26), (0.05, 0.31), (0.05, 0.34)], (x + k * 0.3, -6.15, 0.12), 10)

    def bays(x0, x1, wall, inner, tile, body, ink, stripe):
        """корпус на два бокса: стены снаружи и внутри, полосатые откосы, ворота подняты под потолок"""
        bx(wall, x0, x1, -5.6, 6.6, 0.12, 5.2, 'bfw')
        for x, out in ((x0 + 0.5, 1), (x1 - 0.5, -1)):  # изнанка боковых стен
            poly(inner, [(x, -5.5, 0.13), (x, 6.6, 0.13), (x, 6.6, 4.0), (x, -5.5, 4.0)], (out, 0, 0))
            poly(tile, [(x + out * 0.01, -5.5, 0.13), (x + out * 0.01, 6.6, 0.13), (x + out * 0.01, 6.6, 1.3), (x + out * 0.01, -5.5, 1.3)], (out, 0, 0))
        poly('graphite', [(x0, -5.5, 4.0), (x1, -5.5, 4.0), (x1, 6.6, 4.0), (x0, 6.6, 4.0)], (0, 0, -1))
        poly('concrete', [(x0, -5.7, 0.135), (x1, -5.7, 0.135), (x1, 6.6, 0.135), (x0, 6.6, 0.135)], (0, 0, 1))
        poly(inner, [(x0, 6.4, 0.13), (x1, 6.4, 0.13), (x1, 6.4, 4.0), (x0, 6.4, 4.0)], (0, -1, 0))
        poly(tile, [(x0, 6.39, 0.13), (x1, 6.39, 0.13), (x1, 6.39, 1.3), (x0, 6.39, 1.3)], (0, -1, 0))
        poly(wall, [(x0, 6.6, 0.12), (x1, 6.6, 0.12), (x1, 6.6, 5.2), (x0, 6.6, 5.2)], (0, 1, 0))
        bx(wall, x0, x1, -5.8, -5.45, 3.85, 5.2, 'b')
        bx(stripe, x0 - 0.02, x1 + 0.02, -5.83, -5.6, 3.8, 3.9, 'w')
        bx(stripe, x0 - 0.02, x1 + 0.02, -5.83, -5.6, 5.02, 5.1, 'w')
        for x in (x0, (x0 + x1) / 2 - 0.25, x1 - 0.5):
            bx(wall, x, x + 0.5, -5.75, -5.2, 0.12, 4.0, 'b')
            for k in range(5):  # предупреждающая разметка
                bx('gold' if k % 2 == 0 else 'black', x - 0.01, x + 0.51, -5.77, -5.5, 0.14 + k * 0.2, 0.34 + k * 0.2, 'bw')
        roof(x0, x1, -5.6, 6.6, 5.2, wall)
        letters(body, ink, (x0 + x1) / 2, -5.86, 4.46, 0.8)
        mid = (x0 + x1) / 2
        return ((x0 + 0.5, mid - 0.25), (mid + 0.25, x1 - 0.5))

    # мойка: плитка, портал с щётками, направляющие, пена, сушка и табло
    for n, (x0, x1) in enumerate(bays(7.4, 20, 'white', 'dim_office2', 'blue', 'ЖУУ · МОЙКА', 'glow_blue', 'glow_cyan')):
        mid = (x0 + x1) / 2
        for y in (-4.4, -1.2, 2.2, 5.2):
            bx('glow_white', x0 + 0.3, x1 - 0.3, y - 0.07, y + 0.07, 3.92, 3.98, 't')
        rbox('black', (1.5, 0.1, 0.42), (mid, -5.88, 3.5), 0.03)  # табло над боксом
        letters('БОС' if n else 'КІРІҢІЗ', 'glow_cyan', mid, -5.96, 3.5, 0.3, depth=0.01)
        for s in (-1, 1):
            tube('gold', [(mid + s * 1.15, -5.4, 0.2), (mid + s * 1.15, 5.6, 0.2)], 0.05, 6, 1)  # направляющие для колёс
            bx('black', mid + s * 0.4 - 0.12, mid + s * 0.4 + 0.12, -5.0, 5.4, 0.136, 0.145, 'b')
        for y, c in ((1.6, 'navy'),):  # портал сушки; тот, что со щётками, ездит: service_kit()
            for s in (-1, 1):
                rbox(c, (0.34, 0.7, 3.3), (mid + s * 2.3, y, 1.8), 0.05, 2)
                bx('glow_cyan', mid + s * 2.3 - 0.05, mid + s * 2.3 + 0.05, y - 0.37, y - 0.35, 0.4, 3.2, 'w')
            rbox(c, (4.94, 0.7, 0.42), (mid, y, 3.55), 0.05, 2)
            letters(('1', '2')[n], 'glow_cyan', mid, y - 0.36, 3.55, 0.3, depth=0.01)
        for k in range(18):  # ленты-шторки после щёток
            x = mid - 2.05 + k * 0.24
            bx(('blue', 'ice')[k % 2], x, x + 0.2, 1.52, 1.56, 0.85 + 0.12 * (k % 3), 3.34, 't')
        for s in (-1, 1):  # сушка
            rbox('steel', (0.4, 0.5, 2.6), (mid + s * 2.3, 4.2, 1.5), 0.06, 2)
            for k in range(4):
                lathe('black', [(0.13, 0), (0.13, 0.05)], (mid + s * 2.09, 4.2, 0.6 + k * 0.6), 10, rot=(0, -s * math.pi / 2, 0))
        for k in range(26):  # пена на полу
            a = k * 2.4
            ball('white', 0.035 + 0.02 * (k % 4), (mid + math.cos(a) * (0.5 + k * 0.05), -3.0 + math.sin(a) * (0.4 + k * 0.07), 0.14), (1.4, 1.2, 0.5), 1)
        for z, c in ((2.0, 'glow_pink'), (2.5, 'glow_gold'), (3.0, 'glow_cyan')):  # тройная пена: цветные форсунки
            bx(c, mid - 2.1, mid + 2.1, -3.62, -3.56, z + 0.72 - 0.02, z + 0.72 + 0.02) if z == 3.0 else None
            for s in (-1, 1):
                bx(c, mid + s * 2.12 - 0.03, mid + s * 2.12 + 0.03, -3.62, -3.56, z - 1.6, z - 1.2)
        rbox('blue', (0.4, 0.34, 1.5), (x0 + 0.0 - 0.02, -6.1, 0.87), 0.05, 2)  # пульт оплаты у въезда
        bx('glow_cyan', x0 - 0.16, x0 + 0.12, -6.28, -6.27, 1.2, 1.46, 'w')
        bx('glow_gold', x0 - 0.12, x0 + 0.08, -6.28, -6.27, 0.95, 1.02, 'w')
    # пылесосы сбоку
    for y in (-4.6, -2.6):
        rbox('gold', (0.6, 0.7, 1.5), (20.6, y, 0.87), 0.07, 2)
        bx('black', 20.4, 20.8, y - 0.37, y - 0.35, 1.0, 1.35, 'w')
        tube('black', [(20.6, y, 1.6), (20.9, y - 0.2, 2.1), (21.2, y - 0.5, 0.8), (20.8, y - 0.6, 0.45)], 0.05, 6, 4)

    # СТО: подъёмник, верстак, инструмент на щите, шины, бочки, ноги машины на подъёмнике — без лишнего
    for n, (x0, x1) in enumerate(bays(-20, -7.4, 'graphite2', 'dim_office', 'graphite', 'СТО · СЕРВИС', 'glow_gold', 'glow_gold')):
        mid = (x0 + x1) / 2
        for y in (-3.6, -0.4, 2.8):
            for s in (-1, 1):
                bx('glow_white', mid + s * 1.4 - 0.8, mid + s * 1.4 + 0.8, y - 0.08, y + 0.08, 3.92, 3.98, 't')
        for s in (-1, 1):  # двухстоечный подъёмник
            x = mid + s * 1.95
            rbox('blue', (0.36, 0.42, 3.4), (x, -0.9, 1.85), 0.04, 2)
            bx('steel', x - s * 0.18 - 0.02, x - s * 0.18 + 0.02, -1.0, -0.8, 0.3, 3.4)
            bx('blue', x - 0.4, x + 0.4, -1.4, -0.4, 0.135, 0.18, 'b')
            bx('gold', x - 0.19, x + 0.19, -1.13, -1.1, 1.2, 1.45, 'w')
        bx('blue', mid - 2.0, mid + 2.0, -1.0, -0.8, 3.5, 3.62)
        for row in range(3):  # шины на стеллаже
            z = 0.6 + row * 0.95
            bx('steel', x0 + 0.2, x0 + 2.9, 5.6, 6.3, z - 0.06, z, 'w')
            for k in range(8):
                lathe('black', [(0.18, -0.1), (0.31, -0.11), (0.34, 0), (0.31, 0.11), (0.18, 0.1)], (x0 + 0.42 + k * 0.32, 5.95, z + 0.34), 10, rot=(0, math.pi / 2, 0), caps=False)
        bx('wood', x0 + 3.05, x1 - 0.15, 5.7, 6.35, 0.95, 1.05)  # верстак и щит с ключами
        bx('red', x0 + 3.15, x1 - 0.25, 5.75, 6.35, 0.135, 0.95, 'b')
        for r in range(3):
            for k in range(3):
                bx('steel', x0 + 3.25 + k * 0.72, x0 + 3.82 + k * 0.72, 5.73, 5.75, 0.3 + r * 0.22, 0.34 + r * 0.22, 'w')
        bx('blue', x0 + 3.1, x1 - 0.2, 6.33, 6.38, 1.3, 2.7, 'w')
        for k in range(9):
            x = x0 + 3.25 + k * 0.24
            bx('steel', x - 0.025, x + 0.025, 6.29, 6.33, 1.95 - 0.05 * k + 0.2, 2.5, 'w')
            lathe('steel', [(0.06, 0), (0.06, 0.03)], (x, 6.3, 2.5), 8, rot=(math.pi / 2, 0, 0))
        rbox('red', (0.8, 0.5, 0.85), (mid - 0.4, 3.9, 0.62), 0.05, 2)  # тележка
        for k in range(4):
            bx('steel', mid - 0.74, mid - 0.06, 3.63, 3.65, 0.32 + k * 0.18, 0.35 + k * 0.18, 'w')
        for k, c in enumerate(('blue', 'red')):  # бочки с маслом
            bx_ = x1 - 0.55 if n else x0 + 0.5
            lathe(c, [(0.29, 0.14), (0.3, 0.42), (0.28, 0.44), (0.3, 0.72), (0.28, 0.74), (0.29, 1.02)], (bx_, 3.0 + k * 0.7, 0), 16)
        rbox('steel', (0.8, 0.55, 1.0), ((x0 + 0.65) if n == 0 else (x1 - 0.65), -3.9, 0.72), 0.06, 2)  # станок для колёс
        lathe('black', [(0.18, -0.1), (0.31, -0.11), (0.34, 0), (0.31, 0.11), (0.18, 0.1)], ((x0 + 0.65) if n == 0 else (x1 - 0.65), -3.9, 1.35), 16, caps=False)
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
        for k, (kind, price) in enumerate((('АИ-92', '260'), ('АИ-95', '325'))):  # те же цены, что в public/js/drive/care.js
            z = 5.1 - k * 0.9
            s = -1 if back else 1
            bx('black', -1.1, 1.1, min(y, y - s * 0.03), max(y, y - s * 0.03), z - 0.29, z + 0.29)
            letters(kind, 'glow_white', -s * 0.55, y - s * 0.04, z, 0.32, back, 0.02)
            letters(price, 'glow_gold', s * 0.6, y - s * 0.04, z, 0.42, back, 0.02)
        letters('МОЙКА · СТО', 'glow_cyan', 0, y, 3.2, 0.26, back, 0.02)
        letters('24 / 7', 'glow_white', 0, y, 2.6, 0.4, back, 0.02)
    finish('venue_station')


def service_kit():
    """Подвижное для АЗС: портал мойки со щётками, лапы подъёмника, пистолет с колонки, канистра, гайковёрт. Ноль — там, за что вещь двигают."""
    for s in (-1, 1):
        rbox('navy', (0.34, 0.7, 3.3), (s * 2.3, 0, 1.8), 0.05, 2)
        bx('glow_cyan', s * 2.3 - 0.05, s * 2.3 + 0.05, -0.37, -0.35, 0.4, 3.2, 'w')
        bx('steel', s * 2.3 - 0.2, s * 2.3 + 0.2, -0.5, 0.5, 0.14, 0.2, 'b')
        for k in range(6):  # форсунки
            lathe('steel', [(0.03, 0), (0.018, 0.07)], (s * 2.12, 0.28, 0.45 + k * 0.45), 6, rot=(0, -s * math.pi / 2, 0))
    rbox('navy', (4.94, 0.7, 0.42), (0, 0, 3.55), 0.05, 2)
    for k in range(9):
        lathe('steel', [(0.018, 0), (0.03, 0.07)], (-1.8 + k * 0.45, 0.28, 3.28), 6)
    letters('NIGHT WASH', 'glow_cyan', 0, -0.36, 3.55, 0.3, depth=0.01)
    finish('wash_gate')
    lathe('steel', [(0.05, 0.1), (0.05, 3.15)], (0, 0, 0), 8)  # вертикальная щётка: пушистый ворс спиралью
    for k in range(15):  # ворс слоями
        lathe('blue' if k % 5 else 'ice', [(0.1, 0), (0.37 + 0.03 * (k % 2), 0.02), (0.4 + 0.03 * (k % 2), 0.06), (0.1, 0.11)], (0, 0, 0.16 + k * 0.118), 22, 0.2, 11, caps=False)
    finish('wash_brush')
    lathe('steel', [(0.05, -2.1), (0.05, 2.1)], (0, 0, 0), 8)
    for k in range(15):
        lathe('blue' if k % 5 else 'ice', [(0.1, 0), (0.32 + 0.03 * (k % 2), 0.02), (0.35 + 0.03 * (k % 2), 0.06), (0.1, 0.11)], (0, 0, -0.9 + k * 0.118), 22, 0.2, 11, caps=False)
    for o in PARTS:
        o.data.transform(Matrix.Rotation(math.pi / 2, 4, 'Y'))
    finish('wash_roller')
    for s in (-1, 1):
        x = s * 1.95
        rbox('red', (0.46, 0.5, 0.4), (x - s * 0.1, 0, 0.05), 0.04, 2)
        for y in (-1.0, 1.0):
            tube('red', [(x - s * 0.2, 0.15 if y > 0 else -0.15, 0), (s * 0.62, y, 0)], 0.07, 4, 1)
            lathe('black', [(0.1, 0), (0.1, 0.14)], (s * 0.62, y, 0), 10)
    finish('lift_arms')
    # пистолет: носик смотрит вперёд (−Y), рукоятка вниз; ноль — кончик носика
    tube('steel', [(0, 0, 0), (0, 0.16, 0.035), (0, 0.26, 0.05)], 0.0125, 8, 4)
    rbox('green', (0.05, 0.19, 0.075), (0, 0.34, 0.045), 0.02, 2)
    tube('black', [(0, 0.38, 0.03), (0, 0.43, -0.03), (0, 0.45, -0.14)], 0.021, 8, 3)
    tube('steel', [(0, 0.3, 0.0), (0, 0.35, -0.075), (0, 0.42, -0.1)], 0.006, 6, 3)
    lathe('black', [(0.026, 0), (0.026, 0.05), (0.018, 0.07)], (0, 0.45, -0.2), 8)
    finish('fuel_nozzle')
    rbox('red', (0.17, 0.34, 0.4), (0, 0, 0.2), 0.03, 2)
    tube('red', [(0, -0.1, 0.4), (0, -0.08, 0.46), (0, 0.08, 0.46), (0, 0.1, 0.4)], 0.014, 6, 4)
    tube('black', [(0, -0.15, 0.4), (0, -0.24, 0.45), (0, -0.36, 0.42)], 0.016, 6, 4)
    finish('jerrycan')
    rbox('black', (0.07, 0.17, 0.09), (0, 0.06, 0), 0.02, 2)  # пневмогайковёрт
    rbox('red', (0.075, 0.07, 0.095), (0, 0.0, 0), 0.02, 2)
    rbox('black', (0.045, 0.06, 0.15), (0, 0.09, -0.11), 0.015, 2)
    lathe('steel', [(0.018, 0), (0.018, 0.09)], (0, -0.03, 0), 8, rot=(math.pi / 2, 0, 0))
    finish('air_wrench')


want = sys.argv[2].split(',') if len(sys.argv) > 2 else ['club', 'eventbar', 'hall', 'library', 'cinema', 'games', 'park']
for name in want:
    globals()[name]()
for o in list(bpy.context.scene.objects):
    print(o.name, sum(len(p.vertices) - 2 for p in o.data.polygons), [round(v, 1) for v in o.dimensions])
bpy.ops.export_scene.gltf(filepath=str(OUT), export_format='GLB', export_yup=True, export_apply=True, export_texcoords=False, export_materials='EXPORT', export_animations=False)
