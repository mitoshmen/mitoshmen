"""Картинки для листа «Свой бизнес»: пять мест, снег вокруг, и ресторан у моря в Дубае. python tools/build_business.py папка [имена] — потом png → webp в public/img/work/biz-*.webp"""
import math
import random
import sys
from pathlib import Path

import bpy
from mathutils import Vector

sys.path.insert(0, str(Path(__file__).parent))
from kit3d import MATS, PARTS, ball, finish, lathe, mat, rbox, tube  # noqa: E402

out, names = Path(sys.argv[1]).resolve(), sys.argv[2:] or ['kofe', 'moika', 'doner', 'sto', 'otel', 'dubai']
random.seed(5)
R = random.uniform
for name, color, rough in (
    ('snow', (236, 241, 248), 0.7), ('road', (62, 64, 70), 0.75), ('curb', (150, 152, 156), 0.8), ('wood', (138, 84, 44), 0.55), ('wood_dark', (72, 44, 26), 0.6), ('graphite', (40, 43, 50), 0.4),
    ('white', (238, 238, 236), 0.45), ('steel', (176, 182, 190), 0.25), ('concrete', (168, 168, 164), 0.8), ('red', (178, 34, 30), 0.35), ('green', (24, 104, 78), 0.4), ('blue', (26, 86, 168), 0.35), ('yellow', (240, 178, 30), 0.4),
    ('brick', (150, 74, 52), 0.8), ('bark', (74, 54, 42), 0.9), ('fir', (34, 74, 48), 0.85), ('meat', (150, 82, 42), 0.4), ('rubber', (24, 24, 26), 0.7), ('stone', (128, 122, 114), 0.9), ('car', (34, 78, 150), 0.18), ('glass_dark', (26, 34, 44), 0.05)):
    mat(name, color, rough, 0.9 if name == 'steel' else 0)
for name, color, glow in (('warm', (255, 176, 84), 1.7), ('cold', (210, 232, 255), 7), ('neon', (255, 120, 40), 9), ('neon_blue', (60, 170, 255), 9), ('neon_red', (255, 50, 40), 8), ('neon_green', (60, 255, 150), 6)):
    mat(name, color, 0.4, 0, glow)
FONT = None


def sign(text, at, size, material, rot=(math.pi / 2, 0, 0), deep=0.03):
    curve = bpy.data.curves.new('t', 'FONT')
    curve.body, curve.size, curve.extrude, curve.align_x, curve.align_y = text, size, deep, 'CENTER', 'CENTER'
    o = bpy.data.objects.new('t', curve)
    o.location, o.rotation_euler = at, rot
    bpy.context.collection.objects.link(o)
    curve.materials.append(MATS[material])
    return o


def box(material, x1, x2, y1, y2, z1, z2, r=0.02):
    return rbox(material, (x2 - x1, y2 - y1, z2 - z1), ((x1 + x2) / 2, (y1 + y2) / 2, (z1 + z2) / 2), r, 2)


def drift(x, y, w, d, h):
    ball('snow', 1, (x, y, 0), (w, d, h), 4)


def cap(x1, x2, y1, y2, z, h=0.16):
    """Снег на крыше."""
    rbox('snow', (x2 - x1, y2 - y1, h), ((x1 + x2) / 2, (y1 + y2) / 2, z + h / 2), h * 0.48, 4)


def fir(x, y, h):
    lathe('bark', [(0.09, 0), (0.06, h * 0.2)], (x, y, 0), 10)
    for i in range(6):
        z, r = h * (0.13 + i * 0.135), h * 0.21 * (1 - i / 7)
        lathe('fir', [(r, z), (r * 0.55, z + h * 0.1), (0.02, z + h * 0.24)], (x, y, 0), 18, 0.12, 9)
        lathe('snow', [(r * 0.86, z + h * 0.036), (r * 0.52, z + h * 0.115), (0.03, z + h * 0.25)], (x, y, 0), 18, 0.2, 9)


