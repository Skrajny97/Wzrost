// "Co nowego?" on the page (3169–3172, 22.12.2026; src/client/screens/news.js,
// news-ask.js): the thumbs of a bigger change without a number until one's
// own vote, a change with its comments below them, neither below the
// Społeczność's level, and the question about a change once, on a quiet
// screen only. On just enough of a page (helpers/narrator-page.js); the names
// are synthetic.

import assert from 'node:assert/strict';
import { after, before, beforeEach, describe, test } from 'node:test';
import { narratorPage, settled } from './helpers/narrator-page.js';

describe('Co nowego? na stronie', () => {
  const page = narratorPage();
  const CHANGE = { id: 12, title: 'Wersja 9.9.9', body: '- Mapa.', name: 'Nowa mapa', art: 'art/squares/combat-explore', publishedAt: Date.now() - 3600000 };
  const COMMENT = { id: 7, characterId: 3, name: 'Radomira', level: 40, classId: 'mage', text: 'Ładna.', createdAt: Date.now(), own: false, role: null };
  let state;
  let kept;
  let sent;
  let answers;
  before(async () => {
    await page.ready;
    ({ state } = page);
    kept = { fetch: globalThis.fetch, content: state.content, character: state.character };
    state.content = { ...state.content, unlocks: [{ id: 'community', level: 5 }], chat: { maxLength: 500, adminMaxLength: 5000, linkMaxLength: 6000, rules: [{ name: 'Z szacunkiem', art: 'icons/guild-help', text: 'Pisz z szacunkiem.' }] } };
    globalThis.fetch = async (path, options) => {
      sent.push([options.method, String(path), options.body ? JSON.parse(options.body) : undefined]);
      // The longest address that fits.
      const [start] = Object.keys(answers).filter((one) => String(path).startsWith(one)).sort((one, other) => other.length - one.length);
      const answer = answers[start] ?? {};
      return new Response(JSON.stringify(answer), { status: 200 });
    };
  });
  after(() => {
    globalThis.fetch = kept.fetch;
    state.content = kept.content;
    state.character = kept.character;
  });
  beforeEach(() => {
    sent = [];
    state.character = { id: 1, name: 'Mirogniew', level: 30, tutorial: null, features: ['community'] };
    answers = {
      '/api/news/vote': { mine: 'up', up: 3, down: 1 },
      '/api/news/entry': { entry: { ...CHANGE, mine: null, talk: true, answer: 'Dzięki!', answeredAt: Date.now() } },
      '/api/news': { entries: [{ id: 13, title: 'Wersja 9.9.10', body: '- Drobiazg.\n- Drugi.', publishedAt: Date.now() }, { ...CHANGE, mine: null, comments: 2 }], big: [{ ...CHANGE, mine: null, comments: 2 }], seen: 13, since: 1 },
      '/api/news/talk': { messages: [COMMENT], hidden: [], role: null, rulesAccepted: true, mutedUntil: null },
    };
  });
  const open = async (at) => {
    const { mountNews } = await import('../src/client/screens/news.js');
    const screen = globalThis.document.createElement('main');
    globalThis.document.body.append(screen);
    mountNews(screen, { params: { at }, backHash: '#/postac' });
    await settled();
    await settled();
    return { screen, all: (name) => screen.find((node) => node.classList.contains(name)) };
  };
  const tap = async (node) => {
    node.click();
    await settled();
  };
  const thumbs = (all) => all('change-thumb').map((node) => [node.getAttribute('aria-pressed'), node.textContent]);

  test('the bigger changes: two thumbs without a number, then the vote with both, and its bar', async () => {
    const { all } = await open();
    assert.equal(all('change-tile').length, 1);
    assert.match(all('change-tile')[0].textContent, /Nowa mapa/);
    assert.deepEqual(thumbs(all), [['false', ''], ['false', '']]);
    assert.equal(all('change-bar').length, 0);
    await tap(all('change-thumb')[0]);
    assert.deepEqual(sent.at(-1), ['POST', '/api/news/vote', { id: 12, vote: 'up' }]);
    assert.deepEqual(thumbs(all), [['true', '3'], ['false', '1']]);
    assert.match(all('change-bar')[0].getAttribute('aria-label'), /75%/);
    // The same thumb again takes the vote back, and the numbers go.
    answers['/api/news/vote'] = { mine: null };
    await tap(all('change-thumb')[0]);
    assert.deepEqual(sent.at(-1)[2], { id: 12, vote: 'none' });
    assert.deepEqual(thumbs(all), [['false', ''], ['false', '']]);
  });

  test('"Wszystkie": a small entry goes by its first words, a bigger one is the same tile', async () => {
    const { all } = await open('wszystkie');
    assert.equal(all('change-tile').length, 1);
    assert.equal(all('news-small').length, 1);
    assert.equal(all('news-small-name')[0].textContent, 'Drobiazg.');
  });

  test("a change: its text, the author's answer, and the comments of its own channel, one's own on top", async () => {
    const { screen, all } = await open('12');
    assert.deepEqual(sent.map(([, path]) => path), ['/api/news/entry?id=12', '/api/news/talk?channel=news:12']);
    assert.match(all('change-answer')[0].textContent, /Odpowiedź autora.*Dzięki!/s);
    assert.match(all('change-rate')[0].textContent, /Wynik zobaczysz po oddaniu głosu/);
    assert.deepEqual(all('change-comment').map((node) => /Radomira.*poz\. 40.*Zgłoś.*Ładna\./s.test(node.textContent)), [true]);
    const field = screen.find((node) => node.getAttribute('id') === 'news-comment')[0];
    field.value = 'Też tak myślę.';
    answers['/api/news/talk'] = { message: { ...COMMENT, id: 8, name: 'Mirogniew', own: true, text: 'Też tak myślę.' } };
    const [form] = screen.find((node) => node.tagName === 'FORM');
    for (const listener of [form.listeners.submit].flat()) listener({ preventDefault() {}, currentTarget: form });
    await settled();
    assert.deepEqual(sent.at(-1), ['POST', '/api/news/talk', { channel: 'news:12', text: 'Też tak myślę.' }]);
    assert.match(all('change-comment')[0].textContent, /Mirogniew.*Usuń.*Też tak myślę\./s);
    assert.equal(all('change-comment').length, 2);
  });

  test('of one who plays on another server the comment says which, and leads neither to the character nor to a private message', async () => {
    const { characterId, ...elsewhere } = COMMENT;
    answers['/api/news/talk'].messages = [COMMENT, { ...elsewhere, id: 9, name: 'Witomira', server: '1' }];
    const { all } = await open('12');
    const [theirs, ours] = all('change-comment');
    assert.match(theirs.textContent, /Witomira.*poz\. 40.*Serwer 1.*Ładna\./s);
    assert.ok(!ours.textContent.includes('Serwer'));
    const button = (node) => node.find((one) => one.classList.contains('chat-name')).length;
    assert.deepEqual([button(theirs), button(ours)], [0, 1]);
    const sheet = globalThis.document.createElement('dialog');
    page.places.set('#sheet', [sheet]);
    const ways = async (node) => {
      await tap(node.find((one) => one.textContent === 'Zgłoś')[0]);
      return sheet.textContent;
    };
    const there = await ways(theirs);
    assert.ok(/Ta postać gra na Serwerze 1\./.test(there) && /Ukryj wiadomości tej postaci/.test(there) && !/Zobacz postać|Prywatna wiadomość/.test(there), there);
    assert.match(await ways(ours), /Zobacz postać.*Prywatna wiadomość/s);
  });

  test('without comments (NEWS_COMMENTS off) and below the level: the change is there to read', async () => {
    answers['/api/news/entry'].entry.talk = false;
    const quiet = await open('12');
    assert.equal(quiet.all('change-talk').length, 0);
    assert.equal(quiet.all('change-thumb').length, 2);
    answers['/api/news/entry'].entry.talk = true;
    state.character = { ...state.character, level: 4, features: [] };
    const low = await open('12');
    assert.equal(low.all('change-talk').length, 0);
    assert.equal(low.all('change-thumb').length, 0);
    assert.match(low.all('change-rate')[0].textContent, /od poziomu 5/);
  });

  test('the question: on a quiet screen only, told to the server at once, never twice', async () => {
    const { watchNews } = await import('../src/client/news.js');
    const { askAboutChange } = await import('../src/client/news-ask.js');
    const screen = globalThis.document.createElement('main');
    globalThis.document.body.append(screen);
    screen.prepend ??= (node) => screen.append(node);
    page.places.set('#screen', [screen]);
    const lines = () => screen.find((node) => node.classList.contains('change-ask'));
    askAboutChange('#/postac');
    assert.equal(lines().length, 0);
    answers['/api/news/latest'] = { newest: { id: 13, publishedAt: 5 }, seen: 0, since: 1, ask: { id: 12, question: 'Jak Ci się podoba nowa mapa?', talk: true } };
    watchNews(Date.now());
    await settled();
    // Not over a report, nor in the introduction.
    askAboutChange('#/raport/5');
    state.character = { ...state.character, tutorial: [] };
    askAboutChange('#/postac');
    assert.equal(lines().length, 0);
    state.character = { ...state.character, tutorial: null };
    askAboutChange('#/postac');
    assert.equal(lines().length, 1);
    assert.match(lines()[0].textContent, /Jak Ci się podoba nowa mapa\?/);
    assert.deepEqual(sent.at(-1), ['POST', '/api/news/asked', { id: 12 }]);
    askAboutChange('#/postac');
    assert.equal(lines().length, 1);
    page.places.delete('#screen');
  });
});
