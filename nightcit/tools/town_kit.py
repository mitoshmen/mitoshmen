"""Общие детали зданий Астаны и Шымкента: контур в своих осях, части с карты, витражи, купола, минареты, арены, торговые центры."""
import json
import math
import random

import bpy  # noqa: F401  (подключает mathutils)

from kit3d import ball, lathe, mat, tube
from landmark_kit import HERE, OUTLINES, WANT, Side, block, bounds, cap, columns, dome, finish, grow, oval, quad, rect

random.seed(7)
mat('lm_skin', (66, 86, 100), 0.07, 0.35)
mat('lm_steel', (150, 156, 162), 0.35, 0.5)
mat('lm_led', (120, 190, 255), 0.5, glow=0.9)
mat('lm_warm', (255, 206, 130), 0.5, glow=0.8)
mat('lm_navy', (56, 108, 160), 0.08, 0.35)       # синее стекло: КТЖ, Северное сияние
mat('lm_emerald', (52, 104, 108), 0.08, 0.35)    # изумрудное стекло
mat('lm_amber', (176, 134, 76), 0.12, 0.45)      # золотистое стекло
mat('lm_petal', (112, 158, 170), 0.45, 0.1)      # лепестки концертного зала
mat('lm_petal2', (72, 124, 138), 0.4, 0.1)
mat('lm_azure', (54, 124, 206), 0.3, 0.25)       # голубые купола
mat('lm_roofblue', (92, 134, 176), 0.5, 0.15)
mat('lm_tent', (212, 210, 194), 0.35, glow=0.06)  # шатёр
mat('lm_marble', (240, 238, 230), 0.45)
mat('lm_deep', (40, 62, 92), 0.06, 0.4)          # тёмно-синее стекло сферы
mat('lm_stained', (90, 176, 220), 0.2, 0.1, glow=0.35)  # витраж пирамиды
mat('lm_bluegrey', (102, 116, 138), 0.55)
mat('lm_brick', (206, 182, 150), 0.85)          # жжёный кирпич старых мавзолеев

PIECES = {k: v for f in sorted(HERE.glob('parts_*.json')) for k, v in json.loads(f.read_text()).items()}
TAU = 2 * math.pi


def need(name):
    return not WANT or name in WANT


class Frame:
    """Здание в своих осях: x вдоль главной стороны, y на север. turn — на сколько оно повёрнуто на карте."""

    def __init__(self, name, turn=None):
        self.name, raw = name, OUTLINES.get(name) or [(9 * math.cos(i * 0.4), 9 * math.sin(i * 0.4)) for i in range(15)]
        if turn is None:
            pts = [(x, -z) for x, z in raw]
            a, b = max(zip(pts, pts[1:] + pts[:1]), key=lambda s: math.dist(*s))
            turn = math.degrees(math.atan2(b[1] - a[1], b[0] - a[0]))
            turn = (turn + 45) % 90 - 45
        self.turn = turn
        self.c, self.s = math.cos(math.radians(-turn)), math.sin(math.radians(-turn))
        self.ring = self.local(raw)
        self.parts = [(low, top, roof, self.local(ring)) for low, top, roof, _, _, ring in PIECES.get(name, [])]

    def local(self, raw):
        ring = [(x * self.c + z * self.s, x * self.s - z * self.c) for x, z in raw]
        return ring if len(ring) < 3 or area(ring) > 0 else ring[::-1]

    def save(self):
        finish(f'lm_{self.name}', self.turn)


def area(ring):
    return sum(a[0] * b[1] - b[0] * a[1] for a, b in zip(ring, ring[1:] + ring[:1])) / 2


def centre(ring):
    k = area(ring) * 6
    pairs = list(zip(ring, ring[1:] + ring[:1]))
    return sum((a[0] + b[0]) * (a[0] * b[1] - b[0] * a[1]) for a, b in pairs) / k, sum((a[1] + b[1]) * (a[0] * b[1] - b[0] * a[1]) for a, b in pairs) / k


def radius(ring):
    x, y = centre(ring)
    return sum(math.dist(p, (x, y)) for p in ring) / len(ring)


def walls(ring, least=0.4):
    return [Side(a, b) for a, b in zip(ring, ring[1:] + ring[:1]) if math.dist(a, b) > least]


def longest(ring):
    return max(walls(ring), key=lambda s: s.long)


def facing(ring, dx, dy, least=8):
    """Самая длинная сторона, которая смотрит в эту сторону."""
    return max((s for s in walls(ring, least)), key=lambda s: (s.uy * dx - s.ux * dy) * 3 + s.long / 60)


