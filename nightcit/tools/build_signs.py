"""Обычные здания: где стоят больницы, ЦОН, полиция, пожарные части, банки, аптеки, кафе. Дописывает services в public/<город>/map.json.
Учреждения — по названиям зданий и участкам OpenStreetMap, двери на первых этажах — по рубрикам и точкам Overture places (CDLA-Permissive 2.0, Apache 2.0).
Названия и марки заведений не берём, только рубрику; исключение — отделения Каспи и Freedom (tools/banks.json). Модели — tools/build_services.py. Нужны numpy, pyarrow, shapely.
Запуск: python tools/build_signs.py <папка с building.parquet, land_use.parquet> <place.parquet> [город]"""
import collections
import json
import math
import re
import sys
from pathlib import Path

import numpy as np
import pyarrow.parquet as pq
from shapely import wkb
from shapely.geometry import LineString, Point, Polygon
from shapely.strtree import STRtree

SRC, PLACES, TOWN = Path(sys.argv[1]), Path(sys.argv[2]), sys.argv[3] if len(sys.argv) > 3 else 'almaty'
OUT = Path(__file__).resolve().parent.parent / 'public' / TOWN / 'map.json'
data = json.loads(OUT.read_text())
LAT0, LON0 = (data['lat'], data['lon'])
KX, KZ = 111320 * math.cos(math.radians(LAT0)), 111132
HALF = (12, 10, 8, 5, 4, 3)

NAMED = (  # первое совпадение решает
    (None, r'котельн|подстанц|\bТП\b|посольств|консульств|элеватор'),
    ('dentist', r'стомат'), ('clinic', r'поликлин|емхана|амбулатор|медицинский центр|медцентр|диспансер'), ('hospital', r'больниц|аурухана|госпитал|роддом|перинатал'),
    ('con', r'\bЦОН\b|ХҚКО|ХКО\b|центр обслуживания населения'), ('fire', r'пожарн|өрт сөнд|\bПЧ\b|\bПЧ-'), ('draft', r'военкомат|по делам обороны'),
    ('prosecutor', r'прокурат'), ('court', r'\bсуд\b|\bсоты?\b'), ('police', r'полици|\bР?О?Г?УВД\b|\bРОВД\b|\bДВД\b'), ('akimat', r'акимат|аппарат акима|әкімдігі|әкімінің аппараты'),
    ('kinder', r'детск\w* сад|балабақша|бөбекжай|ясли'), ('dorm', r'общежит|жатақхана'), ('library', r'библиотек|кітапхана'), ('post', r'\bпочт|пошта|post office'),
    ('pool', r'бассейн'), ('sport', r'спорт(ивн\w*|)[ -]*(комплекс|зал|клуб)|спорткомплекс|спорт кешені|\bфок\b'), ('banya', r'\bбаня\b|сауна|монша'),
    ('market', r'супермаркет|гипермаркет'), ('bazar', r'рынок|\bбазар'), ('wash', r'мойка|автожуу'), ('autoservice', r'\bСТО\b|автосервис|шиномонтаж|автотехцентр'), ('dealer', r'автосалон|автоцентр'),
    ('depot', r'автопарк|автобусн\w* парк|таксопарк|троллейбусн\w* (парк|депо)'), ('store', r'\bсклад|логистическ|қойма'), ('factory', r'\bзавод|фабрика|комбинат|зауыт'),
    ('institute', r'\b(научно|НИИ|институт)'), ('hotel', r'гостиниц|қонақ ?үй|\bhotel\b|\bотель\b'))
