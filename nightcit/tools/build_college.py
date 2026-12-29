"""Медицинский колледж изнутри: вестибюль с гардеробом, коридор, кабинет анатомии, кабинет практики, лаборатория, столовая. Нужен bpy.
  python tools/build_college.py [куда.glb], потом сжать: node pack_models.mjs college.glb public/models/college.glb
Серая доска, белая плитка, плакат с ладонью, рыжие столы и телевизор на кронштейне — с открытой фотографии кабинета этого колледжа;
план комнат и остальная обстановка придуманы.
Координаты: x — вправо, y — вглубь здания, вход у y = 0, метры настоящие. Матовые вещи сливаются в один материал, цвет лежит в вершинах."""
import math
import random
import sys
from pathlib import Path

import bpy
import bmesh
from mathutils import Matrix, Vector

from kit3d import MATS, PARTS, ball, finish, lathe, mat, move, obj_from, rbox, tube

OUT = Path(sys.argv[1]) if len(sys.argv) > 1 else Path(__file__).resolve().parent.parent / 'public' / 'models' / 'college.glb'
H, LOW = 3.3, 1.45  # потолок и верх крашеной панели
random.seed(54)
for name, color, *more in (
    ('white', (240, 240, 236), 0.8), ('ceiling', (238, 239, 238), 0.9), ('mint', (158, 200, 190), 0.7), ('tile', (232, 238, 238), 0.4), ('seam', (178, 190, 190), 0.8), ('floor', (176, 160, 138), 0.6),
    ('floor_b', (150, 136, 118), 0.6), ('lino', (120, 146, 150), 0.6), ('lino_b', (106, 132, 138), 0.6), ('granite', (150, 148, 146), 0.5), ('granite_b', (126, 124, 124), 0.5), ('orange', (222, 132, 48), 0.5),
    ('wood', (182, 134, 84), 0.6), ('wood_dark', (116, 76, 46), 0.6), ('door', (226, 222, 212), 0.6), ('board', (96, 106, 104), 0.8), ('blue', (38, 98, 180), 0.6), ('red', (196, 42, 40), 0.6),
    ('green', (52, 130, 88), 0.7), ('black', (28, 29, 32), 0.6), ('grey', (132, 136, 142), 0.7), ('paper', (244, 240, 226), 0.9), ('ink', (52, 54, 62), 0.9), ('bone', (232, 222, 196), 0.6),
    ('skin', (226, 178, 146), 0.7), ('lung', (206, 104, 108), 0.7), ('cloth', (236, 240, 244), 0.95), ('sheet', (170, 206, 214), 0.95), ('coat_a', (54, 58, 74), 0.95), ('coat_b', (124, 44, 48), 0.95), ('coat_c', (92, 98, 74), 0.95),
    ('leaf', (58, 120, 62), 0.7), ('leaf_b', (98, 152, 74), 0.7), ('clay', (186, 106, 72), 0.85), ('soup', (206, 112, 48), 0.5), ('bread', (208, 150, 82), 0.8), ('yellow', (240, 196, 60), 0.6), ('bottle', (126, 74, 34), 0.4),
    ('steel', (184, 188, 194), 0.28, 0.9), ('glass', (204, 226, 232), 0.05, 0.1, 0, 0.16), ('screen_ecg', (8, 14, 18), 0.2),
    ('glow_lamp', (255, 252, 244), 0.5), ('glow_day', (206, 226, 246), 0.5), ('glow_green', (60, 230, 120), 0.5), ('glow_red', (255, 60, 50), 0.5)):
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


def grid(material, corner, along, up, step=0.9, checker=None):
    """Плоскость из клеток: в углах клеток потом ляжет мягкая тень. checker — второй цвет в шахматном порядке."""
    corner, along, up = Vector(corner), Vector(along), Vector(up)
    n, m = max(1, math.ceil(along.length / step)), max(1, math.ceil(up.length / step))
    for odd in ((0, 1) if checker else (None,)):
        bm = bmesh.new()
        v = {}
        dot = lambda i, j: v.setdefault((i, j), None) or v.__setitem__((i, j), bm.verts.new(corner + along * i / n + up * j / m)) or v[(i, j)]
        for i in range(n):
            for j in range(m):
                if odd is None or (i + j) % 2 == odd:
                    bm.faces.new((dot(i, j), dot(i + 1, j), dot(i + 1, j + 1), dot(i, j + 1)))
        me = bpy.data.meshes.new('m')
        bm.to_mesh(me)
        bm.free()
        me.materials.append(MATS[checker if odd else material])
        o = bpy.data.objects.new('o', me)
        bpy.context.collection.objects.link(o)
        PARTS.append(o)


def wall(ax, ay, bx, by, low='mint', holes=(), high='white', split=LOW):
    """Стена комнаты; внутренняя сторона слева по ходу от a к b. holes — [(от, до, низ, верх)] в метрах вдоль стены."""
    a, d = Vector((ax, ay, 0)), Vector((bx - ax, by - ay, 0))
    long = d.length
    d /= long
    cuts = sorted({0, long, *(h for hole in holes for h in hole[:2])})
    for u0, u1 in zip(cuts, cuts[1:]):
        hole = next((h for h in holes if h[0] <= u0 + 0.01 and h[1] >= u1 - 0.01), None)
        for z0, z1 in ([(0, H)] if not hole else [(0, hole[2]), (hole[3], H)]):
            for p, q, material in ((z0, min(z1, split), low), (max(z0, split), z1, high)):
                if q - p > 0.01:
                    # лицо наружу из стены в комнату
                    grid(material, a + d * u1 + Vector((0, 0, p)), -d * (u1 - u0), Vector((0, 0, q - p)))
        if not hole or hole[2] > 0.05:
            m = a + d * (u0 + u1) / 2
            o = rbox('wood_dark' if low == 'mint' else 'grey', (u1 - u0, 0.03, 0.09), (0, 0, 0.045), 0.0)
            o.data.transform(Matrix.Translation(m) @ Matrix.Rotation(math.atan2(d.y, d.x), 4, 'Z'))


def words(text, size, loc, material, turn=0, depth=0.004):
    c = bpy.data.curves.new('t', 'FONT')
    c.body, c.size, c.align_x, c.align_y, c.extrude, c.resolution_u = text, size, 'CENTER', 'CENTER', depth, 1
    o = bpy.data.objects.new('t', c)
    bpy.context.collection.objects.link(o)
    me = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    bpy.data.objects.remove(o)
    me.materials.clear()
    me.materials.append(MATS[material])
    out = bpy.data.objects.new('o', me)
    bpy.context.collection.objects.link(out)
    PARTS.append(out)
    return move(out, loc, (math.pi / 2, 0, math.radians(turn)))


def rod(material, a, b, r, seg=6):
    a, b = Vector(a), Vector(b)
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, segments=seg, radius1=r, radius2=r, depth=(b - a).length)
    o = obj_from(bm, material)
    o.data.transform(Matrix.Translation((a + b) / 2) @ (b - a).to_track_quat('Z', 'Y').to_matrix().to_4x4())
    return o


def lamps(points):
    for x, y in points:
        rbox('white', (1.24, 0.32, 0.03), (x, y, H - 0.02), 0.0)
        rbox('glow_lamp', (1.16, 0.24, 0.012), (x, y, H - 0.04), 0.0)


