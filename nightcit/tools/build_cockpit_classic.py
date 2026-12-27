"""Салон баварского седана девяностых: python tools/build_cockpit_classic.py (нужен bpy).
Панель развёрнута к водителю, круглые приборы, магнитола и климат с янтарной подсветкой, ёлочка под зеркалом.
Экраны рисует игра: screen_dash (приборы) и screen_radio (магнитола); значки glow_* загораются вместе с фарами."""
import math

import bpy  # noqa: F401  mathutils лежит внутри bpy

from mathutils import Matrix, Vector

import build_cars as cars
from build_cars import curve, mix
from cockpit_kit import MID, RX, ceiling, column, doors, export, floor, loft, mirrors, plane, rim, seats, smooth_step, spoke, tunnel, vent
from kit3d import PARTS, lathe, mat, obj_from, rbox, spline, tube

mat('lining_black', (30, 30, 32), 0.95)
mat('screen_radio', (0, 8, 0), 0.4)
mat('glow_amber', (190, 176, 160), 0.6)
mat('glow_red', (200, 60, 46), 0.6)
mat('felt_green', (20, 74, 38), 0.95)

# ---------- панель ----------
xs = sorted([mix(-1.27, 0.51, i / 60) for i in range(61)] + [-0.262, -0.245, 0.245, 0.262])
STACK = -0.42  # середина магнитолы


def face(x):
    """Профиль сверху вниз: (y, z). Полка ровная, у пассажира уступ, напротив водителя колодец приборов."""
    side, well = abs(x - MID) / 0.89, smooth_step(-0.262, -0.245, x) * (1 - smooth_step(0.245, 0.262, x))
    d = -0.045 * side ** 3 - 0.1 * well
    return [(-1.32, -0.3), (-1.18, -0.266), (-1.0, -0.254), (-0.88, -0.256), (-0.8 + d, -0.266), (-0.765 + d, -0.284), (-0.752 + d, -0.315), (-0.75 + d, -0.37)]


def lower(x):
    knee, side = smooth_step(-0.3, -0.2, x), abs(x - MID) / 0.89
    d = -0.045 * side ** 3
    return [(-0.752 + d, -0.372), (-0.728 + d, -0.382), (-0.722 + d, -0.41), (-0.735 + d, -0.49), (-0.775 + d, mix(-0.57, -0.54, knee)), (-0.86, mix(-0.63, -0.58, knee)), (-1.0, mix(-0.68, -0.6, knee)), (-1.25, -0.64)]


def rounded(row, x, n=5):
    return spline([Vector((x, y, z)) for y, z in row], n)


loft('dash_soft', [rounded(face(x), x) for x in xs])
loft('dash_low', [rounded(lower(x), x) for x in xs])
for k in range(34):
    rbox('under', (0.026, 0.012, 0.004), (mix(-1.1, 0.34, k / 33), -1.13, -0.259), 0.002)
# крышка бардачка и ручка
for a, b in (((-0.66, -0.4), (-1.18, -0.4)), ((-0.66, -0.4), (-0.67, -0.56)), ((-0.67, -0.56), (-1.16, -0.56)), ((-1.18, -0.4), (-1.16, -0.56))):
    pts = [(mix(a[0], b[0], t), mix(a[1], b[1], t)) for t in (0, 0.25, 0.5, 0.75, 1)]
    tube('under', [(x, curve([(-z, y) for y, z in lower(x)], -z) + 0.001, z) for x, z in pts], 0.0024, 5, 2)
rbox('button', (0.09, 0.012, 0.022), (-0.92, -0.72, -0.43), 0.005, 3)


# ---------- козырёк: низкая широкая арка, справа перетекает в центральную консоль ----------
def hood(r, depth, z):
    out = []
    for i in range(37):
        a = math.pi * i / 36
        c, s = math.cos(a), math.sin(a)
        out.append((math.copysign(abs(c) ** 0.6, c) * (0.25 + r), depth, z + (0.094 + r * 0.8) * abs(s) ** 0.5))
    return out


loft('dash_soft', [hood(0.05, -1.02, -0.36), hood(0.045, -0.88, -0.333), hood(0.036, -0.74, -0.318), hood(0.026, -0.69, -0.314), hood(0.014, -0.678, -0.313), hood(0.004, -0.684, -0.314), hood(0.0, -0.71, -0.317), hood(-0.006, -0.8, -0.327)])
rbox('dash_low', (0.53, 0.12, 0.05), (0, -0.74, -0.43), 0.02, 3)
rbox('under', (0.51, 0.01, 0.2), (0, -0.81, -0.35), 0.003)
plane('screen_dash', (0.46, 0.1725), (0, -0.792, -0.318), -0.24)
rings = Matrix.Translation((0, -0.79, -0.318)) @ Matrix.Rotation(-0.24, 4, 'X')
K = 0.46 / 1248  # холст приборов: метров в точке
for px, py, pr in ((384, 246, 190), (864, 246, 190), (92, 330, 84), (1156, 330, 84)):  # тонкие чёрные кольца
    start = len(PARTS)
    r = pr * K
    lathe('button', [(r * 1.0, 0.0), (r * 1.01, 0.006), (r * 1.05, 0.008), (r * 1.08, 0.0)], seg=44, rot=RX(math.radians(-90)), caps=False)
    for o in PARTS[start:]:
        o.data.transform(rings @ Matrix.Translation(((624 - px) * K, 0, (234 - py) * K)))

