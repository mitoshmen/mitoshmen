"""Поверхности: снег на асфальте, бетонная стена с орнаментом, мозаика телебашни, рельеф асфальта и снега. Запуск: python tools/render_surfaces.py [grain|crust|packed wall mosaic]
Результат: public/img/almaty/{packed,wall,mosaic,grain,crust}.jpg. packed: красный — высота снега, зелёный — его свет и тени, синий — ледяная крошка."""
import math
import subprocess
import sys
from pathlib import Path

import bpy
import bmesh
import numpy as np

import kit3d
from kit3d import MATS, horns, mat, rbox

OUT = Path(__file__).resolve().parent.parent / 'public' / 'img' / 'almaty'


def stage(width, height, px, samples=24, sun=(50, 0, 35), power=3.0, sky=0.9):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    MATS.clear()
    kit3d.PARTS.clear()
    scene = bpy.context.scene
    scene.render.engine, scene.cycles.samples, scene.cycles.use_denoising = 'CYCLES', samples, True
    scene.view_settings.view_transform = 'Standard'
    scene.render.resolution_x, scene.render.resolution_y = px, round(px * height / width)
    scene.world = bpy.data.worlds.new('w')
    scene.world.use_nodes = True
    scene.world.node_tree.nodes['Background'].inputs[0].default_value = (0.86, 0.92, 1, 1)
    scene.world.node_tree.nodes['Background'].inputs[1].default_value = sky
    light = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN'))
    light.data.energy, light.data.angle, light.rotation_euler = power, 0.05, [math.radians(v) for v in sun]
    eye = bpy.data.objects.new('eye', bpy.data.cameras.new('eye'))
    eye.data.type, eye.data.ortho_scale = 'ORTHO', max(width, height)
    for o in (light, eye):
        scene.collection.objects.link(o)
    scene.camera = eye
    return scene, eye


def noise(n, power, seed):
    """шум на торе: края картинки сходятся"""
    rng = np.random.default_rng(seed)
    freq = np.hypot(*np.meshgrid(np.fft.fftfreq(n) * n, np.fft.fftfreq(n) * n))
    freq[0, 0] = 1
    f = np.real(np.fft.ifft2(np.fft.fft2(rng.normal(size=(n, n))) / freq ** power))
    return (f - f.mean()) / f.std()


def pixels(path):
    img = bpy.data.images.load(str(path))
    img.colorspace_settings.name = 'Non-Color'
    a = np.empty(img.size[0] * img.size[1] * 4, np.float32)
    img.pixels.foreach_get(a)
    return a.reshape(img.size[1], img.size[0], 4)


def save(a, path):
    img = bpy.data.images.new('out', a.shape[1], a.shape[0])
    img.colorspace_settings.name = 'Non-Color'
    img.pixels.foreach_set(a.astype(np.float32).ravel())
    img.filepath_raw, img.file_format = str(path), 'PNG'
    img.save()


def heap(size, field, material, pad=6):
    """рельеф из поля высот с запасом по краям, чтобы тени тоже сходились"""
    n = field.shape[0]
    take = np.arange(-pad, n + pad + 1)
    z = field[np.ix_(take % n, take % n)]
    m = len(take)
    x, y = np.meshgrid(take / n * size, take / n * size)
    me = bpy.data.meshes.new('heap')
    index = np.arange(m * m).reshape(m, m)
    me.from_pydata(np.column_stack((x.ravel(), y.ravel(), z.ravel())).tolist(), [], np.column_stack((index[:-1, :-1].ravel(), index[:-1, 1:].ravel(), index[1:, 1:].ravel(), index[1:, :-1].ravel())).tolist())
    me.polygons.foreach_set('use_smooth', [True] * len(me.polygons))
    me.materials.append(MATS[material])
    o = bpy.data.objects.new('heap', me)
    bpy.context.collection.objects.link(o)
    return o


