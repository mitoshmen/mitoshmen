"""«Есентай» и «Мега» по фотографиям и точным контурам из открытой карты (landmark_parts.json).
Запуск: python tools/build_icons.py <папка для несжатых моделей> [названия]
Логотипов и вывесок на зданиях нет."""
from landmark_kit import *

mat('lm_skin', (66, 86, 100), 0.07, 0.35)
mat('lm_led', (226, 236, 255), 0.5, glow=0.9)
mat('lm_steel', (150, 156, 162), 0.35, 0.5)
mat('lm_louver', (58, 63, 70), 0.6)
mat('lm_shop', (255, 226, 170), 0.4, glow=0.55)
mat('lm_wine', (112, 44, 40), 0.7)
mat('lm_wood', (118, 82, 62), 0.6)
Z = Vector((0, 0, 1))
V = Vector


def mix(a, b, t):
    return V(a) + (V(b) - V(a)) * t


class Sheet:
    """Лист фасада по четырём углам в пространстве (низ слева, низ справа, верх справа, верх слева, если смотреть с улицы)."""

    def __init__(self, a, b, c, d):
        self.p = [V(x) for x in (a, b, c, d)]
        n = (self.p[1] - self.p[0]).cross(self.p[3] - self.p[0])
        self.n = (n if n.length > 1e-6 else (self.p[1] - self.p[0]).cross(self.p[2] - self.p[0])).normalized()
        self.wide = ((self.p[1] - self.p[0]).length + (self.p[2] - self.p[3]).length) / 2
        self.high = ((self.p[3] - self.p[0]).length + (self.p[2] - self.p[1]).length) / 2

    def at(self, u, v, o=0.0):
        return tuple(mix(mix(self.p[0], self.p[1], u), mix(self.p[3], self.p[2], u), v) + self.n * o)

    def panel(self, material, u0=0, u1=1, v0=0, v1=1, o=0.0, seed=0.0):
        quad(material, self.at(u0, v0, o), self.at(u1, v0, o), self.at(u1, v1, o), self.at(u0, v1, o), seed)

    def bar(self, material, u0, u1, v0, v1, o0=0.0, o1=0.3, ends=True):
        """Брусок на фасаде."""
        A = [self.at(u, v, o1) for u, v in ((u0, v0), (u1, v0), (u1, v1), (u0, v1))]
        B = [self.at(u, v, o0) for u, v in ((u0, v0), (u1, v0), (u1, v1), (u0, v1))]
        quad(material, *A)
        for i in range(4) if ends else (0, 2):
            j = (i + 1) % 4
            quad(material, B[i], B[j], A[j], A[i])

    def glaze(self, floor=4.0, bay=1.6, wall='lm_louver', glass='lm_skin', line='lm_steel', lh=0.5, lo=0.22, fins=None, gap=0.09, skip=(), rows=None, dark='lm_louver', base=0):
        """Стеклянная стена: пояс у каждого этажа, стёкла с переплётом. skip — этажи без стекла (технические)."""
        nz, nu = rows or max(1, round(self.high / floor)), max(1, round(self.wide / bay))
        for k in range(nz):  # подложка по этажам: на изогнутом листе один большой прямоугольник вылез бы наружу
            self.panel(wall, 0, 1, k / nz, (k + 1) / nz, -0.12)
        dz, du, h = 1 / nz, 1 / nu, lh / self.high
        gu = gap / max(self.wide, 0.1)
        for k in range(nz):
            v0, v1 = k * dz + h, (k + 1) * dz
            if k + base in skip:
                self.bar(dark, 0, 1, v0, v1, 0, 0.05)
                for q in range(5):
                    v = v0 + (v1 - v0) * (q + 0.5) / 5
                    self.bar('lm_grey', 0, 1, v - 0.0008, v + 0.0008, 0, 0.16, False)
            else:
                for i in range(nu):
                    self.panel(glass, i * du + gu, (i + 1) * du - gu, v0, v1, 0.05, random.random())
            if line:
                self.bar(line, 0, 1, k * dz, k * dz + h, 0, lo, False)
        if fins:
            m, w, o = fins
            for i in range(nu + 1):
                u = i * du
                self.bar(m, max(0, u - w / 2 / self.wide), min(1, u + w / 2 / self.wide), 0, 1, 0, o, False)


def ring3(ring, z):
    zs = z if isinstance(z, (list, tuple)) else [z] * len(ring)
    return [(x, y, h) for (x, y), h in zip(ring, zs)]


def lid(material, pts):
    """Крыша любого наклона: треугольники по плану."""
    pts = [tuple(p) for p in pts]
    for a, b, c in tessellate_polygon([[V((x, y, 0)) for x, y, _ in pts]]):
        p, q, r = pts[a], pts[b], pts[c]
        if (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]) < 0:
            q, r = r, q
        quad(material, p, q, r, r)


def shell(bottom, top, **how):
    n = len(bottom)
    return [Sheet(bottom[i], bottom[(i + 1) % n], top[(i + 1) % n], top[i]) for i in range(n)]


def light(points, r=0.09):
    tube('lm_led', points, r, 4, 1)


# ---------- Башня «Есентай»: две пластины с изломом, высокая и низкая, низкий корпус со стеклом ----------
A, B, C, D, E = (-29, 1), (2, -38), (15, -31), (3, -10), (-18, 11)
D2 = (-5.5, -1.6)
H = 145
bottom, top = [A, B, C, D, E], [A, B, C, D2, E]
FLOOR = 4.0
walls = shell(ring3(bottom, 0), ring3(top, H))
for i, w in enumerate(walls):
    w.glaze(FLOOR, 1.75, lh=0.5, lo=0.2, skip=(17, 18, 19), fins=('lm_steel', 0.07, 0.24))
