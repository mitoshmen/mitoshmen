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


def ribbon(material, points, width, y, thick=0.01, plane=lambda a, b, y: (a, y, b), out=(0, -1, 0)):
    """Полоска постоянной ширины по точкам (a, b) — из таких сложен орнамент; plane переводит её на нужную стену, out — куда она смотрит."""
    bm = bmesh.new()
    pts = [Vector((a, b, 0)) for a, b in points]
    rows = []
    for i, p in enumerate(pts):
        d = (pts[min(i + 1, len(pts) - 1)] - pts[max(i - 1, 0)]).normalized()
        n = Vector((-d.y, d.x, 0)) * width / 2
        rows.append([bm.verts.new(plane(*(p + n * k).xy, y - thick)) for k in (-1, 1)])
    for a, b in zip(rows, rows[1:]):
        f = bm.faces.new((a[0], a[1], b[1], b[0]))
        f.normal_update()
        if f.normal.dot(Vector(out)) < 0:
            f.normal_flip()
    me = bpy.data.meshes.new('m')
    bm.to_mesh(me)
    bm.free()
    me.materials.append(MATS[material])
    o = bpy.data.objects.new('o', me)
    bpy.context.collection.objects.link(o)
    PARTS.append(o)
    return o


def horns(size, turns=8):
    """қошқар мүйіз — бараньи рога: две пары завитков, вверх и вниз, между ними ромб. Узор вписан в квадрат size, начало снизу посередине"""
    out = []
    for up in (1, -1):
        for k in (-1, 1):
            curl = [(k * 0.02, 0.135), (k * 0.07, 0.18)]
            for i in range(turns + 1):
                t = i / turns
                a = math.radians(200 - 395 * t)
                r = 0.185 - 0.115 * t
                curl.append((k * (0.27 + math.cos(a) * r), 0.3 + math.sin(a) * r))
            out.append([(x * size, (0.5 + up * z) * size) for x, z in curl])
    out.append([(x * size, (0.5 + z) * size) for x, z in ((0, -0.13), (0.13, 0), (0, 0.13), (-0.13, 0), (0, -0.13))])
    return out


PARTS = []


def shade(me, rays=40, reach=2.5, floor=None, strength=0.75, tint=None, inset=0.2):
    """Запекает в цвет вершин мягкие тени в углах и щелях; tint(точка, нормаль) добавляет свою грязь."""
    from mathutils.bvhtree import BVHTree
    bm = bmesh.new()
    bm.from_mesh(me)
    tree = BVHTree.FromBMesh(bm)
    bm.free()
    golden = math.pi * (3 - math.sqrt(5))
    dome = [Vector((math.cos(i * golden) * math.sqrt((i + 0.5) / rays), math.sin(i * golden) * math.sqrt((i + 0.5) / rays), math.sqrt(1 - (i + 0.5) / rays))) for i in range(rays)]
    layer, memo = me.color_attributes.new('Color', 'FLOAT_COLOR', 'CORNER'), {}
    normals = me.corner_normals
    for poly in me.polygons:
        middle = poly.center
        for li in poly.loop_indices:
            co, n = me.vertices[me.loops[li].vertex_index].co, normals[li].vector.copy()
            if n.length < 0.5:
                n = poly.normal.copy()
            key = (*(round(v, 3) for v in co), *(round(v, 1) for v in n), *(round(v, 1) for v in middle))
            if key not in memo:
                spin, start = n.to_track_quat('Z', 'Y').to_matrix(), co.lerp(middle, inset) + n * 0.012
                hit = 0
                for d in dome:
                    ray = spin @ d
                    far = tree.ray_cast(start, ray, reach)[3]
                    if floor is not None and ray.z < -0.05:
                        ground = (start.z - floor) / -ray.z
                        far = min(far, ground) if far is not None else ground if ground < reach else None
                    if far is not None:
                        hit += 1 - far / reach
                v = round((1 - strength * hit / rays) * 24) / 24
                memo[key] = tuple(c * v for c in (tint(co, n) if tint else (1, 1, 1)))
            layer.data[li].color = (*memo[key], 1)
    me.color_attributes.active_color = layer
    me.color_attributes.render_color_index = me.color_attributes.active_color_index


def finish(name, **soft):
    """Склеивает накопленные детали в один предмет; с параметрами shade ещё и запекает мягкие тени."""
    bpy.ops.object.select_all(action='DESELECT')
    for o in PARTS:
        o.select_set(True)
    bpy.context.view_layer.objects.active = PARTS[0]
    bpy.ops.object.join()
    PARTS[0].name = name
    if soft:
        shade(PARTS[0].data, **soft)
    print(name, sum(len(p.vertices) - 2 for p in PARTS[0].data.polygons), 'треугольников')
    PARTS.clear()