def ceiling(x0, y0, x1, y1):
    grid('ceiling', (x0, y1, H), (x1 - x0, 0, 0), (0, y0 - y1, 0), 1.2)
    n, m = round((x1 - x0) / 0.6), round((y1 - y0) / 0.6)
    for i in range(1, n):
        rbox('seam', (0.015, y1 - y0, 0.006), (x0 + (x1 - x0) * i / n, (y0 + y1) / 2, H - 0.003), 0.0)
    for i in range(1, m):
        rbox('seam', (x1 - x0, 0.015, 0.006), ((x0 + x1) / 2, y0 + (y1 - y0) * i / m, H - 0.003), 0.0)


def window(x, wide=2.4, z0=0.9, z1=2.75):
    """Окно в северной стене (y = 0 местных, комната со стороны минус Y): рама, подоконник, батарея."""
    grid('glow_day', (x - wide / 2, 0.12, z0), (wide, 0, 0), (0, 0, z1 - z0), 1.5)
    for u in (-wide / 2, -wide / 6, wide / 6, wide / 2):
        rbox('white', (0.07, 0.1, z1 - z0), (x + u, 0.05, (z0 + z1) / 2), 0.0)
    for z in (z0, z1, z0 + (z1 - z0) * 0.72):
        rbox('white', (wide, 0.1, 0.07), (x, 0.05, z), 0.0)
    rbox('white', (wide + 0.2, 0.32, 0.04), (x, -0.08, z0), 0.01)
    for k in range(round(wide / 0.14)):
        rbox('white', (0.1, 0.1, 0.58), (x - wide / 2 + 0.1 + k * 0.14, -0.12, 0.45), 0.03)
    for s in (-1, 1):  # жалюзи полосами по краям
        for k in range(5):
            rbox('cloth', (0.085, 0.012, z1 - z0 + 0.1), (x + s * (wide / 2 - k * 0.1), -0.05, (z0 + z1) / 2 + 0.04), 0.0, rot=(0, 0, 0.7))


def opened(x, y, title, turn=0, lean=100):
    """Открытая дверь: коробка в стене и створка внутрь; табличка сбоку. Проём шириной 1.1 вдоль местной x."""
    with place(x, y, turn):
        for s in (-1, 1):
            rbox('white', (0.07, 0.2, 2.2), (s * 0.57, 0, 1.1), 0.0)
        rbox('white', (1.21, 0.2, 0.07), (0, 0, 2.2), 0.0)
        n = len(PARTS)
        rbox('door', (1.06, 0.045, 2.14), (0.53, 0, 1.07), 0.01)
        rbox('glass', (0.5, 0.05, 0.6), (0.53, 0, 1.6), 0.0)
        for s in (-1, 1):
            rbox('steel', (0.13, 0.03, 0.03), (0.95, s * 0.05, 1.02), 0.008)
        for o in PARTS[n:]:
            o.data.transform(Matrix.Translation((-0.53, 0.06, 0)) @ Matrix.Rotation(math.radians(lean), 4, 'Z'))
        rbox('blue', (0.5, 0.02, 0.22), (0.95, -0.12, 1.75), 0.0)
        words(title, 0.075, (0.95, -0.135, 1.75), 'paper', 0, 0.002)


def chair(x, y, turn=0, seat='orange'):
    with place(x, y, turn):
        rbox(seat, (0.4, 0.38, 0.025), (0, 0, 0.45), 0.01)
        rbox(seat, (0.4, 0.025, 0.2), (0, 0.2, 0.74), 0.01, rot=(-0.12, 0, 0))
        for s in (-1, 1):
            tube('grey', [(s * 0.18, -0.17, 0), (s * 0.18, -0.16, 0.43), (s * 0.18, 0.17, 0.43)], 0.012, 4, 1)
            tube('grey', [(s * 0.18, 0.2, 0), (s * 0.18, 0.18, 0.44), (s * 0.18, 0.21, 0.82)], 0.012, 4, 1)


def desk(x, y, turn=0, wide=1.25, top='orange'):
    with place(x, y, turn):
        rbox(top, (wide, 0.52, 0.03), (0, 0, 0.75), 0.008)
        rbox('wood', (wide - 0.12, 0.02, 0.32), (0, -0.2, 0.56), 0.0)
        for s in (-1, 1):
            for t in (-1, 1):
                rbox('grey', (0.035, 0.035, 0.73), (s * (wide / 2 - 0.06), t * 0.21, 0.365), 0.0)
            rbox('grey', (0.035, 0.42, 0.03), (s * (wide / 2 - 0.06), 0, 0.12), 0.0)


def poster(kind, x, z, w=0.7, h=1.0):
    """Плакат на стене y = 0, лицом к минус Y."""
    y = -0.012
    rbox('paper', (w, 0.01, h), (x, y, z), 0.0)
    for s in (-1, 1):
        rod('wood', (x - w / 2 - 0.02, y - 0.01, z + s * h / 2), (x + w / 2 + 0.02, y - 0.01, z + s * h / 2), 0.014)
    y -= 0.012
    if kind == 'hand':  # точки на ладони
        ball('skin', 0.17 * w / 0.7, (x, y, z - 0.12), (0.95, 0.04, 1.1), 2)
        for k, (u, v, long) in enumerate(((-0.17, 0.02, 0.2), (-0.1, 0.16, 0.24), (0, 0.19, 0.27), (0.09, 0.16, 0.24), (0.17, 0.09, 0.18))):
            tube('skin', [(x + u * 0.7, y, z - 0.08), (x + u * 1.0, y, z + v * 0.7), (x + u * 1.35, y, z + v * 0.7 + long * 0.75)], 0.026, 6, 2)
        for k in range(14):
            lathe('red' if k % 3 else 'blue', [(0.008, 0), (0.008, 0.004)], (x + math.sin(k * 2.4) * 0.12, y - 0.03, z - 0.14 + math.cos(k * 1.7) * 0.13), 6, rot=(math.pi / 2, 0, 0))
        for k in range(5):
            rbox('ink', (0.12, 0.004, 0.006), (x - w / 2 + 0.1, y, z + h / 2 - 0.1 - k * 0.025), 0.0)
            rbox('ink', (0.12, 0.004, 0.006), (x + w / 2 - 0.1, y, z - h / 2 + 0.08 + k * 0.025), 0.0)
    elif kind == 'heart':
        ball('red', 0.17, (x - 0.02, y, z), (1, 0.05, 1.15), 2, (0, 0.4, 0))
        ball('lung', 0.1, (x + 0.1, y - 0.004, z + 0.08), (1, 0.05, 1), 2)
        tube('red', [(x, y, z + 0.14), (x + 0.02, y, z + 0.27), (x + 0.12, y, z + 0.26), (x + 0.13, y, z + 0.12)], 0.03, 6, 3)
        tube('blue', [(x - 0.1, y, z + 0.3), (x - 0.11, y, z), (x - 0.1, y, z - 0.22)], 0.024, 6, 3)
        for k in range(6):
            rbox('ink', (0.13, 0.004, 0.007), (x + (0.22 if k % 2 else -0.24), y, z + 0.28 - k * 0.1), 0.0)
    elif kind == 'body':
        with_body(x, y, z - h * 0.46, h * 0.9, 'skin')
        tube('red', [(x, y - 0.02, z + 0.25), (x, y - 0.02, z), (x - 0.06, y - 0.02, z - 0.3)], 0.007, 4, 3)
        tube('blue', [(x + 0.015, y - 0.02, z + 0.25), (x + 0.015, y - 0.02, z), (x + 0.07, y - 0.02, z - 0.3)], 0.007, 4, 3)
    elif kind == 'eye':
        ball('cloth', 0.24, (x, y, z), (1.1, 0.04, 0.62), 2)
        ball('blue', 0.11, (x, y - 0.006, z), (1, 0.05, 1), 2)
        ball('black', 0.05, (x, y - 0.01, z), (1, 0.05, 1), 2)
        for k in range(5):
            rbox('ink', (0.4 - k * 0.05, 0.004, 0.008), (x, y, z - 0.26 - k * 0.03), 0.0)
    else:  # стенд с расписанием
        rbox('blue', (w - 0.06, 0.006, 0.12), (x, y, z + h / 2 - 0.1), 0.0)
        words(kind, 0.07, (x, y - 0.006, z + h / 2 - 0.1), 'paper', 0, 0.001)
        cols, rows = max(2, round(w / 0.3)), 6
        for i in range(cols):
            for j in range(rows):
                rbox(('cloth', 'yellow', 'sheet')[(i * 3 + j) % 3], (w / cols - 0.05, 0.004, (h - 0.3) / rows - 0.02), (x - w / 2 + (i + 0.5) * w / cols, y, z + h / 2 - 0.24 - (j + 0.5) * (h - 0.3) / rows), 0.0)
                rbox('ink', (w / cols - 0.12, 0.005, 0.008), (x - w / 2 + (i + 0.5) * w / cols, y - 0.002, z + h / 2 - 0.24 - (j + 0.5) * (h - 0.3) / rows), 0.0)


