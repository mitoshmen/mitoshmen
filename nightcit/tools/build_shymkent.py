"""Известные здания Шымкента (как запускать — в build_landmarks.py). Контуры с открытой карты (tools/landmarks_shymkent.json),
фасады и часть высот приблизительные. Названий магазинов и фирм на стенах нет."""
import math
import random

from kit3d import ball, lathe, tube
from landmark_kit import OUTLINES, Side, block, bounds, cap, columns, dome, oval, quad, rect
from town_kit import (TAU, Frame, area, band, bulb, centre, classic, door, drum, estate, even, facing, lift, loft, longest, mall, minaret, need, office,
                      pyramid_roof, radius, rotunda, scale, shell, skin, spire, tower, up, walls)


# ================= площадь Ордабасы и мечети =================
if need('ordabasy_monument'):  # три стелы трёх биев и стяг
    f = Frame('ordabasy_monument', 0)
    for k in range(6):
        lathe('lm_granite', [(15 - k * 1.4, k * 0.35), (15 - k * 1.4, k * 0.35 + 0.35)], (0, 0, 0), 48)
    for i in range(3):
        a = i / 3 * TAU + math.pi / 2
        P = lambda q, r, z: (math.cos(a) * r - math.sin(a) * q, math.sin(a) * r + math.cos(a) * q, z)
        for (z0, r0, w0), (z1, r1, w1) in zip(((2.1, 5.4, 2.0), (12, 3.6, 1.6), (22, 2.2, 1.2)), ((12, 3.6, 1.6), (22, 2.2, 1.2), (31, 1.2, 0.5))):
            for o in (0, -1.3):  # наружная и внутренняя грани
                e = [P(-w0, r0 + o, z0), P(w0, r0 + o, z0), P(w1, r1 + o * 0.7, z1), P(-w1, r1 + o * 0.7, z1)]
                quad('lm_marble', *(e if o == 0 else e[::-1]))
            for s in (-1, 1):
                e = [P(s * w0, r0, z0), P(s * w0, r0 - 1.3, z0), P(s * w1, r1 - 0.9, z1), P(s * w1, r1, z1)]
                quad('lm_marble', *(e if s > 0 else e[::-1]))
        tube('lm_gold', [P(0, 5.5, 6), P(0, 3.75, 12), P(0, 2.35, 22), P(0, 1.3, 30)], 0.14, 5, 1)
    lathe('lm_gold', [(1.5, 30.4), (1.7, 31), (0.9, 31.8), (0.2, 34)], (0, 0, 0), 20)
    ball('lm_gold', 0.8, (0, 0, 34.4), (1, 1, 1), 2)
    f.save()

if need('ordabasy_mosque'):
    f = Frame('ordabasy_mosque', 0)
    x, y = centre(f.ring)
    classic(f.ring, 9, 'lm_marble', 'lm_white', 0, 'lm_window', 9, 4, 0.4, base=False)
    for s in walls(f.ring, 5):
        n = max(1, round(s.long / 5))
        for k in range(n):
            s.arch(s.long * (k + 0.5) / n, 0.5, 7.4, 2.8, 'lm_white', 'lm_navy', 0.4, 0.3, 0.35)
    drum(x, y, 9, 13, 10, 'lm_marble', 22)
    bulb('lm_azure', x, y, 13, 10, 11.5, 'lm_white')
    for a in (0.6, 2.2, 3.8, 5.2):
        q = (x + 15.5 * math.cos(a), y + 15.5 * math.sin(a))
        drum(*q, 9, 11, 2.4, 'lm_marble', 12)
        bulb('lm_azure', *q, 11, 2.4, 3.2)
    for dx in (-1, 1):
        minaret(x + dx * 17.5, y - 15, 34, 1.4, top='lm_azure')
    f.save()

