"""Вещи тёплых сезонов и дождя: прохожие в лёгкой одежде и под зонтами, вода в фонтане, цветы. Запуск: python tools/build_season.py [выход.glb].
Материалы: tint_* перекрашиваются у каждой копии, limb_* и arm_* качаются при ходьбе, water_* видны, пока нет снега, bloom_* — весной и летом."""
import math
import random
import sys
from pathlib import Path

import bpy
import bmesh
from mathutils import Matrix, Vector

from kit3d import ball, finish, lathe, mat, move, obj_from, rbox, tube

OUT = Path(sys.argv[1]) if len(sys.argv) > 1 else Path(__file__).resolve().parent.parent / 'public' / 'models' / 'season.glb'
rnd = random.Random(5)

mat('tint_top', (255, 255, 255), 0.9)
mat('tint_arm', (255, 255, 255), 0.9)
mat('arm_skin', (206, 156, 122), 0.8)
mat('skin', (206, 156, 122), 0.8)
mat('limb_jeans', (58, 78, 112), 0.95)
mat('limb_chino', (150, 134, 106), 0.95)
mat('limb_skin', (206, 156, 122), 0.8)
mat('limb_shoe', (226, 226, 224), 0.8)
mat('limb_boot', (30, 26, 26), 0.8)
mat('hair', (32, 24, 22), 0.9)
mat('hair_light', (92, 62, 38), 0.9)
mat('cap', (34, 44, 70), 0.9)
mat('bag', (52, 56, 60), 0.9)
mat('canopy_dark', (30, 34, 44), 0.5)
mat('canopy_red', (178, 30, 38), 0.5)
mat('canopy_blue', (32, 92, 150), 0.5)
mat('rib', (60, 62, 66), 0.4)
mat('water_top', (74, 122, 146), 0.1)
mat('water_jet', (226, 240, 250), 0.1)
mat('bloom_leaf', (62, 112, 44), 0.9)
mat('bloom_red', (206, 40, 46), 0.8)
mat('bloom_yellow', (246, 196, 44), 0.8)
mat('bloom_white', (246, 242, 246), 0.8)
mat('bloom_pink', (226, 96, 156), 0.8)


def limb(material, a, b, r0, r1, seg=6):
    a, b = Vector(a), Vector(b)
    lathe(material, [(r0, 0), (r1, (b - a).length)], seg=seg)
    o = bpy.context.collection.objects[-1]
    o.data.transform(Matrix.Translation(a) @ (b - a).to_track_quat('Z', 'Y').to_matrix().to_4x4())


def head(hair, long=False, cap=False):
    limb('skin', (0, 0, 1.44), (0, -0.005, 1.6), 0.052, 0.048, 7)
    ball('skin', 0.115, (0, -0.01, 1.66), (0.88, 0.98, 1.14), 2)
    ball(hair, 0.122, (0, 0.02, 1.705), (0.96, 1, 0.92), 2)
    if long:
        lathe(hair, [(0.05, 1.36), (0.105, 1.42), (0.12, 1.6), (0.1, 1.72)], (0, 0.05, 0), 8)
    if cap:
        ball('cap', 0.126, (0, 0.004, 1.735), (1, 1.04, 0.74), 2)
        rbox('cap', (0.17, 0.13, 0.016), (0, -0.155, 1.735), 0.007, 1, (0.16, 0, 0))


def legs(kind, bare_from=None):
    for s in (-1, 1):
        if kind == 'short':  # шорты: ниже колена голая нога
            limb('limb_chino', (s * 0.09, 0, 0.92), (s * 0.1, 0, 0.5), 0.098, 0.088, 7)
            limb('limb_skin', (s * 0.1, 0, 0.52), (s * 0.095, 0, 0.09), 0.055, 0.038)
        elif kind == 'dress':
            limb('limb_skin', (s * 0.07, 0, 0.62), (s * 0.07, 0, 0.08), 0.058, 0.036)
        else:
            limb(kind, (s * 0.09, 0, 0.92), (s * 0.095, 0, 0.1), 0.086, 0.056)
        shoe = 'limb_boot' if kind == 'limb_jeans' else 'limb_shoe'
        x = 0.07 if kind == 'dress' else 0.095
        rbox(shoe, (0.088, 0.25, 0.085), (s * x, -0.045, 0.047), 0.03)


