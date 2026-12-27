"""Салон от первого лица: python tools/build_cockpit.py (нужен bpy).
Начало координат — глаза водителя, нос машины в -Y, руль слева (+X). Экран и приборы рисует игра: материалы screen_dash и screen_map."""
import math
import sys
from pathlib import Path

import bpy
import bmesh
from mathutils import Matrix, Vector

import build_cars as cars
from build_cars import curve, mix
from kit3d import MATS, PARTS, ball, lathe, mat, obj_from, rbox, tube

OUT = Path(__file__).resolve().parent.parent / 'public' / 'models' / 'cars' / 'cockpit.glb'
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


# ---------- панель: верх, лицо, низ одним телом ----------
xs = sorted([mix(-1.27, 0.51, i / 60) for i in range(61)] + [-0.232, -0.215, 0.215, 0.232])


def face(x):
    """Профиль панели сверху вниз: (y, z). Посередине панель ближе к водителю и повёрнута к нему."""
    mid = smooth_step(-0.62, -0.5, x) * (1 - smooth_step(-0.26, -0.16, x))
    side = abs(x - MID) / 0.89
    d = -0.05 * side ** 3 + 0.02 * mid - 0.1 * (smooth_step(-0.232, -0.215, x) * (1 - smooth_step(0.215, 0.232, x)))  # напротив водителя — колодец приборов
    return [(-1.32, -0.3), (-1.18, -0.262), (-1.0, -0.247), (-0.86, -0.25), (-0.79 + d, -0.262), (-0.755 + d, -0.283), (-0.745 + d, -0.315), (-0.742 + d, -0.365)]


def lower(x):
    knee = smooth_step(-0.3, -0.2, x)
    side = abs(x - MID) / 0.89
    d = -0.05 * side ** 3
    return [(-0.742 + d, -0.402), (-0.735 + d, -0.43), (-0.74 + d, -0.49), (-0.775 + d, mix(-0.56, -0.54, knee)), (-0.86, mix(-0.63, -0.58, knee)), (-1.0, mix(-0.68, -0.6, knee)), (-1.25, -0.64)]


def rounded(row, x, n=5):
    pts = [Vector((x, y, z)) for y, z in row]
    from kit3d import spline
    return spline(pts, n)


loft('dash_soft', [rounded(face(x), x) for x in xs])
loft('dash_low', [rounded(lower(x), x) for x in xs])
# накладка во всю ширину с хромовой кромкой
loft('piano', [[(x, face(x)[-1][0] + dy, z) for dy, z in ((-0.004, -0.361), (0.006, -0.364), (0.008, -0.384), (0.006, -0.403), (-0.004, -0.406))] for x in xs])
loft('trim_silver', [[(x, face(x)[-1][0] + dy, z) for dy, z in ((0.004, -0.404), (0.011, -0.4055), (0.011, -0.4085), (0.002, -0.411))] for x in xs])
tube('dash_low', [(x, face(x)[4][0] + 0.012, -0.272) for x in xs[2:-2:6] if abs(x) > 0.24], 0.0022, 5, 4)  # строчка по верху
# сетка обдува у стекла
for k in range(34):
    rbox('under', (0.026, 0.012, 0.004), (mix(-1.1, 0.34, k / 33), -1.13, -0.253), 0.002)

# ---------- козырёк и колодец приборов ----------
def hood(r, depth, z):
    """Арка над приборами: r — запас по ширине, depth — где стоит по Y."""
    out = []
    for i in range(33):
        a = math.pi * i / 32
        c, s = math.cos(a), math.sin(a)
        out.append((math.copysign(abs(c) ** 0.72, c) * (0.222 + r), depth, z + (0.1 + r * 0.8) * abs(s) ** 0.62))
    return out


