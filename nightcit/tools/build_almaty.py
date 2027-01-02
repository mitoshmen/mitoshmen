"""Карта города из открытых данных Overture Maps (на основе OpenStreetMap, лицензия ODbL).
Запуск: python tools/build_almaty.py <папка с segment, building, land, land_use, water, infrastructure .parquet> [город из towns.py] (нужны pyarrow, shapely, numpy).
Координаты в полуметрах от центра: x — на восток, z — на юг; у каждой линии первая точка полная, дальше разности."""
import collections
import json
import math
import re
import sys
from pathlib import Path

import numpy as np
import pyarrow.parquet as pq
import shapely
import shapely.geometry
import shapely.affinity
import shapely.ops
from shapely import wkb
from shapely.geometry import LineString, Point
from shapely.strtree import STRtree

SRC = Path(sys.argv[1])
TOWN = sys.argv[2] if len(sys.argv) > 2 else 'almaty'
OTHER = __import__('towns').TOWNS.get(TOWN)  # None — Алматы, её списки ниже
OUT = Path(__file__).resolve().parent.parent / 'public' / TOWN / 'map.json'
OUT.parent.mkdir(exist_ok=True)
LAT0, LON0 = OTHER['center'] if OTHER else (43.238, 76.895)
KX, KZ = 111320 * math.cos(math.radians(LAT0)), 111132
CLASSES = {'motorway': 0, 'trunk': 0, 'primary': 0, 'secondary': 1, 'tertiary': 2, 'residential': 3, 'unclassified': 3, 'living_street': 3, 'service': 4}
WIDTH, ONEWAY = [21, 15.5, 11, 7, 5], [11.5, 10.5, 7.5, 5.5, 4]  # как в public/js/drive/city.js; 4 — въезды и проезды во дворах

# гора Көк-Төбе: вершина, высота и подошва (от вершины). Внутри гора, поэтому серпантин и домики на ней в карту не берём: наверх возит канатка
TOP, HIGH = (6536.7, 522), 130
FOOT = [(-380, 60), (-370, -60), (-330, -230), (-200, -420), (-60, -560), (60, -520), (180, -350), (260, -150), (270, 100), (200, 280), (80, 380), (-60, 400), (-240, 330), (-360, 200)]
HILL = shapely.geometry.Polygon() if OTHER else shapely.geometry.Polygon([(TOP[0] + x, TOP[1] + z) for x, z in FOOT])


def flat(geometry):
    return shapely.transform(geometry, lambda p: np.column_stack(((p[:, 0] - LON0) * KX, (LAT0 - p[:, 1]) * KZ)))


def pack(coords):
    out, px, pz = [], 0, 0
    for x, z in coords:
        x, z = round(x * 2), round(z * 2)
        out += [x - px, z - pz]
        px, pz = x, z
    return out


def oneway(row):
    for rule in row['access_restrictions'] or []:
        when = rule.get('when') or {}
        if rule['access_type'] == 'denied' and when.get('heading') and not when.get('mode') and not when.get('using') and not rule.get('between'):
            return 1 if when['heading'] == 'backward' else -1
    return 0


def spans(rules, key='value'):
    """[(от, до, значение)] по длине участка"""
    return [(*(r['between'] or (0, 1)), r[key]) for r in rules or []]


rows, meets = [], collections.Counter()
for row in pq.read_table(SRC / 'segment.parquet').to_pylist():
    if row['subtype'] != 'road' or row['class'] not in CLASSES:
        continue
    flags = {f for r in row['road_flags'] or [] for f in r['values']}
    high = spans(row['level_rules'])
    if 'is_under_construction' in flags or row['class'] == 'service' and ('is_tunnel' in flags or any(h[2] < 0 for h in high)):
        continue  # подземные паркинги и стройка
    roofed = [span for r in row['road_flags'] or [] if {'is_tunnel', 'is_covered'} & set(r['values']) for span in [r['between'] or (0, 1)]]  # где над дорогой потолок
    rows.append((row, high, roofed))
    meets.update(c['connector_id'] for c in row['connectors'])

# в исходных данных часть улиц подписана по-английски: приводим к тем же казахским названиям
LOCAL = {'Al-Farabi Avenue': 'Әл-Фараби даңғылы', 'әл-Фараби даңғылы': 'Әл-Фараби даңғылы', 'Abay Avenue': 'Абай даңғылы', 'Sain Street': 'Саин көшесі', 'Saina Street': 'Саин көшесі',
         'Rozybakiev Street': 'Розыбакиев көшесі', 'Birzhan Street': 'Біржан көшесі', 'Mustafin Street': 'Мұстафин көшесі', 'Nurgis Tlendiev Street': 'Тілендиев көшесі',
         'Aytiyev Street': 'Айтиев көшесі', 'Ashimbaev Street': 'Әшімбаев көшесі', 'Utepov Street': 'Өтепов көшесі', 'Luganskiy Street': 'Луганский көшесі',
         'Eastern Bypass Highway': 'Шығыс айналма жолы'}
