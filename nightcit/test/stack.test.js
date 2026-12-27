import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

// На iPhone стек вчетверо меньше, чем на компьютере: город обязан собираться и там
test('карта собирается с маленьким стеком, как в Safari на телефоне', () => {
  const code = `import { readFileSync } from 'node:fs';
import { createCity } from './public/js/drive/city.js';
console.log(createCity(JSON.parse(readFileSync('public/almaty/map.json'))).segments.length);`;
  const r = spawnSync(process.execPath, ['--stack-size=240', '--input-type=module', '-e', code], { cwd: fileURLToPath(new URL('..', import.meta.url)), encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr.slice(0, 600));
  assert.ok(Number(r.stdout) > 100000);
});
