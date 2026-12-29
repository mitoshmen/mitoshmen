"""Что остаётся после аварии: пни и сломы стволов, щепки, осколки, куски бампера, отбойник из мелких звеньев.
Материалы: tint_* перекрашиваются у каждой копии. Запуск: python tools/build_crash.py [файл.glb]"""
import math
import random
import sys
from pathlib import Path

import bpy
import bmesh
from mathutils import Matrix, Vector, noise

from kit3d import finish, lathe, mat, move, obj_from, rbox, tube

OUT = Path(sys.argv[1]) if len(sys.argv) > 1 else Path(__file__).resolve().parent.parent / 'public' / 'models' / 'crash.glb'

mat('bark', (74, 62, 52), 0.95)
mat('bark_white', (206, 202, 192), 0.9)
mat('bark_mark', (44, 42, 40), 0.95)
mat('bark_fir', (92, 66, 48), 0.95)
mat('wood', (214, 176, 122), 0.9)
mat('wood_deep', (176, 128, 78), 0.95)
mat('snow', (238, 242, 250), 0.9)
mat('galv', (168, 174, 180), 0.45, 0.3)
mat('galv_dark', (104, 110, 116), 0.6, 0.3)
mat('reflector', (236, 120, 30), 0.4)
mat('steel', (120, 126, 132), 0.5, 0.4)
mat('rust', (124, 74, 44), 0.9)
mat('concrete', (150, 150, 146), 0.95)
mat('wire', (150, 60, 40), 0.7)
mat('shard', (150, 196, 200), 0.1)
mat('black', (20, 21, 24), 0.6)
mat('lamp_shell', (214, 222, 230), 0.15)
mat('tint_paint', (255, 255, 255), 0.3)
mat('tint_leaf', (255, 255, 255), 0.9)
mat('brick', (150, 74, 54), 0.95)


def thicken(o, thick):
    """Лист становится пластиной с двумя сторонами."""
    bm = bmesh.new()
    bm.from_mesh(o.data)
    bmesh.ops.solidify(bm, geom=bm.faces[:] + bm.edges[:] + bm.verts[:], thickness=thick)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(o.data)
    bm.free()


def jag(material, inner, r, low, high, seed, seg=14, down=False):
    """Кусок ствола с рваным сломом: зубцы древесины торчат из коры."""
    rnd = random.Random(seed)
    teeth = [rnd.uniform(0.25, 1) for _ in range(seg)]
    side = rnd.uniform(0, 6.28)
    sign = -1 if down else 1
    for skin, k, extra in ((material, 1.0, 0.0), (inner, 0.86, 0.11)):
        bm = bmesh.new()
        rings = []
        levels = [low, low + (high - low) * 0.35, low + (high - low) * 0.7, high]
        for n, z in enumerate(levels):
            ring = []
            for i in range(seg):
                a = i / seg * 2 * math.pi
                flare = 1 + (0.32 if not down else 0.0) * (1 - n / 3) ** 2.2
                rr = r * k * flare * (1 + 0.09 * noise.noise(Vector((math.cos(a) * 2, math.sin(a) * 2, z * 3 + seed))))
                zz = z
                if n == 3:
                    zz = high + teeth[i] * (0.2 + 0.12 * math.cos(a - side)) * (r / 0.2) + extra * teeth[(i * 5) % seg]
                    rr *= 0.94 if skin == material else 0.72
                ring.append(bm.verts.new((math.cos(a) * rr, math.sin(a) * rr, zz * sign)))
            rings.append(ring)
        for p, q in zip(rings, rings[1:]):
            for i in range(seg):
                bm.faces.new((p[i], p[(i + 1) % seg], q[(i + 1) % seg], q[i]))
        if skin == inner:
            mid = bm.verts.new((0, 0, (high - 0.03) * sign))
            for i in range(seg):
                bm.faces.new((rings[-1][i], rings[-1][(i + 1) % seg], mid))
        obj_from(bm, skin, smooth=skin != inner)
    # длинные щепки из середины
    for _ in range(7):
        a, d = rnd.uniform(0, 6.28), rnd.uniform(0.1, 0.72) * r
        x, y, tall = math.cos(a) * d, math.sin(a) * d, rnd.uniform(0.1, 0.34) * (r / 0.2)
        bm = bmesh.new()
        bmesh.ops.create_cone(bm, cap_ends=True, segments=4, radius1=0.026 * r / 0.2, radius2=0.002, depth=tall)
        move(obj_from(bm, 'wood_deep' if rnd.random() < 0.4 else 'wood', False), (x, y, (high + tall * 0.45) * sign), (rnd.uniform(-0.25, 0.25) + (math.pi if down else 0), rnd.uniform(-0.25, 0.25), a))


