"""Медеу и Шымбулак: рельеф, трассы, канатки, леса и дома из открытых данных.
Высоты — Terrain Tiles на AWS (SRTM и другие), остальное — Overture Maps на основе OpenStreetMap (ODbL).
Запуск: python tools/build_tau.py <папка>, внутри dem/14_x_y.png, dem/12_x_y.png (terrarium) и ov/*.parquet.
  первый раз  — пишет public/tau/height.bin, plan.json и картинки масок в <папка>/bake
  потом tools/render_tau.py <папка> (Blender) печёт свет и дальние горы
  с ключом --paint — складывает землю в public/tau/ground.webp
Координаты в метрах от 43.138, 77.08: x — на восток, z — на юг, высота от льда Медеу."""
import json
import math
import sys
from pathlib import Path

import numpy as np
import pyarrow.parquet as pq
import shapely
from PIL import Image, ImageDraw
from scipy import ndimage
from shapely import wkb
from shapely.geometry import LineString

SRC = Path(sys.argv[1])
BAKE = SRC / 'bake'
OUT = Path(__file__).resolve().parent.parent / 'public' / 'tau'
LAT0, LON0, ICE = 43.138, 77.08, 1697.6
KX, KZ = 111320 * math.cos(math.radians(LAT0)), 111132
HALF, STEP, N = 3200, 10, 641
RINK = (-1707, -2166, 0.719)  # середина льда и поворот: длинная ось идёт на юго-восток
PIX = 2048

if '--paint' not in sys.argv:
    BAKE.mkdir(exist_ok=True)
    OUT.mkdir(exist_ok=True)


def tiles(zoom, x0, x1, y0, y1):
    out = np.zeros(((y1 - y0) * 256, (x1 - x0) * 256), np.float32)
    for x in range(x0, x1):
        for y in range(y0, y1):
            a = np.asarray(Image.open(SRC / 'dem' / f'{zoom}_{x}_{y}.png').convert('RGB')).astype(np.float32)
            out[(y - y0) * 256:(y - y0 + 1) * 256, (x - x0) * 256:(x - x0 + 1) * 256] = a[..., 0] * 256 + a[..., 1] + a[..., 2] / 256 - 32768
    return out


def sample(data, zoom, x0, y0, X, Z):
    lon, lat, n = LON0 + X / KX, LAT0 - Z / KZ, 2 ** zoom * 256
    px = (lon + 180) / 360 * n - x0 * 256 - 0.5
    py = (1 - np.arcsinh(np.tan(np.radians(lat))) / math.pi) / 2 * n - y0 * 256 - 0.5
    return ndimage.map_coordinates(data, [py, px], order=1, mode='nearest')


def flat(g):
    return shapely.transform(g, lambda p: np.column_stack(((p[:, 0] - LON0) * KX, (LAT0 - p[:, 1]) * KZ)))


def rows(kind):
    for r in pq.read_table(SRC / 'ov' / f'{kind}.parquet').to_pylist():
        r['g'] = flat(wkb.loads(r['geometry']))
        r['name'] = (r.get('names') or {}).get('primary')
        yield r


def parts(g):
    if hasattr(g, 'geoms'):
        for q in g.geoms:
            yield from parts(q)
    else:
        yield g


def mask(shapes, size=N, grow=0.0, soft=4):
    """Сколько каждой клетки занято: рисуем крупнее и сжимаем"""
    big = size * soft
    im = Image.new('L', (big, big), 0)
    d = ImageDraw.Draw(im)
    k = big / (2 * HALF + STEP)
    for g in shapes:
        g = g.buffer(grow) if grow else g
        for p in parts(g):
            if p.geom_type != 'Polygon' or p.is_empty:
                continue
            put = lambda c: [((x + HALF + STEP / 2) * k, (z + HALF + STEP / 2) * k) for x, z in c]
            d.polygon(put(p.exterior.coords), fill=255)
            for hole in p.interiors:
                d.polygon(put(hole.coords), fill=0)
    return np.asarray(im.resize((size, size), Image.BOX)).astype(np.float32) / 255


