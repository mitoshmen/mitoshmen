"""Здания Алматы из открытого проекта almaty-3d (github.com/tokkozhin/almaty-3d, код и модели MIT, © 2026 tokkozhin).
Сами модели — программы на Python; мы исполняем их на своих контурах (OpenStreetMap, Overture) и ровной земле, готовые
данные той карты (рельеф, высоты: только некоммерческое использование) не берём. Здесь: цвета, участки, места.
Запуск: python tools/build_blocks.py <папка с .npz> <папка для участков>, затем node tools/pack_blocks.mjs
Дописывает public/almaty/map.json (ключ blocks) и houses.bin: дома, вместо которых встали эти, больше не рисуем."""
import json
import math
import re
import sys
import zlib
from collections import defaultdict
from multiprocessing import Pool
from pathlib import Path

import cv2
import numpy as np

SRC, OUT = Path(sys.argv[1]), Path(sys.argv[2])
CITY = Path(__file__).resolve().parent.parent / 'public' / 'almaty'
OUT.mkdir(parents=True, exist_ok=True)
data = json.loads((CITY / 'map.json').read_text())
LAT0, LON0 = data['lat'], data['lon']
KX, KZ = 111320 * math.cos(math.radians(LAT0)), 111132
AX, AY = 111320 * math.cos(math.radians(43.2016)), 111100  # метры в almaty-3d считаются от (43.2016, 76.892)


def place(x, y):
    return (76.892 + x / AX - LON0) * KX, (LAT0 - 43.2016 - y / AY) * KZ


# горы, Көк-Төбе и мелочь на земле: у игры это своё; вывески сетей не берём
SKIP = re.compile(r'^(medeu|shymbulak|kok_tobe|royal_tulip|arbat_decor|botanic_park|sairan_lake)')
SKIP_NAME = re.compile(r'баннеры|Станция канатной дороги|Вход в метро|Стоянка|DENIZ|парковка|Парк MEGA|Самолёты|Телетрапы')
# земля у здания там, где в исходнике высота считалась от настоящего склона
LIFT = json.loads((Path(__file__).parent / 'blocks.json').read_text())['lift']

