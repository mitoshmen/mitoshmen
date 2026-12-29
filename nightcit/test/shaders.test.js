// Шейдеры: код не должен прятаться за комментарием. Видеокарта компьютера такое прощает, а телефон рисует посреди экрана белый шар.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

const files = readdirSync('public/js', { recursive: true }).filter((f) => f.endsWith('.js') && !f.includes('vendor'));

test('в комментариях шейдеров не осталось кода', () => {
  for (const f of files) for (const [i, line] of readFileSync(`public/js/${f}`, 'utf8').split('\n').entries()) {
    const note = line.match(/\/\/(.*)$/)?.[1];
    if (note) assert.ok(!/\bgl_(Position|FragColor|PointSize)\s*[-+*]?=/.test(note), `${f}:${i + 1} — код за комментарием: ${note.trim()}`);
  }
});

test('каждая вершинная программа ставит точку на место', () => {
  for (const f of files) {
    const text = readFileSync(`public/js/${f}`, 'utf8');
    for (const m of text.matchAll(/vertexShader:\s*(`[^`]*`|'[^']*')/g)) {
      const code = m[1].replace(/\/\/.*$/gm, '');
      assert.ok(/\bgl_Position\s*=|#include <project_vertex>/.test(code), `${f}: gl_Position не задан`);
    }
  }
});
