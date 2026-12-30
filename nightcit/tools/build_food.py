"""Еда из меню БХБ и Event Bar. python tools/build_food.py food.glb [папка для картинок меню] — потом tools/pack_models.mjs и png → webp в public/img/menu.
Напитки для картинок берутся из public/models/props.glb."""
import math
import random
import sys
from pathlib import Path

import bpy
from mathutils import Vector

sys.path.insert(0, str(Path(__file__).parent))
from kit3d import PARTS, ball, finish, lathe, mat, rbox, tube  # noqa: E402

OUT = Path(sys.argv[1]).resolve()
random.seed(7)
R = random.uniform
TAU = math.tau
for name, color, rough in (
    ('plate', (244, 242, 236), 0.18), ('plate_dark', (42, 44, 48), 0.35), ('gold', (196, 150, 62), 0.3), ('board', (112, 70, 38), 0.6),
    ('dough', (236, 220, 188), 0.55), ('dough_dark', (212, 186, 140), 0.55), ('noodle', (240, 222, 168), 0.4), ('sheet', (238, 224, 190), 0.4),
    ('meat', (112, 58, 34), 0.45), ('meat_dark', (74, 36, 22), 0.5), ('horse', (138, 62, 48), 0.4), ('fat', (238, 214, 170), 0.35),
    ('rice', (240, 214, 140), 0.5), ('rice_light', (246, 232, 186), 0.5), ('carrot', (226, 112, 26), 0.5), ('pepper_red', (196, 30, 24), 0.25), ('pepper_green', (74, 134, 46), 0.3),
    ('herb', (52, 112, 38), 0.6), ('onion', (238, 230, 238), 0.25), ('onion_red', (150, 50, 96), 0.3), ('garlic', (240, 234, 218), 0.45), ('broth', (190, 84, 22), 0.08),
    ('bun', (196, 122, 52), 0.35), ('bun_in', (240, 214, 160), 0.7), ('seed', (246, 232, 196), 0.5), ('cheese', (246, 176, 36), 0.35), ('lettuce', (108, 166, 54), 0.45), ('tomato', (206, 44, 30), 0.2),
    ('fries', (240, 184, 72), 0.45), ('ketchup', (170, 20, 16), 0.15), ('cream', (250, 240, 214), 0.5), ('crust', (150, 94, 48), 0.8), ('berry', (150, 16, 44), 0.12), ('glaze', (176, 22, 40), 0.06),
    ('cup', (246, 246, 244), 0.15), ('coffee', (96, 56, 30), 0.3), ('foam', (240, 222, 196), 0.6), ('steel', (190, 194, 200), 0.25)):
    mat(name, color, rough, 1.0 if name in ('gold', 'steel') else 0.0)


def plate(r=0.13, material='plate', rim='gold', deep=0.0):
    lathe(material, [(0, 0), (r * 0.6, 0), (r * 0.66, 0.006), (r, 0.018 + deep), (r - 0.004, 0.022 + deep), (r * 0.7, 0.012), (0, 0.01)], seg=44)
    if rim:
        lathe(rim, [(r - 0.006, 0.0205 + deep), (r + 0.0006, 0.019 + deep), (r - 0.002, 0.0235 + deep)], seg=44, caps=False)


def leaf(x, y, z, k=1.0):
    for _ in range(3):
        ball('herb', 0.007 * k, (x + R(-0.007, 0.007), y + R(-0.007, 0.007), z), (1.3, 0.8, 0.25), 1, (R(-0.6, 0.6), R(-0.6, 0.6), R(0, 6)))


def scatter(n, r, fn):
    for i in range(n):
        a, d = i * 2.39996, r * math.sqrt((i + 0.5) / n)
        fn(math.cos(a) * d, math.sin(a) * d, 1 - (d / r) ** 2)