crown = {A: 150, B: 163, C: 162, D2: 155, E: 149.5}
rim = [(*p, crown[p]) for p in top]
for w in shell(ring3(top, H), rim):  # венец: стекло выше крыши, срез наискось, тонкие рёбра
    n = max(1, round(w.wide / 1.75))
    for i in range(n):
        w.panel('lm_skin', i / n + 0.004, (i + 1) / n - 0.004, 0.0, 1, 0.05, 0.95)
        back = [w.at(u, v, -0.25) for u, v in (((i + 1) / n, 0), (i / n, 0), (i / n, 1), ((i + 1) / n, 1))]
        quad('lm_steel', *back)
        w.bar('lm_steel', i / n - 0.05 / w.wide, i / n + 0.05 / w.wide, 0, 1, 0, 0.24, False)
    w.bar('lm_steel', 0, 1, 0.985, 1.0, -0.3, 0.3, False)
lid('lm_snow', ring3(top, H - 0.4))
slab('lm_louver', -10, -20, 0, -10, H - 0.4, 151)
w = walls[1]  # балконы по углу высокой пластины
for k in range(23, 34):
    v = (k * FLOOR + 0.5) / H
    w.panel('lm_dark', 0.64, 0.98, v, v + 3.4 / H, 0.12)
    w.bar('lm_steel', 0.62, 1.0, v - 0.5 / H, v + 0.55 / H, 0, 1.1)
w = walls[2]
for k in range(23, 34):
    v = (k * FLOOR + 0.5) / H
    w.panel('lm_dark', 0.02, 0.13, v, v + 3.4 / H, 0.12)
    w.bar('lm_steel', 0.0, 0.15, v - 0.5 / H, v + 0.55 / H, 0, 1.1)
w = walls[0]  # решётка техэтажей над крышей низкой пластины
for k in range(28, 36):
    v = k * FLOOR / H
    w.panel('lm_dark', 0.03, 0.26, v, v + 4.0 / H, 0.26)
    w.bar('lm_grey', 0.03, 0.26, v, v + 0.7 / H, 0.2, 0.6)
light([(*B, 163), (*C, 162)])
light([(*A, 150.2), (*B, 163.2)])

# низкая пластина: излом идёт сверху вниз наискось, по нему ночью светится линия
a, b, c, d = (-42, -7), (-9, -50), (3, -40), (-30, 2)


def fold(t, out):
    x, y = a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t
    return (x - 0.79 * out, y - 0.61 * out)


low, up = [a, fold(0.46, 1.2), b, c, d], [a, fold(0.24, 2.6), b, c, d]
L = 104
walls = shell(ring3(low, 0), ring3(up, L))
for w in (walls[0], walls[1], walls[2], walls[4]):
    w.glaze(FLOOR, 1.75, lh=0.5, lo=0.2, skip=(17, 18, 19), fins=('lm_steel', 0.07, 0.24))
rim = [(*a, 105.5), (*fold(0.24, 2.6), 107.5), (*b, 113), (*c, 113), (*d, 105.5)]
for i, w in enumerate(shell(ring3(up, L), rim)):
    n = max(1, round(w.wide / 1.75))
    for k in range(n):
        w.panel('lm_skin', k / n + 0.004, (k + 1) / n - 0.004, 0, 1, 0.05, 0.95)
        quad('lm_steel', *[w.at(u, v, -0.25) for u, v in (((k + 1) / n, 0), (k / n, 0), (k / n, 1), ((k + 1) / n, 1))])
    w.bar('lm_steel', 0, 1, 0.94, 1.0, -0.3, 0.3, False)
lid('lm_snow', ring3(up, L - 0.3))
light([(*fold(0.46, 1.5), 1), (*fold(0.24, 2.95), 107.6)], 0.12)
light([(*a, 105.8), (*fold(0.24, 2.6), 107.8), (*b, 113.3)])
# вход под козырьком со стороны проспекта
s = Side(b, c)
s.box('lm_steel', -2, s.long + 2, 5.2, 5.7, 0, 5)
s.glass(1.5, s.long - 1.5, 0.3, 5.0, 3, 1, 0.3, 'lm_shop', 0.2, 'lm_dark')

# нижний корпус: кровля полосами, стекло с косой сеткой
p, q, r, t = (4, -9), (45, 35), (29, 50), (-17, 11)
zs = {p: 8.0, q: 7.0, r: 12.5, t: 13.5}
foot = [p, q, r, t]
for w in shell(ring3(foot, 0), [(*x, zs[x]) for x in foot]):
    w.glaze(5, 2.4, line=None, wall='lm_dark')
    n = max(2, round(w.wide / 4))
    for i in range(n):
        for u0, u1 in ((i, i + 1), (i + 1, i)):
            tube('lm_steel', [w.at(u0 / n, 0, 0.25), w.at(u1 / n, 1, 0.25)], 0.09, 4, 1)
hat = [(p[0] + 1.5, p[1] - 3, 9), (q[0] + 3, q[1] - 1, 7.8), (r[0] + 1, r[1] + 3, 13.2), (t[0] - 0, t[1] + 1, 14.3)]
lid('lm_louver', hat)
lid('lm_dark', [(x, y, z - 0.9) for x, y, z in hat])
for w in shell([(x, y, z - 0.9) for x, y, z in hat], hat):
    w.panel('lm_steel')