def car(x, y, a, material='car'):
    before = len(PARTS)
    rbox(material, (4.3, 1.75, 0.62), (0, 0, 0.62), 0.2, 4)
    rbox('glass_dark', (2.3, 1.5, 0.56), (0.1, 0, 1.14), 0.22, 4)
    rbox(material, (1.7, 1.42, 0.1), (0.12, 0, 1.43), 0.05, 3)
    for sx in (-1.32, 1.32):
        for s in (-0.84, 0.84):
            lathe('rubber', [(0, -0.1), (0.31, -0.1), (0.33, 0), (0.31, 0.1), (0, 0.1)], (sx, s, 0.33), 28, rot=(math.pi / 2, 0, 0))
            lathe('steel', [(0, -0.11), (0.2, -0.11), (0.2, 0.11), (0, 0.11)], (sx, s, 0.33), 20, rot=(math.pi / 2, 0, 0))
    for s in (-0.6, 0.6):
        rbox('cold', (0.06, 0.36, 0.13), (-2.12, s, 0.72), 0.03, 2)
        rbox('neon_red', (0.06, 0.34, 0.12), (2.12, s, 0.76), 0.03, 2)
    from mathutils import Matrix
    for o in PARTS[before:]:
        o.data.transform(Matrix.Translation((x, y, 0)) @ Matrix.Rotation(a, 4, 'Z'))


def ground():
    box('snow', -30, 30, -14, 40, -0.3, 0, 0.05)
    box('road', -30, 30, -14, -4.4, -0.2, 0.012, 0.005)
    box('curb', -30, 30, -4.5, -4.25, -0.1, 0.13, 0.03)
    for i in range(16):
        drift(R(-14, 14), -4.0 + R(-0.2, 0.3), R(0.5, 1.3), R(0.25, 0.5), R(0.12, 0.3))


def kofe():
    box('concrete', -2.4, 2.4, -1.4, 1.4, 0, 0.12)
    box('graphite', -1.9, 1.9, -1.0, 1.1, 0.12, 2.75, 0.04)
    for i in range(13):
        box('wood', -1.86 + i * 0.29, -1.62 + i * 0.29, -1.05, -0.99, 0.2, 1.05, 0.01)
    box('warm', -1.45, 1.05, -1.03, -0.98, 1.2, 2.25, 0.01)
    box('wood_dark', -1.55, 1.15, -1.45, -0.95, 1.08, 1.16)
    for x in (-1.2, -0.95, -0.7):
        lathe('white', [(0.045, 0), (0.06, 0.17), (0.062, 0.18), (0, 0.185)], (x, -1.28, 1.16), 20)
    rbox('steel', (0.6, 0.35, 0.45), (0.45, -0.75, 1.5), 0.05, 3)
    box('graphite', 1.25, 1.75, -1.04, -0.98, 0.2, 2.2, 0.01)
    box('warm', 1.33, 1.67, -1.06, -1.0, 1.3, 2.05, 0.01)
    box('wood', -2.15, 2.15, -1.75, 1.25, 2.75, 2.92)
    cap(-2.1, 2.1, -1.7, 1.2, 2.92, 0.2)
    sign('КОФЕ', (0, -1.62, 3.42), 0.62, 'warm')
    for i in range(18):
        ball('warm', 0.045, (-2.0 + i * 0.235, -1.72, 2.66 - 0.09 * abs(math.sin(i * 0.9))), sub=2)
    lathe('wood', [(0, 0.98), (0.36, 0.98), (0.36, 1.03), (0, 1.03)], (3.1, -1.5, 0), 28)
    lathe('steel', [(0.2, 0), (0.03, 0.05), (0.03, 0.98)], (3.1, -1.5, 0), 16)
    lathe('white', [(0.045, 0), (0.06, 0.17), (0, 0.18)], (3.05, -1.55, 1.03), 20)
    for x, y, h in ((-4.6, 2.6, 5.2), (5.2, 3.2, 6), (-7.2, 5, 7)):
        fir(x, y, h)
    return (3.2, -10.2, 1.9), (0.1, 0, 1.95), 38


