"""Известные здания Алматы по настоящим объёмам (landmark_parts.json) и фотографиям: «Нурлы Тау», гостиницы,
мечеть, собор, опера, музей, «Арасан», Көк Базар и другие.
Запуск: python tools/build_true.py <папка для несжатых моделей> [названия]"""
from volume_kit import *

mat('lm_skin', (66, 86, 100), 0.07, 0.35)
mat('lm_mirror', (92, 112, 130), 0.1, 0.55)
mat('lm_frost', (206, 214, 218), 0.35, 0.1)
mat('lm_steel', (150, 156, 162), 0.35, 0.5)
mat('lm_louver', (58, 63, 70), 0.6)
mat('lm_leaf', (222, 174, 70), 0.22, 0.85)
mat('lm_cyan', (110, 226, 236), 0.5, glow=0.7)
mat('lm_mint', (134, 196, 178), 0.6)
mat('lm_dye_red', (196, 52, 42), 0.55)
mat('lm_dye_blue', (44, 112, 186), 0.5)
mat('lm_dye_green', (38, 134, 84), 0.5)
mat('lm_dye_yellow', (238, 190, 66), 0.55)


def need(name):
    return not WANT or name in WANT


def parts(name):
    return [dict(q, ring=turned(q['ring']), low=q.get('low') or 0, high=q.get('high') or 4) for q in VOLUMES[name]]


def edges(ring, least=0.4):
    for a, b in zip(ring, ring[1:] + ring[:1]):
        if math.hypot(b[0] - a[0], b[1] - a[1]) > least:
            yield Side(a, b)


def inside(ring, x, y):
    ok = False
    for (ax, ay), (bx, by) in zip(ring, ring[1:] + ring[:1]):
        if (ay > y) != (by > y) and x < (bx - ax) * (y - ay) / (by - ay) + ax:
            ok = not ok
    return ok


def middle(ring):
    return sum(p[0] for p in ring) / len(ring), sum(p[1] for p in ring) / len(ring)


def pilasters(ring, material, z0, z1, step, wide=0.7, out=0.45, least=4):
    for s in edges(ring, least):
        n = max(1, round(s.long / step))
        for i in range(n + 1):
            u = s.long * i / n
            s.box(material, max(0, u - wide / 2), min(s.long, u + wide / 2), z0, z1, 0, out)


def band(ring, material, z0, z1, out=0.5, least=0.6):
    for s in edges(ring, least):
        s.box(material, -out * 0.4, s.long + out * 0.4, z0, z1, 0, out)


def flag(x, y, z, high=13):
    tube('lm_grey', [(x, y, z), (x, y, z + high)], (0.25, 0.08), 8, 1)
    for a, b in ((x + 0.2, x + 5.4), (x + 5.4, x + 0.2)):
        quad('lm_blue', (a, y, z + high - 3.4), (b, y, z + high - 3.4), (b, y, z + high - 0.2), (a, y, z + high - 0.2))


def cross(x, y, z, h):
    ball('lm_gold', h * 0.08, (x, y, z), (1, 1, 1), 2)
    rbox('lm_gold', (0.12, 0.12, h), (x, y, z + h / 2), 0.0)
    rbox('lm_gold', (h * 0.5, 0.12, 0.12), (x, y, z + h * 0.68), 0.0)
    rbox('lm_gold', (h * 0.28, 0.12, 0.12), (x, y, z + h * 0.88), 0.0)


# ---------- «Нурлы Тау»: гранёное зеркальное стекло, коричневый гранит внизу, крыши-кристаллы ----------
for name in ('nurly_a', 'nurly_b'):
    if not need(name):
        continue
    brown, Q = tint('#4A3E3B', 0.8, 0.45), parts(name)
    for i, q in enumerate(Q):
        ring, high = q['ring'], q['high']
        hip = q.get('roof') == 'hipped'
        rise = 16 if high > 100 else 9 if hip else 6
        body = high - rise
        cx, cy = middle(ring)
        for s in edges(ring):
            nu = max(1, round(s.long / 2.4))
            w = s.long / nu
            s.panel('lm_louver', 0, s.long, 0, body, 0)

            def seen(u, z):
                x, y, _ = s.at(u, z, 0.7)
                return not any(k != i and z < (p['high'] - 7) and inside(p['ring'], x, y) for k, p in enumerate(Q))
            for f in range(3):  # цоколь
                z = f * 4.6
                if seen(s.long / 2, z + 2):
                    s.box(brown, 0, s.long, z + 3.5, z + 4.6, 0, 0.45)
            nb = max(1, round(s.long / 5))
            for k in range(nb + 1):
                u = min(max(s.long * k / nb, 0.5), s.long - 0.5)
                if seen(u, 6):
                    s.box(brown, u - 0.5, u + 0.5, 0, 13.8, 0, 0.45)
            rows = max(1, round((body - 13.8) / 3.7))
            h = (body - 13.8) / rows
            for k in range(nu):
                for f in range(-3, rows):
                    z, zz = (13.8 + f * h, 13.8 + (f + 1) * h) if f >= 0 else ((f + 3) * 4.6 + 0.2, (f + 3) * 4.6 + 3.5)
                    if seen((k + 0.5) * w, (z + zz) / 2):
                        s.panel('lm_skin', k * w + 0.06, (k + 1) * w - 0.06, z + 0.07, zz - 0.07, 0.08, random.random())
            # стеклянный эркер с пирамидкой на широких гранях
            if s.long > 11 and hip and seen(s.long / 2, body * 0.7):
                m, top = s.long / 2, body - 3 if high < 100 else body - 10
                L, R, O = s.at(m - 3.4, 0, 0)[:2], s.at(m + 3.4, 0, 0)[:2], s.at(m, 0, 2.7)[:2]
                for a, b in ((L, O), (O, R)):
                    e = Side(a, b)
                    e.panel('lm_louver', 0, e.long, 9.2, top, 0)
                    for f in range(max(1, round((top - 9.2) / h))):
                        dz = (top - 9.2) / max(1, round((top - 9.2) / h))
                        for k in range(2):
                            e.panel('lm_skin', k * e.long / 2 + 0.06, (k + 1) * e.long / 2 - 0.06, 9.2 + f * dz + 0.07, 9.2 + (f + 1) * dz - 0.07, 0.06, random.random())
                    tip = (*s.at(m, 0, 0.1)[:2], top + 6)
                    quad('lm_mirror', (*a, top), (*b, top), tip, tip)
                quad(brown, (*L, 9.2), (*R, 9.2), (*O, 9.2), (*O, 9.2))
            quad('lm_steel', s.at(0, body - 0.3, 0.25), s.at(s.long, body - 0.3, 0.25), s.at(s.long, body + 0.3, 0.25), s.at(0, body + 0.3, 0.25))
        if hip:
            for (ax, ay), (bx, by) in zip(ring, ring[1:] + ring[:1]):
                quad('lm_mirror', (ax, ay, body), (bx, by, body), (cx, cy, high), (cx, cy, high))
                tube('lm_steel', [(ax, ay, body), (cx, cy, high)], 0.16, 4, 1)
        else:
            for p, q_ in pitched(ring, body, rise, 'gabled', 'lm_mirror'):
                quad('lm_mirror', (p[0], p[1], body), (q_[0], q_[1], body), q_, p)
                quad('lm_mirror', (q_[0], q_[1], body), (p[0], p[1], body), p, q_)
    finish(f'lm_{name}')

