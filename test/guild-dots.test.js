// The dots of a new request in the Prośby Gildii (the author, 22.12.2026:
// „Prośby od Gildii powinny wywoływać powiadomienie u innych graczy”;
// src/client/chat-news.js, guild-requests.js) and of Podbój, on just enough
// of a page (helpers/narrator-page.js): `asked` of the guild's todo, which
// the page asks for anyway, past the character's mark lights the Prośby, the
// Gildia and the Społeczność; the card on the page puts them out at once,
// tells the server once and unfolds its list; a request that comes while the
// card is open comes onto it. The names are synthetic.

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { after, before, test } from 'node:test';

import { narratorPage, settled } from './helpers/narrator-page.js';

const page = narratorPage();
const { requests: rules } = JSON.parse(readFileSync(new URL('../data/guilds.json', import.meta.url), 'utf8'));
// What the server says: the guild's requests (each with when it was made),
// the character's mark and what else waits in the guild.
const NONE = { trials: false, beast: false, expedition: false, requests: false, chest: false, guild: false, seat: false, conquest: false };
let hanging = [];
let mark = 0;
let todo = NONE;
let sent = [];
let kept;
let chat;
let card;
let play;

const asked = () => Math.max(0, ...hanging.map((one) => one.at));
const answers = {
  'GET /api/chat/latest': () => ({ latest: 0, conversations: [], mentions: { private: {} }, guild: { name: 'Gildia Próbna', tag: 'GP', latest: 0 }, seen: { requests: mark } }),
  'GET /api/guild/todo': () => ({ todo, help: 0, asked: asked() }),
  'GET /api/guild/requests': () => ({
    guild: { name: 'Gildia Próbna', tag: 'GP' },
    requests: hanging.map((one) => ({ id: one.at, characterId: 2, name: 'Prosząca', classId: 'mage', goods: { kind: 'herb', key: 'comfrey', name: 'Żywokost' }, count: 5, given: 0, left: 5, endsAt: 1, own: false, sameAccount: false, have: 3, inChest: 0, give: 3, giveWithChest: 3 })),
    mine: null,
    nextAt: null,
    waiting: false,
    locked: false,
    asked: asked(),
    known: [],
    ranking: [],
    rules,
    texts: rules.texts,
  }),
};

before(async () => {
  await page.ready;
  kept = { fetch: globalThis.fetch, storage: globalThis.localStorage };
  // The list of requests folded by the player before.
  const stored = new Map([['insight-fold-guild-requests-others', '0']]);
  globalThis.localStorage = { getItem: (key) => stored.get(key) ?? null, setItem: (key, value) => stored.set(key, String(value)), removeItem: (key) => stored.delete(key) };
  page.state.content = { ...page.state.content, rarities: [] };
  globalThis.fetch = async (path, options = {}) => {
    const call = `${options.method ?? 'GET'} ${path}`;
    const body = options.body ? JSON.parse(options.body) : null;
    sent.push(body ? `${call} ${JSON.stringify(body)}` : call);
    if (path === '/api/chat/seen') mark = Math.max(mark, body.requests ?? 0);
    return new Response(JSON.stringify(answers[call]?.() ?? {}), { status: 200 });
  };
  const { setCharacter } = await import('../src/client/state.js');
  chat = await import('../src/client/chat-news.js');
  ({ mountGuildRequests: card } = await import('../src/client/guild-requests.js'));
  play = (id) => setCharacter({ id, name: `Postać ${id}`, features: ['community'], tutorial: null });
});
after(() => {
  globalThis.fetch = kept.fetch;
  globalThis.localStorage = kept.storage;
});

// The dots: of the tab Prośby, of any part of the Gildia (its square in the
// Społeczność), and of the Społeczność on the bar.
const dots = () => [chat.guildTodoNews('requests'), chat.guildTodoNews(), chat.communityNews()];
const LIT = [true, true, true];
const OUT = [false, false, false];
const check = () => chat.checkGuildTodo({ now: true });
const unfolded = (body) => body.querySelectorAll('.fold-part')[0].getAttribute('open') !== null;

test('a request not seen lights the Prośby, the Gildia and the Społeczność, and no other part; its card puts them out and tells the server once', async () => {
  play(1);
  await chat.checkChat({ now: true });
  await check();
  assert.deepEqual(dots(), OUT);

  hanging = [{ at: 1000 }];
  await check();
  assert.deepEqual(dots(), LIT);
  assert.equal(chat.guildTodoNews('trials'), false);

  sent = [];
  const body = globalThis.document.createElement('div');
  globalThis.document.body.append(body);
  const part = card(body);
  await settled();
  assert.deepEqual(dots(), OUT);
  assert.deepEqual(sent, ['GET /api/guild/requests', 'POST /api/chat/seen {"requests":1000}']);
  // The list the player had folded opens by itself for the new request.
  assert.equal(unfolded(body), true);
  // The guild asked anew: still seen.
  await check();
  assert.deepEqual(dots(), OUT);

  // Another request while the card is open comes onto it.
  sent = [];
  hanging = [{ at: 1000 }, { at: 2000 }];
  await check();
  await settled();
  assert.deepEqual(sent, ['GET /api/guild/todo', 'GET /api/guild/requests', 'POST /api/chat/seen {"requests":2000}']);
  assert.equal(body.querySelectorAll('.guild-request').length, 2);
  assert.deepEqual(dots(), OUT);

  // Not while the player writes how many to give: the dot stays then.
  const field = body.querySelectorAll('.guild-give-count')[0];
  Object.assign(field, { value: '1', defaultValue: '3' });
  sent = [];
  hanging = [...hanging, { at: 3000 }];
  await check();
  await settled();
  assert.deepEqual(sent, ['GET /api/guild/todo']);
  assert.deepEqual(dots(), LIT);
  part.unmount();

  // Nothing new on the next look: no mark to send, the list as it was left.
  hanging = hanging.slice(0, 2);
  await check();
  sent = [];
  const again = card(body);
  await settled();
  assert.deepEqual(sent, ['GET /api/guild/requests']);
  assert.equal(unfolded(body), false);
  again.unmount();
});

test('a request seen on another device, or gone, lights nothing; another character has its own mark', async () => {
  hanging = [{ at: 5000 }];
  await check();
  assert.deepEqual(dots(), LIT);
  // Read on the computer: the phone hears it with the chat's next check.
  mark = 5000;
  await chat.checkChat({ now: true });
  assert.deepEqual(dots(), OUT);
  hanging = [{ at: 6000 }];
  await check();
  assert.deepEqual(dots(), LIT);
  // Filled or taken back meanwhile.
  hanging = [];
  await check();
  assert.deepEqual(dots(), OUT);

  hanging = [{ at: 4000 }];
  mark = 0;
  play(2);
  assert.deepEqual(dots(), OUT);
  await chat.checkChat({ now: true });
  await check();
  assert.deepEqual(dots(), LIT);
});

test('Podbój lights the Gildia and the Społeczność only while the server says so', async () => {
  hanging = [];
  todo = { ...NONE, conquest: true };
  await check();
  assert.deepEqual([chat.guildTodoNews('conquest'), ...dots()], [true, false, true, true]);
  // Its guild holds all the territories it may (src/server/conquest.js).
  todo = NONE;
  await check();
  assert.deepEqual([chat.guildTodoNews('conquest'), ...dots()], [false, false, false, false]);
});
