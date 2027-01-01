// The FAQ (src/server/faq.js; the author, 22.12.2026): the questions of
// data/faq.json and the author's own, by topic, for every player; adding,
// correcting, moving, hiding and deleting them in the Panel autora; their
// English; and a question's address in the chat.

import assert from 'node:assert/strict';
import { beforeEach, describe, test } from 'node:test';

import balance from '../data/balance.json' with { type: 'json' };
import rawEnFaq from '../data/en/faq.json' with { type: 'json' };
import rawFaq from '../data/faq.json' with { type: 'json' };
import guilds from '../data/guilds.json' with { type: 'json' };
import house from '../data/house.json' with { type: 'json' };
import insight from '../data/insight.json' with { type: 'json' };
import invasions from '../data/invasions.json' with { type: 'json' };
import professions from '../data/professions.json' with { type: 'json' };
import quests from '../data/quests.json' with { type: 'json' };
import settlement from '../data/settlement.json' with { type: 'json' };
import unlocks from '../data/unlocks.json' with { type: 'json' };
import { buildContent, faintPenalty, withPace, xpToNext } from '../src/engine/index.js';
import { withLevels } from '../src/engine/pace.js';
import { loadData } from '../tools/validate-data.mjs';
import { content } from './helpers/content.js';
import { useServer } from './helpers/server.js';

// The words as the game shows them: the levels they name are put in from the
// data, as another server may have others (data/pace.json).
const shown = (data) => JSON.parse(JSON.stringify(withLevels(data, content.namedLevels)).replaceAll('{freeResetOf}', data.levelOf.character));
const [faq, enFaq] = [shown(rawFaq), shown(rawEnFaq)];

const starter = (id) => faq.entries.find((entry) => entry.id === id);

// Without those that wait for a part of the game still switched off.
// The oak of the Bractwa is in the game wherever the glade is not.
const starting = faq.entries.filter((entry) => !entry.switch || entry.switch === 'oak');

