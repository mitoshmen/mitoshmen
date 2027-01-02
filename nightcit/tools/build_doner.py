"""Картинки для работы в дөнерной: прилавок с вертелом, лаваш, начинка слоями, лотки и готовый дөнер. python tools/build_doner.py папка [имена] (нужен bpy).
Слои сняты одной камерой сверху на прозрачном фоне: в игре они ложатся друг на друга."""
import math
import random
import sys
from pathlib import Path

import bpy
import bmesh
from mathutils import Vector

sys.path.insert(0, str(Path(__file__).parent))
from kit3d import MATS, PARTS, lathe, mat, obj_from, rbox, srgb, tube  # noqa: E402

out = Path(sys.argv[1]).resolve()
FILL = ['meat', 'tomato', 'cucumber', 'cabbage', 'onion', 'fries', 'white', 'red']
names = sys.argv[2:] or ['stand', 'lavash', 'roll', *FILL, *(f'tray-{k}' for k in FILL)]


def rich(name, a, b, scale, rough=0.5, bump=0.25, wet=0.0, detail=6, metal=0.0):
    """Съедобный материал: два цвета пятнами, лёгкая неровность и влажный блеск."""
    mat(name, a, rough, metal)
    nt = MATS[name].node_tree
    p = nt.nodes['Principled BSDF']
    at, noise, ramp, lump = nt.nodes.new('ShaderNodeTexCoord'), nt.nodes.new('ShaderNodeTexNoise'), nt.nodes.new('ShaderNodeValToRGB'), nt.nodes.new('ShaderNodeBump')
    noise.inputs['Scale'].default_value, noise.inputs['Detail'].default_value = scale, detail
    ramp.color_ramp.elements[0].position, ramp.color_ramp.elements[1].position = 0.38, 0.64
    ramp.color_ramp.elements[0].color, ramp.color_ramp.elements[1].color = (*srgb(a), 1), (*srgb(b), 1)
    nt.links.new(at.outputs['Object'], noise.inputs['Vector'])
    nt.links.new(noise.outputs['Fac'], ramp.inputs[0])
    nt.links.new(ramp.outputs[0], p.inputs['Base Color'])
    nt.links.new(noise.outputs['Fac'], lump.inputs['Height'])
    lump.inputs['Strength'].default_value, lump.inputs['Distance'].default_value = bump, 0.02
    nt.links.new(lump.outputs[0], p.inputs['Normal'])
    p.inputs['Coat Weight'].default_value, p.inputs['Coat Roughness'].default_value = wet, 0.15


rich('lavash', (236, 206, 156), (196, 132, 70), 7, 0.75, 0.5)
rich('meat_a', (126, 62, 30), (74, 32, 16), 16, 0.45, 0.6, 0.35)
rich('meat_b', (168, 98, 54), (110, 54, 28), 14, 0.45, 0.6, 0.35)
rich('skin_red', (196, 24, 16), (170, 14, 10), 5, 0.25, 0.1, 0.8)
rich('flesh_red', (226, 74, 50), (240, 128, 92), 11, 0.3, 0.3, 0.7)
rich('skin_green', (38, 88, 34), (24, 62, 24), 20, 0.35, 0.3, 0.5)
rich('flesh_green', (206, 226, 158), (226, 238, 190), 9, 0.3, 0.2, 0.7)
rich('leaf', (222, 234, 190), (168, 204, 120), 6, 0.45, 0.3, 0.3)
rich('leaf_red', (132, 42, 96), (196, 130, 176), 7, 0.45, 0.3, 0.3)
rich('onion', (238, 226, 236), (186, 110, 160), 5, 0.3, 0.1, 0.5)
rich('fry', (240, 190, 84), (212, 142, 48), 12, 0.5, 0.35, 0.2)
rich('garlic', (250, 246, 232), (240, 234, 214), 9, 0.25, 0.1, 0.8)
rich('hot', (196, 40, 14), (150, 22, 8), 13, 0.25, 0.15, 0.9)
rich('steel', (186, 190, 196), (168, 172, 178), 40, 0.28, 0.04, 0, 2, 0.95)
rich('board', (176, 118, 66), (142, 88, 46), 3, 0.55, 0.15)
rich('tile', (234, 236, 234), (226, 228, 226), 2, 0.18, 0.03, 0.4)
rich('paper', (246, 244, 238), (236, 232, 222), 4, 0.8, 0.2)
mat('grout', (150, 152, 152), 0.9)
mat('black', (24, 25, 28), 0.5)
mat('heat', (255, 92, 24), 0.4, 0, 11)
mat('lamp', (255, 224, 180), 0.4, 0, 16)
mat('teal', (20, 92, 84), 0.5)