# ---------- гостиница «Казахстан»: складчатые бока, белые торцы, золотая корона ----------
if need('hotel'):
    Q = parts('hotel')
    cream, tan = tint('#E4DCC4', 0.7), tint('#D9CDA0', 0.8)
    for i, q in enumerate(Q):
        ring, low, high = q['ring'], q['low'], q['high']
        if high > 60:
            continue
        glassy = q.get('stuff') == 'glass'
        dark = q.get('wall') in ('#454545', '#364440')
        if i == 56:  # волнистый козырёк
            block(ring, low - 0.4, high + 0.4, cream, None, parapet=0.5)
        elif i == 71:
            block(ring, low, high, cream, 'lm_window', 4.4, 2.6, 0.6, 0.7, ('lm_white', 0.5), 0.5)
        else:
            block(ring, low, high, 'lm_louver' if glassy or dark else cream, 'lm_curtain' if glassy or not dark else 'lm_window', 4, 3.6, 0.86, 0.72, (cream, 0.45) if not glassy else None, 0.5, parapet=0.4)
    hull = Q[39]['ring']
    cap('lm_snow', hull, 88.4)
    for s in edges(hull, 0.2):
        (ax, ay), (bx, by) = s.a, s.b
        mx, my = (ax + bx) / 2, (ay + by) / 2
        if 2.2 < my < 37.5 and abs(mx) > 8:  # складка: одна грань — стекло с балконом, другая — стена
            glassy = s.uy * (1 if mx > 0 else -1) > 0 and (s.ux < 0) == (mx > 0)
            s.panel('lm_louver' if glassy else 'lm_white', 0, s.long, 9, 88, 0)
            for f in range(26):
                z = 10 + f * 2.95
                if glassy:
                    s.panel('lm_skin', 0.08, s.long - 0.08, z + 0.8, z + 2.85, 0.05, random.random())
                    s.panel(tan, 0, s.long, z - 0.1, z + 0.8, 0.12)
                else:
                    s.panel(tan, 0, s.long, z - 0.1, z + 0.2, 0.06)
        else:
            s.panel('lm_white', 0, s.long, 9, 88, 0)
            if s.long > 5.5:  # торцы: два ряда маленьких окон
                for f in range(25):
                    for u in (s.long * 0.34, s.long * 0.7):
                        s.panel('lm_window', u - 0.5, u + 0.5, 11.4 + f * 2.95, 12.9 + f * 2.95, 0.07, random.random())
        s.box('lm_white', 0, s.long, 84.6, 86.2, 0, 0.5)
        s.panel('lm_cyan', 0, s.long, 86.2, 87.4, 0.1)
        s.box('lm_white', 0, s.long, 87.4, 91, 0, 0.7)
    cx, cy = middle(hull)
    crown, n = Q[35]['ring'], len(Q[35]['ring'])
    far = [math.hypot((x - cx) / 14, (y - cy) / 23) for x, y in crown]
    peak = [far[i] > (far[i - 1] + far[(i + 1) % n]) / 2 for i in range(n)]
    lift = [102.4 if p else 96.6 for p in peak]
    out = [(x + (x - cx) * k, y + (y - cy) * k * 0.6) for (x, y), k in zip(crown, (0.2 if p else 0.1 for p in peak))]
    for i in range(n):
        j = (i + 1) % n
        a, b, c, d = (*crown[i], 91), (*crown[j], 91), (*out[j], lift[j]), (*out[i], lift[i])
        quad('lm_leaf', a, b, c, d)
        quad('lm_leaf', b, a, d, c)
    block([(cx + (x - cx) * 0.7, cy + (y - cy) * 0.8) for x, y in Q[37]['ring']], 88, 97, 'lm_louver', None, parapet=0)
    band(crown, 'lm_leaf', 90.6, 91.6, 0.4, 0.3)
    finish('lm_hotel')

# ---------- гостиница «Алматы»: белая дуга со сплошными лентами балконов ----------
if need('almaty_hotel'):
    Q = parts('almaty_hotel')
    white = tint('#E9ECEC', 0.6, 0.55)
    for i, q in enumerate(Q):
        if i in (4, 6, 0):
            continue
        block(q['ring'], q['low'], q['high'], tint('#765937') if i == 8 else white, 'lm_curtain', 3.6, 3.4, 0.86, 0.74, (white, 0.4), 0.4, parapet=0.6)
    ring = Q[6]['ring']
    block(ring, 7, 30.2, white, None, parapet=1.4)
    for s in edges(ring):
        if s.long > 1.6:
            for f in range(7):
                z = 7.6 + f * 3.2
                n = max(1, round(s.long / 3.3))
                for k in range(n):
                    s.panel('lm_skin', s.long * k / n + 0.12, s.long * (k + 1) / n - 0.12, z + 1.0, z + 3.1, 0.05, random.random())
                    s.box(white, s.long * k / n - 0.09, s.long * k / n + 0.09, z + 0.9, z + 3.2, 0, 1.3)
                s.box(white, -0.35, s.long + 0.35, z - 0.15, z + 0.75, 0, 1.45)
                quad('lm_steel', s.at(-0.3, z + 1.1, 1.4), s.at(s.long + 0.3, z + 1.1, 1.4), s.at(s.long + 0.3, z + 1.2, 1.4), s.at(-0.3, z + 1.2, 1.4))
        s.box(white, -0.3, s.long + 0.3, 30, 31.6, 0, 1.6)
    block(Q[4]['ring'], 30, 34.5, white, None)
    finish('lm_almaty_hotel')

# ---------- Центральная мечеть: белая плитка, стрельчатые решётки, золотые купола ----------
if need('mosque'):
    Q = parts('mosque')
    tile, stone = tint('#E3E4E4', 0.6, 0.45), tint('#CDBB98', 0.75)
    main = Q[2]['ring']
    block(main, 0, 16.6, tile, None, parapet=0.9)
    band(main, tile, 12.4, 13.2, 0.7, 1.4)
    band(main, 'lm_white', 16.3, 17.5, 0.5, 1.4)
    for s in edges(main, 5):
        n = max(1, round(s.long / 4.4))
        for k in range(n):
            u = s.long * (k + 0.5) / n
            s.arch(u, 1.4, 10.6, 2.5, 'lm_white', 'lm_window', 0.35, 0.45, 0.5)
            for g in range(1, 7):  # решётка
                s.box('lm_white', u - 1.2, u + 1.2, 1.4 + g * 1.15, 1.52 + g * 1.15, 0.3, 0.46)
            for g in (-0.42, 0.42):
                s.box('lm_white', u + g - 0.05, u + g + 0.05, 1.4, 8.8, 0.3, 0.46)
    ports = Q[4]['ring']
    block(ports, 0, 20, tile, None, parapet=1)
    s = max(edges(ports), key=lambda e: e.long * (1 if e.uy > 0.8 else 0.1))
    s.arch(s.long / 2, 0.4, 16, 7.4, 'lm_white', 'lm_window', 0.5, 0.9, 0.4)
    s.box('lm_dye_blue', 1, s.long - 1, 17.4, 18.6, 0, 0.12)

    def gilded(x, y, z, r, seg=32, tip=1.0):
        """Золотой купол, чуть шире барабана, с острой макушкой и полумесяцем."""
        lathe('lm_leaf', [(r, 0), (r * 1.06, r * 0.22), (r * 1.05, r * 0.45), (r * 0.93, r * 0.75), (r * 0.7, r * 1.02), (r * 0.38, r * 1.2), (r * 0.12, r * 1.3), (0, r * (1.3 + 0.08 * tip))], (x, y, z), seg)
        top, k = z + r * 1.36, max(0.5, r * 0.12)
        tube('lm_gold', [(x, y, top - 0.2), (x, y, top + k * 2.4)], (k * 0.16, k * 0.08), 6, 1)
        tube('lm_gold', [(x + math.cos(a) * k * 0.7, y, top + k * 3 + math.sin(a) * k * 0.7) for a in (math.radians(120 + i * 30) for i in range(11))], k * 0.13, 5, 2)
    x, y = middle(Q[1]['ring'])
    lathe(tile, [(11.4, 16.6), (11.4, 18.4), (10.7, 18.4)], (x, y, 0), 40)
    lathe(stone, [(10.6, 18.4), (10.6, 23.2)], (x, y, 0), 40)
    lathe('lm_dye_green', [(10.7, 23.2), (11.0, 23.4), (11.0, 24), (10.6, 24.2)], (x, y, 0), 40)
    for i in range(20):
        a = i / 20 * 2 * math.pi
        rbox('lm_white', (0.1, 1.5, 1.7), (x + math.cos(a) * 10.62, y + math.sin(a) * 10.62, 20.6), 0.0, rot=(0, 0, a))
    gilded(x, y, 24, 10.6, 40)
    x, y = middle(Q[0]['ring'])
    drum = oval(4.6, 4.6, 2, 8, x + 1.2, y)
    block(drum, 16.6, 21.4, tile, None, parapet=0)
    for e in edges(drum):
        e.arch(e.long / 2, 17.6, 20.6, 1.3, 'lm_white', 'lm_window', 0.15, 0.25, 0.4)
    band(drum, 'lm_white', 21, 21.6, 0.3)
    gilded(x + 1.2, y, 21.6, 4.6, 24)

    def minaret(x, y, h, r, base):
        """Ствол, пояс, тонкий ствол, беседка на колоннах и золотая маковка."""
        belt = h * 0.7
        lathe(tile, [(r, 0), (r, base), (r * 1.35, base + 1.1), (r * 1.35, base + 1.7), (r * 0.86, base + 1.7), (r * 0.8, belt), (r * 1.2, belt + 1), (r * 1.2, belt + 1.6), (r * 0.5, belt + 1.6)], (x, y, 0), 18)
        k, z = r * 0.74, belt + 1.6
        lathe('lm_louver', [(k * 0.5, z), (k * 0.5, h - 3)], (x, y, 0), 10)
        for i in range(8):
            a = i / 8 * 2 * math.pi
            rbox(tile, (0.34, 0.5, h - 3 - z), (x + math.cos(a) * k, y + math.sin(a) * k, (z + h - 3) / 2), 0.0, rot=(0, 0, a))
        lathe(tile, [(k * 0.4, h - 3.2), (k * 1.25, h - 3), (k * 1.4, h - 2.2), (k * 1.4, h - 1.8), (0, h - 1.8)], (x, y, 0), 18)
        gilded(x, y, h - 1.8, k * 1.05, 18)
    for i in (5, 6, 9, 10):
        minaret(*middle(Q[i]['ring']), 28, 2.5, 13)
    minaret(*middle(Q[7]['ring']), 42, 2.6, 9.6)
    block(Q[8]['ring'], 0, 9, tile, 'lm_window', 9, 3.6, 0.4, 0.6, parapet=0.6)
    finish('lm_mosque')