def paint():
    """Земля сверху: снег, ельник, скалы, трассы и дороги под запечённым солнцем"""
    w = np.load(BAKE / 'world.npz')
    up = lambda a, order=1: ndimage.map_coordinates(a, np.mgrid[0:PIX, 0:PIX] * (N - 1) / (PIX - 1), order=order, mode='nearest')
    img = lambda n: np.asarray(Image.open(BAKE / f'{n}.png').convert('L')).astype(np.float32) / 255
    rng = np.random.default_rng(3)
    noise = lambda s: (lambda n: (n - n.mean()) / n.std())(ndimage.gaussian_filter(rng.random((PIX, PIX)).astype(np.float32), s, mode='wrap'))
    fine, mid, big = noise(0.7), noise(3), noise(14)
    snow = np.array([0.93, 0.955, 1.0]) * (1 + 0.012 * fine + 0.014 * mid)[..., None]
    col = snow
    mix = lambda a, b, k: a + (np.asarray(b) - a) * np.clip(k, 0, 1)[..., None]
    grass = np.clip(up(w['scrub']) * 0.5 + 0.12 * big + 0.16 * mid - 0.1, 0, 0.55) * (1 - np.clip(up(w['H']) / 1300, 0, 1))
    col = mix(col, np.array([0.5, 0.43, 0.33]), grass)
    stone = up(w['rock'])
    col = mix(col, np.array([0.36, 0.33, 0.33]) * (1 + 0.16 * fine + 0.1 * mid)[..., None], np.clip(stone * 1.25 + 0.3 * mid * (stone > 0.1) - 0.1, 0, 0.94))
    wood = up(w['wood'])
    col = mix(col, np.array([0.17, 0.235, 0.215]) * (1 + 0.24 * fine + 0.1 * mid)[..., None], np.clip(wood * 1.15 + 0.35 * fine * (wood > 0.06) + 0.1 * mid * (wood > 0.06), 0, 0.93))
    piste = img('piste')
    col = mix(col, np.array([0.965, 0.98, 1.0]), ndimage.gaussian_filter(piste, 1.2))
    col = mix(col, np.array([0.56, 0.57, 0.6]) * (1 + 0.05 * mid)[..., None], img('road') * 0.9)
    col = mix(col, np.array([0.5, 0.51, 0.55]) * (1 + 0.05 * mid)[..., None], ndimage.gaussian_filter(img('park'), 0.8) * 0.85)
    col = mix(col, np.array([0.52, 0.5, 0.5]), img('steps'))
    shade = (np.asarray(Image.open(BAKE / 'shade.png').convert('RGB')).astype(np.float32) / 255) ** 2.2
    shade = shade / np.percentile(shade.mean(-1), 92)
    out = np.clip(col, 0, 1) ** 2.2 * np.clip(shade, 0, 1.25)
    Image.fromarray((np.clip(out, 0, 1) ** (1 / 2.2) * 255).astype(np.uint8)).save(OUT / 'ground.webp', quality=80, method=6)


if '--paint' in sys.argv:
    paint()
    sys.exit()

axis = np.linspace(-HALF, HALF, N)
X, Z = np.meshgrid(axis, axis)
ramp = lambda v, a, b: np.clip((v - a) / (b - a), 0, 1) ** 2 * (3 - 2 * np.clip((v - a) / (b - a), 0, 1))

land, infra, use, segs, homes = (list(rows(k)) for k in ('land', 'infrastructure', 'land_use', 'segment', 'building'))
area = shapely.box(-HALF, -HALF, HALF, HALF)
ROADS = {'secondary': 9, 'tertiary': 7, 'residential': 5.5, 'unclassified': 5.5, 'service': 5, 'track': 4}
roads = [(p, ROADS[r['class']]) for r in segs if r['class'] in ROADS for p in parts(r['g'].intersection(area)) if p.geom_type == 'LineString' and p.length > 12]
steps = [p for r in segs if r['class'] == 'steps' for p in parts(r['g'])]

# трассы: куски из карты сшиваем в длинные спуски
pieces = [(r['name'], r['g']) for r in use if r['class'] == 'downhill' and r['g'].geom_type == 'LineString']
fields = [r['g'] for r in use if r['class'] == 'downhill' and r['g'].geom_type != 'LineString']


def piece(name, x, z):
    """кусок трассы, который начинается у точки x, z"""
    return min((g for n, g in pieces if n == name), key=lambda g: min(math.hypot(g.coords[0][0] - x, g.coords[0][1] - z), math.hypot(g.coords[-1][0] - x, g.coords[-1][1] - z)))