def moika():
    for i in range(4):
        x = -5.6 + i * 3.75
        box('white', x - 0.18, x + 0.18, -2.4, 3.2, 0, 3.6)
        if i < 3:
            box('concrete', x + 0.2, x + 3.55, -2.4, 3.2, 0.0, 0.05)
            box('blue', x + 0.18, x + 3.57, 3.0, 3.2, 0, 3.6)
            for k in range(3):
                box('cold', x + 0.5, x + 3.2, -1.6 + k * 1.7, -1.5 + k * 1.7, 3.5, 3.56, 0.01)
            tube('rubber', [(x + 0.35, 1.2, 3.2), (x + 0.5, 0.6, 2.2), (x + 0.36, 0.2, 1.2)], 0.03, 8, 6)
            rbox('yellow', (0.1, 0.4, 0.6), (x + 0.26, 0.3, 1.4), 0.03, 2)
    box('blue', -5.9, 5.9, -2.8, 3.4, 3.6, 4.5, 0.05)
    box('neon_blue', -5.9, 5.9, -2.84, -2.8, 3.66, 3.74, 0.01)
    cap(-5.9, 5.9, -2.7, 3.4, 4.5, 0.24)
    sign('АВТОМОЙКА', (0, -2.86, 4.1), 0.72, 'cold')
    car(0.02, 0.1, math.pi / 2)
    for i in range(170):
        a, d = R(0, math.tau), R(0, 1)
        ball('snow', R(0.04, 0.14), (0.02 + math.cos(a) * 1.0 * d, 0.1 + math.sin(a) * 2.2 * d, 1.5 - 0.55 * d ** 2 + R(-0.05, 0.05)), (1, 1, 0.7), 2)
    car(-6.2, -5.9, 0.0, 'white')
    return (7.5, -12.5, 2.6), (-0.3, 0, 2.0), 36


def doner():
    box('brick', -3.6, 3.6, -0.6, 3, 0, 3.3, 0.02)
    box('warm', -3.0, 1.2, -0.66, -0.58, 0.95, 2.6, 0.01)
    for x in (-3.02, -1.62, -0.2, 1.2):
        box('graphite', x - 0.05, x + 0.05, -0.7, -0.58, 0.9, 2.65, 0.01)
    box('graphite', 1.7, 2.9, -0.68, -0.58, 0.05, 2.6, 0.02)
    box('warm', 1.8, 2.8, -0.7, -0.6, 0.35, 2.45, 0.01)
    box('red', -3.8, 3.8, -0.72, -0.55, 2.75, 3.6, 0.03)
    sign('ДӨНЕР', (-0.6, -0.78, 3.17), 0.68, 'warm')
    lathe('steel', [(0.02, 1.05), (0.02, 2.5)], (-0.9, -0.95, 0), 10)
    lathe('meat', [(0.1, 1.25), (0.17, 1.32), (0.27, 1.75), (0.33, 2.2), (0.2, 2.32)], (-0.9, -0.95, 0), 40, 0.05, 11)
    box('neon', -1.35, -1.28, -0.85, -0.75, 1.25, 2.35, 0.01)
    box('steel', -2.4, 0.3, -1.2, -0.62, 0.95, 1.05)
    box('graphite', -2.4, 0.3, -1.15, -0.65, 0.05, 0.95)
    for i in range(10):
        a = -3.8 + i * 0.76
        box('red' if i % 2 else 'white', a, a + 0.76, -1.5, -0.6, 2.68, 2.74, 0.01)
    cap(-3.7, 3.7, -0.5, 3, 3.5, 0.24)
    for x in (4.3, 5.4):
        lathe('wood', [(0, 0.72), (0.42, 0.72), (0.42, 0.77), (0, 0.77)], (x, -1.7, 0), 26)
        lathe('steel', [(0.24, 0), (0.03, 0.04), (0.03, 0.72)], (x, -1.7, 0), 14)
    box('brick', -14, -3.62, 0.4, 4, 0, 7, 0.02)
    for i in range(3):
        for k in range(2):
            box('warm' if (i + k) % 2 else 'glass_dark', -6.2 - i * 2.6, -4.9 - i * 2.6, 0.34, 0.42, 1.4 + k * 2.9, 3 + k * 2.9, 0.01)
    return (2.6, -8.6, 1.9), (-0.4, 0, 1.95), 36


