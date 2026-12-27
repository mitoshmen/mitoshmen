"""План парка на Көк-Төбе: рельеф, дорожки, рельсы горки, деревья, места. Нужны numpy и shapely.
python tools/koktobe_plan.py -> public/koktobe/plan.json (для игры) и tools/koktobe.json (для Blender).
Порядок мест как в настоящем парке, расстояния уменьшены. x — восток, z — юг, y — вверх, метры."""
import json
import math
import random
from pathlib import Path

import numpy as np
import shapely
from shapely.geometry import LineString, Point, Polygon, box

HERE = Path(__file__).parent
rnd = random.Random(4)
PLATEAU = [(-38, -58), (-20, -68), (30, -68), (42, -56), (48, -28), (50, 20), (46, 70), (16, 86), (10, 100), (12, 128), (34, 140), (34, 186), (-34, 186), (-34, 140), (-12, 128), (-10, 100), (-18, 86), (-44, 68), (-48, 20), (-46, -30)]
top = Polygon(PLATEAU)
TOWER = (0, 162)
RISE = (86, 130, 8)  # подъём дорожки к телебашне: откуда, докуда, на сколько


def smooth(t):
    t = max(0.0, min(1.0, t))
    return t * t * (3 - 2 * t)


def walk(z):
    return RISE[2] * smooth((z - RISE[0]) / (RISE[1] - RISE[0]))


# ---------- рельсы: вниз по западному склону, потом цепь тянет обратно наверх ----------
DOWN = [(-45, 42), (-56, 48), (-76, 62), (-96, 60), (-98, 40), (-80, 28), (-84, 12), (-104, 8), (-124, 18), (-128, 42), (-114, 64), (-126, 86), (-152, 88), (-168, 64), (-154, 38), (-168, 12), (-158, -10)]
LIFT = [(-138, -20), (-116, -20), (-88, -20), (-64, -19), (-54, -10), (-50.5, 8), (-49.5, 24), (-46.5, 36)]


def spline(points, step=1.5):
    p = [np.array(q, float) for q in points]
    n, out = len(p), []
    for i in range(n):
        a, b, c, d = (p[(i + k) % n] for k in (-1, 0, 1, 2))
        for k in range(24):
            t = k / 24
            out.append(0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3))
    line = LineString([*out, out[0]])
    m = round(line.length / step)
    return [line.interpolate(i / m, True).coords[0] for i in range(m)], line.length


track, length = spline(DOWN + LIFT)
nearest = lambda q: min(range(len(track)), key=lambda i: math.dist(track[i], q))
bottom, up = nearest(LIFT[0]), nearest(LIFT[4])
LOW, HIGH = -62.0, 1.1
ys = []
for i in range(len(track)):
    if i <= bottom:
        t = i / bottom
        ys.append(HIGH + (LOW - HIGH) * (0.82 * t + 0.18 * smooth(t)) + 1.7 * math.sin(t * math.pi * 7) * math.sin(t * math.pi))
    elif i <= up:
        ys.append(LOW + (HIGH - LOW) * smooth((i - bottom) / (up - bottom)) * 1.0)
    else:
        ys.append(HIGH)
for _ in range(6):  # без резких изломов
    ys = [(ys[i - 1] + 2 * ys[i] + ys[(i + 1) % len(ys)]) / 4 for i in range(len(ys))]
rails = LineString([*track, track[0]])

# ---------- рельеф ----------
STEP = 4
xs, zs = list(range(-300, 281, STEP)), list(range(-300, 421, STEP))
T = np.array(track)
Y = np.array(ys)


def height(x, z):
    p = Point(x, z)
    d = top.distance(p)
    if d == 0:
        return walk(z) - 0.04
    edge = top.exterior.interpolate(top.exterior.project(p))
    wave = math.sin(x * 0.047 + z * 0.021) * math.cos(z * 0.039 - x * 0.013) * 3.2 + math.sin(x * 0.11 + 2) * math.sin(z * 0.093) * 1.1
    h = walk(z) - 0.04 - 0.3 * d - 0.34 * max(0, d - 10) + wave * min(1, d / 30) + max(0, d - 120) * 0.2
    far = np.hypot(T[:, 0] - x, T[:, 1] - z)
    n = int(far.argmin())
    if far[n] < 16:  # под рельсами склон подрезан
        k = smooth(1 - (far[n] - 3) / 13)
        h = h * (1 - k) + min(h, Y[n] - 1.5) * k
    return h


