"""Общие детали салонов: сиденья, двери, потолок, зеркала, обод руля. Их берут build_cockpit.py и build_cockpit_classic.py.
Начало координат — глаза водителя, нос машины в -Y, руль слева (+X)."""
import math
import sys
from pathlib import Path

import bpy
import bmesh
from mathutils import Matrix, Vector

import build_cars as cars
from build_cars import curve, mix
from kit3d import MATS, PARTS, ball, lathe, mat, obj_from, rbox, tube  # noqa: F401

CARS = Path(__file__).resolve().parent.parent / 'public' / 'models' / 'cars'
MID = -0.38  # ось машины
mat('dash_soft', (46, 46, 49), 0.72)
mat('dash_low', (34, 34, 37), 0.78)
mat('trim_silver', (176, 179, 184), 0.3, 0.75)
mat('piano', (9, 9, 11), 0.12)
mat('lining', (150, 147, 142), 0.95)
mat('seat', (52, 50, 50), 0.6)
mat('button', (24, 24, 27), 0.5)
mat('mark', (232, 236, 242), 0.6, 0, 0.35)
mat('stitch', (96, 96, 100), 0.8)
mat('screen_dash', (0, 0, 0), 0.4)
mat('screen_map', (0, 0, 8), 0.4)  # цвет другой, иначе упаковщик склеит его с приборами
RX = lambda a: (a, 0, 0)  # noqa: E731


def loft(material, rows, close=False):
    bm = bmesh.new()
    grid = [[bm.verts.new(p) for p in row] for row in rows]
    n = len(grid[0])
    for a, b in zip(grid, grid[1:]):
        for i in range(n if close else n - 1):
            bm.faces.new((a[i], a[(i + 1) % n], b[(i + 1) % n], b[i]))
    return obj_from(bm, material)


def plane(material, size, loc, tilt, turn=0.0):
    """Плоскость с развёрткой, лицом к водителю (+Y)."""
    bm = bmesh.new()
    uv = bm.loops.layers.uv.new('UVMap')
    m = Matrix.Translation(loc) @ Matrix.Rotation(turn, 4, 'Z') @ Matrix.Rotation(tilt, 4, 'X')
    w, h = size[0] / 2, size[1] / 2
    corners = [((w, 0, -h), (0, 0)), ((-w, 0, -h), (1, 0)), ((-w, 0, h), (1, 1)), ((w, 0, h), (0, 1))]
    face = bm.faces.new([bm.verts.new(m @ Vector(p)) for p, _ in corners])
    for loop, (_, t) in zip(face.loops, corners):
        loop[uv].uv = t
    me = bpy.data.meshes.new('m')
    bm.to_mesh(me)
    bm.free()
    me.materials.append(MATS[material])
    o = bpy.data.objects.new('o', me)
    bpy.context.collection.objects.link(o)
    PARTS.append(o)


def smooth_step(a, b, x):
    t = min(1, max(0, (x - a) / (b - a)))
    return t * t * (3 - 2 * t)


def vent(x, z, w, h, y=-0.728, turn=0.0, tilt=0.12):
    """Дефлектор: рамка, ламели, поводок и колёсико."""
    m = Matrix.Translation((x, y, z)) @ Matrix.Rotation(turn, 4, 'Z') @ Matrix.Rotation(-tilt, 4, 'X')
    start = len(PARTS)
    rbox('piano', (w, 0.03, h), (0, -0.012, 0), 0.008, 3)
    rbox('under', (w - 0.016, 0.004, h - 0.016), (0, 0.004, 0), 0.004, 2)
    for k in range(5):
        rbox('button', (w - 0.02, 0.022, 0.003), (0, 0.006, (k - 2) * (h - 0.02) / 5), 0.001, 1, rot=(0.35, 0, 0))
    rbox('trim_silver', (0.022, 0.012, 0.011), (0, 0.022, 0), 0.003, 2)
    ring = [(sx * (w / 2 - 0.002), 0.005, sz * (h / 2 - 0.002)) for sx, sz in ((-1, -1), (-1, 1), (1, 1), (1, -1), (-1, -1))]
    for a, b in zip(ring, ring[1:]):
        tube('trim_silver', [a, b], 0.0022, 5, 1)
    lathe('button', [(0.0, -0.004), (0.011, -0.004), (0.011, 0.004), (0.0, 0.004)], (w / 2 - 0.02, 0.012, 0), 14, rot=(0, math.radians(90), 0))
    for o in PARTS[start:]:
        o.data.transform(m)


