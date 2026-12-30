"""Салоны из открытых моделей: панель, двери, стойки и руль настоящей машины, как их видит водитель.
Запуск: python tools/build_cabins.py папка_с_моделями имя… --out папка. Откуда модели — README.
Начало координат — глаза водителя, нос машины в −Y, руль слева (+X); приборы, карту и магнитолу рисует игра (screen_dash, screen_map, screen_radio)."""
import math
import sys
from pathlib import Path

import bpy
import numpy as np
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree

import build_cars as cars
import build_open as opened
from cockpit_kit import CARS as OUT, ceiling, plane, rim, spoke
from kit3d import MATS, PARTS, lathe, mat, rbox, tube
from open_cars import CARS as BODIES

mat('screen_radio', (0, 8, 0), 0.4)
mat('screen_map', (0, 0, 8), 0.4)
mat('lining_beige', (166, 143, 114), 0.95)
for title, rough, metal in (('cab_soft', 0.8, 0), ('cab_skin', 0.52, 0), ('cab_gloss', 0.2, 0), ('cab_metal', 0.3, 0.85)):
    mat(title, (255, 255, 255), rough, metal)

SOFT, SKIN, GLOSS, METAL = 'cab_soft', 'cab_skin', 'cab_gloss', 'cab_metal'
grey = lambda v, m=SOFT: ((v, v, v), m)


def tinted(split, q, c, wheel):
    """Сводные модели: цвет, блеск и маска краски записаны в вершинах. Белое в салоне — серебристая отделка."""
    lum = c[:, :3].mean(1)
    out = np.where(q[:, 2:] < split, 0.085, 0.024) * (0.8 + 0.4 * np.clip(c[:, :1], 0, 1)) * np.ones((1, 3))  # верх панели чёрный, низ и двери серые
    shiny = ((lum > 0.5) | (c[:, 5] > 0.5)) & (abs(q[:, 0]) < 0.66)
    kind = np.where(shiny, METAL, SOFT)
    out[shiny] = 0.42
    if wheel is not None:
        out[:], kind[:] = 0.02, SKIN
        out[wheel], kind[wheel] = 0.4, METAL
    return out, kind


def two(split, silver=True):
    """Чёрный верх, серый низ; split — высота, где они встречаются."""
    return lambda o, t, q, c, wheel: tinted(split, q, c, wheel if silver or wheel is None else np.zeros(len(q), bool))


def flat(rules, rest=grey(0.03)):
    """Материал автора (начало имени) → цвет и вид."""
    def tone(o, t, q, c, wheel):
        (rgb, kind) = next((v for k, v in sorted(rules.items(), key=lambda x: -len(x[0])) if (o + '|' + t).find(k) >= 0), rest)
        if callable(rgb):
            return rgb(q, c), np.full(len(q), kind)
        return np.tile(rgb, (len(q), 1)).astype(float), np.full(len(q), kind)
    return tone