def with_body(x, y, z, tall, material):
    """Плоский силуэт человека в рост tall."""
    k = tall / 1.75
    ball(material, 0.11 * k, (x, y, z + 1.63 * k), (0.85, 0.12, 1.1), 1)
    ball(material, 0.2 * k, (x, y, z + 1.2 * k), (1, 0.1, 1.5), 1)
    ball(material, 0.17 * k, (x, y, z + 0.92 * k), (1, 0.1, 0.8), 1)
    for s in (-1, 1):
        tube(material, [(x + s * 0.18 * k, y, z + 1.4 * k), (x + s * 0.3 * k, y, z + 1.1 * k), (x + s * 0.34 * k, y, z + 0.8 * k)], 0.045 * k, 5, 2)
        tube(material, [(x + s * 0.09 * k, y, z + 0.9 * k), (x + s * 0.11 * k, y, z + 0.45 * k), (x + s * 0.1 * k, y, z)], 0.065 * k, 5, 2)


def plant(x, y, z=0, tall=1.0):
    lathe('clay', [(0.12, 0), (0.19, 0.28), (0.2, 0.32), (0.17, 0.32)], (x, y, z), 12)
    for i in range(13):
        a, up = i * 2.4, 0.5 + (i % 5) * 0.12
        tube('leaf' if i % 3 else 'leaf_b', [(x, y, z + 0.3), (x + math.cos(a) * 0.1, y + math.sin(a) * 0.1, z + 0.3 + up * tall * 0.7), (x + math.cos(a) * 0.38, y + math.sin(a) * 0.38, z + 0.25 + up * tall)], (0.012, 0.03), 4, 2)


def skeleton(x, y, turn=0):
    with place(x, y, turn):
        lathe('grey', [(0.26, 0), (0.26, 0.03), (0.03, 0.06)], (0, 0.08, 0), 10)
        rod('steel', (0, 0.1, 0.03), (0, 0.1, 1.92), 0.012)
        tube('steel', [(0, 0.1, 1.9), (0, 0.06, 1.95), (0, 0, 1.86)], 0.008, 4, 3)
        ball('bone', 0.1, (0, 0, 1.73), (0.8, 1, 0.92), 2)
        rbox('bone', (0.1, 0.1, 0.07), (0, -0.04, 1.62), 0.03)
        for s in (-1, 1):
            ball('black', 0.024, (s * 0.034, -0.083, 1.725), (1, 0.5, 1), 1)
        ball('black', 0.014, (0, -0.092, 1.685), (0.8, 0.5, 1.2), 1)
        for k in range(6):
            rbox('cloth', (0.012, 0.012, 0.022), (-0.035 + k * 0.014, -0.088, 1.632), 0.0)
        for k in range(16):  # позвоночник
            z = 1.58 - k * 0.04
            ball('bone', 0.023, (0, 0.03 + math.sin(k * 0.35) * 0.02, z), (1, 1.2, 0.72), 1)
        for k in range(9):  # рёбра
            z, r = 1.47 - k * 0.042, 0.1 + 0.05 * math.sin((k + 1.5) / 10 * math.pi)
            for s in (-1, 1):
                tube('bone', [(0, 0.05, z), (s * r, 0.05, z - 0.01), (s * r * 1.12, -0.02, z - 0.04), (s * r * 0.6, -0.1, z - 0.07), (s * 0.02, -0.11, z - 0.05 if k < 7 else z - 0.08)], 0.0075, 4, 3)
        rbox('bone', (0.035, 0.014, 0.27), (0, -0.112, 1.3), 0.005)
        for s in (-1, 1):
            tube('bone', [(0, -0.08, 1.49), (s * 0.1, -0.06, 1.51), (s * 0.19, 0, 1.49)], 0.01, 5, 2)
            ball('bone', 0.06, (s * 0.11, 0.07, 1.39), (0.8, 0.2, 1.2), 1)
            ball('bone', 0.09, (s * 0.075, 0.02, 0.96), (0.85, 0.5, 1), 1, (0, s * 0.4, 0))
            for a, b, r in (((0.19, 0, 1.47), (0.22, 0.01, 1.16), 0.016), ((0.215, 0.012, 1.14), (0.24, -0.04, 0.88), 0.011), ((0.235, 0.0, 1.14), (0.262, -0.035, 0.88), 0.009),
                            ((0.1, 0, 0.92), (0.085, -0.01, 0.5), 0.02), ((0.08, 0, 0.47), (0.08, 0.02, 0.1), 0.016), ((0.1, 0, 0.47), (0.1, 0.02, 0.1), 0.008)):
                rod('bone', (s * a[0], a[1], a[2]), (s * b[0], b[1], b[2]), r)
                ball('bone', r * 1.6, (s * a[0], a[1], a[2]), sub=1)
                ball('bone', r * 1.5, (s * b[0], b[1], b[2]), sub=1)
            for k in range(4):
                rod('bone', (s * (0.235 + k * 0.012), -0.04, 0.86), (s * (0.225 + k * 0.02), -0.06, 0.72), 0.005, 4)
            rbox('bone', (0.06, 0.2, 0.035), (s * 0.09, -0.05, 0.085), 0.015)


