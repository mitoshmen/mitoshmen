"""Картинки органов управления для экрана телефона: руль, педали, ручник. Рендер в Cycles.
Запуск: python tools/render_controls.py [wheel gas brake hand] [--to папка]"""
import math
import sys
from pathlib import Path

import bpy
from mathutils import Matrix, Vector

args = sys.argv[1:]
OUT = Path(args[args.index('--to') + 1]) if '--to' in args else Path(__file__).resolve().parent.parent / 'public' / 'img' / 'controls'
WANT = [a for a in args if a in ('wheel', 'gas', 'brake', 'hand')] or ['wheel', 'gas', 'brake', 'hand']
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
nt.nodes['Background'].inputs['Strength'].default_value = 0.6


def lamp(energy, at, wide, tall, color=(1, 1, 1)):
    o = bpy.data.objects.new('l', bpy.data.lights.new('l', 'AREA'))
    o.data.energy, o.data.shape, o.data.size, o.data.size_y, o.data.color = energy, 'RECTANGLE', wide, tall, color
    o.location = at
    o.rotation_euler = (-Vector(at)).to_track_quat('-Z', 'Y').to_euler()
    scene.collection.objects.link(o)


lamp(27, (-0.5, -0.9, 1.2), 1.0, 0.35)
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


ALU = grain(material('alu', (0.74, 0.76, 0.8), 0.27, 1), 'noise', 90, 0.12, (1, 1, 26))
CHROME = material('chrome', (0.86, 0.88, 0.92), 0.08, 1)
BLACK = material('black', (0.016, 0.017, 0.02), 0.22, 0.2, 0.6)
CARBON = material('carbon', (0.035, 0.037, 0.043), 0.3, 0.5, 0.8)
LEATHER = grain(material('leather', (0.026, 0.026, 0.029), 0.48), 'voronoi', 420, 0.35)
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


