"""Танцы и другие движения людей из открытой базы CMU Motion Capture (http://mocap.cs.cmu.edu, можно всё, кроме перепродажи самой базы).
  python tools/build_dances.py папка_с_bvh выход.json [имя …]
Берём из записи самый ровный кусок, замыкаем в круг и переносим повороты костей на скелет игры."""
import base64
import json
import math
import struct
import sys
from pathlib import Path

import numpy as np

SRC, OUT, ONLY = Path(sys.argv[1]), Path(sys.argv[2]), sys.argv[3:]
GAME = Path(__file__).resolve().parent.parent / 'public' / 'models'
FPS = 15
# имя: файл, откуда искать начало и конец (секунды), сколько длится круг (от, до), сколько оставить ходьбы по полу
CLIPS = {
    'getin': 'getin',  # сесть за руль: стоит у открытой двери лицом по ходу машины, машина справа. Круга нет, играется раз
    'handle': 'handle',  # взяться за ручку двери перед собой и потянуть
    'zhorga': 'zhorga',  # қара жорға — складываем сами, в базе её нет
    'twist': ('141_12', 1, 99, 3, 8, 0.4),
    'macarena': ('143_35', 1, 99, 6, 14, 0.3),
    'salsa': ('60_01', 1, 99, 5, 9, 0.4),
    'lambada': ('55_02', 1, 99, 4, 9, 0.4),
    'charleston': ('93_08', 0.3, 99, 1.6, 3.4, 0.5),
    'swing': ('113_04', 1, 99, 3, 8, 0.4),
    'indian': ('94_01', 1, 99, 4, 9, 0.4),
    'squat': ('90_30', 1, 99, 3, 8, 0.4),
}
MAP = {'pelvis': 'Hips', 'spine_01': 'LowerBack', 'spine_02': 'Spine', 'spine_03': 'Spine1', 'neck_01': 'Neck1', 'head': 'Head'}
for s, S in (('l', 'Left'), ('r', 'Right')):
    MAP |= {f'clavicle_{s}': f'{S}Shoulder', f'upperarm_{s}': f'{S}Arm', f'lowerarm_{s}': f'{S}ForeArm', f'hand_{s}': f'{S}Hand', f'thigh_{s}': f'{S}UpLeg', f'calf_{s}': f'{S}Leg', f'foot_{s}': f'{S}Foot'}
# у этих костей разная поза покоя: у записи руки в стороны, у нас вниз. Сводим по направлению кости
AIM = {}
for s, S in (('l', 'Left'), ('r', 'Right')):
    AIM |= {f'upperarm_{s}': (f'lowerarm_{s}', f'{S}ForeArm'), f'lowerarm_{s}': (f'hand_{s}', f'{S}Hand'), f'hand_{s}': (f'middle_01_{s}', f'{S}HandIndex1'), f'thigh_{s}': (f'calf_{s}', f'{S}Leg'), f'calf_{s}': (f'foot_{s}', f'{S}Foot')}


def quat(m):  # матрицы (…,3,3) → кватернионы xyzw
    out = np.empty(m.shape[:-2] + (4,))
    for i in np.ndindex(m.shape[:-2]):
        a = m[i]
        t = np.trace(a)
        if t > 0:
            s = math.sqrt(t + 1) * 2
            q = [(a[2, 1] - a[1, 2]) / s, (a[0, 2] - a[2, 0]) / s, (a[1, 0] - a[0, 1]) / s, s / 4]
        else:
            k = int(np.argmax(np.diag(a)))
            u, v = (k + 1) % 3, (k + 2) % 3
            s = math.sqrt(max(1e-12, 1 + a[k, k] - a[u, u] - a[v, v])) * 2
            q = [0, 0, 0, (a[v, u] - a[u, v]) / s]
            q[k], q[u], q[v] = s / 4, (a[u, k] + a[k, u]) / s, (a[v, k] + a[k, v]) / s
        out[i] = q
    return out


