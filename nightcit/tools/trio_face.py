"""«Семидесятка» и новая «Соната»: нос и корма свои, по фотографиям; кузов — открытая модель седана на той же платформе (откуда — README)."""
import math

import numpy as np
from mathutils import Vector

from build_cars import curve
from face_kit import Skin, bare, both, eyes, side, tree_of
from face_kit import flip as mirror

ARCH = (1.41, 0.372, 0.325)
ANY = 'paint plastic gloss chrome satin under headlight lens cabin red_glass taillight reverse_light indicator_l indicator_r car_glass rim rim_dark'


def span(pts):
    """Линия через весь бампер: слева направо."""
    return [(-u, z) for u, z in pts[::-1] if u > 1e-6] + pts


def cut(nose, tail, low, high, shift=-0.07):
    """Где кончается авторский кузов: y носа и кормы, высота кромок капота и багажника."""
    lamps = ANY.replace('paint ', '')
    return [(ANY, ((-1.2, -3.2, 0), (1.2, nose + shift, low)), 'old'), (ANY, ((-1.2, tail + shift, 0), (1.2, 3.2, high)), 'old'),
            (lamps, ((-1.2, -3.2, 0.55), (1.2, -1.72 + shift, 0.9)), 'old'), (lamps, ((-1.2, 1.8 + shift, 0.7), (1.2, 3.2, 0.96)), 'old')]


def pane(material, around, ring, guess, lift):
    """Цельная гладкая панель вместо рваной авторской: высоту берём по тому, что вокруг. ring — контур сверху (x, y), guess — примерная высота."""
    from build_gelik import sheet
    tree, rows, goal = tree_of(around), [], []
    form = lambda x, y: (1, x * x, y, y * y, x * x * y, x ** 4, y ** 3)
    for y in np.linspace(min(p[1] for p in ring) - 0.03, max(p[1] for p in ring) + 0.03, 40):
        for x in np.linspace(0, max(p[0] for p in ring) + 0.03, 24):
            for k in (1, -1):
                hit = tree.ray_cast(Vector((x * k, y, 2)), Vector((0, 0, -1)))[0]
                if hit and abs(hit.z - guess(y)) < 0.07:
                    rows.append(form(x, y))
                    goal.append(hit.z)
    fit = np.linalg.lstsq(np.array(rows), np.array(goal), rcond=None)[0]
    sheet(material, ring, lambda x, y: Vector((x, y, float(np.dot(form(x, y), fit)) + lift)), lambda c: Vector((0, 0, 1)), step=0.08)


PLAN = [(0, 1.03), (0.2, 1.022), (0.35, 1.0), (0.5, 0.95), (0.6, 0.895), (0.7, 0.82), (0.78, 0.74), (0.85, 0.665), (0.92, 0.595), (1.0, 0.525), (1.1, 0.455)]


def nose(u, z):
    """Бампер сверху — плавная дуга, выше решётки нос отступает к капоту (развёртка: расстояние от оси изгиба)."""
    if u > 1.04 or z > 0.785:
        return None
    return curve(PLAN, u) + curve([(0.1, 0), (0.5, 0), (0.56, -0.006), (0.62, -0.022), (0.7, -0.05), (0.75, -0.08), (0.785, -0.12)], z)


