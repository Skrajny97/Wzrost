// A guild's own ranks with their rights (GUILD_PEOPLE; src/server/guild-ranks.js,
// guild-rights.js; DECISIONS.md, „Gildia: członkowie, karta członka i własne rangi”): what
// the leader alone may do with them and what is refused, what each right opens in the guild
// and that nothing opens without it, the rank beside the name of who writes to the guild,
// the lead handed over, taken over and left, a rank gone while somebody has it, two hands at
// once, and nothing of it without the switch. All names are made up.

import assert from 'node:assert/strict';
import { beforeEach, describe, test } from 'node:test';

import enGuilds from '../data/en/guilds.json' with { type: 'json' };
import starters from '../data/faq.json' with { type: 'json' };
import { keeperNeeds } from '../src/engine/index.js';
import { content as gameContent } from '../src/server/content.js';
import { readFeatures } from '../src/server/features.js';
import { applicationNotices } from '../src/server/guild-applications.js';
import { openForumTopic } from '../src/server/guild-forum.js';
import { changeGuildRank, giveGuildRank, makeGuildRank, removeGuildRank } from '../src/server/guild-ranks.js';
import { mayIn, maySql, rankIdOf } from '../src/server/guild-rights.js';
import { kickFromGuild } from '../src/server/guilds.js';
import { runInLanguage } from '../src/server/i18n.js';
import { content } from './helpers/content.js';
import { meanwhile, posted } from './helpers/meanwhile.js';
import { useServer } from './helpers/server.js';

const HOUR = 3600000;
const DAY = 24 * HOUR;
const { people, ranks: standingRanks, leaderAway } = content.guilds;
const { errors, said } = people.ranks;
const VARS = { GUILD_BOARD: 'on', GUILD_FORUM: 'on', GUILD_PEOPLE: 'on', TUTORIAL_TESTS: '', TEST_CLOCK: 'on', ENGLISH: 'on' };
const RANKS = '/api/guild/ranks';
const RIGHTS = people.rights.filter(({ on }) => on !== 'keeper').map(({ id }) => id);
const needs = (right) => errors.right.replace('{right}', people.rights.find(({ id }) => id === right).name);

// A guild of four: Mirogniew leads it, Radomira is a deputy, Sulimir a member and Dobrawa a
// Nowicjusz; Obca, of nobody's, looks at it from outside.
function guildOfFour({ call, db, signUp }) {
  const g = { cookies: {}, ids: {}, guildId: null };
  g.run = async (sql, ...binds) => (await db()).prepare(sql).bind(...binds).run();
  g.all = async (sql, ...binds) => (await (await db()).prepare(sql).bind(...binds).all()).results;
  g.get = (who, path, options = {}) => call('GET', path, { cookie: g.cookies[who], ...options });
  g.post = (who, path, body = {}, options = {}) => call('POST', path, { cookie: g.cookies[who], body, ...options });
  // What a request came to: "ok", or the code of its refusal.
  g.code = async (who, path, body, options) => {
    const { status, data } = await g.post(who, path, body, options);
    return status < 300 ? 'ok' : data.error.code;
  };
  g.player = async (name) => {
    ({ cookie: g.cookies[name] } = await signUp(`konto-${name.toLowerCase().replace(/[^a-z]/g, '')}`));
    await g.post(name, '/api/character', { name, classId: 'mage', appearance: 'female' });
    await g.run('UPDATE characters SET level = 40, gold = 5000 WHERE name = ?', name);
    g.ids[name] = (await g.all('SELECT id FROM characters WHERE name = ?', name))[0].id;
  };
  g.found = async () => {
    for (const name of ['Mirogniew', 'Radomira', 'Sulimir', 'Dobrawa', 'Obca']) await g.player(name);
    await g.run('UPDATE users SET chat_rules_at = 1');
    await g.post('Mirogniew', '/api/guild/found', { name: 'Leśna Straż', tag: 'LS' });
    g.guildId = (await g.all('SELECT id FROM guilds'))[0].id;
    // Everybody has played lately, and Mirogniew is in the guild the longest.
    const joined = Date.now() - DAY;
    await g.run('UPDATE characters SET seen_at = ?', Date.now());
    await g.run('UPDATE guild_members SET joined_at = 1');
    for (const [name, role, until] of [['Radomira', 'deputy', null], ['Sulimir', 'member', null], ['Dobrawa', 'member', joined + 3 * DAY]]) {
      await g.run('INSERT INTO guild_members (character_id, guild_id, role, joined_at, probation_until) VALUES (?, ?, ?, ?, ?)', g.ids[name], g.guildId, role, joined + g.ids[name], until);
    }
  };
  // The chat's and the Forum's pause between one's messages, past.
  g.later = () => g.run('UPDATE chat_messages SET created_at = created_at - 60000');
  g.ranks = async (who = 'Mirogniew') => (await g.get(who, RANKS)).data;
  // A new rank of the guild's own; its id.
  g.make = async (name, seal, rights) => {
    const { status, data } = await g.post('Mirogniew', RANKS, { name, seal, rights });
    assert.equal(status, 200, JSON.stringify(data));
    return data.ranks.find((rank) => rank.name === name).id;
  };
  g.give = async (who, rank) => {
    const { status, data } = await g.post('Mirogniew', `${RANKS}/give`, { characterId: g.ids[who], rank });
    assert.equal(status, 200, JSON.stringify(data));
    return data;
  };
  g.member = async (who) => (await g.all('SELECT role, rank_id, probation_until FROM guild_members WHERE character_id = ?', g.ids[who]))[0] ?? null;
  g.log = async () => (await g.all('SELECT c.name AS who, l.name FROM guild_rank_log l JOIN characters c ON c.id = l.character_id ORDER BY l.id')).map(({ who, name }) => [who, name]);
  return g;
}

// Where ranks decide, no word of the game says that the leader and the deputies do it: not
// the guild's parts, the chat or the Opiekun, in either language and with either module.
// Left out: the refusals the place's own code is put in place of (rightRefused), and the
// words of a switch, over which the ranks' come.
test('the words of who does what are true with ranks, and as before without them', () => {
  const both = { pl: /lider\p{L}* (i|albo|lub) zastępc|zastępc\p{L}* (i|albo|lub) lider|prowadząc\p{L}* (tę )?gildi/iu, en: /leader (and|or) (the |a |its )?deput|deput\p{L}* (and|or) (the )?leader/iu };
  const texts = (value, path) => (typeof value === 'string' ? [[path, value]] : value && typeof value === 'object' ? Object.entries(value).flatMap(([key, one]) => (/^(\$comment|errors)$/.test(key) || /\.words$/.test(path) ? [] : texts(one, `${path}.${key}`))) : []);
  const told = (lang, vars) =>
    runInLanguage(lang, () => {
      readFeatures({ ...VARS, GUILD_GATE: 'on', GUILD_DEN: 'on', GUILD_MAP: 'on', GUILD_TEAMS: 'on', ...vars });
      const { guilds, chat, keeper } = gameContent();
      return Object.entries({ guilds, chat, keeper }).flatMap(([file, value]) => texts(value, file)).filter(([, text]) => both[lang].test(text)).map(([path]) => path);
    });
  for (const lang of ['pl', 'en']) for (const GUILD_KEEPER of ['', 'on']) assert.deepEqual(told(lang, { GUILD_KEEPER }), [], `${lang} ${GUILD_KEEPER}`);
  assert.ok(told('pl', { GUILD_PEOPLE: '' }).includes('guilds.rally.texts.lead'));
  assert.ok(told('en', { GUILD_PEOPLE: '' }).includes('guilds.rally.texts.lead'));
});