if need('akmeshit'):  # круглый зал с куполом и длинный вход с портиком
    f = Frame('akmeshit')
    classic(f.ring, 14, 'lm_marble', 'lm_white', 0, 'lm_window', 7, 4.4, 0.4, base=False)
    for s in walls(f.ring, 9):
        n = max(1, round(s.long / 6))
        for k in range(n):
            s.arch(s.long * (k + 0.5) / n, 0.6, 12, 3.4, 'lm_white', 'lm_navy', 0.45, 0.4, 0.35)
    (x, y), r = f.local([(-15, 12.2)])[0], 34.9  # середина и радиус круглого зала
    drum(x, y, 14, 22, r * 0.72, 'lm_marble', 34, 'lm_navy')
    bulb('lm_azure', x, y, 22, r * 0.72, r * 0.86, 'lm_white', seg=48)
    cx, cy = centre(f.ring)
    ux, uy = (cx - x) / math.dist((cx, cy), (x, y)), (cy - y) / math.dist((cx, cy), (x, y))
    for along, side in ((r * 0.72, 1), (r * 0.72, -1), (-r * 0.5, 1), (-r * 0.5, -1)):
        minaret(x + ux * along - uy * side * r * 0.8, y + uy * along + ux * side * r * 0.8, 58, 1.9, top='lm_azure')
    for k in range(3):
        q = (x + ux * (r * 1.25 + k * 13), y + uy * (r * 1.25 + k * 13))
        drum(*q, 14, 16, 4, 'lm_marble', 14)
        bulb('lm_azure', *q, 16, 4, 5)
    f.save()

if need('seitzhan_mosque'):
    f = Frame('seitzhan_mosque')
    classic(f.ring, 11, 'lm_sand', 'lm_white', 0, 'lm_window', 11, 4.6, 0.4, base=False)
    for s in walls(f.ring, 8):
        n = max(1, round(s.long / 6))
        for k in range(n):
            s.arch(s.long * (k + 0.5) / n, 0.5, 9.2, 3.4, 'lm_white', 'lm_turquoise', 0.45, 0.4, 0.35)
    x0, y0, x1, y1 = bounds(f.ring)
    long, x, y = x1 - x0 > y1 - y0, (x0 + x1) / 2, (y0 + y1) / 2
    half, wide = max(x1 - x0, y1 - y0) / 2, min(x1 - x0, y1 - y0) / 2
    at = lambda u, v: (x + u, y + v) if long else (x + v, y + u)
    drum(*at(-half * 0.45, 0), 11, 16, wide * 0.66, 'lm_sand', 22)
    bulb('lm_turquoise', *at(-half * 0.45, 0), 16, wide * 0.66, wide * 0.78, 'lm_white')
    for k in range(3):
        drum(*at(half * (0.15 + k * 0.28), 0), 11, 13, 4, 'lm_sand', 14)
        bulb('lm_turquoise', *at(half * (0.15 + k * 0.28), 0), 13, 4, 5)
    for u, v in ((-0.94, 0.8), (-0.94, -0.8), (0.94, 0.8), (0.94, -0.8)):
        minaret(*at(half * u, wide * v), 42, 1.6, 'lm_sand', 'lm_turquoise')
    f.save()

if need('kazan_church'):
    f = Frame('kazan_church')
    classic(f.ring, 8, 'lm_white', 'lm_blue', 0, 'lm_window', 8, 4, 0.34, base=False, roof='lm_blue')
    x0, y0, x1, y1 = bounds(f.ring)
    x, y = (x0 + x1) / 2, (y0 + y1) / 2
    r = min(x1 - x0, y1 - y0) / 2

    def onion_(px, py, z, q):
        lathe('lm_gold', [(q * 0.72, z), (q * 1.02, z + q * 0.55), (q * 1.05, z + q * 0.85), (q * 0.8, z + q * 1.4), (q * 0.3, z + q * 1.95), (0.05, z + q * 2.4)], (px, py, 0), 20)
        tube('lm_gold', [(px, py, z + q * 2.3), (px, py, z + q * 3.4)], 0.07, 4, 1)
        tube('lm_gold', [(px - q * 0.32, py, z + q * 3), (px + q * 0.32, py, z + q * 3)], 0.07, 4, 1)
    drum(x, y, 8, 13, r * 0.42, 'lm_white', 14, trim='lm_blue')
    onion_(x, y, 13, r * 0.42)
    for dx in (-1, 1):
        for dy in (-1, 1):
            q = (x + dx * r * 0.62, y + dy * r * 0.62)
            drum(*q, 8, 11, r * 0.17, 'lm_white', 10, trim='lm_blue')
            onion_(*q, 11, r * 0.17)
    door(facing(f.ring, 0, -1, 4), 4, 3.6, 3, plate='lm_blue')
    f.save()