# ---------- центральная консоль: повёрнута к водителю ----------
start = len(PARTS)


def dot(x, z, w=0.007, h=0.0022, material='glow_amber'):
    rbox(material, (w, 0.001, h), (x, 0.0125, z), 0.0003)


def sign(points, material='glow_amber', w=0.0009):
    tube(material, [(x, 0.0127, z) for x, z in points], w, 4, 1)


rbox('dash_low', (0.3, 0.07, 0.4), (0, -0.036, -0.48), 0.018, 4)
vent(-0.071, -0.316, 0.128, 0.044, -0.004)
vent(0.071, -0.316, 0.128, 0.044, -0.004)
# ряд клавиш: свет, обогрев стекла, аварийка, кондиционер
for k in range(5):
    rbox('button', (0.043, 0.01, 0.019), ((2 - k) * 0.047, 0.007, -0.355), 0.003, 2)
x = 0.094
sign([(x + 0.002, -0.351), (x + 0.007, -0.3515), (x + 0.007, -0.3585), (x + 0.002, -0.359), (x + 0.002, -0.351)])
for k in range(3):
    dot(x - 0.004, -0.352 - k * 0.003, 0.006, 0.0011)
x = 0.047
sign([(x + 0.007, -0.3505), (x - 0.007, -0.3505), (x - 0.007, -0.3595), (x + 0.007, -0.3595), (x + 0.007, -0.3505)])
for k in (-1, 0, 1):
    dot(x + k * 0.004, -0.355, 0.0011, 0.006)
for r in (0.0068, 0.0032):
    sign([(math.sin(a) * r, -0.3565 + math.cos(a) * r) for a in (0, 2.094, 4.189, 6.283)], 'glow_red', 0.001)
for k in range(3):
    a = k * math.pi / 3
    sign([(-0.047 + math.cos(a) * 0.005, -0.355 + math.sin(a) * 0.005), (-0.047 - math.cos(a) * 0.005, -0.355 - math.sin(a) * 0.005)])
dot(-0.094, -0.355, 0.008)
# магнитола: окошко, клавиши, ручка громкости
rbox('piano', (0.27, 0.018, 0.062), (0, -0.002, -0.405), 0.005, 3)
for a, b in (((-0.137, -0.373), (0.137, -0.373)), ((-0.137, -0.437), (0.137, -0.437))):
    tube('trim_silver', [(a[0], 0.006, a[1]), (b[0], 0.006, b[1])], 0.0011, 5, 1)
rbox('under', (0.15, 0.003, 0.034), (0.034, 0.0075, -0.3945), 0.002, 2)
plane('screen_radio', (0.144, 0.029), (0.034, 0.0095, -0.3945), 0)
for k in range(6):
    rbox('button', (0.021, 0.008, 0.012), (0.096 - k * 0.025, 0.008, -0.4245), 0.002, 2)
    dot(0.096 - k * 0.025, -0.4245, 0.0025, 0.0055)
lathe('button', [(0.0155, 0.0), (0.0155, 0.013), (0.013, 0.016), (0.0, 0.016)], (0.119, 0.004, -0.3945), 26, rot=RX(math.radians(-90)))
rbox('glow_amber', (0.0016, 0.001, 0.007), (0.119, 0.0205, -0.389), 0.0003)
for row in range(3):  # клавиатура справа
    for k in range(3):
        rbox('button', (0.019, 0.008, 0.0125), (-0.066 - k * 0.0225, 0.008, -0.388 - row * 0.0165), 0.002, 2)
        dot(-0.066 - k * 0.0225, -0.388 - row * 0.0165, 0.0085)
# климат: столбик значков и большая ручка с янтарной шкалой
rbox('piano', (0.27, 0.018, 0.092), (0, -0.002, -0.493), 0.005, 3)


def dial(x, z, r, n, red=None):
    lathe('button', [(r, 0.0), (r, 0.012), (r * 0.94, 0.016), (0.0, 0.0165)], (x, 0.004, z), 30, rot=RX(math.radians(-90)))
    rbox('glow_amber', (0.0022, 0.001, r * 0.5), (x + r * 0.2, 0.0212, z + r * 0.52), 0.0003, 1, rot=(0, 0.35, 0))
    for i in range(n):
        a = math.radians(225 - 270 * i / (n - 1))
        c, s = math.cos(a), math.sin(a)
        tube('glow_red' if red and i >= red else 'glow_amber', [(x - c * r * 1.2, 0.0085, z + s * r * 1.2), (x - c * r * (1.5 if i % 2 == 0 else 1.36), 0.0085, z + s * r * (1.5 if i % 2 == 0 else 1.36))], 0.0009, 4, 1)


