"""Известные здания Алматы, часть 4: бизнес-центры, торговые центры и ледовая арена (как запускать — в build_landmarks.py).
Названий магазинов и фирм на стенах нет, только общие слова. Контуры и этажность настоящие (открытая карта), фасады приблизительные: открытых фотографий с лицензией не нашлось."""
import math
import random

import bpy  # noqa: F401  (подключает mathutils)

from kit3d import mat, tube
from landmark_kit import WANT, Side, block, bounds, cap, finish, grow, outline, quad, rect

random.seed(41)
mat('lm_skin', (66, 86, 100), 0.07, 0.35)
mat('lm_steel', (150, 156, 162), 0.35, 0.5)
mat('lm_ice', (196, 214, 226), 0.3, 0.15)
mat('lm_led', (120, 190, 255), 0.5, glow=0.9)
mat('lm_warm', (255, 206, 130), 0.5, glow=0.8)


def need(name):
    return not WANT or name in WANT


def walls(ring, least=0.4):
    return [Side(a, b) for a, b in zip(ring, ring[1:] + ring[:1]) if math.dist(a, b) > least]


def longest(ring):
    return max(walls(ring), key=lambda s: s.long)


def middle(ring):
    x0, y0, x1, y1 = bounds(ring)
    return (x0 + x1) / 2, (y0 + y1) / 2


def band(ring, material, z0, z1, out=0.4, least=0.6):
    for s in walls(ring, least):
        s.box(material, -out * 0.4, s.long + out * 0.4, z0, z1, 0, out)


def lift(ring, top, wide=8, deep=6, high=3.4, material='lm_grey'):
    """Лифтовая надстройка, вентиляция и ограждение на крыше."""
    cx, cy = middle(ring)
    block(rect(cx - wide / 2, cy - deep / 2, cx + wide / 2, cy + deep / 2), top, top + high, material, None, parapet=0.2)
    for k in range(3):
        x = cx - wide / 2 + 1.2 + k * 2.6
        block(rect(x, cy + deep / 2 + 0.8, x + 1.8, cy + deep / 2 + 2.4), top, top + 1.5, 'lm_steel', None, parapet=0)


def lobby(ring, wide=10, high=4.4, out=4.5, frame='lm_dark', plate='lm_white', words=None, sign='lm_sign', side=None, at=0.5):
    """Вход под козырьком на длинной стороне."""
    s = side or longest(ring)
    m = s.long * at
    wide = min(wide, s.long * 0.7)
    s.box(frame, m - wide / 2 - 0.4, m + wide / 2 + 0.4, 0, high + 0.5, 0, 0.5)
    s.glass(m - wide / 2, m + wide / 2, 0.25, high, max(3, round(wide / 1.8)), 2, 0.58)
    s.box(plate, m - wide / 2 - 1.2, m + wide / 2 + 1.2, high + 0.2, high + 0.75, 0, out)
    for u in (m - wide / 2 - 0.7, m + wide / 2 + 0.7):
        s.box('lm_steel', u - 0.14, u + 0.14, 0, high + 0.2, out - 0.7, out - 0.42)
    s.box('lm_granite', m - wide / 2 - 1.6, m + wide / 2 + 1.6, 0, 0.22, 0, out + 0.8)
    if words:
        s.sign(words, sign, m, high + 1.9, 1.5, 0.35)


def curtain(ring, z0, floors, storey=3.7, skin='lm_curtain', wall='lm_dark', bay=2.2, rib=None, parapet=1.0, w=0.9, h=0.84):
    """Сплошной витраж с переплётом."""
    top = z0 + floors * storey
    block(ring, z0, top, wall, skin, storey, bay, w, h, rib, 0.35, parapet=parapet)
    return top


# ---------- бизнес-центры ----------
def office(name, floors, look, words=None, storey=3.6):
    if not need(name):
        return
    ring = outline(name)
    look(ring, floors, storey, words)
    finish(f'lm_{name}')


def glassy(skin='lm_curtain', wall='lm_dark', trim='lm_steel', stone='lm_granite', every=4):
    """Стеклянная башня: каменный низ, витраж, пояса через несколько этажей, стальной венец."""
    def look(ring, floors, storey, words):
        block(ring, 0, 5, stone, 'lm_window', 5, 4.2, 0.72, 0.7, parapet=0, roof=None)
        top = curtain(ring, 5, floors - 1, storey, skin, wall)
        for f in range(every, floors - 1, every):
            band(ring, trim, 5 + f * storey - 0.2, 5 + f * storey + 0.2, 0.3)
        band(ring, trim, top + 0.6, top + 1.3, 0.5)
        lift(ring, top)
        lobby(ring, words=words)
    return look


