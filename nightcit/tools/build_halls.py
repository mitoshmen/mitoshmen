"""Пять залов, в которые можно зайти с улицы: лаунж, мейрамхана, Каспий, Freedom, фитнес.
  HAVEN=/папка/zuujis-cc0 MOVES=/папка/3d-exercise-library FONT=/Montserrat.ttf python tools/build_halls.py папка lounge
На выходе зал .glb, карта света, панорама отражений и .json: стены, места, люди. Сжатие — tools/pack_halls.sh
Мебель, люстры, посуда, дерево и плитка — Poly Haven (CC0). Тренажёры и движения — 3D Exercise Library (в играх можно, отдельно не раздавать)."""
import math
import os
import random
import sys
from pathlib import Path

import hall_kit as h
from hall_kit import CELLS, PLAN, around, at, lamp, mat, person, plane, put, seat, solid, strip, tiled, use, words
from kit3d import ball, horns, lathe, rbox, ribbon, tube
import bpy
import bmesh
import numpy as np
from mathutils import Matrix, Vector

OUT = Path(sys.argv[1]) if len(sys.argv) > 1 else Path('.')
WHITE, BLACK = 0xf2f4f6, 0x1d1f24


def look(g=0, outfit=1, hair=0, hc=0, skin=1, color=BLACK):
    return dict(g=g, outfit=outfit, hair=hair, hairColor=hc, skin=skin, color=color)


# ---------- мелочи ----------
def tone(color, amount=1.0, keep=1.0):
    """Перекраска ткани: светлота остаётся, цвет новый."""
    c = np.array(color)
    def paint(a):
        g = a.mean(-1, keepdims=True)
        new = np.clip(g / max(1e-3, g.mean()), 0, 2.2) * c
        return a * (1 - amount) * keep + new * amount
    return paint


def cylinder(m, x, y, z, r, tall, seg=20, r2=None):
    return lathe(m, [(r, 0), (r2 or r, tall)], (x, y, z), seg)


def rod(m, a, b, r, seg=8):
    return tube(m, [a, b], r, seg, 1)


def table_top(m, x, y, z, r, thick=0.03, seg=36):
    lathe(m, [(0, 0), (r - 0.01, 0), (r, 0.008), (r, thick - 0.008), (r - 0.01, thick), (0, thick)], (x, y, z), seg, caps=False)


def drape(m, x0, x1, y, z0, z1, waves=6, deep=0.05, turn=0, center=(0, 0)):
    n = waves * 6
    bm = bmesh.new()
    rows = []
    for z, k in ((z1, 0.6), (z0 + (z1 - z0) * 0.66, 0.9), (z0 + (z1 - z0) * 0.33, 1), (z0, 1.15)):
        rows.append([bm.verts.new((x0 + (x1 - x0) * i / n, y + math.sin(i / 6 * 2 * math.pi) * deep * k, z)) for i in range(n + 1)])
    for a, b in zip(rows, rows[1:]):
        for i in range(n):
            bm.faces.new((a[i], a[i + 1], b[i + 1], b[i]))
    from kit3d import obj_from
    o = obj_from(bm, m)
    if turn:
        o.data.transform(Matrix.Translation((*center, 0)) @ Matrix.Rotation(math.radians(turn), 4, 'Z'))
    return o


def leaf(m, base, way, long, wide, bend=0.35):
    way = Vector(way).normalized()
    side = way.cross(Vector((0, 0, 1)))
    side = side.normalized() if side.length > 0.01 else Vector((1, 0, 0))
    bm, rows, base = bmesh.new(), [], Vector(base)
    for t, w in ((0, 0.1), (0.3, 0.85), (0.62, 0.9), (1, 0.02)):
        c = base + way * long * t - Vector((0, 0, bend * long * t * t))
        rows.append([bm.verts.new(c - side * wide * w), bm.verts.new(c + Vector((0, 0, wide * 0.25 * w))), bm.verts.new(c + side * wide * w)])
    for a, b in zip(rows, rows[1:]):
        for i in (0, 1):
            bm.faces.new((a[i], a[i + 1], b[i + 1], b[i]))
    from kit3d import obj_from
    return obj_from(bm, m)


def plant(x, y, tall=1.7, pot='pot', leaves=70, wide=0.42):
    lathe(pot, [(0.15, 0), (0.21, 0.36), (0.19, 0.36), (0.18, 0.3), (0, 0.3)], (x, y, 0), 20)
    for k in range(3):
        a = k * 2.1
        tube('bark', [(x, y, 0.28), (x + math.cos(a) * 0.06, y + math.sin(a) * 0.06, tall * 0.5), (x + math.cos(a) * wide * 0.4, y + math.sin(a) * wide * 0.4, tall * 0.88)], (0.018, 0.007), 6, 3)
    for i in range(leaves):
        t, a = random.uniform(0.34, 1), random.uniform(0, 6.28)
        r = wide * random.uniform(0.15, 0.8) * math.sin(math.pi * min(1, 0.28 + (1 - t) * 1.2)) + 0.04
        leaf(random.choice(('leaf', 'leaf', 'leaf_b')), (x + math.cos(a) * r, y + math.sin(a) * r, tall * t), (math.cos(a), math.sin(a), random.uniform(-0.1, 0.8)), random.uniform(0.18, 0.3), 0.055, 0.5)
    around(x, y, 0.4, 0.4, 1.2)


def greens():
    for n, c in (('leaf', (54, 98, 52)), ('leaf_b', (92, 134, 66)), ('bark', (98, 74, 52)), ('pot', (222, 220, 214))):
        mat(n, c)


def door(w=1.7, tall=2.45, frame='dark'):
    """Стеклянный вход в южной стене."""
    for s in (-1, 1):
        rbox(frame, (0.07, 0.12, tall), (s * w / 2, -0.03, tall / 2), 0.004)
        rbox('steel', (0.025, 0.04, 0.9), (s * 0.12, 0.05, 1.15), 0.008)
        rbox(frame, (0.05, 0.06, tall), (s * 0.03, -0.03, tall / 2), 0.004)
    rbox(frame, (w + 0.07, 0.12, 0.07), (0, -0.03, tall), 0.004)
    plane('glass', (w / 2, -0.03, 0.02), (-w, 0, 0), (0, 0, tall))
    plane('screen_view', (w / 2 + 0.7, -0.45, 0), (-w - 1.4, 0, 0), (0, 0, tall + 0.1))
    rbox('mat', (w - 0.1, 0.9, 0.012), (0, 0.55, 0.006), 0.003)


def window(side, at_, wide, z0, z1, frame='dark', parts=3):
    """Окно от at_ вдоль стены (числа как у holes в room)."""
    w, d = PLAN['size']
    m = dict(s=Matrix.Translation((w / 2 - at_ - wide / 2, 0, 0)) @ Matrix.Rotation(math.pi, 4, 'Z'), w=Matrix.Translation((-w / 2, at_ + wide / 2, 0)) @ Matrix.Rotation(math.pi / 2, 4, 'Z'),
             e=Matrix.Translation((w / 2, d - at_ - wide / 2, 0)) @ Matrix.Rotation(-math.pi / 2, 4, 'Z'), n=Matrix.Translation((-w / 2 + at_ + wide / 2, d, 0)))[side]
    n, p = len(h.PARTS), len(h.PLANES)
    for i in range(parts + 1):
        rbox(frame, (0.07, 0.12, z1 - z0), (-wide / 2 + wide * i / parts, 0.04, (z0 + z1) / 2), 0.004)
    for z in (z0, z1):
        rbox(frame, (wide + 0.07, 0.14, 0.07), (0, 0.04, z), 0.004)
    plane('glass', (-wide / 2, 0.05, z0), (wide, 0, 0), (0, 0, z1 - z0))
    plane('screen_view', (-wide / 2 - 0.9, 0.45, z0 - 0.1), (wide + 1.8, 0, 0), (0, 0, z1 - z0 + 0.2))
    for o in h.PARTS[n:] + h.PLANES[p:]:
        o.data.transform(m)


def basics(street=(150, 170, 205)):
    mat('steel', (196, 200, 206), 'metal')
    mat('glass', (200, 220, 226), 'glass', alpha=0.12)
    mat('glow_street', (40, 52, 84), 'glow', glow=0.6)
    mat('screen_view', (60, 74, 110), 'screen', glow=0.35)