def knob(x, y, z, r, tilt=0.25, turn=0.0):
    m = Matrix.Translation((x, y, z)) @ Matrix.Rotation(turn, 4, 'Z') @ Matrix.Rotation(math.radians(-90) - tilt, 4, 'X')
    start = len(PARTS)
    lathe('trim_silver', [(r * 1.12, 0.0), (r * 1.12, 0.004), (r, 0.006), (r * 0.97, 0.02), (r * 0.9, 0.023)], seg=26)
    lathe('button', [(r * 0.9, 0.0232), (0.0, 0.0225)], seg=22)
    for i in range(22):
        a = i / 22 * 2 * math.pi
        rbox('button', (0.0016, 0.0016, 0.013), (math.cos(a) * r, math.sin(a) * r, 0.013), 0.0004)
    rbox('mark', (0.002, r * 0.42, 0.001), (0, r * 0.62, 0.0236), 0.0003)
    for o in PARTS[start:]:
        o.data.transform(m)


def column():
    """Рулевая колонка и подрулевые рычаги."""
    rbox('dash_low', (0.12, 0.26, 0.085), (0, -0.66, -0.452), 0.035, 4, rot=(-0.38, 0, 0))
    for s in (-1, 1):
        tube('button', [(s * 0.05, -0.62, -0.42), (s * 0.12, -0.605, -0.405), (s * 0.185, -0.59, -0.39)], (0.0085, 0.0075), 8, 4)
        ball('button', 0.012, (s * 0.187, -0.589, -0.3895), (1.5, 0.8, 0.8), 2)
        rbox('mark', (0.016, 0.001, 0.002), (s * 0.168, -0.5855, -0.393), 0.0003)


