"""Известные здания Туркестана (как запускать — в build_landmarks.py). Контуры с открытой карты (tools/landmarks_turkistan.json),
фасады и часть высот приблизительные. Названий магазинов и фирм на стенах нет."""
import math
import random

from kit3d import ball, lathe, tube
from landmark_kit import OUTLINES, Side, block, bounds, columns, dome, quad, rect
from town_kit import (TAU, Frame, arcade, band, bulb, centre, classic, door, drum, even, facing, girih, grand_mosque_, hall_, loft, longest, mall, minaret,
                      need, office, portal, radius, scale, shell, skin, spire, tower, walls)

# ================= мавзолей Яссауи =================
if need('yassawi'):  # недостроенный портал с балками на юго-востоке, большой купол, ребристый купол над усыпальницей
    f = Frame('yassawi', 54.2)
    x0, y0, x1, y1 = bounds(f.ring)
    front = y0 + 8
    body = rect(-23.5, front, 23.5, y1 - 0.6)
    block(body, 0, 15.5, 'lm_brick', None, parapet=1.4, roof='lm_sand')
    for s in walls(body, 5)[1:]:  # три стены в изразцах
        band_ = lambda z, m, t: s.box(m, 0, s.long, z, z + t, 0, 0.14)
        s.box('lm_white', 0, s.long, 0, 1.2, 0, 0.3)
        girih(s, 1.6, 12.4, step=2.7)
        band_(12.7, 'lm_navy', 0.35), band_(13.05, 'lm_white', 1.5), band_(14.55, 'lm_navy', 0.35)
        for k in range(round(s.long / 1.6)):  # надпись по верху
            u = (k + 0.5) * 1.6
            s.box('lm_navy', u - 0.45, u + 0.45, 13.4, 13.4 + 0.5 + 0.5 * ((k * 7) % 3) / 2, 0.14, 0.2)
        for k in range(1, round(s.long / 9)):
            s.arch(s.long * k / round(s.long / 9), 3, 10.4, 2.6, 'lm_white', 'lm_navy', 0.26, 0.4, 0.35)
    # портал: две огромные опоры, между ними глубокая арка
    for d in (-1, 1):
        block(rect(*((9.4, y0 + 1, 24.6, front + 7) if d > 0 else (-24.6, y0 + 1, -9.4, front + 7))), 0, 34, 'lm_brick', None, parapet=0, roof='lm_sand')
        lathe('lm_brick', [(4.4, 0), (4.0, 5), (3.7, 30), (3.9, 32), (3.4, 33.5), (2.6, 35.6), (0.1, 36.6)], (d * 22.6, y0 + 3.6, 0), 20)
        for z in (9, 17, 25):
            for u in (13, 17.5):
                s = Side((d * u - 0.8, y0 + 1), (d * u + 0.8, y0 + 1))
                s.box('lm_dark', 0.3, 1.3, z, z + 1.6, 0, 0.05)
    steps = 14
    P = lambda t, r: (math.copysign(abs(math.cos(t)) ** 0.9, math.cos(t)) * r, 20 + math.sin(t) * r * 1.35)
    for i in range(steps):  # свод арки
        t0, t1 = i / steps * math.pi, (i + 1) / steps * math.pi
        (a, za), (b, zb) = P(t0, 9.4), P(t1, 9.4)
        quad('lm_brick', (a, y0 + 1, za), (a, front + 7, za), (b, front + 7, zb), (b, y0 + 1, zb))
        quad('lm_brick', (b, y0 + 1, zb), (b, y0 + 1, 37), (a, y0 + 1, 37), (a, y0 + 1, za))
        quad('lm_brick', (a, front + 7, za), (a, front + 7, 37), (b, front + 7, 37), (b, front + 7, zb))
    block(rect(-9.4, y0 + 1, 9.4, front + 7), 33.2, 37.4, 'lm_brick', None, parapet=0, roof='lm_sand')
    for d in (-1, 1):
        for k in range(5):  # рваный верх
            block(rect(d * 17 - 7 + k * 2.8, y0 + 1.6, d * 17 - 5 + k * 2.8, front + 6), 33.6, 34.4 + (k * 5 % 4) * 0.4, 'lm_brick', None, parapet=0, roof='lm_sand')
    for z in (7, 13, 19, 25):  # деревянные балки строителей торчат по сей день
        for k in range(7):
            u = -8.6 + k * 2.86
            tube('lm_brown', [(u, y0 - 0.4, z + (k % 2) * 0.6), (u, y0 + 4, z + (k % 2) * 0.6)], 0.16, 5, 1)
        tube('lm_brown', [(-9.6, y0 + 2, z - 0.4), (9.6, y0 + 2, z - 0.4)], 0.2, 5, 1)
    inner = Side((-9.4, front + 5.6), (9.4, front + 5.6))
    inner.box('lm_brick', 0, 18.8, 0, 33, 0, 0.4)
    inner.arch(9.4, 0.2, 15, 7.4, 'lm_white', 'lm_dark', 0.7, 0.7, 0.35)
    inner.box('lm_brown', 7.6, 11.2, 0.2, 5, 0.7, 0.9)
    # большой купол
    drum(0, 1, 15.5, 22, 12.4, 'lm_brick', 24, trim='lm_turquoise')
    bulb('lm_turquoise', 0, 1, 22, 11.8, 15, None, seg=48)
    # купол усыпальницы: высокий барабан с надписями и 52 ребра
    y = y1 - 10.5
    drum(0, y, 15.5, 20, 7.4, 'lm_brick', 20, trim='lm_navy')
    lathe('lm_navy', [(6.4, 20), (6.4, 21.4)], (0, y, 0), 40)
    lathe('lm_white', [(6.3, 21.4), (6.3, 24)], (0, y, 0), 40)
    lathe('lm_navy', [(6.4, 24), (6.4, 25)], (0, y, 0), 40)
    for i in range(30):
        a = i / 30 * TAU
        s = Side((6.4 * math.cos(a), y + 6.4 * math.sin(a)), (6.4 * math.cos(a + 0.12), y + 6.4 * math.sin(a + 0.12)))
        s.box('lm_turquoise', 0, s.long, 21.8, 23.5, -0.1, 0.05)
    prof = [(6.6 * a, 9.4 * b) for a, b in ((0.96, 0), (1.03, 0.1), (1.05, 0.22), (0.98, 0.4), (0.8, 0.6), (0.52, 0.8), (0.2, 0.95), (0.04, 1))]
    lathe('lm_turquoise', prof, (0, y, 25), 52)
    for i in range(44):
        a = i / 44 * TAU
        tube('lm_turquoise', [(math.cos(a) * r * 1.01, y + math.sin(a) * r * 1.01, 25 + z) for r, z in prof[:-1]], 0.3, 5, 1)
    spire(0, y, 34.2, 3.4, 0.24)
    for x, q in ((-15, 6), (15, 6), (-15, 24), (15, 24)):  # малые купола на крыше
        lathe('lm_brick', [(3.4, 15.5), (3.4, 16.6), (2.9, 18), (1.7, 19.2), (0.1, 19.8)], (x, q, 0), 18)
    f.save()

