// The game in the iPhone app (src/server/platform.js; DECISIONS.md,
// „Aplikacja na iPhone’a”): what the server leaves out for a request with
// X-Insight-App and only for it, the words of other shops and phones cut
// from the texts, and which files of the page still have such words, each
// for a reason. tools/ios-words.cjs reads the screens themselves.

import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, test } from 'node:test';
import { fileURLToPath } from 'node:url';

import { ELSEWHERE, forIos, noticeForIos, runOnPlatform, titleForIos } from '../src/server/platform.js';
import { useServer } from './helpers/server.js';

const read = (path) => JSON.parse(readFileSync(new URL(`../data/${path}.json`, import.meta.url), 'utf8'));
const APP = { 'X-Insight-App': 'ios/1' };
const inApp = (task) => runOnPlatform({ ios: true }, task);

describe('the words of other shops and phones', () => {
  test('a news entry loses the points with them, an answer only its sentences, and a text of nothing else is gone', () => {
    const body = '- Osada: nowe miejsce.\n- Punkty Systemu kupisz w aplikacji ze Sklepu Play. Zapłacisz BLIK-iem.\n- Poprawki.';
    assert.equal(forIos(body, { whole: true }), '- Osada: nowe miejsce.\n- Poprawki.');
    assert.equal(forIos('Dostajesz je za zadania. W aplikacji ze Sklepu Play możesz je również kupić.\nWydasz je w Sklepie Systemu.'), 'Dostajesz je za zadania.\nWydasz je w Sklepie Systemu.');
    assert.equal(forIos('- Insight jest w Sklepie Play.', { whole: true }), null);
    assert.equal(forIos('Sklep Systemu: nowe Ślady.'), 'Sklep Systemu: nowe Ślady.');
    assert.equal(titleForIos('Wersja 0.6.58: Insight w Sklepie Play'), 'Wersja 0.6.58');
  });

  test('every entry, question and answer of the data comes out clean, in both languages', () => {
    for (const folder of ['', 'en/']) {
      const entries = Object.values(read(`${folder}news`).drafts).filter((draft) => draft.body);
      const kept = entries.map((draft) => forIos(draft.body, { whole: true })).filter(Boolean);
      assert.ok(kept.every((body) => !ELSEWHERE.test(body)));
      assert.ok(kept.length > entries.length * 0.95, `${kept.length} of ${entries.length} entries left`);
      for (const entry of Object.values(read(`${folder}faq`).entries)) assert.ok(!entry.answer || forIos(entry.answer), entry.question);
    }
  });

  test('the word on a name changed speaks of the game’s rules in the app, and as it was elsewhere', () => {
    for (const [folder, rules] of [['', 'zasady gry'], ['en/', 'the game’s rules']]) {
      const notice = read(`${folder}chat`).names.renamed;
      assert.equal(noticeForIos(notice), notice);
      const shown = inApp(() => noticeForIos(notice));
      assert.ok(shown.includes(rules) && !ELSEWHERE.test(shown), shown);
    }
  });

  test('the help pages name no other store or phone, and no address or phone number of the seller', () => {
    for (const page of ['pomoc', 'support']) {
      const html = readFileSync(new URL(`../src/client/${page}.html`, import.meta.url), 'utf8').replace(/<!--[\s\S]*?-->/g, '');
      assert.ok(!ELSEWHERE.test(html), page);
      assert.match(html, /mailto:kontakt@insightrpg\.com/);
      assert.ok(!/\d{2}-\d{3}|\+48|tel:|(?:\d[ -]?){9}/.test(html.replace(/<head>[\s\S]*?<\/head>/, '')), page);
    }
  });

  test('every button that translates asks for the agreement first (translation.js)', () => {
    const client = fileURLToPath(new URL('../src/client', import.meta.url));
    const files = readdirSync(client, { recursive: true }).filter((file) => String(file).endsWith('.js') && readFileSync(join(client, file), 'utf8').includes("'/api/chat/translate'"));
    assert.deepEqual(files, ['translation.js']);
  });

  test('the button „Sign in with Apple” is Apple’s: its logo file unchanged and as tall as the button, its own titles, and only in the app', () => {
    const source = (name) => readFileSync(new URL(`../src/client/${name}`, import.meta.url), 'utf8');
    const [code, css, html] = [source('native-sign-in.js'), source('styles.css'), source('index.html')];
    // The drawing of "Logo – SIWA – Left-aligned – Black – Medium.svg".
    const [, drawing] = code.match(/<path [^>]*d="([^"]+)"/);
    assert.equal(createHash('sha256').update(drawing).digest('hex'), '870e7f7ff994651ec0d878cd0dd6007c2b99089332e65efb656a4862d3cabf74');
    assert.match(code, /viewBox="0 0 31 44"/);
    assert.match(css, /\.apple-button \{[^}]*height: 44px;[^}]*background: #fff;[^}]*color: #000;/);
    assert.match(css, /\.apple-logo \{[^}]*height: 44px;\s*width: 31px;/);
    assert.ok(code.includes("t('Zaloguj się, używając konta Apple')"));
    assert.equal(read('en/strings')['Zaloguj się, używając konta Apple'], 'Sign in with Apple');
    // No letter that only Apple's fonts have, and nothing of it on the web's page.
    for (const file of readdirSync(new URL('../src/client', import.meta.url), { recursive: true })) if (/\.(js|css|html)$/.test(String(file))) assert.ok(!/\uF8FF|xF8FF/i.test(source(String(file))), String(file));
    assert.ok(!html.includes('apple-button'));
  });

  // A file here has such words for players elsewhere; a new one has to say
  // why the app never shows them.
  const ELSEWHERE_ONLY = {
    'install.js': 'the app has no install button (runsAsApp)',
    'push.js': 'the app has a row of its own (nativePushRow)',
    'screens/shop.js': 'the notes on Google Play Billing; the app has no payments but Apple’s',
    'screens/shop-points.js': 'the purchase through Google Play and Stripe; the server gives the app neither',
    'screens/insight-pass.js': '„Autorski Wgląd”, not in the app’s code (tools/ios-client.mjs)',
    'screens/insight-talks.js': 'its talks with the author and its votes, not in the app’s code either',
    'insight-news.js': 'what is new in them, not in the app’s code either',
    'screens/author-insight.js': 'the author’s panel',
    'screens/author.js': 'the author’s panel',
    'screens/author-sales.js': 'the author’s panel',
    'screens/author-changes.js': 'the author’s panel',
    'smoothness.js': 'the phone and browser named for the author’s panel',
    'smoothness-words.js': 'the author’s panel',
  };
  test('no other file of the page has them in its texts', () => {
    const client = fileURLToPath(new URL('../src/client', import.meta.url));
    const files = readdirSync(client, { recursive: true }).filter((file) => String(file).endsWith('.js'));
    const found = files.filter((file) => {
      const code = readFileSync(join(client, file), 'utf8')
        .replace(/\/\*[\s\S]*?\*\//g, '')
        .replace(/^\s*\/\/.*$/gm, '')
        .replace(/\s\/\/ .*$/gm, '');
      return (code.match(/'(?:[^'\\\n]|\\.)*'|`(?:[^`\\]|\\.)*`/g) ?? []).some((text) => ELSEWHERE.test(text) && /\s/.test(text));
    });
    assert.deepEqual(found.map((file) => file.replaceAll('\\', '/')).filter((file) => !(file in ELSEWHERE_ONLY)), []);
  });
});

