"""Свои салоны для машин, к которым открытого салона нет: python tools/build_cabins_own.py имя… --out папка.
retro — седан девяностых, sorok — просторный седан нулевых с серебристой консолью, nemec — строгий чёрный с круглыми дефлекторами и красной подсветкой,
semdesyat — новый бизнес-седан: консоль волной и большой экран; eska — тихий светлый салон с широким экраном у стекла; mirrors — зеркала и ёлочка, общие для всех салонов.
Начало координат — глаза водителя, нос машины в −Y, руль слева (+X)."""
import math
import sys
from pathlib import Path

import bpy  # noqa: F401 — без него нет mathutils
from mathutils import Matrix, Vector

import build_cars as cars
from build_cars import mix
from cockpit_kit import CARS as OUT, MID, RX, ceiling, column, doors, floor, knob, loft, mirrors, plane, rim, seats, smooth_step, spoke, tunnel
from kit3d import MATS, PARTS, lathe, mat, rbox, spline, tube

for title, color, rough, metal in (('own_top', (40, 40, 43), 0.8, 0), ('own_low', (120, 116, 108), 0.85, 0), ('own_face', (28, 28, 30), 0.4, 0), ('own_trim', (178, 180, 184), 0.32, 0.7), ('own_wood', (84, 46, 24), 0.22, 0), ('own_red', (255, 40, 24), 0.5, 0)):
    mat(title, color, rough, metal, 1.2 if title == 'own_red' else 0)
mat('screen_radio', (0, 8, 0), 0.4)
mat('glow_thread', (150, 200, 255), 0.4, 0, 1.4)
XS = sorted([mix(-1.27, 0.51, i / 56) for i in range(57)] + [-0.25, -0.235, 0.235, 0.25])
well = lambda x, w=0.235: smooth_step(-w - 0.015, -w, x) * (1 - smooth_step(w, w + 0.015, x))


def paint(name, color):
    from kit3d import srgb
    MATS[name].node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (*srgb(color), 1)


def body(top, low, bulge=0.0, flat=0.05):
    """Панель одним телом: верх и низ. bulge — насколько середина выступает к водителю."""
    def edge(x):
        mid = smooth_step(-0.64, -0.52, x) * (1 - smooth_step(-0.24, -0.14, x))
        return bulge * mid - flat * (abs(x - MID) / 0.89) ** 3
    up = lambda x: [Vector((x, y, z)) for y, z in ((-1.32, -0.3), (-1.18, -0.262), (-1.0, -0.245), (-0.86, -0.25), (-0.79 + edge(x) - 0.1 * well(x), -0.262), (-0.75 + edge(x) - 0.1 * well(x), -0.285), (-0.74 + edge(x) - 0.1 * well(x), -0.32), (-0.738 + edge(x) - 0.1 * well(x), -0.385))]
    down = lambda x: [Vector((x, y, z)) for y, z in ((-0.738 + edge(x), -0.385), (-0.728 + edge(x), -0.43), (-0.735 + edge(x), -0.49), (-0.775 + edge(x), -0.555), (-0.86, -0.61), (-1.0, -0.65), (-1.25, -0.64))]
    loft(top, [spline(up(x), 4) for x in XS])
    loft(low, [spline(down(x), 4) for x in XS])
    return edge


def cowl(r, high, w=0.228, power=0.72, material='own_top'):
    """Козырёк над приборами: power — насколько прямые углы (меньше — прямее)."""
    def arch(k, y, z):
        return [(math.copysign(abs(math.cos(a)) ** power, math.cos(a)) * (w + k), y, z + (high + k * 0.8) * abs(math.sin(a)) ** (power * 0.86)) for a in (math.pi * i / 32 for i in range(33))]
    loft(material, [arch(r, -1.02, -0.36), arch(r + 0.004, -0.86, -0.33), arch(r, -0.72, -0.32), arch(r * 0.7, -0.672, -0.316), arch(r * 0.35, -0.662, -0.315), arch(0.002, -0.672, -0.316), arch(0.0, -0.7, -0.318), arch(-0.004, -0.79, -0.327)])
    rbox('under', (w * 2 + 0.02, 0.01, 0.2), (0, -0.81, -0.35), 0.003)
    rbox(material, (w * 2 + 0.01, 0.12, 0.05), (0, -0.738, -0.435), 0.02, 3)
    plane('screen_dash', (0.416, 0.156), (0, -0.79, -0.32), -0.24)


