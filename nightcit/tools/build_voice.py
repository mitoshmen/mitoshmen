"""Голос навигатора: записывает все фразы из public/js/drive/say.js в public/voice/{ru,kk}/*.mp3.
Нужны: pip install sherpa-onnx==1.12.40, ffmpeg и папка с двумя голосами Piper
(https://github.com/k2-fsa/sherpa-onnx/releases/tag/tts-models):
  vits-piper-ru_RU-denis-medium — записи NabuCasa voice-datasets, CC0;
  vits-piper-kk_KZ-issai-high — KazakhTTS, ISSAI, CC BY 4.0.
Запуск: python tools/build_voice.py папка_с_голосами [ru|kk] [--new — только недостающие]"""
import json
import subprocess
import sys
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / 'public' / 'voice'
VOICES = {'ru': ('vits-piper-ru_RU-denis-medium', 'ru_RU-denis-medium', 0, 1.0), 'kk': ('vits-piper-kk_KZ-issai-high', 'kk_KZ-issai-high', 4, 1.0)}
CLEAN = 'silenceremove=start_periods=1:start_threshold=-46dB,areverse,silenceremove=start_periods=1:start_threshold=-46dB,areverse,highpass=f=90,alimiter=limit=0.9:level=0'


def record(job):
    import sherpa_onnx
    lang, models, lines = job
    folder, name, sid, speed = VOICES[lang]
    path = next(Path(models).rglob(f'{name}.onnx')).parent
    tts = sherpa_onnx.OfflineTts(sherpa_onnx.OfflineTtsConfig(model=sherpa_onnx.OfflineTtsModelConfig(
        vits=sherpa_onnx.OfflineTtsVitsModelConfig(model=str(path / f'{name}.onnx'), tokens=str(path / 'tokens.txt'), data_dir=str(path / 'espeak-ng-data')), num_threads=1)))
    for key, text in lines:
        sound = tts.generate(text if text.endswith('.') else text + '.', sid=sid, speed=speed)
        loud = [v * v for v in sound.samples if abs(v) > 0.02]
        gain = 0.17 / (sum(loud) / max(1, len(loud))) ** 0.5  # все фразы одной громкости
        raw = b''.join(int(max(-1, min(1, v * gain)) * 32767).to_bytes(2, 'little', signed=True) for v in sound.samples)
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 's16le', '-ar', str(sound.sample_rate), '-ac', '1', '-i', '-', '-af', CLEAN, '-c:a', 'libmp3lame', '-b:a', '32k', str(OUT / lang / f'{key}.mp3')], input=raw, check=True)
    return len(lines)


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
    with ProcessPoolExecutor(4) as pool:
        print('записано', sum(pool.map(record, jobs)))