loft('dash_soft', [hood(0.03, -1.02, -0.35), hood(0.034, -0.86, -0.327), hood(0.03, -0.72, -0.317), hood(0.022, -0.672, -0.313), hood(0.012, -0.662, -0.312), hood(0.003, -0.67, -0.313), hood(0.0, -0.7, -0.316), hood(-0.006, -0.79, -0.327)])
tube('dash_low', [(x, y + 0.002, z + 0.004) for x, y, z in hood(0.03, -0.715, -0.317)[::2]], 0.002, 5, 2)
rbox('dash_low', (0.47, 0.12, 0.05), (0, -0.735, -0.43), 0.02, 3)
rbox('under', (0.45, 0.01, 0.2), (0, -0.8, -0.35), 0.003)
plane('screen_dash', (0.416, 0.156), (0, -0.782, -0.32), -0.24)
rings = Matrix.Translation((0, -0.78, -0.32)) @ Matrix.Rotation(-0.24, 4, 'X')
for x, r in ((0.082, 0.066), (-0.082, 0.066), (0.176, 0.031), (-0.176, 0.031)):  # кольца вокруг приборов
    start = len(PARTS)
    lathe('trim_silver', [(r * 1.045, 0.0), (r * 1.05, 0.007), (r * 1.02, 0.009), (r * 0.99, 0.004), (r * 0.985, 0.0)], seg=48, rot=RX(math.radians(-90)), caps=False)
    lathe('dash_low', [(r * 1.05, 0.0), (r * 1.1, 0.02), (r * 1.13, 0.02)], seg=36, rot=RX(math.radians(-90)), caps=False)
    for o in PARTS[start:]:
        o.data.transform(rings @ Matrix.Translation((x, 0, -0.004)))

# ---------- середина: экран, дефлекторы, магнитола, климат ----------
turn = 0.13  # к водителю
cx = MID + 0.005
rbox('piano', (0.262, 0.03, 0.128), (cx, -0.835, -0.212), 0.012, 3, rot=(-0.12, 0, turn))
plane('screen_map', (0.238, 0.106), (cx + 0.0022, -0.8188, -0.212), -0.12, turn)
rbox('dash_soft', (0.31, 0.16, 0.05), (cx, -0.86, -0.262), 0.022, 3)
start = len(PARTS)
rbox('dash_low', (0.33, 0.06, 0.29), (0, -0.03, -0.44), 0.02, 4)
vent(-0.081, -0.326, 0.142, 0.056, -0.002)
vent(0.081, -0.326, 0.142, 0.056, -0.002)
rbox('red_line', (0.014, 0.01, 0.014), (0, 0.003, -0.32), 0.003, 2)  # аварийка
rbox('piano', (0.312, 0.02, 0.062), (0, -0.002, -0.412), 0.008, 3)
rbox('under', (0.16, 0.004, 0.006), (0.0, 0.009, -0.392), 0.001)
rbox('trim_silver', (0.166, 0.003, 0.0016), (0.0, 0.0095, -0.3965), 0.0005)
for k in range(8):
    rbox('button', (0.0215, 0.008, 0.014), ((k - 3.5) * 0.0245, 0.008, -0.424), 0.003, 2)
    rbox('mark', (0.007, 0.001, 0.0022), ((k - 3.5) * 0.0245, 0.0124, -0.424), 0.0003)
knob(-0.128, 0.006, -0.414, 0.017, 0.0)
rbox('button', (0.03, 0.008, 0.04), (0.128, 0.007, -0.412), 0.005, 2)
rbox('piano', (0.312, 0.02, 0.075), (0, -0.002, -0.492), 0.01, 3)
rbox('trim_silver', (0.318, 0.012, 0.003), (0, 0.003, -0.4515), 0.001)
knob(-0.118, 0.006, -0.492, 0.024, 0.0)
knob(0.118, 0.006, -0.492, 0.024, 0.0)
rbox('under', (0.09, 0.004, 0.022), (0, 0.0085, -0.478), 0.003, 2)
for x in (-0.026, 0.026):
    for k in range(3):
        rbox('mark', (0.0035, 0.001, 0.009), (x + (k - 1) * 0.008, 0.0112, -0.478), 0.0004)
for k in range(6):
    rbox('button', (0.024, 0.008, 0.015), ((k - 2.5) * 0.0275, 0.008, -0.507), 0.003, 2)
    rbox('mark', (0.008, 0.001, 0.002), ((k - 2.5) * 0.0275, 0.0124, -0.507), 0.0003)
for o in PARTS[start:]:
    o.data.transform(Matrix.Translation((cx, -0.712, 0)) @ Matrix.Rotation(turn, 4, 'Z') @ Matrix.Rotation(0.0, 4, 'X'))