BY_CLASS = {'kindergarten': 'kinder', 'hospital': 'hospital', 'clinic': 'clinic', 'dormitory': 'dorm', 'hotel': 'hotel', 'post_office': 'post', 'library': 'library', 'supermarket': 'market', 'warehouse': 'store', 'sports_centre': 'sport', 'sports_hall': 'sport'}
APART = collections.defaultdict(lambda: 90, hospital=260, factory=300, store=350, institute=160, dorm=110, hotel=60, kinder=120)
SHOPS = {
    'pharmacy_and_drug_store': 'pharmacy', 'pharmacy': 'pharmacy', 'dental_clinic': 'dentist', 'diagnostics_imaging_or_lab_service': 'lab', 'bank_or_credit_union': 'bank', 'bank': 'bank',
    'cafe': 'cafe', 'coffee_shop': 'coffee', 'restaurant': 'restaurant', 'fast_food_restaurant': 'fastfood', 'casual_eatery': 'fastfood', 'bar': 'lounge', 'lounge': 'lounge', 'music_venue': 'karaoke',
    'personal_or_beauty_service': 'beauty', 'gym': 'gym', 'fitness_studio': 'gym', 'food_and_beverage_store': 'grocery', 'convenience_store': 'grocery', 'fashion_and_apparel_store': 'clothes',
    'flowers_and_gifts_store': 'flowers', 'electronics_store': 'electronics', 'hardware_home_and_garden_store': 'hardware', 'books_music_and_video_store': 'books', 'vehicle_parts_store': 'parts', 'specialty_school': 'courses',
    'educational_service': 'courses', 'legal_service': 'notary', 'attorney_or_law_firm': 'notary', 'laundry_service': 'laundry', 'animal_or_pet_service': 'vet', 'gaming_venue': 'games'}
FINER = (('bowling|billiard|pool_hall|arcade', 'games'), ('karaoke', 'karaoke'), ('furniture', 'furniture'), ('veterinar', 'vet'), ('flower|florist', 'flowers'))
# сначала редкие и полезные, потом магазины: места у стен хватает не всем
ORDER = ('pharmacy', 'dentist', 'lab', 'bank', 'vet', 'games', 'karaoke', 'gym', 'laundry', 'notary', 'books', 'flowers', 'courses', 'parts', 'furniture', 'electronics', 'coffee', 'fastfood', 'cafe', 'restaurant', 'grocery', 'lounge', 'beauty', 'hardware', 'clothes')
MOST = {'clothes': 110, 'hardware': 90, 'beauty': 170, 'restaurant': 170, 'lounge': 60, 'cafe': 150, 'karaoke': 40}


def flat(raw):
    import shapely
    return shapely.transform(wkb.loads(raw), lambda p: np.column_stack(((p[:, 0] - LON0) * KX, (LAT0 - p[:, 1]) * KZ)))


def unpack(packed):
    return np.cumsum(np.array(packed).reshape(-1, 2), axis=0) / 2


houses, tall = [], []
for h, packed, kind, *_ in data['buildings']:
    p = unpack(packed)
    if len(p) > 2:
        shape = Polygon(p)
        houses.append(shape if shape.is_valid else shape.buffer(0))
        tall.append((h, kind))
tree = STRtree(houses)
roads = [(LineString(unpack(p)), HALF[min(level, 5)]) for level, _, _, p in data['roads'] if len(p) > 3]
road_tree = STRtree([r for r, _ in roads])
flats = [Polygon(unpack(p)).buffer(0) for name in ('play', 'pitch', 'water') for p in data[name] if len(p) > 5]
flat_tree = STRtree(flats)
# у известных зданий, школ и заведений свои крыльца и таблички
keep = [Point(m[1], m[2]) for m in data['marks']] + [Point(p[0], p[1]) for p in data.get('plates', [])]
keep_tree = STRtree(keep)
out, spots = [], collections.defaultdict(list)


def gap(p):
    """сколько метров от точки до края ближайшей дороги"""
    near = road_tree.query(p, predicate='dwithin', distance=60)
    return min((roads[i][0].distance(p) - roads[i][1] for i in near), default=99)