def even(ring, n):
    """Контур ровным шагом: n точек."""
    total, out, i, walked = sum(math.dist(a, b) for a, b in zip(ring, ring[1:] + ring[:1])), [], 0, 0.0
    for k in range(n):
        want = total * k / n
        while walked + math.dist(ring[i % len(ring)], ring[(i + 1) % len(ring)]) < want:
            walked += math.dist(ring[i % len(ring)], ring[(i + 1) % len(ring)])
            i += 1
        a, b = ring[i % len(ring)], ring[(i + 1) % len(ring)]
        t = (want - walked) / math.dist(a, b)
        out.append((a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t))
    return out


def scale(ring, k, about=None):
    x, y = about or centre(ring)
    return [(x + (a - x) * k, y + (b - y) * k) for a, b in ring]


def up(ring, z):
    return [(x, y, z) for x, y in ring]


def loft(material, rings, every=None, other=None, closed=True):
    """Оболочка по кольцам одинаковой длины. every, other — каждая every-я полоса другим материалом."""
    for lo, hi in zip(rings, rings[1:]):
        n = len(lo)
        for i in range(n if closed else n - 1):
            j = (i + 1) % n
            quad(other if every and i % every == 0 else material, lo[i], lo[j], hi[j], hi[i], random.random())


def skin(rings, glass, frame, storey=4.0, bay=3.0, gap=0.35, o=0.12):
    """Криволинейный витраж: рама — сама оболочка, стёкла чуть снаружи, этаж за этажом."""
    loft(frame, rings)
    for lo, hi in zip(rings, rings[1:]):
        n = len(lo)
        for i in range(n):
            j = (i + 1) % n
            a, b, c, d = lo[i], lo[j], hi[j], hi[i]
            wide, high = math.dist(a, b), (math.dist(a, d) + math.dist(b, c)) / 2
            if wide < 0.3 or high < 0.3:
                continue
            nx, ny = (b[1] - a[1]) / wide, -(b[0] - a[0]) / wide
            nu, nv = max(1, round(wide / bay)), max(1, round(high / storey))

            def at(u, v):
                p = [(a[k] * (1 - u) + b[k] * u) * (1 - v) + (d[k] * (1 - u) + c[k] * u) * v for k in range(3)]
                return p[0] + nx * o, p[1] + ny * o, p[2]
            eu, ev = gap / 2 / wide, gap / 2 / high
            for u in range(nu):
                for v in range(nv):
                    u0, u1, v0, v1 = u / nu + eu, (u + 1) / nu - eu, v / nv + ev, (v + 1) / nv - ev
                    quad(glass, at(u0, v0), at(u1, v0), at(u1, v1), at(u0, v1), random.random())


def band(ring, material, z0, z1, out=0.4, least=0.6):
    for s in walls(ring, least):
        s.box(material, -out * 0.4, s.long + out * 0.4, z0, z1, 0, out)


def lift(ring, top, wide=8, deep=6, high=3.4, material='lm_grey'):
    x, y = centre(ring)
    block(rect(x - wide / 2, y - deep / 2, x + wide / 2, y + deep / 2), top, top + high, material, None, parapet=0.2)


def door(s, wide=12, high=5, out=5, frame='lm_dark', plate='lm_white', words=None, sign='lm_sign', at=0.5):
    m, wide = s.long * at, min(wide, s.long * 0.8)
    s.box(frame, m - wide / 2 - 0.4, m + wide / 2 + 0.4, 0, high + 0.5, 0, 0.6)
    s.glass(m - wide / 2, m + wide / 2, 0.25, high, max(3, round(wide / 1.8)), 2, 0.7)
    s.box(plate, m - wide / 2 - 1.2, m + wide / 2 + 1.2, high + 0.2, high + 0.8, 0, out)
    for u in (m - wide / 2 - 0.7, m + wide / 2 + 0.7):
        s.box('lm_steel', u - 0.16, u + 0.16, 0, high + 0.2, out - 0.7, out - 0.4)
    s.box('lm_granite', m - wide / 2 - 1.6, m + wide / 2 + 1.6, 0, 0.22, 0, out + 0.8)
    if words:
        s.sign(words, sign, m, high + 2.1, 1.7, 0.8)