describe("a guild's ranks", () => {
  const { call, db, signUp } = useServer(VARS);
  const g = guildOfFour({ call, db, signUp });
  beforeEach(() => g.found());

  test('the leader alone makes, changes and takes away a rank; every member sees them all', async () => {
    const before = await g.ranks('Sulimir');
    assert.deepEqual([before.leads, before.ranks.map(({ id, people }) => [id, people.map(({ name }) => name)])], [
      false,
      [['leader', ['Mirogniew']], ['deputy', ['Radomira']], ['member', ['Sulimir']], ['novice', ['Dobrawa']]],
    ]);
    // Each with the face it wears, as on the board.
    assert.deepEqual(Object.keys(before.ranks[2].people[0]).sort(), ['appearance', 'classId', 'evolution', 'form', 'id', 'name', 'outfit', 'skin']);
    const body = { name: '  Rada   starszych ', seal: 'hunters', rights: ['council', 'forum', 'chest'] };
    for (const who of ['Radomira', 'Sulimir', 'Dobrawa']) assert.deepEqual((await g.post(who, RANKS, body)).data.error, { code: 'not_allowed', message: errors.leader }, who);
    assert.equal(await g.code('Obca', RANKS, body), 'no_guild');
    // Made: its rights in the order of the page, among the others under the deputies.
    const made = (await g.post('Mirogniew', RANKS, body)).data;
    assert.equal(made.text, said.made.replace('{name}', 'Rada starszych'));
    const { id, ...rank } = made.ranks[2];
    assert.deepEqual([made.leads, rank], [true, { name: 'Rada starszych', seal: 'hunters', may: ['chest', 'forum', 'council'], people: [] }]);
    // Changed, and with its own name and seal again.
    const changed = (await g.post('Mirogniew', `${RANKS}/change`, { rank: id, name: 'Rada Starszych', seal: 'hunters', rights: ['rally'] })).data;
    assert.deepEqual([changed.text, changed.ranks[2].name, changed.ranks[2].may], [said.changed, 'Rada Starszych', ['rally']]);
    for (const path of ['change', 'remove', 'give']) assert.equal(await g.code('Radomira', `${RANKS}/${path}`, { ...body, rank: id, characterId: g.ids.Sulimir }), 'not_allowed', path);
    // Taken away with nobody in it; a second tap finds none.
    const removed = (await g.post('Mirogniew', `${RANKS}/remove`, { rank: id })).data;
    assert.deepEqual([removed.text, removed.ranks.length], [said.removed.replace('{name}', 'Rada Starszych'), 4]);
    for (const [path, more] of [['remove', {}], ['change', body], ['give', { characterId: g.ids.Sulimir }]]) assert.deepEqual((await g.post('Mirogniew', `${RANKS}/${path}`, { rank: id, ...more })).data.error, { code: 'no_rank', message: errors.gone }, path);
    // None every guild has goes away, whatever is asked.
    for (const standing of ['leader', 'deputy', 'member', 'novice', null, undefined, '1', 0]) assert.equal(await g.code('Mirogniew', `${RANKS}/remove`, { rank: standing }), 'no_rank', String(standing));
    assert.deepEqual(await g.log(), []);
  });

  test("a name as a guild's and nobody's in the chat, each name and seal once in a guild, six at most", async () => {
    const refused = async (body, path = RANKS) => {
      const { status, data } = await g.post('Mirogniew', path, { name: 'Taktyk', seal: 'hunters', rights: [], ...body });
      return [status, data.error?.code, data.error?.message];
    };
    const length = errors.length.replace('{min}', '2').replace('{max}', '20');
    for (const name of ['A', 'x'.repeat(21), '   ', undefined, 7]) assert.deepEqual(await refused({ name }), [400, 'invalid_name', length], String(name));
    for (const name of ['Tak<b>tyk', '-Taktyk', 'Taktyk!', 'Тaktyk']) assert.deepEqual(await refused({ name }), [400, 'invalid_name', errors.signs], name);
    for (const name of ['Admin', 'moderator', 'System', 'wszyscy']) assert.deepEqual(await refused({ name }), [400, 'invalid_name', errors.reserved], name);
    // Those every guild has, in both languages and in any letters.
    for (const name of [...Object.values(standingRanks.names), 'zastępca', 'Leader', 'Deputy', 'novice']) assert.deepEqual(await refused({ name }), [400, 'invalid_name', errors.standing], name);
    // A rude one, as in a guild's name.
    assert.equal((await refused({ name: 'Kurwa mać' }))[1], (await g.post('Obca', '/api/guild/found', { name: 'Kurwa mać', tag: 'KM' })).data.error.code);
    for (const seal of ['oak', undefined, null]) assert.deepEqual(await refused({ seal }), [400, 'invalid_seal', errors.seal], String(seal));
    // The deputies' seal is taken in every guild.
    assert.deepEqual(await refused({ seal: people.seal }), [409, 'seal_taken', errors.sealTaken]);
    // Not a right, not a list, and one of a module that is off here.
    for (const rights of [['chest', 'gold'], 'chest', undefined, ['keeper']]) assert.deepEqual(await refused({ rights }), [400, 'invalid_rights', errors.rights], JSON.stringify(rights));
    assert.equal((await g.ranks()).ranks.length, 4);

    const id = await g.make('Taktyk', 'hunters', ['rally']);
    for (const name of ['Taktyk', 'taktyk', 'TAKTYK']) assert.deepEqual(await refused({ name, seal: 'weles' }), [409, 'name_taken', errors.nameTaken], name);
    assert.deepEqual(await refused({ name: 'Skarbnik' }), [409, 'seal_taken', errors.sealTaken]);
    const second = await g.make('Skarbnik', 'merchants', []);
    assert.deepEqual(await refused({ rank: second, seal: 'weles' }, `${RANKS}/change`), [409, 'name_taken', errors.nameTaken]);
    assert.deepEqual(await refused({ rank: second, name: 'Skarbnik' }, `${RANKS}/change`), [409, 'seal_taken', errors.sealTaken]);
    // Another guild has its own: the same name and seal there.
    await g.post('Obca', '/api/guild/found', { name: 'Sąsiedzi', tag: 'SĄ' });
    assert.equal(await g.code('Obca', RANKS, { name: 'Taktyk', seal: 'hunters', rights: [] }), 'ok');
    // Nor may it touch ours or give our people anything, and ours is no rank of theirs.
    for (const [path, body, code] of [['change', { name: 'Nasz', seal: 'weles', rights: [] }, 'no_rank'], ['remove', {}, 'no_rank'], ['give', { characterId: g.ids.Sulimir }, 'no_member'], ['give', { characterId: g.ids.Obca }, 'self']]) assert.equal(await g.code('Obca', `${RANKS}/${path}`, { rank: id, ...body }), code, path);

    for (const [index, seal] of ['weles', 'herbalists', 'perun', 'swarog'].entries()) await g.make(`Ranga ${index + 3}`, seal, []);
    assert.deepEqual(await refused({ name: 'Siódma', seal: 'mokosz' }), [409, 'ranks_full', errors.full.replace('{most}', '6')]);
    assert.equal((await g.ranks()).ranks.filter(({ standing }) => !standing).length, people.own.most);
  });

  test('what a deputy, a member and a Nowicjusz may do is the leader\'s to change; a right of a module that is off stays as it was', async () => {
    const change = async (rank, rights) => (await g.post('Mirogniew', `${RANKS}/change`, { rank, rights })).data;
    const may = async (who) => (await g.get(who, '/api/guild')).data.guild.may;
    assert.deepEqual([await may('Radomira'), await may('Sulimir'), await may('Dobrawa')], [RIGHTS, ['chest', 'forum'], ['forum']]);
    await change('deputy', ['remove', 'recruit']);
    await change('member', ['rally']);
    const last = await change('novice', []);
    assert.deepEqual(last.ranks.map(({ id, may }) => [id, may]), [['leader', RIGHTS], ['deputy', ['recruit', 'remove']], ['member', ['rally']], ['novice', []]]);
    assert.deepEqual([await may('Radomira'), await may('Sulimir'), await may('Dobrawa')], [['recruit', 'remove'], ['rally'], []]);
    // The Opiekun's, which nobody sees while the Oblężenia stand in his place.
    const kept = async () => Object.fromEntries((await g.all('SELECT COALESCE(standing, name) AS rank, rights FROM guild_ranks')).map(({ rank, rights }) => [rank, JSON.parse(rights)]));
    assert.deepEqual(await kept(), { deputy: ['recruit', 'remove', 'keeper'], member: ['rally'], novice: [] });
    await change('deputy', ['order']);
    assert.deepEqual((await kept()).deputy, ['order', 'keeper']);
    const id = await g.make('Taktyk', 'hunters', ['rally']);
    await g.run(`UPDATE guild_ranks SET rights = '["rally","keeper"]' WHERE id = ?`, id);
    await g.post('Mirogniew', `${RANKS}/change`, { rank: id, name: 'Taktyk', seal: 'hunters', rights: ['chest'] });
    assert.deepEqual((await kept()).Taktyk, ['chest', 'keeper']);
    // The FAQ says it too, with a question of the ranks' own.
    const faq = Object.fromEntries((await g.get('Dobrawa', '/api/faq')).data.entries.map(({ question, answer }) => [question, answer]));
    const starting = (id) => starters.entries.find((entry) => entry.id === id);
    assert.equal(faq[starting('guild-ranks').question], starting('guild-ranks').answer);
    // Up to the first number the game puts in.
    for (const id of ['guild', 'guild-crest', 'guild-forum']) assert.ok(faq[starting(id).question].startsWith(people.ranks.words.faq[`entries.${id}.answer`].split('{')[0]), id);
    // The leader may everything, always.
    assert.equal(await g.code('Mirogniew', `${RANKS}/change`, { rank: 'leader', name: 'Wódz', seal: 'weles', rights: [] }), 'no_rank');
    assert.deepEqual(await may('Mirogniew'), RIGHTS);
  });

  test('given: one of its own, a deputy\'s and a member\'s, from now on, the Nowicjusz\'s first days over, and each written down', async () => {
    const tactician = await g.make('Taktyk', 'hunters', ['rally', 'chest']);
    const text = (who, rank) => said.given.replace('{name}', who).replace('{rank}', rank);
    const given = await g.give('Sulimir', tactician);
    assert.equal(given.text, text('Sulimir', 'Taktyk'));
    assert.equal(given.guild.members.find(({ name }) => name === 'Sulimir').rankId, tactician);
    assert.deepEqual(await g.member('Sulimir'), { role: 'member', rank_id: tactician, probation_until: null });
    // A Nowicjusz: its days are over, also with the same rank as before.
    await g.give('Dobrawa', tactician);
    assert.deepEqual(await g.member('Dobrawa'), { role: 'member', rank_id: tactician, probation_until: null });
    assert.deepEqual((await g.ranks()).ranks.map(({ people }) => people.length), [1, 1, 2, 0, 0]);
    // A deputy out of it, and a member again; the same once more changes nothing.
    assert.equal((await g.give('Sulimir', 'deputy')).text, text('Sulimir', 'Zastępca'));
    assert.deepEqual(await g.member('Sulimir'), { role: 'deputy', rank_id: null, probation_until: null });
    await g.give('Radomira', 'member');
    await g.give('Radomira', 'member');
    assert.deepEqual(await g.member('Radomira'), { role: 'member', rank_id: null, probation_until: null });
    assert.deepEqual(await g.log(), [['Sulimir', 'Taktyk'], ['Dobrawa', 'Taktyk'], ['Sulimir', 'Zastępca'], ['Radomira', 'Członek']]);
    // The leader's only by handing the guild over, a Nowicjusz's never, and one's own not at all.
    for (const rank of ['leader', 'novice', null, 99999]) assert.equal(await g.code('Mirogniew', `${RANKS}/give`, { characterId: g.ids.Sulimir, rank }), 'no_rank', String(rank));
    assert.deepEqual((await g.post('Mirogniew', `${RANKS}/give`, { characterId: g.ids.Mirogniew, rank: 'member' })).data.error, { code: 'self', message: errors.own });
    assert.equal(await g.code('Mirogniew', `${RANKS}/give`, { characterId: g.ids.Obca, rank: 'member' }), 'no_member');
    assert.equal(await g.code('Mirogniew', `${RANKS}/give`, { characterId: 'x', rank: 'member' }), 'invalid_character');
    // In English the standing ranks have their English names, also in what was written down.
    const english = { headers: { 'Accept-Language': 'en' } };
    const inEnglish = await g.post('Mirogniew', `${RANKS}/give`, { characterId: g.ids.Radomira, rank: 'deputy' }, english);
    assert.equal(inEnglish.data.text, enGuilds.people.ranks.said.given.replace('{name}', 'Radomira').replace('{rank}', 'Deputy'));
    assert.deepEqual((await g.log()).at(-1), ['Radomira', 'Zastępca']);
    assert.deepEqual((await g.get('Mirogniew', RANKS, english)).data.ranks.map(({ name }) => name), ['Leader', 'Deputy', 'Taktyk', 'Member', 'Novice']);
  });

  test('a rank taken away while people have it: they are members again; one who leaves takes its past along', async () => {
    const tactician = await g.make('Taktyk', 'hunters', ['rally']);
    await g.give('Sulimir', tactician);
    await g.give('Dobrawa', tactician);
    assert.deepEqual((await g.get('Dobrawa', '/api/guild')).data.guild.may, ['rally']);
    const { ranks } = (await g.post('Mirogniew', `${RANKS}/remove`, { rank: tactician })).data;
    assert.deepEqual(ranks.find(({ id }) => id === 'member').people.map(({ name }) => name), ['Sulimir', 'Dobrawa']);
    for (const who of ['Sulimir', 'Dobrawa']) {
      assert.deepEqual(await g.member(who), { role: 'member', rank_id: null, probation_until: null }, who);
      assert.deepEqual((await g.get(who, '/api/guild')).data.guild.may, ['chest', 'forum'], who);
    }
    assert.deepEqual((await g.log()).slice(2), [['Sulimir', 'Członek'], ['Dobrawa', 'Członek']]);
    // A name and a seal are free again.
    const again = await g.make('Taktyk', 'hunters', []);
    await g.give('Sulimir', again);
    await g.post('Sulimir', '/api/guild/leave');
    assert.deepEqual(await g.log(), [['Dobrawa', 'Taktyk'], ['Dobrawa', 'Członek']]);
    // The guild gone, so are its ranks.
    for (const who of ['Dobrawa', 'Radomira', 'Mirogniew']) await g.post(who, '/api/guild/leave');
    assert.deepEqual([await g.all('SELECT id FROM guild_ranks'), await g.log()], [[], []]);
  });

  test('the lead handed over, left behind and taken over after four days away: the new leader has no other rank and gives them alone', async () => {
    const tactician = await g.make('Taktyk', 'hunters', ['rally']);
    await g.give('Sulimir', tactician);
    // Handed to one with a rank of the guild's own.
    assert.equal(await g.code('Mirogniew', '/api/guild/lead', { characterId: g.ids.Sulimir }), 'ok');
    assert.deepEqual([await g.member('Sulimir'), await g.member('Mirogniew')], [{ role: 'leader', rank_id: null, probation_until: null }, { role: 'deputy', rank_id: null, probation_until: null }]);
    assert.equal(await g.code('Mirogniew', RANKS, { name: 'Weteran', seal: 'weles', rights: [] }), 'not_allowed');
    assert.equal(await g.code('Sulimir', RANKS, { name: 'Weteran', seal: 'weles', rights: [] }), 'ok');
    assert.deepEqual((await g.log()).slice(1), [['Sulimir', 'Lider'], ['Mirogniew', 'Zastępca']]);
    // The leader leaves: the deputy there longest leads, and without deputies the member
    // there longest, whatever rank it has.
    assert.equal(await g.code('Sulimir', '/api/guild/leave', {}), 'ok');
    assert.equal((await g.member('Mirogniew')).role, 'leader');
    assert.equal(await g.code('Mirogniew', `${RANKS}/give`, { characterId: g.ids.Radomira, rank: tactician }), 'ok');
    await g.post('Mirogniew', '/api/guild/leave');
    assert.deepEqual(await g.member('Radomira'), { role: 'leader', rank_id: null, probation_until: null });
    assert.deepEqual((await g.log()).at(-1), ['Radomira', 'Lider']);
    assert.deepEqual((await g.get('Radomira', '/api/guild')).data.guild.may, RIGHTS);
    // Four days away: the deputy who played leads, and the ranks stay as they are.
    await g.post('Radomira', `${RANKS}/give`, { characterId: g.ids.Dobrawa, rank: 'deputy' });
    const now = Date.now();
    await g.run('UPDATE characters SET seen_at = ? WHERE name = ?', now - leaderAway.days * DAY - HOUR, 'Radomira');
    await g.run('UPDATE characters SET seen_at = ? WHERE name = ?', now, 'Dobrawa');
    assert.equal((await g.get('Dobrawa', '/api/guild')).data.guild.rankId, 'leader');
    assert.deepEqual([(await g.member('Dobrawa')).role, (await g.member('Radomira')).role], ['leader', 'deputy']);
    assert.deepEqual((await g.log()).slice(-2).sort(), [['Dobrawa', 'Lider'], ['Radomira', 'Zastępca']].sort());
    assert.deepEqual((await g.ranks('Dobrawa')).ranks.map(({ name }) => name), ['Lider', 'Zastępca', 'Taktyk', 'Weteran', 'Członek', 'Nowicjusz']);
    assert.equal(await g.code('Radomira', RANKS, { name: 'Zwiadowca', seal: 'perun', rights: [] }), 'not_allowed');
  });
});

