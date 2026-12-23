"""Мебель и фигуры города. Запуск: python tools/build_props.py (нужен bpy).
Модели смотрят в -Y Blender, то есть в +Z игры. Единицы — метры."""
import math
import random
from pathlib import Path

import bpy  # должен импортироваться первым: он подключает bmesh и mathutils
import bmesh
from mathutils import Matrix, Vector

OUT = Path(__file__).resolve().parent.parent / 'public' / 'models' / 'props.glb'
random.seed(7)
bpy.ops.wm.read_factory_settings(use_empty=True)


def srgb(c):
    return tuple(((v / 255) / 12.92 if v / 255 <= 0.04045 else (((v / 255) + 0.055) / 1.055) ** 2.4) for v in c)


MATS = {}


def mat(name, color, rough=0.7, metal=0.0, glow=0.0, alpha=1.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*srgb(color), 1)
    b.inputs['Roughness'].default_value = rough
    b.inputs['Metallic'].default_value = metal
    if glow:
        b.inputs['Emission Color'].default_value = (*srgb(color), 1)
        b.inputs['Emission Strength'].default_value = glow
    if alpha < 1:
        b.inputs['Alpha'].default_value = alpha
        m.blend_method = 'BLEND'
    MATS[name] = m


mat('walnut', (112, 68, 40), 0.45)
mat('walnut_dark', (62, 36, 22), 0.5)
mat('leather_green', (34, 84, 60), 0.55)
mat('leather_cream', (226, 192, 140), 0.55)
mat('leather_brown', (120, 84, 56), 0.6)
mat('gold', (224, 176, 82), 0.28, 0.9)
mat('iron', (38, 40, 52), 0.45, 0.7)
mat('cloth', (246, 240, 228), 0.85)
mat('cloth_violet', (116, 84, 168), 0.6)
mat('acrylic', (176, 146, 240), 0.08, 0.1, 0.12, 0.6)
mat('porcelain', (250, 248, 240), 0.2)
mat('glass_green', (48, 168, 112), 0.15, 0.1, 0.9)
mat('bulb', (255, 226, 160), 0.4, 0, 2.5)
mat('flame', (255, 160, 60), 0.4, 0, 3.0)
mat('crystal', (255, 246, 224), 0.05, 0.25, 0.75)
mat('paper', (250, 242, 220), 0.9)
mat('needle', (28, 96, 62), 0.85)
mat('needle_light', (46, 128, 78), 0.85)
mat('snow', (240, 247, 255), 0.55, 0, 0.08)
mat('bark', (88, 58, 40), 0.95)
mat('deer_light', (255, 205, 110), 0.35, 0.2, 0.85)
mat('red', (186, 30, 44), 0.35, 0.15)
mat('blue', (36, 74, 176), 0.7)
mat('fur', (248, 248, 252), 0.95)
mat('skin', (238, 180, 148), 0.6)
mat('black', (22, 20, 24), 0.5)
mat('dough', (190, 118, 50), 0.75)
mat('icing', (255, 252, 244), 0.45)


def obj_from(bm, material, smooth=True):
    me = bpy.data.meshes.new('m')
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(me)
    bm.free()
    me.materials.append(MATS[material])
    if smooth:
        for p in me.polygons:
            p.use_smooth = True
        me.set_sharp_from_angle(angle=math.radians(42))
    o = bpy.data.objects.new('o', me)
    bpy.context.collection.objects.link(o)
    PARTS.append(o)
    return o


def move(o, loc=(0, 0, 0), rot=(0, 0, 0)):
    o.data.transform(Matrix.Translation(loc) @ Matrix.Rotation(rot[2], 4, 'Z') @ Matrix.Rotation(rot[1], 4, 'Y') @ Matrix.Rotation(rot[0], 4, 'X'))
    return o


def rbox(material, size, loc, r=0.03, seg=1, rot=(0, 0, 0)):
    """Коробка со скруглёнными краями."""
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1)
    bmesh.ops.scale(bm, vec=size, verts=bm.verts)
    bmesh.ops.bevel(bm, geom=bm.edges, offset=min(r, min(size) * 0.45), segments=seg, affect='EDGES', profile=0.6)
    return move(obj_from(bm, material), loc, rot)


