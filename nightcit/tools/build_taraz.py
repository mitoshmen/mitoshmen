"""Известные здания Тараза (как запускать — в build_landmarks.py). Контуры с открытой карты (tools/landmarks_taraz.json),
фасады и часть высот приблизительные. Названий магазинов и фирм на стенах нет, кроме «Сулпак» простыми буквами."""
import math

from kit3d import ball, lathe, tube
from landmark_kit import Side, block, bounds, rect
from town_kit import (Frame, band, bulb, centre, church, classic, door, drum, facing, girih, grand_mosque_, hall_, longest, mall, need, office,
                      portal, shell, tower, walls)

# ================= старый город =================
if need('karakhan'):  # квадратный кирпичный мавзолей: портал, угловые башенки, купол
    f = Frame('karakhan')
    ring = f.ring
    block(ring, 0, 9, 'lm_brick', None, parapet=0.7, roof='lm_sand')
    band(ring, 'lm_sand', 0, 0.9, 0.3)
    band(ring, 'lm_sand', 8.2, 8.7, 0.25)
    s = facing(ring, 0, -1, 4)
    for q in walls(ring, 4):
        if q.a != s.a:
            for k in range(3):
                q.arch(q.long * (k + 0.5) / 3, 1.2, 7.2, 2.6, 'lm_sand', 'lm_brown', 0.3, 0.3, 0.35)
    portal(s, 12.5, s.long * 0.94, 1.6, 'lm_brick', 'lm_sand', 'lm_dark')
    x, y = centre(ring)
    drum(x, y, 9, 11.5, 4.6, 'lm_brick', 16, trim='lm_sand')
    lathe('lm_bluegrey', [(4.7, 11.5), (4.8, 12.4), (4.3, 14), (3.2, 15.8), (1.7, 17.4), (0.5, 18.6), (0.05, 19.4)], (x, y, 0), 28)
    ball('lm_gold', 0.28, (x, y, 19.7), (1, 1, 1), 1)
    f.save()

if need('dauitbek'):
    f = Frame('dauitbek')
    block(f.ring, 0, 6.4, 'lm_brick', None, parapet=0.5, roof='lm_sand')
    band(f.ring, 'lm_sand', 5.7, 6.1, 0.2)
    for q in walls(f.ring, 4):
        q.arch(q.long / 2, 0.2, 5, 3, 'lm_sand', 'lm_dark', 0.35, 0.4, 0.35)
        girih(q, 0.8, 5.2, 0.4, q.long * 0.26, 1.3, ('lm_sand', 'lm_brown', 'lm_sand'))
        girih(q, 0.8, 5.2, q.long * 0.74, q.long - 0.4, 1.3, ('lm_sand', 'lm_brown', 'lm_sand'))
    x, y = centre(f.ring)
    lathe('lm_brick', [(4.2, 6.4), (4.2, 7.6), (3.7, 9), (2.6, 10.4), (1.2, 11.4), (0.05, 11.9)], (x, y, 0), 24)
    ball('lm_gold', 0.22, (x, y, 12.1), (1, 1, 1), 1)
    f.save()

if need('baidibek'):  # памятник на площади Достық: всадник на высоком камне
    f = Frame('baidibek', 0)
    for k in range(4):
        r = 7 - k * 1.1
        lathe('lm_granite', [(r, k * 0.3), (r, k * 0.3 + 0.3), (0, k * 0.3 + 0.3)], (0, 0, 0), 36)
    block(rect(-1.7, -3, 1.7, 3), 1.2, 7.4, 'lm_granite', None, parapet=0, roof='lm_granite')
    block(rect(-2.1, -3.4, 2.1, 3.4), 7.4, 7.9, 'lm_marble', None, parapet=0, roof='lm_marble')
    m = 'lm_bronze'
    ball(m, 1, (0, 0, 10.6), (0.62, 1.55, 0.72), 2)  # конь
    for x in (-0.36, 0.36):
        for y, bend in ((-1.1, -0.35), (1.15, 0.2)):
            tube(m, [(x, y, 10.3), (x, y + bend, 9.1), (x, y + bend * 0.4, 7.9)], 0.17, 6, 1)
    tube(m, [(0, -1.25, 10.9), (0, -1.9, 12), (0, -2.25, 12.5)], 0.42, 8, 1)
    tube(m, [(0, -2.15, 12.6), (0, -2.95, 12.05)], 0.27, 8, 1)
    tube(m, [(0, 1.5, 10.8), (0, 2, 10.2), (0, 2.1, 9)], 0.16, 6, 1)
    ball(m, 1, (0, 0.05, 12.2), (0.48, 0.4, 0.95), 2)  # всадник
    ball(m, 0.34, (0, -0.02, 13.45), (1, 1, 1.1), 2)
    lathe(m, [(0.42, 13.6), (0.3, 13.95), (0.04, 14.4)], (0, 0, 0), 12)
    for d in (-1, 1):
        tube(m, [(d * 0.4, 0, 11.6), (d * 0.75, -0.3, 10.9), (d * 0.66, -0.1, 9.9)], 0.2, 6, 1)
        tube(m, [(d * 0.45, 0, 12.8), (d * 0.7, -0.5, 12.2), (d * 0.25, -1.1, 12)], 0.14, 6, 1)
    f.save()