def microscope(x, y, z, turn=0):
    with place(x, y, turn, z):
        rbox('white', (0.16, 0.2, 0.035), (0, 0, 0.018), 0.012)
        tube('white', [(0, 0.08, 0.03), (0, 0.1, 0.15), (0, 0.07, 0.26), (0, 0, 0.3)], 0.024, 6, 3)
        rbox('black', (0.12, 0.12, 0.012), (0, -0.01, 0.13), 0.004)
        lathe('black', [(0.02, 0), (0.028, 0.05)], (0, -0.02, 0.2), 8)
        rod('black', (0, -0.02, 0.17), (0, -0.02, 0.21), 0.01)
        rod('white', (0, 0, 0.27), (0, -0.1, 0.36), 0.026, 8)
        for s in (-1, 1):
            rod('black', (s * 0.028, -0.08, 0.35), (s * 0.028, -0.14, 0.4), 0.014)
            lathe('black', [(0.022, 0), (0.022, 0.02)], (s * 0.05, 0.09, 0.09), 8, rot=(0, math.pi / 2, 0))


def cupboard(x, y, turn=0, wide=1.2, stuff='flask'):
    """Шкаф со стеклом и полками, спиной к местной +Y."""
    with place(x, y, turn):
        rbox('white', (wide, 0.4, 0.8), (0, 0, 0.4), 0.006)
        for s in (-1, 1):
            rbox('door', (wide / 2 - 0.03, 0.02, 0.7), (s * wide / 4, -0.21, 0.42), 0.004)
            rbox('steel', (0.02, 0.03, 0.14), (s * 0.05, -0.225, 0.55), 0.0)
            rbox('white', (0.03, 0.4, 1.15), (s * (wide / 2 - 0.015), 0, 1.37), 0.0)
        rbox('white', (wide, 0.03, 1.15), (0, 0.185, 1.37), 0.0)
        for z in (0.82, 1.2, 1.57, 1.93):
            rbox('white', (wide, 0.4, 0.025), (0, 0, z), 0.0)
        rbox('glass', (wide - 0.05, 0.01, 1.1), (0, -0.19, 1.37), 0.0)
        for z in (0.835, 1.215, 1.585):
            u = -wide / 2 + 0.12
            while u < wide / 2 - 0.1:
                k = random.random()
                if stuff == 'book':
                    h = random.uniform(0.2, 0.28)
                    w = random.uniform(0.025, 0.05)
                    rbox(random.choice(('red', 'blue', 'green', 'coat_a', 'wood_dark', 'yellow', 'paper')), (w - 0.003, 0.2, h), (u, -0.02, z + h / 2), 0.0)
                    u += w
                    continue
                if k < 0.4:
                    lathe(random.choice(('sheet', 'yellow', 'lung', 'green')), [(0.055, 0), (0.06, 0.02), (0.018, 0.12), (0.018, 0.17)], (u, 0, z), 9)
                elif k < 0.75:
                    lathe('bottle', [(0.035, 0), (0.035, 0.12), (0.014, 0.15), (0.016, 0.18)], (u, 0, z), 8)
                else:
                    rbox('cloth', (0.12, 0.12, 0.09), (u, 0, z + 0.045), 0.006)
                    rbox('red', (0.06, 0.004, 0.02), (u, -0.063, z + 0.05), 0.0)
                    rbox('red', (0.02, 0.004, 0.06), (u, -0.063, z + 0.05), 0.0)
                u += 0.15


def bed(x, y, turn=0, patient=True):
    """Больничная кровать, изголовьем к местной +Y."""
    with place(x, y, turn):
        for s in (-1, 1):
            for t in (-1, 1):
                rod('steel', (s * 0.38, t * 0.9, 0.08), (s * 0.38, t * 0.9, 0.42), 0.02)
                lathe('black', [(0.05, -0.015), (0.05, 0.015)], (s * 0.38, t * 0.9, 0.05), 10, rot=(0, math.pi / 2, 0))
            tube('steel', [(s * 0.46, -0.5, 0.5), (s * 0.46, -0.48, 0.8), (s * 0.46, 0.4, 0.8), (s * 0.46, 0.42, 0.5)], 0.013, 5, 3)
        rbox('grey', (0.88, 1.96, 0.07), (0, 0, 0.45), 0.01)
        rbox('cloth', (0.86, 1.9, 0.14), (0, 0, 0.55), 0.05, 2)
        rbox('door', (0.9, 0.04, 0.5), (0, 1.0, 0.72), 0.02, 2)
        rbox('door', (0.9, 0.04, 0.32), (0, -1.0, 0.62), 0.02, 2)
        rbox('cloth', (0.6, 0.38, 0.12), (0, 0.72, 0.68), 0.05, 2)
        if patient:
            ball('skin', 0.105, (0, 0.7, 0.83), (0.82, 1.05, 0.9), 2)
            ball('black', 0.03, (0, 0.63, 0.91), (0.7, 0.4, 0.2), 1)
            rbox('sheet', (0.62, 1.35, 0.22), (0, -0.2, 0.7), 0.1, 3)
            rbox('sheet', (0.87, 1.2, 0.05), (0, -0.3, 0.63), 0.02, 2)
            for s in (-1, 1):
                tube('skin', [(s * 0.24, 0.42, 0.74), (s * 0.31, 0.15, 0.78), (s * 0.24, -0.1, 0.83)], 0.04, 6, 3)
        else:
            rbox('sheet', (0.88, 0.8, 0.05), (0, -0.52, 0.64), 0.02, 2)


def drip(x, y):
    for k in range(5):
        a = k * math.tau / 5
        rod('steel', (x, y, 0.1), (x + math.cos(a) * 0.26, y + math.sin(a) * 0.26, 0.05), 0.012, 5)
    rod('steel', (x, y, 0.08), (x, y, 1.9), 0.012)
    rod('steel', (x - 0.12, y, 1.88), (x + 0.12, y, 1.88), 0.008)
    rbox('sheet', (0.12, 0.03, 0.22), (x + 0.1, y, 1.73), 0.014, 2)
    tube('cloth', [(x + 0.1, y, 1.62), (x + 0.12, y - 0.05, 1.3), (x + 0.2, y - 0.25, 0.95)], 0.004, 4, 4)