def camry(tree):
    from build_gelik import soft
    face, back = Skin(None, -1, ARCH, None, 1.0, nose), Skin(None, 1, ARCH, None, 1.1)
    bare()
    length = face.metres(0.6)
    scale = lambda pts: [(length(w), z) for w, z in pts]
    box = lambda r, *p: soft(both(scale(p)), r, 3)
    flip = lambda pts, k: mirror(scale(pts), k)
    mouth = box(0.02, (0, 0.545), (0.2, 0.545), (0.3, 0.565), (0.42, 0.565), (0.62, 0.53), (0.74, 0.43), (0.87, 0.285), (0.8, 0.255), (0.62, 0.225), (0, 0.215))
    face.shell([(0, 0.79), (0.5, 0.79), (0.95, 0.79), (1.3, 0.79)], 0.16, [mouth], stop=1.74)
    # верхняя щель галочкой: от фары к середине, там опускается клювом
    slit = box(0.008, (0, 0.735), (0.16, 0.737), (0.3, 0.735), (0.53, 0.742), (0.5, 0.708), (0.3, 0.69), (0.19, 0.682), (0.13, 0.64), (0.075, 0.6), (0, 0.598))
    face.plate('gloss', slit, 0.004)
    face.rim('under', slit, 0.004, 0.004)
    for k in (1, -1):
        face.line('satin', flip([(0.52, 0.722), (0.3, 0.709), (0.19, 0.703), (0.12, 0.655), (0.07, 0.62)], k), 0.007, 0.016)
    # нижняя решётка на всю ширину: тонкие планки, к краям они расходятся в широкие серые перья
    face.plate('under', mouth, -0.012)
    face.rim('gloss', mouth, 0.008, 0.005)
    wide = lambda z: curve([(0.225, 0.62), (0.255, 0.79), (0.285, 0.86), (0.43, 0.73), (0.53, 0.61), (0.56, 0.45)], z) - 0.008
    for i in range(7):
        z = 0.244 + i * 0.045
        w = wide(z)
        inner = w - 0.3 + 0.03 * i
        face.line('satin', [(length(-inner), z), (0, z), (length(inner), z)], 0.011, 0.008)
        for k in (1, -1):
            if i:
                face.plate('satin', flip([(inner - 0.02, z - 0.006), (inner + 0.05, z - 0.012), (w, z - 0.013), (w - 0.014, z + 0.013), (inner + 0.05, z + 0.011), (inner - 0.02, z + 0.006)], k), 0.007, step=0.04)
    face.line('satin', [(length(-0.6), 0.226), (0, 0.218), (length(0.6), 0.226)], 0.016, 0.01)
    for k in (1, -1):
        # серый клык от решётки вниз через белую губу
        face.plate('satin', soft(flip([(0.66, 0.232), (0.87, 0.285), (0.9, 0.262), (0.76, 0.2), (0.72, 0.165), (0.66, 0.165), (0.7, 0.205)], k), 0.008, 2), 0.006)
        fog = soft(flip([(0.6, 0.302), (0.76, 0.312), (0.78, 0.283), (0.6, 0.268)], k), 0.008, 2)
        face.plate('plastic', fog, 0.012)
        eyes(face, [(length(0.735), 0.293)], k, 0.017)
        # фара: острый угол внизу у решётки, хвост уходит на крыло
        lamp = soft(flip([(0.415, 0.592), (0.62, 0.624), (0.86, 0.662), (1.08, 0.735), (1.235, 0.842), (1.215, 0.862), (0.95, 0.808), (0.7, 0.77), (0.545, 0.742)], k), 0.01, 3)
        face.plate('gloss', lamp, 0.003)
        face.plate('chrome', soft(flip([(0.445, 0.606), (0.62, 0.637), (0.85, 0.674), (1.06, 0.744), (1.195, 0.838), (0.95, 0.793), (0.7, 0.756), (0.56, 0.73)], k), 0.008, 3), 0.006, step=0.03)
        for i in range(4):  # дневной свет: четыре ступени-скобы
            a = 0.487 + i * 0.022
            z = 0.63 + i * 0.027
            face.line('headlight', flip([(a, z), (a + 0.13, z + 0.016), (a + 0.19 - i * 0.008, z + 0.034), (a + 0.2 - i * 0.012, z + 0.046)], k), 0.0115, 0.01)
        eyes(face, [(length(0.79), 0.715)], k, 0.037)
        face.plate('gloss', soft(flip([(0.72, 0.665), (0.85, 0.683), (0.87, 0.76), (0.735, 0.744)], k), 0.02, 3), 0.0075)
        face.line(side(k), flip([(0.92, 0.72), (1.02, 0.755), (1.14, 0.822)], k), 0.02, 0.01)
        # щель капота от фары к решётке
        face.line('under', flip([(0, 0.78), (0.3, 0.775), (0.53, 0.752)], k), 0.005, 0.0012)

    front, face, length = face, back, back.metres(0.85)
    face.shell([(0, 0.925), (0.6, 0.925), (0.9, 0.925), (1.25, 0.925)], 0.2, stop=1.855)
    for k in (1, -1):
        # фонарь: широкий клин с борта на крышку, внутри красная скоба
        case = soft(flip([(0.4, 0.862), (0.62, 0.9), (0.9, 0.918), (1.2, 0.9), (1.19, 0.83), (1.05, 0.775), (0.8, 0.752), (0.66, 0.765), (0.5, 0.815)], k), 0.014, 3)
        face.plate('red_glass', case, 0.006)
        face.rim('gloss', case, 0.005, 0.007)
        for up in (0, 0.015):
            face.line('taillight', flip([(0.66 + up, 0.89 - up), (0.9, 0.904 - up), (1.16 - up, 0.887 - up), (1.155 - up, 0.838), (1.04 - up * 0.5, 0.793 + up), (0.82, 0.771 + up), (0.68 + up, 0.784 + up)], k), 0.011, 0.011)
        face.line('taillight', flip([(0.45, 0.85), (0.62, 0.875)], k), 0.02, 0.011)
        face.line(side(k), flip([(0.74, 0.85), (1.05, 0.852)], k), 0.02, 0.011)
        face.line('reverse_light', flip([(0.5, 0.832), (0.63, 0.836)], k), 0.02, 0.011)
        face.line('under', flip([(0.645, 0.95), (0.648, 0.9)], k), 0.006, 0.0015)
        face.line('under', flip([(0.655, 0.765), (0.62, 0.66), (0.56, 0.645), (0, 0.645)], k), 0.006, 0.0015)
        face.line('taillight', flip([(0.78, 0.365), (0.98, 0.395)], k), 0.022, 0.008)
        pipe = soft(flip([(0.53, 0.262), (0.72, 0.268), (0.74, 0.215), (0.54, 0.207)], k), 0.02, 3)
        face.plate('under', pipe, 0.02)
        face.rim('chrome', pipe, 0.01, 0.028)
    face.plate('chrome', soft(both(scale([(0, 0.886), (0.4, 0.883), (0.46, 0.872), (0.4, 0.86), (0, 0.861)])), 0.004, 2), 0.01)
    face.plate('plastic', soft(both(scale([(0, 0.34), (0.45, 0.34), (0.6, 0.305), (0.95, 0.315), (0.99, 0.2), (0, 0.2)])), 0.02, 3), 0.006)
    for u in (-0.27, -0.09, 0.09, 0.27):
        face.line('gloss', [(u, 0.315), (u, 0.225)], 0.016, 0.014)
    return front.plate_at(0.44, 0.012), back.plate_at(0.765, 0.004)

