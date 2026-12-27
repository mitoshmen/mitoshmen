"""Работа и гонки: фонарь такси на крышу, штендер кафе, кольцо-метка, стартовая арка, ворота трассы, конусы. Запуск:
  python tools/build_jobs.py [куда.glb] [картинка.png], потом сжать: node pack_models.mjs jobs.glb public/models/jobs.glb
Материалы glow_* светятся ночью (public/js/drive/stock.js). Вперёд — минус Y."""
import math
import sys
from pathlib import Path

import bpy
import bmesh
from mathutils import Vector

from kit3d import MATS, PARTS, finish, lathe, mat, move, obj_from, rbox, ribbon, tube

OUT = Path(sys.argv[1]) if len(sys.argv) > 1 else Path(__file__).resolve().parent.parent / 'public' / 'models' / 'jobs.glb'
for name, color, *more in (
    ('glow_taxi', (255, 196, 46), 0.4), ('glow_green', (60, 235, 130), 0.4), ('glow_white', (236, 242, 255), 0.4), ('glow_pink', (255, 64, 130), 0.4),
    ('black', (16, 17, 20), 0.5), ('white', (236, 238, 240), 0.6), ('rubber', (28, 29, 32), 0.9), ('steel', (150, 156, 164), 0.35, 0.8),
    ('wood', (134, 86, 48), 0.7), ('chalk', (34, 42, 40), 0.9), ('chalk_text', (238, 236, 224), 0.9), ('chalk_red', (240, 122, 74), 0.9), ('snow', (238, 243, 250), 0.95),
    ('blue', (28, 96, 196), 0.55), ('pink', (232, 44, 112), 0.55), ('orange', (244, 104, 24), 0.6), ('dark', (24, 30, 48), 0.6)):
    mat(name, color, *more)


def words(text, size, loc, material, rot=(math.pi / 2, 0, 0), depth=0.004):
    """Надпись: контур шрифта, лицом к минус Y"""
    c = bpy.data.curves.new('t', 'FONT')
    c.body, c.size, c.align_x, c.align_y, c.extrude, c.resolution_u = text, size, 'CENTER', 'CENTER', depth, 2
    o = bpy.data.objects.new('t', c)
    bpy.context.collection.objects.link(o)
    me = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    bpy.data.objects.remove(o)
    me.materials.clear()
    me.materials.append(MATS[material])
    out = bpy.data.objects.new('o', me)
    bpy.context.collection.objects.link(out)
    PARTS.append(out)
    return move(out, loc, rot)


def checks(x0, x1, z0, z1, y, n, rows=2, a='black', b=None, face=-1):
    """шашечки"""
    w, h = (x1 - x0) / n, (z1 - z0) / rows
    for i in range(n):
        for r in range(rows):
            m = a if (i + r) % 2 == 0 else b
            if not m:
                continue
            bm = bmesh.new()
            p = [(x0 + i * w, z0 + r * h), (x0 + (i + 1) * w, z0 + r * h), (x0 + (i + 1) * w, z0 + (r + 1) * h), (x0 + i * w, z0 + (r + 1) * h)]
            v = [bm.verts.new((x, y, z)) for x, z in p]
            bm.faces.new(v if face < 0 else v[::-1])
            me = bpy.data.meshes.new('c')
            bm.to_mesh(me)
            bm.free()
            me.materials.append(MATS[m])
            o = bpy.data.objects.new('o', me)
            bpy.context.collection.objects.link(o)
            PARTS.append(o)


# ---------- фонарь такси: обтекаемый плафон на магнитной подошве ----------
bm = bmesh.new()
rings = []
for z, half, deep in ((0.022, 0.27, 0.075), (0.05, 0.268, 0.074), (0.115, 0.235, 0.052), (0.14, 0.215, 0.036), (0.146, 0.18, 0.02)):
    n = 28
    rings.append([bm.verts.new((math.copysign(abs(math.cos(a)) ** 0.42, math.cos(a)) * half, math.copysign(abs(math.sin(a)) ** 0.7, math.sin(a)) * deep, z)) for a in (k / n * math.tau for k in range(n))])