# ---------- манты: шесть мешочков с защипами, сметана ----------
plate(0.14)
for i in range(6):
    a = i / 6 * TAU
    x, y = (math.cos(a) * 0.075, math.sin(a) * 0.075) if i < 5 else (0, 0)
    if i < 5:
        a = i / 5 * TAU
        x, y = math.cos(a) * 0.078, math.sin(a) * 0.078
    lathe('dough', [(0.0, 0.0), (0.03, 0.002), (0.037, 0.014), (0.031, 0.028), (0.014, 0.038), (0.005, 0.041)], (x, y, 0.012), 30, 0.09, 9, (0, 0, a))
    for k in range(4):
        b = k * math.pi / 2 + a
        tube('dough_dark', [(x + math.cos(b) * 0.024, y + math.sin(b) * 0.024, 0.045), (x, y, 0.0545)], (0.0022, 0.0035), 6, 2)
    ball('dough', 0.0065, (x, y, 0.055), (1, 1, 0.7), 2)
    leaf(x + 0.012, y - 0.02, 0.044, 0.6)
for i in range(24):
    a = R(0, TAU)
    rbox('onion', (0.012, 0.0025, 0.002), (math.cos(a) * R(0.02, 0.1), math.sin(a) * R(0.02, 0.1), 0.0165), 0.0008, 1, (0, 0, R(0, 3)))
finish('food_manty')

# ---------- лағман: глубокая кесе, клубок лапши, мясо, перец ----------
lathe('plate', [(0, 0), (0.05, 0), (0.054, 0.01), (0.092, 0.05), (0.112, 0.072), (0.107, 0.073), (0.085, 0.05), (0.04, 0.012), (0, 0.012)], seg=44)
lathe('gold', [(0.1065, 0.0725), (0.1125, 0.071), (0.11, 0.0755)], seg=44, caps=False)
lathe('broth', [(0, 0.056), (0.093, 0.0558)], seg=44, caps=False)
for i in range(46):
    a, d = R(0, TAU), R(0.0, 0.05)
    pts = [(math.cos(a + k * 0.75) * (d + 0.026 * math.sin(k * 1.3 + i)), math.sin(a + k * 0.75) * (d + 0.026 * math.cos(k * 1.1 + i)), 0.057 + 0.02 * (1 - d / 0.07) + 0.006 * math.sin(k + i)) for k in range(6)]
    tube('noodle', pts, 0.0032, 6, 4)
for i in range(13):
    a, d = i * 2.4, 0.013 * math.sqrt(i)
    rbox('meat' if i % 3 else 'meat_dark', (0.022, 0.016, 0.011), (math.cos(a) * d, math.sin(a) * d, 0.087 - d * 0.25), 0.004, 2, (R(-0.4, 0.4), R(-0.4, 0.4), R(0, 3)))
for i in range(20):
    a, d = R(0, TAU), R(0.02, 0.07)
    tube(['pepper_red', 'pepper_green', 'carrot'][i % 3], [(math.cos(a) * d, math.sin(a) * d, 0.085 - d * 0.25), (math.cos(a) * d + R(-0.01, 0.01), math.sin(a) * d + 0.01, 0.089 - d * 0.25), (math.cos(a) * d + 0.017, math.sin(a) * d + 0.014, 0.083 - d * 0.25)], 0.0027, 6, 3)
for x, y in ((0.0, 0.0), (0.03, -0.02), (-0.035, 0.015)):
    leaf(x, y, 0.096 - abs(x) * 0.3)
finish('food_lagman')

# ---------- палау: горка риса, морковь, баранина, головка чеснока ----------
plate(0.145)
lathe('rice', [(0.105, 0.012), (0.096, 0.026), (0.07, 0.042), (0.035, 0.053), (0, 0.056)], seg=40, caps=False)
scatter(760 if len(sys.argv) > 2 else 230, 0.103,  # на картинке рис гуще, чем в игре
         lambda x, y, k: rbox('rice' if random.random() < 0.5 else 'rice_light', (0.0092, 0.0028, 0.0028), (x, y, 0.013 + 0.045 * k ** 0.8 + R(0, 0.003)), 0.0012, 1, (R(-0.5, 0.5), R(-0.5, 0.5), R(0, 3))))