# ==================== лаунж-бар ====================
def lounge():
    h.fresh('lounge', (16, 12), 3.5)
    basics()
    greens()
    for n, c in (('dark', (30, 28, 30)), ('mat', (34, 32, 32)), ('green', (22, 58, 50)), ('green_d', (16, 42, 37)), ('ceiling', (30, 29, 32)), ('black', (20, 20, 22)), ('marble', (226, 222, 216)), ('vein', (150, 142, 134)), ('tobacco', (96, 62, 38)), ('book_r', (120, 40, 36)), ('book_b', (40, 62, 84)),
                 ('book_s', (190, 176, 150)), ('book_g', (52, 78, 58)), ('ice', (214, 232, 238)), ('mint', (90, 160, 84)), ('candle', (240, 230, 208)), ('amber', (150, 76, 22)), ('wine', (52, 16, 24)), ('bottle_g', (30, 62, 40)), ('label', (228, 220, 200)), ('canvas', (200, 178, 138)), ('ochre', (172, 104, 42)), ('rug', (96, 52, 40)), ('rug_b', (62, 34, 34)), ('smoke', (92, 58, 34))):
        mat(n, c)
    mat('brass', (206, 160, 88), 'metal')
    mat('chrome', (210, 214, 220), 'metal')
    mat('glow_shelf', (255, 176, 92), 'glow', glow=3.2)
    mat('glow_strip', (255, 150, 70), 'glow', glow=5)
    mat('glow_neon', (255, 92, 120), 'glow', glow=6)
    mat('glow_bulb', (255, 214, 150), 'glow', glow=9)
    mat('glow_fire', (255, 128, 40), 'glow', glow=7)
    tiled('floor', 'textures-wood-3', 'wood_floor', 2.2, (0.62, 0.5, 0.42), 0.8)
    tiled('slats', 'textures-wood-3', 'synthetic_wood', 0.9, (0.9, 0.72, 0.58), 0.85)
    tiled('walnut', 'textures-wood-3', 'smoke_speckled_veneer', 1.4, (1.2, 1, 0.88), 1.0)
    h.furniture(('sofa_02', 'furniture', 1900), ('mid_century_lounge_chair', 'furniture', 1900), ('coffee_table_round_01', 'furniture', 900), ('modern_arm_chair_01', 'furniture', 1500), ('side_table_tall_01', 'furniture', 700),
                ('wine_bottles_01', 'food-and-kitchen', 5200), ('horse_statue_01', 'decor-and-art', 1500), ('brass_vase_03', 'decor-and-art', 700), ('modern_wooden_cabinet', 'furniture', 2400))
    W, D, H = 8, 12, 3.5
    h.room('floor', dict(s='green', n='walnut', w='green', e='green'), 'ceiling', [('s', 7.15, 8.85, 0, 2.45), ('e', 2.2, 5.6, 0.3, 2.9), ('e', 7.0, 10.4, 0.3, 2.9)], 'dark', (0.95, 'walnut'))
    door()
    for a in (2.2, 7.0):
        window('e', a, 3.4, 0.3, 2.9, parts=2)
        for s in (0, 3.4):
            drape('green_d', -0.42, 0.42, 0, 0.06, 3.15, 4, 0.06, -90, (W - 0.16, D - a - s))
        rod('brass', (W - 0.16, D - a + 0.55, 3.18), (W - 0.16, D - a - 3.95, 3.18), 0.016)
    # молдинги на стенах
    for x, y0, y1, turn in ((-W + 0.012, 0.6, 5.2, 0), (-W + 0.012, 5.6, 9.2, 0)):
        for z in (1.15, 3.05):
            rbox('green_d', (0.02, y1 - y0, 0.04), (x, (y0 + y1) / 2, z), 0.005)
        for y in (y0, y1):
            rbox('green_d', (0.02, 0.04, 1.94), (x, y, 2.1), 0.005)
    # бар: стена с подсветкой, стойка, стулья
    for k in range(4):
        x = -4.5 + k * 3 - 0.0
        plane('slats', (x - 1.5, D - 0.06, 0), (0.42, 0, 0), (0, 0, H))
    rbox('black', (12.4, 0.5, 0.95), (0, D - 0.3, 0.475), 0.01)
    rbox('marble', (12.4, 0.55, 0.04), (0, D - 0.3, 0.97), 0.008)
    for k in range(3):
        x = -3 + k * 3
        plane('glow_shelf', (x - 1.06, D - 0.1, 1.12), (2.12, 0, 0), (0, 0, 1.85))
        for s in (-1, 1):
            rbox('dark', (0.05, 0.34, 1.95), (x + s * 1.08, D - 0.2, 2.02), 0.004)
        for i, z in enumerate((1.4, 1.86, 2.32, 2.78)):
            rbox('dark', (2.12, 0.28, 0.03), (x, D - 0.23, z), 0.003)
        for z in (1.0, 1.415, 1.875, 2.335):
            u = x - 0.96
            while u < x + 0.98:
                m = random.choice(('amber', 'wine', 'bottle_g', 'ice', 'ochre', 'black'))
                r, t = random.uniform(0.032, 0.044), random.uniform(0.17, 0.22)
                lathe(m, [(r, 0), (r, t), (0.013, t + 0.05), (0.013, t + 0.11)], (u, D - 0.24, z), 8)
                lathe('label', [(r + 0.001, t * 0.25), (r + 0.001, t * 0.72)], (u, D - 0.24, z), 8, caps=False)
                u += random.uniform(0.1, 0.15)
        strip(x, D - 0.75, 2.2, 2, 1.6, 40, (255, 170, 90), to=(x, D - 3, 1.2))
    y = D - 2.35
    plane('slats', (-4.6, y - 0.32, 0.12), (9.2, 0, 0), (0, 0, 0.92))
    for s in (-1, 1):
        plane('slats', (s * 4.6, y - 0.32 * s, 0.12), (0, 0.64 * s, 0), (0, 0, 0.92))
    plane('black', (4.6, y + 0.32, 0), (-9.2, 0, 0), (0, 0, 1.04))
    rbox('black', (9.1, 0.56, 0.12), (0, y, 0.06), 0.004)
    rbox('marble', (9.5, 0.82, 0.05), (0, y - 0.04, 1.075), 0.012)
    rbox('glow_strip', (9.1, 0.012, 0.02), (0, y - 0.35, 1.02), 0.002)
    strip(0, y - 0.46, 1.0, 9, 0.1, 22, (255, 150, 74), to=(0, y - 1.0, 0))
    rod('brass', (-4.6, y - 0.52, 0.2), (4.6, y - 0.52, 0.2), 0.022)
    for k in range(7):
        x = -4.2 + k * 1.4
        rod('brass', (x, y - 0.52, 0.2), (x, y - 0.32, 0.2), 0.014)
        with at(x + 0.15, y - 0.95):
            table_top('green_d', 0, 0, 0.71, 0.2, 0.09, 24)
            lathe('green_d', [(0.2, 0), (0.215, 0.16), (0.2, 0.17), (0.185, 0.02)], (0, 0, 0.78), 24, caps=False)
            rod('brass', (0, 0, 0.02), (0, 0, 0.72), 0.026)
            table_top('brass', 0, 0, 0, 0.2, 0.02, 24)
            lathe('brass', [(0.15, 0), (0.16, 0.01), (0.15, 0.02)], (0, 0, 0.28), 20, caps=False)
        seat(x + 0.15, y - 0.95, 180, 0.26)
    for k in range(5):
        x = -3.6 + k * 1.8
        rod('dark', (x, y - 0.05, 2.15), (x, y - 0.05, H), 0.006, 5)
        lathe('brass', [(0.02, 0.2), (0.07, 0.17), (0.17, 0), (0.165, 0), (0.06, 0.16)], (x, y - 0.05, 1.98), 20, caps=False)
        ball('glow_bulb', 0.05, (x, y - 0.05, 2.03))
        lamp(x, y - 0.05, 1.99, 30, 0.2, (255, 205, 140))
    for x, m, t in ((-2.4, 'amber', 0.1), (-1.0, 'ice', 0.12), (0.7, 'mint', 0.14), (2.9, 'amber', 0.09)):  # стаканы на стойке
        lathe(m, [(0.032, 0.004), (0.037, t * 0.75)], (x, y - 0.18, 1.1), 14)
        lathe('ice', [(0.034, 0), (0.04, t)], (x, y - 0.18, 1.1), 14, caps=False)
    put('brass_vase_03', 3.9, y, 0, 1.1, 1.3)
    around(0, y, 9.5, 0.9, 1.15)
    solid(-6.3, D - 0.6, 6.3, D, 9)
    # диваны у западной стены
    for i, yy in enumerate((1.9, 5.0)):
        put('sofa_02', -W + 0.62, yy, 90, size=1.12)
        put('coffee_table_round_01', -W + 1.95, yy, 0, size=0.82)
        put('mid_century_lounge_chair', -W + 3.15, yy - 0.75, -64, size=0.92)
        put('mid_century_lounge_chair', -W + 3.15, yy + 0.75, -116, size=0.92)
        around(-W + 0.55, yy, 0.8, 2.1, 0.85)
        around(-W + 1.95, yy, 0.95, 0.95, 0.42)
        for s in (-0.45, 0.45):
            seat(-W + 0.85, yy + s, 90)
        seat(-W + 3.05, yy - 0.75, -64)
        seat(-W + 3.05, yy + 0.75, -116)
        hookah(-W + 1.75, yy + 0.05, 0.4)
        tray(-W + 2.15, yy - 0.12, 0.41)
        with at(-W + 0.03, yy, 90):  # картина над диваном
            frame_art(0, 0, 2.05, 1.5, 0.95)
        for s in (-1.35, 1.35):
            sconce(-W + 0.05, yy + s, 1.95, 90)
    # камин и кресла у восточной стены
    with at(W - 0.02, 6, -90):
        rbox('black', (1.9, 0.4, 3.45), (0, -0.2, 1.73), 0.01)
        rbox('marble', (2.0, 0.46, 0.06), (0, -0.23, 0.42), 0.008)
        plane('glow_fire', (-0.62, -0.402, 0.62), (1.24, 0, 0), (0, 0, 0.05))
        rbox('dark', (1.5, 0.03, 0.05), (0, -0.41, 1.02), 0.004)
        rbox('dark', (1.5, 0.03, 0.05), (0, -0.41, 0.56), 0.004)
        for i in range(13):
            u = -0.6 + i * 0.1
            t = 0.12 + 0.13 * abs(math.sin(i * 1.7))
            lathe('glow_fire', [(0.035, 0), (0.05, t * 0.35), (0.02, t * 0.8), (0.0, t)], (u, -0.43, 0.6), 6)
        words('NIGHT LOUNGE', 0.22, (0, -0.42, 2.3), 'glow_neon', depth=0.008)
    lamp(W - 0.9, 6, 0.8, 26, 0.5, (255, 130, 50), to=(W - 4, 6, 0.6))
    lamp(W - 0.7, 6, 2.3, 14, 0.8, (255, 90, 120), to=(W - 4, 6, 1.8))
    solid(W - 0.46, 5, W, 7, 9)
    for yy, t in ((2.4, 1), (9.0, -1)):
        put('modern_arm_chair_01', W - 1.25, yy - 0.85, -55 if t > 0 else -60, size=0.95)
        put('modern_arm_chair_01', W - 1.25, yy + 0.85, -125 if t > 0 else -120, size=0.95)
        put('side_table_tall_01', W - 1.0, yy, 0, size=0.85)
        around(W - 1.0, yy, 0.3, 0.3, 0.6)
        seat(W - 1.3, yy - 0.85, -55)
        seat(W - 1.3, yy + 0.85, -125)
        lathe('ice', [(0.03, 0), (0.036, 0.1)], (W - 1.0, yy + 0.04, 0.65), 12)
    # середина: диваны лицом друг к другу, столики, ковры, перегородка с зеленью
    for x in (-1.5, 2.5):
        rbox('rug', (3.3, 3.7, 0.014), (x, 4.0, 0.007), 0.004)
        rbox('rug_b', (3.0, 3.4, 0.016), (x, 4.0, 0.008), 0.002)
        for t in (0, 180):
            s = 1 if t == 0 else -1
            put('sofa_02', x, 4.0 + s * 1.4, t, size=1.1)
            around(x, 4.0 + s * 1.45, 1.95, 0.72, 0.85)
            for u in (-0.45, 0.45):
                seat(x + u, 4.0 + s * 1.18, t)
        put('coffee_table_round_01', x, 4.0, 30, size=0.84)
        around(x, 4.0, 1.0, 1.0, 0.42)
        hookah(x - 0.16, 4.1, 0.41)
        tray(x + 0.24, 3.86, 0.415, 0.15)
        lathe('candle', [(0.03, 0), (0.03, 0.06)], (x + 0.1, 4.28, 0.41), 12)
        lathe('ice', [(0.036, 0), (0.042, 0.075)], (x + 0.1, 4.28, 0.41), 12, caps=False)
        ball('glow_bulb', 0.01, (x + 0.1, 4.28, 0.49), (1, 1, 1.8), 1)
        for u in (-0.55, 0.55):
            rod('dark', (x + u, 4.0, 2.2), (x + u, 4.0, H - 0.4), 0.006, 5)
            lathe('smoke', [(0.02, 0.26), (0.12, 0.2), (0.17, 0.1), (0.12, 0.01), (0.1, 0)], (x + u, 4.0, 1.94), 20, caps=False)
            ball('glow_bulb', 0.045, (x + u, 4.0, 2.06))
            lamp(x + u, 4.0, 1.93, 30, 0.2, (255, 206, 146))
    rbox('dark', (0.4, 3.0, 0.62), (0.5, 4.0, 0.31), 0.01)
    around(0.5, 4.0, 0.4, 3.0, 1.1)
    for i in range(16):
        y = 2.65 + i * 0.18
        for k in range(5):
            a = random.uniform(0, 6.28)
            leaf(random.choice(('leaf', 'leaf_b')), (0.5, y, 0.6), (math.cos(a) * 0.5, math.sin(a) * 0.5, 1), random.uniform(0.3, 0.55), 0.03, 0.25)
    for x, yy in ((-6.4, 7.35), (5.9, 7.6)):
        table_top('marble', x, yy, 1.03, 0.34, 0.03)
        rod('brass', (x, yy, 0.02), (x, yy, 1.03), 0.03)
        table_top('brass', x, yy, 0, 0.24, 0.02, 24)
        tray(x - 0.08, yy - 0.05, 1.06, 0.12)
        around(x, yy, 0.55, 0.55, 1.06)
        lamp(x, yy, 3.3, 40, 0.25, (255, 205, 150))
    # потолок: реечный остров со скрытым светом
    rbox('dark', (9.6, 5.4, 0.1), (-0.6, 4.1, H - 0.28), 0.01)
    for i in range(24):
        rbox('tobacco', (0.09, 5.2, 0.09), (-5.2 + i * 0.4, 4.1, H - 0.37), 0.004)
    for yy in (1.36, 6.84):
        rbox('glow_strip', (9.6, 0.03, 0.05), (-0.6, yy, H - 0.2), 0.003)
        strip(-0.6, yy + (0.2 if yy > 3 else -0.2), H - 0.18, 9.4, 0.2, 60, (255, 160, 90), to=(-0.6, yy + (1.2 if yy > 3 else -1.2), H + 0.6))
    put('modern_wooden_cabinet', -4.6, 0.42, 180, size=0.85)
    around(-4.6, 0.42, 2.1, 0.6, 0.7)
    put('horse_statue_01', -4.0, 0.42, 200, 0.58, tall=0.42)
    put('brass_vase_03', -5.2, 0.42, 0, 0.58, 1.4)
    with at(-4.6, 0.02, 180):
        frame_art(0, 0, 1.95, 1.7, 1.0)
    lamp(-4.6, 1.3, 3.2, 28, 0.2, (255, 205, 150), to=(-4.6, 0.1, 1.6))
    plant(-W + 0.55, 7.6, 1.9)
    plant(-2.2, 0.55, 1.8)
    plant(4.4, 0.6, 2.0)
    plant(W - 0.6, 11.2, 1.7)
    for yy in (1.9, 5.0):
        lamp(-W + 1.9, yy, 3.2, 95, 0.3, (255, 200, 140))
    PLAN['lane'] = [[-5.4, 8.2], [-3.9, 7.4], [-3.8, 1.6], [0.5, 1.5], [4.7, 1.6], [4.7, 7.2], [0.5, 7.4]]
    PLAN['tap'] = [-5.6, 9.4]
    person('Бармен Тимур', look(color=BLACK), [-0.9, D - 1.25])
    person('Бармен Алия', look(1, 1, 2, 0, 0, 0x16302a), [2.6, D - 1.25])
    person('Гостья', look(1, 1, 0, 1, 0, 0xa8324a), 8, 0, True)
    person('Гость', look(0, 0, 2, 0, 1, 0x2c4a6e), 9, 0, True)
    person('Гость', look(0, 1, 1, 0, 1, 0x3a3d46), 1, 0, True)
    person('Гостья', look(1, 0, 2, 2, 1, 0xd8d2c8), 13, 0, True)
    person('Гость', look(0, 0, 0, 0, 2, 0x5a2f2a), 19, 0, True)
    person('Гостья', look(1, 1, 1, 0, 1, 0x23242c), 22, 0, True)
    person('Гость', look(0, 1, 0, 0, 1, 0x4a5a6e), 24, 0, True)
    PLAN['waiter'] = ['Официант Санжар', look(color=0xe9e5dc)]
    use('menu', 0, 7, 99)
    return dict(eye=(0, 5, 1.7), sky=(0.012, 0.011, 0.016))


