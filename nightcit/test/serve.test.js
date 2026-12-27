import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { readFileSync, statSync, utimesSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { get } from 'node:http';
import { gunzipSync } from 'node:zlib';

const root = fileURLToPath(new URL('..', import.meta.url)), PORT = 3377;
const ask = (path, headers = {}) => new Promise((ok, no) => get({ port: PORT, path, headers }, (r) => {
  const parts = [];
  r.on('data', (b) => parts.push(b)).on('end', () => ok({ status: r.statusCode, headers: r.headers, body: Buffer.concat(parts) }));
}).on('error', no));

test('сервер: сжатые файлы целы, неизменившийся файл не отдаётся заново даже после выкладки', async (t) => {
  const run = () => new Promise((ok) => {
    const p = spawn('node', ['server.js'], { cwd: root, env: { ...process.env, PORT } });
    p.stdout.once('data', () => ok(p));
  });
  let server = await run();
  t.after(() => server.kill());
  const [a, b] = await Promise.all([1, 2].map(() => ask('/almaty/map.json', { 'accept-encoding': 'gzip' })));
  const file = `${root}public/almaty/map.json`, real = readFileSync(file);
  for (const r of [a, b]) assert.ok(r.status === 200 && r.headers['content-encoding'] === 'gzip' && gunzipSync(r.body).equals(real));
  assert.equal((await ask('/almaty/map.json', { 'if-none-match': a.headers.etag })).status, 304);
  assert.equal((await ask('/almaty/map.json', { 'if-none-match': `W/${a.headers.etag}` })).status, 304);
  assert.ok((await ask('/js/game.js')).body.equals(readFileSync(`${root}public/js/game.js`)));
  assert.equal((await ask('/net-takogo.js')).status, 404);
  // новая выкладка: у файла другое время, содержимое то же
  const { atime, mtime } = statSync(file);
  await new Promise((ok) => (server.once('exit', ok), server.kill()));
  utimesSync(file, atime, new Date(mtime.getTime() + 5000));
  t.after(() => utimesSync(file, atime, mtime));
  server = await run();
  assert.equal((await ask('/almaty/map.json', { 'if-none-match': a.headers.etag })).status, 304);
});