for a, b in zip(rings, rings[1:]):
    for k in range(len(a)):
        bm.faces.new((a[k], a[(k + 1) % len(a)], b[(k + 1) % len(a)], b[k]))
bm.faces.new(rings[-1])
bm.faces.new(rings[0][::-1])
obj_from(bm, 'glow_taxi')
rbox('black', (0.56, 0.17, 0.024), (0, 0, 0.012), 0.01, 2)
tilt = math.atan2(0.022, 0.065)
for s in (-1, 1):
    words('ТАКСИ', 0.082, (0, s * 0.0665, 0.083), 'black', (math.pi / 2 - tilt, 0, 0) if s < 0 else (math.pi / 2 - tilt, 0, math.pi), 0.0015)
    for q in (-1, 1):
        for i in range(2):
            for r in range(2):
                if (i + r) % 2 == 0:
                    rbox('black', (0.017, 0.004, 0.017), (q * (0.178 + i * 0.017), s * (0.0735 - r * 0.0055), 0.071 + r * 0.017), 0.001)
finish('taxi_sign')

# ---------- штендер кафе: две доски домиком, мелом написано меню ----------
lean = 0.2
for s in (-1, 1):
    r = (s * lean, 0, 0)
    y = s * 0.2
    rbox('wood', (0.06, 0.035, 1.12), (-0.3, y, 0.55), 0.008, 1, r)
    rbox('wood', (0.06, 0.035, 1.12), (0.3, y, 0.55), 0.008, 1, r)
    rbox('wood', (0.6, 0.035, 0.07), (0, y - s * 0.1, 1.05), 0.008, 1, r)
    rbox('wood', (0.6, 0.035, 0.07), (0, y + s * 0.07, 0.2), 0.008, 1, r)
    rbox('chalk', (0.56, 0.02, 0.8), (0, y - s * 0.013, 0.62), 0.004, 1, r)
    turn = 0 if s < 0 else math.pi
    for text, size, z, m in (('КОФЕ', 0.13, 0.9, 'chalk_text'), ('ДОНЕР', 0.12, 0.75, 'chalk_red'), ('САМСА', 0.1, 0.61, 'chalk_text'), ('с собой', 0.085, 0.47, 'chalk_text')):
        words(text, size, (0, y - s * 0.013 + s * (0.012 + (0.62 - z) * math.tan(lean)), z), m, (math.pi / 2 - lean, 0, turn), 0.001)
    ribbon('chalk_red', [(-0.16, 0.38), (-0.08, 0.36), (0, 0.38), (0.08, 0.36), (0.16, 0.38)], 0.008, 0, 0.0, plane=lambda a, b, y0, s=s, y=y: (a, y - s * 0.013 + s * (0.013 + (0.62 - b) * math.tan(lean)), b), out=(0, s, 0))
rbox('snow', (0.64, 0.1, 0.035), (0, 0, 1.105), 0.016, 2)
for x, y, k in ((-0.32, 0.3, 1.0), (0.3, -0.32, 0.8), (0.33, 0.28, 0.7)):
    lathe('snow', [(0.001, 0.07 * k), (0.07 * k, 0.055 * k), (0.12 * k, 0.02 * k), (0.15 * k, 0.0)], (x, y, 0), 10)
finish('cafe_board')

# ---------- кольцо-метка на земле и стрелка над ним ----------
bm = bmesh.new()
for r0, r1 in ((0.92, 1.06), (0.7, 0.75)):
    n = 40
    a = [[bm.verts.new((math.cos(k / n * math.tau) * r, math.sin(k / n * math.tau) * r, z)) for k in range(n)] for r, z in ((r0, 0.012), (r1, 0.012), (r1 + 0.02, 0.0), (r0 - 0.02, 0.0))]
    for i in range(2):
        for k in range(n):
            bm.faces.new((a[i][k], a[i + 1][k], a[i + 1][(k + 1) % n], a[i][(k + 1) % n]))
obj_from(bm, 'glow_taxi')
finish('job_ring')
lathe('glow_taxi', [(0.001, 0.0), (0.2, 0.3), (0.205, 0.32), (0.09, 0.32), (0.09, 0.56), (0.001, 0.58)], seg=4)
finish('job_arrow')

