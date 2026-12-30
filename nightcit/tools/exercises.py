"""Чтение .glb без Blender: числа из файлов 3D Exercise Library."""
import json
import struct

import numpy as np

TYPES = {5126: 'f4', 5125: 'u4', 5123: 'u2', 5121: 'u1', 5122: 'i2', 5120: 'i1'}
WIDE = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4, 'MAT4': 16}


def load(path):
    b = open(path, 'rb').read()
    n = struct.unpack('<I', b[12:16])[0]
    return json.loads(b[20:20 + n]), b[20 + n + 8:]


def acc(j, b, i):
    a = j['accessors'][i]
    v, n, d = j['bufferViews'][a['bufferView']], WIDE[a['type']], np.dtype('<' + TYPES[a['componentType']])
    start, step = v.get('byteOffset', 0) + a.get('byteOffset', 0), v.get('byteStride', 0)
    if step and step != d.itemsize * n:
        r = np.stack([np.frombuffer(b, d, n, start + k * step) for k in range(a['count'])])
    else:
        r = np.frombuffer(b, d, a['count'] * n, start).reshape(-1, n)
    r = r.astype('f8')
    return r / np.iinfo(d).max if a.get('normalized') else r
