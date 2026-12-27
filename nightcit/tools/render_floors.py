"""Пол и стены квартиры: python tools/render_floors.py [имя …] → public/img/flat/{laminate,oak,concrete,marble,brick,plaster}.jpg
Картинки без швов: доски и кирпичи смоделированы, вид сверху."""
import math
import random
import subprocess
import sys

import bpy
import numpy as np

from kit3d import MATS, mat, rbox
from render_surfaces import noise, save, stage

from pathlib import Path
OUT = Path(__file__).resolve().parent.parent / 'public' / 'img' / 'flat'
OUT.mkdir(parents=True, exist_ok=True)


def wood(name, light, dark, scale=1.0):
    """Дерево: волокна вдоль X, у каждой доски свой оттенок и свой кусок рисунка."""
    mat(name, (200, 200, 200), 0.45)
    t = MATS[name].node_tree
    b, N, L = t.nodes['Principled BSDF'], t.nodes.new, t.links.new
    info, tex, mapping, add = N('ShaderNodeObjectInfo'), N('ShaderNodeTexCoord'), N('ShaderNodeMapping'), N('ShaderNodeVectorMath')
    mapping.inputs['Scale'].default_value = (0.9 * scale, 16 * scale, 16 * scale)
    L(tex.outputs['UV'], mapping.inputs[0])
    mul = N('ShaderNodeVectorMath')
    mul.operation = 'SCALE'
    comb = N('ShaderNodeCombineXYZ')
    for i in range(3):
        L(info.outputs['Random'], comb.inputs[i])
    L(comb.outputs[0], mul.inputs[0])
    mul.inputs['Scale'].default_value = 61
    L(mapping.outputs[0], add.inputs[0])
    L(mul.outputs[0], add.inputs[1])
    grain = N('ShaderNodeTexNoise')
    grain.inputs['Detail'].default_value, grain.inputs['Scale'].default_value, grain.inputs['Distortion'].default_value = 8, 1.6, 0.7
    L(add.outputs[0], grain.inputs['Vector'])
    ramp = N('ShaderNodeValToRGB')
    c = lambda v: (*[(x / 255) ** 2.2 for x in v], 1)
    ramp.color_ramp.elements[0].position, ramp.color_ramp.elements[1].position = 0.3, 0.72
    ramp.color_ramp.elements[0].color, ramp.color_ramp.elements[1].color = c(dark), c(light)
    L(grain.outputs['Fac'], ramp.inputs[0])
    hue = N('ShaderNodeHueSaturation')
    val = N('ShaderNodeMapRange')
    val.inputs['To Min'].default_value, val.inputs['To Max'].default_value = 0.8, 1.14
    L(info.outputs['Random'], val.inputs[0])
    L(val.outputs[0], hue.inputs['Value'])
    L(ramp.outputs[0], hue.inputs['Color'])
    L(hue.outputs[0], b.inputs['Base Color'])


def shot(size, name):
    scene = bpy.context.scene
    scene.render.filepath = str(OUT / f'{name}.png')
    scene.camera.location = (size / 2, size / 2, 5)
    bpy.ops.render.render(write_still=True)




def laminate():
    size = 2.4
    stage(size, size, 768, 20, sun=(30, 0, 40), power=2.4, sky=0.8)
    wood('w', (214, 184, 146), (170, 134, 94))
    random.seed(4)
    row = size / 12
    for r in range(12):
        off = random.uniform(0, 1.2)
        for k in range(2):
            plank((off + k * 1.2, (r + 0.5) * row), (1.198, row - 0.002, 0.02), size, 'w')
    shot(size, 'laminate')


def plank(at, dims, size, material, rot=0.0, bevel=0.0025):
    """Копии доски должны получить один и тот же Random, поэтому это один объект из девяти частей"""
    o = rbox(material, dims, (0, 0, 0), bevel, 1)
    me = o.data
    import bmesh
    from mathutils import Matrix
    bm = bmesh.new()
    for dx in (-1, 0, 1):
        for dy in (-1, 0, 1):
            x, y = dx * size, dy * size
            if -1.4 < at[0] + x < size + 1.4 and -1.4 < at[1] + y < size + 1.4:
                part = bmesh.new()
                part.from_mesh(me)
                uv = part.loops.layers.uv.verify()
                for f in part.faces:
                    for l in f.loops:
                        l[uv].uv = (l.vert.co.x, l.vert.co.y)
                bmesh.ops.transform(part, matrix=Matrix.Translation((x, y, 0)) @ Matrix.Rotation(rot, 4, 'Z'), verts=part.verts)
                tmp = bpy.data.meshes.new('t')
                part.to_mesh(tmp)
                part.free()
                bm.from_mesh(tmp)
    bm.to_mesh(me)
    bm.free()
    o.location = (*at, 0)
    return o


