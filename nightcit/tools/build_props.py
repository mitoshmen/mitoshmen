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


# ---------- мелкие предметы ----------
mat('velvet', (132, 14, 34), 0.75)
mat('popcorn', (255, 236, 176), 0.8, 0, 0.12)
mat('soda_red', (200, 30, 52), 0.35)

# ведро попкорна: полосатый конус и горка зёрен
for i in range(12):
    a0, a1 = i / 12 * 2 * math.pi, (i + 1) / 12 * 2 * math.pi
    bm = bmesh.new()
    vs = [bm.verts.new((math.cos(a) * r, math.sin(a) * r, z)) for a, r, z in ((a0, 0.14, 0), (a1, 0.14, 0), (a1, 0.21, 0.4), (a0, 0.21, 0.4))]
    bm.faces.new(vs)
    obj_from(bm, 'soda_red' if i % 2 else 'porcelain', False)
lathe('porcelain', [(0.212, 0.39), (0.225, 0.41), (0.205, 0.43)], seg=24)
for i in range(60):
    r = random.uniform(0, 0.17)
    a = random.uniform(0, 6.28)
    z = 0.41 + (0.17 - r) * 0.75 + random.uniform(-0.01, 0.03)
    ball('popcorn', random.uniform(0.032, 0.048), (math.cos(a) * r, math.sin(a) * r, z), (1, 1, 0.85), 1)
finish('popcorn')

lathe('soda_red', [(0.085, 0), (0.12, 0.34)], seg=16)
lathe('porcelain', [(0.128, 0.335), (0.125, 0.36), (0.05, 0.39)], seg=16)
tube('porcelain', [(0.02, 0, 0.36), (0.035, 0, 0.5), (0.09, 0, 0.55)], 0.014)
finish('soda')

# раскрытая книга: выгнутые страницы
for side in (-1, 1):
    bm = bmesh.new()
    rows = []
    for i in range(8):
        t = i / 7
        x = side * t * 0.27
        z = 0.028 + math.sin(t * math.pi) * 0.028 + (1 - t) * 0.008
        rows.append((bm.verts.new((x, -0.18, z)), bm.verts.new((x, 0.18, z))))
    for a, b in zip(rows, rows[1:]):
        bm.faces.new((a[0], b[0], b[1], a[1]) if side > 0 else (a[0], a[1], b[1], b[0]))
    obj_from(bm, 'paper')
    for k in range(7):
        rbox('walnut_dark', (0.19 - (0.05 if k == 6 else 0), 0.008, 0.002), (side * 0.145, 0.13 - k * 0.042, 0.063), 0.001)
rbox('red', (0.6, 0.39, 0.022), (0, 0, 0.012), 0.008)
tube('gold', [(0.0, 0.1, 0.05), (0.03, -0.14, 0.066), (0.06, -0.24, 0.02)], 0.008)
finish('book_open')

for i, col in enumerate(('red', 'needle', 'blue')):
    w = 0.4 - i * 0.04
    z = i * 0.085
    rot = (0, 0, random.uniform(-0.25, 0.25))
    rbox(col, (w, 0.3, 0.022), (0, 0, z + 0.011), 0.006, 1, rot)
    rbox('paper', (w - 0.035, 0.27, 0.05), (0, 0, z + 0.047), 0.006, 1, rot)
    rbox(col, (w, 0.3, 0.022), (0, 0, z + 0.083), 0.006, 1, rot)
finish('books')

# складки занавеса высотой 6 м
bm = bmesh.new()
cols = []
for i in range(17):
    x = -0.45 + i * 0.9 / 16
    y = math.sin(i / 16 * math.pi * 4) * 0.13
    cols.append((bm.verts.new((x, y * 1.25, 0)), bm.verts.new((x * 0.93, y, 3)), bm.verts.new((x, y * 0.8, 6))))
for a, b in zip(cols, cols[1:]):
    for k in range(2):
        bm.faces.new((a[k], b[k], b[k + 1], a[k + 1]))
obj_from(bm, 'velvet')
finish('curtain')

rbox('iron', (0.55, 0.7, 0.3), (0, 0, 0), 0.07, 3)
lathe('iron', [(0.11, 0), (0.12, 0.12), (0.09, 0.14)], (0, -0.35, 0), 16, rot=(math.radians(90), 0, 0))
lathe('bulb', [(0.075, 0), (0.0, 0.01)], (0, -0.5, 0), 16, rot=(math.radians(90), 0, 0))
for y in (-0.05, 0.25):
    lathe('gold', [(0.2, -0.03), (0.2, 0.03)], (0, y, 0.36), 20, rot=(0, math.radians(90), 0))
tube('iron', [(0, 0, 0.15), (0, 0.1, 1.6)], 0.04)
finish('projector')

# колонна с каннелюрами и капителью, высота 8 м
rbox('porcelain', (0.9, 0.9, 0.25), (0, 0, 0.125), 0.05, 2)
lathe('porcelain', [(0.4, 0.25), (0.45, 0.38), (0.34, 0.55)], seg=24)
lathe('porcelain', [(0.32, 0.55), (0.3, 3.5), (0.26, 7.2)], seg=48, wave=0.07, folds=16)
lathe('gold', [(0.28, 7.2), (0.36, 7.3), (0.3, 7.4), (0.46, 7.72), (0.42, 7.76)], seg=24)
for k in range(4):
    a = k * math.pi / 2 + math.pi / 4
    c, s_ = math.cos(a), math.sin(a)
    tube('gold', [(c * 0.3, s_ * 0.3, 7.45), (c * 0.55, s_ * 0.55, 7.7), (c * 0.62, s_ * 0.62, 7.52), (c * 0.5, s_ * 0.5, 7.5)], 0.035)
rbox('gold', (0.95, 0.95, 0.16), (0, 0, 7.84), 0.04, 2)
finish('column')

# бра с тремя свечами
lathe('gold', [(0.14, 0), (0.12, 0.03), (0.04, 0.06)], (0, 0, 0), 16, rot=(math.radians(90), 0, 0))
for x in (-0.3, 0, 0.3):
    z = 0.22 if x == 0 else 0.14
    tube('gold', [(0, -0.04, 0), (x * 0.5, -0.22, -0.16), (x, -0.26, z - 0.1)], 0.018)
    lathe('gold', [(0.02, 0), (0.07, 0.03)], (x, -0.26, z - 0.1), 10)
    lathe('porcelain', [(0.022, 0), (0.022, 0.16)], (x, -0.26, z - 0.07), 8)
    ball('flame', 0.03, (x, -0.26, z + 0.13), (1, 1, 2), 1)
for x in (-0.3, -0.15, 0.15, 0.3):
    ball('crystal', 0.03, (x, -0.25, -0.2), (1, 1, 2.2), 1)
finish('sconce')

# большая напольная ваза с цветами
lathe('porcelain', [(0.24, 0), (0.16, 0.1), (0.34, 0.5), (0.3, 0.75), (0.13, 1.0), (0.2, 1.14)], seg=24)
lathe('gold', [(0.342, 0.48), (0.355, 0.53), (0.335, 0.58)], seg=24)
for i in range(70):
    a, r = random.uniform(0, 6.28), random.uniform(0, 0.55)
    z = 1.75 - r * r * 1.1 + random.uniform(-0.12, 0.12)
    col = random.choice(['porcelain', 'cloth_violet', 'icing', 'needle_light', 'needle_light'])
    ball(col, random.uniform(0.07, 0.13), (math.cos(a) * r, math.sin(a) * r, z), (1, 1, 0.7), 1)
    if i % 6 == 0:
        tube('needle', [(0, 0, 1.05), (math.cos(a) * r * 0.5, math.sin(a) * r * 0.5, 1.4), (math.cos(a) * r, math.sin(a) * r, z)], 0.014)
finish('vase')

# лампочка гирлянды с патроном
lathe('iron', [(0.025, 0.03), (0.028, 0.08)], seg=8)
ball('bulb', 0.055, (0, 0, -0.01), (1, 1, 1.35), 2)
finish('bulb')

# мягкий клубный диван
mat('plum', (150, 24, 92), 0.6)
mat('speaker', (24, 24, 30), 0.55)
rbox('plum', (2.9, 0.85, 0.3), (0, 0, 0.22), 0.12, 3)
for x in (-0.9, 0, 0.9):
    rbox('plum', (0.88, 0.75, 0.26), (x, -0.06, 0.45), 0.12, 3)
    rbox('plum', (0.9, 0.28, 0.72), (x, 0.33, 0.85), 0.13, 3, (math.radians(-10), 0, 0))
    ball('gold', 0.035, (x, 0.17, 0.9))
for x in (-1.47, 1.47):
    rbox('plum', (0.26, 0.9, 0.55), (x, 0, 0.45), 0.12, 3)
for x in (-1.3, 1.3):
    for y in (-0.3, 0.3):
        lathe('gold', [(0.03, 0), (0.06, 0.1)], (x, y, 0), 10)
finish('sofa')

# колонка с динамиками
rbox('speaker', (0.9, 0.8, 2.2), (0, 0, 1.1), 0.08, 2)
for z, r in ((0.55, 0.32), (1.3, 0.32), (1.88, 0.15)):
    lathe('iron', [(r, 0), (r * 0.82, 0.05), (r * 0.5, 0.0), (r * 0.22, 0.05), (0.0, 0.07)], (0, -0.4, z), 24, rot=(math.radians(90), 0, 0))
    lathe('crystal', [(r * 1.02, 0), (r * 1.1, 0.03), (r, 0.05)], (0, -0.4, z), 24, rot=(math.radians(90), 0, 0))
finish('speaker')


mat('felt', (18, 118, 74), 0.95)
mat('ivory', (246, 236, 208), 0.35)
mat('card_red', (190, 34, 52), 0.5)
mat('card_blue', (38, 92, 190), 0.5)
mat('pink', (244, 160, 186), 0.7)
mat('leaf', (52, 120, 68), 0.85)

# бильярдный стол: сукно, борта, шесть луз, точёные ножки
rbox('felt', (3.04, 1.54, 0.08), (0, 0, 0.86), 0.01)
for x, w in ((-0.79, 1.34), (0.79, 1.34)):
    for y in (-0.84, 0.84):
        rbox('walnut_dark', (w, 0.16, 0.16), (x, y, 0.94), 0.05, 3)
        rbox('felt', (w - 0.06, 0.04, 0.05), (x, math.copysign(0.762, y), 0.93), 0.018, 2)
        for k in (-0.45, 0, 0.45):
            ball('ivory', 0.014, (x + k, y, 1.02), (1, 1, 0.35), 1)
for x in (-1.61, 1.61):
    rbox('walnut_dark', (0.16, 1.36, 0.16), (x, 0, 0.94), 0.05, 3)
    rbox('felt', (0.04, 1.3, 0.05), (math.copysign(1.512, x), 0, 0.93), 0.018, 2)
    for k in (-0.4, 0, 0.4):
        ball('ivory', 0.014, (x, k, 1.02), (1, 1, 0.35), 1)
rbox('needle_light', (0.008, 1.44, 0.001), (-0.74, 0, 0.901), 0.0003)
ball('ivory', 0.012, (0.666, 0, 0.9), (1, 1, 0.15), 1)
mat('pocket', (2, 2, 3), 1.0)
# лузы: тёмное отверстие на уровне сукна и тонкая латунная скоба вокруг
for x in (-1.5, 0, 1.5):
    for y in (-0.765, 0.765):
        lathe('pocket', [(0.092, 0.896), (0.088, 0.904)], (x, y, 0), 24)
        away = math.atan2(math.copysign(1, y), math.copysign(1, x) if x else 0)
        tube('gold', [(x + math.cos(away + a) * 0.112, y + math.sin(away + a) * 0.112, 1.025) for a in (i / 8 * 3.4 - 1.7 for i in range(9))], 0.022, 8, 3)
rbox('walnut', (3.2, 1.7, 0.2), (0, 0, 0.73), 0.04, 2)
for x in (-1.35, 1.35):
    for y in (-0.62, 0.62):
        lathe('walnut_dark', [(0.09, 0), (0.13, 0.08), (0.08, 0.14), (0.15, 0.42), (0.11, 0.6), (0.14, 0.66)], (x, y, 0), 20)
finish('pool_table')

# круглый карточный стол
lathe('walnut', [(0.0, 0.76), (1.3, 0.76), (1.36, 0.82), (1.3, 0.88), (1.16, 0.86)], seg=48)
lathe('felt', [(1.16, 0.85), (0.0, 0.855)], seg=48)
lathe('gold', [(1.362, 0.8), (1.375, 0.82), (1.362, 0.84)], seg=48)
lathe('walnut_dark', [(0.5, 0), (0.55, 0.06), (0.14, 0.14), (0.12, 0.6), (0.3, 0.76)], seg=24)
for i in range(16):
    rbox(('card_red', 'card_blue', 'gold', 'needle_light')[i % 4], (0.17, 0.26, 0.006), (random.uniform(-0.12, 0.12), random.uniform(-0.1, 0.1), 0.862 + i * 0.007), 0.002, 1, (0, 0, random.uniform(-0.6, 0.6)))
for k in range(4):
    a = k * math.pi / 2
    for i in range(5):
        t = (i - 2) * 0.09
        rbox('ivory', (0.16, 0.24, 0.006), (math.cos(a) * 0.82 - math.sin(a) * t, math.sin(a) * 0.82 + math.cos(a) * t, 0.862 + i * 0.004), 0.002, 1, (0, 0, a + math.pi / 2 - t * 1.5))
finish('card_table')

# доска тоғызқұмалақ: лунки, два казана, камни
lathe('walnut_dark', [(0.5, 0), (0.55, 0.06), (0.14, 0.14), (0.12, 0.62), (0.3, 0.74)], seg=24)
rbox('walnut', (2.3, 1.1, 0.14), (0, 0, 0.8), 0.08, 3)
for side in (-1, 1):
    for i in range(9):
        x = -0.92 + i * 0.23
        lathe('walnut_dark', [(0.0, 0.872), (0.07, 0.874), (0.095, 0.9), (0.105, 0.87)], (x, side * 0.33, 0), 16)
        for k in range(5):
            ball('black', 0.03, (x + random.uniform(-0.035, 0.035), side * 0.33 + random.uniform(-0.04, 0.04), 0.9 + k * 0.008), (1, 1.3, 0.8), 1)
    rbox('walnut_dark', (0.95, 0.19, 0.03), (side * 0.52, 0, 0.87), 0.08, 3)
for i in range(30):
    ball('black', 0.03, (random.uniform(-0.9, -0.15), random.uniform(-0.05, 0.05), 0.9), (1, 1.3, 0.8), 1)
finish('togyz_board')

# кий
tube('walnut', [(0, 0, 0), (0.7, 0, 0)], 0.022, 8)
tube('ivory', [(0.7, 0, 0), (1.42, 0, 0)], 0.013, 8)
ball('card_blue', 0.016, (1.44, 0, 0), (1, 1, 1), 1)
finish('cue')

