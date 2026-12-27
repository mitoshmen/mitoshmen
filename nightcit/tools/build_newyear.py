"""Новогодний город: ёлка на площади, снежинка на фонарный столб, гирлянда через улицу. Запуск: python tools/build_newyear.py [выход.glb] [проба.png]
Материалы blink_* мигают, glow_* светятся ночью (public/js/drive/stock.js)."""
import math
import random
import sys
from pathlib import Path

import bpy
import bmesh
from mathutils import Vector

from kit3d import MATS, PARTS, ball, finish, horns, lathe, mat, move, obj_from, rbox, ribbon, tube

OUT = Path(sys.argv[1]) if len(sys.argv) > 1 else Path(__file__).resolve().parent.parent / 'public' / 'models' / 'newyear.glb'
random.seed(7)
for name, color, *more in (
    ('needles', (26, 74, 48), 0.95), ('needles_light', (44, 104, 66), 0.95), ('snow', (238, 243, 250), 0.95), ('trunk', (92, 62, 40), 0.9), ('gold', (232, 178, 66), 0.4, 0.4), ('red', (196, 28, 38), 0.5),
    ('teal', (22, 128, 140), 0.6), ('white', (232, 234, 234), 0.7), ('steel', (120, 126, 134), 0.5, 0.4), ('wood', (150, 98, 56), 0.7),
    ('glow_star', (255, 214, 110), 0.5), ('glow_cold', (196, 224, 255), 0.5), ('glow_warm', (255, 200, 120), 0.5), ('glow_red', (255, 62, 70), 0.5), ('glow_teal', (70, 230, 235), 0.5),
    ('blink_red', (255, 52, 48), 0.5), ('blink_gold', (255, 196, 70), 0.5), ('blink_blue', (70, 130, 255), 0.5), ('blink_green', (60, 240, 120), 0.5), ('blink_white', (255, 244, 220), 0.5)):
    mat(name, color, *more)
TAU = math.tau

# ---------- ёлка 15 м: ярусы мохнатых лап, на концах снег
def tier(z, r, h, n, turn):
    """ярус: n отдельных лап, каждая — изогнутый лист с опущенным концом"""
    bm, sn = bmesh.new(), bmesh.new()
    for i in range(n):
        a = turn + i / n * TAU + random.uniform(-0.05, 0.05)
        long, wide = r * random.uniform(0.9, 1.06), TAU / n * r * 0.62
        d, s = Vector((math.cos(a), math.sin(a), 0)), Vector((-math.sin(a), math.cos(a), 0))
        rows = []
        for t, w, up in ((0.0, 0.25, h), (0.4, 0.8, h * 0.52), (0.75, 1.0, h * 0.2), (0.93, 0.62, h * 0.03), (1.06, 0.06, -h * 0.1)):
            c = d * (long * t) + Vector((0, 0, z + up))
            rows.append((c + s * wide * w - Vector((0, 0, 0.16 * w)), c + Vector((0, 0, 0.1 * w)), c - s * wide * w - Vector((0, 0, 0.16 * w))))
        v = [[bm.verts.new(p) for p in row] for row in rows]
        for q, p in zip(v, v[1:]):
            bm.faces.new((q[0], p[0], p[1], q[1]))
            bm.faces.new((q[1], p[1], p[2], q[2]))
        if random.random() < 0.8:  # шапка снега на лапе
            up = Vector((0, 0, 0.05))
            w = [[sn.verts.new(row[1] + (p - row[1]) * k + up) for p, k in zip(row, (0.7, 1, 0.7))] for row in rows[1:4]]
            for q, p in zip(w, w[1:]):
                sn.faces.new((q[0], p[0], p[1], q[1]))
                sn.faces.new((q[1], p[1], p[2], q[2]))
    for b, m in ((bm, 'needles' if turn % 1 < 0.5 else 'needles_light'), (sn, 'snow')):
        for f in b.faces:
            f.normal_update()
            if f.normal.z < 0:
                f.normal_flip()
        me = bpy.data.meshes.new('m')
        b.to_mesh(me)
        b.free()
        me.materials.append(MATS[m])
        o = bpy.data.objects.new('o', me)
        bpy.context.collection.objects.link(o)
        PARTS.append(o)

