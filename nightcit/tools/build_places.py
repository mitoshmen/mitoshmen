"""Известные здания Алматы, часть 2 (как запускать — в build_landmarks.py).
Контуры настоящие (tools/landmarks.json), фасады собраны по фотографиям и описаниям; чего в источниках не видно, сделано приблизительно."""
import math
import random

import bpy  # noqa: F401  (подключает mathutils)

from kit3d import ball, lathe, rbox, tube
from landmark_kit import Side, block, bounds, cap, columns, dome, finish, gable, grow, onion, outline, oval, quad, rect, row, sides, slab, steps

random.seed(11)


def ornament(side, material, u0, u1, z, size=1.2, o=0.5):
    """Полоса «қошқар мүйіз»: пары завитков."""
    n = max(1, int((u1 - u0) / (size * 2.6)))
    for i in range(n):
        u = u0 + (i + 0.5) * (u1 - u0) / n
        for s in (-1, 1):
            tube(material, [side.at(u, z - size * 0.6, o), side.at(u + s * size * 0.45, z + size * 0.3, o), side.at(u + s * size * 0.95, z + size * 0.35, o), side.at(u + s * size * 0.9, z - size * 0.2, o), side.at(u + s * size * 0.6, z - size * 0.1, o)], size * 0.09, 4, 3)


# ---------- ЦУМ: ребристый куб над витринами ----------
ring = outline('tsum')
x0, y0, x1, y1 = bounds(ring)
block(ring, 0, 5.4, 'lm_granite', 'lm_curtain', 5.4, 4.2, 0.9, 0.84, ('lm_dark', 0.35), 0.3, parapet=0)
block(grow(ring, 1.6), 5.4, 6.4, 'lm_white', None, parapet=0, roof='lm_white')
block(grow(ring, -0.8), 6.4, 25, 'lm_white', 'lm_curtain', 4.65, 2.6, 0.62, 0.9, ('lm_white', 0.5), 1.3, parapet=1.6)
block(grow(ring, 0.9), 24.4, 26.6, 'lm_white', None, parapet=0)
S, E, N, W = sides(x0, y0, x1, y1)
for side in (S, W):
    m = side.long / 2
    side.box('lm_dark', m - 11, m + 11, 5.2, 6.2, 0, 5)
    side.glass(m - 9, m + 9, 0.3, 5.0, 6, 1, 0.5)
    side.box('lm_grey', m - 9, m + 9, 26.6, 27.2, -1.2, -0.6)
    side.sign('ЦУМ', 'lm_sign_red', m, 30, 6.4, -0.8, 0.4)
finish('lm_tsum')

# ---------- Көк Базар: широкая бетонная крыша над цветными витражами ----------
ring = outline('bazaar')
x0, y0, x1, y1 = bounds(ring)
block(ring, 0, 6, 'lm_concrete', 'lm_window', 6, 4.6, 0.7, 0.7, ('lm_white', 0.6), 0.6)
hall = rect(-58, -52, 60, 30)
block(hall, 6, 15, 'lm_white', None, parapet=0)
block(grow(hall, 3.4), 15, 18.4, 'lm_white', None, parapet=0.6)
for side in sides(-58, -52, 60, 30):
    n = int(side.long / 5.9)
    for i in range(n):
        a, b = side.long * i / n, side.long * (i + 1) / n
        for k in range(3):
            side.panel(('lm_curtain', 'lm_green', 'lm_gold', 'lm_curtain', 'lm_blue')[(i * 2 + k) % 5], a + 0.5, b - 0.5, 7.2 + k * 2.4, 9.4 + k * 2.4, 0.1, random.random())
    side.fins('lm_white', 0, side.long, 6, 15, n + 1, 0.6, 0, 3.0)
for i in range(4):
    for k in range(3):
        x, y = -40 + i * 27, -36 + k * 25
        lathe('lm_white', [(6.4, 18.4), (6.2, 19.4), (0.6, 22.6), (0, 22.8)], (x, y, 0), 4)
for side in (sides(-58, -52, 60, 30)[0], sides(x0, y0, x1, y1)[2]):
    m = side.long / 2
    z, o = (16.7, 3.9) if side.long < 120 else (8.4, 0.6)
    side.sign('КӨК БАЗАР', 'lm_green', m, z, 3.0, o, 0.25)
finish('lm_bazaar')

# ---------- кинотеатр «Арман»: стеклянное фойе между глухими стенами с рельефами ----------
ring = outline('arman')
x0, y0, x1, y1 = bounds(ring)
block(ring, 0, 4.4, 'lm_granite', 'lm_curtain', 4.4, 4, 0.86, 0.8, parapet=0)
block(rect(x0 - 1.2, y0 - 1.2, x1 + 0.6, y1 + 0.6), 4.4, 15.5, 'lm_white', None, parapet=0.8)
W = Side((x0 - 1.2, y1 + 0.6), (x0 - 1.2, y0 - 1.2))
S = Side((x0 - 0.6, y0 - 1.2), (x1 + 0.6, y0 - 1.2))
L = W.long
W.glass(L * 0.32, L * 0.68, 0.4, 13.8, 10, 4, 0.3, frame='lm_dark')
for a, b in ((1.2, L * 0.3), (L * 0.7, L - 1.2)):  # рельефы на белых стенах
    for i in range(26):
        u, z, r = random.uniform(a + 1.4, b - 1.4), random.uniform(6, 14), random.uniform(0.5, 1.5)
        if i % 3 == 0:
            tube('lm_sand', [W.at(u + math.cos(t) * r, z + math.sin(t) * r * 0.7, 0.12) for t in (k / 8 * 2 * math.pi for k in range(9))], 0.12, 4, 1)
        elif i % 3 == 1:
            tube('lm_sand', [W.at(u - r, z - r * 0.6, 0.1), W.at(u, z + r * 0.4, 0.14), W.at(u + r, z + r * 0.8, 0.1)], 0.13, 4, 2)
        else:
            W.box('lm_sand', u - 0.14, u + 0.14, max(5.2, z - r), min(14.6, z + r), 0, 0.2)
S.glass(S.long * 0.62, S.long - 2, 5.4, 13.6, 8, 3, 0.2, frame='lm_dark')
W.box('lm_dark', L * 0.3, L * 0.7, 4.2, 4.9, 0, 4)
W.sign('АРМАН', 'lm_sign_red', L / 2, 18.4, 3.6, -1.5, 0.3)
W.box('lm_grey', L * 0.34, L * 0.66, 16.2, 16.6, -1.8, -1.2)
finish('lm_arman')