def packed():
    n, size = 512, 12.0
    scene, eye = stage(size, size, 1024, 32, sun=(66, 0, 40), power=3.4, sky=0.55)
    mat('snow', (240, 244, 250), 0.8)
    big, mid, fine = noise(n, 1.75, 21), noise(n, 1.1, 22), noise(n, 0.35, 23)
    lumps = np.clip(noise(n, 0.9, 24) - 1.1, 0, 2)  # комки, отлетевшие от колёс
    height = big * 0.5 + mid * 0.32 + fine * 0.1 + lumps * 0.7
    heap(size, height * 0.075, 'snow')
    eye.location = (size / 2, size / 2, 20)
    scene.render.filepath = str(OUT / 'tmp.png')
    bpy.ops.render.render(write_still=True)
    shine = pixels(OUT / 'tmp.png')
    grid = np.clip((np.arange(1024) + 0.5) / 2 - 0.5, 0, None)
    i0 = np.floor(grid).astype(int)
    f = grid - i0
    up = lambda a: (lambda b: b[:, i0 % n] * (1 - f) + b[:, (i0 + 1) % n] * f)(a[i0 % n] * (1 - f[:, None]) + a[(i0 + 1) % n] * f[:, None])
    out = np.ones((1024, 1024, 4))
    out[..., 0] = np.clip(0.5 + up(height) * 0.24, 0, 1)
    out[..., 1] = shine[..., 1]
    out[..., 2] = np.clip(0.42 + up(fine * 0.75 + lumps) * 0.2, 0, 1)
    (OUT / 'tmp.png').unlink()
    save(out, OUT / 'packed.png')


def wall():
    """6 × 6 м: бетонные плиты с опалубкой, сверху рельефный пояс с рогами, потёки"""
    size = 6.0
    scene, eye = stage(size, size, 1024, 40, sun=(48, 0, 28), power=2.6, sky=0.75)
    mat('concrete', (176, 173, 166), 0.95)
    mat('band', (158, 150, 136), 0.95)
    mat('relief', (206, 192, 160), 0.9)
    mat('seam', (70, 69, 68), 1)
    n = 512
    tone, spots, drip = noise(n, 1.3, 31), noise(n, 0.5, 32), noise(n, 1.0, 33)
    # потёки: шум, вытянутый сверху вниз
    kernel = np.exp(-np.arange(n) / 90.0)
    drip = np.real(np.fft.ifft(np.fft.fft(np.clip(drip, 0.3, None), axis=0) * np.fft.fft(kernel)[:, None], axis=0))
    drip = (drip - drip.mean()) / drip.std()
    shadeof = np.clip(1 + tone * 0.045 + spots * 0.03 - np.clip(drip, 0, 3) * 0.075, 0.5, 1.15)[::-1]
    img = bpy.data.images.new('dirt', n, n)
    img.colorspace_settings.name = 'Non-Color'
    img.pixels.foreach_set(np.dstack((shadeof, shadeof * 0.995, shadeof * 0.985, np.ones_like(shadeof))).astype(np.float32).ravel())
    for name in ('concrete', 'band', 'relief'):  # грязь одна на всю стену, по координатам
        tree, b = MATS[name].node_tree, MATS[name].node_tree.nodes['Principled BSDF']
        geo, scale, tex, mix = (tree.nodes.new('ShaderNode' + t) for t in ('NewGeometry', 'Mapping', 'TexImage', 'Mix'))
        tex.image, mix.data_type, mix.blend_type = img, 'RGBA', 'MULTIPLY'
        scale.inputs['Rotation'].default_value = (math.pi / 2, 0, 0)
        scale.inputs['Scale'].default_value = (1 / size,) * 3
        cut, put = tree.nodes.new('ShaderNodeSeparateXYZ'), tree.nodes.new('ShaderNodeCombineXYZ')
        tree.links.new(geo.outputs['Position'], cut.inputs[0])
        for a, k in (('X', 0), ('Z', 1)):
            div = tree.nodes.new('ShaderNodeMath')
            div.operation, div.inputs[1].default_value = 'DIVIDE', size
            tree.links.new(cut.outputs[a], div.inputs[0])
            tree.links.new(div.outputs[0], put.inputs[k])
        tree.links.new(put.outputs[0], tex.inputs[0])
        mix.inputs[0].default_value = 1
        mix.inputs[6].default_value = b.inputs['Base Color'].default_value
        tree.links.new(tex.outputs[0], mix.inputs[7])
        tree.links.new(mix.outputs[2], b.inputs['Base Color'])
    rbox('seam', (size + 4, 0.1, size + 4), (3, 0.12, 3), 0.001)
    for i in range(-1, 3):
        for z0, z1 in ((0, 2.1), (2.1, 4.25)):
            rbox('concrete', (2.97, 0.12, z1 - z0 - 0.03), (i * 3 + 1.5, 0.05, (z0 + z1) / 2), 0.02, 2)
            for x in (0.35, 2.65):  # отверстия от стяжек
                for z in (z0 + 0.45, z1 - 0.45):
                    kit3d.lathe('seam', [(0.035, 0), (0.035, 0.004)], (i * 3 + x, -0.013, z), 10, rot=(math.pi / 2, 0, 0))
    rbox('band', (size + 4, 0.12, 1.2), (3, 0.02, 4.98), 0.01)
    for z in (4.36, 5.6):
        rbox('relief', (size + 4, 0.1, 0.09), (3, -0.03, z), 0.025, 2)
    rbox('concrete', (size + 4, 0.16, 0.36), (3, 0.0, 5.84), 0.02)
    for i in range(-1, 7):
        for line in horns(1.12, 14):
            pts = [(i + 0.5 + a, -0.04, 4.42 + b) for a, b in line]
            kit3d.tube('relief', pts, 0.045, 6, 2)
    eye.location, eye.rotation_euler = (3, -20, 3), (math.pi / 2, 0, 0)
    scene.render.filepath = str(OUT / 'wall.png')
    bpy.ops.render.render(write_still=True)