def tower(ring, top, glass='lm_curtain', wall='lm_dark', trim='lm_steel', z0=0, storey=3.7, bay=2.2, every=4, crown=3.0, w=0.9, h=0.84, rib=None, cap_=True):
    block(ring, z0, top, wall, glass, storey, bay, w, h, rib, 0.35, parapet=0, roof='lm_snow' if cap_ else None)
    for f in range(every, int((top - z0) / storey), every):
        band(ring, trim, z0 + f * storey - 0.2, z0 + f * storey + 0.2, 0.3)
    if crown:
        band(ring, trim, top - 0.4, top + crown * 0.4, 0.35)
        lift(ring, top, 9, 7, crown)


def classic(ring, top, wall='lm_beige', trim='lm_white', z0=0, window='lm_window', storey=3.6, bay=3.4, w=0.46, roof='lm_snow', base=True, pier=True):
    """Каменный корпус: цоколь, окна между пилонами, карниз."""
    low = z0
    if base and top - z0 > 9:
        low = z0 + 4.8
        block(ring, z0, low, 'lm_granite', window, 4.8, bay, w + 0.1, 0.66, parapet=0, roof=None)
        band(ring, trim, low - 0.2, low + 0.25, 0.4)
    block(ring, low, top, wall, window, storey, bay, w, 0.6, (wall, bay * 0.22) if pier else None, 0.35, 0.2, cornice=trim, roof=roof, parapet=0.9)


def pyramid_roof(ring, z, high, material='lm_roofblue', out=1.03):
    x, y = centre(ring)
    ring = scale(ring, out)
    for a, b in zip(ring, ring[1:] + ring[:1]):
        quad(material, (*a, z), (*b, z), (x, y, z + high), (x, y, z + high))


def spire(x, y, z, high, r=0.5, material='lm_gold'):
    lathe(material, [(r, 0), (r * 1.7, high * 0.08), (r * 0.8, high * 0.16), (r * 1.2, high * 0.24), (r * 0.5, high * 0.34), (0.05, high)], (x, y, z), 10)


def minaret(x, y, high, r, wall='lm_marble', top='lm_gold', rings=(0.45, 0.72), n=14):
    prof = [(r * 1.45, 0), (r * 1.45, high * 0.09), (r * 1.1, high * 0.1), (r * 0.92, high * 0.84)]
    lathe(wall, prof, (x, y, 0), n)
    for k in rings:  # балконы
        q = r * (1.1 - 0.18 * k / 0.84)
        lathe(wall, [(q, high * k - r * 1.1), (q + r * 0.75, high * k), (q + r * 0.75, high * k + 1.1), (q + r * 0.6, high * k + 1.1), (q + r * 0.6, high * k + 0.1), (q, high * k + 0.1)], (x, y, 0), n)
    lathe('lm_warm', [(r * 0.94, high * 0.74), (r * 0.94, high * 0.745)], (x, y, 0), n)
    lathe(top, [(r * 1.15, high * 0.84), (r * 1.05, high * 0.86), (r * 0.3, high * 0.96), (0.08, high)], (x, y, 0), n)


def bulb(material, x, y, z, r, high, ribs=None, tip='lm_gold', seg=40):
    """Купол мечети: чуть шире барабана, к верху заострён, сверху полумесяц."""
    prof = [(r * a, high * b) for a, b in ((0.97, 0), (1.03, 0.1), (1.05, 0.2), (1.02, 0.33), (0.93, 0.48), (0.78, 0.63), (0.58, 0.76), (0.36, 0.87), (0.16, 0.95), (0.03, 1.0))]
    lathe(material, prof, (x, y, z), seg)
    if ribs:
        for i in range(24):
            a = i / 24 * TAU
            tube(ribs, [(x + math.cos(a) * q * 1.004, y + math.sin(a) * q * 1.004, z + h) for q, h in prof[:-1]], r * 0.012, 4, 1)
    t = z + high
    spire(x, y, t - r * 0.02, r * 0.42, r * 0.035, tip)
    if r > 6:
        a = [(x + math.cos(q) * r * 0.075, y, t + r * 0.5 + math.sin(q) * r * 0.075) for q in (math.radians(130 + i * 28) for i in range(11))]
        tube(tip, a, r * 0.014, 5, 1)