def grille(x, z, w, h, y, turn=0.0, frame='own_trim', bars=5):
    """Прямоугольный дефлектор."""
    m = Matrix.Translation((x, y, z)) @ Matrix.Rotation(turn, 4, 'Z') @ Matrix.Rotation(-0.1, 4, 'X')
    start = len(PARTS)
    rbox(frame, (w + 0.008, 0.02, h + 0.008), (0, -0.008, 0), 0.006, 3)
    rbox('under', (w - 0.006, 0.006, h - 0.006), (0, 0.001, 0), 0.004, 2)
    for k in range(bars):
        rbox('button', (w - 0.01, 0.016, 0.003), (0, 0.003, (k - (bars - 1) / 2) * (h - 0.008) / bars), 0.001, 1, rot=(0.35, 0, 0))
    rbox('button', (0.012, 0.01, 0.014), (0, 0.014, 0), 0.003, 2)
    for o in PARTS[start:]:
        o.data.transform(m)


def round_vent(x, z, r, y, turn=0.0, frame='own_trim'):
    m = Matrix.Translation((x, y, z)) @ Matrix.Rotation(turn, 4, 'Z') @ Matrix.Rotation(-0.1, 4, 'X')
    start = len(PARTS)
    lathe(frame, [(r * 1.13, -0.02), (r * 1.13, 0.004), (r * 1.04, 0.009), (r, 0.004), (r, -0.014)], seg=32, rot=RX(math.radians(-90)), caps=False)
    lathe('under', [(r, -0.012), (0, -0.013)], seg=28, rot=RX(math.radians(-90)))
    for k in range(-2, 3):
        rbox('button', (2 * math.sqrt(max(0.05, 1 - (k * 0.36) ** 2)) * r * 0.97, 0.014, 0.0028), (0, -0.003, k * r * 0.36), 0.001, 1, rot=(0.3, 0, 0))
    lathe('button', [(r * 0.22, 0.0), (r * 0.22, 0.008), (0, 0.009)], seg=16, rot=RX(math.radians(-90)))
    for o in PARTS[start:]:
        o.data.transform(m)


def keys(n, z, gap, size, material='button', y=0.008):
    for k in range(n):
        x = (k - (n - 1) / 2) * gap
        rbox(material, (size[0], 0.008, size[1]), (x, y, z), 0.0025, 2)
        rbox('mark', (size[0] * 0.34, 0.001, 0.002), (x, y + 0.0045, z), 0.0003)


def console(at, build, turn=0.06, lean=0.0):
    """Середина панели собирается у нуля и ставится на место."""
    start = len(PARTS)
    build()
    for o in PARTS[start:]:
        o.data.transform(Matrix.Translation(at) @ Matrix.Rotation(turn, 4, 'Z') @ Matrix.Rotation(lean, 4, 'X'))


def glovebox(material='under', y=-0.724):
    for a, b in (((-0.62, -0.44), (-1.18, -0.44)), ((-0.62, -0.44), (-0.64, -0.55)), ((-0.64, -0.55), (-1.16, -0.55)), ((-1.18, -0.44), (-1.16, -0.55))):
        tube(material, [(mix(a[0], b[0], t), y - 0.05 * (abs(mix(a[0], b[0], t) - MID) / 0.89) ** 3 - 0.35 * max(0, -0.49 - mix(a[1], b[1], t)), mix(a[1], b[1], t)) for t in (0, 0.25, 0.5, 0.75, 1)], 0.0024, 5, 2)
    rbox('own_face', (0.09, 0.012, 0.022), (-0.9, y - 0.002, -0.455), 0.006, 3)


def rest(name, skin='lining'):
    column()
    tunnel()
    seats()
    doors(skin)
    ceiling(skin)
    floor()
    cars.finish(f'cockpit_{name}')


def pad(r, high=0.024, material='button', sx=1.0, sz=1.0, drop=0.0):
    start = len(PARTS)
    lathe(material, [(r, -0.028), (r * 1.03, -0.004), (r * 0.96, high * 0.5), (r * 0.7, high * 0.86), (0.0, high)], (0, 0, 0), 44, rot=RX(math.radians(-90)))
    for o in PARTS[start:]:
        o.data.transform(Matrix.Translation((0, 0, drop)) @ Matrix.Diagonal((sx, 1, sz, 1)))