own = lambda k=1.0, top=1.0: lambda q, c: np.clip(c[:, :3] * k, 0.006, top)
BEIGE, BROWN, WOOD = (0.36, 0.26, 0.17), (0.2, 0.095, 0.04), (0.09, 0.03, 0.012)
# wheel — центр руля в машине (x, y, z), наклон и радиус (дальше уточняются по самой модели); eye — где глаза относительно руля
# dials, map, radio — (x, y, z, ширина, высота, наклон) экранов; cap — радиус накладки вместо знака; drop — лишнее: коробки (мин, макс) или имена
CABINS = {
    'kobalt': dict(eye=(0.52, 0.36), wheel=(0.297, -0.665, 0.817, 26, 0.165), tone=two(0.8), dials=(0.3, -0.925, 0.79, 0.25, 0.094, 26), radio=(-0.02, -0.818, 0.742, 0.15, 0.03, 24), cap=0.03, roof=(-0.52, 0.175), post=((0.425, -0.95, -0.2), (0.39, -0.74, -0.1), (0.355, -0.55, 0.0), (0.33, -0.36, 0.09), (0.31, -0.15, 0.185)), drop=(((-0.6, -1.1, 1.24), (0.6, 1.3, 1.8)),)),
    'matiz': dict(eye=(0.52, 0.375), wheel=(0.345, -0.41, 0.82, 26, 0.17), tone=two(0.84, False), dials=(0.345, -0.64, 0.897, 0.25, 0.094, 4), radio=(0.0, -0.56, 0.66, 0.15, 0.03, 10), fused=True),
    'onix': dict(stem=0.33, eye=(0.52, 0.39), wheel=(0.371, -0.53, 0.905, 15, 0.165), tone=flat({'primary': grey(0.018), 'onix_90_4': grey(0.3, METAL)}, grey(0.022)), dials=(0.372, -0.725, 0.9, 0.26, 0.0975, 15), map=(0.01, -0.68, 0.86, 0.16, 0.08, 8), back=(-1.0, 0.3, 0.85), roof=(-0.42, 0.24), cap=0.034),
    'korolla': dict(eye=(0.52, 0.37), wheel=(0.393, -0.575, 0.92, 18, 0.18), tone=flat({'main_paint': grey(0.3, METAL), 'M_Steering': ((own(0.6)), SKIN), 'M_dashboard': (own(1.0), SOFT), 'dark_plastic': grey(0.02), 'plastic1': grey(0.015, GLOSS), 'fabric_high': grey(0.32), 'grainy_gray': grey(0.3), 'seat_fabric': grey(0.04, SKIN), 'leather': grey(0.03, SKIN), 'Material.019': ((0.5, 0.01, 0.01), GLOSS)}),
                    dials=(0.376, -0.862, 0.958, 0.31, 0.116, 12), map=(-0.078, -0.735, 0.852, 0.168, 0.092, 0), roof=(-0.46, 0.25), cap=0.036),
    'kruzak': dict(stem=0.33, eye=(0.52, 0.4), wheel=(0.452, -0.56, 1.15, 18, 0.185), tone=flat({'BrownInterior': (BEIGE, SKIN), 'GrayInterior': grey(0.03), 'Black': grey(0.025), 'WhiteInterior': grey(0.35, METAL), 'WoodPanel': (WOOD, GLOSS), 'Metal': grey(0.4, METAL)}), dials=(0.452, -0.845, 1.182, 0.37, 0.139, 27), back=(-1.0, 0.4, 1.22), map=(0.016, -0.695, 1.215, 0.19, 0.1, 6), cap=0.036),
    'semerka': dict(stem=0.28, eye=(0.52, 0.37), wheel=(0.4, -0.55, 0.92, 20, 0.18), tone=flat({'Leather_1': (BEIGE, SKIN), 'Interior_1': (BEIGE, SOFT), 'Leather_3': grey(0.025, SKIN), 'Leather_2': grey(0.018, SKIN), 'Wood': (WOOD, GLOSS), 'Chrome': grey(0.5, METAL), 'Silver': grey(0.4, METAL), 'LightGray': grey(0.3, METAL)}), dials=(0.4, -0.845, 0.935, 0.4, 0.15, 20), map=(0.026, -0.79, 0.93, 0.2, 0.078, 20), cap=0.026, roof=(-0.5, 0.17), lining='lining_beige', post=((0.4, -0.98, -0.25), (0.345, -0.74, -0.14), (0.3, -0.55, -0.05), (0.27, -0.36, 0.04), (0.25, -0.12, 0.19)), drop=(((-0.63, -1.0, 1.27), (0.63, 1.3, 1.9)),)),
    'zhiga': dict(eye=(0.52, 0.375), wheel=(0.327, -0.56, 0.84, 20, 0.18), tone=flat({'Material.039': (own(0.5, 0.05), SKIN), 'INTERIOR': (own(0.3, 0.06), SOFT), 'Door_Plating': (own(0.35, 0.12), SKIN), 'Material': grey(0.3), 'Mirror': (own(0.2, 0.08), SKIN), 'Grill': grey(0.4, METAL)}), dials=(0.31, -0.768, 0.885, 0.42, 0.1575, 20), cap=0.03),
    'eshka': dict(stem=0.33, side=(0.8, -1.0, 0.3, 0.3, 0.95), eye=(0.52, 0.37), wheel=(0.381, -0.55, 0.875, 24, 0.185), tone=flat({'mat_salon': (own(0.14, 0.05), SOFT), 'mat_leather': (own(0.75), SKIN), 'mat_plastic': grey(0.03), 'mat_rubber': grey(0.02), 'chrome': grey(0.5, METAL), 'mat_body': grey(0.02)}), dials=(0.378, -0.765, 0.948, 0.36, 0.11, 20), map=(0.03, -0.75, 0.965, 0.21, 0.094, 12), back=(-0.95, 0.3, 0.9), drop=[((-0.95, -1.8, 0.8), (0.95, -1.02, 1.4))], roof=(-0.5, 0.27), ring=True),
    'rafik': dict(stem=0.33, eye=(0.52, 0.4), wheel=(0.413, -0.425, 1.045, 20, 0.18), tone=flat({}, grey(0.028)), dials=(0.415, -0.655, 1.155, 0.28, 0.105, 20), map=(0.014, -0.61, 1.125, 0.26, 0.135, 7)),
}