# ---------- театр имени Лермонтова: светлый куб, высокий портал ----------
ring = outline('lermontov')
x0, y0, x1, y1 = bounds(ring)
block(ring, 0, 13, 'lm_sand', 'lm_window', 6.2, 5.2, 0.36, 0.7, ('lm_beige', 1.0), 0.5, cornice='lm_beige')
block(rect(x0 + 13, y0 + 16, x1 - 13, y1 - 8), 13, 24, 'lm_beige', None, cornice='lm_white')
S = sides(x0, y0, x1, y1)[0]
m = S.long / 2
S.box('lm_beige', m - 22, m + 22, 13.2, 17, -3, 6)
S.glass(m - 19, m + 19, 1.4, 13, 12, 3, 0.4, frame='lm_dark')
S.columns(m - 20, m + 20, 8, 1.2, 13.2, 0.85, 4.6, 'lm_beige')
S.sign('ТЕАТР ЛЕРМОНТОВА', 'lm_gold', m, 15.2, 1.9, 6.15, 0.12)
for i in range(4):
    S.box('lm_granite', m - 25 + i * 0.7, m + 25 - i * 0.7, i * 0.3, i * 0.3 + 0.3, 0, 10 - i * 0.9)
finish('lm_lermontov')

# ---------- Резиденция Президента: белый камень, синее стекло и купол ----------
ring = outline('residence')
x0, y0, x1, y1 = bounds(ring)
block(ring, 0, 15, 'lm_white', 'lm_curtain', 4.8, 4.2, 0.6, 0.72, ('lm_white', 0.8), 0.7, cornice='lm_sand')
block(grow(ring, -9), 15, 20, 'lm_white', 'lm_curtain', 5, 3.8, 0.66, 0.7, ('lm_white', 0.6), 0.5, cornice='lm_sand')
block(oval(13, 13, 2, 32), 20, 25, 'lm_white', 'lm_curtain', 5, 2.6, 0.6, 0.76, ('lm_white', 0.5), 0.5, parapet=0, cornice='lm_gold')
dome('lm_blue', 0, 0, 25.4, 12.6, 9.6, 'lm_gold')
tube('lm_gold', [(0, 0, 35), (0, 0, 46)], (0.24, 0.07), 8, 1)
quad('lm_blue', (0.1, 0, 43), (4.6, 0, 43), (4.6, 0, 45.6), (0.1, 0, 45.6))
quad('lm_blue', (4.6, 0, 43), (0.1, 0, 43), (0.1, 0, 45.6), (4.6, 0, 45.6))
for side in sides(x0, y0, x1, y1)[::2]:
    m = side.long / 2
    side.columns(m - 15, m + 15, 6, 0.8, 13.4, 0.8, 4.4)
    side.box('lm_white', m - 17.4, m + 17.4, 13.4, 16.4, -1, 6)
    side.box('lm_granite', m - 19, m + 19, 0, 0.8, 0, 8)
finish('lm_residence')

# ---------- филармония имени Жамбыла: жёлтый дом с колоннадой ----------
ring = outline('philharmonic')
block(ring, 0, 13, 'lm_yellow', 'lm_window', 4.3, 3.8, 0.4, 0.62, ('lm_white', 0.5), 0.3, cornice='lm_white')
block(rect(-4, -18, 28, 22), 13, 19, 'lm_yellow', None, cornice='lm_white')
x0, y0, x1, y1 = bounds(ring)
S = Side((-9, y0), (31, y0))
S.columns(4, S.long - 4, 8, 1.4, 11.6, 0.8, 4)
S.box('lm_white', 1.6, S.long - 1.6, 11.6, 14, -1, 5.6)
S.shape('lm_yellow', [(1.6, 14), (S.long - 1.6, 14), (S.long / 2, 19.4)], -2, 5.2)
S.box('lm_granite', 0, S.long, 0, 1.4, 0, 7)
for i in range(5):
    S.arch(6 + i * 7, 1.6, 9.6, 3.2)
finish('lm_philharmonic')

# ---------- гостиница у Сейфуллина: девять этажей, скруглённые углы ----------
ring = outline('rixos')
x0, y0, x1, y1 = bounds(ring)
block(ring, 0, 8.6, 'lm_sand', 'lm_curtain', 4.3, 3.8, 0.7, 0.76, ('lm_white', 0.6), 0.5, cornice='lm_white')
block(grow(ring, -5), 8.6, 33, 'lm_beige', 'lm_window', 3.45, 3.3, 0.5, 0.66, ('lm_sand', 0.7), 0.35, cornice='lm_white')
block(grow(ring, -7.5), 33, 38, 'lm_brown', 'lm_window', 5, 4.2, 0.36, 0.5, parapet=0, top_ring=grow(ring, -12))
S = sides(x0, y0, x1, y1)[0]
m = S.long / 2
S.glass(m - 7, m + 7, 9, 33, 5, 7, -2.6, frame='lm_white')
S.box('lm_white', m - 10, m + 10, 5, 6, 0, 8)
for u in (m - 9, m + 9):
    S.box('lm_white', u - 0.5, u + 0.5, 0, 5, 6.4, 7.4)
finish('lm_rixos')

# ---------- телецентр: ступенчатая пирамида с арками ----------
ring = outline('tvstudio')
x0, y0, x1, y1 = bounds(ring)
block(rect(x0 + 1, y0 + 1, x1 - 1, y1 - 1), 0, 8, 'lm_white', None, parapet=0.8)
for k in range(6):
    d = 1 + k * 5.4
    z = 8 + k * 5.6
    block(rect(x0 + d, y0 + 6 + k * 1.6, x1 - d, y1 - 1 - k * 1.6), z if k else 0, z + 5.6, 'lm_white', 'lm_window' if k else None, 5.6, 4.2, 0.42, 0.6, ('lm_white', 0.7), 0.5, parapet=1)
N, S = Side((x1 - 1, y1 - 1), (x0 + 1, y1 - 1)), Side((x0 + 1, y0 + 1), (x1 - 1, y0 + 1))
for side in (N, S):
    n = 11
    for i in range(n):
        u = side.long * (i + 0.5) / n
        side.arch(u, 0.4, 7.4, 4.6, point=0.5, pane='lm_curtain', rim=0.6, o=0.4)
m = N.long / 2
N.shape('lm_sand', [(m - 8, 8), (m + 8, 8), (m + 8, 30), (m, 41), (m - 8, 30)], -14, -1)
N.arch(m, 9, 33, 9, 'lm_white', 'lm_curtain', -0.6, 0.6, 0.6)
tube('lm_red', [(0, -4, 40), (0, -4, 66)], (0.7, 0.15), 6, 1)
finish('lm_tvstudio')

# ---------- Национальный банк: длинный ребристый корпус ----------
ring = outline('nbank')
block(ring, 0, 4.6, 'lm_granite', 'lm_window', 4.6, 4.2, 0.6, 0.6, parapet=0)
block(grow(ring, 0.6), 4.6, 24, 'lm_beige', 'lm_bronze', 3.9, 3.0, 0.6, 0.72, ('lm_white', 0.6), 1.0, cornice='lm_white')
x0, y0, x1, y1 = bounds(ring)
E = Side((15, y0), (13, y1))
m = E.long * 0.5
E.box('lm_white', m - 15, m + 15, 0, 27, -6, 3)
E.glass(m - 12, m + 12, 0.6, 22, 8, 6, 3.1, frame='lm_dark')
E.sign('ҰЛТТЫҚ БАНК', 'lm_gold', m, 24.6, 2.6, 3.2)
finish('lm_nbank')