def drum(x, y, z0, z1, r, wall='lm_marble', n=20, window='lm_window', trim='lm_white'):
    ring = [(x + r * math.cos(a), y + r * math.sin(a)) for a in (i / n * TAU for i in range(n))]
    block(ring, z0, z1, wall, None, parapet=0, roof=None)
    for s in walls(ring, 0.1):
        s.arch(s.long / 2, z0 + (z1 - z0) * 0.15, z0 + (z1 - z0) * 0.86, s.long * 0.52, trim, window, 0.12, s.long * 0.08, 0.3)
    lathe(trim, [(r, z1 - 0.5), (r + 0.7, z1 - 0.2), (r + 0.7, z1 + 0.3), (r, z1 + 0.5)], (x, y, 0), n * 2)


def mall(name, high, wall='lm_white', accent='lm_blue', words='САУДА ОРТАЛЫҒЫ', glass=0.4, face=None, size=3.0, sign='lm_sign', show=True):
    """Глухие панели, цветные вставки, большой витраж со входом."""
    if not need(name):
        return None
    f = Frame(name)
    ring = f.ring
    block(ring, 0, high, wall, None, parapet=1.2)
    block(grow(ring, 0.05), 0, 4.6, 'lm_dark', 'lm_curtain', 4.6, 4.4, 0.8, 0.74, parapet=0, roof=None)
    band(ring, 'lm_steel', 4.6, 5.0, 0.6)
    band(ring, accent, high + 0.4, high + 1.3, 0.35)
    main = facing(ring, *face, 20) if face else longest(ring)
    for s in walls(ring, 7):
        n = max(1, round(s.long / 6))
        if s.a == main.a and s.b == main.b:
            continue
        for k in range(n):
            u0, u1 = s.long * k / n + 0.4, s.long * (k + 1) / n - 0.4
            if k % 3 == 1:
                s.box(accent, u0, u1, 6, high - 1.2, 0, 0.3)
            elif k % 3 == 0:
                s.glass(u0, u1, 6.4, high - 1.6, 2, max(1, round((high - 8) / 2.4)), 0.14)
    wide, m = max(14, min(main.long * glass, 60)), main.long / 2
    main.box('lm_white', m - wide / 2 - 1.2, m + wide / 2 + 1.2, 0, high + 2.8, 0, 2.2)
    main.glass(m - wide / 2, m + wide / 2, 0.3, high - 1.4, max(6, round(wide / 2.6)), max(3, round(high / 2.8)), 2.3)
    main.box('lm_steel', m - 9, m + 9, 4.6, 5.2, 2.2, 8)
    for u in (m - 8, m + 8):
        main.box('lm_steel', u - 0.2, u + 0.2, 0, 4.6, 7.2, 7.6)
    main.box('lm_granite', m - 11, m + 11, 0, 0.2, 2, 10)
    main.sign(words, sign, m, high + 0.8, min(size, wide / max(4, len(words)) * 1.5), 2.35, 0.2)
    x, y = centre(ring)
    for k in range(4):
        block(rect(x + k * 9 - 16, y - 1.6, x + k * 9 - 12, y + 1.6), high, high + 2.2, 'lm_grey', None, parapet=0)
    if show:
        f.save()
    return f


def office(name, floors, wall=None, glass='lm_curtain', trim='lm_steel', words='БИЗНЕС ОРТАЛЫҒЫ', storey=3.7, ring=None, face=None):
    if not need(name):
        return
    f = Frame(name)
    if wall:
        classic(f.ring, floors * storey, wall, trim, 0, glass, storey, 3.2, 0.6)
    else:
        block(f.ring, 0, 5, 'lm_granite', 'lm_window', 5, 4.2, 0.72, 0.7, parapet=0, roof=None)
        tower(f.ring, 5 + (floors - 1) * storey, glass, trim=trim, z0=5, storey=storey)
    door(facing(f.ring, *face) if face else longest(f.ring), words=words)
    f.save()


def estate(name, wall='lm_beige', trim='lm_white', window='lm_window', least=10.0, roof='lm_snow', blue=None, words=None, turn=None, gate=True):
    """Корпуса по частям с карты: каждая своей высоты, проезды и арки остаются открытыми."""
    if not need(name):
        return
    f = Frame(name, turn)
    if area(f.ring) > 1.25 * sum(area(p[3]) for p in f.parts):
        classic(f.ring, least, wall, trim, 0, window, base=False)
    for low, top, shape, ring in sorted(f.parts, key=lambda p: -area(p[3])):
        top = top or least
        if area(ring) < 8:
            continue
        x, y = centre(ring)
        if shape == 'dome':
            r = radius(ring)
            drum(x, y, 0, top, r, wall, max(8, min(24, round(r * 2))), window, trim)
            dome(blue or 'lm_roofblue', x, y, top, r, r * 0.85, 'lm_gold' if r > 5 else None, 28)
            spire(x, y, top + r * 0.83, r * 0.7, 0.25)
            continue
        classic(ring, top, wall, trim, low, window, 3.6, 3.4, 0.46, None if shape in ('pyramidal', 'hipped') else roof, base=low < 1)
        if shape in ('pyramidal', 'hipped'):
            pyramid_roof(ring, top + 0.4, radius(ring) * 0.55, blue or 'lm_roofblue')
    if gate:
        door(longest(f.ring), 14, 6, 6, words=words)
    f.save()