if need('takia'):  # ворота старого города
    f = Frame('takia')
    x0, y0, x1, y1 = bounds(f.ring)
    for d in (-1, 1):
        lathe('lm_brick', [(3.4, 0), (3.1, 7), (3.5, 7.4), (3.5, 8.6), (3, 8.6)], (d * 6.6, 0, 0), 18)
    wall = rect(-4.4, -2.4, 4.4, 2.4)
    block(rect(-4.4, -2.4, -2.4, 2.4), 0, 6, 'lm_brick', None, parapet=0, roof=None)
    block(rect(2.4, -2.4, 4.4, 2.4), 0, 6, 'lm_brick', None, parapet=0, roof=None)
    block(rect(-4.4, -2.4, 4.4, 2.4), 6, 8.8, 'lm_brick', None, parapet=0.8, roof='lm_sand')
    for s in walls(wall, 6):
        girih(s, 6.4, 8.4, step=1.1)
    f.save()


# ================= вокруг мавзолея =================
def court(name, high, words=None, stone='lm_brick', domes=(), floors=2, face=None, door_w=10, step=5.0):
    """Корпус в восточном стиле: арки, кайма, портал, купола по списку (сдвиг x, y, радиус)."""
    if not need(name):
        return
    f = Frame(name)
    arcade(f.ring, high, stone, 'lm_turquoise', step, floors)
    s = facing(f.ring, *face, 6) if face else longest(f.ring)
    portal(s, high * 1.35, min(door_w, s.long * 0.6), 1.4, stone)
    if words:
        s.sign(words, 'lm_sign', s.long / 2, high * 1.18, 1.25, 1.6, 0.15)
    x, y = centre(f.ring)
    for dx, dy, r in domes:
        drum(x + dx, y + dy, high, high + r * 0.45, r, stone, max(12, round(r * 2)), trim='lm_turquoise')
        bulb('lm_turquoise', x + dx, y + dy, high + r * 0.45, r, r * 1.05)
    f.save()


