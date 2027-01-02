import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createWords } from '../public/js/lang.js';

const book = JSON.parse(readFileSync(new URL('../public/lang/kk.json', import.meta.url), 'utf8')), say = createWords(book);

test('в переводе столько же мест для чисел и имён', () => {
  for (const [ru, kk] of Object.entries(book)) assert.equal(ru.split('{}').length, kk.split(/\{\d?\}/).length, ru);
});

test('фразы с числами, именами и из кусков переводятся целиком', () => {
  assert.equal(say('Не хватает 1 200 ₸'), '1 200 ₸ жетпейді');
  assert.equal(say(' Закрыть '), ' Жабу ');
  assert.equal(say('Остановились сразу, скидка: 500 ₸ вместо 1 000 ₸'), 'Бірден тоқтадыңыз, жеңілдік: 1 000 ₸ орнына 500 ₸');
  assert.equal(say('Полиция · Сбросить'), 'Полиция · Сбросить', 'чего нет в словаре, остаётся');
  assert.equal(say(say('Поехали')), say('Поехали'));
  assert.equal(say('Айжан с'), 'Айжан с', 'короткий образец только для чисел');
  assert.equal(say('12 км/ч'), '12 км/сағ');
  assert.equal(say('Сдайте три заказа: такси, доставка или переезд: 0 из 3'), 'Үш тапсырыс орындаңыз: такси, жеткізу немесе көшіру: 0 / 3');
  assert.equal(say('Простой седан из Асаки'), 'Асакадан шыққан қарапайым седан');
  assert.equal(say('суббота, 2 января'), 'сенбі, 2 қаңтар');
  assert.equal(say('«Помидор»'), '«Қызанақ»');
});

test('каждая надпись страницы есть на казахском', () => {
  const page = readFileSync(new URL('../public/index.html', import.meta.url), 'utf8').replace(/<(svg|script|style)[\s\S]*?<\/\1>/g, '');
  const missing = new Set();
  for (const m of page.matchAll(/>([^<>]+)<|(?:aria-label|placeholder)="([^"]+)"/g)) {
    const s = (m[1] ?? m[2]).replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();
    if (/[а-яё]/i.test(s) && !/[әіңғүұқөһ]/i.test(s) && say(s) === s && s.length < 230 && !/автор|CC BY|лицензия|синтез речи|с изменениями/.test(s)) missing.add(s);
  }
  const same = ['Медеу', 'Алматы', 'Радио', 'Гараж', 'Дрифт', 'Полиция', 'Сигнал', 'Спидометр', 'Газ', 'Графика', 'Авто', 'РУС', 'Русский', 'Той бастау', 'Шашу', 'QALA'];
  assert.deepEqual([...missing].filter((s) => !same.includes(s) && !(s in book)), []);
});
