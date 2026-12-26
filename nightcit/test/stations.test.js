import test from 'node:test';
import assert from 'node:assert/strict';
import { createStations, pick } from '../lib/stations.js';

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
  const stations = createStations({ get, now: () => time, log() {} });
  assert.equal((await stations()).length, 1);
  assert.equal((await Promise.all([stations(), stations()]))[1].length, 1);
  assert.equal(calls, 2);
  time += 3601e3;
  assert.equal((await stations()).length, 1);
  assert.equal(calls, 7);
});