grid = [[round(height(x, z), 2) for x in xs] for z in zs]


def land(x, z):
    i, k = (x - xs[0]) / STEP, (z - zs[0]) / STEP
    a, b = int(min(len(xs) - 2, max(0, i))), int(min(len(zs) - 2, max(0, k)))
    u, v = i - a, k - b
    return (grid[b][a] * (1 - u) + grid[b][a + 1] * u) * (1 - v) + (grid[b + 1][a] * (1 - u) + grid[b + 1][a + 1] * u) * v


# ---------- дорожки ----------
road = lambda pts, w: LineString(pts).buffer(w / 2, join_style='round')
paths = [box(-34, -58, 38, -33), road([(2, -40), (2, 40)], 13), road([(0, -24), (-22, -20)], 9), road([(0, -24), (30, -22)], 8), Point(2, -24).buffer(12), road([(-40, 38), (2, 36), (30, 34)], 7), road([(-26, 8), (28, 10)], 8),
         road([(-24, -6), (-24, 24)], 9), road([(26, -2), (28, 40)], 8), box(-14, 38, 18, 68), road([(16, 46), (24, 60), (18, 72)], 7), road([(0, 62), (0, 150)], 8), Point(*TOWER).buffer(20), road([(-40, 28), (-40, 50)], 8), road([(14, -12), (2, -12)], 9)]
paved = shapely.unary_union(paths).intersection(top.buffer(-0.6)).simplify(0.15)
fine = shapely.segmentize(paved, 3)
tri = [list(g.exterior.coords)[:3] for g in shapely.constrained_delaunay_triangles(fine).geoms]
deck = Polygon([(-16, -67.4), (30, -67.4), (41, -56), (41, -55), (-16, -55)]).intersection(top.buffer(-0.3))

# ---------- препятствия: прямоугольники [x1, z1, x2, z2, верх] и круги [x, z, r, верх] ----------
rects = [[-35, -56.5, -22, -43.5, 9], [1, -58.9, 17, -57.7, 2.6], [-37.5, -28, -25, -12, 8], [24, -36, 42, -23.5, 10], [29, 3, 43, 17, 6], [33, 29.5, 38, 39, 12], [-11, 44.4, 15, 45, 1], [-11, 61, 15, 61.6, 1], [-11, 44.4, -10.4, 61.6, 1], [14.4, 44.4, 15, 61.6, 1],
         [22.5, 51, 44, 52, 1.5], [22.5, 68, 44, 69, 1.5], [22.5, 51, 23.2, 69, 1.5], [43.3, 51, 44, 69, 1.5], [22.5, 59.7, 44, 60.3, 1.5], [-46, 29, -43.6, 51, 2], [32, -14, 36, -10.5, 4], [32, -7, 36, -3.5, 4], [-9.5, 151, 9.5, 173, 20], [-15.2, 149, -11, 170.5, 9]]
circles = [[2, -24, 3.5, 3], [-32, -1.4, 1.5, 4], [-32, 17.4, 1.5, 4], [-28, -1.4, 1.5, 4], [-28, 17.4, 1.5, 4]]