def walls(i):
    ring = list(houses[i].exterior.coords) if houses[i].geom_type == 'Polygon' else []
    if houses[i].geom_type == 'Polygon' and houses[i].exterior.is_ccw:
        ring.reverse()
    for (ax, az), (bx, bz) in zip(ring, ring[1:]):
        long = math.dist((ax, az), (bx, bz))
        if long < 4.6:
            continue
        nx, nz = (bz - az) / long, -(bx - ax) / long
        if houses[i].contains(Point((ax + bx) / 2 + nx * 0.4, (az + bz) / 2 + nz * 0.4)):
            nx, nz = -nx, -nz
        yield ax, az, (bx - ax) / long, (bz - az) / long, nx, nz, long


def free(x, z, nx, nz, half, deep, i):
    """перед входом не дорога, не площадка и не другой дом; рядом нет второй двери"""
    spot = Polygon([(x + nx * d - nz * s, z + nz * d + nx * s) for d, s in ((0.4, -half), (0.4, half), (deep, half), (deep, -half))])
    if any(k != i for k in tree.query(spot, predicate='intersects')) or len(flat_tree.query(spot, predicate='intersects')):
        return False
    if any(roads[k][0].distance(spot) < roads[k][1] + 0.6 for k in road_tree.query(spot, predicate='dwithin', distance=14)):
        return False
    key = (math.floor(x / 40), math.floor(z / 40))
    return not any(math.dist((x, z), (a, b)) < half + other + 0.8 for dx in (-1, 0, 1) for dz in (-1, 0, 1) for a, b, other in spots[key[0] + dx, key[1] + dz])


def put(kind, x, z, nx, nz, half):
    out.append([round(x, 1), round(z, 1), round(math.atan2(nx, nz), 2), kind])
    spots[math.floor(x / 40), math.floor(z / 40)].append((x, z, half))


def house_at(shape):
    c = shape.representative_point()
    return next((i for i in tree.query(c, predicate='dwithin', distance=1) if tall[i][0]), None)


# ---------- учреждения ----------
wanted = []
for r in pq.read_table(SRC / 'building.parquet', columns=['geometry', 'names', 'class']).to_pylist():
    names = r['names'] or {}
    title = ' / '.join(filter(None, [names.get('primary'), *(v for _, v in names.get('common') or [])]))
    kind = next((k for k, p in NAMED if re.search(p, title, re.I)), None) if title else None
    named = bool(kind)
    if not kind and not (title and re.search(NAMED[0][1], title, re.I)):
        kind = BY_CLASS.get(r['class'])
    if kind:
        wanted.append((not named, kind, flat(r['geometry'])))
for r in pq.read_table(SRC / 'land_use.parquet', columns=['geometry', 'class']).to_pylist():
    if r['class'] in ('kindergarten', 'hospital', 'clinic'):
        zone = flat(r['geometry'])
        inside = [i for i in tree.query(zone, predicate='contains') if tall[i][0] and houses[i].area > 250]
        if zone.geom_type != 'Point' and inside:
            wanted.append((2, BY_CLASS[r['class']], houses[max(inside, key=lambda i: houses[i].area)]))
placed = collections.defaultdict(list)
for _, kind, shape in sorted(wanted, key=lambda w: (w[0], -w[2].area)):
    i, c = house_at(shape), shape.centroid
    if i is None or houses[i].area < 90 or any(math.dist((c.x, c.y), p) < APART[kind] for p in placed[kind]) or any(keep[k].distance(houses[i]) < 6 for k in keep_tree.query(houses[i], predicate='dwithin', distance=6)):
        continue
    best = None
    small = kind == 'dentist'
    half, deep = (2.4, 2) if small else (6.4 if kind in ('fire', 'autoservice', 'depot') else 4.9, 4.2)
    for ax, az, ux, uz, nx, nz, long in walls(i):
        if long < half * 2 + 0.6:
            continue
        for on in (long / 2, long * 0.3, long * 0.7):
            if min(on, long - on) < half + 0.2:
                continue
            x, z = ax + ux * on, az + uz * on
            if free(x, z, nx, nz, half, deep, i):
                score = min(long, 46) - abs(on - long / 2) * 0.3 - gap(Point(x + nx * 12, z + nz * 12)) * 0.4
                if best is None or score > best[0]:
                    best = (score, x, z, nx, nz)
    if best:
        put('shop_dentist' if small else f'svc_{kind}', *best[1:], half)
        placed[kind].append((c.x, c.y))