scatter(70, 0.098, lambda x, y, k: rbox('carrot', (0.026, 0.0036, 0.0032), (x, y, 0.0165 + 0.045 * k ** 0.8), 0.001, 1, (R(-0.3, 0.3), R(-0.3, 0.3), R(0, 3))))
for i in range(7):
    a = i * 2.4
    rbox('meat' if i % 2 else 'meat_dark', (0.03, 0.024, 0.02), (math.cos(a) * 0.012 * i ** 0.6, math.sin(a) * 0.012 * i ** 0.6, 0.066 - i * 0.001), 0.007, 3, (R(-0.5, 0.5), R(-0.5, 0.5), R(0, 3)))
for k in range(8):
    b = k / 8 * TAU
    ball('garlic', 0.012, (0.06 + math.cos(b) * 0.008, -0.045 + math.sin(b) * 0.008, 0.05), (0.7, 0.7, 1.15), 2)
tube('garlic', [(0.06, -0.045, 0.058), (0.061, -0.046, 0.072)], (0.004, 0.002), 8, 2)
finish('food_plov')

# ---------- бешбармак: круглое блюдо, тонкие квадраты теста, конина, кольца лука, казы ----------
plate(0.185, deep=0.004)
for i in range(30):
    a, d = i * 2.4, 0.026 * math.sqrt(i)
    rbox('sheet', (0.066, 0.066, 0.0026), (math.cos(a) * min(d, 0.125), math.sin(a) * min(d, 0.125), 0.017 + 0.012 * (1 - d / 0.16) + (i % 4) * 0.0024), 0.001, 1, (R(-0.14, 0.14), R(-0.14, 0.14), R(0, 3)))
for i in range(30):
    a, d = i * 2.4, 0.0155 * math.sqrt(i)
    tube('horse' if i % 3 else 'meat', [(math.cos(a) * d - 0.02, math.sin(a) * d, 0.041 - d * 0.16), (math.cos(a) * d, math.sin(a) * d + R(-0.008, 0.008), 0.047 - d * 0.16), (math.cos(a) * d + 0.02, math.sin(a) * d + R(-0.01, 0.01), 0.04 - d * 0.16)], (0.007, 0.0055), 7, 3)
for i in range(11):  # казы ломтиками по кругу
    a = i / 11 * TAU
    x, y = math.cos(a) * 0.112, math.sin(a) * 0.112
    lathe('meat_dark', [(0, -0.004), (0.021, -0.004), (0.022, 0), (0.021, 0.004), (0, 0.004)], (x, y, 0.036), 20, rot=(0.5 * math.sin(a), -0.5 * math.cos(a), a))
    for k in range(5):
        b, d = k * 2.2 + i, R(0.004, 0.014)
        ball('fat', 0.0042, (x + math.cos(b) * d, y + math.sin(b) * d, 0.0395 - (math.cos(b) * math.cos(a) + math.sin(b) * math.sin(a)) * d * 0.5), (1.2, 0.9, 0.35), 1)
for i in range(12):
    a, d, r = i * 2.4 + 1, 0.02 * math.sqrt(i), R(0.012, 0.019)
    x, y, z = math.cos(a) * d, math.sin(a) * d, 0.055 - d * 0.18
    tube('onion', [(x + math.cos(k / 8 * TAU) * r, y + math.sin(k / 8 * TAU) * r, z + 0.003 * math.sin(k * 1.6 + i)) for k in range(9)], 0.0018, 6, 2)
for i in range(9):
    a, d = i * 2.4, 0.022 * math.sqrt(i)
    leaf(math.cos(a) * d, math.sin(a) * d, 0.06 - d * 0.16)
finish('food_besh')

# ---------- шашлык: два шампура на доске, лук, соус ----------
rbox('board', (0.34, 0.17, 0.018), (0, 0, 0.009), 0.007, 3)
for s in (-0.032, 0.024):
    tube('steel', [(-0.2, s, 0.042), (0.165, s, 0.042)], 0.002, 6, 1)
    tube('steel', [(-0.2 + 0.013 * math.cos(k / 8 * TAU) - 0.013, s + 0.013 * math.sin(k / 8 * TAU), 0.042) for k in range(9)], 0.002, 6, 2)
    for i in range(7):
        x = -0.125 + i * 0.042
        rbox('meat' if i % 2 else 'meat_dark', (0.036, R(0.03, 0.037), R(0.028, 0.034)), (x, s, 0.041), 0.009, 3, (R(-0.5, 0.5), R(-0.12, 0.12), R(-0.15, 0.15)))
        if i < 6:
            rbox('fat' if i % 2 else 'onion_red', (0.006, 0.03, 0.027), (x + 0.021, s, 0.041), 0.002, 2, (R(-0.4, 0.4), 0, 0))