def hookah(x, y, z):
    lathe('green', [(0.05, 0), (0.1, 0.04), (0.105, 0.1), (0.05, 0.19), (0.03, 0.24)], (x, y, z), 20)
    lathe('brass', [(0.03, 0.24), (0.034, 0.27), (0.014, 0.3), (0.014, 0.42), (0.03, 0.45), (0.014, 0.48), (0.014, 0.6), (0.07, 0.62), (0.075, 0.63), (0.02, 0.635)], (x, y, z), 16)
    lathe('tobacco', [(0.02, 0.63), (0.036, 0.69), (0.03, 0.7)], (x, y, z), 14)
    ball('glow_fire', 0.012, (x + 0.01, y, z + 0.705), sub=1)
    tube('black', [(x + 0.03, y, z + 0.3), (x + 0.2, y + 0.05, z + 0.22), (x + 0.3, y - 0.16, z + 0.02), (x + 0.12, y - 0.32, z + 0.015), (x - 0.12, y - 0.3, z + 0.02)], 0.009, 6, 6)
    rod('brass', (x - 0.12, y - 0.3, z + 0.02), (x - 0.3, y - 0.22, z + 0.03), 0.008, 6)


def tray(x, y, z, r=0.16):
    table_top('dark', x, y, z, r, 0.012, 24)
    for a, m in ((0.4, 'amber'), (2.6, 'mint'), (4.4, 'ice')):
        p = (x + math.cos(a) * r * 0.55, y + math.sin(a) * r * 0.55, z + 0.012)
        lathe(m, [(0.026, 0.004), (0.029, 0.07)], p, 12)
        lathe('ice', [(0.028, 0), (0.032, 0.095)], p, 12, caps=False)


def sconce(x, y, z, turn):
    with at(x, y, turn):
        rbox('brass', (0.06, 0.03, 0.22), (0, 0, z), 0.01)
        lathe('glow_bulb', [(0.045, 0), (0.045, 0.24)], (0, -0.09, z - 0.12), 14)
        lathe('brass', [(0.05, 0), (0.05, 0.02)], (0, -0.09, z - 0.14), 14)
    r = math.radians(turn)
    lamp(x + math.sin(r) * 0.16, y - math.cos(r) * 0.16, z, 7, 0.12, (255, 196, 128), down=False)


def frame_art(x, y, z, w, tall):
    """Картина: кошқар мүйіз золотом по тёмному холсту."""
    rbox('brass', (w, 0.03, tall), (x, -0.015, z), 0.006)
    rbox('canvas', (w - 0.08, 0.012, tall - 0.08), (x, -0.035, z), 0.002)
    s = tall * 0.62
    for k in (-1, 0, 1) if w > tall * 1.3 else (0,):
        for line in horns(s, 8):
            ribbon('ochre', [(x + k * s * 1.02 + a, z - s / 2 + b) for a, b in line], 0.026 * s * 2, -0.042, 0.003)


# ==================== мейрамхана ====================
def restaurant():
    h.fresh('restaurant', (18, 14), 4.0)
    basics()
    greens()
    for n, c in (('dark', (58, 42, 32)), ('mat', (72, 52, 42)), ('plaster', (226, 210, 184)), ('plaster_w', (238, 230, 216)), ('ceiling', (238, 231, 219)), ('cloth', (246, 242, 234)), ('runner', (150, 38, 44)), ('gold', (196, 150, 72)), ('plate', (244, 244, 242)), ('rim', (44, 92, 138)), ('bread', (208, 146, 74)),
                 ('meat', (128, 72, 44)), ('noodle', (232, 206, 142)), ('herb', (88, 140, 62)), ('tomato', (196, 56, 40)), ('tea', (160, 86, 34)), ('velvet', (128, 40, 44)), ('velvet_d', (98, 28, 34)), ('oak', (162, 114, 70)), ('oak_d', (118, 78, 46)), ('black', (24, 24, 26)), ('curtain', (180, 142, 98)), ('tile_w', (232, 230, 224)),
                 ('napkin', (178, 52, 52)), ('candle', (244, 236, 216)), ('onion', (238, 226, 214))):
        mat(n, c)
    mat('copper', (206, 122, 78), 'metal')
    mat('brass', (210, 166, 92), 'metal')
    mat('glow_bulb', (255, 220, 160), 'glow', glow=8)
    mat('glow_cove', (255, 206, 142), 'glow', glow=3.4)
    mat('glow_heat', (255, 150, 70), 'glow', glow=8)
    mat('glow_fire', (255, 120, 36), 'glow', glow=8)
    tiled('floor', 'textures-wood-3', 'wood_floor', 2.4, (1.05, 0.94, 0.84), 1.0)
    tiled('walnut', 'textures-wood-3', 'walnut_veneer_02', 1.6, (0.86, 0.72, 0.6), 0.9)
    tiled('slats', 'textures-wood-3', 'synthetic_wood', 0.9, (1.05, 0.85, 0.68), 1.05)
    h.furniture(('dining_chair_02', 'furniture', 760, tone((0.29, 0.13, 0.075), 0.35)), ('Chandelier_01', 'lighting', 5200), ('tea_set_01', 'food-and-kitchen', 2600), ('round_wooden_table_01', 'furniture', 900), ('ceramic_vase_01', 'decor-and-art', 500), ('ceramic_vase_03', 'decor-and-art', 400),
                ('horse_statue_01', 'decor-and-art', 1800), ('brass_vase_03', 'decor-and-art', 700), ('food_apple_01', 'food-and-kitchen', 260), ('food_pomegranate_01', 'food-and-kitchen', 300), ('modern_wooden_cabinet', 'furniture', 2400), ('wine_bottles_01', 'food-and-kitchen', 4000))
    W, D, H = 9, 14, 4.0
    wins = [('w', a, a + 2.4, 0.5, 3.1) for a in (1.6, 5.4, 9.2)]
    h.room('floor', 'plaster', 'ceiling', [('s', 8.15, 9.85, 0, 2.45), ('n', 4.6, 13.4, 1.02, 2.9), *wins], 'dark', (1.0, 'walnut'))
    door(frame='dark')
    for _, a, b, z0, z1 in wins:
        window('w', a, b - a, z0, z1, parts=2)
        for y in (a - 0.1, b + 0.1):
            drape('curtain', -0.36, 0.36, 0, 0.05, 3.45, 4, 0.06, 90, (-W + 0.16, y))
        rod('brass', (-W + 0.16, a - 0.7, 3.48), (-W + 0.16, b + 0.7, 3.48), 0.018)
        strip(-W + 0.5, (a + b) / 2, 1.8, 2.2, 2.4, 30, (170, 196, 240), to=(0, (a + b) / 2, 1.0))
    # потолок: балки и шаңырақ со светом
    for y in (1.9, 4.6, 10.0, 12.6):
        rbox('oak_d', (17.9, 0.2, 0.24), (0, y, H - 0.12), 0.01)
    for x in (-6, 6):
        rbox('oak_d', (0.2, 13.9, 0.2), (x, 7, H - 0.1), 0.01)
    c = (0, 7.3)
    lathe('oak', [(2.3, 0), (2.42, 0.02), (2.42, 0.2), (2.3, 0.22), (2.26, 0.2), (2.26, 0.02)], (*c, H - 0.42), 48, caps=False)
    lathe('glow_cove', [(2.5, 0), (2.5, 0.04)], (*c, H - 0.16), 48, caps=False)
    lathe('oak_d', [(0.62, 0), (0.7, 0.02), (0.7, 0.14), (0.62, 0.16)], (*c, H - 0.62), 32, caps=False)
    for i in range(24):
        a = i / 24 * 2 * math.pi
        tube('oak', [(c[0] + math.cos(a) * 0.66, c[1] + math.sin(a) * 0.66, H - 0.54), (c[0] + math.cos(a) * 1.5, c[1] + math.sin(a) * 1.5, H - 0.36), (c[0] + math.cos(a) * 2.3, c[1] + math.sin(a) * 2.3, H - 0.32)], 0.026, 5, 3)
    for turn in (0, 90):  # три дуги крест-накрест внутри круга
        for k in (-0.2, 0, 0.2):
            with at(*c, turn):
                q = math.sqrt(0.62 ** 2 - k * k)
                tube('oak_d', [(-q, k, H - 0.52), (0, k, H - 0.36), (q, k, H - 0.52)], 0.022, 5, 5)
    lamp(*c, H - 0.2, 120, 3.6, (255, 214, 160))
    put('Chandelier_01', *c, 0, H - 2.0, tall=1.4)
    for i in range(6):
        a = i / 6 * 6.283
        lamp(c[0] + math.cos(a) * 0.45, c[1] + math.sin(a) * 0.45, H - 1.15, 9, 0.16, (255, 208, 144), down=False)
    # столы со скатертями
    for i, (x, y, n, r) in enumerate(((0, 7.3, 6, 0.95), (-5.6, 2.8, 4, 0.62), (-5.6, 6.6, 4, 0.62), (-5.6, 10.4, 4, 0.62), (-2.6, 3.6, 4, 0.62), (2.7, 3.6, 4, 0.62), (-2.6, 10.8, 4, 0.62), (2.9, 10.8, 4, 0.62))):
        dining(x, y, r, n, i)
        if i:
            pendant(x, y, 2.05)
    # диваны-кабинки у восточной стены
    for y in (2.6, 5.5, 8.4, 11.3):
        booth(W, y)
    # открытая кухня
    kitchen(D)
    # стойка хостес и комод
    with at(2.6, 1.0, 180):
        rbox('oak_d', (1.0, 0.5, 1.06), (0, 0, 0.53), 0.012)
        rbox('oak', (1.1, 0.58, 0.05), (0, 0, 1.08), 0.01)
        for line in horns(0.6, 8):
            ribbon('gold', [(a, 0.22 + b) for a, b in line], 0.03, -0.252, 0.004)
        rbox('black', (0.3, 0.2, 0.012), (0.1, 0.05, 1.12), 0.003, rot=(0.3, 0, 0))
    around(2.6, 1.0, 1.1, 0.6, 1.1)
    put('modern_wooden_cabinet', -4.7, 0.42, 180, size=0.9)
    around(-4.7, 0.42, 2.2, 0.65, 0.7)
    put('horse_statue_01', -4.7, 0.42, 190, 0.61, tall=0.5)
    put('ceramic_vase_01', -5.5, 0.42, 0, 0.61, 1.1)
    put('ceramic_vase_03', -3.95, 0.42, 0, 0.61, 1.1)
    with at(-4.7, 0.02, 180):
        ornament(0, 0, 2.4, 2.4, 1.1)
    lamp(-4.7, 1.5, 3.8, 40, 0.2, (255, 212, 160), to=(-4.7, 0.1, 1.9))
    plant(-W + 0.6, 0.6, 2.1)
    plant(5.4, 0.6, 1.9)
    plant(-W + 0.6, D - 0.7, 2.0)
    for x, y in ((-7.4, 1), (7, 1), (-3, 6.8), (3, 6.8), (-7.4, 12.8)):
        lamp(x, y, 3.7, 30, 0.3, (255, 218, 172))
    PLAN['lane'] = [[-4.1, 12.6], [-4.0, 8.6], [-3.9, 5.1], [0, 4.9], [4.6, 5.1], [5.0, 8.8], [5.0, 12.4], [0, 12.6]]
    PLAN['tap'] = [0, 12.7]
    PLAN['waiter'] = ['Даяшы Айгерім', look(1, 1, 2, 0, 1, 0x7a2028)]
    person('Аспаз Берік', look(color=WHITE), [-1.4, D + 0.95])
    person('Аспаз Сәуле', look(1, 1, 2, 0, 1, WHITE), [2.2, D + 0.95])
    person('Хостес Дана', look(1, 2, 1, 0, 0, 0x8a2436), [2.6, 1.55], 0)
    person('Ата', look(0, 2, 0, 4, 1, 0x2a4a7a), 1, 0, True)
    person('Әже', look(1, 2, 2, 4, 1, 0x1f8a63), 2, 0, True)
    person('Гость', look(0, 1, 0, 0, 1, 0x3a3d46), 4, 0, True)
    person('Гостья', look(1, 0, 1, 0, 0, 0xc2334d), 6, 0, True)
    person('Гость', look(0, 0, 2, 0, 2, 0x2c4a6e), 8, 0, True)
    person('Гостья', look(1, 1, 0, 1, 1, 0xe6d2c4), 23, 0, True)
    person('Гость', look(0, 1, 1, 1, 1, 0x23242c), 25, 0, True)
    use('menu', 0, 7, 99)
    return dict(eye=(0, 6, 1.7), sky=(0.05, 0.047, 0.043))