describe('the rights at work', () => {
  const { call, db, signUp } = useServer({ ...VARS, GUILD_GATE: 'on', GUILD_DEN: 'on', GUILD_MAP: 'on', GUILD_TEAMS: 'on' });
  const g = guildOfFour({ call, db, signUp });
  let rank;
  beforeEach(async () => {
    await g.found();
    rank = await g.make('Próba', 'hunters', []);
    await g.give('Sulimir', rank);
  });
  // Sulimir with the one right, or with every other one.
  const set = async (rights) => assert.equal((await g.post('Mirogniew', `${RANKS}/change`, { rank, name: 'Próba', seal: 'hunters', rights })).status, 200);
  const only = (right) => set([right]);
  const allBut = (right) => set(RIGHTS.filter((id) => id !== right));
  // What Sulimir hears without the right: the place's own code, and which right it takes.
  const refusedFor = async (right, path, body, code = 'not_allowed') => {
    const { status, data } = await g.post('Sulimir', path, body);
    assert.deepEqual([status, data.error?.code, data.error?.message], [403, code, needs(right)], `${path} ${JSON.stringify(body)}`);
  };
  const allowed = async (path, body) => {
    const { status, data } = await g.post('Sulimir', path, body);
    assert.ok(status < 300, `${path} ${JSON.stringify(body)}: ${JSON.stringify(data)}`);
    return data;
  };
  const todo = async () => (await g.get('Sulimir', '/api/guild/todo')).data.todo;

  test('recruit: invitations, applications, their settings, the first days ended sooner, and the way on a card', async () => {
    const card = async () => (await g.get('Sulimir', '/api/profile/Obca')).data.profile.guildInvite;
    const settings = { open: true, from: 5 };
    assert.equal(await g.code('Obca', '/api/guild/apply', { guildId: g.guildId, word: 'Chętnie dołączę.' }), 'ok');
    // Whose phones hear of it.
    for (const name of ['Mirogniew', 'Radomira', 'Sulimir', 'Dobrawa']) await g.run('INSERT INTO push_subscriptions (endpoint, user_id, p256dh, auth, created_at) SELECT ?, user_id, ?, ?, 0 FROM characters WHERE name = ?', `https://x/${name}`, 'p', 'a', name);
    const heard = async () => {
      readFeatures(VARS);
      await g.run('UPDATE guilds SET applications_told_at = NULL');
      const users = [...(await applicationNotices(await db(), Date.now() - 60000, Date.now() + 1000)).keys()];
      return (await g.all('SELECT name FROM characters WHERE user_id IN (SELECT value FROM json_each(?)) ORDER BY id', JSON.stringify(users))).map(({ name }) => name);
    };
    // And who is told to invite somebody where no two are near enough in level for a team of
    // the Brama.
    await g.run('UPDATE characters SET class_level = 1 + 80 * (id % 4)');
    const inviting = async () => (await g.get('Sulimir', '/api/guild/map')).data.week.small?.invite;
    await allBut('recruit');
    assert.equal(await inviting(), false);
    assert.deepEqual(await heard(), ['Mirogniew', 'Radomira']);
    for (const [path, body] of [['invite', { name: 'Obca' }], ['cancel', { characterId: g.ids.Obca }], ['applications/accept', { characterId: g.ids.Obca }], ['applications/refuse', { characterId: g.ids.Obca }], ['applications/settings', settings], ['promote', { characterId: g.ids.Dobrawa }]]) await refusedFor('recruit', `/api/guild/${path}`, body);
    assert.deepEqual([await card(), (await todo()).members, (await g.get('Sulimir', '/api/guild/hall')).data.members.waiting, (await g.get('Sulimir', '/api/guild')).data.guild.applications], [null, false, 0, undefined]);
    await only('recruit');
    assert.equal(await inviting(), true);
    assert.deepEqual(await heard(), ['Mirogniew', 'Radomira', 'Sulimir']);
    assert.deepEqual([(await todo()).members, (await g.get('Sulimir', '/api/guild/hall')).data.members.waiting], [true, 1]);
    assert.equal((await g.get('Sulimir', '/api/guild')).data.guild.applications.waiting.length, 1);
    await allowed('/api/guild/applications/settings', settings);
    await allowed('/api/guild/promote', { characterId: g.ids.Dobrawa });
    assert.deepEqual([(await g.member('Dobrawa')).probation_until, (await g.log()).at(-1)], [null, ['Dobrawa', 'Członek']]);
    await allowed('/api/guild/applications/refuse', { characterId: g.ids.Obca });
    assert.equal(await card(), 'can');
    await allowed('/api/guild/invite', { name: 'Obca' });
    assert.equal(await card(), 'sent');
    await allowed('/api/guild/cancel', { characterId: g.ids.Obca });
    // A deputy without the right: a guild whose leader and Sulimir are away has nobody to
    // answer, though the deputy plays.
    await g.post('Mirogniew', `${RANKS}/change`, { rank: 'deputy', rights: [] });
    assert.equal(await g.code('Radomira', '/api/guild/invite', { name: 'Obca' }), 'not_allowed');
    await g.run('UPDATE characters SET seen_at = 1');
    await g.run("UPDATE characters SET seen_at = ? WHERE name IN ('Radomira', 'Obca')", Date.now());
    await g.run('DELETE FROM guild_applications');
    const said = (await g.post('Obca', '/api/guild/apply', { guildId: g.guildId })).data.error;
    assert.deepEqual([said.code, said.message], ['asleep', people.ranks.elsewhere.applyAsleep.replace('{days}', String(content.guilds.applications.quietDays))]);
    // With Sulimir back it goes, and he takes it in: a Nowicjusz, as anybody new.
    await g.run("UPDATE characters SET seen_at = ? WHERE name = 'Sulimir'", Date.now());
    assert.equal(await g.code('Obca', '/api/guild/apply', { guildId: g.guildId }), 'ok');
    await allowed('/api/guild/applications/accept', { characterId: g.ids.Obca });
    assert.equal((await g.get('Obca', '/api/guild')).data.guild.rankId, 'novice');
  });

  test('remove: members and Nowicjusze only; whom the leader gave a rank, the leader removes', async () => {
    await allBut('remove');
    await refusedFor('remove', '/api/guild/kick', { characterId: g.ids.Dobrawa });
    await only('remove');
    const other = await g.make('Weteran', 'weles', []);
    await g.give('Dobrawa', other);
    for (const who of ['Dobrawa', 'Radomira', 'Mirogniew']) assert.deepEqual((await g.post('Sulimir', '/api/guild/kick', { characterId: g.ids[who] })).data.error, { code: 'not_allowed', message: errors.ranked }, who);
    // A deputy neither, and the leader both.
    assert.equal(await g.code('Radomira', '/api/guild/kick', { characterId: g.ids.Dobrawa }), 'not_allowed');
    await g.give('Dobrawa', 'member');
    await allowed('/api/guild/kick', { characterId: g.ids.Dobrawa });
    assert.equal(await g.member('Dobrawa'), null);
    for (const who of ['Sulimir', 'Radomira']) assert.equal(await g.code('Mirogniew', '/api/guild/kick', { characterId: g.ids[who] }), 'ok', who);
  });

  test('notices, order and forum: the announcements with their links, the pins and the topics, and the Forum read by all', async () => {
    const topic = async (who, kind = 'talk') => (await g.post(who, '/api/guild/forum/topics', { kind, title: 'Kto idzie?', text: 'Kto idzie na Bestię?' })).data.id;
    const theirs = await topic('Radomira');
    const lead = (await g.post('Mirogniew', '/api/chat', { channel: 'guild', text: 'Dziś wieczorem oblężenie.' })).data.message.id;
    await g.later();
    const me = async () => (await g.get('Sulimir', '/api/guild/forum')).data.me;

    await allBut('notices');
    await refusedFor('notices', '/api/chat', { channel: 'notice', text: 'Ogłaszam zbiórkę.' }, 'no_lead');
    await refusedFor('notices', '/api/guild/forum/topics', { kind: 'notice', title: 'Zbiórka', text: 'O ósmej.' }, 'no_lead');
    const link = await g.post('Sulimir', '/api/chat', { channel: 'guild', text: 'Zajrzyjcie: https://example.com/plan' });
    assert.equal(link.data.error?.message, errors.links.replace('{right}', 'Ogłoszenia'));
    assert.deepEqual([(await me()).notices, (await me()).writes, (await me()).leads], [false, true, true]);
    await only('notices');
    assert.deepEqual([(await me()).notices, (await me()).writes, (await me()).leads], [true, false, false]);
    await allowed('/api/chat', { channel: 'notice', text: 'Ogłaszam zbiórkę o ósmej.' });
    await g.later();
    await allowed('/api/guild/forum/topics', { kind: 'notice', title: 'Zbiórka', text: 'O ósmej, plan: https://example.com/plan' });
    await g.later();
    await allowed('/api/chat', { channel: 'guild', text: 'Zajrzyjcie: https://example.com/plan' });
    await g.later();

    // Without "forum" a member reads and takes down its own, and writes nothing.
    await refusedFor('forum', '/api/guild/forum/topics', { kind: 'talk', title: 'Pytanie', text: 'Kto gra wieczorem?' });
    await refusedFor('forum', '/api/guild/forum/posts', { topic: theirs, text: 'Ja.' });
    assert.equal((await g.get('Sulimir', `/api/guild/forum/topic?id=${theirs}`)).status, 200);
    await only('forum');
    const answered = (await allowed('/api/guild/forum/posts', { topic: theirs, text: 'Ja idę.' })).posts.at(-1).id;
    await g.later();
    await allowed('/api/guild/forum/posts/edit', { post: answered, text: 'Ja idę, od ósmej.' });
    const mine = await topic('Sulimir');
    await g.later();
    await only('chest');
    await refusedFor('forum', '/api/guild/forum/posts/edit', { post: answered, text: 'Jednak nie.' });
    await allowed('/api/guild/forum/posts/delete', { post: answered });

    // Order in the chat and on the Forum, over what others wrote.
    await allBut('order');
    await refusedFor('order', '/api/chat/pin', { messageId: lead }, 'no_lead');
    await refusedFor('order', '/api/chat/unpin', { channel: 'guild' }, 'no_lead');
    for (const path of ['pin', 'close', 'delete']) await refusedFor('order', `/api/guild/forum/topics/${path}`, { topic: theirs }, 'no_lead');
    const post = (await g.get('Sulimir', `/api/guild/forum/topic?id=${theirs}`)).data.first.id;
    assert.equal(await g.code('Sulimir', '/api/guild/forum/posts/delete', { post }), 'not_own');
    assert.equal((await g.get('Sulimir', '/api/chat?channel=guild')).data.canPin, false);
    await only('order');
    assert.equal((await g.get('Sulimir', '/api/chat?channel=guild')).data.canPin, true);
    await allowed('/api/chat/pin', { messageId: lead });
    await allowed('/api/chat/unpin', { channel: 'guild' });
    await allowed('/api/guild/forum/topics/pin', { topic: theirs });
    await allowed('/api/guild/forum/topics/close', { topic: theirs });
    assert.equal((await allowed('/api/guild/forum/posts/delete', { post })).topicGone, true);
    await allowed('/api/guild/forum/topics/delete', { topic: mine });
  });

  test('council, crest, rally, laboratory, siege and chest', async () => {
    const at = Date.now();
    // Dowództwo: read, written and lit only for those with the right.
    await g.post('Mirogniew', '/api/chat', { channel: 'lead', text: 'Kogo wystawiamy?' });
    await allBut('council');
    assert.equal((await g.get('Sulimir', '/api/chat?channel=lead')).status, 403);
    await refusedFor('council', '/api/chat', { channel: 'lead', text: 'Mnie.' }, (await g.get('Sulimir', '/api/chat?channel=lead')).data.error.code);
    assert.ok(!JSON.stringify((await g.get('Sulimir', '/api/chat/latest')).data).includes('Kogo wystawiamy'));
    await only('council');
    assert.equal((await g.get('Sulimir', '/api/chat?channel=lead')).data.messages.at(-1).text, 'Kogo wystawiamy?');
    await allowed('/api/chat', { channel: 'lead', text: 'Mnie: https://example.com/moj-plan' });
    await g.later();

    const crest = { sign: content.guilds.crest.signs[0].id, colour: content.guilds.crest.colours[0].id };
    await allBut('crest');
    await refusedFor('crest', '/api/guild/crest', crest);
    await refusedFor('crest', '/api/guild/description', { text: 'Gramy wieczorami.' });
    await only('crest');
    await allowed('/api/guild/crest', crest);
    await allowed('/api/guild/description', { text: 'Gramy wieczorami.' });
    assert.equal((await g.all('SELECT crest FROM guilds WHERE id = ?', g.guildId))[0].crest, `${crest.sign}-${crest.colour}`);

    await allBut('rally');
    await refusedFor('rally', '/api/guild/rally', { at: 'now' });
    await refusedFor('rally', '/api/guild/rally/cancel', { id: 1 });
    await only('rally');
    await allowed('/api/guild/rally', { at: Math.ceil(at / HOUR + 1) * HOUR });
    await allowed('/api/guild/rally/cancel', { id: (await g.all('SELECT id FROM guild_rallies'))[0].id });

    const [building, technology] = [content.guilds.seat.buildings[0].id, content.guilds.laboratory.technologies[0].id];
    await allBut('laboratory');
    await refusedFor('laboratory', '/api/guild/seat/prefer', { buildingId: building, preferred: true });
    await refusedFor('laboratory', '/api/guild/laboratory/prefer', { buildingId: technology, preferred: true });
    assert.equal((await g.get('Sulimir', '/api/guild/laboratory')).data.canMark, false);
    await only('laboratory');
    assert.equal((await g.get('Sulimir', '/api/guild/laboratory')).data.canMark, true);
    await allowed('/api/guild/laboratory/prefer', { buildingId: technology, preferred: true });
    await allowed('/api/guild/seat/prefer', { buildingId: building, preferred: true });

    // The champions, of a siege that is not there yet: with the right the place says so.
    await allBut('siege');
    await refusedFor('siege', '/api/guild/siege/champions', { side: 'attack', champions: [] }, 'not_leader');
    await only('siege');
    assert.notEqual(await g.code('Sulimir', '/api/guild/siege/champions', { side: 'attack', champions: [] }), 'not_leader');

    // The chest: what lies there for all is for those with the right, what waits for one, for that one.
    const good = { kind: 'material', key: 'material:rare' };
    await g.run(`UPDATE characters SET materials = '{"material:rare":9}' WHERE name = 'Mirogniew'`);
    for (const forId of [null, g.ids.Sulimir]) assert.equal(await g.code('Mirogniew', '/api/guild/chest/put-goods', { ...good, count: 3, forId }), 'ok');
    const chest = async (who) => (await g.get(who, '/api/guild/chest')).data;
    await allBut('chest');
    await refusedFor('chest', '/api/guild/chest/take-goods', { ...good, count: 1 }, 'novice');
    assert.deepEqual((await chest('Sulimir')).novice, { note: people.ranks.elsewhere.chestNote, take: people.ranks.elsewhere.chestTake });
    await allowed('/api/guild/chest/take-goods', { ...good, count: 3, forId: g.ids.Sulimir });
    await refusedFor('chest', '/api/guild/chest/take-many', { goods: [good] }, 'novice');
    await only('chest');
    assert.equal((await chest('Sulimir')).novice, null);
    await allowed('/api/guild/chest/take-goods', { ...good, count: 2 });
    // A Nowicjusz hears until when it waits, and that the leader has let every one take.
    assert.equal(await g.code('Dobrawa', '/api/guild/chest/take-goods', { ...good, count: 1 }), 'novice');
    assert.match((await chest('Dobrawa')).novice.note, /^Jako Nowicjusz/);
    await g.post('Mirogniew', `${RANKS}/change`, { rank: 'novice', rights: ['chest'] });
    assert.equal(await g.code('Dobrawa', '/api/guild/chest/take-goods', { ...good, count: 1 }), 'ok');
    // Many at once, as marked: all that is left there for all.
    await g.run(`UPDATE characters SET materials = '{"material:rare":4}' WHERE name = 'Mirogniew'`);
    await g.post('Mirogniew', '/api/guild/chest/put-goods', { ...good, count: 4 });
    await allowed('/api/guild/chest/take-many', { goods: [good] });
    assert.deepEqual((await chest('Mirogniew')).goods, []);
  });

  test('the same in SQL as in the program, for every rank, right and change of the leader\'s', async () => {
    readFeatures(VARS);
    const now = Date.now();
    await set(['chest', 'rally', 'council']);
    const members = async () =>
      (await g.all('SELECT * FROM guild_members WHERE guild_id = ? ORDER BY character_id', g.guildId)).map((row) => ({ id: row.character_id, role: row.role, rankId: row.rank_id, probationUntil: row.probation_until }));
    const agrees = async (what) => {
      const rows = await g.all('SELECT id, standing, rights FROM guild_ranks WHERE guild_id = ?', g.guildId);
      const rights = Object.fromEntries(rows.map((row) => [row.standing ?? row.id, JSON.parse(row.rights)]));
      for (const right of RIGHTS) {
        const { sql, binds } = maySql(right, now);
        const may = (await g.all(`SELECT m.character_id, ${sql} AS may FROM guild_members m WHERE m.guild_id = ? ORDER BY m.character_id`, ...binds, g.guildId)).map((row) => row.may === 1);
        assert.deepEqual(may, (await members()).map((one) => mayIn({ ...one, rights }, right, now)), `${what}: ${right}`);
      }
    };
    await agrees('as usual');
    // A Nowicjusz with a rank, a deputy with one left behind, and a rank that is no more.
    await g.run('UPDATE guild_members SET rank_id = ? WHERE character_id IN (?, ?)', rank, g.ids.Dobrawa, g.ids.Radomira);
    await agrees('ranks on others');
    await g.run('UPDATE guild_members SET rank_id = 987 WHERE character_id IN (?, ?)', g.ids.Dobrawa, g.ids.Sulimir);
    await agrees('no such rank');
    assert.equal(rankIdOf({ role: 'member', rankId: 987, probationUntil: now + DAY, rights: {} }, now), 'novice');
    await g.post('Mirogniew', `${RANKS}/change`, { rank: 'deputy', rights: ['recruit'] });
    await g.post('Mirogniew', `${RANKS}/change`, { rank: 'member', rights: [] });
    await g.post('Mirogniew', `${RANKS}/change`, { rank: 'novice', rights: ['chest', 'order'] });
    await agrees('all changed');
  });

  test('the rank beside the name of who writes to the guild, and nowhere a stranger looks', async () => {
    await set(['forum', 'council', 'notices']);
    const say = async (who, channel) => (await g.post(who, '/api/chat', { channel, text: `Tu ${who}.` })).data.message;
    // In the answer of the one who writes and in everybody's channel.
    assert.deepEqual([(await say('Sulimir', 'guild')).rank, (await say('Radomira', 'guild')).rank, (await say('Mirogniew', 'guild')).rank, (await say('Dobrawa', 'guild')).rank], ['Próba', 'Zastępca', 'Lider', undefined]);
    const ranksIn = async (channel) => (await g.get('Dobrawa', `/api/chat?channel=${channel}`)).data.messages.map(({ name, rank }) => [name, rank]);
    assert.deepEqual(await ranksIn('guild'), [['Sulimir', 'Próba'], ['Radomira', 'Zastępca'], ['Mirogniew', 'Lider'], ['Dobrawa', undefined]]);
    await g.later();
    assert.equal((await say('Sulimir', 'lead')).rank, 'Próba');
    await g.later();
    await say('Sulimir', 'notice');
    assert.deepEqual(await ranksIn('notice'), [['Sulimir', 'Próba']]);
    await g.later();
    const topic = (await g.post('Sulimir', '/api/guild/forum/topics', { kind: 'talk', title: 'Kto idzie?', text: 'Kto?' })).data.id;
    await g.later();
    await g.post('Radomira', '/api/guild/forum/posts', { topic, text: 'Ja.' });
    await g.post('Dobrawa', '/api/guild/forum/posts', { topic, text: 'I ja.' });
    const { first, posts } = (await g.get('Dobrawa', `/api/guild/forum/topic?id=${topic}`)).data;
    assert.deepEqual([first, ...posts].map(({ rank, role }) => [rank, role]), [['Próba', undefined], ['Zastępca', 'deputy'], [undefined, undefined]]);
    // Not in the chat of all, nor on a card.
    await g.later();
    assert.equal((await say('Sulimir', 'global')).rank, undefined);
    assert.equal((await g.get('Obca', '/api/chat?channel=global')).data.messages[0].rank, undefined);
    assert.ok(!JSON.stringify((await g.get('Obca', '/api/profile/Sulimir')).data).includes('Próba'));
  });

  test('two hands at once: a change holds only while everything is as it was read', async () => {
    readFeatures(VARS);
    const d = await db();
    // The handler asked straight, with another request's write let in before its first write.
    const acting = (handler, who, body, between, pattern = /INSERT INTO|UPDATE|DELETE FROM/) =>
      handler({ env: { ...VARS, DB: meanwhile(d, pattern, between) }, request: posted(RANKS, g.cookies[who], body), now: Date.now() }).then(
        () => 'done',
        (error) => error.code,
      );
    const fresh = { name: 'Weteran', seal: 'weles', rights: ['chest'] };
    const [sulimir, dobrawa] = [g.ids.Sulimir, g.ids.Dobrawa];
    const handOver = () => g.run("UPDATE guild_members SET role = CASE character_id WHEN ? THEN 'deputy' ELSE 'leader' END WHERE character_id IN (?, ?)", g.ids.Mirogniew, g.ids.Mirogniew, g.ids.Radomira);
    const handBack = () => g.run("UPDATE guild_members SET role = CASE character_id WHEN ? THEN 'leader' ELSE 'deputy' END WHERE character_id IN (?, ?)", g.ids.Mirogniew, g.ids.Mirogniew, g.ids.Radomira);
    const state = async () => JSON.stringify([await g.all('SELECT name, seal, rights, standing FROM guild_ranks ORDER BY id'), await g.member('Sulimir'), await g.member('Dobrawa'), await g.log()]);
    const before = await state();
    // The leader has handed the guild over: none of the four does anything any more.
    for (const [handler, body] of [
      [makeGuildRank, fresh],
      [changeGuildRank, { rank, ...fresh }],
      [changeGuildRank, { rank: 'member', rights: [] }],
      [removeGuildRank, { rank }],
      [giveGuildRank, { characterId: dobrawa, rank }],
      [giveGuildRank, { characterId: sulimir, rank: 'deputy' }],
    ]) {
      assert.equal(await acting(handler, 'Mirogniew', body, handOver), 'guild_changed', `${handler.name} ${JSON.stringify(body)}`);
      await handBack();
      assert.equal(await state(), before, handler.name);
    }
    // The rank gone or changed, the member gone or with another one meanwhile.
    const [kept] = await g.all('SELECT id, guild_id, name, name_key, seal, rights, created_at FROM guild_ranks WHERE id = ?', rank);
    const away = () => g.run('DELETE FROM guild_ranks WHERE id = ?', rank);
    const other = () => g.run("UPDATE guild_ranks SET rights = '[]', name = 'Inna' WHERE id = ?", rank);
    for (const between of [away, other]) {
      for (const [handler, body] of [[changeGuildRank, { rank, ...fresh }], [giveGuildRank, { characterId: dobrawa, rank }], [removeGuildRank, { rank }]]) {
        assert.equal(await acting(handler, 'Mirogniew', body, between), 'guild_changed', `${handler.name} ${between}`);
        await away();
        await g.run(`INSERT INTO guild_ranks (${Object.keys(kept)}) VALUES (?, ?, ?, ?, ?, ?, ?)`, ...Object.values(kept));
      }
    }
    assert.equal(await acting(giveGuildRank, 'Mirogniew', { characterId: sulimir, rank: 'deputy' }, () => g.run('UPDATE guild_members SET rank_id = NULL WHERE character_id = ?', sulimir)), 'guild_changed');
    await g.run('UPDATE guild_members SET rank_id = ? WHERE character_id = ?', rank, sulimir);
    assert.equal(await state(), before);
    // The right taken, and the rank given to the one removed, between the look and the write.
    await set(['remove', 'forum']);
    const taken = () => g.run("UPDATE guild_ranks SET rights = '[]' WHERE id = ?", rank);
    assert.equal(await acting(kickFromGuild, 'Sulimir', { characterId: dobrawa }, taken), 'guild_changed');
    await set(['remove', 'forum']);
    assert.equal(await acting(kickFromGuild, 'Sulimir', { characterId: dobrawa }, () => g.run('UPDATE guild_members SET rank_id = ? WHERE character_id = ?', rank, dobrawa)), 'guild_changed');
    assert.notEqual(await g.member('Dobrawa'), null);
    await g.run('UPDATE guild_members SET rank_id = NULL WHERE character_id = ?', dobrawa);
    assert.equal(await acting(openForumTopic, 'Sulimir', { kind: 'talk', title: 'Spóźniony', text: 'Coś.' }, taken), 'guild_changed');
    assert.deepEqual(await g.all('SELECT id FROM guild_topics'), []);

    // Many taps at once, through the server: one rank of a name and of a seal, never more
    // than there may be, a member with one rank, each change of it written down once, and a
    // rank gone once.
    await g.run('DELETE FROM guild_rank_log');
    const done = async (bodies, path = RANKS) => (await Promise.all(bodies.map((body) => g.code('Mirogniew', path, body)))).filter((code) => code === 'ok').length;
    assert.equal(await done(Array(5).fill(fresh)), 1);
    assert.equal(await done(['a', 'b', 'c'].map((letter) => ({ name: `Ranga ${letter}`, seal: 'perun', rights: [] }))), 1);
    assert.equal(await done(['merchants', 'herbalists', 'swarog', 'mokosz'].map((seal, index) => ({ name: `Straż ${index}`, seal, rights: [] }))), 3);
    const own = (await g.ranks()).ranks.filter(({ standing }) => !standing);
    assert.equal(own.length, people.own.most);
    const given = await done([own[1].id, own[2].id, 'deputy', own[3].id].map((to) => ({ characterId: sulimir, rank: to })), `${RANKS}/give`);
    const [log, member] = [await g.log(), await g.member('Sulimir')];
    assert.ok(given > 0);
    assert.equal(log.length, given);
    assert.equal(log.at(-1)[1], member.role === 'deputy' ? 'Zastępca' : own.find(({ id }) => id === member.rank_id).name);
    assert.ok((member.role === 'deputy') === (member.rank_id === null), JSON.stringify(member));
    assert.equal(await done(Array(3).fill({ rank: own[0].id }), `${RANKS}/remove`), 1);
  });
});