# ---------- двери на первых этажах ----------
shops = collections.defaultdict(list)
for r in pq.read_table(PLACES).to_pylist():
    if r['confidence'] < 0.55 or r['operating_status'] not in (None, 'open'):
        continue
    fine = ' '.join(filter(None, [(r['taxonomy'] or {}).get('primary'), r['basic_category']]))
    kind = next((k for p, k in FINER if re.search(p, fine)), None) or SHOPS.get(r['basic_category'])
    if kind:
        shops[kind].append((-r['confidence'], flat(r['geometry'])))
for kind in ORDER:
    n = 0
    for _, p in sorted(shops[kind], key=lambda s: (s[0], s[1].x, s[1].y)):
        if n >= MOST.get(kind, 140):
            break
        best = None
        for i in tree.query(p, predicate='dwithin', distance=28):
            h, sort = tall[i]
            if h < 4 or sort == 5 or houses[i].area < 120 or any(keep[k].distance(houses[i]) < 6 for k in keep_tree.query(houses[i], predicate='dwithin', distance=6)):
                continue
            for ax, az, ux, uz, nx, nz, long in walls(i):
                on = min(max((p.x - ax) * ux + (p.y - az) * uz, 2.5), long - 2.5)
                if long < 5.2:
                    continue
                for shift in (0, 5.6, -5.6, 11.2, -11.2):
                    if not 2.4 <= on + shift <= long - 2.4:
                        continue
                    x, z = ax + ux * (on + shift), az + uz * (on + shift)
                    street = gap(Point(x + nx * 1.5, z + nz * 1.5))
                    if street > 34:
                        continue
                    score = -math.dist((x, z), (p.x, p.y)) - street * 0.8
                    if (best is None or score > best[0]) and free(x, z, nx, nz, 2.4, 2, i):
                        best = (score, x, z, nx, nz)
                        break
        if best:
            put(f'shop_{kind}', *best[1:], 2.4)
            n += 1

# отделения двух банков, куда можно зайти: какие двери банков ими станут — tools/banks.json (настоящие точки на карте)
BRANCHES = json.loads((Path(__file__).parent / 'banks.json').read_text()).get(TOWN, [])
for kind, lon, lat in BRANCHES:
    p, doors = ((lon - LON0) * KX, (LAT0 - lat) * KZ), [s for s in out if s[3] == 'shop_bank']
    best = min(doors, key=lambda s: math.dist(s[:2], p), default=None)
    if best and math.dist(best[:2], p) < 700:
        best[3] = f'shop_{kind}'
# в городах поменьше открытых точек мало: двери, куда можно зайти, должны быть в каждом — отдаём им лишние рестораны и одежду
for i, kind in enumerate(('kaspi', 'freedom', 'gym', 'lounge', 'restaurant', 'pharmacy', 'bank', 'electronics', 'cafe')):
    if TOWN not in ('almaty', 'astana', 'shymkent', 'dubai') and not any(s[3] == f'shop_{kind}' for s in out):
        known = next((((lon - LON0) * KX, (LAT0 - lat) * KZ) for k, lon, lat in BRANCHES if k == kind), (300.0 * i, 0.0))
        spare = [s for s in out if s[3] in ('shop_restaurant', 'shop_clothes', 'shop_cafe', 'shop_grocery')]
        min(spare, key=lambda s: math.dist(s[:2], known))[3] = f'shop_{kind}'

data['services'] = sorted(out, key=lambda s: (s[3], s[0], s[1]))
OUT.write_text(json.dumps(data, ensure_ascii=False, separators=(',', ':')))
count = collections.Counter(s[3] for s in out)
print(TOWN, 'учреждений', sum(v for k, v in count.items() if k[1] == 'v'), 'дверей', sum(v for k, v in count.items() if k[1] == 'h'), dict(count.most_common()))
