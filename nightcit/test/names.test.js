import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

// импортированную функцию нельзя перекрывать своей переменной в том же файле: из-за этого однажды сломалась кнопка «Выйти»
test('имена из import не перекрыты', () => {
  const root = new URL('../public/js/', import.meta.url), bad = [];
  for (const file of readdirSync(root, { recursive: true }).filter((f) => f.endsWith('.js'))) {
    const text = readFileSync(new URL(file, root), 'utf8');
    const names = [...text.matchAll(/^import\s*\{([^}]+)\}/gm)].flatMap((m) => m[1].split(',').map((n) => n.trim().split(/\s+as\s+/).pop())).filter(Boolean);
    for (const n of names) if (new RegExp(`^ {0,2}(?:let|const|var) (?:[^=;\\n]*, )?${n.replace('$', '\\$')}\\s*=|^ {0,2}(?:async )?function ${n.replace('$', '\\$')}\\(`, 'm').test(text)) bad.push(`${file}: ${n}`);
  }
  assert.deepEqual(bad, []);
});
