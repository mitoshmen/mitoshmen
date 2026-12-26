"""Картинки органов управления для экрана телефона: руль, педали, ручник. Рендер в Cycles.
Запуск после build_cockpit.py и pack_models.mjs: python tools/render_controls.py"""
import math
from pathlib import Path

import bpy
from mathutils import Matrix, Vector

ROOT = Path(__file__).resolve().parent.parent / 'public'
OUT = ROOT / 'img' / 'controls'
OUT.mkdir(parents=True, exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.engine = 'CYCLES'
scene.cycles.samples = 40
scene.cycles.use_denoising = True
scene.render.film_transparent = True
scene.view_settings.view_transform = 'Standard'
world = scene.world = bpy.data.worlds.new('w')
world.use_nodes = True
world.node_tree.nodes['Background'].inputs['Color'].default_value = (0.8, 0.86, 1, 1)
world.node_tree.nodes['Background'].inputs['Strength'].default_value = 0.75


def lamp(kind, energy, at, look=(0, 0, 0), size=1.0):
    o = bpy.data.objects.new(kind, bpy.data.lights.new(kind, 'AREA'))
    o.data.energy, o.data.size = energy, size
    o.location = at
    o.rotation_euler = (Vector(look) - Vector(at)).to_track_quat('-Z', 'Y').to_euler()
    scene.collection.objects.link(o)


lamp('key', 26, (-0.8, -1.2, 1.3), size=0.9)
lamp('rim', 14, (1.1, -0.5, 0.7), size=0.5)
camera = bpy.data.objects.new('cam', bpy.data.cameras.new('cam'))
camera.data.type = 'ORTHO'
scene.collection.objects.link(camera)
scene.camera = camera


def material(name, color, rough, metal=0.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*color, 1)
    b.inputs['Roughness'].default_value, b.inputs['Metallic'].default_value = rough, metal
    return m


METAL, RUBBER, DARK = material('metal', (0.6, 0.62, 0.66), 0.32, 1), material('rubber', (0.012, 0.012, 0.014), 0.7), material('dark', (0.03, 0.03, 0.035), 0.45, 0.4)
CHROME, LEATHER = material('chrome', (0.8, 0.82, 0.86), 0.12, 1), material('leather', (0.02, 0.02, 0.022), 0.5)


def add(o, mat, bevel=0.004, smooth=True):
    o.data.materials.append(mat)
    if bevel:
        mod = o.modifiers.new('b', 'BEVEL')
        mod.width, mod.segments = bevel, 3
    if smooth:
        for f in o.data.polygons:
            f.use_smooth = True
    return o


def slab(outline, depth, y, mat, bevel=0.004):
    """плоская пластина, лицом к камере (−Y)"""
    mesh = bpy.data.meshes.new('slab')
    n = len(outline)
    verts = [(x, y, z) for x, z in outline] + [(x, y + depth, z) for x, z in outline]
    mesh.from_pydata(verts, [], [tuple(range(n)), tuple(range(2 * n - 1, n - 1, -1)), *((i, i + n, (i + 1) % n + n, (i + 1) % n) for i in range(n))])
    mesh.update()
    o = bpy.data.objects.new('slab', mesh)
    scene.collection.objects.link(o)
    return add(o, mat, bevel, False)


def rounded(w, h, r, top=1.0):
    """прямоугольник со скруглениями; top — во сколько раз верх уже низа"""
    out = []
    for cx, cz, a in ((w / 2 - r, h / 2 - r, 0), (-w / 2 + r, h / 2 - r, 90), (-w / 2 + r, -h / 2 + r, 180), (w / 2 - r, -h / 2 + r, 270)):
        for k in range(9):
            t = math.radians(a + k * 11.25)
            x, z = cx + r * math.cos(t), cz + r * math.sin(t)
            out.append((x * (1 + (top - 1) * (z / h + 0.5)), z))
    return out


def shoot(name, w, h, scale, at=(0, -3, 0), look=(0, 0, 0)):
    scene.render.resolution_x, scene.render.resolution_y = w, h
    camera.data.ortho_scale = scale
    camera.location = at
    camera.rotation_euler = (Vector(look) - Vector(at)).to_track_quat('-Z', 'Y').to_euler()
    scene.render.image_settings.file_format = 'WEBP'
    scene.render.image_settings.color_mode = 'RGBA'
    scene.render.image_settings.quality = 88
    scene.render.filepath = str(OUT / f'{name}.webp')
    bpy.ops.render.render(write_still=True)
    for o in [o for o in scene.objects if o.type in ('MESH', 'EMPTY')]:
        bpy.data.objects.remove(o)


# руль — тот же, что в салоне
bpy.ops.import_scene.gltf(filepath=str(ROOT / 'models' / 'cars' / 'cockpit.glb'))
bpy.context.view_layer.update()
extra = [o for o in scene.objects if o.parent is None and o.name.split('.')[0] == 'cockpit']
for o in [p for root in extra for p in (*root.children_recursive, root)]:
    bpy.data.objects.remove(o)
bpy.context.view_layer.update()
box = [o.matrix_world @ Vector(c) for o in scene.objects if o.type == 'MESH' for c in o.bound_box]
mid = Vector([(min(v[i] for v in box) + max(v[i] for v in box)) / 2 for i in range(3)])
span = max(max(v[i] for v in box) - min(v[i] for v in box) for i in (0, 2))
print('wheel', mid, span, 'depth', max(v.y for v in box) - min(v.y for v in box))
# водитель смотрит на руль сзади машины: из +Y в сторону −Y
for o in list(scene.objects):
    if o.type in ('MESH', 'EMPTY') and o.parent is None:
        o.matrix_world = Matrix.Rotation(math.pi, 4, 'Z') @ Matrix.Translation(-mid) @ o.matrix_world
shoot('wheel', 640, 640, span * 1.02)

# газ: высокая педаль с резиновыми полосами
slab(rounded(0.115, 0.24, 0.022, 0.86), 0.012, 0, METAL, 0.005)
slab(rounded(0.095, 0.218, 0.016, 0.86), 0.004, -0.003, DARK, 0.002)
for i in range(7):
    slab([(x, z - 0.087 + i * 0.029) for x, z in rounded(0.078 - i * 0.0018, 0.014, 0.0068)], 0.008, -0.01, RUBBER if i % 2 else METAL, 0.002)
shoot('gas', 300, 600, 0.252, at=(-0.35, -3, 0.45))
# тормоз: широкая педаль с пупырышками
slab(rounded(0.2, 0.15, 0.026, 0.94), 0.012, 0, METAL, 0.005)
slab(rounded(0.178, 0.128, 0.019, 0.94), 0.004, -0.003, DARK, 0.002)
for i in range(4):
    for j in range(3):
        bpy.ops.mesh.primitive_cylinder_add(vertices=24, radius=0.0135, depth=0.009, location=(-0.063 + i * 0.042, -0.007, -0.038 + j * 0.038), rotation=(math.pi / 2, 0, 0))
        add(bpy.context.object, RUBBER if (i + j) % 2 else METAL, 0.002)
shoot('brake', 440, 340, 0.215, at=(-0.35, -3, 0.45))
# ручник: рычаг в коже с кнопкой
bpy.ops.mesh.primitive_cylinder_add(vertices=40, radius=0.021, depth=0.15, location=(0, 0, 0.03))
add(bpy.context.object, LEATHER, 0.008)
for z, r, d, m in ((0.108, 0.0225, 0.012, CHROME), (0.119, 0.0135, 0.018, CHROME), (-0.048, 0.0225, 0.007, CHROME), (-0.075, 0.013, 0.05, METAL)):
    bpy.ops.mesh.primitive_cylinder_add(vertices=40, radius=r, depth=d, location=(0, 0, z))
    add(bpy.context.object, m, 0.003)
bpy.ops.mesh.primitive_cone_add(vertices=40, radius1=0.055, radius2=0.018, depth=0.05, location=(0, 0, -0.108))
add(bpy.context.object, LEATHER, 0.004)
for o in list(scene.objects):
    if o.type == 'MESH':
        o.matrix_world = Matrix.Rotation(math.radians(32), 4, 'Y') @ o.matrix_world
shoot('hand', 320, 320, 0.29, at=(-0.4, -3, 0.5))
