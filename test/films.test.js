// The game's films given in the parts a phone asks for (films.js): an iPhone
// plays them only so (24.12.2026, the film of the Wigilia).

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import worker from '../src/server/index.js';
import { giveFilm, partOf } from '../src/server/films.js';

const FILM = Uint8Array.from({ length: 1000 }, (_, index) => index % 251);
const ADDRESS = 'https://insightrpg.com/video/wigilia/mikolaj.mp4';
// The static files' store: always the whole film, in pieces of 300 bytes, and
// not a word on how long it is.
const given = [];
const env = {
  ASSETS: {
    fetch: async (request) => {
      given.push(request);
      if (!request.url.endsWith('mikolaj.mp4')) return new Response('nie ma', { status: 404 });
      const pieces = [0, 300, 600, 900].map((from) => FILM.slice(from, from + 300));
      const body = new ReadableStream({ pull: (controller) => (pieces.length ? controller.enqueue(pieces.shift()) : controller.close()) });
      return new Response(request.method === 'HEAD' ? null : body, { headers: { 'Content-Type': 'video/mp4', ETag: '"film"', 'Cache-Control': 'public, max-age=600' } });
    },
  },
};
const ask = (headers = {}, init = {}) => giveFilm(new Request(ADDRESS, { headers, ...init }), env);
const bytes = async (response) => new Uint8Array(await response.arrayBuffer());

test('the part a header asks for', () => {
  assert.deepEqual(partOf('bytes=0-1', 1000), { start: 0, end: 1 });
  assert.deepEqual(partOf('bytes=0-', 1000), { start: 0, end: 999 });
  assert.deepEqual(partOf('bytes=990-5000', 1000), { start: 990, end: 999 });
  assert.deepEqual(partOf('bytes=-10', 1000), { start: 990, end: 999 });
  assert.deepEqual(partOf('bytes=1000-', 1000), { none: true });
  for (const whole of [null, '', 'bytes=-', 'bytes=0-1,5-6', 'items=0-1', 'bytes=a-b']) assert.equal(partOf(whole, 1000), null, String(whole));
});

test('an iPhone\'s questions: the first two bytes, then the rest', async () => {
  const first = await ask({ Range: 'bytes=0-1' });
  assert.equal(first.status, 206);
  assert.equal(first.headers.get('Content-Range'), 'bytes 0-1/1000');
  assert.equal(first.headers.get('Content-Length'), '2');
  assert.equal(first.headers.get('Content-Type'), 'video/mp4');
  assert.equal(first.headers.get('Cache-Control'), 'public, max-age=600');
  assert.deepEqual(await bytes(first), FILM.slice(0, 2));
  // What the store gets is never a part: it knows none. It is read through
  // once for the film's length, and not again for the next part.
  assert.ok(given.every((request) => request.headers.get('Range') === null));
  assert.equal(given.length, 2);
  for (const [range, start, end] of [['bytes=0-999', 0, 999], ['bytes=250-650', 250, 650], ['bytes=300-599', 300, 599], ['bytes=899-', 899, 999], ['bytes=-1', 999, 999]]) {
    const part = await ask({ Range: range });
    assert.equal(part.headers.get('Content-Range'), `bytes ${start}-${end}/1000`);
    assert.deepEqual(await bytes(part), FILM.slice(start, end + 1), range);
  }
});

test('the whole film without a header, a changed one, and a part it does not have', async () => {
  const whole = await ask();
  assert.equal(whole.status, 200);
  assert.equal(whole.headers.get('Accept-Ranges'), 'bytes');
  assert.deepEqual(await bytes(whole), FILM);
  assert.equal((await ask({ Range: 'bytes=5-9', 'If-Range': '"film"' })).status, 206);
  assert.equal((await ask({ Range: 'bytes=5-9', 'If-Range': '"inny"' })).status, 200);
  const past = await ask({ Range: 'bytes=2000-' });
  assert.equal(past.status, 416);
  assert.equal(past.headers.get('Content-Range'), 'bytes */1000');
  assert.equal((await ask({ Range: 'bytes=0-1' }, { method: 'HEAD' })).status, 200);
});

test('the game\'s server gives the films so, and no other file comes through it', async () => {
  assert.equal((await worker.fetch(new Request(ADDRESS, { headers: { Range: 'bytes=0-1' } }), env)).status, 206);
  assert.equal((await worker.fetch(new Request('https://insightrpg.com/video/nie-ma.mp4'), env)).status, 404);
  const config = readFileSync(new URL('../wrangler.jsonc', import.meta.url), 'utf8');
  assert.match(config, /"binding": "ASSETS"/);
  assert.match(config, /"run_worker_first": \["\/api\/\*", "\/video\/\*"\]/);
});