court('khan_ordasy', 9, domes=((-14, 0, 4), (0, 0, 5.5), (14, 0, 4)))
court('azret_museum', 13, 'МУЗЕЙ', floors=3, domes=((0, 0, 7),))
court('yassawi_museum', 12, 'МҰРАЖАЙ', domes=((-18, 0, 5),))
court('monsha', 11, 'ШЫҒЫС МОНШАСЫ', domes=((-22, 14, 5), (-22, -14, 5), (22, 12, 5)))
court('tourism_uni', 17, 'УНИВЕРСИТЕТ', 'lm_sand', floors=4, domes=((0, 0, 9),), door_w=14)
court('farab', 18, 'КІТАПХАНА', 'lm_sand', floors=4, door_w=16, step=6)
court('khanaka', 11, 'ҚОНАҚ ҮЙ', floors=3)
court('old_museum', 7, floors=1)
court('drama_turkistan', 20, 'ТЕАТР', 'lm_marble', ((0, 6, 12),), 3, door_w=22, step=7)
court('station_turkistan', 9, 'ТҮРКІСТАН', 'lm_sand', ((0, 0, 5),), 2)
court('square_mosque', 9, domes=((0, 0, 9), (-14, -14, 3), (14, -14, 3), (14, 14, 3), (-14, 14, 3)))
grand_mosque_('yassawi_mosque', 15, 15, 'lm_marble', 'lm_turquoise', 52, small=8)
grand_mosque_('ak_mosque', 6, 5, 'lm_white', 'lm_turquoise', 20, 2)

if need('samuruk'):  # театр-яйцо в гнезде
    f = Frame('samuruk', 0)
    x, y = centre(f.ring)
    r = radius(f.ring)
    ring = lambda q, z, n=72: [(x + q * math.cos(i / n * TAU), y + q * math.sin(i / n * TAU), z) for i in range(n)]
    skin([ring(r * 0.86, 0.3), ring(r * 0.88, 5.6)], 'lm_curtain', 'lm_white', 5, 3, 0.4)
    loft('lm_white', [ring(r * 0.88, 5.6), ring(r * 1.02, 6.2), ring(r * 1.02, 7.4), ring(r * 0.86, 7.8), ring(r * 0.3, 7.9)])
    egg = [(math.sin(t) ** 0.92, -math.cos(t)) for t in (0.62 + i / 16 * (math.pi - 0.62) for i in range(17))]
    top = lambda b: 7.4 + (b + 0.82) / 1.82 * r * 1.95
    loft('lm_gold', [ring(r * 0.93 * a + 0.05, top(b)) for a, b in egg], 6, 'lm_white')
    for turn in (1, -1):  # плетёный узор
        for i in range(18):
            a0 = i / 18 * TAU
            tube('lm_white', [(x + math.cos(a0 + turn * k * 0.09) * (r * 0.937 * a + 0.1), y + math.sin(a0 + turn * k * 0.09) * (r * 0.937 * a + 0.1), top(b)) for k, (a, b) in enumerate(egg[:-1])], 0.17, 4, 1)
    for i in range(28):  # прутья гнезда
        a = i / 28 * TAU
        tube('lm_bronze', [(x + math.cos(a) * r * 0.9, y + math.sin(a) * r * 0.9, 6), (x + math.cos(a + 0.35) * r * 1.12, y + math.sin(a + 0.35) * r * 1.12, 11)], 0.28, 5, 1)
    door(Side((x - 8, y - r * 0.86), (x + 8, y - r * 0.86)), 12, 4.6, 7)
    f.save()