vent(0.392, -0.33, 0.135, 0.07, -0.752, -0.16)
vent(-1.152, -0.33, 0.135, 0.07, -0.752, 0.16)
# блок света слева от руля, бардачок с ручкой
rbox('piano', (0.12, 0.012, 0.055), (0.395, -0.735, -0.452), 0.008, 3)
knob(0.37, -0.728, -0.452, 0.018, 0.0)
for k in range(2):
    rbox('button', (0.03, 0.006, 0.02), (0.43, -0.727, -0.44 - k * 0.024), 0.003, 2)
for a, b in (((-0.6, -0.42), (-1.2, -0.42)), ((-0.6, -0.42), (-0.62, -0.57)), ((-0.62, -0.57), (-1.18, -0.57)), ((-1.2, -0.42), (-1.18, -0.57))):
    pts = [(mix(a[0], b[0], t), mix(a[1], b[1], t)) for t in (0, 0.25, 0.5, 0.75, 1)]
    tube('under', [(x, curve([(-z, y) for y, z in lower(x)], -z) + 0.001, z) for x, z in pts], 0.0024, 5, 2)
rbox('piano', (0.1, 0.012, 0.034), (-0.9, -0.728, -0.452), 0.008, 3)
rbox('trim_silver', (0.084, 0.01, 0.014), (-0.9, -0.722, -0.456), 0.004, 3)

# ---------- рулевая колонка и подрулевые рычаги ----------
rbox('dash_low', (0.12, 0.26, 0.085), (0, -0.66, -0.452), 0.035, 4, rot=(-0.38, 0, 0))
for s in (-1, 1):
    tube('button', [(s * 0.05, -0.62, -0.42), (s * 0.12, -0.605, -0.405), (s * 0.185, -0.59, -0.39)], (0.0085, 0.0075), 8, 4)
    ball('button', 0.012, (s * 0.187, -0.589, -0.3895), (1.5, 0.8, 0.8), 2)
    rbox('mark', (0.016, 0.001, 0.002), (s * 0.168, -0.5855, -0.393), 0.0003)

# ---------- тоннель: рычаг, шайба, ручник, подстаканники, подлокотник ----------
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

# ---------- сиденья ----------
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

# ---------- двери: карта, подлокотник, ручка, кнопки, динамик ----------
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
    foot, head = Vector((x0 - s * 0.01, -0.99, -0.29)), Vector((x0 - s * 0.16, -0.3, 0.29))
    rows = []
    for i in range(9):
        t = i / 8
        p = foot.lerp(head, t) + Vector((0, 0, 0.03 * math.sin(math.pi * t)))
        rows.append([p + Vector((s * dx, dy, dz)) for dx, dy, dz in ((0.03, 0.05, 0.0), (0.012, 0.055, 0.008), (-0.022, 0.03, 0.01), (-0.036, -0.02, 0.004), (-0.03, -0.055, -0.004), (0.02, -0.06, -0.01))])
    loft('lining', rows)
    tube('under', [foot + Vector((s * 0.034, 0.05, 0)), foot.lerp(head, 0.5) + Vector((s * 0.034, 0.05, 0.03)), head + Vector((s * 0.034, 0.05, 0))], 0.008, 6, 5)
    tube('lining', [head, head + Vector((s * 0.02, 0.4, 0.035)), head + Vector((s * 0.02, 0.9, 0.02))], 0.05, 10, 5)

# ---------- потолок: обшивка, козырьки, плафон, зеркало ----------
rows = []
for i in range(9):
    y = mix(-0.36, 0.6, i / 8)
    rows.append([(MID + u * 0.74, y, 0.325 + 0.035 * (1 - u * u) + 0.02 * smooth_step(-0.36, 0.0, y)) for u in (k / 8 * 2 - 1 for k in range(9))])
loft('lining', rows)
tube('lining', [(MID - 0.74, -0.33, 0.315), (MID, -0.385, 0.345), (MID + 0.74, -0.33, 0.315)], 0.03, 10, 8)
for x in (0.0, -0.76):
    rbox('lining', (0.38, 0.15, 0.018), (x, -0.24, 0.318), 0.008, 3, rot=(-0.06, 0, 0))