WALLS = [(212, 198, 172), (224, 221, 213), (196, 194, 188), (206, 190, 166), (178, 128, 100), (222, 210, 188), (188, 178, 164), (168, 110, 84), (232, 229, 222), (200, 184, 150)]
# известные здания: цвет стен и отделки
KNOWN = [
    (r'Гостиница «Казахстан»', (226, 212, 184), (198, 160, 84)), (r'Акимат города', (222, 213, 194), (190, 178, 156)), (r'Дом правительства', (226, 210, 172), (206, 186, 146)),
    (r'Театр оперы', (232, 218, 188), (206, 184, 142)), (r'Дворец Республики', (214, 208, 198), (168, 150, 120)), (r'Академия наук', (220, 200, 160), (190, 164, 120)),
    (r'государственный музей', (214, 196, 166), (120, 150, 168)), (r'Центральная мечеть|мечеть|Мечеть', (238, 236, 228), (70, 128, 150)), (r'Софийский|Никольский|Иверс', (236, 226, 200), (92, 130, 158)),
    (r'Вокзал Алматы', (226, 208, 178), (190, 160, 120)), (r'Арасан', (196, 160, 124), (150, 112, 82)), (r'КазНУ', (222, 220, 212), (176, 184, 190)), (r'Цирк|цирк', (222, 216, 204), (168, 96, 74)),
    (r'Зелёный базар', (214, 204, 180), (92, 142, 104)), (r'ЦУМ|Детский мир', (222, 212, 190), (170, 150, 122)), (r'Самал-[12], дом', (206, 203, 194), (176, 118, 88)), (r'Центральный стадион', (214, 210, 202), (120, 140, 156)),
    (r'Дворец спорта', (214, 206, 192), (150, 112, 84)), (r'Консерватория|консерватория', (230, 214, 180), (238, 234, 224)), (r'Филармония|филармония', (230, 206, 160), (240, 236, 226)), (r'Дом офицеров', (222, 208, 180), (238, 234, 224)),
    (r'Мега Тауэр', (224, 222, 216), (150, 92, 70)), (r'Нурлы', (150, 164, 172), (196, 200, 202)), (r'Шахристан', (222, 198, 158), (184, 118, 86)), (r'Тау Самал', (214, 180, 140), (236, 230, 218)),
    (r'Светлица|Гоголя 40', (196, 120, 86), (236, 228, 212)), (r'Национальный Банк|Национальный банк', (210, 200, 182), (150, 130, 104)), (r'библиотека', (216, 206, 186), (176, 158, 130)), (r'Satbayev|ALT|АГТУ|КИМЭП|университет', (220, 212, 196), (172, 152, 126)),
    (r'Розыбакиева, 2[789]|Девятиэтажка|Восьмиэтажка|Дунаевского', (208, 204, 196), (172, 150, 130)), (r'Школа|Гимназия|Ясли', (228, 212, 176), (176, 112, 84)), (r'телецентр|Телецентр', (204, 200, 190), (150, 146, 138)),
]
# материалы almaty-3d: цвет (sRGB) и чем это рисует игра: 0 стена, 1 стекло, 2 витрина, 3 светящаяся вывеска, 4 кровля, 5 окно в стене
GLASS, SHOP, SIGN, ROOF, WINDOW = 1, 2, 3, 4, 5
MADE = {1: ((74, 92, 104), GLASS), 2: ((64, 80, 94), WINDOW), 3: ((158, 161, 164), 0), 4: ((112, 108, 104), 0), 6: ((234, 233, 228), 0), 7: ((168, 171, 174), 0), 8: ((206, 164, 78), 0), 9: ((132, 104, 80), 0),
        10: ((40, 41, 44), 0), 11: ((188, 176, 156), 0), 12: ((116, 134, 142), GLASS), 13: ((56, 88, 94), GLASS), 14: ((78, 74, 66), SHOP), 15: ((172, 170, 164), 0), 16: ((92, 95, 100), 0),
        17: ((250, 250, 245), SIGN), 18: ((255, 150, 50), SIGN), 19: ((70, 130, 255), SIGN), 20: ((255, 70, 50), SIGN), 21: ((255, 236, 200), SIGN), 22: ((150, 104, 82), 0), 23: ((200, 196, 186), 0)}


def calm(c):  # краска на солнце и в свете игры набирает цвет, поэтому берём бледнее
    grey = c[0] * 0.3 + c[1] * 0.59 + c[2] * 0.11
    return tuple(round(grey + (v - grey) * 0.5) for v in c)


def colours(name):
    for pattern, wall, second in KNOWN:
        if re.search(pattern, name):
            return calm(wall), calm(second)
    seed = zlib.crc32(re.sub(r',? (корпус|блок|башня|дом|секция) ?\S*$|\d+$', '', name).encode())  # корпуса одного комплекса одинаковые
    wall = WALLS[seed % len(WALLS)]
    other = WALLS[(seed >> 8) % len(WALLS)]
    return calm(wall), calm(other if other != wall else tuple(int(v * 0.72) for v in wall))