LEVELS, HEIGHT = 13, 12.6
radius = lambda z: 4.3 * (1 - (z - 1.5) / (HEIGHT + 0.3)) ** 0.92 + 0.14  # огибающая ёлки
lathe('trunk', [(0.34, 0), (0.28, 3), (0.1, 12.5)], seg=8)
lathe('needles', [(3.2, 2.0), (2.3, 5.0), (1.3, 9.0), (0.05, 14.2)], seg=14, caps=False)  # темнота внутри
for i in range(LEVELS):
    z = 1.5 + i * HEIGHT / LEVELS
    tier(z, radius(z), 1.55 - i * 0.045, max(7, 17 - i), i * 0.37)
# гирлянда спиралью, лампы мигают четырьмя цветами
hues = ['blink_gold', 'blink_red', 'blink_blue', 'blink_green', 'blink_white']
for k in range(150):
    t = k / 150
    z = 1.7 + (HEIGHT - 0.6) * t ** 0.86
    a = t * TAU * 9.5
    r = radius(z) * 0.93
    ball(hues[k % 5], 0.115, (math.cos(a) * r, math.sin(a) * r, z + 0.42), sub=1)
for k in range(46):  # шары
    t = (k + 0.5) / 46
    z, a = 1.8 + (HEIGHT - 2) * t, k * 2.4
    r = radius(z) * 0.98
    at = (math.cos(a) * r, math.sin(a) * r, z + 0.05)
    ball(['red', 'gold', 'teal', 'red', 'gold'][k % 5], 0.25 - 0.08 * t, at, sub=2)
# звезда из восьми лучей — как в казахском орнаменте
bm = bmesh.new()
mid = [bm.verts.new((0, s * 0.2, 15.0)) for s in (-1, 1)]
rim = [bm.verts.new((math.sin(i / 16 * TAU) * r, 0, 15.0 + math.cos(i / 16 * TAU) * r)) for i in range(16) for r in ((1.0 if i % 4 == 0 else 0.72) if i % 2 == 0 else 0.34,)]
for i in range(16):
    bm.faces.new((mid[0], rim[i], rim[(i + 1) % 16]))
    bm.faces.new((mid[1], rim[(i + 1) % 16], rim[i]))
obj_from(bm, 'glow_star', smooth=False)
# тумба с орнаментом и подарки
lathe('white', [(2.7, 0), (2.7, 0.9), (2.55, 1.0), (0.3, 1.0)], seg=32)
lathe('snow', [(2.62, 0.98), (2.3, 1.12), (0.3, 1.2)], seg=32)
for z in (0.14, 0.84):
    lathe('gold', [(2.72, z - 0.03), (2.76, z), (2.72, z + 0.03)], seg=32, caps=False)
for i in range(12):
    a = i / 12 * TAU
    before = len(PARTS)
    for line in horns(0.62):
        ribbon('red' if i % 2 else 'teal', [(x, z + 0.18) for x, z in line], 0.05, 0, 0.012)
    for o in PARTS[before:]:
        move(o, (0, -2.72, 0))
        move(o, rot=(0, 0, a))