def sheet(p, n, rgb, kinds):
    """Россыпь треугольников с цветом → по детали на каждый вид поверхности."""
    for kind in np.unique(kinds):
        mine = kinds == kind
        a, m, c = p[mine], n[mine], rgb[mine]
        flat_, back = np.unique(np.concatenate([np.round(a.reshape(-1, 3), 5), np.round(m.reshape(-1, 3), 2)], 1), axis=0, return_inverse=True)
        back = back.reshape(-1, 3)
        good = (back[:, 0] != back[:, 1]) & (back[:, 1] != back[:, 2]) & (back[:, 0] != back[:, 2])
        me = bpy.data.meshes.new('m')
        me.from_pydata(flat_[:, :3].tolist(), [], back[good].tolist())
        tone = me.color_attributes.new('tone', 'FLOAT_COLOR', 'CORNER')
        corner = np.repeat(c[good], 3, 0) if c.ndim == 2 else c[good].reshape(-1, 3)
        tone.data.foreach_set('color', np.concatenate([corner, np.ones((len(corner), 1))], 1).astype('f').ravel())
        me.polygons.foreach_set('use_smooth', np.ones(len(me.polygons), bool))
        me.normals_split_custom_set(m[good].reshape(-1, 3).tolist())
        me.materials.append(MATS[kind])
        o = bpy.data.objects.new('o', me)
        bpy.context.collection.objects.link(o)
        PARTS.append(o)


def done(name):
    """Сшить, затенить и умножить тень на цвет."""
    o = cars.finish(name)
    me = o.data
    a = np.empty(len(me.loops) * 4, 'f')
    b = np.ones(len(me.loops) * 4, 'f')
    me.color_attributes['ao'].data.foreach_get('color', a)
    if 'tone' in me.color_attributes:
        me.color_attributes['tone'].data.foreach_get('color', b)
        b = b.reshape(-1, 4)
        b[b[:, :3].sum(1) == 0] = 1  # детали без своего цвета
        b = b.ravel()
    # тени в салоне мягче, чем под кузовом: свет приходит со всех окон
    out = (0.35 + 0.65 * a) * b
    me.color_attributes['ao'].data.foreach_set('color', out)
    if 'tone' in me.color_attributes:
        me.color_attributes.remove(me.color_attributes['tone'])
    me.color_attributes.active_color = me.color_attributes['ao']
    me.color_attributes.render_color_index = 0
    return o


def ease(p, n):
    """Нормали повёрнуты к водителю и сглажены по пологим местам: у моделей попроще грани видны."""
    face = np.cross(p[:, 1] - p[:, 0], p[:, 2] - p[:, 0])
    face /= np.linalg.norm(face, axis=1, keepdims=True) + 1e-12
    away = (face * p.mean(1)).sum(1) > 0  # начало координат — глаза
    p[away], n[away], face[away] = p[away][:, ::-1], n[away][:, ::-1], -face[away]
    bad = (n * face[:, None]).sum(2) < 0
    n[bad] *= -1
    return p, n, face