def ornament(x, y, z, w, tall):
    """Панно из дерева с қошқар мүйіз."""
    rbox('oak_d', (w, 0.04, tall), (x, -0.02, z), 0.008)
    rbox('plaster_w', (w - 0.12, 0.012, tall - 0.12), (x, -0.045, z), 0.002)
    s = tall * 0.7
    n = max(1, int((w - 0.2) / (s * 1.04)))
    for k in range(n):
        u = x + (k - (n - 1) / 2) * s * 1.04
        for line in horns(s, 9):
            ribbon('oak_d', [(u + a, z - s / 2 + b) for a, b in line], 0.05 * s, -0.052, 0.012)


def pendant(x, y, z):
    H = PLAN['high']
    rod('black', (x, y, z + 0.3), (x, y, H), 0.006, 5)
    lathe('oak', [(0.05, 0.3), (0.16, 0.24), (0.25, 0.08), (0.26, 0), (0.25, 0), (0.15, 0.22), (0.05, 0.28)], (x, y, z), 24, caps=False)
    ball('glow_bulb', 0.055, (x, y, z + 0.08))
    lamp(x, y, z + 0.02, 30, 0.3, (255, 214, 158))


def cloth_table(x, y, r):
    lathe('cloth', [(0, 0.752), (r, 0.75), (r + 0.015, 0.735), (r + 0.02, 0.62), (r + 0.05, 0.42)], (x, y, 0), 40, wave=0.05, folds=10, caps=False)
    lathe('runner', [(r * 0.52, 0.754), (0, 0.755)], (x, y, 0), 32, caps=False)
    lathe('gold', [(r * 0.55, 0.7535), (r * 0.52, 0.7545)], (x, y, 0), 32, caps=False)
    cylinder('oak_d', x, y, 0.03, 0.05, 0.7, 12)
    table_top('oak_d', x, y, 0, r * 0.5, 0.04, 24)


def setting(x, y, turn, z=0.756):
    """Прибор: тарелка, вилка, нож, салфетка, пиала."""
    with at(x, y, turn, z):
        lathe('plate', [(0, 0.004), (0.075, 0.004), (0.125, 0.018), (0.13, 0.02), (0.075, 0)], (0, 0, 0), 24, caps=False)
        lathe('rim', [(0.114, 0.0165), (0.124, 0.0195)], (0, 0, 0), 24, caps=False)
        rbox('napkin', (0.07, 0.1, 0.012), (0, 0, 0.014), 0.004, rot=(0, 0, 0.6))
        for u, w in ((-0.17, 0.018), (0.165, 0.014)):
            rbox('steel', (w, 0.19, 0.004), (u, 0, 0.003), 0.001)
        lathe('plate', [(0.02, 0), (0.03, 0.01), (0.05, 0.05), (0.048, 0.05), (0.026, 0.012), (0, 0.012)], (0.2, 0.13, 0), 16, caps=False)
        lathe('tea', [(0.042, 0.038), (0, 0.038)], (0.2, 0.13, 0), 12, caps=False)


def dish(x, y, kind, z=0.757):
    with at(x, y, random.uniform(0, 360), z):
        lathe('plate', [(0, 0.006), (0.13, 0.008), (0.19, 0.035), (0.195, 0.035), (0.13, 0)], (0, 0, 0), 28, caps=False)
        if kind == 'besh':
            for i in range(9):
                a = i * 0.7
                rbox('noodle', (0.11, 0.09, 0.008), (math.cos(a) * 0.075, math.sin(a) * 0.075, 0.018 + i * 0.002), 0.002, rot=(0.12, 0.1, a))
            for i in range(9):
                a = i * 2.4
                rbox('meat', (0.05, 0.035, 0.022), (math.cos(a) * 0.05, math.sin(a) * 0.05, 0.05), 0.008, rot=(0.2, 0.1, a))
            for i in range(6):
                lathe('onion', [(0.022, 0), (0.026, 0.004)], (math.cos(i) * 0.06, math.sin(i * 2) * 0.05, 0.062), 12, caps=False)
        elif kind == 'baursak':
            for i in range(22):
                a, r = i * 2.4, 0.02 + 0.026 * math.sqrt(i)
                ball('bread', 0.026, (math.cos(a) * r, math.sin(a) * r, 0.05 - r * 0.2 + (0.03 if i < 7 else 0)), (1.1, 0.9, 0.8), 1)
        else:
            for i in range(26):
                a, r = i * 2.4, 0.024 * math.sqrt(i)
                ball(('tomato', 'herb', 'onion')[i % 3], 0.022, (math.cos(a) * r, math.sin(a) * r, 0.034), (1, 1, 0.6), 1)
        for i in range(6):
            a = i * 1.1
            leaf('herb', (math.cos(a) * 0.03, math.sin(a) * 0.03, 0.06), (math.cos(a), math.sin(a), 0.4), 0.05, 0.012)


def dining(x, y, r, chairs, i):
    cloth_table(x, y, r)
    around(x, y, r * 1.75, r * 1.75, 0.76)
    shift = 90 if chairs == 4 else 30
    for k in range(chairs):
        a = math.radians(shift + k * 360 / chairs)
        cx, cy = x + math.cos(a) * (r + 0.36), y + math.sin(a) * (r + 0.36)
        turn = math.degrees(a) - 90  # лицом к столу: минус Y вещи смотрит на середину
        put('dining_chair_02', cx, cy, turn, size=0.98)
        around(x + math.cos(a) * (r + 0.42), y + math.sin(a) * (r + 0.42), 0.3, 0.3, 0.5)
        seat(x + math.cos(a) * (r + 0.4), y + math.sin(a) * (r + 0.4), turn)
        setting(x + math.cos(a) * (r - 0.17), y + math.sin(a) * (r - 0.17), turn)
    if r > 0.8:
        for k, kind in enumerate(('besh', 'baursak', 'salad')):
            a = k * 2.09 + 0.5
            dish(x + math.cos(a) * 0.36, y + math.sin(a) * 0.36, kind)
        put('tea_set_01', x, y, 40, 0.757, 1.1)
        for k in range(3):
            put('food_apple_01' if k else 'food_pomegranate_01', x + 0.1 * math.cos(k * 2 + 2.4), y + 0.42 * math.sin(k + 3), k * 50, 0.757)
    else:
        dish(x + 0.05, y + 0.12, ('baursak', 'salad', 'besh')[i % 3])
        lathe('candle', [(0.025, 0), (0.025, 0.08)], (x - 0.14, y - 0.1, 0.757), 12)
        ball('glow_bulb', 0.012, (x - 0.14, y - 0.1, 0.855), (1, 1, 1.8), 1)


def booth(W, y):
    x = W - 1.05
    for s in (-1, 1):
        with at(x, y + s * 1.0, 0 if s > 0 else 180):  # сиденье лицом к столу
            rbox('velvet_d', (1.9, 0.55, 0.32), (0, 0, 0.2), 0.03)
            rbox('velvet', (1.9, 0.58, 0.14), (0, -0.02, 0.41), 0.05, 2)
            for k in range(6):
                rbox('velvet', (0.31, 0.13, 0.62), (-0.79 + k * 0.316, 0.27, 0.78), 0.05, 2)
            rbox('oak_d', (1.94, 0.07, 1.18), (0, 0.37, 0.59), 0.01)
            rbox('oak', (1.98, 0.1, 0.04), (0, 0.36, 1.19), 0.008)
        solid(x - 0.98, y + s * 1.0 - 0.28 + (0.1 if s > 0 else -0.1), x + 0.98, y + s * 1.0 + 0.28 + (0.1 if s > 0 else -0.1), 1.2)
        for u in (-0.5, 0.45):
            seat(x + u, y + s * 0.94, 0 if s > 0 else 180, 0.02)
            setting(x + u, y + s * 0.24, 0 if s > 0 else 180, 0.765)
    rbox('oak', (1.75, 0.82, 0.045), (x, y, 0.742), 0.01)
    for u in (-0.6, 0.6):
        rbox('black', (0.08, 0.5, 0.72), (x + u, y, 0.36), 0.01)
    solid(x - 0.88, y - 0.42, x + 0.88, y + 0.42, 0.76)
    with at(W - 0.02, y, -90):
        ornament(0, 0, 1.95, 1.7, 0.95)
    dish(x + 0.02, y, 'baursak' if y < 6 else 'salad', 0.765)
    pendant(x, y, 1.95)