# ---------- комнаты ----------
def hall():
    grid('granite', (-6, 0, 0), (12, 0, 0), (0, 8, 0), 0.6, 'granite_b')
    ceiling(-6, 0, 6, 8)
    # стены: юг с дверями и окнами, запад с окном гардероба, восток с проходом в столовую, север открыт в коридор
    wall(-6, 0, 6, 0, holes=((1.0, 3.6, 0.9, 2.75), (4.4, 7.6, 0, 2.6), (8.4, 11, 0.9, 2.75)))
    wall(6, 0, 6, 8, holes=((3, 5.2, 0, 2.4),))
    wall(-6, 8, -6, 0, holes=((1.6, 5.6, 1.0, 2.5),))
    for x in (-3.7, 3.7):
        with place(x, 0, 180):
            window(0, 2.6)
    for i in range(4):  # двери на улицу
        x = -1.2 + i * 0.8
        grid('glow_day', (x + 0.4, -0.1, 0), (-0.8, 0, 0), (0, 0, 2.5), 1.3)
        for s in (-0.4, 0.4):
            rbox('white', (0.05, 0.08, 2.55), (x + s, -0.03, 1.27), 0.0)
        for z in (0.08, 1.0, 2.1, 2.55):
            rbox('white', (0.8, 0.08, 0.06), (x, -0.03, z), 0.0)
        if i in (1, 2):
            rod('steel', (x + (0.3 if i == 1 else -0.3), 0.06, 0.8), (x + (0.3 if i == 1 else -0.3), 0.06, 1.4), 0.014)
    rbox('coat_a', (3, 1.5, 0.015), (0, 0.9, 0.008), 0.0)
    rbox('glow_green', (0.44, 0.03, 0.16), (0, 0.03, 2.85), 0.0)
    words('ШЫҒУ', 0.1, (0, 0.055, 2.85), 'paper', 180, 0.002)
    # проход в столовую: порог и откосы
    rbox('wood_dark', (0.16, 2.2, 0.012), (6.05, 4.1, 0.004), 0.0)
    for y in (3.0, 5.2):
        rbox('white', (0.16, 0.08, 2.44), (6.05, y, 1.22), 0.0)
    rbox('white', (0.16, 2.28, 0.08), (6.05, 4.1, 2.4), 0.0)
    # пост охраны и турникет
    rbox('wood', (1.5, 0.6, 1.05), (3.9, 2.6, 0.53), 0.01)
    rbox('wood_dark', (1.6, 0.7, 0.04), (3.9, 2.6, 1.07), 0.01)
    rbox('black', (0.5, 0.03, 0.32), (4.1, 2.75, 1.3), 0.01)
    rbox('black', (0.16, 0.12, 0.05), (4.1, 2.75, 1.11), 0.0)
    chair(3.9, 3.3, 0, 'coat_a')
    for x in (-1.35, 1.35):
        rbox('steel', (0.28, 0.9, 0.95), (x, 3.0, 0.5), 0.05, 2)
        rbox('glow_green', (0.08, 0.16, 0.01), (x, 2.75, 0.98), 0.0)
        for k in range(2):
            s = 1 if x < 0 else -1
            rod('steel', (x + s * 0.14, 3.0, 0.88), (x + s * 0.5, 3.0 + (k - 0.3) * 0.25, 0.8 - k * 0.25), 0.018)
    # колонны, скамьи, растения
    for x in (-4.2, 4.2):
        rbox('white', (0.5, 0.5, H), (x, 6.6, H / 2), 0.02)
        rbox('mint', (0.52, 0.52, LOW), (x, 6.6, LOW / 2), 0.02)
    for x in (-5.4, 5.4):
        plant(x, 0.7, 0, 1.2)
    for y in (6.3,):
        with place(5.6, y, -90):
            rbox('wood', (1.6, 0.36, 0.05), (0, 0, 0.45), 0.01)
            for s in (-1, 1):
                rbox('grey', (0.05, 0.3, 0.43), (s * 0.65, 0, 0.21), 0.0)
    # стена почёта и флаги колледжа
    with place(-6, 1.4, 90):
        poster('КЕСТЕ', 0, 1.75, 1.7, 1.3)
    with place(6, 1.3, -90):
        poster('СТУДЕНТТЕР', 0, 1.8, 1.5, 1.1)
    # вывеска над проходом в коридор
    rbox('blue', (4.6, 0.06, 0.42), (0, 7.98, 2.95), 0.0)
    words('МЕДИЦИНА КОЛЛЕДЖІ', 0.24, (0, 7.94, 2.95), 'paper', 0, 0.006)
    lamps([(x, y) for x in (-3.6, 0, 3.6) for y in (1.5, 4, 6.5)])
    # стойка гардероба со стороны вестибюля
    with place(-6, 4.4, 90):
        rbox('wood_dark', (4.0, 0.5, 0.05), (0, 0, 1.0), 0.01)
        rbox('blue', (2.2, 0.03, 0.26), (0, -0.03, 2.72), 0.0)
        words('ГАРДЕРОБ', 0.16, (0, -0.05, 2.72), 'paper', 0, 0.003)


def cloak():
    """Гардероб за окном: вешалки с халатами и куртками."""
    grid('granite', (-9, 1, 0), (3, 0, 0), (0, 7, 0), 1.0)
    grid('ceiling', (-9, 8, H), (3, 0, 0), (0, -7, 0), 1.2)
    wall(-9, 8, -9, 1)
    wall(-9, 1, -6, 1)
    wall(-6, 8, -9, 8)
    for x in (-8.3, -7.4):
        rod('steel', (x, 1.4, 1.75), (x, 7.6, 1.75), 0.018)
        for y in (1.5, 4.5, 7.5):
            rod('steel', (x, y, 0), (x, y, 1.75), 0.018)
        for k in range(26):
            y = 1.7 + k * 0.23
            m = random.choice(('cloth', 'cloth', 'cloth', 'coat_a', 'coat_b', 'coat_c'))
            rbox(m, (0.42, random.uniform(0.09, 0.16), 0.95), (x, y, 1.16), 0.045, 1, (random.uniform(-0.04, 0.04), 0, 0))
            tube('steel', [(x, y, 1.62), (x, y, 1.72), (x + 0.03, y, 1.78)], 0.005, 3, 1)
    lamps([(-7.5, 2.8), (-7.5, 6)])


def corridor():
    grid('lino', (-14, 8, 0), (28, 0, 0), (0, 3.2, 0), 0.8, 'lino_b')
    ceiling(-14, 8, 14, 11.2)
    wall(-14, 8, -6, 8)
    wall(6, 8, 14, 8)
    wall(14, 11.2, -14, 11.2, holes=((7.8, 8.9, 0, 2.2), (13.45, 14.55, 0, 2.2), (19.1, 20.2, 0, 2.2)))
    for x, turn in ((-14, 90), (14, -90)):
        s = -1 if x < 0 else 1
        wall(x, 11.2 if s < 0 else 8, x, 8 if s < 0 else 11.2, holes=((0.4, 2.8, 0.9, 2.75),))
        with place(x, 9.6, turn):
            window(0, 2.4)
    for x in (-5.65, 0, 5.65):  # пороги
        rbox('wood_dark', (1.1, 0.16, 0.012), (x, 11.25, 0.004), 0.0)
    opened(-5.65, 11.2, 'АНАТОМИЯ')
    opened(0, 11.2, 'ПРАКТИКА')
    opened(5.65, 11.2, 'ЗЕРТХАНА')
    for x in (-11.5, -8.6, 3.0, 9.6):  # скамьи у стены кабинетов
        rbox('wood', (1.7, 0.36, 0.05), (x, 10.95, 0.46), 0.01)
        rbox('wood', (1.7, 0.04, 0.3), (x, 11.12, 0.75), 0.01)
        for s in (-1, 1):
            rbox('grey', (0.05, 0.3, 0.44), (x + s * 0.7, 10.95, 0.22), 0.0)
    with place(-10, 11.2, 0):
        poster('heart', 0, 1.95)
        poster('eye', -1.6, 1.95)
        poster('body', 1.5, 1.95, 0.6, 1.1)
    with place(9.4, 11.2, 0):
        poster('САБАҚ КЕСТЕСІ', 0, 1.9, 1.9, 1.15)
        poster('hand', 2.4, 1.95)
    with place(-9.6, 8, 180):
        poster('hand', -1.6, 1.95)
        poster('ҚҰТТЫҚТАЙМЫЗ', 0.6, 1.9, 1.9, 1.1)
    with place(10, 8, 180):
        poster('body', 0, 1.95, 0.7, 1.2)
        poster('heart', 1.7, 1.95)
    for x in (-13.4, 13.4):
        plant(x, 10.8, 0, 1.1)
    rbox('red', (0.5, 0.18, 0.7), (7.6, 8.1, 1.2), 0.02)  # пожарный шкаф
    rbox('cloth', (0.3, 0.01, 0.08), (7.6, 8.2, 1.35), 0.0)
    lathe('red', [(0.08, 0), (0.08, 0.42), (0.03, 0.5)], (8.2, 8.16, 0.05), 10)
    lamps([(x, 9.6) for x in range(-12, 13, 4)])