def retro():
    """Девяностые: серый пластик, прямые дефлекторы, кассетная магнитола, четырёхспицевый руль с большой подушкой."""
    paint('own_top', (62, 63, 66)); paint('own_low', (112, 111, 108)); paint('seat', (92, 92, 94))
    body('own_top', 'own_low', 0.015, 0.03)
    cowl(0.036, 0.098, power=0.5)

    def middle():
        rbox('own_top', (0.27, 0.06, 0.34), (0, -0.034, -0.46), 0.014, 4)
        for s in (-1, 1):
            grille(s * 0.062, -0.322, 0.108, 0.05, 0.0, frame='own_face')
        rbox('own_face', (0.2, 0.012, 0.056), (0, 0.0, -0.392), 0.004, 2)
        plane('screen_radio', (0.12, 0.024), (0.02, 0.0075, -0.381), 0)
        keys(6, -0.41, 0.024, (0.019, 0.01), y=0.006)
        knob(-0.082, 0.003, -0.383, 0.011, 0.0)
        rbox('own_face', (0.2, 0.012, 0.08), (0, 0.0, -0.475), 0.004, 2)
        for k in (-1, 0, 1):
            knob(k * 0.062, 0.004, -0.476, 0.0185, 0.0)
        rbox('own_top', (0.2, 0.014, 0.05), (0, 0.0, -0.556), 0.006, 3)
        rbox('under', (0.07, 0.003, 0.004), (0, 0.008, -0.542), 0.001)
        rbox('red_line', (0.016, 0.01, 0.012), (0, 0.002, -0.355), 0.002, 2)
    console((MID, -0.712, 0), middle, 0.03)
    grille(0.4, -0.33, 0.115, 0.052, -0.756, -0.12, 'own_face')
    grille(-1.155, -0.33, 0.115, 0.052, -0.756, 0.12, 'own_face')
    glovebox()
    rest('retro')
    rim()
    pad(0.078, 0.028, sx=1.12, sz=0.86)
    for s in (-1, 1):
        spoke([(s * 0.06, 0, 0.014), (s * 0.175, 0, 0.034)], 0.022, 0.018)
        spoke([(s * 0.052, 0, -0.03), (s * 0.128, 0, -0.122)], 0.02, 0.017)
    cars.finish('steering_retro')


def sorok():
    """Нулевые: чёрный верх, светлый низ, серебристая консоль расширяется вверх, крупные ручки климата, трёхспицевый руль."""
    paint('own_top', (44, 44, 47)); paint('own_low', (150, 143, 130)); paint('seat', (128, 120, 108))
    edge = body('own_top', 'own_low', 0.02, 0.05)
    cowl(0.04, 0.1, power=0.62)
    loft('own_wood', [[(x, -0.733 + edge(x) + dy, z) for dy, z in ((0.0, -0.375), (0.011, -0.379), (0.013, -0.394), (0.011, -0.408), (0.0, -0.412))] for x in XS if abs(x) > 0.24])

    def middle():
        loft('own_trim', [[(sx * w, y, z) for sx, y in ((-1.02, -0.05), (-1.0, -0.004), (-0.9, 0.006), (0.9, 0.006), (1.0, -0.004), (1.02, -0.05))] for z, w in ((-0.275, 0.168), (-0.34, 0.165), (-0.43, 0.146), (-0.52, 0.126), (-0.6, 0.112))])
        for s in (-1, 1):
            grille(s * 0.118, -0.33, 0.058, 0.082, 0.004, s * -0.05, 'own_face', 7)
        rbox('own_face', (0.166, 0.014, 0.094), (0, 0.004, -0.333), 0.006, 3)
        plane('screen_map', (0.146, 0.065), (0, 0.0125, -0.325), 0)
        keys(6, -0.371, 0.0235, (0.018, 0.009), y=0.011)
        rbox('own_face', (0.205, 0.012, 0.062), (0, 0.004, -0.425), 0.006, 3)
        plane('screen_radio', (0.11, 0.0223), (0, 0.0115, -0.412), 0)
        keys(5, -0.441, 0.025, (0.02, 0.01), y=0.01)
        for s in (-1, 1):
            knob(s * 0.082, 0.006, -0.425, 0.0165, 0.0)
        for k in (-1, 0, 1):
            knob(k * 0.066, 0.004, -0.51, 0.0235 if k else 0.019, 0.0)
        keys(4, -0.552, 0.034, (0.027, 0.012), y=0.01)
    console((MID, -0.708, 0), middle, 0.05)
    grille(0.4, -0.328, 0.112, 0.06, -0.756, -0.14)
    grille(-1.155, -0.328, 0.112, 0.06, -0.756, 0.14)
    glovebox('own_top')
    rest('sorok')
    rim()
    pad(0.07, 0.027, sx=1.1, sz=0.95)
    for s in (-1, 1):
        spoke([(s * 0.056, 0, 0.004), (s * 0.174, 0, 0.018)], 0.03, 0.022)
        spoke([(s * 0.08, 0, 0.0055), (s * 0.15, 0, 0.013)], 0.021, 0.018, 'own_trim', 0.004, 0.003)
        rbox('button', (0.034, 0.006, 0.024), (s * 0.114, 0.0125, 0.01), 0.005, 2)
        rbox('mark', (0.014, 0.001, 0.002), (s * 0.114, 0.0158, 0.01), 0.0003)
    spoke([(-0.012, 0, -0.05), (-0.02, 0, -0.174)], 0.022, 0.018, 'own_trim')
    spoke([(0.012, 0, -0.05), (0.02, 0, -0.174)], 0.022, 0.018, 'own_trim')
    cars.finish('steering_sorok')