if need('keruen_saray'):  # торговый город на канале: все корпуса одной моделью
    f = Frame('keruen_saray', 0)
    parts = [f.ring] + [f.local(v) for k, v in OUTLINES.items() if k.startswith('keruen_saray+')]
    for i, ring in enumerate(parts):
        high = (9, 11, 9.8)[i % 3]
        arcade(ring, high, ('lm_brick', 'lm_sand', 'lm_beige')[i % 3], ('lm_turquoise', 'lm_navy')[i % 2], 7.2, light=True)
        s = longest(ring)
        portal(s, high * 1.5, min(12, s.long * 0.5), 1.2, 'lm_brick', 'lm_turquoise')
        x0, y0, x1, y1 = bounds(ring)
        for k in range(1 + (i % 3)):  # купола над галереями: над серединами широких мест
            a, b = random.choice(ring), random.choice(ring)
            q = ((a[0] + b[0]) / 2, (a[1] + b[1]) / 2)
            inside = sum((p[1] > q[1]) != (w[1] > q[1]) and q[0] < (w[0] - p[0]) * (q[1] - p[1]) / (w[1] - p[1]) + p[0] for p, w in zip(ring, ring[1:] + ring[:1])) % 2
            if inside:
                lathe('lm_brick', [(3.2, high), (3.2, high + 1.4), (3.5, high + 1.6)], (*q, 0), 14)
                lathe(('lm_turquoise', 'lm_azure')[i % 2], [(3.2, high + 1.6), (3.3, high + 2.4), (2.9, high + 3.8), (1.7, high + 5.2), (0.05, high + 6.1)], (*q, 0), 18)
    f.save()

f = shell('keruen_arena', 14, 19, 'lm_sand', stripes='lm_turquoise', flare=1.02)
if f:
    f.save()
if need('amphitheatre'):
    f = Frame('amphitheatre', 0)
    x, y = 0, 0
    for k in range(7):
        ring = scale(f.ring, 1 - k * 0.012)
        block(ring, 0 if not k else k * 0.7 + 0.6, k * 0.7 + 1.3, 'lm_marble' if k % 2 else 'lm_sand', None, parapet=0, roof='lm_sand')
    f.save()

# ================= новый город =================
f = shell('turkistan_arena', 17, 25, 'lm_white', stripes='lm_turquoise', flare=1.03)
if f:
    f.save()
office('hampton', 5, 'lm_sand', 'lm_window', 'lm_white', words='ҚОНАҚ ҮЙ', storey=3.5)
office('ramada_turkistan', 9, 'lm_marble', 'lm_curtain', 'lm_white', words='ҚОНАҚ ҮЙ', storey=3.5)
office('eurasia_hotel', 4, 'lm_beige', 'lm_window', 'lm_white', words='ҚОНАҚ ҮЙ', storey=3.3)
office('departments', 6, 'lm_marble', 'lm_curtain', 'lm_turquoise', words='ӘКІМДІК', storey=3.8)
mall('turan_mall', 17, 'lm_white', 'lm_turquoise')
mall('turkistan_plaza', 13, 'lm_sand', 'lm_turquoise')
hall_('pupils_turkistan', 15, 'lm_marble', 'lm_white', 'ОҚУШЫЛАР САРАЙЫ', cols=10)
hall_('dostyk_turkistan', 12, 'lm_sand', 'lm_white', 'ДОСТЫҚ ҮЙІ', cols=6)
hall_('media_turkistan', 14, 'lm_white', 'lm_white', 'МӘДЕНИЕТ ОРТАЛЫҒЫ', cols=6)
hall_('seitmetov', 11, 'lm_beige', 'lm_white', 'ТЕАТР', cols=6)
hall_('aqualife', 10, 'lm_white', 'lm_blue', 'БАССЕЙН', cols=6)
hall_('yassawi_campus', 15, 'lm_sand', 'lm_white', 'УНИВЕРСИТЕТ', 3.8, cols=12)
hall_('yassawi_uni', 16, 'lm_white', 'lm_blue', 'КЛИНИКА', 3.8, cols=10)
