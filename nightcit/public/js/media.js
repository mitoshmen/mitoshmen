// Кино и музыка: только официальный плеер YouTube, сами файлы мы не храним
import { embedUrl, parseYouTube } from './youtube.js';

const $ = (id) => document.getElementById(id);
let lists = null;
let kind = null;

export const watching = () => !$('media').hidden && kind === 'films';

function play(video) {
  const frame = document.createElement('iframe');
  frame.src = embedUrl(video);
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
  lists ??= await (await fetch('library/media.json')).json();
  $('media-list').replaceChildren(...lists[next].map((item) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = item.title;
    b.onclick = () => play(item);
    return b;
  }));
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