for i in range(14):
    r, x, y = R(0.008, 0.017), 0.12 + R(-0.03, 0.03), -0.062 + R(-0.012, 0.012)
    tube('onion_red' if i % 3 else 'onion', [(x + math.cos(k / 6 * math.pi) * r, y + math.sin(k / 6 * math.pi) * r, 0.022 + i * 0.0008) for k in range(7)], 0.0016, 6, 2)
lathe('plate_dark', [(0, 0), (0.022, 0), (0.028, 0.022), (0.025, 0.022), (0.02, 0.006), (0, 0.006)], (-0.115, 0.063, 0.018), 28)
lathe('ketchup', [(0, 0.0165), (0.0245, 0.0162)], (-0.115, 0.063, 0.018), 28, caps=False)
for x in (0.07, 0.03, -0.02):
    leaf(x, -0.066, 0.022, 1.3)
finish('food_shashlik')

# ---------- бургер с картошкой ----------
rbox('board', (0.27, 0.18, 0.016), (0, 0, 0.008), 0.006, 3)
at = (-0.05, 0, 0.016)
lathe('bun', [(0, 0), (0.044, 0), (0.049, 0.006), (0.048, 0.014)], at, 36, caps=False)
lathe('bun_in', [(0.048, 0.014), (0, 0.0145)], at, 36, caps=False)
lathe('lettuce', [(0, 0.015), (0.045, 0.016), (0.056, 0.018), (0.045, 0.0195), (0, 0.0195)], at, 60, 0.6, 11)
lathe('meat_dark', [(0, 0.02), (0.046, 0.02), (0.05, 0.026), (0.046, 0.034), (0, 0.0345)], at, 44, 0.05, 13)
rbox('cheese', (0.088, 0.088, 0.0028), (-0.05, 0, 0.0515), 0.001, 1, (0, 0, 0.5))
for k in range(4):
    a = 0.5 + math.pi / 4 + k * math.pi / 2
    rbox('cheese', (0.022, 0.026, 0.0028), (-0.05 + math.cos(a) * 0.058, math.sin(a) * 0.058, 0.0475), 0.001, 1, (0, 0.85, a))
for k in range(3):
    a = k / 3 * TAU
    lathe('tomato', [(0, 0), (0.023, 0), (0.024, 0.0025), (0.023, 0.005), (0, 0.005)], (-0.05 + math.cos(a) * 0.024, math.sin(a) * 0.024, 0.053), 24)
lathe('onion_red', [(0.02, 0.043), (0.034, 0.043), (0.034, 0.046), (0.02, 0.046)], at, 30, caps=False)
lathe('bun', [(0.046, 0.046), (0.052, 0.05), (0.051, 0.062), (0.041, 0.077), (0.022, 0.0865), (0, 0.089)], at, 40, caps=False)
lathe('bun_in', [(0, 0.0462), (0.046, 0.046)], at, 36, caps=False)
scatter(44, 0.043, lambda x, y, k: ball('seed', 0.0024, (-0.05 + x, y, 0.016 + 0.0545 + 0.0345 * k ** 0.62), (1.5, 0.9, 0.5), 1, (y * 14, -x * 14, R(0, 3))))
rbox('plate_dark', (0.07, 0.05, 0.05), (0.07, 0.035, 0.041), 0.006, 2)
for i in range(44):
    rbox('fries', (0.007, 0.007, R(0.05, 0.075)), (0.07 + R(-0.022, 0.022), 0.035 + R(-0.013, 0.013), 0.082 + R(-0.004, 0.01)), 0.0016, 1, (R(-0.14, 0.14), R(-0.14, 0.14), R(0, 3)))
lathe('plate', [(0, 0), (0.019, 0), (0.024, 0.02), (0.0215, 0.02), (0.017, 0.005), (0, 0.005)], (0.072, -0.052, 0.016), 28)
lathe('ketchup', [(0, 0.0165), (0.021, 0.016)], (0.072, -0.052, 0.016), 28, caps=False)
finish('food_burger')