def nemec():
    """Строгий чёрный: круглые дефлекторы в тонких кольцах, магнитола и климат ровными полками, красные значки."""
    paint('own_top', (30, 30, 32)); paint('own_low', (38, 38, 41)); paint('seat', (46, 46, 49)); paint('mark', (255, 70, 50))
    edge = body('own_top', 'own_low', 0.012, 0.045)
    cowl(0.034, 0.1, power=0.68)
    loft('own_trim', [[(x, -0.733 + edge(x) + dy, z) for dy, z in ((0.0, -0.386), (0.009, -0.389), (0.009, -0.396), (0.0, -0.399))] for x in XS if abs(x) > 0.24])

    def middle():
        rbox('own_top', (0.29, 0.06, 0.35), (0, -0.034, -0.46), 0.016, 4)
        for s in (-1, 1):
            round_vent(s * 0.076, -0.33, 0.034, 0.0)
        keys(3, -0.33, 0.0, (0.02, 0.016))
        rbox('own_face', (0.236, 0.012, 0.074), (0, 0.0, -0.418), 0.004, 3)
        plane('screen_radio', (0.124, 0.025), (0, 0.0075, -0.402), 0)
        keys(6, -0.434, 0.022, (0.018, 0.0115), y=0.007)
        for s in (-1, 1):
            knob(s * 0.093, 0.003, -0.417, 0.015, 0.0)
        rbox('own_face', (0.236, 0.012, 0.058), (0, 0.0, -0.493), 0.004, 3)
        for k in (-1, 0, 1):
            knob(k * 0.074, 0.003, -0.493, 0.0205, 0.0)
        for k in range(5):
            rbox('button', (0.034, 0.01, 0.02), ((k - 2) * 0.042, 0.002, -0.55), 0.003, 2)
            rbox('own_red', (0.008, 0.001, 0.002), ((k - 2) * 0.042, 0.0075, -0.55), 0.0003)
    console((MID, -0.71, 0), middle, 0.09)
    round_vent(0.4, -0.335, 0.036, -0.752, -0.14)
    round_vent(-1.155, -0.335, 0.036, -0.752, 0.14)
    lathe('button', [(0.021, 0.0), (0.021, 0.014), (0.018, 0.018), (0.0, 0.018)], (0.4, -0.728, -0.44), 26, rot=RX(math.radians(-90)))
    glovebox()
    rest('nemec')
    rim()
    pad(0.066, 0.026)
    for s in (-1, 1):
        spoke([(s * 0.05, 0, 0.0), (s * 0.174, 0, 0.012)], 0.034, 0.024)
        rbox('own_face', (0.036, 0.006, 0.026), (s * 0.112, 0.0125, 0.006), 0.005, 2)
        rbox('own_red', (0.012, 0.001, 0.002), (s * 0.112, 0.016, 0.006), 0.0003)
    spoke([(0, 0, -0.05), (0, 0, -0.174)], 0.036, 0.024)
    spoke([(0, 0, -0.085), (0, 0, -0.165)], 0.022, 0.015, 'own_trim', 0.004, 0.003)
    cars.finish('steering_nemec')