def chain(*bits):
    out = []
    for name, x, z in bits:
        c = [p[:2] for p in piece(name, x, z).coords]
        if math.hypot(c[-1][0] - x, c[-1][1] - z) < math.hypot(c[0][0] - x, c[0][1] - z):
            c = c[::-1]
        out += c if not out else [p for p in c if math.hypot(p[0] - out[-1][0], p[1] - out[-1][1]) > 5]
    line = LineString(out)
    pts = np.array([line.interpolate(s).coords[0] for s in np.arange(0, line.length, 12)])
    for _ in range(6):  # скругляем углы карты
        pts[1:-1] = pts[1:-1] * 0.5 + (pts[:-2] + pts[2:]) * 0.25
    return LineString(pts)


RUNS = {
    'talgar': ('Талғар асуы', 46, chain(('Talgar', 2510, 2751))),
    'asiada': ('Азиада', 48, chain(('Asiada', 1577, 2149))),
    'field': ('Поле чудес', 44, chain(('Field of Miracles', 1368, 1990))),
    'pipe': ('Труба', 34, chain(('Pipe', 1209, 1815))),
    'professor': ('Профессор', 40, chain(('Professor', 612, 1414))),
    'school': ('Ақ аю', 26, chain(('Belyi Mishka', 255, 1096))),
}
extra = [g for n, g in pieces if n in ('Professor', 'Zmeika', 'Ak Barsik', 'Konus trail', 'Asiada')]

# канатки: от нижней станции к верхней
LIFTS = {'Медеу': ('gondola', 'gondola'), 'Combi-1': ('combi1', 'mixed_lift'), 'Combi-2': ('combi2', 'mixed_lift'), 'KKD-4': ('chair', 'chair_lift')}
lines = {}
for r in infra:
    for key, (code, kind) in LIFTS.items():
        if r['class'] == kind and key in (r['name'] or ''):
            lines[code] = LineString([p[:2] for p in r['g'].coords])

# ---------- высоты ----------
near = tiles(14, 11696, 11705, 6007, 6017)
H = sample(near, 14, 11696, 6007, X, Z) - ICE
rough = H.copy()
H = ndimage.gaussian_filter(H, 0.9)

piste = np.maximum(mask([g.buffer(w / 2) for _, w, g in RUNS.values()] + [g.buffer(13) for g in extra]), mask(fields) * 0.999)
wide = ramp(ndimage.gaussian_filter(np.clip(piste * 1.6, 0, 1), 1.2), 0.05, 0.75)
H += (ndimage.gaussian_filter(rough, 4.2) - H) * wide * 0.9


def level(shape_mask, height):
    global H
    H += (height - H) * shape_mask


def pad(x, z, r, y=None, soft=22):
    d = np.hypot(X - x, Z - z)
    height = float(H[d < r].mean()) if y is None else y
    level(1 - ramp(d, r, r + soft), height)
    return height


# дороги лежат ровно поперёк склона
for g, w in roads:
    s = np.arange(0, g.length + 5, 5)
    p = np.array([g.interpolate(v).coords[0][:2] for v in s])
    y = ndimage.map_coordinates(H, [(p[:, 1] + HALF) / STEP, (p[:, 0] + HALF) / STEP], order=1, mode='nearest')
    y = ndimage.gaussian_filter1d(y, 5, mode='nearest')
    x1, x2, z1, z2 = p[:, 0].min() - 20, p[:, 0].max() + 20, p[:, 1].min() - 20, p[:, 1].max() + 20
    i1, i2, j1, j2 = [int(np.clip((v + HALF) / STEP, 0, N - 1)) for v in (x1, x2, z1, z2)]
    gx, gz = X[j1:j2 + 1, i1:i2 + 1], Z[j1:j2 + 1, i1:i2 + 1]
    if not gx.size:
        continue
    d2 = (gx[..., None] - p[:, 0]) ** 2 + (gz[..., None] - p[:, 1]) ** 2
    at = d2.argmin(-1)
    d = np.sqrt(d2.min(-1))
    H[j1:j2 + 1, i1:i2 + 1] += (y[at] - gx * 0 - H[j1:j2 + 1, i1:i2 + 1]) * (1 - ramp(d, w / 2 + 2, w / 2 + 13)) * 0.9

# каток: ровная чаша под стадион и площадь перед ним
cx, cz, turn = RINK
along = (X - cx) * math.sin(turn) + (Z - cz) * math.cos(turn)
across = (X - cx) * math.cos(turn) - (Z - cz) * math.sin(turn)
oval = np.hypot(np.maximum(np.abs(along) - 56, 0), across)
level(1 - ramp(oval, 72, 100), 0.0)
front = np.hypot(np.maximum(np.abs(along + 165) - 40, 0), np.maximum(np.abs(across) - 22, 0))
level(1 - ramp(front, 10, 45), -0.6)