def mat(q):
    x, y, z, w = q
    return np.array([[1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)], [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)], [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]])


def arc(a, b):  # кратчайший поворот из a в b
    a, b = a / np.linalg.norm(a), b / np.linalg.norm(b)
    v, c = np.cross(a, b), a @ b
    k = np.array([[0, -v[2], v[1]], [v[2], 0, -v[0]], [-v[1], v[0], 0]])
    return np.eye(3) + k + k @ k / (1 + c)


def body(name):
    f = (GAME / f'{name}.glb').read_bytes()
    j = json.loads(f[20:20 + struct.unpack('<I', f[12:16])[0]])
    N = j['nodes']
    up = {c: i for i, x in enumerate(N) for c in x.get('children', [])}

    def world(i):
        r, t = mat(N[i].get('rotation', [0, 0, 0, 1])), np.array(N[i].get('translation', [0, 0, 0]), 'f8')
        if i in up:
            R, T = world(up[i])
            return R @ r, T + R @ t
        return r, t
    by = {x.get('name'): i for i, x in enumerate(N)}
    return {n: world(i) for n, i in by.items() if n and n in {*MAP, *(a for a, _ in AIM.values()), 'Root'}}, {n: N[up[by[n]]].get('name') for n in MAP}


def bvh(file):
    text = file.read_text().split('MOTION')
    names, off, par, chan, stack = [], [], [], [], []
    for line in text[0].split('\n'):
        w = line.split()
        if not w:
            continue
        if w[0] in ('ROOT', 'JOINT', 'End'):
            names.append(w[1] if w[0] != 'End' else names[-1] + '_end')
            par.append(stack[-1] if stack else -1)
            chan.append([])
            off.append(None)
            now = len(names) - 1
        elif w[0] == '{':
            stack.append(now)
        elif w[0] == '}':
            stack.pop()
        elif w[0] == 'OFFSET':
            off[stack[-1]] = np.array(w[1:4], 'f8')
        elif w[0] == 'CHANNELS':
            chan[stack[-1]] = w[2:]
    rows = text[1].strip().split('\n')
    step = float(rows[1].split(':')[1])
    data = np.array([r.split() for r in rows[2:] if r.strip()], 'f8')
    R, P, k = [], [], 0
    axis = {'X': 0, 'Y': 1, 'Z': 2}
    for i, n in enumerate(names):
        r, t = np.repeat(np.eye(3)[None], len(data), 0), np.repeat(off[i][None], len(data), 0)
        for c in chan[i]:
            v = data[:, k]
            k += 1
            if c.endswith('position'):
                t[:, axis[c[0]]] = v
            else:
                a, m = np.radians(v), np.repeat(np.eye(3)[None], len(v), 0)
                u, w = [(1, 2), (2, 0), (0, 1)][axis[c[0]]]
                m[:, u, u] = m[:, w, w] = np.cos(a)
                m[:, u, w], m[:, w, u] = -np.sin(a), np.sin(a)
                r = r @ m
        if par[i] >= 0:
            pr, pp = R[par[i]], P[par[i]]
            t = pp + np.einsum('nij,nj->ni', pr, t)
            r = pr @ r
        R.append(r)
        P.append(t)
    return {n: (R[i], P[i]) for i, n in enumerate(names)}, 1 / step


def pack(a, scale):
    return base64.b64encode(np.clip(np.round(a * scale), -32767, 32767).astype('<i2').tobytes()).decode()


