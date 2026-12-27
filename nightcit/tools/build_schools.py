"""Школы Алматы отдельными моделями (как запускать — в build_landmarks.py).
Контуры и места входов настоящие (tools/landmarks.json, tools/schools.json), фасады приблизительные."""
import json
import math
import random

import bpy  # noqa: F401  (подключает mathutils)

from kit3d import ball, lathe, rbox, tube
from landmark_kit import HERE, WANT, OUTLINES, Side, block, cap, columns, dome, finish, quad

SCHOOLS = json.loads((HERE / 'schools.json').read_text())


def ring_of(name):
    ring = [(x, -z) for x, z in OUTLINES[name]]
    area = sum(a[0] * b[1] - b[0] * a[1] for a, b in zip(ring, ring[1:] + ring[:1]))
    return ring if area > 0 else ring[::-1]


def gate(name):
    """Стена со входом: Side и середина входа вдоль неё."""
    x, z, _, _, floors = SCHOOLS[name]
    ring = ring_of(name)
    best = min((Side(a, b) for a, b in zip(ring, ring[1:] + ring[:1]) if math.dist(a, b) > 6), key=lambda s: math.dist(s.at(s.long / 2, 0)[:2], (x, -z)))
    return ring, best, best.long / 2, floors


def flags(side, m, o, n=2):
    for k in range(n):
        u = m + (k - (n - 1) / 2) * 3 + 13
        tube('lm_grey', [side.at(u, 0, o), side.at(u, 9.5, o)], (0.08, 0.05), 8, 1)
        side.box(('lm_blue', 'lm_yellow')[k % 2], u + 0.06, u + 2.1, 8.2, 9.3, o - 0.02, o + 0.02)


def modern(name, wall, accents, title, floors=3, hall=True, glass=11, top='lm_white'):
    """Новая школа: ленты окон, цветные рамы, стеклянный вестибюль."""
    ring, s, m, known = gate(name)
    high = (known or floors) * 3.7 + 0.6
    block(ring, 0, high, wall, 'lm_window', 3.7, 4.2, 0.8, 0.52, parapet=0.9, base=0.6, cornice=top)
    walls = [q for q in (Side(a, b) for a, b in zip(ring, ring[1:] + ring[:1]) if math.dist(a, b) > 9)]
    for i, q in enumerate(walls):
        for k in range(max(1, int(q.long / 14))):  # цветные рамы вокруг окон
            u, c = (k + 0.5) * q.long / max(1, int(q.long / 14)), accents[(i + k) % len(accents)]
            if q is not s and math.dist(q.at(u, 0)[:2], s.at(m, 0)[:2]) > 10 or abs(u - m) > glass:
                z0 = 1.0 + ((i + k) % 2) * 3.7
                for a, b, c0, d in ((u - 3.2, u - 2.8, z0, z0 + 3.3), (u + 2.8, u + 3.2, z0, z0 + 3.3), (u - 3.2, u + 3.2, z0 + 3.3, z0 + 3.7), (u - 3.2, u + 3.2, z0 - 0.4, z0)):
                    q.box(c, a, b, c0, d, 0, 0.7)
    g = min(glass, s.long / 2 - 1)
    if hall:
        s.box(top, m - g, m + g, 0, high + 2.6, -1, 2.2)
        s.glass(m - g + 0.7, m + g - 0.7, 0.5, high + 1.6, max(5, int(g)), 4, 2.3, frame='lm_dark')
    out = 2.2 if hall else 0
    s.box(accents[0], m - g * 0.7, m + g * 0.7, 3.7, 4.3, out, out + 4.4)
    for u in (m - g * 0.6, m + g * 0.6):
        s.box('lm_white', u - 0.25, u + 0.25, 0, 3.7, out + 3.4, out + 3.9)
    s.box('lm_granite', m - g * 0.8, m + g * 0.8, 0, 0.35, out, out + 5.4)
    s.sign(title, 'lm_sign_blue', m, high + 3.6, 1.7, out - 0.2, 0.2)
    flags(s, m, out + 7)
    return ring, s, m, high


def classic(name, wall, trim, title, floors=3, tall=8.6):
    """Старая школа центра: штукатурка, карниз, портик с фронтоном."""
    ring, s, m, known = gate(name)
    high = (known or floors) * 4.1 + 1
    block(ring, 0, high, wall, 'lm_window', 4.1, 3.4, 0.46, 0.6, parapet=0.6, base=0.9, cornice=trim)
    for q in (Side(a, b) for a, b in zip(ring, ring[1:] + ring[:1])):
        if q.long > 6:
            q.box(trim, 0, q.long, 0, 0.9, 0, 0.25)
            q.box(trim, 0, q.long, 4.7, 5.1, 0, 0.2)
            for u in (0.4, q.long - 0.4):
                q.box(trim, u - 0.4, u + 0.4, 0.9, high, 0, 0.22)
    w = min(9, s.long / 2 - 1)
    s.box('lm_granite', m - w, m + w, 0, 0.9, 0, 4.6)
    for i in range(4):
        s.box('lm_granite', m - w + 1, m + w - 1, 0, 0.9 * (1 - (i + 1) / 5), 0, 5 + i * 0.45)
    s.columns(m - w + 1.2, m + w - 1.2, 6, 0.9, high - 1, 0.5, 3.8, trim)
    s.box(trim, m - w, m + w, high - 1, high + 0.6, -0.4, 4.6)
    s.shape(trim, [(m - w, high + 0.6), (m + w, high + 0.6), (m, high + 0.6 + w * 0.36)], -1, 4.2)
    for u in (m - 3.4, m, m + 3.4):
        s.arch(u, 1.0, 4.6, 2.0, 'lm_brown', 'lm_curtain', 0.12)
    s.sign(title, 'lm_gold', m, high - 0.2, 1.0, 4.65, 0.1)
    flags(s, m, 8, 1)
    return ring, s, m, high


