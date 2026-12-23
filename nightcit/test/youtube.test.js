import test from 'node:test';
import assert from 'node:assert/strict';
import { embedUrl, parseYouTube } from '../public/js/youtube.js';

test('из обычных ссылок YouTube берётся только номер видео или плейлиста', () => {
  for (const url of ['https://www.youtube.com/watch?v=XZO7DDzSpQ4&pp=abc', 'https://youtu.be/XZO7DDzSpQ4?si=1',
    'https://m.youtube.com/shorts/XZO7DDzSpQ4', 'youtube.com/embed/XZO7DDzSpQ4'])
    assert.deepEqual(parseYouTube(url), { id: 'XZO7DDzSpQ4' }, url);
  assert.deepEqual(parseYouTube('https://www.youtube.com/playlist?list=PLFWm4sfmOjH3NnIr7hXIqVWUhr2bxZLfO'), { list: 'PLFWm4sfmOjH3NnIr7hXIqVWUhr2bxZLfO' });
});

test('чужие сайты и мусор отклоняются', () => {
  for (const url of ['https://evil.example/watch?v=XZO7DDzSpQ4', 'https://youtube.com.evil.example/watch?v=XZO7DDzSpQ4',
    'javascript:alert(1)', 'https://youtube.com/watch?v=<script>', 'привет', ''])
    assert.equal(parseYouTube(url), null, url);
});

test('плеер всегда ведёт на YouTube', () => {
  assert.match(embedUrl({ id: 'XZO7DDzSpQ4' }), /^https:\/\/www\.youtube\.com\/embed\/XZO7DDzSpQ4\?autoplay=1/);
  assert.match(embedUrl({ list: 'PLabc' }), /^https:\/\/www\.youtube\.com\/embed\/videoseries\?list=PLabc&autoplay=1/);
});
