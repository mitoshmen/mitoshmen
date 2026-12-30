"""Своя музыка для телефона в игре: пять песен без слов, всё синтезировано здесь, чужих записей нет.
python tools/build_music.py папка [имена] → *.wav, дальше ffmpeg в m4a"""
import sys, wave
from pathlib import Path
import numpy as np
from scipy.signal import butter, fftconvolve, lfilter, sosfilt
SR = 44100
rng = np.random.default_rng(7)
hz = lambda n: 440 * 2 ** ((n - 69) / 12)
t_ = lambda sec: np.arange(int(sec * SR)) / SR
def filt(x, f, kind='low', order=2):
    return sosfilt(butter(order, np.clip(np.array(f) / (SR / 2), 1e-4, .99), kind, output='sos'), x)
def env(n, a=.005, d=.2, s=.6, r=.1):
    a, d, r = int(a * SR), int(d * SR), int(r * SR); e = np.full(n, s, float)
    e[:a] = np.linspace(0, 1, max(a, 1))[:n]; k = min(d, max(0, n - a)); e[a:a + k] = np.linspace(1, s, d)[:k]
    r = min(r, n); e[-r:] *= np.linspace(1, 0, r); return e
def saw(f, sec, det=.006, voices=5):
    t = t_(sec); return sum(2 * ((f * (1 + det * v) * t + rng.random()) % 1) - 1 for v in np.linspace(-1, 1, voices)) / voices
def keys(f, sec, bright=1.):                                         # электропиано: две синусоиды и удар молоточка
    t = t_(sec + .5); m = np.sin(2 * np.pi * f * 14 * t) * np.exp(-t * 18) * .12 * bright
    x = np.sin(2 * np.pi * f * t + 1.1 * bright * np.exp(-t * 3) * np.sin(2 * np.pi * f * t) + m)
    return x * np.exp(-t * (1.1 + f / 900)) * np.minimum(1, t / .004) * np.clip((sec + .5 - t) / .35, 0, 1)
def pluck(f, sec, tone=.5):                                          # струна (Карплус — Стронг): щипок домбры
    n = int(SR / f); buf = filt(rng.uniform(-1, 1, n * 4), 2200 + 5200 * tone)[-n:]; exc = np.zeros(int(sec * SR)); exc[:n] = buf[:len(exc)]
    a = np.zeros(n + 2); a[0] = 1; a[n] = -.4985; a[n + 1] = -.4985
    y = lfilter([1], a, exc); return y / (abs(y).max() + 1e-9) * np.clip((sec - t_(sec)) / .05, 0, 1)
def kick(deep=48, sec=.38, punch=1):
    t = t_(sec); return np.tanh(1.5 * np.sin(2 * np.pi * (deep * t + 110 * punch / 34 * (1 - np.exp(-t * 34)))) * np.exp(-t * 9)) * .95
def snare(sec=.25, tone=190):
    t = t_(sec); return filt(rng.normal(0, .5, len(t)), 1400, 'high') * np.exp(-t * 19) * .8 + np.sin(2 * np.pi * tone * t) * np.exp(-t * 26) * .55
def clap():
    t = t_(.3); e = sum(np.exp(-np.maximum(t - d, 0) * 60) * (t >= d) for d in (0, .011, .023)) + np.exp(-t * 16) * .5
    return filt(rng.normal(0, .4, len(t)), [900, 5200], 'band') * e
def hat(sec=.05): t = t_(sec + .03); return filt(rng.normal(0, .4, len(t)), 7500, 'high') * np.exp(-t * (3.2 / sec))
def bell(f, sec):                                                    # коубелл из фонка
    t = t_(sec); return np.tanh(2.2 * filt(np.sign(np.sin(2 * np.pi * f * t)) + np.sign(np.sin(2 * np.pi * f * 1.5 * t)), [500, 5000], 'band')) * np.exp(-t * 7) * .6
def bass(f, sec, grit=1.6): t = t_(sec); return np.tanh(grit * (np.sin(2 * np.pi * f * t) + .28 * np.sin(4 * np.pi * f * t))) * env(len(t), .008, .15, .8, .05)
def pad(notes, sec, bright=900):
    x = sum(saw(hz(n), sec, .009, 5) for n in notes) / len(notes); return filt(x, bright) * env(len(x), .7, .6, .85, .9)