def lathe(material, profile, loc=(0, 0, 0), seg=20, wave=0.0, folds=0, rot=(0, 0, 0)):
    """Тело вращения по профилю [(радиус, высота)]; folds — складки ткани."""
    bm = bmesh.new()
    rings = []
    for r, z in profile:
        ring = []
        for i in range(seg):
            a = i / seg * 2 * math.pi
            k = 1 + wave * math.sin(a * folds) * (1 - z / profile[-1][1]) if folds else 1
            ring.append(bm.verts.new((math.cos(a) * r * k, math.sin(a) * r * k, z)))
        rings.append(ring)
    for a, b in zip(rings, rings[1:]):
        for i in range(seg):
            bm.faces.new((a[i], a[(i + 1) % seg], b[(i + 1) % seg], b[i]))
    for ring, (r, _z) in ((rings[0], profile[0]), (rings[-1], profile[-1])):
        if r > 0.002:
            bm.faces.new(ring)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=0.001)
    return move(obj_from(bm, material), loc, rot)


def spline(points, n=8):
    """Плавная кривая Катмулла — Рома через опорные точки."""
    p = [Vector(points[0]), *map(Vector, points), Vector(points[-1])]
    out = []
    for i in range(1, len(p) - 2):
        a, b, c, d = p[i - 1], p[i], p[i + 1], p[i + 2]
        for k in range(n):
            t = k / n
            out.append(0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3))
    out.append(Vector(points[-1]))
    return out


def tube(material, points, radius, seg=6, n=4):
    """Труба по кривой; radius — число или (начало, конец)."""
    path = spline(points, n)
    r0, r1 = radius if isinstance(radius, tuple) else (radius, radius)
    bm = bmesh.new()
    rings, side = [], None
    for i, p in enumerate(path):
        d = (path[min(i + 1, len(path) - 1)] - path[max(i - 1, 0)]).normalized()
        if side is None:
            side = d.orthogonal().normalized()
        side = (side - d * side.dot(d)).normalized()
        up = d.cross(side)
        r = r0 + (r1 - r0) * i / (len(path) - 1)
        rings.append([bm.verts.new(p + (side * math.cos(a) + up * math.sin(a)) * r)
                      for a in (k / seg * 2 * math.pi for k in range(seg))])
    for a, b in zip(rings, rings[1:]):
        for i in range(seg):
            bm.faces.new((a[i], a[(i + 1) % seg], b[(i + 1) % seg], b[i]))
    bm.faces.new(rings[0])
    bm.faces.new(rings[-1])
    return obj_from(bm, material)


def ball(material, r, loc, scale=(1, 1, 1), sub=2, rot=(0, 0, 0)):
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=sub, radius=r)
    bmesh.ops.scale(bm, vec=scale, verts=bm.verts)
    return move(obj_from(bm, material), loc, rot)


PARTS = []


def finish(name):
    """Склеивает накопленные детали в один предмет."""
    bpy.ops.object.select_all(action='DESELECT')
    for o in PARTS:
        o.select_set(True)
    bpy.context.view_layer.objects.active = PARTS[0]
    bpy.ops.object.join()
    PARTS[0].name = name
    PARTS.clear()


# ---------- библиотека ----------
for sx in (-0.27, 0.27):
    tube('walnut_dark', [(sx, -0.26, 0), (sx * 0.97, -0.25, 0.3), (sx, -0.24, 0.55)], (0.028, 0.04))
    tube('walnut_dark', [(sx, 0.32, 0), (sx, 0.24, 0.35), (sx, 0.25, 0.62), (sx * 0.95, 0.34, 1.18)], 0.036)
rbox('walnut', (0.66, 0.62, 0.07), (0, 0, 0.55), 0.025)
rbox('leather_green', (0.56, 0.52, 0.07), (0, -0.02, 0.6), 0.035, 3)
tube('walnut', [(-0.28, 0.33, 1.1), (0, 0.37, 1.22), (0.28, 0.33, 1.1)], 0.045)
tube('walnut', [(-0.27, 0.29, 0.8), (0, 0.33, 0.84), (0.27, 0.29, 0.8)], 0.028)
rbox('leather_green', (0.2, 0.045, 0.34), (0, 0.33, 0.98), 0.02)
finish('chair_wood')