BENCH = [(-6, -10, 1), (-6, 4, 1), (-6, 20, 1), (10, 2, -1), (10, 20, -1), (-6, 32, 1), (-18, 60, 1), (-6, 98, 1), (6, 108, -1), (-8, 124, 1)]
LAMPS = [(-7, -44), (11, -44), (-12, -32), (16, -32), (-6, -14), (10, -14), (-6, -2), (10, -4), (-6, 12), (10, 14), (-6, 27), (10, 28), (-20, 30), (20, 30), (-18, 42), (22, 44), (20, 56), (-5, 72), (5, 82), (-5, 92), (5, 102), (-5, 112), (5, 122), (-8, 134), (8, 134), (-18, 150), (18, 150), (-20, 172), (20, 172), (-22, -34), (24, -44), (-36, 60)]
# деревья: на вершине на газонах, на склонах лес; у края реже и ниже, чтобы город было видно
trees = []
solid = shapely.unary_union([box(*r[:4]) for r in rects] + [Point(*c[:2]).buffer(c[2]) for c in circles])
keep = paved.buffer(1.6)
cable = LineString([(-34, -54), (-200, -164)]).buffer(11)
while len(trees) < 46:
    x, z = rnd.uniform(-46, 48), rnd.uniform(-52, 184)
    p = Point(x, z)
    if top.buffer(-2.5).contains(p) and not keep.contains(p) and solid.distance(p) > 2.6 and all(math.dist((x, z), t[:2]) > 5 for t in trees) and not (x < -36 and z < 60) and Point(-30, 8).distance(p) > 20:
        trees.append([round(x, 1), round(z, 1), round(walk(z), 2), round(rnd.uniform(0.75, 1.3), 2), 0 if rnd.random() < 0.7 else 1])
near = len(trees)
spots = {}
while len(trees) < near + 1700:
    x, z = rnd.uniform(-285, 270), rnd.uniform(-285, 400)
    p = Point(x, z)
    d = top.distance(p)
    grove = math.sin(x * 0.03 + 1) * math.cos(z * 0.027) + rnd.uniform(-0.5, 0.9)
    if d < 13 or d > 215 or grove < 0 or rails.distance(p) < 5.5 or cable.contains(p):
        continue
    cell = (round(x / 4), round(z / 4))
    if cell in spots:
        continue
    spots[cell] = 1
    trees.append([round(x, 1), round(z, 1), round(land(x, z) - 0.3, 1), round(rnd.uniform(0.7, 1.5) * min(1, 0.55 + d / 60), 2), 0 if rnd.random() < 0.62 else 1])

# канатка: от верхней станции к нижней, направление настоящее
CABLE = {'from': [-28.5, 5.4, -50], 'dir': [-0.832, -0.555], 'len': 250, 'slope': 0.2, 'post': 120}
px, pz = (CABLE['from'][k] + CABLE['dir'][n] * CABLE['post'] for n, k in ((0, 0), (1, 2)))
CABLE['ground'] = round(land(px, pz), 1)
# что видно в бинокль: известные здания города относительно вершины
city = json.loads((HERE.parent / 'public' / 'almaty' / 'map.json').read_text())
views = [[k, round(x - 6536.7), round(z - 522)] for k, x, z in city['marks'] if 330 < math.hypot(x - 6536.7, z - 522) < 9000 and k != 'cablecar']
plan = {
    'cable': CABLE, 'views': views,
    'plateau': PLATEAU, 'rise': RISE, 'tower': TOWER, 'rects': rects, 'circles': circles, 'lamps': LAMPS, 'benches': BENCH, 'trees': trees, 'near': near,
    'track': [[round(x, 2), round(y, 2), round(z, 2)] for (x, z), y in zip(track, ys)], 'lift': [bottom, up], 'length': round(length, 1),
}
out = HERE.parent / 'public' / 'koktobe' / 'plan.json'
out.parent.mkdir(exist_ok=True)
out.write_text(json.dumps(plan, separators=(',', ':')))
(HERE / 'koktobe.json').write_text(json.dumps({'grid': grid, 'xs': [xs[0], len(xs)], 'zs': [zs[0], len(zs)], 'step': STEP, 'paved': [[[round(a, 2), round(b, 2)] for a, b in t] for t in tri], 'deck': list(deck.exterior.coords)[:-1]}, separators=(',', ':')))
drop = max((ys[i] - ys[(i + 1) % len(ys)]) / 1.5 for i in range(len(ys)))
print('рельсы', round(length), 'м, точек', len(track), 'низ', bottom, 'подъём до', up, 'самый крутой уклон', round(drop, 2), 'мощение', len(tri), 'деревьев', len(trees), 'файл', out.stat().st_size)
print('рельсы над склоном', round(min(ys[i] - land(*track[i]) for i in range(len(track))), 2), round(max(ys[i] - land(*track[i]) for i in range(len(track))), 2))
