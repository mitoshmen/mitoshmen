import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { HOUSE, billboards, cleanAds } from '../public/js/ads.js';

test('платный щит висит в свои дни и в своём городе, чужие ссылки и картинки не проходят', () => {
  const raw = { contact: '@qala', paid: [
    { title: 'Донер', text: 'Абая, 10', towns: ['almaty'], from: '2027-01-01', till: '2027-01-31', link: 'javascript:alert(1)', image: 'https://чужой/1.png' },
    { title: 'Шашлык', link: 'https://example.kz/a' }, { text: 'без имени' }] };
  const now = cleanAds(raw, 'almaty', '2027-01-10');
  assert.deepEqual(now.paid.map((a) => a.title), ['Донер', 'Шашлык']);
  assert.deepEqual([now.paid[0].link, now.paid[0].image, now.paid[1].link], [null, null, 'https://example.kz/a']);
  assert.equal(cleanAds(raw, 'astana', '2027-01-10').paid.length, 1);
  assert.equal(cleanAds(raw, 'almaty', '2027-02-01').paid.length, 1);
  assert.equal(billboards(now).length, HOUSE.length + 1 + 6);
  assert.equal(billboards(cleanAds({}, 'almaty', '2027-01-10')).length, HOUSE.length);
});
test('файл с рекламой читается', () => assert.ok(Array.isArray(JSON.parse(readFileSync(new URL('../public/ads.json', import.meta.url))).paid)));