rbox('walnut', (4.6, 1.3, 0.09), (0, 0, 0.92), 0.035, 3)
rbox('leather_green', (4.1, 0.9, 0.012), (0, 0, 0.966), 0.004)
rbox('walnut_dark', (4.3, 1.06, 0.13), (0, 0, 0.82), 0.02)
for x in (-2.05, 0, 2.05):
    for y in (-0.48, 0.48):
        lathe('walnut_dark', [(0.05, 0), (0.085, 0.04), (0.05, 0.12), (0.095, 0.3), (0.045, 0.56), (0.07, 0.68), (0.06, 0.78), (0.085, 0.84)], (x, y, 0), 14)
finish('table_library')

lathe('gold', [(0.17, 0), (0.17, 0.025), (0.06, 0.05), (0.028, 0.09), (0.022, 0.36)])
tube('gold', [(0, 0, 0.33), (0, -0.05, 0.43), (0, -0.02, 0.47)], 0.018)
for k, sc in ((0, 1.0),):
    bm = bmesh.new()
    rings = []
    for ex in (-0.26, -0.2, 0, 0.2, 0.26):
        r = 0.13 if abs(ex) < 0.25 else 0.09
        rings.append([bm.verts.new((ex, math.cos(a) * r, 0.44 + math.sin(a) * r * 0.85)) for a in (i / 10 * math.pi for i in range(11))])
    for a, b in zip(rings, rings[1:]):
        for i in range(10):
            bm.faces.new((a[i], a[i + 1], b[i + 1], b[i]))
    obj_from(bm, 'glass_green')
rbox('bulb', (0.42, 0.16, 0.012), (0, 0, 0.44), 0.003)
tube('gold', [(0.1, -0.1, 0.43), (0.1, -0.12, 0.3)], 0.006)
finish('lamp_banker')

# ---------- банкетный зал ----------
lathe('cloth', [(1.34, 0.02), (1.27, 0.35), (1.21, 0.75), (1.2, 0.93), (1.14, 0.955)], seg=72, wave=0.055, folds=18)
lathe('cloth_violet', [(1.225, 0.9), (1.215, 0.962), (0.0, 0.966)], seg=48)
lathe('gold', [(0.3, 0.965), (0.28, 0.985), (0.07, 1.0), (0.04, 1.18), (0.075, 1.3), (0.035, 1.45), (0.03, 1.8), (0.06, 1.84)])
for k in range(4):
    a = k / 4 * 2 * math.pi + 0.4
    c, s = math.cos(a), math.sin(a)
    tube('gold', [(0, 0, 1.5), (c * 0.2, s * 0.2, 1.4), (c * 0.38, s * 0.38, 1.55), (c * 0.4, s * 0.4, 1.72)], 0.018)
    lathe('gold', [(0.02, 0), (0.055, 0.04), (0.06, 0.06)], (c * 0.4, s * 0.4, 1.7), 10)
    lathe('porcelain', [(0.022, 0), (0.022, 0.2)], (c * 0.4, s * 0.4, 1.76), 8)
    ball('flame', 0.028, (c * 0.4, s * 0.4, 2.0), (1, 1, 2), 1)
lathe('porcelain', [(0.022, 0), (0.022, 0.22)], (0, 0, 1.83), 8)
ball('flame', 0.03, (0, 0, 2.09), (1, 1, 2), 1)
for i in range(8):
    a = i / 8 * 2 * math.pi
    c, s = math.cos(a), math.sin(a)
    lathe('gold', [(0.17, 0), (0.22, 0.018), (0.235, 0.022), (0.17, 0.012)], (c * 0.9, s * 0.9, 0.966), 20)
    lathe('porcelain', [(0.1, 0), (0.15, 0.022), (0.13, 0.02)], (c * 0.9, s * 0.9, 0.978), 16)
    lathe('crystal', [(0.045, 0), (0.008, 0.012), (0.008, 0.09), (0.05, 0.13), (0.048, 0.2)], (math.cos(a + 0.33) * 0.83, math.sin(a + 0.33) * 0.83, 0.966), 10)
    if i % 2:
        for _ in range(9):
            ball(random.choice(['red', 'deer_light', 'needle_light', 'dough']), 0.055,
                 (c * 0.52 + random.uniform(-0.09, 0.09), s * 0.52 + random.uniform(-0.09, 0.09), 1.02 + random.uniform(0, 0.05)), sub=1)
        lathe('gold', [(0.1, 0), (0.18, 0.04), (0.17, 0.035)], (c * 0.52, s * 0.52, 0.966), 16)