rbox('lining', (0.17, 0.2, 0.03), (MID, -0.26, 0.335), 0.014, 3)
for k in range(4):
    rbox('button', (0.022, 0.03, 0.008), (MID + (k - 1.5) * 0.03, -0.25, 0.319), 0.003, 2)
rbox('mark', (0.05, 0.04, 0.006), (MID, -0.19, 0.32), 0.003, 2)

# пол и педали
rbox('dash_low', (1.86, 1.7, 0.03), (MID, -0.4, -1.02), 0.01)
rbox('dash_low', (1.86, 0.03, 0.5), (MID, -1.2, -0.8), 0.01)
rbox('under', (0.05, 0.012, 0.15), (-0.12, -0.86, -0.86), 0.006, 2, rot=(0.5, 0, 0))
rbox('trim_silver', (0.08, 0.014, 0.06), (0.02, -0.82, -0.82), 0.01, 3, rot=(0.5, 0, 0))
for k in range(5):
    rbox('button', (0.042, 0.006, 0.01), (-0.12, -0.85 - 0.013 * (k - 2), -0.857 + (k - 2) * 0.026), 0.002, 1, rot=(0.5, 0, 0))
# дворники лежат у стекла
for x in (0.3, -0.42):
    tube('button', [(x, -1.28, -0.262), (x - 0.3, -1.25, -0.248), (x - 0.58, -1.2, -0.24)], (0.007, 0.005), 6, 4)
cars.finish('cockpit')

# ---------- зеркала: каждое отдельно, начало координат в середине стекла; отражение рисует игра (материал mirror_glass) ----------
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

# ---------- руль: крутится вокруг оси Y ----------
R = 0.183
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
lathe('button', [(0.071, -0.028), (0.074, -0.006), (0.07, 0.008), (0.058, 0.017), (0.036, 0.022), (0.0, 0.024)], (0, 0, 0), 44, rot=RX(math.radians(-90)))
tube('under', [(math.cos(a) * 0.0655, 0.0125, math.sin(a) * 0.0655) for a in (i / 40 * 2 * math.pi for i in range(41))], 0.0012, 5, 1)
lathe('trim_silver', [(0.0225, 0.0225), (0.0225, 0.0252), (0.019, 0.0258), (0.0185, 0.0238), (0.0, 0.0238)], (0, 0, 0), 30, rot=RX(math.radians(-90)))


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


for s in (-1, 1):
    spoke([(s * 0.055, 0, 0.006), (s * 0.172, 0, 0.014)], 0.031, 0.024)
    spoke([(s * 0.078, 0, 0.0075), (s * 0.15, 0, 0.0125)], 0.024, 0.02, 'trim_silver', 0.004, 0.003)
    rbox('button', (0.052, 0.008, 0.03), (s * 0.116, 0.0095, 0.0105), 0.006, 3, rot=(0, -s * 0.07, 0))
    for dx, dz in ((-0.015, 0.008), (0.015, 0.008), (-0.015, -0.007), (0.015, -0.007)):
        rbox('piano', (0.022, 0.004, 0.0105), (s * 0.116 + dx, 0.0145, 0.0105 + dz), 0.002, 2)
        rbox('mark', (0.006, 0.001, 0.0016), (s * 0.116 + dx, 0.0168, 0.0105 + dz), 0.0003)
    spoke([(s * 0.018, 0, -0.055), (s * 0.03, 0, -0.176)], 0.0105, 0.0085, 'trim_silver', 0.012)
    rbox('piano', (0.012, 0.03, 0.055), (s * 0.128, -0.022, 0.03), 0.005, 2, rot=(0, -s * 0.2, 0))  # лепестки
spoke([(0, 0, -0.06), (0, 0, -0.172)], 0.012, 0.018, 'button', 0.012, -0.004)
cars.finish('steering')

bpy.ops.object.select_all(action='SELECT')
OUT.parent.mkdir(exist_ok=True)
out = sys.argv[1] if len(sys.argv) > 1 else str(OUT)
bpy.ops.export_scene.gltf(filepath=out, export_format='GLB', export_yup=True, export_apply=True, export_animations=False, export_vertex_color='ACTIVE')