def stone(wall='lm_sand', trim='lm_white', window='lm_curtain', bay=3.2, w=0.6, core='lm_curtain'):
    """Каменный фасад с окнами, посередине длинной стороны — стеклянный выступ на всю высоту."""
    def look(ring, floors, storey, words):
        block(ring, 0, 4.6, 'lm_granite', 'lm_curtain', 4.6, 4, 0.78, 0.7, parapet=0, roof=None)
        top = 4.6 + (floors - 1) * storey
        block(ring, 4.6, top, wall, window, storey, bay, w, 0.62, (wall, 0.5), 0.3, parapet=1.0, cornice=trim)
        s = longest(ring)
        half = min(6, s.long * 0.16)
        s.box('lm_dark', s.long / 2 - half, s.long / 2 + half, 4.6, top + 2.2, 0, 1.2)
        s.glass(s.long / 2 - half + 0.2, s.long / 2 + half - 0.2, 4.8, top + 2, max(3, round(half)), floors - 1, 1.28, core)
        lift(ring, top)
        lobby(ring, words=words, out=5.2)
    return look


office('park_view', 17, glassy('lm_skin', 'lm_dark', 'lm_white', every=5), 'БИЗНЕС ОРТАЛЫҒЫ')
office('aurora', 6, stone('lm_sand', 'lm_brown'), 'БИЗНЕС ОРТАЛЫҒЫ')
office('sat', 7, glassy('lm_curtain', 'lm_white', 'lm_blue', every=3), 'БИЗНЕС ОРТАЛЫҒЫ')
office('baykonyr', 6, stone('lm_grey', 'lm_white', w=0.7), 'БИЗНЕС ОРТАЛЫҒЫ')
office('ken_dala', 8, glassy('lm_curtain', 'lm_white', 'lm_white', every=2), 'БИЗНЕС ОРТАЛЫҒЫ')
office('bnc', 11, stone('lm_beige', 'lm_brown', bay=3.4), 'БИЗНЕС ОРТАЛЫҒЫ')
office('ablai_plaza', 10, stone('lm_beige', 'lm_white', bay=3.0, w=0.66), 'БИЗНЕС ОРТАЛЫҒЫ', 3.4)
office('element', 14, glassy('lm_skin', 'lm_grey', 'lm_bronze', every=4))
office('capital', 16, glassy('lm_curtain', 'lm_dark', 'lm_steel', every=4), 'БИЗНЕС ОРТАЛЫҒЫ')
office('teniz', 16, glassy('lm_curtain', 'lm_white', 'lm_white', every=3), 'БИЗНЕС ОРТАЛЫҒЫ')


# ---------- торговые центры ----------
def mall(name, high, wall, accent, words, glass=0.42, stripes=True, storey=5.2, sign='lm_sign', size=3.2, lead=None):
    """Глухие панели, цветные вставки, большой витраж со входом и вывеской на главной стороне."""
    if not need(name):
        return
    ring = outline(name)
    block(ring, 0, high, wall, None, parapet=1.4)
    block(grow(ring, 0.05), 0, 4.6, 'lm_dark', 'lm_curtain', 4.6, 4.4, 0.8, 0.74, parapet=0, roof=None)
    band(ring, 'lm_steel', 4.6, 5.0, 0.6)
    band(ring, accent, high + 0.6, high + 1.5, 0.35)
    main = lead(ring) if lead else longest(ring)
    for s in walls(ring, 7):
        n = max(1, round(s.long / 6))
        for k in range(1, n):  # швы панелей
            s.box('lm_steel', s.long * k / n - 0.06, s.long * k / n + 0.06, 5, high + 0.6, 0, 0.12)
        if s is main or (s.a == main.a and s.b == main.b):
            continue
        for k in range(n):
            u0, u1 = s.long * k / n + 0.4, s.long * (k + 1) / n - 0.4
            if stripes and k % 3 == 1:
                s.box(accent, u0, u1, 6, high - 1.2, 0, 0.3)
            elif k % 3 == 0:
                s.glass(u0, u1, 6.4, high - 1.6, 2, max(1, round((high - 8) / 2.4)), 0.14, 'lm_curtain')
    wide = max(16, min(main.long * glass, 60))
    m = main.long / 2
    main.box('lm_white', m - wide / 2 - 1.2, m + wide / 2 + 1.2, 0, high + 3.4, 0, 2.2)
    main.glass(m - wide / 2, m + wide / 2, 0.3, high - 1.2, max(6, round(wide / 2.6)), max(3, round(high / 2.8)), 2.3)
    main.box('lm_steel', m - 9, m + 9, 4.6, 5.2, 2.2, 8)
    for u in (m - 8, m - 3, m + 3, m + 8):
        main.box('lm_steel', u - 0.2, u + 0.2, 0, 4.6, 7.2, 7.6)
    main.box('lm_granite', m - 11, m + 11, 0, 0.2, 2, 10)
    main.sign(words, sign, m, high + 1.1, min(size, wide / max(4, len(words)) * 1.5), 2.35, 0.2)
    x0, y0, x1, y1 = bounds(ring)
    cx, cy = middle(ring)
    for k in range(5):  # вентиляция на крыше
        x = cx + (k - 2) * min(11, (x1 - x0) / 9)
        block(rect(x - 2, cy - 1.6, x + 2, cy + 1.6), high, high + 2.2, 'lm_grey', None, parapet=0)
    finish(f'lm_{name}')


