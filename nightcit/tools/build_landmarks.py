"""Известные здания Алматы, часть 1. Запуск: python tools/build_landmarks.py <папка> [названия] (нужен bpy), потом сжать:
node tools/pack_models.mjs --each <папка> public/models/landmarks
Контуры и места настоящие — из открытых данных (tools/landmarks.json, его пишет build_almaty.py),
объёмы и фасады сделаны по общему облику зданий."""
import math
import random

import bpy  # noqa: F401  (подключает mathutils)

from kit3d import ball, lathe, rbox, tube
from landmark_kit import block, cap, columns, dome, finish, gable, grow, onion, outline, oval, quad, rect, row, slab, steps

# ---------- Дворец Республики: стеклянный зал под тяжёлой нависающей крышей ----------
ring = outline('palace')
low = grow(ring, -13)
block(low, 1.5, 15, 'lm_white', 'lm_curtain', 6.6, 3.4, 0.86, 0.86, ('lm_white', 0.5), 0.8, roof='lm_white', parapet=0)
steps(-64, -46, 64, 46, 5, 1.5)
under, over = grow(ring, -10), grow(ring, 1)
for (z0, r0), (z1, r1), m in (((14.6, under), (18, over), 'lm_sand'), ((18, over), (23.5, over), 'lm_gold'), ((23.5, over), (24.4, grow(ring, -1)), 'lm_white')):
    for i in range(4):
        j = (i + 1) % 4
        quad(m, (*r0[i], z0), (*r0[j], z0), (*r1[j], z1), (*r1[i], z1))
for i in range(4):  # ламели на карнизе
    a, b = over[i], over[(i + 1) % 4]
    long = math.hypot(b[0] - a[0], b[1] - a[1])
    nx, ny = (b[1] - a[1]) / long, -(b[0] - a[0]) / long
    for k in range(int(long / 2)):
        t = (k + 0.5) / int(long / 2)
        rbox('lm_sand', (0.5, 0.5, 5.3), (a[0] + (b[0] - a[0]) * t + nx * 0.2, a[1] + (b[1] - a[1]) * t + ny * 0.2, 20.8), 0.0)
cap('lm_snow', grow(ring, -1), 24.4)
columns([p for i in range(4) for p in row(*grow(ring, -5)[i], *grow(ring, -5)[(i + 1) % 4], 8)[:-1]], 1.5, 16.5, 0.7, capital=False)
finish('lm_palace')

# ---------- вокзал Алматы-2 ----------
ring = outline('station')
block(ring, 0, 13, 'lm_beige', 'lm_window', 6, 4.2, 0.42, 0.66, ('lm_white', 0.8), 0.45, cornice='lm_white')
block(rect(-22, -14, 26, 12), 13, 23, 'lm_beige', 'lm_window', 9, 5, 0.42, 0.7, ('lm_white', 1.0), 0.6, cornice='lm_white')
y = min(p[1] for p in ring if -22 < p[0] < 30)
columns(row(-18, y - 3, 22, y - 3, 8), 0.8, 14, 0.95)
slab('lm_white', -21, y - 5, 25, y + 2, 14, 16.4)
gable('lm_beige', -21, 25, y - 5, 16.4, 5.4, 7)
slab('lm_granite', -24, y - 7, 28, y + 2, 0, 0.8)
tube('lm_gold', [(2, 0, 23.8), (2, 0, 38)], (0.5, 0.06), 8, 1)
finish('lm_station')

# ---------- театр имени Ауэзова: белый куб с высоким порталом ----------
ring = outline('auezov')
block(ring, 0, 12, 'lm_white', 'lm_window', 5.6, 4.6, 0.5, 0.6, ('lm_white', 0.9), 0.8, cornice='lm_sand')
block(grow(ring, -7), 12, 27, 'lm_white', None, cornice='lm_sand')
y0, y1 = min(p[1] for p in ring), max(p[1] for p in ring)
slab('lm_white', -30, y1 - 6, 30, y1 + 6, 17, 27)
slab('lm_sand', -30.4, y1 + 5.6, 30.4, y1 + 6.4, 17.6, 18.6)
for i in range(13):
    x = -29 + i * 58 / 12
    rbox('lm_white', (0.7, 1.4, 16.2), (x, y1 + 5, 8.9), 0.0)
