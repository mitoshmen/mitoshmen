"""Стройплощадка: этаж каркаса, верх с опалубкой, башенный кран, бытовка, бетономешалка, куча песка, поддоны. Запуск: python tools/build_yard.py [выход.glb] [пробная папка]
Этажи ставятся друг на друга (public/js/drive/yards.js), шаг 3,1 м. Имена материалов читает public/js/drive/stock.js."""
import math
import random
import sys
from pathlib import Path

import bpy
import bmesh
from mathutils import Vector

import kit3d
from kit3d import finish, lathe, mat, move, rbox

OUT = Path(sys.argv[1]) if len(sys.argv) > 1 else Path(__file__).resolve().parent.parent / 'public' / 'models' / 'yard.glb'
random.seed(8)
for name, color, *more in (('concrete', (150, 148, 142), 0.95), ('concrete_dark', (108, 107, 104), 0.95), ('block', (176, 170, 158), 0.95), ('brick', (128, 94, 80), 0.95), ('wood', (176, 134, 82), 0.9), ('film', (196, 160, 70), 0.8),
                           ('rebar', (104, 62, 42), 0.9), ('crane', (226, 160, 24), 0.6), ('grey', (120, 124, 130), 0.7), ('dark', (30, 32, 38), 0.8), ('white', (228, 230, 230), 0.7), ('blue', (28, 84, 150), 0.7), ('orange', (222, 108, 30), 0.7),
                           ('net', (40, 122, 78), 0.9), ('sand', (176, 146, 100), 0.95), ('snow', (238, 243, 250), 0.95), ('glass', (30, 40, 52), 0.3), ('glow_warm', (255, 214, 150), 0.6), ('lit_lamp', (255, 240, 210), 0.6), ('tint_cab', (236, 236, 236), 0.6)):
    mat(name, color, *more)
W, D, H = 24.0, 15.0, 3.1
XS, YS = (-11.6, -5.8, 0, 5.8, 11.6), (-7.1, 0, 7.1)


def crate(material, x0, x1, y0, y1, z0, z1, skip=''):
    """коробка без фасок; skip — невидимые грани: b низ, t верх, w назад, f вперёд, l и r бока"""
    v = [(x, y, z) for z in (z0, z1) for y in (y0, y1) for x in (x0, x1)]
    bm = bmesh.new()
    p = [bm.verts.new(c) for c in v]
    for k, f in {'b': (0, 2, 3, 1), 't': (4, 5, 7, 6), 'f': (0, 1, 5, 4), 'w': (2, 6, 7, 3), 'l': (0, 4, 6, 2), 'r': (1, 3, 7, 5)}.items():
        if k not in skip:
            bm.faces.new([p[i] for i in f])
    me = bpy.data.meshes.new('m')
    bm.to_mesh(me)
    bm.free()
    me.materials.append(kit3d.MATS[material])
    o = bpy.data.objects.new('o', me)
    bpy.context.collection.objects.link(o)
    kit3d.PARTS.append(o)
    return o


def bar(material, a, b, t=0.09):
    """прямая балка квадратного сечения из точки в точку"""
    a, b = Vector(a), Vector(b)
    d = b - a
    o = crate(material, -t / 2, t / 2, -t / 2, t / 2, 0, d.length, 'bt')
    o.data.transform(d.to_track_quat('Z', 'Y').to_matrix().to_4x4())
    o.data.transform(__import__('mathutils').Matrix.Translation(a))
    return o


def storey(closed):
    crate('concrete', -W / 2 - 0.3, W / 2 + 0.3, -D / 2 - 0.3, D / 2 + 0.3, H - 0.24, H)
    for x in XS:
        for y in YS:
            crate('concrete', x - 0.24, x + 0.24, y - 0.24, y + 0.24, 0, H - 0.24, 'bt')
    crate('concrete_dark', -2.8, 2.8, 1.2, 6.2, 0, H - 0.24, 'bt')  # лифты и лестница
    crate('glow_warm', -0.12, 0.12, -3.4, -3.2, H - 0.42, H - 0.25, 't')  # лампочка на этаже
    if not closed:
        for s in (-1, 1):  # временное ограждение края
            for z in (0.55, 1.1):
                crate('orange', -W / 2, W / 2, s * (D / 2 + 0.16) - 0.02, s * (D / 2 + 0.16) + 0.02, z - 0.07, z + 0.07, 'btlr')
                crate('orange', s * (W / 2 + 0.16) - 0.02, s * (W / 2 + 0.16) + 0.02, -D / 2, D / 2, z - 0.07, z + 0.07, 'btfw')
        for x, y in ((-8, -4), (4, -4.5), (8.5, 4)):
            crate('block', x - 0.6, x + 0.6, y - 0.5, y + 0.5, 0, 0.9, 'b')
        return
    # стены из блоков: простенки и пустые проёмы окон
    for s in (-1, 1):
        y0, y1 = sorted((s * 7.34, s * 7.1))
        for a, b in zip(XS, XS[1:]):
            m = (a + b) / 2
            crate('block', a + 0.24, m - 0.9, y0, y1, 0, H - 0.24, 'bt')
            crate('block', m + 0.9, b - 0.24, y0, y1, 0, H - 0.24, 'bt')
            crate('block', m - 0.9, m + 0.9, y0, y1, 0, 0.9, 'blr')
            crate('dark', m - 1.25, m + 1.25, s * 6.9 - 0.02, s * 6.9 + 0.02, 0.9, H - 0.24, 'btlrw' if s < 0 else 'btlrf')
        x0, x1 = sorted((s * 11.84, s * 11.6))
        for a, b in zip(YS, YS[1:]):
            crate('brick', x0, x1, a + 0.24, b - 0.24, 0, H - 0.24, 'bt')