mall('globus', 13.5, 'lm_white', 'lm_blue', 'САУДА ОРТАЛЫҒЫ')
mall('adk', 15, 'lm_white', 'lm_blue', 'САУДА ОРТАЛЫҒЫ')
mall('grand_park', 12, 'lm_grey', 'lm_red', 'САУДА ОРТАЛЫҒЫ', 0.2, size=4)
mall('moskva', 17, 'lm_beige', 'lm_red', 'САУДА ОРТАЛЫҒЫ', 0.24)
mall('silk_way_city', 14, 'lm_sand', 'lm_brown', 'САУДА ОРТАЛЫҒЫ')
mall('promenade', 9.5, 'lm_white', 'lm_bronze', 'САУДА ОРТАЛЫҒЫ', size=2)

# «Мега Парк»: подкова вокруг площади со входом; внутренняя дуга стеклянная
if need('mega_park'):
    ring = outline('mega_park')
    high = 15
    block(ring, 0, high, 'lm_white', None, parapet=1.4)
    band(ring, 'lm_steel', high + 0.7, high + 1.5, 0.35, 2)
    cx, cy = middle(ring)
    for s in walls(ring, 0.6):
        mx, my, _ = s.at(s.long / 2, 0)
        px, py, _ = s.at(s.long / 2, 0, 6)
        hollow = math.hypot(px - cx - 30, py - cy) < math.hypot(mx - cx - 30, my - cy) and mx > cx - 45 and abs(my - cy) < 45 and 2 < s.long < 30
        if hollow:
            s.glass(0.05, s.long - 0.05, 0.3, high - 0.6, max(1, round(s.long / 2.6)), 5, 0.12, frame='lm_dark')
            s.box('lm_red', 0, s.long, high - 0.5, high + 1.6, 0, 1.4)
        elif s.long > 7:
            n = max(1, round(s.long / 7))
            for k in range(n):
                u0, u1 = s.long * k / n + 0.35, s.long * (k + 1) / n - 0.35
                s.glass(u0, u1, 0.4, 4.2, 3, 1, 0.12, frame='lm_dark')
                if k % 2:
                    s.box('lm_red' if k % 4 == 1 else 'lm_grey', u0, u1, 5.2, high - 1, 0, 0.35)
                else:
                    s.glass(u0, u1, 6, high - 1.4, 3, 3, 0.12)
    for k in range(5):
        block(rect(cx - 60 + k * 13, cy + 56, cx - 55 + k * 13, cy + 60), high, high + 2.2, 'lm_grey', None, parapet=0)
    s = longest(ring)
    s.sign('САУДА ОРТАЛЫҒЫ', 'lm_sign_red', s.long / 2, high - 2.6, 3.4, 0.5, 0.2)
    finish('lm_mega_park')

