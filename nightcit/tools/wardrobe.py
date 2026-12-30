"""Гардероб: вещи, которые покупают, — отдельным файлом public/models/wear_{male,female}.glb, чтобы первый вход не тяжелел.
Зовётся из build_characters.py: WEAR=1 python tools/build_characters.py путь/к/mpfb2. k — всё, что там уже построено: тело, кости, cloth, skirt, make."""
import math
from types import SimpleNamespace

import bmesh
import bpy
import numpy as np
from mathutils import Matrix, Vector

MATS = {'velvet': ((120, 24, 40), 0.75), 'satin': ((150, 30, 60), 0.32), 'fur': ((122, 98, 76), 1.0), 'suit': ((18, 19, 24), 0.7), 'lapel': ((10, 10, 13), 0.28),
        'leather': ((30, 26, 25), 0.42), 'gold': ((226, 176, 72), 0.25), 'felt': ((240, 236, 226), 0.95), 'lens': ((10, 11, 14), 0.08), 'sport': ((30, 60, 140), 0.6), 'veil': ((244, 240, 234), 0.7)}


def sew(space, material):
    k = SimpleNamespace(**space)
    for name, (rgb, rough) in MATS.items():
        k.mats[name] = material(name, rgb, rough)
    for name in ('gold',):
        k.mats[name].node_tree.nodes['Principled BSDF'].inputs['Metallic'].default_value = 0.9
    cloth, skirt, rings, make, block, neckline, parts, arm, mid_y, around = k.cloth, k.skirt, k.rings, k.make, k.block, k.neckline, k.parts, k.arm, k.mid_y, k.around
    female, neck, hips, waist_z, hips_z, knee_z, eye_z, eye_y, crest, co = k.gender == 'female', k.neck, k.hips, k.waist_z, k.hips_z, k.knee_z, k.eye_z, k.eye_y, k.crest, k.co
    upper = parts['torso'] + parts['upperarm'] + parts['head'] + parts['hips']
    full = k.shoulders + parts['forearm']
    chest = {'spine_03': 1.0}
    rng = np.random.default_rng(11)

    def fluff(ob, deep=0.012, cuts=1):
        """мех: поверхность гуще и разлохмачена"""
        bm = bmesh.new()
        bm.from_mesh(ob.data)
        if cuts:
            bmesh.ops.subdivide_edges(bm, edges=bm.edges[:], cuts=cuts, use_grid_fill=True, smooth=0.3)
            bmesh.ops.triangulate(bm, faces=[f for f in bm.faces if len(f.verts) > 4])
        bm.normal_update()
        for v, r in zip(bm.verts, rng.random(len(bm.verts))):
            v.co += v.normal * deep * (r - 0.35) + Vector((0, 0, -deep * 0.5 * r))
        bm.to_mesh(ob.data)
        bm.free()
        for p in ob.data.polygons:
            p.use_smooth = True
        return ob

    def side_of(side):
        sign = 1 if side == 'l' else -1
        wrist, elbow, top = (arm.bones[f'{b}_{side}'].head_local for b in ('hand', 'lowerarm', 'upperarm'))
        axis = (wrist - elbow).normalized()
        one = axis.orthogonal().normalized()
        return SimpleNamespace(sign=sign, wrist=wrist, elbow=elbow, top=top, axis=axis, one=one, two=axis.cross(one),
                               fore=[f for f in parts['forearm'] if k.center(f).x * sign > 0])

    def cuff(name, side, mat, offset, low, high, fuzzy=0):
        s = side_of(side)
        along = lambda c: (s.wrist - c).dot(s.axis)
        ob = cloth(f'{name}_{side}', s.fore, mat, offset, keep=lambda c: min(along(c) - low, high - along(c)),
                   uvf=lambda c: ((math.atan2((c - s.wrist).dot(s.two), (c - s.wrist).dot(s.one)) / math.tau + 0.5) * k.AROUND, (along(c) - low) / (high - low)))
        return fluff(ob, fuzzy) if fuzzy else ob

    arms = {side: side_of(side) for side in 'lr'}

    def slim(offset, end):  # толщина ткани: у запястья рукав уже
        def thick(c):
            s = arms['l' if c.x > 0 else 'r']
            if abs(c.x) < 0.2 or c.z < hips - 0.1:
                return offset
            t = max(0.0, min(1.0, 1 - (s.wrist - c).dot(s.axis) / (s.wrist - s.elbow).length))
            return offset + (end - offset) * t * t
        return thick

    # распашная одежда: полы сходятся у пояса и чуть расходятся к вороту
    def gap(c, wide=0.022, flare=0.16):
        return abs(c.x) - wide - max(0.0, c.z - waist_z) * flare

    def open_cut(hem, wide=0.022, flare=0.16):
        def keep(c):
            is_arm = abs(c.x) > 0.19 and c.z > hips + 0.2
            if is_arm:
                return neckline(c)
            return min(neckline(c), c.z - hem, gap(c, wide, flare) if c.y < mid_y else 1.0)
        return keep

    def front_band(name, mat, offset, hem, width, wide=0.022, flare=0.16, fuzzy=0, rounds=14):
        ob = cloth(name, full, mat, offset, rounds, keep=lambda c: min(gap(c, wide, flare), width - gap(c, wide, flare), c.z - hem, neckline(c), mid_y - c.y),
                   uvf=lambda c: (c.z * 14, gap(c, wide, flare) / width))
        return fluff(ob, fuzzy) if fuzzy else ob

    # белая рубашка со стойкой — под шапан, ішік и кожанку
    cloth('under', k.shoulders, 'shirt', 0.024, 12, keep=lambda c: min(neckline(c), c.z - hips + 0.0, 0.16 - abs(c.x)))
    nk = Vector((0, neck.y - 0.004, neck.z))
    up = lambda dz, dy=0.0: nk + Vector((0, dy, dz))
    neck_w = {'neck_01': 0.45, 'spine_03': 0.55}
    rings('under_neck', [(up(-0.012), 0.082, 0.084, 0.018), (up(0.012), 0.074, 0.077, 0.015), (up(0.034), 0.068, 0.072, 0.012), (up(0.032), 0.06, 0.064, 0.012)], 'shirt', neck_w)

    # ---------- кісе белбеу: кожаный пояс с золотыми бляхами ----------
    hx, hy, cy = k.ring_extent(waist_z)
    waist = {'pelvis': 0.5, 'spine_01': 0.5}

    def belt(name, pad, mat='leather', plates=14, tall=0.024):
        rx, ry = hx + pad, hy + pad
        mid = lambda dz: Vector((0, cy, waist_z + 0.02 + dz))
        rings(name, [(mid(-tall), rx - 0.004, ry - 0.004, 0), (mid(-tall), rx + 0.004, ry + 0.004, 0), (mid(tall), rx + 0.004, ry + 0.004, 0), (mid(tall), rx - 0.004, ry - 0.004, 0)], mat, waist, 40)
        if not plates:
            return
        vl, fl = [], []
        for i in range(plates + 1):
            a = i / plates * math.tau - math.pi / 2
            big = i == 0
            if i == plates:
                break
            at = Vector((math.cos(a) * (rx + 0.005), cy + math.sin(a) * (ry + 0.005), waist_z + 0.02))
            out = Vector((math.cos(a) / rx, math.sin(a) / ry, 0)).normalized()
            across, m = Vector((-out.y, out.x, 0)), 10
            r = 0.03 if big else 0.015
            base = len(vl)
            vl.append(at + out * 0.012)
            for ring, h in ((0.55, 0.011), (1.0, 0.004), (1.02, -0.002)):
                vl += [at + across * (math.cos(j / m * math.tau) * r * ring * (1.25 if big else 1)) + Vector((0, 0, math.sin(j / m * math.tau) * r * ring)) + out * h for j in range(m)]
            fl += [[base, base + 1 + j, base + 1 + (j + 1) % m] for j in range(m)]
            fl += [[base + 1 + q * m + j, base + 1 + (q + 1) * m + j, base + 1 + (q + 1) * m + (j + 1) % m, base + 1 + q * m + (j + 1) % m] for q in range(2) for j in range(m)]
        make(f'{name}_gold', vl, fl, [waist] * len(vl), lambda _n: 'gold')

    # ---------- етік: сапоги до колена с узором по верху ----------
    ankle = arm.bones['foot_l'].head_local.z
    boot_top = knee_z - 0.05
    cloth('etik', parts['shin'], 'leather', 0.026, 4, keep=lambda c: min(boot_top - c.z, c.z - ankle + 0.02))
    legs = {s: arm.bones[f'calf_{s}'].head_local for s in 'lr'}
    cloth('etik_orn', parts['shin'], 'orn', 0.0285, 4, keep=lambda c: min(boot_top + 0.002 - c.z, c.z - boot_top + 0.036),
          uvf=lambda c: ((math.atan2(c.x - legs['l' if c.x > 0 else 'r'].x, c.y - legs['l'].y) / math.tau + 0.5) * k.AROUND, (c.z - boot_top + 0.036) / 0.038))

    # ---------- VIP-шапан: бархат, широкая золотая кайма, узор во всю спину ----------
    if not female:
        cloth('shapan', full, 'velvet', slim(0.04, 0.034), 14, keep=open_cut(waist_z - 0.03))
        front_band('shapan_orn', 'orn', 0.043, waist_z - 0.03, 0.05)
        skirt('shapan_low', knee_z - 0.16, 0.12, 'velvet', open_front=True, band=3, pad=0.036)
        for side in 'lr':
            cuff('shapan_cuff', side, 'orn', 0.041, 0.0, 0.085)
        spine = arm.bones['spine_03'].head_local.z + 0.11
        cloth('shapan_back', full, 'orn', 0.043, 14, keep=lambda c: min(0.125 - math.hypot(c.x, c.z - spine), c.y - mid_y), uvf=lambda c: (c.x / 0.23 + 0.5, (c.z - spine) / 0.23 + 0.5))
        rings('shapan_neck', [(up(-0.03), 0.135, 0.092, 0.03), (up(-0.004), 0.098, 0.1, 0.022), (up(0.038), 0.082, 0.087, 0.014), (up(0.038), 0.076, 0.081, 0.014)], 'orn', neck_w)
        belt('kise', 0.062)

    # ---------- ішік: шуба на волчьем меху; у девушек — меховая шубка ----------
    main = 'fur' if female else 'velvet'
    ob = cloth('ishik', full, main, slim(0.048, 0.04), 14, keep=open_cut(waist_z - 0.03, 0.012, 0.08))
    if female:
        fluff(ob, 0.018)
    ob = skirt('ishik_low', knee_z - (0.02 if female else 0.18), 0.11, main, open_front=True, pad=0.046, front='fur')
    if female:
        fluff(ob, 0.018, 0)
    front_band('ishik_front', 'fur', 0.06, waist_z - 0.03, 0.055, 0.006, 0.08, 0.02)
    for side in 'lr':
        cuff('ishik_cuff', side, 'fur', 0.054, 0.0, 0.085, 0.02)
    shawl = lambda c: min(neckline(c) + 0.012, 0.075 - neckline(c) - 0.05 * max(0.0, (mid_y - c.y) * -6), 0.17 - abs(c.x), abs(c.x) - 0.012 if c.y < mid_y else 1.0)
    fluff(cloth('ishik_collar', k.shoulders, 'fur', 0.074, 12, keep=shawl), 0.026)
    if not female:  # меховая опушка по подолу
        rx, ry = hx, hy
        hem = knee_z - 0.18
        a, b, c2 = k.ring_extent(hips_z)
        leg = {'thigh_l': 0.42, 'thigh_r': 0.42, 'pelvis': 0.16}
        path = [(Vector((0, c2, hem + dz)), a + 0.046 + 0.11 + out, b + 0.046 + 0.11 + out, 0) for dz, out in ((0.05, -0.006), (0.045, 0.02), (0.0, 0.028), (-0.035, 0.018), (-0.035, -0.006))]
        fluff(rings('ishik_hem', path, 'fur', leg, 40), 0.018)

    # ---------- кожаная куртка ----------
    cloth('kosuha', full, 'leather', slim(0.032, 0.018), 12, keep=open_cut(hips, 0.012, 0.2))
    front_band('kosuha_lapel', 'leather', 0.042, neck.z - 0.16, 0.055, 0.014, 0.24, rounds=12)
    rings('kosuha_neck', [(up(-0.03), 0.132, 0.09, 0.03), (up(0.0), 0.097, 0.1, 0.02), (up(0.034, 0.006), 0.098, 0.1, 0.02), (up(0.026, 0.006), 0.108, 0.108, 0.02)], 'leather', neck_w)
    rx, ry, by = k.ring_extent(hips + 0.02)
    rings('kosuha_belt', [(Vector((0, by, hips + z)), rx + 0.02 + o, ry + 0.026 + o, 0) for z, o in ((-0.004, -0.006), (-0.004, 0.004), (0.036, 0.004), (0.036, -0.006))], 'leather', {'pelvis': 1.0}, 40)

    # ---------- спортивный костюм с узором вдоль рукавов и штанин ----------
    cloth('sport_top', full, 'sport', slim(0.03, 0.014), 12, keep=k.top_cut(hips - 0.03))
    cloth('sport_low', parts['torso'] + parts['hips'] + parts['thigh'] + parts['shin'], 'sport', 0.021, 6, keep=lambda c: min(hips + 0.06 - c.z, c.z - ankle - 0.01))
    rings('sport_neck', [(up(-0.03), 0.13, 0.09, 0.03), (up(0.002), 0.094, 0.097, 0.02), (up(0.012), 0.084, 0.087, 0.016), (up(0.044), 0.08, 0.084, 0.013), (up(0.04), 0.073, 0.077, 0.013)], 'sport', neck_w)
    cloth('sport_zip', full, 'zip', 0.0325, 12, keep=lambda c: min(0.005 - abs(c.x), neckline(c), c.z - hips + 0.02, mid_y - c.y))
    for side in 'lr':
        s = side_of(side)
        way = (s.wrist - s.top).normalized()
        outer = Vector((-way.z, 0, way.x)) * (1 if (-way.z) * s.sign > 0 else -1)

        def lane(c, chain, outer):  # ломаная вдоль костей: (насколько снаружи, поперёк, вдоль)
            best = None
            run = 0.0
            for a, b in zip(chain, chain[1:]):
                d = b - a
                t = max(0.0, min(1.0, (c - a).dot(d) / d.dot(d)))
                off = c - (a + d * t)
                if best is None or off.length < best[0]:
                    best = (off.length, off.dot(outer), off.y, run + d.length * t)
                run += d.length
            return best[1:]
        arm_line = [s.top, s.elbow, s.wrist]
        cloth(f'sport_arm_{side}', full, 'orn', lambda c: slim(0.0325, 0.0165)(c), 12, keep=lambda c, s=s, line=arm_line, o=outer: min(0.015 - abs(lane(c, line, o)[1]), lane(c, line, o)[0], c.x * s.sign - 0.17, (s.wrist - c).dot(s.axis) - 0.02) if c.x * s.sign > 0 else -1,
              uvf=lambda c, line=arm_line, o=outer: (lane(c, line, o)[2] * 16, lane(c, line, o)[1] / 0.03 + 0.5))
        leg_line = [arm.bones[f'{b}_{side}'].head_local for b in ('thigh', 'calf', 'foot')]
        leg_line[0] = leg_line[0] + Vector((0.02 * s.sign, 0, 0.1))
        o2 = Vector((s.sign, 0, 0))
        cloth(f'sport_leg_{side}', parts['torso'] + parts['hips'] + parts['thigh'] + parts['shin'], 'orn', 0.0235, 6,
              keep=lambda c, s=s, line=leg_line, o=o2: min(0.016 - abs(lane(c, line, o)[1]), lane(c, line, o)[0] - 0.01, hips + 0.03 - c.z, c.z - ankle - 0.03) if c.x * s.sign > 0 else -1,
              uvf=lambda c, line=leg_line, o=o2: (c.z * 16, lane(c, line, o)[1] / 0.032 + 0.5))

    if not female:
        # ---------- смокинг ----------
        deep = neck.z - 0.29
        vee = lambda c: abs(c.x) - 0.004 - max(0.0, c.z - deep) * 0.27
        cut = k.top_cut(hips - 0.06)
        cloth('tux', full, 'suit', slim(0.029, 0.014), 10, keep=lambda c: min(cut(c), vee(c) if c.y < mid_y and c.z > deep else 1.0))
        cloth('tux_lapel', full, 'lapel', 0.0325, 10, keep=lambda c: min(vee(c), 0.012 + 0.036 * min(1, max(0.0, c.z - deep) / 0.12) - vee(c), neckline(c), c.z - deep, mid_y - c.y))
        cloth('tux_shirt', full, 'shirt', 0.0255, 10, keep=lambda c: min(neckline(c), c.z - deep + 0.03, 0.12 - abs(c.x), mid_y - c.y))
        rings('tux_neck', [(up(-0.03), 0.118, 0.086, 0.03), (up(0.0), 0.084, 0.087, 0.018), (up(0.03), 0.071, 0.075, 0.013), (up(0.028), 0.064, 0.068, 0.013)], 'shirt', neck_w)
        cloth('tux_low', parts['torso'] + parts['hips'] + parts['thigh'] + parts['shin'], 'suit', 0.017, 6, keep=lambda c: hips + 0.1 - c.z)
        front_y = lambda z: min(co[i].y for f in parts['torso'] for i in f if abs(co[i].z - z) < 0.02 and abs(co[i].x) < 0.05)
        ty = front_y(neck.z - 0.02) - 0.028
        for s in (-1, 1):  # бабочка
            pts = [(0.004, 0.008), (0.05, 0.024), (0.054, 0.0), (0.05, -0.024), (0.004, -0.008)]
            vl = [Vector((s * x, ty - d, neck.z - 0.016 + z)) for d in (0.0, 0.012) for x, z in pts]
            make(f'tux_bow_{"l" if s > 0 else "r"}', vl, [[0, 1, 2, 3, 4], [9, 8, 7, 6, 5], *[[i, (i + 1) % 5, 5 + (i + 1) % 5, 5 + i] for i in range(5)]], [neck_w] * 10, lambda _n: 'lapel')
        block('tux_knot', Vector((0, ty - 0.008, neck.z - 0.016)), (0.018, 0.016, 0.02), 'lapel', neck_w, 0.004)
        for n, z in enumerate((deep - 0.02, deep - 0.085)):
            block(f'tux_button_{n}', Vector((0.0, front_y(z) - 0.037, z)), (0.014, 0.006, 0.014), 'lapel', {'spine_02': 1.0}, 0.003)
        pocket = neck.z - 0.17
        py = min(co[i].y for f in parts['torso'] for i in f if abs(co[i].z - pocket) < 0.02 and 0.08 < co[i].x < 0.13)
        block('tux_square', Vector((0.105, py - 0.03, pocket)), (0.05, 0.008, 0.02), 'shirt', chest, 0.003)
    else:
        # ---------- жібек көйлек: платье в пол, оборки, бархатный камзол из общего набора ----------
        cloth('royal', full, 'satin', slim(0.028, 0.02), 14, keep=k.top_cut(waist_z - 0.03))
        skirt('royal_low', ankle + 0.02, 0.2, 'satin', rows=18, band=2)
        for n, (top, low, wide) in enumerate(((knee_z + 0.06, knee_z - 0.1, 0.02), (knee_z - 0.12, ankle + 0.12, 0.026))):  # две оборки
            seg, rows, vl, wl = 60, 3, [], []
            a, b, yy = k.ring_extent(hips_z)
            total = waist_z - (ankle + 0.02)
            for r in range(rows + 1):
                z = top + (low - top) * r / rows
                flare = 0.2 * (waist_z - z) / total
                for s in range(seg):
                    q = math.tau * s / seg
                    wave = 1 + (0.03 * math.sin(q * 15) * r / rows)
                    o = 0.022 + flare + 0.006 + wide * r / rows
                    vl.append(Vector(((a + o) * math.cos(q) * wave, yy + (b + o) * math.sin(q) * wave, z)))
                    left = min(1.0, max(0.0, 0.5 + vl[-1].x / 0.14))
                    bone = 'calf' if z < knee_z else 'thigh'
                    wl.append({'pelvis': 0.15, f'{bone}_l': 0.85 * left, f'{bone}_r': 0.85 * (1 - left)})
            make(f'royal_frill_{n}', vl, [[r * seg + s, (r + 1) * seg + s, (r + 1) * seg + (s + 1) % seg, r * seg + (s + 1) % seg] for r in range(rows) for s in range(seg)], wl, lambda _n: 'satin')
        for side in 'lr':
            cuff('royal_cuff', side, 'orn', 0.026, 0.0, 0.07)
        belt('royal_belt', 0.05, 'gold', 12, 0.016)
        # золотое нагрудное украшение
        rings('royal_neck', [(up(-0.03), 0.125, 0.088, 0.03), (up(0.0), 0.09, 0.092, 0.02), (up(0.026), 0.076, 0.08, 0.014), (up(0.024), 0.07, 0.074, 0.014)], 'orn', neck_w)
        cloth('royal_onir', full, 'orn', 0.0305, 14, keep=lambda c: min(neckline(c), 0.055 - abs(c.x), c.z - neck.z + 0.17, mid_y - c.y), uvf=lambda c: (c.x / 0.11 + 0.5, (c.z - neck.z) / 0.11))

        # ---------- вечернее платье ----------
        bare = lambda c: min(neck.z - 0.055 - c.z + 0.06 * min(1, max(0, abs(c.x) - 0.035) / 0.05) - 0.3 * max(0.0, abs(c.x) - 0.1), 0.17 - abs(c.x), c.z - waist_z + 0.03)
        cloth('gown', parts['torso'] + parts['hips'] + parts['upperarm'], 'satin', 0.022, 10, keep=bare)
        skirt('gown_low', ankle + 0.01, 0.07, 'satin', rows=16, pad=0.014)
        belt('gown_belt', 0.024, 'gold', 0, 0.01)
        cloth('gown_skin', parts['torso'] + parts['upperarm'], 'skin', 0.0)  # открытые плечи
        cloth('gown_necklace', parts['torso'] + parts['head'], 'gold', 0.004, keep=lambda c: min(neckline(c) - 0.03, 0.036 - neckline(c), mid_y + 0.01 - c.y))

    # ---------- головные уборы ----------
    head = {'head': 1.0}
    crown = [f for f in parts['head'] if k.center(f).z > eye_z - 0.03]
    rim = eye_z + (0.06 if female else 0.052)
    lift = 0.03 if female else 0.02
    skull = [co[i] for f in parts['head'] for i in f if abs(co[i].z - rim) < 0.02]
    sx, y0, y1 = max(abs(p.x) for p in skull), min(p.y for p in skull), max(p.y for p in skull)
    mid = Vector((0, (y0 + y1) / 2, rim))
    ax, ay = sx + lift, (y1 - y0) / 2 + lift

    def roll(name, r, dz=0.0, tall=1.0, mat='fur', fuzzy=0.02):  # меховой валик вокруг головы
        n = 8
        path = [(mid + Vector((0, 0, dz + math.sin(a) * r * tall)), ax + math.cos(a) * r, ay + math.cos(a) * r, 0.0) for a in (i / n * math.tau for i in range(n + 1))]
        ob = rings(name, path, mat, head, 36)
        return fluff(ob, fuzzy) if fuzzy else ob

    high = lambda add, sharp: (lambda c: lift + add * max(0.0, 1 - (crest - c.z) / 0.09) ** sharp)
    # бөрік: бархатный купол с узором и мехом по краю
    cloth('borik', crown, 'velvet', high(0.05, 1.2), 6, keep=lambda c: c.z - rim)
    cloth('borik_orn', crown, 'orn', lambda c: lift + 0.004, 6, keep=lambda c: min(c.z - rim - 0.026, rim + 0.058 - c.z), uvf=lambda c: (around(c) * 1.5, (c.z - rim - 0.026) / 0.032))
    roll('borik_fur', 0.024, 0.004)
    block('borik_top', Vector((0, mid.y + 0.012, crest + lift + 0.055)), (0.016, 0.016, 0.022), 'gold', head, 0.006)
    # тымақ: мех закрывает уши и затылок
    cloth('tymaq', crown, 'velvet', high(0.035, 1.0), 6, keep=lambda c: c.z - rim)
    roll('tymaq_fur', 0.032, 0.008, 1.15)
    for side, s in (('l', 1), ('r', -1)):
        vl, fl = [], []
        for r in range(6):
            t = r / 5
            for a, b in ((-1, 0), (0, 0.7), (1, 0), (0, -0.5)):
                w = 0.05 * (1 - 0.35 * t * t)
                vl.append(Vector((s * (ax + 0.004 + 0.02 * t + b * 0.028), mid.y + 0.012 + a * w, rim - 0.005 - t * 0.17)))
        fl = [[r * 4 + i, r * 4 + (i + 1) % 4, r * 4 + 4 + (i + 1) % 4, r * 4 + 4 + i] for r in range(5) for i in range(4)] + [[20, 21, 22, 23]]
        fluff(make(f'tymaq_ear_{side}', vl, fl, [head] * len(vl), lambda _n: 'fur'), 0.02, 3)
    back = [Vector((math.cos(a) * (ax + 0.02 + d), mid.y + math.sin(a) * (ay + 0.02 + d), rim - t * 0.13 + 0.01)) for d in (0.0, 0.03) for t in (0, 0.33, 0.66, 1) for a in (math.radians(25 + i * 13) for i in range(11))]
    quads = [[d * 44 + r * 11 + i, d * 44 + r * 11 + i + 1, d * 44 + r * 11 + i + 12, d * 44 + r * 11 + i + 11] for d in (0, 1) for r in range(3) for i in range(10)]
    fluff(make('tymaq_back', back, quads, [head] * len(back), lambda _n: 'fur'), 0.018, 2)
    if not female:  # айыр қалпақ: белый войлок, поля вверх, чёрный узор
        rows = [(0.0, 0.0), (0.05, -0.004), (0.11, -0.022), (0.17, -0.052), (0.215, -0.088)]
        path = [(mid + Vector((0, 0.004, dz)), ax + o, ay + o, 0.0) for dz, o in rows]
        rings('qalpaq', path, 'felt', head, 40, True)
        for nm, m, d in (('qalpaq_brim', 'felt', 0.0), ('qalpaq_orn', 'orn', 0.003)):
            vl, fl, uv, seg = [], [], [], 48
            for r in range(3):
                for s in range(seg):
                    q = math.tau * s / seg
                    split = 0.35 + 0.65 * min(1, abs(math.sin(q / 2 + math.pi / 4)) * 2.2)  # разрезы спереди и сзади
                    o = 0.006 + 0.02 * r + d
                    vl.append(mid + Vector((math.cos(q) * (ax + o), math.sin(q) * (ay + o), -0.012 + (0.045 * r) * split)))
            for r in range(2):
                for s in range(seg):
                    fl.append([r * seg + s, r * seg + (s + 1) % seg, (r + 1) * seg + (s + 1) % seg, (r + 1) * seg + s])
                    uv.append([(s / seg * 10, r / 2), ((s + 1) / seg * 10, r / 2), ((s + 1) / seg * 10, (r + 1) / 2), (s / seg * 10, (r + 1) / 2)])
            make(nm, vl, fl, [head] * len(vl), lambda _n, m=m: m, uv)
    else:  # сәукеле: высокий конус, золото и фата
        rows = [(-0.01, 0.0), (0.06, -0.006), (0.13, -0.03), (0.2, -0.058), (0.25, -0.082)]
        path = [(mid + Vector((0, 0.01 * i, dz)), ax + o, ay + o, 0.0) for i, (dz, o) in enumerate(rows)]
        rings('saukele', path, 'velvet', head, 40, True)
        for n, (z0, z1, o0, o1, y) in enumerate(((0.0, 0.04, 0.003, 0.0, 0.0), (0.1, 0.13, -0.014, -0.026, 0.018), (0.2, 0.225, -0.054, -0.066, 0.031))):
            vl, fl, uv, seg = [], [], [], 44
            for z, o in ((z0, o0), (z1, o1)):
                vl += [mid + Vector((math.cos(q) * (ax + o + 0.003), y + math.sin(q) * (ay + o + 0.003), z)) for q in (math.tau * s / seg for s in range(seg))]
            for s in range(seg):
                fl.append([s, (s + 1) % seg, seg + (s + 1) % seg, seg + s])
                uv.append([(s / seg * 9, 0), ((s + 1) / seg * 9, 0), ((s + 1) / seg * 9, 1), (s / seg * 9, 1)])
            make(f'saukele_orn_{n}', vl, fl, [head] * len(vl), lambda _n: 'orn', uv)
        roll('saukele_rim', 0.012, -0.006, 1.0, 'fur', 0.01)
        vl, fl, wl, cols, rws = [], [], [], 16, 12
        for r in range(rws + 1):
            t = r / rws
            for s in range(cols + 1):
                u = s / cols * 2 - 1
                r0 = 0.035 + (ax + 0.05) * min(1, t * 1.7) + 0.05 * t
                q = math.pi / 2 + u * 1.15
                vl.append(Vector((math.cos(q) * r0, mid.y + 0.03 + math.sin(q) * (r0 + 0.05 * t) + 0.006 * math.sin(u * 22) * t, rim + 0.235 - t * 0.78)))
                wl.append({'head': max(0.0, 1 - t * 1.3), 'spine_03': min(1.0, t * 1.3)})
        fl = [[r * (cols + 1) + s, r * (cols + 1) + s + 1, (r + 1) * (cols + 1) + s + 1, (r + 1) * (cols + 1) + s] for r in range(rws) for s in range(cols)]
        make('saukele_veil', vl, fl, wl, lambda _n: 'veil')
        block('saukele_top', mid + Vector((0, 0.04, 0.262)), (0.022, 0.022, 0.034), 'gold', head, 0.008)

    # ---------- очки, часы, цепь ----------
    ex = abs(k.eyes[0].x)
    face_y = min(co[i].y for f in parts['head'] for i in f if abs(co[i].z - eye_z) < 0.012 and abs(abs(co[i].x) - ex) < 0.02) - 0.008
    for side, s in (('l', 1), ('r', -1)):
        n, vl = 20, []
        for d, g in ((0.0, 1.0), (-0.003, 1.0)):
            vl += [Vector((s * (ex + math.cos(q) * 0.0265 * g), face_y + d + 0.10 * (abs(math.cos(q) * 0.0265 + ex) ** 2), eye_z - 0.003 + math.sin(q) * (0.021 if math.sin(q) > 0 else 0.025) * g)) for q in (math.tau * i / n for i in range(n))]
        make(f'glass_{side}', vl, [list(range(n)), [n + i for i in range(n)][::-1]], [head] * len(vl), lambda _n: 'lens')
        m, vl = 6, []
        for i in range(n):
            q = math.tau * i / n
            at = Vector((s * (ex + math.cos(q) * 0.0268), face_y - 0.001 + 0.10 * (abs(math.cos(q) * 0.0268 + ex) ** 2), eye_z - 0.003 + math.sin(q) * (0.0215 if math.sin(q) > 0 else 0.0255)))
            out = Vector((s * math.cos(q), 0, math.sin(q)))
            vl += [at + out * (math.cos(j / m * math.tau) * 0.0015) + Vector((0, math.sin(j / m * math.tau) * 0.0015, 0)) for j in range(m)]
        make(f'glass_rim_{side}', vl, [[i * m + j, i * m + (j + 1) % m, ((i + 1) % n) * m + (j + 1) % m, ((i + 1) % n) * m + j] for i in range(n) for j in range(m)], [head] * len(vl), lambda _n: 'gold')
        sideface = max(abs(co[i].x) for f in parts['head'] for i in f if abs(co[i].z - eye_z) < 0.012 and co[i].y < eye_y + 0.07) + 0.003
        a, b = Vector((s * (ex + 0.026), face_y + 0.006, eye_z + 0.006)), Vector((s * sideface, eye_y + 0.085, eye_z + 0.008))
        elbow = Vector((s * sideface, eye_y + 0.012, eye_z + 0.007))
        vl = [p + Vector((s * dx, 0, dz)) for p in (a, elbow, b) for dx, dz in ((0, -0.0015), (0.002, -0.0015), (0.002, 0.0015), (0, 0.0015))]
        make(f'glass_arm_{side}', vl, [[r * 4 + i, r * 4 + (i + 1) % 4, r * 4 + 4 + (i + 1) % 4, r * 4 + 4 + i] for r in range(2) for i in range(4)], [head] * 12, lambda _n: 'gold')
    block('glass_bridge', Vector((0, face_y - 0.001, eye_z + 0.006)), (0.022, 0.003, 0.003), 'gold', head, 0)
    s = side_of('l')
    ids = {i for f in parts['hand'] + parts['forearm'] for i in f if co[i].x > 0 and abs((co[i] - s.wrist).dot(s.axis) - 0.004) < 0.012}
    at = sum((co[i] for i in ids), Vector()) / len(ids)
    out = Vector((-s.axis.z, 0, s.axis.x))
    out = (out if out.x > 0 else -out).normalized()
    wide = s.axis.cross(out).normalized()
    ra, rb = max(abs((co[i] - at).dot(out)) for i in ids) + 0.003, max(abs((co[i] - at).dot(wide)) for i in ids) + 0.003
    vl, m, low = [], 24, {'lowerarm_l': 0.5, 'hand_l': 0.5}
    for h, r in ((-0.008, 0.0), (-0.007, 0.003), (0.007, 0.003), (0.008, 0.0)):
        vl += [at + out * (math.cos(q) * (ra + r)) + wide * (math.sin(q) * (rb + r)) + s.axis * h for q in (math.tau * i / m for i in range(m))]
    make('watch', vl, [[r * m + i, r * m + (i + 1) % m, (r + 1) * m + (i + 1) % m, (r + 1) * m + i] for r in range(3) for i in range(m)], [low] * len(vl), lambda _n: 'gold')
    vl, m = [], 16
    for h, r in ((-0.004, 0.019), (0.006, 0.019), (0.008, 0.017), (0.008, 0.0165), (0.0068, 0.016)):
        vl += [at + out * (ra + h) + s.axis * (math.cos(q) * r) + wide * (math.sin(q) * r) for q in (math.tau * i / m for i in range(m))]
    fl = [[r * m + i, r * m + (i + 1) % m, (r + 1) * m + (i + 1) % m, (r + 1) * m + i] for r in range(4) for i in range(m)] + [[4 * m + i for i in range(m)]]
    make('watch_face', vl, fl, [low] * len(vl), lambda n: 'lapel' if n == len(fl) - 1 else 'gold')