def mosaic():
    """20 × 8 м: космонавт, солнце-шаңырақ, ракета, беркут и горы — своя композиция из кусочков смальты"""
    w, h, cols = 20.0, 8.0, 200
    rows = round(cols * h / w)
    x, y = np.meshgrid((np.arange(cols) + 0.5) / cols * w, (np.arange(rows) + 0.5) / rows * h)
    rng = np.random.default_rng(12)
    c = np.zeros((rows, cols, 3))
    paint = lambda where, rgb: c.__setitem__(where, np.array(rgb) / 255)
    c[:] = np.array((14, 40, 92)) / 255
    for k, rgb in enumerate(((18, 58, 122), (22, 84, 150), (30, 116, 168), (64, 152, 184))):  # небо волнами
        paint(y < 6.6 - k * 1.25 + 0.35 * np.sin(x * 0.8 + k * 1.3), rgb)
    for _ in range(60):
        sx, sy = rng.uniform(0, w), rng.uniform(4.6, h)
        paint(np.hypot(x - sx, y - sy) < rng.choice([0.07, 0.07, 0.14]), (244, 236, 200))
    d, a = np.hypot(x - 15.2, y - 5.0), np.arctan2(y - 5.0, x - 15.2)  # солнце: лучи, обод и перекрестье шаңырақа
    paint((d < 2.9) & (np.cos(a * 16) > 0.1), (240, 170, 50))
    paint(d < 1.95, (250, 206, 84))
    paint((d < 1.95) & (d > 1.62), (196, 74, 34))
    for o in (-0.42, 0, 0.42):
        for u, v in ((x - 15.2, y - 5), (y - 5, x - 15.2)):
            paint((d < 1.62) & (abs(u - o * (1 - 0.16 * v * v)) < 0.085), (196, 74, 34))
    ridge = lambda base, amp, f, p: base + amp * np.abs(((x * f + p) % 2) - 1)
    for top, body, cap in ((ridge(1.0, 1.9, 0.42, 0.4), (52, 92, 132), (232, 240, 246)), (ridge(0.5, 1.5, 0.63, 1.1), (30, 66, 104), (208, 226, 238))):
        paint(y < top, body)
        paint((y < top) & (y > top - 0.55 - 0.18 * np.sin(x * 7)) & (top > 1.5), cap)
    paint(y < 0.55 + 0.1 * np.sin(x * 2), (120, 44, 34))
    # ракета и её след слева
    rx = x - 3.4 - (y - 4) * 0.28
    paint((np.abs(rx) < 0.16 + (3.6 - y) * 0.2) & (y < 3.6) & (y > 0.6), (246, 150, 40))
    paint((np.abs(rx) < 0.08 + (3.6 - y) * 0.09) & (y < 3.6) & (y > 0.8), (255, 226, 130))
    paint((np.abs(rx) < 0.42 * np.clip((7.5 - y) / 1.3, 0, 1) ** 0.6) & (y > 3.6) & (y < 7.5), (236, 238, 236))
    paint((np.abs(rx) < 0.42) & (y > 4.4) & (y < 4.75), (200, 44, 40))
    paint((np.abs(rx) < 0.42 * np.clip((7.5 - y) / 1.3, 0, 1) ** 0.6) & (y > 6.6) & (y < 7.5), (200, 44, 40))
    paint((np.abs(rx) > 0.38) & (np.abs(rx) < 0.42 + (4.5 - y) * 0.7) & (y > 3.5) & (y < 4.5), (170, 180, 190))
    # космонавт: скафандр, гермошлем, протянутая рука
    paint((np.abs(x - 9.4) < 1.55 - 0.1 * (y - 0.5)) & (y < 3.9) & (y > 0.3), (232, 118, 40))
    paint(np.hypot((x - 9.4) / 1.75, (y - 3.35) / 1.0) < 1, (240, 132, 46))
    paint((np.abs(x - 9.4) < 0.1) & (y < 3.8), (150, 60, 24))
    for s in (-1, 1):
        paint(np.hypot(x - 9.4 - s * 0.75, y - 2.6) < 0.24, (236, 232, 214))
    for (x0, y0), (x1, y1), r in (((10.7, 3.4), (11.9, 4.7), 0.42), ((11.9, 4.7), (12.35, 5.9), 0.34), ((8.0, 3.3), (7.1, 1.6), 0.44)):
        t = np.clip(((x - x0) * (x1 - x0) + (y - y0) * (y1 - y0)) / ((x1 - x0) ** 2 + (y1 - y0) ** 2), 0, 1)
        paint(np.hypot(x - x0 - t * (x1 - x0), y - y0 - t * (y1 - y0)) < r, (222, 106, 34))
    paint(np.hypot(x - 12.4, y - 6.2) < 0.33, (240, 236, 220))
    head = np.hypot(x - 9.4, y - 5.35)
    paint(head < 1.5, (238, 240, 238))
    paint(head < 1.14, (30, 70, 110))
    paint((np.hypot((x - 9.4) / 0.8, (y - 5.2) / 0.92) < 1), (222, 168, 124))
    paint((np.hypot((x - 9.4) / 0.86, (y - 5.3) / 0.95) < 1) & (y > 5.72), (70, 42, 32))
    for s in (-1, 1):
        paint((np.abs(x - 9.4 - s * 0.32) < 0.13) & (np.abs(y - 5.32) < 0.07), (40, 26, 24))
    paint((np.abs(x - 9.4) < 0.24) & (np.abs(y - 4.72) < 0.06), (176, 82, 70))
    paint((head < 1.5) & (head > 1.14) & (y < 4.5), (196, 60, 44))
    # беркут справа внизу
    ex, ey = x - 16.0, y - 2.0
    paint((ey < 0.55 * np.abs(ex) ** 0.75 + 0.18) & (ey > 0.55 * np.abs(ex) ** 0.75 - 0.42 + 0.1 * np.abs(ex) + 0.12 * np.sign(np.sin(ex * 9))) & (np.abs(ex) < 2.3), (246, 196, 72))
    paint(np.hypot(ex / 0.3, (ey + 0.05) / 0.52) < 1, (246, 196, 72))
    edge = np.minimum(np.minimum(x, w - x), np.minimum(y, h - y))
    paint(edge < 0.38, (196, 60, 44))
    paint((edge < 0.38) & (((np.where(np.minimum(y, h - y) < 0.38, x, y) * 1.25) % 1) < 0.5), (240, 190, 70))
    c = np.clip(c * rng.uniform(0.8, 1.14, (rows, cols, 1)) + rng.normal(0, 0.018, c.shape), 0, 1)
    scene, eye = stage(w, h, 1280, 20, sun=(46, 0, 30), power=2.4, sky=0.8)
    mat('tile', (255, 255, 255), 0.25)
    mat('grout', (92, 90, 88), 1)
    step = w / cols
    corner = np.array([(-1, 0, -1), (1, 0, -1), (1, 0, 1), (-1, 0, 1)]) * step * 0.43
    v = (np.dstack((x, np.zeros_like(x), y)).reshape(-1, 1, 3) + corner + rng.normal(0, 0.006, (rows * cols, 4, 3))).reshape(-1, 3)
    back = v + np.array((0, 0.05, 0))
    n = len(v)
    q = np.arange(n).reshape(-1, 4)
    faces = [q, *(np.column_stack((q[:, (i + 1) % 4], q[:, i], q[:, i] + n, q[:, (i + 1) % 4] + n)) for i in range(4))]
    me = bpy.data.meshes.new('mosaic')
    me.from_pydata(np.vstack((v, back)).tolist(), [], np.vstack(faces).tolist())
    layer = me.color_attributes.new('c', 'FLOAT_COLOR', 'POINT')
    linear = np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4).reshape(-1, 1, 3).repeat(4, 1).reshape(-1, 3)
    layer.data.foreach_set('color', np.column_stack((np.vstack((linear, linear)), np.ones(2 * n))).ravel())
    me.materials.append(MATS['tile'])
    tree = MATS['tile'].node_tree
    attr = tree.nodes.new('ShaderNodeVertexColor')
    attr.layer_name = 'c'
    tree.links.new(attr.outputs[0], tree.nodes['Principled BSDF'].inputs['Base Color'])
    bpy.context.collection.objects.link(bpy.data.objects.new('mosaic', me))
    rbox('grout', (w + 1, 0.05, h + 1), (w / 2, 0.045, h / 2), 0.001)
    eye.location, eye.rotation_euler = (w / 2, -30, h / 2), (math.pi / 2, 0, 0)
    scene.render.filepath = str(OUT / 'mosaic.png')
    bpy.ops.render.render(write_still=True)