# ---------- Вознесенский собор: пёстрые ромбы на куполах, золотые маковки ----------
if need('cathedral'):
    Q = parts('cathedral')
    ochre = tint('#E8BE62', 0.95)
    green = tint('#2C7A55', 0.95, 0.5)
    DYES = ('lm_dye_red', 'lm_white', 'lm_dye_blue', 'lm_dye_yellow', 'lm_dye_green', 'lm_white')

    def diamonds(profile, x, y, n):
        """Поверхность вращения из цветных ромбов; profile — [(радиус, высота)]."""
        def at(j, i):
            r, z = profile[j]
            a = (i + (j % 2) / 2) / n * 2 * math.pi
            return (x + math.cos(a) * r, y + math.sin(a) * r, z)
        m = len(profile)
        for j in range(-1, m - 1):
            for i in range(n):
                k = i if (j + 1) % 2 else i + 1
                low, high = at(max(j, 0), i) if j >= 0 else None, at(j + 2, i) if j + 2 < m else None
                left, right = at(j + 1, k - 1 if (j + 1) % 2 else k - 1), at(j + 1, k)
                if j % 2 == 0 or j == -1:  # чётный ряд: сосед со сдвигом на полшага
                    left, right = at(j + 1, i - 1) if (j + 1) % 2 else at(j + 1, i), at(j + 1, i) if (j + 1) % 2 else at(j + 1, i + 1)
                else:
                    left, right = at(j + 1, i), at(j + 1, i + 1)
                paint = DYES[(i + j * 2) % 6]
                if low and high:
                    quad(paint, low, right, high, left)
                elif high:
                    quad(paint, left, right, high, high)
                elif low:
                    quad(paint, low, right, left, left)

    def lantern(x, y, z, w, tall, gold):
        """Бело-красный ящичек под золотой маковкой."""
        box = rect(x - w, y - w, x + w, y + w)
        block(box, z, z + tall, 'lm_white', None, parapet=0, roof='lm_white')
        for e in edges(box):
            e.box('lm_dye_red', w * 0.35, e.long - w * 0.35, z + tall * 0.25, z + tall * 0.82, 0, 0.1)
            e.box('lm_white', w * 0.95, w * 1.05, z + tall * 0.25, z + tall * 0.82, 0.1, 0.16)
            e.box('lm_dye_green', -0.1, e.long + 0.1, z, z + tall * 0.1, 0, 0.25)
            e.box('lm_dye_red', -0.2, e.long + 0.2, z + tall * 0.9, z + tall, 0, 0.35)
        lathe('lm_leaf', [(gold * 0.7, 0), (gold, gold * 0.35), (gold * 1.05, gold * 0.7), (gold * 0.88, gold * 1.15), (gold * 0.5, gold * 1.55), (gold * 0.2, gold * 2), (gold * 0.22, gold * 2.2), (0, gold * 2.4)], (x, y, z + tall), 20)
        cross(x, y, z + tall + gold * 2.4, max(1.8, gold * 1.5))

    def walls(ring, z0, z1, step=3.4, arch=1.2, rows=1, roof=None):
        block(ring, z0, z1, ochre, None, parapet=0, roof=roof)
        pilasters(ring, 'lm_white', z0, z1, step, 0.5, 0.3, 1.6)
        band(ring, 'lm_white', z1 - 0.7, z1, 0.6)
        band(ring, 'lm_dye_red', z1 - 1.05, z1 - 0.8, 0.35)
        for s in edges(ring, 1.6):
            n = max(1, round(s.long / step))
            for k in range(n):
                for f in range(rows):
                    h = (z1 - z0) / rows
                    s.arch(s.long * (k + 0.5) / n, z0 + h * (f + 0.24), z0 + h * (f + 0.8), arch, 'lm_white', 'lm_window', 0.2, 0.28)
    hall = Q[2]['ring']
    walls(hall, 0, 12.4, 3.5, 1.25, 2)
    for i in (4, 5):
        walls(Q[i]['ring'], 0, 6.4, 3, 1.2)
        for p, q_ in pitched(Q[i]['ring'], 6.4, 1.8, 'hipped', green):
            pass
    for p, q_ in pitched(hall, 12.4, 4.2, 'hipped', green):
        quad(ochre, (p[0], p[1], 12.4), (q_[0], q_[1], 12.4), q_, p)
    for i in (0, 1, 7, 8):  # четыре малых купола
        x, y = middle(Q[i]['ring'])
        walls(oval(3.5, 3.5, 2, 8, x, y), 12, 18.6, 2.6, 1.0)
        diamonds([(3.9, 18.6), (3.95, 19.4), (3.8, 20.3), (3.45, 21.3), (2.95, 22.3), (2.3, 23.2), (1.5, 24)], x, y, 12)
        lathe(green, [(1.6, 23.9), (1.2, 24.2), (0, 24.2)], (x, y, 0), 12)
        lantern(x, y, 24.1, 0.8, 1.8, 1.15)
    x, y = middle(Q[3]['ring'])
    walls(rect(x - 8, y - 8, x + 8, y + 8), 12, 17, 3.2, 1.1, 1, green)
    walls(oval(7.4, 7.4, 2, 8, x, y), 17, 24.4, 2.8, 1.3)
    diamonds([(7.9, 24.4), (8.0, 25.4), (7.85, 26.6), (7.4, 27.9), (6.7, 29.1), (5.8, 30.2), (4.6, 31.2), (3.3, 32), (2.0, 32.6)], x, y, 18)
    lathe(green, [(2.1, 32.5), (1.7, 32.9), (0, 32.9)], (x, y, 0), 12)
    lantern(x, y, 32.8, 1.25, 2.8, 1.75)
    x, y = middle(Q[6]['ring'])  # колокольня с шатром
    walls(rect(x - 4.4, y - 4.4, x + 4.4, y + 4.4), 12, 20.4, 2.9, 1.2)
    bell = rect(x - 3.9, y - 3.9, x + 3.9, y + 3.9)
    walls(bell, 20.4, 28, 2.6, 1.7)
    for e in edges(bell):  # белые резные фронтоны
        e.shape('lm_white', [(-0.4, 28), (e.long + 0.4, 28), (e.long / 2, 33)], -0.3, 0.45)
        e.shape('lm_dye_yellow', [(1.2, 28.5), (e.long - 1.2, 28.5), (e.long / 2, 31.6)], 0.45, 0.55)
        for u in (0.6, e.long / 2, e.long - 0.6):
            rbox('lm_white', (0.3, 0.3, 2.2), (*e.at(u, 0, 0.1)[:2], 29.6 if u != e.long / 2 else 33.6), 0.0)
    diamonds([(5.4, 28), (4.7, 29.3), (4.0, 30.6), (3.3, 31.9), (2.6, 33.2), (1.9, 34.4)], x, y, 8)
    lantern(x, y, 34.2, 1.5, 3.4, 2.05)
    s = Side((-31, 5), (-31, -5))
    steps(-35, -4, -30, 4, 4, 1.2)
    finish('lm_cathedral')

