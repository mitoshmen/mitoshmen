"""Упражнения для фитнеса: движения людей и рычагов тренажёров — в числа, подвижные детали — в .glb.
  MOVES=/папка/3d-exercise-library python tools/build_moves.py папка
Скелет библиотеки (MPFB2, CC0) тот же, что у людей игры, поэтому повороты костей переносятся один к одному."""
import base64
import json
import math
import os
import sys
from pathlib import Path

import numpy as np

from exercises import acc, load
from build_halls import STATIONS, SIZE
import hall_kit as h
import bpy

OUT, LIB = Path(sys.argv[1]), Path(os.environ['MOVES']) / 'motions'
GAME = Path(__file__).resolve().parent.parent / 'public' / 'models'
FINGERS = [f'{f}_0{i}_{s}' for s in 'lr' for f in ('thumb', 'index', 'middle', 'ring', 'pinky') for i in (1, 2, 3)]
BONES = ['pelvis', 'spine_01', 'spine_02', 'spine_03', 'neck_01', 'head', *(f'{b}_{s}' for s in 'lr' for b in ('clavicle', 'upperarm', 'lowerarm', 'hand', 'thigh', 'calf', 'foot'))]


def mul(a, b):
    ax, ay, az, aw = np.moveaxis(a, -1, 0)
    bx, by, bz, bw = np.moveaxis(b, -1, 0)
    return np.stack([aw * bx + ax * bw + ay * bz - az * by, aw * by - ax * bz + ay * bw + az * bx, aw * bz + ax * by - ay * bx + az * bw, aw * bw - ax * bx - ay * by - az * bz], -1)


inv = lambda q: q * np.array([-1, -1, -1, 1])
turn = lambda q, v: mul(mul(q, np.concatenate([v, np.zeros((*v.shape[:-1], 1))], -1)), inv(q))[..., :3]


def rest(name):
    """Поворот и место корня скелета в файле игры."""
    j, _ = load(GAME / f'{name}.glb')
    root = next(n for n in j['nodes'] if n.get('name') == 'Root')
    q = np.array(root.get('rotation', [0, 0, 0, 1]), 'f8')
    return q / np.linalg.norm(q), np.array(root.get('translation', [0, 0, 0]), 'f8')


ROOTS = [rest('male'), rest('female')]


def pack(a, scale):
    return base64.b64encode(np.clip(np.round(a * scale), -32767, 32767).astype('<i2').tobytes()).decode()


def tracks(j, b):
    an = j['animations'][0]
    out = {}
    for c in an['channels']:
        s = an['samplers'][c['sampler']]
        out[c['target']['node'], c['target']['path']] = acc(j, b, s['input'])[:, 0], acc(j, b, s['output'])
    return out


def sample(t, v, at, spin):
    if spin:
        v = v / np.linalg.norm(v, axis=1, keepdims=True)
        for i in range(1, len(v)):
            if v[i] @ v[i - 1] < 0:
                v[i] = -v[i]
    r = np.stack([np.interp(at, t, v[:, k]) for k in range(v.shape[1])], 1)
    return r / np.linalg.norm(r, axis=1, keepdims=True) if spin else r


def move(name, who, kit):
    j, b = load(LIB / name / ('woman.glb' if who else 'man.glb'))
    nodes, tr = j['nodes'], tracks(j, b)
    long = max(t.max() for t, _ in tr.values())
    n = max(12, min(30, round(long * 9)))
    at = np.linspace(0, long, n + 1)[:-1]
    by = {x.get('name'): i for i, x in enumerate(nodes)}
    up = {c: i for i, x in enumerate(nodes) for c in x.get('children', [])}

    def trs(i, path, base):
        key = (i, path)
        spin = path == 'rotation'
        return sample(*tr[key], at, spin) if key in tr else np.repeat(np.array(nodes[i].get(path, base), 'f8')[None], n, 0)

    memo = {}
    def world(i):
        if i not in memo:
            q, t = trs(i, 'rotation', [0, 0, 0, 1]), trs(i, 'translation', [0, 0, 0])
            if i in up:
                pq, pt = world(up[i])
                q, t = mul(pq, q), pt + turn(pq, t)
            memo[i] = q, t
        return memo[i]
    rq, rt = ROOTS[who]
    body, k = [], SIZE[who]
    for bone in BONES:
        q, t = world(by[bone])
        if bone == 'pelvis':
            body.append(mul(inv(rq)[None], q))
            hips = turn(np.repeat(inv(rq)[None], n, 0), t * k - rt)
        else:
            body.append(mul(inv(world(up[by[bone]])[0]), q))
    hand = [mul(inv(world(up[by[f]])[0]), world(by[f])[0])[0] for f in FINGERS]
    parts = {}
    for i, x in enumerate(nodes):
        if 'mesh' not in x or x.get('name') == 'Station':
            continue
        parts[x['name']] = dict(q=pack(trs(i, 'rotation', [0, 0, 0, 1]), 32767), t=pack(trs(i, 'translation', [0, 0, 0]), 8000), s=pack(trs(i, 'scale', [1, 1, 1]), 8000))
        me = bpy.data.meshes.new('m')
        verts, faces, slot = [], [], []
        for p in j['meshes'][x['mesh']]['primitives']:
            v, f = acc(j, b, p['attributes']['POSITION']), acc(j, b, p['indices']).astype(int).reshape(-1, 3) + len(verts)
            verts += [(a, -c, d) for a, d, c in v]
            faces += f.tolist()
            slot += [j['materials'][p['material']]['name']] * len(f)
        me.from_pydata(verts, [], faces)
        kinds = sorted(set(slot))
        for m in kinds:
            me.materials.append(h.MATS[m])
        me.polygons.foreach_set('material_index', [kinds.index(m) for m in slot])
        me.polygons.foreach_set('use_smooth', [True] * len(faces))
        me.set_sharp_from_angle(angle=math.radians(40))
        o = bpy.data.objects.new(f'{name}|{who}|{x["name"]}', me)
        bpy.context.collection.objects.link(o)
    return dict(T=round(float(long), 3), n=n, hips=pack(hips, 8000), body=pack(np.stack(body), 32767), hand=pack(np.stack(hand), 32767), parts=parts)


h.fresh('kit', (1, 1), 1)
for name, c in (('Pad', (26, 26, 30)), ('Rubber', (18, 18, 20)), ('Frame', (56, 60, 66)), ('Cable', (90, 92, 96)), ('Metal', (190, 194, 200))):
    h.mat(name, c)
moves = {name: [move(name, who, None) for who in (0, 1)] for name in dict.fromkeys(s[0] for s in STATIONS)}
for o in list(bpy.data.objects):  # цвет — в вершины, материал один
    me = o.data
    layer = me.color_attributes.new('Color', 'FLOAT_COLOR', 'CORNER')
    for p in me.polygons:
        c = me.materials[p.material_index].node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value
        for li in p.loop_indices:
            layer.data[li].color = (*c[:3], 1)
        p.material_index = 0
    me.color_attributes.active_color = layer
    me.materials.clear()
    me.materials.append(h.plain('kit'))
bpy.ops.export_scene.gltf(filepath=str(OUT / 'gymkit.glb'), export_format='GLB', export_yup=True, export_texcoords=False, export_vertex_color='ACTIVE', export_active_vertex_color_when_no_material=True, export_animations=False)
(OUT / 'moves.json').write_text(json.dumps(dict(bones=BONES, fingers=FINGERS, moves=moves), separators=(',', ':')))
print(len(moves), (OUT / 'moves.json').stat().st_size, (OUT / 'gymkit.glb').stat().st_size)