road_lines = []
names, index, roads, major, major_half, small = [], {}, [], [], [], []
pieces, wishes, raised = collections.defaultdict(list), [], []  # pieces: участок → [(узел в начале, узел в конце, номер дороги)]
for row, high, roofed in rows:
    title = row['names'] or {}
    kk = title.get('primary') or ''
    kk = LOCAL.get(kk, kk)
    ru = dict(title.get('common') or []).get('ru', '')
    if OTHER and OTHER.get('ENGLISH'):
        kk, ru = dict(title.get('common') or []).get('en') or ('' if re.search('[\u0600-\u06ff]', kk) else kk), ''
        kk = re.sub(r' \((north|south|[Uu]pper [Ll]evel|[Ll]ower [Ll]evel)\)$', '', kk)
    if kk not in index:
        index[kk] = len(names)
        names.append([kk, '' if ru == kk else ru])
    line = flat(wkb.loads(row['geometry']))
    level, way = CLASSES[row['class']], oneway(row)
    flags = (1 if way else 0) | (2 if row['subclass'] == 'link' else 0) | (4 if row['subclass'] == 'parking_aisle' else 0)
    # режем там, где к дороге примыкает другая (настоящий узел, а не просто пересечение на карте), и там, где начинается мост или тоннель
    cuts = {round(c['at'], 9): c['connector_id'] for c in row['connectors'] if meets[c['connector_id']] > 1 or c['at'] in (0, 1)}
    for a, b, *_ in high + roofed:
        for v in (a, b):
            if min(abs(v - c) for c in cuts) * line.length > 3:
                cuts[v] = None
    order = sorted({0.0: None, 1.0: None, **cuts}.items())
    for (a, start), (b, end) in zip(order, order[1:]):
        shape = shapely.ops.substring(line, a, b, normalized=True).simplify(0.6)
        coords = [tuple(p[:2]) for p in shape.coords]
        if [round(v * 2) for v in coords[0]] == [round(v * 2) for v in coords[-1]] and shape.length < 3:
            continue
        lift = next((v for x, y, v in high if x - 1e-6 <= (a + b) / 2 <= y + 1e-6), 0)
        if level > 2 and HILL.intersects(shape):
            continue
        if way < 0:
            coords.reverse()
        if lift:
            raised.append([len(roads), lift] + ([1] if lift < 0 and any(x - 1e-6 <= (a + b) / 2 <= y + 1e-6 for x, y in roofed) else []))
        pieces[row['id']].append((start, end, len(roads)))
        roads.append([level, index[kk], flags, pack(coords)])
        road_lines.append(shape)
        if level < 3:
            major.append(shape)
            major_half.append((ONEWAY if way else WIDTH)[level] / 2)
        else:
            small.append(shape.buffer((ONEWAY if way else WIDTH)[level] / 2))
    wishes += [(row['id'], t) for t in row['prohibited_transitions'] or []]

# запреты поворотов: с какой дороги на какую нельзя
bans = set()
for source, t in wishes:
    step, going = t['sequence'][0], (t['when'] or {}).get('heading')
    if len(t['sequence']) > 1 or (t['when'] or {}).get('mode') or (t['when'] or {}).get('vehicle') or (t['when'] or {}).get('during'):
        continue
    here = [i for a, b, i in pieces[source] if step['connector_id'] == (b if going != 'backward' else a)]
    there = [i for a, b, i in pieces[step['segment_id']] if step['connector_id'] == (a if t['final_heading'] == 'forward' else b)]
    bans |= {(i, k) for i in here for k in there}

tree = STRtree(major)
table = pq.read_table(SRC / 'building.parquet', columns=['geometry', 'height', 'num_floors', 'class', 'subtype', 'names'])
houses = list(flat(shapely.from_wkb(table['geometry'].to_pylist())))
info = table.drop(['geometry']).to_pylist()
if OTHER and OTHER.get('PARTS'):  # башни в данных разложены на части со своей высотой: берём их вместо общего контура
    half = pq.read_table(SRC / 'building_part.parquet', columns=['geometry', 'height', 'min_height', 'num_floors', 'building_id'])
    ids = pq.read_table(SRC / 'building.parquet', columns=['id', 'names'])
    title_of = dict(zip(ids['id'].to_pylist(), ids['names'].to_pylist()))
    parts = [(g, r) for g, r in zip(flat(shapely.from_wkb(half['geometry'].to_pylist())), half.drop(['geometry']).to_pylist()) if (r['height'] or r['num_floors']) and (r['min_height'] or 0) < 12]
    split = {r['building_id'] for g, r in parts}
    known = {k: Point((lon - LON0) * KX, (LAT0 - lat) * KZ) for k, (lat, lon) in OTHER['LANDMARKS'].items()}
    mine = {i: k for i, g in zip(ids['id'].to_pylist(), houses) if i in split for k, p in known.items() if g.distance(p) < 1}  # эти здания делаем в Blender: общий контур остаётся, части — для модели
    towers = {}
    for g, r in parts:
        if r['building_id'] in mine:
            k = mine[r['building_id']]
            towers.setdefault(k, []).append((r['height'] or r['num_floors'] * 3.6, shapely.affinity.translate(g, -known[k].x, -known[k].y).buffer(0.25, join_style='mitre')))
    stacks = {}  # здание → [[низ, верх, контур]]: стены, спрятанные внутри соседних частей, не нужны
    for k, list_ in towers.items():
        levels = [0, *sorted({round(h) for h, _ in list_})]
        for low, top in zip(levels, levels[1:]):
            whole = shapely.union_all([g for h, g in list_ if round(h) >= top]).buffer(-0.25, join_style='mitre').simplify(0.35)
            for g in getattr(whole, 'geoms', [whole]):
                if g.geom_type == 'Polygon' and g.area > 0.4:
                    stacks.setdefault(k, []).append([low, top, [[round(x, 1), round(z, 1)] for x, z in list(g.exterior.coords)[:-1]]])
    Path(__file__).with_name(f'stacks_{TOWN}.json').write_text(json.dumps(stacks, separators=(',', ':')))
    parts = [(g, r) for g, r in parts if r['building_id'] not in mine]
    split -= set(mine)
    gone = {n for n, k in enumerate(ids['id'].to_pylist()) if k in split}
    keep = [n for n in range(len(houses)) if n not in gone]
    houses = [houses[n] for n in keep] + [g for g, _ in parts]
    info = [info[n] for n in keep] + [{'height': r['height'], 'num_floors': r['num_floors'], 'class': None, 'subtype': None, 'names': title_of.get(r['building_id'])} for _, r in parts]
    print('части башен', len(parts), 'вместо', len(gone))
if OTHER:  # здание из отдельных частей — несколько домов
    houses, info = map(list, zip(*((part, row) for shape, row in zip(houses, info) for part in getattr(shape, 'geoms', [shape]))))