def kitchen(D):
    """Открытая кухня за раздачей: белая плитка, вытяжка, казаны, печь."""
    y0, y1, a, b = D, D + 2.4, -4.4, 4.4
    plane('tile_w', (a, y1, 0), (b - a, 0, 0), (0, 0, 3.0))
    plane('tile_w', (a, y0, 0), (0, y1 - y0, 0), (0, 0, 3.0))
    plane('tile_w', (b, y1, 0), (0, y0 - y1, 0), (0, 0, 3.0))
    plane('ceiling', (a, y1, 3.0), (b - a, 0, 0), (0, y0 - y1, 0))
    plane('tile_w', (a, y0, 0.0), (b - a, 0, 0), (0, y1 - y0, 0))
    rbox('oak', (9.0, 0.66, 0.06), (0, D - 0.02, 1.05), 0.012)
    rbox('oak_d', (9.1, 0.14, 0.14), (0, D - 0.02, 2.92), 0.01)
    for s in (-1, 1):
        rbox('oak_d', (0.14, 0.16, 1.9), (s * 4.45, D - 0.02, 1.95), 0.01)
    plane('slats', (-4.4, D - 0.022, 0.1), (8.8, 0, 0), (0, 0, 0.92))
    rbox('steel', (8.4, 0.7, 0.88), (0, y1 - 0.38, 0.45), 0.006)
    rbox('copper', (3.6, 0.9, 0.34), (-0.6, y1 - 0.5, 2.3), 0.01)
    rbox('copper', (1.2, 0.5, 0.6), (-0.6, y1 - 0.4, 2.75), 0.01)
    for x in (-1.9, -0.9, 0.1):
        lathe('black', [(0.1, 0), (0.24, 0.1), (0.27, 0.2), (0.25, 0.2), (0.1, 0.05), (0, 0.05)], (x, y1 - 0.42, 0.95), 24, caps=False)
        lathe('glow_fire', [(0.16, 0), (0.14, 0.03)], (x, y1 - 0.42, 0.9), 16, caps=False)
    for x in np.arange(-3.6, 3.8, 0.9):  # лампы над раздачей
        rod('black', (x, D - 0.02, 2.05), (x, D - 0.02, 2.86), 0.007, 5)
        lathe('copper', [(0.03, 0.17), (0.12, 0.03), (0.125, 0)], (x, D - 0.02, 1.9), 18, caps=False)
        ball('glow_heat', 0.04, (x, D - 0.02, 1.95))
    strip(0, D - 0.02, 1.9, 7.6, 0.2, 50, (255, 176, 100))
    strip(0, y0 + 1.2, 2.95, 7.5, 1.2, 130, (255, 244, 228))
    rbox('steel', (2.6, 0.3, 0.03), (2.7, y1 - 0.18, 1.7), 0.004)
    rbox('steel', (2.6, 0.3, 0.03), (2.7, y1 - 0.18, 2.1), 0.004)
    for i in range(9):
        lathe('plate', [(0.1, 0), (0.12, 0.09)], (1.6 + i * 0.27, y1 - 0.18, 1.715 + (0.4 if i % 2 else 0)), 16)
    for x, k in ((-2.7, 'besh'), (1.4, 'salad'), (3.0, 'baursak')):
        dish(x, D - 0.02, k, 1.085)
    solid(-9, D - 0.36, 9, D + 3, 9)


# ==================== банки ====================
def bank_basics():
    basics()
    greens()
    for n, c in (('dark', (44, 46, 52)), ('mat', (62, 64, 70)), ('white', (240, 241, 243)), ('ceiling', (236, 237, 240)), ('grey', (150, 154, 160)), ('black', (24, 25, 28)), ('paper', (246, 246, 244)), ('key', (60, 62, 68)), ('oak', (206, 172, 128))):
        mat(n, c)
    mat('glow_lamp', (255, 250, 242), 'glow', glow=5)


def laptop(x, y, z, turn):
    with at(x, y, turn, z):
        rbox('steel', (0.33, 0.23, 0.014), (0, 0, 0.007), 0.004)
        rbox('key', (0.28, 0.11, 0.003), (0, 0.03, 0.0145), 0.001)
        rbox('steel', (0.33, 0.012, 0.215), (0, 0.15, 0.115), 0.004, rot=(-0.26, 0, 0))
        plane('screen_work', (-0.15, 0.1175, 0.02), (0.3, 0, 0), (0, 0.05, 0.19))


def monitor(x, y, z, turn, screen='screen_work', w=0.6):
    with at(x, y, turn, z):
        rbox('black', (w, 0.03, w * 0.58), (0, 0, 0.14 + w * 0.29), 0.006)
        plane(screen, (-w / 2 + 0.01, -0.017, 0.15), (w - 0.02, 0, 0), (0, 0, w * 0.58 - 0.02))
        rbox('steel', (0.05, 0.03, 0.18), (0, 0.03, 0.1), 0.004)
        table_top('steel', 0, 0.02, 0, 0.11, 0.012, 20)


def soft_chair(x, y, turn, m, legs='steel'):
    with at(x, y, turn):
        rbox(m, (0.48, 0.48, 0.09), (0, 0, 0.45), 0.04, 2)
        rbox(m, (0.46, 0.07, 0.42), (0, 0.24, 0.72), 0.035, 2, rot=(-0.14, 0, 0))
        for a in (-1, 1):
            for b in (-1, 1):
                rod(legs, (a * 0.17, b * 0.17, 0.42), (a * 0.23, b * 0.23, 0), 0.011, 6)


def atm(x, y, turn, m, title, ink='white'):
    """Банкомат: корпус, экран, клавиатура, щель для купюр."""
    with at(x, y, turn):
        rbox(m, (0.62, 0.62, 1.72), (0, 0.05, 0.86), 0.03, 2)
        rbox('dark', (0.54, 0.03, 0.44), (0, -0.265, 1.28), 0.008, rot=(-0.12, 0, 0))
        plane('screen_atm', (-0.23, -0.302, 1.1), (0.46, 0, 0), (0, 0.042, 0.35))
        rbox('dark', (0.54, 0.26, 0.04), (0, -0.33, 0.98), 0.01, rot=(0.25, 0, 0))
        for i in range(4):
            for j in range(4):
                rbox('steel', (0.036, 0.026, 0.012), (-0.1 + i * 0.045, -0.4 + j * 0.036, 0.987 + j * 0.0095), 0.003, rot=(0.25, 0, 0))
        rbox('black', (0.26, 0.02, 0.035), (0, -0.275, 0.82), 0.004)
        rbox('steel', (0.32, 0.02, 0.1), (0, -0.267, 0.82), 0.006)
        rbox('glow_lamp', (0.07, 0.012, 0.02), (0.2, -0.275, 0.92), 0.002)
        words(title, 0.11, (0, -0.275, 1.6), ink, depth=0.004)
    around(x, y, 0.62, 0.72, 1.72, turn)


def lit_ceiling(rows, long, H, power, color=(255, 246, 236)):
    for x, y, turn in rows:
        w = (long, 0.12) if turn == 0 else (0.12, long)
        rbox('glow_lamp', (*w, 0.03), (x, y, H - 0.02), 0.002)
        strip(x, y, H - 0.06, long, 0.14, power, color, turn)


def baffles(m, H, depth, step=0.42, skip=()):
    """Реечный потолок: тонкие доски поперёк зала, между ними светильники."""
    w = PLAN['size'][0]
    y = 0.5
    while y < depth - 0.3:
        if not any(a < y < b for a, b in skip):
            rbox(m, (w - 0.5, 0.045, 0.2), (0, y, H - 0.13), 0.002)
        y += step