def roots(material, r, seed):
    rnd = random.Random(seed)
    for i in range(5):
        a = i / 5 * 6.28 + rnd.uniform(-0.4, 0.4)
        c, s, far = math.cos(a), math.sin(a), r * rnd.uniform(2.0, 2.9)
        tube(material, [(c * r * 0.7, s * r * 0.7, 0.2), (c * r * 1.35, s * r * 1.35, 0.06), (c * far, s * far, -0.04)], (r * 0.42, r * 0.12), 6, 3)


for name, skin, r, seed in (('dark', 'bark', 0.2, 3), ('birch', 'bark_white', 0.15, 8), ('fir', 'bark_fir', 0.2, 13)):
    roots(skin, r, seed)
    jag(skin, 'wood', r, -0.05, 0.5, seed)
    if name == 'birch':
        for i in range(7):
            a = i * 2.4
            rbox('bark_mark', (0.07, 0.012, 0.016), (math.cos(a) * 0.158, math.sin(a) * 0.158, 0.1 + 0.055 * i), 0.004, 1, (0, 0, a + math.pi / 2))
    finish(f'stump_{name}')
    # низ упавшего ствола: слом смотрит вниз, дальше ствол
    jag(skin, 'wood', r * 0.94, -0.9, 0.0, seed + 1, down=True)
    finish(f'butt_{name}')

# основание сбитого столба: фланец на болтах, рваная труба, провода
rbox('concrete', (0.52, 0.52, 0.08), (0, 0, 0.03), 0.015)
rbox('steel', (0.36, 0.36, 0.022), (0, 0, 0.082), 0.006)
for x in (-0.14, 0.14):
    for y in (-0.14, 0.14):
        lathe('rust', [(0.018, 0.09), (0.018, 0.13), (0.0, 0.132)], (x, y, 0), 6)
bm = bmesh.new()
rnd = random.Random(4)
rows = [[bm.verts.new((math.cos(a) * r, math.sin(a) * r, z if n < 2 else z + rnd.uniform(-0.07, 0.09))) for a in (i / 14 * 6.283 for i in range(14))] for n, (r, z) in enumerate(((0.09, 0.08), (0.088, 0.2), (0.1, 0.34)))]
for p, q in zip(rows, rows[1:]):
    for i in range(14):
        bm.faces.new((p[i], p[(i + 1) % 14], q[(i + 1) % 14], q[i]))
obj_from(bm, 'steel')
lathe('black', [(0.08, 0.1), (0.078, 0.2), (0.0, 0.21)], seg=12)
for k, (x, y) in enumerate(((0.16, 0.05), (-0.09, 0.15), (0.02, -0.17))):
    tube('wire' if k else 'black', [(0, 0, 0.2), (x * 0.4, y * 0.4, 0.42), (x, y, 0.36)], 0.008, 5, 4)
finish('pole_stub')

# отбойник: 4 метра настоящей двухволновой балки на столбиках, балка из мелких звеньев, чтобы гнулась
PROFILE = [(0.03, 0.44), (0.0, 0.452), (-0.055, 0.485), (-0.058, 0.525), (-0.012, 0.565), (0.012, 0.595), (-0.012, 0.625), (-0.058, 0.665), (-0.055, 0.705), (0.0, 0.738), (0.03, 0.75)]
bm = bmesh.new()
STEPS = 20
grid = [[bm.verts.new((-2 + 4 * i / STEPS, y, z)) for y, z in PROFILE] for i in range(STEPS + 1)]
for p, q in zip(grid, grid[1:]):
    for k in range(len(PROFILE) - 1):
        bm.faces.new((p[k], q[k], q[k + 1], p[k + 1]))
thicken(obj_from(bm, 'galv'), 0.012)
for x in (-1.8, 0.2):
    rbox('galv_dark', (0.012, 0.12, 0.98), (x, 0.13, 0.27), 0.003)
    for s in (-1, 1):
        rbox('galv_dark', (0.06, 0.01, 0.98), (x + 0.028, 0.13 + s * 0.058, 0.27), 0.003)
    rbox('galv_dark', (0.09, 0.1, 0.24), (x, 0.055, 0.595), 0.012)
    lathe('galv', [(0.02, 0), (0.016, 0.014), (0, 0.016)], (x, -0.012, 0.595), 8, rot=(math.radians(90), 0, 0))