# ---------- Театр оперы и балета: охра, белые колонны, зелёная кровля ----------
if need('opera'):
    Q = parts('opera')
    ochre, green, light = tint('#D2B468', 0.8), tint('#4F8A74', 0.85, 0.5), 'lm_white'
    for i, q in enumerate(Q):
        ring, high = q['ring'], q['high']
        if i in (3, 4, 8):
            continue
        pitch = q.get('roof') in ('gabled', 'hipped')
        rise = (q.get('rise') or 2) if pitch else 0
        body = high - rise
        tall = high > 14
        block(ring, 0, body, ochre, 'lm_window', 6.4 if tall else 5, 4.4, 0.34, 0.62, (light, 0.8), 0.45, cornice=light, parapet=0.4, roof=None if pitch else green)
        if pitch:
            for p, q_ in pitched(ring, body + 0.4, rise, q['roof'], green):
                quad(ochre, (p[0], p[1], body), (q_[0], q_[1], body), q_, p)
                quad(ochre, (q_[0], q_[1], body), (p[0], p[1], body), p, q_)
    x0, y0, x1, y1 = bounds(Q[6]['ring'])
    steps(x0 - 6, y0 - 10, x1 + 6, y0 + 2, 6, 1.8)
    columns(row(x0 + 1, y0 - 4.4, x1 - 1, y0 - 4.4, 8), 1.8, 14, 0.95)
    slab(light, x0 - 1.4, y0 - 6, x1 + 1.4, y0 + 3, 14, 16.4)
    gable(ochre, x0 - 1.4, x1 + 1.4, y0 - 6, 16.4, 5.6, 9)
    for x in (x0 + 0.5, x1 - 0.5):
        ball(light, 1.1, (x, y0 - 4.6, 17.8), (0.7, 0.6, 1.4), 2)
    finish('lm_opera')

# ---------- Центральный музей: один большой синий купол и восемь башенок ----------
if need('museum'):
    Q = parts('museum')
    stone, blue = tint('#DCD3BE', 0.7), tint('#46659A', 0.75, 0.4)
    ring = outline('museum')
    block(ring, 0, 11, stone, None, parapet=0.9)
    band(ring, 'lm_white', 10.2, 11.2, 0.6, 1.5)
    band(ring, blue, 9.2, 9.6, 0.3, 1.5)
    for s in edges(ring, 3):
        n = max(1, round(s.long / 4.2))
        for k in range(n):
            s.arch(s.long * (k + 0.5) / n, 1.4, 8.2, 1.9, 'lm_white', 'lm_window', 0.3, 0.45, 0.4)
    x, y = middle(Q[6]['ring'])
    drum = oval(17.6, 17.6, 2, 8, x, y)
    block(drum, 11, 16.4, stone, 'lm_window', 5.4, 2.6, 0.4, 0.66, ('lm_white', 0.5), 0.4, cornice='lm_white', roof='lm_snow')
    lathe('lm_white', [(15.6, 16.4), (15.6, 17.6), (15, 17.6)], (x, y, 0), 48)
    dome(blue, x, y, 17.4, 15.2, 10.6, 'lm_white', 48)
    lathe('lm_gold', [(1.4, 27.8), (1.0, 28.6), (0.3, 29.4), (0.1, 32.6)], (x, y, 0), 12)
    for i in (0, 1, 2, 3, 4, 5, 7, 8):
        x, y = middle(Q[i]['ring'])
        tower = oval(3.5, 3.5, 2, 8, x, y)
        block(tower, 0, 13.4, stone, None, parapet=0, roof='lm_white')
        for e in edges(tower):
            e.arch(e.long / 2, 2, 11, 1.1, 'lm_white', 'lm_window', 0.18, 0.25, 0.4)
        band(tower, 'lm_white', 12.6, 13.4, 0.35)
        dome(blue, x, y, 13.4, 3.3, 3.2, 'lm_white', 20)
        lathe('lm_gold', [(0.3, 16.5), (0.06, 18.4)], (x, y, 0), 8)
    y = bounds(ring)[1]
    steps(-9, y - 5, 9, y + 1, 5, 1.4)
    finish('lm_museum')

# ---------- бани «Арасан»: гладкий ракушечник и ребристые купола ----------
if need('arasan'):
    Q = parts('arasan')
    stone, metal = tint('#DFD5B9', 0.8), tint('#6F8F86', 0.85, 0.35, 0.5)
    for i, q in enumerate(Q):
        ring, high = q['ring'], q['high']
        if q.get('roof') != 'dome':
            solid = size(ring) < 60
            block(ring, q['low'], high, stone, None, parapet=0.8)
            band(ring, stone, high - 0.9, high + 0.8, 0.45, 1.2)
            if not solid:
                for s in edges(ring, 3.4):
                    n = max(1, round(s.long / 3.6))
                    for k in range(n):
                        s.arch(s.long * (k + 0.5) / n, q['low'] + 1.6, high - 2.2, 1.0, stone, 'lm_bronze', 0.4, 0.5)
            continue
        x, y = middle(ring)
        r, rise = math.sqrt(size(ring) / math.pi), q['rise']
        z = high - rise
        lathe(stone, [(r, 0), (r, z), (r * 1.05, z), (r * 1.05, z + 0.7), (r * 0.98, z + 0.7)], (x, y, 0), 32)
        for k in range(int(r * 2.2)):
            a = 2 * math.pi * k / int(r * 2.2)
            rbox('lm_bronze', (0.1, 0.7, 1.7), (x + math.cos(a) * r, y + math.sin(a) * r, z - 1.6), 0.0, rot=(0, 0, a))
        dome(metal, x, y, z + 0.6, r * 0.98, rise * 1.05, stone, 32)
        lathe(metal, [(r * 0.14, 0), (r * 0.14, 1), (r * 0.17, 1.1), (0, 1.8)], (x, y, high + 0.6), 12)
    finish('lm_arasan')

