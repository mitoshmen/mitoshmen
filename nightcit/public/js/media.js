// Кино и музыка: только официальный плеер YouTube, сами файлы мы не храним
import { embedUrl, parseYouTube } from './youtube.js';
import { onAir } from './schedule.js';
import { astanaClock, now } from './astana.js';

const $ = (id) => document.getElementById(id);
let lists = null;
let kind = null;

export const watching = () => !$('media').hidden && kind === 'films';

// Расписание общее для всех: сеанс начинается по часам Астаны
export const schedule = fetch('library/schedule.json').then((r) => r.json()).catch(() => []);

function play(video, offset = 0) {
  if (video.file) {
    // свой файл из public/films или прямая ссылка на mp4
    const v = document.createElement('video');
    Object.assign(v, { src: video.file, controls: true, autoplay: true, playsInline: true });
    v.onloadedmetadata = () => (v.currentTime = Math.min(offset, v.duration || offset));
    v.onerror = () => ($('media-error').textContent = 'Файл фильма не открылся.');
    return $('media-screen').replaceChildren(v);
  }
  const frame = document.createElement('iframe');
  frame.src = embedUrl(video) + (offset && video.id ? `&start=${Math.floor(offset)}` : '');
  frame.title = 'YouTube';
  frame.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen';
  frame.allowFullscreen = true;
  frame.referrerPolicy = 'strict-origin-when-cross-origin';
  $('media-screen').replaceChildren(frame);
}

export async function openMedia(next) {
  if (kind !== next) $('media-screen').replaceChildren();
  kind = next;
  $('media').hidden = false;
  $('media').className = next;
  $('media-title').textContent = next === 'films' ? 'Кинозал' : 'Музыка';
  $('media-error').textContent = '';
  const button = (text, run, on) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = text;
    b.onclick = run;
    if (on) b.setAttribute('aria-current', 'true');
    return b;
  };
  if (next === 'films') {
    const sessions = await schedule;
    const air = onAir(sessions, astanaClock(now()));
    const rows = sessions.map((s) => {
      const live = s === air.current;
      // пересчитываем сдвиг в момент нажатия
      return button(`${s.time}  ${s.title}${live ? '  ● идёт сейчас' : ''}`,
        () => play(s, onAir(sessions, astanaClock(now())).current === s ? onAir(sessions, astanaClock(now())).offset : 0), live);
    });
    $('media-list').replaceChildren(...rows);
    if (air.current) play(air.current, air.offset);
    rows.find((b) => b.hasAttribute('aria-current'))?.scrollIntoView({ block: 'nearest' });
    return;
  }
  lists ??= await (await fetch('library/media.json')).json();
  $('media-list').replaceChildren(...lists.music.map((item) => button([item.artist, item.title].filter(Boolean).join(' — '), () => play(item))));
}

export function closeMedia() {
  $('media-screen').replaceChildren(); // так видео и звук останавливаются
  $('media').hidden = true;
  kind = null;
}

$('media-close').onclick = closeMedia;
$('media-link').onsubmit = (e) => {
  e.preventDefault();
  const video = parseYouTube($('media-url').value.trim());
  $('media-error').textContent = video ? '' : 'Это не ссылка YouTube.';
  if (video) {
    play(video);
    $('media-url').value = '';
    $('media-url').blur();
  }
};