describe('FAQ', () => {
  const { call, db, signUp } = useServer({ AUTHOR_LOGINS: 'szef' });
  let player;
  let author;

  beforeEach(async () => {
    ({ cookie: player } = await signUp('gracz'));
    await call('POST', '/api/character', { cookie: player, body: { name: 'Gracz', classId: 'mage', appearance: 'female' } });
    ({ cookie: author } = await signUp('szef'));
    await (await db()).prepare("UPDATE users SET google_sub = 'szef' WHERE login = 'szef'").run();
  });

  const read = async () => (await call('GET', '/api/faq', { cookie: player })).data;
  const change = (path, body, cookie = author) => call('POST', `/api/author/faq${path}`, { cookie, body });
  const add = async (body) => {
    const answer = await change('', { topic: 'other', question: 'Nowe pytanie?', answer: 'Nowa odpowiedź.', ...body });
    assert.equal(answer.status, 200, JSON.stringify(answer.data));
    return answer.data.entries.find((entry) => entry.question === (body.question ?? 'Nowe pytanie?').trim());
  };

  test('every player reads the starting questions, by topic, with their screens; without an account nobody does', async () => {
    assert.equal((await call('GET', '/api/faq')).status, 401);
    const { topics, entries } = await read();
    assert.deepEqual(entries.map((entry) => entry.question).sort(), starting.map((entry) => entry.question).sort());
    // In each topic, in the order of the data; a topic with no question is
    // not there.
    for (const topic of topics) {
      assert.deepEqual(
        entries.filter((entry) => entry.topic === topic.id).map((entry) => entry.question),
        starting.filter((entry) => entry.topic === topic.id).map((entry) => entry.question),
      );
    }
    assert.deepEqual(
      topics.map((topic) => topic.id),
      faq.topics.map((topic) => topic.id).filter((id) => starting.some((entry) => entry.topic === id)),
    );
    const evolution = entries.find((entry) => entry.question === starter('evolution').question);
    assert.deepEqual(evolution.screen, { label: 'Przejdź do Ewolucji', hash: faq.screens.find((one) => one.id === 'evolution').hash });
    // The Ustawienia are a window, with no address.
    assert.equal(entries.find((entry) => entry.question === starter('skin').question).screen.hash, null);
    // Two players at once, and again: each question is there once.
    await Promise.all([read(), read()]);
    assert.equal((await read()).entries.length, starting.length);
  });

  test('only the author finds the editor', async () => {
    const [{ id }] = (await read()).entries;
    assert.equal((await call('GET', '/api/author/faq', { cookie: player })).status, 404);
    assert.equal((await call('GET', '/api/author/faq')).status, 401);
    for (const [path, body] of [
      ['', { topic: 'other', question: 'x', answer: 'y' }],
      ['/edit', { id, topic: 'other', question: 'x', answer: 'y' }],
      ['/move', { id, before: null }],
      ['/hide', { id, hidden: true }],
      ['/delete', { id }],
    ]) {
      const answer = await change(path, body, player);
      assert.equal(answer.status, 404, path);
      assert.equal(answer.data.error.code, 'not_found', path);
    }
    assert.equal((await read()).entries.length, starting.length);
  });

  test('a new question goes to the end of its topic; its words stay words, and its limits hold', async () => {
    const { id } = await add({ topic: 'start', question: '  Co to jest <b>Obóz</b>?\n', answer: 'Pierwszy wiersz.\r\n\r\n- punkt\u0007', screen: 'camp' });
    const { entries } = await read();
    const mine = entries.find((entry) => entry.id === id);
    assert.equal(mine.question, 'Co to jest <b>Obóz</b>?');
    assert.equal(mine.answer, 'Pierwszy wiersz.\n\n- punkt');
    assert.equal(mine.screen.hash, '#/oboz');
    assert.equal(entries.filter((entry) => entry.topic === 'start').at(-1).id, id);
    for (const [body, code] of [
      [{ question: '   ' }, 'invalid_question'],
      [{ question: 7 }, 'invalid_question'],
      [{ question: 'a'.repeat(faq.limits.question + 1) }, 'invalid_question'],
      [{ answer: '' }, 'invalid_answer'],
      [{ answer: 'a'.repeat(faq.limits.answer + 1) }, 'invalid_answer'],
      [{ topic: 'nowy' }, 'invalid_topic'],
      [{ screen: 'https://example.com' }, 'invalid_screen'],
      [{ screen: 'toString' }, 'invalid_screen'],
      [{ screen: ['camp'] }, 'invalid_screen'],
    ]) {
      const answer = await change('', { topic: 'other', question: 'x', answer: 'y', ...body });
      assert.equal(answer.status, 400, JSON.stringify(body).slice(0, 60));
      assert.equal(answer.data.error.code, code);
    }
    // The longest answer there may be, in signs JSON writes longest.
    await add({ question: 'Najdłuższa?', answer: '„'.repeat(faq.limits.answer) });
  });

  test('the FAQ holds only so many questions', async () => {
    await read();
    const base = await db();
    await base.batch(Array.from({ length: faq.limits.entries - starting.length }, (_, i) => base.prepare("INSERT INTO faq (topic, position, question, answer, created_at) VALUES ('other', ?, 'x', 'y', 1)").bind(i + 1)));
    const answer = await change('', { topic: 'other', question: 'x', answer: 'y' });
    assert.equal(answer.data.error.code, 'faq_full');
  });

  test('a question is corrected, and in another topic goes to its end; a starting one left in its words stays the data’s', async () => {
    const view = (await call('GET', '/api/author/faq', { cookie: author })).data;
    const skin = view.entries.find((entry) => entry.question === starter('skin').question);
    assert.equal(skin.starter, true);
    const moved = (await change('/edit', { ...skin, topic: 'account' })).data.entries;
    assert.equal(moved.filter((entry) => entry.topic === 'account').at(-1).id, skin.id);
    assert.equal(moved.find((entry) => entry.id === skin.id).starter, true);
    const { data } = await change('/edit', { ...skin, topic: 'account', answer: 'W Ustawieniach.', screen: null });
    const corrected = data.entries.find((entry) => entry.id === skin.id);
    assert.deepEqual([corrected.answer, corrected.starter, corrected.screen], ['W Ustawieniach.', false, null]);
    const seen = (await read()).entries.find((entry) => entry.id === skin.id);
    assert.equal(seen.answer, 'W Ustawieniach.');
    assert.equal(seen.screen, undefined);
    for (const id of [undefined, null, 0, -1, 1.5, '1', [], 2 ** 60]) assert.equal((await change('/edit', { ...skin, id })).status, 400, String(id));
    assert.equal((await change('/edit', { ...skin, id: 9999 })).status, 404);
  });

  test('a question moves within its topic only', async () => {
    const ids = async () => (await read()).entries.filter((entry) => entry.topic === 'start').map((entry) => entry.id);
    const [first, second, third, ...rest] = await ids();
    await change('/move', { id: third, before: first });
    assert.deepEqual(await ids(), [third, first, second, ...rest]);
    await change('/move', { id: third, before: null });
    assert.deepEqual(await ids(), [first, second, ...rest, third]);
    const other = (await read()).entries.find((entry) => entry.topic !== 'start').id;
    for (const before of [other, 9999, '1', first]) assert.equal((await change('/move', { id: first, before })).data.error.code, 'invalid_place', String(before));
    assert.deepEqual(await ids(), [first, second, ...rest, third]);
  });

  test('a hidden question leaves the players and waits for the author; a deleted one never comes back', async () => {
    const { entries } = await read();
    const [{ id }, { id: gone }] = entries;
    const hidden = (await change('/hide', { id, hidden: true })).data.entries.find((entry) => entry.id === id);
    assert.equal(hidden.hidden, true);
    assert.ok(!(await read()).entries.some((entry) => entry.id === id));
    await change('/hide', { id, hidden: false });
    assert.ok((await read()).entries.some((entry) => entry.id === id));
    const after = (await change('/delete', { id: gone })).data.entries;
    assert.ok(!after.some((entry) => entry.id === gone));
    // Not even as a starting question put in anew.
    assert.equal((await read()).entries.length, entries.length - 1);
    assert.equal((await change('/hide', { id: gone, hidden: false })).status, 404);
  });

  test('a question’s address in the chat becomes its number, so a player may send it; any other link is still refused', async () => {
    await (await db()).prepare('UPDATE characters SET level = 10').run();
    await call('POST', '/api/chat/rules', { cookie: player, body: {} });
    const say = (text) => call('POST', '/api/chat', { cookie: player, body: { channel: 'global', text } });
    const sent = await say('Zobacz: Jak działa Arena? https://insightrpg.com/#/faq/9');
    assert.equal(sent.status, 201, JSON.stringify(sent.data));
    assert.equal(sent.data.message.text, 'Zobacz: Jak działa Arena? FAQ #9');
    await (await db()).prepare('UPDATE chat_messages SET created_at = created_at - 600000').run();
    for (const text of ['https://insightrpg.com/#/faq/9/obce', 'https://obca.example/inne#/faq/9', 'www.obca.pl']) assert.equal((await say(text)).status, 400, text);
  });
});