for i in range(1, 12):
    k = i / 12
    tube('lm_steel', [tuple(mix(hat[0], hat[1], k) + Z * 0.08), tuple(mix(hat[3], hat[2], k) + Z * 0.08)], 0.1, 4, 1)
finish('lm_esentai')

# ---------- «Есентай Апартментс»: дома-«песочные часы», этажи сдвинуты группами, верх срезан наискось ----------
PARTS_OF = json.loads((HERE / 'landmark_parts.json').read_text())


def homes(name, seed):
    rnd = random.Random(seed)
    ring = outline(name)
    pts = [V((x, y, 0)) for x, y in ring]
    # ось дома: от середины одного торца к середине другого
    n = len(pts)
    far = max(((i, j) for i in range(n) for j in range(i)), key=lambda ij: (pts[ij[0]] - pts[ij[1]]).length)
    axis = max(((pts[i] - pts[j]) for i in range(n) for j in range(i)), key=lambda v: v.length).normalized()
    best = None
    for k in range(180):  # направление, поперёк которого дом уже всего
        g = math.radians(k)
        ax = V((math.cos(g), math.sin(g), 0))
        side = [p.dot(V((-ax.y, ax.x, 0))) for p in pts]
        if best is None or max(side) - min(side) < best[0]:
            best = (max(side) - min(side), ax)
    ax = best[1]
    nx = V((-ax.y, ax.x, 0))
    mid = sum(pts, V((0, 0, 0))) / n
    us = [(p - mid).dot(ax) for p in pts]
    half, wide = (max(us) - min(us)) / 2, best[0] / 2
    mid = mid + ax * (max(us) + min(us)) / 2
    waist = wide * 0.72

    def spot(u, v):
        return mid + ax * u + nx * v
    floor = 3.55
    for side, tall in ((1, 79), (-1, 70)):  # две пластины: у двора ниже, к городу выше
        z, lift = 0.0, []
        while z < tall - 4:
            count = min(rnd.choice((4, 5, 6, 7)), max(1, round((tall - z) / floor)))
            lift.append((z, z + count * floor))
            z += count * floor
        for k, (z0, z1) in enumerate(lift):
            jut = [rnd.uniform(0, 1.9) for _ in range(4)] if k else [0.4] * 4
            last = k == len(lift) - 1

            def plan(e):  # торцы наклонные: каждая группа этажей чуть вылетает
                r = [spot(-half - jut[0] * e, side * 1.4), spot(-half * 0.98 - jut[1] * e, side * (wide + jut[1] * e * 0.4)), spot(-half * 0.36, side * waist), spot(half * 0.36, side * waist), spot(half * 0.98 + jut[2] * e, side * (wide + jut[2] * e * 0.4)), spot(half + jut[3] * e, side * 1.4)]
                return [(p.x, p.y) for p in (r if side < 0 else r[::-1])]
            lo, hi = plan(0.25 if k % 2 else 1), plan(1 if k % 2 else 0.25)
            tops = [z1] * 6
            sheets = shell(ring3(lo, z0), ring3(hi, tops))
            for w in sheets[:5]:
                w.glaze(floor, 1.9, wall='lm_louver', line='lm_white', lh=0.62, lo=0.34, gap=0.1)
            lid('lm_dark', ring3(lo, z0 + 0.02))
            lid('lm_white', ring3(hi, z1))
            if last:  # венец: срез поднимается к дальнему торцу
                rise = [z1 + (9 if side > 0 else 4) * (0.12 + 0.88 * ((i if side > 0 else 5 - i) / 5)) for i in range(6)]
                for w in shell(ring3(hi, z1), [(*p, h) for p, h in zip(hi, rise)]):
                    m = max(1, round(w.wide / 1.9))
                    for i in range(m):
                        w.panel('lm_skin', i / m + 0.005, (i + 1) / m - 0.005, 0, 1, 0.05, 0.95)
                        quad('lm_steel', *[w.at(u, v, -0.2) for u, v in (((i + 1) / m, 0), (i / m, 0), (i / m, 1), ((i + 1) / m, 1))])
                    w.bar('lm_white', 0, 1, 0.93, 1, -0.3, 0.3, False)
                lid('lm_snow', ring3(hi, z1 + 0.05))
            if last or tall > 70:
                inner = Sheet((*lo[5], z0), (*lo[0], z0), (*hi[0], rise[0] if last else z1), (*hi[5], rise[5] if last else z1))
                inner.panel('lm_louver')
    # тёмная полоса лестниц и балконов на торцах, техэтаж сверху
    core = [spot(-half * 0.97, -1.7), spot(half * 0.97, -1.7), spot(half * 0.97, 1.7), spot(-half * 0.97, 1.7)]
    walls = shell([(p.x, p.y, 0) for p in core], [(p.x, p.y, 74) for p in core])
    for w in (walls[1], walls[3]):
        w.panel('lm_louver')
        for k in range(21):
            v = k * floor / 74
            w.bar('lm_white', 0.0, 0.42, v, v + 0.35 / 74, 0, 0.9)
            w.panel('lm_dark', 0.02, 0.4, v + 0.35 / 74, v + 2.6 / 74, 0.1)
            for q in range(6):
                w.bar('lm_steel', 0.45, 1, v + q * 0.55 / 74, v + (q * 0.55 + 0.16) / 74, 0, 0.18, False)
    roof = [spot(-half * 0.9, -3.4), spot(half * 0.9, -3.4), spot(half * 0.9, 3.4), spot(-half * 0.9, 3.4)]
    for w in shell([(p.x, p.y, 66) for p in roof], [(p.x, p.y, 81.5) for p in roof]):
        w.panel('lm_louver')
        for i in range(max(2, round(w.wide / 1.2)) + 1):
            u = i / max(2, round(w.wide / 1.2))
            w.bar('lm_grey', max(0, u - 0.08 / w.wide), min(1, u + 0.08 / w.wide), 0, 1, 0, 0.18, False)
    lid('lm_snow', [(p.x, p.y, 81.5) for p in roof])
    finish(f'lm_{name}')