def kaspi():
    h.fresh('kaspi', (14, 12), 3.5)
    bank_basics()
    for n, c in (('red', (176, 34, 32)), ('red_d', (138, 26, 26)), ('coral', (196, 60, 52)), ('fog', (214, 214, 212)), ('sand', (188, 176, 160))):
        mat(n, c)
    mat('glow_red', (255, 70, 58), 'glow', glow=1.6)
    for n, g in (('screen_work', 0.8), ('screen_atm', 1.0), ('screen_queue', 1.0), ('screen_qr', 0.8), ('screen_ad', 1.0)):
        mat(n, (250, 240, 240), 'screen', glow=g)
    tiled('floor', 'textures-ceramic', 'terrazzo_tiles', 2.4, (1.32, 1.36, 1.42), 1.25, grey=0.85, flat=0.38)
    tiled('oak_t', 'textures-wood-3', 'silver_oak_veneer_01', 1.5, (1.05, 0.96, 0.84), 1.05)
    tiled('slats', 'textures-wood-3', 'synthetic_wood', 0.9, (1.0, 1.0, 0.95), 1.35, grey=0.35)
    h.furniture(('Ottoman_01', 'furniture', 900, tone((0.42, 0.035, 0.03))), ('coffee_table_round_01', 'furniture', 900), ('ceramic_vase_02', 'decor-and-art', 400), ('modern_ceiling_lamp_01', 'lighting', 700, tone((0.8, 0.79, 0.77))))
    W, D, H = 7, 12, 3.5
    h.room('floor', dict(s='white', n='oak_t', w='white', e='white'), 'ceiling', [('s', 0.6, 5.4, 0.12, 2.9), ('s', 6.15, 7.85, 0, 2.45), ('s', 8.6, 13.4, 0.12, 2.9)], 'grey')
    door(frame='white')
    window('s', 0.6, 4.8, 0.12, 2.9, 'white', 3)
    window('s', 8.6, 4.8, 0.12, 2.9, 'white', 3)
    # красная стена с названием и экран очереди
    plane('slats', (-W, D - 0.05, 0), (3.6, 0, 0), (0, 0, H))
    plane('slats', (W - 3.6, D - 0.05, 0), (3.6, 0, 0), (0, 0, H))
    rbox('white', (6.4, 0.08, 2.3), (0, D - 0.05, 1.95), 0.02)
    words('Каспий', 0.8, (0, D - 0.13, 2.1), 'red', depth=0.05)
    rbox('glow_lamp', (6.4, 0.03, 0.03), (0, D - 0.1, 0.78), 0.002)
    rbox('fog', (6.4, 0.42, 0.44), (0, D - 0.25, 0.22), 0.02)  # тумба с зеленью под вывеской
    for i in range(13):
        plant(-2.9 + i * 0.48, D - 0.25, 0.85, 'fog', 26, 0.2)
    baffles('oak_t', H, 11.4)
    strip(0, D - 0.9, H - 0.26, 6.4, 0.2, 50, to=(0, D, 1.8))
    lit_ceiling([(x, y, 90) for x in (-5, -2.5, 0, 2.5, 5) for y in (3.2, 8.0)], 3.4, H - 0.24, 36)
    # банкоматы и терминалы у западной стены
    rbox('fog', (0.12, 6.0, 2.7), (-W + 0.06, 3.9, 1.35), 0.01)
    rbox('red', (0.13, 6.0, 0.36), (-W + 0.07, 3.9, 2.5), 0.01)
    with at(-W + 0.13, 3.9, 90):
        words('Банкоматы', 0.22, (0, -0.02, 2.5), 'white', depth=0.01)
    for i in range(4):
        atm(-W + 0.45, 1.6 + i * 1.5, 90, 'red', 'Каспий')
        if i < 3:
            rbox('oak', (0.75, 0.04, 1.7), (-W + 0.42, 2.35 + i * 1.5, 0.95), 0.01)
    use('kaspi', -W + 1.35, 3.85, 2.6, 'Банкомат')
    # постамат
    with at(-W + 0.36, 9.3, 90):
        rbox('red_d', (3.6, 0.6, 2.2), (0, 0.05, 1.1), 0.012)
        for i in range(8):
            for j in range(6):
                if 3 <= i <= 4 and 1 < j < 5:
                    continue
                rbox('red' if (i + j) % 5 else 'coral', (0.42, 0.02, 0.31), (-1.55 + i * 0.443, -0.255, 0.27 + j * 0.335), 0.006)
                rbox('white', (0.05, 0.01, 0.012), (-1.42 + i * 0.443, -0.268, 0.27 + j * 0.335), 0.002)
        rbox('white', (0.84, 0.03, 0.98), (0, -0.255, 1.27), 0.01)
        plane('screen_atm', (-0.3, -0.272, 1.1), (0.6, 0, 0), (0, 0, 0.42))
        words('Постамат', 0.17, (0, -0.262, 2.06), 'white', depth=0.004)
    around(-W + 0.36, 9.3, 0.7, 3.6, 2.2)
    # столы консультантов
    for i, (x, y) in enumerate(((-2.6, 9.4), (0.2, 9.4), (3.0, 9.4), (0.2, 6.2), (3.0, 6.2))):
        with at(x, y):
            rbox('white', (1.5, 0.74, 0.045), (0, 0, 0.735), 0.02, 2)
            for s in (-1, 1):
                rbox('oak', (0.05, 0.66, 0.71), (s * 0.68, 0, 0.36), 0.008)
            rbox('white', (1.3, 0.02, 0.36), (0, -0.2, 0.53), 0.004)
            rbox('red', (1.3, 0.024, 0.03), (0, -0.2, 0.36), 0.002)
            laptop(0.05, 0.05, 0.758, 180)
            rbox('paper', (0.21, 0.29, 0.006), (-0.45, -0.1, 0.761), 0.001, rot=(0, 0, 0.2))
            rbox('red', (0.12, 0.16, 0.012), (0.52, -0.16, 0.766), 0.003, rot=(0, 0, -0.3))
        around(x, y, 1.5, 0.74, 0.76)
        soft_chair(x, y + 0.72, 0, 'dark')
        soft_chair(x - 0.36, y - 0.78, 180, 'sand' if i % 2 else 'fog', 'oak')
        soft_chair(x + 0.36, y - 0.78, 180, 'sand' if i % 2 else 'fog', 'oak')
        seat(x - 0.36, y - 0.78, 180)
        seat(x + 0.36, y - 0.78, 180)
        put('modern_ceiling_lamp_01', x, y, 0, H - 1.1, tall=1.1)
        lamp(x, y, H - 1.12, 20, 0.4, (255, 238, 220))
        with at(x, y - 0.01):
            words(str(i + 1), 0.2, (0, -0.215, 0.53), 'red', depth=0.004)
        use('kaspi', x, y - 0.9, 1.2, 'Консультант')
    # очередь: экран и аппарат с талонами
    with at(-3.7, 8.0, 0):
        rod('steel', (-0.8, 0, 2.75), (-0.8, 0, H), 0.014)
        rod('steel', (0.8, 0, 2.75), (0.8, 0, H), 0.014)
        rbox('black', (2.2, 0.07, 0.8), (0, 0, 2.4), 0.01)
        plane('screen_queue', (-1.07, -0.04, 2.03), (2.14, 0, 0), (0, 0, 0.74))
    with at(-2.4, 2.2, 0):
        rbox('white', (0.42, 0.3, 1.1), (0, 0, 0.55), 0.03, 2)
        rbox('red', (0.44, 0.32, 0.12), (0, 0, 0.06), 0.02)
        plane('screen_qr', (-0.17, -0.153, 0.72), (0.34, 0, 0), (0, 0, 0.34))
    around(-2.4, 2.2, 0.45, 0.35, 1.1)
    # зона ожидания
    with at(W - 0.55, 3.6, -90):
        rbox('oak', (4.4, 0.7, 0.3), (0, 0, 0.17), 0.02)
        rbox('oak_t', (5.6, 0.04, 2.9), (0, 0.5, 1.45), 0.004)
        for k in range(5):
            rbox('red' if k == 2 else 'fog', (0.86, 0.7, 0.16), (-1.76 + k * 0.88, -0.02, 0.4), 0.06, 2)
            rbox('red' if k == 2 else 'fog', (0.86, 0.18, 0.5), (-1.76 + k * 0.88, 0.3, 0.7), 0.06, 2)
    solid(W - 0.95, 1.4, W, 5.8, 0.9)
    for k in range(5):
        seat(W - 0.7, 1.84 + k * 0.88, -90, 0.02)
    for y in (2.4, 4.6):
        put('coffee_table_round_01', W - 2.05, y, 0, size=0.6)
        around(W - 2.05, y, 0.7, 0.7, 0.32)
    put('ceramic_vase_02', W - 2.05, 2.4, 0, 0.3, 0.9)
    for x, y in ((W - 3.2, 2.9), (W - 3.0, 4.1)):
        put('Ottoman_01', x, y, 20, size=0.72)
        around(x, y, 0.55, 0.4, 0.42)
        seat(x, y, -90)
    with at(W - 0.02, 3.6, -90):
        rbox('black', (2.5, 0.05, 1.42), (0, -0.02, 2.1), 0.01)
        plane('screen_ad', (-1.23, -0.047, 1.41), (2.46, 0, 0), (0, 0, 1.38))
    # переговорная за стеклом
    x0, y0 = 4.7, 8.0
    for a, b in (((x0, y0, 0), (W - x0, 0, 0)), ((x0, D, 0), (0, y0 - D, 0))):
        plane('glass', a, b, (0, 0, 2.7))
    for x, y in ((x0, y0), (x0, 9.9), (W - 0.03, y0)):
        rbox('white', (0.05, 0.05, 2.7), (x, y, 1.35), 0.004)
    rbox('white', (W - x0, 0.05, 0.05), ((x0 + W) / 2, y0, 2.7), 0.004)
    rbox('white', (0.05, D - y0, 0.05), (x0, (D + y0) / 2, 2.7), 0.004)
    solid(x0 - 0.05, y0 - 0.05, W, y0 + 0.05)
    solid(x0 - 0.05, y0, x0 + 0.05, 11)
    table_top('oak', 5.9, 10, 0.72, 0.55, 0.04)
    rod('white', (5.9, 10, 0), (5.9, 10, 0.72), 0.05)
    around(5.9, 10, 0.95, 0.95, 0.76)
    laptop(5.9, 10.1, 0.76, 180)
    soft_chair(5.9, 10.95, 0, 'dark')
    soft_chair(5.9, 9.05, 180, 'fog', 'oak')
    plant(-W + 0.6, 0.65, 1.8)
    plant(W - 0.6, 0.65, 1.9)
    plant(4.2, 11.4, 1.7)
    plant(-4.4, 11.4, 1.8)
    for name, spot, sit, face in (('Консультант Аружан', [-2.6, 10.12], True, look(1, 1, 1, 0, 0, 0x8c2826)), ('Консультант Нұрлан', [0.2, 10.12], True, look(0, 1, 0, 0, 1, 0x8c2826)), ('Консультант Мадина', [3.0, 6.92], True, look(1, 1, 2, 0, 1, 0x8c2826)), ('Менеджер Ерлан', [-1.6, 2.6], False, look(0, 1, 1, 0, 1, 0x8c2826))):
        person(name, face, spot, 0, sit)
    person('Клиент', look(0, 0, 2, 0, 1, 0x2c4a6e), 0, 0, True)
    person('Клиентка', look(1, 0, 0, 1, 0, 0x3a8a6a), 8, 0, True)
    person('Клиент', look(0, 1, 0, 1, 2, 0x4a4e58), 12, 0, True)
    person('Клиентка', look(1, 0, 2, 0, 1, 0xe0c060), [-W + 1.25, 4.6], -90)
    PLAN['screens'] = {}
    return dict(eye=(0, 5, 1.7), sky=(0.16, 0.165, 0.18))