# ---------- Дом офицеров: высокие белые пилоны и тяжёлый аттик ----------
ring = outline('officers')
block(ring, 0, 21, 'lm_concrete', 'lm_bronze', 4.2, 4.0, 0.72, 0.76, ('lm_white', 1.0), 1.6, parapet=0)
block(grow(ring, 1.4), 21, 25, 'lm_white', None, parapet=0.4)
k = max(range(len(ring)), key=lambda i: math.dist(ring[i], ring[(i + 1) % len(ring)]) - ring[i][0] * 0.2)  # длинная сторона к мемориалу
side = Side(ring[k], ring[(k + 1) % len(ring)])
m = side.long / 2
side.box('lm_white', m - 13, m + 13, 0, 27.5, -4, 3.2)
side.arch(m, 0.4, 20, 12, 'lm_sand', 'lm_bronze', 3.3, 0.9, 0.8)
side.box('lm_granite', m - 15, m + 15, 0, 0.6, 0, 7)
finish('lm_officers')

# ---------- Центральный бассейн: ванна под складчатой крышей ----------
ring = outline('pool')
x0, y0, x1, y1 = bounds(ring)
block(ring, 0, 9, 'lm_concrete', 'lm_curtain', 9, 4.4, 0.8, 0.76, ('lm_white', 0.6), 0.7, parapet=0.6)
for i in range(7):  # складки крыши над чашей
    a, b = 2 + i * 8.4, 2 + (i + 1) * 8.4
    m = (a + b) / 2
    for p, q, zp, zq in ((a, m, 10, 15), (m, b, 15, 10)):
        quad('lm_snow', (x0 + 1, p, zp), (x1 - 3, p, zp), (x1 - 3, q, zq), (x0 + 1, q, zq))
    for x, s in ((x0 + 1, -1), (x1 - 3, 1)):
        tri = [(x, a, 9.6), (x, b, 9.6), (x, b, 10), (x, m, 15), (x, a, 10)]
        t = tri if s > 0 else tri[::-1]
        quad('lm_curtain', t[0], t[1], t[2], t[3], 0.4)
        quad('lm_curtain', t[0], t[3], t[4], t[4], 0.4)
N = Side((x1 - 3, y1), (x0 + 1, y1))
N.glass(2, N.long - 2, 0.5, 8.6, 11, 2, 0.2, frame='lm_white')
N.sign('БАССЕЙН', 'lm_sign_blue', N.long / 2, 11.4, 2.4, 0.2)
finish('lm_pool')

# ---------- «Форум»: светлые панели и стеклянный угол ----------
ring = outline('forum')
block(ring, 0, 7, 'lm_dark', 'lm_curtain', 7, 5, 0.9, 0.84, ('lm_white', 0.5), 0.4, parapet=0)
block(grow(ring, 1.2), 7, 26, 'lm_white', 'lm_curtain', 6.4, 8, 0.36, 0.34, ('lm_sand', 0.3), 0.3, parapet=1.4)
block(grow(ring, -22), 26, 31, 'lm_grey', 'lm_curtain', 5, 5, 0.8, 0.7)
finish('lm_forum')

# ---------- нижняя станция канатной дороги ----------
ring = outline('cablecar')
block(ring, 0, 5, 'lm_grey', 'lm_curtain', 5, 3.4, 0.9, 0.86, ('lm_white', 0.3), 0.3, parapet=0)
block(grow(ring, 2), 5, 6.2, 'lm_white', None, parapet=0)
block(grow(ring, -2), 6.2, 12, 'lm_grey', 'lm_curtain', 5.8, 3, 0.94, 0.9, ('lm_white', 0.2), 0.2, parapet=0, top_ring=grow(ring, 0.6))
block(grow(ring, 2.4), 12, 13, 'lm_white', None, parapet=0)
for x in (52, 128):  # опоры, канаты и кабинки в сторону горы
    for s in (-1, 1):
        tube('lm_red', [(x, s * 2.4, 0), (x, s * 0.9, 13 + x * 0.12)], (0.42, 0.26), 6, 1)
    rbox('lm_red', (0.7, 9, 0.7), (x, 0, 13 + x * 0.12), 0.05)
for s in (-1, 1):
    tube('lm_dark', [(10, s * 3.6, 10.4), (52, s * 3.6, 19.4), (128, s * 3.6, 28.6), (190, s * 3.6, 42)], 0.05, 4, 1)
for x, s, z in ((34, 1, 15.6), (86, -1, 23.5), (158, 1, 35)):
    rbox('lm_sign_red', (2.6, 2.0, 2.3), (x, s * 3.6, z - 3.2), 0.4, 2)
    rbox('lm_window', (2.64, 2.04, 0.9), (x, s * 3.6, z - 2.9), 0.2, 1)
    tube('lm_dark', [(x, s * 3.6, z - 2), (x, s * 3.6, z)], 0.07, 4, 1)
finish('lm_cablecar')

# ---------- гостиница «Алматы»: изогнутая пластина напротив оперы ----------
ring = outline('almaty_hotel')
block(ring, 0, 7.4, 'lm_granite', 'lm_curtain', 3.7, 4, 0.84, 0.72, ('lm_white', 0.4), 0.3)


def bend(t, off):  # дуга главного корпуса, вогнутая к театру
    return (-46 + 100 * t + 0.0, -31 + 21 * (2 * t - 1) ** 2 + off)


n = 14
front, back = [bend(i / n, 0) for i in range(n + 1)], [bend(i / n, 14) for i in range(n, -1, -1)]
block(front + back, 7.4, 33.4, 'lm_white', 'lm_window', 3.25, 3.4, 0.66, 0.6, parapet=1.2)
for i in range(n):
    side = Side(front[i], front[i + 1])
    for f in range(8):  # сплошные ленты балконов
        z = 7.6 + f * 3.25
        side.box('lm_white', 0, side.long, z, z + 1.0, 0.9, 1.1)
        side.box('lm_concrete', 0, side.long, z - 0.15, z, 0, 1.1)
    side.box('lm_concrete', -0.14, 0.14, 7.4, 33.4, 0, 1.1)
block([bend(0.36, 4), bend(0.64, 4), bend(0.64, 13), bend(0.36, 13)], 33.4, 37.4, 'lm_dark', None)
side = Side(bend(0.3, -0.2), bend(0.7, -0.2))
side.sign('АЛМАТЫ', 'lm_sign_red', side.long / 2, 36.6, 3.6, 0, 0.3)
side.box('lm_dark', 4, side.long - 4, 4.6, 5.3, 0, 6)
ornament(side, 'lm_gold', 6, side.long - 6, 6.6, 0.9, 0.5)
finish('lm_almaty_hotel')