def sto():
    box('concrete', -5.6, 5.6, 0, 6, 0, 4.4, 0.03)
    for i in range(2):
        x = -2.7 + i * 5.2
        box('graphite', x - 2.1, x + 2.1, -0.08, 0.1, 0, 3.5, 0.02)
        box('warm', x - 1.95, x + 1.95, -0.1, 0.0, 0.05, 3.35, 0.01)
        for s in (-1.35, 1.35):  # подъёмник
            box('blue', x + s - 0.12, x + s + 0.12, -0.75, -0.45, 0, 2.9)
            box('yellow', x + s * 0.55 - 0.3, x + s * 0.55 + 0.3, -0.7, -0.5, 1.25, 1.33)
    from mathutils import Matrix
    before = len(PARTS)
    car(-2.7, -0.7, math.pi / 2, 'red')
    for o in PARTS[before:]:
        o.data.transform(Matrix.Translation((0, 0, 1.05)))
    box('green', -5.8, 5.8, -0.35, 0.1, 3.6, 4.7, 0.04)
    sign('СТО', (-3.2, -0.4, 4.15), 0.78, 'cold')
    sign('РЕМОНТ АВТО', (1.9, -0.4, 4.15), 0.52, 'cold')
    cap(-5.8, 5.8, -0.2, 6, 4.7, 0.26)
    for k in range(5):
        lathe('rubber', [(0.17, -0.1), (0.33, -0.1), (0.36, 0), (0.33, 0.1), (0.17, 0.1)], (5.05, -1.1, 0.12 + k * 0.22), 28)
    box('red', 0.3, 0.95, -0.9, -0.45, 0.1, 1.0, 0.04)
    for k in range(4):
        box('steel', 0.38, 0.87, -0.93, -0.88, 0.2 + k * 0.2, 0.24 + k * 0.2, 0.005)
    car(3.0, -3.0, math.pi / 2 + 0.12, 'white')
    return (6.8, -11.6, 2.4), (-0.4, 0, 2.05), 37


def otel():
    for k in range(3):
        w = 6.4 - k * 0.9
        box('stone' if k == 0 else 'wood', -w, w, -0.2 + k * 0.5, 6, k * 2.8, (k + 1) * 2.8, 0.04)
        for i in range(7 - k):
            x = -(6 - k) * 0.85 + i * 1.7
            box('warm' if (i * 7 + k * 3) % 5 else 'glass_dark', x - 0.5, x + 0.5, -0.26 + k * 0.5, -0.18 + k * 0.5, 0.7 + k * 2.8, 2.3 + k * 2.8, 0.01)
            if k:
                box('wood_dark', x - 0.75, x + 0.75, -0.95 + k * 0.5, -0.2 + k * 0.5, k * 2.8 + 0.02, k * 2.8 + 0.14)
                for j in range(6):
                    box('wood_dark', x - 0.72 + j * 0.285, x - 0.68 + j * 0.285, -0.93 + k * 0.5, -0.88 + k * 0.5, k * 2.8 + 0.14, k * 2.8 + 0.85, 0.005)
                box('wood_dark', x - 0.75, x + 0.75, -0.95 + k * 0.5, -0.86 + k * 0.5, k * 2.8 + 0.83, k * 2.8 + 0.92, 0.01)
    import bmesh
    from kit3d import obj_from
    for material, lift, over in (('wood_dark', 0, 0.0), ('snow', 0.2, -0.05)):  # двускатная крыша
        bm = bmesh.new()
        pts = [(-6.6 + over, 8.2 + lift), (0, 12.3 + lift), (6.6 - over, 8.2 + lift), (6.3 - over, 8.0 + lift), (0, 11.95 + lift * 0.5), (-6.3 + over, 8.0 + lift)]
        a, b = ([bm.verts.new((x, y, z)) for x, z in pts] for y in (-0.6 + (0.1 if lift else 0), 6.6))
        for f in (a, b[::-1]):
            bm.faces.new((f[0], f[1], f[4], f[5]))
            bm.faces.new((f[1], f[2], f[3], f[4]))
        for i in range(6):
            j = (i + 1) % 6
            bm.faces.new((a[i], a[j], b[j], b[i]))
        obj_from(bm, material)
    bm = bmesh.new()
    f = [bm.verts.new(v) for v in ((-5.6, 0.9, 8.3), (5.6, 0.9, 8.3), (0, 0.9, 11.9))]
    bm.faces.new(f)
    bmesh.ops.solidify(bm, geom=bm.faces[:], thickness=0.2)
    obj_from(bm, 'wood')
    box('warm', -1.0, 1.0, 0.6, 0.72, 8.7, 10.4, 0.01)
    box('warm', -0.95, 0.95, -0.3, -0.2, 0.05, 2.45, 0.01)
    box('wood_dark', -2.0, 2.0, -2.2, -0.2, 2.62, 2.8)
    cap(-2.0, 2.0, -2.2, -0.3, 2.8, 0.2)
    for s in (-1.85, 1.85):
        lathe('wood', [(0.13, 0), (0.13, 2.62)], (s, -2.05, 0), 14)
    sign('ҚОНАҚ ҮЙ', (0, -2.3, 3.35), 0.62, 'warm')
    for x, y, h in ((-9, 1, 8), (-11.5, 5, 10), (8.8, 0.5, 7.4), (11.6, 4, 10.5), (14.5, 8, 11), (-15, 8, 11), (-7.9, -2.4, 4.2)):
        fir(x, y, h)
    for i in range(9):  # горы за домом
        x = -44 + i * 11
        lathe('snow', [(14 + R(0, 5), -1), (7.5, 9 + R(0, 3)), (2.6, 19 + R(0, 4)), (0, 24 + R(0, 9))], (x, 48 + R(-5, 8), 0), 9, 0.28, 5)
    return (10.5, -23, 3.4), (0, 0, 5.6), 34