def chip(material, at, size, turn=(0, 0, 0), bend=0.0):
    """Ломтик: тонкая гнутая пластинка с рваным краем."""
    bm = bmesh.new()
    w, h, t = size
    grid = [[None] * 6 for _ in range(9)]
    for i in range(9):
        for j in range(6):
            u, v = i / 8 * 2 - 1, j / 5 * 2 - 1
            edge = 1 - 0.18 * random.random() * (i in (0, 8) or j in (0, 5))
            grid[i][j] = bm.verts.new((u * w * edge * (1 - 0.18 * v * v), v * h * edge * (1 - 0.25 * u * u), bend * u * u * w + random.uniform(-t, t) * 0.35))
    for i in range(8):
        for j in range(5):
            bm.faces.new((grid[i][j], grid[i + 1][j], grid[i + 1][j + 1], grid[i][j + 1]))
    o = obj_from(bm, material)
    s = o.modifiers.new('s', 'SOLIDIFY')
    s.thickness = t
    b = o.modifiers.new('b', 'SUBSURF')
    b.levels = b.render_levels = 1
    o.location, o.rotation_euler = at, turn
    return o


R = random.uniform


def spread(n, w, h, z):
    """Точки россыпью: середина выше краёв."""
    for i in range(n):
        x, y = R(-w, w), R(-h, h) * (1 - 0.15 * random.random())
        yield x, y, z + 0.1 * (1 - (x / w) ** 2 * 0.6) * (1 - (y / h) ** 2) * i / n


def food(kind, w=0.72, h=0.24, z=0.03, dense=1.0):
    k = lambda n: int(n * dense)
    turn = lambda a=0.35: (R(-a, a), R(-a, a), R(0, 6.28))
    if kind == 'meat':
        for i, p in enumerate(spread(k(70), w, h, z)):
            chip(random.choice(('meat_a', 'meat_b')), p, (R(0.1, 0.19), R(0.035, 0.06), 0.014), turn(0.45), R(-0.25, 0.35))
    elif kind in ('tomato', 'cucumber'):
        skin, flesh, r = (('skin_red', 'flesh_red', 0.125), ('skin_green', 'flesh_green', 0.1))[kind == 'cucumber']
        for p in spread(k(20), w, h * 0.85, z):
            a = turn(0.32)
            lathe(skin, [(0, 0), (r, 0), (r * 1.02, 0.011), (r, 0.022), (r * 0.9, 0.0225), (0, 0.0225)], (0, 0, 0), 30)
            o = PARTS[-1]
            lathe(flesh, [(0, 0.0228), (r * 0.9, 0.0228), (r * 0.9, 0.0235), (0, 0.024)], (0, 0, 0), 30)
            for q in (o, PARTS[-1]):
                q.location, q.rotation_euler = p, a
            if kind == 'tomato':  # дольки внутри
                for s in range(5):
                    b = s / 5 * 6.28 + R(0, 0.3)
                    lathe('skin_red', [(0, 0.0245), (0.027, 0.0245), (0.024, 0.0265), (0, 0.027)], (0, 0, 0), 12)
                    q = PARTS[-1]
                    for v in q.data.vertices:
                        v.co += Vector((math.cos(b) * r * 0.55, math.sin(b) * r * 0.55, 0))
                    q.location, q.rotation_euler = p, a
    elif kind == 'cabbage':
        for p in spread(k(150), w, h, z):
            a, n, c = R(0, 6.28), R(0.1, 0.2), R(-0.8, 0.8)
            tube('leaf_red' if random.random() < 0.22 else 'leaf', [(p[0] + math.cos(a + c * (t - 0.5)) * n * (t - 0.5) * 2, p[1] + math.sin(a + c * (t - 0.5)) * n * (t - 0.5), p[2] + 0.02 * math.sin(t * 3.1)) for t in (0, 0.25, 0.5, 0.75, 1)], R(0.007, 0.012), 6, 3)
    elif kind == 'onion':
        for p in spread(k(34), w, h * 0.8, z):
            r, a, x, y = R(0.05, 0.12), R(0, 6.28), R(-0.3, 0.3), R(-0.3, 0.3)
            span = R(3.4, 6.1)
            tube('onion', [(p[0] + math.cos(a + span * t) * r, p[1] + math.sin(a + span * t) * r, p[2] + 0.02 + math.cos(a + span * t) * r * x + math.sin(a + span * t) * r * y) for t in (i / 12 for i in range(13))], 0.0085, 7, 2)
    elif kind == 'fries':
        for p in spread(k(46), w, h * 0.7, z):
            o = rbox('fry', (R(0.24, 0.42), 0.042, 0.042), (0, 0, 0), 0.008, 2)
            o.location, o.rotation_euler = p, (R(-0.2, 0.2), R(-0.14, 0.14), R(-0.7, 0.7))
    else:
        m = {'white': 'garlic', 'red': 'hot'}[kind]
        side = 1 if kind == 'white' else -1
        tube(m, [(-w * 1.02 + i * w * 2.04 / 40, side * (0.05 + math.sin(i * 1.05) * h * 0.62), z + 0.035 + 0.01 * math.sin(i * 2.3)) for i in range(41)], 0.026, 10, 4)
        for i in range(9):
            lathe(m, [(0, 0), (0.03, 0.004), (0.022, 0.018), (0, 0.022)], (R(-w, w), R(-h, h), z + 0.02), 12)