for k, letter in enumerate('abc'):
    homes(f'esentai_{letter}', 11 + k)

# ---------- «Есентай Молл»: тёмный корпус с точками света на углу, стеклянная часть к башне ----------
P = [[(x * math.cos(math.radians(-TURN)) + z * math.sin(math.radians(-TURN)), x * math.sin(math.radians(-TURN)) - z * math.cos(math.radians(-TURN))) for x, z in q['ring']] for q in PARTS_OF['esentai_mall']]
ring = outline('esentai_mall')
S0 = min(ring, key=lambda p: p[1])  # южный угол: проспект
EAST, NORTH = max(ring, key=lambda p: p[0]), max(ring, key=lambda p: p[1])
WEST = min(ring, key=lambda p: p[0])
i = ring.index(S0)
order = ring[i:] + ring[:i]  # от южного угла против часовой: проспект, торец к башне, задняя сторона, запад
k_east, k_north = order.index(EAST), order.index(NORTH)
corner_w = order[-1] if math.dist(order[-1], S0) > 20 else order[-2]

front, west = Side(S0, EAST), Side(corner_w, S0)
out = max([0] + [(x - S0[0]) * front.uy - (y - S0[1]) * front.ux for x, y in order[1:k_east]]) + 0.15  # стена проспекта идёт с уступами: берём самый дальний
S0, EAST = front.at(-0.2, 0, out)[:2], front.at(front.long, 0, out)[:2]
front, west = Side(S0, EAST), Side(corner_w, S0)
KNEE = front.long * 0.66  # здесь тёмный корпус кончается, дальше стекло и светлый камень
deep = 52


def back_of(u, o):
    return front.at(u, 0, -o)[:2]


dark = [S0, front.at(KNEE, 0)[:2], back_of(KNEE, deep), (corner_w[0] * 0.8 + NORTH[0] * 0.2, corner_w[1] * 0.8 + NORTH[1] * 0.2), corner_w]
# задний объём по настоящему контуру, 19–22 м
block(order, 0, 19.0, 'lm_grey', None, roof='lm_snow', parapet=0.8)
rest = order[k_east:] + [S0]
for a_, b_ in zip(order[k_east:], order[k_east + 1:]):
    s = Side(a_, b_)
    if s.long < 8 or math.dist(a_, corner_w) < 1:
        continue
    lit = b_ == NORTH or a_ == order[k_east] or s.long > 90
    s.glass(1, s.long - 1, 0.4, 5.2, max(2, round(s.long / 4)), 1, 0.12, 'lm_shop' if lit else 'lm_window', 0.3, 'lm_dark')
    s.glass(1, s.long - 1, 6.2, 18.0, max(2, round(s.long / 2.2)), 3, 0.1, 'lm_skin', 0.16, 'lm_louver')
    s.box('lm_steel', 0, s.long, 5.3, 6.0, 0, 1.6)
    s.box('lm_white', 0, s.long, 18.2, 19.8, 0, 0.7)
