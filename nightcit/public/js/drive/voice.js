// Голос навигатора: записанные фразы из public/voice, на время речи радио и мотор тише
import { phrases, slug, streetWords } from './say.js';

export function createVoice({ sound, radio, settings, streets }) {
  const clips = new Map(), lines = { ru: phrases('ru'), kk: phrases('kk') };
  let known = null, turn = 0, playing = [], busy = 0, timer = 0, last = [];
  fetch('voice/streets.json').then((r) => r.json()).then((list) => (known = new Set(list))).catch(() => {});

  // 'go-200-left' остаётся как есть, улица превращается в 'to-…', если её записывали
  const keysOf = (list) => list.map((v) => (typeof v === 'string' ? v : known?.has(slug(streets[v.name] ?? '')) ? `to-${slug(streets[v.name])}` : null)).filter(Boolean);
  const words = (list, lang) => list.map((v) => (typeof v === 'string' ? lines[lang][v] : streets[v.name] && streetWords(streets[v.name], lang))).filter(Boolean).join(' ');

  function clip(key, lang) {
    const id = `${lang}/${key}`;
    if (!clips.has(id)) {
      clips.set(id, fetch(`voice/${id}.mp3`).then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(r.status)))).then((data) => sound.ctx.decodeAudioData(data)));
      clips.get(id).catch(() => clips.delete(id));
      if (clips.size > 80) clips.delete(clips.keys().next().value);
    }
    return clips.get(id);
  }
  const duck = (on) => {
    sound.duck(on);
    radio.duck(on);
  };
  function hush() {
    turn++;
    clearTimeout(timer);
    for (const src of playing) src.stop();
    if (busy) duck(false);
    playing = [];
    busy = 0;
    window.speechSynthesis?.cancel();
  }
  // запасной путь: голос телефона
  function robot(text, lang) {
    if (!window.speechSynthesis) return;
    const u = new SpeechSynthesisUtterance(text);
    u.voice = speechSynthesis.getVoices().find((v) => v.lang.toLowerCase().startsWith(lang)) ?? null;
    if (lang === 'kk' && !u.voice) return;
    u.lang = lang === 'kk' ? 'kk-KZ' : 'ru-RU';
    u.volume = Math.min(1, (settings.vAll / 100) * (settings.vVoice / 100));
    speechSynthesis.speak(u);
  }

  // list — ключи фраз и дороги; soft — не перебивать того, кто уже говорит
  function say(list, { soft = false } = {}) {
    const lang = settings.voice;
    if (!lines[lang] || sound.muted || !list?.length || (soft && performance.now() < busy)) return false;
    hush();
    last = list;
    busy = performance.now() + 2500;
    speak(list, lang, turn);
    return true;
  }
  async function speak(list, lang, mine) {
    const ctx = sound.ctx;
    try {
      if (!ctx) throw new Error('звук ещё не включён');
      const late = new Promise((_, no) => setTimeout(() => no(new Error('долго')), 2500));
      const parts = await Promise.race([Promise.all(keysOf(list).map((k) => clip(k, lang))), late]);
      if (mine !== turn) return;
      duck(true);
      let at = ctx.currentTime + 0.12;
      for (const buffer of parts) {
        const src = ctx.createBufferSource(), gain = ctx.createGain();
        src.buffer = buffer;
        gain.gain.value = 1.15;
        src.connect(gain).connect(sound.speech);
        src.start(at);
        at += buffer.duration + 0.05;
        playing.push(src);
      }
      const ms = (at - ctx.currentTime) * 1000;
      busy = performance.now() + ms;
      timer = setTimeout(() => {
        busy = 0;
        playing = [];
        duck(false);
      }, ms);
    } catch {
      if (mine !== turn) return;
      busy = 0;
      robot(words(list, lang), lang);
    }
  }

  // громкоговоритель патруля: рупор с хрипотцой, дальше — тише. Навигатору не мешает: говорит только в паузах
  let horn = null, shouted = 0;
  async function shout(key, near = 1) {
    const lang = settings.voice === 'kk' ? 'kk' : 'ru', { ctx } = sound;
    if (!ctx || sound.muted || settings.voice === 'off' || performance.now() < Math.max(busy, shouted) || near < 0.05) return;
    shouted = performance.now() + 4000;
    const buffer = await clip(key, lang).catch(() => null);
    if (!buffer || sound.muted) return;
    shouted = performance.now() + buffer.duration * 1000 + 600;
    if (!horn) {
      const cut = Object.assign(ctx.createBiquadFilter(), { type: 'highpass' }), mid = Object.assign(ctx.createBiquadFilter(), { type: 'peaking' }), top = Object.assign(ctx.createBiquadFilter(), { type: 'lowpass' }), rasp = ctx.createWaveShaper();
      cut.frequency.value = 480;
      mid.frequency.value = 1500;
      mid.gain.value = 9;
      top.frequency.value = 3400;
      rasp.curve = Float32Array.from({ length: 257 }, (_, i) => Math.tanh((i / 128 - 1) * 3.2));
      cut.connect(rasp).connect(mid).connect(top).connect(sound.mouth);
      horn = cut;
    }
    const src = ctx.createBufferSource(), gain = ctx.createGain();
    src.buffer = buffer;
    gain.gain.value = 0.36 * near;
    src.connect(gain).connect(horn);
    src.start();
  }

  // человек в машине или рядом: чистый голос, навигатор и радио на время тише
  async function tell(key) {
    const lang = settings.voice === 'kk' ? 'kk' : 'ru', { ctx } = sound, text = lines[lang][key];
    if (ctx && !sound.muted && settings.voice !== 'off' && performance.now() > shouted) {
      shouted = performance.now() + 3000;
      const buffer = await clip(key, lang).catch(() => null);
      if (buffer && !sound.muted) {
        const src = ctx.createBufferSource(), gain = ctx.createGain();
        const wait = Math.max(0, busy - performance.now()) / 1000; // навигатор договорит первым
        if (wait < 3.5) {
          shouted = performance.now() + (wait + buffer.duration) * 1000 + 500;
          src.buffer = buffer;
          gain.gain.value = 1.05;
          src.connect(gain).connect(sound.speech);
          src.start(ctx.currentTime + wait);
        }
      }
    }
    return text;
  }

  return {
    say, hush, words, shout, tell,
    line: (key) => lines[settings.voice === 'kk' ? 'kk' : 'ru'][key],
    get last() { return last; },
    get talking() { return performance.now() < busy; },
    // заранее загрузить то, что скоро понадобится
    ready(list) {
      if (lines[settings.voice] && sound.ctx) for (const k of keysOf(list)) clip(k, settings.voice).catch(() => {});
    },
  };
}