def lavash():
    bm = bmesh.new()
    n, rows = 72, 16
    rings = [[bm.verts.new((math.cos(a) * r * 1.02, math.sin(a) * r * 0.94, 0.012 * math.sin(a * 5 + k) * (k / rows) ** 2 + 0.008 * math.sin(a * 11 + k * 2) * (k / rows) ** 3)) for a in (i / n * 6.2832 for i in range(n)) for r in [k / rows * (1 + 0.012 * math.sin(a * 7) + 0.01 * math.sin(a * 13))]] for k in range(1, rows + 1)]
    mid = bm.verts.new((0, 0, 0))
    for i in range(n):
        bm.faces.new((mid, rings[0][i], rings[0][(i + 1) % n]))
        for a, b in zip(rings, rings[1:]):
            bm.faces.new((a[i], b[i], b[(i + 1) % n], a[(i + 1) % n]))
    o = obj_from(bm, 'lavash')
    o.modifiers.new('s', 'SOLIDIFY').thickness = 0.02


def roll():
    """Готовый дөнер: рулет в бумаге, с торца видна начинка."""
    lathe('lavash', [(0.02, -0.55), (0.2, -0.56), (0.235, -0.4), (0.24, 0.3), (0.225, 0.56), (0.2, 0.575), (0.19, 0.53), (0.0, 0.5)], (0, 0, 0), 40, 0.05, 5)
    o = PARTS[-1]
    lathe('paper', [(0.0, -0.66), (0.2, -0.64), (0.25, -0.5), (0.262, 0.0), (0.266, 0.12), (0.258, 0.125), (0.25, 0.0)], (0, 0, 0), 40)
    lathe('teal', [(0.2635, -0.2), (0.268, -0.18), (0.27, -0.06), (0.266, -0.04)], (0, 0, 0), 40)
    for q in PARTS[-3:]:
        q.rotation_euler = (0, math.radians(90), 0)
        q.location = (0, 0, 0.26)
    for i in range(46):
        a, r = R(0, 6.28), R(0, 0.17)
        p = (0.53 + R(0, 0.06), math.cos(a) * r, 0.26 + math.sin(a) * r)
        m = random.choice(('meat_a', 'meat_b', 'meat_b', 'leaf', 'flesh_red', 'leaf_red', 'fry', 'garlic'))
        chip(m, p, (R(0.03, 0.07), R(0.02, 0.035), 0.012), (R(0, 3), R(0, 3), R(0, 3)), R(-0.3, 0.3))


