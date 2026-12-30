"""Фасады домов Алматы: моделируем кусок стены 12 на 12 метров и рендерим в Cycles.
Запуск: python tools/render_facades.py [номера слоёв]. Результат — public/img/almaty/facades.jpg (сетка 4 на 6),
facades_deep.jpg (насколько выступает) и facades_mask.jpg (где окна, чтобы они светились ночью), каждая ещё и вдвое меньше для телефонов (_s), а ещё asphalt и snow. Нужен ffmpeg."""
import math
import os
import random
import subprocess
import sys
import tempfile
from pathlib import Path

import bpy
import bmesh
import numpy as np

OUT = Path(__file__).resolve().parent.parent / 'public' / 'img' / 'almaty'
TMP = Path(tempfile.gettempdir()) / 'nightcit_facades'
for folder in (OUT, TMP):
    folder.mkdir(parents=True, exist_ok=True)
SIZE = int(os.environ.get('SIZE', 1024))  # точек на 12 метров


def linear(c):
    return tuple((v / 255 / 12.92 if v / 255 <= 0.04045 else ((v / 255 + 0.055) / 1.055) ** 2.4) for v in c)


MATS = {}


def mat(color, rough=0.8, noise=0.0, scale=3.0, brick=False, glass=False):
    key = (color, rough, noise, scale, brick, glass)
    if key in MATS:
        return MATS[key]
    m = bpy.data.materials.new('m')
    m.use_nodes = True
    m['glass'] = glass
    tree = m.node_tree
    b = tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*linear(color), 1)
    b.inputs['Roughness'].default_value = rough
    if glass:  # в стекле отражаются небо и дома напротив: светлые и тёмные пятна
        coord, place, n, ramp = (tree.nodes.new('ShaderNode' + t) for t in ('TexCoord', 'Mapping', 'TexNoise', 'ValToRGB'))
        place.inputs['Scale'].default_value = (0.34, 1, 0.2)
        place.inputs['Rotation'].default_value = (0, 0.35, 0)
        n.inputs['Scale'].default_value, n.inputs['Detail'].default_value = 1.3, 3
        tree.links.new(coord.outputs['Object'], place.inputs['Vector'])
        tree.links.new(place.outputs['Vector'], n.inputs['Vector'])
        tree.links.new(n.outputs['Fac'], ramp.inputs['Fac'])
        for e, at, k in zip(ramp.color_ramp.elements, (0.44, 0.6), (0.62, 1.75)):
            e.position, e.color = at, (*(min(1, v * k + (0.03 if k > 1 else 0)) for v in linear(color)), 1)
        tree.links.new(ramp.outputs['Color'], b.inputs['Base Color'])
    elif brick:
        coord, br = tree.nodes.new('ShaderNodeTexCoord'), tree.nodes.new('ShaderNodeTexBrick')
        turn = tree.nodes.new('ShaderNodeMapping')
        turn.inputs['Rotation'].default_value = (math.radians(-90), 0, 0)
        tree.links.new(coord.outputs['Object'], turn.inputs['Vector'])
        tree.links.new(turn.outputs['Vector'], br.inputs['Vector'])
        br.inputs['Color1'].default_value = (*linear(color), 1)
        br.inputs['Color2'].default_value = (*linear(tuple(int(v * 0.84) for v in color)), 1)
        br.inputs['Mortar'].default_value = (*linear((196, 188, 176)), 1)
        br.inputs['Scale'].default_value = 1
        br.inputs['Mortar Size'].default_value = 0.012
        br.inputs['Brick Width'].default_value = 0.25
        br.inputs['Row Height'].default_value = 0.1
        tree.links.new(br.outputs['Color'], b.inputs['Base Color'])
    elif noise:
        coord, n, ramp = tree.nodes.new('ShaderNodeTexCoord'), tree.nodes.new('ShaderNodeTexNoise'), tree.nodes.new('ShaderNodeValToRGB')
        n.inputs['Scale'].default_value = scale
        n.inputs['Detail'].default_value = 8
        tree.links.new(coord.outputs['Object'], n.inputs['Vector'])
        tree.links.new(n.outputs['Fac'], ramp.inputs['Fac'])
        lo, hi = tuple(int(v * (1 - noise)) for v in color), color
        ramp.color_ramp.elements[0].position, ramp.color_ramp.elements[1].position = 0.3, 0.7
        ramp.color_ramp.elements[0].color, ramp.color_ramp.elements[1].color = (*linear(lo), 1), (*linear(hi), 1)
        # потёки: шум, вытянутый сверху вниз
        run, long, dark, mix = (tree.nodes.new('ShaderNode' + t) for t in ('Mapping', 'TexNoise', 'ValToRGB', 'Mix'))
        run.inputs['Scale'].default_value = (2.6, 1, 0.16)
        long.inputs['Scale'].default_value, long.inputs['Detail'].default_value = 1.6, 6
        tree.links.new(coord.outputs['Object'], run.inputs['Vector'])
        tree.links.new(run.outputs['Vector'], long.inputs['Vector'])
        tree.links.new(long.outputs['Fac'], dark.inputs['Fac'])
        dark.color_ramp.elements[0].position, dark.color_ramp.elements[1].position = 0.36, 0.56
        dark.color_ramp.elements[0].color = (*(1 - noise * v for v in (1.7, 1.75, 1.8)), 1)
        mix.data_type, mix.blend_type = 'RGBA', 'MULTIPLY'
        mix.inputs['Factor'].default_value = 1
        a, c = [i for i in mix.inputs if i.type == 'RGBA'][:2]
        tree.links.new(ramp.outputs['Color'], a)
        tree.links.new(dark.outputs['Color'], c)
        tree.links.new([o for o in mix.outputs if o.type == 'RGBA'][0], b.inputs['Base Color'])
    MATS[key] = m
    return m


LAYER_ON_TOP = 0