describe('the Opiekun Grodu in place of the Oblężenia', () => {
  const { call, db, signUp } = useServer({ ...VARS, GUILD_KEEPER: 'on' });
  const g = guildOfFour({ call, db, signUp });

  test('who names it and lets it go, and nobody else', async () => {
    await g.found();
    const rank = await g.make('Opiekunka', 'hunters', RIGHTS.filter((id) => id !== 'siege'));
    await g.give('Sulimir', rank);
    const keeper = () => g.get('Sulimir', '/api/guild/keeper');
    assert.equal((await keeper()).status, 200);
    const refused = async (path, body) => (await g.post('Sulimir', path, body)).data.error;
    for (const [path, body] of [['name', { name: 'Burek' }], ['next', {}]]) assert.deepEqual(await refused(`/api/guild/keeper/${path}`, body), { code: 'not_leader', message: needs('keeper') }, path);
    // No right to put up champions here, where there are no sieges.
    assert.equal(await g.code('Mirogniew', `${RANKS}/change`, { rank, name: 'Opiekunka', seal: 'hunters', rights: ['siege'] }), 'invalid_rights');
    assert.equal(await g.code('Mirogniew', `${RANKS}/change`, { rank, name: 'Opiekunka', seal: 'hunters', rights: ['keeper'] }), 'ok');
    // An egg has no name yet, and only the last form may go: the place's own words now.
    for (const [path, body] of [['name', { name: 'Burek' }], ['next', {}]]) assert.notEqual((await refused(`/api/guild/keeper/${path}`, body)).code, 'not_leader', path);
    // The ancient one: whoever has the right names it and may let it go.
    const [{ state }] = await g.all('SELECT state FROM guild_keepers');
    const now = Date.now();
    const needsOf = Object.fromEntries(keeperNeeds('elder', content).map(({ id }) => [id, 100]));
    await g.run('UPDATE guild_keepers SET state = ?, due_at = NULL, event_done = NULL', JSON.stringify({ ...JSON.parse(state), stage: 'elder', at: now, stageAt: now, needs: needsOf, growth: 0, hungryAt: null, rageAt: null }));
    const { canName, next } = (await keeper()).data;
    assert.deepEqual([canName, next?.ready], [true, true]);
    assert.equal(await g.code('Sulimir', '/api/guild/keeper/name', { name: 'Burek' }), 'ok');
    assert.equal((await g.all('SELECT name FROM guild_keepers'))[0].name, 'Burek');
    await g.post('Mirogniew', `${RANKS}/change`, { rank, name: 'Opiekunka', seal: 'hunters', rights: ['chest'] });
    const without = (await keeper()).data;
    assert.deepEqual([without.canName, without.next], [false, null]);
    assert.equal(await g.code('Sulimir', '/api/guild/keeper/name', { name: 'Azor' }), 'not_leader');
    assert.deepEqual([(await g.get('Radomira', '/api/guild/keeper')).data.canName, (await g.get('Dobrawa', '/api/guild/keeper')).data.canName], [true, false]);
  });
});

