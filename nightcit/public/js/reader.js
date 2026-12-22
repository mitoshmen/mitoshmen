// Читалка: тексты лежат в library/abai.json
const $ = (id) => document.getElementById(id);
let works = null;
let size = 18;

export const reading = () => !$('reader').hidden;

function show(work) {
  $('book-title').textContent = work.title;
  $('book-text').textContent = work.text;
  $('book-text').scrollTop = 0;
  [...$('book-list').children].forEach((b) => b.setAttribute('aria-current', String(b.textContent === work.title)));
}

export async function openReader() {
  $('reader').hidden = false;
  if (works) return;
  try {
    const res = await fetch('library/abai.json');
    const data = await res.json();
    works = data.works;
    $('book-source').textContent = data.source;
  } catch {
    $('book-text').textContent = 'Не удалось открыть книгу. Попробуйте ещё раз.';
    return;
  }
  $('book-list').replaceChildren(...works.map((work) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = work.title;
    b.onclick = () => show(work);
    return b;
  }));
  if (works[0]) show(works[0]);
  else $('book-text').textContent = 'Тексты Абая скоро появятся.';
}

export const closeReader = () => ($('reader').hidden = true);

$('book-close').onclick = closeReader;
for (const [id, step] of [['smaller', -2], ['bigger', 2]])
  $(id).onclick = () => {
    size = Math.max(14, Math.min(30, size + step));
    $('book-text').style.fontSize = size + 'px';
  };
