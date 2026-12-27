"""Известные здания Алматы, часть 3: университеты, театры, гостиницы и торговые центры (как запускать — в build_landmarks.py).
Контуры настоящие (tools/landmarks.json). Корпуса mitu и mitu_glass сделаны по фотографиям, у остальных фасады приблизительные."""
import math
import random

import bpy  # noqa: F401  (подключает mathutils)

from kit3d import lathe, rbox, tube
from landmark_kit import Side, block, bounds, cap, dome, finish, grow, onion, outline, oval, quad, rect, sides, steps

random.seed(23)


def pairs(ring):
    return list(zip(ring, ring[1:] + ring[:1]))


def portico(side, m, wide, n, base, top, deep=4.6, wall='lm_white', roof='lm_yellow', stairs=5):
    """Парадный вход с колоннами и фронтоном."""
    a, b = m - wide / 2, m + wide / 2
    side.box('lm_granite', a, b, 0, base, 0, deep + 0.8)
    for i in range(stairs):
        side.box('lm_granite', a + 1, b - 1, 0, base * (1 - (i + 1) / (stairs + 1)), 0, deep + 1.2 + i * 0.45)
    side.columns(a + 1.6, b - 1.6, n, base, top, 0.62 + top * 0.012, deep - 0.6, wall)
    side.box(wall, a, b, top, top + 2, -0.6, deep + 0.4)
    side.shape(roof, [(a, top + 2), (b, top + 2), (m, top + 2 + wide * 0.17)], -1.5, deep)
    side.shape(wall, [(a - 0.3, top + 1.9), (b + 0.3, top + 1.9), (b + 0.3, top + 2.3), (a - 0.3, top + 2.3)], 0, deep + 0.8)


def entry(side, m, wide, high, canopy=5, frame='lm_dark', plate='lm_white'):
    """Стеклянный вход под плоским козырьком."""
    side.glass(m - wide / 2, m + wide / 2, 0.3, high, max(3, round(wide / 2.2)), max(1, round(high / 3.4)), 0.4, frame=frame)
    side.box(plate, m - wide / 2 - 1.4, m + wide / 2 + 1.4, min(high, 4.2), min(high, 4.2) + 0.8, 0, canopy)
    for u in (m - wide / 2 - 0.8, m + wide / 2 + 0.8):
        side.box(plate, u - 0.3, u + 0.3, 0, 4.2, canopy - 1, canopy - 0.4)
    side.box('lm_granite', m - wide / 2 - 2, m + wide / 2 + 2, 0, 0.3, 0, canopy + 1.4)


def south(ring):
    x0, y0, x1, y1 = bounds(ring)
    return sides(x0, y0, x1, y1)


# ---------- инженерно-технологический университет: низкий корпус с широким навесом на гранитных столбах ----------
ring = outline('mitu')
block(ring, 0, 8.2, 'lm_beige', 'lm_window', 4.1, 4.4, 0.62, 0.56, None, 0.25, base=0.6, cornice='lm_white', roof='lm_snow', parapet=0)
pts = sorted(ring, key=lambda p: p[0])[0], min(ring, key=lambda p: p[1] + p[0] * 0.6)
W = Side(*pts)  # скошенная сторона — главный вход
L = W.long
deep = 7.5
for i in range(4):  # столбы из красно-коричневого гранита
    u = 0.9 + i * (L - 1.8) / 3
    W.box('lm_brown', u - 0.75, u + 0.75, 0, 3.9, deep - 1.6, deep - 0.1)
    W.box('lm_brown', u - 0.75, u + 0.75, 0, 3.9, 0, 0.4)
W.box('lm_grey', -0.6, L + 0.6, 3.9, 5.3, 0, deep)
W.panel('lm_white', -0.6, L + 0.6, 3.95, 5.25, deep + 0.03)
a, b, c, d = W.at(-0.9, 5.3, deep + 0.5), W.at(L + 0.9, 5.3, deep + 0.5), W.at(L + 0.9, 7.0, -0.2), W.at(-0.9, 7.0, -0.2)
quad('lm_grey', a, b, c, d)  # пологая кровля из профлиста
for i in range(int(L / 0.6)):
    u = -0.6 + i * 0.6
    tube('lm_dark', [W.at(u, 5.34, deep + 0.5), W.at(u, 7.04, -0.2)], 0.04, 3, 1)
W.panel('lm_grey', -0.6, L + 0.6, 3.9, 3.92, deep)
W.glass(1.8, L - 1.8, 0.35, 3.8, 9, 2, 0.45, frame='lm_white')
W.box('lm_brown', -0.4, L + 0.4, 0, 0.3, 0, deep + 0.6)
W.sign('УНИВЕРСИТЕТ', 'lm_grey', L / 2, 4.6, 1.15, deep + 0.05, 0.12)
finish('lm_mitu')

# ---------- его зеркальный корпус: семь этажей синего стекла, скруглённый угол и купол над ним ----------
T = 136.4
ring = outline('mitu_glass', T)
x0, y0, x1, y1 = bounds(ring)
R = 5.2
bend = [(x1 - R + math.sin(t) * R, y0 + R - math.cos(t) * R) for t in (k / 8 * math.pi / 2 for k in range(9))]
body = [(x0, y0)] + bend + [(x1, y1), (x0, y1)]
low = grow(body, -1.0)
block(low, 0, 6.6, 'lm_brown', 'lm_window', 3.3, 3.6, 0.6, 0.62, None, 0.2, parapet=0)
cap('lm_white', grow(body, 0.35)[::-1], 6.6)
block(grow(body, 0.35), 6.6, 7.4, 'lm_white', None, parapet=0)
for p, q in pairs(body):  # сплошная сетка синего стекла
    side = Side(p, q)
    n = max(1, round(side.long / 2.05))
    side.glass(0, side.long, 7.4, 28.4, n, 12, 0, frame='lm_dark')
    side.panel('lm_curtain', 0, side.long, 7.4, 28.4, -0.05)