# ---------- руль: срезанный снизу, хват под большие пальцы, метка «прямо» ----------
def wheel():
    R, N = 0.176, 240
    ring = []
    for i in range(N):
        a = math.tau * i / N + math.pi / 2
        ring.append([R * math.cos(a) * 1.02, max(R * math.sin(a), -0.142)])
    for _ in range(26):  # срез переходит в дугу мягко
        ring = [[(ring[i - 1][k] + ring[i][k] * 2 + ring[(i + 1) % N][k]) / 4 for k in (0, 1)] for i in range(N)]
    angle = [math.degrees(math.atan2(z, abs(x))) for x, z in ring]
    grip = lambda d, at, w: math.exp(-((d - at) / w) ** 2)
    thick = lambda i: 0.0158 + 0.0034 * grip(angle[i], 27, 11) + 0.0016 * grip(angle[i], -26, 14) - 0.0012 * grip(angle[i], 6, 8)
    path = [(x, 0, z) for x, z in ring]
    part = lambda keep: [i for i in range(N) if keep(angle[i])]
    sweep(path, thick, SUEDE, squash=1.12)
    for side in (-1, 1):  # по бокам гладкая кожа, на стыках — кант
        run = sorted((i for i in part(lambda d: -34 < d < 47) if path[i][0] * side > 0), key=lambda i: path[i][2])
        sweep([path[i] for i in run], lambda k, run=run: thick(run[k]) + 0.0006, LEATHER, False, squash=1.12)
        for k in (0, len(run) - 1):
            j = run[k]
            sweep([path[(j + d) % N] for d in ((-1, 0, 1) if side < 0 else (1, 0, -1))], lambda _, j=j: thick(j) + 0.0012, RED, False, squash=1.12)
    top = [i for i in range(N) if abs(path[i][0]) < 0.0085 and path[i][2] > 0]
    top.sort(key=lambda i: path[i][0])
    sweep([path[i] for i in top], lambda k: thick(top[k]) + 0.0009, AMBER, False, squash=1.12)
    # строчка по внутренней стороне
    for i in range(0, N, 2):
        x, _, z = path[i]
        q = 1 - (thick(i) * 0.93) / math.hypot(x, z)
        o = disc(RED, 0.0011, -0.0095, -0.006, x * q, z * q, 0.0003, 8)
    # спицы: алюминий с окнами, на них клавиши
    spoke = soft([(0.03, 0.03), (0.105, 0.024), (0.168, 0.02), (0.168, -0.017), (0.112, -0.03), (0.05, -0.044)], 0.012)
    pad = soft([(0.078, 0.0165), (0.14, 0.0125), (0.14, -0.0125), (0.098, -0.021), (0.078, -0.023)], 0.007)
    for f in (lambda p: p, flip):
        slab(f(spoke), -0.007, 0.01, ALU, 0.0035)
        slab(f(pad), -0.0095, 0.0, BLACK, 0.0016)
        for x, z in ((0.093, 0.0055), (0.112, 0.004), (0.129, 0.0025), (0.093, -0.0115), (0.112, -0.0105)):
            slab(f(soft([(x - 0.0072, z + 0.0052), (x + 0.0072, z + 0.0046), (x + 0.0072, z - 0.0046), (x - 0.0072, z - 0.0052)], 0.0024, 4)), -0.0118, -0.008, RUBBER, 0.0009)
            slab(f([(x - 0.0032, z + 0.0008), (x + 0.0032, z + 0.0008), (x + 0.0032, z - 0.0008), (x - 0.0032, z - 0.0008)]), -0.0121, -0.0115, LIGHT, 0)
        slab(f(soft([(0.07, 0.046), (0.128, 0.052), (0.138, 0.036), (0.128, 0.018), (0.07, 0.022)], 0.008)), 0.017, 0.021, CARBON, 0.001)  # лепесток
        leg = soft([(0.013, -0.04), (0.032, -0.04), (0.038, -0.138), (0.0185, -0.138)], 0.004)
        slab(f(leg), -0.005, 0.009, ALU, 0.0032)
    slab(soft([(-0.016, -0.05), (0.016, -0.05), (0.0205, -0.132), (-0.0205, -0.132)], 0.004), 0.001, 0.008, BLACK, 0.002)
    slab(soft([(-0.006, -0.112), (0.006, -0.112), (0.0066, -0.126), (-0.0066, -0.126)], 0.003), -0.002, 0.004, RED, 0.001)
    # подушка: мягкий щит, кант и свой знак
    shield = [(-0.05, 0.05), (0.05, 0.05), (0.064, 0.018), (0.046, -0.044), (0.022, -0.058), (-0.022, -0.058), (-0.046, -0.044), (-0.064, 0.018)]
    slab(soft([(x * 1.07, z * 1.07) for x, z in shield], 0.02), -0.012, 0.006, CHROME, 0.003)
    slab(soft(shield, 0.02), -0.021, 0.0, LEATHER, 0.011, 8)
    disc(CHROME, 0.0165, -0.0232, -0.018, 0, 0.004, 0.0014)
    disc(BLACK, 0.0138, -0.0238, -0.02, 0, 0.004, 0.0008)
    for r, z in ((0.0088, 0.0048),):  # Q: кольцо и хвостик
        sweep([(r * math.cos(math.tau * i / 40), -0.0242, z + r * math.sin(math.tau * i / 40)) for i in range(40)], lambda _: 0.0016, AMBER, sides=10)
    slab([(0.0028, 0.001), (0.0056, 0.001), (0.0112, -0.0068), (0.0082, -0.0068)], -0.0256, -0.0236, AMBER, 0.0004)
    shoot('wheel', 640, 640, 0.396)


# ---------- педали: шлифованный алюминий с резиной ----------
def plate(w, h, top, r):
    return soft([(-w * top / 2, h / 2), (w * top / 2, h / 2), (w / 2, -h / 2), (-w / 2, -h / 2)], r)