rbox('reflector', (0.1, 0.02, 0.05), (0.2, -0.014, 0.595), 0.008)
bm = bmesh.new()
grid = [[bm.verts.new((-2 + 4 * i / STEPS, y, z + 0.012 * noise.noise(Vector((i * 0.9, y * 9, 1))))) for y, z in ((-0.045, 0.742), (-0.03, 0.782), (0.012, 0.79), (0.04, 0.752))] for i in range(STEPS + 1)]
for p, q in zip(grid, grid[1:]):
    for k in range(3):
        bm.faces.new((p[k], q[k], q[k + 1], p[k + 1]))
obj_from(bm, 'snow')
finish('rail')


def flake(material, points, thick, bend=0.0):
    """Плоский рваный осколок."""
    bm = bmesh.new()
    bm.faces.new([bm.verts.new((x, y, bend * (x * x - 0.3 * y * y))) for x, y in points])
    out = bmesh.ops.extrude_face_region(bm, geom=bm.faces[:])
    bmesh.ops.translate(bm, vec=(0, 0, thick), verts=[v for v in out['geom'] if isinstance(v, bmesh.types.BMVert)])
    return obj_from(bm, material, False)


# мелочь, которая разлетается; начало координат в середине куска
bm = bmesh.new()
bmesh.ops.create_cone(bm, cap_ends=True, segments=4, radius1=0.022, radius2=0.004, depth=0.24)
move(obj_from(bm, 'wood', False), (0, 0, 0), (math.pi / 2, 0.3, 0))
rbox('wood_deep', (0.03, 0.15, 0.012), (0.012, 0.01, 0), 0.003)
finish('bit_wood')
flake('bark', [(-0.09, -0.04), (-0.02, -0.06), (0.1, -0.03), (0.08, 0.04), (-0.03, 0.05)], 0.018, 1.6)
finish('bit_bark')
flake('shard', [(-0.035, -0.02), (0.03, -0.03), (0.012, 0.035)], 0.006)
o = flake('shard', [(-0.02, -0.018), (0.024, -0.006), (-0.004, 0.026)], 0.006)
move(o, (0.07, 0.03, 0))
finish('bit_glass')
flake('tint_paint', [(-0.16, -0.05), (0.02, -0.09), (0.17, -0.04), (0.12, 0.05), (0.0, 0.03), (-0.13, 0.08)], 0.01, 1.4)
finish('bit_panel')
flake('black', [(-0.12, -0.04), (0.1, -0.05), (0.13, 0.02), (-0.02, 0.06), (-0.1, 0.03)], 0.012, 1.0)
finish('bit_plastic')
flake('tint_leaf', [(-0.05, 0), (-0.015, -0.026), (0.05, 0), (-0.015, 0.026)], 0.002, 3)
finish('bit_leaf')
rbox('brick', (0.24, 0.115, 0.065), (0, 0, 0), 0.008)
finish('bit_brick')

# оторванный угол бампера с решёткой и разбитая фара
bm = bmesh.new()
arc = [(math.sin(a) * 0.62, -math.cos(a) * 0.3 + 0.2) for a in (k / 9 * 1.5 - 0.35 for k in range(10))]
grid = [[bm.verts.new((x * (1 - 0.06 * abs(n - 2)), y + 0.03 * abs(n - 2), z + (0.05 * math.sin(i * 2.1) if n in (0, 4) else 0))) for n, z in enumerate((-0.16, -0.09, 0, 0.09, 0.15))] for i, (x, y) in enumerate(arc)]
for p, q in zip(grid, grid[1:]):
    for k in range(4):
        bm.faces.new((p[k], q[k], q[k + 1], p[k + 1]))
thicken(obj_from(bm, 'tint_paint'), 0.014)
for z in (-0.07, -0.03, 0.01):
    rbox('black', (0.34, 0.016, 0.014), (0.02, -0.075, z), 0.003, 1, (0, 0, 0.12))
finish('bit_bumper')
lathe('lamp_shell', [(0.0, 0.0), (0.05, 0.006), (0.075, 0.035), (0.082, 0.07)], (0, 0, -0.03), 12)
lathe('black', [(0.086, -0.01), (0.09, 0.02), (0.05, -0.03), (0.0, -0.05)], (0, 0, -0.01), 12)
finish('bit_lamp')

for o in list(bpy.context.scene.objects):
    print(o.name, sum(len(p.vertices) - 2 for p in o.data.polygons))
bpy.ops.export_scene.gltf(filepath=str(OUT), export_format='GLB', export_yup=True, export_apply=True, export_texcoords=False, export_materials='EXPORT', export_animations=False)
