"""Известные жилые комплексы Алматы, Астаны и Шымкента: все дома комплекса одним файлом (как запускать — в build_landmarks.py).
Контуры и этажность настоящие (tools/homes*.json из build_almaty.py), фасады приблизительные."""
import json
import math
import random

import bpy  # noqa: F401  (подключает mathutils)

from kit3d import lathe, mat, tube
from landmark_kit import HERE, OUT, WANT, Side, block, bounds, cap, finish, grow, quad, slab

mat('lm_cream', (200, 192, 177), 0.8)
mat('lm_rose', (166, 140, 126), 0.8)
mat('lm_peach', (190, 150, 130), 0.8)
mat('lm_c_b4a690', (188, 178, 160), 0.8)
mat('lm_lamp', (255, 214, 140), 0.5, glow=0.8)
HOMES = {k: v for f in sorted(HERE.glob('homes*.json')) for k, v in json.loads(f.read_text()).items()}


def local(ring):
    pts = [(x, -z) for x, z in ring]
    area = sum(a[0] * b[1] - b[0] * a[1] for a, b in zip(pts, pts[1:] + pts[:1]))
    return pts if area > 0 else pts[::-1]


def walls(ring, least=0.0):
    return [s for s in (Side(a, b) for a, b in zip(ring, ring[1:] + ring[:1]) if math.dist(a, b) > 0.05) if s.long >= least]


PANES = []  # остеклённые лоджии: здесь продаются квартиры (tools/build_flats.mjs)


def stack(side, u, wide, z0, floors, lift, deep, frame, glass, front):
    """Лоджии одна над другой: выступ на всю высоту, на каждом этаже остекление и цветной экран."""
    x, y, _ = side.at(u, 0, deep + 0.09)
    PANES.append([round(x, 2), round(-y, 2), round(side.uy, 4), round(side.ux, 4), round(wide - 0.24, 2), round(z0 + (lift + 0.96) / 2, 2), round(lift - 1.36, 2), round(lift, 2), floors])
    a, b, top = u - wide / 2, u + wide / 2, z0 + floors * lift
    for p, q in ((a, 0), (b, 1)):
        ends = [side.at(p, z0, 0), side.at(p, z0, deep), side.at(p, top, deep), side.at(p, top, 0)]
        quad(frame, *(ends if q == 0 else ends[::-1]))
    quad(frame, side.at(a, z0, deep), side.at(b, z0, deep), side.at(b, top, deep), side.at(a, top, deep))
    quad('lm_snow', side.at(a, top, deep), side.at(b, top, deep), side.at(b, top, 0), side.at(a, top, 0))
    quad(frame, side.at(a, z0, 0), side.at(b, z0, 0), side.at(b, z0, deep), side.at(a, z0, deep))
    for f in range(floors):
        z = z0 + f * lift
        side.panel(front, a + 0.12, b - 0.12, z + 0.1, z + 1.1, deep + 0.04)
        side.panel(glass, a + 0.12, b - 0.12, z + 1.16, z + lift - 0.2, deep + 0.04, random.random())