def middle(ring):
    return sum(p[0] for p in ring) / len(ring), sum(p[1] for p in ring) / len(ring)


RED, BLUE, GREEN, GOLD, TEAL = 'lm_red', 'lm_blue', 'lm_green', 'lm_yellow', 'lm_turquoise'
made = lambda name: not WANT or name in WANT

if made('rfmsh'):  # физмат: белый корпус и купол обсерватории
    ring, s, m, high = modern('rfmsh', 'lm_white', [BLUE, 'lm_grey'], 'ФИЗИКА-МАТЕМАТИКА МЕКТЕБІ', 4)
    x, y, _ = s.at(m + 16, 0, -7)
    lathe('lm_grey', [(3.6, high), (3.6, high + 3)], (x, y, 0), 20)
    dome('lm_white', x, y, high + 3, 3.7, seg=20)
    s.box('lm_dark', m + 15.4, m + 16.6, high + 3.4, high + 6.2, -4, -3.4)
    finish('lm_rfmsh', 0)
if made('nis'):
    modern('nis', 'lm_concrete', [GREEN, 'lm_white'], 'ЗИЯТКЕРЛІК МЕКТЕБІ', 3)
    finish('lm_nis', 0)
if made('nis_hbn'):
    modern('nis_hbn', 'lm_white', [GREEN, TEAL], 'ЗИЯТКЕРЛІК МЕКТЕБІ', 3, glass=9)
    finish('lm_nis_hbn', 0)
if made('ktl'):
    modern('ktl', 'lm_beige', [TEAL, 'lm_white'], 'БІЛІМ ЛИЦЕЙІ', 4, glass=8)
    finish('lm_ktl', 0)
if made('haileybury'):  # английская школа: кирпич, белые углы, башенка с часами
    ring, s, m, known = gate('haileybury')
    high = (known or 3) * 4 + 0.8
    block(ring, 0, high, 'lm_brown', 'lm_window', 4, 3.4, 0.48, 0.58, parapet=0.4, base=0.6, cornice='lm_white')
    for q in (Side(a, b) for a, b in zip(ring, ring[1:] + ring[:1])):
        n = max(1, int(q.long / 16))
        for k in range(n):
            u = (k + 0.5) * q.long / n
            q.box('lm_white', u - 3.4, u - 2.9, 0, high, 0, 0.3)
            q.box('lm_white', u + 2.9, u + 3.4, 0, high, 0, 0.3)
            q.shape('lm_brown', [(u - 3.8, high), (u + 3.8, high), (u, high + 3.4)], -2.5, 0.4)
    s.box('lm_white', m - 4, m + 4, 0, high + 5, -5, 3)
    s.glass(m - 2.6, m + 2.6, 0.5, high - 1, 4, 3, 3.1, frame='lm_dark')
    s.sign('SCHOOL', 'lm_dark', m, high + 0.4, 1.1, 3.1, 0.08)
    x, y, _ = s.at(m, 0, -1)
    lathe('lm_white', [(3.4, high + 5), (3.0, high + 9), (3.4, high + 9.3)], (x, y, 0), 4, rot=(0, 0, s.face + math.pi / 4))
    lathe('lm_blue', [(3.4, high + 9.3), (0.2, high + 14.5)], (x, y, 0), 4, rot=(0, 0, s.face + math.pi / 4))
    flags(s, m, 9)
    finish('lm_haileybury', 0)
if made('miras'):
    modern('miras', 'lm_sand', ['lm_brown', TEAL], 'МИРАС МЕКТЕБІ', 3, glass=13)
    finish('lm_miras', 0)
if made('kis'):
    modern('kis', 'lm_yellow', [BLUE, RED], 'INTERNATIONAL SCHOOL', 3, top='lm_beige')
    finish('lm_kis', 0)
if made('intl_school'):
    modern('intl_school', 'lm_white', [RED, 'lm_grey'], 'ХАЛЫҚАРАЛЫҚ МЕКТЕП', 2, glass=13)
    finish('lm_intl_school', 0)
for name, wall, title in (('gym12', 'lm_yellow', '№12 ГИМНАЗИЯ'), ('gym159', 'lm_beige', '№159 ГИМНАЗИЯ'), ('lyceum28', 'lm_sand', '№28 ЛИЦЕЙ'), ('gym56', 'lm_turquoise', '№56 ГИМНАЗИЯ')):
    if made(name):
        classic(name, wall, 'lm_white', title)
        finish(f'lm_{name}', 0)
for name, wall, colors, title in (('lyceum131', 'lm_white', [GOLD, BLUE], '№131 МЕКТЕП-ЛИЦЕЙ'), ('lyceum178', 'lm_beige', [GREEN, RED], '№178 ЛИЦЕЙ'), ('valikhanov', 'lm_sand', [BLUE, 'lm_white'], 'ШОҚАН УӘЛИХАНОВ МЕКТЕБІ'),
                                  ('gym138', 'lm_white', [RED, GOLD], '№138 ГИМНАЗИЯ'), ('gym140', 'lm_yellow', ['lm_white', GREEN], '№140 ГИМНАЗИЯ'), ('gym30', 'lm_white', [TEAL, GOLD], '№30 МЕКТЕП-ГИМНАЗИЯ')):
    if made(name):
        modern(name, wall, colors, title, 3, glass=8)
        finish(f'lm_{name}', 0)