storey(False)
finish('site_floor', rays=20, reach=1.8, strength=0.7)
storey(True)
finish('site_wall', rays=20, reach=1.8, strength=0.6)

# верх: арматура торчит, опалубка следующего этажа, поддон, снег
for x in XS:
    for y in YS:
        for dx, dy in ((-0.15, -0.15), (0.15, 0.15), (-0.15, 0.15), (0.15, -0.15)):
            bar('rebar', (x + dx, y + dy, 0), (x + dx * 1.2, y + dy * 1.2, 1.2 + random.random() * 0.4), 0.05)
crate('concrete_dark', -2.8, 2.8, 1.2, 6.2, 0, 1.9, 'b')
for x in (-8.7, -2.9):
    crate('film', x - 2.6, x + 2.6, -7.2, -7.05, 0, 2.6, 'b')
    for k in range(4):
        bar('wood', (x - 2.2 + k * 1.45, -7.0, 2.3), (x - 2.2 + k * 1.45, -5.6, 0), 0.1)
crate('wood', 5.5, 9.5, -5.6, -3.2, 0, 0.5, 'b')
crate('snow', 5.4, 9.6, -5.7, -3.1, 0.5, 0.6, 'b')
crate('snow', 2.9, 11.9, 0.8, 7.2, 0, 0.05, 'b')
finish('site_top', rays=16, reach=1.5, strength=0.5)

# башенный кран: стойка 46 м, стрела 38 м
MAST, B = 46, 0.85
for x in (-B, B):
    for y in (-B, B):
        crate('crane', x - 0.09, x + 0.09, y - 0.09, y + 0.09, 0, MAST, 'bt')
for k in range(23):
    z, s = k * 2, 1 if k % 2 else -1
    for f in (-B, B):
        bar('crane', (-B * s, f, z), (B * s, f, z + 2), 0.08)
        bar('crane', (f, -B * s, z), (f, B * s, z + 2), 0.08)
crate('concrete', -2.6, 2.6, -2.6, 2.6, 0, 0.7, 'b')
crate('crane', -1.1, 1.1, -1.1, 1.1, MAST, MAST + 0.6)
crate('white', 0.95, 2.4, -0.8, 0.8, MAST - 1.4, MAST + 0.7)  # кабина
crate('glass', 1.0, 2.35, -0.84, -0.8, MAST - 0.6, MAST + 0.5, 'w')
crate('glass', 2.4, 2.44, -0.7, 0.7, MAST - 0.6, MAST + 0.5, 'l')
T = MAST + 7
for y in (-0.6, 0.6):
    bar('crane', (-0.6, y, MAST + 0.6), (0, 0, T), 0.14)
    bar('crane', (0.6, y, MAST + 0.6), (0, 0, T), 0.14)
Z = MAST + 0.8
for y in (-0.6, 0.6):
    bar('crane', (0, y, Z), (38, y, Z), 0.14)
    bar('crane', (0, y, Z), (-12, y, Z), 0.14)
bar('crane', (0.5, 0, Z + 1.2), (37, 0, Z + 1.2), 0.14)
for k in range(24):
    x = 0.6 + k * 1.52
    for y in (-0.6, 0.6):
        bar('crane', (x, y, Z), (x + 0.76, 0, Z + 1.2), 0.06)
        bar('crane', (x + 0.76, 0, Z + 1.2), (x + 1.52, y, Z), 0.06)
for x in (13, 29):
    bar('dark', (0, 0, T), (x, 0, Z + 1.2), 0.07)
bar('dark', (0, 0, T), (-11, 0, Z), 0.07)
crate('concrete_dark', -12, -9, -0.75, 0.75, Z - 1.9, Z + 0.4)
crate('grey', 21, 22.4, -0.5, 0.5, Z - 0.35, Z)  # тележка и крюк
for y in (-0.2, 0.2):
    bar('dark', (21.7, y, Z), (21.7, y, Z - 17), 0.05)
crate('orange', 21.4, 22, -0.25, 0.25, Z - 17.8, Z - 17)
finish('site_crane', rays=8, reach=1.0, strength=0.25)

# бытовки в два этажа
for k, m in enumerate(('blue', 'white')):
    z = k * 2.6
    crate(m, -3, 3, -1.2, 1.2, z + 0.12, z + 2.6, '')
    crate('dark', -3.02, 3.02, -1.22, 1.22, z, z + 0.14, '')
    crate('glow_warm', -2.2, -0.9, -1.23, -1.2, z + 1.1, z + 1.9, 'w')
    crate('white' if k == 0 else 'blue', 0.6, 1.5, -1.24, -1.2, z + 0.14, z + 2.15, 'w')