class Song:
    def __init__(s, bpm, bars): s.beat = 60 / bpm; s.len = int((bars * 4 * s.beat + 3) * SR); s.bus = {}
    def put(s, bus, x, beat, gain=1., pan=0.):
        b = s.bus.setdefault(bus, np.zeros((s.len, 2))); i = int(beat * s.beat * SR); x = x[:max(0, s.len - i)]
        b[i:i + len(x), 0] += x * gain * np.sqrt((1 - pan) / 2) * 1.414; b[i:i + len(x), 1] += x * gain * np.sqrt((1 + pan) / 2) * 1.414
    def echo(s, bus, beats, back=.4, wet=.35):
        b = s.bus[bus]; d = int(beats * s.beat * SR); out = b.copy(); cur = b
        for k in range(1, 6):
            cur = np.vstack([np.zeros((d, 2)), cur[:-d]])[:, ::-1] * back; out += cur * wet / back
        s.bus[bus] = out
    def duck(s, bus, beats, depth=.55):                               # бочка «продавливает» остальное
        g = np.ones(s.len)
        for b in beats:
            i = int(b * s.beat * SR); n = int(.26 * SR); k = min(n, s.len - i)
            if k > 0: g[i:i + k] = np.minimum(g[i:i + k], 1 - depth * (1 - np.linspace(0, 1, n)[:k] ** .7))
        s.bus[bus] *= g[:, None]
    def done(s, path, sends, room=1.6, air=None):
        n = int(room * SR); ir = np.stack([filt(rng.normal(0, 1, n), 5200) * np.exp(-np.arange(n) / SR * 4.6 / room) for _ in 'lr'], 1); ir /= np.sqrt((ir ** 2).sum(0))
        mix = sum(s.bus.values()); wet = sum(s.bus[k] * v for k, v in sends.items() if k in s.bus)
        mix = mix + np.stack([fftconvolve(filt(wet[:, c], 180, 'high'), ir[:, c])[:s.len] for c in (0, 1)], 1)
        if air: mix = np.stack([filt(mix[:, c], air) for c in (0, 1)], 1)
        mix = np.stack([filt(mix[:, c], 28, 'high') for c in (0, 1)], 1)
        loud = np.sqrt((mix ** 2).mean()); mix = np.tanh(mix * (.16 / loud) * 1.05); mix *= .89 / abs(mix).max()
        f = int(2.6 * SR); mix[-f:] *= np.linspace(1, 0, f)[:, None] ** 1.5; mix[:200] *= np.linspace(0, 1, 200)[:, None]
        with wave.open(str(path), 'wb') as w: w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes((mix * 32767).astype('<i2').tobytes())
        print(path.name, round(s.len / SR), 'с, громкость', round(20 * np.log10(np.sqrt((mix ** 2).mean())), 1), 'дБ')
def lofi(path, bpm, prog, tune, bars=36, crackle=.012):
    s = Song(bpm, bars); kicks = []
    for bar in range(bars):
        b = bar * 4; ch = prog[bar % len(prog)]; full = bar >= 4 and bar < bars - 2; root = ch[0]
        for k, n in enumerate(ch[1:]): s.put('keys', keys(hz(n), 3.4 * s.beat, .8), b + k * .03 + rng.uniform(0, .02), .2, (k - 1.5) * .3)
        for k, n in enumerate(ch[2:]): s.put('keys', keys(hz(n), 1.2 * s.beat, .7), b + 2.5 + k * .02, .1, (1.5 - k) * .3)
        if bar >= 2:
            for at, L, up in ((0, 1.4, 0), (1.75, .5, 0), (2.5, 1.2, 7 if bar % 2 else 0)): s.put('bass', bass(hz(root + up), L * s.beat, 1.2), b + at, .34)
        if full:
            for at in (0, 1.75 if bar % 2 else 2.25, 2.75 if bar % 4 == 3 else 99):
                if at < 4: s.put('drum', kick(46), b + at, .75); kicks.append(b + at)
            for at in (1, 3): s.put('drum', snare(.22, 175), b + at + .02, .42)
            for k in range(8): s.put('drum', hat(.035 if k % 2 == 0 else .06), b + k / 2 + (.07 if k % 2 else 0), .16 + .06 * rng.random(), .25)
        if bar >= 8 and bar % 8 < 6:
            for at, n, L in tune[bar % len(tune)]: s.put('lead', keys(hz(n), L * s.beat, 1.5), b + at + rng.uniform(0, .02), .23, -.15)
    if 'lead' in s.bus: s.echo('lead', .75, .38, .4)
    s.duck('keys', kicks, .35); s.duck('bass', kicks, .5)
    n = s.len; pops = (rng.random(n) > .9997) * rng.uniform(-1, 1, n); s.bus['vinyl'] = np.stack([filt(pops * 6 + rng.normal(0, .12, n), [600, 6000], 'band')] * 2, 1) * crackle
    s.done(path, {'keys': .3, 'lead': .5, 'drum': .08}, 1.8, 9500)