def semdesyat():
    """Новый бизнес-седан: серебристая линия волной уходит от приборов вниз к рычагу, экран в чёрной рамке заподлицо."""
    paint('own_top', (30, 30, 32)); paint('own_low', (74, 58, 46)); paint('seat', (112, 86, 64))
    edge = body('own_top', 'own_low', 0.03, 0.06)
    cowl(0.034, 0.1, power=0.74)

    def middle():
        wide = lambda z: mix(0.17, 0.12, smooth_step(-0.3, -0.6, z)) if z > -0.6 else 0.12
        rows = [(z, 0.17 - 0.05 * smooth_step(0.28, 0.6, -z)) for z in (-0.268, -0.3, -0.36, -0.42, -0.48, -0.54, -0.6)]
        loft('piano', [[(sx * w, y, z) for sx, y in ((-1.03, -0.06), (-1.0, -0.004), (-0.95, 0.004), (0.95, 0.004), (1.0, -0.004), (1.03, -0.06))] for z, w in rows])
        for s in (-1, 1):  # волна: слева тонкая, справа широкая
            tube('own_trim', [(s * (w + 0.004), 0.004, z) for z, w in rows], 0.0055 if s > 0 else 0.0085, 8, 4)
        plane('screen_map', (0.216, 0.0965), (0, 0.0062, -0.335), 0)
        for s in (-1, 1):
            for k in range(4):
                rbox('button', (0.016, 0.006, 0.014), (s * 0.128, 0.006, -0.3 - k * 0.022), 0.002, 2)
                rbox('mark', (0.007, 0.001, 0.0018), (s * 0.128, 0.0095, -0.3 - k * 0.022), 0.0003)
            knob(s * 0.12, 0.004, -0.4, 0.013, 0.0)
        for s in (-1, 1):
            grille(s * 0.062, -0.437, 0.106, 0.036, 0.006, frame='own_trim', bars=4)
        rbox('own_face', (0.2, 0.012, 0.06), (0, 0.004, -0.508), 0.006, 3)
        rbox('under', (0.076, 0.003, 0.02), (0, 0.0105, -0.497), 0.003, 2)
        for x in (-0.022, 0.022):
            rbox('mark', (0.014, 0.001, 0.009), (x, 0.0125, -0.497), 0.0004)
        for s in (-1, 1):
            knob(s * 0.078, 0.006, -0.502, 0.0175, 0.0)
        keys(6, -0.527, 0.0195, (0.016, 0.009), y=0.01)
    console((MID, -0.7, 0), middle, 0.07)
    # деревянная планка перед пассажиром и строчка
    loft('own_wood', [[(x, -0.733 + edge(x) + dy, z - 0.014 * smooth_step(-0.55, -1.2, x)) for dy, z in ((0.0, -0.392), (0.01, -0.396), (0.012, -0.414), (0.01, -0.43), (0.0, -0.434))] for x in XS if x < -0.56])
    tube('own_trim', [(x, -0.72 + edge(x), -0.388 - 0.014 * smooth_step(-0.55, -1.2, x)) for x in XS if x < -0.56], 0.0026, 6, 2)
    grille(0.4, -0.335, 0.108, 0.056, -0.752, -0.16)
    grille(-1.155, -0.335, 0.108, 0.05, -0.75, 0.16)
    glovebox('own_top')
    rest('semdesyat')
    rim()
    pad(0.064, 0.026, sx=1.08)
    for s in (-1, 1):
        spoke([(s * 0.05, 0, 0.004), (s * 0.174, 0, 0.012)], 0.028, 0.021, 'piano')
        spoke([(s * 0.07, 0, -0.02), (s * 0.17, 0, -0.012)], 0.004, 0.004, 'own_trim', 0.004, 0.006)
        for k in (-1, 1):
            rbox('button', (0.02, 0.005, 0.018), (s * 0.114 + k * 0.013, 0.012, 0.008), 0.004, 2)
        spoke([(s * 0.02, 0, -0.052), (s * 0.034, 0, -0.176)], 0.009, 0.008, 'own_trim')
    cars.finish('steering_semdesyat')


