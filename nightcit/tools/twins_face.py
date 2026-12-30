"""«Семидесятка» и «ES 300»: свои морды и кормы по фотографиям, кузов — открытая модель седана тех же размеров (откуда — README)."""
import math

from build_cars import curve
from face_kit import Skin, bare, both, flip
from kit3d import lathe

ARCH = (1.40, 0.372, 0.325)


def side(k):
    return 'indicator_l' if k > 0 else 'indicator_r'


def tail(u, z):
    """Корма: крышка багажника чуть утоплена, бампер полкой выступает под ней."""
    step = 1 / (1 + math.exp(-(0.60 - z) / 0.018))
    return 0.03 * step * max(0, 1 - max(0, u - 0.55) / 0.35) - 0.012 * math.exp(-((z - 0.69) / 0.05) ** 2) * (u < 0.5)


def seams(face, k):
    """Зазоры крышки багажника."""
    face.line('under', flip([(0, 0.628), (0.5, 0.628), (0.56, 0.65), (0.6, 0.76)], k), 0.006, 0.001)


def eyes(face, spots, k, size=0.017):
    """Линзы ближнего и дальнего."""
    for u, z in spots:
        p = face.at(k * u, z)
        turn = (math.pi / 2, 0, k * (0.35 + max(0, u - 0.6)))
        lathe('satin', [(size, 0.012), (size, 0.0), (size - 0.003, -0.002)], p, 16, rot=turn)
        lathe('headlight', [(size - 0.003, 0.01), (size * 0.55, 0.015), (0, 0.017)], p, 16, rot=turn)