def shell(name, wall_h, roof_h, side='lm_white', glass='lm_curtain', roof='lm_snow', n=96, flare=1.03, stripes=None, turn=None, face=(0, -1), words=None, dip=1.0):
    """Арена: стеклянный низ, оболочка, пологая крыша."""
    if not need(name):
        return None
    f = Frame(name, turn)
    q = even(f.ring, n)
    x, y = centre(f.ring)
    at = lambda z, k: [(x + (a - x) * k, y + (b - y) * k, z) for a, b in q]
    skin([at(0.2, 0.93), at(wall_h * 0.42, 0.95)], glass, 'lm_dark', 4.4, 3, 0.3)
    loft(side, [at(wall_h * 0.4, 0.94), at(wall_h * 0.46, flare), at(wall_h * 0.8, flare), at(wall_h, 0.97)], 4 if stripes else None, stripes)
    loft(roof, [at(wall_h, 0.97), at(wall_h + (roof_h - wall_h) * 0.55, 0.72), at(wall_h + (roof_h - wall_h) * 0.9, 0.4), at(roof_h * dip, 0.01)])
    tube('lm_steel', at(wall_h * 0.8, flare * 1.002) + at(wall_h * 0.8, flare * 1.002)[:1], 0.4, 5, 1)
    tube('lm_led', at(wall_h * 0.47, flare * 1.003) + at(wall_h * 0.47, flare * 1.003)[:1], 0.22, 4, 1)
    door(facing(f.ring, *face, 5), 16, 6, 9, words=None)
    if words:
        s = facing(f.ring, *face, 5)
        s.sign(words, 'lm_sign_blue', s.long / 2, wall_h * 0.63, wall_h * 0.12, 3.4 + (flare - 1) * 90, 0.2)
    return f


def rotunda(f, x, y, r, z0, z1, material='lm_azure', wall='lm_white', high=None):
    drum(x, y, z0, z1, r, wall, max(12, round(r * 1.4)), 'lm_curtain')
    dome(material, x, y, z1, r, high or r * 0.7, 'lm_steel', 36)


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


def church(name):
    """Белая церковь: синяя кровля, пять золотых луковиц."""
    if not need(name):
        return
    f = Frame(name)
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


def grand_mosque_(name, high, r, stone='lm_marble', blue='lm_azure', tall=46, corners=4, face=(0, -1), small=4, at=(0.0, 0.0)):
    """Большая мечеть: арки по стенам, портал, купол на барабане, минареты по углам."""
    if not need(name):
        return
    f = Frame(name)
    classic(f.ring, high, stone, 'lm_white', 0, 'lm_window', high, 5, 0.3, base=False)
    for s in walls(f.ring, 6):
        n = max(1, round(s.long / 6.5))
        for k in range(n):
            s.arch(s.long * (k + 0.5) / n, 0.6, high - 1.6, 3.6, 'lm_white', 'lm_navy', 0.5, 0.45, 0.35)
    x0, y0, x1, y1 = bounds(f.ring)
    x, y = (x0 + x1) / 2 + at[0], (y0 + y1) / 2 + at[1]
    drum(x, y, high, high + r * 0.55, r, stone, max(16, round(r * 1.7)))
    bulb(blue, x, y, high + r * 0.55, r, r * 1.2, 'lm_white')
    for i in range(small):
        a = (i + 0.5) / small * TAU
        q = (x + r * 1.5 * math.cos(a), y + r * 1.5 * math.sin(a))
        drum(*q, high, high + r * 0.2, r * 0.26, stone, 12)
        bulb(blue, *q, high + r * 0.2, r * 0.26, r * 0.34)
    for dx, dy in ((-1, -1), (1, -1), (1, 1), (-1, 1))[:corners]:
        minaret(x + dx * (x1 - x0) * 0.47, y + dy * (y1 - y0) * 0.47, tall, max(1.2, tall / 32), stone, blue)
    portal(facing(f.ring, *face, 3), high * 1.45, max(9, high * 0.95), 2.2, stone, blue)
    f.save()