def eska():
    """Тихий бизнес-класс: светлая кожа, широкий экран в нише у стекла, круглые крутилки по бокам щитка, часы со стрелками."""
    paint('own_top', (34, 31, 30)); paint('own_low', (168, 146, 120)); paint('seat', (190, 168, 140)); paint('own_wood', (62, 44, 34))
    edge = body('own_top', 'own_low', 0.0, 0.05)
    cowl(0.032, 0.098, power=0.8)
    for s in (-1, 1):  # крутилки режимов торчат из козырька, как ушки
        lathe('own_trim', [(0.017, 0.0), (0.017, 0.03), (0.0145, 0.034), (0.0, 0.034)], (s * 0.262, -0.75, -0.262), 26, rot=(0, s * math.pi / 2, 0))
        lathe('button', [(0.0178, 0.008), (0.0178, 0.024)], (s * 0.262, -0.75, -0.262), 26, rot=(0, s * math.pi / 2, 0), caps=False)

    def middle():
        rbox('piano', (0.36, 0.05, 0.142), (0, -0.036, -0.272), 0.01, 3)  # широкая ниша экрана
        plane('screen_map', (0.262, 0.117), (-0.03, -0.0098, -0.272), 0)
        rbox('own_face', (0.052, 0.004, 0.117), (0.137, -0.0112, -0.272), 0.003, 2)
        for k in range(4):
            rbox('mark', (0.02, 0.001, 0.0022), (0.137, -0.0088, -0.236 - k * 0.024), 0.0004)
        # часы между дефлекторами
        lathe('own_trim', [(0.026, -0.01), (0.026, 0.006), (0.0235, 0.008), (0.022, 0.004)], (0, 0.0, -0.385), 36, rot=RX(math.radians(-90)), caps=False)
        lathe('own_face', [(0.0232, 0.002), (0, 0.002)], (0, 0.0, -0.385), 30, rot=RX(math.radians(-90)))
        for k in range(12):
            a = k * math.pi / 6
            rbox('own_trim', (0.0014, 0.001, 0.004), (math.sin(a) * 0.0185, 0.0035, -0.385 + math.cos(a) * 0.0185), 0.0002, rot=(0, a, 0))
        rbox('own_trim', (0.0018, 0.001, 0.012), (0.004, 0.0045, -0.3805), 0.0003, rot=(0, 0.75, 0))
        rbox('own_trim', (0.0014, 0.001, 0.017), (-0.003, 0.0052, -0.3775), 0.0003, rot=(0, -0.4, 0))
        for s in (-1, 1):
            grille(s * 0.092, -0.385, 0.118, 0.04, 0.0, frame='own_trim', bars=4)
        rbox('piano', (0.31, 0.02, 0.066), (0, -0.004, -0.452), 0.008, 3)
        rbox('under', (0.09, 0.003, 0.022), (0, 0.007, -0.44), 0.003, 2)
        for x in (-0.026, 0.026):
            rbox('mark', (0.015, 0.001, 0.01), (x, 0.009, -0.44), 0.0004)
        for s in (-1, 1):
            knob(s * 0.12, 0.006, -0.452, 0.0185, 0.0)
        keys(7, -0.471, 0.024, (0.02, 0.0095), y=0.007)
        rbox('own_trim', (0.33, 0.012, 0.006), (0, -0.002, -0.496), 0.002, 2)
        rbox('own_low', (0.31, 0.04, 0.1), (0, -0.026, -0.548), 0.014, 3)
    console((MID, -0.705, 0), middle, 0.05)
    # дерево во всю ширину перед пассажиром и блестящая нить над ним
    loft('own_wood', [[(x, -0.733 + edge(x) + dy, z) for dy, z in ((0.0, -0.378), (0.011, -0.383), (0.013, -0.405), (0.011, -0.426), (0.0, -0.43))] for x in XS if x < -0.56 or x > 0.25])
    for part in ([x for x in XS if x < -0.56], [x for x in XS if x > 0.25]):
        tube('own_trim', [(x, -0.72 + edge(x), -0.374) for x in part], 0.0028, 6, 2)
    grille(0.4, -0.33, 0.112, 0.05, -0.752, -0.16)
    grille(-1.155, -0.33, 0.112, 0.05, -0.75, 0.16)
    glovebox('own_top')
    rest('eska')
    rim()
    pad(0.06, 0.026, sx=1.12)
    for s in (-1, 1):
        spoke([(s * 0.05, 0, 0.004), (s * 0.174, 0, 0.01)], 0.03, 0.022, 'own_trim')
        spoke([(s * 0.06, 0.004, 0.004), (s * 0.16, 0.004, 0.01)], 0.024, 0.018, 'piano')
        for k in (-1, 1):
            rbox('button', (0.02, 0.005, 0.02), (s * 0.114 + k * 0.013, 0.015, 0.008), 0.005, 2)
        spoke([(s * 0.026, 0, -0.05), (s * 0.05, 0, -0.172)], 0.011, 0.009, 'own_trim')
    cars.finish('steering_eska')