def freedom():
    h.fresh('freedom', (14, 12), 3.6)
    bank_basics()
    for n, c in (('green', (52, 128, 66)), ('green_d', (24, 62, 44)), ('olive', (92, 104, 78)), ('cream', (222, 214, 200)), ('moss', (62, 112, 48)), ('moss_b', (92, 140, 60)), ('moss_c', (40, 84, 42)), ('graphite', (52, 56, 60)), ('stone', (206, 206, 204))):
        mat(n, c)
    mat('glow_green', (110, 236, 110), 'glow', glow=2.4)
    for n, g in (('screen_work', 0.7), ('screen_atm', 0.9), ('screen_ticker', 1.2), ('screen_chart', 1.0), ('screen_board', 1.0), ('screen_ad', 1.0)):
        mat(n, (200, 250, 214), 'screen', glow=g)
    tiled('floor', 'textures-stone', 'granite_tile', 2.6, (1.7, 1.72, 1.74), 1.25, flat=0.8)
    tiled('walnut', 'textures-wood-3', 'walnut_veneer_02', 1.6, (0.95, 0.86, 0.76), 0.95)
    tiled('slats', 'textures-wood-3', 'synthetic_wood', 0.9, (0.95, 0.84, 0.72), 1.0)
    h.furniture(('mid_century_lounge_chair', 'furniture', 1900), ('coffee_table_round_01', 'furniture', 900), ('ceramic_vase_02', 'decor-and-art', 400), ('modern_arm_chair_01', 'furniture', 1500))
    W, D, H = 7, 12, 3.6
    h.room('floor', dict(s='white', n='green_d', w='cream', e='walnut'), 'ceiling', [('s', 0.6, 5.4, 0.12, 2.9), ('s', 6.15, 7.85, 0, 2.45), ('s', 8.6, 13.4, 0.12, 2.9)], 'graphite')
    door(frame='graphite')
    window('s', 0.6, 4.8, 0.12, 2.9, 'graphite', 3)
    window('s', 8.6, 4.8, 0.12, 2.9, 'graphite', 3)
    # стена с названием: зелёный мох, дерево, бегущая строка котировок
    for i in range(520):
        x, z = random.uniform(-3.3, 3.3), random.uniform(1.25, 2.55)
        ball(random.choice(('moss', 'moss_b', 'moss_c', 'moss')), random.uniform(0.07, 0.13), (x, D - 0.02, z), (1, 0.5, 1), 1)
    rbox('green_d', (6.8, 0.05, 1.6), (0, D - 0.03, 1.9), 0.01)
    words('Freedom', 0.72, (0, D - 0.17, 1.9), 'white', depth=0.05)
    plane('screen_ticker', (-3.4, D - 0.05, 2.86), (6.8, 0, 0), (0, 0, 0.34))
    rbox('black', (6.9, 0.04, 0.42), (0, D - 0.02, 3.03), 0.006)
    for s in (-1, 1):
        plane('slats', (min(s * 3.6, s * W), D - 0.04, 0), (3.4, 0, 0), (0, 0, H))
    strip(0, D - 1.1, H - 0.26, 6.4, 0.2, 110, to=(0, D, 1.7))
    lit_ceiling([(x, y, 90) for x in (-5.2, 5.2) for y in (3.4, 8.2)], 4.0, H - 0.24, 95)
    baffles('slats', H, 11.0, 0.46, ((2.8, 6.4),))
    # кольца света
    for x, y, r in ((0, 4.6, 1.5), (0, 4.6, 0.85)):
        lathe('glow_lamp', [(r, 0), (r + 0.06, 0), (r + 0.06, 0.05), (r, 0.05), (r, 0)], (x, y, 2.85 if r > 1 else 3.05), 56, caps=False)
        for a in (0.5, 2.6, 4.7):
            rod('steel', (x + math.cos(a) * r, y + math.sin(a) * r, 2.9 if r > 1 else 3.1), (x + math.cos(a) * r, y + math.sin(a) * r, H), 0.003, 4)
    lamp(0, 4.6, 2.8, 190, 3, (255, 248, 238))
    # стойка дугой
    c = (0, 11.6)
    for m, z0, z1, r in (('white', 0.1, 1.02, 2.55), ('graphite', 0, 0.1, 2.48)):
        arc(m, *c, r, z0, z1, 205, 335)
    arc('glow_green', *c, 2.56, 0.1, 0.13, 205, 335)
    bm_ring('stone', *c, 2.0, 2.7, 1.02, 1.07, 205, 335)
    for i in range(9):
        a = math.radians(212 + i * 14.5)
        around(c[0] + math.cos(a) * 2.35, c[1] + math.sin(a) * 2.35, 0.7, 0.7, 1.07)
    for a in (245, 295):
        q = math.radians(a)
        monitor(c[0] + math.cos(q) * 2.2, c[1] + math.sin(q) * 2.2, 1.07, a + 270, w=0.5)
    use('freedom', 0, 8.3, 1.6, 'Стойка')
    # биржевая стена
    with at(W - 0.03, 8.6, -90):
        rbox('graphite', (4.8, 0.06, 2.5), (0, -0.02, 1.75), 0.01)
        for k in range(3):
            plane('screen_chart' if k != 1 else 'screen_board', (-2.3 + k * 1.55, -0.055, 1.0), (1.48, 0, 0), (0, 0, 1.75))
        words('Биржа сегодня', 0.17, (0, -0.052, 2.87), 'green', depth=0.006)
    lamp(W - 1.6, 8.6, 1.8, 14, 2, (190, 255, 205), to=(0, 8.6, 1))
    with at(W - 1.9, 8.6, -90):  # высокий стол с терминалами
        rbox('stone', (3.4, 0.6, 0.05), (0, 0, 1.0), 0.012)
        for s in (-1.5, 1.5):
            rbox('graphite', (0.06, 0.5, 0.98), (s, 0, 0.49), 0.006)
        for u in (-1, 0, 1):
            monitor(u, 0.12, 1.025, 0, 'screen_chart', 0.56)
            rbox('key', (0.36, 0.12, 0.012), (u, -0.14, 1.032), 0.003)
    around(W - 1.9, 8.6, 0.6, 3.4, 1.0)
    for u in (-1, 0, 1):
        with at(W - 2.65, 8.6 + u):
            table_top('olive', 0, 0, 0.69, 0.18, 0.06, 20)
            rod('steel', (0, 0, 0), (0, 0, 0.7), 0.022)
            table_top('steel', 0, 0, 0, 0.19, 0.015, 20)
        seat(W - 2.65, 8.6 + u, 90, 0.24)
    use('freedom', W - 2.9, 8.6, 1.7, 'Биржа')
    # банкоматы
    rbox('graphite', (0.1, 4.0, 2.6), (-W + 0.05, 9.4, 1.3), 0.01)
    rbox('glow_green', (0.12, 4.0, 0.03), (-W + 0.07, 9.4, 2.08), 0.002)
    for i in range(3):
        atm(-W + 0.45, 8.1 + i * 1.3, 90, 'cream', 'Freedom', 'green')
    with at(-W + 0.11, 9.4, 90):
        words('Банкоматы', 0.22, (0, 0, 2.3), 'white', depth=0.01)
    use('freedom', -W + 1.35, 9.4, 2, 'Банкомат')
    # гостиная зона
    rug(-3.9, 3.2, 3.6, 2.9)
    for x, y, t in ((-5.2, 2.5, 80), (-5.2, 4.0, 100), (-2.7, 2.5, -80), (-2.7, 4.0, -100)):
        put('mid_century_lounge_chair', x, y, t, size=0.95)
        seat(x, y, t)
        around(x, y, 0.5, 0.5, 0.45)
    put('coffee_table_round_01', -3.95, 3.25, 0, size=0.8)
    around(-3.95, 3.25, 0.9, 0.9, 0.4)
    put('ceramic_vase_02', -3.85, 3.3, 0, 0.4, 0.9)
    with at(-W + 0.03, 3.6, 90):
        rbox('black', (2.6, 0.05, 1.48), (0, -0.02, 1.95), 0.01)
        plane('screen_ad', (-1.27, -0.047, 1.23), (2.54, 0, 0), (0, 0, 1.43))
    # столы менеджеров
    for i, y in enumerate((2.2, 4.9)):
        x = 3.6
        with at(x, y):
            rbox('oak', (1.6, 0.78, 0.045), (0, 0, 0.735), 0.012)
            for s in (-1, 1):
                rbox('graphite', (0.06, 0.7, 0.71), (s * 0.72, 0, 0.36), 0.006)
            monitor(0.35, 0.12, 0.757, 180, w=0.54)
            rbox('paper', (0.21, 0.29, 0.006), (-0.35, -0.12, 0.761), 0.001, rot=(0, 0, 0.15))
            rbox('green', (0.12, 0.17, 0.014), (-0.02, -0.2, 0.765), 0.003, rot=(0, 0, -0.2))
        around(x, y, 1.6, 0.78, 0.76)
        soft_chair(x, y + 0.75, 0, 'graphite')
        for s in (-0.38, 0.38):
            soft_chair(x + s, y - 0.8, 180, 'olive', 'oak')
            seat(x + s, y - 0.8, 180)
        use('freedom', x, y - 0.9, 1.2, 'Менеджер')
    for x, y, t in ((-W + 0.6, 0.65, 2.0), (W - 0.6, 0.65, 2.0), (W - 0.6, 11.4, 1.9), (-W + 0.6, 6.6, 2.0), (-3.3, 11.4, 1.7), (3.4, 11.4, 1.7)):
        plant(x, y, t)
    person('Менеджер Данияр', look(0, 1, 0, 0, 1, 0x23503a), [-0.75, 10.35])
    person('Менеджер Әсел', look(1, 1, 1, 0, 0, 0x23503a), [0.75, 10.35])
    person('Менеджер Самал', look(1, 1, 2, 0, 1, 0x23503a), [3.6, 2.95], 0, True)
    person('Менеджер Арман', look(0, 1, 1, 0, 1, 0x23503a), [3.6, 5.65], 0, True)
    person('Трейдер', look(0, 0, 2, 0, 1, 0x35506e), 1, 0, True)
    person('Клиентка', look(1, 1, 0, 1, 0, 0xd8b25a), 3, 0, True)
    person('Клиент', look(0, 1, 0, 1, 2, 0x4a4e58), 6, 0, True)
    person('Клиент', look(0, 0, 1, 0, 1, 0x8a3a2a), 7, 0, True)
    return dict(eye=(0, 5.5, 1.7), sky=(0.13, 0.135, 0.145))