block(grow(body, 0.3), 28.4, 30.2, 'lm_brown', None, parapet=0, roof='lm_snow')
for p, q in pairs(grow(body, 0.1)):  # ограждение на крыше
    side = Side(p, q)
    for z in (30.8, 31.4):
        side.box('lm_grey', 0, side.long, z, z + 0.07, -0.05, 0.03)
    for i in range(max(1, round(side.long / 2)) + 1):
        u = i * side.long / max(1, round(side.long / 2))
        side.box('lm_grey', u - 0.04, u + 0.04, 30.2, 31.4, -0.05, 0.03)
cx, cy = x1 - R - 0.4, y0 + R + 0.4  # гранёный купол над скруглением
block(oval(3.9, 3.9, 2, 12, cx, cy), 30.2, 32.4, 'lm_grey', 'lm_curtain', 2.2, 2, 0.86, 0.8, None, 0.1, parapet=0)
lathe('lm_grey', [(4.1, 0), (3.9, 1.2), (3.0, 2.7), (1.6, 3.7), (0.3, 4.2), (0.25, 5.0), (0, 5.1)], (cx, cy, 32.4), 12)
S = Side((x0, y0), (x1 - R, y0))
S.box('lm_brown', S.long * 0.55, S.long + 1.5, 3.3, 3.7, -0.6, 2.4)  # балкон над входом
S.box('lm_dark', S.long * 0.55, S.long + 1.5, 4.6, 4.7, 2.3, 2.4)
for i in range(9):
    u = S.long * 0.55 + i * (S.long * 0.45 + 1.4) / 8
    S.box('lm_dark', u - 0.04, u + 0.04, 3.7, 4.6, 2.3, 2.4)
S.box('lm_white', S.long * 0.5, S.long - 1, 2.5, 3.4, 2.4, 2.55)
S.sign('ҚАБЫЛДАУ КОМИССИЯСЫ', 'lm_sign_blue', S.long * 0.75 - 0.5, 2.95, 0.55, 2.58, 0.05)
S.sign('УНИВЕРСИТЕТ', 'lm_white', S.long / 2, 29.3, 1.1, 0.34, 0.1)
S.box('lm_white', S.long * 0.1, S.long * 0.46, 1.0, 2.6, 0.6, 0.75)  # стенды у входа
for i in range(5):
    S.panel(('lm_blue', 'lm_sand')[i % 2], S.long * (0.11 + i * 0.07), S.long * (0.165 + i * 0.07), 1.2, 2.4, 0.78)
finish('lm_mitu_glass', T)

# ---------- политехнический университет Сәтбаева: длинный белый корпус с рёбрами ----------
ring = outline('satbayev')
x0, y0, x1, y1 = bounds(ring)
block(ring, 0, 5, 'lm_granite', 'lm_curtain', 5, 4.4, 0.76, 0.72, parapet=0)
block(ring, 5, 20.4, 'lm_white', 'lm_window', 3.85, 3.4, 0.6, 0.62, ('lm_white', 0.5), 1.1, parapet=1.2)
hall = rect(0, -20, 80, 40)
block(hall, 20.4, 26, 'lm_white', 'lm_curtain', 5.6, 4, 0.8, 0.6, ('lm_white', 0.5), 0.5)
N = Side((74, y1 - 1), (4, y1 - 1))
m = N.long / 2
N.glass(m - 20, m + 20, 0.6, 18, 18, 4, 0.4, frame='lm_dark')
for i in range(8):
    u = m - 21 + i * 6
    N.box('lm_white', u - 0.6, u + 0.6, 0, 20.4, 4.4, 5.8)
N.box('lm_white', m - 23, m + 23, 20.4, 23.4, -2, 6.4)
N.sign('ПОЛИТЕХНИКАЛЫҚ УНИВЕРСИТЕТ', 'lm_gold', m, 21.9, 1.6, 6.5)
for i in range(5):
    N.box('lm_granite', m - 25 + i, m + 25 - i, i * 0.22, i * 0.22 + 0.22, 0, 11 - i)
finish('lm_satbayev')

# ---------- энергоуниверситет: пятиэтажный угловой корпус ----------
ring = outline('aues')
block(ring, 0, 4.4, 'lm_granite', 'lm_window', 4.4, 3.6, 0.6, 0.6, parapet=0)
block(ring, 4.4, 19, 'lm_sand', 'lm_window', 3.65, 3.2, 0.6, 0.56, ('lm_white', 0.5), 0.35, cornice='lm_white')
N = Side((42, 20.5), (8, 20.5))
entry(N, 17, 14, 14, 5)
for u in (8.6, 25.4):
    N.box('lm_white', u - 0.6, u + 0.6, 0, 20, -0.4, 1)
finish('lm_aues')

