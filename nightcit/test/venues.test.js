import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createCity } from '../public/js/drive/city.js';
import { createNav } from '../public/js/drive/nav.js';
import { VENUES, inRoom, localOf, lot, spotOf, venueNear } from '../public/js/drive/venues.js';

const city = createCity(JSON.parse(readFileSync(new URL('../public/almaty/map.json', import.meta.url)))), nav = createNav(city);

test('у каждого заведения есть парковка, вход и маршрут от любого другого', () => {
  for (const v of VENUES) {
    const { from, to } = lot(v), stop = spotOf(v, 0, to - 2.4);
    assert.equal(venueNear(VENUES, stop.x, stop.z), v);
    assert.ok(city.paved(stop.x, stop.z) && !city.blocked(stop.x, stop.z), `${v.id}: парковка свободна`);
    assert.ok(city.blocked(v.x, v.z), `${v.id}: сквозь здание не проехать`);
    // оба въезда выводят с дороги на парковку без препятствий
    for (const s of [-1, 1]) for (let b = from + 1; b < v.edge + 2; b += 1) {
      const p = spotOf(v, s * (v.w / 2 - 6), b);
      assert.ok(!city.blocked(p.x, p.z) && (city.paved(p.x, p.z) || city.roadAt(p.x, p.z).gap < 1.5), `${v.id}: въезд ${s} на ${b}`);
    }
    for (const o of VENUES) if (o !== v) {
      const r = nav.route(spotOf(o, 0, lot(o).to), stop, () => 1), end = r && localOf(v, r.x.at(-1), r.z.at(-1));
      assert.ok(r && r.len > 200, `${o.id} → ${v.id}`);
      assert.ok(Math.hypot(end[0], end[1] - v.edge) < 45, `${o.id} → ${v.id}: приехали к въезду, а не ${end}`);
    }
  }
});

test('дверь внутри своего помещения, помещения не пересекаются у входа', () => {
  for (const v of VENUES) {
    const at = { x: v.at[0], z: v.at[1] };
    assert.ok(inRoom(v.room, at));
    assert.deepEqual(VENUES.filter((o) => inRoom(o.room, at)).map((o) => o.id).filter((id) => id !== 'park'), v.id === 'park' ? [] : [v.id]);
  }
});