def portal(s, high, wide, out, stone='lm_brick', tile='lm_turquoise', pane='lm_window', at=0.5):
    """Восточный портал: рама с изразцовой каймой и глубокая стрельчатая арка."""
    m, w = s.long * at, wide / 2
    s.box(stone, m - w, m + w, 0, high, 0, out)
    for k, (material, inset, t) in enumerate(((tile, 0.05, 0.05), ('lm_navy', 0.075, 0.02))):
        d, e = wide * inset, wide * t
        s.box(material, m - w + d, m - w + d + e, 0.4, high - d, out, out + 0.1)
        s.box(material, m + w - d - e, m + w - d, 0.4, high - d, out, out + 0.1)
        s.box(material, m - w + d, m + w - d, high - d - e, high - d, out, out + 0.1)
    s.arch(m, 0.2, high * 0.76, wide * 0.56, tile, pane, out + 0.14, wide * 0.035, 0.35)
    s.box('lm_brown', m - wide * 0.1, m + wide * 0.1, 0.1, high * 0.3, out + 0.1, out + 0.3)
    for u in (m - w + 0.5, m + w - 0.5):  # башенки по краям
        x, y, _ = s.at(u, 0, out * 0.5)
        lathe(stone, [(wide * 0.045, 0), (wide * 0.04, high * 1.06), (wide * 0.055, high * 1.08), (wide * 0.055, high * 1.11)], (x, y, 0), 14)
        bulb(tile, x, y, high * 1.11, wide * 0.045, wide * 0.07, seg=14)


def girih(s, z0, z1, u0=0.0, u1=None, step=2.4, tiles=('lm_navy', 'lm_turquoise', 'lm_white'), o=0.08):
    """Кирпичный узор: ромбы из изразцов рядами."""
    u1 = s.long if u1 is None else u1
    nu, nz = max(1, round((u1 - u0) / step)), max(1, round((z1 - z0) / step))
    w, h = (u1 - u0) / nu, (z1 - z0) / nz
    for i in range(nu):
        for k in range(nz):
            u, z, q = u0 + (i + 0.5) * w, z0 + (k + 0.5) * h, tiles[(i + k) % 2]
            quad(q, s.at(u, z - h * 0.46, o), s.at(u + w * 0.46, z, o), s.at(u, z + h * 0.46, o), s.at(u - w * 0.46, z, o))
            c = tiles[2] if (i + k) % 2 else 'lm_brick'
            quad(c, s.at(u, z - h * 0.2, o + 0.03), s.at(u + w * 0.2, z, o + 0.03), s.at(u, z + h * 0.2, o + 0.03), s.at(u - w * 0.2, z, o + 0.03))


def arcade(ring, high, stone='lm_brick', tile='lm_turquoise', step=5.4, floors=2, roof='lm_snow', light=False):
    """Торговые ряды в старом стиле: арки внизу, окна сверху, зубцы и кайма."""
    block(ring, 0, high, stone, None, parapet=0.9, roof=roof)
    band(ring, tile, high - 1.1, high - 0.6, 0.12)
    band(ring, 'lm_white', high - 0.2, high + 0.25, 0.3)
    low = high / floors
    for s in walls(ring, 3.4):
        n = max(1, round(s.long / step))
        for k in range(n):
            u = s.long * (k + 0.5) / n
            pane, wide = 'lm_curtain' if k % 3 else 'lm_warm', min(3.6, s.long / n * 0.72)
            if light:  # для длинных рядов: наличник плоский
                s.arch(u, 0.2, low - 0.3, wide + 0.5, None, 'lm_white', 0.02, 0.24, 0.35)
                s.arch(u, 0.2, low - 0.6, wide, None, pane, 0.07, 0.24, 0.35)
                for f in range(1, floors):
                    s.panel('lm_white', u - 1.0, u + 1.0, low * f + 0.7, low * (f + 1) - 1.4, 0.05)
                    s.panel('lm_window', u - 0.75, u + 0.75, low * f + 0.95, low * (f + 1) - 1.65, 0.09, random.random())
                continue
            s.arch(u, 0.2, low - 0.5, wide, 'lm_white', pane, 0.14, 0.24, 0.35)
            for f in range(1, floors):
                s.arch(u, low * f + 0.8, low * (f + 1) - 1.5, 1.7, 'lm_white', 'lm_window', 0.12, 0.2, 0.35)
