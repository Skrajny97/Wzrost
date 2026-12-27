// The page in the iPhone app (src/client/native-app.js, ios/): requests to
// the server go through the app, and without the app everything is as in a
// browser. And the list of the page's files the app updates itself by
// (tools/client-manifest.mjs).

import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

import { clientManifest } from '../tools/client-manifest.mjs';
import { mediaOf } from '../tools/ios-bundle.mjs';

const CLIENT = fileURLToPath(new URL('../src/client', import.meta.url));

// The module reads what the app left on the page as it loads, so each test
// loads it anew.
let copies = 0;
const load = () => import(`../src/client/native-app.js?copy=${++copies}`);

async function inApp(answer, run) {
  const messages = [];
  globalThis.insightNative = { platform: 'ios', build: 7, version: '1.0', site: 'https://insightrpg.com', push: false };
  globalThis.webkit = { messageHandlers: { insight: { postMessage: async (message) => (messages.push(message), answer(message)) } } };
  try {
    await run(await load(), messages);
  } finally {
    delete globalThis.insightNative;
    delete globalThis.webkit;
  }
}

test('w przeglądarce zapytania idą zwykłym fetch, a dodatki aplikacji milczą', async () => {
  const app = await load();
  const before = globalThis.fetch;
  const asked = [];
  globalThis.fetch = async (...args) => (asked.push(args), new Response('{}'));
  try {
    const options = { method: 'POST', body: '{}' };
    await app.apiFetch('/api/me', options);
    assert.deepEqual(asked, [['/api/me', options]]);
  } finally {
    globalThis.fetch = before;
  }
  assert.equal(app.inIosApp(), false);
  assert.equal(app.nativePush(), false);
  assert.equal(await app.screenShown(), null);
  assert.equal(await app.newVersionReady(), false);
  app.haptic('success');
});

test('w aplikacji zapytanie idzie przez nią, a odpowiedź wygląda jak z fetch', async () => {
  await inApp(
    () => ({ status: 401, contentType: 'application/json', body: '{"error":{"code":"unauthorized"}}' }),
    async (app, messages) => {
      const response = await app.apiFetch('/api/me', { method: 'GET', headers: { 'X-Lang': 'pl' }, credentials: 'same-origin' });
      assert.deepEqual(messages, [{ type: 'api', method: 'GET', path: '/api/me', headers: { 'X-Lang': 'pl' } }]);
      assert.equal(response.ok, false);
      assert.equal(response.status, 401);
      assert.equal((await response.json()).error.code, 'unauthorized');
      assert.equal(app.siteOrigin(), 'https://insightrpg.com');
    },
  );
});

test('strona mówi aplikacji, na którym serwerze gra, a starsza aplikacja może tego nie znać', async () => {
  await inApp(
    ({ type }) => {
      if (type === 'server') throw new Error('unknown message');
    },
    async (app, messages) => {
      assert.equal(await app.tellServer('1'), null);
      assert.deepEqual(messages, [{ type: 'server', server: '1' }]);
    },
  );
  assert.equal(await (await load()).tellServer('1'), null);
});

test('w aplikacji zgłoszenie z obrazkiem idzie w częściach, plik jako base64', async () => {
  const Reader = globalThis.FileReader;
  // Node has no FileReader: a stand-in with what the module uses of it.
  globalThis.FileReader = class {
    async readAsDataURL(blob) {
      this.result = `data:${blob.type};base64,${Buffer.from(await blob.arrayBuffer()).toString('base64')}`;
      this.onload();
    }
  };
  try {
    await inApp(
      () => ({ status: 200, contentType: 'application/json', body: '{"ok":true}' }),
      async (app, messages) => {
        const form = new FormData();
        form.append('text', 'Coś nie działa');
        form.append('image', new File([new Uint8Array([1, 2, 255])], 'zrzut.jpg', { type: 'image/jpeg' }));
        assert.equal((await app.apiFetch('/api/bug-reports', { method: 'POST', headers: {}, body: form })).ok, true);
        assert.deepEqual(messages[0].form, [
          { name: 'text', value: 'Coś nie działa' },
          { name: 'image', filename: 'zrzut.jpg', type: 'image/jpeg', base64: 'AQL/' },
        ]);
      },
    );
  } finally {
    globalThis.FileReader = Reader;
  }
});

test('bez połączenia zapytanie w aplikacji odrzuca jak fetch, a dodatki nie rzucają', async () => {
  await inApp(
    () => {
      throw new Error('network');
    },
    async (app) => {
      await assert.rejects(app.apiFetch('/api/me'));
      assert.equal(await app.newVersionReady(), false);
      app.haptic('success');
      await app.shareLink({ text: 'a', url: 'https://insightrpg.com' });
    },
  );
});

test('lista plików strony: kod z całym skrótem, grafiki i dźwięki osobno, bez plików samej przeglądarki', () => {
  const manifest = clientManifest(CLIENT, '1.2.3 (abc)');
  assert.equal(manifest.version, '1.2.3 (abc)');
  assert.ok(manifest.minAppBuild >= 1);
  const hash = (path) => createHash('sha256').update(readFileSync(join(CLIENT, path))).digest('hex');
  for (const path of ['/index.html', '/app.js', '/native-app.js', '/styles.css', '/screens/combat.js', '/logo.png']) assert.equal(manifest.code[path], hash(path), path);
  assert.equal(manifest.media['/art/narrator/narrator.png'], hash('/art/narrator/narrator.png').slice(0, 16));
  assert.ok(Object.keys(manifest.media).every((path) => /^\/(art|audio|video)\//.test(path)));
  for (const path of ['/sw.js', '/_headers', '/regulamin.html', '/terms.html', '/pomoc.html', '/client-manifest.json', '/.well-known/assetlinks.json']) assert.ok(!(path in manifest.code), path);
});

test('aplikacja niesie grafiki pierwszych ekranów, a nie całość', () => {
  const { media } = clientManifest(CLIENT, 'x');
  const carried = mediaOf(media);
  for (const path of ['/art/narrator/narrator.png', '/art/portraits/mage-female.png', '/art/nav/combat.png', '/audio/sfx/tab-1.mp3', '/audio/music/background-v1.mp3']) assert.ok(carried.includes(path), path);
  assert.ok(carried.length < Object.keys(media).length / 3);
});