# станции канаток: ровные площадки; высоты запоминаем
stations = {}
for code, g in lines.items():
    for end, p in (('low', g.coords[0]), ('high', g.coords[-1])):
        stations[f'{code}_{end}'] = [p[0], p[1], 0]
base = pad(80, 1120, 62, soft=30)  # нижняя площадь Шымбулака
for key, s in stations.items():
    if key == 'combi2_low':
        continue
    s[2] = pad(s[0], s[1], 24 if key != 'gondola_low' else 40)
s = stations['combi2_low']
s[2] = pad(s[0], s[1], 24)
H = np.where(wide > 0.3, ndimage.gaussian_filter(H, 0.8), H)
hat = lambda x, z: float(ndimage.map_coordinates(H, [[(z + HALF) / STEP], [(x + HALF) / STEP]], order=1, mode='nearest')[0])

# ---------- что растёт и лежит ----------
wood = mask([r['g'] for r in land if r['class'] == 'wood' and r['g'].area])
scrub = mask([r['g'] for r in land if r['class'] == 'scrub' and r['g'].area])
rock = np.maximum(mask([r['g'] for r in land if r['class'] == 'bare_rock' and r['g'].area]), mask([r['g'] for r in land if r['class'] == 'scree' and r['g'].area]) * 0.55)
road = mask([g.buffer(w / 2 + 0.5) for g, w in roads])
parking = [r['g'] for r in infra if r['class'] == 'parking']
gy, gx = np.gradient(H, STEP)
slope = np.hypot(gx, gy)
rock = np.clip(np.maximum(rock * ramp(slope, 0.35, 0.8), ramp(slope, 0.95, 1.4) * 0.9), 0, 1)
town = mask([r['g'].buffer(5) for r in homes])
cut = mask([g.buffer(9) for g in lines.values()])
clear = np.maximum.reduce([np.clip(ndimage.gaussian_filter(piste, 0.7) * 2, 0, 1), np.clip(road * 3, 0, 1), np.clip(town * 3, 0, 1), cut, mask(parking) * 2, (oval < 98) * 1.0, (front < 40) * 1.0, mask([g.buffer(9) for g in steps]) * 1.0])
rng = np.random.default_rng(7)
dense = np.clip(wood * (0.75 + 0.6 * ndimage.gaussian_filter(rng.random((N, N)), 2.5) * 1.0) + scrub * 0.22, 0, 1) * (1 - np.clip(clear, 0, 1)) * (1 - ramp(H, 980, 1160)) * (1 - ramp(slope, 1.1, 1.5))
trees = np.clip(np.floor(dense * 2.4 + rng.random((N, N)) * 0.95), 0, 3).astype(np.uint8)
trees[dense < 0.05] = 0
cells = trees | ((piste > 0.35).astype(np.uint8) << 2) | ((road > 0.3).astype(np.uint8) << 3) | ((rock > 0.45).astype(np.uint8) << 4)

# высоты по пять сантиметров: вторые разности хорошо сжимаются
deci = np.round((H + 300) * 20).astype(np.int32)
assert deci.min() >= 0 and deci.max() < 65536
d = np.diff(np.diff(deci, axis=1, prepend=0), axis=0, prepend=0).astype(np.int16)
low, high = (d & 255).astype(np.uint8), ((d >> 8) & 255).astype(np.uint8)
(OUT / 'height.bin').write_bytes(low.tobytes() + high.tobytes() + cells.astype(np.uint8).tobytes())

# ---------- план ----------
r1 = lambda v: round(float(v), 1)
houses = []
for r in homes:
    if r['g'].area < 14 or not area.contains(r['g']):
        continue
    box = r['g'].minimum_rotated_rectangle
    c = np.array(box.exterior.coords)
    a, b = c[1] - c[0], c[2] - c[1]
    if np.hypot(*a) < np.hypot(*b):
        a, b = b, a
    w, dep, mid = np.hypot(*a), np.hypot(*b), box.centroid
    x, z = mid.x, mid.y
    o = math.hypot(max(abs((x - cx) * math.sin(turn) + (z - cz) * math.cos(turn)) - 56, 0), (x - cx) * math.cos(turn) - (z - cz) * math.sin(turn))
    if o < 82 or any(math.hypot(x - s[0], z - s[1]) < 30 for s in stations.values()):
        continue  # на месте катка и станций стоят свои модели
    ys = [hat(*p) for p in c[:4]]
    houses.append([r1(x), r1(z), r1(min(ys)), r1(w), r1(dep), round(math.atan2(a[0], a[1]), 3), r1(max(ys) - min(ys))])
