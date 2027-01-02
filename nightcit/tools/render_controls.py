"""Картинки органов управления для экрана телефона: руль, педали, рычаг коробки. Рендер в Cycles.
Запуск: python tools/render_controls.py [wheel gas brake knob] [--to папка]"""
import math
import sys
from pathlib import Path

import bpy
from mathutils import Matrix, Vector

args = sys.argv[1:]
OUT = Path(args[args.index('--to') + 1]) if '--to' in args else Path(__file__).resolve().parent.parent / 'public' / 'img' / 'controls'
NAMES = ('wheel', 'gas', 'brake', 'knob')
WANT = [a for a in args if a in NAMES] or list(NAMES)
OUT.mkdir(parents=True, exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.engine = 'CYCLES'
scene.cycles.samples = 48
scene.cycles.use_denoising = True
scene.render.film_transparent = True
scene.view_settings.view_transform = 'Standard'
# студия: тёмный низ, светлый верх и полосы света — чтобы металлу было что отражать
world = scene.world = bpy.data.worlds.new('w')
world.use_nodes = True
nt = world.node_tree
geo, sep, ramp = nt.nodes.new('ShaderNodeNewGeometry'), nt.nodes.new('ShaderNodeSeparateXYZ'), nt.nodes.new('ShaderNodeValToRGB')
half = nt.nodes.new('ShaderNodeMapRange')
half.inputs['From Min'].default_value = -1
nt.links.new(geo.outputs['Incoming'], sep.inputs[0])
nt.links.new(sep.outputs['Z'], half.inputs['Value'])
nt.links.new(half.outputs[0], ramp.inputs[0])
nt.links.new(ramp.outputs[0], nt.nodes['Background'].inputs['Color'])
ramp.color_ramp.elements[0].color, ramp.color_ramp.elements[1].color = (0.9, 0.95, 1, 1), (0.05, 0.055, 0.07, 1)  # Incoming смотрит от неба
nt.nodes['Background'].inputs['Strength'].default_value = 0.5


def lamp(energy, at, wide, tall, color=(1, 1, 1)):
    o = bpy.data.objects.new('l', bpy.data.lights.new('l', 'AREA'))
    o.data.energy, o.data.shape, o.data.size, o.data.size_y, o.data.color = energy, 'RECTANGLE', wide, tall, color
    o.location = at
    o.rotation_euler = (-Vector(at)).to_track_quat('-Z', 'Y').to_euler()
    scene.collection.objects.link(o)


lamp(25, (-0.5, -1.0, 1.1), 1.1, 0.5)
lamp(6, (0.1, -1.6, 0.25), 1.4, 1.4)
lamp(14, (1.1, -0.6, 0.3), 0.18, 1.1, (0.8, 0.9, 1))
lamp(9, (-1.2, -0.4, -0.2), 0.14, 0.9, (1, 0.86, 0.7))
camera = bpy.data.objects.new('cam', bpy.data.cameras.new('cam'))
camera.data.type = 'ORTHO'
scene.collection.objects.link(camera)
scene.camera = camera


def material(name, color, rough, metal=0.0, coat=0.0, glow=0.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*color, 1)
    b.inputs['Roughness'].default_value, b.inputs['Metallic'].default_value, b.inputs['Coat Weight'].default_value = rough, metal, coat
    if glow:
        b.inputs['Emission Color'].default_value, b.inputs['Emission Strength'].default_value = (*color, 1), glow
    return m


def grain(m, kind, scale, strength, stretch=(1, 1, 1)):
    """Рельеф поверхности: кожа, перфорация, шлифовка."""
    t = m.node_tree
    tex = t.nodes.new('ShaderNodeTexVoronoi' if kind == 'voronoi' else 'ShaderNodeTexNoise')
    pos, mapping, bump = t.nodes.new('ShaderNodeTexCoord'), t.nodes.new('ShaderNodeMapping'), t.nodes.new('ShaderNodeBump')
    mapping.inputs['Scale'].default_value = stretch
    tex.inputs['Scale'].default_value = scale
    bump.inputs['Strength'].default_value, bump.inputs['Distance'].default_value = strength, 0.001
    t.links.new(pos.outputs['Object'], mapping.inputs[0])
    t.links.new(mapping.outputs[0], tex.inputs['Vector'])
    t.links.new(tex.outputs[0], bump.inputs['Height'])
    t.links.new(bump.outputs[0], t.nodes['Principled BSDF'].inputs['Normal'])
    return m


ALU = grain(material('alu', (0.9, 0.91, 0.93), 0.3, 1), 'noise', 90, 0.12, (1, 1, 26))
CHROME = material('chrome', (0.86, 0.88, 0.92), 0.08, 1)
BLACK = material('black', (0.016, 0.017, 0.02), 0.22, 0.2, 0.6)
CARBON = material('carbon', (0.035, 0.037, 0.043), 0.3, 0.5, 0.8)
LEATHER = grain(material('leather', (0.026, 0.026, 0.029), 0.48), 'voronoi', 420, 0.35)
HOLES = grain(material('holes', (0.02, 0.02, 0.022), 0.4), 'voronoi', 620, 0.5)
THREAD = material('thread', (0.62, 0.63, 0.66), 0.7)
SUEDE = grain(material('suede', (0.045, 0.045, 0.05), 0.95), 'noise', 900, 0.4)
RUBBER = material('rubber', (0.014, 0.014, 0.016), 0.6)
RED = material('red', (0.62, 0.02, 0.025), 0.35, 0.1, 0.5)
AMBER = material('amber', (1.0, 0.42, 0.03), 0.4, 0, 0.3, 0.35)
LIGHT = material('light', (0.85, 0.92, 1), 0.4, 0, 0, 1.6)


def link(mesh, mat, bevel=0.0, seg=4, smooth=True):
    o = bpy.data.objects.new('m', mesh)
    scene.collection.objects.link(o)
    mesh.materials.append(mat)
    if bevel:
        mod = o.modifiers.new('b', 'BEVEL')
        mod.width, mod.segments, mod.harden_normals = bevel, seg, True
    for f in mesh.polygons:
        f.use_smooth = smooth
    return o


def slab(outline, front, back, mat, bevel=0.003, seg=4):
    """Пластина лицом к камере (−Y): front и back — где её лицо и спина."""
    n, me = len(outline), bpy.data.meshes.new('slab')
    me.from_pydata([(x, front, z) for x, z in outline] + [(x, back, z) for x, z in outline], [], [tuple(range(n)), tuple(range(2 * n - 1, n - 1, -1)), *((i, i + n, (i + 1) % n + n, (i + 1) % n) for i in range(n))])
    me.update()
    return link(me, mat, bevel, seg)


def soft(points, r, k=7):
    """Скруглить углы ломаной радиусом r."""
    out, n = [], len(points)
    for i, p in enumerate(points):
        p, a, b = Vector(p), Vector(points[i - 1]), Vector(points[(i + 1) % n])
        q = min(r, (a - p).length / 2.05, (b - p).length / 2.05)
        a, b = p + (a - p).normalized() * q, p + (b - p).normalized() * q
        out += [tuple(a.lerp(p, t / k).lerp(p.lerp(b, t / k), t / k)) for t in range(k + 1)]
    return out


def flip(points):
    return [(-x, z) for x, z in reversed(points)]


def sweep(path, radius, mat, closed=True, sides=28, squash=1.0):
    """Труба вдоль пути в плоскости XZ; radius(i) — толщина."""
    n, verts, faces = len(path), [], []
    for i, (x, y, z) in enumerate(path):
        a, b = path[i - 1 if closed or i else 0], path[(i + 1) % n if closed or i < n - 1 else n - 1]
        t = Vector((b[0] - a[0], 0, b[2] - a[2])).normalized()
        out, r = Vector((t.z, 0, -t.x)), radius(i)
        for k in range(sides):
            c, s = math.cos(math.tau * k / sides), math.sin(math.tau * k / sides)
            verts.append((x + out.x * c * r, y + s * r * squash, z + out.z * c * r))
    for i in range(n if closed else n - 1):
        for k in range(sides):
            faces.append((i * sides + k, i * sides + (k + 1) % sides, (i + 1) % n * sides + (k + 1) % sides, (i + 1) % n * sides + k))
    me = bpy.data.meshes.new('sweep')
    me.from_pydata(verts, [], faces)
    me.update()
    o = link(me, mat)
    bpy.context.view_layer.objects.active = o
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.mesh.normals_make_consistent()
    bpy.ops.object.mode_set(mode='OBJECT')
    return o


def disc(mat, r, front, back, x=0, z=0, bevel=0.002, sides=48):
    return slab([(x + r * math.cos(math.tau * i / sides), z + r * math.sin(math.tau * i / sides)) for i in range(sides)], front, back, mat, bevel)


def shoot(name, w, h, scale, at=(0, -3, 0)):
    scene.render.resolution_x, scene.render.resolution_y = w, h
    camera.data.ortho_scale = scale
    camera.location = at
    camera.rotation_euler = (-Vector(at)).to_track_quat('-Z', 'Y').to_euler()
    scene.render.image_settings.file_format = 'WEBP'
    scene.render.image_settings.color_mode = 'RGBA'
    scene.render.image_settings.quality = 88
    scene.render.filepath = str(OUT / f'{name}.webp')
    bpy.ops.render.render(write_still=True)
    for o in [o for o in scene.objects if o.type == 'MESH']:
        bpy.data.objects.remove(o)


# ---------- руль: круглый, тонкий, чёрная кожа с белой строчкой, три тонкие спицы ----------
def wheel():
    R, N = 0.18, 300
    ring = [(R * math.cos(math.tau * i / N + math.pi / 2), 0, R * math.sin(math.tau * i / N + math.pi / 2)) for i in range(N)]
    angle = [math.degrees(math.atan2(z, abs(x))) for x, _, z in ring]
    grip = lambda d, at, w: math.exp(-((d - at) / w) ** 2)
    thick = lambda i: 0.0142 + 0.0026 * grip(angle[i], 24, 9) + 0.0012 * grip(angle[i], -24, 12)
    sweep(ring, thick, LEATHER, squash=1.1)
    for side in (-1, 1):  # хват «без десяти два»: гладкая перфорированная кожа, по краям — шов
        run = sorted((i for i in range(N) if -30 < angle[i] < 42 and ring[i][0] * side > 0), key=lambda i: ring[i][2])
        sweep([ring[i] for i in run], lambda k, run=run: thick(run[k]) + 0.0005, HOLES, False, squash=1.1)
        for k in (0, len(run) - 1):
            j = run[k]
            sweep([ring[(j + d) % N] for d in ((-1, 0, 1) if side < 0 else (1, 0, -1))], lambda _, j=j: thick(j) + 0.0007, BLACK, False, squash=1.1)
    for i in range(0, N, 3):  # строчка: короткие светлые стежки по внутренней стороне
        x, _, z = ring[i]
        q = 1 - thick(i) * 0.8 / R
        tx, tz, l = -z / R, x / R, 0.0013
        x, z = x * q, z * q
        slab([(x - tx * l - x / R * 0.0005, z - tz * l - z / R * 0.0005), (x + tx * l - x / R * 0.0005, z + tz * l - z / R * 0.0005), (x + tx * l + x / R * 0.0005, z + tz * l + z / R * 0.0005), (x - tx * l + x / R * 0.0005, z - tz * l + z / R * 0.0005)][::-1], -0.0128, -0.009, THREAD, 0)
    # спицы: чёрный лак, по нижнему краю — тонкая полоса алюминия
    spoke = soft([(0.03, 0.022), (0.1, 0.021), (0.171, 0.03), (0.171, -0.006), (0.118, -0.019), (0.04, -0.03)], 0.01)
    trim = soft([(0.046, -0.0255), (0.118, -0.0148), (0.171, -0.0015), (0.171, -0.0075), (0.118, -0.021), (0.046, -0.032)], 0.0025)
    for f in (lambda p: p, flip):
        slab(f(spoke), -0.006, 0.01, BLACK, 0.004, 6)
        slab(f(trim), -0.0095, 0.004, ALU, 0.0015)
        disc(RUBBER, 0.0125, -0.0088, 0, *((0.103 if f is not flip else -0.103), 0.0035), 0.0012)
        disc(ALU, 0.0052, -0.0102, 0, *((0.103 if f is not flip else -0.103), 0.0035), 0.0012)
        for z in (0.0085, -0.0015):  # значки на кнопках
            slab(f([(0.1015, z + 0.0035), (0.1045, z + 0.0035), (0.1045, z + 0.0028), (0.1015, z + 0.0028)]), -0.0092, -0.0085, LIGHT, 0)
        for z in (0.0135, 0.0035):
            slab(f(soft([(0.127, z + 0.0062), (0.152, z + 0.0085), (0.152, z + 0.0005), (0.127, z - 0.0018)], 0.002, 4)), -0.0084, -0.004, RUBBER, 0.001)
            slab(f([(0.136, z + 0.0034), (0.143, z + 0.0041), (0.143, z + 0.0031), (0.136, z + 0.0024)]), -0.0088, -0.0083, LIGHT, 0)
    leg = [(-0.03, -0.035), (0.03, -0.035), (0.019, -0.085), (0.021, -0.17), (-0.021, -0.17), (-0.019, -0.085)]
    slab(soft(leg, 0.008), -0.003, 0.009, ALU, 0.003)
    slab(soft([(-0.022, -0.045), (0.022, -0.045), (0.0125, -0.088), (0.0138, -0.158), (-0.0138, -0.158), (-0.0125, -0.088)], 0.006), -0.0058, 0.002, BLACK, 0.0022)
    # круглая подушка в тонком кольце
    disc(ALU, 0.054, -0.0125, 0.006, 0, 0, 0.0022, 96)
    disc(LEATHER, 0.0516, -0.0215, 0.0, 0, 0, 0.0105, 96)
    sweep([(0.0092 * math.cos(math.tau * i / 48), -0.0217, 0.001 + 0.0092 * math.sin(math.tau * i / 48)) for i in range(48)], lambda _: 0.00145, CHROME, sides=12)
    slab([(0.003, -0.003), (0.0058, -0.003), (0.0116, -0.0112), (0.0086, -0.0112)], -0.0232, -0.021, CHROME, 0.0004)
    shoot('wheel', 720, 720, 0.398)


# ---------- педали: гнутый светлый алюминий, резиновые шипы в гнёздах ----------
def bent(outline, mat, hollow, thickness, steps=24):
    """Пластина, выгнутая к ноге: середина ближе к камере, чем края."""
    zs = [z for _, z in outline]
    low, high = min(zs), max(zs)
    import bmesh
    bm = bmesh.new()
    face = bm.faces.new([bm.verts.new((x, 0, z)) for x, z in outline])
    for i in range(1, steps):
        z = low + (high - low) * i / steps
        bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=(0, 0, z), plane_no=(0, 0, 1))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    for v in bm.verts:
        k = (v.co.z - (low + high) / 2) / ((high - low) / 2)
        v.co.y = hollow(k)
    me = bpy.data.meshes.new('bent')
    bm.to_mesh(me)
    bm.free()
    o = link(me, mat)
    thick = o.modifiers.new('t', 'SOLIDIFY')
    thick.thickness, thick.offset = thickness, 0
    edge = o.modifiers.new('b', 'BEVEL')
    edge.width, edge.segments, edge.limit_method, edge.angle_limit = thickness * 0.42, 5, 'ANGLE', math.radians(50)
    return o