def anatomy():
    x0, x1, y0, y1 = -14, -4.65, 11.3, 18.5
    grid('floor', (x0, y0, 0), (x1 - x0, 0, 0), (0, y1 - y0, 0), 0.7, 'floor_b')
    ceiling(x0, y0, x1, y1)
    wall(x0, y0, x1, y0, 'tile', ((7.8, 8.9, 0, 2.2),), split=2.0)
    wall(x1, y0, x1, y1, 'tile', split=2.0)
    wall(x1, y1, x0, y1, 'tile', ((0.75, 3.35, 0.9, 2.75), (3.95, 6.55, 0.9, 2.75), (6.9, 9.0, 0.9, 2.75)), split=2.0)
    wall(x0, y1, x0, y0, 'tile', split=2.0)
    for z in (0.5, 1.0, 1.5, 2.0):  # швы белой плитки у доски
        rbox('seam', (0.004, y1 - y0, 0.012), (x0 + 0.003, (y0 + y1) / 2, z), 0.0)
        rbox('seam', (0.004, y1 - y0, 0.012), (x1 - 0.003, (y0 + y1) / 2, z), 0.0)
    for k in range(1, 22):
        rbox('seam', (0.004, 0.012, 2.0), (x0 + 0.003, y0 + k * 0.33, 1.0), 0.0)
    for x, w in ((-6.7, 2.6), (-9.9, 2.6), (-12.6, 2.1)):
        with place(x, y1):
            window(0, w)
    with place(x0, 14.9, 90):  # стена с доской, лицом на восток
        rbox('board', (3.4, 0.03, 1.25), (0, -0.03, 1.65), 0.0)
        for s in (-1, 1):
            rbox('wood', (0.05, 0.05, 1.33), (s * 1.72, -0.03, 1.65), 0.0)
            rbox('wood', (3.45, 0.05, 0.05), (0, -0.03, 1.65 + s * 0.65), 0.0)
        rbox('wood', (3.2, 0.09, 0.02), (0, -0.08, 1.0), 0.0)
        for k, m in enumerate(('cloth', 'yellow', 'cloth')):
            rod(m, (-0.4 + k * 0.12, -0.09, 1.02), (-0.33 + k * 0.12, -0.09, 1.02), 0.008)
        poster('hand', 0.55, 1.72, 0.8, 1.15)
        words('Ортан жілік — ең ұзын сүйек', 0.105, (-0.82, -0.05, 2.05), 'cloth', 0, 0.001)
        tube('cloth', [(-1.3, -0.05, 1.45), (-1.1, -0.05, 1.7), (-0.8, -0.05, 1.4), (-0.5, -0.05, 1.62), (-0.2, -0.05, 1.42)], 0.007, 4, 4)
        poster('body', 2.35, 1.6, 0.75, 1.35)
        poster('heart', -2.4, 1.6, 0.75, 1.1)
    # телевизор на кронштейне в углу
    with place(x0 + 0.55, y0 + 0.5, 125, 2.35):
        rbox('coat_a', (0.62, 0.5, 0.48), (0, 0.1, 0.3), 0.04, 2)
        rbox('screen_ecg', (0.46, 0.02, 0.35), (-0.04, -0.16, 0.31), 0.0)
        rbox('steel', (0.7, 0.55, 0.03), (0, 0.1, 0.03), 0.0)
        rod('steel', (0, 0.1, 0.02), (0, 0.45, -0.35), 0.02)
    # стол преподавателя и скелет
    desk(-12.3, 14.6, -90, 1.6)
    chair(-13.0, 14.6, 90, 'wood')
    rbox('paper', (0.3, 0.22, 0.012), (-12.35, 14.85, 0.775), 0.0, rot=(0, 0, 0.3))
    rbox('blue', (0.24, 0.17, 0.05), (-12.25, 14.25, 0.79), 0.0, rot=(0, 0, 0.1))
    skeleton(-12.9, 17.0, 70)
    # рыжие столы в два ряда проходов, лицом к доске
    for i in range(4):
        for j in range(3):
            x, y = -10.6 + i * 1.42, 12.95 + j * 1.75
            desk(x, y, 90, 1.25)
            for s in (-1, 1):
                chair(x + 0.5, y + s * 0.3, -90 + random.uniform(-6, 6))
                if random.random() < 0.7:
                    rbox('paper', (0.22, 0.3, 0.008), (x + 0.04, y + s * 0.3, 0.77), 0.0, rot=(0, 0, random.uniform(-0.3, 0.3)))
                if random.random() < 0.4:
                    rbox(random.choice(('blue', 'red', 'green')), (0.17, 0.23, 0.03), (x - 0.1, y + s * 0.28, 0.785), 0.0, rot=(0, 0, random.uniform(-0.5, 0.5)))
    cupboard(-4.88, 16.6, -90, 1.3, 'book')
    cupboard(-4.88, 15.2, -90, 1.3, 'flask')
    lamps([(x, y) for x in (-12, -9.3, -6.5) for y in (13.2, 16.4)])