# ---------- академия искусств (бывший Дом правительства): белый конструктивизм на столбах ----------
ring = outline('arts_academy')
block(grow(ring, -2.4), 0, 4.2, 'lm_grey', 'lm_curtain', 4.2, 3.6, 0.8, 0.7, parapet=0)
block(ring, 4.2, 15.6, 'lm_white', None, parapet=0.8)
for p, q in pairs(ring):  # ленточные окна и круглые столбы под корпусом
    side = Side(p, q)
    if side.long < 5:
        continue
    for f in range(3):
        side.glass(0.9, side.long - 0.9, 5.4 + f * 3.8, 7.5 + f * 3.8, max(2, round(side.long / 1.9)), 1, 0.06, frame='lm_dark')
    for i in range(round(side.long / 5) + 1):
        x, y, _ = side.at(0.6 + i * (side.long - 1.2) / max(1, round(side.long / 5)), 0, -0.7)
        lathe('lm_white', [(0.34, 0), (0.34, 4.2)], (x, y, 0), 10)
x0, y0, x1, y1 = bounds(ring)
block(rect(x1 - 26, 2, x1 - 6, y1 - 3), 15.6, 20.5, 'lm_white', 'lm_curtain', 4.9, 3.2, 0.86, 0.6)
E = Side((x1, -28), (x1, 0))
E.box('lm_white', 2, 22, 4.2, 4.9, 0, 6)
for u in (3, 21):
    E.box('lm_white', u - 0.3, u + 0.3, 0, 4.2, 5, 5.6)
E.sign('ӨНЕР АКАДЕМИЯСЫ', 'lm_dark', 12, 16.4, 1.7, 0.2)
finish('lm_arts_academy')

# ---------- «Нархоз»: белые корпуса, стеклянные вставки и красная рама входа ----------
ring = outline('narxoz')
x0, y0, x1, y1 = bounds(ring)
block(ring, 0, 4.4, 'lm_dark', 'lm_curtain', 4.4, 3.8, 0.84, 0.76, parapet=0)
block(ring, 4.4, 16.4, 'lm_white', 'lm_window', 4, 3.4, 0.72, 0.56, ('lm_white', 0.4), 0.3, parapet=1)
long = max(pairs(ring), key=lambda e: math.dist(*e))
S = Side(*long)
m = S.long / 2
S.box('lm_red', m - 12, m + 12, 0, 19, -1, 2.6)
S.glass(m - 10.6, m + 10.6, 0.4, 17.6, 9, 5, 2.7, frame='lm_dark')
S.box('lm_red', m - 13, m + 13, 4.2, 4.9, 2.6, 8)
finish('lm_narxoz')

# ---------- университет «Тұран»: светлый фасад и синяя стеклянная середина ----------
ring = outline('turan')
x0, y0, x1, y1 = bounds(ring)
block(ring, 0, 4.4, 'lm_granite', 'lm_curtain', 4.4, 3.8, 0.76, 0.7, parapet=0)
block(ring, 4.4, 23, 'lm_beige', 'lm_window', 3.7, 3.4, 0.6, 0.6, ('lm_white', 0.6), 0.4, cornice='lm_white')
N = Side((41, y1 - 0.6), (-48, y1 - 0.6))
m = N.long / 2
arc = [(-math.cos(k / 8 * math.pi) * 11, math.sin(k / 8 * math.pi) * 5) for k in range(9)]
for (u0, o0), (u1, o1) in zip(arc, arc[1:]):  # выпуклый витраж
    p, q = N.at(m + u0, 0, o0), N.at(m + u1, 0, o1)
    Side(p[:2], q[:2]).glass(0, math.dist(p, q), 0.4, 25, 1, 7, 0, frame='lm_white')
cap('lm_snow', [N.at(m + u, 0, o)[:2] for u, o in arc], 25)
entry(N, m, 8, 4, 8.6)
finish('lm_turan')

# ---------- университет международного бизнеса: ленты зелёного стекла вдоль Абая ----------
ring = outline('uib')
x0, y0, x1, y1 = bounds(ring)
block(ring, 0, 21, 'lm_white', 'lm_curtain', 4.2, 4.6, 0.92, 0.56, ('lm_grey', 0.25), 0.2, parapet=1.2)
N = Side((55, 19.4), (-56, 19.4))
m = N.long * 0.5
N.box('lm_blue', m - 9, m + 9, 0, 25, -2, 1.6)
N.glass(m - 8, m + 8, 0.4, 24, 6, 6, 1.7, frame='lm_white')
entry(N, m, 8, 4, 7)
tower = rect(x0 + 0.4, -9, x0 + 15, y1 - 0.4)
block(tower, 21, 28, 'lm_white', 'lm_curtain', 3.5, 3.6, 0.8, 0.66, parapet=1)
finish('lm_uib')

# ---------- аграрный университет: дворец 1950-х с колоннадой ----------
ring = outline('kaznau')
x0, y0, x1, y1 = bounds(ring)
block(ring, 0, 5, 'lm_sand', 'lm_window', 5, 4, 0.42, 0.56, ('lm_sand', 0.6), 0.3, cornice='lm_white')
block(ring, 5, 18.6, 'lm_beige', 'lm_window', 4.5, 4, 0.42, 0.62, ('lm_white', 0.6), 0.4, cornice='lm_white', parapet=1.2)
block(rect(-18, -8, 18, 16), 18.6, 25, 'lm_beige', 'lm_window', 6.4, 4, 0.4, 0.5, ('lm_white', 0.6), 0.4, cornice='lm_white')
N = Side((18, y1 - 0.5), (-14, y1 - 0.5))
portico(N, N.long / 2, 34, 8, 1.8, 17.4, 5.4, roof='lm_beige')
for u in (-62, 62):  # боковые ризалиты
    side = Side((u + 9, 12.6), (u - 9, 12.6))
    side.box('lm_beige', 0, 18, 0, 20.6, -4, 1.4)
    for i in range(3):
        side.arch(3.4 + i * 5.6, 5.8, 17, 3.4, 'lm_white', 'lm_window', 1.5, 0.4)