# что за дом: 1 многоквартирный, 2 частный, 3 торговый или конторский, 4 школа, больница, вуз, 5 склад или гараж, 0 неизвестно
KINDS = {'apartments': 1, 'residential': 1, 'dormitory': 1, 'house': 2, 'detached': 2, 'allotment_house': 2, 'retail': 3, 'commercial': 3, 'office': 3, 'hotel': 3, 'supermarket': 3,
         'school': 4, 'kindergarten': 4, 'university': 4, 'hospital': 4, 'college': 4, 'public': 4, 'government': 4, 'clinic': 4,
         'industrial': 5, 'warehouse': 5, 'garages': 5, 'garage': 5, 'shed': 5, 'hangar': 5, 'carport': 5, 'service': 5}
KIND_OF = {'residential': 2, 'commercial': 3, 'education': 4, 'medical': 4, 'civic': 4, 'industrial': 5, 'outbuilding': 5}


def slab(shape):
    """Толщина и длина дома."""
    box = list(shape.minimum_rotated_rectangle.exterior.coords)
    a, b = math.dist(box[0], box[1]), math.dist(box[1], box[2])
    return min(a, b), max(a, b)


# дома на территории вузов, школ и больниц — учебные и больничные корпуса, а не жильё (кроме высоких общежитий)
campus = [flat(wkb.loads(r['geometry'])) for r in pq.read_table(SRC / 'land_use.parquet').to_pylist() if r['subtype'] in ('education', 'medical') and 'Polygon' in wkb.loads(r['geometry']).geom_type]
campus_tree = STRtree(campus)


def kind_of(shape, row):
    kind = KINDS.get(row['class']) or KIND_OF.get(row['subtype'], 0)
    if not kind and shape.area > 330 and (row['num_floors'] or 0) < 8 and len(campus_tree.query(shape.representative_point(), predicate='within')):
        return 4
    if kind in (0, 2) and shape.area > 420:
        thin, long = slab(shape)
        if 9 < thin < 19 and long > 28 and shape.area / (thin * long) > 0.72 or (row['num_floors'] or 0) > 4:
            return 1  # длинная узкая коробка — это жилой дом
        return 0 if kind == 2 else kind
    return kind or (2 if shape.area < 330 else 0)


# этажность известна не у всех: у остальных она как у соседних домов той же величины
sure = [(g, r['num_floors'] or r['height'] / 3.1) for g, r in zip(houses, info) if (r['num_floors'] or r['height']) and g.area > 330]
sure_tree = STRtree([g for g, _ in sure])