# игровой автомат
rbox('speaker', (0.8, 0.7, 1.1), (0, 0, 0.55), 0.06, 2)
rbox('speaker', (0.8, 0.45, 0.75), (0, 0.12, 1.45), 0.06, 2)
rbox('card_blue', (0.66, 0.06, 0.52), (0, -0.12, 1.47), 0.02, 2, (math.radians(-12), 0, 0))
rbox('bulb', (0.8, 0.5, 0.22), (0, 0.08, 1.93), 0.08, 3)
rbox('card_red', (0.8, 0.34, 0.09), (0, -0.36, 1.06), 0.03, 2, (math.radians(10), 0, 0))
tube('iron', [(-0.18, -0.4, 1.1), (-0.18, -0.42, 1.24)], 0.018)
ball('card_red', 0.045, (-0.18, -0.42, 1.27))
for i, col in enumerate(('gold', 'needle_light', 'card_blue')):
    lathe(col, [(0.035, 0), (0.028, 0.03), (0.0, 0.035)], (0.07 + i * 0.11, -0.4, 1.11), 12)
finish('arcade')

# мишень для дартса
for r, col in ((0.5, 'black'), (0.42, 'ivory'), (0.32, 'card_red'), (0.22, 'needle'), (0.12, 'ivory'), (0.05, 'card_red')):
    lathe(col, [(r, 0), (r * 0.98, 0.03), (0.0, 0.035)], (0, 0.03 - (0.5 - r) * 0.06, 0), 32, rot=(math.radians(90), 0, 0))
finish('dartboard')

# стул-пуф у стола
lathe('card_red', [(0.0, 0.46), (0.28, 0.47), (0.31, 0.54), (0.24, 0.6), (0.0, 0.61)], seg=20)
lathe('gold', [(0.22, 0), (0.24, 0.04), (0.04, 0.08), (0.035, 0.44), (0.2, 0.47)], seg=20)
finish('stool')

# свадебная арка из цветов и шаров, проём 6.6 м
for i in range(230):
    t = i / 229
    a = math.pi * t
    x, z = -math.cos(a) * 3.55, math.sin(a) * 2.2 + 3.1
    if i % 2:
        ball(random.choice(('ivory', 'ivory', 'pink', 'gold')), random.uniform(0.14, 0.26), (x + random.uniform(-0.2, 0.2), random.uniform(-0.2, 0.2), z + random.uniform(-0.2, 0.2)), (1, 1, 1), 1)
    else:
        ball('leaf', random.uniform(0.1, 0.2), (x + random.uniform(-0.3, 0.3), random.uniform(-0.1, 0.2), z + random.uniform(-0.3, 0.3)), (1.6, 0.5, 0.8), 1)
for side in (-1, 1):
    for i in range(70):
        ball(random.choice(('ivory', 'pink', 'leaf', 'leaf', 'gold')), random.uniform(0.12, 0.22), (side * 3.55 + random.uniform(-0.25, 0.25), random.uniform(-0.2, 0.2), random.uniform(0.2, 3.2)), (1, 1, 0.9), 1)
finish('flower_arch')

# стриженое деревце в вазоне
lathe('ivory', [(0.3, 0), (0.42, 0.55), (0.47, 0.62), (0.4, 0.66)], seg=20)
tube('bark', [(0, 0, 0.6), (0.02, 0, 1.6)], 0.05)
for z, r in ((1.15, 0.45), (1.85, 0.34)):
    ball('leaf', r, (0, 0, z), (1, 1, 0.92), 3)
    for i in range(14):
        a, c = random.uniform(0, 6.28), random.uniform(-0.6, 0.8)
        ball('bulb', 0.025, (math.cos(a) * r * math.sqrt(1 - c * c), math.sin(a) * r * math.sqrt(1 - c * c), z + c * r * 0.92), (1, 1, 1), 1)
finish('topiary')


mat('slate', (58, 62, 92), 0.55, 0.15)
mat('slate_green', (34, 92, 100), 0.5, 0.15)
mat('stone', (222, 208, 182), 0.85)
mat('glow', (255, 204, 120), 0.3, 0, 0.9)


def quad(material, pts):
    bm = bmesh.new()
    bm.faces.new([bm.verts.new(p) for p in pts])
    return obj_from(bm, material, False)