def arms(sleeve, only=(-1, 1)):
    for s in only:
        shoulder, elbow, hand = Vector((s * 0.205, 0, 1.4)), Vector((s * 0.25, 0.01, 1.14)), Vector((s * 0.262, -0.045, 0.88))
        limb('tint_arm', shoulder, elbow if sleeve == 'short' else hand, 0.062, 0.054 if sleeve == 'short' else 0.044)
        if sleeve == 'short':
            limb('arm_skin', elbow + Vector((0, 0, 0.03)), hand, 0.04, 0.03)
        ball('arm_skin', 0.043, hand + Vector((0, -0.003, -0.035)), sub=1)


def torso(kind):
    if kind == 'dress':
        lathe('tint_top', [(0.29, 0.56), (0.215, 0.8), (0.15, 1.05), (0.185, 1.3), (0.16, 1.42), (0.06, 1.47)], seg=12, wave=0.05, folds=6)
    else:
        lathe('tint_top', [(0.17, 0.86), (0.172, 1.05), (0.2, 1.3), (0.175, 1.42), (0.07, 1.475)], seg=10)
        bpy.context.collection.objects[-1].data.transform(Matrix.Diagonal((1.08, 0.72, 1, 1)))


def umbrella(cloth, x, y, top):
    """Купол из восьми клиньев: край между спицами провисает."""
    bm = bmesh.new()
    rows, n = [(0.0, 0.0), (0.2, -0.035), (0.4, -0.13), (0.56, -0.27)], 16
    rings = []
    for r, z in rows[1:]:
        rings.append([bm.verts.new((math.cos(i / n * math.tau) * r * (1 if i % 2 == 0 else 0.955), math.sin(i / n * math.tau) * r * (1 if i % 2 == 0 else 0.955), z + (0.028 * r / 0.56 if i % 2 else 0))) for i in range(n)])
    peak = bm.verts.new((0, 0, 0))
    for i in range(n):
        bm.faces.new((peak, rings[0][i], rings[0][(i + 1) % n]))
        for a, b in zip(rings, rings[1:]):
            bm.faces.new((a[i], b[i], b[(i + 1) % n], a[(i + 1) % n]))
    low = bmesh.ops.duplicate(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:])['geom']  # изнанка: снизу ткань тоже видна
    bmesh.ops.translate(bm, vec=(0, 0, -0.006), verts=[v for v in low if isinstance(v, bmesh.types.BMVert)])
    under = [f for f in low if isinstance(f, bmesh.types.BMFace)]
    top_faces = [f for f in bm.faces if f not in set(under)]
    me = bpy.data.meshes.new('m')
    for f in top_faces:
        f.normal_update()
        if f.normal.z < 0:
            f.normal_flip()
    for f in under:
        f.normal_update()
        if f.normal.z > 0:
            f.normal_flip()
    bm.to_mesh(me)
    bm.free()
    from kit3d import MATS, PARTS
    me.materials.append(MATS[cloth])
    o = bpy.data.objects.new('o', me)
    bpy.context.collection.objects.link(o)
    PARTS.append(o)
    lean = Matrix.Translation((x, y, top)) @ Matrix.Rotation(0.12, 4, 'X')
    o.data.transform(lean)
    tube('rib', [(x, y, top + 0.05), (x, y + 0.02, top - 0.4), (x, y + 0.06, 1.12)], 0.011, 5, 2)
    for i in range(8):
        a = i / 8 * math.tau
        limb('rib', lean @ Vector((math.cos(a) * 0.55, math.sin(a) * 0.55, -0.28)), lean @ Vector((0, 0, -0.02)), 0.004, 0.004, 3)