def box(material, x0, x1, z0, z1, y0, y1, bevel=0.0):
    """y — глубина: 0 стена, минус — к зрителю. Каждая следующая коробка на волос ближе: грани не спорят в углах."""
    global LAYER_ON_TOP
    LAYER_ON_TOP = (LAYER_ON_TOP + 1) % 13
    y0 -= LAYER_ON_TOP * 0.0003
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1)
    bmesh.ops.scale(bm, vec=(x1 - x0, y1 - y0, z1 - z0), verts=bm.verts)
    bmesh.ops.translate(bm, vec=((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2), verts=bm.verts)
    if bevel:
        bmesh.ops.bevel(bm, geom=bm.edges, offset=bevel, segments=2, affect='EDGES')
    me = bpy.data.meshes.new('b')
    bm.to_mesh(me)
    bm.free()
    me.materials.append(material)
    o = bpy.data.objects.new('b', me)
    bpy.context.collection.objects.link(o)
    return o


WHITE = (240, 240, 236)
CURTAINS = [(222, 208, 184), (190, 176, 190), (236, 232, 222), (150, 164, 176), (206, 176, 140)]


def glass():
    return mat(random.choice([(48, 62, 80), (58, 74, 92), (40, 52, 70), (66, 80, 94)]), 0.12, glass=True)


def window(x, z, w, h, frame=WHITE, panes=2, deep=0.16, sill=True, curtain=True, vent=False):
    f, t = mat(frame, 0.5), 0.055
    box(glass(), x, x + w, z, z + h, deep, deep + 0.03)
    if curtain and random.random() < 0.6:  # штора — тоже часть светящегося окна
        c = mat(tuple(int(v * 0.6) for v in random.choice(CURTAINS)), 0.9, glass=True)
        side = random.random()
        cw = w * random.uniform(0.2, 0.42)
        if side < 0.65:
            box(c, x, x + cw, z, z + h, deep - 0.012, deep - 0.002)
        if side > 0.35:
            box(c, x + w - cw, x + w, z, z + h, deep - 0.012, deep - 0.002)
    for a, b, c, d in ((x, x + w, z, z + t), (x, x + w, z + h - t, z + h), (x, x + t, z + t, z + h - t), (x + w - t, x + w, z + t, z + h - t)):
        box(f, a, b, c, d, deep - 0.07, deep + 0.02)
    for i in range(1, panes):
        px = x + w * (i / panes if panes != 2 else 0.6)
        box(f, px - t / 2, px + t / 2, z + t, z + h - t, deep - 0.069, deep + 0.02)
    if vent:
        box(f, x + w * 0.6 + t / 2, x + w - t, z + h * 0.68, z + h * 0.68 + t, deep - 0.068, deep + 0.02)
    if sill:
        box(mat((176, 180, 186), 0.4), x - 0.05, x + w + 0.05, z - 0.05, z, -0.1, deep)
        box(mat((246, 250, 255), 0.7), x - 0.03, x + w + 0.03, z, z + 0.035, -0.09, deep - 0.06, 0.012)  # снег


def wall(material, holes, x0=0.0, x1=12.0, z0=0.0, z1=12.0):
    """Стена с прямоугольными проёмами."""
    xs = sorted({x0, x1, *(v for h in holes for v in (h[0], h[0] + h[2]))})
    zs = sorted({z0, z1, *(v for h in holes for v in (h[1], h[1] + h[3]))})
    for a, b in zip(xs, xs[1:]):
        for c, d in zip(zs, zs[1:]):
            mx, mz = (a + b) / 2, (c + d) / 2
            if not any(h[0] < mx < h[0] + h[2] and h[1] < mz < h[1] + h[3] for h in holes):
                box(material, a, b, c, d, 0, 0.3)


def conditioner(x, z):
    box(mat((226, 228, 226), 0.5), x, x + 0.72, z, z + 0.5, -0.34, 0, 0.03)
    for i in range(7):
        box(mat((120, 124, 128), 0.6), x + 0.06, x + 0.48, z + 0.06 + i * 0.055, z + 0.075 + i * 0.055, -0.36, -0.33)
    box(mat((250, 252, 255), 0.7), x, x + 0.72, z + 0.5, z + 0.56, -0.33, 0, 0.025)


def balcony(x, z, w, h, front, glazed=True, rail=False):
    box(mat((168, 166, 162), 0.9), x - 0.05, x + w + 0.05, z - 0.14, z, -0.95, 0.1)
    if rail:
        box(mat((60, 64, 72), 0.4), x, x + w, z + 1.0, z + 1.05, -0.92, -0.87)
        for i in range(int(w / 0.13)):
            box(mat((60, 64, 72), 0.4), x + i * 0.13, x + i * 0.13 + 0.025, z, z + 1.0, -0.91, -0.885)
    else:
        box(front, x, x + w, z, z + 1.0, -0.92, -0.84, 0.01)
    if glazed:
        n = 4
        for i in range(n):
            window(x + w * i / n, z + 1.0, w / n, h - 1.15, panes=1, deep=-0.8, sill=False)
        box(mat((238, 244, 250), 0.7), x - 0.05, x + w + 0.05, z + h - 0.15, z + h - 0.06, -0.98, 0.1, 0.02)


def panel_house():
    p = mat((206, 202, 192), 0.95, 0.16, 1.4)
    holes, bay = [], 3.0
    for f in range(4):
        for b in range(4):
            holes.append((b * bay + 0.75, f * 3 + 0.85, 1.5, 1.5) if b != 2 else (b * bay + 0.3, f * 3 + 0.12, 2.4, 2.5))
    wall(p, holes)
    seam = mat((120, 116, 110), 0.95)
    for i in range(4):
        box(seam, 0, 12, i * 3 - 0.02, i * 3 + 0.025, -0.012, 0.01)
        box(seam, i * 3 - 0.02, i * 3 + 0.02, 0, 12, -0.012, 0.01)
    fronts = [(196, 120, 86), (120, 150, 176), (206, 198, 180), (150, 168, 140)]
    for f in range(4):
        for b in (0, 1, 3):
            window(b * bay + 0.75, f * 3 + 0.85, 1.5, 1.5, vent=True)
            if random.random() < 0.35:
                conditioner(b * bay + 1.1, f * 3 + 0.2)
        window(2 * bay + 0.3, f * 3 + 0.12, 2.4, 2.5, deep=0.24, sill=False)
        balcony(2 * bay + 0.2, f * 3 + 0.14, 2.6, 2.75, mat(fronts[f], 0.8, 0.12, 6), glazed=f != 1)


def brick_house():
    b1 = mat((206, 164, 128), 0.95, brick=True)
    holes = [(b * 3 + 0.8, f * 3 + 0.85, 1.4, 1.55) if b != 1 else (b * 3 + 0.5, f * 3 + 0.12, 2.0, 2.3) for f in range(4) for b in range(4)]
    wall(b1, holes)
    for f in range(4):
        for b in (0, 2, 3):
            x = b * 3 + 0.8
            window(x, f * 3 + 0.85, 1.4, 1.55, vent=True)
            box(mat((222, 216, 204), 0.9), x - 0.12, x + 1.52, f * 3 + 2.4, f * 3 + 2.58, -0.03, 0.05)
            if random.random() < 0.3:
                conditioner(x + 0.3, f * 3 + 0.22)
        window(3.5, f * 3 + 0.12, 2.0, 2.3, deep=0.24, sill=False)
        balcony(3.3, f * 3 + 0.14, 2.4, 2.75, mat([(214, 206, 190), (138, 90, 70), (120, 144, 160), (214, 206, 190)][f], 0.8, 0.1, 5), glazed=f in (1, 3), rail=f == 2)


def stalin_house():
    p, w = mat((226, 200, 152), 0.95, 0.12, 1.1), mat((246, 240, 226), 0.85, 0.06, 4)
    wall(p, [(b * 3 + 0.85, f * 4 + 0.95, 1.3, 2.15) for f in range(3) for b in range(4)])
    for f in range(3):
        box(w, 0, 12, f * 4 - 0.02, f * 4 + 0.16, -0.12, 0.02)
        box(w, 0, 12, f * 4 + 0.16, f * 4 + 0.24, -0.2, 0.02)
        for b in range(4):
            x, z = b * 3 + 0.85, f * 4 + 0.95
            window(x, z, 1.3, 2.15, vent=True)
            for a, c, d, e in ((x - 0.2, x, z - 0.05, z + 2.3), (x + 1.3, x + 1.5, z - 0.05, z + 2.3), (x - 0.2, x + 1.5, z + 2.15, z + 2.35)):
                box(w, a, c, d, e, -0.07, 0.05, 0.012)
            box(w, x - 0.32, x + 1.62, z + 2.35, z + 2.47, -0.2, 0.05, 0.02)
            box(w, x + 0.5, x + 0.8, z + 2.1, z + 2.4, -0.13, 0.05, 0.03)
            box(p, x, x + 1.3, z - 0.6, z - 0.15, -0.05, 0.02, 0.015)
        for b in range(5):
            box(w, max(0, b * 3 - 0.16), min(12, b * 3 + 0.16), f * 4 + 0.24, f * 4 + 4, -0.08, 0.02)


def glass_tower():
    m = mat((160, 170, 182), 0.3)
    for f in range(4):
        for b in range(8):
            g = mat(random.choice([(58, 96, 128), (66, 108, 140), (52, 86, 118), (74, 118, 148)]), 0.08, glass=True)
            box(g, b * 1.5, b * 1.5 + 1.5, f * 3, f * 3 + 3, 0.05, 0.1)
            if random.random() < 0.3:
                box(mat((150, 160, 170), 0.8, glass=True), b * 1.5 + 0.05, b * 1.5 + 1.45, f * 3 + random.uniform(1.4, 2.2), f * 3 + 2.7, 0.035, 0.045)
        box(mat((38, 56, 76), 0.25), 0, 12, f * 3 - 0.35, f * 3 + 0.35, 0.02, 0.09) if f else (box(mat((38, 56, 76), 0.25), 0, 12, 0, 0.35, 0.02, 0.09), box(mat((38, 56, 76), 0.25), 0, 12, 11.65, 12, 0.02, 0.09))
    for b in range(9):
        box(m, max(0, b * 1.5 - 0.035), min(12, b * 1.5 + 0.035), 0, 12, -0.09, 0.05)
    for f in range(8):
        box(m, 0, 12, f * 1.5 + 0.32, f * 1.5 + 0.37, -0.03, 0.05)


def new_house():
    light, dark = mat((226, 220, 208), 0.8, 0.05, 2), mat((92, 78, 70), 0.75, 0.12, 3)
    holes = [(b * 3 + (0.3 if b % 2 else 0.6), f * 3 + (0.1 if b % 2 else 0.45), 2.4 if b % 2 else 1.8, 2.55 if b % 2 else 2.1) for f in range(4) for b in range(4)]
    for b in range(4):
        wall(dark if b % 2 else light, [h for h in holes if b * 3 <= h[0] < b * 3 + 3], b * 3, b * 3 + 3)
    grey = (70, 74, 82)
    for f in range(4):
        for b in range(4):
            if b % 2:
                window(b * 3 + 0.3, f * 3 + 0.1, 2.4, 2.55, frame=grey, panes=3, deep=0.24, sill=False)
                box(mat((190, 188, 184), 0.8), b * 3 + 0.15, b * 3 + 2.85, f * 3 - 0.06, f * 3 + 0.1, -0.85, 0.1)
                box(mat((120, 156, 172), 0.1), b * 3 + 0.2, b * 3 + 2.8, f * 3 + 0.1, f * 3 + 1.1, -0.82, -0.79)
                box(mat((214, 218, 222), 0.3), b * 3 + 0.18, b * 3 + 2.82, f * 3 + 1.1, f * 3 + 1.15, -0.84, -0.77)
            else:
                window(b * 3 + 0.6, f * 3 + 0.45, 1.8, 2.1, frame=grey)


def office():
    p = mat((190, 194, 198), 0.6, 0.06, 2)
    for f in range(4):
        wall(p, [(b * 3 + 0.12, f * 3 + 0.9, 2.76, 1.75) for b in range(4)], 0, 12, f * 3, f * 3 + 3)
        for b in range(4):
            window(b * 3 + 0.12, f * 3 + 0.9, 2.76, 1.75, frame=(56, 62, 72), panes=3, deep=0.2)
            box(mat((150, 156, 162), 0.6), b * 3 - 0.012 if b else 0, b * 3 + 0.012, f * 3, f * 3 + 3, -0.01, 0.01)
        box(mat((206, 84, 48) if f == 2 else (120, 128, 138), 0.5), 0, 12, f * 3 + 2.72, f * 3 + 2.84, -0.14, 0.02)


# семидесятые: бетонная солнцезащита ромбами, как в старом центре
def sunscreen():
    p, c = mat((216, 206, 186), 0.9, 0.12, 1.6), mat((238, 234, 224), 0.85, 0.06, 3)
    wall(p, [(b * 3 + 0.35, f * 3 + 0.5, 2.3, 2.0) for f in range(4) for b in range(4)])
    for f in range(4):
        box(c, 0, 12, f * 3 - 0.02 if f else 0, f * 3 + 0.2, -0.7, 0.05, 0.02)
        for b in range(4):
            window(b * 3 + 0.35, f * 3 + 0.5, 2.3, 2.0, frame=(116, 84, 60), panes=3, deep=0.2)
            if b % 2:
                for k in range(-3, 9):  # решётка из наклонных рёбер
                    for sign in (-1, 1):
                        bar = box(c, -0.03, 0.03, -2.2, 2.2, -0.62, -0.5)
                        bar.data.transform(__import__('mathutils').Matrix.Rotation(sign * 0.66, 4, 'Y'))
                        cx = b * 3 + 0.1 + k * 0.56
                        bm = bmesh.new()
                        bar.location = (cx, 0, f * 3 + 1.6)
                        bpy.context.view_layer.update()
                        bm.from_mesh(bar.data)
                        bm.transform(bar.matrix_world)
                        for co, no in (((b * 3 + 0.08, 0, 0), (-1, 0, 0)), ((b * 3 + 2.92, 0, 0), (1, 0, 0)), ((0, 0, f * 3 + 0.2), (0, 0, -1)), ((0, 0, f * 3 + 3), (0, 0, 1))):
                            bmesh.ops.bisect_plane(bm, geom=[*bm.verts, *bm.edges, *bm.faces], plane_co=co, plane_no=no, clear_outer=True)
                        bm.to_mesh(bar.data)
                        bm.free()
                        bar.location = (0, 0, 0)
        for b in range(5):
            box(c, max(0, b * 3 - 0.08), min(12, b * 3 + 0.08), f * 3, f * 3 + 3, -0.7, 0.05, 0.01)


def text(material, words, x, z, size, y=-0.17, fit=None):
    curve = bpy.data.curves.new('t', 'FONT')
    curve.body, curve.size, curve.extrude = words, size, 0.02
    curve.align_x, curve.align_y = 'CENTER', 'CENTER'
    o = bpy.data.objects.new('t', curve)
    o.data.materials.append(material)
    bpy.context.collection.objects.link(o)
    o.rotation_euler, o.location = (math.radians(90), 0, 0), (x, y, z)
    bpy.context.view_layer.update()
    if fit and o.dimensions.x > fit:
        o.scale.x = fit / o.dimensions.x


# первые этажи: 12 метров в ширину, 3,4 в высоту
def shops(signs=(('ДӘРІХАНА', (24, 122, 84)), ('КОФЕ', (72, 48, 36)), ('НАН-ТОҚАШ', (196, 92, 28)), ('ГҮЛДЕР', (164, 40, 92)))):
    box(mat((70, 72, 78), 0.6, 0.1, 3), 0, 12, 0, 0.35, -0.04, 0.3)
    goods = [(196, 44, 52), (24, 122, 84), (30, 84, 170), (226, 146, 28)]
    for b, (words, tint) in enumerate(signs):
        x = b * 3
        box(mat((214, 208, 198), 0.7, 0.05, 3), x, x + 0.22, 0, 3.4, -0.06, 0.3)
        if b % 3 == 1:
            window(x + 0.7, 0.02, 1.7, 2.35, frame=(60, 64, 72), panes=2, deep=0.22, sill=False, curtain=False)
            for hx in (1.6, 1.78):
                box(mat((220, 222, 226), 0.2), x + hx, x + hx + 0.04, 0.9, 1.6, 0.08, 0.13)
        else:
            window(x + 0.3, 0.35, 2.6, 2.05, frame=(60, 64, 72), panes=1, deep=0.3, sill=False, curtain=False)
            box(mat((122, 100, 74), 0.9, glass=True), x + 0.35, x + 2.85, 0.4, 0.62, 0.2, 0.29)
            for k in range(8):  # товар на витрине
                h = random.uniform(0.18, 0.62)
                box(mat(tuple(int(v * 0.55) for v in random.choice(CURTAINS + goods)), 0.8, glass=True), x + 0.42 + k * 0.3, x + 0.62 + k * 0.3, 0.62, 0.62 + h, 0.2, 0.26, 0.015)
        box(mat(tint, 0.5), x + 0.25, x + 2.97, 2.5, 3.15, -0.16, 0.1, 0.02)
        text(mat((250, 248, 240), 0.4, glass=True), words, x + 1.61, 2.83, 0.44, fit=2.4)
    box(mat((214, 208, 198), 0.7), 0, 12, 3.15, 3.4, -0.1, 0.3)
    box(mat((248, 251, 255), 0.7), 0, 12, 3.36, 3.4, -0.2, 0.3)


def shops_more():
    shops((('КІТАП', (30, 84, 150)), ('АЗЫҚ-ТҮЛІК', (186, 36, 40)), ('ОПТИКА', (36, 120, 140)), ('ДӘМХАНА', (118, 74, 30))))


def entrances():
    p = mat((188, 182, 172), 0.95, 0.18, 1.6)
    wall(p, [(0.75, 1.05, 1.5, 1.5), (3.95, 0.05, 1.2, 2.2), (6.75, 1.05, 1.5, 1.5), (9.75, 1.05, 1.5, 1.5)], 0, 12, 0, 3.4)
    box(mat((120, 116, 112), 0.95, 0.2, 3), 0, 3.9, 0, 0.7, -0.05, 0.01)
    box(mat((120, 116, 112), 0.95, 0.2, 3), 5.2, 12, 0, 0.7, -0.05, 0.01)
    for x in (0.75, 6.75, 9.75):
        window(x, 1.05, 1.5, 1.5, vent=True)
        for i in range(8):  # решётка
            box(mat((236, 236, 232), 0.4), x + 0.08 + i * 0.19, x + 0.1 + i * 0.19, 1.05, 2.55, -0.06, -0.035)
        for z in (1.3, 2.3):
            box(mat((236, 236, 232), 0.4), x, x + 1.5, z, z + 0.025, -0.06, -0.035)
    box(mat((92, 60, 44), 0.5), 3.95, 5.15, 0.05, 2.25, 0.1, 0.16)
    box(mat((60, 40, 32), 0.5), 4.05, 5.05, 0.2, 2.1, 0.07, 0.11, 0.02)
    box(mat((210, 212, 214), 0.2), 4.95, 5.0, 0.95, 1.25, 0.0, 0.05)
    box(mat((52, 56, 62), 0.4), 5.22, 5.4, 1.2, 1.6, -0.05, 0)
    box(mat((150, 146, 140), 0.8), 3.4, 5.7, 2.5, 2.66, -1.3, 0.05)
    box(mat((248, 251, 255), 0.7), 3.38, 5.72, 2.66, 2.82, -1.32, 0.05, 0.05)
    box(mat((255, 226, 160), 0.4, glass=True), 4.4, 4.7, 2.38, 2.46, -0.3, -0.1)


def lobby():
    for b in range(8):
        box(mat(random.choice([(52, 72, 90), (60, 82, 100)]), 0.08, glass=True), b * 1.5, b * 1.5 + 1.5, 0.1, 3.0, 0.1, 0.14)
        box(mat((52, 56, 64), 0.35), max(0, b * 1.5 - 0.04), b * 1.5 + 0.04, 0, 3.0, -0.02, 0.1)
    box(mat((90, 92, 98), 0.6), 0, 12, 0, 0.1, -0.05, 0.2)
    box(mat((198, 200, 204), 0.4), 0, 12, 3.0, 3.4, -0.3, 0.2)
    box(mat((52, 56, 64), 0.35), 0, 12, 2.2, 2.26, -0.02, 0.1)
    for x in (4.6, 5.9):
        box(mat((220, 222, 226), 0.2), x, x + 0.05, 0.8, 1.7, -0.08, -0.03)


def cottage():
    """Частный дом: светлая штукатурка (цвет даёт игра), белые наличники, ставни-планки."""
    p, w, shade = mat((240, 234, 222), 0.92, 0.035, 1.0), mat((250, 249, 245), 0.75, 0.02, 3), mat((122, 84, 60), 0.75, 0.1, 6)
    wall(p, [(b * 3 + 0.85, f * 3 + 0.85, 1.3, 1.45) for f in range(4) for b in range(4)])
    for f in range(4):
        for b in range(4):
            x, z = b * 3 + 0.85, f * 3 + 0.85
            window(x, z, 1.3, 1.45, vent=f % 2 == 0)
            for a, c, d, e in ((x - 0.1, x, z - 0.06, z + 1.55), (x + 1.3, x + 1.4, z - 0.06, z + 1.55), (x - 0.16, x + 1.46, z + 1.45, z + 1.6)):
                box(w, a, c, d, e, -0.05, 0.03, 0.01)
            if b % 2:
                for a in (x - 0.52, x + 1.42):
                    box(shade, a, a + 0.4, z - 0.02, z + 1.5, -0.05, 0.02, 0.01)
                    for k in range(9):
                        box(mat((96, 64, 46), 0.8), a + 0.05, a + 0.35, z + 0.08 + k * 0.155, z + 0.1 + k * 0.155, -0.056, -0.04)


def render(scene, path, w=SIZE, h=SIZE, samples=28):
    scene.render.resolution_x, scene.render.resolution_y = w, h
    scene.cycles.samples = samples
    scene.render.filepath = str(path)
    bpy.ops.render.render(write_still=True)


def setup():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    MATS.clear()
    scene = bpy.context.scene
    scene.render.engine = 'CYCLES'
    scene.cycles.use_denoising = True
    scene.view_settings.view_transform = 'Standard'
    world = scene.world = bpy.data.worlds.new('w')
    world.use_nodes = True
    world.node_tree.nodes['Background'].inputs['Color'].default_value = (0.78, 0.87, 1, 1)
    world.node_tree.nodes['Background'].inputs['Strength'].default_value = 0.75
    sun = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN'))
    sun.data.energy, sun.data.angle = 2.1, 0.12
    sun.rotation_euler = (math.radians(38), math.radians(-32), 0)
    camera = bpy.data.objects.new('cam', bpy.data.cameras.new('cam'))
    camera.data.type = 'ORTHO'
    for o in (sun, camera):
        scene.collection.objects.link(o)
    scene.camera = camera
    return scene, camera


def spiral(material, x, z, r, turn, flip, y=-0.05, thick=0.07):
    """Завиток «қошқар мүйіз»."""
    curve = bpy.data.curves.new('c', 'CURVE')
    curve.dimensions, curve.bevel_depth, curve.bevel_resolution = '3D', thick, 1
    line = curve.splines.new('POLY')
    n = 34
    line.points.add(n - 1)
    for i in range(n):
        k = i / (n - 1)
        a, q = turn + flip * k * math.pi * 2.6, r * (1 - 0.8 * k)
        line.points[i].co = (x + math.cos(a) * q, y, z + math.sin(a) * q, 1)
        line.points[i].radius = 1.25 - 0.6 * k
    o = bpy.data.objects.new('c', curve)
    curve.materials.append(material)
    bpy.context.collection.objects.link(o)


def ram(material, x, z, k=1.0):
    """Пара рогов со стеблем: такой узор стоит на торцах домов восьмидесятых."""
    for side in (-1, 1):
        spiral(material, x + side * 0.62 * k, z + 0.45 * k, 0.55 * k, math.pi if side > 0 else 0, -side, thick=0.115 * k)
        spiral(material, x + side * 0.5 * k, z - 0.75 * k, 0.4 * k, math.pi if side > 0 else 0, side, thick=0.1 * k)
    box(material, x - 0.1 * k, x + 0.1 * k, z - 1.3 * k, z + 0.5 * k, -0.13, 0.02, 0.02)
    for a, w in ((1.15, 0.2), (-1.45, 0.16)):
        box(material, x - w * k, x + w * k, z + a * k - w * k, z + a * k + w * k, -0.12, 0.02, 0.03)


# торец панельного дома: глухая стена с узором и один ряд окон
def end_wall():
    p, seam = mat((206, 202, 192), 0.95, 0.16, 1.4), mat((120, 116, 110), 0.95)
    wall(p, [(0.75, f * 3 + 0.85, 1.4, 1.5) for f in range(4)])
    for i in range(5):
        box(seam, 0, 12, max(0, i * 3 - 0.02), min(12, i * 3 + 0.025), -0.012, 0.01)
        box(seam, max(0, i * 3 - 0.02), min(12, i * 3 + 0.02), 0, 12, -0.012, 0.01)
    for f in range(4):
        window(0.75, f * 3 + 0.85, 1.4, 1.5, vent=True)
    field, white = mat((78, 118, 146), 0.92, 0.16, 1.6), mat((240, 236, 224), 0.85, 0.05, 3)
    box(field, 4.4, 10.6, 0, 12, -0.03, 0.02)
    for x in (4.4, 10.45):
        box(white, x, x + 0.15, 0, 12, -0.08, 0.02)
    for z in (0.0, 6.0):
        box(white, 4.55, 10.45, z, z + 0.12, -0.07, 0.02)
        ram(white, 7.5, z + 3.1, 1.75)


# новый жилой комплекс: тёмный кирпич, светлые рамы на два этажа, большие окна
def loft():
    dark, light = mat((104, 72, 62), 0.92, brick=True), mat((226, 222, 214), 0.8, 0.05, 2)
    wall(dark, [(b * 3 + 0.45, f * 3 + 0.35, 2.1, 2.3) for f in range(4) for b in range(4)])
    grey = (48, 52, 58)
    for f in range(4):
        for b in range(4):
            window(b * 3 + 0.45, f * 3 + 0.35, 2.1, 2.3, frame=grey, panes=2 if (b + f) % 2 else 3, deep=0.24, sill=False)
            if (b + f // 2) % 2:
                box(mat((74, 96, 108), 0.1), b * 3 + 0.4, b * 3 + 2.6, f * 3 + 0.35, f * 3 + 1.3, -0.1, -0.07)
                box(mat((60, 64, 70), 0.3), b * 3 + 0.38, b * 3 + 2.62, f * 3 + 1.3, f * 3 + 1.35, -0.12, -0.05)
    for f in (0, 2):
        for b in range(4):
            if (b + f // 2) % 2 == 0:
                x, z = b * 3, f * 3
                for a, c, d, e in ((x + 0.12, x + 0.42, z + 0.32, z + 5.68), (x + 2.58, x + 2.88, z + 0.32, z + 5.68), (x + 0.12, x + 2.88, z + 5.68, z + 5.95), (x + 0.12, x + 2.88, z + 0.05, z + 0.32)):
                    box(light, a, c, d, e, -0.28, 0.05, 0.015)
                box(mat((70, 74, 80), 0.6), x + 0.42, x + 2.58, z + 2.68, z + 3.3, -0.04, 0.05)


# панельный дом после ремонта: утеплён, покрашен в тёплые цвета, балконы под одну гребёнку
def renewed():
    sand, brick, white = mat((234, 218, 188), 0.9, 0.05, 2), mat((188, 112, 82), 0.9, 0.06, 2), mat((246, 244, 238), 0.8, 0.03, 3)
    for b in range(4):
        wall(brick if b == 3 else sand, [(b * 3 + 0.75, f * 3 + 0.85, 1.5, 1.5) if b != 2 else (b * 3 + 0.3, f * 3 + 0.12, 2.4, 2.5) for f in range(4)], b * 3, b * 3 + 3)
    for f in range(4):
        for b in (0, 1, 3):
            x, z = b * 3 + 0.75, f * 3 + 0.85
            window(x, z, 1.5, 1.5)
            for a, c, d, e in ((x - 0.12, x, z - 0.12, z + 1.62), (x + 1.5, x + 1.62, z - 0.12, z + 1.62), (x, x + 1.5, z + 1.5, z + 1.62)):
                box(white, a, c, d, e, -0.05, 0.02, 0.01)
        if f % 2 == 0:  # короб под кондиционер
            box(mat((150, 150, 148), 0.6), 5.0, 5.85, f * 3 + 0.15, f * 3 + 0.72, -0.38, 0)
            for i in range(9):
                box(mat((236, 234, 228), 0.6), 5.0, 5.85, f * 3 + 0.17 + i * 0.062, f * 3 + 0.2 + i * 0.062, -0.41, -0.37)
        window(6.3, f * 3 + 0.12, 2.4, 2.5, deep=0.24, sill=False)
        balcony(6.2, f * 3 + 0.14, 2.6, 2.75, brick, glazed=True)
        box(white, 0, 12, f * 3 - 0.03 if f else 0, f * 3 + 0.05, -0.035, 0.02)


# высотка восьмидесятых: белые рёбра во всю высоту, между ними лоджии
def ribs():
    p, white, ochre = mat((186, 188, 188), 0.95, 0.12, 1.4), mat((222, 222, 218), 0.85, 0.08, 1.2), mat((132, 142, 152), 0.9, 0.12, 2)
    wall(p, [(b * 3 + 0.5, f * 3 + 0.8, 2.0, 1.6) if b % 2 == 0 else (b * 3 + 0.25, f * 3 + 0.12, 2.5, 2.6) for f in range(4) for b in range(4)])
    for f in range(4):
        for b in range(4):
            if b % 2 == 0:
                window(b * 3 + 0.5, f * 3 + 0.8, 2.0, 1.6, panes=3, vent=True)
                box(ochre, b * 3 + 0.3, b * 3 + 2.7, f * 3 + 0.04, f * 3 + 0.66, -0.06, 0.02, 0.01)
            else:
                window(b * 3 + 0.25, f * 3 + 0.12, 2.5, 2.6, deep=0.26, sill=False)
                box(mat((168, 166, 162), 0.9), b * 3 + 0.1, b * 3 + 2.9, f * 3 if f else 0, f * 3 + 0.14, -0.9, 0.1)
                box(ochre if f % 2 else white, b * 3 + 0.15, b * 3 + 2.85, f * 3 + 0.14, f * 3 + 1.1, -0.88, -0.8, 0.01)
                if random.random() < 0.7:
                    for i in range(3):
                        window(b * 3 + 0.15 + i * 0.9, f * 3 + 1.1, 0.9, 1.75, panes=1, deep=-0.78, sill=False)
    for b in range(5):
        box(white, max(0, b * 3 - 0.14), min(12, b * 3 + 0.14), 0, 12, -1.0, 0.05, 0.02)


# жилые комплексы: графит и белые полосы во всю высоту, окна в пол, стеклянные балконы
def estate_dark():
    dark, white, bronze = mat((74, 78, 86), 0.7, 0.05, 2), mat((238, 238, 236), 0.7, 0.03, 2), mat((164, 124, 84), 0.5, 0.05, 6)
    for b in range(4):
        wall(white if b in (0, 3) else dark, [(b * 3 + 0.5, f * 3 + 0.3, 2.0, 2.4) if b in (0, 3) else (b * 3 + 0.15, f * 3 + 0.12, 2.7, 2.62) for f in range(4)], b * 3, b * 3 + 3)
    grey = (44, 48, 54)
    for f in range(4):
        z = f * 3
        for b in (0, 3):
            window(b * 3 + 0.5, z + 0.3, 2.0, 2.4, frame=grey, panes=2, deep=0.22, sill=False)
            box(bronze, b * 3 + 0.12, b * 3 + 0.42, z + 0.3, z + 2.7, -0.05, 0.02, 0.01)  # решётка для кондиционера
            for i in range(14):
                box(mat((112, 84, 58), 0.6), b * 3 + 0.12, b * 3 + 0.42, z + 0.36 + i * 0.165, z + 0.4 + i * 0.165, -0.08, -0.04)
        for b in (1, 2):
            window(b * 3 + 0.15, z + 0.12, 2.7, 2.62, frame=grey, panes=3, deep=0.26, sill=False)
        box(white, 3.1, 8.9, z if f else 0, z + 0.14, -1.0, 0.1, 0.02)
        box(mat((132, 164, 178), 0.08), 3.18, 8.82, z + 0.16, z + 1.15, -0.96, -0.93)
        box(mat((206, 210, 214), 0.25, 0), 3.14, 8.86, z + 1.15, z + 1.21, -0.98, -0.91)
        box(white, 5.93, 6.07, z, z + 3, -0.98, 0.1)
    for x in (2.92, 8.92):
        box(white, x, x + 0.16, 0, 12, -1.0, 0.05, 0.01)


# клинкерный кирпич и светлые пояса через два этажа
def estate_brick():
    red, cream = mat((158, 92, 66), 0.9, brick=True), mat((232, 222, 204), 0.8, 0.04, 2)
    wall(red, [(b * 3 + (0.6 if b % 2 else 0.35), f * 3 + 0.45, 1.8 if b % 2 else 2.3, 2.15) for f in range(4) for b in range(4)])
    grey = (58, 54, 52)
    for f in range(4):
        z = f * 3
        for b in range(4):
            x, w = b * 3 + (0.6 if b % 2 else 0.35), 1.8 if b % 2 else 2.3
            window(x, z + 0.45, w, 2.15, frame=grey, panes=2 if b % 2 else 3, deep=0.22)
            if b % 2 == 0:
                box(mat((60, 62, 66), 0.4), x, x + w, z + 1.25, z + 1.3, -0.16, -0.11)  # французский балкон
                for i in range(int(w / 0.12)):
                    box(mat((60, 62, 66), 0.4), x + i * 0.12, x + i * 0.12 + 0.025, z + 0.45, z + 1.25, -0.15, -0.125)
        if f % 2 == 0:
            box(cream, 0, 12, z - 0.02 if f else 0, z + 0.3, -0.14, 0.02, 0.02)
    for b in (0, 2):
        for x in (b * 3 + 0.02, b * 3 + 2.78):
            box(cream, x, x + 0.2, 0, 12, -0.1, 0.02, 0.01)


# белый дом с вставками под дерево и шахматными окнами
def estate_white():
    white, wood, grey_wall = mat((244, 243, 238), 0.75, 0.03, 2), mat((172, 118, 74), 0.7, 0.14, 5), mat((150, 154, 160), 0.8, 0.05, 2)
    holes = []
    for f in range(4):
        for b in range(4):
            holes.append((b * 3 + (0.3 if (b + f) % 2 else 1.0), f * 3 + 0.4, 1.7, 2.2))
    wall(white, holes)
    for (x, z, w, h), i in zip(holes, range(16)):
        f, b = divmod(i, 4)
        window(x, z, w, h, frame=(52, 56, 62), panes=2, deep=0.22, sill=False)
        side = b * 3 + (2.0 if (b + f) % 2 else 0.0)
        box(wood if (b + f) % 3 else grey_wall, side + 0.03, side + 0.97, z, z + h, -0.03, 0.02, 0.01)
    for f in range(4):
        box(grey_wall, 0, 12, f * 3 - 0.03 if f else 0, f * 3 + 0.05, -0.02, 0.02)
        for b in ((0, 2) if f % 2 else (1, 3)):
            x = b * 3 + 0.05
            box(white, x, x + 2.9, f * 3 + 0.16, f * 3 + 0.32, -1.0, 0.1, 0.02)
            box(mat((150, 178, 186), 0.08), x + 0.05, x + 2.85, f * 3 + 0.32, f * 3 + 1.3, -0.96, -0.93)


# школа: большие окна классов лентой, цветные вставки
def school():
    base = mat((240, 232, 214), 0.85, 0.05, 2)
    colors = [mat(c, 0.7, 0.04, 3) for c in ((236, 178, 62), (72, 142, 186), (110, 166, 92), (214, 108, 66))]
    wall(base, [(b * 6 + 0.4, f * 3 + 0.75, 5.2, 1.9) for f in range(4) for b in range(2)])
    for f in range(4):
        for b in range(2):
            for k in range(3):
                window(b * 6 + 0.4 + k * 1.75, f * 3 + 0.75, 1.7, 1.9, panes=2, vent=True, sill=False)
            box(mat((190, 194, 198), 0.4), b * 6 + 0.35, b * 6 + 5.65, f * 3 + 0.68, f * 3 + 0.75, -0.12, 0.1)
            for k in range(4):
                box(colors[(k + f * 2 + b) % 4], b * 6 + 0.4 + k * 1.3, b * 6 + 1.6 + k * 1.3, f * 3 + 0.08, f * 3 + 0.62, -0.04, 0.02, 0.01)
    for x in (0, 5.85, 11.85):
        box(mat((250, 248, 242), 0.8), x, min(12, x + 0.3) if x else 0.15, 0, 12, -0.22, 0.02, 0.02)


# длинный дом семидесятых: белые пояса во весь фасад, между ними ленты окон с простенками вразбежку
def ribbon():
    white, wood, shade = mat((236, 230, 216), 0.88, 0.07, 1.3), mat((150, 112, 82), 0.8, 0.1, 4), mat((198, 190, 176), 0.9, 0.08, 2)
    for f in range(4):
        z = f * 3
        wall(shade, [(0.0, z + 1.12, 12.0, 1.5)], 0, 12, z, z + 3)
        gap = 1.5 if f % 2 else 0.0
        for b in range(4):
            x = b * 3 + gap
            for a, w in ((x, 1.62), (x + 1.7, 0.86)):
                w = min(w, 12 - a)
                if w > 0.3:
                    window(a, z + 1.12, w, 1.5, frame=(236, 236, 230), panes=2 if w > 1 else 1, deep=0.2, sill=False, vent=w > 1)
            for a in (x + 2.6, x + 2.6 - 12):  # простенок
                if -0.45 < a < 12:
                    box(wood if (b + f) % 3 else white, max(0, a), min(12, a + 0.42), z + 1.1, z + 2.64, -0.04, 0.12)
        if gap:
            window(0.0, z + 1.12, 1.08, 1.5, frame=(236, 236, 230), panes=1, deep=0.2, sill=False)
        box(white, 0, 12, z, z + 1.08, -0.26, 0.05, 0.02)
        box(white, 0, 12, z + 2.66, z + 3, -0.16, 0.05, 0.015)
        for k in range(5):  # стыки панелей пояса
            box(mat((150, 144, 134), 0.95), max(0, k * 3 - 0.015), min(12, k * 3 + 0.015), z, z + 1.08, -0.268, -0.2)


# дом пятидесятых попроще: оливковая штукатурка, белые наличники, пояски
def olive():
    p, w = mat((150, 156, 138), 0.95, 0.14, 1.2), mat((228, 226, 212), 0.85, 0.06, 4)
    wall(p, [(b * 3 + (0.8 if b != 2 else 0.95), f * 3 + (0.8 if b != 2 else 0.12), 1.4 if b != 2 else 1.1, 1.6 if b != 2 else 2.3) for f in range(4) for b in range(4)])
    for f in range(4):
        z = f * 3
        for b in range(4):
            if b == 2:  # дверь на узкий балкон с кованой решёткой
                window(b * 3 + 0.95, z + 0.12, 1.1, 2.3, panes=2, deep=0.2, sill=False)
                if f % 2:
                    box(w, b * 3 + 0.55, b * 3 + 2.45, z - 0.02, z + 0.12, -0.8, 0.1, 0.02)
                    box(mat((52, 56, 60), 0.4), b * 3 + 0.6, b * 3 + 2.4, z + 1.02, z + 1.07, -0.78, -0.73)
                    for i in range(14):
                        box(mat((52, 56, 60), 0.4), b * 3 + 0.62 + i * 0.135, b * 3 + 0.645 + i * 0.135, z + 0.12, z + 1.02, -0.77, -0.745)
                continue
            x = b * 3 + 0.8
            window(x, z + 0.8, 1.4, 1.6, vent=True)
            for a, c, d, e in ((x - 0.13, x, z + 0.75, z + 2.5), (x + 1.4, x + 1.53, z + 0.75, z + 2.5), (x - 0.18, x + 1.58, z + 2.4, z + 2.54)):
                box(w, a, c, d, e, -0.05, 0.04, 0.01)
        box(w, 0, 12, z - 0.04 if f else 0, z + 0.07, -0.09, 0.02, 0.01)
        if f % 2 == 0:
            conditioner(4.4, z + 0.14)


# башня в двенадцать этажей: светлые рёбра, между ними коричневые простенки
def tower():
    brown, light = mat((132, 104, 84), 0.9, 0.12, 2), mat((216, 200, 174), 0.85, 0.08, 1.4)
    wall(brown, [(b * 3 + 0.42, f * 3 + 0.75, 2.16, 1.75) for f in range(4) for b in range(4)])
    for f in range(4):
        z = f * 3
        for b in range(4):
            x = b * 3
            window(x + 0.42, z + 0.75, 1.0, 1.75, frame=(232, 228, 218), panes=1, deep=0.22, sill=False)
            window(x + 1.58, z + 0.75, 1.0, 1.75, frame=(232, 228, 218), panes=1, deep=0.22, sill=False)
            box(brown, x + 1.42, x + 1.58, z + 0.7, z + 2.55, -0.02, 0.2)
            box(light, x + 0.3, x + 2.7, z + 0.1, z + 0.62, -0.1, 0.02, 0.015)
        box(mat((92, 70, 56), 0.9), 0, 12, z + 2.7, z + 2.8, -0.03, 0.02)
    for b in range(5):
        box(light, max(0, b * 3 - 0.2), min(12, b * 3 + 0.2), 0, 12, -0.45, 0.05, 0.02)
    for b in range(4):
        box(light, b * 3 + 1.44, b * 3 + 1.56, 0, 12, -0.2, 0.05, 0.01)


# частный дом из красного кирпича: белые рамы, пояски, перемычки
def cottage_brick():
    red, w = mat((176, 96, 70), 0.92, brick=True), mat((240, 238, 230), 0.8, 0.04, 3)
    wall(red, [(b * 3 + 0.75, f * 3 + 0.8, 1.5, 1.55) for f in range(4) for b in range(4)])
    for f in range(4):
        z = f * 3
        for b in range(4):
            x = b * 3 + 0.75
            window(x, z + 0.8, 1.5, 1.55, panes=2)
            box(w, x - 0.16, x + 1.66, z + 2.35, z + 2.56, -0.07, 0.04, 0.015)
            box(w, x + 0.62, x + 0.88, z + 2.32, z + 2.64, -0.1, 0.04, 0.015)
        box(w, 0, 12, z - 0.04 if f else 0, z + 0.1, -0.07, 0.02, 0.01)
        box(mat((132, 70, 52), 0.92, brick=True), 0, 12, z + 2.86, z + 2.96, -0.05, 0.02)


LAYERS = [(panel_house, 12), (brick_house, 12), (stalin_house, 12), (glass_tower, 12), (new_house, 12), (office, 12), (cottage, 12),
          (shops, 3.4), (entrances, 3.4), (lobby, 3.4), (sunscreen, 12), (shops_more, 3.4),
          (end_wall, 12), (loft, 12), (renewed, 12), (ribs, 12),
          (estate_dark, 12), (estate_brick, 12), (estate_white, 12), (school, 12),
          (ribbon, 12), (olive, 12), (tower, 12), (cottage_brick, 12)]
COLS, ROWS = 4, 6


def facade(i):
    build, height = LAYERS[i]
    scene, camera = setup()
    random.seed(40 + i)
    build()
    # солнце в картинке слабое и прямо сверху-спереди: боковой свет добавит игра
    bpy.data.objects['sun'].rotation_euler = (math.radians(42), 0, 0)
    bpy.data.objects['sun'].data.energy = 1.1
    scene.world.node_tree.nodes['Background'].inputs['Strength'].default_value = 0.95
    scene.world.node_tree.nodes['Background'].inputs['Color'].default_value = (0.93, 0.96, 1, 1)
    camera.location, camera.rotation_euler = (6, -20, height / 2), (math.radians(90), 0, 0)
    camera.data.ortho_scale = 12
    # низкие слои рисуем вытянутыми пикселями: 12 м на 3,4 м в тот же квадрат
    if height < 12:
        scene.render.pixel_aspect_x, scene.render.pixel_aspect_y = 12 / height, 1
        if 12 / height > 1:
            camera.data.sensor_fit = 'HORIZONTAL'
    render(scene, TMP / f'color_{i}.png')
    # второй проход — насколько каждая точка выступает: в игре по нему ложатся тени от балконов, рёбер и откосов
    for m in bpy.data.materials:
        tree = m.node_tree
        geo, cut, scale, e = (tree.nodes.new('ShaderNode' + t) for t in ('NewGeometry', 'SeparateXYZ', 'MapRange', 'Emission'))
        scale.inputs['From Min'].default_value, scale.inputs['From Max'].default_value = 0.3, -1.1
        tree.links.new(geo.outputs['Position'], cut.inputs[0])
        tree.links.new(cut.outputs['Y'], scale.inputs['Value'])
        tree.links.new(scale.outputs['Result'], e.inputs['Color'])
        tree.links.new(e.outputs['Emission'], tree.nodes['Material Output'].inputs['Surface'])
    scene.cycles.use_denoising = False
    scene.view_settings.view_transform = 'Raw'
    render(scene, TMP / f'deep_{i}.png', samples=8)
    scene.view_settings.view_transform = 'Standard'
    # третий: только стёкла белым
    for m in bpy.data.materials:
        tree = m.node_tree
        e = tree.nodes.new('ShaderNodeEmission')
        e.inputs['Color'].default_value = (1, 1, 1, 1) if m.get('glass') else (0, 0, 0, 1)
        tree.links.new(e.outputs['Emission'], tree.nodes['Material Output'].inputs['Surface'])
    render(scene, TMP / f'mask_{i}.png', samples=8)


def ground(name):
    """Бесшовный снег и асфальт: шум по тору, поэтому края сходятся."""
    rng = np.random.default_rng(5 if name == 'snow' else 9)
    n = 512
    fx, fy = np.meshgrid(np.fft.fftfreq(n) * n, np.fft.fftfreq(n) * n)
    freq = np.hypot(fx, fy)
    freq[0, 0] = 1
    field = lambda power: (lambda f: (f - f.mean()) / f.std())(np.real(np.fft.ifft2(np.fft.fft2(rng.normal(size=(n, n))) / freq ** power)))
    scene, camera = setup()
    size = 8.0
    big, small = field(1.7), field(0.6)
    height = big * (0.05 if name == 'snow' else 0.004) + small * (0.006 if name == 'snow' else 0.0035)
    bm = bmesh.new()
    step = 2 if name == 'snow' else 1
    m = n // step
    grid = [[bm.verts.new((x / m * size, y / m * size, height[(y * step) % n, (x * step) % n])) for x in range(-8, m + 9)] for y in range(-8, m + 9)]
    for a, b in zip(grid, grid[1:]):
        for x in range(len(a) - 1):
            bm.faces.new((a[x], a[x + 1], b[x + 1], b[x])).smooth = name == 'snow'
    me = bpy.data.meshes.new('g')
    bm.to_mesh(me)
    bm.free()
    o = bpy.data.objects.new('g', me)
    scene.collection.objects.link(o)
    if name == 'snow':
        me.materials.append(mat((246, 249, 255), 0.6))
    else:
        layer = me.color_attributes.new('c', 'FLOAT_COLOR', 'POINT')
        w = m + 17
        dirt = big[np.ix_(np.arange(-8, m + 9) % n, np.arange(-8, m + 9) % n)].ravel()
        grit = small[np.ix_(np.arange(-8, m + 9) % n, np.arange(-8, m + 9) % n)].ravel()
        v = np.clip(0.055 + dirt * 0.012 + grit * 0.012 + np.clip(dirt - 0.7, 0, 1) * 0.03, 0.015, 0.5)
        layer.data.foreach_set('color', np.column_stack((v, v * 1.02, v * 1.08, np.ones(w * w))).ravel())
        material = mat((90, 90, 96), 0.85)
        attr = material.node_tree.nodes.new('ShaderNodeVertexColor')
        attr.layer_name = 'c'
        material.node_tree.links.new(attr.outputs['Color'], material.node_tree.nodes['Principled BSDF'].inputs['Base Color'])
        me.materials.append(material)
    camera.location = (size / 2, size / 2, 10)
    camera.data.ortho_scale = size
    bpy.data.objects['sun'].rotation_euler = (math.radians(58 if name == 'snow' else 35), 0, math.radians(35))
    render(scene, OUT / f'{name}.png', samples=32)


def pixels(path):
    img = bpy.data.images.load(str(path))
    img.colorspace_settings.name = 'Non-Color'
    a = np.empty(img.size[0] * img.size[1] * 4, np.float32)
    img.pixels.foreach_get(a)
    return a.reshape(img.size[1], img.size[0], 4)


def atlas():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    for kind, name in (('color', 'facades'), ('deep', 'facades_deep'), ('mask', 'facades_mask')):
        sheet = np.zeros((SIZE * ROWS, SIZE * COLS, 4), np.float32)
        sheet[..., 3] = 1
        for i in range(len(LAYERS)):
            row, col = ROWS - 1 - i // COLS, i % COLS  # слой 0 — левый верхний угол
            sheet[row * SIZE:(row + 1) * SIZE, col * SIZE:(col + 1) * SIZE] = pixels(TMP / f'{kind}_{i}.png')
        img = bpy.data.images.new(name, SIZE * COLS, SIZE * ROWS)
        img.colorspace_settings.name = 'Non-Color'
        img.pixels.foreach_set(sheet.ravel())
        img.filepath_raw = str(OUT / f'{name}.png')
        img.file_format = 'PNG'
        img.save()


if __name__ == '__main__':
    what = sys.argv[1:] or [*map(str, range(len(LAYERS))), 'snow', 'asphalt', 'atlas']
    for w in what:
        atlas() if w == 'atlas' else facade(int(w)) if w.isdigit() else ground(w)
        print('done', w, flush=True)
    for png in OUT.glob('*.png'):  # фотографические картинки в JPEG впятеро легче
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', png, '-q:v', '5', png.with_suffix('.jpg')], check=True)
        if png.stem.startswith('facades'):
            subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', png, '-vf', 'scale=iw/2:-1:flags=area', '-q:v', '4', png.with_name(f'{png.stem}_s.jpg')], check=True)
        png.unlink()