finish('table_banquet')

for sx in (-0.21, 0.21):
    tube('acrylic', [(sx, -0.21, 0), (sx * 0.95, -0.2, 0.5)], 0.024)
    tube('acrylic', [(sx, 0.27, 0), (sx, 0.2, 0.3), (sx, 0.21, 0.56), (sx * 0.92, 0.3, 1.02)], 0.026)
rbox('acrylic', (0.5, 0.48, 0.05), (0, 0, 0.51), 0.02)
rbox('cloth', (0.44, 0.42, 0.055), (0, -0.01, 0.555), 0.026, 3)
tube('acrylic', [(-0.195, 0.3, 1.0), (-0.12, 0.33, 1.14), (0, 0.335, 1.18), (0.12, 0.33, 1.14), (0.195, 0.3, 1.0)], 0.028)
for sx in (-0.07, 0.07):
    tube('acrylic', [(sx, 0.23, 0.56), (-sx * 0.5, 0.3, 0.85), (sx, 0.325, 1.14)], 0.014)
finish('chair_banquet')

lathe('gold', [(0.02, -0.45), (0.13, -0.36), (0.05, -0.2), (0.09, 0.0), (0.035, 0.18), (0.03, 0.75)])
for k in range(10):
    a = k / 10 * 2 * math.pi
    c, s = math.cos(a), math.sin(a)
    tube('gold', [(0, 0, -0.1), (c * 0.45, s * 0.45, -0.38), (c * 0.85, s * 0.85, -0.18), (c * 0.92, s * 0.92, 0.04)], 0.018, 6)
    lathe('crystal', [(0.02, 0), (0.08, 0.035), (0.09, 0.05)], (c * 0.92, s * 0.92, 0.02), 8)
    lathe('porcelain', [(0.018, 0), (0.018, 0.14)], (c * 0.92, s * 0.92, 0.07), 6)
    ball('flame', 0.025, (c * 0.92, s * 0.92, 0.25), (1, 1, 2), 1)
    # гирлянды хрустальных капель
    for j in range(1, 7):
        t = j / 7
        b = a + math.pi / 10
        x1, y1 = math.cos(a) * 0.92, math.sin(a) * 0.92
        x2, y2 = math.cos(a + math.pi / 5) * 0.92, math.sin(a + math.pi / 5) * 0.92
        ball('crystal', 0.028, (x1 + (x2 - x1) * t, y1 + (y2 - y1) * t, 0.02 - math.sin(t * math.pi) * 0.22), (1, 1, 1.5), 1)
    for j in range(1, 6):
        ball('crystal', 0.024, (c * 0.92 * j / 6, s * 0.92 * j / 6, 0.62 - math.sin(j / 6 * math.pi / 2) * 0.55), (1, 1, 1.6), 1)
    ball('crystal', 0.045, (c * 0.92, s * 0.92, -0.33), (1, 1, 2.2), 1)
for r, z, n in ((0.55, -0.55, 14), (0.3, -0.72, 9)):
    for k in range(n):
        a = k / n * 2 * math.pi
        ball('crystal', 0.035, (math.cos(a) * r, math.sin(a) * r, z), (1, 1, 2.6), 1)
ball('crystal', 0.12, (0, 0, -0.85), (1, 1, 1.5), 1)
finish('chandelier')

