"""Под капотом и в багажнике: мотор с навесным и вещи в дорогу. Общие для всех машин, по размеру подгоняет lids.js.
python build_bay.py bay.glb   — узлы bay_engine (1.2 x 0.75 x 0.4 м, верх на нуле) и boot_kit, boot_can, boot_rope, boot_bag (стоят на полу)"""
import math
import sys

import bpy  # раньше bmesh: иначе его ещё нет
import bmesh
from mathutils import Matrix, Vector

bpy.ops.wm.read_factory_settings(use_empty=True)
MATS = {}
for name, rgb, rough, metal in [('bay_black', (22, 23, 26), 0.55, 0), ('bay_cover', (38, 40, 45), 0.38, 0), ('bay_alu', (150, 154, 160), 0.35, 0.8), ('bay_red', (176, 24, 28), 0.4, 0), ('bay_white', (222, 224, 220), 0.45, 0), ('bay_blue', (34, 92, 190), 0.35, 0),
                                ('bay_yellow', (232, 176, 24), 0.4, 0), ('bay_rust', (92, 78, 70), 0.75, 0.4), ('bay_rope', (228, 120, 26), 0.8, 0), ('bay_green', (48, 74, 52), 0.5, 0)]:
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*[(c / 255) ** 2.2 for c in rgb], 1)
    b.inputs['Roughness'].default_value = rough
    b.inputs['Metallic'].default_value = metal
    MATS[name] = m
PARTS = {}
node = ''


def add(bm, mat, at=(0, 0, 0), turn=None):
    if turn:
        bm.transform(turn)
    bm.transform(Matrix.Translation(at))
    PARTS.setdefault((node, mat), []).append(bm)


def box(mat, size, at, r=0.012, turn=None, seg=2):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1, matrix=Matrix.Diagonal((*size, 1)))
    if r:
        bmesh.ops.bevel(bm, geom=bm.edges[:], offset=min(r, min(size) * 0.45), segments=seg, affect='EDGES', profile=0.5)
    add(bm, mat, at, turn)


def rod(mat, r, a, b, r2=None, seg=14, caps=True):
    a, b = Vector(a), Vector(b)
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=caps, segments=seg, radius1=r, radius2=r2 if r2 is not None else r, depth=(b - a).length)
    add(bm, mat, (a + b) / 2, (b - a).to_track_quat('Z', 'Y').to_matrix().to_4x4())