finish('lm_kaznau')

# ---------- педагогический университет Абая: скруглённый угол, пилястры ----------
ring = outline('kaznpu')
x0, y0, x1, y1 = bounds(ring)
block(ring, 0, 4.6, 'lm_sand', 'lm_window', 4.6, 3.6, 0.44, 0.56, None, 0.25, cornice='lm_white')
block(ring, 4.6, 17.4, 'lm_yellow', 'lm_window', 4.25, 3.6, 0.42, 0.62, ('lm_white', 0.8), 0.5, cornice='lm_white', parapet=1.1)
E = Side((x1, -4), (x1, 6.6))
E.box('lm_white', -0.6, E.long + 0.6, 0, 19.4, -2, 1.2)
E.arch(E.long / 2, 0.4, 14, 6, 'lm_sand', 'lm_curtain', 1.3, 0.7, 0.6)
S = Side((9.5, -46.6), (27, -46.6))
portico(S, S.long / 2, 17, 4, 1.2, 12.6, 3.6)
finish('lm_kaznpu')

# ---------- медицинский университет: жёлтый корпус с белым портиком на Төле би ----------
ring = outline('kaznmu')
x0, y0, x1, y1 = bounds(ring)
block(ring, 0, 13.4, 'lm_yellow', 'lm_window', 4.45, 3.4, 0.42, 0.6, ('lm_white', 0.5), 0.35, cornice='lm_white')
N = Side((9.5, y1 - 4.4), (-9.5, y1 - 4.4))
portico(N, N.long / 2, 19, 6, 1.4, 12.2, 4.2)
S = Side((-10, y0), (10, y0))
S.box('lm_white', 0, 20, 0, 15.4, -1, 0.9)
for i in range(3):
    S.arch(4 + i * 6, 0.6, 12, 3.6, 'lm_sand', 'lm_window', 1.0, 0.4)
finish('lm_kaznmu')

# ---------- КИМЭП (бывшая партшкола, 1954): угловая лоджия в три этажа с арками ----------
ring = outline('kimep')
x0, y0, x1, y1 = bounds(ring)
block(ring, 0, 5.2, 'lm_sand', 'lm_window', 5.2, 4, 0.44, 0.6, ('lm_sand', 0.7), 0.3, cornice='lm_white')
block(ring, 5.2, 18.8, 'lm_beige', 'lm_window', 4.5, 4, 0.42, 0.6, ('lm_white', 0.4), 0.3, cornice='lm_white', parapet=1.2)
north = sorted((Side(p, q) for p, q in pairs(ring) if p[0] > q[0]), key=lambda s: -s.long)[0]
east = sorted((Side(p, q) for p, q in pairs(ring) if p[1] < q[1]), key=lambda s: -s.long)[0]
for side, a in ((north, 0), (east, max(0, east.long - 27))):
    side.box('lm_white', a, a + 27, 0, 21.8, -1.4, 0.8)
    for i in range(4):
        u = a + 3.6 + i * 6.6
        side.arch(u, 5.6, 19.4, 4.8, 'lm_sand', 'lm_curtain', 0.9, 0.6, 0.9)
        side.box('lm_white', u - 2.3, u + 2.3, 5.4, 6.4, 0.8, 1.5)
        side.arch(u, 0.4, 4.6, 3.0, 'lm_sand', 'lm_curtain', 0.9, 0.3)
    side.box('lm_white', a - 0.6, a + 27.6, 21.8, 22.8, -2, 1.6)
finish('lm_kimep')

# ---------- технологический университет: высокая пластина ----------
ring = outline('atu')
x0, y0, x1, y1 = bounds(ring)
block(grow(ring, 2.5), 0, 5, 'lm_granite', 'lm_curtain', 5, 4, 0.86, 0.8, parapet=0.6)
block(ring, 5, 42.4, 'lm_white', 'lm_window', 3.4, 3.2, 0.74, 0.56, ('lm_blue', 0.3), 0.3, parapet=1.6)
for x, s in ((x0, -1), (x1, 1)):
    side = Side((x, y1), (x, y0)) if s < 0 else Side((x, y0), (x, y1))
    side.box('lm_blue', side.long / 2 - 2, side.long / 2 + 2, 5, 45, -1, 0.5)
block(rect(-9, -6, 9, 6), 42.4, 47, 'lm_white', None)
S = Side((x0 - 2.5, y0 - 2.5), (x1 + 2.5, y0 - 2.5))
entry(S, S.long / 2, 12, 4.4, 6)
finish('lm_atu')

# ---------- транспортный университет: строгий корпус с пилонами ----------
ring = outline('alt')
block(ring, 0, 5, 'lm_granite', 'lm_window', 5, 4, 0.5, 0.6, ('lm_granite', 0.7), 0.3, cornice='lm_white')
block(ring, 5, 18.8, 'lm_sand', 'lm_window', 4.6, 4, 0.48, 0.66, ('lm_white', 0.9), 0.6, cornice='lm_white', parapet=1.2)
best = max(pairs(ring), key=lambda e: math.dist(*e))
S = Side(*best)
portico(S, S.long / 2, min(26, S.long * 0.5), 6, 1.4, 16.6, 4.6, roof='lm_sand')
finish('lm_alt')