def tunnel():
    """Тоннель: рычаг, шайба, ручник, подстаканники, подлокотник."""
    path = [(-0.75, -0.56, 0.12), (-0.62, -0.575, 0.118), (-0.45, -0.595, 0.115), (-0.2, -0.6, 0.112), (0.0, -0.6, 0.11)]
    rows = []
    for y, z, w in path:
        rows.append([(MID + sx * w * k, y, z + dz) for sx, k, dz in ((1, 1.12, -0.24), (1, 1.05, -0.08), (1, 1.0, -0.016), (1, 0.93, 0.0), (0, 0, 0.004), (-1, 0.93, 0.0), (-1, 1.0, -0.016), (-1, 1.05, -0.08), (-1, 1.12, -0.24))])
    loft('dash_low', rows)
    rbox('piano', (0.19, 0.36, 0.014), (MID, -0.5, -0.587), 0.006, 3, rot=(-0.07, 0, 0))
    for s in (-1, 1):
        tube('trim_silver', [(MID + s * 0.098, -0.72, -0.558), (MID + s * 0.098, -0.5, -0.582), (MID + s * 0.098, -0.3, -0.593)], 0.004, 6, 4)
    rbox('under', (0.12, 0.09, 0.02), (MID, -0.655, -0.569), 0.012, 3)  # лоток
    lathe('trim_silver', [(0.045, 0.0), (0.045, 0.006), (0.038, 0.01)], (MID + 0.03, -0.53, -0.585), 28, rot=(0.07, 0, 0))
    lathe('leather', [(0.038, 0.0), (0.03, 0.02), (0.016, 0.042), (0.012, 0.05)], (MID + 0.03, -0.53, -0.578), 18, 0.12, 9)
    tube('trim_silver', [(MID + 0.03, -0.53, -0.53), (MID + 0.03, -0.523, -0.495)], 0.0085, 10, 2)
    lathe('leather', [(0.009, 0.0), (0.018, 0.012), (0.0225, 0.04), (0.024, 0.062), (0.019, 0.078), (0.0, 0.083)], (MID + 0.03, -0.523, -0.505), 22, rot=(-0.12, 0, 0))
    rbox('trim_silver', (0.014, 0.003, 0.034), (MID + 0.03, -0.499, -0.463), 0.001, 2, rot=(-0.05, 0, 0))
    for k in range(4):
        rbox('button', (0.022, 0.018, 0.007), (MID + 0.082, -0.585 + k * 0.024, -0.576), 0.003, 2)
    lathe('trim_silver', [(0.031, 0.0), (0.031, 0.01), (0.028, 0.013), (0.0275, 0.024), (0.025, 0.027)], (MID - 0.045, -0.4, -0.588), 30)
    lathe('piano', [(0.025, 0.027), (0.0, 0.026)], (MID - 0.045, -0.4, -0.588), 24)
    for i in range(4):
        a = i / 4 * 2 * math.pi + 0.78
        rbox('button', (0.026, 0.012, 0.006), (MID - 0.045 + math.cos(a) * 0.046, -0.4 + math.sin(a) * 0.046, -0.583), 0.002, 2, rot=(0, 0, a + math.pi / 2))
    tube('leather', [(MID + 0.055, -0.33, -0.572), (MID + 0.055, -0.2, -0.535), (MID + 0.055, -0.12, -0.505)], (0.015, 0.0165), 12, 4)  # ручник
    lathe('trim_silver', [(0.0, 0.0), (0.012, 0.0), (0.012, 0.008), (0.0, 0.009)], (MID + 0.055, -0.332, -0.5725), 14, rot=(math.radians(75), 0, 0))
    lathe('leather', [(0.038, 0.0), (0.028, 0.02), (0.018, 0.034)], (MID + 0.055, -0.13, -0.59), 18, 0.14, 8, rot=(-0.3, 0, 0))
    for y in (-0.27, -0.185):
        lathe('under', [(0.034, 0.004), (0.032, -0.02), (0.0, -0.02)], (MID - 0.04, y, -0.59), 24)
        lathe('trim_silver', [(0.037, 0.0), (0.0365, 0.006), (0.033, 0.005)], (MID - 0.04, y, -0.59), 26)
    rbox('seat', (0.2, 0.34, 0.08), (MID, 0.1, -0.545), 0.03, 4)
    for s in (-1, 1):
        tube('stitch', [(MID + s * 0.08, -0.05, -0.51), (MID + s * 0.08, 0.1, -0.504), (MID + s * 0.08, 0.24, -0.506)], 0.0009, 4, 3)


def seats():
    """Сиденья."""
    for x, first in ((-0.76, False), (0.0, True)):
        for i in range(5):
            y = -0.36 + i * 0.1
            rbox('seat', (0.32, 0.105, 0.1), (x, y, -0.8 - i * 0.008), 0.035, 4)
        for s in (-1, 1):
            rbox('seat', (0.1, 0.52, 0.15), (x + s * 0.205, -0.14, -0.785), 0.045, 4, rot=(0.03, s * 0.22, 0))
            tube('stitch', [(x + s * 0.158, -0.4, -0.76), (x + s * 0.158, -0.15, -0.757), (x + s * 0.158, 0.1, -0.79)], 0.0011, 4, 4)
        if not first:
            for i in range(5):
                rbox('seat', (0.3, 0.11, 0.125), (x, 0.19 + i * 0.03, -0.68 + i * 0.12), 0.04, 4, rot=(-0.24, 0, 0))
            for s in (-1, 1):
                rbox('seat', (0.1, 0.16, 0.5), (x + s * 0.195, 0.2, -0.46), 0.045, 4, rot=(-0.24, s * -0.06, 0))
            rbox('seat', (0.25, 0.1, 0.17), (x, 0.36, 0.02), 0.045, 4, rot=(-0.16, 0, 0))


