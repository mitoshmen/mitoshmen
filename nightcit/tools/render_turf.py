"""Газон и опавшие листья для земли вокруг дорог: python tools/render_turf.py. Результат — public/img/almaty/turf.jpg, плитка 2,7 м, края сходятся.
Красный — свет и тени травы, зелёный — свет и рисунок листьев, синий — где лежат листья. Цвет по времени года даёт игра (public/js/drive/streets.js)."""
import math
import subprocess

import bpy
import numpy as np

import kit3d
from kit3d import MATS, mat
from render_surfaces import OUT, noise, pixels, save, stage

SIZE, PX = 2.7, 512
rng = np.random.default_rng(3)


def sheet(name, verts, faces, tone):
    """сетка с запасом: всё, что у края, повторяется с другой стороны"""
    n = verts.shape[1]
    parts = [(verts + (dx * SIZE, dy * SIZE, 0), tone) for dx in (-1, 0, 1) for dy in (-1, 0, 1)]
    v, c = np.concatenate([p for p, _ in parts]), np.concatenate([q for _, q in parts])
    near = (np.abs(v[:, 0, 0]) < SIZE / 2 + 0.2) & (np.abs(v[:, 0, 1]) < SIZE / 2 + 0.2)
    v, c = v[near], c[near]
    index = (np.arange(len(v))[:, None, None] * n + np.array(faces)[None]).reshape(-1, len(faces[0]))
    me = bpy.data.meshes.new(name)
    me.from_pydata(v.reshape(-1, 3).tolist(), [], index.tolist())
    layer = me.color_attributes.new('c', 'FLOAT_COLOR', 'POINT')
    layer.data.foreach_set('color', np.column_stack((np.repeat(c, n)[:, None].repeat(3, 1), np.ones(len(v) * n))).ravel())
    mat(name, (255, 255, 255), 0.95)
    me.materials.append(MATS[name])
    tree = MATS[name].node_tree
    attr = tree.nodes.new('ShaderNodeVertexColor')
    attr.layer_name = 'c'
    tree.links.new(attr.outputs[0], tree.nodes['Principled BSDF'].inputs['Base Color'])
    bpy.context.collection.objects.link(bpy.data.objects.new(name, me))


def grass():
    many, thick = 90000, noise(256, 1.6, 4)
    spot = rng.uniform(-SIZE / 2, SIZE / 2, (many, 2))
    dense = thick[((spot[:, 1] / SIZE + 0.5) * 255).astype(int), ((spot[:, 0] / SIZE + 0.5) * 255).astype(int)]
    spot, dense = spot[rng.random(many) < 0.72 + dense * 0.16], None
    many = len(spot)
    way, long, lean = rng.uniform(0, math.tau, many), rng.uniform(0.045, 0.1, many), rng.uniform(0.25, 0.95, many)
    d, side = np.column_stack((np.cos(way), np.sin(way))), np.column_stack((-np.sin(way), np.cos(way)))
    at = lambda k, w, z: np.column_stack((spot + d * (long * lean * k)[:, None] + side * w, long * np.sqrt(1 - lean ** 2) * z))
    verts = np.stack([at(0, -0.0032, 0), at(0, 0.0032, 0), at(0.45, 0.0026, 0.62), at(0.45, -0.0026, 0.62), at(1, 0, 0.95)], 1)
    sheet('grass', verts, [(0, 1, 2), (0, 2, 3), (3, 2, 4)], rng.uniform(0.3, 0.72, many))


def leaves():
    many = 330
    spot, turn, size = rng.uniform(-SIZE / 2, SIZE / 2, (many, 2)), rng.uniform(0, math.tau, many), rng.uniform(0.028, 0.05, many)
    a = np.linspace(0, math.tau, 15, endpoint=False)
    edge = np.array([1.35, 0.62, 0.9, 0.5, 1.02, 0.55, 0.62, 0.3, 0.62, 0.55, 1.02, 0.5, 0.9, 0.62, 1.0])  # пять лопастей и черешок
    tilt = rng.normal(0, 0.3, (many, 2))
    ring = np.stack([np.column_stack((np.cos(q + turn) * r * size, np.sin(q + turn) * r * size)) for q, r in zip(a, edge)], 1)
    flat = np.concatenate((np.zeros((many, 1, 2)), ring), 1)
    z = 0.09 + rng.uniform(0, 0.03, (many, 1)) + (flat * tilt[:, None]).sum(2) + np.concatenate((np.zeros((many, 1)), np.tile(0.006 * np.cos(a * 5), (many, 1))), 1)
    verts = np.concatenate((flat + spot[:, None], z[..., None]), 2)
    sheet('leaf', verts, [(0, i + 1, (i + 1) % 15 + 1) for i in range(15)], rng.uniform(0.25, 0.85, many))


def shot(build, path, clear):
    scene, eye = stage(SIZE, SIZE, PX, 32, sun=(42, 0, 35), power=3.2, sky=0.7)
    scene.render.film_transparent = clear
    build()
    if not clear:
        mat('soil', (46, 42, 36), 1)
        bpy.ops.mesh.primitive_plane_add(size=SIZE * 2)
        bpy.context.object.data.materials.append(MATS['soil'])
    eye.location = (0, 0, 5)
    scene.render.filepath = str(path)
    bpy.ops.render.render(write_still=True)
    return pixels(path)


if __name__ == '__main__':
    png = OUT / 'turf.png'
    a, b = shot(grass, png, False), shot(leaves, png, True)
    solid = b[..., 3:4]
    lit = np.where(solid > 0.02, b[..., :3], 0.5)
    out = np.dstack((a[..., :3].mean(2), lit.mean(2), solid[..., 0], np.ones(solid.shape[:2])))
    save(out, png)
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', png, '-pix_fmt', 'yuvj444p', '-q:v', '4', png.with_suffix('.jpg')], check=True)
    png.unlink()
    print('готово', png.with_suffix('.jpg').stat().st_size, out[..., 0].mean(), out[..., 2].mean())