def practice():
    x0, x1, y0, y1 = -4.55, 4.55, 11.3, 18.5
    grid('lino', (x0, y0, 0), (x1 - x0, 0, 0), (0, y1 - y0, 0), 0.9)
    ceiling(x0, y0, x1, y1)
    wall(x0, y0, x1, y0, 'tile', ((4.0, 5.1, 0, 2.2),))
    wall(x1, y0, x1, y1, 'tile')
    wall(x1, y1, x0, y1, 'tile', ((0.7, 3.1, 0.9, 2.75), (3.35, 5.75, 0.9, 2.75), (6.0, 8.4, 0.9, 2.75)))
    wall(x0, y1, x0, y0, 'tile')
    for x in (2.65, 0, -2.65):
        with place(x, y1):
            window(0, 2.4)
    # три кровати изголовьем к окнам, ширма, капельницы, монитор
    for x, who in ((-3.4, True), (-0.9, False), (3.3, True)):
        bed(x, 17.0, 0, who)
        rbox('white', (0.45, 0.42, 0.68), (x + 0.85, 17.7, 0.34), 0.01)
        rbox('door', (0.4, 0.02, 0.24), (x + 0.85, 17.48, 0.5), 0.0)
    drip(-2.55, 17.1)
    drip(2.5, 17.5)
    with place(4.35, 16.2, -90):
        rbox('white', (0.5, 0.16, 0.36), (0, 0, 1.5), 0.02, 2)
        rbox('screen_ecg', (0.42, 0.01, 0.27), (0, -0.086, 1.51), 0.0)
        for c, z in (('glow_green', 1.58), ('glow_red', 1.51)):
            tube(c, [(-0.19 + k * 0.03, -0.095, z + (0.05 if k % 4 == 1 else -0.02 if k % 4 == 2 else 0)) for k in range(13)], 0.0035, 3, 1)
    for k in range(7):  # ширма
        y = 15.95 + k * 0.33
        rbox('sheet', (0.02, 0.32, 1.45), (-2.12 + (0.04 if k % 2 else 0), y, 1.05), 0.0, rot=(0, 0, 0.14 if k % 2 else -0.14))
    rod('steel', (-2.1, 15.75, 1.8), (-2.1, 18.1, 1.8), 0.012)
    rod('steel', (-2.1, 15.75, 0), (-2.1, 15.75, 1.8), 0.016)
    # столик с инструментами
    with place(1.0, 17.3):
        for z in (0.35, 0.82):
            rbox('steel', (0.62, 0.42, 0.02), (0, 0, z), 0.006)
        for s in (-1, 1):
            for t in (-1, 1):
                rod('steel', (s * 0.29, t * 0.19, 0.05), (s * 0.29, t * 0.19, 0.9), 0.01)
        rbox('cloth', (0.36, 0.26, 0.015), (0.04, 0, 0.838), 0.0)
        for k in range(4):
            rod('steel', (-0.08 + k * 0.07, -0.08, 0.852), (-0.08 + k * 0.07, 0.09, 0.852), 0.005)
        rbox('red', (0.16, 0.12, 0.1), (-0.2, 0.1, 0.4), 0.01)
    # стена: умывальник и шкафы
    cupboard(-4.32, 12.4, 90, 1.3, 'flask')
    cupboard(4.32, 12.6, -90, 1.4, 'flask')
    with place(4.35, 14.3, -90):
        rbox('cloth', (0.55, 0.42, 0.16), (0, 0, 0.82), 0.05, 2)
        rbox('cloth', (0.16, 0.2, 0.75), (0, 0.05, 0.38), 0.03)
        tube('steel', [(0, 0.17, 0.9), (0, 0.15, 1.08), (0, 0.0, 1.06)], 0.012, 5, 3)
    with place(x1, 15.1, -90):
        poster('heart', 0, 1.9)
    with place(x0, 14.6, 90):
        poster('body', 0, 1.8, 0.75, 1.3)
        poster('eye', 1.2, 1.95)
    # мат для сердечно-лёгочной реанимации
    rbox('blue', (2.3, 1.3, 0.05), (0, 14.0, 0.025), 0.02, 2)
    lamps([(x, y) for x in (-2.9, 0, 2.9) for y in (13, 16.2)])


def manikin():
    """Торс для тренировки сердечно-лёгочной реанимации: голова на запад. Грудь — отдельный узел, её продавливает игра."""
    with place(0, 14.0, 90):
        rbox('grey', (0.5, 0.75, 0.06), (0, -0.05, 0.08), 0.03, 2)
        ball('skin', 0.115, (0, 0.52, 0.2), (0.82, 1.08, 0.92), 3)
        ball('skin', 0.03, (0, 0.5, 0.31), (0.6, 0.9, 0.7), 1)
        for s in (-1, 1):
            ball('ink', 0.018, (s * 0.038, 0.54, 0.295), (1, 0.5, 0.3), 1)
            ball('skin', 0.03, (s * 0.098, 0.52, 0.2), (0.4, 0.7, 1), 1)
            ball('blue', 0.1, (s * 0.24, 0.22, 0.17), (1, 1, 0.8), 2)
        ball('lung', 0.028, (0, 0.445, 0.293), (1.1, 0.4, 0.3), 1)
        ball('coat_a', 0.12, (0, 0.555, 0.2), (0.86, 1.02, 0.92), 2)
        lathe('skin', [(0.055, 0), (0.06, 0.12)], (0, 0.42, 0.17), 10, rot=(-math.pi / 2, 0, 0))
        rbox('blue', (0.46, 0.66, 0.1), (0, -0.03, 0.14), 0.05, 2)


def chest():
    with place(0, 14.0, 90):
        rbox('blue', (0.42, 0.56, 0.13), (0, 0.0, 0.215), 0.06, 3)
        rbox('cloth', (0.012, 0.5, 0.006), (0, 0.0, 0.281), 0.0)
        lathe('red', [(0.045, 0), (0.045, 0.004)], (0, 0.03, 0.281), 16)


def lab():
    x0, x1, y0, y1 = 4.65, 14, 11.3, 18.5
    grid('tile', (x0, y0, 0), (x1 - x0, 0, 0), (0, y1 - y0, 0), 0.6, 'sheet')
    ceiling(x0, y0, x1, y1)
    wall(x0, y0, x1, y0, 'tile', ((0.45, 1.55, 0, 2.2),))
    wall(x1, y0, x1, y1, 'tile')
    wall(x1, y1, x0, y1, 'tile', ((0.5, 3.1, 0.9, 2.75), (3.4, 6.0, 0.9, 2.75), (6.3, 8.9, 0.9, 2.75)))
    wall(x0, y1, x0, y0, 'tile')
    for x in (12.2, 9.3, 6.4):
        with place(x, y1):
            window(0, 2.6)
    for x in (7.4, 11.0):  # два лабораторных острова
        rbox('white', (0.95, 3.6, 0.86), (x, 15.0, 0.43), 0.01)
        rbox('coat_a', (1.1, 3.8, 0.04), (x, 15.0, 0.89), 0.008)
        rbox('white', (0.24, 3.4, 0.03), (x, 15.0, 1.35), 0.0)
        for y in (13.4, 15.0, 16.6):
            rbox('steel', (0.04, 0.04, 0.45), (x, y, 1.12), 0.0)
        for k in range(12):
            y = 13.5 + k * 0.27
            lathe(random.choice(('bottle', 'sheet', 'yellow', 'lung', 'green')), [(0.032, 0), (0.034, 0.1), (0.012, 0.14), (0.014, 0.17)], (x + random.uniform(-0.05, 0.05), y, 1.365), 8)
        for k in range(3):
            for s in (-1, 1):
                y = 13.9 + k * 1.1
                microscope(x + s * 0.34, y, 0.91, 90 * s)
                rbox('paper', (0.2, 0.28, 0.006), (x + s * 0.36, y + 0.42, 0.915), 0.0, rot=(0, 0, random.uniform(-0.2, 0.2)))
                lathe('coat_a', [(0.17, 0.6), (0.18, 0.64), (0.16, 0.66)], (x + s * 0.92, y, 0), 14)
                rod('steel', (x + s * 0.92, y, 0.05), (x + s * 0.92, y, 0.6), 0.025)
                lathe('grey', [(0.2, 0), (0.18, 0.04)], (x + s * 0.92, y, 0), 12)
    # вытяжной шкаф, холодильник, шкафы
    with place(13.6, 12.6, -90):
        rbox('white', (1.6, 0.75, 0.85), (0, 0, 0.43), 0.01)
        rbox('white', (1.6, 0.75, 0.4), (0, 0, 2.3), 0.01)
        for s in (-1, 1):
            rbox('white', (0.06, 0.75, 1.3), (s * 0.77, 0, 1.5), 0.0)
        rbox('tile', (1.5, 0.03, 1.3), (0, 0.35, 1.5), 0.0)
        rbox('glass', (1.48, 0.012, 0.75), (0, -0.36, 1.7), 0.0)
        for k in range(4):
            lathe(('yellow', 'sheet', 'lung', 'green')[k], [(0.07, 0), (0.075, 0.03), (0.02, 0.15), (0.02, 0.21)], (-0.5 + k * 0.32, 0.05, 0.86), 10)
        rbox('glow_lamp', (1.2, 0.08, 0.02), (0, 0.2, 2.09), 0.0)
    rbox('cloth', (0.62, 0.65, 1.8), (13.6, 14.4, 0.9), 0.03, 2)
    rbox('steel', (0.02, 0.03, 0.5), (13.27, 14.18, 1.2), 0.0)
    cupboard(13.75, 16.0, -90, 1.3, 'flask')
    cupboard(4.9, 13.8, 90, 1.3, 'flask')
    cupboard(4.9, 15.3, 90, 1.3, 'book')
    skeleton(5.2, 17.4, 110)
    with place(x1, 17.2, -90):
        poster('eye', 0, 1.9, 0.6)
    with place(9.8, y0, 180):
        poster('heart', -1.5, 1.95)
        poster('СТЕРИЛЬДІ АЙМАҚ', 0.4, 1.9, 1.7, 1.0)
    lamps([(x, y) for x in (6.2, 9.2, 12.4) for y in (13, 16.4)])