def person(name, body, sleeve, bottom, hair, long=False, cap=False, bag=False, rain=None, height=1.0):
    torso(body)
    head(hair, long, cap)
    legs(bottom)
    if rain:
        arms(sleeve, (-1,))
        # правая рука согнута и держит зонт: она не качается
        limb('tint_top', (0.2, 0, 1.4), (0.235, -0.05, 1.16), 0.062, 0.052)
        limb('tint_top', (0.235, -0.05, 1.17), (0.12, -0.24, 1.2), 0.05, 0.04)
        ball('skin', 0.045, (0.105, -0.262, 1.21), sub=1)
        umbrella(rain, 0.1, -0.32, 2.12)
    else:
        arms(sleeve)
    if bag:
        rbox('bag', (0.27, 0.14, 0.38), (0, 0.19, 1.2), 0.05, 2)
    finish(name)
    bpy.data.objects[name].data.transform(Matrix.Scale(height, 4))


person('light_a', 'shirt', 'short', 'limb_jeans', 'hair', height=1.03)
person('light_b', 'dress', 'short', 'dress', 'hair_light', long=True, height=0.95)
person('light_c', 'shirt', 'short', 'short', 'hair', cap=True, bag=True, height=1.0)
person('jacket_a', 'shirt', 'long', 'limb_jeans', 'hair', bag=True, height=1.03)
person('jacket_b', 'shirt', 'long', 'limb_jeans', 'hair_light', long=True, height=0.95)
person('jacket_c', 'shirt', 'long', 'limb_chino', 'hair', cap=True, height=1.0)
person('rain_a', 'shirt', 'long', 'limb_jeans', 'hair', rain='canopy_dark', height=1.03)
person('rain_b', 'shirt', 'long', 'limb_jeans', 'hair_light', long=True, rain='canopy_red', height=0.95)
person('rain_c', 'shirt', 'long', 'limb_chino', 'hair', rain='canopy_blue', height=1.0)

# вода в чаше фонтана: гладь и струи дугой, радиус чаши — 1 (игра растягивает по месту)
lathe('water_top', [(0.0, 0.41), (0.5, 0.412), (0.93, 0.41)], seg=20, caps=False)
for ring, count, reach, high in ((0, 1, 0, 1.15), (1, 9, 0.5, 0.72)):
    for i in range(count):
        a = i / count * math.tau
        if not ring:
            tube('water_jet', [(0, 0, 0.3), (0, 0, high * 0.6), (0, 0, high)], (0.05, 0.016), 6, 3)
            lathe('water_jet', [(0.17, 0.34), (0.15, 0.62), (0.09, 0.96), (0.02, high)], seg=9, wave=0.2, folds=4, caps=False)
            continue
        c, s = math.cos(a), math.sin(a)
        tube('water_jet', [(c * 0.76, s * 0.76, 0.3), (c * 0.6, s * 0.6, 0.62 * high + 0.2), (c * 0.38, s * 0.38, high), (c * 0.2, s * 0.2, 0.62)], (0.014, 0.024), 5, 4)
finish('fountain_water')

# клумба 2,4 × 1 м: зелень и четыре сорта цветов рядами
for _ in range(46):
    x, y = rnd.uniform(-1.15, 1.15), rnd.uniform(-0.45, 0.45)
    lathe('bloom_leaf', [(0.05, 0), (0.09, 0.09), (0.005, 0.2 + rnd.random() * 0.06)], (x, y, 0), 3)
for i in range(58):
    y = rnd.uniform(-0.45, 0.45)
    tone = ('bloom_red', 'bloom_yellow', 'bloom_white', 'bloom_pink')[int((y + 0.45) / 0.9 * 3.99)]
    ball(tone, 0.05 + rnd.random() * 0.018, (rnd.uniform(-1.15, 1.15), y, 0.23 + rnd.random() * 0.07), (1, 1, 0.55), 1)
finish('flowerbed')

for o in list(bpy.context.scene.objects):
    print(o.name, sum(len(p.vertices) - 2 for p in o.data.polygons))
bpy.ops.export_scene.gltf(filepath=str(OUT), export_format='GLB', export_yup=True, export_apply=True, export_texcoords=False, export_materials='EXPORT', export_animations=False)
