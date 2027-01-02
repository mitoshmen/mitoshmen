"""«Трёхсотка»: кузов — открытая модель двухсотого (та же рама и колёсная база), нос и корма свои, по фотографиям трёхсотого."""
import math

from build_cars import curve
from face_kit import Skin, bare, both, eyes, side
from face_kit import flip as mirror
from kruzak_face import belt_line

ARCH = (1.408, 0.47, 0.39)
NOSE, TAIL = 1.93, 1.96  # отсюда кузов свой
SHIFT = 0.12  # настолько открытую модель двигают вперёд, чтобы середина между осями встала в ноль
ANY = 'paint plastic gloss chrome satin under headlight lens cabin red_glass taillight reverse_light indicator_l indicator_r leather_tan rim'
CUT = [('paint', ((-1.2, -3, 0), (1.2, 3, 0.4)), 'under'), (ANY, ((-1.2, -3.2, 0), (1.2, -NOSE - SHIFT, 1.13)), 'old'), (ANY, ((-1.2, TAIL - SHIFT, 0), (1.2, 3.2, 1.275)), 'old'),
       (ANY, ((-1.2, -3.2, 0), (1.2, -1.845 - SHIFT, 0.98)), 'old'), (ANY, ((-1.2, 1.865 - SHIFT, 0), (1.2, 3.2, 1.03)), 'old'),  # рваные края арок
       ('headlight lens gloss chrome satin indicator_l indicator_r', ((-1.2, -NOSE - SHIFT, 0.9), (1.2, -1.5, 1.14)), 'paint'), ('taillight red_glass reverse_light lens indicator_l indicator_r', ((-1.2, 1.5, 0.5), (1.2, TAIL - SHIFT, 1.28)), 'paint')]


def nose(u, z):
    """Нос почти отвесный, бампер — полкой под решёткой (развёртка: расстояние от оси изгиба)."""
    if u > (1.1 if z < 0.97 else 0.97) or z > 1.09:
        return None
    return curve([(0, 0.945), (0.35, 0.925), (0.5, 0.885), (0.61, 0.835), (0.7, 0.785), (0.78, 0.735), (0.87, 0.675), (0.97, 0.61), (1.1, 0.525)], u) + 0.045 / (1 + math.exp((z - 0.6) / 0.015)) * max(0, 1 - max(0, u - 0.5) / 0.4)


def rear(u, z):
    """Дверь багажника ровная, ниже неё бампер выступает ступенькой."""
    if u > (1.1 if z < 1.02 else 0.84) or z > 1.24:
        return None
    return curve([(0, 1.15), (0.5, 1.135), (0.61, 1.1), (0.7, 1.05), (0.78, 0.96), (0.84, 0.87), (0.9, 0.775), (0.96, 0.7), (1.04, 0.6), (1.1, 0.545)], u) - 0.035 * max(0, (1.0 - z) / 0.35) * (u < 0.8) + 0.075 / (1 + math.exp((z - 0.665) / 0.01)) * max(0, 1 - max(0, u - 0.66) / 0.2)


