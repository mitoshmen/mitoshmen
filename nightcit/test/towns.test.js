import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { createCity } from '../public/js/drive/city.js';
import { createNav } from '../public/js/drive/nav.js';
import { groupsOf } from '../public/js/drive/places.js';
import { RACES, bestKey, createTrack } from '../public/js/drive/races.js';
import { TOWNS, isTown } from '../public/js/drive/towns.js';
import { localOf, lot, plotsOf, spotOf } from '../public/js/drive/venues.js';
import { Races } from '../lib/race.js';
import { Room } from '../lib/room.js';
import { Wrecks } from '../lib/wrecks.js';

const read = (path) => JSON.parse(readFileSync(new URL(`../${path}`, import.meta.url))), file = (path) => existsSync(new URL(`../public/${path}`, import.meta.url));
const FRESH = Object.keys(TOWNS).filter((t) => t !== 'almaty'); // Алматы проверяют остальные файлы
const maps = Object.fromEntries(FRESH.map((t) => [t, createCity(read(`public/${t}/map.json`), [...plotsOf(t).venues, ...plotsOf(t).stations])]));
const ANNEX = /^(expo_c[1-4]|abu_dhabi_[bc]|(emerald|eurasia_mall|auezov_uni|ministries)_b|eurasia_mall_c)$/;

test('в новых городах у каждого известного здания есть модель, название, снимок и место', () => {
  for (const t of FRESH) {
    const places = Object.assign({}, ...Object.values(groupsOf(t))), marks = maps[t].data.marks.map((m) => m[0]);
    assert.equal(new Set(marks).size, marks.length);
    for (const id of marks) assert.ok(file(`models/landmarks/${id}.glb`) && (places[id] || ANNEX.test(id)), `${t}: ${id}`);
    for (const id of Object.keys(places)) assert.ok(marks.includes(id) && file(`img/places/${id}.webp`), `${t}: ${id}`);
  }
});

test('названия городов не повторяют чужие здания', () => {
  const all = Object.keys(TOWNS).flatMap((t) => Object.values(groupsOf(t)).flatMap((g) => Object.keys(g)));
  assert.equal(new Set(all).size, all.length);
});

test('ко всем заведениям и заправкам новых городов есть дорога, и въезд свободен', () => {
  for (const t of FRESH) {
    const city = maps[t], nav = createNav(city), { venues, stations } = plotsOf(t);
    assert.deepEqual(venues.map((v) => v.id).sort(), ['cinema', 'club', 'games', 'hall', 'library', 'park']);
    for (const v of [...venues, ...stations]) {
      const { from, to } = lot(v), stop = spotOf(v, 0, to - 2.4);
      assert.ok(city.paved(stop.x, stop.z) && !city.blocked(stop.x, stop.z), `${t} ${v.id}: парковка`);
      if (v.at) for (const s of [-1, 1]) for (let b = from + 6; b < v.edge + 2; b += 1) {
        const p = spotOf(v, s * (v.w / 2 - 6), b);
        assert.ok(!city.blocked(p.x, p.z) && (city.paved(p.x, p.z) || city.roadAt(p.x, p.z).gap < 1.5), `${t} ${v.id}: въезд ${s} на ${b}`);
      }
      const o = venues.find((q) => q !== v), r = nav.route(spotOf(o, 0, lot(o).to), stop, () => 1);
      assert.ok(r && r.len > 100, `${t} ${o.id} → ${v.id}`);
      const [, end] = localOf(v, r.x.at(-1), r.z.at(-1));
      assert.ok(Math.abs(end - v.edge) < 45, `${t} ${v.id}: приехали не к въезду`);
    }
  }
});

test('трассы новых городов лежат на дорогах, а рекорды у каждого города свои', () => {
  for (const t of FRESH) {
    const lines = read(`public/${t}/races.json`);
    for (const id in RACES) {
      const track = createTrack(lines[id]);
      assert.ok(track.gates.every((s, i) => s > (track.gates[i - 1] ?? track.start) && s < track.finish), `${t} ${id}`);
      for (let s = track.start; s < track.finish; s += 40) {
        const at = track.spot(s);
        assert.ok(maps[t].roadAt(at.x, at.z).gap < 0.5 && !maps[t].blocked(at.x, at.z), `${t} ${id} ${s}`);
      }
      assert.notEqual(bestKey(id, t), bestKey(id, 'almaty'));
    }
    assert.doesNotThrow(() => new Races(lines, { town: t }));
  }
});

test('игрок попадает в свой город: номер по региону, чужая заправка не заправляет', () => {
  const r = new Room(), a = r.join('Аян', {}, null, 'astana'), b = r.join('Дана', {}, null, 'нет такого'), c = r.join('Ерлан', {}, null, 'shymkent');
  assert.deepEqual([a.town, b.town, c.town], ['astana', 'almaty', 'shymkent']);
  assert.match(a.plate, /01$/);
  assert.match(c.plate, /17$/);
  assert.ok(isTown('astana') && !isTown('toString'));
});

test('поломки видны только в своём городе', () => {
  const w = new Wrecks();
  w.add({ town: 'astana', drive: { x: 0, z: 0 } }, { n: 'tree', x: 3, z: 4, d: 0, f: 9, a: 0.5 }, 1000);
  assert.equal(w.all(2000, 'astana').length, 1);
  assert.equal(w.all(2000, 'shymkent').length, 0);
  assert.equal(w.all(2000).length, 0);
});