def sonata():
    """Корейский бизнес-седан 2026 года: один изогнутый экран от водителя до середины, под ним сплошная щель дефлекторов, рычага нет — передачи на руле."""
    paint('own_top', (26, 28, 32)); paint('own_low', (150, 152, 156)); paint('seat', (168, 170, 174)); paint('own_wood', (70, 74, 80))
    edge = body('own_top', 'own_low', 0.0, 0.05)
    far = lambda x: -0.722 + 0.12 * 0.02 * math.log1p(math.exp((-0.235 - x) / 0.02))  # середина повёрнута к водителю
    xs = [mix(-0.625, 0.245, i / 30) for i in range(31)]
    side = lambda x: 1 - 0.5 * max(0, (abs(x + 0.19) - 0.4) / 0.035) ** 2 * (abs(x + 0.19) > 0.4) * 0.12
    loft('piano', [[(x, far(x) - 0.03, -0.236), (x, far(x) - 0.004, -0.2355), (x, far(x), -0.2385), (x, far(x) - 0.01 - 0.014, -0.4045 * side(x)), (x, far(x) - 0.03, -0.408), (x, far(x) - 0.06, -0.4)] for x in xs])
    loft('own_trim', [[(x, far(x) - 0.006, -0.2325), (x, far(x) + 0.0015, -0.234), (x, far(x) + 0.0015, -0.2385), (x, far(x) - 0.006, -0.24)] for x in xs])
    rbox('under', (0.86, 0.06, 0.13), (-0.19, -0.79, -0.33), 0.01, 2)
    plane('screen_dash', (0.392, 0.147), (0.014, -0.7285, -0.3225), -0.14)
    start = len(PARTS)
    plane('screen_map', (0.3, 0.134), (0, 0, 0), -0.14)
    for o in PARTS[start:]:
        o.data.transform(Matrix.Translation((-0.43, far(-0.43) - 0.0092, -0.3225)) @ Matrix.Rotation(-0.1194, 4, 'Z'))
    # сплошная щель дефлекторов во всю панель, под ней световая нить
    vent = lambda x: -0.727 + edge(x)
    loft('under', [[(x, vent(x) + dy, z) for dy, z in ((0.0, -0.43), (0.008, -0.433), (0.008, -0.462), (0.0, -0.465))] for x in XS])
    for z in (-0.44, -0.4475, -0.455):
        tube('button', [(x, vent(x) + 0.01, z) for x in XS], 0.0016, 5, 2)
    for z in (-0.4295, -0.466):
        tube('own_trim', [(x, vent(x) + 0.008, z) for x in XS], 0.0022, 6, 2)
    for x in (-1.1, -0.66, -0.45, -0.3, 0.3):
        rbox('button', (0.016, 0.012, 0.022), (x, vent(x) + 0.012, -0.4475), 0.003, 2)
    tube('glow_thread', [(x, vent(x) + 0.006, -0.4745) for x in XS if x < -0.58 or x > 0.26], 0.0013, 5, 2)

    def middle():  # узкая полка климата с двумя крутилками
        rbox('piano', (0.31, 0.03, 0.05), (0, -0.01, -0.512), 0.01, 3)
        rbox('under', (0.1, 0.003, 0.024), (0, 0.0055, -0.512), 0.003, 2)
        for x in (-0.028, 0.028):
            rbox('mark', (0.016, 0.001, 0.01), (x, 0.0075, -0.512), 0.0004)
        for s in (-1, 1):
            knob(s * 0.128, 0.006, -0.512, 0.0165, 0.0)
            for k in range(2):
                rbox('button', (0.019, 0.006, 0.016), (s * (0.07 + k * 0.024), 0.005, -0.512), 0.003, 2)
                rbox('mark', (0.008, 0.001, 0.0018), (s * (0.07 + k * 0.024), 0.0085, -0.512), 0.0003)
    console((MID, -0.718, 0), middle, 0.06)
    loft('own_wood', [[(x, -0.733 + edge(x) + dy, z) for dy, z in ((0.0, -0.383), (0.009, -0.387), (0.01, -0.405), (0.009, -0.418), (0.0, -0.422))] for x in XS if x < -0.645])
    glovebox('own_low')
    rest('sonata')
    rim()
    # руль без знака: широкая плоская середина, четыре световые точки, подрулевая ручка передач
    pad(0.062, 0.02, sx=1.35, sz=0.82)
    for k in range(4):
        rbox('mark', (0.0045, 0.0012, 0.0045), ((k - 1.5) * 0.0115, 0.0205, 0.004), 0.0015, 2)
    for s in (-1, 1):
        spoke([(s * 0.06, 0, 0.008), (s * 0.174, 0, 0.016)], 0.021, 0.018, 'piano')
        spoke([(s * 0.06, 0, -0.022), (s * 0.168, 0, -0.03)], 0.01, 0.008, 'own_trim')
        for k in (-1, 1):
            rbox('button', (0.02, 0.005, 0.016), (s * 0.12 + k * 0.013, 0.014, 0.011), 0.004, 2)
    lathe('own_trim', [(0.011, 0.0), (0.0125, 0.045), (0.0125, 0.058), (0.0, 0.06)], (-0.1, -0.05, -0.085), 20, rot=(0, -math.pi / 2, 0))
    cars.finish('steering_sonata')