# ---------- чизкейк: клин с ягодами ----------
plate(0.105)


def wedge(material, r, z, h, spread=0.42):
    import bmesh
    from kit3d import obj_from
    bm = bmesh.new()
    pts = [(-0.055, 0)] + [(-0.055 + math.cos(spread * (k / 8 * 2 - 1)) * r, math.sin(spread * (k / 8 * 2 - 1)) * r) for k in range(9)]
    low, top = ([bm.verts.new((x, y, v)) for x, y in pts] for v in (z, z + h))
    bm.faces.new(low[::-1])
    bm.faces.new(top)
    for i in range(len(pts)):
        j = (i + 1) % len(pts)
        bm.faces.new((low[i], low[j], top[j], top[i]))
    bmesh.ops.bevel(bm, geom=bm.edges[:], offset=0.0012, segments=2, affect='EDGES')
    obj_from(bm, material)


wedge('crust', 0.122, 0.0125, 0.0085)
wedge('cream', 0.121, 0.021, 0.036)
wedge('glaze', 0.1205, 0.057, 0.0035)
for x, y in ((0.03, 0.0), (0.045, 0.018), (0.043, -0.02), (0.01, 0.004)):
    ball('berry', 0.0095, (x, y, 0.067), (1, 1, 0.9), 3)
leaf(0.05, 0.0, 0.074, 1.4)
for i in range(6):
    ball('glaze', R(0.003, 0.006), (R(-0.05, 0.03), 0.062 + R(-0.008, 0.012), 0.0135), (1.2, 1, 0.25), 2)
finish('food_cake')

# ---------- капучино: чашка с ручкой, пенка с рисунком, печенье ----------
lathe('cup', [(0, 0), (0.07, 0.006), (0.078, 0.012), (0.07, 0.0125), (0.03, 0.007), (0, 0.007)], seg=44)
lathe('cup', [(0, 0.008), (0.024, 0.008), (0.028, 0.014), (0.042, 0.04), (0.046, 0.062), (0.0435, 0.062), (0.039, 0.042), (0.024, 0.016), (0, 0.016)], seg=44)
tube('cup', [(0.041, 0, 0.052), (0.063, 0, 0.055), (0.067, 0, 0.038), (0.038, 0, 0.027)], 0.0042, 10, 6)
lathe('coffee', [(0, 0.0575), (0.0432, 0.057)], seg=44, caps=False)
for r, y in ((0.026, 0.0), (0.017, 0.008)):  # сердечко на пенке
    for s in (-1, 1):
        ball('foam', r * 0.6, (s * r * 0.42, y, 0.0575), (1, 1.05, 0.06), 3)
ball('foam', 0.0165, (0, -0.014, 0.0575), (0.8, 1.05, 0.06), 3)
rbox('bun', (0.045, 0.013, 0.009), (-0.055, -0.03, 0.017), 0.003, 2, (0, 0, 0.9))
tube('steel', [(-0.02, -0.062, 0.013), (0.03, -0.055, 0.014), (0.055, -0.045, 0.015)], 0.0018, 6, 3)
ball('steel', 0.008, (-0.028, -0.063, 0.0135), (1.4, 0.9, 0.3), 2)
finish('food_coffee')

things = [o for o in bpy.data.objects if o.type == 'MESH']
bpy.ops.export_scene.gltf(filepath=str(OUT), export_format='GLB', export_yup=True, export_apply=True, export_texcoords=False, export_materials='EXPORT')
print('готово', OUT.stat().st_size)