# ---------- архитектурно-строительная академия: длинная белая линия с галереей ----------
T = 16
ring = outline('kazgasa', T)
block(ring, 0, 4.6, 'lm_dark', 'lm_curtain', 4.6, 3.8, 0.88, 0.8, parapet=0)
block(ring, 4.6, 23.4, 'lm_white', 'lm_window', 3.75, 3.4, 0.8, 0.52, ('lm_white', 0.35), 0.8, parapet=1.4)
for p, q in pairs(ring):
    side = Side(p, q)
    if side.long > 60:
        m = side.long / 2
        for u in (m - 38, m + 38):
            side.box('lm_concrete', u - 3.4, u + 3.4, 0, 27.5, -4, 1.6)
        side.box('lm_red', m - 9, m + 9, 0, 25.4, -2, 1.4)
        side.glass(m - 7.4, m + 7.4, 0.4, 24, 6, 6, 1.5, frame='lm_white')
        side.box('lm_white', m - 9, m + 9, 4.4, 5.2, 1.4, 7)
finish('lm_kazgasa', T)

# ---------- академия спорта: парадный портик и фигуры атлетов ----------
ring = outline('sport_academy')
x0, y0, x1, y1 = bounds(ring)
block(ring, 0, 16, 'lm_beige', 'lm_window', 4, 3.8, 0.46, 0.6, ('lm_white', 0.6), 0.4, cornice='lm_white')
block(rect(-36, -4, 42, 32), 16, 22, 'lm_concrete', 'lm_curtain', 6, 5, 0.8, 0.5, ('lm_white', 0.6), 0.5)
S = Side((-34, y0 + 0.4), (54, y0 + 0.4))
portico(S, S.long / 2, 30, 8, 1.6, 14.6, 4.8, roof='lm_beige')
for u in (12, S.long - 12):  # атлеты с диском и копьём
    x, y, _ = S.at(u, 0, 5)
    rbox('lm_granite', (2.4, 2.4, 2.4), (x, y, 1.2), 0.08)
    for s in (-1, 1):
        tube('lm_sand', [(x + s * 0.55, y, 2.4), (x + s * 0.3, y, 4), (x + s * 0.2, y, 4.9)], (0.2, 0.3), 7, 2)
    lathe('lm_sand', [(0.36, 0), (0.42, 0.5), (0.6, 1.5), (0.5, 1.9), (0.17, 2.05), (0.17, 2.25), (0.3, 2.45), (0.3, 2.7), (0, 2.95)], (x, y, 4.8), 10)
    tube('lm_sand', [(x - 0.5, y, 6.5), (x - 1.2, y, 6.9), (x - 1.2, y, 8)], (0.2, 0.12), 6, 2)
    tube('lm_sand', [(x + 0.5, y, 6.5), (x + 1.1, y - 0.2, 5.8), (x + 1.4, y - 0.4, 6.3)], (0.2, 0.12), 6, 2)
    if u < 20:
        rbox('lm_gold', (0.9, 0.18, 0.9), (x - 1.2, y, 8.3), 0.08, 2)
    else:
        tube('lm_gold', [(x - 3.4, y, 7.2), (x + 1.6, y, 8.9)], 0.05, 5, 1)
finish('lm_sport_academy')

# ---------- университет Абылай хана: восьмиэтажная пластина ----------
ring = outline('ablaikhan')
x0, y0, x1, y1 = bounds(ring)
block(ring, 0, 4.6, 'lm_granite', 'lm_curtain', 4.6, 3.8, 0.7, 0.7, parapet=0)
block(ring, 4.6, 29.4, 'lm_beige', 'lm_window', 3.54, 3.3, 0.66, 0.56, ('lm_white', 0.5), 0.5, cornice='lm_white')
E = Side((3.6, -48), (3.6, 44))
m = E.long / 2
E.box('lm_white', m - 9, m + 9, 0, 32.4, -3, 1.4)
E.glass(m - 7.6, m + 7.6, 0.4, 31, 6, 9, 1.5, frame='lm_dark')
entry(E, m, 12, 4.2, 7)
finish('lm_ablaikhan')

# ---------- Казахстанско-немецкий университет: небольшой дом с аркой ----------
ring = outline('dku')
x0, y0, x1, y1 = bounds(ring)
block(ring, 0, 13.4, 'lm_yellow', 'lm_window', 4.4, 3.2, 0.44, 0.6, ('lm_white', 0.35), 0.25, cornice='lm_white', parapet=0)
for p, q in (((x0 - 0.5, y0 - 0.5), (x1 + 0.5, y0 - 0.5)), ((x1 + 0.5, y1 + 0.5), (x0 - 0.5, y1 + 0.5))):
    Side(p, q).shape('lm_yellow', [(0, 13.4), (math.dist(p, q), 13.4), (math.dist(p, q) / 2, 18.4)], -0.6, -0.4)
quad('lm_red', (x0 - 0.8, y0 - 0.6, 13.3), (0, y0 - 0.6, 18.5), (0, y1 + 0.6, 18.5), (x0 - 0.8, y1 + 0.6, 13.3))
quad('lm_red', (0, y0 - 0.6, 18.5), (x1 + 0.8, y0 - 0.6, 13.3), (x1 + 0.8, y1 + 0.6, 13.3), (0, y1 + 0.6, 18.5))
E = Side((x1, y0 + 1), (x1, y1 - 1))
m = E.long / 2
E.box('lm_white', m - 5, m + 5, 0, 15, -1, 1)
E.arch(m, 0.6, 11.4, 5.4, 'lm_sand', 'lm_curtain', 1.05, 0.6, 0.5)
finish('lm_dku')