# ---------- кинотеатр: кресло, смотрит в -Y ----------
rbox('leather_brown', (0.86, 0.8, 0.26), (0, 0, 0.17), 0.06, 3)
rbox('leather_cream', (0.66, 0.68, 0.22), (0, -0.05, 0.39), 0.09, 4)
rbox('leather_cream', (0.7, 0.24, 0.8), (0, 0.33, 0.86), 0.11, 4, (-0.2, 0, 0))
rbox('leather_cream', (0.5, 0.2, 0.26), (0, 0.45, 1.32), 0.09, 4, (-0.2, 0, 0))
rbox('leather_brown', (0.6, 0.06, 0.7), (0, 0.48, 0.8), 0.03, 2, (-0.2, 0, 0))
for sx in (-0.45, 0.45):
    rbox('leather_brown', (0.18, 0.82, 0.5), (sx, 0, 0.35), 0.07, 3)
    rbox('leather_cream', (0.2, 0.7, 0.1), (sx, -0.02, 0.64), 0.045, 3)
    lathe('iron', [(0.062, 0), (0.062, 0.02), (0.045, 0.021)], (sx, -0.27, 0.69), 16)
finish('recliner')

# ---------- улица и парк ----------
for sx in (-1.2, 1.2):
    tube('iron', [(sx, -0.34, 0), (sx, -0.22, 0.3), (sx, -0.3, 0.54), (sx, 0.22, 0.52), (sx, 0.3, 0.28), (sx, 0.42, 0)], 0.035)
    tube('iron', [(sx, 0.22, 0.5), (sx, 0.34, 0.85), (sx, 0.44, 1.12), (sx, 0.36, 1.2)], 0.032)
    tube('iron', [(sx, 0.3, 0.74), (sx, -0.1, 0.8), (sx, -0.34, 0.74), (sx, -0.3, 0.62), (sx, -0.22, 0.66)], 0.028)
    tube('iron', [(sx, -0.28, 0.72), (sx, -0.26, 0.52)], 0.022)
for k in range(5):
    rbox('walnut', (2.55, 0.105, 0.045), (0, -0.27 + k * 0.125, 0.56), 0.015)
for k in range(3):
    rbox('walnut', (2.55, 0.045, 0.13), (0, 0.27 + k * 0.05, 0.72 + k * 0.165), 0.015, 2, (-0.28, 0, 0))
rbox('snow', (2.5, 0.09, 0.05), (0, 0.39, 1.17), 0.025, 3)
finish('bench')

lathe('iron', [(0.22, 0), (0.22, 0.1), (0.13, 0.18), (0.11, 0.5), (0.065, 0.62), (0.05, 3.6), (0.08, 3.68), (0.04, 3.76), (0.035, 4.05)], seg=14)
tube('iron', [(0, 0, 3.6), (0, -0.35, 4.15), (0, -0.72, 4.18), (0, -0.82, 3.98)], 0.03)
tube('iron', [(0, 0, 3.25), (0, -0.3, 3.5), (0, -0.42, 3.86), (0, -0.28, 3.95), (0, -0.22, 3.82)], 0.018)
lathe('iron', [(0.04, 0.3), (0.2, 0.22), (0.23, 0.2)], (0, -0.82, 3.7), 8)
lathe('bulb', [(0.1, -0.12), (0.15, 0.03), (0.19, 0.19)], (0, -0.82, 3.72), 8)
lathe('iron', [(0.02, 0), (0.09, 0.05), (0.11, 0.07)], (0, -0.82, 3.53), 8)
finish('streetlamp')


def fir_tier(z, radius, height, teeth, material, droop, twist):
    """Ярус ветвей: зубчатый край свисает вниз."""
    bm = bmesh.new()
    top = bm.verts.new((0, 0, z + height))
    mid, edge = [], []
    n = teeth * 2
    for i in range(n):
        a = i / n * 2 * math.pi + twist
        tip = i % 2 == 0
        r = radius * (1.0 if tip else 0.68) * random.uniform(0.9, 1.08)
        mid.append(bm.verts.new((math.cos(a) * r * 0.55, math.sin(a) * r * 0.55, z + height * 0.38)))
        edge.append(bm.verts.new((math.cos(a) * r, math.sin(a) * r, z - (droop if tip else -droop * 0.6))))
    centre = bm.verts.new((0, 0, z + height * 0.15))
    for i in range(n):
        j = (i + 1) % n
        bm.faces.new((top, mid[i], mid[j]))
        bm.faces.new((mid[i], edge[i], edge[j], mid[j]))
        bm.faces.new((centre, edge[j], edge[i]))
    obj_from(bm, material, smooth=False)