def doors(lining='lining'):
    """Двери со стойками: карта, подлокотник, ручка, кнопки, динамик."""
    for s, x0 in ((1, 0.53), (-1, -1.29)):
        rows = []
        for i in range(15):
            y = mix(-0.92, 0.5, i / 14)
            rows.append([(x0 - s * d, y, z) for d, z in ((-0.03, -0.27), (0.0, -0.272), (0.018, -0.285), (0.022, -0.33), (0.004, -0.37), (0.0, -0.42), (0.004, -0.47), (0.05, -0.5), (0.055, -0.55), (0.02, -0.62), (0.012, -0.8), (0.0, -0.95))])
        loft('dash_soft', rows)
        tube('trim_silver', [(x0 - s * 0.012, -0.84, -0.375), (x0 - s * 0.01, -0.5, -0.38), (x0 - s * 0.01, 0.0, -0.39), (x0 - s * 0.012, 0.45, -0.395)], 0.006, 6, 4)
        rbox('seat', (0.085, 0.46, 0.05), (x0 - s * 0.045, -0.2, -0.505), 0.02, 4)
        rbox('piano', (0.055, 0.14, 0.012), (x0 - s * 0.05, -0.38, -0.482), 0.005, 2, rot=(0.1, 0, 0))
        for k in range(2 if s > 0 else 1):
            for j in ((-1, 1) if s > 0 else (0,)):
                rbox('button', (0.018, 0.03, 0.01), (x0 - s * 0.05 + j * 0.013, -0.41 + k * 0.04, -0.474), 0.003, 2, rot=(0.25, 0, 0))
        rbox('under', (0.012, 0.13, 0.05), (x0 - s * 0.018, -0.52, -0.42), 0.012, 3)
        rbox('trim_silver', (0.012, 0.1, 0.018), (x0 - s * 0.028, -0.52, -0.42), 0.005, 3)
        lathe('button', [(0.075, 0.0), (0.075, 0.008), (0.068, 0.011), (0.0, 0.006)], (x0 - s * 0.012, -0.72, -0.7), 26, rot=(0, -s * math.radians(90), 0))
        lathe('trim_silver', [(0.034, 0.0), (0.034, 0.012), (0.026, 0.016), (0.0, 0.012)], (x0 - s * 0.012, -0.76, -0.3), 22, rot=(0, -s * math.radians(90), 0))
        # стойка: широкая, с обивкой
        foot, head = Vector((x0 - s * 0.01, -0.99, -0.29)), Vector((x0 - s * 0.16, -0.36, 0.175))
        rows = []
        for i in range(9):
            t = i / 8
            p = foot.lerp(head, t) + Vector((0, 0, 0.03 * math.sin(math.pi * t)))
            rows.append([p + Vector((s * dx, dy, dz)) for dx, dy, dz in ((0.03, 0.05, 0.0), (0.012, 0.055, 0.008), (-0.022, 0.03, 0.01), (-0.036, -0.02, 0.004), (-0.03, -0.055, -0.004), (0.02, -0.06, -0.01))])
        loft(lining, rows)
        tube('under', [foot + Vector((s * 0.034, 0.05, 0)), foot.lerp(head, 0.5) + Vector((s * 0.034, 0.05, 0.03)), head + Vector((s * 0.034, 0.05, 0))], 0.008, 6, 5)
        tube(lining, [head, head + Vector((s * 0.015, 0.3, 0.06)), head + Vector((s * 0.02, 0.9, 0.075))], 0.05, 10, 5)