houses.sort(key=lambda h: -h[3] * h[4])


def carried(code, g):
    """опоры стоят там же, где на карте; канат идёт над землёй по их вершинам"""
    tall = 13 if code != 'gondola' else 17
    pts = [p for p in g.coords]
    out = []
    for i, (x, z) in enumerate(pts):
        end = i in (0, len(pts) - 1)
        out.append([r1(x), r1(z), r1(hat(x, z)), 6.5 if end else tall])
    # канат не должен цеплять склон между опорами
    for _ in range(40):
        worst = 0
        for a, b in zip(out, out[1:]):
            long = math.hypot(b[0] - a[0], b[1] - a[1])
            for t in np.linspace(0.05, 0.95, 19):
                sag = long * 0.018 * 4 * t * (1 - t)
                y = (a[2] + a[3]) * (1 - t) + (b[2] + b[3]) * t - sag
                gap = 7.5 - (y - hat(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t))
                if gap > 0.2 and min(t, 1 - t) * long > 25:
                    worst = max(worst, gap)
                    for p, k in ((a, 1 - t), (b, t)):
                        if p is not out[0] and p is not out[-1]:
                            p[3] = r1(p[3] + min(gap, 4) * k)
        if worst < 0.3:
            break
    return out


stairs = max((g for g in steps), key=lambda g: g.length)
stairs = LineString(max(([p for g in steps if abs(g.centroid.x + 1450) < 60 for p in g.coords],), key=len)) if len(steps) else stairs
way = sorted({(r1(x), r1(z)) for x, z, *_ in stairs.coords}, key=lambda p: -abs(p[1]))
plan = {
    'half': HALF, 'step': STEP, 'n': N, 'rink': [cx, cz, turn], 'base': r1(base),
    'stations': {k: [r1(v) for v in s] for k, s in stations.items()},
    'lifts': {c: carried(c, g) for c, g in lines.items()},
    'runs': [{'id': k, 'title': t, 'w': w, 'pts': [r1(v) for p in g.coords for v in p[:2]]} for k, (t, w, g) in RUNS.items()],
    'stairs': way, 'houses': houses,
    'roads': [[w, *[r1(v) for p in g.simplify(1.5).coords for v in p[:2]]] for g, w in roads if w >= 5],
    'park': [[r1(v) for p in g.simplify(1).exterior.coords[:-1] for v in p[:2]] for q in parking for g in parts(q) if g.geom_type == 'Polygon' and area.contains(g) and g.area > 300],
}
(OUT / 'plan.json').write_text(json.dumps(plan, ensure_ascii=False, separators=(',', ':')))
print('домов', len(houses), 'деревьев', int(trees.sum()), 'лестница', way[:2], way[-2:], len(way))
for c, l in plan['lifts'].items():
    print(c, len(l), 'опоры до', max(p[3] for p in l), 'перепад', r1(l[-1][2] - l[0][2]))
for r in plan['runs']:
    p = r['pts']
    g = LineString(list(zip(p[::2], p[1::2])))
    a, b = hat(p[0], p[1]), hat(p[-2], p[-1])
    print(r['title'], round(g.length), 'м, перепад', r1(a - b), 'уклон', round((a - b) / g.length * 100), '%')

np.savez_compressed(BAKE / 'world.npz', H=H, wood=np.clip(dense, 0, 1), scrub=scrub, rock=rock, slope=slope)
for name, shapes in (('piste', [g.buffer(w / 2) for _, w, g in RUNS.values()] + [g.buffer(13) for g in extra] + [f.buffer(-4) for f in fields]),
                     ('road', [g.buffer(w / 2) for g, w in roads]), ('park', parking), ('steps', [g.buffer(1.6) for g in steps])):
    Image.fromarray((mask(shapes, PIX, soft=3) * 255).astype(np.uint8)).save(BAKE / f'{name}.png')
wide12 = tiles(12, 2920, 2930, 1498, 1508)
far = np.arange(-27000, 27001, 150)
fx, fz = np.meshgrid(far, far)
np.save(BAKE / 'far.npy', ndimage.gaussian_filter(sample(wide12, 12, 2920, 1498, fx, fz) - ICE, 0.6).astype(np.float32))