crate('snow', -3.05, 3.05, -1.25, 1.25, 5.2, 5.36, 'b')
crate('grey', -0.2, 3.1, -2.1, -1.25, 2.62, 2.7)
for x in (-0.15, 3.05):
    bar('grey', (x, -2.05, 0), (x, -2.05, 3.7), 0.07)
crate('grey', -0.2, 3.1, -2.1, -2.05, 3.6, 3.66)
for k in range(9):
    crate('grey', -0.2 - (k + 1) * 0.28, -0.2 - k * 0.28, -2.1, -1.3, 2.62 - (k + 1) * 0.29, 2.66 - (k + 1) * 0.29)
finish('site_cabin', rays=16, reach=1.2, strength=0.55)

# бетономешалка: лицом к −Y
crate('dark', -1.0, 1.0, -4.1, 4.2, 0.75, 1.05)
rbox('tint_cab', (2.4, 1.9, 2.1), (0, -3.5, 1.95), 0.16, 2)
crate('glass', -1.08, 1.08, -4.47, -4.44, 1.95, 2.75, 'w')
for s in (-1, 1):
    x0, x1 = sorted((s * 1.205, s * 1.22))
    crate('glass', x0, x1, -4.1, -3.0, 1.95, 2.7, 'l' if s > 0 else 'r')
    crate('lit_lamp', s * 0.85 - 0.17, s * 0.85 + 0.17, -4.49, -4.45, 1.05, 1.25, 'w')
    for y in (-3.5, 1.4, 2.8):
        lathe('dark', [(0.18, -0.17), (0.5, -0.17), (0.52, -0.1), (0.52, 0.12), (0.46, 0.17), (0.18, 0.17)], (s * 1.03, y, 0.52), 14, rot=(0, math.pi / 2, 0))
        lathe('grey', [(0.0, 0), (0.26, 0.0)], (s * 1.21, y, 0.52), 10, rot=(0, s * math.pi / 2, 0), caps=False)
lathe('orange', [(0.5, -2.7), (0.95, -2.0), (1.22, -0.8), (1.22, 0.6), (0.85, 2.0), (0.45, 2.6)], (0, 0.75, 2.35), 16, rot=(-math.pi / 2 + 0.18, 0, 0))
crate('white', -0.5, 0.5, 3.4, 4.3, 1.9, 3.1)
crate('grey', -0.22, 0.22, 4.2, 5.0, 1.2, 1.35)
finish('site_mixer', rays=16, reach=1.2, strength=0.55)

# куча песка под снегом
bm = bmesh.new()
rings = [[bm.verts.new((math.cos(a / 14 * math.tau) * r * (1 + 0.14 * math.sin(a * 2.3 + r)), math.sin(a / 14 * math.tau) * r * 0.8 * (1 + 0.12 * math.cos(a * 1.7)), z)) for a in range(14)] for r, z in ((4, 0), (2.7, 1.2), (1.3, 2.2), (0.35, 2.7))]
for a, b in zip(rings, rings[1:]):
    for i in range(14):
        bm.faces.new((a[i], a[(i + 1) % 14], b[(i + 1) % 14], b[i]))
bm.faces.new(rings[-1])
from kit3d import obj_from
o = obj_from(bm, 'sand')
o.data.materials.append(kit3d.MATS['snow'])
for f in o.data.polygons:
    if f.center.z > 1.5 or (f.center.x > 0.5 and f.index % 3):
        f.material_index = 1
finish('site_heap', rays=12, reach=1.5, strength=0.4)

for i, x in enumerate((-1.7, 0, 1.7)):
    crate('wood', x - 0.65, x + 0.65, -0.6, 0.6, 0, 0.14, 'b')
    top = 1.0 + (i % 2) * 0.45
    crate(('brick', 'block', 'brick')[i], x - 0.58, x + 0.58, -0.52, 0.52, 0.14, top, 'b')
    crate('snow', x - 0.6, x + 0.6, -0.54, 0.54, top, top + 0.09, 'b')
for k in range(5):
    bar('rebar', (-2.6, 1.3 + k * 0.12, 0.16 + (k % 2) * 0.1), (2.6, 1.3 + k * 0.12, 0.16 + (k % 2) * 0.1), 0.08)
finish('site_pallets', rays=12, reach=1.0, strength=0.5)

things = [o for o in bpy.data.objects if o.type == 'MESH']
for o in things:
    o.data.calc_loop_triangles()
    print(o.name, len(o.data.loop_triangles), 'граней')
bpy.ops.export_scene.gltf(filepath=str(OUT), export_format='GLB', export_yup=True, export_apply=True, export_texcoords=False, export_vertex_color='ACTIVE', export_active_vertex_color_when_no_material=True)
print('готово', OUT, OUT.stat().st_size)
if len(sys.argv) > 2:  # пробные картинки
    from preview import show
    show(things, Path(sys.argv[2]))