def sonata_nose(u, z):
    if u > 1.06 or z > 0.785:
        return None
    return curve([(0, 1.045), (0.25, 1.03), (0.4, 1.0), (0.5, 0.965), (0.6, 0.905), (0.7, 0.825), (0.78, 0.755), (0.85, 0.69), (0.92, 0.625), (1.0, 0.555), (1.1, 0.49)], u) + curve([(0.1, -0.02), (0.3, 0), (0.55, -0.01), (0.66, -0.04), (0.74, -0.09), (0.785, -0.15)], z) * curve([(0, 1), (0.6, 0.8), (1.06, 0.35)], u)


def sonata_tail(u, z):
    if u > 1.0 or z > 0.945:
        return None
    return curve([(0, 1.115), (0.3, 1.105), (0.5, 1.07), (0.6, 1.03), (0.7, 0.95), (0.78, 0.83), (0.85, 0.715), (0.92, 0.615), (1.0, 0.54)], u) + 0.055 / (1 + math.exp((z - 0.565) / 0.014)) * max(0, 1 - max(0, u - 0.5) / 0.4)


def sonata(tree):
    from build_gelik import soft
    face, back = Skin(None, -1, ARCH, None, 1.0, sonata_nose), Skin(None, 1, ARCH, None, 1.1, sonata_tail)
    bare()
    pane('gloss', ('paint',), soft(both([(0, -0.3), (0.5, -0.27), (0.585, -0.22), (0.6, 0.1), (0.56, 0.62), (0.5, 0.67), (0, 0.69)]), 0.05, 4), lambda y: 1.41, 0.005)
    pane('car_glass', ('gloss',), soft(both([(0, 1.3), (0.44, 1.285), (0.53, 1.37), (0.57, 1.9), (0.45, 1.98), (0, 2.0)]), 0.04, 4), lambda y: 1.335 - (y - 1.15) * 0.345, 0.004)
    length = face.metres(0.6)
    scale = lambda pts: [(length(w), z) for w, z in pts]
    box = lambda r, *p: soft(both(scale(p)), r, 3)
    flip = lambda pts, k: mirror(scale(pts), k)
    mouth = box(0.02, (0, 0.585), (0.62, 0.592), (0.9, 0.612), (0.985, 0.6), (0.97, 0.5), (0.86, 0.38), (0.66, 0.3), (0.55, 0.265), (0, 0.26))
    face.shell([(0, 0.79), (0.5, 0.79), (0.95, 0.79), (1.3, 0.79)], 0.16, [mouth], stop=1.74)
    # световая нить во всю ширину под кромкой капота
    face.plate('gloss', box(0.005, (0, 0.768), (0.7, 0.768), (1.0, 0.778), (1.28, 0.792), (1.29, 0.778), (1.0, 0.752), (0.7, 0.742), (0, 0.742)), 0.003)
    face.line('headlight', span(scale([(0, 0.756), (0.7, 0.756), (1.0, 0.765), (1.25, 0.783)])), 0.0125, 0.008)
    # нижняя решётка: чёрная, частые штрихи, редеющие к краям
    face.plate('gloss', mouth, -0.006)
    face.rim('gloss', mouth, 0.008, 0.005)
    low = lambda w: curve([(0, 0.262), (0.55, 0.268), (0.66, 0.302), (0.86, 0.382), (0.97, 0.5)], w)
    for row in range(8):
        z = 0.29 + row * 0.037
        for i in range(-9, 10):
            w = (i + 0.5 * (row % 2)) * 0.072
            if abs(w) > 0.655 or low(abs(w) + 0.035) > z - 0.012:
                continue
            half = 0.029 - 0.013 * abs(w) / 0.66
            face.line('satin', [(length(w - half), z), (length(w + half), z)], 0.0125, 0.003)
    for k in (1, -1):
        # фара спрятана в углу решётки: чёрный ромб, две линзы друг над другом, снизу блестящая кромка
        lamp = soft(flip([(0.69, 0.582), (0.96, 0.592), (0.945, 0.5), (0.86, 0.41), (0.745, 0.425)], k), 0.014, 3)
        face.plate('plastic', lamp, 0.006)
        for w, z in ((0.8, 0.545), (0.82, 0.478)):
            cell = soft(flip([(w - 0.055, z + 0.024), (w + 0.07, z + 0.027), (w + 0.06, z - 0.022), (w - 0.045, z - 0.024)], k), 0.008, 2)
            face.plate('chrome', cell, 0.011)
            eyes(face, [(length(w), z)], k, 0.019)
        face.line(side(k), flip([(0.915, 0.575), (0.91, 0.5)], k), 0.014, 0.012)
        face.line('satin', flip([(1.005, 0.6), (0.985, 0.495), (0.87, 0.368), (0.67, 0.288), (0.55, 0.252)], k), 0.013, 0.012)
        face.plate('satin', soft(flip([(0.74, 0.262), (1.02, 0.345), (1.03, 0.318), (0.78, 0.226)], k), 0.008, 2), 0.006)
    face.plate('plastic', box(0.01, (0, 0.212), (0.6, 0.218), (0.95, 0.25), (0.95, 0.19), (0, 0.17)), 0.008)

    front, face, length = face, back, back.metres(0.85)
    face.shell([(0, 0.948), (0.6, 0.948), (0.9, 0.948), (1.25, 0.948)], 0.2, stop=1.87)
    # фонари буквой «Н»: тонкая перемычка во всю ширину, по краям скобы вниз и вбок
    face.plate('gloss', box(0.008, (0, 0.898), (0.62, 0.9), (0.62, 0.846), (0, 0.85)), 0.005)
    face.line('taillight', [(length(-0.64), 0.874), (0, 0.874), (length(0.64), 0.874)], 0.015, 0.011)
    for k in (1, -1):
        case = soft(flip([(0.5, 0.905), (0.9, 0.915), (1.19, 0.9), (1.2, 0.845), (1.07, 0.79), (0.9, 0.735), (0.6, 0.728), (0.575, 0.77), (0.62, 0.84)], k), 0.014, 3)
        face.plate('red_glass', case, 0.007)
        face.rim('gloss', case, 0.005, 0.008)
        face.line('taillight', flip([(0.64, 0.874), (0.9, 0.882), (1.17, 0.874)], k), 0.02, 0.012)
        face.line('taillight', flip([(0.72, 0.874), (0.7, 0.8), (0.64, 0.755), (0.88, 0.76), (1.03, 0.808), (1.15, 0.852)], k), 0.016, 0.012)
        face.line(side(k), flip([(0.78, 0.826), (1.02, 0.84)], k), 0.02, 0.012)
        face.line('reverse_light', flip([(0.77, 0.79), (0.9, 0.796)], k), 0.018, 0.012)
        face.line('under', flip([(0.66, 0.728), (0.64, 0.63), (0.58, 0.598), (0, 0.595)], k), 0.006, 0.0015)
        face.line('taillight', flip([(0.72, 0.43), (1.0, 0.46)], k), 0.018, 0.008)
        pipe = soft(flip([(0.56, 0.278), (0.78, 0.286), (0.76, 0.232), (0.58, 0.226)], k), 0.012, 3)
        face.plate('under', pipe, 0.02)
        face.rim('chrome', pipe, 0.008, 0.026)
    face.plate('plastic', box(0.02, (0, 0.39), (0.6, 0.39), (0.72, 0.36), (1.02, 0.41), (1.04, 0.2), (0, 0.2)), 0.006)
    face.line('satin', span(scale([(0, 0.325), (0.5, 0.325), (0.6, 0.3), (0.86, 0.305), (1.0, 0.36)])), 0.014, 0.013)
    for u in (-0.3, -0.1, 0.1, 0.3):
        face.line('gloss', [(u, 0.305), (u, 0.225)], 0.018, 0.014)
    return front.plate_at(0.42, 0.012), back.plate_at(0.67, 0.006)