def canteen():
    x0, x1, y0, y1 = 6.1, 14, 0, 7.9
    grid('floor', (x0, y0, 0), (x1 - x0, 0, 0), (0, y1 - y0, 0), 0.6, 'tile')
    ceiling(x0, y0, x1, y1)
    wall(x0, y0, x1, y0, 'orange', ((0.6, 3.2, 0.9, 2.75), (4.2, 6.8, 0.9, 2.75)), split=1.0)
    wall(x1, y0, x1, y1, 'orange', split=1.0)
    wall(x1, y1, x0, y1, 'orange', split=1.0)
    wall(x0, y1, x0, y0, 'orange', ((2.7, 4.9, 0, 2.4),), split=1.0)
    for x in (8.0, 11.6):
        with place(x, y0, 180):
            window(0, 2.6)
    # раздача: прилавок, витрина с выпечкой, самовар
    rbox('white', (4.8, 0.7, 0.9), (11.0, 6.3, 0.45), 0.01)
    rbox('steel', (4.9, 0.8, 0.04), (11.0, 6.3, 0.92), 0.008)
    for k in range(4):
        rod('steel', (8.6, 5.72 - k * 0.05, 0.8), (13.4, 5.72 - k * 0.05, 0.8), 0.012)
    rbox('glass', (2.2, 0.01, 0.45), (10.0, 6.02, 1.18), 0.0)
    rbox('white', (2.2, 0.4, 0.03), (10.0, 6.2, 1.42), 0.0)
    for k in range(9):
        lathe('steel', [(0.1, 0), (0.12, 0.012)], (9.1 + k * 0.23, 6.25, 0.945), 12)
        for j in range(3):
            ball('bread', 0.05, (9.1 + k * 0.23 + math.cos(j * 2.1) * 0.04, 6.25 + math.sin(j * 2.1) * 0.04, 0.985), (1.1, 0.8, 0.7), 1)
    lathe('steel', [(0.1, 0), (0.17, 0.08), (0.19, 0.3), (0.14, 0.42), (0.05, 0.46)], (12.3, 6.3, 0.94), 16)
    rod('steel', (12.3, 6.14, 1.05), (12.3, 6.02, 1.05), 0.014)
    for k in range(6):
        lathe('cloth', [(0.02, 0), (0.04, 0.045)], (12.7 + (k % 3) * 0.11, 6.2 + (k // 3) * 0.12, 0.945), 10)
    rbox('green', (3.2, 0.04, 0.8), (10.6, 7.86, 2.2), 0.01)
    words('АСХАНА', 0.24, (10.6, 7.83, 2.42), 'paper', 180 - 180, 0.004)
    for k, line in enumerate(('плов   сорпа   самса', 'бауырсақ   шай   компот')):
        words(line, 0.13, (10.6, 7.83, 2.14 - k * 0.2), 'paper', 0, 0.002)
    rbox('cloth', (0.65, 0.65, 1.85), (13.6, 7.5, 0.92), 0.03, 2)
    # столы со скатертью, стулья, еда
    for x, y in ((7.7, 1.9), (10.1, 1.9), (12.5, 1.9), (8.9, 4.2), (11.6, 4.2)):
        lathe('grey', [(0.3, 0), (0.05, 0.04), (0.04, 0.72)], (x, y, 0), 12)
        rbox('wood', (0.95, 0.95, 0.03), (x, y, 0.74), 0.02, 2)
        for k in range(4):
            a = k * math.pi / 2
            chair(x + math.cos(a) * 0.72, y + math.sin(a) * 0.72, math.degrees(a) - 90, ('green', 'yellow', 'orange', 'blue')[k])
        rbox('yellow', (0.14, 0.08, 0.12), (x, y, 0.815), 0.01)
        if random.random() < 0.75:
            for s in (-1, 1):
                rbox('red', (0.32, 0.24, 0.012), (x + s * 0.24, y - 0.12 * s, 0.762), 0.004)
                lathe('cloth', [(0.04, 0), (0.09, 0.04), (0.094, 0.045)], (x + s * 0.2, y - 0.12 * s, 0.768), 12)
                lathe('soup', [(0.085, 0.038), (0.001, 0.038)], (x + s * 0.2, y - 0.12 * s, 0.768), 12)
                lathe('cloth', [(0.025, 0), (0.034, 0.07)], (x + s * 0.33, y - 0.05 * s, 0.768), 8)
    with place(x1, 3.0, -90):
        poster('МӘЗІР', 0, 1.9, 1.2, 1.1)
    plant(13.5, 0.6, 0, 1.2)
    lamps([(x, y) for x in (8, 11.9) for y in (1.6, 4.2, 6.8)])


def fuse(o):
    """Матовые материалы — в один: цвет материала умножается на запечённую тень в вершинах."""
    me, slots = o.data, [s.material for s in o.material_slots]
    matte = MATS.get('matte') or mat('matte', (255, 255, 255), 0.8) or MATS['matte']
    keep = [m for m in slots if m.name in ('steel', 'glass', 'screen_ecg') or m.name.startswith('glow_')]
    order = [matte, *dict.fromkeys(keep)]
    colors = [tuple(m.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value)[:3] for m in slots]
    layer = me.color_attributes['Color']
    index = []
    for poly in me.polygons:
        m = slots[poly.material_index]
        if m in keep:
            index.append(order.index(m))
            continue
        index.append(0)
        c = colors[poly.material_index]
        for li in poly.loop_indices:
            old = layer.data[li].color
            layer.data[li].color = (old[0] * c[0], old[1] * c[1], old[2] * c[2], 1)
    me.materials.clear()
    for m in order:
        me.materials.append(m)
    for poly, i in zip(me.polygons, index):
        poly.material_index = i


only = set(sys.argv[2:])
for fn, light in ((hall, {}), (cloak, {}), (corridor, {}), (anatomy, {}), (practice, {}), (lab, {}), (canteen, {}), (manikin, dict(floor=0.0)), (chest, dict(strength=0.3))):
    if only and fn.__name__ not in only:
        continue
    random.seed(fn.__name__)
    fn()
    finish(fn.__name__, **{**dict(rays=22, reach=1.1, strength=0.62), **light})
    fuse(bpy.data.objects[fn.__name__])
bpy.ops.export_scene.gltf(filepath=str(OUT), export_format='GLB', export_yup=True, export_apply=True, export_texcoords=False, export_vertex_color='ACTIVE', export_active_vertex_color_when_no_material=True, export_animations=False)
print('готово', OUT, OUT.stat().st_size)