def floors_near(shape, kind):
    near = sorted((abs(math.log(sure[i][0].area / shape.area)) + sure[i][0].distance(shape) / 400, sure[i][1]) for i in sure_tree.query(shape, predicate='dwithin', distance=420) if 0.4 < sure[i][0].area / shape.area < 2.5)
    x, z = shape.centroid.coords[0]
    if OTHER and OTHER.get('LOW') and shape.area < 1100:  # кварталы вилл
        return 2
    if near:
        return sorted(f for _, f in near[:3])[len(near[:3]) // 2]
    turn = abs(math.floor(x / 300) * 7 + math.floor(z / 300) * 13)
    return (5, 5, 9, 5, 4)[turn % 5] if kind == 1 else (2, 3, 3, 4)[turn % 4]


# здания, которые сделаны в Blender отдельно (tools/build_landmarks.py): точка внутри контура
LANDMARKS = {
    'hotel': (43.24473, 76.95774), 'palace': (43.24323, 76.95940), 'cathedral': (43.25878, 76.95316), 'mosque': (43.26831, 76.95310),
    'opera': (43.24866, 76.94579), 'esentai': (43.21925, 76.92936), 'towers': (43.23721, 76.91533), 'kbtu': (43.25568, 76.94314),
    'academy': (43.24583, 76.95315), 'akimat': (43.23632, 76.94572), 'station': (43.27377, 76.93918), 'arasan': (43.25902, 76.94879),
    'auezov': (43.24167, 76.91789), 'museum': (43.23588, 76.95074),
    'nurly_a': (43.22970, 76.94541), 'nurly_b': (43.22980, 76.94682),
    'tsum': (43.26229, 76.94140), 'bazaar': (43.26371, 76.95486), 'almaty_hotel': (43.25038, 76.94451), 'arman': (43.24205, 76.95767),
    'natlib': (43.24143, 76.94313), 'lermontov': (43.24318, 76.94408), 'kasteev': (43.23567, 76.91946), 'residence': (43.23333, 76.94563),
    'pupils': (43.23771, 76.95916), 'philharmonic': (43.25641, 76.95786), 'rvmk': (43.256887, 76.959194), 'rixos': (43.24948, 76.93464), 'tvstudio': (43.23456, 76.94218),
    'sholak': (43.23996, 76.92651), 'stadium': (43.2384, 76.925), 'pool': (43.23991, 76.92218), 'nbank': (43.23528, 76.91789),
    'dostyk_plaza': (43.23344, 76.95674), 'esentai_mall': (43.21856, 76.92791), 'mega': (43.20173, 76.89212), 'kaznu': (43.22208, 76.92392),
    'students': (43.22527, 76.92387), 'arena': (43.26377, 76.81755), 'nikolsky': (43.24840, 76.92809), 'wedding': (43.24125, 76.92004),
    'otyrar': (43.26092, 76.95068), 'dostyk_hotel': (43.24434, 76.95116), 'officers': (43.25915, 76.95720), 'sayran': (43.24481, 76.85832),
    'sats': (43.22163, 76.86784), 'arts': (43.22718, 76.94911), 'theatre': (43.22694, 76.94679), 'conservatory': (43.25230, 76.94222),
    'cablecar': (43.24234, 76.95899), 'puppets': (43.26129, 76.95240), 'forum': (43.23377, 76.93535),
    'esentai_a': (43.21969, 76.92879), 'esentai_b': (43.22038, 76.92866), 'esentai_c': (43.22037, 76.92962),  # дома «Есентай Апартментс»
    'mega_zebra': (43.20360, 76.89256), 'mega_box': (43.20360, 76.89188),  # корпуса «Меги» на севере: «зебра» и зрительные залы
    # университеты и другие известные здания (tools/build_places2.py)
    'mitu': (43.20170, 76.90672), 'mitu_glass': (43.20223, 76.90645), 'satbayev': (43.23666, 76.93086), 'aues': (43.23558, 76.93200),
    'arts_academy': (43.25186, 76.94439), 'narxoz': (43.21497, 76.87082), 'turan': (43.23726, 76.94037), 'uib': (43.24211, 76.94951),
    'kaznau': (43.24188, 76.95190), 'kaznpu': (43.25640, 76.95422), 'kaznmu': (43.25360, 76.93383), 'kimep': (43.24234, 76.95398),
    'atu': (43.25250, 76.92659), 'alt': (43.24570, 76.92927), 'kazgasa': (43.20489, 76.87452), 'sport_academy': (43.24178, 76.92629),
    'ablaikhan': (43.24375, 76.92039), 'dku': (43.24911, 76.95414), 'caspian': (43.24405, 76.95589), 'almau': (43.20638, 76.89308),
    'nurmubarak': (43.21230, 76.91780), 'uyghur': (43.25116, 76.93617), 'german_theatre': (43.30277, 76.95616), 'samal_towers': (43.22998, 76.95545),
    'atakent': (43.22497, 76.90887), 'aerovokzal': (43.26203, 76.93780), 'tienshan': (43.25383, 76.94955), 'ritz': (43.22785, 76.95908),
    'novotel': (43.24220, 76.95833), 'sofia': (43.26962, 76.95870), 'telecom': (43.25107, 76.94473), 'asia_park': (43.24439, 76.83583),
    'sputnik': (43.21232, 76.84220), 'almaty_mall': (43.20775, 76.85857),
    # бизнес-центры, торговые центры и ледовая арена (tools/build_more.py)
    'park_view': (43.257965, 76.949382), 'aurora': (43.208958, 76.912458), 'sat': (43.236325, 76.909510), 'baykonyr': (43.240671, 76.928020),
    'ken_dala': (43.252259, 76.956968), 'bnc': (43.230233, 76.933699), 'ablai_plaza': (43.264230, 76.939856), 'globus': (43.240296, 76.905495),
    'adk': (43.232825, 76.879039), 'grand_park': (43.239035, 76.855764), 'mega_park': (43.264085, 76.928598), 'moskva': (43.227527, 76.864230),
    'silk_way_city': (43.254735, 76.936896), 'promenade': (43.240180, 76.925256), 'halyk_arena': (43.287226, 76.990194), 'element': (43.235475, 76.935575),
    'capital': (43.205207, 76.890906), 'teniz': (43.228665, 76.951009)}
# этих зданий в данных нет: место известно, контур — круг (радиус в метрах)
ROUND = {'circus': (43.23998, 76.91728, 33), 'monument': (43.23856, 76.94556, 7)}
if OTHER:
    LANDMARKS, ROUND = OTHER['LANDMARKS'], OTHER['ROUND']
WHOLE = OTHER.get('WHOLE', {}) if OTHER else {}  # название на карте → известное здание из многих корпусов
marks, outlines = [], {}
# ---------- жилые комплексы и школы: дома берём внутри участка с таким названием или по названию самого дома ----------
zones = [(r['names']['primary'], flat(wkb.loads(r['geometry'])), r['class']) for r in pq.read_table(SRC / 'land_use.parquet').to_pylist() if r['names'] and 'Polygon' in wkb.loads(r['geometry']).geom_type]
titles = [(r['names'] or {}).get('primary') or '' for r in info]
middles = [g.representative_point() for g in houses]
middle_tree = STRtree(middles)


def inside(pattern, least=0):
    """Дома участка (или дома с таким названием): номера, большие сначала."""
    zone = next((g for title, g, _ in zones if re.search(pattern, title)), None)
    found = set(middle_tree.query(zone, predicate='contains').tolist()) if zone is not None else set()
    found |= {i for i, title in enumerate(titles) if title and re.search(pattern, title)}
    return sorted((i for i in found if houses[i].area > least), key=lambda i: (-houses[i].area, i))


# эти комплексы сделаны в Blender отдельно (tools/build_homes.py)
HOMES = {
    'mega_towers': 'Мега ?Тауэр', 'comfort_city': 'Comfort City', 'legenda': 'ЖК Легенда', 'zhastar': '"Жастар" ТҮК', 'tengiz': 'Тенгіз Тауэр', 'theatral': 'ЖК "Театральный"',
    'abay130': 'Abay 130', 'gauhartas': 'Гаухартас', 'terra': '"Terra"', 'apple_town': 'ЖК Apple Town', 'kausar': '"Кәусар"', 'eurasia': 'ЖК Евразия', 'stolichny': 'Столичный Центр',
    'afd_plaza': 'AFD Plaza', 'alfarabi27': 'AIFARABI 27', 'central_avenue': 'entral avenue', 'metropole': 'Metropole', 'samal_deluxe': 'Самл де Люкс', 'exclusive_res': 'Exclusive Residence',
    'lumiere': 'Lumière', 'maxima': 'Maxima Residence', 'vostochny': 'Восточный Парк', 'arbat': 'ЖК Арбат', 'bulvar': 'Ботанический Бульвар', 'arai': 'ЖК Арай', 'almatym': 'Almatym',
    'gorky': 'ЖК Парка Горького', 'dostyk_res': 'Dostyk Residence', 'lake_town': 'Lake Town', 'amanat': 'ЖК Аманат',
    'rams_city': 'RAMS City', 'rams_garden': 'Rams Garden', 'esentai_city': '^Esentai City ТҮК|^Есентай Сити', 'four_you': '^4YOU', 'gagarin_park': '^Гагарин парк', 'shahristan': 'Шаһристан',
    'manhattan': '^Манхэттен', 'alatau_city': '^Alatau City ТҮК', 'arena_city': 'Arena City', 'exclusive_opera': '^Exclusive Opera', 'nest_grand': 'Nest Grand'}
# школы отдельными моделями (tools/build_schools.py): берём самый большой дом участка
SCHOOLS = {
    'rfmsh': 'Республиканская специализированная физико-мат', 'nis': '^Назарбаев Зияткерлік мектебі', 'nis_hbn': 'химия-биология бағытындағы', 'ktl': 'казахско-турецкий лицей', 'haileybury': 'Haileybury',
    'miras': 'школа «Мирас»', 'kis': 'Kazakhstan International School', 'intl_school': 'Алматы халықаралық мектебі', 'gym12': '№12 Гимназия', 'gym159': '№159 Гимназия', 'lyceum28': '№28 Лицейі',
    'gym56': '№56 гимназия', 'lyceum131': '№131 мектеп', 'lyceum178': 'Лицей №178', 'valikhanov': 'Шоқан Уәлиханов атындағы Мектеп', 'gym138': '№138-ші', 'gym140': 'Гимназия №140', 'gym30': '№30 Мектеп'}
if OTHER:
    HOMES, SCHOOLS = OTHER['HOMES'], {}
complexes, home_of, estate_of, boards = {}, {}, {}, []


def road_near(point, reach=260):
    near = tree.query(point, predicate='dwithin', distance=reach)
    return min((major[i] for i in near), key=lambda r: r.distance(point), default=None)


for known, pattern in HOMES.items():
    for i in inside(pattern, 230):
        if (info[i]['num_floors'] or 9) > 2 or houses[i].area > 1500:
            home_of.setdefault(i, known)
for n, (title, zone, _) in enumerate(zones):  # остальные комплексы: свой современный фасад и камень с названием у въезда
    if not re.search('ТҮК|ЖК', title):
        continue
    here = [i for i in middle_tree.query(zone, predicate='contains').tolist() if houses[i].area > 230]
    for i in here:
        if i not in home_of:
            estate_of.setdefault(i, 6 + n % 3)
    if here:
        boards.append((zone, 1, re.sub('ТҮК|ЖК|["«»]', '', title).replace('Парка Г', 'Парк Г').strip(' ,')))
# пристройки, которые в данных лежат отдельно внутри контура известного здания, второй раз не рисуем
spots = {k: shapely.Point((lon - LON0) * KX, (LAT0 - lat) * KZ) for k, (lat, lon) in LANDMARKS.items()}
for known, pattern in SCHOOLS.items():
    best = inside(pattern)[0]
    spots[known] = Point(round(middles[best].x, 1), round(middles[best].y, 1))
spot_names, spot_tree = list(spots), STRtree(list(spots.values()))
house_tree = STRtree(houses)
special = [next((houses[i] for i in sorted(house_tree.query(p, predicate='dwithin', distance=1))), None) for p in spots.values()]
special_tree = STRtree([g for g in special if g is not None])
stands = [Point((lon - LON0) * KX, (LAT0 - lat) * KZ) for lat, lon, _ in ROUND.values()]  # Байтерек, стелы: их место на карте занято своим домом
buildings, rest = [], []  # rest: дома в глубине кварталов и дворовые постройки, они едут отдельным файлом
for number, (shape, row) in enumerate(zip(houses, info)):
    if shape.geom_type == 'MultiPolygon':
        shape = max(shape.geoms, key=lambda g: g.area)
    if shape.area < 28 or HILL.intersects(shape) or any(shape.distance(p) < 4 for p in stands):
        continue
    if shape.area < 70:
        if number not in home_of and not len(special_tree.query(shape, predicate='dwithin', distance=30)):
            rest.append((shape, row, kind_of(shape, row)))
        continue
    whole = WHOLE.get((row['names'] or {}).get('primary'))
    if whole and not shape.contains(spots[whole]):  # комплекс из нескольких корпусов: одна модель, остальные части — для неё же
        x, z = round(spots[whole].x, 1), round(spots[whole].y, 1)
        outlines[f'{whole}+{len(outlines)}'] = [[round(px - x, 1), round(pz - z, 1)] for px, pz in list(shape.simplify(0.6).exterior.coords)[:-1]]
        coords = list(shapely.geometry.polygon.orient(shape.simplify(2), -1).exterior.coords)[:-1]
        buildings.append([0, pack(coords), 0])
        continue
    known = next((k for k in (spot_names[i] for i in sorted(spot_tree.query(shape, predicate='dwithin', distance=45))) if shape.distance(spots[k]) < (45 if k.startswith('nurly') and shape.area > 5000 else 1) and k not in outlines), None)
    if known:
        x, z = round(spots[known].x, 1), round(spots[known].y, 1)
        if known == 'stadium':  # точка поиска стоит на трибуне, а сама отметка нужна посреди поля
            x, z = round(shape.centroid.x, 1), round(shape.centroid.y, 1)
        marks.append([known, x, z])
        ring = shape.simplify(0.6).exterior
        outlines[known] = [[round(px - x, 1), round(pz - z, 1)] for px, pz in list(ring.coords)[:-1]]
        rough = shape.simplify(2).exterior
        coords = list(rough.coords)[:-1]
        buildings.append([0, pack(coords[::-1] if rough.is_ccw else coords), 0])  # высота 0: стены не рисуем, но проехать нельзя
        continue
    if len(special_tree.query(shape.representative_point(), predicate='within')):
        continue
    if number in home_of:
        floors = row['num_floors'] or round((row['height'] or 0) / 3.1) or None
        complexes.setdefault(home_of[number], []).append((shape, floors))
        rough = shape.simplify(1.2).exterior
        coords = list(rough.coords)[:-1]
        buildings.append([0, pack(coords[::-1] if rough.is_ccw else coords), 0])
        continue
    near = tree.query(shape, predicate='dwithin', distance=60)
    kind = estate_of.get(number) or kind_of(shape, row)
    if not len(near):
        # второй ряд: из-за первых домов видны только большие
        # корпуса студгородков стоят далеко от улиц, но пустого поля вокруг быть не должно
        if shape.area < 420 or kind == 5 or not len(tree.query(shape, predicate='dwithin', distance=440 if shape.area > 900 else 190)):
            rest.append((shape, row, kind))
            continue
    elif shape.area < 160 and min(shape.distance(major[i]) for i in near) > 32:
        rest.append((shape, row, kind))
        continue
    if any(shape.distance(major[i]) < major_half[i] + 1.5 for i in near):  # не на проезжей части
        continue
    outline = shape.simplify(0.9 if len(near) else 1.6).exterior
    coords = list(outline.coords)[:-1]
    if len(coords) < 3 or len(coords) > 60:
        continue
    if outline.is_ccw:
        coords.reverse()
    height = row['height'] or (row['num_floors'] or 0) * 3.1
    if not height:
        height = (3.6 if kind == 5 else (3.4, 3.4, 6.2, 6.2, 8.6)[round(abs(coords[0][0])) % 5] if shape.area < 330 else floors_near(shape, kind) * 3.1)
    buildings.append([max(3, round(height)), pack(coords), kind])


# дома в глубине кварталов: почти все прямоугольные, поэтому на каждый хватает восьми байт (читает public/js/drive/city.js)
lanes = [(s, (ONEWAY if r[2] & 1 else WIDTH)[r[0]] / 2) for r, s in zip(roads, road_lines)]
lane_tree = STRtree([s for s, _ in lanes])
small_ones, lost = [], 0
for shape, row, kind in rest:
    if any(shape.distance(lanes[i][0]) < lanes[i][1] + (0.4 if roads[i][0] < 4 else -0.6) for i in lane_tree.query(shape, predicate='dwithin', distance=12).tolist()):
        lost += 1  # стоял бы на дороге
        continue
    height = row['height'] or (row['num_floors'] or 0) * 3.1
    x, z = shape.centroid.coords[0]
    if not height:
        height = 3 if kind == 5 or shape.area < 60 else ((3.4, 3.4, 6.2, 6.2, 8.6)[round(abs(x)) % 5] if shape.area < 330 else floors_near(shape, kind) * 3.1)
    box = shape.minimum_rotated_rectangle
    ring = list(box.exterior.coords)
    a, b = math.dist(ring[0], ring[1]), math.dist(ring[1], ring[2])
    if shape.area > 330 or shape.area / box.area < 0.62 or max(a, b) > 60:
        coords = list(shapely.geometry.polygon.orient(shape.simplify(1.2), -1).exterior.coords)[:-1]
        if 2 < len(coords) <= 60:
            buildings.append([max(3, round(height)), pack(coords), 1 if kind == 2 and height >= 20 else kind])  # «частный дом» в двадцать этажей — ошибка карты
        continue
    k = math.sqrt(shape.area / box.area)  # площадь остаётся настоящей
    turn = math.atan2(ring[1][1] - ring[0][1], ring[1][0] - ring[0][0]) % math.pi
    x, z = box.centroid.coords[0]
    if abs(x) < 16300 and abs(z) < 16300:
        small_ones.append((math.floor(x / 200), math.floor(z / 200), round(x * 2), round(z * 2), round(a * k * 4), round(b * k * 4), round(turn / math.pi * 256) % 256, min(31, max(3, round(height))) | (kind if kind < 6 else 2) << 5))
small_ones.sort()
_, _, *cols = zip(*small_ones)
OUT.with_name('houses.bin').write_bytes(np.array([len(small_ones)], '<u4').tobytes() + b''.join(np.array(c, t).tobytes() for c, t in zip(cols, ('<i2', '<i2', 'u1', 'u1', 'u1', 'u1'))))
print('в глубине кварталов', len(small_ones), 'на дороге', lost, 'байт', OUT.with_name('houses.bin').stat().st_size)


def whole_rings(shape):
    """Контуры без дыр: острова в море вырезаем, разрезая воду пополам."""
    if shape.geom_type != 'Polygon':
        return [p for g in getattr(shape, 'geoms', []) for p in whole_rings(g)]
    if not shape.interiors or max(shapely.Polygon(r).area for r in shape.interiors) < 400:
        return [shape]
    x0, z0, x1, z1 = shape.bounds
    a, b = ((x0, z0, (x0 + x1) / 2, z1), ((x0 + x1) / 2, z0, x1, z1)) if x1 - x0 > z1 - z0 else ((x0, z0, x1, (z0 + z1) / 2), (x0, (z0 + z1) / 2, x1, z1))
    return whole_rings(shape.intersection(shapely.box(*a))) + whole_rings(shape.intersection(shapely.box(*b)))


def areas(name, keep, tolerance=6, least=2500, reach=0):
    out = []
    for row in pq.read_table(SRC / f'{name}.parquet').to_pylist():
        if not keep(row):
            continue
        shape = flat(wkb.loads(row['geometry']))
        if reach and not len(tree.query(shape, predicate='dwithin', distance=reach)):
            continue
        shape = shape.intersection(shapely.box(-12000, -12000, 12000, 12000)).simplify(tolerance)
        for poly in whole_rings(shape):
            if poly.geom_type == 'Polygon' and poly.area > least:
                out.append(pack(poly.exterior.coords))
    return out


def of(*names):
    return lambda r: r['class'] in names


def green():
    """Ряды деревьев по точкам через 7 м и деревья поодиночке: всё в одном списке разностей, по порядку кусков карты."""
    spots = {}
    for row in pq.read_table(SRC / 'land.parquet').to_pylist():
        if row['class'] not in ('tree_row', 'tree', 'wood', 'forest'):
            continue
        shape = flat(wkb.loads(row['geometry']))
        if not len(tree.query(shape, predicate='dwithin', distance=120)):
            continue
        if shape.geom_type == 'Point':
            points = [shape]
        elif shape.geom_type == 'LineString':
            points = [shape.interpolate(d) for d in np.arange(3, shape.length, 7)]
        else:  # роща: сетка со сдвигом, в глубине реже
            x0, z0, x1, z1 = shape.bounds
            step = 11 if shape.area < 9000 else 16
            points = [q for i, x in enumerate(np.arange(x0 + 2, x1, step)) for z in np.arange(z0 + 2 + (i % 2) * step / 2, z1, step)
                      for q in [Point(x + math.sin(x * 3 + z) * 3, z + math.cos(z * 5 + x) * 3)] if shape.contains(q)]
        for p in points:
            near = tree.query(p, predicate='dwithin', distance=120)
            if len(near) and all(p.distance(major[i]) > major_half[i] + 1.2 for i in near):
                spots.setdefault((math.floor(p.x / 3), math.floor(p.y / 3)), (p.x, p.y))
    return pack(sorted(spots.values(), key=lambda p: (math.floor(p[0] / 200), math.floor(p[1] / 200), p[0])))


def lines(name, keep, reach):
    out = []
    for row in pq.read_table(SRC / f'{name}.parquet').to_pylist():
        shape = flat(wkb.loads(row['geometry']))
        if keep(row) and shape.geom_type in ('LineString', 'Polygon') and len(tree.query(shape, predicate='dwithin', distance=reach)):
            shape = shape.exterior if shape.geom_type == 'Polygon' else shape
            if shape.length > 6:
                out.append(pack(shape.simplify(1).coords))
    return out


homes = {}
for known, parts in complexes.items():
    middle = shapely.unary_union([p for p, _ in parts]).centroid
    spread = [p.centroid for p, _ in parts]
    if max(c.distance(middle) for c in spread) > 450:  # кварталы разбросаны: отметка у самого плотного
        near = max(([c for c in spread if c.distance(a) < 200] for a in spread), key=len)
        middle = Point(sum(c.x for c in near) / len(near), sum(c.y for c in near) / len(near))
    x, z = round(middle.x, 1), round(middle.y, 1)
    marks.append([known, x, z])
    homes[known] = [[floors, [[round(px - x, 1), round(pz - z, 1)] for px, pz in list(shape.simplify(0.5).exterior.coords)[:-1]]] for shape, floors in parts]

# вывески: у школ — над входом на длинной стене, у жилых комплексов — камень с названием у въезда
WORDS = (('гимнази', 'ГИМНАЗИЯ'), ('лице', 'ЛИЦЕЙ'), ('колледж|училищ', 'КОЛЛЕДЖ'), ('.', 'МЕКТЕП'))
def front(i, road):
    """Стена для главного входа: длинная, свободная и ближе к улице — [вес, середина стены, куда смотрит, длина]."""
    ring = list(shapely.geometry.polygon.orient(max(getattr(houses[i], 'geoms', [houses[i]]), key=lambda g: g.area).simplify(1), 1).exterior.coords)
    walls = []
    for (ax, az), (bx, bz) in zip(ring, ring[1:]):
        long = math.dist((ax, az), (bx, bz))
        if long > 14:
            mx, mz, nx, nz = (ax + bx) / 2, (az + bz) / 2, (bz - az) / long, -(bx - ax) / long
            clear = not any(houses[k].distance(Point(mx + nx * 9, mz + nz * 9)) < 4 for k in middle_tree.query(Point(mx, mz), predicate='dwithin', distance=60) if k != i)
            if clear:
                walls.append((min(long, 46) - road.distance(Point(mx + nx * 12, mz + nz * 12)) * 0.25, mx, mz, math.atan2(nx, nz), long))
    return max(walls, default=None)


schools = {}
for known, pattern in SCHOOLS.items():
    best = inside(pattern)[0]
    wall = front(best, road_near(middles[best], 600))
    schools[known] = [round(wall[1] - spots[known].x, 1), round(wall[2] - spots[known].y, 1), round(wall[3], 3), round(wall[4], 1), info[best]['num_floors']]
plates, done = [], set()
for title, zone, kind in zones:
    if kind != 'school':
        continue
    here = [i for i in middle_tree.query(zone, predicate='contains').tolist() if houses[i].area > 500]
    if not here or any(zone.distance(spots[k]) < 1 for k in SCHOOLS):
        continue
    best = max(here, key=lambda i: (houses[i].area, -i))
    road = road_near(middles[best])
    if best in done or road is None:
        continue
    done.add(best)
    wall = front(best, road)
    if wall:
        _, mx, mz, face, _ = wall
        number = re.search(r'№\s*(\d+)|No(\d+)', title)
        word = next(w for p, w in WORDS if re.search(p, title, re.I))
        plates.append([round(mx, 1), round(mz, 1), round(face, 2), 0, f'№{number[1] or number[2]} {word}' if number else word])
for zone, _, title in boards:
    edge = zone.boundary if zone.geom_type == 'Polygon' else zone.convex_hull.boundary
    road = road_near(zone.centroid, 500)
    if road is None:
        continue
    best = None
    for d in range(0, int(edge.length), 6):
        p = edge.interpolate(d)
        gap = min(major[i].distance(p) - major_half[i] for i in tree.query(p, predicate='dwithin', distance=300)) if len(tree.query(p, predicate='dwithin', distance=300)) else 999
        if gap > 5 and house_tree.query_nearest(p, return_distance=True)[1][0] > 4 and (best is None or gap < best[0]):
            best = (gap, p)
    near = road_near(best[1], 400) if best else None
    if near is not None:
        q = near.interpolate(near.project(best[1]))
        plates.append([round(best[1].x, 1), round(best[1].y, 1), round(math.atan2(q.x - best[1].x, q.y - best[1].y), 2), 1, title])

for known, (lat, lon, r) in ROUND.items():
    x, z = round((lon - LON0) * KX, 1), round((LAT0 - lat) * KZ, 1)
    marks.append([known, x, z])
    buildings.append([0, pack([(x + r * math.cos(a), z + r * math.sin(a)) for a in (i * math.pi / 8 for i in range(16))]), 0])


infra = collections.defaultdict(list)
for r in pq.read_table(SRC / 'infrastructure.parquet').to_pylist():
    infra[r['class']].append((wkb.loads(r['geometry']), dict(r['source_tags'] or []), (r['names'] or {}).get('primary') or ''))


def points(kind):
    return [flat(g).coords[0] for g, _, _ in infra[kind] if g.geom_type == 'Point']


# светофоры одного перекрёстка в данных стоят у каждого подъезда: собираем их в один узел
junctions = []
for p in points('traffic_signals'):
    best = min(junctions, key=lambda j: math.dist(j[0], p), default=None)
    if best and math.dist(best[0], p) < 34:
        best[1].append(p)
        best[0] = tuple(sum(v[k] for v in best[1]) / len(best[1]) for k in (0, 1))
    else:
        junctions.append([p, [p]])
signals = [[round(c[0]), round(c[1]), min(40, max(13, round(max(math.dist(c, p) for p in group) + 3)))] for c, group in junctions]
half = lambda p: [round(p.x * 2), round(p.y * 2)]
mid = lambda g: half(flat(g).centroid)
yes = lambda tags, key: tags.get(key) in ('yes', 'both', 'separate')
# остановки: место, название и что на них есть (1 павильон, 2 лавка, 4 урна, 8 троллейбус, 16 табло, 32 точно без павильона)
stop_names = sorted({n for g, _, n in infra['bus_stop'] if n})
stops = [[*mid(g), stop_names.index(n) if n else -1, yes(t, 'shelter') | yes(t, 'bench') << 1 | yes(t, 'bin') << 2 | yes(t, 'trolleybus') << 3 | (t.get('departures_board', 'no') != 'no') << 4 | (t.get('shelter') == 'no') << 5]
         for g, t, n in infra['bus_stop']]
# пешеходные переходы: 1 со светофором, 2 островок посередине, 4 без зебры, 8 жёлто-белая зебра
crossings = [[*mid(g), (t.get('crossing') == 'traffic_signals' or t.get('crossing:signals') == 'yes') | yes(t, 'crossing:island') << 1 | (t.get('crossing') == 'unmarked' or t.get('crossing:markings') == 'no') << 2 | ('bicolour' in t.get('crossing:markings', '')) << 3]
             for g, t, _ in infra['crossing'] if g.geom_type == 'Point']
# всё, что стоит на улице: у каждой вещи своё место с карты
THINGS = {'lift_gate': ['lift_gate'], 'gate': ['gate'], 'bench': ['bench'], 'bin': ['waste_basket'], 'dumpster': ['waste_disposal', 'recycling'], 'lamp': ['street_lamp'], 'yield': ['give_way'],
          'atm': ['atm'], 'art': ['artwork'], 'bikes': ['bicycle_rental'], 'charger': ['charging_station'], 'stand': ['information']}
things = {k: [v for c in classes for g, _, _ in infra[c] for v in mid(g)] for k, classes in THINGS.items()}
fountains = [[*mid(g), max(2, min(24, round(math.sqrt(flat(g).area / math.pi) * 2)))] for g, _, _ in infra['fountain']]
metro = [[*mid(g), n] for g, _, n in infra['subway_station']]

# пешеходные дорожки: во дворах, парках и между домами. Вдоль улиц тротуар рисует сама игра, поэтому там их обрезаем
road_tree = STRtree(small)
paths = []
for r in pq.read_table(SRC / 'segment.parquet', columns=['class', 'subclass', 'level_rules', 'road_flags', 'geometry']).to_pylist():
    if r['class'] not in ('footway', 'path', 'pedestrian', 'steps') or r['subclass'] in ('sidewalk', 'crosswalk') or r['level_rules']:
        continue
    line = flat(wkb.loads(r['geometry'])).simplify(0.8).difference(HILL)
    if line.is_empty:
        continue
    near = [major[i].buffer(major_half[i] + 7) for i in tree.query(line.buffer(18))] + [small[i] for i in road_tree.query(line)]
    if near:
        line = line.difference(shapely.union_all(near))
    for part in getattr(line, 'geoms', [line]):
        if part.length > 5:
            paths.append([3 if r['class'] == 'steps' else 4 if r['class'] == 'pedestrian' else 2, pack(part.coords)])

data = {'marks': marks, 'plates': plates, 'signals': signals, 'stops': stops, 'stopNames': stop_names, 'crossings': crossings, 'bans': [v for pair in sorted(bans) for v in pair], 'raised': raised,
        'things': things, 'fountains': fountains, 'metro': metro, **({} if OTHER else {'hill': [*TOP, HIGH, *(v for p in FOOT for v in p)]}), 'paths': paths, 'lat': LAT0, 'lon': LON0, 'names': names, 'roads': roads, 'buildings': buildings,
        'parks': areas('land_use', lambda r: r['subtype'] in ('park', 'cemetery', 'golf') or r['class'] in ('park', 'garden')),
        'water': areas('water', lambda r: True),
        **({'sea': True} if OTHER and OTHER.get('SEA') else {}),
        'trees': green(), 'fences': lines('infrastructure', of('fence', 'wall'), 70),
        'parking': areas('infrastructure', of('parking'), 1.5, 180, 90), 'play': areas('land_use', of('playground'), 1.5, 90, 110), 'pitch': areas('land_use', of('pitch'), 1.5, 150, 110)}
tail = f'_{TOWN}' if OTHER else ''
(Path(__file__).with_name(f'landmarks{tail}.json')).write_text(json.dumps(outlines))
(Path(__file__).with_name(f'homes{tail}.json')).write_text(json.dumps(homes, separators=(',', ':')))
if not OTHER:
    (Path(__file__).with_name('schools.json')).write_text(json.dumps(schools))
OUT.write_text(json.dumps(data, ensure_ascii=False, separators=(',', ':')))
print({k: len(data[k]) for k in ('trees', 'fences', 'parking', 'play', 'pitch')}, 'этажи', collections.Counter(b[0] for b in buildings).most_common(8), 'виды', collections.Counter(b[2] for b in buildings))
print('plates', len(plates), 'жилые комплексы', {k: len(v) for k, v in homes.items()}, 'нет', [k for k in (*HOMES, *SCHOOLS, *LANDMARKS) if k not in {m[0] for m in marks}])
print('marks', len(marks), 'signals', len(signals), 'stops', len(stops), 'crossings', len(crossings), 'bans', len(bans), 'raised', len(raised), 'paths', len(paths), {k: len(v) // 2 for k, v in things.items()})
print('дороги по видам', collections.Counter(r[0] for r in roads))
print('roads', len(roads), 'buildings', len(buildings), 'names', len(names), 'ru', sum(1 for n in names if n[1]), 'parks', len(data['parks']), 'water', len(data['water']), 'bytes', OUT.stat().st_size)