def palm(x, y, h, lean=0.0):
    tube('bark', [(x, y, 0), (x + lean * 0.3, y, h * 0.5), (x + lean, y, h)], 0.14, 10, 6)
    for i in range(17):
        a, tip = i * 2.4, R(1.7, 2.3)
        up = 0.9 - (i % 3) * 0.55
        mid = [(x + lean + math.cos(a) * tip * k, y + math.sin(a) * tip * k, h + up * k - 1.5 * k * k) for k in (0, 0.3, 0.6, 0.85, 1)]
        tube('palm', mid, 0.02, 6, 2)
        for k in range(26):
            f = 0.12 + k / 26 * 0.88
            n = f * (len(mid) - 1)
            j = min(int(n), len(mid) - 2)
            p = [mid[j][q] + (mid[j + 1][q] - mid[j][q]) * (n - j) for q in range(3)]
            for s in (-1, 1):
                w = 0.5 * math.sin(math.pi * (0.15 + f * 0.8))
                tube('palm', [p, (p[0] - math.sin(a) * s * w + math.cos(a) * 0.16, p[1] + math.cos(a) * s * w + math.sin(a) * 0.16, p[2] - 0.22)], 0.016, 3, 1)


def dubai():
    for o in PARTS[:]:  # снег и дорога тут ни к чему: терраса над морем
        bpy.data.objects.remove(o)
    PARTS.clear()
    mat('sea', (12, 74, 96), 0.06)
    mat('deck', (150, 104, 66), 0.6)
    mat('palm', (44, 92, 44), 0.6)
    mat('sand', (214, 190, 150), 0.95)
    mat('plum', (150, 34, 92), 0.7)
    box('sea', -300, 300, 9, 900, -0.5, -0.35)
    box('sand', -60, 60, -20, 12, -0.5, -0.06)
    for i in range(46):
        box('deck', -9, 9, -7 + i * 0.32, -6.7 + i * 0.32, -0.1, 0.06, 0.01)
    box('white', -6.4, 6.4, 1.2, 7, 0.06, 3.3, 0.05)   # сам ресторан: белый низкий дом с аркадой
    box('white', -6.9, 6.9, 0.7, 7.4, 3.3, 3.62, 0.06)
    for i in range(6):
        x = -5.25 + i * 2.1
        box('warm', x - 0.72, x + 0.72, 1.12, 1.24, 0.1, 2.1)
        lathe('warm', [(0, 0), (0.72, 0), (0.72, 0.1), (0, 0.1)], (x, 1.22, 2.1), 40, rot=(math.pi / 2, 0, 0))
        for q in (-0.24, 0.24):
            box('wood_dark', x + q - 0.025, x + q + 0.025, 1.07, 1.12, 0.1, 2.75, 0.01)
    sign('ASTANA LOUNGE', (0, 0.66, 3.47), 0.3, 'neon')
    for x, y in ((-5.2, -2.6), (-1.9, -3.4), (2.0, -2.5), (5.3, -3.5)):  # столы под зонтами
        lathe('white', [(0.3, 0), (0.3, 0.04), (0.05, 0.07), (0.05, 0.7), (0.62, 0.72), (0.62, 0.77), (0, 0.77)], (x, y, 0.06), 32)
        lathe('wood', [(0.035, 0), (0.035, 2.5)], (x, y, 0.06), 12)
        lathe('white', [(1.55, 2.12), (0.8, 2.42), (0.03, 2.7)], (x, y, 0.06), 8)
        ball('warm', 0.07, (x + 0.22, y - 0.2, 0.92), (1, 1, 1.2), 2)
        for k in range(4):
            a = k * math.pi / 2 + 0.5
            cx, cy = x + math.cos(a) * 1.0, y + math.sin(a) * 1.0
            box('wood', cx - 0.24, cx + 0.24, cy - 0.24, cy + 0.24, 0.44, 0.52, 0.03)
            box('plum', cx - 0.22, cx + 0.22, cy - 0.22, cy + 0.22, 0.52, 0.6, 0.03)
            bx, by = x + math.cos(a) * 1.24, y + math.sin(a) * 1.24
            rbox('wood', (0.06, 0.48, 0.44), (bx, by, 0.78), 0.025, 2, rot=(0, 0, a))
            for sx in (-0.2, 0.2):
                for sy in (-0.2, 0.2):
                    lathe('wood', [(0.02, 0.06), (0.02, 0.46)], (cx + sx, cy + sy, 0), 8)
    for i in range(23):  # гирлянда
        k = i / 22
        ball('warm', 0.055, (-8 + 16 * k, -5.2, 3.3 - 0.75 * math.sin(math.pi * ((k * 3) % 1))), (1, 1, 1), 2)
    for x in (-8, -2.67, 2.67, 8):
        lathe('wood', [(0.05, 0), (0.05, 3.3)], (x, -5.2, 0), 10)
    for x, y, h, l in ((-8.6, 0.6, 6.4, 0.5), (8.7, 1.2, 7.2, -0.6), (-11.6, 6, 7.4, 0.2), (12, 7, 6.6, 0.4)):
        palm(x, y, h, l)
    for i in range(30):  # город за заливом, среди башен одна тонкая и выше всех
        x = -150 + i * 11 + R(-3, 3)
        box('blue' if i % 3 else 'steel', x, x + R(5, 9), 300, 312, -1, R(12, 48), 0.02)
    for r, a, b in ((7.5, 0, 34), (5.4, 34, 62), (3.6, 62, 88), (1.6, 88, 112), (0.5, 112, 134)):
        box('steel', 62 - r, 62 + r, 300 - r, 300 + r, a, b, 0.05)
    return (-7.5, -19, 2.7), (1.2, 0, 2.5), 31