def ceiling(lining='lining', mid=MID, half=0.74, front=-0.46, high=0.165, extras=True):
    """Потолок до самого верха лобового, козырьки, плафон. front — передняя кромка посередине, high — её высота над глазами."""
    edge = lambda u: front + 0.13 * u * u
    rows = []
    for i in range(12):
        t = i / 11
        rows.append([(mid + u * half, mix(edge(u), 0.6, t ** 1.25), high + 0.012 + 0.03 * (1 - u * u) * min(1, t * 3) + 0.075 * smooth_step(0, 0.5, t)) for u in (k / 8 * 2 - 1 for k in range(9))])
    loft(lining, rows)
    tube(lining, [(mid + u * half, edge(u), high + 0.012) for u in (k / 8 * 2 - 1 for k in range(9))], 0.02, 10, 3)
    if not extras:
        return
    for x in (0.02, 2 * mid - 0.02):
        rbox(lining, (0.36, 0.15, 0.016), (x, front + 0.15, high + 0.017), 0.007, 3, rot=(0.12, 0, 0))
        rbox('trim_silver', (0.05, 0.004, 0.004), (x, front + 0.076, high + 0.008), 0.001)
    rbox(lining, (0.17, 0.2, 0.03), (mid, front + 0.2, high + 0.055), 0.014, 3)
    for k in range(4):
        rbox('button', (0.022, 0.03, 0.008), (mid + (k - 1.5) * 0.03, front + 0.19, high + 0.038), 0.003, 2)
    rbox('mark', (0.05, 0.04, 0.006), (mid, front + 0.26, high + 0.04), 0.003, 2)


def floor():
    """Пол, педали и дворники."""
    rbox('dash_low', (1.86, 1.7, 0.03), (MID, -0.4, -1.02), 0.01)
    rbox('dash_low', (1.86, 0.03, 0.5), (MID, -1.2, -0.8), 0.01)
    for x in (-1.3, 0.54):  # боковины у ног: без них в щель видно дорогу
        rbox('dash_low', (0.03, 0.46, 0.76), (x, -1.05, -0.67), 0.008, 2)
    rbox('under', (0.05, 0.012, 0.15), (-0.12, -0.86, -0.86), 0.006, 2, rot=(0.5, 0, 0))
    rbox('trim_silver', (0.08, 0.014, 0.06), (0.02, -0.82, -0.82), 0.01, 3, rot=(0.5, 0, 0))
    for k in range(5):
        rbox('button', (0.042, 0.006, 0.01), (-0.12, -0.85 - 0.013 * (k - 2), -0.857 + (k - 2) * 0.026), 0.002, 1, rot=(0.5, 0, 0))
    # дворники лежат у стекла
    for x in (0.3, -0.42):
        tube('button', [(x, -1.28, -0.262), (x - 0.3, -1.25, -0.248), (x - 0.58, -1.2, -0.24)], (0.007, 0.005), 6, 4)


def mirrors():
    """Зеркала: каждое отдельно, начало координат в середине стекла; отражение рисует игра (материал mirror_glass)."""
    mat('mirror_glass', (120, 130, 140), 0.05)
    for s, name in ((1, 'mirror_left'), (-1, 'mirror_right')):
        # корпус: обтекаемая чаша, толще к двери
        rows = []
        for depth, k in ((0.004, 1.0), (-0.012, 1.045), (-0.04, 1.03), (-0.07, 0.93), (-0.095, 0.74), (-0.11, 0.45), (-0.115, 0.04)):
            ring = []
            for i in range(36):
                a = i / 36 * 2 * math.pi
                c, q = math.cos(a), math.sin(a)
                ring.append((math.copysign(abs(c) ** 0.55, c) * 0.112 * k - s * 0.012 * (1 - k), depth, math.copysign(abs(q) ** 0.6, q) * (0.071 - 0.006 * s * c) * k))
            rows.append(ring)
        loft('piano', rows, True)
        bezel = []
        for depth, k in ((0.004, 1.0), (0.007, 0.985), (0.006, 0.945), (-0.003, 0.93)):
            bezel.append([(math.copysign(abs(math.cos(a)) ** 0.55, math.cos(a)) * 0.112 * k, depth, math.copysign(abs(math.sin(a)) ** 0.6, math.sin(a)) * (0.071 - 0.006 * s * math.cos(a)) * k) for a in (i / 36 * 2 * math.pi for i in range(36))])
        loft('button', bezel, True)
        plane('mirror_glass', (0.212, 0.134), (0, 0.0, 0), 0)
        tube('button', [(-s * 0.06, -0.05, -0.058), (-s * 0.12, -0.055, -0.085), (-s * 0.2, -0.06, -0.1)], (0.03, 0.024), 12, 5)
        rbox('trim_silver', (0.1, 0.004, 0.007), (s * 0.05, -0.099, 0.012), 0.002, 2, rot=(0, 0, s * 0.35))
        cars.finish(name)
    rows = []
    for depth, k in ((0.004, 1.0), (-0.008, 1.03), (-0.022, 0.98), (-0.032, 0.7), (-0.034, 0.05)):
        rows.append([(math.copysign(abs(math.cos(a)) ** 0.4, math.cos(a)) * (0.134 - 0.012 * (1 - k)), depth, math.copysign(abs(math.sin(a)) ** 0.6, math.sin(a)) * 0.037 * k) for a in (i / 40 * 2 * math.pi for i in range(40))])
    loft('button', rows, True)
    loft('piano', [[(math.copysign(abs(math.cos(a)) ** 0.4, math.cos(a)) * (0.134 - 0.005 * k), d, math.copysign(abs(math.sin(a)) ** 0.6, math.sin(a)) * (0.037 - 0.0035 * k)) for a in (i / 40 * 2 * math.pi for i in range(40))] for d, k in ((0.004, 0), (0.0055, 0.5), (0.001, 1))], True)
    plane('mirror_glass', (0.258, 0.069), (0, 0.0, 0), 0)
    tube('button', [(0, -0.03, 0.01), (0, -0.045, 0.06), (0, -0.03, 0.15)], (0.016, 0.011), 10, 4)
    rbox('button', (0.022, 0.012, 0.01), (0, -0.005, -0.042), 0.004, 2)
    cars.finish('mirror_mid')