# ---------- Алматы Тауэрс: две гранёные стеклянные башни над светлым стилобатом ----------
if need('towers'):
    Q = parts('towers')
    sand = tint('#DBCD99', 0.7)
    for i, q in enumerate(Q):
        ring, low, high = q['ring'], q['low'], q['high']
        if i in (5, 7):  # тёмный открытый венец
            block(ring, low - 0.5, high, 'lm_louver', None, parapet=2.4, roof='lm_grey')
            pilasters(ring, 'lm_steel', low, high + 2.4, 1.5, 0.18, 0.5, 1)
        elif high > 90:
            block(ring, 0, 92, 'lm_louver', None, parapet=0)
            for s in edges(ring):
                n = max(1, round(s.long / 1.7))
                for f in range(24):
                    z = 11 + f * 3.4
                    for k in range(n):
                        s.panel('lm_skin', s.long * k / n + 0.05, s.long * (k + 1) / n - 0.05, z + 0.42, z + 3.36, 0.06, random.random())
                    quad('lm_steel', s.at(0, z, 0.16), s.at(s.long, z, 0.16), s.at(s.long, z + 0.36, 0.16), s.at(0, z + 0.36, 0.16))
                if s.long > 6:
                    for u in (0, s.long):
                        s.box('lm_steel', max(0, u - 0.4), min(s.long, u + 0.4), 11, 92, 0, 0.5)
        elif q.get('stuff') == 'glass' or i in (4, 9):
            rise = 5 if i == 4 else 0
            block(ring, low, high - rise, 'lm_louver', 'lm_curtain', 4, 2.4, 0.94, 0.88, ('lm_steel', 0.14), 0.2, parapet=0, roof=None if rise else 'lm_mirror')
            if rise:
                for p, q_ in pitched(ring, high - rise, rise, 'gabled', 'lm_mirror'):
                    quad('lm_mirror', (p[0], p[1], high - rise), (q_[0], q_[1], high - rise), q_, p)
        elif low:
            block(ring, low, high, sand, 'lm_curtain', 3.5, 3.4, 0.7, 0.6, (sand, 0.7), 0.5, cornice='lm_white')
        else:
            block(ring, low, high, 'lm_louver', 'lm_curtain', 4, 3.4, 0.92, 0.86, (sand, 0.6), 0.3, parapet=0)
    for i in (5, 7):
        x, y = middle(Q[i]['ring'])
        tube('lm_grey', [(x, y, 100), (x, y, 118)], (0.4, 0.1), 8, 1)
    finish('lm_towers')

# ---------- «Достық Плаза»: стеклянный куб и травертин с узкими окнами-щелями ----------
if need('dostyk_plaza'):
    Q = parts('dostyk_plaza')
    stone, pale = tint('#C49C7C', 0.8), tint('#DCCCB0', 0.7)

    def slits(ring, wall, z1):
        block(ring, 0, 4.6, 'lm_louver', 'lm_curtain', 4.6, 4.4, 0.92, 0.86, (wall, 0.6), 0.3, parapet=0, roof=None)
        block(ring, 4.6, z1, wall, None, parapet=1)
        for s in edges(ring, 4):
            n = int(s.long / 1.9)
            for k in range(n):
                u, r = s.long * (k + 0.5) / n, random.random()
                if r < 0.42:
                    z, h = 6 + random.random() * (z1 - 11), 2 + random.random() * 2.4
                    s.box(pale, u - 0.55, u + 0.55, z - 0.2, z + h + 0.2, 0, 0.18)
                    s.panel('lm_window', u - 0.35, u + 0.35, z, z + h, 0.24, random.random())
            for k in range(1, 6):  # швы плит
                s.panel(pale, 0, s.long, 4.6 + k * (z1 - 4.6) / 6 - 0.05, 4.6 + k * (z1 - 4.6) / 6 + 0.05, 0.03)

    def crystal(ring, z1, step=2.6):
        block(ring, 0, z1, 'lm_louver', None, parapet=0, roof='lm_mirror')
        for s in edges(ring):
            n, m = max(1, round(s.long / step)), round(z1 / step)
            s.glass(0, s.long, 0, z1, n, m, 0.08, 'lm_curtain', 0.12)
            s.box('lm_steel', 0, s.long, z1 - 0.2, z1 + 0.5, 0, 0.25)
    for i, q in enumerate(Q):
        if i in (3, 9):  # фонари на крыше
            block(q['ring'], 15.4, 18, 'lm_steel', 'lm_curtain', 2.6, 3, 0.9, 0.7, parapet=0)
        elif i in (7, 8, 10, 11):
            slits(q['ring'], stone if i in (7, 10) else pale, {7: 17.5, 8: 15.4, 10: 19, 11: 18}[i])
        elif i == 0:
            crystal(q['ring'], 24)
        elif i == 6:
            block(q['ring'], 9, 13.4, stone, None)
        else:
            crystal(q['ring'], {1: 16, 2: 19, 4: 21, 5: 9}[i])
    finish('lm_dostyk_plaza')

# ---------- Көк Базар: мятные пояса, ленты окон и девять стеклянных шатров ----------
if need('bazaar'):
    Q = parts('bazaar')
    grey = tint('#B9B4AA', 0.6)
    for i, q in enumerate(Q):
        ring, high = q['ring'], q['high']
        if i in (0, 1, 4, 12):
            z = {0: 9, 1: 12.4, 4: 6, 12: 3.4}[i]
            block(ring, 0, z, 'lm_white', 'lm_window', 3.2 if z > 6 else 5, 2.2, 0.86, 0.56, ('lm_white', 0.25), 0.25, parapet=0.9)
            band(ring, 'lm_mint', z - 1.2, z + 1, 0.9, 1)
            if z > 5:
                band(ring, 'lm_mint', z * 0.42, z * 0.42 + 1.4, 0.9 if z < 10 else 1.6, 1)
        else:
            (cx, cy), u, a, b = frame(ring)
            block(ring, 12.4, 15.4, 'lm_white', 'lm_window', 3, 1.5, 0.84, 0.76, ('lm_white', 0.12), 0.12, parapet=0, roof=None)
            for (ax, ay), (bx, by) in zip(ring, ring[1:] + ring[:1]):
                quad('lm_frost', (ax, ay, 15.4), (bx, by, 15.4), (cx, cy, 21), (cx, cy, 21))
                for t in range(6):  # переплёт
                    k = t / 6
                    p = (ax + (bx - ax) * k, ay + (by - ay) * k)
                    m = 1 - abs(k - 0.5) * 2
                    top = (p[0] + (cx - p[0]) * max(0.02, m if k else 1), p[1] + (cy - p[1]) * max(0.02, m if k else 1))
                    tube('lm_steel', [(*p, 15.45), (*top, 15.45 + 5.6 * max(0.02, m if k else 1))], 0.09, 4, 1)
            band(ring, 'lm_white', 15.1, 15.5, 0.5)
    hall = Q[1]['ring']
    x0, y0, x1, y1 = bounds(hall)
    s = Side((x0, y0), (x1, y0))
    s.sign('КӨК БАЗАР', 'lm_green', s.long / 2, 14.7, 2.4, 1.0, 0.2)
    finish('lm_bazaar')

# ---------- Академия наук: песочные корпуса вокруг дворов, высокий портал ----------
if need('academy'):
    Q = parts('academy')
    sand, tiles, light = tint('#DDBE84', 0.8), tint('#C87C4C', 0.85), tint('#EADDBE', 0.7)
    for i, q in enumerate(Q):
        ring, low, high = q['ring'], q['low'], q['high'] * 1.35
        if i == 8:
            continue
        pitch = q.get('roof') in ('gabled', 'hipped')
        block(ring, low, high, sand, 'lm_window', 4.2, 3.6, 0.38, 0.6, (light, 0.7), 0.35, cornice=light, parapet=0.2, roof=None if pitch else 'lm_snow')
        if pitch:
            for p, q_ in pitched(ring, high + 0.2, 3.2, 'hipped', tiles):
                quad(sand, (p[0], p[1], high), (q_[0], q_[1], high), q_, p)
    ring = Q[8]['ring']
    block(ring, 0, 20, sand, 'lm_window', 4.4, 3.8, 0.38, 0.6, (light, 0.8), 0.4, cornice=light)
    x0, y0, x1, y1 = bounds(ring)
    for y, k in ((y0, -1),):
        slab(sand, x0 - 1, y - 4, x1 + 1, y + 1, 20, 27)
        slab(sand, x0 - 1, y - 4, x0 + 4.4, y + 1, 0, 20)
        slab(sand, x1 - 4.4, y - 4, x1 + 1, y + 1, 0, 20)
        columns(row(x0 + 7.4, y - 2.4, x1 - 7.4, y - 2.4, 4), 1.2, 20, 1.25, light)
        slab(light, x0 - 1.8, y - 4.8, x1 + 1.8, y + 1.6, 26.2, 27.6)
        slab('lm_granite', x0 - 4, y - 9, x1 + 4, y, 0, 1.2)
        s = Side((x0 - 1, y - 4), (x1 + 1, y - 4))
        for u in range(12):
            s.box(light, 1.6 + u * (s.long - 3.2) / 12, 1.6 + (u + 0.7) * (s.long - 3.2) / 12, 21.6, 24.8, 0, 0.25)
    finish('lm_academy')