# ---------- надувная арка старта, пролёт 15 м ----------
def hose(material, path, r, seg=14):
    tube(material, path, r, seg, 5)
wide, high = 7.6, 5.4
arch = [(-wide, 0, 0), (-wide, 0, high * 0.55), (-wide + 0.9, 0, high * 0.92), (-wide + 2.6, 0, high), (0, 0, high), (wide - 2.6, 0, high), (wide - 0.9, 0, high * 0.92), (wide, 0, high * 0.55), (wide, 0, 0)]
hose('blue', arch, 0.56)
for s in (-1, 1):
    for z in (0.5, 1.4, 2.3):  # пояса на стойках
        lathe('white', [(0.562, -0.09), (0.585, -0.05), (0.585, 0.05), (0.562, 0.09)], (s * wide, 0, z), 18, caps=False)
    rbox('dark', (1.5, 1.6, 0.22), (s * wide, 0, 0.11), 0.05, 2)
    for q in (-1, 1):
        tube('steel', [(s * wide, q * 0.4, 3.0), (s * (wide + 0.6), q * 1.7, 0.02)], 0.012, 5)
rbox('white', (8.6, 0.1, 1.25), (0, -0.62, high), 0.03, 1)
rbox('white', (8.6, 0.1, 1.25), (0, 0.62, high), 0.03, 1)
for s, text in ((-1, 'СТАРТ'), (1, 'ФИНИШ')):
    turn = 0 if s < 0 else math.pi
    words(text, 0.95, (0, s * 0.68, high - 0.03), 'glow_pink', (math.pi / 2, 0, turn), 0.01)
    for a, b in ((-4.2, -2.7), (2.7, 4.2)):
        checks(a, b, high - 0.5, high + 0.5, s * 0.675, 6, 4, face=s)
finish('race_arch')

# ---------- ворота трассы: две стойки с флагами ----------
for s in (-1, 1):
    x = s * 5.2
    lathe('rubber', [(0.34, 0), (0.34, 0.07), (0.1, 0.12), (0.05, 0.14)], (x, 0, 0), 16)
    tube('steel', [(x, 0, 0.1), (x, 0, 2.0), (x, 0, 3.7), (x - s * 0.15, 0, 4.1), (x - s * 0.55, 0, 4.25)], 0.024, 6)
    bm = bmesh.new()  # флаг-парус
    rows = []
    for i in range(12):
        t = i / 11
        z = 0.75 + t * 3.4
        w = 0.62 * (1 - max(0, t - 0.55) ** 2 * 3.2)
        rows.append([bm.verts.new((x - s * (0.03 + w * k), 0.05 * math.sin(k * 3 + t * 4), z)) for k in (0, 0.33, 0.66, 1)])
    for a, b in zip(rows, rows[1:]):
        for k in range(3):
            bm.faces.new((a[k], a[k + 1], b[k + 1], b[k]))
    bmesh.ops.solidify(bm, geom=bm.faces[:], thickness=0.012)
    obj_from(bm, 'pink' if s < 0 else 'blue')
    rbox('glow_white', (0.07, 0.07, 0.36), (x, 0, 0.42), 0.02, 1)
finish('race_gate')

# ---------- конус ----------
lathe('orange', [(0.17, 0.03), (0.115, 0.26)], seg=16, caps=False)
lathe('white', [(0.116, 0.26), (0.078, 0.42)], seg=16, caps=False)
lathe('orange', [(0.078, 0.42), (0.03, 0.62), (0.022, 0.64), (0.001, 0.64)], seg=16, caps=False)
rbox('rubber', (0.4, 0.4, 0.035), (0, 0, 0.018), 0.02, 2)
finish('cone')

things = [o for o in bpy.data.objects if o.type == 'MESH']
bpy.ops.export_scene.gltf(filepath=str(OUT), export_format='GLB', export_yup=True, export_apply=True, export_texcoords=False, export_materials='EXPORT')
print('готово', OUT, OUT.stat().st_size, [(o.name, len(o.data.polygons)) for o in things])
if len(sys.argv) > 2:
    from preview import show
    show(things, Path(sys.argv[2]))
