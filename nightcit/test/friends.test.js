import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { byPlate, far, inviteLink } from '../public/js/drive/friends.js';
import { createPace } from '../public/js/drive/pace.js';
import { blindSpot } from '../public/js/drive/mirrors.js';

test('ссылка для друга: номер машины без пробелов, по ней находится нужный игрок', () => {
  const link = inviteLink('https://x.kz', '777 KZT 02');
  assert.equal(link, 'https://x.kz/?to=777KZT02');
  const players = [{ id: 1, plate: '123 ABC 02' }, { id: 2, plate: '777 KZT 02' }];
  assert.equal(byPlate(players, new URL(link).searchParams.get('to')).id, 2);
  assert.equal(byPlate(players, ''), undefined);
  assert.equal(byPlate([{ id: 3, plate: null }], 'null'), undefined);
});

test('расстояние до друга словами', () => {
  assert.equal(far(3), '10 м');
  assert.equal(far(424), '420 м');
  assert.equal(far(2349), '2,3 км');
});

test('слепая зона: машина сбоку сзади видна, впереди и далеко — нет', () => {
  const me = { x: 0, z: 0, heading: 0 }; // едем в сторону +z, левый борт в сторону +x
  assert.deepEqual(blindSpot(me, [{ x: 3, z: -4 }]), { left: true, right: false });
  assert.deepEqual(blindSpot(me, [{ x: -3, z: -4 }]), { left: false, right: true });
  assert.deepEqual(blindSpot(me, [{ x: 3, z: 6 }, { x: 0, z: -5 }, { x: 9, z: -2 }]), { left: false, right: false });
});

test('очень тяжёлая картинка упрощается сразу, обычная просадка — не сразу', () => {
  const run = (dt) => {
    const pace = createPace(2);
    let n = 0;
    while (!pace.feed(dt)) if (++n > 1000) return [n, pace.state];
    return [n, pace.state];
  };
  const [slow, a] = run(0.055), [mild, b] = run(0.024);
  assert.equal(a.down, 1);
  assert.equal(b.down, 0);
  assert.ok(slow < mild);
});

test('игра ставится на экран «Домой» и открывается без полос браузера', () => {
  const app = JSON.parse(readFileSync(new URL('../public/app.webmanifest', import.meta.url)));
  assert.equal(app.display, 'fullscreen');
  const page = readFileSync(new URL('../public/index.html', import.meta.url), 'utf8');
  assert.match(page, /rel="manifest"/);
  assert.match(page, /apple-mobile-web-app-capable" content="yes"/);
  for (const { src, sizes } of app.icons) {
    const png = readFileSync(new URL(`../public/${src}`, import.meta.url));
    assert.equal(png.readUInt32BE(16), Number(sizes.split('x')[0]), src);
  }
});