# тёмный корпус: 26 м, верх отступает
block(dark, 5.6, 21.6, 'lm_louver', None, roof='lm_snow', parapet=0)
inner = [front.at(3.0, 0, -3.0)[:2], front.at(KNEE - 1, 0, -3.0)[:2], back_of(KNEE - 1, deep - 3), dark[3], west.at(4, 0, -3.0)[:2]]
block(inner, 21.6, 26.4, 'lm_dark', None, roof='lm_snow', parapet=0.6)
for s, corner, reach in ((front, 0.0, KNEE), (west, west.long, west.long * 0.92)):
    run = lambda d: corner + d if corner == 0 else corner - d  # d — метры от угла
    span = lambda d0, d1: (min(run(d0), run(d1)), max(run(d0), run(d1)))
    # витрины внизу и козырёк
    for d in range(0, int(reach), 6):
        u0, u1 = span(d + 0.25, min(reach, d + 5.75))
        s.panel('lm_shop' if (d // 6) % 4 else 'lm_window', u0, u1, 0.4, 5.0, 0.15, random.random())
        s.box('lm_dark', *span(d - 0.2, d + 0.2), 0, 5.2, 0, 0.5)
    s.box('lm_steel', *span(0, reach), 5.1, 5.7, 0, 1.4)
    # тёмное стекло: ленты этажей с окнами
    n = round(reach / 2.4)
    for q in range(n):
        for z0, z1 in ((13.9, 16.4), (17.0, 19.4)):
            d0, d1 = q * reach / n, (q + 1) * reach / n
            s.panel('lm_skin', *span(d0 + 0.05, d1 - 0.05), z0, z1, 0.06, random.random())
    # точки света: клин от угла 5,7–13,4 м, к концу сходит на нет
    top_of = lambda d: 5.9 + 7.6 * (1 - d / reach)
    pts = [(run(0), 5.7), (run(reach), 5.7), (run(0), 13.6)]
    s.shape('lm_dark', pts if corner == 0 else [pts[1], pts[0], pts[2]], 0.0, 0.5)
    rowz, rr = 6.3, 0
    while rowz < 13.2:
        d = 0.7 + (rr % 2) * 0.55
        while rowz < top_of(d) - 0.35 and d < reach:
            u = run(d)
            quad('lm_led', s.at(u, rowz - 0.17, 0.56), s.at(u + 0.17, rowz, 0.56), s.at(u, rowz + 0.17, 0.56), s.at(u - 0.17, rowz, 0.56))
            d += 1.1
        rowz, rr = rowz + 0.55, rr + 1
    light([s.at(run(0), 13.75, 0.6), s.at(run(reach), 5.85, 0.6)], 0.08)
    light([s.at(run(0), 16.7, 0.3), s.at(run(reach), 5.95, 0.4)], 0.08)
    # светлая сетка поверху
    s.box('lm_steel', *span(-0.4 if corner == 0 else -0.4, reach), 19.9, 22.3, 0, 0.7)
    for q in range(int(reach / 0.9)):
        s.box('lm_white', *span(q * 0.9, q * 0.9 + 0.36), 19.9, 22.3, 0.7, 0.95)
    light([s.at(run(3.5), 27.1, -2.8), s.at(run(reach - 1), 27.1, -2.8)], 0.08)
# стеклянная часть к башне: золотистое стекло с ромбами, экран, светлый верх
s, L0, L1 = front, KNEE, front.long
block([front.at(L0, 0, 0)[:2], EAST, back_of(L1 - 2, 40), back_of(L0, 40)], 0, 19.6, 'lm_sand', None, roof='lm_snow', parapet=0.6)
s.glass(L0 + 0.8, L1 - 0.8, 0.4, 5.0, round((L1 - L0) / 4), 1, 0.14, 'lm_shop', 0.3, 'lm_dark')
s.box('lm_steel', L0, L1, 5.1, 5.7, 0, 1.6)
g0, g1 = L0 + 1, L0 + (L1 - L0) * 0.42
m0, m1 = g1 + 1.5, g1 + 9.5
for u0, u1, kind in ((g0, g1, 'lm_bronze'), (m1 + 1.5, L1 - 1, 'lm_bronze')):
    s.glass(u0, u1, 6.2, 16.8, max(2, round((u1 - u0) / 1.5)), 5, 0.1, kind, 0.12, 'lm_sand')
    n = max(2, round((u1 - u0) / 2.2))
    for q in range(n):
        for x0, x1 in ((q, q + 1), (q + 1, q)):
            for k in range(4):
                tube('lm_sand', [s.at(u0 + (u1 - u0) * x0 / n, 6.2 + k * 2.65, 0.3), s.at(u0 + (u1 - u0) * x1 / n, 6.2 + (k + 1) * 2.65, 0.3)], 0.06, 3, 1)
s.box('lm_dark', m0 - 0.4, m1 + 0.4, 5.9, 18.4, 0, 1.0)
s.panel('lm_led', m0, m1, 6.3, 18.0, 1.05)
s.box('lm_white', L0, L1, 17.2, 19.9, 0, 0.8)
# пилон у угла: наклонная пластина с двумя белыми линиями
px, py = front.at(-9, 0, 7)[:2]
s = Side((px - 1.6, py - 1), (px + 3.6, py + 2))
for o0, o1, skew in ((0, 2.2, 3.4),):
    s.shape('lm_dark', [(0, 0), (s.long, 0), (s.long + skew, 21), (skew, 22.4)], o0, o1)
    s.shape('lm_dark', [(0, 0), (s.long, 0), (s.long + skew, 21), (skew, 22.4)], o1, o0)
    for u in (0.25, s.long - 0.9):
        s.shape('lm_led', [(u, 0.6), (u + 0.6, 0.6), (u + 0.6 + skew, 20.6), (u + skew, 20.8)], o1, o1 + 0.1)
    b_ = Side(s.b, s.a)
tube('lm_steel', [(px - 14, py + 6, 0), (px - 14, py + 6, 26)], 0.14, 8, 1)
mat('lm_flag', (0, 150, 190), 0.8)
wave = lambda k: (px - 14 + k * 0.9, py + 6 + math.sin(k * 1.1) * 0.35 * min(1, k / 3), 0)
for k in range(9):  # флаг страны на высоком флагштоке, с золотым солнцем
    p0, p1 = wave(k), wave(k + 1)
    q = [(p0[0], p0[1], 21.4 - k * 0.05), (p1[0], p1[1], 21.35 - k * 0.05), (p1[0], p1[1], 25.45 - k * 0.05), (p0[0], p0[1], 25.5 - k * 0.05)]
    quad('lm_flag', *q)
    quad('lm_flag', *q[::-1])
for o in (-0.42, 0.42):
    disc = [(px - 10 + math.cos(t) * 0.85, py + 6 + o, 23.4 + math.sin(t) * 0.85) for t in (i / 12 * 2 * math.pi for i in range(12))]
    for i in range(12):
        tri = (disc[i], disc[(i + 1) % 12], (px - 10, py + 6 + o, 23.4))
        quad('lm_gold', *(tri if o < 0 else tri[::-1]), (tri if o < 0 else tri[::-1])[2])
finish('lm_esentai_mall')

# ---------- «Мега»: стеклянная арка входа, белая лента вокруг дуги, белая стена на севере, складчатые крыши ----------
ring = outline('mega')
cx, cy = 17.2, 82.2  # середина дуги, подобрана по контуру
R = 78.5


def arc(deg, r, z=None):
    g = math.radians(deg)
    p = (cx + math.cos(g) * r, cy + math.sin(g) * r)
    return p if z is None else (*p, z)


def sweep(material, d0, d1, r, prof, n=40):
    """Полоса по дуге: prof — список (вылет, высота)."""
    for i in range(n):
        a_, b_ = d0 + (d1 - d0) * i / n, d0 + (d1 - d0) * (i + 1) / n
        for (o0, z0), (o1, z1) in zip(prof, prof[1:]):
            quad(material, arc(a_, r + o0, z0), arc(b_, r + o0, z0), arc(b_, r + o1, z1), arc(a_, r + o1, z1))


north = max(p[1] for p in ring)
main = [p for p in ring if p[1] > -12]
main = [arc(math.degrees(math.atan2(y - cy, x - cx)), R - 5.5) if x > 58 and 18 < y < 150 else (x, y) for x, y in main]  # за стеклом дуги стена отступает
south = [p for p in ring if p[1] <= -12]
# корпус первой очереди: снизу тёмное стекло и дерево, сверху светлые панели
block(main, 0, 14.5, 'lm_white', None, roof='lm_snow', parapet=0.4)
for a_, b_ in zip(main, main[1:] + main[:1]):
    s = Side(a_, b_)
    if s.long < 5 or (a_[0] > 40 and b_[0] > 40 and 0 < a_[1] < 190):
        continue
    s.box('lm_wood', 0, s.long, 0, 5.4, 0, 0.12)
    if s.long > 14:
        n = max(1, round(s.long / 16))
        for k in range(n):
            u = (k + 0.5) * s.long / n
            s.glass(u - 4, u + 4, 0.3, 4.6, 4, 1, 0.16, 'lm_window', 0.2, 'lm_dark')
    for k in range(1, 4):
        s.box('lm_concrete', 0, s.long, 5.4 + k * 2.3, 5.5 + k * 2.3, 0, 0.05)

# дуга к улице: стекло в два этажа, белые ленты
ARCH0, ARCH1 = -13, 13  # градусы, между ними арка входа
BOW0, BOW1 = -52, 58
for i in range(int(BOW1 - BOW0)):
    d0 = BOW0 + i
    p, q = arc(d0, R + 0.6), arc(d0 + 1, R + 0.6)
    w = Sheet((*p, 0), (*q, 0), (*q, 6.6), (*p, 6.6))
    w.panel('lm_dark')
    w.panel('lm_shop' if i % 7 in (2, 3, 4) else 'lm_skin', 0.06, 0.94, 0.05, 0.97, 0.06, random.random())
    if i % 9 == 0:
        w.bar('lm_wood', 0, 0.9, 0, 1, 0, 0.7)
    if not ARCH0 <= d0 < ARCH1:
        p, q = arc(d0, R - 2.5), arc(d0 + 1, R - 2.5)
        w = Sheet((*p, 8), (*q, 8), (*q, 13), (*p, 13))
        w.panel('lm_dark')
        for k in range(2):
            w.panel('lm_skin', 0.05, 0.95, 0.02 + k * 0.5, 0.48 + k * 0.5, 0.06, random.random())
sweep('lm_white', BOW0, BOW1 + 4, R, [(-3, 6.4), (2.6, 6.4), (4.4, 6.9), (4.7, 7.6), (4.1, 8.5), (3.6, 8.6), (3.3, 8.0), (-3, 8.0)], 60)
sweep('lm_skin', BOW0, BOW1 + 4, R, [(3.75, 8.5), (3.75, 9.4)], 60)
sweep('lm_white', BOW0, ARCH0 - 1, R - 3, [(-3, 12.9), (3.0, 12.9), (4.8, 13.5), (4.9, 14.3), (4.0, 15.0), (-14, 15.8)], 24)
# второй этаж справа от арки: козырёк острым крылом уходит вперёд
sweep('lm_white', ARCH1 + 1, BOW1, R - 3, [(-3, 12.9), (4.4, 12.9), (6.4, 13.5), (6.5, 14.2), (5.4, 14.9), (-14, 16.2)], 30)
tip = [arc(ARCH1 + 1, R + 3.5, 14.2), arc(ARCH1 - 4, R + 7, 13.9), arc(ARCH1 + 1, R - 12, 16)]
quad('lm_white', *tip, tip[2])
quad('lm_white', tip[2], tip[1], tip[0], tip[0])

# арка: стеклянная стена, толстый белый свод с вылетом, назад уходит цилиндрической крышей
ax0, ax1 = arc(ARCH0, R + 1.2), arc(ARCH1, R + 1.2)
front = Side(ax0, ax1)
W = front.long
SPRING, TOP_Z = 13.0, 23.5
over = lambda u: SPRING + (TOP_Z - SPRING) * (1 - ((u - W / 2) / (W / 2 + 8)) ** 2)  # пологая дуга
front.shape('lm_dark', [(0, 0), (W, 0)] + [(W - W * i / 24, over(W - W * i / 24) - 0.4) for i in range(25)], -0.3, 0)
nu = 16
for i in range(nu):
    u0, u1 = W * i / nu + 0.09, W * (i + 1) / nu - 0.09
    for k in range(12):
        z0, z1 = k * 2 + 0.09, k * 2 + 1.93
        lim0, lim1 = over(u0) - 0.7, over(u1) - 0.7
        if z0 > min(lim0, lim1) - 0.3:
            continue
        kind = 'lm_shop' if k < 2 and i % 8 in (3, 4) else 'lm_skin'
        quad(kind, front.at(u0, z0, 0.08), front.at(u1, z0, 0.08), front.at(u1, min(z1, lim1), 0.08), front.at(u0, min(z1, lim0), 0.08), random.random())
for i in range(0, nu + 1, 4):  # стойки витража
    u = W * i / nu
    front.box('lm_steel', u - 0.12, u + 0.12, 0, over(u) - 0.6, 0.1, 0.5)
front.box('lm_white', -2, W + 2, 6.4, 8.2, 0.1, 5.2)
front.box('lm_wood', W * 0.36, W * 0.64, 0, 5.2, 0.1, 2.6)
front.glass(W * 0.38, W * 0.62, 0.2, 4.6, 6, 1, 2.65, 'lm_shop', 0.2, 'lm_dark')
n, u_of = 28, lambda i: -8 + (W + 16) * i / 28
for i in range(n):
    u0, u1 = u_of(i), u_of(i + 1)
    z0, z1 = over(u0), over(u1)
    lip = [(0.0, 6.5), (1.5, 6.9), (1.9, 6.2)]
    quad('lm_white', front.at(u0, z0, -46), front.at(u0, z0 + 1.5, 6.9), front.at(u1, z1 + 1.5, 6.9), front.at(u1, z1, -46))
    quad('lm_white', front.at(u0, z0 + 1.5, 6.9), front.at(u0, z0, 6.5), front.at(u1, z1, 6.5), front.at(u1, z1 + 1.5, 6.9))
    quad('lm_wood', front.at(u0, z0, 6.5), front.at(u0, z0 - 0.1, -0.2), front.at(u1, z1 - 0.1, -0.2), front.at(u1, z1, 6.5))
for u in (u_of(0), u_of(n)):
    for m in (0, 1):
        q = [front.at(u, 8, -46), front.at(u, 8, 1.0), front.at(u, over(u) + 0.2, 1.0), front.at(u, over(u), -46)]
        quad('lm_white', *(q if m else q[::-1]))

# белая стена с округлой рамой на северо-востоке: нависает над витринами
E0, E1 = arc(50, R - 2), (69.6, 186)
wall = Side(E0, (E1[0] + 0.5, E1[1]))
L = wall.long
top_z = lambda u: 17.0 + 5.5 * (u / L)
OUT_ = 7.5
wall.shape('lm_white', [(0, 7.2), (L, 7.2), (L, top_z(L) - 0.6), (0, top_z(0) - 0.6)], -8, OUT_ - 0.9)
for i in range(1, 13):  # панели
    wall.box('lm_concrete', L * i / 13 - 0.04, L * i / 13 + 0.04, 7.4, top_z(L * i / 13) - 0.8, OUT_ - 0.95, OUT_ - 0.87)
for k in range(1, 6):
    wall.box('lm_concrete', 0.5, L - 0.5, 7.2 + k * 2.2, 7.27 + k * 2.2, OUT_ - 0.95, OUT_ - 0.87)
edge = [(0, 6.6), (L - 1.6, 6.6), (L - 0.5, 7.0), (L + 0.2, 7.9), (L + 0.5, 9.2), (L + 0.5, top_z(L) - 1.9), (L + 0.1, top_z(L) - 0.7), (L - 0.8, top_z(L) + 0.1), (L - 2, top_z(L) + 0.2), (0, top_z(0))]
c0 = (L / 2, 13)
slim = [(u + (c0[0] - u) * 0.0 + (-1.1 if u > L - 3 else 0), z + (1.0 if z < 9 else -1.0 if z > 15 else 0)) for u, z in edge]
for i in range(len(edge) - 1):
    a_, b_, c_, d_ = edge[i], edge[i + 1], slim[i + 1], slim[i]
    quad('lm_white', wall.at(*a_, OUT_ + 0.5), wall.at(*b_, OUT_ + 0.5), wall.at(*c_, OUT_ + 0.5), wall.at(*d_, OUT_ + 0.5))
    quad('lm_white', wall.at(*a_, -8), wall.at(*b_, -8), wall.at(*b_, OUT_ + 0.5), wall.at(*a_, OUT_ + 0.5))
    quad('lm_white', wall.at(*d_, OUT_ + 0.5), wall.at(*c_, OUT_ + 0.5), wall.at(*c_, OUT_ - 0.9), wall.at(*d_, OUT_ - 0.9))
wall.glass(2, L - 9, 0.3, 6.2, 16, 1, 1.2, 'lm_shop', 0.25, 'lm_dark')
for k in range(5):
    wall.box('lm_wood', L * k / 5 + 0.5, L * k / 5 + 1.5, 0, 6.6, 1.2, 3.4)
wall.box('lm_wood', L - 9, L, 0, 6.6, -4, 3.0)
for k in range(4):
    wall.box('lm_led', L - 8 + k * 2, L - 7.8 + k * 2, 0.5, 6.2, 3.0, 3.06)

# крыши: белые складки, купола, стеклянный фонарь
def fold_roof(pts, thick=0.9):
    lid('lm_snow', pts)
    low_ = [(x, y, z - thick) for x, y, z in pts]
    area = sum(p[0] * q[1] - q[0] * p[1] for p, q in zip(pts, pts[1:] + pts[:1]))
    if area < 0:
        pts, low_ = pts[::-1], low_[::-1]
    for w in shell(low_, pts):
        w.panel('lm_white')


fold_roof([(-38, 118, 15.5), (50, 128, 17), (64, 146, 18), (68, 188, 22.4), (-36, 195, 17)])
fold_roof([(-84, 8, 15.4), (52, 14, 16.4), (74, 30, 18), (40, 58, 19), (-84, 60, 17)])
for x, y, rr, hh in ((-6, 96, 26, 6.5), (-62, 90, 24, 4.0)):
    lathe('lm_white', [(rr, 14.6), (rr, 17), (rr * 0.98, 17.4), (rr * 0.7, 17 + hh * 0.62), (rr * 0.34, 17 + hh * 0.92), (rr * 0.2, 17 + hh)], (x, y, 0), 40)
    lathe('lm_skin', [(rr * 0.2, 17 + hh), (rr * 0.1, 17 + hh * 1.22), (0, 17 + hh * 1.35)], (x, y, 0), 12)
block(oval(33, 33, 2, 40, -76, 88.5), 0, 15.6, 'lm_white', 'lm_window', 5.2, 5, 0.5, 0.4, parapet=0.6)
for x0, y0, x1, y1 in ((-20, 20, 10, 28), (0, 150, 26, 158), (-24, 165, 6, 172)):
    slab('lm_white', x0, y0, x1, y1, 16.5, 19.4)
    slab('lm_skin', x0 + 0.8, y0 + 0.8, x1 - 0.8, y1 - 0.8, 19.4, 19.7)

# вторая очередь на юге: белый клин с острым носом, внизу терракота, овальный стеклянный купол
block(south, 0, 6.2, 'lm_wood', 'lm_window', 6.2, 7, 0.6, 0.62, roof=None, parapet=0)
x0, y0, x1, y1 = bounds(south)
wedge = [(x0 - 1, y0 - 1), (x1 - 4, y0 - 1), (x1 + 9, y1 + 8), (x0 + 6, y1 + 1)]
hs = [13.5, 14.5, 20.5, 15.0]
for i, w in enumerate(shell([(*p, 6.2) for p in wedge], [(*p, h) for p, h in zip(wedge, hs)])):
    w.panel('lm_white')
    for k in range(1, 4):
        w.bar('lm_concrete', 0, 1, k / 4, k / 4 + 0.008, 0, 0.05, False)
    n = max(1, round(w.wide / 30))
    for q in range(n):
        u = (q + 0.62) / n
        w.panel('lm_dark', u - 3.6 / w.wide, u + 3.6 / w.wide, 0.28, 0.78, 0.06)
        w.panel('lm_skin', u - 3.4 / w.wide, u + 3.4 / w.wide, 0.31, 0.75, 0.1, random.random())
lid('lm_snow', [(*p, h) for p, h in zip(wedge, hs)])
lid('lm_wood', [(*p, 6.2) for p in wedge])
lathe('lm_white', [(25, 14), (25, 18.6), (23.6, 19.0)], (2, -118, 0), 40)
lathe('lm_skin', [(23.6, 18.9), (17, 21.0), (9, 22.4), (0, 23)], (2, -118, 0), 40)
for i in range(20):
    g = i / 20 * 2 * math.pi
    tube('lm_white', [(2 + math.cos(g) * r, -118 + math.sin(g) * r, z + 0.1) for r, z in ((23.6, 18.9), (17, 21.0), (9, 22.4), (0.4, 23))], 0.12, 3, 1)
for k in range(3):
    slab('lm_white', -40, -190 + k * 22, 30, -182 + k * 22, 14.4, 16.6)
    slab('lm_skin', -39, -189.2 + k * 22, 29, -182.8 + k * 22, 16.6, 16.8)

finish('lm_mega')

# ---------- «Мега», северные корпуса: «зебра» и глухой корпус залов ----------
rnd = random.Random(8)


def zebra(name, high, stripes):
    ring = outline(name)
    block(ring, 0, high, 'lm_white', None, roof='lm_snow', parapet=1.0)
    for a_, b_ in zip(ring, ring[1:] + ring[:1]):
        s = Side(a_, b_)
        if s.long < 12:
            continue
        if not stripes:
            for k in range(1, round(high / 4)):
                s.box('lm_concrete', 0, s.long, k * 4, k * 4 + 0.12, 0, 0.06)
            for k in range(1, round(s.long / 6)):
                s.box('lm_concrete', k * 6, k * 6 + 0.1, 0, high, 0, 0.06)
            s.glass(s.long * 0.3, s.long * 0.7, 0.3, 4.4, 8, 1, 0.1, 'lm_window', 0.2, 'lm_dark')
            continue
        n = round(s.long / 2.1)
        zs = [high * k / 14 for k in range(15)]
        phase = rnd.random() * 6
        for i in range(n):  # бордовые полосы: гнутся вместе, местами сходятся и кончаются
            u = (i + 0.5) * s.long / n
            z0, z1 = (0, 14) if rnd.random() < 0.7 else rnd.choice(((0, 9), (0, 11), (4, 14), (6, 14)))
            left, right = [], []
            for k in range(z0, z1 + 1):
                z = zs[k]
                sway = 0.5 * math.sin(z * 0.27 + u * 0.09 + phase) + 0.28 * math.sin(z * 0.62 - u * 0.2 + i * 0.6)
                half = (0.4 + 0.16 * math.sin(z * 0.5 + i * 2.1)) * (min(1, (k - z0) / 2 + 0.05) if z0 else 1) * (min(1, (z1 - k) / 2 + 0.05) if z1 < 14 else 1)
                c = min(s.long - 0.6, max(0.6, u + sway))
                left.append((c - half, z))
                right.append((c + half, z))
            for k in range(len(left) - 1):
                quad('lm_wine', s.at(*left[k], 0.07), s.at(*right[k], 0.07), s.at(*right[k + 1], 0.07), s.at(*left[k + 1], 0.07))
        s.box('lm_white', 0, s.long, high - 0.2, high + 1.05, 0, 0.12)
    finish(f'lm_{name}')


zebra('mega_zebra', 30, True)
zebra('mega_box', 22, False)
