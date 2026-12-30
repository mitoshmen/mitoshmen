"""Чистит карту света от зерна: управляемый фильтр сглаживает пятна на ровных стенах, а края теней оставляет резкими."""
import numpy as np


def box(v, r):
    for ax in (0, 1):
        c = np.cumsum(np.pad(v, [(r + 1, r) if a == ax else (0, 0) for a in range(v.ndim)]), axis=ax, dtype='f8')
        n = v.shape[ax]
        v = np.take(c, np.arange(n) + 2 * r + 1, ax) - np.take(c, np.arange(n), ax)
    return v


def calm(a, on, passes=((4, 0.02), (9, 0.022), (16, 0.018))):
    """a — корень из света (h, w, 3), on — где есть стена."""
    w = on.astype('f8')
    for r, e in passes:
        n = np.maximum(box(w, r), 1e-6)[..., None]
        m = w[..., None]
        g = a.mean(-1, keepdims=True)
        mg, ma = box(g * m, r) / n, box(a * m, r) / n
        var = box(g * g * m, r) / n - mg * mg
        cov = box(g * a * m, r) / n - mg * ma
        k = cov / (var + e * e)
        b = ma - k * mg
        a = np.where(on[..., None], (box(k * m, r) / n) * g + box(b * m, r) / n, a)
    return np.clip(a, 0, 1)