def semi(tree):
    from build_gelik import soft
    face, back = Skin(None, -1, ARCH), Skin(None, 1, ARCH, tail)
    bare()
    mouth = soft(both([(0, 0.565), (0.45, 0.56), (0.6, 0.485), (0.86, 0.3), (0.85, 0.24), (0.6, 0.205), (0, 0.195)]), 0.02, 3)
    slit = soft(both([(0, 0.762), (0.28, 0.765), (0.54, 0.775), (0.52, 0.735), (0.3, 0.705), (0.15, 0.655), (0, 0.638)]), 0.01, 3)
    face.shell([(0, 0.93), (0.5, 0.92), (0.95, 0.9), (1.25, 0.88)], 0.15, [mouth])
    # тонкая верхняя решётка с «клювом» и знаком посередине (знак гладкий, без марки)
    face.plate('gloss', slit, 0.005)
    for k in (1, -1):
        face.plate('chrome', flip([(0.09, 0.716), (0.2, 0.724), (0.3, 0.734), (0.4, 0.744), (0.525, 0.755), (0.4, 0.752), (0.3, 0.743), (0.2, 0.734), (0.09, 0.728)], k), 0.013, step=0.03)
    oval = lambda w, h, z: soft([(math.cos(a / 14 * math.pi) * w, z + math.sin(a / 14 * math.pi) * h) for a in range(28)], 0.001, 1)
    face.plate('gloss', oval(0.055, 0.037, 0.7), 0.018)
    face.rim('chrome', oval(0.055, 0.037, 0.7), 0.01, 0.022)
    # большая нижняя решётка: частые полосы по всей ширине
    face.plate('gloss', mouth, 0.0)
    face.rim('satin', mouth, 0.012, 0.008)
    wide = lambda z: curve([(0.2, 0.62), (0.24, 0.84), (0.3, 0.85), (0.485, 0.595), (0.56, 0.44)], z) - 0.012
    for i in range(7):
        z = 0.236 + i * 0.047
        w = wide(z)
        face.line('satin', [(-w, z + 0.012 * (w / 0.86) ** 2), (-0.3, z), (0.3, z), (w, z + 0.012 * (w / 0.86) ** 2)], 0.014, 0.012)
    face.plate('satin', soft(both([(0, 0.196), (0.6, 0.206), (0.86, 0.24), (0.88, 0.222), (0.62, 0.184), (0, 0.176)]), 0.006, 2), 0.012)
    for k in (1, -1):
        lamp = soft(flip([(0.45, 0.664), (0.72, 0.676), (0.95, 0.722), (1.19, 0.862), (1.0, 0.836), (0.76, 0.796), (0.54, 0.752)], k), 0.01, 3)
        face.plate('gloss', lamp, 0.005)
        face.plate('satin', soft(flip([(0.5, 0.682), (0.72, 0.692), (0.94, 0.736), (1.1, 0.83), (0.98, 0.82), (0.76, 0.782), (0.56, 0.738)], k), 0.01, 3), 0.0095, step=0.03)
        for i in range(3):  # три огонька-ступени, как у настоящей
            face.line('headlight', flip([(0.525 + i * 0.012, 0.69 + i * 0.019), (0.66 + i * 0.008, 0.695 + i * 0.021), (0.72 - i * 0.01, 0.715 + i * 0.021)], k), 0.01, 0.014)
        eyes(face, [(0.79, 0.734), (0.87, 0.756)], k, 0.026)
        face.line(side(k), flip([(0.95, 0.768), (1.03, 0.803), (1.09, 0.835)], k), 0.022, 0.011)
        fog = soft(flip([(0.67, 0.285), (0.83, 0.3), (0.83, 0.255), (0.67, 0.245)], k), 0.01, 3)
        face.plate('plastic', fog, 0.013)
        eyes(face, [(0.74, 0.272)], k, 0.02)

    front, face = face, back
    face.shell([(0, 0.955), (0.6, 0.955), (0.9, 0.95), (1.25, 0.93)], 0.17)
    face.plate('chrome', soft(both([(0, 0.915), (0.5, 0.908), (0.5, 0.878), (0, 0.885)]), 0.006, 2), 0.012)
    for k in (1, -1):
        case = soft(flip([(0.46, 0.925), (0.8, 0.94), (1.13, 0.915), (1.16, 0.83), (1.05, 0.762), (0.78, 0.742), (0.56, 0.8)], k), 0.018, 3)
        seams(face, k)
        face.plate('red_glass', case, 0.007)
        face.rim('gloss', case, 0.005, 0.008)
        # красная скоба: сверху вниз по внешнему краю и внутрь
        for up in (0, 0.017):
            face.line('taillight', flip([(0.52 + up, 0.908 - up), (0.8, 0.92 - up), (1.1 - up, 0.898 - up), (1.12 - up, 0.835), (1.03 - up * 0.6, 0.782 + up), (0.79, 0.764 + up), (0.62 + up, 0.803 + up)], k), 0.012, 0.012)
        face.line(side(k), flip([(0.7, 0.868), (0.95, 0.872)], k), 0.026, 0.012)
        face.line('reverse_light', flip([(0.68, 0.83), (0.93, 0.832)], k), 0.026, 0.012)
        face.plate('gloss', soft(flip([(0.68, 0.42), (0.86, 0.45), (0.86, 0.37), (0.7, 0.31)], k), 0.012, 3), 0.006)
        face.line('taillight', flip([(0.71, 0.385), (0.84, 0.41)], k), 0.03, 0.01)
        pipe = soft(flip([(0.52, 0.262), (0.7, 0.268), (0.7, 0.21), (0.52, 0.205)], k), 0.02, 3)
        face.plate('under', pipe, 0.012)
        face.rim('chrome', pipe, 0.01, 0.02)
    face.plate('plastic', soft(both([(0, 0.3), (0.5, 0.3), (0.86, 0.29), (0.9, 0.17), (0, 0.16)]), 0.02, 3), 0.006)
    return front.plate_at(0.42, 0.014), back.plate_at(0.77, 0.003)