describe('without the switch', () => {
  const { call, db, signUp } = useServer({ ...VARS, GUILD_PEOPLE: '' });
  const g = guildOfFour({ call, db, signUp });

  test('no page and no change of them, and one left in the base gives nothing and shows nowhere', async () => {
    await g.found();
    assert.deepEqual([(await g.get('Mirogniew', RANKS)).status, (await g.get('Mirogniew', '/api/content')).data.guildPeople], [404, undefined]);
    const { entries } = (await g.get('Mirogniew', '/api/faq')).data;
    for (const [id, there] of [['guild-ranks', false], ['guild-crest', true]]) {
      const { question, answer } = starters.entries.find((entry) => entry.id === id);
      assert.equal(entries.some((entry) => entry.question === question && entry.answer === answer), there, id);
    }
    for (const [path, body] of [['', { name: 'Taktyk', seal: 'hunters', rights: [] }], ['/change', { rank: 'member', rights: [] }], ['/remove', { rank: 1 }], ['/give', { characterId: g.ids.Sulimir, rank: 'deputy' }]]) assert.equal(await g.code('Mirogniew', `${RANKS}${path}`, body), 'not_found', path);
    // Left from when it was on: a rank with every right, and the deputies without any.
    await g.run("INSERT INTO guild_ranks (id, guild_id, name, name_key, seal, rights, created_at) VALUES (5, ?, 'Taktyk', 'taktyk', 'hunters', ?, 1)", g.guildId, JSON.stringify(people.rights.map(({ id }) => id)));
    await g.run("INSERT INTO guild_ranks (guild_id, standing, rights, created_at) VALUES (?, 'deputy', '[]', 1), (?, 'member', '[]', 1)", g.guildId, g.guildId);
    await g.run('UPDATE guild_members SET rank_id = 5 WHERE character_id = ?', g.ids.Sulimir);
    assert.deepEqual((await g.post('Sulimir', '/api/guild/invite', { name: 'Obca' })).data.error, { code: 'not_allowed', message: 'Może to zrobić lider albo zastępca.' });
    assert.equal(await g.code('Radomira', '/api/guild/invite', { name: 'Obca' }), 'ok');
    assert.equal(await g.code('Sulimir', '/api/chat', { channel: 'notice', text: 'Ogłaszam.' }), 'no_lead');
    assert.equal(await g.code('Sulimir', '/api/guild/forum/topics', { kind: 'talk', title: 'Kto idzie?', text: 'Kto?' }), 'ok');
    await g.later();
    const message = (await g.post('Radomira', '/api/chat', { channel: 'guild', text: 'Tu Radomira.' })).data.message;
    assert.ok(!('rank' in message));
    const { me, topics } = (await g.get('Sulimir', '/api/guild/forum')).data;
    assert.deepEqual([me.notices, me.writes, topics.length], [undefined, undefined, 1]);
    await g.later();
    const answered = (await g.post('Radomira', '/api/guild/forum/posts', { topic: topics[0].id, text: 'Ja.' })).data.posts.at(-1);
    assert.deepEqual([answered.role, 'rank' in answered], ['deputy', false]);
    // The present ways of giving a role go on, and write nothing down.
    assert.equal(await g.code('Mirogniew', '/api/guild/role', { characterId: g.ids.Sulimir, role: 'deputy' }), 'ok');
    assert.equal(await g.code('Mirogniew', '/api/guild/promote', { characterId: g.ids.Dobrawa }), 'ok');
    assert.equal(await g.code('Mirogniew', '/api/guild/lead', { characterId: g.ids.Radomira }), 'ok');
    assert.deepEqual(await g.log(), []);
  });
});
