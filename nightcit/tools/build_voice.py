"""Голос навигатора и патруля: записывает все фразы из public/js/drive/say.js в public/voice/{ru,kk}/*.mp3.
Нужны: numpy, ffmpeg, папка с моделями и pip install sherpa-onnx==2.0.4 для русского, ==1.12.40 для казахского
(в новой версии нет казахского произношения). Модели лежат тут
(https://github.com/k2-fsa/sherpa-onnx/releases/tag/tts-models):
  sherpa-onnx-supertonic-3-tts-int8-2026-05-11 — русский, Supertone Inc., код MIT, модель OpenRAIL-M;
  vits-piper-kk_KZ-issai-high — казахский, KazakhTTS, ISSAI, CC BY 4.0.
Если рядом лежит распознаватель sherpa-onnx-small-zipformer-ru-2024-09-18 (asr-models), каждая русская
фраза записывается несколько раз и остаётся та, которую он расслышал лучше.
Запуск: python tools/build_voice.py папка_с_моделями [ru|kk] [--new — только недостающие]"""
import json
import re
import subprocess
import sys
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / 'public' / 'voice'
SPEAKER = {'ru': 2, 'kk': 4}  # навигатор
PATROL = {'ru': 6, 'kk': 1}   # громкоговоритель патруля
WOMAN, MAN = {'ru': 0, 'kk': 2}, {'ru': 8, 'kk': 0}  # пассажиры и клиенты
TAKES = 4
CLEAN = 'silenceremove=start_periods=1:start_threshold=-50dB:start_silence=0.03,areverse,silenceremove=start_periods=1:start_threshold=-50dB:start_silence=0.05,areverse,highpass=f=80,alimiter=limit=0.9:level=0'


def find(models, name):
    return next(Path(models).rglob(name))


def russian(models):
    import sherpa_onnx as so
    at = find(models, 'duration_predictor.int8.onnx').parent
    part = {k: str(at / f'{k}.int8.onnx') for k in ('duration_predictor', 'text_encoder', 'vector_estimator', 'vocoder')}
    tts = so.OfflineTts(so.OfflineTtsConfig(model=so.OfflineTtsModelConfig(num_threads=1, supertonic=so.OfflineTtsSupertonicModelConfig(
        **part, tts_json=str(at / 'tts.json'), unicode_indexer=str(at / 'unicode_indexer.bin'), voice_style=str(at / 'voice.bin')))))

    def say(text, sid):
        how = so.GenerationConfig()
        how.sid, how.num_steps, how.speed = sid, 12, 1.02
        how.extra['lang'] = 'ru'
        return tts.generate(text, how)
    return say


def kazakh(models):
    import sherpa_onnx as so
    at = find(models, 'kk_KZ-issai-high.onnx').parent
    tts = so.OfflineTts(so.OfflineTtsConfig(model=so.OfflineTtsModelConfig(num_threads=1, vits=so.OfflineTtsVitsModelConfig(
        model=str(at / 'kk_KZ-issai-high.onnx'), tokens=str(at / 'tokens.txt'), data_dir=str(at / 'espeak-ng-data')))))
    return lambda text, sid: tts.generate(text, sid=sid, speed=1.0)


def listener(models):
    import sherpa_onnx as so
    try:
        at = find(models, 'bpe.model').parent
    except StopIteration:
        return None
    ear = so.OfflineRecognizer.from_transducer(encoder=str(at / 'encoder.int8.onnx'), decoder=str(at / 'decoder.onnx'), joiner=str(at / 'joiner.int8.onnx'), tokens=str(at / 'tokens.txt'), num_threads=1)

    def hear(sound):
        stream = ear.create_stream()
        stream.accept_waveform(sound.sample_rate, sound.samples)
        ear.decode_stream(stream)
        return stream.result.text
    return hear


def letters(s):
    return re.sub(r'[^а-я]', '', s.lower().replace('ё', 'е'))


def miss(a, b):
    row = list(range(len(b) + 1))
    for i, x in enumerate(a, 1):
        old, row[0] = row[0], i
        for j, y in enumerate(b, 1):
            old, row[j] = row[j], min(row[j] + 1, row[j - 1] + 1, old + (x != y))
    return row[-1] / max(1, len(a))


def record(job):
    lang, models, lines = job
    say, hear, worst = (russian if lang == 'ru' else kazakh)(models), listener(models) if lang == 'ru' else None, []
    for key, text in lines:
        text = text if text[-1] in '.!' else text + '.'
        best = None
        for _ in range(TAKES if hear else 1):
            sound = say(text, (PATROL if key.startswith('police-') else WOMAN if key.startswith(('pf-', 'mt-')) else MAN if key.startswith('pm-') else SPEAKER)[lang])
            err = miss(letters(text), letters(hear(sound))) if hear else 0
            if best is None or err < best[0]:
                best = (err, sound)
            if err == 0:
                break
        err, sound = best
        worst.append((round(err, 2), key))
        loud = [v * v for v in sound.samples if abs(v) > 0.02]
        gain = 0.17 / (sum(loud) / max(1, len(loud))) ** 0.5  # все фразы одной громкости
        raw = b''.join(int(max(-1, min(1, v * gain)) * 32767).to_bytes(2, 'little', signed=True) for v in sound.samples)
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 's16le', '-ar', str(sound.sample_rate), '-ac', '1', '-i', '-', '-af', CLEAN, '-ar', '24000', '-c:a', 'libmp3lame', '-b:a', '40k', str(OUT / lang / f'{key}.mp3')], input=raw, check=True)
    return worst


if __name__ == '__main__':
    todo = json.loads(subprocess.run(['node', str(ROOT / 'tools' / 'voice_lines.mjs')], capture_output=True, text=True, check=True).stdout)
    jobs = []
    for lang, lines in todo.items():
        if {'ru', 'kk'} & set(sys.argv) and lang not in sys.argv:
            continue
        (OUT / lang).mkdir(parents=True, exist_ok=True)
        for old in (OUT / lang).glob('*.mp3'):
            if old.stem not in lines:
                old.unlink()
        rest = [(k, t) for k, t in lines.items() if '--new' not in sys.argv or not (OUT / lang / f'{k}.mp3').exists()]
        jobs += [(lang, sys.argv[1], rest[i::12]) for i in range(12) if rest[i::12]]
    (OUT / 'streets.json').write_text(json.dumps(sorted(k[3:] for k in todo['ru'] if k.startswith('to-'))))
    with ProcessPoolExecutor(3) as pool:
        done = [v for part in pool.map(record, jobs) for v in part]
    print('записано', len(done), 'хуже всего расслышаны:', *[f'{k} {e}' for e, k in sorted(done, reverse=True)[:40]])