def studs(places, hollow, half):
    for x, z in places:
        y = hollow(z / half)
        disc(CHROME, 0.0082, y - 0.0062, y, x, z, 0.0012, 40)   # гнездо
        disc(RUBBER, 0.0068, y - 0.0118, y, x, z, 0.0026, 40)
        disc(RUBBER, 0.0034, y - 0.0124, y, x, z, 0.0008, 32)


def gas():
    arch = lambda k: 0.012 * k * k - 0.012
    bent(soft([(-0.041, 0.128), (0.045, 0.128), (0.056, 0.02), (0.05, -0.128), (-0.05, -0.128), (-0.05, 0.0)], 0.021, 12), BLACK, lambda k: arch(k) + 0.011, 0.008)
    bent(soft([(-0.036, 0.122), (0.04, 0.122), (0.05, 0.02), (0.045, -0.122), (-0.045, -0.122), (-0.044, 0.0)], 0.018, 12), ALU, arch, 0.007)
    rows = [0.094 - i * 0.0268 for i in range(8)]
    studs([(x + 0.0025 + (0.0015 if z > -0.02 else 0), z) for i, z in enumerate(rows) for x in ((-0.0235, 0, 0.0235) if i % 2 else (-0.0118, 0.0118))], arch, 0.122)
    shoot('gas', 300, 660, 0.272, at=(-0.35, -3, 0.5))