# ---------- Каспийский университет: полукруглый стеклянный фасад ----------
ring = outline('caspian')
block(ring, 0, 5, 'lm_granite', 'lm_curtain', 5, 3.6, 0.88, 0.8, parapet=0)
block(ring, 5, 26, 'lm_sand', 'lm_curtain', 4.2, 3.2, 0.9, 0.72, ('lm_white', 0.35), 0.35, cornice='lm_white')
block(grow(ring, -8), 26, 30.4, 'lm_grey', 'lm_curtain', 4.4, 3.2, 0.9, 0.7)
finish('lm_caspian')

# ---------- AlmaU: светлый куб с красным углом ----------
ring = outline('almau')
x0, y0, x1, y1 = bounds(ring)
block(ring, 0, 5, 'lm_dark', 'lm_curtain', 5, 4.2, 0.92, 0.84, parapet=0)
block(grow(ring, 0.8), 5, 21, 'lm_white', 'lm_curtain', 4, 3.2, 0.5, 0.8, ('lm_grey', 0.3), 0.3, parapet=1.2)
E = Side((x1 + 0.8, y0), (x1 + 0.8, y1))
E.box('lm_red', E.long - 16, E.long - 1, 0, 24, -14, 0.8)
E.glass(E.long - 14.4, E.long - 2.6, 0.4, 22.4, 5, 5, 0.9, frame='lm_white')
entry(E, E.long / 2 - 5, 12, 4.6, 5.4)
finish('lm_almau')

# ---------- университет «Нұр-Мүбарак»: стрельчатые арки и бирюзовый купол ----------
ring = outline('nurmubarak')
block(ring, 0, 17.4, 'lm_white', 'lm_window', 4.3, 3.6, 0.42, 0.6, ('lm_sand', 0.4), 0.3, parapet=1.4)
for p, q in pairs(ring):
    side = Side(p, q)
    if side.long > 9:
        n = round(side.long / 5.2)
        for i in range(n):
            side.arch(side.long * (i + 0.5) / n, 0.5, 15.6, 3.6, 'lm_sand', 'lm_curtain', 0.45, 0.4, 0.8)
block(oval(9.4, 9.4, 2, 24, 0, -4), 17.4, 22.4, 'lm_white', 'lm_window', 5, 2.6, 0.5, 0.66, ('lm_sand', 0.3), 0.25, cornice='lm_gold')
dome('lm_turquoise', 0, -4, 22.6, 9.2, 8.4, 'lm_gold')
tube('lm_gold', [(0, -4, 31), (0, -4, 34.4)], (0.16, 0.05), 6, 1)
for x in (-13, 13):  # два небольших минарета
    lathe('lm_white', [(1.7, 0), (1.5, 24), (2.2, 25), (2.2, 25.8), (1.3, 25.8), (1.3, 29)], (x, 4, 0), 16)
    dome('lm_turquoise', x, 4, 29, 1.5, 2.6, 'lm_gold')
finish('lm_nurmubarak')

# ---------- Уйгурский театр: скруглённый угол с колоннами ----------
ring = outline('uyghur')
block(ring, 0, 12.4, 'lm_beige', 'lm_window', 6.2, 3.8, 0.42, 0.64, ('lm_white', 0.6), 0.4, cornice='lm_white')
block([(-6, -14), (16, -24), (18, 10), (-1, 10)], 12.4, 18.4, 'lm_beige', None, cornice='lm_white')
corner = Side((6, -31.4), (18, -20))
m = corner.long / 2
corner.columns(m - 8, m + 8, 6, 1, 11, 0.6, 3)
corner.box('lm_white', m - 9.4, m + 9.4, 11, 14, -4, 4.2)
corner.box('lm_granite', m - 10, m + 10, 0, 1, -2, 5.4)
for i in range(5):
    corner.arch(m - 6.4 + i * 3.2, 1.2, 9.4, 2.1, 'lm_turquoise', 'lm_curtain', 0.5, 0.3, 0.8)
corner.sign('ҰЙҒЫР ТЕАТРЫ', 'lm_gold', m, 12.5, 1.5, 4.25)
finish('lm_uyghur')

# ---------- Немецкий театр: тёмный куб со светлой рамой ----------
T = -17
ring = outline('german_theatre', T)
x0, y0, x1, y1 = bounds(ring)
block(ring, 0, 13, 'lm_grey', None, parapet=1)
for side in sides(x0, y0, x1, y1)[1:3]:
    side.box('lm_white', 0, side.long, 4.6, 15, 0, 1.6)
    side.glass(1.6, side.long - 1.6, 0.4, 13.4, 9, 4, 1.7, frame='lm_dark')
    side.sign('НЕМІС ТЕАТРЫ', 'lm_gold', side.long / 2, 14.2, 1.1, 1.7)
block(rect(x0 + 5, y0 + 4, x1 - 7, y1 - 8), 13, 18, 'lm_dark', None)
finish('lm_german_theatre', T)

# ---------- «Самал Тауэрс»: трёхлучевая башня ----------
ring = outline('samal_towers')
block(grow(ring, 3), 0, 6, 'lm_granite', 'lm_curtain', 6, 4, 0.88, 0.8, parapet=0.6)
block(ring, 6, 72, 'lm_white', 'lm_curtain', 3.3, 3.2, 0.84, 0.6, ('lm_white', 0.3), 0.35, parapet=1.6)
block(oval(9, 9, 2, 6), 72, 79, 'lm_white', 'lm_curtain', 7, 4, 0.8, 0.7)
finish('lm_samal_towers')