def eska(tree):
    from build_gelik import soft
    face, back = Skin(None, -1, ARCH), Skin(None, 1, ARCH, tail)
    bare()
    # решётка песочными часами с вертикальными рёбрами
    half = lambda z: curve([(0.185, 0.5), (0.23, 0.57), (0.4, 0.46), (0.55, 0.365), (0.64, 0.345), (0.77, 0.415), (0.8, 0.4)], z)
    levels = [0.8, 0.77, 0.72, 0.68, 0.64, 0.6, 0.55, 0.5, 0.45, 0.4, 0.34, 0.28, 0.23, 0.195]
    mouth = soft(both([(0, 0.808), *[(half(z), z) for z in levels], (0, 0.185)]), 0.01, 2)
    face.shell([(0, 0.93), (0.5, 0.92), (0.95, 0.9), (1.25, 0.88)], 0.15, [mouth])
    face.plate('gloss', mouth, -0.004)
    face.rim('chrome', mouth, 0.02, 0.012)
    zs = [0.2 + i * 0.6 / 60 for i in range(61)]
    for i in range(-14, 15):
        u = (i + 0.5) * 0.038
        run = [z for z in zs if abs(u) * (0.86 + 0.14 * half(z) / 0.4) < half(z) - 0.008]
        cuts = [j for j in range(1, len(run)) if run[j] - run[j - 1] > 0.02]
        for part in [run[a:b] for a, b in zip([0, *cuts], [*cuts, len(run)])]:
            if len(part) > 3:
                face.line('satin', [(u * (0.86 + 0.14 * half(z) / 0.4), z) for z in part[::4] + part[-1:]], 0.012, 0.01)
    face.plate('gloss', soft([(math.cos(a / 10 * math.pi) * 0.066, 0.67 + math.sin(a / 10 * math.pi) * 0.048) for a in range(20)], 0.001, 1), 0.02)
    for k in (1, -1):
        lamp = soft(flip([(0.455, 0.672), (0.72, 0.668), (0.98, 0.698), (1.24, 0.822), (1.02, 0.8), (0.78, 0.782), (0.5, 0.748)], k), 0.01, 3)
        face.plate('gloss', lamp, 0.005)
        face.rim('satin', lamp, 0.004, 0.006)
        face.line('headlight', flip([(0.5, 0.686), (0.72, 0.682), (0.96, 0.71), (1.18, 0.803)], k), 0.013, 0.011)
        face.line('headlight', flip([(0.5, 0.686), (0.535, 0.735)], k), 0.012, 0.011)
        eyes(face, [(0.61, 0.722), (0.71, 0.728), (0.81, 0.738)], k, 0.021)
        face.line(side(k), flip([(0.9, 0.76), (1.02, 0.778), (1.13, 0.803)], k), 0.02, 0.011)
        # узкая прорезь у колеса с блестящей кромкой
        vent = soft(flip([(0.7, 0.5), (0.75, 0.515), (0.93, 0.38), (0.95, 0.27), (0.86, 0.262), (0.81, 0.36)], k), 0.012, 3)
        face.plate('gloss', vent, 0.004)
        face.line('chrome', flip([(0.695, 0.505), (0.805, 0.362), (0.855, 0.256), (0.95, 0.262)], k), 0.012, 0.012)
        face.line('chrome', flip([(0.56, 0.19), (0.8, 0.198), (0.93, 0.21)], k), 0.012, 0.01)

    front, face = face, back
    face.shell([(0, 0.955), (0.6, 0.955), (0.9, 0.95), (1.25, 0.93)], 0.17)
    face.plate('chrome', soft(both([(0, 0.905), (0.45, 0.898), (0.45, 0.872), (0, 0.878)]), 0.006, 2), 0.012)
    for k in (1, -1):
        case = soft(flip([(0.42, 0.915), (0.8, 0.93), (1.2, 0.9), (1.17, 0.78), (1.06, 0.742), (0.98, 0.82), (0.8, 0.848), (0.45, 0.862)], k), 0.014, 3)
        seams(face, k)
        face.plate('red_glass', case, 0.007)
        face.rim('gloss', case, 0.004, 0.008)
        face.line('taillight', flip([(0.46, 0.9), (0.8, 0.912), (1.15, 0.886), (1.14, 0.8), (1.075, 0.768)], k), 0.02, 0.012)
        face.line('taillight', flip([(0.86, 0.862), (1.02, 0.84), (1.07, 0.795)], k), 0.012, 0.012)
        face.line(side(k), flip([(0.82, 0.888), (1.08, 0.874)], k), 0.016, 0.012)
        face.line('reverse_light', flip([(0.5, 0.88), (0.76, 0.884)], k), 0.016, 0.012)
        face.line('taillight', flip([(0.66, 0.35), (0.92, 0.38)], k), 0.02, 0.01)
        pipe = soft(flip([(0.5, 0.262), (0.74, 0.272), (0.7, 0.212), (0.52, 0.205)], k), 0.014, 3)
        face.plate('under', pipe, 0.012)
        face.rim('chrome', pipe, 0.01, 0.02)
    face.plate('plastic', soft(both([(0, 0.3), (0.5, 0.3), (0.82, 0.31), (0.86, 0.17), (0, 0.16)]), 0.02, 3), 0.006)
    return front.plate_at(0.47, 0.012), back.plate_at(0.77, 0.003)