def bumps(height, size, rough):
    """карта нормалей: красный — наклон вбок, зелёный — наклон вдоль, синий — шероховатость. size — метров в картинке"""
    n, step = height.shape[0], size / height.shape[0]
    dx, dy = ((np.roll(height, -1, a) - np.roll(height, 1, a)) / (2 * step) for a in (1, 0))
    long = np.sqrt(dx ** 2 + dy ** 2 + 1)
    return np.dstack((0.5 - dx / long * 0.5, 0.5 - dy / long * 0.5, np.clip(rough, 0, 1), np.ones((n, n))))


def grain():
    """асфальт 3 × 3 м: щебень разного размера, стёртые верхушки, волны от колёс и трещины. Камни — настоящие, их высоту снимает камера сверху"""
    n, size = 1024, 3.0
    scene, eye = stage(size, size, n, 1)
    rng = np.random.default_rng(41)
    verts, faces = [], []
    ball = bpy.data.meshes.new('stone')
    b = bmesh.new()
    bmesh.ops.create_icosphere(b, subdivisions=2, radius=1)
    b.to_mesh(ball)
    v0, f0 = np.array([v.co[:] for v in ball.vertices]), np.array([p.vertices[:] for p in ball.polygons])
    count = 0
    for x, y, r in zip(rng.uniform(0, size, 15000), rng.uniform(0, size, 15000), rng.choice([0.008, 0.012, 0.017, 0.023], 15000, p=[0.35, 0.35, 0.22, 0.08])):
        turn = np.linalg.qr(rng.normal(size=(3, 3)))[0]
        stone = (v0 * rng.uniform(0.7, 1.15, (len(v0), 1))) @ turn * r * np.array((1, 1, 0.62))
        for ox in ((0, size) if x < 0.05 else (0, -size) if x > size - 0.05 else (0,)):
            for oy in ((0, size) if y < 0.05 else (0, -size) if y > size - 0.05 else (0,)):
                verts.append(stone + (x + ox, y + oy, rng.uniform(-0.006, 0.0)))
                faces.append(f0 + count)
                count += len(v0)
    me = bpy.data.meshes.new('stones')
    me.from_pydata(np.vstack(verts).tolist(), [], np.vstack(faces).tolist())
    me.polygons.foreach_set('use_smooth', [True] * len(me.polygons))
    scene.collection.objects.link(bpy.data.objects.new('stones', me))
    eye.location = (size / 2, size / 2, 1)
    height = np.zeros((n, n))
    bpy.context.view_layer.update()
    deps = bpy.context.evaluated_depsgraph_get()
    grid = (np.arange(n) + 0.5) / n * size
    from mathutils.bvhtree import BVHTree
    tree = BVHTree.FromObject(bpy.data.objects['stones'], deps)
    down = (0, 0, -1)
    for j, y in enumerate(grid):
        for i, x in enumerate(grid):
            hit = tree.ray_cast((x, y, 0.5), down)[0]
            height[j, i] = max(-0.004, hit[2]) if hit else -0.004
    top = np.quantile(height, 0.86)
    height = np.minimum(height, top + (height - top) * 0.15)  # верхушки стёрты колёсами
    crack = np.abs(noise(n, 1.35, 42))
    split = np.clip(1 - crack / 0.022, 0, 1) * (noise(n, 1.9, 43) > 0.75)
    height = height * 0.42 + noise(n, 1.9, 44) * 0.0009 + noise(n, 0.4, 45) * 0.0003 - split * 0.005
    save(bumps(height, size, 0.62 - (height - height.mean()) / height.std() * 0.13 + noise(n, 1.5, 46) * 0.07), OUT / 'grain.png')