# ---------- гостиница «Отырар»: длинный корпус с лоджиями и восточными арками, круглый ресторан ----------
ring = outline('otyrar')
block(ring, 0, 6.4, 'lm_white', 'lm_window', 6.4, 4, 0.5, 0.7, parapet=0.6)
slab_ring = rect(-22, -35, 64, -13)
block(slab_ring, 6.4, 29.5, 'lm_white', 'lm_bronze', 3.3, 3.6, 0.74, 0.7, ('lm_white', 0.5), 1.2, parapet=1.4)
for side in (sides(-22, -35, 64, -13)[0], sides(-22, -35, 64, -13)[2]):
    m = int(side.long / 3.6)
    for i in range(m):
        side.arch(side.long * (i + 0.5) / m, 0.4, 5.9, 2.5, point=0.7, pane='lm_curtain', rim=0.45, o=0.6)
        side.arch(side.long * (i + 0.5) / m, 27.2, 30.6, 2.6, 'lm_sand', 'lm_bronze', 1.3, 0.3, 0.7)
side = sides(-22, -35, 64, -13)[0]
side.sign('ОТЫРАР', 'lm_sign_blue', side.long / 2, 33, 3.4, -0.8, 0.3)
round_hall = oval(13, 13, 2, 24, 2, 17)
block(round_hall, 6.4, 11, 'lm_white', 'lm_curtain', 4.6, 3, 0.6, 0.7, ('lm_white', 0.5), 0.6, parapet=0.4)
dome('lm_turquoise', 2, 17, 11, 11.5, 5, 'lm_gold')
finish('lm_otyrar')

# ---------- гостиница «Достық»: белый камень, эркеры и арки ----------
ring = outline('dostyk_hotel')
block(ring, 0, 5, 'lm_granite', 'lm_curtain', 5, 3.8, 0.7, 0.74, parapet=0)
block(ring, 5, 23, 'lm_white', 'lm_bronze', 3.6, 3.5, 0.5, 0.62, ('lm_white', 0.5), 0.9, cornice='lm_sand')
E = Side((15, -53), (15, 41))
for i in range(16):
    u = 5 + i * 5.6
    for f in range(4):
        E.arch(u, 6 + f * 3.8, 9 + f * 3.8, 2.4, 'lm_sand', 'lm_bronze', 1.0, 0.3)
E.box('lm_white', 38, 60, 4.4, 5.6, 0, 7)
for u in (39, 46, 52, 59):
    E.box('lm_white', u - 0.4, u + 0.4, 0, 4.4, 6, 6.8)
ornament(E, 'lm_gold', 2, 92, 24.2, 1.0, 1.1)
finish('lm_dostyk_hotel')

# ---------- Национальная библиотека: белые рёбра над широкой площадью ----------
ring = outline('natlib')
x0, y0, x1, y1 = bounds(ring)
block(ring, 0, 4.4, 'lm_granite', 'lm_curtain', 4.4, 4, 0.8, 0.76, parapet=0)
block(ring, 4.4, 17, 'lm_concrete', 'lm_curtain', 4.2, 2.8, 0.72, 0.8, ('lm_white', 0.5), 1.2, parapet=0.4)
hall = rect(-30, -22, 34, 24)
block(hall, 17, 22, 'lm_white', 'lm_curtain', 5, 3, 0.8, 0.7, ('lm_white', 0.3), 0.4)
N = Side((48, 28.6), (-56, 28.6))
m = N.long / 2
N.box('lm_white', 0, N.long, 16, 18.6, 0, 3)
N.fins('lm_white', 0.6, N.long - 0.6, 4.4, 16, 34, 0.45, 0.4, 2.6)
N.box('lm_white', 0, N.long, 3.8, 4.6, 0, 3)
N.glass(m - 12, m + 12, 0.4, 3.8, 8, 1, 0.5, frame='lm_dark')
N.sign('ҰЛТТЫҚ КІТАПХАНА', 'lm_gold', m, 17.3, 1.7, 3.1)
for i in range(4):
    N.box('lm_granite', m - 24 + i, m + 24 - i, i * 0.25, i * 0.25 + 0.25, 0, 9 - i)
finish('lm_natlib')

# ---------- музей имени Кастеева: ребристый каменный верх на стеклянном цоколе ----------
ring = outline('kasteev')
block(grow(rect(-22, -63, 34, 55), -3), 0, 4.6, 'lm_dark', 'lm_curtain', 4.6, 3.6, 0.9, 0.86, parapet=0)
block(rect(-58, 14, -22, 26), 0, 4.6, 'lm_white', 'lm_curtain', 4.6, 3.6, 0.8, 0.7)
body = rect(-22, -63, 34, 55)
block(body, 4.6, 15, 'lm_white', None, parapet=0.9)
for side in sides(-22, -63, 34, 55):
    k = int(side.long / 1.9)
    for i in range(k):  # каменные рёбра треугольного сечения
        u = side.long * (i + 0.5) / k
        a, b = side.at(u - 0.8, 4.6, 0), side.at(u + 0.8, 4.6, 0)
        c = side.at(u, 4.6, 0.95)
        up = lambda p: (p[0], p[1], 15.9)
        quad('lm_white', a, c, up(c), up(a))
        quad('lm_white', c, b, up(b), up(c))
block(rect(-12, -30, 24, 20), 15, 19.5, 'lm_white', 'lm_curtain', 4.5, 3.6, 0.8, 0.7)
for side in (sides(-22, -63, 34, 55)[1], sides(-22, -63, 34, 55)[3]):
    m = side.long * 0.5
    side.box('lm_white', m - 12, m + 12, 4.2, 5.4, 0, 7)
    side.box('lm_granite', m - 13, m + 13, 0, 0.6, -3, 9)
    side.glass(m - 10, m + 10, 0.6, 4.2, 7, 1, -2.6, frame='lm_dark')
finish('lm_kasteev')

# ---------- Дворец школьников: дуги корпусов вокруг ротонды и башня обсерватории ----------
ring = outline('pupils')
block(ring, 0, 13, 'lm_sand', 'lm_curtain', 4.3, 3.4, 0.56, 0.7, ('lm_white', 0.7), 1.1, parapet=0.9)
rot = oval(21, 21, 2, 32, 2, 26)
block(rot, 13, 21, 'lm_white', 'lm_curtain', 8, 4.1, 0.7, 0.8, ('lm_white', 0.9), 1.4, parapet=0.6)
for i in range(16):  # кровля-цветок
    a, b, m = (2 * math.pi * (i + k) / 16 for k in (0, 1, 0.5))
    p, q = (2 + math.cos(a) * 22, 26 + math.sin(a) * 22, 21.6), (2 + math.cos(b) * 22, 26 + math.sin(b) * 22, 21.6)
    top, tip = (2, 26, 34), (2 + math.cos(m) * 20, 26 + math.sin(m) * 20, 25.6)
    for tri in ((p, tip, top), (tip, q, top), (p, q, tip)):
        quad('lm_gold' if tri[2] is tip else 'lm_white', *tri, tri[2])