sc = bpy.context.scene
sc.render.engine, sc.cycles.samples, sc.cycles.use_denoising = 'CYCLES', 40, True
sc.view_settings.view_transform, sc.view_settings.look = 'AgX', 'AgX - Medium High Contrast'
sc.render.resolution_x, sc.render.resolution_y = 480, 270
sc.view_settings.exposure = 0.55
world = sc.world = bpy.data.worlds.new('w')
world.use_nodes = True
nodes, links = world.node_tree.nodes, world.node_tree.links
coords, split, ramp = nodes.new('ShaderNodeTexCoord'), nodes.new('ShaderNodeSeparateXYZ'), nodes.new('ShaderNodeValToRGB')
for at, color in ((0.0, (0.95, 0.5, 0.26, 1)), (0.12, (0.6, 0.36, 0.42, 1)), (0.42, (0.09, 0.14, 0.33, 1))):  # синий час
    (ramp.color_ramp.elements.new(at) if at not in (0.0,) else ramp.color_ramp.elements[0]).color = color
ramp.color_ramp.elements.remove(ramp.color_ramp.elements[-1])
links.new(coords.outputs['Generated'], split.inputs[0])
links.new(split.outputs['Z'], ramp.inputs[0])
links.new(ramp.outputs[0], nodes['Background'].inputs[0])
nodes['Background'].inputs[1].default_value = 0.75
cam = bpy.data.objects.new('c', bpy.data.cameras.new('c'))
sc.collection.objects.link(cam)
sc.camera = cam
sun = bpy.data.objects.new('s', bpy.data.lights.new('s', 'SUN'))
sun.data.energy, sun.data.color, sun.data.angle, sun.rotation_euler = 1.1, (1, 0.72, 0.5), 0.05, (1.15, 0, 0.9)
sc.collection.objects.link(sun)
for name in names:
    for o in [o for o in bpy.data.objects if o.type in ('MESH', 'FONT')]:
        bpy.data.objects.remove(o)
    PARTS.clear()
    ground()
    eye, look, lens = globals()[name]()
    finish(name)
    cam.location, cam.data.lens = eye, lens
    cam.rotation_euler = (Vector(look) - Vector(eye)).to_track_quat('-Z', 'Y').to_euler()
    sc.render.filepath = str(out / f'biz-{name}.png')
    bpy.ops.render.render(write_still=True)