def crust():
    """наст 4 × 4 м: ветер вытянул гребешки, сверху ледяная крошка. Синий — где крупинки блестят"""
    n, size = 512, 4.0
    stage(size, size, 64, 1)
    f = np.fft.fftfreq(n) * n
    fx, fy = np.meshgrid(f, f)
    wave = np.hypot(fx * 0.8 + fy * 0.6, (fy * 0.8 - fx * 0.6) * 2.6)  # гребешки поперёк ветра
    wave[0, 0] = 1
    ripple = np.real(np.fft.ifft2(np.fft.fft2(np.random.default_rng(51).normal(size=(n, n))) * np.exp(-((wave - 13) / 7) ** 2)))
    ripple /= ripple.std()
    fine = noise(n, 0.7, 52)
    height = noise(n, 1.9, 53) * 0.022 + (np.maximum(ripple, -0.4) ** 1) * 0.0042 + fine * 0.0022
    spark = np.random.default_rng(54).random((n, n))
    save(bumps(height, size, np.where(spark > 0.985, 0.6 + 0.4 * np.random.default_rng(55).random((n, n)), 0.12 + 0.05 * fine)), OUT / 'crust.png')


if __name__ == '__main__':
    for name in sys.argv[1:] or ('packed', 'wall', 'mosaic', 'grain', 'crust'):
        globals()[name]()
        png = OUT / f'{name}.png'
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', png, '-q:v', '8' if name in ('grain', 'crust') else '4', *(['-pix_fmt', 'yuvj444p'] if name in ('grain', 'crust') else []), png.with_suffix('.jpg')], check=True)
        png.unlink()
        print('готово', name, png.with_suffix('.jpg').stat().st_size)