def drive(path, bpm=104, bars=48):                                    # ночная трасса: синтвейв
    s = Song(bpm, bars); prog = [(45, 57, 60, 64), (41, 53, 57, 60), (48, 55, 60, 64), (43, 55, 59, 62)]; kicks = []
    tune = [[(0, 76, 1.5), (1.5, 74, .5), (2, 72, 1), (3, 69, 1)], [(0, 72, 2), (2.5, 69, .5), (3, 72, 1)], [(0, 79, 1.5), (1.5, 76, 1.5), (3, 74, 1)], [(0, 74, 3), (3, 71, 1)]]
    for bar in range(bars):
        b = bar * 4; r, *ch = prog[bar // 2 % 4]
        if bar % 2 == 0: s.put('pad', pad(ch, 8 * s.beat, 700 + 900 * min(1, bar / 24)), b, .5)
        if bar >= 4:
            for k in range(8): s.put('bass', filt(saw(hz(r - 12 if k % 4 else r - 12), .46 * s.beat, .004, 3), 420 + 380 * (k % 2)) * 1.2 + bass(hz(r - 12), .46 * s.beat) * .4, b + k / 2, .34)
        if bar >= 8:
            for k in range(4): s.put('drum', kick(50), b + k, .8); kicks.append(b + k)
            for at in (1, 3): s.put('drum', clap(), b + at, .6); s.put('drum', snare(.3, 200), b + at, .3)
            for k in range(8): s.put('drum', hat(.09 if k % 2 else .03), b + k / 2, .17, .2)
        if bar >= 12 and bar % 16 < 14:
            for k in range(16): s.put('arp', filt(saw(hz((ch * 2)[k * 3 % 4] + 12 + 12 * (k % 8 > 3)), .22 * s.beat, .005, 2), 2600) * env(int(.22 * s.beat * SR), .003, .08, .3, .03), b + k / 4, .13, .5 if k % 2 else -.5)
        if bar >= 16 and bar % 16 < 12:
            for at, n, L in tune[bar // 2 % 4] if bar % 2 == 0 else tune[bar // 2 % 4][:1]:
                x = saw(hz(n), L * s.beat, .005, 4); s.put('lead', filt(x, 3000) * env(len(x), .02, .2, .75, .08), b + at, .2)
    s.echo('lead', .75, .45, .4); s.echo('arp', .75, .4, .3)
    for k in ('pad', 'bass', 'arp'): s.duck(k, kicks, .6)
    s.done(path, {'pad': .3, 'lead': .45, 'arp': .3, 'drum': .1}, 2.4)
def dombra(path, bpm=126, bars=56):                                   # домбыра поверх мягкого бита: ля-минор, пентатоника, скачка «тұлпар»
    s = Song(bpm, bars); kicks = []; roots = [45, 45, 43, 45, 41, 43, 45, 45]
    A = [[57, 64, 64, 60, 64, 64, 57, 64], [60, 67, 67, 64, 67, 69, 67, 64], [55, 62, 62, 59, 62, 64, 62, 59], [57, 64, 69, 67, 64, 62, 60, 57]]
    B = [[69, 72, 72, 69, 72, 74, 72, 69], [67, 69, 72, 69, 67, 64, 62, 64], [65, 69, 72, 69, 65, 67, 69, 67], [67, 64, 62, 64, 57, 60, 57, 57]]
    for bar in range(bars):
        b = bar * 4; r = roots[bar % 8]; line = (B if bar // 8 % 2 and bar >= 8 else A)[bar % 4]
        for k, n in enumerate(line):
            hit = .5 if k % 2 == 0 else .34
            s.put('string', pluck(hz(n), 1.1, .75), b + k / 2, hit, -.18); s.put('string', pluck(hz(r + 12), .8, .5), b + k / 2 + .012, hit * .55, .12)
            if bar >= 4 and k % 4 == 3: s.put('string', pluck(hz(n), .4, .9), b + k / 2 + .25, .24, -.1)   # форшлаг, топот копыт
        if bar % 4 == 0: s.put('pad', pad([r + 12, r + 19, r + 24], 16 * s.beat, 620), b, .32)
        if bar >= 8:
            for at in (0, 1.5, 2) if bar % 2 else (0, 2, 2.75): s.put('drum', kick(44, .5), b + at, .7); kicks.append(b + at)
            for at in (1, 3): s.put('drum', clap(), b + at, .4)
            for k in range(16): s.put('drum', hat(.025), b + k / 4, .07 + .07 * (k % 4 == 2), .3)
            s.put('bass', bass(hz(r - 12), 1.6 * s.beat), b, .42); s.put('bass', bass(hz(r - 12), 1.1 * s.beat), b + 2, .42)
    s.duck('pad', kicks, .5); s.duck('bass', kicks, .45); s.echo('string', .75, .25, .18)
    s.done(path, {'string': .28, 'pad': .4, 'drum': .08}, 2.0)
def phonk(path, bpm=136, bars=56):                                    # дрифт: фонк с коубеллом и басом 808
    s = Song(bpm, bars); kicks = []; line = [(0, 69), (.5, 69), (1, 72), (1.75, 69), (2.5, 67), (3, 64)], [(0, 69), (.5, 69), (1, 74), (1.75, 72), (2.5, 69), (3.25, 67)], [(0, 65), (.5, 65), (1, 69), (1.75, 65), (2.5, 64), (3, 60)], [(0, 64), (.75, 67), (1.5, 68), (2.25, 71), (3, 68)]
    roots = [33, 33, 29, 28]
    for bar in range(bars):
        b = bar * 4; r = roots[bar % 4]; drop = bar >= 8 and bar % 24 < 22
        for at, n in line[bar % 4]: s.put('bell', bell(hz(n), .5), b + at, .3 if bar >= 4 else .2, .15)
        if bar % 4 == 0: s.put('pad', pad([57, 60, 64], 16 * s.beat, 500), b, .25)
        if drop:
            for at in (0, .75, 2, 2.75) if bar % 2 else (0, 1.5, 2.5): s.put('drum', kick(42, .45, 1.3), b + at, .9); kicks.append(b + at); s.put('bass', bass(hz(r), 1.0 * s.beat, 3.2), b + at, .42)
            for at in (1, 3): s.put('drum', clap(), b + at, .75)
            for k in range(8 if bar % 4 < 3 else 16): s.put('drum', hat(.03), b + k * (.5 if bar % 4 < 3 else .25), .17, -.2)
            if bar % 8 == 0: s.put('drum', hat(.7), b, .4)
    s.duck('bell', kicks, .3); s.duck('pad', kicks, .6); s.echo('bell', .75, .35, .25)
    s.done(path, {'bell': .3, 'pad': .4, 'drum': .1}, 1.5)
out = Path(sys.argv[1]); out.mkdir(parents=True, exist_ok=True)
SONGS = {
    'tungi': lambda p: lofi(p, 78, [(38, 57, 60, 65, 69), (43, 53, 59, 62, 69), (36, 55, 59, 64, 67), (45, 55, 60, 64, 67)], [[(0, 77, 1), (1.5, 76, .5), (2, 74, 1.5)], [(.5, 72, .5), (1, 74, 1), (2.5, 69, 1.5)], [(0, 76, 1.5), (2, 74, .5), (2.5, 72, 1.5)], [(1, 69, 1), (2, 72, 2)]]),
    'kar': lambda p: lofi(p, 70, [(41, 57, 60, 64, 67), (40, 55, 59, 62, 67), (38, 57, 60, 65, 69), (36, 55, 60, 64, 71)], [[(0, 79, .75), (1, 76, .75), (2, 72, 2)], [(0, 74, .5), (.5, 76, 1), (2, 71, 2)], [(0, 77, .75), (1, 76, .5), (1.5, 74, 1), (3, 69, 1)], [(0, 71, 1), (1.5, 72, 2.5)]], 32, .016),
    'trassa': drive, 'tulpar': dombra, 'burylys': phonk,
}
for name in sys.argv[2:] or SONGS: SONGS[name](out / f'{name}.wav')