def oak():  # ёлочка; игра кладёт её под 45°
    w, long, size = 0.12, 0.6, 1.2
    stage(size, size, 768, 20, sun=(30, 0, 25), power=2.4, sky=0.8)
    wood('w', (190, 138, 86), (132, 86, 48), 1.4)
    for i in range(10):
        plank((i * w + long / 2, (i + 0.5) * w), (long - 0.0015, w - 0.0015, 0.02), size, 'w')
        plank(((i - 0.5) * w, i * w + long / 2), (long - 0.0015, w - 0.0015, 0.02), size, 'w', math.pi / 2)
    shot(size, 'oak')


def brick():
    size = 1.6
    stage(size, size, 768, 24, sun=(52, 0, 30), power=3.0, sky=0.7)
    rng = random.Random(7)
    mat('seam', (150, 144, 136), 1.0)
    rbox('seam', (size + 2, size + 2, 0.02), (size / 2, size / 2, -0.022), 0.001)
    for i, c in enumerate(((168, 92, 68), (150, 78, 58), (184, 108, 80), (132, 70, 56), (174, 98, 78))):
        mat(f'b{i}', c, 0.95)
        t = MATS[f'b{i}'].node_tree
        n = t.nodes.new('ShaderNodeTexNoise')
        n.inputs['Scale'].default_value, n.inputs['Detail'].default_value = 38, 8
        bump = t.nodes.new('ShaderNodeBump')
        bump.inputs['Strength'].default_value, bump.inputs['Distance'].default_value = 0.5, 0.006
        t.links.new(n.outputs['Fac'], bump.inputs['Height'])
        t.links.new(bump.outputs[0], t.nodes['Principled BSDF'].inputs['Normal'])
    rows, cols = 20, 6
    h, w = size / rows, size / cols
    for r in range(rows):
        for c in range(cols):
            plank(((c + (r % 2) * 0.5 + 0.25) * w, (r + 0.5) * h), (w - 0.012, h - 0.012, 0.03 + rng.uniform(0, 0.012)), size, f'b{rng.randrange(5)}', rng.uniform(-0.006, 0.006), 0.006)
    shot(size, 'brick')


def flat_noise(name, make):
    n = 512
    save(np.dstack((*make(n), np.ones((n, n)))), OUT / f'{name}.png')


def concrete(n):
    v = 0.6 + noise(n, 1.5, 3) * 0.035 + noise(n, 0.8, 4) * 0.02 + noise(n, 0.2, 5) * 0.012
    v = np.where(noise(n, 0.55, 9) > 2.9, v * 0.8, v)
    return v, v * 1.0, v * 1.01


def marble(n):
    big, warp = noise(n, 2.3, 11), noise(n, 2.0, 12)
    vein = np.exp(-np.abs(big + warp * 0.4) * 34) * np.clip(noise(n, 1.8, 14) * 0.45 + 0.65, 0.1, 1.3)
    thin = np.exp(-np.abs(noise(n, 2.1, 15)) * 70) * 0.5
    v = 0.93 + noise(n, 2.0, 13) * 0.012 - np.clip(vein * 0.32 + thin * 0.26, 0, 0.45)
    # швы плиты 1 × 1
    edge = np.minimum(np.arange(n), np.arange(n)[::-1])
    line = np.minimum(edge[:, None], edge[None, :]) < 1
    v = np.where(line, 0.68, v)
    return v, v * 0.99, v * 0.97


def plaster(n):
    v = 0.965 + noise(n, 0.6, 21) * 0.011 + noise(n, 1.4, 22) * 0.008
    return v, v, v


JOBS = {'laminate': laminate, 'oak': oak, 'brick': brick, 'concrete': lambda: flat_noise('concrete', concrete), 'marble': lambda: flat_noise('marble', marble), 'plaster': lambda: flat_noise('plaster', plaster)}
for name in sys.argv[1:] or JOBS:
    JOBS[name]()
    png = OUT / f'{name}.png'
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', png, '-vf', 'scale=640:-1', '-q:v', '4', png.with_suffix('.jpg')], check=True)
    png.unlink()
    print('готово', name)