tube('lm_gold', [(2, 26, 33.6), (2, 26, 42)], (0.5, 0.08), 8, 1)
lathe('lm_sand', [(6.4, 0), (5.6, 24), (7.4, 26), (7.4, 28.4), (6.6, 28.4)], (52, 26, 0), 16)
dome('lm_gold', 52, 26, 28.4, 6.6, 6.6, 'lm_white')
finish('lm_pupils')

# ---------- Дворец спорта имени Балуана Шолака: стеклянный фасад под висячей крышей ----------
ring = outline('sholak')
block(ring, 0, 9, 'lm_concrete', 'lm_curtain', 4.5, 4.6, 0.6, 0.6, ('lm_white', 0.6), 0.5)
hx0, hy0, hx1, hy1 = -38, -52, 40, 52
k = 12
for i in range(k):  # кровля провисает посередине
    a, b = hx0 + (hx1 - hx0) * i / k, hx0 + (hx1 - hx0) * (i + 1) / k
    za, zb = (17 + 7 * ((x - 1) / 39) ** 2 for x in (a, b))
    quad('lm_snow', (a, hy0 - 3, za), (b, hy0 - 3, zb), (b, hy1 + 3, zb), (a, hy1 + 3, za))
    for y, s in ((hy0 - 3, -1), (hy1 + 3, 1)):
        p = [(a, y, za - 1.8), (b, y, zb - 1.8), (b, y, zb), (a, y, za)]
        quad('lm_white', *(p if s < 0 else [p[1], p[0], p[3], p[2]]))
    for y, s in ((hy0, -1), (hy1, 1)):
        p = [(a + 0.1, y, 9), (b - 0.1, y, 9), (b - 0.1, y, zb - 1.8), (a + 0.1, y, za - 1.8)]
        quad('lm_curtain', *(p if s < 0 else [p[1], p[0], p[3], p[2]]), random.random())
for x, s in ((hx0, -1), (hx1, 1)):
    side = Side((x, hy1), (x, hy0)) if s < 0 else Side((x, hy0), (x, hy1))
    side.panel('lm_white', 0, side.long, 0, 23.6, 0)
    side.fins('lm_white', 0, side.long, 0, 24, 14, 1.0, 0, 1.6)
N, S = Side((hx1, hy1 + 1), (hx0, hy1 + 1)), Side((hx0, hy0 - 1), (hx1, hy0 - 1))
for side in (N, S):
    side.glass(3, side.long - 3, 0.4, 8.8, 18, 2, 0.4, frame='lm_dark')
    side.fins('lm_white', 0.6, side.long - 0.6, 0, 15.6, 13, 0.7, 0.4, 2.0)
N.sign('СПОРТ САРАЙЫ', 'lm_sign_red', N.long / 2, 20.4, 2.6, 0.6, 0.2)
finish('lm_sholak')