def tray(kind):
    w, d, h = 0.62, 0.46, 0.2
    for s in (-1, 1):
        rbox('steel', (w * 2 + 0.06, 0.03, h), (0, s * d, h / 2), 0.012, 2)
        rbox('steel', (0.03, d * 2 - 0.04, h), (s * w, 0, h / 2), 0.012, 2)
        rbox('steel', (w * 2 + 0.18, 0.07, 0.018), (0, s * (d + 0.03), h), 0.008, 2)
        rbox('steel', (0.07, d * 2 - 0.02, 0.018), (s * (w + 0.03), 0, h), 0.008, 2)
    if kind in ('white', 'red'):
        m = {'white': 'garlic', 'red': 'hot'}[kind]
        rbox(m, (w * 2, d * 2, 0.1), (0, 0, h - 0.08), 0.01, 1)
        tube(m, [(math.cos(i * 0.42) * (0.4 - i * 0.0085), math.sin(i * 0.42) * (0.3 - i * 0.0065), h - 0.035) for i in range(44)], 0.034, 10, 3)
        return
    rbox({'meat': 'meat_a', 'tomato': 'flesh_red', 'cucumber': 'flesh_green', 'cabbage': 'leaf', 'onion': 'onion', 'fries': 'fry'}[kind], (w * 2, d * 2, 0.1), (0, 0, h - 0.11), 0.01, 1)
    food(kind, w * 0.84, d * 0.82, h - 0.04, 2.3)


def stand():
    for i in range(20):  # плитка за прилавком
        for j in range(12):
            rbox('tile', (0.29, 0.02, 0.145), (-2.85 + i * 0.3 + (j % 2) * 0.15, 1.2, 0.2 + j * 0.155), 0.006, 2)
    rbox('grout', (7, 0.02, 2), (0, 1.215, 1.2), 0.001)
    rbox('steel', (7, 1.9, 0.06), (0, 0.25, 0.0), 0.012, 2)
    rbox('steel', (7, 0.03, 0.14), (0, 1.17, 0.07), 0.008, 2)
    rbox('board', (1.9, 1.2, 0.05), (0.15, -0.1, 0.055), 0.03, 4)
    # гриль: короб с раскалёнными панелями, вертел с мясом
    x, y = -1.5, 0.62
    rbox('steel', (0.95, 0.12, 1.35), (x, y + 0.34, 0.75), 0.03, 3)
    rbox('steel', (1.0, 0.75, 0.07), (x, y, 0.07), 0.03, 3)
    rbox('steel', (1.0, 0.75, 0.06), (x, y, 1.46), 0.03, 3)
    for i in range(4):
        rbox('black', (0.76, 0.03, 0.26), (x, y + 0.275, 0.29 + i * 0.3), 0.01, 2)
        for j in range(5):
            rbox('heat', (0.7, 0.012, 0.018), (x, y + 0.255, 0.2 + i * 0.3 + j * 0.045), 0.004, 1)
    lathe('steel', [(0.02, 0.1), (0.02, 1.44)], (x, y - 0.06, 0), 12)
    lathe('steel', [(0, 0.12), (0.34, 0.12), (0.34, 0.135), (0, 0.14)], (x, y - 0.06, 0), 40)
    prof = [(0.05, 0.16), (0.15, 0.17), (0.18, 0.3), (0.21, 0.5), (0.25, 0.75), (0.285, 1.0), (0.3, 1.18), (0.27, 1.27), (0.12, 1.31), (0, 1.31)]
    lathe('meat_a', prof, (x, y - 0.06, 0), 60, 0.045, 9)
    for i in range(330):  # слои мяса торчат краями
        t = random.random()
        z = 0.2 + t * 1.05
        r = next(a[0] + (b[0] - a[0]) * (z - a[1]) / (b[1] - a[1]) for a, b in zip(prof, prof[1:]) if a[1] <= z <= b[1])
        a = R(0, 6.28)
        o = chip(random.choice(('meat_a', 'meat_a', 'meat_b')), (x + math.cos(a) * r * 0.97, y - 0.06 + math.sin(a) * r * 0.97, z), (R(0.06, 0.12), R(0.03, 0.05), 0.016), (R(-0.25, 0.25), R(-0.2, 0.2), a + 1.57), R(-0.5, -0.1))
    lathe('skin_red', [(0, 1.31), (0.09, 1.32), (0.1, 1.37), (0.05, 1.42), (0, 1.42)], (x, y - 0.06, 0), 24)
    # нож, соусы, стопка лавашей
    rbox('black', (0.28, 0.05, 0.03), (1.62, -0.35, 0.06), 0.012, 3, (0, 0, 0.25))
    rbox('steel', (0.62, 0.07, 0.008), (1.19, -0.46, 0.09), 0.003, 1, (0, 0, 0.25))
    for i in range(7):
        lathe('lavash', [(0, 0), (0.46, 0), (0.47, 0.012), (0.45, 0.022), (0, 0.022)], (1.95 + R(-0.02, 0.02), 0.45 + R(-0.02, 0.02), 0.04 + i * 0.022), 48, 0.02, 7)
    for i, m in enumerate(('garlic', 'hot')):
        lathe(m, [(0, 0), (0.085, 0), (0.09, 0.02), (0.09, 0.26), (0.07, 0.3), (0.03, 0.31), (0.012, 0.42), (0, 0.42)], (1.15 + i * 0.24, 0.9, 0.03), 24)
    rbox('steel', (3.6, 0.3, 0.035), (0.9, 1.05, 1.18), 0.01, 2)
    for i in range(9):
        lathe('paper' if i % 3 else 'teal', [(0, 0), (0.055, 0), (0.07, 0.2), (0.066, 0.2), (0.05, 0.01)], (-0.5 + i * 0.3, 1.03, 1.2), 20)