def pipe(mat, r, pts, seg=10, close=False):
    cu = bpy.data.curves.new('p', 'CURVE')
    cu.dimensions, cu.bevel_depth, cu.bevel_resolution, cu.resolution_u = '3D', r, max(1, seg // 4), 5
    sp = cu.splines.new('NURBS')
    sp.points.add(len(pts) - 1)
    for p, q in zip(sp.points, pts):
        p.co = (*q, 1)
    sp.order_u, sp.use_endpoint_u, sp.use_cyclic_u = 3, not close, close
    o = bpy.data.objects.new('p', cu)
    bpy.context.collection.objects.link(o)
    me = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    bm = bmesh.new()
    bm.from_mesh(me)
    add(bm, mat)
    bpy.data.objects.remove(o)


# ---------- мотор: x поперёк, −y к носу, верх z = 0 ----------
node = 'bay_engine'
box('bay_rust', (0.62, 0.42, 0.3), (0.02, 0.02, -0.26), 0.02)                      # блок
box('bay_alu', (0.6, 0.34, 0.08), (0.02, 0.0, -0.1), 0.015)                        # головка
box('bay_cover', (0.56, 0.3, 0.05), (0.02, 0.0, -0.04), 0.022, seg=3)              # крышка
box('bay_black', (0.4, 0.07, 0.02), (0.02, 0.03, -0.012), 0.008)
for i in range(4):
    x = -0.17 + i * 0.125
    box('bay_black', (0.05, 0.05, 0.03), (x, -0.07, -0.008), 0.01)                 # катушки
    pipe('bay_alu', 0.021, [(x, -0.12, -0.1), (x, -0.2, -0.09), (x, -0.25, -0.15), (x, -0.25, -0.26)])  # впуск
    box('bay_alu', (0.3 / 3, 0.006, 0.05), (x, 0.172, -0.11), 0.002)
rod('bay_yellow', 0.022, (0.23, 0.06, -0.02), (0.23, 0.06, 0.012))                 # заливная крышка
pipe('bay_yellow', 0.007, [(-0.22, -0.13, -0.1), (-0.22, -0.13, 0), (-0.22, -0.15, 0.02), (-0.22, -0.17, 0), (-0.22, -0.16, -0.02)], 8)  # щуп
box('bay_black', (0.24, 0.3, 0.13), (0.45, 0.13, -0.11), 0.03, seg=3)              # корпус фильтра
for k in range(4):
    box('bay_black', (0.2, 0.012, 0.014), (0.45, 0.04 + k * 0.055, -0.04), 0.004)
pipe('bay_black', 0.04, [(0.4, -0.02, -0.12), (0.4, -0.16, -0.1), (0.28, -0.24, -0.12), (0.14, -0.25, -0.14)], 16)
for k in range(5):
    rod('bay_black', 0.046, (0.4, -0.06 - k * 0.022, -0.112), (0.4, -0.066 - k * 0.022, -0.112), seg=18)
box('bay_black', (0.2, 0.27, 0.18), (-0.46, 0.08, -0.13), 0.012)                   # аккумулятор
box('bay_white', (0.19, 0.26, 0.01), (-0.46, 0.08, -0.037), 0.004)
box('bay_blue', (0.14, 0.12, 0.004), (-0.46, 0.08, -0.03), 0.001)
rod('bay_red', 0.017, (-0.51, -0.01, -0.035), (-0.51, -0.01, -0.01))
rod('bay_black', 0.017, (-0.41, -0.01, -0.035), (-0.41, -0.01, -0.01))
pipe('bay_red', 0.009, [(-0.51, -0.01, -0.012), (-0.51, -0.08, 0.0), (-0.4, -0.16, -0.05), (-0.26, -0.13, -0.1)], 8)
pipe('bay_black', 0.009, [(-0.41, -0.01, -0.012), (-0.36, -0.05, 0.0), (-0.32, 0.0, -0.08), (-0.3, 0.05, -0.16)], 8)
rod('bay_white', 0.052, (0.5, -0.17, -0.16), (0.5, -0.17, -0.05), seg=20)          # расширительный бачок
rod('bay_black', 0.03, (0.5, -0.17, -0.05), (0.5, -0.17, -0.02), seg=16)
box('bay_white', (0.13, 0.1, 0.1), (-0.5, -0.2, -0.11), 0.02)                      # омыватель
rod('bay_blue', 0.025, (-0.5, -0.2, -0.06), (-0.5, -0.2, -0.03), seg=16)
for s in (-1, 1):
    rod('bay_alu', 0.075, (s * 0.52, 0.32, -0.07), (s * 0.52, 0.32, -0.045), 0.06, seg=22)  # опоры стоек
    rod('bay_black', 0.025, (s * 0.52, 0.32, -0.045), (s * 0.52, 0.32, -0.02), seg=14)
rod('bay_alu', 0.016, (-0.52, 0.32, -0.03), (0.52, 0.32, -0.03))                   # растяжка
box('bay_black', (1.02, 0.05, 0.3), (0, -0.33, -0.2), 0.012)                       # радиатор
box('bay_alu', (0.94, 0.02, 0.24), (0, -0.362, -0.2), 0.004)
pipe('bay_black', 0.02, [(-0.12, -0.12, -0.13), (-0.3, -0.2, -0.05), (-0.36, -0.29, -0.06), (-0.36, -0.33, -0.1)], 12)
rod('bay_black', 0.07, (0.36, -0.1, -0.24), (0.42, -0.1, -0.24), seg=20)           # ролики и ремень
rod('bay_alu', 0.045, (0.36, 0.08, -0.17), (0.42, 0.08, -0.17), seg=18)
pipe('bay_black', 0.012, [(0.39, -0.17, -0.24), (0.39, -0.1, -0.32), (0.39, 0.1, -0.24), (0.39, 0.12, -0.14), (0.39, 0.0, -0.12)], 8, close=True)

# ---------- вещи в багажнике ----------
node = 'boot_kit'
box('bay_red', (0.42, 0.22, 0.18), (0, 0, 0.09), 0.016)
box('bay_black', (0.43, 0.23, 0.015), (0, 0, 0.13), 0.004)
for x in (-0.12, 0.12):
    box('bay_alu', (0.04, 0.012, 0.05), (x, -0.115, 0.125), 0.004)
pipe('bay_black', 0.011, [(-0.1, 0, 0.18), (-0.1, 0, 0.225), (0.1, 0, 0.225), (0.1, 0, 0.18)], 8)
box('bay_white', (0.1, 0.004, 0.03), (0, -0.112, 0.06), 0.001)
box('bay_white', (0.03, 0.0045, 0.1), (0, -0.112, 0.06), 0.001)
node = 'boot_can'
box('bay_red', (0.17, 0.33, 0.4), (0, 0, 0.2), 0.03, seg=3)
for s in (-1, 1):
    box('bay_red', (0.012, 0.2, 0.24), (s * 0.087, 0, 0.2), 0.005)
for x in (-0.04, 0, 0.04):
    pipe('bay_red', 0.01, [(x, -0.07, 0.4), (x, -0.05, 0.445), (x, 0.09, 0.445), (x, 0.11, 0.4)], 8)
rod('bay_black', 0.03, (0, -0.12, 0.395), (0, -0.13, 0.44), seg=16)
node = 'boot_rope'
for k in range(4):
    pipe('bay_rope', 0.016, [(math.cos(a) * (0.13 + 0.006 * (k % 2)), math.sin(a) * (0.13 + 0.006 * (k % 2)), 0.017 + k * 0.027) for a in [i * math.pi / 5 for i in range(10)]], 10, close=True)
for s in (-1, 1):
    pipe('bay_alu', 0.011, [(s * 0.13, 0.02, 0.115), (s * 0.17, 0.08, 0.12), (s * 0.12, 0.13, 0.12), (s * 0.08, 0.08, 0.12)], 8)
node = 'boot_bag'
box('bay_green', (0.5, 0.26, 0.24), (0, 0, 0.12), 0.07, seg=4)
for x in (-0.13, 0.13):
    box('bay_black', (0.035, 0.266, 0.246), (x, 0, 0.122), 0.07, seg=4)
pipe('bay_black', 0.012, [(-0.13, 0, 0.24), (-0.1, 0, 0.31), (0.1, 0, 0.31), (0.13, 0, 0.24)], 8)

# что видно за открытой дверью: сиденье (ноль — точка таза), руль (ноль — ступица), панель (ноль — над рулевой колонкой)
node = 'door_seat'
box('bay_cover', (0.5, 0.52, 0.17), (0, -0.14, -0.14), 0.06, Matrix.Rotation(math.radians(-8), 4, 'X'), 4)
for s in (-1, 1):
    box('bay_black', (0.09, 0.5, 0.13), (s * 0.235, -0.13, -0.09), 0.045, Matrix.Rotation(math.radians(-8), 4, 'X'), 4)
lean = Matrix.Rotation(math.radians(-17), 4, 'X')
box('bay_cover', (0.44, 0.13, 0.62), (0, 0.24, 0.24), 0.06, lean, 4)
for s in (-1, 1):
    box('bay_black', (0.09, 0.19, 0.5), (s * 0.225, 0.19, 0.22), 0.045, lean, 4)
box('bay_cover', (0.27, 0.1, 0.18), (0, 0.36, 0.68), 0.045, lean, 4)
for s in (-1, 1):
    rod('bay_alu', 0.007, (s * 0.06, 0.32, 0.5), (s * 0.06, 0.355, 0.62), seg=8)
box('bay_black', (0.42, 0.46, 0.12), (0, -0.08, -0.28), 0.02)
node = 'door_wheel'
tilt = Matrix.Rotation(math.radians(24), 4, 'X')
ring = [tilt @ Vector((math.cos(a) * 0.185, 0, math.sin(a) * 0.185)) for a in [i * math.pi / 8 for i in range(16)]]
pipe('bay_black', 0.016, ring, 12, close=True)
box('bay_cover', (0.13, 0.05, 0.11), (0, 0, 0), 0.03, tilt, 4)
for a in (0, math.pi, -math.pi / 2):
    rod('bay_black', 0.014, tilt @ Vector((math.cos(a) * 0.05, 0, math.sin(a) * 0.05)), tilt @ Vector((math.cos(a) * 0.18, 0, math.sin(a) * 0.18)), seg=8)
rod('bay_black', 0.035, (0, 0, 0), (0, -0.3, -0.13), seg=12)
node = 'door_dash'
box('bay_cover', (1.3, 0.34, 0.2), (0, -0.2, 0.02), 0.07, seg=4)
box('bay_black', (1.24, 0.2, 0.3), (0, -0.24, -0.18), 0.05, seg=3)
box('bay_black', (0.34, 0.12, 0.09), (0, -0.05, 0.12), 0.04, seg=4)
for x in (-0.62, 0.42):
    box('bay_alu', (0.12, 0.012, 0.05), (x + 0.1, -0.026, 0.03), 0.012)

roots = {}
for (where, mat), list_ in PARTS.items():
    out = bmesh.new()
    for bm in list_:
        me = bpy.data.meshes.new('t')
        bm.to_mesh(me)
        out.from_mesh(me)
    bmesh.ops.triangulate(out, faces=out.faces[:])
    for f in out.faces:
        f.smooth = True
    for e in out.edges:
        e.smooth = len(e.link_faces) < 2 or e.calc_face_angle(0) < 0.7
    me = bpy.data.meshes.new(f'{where}_{mat}')
    out.to_mesh(me)
    me.materials.append(MATS[mat])
    if where not in roots:
        roots[where] = bpy.data.objects.new(where, None)
        bpy.context.collection.objects.link(roots[where])
    o = bpy.data.objects.new(me.name, me)
    o.parent = roots[where]
    bpy.context.collection.objects.link(o)
    print(where, mat, len(me.polygons))
bpy.ops.export_scene.gltf(filepath=sys.argv[-1], export_format='GLB', export_yup=True, export_apply=True)