describe('a request from the app', () => {
  const { server, call, signUp } = useServer({ PAYMENTS: '', PAYMENTS_WEB: 'stripe', STRIPE_SECRET_KEY: ['sk', 'live', 'insight'].join('_'), STRIPE_WEBHOOK_SECRET: ['whsec', 'insight'].join('_'), ENGLISH: 'on' });
  const ask = async (method, path, { cookie, body, headers = APP } = {}) => {
    const response = await server.fetch(path, { method, headers: { ...headers, ...(cookie && { Cookie: cookie }), ...(body && { 'Content-Type': 'application/json' }) }, body: body && JSON.stringify(body) });
    return { status: response.status, data: await response.json() };
  };
  const player = async () => {
    const { cookie } = await signUp('iPhoniarz');
    await call('POST', '/api/character', { cookie, body: { name: 'Wrzosek', classId: 'mage', appearance: 'male' } });
    return cookie;
  };

  test('has no purchases but Apple’s, no gift code and no request for a rating in the Sklep Play; the same account has them in a browser', async () => {
    const cookie = await player();
    assert.equal((await ask('GET', '/api/payments', { cookie })).status, 404);
    assert.equal((await ask('POST', '/api/payments/order', { cookie, body: { packId: 'small', terms: true, adult: true, via: 'web' } })).status, 404);
    assert.equal((await ask('POST', '/api/gift-code', { cookie, body: { code: 'NIEMA' } })).data.error.code, 'not_found');
    assert.equal((await call('GET', '/api/payments', { cookie })).data.web, 'stripe');
    assert.equal((await call('POST', '/api/gift-code', { cookie, body: { code: 'NIEMA' } })).data.error.code, 'unknown_code');
    const [app, web] = [(await ask('GET', '/api/content')).data, (await call('GET', '/api/content')).data];
    assert.equal(app.giftTexts, null);
    assert.equal(app.community.rating, null);
    assert.ok(web.giftTexts && web.community.rating);
  });

  test('gets the rules of the Discord draws with their numbers, and nobody else does', async () => {
    const { rules } = (await ask('GET', '/api/content')).data.community.discord;
    assert.ok(rules.some(({ text }) => text.startsWith('Apple nie jest ich sponsorem')));
    assert.ok(rules.some(({ text }) => text.includes('60 Punktów Czasu') && text.includes('20:00')) && rules.every(({ text }) => !text.includes('{')));
    assert.equal('rules' in (await call('GET', '/api/content')).data.community.discord, false);
  });

  test('gets content, news and the FAQ without a word of other shops and phones, in both languages', async () => {
    const cookie = await player();
    const db = (await server.getWorker().getEnv()).DB;
    await db.prepare("INSERT INTO news (title, body, title_en, body_en, published_at) VALUES ('Wersja 1', '- Osada.\n- Zakup w Sklepie Play.', 'Version 1', '- Settlement.\n- Buying in the Play Store.', 1), ('Wersja 2', '- Zapłacisz BLIK-iem.', 'Version 2', '- Pay with BLIK.', 2)").run();
    for (const lang of ['pl', 'en']) {
      const headers = { ...APP, 'X-Lang': lang };
      for (const path of ['/api/content', '/api/news', '/api/faq']) {
        const { status, data } = await ask('GET', path, { cookie, headers });
        assert.equal(status, 200, path);
        assert.equal(ELSEWHERE.exec(JSON.stringify(data))?.[0] ?? null, null, `${path} ${lang}`);
      }
      const { entries } = (await ask('GET', '/api/news', { cookie, headers })).data;
      assert.deepEqual(entries.map((entry) => entry.body), [lang === 'pl' ? '- Osada.' : '- Settlement.']);
    }
    assert.equal((await call('GET', '/api/news', { cookie })).data.entries.length, 2);
  });

  test('a bigger change is as clean on every way it is read: the list, alone, the question asked and what is new', async () => {
    const cookie = await player();
    const db = (await server.getWorker().getEnv()).DB;
    const day = 24 * 3600000;
    const big = (id, at, name, body, question, answer) =>
      db
        .prepare("INSERT INTO news (id, title, body, title_en, body_en, published_at, big, name, name_en, art, question, question_en, answer, answer_en, answered_at) VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?, 'casino', ?, ?, ?, ?, 1)")
        .bind(id, `Wersja ${id}: ${name}`, body, `Version ${id}: ${name}`, body, at, name, name, question, question, answer, answer)
        .run();
    await db.prepare('UPDATE users SET created_at = 1').run();
    await big(1, Date.now() - 2 * day, 'Google Play', '- Osada.\n- Kup w Google Play.', 'Podoba Ci się Osada?', 'Dziękuję. W Google Play też.');
    await big(2, Date.now() - day, 'Android', '- Android.', 'Jak działa Android?', null);
    const list = (await ask('GET', '/api/news', { cookie })).data;
    assert.deepEqual([list.entries.map((entry) => entry.id), list.big.map((entry) => entry.id)], [[1], [1]]);
    assert.deepEqual([list.big[0].name, list.big[0].body], ['Wersja 1', '- Osada.']);
    const alone = (await ask('GET', '/api/news/entry?id=1', { cookie })).data.entry;
    assert.deepEqual([alone.title, alone.answer], ['Wersja 1', 'Dziękuję.']);
    assert.equal((await ask('GET', '/api/news/entry?id=2', { cookie })).status, 404);
    // The light of something new is the app's own newest, or it never goes out.
    const latest = (await ask('GET', '/api/news/latest', { cookie })).data;
    assert.equal(latest.newest.id, 1);
    for (const data of [list, alone, latest]) assert.equal(ELSEWHERE.exec(JSON.stringify(data))?.[0] ?? null, null);
    await db.prepare('DELETE FROM news WHERE id = 1').run();
    assert.equal((await ask('GET', '/api/news/latest', { cookie })).data.ask, null, 'no question about a change it does not show');
    assert.equal((await call('GET', '/api/news/latest', { cookie })).data.ask.question, 'Jak działa Android?');
    assert.equal((await call('GET', '/api/news/entry?id=2', { cookie })).status, 200);
  });
});