def brake():
    arch = lambda k: 0.007 * k * k - 0.012
    bent(soft([(-0.088, 0.07), (0.088, 0.07), (0.1, 0.0), (0.09, -0.07), (-0.09, -0.07), (-0.1, 0.0)], 0.024, 12), BLACK, lambda k: arch(k) + 0.011, 0.008)
    bent(soft([(-0.082, 0.064), (0.082, 0.064), (0.094, 0.0), (0.084, -0.064), (-0.084, -0.064), (-0.094, 0.0)], 0.02, 12), ALU, arch, 0.007)
    studs([(x, z) for i, z in enumerate((0.04, 0.0133, -0.0133, -0.04)) for x in ([-0.06, -0.036, -0.012, 0.012, 0.036, 0.06] if i % 2 == 0 else [-0.072, -0.048, -0.024, 0, 0.024, 0.048, 0.072])], arch, 0.064)
    shoot('brake', 480, 360, 0.212, at=(-0.35, -3, 0.5))


# ---------- головка рычага коробки: кожа, сверху пластина из алюминия, буква ложится поверх ----------
def knob():
    box = lambda s, r: soft([(-s, s), (s, s), (s, -s), (-s, -s)], r, 14)
    slab(box(0.05, 0.03), -0.004, 0.02, LEATHER, 0.012, 8)
    slab(box(0.0405, 0.0235), -0.0125, 0.0, CHROME, 0.003, 5)
    slab(box(0.0375, 0.0215), -0.0145, -0.002, ALU, 0.0014, 4)
    shoot('knob', 200, 200, 0.104, at=(-0.2, -3, 0.4))


for name in WANT:
    globals()[name]()