def restyle(tree):
    from build_gelik import soft
    face, back = Skin(None, -1, ARCH, None, 1.16, nose), Skin(None, 1, ARCH, None, 1.3, rear)
    bare()
    length = face.metres(0.9)
    scale = lambda pts: [(length(w), z) for w, z in pts]
    box = lambda *p: soft(both(scale(list(p))), 0.02, 3)
    flip = lambda pts, k: mirror(scale(pts), k)
    face.shell([(0, 1.13), (0.5, 1.13), (0.8, 1.13), (1.0, 1.13)], 0.36, stop=1.76)
    # решётка: толстая рамка-короб от капота до бампера, внутри три пары широких планок и частая сетка за ними
    grill = box((0, 1.108), (0.5, 1.104), (0.572, 1.072), (0.588, 0.985), (0.55, 0.8), (0.495, 0.685), (0.44, 0.662), (0, 0.658))
    face.plate('under', grill, 0.004)
    face.rim('satin', grill, 0.04, 0.05)
    face.rim('chrome', grill, 0.012, 0.056)
    wide = lambda z: curve([(0.66, 0.43), (0.685, 0.485), (0.8, 0.54), (0.985, 0.578), (1.072, 0.56), (1.1, 0.5)], z) - 0.004
    for i in range(13):
        z = 0.69 + i * 0.0315
        face.line('gloss', [(length(-wide(z)), z), (0, z), (length(wide(z)), z)], 0.008, 0.012)
    for z in (0.775, 0.885, 0.995):
        w = wide(z)
        face.line('satin', [(length(-w), z), (0, z), (length(w), z)], 0.05, 0.04)
        face.line('chrome', [(length(-w), z + 0.027), (0, z + 0.027), (length(w), z + 0.027)], 0.007, 0.043)
        face.line('chrome', [(length(-w), z - 0.027), (0, z - 0.027), (length(w), z - 0.027)], 0.007, 0.043)
    for k in (1, -1):
        # фара прямоугольная, вровень с верхом решётки: три линзы в ряд, под ними сплошная полоса дневного света
        lamp = soft(flip([(0.632, 1.1), (0.85, 1.096), (1.13, 1.078), (1.15, 0.99), (1.06, 0.962), (0.66, 0.955), (0.637, 1.0)], k), 0.014, 3)
        face.plate('gloss', lamp, 0.01)
        face.rim('gloss', lamp, 0.008, 0.008)
        for a in (0.672, 0.772, 0.872):
            cell = soft(flip([(a, 1.068), (a + 0.08, 1.066), (a + 0.08, 1.014), (a, 1.014)], k), 0.008, 2)
            face.plate('headlight', cell, 0.018)
            face.rim('chrome', cell, 0.005, 0.017)
        face.line('headlight', flip([(0.662, 1.075), (0.66, 0.984), (0.85, 0.983), (1.06, 0.988), (1.125, 1.005)], k), 0.018, 0.019)
        face.line(side(k), flip([(0.98, 1.05), (1.06, 1.045), (1.12, 1.036)], k), 0.034, 0.018)
        # противотуманка в чёрном углу бампера, по верхнему краю — блестящая клюшка
        fog = soft(flip([(0.665, 0.69), (0.8, 0.715), (1.0, 0.735), (1.06, 0.66), (1.02, 0.505), (0.78, 0.47), (0.68, 0.53)], k), 0.02, 3)
        face.plate('plastic', fog, 0.006)
        face.line('satin', flip([(0.675, 0.7), (0.8, 0.724), (1.0, 0.744), (1.075, 0.66), (1.045, 0.53)], k), 0.02, 0.014)
        for i in range(4):
            z = 0.545 + i * 0.038
            face.line('gloss', flip([(0.72, z), (0.99, z + 0.014)], k), 0.01, 0.011)
        eyes(face, [(length(0.89), 0.6)], k, 0.042)
        face.line('under', flip([(0.612, 1.105), (0.628, 0.99), (0.64, 0.85), (0.66, 0.72)], k), 0.006, 0.0012)
    face.plate('plastic', box((0, 0.612), (0.52, 0.612), (0.61, 0.6), (0.64, 0.5), (0.58, 0.455), (0, 0.45)), 0.006)
    for z in (0.49, 0.53, 0.57):
        face.line('gloss', [(-0.56, z), (0.56, z)], 0.012, 0.012)
    face.plate('satin', box((0, 0.438), (0.64, 0.438), (0.74, 0.41), (0.66, 0.368), (0, 0.362)), 0.012)

    front, face, length = face, back, back.metres(1.05)
    face.shell([(0, 1.275), (0.5, 1.275), (0.8, 1.275), (1.05, 1.275)], 0.38, stop=1.79)
    # щель двери багажника
    face.line('under', both([(0, 0.685), (0.72, 0.685), (0.76, 0.72), (0.775, 0.97)]), 0.008, 0.0015)
    for k in (1, -1):
        face.line('under', flip([(0.79, 1.19), (0.795, 1.27)], k), 0.008, 0.0015)
        # фонарь: широкий, уходит на борт; красная скоба, внутри поворотник и задний ход
        case = soft(flip([(0.5, 1.185), (0.8, 1.205), (1.2, 1.185), (1.22, 1.0), (1.05, 0.965), (0.8, 0.965), (0.56, 1.0)], k), 0.02, 3)
        face.plate('red_glass', case, 0.02)
        face.rim('gloss', case, 0.008, 0.022)
        for up in (0, 0.016):
            face.line('taillight', flip([(0.56 + up, 1.165 - up), (0.8, 1.182 - up), (1.17 - up, 1.165 - up), (1.185 - up, 1.02 + up * 0.6), (1.04, 0.988 + up), (0.82, 0.988 + up), (0.64 + up, 1.012 + up)], k), 0.015, 0.026)
        face.plate('gloss', soft(flip([(0.64, 1.128), (1.1, 1.13), (1.1, 1.045), (0.72, 1.045)], k), 0.01, 2), 0.0245)
        face.line(side(k), flip([(0.69, 1.108), (1.07, 1.11)], k), 0.024, 0.03)
        face.line('reverse_light', flip([(0.73, 1.068), (1.07, 1.07)], k), 0.02, 0.03)
        face.line('taillight', flip([(0.86, 0.545), (1.06, 0.55)], k), 0.032, 0.008)
    # накладка между фонарями и ниша номера под ней
    face.plate('chrome', box((0, 1.168), (0.47, 1.166), (0.5, 1.14), (0.49, 1.118), (0, 1.12)), 0.022)
    niche = box((0, 1.1), (0.42, 1.1), (0.5, 1.04), (0.42, 0.865), (0, 0.865))
    face.plate('plastic', niche, 0.003)
    face.rim('paint', niche, 0.016, 0.01)
    # бампер: чёрная ступенька сверху, снизу чёрная вставка с серебристой защитой
    face.plate('plastic', box((0, 0.668), (0.62, 0.668), (0.66, 0.64), (0, 0.64)), 0.004)
    face.plate('plastic', box((0, 0.5), (0.72, 0.5), (1.02, 0.47), (1.02, 0.385), (0, 0.38)), 0.005)
    face.plate('satin', box((0, 0.475), (0.42, 0.475), (0.5, 0.395), (0, 0.39)), 0.014)
    belt_line(tree)
    return front.plate_at(0.53, 0.016), back.plate_at(0.96, 0.006)