lathe('bark', [(0.3, 0), (0.2, 0.3), (0.16, 1.5)], seg=10)
for i, (z, r) in enumerate(((0.85, 1.75), (1.55, 1.48), (2.2, 1.22), (2.8, 0.95), (3.35, 0.68), (3.85, 0.42))):
    fir_tier(z, r, 0.95 - i * 0.05, max(7, 12 - i), 'needle' if i % 2 else 'needle_light', 0.16, i * 0.37)
    fir_tier(z + 0.2, r * 0.66, 0.72 - i * 0.04, max(6, 10 - i), 'snow', 0.07, i * 0.37)
ball('snow', 0.12, (0, 0, 4.6), (1, 1, 1.6), 1)
finish('fir')


def remesh(o, voxel, ratio):
    """Сплавляет детали в гладкое тело."""
    bpy.context.view_layer.objects.active = o
    bpy.ops.object.select_all(action='DESELECT')
    o.select_set(True)
    m = o.modifiers.new('r', 'REMESH')
    m.mode, m.voxel_size = 'VOXEL', voxel
    bpy.ops.object.modifier_apply(modifier='r')
    d = o.modifiers.new('d', 'DECIMATE')
    d.ratio = ratio
    bpy.ops.object.modifier_apply(modifier='d')
    for p in o.data.polygons:
        p.use_smooth = True
    return o


def fuse(voxel, ratio):
    finish('tmp')
    o = bpy.data.objects['tmp']
    remesh(o, voxel, ratio)
    o.name = 'body'
    PARTS.append(o)


# олень: туловище, шея и ноги сплавляются, рога отдельными ветками
ball('deer_light', 0.34, (0, 0.05, 1.0), (0.8, 1.55, 0.95), 3)
ball('deer_light', 0.27, (0, -0.32, 1.06), (0.9, 1.0, 1.15), 3)
tube('deer_light', [(0, -0.38, 1.1), (0, -0.56, 1.42), (0, -0.62, 1.7)], (0.19, 0.1), 10)
ball('deer_light', 0.14, (0, -0.68, 1.76), (0.85, 1.2, 0.9), 3)
tube('deer_light', [(0, -0.72, 1.76), (0, -0.92, 1.65)], (0.09, 0.05), 10)
for sx in (-0.17, 0.17):
    tube('deer_light', [(sx, -0.32, 0.95), (sx * 1.1, -0.38, 0.52), (sx, -0.34, 0.42), (sx, -0.37, 0.03)], (0.11, 0.045), 10)
    tube('deer_light', [(sx, 0.42, 1.02), (sx * 1.15, 0.5, 0.64), (sx, 0.66, 0.36), (sx, 0.56, 0.03)], (0.14, 0.045), 10)
tube('deer_light', [(0, 0.54, 1.14), (0, 0.66, 1.2), (0, 0.7, 1.08)], (0.09, 0.04), 10)
fuse(0.035, 0.22)
for sx in (-1, 1):
    tube('gold', [(sx * 0.07, -0.64, 1.86), (sx * 0.24, -0.56, 2.12), (sx * 0.3, -0.62, 2.38), (sx * 0.22, -0.74, 2.55)], (0.03, 0.012), 7)
    tube('gold', [(sx * 0.22, -0.57, 2.09), (sx * 0.4, -0.5, 2.2), (sx * 0.46, -0.52, 2.36)], (0.022, 0.01), 7)
    tube('gold', [(sx * 0.29, -0.61, 2.34), (sx * 0.34, -0.48, 2.52)], (0.018, 0.008), 7)
    tube('deer_light', [(sx * 0.1, -0.66, 1.84), (sx * 0.24, -0.62, 1.92)], (0.05, 0.012), 8)
    ball('black', 0.022, (sx * 0.085, -0.8, 1.78), sub=1)
ball('red', 0.05, (0, -0.95, 1.65), sub=2)
tube('red', [(-0.16, -0.5, 1.38), (0, -0.66, 1.3), (0.16, -0.5, 1.38)], 0.035)
finish('deer')