# ================= культура и спорт =================
if need('circus_shymkent'):  # круглый, складчатая крыша-шатёр
    f = Frame('circus_shymkent', 0)
    x, y = centre(f.ring)
    r = radius(f.ring)
    circle = lambda q, z, fold=0: [(x + q * math.cos(i / 64 * TAU), y + q * math.sin(i / 64 * TAU), z + (fold if i % 4 < 2 else 0)) for i in range(64)]
    skin([circle(r * 0.86, 0.3), circle(r * 0.88, 9)], 'lm_curtain', 'lm_white', 4.4, 3, 0.4)
    loft('lm_white', [circle(r * 0.88, 9), circle(r * 1.02, 10), circle(r * 1.02, 12.5)])
    loft('lm_blue', [circle(r * 1.02, 12.5), circle(r * 0.72, 16, 1.2), circle(r * 0.4, 20, 0.8), circle(r * 0.16, 23.5)], 4, 'lm_white')
    lathe('lm_white', [(r * 0.17, 23), (r * 0.17, 26), (r * 0.2, 26.4), (0.3, 28.5)], (x, y, 0), 24)
    for i in range(16):
        a = i / 16 * TAU
        columns([(x + r * 0.98 * math.cos(a), y + r * 0.98 * math.sin(a))], 0, 10, 0.45, 'lm_white')
    door(Side((x - 9, y - r * 0.9), (x + 9, y - r * 0.9)), 14, 5, 8, words='ЦИРК', sign='lm_sign_red')
    f.save()

if need('opera_shymkent'):
    f = Frame('opera_shymkent')
    classic(f.ring, 15, 'lm_beige', 'lm_white', 0, 'lm_window', 5, 4.4, 0.4)
    s = longest(f.ring)
    a, b = s.at(s.long / 2 - 15, 0)[:2], s.at(s.long / 2 + 15, 0)[:2]
    q = Side(a, b)
    q.columns(1.4, 28.6, 8, 0.8, 13.6, 0.8, 5, 'lm_white')
    q.box('lm_granite', -1, 31, 0, 0.8, 0, 7.5)
    q.box('lm_beige', 0, 30, 13.6, 16, 0, 6)
    q.shape('lm_white', [(0, 16), (30, 16), (15, 20.6)], 0, 6)
    for k in range(5):
        q.arch(4 + k * 5.5, 1, 11, 3, 'lm_white', 'lm_warm' if k % 2 else 'lm_window', 0.3, 0.3)
    f.save()

f = shell('ice_shymkent', 14, 21, 'lm_white', stripes='lm_navy', flare=1.015)
if f:
    f.save()
if need('stadium_shymkent'):  # чаша подковой, как на карте
    f = Frame('stadium_shymkent', 0)
    ring = f.ring
    block(ring, 0, 9, 'lm_concrete', 'lm_dark', 4.5, 5, 0.6, 0.66, ('lm_white', 0.7), 0.6, cornice='lm_blue', roof='lm_blue', parapet=0.6)
    x0, y0, x1, y1 = bounds(ring)
    x, y = (x0 + x1) / 2, (y0 + y1) / 2
    for i in range(40):  # ребра и козырёк западной трибуны
        t = -0.72 + i / 39 * 1.44
        px, py = x0 + 3 + 9 * (abs(t) ** 3), y + t * (y1 - y0) * 0.42
        tube('lm_white', [(px - 1, py, 8.6), (px + 1, py, 15), (px + 20, py * 0.99, 17.5)], 0.22, 4, 1)
    for i in range(39):
        t0, t1 = (-0.72 + k / 39 * 1.44 for k in (i, i + 1))
        P = lambda t, u, z: (x0 + 3 + 9 * (abs(t) ** 3) + u, (y + t * (y1 - y0) * 0.42) * (1 if u < 5 else 0.99), z)
        quad('lm_snow', P(t0, 1, 15.2), P(t0, 20, 17.7), P(t1, 20, 17.7), P(t1, 1, 15.2))
        quad('lm_grey', P(t0, 1, 15), P(t1, 1, 15), P(t1, 20, 17.5), P(t0, 20, 17.5))
    for dx, dy in ((-1, -1), (1, -1), (1, 1), (-1, 1)):  # мачты света
        px, py = x + dx * (x1 - x0) * 0.44, y + dy * (y1 - y0) * 0.49
        tube('lm_steel', [(px, py, 0), (px, py, 38)], 0.5, 6, 1)
        block(rect(px - 3.4, py - 0.6, px + 3.4, py + 0.6), 36, 41, 'lm_warm', None, parapet=0)
    f.save()