// The author's words in English by the translator, kept once made; the
// starting ones by hand (data/en/faq.json).
describe('FAQ po angielsku', () => {
  const { server, db, signUp } = useServer({ AUTHOR_LOGINS: 'szef', ENGLISH: 'on', FAKE_TRANSLATOR: 'on' });
  const ask = async (method, path, { body, cookie, lang } = {}) => {
    const headers = { ...(body !== undefined && { 'Content-Type': 'application/json' }), ...(cookie && { Cookie: cookie }), ...(lang && { 'X-Lang': lang }) };
    const response = await server.fetch(path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
    return { status: response.status, data: await response.json() };
  };

  test('a starting question reads in its own English, the author’s in the translator’s, and a corrected one anew', async () => {
    const { cookie } = await signUp('szef');
    await (await db()).prepare("UPDATE users SET google_sub = 'szef' WHERE login = 'szef'").run();
    const list = async (lang) => (await ask('GET', '/api/faq', { cookie, lang })).data;
    const english = await list('en');
    const names = Object.fromEntries(english.topics.map((topic) => [topic.id, topic.name]));
    assert.equal(names.character, enFaq.topics.character.name);
    const arena = english.entries.find((entry) => entry.question === enFaq.entries.arena.question);
    assert.equal(arena.answer, enFaq.entries.arena.answer);
    assert.equal(arena.screen.label, enFaq.screens.arena.label);
    // The author's panel stays in Polish.
    const panel = (await ask('GET', '/api/author/faq', { cookie, lang: 'en' })).data;
    assert.ok(panel.entries.some((entry) => entry.question === starter('arena').question && entry.english));

    const made = await ask('POST', '/api/author/faq', { cookie, body: { topic: 'other', question: 'Czy będzie zima?', answer: 'Tak:\n- w grudniu.' } });
    const mine = made.data.entries.find((entry) => entry.question === 'Czy będzie zima?');
    assert.equal(mine.english, true);
    const shown = async (lang) => (await list(lang)).entries.find((entry) => entry.id === mine.id);
    assert.equal((await shown('pl')).question, 'Czy będzie zima?');
    assert.deepEqual([(await shown('en')).question, (await shown('en')).answer], ['[pl→en] Czy będzie zima?', '[pl→en] Tak:\n- [pl→en] w grudniu.']);
    await ask('POST', '/api/author/faq/edit', { cookie, body: { ...mine, answer: 'Tak, w grudniu.' } });
    assert.equal((await shown('en')).answer, '[pl→en] Tak, w grudniu.');
    // One without its English gets it on the first list in English.
    await (await db()).prepare('UPDATE faq SET question_en = NULL, answer_en = NULL WHERE id = ?').bind(mine.id).run();
    assert.equal((await shown('en')).question, '[pl→en] Czy będzie zima?');
    const kept = await (await db()).prepare('SELECT question_en FROM faq WHERE id = ?').bind(mine.id).first();
    assert.equal(kept.question_en, '[pl→en] Czy będzie zima?');
  });
});

// The Teren Bractw's question waits for the module.
describe('FAQ with BROTHERHOODS on', () => {
  const { call, signUp } = useServer({ SETTLEMENT: 'on', BROTHERHOODS: 'on' });

  test('the question of the Teren Bractw comes with the module, in both languages, with the level it opens at', async () => {
    const { cookie } = await signUp('gracz');
    const asked = faq.entries.find((entry) => entry.switch === 'brotherhoods');
    const { entries } = (await call('GET', '/api/faq', { cookie })).data;
    const mine = entries.find((entry) => entry.question === asked.question);
    assert.deepEqual([mine.answer, mine.screen], [asked.answer, { label: 'Przejdź na Teren Bractw', hash: '#/bractwa' }]);
    for (const answer of [asked.answer, enFaq.entries[asked.id].answer]) assert.ok(answer.includes(String(unlocks.find((unlock) => unlock.id === 'settlement').level)));
    // The one about the oak in the Osada goes meanwhile.
    assert.ok(!entries.some((entry) => entry.question === faq.entries.find((one) => one.id === 'oak').question));
  });
});

// The answers name numbers of the game: one changed in the data wants its
// answer changed too, in both languages.
// The Leże Bestii and the Mapa za Bramą (GUILD_DEN, GUILD_MAP): their
// questions are there with them, after the guild's own, and not before.
describe('FAQ with the Leże and the Mapa', () => {
  const { call, signUp } = useServer({ GUILD_GATE: 'on', GUILD_DEN: 'on', GUILD_MAP: 'on' });
  test('their questions come after the one about guilds', async () => {
    const { cookie } = await signUp('gracz');
    const { entries } = (await call('GET', '/api/faq', { cookie })).data;
    const asked = entries.filter((entry) => entry.topic === 'players').map((entry) => entry.question);
    const at = asked.indexOf(starter('guild').question);
    assert.deepEqual(asked.slice(at + 1, at + 4), ['guild-den', 'guild-map', 'guild-map-small'].map((id) => faq.entries.find((entry) => entry.id === id).question));
  });
});

// Where the Brama has its teams (GUILD_TEAMS) their questions stand in the
// place of the Mapa's.
describe('FAQ with the teams of the Brama Wypraw', () => {
  const { call, signUp } = useServer({ GUILD_GATE: 'on', GUILD_DEN: 'on', GUILD_MAP: 'on', GUILD_TEAMS: 'on' });
  test('the questions about the teams come after the one about guilds, and none about the Mapa', async () => {
    const { cookie } = await signUp('gracz');
    const { entries } = (await call('GET', '/api/faq', { cookie })).data;
    const asked = entries.filter((entry) => entry.topic === 'players').map((entry) => entry.question);
    const at = asked.indexOf(starter('guild').question);
    assert.deepEqual(asked.slice(at + 1, at + 5), ['guild-den', 'guild-teams', 'guild-teams-leader', 'guild-teams-small'].map((id) => starter(id).question));
    for (const id of ['guild-map', 'guild-map-small']) assert.ok(!asked.includes(starter(id).question), id);
  });
});

// „Czym różnią się serwery?” (SERVERS "on"): the pace is one for both, and how
// many characters an account has on each is put in.
describe('FAQ with the servers open', () => {
  const { server, signUp } = useServer({ SERVERS: 'on', ENGLISH: 'on' });
  test('the question on the servers says what is of each its own and what is the same', async () => {
    const { cookie } = await signUp('gracz');
    const asked = async (lang) => {
      const { entries } = await (await server.fetch('/api/faq', { headers: { Cookie: cookie, 'X-Lang': lang } })).json();
      return entries.find(({ question }) => question === (lang === 'en' ? enFaq.entries.servers : starter('servers')).question).answer;
    };
    const { characters } = balance.account;
    const [polish, english] = [await asked('pl'), await asked('en')];
    for (const words of ['Poziomy, odblokowania i zasady są tam takie same jak na Serwerze 0', `do ${characters} postaci`]) assert.ok(polish.includes(words), `${words}: ${polish}`);
    for (const words of ['Its levels, unlocks and rules are the same as on Server 0', `up to ${characters} characters`]) assert.ok(english.includes(words), `${words}: ${english}`);
  });
});

describe('the numbers in the starting answers', () => {
  const level = (id) => unlocks.find((unlock) => unlock.id === id).level;
  const { hermit, arena, market } = settlement;
  const { timePoints, parties, progression } = balance;
  const chests = ['daily', 'weekly', 'monthly'].map((period) => quests.periods[period].chest.systemPoints);
  const numbers = {
    'time-points': [timePoints.generateMinutes, timePoints.play.daily, hermit.timePoints.daily, house.points[0], house.points.at(-1)],
    evolution: progression.classEvolutionLevels.slice(0, 5),
    bound: [hermit.chamber.hours.common, hermit.chamber.hours.divine],
    'lower-level': [hermit.level.timePoints],
    // One first draw in so many comes to 90%.
    quality: [hermit.quality.timePoints, 90, Math.round(1 / (1 - 0.9 ** (1 / hermit.quality.power)) / 5) * 5, hermit.quality.floorStep * 100, hermit.quality.floorMost * 100],
    market: [level('settlement'), market.offers, market.hours, market.fee * 100],
    'chest-at-hand': [balance.account.chestLevel],
    'taken-apart': [balance.crafting.luckyParts, professions.jewelcrafting.salvage.gemChance * 100],
    'gem-levels': professions.minerals.filter((mineral) => mineral.formerLevel || mineral.setOnly).map((mineral) => mineral.level),
    arena: [level('arena'), arena.fightsPerDay],
    guild: [guilds.found.level, guilds.found.gold],
    'guild-den': [guilds.gate.attacksPerDay],
    'guild-map': [guilds.map.hours],
    'guild-teams': [guilds.map.hours, guilds.map.teams.heart.hour],
    'guild-teams-leader': [guilds.map.teams.silentDays],
    'guild-crest': [guilds.crest.signs.length, guilds.crest.colours.length],
    // Its example: a blow for 1000 at 69% leaves 310.
    'blow-takes': [1000, 69, 310],
    party: [level('party'), parties.size, parties.classSpread, parties.highClassSpread.above, parties.highClassSpread.spread],
    'system-points': chests,
    insight: [insight.days, insight.pointsPerDay, insight.withdrawalDays],
    horse: [settlement.stable.kinds[0].level],
    'work-queue': [professions.orders.places, ...professions.orders.spaces.map((one) => one.places), professions.orders.hours],
    // Those of the parts still switched off too (`switch`).
    invasions: [level('arena'), invasions.price, invasions.limits.made, invasions.limits.received],
    invaded: [invasions.toll * 100, invasions.limits.revengeHours],
    oak: [level('oak'), 30, settlement.oak.bonus[1], settlement.oak.bonus.at(-1)],
    wheel: [settlement.casino.wheel.goods.from, ...settlement.casino.wheel.materials.map((one) => one.from), settlement.casino.wheel.shoes.need, settlement.casino.wheel.shoes.material.from],
    // Wood and stone cost the same at every level (house.test.js).
    house: [level('house'), house.building.costs[0].levels[0], house.building.costs[0].levels.at(-1), house.points[0], house.points.at(-1)],
  };
  const starter = (id) => faq.entries.find((entry) => entry.id === id);
  for (const [id, wanted] of Object.entries(numbers)) {
    test(id, () => {
      for (const answer of [starter(id).answer, enFaq.entries[id].answer]) {
        const there = [...answer.replace(/(\d)[ ,\u00a0](?=\d{3}\b)/g, '$1').matchAll(/\d+/g)].map((found) => Number(found[0]));
        for (const number of wanted) assert.ok(there.includes(number), `${id}: ${number} in "${answer}"`);
      }
    });
  }

  test('a defeat takes usually a third of a level at most, as its answer says, on the curve of the game', () => {
    const game = buildContent(withPace(loadData(), '0'));
    const shares = Array.from({ length: progression.maxLevel }, (_, index) => faintPenalty(index + 1, Infinity, game) / xpToNext(index + 1, game));
    assert.ok(shares.slice(2).every((share) => share < 0.37) && Math.max(...shares) <= 0.5);
    assert.ok(starter('defeat').answer.includes('zwykle najwyżej około jednej trzeciej tego, ile trzeba na następny poziom') && enFaq.entries.defeat.answer.includes('usually at most about a third of what the next level needs'));
  });
});