# сани
profile = spline([(-0.95, 0.62), (-1.15, 1.05), (-0.95, 1.2), (-0.62, 0.78), (0.1, 0.66), (0.62, 0.85), (0.95, 1.5), (1.2, 1.55), (1.12, 1.0), (0.85, 0.42), (-0.55, 0.38), (-0.95, 0.62)], 6)
for sx in (-0.62, 0.62):
    bm = bmesh.new()
    face = bm.faces.new([bm.verts.new((sx, y, z)) for y, z in ((p.x, p.y) for p in (Vector(q) for q in profile[:-1]))])
    ext = bmesh.ops.extrude_face_region(bm, geom=[face])
    bmesh.ops.translate(bm, vec=(0.09 if sx < 0 else -0.09, 0, 0), verts=[v for v in ext['geom'] if isinstance(v, bmesh.types.BMVert)])
    obj_from(bm, 'red')
    tube('gold', [(sx, y, z) for y, z in ((p.x, p.y) for p in (Vector(q) for q in profile[::3]))], 0.035)
    tube('gold', [(sx, -1.35, 0.55), (sx, -1.2, 0.14), (sx, -0.7, 0.05), (sx, 0.9, 0.05), (sx, 1.25, 0.2), (sx, 1.2, 0.4)], 0.045)
    for y in (-0.55, 0.65):
        tube('gold', [(sx, y, 0.06), (sx, y, 0.42)], 0.03)
rbox('red', (1.2, 1.5, 0.08), (0, 0.15, 0.42), 0.02)
rbox('red', (1.2, 0.1, 0.9), (0, 0.95, 0.95), 0.04, 3, (-0.25, 0, 0))
rbox('leather_brown', (1.14, 0.5, 0.2), (0, 0.6, 0.62), 0.08, 4)
for i in range(7):
    col = ['blue', 'needle_light', 'gold', 'cloth_violet'][i % 4]
    x, y, z = random.uniform(-0.35, 0.35), random.uniform(-0.5, 0.25), 0.62 + random.uniform(0, 0.15)
    s = random.uniform(0.26, 0.4)
    rbox(col, (s, s, s), (x, y, z), 0.04, 2, (0, 0, random.uniform(0, 1.5)))
    rbox('icing', (s + 0.012, 0.06, s + 0.012), (x, y, z), 0.008, 1)
ball('cloth', 0.3, (0.25, 0.25, 0.85), (1, 1, 1.25), 2)
finish('sleigh')

# Аяз Ата
lathe('blue', [(0.74, 0.02), (0.6, 0.45), (0.44, 1.0), (0.4, 1.35), (0.36, 1.62), (0.2, 1.84), (0.12, 1.9)], seg=40, wave=0.05, folds=12)
lathe('fur', [(0.73, 0.0), (0.79, 0.07), (0.75, 0.15), (0.7, 0.13)], seg=40)
tube('fur', [(0, -0.74, 0.14), (0, -0.57, 0.55), (0, -0.45, 1.0), (0, -0.41, 1.35), (0, -0.35, 1.62)], 0.065)
lathe('red', [(0.43, 1.02), (0.45, 1.07), (0.44, 1.13)], seg=40)
rbox('gold', (0.13, 0.05, 0.11), (0, -0.45, 1.07), 0.012)
ball('skin', 0.22, (0, -0.04, 2.02), (1, 0.95, 1.05), 3)
ball('skin', 0.05, (0, -0.26, 2.0), sub=2)
for sx in (-0.075, 0.075):
    ball('black', 0.022, (sx, -0.235, 2.07), sub=1)
    ball('skin', 0.055, (sx * 1.7, -0.19, 1.98), sub=2)
    tube('fur', [(sx * 0.3, -0.26, 1.95), (sx * 1.6, -0.27, 1.92), (sx * 2.7, -0.2, 1.86)], (0.045, 0.012), 8)
    tube('fur', [(sx * 0.5, -0.23, 2.13), (sx * 1.8, -0.21, 2.14)], (0.028, 0.012), 8)