grand_mosque_('hibatulla', 13, 11, 'lm_marble', 'lm_azure', 44, face=(0, 1))
grand_mosque_('aulie_ata', 12, 10, 'lm_sand', 'lm_turquoise', 40, 2)
grand_mosque_('keneskhan', 8, 6.5, 'lm_brick', 'lm_turquoise', 26, 1, small=0)
church('uspenie')

# ================= площадь и центр =================
if need('akimat_taraz'):  # высокая пластина и низкие крылья, как на карте
    f = Frame('akimat_taraz')
    classic(f.ring, 11, 'lm_marble', 'lm_white', 0, 'lm_window', 3.6, 3.4, 0.5)
    s = longest(f.ring)
    x0, y0, x1, y1 = bounds(f.ring)
    m = s.long / 2
    a, b, c, d = (s.at(u, 0, o)[:2] for u, o in ((m - 30, -1), (m + 30, -1), (m + 30, -15), (m - 30, -15)))
    tower([a, b, c, d], 37, 'lm_navy', 'lm_marble', 'lm_white', 11, 3.6, 3, 3, 3, 0.66, 0.6)
    front = Side(a, b)
    for k in range(9):
        front.box('lm_white', k * 7.4 + 0.1, k * 7.4 + 0.7, 11, 38, 0, 0.7)
    door(s, 18, 6, 8, words='ӘКІМДІК')
    f.save()
hall_('drama_taraz', 16, 'lm_marble', 'lm_white', 'ДРАМА ТЕАТРЫ', cols=8, face=(0, 1))
hall_('dk_taraz', 12, 'lm_beige', 'lm_white', 'МӘДЕНИЕТ ҮЙІ', cols=6)
hall_('dk_rail', 12, 'lm_yellow', 'lm_white', 'МӘДЕНИЕТ САРАЙЫ', cols=6)
hall_('dostyk_taraz', 13, 'lm_sand', 'lm_white', 'ДОСТЫҚ ҮЙІ', cols=6)
hall_('museum_taraz', 9, 'lm_brick', 'lm_white', 'МУЗЕЙ', cols=6)
hall_('gallery_taraz', 8, 'lm_marble', 'lm_white', 'ГАЛЕРЕЯ', cols=6)
hall_('station_taraz', 11, 'lm_yellow', 'lm_white', 'ТАРАЗ', cols=8)
hall_('bus_taraz', 9, 'lm_white', 'lm_blue', 'АВТОВОКЗАЛ', cols=6)
hall_('taraz_uni', 17, 'lm_beige', 'lm_white', 'УНИВЕРСИТЕТ', 3.8, cols=10)
hall_('taraz_uni_b', 17, 'lm_sand', 'lm_white', 'УНИВЕРСИТЕТ', 3.8, cols=6)
hall_('taraz_pedagog', 17, 'lm_beige', 'lm_white', 'УНИВЕРСИТЕТ', 3.8, cols=8)
hall_('nis_taraz', 17, 'lm_white', 'lm_blue', 'МЕКТЕП', 3.8, cols=8)
office('city_akimat', 3, 'lm_marble', 'lm_window', 'lm_white', words='ҚАЛА ӘКІМДІГІ', storey=4)
office('press_taraz', 4, 'lm_sand', 'lm_window', 'lm_white', words='БАСПАСӨЗ ҮЙІ', storey=3.6)
office('hotel_zhambyl', 5, 'lm_beige', 'lm_window', 'lm_white', words='ҚОНАҚ ҮЙ', storey=3.4)
office('premier_taraz', 4, 'lm_marble', 'lm_curtain', 'lm_white', words='ҚОНАҚ ҮЙ', storey=3.6)
office('balasagun', 5, 'lm_white', 'lm_curtain', 'lm_blue', words=None, storey=3.6)
office('arai_plaza', 9, None, 'lm_navy', 'lm_white')
mall('mart_taraz', 18, 'lm_white', 'lm_red', face=(0, -1))
mall('dosnar', 14, 'lm_grey', 'lm_yellow')
mall('sulpak_taraz', 13, 'lm_white', 'lm_red', 'СУЛПАК', face=(-1, -0.2))

# ================= спорт =================
f = shell('taraz_arena', 19, 28, 'lm_white', stripes='lm_navy', flare=1.02, words='ТАРАЗ АРЕНА', face=(0, 1))
if f:
    f.save()
if need('stadium_taraz'):  # трибуны подковой по контуру с карты
    f = Frame('stadium_taraz')
    block(f.ring, 0, 9, 'lm_concrete', 'lm_dark', 4.5, 5, 0.6, 0.66, ('lm_white', 0.7), 0.6, cornice='lm_blue', roof='lm_blue', parapet=0.6)
    door(longest(f.ring), 12, 5, 5, words='СТАДИОН')
    f.save()