def hall_(name, high, wall, trim, words, storey=4.6, sign='lm_sign', cols=8, face=None):
    """Дворец культуры: колонны вдоль главного фасада."""
    if not need(name):
        return
    f = Frame(name)
    classic(f.ring, high, wall, trim, 0, 'lm_window', storey, 4, 0.46)
    s = facing(f.ring, *face, 14) if face else longest(f.ring)
    m, w = s.long / 2, min(s.long * 0.42, 17)
    q = Side(s.at(m - w, 0)[:2], s.at(m + w, 0)[:2])
    q.box('lm_granite', -1, 2 * w + 1, 0, 0.7, 0, 6.6)
    q.glass(0.6, 2 * w - 0.6, 0.9, high - 2.4, cols, 3, 0.7)
    q.columns(1, 2 * w - 1, cols, 0.7, high - 1.6, 0.55, 4.6, trim)
    q.box(trim, -0.6, 2 * w + 0.6, high - 1.6, high + 0.6, 0, 5.6)
    q.sign(words, sign, w, high - 0.6, 1.5, 5.75, 0.2)
    f.save()


hall_('philharmonic_shymkent', 13, 'lm_beige', 'lm_white', 'ФИЛАРМОНИЯ')
hall_('metallurg', 13, 'lm_sand', 'lm_white', 'МӘДЕНИЕТ САРАЙЫ')
hall_('dk_turkestan', 15, 'lm_marble', 'lm_white', 'МӘДЕНИЕТ САРАЙЫ')
hall_('press_museum', 9, 'lm_sand', 'lm_white', 'МУЗЕЙ', cols=6)
hall_('assembly', 13, 'lm_marble', 'lm_white', 'ДОСТЫҚ ҮЙІ')
hall_('auezov_uni', 14, 'lm_beige', 'lm_white', 'УНИВЕРСИТЕТ', 4.4, cols=10)
hall_('tech_college', 12, 'lm_sand', 'lm_white', 'КОЛЛЕДЖ', 4)

# ================= город =================
if need('akimat_shymkent'):  # стеклянная середина, каменные крылья
    f = Frame('akimat_shymkent')
    classic(f.ring, 30, 'lm_marble', 'lm_white', 0, 'lm_navy', 4.2, 3.6, 0.5)
    x, y = centre(f.ring)
    block(rect(x - 11, y - 11, x + 11, y + 11), 30, 37, 'lm_marble', 'lm_navy', 7, 3.6, 0.6, 0.7, cornice='lm_white')
    drum(x, y, 37, 40, 8, 'lm_marble', 18, 'lm_navy')
    dome('lm_azure', x, y, 40, 8, 6.6, 'lm_gold', 32)
    spire(x, y, 46.4, 9, 0.4)
    door(longest(f.ring), 16, 6, 7, words='ӘКІМДІК')
    f.save()
mall('shymkent_plaza', 19, 'lm_white', 'lm_blue')
mall('mega_planet', 17, 'lm_white', 'lm_turquoise', face=(0, -1))
mall('hyper_house', 13, 'lm_grey', 'lm_yellow')
mall('rahima', 14, 'lm_beige', 'lm_red')
mall('fantasy_world', 13, 'lm_white', 'lm_red', 'ОЙЫН-САУЫҚ ОРТАЛЫҒЫ', size=2)
mall('khadisha', 15, 'lm_sand', 'lm_bronze')
office('tsum_shymkent', 4, 'lm_marble', 'lm_curtain', 'lm_white', words='ЦУМ', storey=4.8)
office('korme_shymkent', 3, 'lm_white', 'lm_curtain', 'lm_blue', words='КӨРМЕ', storey=5)
office('kolos', 5, 'lm_beige', 'lm_window', 'lm_white', words='ҚОНАҚ ҮЙ', storey=3.3)
office('hotel_shymkent', 8, 'lm_white', 'lm_window', 'lm_blue', words='ҚОНАҚ ҮЙ', storey=3.3)
office('ramada_shymkent', 6, 'lm_sand', 'lm_window', 'lm_white', words='ҚОНАҚ ҮЙ', storey=3.5)
office('auezov_uni_b', 4, 'lm_beige', 'lm_window', 'lm_white', words=None, storey=3.6)