def build(name, folder, out):
    spec, body = CABINS[name], BODIES[name]
    names = sorted(body['names'], key=len, reverse=True)
    whole, panes = [], []
    for o, title, p, n, color, _ in opened.loose(body, folder):
        rule = next((body['names'][k] for k in names if title.removeprefix(body.get('prefix', '')).startswith(k)), None)
        color = np.asarray(color, float)
        if rule == 'car_glass' or 'glass' in title.lower() or rule in ('lens',):
            panes.append(p)
            continue
        m = bpy.data.materials.get(title)
        shader = m.node_tree.nodes.get('Principled BSDF') if m and m.node_tree else None
        if shader and color.std() < 1e-3 and color.shape[1] < 8:
            color = np.tile(np.array(shader.inputs[0].default_value[:3]), (len(p), 1))
        if color.shape[1] >= 8:
            clear = color[:, 3] < 0.5
            panes.append(p[clear])
            p, n, color = p[~clear], n[~clear], color[~clear]
        near = (abs(p[:, :, 0]).min(1) < 0.95) & (p[:, :, 1].min(1) < 1.3) & (p[:, :, 1].max(1) > -1.7) & (p[:, :, 2].max(1) > 0.2)
        if near.any():
            whole.append([o, title, p[near], n[near], color[near]])
    # руль: уточняем центр, плоскость и радиус по ободу
    cx, cy, cz, lean, R = spec['wheel']
    centre, axis = np.array([cx, cy, cz]), np.array([0, math.cos(math.radians(lean)), math.sin(math.radians(lean))])
    every = np.concatenate([w[2] for w in whole])
    if not spec.get('ring'):
        dots = every.reshape(-1, 3)
        for _ in range(12):
            d = dots - centre
            along = d @ axis
            r = np.linalg.norm(d - along[:, None] * axis, axis=1)
            hoop = dots[(abs(along) < 0.035) & (abs(r - R) < 0.028)]
            mean = hoop.mean(0)
            nrm = np.linalg.svd(hoop - mean, full_matrices=False)[2][2]
            nrm *= np.sign(nrm[1])
            nrm[0] = 0
            axis = axis * 0.5 + nrm / np.linalg.norm(nrm) * 0.5
            axis /= np.linalg.norm(axis)
            # центр: наименьшие квадраты окружности в плоскости
            u = np.array([1.0, 0, 0])
            v = np.cross(axis, u)
            a, b = (hoop - centre) @ u, (hoop - centre) @ v
            sol = np.linalg.lstsq(np.stack([2 * a, 2 * b, np.ones(len(a))], 1), a * a + b * b, rcond=None)[0]
            centre = centre + sol[0] * u + sol[1] * v + ((mean - centre) @ axis) * axis
            R = math.sqrt(sol[2] + sol[0] ** 2 + sol[1] ** 2)
    lean = math.atan2(axis[2], axis[1])
    dy, dz = spec.get('eye', (0.52, 0.425))
    eye = np.array([centre[0], centre[1] + dy, centre[2] + dz])
    print(f"CABIN {name}: руль {np.round(centre, 3).tolist()} R {R:.3f} наклон {lean:.3f}; глаза [{eye[0]:.2f}, {eye[2]:.2f}, {-eye[1]:.2f}]")
    # что крутится вместе с рулём: куски, целиком лежащие в его цилиндре
    turning = []
    for w in whole:
        q = w[2]
        d = q - centre
        along = d @ axis
        r = np.linalg.norm(d - along[..., None] * axis, axis=2)
        inside = (r < R + 0.03).all(1) & (abs(along) < 0.13).all(1)
        mark = opened.islands(q)
        some = np.unique(mark[inside])
        whole_in = [k for k in some if inside[mark == k].all()]
        got = np.isin(mark, whole_in)
        if spec.get('fused'):  # руль сросся с панелью: берём всё, что в его цилиндре
            got = (r < R + 0.03).all(1) & (along > -0.045).all(1) & (along < 0.11).all(1)
        turning.append(got)
    solid = np.concatenate([w[2][~t] for w, t in zip(whole, turning)])
    glass = np.concatenate(panes) if panes else np.zeros((0, 3, 3))
    tree = BVHTree.FromPolygons(solid.reshape(-1, 3).tolist(), np.arange(len(solid) * 3).reshape(-1, 3).tolist())
    window = BVHTree.FromPolygons(glass.reshape(-1, 3).tolist(), np.arange(len(glass) * 3).reshape(-1, 3).tolist())
    eyes = [Vector(eye + np.array(s)) for s in ((0, 0, 0), (0.05, 0, 0.03), (-0.05, 0, 0.05), (0, 0.22, -0.01), (0, 0.24, 0.03))]

    def seen(p):
        """Видно ли треугольник водителю и не через стекло ли."""
        keep = np.zeros(len(p), bool)
        middle = p.mean(1)
        for i in range(len(p)):
            if np.linalg.norm(middle[i] - eye) < 0.2:  # своё сиденье и подголовник
                continue
            cut = min(7, 1 + int(np.ptp(p[i], 0).max() / 0.07))
            spots = [Vector(middle[i])] + [Vector(middle[i] * 0.12 + p[i, k] * 0.88) for k in range(3)]
            if cut > 1:
                spots += [Vector((p[i, 0] * a + p[i, 1] * b + p[i, 2] * (cut - a - b)) / cut * 0.98 + middle[i] * 0.02) for a in range(cut + 1) for b in range(cut + 1 - a)]
            for s in spots:
                for e in eyes:
                    way = s - e
                    far = way.length
                    way /= far
                    if window.ray_cast(e, way, far - 0.004)[0] is None and tree.ray_cast(e, way, far - 0.004)[0] is None:
                        keep[i] = True
                        break
                if keep[i]:
                    break
        return keep

    drop, ready = spec.get('drop', ()), []
    for w, t in zip(whole, turning):
        p, n, c = w[2][~t], w[3][~t], w[4][~t]
        if not len(p):
            continue
        show = seen(p)
        q = p.mean(1)
        # салонное зеркало вешает игра
        a, b = ((eye + [-0.3 - eye[0], -1.4, -0.16], eye + [0.3 - eye[0], -0.15, 0.5]) if 'stem' in spec else (eye + [-0.28 - eye[0], -1.0, -0.16], eye + [0.28 - eye[0], -0.2, 0.32]))
        show &= ~opened.tiny(p, [(a, b)])
        show &= abs(q[:, 0]) < 0.86
        for a, b in (d for d in drop if len(d) == 2):
            show &= ~((q > a) & (q < b)).all(1)
        if not show.any():
            continue
        ready.append((w[0], w[1], q[show], p[show] - eye, n[show].copy(), c[show]))
    # крыша легковой висит прямо над глазами и закрывает зеркало и пол-улицы: поднимаем всё, что выше глаз, пока стекло не откроется
    every = np.concatenate([r[3] for r in ready])
    above = BVHTree.FromPolygons(every.reshape(-1, 3).tolist(), np.arange(len(every) * 3).reshape(-1, 3).tolist())
    edge = []
    for x in np.linspace(-0.45, 0.1, 12):
        for k in np.arange(0.0, 0.8, 0.01):
            hit = above.ray_cast(Vector((0, 0, 0)), Vector((x, -1, k)).normalized(), 1.6)[0]
            if hit:
                edge.append((0.37 - k) * -hit.y)
                break
    more = max(0, min(0.3, float(np.median(edge or [0]))))
    print('CABIN', name, 'подъём крыши', round(more, 3))

    def lift(p):
        k = np.clip((p[..., 2] + 0.05) / 0.08, 0, 1)
        p[..., 2] += more * k * k * (3 - 2 * k)
        return p
    for title, rule, q, p, n, c in ready:
        rgb, kinds = spec['tone'](title, rule, q, c, None)
        p, n, _ = ease(lift(p), n)
        # ножка чужого зеркала посреди лобового стекла: на её месте висит наше зеркало
        m = p.mean(1)
        clear = ~((abs(m[:, 0] + eye[0]) < 0.24) & (m[:, 1] < -0.2) & (m[:, 2] > m[:, 1] * 0.12) & (m[:, 2] < -m[:, 1] * spec.get('stem', 0)))
        if clear.any():
            sheet(p[clear], n[clear], rgb[clear] if len(np.shape(rgb)) == 2 else rgb, kinds[clear] if np.shape(kinds) else kinds)
    screens = [('dials', 'screen_dash'), ('map', 'screen_map'), ('radio', 'screen_radio')]
    for key, material in screens:
        if key in spec:
            x, y, z, w, h, tilt = spec[key]
            plane(material, (w, h), tuple(np.array([x, y, z]) - eye), -math.radians(tilt))
            if key == 'dials':  # чёрная стенка за приборами
                rbox('under', (w + 0.05, 0.004, h + 0.03), tuple(np.array([x, y - 0.012, z - 0.004]) - eye), 0.001, 1, rot=(-math.radians(tilt), 0, 0))
    if 'back' in spec:  # за проёмами панели темно
        y, z0, z1 = spec['back']
        rbox('under', (1.5, 0.01, z1 - z0), tuple(np.array([0, y, (z0 + z1) / 2]) - eye), 0.001, 1)
    if 'side' in spec:  # за щелями в двери темно
        x, y0, y1, z0, z1 = spec['side']
        rbox('under', (0.01, y1 - y0, z1 - z0), tuple(np.array([x, (y0 + y1) / 2, (z0 + z1) / 2]) - eye), 0.001, 1)
    if 'post' in spec:  # обивка стойки: у модели её верх рваный
        for m in (lambda x: x, lambda x: -2 * eye[0] - x):  # левая и правая
            tube(spec.get('lining', 'lining'), [(m(x), y, z) for x, y, z in spec['post']], 0.038, 10, 5)
    if 'roof' in spec:  # потолок там, где автор его не доделал: (передняя кромка, высота над глазами)
        ceiling(spec.get('lining', 'lining'), -eye[0], 0.7, *spec['roof'], extras=name in ('kobalt', 'semerka'))
    o = done(f'cockpit_{name}')
    # всё, что стало салоном: рамки окон и панель не должны просвечивать с изнанки
    turn = Matrix.Rotation(-lean, 4, 'X')
    R3 = np.array(turn)[:3, :3]
    for w, t in zip(whole, turning):
        if not t.any():
            continue
        p, n, c = (w[2][t] - centre) @ R3.T, w[3][t] @ R3.T, w[4][t]
        q = p.mean(1)
        r = np.hypot(q[:, 0], q[:, 2])
        if spec.get('cap'):  # знак марки на подушке
            sign = np.zeros(len(p), bool)
            mark = opened.islands(p)
            for k in np.unique(mark[(r < 0.05)]):
                mine = p[mark == k].reshape(-1, 3)
                if np.hypot(mine[:, 0], mine[:, 2]).max() < 0.062 and mine[:, 1].max() > 0 and np.ptp(mine[:, 1]) < 0.03:
                    sign |= mark == k
            p, n, c, q, r = p[~sign], n[~sign], c[~sign], q[~sign], r[~sign]
        if not len(p):
            continue
        spokes = (r > 0.075) & (r < R - 0.028) & (q[:, 1] > -0.012) & (abs(q[:, 2]) < 0.05) if body['names'].get('car') or spec['tone'].__name__ == '<lambda>' else None
        rgb, kinds = spec['tone'](w[0], w[1], q, c, spokes)
        face = np.cross(p[:, 1] - p[:, 0], p[:, 2] - p[:, 0])
        flip = (face * n.mean(1)).sum(1) < 0
        p[flip], n[flip] = p[flip][:, ::-1], n[flip][:, ::-1]
        sheet(p, n, rgb, kinds)
    if spec.get('ring'):
        mercedes_wheel()
    elif spec.get('cap'):
        rows = np.concatenate([np.array([v.co for v in o.data.vertices]) for o in PARTS])
        top = rows[np.hypot(rows[:, 0], rows[:, 2]) < 0.03][:, 1].max()
        r = spec['cap']
        lathe('button', [(r, top - 0.012), (r, top - 0.001), (r * 0.9, top + 0.002), (0.0, top + 0.003)], (0, 0, 0), 28, rot=(math.radians(-90), 0, 0))
    done(f'steering_{name}')
    cars.save(Path(out) / f'cockpit_{name}.glb', [f'cockpit_{name}', f'steering_{name}'])


def mercedes_wheel():
    """Руль для салона, у которого автор его не положил: четыре спицы, круглая подушка, серебристые вставки."""
    rim(0.185)
    lathe('button', [(0.074, -0.028), (0.077, -0.004), (0.071, 0.014), (0.05, 0.023), (0.0, 0.027)], (0, 0, 0), 44, rot=(math.radians(-90), 0, 0))
    for s in (-1, 1):
        spoke([(s * 0.055, 0, 0.012), (s * 0.176, 0, 0.026)], 0.032, 0.022)
        spoke([(s * 0.08, 0, 0.0145), (s * 0.166, 0, 0.0245)], 0.021, 0.014, 'trim_silver', 0.004, 0.003)
        spoke([(s * 0.035, 0, -0.045), (s * 0.098, 0, -0.15)], 0.024, 0.019)
        for k in (-1, 1):
            rbox('piano', (0.018, 0.005, 0.012), (s * 0.118 + k * 0.011, 0.0145, 0.019), 0.003, 2)


if __name__ == '__main__':
    arg = sys.argv[1:]
    out = arg[arg.index('--out') + 1] if '--out' in arg else OUT
    for name in [a for a in arg if a in CABINS]:
        build(name, arg[0], out)