# ---------- «Атакент»: выставочные залы ----------
ring = outline('atakent')
x0, y0, x1, y1 = bounds(ring)
block(ring, 0, 6.4, 'lm_dark', 'lm_curtain', 6.4, 5, 0.92, 0.84, parapet=0)
block(grow(ring, 1.4), 6.4, 15, 'lm_white', None, parapet=1)
N = Side((78, y1 + 1.4), (-110, y1 + 1.4))
for i in range(12):  # треугольные фонари по фасаду
    u = 10 + i * 15.4
    N.shape('lm_curtain', [(u - 5, 8), (u + 5, 8), (u, 14)], 0, 0.3)
    N.shape(('lm_green', 'lm_gold', 'lm_blue')[i % 3], [(u + 7.7, 8.4), (u + 11.7, 14), (u + 3.7, 14)], 0, 0.15)
N.box('lm_white', 80, 110, 0, 19, -3, 3)
N.glass(82, 108, 0.4, 17.4, 12, 4, 3.1, frame='lm_dark')
N.sign('АТАКЕНТ', 'lm_sign_red', 95, 21, 3.2, 1, 0.3)
finish('lm_atakent')

# ---------- аэровокзал: лёгкий стеклянный зал под широкой плитой ----------
ring = outline('aerovokzal')
x0, y0, x1, y1 = bounds(ring)
block(ring, 0, 9.4, 'lm_white', 'lm_curtain', 4.7, 3.4, 0.92, 0.82, ('lm_white', 0.25), 0.4, parapet=0)
block(rect(x0 - 3.5, y0 - 4, x1 + 3.5, y1 + 4), 9.4, 10.6, 'lm_white', None, parapet=0.3)
for side in (sides(x0, y0, x1, y1)[0], sides(x0, y0, x1, y1)[2]):
    for i in range(9):
        u = 1 + i * (side.long - 2) / 8
        side.shape('lm_white', [(u - 0.35, 0), (u + 0.35, 0), (u + 1.5, 9.4), (u - 1.5, 9.4)], 2.4, 2.9)
S = sides(x0, y0, x1, y1)[0]
S.sign('ӘУЕВОКЗАЛ', 'lm_sign_blue', S.long / 2, 12.4, 2.4, 1, 0.25)
finish('lm_aerovokzal')

# ---------- гостиница у Бөгенбай батыра: нарядная классика ----------
ring = outline('tienshan')
x0, y0, x1, y1 = bounds(ring)
block(ring, 0, 5, 'lm_sand', 'lm_window', 5, 3.8, 0.46, 0.6, ('lm_sand', 0.6), 0.25, cornice='lm_white')
block(ring, 5, 14.2, 'lm_yellow', 'lm_window', 4.6, 3.8, 0.42, 0.64, ('lm_white', 0.5), 0.35, cornice='lm_white', parapet=1.2)
S = Side((-28, -26.6), (16, -26.6))
portico(S, S.long / 2, 24, 6, 1.2, 13.4, 4.4)
for x in (-53, 38):
    dome('lm_green', x, -22, 15, 5.4, 5, 'lm_gold')
finish('lm_tienshan')

# ---------- «Ритц-Палас»: камень, арки и стеклянные фонари ----------
ring = outline('ritz')
x0, y0, x1, y1 = bounds(ring)
block(ring, 0, 6, 'lm_granite', 'lm_curtain', 6, 5, 0.84, 0.76, ('lm_sand', 0.8), 0.5, parapet=0, cornice='lm_white')
block(ring, 6, 21, 'lm_beige', 'lm_curtain', 5, 5, 0.56, 0.62, ('lm_sand', 0.8), 0.6, cornice='lm_white', parapet=1.2)
N = Side((38, y1 - 0.6), (-30, y1 - 0.6))
m = N.long / 2
N.box('lm_sand', m - 13, m + 13, 0, 25, -4, 2)
N.arch(m, 0.6, 23, 17, 'lm_white', 'lm_curtain', 2.1, 1, 0.5)
for u in (m - 25, m + 25):
    for z in (6.8, 11.8):
        N.arch(u, z, z + 4, 3.4, 'lm_white', 'lm_curtain', 0.7, 0.3)
dome('lm_curtain', 5, 4, 21, 13, 7, 'lm_white')
finish('lm_ritz')

# ---------- «Новотель»: десять этажей уголком ----------
ring = outline('novotel')
block(ring, 0, 5.4, 'lm_granite', 'lm_curtain', 5.4, 4, 0.86, 0.8, parapet=0)
block(ring, 5.4, 35, 'lm_beige', 'lm_window', 3.28, 3.6, 0.52, 0.6, ('lm_brown', 0.5), 0.25, parapet=1.4)
W = Side((-20, 20), (-20, -14))
W.box('lm_blue', 9, 16, 0, 39, -4, 1)
W.glass(9.6, 15.4, 5.4, 38, 2, 10, 1.1, frame='lm_white')
W.box('lm_white', 4, 22, 4.6, 5.5, 0, 6)
finish('lm_novotel')

# ---------- Софийский собор: белые стены и синие главы ----------
T = 8
ring = outline('sofia', T)
block(ring, 0, 10, 'lm_white', 'lm_window', 10, 3.6, 0.34, 0.56, ('lm_white', 0.5), 0.35, cornice='lm_gold', roof='lm_blue')
block(rect(-6, -7, 10, 7), 10, 15.4, 'lm_white', 'lm_window', 5.4, 3.2, 0.36, 0.6, ('lm_white', 0.45), 0.3, cornice='lm_gold', roof='lm_blue')
block(oval(4, 4, 2, 12, 2), 15.4, 21, 'lm_white', 'lm_window', 5.6, 2, 0.4, 0.66, ('lm_white', 0.3), 0.2, cornice='lm_gold', roof='lm_blue')
onion('lm_blue', 2, 0, 21.4, 4)
for x in (-4, 8):
    for y in (-5, 5):
        block(oval(1.4, 1.4, 2, 8, x, y), 15.4, 18.4, 'lm_white', 'lm_window', 3, 1.1, 0.4, 0.6, None, 0.1, cornice='lm_gold')
        onion('lm_blue', x, y, 18.8, 1.5)