for i in range(10):  # узор «қошқар мүйіз» по фризу
    x = -26 + i * 52 / 9
    for s in (-1, 1):
        tube('lm_gold', [(x, y1 + 6.1, 20), (x + s * 0.9, y1 + 6.1, 22.6), (x + s * 1.9, y1 + 6.1, 22.8), (x + s * 1.8, y1 + 6.1, 21.6), (x + s * 1.2, y1 + 6.1, 21.8)], 0.16, 5, 3)
steps(-34, y1 - 2, 34, y1 + 13, 5, 1.0)
finish('lm_auezov')

# ---------- цирк: круглый шатёр ----------
block(oval(31, 31, 2, 48), 0, 9, 'lm_white', 'lm_curtain', 8, 4, 0.72, 0.8, ('lm_white', 0.8), 1.4, cornice='lm_gold')
block(oval(24, 24, 2, 48), 9, 15, 'lm_white', 'lm_window', 6, 3.2, 0.5, 0.5, ('lm_white', 0.5), 0.6, parapet=0)
lathe('lm_white', [(26.5, 15), (26.5, 16.4), (20, 20.5), (11, 25), (5, 27.6), (5, 30)], (0, 0, 0), 48)
for i in range(24):
    a = i / 24 * 2 * math.pi
    tube('lm_gold' if i % 2 else 'lm_red', [(math.cos(a) * r, math.sin(a) * r, z) for r, z in ((26.6, 16.6), (20, 20.8), (11, 25.3), (5, 27.9))], 0.4, 5, 1)
lathe('lm_gold', [(5.2, 30), (3, 32), (0.6, 33.4), (0.25, 38)], (0, 0, 0), 24)
finish('lm_circus')

# ---------- Монумент Независимости: стела с крылатым барсом ----------
for r, z in ((7, 0.5), (6, 1.0), (5, 1.5)):
    lathe('lm_granite', [(r, z - 0.5), (r, z), (0, z)], (0, 0, 0), 32)
rbox('lm_granite', (4, 4, 3.2), (0, 0, 3.1), 0.1)
lathe('lm_sand', [(1.5, 4.7), (1.3, 5.4), (0.95, 23), (1.35, 23.6), (1.35, 24.2), (0, 24.2)], (0, 0, 0), 12)
ball('lm_gold', 0.9, (0, 0, 25.3), (0.55, 1.5, 0.62), 3)
ball('lm_gold', 0.42, (0, -1.5, 25.8), (0.9, 1.1, 0.95), 2)
for s in (-1, 1):
    for y in (-0.9, 0.9):
        tube('lm_gold', [(s * 0.3, y, 25.1), (s * 0.32, y - 0.15, 24.6), (s * 0.32, y - 0.1, 24.2)], (0.17, 0.12), 8, 2)
    tube('lm_gold', [(s * 0.3, -0.2, 25.6), (s * 1.0, 0.2, 26.7), (s * 1.5, 0.9, 27.6)], (0.3, 0.05), 8, 3)
tube('lm_gold', [(0, 1.2, 25.4), (0, 2.0, 25.6), (0, 2.3, 26.4)], (0.12, 0.05), 8, 3)
tube('lm_gold', [(0, 0, 25.8), (0, 0, 26.8)], (0.32, 0.2), 10, 2)
ball('lm_gold', 0.24, (0, 0, 27.05), (1, 1, 1.1), 2)
lathe('lm_gold', [(0.26, 27.1), (0.03, 28.2)], (0, 0, 0), 12)
finish('lm_monument')