def trista():
    """Большой рамный внедорожник: прямая высокая панель, экран сверху, под ним ряды настоящих кнопок и крутилка бездорожья."""
    paint('own_top', (30, 29, 29)); paint('own_low', (120, 84, 56)); paint('seat', (134, 92, 60)); paint('own_wood', (70, 46, 32))
    edge = body('own_top', 'own_low', 0.012, 0.03)
    cowl(0.034, 0.1, power=0.62)

    def middle():
        loft('own_trim', [[(sx * 0.166 - 0.024, y, z) for sx, y in ((-1.02, -0.06), (-1.0, 0.0), (-0.96, 0.007), (0.96, 0.007), (1.0, 0.0), (1.02, -0.06))] for z in (-0.212, -0.216, -0.4, -0.404)])
        rbox('piano', (0.318, 0.02, 0.172), (-0.024, 0.0005, -0.308), 0.008, 3)
        plane('screen_map', (0.298, 0.133), (-0.024, 0.0116, -0.3), 0)
        for k in range(6):
            rbox('mark', (0.012, 0.001, 0.002), (-0.146 + k * 0.049, 0.0114, -0.38), 0.0003)
        for s in (-1, 1):
            grille(s * 0.094, -0.436, 0.158, 0.044, 0.004, frame='own_trim', bars=4)
        rbox('own_face', (0.37, 0.022, 0.116), (0, -0.002, -0.525), 0.008, 3)
        rbox('under', (0.11, 0.003, 0.03), (0, 0.0095, -0.492), 0.003, 2)
        for x in (-0.03, 0.03):
            rbox('mark', (0.017, 0.001, 0.012), (x, 0.0115, -0.492), 0.0004)
        for s in (-1, 1):
            knob(s * 0.145, 0.008, -0.492, 0.022, 0.0)
            for k in range(2):
                rbox('button', (0.026, 0.01, 0.014), (s * 0.092, 0.009, -0.484 - k * 0.018), 0.003, 2)
                rbox('mark', (0.01, 0.001, 0.0018), (s * 0.092, 0.0146, -0.484 - k * 0.018), 0.0003)
        keys(8, -0.535, 0.041, (0.034, 0.016), y=0.009)
        keys(8, -0.56, 0.041, (0.034, 0.016), y=0.009)
    console((MID, -0.7, 0), middle, 0.05)
    loft('own_wood', [[(x, -0.733 + edge(x) + dy, z) for dy, z in ((0.0, -0.372), (0.012, -0.378), (0.014, -0.402), (0.012, -0.424), (0.0, -0.43))] for x in XS if x < -0.585])
    for z in (-0.37, -0.432):
        tube('own_trim', [(x, -0.722 + edge(x), z) for x in XS if x < -0.585], 0.003, 6, 2)
    grille(0.4, -0.335, 0.11, 0.07, -0.752, -0.16)
    grille(-1.15, -0.315, 0.11, 0.07, -0.75, 0.16)
    for s in (-1, 1):  # толстые поручни по бокам консоли
        tube('own_low', [(MID + s * 0.222, -0.72, -0.44), (MID + s * 0.226, -0.66, -0.5), (MID + s * 0.226, -0.6, -0.6), (MID + s * 0.222, -0.58, -0.7)], 0.019, 10, 5)
    tube('own_top', [(-1.2, -0.7, -0.27), (-1.16, -0.672, -0.262), (-0.8, -0.668, -0.262), (-0.76, -0.7, -0.27)], 0.014, 10, 5)
    glovebox('own_low')
    rest('trista')
    rim()
    pad(0.07, 0.03, sx=1.05)
    for s in (-1, 1):
        spoke([(s * 0.05, 0, 0.006), (s * 0.174, 0, 0.01)], 0.034, 0.026, 'own_trim')
        spoke([(s * 0.06, 0.004, 0.006), (s * 0.16, 0.004, 0.01)], 0.028, 0.021, 'piano')
        for k in (-1, 1):
            for j in (-1, 1):
                rbox('button', (0.02, 0.005, 0.014), (s * 0.114 + k * 0.013, 0.015, 0.008 + j * 0.0095), 0.003, 2)
        spoke([(s * 0.03, 0, -0.05), (s * 0.05, 0, -0.174)], 0.012, 0.01, 'own_trim')
    cars.finish('steering_trista')


if __name__ == '__main__':
    arg = sys.argv[1:]
    out = Path(arg[arg.index('--out') + 1] if '--out' in arg else OUT)
    for name in arg:
        if name in ('retro', 'sorok', 'nemec', 'semdesyat', 'eska', 'sonata', 'trista'):
            globals()[name]()
            cars.save(out / f'cockpit_{name}.glb', [f'cockpit_{name}', f'steering_{name}'])
        elif name == 'mirrors':
            mirrors()
            cars.save(out / 'mirrors.glb', ['mirror_left', 'mirror_right', 'mirror_mid'])
