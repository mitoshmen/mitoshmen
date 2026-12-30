import test from 'node:test';
import assert from 'node:assert/strict';
import { createStations, pick, plays } from '../lib/stations.js';

const good = { stationuuid: 'a', name: ' Radio  <b>One', url_resolved: 'https://a.kz/live', codec: 'MP3', hls: 0, lastcheckok: 1, tags: 'pop,rock', state: 'Almaty' };

test('в список попадают только потоки, которые заиграют в браузере', () => {
  const list = pick([good, { ...good, name: 'radio bone' }, { ...good, name: 'B', url_resolved: 'http://b.kz/live' }, { ...good, name: 'C', hls: 1 }, { ...good, name: 'D', url_resolved: 'https://d.kz/x.m3u8' }, { ...good, name: 'E', lastcheckok: 0 }]);
  assert.deepEqual(list, [{ id: 'a', title: 'Radio bOne', about: 'Almaty, pop', url: 'https://a.kz/live' }]);
  assert.deepEqual(pick(null), []);
});

test('каталог спрашиваем раз в час, при сбое идём на запасной сервер и помним старое', async () => {
  let time = 1, calls = 0, down = true;
  const get = async () => {
    calls++;
    if (down && calls === 1) throw new Error('нет связи');
    if (calls > 2) throw new Error('совсем нет');
    return { ok: true, json: async () => [good] };
  };
  const stations = createStations({ get, check: async () => true, now: () => time, log() {} });
  assert.equal((await stations()).length, 1);
  assert.equal((await Promise.all([stations(), stations()]))[1].length, 1);
  assert.equal(calls, 2);
  time += 3601e3;
  assert.equal((await stations()).length, 1);
  assert.equal(calls, 7);
});

test('станция годится, только если шлёт звук', async () => {
  const answer = (type, bytes = 4, ok = true) => async () => ({ ok, headers: new Headers(type ? { 'content-type': type } : {}), body: new Response(new Uint8Array(bytes)).body });
  assert.equal(await plays(good, answer('audio/mpeg')), true);
  assert.equal(await plays(good, answer('text/html')), false);
  assert.equal(await plays(good, answer('audio/mpeg', 4, false)), false);
  assert.equal(await plays(good, answer('audio/aac', 0)), false);
  assert.equal(await plays(good, async () => { throw new Error('нет связи'); }), false);
});

test('молчащие станции в игру не попадают, порядок остаётся', async () => {
  const get = async () => ({ ok: true, json: async () => ['А', 'Б', 'В'].map((name) => ({ ...good, name, stationuuid: name })) });
  const list = await createStations({ get, check: async (s) => s.id !== 'Б', log() {} })();
  assert.deepEqual(list.map((s) => s.id), ['А', 'В']);
});

test('станции с казахской музыкой идут первыми', async () => {
  const { homeFirst } = await import('../lib/stations.js');
  const names = ['Europa Plus', 'Қазақ радиосы', 'Love Radio', 'Gakku FM', 'Radio Shalqar'];
  assert.deepEqual(homeFirst(names.map((title) => ({ title, about: '' }))).map((s) => s.title), ['Қазақ радиосы', 'Gakku FM', 'Radio Shalqar', 'Europa Plus', 'Love Radio']);
});
