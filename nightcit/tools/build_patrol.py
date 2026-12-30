"""«Күзет» — патрульные машины: кузова «Сонаты» и «К5» (открытая модель, откуда — README), своя раскраска, маячки, громкоговоритель. Нос в −y.
Запуск: python tools/build_patrol.py flow-sonat.glb flow-bestik.glb (до упаковки) --out папка → patrol.glb: car_kuzet_lo, car_kuzetk_lo и общее колесо потока wheel_lo."""
import math
import sys
from pathlib import Path

import bpy
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree

import build_cars as cars
from kit3d import MATS, PARTS, rbox, tube

args = sys.argv[1:]
out = Path(args[args.index('--out') + 1] if '--out' in args else cars.OUT)


def patrol(source, name):
    bpy.ops.import_scene.gltf(filepath=source)
    car = next(o for o in bpy.context.scene.objects if o.type == 'MESH' and o.name.startswith('car_') and 'kuzet' not in o.name)
    car.data.transform(car.matrix_world)
    car.parent, car.matrix_world = None, Matrix()
    for slot in car.material_slots:
        slot.material = MATS.get(slot.material.name.split('.')[0], slot.material)
    me = car.data
    me.calc_loop_triangles()
    tree = BVHTree.FromPolygons([v.co for v in me.vertices], [t.vertices for t in me.loop_triangles])


    RING = [(a * 0.03, b * 0.03) for a in (-1, 0, 1) for b in (-1, 0, 1)]


    def side(y, z, s=1):
        """Точка борта; щели дверей перешагиваем: берём самую внешнюю из соседних."""
        xs = [abs(h[0].x) for a, b in RING if (h := tree.ray_cast(Vector((s * 3, y + a, z + b)), Vector((-s, 0, 0))))[0]]
        return (Vector((s * max(xs), y, z)), Vector((s, 0, 0))) if xs else None


    def above(x, y):
        zs = [h[0].z for a, b in RING if (h := tree.ray_cast(Vector((x + a, y + b, 4)), Vector((0, 0, -1))))[0]]
        return (Vector((x, y, max(zs))), Vector((0, 0, 1))) if zs else None


    def patch(material, corners, n, off=0.004):
        """Плёнка по борту: четырёхугольник (y, z), уложенный на кузов с обеих сторон."""
        a, b, c, d = (Vector((*p, 0)) for p in corners)  # низ-перед, верх-перед, верх-зад, низ-зад
        for s in (1, -1):
            verts, faces = [], []
            for i in range(n[0] + 1):
                for j in range(n[1] + 1):
                    u, v = i / n[0], j / n[1]
                    p = a.lerp(d, u).lerp(b.lerp(c, u), v)
                    hit = side(p.x, p.y, s)
                    verts.append(hit[0] + hit[1] * off if hit and abs(hit[0].x) > 0.6 else None)
            w = n[1] + 1
            for i in range(n[0]):
                for j in range(n[1]):
                    f = [i * w + j, i * w + j + 1, (i + 1) * w + j + 1, (i + 1) * w + j]
                    if all(verts[k] for k in f) and max(abs(verts[k].x) for k in f) - min(abs(verts[k].x) for k in f) < 0.06:
                        faces.append(f[::-s])
            got = [v or Vector() for v in verts]
            mesh = bpy.data.meshes.new('p')
            mesh.from_pydata(got, [], faces)
            o = bpy.data.objects.new('p', mesh)
            bpy.context.collection.objects.link(o)
            mesh.materials.append(MATS[material])
            for f in mesh.polygons:
                f.use_smooth = True
            PARTS.append(o)


    patch('livery', [(-0.98, 0.4), (-0.86, 0.66), (0.93, 0.66), (0.93, 0.4)], (34, 6))
    patch('livery', [(-2.1, 0.72), (-2.1, 0.75), (2.2, 0.83), (2.2, 0.8)], (64, 2))
    patch('gold', [(-1.0, 0.374), (-0.99, 0.388), (0.93, 0.388), (0.93, 0.374)], (34, 1))
    for s in (1, -1):
        cars.letters('ПОЛИЦИЯ', 'livery_white', lambda y, z, s=s: side(y, z, s), (0.02, 0.53), 1.3, 0.0085, s)
    cars.letters('ПОЛИЦИЯ', 'livery', above, (0, -1.5), 0.84, 0.012, 1)
    rear = lambda x, z: (lambda ys: (Vector((x, max(ys), z)), Vector((0, 1, 0))) if ys else None)([h[0].y for a, b in RING if (h := tree.ray_cast(Vector((x + a * 0.4, 4, z + b * 0.4)), Vector((0, -1, 0))))[0]])
    cars.letters('ПОЛИЦИЯ', 'livery', lambda x, z: rear(-x, z), (0, 0.745), 0.74, 0.01, 1)
    y = 0.12
    z = above(0, y)[0].z
    for x in (-0.42, 0.42):
        rbox('plastic', (0.05, 0.2, 0.06), (x, y, z), 0.012, 2)
    rbox('gloss', (1.14, 0.29, 0.045), (0, y, z + 0.05), 0.02, 3)
    for x, m in ((0.4, 'beacon_r'), (-0.4, 'beacon_b')):
        rbox(m, (0.33, 0.25, 0.075), (x, y, z + 0.105), 0.03, 4)
    rbox('plastic', (0.4, 0.22, 0.06), (0, y, z + 0.1), 0.02, 3)
    rbox('gloss', (1.12, 0.26, 0.012), (0, y, z + 0.145), 0.005, 2)
    for x, m in ((0.2, 'beacon_r'), (-0.2, 'beacon_b')):  # вспышки в решётке
        hit = max((h[0].y for dx in (-0.06, 0, 0.06) if (h := tree.ray_cast(Vector((x + dx, -4, 0.55)), Vector((0, 1, 0))))[0]), default=-2.2)
        rbox(m, (0.14, 0.02, 0.03), (x, hit - 0.006, 0.55), 0.006, 2)
    p = above(0.42, 2.12)[0]
    tube('plastic', [(p.x, p.y, p.z), (p.x, p.y + 0.05, p.z + 0.3), (p.x, p.y + 0.12, p.z + 0.62)], 0.004, 6)

    for o in PARTS:
        tone = o.data.color_attributes.new('ao', 'FLOAT_COLOR', 'CORNER') if 'ao' not in o.data.color_attributes else o.data.color_attributes['ao']
        tone.data.foreach_set('color', [1.0] * (4 * len(o.data.loops)))
        if not o.data.uv_layers:
            o.data.uv_layers.new(name='UVMap')
    print('цвета', [a.name for a in me.color_attributes], 'uv', [u.name for u in me.uv_layers])
    if me.color_attributes:
        me.color_attributes[0].name = 'ao'
    if me.uv_layers:
        me.uv_layers[0].name = 'UVMap'
    bpy.ops.object.select_all(action='DESELECT')
    for o in (*PARTS, car):
        o.select_set(True)
    bpy.context.view_layer.objects.active = car
    bpy.ops.object.join()
    PARTS.clear()
    car.name = name
    car.data.color_attributes.active_color = car.data.color_attributes['ao']
    car.data.color_attributes.render_color_index = 0


patrol(args[0], 'car_kuzet_lo')
patrol(args[1], 'car_kuzetk_lo')
cars.wheel_lo('wheel_lo', 5, False)
cars.save(out / 'patrol.glb', ['car_kuzet_lo', 'car_kuzetk_lo', 'wheel_lo'])