for i in range(11):
    a, r, s = i * 0.57 + 0.2, 3.35 + (i % 3) * 0.45, 0.5 + (i * 7 % 5) * 0.11
    box, bow = [('red', 'gold'), ('teal', 'white'), ('gold', 'red'), ('white', 'red')][i % 4]
    x, y, q = math.cos(a) * r, math.sin(a) * r, i * 0.8
    rbox(box, (s, s, s * 0.8), (x, y, s * 0.4), 0.03, 1, (0, 0, q))
    rbox(bow, (s * 1.03, s * 0.16, s * 0.83), (x, y, s * 0.4), 0.01, 1, (0, 0, q))
    rbox(bow, (s * 0.16, s * 1.03, s * 0.83), (x, y, s * 0.4), 0.01, 1, (0, 0, q))
    rbox('snow', (s * 0.9, s * 0.9, 0.06), (x, y, s * 0.82), 0.025, 1, (0, 0, q))
finish('ny_tree', rays=20, reach=1.4, strength=0.6)

# ---------- снежинка на столб: стоит сбоку, плоскостью к водителю
def arm(material, a, length, r=0.022, y=0.0, z0=0.0):
    d = Vector((math.cos(a), 0, math.sin(a)))
    tube(material, [d * 0.16 + Vector((0, y, z0)), d * length + Vector((0, y, z0))], r, 3, 1)
    for t, k in ((0.45, 0.24), (0.68, 0.32), (0.88, 0.17)):
        p = d * length * t + Vector((0, y, z0))
        for s in (-1, 1):
            e = Vector((math.cos(a + s * 0.9), 0, math.sin(a + s * 0.9)))
            tube(material, [p, p + e * k * length], r * 0.85, 3, 1)

for i in range(6):
    arm('glow_cold', i / 6 * TAU + TAU / 12, 0.92)
for i in range(6):
    a, b = i / 6 * TAU + TAU / 12, (i + 1) / 6 * TAU + TAU / 12
    tube('glow_teal', [(math.cos(a) * 0.3, 0, math.sin(a) * 0.3), (math.cos(b) * 0.3, 0, math.sin(b) * 0.3)], 0.02, 3, 1)
    ball('blink_white', 0.05, (math.cos(a) * 0.98, 0, math.sin(a) * 0.98), sub=1)
for z in (-0.5, 0.5):
    tube('steel', [(-1.25, 0, z), (-0.3, 0.02, z * 0.4)], 0.016, 4, 1)
finish('ny_flake')

# ---------- гирлянда через улицу: ширина 1, игра растягивает по X; провод провисает, вниз светящиеся нити
N = 28
sag = lambda t: -1.0 * (1 - (2 * t - 1) ** 2)
tube('steel', [(t / 10 - 0.5, 0, sag(t / 10)) for t in range(11)], 0.012, 4, 2)
for k in range(1, N):
    t, drop = k / N, (0.35, 0.8, 0.55, 1.15)[k % 4]
    x, z = t - 0.5, sag(t)
    for q in range(int(drop / 0.16)):
        o = ball('glow_warm' if k % 4 != 3 else 'blink_white', 0.045, (0, 0, 0), (1 / 16, 1, 1), 1)
        move(o, (x, 0, z - 0.1 - q * 0.16))
for x in (-0.25, 0, 0.25):  # три восьмилучевые звезды
    z = sag(x + 0.5) - 0.75
    for i in range(4):
        a, r = i / 4 * math.pi + math.pi / 2, 0.66 if i % 2 == 0 else 0.42
        o = tube('glow_star', [(-math.cos(a) * r, -0.03, -math.sin(a) * r), (math.cos(a) * r, -0.03, math.sin(a) * r)], 0.022, 4, 1)
        for v in o.data.vertices:
            v.co = (x + v.co.x / 16, v.co.y, z + v.co.z)
finish('ny_string')

things = [o for o in bpy.data.objects if o.type == 'MESH']
bpy.ops.export_scene.gltf(filepath=str(OUT), export_format='GLB', export_yup=True, export_apply=True, export_texcoords=False, export_vertex_color='ACTIVE', export_active_vertex_color_when_no_material=True)
print('готово', OUT, OUT.stat().st_size, [(o.name, len(o.data.polygons)) for o in things])
if len(sys.argv) > 2:
    from preview import show
    show(things, Path(sys.argv[2]))