def gas():
    slab(plate(0.122, 0.246, 0.8, 0.026), 0.002, 0.016, BLACK, 0.005)
    slab(plate(0.108, 0.232, 0.8, 0.021), -0.004, 0.006, ALU, 0.0036)
    for i in range(6):  # шевроны вверх: газ
        z, w = 0.084 - i * 0.0335, 0.031 + i * 0.0022
        slab(soft([(-w, z - 0.0095), (0, z + 0.0075), (w, z - 0.0095), (w, z - 0.0205), (0, z - 0.0035), (-w, z - 0.0205)], 0.0035, 5), -0.0095, 0, RUBBER, 0.0022)
    slab(soft([(-0.014, 0.106), (0.014, 0.106), (0.0135, 0.1012), (-0.0135, 0.1012)], 0.002), -0.0062, 0, AMBER, 0.0006)
    shoot('gas', 300, 600, 0.258, at=(-0.3, -3, 0.42))


def brake():
    slab(plate(0.21, 0.158, 0.92, 0.03), 0.002, 0.016, BLACK, 0.005)
    slab(plate(0.196, 0.144, 0.92, 0.025), -0.004, 0.006, ALU, 0.0036)
    for i in range(4):
        z, w = 0.045 - i * 0.0305, 0.066 + i * 0.0022
        slab(soft([(-w, z + 0.0085), (w, z + 0.0085), (w + 0.001, z - 0.0085), (-w - 0.001, z - 0.0085)], 0.0084, 6), -0.0095, 0, RUBBER, 0.0024)
        for x in (-0.6, 0.6):
            disc(ALU, 0.0034, -0.0112, -0.006, x * w, z, 0.0008, 24)
    slab(soft([(-0.02, 0.0655), (0.02, 0.0655), (0.02, 0.0612), (-0.02, 0.0612)], 0.002), -0.0062, 0, RED, 0.0006)
    shoot('brake', 440, 340, 0.224, at=(-0.3, -3, 0.42))


# ---------- ручник: кожа, строчка, красная кнопка ----------
def hand():
    turn = Matrix.Rotation(math.radians(32), 4, 'Y')
    def spin(mat, profile, sides=48):
        me = bpy.data.meshes.new('spin')
        me.from_pydata([(r * math.cos(math.tau * k / sides), r * math.sin(math.tau * k / sides), z) for r, z in profile for k in range(sides)], [],
                       [(i * sides + k, i * sides + (k + 1) % sides, (i + 1) * sides + (k + 1) % sides, (i + 1) * sides + k) for i in range(len(profile) - 1) for k in range(sides)] + [tuple(range((len(profile) - 1) * sides, len(profile) * sides))])
        link(me, mat).matrix_world = turn
    spin(LEATHER, [(0.0165, -0.05), (0.02, -0.044), (0.0215, -0.02), (0.02, 0.01), (0.0225, 0.045), (0.0235, 0.08), (0.021, 0.1), (0.018, 0.104)])
    spin(CHROME, [(0.02, 0.1), (0.0205, 0.104), (0.0185, 0.11), (0.013, 0.112)])
    spin(RED, [(0.0118, 0.11), (0.0118, 0.121), (0.0095, 0.1245), (0.0, 0.125)])
    spin(CHROME, [(0.018, -0.056), (0.0212, -0.054), (0.0212, -0.048), (0.018, -0.046)])
    spin(ALU, [(0.0115, -0.095), (0.0115, -0.052), (0.01, -0.05)])
    spin(LEATHER, [(0.06, -0.135), (0.054, -0.126), (0.05, -0.124), (0.041, -0.112), (0.036, -0.111), (0.027, -0.098), (0.022, -0.097), (0.0145, -0.084), (0.012, -0.083)])
    shoot('hand', 320, 320, 0.29, at=(-0.4, -3, 0.5))


for name in WANT:
    globals()[name]()