def zhorga():
    """Қара жорға: пружинят колени, плечи ходят по очереди, руки держат поводья. Поза покоя — руки в стороны, лицом к +z"""
    n = 48
    p = np.arange(n) / n * 2 * math.pi * 2  # два круга влево-вправо
    side, beat = np.sin(p), np.sin(p * 2)
    big = np.where(np.arange(n) < n // 2, 1.0, -1.0) * np.sin(np.arange(n) / n * 4 * math.pi) ** 2  # то левая рука размашистее, то правая

    def rot(axis, deg):
        a = np.radians(np.broadcast_to(deg, n))
        m = np.repeat(np.eye(3)[None], n, 0)
        u, w = [(1, 2), (2, 0), (0, 1)]['xyz'.index(axis)]
        m[:, u, u] = m[:, w, w] = np.cos(a)
        m[:, u, w], m[:, w, u] = -np.sin(a), np.sin(a)
        return m
    knee = 24 + 9 * beat
    lean = 5 * side
    D = {'Hips': rot('y', 7 * side) @ rot('z', -3 * side)}
    D['LowerBack'] = D['Hips'] @ rot('x', 4 + 2 * beat) @ rot('z', lean)
    D['Spine'] = D['LowerBack'] @ rot('y', 8 * side)
    D['Spine1'] = D['Spine'] @ rot('y', 8 * side) @ rot('z', lean * 0.6)
    D['Neck1'] = D['Spine1'] @ rot('y', -12 * side) @ rot('z', -lean)
    D['Head'] = D['Neck1'] @ rot('y', -9 * side) @ rot('x', 3 * beat)
    for S, k in (('Left', 1), ('Right', -1)):
        up = side * k
        wide = np.clip(big * k, 0, 1)
        D[f'{S}Shoulder'] = D['Spine1'] @ rot('z', k * (4 + 13 * up)) @ rot('y', -k * 9 * up)
        D[f'{S}Arm'] = D[f'{S}Shoulder'] @ rot('y', -k * (38 - 30 * wide + 12 * up)) @ rot('z', k * (-52 + 34 * wide + 9 * up))
        D[f'{S}ForeArm'] = D[f'{S}Arm'] @ rot('y', -k * (62 - 26 * wide - 12 * up)) @ rot('z', k * (18 + 14 * wide))
        D[f'{S}Hand'] = D[f'{S}ForeArm'] @ rot('z', k * 16 * np.sin(p * 2 + 1))
        sway = np.degrees(np.arcsin(0.05 * side / 0.85))
        D[f'{S}UpLeg'] = rot('z', k * 7 - sway) @ rot('y', k * 10) @ rot('x', -knee)
        D[f'{S}Leg'] = D[f'{S}UpLeg'] @ rot('x', 2 * knee)
        D[f'{S}Foot'] = rot('y', k * 10)
    drop = 0.9 * (1 - np.cos(np.radians(knee)))
    return D, np.stack([0.05 * side, 1 - drop / 0.95, 0 * side], 1), n


def turns(axis, a):
    a = np.radians(np.asarray(a, 'f8'))
    m = np.repeat(np.eye(3)[None], len(a), 0)
    u, w = [(1, 2), (2, 0), (0, 1)]['xyz'.index(axis)]
    m[:, u, u] = m[:, w, w] = np.cos(a)
    m[:, u, w], m[:, w, u] = -np.sin(a), np.sin(a)
    return m


unit = lambda v: v / np.linalg.norm(v, axis=-1, keepdims=True)


def reach(root, goal, pole, l1, l2):
    """Куда смотрят бедро и голень (плечо и предплечье), чтобы конец был в goal, а сустав — в сторону pole"""
    d = goal - root
    far = np.clip(np.linalg.norm(d, axis=1), abs(l1 - l2) + 0.02, (l1 + l2) * 0.995)
    d = unit(d)
    side = unit(pole - (pole * d).sum(1, keepdims=True) * d)
    a = np.arccos(np.clip((l1 * l1 + far * far - l2 * l2) / (2 * l1 * far), -1, 1))[:, None]
    up = d * np.cos(a) + side * np.sin(a)
    low = unit(d * far[:, None] - up * l1)
    return up, low, unit(np.cross(up, side))


def aim(along, bend, rest):
    """Поворот, при котором кость, смотревшая вдоль rest, смотрит вдоль along, а ось сгиба — bend"""
    rest = np.array(rest, 'f8')
    b = unit(bend - (bend * along).sum(1, keepdims=True) * along)
    if abs(rest[1]) > 0.5:  # нога: вниз −y, ось сгиба +x
        y, x = -along, -b
        return np.stack([x, y, np.cross(x, y)], 2)
    x = along * rest[0]
    y = b
    return np.stack([x, y, np.cross(x, y)], 2)


def act_of(kind, game):
    """Движение по опорным точкам: куда идут таз, ступни и руки. Цели в метрах от точки, где человек стоит"""
    at = lambda b: game[b][1]
    L = {s: [np.linalg.norm(at(f'calf_{s}') - at(f'thigh_{s}')), np.linalg.norm(at(f'foot_{s}') - at(f'calf_{s}')), np.linalg.norm(at(f'lowerarm_{s}') - at(f'upperarm_{s}')), np.linalg.norm(at(f'hand_{s}') - at(f'lowerarm_{s}'))] for s in 'lr'}
    H, ankle = at('pelvis')[1], at('foot_l')[1]
    if kind == 'getin':
        n = 24
        # время: таз x y z | наклон вперёд, вправо | правая ступня | левая ступня | левая рука | правая рука
        K = [
            (0.00, (0, H, 0), 2, 0, (-0.1, ankle, 0), (0.1, ankle, 0.02), (0.27, 0.84, 0.08), (-0.27, 0.84, 0.06)),
            (0.14, (-0.02, H - 0.02, 0), 8, 2, (-0.2, 0.3, 0.14), (0.1, ankle, 0.02), (0.38, 1.0, 0.36), (-0.36, 0.95, 0.22)),
            (0.30, (-0.1, H - 0.1, -0.03), 24, 10, (-0.52, 0.46, 0.4), (0.1, ankle, 0.02), (0.42, 1.02, 0.42), (-0.62, 0.92, 0.36)),
            (0.46, (-0.32, H - 0.27, -0.07), 38, 16, (-0.7, 0.24, 0.6), (0.09, ankle, 0.02), (0.4, 1.0, 0.42), (-0.82, 0.86, 0.4)),
            (0.62, (-0.6, 0.53, -0.04), 26, 6, (-0.72, 0.21, 0.7), (0.05, ankle + 0.03, 0.06), (0.2, 0.98, 0.42), (-0.82, 0.86, 0.4)),
            (0.78, (-0.66, 0.46, 0), 6, -6, (-0.74, 0.21, 0.72), (-0.16, 0.46, 0.36), (-0.2, 0.88, 0.42), (-0.82, 0.86, 0.4)),
            (0.90, (-0.66, 0.45, 0), -8, -2, (-0.74, 0.21, 0.72), (-0.46, 0.4, 0.58), (-0.48, 0.86, 0.4), (-0.82, 0.86, 0.4)),
            (1.00, (-0.66, 0.45, 0), -12, 0, (-0.74, 0.21, 0.72), (-0.56, 0.21, 0.7), (-0.5, 0.86, 0.4), (-0.82, 0.86, 0.4)),
        ]
    else:
        n = 10
        K = [
            (0.0, (0, H, 0), 2, 0, (-0.1, ankle, 0), (0.1, ankle, 0.02), (0.27, 0.84, 0.08), (-0.27, 0.84, 0.06)),
            (0.45, (0, H - 0.03, 0.05), 11, 0, (-0.1, ankle, 0), (0.1, ankle, 0.02), (0.25, 0.86, 0.1), (-0.08, 0.96, 0.5)),
            (1.0, (0, H - 0.02, -0.05), 0, 0, (-0.1, ankle, 0), (0.1, ankle, 0.02), (0.27, 0.86, 0.08), (-0.2, 0.98, 0.3)),
        ]
    t, tk = np.arange(n) / (n - 1), [k[0] for k in K]

    def path(col):
        v = np.array([np.atleast_1d(k[col]) for k in K], 'f8')
        m = np.stack([np.interp(t, tk, v[:, i]) for i in range(v.shape[1])], 1)
        for _ in range(2):  # сгладить углы, концы на месте
            m[1:-1] = m[1:-1] * 0.5 + (m[:-2] + m[2:]) * 0.25
        return m
    hips, fwd, side = path(1), path(2)[:, 0], path(3)[:, 0]
    D = {'Hips': turns('x', fwd * 0.3) @ turns('z', side * 0.3)}
    D['LowerBack'] = turns('x', fwd * 0.55) @ turns('z', side * 0.55)
    D['Spine'] = turns('x', fwd * 0.8) @ turns('z', side * 0.8)
    D['Spine1'] = turns('x', fwd) @ turns('z', side)
    D['Neck1'] = turns('x', fwd * 0.8) @ turns('z', side * 0.6)
    D['Head'] = turns('x', fwd * 0.45) @ turns('z', side * 0.3)
    P = {'pelvis': hips}
    for bone, up in (('spine_01', 'pelvis'), ('spine_02', 'spine_01'), ('spine_03', 'spine_02')):
        P[bone] = P[up] + np.einsum('nij,j->ni', D[MAP[up]], at(bone) - at(up))
    for s, S, k, foot, hand in (('l', 'Left', 1, 5, 6), ('r', 'Right', -1, 4, 7)):
        up, low, bend = reach(hips + np.einsum('nij,j->ni', D['Hips'], at(f'thigh_{s}') - at('pelvis')), path(foot), np.array([[k * 0.25, 0.15, 1.0]]).repeat(n, 0), *L[s][:2])
        D[f'{S}UpLeg'], D[f'{S}Leg'] = aim(up, bend, (0, -1, 0)), aim(low, bend, (0, -1, 0))
        lift = np.clip((path(foot)[:, 1:2] - ankle) * 90, 0, 14)[:, 0]
        D[f'{S}Foot'] = turns('y', np.full(n, k * 8.0)) @ turns('x', lift)
        D[f'{S}Shoulder'] = D['Spine1']
        root = P['spine_03'] + np.einsum('nij,j->ni', D['Spine1'], at(f'upperarm_{s}') - at('spine_03'))
        up, low, bend = reach(root, path(hand), np.array([[k * 0.5, -0.8, -0.5]]).repeat(n, 0), *L[s][2:])
        D[f'{S}Arm'], D[f'{S}ForeArm'] = aim(up, bend, (k, 0, 0)), aim(low, bend, (k, 0, 0))
        D[f'{S}Hand'] = D[f'{S}ForeArm']
    return D, hips, n


def loop(src, a, b, lo, hi):
    """Кусок, у которого конец похож на начало, а движения внутри много."""
    keys = [k for k in MAP.values()]
    root = src['Hips'][1] * [0, 1, 0]
    pose = np.concatenate([src[k][1] - src['Hips'][1] + root for k in keys], 1)
    speed = np.gradient(pose, axis=0) * FPS * 0.12
    f = np.concatenate([pose, speed], 1)
    best = (1e9, 0, 0)
    a, b = int(a * FPS), min(len(f) - 1, int(b * FPS))
    for i in range(a, b - int(lo * FPS)):
        js = np.arange(i + int(lo * FPS), min(b, i + int(hi * FPS)))
        d = np.sqrt(((f[js] - f[i]) ** 2).mean(1)) * (1 + 0.02 * (hi * FPS - (js - i)) / FPS)
        k = int(np.argmin(d))
        if d[k] < best[0]:
            best = (d[k], i, int(js[k]))
    return best


BODIES = [body('male'), body('female')]
out = json.loads(OUT.read_text()) if OUT.exists() and ONLY else dict(fps=FPS, bones=[*MAP], clips={})
for name, spec in CLIPS.items():
    if ONLY and name not in ONLY:
        continue
    own = isinstance(spec, str)
    if own:
        if spec == 'zhorga':
            made, sink, n = zhorga()
        tail = 0
    else:
        file, a, b, lo, hi, roam = spec
        raw, rate = bvh(SRC / f'{file}.bvh')
        rest = {k: (r[0], p[0]) for k, (r, p) in raw.items()}
        pick = np.round(np.arange(1, len(raw['Hips'][0]) - 1, rate / FPS)).astype(int)
        pick = pick[pick < len(raw['Hips'][0])]
        src = {k: (r[pick], p[pick]) for k, (r, p) in raw.items()}
        err, i, j = loop(src, a, b, lo, hi)
        n, tail = j - i, min(8, (j - i) // 4)
        cut = {k: (r[i:j], p[i:j]) for k, (r, p) in src.items()}
        # разворот: первые кадры лицом к зрителю
        left = (src['LeftUpLeg'][1] - src['RightUpLeg'][1])[i:j]
        yaw = math.atan2(-left[:, 2].mean(), left[:, 0].mean())
        turn = np.array([[math.cos(yaw), 0, -math.sin(yaw)], [0, 1, 0], [math.sin(yaw), 0, math.cos(yaw)]])
    clip = []
    for who, (game, up) in enumerate(BODIES):
        if own and spec != 'zhorga':
            made, sink, n = act_of(spec, game)
        W = {}
        for bone, s in MAP.items():
            r = np.einsum('ij,njk->nik', turn, cut[s][0] @ rest[s][0].T) if not own else made[s]
            fix = np.eye(3)
            if bone in AIM:
                kid, skid = AIM[bone]
                if own:
                    side = 1 if bone.endswith('_l') else -1
                    fix = arc(game[kid][1] - game[bone][1], np.array([side, 0, 0.0]) if bone[:5] in ('upper', 'lower', 'hand_') else np.array([0, -1, 0.0]))
                elif skid in rest:
                    fix = arc(game[kid][1] - game[bone][1], rest[skid][1] - rest[s][1])
            W[bone] = r @ fix @ game[bone][0]
        q = {}
        for bone in MAP:
            parent = up[bone]
            base = W[parent] if parent in W else game[parent][0][None]
            q[bone] = quat(np.transpose(base, (0, 2, 1)) @ W[bone])
            for k in range(1, n):
                if q[bone][k] @ q[bone][k - 1] < 0:
                    q[bone][k] = -q[bone][k]
            # конец плавно приходит к началу
            for k in range(tail):
                w, e = (k + 1) / (tail + 1), n - tail + k
                g = q[bone][0] * np.sign(q[bone][0] @ q[bone][e])
                v = q[bone][e] * (1 - w * w) + g * w * w
                q[bone][e] = v / np.linalg.norm(v)
        if own:
            hips = sink * [1, game['pelvis'][1][1], 1] if spec == 'zhorga' else sink
        else:
            size = game['pelvis'][1][1] / rest['Hips'][1][1]
            hips = cut['Hips'][1] @ turn.T * size
            line = np.linspace(hips[0], hips[-1], n)
            hips = np.stack([(hips[:, 0] - line[:, 0]) * roam, hips[:, 1], (hips[:, 2] - line[:, 2]) * roam], 1)
            hips[:, [0, 2]] -= hips[:, [0, 2]].mean(0)
            # самая низкая ступня за круг стоит на полу
            feet = np.minimum(cut['LeftToeBase'][1][:, 1], cut['RightToeBase'][1][:, 1]) * size
            hips[:, 1] -= np.percentile(feet, 8) - 0.03
        for k in range(tail):
            w, e = (k + 1) / (tail + 1), n - tail + k
            hips[e] = hips[e] * (1 - w * w) + hips[0] * w * w
        R, T = game['Root']
        clip.append(dict(q=pack(np.stack([q[b] for b in MAP]), 32767), hips=pack((hips - T) @ R, 8000)))
    out['clips'][name] = dict(n=n, by=clip)
    print(name, f'{n / FPS:.1f} с' if own else f'{i / FPS:.1f}–{j / FPS:.1f} с из {len(pick) / FPS:.0f}, стык {err:.2f}')
OUT.write_text(json.dumps(out, separators=(',', ':')))
print(OUT.stat().st_size)
