// Список всего, что говорит навигатор, для tools/build_voice.py: { ru: { имя файла: текст }, kk: { … } }
import { readFileSync } from 'node:fs';
import { createCity } from '../public/js/drive/city.js';
import { phrases, slug, spoken, streetWords } from '../public/js/drive/say.js';

const city = createCity(JSON.parse(readFileSync(new URL('../public/almaty/map.json', import.meta.url)))), out = {};
for (const lang of ['ru', 'kk']) {
  out[lang] = phrases(lang);
  for (const name of spoken(city)) out[lang][`to-${slug(name)}`] ??= streetWords(name, lang);
}
console.log(JSON.stringify(out));