def mansard(w, d, slate):
    # крутой нижний скат с изломом, пологий верх; мансардные окна и золотой гребень
    hw, hd = w / 2 + 0.5, d / 2 + 0.5
    levels = [(0.0, 0.0), (0.35, 0.25), (1.6, 2.5), (1.75, 2.7), (5.5, 3.9)]
    corners = lambda i, z: [(-hw + i, -hd + i, z), (hw - i, -hd + i, z), (hw - i, hd - i, z), (-hw + i, hd - i, z)]
    for (i0, z0), (i1, z1) in zip(levels, levels[1:]):
        a, b = corners(i0, z0), corners(i1, z1)
        for k in range(4):
            quad(slate, [a[k], a[(k + 1) % 4], b[(k + 1) % 4], b[k]])
    quad(slate, corners(5.5, 3.9))
    # ряды черепицы
    for i, z in ((0.55, 0.65), (0.85, 1.2), (1.15, 1.7), (1.45, 2.2)):
        c = corners(i, z)
        for k in range(4):
            tube('iron', [c[k], c[(k + 1) % 4]], 0.035, 4, 1)
    for i, z, r in ((0.0, 0.02, 0.16), (1.68, 2.62, 0.1), (5.5, 3.95, 0.08)):
        c = corners(i, z)
        for k in range(4):
            tube('gold', [c[k], c[(k + 1) % 4]], r, 6, 1)
    for x, y in ((-hw, -hd), (hw, -hd), (hw, hd), (-hw, hd)):
        sx, sy = math.copysign(1, x), math.copysign(1, y)
        tube('gold', [(x, y, 0), (x - sx * 1.68, y - sy * 1.68, 2.6)], 0.09, 6, 1)
    # окна-люкарны на каждом скате
    for face, (span, depth) in enumerate(((w, hd), (d, hw), (w, hd), (d, hw))):
        turn = Matrix.Rotation(face * math.pi / 2, 4, 'Z')
        count = max(2, int(span // 5))
        for n in range(count):
            u = (n - (count - 1) / 2) * (span - 5) / max(1, count - 1)
            start = len(PARTS)
            y = -depth + 0.55
            rbox('stone', (1.3, 1.2, 1.35), (u, y + 0.45, 1.25), 0.05)
            rbox('glow', (0.85, 0.06, 0.9), (u, y - 0.17, 1.22), 0.02)
            rbox('walnut_dark', (0.07, 0.08, 0.9), (u, y - 0.18, 1.22), 0.01)
            rbox('walnut_dark', (0.85, 0.08, 0.07), (u, y - 0.18, 1.3), 0.01)
            for side in (-1, 1):
                quad(slate, [(u + side * 0.85, y - 0.3, 1.9), (u, y - 0.3, 2.55), (u, y + 1.3, 2.55), (u + side * 0.85, y + 1.3, 1.9)])
                tube('gold', [(u + side * 0.85, y - 0.3, 1.9), (u, y - 0.3, 2.55)], 0.06, 6, 1)
            quad('stone', [(u - 0.65, y - 0.15, 1.92), (u + 0.65, y - 0.15, 1.92), (u, y - 0.15, 2.45)])
            ball('gold', 0.1, (u, y - 0.3, 2.66), (1, 1, 1.6), 1)
            for o in PARTS[start:]:
                o.data.transform(turn)
    for sx in (-0.55, 0.55):
        x = sx * (hw - 5.5) * 1.4
        rbox('red', (0.9, 0.9, 1.7), (x, 0, 4.6), 0.05)
        rbox('stone', (1.1, 1.1, 0.22), (x, 0, 5.5), 0.05)


mansard(24, 24, 'slate')
finish('roof_club')
mansard(24, 22, 'slate_green')
finish('roof_games')

# арочное окно с каменным наличником: ширина 1.9, высота 3, лицом к -Y
def arch(material, w, h, y, z0=0.0):
    pts = [(-w / 2, y, z0), (w / 2, y, z0)]
    pts += [(math.cos(a) * w / 2, y, z0 + h - w / 2 + math.sin(a) * w / 2) for a in (math.pi * i / 16 for i in range(17))]
    return quad(material, pts)


arch('stone', 1.9, 3.0, -0.02)
arch('glow', 1.5, 2.72, -0.05, 0.14)
tube('stone', [(-0.95, -0.08, 0), (-0.95, -0.08, 2.05)], 0.09, 8, 1)
tube('stone', [(0.95, -0.08, 0), (0.95, -0.08, 2.05)], 0.09, 8, 1)
tube('stone', [(math.cos(a) * 0.95, -0.08, 2.05 + math.sin(a) * 0.95) for a in (math.pi * i / 10 for i in range(11))], 0.11, 8, 3)
rbox('stone', (0.26, 0.24, 0.4), (0, -0.1, 3.02), 0.04)
rbox('stone', (2.2, 0.32, 0.16), (0, -0.1, -0.02), 0.04, 2)
for x in (-0.38, 0.38, 0):
    rbox('walnut_dark', (0.06, 0.05, 2.4), (x, -0.07, 1.35), 0.01)
for z in (0.9, 1.8):
    rbox('walnut_dark', (1.5, 0.05, 0.06), (0, -0.07, z), 0.01)
tube('walnut_dark', [(math.cos(a) * 0.55, -0.07, 2.1 + math.sin(a) * 0.55) for a in (math.pi * i / 8 for i in range(9))], 0.035, 6, 3)
finish('arch_window')

# секция перил 2 м с точёными балясинами
for i in range(8):
    lathe('gold', [(0.045, 0), (0.025, 0.08), (0.055, 0.32), (0.022, 0.62), (0.038, 0.95)], (-0.875 + i * 0.25, 0, 0), 8)
rbox('walnut', (2.02, 0.13, 0.09), (0, 0, 1.0), 0.04, 2)
rbox('walnut_dark', (2.0, 0.1, 0.06), (0, 0, 0.03), 0.02)
for x in (-1.0, 1.0):
    lathe('walnut_dark', [(0.07, 0), (0.07, 1.0), (0.1, 1.05), (0.02, 1.16)], (x, 0, 0), 10)
finish('railing')

# лестница 9 м на высоту 4.6: ступени, ковёр, перила; поднимается к -X
N = 26
for i in range(N):
    x = 4.5 - (i + 0.5) * 9 / N
    z = 4.6 * (i + 0.5) / N
    rbox('walnut', (9 / N + 0.03, 2.3, 0.1), (x, 0, z - 0.04), 0.025)
    rbox('red', (9 / N + 0.04, 1.3, 0.02), (x, 0, z + 0.02), 0.006)
    if i % 3 == 0:
        for y in (-1.12, 1.12):
            lathe('gold', [(0.035, 0), (0.028, 0.5), (0.045, 1.0)], (x, y, z), 8)
for y in (-1.12, 1.12):
    tube('walnut', [(4.5, y, 1.05), (-4.5, y, 5.65)], 0.07, 8, 1)
    tube('walnut_dark', [(4.5, y, -0.05), (-4.5, y, 4.45)], 0.11, 6, 1)
finish('stair')

# стойка с киями у стены
rbox('walnut_dark', (1.5, 0.16, 0.14), (0, 0, 0.45), 0.04, 2)
rbox('walnut_dark', (1.5, 0.16, 0.1), (0, 0, 1.55), 0.04, 2)
rbox('walnut', (1.6, 0.04, 1.6), (0, 0.1, 1.05), 0.02)
for i in range(6):
    x = -0.6 + i * 0.24
    tube('walnut', [(x, -0.06, 0.5), (x, -0.06, 1.3)], 0.022, 8, 1)
    tube('ivory', [(x, -0.06, 1.3), (x, -0.06, 1.98)], 0.013, 8, 1)
    ball('card_blue', 0.016, (x, -0.06, 1.99), (1, 1, 1), 1)
finish('cue_rack')


mat('glass_blue', (62, 118, 176), 0.12, 0.65)
mat('glass_teal', (48, 140, 140), 0.12, 0.65)
mat('facade', (196, 170, 148), 0.8)
mat('facade_dark', (74, 70, 98), 0.6)
random.seed(7)


def windows(cx, w, h, y, z0, cols, floors, dark):
    # окна на стене, смотрящей в -Y; часть горит
    for f in range(floors):
        for c in range(cols):
            x = cx - w / 2 + (c + 0.5) * w / cols
            z = z0 + (f + 0.5) * h / floors
            hw, hh = w / cols * 0.36, h / floors * 0.32
            m = 'glow' if random.random() < 0.34 else dark
            quad(m, [(x - hw, y, z - hh), (x + hw, y, z - hh), (x + hw, y, z + hh), (x - hw, y, z + hh)])


def block(material, w, d, z0, h, cols, floors, dark):
    rbox(material, (w, d, h), (0, 0, z0 + h / 2), 0.08)
    for k in range(2):  # фасад и боковая стена, видимые из города
        start = len(PARTS)
        span, depth = (w, d) if k == 0 else (d, w)
        windows(0, span - 0.3, h - 0.5, -depth / 2 - 0.03, z0 + 0.25, cols, floors, dark)
        for o in PARTS[start:]:
            o.data.transform(Matrix.Rotation(k * math.pi / 2, 4, 'Z'))
    rbox('stone', (w + 0.25, d + 0.25, 0.22), (0, 0, z0 + h), 0.05)


block('facade_dark', 4.4, 3.4, 0, 11, 5, 10, 'glass_blue')
block('facade_dark', 3.4, 2.8, 11, 5, 4, 5, 'glass_blue')
block('facade_dark', 2.2, 2.0, 16, 2.6, 3, 2, 'glass_blue')
tube('gold', [(0, 0, 18.6), (0, 0, 22)], (0.14, 0.02), 8, 1)
finish('tower_glass')

block('facade', 4.2, 3.2, 0, 1.6, 3, 1, 'glass_teal')
block('facade', 3.8, 3.0, 1.6, 9, 4, 7, 'glass_teal')
for x in (-1.9, -0.63, 0.63, 1.9):
    rbox('stone', (0.18, 0.18, 9), (x, -1.52, 6.1), 0.04)
block('facade', 2.6, 2.4, 10.6, 2.4, 3, 2, 'glass_teal')
lathe('slate_green', [(1.5, 13.0), (1.0, 13.8), (0.25, 14.6), (0.06, 16.0)], seg=4, rot=(0, 0, math.radians(45)))
finish('tower_stone')

lathe('glass_teal', [(2.0, 0), (2.0, 12.5), (1.5, 13.6), (0.2, 14.4)], seg=28)
for i in range(1, 15):
    lathe('porcelain', [(2.07, i * 0.85), (2.07, i * 0.85 + 0.08)], seg=28)
for i in range(70):
    a, f = random.uniform(math.pi, 2 * math.pi), random.randrange(14)
    z = f * 0.85 + 0.2
    pts = [(math.cos(a + k) * 2.03, math.sin(a + k) * 2.03, z + dz) for k, dz in ((0, 0), (0.2, 0), (0.2, 0.55), (0, 0.55))]
    quad('glow', pts)
tube('gold', [(0, 0, 14.4), (0, 0, 16.6)], (0.1, 0.02), 8, 1)
finish('tower_round')

# козырёк кинотеатра: выгнутый, с лампочками по краю (лицом к -Y)
def curved(material, z0, z1, depth, width=6.4):
    front = [(-width / 2 + width * i / 20, -0.5 - math.sin(math.pi * i / 20) * depth) for i in range(21)]
    ring = [(-width / 2, 0)] + front + [(width / 2, 0)]
    bm = bmesh.new()
    lo = [bm.verts.new((x, y, z0)) for x, y in ring]
    hi = [bm.verts.new((x, y, z1)) for x, y in ring]
    for i in range(len(ring)):
        j = (i + 1) % len(ring)
        bm.faces.new((lo[i], lo[j], hi[j], hi[i]))
    bm.faces.new(hi)
    bm.faces.new(lo[::-1])
    return obj_from(bm, material, False)


curved('velvet', 0.0, 0.5, 1.6)
curved('gold', 0.5, 0.62, 1.72, 6.6)
curved('gold', -0.08, 0.0, 1.72, 6.6)
for i in range(29):
    t = i / 28
    x, y = -3.2 + 6.4 * t, -0.52 - math.sin(math.pi * t) * 1.62
    ball('bulb', 0.07, (x, y, -0.12), (1, 1, 1.2), 1)
    ball('bulb', 0.055, (x, y - 0.04, 0.66), (1, 1, 1), 1)
finish('marquee')

# катушка плёнки над входом
for y in (-0.16, 0.16):
    lathe('gold', [(1.25, 0), (1.25, 0.08), (1.12, 0.08), (1.12, 0)], (0, y, 0), 32, rot=(math.radians(90), 0, 0))
    for k in range(6):
        a = k * math.pi / 3
        tube('gold', [(0, y - 0.04, 0), (math.cos(a) * 1.15, y - 0.04, math.sin(a) * 1.15)], 0.09, 8, 1)
    lathe('velvet', [(0.3, 0), (0.3, 0.1), (0.0, 0.12)], (0, y, 0), 20, rot=(math.radians(90), 0, 0))
for k in range(6):
    a = k * math.pi / 3 + math.pi / 6
    ball('bulb', 0.14, (math.cos(a) * 0.68, -0.2, math.sin(a) * 0.68), (1, 1, 1), 2)
tube('iron', [(0, 0, -1.6), (0, 0, -0.3)], 0.09, 8, 1)
finish('film_reel')

# пилястра 8 м: цоколь, ствол с желобками, капитель
rbox('stone', (0.8, 0.3, 0.5), (0, 0, 0.25), 0.05, 2)
rbox('stone', (0.55, 0.16, 7.1), (0, 0, 4.05), 0.03)
for x in (-0.14, 0, 0.14):
    tube('gold', [(x, -0.09, 0.7), (x, -0.09, 7.4)], 0.022, 6, 1)
rbox('gold', (0.7, 0.26, 0.16), (0, 0, 7.66), 0.04, 2)
rbox('stone', (0.85, 0.32, 0.26), (0, 0, 7.87), 0.05, 2)
finish('pilaster')


mat('dark_glass', (26, 30, 62), 0.08, 0.75)
mat('chrome', (205, 212, 224), 0.14, 0.95)
mat('neon_pink', (255, 52, 190), 0.4, 0, 2.2)
mat('neon_blue', (40, 214, 255), 0.4, 0, 2.2)
mat('ice', (176, 224, 255), 0.06, 0.2, 0.12, 0.72)
random.seed(11)

# стеклянная панель фасада клуба 2.4 x 10 м
rbox('dark_glass', (2.3, 0.08, 9.9), (0, 0, 5.0), 0.02)
for x in (-1.18, 1.18):
    rbox('chrome', (0.08, 0.16, 10), (x, -0.02, 5.0), 0.02)
for z in (0.2, 2.55, 4.9, 7.25, 9.85):
    rbox('chrome', (2.4, 0.14, 0.07), (0, -0.02, z), 0.02)
for i in range(5):
    x, z = random.uniform(-0.8, 0.8), random.choice((1.4, 3.7, 6.1, 8.5))
    quad(random.choice(('neon_blue', 'neon_pink', 'glow')), [(x - 0.22, -0.05, z - 0.06), (x + 0.22, -0.05, z - 0.06), (x + 0.22, -0.05, z + 0.06), (x - 0.22, -0.05, z + 0.06)])
finish('club_panel')

rbox('black', (0.34, 0.5, 10.4), (0, 0, 5.2), 0.1, 2)
for x, m in ((-0.19, 'neon_pink'), (0.19, 'neon_blue')):
    tube(m, [(x, -0.24, 0.2), (x, -0.24, 10.2)], 0.045, 8, 1)
finish('neon_fin')

# VIP-кабинка 4.8 x 2.4, открыта в -Y
rbox('velvet', (4.8, 0.2, 1.5), (0, 1.1, 0.75), 0.08, 2)
for i in range(12):
    rbox('velvet', (0.34, 0.14, 0.95), (-2.02 + i * 0.367, 0.97, 0.95), 0.07, 3)
rbox('leather_cream', (4.3, 0.72, 0.28), (0, 0.55, 0.36), 0.1, 3)
rbox('black', (4.3, 0.6, 0.22), (0, 0.55, 0.11), 0.03)
for s in (-1, 1):
    rbox('velvet', (0.18, 2.2, 1.4), (s * 2.31, 0.1, 0.7), 0.08, 3)
    rbox('chrome', (0.22, 2.24, 0.06), (s * 2.31, 0.1, 1.43), 0.02)
    rbox('leather_cream', (0.6, 0.9, 0.28), (s * 1.85, -0.15, 0.36), 0.1, 3)
    tube('chrome', [(s * 2.31, -1.0, 1.4), (s * 2.31, -1.0, 2.55)], 0.045, 8, 1)
tube('neon_pink', [(-2.31, -1.0, 2.55), (-1.2, -1.0, 2.78), (0, -1.0, 2.86), (1.2, -1.0, 2.78), (2.31, -1.0, 2.55)], 0.04, 8, 5)
tube('neon_blue', [(-2.3, 0.98, 1.56), (2.3, 0.98, 1.56)], 0.03, 8, 1)
lathe('chrome', [(0.3, 0.0), (0.06, 0.05), (0.06, 0.68), (0.14, 0.72)], (0, -0.45, 0), 24)
lathe('black', [(0.72, 0.72), (0.74, 0.76), (0.72, 0.78)], (0, -0.45, 0), 32)
tube('neon_blue', [(math.cos(a) * 0.74, -0.45 + math.sin(a) * 0.74, 0.755) for a in (i / 24 * 2 * math.pi for i in range(25))], 0.018, 6, 2)
finish('booth')

rbox('black', (0.3, 0.3, 0.16), (0, 0, 0.14), 0.05, 2)
for s in (-1, 1):
    rbox('chrome', (0.07, 0.12, 0.46), (s * 0.24, 0, -0.12), 0.02)
lathe('black', [(0.14, -0.48), (0.22, -0.4), (0.2, -0.06), (0.1, 0.02)], seg=24)
lathe('bulb', [(0.12, -0.5), (0.1, -0.485)], seg=24)
finish('moving_head')

for y, z in ((-0.18, 0), (0.18, 0), (0, 0.3)):
    tube('chrome', [(-2, y, z), (2, y, z)], 0.035, 8, 1)
for i in range(8):
    x = -2 + i * 0.5
    for a, b in (((x, -0.18, 0), (x + 0.25, 0, 0.3)), ((x + 0.25, 0, 0.3), (x + 0.5, -0.18, 0)), ((x, 0.18, 0), (x + 0.25, 0, 0.3)), ((x + 0.25, 0, 0.3), (x + 0.5, 0.18, 0)), ((x, -0.18, 0), (x, 0.18, 0))):
        tube('chrome', [a, b], 0.018, 6, 1)
finish('truss')

rbox('black', (2.0, 0.8, 1.08), (0, 0, 0.54), 0.04)
rbox('dark_glass', (2.04, 0.95, 0.09), (0, 0, 1.15), 0.03, 2)
for x in (-0.66, 0, 0.66):
    rbox('cloth_violet', (0.56, 0.05, 0.72), (x, -0.41, 0.58), 0.08, 2)
tube('neon_pink', [(-1.0, -0.45, 1.06), (1.0, -0.45, 1.06)], 0.025, 8, 1)
tube('neon_blue', [(-1.0, -0.43, 0.1), (1.0, -0.43, 0.1)], 0.025, 8, 1)
tube('chrome', [(-1.0, -0.6, 0.22), (1.0, -0.6, 0.22)], 0.03, 8, 1)
finish('bar_counter')

lathe('chrome', [(0.34, 0.0), (0.05, 0.05), (0.05, 1.0), (0.12, 1.04)], seg=24)
lathe('dark_glass', [(0.46, 1.04), (0.48, 1.08), (0.46, 1.1)], seg=28)
tube('neon_blue', [(math.cos(a) * 0.48, math.sin(a) * 0.48, 1.07) for a in (i / 20 * 2 * math.pi for i in range(21))], 0.015, 6, 2)
lathe('flame', [(0.03, 1.1), (0.045, 1.16), (0.0, 1.22)], seg=10)
finish('cafe_table')

# робот-официант с подносом, лицом в -Y
lathe('black', [(0.3, 0.02), (0.33, 0.08), (0.28, 0.16)], seg=28)
lathe('porcelain', [(0.26, 0.16), (0.3, 0.35), (0.2, 0.75), (0.24, 1.02), (0.12, 1.12)], seg=28)
lathe('chrome', [(0.13, 1.1), (0.09, 1.2)], seg=20)
ball('porcelain', 0.23, (0, 0, 1.38), (1, 0.9, 0.86), 3)
ball('black', 0.19, (0, -0.075, 1.39), (0.95, 0.8, 0.62), 3)
for s in (-1, 1):
    ball('neon_blue', 0.034, (s * 0.075, -0.235, 1.4), (1, 0.6, 1.3), 2)
    tube('chrome', [(s * 0.22, 0, 0.98), (s * 0.34, -0.14, 0.82), (s * 0.2, -0.4, 0.9)], 0.035, 8, 5)
    ball('porcelain', 0.055, (s * 0.2, -0.4, 0.9), (1, 1, 1), 2)
lathe('chrome', [(0.33, 0.93), (0.35, 0.95), (0.33, 0.96)], (0, -0.42, 0), 28)
for x, m in ((-0.14, 'soda_red'), (0.02, 'glass_green'), (0.17, 'popcorn')):
    lathe('crystal', [(0.045, 0.96), (0.06, 1.14)], (x, -0.43, 0), 14)
    lathe(m, [(0.04, 0.97), (0.05, 1.09)], (x, -0.43, 0), 12)
    tube('red', [(x, -0.43, 1.0), (x + 0.04, -0.44, 1.22)], 0.007, 6, 1)
tube('neon_pink', [(math.cos(a) * 0.255, math.sin(a) * 0.255, 0.5) for a in (i / 20 * 2 * math.pi for i in range(21))], 0.014, 6, 2)
tube('chrome', [(0, 0, 1.56), (0, 0, 1.7)], 0.012, 6, 1)
ball('neon_pink', 0.035, (0, 0, 1.72), (1, 1, 1), 2)
finish('waiter')

# портал кинотеатра: колонны, большой козырёк с лампами и стеклянный верх (лицом в -Y)
for s in (-1, 1):
    x = s * 3.9
    rbox('stone', (1.3, 1.1, 0.5), (x, -0.55, 0.25), 0.08, 2)
    lathe('stone', [(0.46, 0.5), (0.4, 0.8), (0.34, 4.9), (0.46, 5.1)], (x, -0.62, 0), 28)
    for k in range(8):
        a = k / 8 * 2 * math.pi
        tube('gold', [(x + math.cos(a) * 0.39, -0.62 + math.sin(a) * 0.39, 0.85), (x + math.cos(a) * 0.335, -0.62 + math.sin(a) * 0.335, 4.85)], 0.022, 6, 1)
    rbox('gold', (1.2, 1.1, 0.3), (x, -0.6, 5.2), 0.07, 2)
    rbox('velvet', (0.7, 0.35, 5.6), (x, -0.25, 9.0), 0.08, 2)
    for i in range(16):
        ball('bulb', 0.075, (x, -0.47, 6.5 + i * 0.34), (1, 1, 1), 1)
curved('velvet', 5.35, 6.0, 1.9, 9.4)
curved('gold', 6.0, 6.16, 2.05, 9.7)
curved('gold', 5.22, 5.35, 2.05, 9.7)
for i in range(41):
    t = i / 40
    x, y = -4.7 + 9.4 * t, -0.56 - math.sin(math.pi * t) * 1.95
    ball('bulb', 0.085, (x, y, 5.22), (1, 1, 1.2), 1)
    ball('bulb', 0.065, (x, y - 0.02, 6.19), (1, 1, 1), 1)
for i in range(6):
    for k in range(3):
        ball('bulb', 0.06, (-2.6 + i * 1.04, -0.5 - k * 0.45, 5.2), (1, 1, 0.6), 1)
rbox('dark_glass', (7.0, 0.14, 2.6), (0, -0.1, 8.9), 0.02)
for i in range(8):
    rbox('gold', (0.08, 0.22, 2.7), (-3.5 + i, -0.14, 8.9), 0.02)
for z in (7.55, 8.9, 10.3):
    rbox('gold', (7.2, 0.24, 0.1), (0, -0.14, z), 0.02)
rbox('velvet', (8.6, 0.5, 0.9), (0, -0.25, 10.9), 0.15, 3)
tube('gold', [(-4.3, -0.5, 11.4), (-2.2, -0.5, 12.1), (0, -0.5, 12.35), (2.2, -0.5, 12.1), (4.3, -0.5, 11.4)], 0.13, 10, 6)
for i in range(15):
    t = i / 14
    ball('bulb', 0.1, (-4 + 8 * t, -0.62, 11.55 + math.sin(math.pi * t) * 0.8), (1, 1, 1), 2)
finish('portal')

rbox('velvet', (1.7, 1.7, 1.1), (0, 0, 0.55), 0.12, 3)
rbox('dark_glass', (1.5, 1.5, 1.1), (0, 0, 1.65), 0.04)
for x in (-0.76, 0.76):
    for y in (-0.76, 0.76):
        tube('gold', [(x, y, 1.1), (x, y, 2.25)], 0.05, 8, 1)
lathe('gold', [(1.25, 2.2), (1.2, 2.35), (0.7, 2.95), (0.12, 3.15), (0.1, 3.4)], seg=8, rot=(0, 0, math.radians(22.5)))
ball('bulb', 0.13, (0, 0, 3.48), (1, 1, 1), 2)
rbox('gold', (1.3, 0.3, 0.07), (0, -0.92, 1.12), 0.02)
finish('kiosk')

for x in (-0.7, 0.7):
    lathe('gold', [(0.17, 0.0), (0.05, 0.06), (0.035, 0.95), (0.07, 1.0), (0.0, 1.08)], (x, 0, 0), 20)
tube('velvet', [(-0.7, 0, 0.94), (-0.35, 0, 0.72), (0, 0, 0.66), (0.35, 0, 0.72), (0.7, 0, 0.94)], 0.045, 10, 6)
finish('rope_post')

lathe('iron', [(0.45, 0.0), (0.38, 0.18), (0.14, 0.25), (0.12, 0.45)], seg=24)
lathe('black', [(0.28, 0.4), (0.46, 0.62), (0.5, 1.0), (0.46, 1.02)], seg=28)
lathe('bulb', [(0.42, 0.96), (0.4, 0.98)], seg=28)
finish('searchlight')

# колесо обозрения: обод в плоскости X-Z, радиус 10
R = 10
for y in (-0.55, 0.55):
    for radius in (R, R - 1.3):
        tube('porcelain', [(math.cos(a) * radius, y, math.sin(a) * radius) for a in (i / 36 * 2 * math.pi for i in range(37))], 0.09, 6, 3)
    for i in range(24):
        a = i / 24 * 2 * math.pi
        tube('chrome', [(0, y, 0), (math.cos(a) * R, y, math.sin(a) * R)], 0.045, 6, 1)
        b = a + math.pi / 24
        tube('chrome', [(math.cos(a) * R, y, math.sin(a) * R), (math.cos(b) * (R - 1.3), y, math.sin(b) * (R - 1.3))], 0.035, 6, 1)
for i in range(72):
    a = i / 72 * 2 * math.pi
    ball(('neon_pink', 'bulb', 'neon_blue')[i % 3], 0.14, (math.cos(a) * R, -0.68, math.sin(a) * R), (1, 1, 1), 1)
for i in range(12):
    a = i / 12 * 2 * math.pi
    tube('chrome', [(math.cos(a) * R, -0.8, math.sin(a) * R), (math.cos(a) * R, 0.8, math.sin(a) * R)], 0.08, 8, 1)
lathe('gold', [(1.1, -0.8), (1.1, 0.8)], seg=24, rot=(math.radians(90), 0, 0))
ball('bulb', 0.45, (0, -0.95, 0), (1, 0.5, 1), 2)
finish('ferris_ring')

for y in (-1.3, 1.3):
    for x in (-4.6, 4.6):
        tube('red', [(x, y * 1.6, 0), (0, y, 12.4)], (0.34, 0.2), 12, 1)
        rbox('stone', (1.6, 1.4, 0.4), (x, y * 1.6, 0.2), 0.1, 2)
    tube('red', [(-2.3, y * 1.3, 6.2), (2.3, y * 1.3, 6.2)], 0.14, 8, 1)
tube('chrome', [(0, -1.5, 12.4), (0, 1.5, 12.4)], 0.35, 14, 1)
finish('ferris_legs')

# кабинка: подвешена за начало координат
tube('chrome', [(0, -0.75, 0), (0, 0.75, 0)], 0.07, 8, 1)
tube('chrome', [(0, 0, 0), (0, 0, -0.45)], 0.06, 8, 1)
lathe('red', [(0.3, -0.42), (0.85, -0.6), (0.9, -0.7)], seg=12)
lathe('dark_glass', [(0.8, -1.5), (0.82, -0.7)], seg=12)
for i in range(6):
    a = i / 6 * 2 * math.pi
    tube('porcelain', [(math.cos(a) * 0.82, math.sin(a) * 0.82, -1.55), (math.cos(a) * 0.84, math.sin(a) * 0.84, -0.68)], 0.035, 6, 1)
lathe('red', [(0.55, -2.15), (0.86, -1.95), (0.86, -1.5), (0.78, -1.46)], seg=12)
tube('bulb', [(math.cos(a) * 0.87, math.sin(a) * 0.87, -1.52) for a in (i / 12 * 2 * math.pi for i in range(13))], 0.03, 6, 1)
finish('gondola')

# ледяной фонтан
lathe('stone', [(2.6, 0.0), (2.7, 0.45), (2.45, 0.55), (2.35, 0.25)], seg=36)
lathe('ice', [(2.35, 0.25), (2.3, 0.3)], seg=36)
lathe('ice', [(0.5, 0.3), (0.3, 0.9), (1.35, 1.25), (1.45, 1.4), (0.25, 1.35), (0.22, 2.1), (0.85, 2.35), (0.9, 2.46), (0.16, 2.45), (0.12, 3.1)], seg=24)
for n, r, z in ((14, 1.45, 1.38), (10, 0.9, 2.44)):
    for i in range(n):
        a = i / n * 2 * math.pi
        x, y = math.cos(a) * r, math.sin(a) * r
        tube('ice', [(x * 0.35, y * 0.35, z + 0.45), (x * 0.8, y * 0.8, z + 0.55), (x * 1.08, y * 1.08, z), (x * 1.15, y * 1.15, z - 0.7)], (0.06, 0.015), 8, 5)
for i in range(7):
    a = i / 7 * 2 * math.pi
    lathe('ice', [(0.12, 3.0), (0.0, 3.9)], (math.cos(a) * 0.18, math.sin(a) * 0.18, 0), 6)
ball('neon_blue', 0.2, (0, 0, 3.35), (1, 1, 1.3), 2)
finish('fountain')

# ледяная горка: лестница сзади (+Y), спуск в -Y
for i in range(10):
    rbox('ice', (2.4, 0.42, 0.28 * (i + 1)), (0, 5.8 - i * 0.4, 0.14 * (i + 1)), 0.04)
rbox('ice', (2.8, 1.8, 0.3), (0, 1.2, 2.7), 0.08, 2)
for x in (-1.15, 1.15):
    for y in (0.5, 1.9):
        tube('ice', [(x, y, 0), (x, y, 3.9)], 0.11, 10, 1)
        ball('neon_blue', 0.16, (x, y, 4.0), (1, 1, 1), 2)
    tube('neon_pink', [(x, 0.4, 3.2), (x, -1.6, 1.9), (x, -3.6, 0.75), (x, -5.6, 0.42)], 0.07, 10, 8)
slide = [(0.4, 2.8), (-1.6, 1.5), (-3.6, 0.35), (-5.8, 0.14)]
for (y0, z0), (y1, z1) in zip(slide, slide[1:]):
    length = math.hypot(y1 - y0, z1 - z0)
    rbox('ice', (2.3, length + 0.12, 0.14), (0, (y0 + y1) / 2, (z0 + z1) / 2), 0.04, rot=(math.atan2(z1 - z0, y1 - y0), 0, 0))
finish('ice_slide')

# ледяной дворец (лицом в -Y)
for x, h, r in ((0, 8.5, 1.5), (-3.2, 6, 1.1), (3.2, 6, 1.1), (-5.8, 4.2, 0.9), (5.8, 4.2, 0.9)):
    lathe('ice', [(r, 0), (r * 0.9, h * 0.72), (r * 1.15, h * 0.75), (r * 0.95, h * 0.8)], (x, 0, 0), 10)
    lathe('ice', [(r, h * 0.8), (r * 0.62, h * 0.93), (r * 0.66, h), (0.0, h + r * 1.5)], (x, 0, 0), 10)
    ball('neon_blue' if x else 'neon_pink', 0.2, (x, 0, h + r * 1.6), (1, 1, 1), 2)
    for k in range(3):
        quad('glow', [(x - 0.18, -r * 0.99, 1.2 + k * h * 0.2), (x + 0.18, -r * 0.99, 1.2 + k * h * 0.2), (x + 0.18, -r * 0.96, 1.8 + k * h * 0.2), (x - 0.18, -r * 0.96, 1.8 + k * h * 0.2)])
for x, w in ((-4.5, 1.6), (-1.7, 1.8), (1.7, 1.8), (4.5, 1.6)):
    rbox('ice', (w, 0.7, 2.6), (x, 0, 1.3), 0.06)
    for k in range(4):
        rbox('ice', (0.24, 0.72, 0.36), (x - w / 2 + 0.25 + k * (w - 0.5) / 3, 0, 2.78), 0.04)
tube('neon_blue', [(-1.1, -1.5, 0), (-1.0, -1.55, 2.2), (0, -1.6, 3.2), (1.0, -1.55, 2.2), (1.1, -1.5, 0)], 0.09, 10, 8)
finish('ice_palace')

# световая арка над аллеей шириной 5.6 м
for y in (-0.15, 0.15):
    tube('gold', [(-2.8, y, 0), (-2.75, y, 3.0), (-1.6, y, 4.4), (0, y, 4.8), (1.6, y, 4.4), (2.75, y, 3.0), (2.8, y, 0)], 0.06, 8, 8)
for i, p in enumerate(spline([(-2.8, 0, 0.3), (-2.75, 0, 3.0), (-1.6, 0, 4.4), (0, 0, 4.8), (1.6, 0, 4.4), (2.75, 0, 3.0), (2.8, 0, 0.3)], 7)):
    ball(('bulb', 'neon_blue')[i % 2], 0.085, (p.x, p.y, p.z), (1, 1, 1), 1)
finish('light_arch')

# секция ограды 3 м
for z in (0.35, 1.25):
    tube('iron', [(-1.5, 0, z), (1.5, 0, z)], 0.035, 6, 1)
for i in range(9):
    x = -1.5 + i * 0.375
    tube('iron', [(x, 0, 0), (x, 0, 1.5)], 0.022, 6, 1)
    ball('gold', 0.045, (x, 0, 1.54), (1, 1, 1.5), 1)
finish('park_fence')


mat('piece_white', (244, 236, 214), 0.28)
mat('piece_black', (46, 34, 32), 0.3)
mat('board_light', (232, 206, 160), 0.4)
mat('board_dark', (132, 84, 50), 0.4)
mat('bone', (222, 196, 154), 0.45)
mat('bone_red', (178, 52, 40), 0.4)


def base(m, r):
    lathe(m, [(r, 0.0), (r * 1.04, 0.05), (r * 0.82, 0.09), (r * 0.86, 0.13), (r * 0.6, 0.17)], seg=24)


# шахматы (высота короля ≈ 1.2 «клетки») и шашки, по одному набору на цвет
for tone, m in (('w', 'piece_white'), ('b', 'piece_black')):
    base(m, 0.3)
    lathe(m, [(0.18, 0.17), (0.1, 0.42), (0.19, 0.45), (0.09, 0.49)], seg=24)
    ball(m, 0.14, (0, 0, 0.6), (1, 1, 1), 3)
    finish(f'cm_{tone}p')
    base(m, 0.33)
    lathe(m, [(0.22, 0.17), (0.18, 0.55), (0.25, 0.6), (0.25, 0.76), (0.17, 0.76), (0.15, 0.68)], seg=24)
    for i in range(6):
        a = i * math.pi / 3
        rbox(m, (0.09, 0.09, 0.1), (math.cos(a) * 0.2, math.sin(a) * 0.2, 0.8), 0.015, rot=(0, 0, a))
    finish(f'cm_{tone}r')
    base(m, 0.33)
    # конь: вытянутый силуэт головы
    outline = [(-0.17, 0.16), (0.2, 0.16), (0.17, 0.38), (0.08, 0.5), (0.27, 0.56), (0.3, 0.66), (0.2, 0.76), (0.06, 0.82), (0.04, 0.94), (-0.04, 0.84), (-0.17, 0.74), (-0.24, 0.55), (-0.21, 0.34)]
    bm = bmesh.new()
    front = [bm.verts.new((x, -0.09, z)) for x, z in outline]
    back = [bm.verts.new((x, 0.09, z)) for x, z in outline]
    bm.faces.new(front)
    bm.faces.new(back[::-1])
    for i in range(len(outline)):
        j = (i + 1) % len(outline)
        bm.faces.new((front[i], back[i], back[j], front[j]))
    bmesh.ops.bevel(bm, geom=bm.edges, offset=0.025, segments=2, affect='EDGES', profile=0.5)
    obj_from(bm, m)
    for y in (-0.095, 0.095):
        ball('gold', 0.025, (0.09, y, 0.71), (1, 0.6, 1), 1)
    finish(f'cm_{tone}n')
    base(m, 0.32)
    lathe(m, [(0.2, 0.17), (0.09, 0.56), (0.19, 0.6), (0.1, 0.64), (0.16, 0.76), (0.13, 0.9), (0.03, 0.98)], seg=24)
    ball(m, 0.05, (0, 0, 1.02), (1, 1, 1), 2)
    tube('gold', [(-0.12, -0.11, 0.78), (0.0, -0.16, 0.86), (0.1, -0.11, 0.93)], 0.018, 6, 4)
    finish(f'cm_{tone}b')
    base(m, 0.36)
    lathe(m, [(0.22, 0.17), (0.11, 0.7), (0.22, 0.74), (0.12, 0.79), (0.22, 1.0), (0.1, 0.98)], seg=24)
    for i in range(8):
        a = i * math.pi / 4
        ball('gold', 0.045, (math.cos(a) * 0.2, math.sin(a) * 0.2, 1.04), (1, 1, 1), 2)
    ball(m, 0.1, (0, 0, 1.04), (1, 1, 1), 2)
    finish(f'cm_{tone}q')
    base(m, 0.37)
    lathe(m, [(0.23, 0.17), (0.12, 0.74), (0.23, 0.78), (0.13, 0.83), (0.19, 1.04), (0.06, 1.1)], seg=24)
    rbox('gold', (0.07, 0.07, 0.24), (0, 0, 1.21), 0.015)
    rbox('gold', (0.2, 0.07, 0.07), (0, 0, 1.23), 0.015)
    finish(f'cm_{tone}k')
    for name, levels in (('man', 1), ('king', 2)):
        for n in range(levels):
            z = n * 0.17
            lathe(m, [(0.38, z), (0.42, z + 0.04), (0.42, z + 0.12), (0.37, z + 0.16), (0.3, z + 0.13), (0.24, z + 0.16), (0.16, z + 0.13), (0.0, z + 0.15)], seg=32)
        if name == 'king':
            for i in range(5):
                a = i * 2 * math.pi / 5 + math.pi / 2
                lathe('gold', [(0.055, 0.32), (0.0, 0.48)], (math.cos(a) * 0.16, math.sin(a) * 0.16, 0), 10)
            tube('gold', [(math.cos(a) * 0.19, math.sin(a) * 0.19, 0.33) for a in (i / 20 * 2 * math.pi for i in range(21))], 0.025, 8, 2)
        finish(f'dr_{tone}{name}')

# асык (бараний альчик) и тяжёлая крашеная сақа
for name, m in (('asyk', 'bone'), ('saka', 'bone_red')):
    for loc, r, sc in (((-0.55, 0, 0.42), 0.4, (1, 1.05, 0.95)), ((0.55, 0, 0.45), 0.44, (1, 1, 1.05)), ((0, 0, 0.36), 0.36, (1.6, 0.85, 0.8)),
                       ((-0.66, 0.22, 0.6), 0.2, (1, 1, 1)), ((0.72, -0.2, 0.68), 0.21, (1, 1, 1)), ((0.3, 0.27, 0.55), 0.17, (1.2, 1, 1))):
        ball(m, r, loc, sc, 3)
    fuse(0.05, 0.12)
    finish(name)

# стол с клетчатой доской (шахматы и шашки): клетка 0.16 м
rbox('walnut', (1.7, 1.7, 0.09), (0, 0, 0.78), 0.03, 2)
for r in range(8):
    for c in range(8):
        rbox('board_dark' if (r + c) % 2 == 0 else 'board_light', (0.16, 0.16, 0.012), (-0.56 + c * 0.16, -0.56 + r * 0.16, 0.829), 0.001)
for s in (-1, 1):
    rbox('gold', (1.32, 0.02, 0.014), (0, s * 0.65, 0.83), 0.003)
    rbox('gold', (0.02, 1.32, 0.014), (s * 0.65, 0, 0.83), 0.003)
lathe('walnut_dark', [(0.42, 0.0), (0.34, 0.07), (0.1, 0.14), (0.09, 0.6), (0.24, 0.74)], seg=28)
finish('chess_table')

# стол для домино с костями «змейкой»
rbox('walnut', (1.8, 1.8, 0.09), (0, 0, 0.78), 0.05, 2)
rbox('leather_green', (1.62, 1.62, 0.012), (0, 0, 0.828), 0.004)
for s in (-1, 1):
    for t in (-1, 1):
        lathe('walnut_dark', [(0.07, 0.0), (0.05, 0.74)], (s * 0.75, t * 0.75, 0), 16)


def tile(x, y, along, a, b):
    w, h = (0.2, 0.1) if along else (0.1, 0.2)
    rbox('ivory', (w, h, 0.035), (x, y, 0.852), 0.012, 2)
    rbox('black', (0.006, h * 0.8, 0.002) if along else (w * 0.8, 0.006, 0.002), (x, y, 0.871), 0.001)
    spots = {0: [], 1: [(0, 0)], 2: [(-1, -1), (1, 1)], 3: [(-1, -1), (0, 0), (1, 1)], 4: [(-1, -1), (1, -1), (-1, 1), (1, 1)],
             5: [(-1, -1), (1, -1), (0, 0), (-1, 1), (1, 1)], 6: [(-1, -1), (0, -1), (1, -1), (-1, 1), (0, 1), (1, 1)]}
    for k, n in enumerate((a, b)):
        cx, cy = (x + (k - 0.5) * 0.1, y) if along else (x, y + (k - 0.5) * 0.1)
        for u, v in spots[n]:
            ball('black', 0.0085, (cx + u * 0.025, cy + v * 0.025, 0.868), (1, 1, 0.5), 1)


for i, (a, b) in enumerate(((2, 5), (5, 5), (5, 1), (1, 3), (3, 6))):
    tile(-0.42 + i * 0.21, 0.0, True, a, b)
tile(0.53, 0.105, False, 6, 4)
for i in range(6):
    tile(-0.35 + i * 0.13, -0.66, False, 0, 0)
    tile(-0.35 + i * 0.13, 0.66, False, 0, 0)
finish('domino_table')

# ---------- машины NightCit: собственные кузова без чужих марок ----------
mat('paint', (40, 90, 180), 0.2, 0.55)
mat('tyre', (20, 20, 24), 0.9)
mat('car_glass', (26, 34, 44), 0.04, 0.3, 0.0, 0.62)
mat('lens', (214, 226, 236), 0.04, 0.2, 0.0, 0.4)
mat('headlight', (240, 246, 255), 0.1, 0.1, 0.25)
mat('taillight', (190, 14, 20), 0.18, 0.1, 0.2)
mat('indicator_l', (255, 138, 20), 0.2, 0.1, 0.15)
mat('indicator_r', (255, 138, 21), 0.2, 0.1, 0.15)
mat('reverse_light', (232, 236, 240), 0.2, 0.1, 0.1)
mat('interior', (34, 34, 40), 0.75)
mat('seat', (74, 62, 54), 0.8)
mat('mountain', (84, 98, 118), 0.95)
mat('mountain_snow', (236, 243, 255), 0.8, 0, 0.1)
random.seed(21)


def curve(points, t):
    """Плавная кривая через точки [(аргумент, значение)]."""
    if t <= points[0][0]:
        return points[0][1]
    for i in range(len(points) - 1):
        (x0, y0), (x1, y1) = points[i], points[i + 1]
        if t <= x1:
            k = (t - x0) / (x1 - x0)
            prev = points[i - 1] if i else points[i]
            nxt = points[i + 2] if i + 2 < len(points) else points[i + 1]
            m0 = (y1 - prev[1]) / ((x1 - prev[0]) or 1) * (x1 - x0)
            m1 = (nxt[1] - y0) / ((nxt[0] - x0) or 1) * (x1 - x0)
            return (2 * k ** 3 - 3 * k * k + 1) * y0 + (k ** 3 - 2 * k * k + k) * m0 + (3 * k * k - 2 * k ** 3) * y1 + (k ** 3 - k * k) * m1
    return points[-1][1]


class Car:
    """top — высота капота и багажника вдоль машины, width — полуширина; колёса на front и rear."""

    def __init__(self, front, rear, wheels, r, top, width, floor=0.24, crown=0.07, waist=0.62):
        self.front, self.rear, self.wheels, self.r = front, rear, wheels, r
        self.top, self.width, self.floor, self.crown, self.waist = top, width, floor, crown, waist

    def shoulder(self, y):
        return curve(self.top, y) - self.crown

    def side(self, y, z):
        """Полуширина кузова в точке: книзу подворот, по поясу самое широкое место."""
        w, zs = curve(self.width, y), self.shoulder(y)
        if z < self.waist:
            return w - 0.075 * ((self.waist - z) / (self.waist - self.floor)) ** 2.2
        return w - 0.05 * ((z - self.waist) / max(0.05, zs - self.waist)) ** 1.6

    def low(self, y):
        z = self.floor
        for wy in self.wheels:
            d = abs(y - wy)
            if d < self.r:
                z = max(z, 0.35 + math.sqrt(self.r ** 2 - d * d))
        nose = min(y - self.front, self.rear - y)
        return z + 0.1 * max(0, 1 - nose / 0.3) ** 2

    def body(self):
        ys = [self.front + (self.rear - self.front) * i / 44 for i in range(45)]
        for wy in self.wheels:
            ys = [y for y in ys if abs(y - wy) > self.r + 0.03]
            ys += [wy + self.r * math.sin(a) for a in (math.radians(-90 + i * 10) for i in range(19))]
            ys += [wy - self.r - 0.012, wy + self.r + 0.012]
        ys = sorted(ys)
        bm, under = bmesh.new(), bmesh.new()
        rows, lows = [], []
        for y in ys:
            zb, zs, zt = self.low(y), self.shoulder(y), curve(self.top, y)
            half = []
            for k in (0, 0.12, 0.3, 0.5, 0.7, 0.88, 1):
                z = zb + (zs - zb) * k
                half.append((self.side(y, z), z))
            w = half[-1][0]
            half += [(w - 0.035, zs + self.crown * 0.5), (w - 0.13, zs + self.crown * 0.82), (w * 0.5, zt - 0.004), (0, zt)]
            ring = [(x, z) for x, z in half] + [(-x, z) for x, z in half[-2::-1]]
            rows.append([bm.verts.new((x, y, z)) for x, z in ring])
            lows.append([under.verts.new((x, y, half[0][1])) for x in (half[0][0], 0, -half[0][0])])
        for mesh, lines in ((bm, rows), (under, lows)):
            for a, b in zip(lines, lines[1:]):
                for i in range(len(a) - 1):
                    mesh.faces.new((a[i], a[i + 1], b[i + 1], b[i]))
        bm.faces.new(rows[0])
        bm.faces.new(rows[-1])
        obj_from(bm, 'paint')
        obj_from(under, 'black')
        for wy in self.wheels:  # тёмная ниша за колесом
            rbox('black', (curve(self.width, wy) * 2 - 0.62, self.r * 1.9, 0.5), (0, wy, 0.56), 0.02)

    def line(self, material, points, radius=0.005, push=0.001):
        """Линия по поверхности борта с обеих сторон: стыки дверей, молдинги."""
        for s in (-1, 1):
            tube(material, [(s * (self.side(y, z) + push), y, z) for y, z in points], radius, 5, 3)

    def skin(self, x, z, back=False):
        """Где поверхность носа (или кормы) на расстоянии x от оси и высоте z."""
        end, inside = (self.rear, 0.5) if back else (self.front, -0.5)
        for i in range(161):
            y = end + (inside - end) * i / 160
            if self.side(y, z) >= abs(x) and self.shoulder(y) + self.crown * 0.4 >= z:
                return y
        return end

    def lamp(self, kind, shape, back=False, out=0.012, both=True):
        """Фара по форме кузова; shape — углы (x, z): внутренний нижний, внутренний верхний, внешний верхний, внешний нижний."""
        s = 1 if back else -1
        for flip in ((1, -1) if both else (1,)):
            name = {'turn': 'indicator_l' if flip > 0 else 'indicator_r'}.get(kind, kind)
            bm, nx, nz = bmesh.new(), 14, 6
            grid = []
            for i in range(nx + 1):
                u, row = i / nx, []
                for k in range(nz + 1):
                    v = k / nz
                    x, z = ((shape[0][n] * (1 - v) + shape[1][n] * v) * (1 - u) + (shape[3][n] * (1 - v) + shape[2][n] * v) * u for n in (0, 1))
                    edge = min(u * nx, (1 - u) * nx, v * nz, (1 - v) * nz)
                    row.append(bm.verts.new((flip * x, self.skin(x, z, back) + s * (out if edge > 0.5 else -0.03), z)))
                grid.append(row)
            for a, b in zip(grid, grid[1:]):
                for k in range(nz):
                    bm.faces.new((a[k], a[k + 1], b[k + 1], b[k]))
            obj_from(bm, name)

    def bulbs(self, spots, r=0.045):
        for x, z in spots:
            for f in (-1, 1):
                ball('headlight', r, (f * x, self.skin(x, z) + 0.004, z), (1, 0.55, 1), 2)

    def arches(self, material, radius):
        for wy in self.wheels:
            pts = []
            for i in range(13):
                a = math.radians(180 - i * 15)
                y, z = wy + math.cos(a) * self.r, max(self.floor + 0.02, 0.35 + math.sin(a) * self.r)
                pts.append((y, z))
            self.line(material, pts, radius, 0)


def cabin(base, roof, pillars, crown=0.05, posts=0.045, corner=0.1):
    """Кабина: base и roof — (перед, зад, полуширина, высота); pillars — средние стойки (доля вдоль борта, полуширина)."""
    paint, pane, rubber = bmesh.new(), bmesh.new(), bmesh.new()

    def ring(k):
        f, r, w, z = (base[i] + (roof[i] - base[i]) * (k if i != 2 else k ** 1.25) for i in range(4))
        pts = []
        n = 10
        for i in range(n + 1):  # лобовое, справа налево, чуть выгнуто
            u = 1 - 2 * i / n
            pts.append((u * (w - corner * 0.4), f - 0.1 * (1 - u * u) + corner * 0.5 * abs(u) ** 6, z, 'f', u))
        side = sorted({i / 22 for i in range(23)} | {min(1, max(0, c + d)) for c, h in pillars for d in (-h, h)} | {0.0, posts, 1 - posts, 1.0})
        for t in side:
            pts.append((-w + 0.02 * (2 * t - 1) ** 4, f + corner * 0.6 + (r - f - corner * 1.2) * t, z, 's', t))
        for i in range(n + 1):
            u = -1 + 2 * i / n
            pts.append((u * (w - corner * 0.4), r + 0.07 * (1 - u * u) - corner * 0.5 * abs(u) ** 6, z, 'r', u))
        for t in reversed(side):
            pts.append((w - 0.02 * (2 * t - 1) ** 4, f + corner * 0.6 + (r - f - corner * 1.2) * t, z, 's', t))
        return pts

    levels = [0, 0.05, 0.25, 0.5, 0.75, 0.9, 1]
    rings = [ring(k) for k in levels]
    for (ka, a), (kb, b) in zip(zip(levels, rings), list(zip(levels, rings))[1:]):
        k = (ka + kb) / 2
        for i in range(len(a)):
            j = (i + 1) % len(a)
            part, t = a[i][3], (a[i][4] + a[j][4]) / 2 if a[i][3] == a[j][3] else 9
            if k < 0.05:
                mesh = rubber
            elif k > 0.9 or t == 9:
                mesh = paint
            elif part == 's':
                post = t < posts or t > 1 - posts or any(abs(t - c) < h for c, h in pillars)
                mesh = paint if post else pane
            else:
                mesh = paint if abs(t) > 0.93 else pane
            try:
                mesh.faces.new([mesh.verts.new(p[:3]) for p in (a[i], a[j], b[j], b[i])])
            except ValueError:
                pass
    # крыша: кольца к середине с лёгкой выпуклостью
    top = rings[-1]
    cy, zt = (roof[0] + roof[1]) / 2, roof[3]
    inner = [[(x * s, cy + (y - cy) * s, zt + crown * (1 - s * s)) for x, y, *_ in top] for s in (1, 0.94, 0.8, 0.55, 0.25)]
    for a, b in zip(inner, inner[1:]):
        for i in range(len(a)):
            j = (i + 1) % len(a)
            paint.faces.new([paint.verts.new(p) for p in (a[i], a[j], b[j], b[i])])
    paint.faces.new([paint.verts.new(p) for p in inner[-1]])
    for mesh, name in ((paint, 'paint'), (pane, 'car_glass'), (rubber, 'black')):
        bmesh.ops.remove_doubles(mesh, verts=mesh.verts, dist=0.0015)
        obj_from(mesh, name)


def seats(rows, z, x=0.38, color='seat'):
    for i, y in enumerate(rows):
        drop = 0.1 if i and i == len(rows) - 1 else 0  # задний ряд ниже, чтобы подголовники не упирались в стекло
        for s in (-1, 1):
            rbox(color, (0.5, 0.5, 0.16), (s * x, y, z), 0.05, 2)
            rbox(color, (0.48, 0.14, 0.56), (s * x, y + 0.3, z + 0.32), 0.05, 2, rot=(-0.2, 0, 0))
            rbox(color, (0.26, 0.09, 0.16 - drop), (s * x, y + 0.4 - drop, z + 0.68 - drop), 0.04, 2, rot=(-0.2, 0, 0))


def dash(y, z, w, wheel=True):
    rbox('interior', (w * 2, 0.42, 0.2), (0, y, z), 0.07, 2)
    if wheel:
        tube('black', [(0.38 + math.cos(a) * 0.18, y + 0.34 + math.sin(a) * 0.05, z + 0.08 + math.sin(a) * 0.17) for a in (i / 16 * 2 * math.pi for i in range(17))], 0.016, 6, 1)


def mirrors(x, y, z, material='paint'):
    for s, side in ((-1, 'indicator_r'), (1, 'indicator_l')):
        rbox(material, (0.2, 0.13, 0.15), (s * x, y, z), 0.05, 2)
        rbox('chrome', (0.17, 0.012, 0.115), (s * x, y + 0.066, z), 0.004)
        rbox(side, (0.12, 0.012, 0.022), (s * (x + 0.02), y - 0.066, z), 0.004)
        tube(material, [(s * (x - 0.17), y + 0.02, z - 0.05), (s * (x - 0.06), y, z - 0.02)], 0.026, 6, 1)


def wipers(y, z):
    for x in (-0.42, 0.18):
        tube('black', [(x, y, z), (x + 0.42, y + 0.09, z + 0.045)], 0.009, 5, 1)


def lamp(kind, size, loc, r=0.03, turn=0.0):
    for s in (-1, 1):
        name = {'turn': 'indicator_l' if s > 0 else 'indicator_r'}.get(kind, kind)
        rbox(name, size, (s * loc[0], loc[1], loc[2]), min(r, min(size) * 0.45), 2, rot=(0, 0, s * turn))


def badge(y, z, front=True):
    """Знак NightCit: полумесяц в кольце."""
    turn = (math.radians(90), 0, 0)
    lathe('chrome', [(0.05, -0.006), (0.055, 0.0), (0.05, 0.006), (0.04, 0.004), (0.04, -0.004)], (0, y, z), 20, rot=turn)
    s = -1 if front else 1
    tube('gold', [(0.016, y + s * 0.006, z + 0.026), (-0.02, y + s * 0.006, z + 0.012), (-0.02, y + s * 0.006, z - 0.012), (0.016, y + s * 0.006, z - 0.026)], (0.004, 0.004), 5, 3)


# «Барыс» — низкий спортивный седан
c = Car(-2.42, 2.42, (-1.5, 1.45), 0.405,
        [(-2.42, 0.6), (-2.34, 0.7), (-2.1, 0.79), (-1.5, 0.89), (-0.8, 0.97), (0.4, 1.0), (1.5, 1.05), (2.2, 1.06), (2.36, 1.02), (2.42, 0.9)],
        [(-2.42, 0.62), (-2.34, 0.76), (-2.15, 0.87), (-1.5, 0.94), (0, 0.93), (1.4, 0.955), (2.05, 0.92), (2.34, 0.8), (2.42, 0.7)], 0.22, 0.07, 0.64)
c.body()
cabin((-0.95, 1.75, 0.83, 0.95), (0.02, 0.98, 0.6, 1.4), [(0.47, 0.022), (0.86, 0.012)])
seats((0.05, 0.66), 0.56)
dash(-0.42, 0.88, 0.7)
c.line('black', [(-0.78, 0.3), (-0.8, 0.6), (-0.72, 0.9)])
c.line('black', [(0.28, 0.28), (0.3, 0.6), (0.3, 0.93)])
c.line('black', [(1.1, 0.56), (1.14, 0.75), (1.2, 0.95)])
c.line('paint', [(-1.05, 0.72), (0, 0.76), (1.05, 0.8)], 0.012, -0.004)
c.line('interior', [(-1.05, 0.25), (0, 0.24), (1.0, 0.25)], 0.05, -0.02)
c.line('chrome', [(-0.05, 0.82), (0.12, 0.825)], 0.013, 0.012)
c.line('chrome', [(0.92, 0.85), (1.08, 0.855)], 0.013, 0.012)
c.arches('paint', 0.016)
mirrors(1.02, -0.62, 1.04)
wipers(-1.02, 0.965)
# нос: узкая сплошная щель с орнаментом, хищный прищур фар
rbox('black', (1.16, 0.08, 0.1), (0, -2.385, 0.6), 0.03, 2)
for i in range(15):
    x = -0.49 + i * 0.07
    tube('chrome', [(x - 0.025, -2.43, 0.565), (x, -2.435, 0.635), (x + 0.025, -2.43, 0.565)], 0.0045, 4, 1)
tube('chrome', [(-0.6, -2.405, 0.655), (0, -2.44, 0.668), (0.6, -2.405, 0.655)], 0.009, 6, 4)
rbox('black', (1.3, 0.1, 0.17), (0, -2.36, 0.38), 0.05, 2)
for k in range(4):
    rbox('interior', (1.24, 0.012, 0.012), (0, -2.415, 0.33 + k * 0.035), 0.003)
rbox('interior', (1.62, 0.2, 0.03), (0, -2.33, 0.255), 0.01)
c.lamp('black', [(0.4, 0.6), (0.42, 0.685), (0.84, 0.76), (0.86, 0.655)], out=0.006)
c.bulbs(((0.55, 0.655), (0.69, 0.685)), 0.04)
c.lamp('headlight', [(0.42, 0.6), (0.42, 0.613), (0.86, 0.668), (0.86, 0.652)], out=0.014)
c.lamp('turn', [(0.76, 0.675), (0.76, 0.735), (0.85, 0.752), (0.86, 0.68)], out=0.01)
c.lamp('lens', [(0.4, 0.6), (0.42, 0.685), (0.84, 0.76), (0.86, 0.655)], out=0.028)
badge(-2.44, 0.75)
# корма: сплошная полоса, как рассвет над степью
c.lamp('black', [(-0.07, 0.74), (-0.07, 0.88), (0.86, 0.93), (0.88, 0.76)], True, 0.008)
c.lamp('taillight', [(-0.07, 0.845), (-0.07, 0.862), (0.5, 0.885), (0.5, 0.862)], True, 0.016)
c.lamp('taillight', [(0.36, 0.8), (0.4, 0.875), (0.85, 0.918), (0.87, 0.835)], True, 0.018)
c.lamp('turn', [(0.5, 0.765), (0.5, 0.79), (0.87, 0.822), (0.875, 0.778)], True, 0.016)
c.lamp('reverse_light', [(0.36, 0.755), (0.36, 0.785), (0.48, 0.79), (0.48, 0.76)], True, 0.016)
c.lamp('black', [(-0.07, 0.3), (-0.07, 0.46), (0.66, 0.44), (0.72, 0.3)], True, 0.008)
for s in (-1, 1):
    for x in (0.46, 0.6):
        lathe('chrome', [(0.045, 0.0), (0.05, 0.1), (0.04, 0.1), (0.038, 0.02)], (s * x, 2.34, 0.36), 16, rot=(math.radians(-90), 0, 0))
rbox('paint', (1.36, 0.13, 0.025), (0, 2.32, 1.055), 0.012, 2, rot=(0.12, 0, 0))
badge(2.425, 0.96, False)
finish('car_barys')

# «Тұлпар» — большой рамный внедорожник
c = Car(-2.42, 2.4, (-1.46, 1.42), 0.45,
        [(-2.42, 0.95), (-2.34, 1.06), (-2.1, 1.13), (-1.2, 1.17), (0.5, 1.18), (2.2, 1.18), (2.34, 1.16), (2.4, 1.08)],
        [(-2.42, 0.8), (-2.34, 0.9), (-2.1, 0.96), (-1.0, 0.985), (1.5, 0.985), (2.2, 0.965), (2.34, 0.92), (2.4, 0.86)], 0.38, 0.06, 0.8)
c.body()
cabin((-1.05, 2.3, 0.89, 1.13), (-0.42, 2.12, 0.74, 1.8), [(0.335, 0.017), (0.66, 0.017)], 0.05, 0.03)
seats((-0.1, 0.8, 1.55), 0.86, 0.42, 'leather_brown')
dash(-0.6, 1.1, 0.78)
for y0, y1 in ((-0.92, -0.94), (0.1, 0.08), (1.12, 1.0)):
    c.line('black', [(y0, 0.45), (y1, 0.8), (y1 + 0.02, 1.13)])
for y in (-0.08, 0.92):
    c.line('chrome', [(y - 0.1, 1.0), (y + 0.08, 1.0)], 0.016, 0.016)
c.line('interior', [(-0.98, 0.55), (0, 0.55), (0.95, 0.55)], 0.03, -0.012)
c.arches('interior', 0.034)
for s in (-1, 1):
    rbox('interior', (0.2, 1.95, 0.06), (s * 1.0, -0.02, 0.36), 0.025, 2)
    tube('chrome', [(s * 0.66, -0.2, 1.87), (s * 0.68, 0.8, 1.91), (s * 0.66, 1.95, 1.87)], 0.022, 7, 4)
    for y in (-0.2, 0.85, 1.95):
        tube('interior', [(s * 0.665, y, 1.8), (s * 0.67, y, 1.89)], 0.02, 6, 1)
mirrors(1.1, -0.72, 1.24)
wipers(-1.12, 1.16)
# решётка в виде шанырака: рама и крестовина из дуг
rbox('black', (0.98, 0.1, 0.38), (0, -2.38, 0.84), 0.1, 3)
tube('chrome', [(-0.46, -2.43, 0.68), (-0.5, -2.43, 0.84), (-0.42, -2.43, 1.0), (0, -2.44, 1.03), (0.42, -2.43, 1.0), (0.5, -2.43, 0.84), (0.46, -2.43, 0.68)], 0.02, 7, 5)
for k in (-1, 0, 1):
    tube('chrome', [(k * 0.16 - 0.2, -2.435, 0.67), (k * 0.16, -2.445, 0.85), (k * 0.16 + 0.2, -2.435, 1.01)], 0.009, 5, 4)
    tube('chrome', [(k * 0.16 + 0.2, -2.435, 0.67), (k * 0.16, -2.445, 0.85), (k * 0.16 - 0.2, -2.435, 1.01)], 0.009, 5, 4)
badge(-2.46, 0.85)
rbox('interior', (1.78, 0.2, 0.2), (0, -2.36, 0.52), 0.06, 2)
rbox('chrome', (0.9, 0.05, 0.07), (0, -2.45, 0.46), 0.02, 2)
c.lamp('black', [(0.55, 0.78), (0.55, 0.98), (0.93, 1.02), (0.94, 0.82)], out=0.006)
c.lamp('headlight', [(0.58, 0.87), (0.58, 0.96), (0.7, 0.975), (0.7, 0.885)], out=0.014)
c.lamp('headlight', [(0.73, 0.89), (0.73, 0.98), (0.84, 0.99), (0.84, 0.9)], out=0.014)
c.lamp('turn', [(0.57, 0.795), (0.57, 0.835), (0.93, 0.872), (0.935, 0.832)], out=0.014)
c.lamp('lens', [(0.55, 0.78), (0.55, 0.98), (0.93, 1.02), (0.94, 0.82)], out=0.026)
for s in (-1, 1):
    ball('headlight', 0.05, (s * 0.72, -2.455, 0.53), (1, 0.4, 1), 2)
c.lamp('black', [(0.7, 0.7), (0.7, 1.09), (0.9, 1.09), (0.935, 0.7)], True, 0.008)
c.lamp('taillight', [(0.72, 0.89), (0.72, 1.075), (0.892, 1.075), (0.915, 0.89)], True, 0.02)
c.lamp('turn', [(0.72, 0.8), (0.72, 0.875), (0.918, 0.875), (0.928, 0.8)], True, 0.02)
c.lamp('reverse_light', [(0.72, 0.72), (0.72, 0.785), (0.93, 0.785), (0.934, 0.72)], True, 0.02)
rbox('interior', (1.76, 0.2, 0.2), (0, 2.36, 0.52), 0.06, 2)
rbox('chrome', (0.6, 0.03, 0.035), (0, 2.415, 0.98), 0.01)
rbox('taillight', (0.4, 0.05, 0.025), (0, 2.24, 1.8), 0.01)
badge(2.415, 1.07, False)
finish('car_tulpar')

# «Сұңқар» — угловатый седан девяностых
c = Car(-2.3, 2.3, (-1.38, 1.32), 0.385,
        [(-2.3, 0.72), (-2.27, 0.79), (-2.15, 0.83), (-1.4, 0.88), (-0.8, 0.92), (0.4, 0.94), (1.3, 0.96), (2.18, 0.955), (2.27, 0.93), (2.3, 0.86)],
        [(-2.3, 0.77), (-2.26, 0.82), (-2.1, 0.845), (-1.2, 0.86), (1.2, 0.86), (2.1, 0.845), (2.26, 0.82), (2.3, 0.78)], 0.25, 0.035, 0.6)
c.body()
cabin((-0.88, 1.5, 0.79, 0.9), (-0.22, 0.98, 0.61, 1.38), [(0.44, 0.022), (0.8, 0.02)], 0.03, 0.05, 0.05)
seats((0.0, 0.5), 0.56, 0.35)
dash(-0.5, 0.84, 0.66)
for y0, y1 in ((-0.74, -0.76), (0.2, 0.2), (0.92, 1.05)):
    c.line('black', [(y0, 0.3 if y0 < 0.9 else 0.62), (y1, 0.66), (y1, 0.9)])
c.line('interior', [(-0.95, 0.56), (0, 0.56), (0.9, 0.56)], 0.022, 0.0)
c.line('interior', [(1.74, 0.56), (2.2, 0.56)], 0.022, 0.0)
c.line('interior', [(-2.2, 0.56), (-1.8, 0.56)], 0.022, 0.0)
for y in (0.06, 0.8):
    c.line('black', [(y - 0.07, 0.78), (y + 0.07, 0.78)], 0.015, 0.008)
c.arches('paint', 0.012)
mirrors(0.93, -0.62, 0.98, 'black')
wipers(-0.92, 0.915)
rbox('interior', (1.72, 0.14, 0.17), (0, -2.3, 0.47), 0.03, 2)
rbox('interior', (1.72, 0.14, 0.17), (0, 2.3, 0.47), 0.03, 2)
rbox('chrome', (1.66, 0.012, 0.018), (0, -2.375, 0.515), 0.004)
rbox('chrome', (1.66, 0.012, 0.018), (0, 2.375, 0.515), 0.004)
rbox('black', (1.56, 0.05, 0.16), (0, -2.285, 0.685), 0.015)
for k in range(5):
    rbox('interior', (0.7, 0.02, 0.01), (0, -2.315, 0.63 + k * 0.027), 0.002)
rbox('chrome', (0.76, 0.02, 0.012), (0, -2.318, 0.768), 0.003)
lamp('headlight', (0.3, 0.04, 0.125), (0.54, -2.3, 0.69), 0.015)
lamp('lens', (0.3, 0.02, 0.13), (0.54, -2.322, 0.69), 0.008)
lamp('turn', (0.09, 0.05, 0.125), (0.745, -2.295, 0.69), 0.012, 0.15)
badge(-2.33, 0.7)
rbox('black', (1.56, 0.04, 0.19), (0, 2.285, 0.74), 0.012)
lamp('taillight', (0.25, 0.04, 0.17), (0.46, 2.302, 0.74), 0.012)
lamp('turn', (0.15, 0.04, 0.17), (0.665, 2.3, 0.74), 0.012)
lamp('reverse_light', (0.09, 0.042, 0.075), (0.28, 2.302, 0.7), 0.01)
badge(2.31, 0.87, False)
tube('chrome', [(0.52, 2.2, 0.3), (0.52, 2.38, 0.29)], 0.025, 10, 1)
finish('car_sunqar')

# «Самал» — городской хэтчбек
c = Car(-2.0, 1.98, (-1.25, 1.22), 0.375,
        [(-2.0, 0.7), (-1.94, 0.8), (-1.75, 0.89), (-1.2, 0.97), (-0.7, 1.02), (0.6, 1.04), (1.6, 1.07), (1.9, 1.05), (1.98, 0.96)],
        [(-2.0, 0.6), (-1.93, 0.74), (-1.75, 0.83), (-1.2, 0.87), (1.2, 0.88), (1.7, 0.85), (1.92, 0.76), (1.98, 0.68)], 0.24, 0.07, 0.64)
c.body()
cabin((-1.02, 1.84, 0.78, 1.0), (-0.18, 1.4, 0.6, 1.5), [(0.43, 0.02), (0.76, 0.016)], 0.05, 0.03)
seats((0.0, 0.78), 0.68, 0.35)
dash(-0.52, 0.94, 0.66)
for y0, y1 in ((-0.76, -0.78), (0.18, 0.2), (0.86, 1.0)):
    c.line('black', [(y0, 0.32 if y0 < 0.8 else 0.6), (y1, 0.66), (y1, 0.97)])
for y in (0.04, 0.8):
    c.line('chrome', [(y - 0.08, 0.86), (y + 0.07, 0.865)], 0.013, 0.011)
c.line('interior', [(-0.86, 0.27), (0, 0.26), (0.82, 0.27)], 0.04, -0.018)
c.arches('interior', 0.02)
mirrors(0.95, -0.7, 1.08)
wipers(-1.08, 1.01)
rbox('black', (0.94, 0.08, 0.2), (0, -1.96, 0.46), 0.05, 2)
for k in range(5):
    rbox('interior', (0.88, 0.012, 0.012), (0, -2.005, 0.39 + k * 0.035), 0.003)
tube('chrome', [(-0.42, -1.985, 0.68), (0, -2.02, 0.65), (0.42, -1.985, 0.68)], 0.012, 6, 4)
c.lamp('black', [(0.46, 0.66), (0.5, 0.79), (0.8, 0.86), (0.82, 0.7)], out=0.006)
c.bulbs(((0.61, 0.755),), 0.052)
c.lamp('headlight', [(0.47, 0.665), (0.47, 0.68), (0.82, 0.715), (0.82, 0.7)], out=0.014)
c.lamp('turn', [(0.71, 0.735), (0.71, 0.82), (0.8, 0.84), (0.81, 0.745)], out=0.014)
c.lamp('lens', [(0.46, 0.66), (0.5, 0.79), (0.8, 0.86), (0.82, 0.7)], out=0.03)
badge(-2.015, 0.74)
c.lamp('taillight', [(0.6, 0.84), (0.62, 0.985), (0.83, 0.985), (0.85, 0.84)], True, 0.018)
c.lamp('turn', [(0.56, 0.765), (0.59, 0.83), (0.85, 0.83), (0.86, 0.765)], True, 0.018)
c.lamp('reverse_light', [(0.54, 0.71), (0.56, 0.755), (0.86, 0.755), (0.865, 0.71)], True, 0.018)
c.lamp('black', [(-0.07, 0.32), (-0.07, 0.5), (0.66, 0.48), (0.72, 0.32)], True, 0.01)
rbox('taillight', (0.36, 0.04, 0.02), (0, 1.52, 1.475), 0.008)
badge(1.99, 0.88, False)
finish('car_samal')

# колесо водителя: шина с ламелями и литой диск; ось вдоль X
lathe('tyre', [(0.235, -0.11), (0.33, -0.115), (0.35, -0.085), (0.352, 0.085), (0.33, 0.115), (0.235, 0.11)], seg=44, rot=(0, math.radians(90), 0))
for i in range(36):
    a = i / 36 * 2 * math.pi
    for x, t in ((-0.05, 0.25), (0.05, -0.25)):
        rbox('tyre', (0.085, 0.022, 0.012), (x, math.cos(a) * 0.352, math.sin(a) * 0.352), 0.003, rot=(a + math.pi / 2, 0, 0))
for s in (-1, 1):
    lathe('chrome', [(0.243, s * 0.09), (0.236, s * 0.118), (0.222, s * 0.1), (0.21, s * 0.05)], seg=40, rot=(0, math.radians(90), 0))
    lathe('iron', [(0.0, s * 0.03), (0.215, s * 0.03)], seg=30, rot=(0, math.radians(90), 0))
    for i in range(5):
        for d in (-0.13, 0.13):
            a = i / 5 * 2 * math.pi
            tube('chrome', [(s * 0.105, math.cos(a + d * 2.2) * 0.045, math.sin(a + d * 2.2) * 0.045), (s * 0.1, math.cos(a + d) * 0.226, math.sin(a + d) * 0.226)], (0.019, 0.013), 6, 1)
    ball('chrome', 0.05, (s * 0.1, 0, 0), (0.35, 1, 1), 2)
    for i in range(5):
        a = (i + 0.5) / 5 * 2 * math.pi
        ball('iron', 0.009, (s * 0.112, math.cos(a) * 0.045, math.sin(a) * 0.045), (1, 1, 1), 1)
finish('wheel')

# простое колесо для потока
lathe('tyre', [(0.0, -0.1), (0.33, -0.105), (0.35, -0.08), (0.35, 0.08), (0.33, 0.105), (0.0, 0.1)], seg=18, rot=(0, math.radians(90), 0))
for s in (-1, 1):
    for i in range(5):
        a = i / 5 * 2 * math.pi
        rbox('chrome', (0.012, 0.17, 0.05), (s * 0.107, math.cos(a) * 0.12, math.sin(a) * 0.12), 0.003, rot=(a, 0, 0))
finish('wheel_lo')

# салон от первого лица (начало координат — глаза водителя, руль слева)
rbox('interior', (1.62, 0.46, 0.2), (-0.36, -0.86, -0.5), 0.08, 3)
rbox('black', (1.62, 0.3, 0.05), (-0.36, -0.82, -0.39), 0.025, 2)
rbox('black', (0.5, 0.26, 0.05), (0, -0.7, -0.215), 0.025, 3)          # козырёк приборов
for s in (-1, 1):
    rbox('black', (0.05, 0.24, 0.2), (s * 0.235, -0.7, -0.31), 0.022, 2)
rbox('black', (0.5, 0.02, 0.24), (0, -0.735, -0.33), 0.01)
rbox('interior', (0.34, 0.06, 0.2), (-0.42, -0.62, -0.42), 0.02, 2)
rbox('dark_glass', (0.3, 0.012, 0.16), (-0.42, -0.588, -0.42), 0.006)
for x in (-0.74, -0.98, 0.3):
    rbox('chrome', (0.17, 0.014, 0.07), (x, -0.635, -0.45), 0.02, 2)
    for k in range(4):
        rbox('black', (0.15, 0.018, 0.006), (x, -0.63, -0.474 + k * 0.016), 0.001)
for x in (-0.52, -0.42, -0.32):
    lathe('chrome', [(0.024, 0.0), (0.021, 0.03), (0.0, 0.032)], (x, -0.6, -0.56), 16, rot=(math.radians(90), 0, 0))
for a, b in (((0.5, -0.98, -0.46), (0.33, -0.22, 0.3)), ((-1.22, -0.98, -0.46), (-1.05, -0.22, 0.3))):
    tube('interior', [a, b], 0.042, 8, 1)
tube('interior', [(-1.05, -0.22, 0.3), (-0.36, -0.32, 0.325), (0.33, -0.22, 0.3)], 0.05, 8, 4)
rbox('interior', (1.42, 0.5, 0.03), (-0.36, 0.0, 0.34), 0.01)
rbox('black', (0.27, 0.035, 0.085), (-0.36, -0.4, 0.21), 0.025, 3)
rbox('chrome', (0.245, 0.006, 0.066), (-0.36, -0.381, 0.21), 0.003)
tube('black', [(-0.36, -0.38, 0.25), (-0.36, -0.33, 0.31)], 0.01, 6, 1)
# дверь водителя и подстаканник
rbox('interior', (0.07, 1.1, 0.24), (0.5, -0.3, -0.55), 0.03, 2)
rbox('leather_brown', (0.075, 0.5, 0.06), (0.47, -0.25, -0.48), 0.025, 2)
rbox('interior', (0.2, 0.9, 0.16), (-0.38, -0.25, -0.74), 0.05, 2)
tube('chrome', [(-0.38, -0.3, -0.68), (-0.38, -0.28, -0.56)], 0.012, 8, 1)
ball('black', 0.034, (-0.38, -0.28, -0.54), (1, 1, 1.1), 2)
finish('cockpit')

# руль: крутится вокруг своей оси (Y в Blender); эмблема NightCit в центре
tube('black', [(math.cos(a) * 0.185, 0, math.sin(a) * 0.185) for a in (i / 32 * 2 * math.pi for i in range(33))], 0.019, 10, 2)
for a in (0.12, math.pi - 0.12, -math.pi / 2):
    tube('interior', [(0, 0.012, 0), (math.cos(a) * 0.178, 0, math.sin(a) * 0.178)], (0.028, 0.016), 8, 1)
ball('interior', 0.062, (0, 0.012, 0), (1.25, 0.45, 1), 3)
lathe('chrome', [(0.022, -0.004), (0.026, 0.0), (0.022, 0.004)], (0, 0.042, 0), 20, rot=(math.radians(90), 0, 0))
finish('steering')

# отбойник: 4 метра волнистой балки на столбиках, вдоль X
for z in (0.5, 0.62):
    tube('chrome', [(-2, 0, z), (2, 0, z)], 0.05, 6, 1)
rbox('iron', (4, 0.02, 0.1), (0, 0.02, 0.56), 0.005)
for x in (-1.9, 0.1):
    rbox('iron', (0.1, 0.07, 0.7), (x, 0.06, 0.35), 0.01)
rbox('snow', (4, 0.09, 0.035), (0, 0, 0.685), 0.016, 2)
finish('guard_rail')

# сугроб вдоль обочины: снег, сброшенный уборочной машиной
bm = bmesh.new()
grid = []
for i in range(25):
    x = -3 + i * 0.25
    row = []
    for k in range(9):
        u = k / 8 * 2 - 1
        env = max(0, 1 - u * u) ** 0.8 * min(1, (3 - abs(x)) / 0.8 + 0.02)
        h = env * (0.42 + 0.14 * math.sin(x * 2.1) + 0.08 * math.sin(x * 5.3 + k) + random.uniform(-0.05, 0.05))
        row.append(bm.verts.new((x, u * (0.62 + 0.1 * math.sin(x * 1.7)), max(0, h) - 0.02)))
    grid.append(row)
for a, b in zip(grid, grid[1:]):
    for k in range(8):
        bm.faces.new((a[k], a[k + 1], b[k + 1], b[k]))
obj_from(bm, 'snow')
for i in range(14):
    r = random.uniform(0.05, 0.13)
    ball('snow', r, (random.uniform(-2.6, 2.6), random.uniform(-0.62, 0.62), r * 0.6), (1.2, 1, 0.8), 1)
finish('snow_drift')

# столб с табличкой улицы (сама надпись рисуется в игре)
lathe('chrome', [(0.045, 0), (0.045, 3.4), (0.0, 3.42)], seg=10)
rbox('chrome', (2.5, 0.03, 0.72), (0, 0, 3.0), 0.02, 2)
rbox('snow', (2.5, 0.09, 0.06), (0, 0, 3.38), 0.025, 2)
finish('street_sign')

# хребет Заилийского Алатау: рельеф из шума, леса внизу и снег наверху (в треть настоящего размера)
from mathutils import noise  # noqa: E402

noise.seed_set(11)
NX, NY = 150, 34
height = {}
for i in range(NX + 1):
    for k in range(NY + 1):
        x, d = -3600 + i * 48, k / NY
        ridge = noise.ridged_multi_fractal(Vector((x / 900, d * 1.7, 3.1)), 0.95, 2.1, 6, 1.0, 2.0, noise_basis='PERLIN_ORIGINAL')
        rise = min(1, d * 1.35) ** 1.25 * (0.72 + 0.28 * math.sin(x / 1150 + 1))
        height[i, k] = Vector((x, 1300 * d, max(0, ridge * 330 * rise + 120 * d)))  # назад — прочь от города
for material, snowy in (('mountain', False), ('mountain_snow', True)):
    bm = bmesh.new()
    for i in range(NX):
        for k in range(NY):
            quad = [height[i, k], height[i + 1, k], height[i + 1, k + 1], height[i, k + 1]]
            middle = sum(quad, Vector()) / 4
            slope = (quad[1] - quad[0]).cross(quad[3] - quad[0]).normalized().z
            line = 205 + 70 * noise.noise(middle / 170) - 130 * (slope - 0.7)
            if (middle.z > line) == snowy:
                bm.faces.new([bm.verts.new(v) for v in quad])
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=0.01)
    obj_from(bm, material)
finish('mountain')

# телебашня на Кок-Тобе (≈ 370 м вместе с холмом)
lathe('mountain', [(90, 0), (55, 22), (20, 40), (8, 46)], seg=18)
lathe('porcelain', [(9, 46), (5, 110), (3.2, 200), (2.6, 250)], seg=16)
for z, r in ((118, 11), (204, 9)):
    lathe('porcelain', [(4, z - 8), (r, z - 3), (r, z + 3), (3.5, z + 8)], seg=20)
    lathe('dark_glass', [(r + 0.2, z - 2), (r + 0.2, z + 2)], seg=20)
for i in range(6):
    lathe('red' if i % 2 == 0 else 'porcelain', [(1.6 - i * 0.2, 250 + i * 18), (1.4 - i * 0.2, 268 + i * 18)], seg=10)
for z in (130, 215, 360):
    ball('taillight', 1.8, (0, -r, z), (1, 1, 1), 2)
finish('tv_tower')

# гостиница «Казахстан» с золотой короной
lathe('facade', [(17, 0), (17, 7), (13, 7.5)], seg=8)
lathe('facade', [(12.5, 7), (12.5, 86)], seg=24)
for i in range(24):
    z = 9 + i * 3.2
    lathe('dark_glass', [(12.65, z), (12.65, z + 1.7)], seg=24)
for i in range(24):
    a = i / 24 * 2 * math.pi
    tube('porcelain', [(math.cos(a) * 12.9, math.sin(a) * 12.9, 7), (math.cos(a) * 12.9, math.sin(a) * 12.9, 86)], 0.35, 6, 1)
    tube('gold', [(math.cos(a) * 12, math.sin(a) * 12, 86), (math.cos(a) * 13.5, math.sin(a) * 13.5, 96), (math.cos(a) * 11, math.sin(a) * 11, 103)], (1.2, 0.25), 8, 4)
lathe('gold', [(10, 86), (9, 92), (0.0, 94)], seg=24)
finish('hotel_kz')

# зимнее дерево для улиц (мало треугольников: их сотни)
tube('bark', [(0, 0, 0), (0.05, 0, 1.6), (0, 0.03, 2.8)], (0.17, 0.09), 6, 3)
for i in range(9):
    a = i * 2.4
    z = 1.5 + i * 0.17
    r = 1.5 - i * 0.09
    end = (math.cos(a) * r, math.sin(a) * r, z + 0.9)
    tube('bark', [(0, 0, z), (end[0] * 0.5, end[1] * 0.5, z + 0.55), end], (0.065, 0.016), 4, 2)
    tube('snow', [(end[0] * 0.2, end[1] * 0.2, z + 0.36), (end[0] * 0.55, end[1] * 0.55, z + 0.66), (end[0] * 0.9, end[1] * 0.9, z + 0.9)], 0.04, 4, 2)
finish('tree_winter')

lathe('iron', [(0.22, 0), (0.1, 0.5), (0.09, 7.6)], seg=8)
tube('iron', [(0, 0, 7.4), (0, -0.8, 8.0), (0, -1.7, 8.0)], 0.07, 6, 4)
rbox('iron', (0.3, 0.6, 0.14), (0, -1.85, 7.98), 0.05)
rbox('bulb', (0.22, 0.45, 0.04), (0, -1.85, 7.9), 0.01)
finish('road_lamp')

mat('glass_clear', (205, 228, 244), 0.05, 0.1, 0.05, 0.35)
mat('wine_gold', (255, 206, 92), 0.2, 0.1, 0.35, 0.85)
mat('night_blue', (64, 120, 255), 0.2, 0.1, 0.7, 0.85)
mat('amber', (196, 108, 30), 0.2, 0.1, 0.25, 0.9)
mat('mint', (130, 226, 150), 0.3, 0.0, 0.2, 0.85)
mat('ice', (222, 244, 255), 0.05, 0.1, 0.3, 0.7)
mat('lemon', (255, 222, 60), 0.6)
mat('baursak', (214, 148, 62), 0.7)
mat('label', (244, 236, 214), 0.7)
mat('bottle_amber', (132, 70, 24), 0.08, 0.3, 0.1, 0.9)
mat('bottle_blue', (30, 84, 170), 0.08, 0.3, 0.15, 0.9)
mat('led_pink', (255, 47, 208), 0.3, 0, 3.0)
mat('led_cyan', (34, 224, 255), 0.3, 0, 3.0)
random.seed(31)


def ice(n, z, r=0.03):
    for i in range(n):
        rbox('ice', (r, r, r), (random.uniform(-r, r) * 0.7, random.uniform(-r, r) * 0.7, z + i * r * 0.55), r * 0.25, 2, rot=(random.random(), random.random(), random.random()))


# бокал игристого: ножка, тюльпан, пузырьки
lathe('glass_clear', [(0.0, 0.0), (0.055, 0.004), (0.01, 0.015), (0.008, 0.11), (0.028, 0.13), (0.046, 0.19), (0.042, 0.29)], seg=24)
lathe('wine_gold', [(0.0, 0.128), (0.024, 0.135), (0.041, 0.19), (0.039, 0.255), (0.0, 0.257)], seg=24)
for i in range(14):
    ball('glass_clear', 0.004, (random.uniform(-0.02, 0.02), random.uniform(-0.02, 0.02), 0.15 + i * 0.007), (1, 1, 1), 1)
finish('glass_wine')

# фирменный коктейль: широкая чаша, долька лимона, трубочка
lathe('glass_clear', [(0.0, 0.0), (0.055, 0.004), (0.008, 0.016), (0.008, 0.11), (0.11, 0.21)], seg=28)
lathe('night_blue', [(0.0, 0.118), (0.092, 0.195), (0.0, 0.197)], seg=28)
lathe('lemon', [(0.0, -0.007), (0.045, -0.007), (0.05, 0.0), (0.045, 0.007), (0.0, 0.007)], (0.1, 0, 0.215), 18, rot=(math.radians(90), 0, 0))
tube('led_pink', [(-0.02, 0, 0.13), (-0.07, 0, 0.3)], 0.006, 8, 1)
ball('led_pink', 0.016, (0.01, 0.02, 0.19), (1, 1, 1), 2)
finish('glass_cocktail')

# низкий стакан со льдом
lathe('glass_clear', [(0.0, 0.0), (0.05, 0.0), (0.062, 0.14)], seg=24)
lathe('amber', [(0.0, 0.015), (0.048, 0.018), (0.054, 0.08), (0.0, 0.081)], seg=24)
ice(3, 0.05, 0.036)
finish('glass_strong')

# высокий стакан: мохито и лимонад
lathe('glass_clear', [(0.0, 0.0), (0.045, 0.0), (0.056, 0.22)], seg=24)
lathe('mint', [(0.0, 0.012), (0.043, 0.015), (0.052, 0.18), (0.0, 0.181)], seg=24)
ice(4, 0.08, 0.03)
tube('red', [(0.0, 0, 0.05), (0.05, 0, 0.29)], 0.007, 8, 1)
lathe('lemon', [(0.0, -0.006), (0.038, -0.006), (0.042, 0.0), (0.038, 0.006), (0.0, 0.006)], (0.056, 0, 0.21), 16, rot=(math.radians(90), 0, 0))
for i in range(5):
    ball('leaf', 0.018, (random.uniform(-0.025, 0.025), random.uniform(-0.025, 0.025), 0.185), (1, 0.6, 0.25), 1, rot=(0.3, 0.4, i))
finish('glass_long')

# пиала с чаем на блюдце и баурсаки
lathe('porcelain', [(0.0, 0.0), (0.11, 0.012), (0.12, 0.02), (0.1, 0.022), (0.0, 0.016)], seg=28)
lathe('porcelain', [(0.0, 0.018), (0.032, 0.02), (0.038, 0.03), (0.068, 0.085), (0.062, 0.085), (0.035, 0.038), (0.0, 0.036)], seg=28)
lathe('blue', [(0.056, 0.064), (0.064, 0.074)], seg=28)
lathe('amber', [(0.0, 0.074), (0.057, 0.076), (0.0, 0.077)], seg=24)
for i in range(3):
    ball('baursak', 0.028, (0.14 + 0.035 * (i % 2), -0.04 + i * 0.04, 0.028), (1.25, 1, 0.8), 2)
finish('cup_tea')

# поднос официанта
lathe('chrome', [(0.0, 0.0), (0.24, 0.0), (0.26, 0.02), (0.245, 0.022), (0.23, 0.009), (0.0, 0.009)], seg=40)
finish('tray')

# три разные бутылки для полок
for name, body, h, r in (('bottle_a', 'bottle_amber', 0.36, 0.07), ('bottle_b', 'glass_green', 0.44, 0.058), ('bottle_c', 'bottle_blue', 0.3, 0.085)):
    lathe(body, [(0.0, 0.0), (r, 0.012), (r, h * 0.66), (r * 0.42, h * 0.82), (r * 0.36, h), (0.0, h)], seg=18)
    lathe('label', [(r + 0.002, h * 0.2), (r + 0.002, h * 0.48)], seg=18)
    lathe('gold', [(r + 0.003, h * 0.3), (r + 0.003, h * 0.33)], seg=18)
    lathe('gold', [(r * 0.42, h - 0.01), (r * 0.42, h + 0.035), (0.0, h + 0.04)], seg=14)
    finish(name)

# всё, что стоит на стойке: шейкер, ведёрко со льдом, краны, стопка салфеток, перевёрнутые бокалы
lathe('chrome', [(0.0, 0.0), (0.055, 0.0), (0.075, 0.2), (0.055, 0.23), (0.03, 0.29), (0.0, 0.3)], seg=24)
finish('shaker')
lathe('chrome', [(0.0, 0.0), (0.11, 0.0), (0.15, 0.2), (0.16, 0.21), (0.14, 0.2), (0.0, 0.18)], seg=28)
for i in range(12):
    rbox('ice', (0.05, 0.05, 0.05), (random.uniform(-0.09, 0.09), random.uniform(-0.09, 0.09), 0.2 + random.uniform(0, 0.03)), 0.012, 2, rot=(random.random(), random.random(), random.random()))
tube('glass_green', [(0.02, 0, 0.12), (0.12, 0, 0.36)], 0.036, 12, 1)
tube('gold', [(0.12, 0, 0.36), (0.155, 0, 0.43)], 0.016, 10, 1)
finish('ice_bucket')
lathe('chrome', [(0.07, 0.0), (0.05, 0.03), (0.035, 0.36), (0.05, 0.38), (0.0, 0.4)], seg=18)
for x in (-0.13, 0.0, 0.13):
    tube('chrome', [(0, 0, 0.32), (x, -0.04, 0.33), (x, -0.1, 0.3), (x, -0.1, 0.25)], 0.016, 10, 4)
    tube('black', [(x, -0.04, 0.34), (x, -0.05, 0.44)], 0.018, 10, 1)
    ball('gold', 0.024, (x, -0.05, 0.45), (1, 1, 1), 2)
finish('beer_tap')

# пульт диджея: две вертушки с пластинками, микшер с ручками и светящаяся панель
rbox('black', (2.8, 0.9, 1.0), (0, 0, 0.5), 0.06, 2)
rbox('led_cyan', (2.6, 0.02, 0.05), (0, -0.46, 0.82), 0.008)
rbox('led_pink', (2.6, 0.02, 0.05), (0, -0.46, 0.2), 0.008)
for i in range(13):
    h = 0.12 + abs(math.sin(i * 1.7)) * 0.3
    rbox('led_pink' if i % 2 else 'led_cyan', (0.09, 0.02, h), (-0.9 + i * 0.15, -0.46, 0.28 + h / 2), 0.008)
for x in (-0.85, 0.85):
    rbox('interior', (0.78, 0.7, 0.08), (x, 0, 1.04), 0.02, 2)
    lathe('black', [(0.0, 1.08), (0.3, 1.08), (0.3, 1.1), (0.0, 1.102)], (x - 0.05, 0, 0), 40)
    for r in (0.27, 0.23, 0.19, 0.15):
        lathe('interior', [(r, 1.103), (r - 0.008, 1.104)], (x - 0.05, 0, 0), 40)
    lathe('led_pink' if x < 0 else 'led_cyan', [(0.0, 1.106), (0.085, 1.105)], (x - 0.05, 0, 0), 28)
    ball('chrome', 0.012, (x - 0.05, 0, 1.115), (1, 1, 1), 1)
    tube('chrome', [(x + 0.31, 0.24, 1.12), (x + 0.3, -0.02, 1.13), (x + 0.16, -0.16, 1.11)], 0.012, 8, 4)
    for k in range(3):
        lathe('led_cyan', [(0.022, 1.08), (0.022, 1.095), (0.0, 1.097)], (x + 0.33, -0.28 + k * 0.07, 0), 10)
rbox('interior', (0.66, 0.7, 0.1), (0, 0, 1.05), 0.02, 2)
for i in range(4):
    x = -0.21 + i * 0.14
    for k in range(3):
        lathe('chrome', [(0.028, 1.1), (0.024, 1.135), (0.0, 1.137)], (x, 0.26 - k * 0.11, 0), 12)
    rbox('black', (0.012, 0.22, 0.004), (x, -0.16, 1.102), 0.001)
    rbox('porcelain', (0.055, 0.03, 0.03), (x, -0.16 + math.sin(i * 2.1) * 0.07, 1.118), 0.008)
for s in (-1, 1):
    tube('black', [(s * 0.13, 0.33, 1.1), (s * 0.13, 0.33, 1.16)], 0.02, 8, 1)
    ball('interior', 0.055, (s * 0.13, 0.33, 1.19), (0.7, 1, 1), 2)
tube('black', [(-0.13, 0.33, 1.2), (-0.09, 0.33, 1.3), (0.09, 0.33, 1.3), (0.13, 0.33, 1.2)], 0.018, 8, 4)
finish('dj_deck')

# прожектор-пар на скобе
lathe('black', [(0.0, 0.14), (0.1, 0.12), (0.13, -0.08), (0.14, -0.1), (0.12, -0.1)], seg=24)
lathe('led_pink', [(0.0, -0.085), (0.112, -0.085)], seg=24)
tube('iron', [(-0.16, 0, -0.02), (-0.15, 0, 0.17), (0.15, 0, 0.17), (0.16, 0, -0.02)], 0.014, 8, 3)
finish('par_can')

# фартук и бабочка официанта (ставятся поверх персонажа; начало координат — ступни)
rbox('black', (0.4, 0.03, 0.52), (0, -0.17, 0.82), 0.012, 2)
rbox('black', (0.43, 0.3, 0.06), (0, -0.02, 1.08), 0.012)
rbox('gold', (0.14, 0.012, 0.008), (0, -0.188, 0.9), 0.003)
for s in (-1, 1):
    lathe('red', [(0.0, 0.0), (0.035, 0.055)], (0, -0.165, 1.57), 4, rot=(0, math.radians(90 * s), 0))
ball('red', 0.016, (0, -0.17, 1.57), (1, 1, 1), 1)
finish('apron')

bpy.ops.export_scene.gltf(filepath=str(OUT), export_format='GLB', export_yup=True, export_apply=True,
                          export_texcoords=False, export_materials='EXPORT', export_animations=False)
for o in bpy.context.collection.objects:
    o.data.calc_loop_triangles()
    print('prop', o.name, len(o.data.loop_triangles))
print('saved', OUT, OUT.stat().st_size)