sc = bpy.context.scene
sc.render.engine, sc.cycles.samples, sc.cycles.use_denoising = 'CYCLES', 40, True
sc.view_settings.view_transform = 'AgX'
sc.view_settings.look = 'AgX - Medium High Contrast'
world = sc.world = bpy.data.worlds.new('w')
world.use_nodes = True
world.node_tree.nodes['Background'].inputs[0].default_value = (0.9, 0.93, 1, 1)
cam = bpy.data.objects.new('c', bpy.data.cameras.new('c'))
sc.collection.objects.link(cam)
sc.camera = cam


def lamp(at, look, size, power, tint=(1, 0.95, 0.88)):
    o = bpy.data.objects.new('l', bpy.data.lights.new('l', 'AREA'))
    o.data.size, o.data.energy, o.data.color = size, power, tint
    o.location = at
    o.rotation_euler = (Vector(look) - Vector(at)).to_track_quat('-Z', 'Y').to_euler()
    sc.collection.objects.link(o)


for name in names:
    random.seed(sum(map(ord, name)))
    for o in [o for o in bpy.data.objects if o.type in ('MESH', 'LIGHT')]:
        bpy.data.objects.remove(o)
    PARTS.clear()
    sc.render.film_transparent = name != 'stand'
    sc.render.image_settings.color_mode = 'RGBA' if name != 'stand' else 'RGB'
    cam.data.type = 'PERSP'
    world.node_tree.nodes['Background'].inputs[1].default_value = 0.35
    if name == 'stand':
        stand()
        lamp((0.4, -1.4, 3.0), (0, 0.2, 0), 1.6, 95)
        lamp((-1.6, -0.9, 1.9), (-1.5, 0.6, 0.6), 0.7, 16, (1, 0.72, 0.45))
        sc.render.resolution_x, sc.render.resolution_y = 1600, 740
        cam.location, cam.data.lens, look = (0.1, -2.35, 2.55), 27, (0.05, -0.02, 0.2)
    else:
        if name.startswith('tray-'):
            tray(name[5:])
            sc.render.resolution_x, sc.render.resolution_y = 360, 280
            cam.location, cam.data.lens, look = (0, -1.5, 2.9), 76, (0, -0.01, 0.1)
        elif name == 'roll':
            roll()
            sc.render.resolution_x, sc.render.resolution_y = 900, 520
            cam.location, cam.data.lens, look = (0.75, -2.2, 1.9), 62, (0, 0, 0.24)
        else:
            lavash() if name == 'lavash' else food(name)
            sc.render.resolution_x, sc.render.resolution_y = 900, 640
            cam.location, cam.data.lens, look = (0, -1.9, 3.1), 50, (0, -0.02, 0)
        lamp((-1.4, -0.8, 2.6), (0, 0, 0), 1.3, 75)
        lamp((1.6, 1.0, 2.0), (0, 0, 0), 1.0, 28, (0.85, 0.92, 1))
    cam.rotation_euler = (Vector(look) - Vector(cam.location)).to_track_quat('-Z', 'Y').to_euler()
    sc.render.filepath = str(out / f'{name}.png')
    bpy.ops.render.render(write_still=True)
    print('готово', name, flush=True)