# ---------- Акимат города: белый камень, частые рёбра, парадная рама ----------
if need('akimat'):
    Q = parts('akimat')
    stone = tint('#E2DACA', 0.6)
    for i, q in enumerate(Q):
        ring, low, high = q['ring'], q['low'], q['high']
        if i in (14, 8, 9):
            continue
        if i in (10, 11, 12, 13, 6, 15):
            block(ring, low, high, stone, None, parapet=0.3)
            continue
        base = min(8, high * 0.3) if not low else low
        if not low:
            block(ring, 0, base, 'lm_granite', 'lm_window', 4, 3.6, 0.6, 0.62, ('lm_granite', 0.6), 0.35, parapet=0, roof=None)
        block(ring, base, high, stone, 'lm_bronze', 4, 2.8, 0.58, 0.68, (stone, 0.6), 0.9, cornice=stone)
    x0, x1, y = -50, 49, 37.4  # парадный фасад на площадь: высокие пилоны и балка
    s = Side((x1, y), (x0, y))
    n = 19
    for k in range(n + 1):
        u = s.long * k / n
        s.box(stone, u - 0.7, u + 0.7, 0, 22, 0, 2.6)
    s.panel('lm_louver', 0, s.long, 0, 22, 0.06)
    for k in range(n):
        for f in range(5):
            s.panel('lm_curtain', s.long * k / n + 0.8, s.long * (k + 1) / n - 0.8, 0.6 + f * 4.3, 4.3 + f * 4.3, 0.12, random.random())
    s.box(stone, -1.6, s.long + 1.6, 22, 25.6, -1, 3.4)
    slab('lm_granite', x0 - 2, y, x1 + 2, y + 6, 0, 0.9)
    flag(0, 20, 24, 14)
    finish('lm_akimat')

# ---------- КБТУ, бывший Дом правительства: розоватый камень, колоннада ----------
if need('kbtu'):
    Q = parts('kbtu')
    stone, light, roof = tint('#C4A68C', 0.8), tint('#E2D4C0', 0.7), tint('#8A4A42', 0.8)
    block(Q[1]['ring'], 0, 20, stone, 'lm_window', 4, 3.5, 0.42, 0.62, (light, 0.8, 4), 0.45, base=0.6, cornice=light)
    block(Q[0]['ring'], 0, 25, stone, 'lm_window', 4.2, 3.5, 0.42, 0.62, (light, 0.8, 4), 0.45, base=0.6, cornice=light)
    block(Q[2]['ring'], 0, 22, light, 'lm_window', 4.4, 3, 0.4, 0.6, parapet=0, roof=None)
    for (ax, ay), (bx, by) in zip(Q[2]['ring'], Q[2]['ring'][1:] + Q[2]['ring'][:1]):
        quad(roof, (ax, ay, 22), (bx, by, 22), (*middle(Q[2]['ring']), 25), (*middle(Q[2]['ring']), 25))
    x0, y0, x1, y1 = bounds(Q[0]['ring'])
    columns(row(-24, y0 - 4, 25, y0 - 4, 12), 1.6, 20.4, 1.1, light)
    slab(light, -27, y0 - 6, 28, y0 + 1, 20.4, 24.6)
    slab('lm_granite', -30, y0 - 9, 31, y0 + 1, 0, 1.6)
    flag(0, -40, 25.8, 14)
    finish('lm_kbtu')

# ---------- Резиденция: широкая плоская крыша-звезда на колоннах и синий купол ----------
if need('residence'):
    Q = parts('residence')
    stone, blue = tint('#E6DECB', 0.6), tint('#3E6084', 0.95, 0.35)
    block(Q[1]['ring'], 0, 15, stone, 'lm_curtain', 5, 3.8, 0.7, 0.76, (stone, 0.6), 0.6, parapet=0, roof=None)
    plate = Q[2]['ring']
    block(plate, 14.6, 17.4, stone, None, parapet=0.4)
    cap(stone, [p for p in plate[::-1]], 14.6)
    for (ax, ay), (bx, by) in zip(plate, plate[1:] + plate[:1]):
        r = math.hypot(ax, ay)
        columns([(ax * (1 - 1.8 / r), ay * (1 - 1.8 / r))], 0.6, 14.6, 0.75, stone)
    block([(x * 1.03, y * 1.03) for x, y in plate], 0, 0.6, 'lm_granite', None, parapet=0, roof='lm_granite')
    ring = Q[0]['ring']
    cx, cy = middle(ring)
    block(oval(15, 15, 2, 28, cx, cy), 17.4, 20.4, stone, 'lm_curtain', 3, 2.4, 0.8, 0.7, (stone, 0.3), 0.3, parapet=0)
    dome(blue, cx, cy, 20.4, 14.8, 7.4, 'lm_leaf', 40)
    flag(cx, cy, 27.6, 11)
    finish('lm_residence')

# ---------- Политех: высокая пластина учебного корпуса и низкие крылья ----------
if need('satbayev'):
    Q = parts('satbayev')
    white, warm = tint('#E1DED4', 0.6), tint('#E4CDA0', 0.75)
    for i, q in enumerate(Q):
        ring, low, high = q['ring'], q['low'], q['high']
        if high > 30:
            block(ring, 0, 4.4, 'lm_louver', 'lm_curtain', 4.4, 3.4, 0.9, 0.84, (white, 0.5), 0.3, parapet=0, roof=None)
            block(ring, 4.4, high, white, 'lm_window', 3.6, 2.9, 0.72, 0.56, (white, 0.34), 0.7, parapet=1.2)
        else:
            block(ring, low, high, warm if q.get('wall') else white, 'lm_window', 3.3, 3.2, 0.62, 0.6, (white, 0.35), 0.35, parapet=0.7)
    finish('lm_satbayev')

# ---------- Дом офицеров: тяжёлая светлая плита над тёмным стеклом и пилонами ----------
if need('officers'):
    Q = parts('officers')
    stone = tint('#D6CCB4', 0.7)
    for i, q in enumerate(Q):
        ring, low, high = q['ring'], q['low'], q['high']
        if i == 4:
            continue
        if q.get('wall') == '#4E5A50':
            block(ring, 0, high, 'lm_louver', 'lm_curtain', 4, 3, 0.94, 0.9, parapet=0, roof=None)
            pilasters(ring, stone, 0, high, 4.4, 0.8, 1.8)
        elif low:
            block(ring, low, high, stone, None, parapet=0.6)
            band(ring, stone, low, high, 1.4, 1.5)
            pilasters(ring, stone, low, high, 2.2, 0.5, 1.75, 6)
            cap(stone, ring[::-1], low - 0.02)
        else:
            block(ring, 0, high, stone, 'lm_window', 4, 3.6, 0.6, 0.6, parapet=0.6)
    finish('lm_officers')