if len(sys.argv) > 2:
    folder = Path(sys.argv[2]).resolve()
    sc = bpy.context.scene
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=str(Path(__file__).parent.parent / 'props_open.glb') if len(sys.argv) < 4 else sys.argv[3])
    drinks = {'lemonade': 'glass_long', 'water': 'glass_strong', 'cocktail': 'glass_long', 'tea': 'cup_tea', 'wine': 'glass_wine', 'night': 'glass_cocktail', 'strong': 'glass_strong'}
    by = {o.name: o for o in bpy.data.objects if o.type == 'MESH'}
    dishes = {o.name[5:]: o for o in things} | {k: by[v] for k, v in drinks.items()}
    sc.render.engine, sc.cycles.samples, sc.cycles.use_denoising = 'CYCLES', 40, True
    sc.view_settings.view_transform = 'AgX'
    sc.view_settings.look = 'AgX - Medium High Contrast'
    sc.render.resolution_x, sc.render.resolution_y = 360, 270
    world = sc.world = bpy.data.worlds.new('w')
    world.use_nodes = True
    world.node_tree.nodes['Background'].inputs[0].default_value = (0.5, 0.42, 0.36, 1)
    world.node_tree.nodes['Background'].inputs[1].default_value = 0.45
    mat('table', (58, 34, 20), 0.35)
    m = bpy.data.materials['table'].node_tree  # доски стола
    wave = m.nodes.new('ShaderNodeTexNoise')
    wave.inputs['Scale'].default_value = 6
    stretch, coords = m.nodes.new('ShaderNodeMapping'), m.nodes.new('ShaderNodeTexCoord')
    stretch.inputs['Scale'].default_value = (1, 14, 1)
    ramp = m.nodes.new('ShaderNodeValToRGB')
    ramp.color_ramp.elements[0].color, ramp.color_ramp.elements[1].color = (0.018, 0.008, 0.004, 1), (0.13, 0.062, 0.028, 1)
    m.links.new(coords.outputs['Object'], stretch.inputs[0])
    m.links.new(stretch.outputs[0], wave.inputs['Vector'])
    m.links.new(wave.outputs[0], ramp.inputs[0])
    m.links.new(ramp.outputs[0], m.nodes['Principled BSDF'].inputs['Base Color'])
    table = rbox('table', (4, 4, 0.02), (0, 0, -0.0105), 0.001, 1)
    cam = bpy.data.objects.new('c', bpy.data.cameras.new('c'))
    sc.collection.objects.link(cam)
    sc.camera, cam.data.lens = cam, 70
    cam.data.dof.use_dof, cam.data.dof.aperture_fstop = True, 5.6
    for spot, power, size, color in (((0.5, 0.55, 0.8), 14, 0.4, (1, 0.86, 0.7)), ((-0.7, -0.3, 0.6), 5, 0.8, (0.8, 0.88, 1))):
        lamp = bpy.data.objects.new('l', bpy.data.lights.new('l', 'AREA'))
        lamp.data.energy, lamp.data.size, lamp.data.color, lamp.location = power, size, color, spot
        lamp.rotation_euler = (-Vector(spot)).to_track_quat('-Z', 'Y').to_euler()
        sc.collection.objects.link(lamp)
    part, parts = (int(v) for v in (sys.argv[4:6] or (0, 1)))
    for i, (name, o) in enumerate(sorted(dishes.items())):
        if i % parts != part:
            continue
        for other in list(things) + list(by.values()):
            other.hide_render = other is not o
        table.hide_render = False
        for m in o.data.materials:  # один стакан — разные напитки
            tint = {'lemonade': ('mint', (0.95, 0.72, 0.12, 1)), 'water': ('amber', (0.8, 0.9, 1, 1))}.get(name)
            if tint and m.name.split('.')[0] == tint[0]:
                old = tuple(m.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value)
                m.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = tint[1]
        o.location = (0, 0, 0)
        bpy.context.view_layer.update()
        box = [Vector(c) for c in o.bound_box]
        high, wide = max(c.z for c in box), max(max(abs(c.x), abs(c.y)) for c in box)
        size = max(wide, high * 0.75)
        look = Vector((0, 0, high * 0.42))
        cam.location = look + Vector((0.35, -1, 0.62 if high < wide else 0.32)).normalized() * size * 5.2
        cam.rotation_euler = (look - cam.location).to_track_quat('-Z', 'Y').to_euler()
        cam.data.dof.focus_distance = (cam.location - look).length - size * 0.4
        sc.render.filepath = str(folder / f'{name}.png')
        bpy.ops.render.render(write_still=True)
        for m in o.data.materials:
            if name in ('lemonade', 'water') and m.name.split('.')[0] in ('mint', 'amber'):
                m.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = old