block(rect(-22, -4, -14, 4), 10, 17, 'lm_white', 'lm_window', 7, 2.6, 0.4, 0.6, ('lm_white', 0.4), 0.3, cornice='lm_gold')
block(oval(2.9, 2.9, 2, 8, -18), 17, 24, 'lm_white', 'lm_window', 7, 2.2, 0.5, 0.7, ('lm_white', 0.3), 0.2, cornice='lm_gold')
onion('lm_gold', -18, 0, 24.4, 2.8)
steps(-27, -4, -22, 4, 4, 1.2)
finish('lm_sofia', T)

# ---------- Дом связи: конструктивизм 1930-х, угловая башня с часами ----------
ring = outline('telecom')
x0, y0, x1, y1 = bounds(ring)
block(ring, 0, 17, 'lm_concrete', 'lm_window', 4.25, 3.6, 0.74, 0.6, ('lm_white', 0.7), 0.6, parapet=1.2)
block(rect(2, 12, 17, 30), 17, 27, 'lm_white', 'lm_window', 5, 3.4, 0.6, 0.6, ('lm_white', 0.6), 0.5, parapet=1)
for side in sides(2, 12, 17, 30):
    m = side.long / 2
    side.box('lm_dark', m - 2.4, m + 2.4, 21.4, 26.2, 0.5, 0.75)
    side.box('lm_sign', m - 0.12, m + 0.12, 23.8, 25.8, 0.75, 0.85)
    side.box('lm_sign', m - 0.1, m + 1.4, 23.7, 23.92, 0.75, 0.85)
tube('lm_red', [(9.5, 21, 27), (9.5, 21, 48)], (0.5, 0.1), 6, 1)
E = Side((10, y0), (10, 10))
entry(E, E.long / 2, 12, 13, 5.5)
finish('lm_telecom')

# ---------- торговые центры ----------
T = 18
ring = outline('asia_park', T)
block(ring, 0, 6, 'lm_dark', 'lm_curtain', 6, 5, 0.9, 0.84, parapet=0)
block(grow(ring, 1), 6, 18, 'lm_sand', None, parapet=1.2)
for p, q in pairs(grow(ring, 1)):
    side = Side(p, q)
    if side.long > 30:
        side.glass(side.long * 0.36, side.long * 0.64, 0.4, 20, 9, 5, 0.6, frame='lm_white')
        side.box('lm_red', side.long * 0.36 - 1, side.long * 0.64 + 1, 20, 21.4, -2, 1.4)
        for i in range(5):
            for u in (side.long * 0.03 + i * side.long * 0.062, side.long * 0.68 + i * side.long * 0.062):
                side.panel(('lm_red', 'lm_gold')[i % 2], u, u + side.long * 0.03, 8, 16, 0.06)
finish('lm_asia_park', T)

T = 19
ring = outline('sputnik', T)
x0, y0, x1, y1 = bounds(ring)
block(ring, 0, 6, 'lm_dark', 'lm_curtain', 6, 5, 0.9, 0.84, parapet=0)
block(grow(ring, 1), 6, 19, 'lm_grey', 'lm_curtain', 6.5, 9, 0.5, 0.5, ('lm_white', 0.4), 0.3, parapet=1.2)
for side in sides(x0 - 1, y0 - 1, x1 + 1, y1 + 1)[1::2]:
    m = side.long / 2
    side.glass(m - 13, m + 13, 0.4, 22, 12, 6, 0.6, frame='lm_white')
    side.sign('СПУТНИК', 'lm_sign_red', m, 24, 3.2, 0.2, 0.3)
tube('lm_grey', [(0, 0, 19), (0, 0, 27)], 0.3, 6, 1)  # спутник на крыше
lathe('lm_gold', [(0, 0), (1.6, 0.7), (2.3, 2.3), (1.6, 3.9), (0, 4.6)], (0, 0, 27), 16)
for a in range(4):
    t = a * math.pi / 2 + 0.6
    tube('lm_grey', [(math.cos(t) * 1.6, math.sin(t) * 1.6, 28.6), (math.cos(t) * 8, math.sin(t) * 8, 25)], (0.1, 0.04), 5, 1)
finish('lm_sputnik', T)

T = 11
ring = outline('almaty_mall', T)
x0, y0, x1, y1 = bounds(ring)
block(ring, 0, 6, 'lm_dark', 'lm_curtain', 6, 5, 0.9, 0.84, parapet=0)
block(grow(ring, 1), 6, 18, 'lm_beige', 'lm_bronze', 6, 8, 0.4, 0.5, ('lm_sand', 0.6), 0.4, parapet=1.2)
S = Side((-20, y0 - 1), (25, y0 - 1))
m = S.long / 2
S.box('lm_white', m - 15, m + 15, 0, 23, -3, 2)
S.glass(m - 13.6, m + 13.6, 0.4, 21.4, 12, 5, 2.1, frame='lm_dark')
S.box('lm_red', m - 15.4, m + 15.4, 23, 24, -3, 2.6)
finish('lm_almaty_mall', T)