# «Халық Арена»: главная и тренировочная чаши, между ними переход; стекло понизу, над ним ледяная оболочка
if need('halyk_arena'):
    ring = outline('halyk_arena')
    n = len(ring)
    pts = []  # ровный шаг по контуру, чтобы рёбра шли плавно
    total = sum(math.dist(ring[i], ring[(i + 1) % n]) for i in range(n))
    steps, i, walked = 132, 0, 0.0
    for k in range(steps):
        want = total * k / steps
        while walked + math.dist(ring[i], ring[(i + 1) % n]) < want:
            walked += math.dist(ring[i], ring[(i + 1) % n])
            i += 1
        a, b = ring[i], ring[(i + 1) % n]
        t = (want - walked) / math.dist(a, b)
        pts.append((a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t))
    m = steps
    normal = []
    for k in range(m):
        (ax, ay), (bx, by) = pts[k - 2], pts[(k + 2) % m]
        d = math.hypot(bx - ax, by - ay)
        normal.append(((by - ay) / d, -(bx - ax) / d))
    big = min(pts, key=lambda p: p[1])  # широкая чаша — южная
    x0, y0, x1, y1 = bounds(ring)
    height = [11 + 9 * max(0, 1 - (p[1] - y0) / (y1 - y0) * 1.5) + 2.5 * max(0, (p[1] - y0) / (y1 - y0) - 0.6) for p in pts]

    def at(k, z, out):
        k %= m
        return (pts[k][0] + normal[k][0] * out, pts[k][1] + normal[k][1] * out, z)
    for k in range(m):
        h0, h1 = height[k], height[(k + 1) % m]
        quad('lm_dark', at(k, 0, -1.2), at(k + 1, 0, -1.2), at(k + 1, 5, -1.2), at(k, 5, -1.2))
        quad('lm_curtain', at(k, 0.3, -1.1), at(k + 1, 0.3, -1.1), at(k + 1, 4.8, -1.1), at(k, 4.8, -1.1), random.random())
        for j in range(3):  # оболочка из граней: светлые и голубые треугольники вперемежку
            za0, za1 = 4.6 + (h0 - 4.6) * j / 3, 4.6 + (h0 - 4.6) * (j + 1) / 3
            zb0, zb1 = 4.6 + (h1 - 4.6) * j / 3, 4.6 + (h1 - 4.6) * (j + 1) / 3
            out = (1.6, 2.4, 2.0, 0.6)
            a, b, c, d = at(k, za0, out[j]), at(k + 1, zb0, out[j]), at(k + 1, zb1, out[j + 1]), at(k, za1, out[j + 1])
            odd = (k + j) % 2
            tri = ((a, b, c), (a, c, d)) if odd else ((a, b, d), (b, c, d))
            for q, (e, f, g) in enumerate(tri):
                quad(('lm_white', 'lm_ice', 'lm_white', 'lm_blue')[(k * 5 + j * 3 + q * 7) % 11 % 4], e, f, g, g)
        quad('lm_steel', at(k, 4.6, -1.2), at(k + 1, 4.6, -1.2), at(k + 1, 4.6, 1.6), at(k, 4.6, 1.6))
        quad('lm_led', at(k, 4.45, 1.5), at(k + 1, 4.45, 1.5), at(k + 1, 4.62, 1.66), at(k, 4.62, 1.66))
    # кровля: две пологие линзы, края на высоте оболочки
    def lens(rim, rise):
        cx, cy = sum(p[0] for p in rim) / len(rim), sum(p[1] for p in rim) / len(rim)
        cz = sum(p[2] for p in rim) / len(rim)
        rows = 6
        def ring_at(j):
            t = j / rows
            return [(cx + (p[0] - cx) * (1 - t), cy + (p[1] - cy) * (1 - t), p[2] * (1 - t) + cz * t + rise * (1 - (1 - t) ** 2)) for p in rim]
        for j in range(rows):
            lo, hi = ring_at(j), ring_at(j + 1)
            for k in range(len(rim)):
                q = (k + 1) % len(rim)
                quad('lm_snow', lo[k], lo[q], hi[q], hi[k])
    waist = sorted(range(m), key=lambda k: abs(pts[k][1] - (y0 + (y1 - y0) * 0.62)))
    a = waist[0]
    b = min((k for k in waist[:16] if min((k - a) % m, (a - k) % m) > 20), key=lambda k: math.dist(pts[k], pts[a]), default=(a + m // 2) % m)
    lo, hi = sorted((a, b))
    one, two = list(range(lo, hi + 1)), list(range(hi, m)) + list(range(0, lo + 1))
    for part in (one, two):
        rim = [at(k, height[k], 0.6) for k in part]
        south = sum(p[1] for p in rim) / len(rim) < (y0 + y1) / 2
        lens(rim, 5.5 if south else 3.5)
    k = min(range(m), key=lambda k: normal[k][0] * -0.75 + normal[k][1] * 0.66 if pts[k][1] < (y0 + y1) / 2 else 9)  # вход
    s = Side(at(k - 3, 0, 0)[:2], at(k + 3, 0, 0)[:2])
    s.box('lm_white', -4, s.long + 4, 4.7, 5.5, 0, 9)
    for u in (-3, s.long / 2, s.long + 3):
        s.box('lm_steel', u - 0.25, u + 0.25, 0, 4.7, 8, 8.5)
    s.sign('МҰЗ АРЕНАСЫ', 'lm_sign_blue', s.long / 2, 10, 3, 3.2, 0.2)
    finish('lm_halyk_arena')
