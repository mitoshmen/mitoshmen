// Язык надписей. Игра пишет по-русски, а здесь готовая надпись на экране меняется на казахскую: словарь — public/lang/kk.json
import { phrases } from './drive/say.js';

const KEY = 'qala-lang', CYR = /[а-яё]/i, NUM = /^[\d\s.,:+\-−–%×₸/]*$/;

/** book — { русская фраза: казахская }; в фразах {} — место для числа, имени или другой фразы, {1} {2} — если порядок меняется */
export function createWords(book) {
  const plain = new Map(), forms = [], memo = new Map();
  for (const [ru, kk] of Object.entries(book)) {
    if (!ru.includes('{}')) { plain.set(ru, kk); continue; }
    const bits = ru.split('{}'), letters = ru.replace(/[^а-яё]/gi, '').length;
    forms.push({ re: new RegExp(`^${bits.map((b) => b.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('([\\s\\S]*?)')}$`), word: bits.reduce((a, b) => (b.length > a.length ? b : a)), kk, letters });
  }
  forms.sort((a, b) => b.letters - a.letters); // сначала самые подробные
  function seek(s, deep) {
    if (plain.has(s)) return plain.get(s);
    for (const f of forms) {
      if (!s.includes(f.word)) continue;
      const m = f.re.exec(s);
      if (!m || (f.letters < 4 && !f.word.includes('«') && !m.slice(1).every((v) => NUM.test(v)))) continue;
      let i = 0;
      return f.kk.replace(/\{(\d?)\}/g, (_, n) => say(m[n ? +n : ++i] ?? '', deep + 1));
    }
    if (/^«[^«]*»$/.test(s)) return `«${say(s.slice(1, -1), deep + 1)}»`;
    const flip = s[0] === s[0].toLowerCase() ? s[0].toUpperCase() : s[0].toLowerCase(), twin = plain.get(flip + s.slice(1)); // «простой» и «Простой»
    if (twin) return (flip === flip.toLowerCase() ? twin[0].toUpperCase() : twin[0].toLowerCase()) + twin.slice(1);
    for (const cut of [': ', '. ', ', ']) { // хвост со счётом: «…: 0 из 3»
      const at = s.lastIndexOf(cut), head = at > 0 && plain.get(s.slice(0, at));
      if (head) return head + cut + say(s.slice(at + cut.length), deep + 1);
    }
    for (const cut of [' · ', '. ', ': ', ', ', ' ']) { // фраза собрана из кусков
      if (!s.includes(cut)) continue;
      if (cut === ' ' && s.split(' ').length > 2) break;
      const was = s.split(cut), now = was.map((p) => say(p, deep + 1));
      if (now.some((p, k) => p !== was[k])) return now.join(cut);
    }
    return s;
  }
  function say(text, deep = 0) {
    if (deep > 4 || !CYR.test(text)) return text;
    const known = memo.get(text);
    if (known !== undefined) return known;
    const s = text.trim(), at = text.indexOf(s), out = text.slice(0, at) + seek(s.replace(/\s+/g, ' '), deep) + text.slice(at + s.length);
    if (memo.size > 3000) memo.clear();
    memo.set(text, out);
    memo.set(out, out); // уже переведённое второй раз не трогаем
    return out;
  }
  return say;
}

const MARKS = ['aria-label', 'placeholder', 'title'];
const OWN = '[data-lang], #log, #talk-list, #reader, #feed-text, [data-raw]'; // чат, стихи и подписи людей остаются как есть
let now = 'ru', words = null, watch = null;
const before = new Map(); // что было по-русски: узел → { ru, kk }
export const lang = () => now;

function text(node) {
  const s = node.data;
  if (!CYR.test(s) || before.get(node)?.kk === s || node.parentElement?.closest(OWN)) return;
  const kk = words(s);
  if (kk === s) return before.delete(node);
  before.set(node, { ru: s, kk });
  node.data = kk;
}
function marks(el) {
  for (const m of MARKS) {
    const s = el.getAttribute(m);
    if (!s || !CYR.test(s)) continue;
    const kk = words(s);
    if (kk === s) continue;
    (before.get(el) ?? before.set(el, {}).get(el))[m] = { ru: s, kk };
    el.setAttribute(m, kk);
  }
}
function tree(root) {
  if (root.nodeType === 3) return text(root);
  if (root.nodeType !== 1 || root.matches('script, style, svg')) return;
  const walk = document.createTreeWalker(root, 5);
  for (let n = root; n; n = walk.nextNode()) n.nodeType === 3 ? text(n) : marks(n);
}
function forget() { // узлы, которых уже нет на странице
  if (before.size > 1500) for (const n of before.keys()) if (!n.isConnected) before.delete(n);
}

export async function setLang(next) {
  if (next === now) return;
  if (next === 'kk') {
    if (!words) {
      const book = await (await fetch('lang/kk.json')).json(), ru = phrases('ru'), kk = phrases('kk');
      for (const k of Object.keys(ru)) book[ru[k]] ??= kk[k];
      words = createWords(book);
    }
    tree(document.body);
    watch ??= new MutationObserver((list) => {
      for (const m of list) {
        if (m.type === 'characterData') text(m.target);
        else if (m.type === 'attributes') marks(m.target);
        else for (const n of m.addedNodes) tree(n);
      }
      forget();
    });
    watch.observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: MARKS });
  } else {
    watch?.disconnect();
    for (const [n, b] of before) {
      if (n.nodeType === 3) n.data === b.kk && (n.data = b.ru);
      else for (const m of Object.keys(b)) if (n.getAttribute(m) === b[m].kk) n.setAttribute(m, b[m].ru);
    }
    before.clear();
  }
  now = next;
  document.documentElement.lang = next;
  show();
}
const show = () => { for (const b of document.querySelectorAll('[data-lang]')) b.ariaChecked = String(b.dataset.lang === now); };

// написать, только если надпись и правда новая: сравнивать с экраном нельзя, там может быть перевод
export function put(el, s) {
  if (el.textContent !== (now === 'kk' ? words(s) : s)) el.textContent = s;
}

export function startLang() {
  for (const b of document.querySelectorAll('[data-lang]')) b.addEventListener('click', () => setLang(b.dataset.lang).then(() => {
    try { localStorage.setItem(KEY, now); } catch { /* закрытый режим */ }
    dispatchEvent(new Event('lang')); // голос навигатора тоже переключится
  }, () => {}));
  show();
  let saved = 'ru';
  try { saved = localStorage.getItem(KEY); } catch { /* закрытый режим */ }
  if (saved === 'kk') setLang('kk').catch(() => {}); // словарь не пришёл — останется русский
}
