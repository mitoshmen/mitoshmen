"""Общие приёмы моделирования: материалы, коробки, тела вращения, трубы. Нужен bpy.
Модели смотрят в -Y Blender, то есть в +Z игры. Единицы — метры."""
import math

import bpy  # должен импортироваться первым: он подключает bmesh и mathutils
import bmesh
from mathutils import Matrix, Vector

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


def lathe(material, profile, loc=(0, 0, 0), seg=20, wave=0.0, folds=0, rot=(0, 0, 0), caps=True):
    """Тело вращения по профилю [(радиус, высота)]; folds — складки ткани, caps — закрывать ли торцы."""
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
        if caps and r > 0.002:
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