dial(-0.083, -0.493, 0.0235, 13, 10)
dial(0.083, -0.493, 0.0235, 13)
for k in range(3):
    z = -0.468 - k * 0.025
    rbox('button', (0.05, 0.008, 0.019), (0, 0.008, z), 0.003, 2)
sign([(0.009, -0.4715), (0.007, -0.4635), (-0.007, -0.4635), (-0.009, -0.4715), (0.009, -0.4715)])
sign([(0.009, -0.493), (0.0, -0.493), (-0.004, -0.4885)])
sign([(0.0, -0.493), (-0.004, -0.4975)])
sign([(0.006, -0.513), (-0.006, -0.523)])
sign([(-0.006, -0.513), (0.006, -0.523)])
rbox('button', (0.27, 0.014, 0.05), (0, -0.002, -0.572), 0.006, 3)  # пепельница
rbox('under', (0.1, 0.004, 0.004), (0, 0.006, -0.556), 0.001)
for o in PARTS[start:]:
    o.data.transform(Matrix.Translation((STACK, -0.7, 0)) @ Matrix.Rotation(0.3, 4, 'Z') @ Matrix.Translation((0, 0, 0)))
# щека консоли закрывает зазор до панели
loft('dash_low', [[(STACK + dx, y, z) for dx, y in ((-0.13, -0.81), (-0.146, -0.76), (-0.143, -0.745))] for z in (-0.285, -0.4, -0.52, -0.66)])

vent(0.4, -0.325, 0.12, 0.05, -0.752, -0.16)
vent(-1.152, -0.325, 0.12, 0.05, -0.752, 0.16)
# поворотный выключатель света слева от руля
lathe('button', [(0.021, 0.0), (0.021, 0.014), (0.018, 0.018), (0.0, 0.018)], (0.4, -0.732, -0.43), 26, rot=RX(math.radians(-90)))
rbox('glow_amber', (0.002, 0.001, 0.012), (0.4, -0.7135, -0.425), 0.0003)
for a in (-0.9, 0.0, 0.9):
    rbox('glow_amber', (0.004, 0.001, 0.0022), (0.4 + math.sin(a) * 0.03, -0.721, -0.43 + math.cos(a) * 0.03), 0.0003)

column()
tunnel()
seats()
doors('lining_black')
ceiling('lining_black')
floor()
cars.finish('cockpit_classic')

mirrors()

# ---------- руль: три широкие спицы, круглая подушка без эмблемы ----------
rim()
lathe('button', [(0.066, -0.028), (0.069, -0.004), (0.064, 0.012), (0.05, 0.02), (0.03, 0.0235), (0.0, 0.0245)], (0, 0, 0), 44, rot=RX(math.radians(-90)))
tube('under', [(math.cos(a) * 0.045, 0.0212, math.sin(a) * 0.045) for a in (i / 40 * 2 * math.pi for i in range(41))], 0.001, 5, 1)
for s in (-1, 1):
    spoke([(s * 0.05, 0, 0.004), (s * 0.174, 0, 0.022)], 0.036, 0.021)
    rbox('piano', (0.03, 0.006, 0.014), (s * 0.108, 0.0105, 0.012), 0.004, 3, rot=(0, -s * 0.14, 0))
spoke([(0, 0, -0.05), (0, 0, -0.174)], 0.034, 0.021)
cars.finish('steering_classic')

# ---------- ёлочка-пахучка: начало координат там, где держится нитка ----------
half = [(0.0, -0.052), (0.009, -0.062), (0.0055, -0.0625), (0.0155, -0.078), (0.0095, -0.0785), (0.0215, -0.0965), (0.0135, -0.097), (0.027, -0.1165), (0.0165, -0.117), (0.0305, -0.137), (0.006, -0.137), (0.006, -0.146), (0.0125, -0.146), (0.0125, -0.1515), (0.0, -0.1515)]
ring = half + [(-x, z) for x, z in reversed(half[1:-1])]
import bmesh  # noqa: E402
bm = bmesh.new()
front = [bm.verts.new((x, 0.0011, z)) for x, z in ring]
back = [bm.verts.new((x, -0.0011, z)) for x, z in ring]
bm.faces.new(front)
bm.faces.new(back[::-1])
for i in range(len(ring)):
    j = (i + 1) % len(ring)
    bm.faces.new((front[j], front[i], back[i], back[j]))
bmesh.ops.triangulate(bm, faces=bm.faces)
bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
obj_from(bm, 'felt_green')
for s in (-1, 1):
    tube('trim_silver', [(s * 0.005, 0, 0.0), (s * 0.0035, 0, -0.03), (0, 0, -0.054)], 0.0005, 4, 3)
cars.finish('freshener')

export('cockpit_classic.glb')