def rim(R=0.183):
    """Обод руля со швом."""
    bm = bmesh.new()
    rings = []
    for i in range(72):
        a = i / 72 * 2 * math.pi
        grip = 1 + 0.16 * sum(math.exp(-((math.atan2(math.sin(a - g), math.cos(a - g))) / 0.2) ** 2) for g in (math.radians(38), math.radians(142)))  # утолщения под пальцы
        r = 0.0158 * grip
        ring = []
        for k in range(14):
            b = k / 14 * 2 * math.pi
            rr = R + math.cos(b) * r
            ring.append(bm.verts.new((math.cos(a) * rr, math.sin(b) * r * 1.12, math.sin(a) * rr)))
        rings.append(ring)
    for i in range(72):
        a, b = rings[i], rings[(i + 1) % 72]
        for k in range(14):
            bm.faces.new((a[k], a[(k + 1) % 14], b[(k + 1) % 14], b[k]))
    obj_from(bm, 'leather')
    for i in range(150):  # шов по внутренней стороне
        a = i / 150 * 2 * math.pi
        rbox('stitch', (0.0012, 0.0045, 0.0012), (math.cos(a) * (R - 0.0158), 0.004 * (i % 2 * 2 - 1), math.sin(a) * (R - 0.0158)), 0.0003, 1, rot=(0, -a, 0))


def spoke(points, w0, w1, material='button', thick=0.012, lift=0.0):
    rows = []
    for i in range(7):
        t = i / 6
        p = Vector(points[0]).lerp(Vector(points[1]), t)
        d = (Vector(points[1]) - Vector(points[0])).normalized()
        side = Vector((-d.z, 0, d.x))
        w = mix(w0, w1, t)
        y = lift + mix(0.008, 0.002, t)
        rows.append([p + side * w * e + Vector((0, y + h, 0)) for e, h in ((-1, -thick), (-1, -0.003), (-0.85, 0), (0.85, 0), (1, -0.003), (1, -thick))])
    loft(material, rows, True)


def export(name):
    """Сохраняет всё, что собрано; первым аргументом можно дать другой файл."""
    bpy.ops.object.select_all(action='SELECT')
    out = sys.argv[1] if len(sys.argv) > 1 else str(CARS / name)
    bpy.ops.export_scene.gltf(filepath=out, export_format='GLB', export_yup=True, export_apply=True, export_animations=False, export_vertex_color='ACTIVE')