tube('red', [(-0.04, -0.245, 1.9), (0, -0.25, 1.885), (0.04, -0.245, 1.9)], 0.012)
for k in range(9):
    x = (k - 4) * 0.055
    length = 0.62 - abs(x) * 1.5
    tube('fur', [(x, -0.19, 1.9 - abs(x) * 0.1), (x * 1.2, -0.34, 1.68), (x * 0.9, -0.41, 1.9 - length), (x * 0.7, -0.38, 1.84 - length)], (0.06, 0.01), 8)
lathe('blue', [(0.24, 2.17), (0.23, 2.34), (0.17, 2.48), (0.05, 2.56)], (0, 0.01, 0), 24)
lathe('fur', [(0.23, 2.13), (0.29, 2.18), (0.27, 2.26), (0.22, 2.24)], (0, 0.01, 0), 24)
ball('fur', 0.07, (0, 0.02, 2.6), sub=2)
for sx in (-1, 1):
    tube('blue', [(sx * 0.3, 0, 1.68), (sx * 0.56, -0.06, 1.4), (sx * 0.6, -0.28, 1.28)], (0.15, 0.11), 14)
    lathe('fur', [(0.13, -0.05), (0.15, 0.02), (0.12, 0.07)], (sx * 0.6, -0.29, 1.28), 18, rot=(math.radians(58), 0, 0))
    ball('red', 0.09, (sx * 0.6, -0.39, 1.25), (1, 1.1, 0.9), 2)
tube('gold', [(0.68, -0.42, 0.05), (0.66, -0.42, 2.2)], 0.028)
for k in range(6):
    a = k / 6 * 2 * math.pi
    tube('crystal', [(0.66, -0.42, 2.36), (0.66 + math.cos(a) * 0.19, -0.42, 2.36 + math.sin(a) * 0.19)], (0.028, 0.006), 6)
ball('crystal', 0.07, (0.66, -0.42, 2.36), sub=1)
ball('cloth_violet', 0.36, (-0.72, 0.2, 0.38), (1, 1, 1.15), 2)
lathe('gold', [(0.1, 0.7), (0.07, 0.76), (0.14, 0.86)], (-0.72, 0.2, 0), 14)
finish('ayaz')

# пряничный человечек: пухлый контур
ball('dough', 0.5, (0, 0, 2.05), (1, 0.45, 1), 3)
ball('dough', 0.5, (0, 0, 1.2), (1.05, 0.45, 1.2), 3)
for sx in (-1, 1):
    tube('dough', [(sx * 0.3, 0, 1.5), (sx * 0.62, 0, 1.45), (sx * 0.86, 0, 1.25)], (0.21, 0.18), 14)
    tube('dough', [(sx * 0.24, 0, 0.9), (sx * 0.36, 0, 0.55), (sx * 0.46, 0, 0.2)], (0.24, 0.2), 14)
fuse(0.05, 0.2)
for sx in (-1, 1):
    ball('black', 0.055, (sx * 0.17, -0.22, 2.16), sub=2)
    ball('red', 0.07, (sx * 0.29, -0.2, 1.98), (1, 0.35, 1), 2)
    tube('icing', [(sx * 0.66, -0.16, 1.55), (sx * 0.72, -0.19, 1.37), (sx * 0.68, -0.16, 1.2)], 0.028)
    tube('icing', [(sx * 0.27, -0.2, 0.42), (sx * 0.4, -0.21, 0.5), (sx * 0.54, -0.18, 0.42)], 0.028)
tube('icing', [(-0.16, -0.23, 1.94), (0, -0.24, 1.86), (0.16, -0.23, 1.94)], 0.028)
for sx in (-1, 1):
    ball('red', 0.11, (sx * 0.13, -0.24, 1.66), (1.4, 0.6, 0.9), 2)
for z in (1.62, 1.38, 1.13):
    ball('needle_light' if z != 1.62 else 'red', 0.07, (0, -0.255, z), (1, 0.7, 1), 2)
finish('gingerman')

bpy.ops.export_scene.gltf(filepath=str(OUT), export_format='GLB', export_yup=True, export_apply=True,
                          export_texcoords=False, export_materials='EXPORT', export_animations=False)
for o in bpy.context.collection.objects:
    o.data.calc_loop_triangles()
    print('prop', o.name, len(o.data.loop_triangles))
print('saved', OUT, OUT.stat().st_size)