def house(ring, floors, wall='lm_white', accent='lm_grey', front='lm_curtain', second=None, every=11.0, deep=1.3, wide=3.6, crown='frame', shops=True, window='lm_window', bands=0, corner=None, storey=3.1, w=0.5, h=0.58):
    """Дом: магазины внизу, окна, лоджии стопками, верх. second — цвет нескольких верхних этажей."""
    base = 4.2 if shops else 0.8
    top = base + floors * storey
    if shops:
        block(ring, 0, base, 'lm_dark', 'lm_curtain', base, 3.6, 0.88, 0.78, parapet=0, roof=None)
        for s in walls(ring, 9):
            s.box(accent, 0.2, s.long - 0.2, base - 0.45, base, 0, 0.9)
    else:
        block(ring, 0, base, 'lm_granite', None, parapet=0, roof=None)
    cut = base + round(floors * 0.72) * storey if second else top
    look = dict(window=window, storey=storey, bay=3.5, w=w, h=h, parapet=0)
    block(ring, base, cut, wall, roof=None, **look)
    if second:
        block(ring, cut, top, second, roof=None, **look)
    for s in walls(ring, 8):
        n = max(1, round(s.long / every))
        if s.long < 14:
            stack(s, s.long / 2, min(wide, s.long * 0.45), base, floors, storey, deep, accent, 'lm_window', front)
            continue
        for k in range(n):
            stack(s, s.long * (k + 0.5) / n, wide, base, floors, storey, deep, accent, 'lm_window', front)
        if bands:
            for f in range(bands, floors, bands):
                s.box(accent, 0, s.long, base + f * storey - 0.18, base + f * storey + 0.12, 0, 0.35)
        if corner:
            for a, b in ((0, 1.1), (s.long - 1.1, s.long)):
                s.box(corner, a, b, base, top + 1, 0, 0.28)
    # верх
    cap('lm_snow', ring, top)
    for s in walls(ring):
        s.box(accent, -0.15, s.long + 0.15, top - 0.2, top + 1.1, -0.3, 0.3)
    x0, y0, x1, y1 = bounds(ring)
    cx, cy = sum(p[0] for p in ring) / len(ring), sum(p[1] for p in ring) / len(ring)
    small = [(cx + (x - cx) * 0.52, cy + (y - cy) * 0.52) for x, y in ring]
    if crown == 'penthouse':
        block(small, top, top + 6.2, accent, 'lm_curtain', 3.1, 3, 0.86, 0.78, parapet=0.6)
    elif crown == 'frame':  # открытая рамка над крышей
        for x, y in ring[::max(1, len(ring) // 6)]:
            slab(accent, x - 0.3, y - 0.3, x + 0.3, y + 0.3, top, top + 5)
        for s in walls(ring, 3):
            s.box(accent, 0, s.long, top + 4.4, top + 5.1, -0.5, 0.2)
        block(small, top, top + 3.2, wall, None, parapet=0.4)
    elif crown == 'spire':
        block(small, top, top + 5, wall, 'lm_curtain', 5, 3, 0.8, 0.7, parapet=0.4)
        lathe(accent, [(2.6, 0), (2.2, 3), (1.0, 6), (0.25, 9), (0.05, 20)], (cx, cy, top + 5), 12)
    elif crown == 'gable':  # высокая крыша с изломом
        mid = [(cx + (x - cx) * 0.8, cy + (y - cy) * 0.8) for x, y in ring]
        n = len(ring)
        for i in range(n):
            a, b, c, d = ring[i], ring[(i + 1) % n], mid[(i + 1) % n], mid[i]
            quad('lm_brown', (*a, top + 0.4), (*b, top + 0.4), (*c, top + 4.6), (*d, top + 4.6))
        cap('lm_snow', mid, top + 4.6)
    elif crown == 'arch':
        s = max(walls(ring), key=lambda q: q.long)
        for o in (0.0,):
            pts = [(s.long * (0.5 - math.cos(t) * 0.42), top + math.sin(t) * 8) for t in (i / 14 * math.pi for i in range(15))]
            s.shape(accent, pts[::-1], -0.8, 0.4)
        block(small, top, top + 3.4, wall, None, parapet=0.4)
    else:
        block(small, top, top + 3, wall, None, parapet=0.4)
    return top


def beige_tower(ring, floors, storey=3.1):
    """Башни у «Меги» по фото: бежевый камень, розоватый низ, углы-пилоны с выступом наверху, балконы и башенки."""
    base = 4.2
    top, foot = base + floors * storey, base + 3 * storey
    block(ring, 0, foot, 'lm_rose', None, parapet=0, roof=None)
    block(ring, foot, top, 'lm_cream', None, parapet=0, roof='lm_snow')
    block(ring, 0, base, 'lm_dark', 'lm_curtain', base, 3.6, 0.8, 0.7, parapet=0, roof=None)
    for s in walls(ring, 8):
        for k in range(3):
            stack(s, s.long * (k + 0.5) / 3, 3.6, base, floors, storey, 1.3, 'lm_cream' if k != 1 else 'lm_peach', 'lm_window', 'lm_peach' if k == 1 else 'lm_cream')
        for f in range(floors):  # окна между лоджиями
            z = base + f * storey
            for u in (s.long / 3 - 1.15, s.long / 3 + 1.15, s.long * 2 / 3 - 1.15, s.long * 2 / 3 + 1.15):
                s.panel('lm_window', u - 0.62, u + 0.62, z + 0.95, z + 2.45, 0.07, random.random())
        for u in (s.long / 3, s.long * 2 / 3):
            s.box('lm_rose', u - 0.16, u + 0.16, base, top, 0, 0.3)
        for a, b in ((-0.5, 2.1), (s.long - 2.1, s.long + 0.5)):
            s.box('lm_cream', a, b, 0, top, -0.4, 0.55)
            z = top - 5 * storey  # пять верхних этажей на углах вынесены вперёд
            s.box('lm_cream', a - 0.5, b + 0.5, z - 0.8, top, -0.4, 1.35)
            for f in range(5):
                s.panel('lm_window', a + 0.5, b - 0.5, z + f * storey + 1.0, z + f * storey + 2.5, 1.42, random.random())
        for z, o, h in ((foot - 0.3, 0.7, 0.6), (top - 5 * storey - 1.1, 0.8, 0.4), (top - 0.6, 1.5, 0.7), (top + 0.1, 1.9, 0.5)):
            s.box('lm_cream', -0.4 if o < 1 else -o, s.long + (0.4 if o < 1 else o), z, z + h, -0.3, o)
        pts = [(s.long / 2 + math.cos(t) * 3.4, top - 2.6 + math.sin(t) * 2.2) for t in (i / 10 * math.pi for i in range(11))]
        s.shape('lm_cream', pts, 1.2, 1.7)  # арка над средними балконами
        x, y, _ = s.at(1.1, 0, -1.1)
        lathe('lm_cream', [(1.75, 0), (1.55, 2.6), (1.7, 2.8), (1.3, 3.0), (1.2, 4.0), (1.5, 4.2)], (x, y, top + 0.6), 8)
        lathe('lm_dark', [(1.5, 0), (1.45, 0.4), (1.0, 1.0), (0.4, 1.35), (0, 1.45)], (x, y, top + 4.8), 12)
    x0, y0, x1, y1 = bounds(ring)
    cx, cy = (x0 + x1) / 2, (y0 + y1) / 2
    slab('lm_cream', cx - 5, cy - 5, cx + 5, cy + 5, top, top + 3.4)
    return top


def slot_tower(ring, floors, storey=3.1):
    """«Комфорт Сити» по фото: песочный камень, тёмные щели окон в шахматном порядке, тёплая подсветка простенков и верха."""
    stone, base = 'lm_c_b4a690', 4.2
    top = base + floors * storey
    block(ring, 0, base, 'lm_dark', 'lm_curtain', base, 3.6, 0.86, 0.78, parapet=0, roof=None)
    block(ring, base, top, stone, None, parapet=2.6)
    for s in walls(ring, 3):
        n = max(1, round(s.long / 3.1))
        w = s.long / n
        for k in range(n + 1):
            u = min(max(k * w, 0.35), s.long - 0.35)
            s.box(stone, u - 0.35, u + 0.35, base, top + 2.6, 0, 0.4)
            for f in range(1 + k % 3, floors, 6):  # подсветка простенков
                s.panel('lm_lamp', u - 0.24, u + 0.24, base + f * storey, base + f * storey + 2.2, 0.44)
        for k in range(n):
            shift = k % 2
            for f in range(floors):
                z = base + f * storey
                wide = 0.5 if (f // 2 + shift) % 2 else 0.86
                a, b = (k + 0.5 - wide / 2 * 0.9) * w, (k + 0.5 + wide / 2 * 0.9) * w
                s.panel('lm_dark', a - 0.12, b + 0.12, z, z + storey, 0.04)
                s.panel('lm_window', a, b, z + 0.42, z + storey - 0.14, 0.08, random.random())
            for u in ((k + 0.3) * w, (k + 0.7) * w):
                s.panel('lm_lamp', u - 0.24, u + 0.24, top + 0.7, top + 2.0, 0.06)
    x0, y0, x1, y1 = bounds(ring)
    cx, cy = (x0 + x1) / 2, (y0 + y1) / 2
    slab(stone, cx - 5, cy - 5, cx + 5, cy + 5, top, top + 4)
    return top


def terraces(ring, floors, k, storey=3.4):
    """«Есентай Сити»: три этажа клинкерного кирпича, у каждой секции лоджия, на крыше террасы с навесами."""
    brick, trim = (('lm_brown', 'lm_dark'), ('lm_c_b4a690', 'lm_dark'), ('lm_rose', 'lm_dark'))[k % 3]
    top = 0.5 + floors * storey
    block(ring, 0, 0.5, 'lm_granite', None, parapet=0, roof=None)
    block(ring, 0.5, top, brick, 'lm_window', storey, 3.6, 0.44, 0.66, parapet=0.9, roof='lm_snow')
    long = sorted(walls(ring, 6), key=lambda q: -q.long)[:2]
    for s in long:
        n = max(1, round(s.long / 9))
        for i in range(n):
            u = s.long * (i + 0.5) / n
            s.box(trim, u - 1.9, u + 1.9, 0.5, top - 0.2, 0, 0.35)
            for f in range(floors):
                z = 0.5 + f * storey
                s.panel('lm_curtain', u - 1.7, u + 1.7, z + 0.35, z + storey - 0.35, 0.4, random.random())
    if long:
        s = long[0]
        n = max(1, round(s.long / 9))
        for i in range(n):  # навес на террасе: четыре стойки и рейки
            u, d = s.long * (i + 0.5) / n, -min(5.5, 0.5 * ring_wide(ring))
            for a in (-1.7, 1.7):
                for b in (-1.4, 1.4):
                    s.box(trim, u + a - 0.07, u + a + 0.07, top, top + 2.5, d + b - 0.07, d + b + 0.07)
            for q in range(7):
                s.box(trim, u - 1.9 + q * 0.62, u - 1.8 + q * 0.62, top + 2.5, top + 2.64, d - 1.6, d + 1.6)


def ring_wide(ring):
    s = max(walls(ring), key=lambda q: q.long)
    return abs(sum(a[0] * b[1] - b[0] * a[1] for a, b in zip(ring, ring[1:] + ring[:1]))) / 2 / s.long


def mall(ring, floors, wall='lm_grey', accent='lm_white'):
    top = max(2, floors) * 4.6
    block(ring, 0, top, wall, 'lm_curtain', 4.6, 5.2, 0.8, 0.66, ('lm_dark', 0.35), 0.3, cornice=accent, parapet=1)


# по каждому комплексу: этажность там, где на карте её нет, и облик домов (если список, дома чередуются)
W, G, B, D = 'lm_white', 'lm_grey', 'lm_beige', 'lm_dark'
LOOKS = {
    'mega_towers': (25, None),  # beige_tower
    'comfort_city': (20, 'slot'),  # slot_tower
    'legenda': (16, [dict(wall='lm_brown', accent=B, front='lm_curtain', crown='penthouse', bands=4), dict(wall=B, accent='lm_brown', front='lm_curtain', crown='penthouse', bands=4)]),
    'zhastar': (20, [dict(wall=B, accent='lm_yellow', front='lm_yellow', crown='frame', every=9)]),
    'tengiz': (22, [dict(wall=B, accent='lm_brown', front='lm_curtain', second=W, crown='spire', every=9)]),
    'theatral': (19, [dict(wall=B, accent='lm_red', front='lm_beige', crown='gable', corner='lm_sand')]),
    'abay130': (12, [dict(wall=D, accent=W, front='lm_curtain', crown='plain', bands=3), dict(wall=W, accent=D, front='lm_curtain', crown='plain', bands=3)]),
    'gauhartas': (16, [dict(wall=W, accent='lm_blue', front='lm_curtain', second='lm_concrete', crown='plain')]),
    'terra': (16, [dict(wall='lm_brown', accent='lm_sand', front='lm_sand', crown='plain', bands=4), dict(wall='lm_sand', accent='lm_brown', front='lm_brown', crown='plain', bands=4)]),
    'apple_town': (17, [dict(wall=W, accent='lm_green', front='lm_green', crown='frame'), dict(wall=W, accent='lm_red', front='lm_red', crown='frame')]),
    'kausar': (21, [dict(wall='lm_sand', accent=W, front='lm_turquoise', crown='spire', every=8)]),
    'eurasia': (17, [dict(wall='lm_yellow', accent='lm_brown', front='lm_brown', crown='gable'), dict(wall=B, accent='lm_green', front='lm_green', crown='gable')]),
    'stolichny': (20, [dict(wall=W, accent='lm_blue', front='lm_curtain', window='lm_curtain', crown='penthouse', w=0.7, every=8)]),
    'afd_plaza': (21, [dict(wall='lm_granite', accent=W, front='lm_curtain', window='lm_curtain', crown='penthouse', w=0.72)]),
    'alfarabi27': (12, [dict(wall=D, accent='lm_bronze', front='lm_curtain', window='lm_curtain', crown='frame', w=0.7)]),
    'central_avenue': (13, [dict(wall='lm_sand', accent=D, front='lm_curtain', crown='penthouse', w=0.64), dict(wall=D, accent='lm_sand', front='lm_curtain', crown='penthouse', w=0.64)]),
    'metropole': (15, [dict(wall='lm_concrete', accent=D, front='lm_curtain', crown='plain', bands=5, w=0.62), dict(wall=G, accent=W, front='lm_curtain', crown='plain', bands=5, w=0.62), dict(wall='lm_brown', accent=D, front='lm_curtain', crown='plain', bands=5, w=0.62)]),
    'samal_deluxe': (20, [dict(wall=B, accent='lm_blue', front='lm_blue', crown='penthouse', every=8)]),
    'exclusive_res': (30, [dict(wall=W, accent=G, front='lm_curtain', window='lm_curtain', crown='spire', w=0.74, every=8)]),
    'lumiere': (10, [dict(wall='lm_concrete', accent='lm_brown', front='lm_curtain', window='lm_curtain', crown='penthouse', w=0.7, bands=2)]),
    'maxima': (12, [dict(wall='lm_sand', accent='lm_brown', front='lm_curtain', crown='penthouse', bands=4)]),
    'vostochny': (12, [dict(wall='lm_yellow', accent=W, front='lm_red', crown='gable'), dict(wall=B, accent=W, front='lm_green', crown='gable')]),
    'arbat': (12, [dict(wall='lm_brown', accent=W, front='lm_white', crown='gable', corner=W, every=9)]),
    'bulvar': (9, [dict(wall=B, accent='lm_green', front='lm_curtain', crown='gable', bands=3)]),
    'arai': (14, [dict(wall=W, accent='lm_yellow', front='lm_yellow', crown='plain', second='lm_yellow'), dict(wall=W, accent='lm_red', front='lm_red', crown='plain', second='lm_sand')]),
    'almatym': (12, [dict(wall='lm_brown', accent=W, front='lm_curtain', crown='plain', bands=3), dict(wall=W, accent='lm_brown', front='lm_curtain', crown='plain', bands=3), dict(wall=G, accent=W, front='lm_curtain', crown='plain', bands=3)]),
    'gorky': (6, [dict(wall=B, accent='lm_brown', front='lm_white', crown='gable', shops=False)]),
    'dostyk_res': (8, [dict(wall='lm_sand', accent=W, front='lm_curtain', window='lm_curtain', crown='penthouse', w=0.66, bands=2, every=12)]),
    'lake_town': (14, [dict(wall=W, accent='lm_blue', front='lm_curtain', crown='frame', bands=5), dict(wall='lm_concrete', accent='lm_blue', front='lm_blue', crown='frame', bands=5)]),
    'amanat': (12, [dict(wall=W, accent='lm_turquoise', front='lm_turquoise', crown='arch', every=9)]),
    'rams_city': (12, [dict(wall='lm_brown', accent=D, front='lm_curtain', crown='plain', w=0.6, every=13, bands=4), dict(wall='lm_sand', accent=D, front='lm_curtain', crown='plain', w=0.6, every=13), dict(wall=G, accent=W, front='lm_curtain', crown='plain', w=0.6, every=13)]),
    'rams_garden': (12, [dict(wall=W, accent=D, front='lm_curtain', crown='plain', w=0.6, bands=3), dict(wall=D, accent=W, front='lm_curtain', crown='plain', w=0.6, bands=3), dict(wall=G, accent=D, front='lm_curtain', crown='plain', w=0.6, bands=3)]),
    'esentai_city': (3, 'terraces'),
    'four_you': (12, [dict(wall=W, accent='lm_brown', front='lm_brown', crown='plain', bands=4, every=12), dict(wall='lm_brown', accent=W, front='lm_curtain', crown='plain', bands=4, every=12), dict(wall=G, accent='lm_yellow', front='lm_yellow', crown='plain', every=12)]),
    'gagarin_park': (12, [dict(wall='lm_sand', accent='lm_brown', front='lm_curtain', crown='penthouse', bands=4)]),
    'shahristan': (16, [dict(wall=B, accent='lm_brown', front='lm_curtain', crown='plain', second='lm_sand', every=12)]),
    'manhattan': (20, [dict(wall=B, accent='lm_red', front='lm_curtain', crown='penthouse', every=9), dict(wall='lm_sand', accent='lm_brown', front='lm_curtain', crown='penthouse', every=9)]),
    'alatau_city': (12, [dict(wall=W, accent=G, front='lm_curtain', crown='plain', every=14), dict(wall='lm_sand', accent=W, front='lm_curtain', crown='plain', every=14), dict(wall=W, accent='lm_blue', front='lm_blue', crown='plain', every=14)]),
    'arena_city': (9, [dict(wall=W, accent='lm_blue', front='lm_blue', crown='frame', bands=3)]),
    'exclusive_opera': (9, [dict(wall='lm_sand', accent='lm_bronze', front='lm_curtain', crown='penthouse', w=0.62, bands=3)]),
    'nest_grand': (12, [dict(wall='lm_brown', accent='lm_sand', front='lm_curtain', crown='frame', bands=4), dict(wall='lm_sand', accent='lm_brown', front='lm_curtain', crown='frame', bands=4)]),
    # Астана
    'zhagalau': (9, [dict(wall='lm_sand', accent='lm_brown', front='lm_curtain', crown='gable', every=9), dict(wall=W, accent='lm_blue', front='lm_blue', crown='gable', every=9)]),
    'seoul': (9, [dict(wall=W, accent=D, front='lm_curtain', crown='plain', w=0.62, bands=3), dict(wall='lm_brown', accent=W, front='lm_curtain', crown='plain', w=0.62, bands=3), dict(wall=G, accent='lm_yellow', front='lm_yellow', crown='plain', w=0.62)]),
    'arena_towers': (22, [dict(wall=W, accent='lm_blue', front='lm_blue', crown='frame', every=9), dict(wall='lm_concrete', accent='lm_blue', front='lm_curtain', crown='frame', every=9)]),
    'tokyo': (12, [dict(wall=W, accent=D, front='lm_white', crown='plain', w=0.6, bands=2), dict(wall=D, accent=W, front='lm_curtain', crown='plain', w=0.6, bands=2)]),
    'evolution': (20, [dict(wall=W, accent=G, front='lm_curtain', window='lm_curtain', crown='penthouse', w=0.7, bands=5)]),
    'stolichny_astana': (16, [dict(wall=B, accent='lm_red', front='lm_curtain', crown='gable', corner='lm_sand', every=9)]),
    'expo_boulevard': (9, [dict(wall=W, accent='lm_brown', front='lm_curtain', crown='plain', w=0.6, bands=3), dict(wall='lm_brown', accent=W, front='lm_curtain', crown='plain', w=0.6), dict(wall='lm_sand', accent=D, front='lm_curtain', crown='plain', w=0.6, bands=3)]),
    'expo_residence': (9, [dict(wall=W, accent='lm_blue', front='lm_blue', crown='plain', every=9), dict(wall='lm_concrete', accent='lm_yellow', front='lm_yellow', crown='plain', every=9)]),
    'expo_plaza': (9, [dict(wall=G, accent=W, front='lm_curtain', crown='penthouse', w=0.64, bands=3)]),
    'triumfalny': (7, [dict(wall='lm_sand', accent=W, front='lm_curtain', crown='gable', every=10)]),
    'infinity': (12, [dict(wall=D, accent=W, front='lm_curtain', window='lm_curtain', crown='frame', w=0.68, bands=4), dict(wall=W, accent=D, front='lm_curtain', window='lm_curtain', crown='frame', w=0.68, bands=4)]),
    'promenade_expo': (12, [dict(wall='lm_sand', accent='lm_brown', front='lm_curtain', crown='penthouse', bands=4, every=12), dict(wall=W, accent='lm_brown', front='lm_curtain', crown='penthouse', bands=4, every=12)]),
    'viva_plaza': (16, [dict(wall='lm_brown', accent='lm_sand', front='lm_curtain', crown='frame', bands=4), dict(wall='lm_sand', accent='lm_brown', front='lm_curtain', crown='frame', bands=4)]),
    'aqzam': (14, [dict(wall=W, accent='lm_bronze', front='lm_curtain', window='lm_curtain', crown='penthouse', w=0.66, bands=5)]),
    'grandkomplex': (9, [dict(wall='lm_yellow', accent=W, front='lm_brown', crown='gable'), dict(wall=B, accent=W, front='lm_green', crown='gable')]),
    'akbulak': (9, [dict(wall=W, accent='lm_turquoise', front='lm_turquoise', crown='plain', every=9)]),
    'french_quarter': (8, [dict(wall=B, accent=W, front='lm_white', crown='gable', bands=2, every=9)]),
    'capital_park': (22, [dict(wall=G, accent=W, front='lm_curtain', window='lm_curtain', crown='spire', w=0.7, every=8)]),
    'vivaldi': (12, [dict(wall=B, accent='lm_red', front='lm_curtain', crown='arch', bands=4)]),
    'highvill_ishim': (22, [dict(wall=W, accent='lm_brown', front='lm_brown', crown='frame', every=9), dict(wall=W, accent=G, front='lm_curtain', crown='frame', every=9)]),
    'highvill': (24, [dict(wall=W, accent='lm_blue', front='lm_blue', crown='frame', every=9), dict(wall=B, accent='lm_brown', front='lm_brown', crown='frame', every=9), dict(wall=W, accent='lm_green', front='lm_green', crown='frame', every=9)]),
    'italian_quarter': (7, [dict(wall='lm_yellow', accent=W, front='lm_white', crown='gable', shops=False)]),
    'grand_astana': (19, [dict(wall=B, accent='lm_brown', front='lm_curtain', second='lm_sand', crown='spire', every=9)]),
    'vostok_astana': (12, [dict(wall=W, accent='lm_red', front='lm_red', crown='plain')]),
    'sancy': (9, [dict(wall='lm_brown', accent='lm_sand', front='lm_curtain', window='lm_curtain', crown='penthouse', w=0.62, bands=3)]),
    # Шымкент
    'medina': (9, [dict(wall=B, accent='lm_turquoise', front='lm_turquoise', crown='plain')]),
    'tamerlan': (9, [dict(wall='lm_sand', accent='lm_brown', front='lm_brown', crown='gable'), dict(wall='lm_yellow', accent=W, front='lm_curtain', crown='gable')]),
    'firkan': (9, [dict(wall=W, accent='lm_blue', front='lm_blue', crown='frame', bands=3)]),
    # Тараз
    'atshabar': (8, [dict(wall=B, accent='lm_brown', front='lm_brown', crown='gable')]),
}
assert set(LOOKS) == set(HOMES), set(LOOKS) ^ set(HOMES)

WINDOWS = {}
for name, parts in HOMES.items():
    PANES.clear()
    if WANT and name not in WANT:
        continue
    random.seed(name)
    usual, looks = LOOKS[name]
    n = 0
    for floors, ring in parts:
        ring = local(ring)
        area = abs(sum(a[0] * b[1] - b[0] * a[1] for a, b in zip(ring, ring[1:] + ring[:1]))) / 2
        if looks == 'terraces':
            terraces(ring, floors or usual, n)
            n += 1
            continue
        if (floors or usual) < 5 or (not floors and area > 5000 and len(parts) > 1):
            mall(ring, min(floors or 3, 5))
            continue
        if looks == 'slot':
            slot_tower(ring, floors or usual)
            continue
        if not looks:
            beige_tower(ring, floors or usual)
            continue
        house(ring, floors or usual, **looks[n % len(looks)])
        n += 1
    tube('lm_grey', [(0, 0, 0.0), (0, 0, 0.02)], 0.01, 3, 1)
    finish(f'lm_{name}', 0)
    WINDOWS[name] = PANES[:]
# [x, z, нормаль x, z, ширина, середина окна первого этажа, высота, шаг этажа, этажей]
kept = OUT / 'windows.json'
kept.write_text(json.dumps({**(json.loads(kept.read_text()) if kept.exists() else {}), **WINDOWS}))