# ---------- Дворец школьников: дуги корпусов, круглые башенки, золотой купол и башня обсерватории ----------
if need('pupils'):
    Q = parts('pupils')
    shell, light, slate = tint('#E3CF96', 0.75), tint('#EFE7D4', 0.6), tint('#6A6A6A', 0.6)
    for i, q in enumerate(Q):
        ring, low, high = q['ring'], q['low'], q['high']
        x, y = middle(ring)
        if i in (1, 2, 23):
            continue
        area = size(ring)
        if q.get('wall') == '#BABABA' and area < 60 or not q.get('wall'):  # круглые башенки вдоль дуги
            r = math.sqrt(area / math.pi)
            lathe(light, [(r, 0), (r, high - 1.6), (r * 1.12, high - 1.2), (r * 1.12, high), (r * 0.9, high)], (x, y, 0), 18)
            lathe(slate, [(r * 0.96, high), (0, high + r * 0.8)], (x, y, 0), 18)
            for k in range(6):
                a = 2 * math.pi * (k + 0.5) / 6
                rbox('lm_bronze', (0.14, 0.8, high - 6), (x + math.cos(a) * r, y + math.sin(a) * r, high / 2 - 0.4), 0.0, rot=(0, 0, a))
        else:
            block(ring, low, high, light if i in (22, 28) else shell, None if low > 9 else 'lm_window', 4.4, 3.6, 0.52, 0.66, None if low > 9 else (light, 0.6), 0.6, parapet=0.9)
            if not low:
                band(ring, light, high - 1, high + 1, 0.5, 1)
    x, y = middle(Q[23]['ring'])
    r = math.sqrt(size(Q[23]['ring']) / math.pi)
    lathe(light, [(r + 1.2, 16.8), (r + 1.2, 18.6), (r, 18.6)], (x, y, 0), 40)
    for k in range(20):  # складчатый золотой шатёр
        a, b, m = (2 * math.pi * (k + t) / 20 for t in (0, 1, 0.5))
        p, q_ = ((x + math.cos(t) * r, y + math.sin(t) * r, 18.4) for t in (a, b))
        tip, top = (x + math.cos(m) * r * 0.96, y + math.sin(m) * r * 0.96, 22.4), (x, y, 35)
        quad('lm_leaf', p, tip, top, top)
        quad('lm_leaf', tip, q_, top, top)
        quad('lm_window', p, q_, tip, tip, random.random())
    lathe('lm_gold', [(0.6, 34.4), (0.1, 41)], (x, y, 0), 8)
    x, y = middle(Q[1]['ring'])  # башня обсерватории
    lathe(shell, [(3.4, 0), (3.2, 27), (5, 28.4), (5, 32), (3.4, 32)], (x, y, 0), 24)
    for k in range(12):
        a = 2 * math.pi * k / 12
        rbox('lm_window', (0.1, 1.5, 1.9), (x + math.cos(a) * 5, y + math.sin(a) * 5, 30.2), 0.0, rot=(0, 0, a))
    for k in range(8):
        a = 2 * math.pi * k / 8
        rbox(light, (0.5, 0.5, 27), (x + math.cos(a) * 3.4, y + math.sin(a) * 3.4, 13.5), 0.0, rot=(0, 0, a))
    dome('lm_leaf', x, y, 32, 3.7, 4.4, 'lm_gold', 24)
    finish('lm_pupils')

# ---------- музей имени Кастеева: зубчатая каменная лента нависает над тёмным цоколем, на крыше синие фонари ----------
if need('kasteev'):
    Q = parts('kasteev')
    stone, brown, blue = tint('#D2CBB6', 0.7), tint('#775F50', 0.8), tint('#5A8099', 0.7, 0.3)
    block(Q[30]['ring'], 0, 4.4, brown, 'lm_curtain', 4.4, 3.8, 0.86, 0.8, parapet=0, roof=None)
    hull = Q[28]['ring']
    block(hull, 4, 14.4, stone, None, parapet=1)
    cap(brown, hull[::-1], 4)
    for s in edges(hull, 9):  # на гладких участках — каменные складки
        n = max(2, round(s.long / 2.1))
        for k in range(n):
            u, w = s.long * k / n, s.long / n
            quad(stone, s.at(u, 4, 0), s.at(u + w / 2, 4, 0.95), s.at(u + w / 2, 15.4, 0.95), s.at(u, 15.4, 0))
            quad(stone, s.at(u + w / 2, 4, 0.95), s.at(u + w, 4, 0), s.at(u + w, 15.4, 0), s.at(u + w / 2, 15.4, 0.95))
    band(hull, stone, 3.6, 4.4, 0.35, 4)
    slab(stone, -59, 9, -28, 24, 4.1, 5.3)
    columns([(-57, 10.6), (-57, 22.4), (-44, 10.6), (-44, 22.4)], 0, 4.1, 0.4, stone, False)
    slab('lm_granite', -61, 7, -28, 26, 0, 0.4)
    for i, q in enumerate(Q):
        x, y = middle(q['ring'])
        if i in (16, 28, 30):
            continue
        ring = q['ring']
        if i in (20, 49):
            block(ring, 14.4, 17 if i == 20 else 16, stone, 'lm_window', 2.6, 2.4, 0.8, 0.6, parapet=0, roof=None if i == 20 else 'lm_snow')
            if i == 20:
                for a, b in zip(ring, ring[1:] + ring[:1]):
                    quad(blue, (*a, 17), (*b, 17), (x, y, 24), (x, y, 24))
            continue
        for a, b in zip(ring, ring[1:] + ring[:1]):  # световые фонари
            quad(stone, (*a, 14.4), (*b, 14.4), (*b, 15.4), (*a, 15.4))
            quad(blue, (*a, 15.4), (*b, 15.4), (x, y, 17), (x, y, 17))
    finish('lm_kasteev')

# ---------- Национальный банк: длинный золотистый корпус с тёмно-зелёными поясами ----------
if need('nbank'):
    Q = parts('nbank')
    gold, green, light = tint('#C9A868', 0.8), tint('#66756A', 0.6, 0.5), tint('#E2D6BA', 0.6)
    block(Q[0]['ring'], 0, 3.6, light, 'lm_curtain', 3.6, 3, 0.8, 0.7)
    body = Q[3]['ring']
    block(body, 0, 4.4, 'lm_granite', 'lm_curtain', 4.4, 3.8, 0.74, 0.74, ('lm_granite', 0.7), 0.4, parapet=0, roof=None)
    block(body, 4.4, 21.4, gold, 'lm_window', 3.4, 2.9, 0.56, 0.66, (light, 0.6), 0.9, parapet=0)
    for i, (low, high) in ((2, (13, 14.6)), (1, (21.2, 24))):
        ring = Q[i]['ring']
        block(ring, low, high, green, None, parapet=0.3)
        cap(green, ring[::-1], low)
    finish('lm_nbank')

# ---------- Центральный бассейн: два полукруглых свода и светлый корпус ----------
if need('pool'):
    Q = parts('pool')
    white, blue = tint('#E4E6E4', 0.6), tint('#5F93AE', 0.75, 0.45)
    for i in (1, 2, 4, 6):
        block(Q[i]['ring'], 0, Q[i]['high'], white, 'lm_curtain', 3.6, 3, 0.8, 0.7, (white, 0.35), 0.35, parapet=0.5)
    block(Q[3]['ring'], 0, 11, white, 'lm_curtain', 5.4, 3, 0.82, 0.8, (white, 0.4), 0.9, cornice=white)
    for i, base, rise, paint in ((5, 5, 7.4, blue), (0, 1.2, 6.4, 'lm_steel')):
        ring = Q[i]['ring']
        block(ring, 0, base, white, 'lm_curtain' if base > 3 else None, 5, 3.2, 0.86, 0.8, parapet=0, roof=None)
        for p, q_ in pitched(ring, base, rise, 'round', paint, 0):
            quad('lm_curtain', (p[0], p[1], base), (q_[0], q_[1], base), q_, p, random.random())
            quad('lm_louver', (q_[0], q_[1], base), (p[0], p[1], base), p, q_)
        (cx, cy), (ux, uy), a, b = frame(ring)
        for k in range(int(a / 4) + 1):  # рёбра свода
            d = -a + 2 * a * k / int(a / 4)
            tube('lm_white', [(cx + ux * d - uy * b * math.sin(t), cy + uy * d + ux * b * math.sin(t), base + 0.12 + rise * math.cos(t)) for t in (math.radians(-90 + 15 * j) for j in range(13))], 0.16, 4, 1)
    finish('lm_pool')

