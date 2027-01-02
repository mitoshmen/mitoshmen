// Короткое видео из игры: пишем картинку и звук машины прямо на телефоне, потом отправляем в TikTok, Instagram или сохраняем. На сервер ничего не уходит.
export const LONGEST = 30; // секунд
export const TALL = [720, 1280], WIDE = [1280, 720];
const TYPES = ['video/mp4;codecs=avc1.42E01F,mp4a.40.2', 'video/mp4;codecs=avc1,mp4a.40.2', 'video/webm;codecs=vp8,opus', 'video/webm', 'video/mp4'];
export const typeOf = (can) => TYPES.find((t) => can(t)) ?? '';
// какой кусок экрана войдёт в кадр: середина нужной формы
export function crop(w, h, shape) {
  const k = w / h;
  return k > shape ? [(w - h * shape) / 2, 0, h * shape, h] : [0, (h - w / shape) / 2, w, w / shape];
}

const $ = (id) => document.getElementById(id);

/** info() — что подписать: { speed, place, town } или { place, town } для пешехода */
export function createClip({ canvas, sound, note, info, tall, close }) {
  let rec = null, chunks = [], g = null, view = null, since = 0, tick = 0, file = null, url = '', failed = false;
  const able = () => typeof MediaRecorder === 'function' && typeof HTMLCanvasElement.prototype.captureStream === 'function' && typeof MediaRecorder.isTypeSupported === 'function';
  function paint() {
    const { width: W, height: H } = view, up = H > W, now = info();
    if (!up) g.drawImage(canvas, ...crop(canvas.width, canvas.height, W / H), 0, 0, W, H);
    else { // вертикально: игра посередине, сверху название, снизу скорость и улица
      const h = 900, y = 170;
      g.fillStyle = '#0e1013';
      g.fillRect(0, 0, W, H);
      g.drawImage(canvas, ...crop(canvas.width, canvas.height, W / h), 0, y, W, h);
    }
    g.textBaseline = 'alphabetic';
    g.fillStyle = '#fff';
    g.shadowColor = up ? 'transparent' : '#000a';
    g.shadowBlur = up ? 0 : 12;
    const left = up ? 40 : 34, top = up ? 108 : 66, low = up ? 1178 : H - 38;
    g.textAlign = 'left';
    g.font = '800 58px Inter, system-ui, sans-serif';
    g.fillText('QALA', left, top);
    g.textAlign = 'right';
    g.font = '500 30px Inter, system-ui, sans-serif';
    g.fillText(now.town, W - left, top - 4);
    g.textAlign = 'left';
    g.font = '600 32px Inter, system-ui, sans-serif';
    g.fillText(now.place, left, low, W * (now.speed === undefined ? 0.88 : 0.6));
    if (now.speed !== undefined) {
      g.textAlign = 'right';
      g.font = '500 28px Inter, system-ui, sans-serif';
      g.fillText('км/ч', W - left, low);
      const unit = g.measureText('км/ч').width;
      g.font = '800 76px Inter, system-ui, sans-serif';
      g.fillText(String(now.speed), W - left - unit - 12, low);
    }
    g.font = '400 18px Inter, system-ui, sans-serif';
    g.textAlign = 'left';
    g.globalAlpha = 0.6;
    g.fillText('© OpenStreetMap, Overture Maps', left, up ? 1226 : H - 12);
    g.globalAlpha = 1;
    g.shadowBlur = 0;
  }
  function start() {
    if (rec) return stop();
    const type = able() && typeOf((t) => MediaRecorder.isTypeSupported(t));
    if (!type) return note('Этот браузер не умеет записывать видео. Запишите экран телефона', 5000);
    close();
    view ??= document.createElement('canvas');
    [view.width, view.height] = tall() ? TALL : WIDE;
    g = view.getContext('2d', { alpha: false });
    paint();
    const stream = view.captureStream(30), voice = sound.tap();
    if (voice) for (const t of voice.getAudioTracks()) stream.addTrack(t);
    chunks = [];
    failed = false;
    try {
      rec = new MediaRecorder(stream, { mimeType: type, videoBitsPerSecond: 5_000_000, audioBitsPerSecond: 128_000 });
    } catch {
      return note('Не получилось начать запись', 4000);
    }
    const mine = rec;
    rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
    rec.onerror = () => { failed = true; stop(); };
    rec.onstop = () => {
      for (const t of stream.getVideoTracks()) t.stop();
      if (rec === mine) rec = null;
      $('d-rec').hidden = true;
      if (failed || !chunks.length) return note('Видео не записалось, попробуйте ещё раз', 4000);
      const kind = type.split(';')[0];
      file = new File(chunks, `qala.${kind === 'video/mp4' ? 'mp4' : 'webm'}`, { type: kind });
      chunks = [];
      result();
    };
    rec.start(1000);
    since = performance.now();
    tick = 0;
    $('rec-time').textContent = '0:00';
    $('d-rec').hidden = false;
  }
  function stop() {
    if (rec && rec.state !== 'inactive') rec.stop();
  }
  function result() {
    URL.revokeObjectURL(url);
    url = URL.createObjectURL(file);
    Object.assign($('clip-video'), { src: url, muted: false });
    $('clip-send').hidden = !navigator.canShare?.({ files: [file] });
    $('clip-save').classList.toggle('main', $('clip-send').hidden);
    $('clip').classList.toggle('wide', view.width > view.height);
    $('clip').hidden = false;
    $('clip-video').play().catch(() => {}); // без касания телефон может не дать звук — запустят сами
  }
  function away() {
    $('clip').hidden = true;
    $('clip-video').pause();
    $('clip-video').removeAttribute('src');
    $('clip-video').load();
    URL.revokeObjectURL(url);
    file = null;
  }
  $('d-rec').onclick = stop;
  $('clip-close').onclick = away;
  $('clip-again').onclick = () => { away(); start(); };
  $('clip-send').onclick = () => navigator.share({ files: [file], title: 'QALA' }).catch((e) => e.name !== 'AbortError' && note('Не отправилось. Сохраните видео и выложите из галереи', 4500));
  $('clip-save').onclick = () => {
    Object.assign(document.createElement('a'), { href: url, download: file.name }).click();
    note('Видео сохраняется в загрузки', 3000);
  };
  return {
    start, stop,
    get on() { return !!rec; },
    // после каждого кадра игры: картинка на холсте живёт только до конца кадра
    frame() {
      if (!rec || rec.state !== 'recording') return;
      const s = (performance.now() - since) / 1000;
      if (s >= LONGEST) return stop();
      paint();
      if (Math.floor(s) !== tick) $('rec-time').textContent = `0:${String((tick = Math.floor(s))).padStart(2, '0')}`;
    },
  };
}