def read(path):
    d = np.load(path, allow_pickle=True)
    name, src = str(d['name']), str(d['src']).split('/')[-1][:-3]
    if SKIP.search(src) or SKIP_NAME.search(name):
        return None
    a, (cx, cy) = d['A'], d['c']
    lift = LIFT.get(path.stem, LIFT.get(src, 0))
    gx, gz = place(cx, cy)
    sx, sz = KX / AX, KZ / AY
    p = np.column_stack((a[:, 0] * sx + gx, a[:, 2] + lift, -a[:, 1] * sz + gz)).reshape(-1, 3, 3)
    kind = a[::3, 6].astype(int)
    up = np.cross(p[:, 1] - p[:, 0], p[:, 2] - p[:, 0])
    size = np.linalg.norm(up, axis=1)
    keep = (size > 2e-4) & (p[:, :, 1].max(axis=1) > 0.05)  # подземное не нужно
    p, kind, up = p[keep], kind[keep], up[keep, 1] / size[keep]
    if not len(p):
        return None
    wall, second = colours(name)
    look = np.zeros((len(p), 4), 'u1')
    look[:] = (*wall, 0)
    look[(kind == 0) & (up > 0.9)] = (150, 147, 142, ROOF)
    look[kind == 5] = (*second, 0)
    for k, (c, use) in MADE.items():
        look[kind == k] = (*c, use)
    look[(kind >= 6) & (look[:, 3] == 0) & (up > 0.97) & (p[:, :, 1].min(axis=1) > 2.5)] = (150, 147, 142, ROOF)
    return path.stem, name, src, p.astype('f4'), look