# ---------- «Алматы Театр»: светлые ступени объёмов, круглая сцена и волна стеклянного фойе ----------
if need('theatre'):
    Q = parts('theatre')
    white, pale = tint('#E6EAEC', 0.6), tint('#B9CCD4', 0.6)
    for i, q in enumerate(Q):
        ring, high = q['ring'], q['high']
        if q.get('stuff') == 'glass':
            block(ring, 0, high - 2, 'lm_louver', None, parapet=0)
            for s in edges(ring):
                s.glass(0, s.long, 0.2, high - 2, max(1, round(s.long / 2.2)), 4, 0.08, 'lm_curtain', 0.12)
                s.fins('lm_white', 0, s.long, 0, high - 1, max(2, round(s.long / 2.2) + 1), 0.16, 0.05, 1.1)
            block(grow(ring, 1.6), high - 2, high, white, None, parapet=0.2)
        elif i in (3, 9):  # круглая сцена и зал: вертикальные ламели
            block(ring, 0, high, pale, None, parapet=0.8)
            for s in edges(ring, 1):
                s.fins(white, 0, s.long, 18, high + 0.8, max(2, round(s.long / 1.6) + 1), 0.3, 0, 0.7)
        else:
            block(ring, 0, high, white if i in (0, 7, 8, 10) else pale, 'lm_window' if i in (8, 10) else None, 4.5, 4.4, 0.34, 0.5, parapet=0.9)
    finish('lm_theatre')

# ---------- Музей искусств Алматы: два сцепленных угла — ракушечник и ребристый металл ----------
if need('arts'):
    Q = parts('arts')
    lime = tint('#D8CEB6', 0.7)
    for i, q in enumerate(Q):
        ring, high = q['ring'], q['high'] * 1.45
        if i == 0:
            block(ring, 0, 4, 'lm_concrete', None, parapet=0.3)
        elif i == 5:  # стеклянная улица между объёмами
            block(ring, 0, high, 'lm_louver', 'lm_curtain', 4.4, 3, 0.94, 0.92, parapet=0, roof='lm_mirror')
        elif q.get('wall') == '#D3C48D':
            block(ring, 0, high, lime, None, parapet=0.8)
            for s in edges(ring, 6):
                for k in range(1, 7):
                    s.panel('lm_sand', 0, s.long, high * k / 7 - 0.05, high * k / 7 + 0.05, 0.03)
                for k in range(int(s.long / 11)):
                    u = 4 + k * 11 + random.random() * 3
                    s.panel('lm_window', u, u + 1.1, 1, high - 3 - random.random() * 5, 0.06, random.random())
        else:
            block(ring, 0, high, 'lm_steel', None, parapet=0.8)
            for s in edges(ring, 3):
                s.panel('lm_curtain', 0.5, s.long - 0.5, 0.2, 3.8, 0.1, random.random())
                n = max(2, round(s.long / 1.3))
                for k in range(n):
                    u, w = s.long * k / n, s.long / n
                    quad('lm_steel', s.at(u, 4, 0.05), s.at(u + w * 0.5, 4, 0.5), s.at(u + w * 0.5, high + 0.8, 0.5), s.at(u, high + 0.8, 0.05))
                    quad('lm_steel', s.at(u + w * 0.5, 4, 0.5), s.at(u + w, 4, 0.05), s.at(u + w, high + 0.8, 0.05), s.at(u + w * 0.5, high + 0.8, 0.5))
    finish('lm_arts')

# ---------- «Форум»: стеклянный барабан на углу, белые панели в каменной раме, изогнутый козырёк ----------
if need('forum'):
    lime, white, dark = tint('#CDBE9F', 0.7), tint('#E8E8E4', 0.5, 0.5), 'lm_louver'
    ring = outline('forum')
    block(ring, 0, 24, lime, None, parapet=1.2)
    cx, cy, r = 49.5, 93, 18.6
    for s in edges(ring, 9):
        x, y, _ = s.at(s.long / 2, 0, 0)
        if math.hypot(x - cx, y - cy) < 46:  # тёмный стеклянный проём с белыми плитами этажей
            s.panel(dark, 0, s.long, 0, 24, 0.05)
            s.glass(0.6, s.long - 0.6, 0.2, 23.8, max(2, round(s.long / 2.4)), 6, 0.09, 'lm_curtain', 0.12)
            for f in (1, 2, 3):
                s.box(white, 0, s.long, f * 6 - 0.4, f * 6 + 0.4, 0, 1.2)
            s.box(lime, 0, s.long, 24, 25.6, 0, 1.3)
            continue
        nw = s.uy < -0.3 and s.ux < 0  # длинная сторона вдоль проспекта
        n = max(1, round(s.long / 9.5))
        w = s.long / n
        for k in range(n):
            a, b = k * w, (k + 1) * w
            for u in (a + 0.6, b - 0.6):
                s.box(lime, u - 0.6, u + 0.6, 0, 25.2, 0, 1.0)
            if nw and k % 9 < 5 or not nw and k % 3 == 1:
                s.box(white, a + 1.4, b - 1.4, 0.8, 19.6, 0, 0.6)  # белая плита
                s.panel(dark, a + 1.4, b - 1.4, 20.2, 23.6, 0.05)
                for f in range(4):
                    s.panel('lm_skin', a + 1.5 + f * (w - 3) / 4, a + 1.4 + (f + 0.94) * (w - 3) / 4, 20.3, 23.5, 0.09, random.random())
            else:
                s.panel(dark, a + 1.2, b - 1.2, 0, 24, 0.05)
                s.glass(a + 1.3, b - 1.3, 0.2, 23.8, 4, 6, 0.09, 'lm_curtain', 0.12)
                if nw and k % 3 == 0:  # цветные короба-витрины
                    s.box(('lm_dye_red', 'lm_dye_yellow', white)[(k // 3) % 3], a + 1.6, b - 1.6, 9, 19, 0, 1.4)
                    s.panel(dark, a + 2.3, b - 2.3, 9.7, 18.3, 1.43)
        s.box(lime, 0, s.long, 24, 25.6, 0, 1.3)
    drum = oval(r, r, 2, 40, cx, cy)
    block(drum, 0, 31, dark, None, parapet=0)
    for s in edges(drum):
        s.glass(0, s.long, 0.2, 31, 2, 19, 0.08, 'lm_skin', 0.1)
    for f in range(1, 20):
        lathe('lm_steel', [(r + 0.14, f * 1.63 - 0.06), (r + 0.26, f * 1.63), (r + 0.14, f * 1.63 + 0.06)], (cx, cy, 0), 40)
    # козырёк: белая лента от барабана вниз к каменному корпусу
    lathe(white, [(r - 1.5, 31), (r + 0.9, 31.2), (r + 1.1, 32), (r + 0.4, 32.6), (0, 32.6)], (cx, cy, 0), 48)
    (ax, ay), (bx, by) = (12, 78), (30, 58)
    top = [(ax, ay, 25.6), (bx, by, 25.6), (cx - 2, cy - r + 1, 32.4), (cx - r + 2, cy + 6, 32.4)]
    for k in range(8):
        t0, t1 = k / 8, (k + 1) / 8
        lift = lambda t: 25.6 + 6.8 * t ** 1.7
        p = lambda t, a, b: (a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t)
        L0, L1 = p(t0, top[0], top[3]), p(t1, top[0], top[3])
        R0, R1 = p(t0, top[1], top[2]), p(t1, top[1], top[2])
        for m, dz, flip in ((white, 0, False), (white, -0.9, True)):
            q = [(*L0, lift(t0) + dz), (*R0, lift(t0) + dz), (*R1, lift(t1) + dz), (*L1, lift(t1) + dz)]
            quad(m, *(q[::-1] if flip else q))
        for a0, a1, flip in ((L0, L1, True), (R0, R1, False)):
            q = [(*a0, lift(t0) - 0.9), (*a1, lift(t1) - 0.9), (*a1, lift(t1)), (*a0, lift(t0))]
            quad(white, *(q[::-1] if flip else q))
            g = [(*a0, 24), (*a1, 24), (*a1, lift(t1) - 0.9), (*a0, lift(t0) - 0.9)]
            quad('lm_curtain', *(g[::-1] if flip else g), random.random())
    finish('lm_forum')