# ---------- Центральный стадион: чаша трибун, западная трибуна под козырьком, мачты света ----------
ring = outline('stadium')
x0, y0, x1, y1 = bounds(ring)
cx, cy, a, b = (x0 + x1) / 2, (y0 + y1) / 2, (x1 - x0) / 2, (y1 - y0) / 2
outer, inner = oval(a, b, 2.5, 56, cx, cy), oval(a - 21, b - 21, 2.5, 56, cx, cy)
block(outer, 0, 10.5, 'lm_white', 'lm_window', 5.2, 5.6, 0.62, 0.6, ('lm_concrete', 0.8), 1.0, parapet=0, roof=None)
rows = 7
for i in range(56):
    j = (i + 1) % 56
    for f in range(rows):  # ряды кресел
        k0, k1 = f / rows, (f + 1) / rows
        p, q = [tuple(outer[n][c] + (inner[n][c] - outer[n][c]) * k for c in (0, 1)) for n, k in ((i, k0), (j, k0))], [tuple(outer[n][c] + (inner[n][c] - outer[n][c]) * k for c in (0, 1)) for n, k in ((i, k1), (j, k1))]
        z0, z1 = 13.4 - k0 * 12, 13.4 - k1 * 12
        quad(('lm_blue', 'lm_gold')[(i // 4) % 2] if i % 4 else 'lm_concrete', (*p[0], z0), (*p[1], z0), (*q[1], z1), (*q[0], z1))
    quad('lm_white', (*outer[i], 10.5), (*outer[j], 10.5), (*outer[j], 13.6), (*outer[i], 13.6))
cap('lm_red', inner, 11.0 - 9.5)
cap('lm_green', oval(a - 30, b - 31, 5, 40, cx, cy), 1.6)
W = Side((x0 - 1, cy + 58), (x0 - 1, cy - 58))
W.box('lm_white', 0, W.long, 0, 19, -9, 0)
W.glass(2, W.long - 2, 3, 17.6, 26, 3, 0.1, frame='lm_grey')
W.box('lm_white', -2, W.long + 2, 20, 21.4, -27, 2)
for i in range(13):
    u = W.long * i / 12
    W.box('lm_grey', u - 0.3, u + 0.3, 17, 20, -10, -9)
W.sign('ОРТАЛЫҚ СТАДИОН', 'lm_sign_blue', W.long / 2, 23.2, 2.8, 0.6, 0.2)
for sx in (-1, 1):
    for sy in (-1, 1):
        x, y = cx + sx * (a - 4), cy + sy * (b - 14)
        tube('lm_grey', [(x, y, 0), (x, y, 46)], (0.9, 0.45), 8, 1)
        rbox('lm_sign', (7, 0.6, 5), (x, y, 47), 0.05, rot=(0.25 * sy, 0, math.atan2(-sx, sy)))
finish('lm_stadium')

# ---------- «Достық Плаза»: стекло, светлые волны и скруглённый угол ----------
ring = outline('dostyk_plaza')
block(ring, 0, 6.6, 'lm_dark', 'lm_curtain', 6.6, 5, 0.92, 0.86, ('lm_white', 0.4), 0.3, parapet=0)
for i in range(3):
    z = 6.6 + i * 6.4
    block(grow(ring, 2.2 - i * 0.5), z, z + 2.6, 'lm_white', None, parapet=0)
    block(grow(ring, -0.6 - i * 0.5), z + 2.6, z + 6.4, 'lm_grey', 'lm_curtain', 3.8, 3.6, 0.95, 0.9, parapet=0)
block(grow(ring, 1.0), 25.8, 27.6, 'lm_white', None, parapet=0)
x0, y0, x1, y1 = bounds(ring)
corner = oval(17, 17, 2, 28, x0 + 19, y1 - 20)
block(corner, 0, 33, 'lm_grey', 'lm_curtain', 4.1, 3.2, 0.95, 0.9, ('lm_white', 0.2), 0.3, parapet=1)
block(oval(18.6, 18.6, 2, 28, x0 + 19, y1 - 20), 33, 34.4, 'lm_white', None, parapet=0)
finish('lm_dostyk_plaza')

# ---------- «Есентай Молл»: светлый камень и стеклянные витрины ----------
T = 46
ring = outline('esentai_mall', T)
block(ring, 0, 8, 'lm_sand', 'lm_curtain', 8, 7, 0.86, 0.78, ('lm_beige', 1.0), 0.8, parapet=0, cornice='lm_white')
block(grow(ring, -0.8), 8, 23, 'lm_beige', 'lm_bronze', 7.5, 7, 0.4, 0.52, ('lm_sand', 0.7), 0.5, cornice='lm_white')
block(grow(ring, -20), 23, 29, 'lm_grey', 'lm_curtain', 6, 4, 0.92, 0.84)
x0, y0, x1, y1 = bounds(ring)
for (ax, ay), (bx, by) in zip(ring, ring[1:] + ring[:1]):  # стеклянные порталы на длинных сторонах
    side = Side((ax, ay), (bx, by))
    if side.long > 60:
        m = side.long / 2
        side.box('lm_white', m - 12, m + 12, 0, 25.4, -1, 2.4)
        side.glass(m - 10.6, m + 10.6, 0.4, 24, 7, 6, 2.5, frame='lm_dark')
finish('lm_esentai_mall', T)

# ---------- «Мега»: круглый зал, длинные корпуса и колесо обозрения ----------
ring = outline('mega')
block(ring, 0, 15, 'lm_white', 'lm_curtain', 7.5, 9, 0.44, 0.5, ('lm_grey', 0.5), 0.3, parapet=1.2)
drum = oval(48, 48, 2, 40, 42, 90)
block(drum, 15, 21, 'lm_white', 'lm_curtain', 6, 4.2, 0.86, 0.8, ('lm_white', 0.3), 0.4)
lathe('lm_curtain', [(30, 21.4), (22, 26), (10, 28.6), (0, 29.4)], (42, 90, 0), 32)
port = oval(27, 27, 2, 32, -80, 90)
block(port, 0, 20, 'lm_grey', 'lm_curtain', 5, 3.4, 0.94, 0.9, ('lm_white', 0.25), 0.3, parapet=0)
block(oval(30, 30, 2, 32, -80, 90), 20, 21.8, 'lm_red', None, parapet=0)
wx, wy, wz, R = -92, 20, 27, 23
for y in (wy - 1.6, wy + 1.6):
    tube('lm_white', [(wx + math.cos(t) * R, y, wz + math.sin(t) * R) for t in (k / 36 * 2 * math.pi for k in range(37))], 0.28, 5, 1)
for i in range(18):
    t = i / 18 * 2 * math.pi
    x, z = wx + math.cos(t) * R, wz + math.sin(t) * R
    tube('lm_white', [(wx, wy, wz), (x, wy, z)], 0.12, 4, 1)
    rbox(('lm_red', 'lm_gold', 'lm_blue')[i % 3], (2.1, 2.4, 2.2), (x, wy, z - 1.4), 0.3, 1)
for y in (wy - 3, wy + 3):
    for s in (-1, 1):
        tube('lm_white', [(wx, y, wz), (wx + s * 11, y * 1.0, 0)], (0.4, 0.6), 6, 1)
finish('lm_mega')

# ---------- КазНУ: башня ректората над ступенчатым основанием ----------
ring = outline('kaznu')
block(ring, 0, 13, 'lm_white', 'lm_curtain', 4.3, 3.6, 0.6, 0.7, ('lm_white', 0.7), 0.9, parapet=1)
tower = [(-9, -19), (15, -19), (15, -13), (21, -13), (21, 13), (15, 13), (15, 19), (-9, 19), (-9, 13), (-15, 13), (-15, -13), (-9, -13)]
block(tower, 13, 60, 'lm_white', 'lm_bronze', 3.4, 3.0, 0.6, 0.7, ('lm_white', 0.7), 1.0, parapet=1.4)
block(grow(tower, -5), 60, 65, 'lm_white', None)
tube('lm_grey', [(3, 0, 65), (3, 0, 78)], (0.3, 0.08), 8, 1)
N = Side((21, 38), (-15, 38))
N.box('lm_white', 0, N.long, 4.4, 6, 0, 7)
N.columns(2, N.long - 2, 6, 0, 4.4, 0.5, 6, capital=False)
N.sign('ӘЛ-ФАРАБИ', 'lm_gold', N.long / 2, 8.2, 2.4, 0.9)
finish('lm_kaznu')

# ---------- Дворец студентов: восьмигранник со стрельчатыми арками ----------
ring = outline('students')
block(ring, 0, 17, 'lm_white', None, parapet=1.6)
for a, b in zip(ring, ring[1:] + ring[:1]):
    side = Side(a, b)
    n = max(1, round(side.long / 8.4))
    for i in range(n):
        side.arch(side.long * (i + 0.5) / n, 0.5, 14.6, side.long / n - 2.2, 'lm_white', 'lm_curtain', 0.9, 0.7, 0.9)
    ornament(side, 'lm_gold', 1, side.long - 1, 16.8, 1.0, 0.2)
block(oval(22, 22, 2, 8), 17, 23, 'lm_white', 'lm_window', 6, 4, 0.4, 0.5, ('lm_white', 0.6), 0.5)
lathe('lm_turquoise', [(21, 23), (14, 27.4), (5, 30), (0, 31)], (0, 0, 0), 8)
finish('lm_students')

# ---------- «Алматы Арена»: гладкая чаша с гранёным ледяным узором ----------
ring = outline('arena')
low, mid, top = grow(ring, -3), grow(ring, 2.5), grow(ring, -5)
block(low, 0, 6, 'lm_dark', 'lm_curtain', 6, 4.4, 0.92, 0.86, parapet=0)
n = len(ring)
for (r0, z0), (r1, z1) in (((low, 6), (mid, 14)), ((mid, 14), (mid, 20)), ((mid, 20), (top, 27))):
    for i in range(n):
        j = (i + 1) % n
        long = math.dist(r0[i], r0[j])
        cuts = max(1, round(long / 7))
        for c in range(cuts):
            lerp = lambda r, t: (r[i][0] + (r[j][0] - r[i][0]) * t, r[i][1] + (r[j][1] - r[i][1]) * t)
            a, b, m = c / cuts, (c + 1) / cuts, (c + 0.5) / cuts
            p, q, s, t = (*lerp(r0, a), z0), (*lerp(r0, b), z0), (*lerp(r1, b), z1), (*lerp(r1, a), z1)
            d = (*lerp(r0, m), z0) if (i + c) % 2 else (*lerp(r1, m), z1)
            tones = ('lm_white', 'lm_grey', 'lm_curtain', 'lm_white', 'lm_blue')
            if (i + c) % 2:
                for k, tri in enumerate(((p, d, t), (d, s, t), (d, q, s))):
                    quad(tones[(i * 3 + c * 2 + k) % 5], *tri, tri[2], random.random())
            else:
                for k, tri in enumerate(((p, d, t), (p, q, d), (q, s, d))):
                    quad(tones[(i * 3 + c * 2 + k) % 5], *tri, tri[2], random.random())
for k, z in ((-5, 27), (-20, 30.4), (-36, 32.4)):  # пологий купол
    a, b = grow(ring, k), grow(ring, k - 16 if k > -36 else -36)
    if k == -36:
        cap('lm_snow', a, z)
        break
    top_z = 30.4 if k == -5 else 32.4
    b = grow(ring, -20 if k == -5 else -36)
    for i in range(n):
        j = (i + 1) % n
        quad('lm_snow', (*a[i], z), (*a[j], z), (*b[j], top_z), (*b[i], top_z))
finish('lm_arena')

# ---------- Никольский собор: бирюзовые стены и золотые луковицы ----------
ring = outline('nikolsky')
block(ring, 0, 9.5, 'lm_turquoise', 'lm_window', 9.5, 3.6, 0.36, 0.56, ('lm_white', 0.5), 0.35, cornice='lm_white', roof='lm_green')
block(rect(-6, -8, 12, 8), 9.5, 15, 'lm_turquoise', 'lm_window', 5.5, 3.4, 0.34, 0.6, ('lm_white', 0.45), 0.3, cornice='lm_white', roof='lm_green')
block(oval(4.4, 4.4, 2, 8, 3), 15, 21.5, 'lm_turquoise', 'lm_window', 6.5, 3, 0.4, 0.66, ('lm_white', 0.4), 0.25, cornice='lm_white', roof='lm_green')
onion('lm_gold', 3, 0, 22, 4.3)
for x in (-4, 10):
    for y in (-6, 6):
        block(oval(1.6, 1.6, 2, 8, x, y), 15, 18.6, 'lm_turquoise', 'lm_window', 3.6, 1.3, 0.4, 0.6, ('lm_white', 0.2), 0.12, cornice='lm_white', roof='lm_green')
        onion('lm_gold', x, y, 19, 1.7)
block(rect(-19, -4, -11, 4), 9.5, 17, 'lm_turquoise', 'lm_window', 7.5, 2.8, 0.4, 0.6, ('lm_white', 0.4), 0.3, cornice='lm_white', roof='lm_green')
block(oval(3.2, 3.2, 2, 8, -15), 17, 23.5, 'lm_turquoise', 'lm_window', 6.5, 2.4, 0.5, 0.66, ('lm_white', 0.3), 0.2, cornice='lm_white', roof='lm_green')
lathe('lm_green', [(3.6, 0), (2.4, 2.4), (1.0, 5.4)], (-15, 0, 24), 8)
onion('lm_gold', -15, 0, 29, 1.5)
steps(-24, -4, -18, 4, 4, 1.2)
finish('lm_nikolsky')

# ---------- Дворец бракосочетания: белая ротонда с арками ----------
ring = oval(17.4, 17.4, 2, 24)
block(oval(14.6, 14.6, 2, 24), 0, 11.6, 'lm_grey', 'lm_curtain', 5.8, 3.4, 0.94, 0.92, parapet=0)
for a, b in zip(ring, ring[1:] + ring[:1]):
    side = Side(a, b)
    u, r = side.long / 2, side.long / 2 - 0.5
    curve = [(u + math.cos(t) * r, 7 + math.sin(t) * r * 1.7) for t in (k / 8 * math.pi for k in range(9))]
    side.shape('lm_white', [(0, 0), (0.5, 0)] + curve[::-1][:5] + [(u, 12.6), (0, 12.6)], -0.6, 0)
    side.shape('lm_white', [(u, 12.6)] + curve[::-1][4:] + [(side.long - 0.5, 0), (side.long, 0), (side.long, 12.6)], -0.6, 0)
block(oval(18.2, 18.2, 2, 24), 12.6, 14.4, 'lm_white', None, parapet=0)
for a, b in zip(oval(18.3, 18.3, 2, 24), oval(18.3, 18.3, 2, 24)[1:] + oval(18.3, 18.3, 2, 24)[:1]):
    ornament(Side(a, b), 'lm_gold', 0.3, math.dist(a, b) - 0.3, 13.5, 0.7, 0.1)
lathe('lm_white', [(12, 14.4), (11, 17), (4, 19.6), (0, 20)], (0, 0, 0), 24)
for s in (-1, 1):  # два кольца
    tube('lm_gold', [(s * 1.1 + math.cos(t) * 1.9, s * 0.2, 22.2 + math.sin(t) * 1.9) for t in (k / 24 * 2 * math.pi for k in range(25))], 0.2, 6, 1)
finish('lm_wedding')

# ---------- автовокзал «Сайран»: длинный зал под складчатым козырьком ----------
T = 16.3
ring = outline('sayran', T)
x0, y0, x1, y1 = bounds(ring)
block(ring, 0, 13, 'lm_white', 'lm_curtain', 6.5, 4.4, 0.8, 0.8, ('lm_white', 0.7), 1.2, parapet=0)
n = 20
for i in range(n):  # складки по всей длине
    a, b = x0 - 3 + (x1 - x0 + 6) * i / n, x0 - 3 + (x1 - x0 + 6) * (i + 1) / n
    m = (a + b) / 2
    for p, q, zp, zq in ((a, m, 13, 16.4), (m, b, 16.4, 13)):
        quad('lm_snow', (p, y0 - 6, zp), (q, y0 - 6, zq), (q, y1 + 6, zq), (p, y1 + 6, zp))
        quad('lm_white', (p, y1 + 6, zp - 0.5), (q, y1 + 6, zq - 0.5), (q, y0 - 6, zq - 0.5), (p, y0 - 6, zp - 0.5))
        for y, s in ((y0 - 6, 1), (y1 + 6, -1)):
            c = [(p, y, zp - 0.5), (q, y, zq - 0.5), (q, y, zq), (p, y, zp)]
            quad('lm_white', *(c if s > 0 else [c[1], c[0], c[3], c[2]]))
slab('lm_white', x0 + 18, y1 + 8, x0 + 25, y1 + 15, 0, 34)
for side in sides(x0 + 18, y1 + 8, x0 + 25, y1 + 15):  # часы на башне
    side.box('lm_dark', 0.8, 6.2, 26.6, 32, 0, 0.15)
    side.box('lm_sign', 3.35, 3.65, 29.2, 31.4, 0.15, 0.25)
    side.box('lm_sign', 3.35, 5.2, 29.15, 29.45, 0.15, 0.25)
for side in (sides(x0, y0, x1, y1)[2],):
    side.sign('САЙРАН', 'lm_sign_red', side.long / 2, 18.4, 4.2, 4, 0.3)
finish('lm_sayran', T)

# ---------- театр имени Наталии Сац: тяжёлый каменный объём с глубокими нишами ----------
T = 46
ring = outline('sats', T)
x0, y0, x1, y1 = bounds(ring)
block(ring, 0, 5, 'lm_granite', 'lm_curtain', 5, 4.4, 0.84, 0.8, parapet=0)
block(rect(x0 - 1, y0 - 1, x1 + 1, y1 + 1), 5, 19, 'lm_sand', None, parapet=1)
for side in sides(x0 - 1, y0 - 1, x1 + 1, y1 + 1):
    n = int(side.long / 6)
    for i in range(n):
        u = side.long * (i + 0.5) / n
        side.arch(u, 6, 17, 3.6, 'lm_beige', 'lm_bronze', 0.8, 0.8, 0.5)
    ornament(side, 'lm_gold', 2, side.long - 2, 18.8, 1.5, 0.2)
block(rect(x0 + 24, y0 + 8, x1 - 16, y1 - 8), 19, 29, 'lm_sand', None, cornice='lm_beige')
S = sides(x0 - 1, y0 - 1, x1 + 1, y1 + 1)[0]
S.box('lm_beige', S.long / 2 - 16, S.long / 2 + 16, 4.4, 5.6, 0, 7)
finish('lm_sats', T)

# ---------- Музей искусств Алматы: два объёма, светлый камень и металл ----------
T = -14.5
ring = outline('arts', T)
x0, y0, x1, y1 = bounds(ring)
block(rect(x0 + 8, y0 + 20, x1 - 12, y1 - 12), 0, 7, 'lm_dark', 'lm_curtain', 7, 4, 0.94, 0.88, parapet=0)
stone, metal = [(x0 + 6, y0 + 16), (x1 - 40, y0 + 16), (x1 - 40, y1 - 34), (x0 + 30, y1 - 34), (x0 + 30, y1 - 10), (x0 + 6, y1 - 10)], [(x0 + 34, y1 - 30), (x1 - 34, y1 - 30), (x1 - 34, y0 + 18), (x1 - 8, y0 + 18), (x1 - 8, y1 - 8), (x0 + 34, y1 - 8)]
block(stone, 7, 21, 'lm_sand', None, parapet=1)
block(metal, 5, 25, 'lm_grey', None, parapet=1, roof='lm_grey')
for a, b in zip(stone, stone[1:] + stone[:1]):
    side = Side(a, b)
    for k in range(1, 5):  # швы каменной облицовки
        side.panel('lm_beige', 0, side.long, 7 + k * 2.8, 7.12 + k * 2.8, 0.03)
    if side.long > 40:
        side.glass(side.long * 0.3, side.long * 0.44, 7, 20, 3, 4, 0.1, frame='lm_dark')
for a, b in zip(metal, metal[1:] + metal[:1]):
    side = Side(a, b)
    side.fins('lm_white', 0.4, side.long - 0.4, 5, 26, max(3, int(side.long / 1.6)), 0.12, 0, 0.35)
finish('lm_arts', T)

# ---------- «Алматы Театр»: стеклянное фойе за белыми ламелями ----------
ring = outline('theatre')
block(ring, 0, 19, 'lm_grey', 'lm_curtain', 6.3, 3.2, 0.94, 0.9, parapet=0)
for a, b in zip(ring, ring[1:] + ring[:1]):
    side = Side(a, b)
    if side.long > 1.2:
        side.fins('lm_white', 0, side.long, 4.6, 20, max(2, round(side.long / 1.5) + 1), 0.22, 0.4, 1.9)
block(grow(ring, 2.2), 20, 21.4, 'lm_white', None, parapet=0)
block(rect(-22, -34, 22, 16), 21.4, 31, 'lm_brown', None, parapet=0.8)
finish('lm_theatre')

# ---------- Консерватория: светлый классический корпус с портиком ----------
ring = outline('conservatory')
x0, y0, x1, y1 = bounds(ring)
block(ring, 0, 15.6, 'lm_yellow', 'lm_window', 3.9, 3.6, 0.4, 0.6, ('lm_white', 0.4), 0.3, cornice='lm_white')
W = Side((x0, y1), (x0, y0))
m = W.long / 2
W.box('lm_white', m - 15, m + 15, 0, 3.8, 0, 5)
W.columns(m - 13.4, m + 13.4, 6, 3.8, 14.4, 0.7, 3.6)
W.box('lm_white', m - 15, m + 15, 14.4, 16.6, -1, 5)
W.shape('lm_yellow', [(m - 15, 16.6), (m + 15, 16.6), (m, 21.6)], -2, 4.6)
for i in range(5):
    W.arch(m - 10.7 + i * 5.36, 4.2, 9.6, 2.6)
for i in range(3):
    W.arch(m - 6 + i * 6, 0.3, 3.5, 2.6, 'lm_sand', 'lm_curtain', 5.05, 0.25)
finish('lm_conservatory')

# ---------- Театр кукол: небольшой дом с колоннами и яркими куклами на фасаде ----------
ring = outline('puppets')
x0, y0, x1, y1 = bounds(ring)
block(ring, 0, 10.6, 'lm_beige', 'lm_window', 5, 4, 0.4, 0.62, ('lm_white', 0.5), 0.3, cornice='lm_white')
block(rect(x0 + 8, y0 + 6, x1 - 8, y1 - 6), 10.6, 15, 'lm_beige', None, cornice='lm_white')
E, S = Side((x1, y0), (x1, y1)), Side((x0, y0), (x1, y0))
for side in (E, S):
    m = side.long / 2
    side.columns(m - 9, m + 9, 6, 0.8, 9.2, 0.55, 3.2)
    side.box('lm_white', m - 10.4, m + 10.4, 9.2, 11.2, 0, 4.4)
    side.box('lm_granite', m - 11, m + 11, 0, 0.8, 0, 5.6)
    side.shape('lm_beige', [(m - 10.4, 11.2), (m + 10.4, 11.2), (m, 15)], 0, 4)
    for i, c in enumerate(('lm_red', 'lm_blue', 'lm_gold', 'lm_green')):  # куклы-марионетки над входом
        x, y, z = side.at(m - 6 + i * 4, 6.2, 3.4)
        ball('lm_yellow', 0.42, (x, y, z + 0.95), (1, 1, 1.1), 2)
        lathe(c, [(0.75, -0.9), (0.32, 0.6)], (x, y, z), 10)
        lathe(c, [(0.44, 1.2), (0.04, 2.0)], (x, y, z), 8)
        tube('lm_dark', [(x, y, z + 1.6), (x, y, 9.2)], 0.03, 3, 1)
finish('lm_puppets')