def main():
    with Pool(4) as pool:
        models = [m for m in pool.map(read, sorted(SRC.glob('*.npz')), chunksize=8) if m]
    xs = [v for r in data['roads'] for v in (r[3][0] / 2,)]
    zs = [r[3][1] / 2 for r in data['roads']]
    lo, hi = (min(xs), min(zs)), (max(xs), max(zs))
    inside = [m for m in models if lo[0] < m[3][0, 0, 0] < hi[0] and lo[1] < m[3][0, 0, 2] < hi[1]]
    print('моделей', len(models), 'на нашей карте', len(inside))

    # участки: соседние здания едут одним файлом и рисуются одним вызовом
    todo = sorted(inside, key=lambda m: -len(m[3]))
    spot = {m[0]: (m[3][:, :, 0].min() / 2 + m[3][:, :, 0].max() / 2, m[3][:, :, 2].min() / 2 + m[3][:, :, 2].max() / 2) for m in todo}
    groups = []
    for m in todo:
        x, z = spot[m[0]]
        near = [(math.hypot(g['x'] - x, g['z'] - z), i) for i, g in enumerate(groups) if g['n'] + len(m[3]) < 75000]
        near = [q for q in near if q[0] < 110]
        if near:
            g = groups[min(near)[1]]
        else:
            g = {'x': x, 'z': z, 'n': 0, 'm': []}
            groups.append(g)
        g['m'].append(m)
        g['n'] += len(m[3])
    print('участков', len(groups))

    # что на карте уже не рисуем: маска накрытой земли, клетка 1 м
    x0, z0 = math.floor(min(m[3][:, :, 0].min() for m in inside)) - 5, math.floor(min(m[3][:, :, 2].min() for m in inside)) - 5
    w, d = math.ceil(max(m[3][:, :, 0].max() for m in inside)) - x0 + 5, math.ceil(max(m[3][:, :, 2].max() for m in inside)) - z0 + 5
    mask = np.zeros((d, w), 'u1')
    for m in inside:
        p = m[3]
        n = np.cross(p[:, 1] - p[:, 0], p[:, 2] - p[:, 0])[:, 1]
        for t in p[(n > 1.0) & (p[:, :, 1].min(axis=1) > 2.2)][:, :, [0, 2]]:
            cv2.fillConvexPoly(mask, np.round(t - (x0, z0)).astype(int), 1)

    def covered(ring):
        q = np.round(ring - np.array((x0, z0))).astype(int)
        a, b = np.maximum(q.min(axis=0), 0), np.minimum(q.max(axis=0) + 1, (w, d))
        if (b <= a).any():
            return 0
        own = np.zeros((b - a)[::-1], 'u1')
        cv2.fillPoly(own, [q - a], 1)
        return (own & mask[a[1]:b[1], a[0]:b[0]]).sum() / max(1, own.sum())

    gone = 0
    for b in data['buildings']:
        ring = np.cumsum(np.array(b[1]).reshape(-1, 2), axis=0) / 2
        if b[0] and covered(ring) > 0.45:
            was, b[0] = b[0], 0
            b[2:] = [9, was]  # занято чужой моделью: площади вокруг известных зданий её не считают своей
            gone += 1
    raw = (CITY / 'houses.bin').read_bytes()
    n = int(np.frombuffer(raw, '<u4', 1)[0])
    cols, at = [], 4
    for t in ('<i2', '<i2', 'u1', 'u1', 'u1', 'u1'):
        cols.append(np.frombuffer(raw, t, n, at))
        at += cols[-1].nbytes
    keep = np.ones(n, bool)
    hx, hz = cols[0] / 2, cols[1] / 2
    for i in np.flatnonzero((hx > x0) & (hx < x0 + w) & (hz > z0) & (hz < z0 + d)):
        a, p, q = cols[4][i] * math.pi / 256, cols[2][i] / 8, cols[3][i] / 8
        c, s = math.cos(a), math.sin(a)
        ring = np.array([(hx[i] + c * u - s * v, hz[i] + s * u + c * v) for u, v in ((-p, -q), (p, -q), (p, q), (-p, q))])
        if covered(ring) > 0.45:
            keep[i] = False
            steps = np.round(ring * 2).astype(int)
            data['buildings'].append([0, np.diff(steps, axis=0, prepend=[[0, 0]]).ravel().tolist(), 9, int(cols[5][i]) & 31])  # стены не рисуем, но сквозь дом не проехать
    (CITY / 'houses.bin').write_bytes(np.array([keep.sum()], '<u4').tobytes() + b''.join(c[keep].tobytes() for c in cols))

    # известные здания игры, на месте которых теперь стоит модель отсюда
    outlines = json.loads((Path(__file__).parent / 'landmarks.json').read_text())
    for name in ('homes', 'schools'):
        for known, parts in json.loads((Path(__file__).parent / f'{name}.json').read_text()).items():
            outlines.setdefault(known, parts)
    swapped, part = [], {}
    for known, x, z in data['marks']:
        ring = outlines.get(known)
        if not ring:
            continue
        rings = [ring] if isinstance(ring[0][0], (int, float)) and isinstance(ring[0][1], (int, float)) else [r[-1] for r in ring]
        sizes = [cv2.contourArea(np.array(r, 'f4')) for r in rings]
        part[known] = round(sum(float(covered(np.array(r) + (x, z))) * s for r, s in zip(rings, sizes)) / max(1, sum(sizes)), 2)
        if part[known] > 0.35:
            swapped.append(known)
    swapped += ['circus', 'monument']  # у них круглые модели без контура
    print({k: v for k, v in part.items() if 0.02 < v <= 0.8}, 'без контура', [m[0] for m in data['marks'] if m[0] not in part])
    blocks, notes = [], defaultdict(list)
    for i, g in enumerate(groups):
        lows = np.concatenate([m[3] for m in g['m']])
        cx, cz = (float(lows[:, :, k].min() + lows[:, :, k].max()) / 2 for k in (0, 2))
        reach = float(np.hypot(lows[:, :, 0] - cx, lows[:, :, 2] - cz).max())
        head, body = [], []
        for name, title, src, p, look in g['m']:
            notes[i].append(title)
            for c in np.unique(look, axis=0):
                t = p[(look == c).all(axis=1)] - np.array((cx, 0, cz), 'f4')
                head.append([len(t), *map(int, c)])
                body.append(t.astype('<f4').tobytes())
        (OUT / f'b{i}.json').write_text(json.dumps(head))
        (OUT / f'b{i}.bin').write_bytes(b''.join(body))
        blocks.append([round(cx, 1), round(cz, 1), round(reach), round(float(lows[:, :, 1].max()))])
    data['blocks'] = {'at': blocks, 'instead': sorted(swapped)}
    (CITY / 'map.json').write_text(json.dumps(data, ensure_ascii=False, separators=(',', ':')))
    (OUT / 'names.json').write_text(json.dumps(notes, ensure_ascii=False, indent=0))
    print('убрано домов', gone, 'и', int((~keep).sum()), 'вместо известных', len(swapped), sorted(swapped))


if __name__ == '__main__':
    main()
