// Читалка: полка с обложками и страница книги. Тексты лежат в library/abai.json
const $ = (id) => document.getElementById(id);
const COVERS = [['#c8622b', '#fff6e4'], ['#4a2545', '#f4e6d8'], ['#1f4466', '#eef3f8'], ['#e0b23c', '#33240c'],
  ['#2f4a3a', '#eef2e6'], ['#8a3b1c', '#fbe9d8'], ['#e6dcc4', '#3b2416']];
let works = null;
let current = null;
let size = 18;
let done = new Set();
try {
  done = new Set(JSON.parse(localStorage.getItem('nightcit-read')) ?? []);
} catch { /* начинаем с пустой полки */ }

export const reading = () => !$('reader').hidden;

function page(open) {
  $('shelf').hidden = $('book-progress').hidden = open;
  for (const id of ['book-text', 'book-back', 'book-done', 'smaller', 'bigger']) $(id).hidden = !open;
}

function cover(work, i) {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = done.has(work.title) ? 'cover read' : 'cover';
  const art = document.createElement('i');
  [art.style.background, art.style.color] = COVERS[i % COVERS.length];
  const author = document.createElement('small');
  author.textContent = 'Абай';
  art.append(work.title, author);
  const name = document.createElement('span');
  name.textContent = work.title;
  b.append(art, name);
  b.onclick = () => show(work);
  return b;
}

function shelf() {
  current = null;
  $('book-title').textContent = 'Кітапхана';
  const covers = works.map(cover);
  $('book-list').replaceChildren(...covers.filter((_, i) => !done.has(works[i].title)));
  $('done-list').replaceChildren(...covers.filter((_, i) => done.has(works[i].title)));
  $('done-head').hidden = !done.size;
  $('book-progress').textContent = works.length ? `${done.size} / ${works.length} оқылды` : 'Тексты Абая скоро появятся.';
  page(false);
}

function show(work) {
  current = work;
  $('book-title').textContent = work.title;
  $('book-text').textContent = work.text;
  page(true);
  $('book-text').scrollTop = 0;
}

export async function openReader() {
  $('reader').hidden = false;
  if (!works) {
    page(false);
    try {
      const data = await (await fetch('library/abai.json')).json();
      works = data.works;
      $('book-source').textContent = data.source;
    } catch {
      $('book-progress').textContent = 'Не удалось открыть библиотеку. Попробуйте ещё раз.';
      return;
    }
  }
  shelf();
}

export const closeReader = () => ($('reader').hidden = true);

$('book-close').onclick = closeReader;
$('book-back').onclick = shelf;
$('book-done').onclick = () => {
  done.add(current.title);
  localStorage.setItem('nightcit-read', JSON.stringify([...done]));
  shelf();
};
for (const [id, step] of [['smaller', -2], ['bigger', 2]])
  $(id).onclick = () => {
    size = Math.max(14, Math.min(30, size + step));
    $('book-text').style.fontSize = size + 'px';
  };