def arc(m, x, y, r, z0, z1, a0, a1, n=28):
    from kit3d import obj_from
    bm = bmesh.new()
    rows = [[bm.verts.new((x + math.cos(a) * r, y + math.sin(a) * r, z)) for z in (z0, z1)] for a in (math.radians(a0 + (a1 - a0) * i / n) for i in range(n + 1))]
    for a, b in zip(rows, rows[1:]):
        bm.faces.new((a[0], b[0], b[1], a[1]))
    o = obj_from(bm, m)
    # лицом наружу дуги
    me = o.data
    p = me.polygons[n // 2]
    if (p.center - Vector((x, y, p.center.z))).dot(p.normal) < 0:
        me.flip_normals()
    return o


def bm_ring(m, x, y, r0, r1, z0, z1, a0, a1, n=28):
    from kit3d import obj_from
    bm = bmesh.new()
    rows = []
    for i in range(n + 1):
        a = math.radians(a0 + (a1 - a0) * i / n)
        rows.append([bm.verts.new((x + math.cos(a) * r, y + math.sin(a) * r, z)) for r, z in ((r0, z0), (r1, z0), (r1, z1), (r0, z1))])
    for a, b in zip(rows, rows[1:]):
        for i in range(4):
            bm.faces.new((a[i], b[i], b[(i + 1) % 4], a[(i + 1) % 4]))
    bm.faces.new(rows[0])
    bm.faces.new(rows[-1])
    return obj_from(bm, m)


def rug(x, y, w, d):
    rbox('graphite', (w, d, 0.014), (x, y, 0.007), 0.004)
    rbox('green_d', (w - 0.24, d - 0.24, 0.016), (x, y, 0.008), 0.002)
    rbox('graphite', (w - 0.34, d - 0.34, 0.018), (x, y, 0.009), 0.002)


# ==================== фитнес ====================
STATIONS = [  # движение, x, y, куда лицом, кто занимается (0 — мужчина, 1 — девушка, None — свободно)
    ('running-treadmill', -8.0, 2.4, -90, 0), ('running-treadmill', -8.0, 4.1, -90, None), ('walking-treadmill', -8.0, 5.8, -90, 1), ('running-treadmill', -8.0, 7.5, -90, None),
    ('elliptical-trainer', -8.1, 9.6, -90, 1), ('elliptical-trainer', -8.1, 11.2, -90, None), ('bicycling-stationary', -7.9, 12.9, -90, None), ('step-mill', -8.0, 14.6, -90, None),
    ('rowing-stationary', -4.6, 2.6, 180, None),
    ('wide-grip-lat-pulldown', -3.9, 6.4, 0, None), ('butterfly', -1.4, 6.4, 0, 0), ('leverage-chest-press', 1.1, 6.4, 0, None), ('leg-extensions', 3.6, 6.4, 0, 1), ('seated-cable-rows', 6.2, 6.2, 0, None),
    ('leg-press', 7.8, 10.2, -90, None), ('smith-machine-squat', 7.9, 13.2, -90, None),
    ('barbell-bench-press-medium-grip', -3.6, 10.4, 0, 0), ('barbell-bench-press-medium-grip', -1.2, 10.4, 0, None), ('seated-dumbbell-press', 1.4, 10.6, 0, None),
    ('dumbbell-bicep-curl', 3.4, 12.6, 180, 1), ('kettlebell-swing', 5.2, 11.0, 0, None), ('barbell-squat', -5.2, 13.0, 180, None),
]


def gym():
    h.fresh('gym', (20, 16), 4.2)
    basics()
    greens()
    for n, c in (('dark', (30, 31, 34)), ('mat', (40, 40, 44)), ('white', (232, 234, 236)), ('concrete', (142, 142, 144)), ('ceiling', (34, 35, 38)), ('black', (20, 20, 22)), ('Pad', (26, 26, 30)), ('PadR', (176, 58, 26)), ('turf', (48, 92, 46)), ('line', (236, 238, 236)), ('box_a', (150, 116, 78)), ('leather', (150, 34, 30)), ('Rubber', (18, 18, 20)), ('Frame', (56, 60, 66)), ('Cable', (90, 92, 96)), ('orange', (238, 104, 28)), ('grey', (120, 124, 130)), ('towel', (238, 240, 242)),
                 ('blue', (50, 120, 200)), ('lime', (150, 206, 50)), ('pink', (226, 86, 140)), ('oak', (190, 150, 104))):
        mat(n, c)
    mat('Metal', (190, 194, 200), 'metal')
    mat('glow_lamp', (246, 250, 255), 'glow', glow=6)
    mat('glow_orange', (255, 120, 40), 'glow', glow=4)
    mat('mirror', (120, 124, 130), 'screen', glow=0.0)
    mat('screen_run', (120, 200, 255), 'screen', glow=0.5)
    mat('screen_ad', (255, 200, 150), 'screen', glow=0.8)
    tiled('floor', 'textures-plastic-and-rubber', 'rubber_tiles', 2.0, (1.0, 1.0, 1.04), 1.5)
    tiled('slats', 'textures-wood-3', 'synthetic_wood', 0.9, (1.2, 1.0, 0.8), 1.1)
    h.furniture(('Ottoman_01', 'furniture', 700), ('modern_arm_chair_01', 'furniture', 1300))
    W, D, H = 10, 16, 4.2
    h.room('floor', dict(s='concrete', n='dark', w='concrete', e='concrete'), 'ceiling', [('s', 9.15, 10.85, 0, 2.45), ('w', 1.4, 15.4, 0.35, 3.3)], 'black')
    door(frame='black')
    window('w', 1.4, 14.0, 0.35, 3.3, 'black', 7)
    # зеркало во всю стену
    plane('mirror', (-W + 1.2, D - 0.03, 0.32), (17.6, 0, 0), (0, 0, 2.5))
    for x in np.linspace(-W + 1.2, W - 1.2, 7):
        rbox('steel', (0.015, 0.02, 2.5), (x, D - 0.03, 1.57), 0.001)
    rbox('glow_orange', (17.6, 0.03, 0.03), (0, D - 0.03, 2.86), 0.002)
    words('КҮШ · ЖІГЕР · ҚАЙРАТ', 0.5, (0, D - 0.05, 3.5), 'white', depth=0.02)
    # соты из света
    for x in (-5.6, -1.9, 1.9, 5.6):
        for y in (3.4, 7.8, 12.2):
            r = 1.05
            for i in range(6):
                a, b = math.radians(60 * i), math.radians(60 * i + 60)
                m = Vector(((math.cos(a) + math.cos(b)) * r / 2 + x, (math.sin(a) + math.sin(b)) * r / 2 + y, H - 0.5))
                rbox('glow_lamp', (r * 0.96, 0.05, 0.04), m, 0.004, rot=(0, 0, a + math.radians(120)))
            for a in (0, 2.09, 4.19):
                rod('black', (x + math.cos(a) * r, y + math.sin(a) * r, H - 0.48), (x + math.cos(a) * r, y + math.sin(a) * r, H), 0.004, 4)
            lamp(x, y, H - 0.56, 190, 2.0, (244, 248, 255))
    for x in (-7.5, 0, 7.5):
        rbox('black', (0.36, 15.6, 0.3), (x, 8, H - 0.16), 0.01)
    # оранжевая полоса и цифры зон
    rbox('orange', (0.02, 13.6, 0.18), (W - 0.012, 8, 2.6), 0.002)
    with at(W - 0.02, 11.4, -90):
        words('NIGHT FIT', 0.62, (0, 0, 3.2), 'orange', depth=0.02)
    # тренажёры
    PLAN['stations'] = []
    for name, x, y, turn, who in STATIONS:
        machine(name, x, y, turn, who)
    # гантельный ряд у зеркала
    for z in (0.32, 0.72):
        rbox('Frame', (6.4, 0.42, 0.05), (2.6, D - 0.5 + z * 0.2, z), 0.008, rot=(0.25, 0, 0))
        for i in range(16):
            dumbbell(-0.35 + i * 0.4, D - 0.52 + z * 0.2, z + 0.1, 0.05 + 0.003 * i + (0.02 if z < 0.5 else 0))
    for x in (-0.5, 2.6, 5.7):
        rbox('Frame', (0.07, 0.5, 0.8), (x, D - 0.36, 0.4), 0.008)
    solid(-0.7, D - 0.75, 6, D, 1.0)
    # стойка с блинами, мячи, коврики
    for x in (-7.4, -6.2):
        rbox('Frame', (0.08, 0.5, 1.3), (x, D - 0.5, 0.65), 0.01)
        for z in (0.4, 0.8, 1.2):
            for s in (-1, 1):
                for k in range(3):
                    with at(x + s * (0.1 + k * 0.055), D - 0.5, 90, z):
                        plate(0.21 - (z - 0.4) * 0.07)
        around(x, D - 0.5, 0.6, 0.5, 1.3)
    for i, (m, r) in enumerate((('blue', 0.33), ('orange', 0.3), ('grey', 0.34))):
        ball(m, r, (W - 0.42, 0.6 + i * 0.72, r + 0.02), sub=3)
        around(W - 0.42, 0.6 + i * 0.72, 0.5, 0.5, 0.6)
    for i, m in enumerate(('lime', 'pink', 'blue', 'orange')):
        lathe(m, [(0.065, 0), (0.065, 0.62)], (W - 0.2, 3.0 + i * 0.16, 0.02), 14)
    # дорожка с искусственной травой, груши, тумбы, гири
    rbox('turf', (2.4, 6.4, 0.02), (8.2, 4.6, 0.01), 0.004)
    for k in range(9):
        rbox('line', (0.5 if k % 2 else 1.1, 0.05, 0.022), (8.2, 1.7 + k * 0.72, 0.011), 0.001)
    for s in (-1, 1):
        rbox('line', (0.05, 6.4, 0.022), (8.2 + s * 1.17, 4.6, 0.011), 0.001)
    for x in (4.9, 6.6):
        rod('Metal', (x, 13.3, 2.35), (x, 13.3, H), 0.012, 6)
        lathe('leather', [(0, 0), (0.17, 0.02), (0.185, 0.08), (0.185, 1.2), (0.17, 1.26), (0, 1.28)], (x, 13.3, 0.95), 24, caps=False)
        for z in (1.15, 2.0):
            lathe('black', [(0.187, 0), (0.187, 0.08)], (x, 13.3, z), 24, caps=False)
        for a in range(4):
            rod('Metal', (x + math.cos(a * 1.57) * 0.16, 13.3 + math.sin(a * 1.57) * 0.16, 2.22), (x, 13.3, 2.5), 0.006, 5)
        around(x, 13.3, 0.35, 0.35, 2.2)
    for i, z in enumerate((0.5, 0.6, 0.75)):
        rbox('box_a', (0.75, 0.6, z), (5.0 + i * 0.95, 3.4, z / 2), 0.01)
        around(5.0 + i * 0.95, 3.4, 0.75, 0.6, z)
    for i in range(6):
        x, r = -4.9 + i * 0.42, 0.085 + i * 0.008
        ball(('orange', 'lime', 'blue', 'pink', 'grey', 'black')[i], r, (x, D - 0.45, r), (1, 1, 0.92))
        tube('Rubber', [(x - r * 0.55, D - 0.45, r * 1.6), (x - r * 0.62, D - 0.45, r * 2.5), (x + r * 0.62, D - 0.45, r * 2.5), (x + r * 0.55, D - 0.45, r * 1.6)], 0.014, 7, 4)
    solid(-5.1, D - 0.6, -2.6, D, 0.4)
    # ресепшен
    with at(3.6, 1.6, 180):
        plane('slats', (-1.5, -0.35, 0), (3, 0, 0), (0, 0, 1.05))
        for s in (-1, 1):
            plane('slats', (s * 1.5, -0.35 * s, 0), (0, 0.7 * s, 0), (0, 0, 1.05))
        plane('black', (1.5, 0.35, 0), (-3, 0, 0), (0, 0, 1.0))
        rbox('white', (3.16, 0.84, 0.05), (0, 0, 1.075), 0.012)
        rbox('glow_orange', (3.0, 0.012, 0.02), (0, -0.36, 0.06), 0.002)
        words('Ресепшен', 0.2, (0, -0.362, 0.62), 'white', depth=0.01)
        rbox('black', (0.5, 0.03, 0.3), (0.7, 0.1, 1.32), 0.006)
        for k in range(4):
            rbox('towel', (0.3, 0.2, 0.045), (-0.9, 0.05, 1.125 + k * 0.047), 0.018)
    around(3.6, 1.6, 3.1, 0.8, 1.1)
    with at(3.6, 0.03, 180):
        rbox('black', (2.4, 0.05, 1.37), (0, -0.02, 2.1), 0.01)
        plane('screen_ad', (-1.18, -0.047, 1.43), (2.36, 0, 0), (0, 0, 1.33))
    # шкафчики и диваны
    for i in range(8):
        rbox('Frame' if i % 2 else 'grey', (0.44, 0.5, 1.95), (-8.6 + i * 0.45 + 0.0, 0.28, 0.98), 0.01)
        rbox('orange', (0.03, 0.02, 0.1), (-8.45 + i * 0.45, 0.02, 1.1), 0.003)
        words(str(i + 11), 0.09, (-8.6 + i * 0.45, 0.535, 1.6), 'white', 180, 0.003)
        rbox('steel', (0.02, 0.02, 0.12), (-8.45 + i * 0.45, 0.54, 1.05), 0.004)
    solid(-8.85, 0, -5.2, 0.55, 1.95)
    for x in (-1.6, -0.6):
        put('modern_arm_chair_01', x, 0.7, 180, size=0.95)
        seat(x, 0.75, 180)
        around(x, 0.65, 0.5, 0.5, 0.5)
    put('Ottoman_01', -3.0, 1.0, 0, size=0.8)
    seat(-3.4, 1.0, 180)
    around(-3.4, 1.0, 0.6, 0.4, 0.45)
    with at(W - 0.3, 8.5, -90):  # кулер
        rbox('white', (0.34, 0.34, 1.0), (0, 0, 0.5), 0.03, 2)
        lathe('blue', [(0.06, 0), (0.13, 0.06), (0.135, 0.34), (0.12, 0.38)], (0, 0, 1.0), 18)
    around(W - 0.3, 8.5, 0.4, 0.4, 1.3)
    plant(1.3, 0.55, 1.9)
    plant(6.4, 0.55, 2.0)
    strip(-W + 0.5, 8.4, 1.9, 13, 2.6, 90, (170, 196, 240), to=(0, 8.4, 0.8))
    person('Администратор Дана', look(1, 0, 1, 0, 0, 0xee681c), [3.6, 0.95], 180)
    person('Тренер Марат', look(0, 0, 0, 0, 1, 0xee681c), [2.0, 9.0], 40)
    return dict(eye=(0, 8, 1.8), sky=(0.055, 0.058, 0.066))


def plate(r):
    lathe('Rubber', [(0.03, -0.022), (r - 0.012, -0.022), (r, -0.012), (r, 0.012), (r - 0.012, 0.022), (0.03, 0.022)], (0, 0, 0), 20, rot=(math.pi / 2, 0, 0), caps=False)
    lathe('Metal', [(0.0, -0.024), (0.045, -0.024), (0.045, 0.024), (0.0, 0.024)], (0, 0, 0), 12, rot=(math.pi / 2, 0, 0), caps=False)


def dumbbell(x, y, z, r):
    with at(x, y, 90, z):
        for s in (-1, 1):
            lathe('Rubber', [(0, 0), (r, 0), (r + 0.006, 0.012), (r + 0.006, 0.068), (r, 0.08), (0, 0.08)], (s * 0.06 if s > 0 else -0.14, 0, 0), 6, rot=(0, math.pi / 2, 0), caps=False)
        rod('Metal', (-0.08, 0, 0), (0.08, 0, 0), 0.014, 6)


CARDIO = ('running-treadmill', 'walking-treadmill', 'elliptical-trainer', 'step-mill')
SIZE = (0.95, 0.93)  # фигуры библиотеки чуть выше людей игры: мужчина, девушка


def machine(name, x, y, turn, who):
    """Неподвижная часть тренажёра; ход рычагов и блинов — в moves.json."""
    from exercises import acc, load
    folder = Path(os.environ['MOVES']) / 'motions' / name
    j, b = load(folder / ('woman.glb' if who == 1 else 'man.glb'))
    lo, hi = [9, 9], [-9, -9]
    for node in j['nodes']:
        if node.get('name') != 'Station':
            continue
        for p in j['meshes'][node['mesh']]['primitives']:
            v = acc(j, b, p['attributes']['POSITION']) * SIZE[who or 0]
            f = acc(j, b, p['indices']).astype(int).reshape(-1, 3)
            me = bpy.data.meshes.new('m')
            me.from_pydata([(a, -c, d) for a, d, c in v], [], f.tolist())
            me.validate()
            for q in me.polygons:
                q.use_smooth = True
            me.set_sharp_from_angle(angle=math.radians(40))
            part = j['materials'][p['material']]['name']
            me.materials.append(h.MATS['PadR' if part == 'Pad' and name not in CARDIO else part])
            r = math.radians(turn)
            me.transform(Matrix.Translation((x, y, 0)) @ Matrix.Rotation(r, 4, 'Z'))
            o = bpy.data.objects.new('m', me)
            bpy.context.collection.objects.link(o)
            h.PARTS.append(o)
            low = [q.co for q in me.vertices if q.co.z < 1.2]
            for i in (0, 1):
                lo[i], hi[i] = min([lo[i], *(q[i] for q in low)]), max([hi[i], *(q[i] for q in low)])
    if lo[0] < 9:
        solid(lo[0] + 0.1, lo[1] + 0.1, hi[0] - 0.1, hi[1] - 0.1, 1.5)
    PLAN['stations'].append([name, x, y, turn, who])


HALLS = dict(lounge=lounge, restaurant=restaurant, kaspi=kaspi, freedom=freedom, gym=gym)
if __name__ == '__main__':
    OUT.mkdir(parents=True, exist_ok=True)
    for name in sys.argv[2:] or HALLS:
        h.bake(OUT, **HALLS[name]())
